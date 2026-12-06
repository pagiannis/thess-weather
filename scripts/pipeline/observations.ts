// Τραβάει τις μετρήσεις του σταθμού από το Meteostat και γράφει data/observations/<μέρα>.json.
// Χρήση: npm run pipeline:observations                         (τις τελευταίες 21 μέρες ως χθες)
//        npm run pipeline:observations -- --days 30
//        npm run pipeline:observations -- --date 2026-12-05
//        npm run pipeline:observations -- --dry-run
//
// Το Meteostat φέρνει τις μετρήσεις με καθυστέρηση από μία ως αρκετές μέρες, και ώσπου να έρθουν έχει
// στη θέση τους τιμές μοντέλου, που εδώ απορρίπτονται. Γι' αυτό κάθε εκτέλεση ξανακοιτάει τις τελευταίες
// μέρες και συμπληρώνει ό,τι μετρήθηκε στο μεταξύ. Μια τιμή που έχει ήδη γραφτεί δεν σβήνεται ποτέ.

import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { observationPath } from "../../src/lib/data.ts";
import { addDaysIso, athensDate, athensTimestamp } from "../../src/lib/dates.ts";
import { METRIC_KEYS, ObservationFileSchema, type ObservationFile } from "../../src/lib/schemas.ts";
import { OBSERVATION_LOOKBACK_DAYS } from "../../src/lib/verification.ts";
import { STATION } from "./config.ts";
import { fetchStationYear, type StationDay } from "./meteostat.ts";
import { toJson, writeJson } from "./util.ts";

const { values: args } = parseArgs({
  options: {
    days: { type: "string", default: String(OBSERVATION_LOOKBACK_DAYS) },
    date: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

const yesterday = addDaysIso(athensDate(), -1);
let dates: string[];
if (args.date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date)) throw new Error("--date: χρειάζεται YYYY-MM-DD");
  dates = [args.date];
} else {
  const n = Number(args.days);
  if (!Number.isInteger(n) || n < 1 || n > 366) throw new Error("--days: ακέραιος από 1 ως 366");
  dates = Array.from({ length: n }, (_, i) => addDaysIso(yesterday, i - n + 1));
}

const years = [...new Set(dates.map((d) => Number(d.slice(0, 4))))];
const byDate = new Map<string, StationDay>();
for (const year of years) for (const day of await fetchStationYear(STATION.id, year)) byDate.set(day.date, day);

const fetchedAt = athensTimestamp();
let written = 0;

for (const date of dates) {
  const day = byDate.get(date);
  const path = observationPath(date);
  const existing: ObservationFile | undefined = existsSync(path)
    ? ObservationFileSchema.parse(JSON.parse(readFileSync(path, "utf8")))
    : undefined;

  const rejected = day ? Object.entries(day.rejected).map(([k, s]) => `${k} (${s})`) : [];
  const note = rejected.length ? `, απορρίφθηκαν ως μη μετρήσεις: ${rejected.join(", ")}` : "";

  // Νέα τιμή όπου υπάρχει. Αλλιώς κρατάμε την παλιά: τίποτα που μετρήθηκε δεν σβήνεται.
  const next = {
    date,
    station: { ...STATION },
    fetchedAt,
    rainMm: null,
    maxGustKmh: null,
    minTempC: null,
    maxTempC: null,
    sources: { rainMm: null, maxGustKmh: null, minTempC: null, maxTempC: null },
  } as ObservationFile;
  for (const key of METRIC_KEYS) {
    const fresh = day?.values[key] ?? null;
    next[key] = fresh ?? existing?.[key] ?? null;
    next.sources[key] = fresh !== null ? day!.sources[key] : (existing?.sources[key] ?? null);
  }

  const hasValues = METRIC_KEYS.some((k) => next[k] !== null);
  const changed =
    !existing ||
    METRIC_KEYS.some((k) => next[k] !== existing[k] || next.sources[k] !== existing.sources[k]) ||
    existing.station.id !== next.station.id;

  if (!hasValues) {
    console.log(`· ${date}: καμία μέτρηση ακόμα${note}`);
    continue;
  }
  if (!changed) {
    console.log(`· ${date}: χωρίς αλλαγές${note}`);
    continue;
  }

  const file = ObservationFileSchema.parse(next);
  if (args["dry-run"]) {
    process.stdout.write(toJson(file));
    console.log(`(dry run) ${date}: ${existing ? "θα ενημερωνόταν" : "θα γραφόταν"}${note}`);
  } else {
    writeJson(path, file, { overwrite: true });
    console.log(`✓ ${date}: ${existing ? "ενημερώθηκε" : "γράφτηκε"}${note}`);
  }
  written++;
}

console.log(`${written} αρχεία ${args["dry-run"] ? "θα άλλαζαν" : "άλλαξαν"} από ${dates.length} μέρες.`);
