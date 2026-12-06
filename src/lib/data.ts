/**
 * Το μόνο σημείο που διαβάζει τα δεδομένα του `data/`. Site και pipeline περνούν από εδώ,
 * ώστε μια μελλοντική μετάβαση σε Postgres να αλλάξει μόνο αυτό το αρχείο.
 *
 * Ο φάκελος είναι το `data/` του project (ή το `DATA_DIR`, π.χ. για δοκιμές με άλλα δεδομένα).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { z } from "zod";
import { ForecastFileSchema, ObservationFileSchema, type ForecastFile, type ObservationFile } from "./schemas.ts";

const FILE_RE = /^(\d{4}-\d{2}-\d{2})\.json$/;

export const dataDir = () => resolve(process.env.DATA_DIR ?? join(process.cwd(), "data"));
export const forecastPath = (date: string) => join(dataDir(), "forecasts", `${date}.json`);
export const observationPath = (date: string) => join(dataDir(), "observations", `${date}.json`);

/** Διαβάζει και ελέγχει όλα τα αρχεία ενός φακέλου. Ένα χαλασμένο αρχείο σταματά το build. */
function readAll<T extends z.ZodType>(kind: "forecasts" | "observations", schema: T): { date: string; data: z.infer<T> }[] {
  const dir = join(dataDir(), kind);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .flatMap((name) => {
      const date = FILE_RE.exec(name)?.[1];
      return date ? [{ date, name }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ date, name }) => {
      const file = join(dir, name);
      const parsed = schema.safeParse(JSON.parse(readFileSync(file, "utf8")));
      if (!parsed.success) throw new Error(`Μη έγκυρο ${kind}/${name}:\n${parsed.error.message}`);
      return { date, data: parsed.data };
    });
}

/** Όλες οι προγνώσεις, παλαιότερη πρώτη. Το όνομα του αρχείου είναι η μέρα έκδοσης. */
export function getForecasts(): ForecastFile[] {
  return readAll("forecasts", ForecastFileSchema).map(({ date, data }) => {
    if (data.issuedAt.slice(0, 10) !== date) {
      throw new Error(`forecasts/${date}.json: το issuedAt (${data.issuedAt}) είναι άλλης μέρας`);
    }
    return data;
  });
}

/** Όλες οι μετρήσεις, παλαιότερη πρώτη. */
export function getObservations(): ObservationFile[] {
  return readAll("observations", ObservationFileSchema).map(({ date, data }) => {
    if (data.date !== date) throw new Error(`observations/${date}.json: το date είναι ${data.date}`);
    return data;
  });
}

/** Η πιο πρόσφατη πρόγνωση, ή `undefined` αν δεν υπάρχει καμία. */
export const getLatestForecast = (): ForecastFile | undefined => getForecasts().at(-1);
