// Ελέγχει ότι όλα τα αρχεία του data/ περνούν τα schemas. Τρέχει στο GitHub Action πριν το commit.
// Χρήση: npm run data:check

import { getCases, getForecasts } from "../../src/lib/data.ts";

const forecasts = getForecasts();
const cases = getCases();

// Δύο επεισόδια δεν επικαλύπτονται: το pipeline μεγαλώνει το υπάρχον αντί να ανοίξει δεύτερο.
for (let i = 1; i < cases.length; i++) {
  if (cases[i].start <= cases[i - 1].end) {
    console.error(`Επικάλυψη: ${cases[i - 1].id} και ${cases[i].id}`);
    process.exit(1);
  }
}

console.log(`✓ ${forecasts.length} προγνώσεις και ${cases.length} επεισόδια, όλα έγκυρα.`);
