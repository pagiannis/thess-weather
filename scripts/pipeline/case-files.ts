/** Γράφει τα αρχεία ενός επεισοδίου: το JSON (του pipeline) και το πρότυπο του κειμένου (του συγγραφέα). */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { casePath } from "../../src/lib/data.ts";
import type { CaseFile } from "../../src/lib/schemas.ts";
import { writeJson } from "./util.ts";

/** Ο φάκελος των κειμένων. `CASES_CONTENT_DIR` για δοκιμές, ώστε να μη γράφεται στο `src/`. */
export const contentDir = () => process.env.CASES_CONTENT_DIR ?? join(process.cwd(), "src", "content", "cases");

export function writeCaseJson(c: CaseFile): string {
  const file = casePath(c.id);
  writeJson(file, c, { overwrite: true });
  return relative(process.cwd(), file);
}

/**
 * Το πρότυπο του κειμένου. Γράφεται μόνο αν δεν υπάρχει: μετά το αρχείο είναι του συγγραφέα.
 * Επιστρέφει `null` αν υπήρχε ήδη.
 */
export function writeCaseTemplate(c: CaseFile, title?: string): string | null {
  const file = join(contentDir(), `${c.id}.md`);
  if (existsSync(file)) return null;
  mkdirSync(contentDir(), { recursive: true });
  writeFileSync(file, template(c, title), { flag: "wx" });
  return relative(process.cwd(), file);
}

const template = (c: CaseFile, title?: string) => `---
# ${c.openedBy === "forecast" ? "Το άνοιξε η πρόγνωση" : "Το άνοιξες με το χέρι"} (${c.openedAt}).
# Οι μέρες και τα φαινόμενα είναι στο data/cases/${c.id}.json και τα ενημερώνει το pipeline.
# Αυτό το αρχείο είναι δικό σου: το pipeline δεν το ξαναγγίζει. Ό,τι γράψεις φαίνεται στη σελίδα.
#
${title ? `title: ${JSON.stringify(title)}` : '# title: "Δικός σου τίτλος (χωρίς αυτόν, φτιάχνεται από τα φαινόμενα και τις μέρες)"'}
# summary: "Μία πρόταση για την κάρτα της αρχικής"
# hazards: [storm]   # φαινόμενα που δεν βγαίνουν από την πρόγνωση: storm, snow, fog, hail
draft: false
---

<!--
Γράψε κάτω από αυτό το σχόλιο. Τα σχόλια δεν φαίνονται στη σελίδα, και όσο δεν έχεις γράψει τίποτα
η σελίδα λέει «Δεν έχω γράψει ακόμα». Μια πρόταση για τη δομή:

## Τι περιμένω

## Ενημερώσεις

### Δευτέρα 7/12, 09:00

## Τι έγινε

Εικόνες (π.χ. χάρτες μοντέλων): βάλε τες στον φάκελο src/content/cases/${c.id}/
και γράψε ![Τι δείχνει η εικόνα](./${c.id}/xartis.png)
-->
`;
