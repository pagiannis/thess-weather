// Ανοίγει ή μεγαλώνει επεισόδια από την πιο πρόσφατη πρόγνωση. Τρέχει στο GitHub Action μετά την πρόγνωση.
// Χρήση: npm run pipeline:cases [-- --dry-run]
//
// Για κάθε νέο επεισόδιο γράφει data/cases/<id>.json και το πρότυπο src/content/cases/<id>.md.
// Για ένα επεισόδιο που μεγαλώνει, ξαναγράφει μόνο το JSON. Το .md δεν το ξαναγγίζει ποτέ.

import { applyForecast } from "../../src/lib/cases.ts";
import { getCases, getLatestForecast } from "../../src/lib/data.ts";
import { writeCaseJson, writeCaseTemplate } from "./case-files.ts";

const dryRun = process.argv.includes("--dry-run");

const forecast = getLatestForecast();
if (!forecast) {
  console.log("Δεν υπάρχει πρόγνωση, τίποτα να γίνει.");
  process.exit(0);
}

const { changes } = applyForecast(getCases(), forecast);
console.log(`Πρόγνωση ${forecast.issuedAt}: ${changes.length ? `${changes.length} αλλαγές` : "καμία αλλαγή"}.`);

for (const { kind, case: c } of changes) {
  const what = kind === "opened" ? "Νέο" : "Μεγάλωσε";
  console.log(`  ${what}: ${c.id} (${c.start} ως ${c.end}, ${c.hazards.join(", ")})`);
  if (dryRun) continue;
  console.log(`    ✓ ${writeCaseJson(c)}`);
  if (kind === "opened") {
    const md = writeCaseTemplate(c);
    if (md) console.log(`    ✓ ${md}`);
  }
}
if (dryRun && changes.length) console.log("(--dry-run: δεν γράφτηκε τίποτα)");
