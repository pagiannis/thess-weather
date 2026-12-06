// Ελέγχει ότι όλα τα αρχεία του data/ περνούν τα schemas. Τρέχει στο GitHub Action πριν το commit.
// Χρήση: npm run data:check

import { getForecasts, getObservations } from "../../src/lib/data.ts";

const forecasts = getForecasts();
const observations = getObservations();
console.log(`✓ ${forecasts.length} προγνώσεις και ${observations.length} μετρήσεις, όλες έγκυρες.`);
