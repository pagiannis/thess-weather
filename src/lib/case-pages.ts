/**
 * Ενώνει το JSON κάθε επεισοδίου (`data/cases/`) με το κείμενό του (`src/content/cases/`).
 * Το μόνο σημείο της `lib/` που εξαρτάται από το Astro: οι σελίδες περνούν από εδώ.
 */
import { getCollection, type CollectionEntry } from "astro:content";
import { caseView, type CaseView } from "./cases.ts";
import { getCases, getForecasts } from "./data.ts";
import { athensDate } from "./dates.ts";
import { formatDayRangeLong } from "./format.ts";
import { hazardPhrase } from "./labels.ts";

export interface CasePage extends CaseView {
  title: string;
  summary?: string;
  draft: boolean;
  /** Το κείμενο του συγγραφέα. Λείπει αν κάποιος έσβησε το .md. */
  entry?: CollectionEntry<"cases">;
  /** `true` αν ο συγγραφέας δεν έχει γράψει ακόμα τίποτα (μόνο τα σχόλια του προτύπου). */
  unwritten: boolean;
}

/** "Βροχή και ισχυροί άνεμοι, 9–10 Δεκεμβρίου" */
export const defaultTitle = (c: Pick<CaseView, "allHazards" | "start" | "end">) =>
  `${hazardPhrase(c.allHazards)}, ${formatDayRangeLong(c.start, c.end)}`;

const isUnwritten = (body: string | undefined) => !body?.replace(/<!--[\s\S]*?-->/g, "").trim();

/**
 * Όλα τα επεισόδια, το πιο πρόσφατο πρώτο. Τα drafts φαίνονται μόνο στο `npm run dev`.
 * `today` (Αθήνα) ορίζει αν ένα επεισόδιο έρχεται, είναι σε εξέλιξη ή έκλεισε: το site ξαναχτίζεται κάθε πρωί.
 */
export async function getCasePages(today = athensDate()): Promise<CasePage[]> {
  const forecasts = getForecasts();
  const cases = getCases();
  // Χωρίς επεισόδια δεν διαβάζουμε τα κείμενα: το Astro προειδοποιεί για άδεια collection.
  const entries = new Map(cases.length ? (await getCollection("cases")).map((e) => [e.id, e]) : []);

  const orphans = [...entries.keys()].filter((id) => !cases.some((c) => c.id === id));
  if (orphans.length) {
    throw new Error(`Κείμενα χωρίς data/cases/<id>.json: ${orphans.map((id) => `src/content/cases/${id}.md`).join(", ")}`);
  }

  return cases
    .map((c): CasePage => {
      const entry = entries.get(c.id);
      const view = caseView(c, forecasts, today, entry?.data.hazards);
      return {
        ...view,
        title: entry?.data.title ?? defaultTitle(view),
        summary: entry?.data.summary,
        draft: entry?.data.draft ?? false,
        entry,
        unwritten: isUnwritten(entry?.body),
      };
    })
    .filter((p) => import.meta.env.DEV || !p.draft)
    .sort((a, b) => b.start.localeCompare(a.start));
}

/** Όσα δεν έχουν κλείσει, το πιο κοντινό πρώτο. */
export const openCases = (pages: CasePage[]) =>
  pages.filter((p) => p.status !== "closed").sort((a, b) => a.start.localeCompare(b.start));

/** Το αρχείο: όσα έκλεισαν, το πιο πρόσφατο πρώτο. */
export const closedCases = (pages: CasePage[]) => pages.filter((p) => p.status === "closed");
