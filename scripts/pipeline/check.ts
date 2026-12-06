// Ελέγχει ότι όλα τα αρχεία του data/ περνούν τα schemas. Τρέχει στο GitHub Action πριν το commit.
// Χρήση: npm run data:check

import { getForecasts } from "../../src/lib/data.ts";

const forecasts = getForecasts();
console.log(`✓ ${forecasts.length} προγνώσεις, όλες έγκυρες.`);
