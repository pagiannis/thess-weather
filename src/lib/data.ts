/**
 * Το μόνο σημείο που διαβάζει τα δεδομένα του `data/`. Site και pipeline περνούν από εδώ,
 * ώστε μια μελλοντική μετάβαση σε Postgres να αλλάξει μόνο αυτό το αρχείο.
 *
 * Ο φάκελος είναι το `data/` του project (ή το `DATA_DIR`, π.χ. για δοκιμές με άλλα δεδομένα).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { z } from "zod";
import { CaseFileSchema, ForecastFileSchema, type CaseFile, type ForecastFile } from "./schemas.ts";

export const dataDir = () => resolve(process.env.DATA_DIR ?? join(process.cwd(), "data"));
export const forecastPath = (date: string) => join(dataDir(), "forecasts", `${date}.json`);
export const casePath = (id: string) => join(dataDir(), "cases", `${id}.json`);

/** Διαβάζει και ελέγχει όλα τα αρχεία ενός φακέλου, ταξινομημένα κατά όνομα. Ένα χαλασμένο αρχείο σταματά το build. */
function readAll<T extends z.ZodType>(kind: "forecasts" | "cases", schema: T): { name: string; data: z.infer<T> }[] {
  const dir = join(dataDir(), kind);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const parsed = schema.safeParse(JSON.parse(readFileSync(join(dir, file), "utf8")));
      if (!parsed.success) throw new Error(`Μη έγκυρο ${kind}/${file}:\n${parsed.error.message}`);
      return { name: file.slice(0, -".json".length), data: parsed.data };
    });
}

/** Όλες οι προγνώσεις, παλαιότερη πρώτη. Το όνομα του αρχείου είναι η μέρα έκδοσης. */
export function getForecasts(): ForecastFile[] {
  return readAll("forecasts", ForecastFileSchema).map(({ name, data }) => {
    if (data.issuedAt.slice(0, 10) !== name) {
      throw new Error(`forecasts/${name}.json: το issuedAt (${data.issuedAt}) είναι άλλης μέρας`);
    }
    return data;
  });
}

/** Η πιο πρόσφατη πρόγνωση, ή `undefined` αν δεν υπάρχει καμία. */
export const getLatestForecast = (): ForecastFile | undefined => getForecasts().at(-1);

/** Όλα τα επεισόδια, παλαιότερο πρώτο. Το όνομα του αρχείου είναι το `id`. */
export function getCases(): CaseFile[] {
  return readAll("cases", CaseFileSchema)
    .map(({ name, data }) => {
      if (data.id !== name) throw new Error(`cases/${name}.json: το id είναι ${data.id}`);
      return data;
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}
