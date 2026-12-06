/**
 * Ημερήσιες τιμές σταθμού από τα δημόσια time-series dumps του Meteostat (χωρίς API key):
 * https://data.meteostat.net/daily/{έτος}/{σταθμός}.csv.gz
 *
 * Κάθε στήλη έχει και στήλη `<όνομα>_source`. Κρατάμε μια τιμή μόνο αν όλες οι πηγές της είναι μετρήσεις
 * (`OBSERVED_SOURCES`). Οι υπόλοιπες, π.χ. τιμές του μοντέλου DWD MOSMIX, γίνονται `null`.
 */
import { gunzipSync } from "node:zlib";
import type { DailyValues } from "../../src/lib/schemas.ts";
import { OBSERVED_SOURCES } from "./config.ts";
import { fetchWithRetry, round1 } from "./util.ts";

/** Στήλη του Meteostat για κάθε παράμετρο. */
const COLUMNS = { rainMm: "prcp", maxGustKmh: "wpgt", minTempC: "tmin", maxTempC: "tmax" } as const satisfies Record<
  keyof DailyValues,
  string
>;

export interface StationDay {
  date: string;
  values: DailyValues;
  /** Πηγή κάθε τιμής που κρατήθηκε, `null` αν η τιμή λείπει ή ήταν μοντέλο. */
  sources: Record<keyof DailyValues, string | null>;
  /** Τιμές που απορρίφθηκαν επειδή δεν ήταν μετρήσεις, για ενημέρωση στο log. */
  rejected: Partial<Record<keyof DailyValues, string>>;
}

const isObserved = (source: string) => {
  const parts = source.split(/\s+/).filter(Boolean);
  return parts.length > 0 && parts.every((p) => OBSERVED_SOURCES.has(p));
};

function parseCsv(text: string): Record<string, string>[] {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  if (header.includes('"')) throw new Error("Απρόσμενη μορφή CSV (εισαγωγικά)");
  const cols = header.split(",");
  return lines.map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ""]));
  });
}

/** Όλες οι μέρες ενός έτους για έναν σταθμό. Κενός πίνακας αν δεν υπάρχει αρχείο (404). */
export async function fetchStationYear(stationId: string, year: number): Promise<StationDay[]> {
  const url = `https://data.meteostat.net/daily/${year}/${stationId}.csv.gz`;
  const res = await fetchWithRetry(url);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Meteostat: HTTP ${res.status} από ${url}`);
  const text = gunzipSync(Buffer.from(await res.arrayBuffer())).toString("utf8");

  return parseCsv(text).map((row) => {
    const date = `${row.year}-${row.month.padStart(2, "0")}-${row.day.padStart(2, "0")}`;
    const values = {} as DailyValues;
    const sources = {} as StationDay["sources"];
    const rejected: StationDay["rejected"] = {};
    for (const [key, col] of Object.entries(COLUMNS) as [keyof DailyValues, string][]) {
      const raw = row[col] ?? "";
      const source = (row[`${col}_source`] ?? "").trim();
      const ok = raw !== "" && isObserved(source);
      values[key] = ok ? round1(Number(raw)) : null;
      sources[key] = ok ? source : null;
      if (raw !== "" && !ok) rejected[key] = source || "(χωρίς πηγή)";
    }
    return { date, values, sources, rejected };
  });
}
