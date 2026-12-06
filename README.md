# Καιρός Θεσσαλονίκης ⛈️

Ερασιτεχνικό ημερολόγιο κακοκαιριών για τη Θεσσαλονίκη. Κάθε μέρα αποθηκεύεται η 4ήμερη πρόγνωση και συγκρίνεται με τις μετρήσεις, οπότε φαίνεται πόσο πετυχαίνει η πρόγνωση 4, 3, 2 και 1 μέρα πριν.

## Ξεκίνημα

```bash
npm install
npm run dev        # http://localhost:4321
```

Για να ανέβει στο GitHub:

```bash
git init && git add -A && git commit -m "Initial scaffold"
git branch -M main
git remote add origin git@github.com:pagiannis/thess-weather.git
git push -u origin main
```

Μετά, στο Vercel κάνεις **Import Project** από το GitHub. Το Astro αναγνωρίζεται αυτόματα, δεν χρειάζεται ρύθμιση.

## Καθημερινά δεδομένα

Κάθε πρωί το GitHub Action (`.github/workflows/daily.yml`) αποθηκεύει την 4ήμερη πρόγνωση των ECMWF, GFS και ICON από το [Open-Meteo](https://open-meteo.com/) και τις μετρήσεις του σταθμού του αεροδρομίου από το [Meteostat](https://meteostat.net/), και κάνει commit στο `data/`. Δεν χρειάζεται κανένα API key. Χειροκίνητα τρέχει από το Actions → «Καθημερινά δεδομένα» → Run workflow.

```bash
npm run pipeline:forecast -- --dry-run       # τι θα γραφόταν σήμερα
npm run pipeline:observations -- --dry-run
npm run backtest -- --ecmwf ecmwf_ifs025     # τα όρια του thresholds.ts στον περσινό χειμώνα
```

Οι προγνώσεις στο `data/forecasts/` δεν αλλάζουν ποτέ μετά το commit. Το git history δείχνει ότι γράφτηκαν πριν από τη μέρα που αφορούν.

## Ροή ενός επεισοδίου με το χέρι

1. `npm run new -- 2026-12-14 "Καταιγίδες Κυριακής"`. Το επεισόδιο δημιουργείται σε `status: watch` και `draft: true`.
2. Γράφεις την **Πρόγνωση**, συμπληρώνεις `forecast` με εύρη, βάζεις `draft: false` και `status: forecast`. Κάνε commit και push. **Από εδώ και πέρα η πρόγνωση δεν αλλάζει.**
3. Αν αλλάξει το σενάριο, γράφεις στις **Ενημερώσεις** με ημερομηνία.
4. Αφού περάσει, συμπληρώνεις `outcome` με τιμές σταθμού και `verdict`, βάζεις `status: verified` και γράφεις τον **Απολογισμό**.

Σβήσε τα δύο αρχεία `*-paradeigma-*.md` όταν γράψεις το πρώτο πραγματικό επεισόδιο.

Λεπτομέρειες για το schema και τις συμβάσεις υπάρχουν στο [CLAUDE.md](./CLAUDE.md).
