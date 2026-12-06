// Τραβάει την 4ήμερη πρόγνωση από το Open-Meteo και γράφει data/forecasts/<σήμερα>.json.
// Χρήση: npm run pipeline:forecast            (γράφει, αν δεν υπάρχει ήδη το σημερινό)
//        npm run pipeline:forecast -- --dry-run  (μόνο τυπώνει)
//
// Τα αρχεία πρόγνωσης είναι append-only: αν υπάρχει ήδη το σημερινό, δεν αλλάζει.

import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { z } from "zod";
import { forecastPath } from "../../src/lib/data.ts";
import { addDaysIso, athensDate, athensTimestamp, TZ } from "../../src/lib/dates.ts";
import {
  ForecastFileSchema,
  LEAD_DAYS,
  MODELS,
  type DailyValues,
  type ForecastFile,
  type Model,
} from "../../src/lib/schemas.ts";
import { LOCATION, OPEN_METEO_MODELS } from "./config.ts";
import { fetchWithRetry, round1, toJson, writeJson } from "./util.ts";

const { values: args } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });

/** Μεταβλητή του Open-Meteo για κάθε παράμετρο. */
const VARIABLES = {
  rainMm: "precipitation_sum",
  maxGustKmh: "wind_gusts_10m_max",
  minTempC: "temperature_2m_min",
  maxTempC: "temperature_2m_max",
} as const satisfies Record<keyof DailyValues, string>;

const ResponseSchema = z.object({
  daily: z.looseObject({ time: z.array(z.iso.date()) }),
});

async function fetchOpenMeteo(): Promise<{ time: string[]; series: Record<string, (number | null)[]> }> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(LOCATION.lat),
    longitude: String(LOCATION.lon),
    daily: Object.values(VARIABLES).join(","),
    models: Object.values(OPEN_METEO_MODELS).join(","),
    timezone: TZ,
    forecast_days: String(LEAD_DAYS.length + 1),
  }).toString();

  const res = await fetchWithRetry(url.toString());
  if (!res.ok) throw new Error(`Open-Meteo: HTTP ${res.status}: ${await res.text()}`);
  const { daily } = ResponseSchema.parse(await res.json());
  const { time, ...series } = daily;
  return { time, series: series as Record<string, (number | null)[]> };
}

function buildForecast(issuedAt: string, time: string[], series: Record<string, (number | null)[]>): ForecastFile {
  const today = issuedAt.slice(0, 10);
  const days = LEAD_DAYS.map((leadDays) => {
    const date = addDaysIso(today, leadDays);
    const i = time.indexOf(date);
    if (i === -1) throw new Error(`Το Open-Meteo δεν έδωσε τιμές για ${date}`);

    const valuesFor = (model: Model): DailyValues => {
      const column = (key: keyof DailyValues) => {
        const name = `${VARIABLES[key]}_${OPEN_METEO_MODELS[model]}`;
        if (!(name in series)) throw new Error(`Λείπει η στήλη ${name} από την απάντηση του Open-Meteo`);
        return round1(series[name][i]);
      };
      return {
        rainMm: column("rainMm"),
        maxGustKmh: column("maxGustKmh"),
        minTempC: column("minTempC"),
        maxTempC: column("maxTempC"),
      };
    };

    return {
      date,
      leadDays,
      models: Object.fromEntries(MODELS.map((m) => [m, valuesFor(m)])) as Record<Model, DailyValues>,
    };
  });

  return ForecastFileSchema.parse({
    issuedAt,
    location: LOCATION,
    source: { name: "Open-Meteo", models: OPEN_METEO_MODELS },
    days,
  });
}

const issuedAt = athensTimestamp();
const today = athensDate();
const path = forecastPath(today);

if (!args["dry-run"] && existsSync(path)) {
  console.log(`Υπάρχει ήδη η πρόγνωση της ${today} (${path}). Οι προγνώσεις δεν ξαναγράφονται.`);
  process.exit(0);
}

const { time, series } = await fetchOpenMeteo();
const forecast = buildForecast(issuedAt, time, series);

if (args["dry-run"]) {
  process.stdout.write(toJson(forecast));
  console.error(`(dry run: δεν γράφτηκε το ${path})`);
} else {
  writeJson(path, forecast, { overwrite: false });
  console.log(`✓ Γράφτηκε ${path}`);
}
