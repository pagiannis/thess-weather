// Backtest των ορίων του `src/lib/thresholds.ts` σε ιστορικά δεδομένα. Δεν γράφει τίποτα στο `data/`.
//
// Χρήση: npm run backtest                                         (τον περσινό χειμώνα)
//        npm run backtest -- --from 2024-12-01 --to 2025-02-28
//        npm run backtest -- --rain 15 --wind 55 --cold -2 --heat 36 --agreement 0.34
//        npm run backtest -- --ecmwf ecmwf_ifs025                (άλλο μοντέλο ECMWF, π.χ. για χρονιές πριν το ecmwf_ifs)
//        npm run backtest -- --out ../preview-data                (γράφει και τα JSON εκεί, για προεπισκόπηση του site
//                                                                 με DATA_DIR=../preview-data npm run dev. Ποτέ στο data/)
//
// Προγνώσεις: Open-Meteo Previous Runs API. Το `_previous_dayN` κάθε ώρας είναι η πρόβλεψη του run N μέρες
// νωρίτερα, οπότε τα ημερήσια σύνολα είναι προσέγγιση της πρόγνωσης που θα είχε γραφτεί N μέρες πριν.
// Μετρήσεις: Meteostat, με τον ίδιο κανόνα όπως στο pipeline (μόνο μετρήσεις, χωρίς τιμές μοντέλου).

import { isAbsolute, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { dataDir } from "../../src/lib/data.ts";
import { addDaysIso, athensDate, athensTimestamp, TZ } from "../../src/lib/dates.ts";
import {
  ForecastFileSchema,
  LEAD_DAYS,
  METRIC_KEYS,
  MODELS,
  ObservationFileSchema,
  type DailyValues,
  type ForecastFile,
  type Model,
  type ObservationFile,
} from "../../src/lib/schemas.ts";
import { HAZARD_RULES, MODEL_AGREEMENT, type HazardRule } from "../../src/lib/thresholds.ts";
import { accuracyByLead, errorByLead, findEpisodes, verifyDays, type Hazard } from "../../src/lib/verification.ts";
import { LOCATION, OPEN_METEO_MODELS, STATION } from "./config.ts";
import { fetchStationYear } from "./meteostat.ts";
import { fetchWithRetry, writeJson } from "./util.ts";

const thisYear = Number(athensDate().slice(0, 4));
const lastWinter = athensDate() >= `${thisYear}-03-01` ? thisYear : thisYear - 1;

const { values: args } = parseArgs({
  options: {
    from: { type: "string", default: `${lastWinter - 1}-12-01` },
    to: { type: "string", default: addDaysIso(`${lastWinter}-03-01`, -1) },
    rain: { type: "string" },
    wind: { type: "string" },
    cold: { type: "string" },
    heat: { type: "string" },
    agreement: { type: "string" },
    ecmwf: { type: "string" },
    gfs: { type: "string" },
    icon: { type: "string" },
    out: { type: "string" },
  },
});

const models: Record<Model, string> = {
  ecmwf: args.ecmwf ?? OPEN_METEO_MODELS.ecmwf,
  gfs: args.gfs ?? OPEN_METEO_MODELS.gfs,
  icon: args.icon ?? OPEN_METEO_MODELS.icon,
};
const rules: HazardRule[] = HAZARD_RULES.map((r) => {
  const override = args[r.hazard];
  return override === undefined ? { ...r } : { ...r, value: Number(override) };
});
const agreement = args.agreement === undefined ? MODEL_AGREEMENT : Number(args.agreement);
const { from, to } = args;

/** Ωριαία μεταβλητή → πώς γίνεται ημερήσια τιμή. */
const HOURLY = {
  rainMm: { variable: "precipitation", agg: "sum" },
  maxGustKmh: { variable: "wind_gusts_10m", agg: "max" },
  minTempC: { variable: "temperature_2m", agg: "min" },
  maxTempC: { variable: "temperature_2m", agg: "max" },
} as const satisfies Record<keyof DailyValues, { variable: string; agg: "sum" | "max" | "min" }>;

async function fetchPreviousRuns() {
  // Για μέρα-στόχο D χρειαζόμαστε και τις ώρες της, και οι προγνώσεις εκδίδονται ως 4 μέρες πριν.
  const variables = [...new Set(Object.values(HOURLY).map((h) => h.variable))];
  const hourly = variables.flatMap((v) => LEAD_DAYS.map((n) => `${v}_previous_day${n}`));
  const url = new URL("https://previous-runs-api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(LOCATION.lat),
    longitude: String(LOCATION.lon),
    hourly: hourly.join(","),
    models: Object.values(models).join(","),
    timezone: TZ,
    start_date: from,
    end_date: to,
  }).toString();
  const res = await fetchWithRetry(url.toString());
  if (!res.ok) throw new Error(`Open-Meteo: HTTP ${res.status}: ${await res.text()}`);
  const body = z.object({ hourly: z.looseObject({ time: z.array(z.string()) }) }).parse(await res.json());
  const { time, ...series } = body.hourly;
  return { time, series: series as Record<string, (number | null)[]> };
}

/** Ημερήσια τιμή από τις ώρες μιας μέρας. `null` αν λείπει έστω και μία ώρα. */
function aggregate(values: (number | null)[], agg: "sum" | "max" | "min"): number | null {
  if (!values.length || values.some((v) => v === null)) return null;
  const nums = values as number[];
  const r = agg === "sum" ? nums.reduce((a, b) => a + b, 0) : agg === "max" ? Math.max(...nums) : Math.min(...nums);
  return Math.round(r * 10) / 10;
}

function buildForecasts(time: string[], series: Record<string, (number | null)[]>): ForecastFile[] {
  const hoursByDate = new Map<string, number[]>();
  time.forEach((t, i) => {
    const d = t.slice(0, 10);
    hoursByDate.set(d, [...(hoursByDate.get(d) ?? []), i]);
  });

  const byIssue = new Map<string, ForecastFile["days"]>();
  for (const [date, idx] of hoursByDate) {
    for (const leadDays of LEAD_DAYS) {
      const dayModels = {} as Record<Model, DailyValues>;
      for (const model of MODELS) {
        const values = {} as DailyValues;
        for (const key of METRIC_KEYS) {
          const { variable, agg } = HOURLY[key];
          const col = series[`${variable}_previous_day${leadDays}_${models[model]}`];
          values[key] = col ? aggregate(idx.map((i) => col[i]), agg) : null;
        }
        dayModels[model] = values;
      }
      const issued = addDaysIso(date, -leadDays);
      byIssue.set(issued, [...(byIssue.get(issued) ?? []), { date, leadDays, models: dayModels }]);
    }
  }
  return [...byIssue.entries()].map(([issued, days]) => ({
    issuedAt: `${issued}T08:37:00+02:00`,
    location: { ...LOCATION },
    source: { name: "Open-Meteo Previous Runs", models: { ...models } },
    days: days.sort((a, b) => a.leadDays - b.leadDays),
  }));
}

async function fetchObservations(): Promise<ObservationFile[]> {
  const years = [...new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))])];
  const days = (await Promise.all(years.map((y) => fetchStationYear(STATION.id, y)))).flat();
  return days
    .filter((d) => d.date >= from && d.date <= to)
    .map((d) => ({ date: d.date, station: { ...STATION }, fetchedAt: athensTimestamp(), ...d.values, sources: d.sources }));
}

// ---------- εκτέλεση ----------

const [{ time, series }, observations] = await Promise.all([fetchPreviousRuns(), fetchObservations()]);
const forecasts = buildForecasts(time, series);
const days = verifyDays(forecasts, observations, { rules, agreement }).filter((d) => d.date >= from && d.date <= to);

const pct = (v: number | null) => (v === null ? "  —" : `${Math.round(v * 100)}%`.padStart(4));
const num = (v: number | null, d = 1) => (v === null ? "—" : v.toFixed(d).replace("-", "−"));
const pad = (s: string | number, n: number) => String(s).padStart(n);

console.log(`\nBacktest ${from} → ${to} (${days.length} μέρες)`);
console.log(`Σημείο: ${LOCATION.name} (${LOCATION.lat}, ${LOCATION.lon}). Σταθμός: ${STATION.name} (${STATION.id})`);
console.log(`Μοντέλα: ${MODELS.map((m) => `${m}=${models[m]}`).join(", ")}. Συμφωνία μοντέλων ≥ ${agreement}`);
console.log(`Όρια: ${rules.map((r) => `${r.hazard} ${r.metric} ${r.op} ${r.value}`).join(", ")}`);

console.log("\nΔιαθέσιμα δεδομένα (μέρες με τιμή, για τα μοντέλα 4/3/2/1 μέρες πριν)");
console.log(`  μετρήσεις:  ${METRIC_KEYS.map((k) => `${k} ${days.filter((d) => d.observation?.[k] != null).length}`).join(", ")}`);
for (const model of MODELS) {
  // Ανά παράμετρο: μέρες με τιμή για 4/3/2/1 μέρες πριν.
  const counts = METRIC_KEYS.map((k) => {
    const perLead = [...LEAD_DAYS].reverse().map((n) => days.filter((d) => d.leads.find((l) => l.leadDays === n)?.models[model][k] != null).length);
    return `${k} ${perLead.join("/")}`;
  });
  console.log(`  ${models[model].padEnd(16)} ${counts.join(", ")}`);
}

console.log("\nΚατηγορίες ανά φαινόμενο και μέρες πριν (hit/miss/false alarm/quiet/χωρίς μέτρηση)");
for (const rule of rules) {
  const observed = days.filter((d) => d.observedHazards.includes(rule.hazard as Hazard)).length;
  console.log(`  ${rule.hazard} (${rule.metric} ${rule.op} ${rule.value}): μετρήθηκε ${observed} μέρες`);
  for (const a of accuracyByLead(days, rule.hazard as Hazard)) {
    const c = a.counts;
    console.log(
      `    ${a.leadDays} μέρες πριν: ${pad(c.hit, 3)} ${pad(c.miss, 3)} ${pad(c.false_alarm, 3)} ${pad(c.quiet, 3)} ${pad(c.unknown, 3)}   CSI ${pct(a.csi)}  POD ${pct(a.pod)}  FAR ${pct(a.far)}`,
    );
  }
}
console.log("  Όλα μαζί:");
for (const a of accuracyByLead(days)) {
  const c = a.counts;
  console.log(
    `    ${a.leadDays} μέρες πριν: ${pad(c.hit, 3)} ${pad(c.miss, 3)} ${pad(c.false_alarm, 3)} ${pad(c.quiet, 3)} ${pad(c.unknown, 3)}   CSI ${pct(a.csi)}  POD ${pct(a.pod)}  FAR ${pct(a.far)}`,
  );
}

console.log("\nΣφάλμα διάμεσης τιμής των μοντέλων (όλες οι μέρες): μέσο απόλυτο / μέσο με πρόσημο / μέσα στο εύρος");
for (const metric of METRIC_KEYS) {
  const rows = errorByLead(days).filter((e) => e.metric === metric);
  if (rows.every((r) => r.n === 0)) {
    console.log(`  ${metric}: χωρίς μετρήσεις`);
    continue;
  }
  console.log(`  ${metric}:`);
  for (const e of rows) {
    console.log(
      `    ${e.leadDays} μέρες πριν: n=${pad(e.n, 3)}  MAE ${pad(num(e.mae), 5)}  bias ${pad(num(e.bias), 5)}  εύρος ${pct(e.n ? e.inRange / e.n : null)}`,
    );
  }
}

const episodes = findEpisodes(days, to > athensDate() ? to : athensDate());
console.log(`\nΕπεισόδια: ${episodes.length}`);
for (const e of episodes) {
  const cats = e.days.map((d) => `${d.date.slice(5)} ${d.leads.map((l) => l.category ?? "?").join("/")}`);
  console.log(`  ${e.start} → ${e.end} [${e.hazards.join(", ")}]  ${cats.join("  ")}`);
}
console.log("  (κατηγορία ανά μέρα: 4/3/2/1 μέρες πριν, ? = χωρίς μέτρηση)");

if (args.out) {
  const out = resolve(args.out);
  const rel = relative(dataDir(), out);
  if (!rel || (!rel.startsWith("..") && !isAbsolute(rel))) {
    throw new Error("--out: το backtest δεν γράφει ποτέ στο data/. Δώσε άλλο φάκελο.");
  }
  // Μόνο προγνώσεις που εκδόθηκαν μέσα στην περίοδο, με όλες τις 4 μέρες τους.
  const files = forecasts.filter((f) => f.issuedAt.slice(0, 10) >= from && f.days.length === LEAD_DAYS.length);
  for (const f of files) {
    writeJson(resolve(out, "forecasts", `${f.issuedAt.slice(0, 10)}.json`), ForecastFileSchema.parse(f), { overwrite: true });
  }
  const obs = observations.filter((o) => METRIC_KEYS.some((k) => o[k] !== null));
  for (const o of obs) writeJson(resolve(out, "observations", `${o.date}.json`), ObservationFileSchema.parse(o), { overwrite: true });
  console.log(`
Γράφτηκαν ${files.length} προγνώσεις και ${obs.length} μετρήσεις στο ${out}`);
}
