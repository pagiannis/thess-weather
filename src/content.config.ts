/**
 * Το κείμενο του συγγραφέα για κάθε επεισόδιο: `src/content/cases/<id>.md`.
 * Οι ημερομηνίες και τα φαινόμενα δεν είναι εδώ, είναι στο `data/cases/<id>.json` (τα γράφει το pipeline).
 * Το pipeline δημιουργεί το .md μία φορά, ως πρότυπο, και μετά δεν το ξαναγγίζει.
 *
 * `CASES_CONTENT_DIR`: άλλος φάκελος κειμένων, για δοκιμές μαζί με το `DATA_DIR`.
 */
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defineCollection } from "astro:content";
import { glob, type Loader } from "astro/loaders";
import { z } from "astro/zod";
import { HAZARDS } from "./lib/schemas.ts";

const dir = resolve(process.env.CASES_CONTENT_DIR ?? "src/content/cases");
const markdown = glob({ pattern: "*.md", base: pathToFileURL(dir).href });

/** Το `glob()`, εκτός αν ο φάκελος δεν έχει ακόμα κανένα .md: τότε το `glob()` προειδοποιεί σε κάθε build. */
const loader: Loader = {
  name: "cases",
  load: async (context) => {
    if (existsSync(dir) && readdirSync(dir).some((f) => f.endsWith(".md"))) return markdown.load(context);
    context.store.clear();
  },
};

const cases = defineCollection({
  loader,
  schema: z.object({
    /** Χωρίς τίτλο, η σελίδα φτιάχνει έναν από τα φαινόμενα και τις μέρες. */
    title: z.string().min(1).optional(),
    /** Μία πρόταση για την κάρτα της αρχικής. */
    summary: z.string().max(220).optional(),
    /** Φαινόμενα που δεν βγαίνουν από την πρόγνωση (καταιγίδες, χιόνι, ομίχλη, χαλάζι) ή που πρόσθεσε ο συγγραφέας. */
    hazards: z.array(z.enum(HAZARDS)).default([]),
    /** `true` = φαίνεται μόνο στο `npm run dev`. */
    draft: z.boolean().default(false),
    cover: z.string().optional(),
  }),
});

export const collections = { cases };
