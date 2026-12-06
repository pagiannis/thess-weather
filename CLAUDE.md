# CLAUDE.md

Ερασιτεχνικό blog για κακοκαιρίες στη Θεσσαλονίκη. Κάθε **επεισόδιο** είναι ένα markdown αρχείο με δύο φάσεις: **πρόγνωση**, που γράφεται πριν, και **απολογισμός**, που γράφεται μετά. Το site συγκρίνει τα δύο και βγάζει στατιστικά ευστοχίας.

## Stack

- Astro 7, static output, χωρίς UI framework
- Content Collections με Zod schema (`src/content.config.ts`)
- Plain CSS με custom properties (`src/styles/global.css`) και scoped `<style>` ανά component. Όχι Tailwind
- Deploy: Vercel (static)
- Package manager: **npm**

## Εντολές

```bash
npm run dev                                     # localhost:4321, δείχνει και τα drafts
npm run build                                   # astro check + build (πρέπει να περνάει χωρίς errors)
npm run new -- 2026-12-14 "Καταιγίδες Κυριακής" # νέο επεισόδιο (status: watch, draft: true)
```

## Δομή

```
src/
  content.config.ts        Zod schema των επεισοδίων (η πηγή αλήθειας για το frontmatter)
  content/events/*.md      Ένα αρχείο ανά επεισόδιο: YYYY-MM-DD-slug.md (ημερομηνία έναρξης)
  lib/
    events.ts              getEvents / activeEvents / verifiedEvents (φιλτράρει drafts στο production)
    scoring.ts             compareMetrics (πρόγνωση vs πραγματικό), buildScorecard
    labels.ts              Ελληνικά labels για status/hazards/verdicts + λίστα METRICS
    format.ts              Ημερομηνίες σε Europe/Athens, 24ωρη μορφή
  components/              EventCard, StatusBadge, HazardList, ForecastVsOutcome
  layouts/BaseLayout.astro
  pages/                   index, events/[...slug], archive, scorecard, about
scripts/new-event.mjs      Generator νέου επεισοδίου
```

## Μοντέλο δεδομένων

- `status`: `watch` → `forecast` → `ongoing` → `verified`
- `forecast.*`: **εύρη** `[min, max]` (rainMm, maxGustKmh, minTempC, maxTempC) + `confidence` + `sources`
- `outcome.*`: **μονές τιμές** από σταθμό + `verdict` (`hit | partial | miss | overforecast`)
- Το schema επιβάλλει: `verified` ⇔ υπάρχει `outcome`, και `window.end >= window.start`
- Ημερομηνίες στο frontmatter πάντα με offset Αθήνας: `2026-12-07T06:00:00+02:00` (το καλοκαίρι `+03:00`)

**Νέα μετρήσιμη παράμετρος** (π.χ. χιόνι σε cm): πρόσθεσέ τη (1) στο `forecast` ως `range.optional()` και στο `outcome` ως `z.number().optional()` στο `content.config.ts` και (2) στο `METRICS` του `lib/labels.ts`. Ο πίνακας σύγκρισης και το scorecard την παίρνουν αυτόματα.

## Σχεδιασμός UI

- Παλέτα «Θερμαϊκός τον χειμώνα», tokens στο `global.css`. Ανοιχτά επεισόδια = σκούρες κάρτες (`--storm`), κλεισμένα = ανοιχτόχρωμες (`--surface`). Η απόχρωση έχει νόημα, μην την αλλάζεις για διακόσμηση.
- Γραμματοσειρά: Commissioner (`@fontsource-variable/commissioner`), με άξονες `FLAR`/`VOLM` μόνο στους τίτλους.
- Το `RangeGauge` είναι το βασικό οπτικό στοιχείο: η λωρίδα είναι το εύρος της πρόγνωσης, η γραμμή η μέτρηση. Πορτοκαλί (`--signal`) μόνο όταν η μέτρηση είναι εκτός εύρους.
- Χωρίς σκιές, gradients, κεφαλαία σε labels ή βελάκια σε links. Οι αρνητικοί αριθμοί γράφονται με «−» (U+2212).
- Πριν θεωρήσεις μια αλλαγή UI έτοιμη, έλεγξέ τη σε 390px πλάτος και σε dark mode.

## Κανόνες

1. **Η ενότητα «Πρόγνωση» και το `forecast` στο frontmatter δεν αλλάζουν ποτέ μετά το `window.start`.** Αλλαγές σεναρίου μπαίνουν στις «Ενημερώσεις» με ημερομηνία. Το git history είναι η απόδειξη. Αν σου ζητηθεί να αλλάξεις πρόγνωση παλιού επεισοδίου, πες το πριν το κάνεις.
2. Όλο το UI κείμενο είναι στα **ελληνικά**, οι ώρες σε 24ωρη μορφή, η ζώνη ώρας `Europe/Athens` (μέσω `lib/format.ts`, ποτέ `toLocaleString` χωρίς timeZone).
3. Πριν θεωρήσεις μια αλλαγή τελειωμένη, τρέξε `npm run build`. Πρέπει να βγάζει 0 errors και 0 warnings.
4. Μην προσθέτεις dependencies χωρίς λόγο. Το project είναι σκόπιμα μικρό.
5. Τα αρχεία `*-paradeigma-*.md` είναι demo και σβήνονται όταν μπει το πρώτο πραγματικό επεισόδιο.

## Roadmap

- **V1 (τώρα):** markdown + Vercel. Προτεραιότητα έχει το περιεχόμενο, όχι τα features.
- **V2:** script που τραβάει δεδομένα από Ecowitt σταθμό (cloud API) για το `window` και προσυμπληρώνει το `outcome`. API keys μόνο σε `.env`, ποτέ στο repo.
- **V3:** RSS feed (`@astrojs/rss`), γράφημα βροχής ανά επεισόδιο, ειδοποίηση για νέο `watch`.
