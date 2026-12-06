/**
 * Τα κείμενα που γράφει ο κώδικας για ένα επεισόδιο, από τους αριθμούς της πρόγνωσης.
 * Καθαρό TypeScript, χωρίς Astro.
 */
import type { CaseFact, CaseStatus } from "./cases.ts";
import { formatDateTime, formatDay, formatNumber, formatRange } from "./format.ts";
import { METRICS } from "./labels.ts";
import { MODELS } from "./schemas.ts";

const metric = (key: CaseFact["metric"]) => METRICS.find((m) => m.key === key)!;

/** "2 από τα 3 μοντέλα φτάνουν τα 20 mm." */
export function agreementText(f: Pick<CaseFact, "agreeing" | "threshold" | "metric" | "hazard">): string {
  const n = f.agreeing;
  const total = MODELS.length;
  const { unit } = metric(f.metric);
  const temp = unit === "°C";
  const value = `${formatNumber(f.threshold)} ${unit}`;
  const who =
    n === 0 ? "Κανένα μοντέλο δεν" : n === 1 ? `Μόνο 1 από τα ${total} μοντέλα` : n === total ? `Και τα ${total} μοντέλα` : `${n} από τα ${total} μοντέλα`;
  const plural = n > 1;
  return f.hazard === "cold"
    ? `${who} ${plural ? "πέφτουν" : "πέφτει"} στους ${value} ή πιο κάτω.`
    : `${who} ${plural ? "φτάνουν" : "φτάνει"} ${temp ? "τους" : "τα"} ${value}.`;
}

/** "Τετ 9 Δεκ: βροχή 22–35 mm. 2 από τα 3 μοντέλα φτάνουν τα 20 mm." */
export function factText(f: CaseFact): string {
  const { label, unit } = metric(f.metric);
  return `${formatDay(f.date)}: ${label.toLocaleLowerCase("el")} ${formatRange(f.range, unit)}. ${agreementText(f)}`;
}

/** Από ποια πρόγνωση είναι τα νούμερα. */
export const factSource = (f: Pick<CaseFact, "issuedAt" | "leadDays">) =>
  `Πρόγνωση της ${formatDateTime(new Date(f.issuedAt))}, ${leadText(f.leadDays)}.`;

export const leadText = (leadDays: number) => (leadDays === 1 ? "1 μέρα πριν" : `${leadDays} μέρες πριν`);

/** Όταν η πιο πρόσφατη πρόγνωση δεν δείχνει πια κακοκαιρία. */
export const backedOffText = (status: CaseStatus) =>
  status === "closed"
    ? "Η πρόγνωση υποχώρησε: οι τελευταίες προγνώσεις πριν από το επεισόδιο δεν έδειχναν πια κακοκαιρία."
    : "Η πρόγνωση υποχώρησε: η πιο πρόσφατη δεν δείχνει πια κακοκαιρία για τις μέρες του επεισοδίου.";
