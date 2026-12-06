# CLAUDE.md

Ερασιτεχνικό site για κακοκαιρίες στη Θεσσαλονίκη. **Στόχος:** μια κυλιόμενη 4ήμερη πρόγνωση που αποθηκεύεται κάθε μέρα και συγκρίνεται με τις μετρήσεις. Έτσι φαίνεται η ευστοχία ανάλογα με το πόσες μέρες πριν έγινε η πρόγνωση. Τα επεισόδια δεν ορίζονται με το χέρι, προκύπτουν από τα δεδομένα.

**Η αρχιτεκτονική και οι αποφάσεις είναι στο [`docs/architecture.md`](docs/architecture.md). Διάβασέ το πριν αλλάξεις κάτι στο μοντέλο δεδομένων ή στο pipeline.**

## Κατάσταση

- **Τι υπάρχει:** site σε Astro όπου κάθε επεισόδιο είναι χειροκίνητο markdown με πρόγνωση και απολογισμό (`src/content/events/`).
- **Στόχος:** τα δεδομένα έρχονται από ένα καθημερινό pipeline και αποθηκεύονται σε JSON. Τα markdown επεισόδια μένουν μόνο για προσωπικά κείμενα πάνω σε ένα επεισόδιο.
- Η μετάβαση γίνεται σταδιακά, με τη σειρά του Roadmap. Μέχρι να ολοκληρωθεί, το markdown μοντέλο πρέπει να συνεχίσει να δουλεύει.

## Stack

- Astro 7, static output, χωρίς UI framework
- Content Collections με Zod schema (`src/content.config.ts`)
- Plain CSS με custom properties (`src/styles/global.css`) και scoped `<style>` ανά component. Όχι Tailwind
- Deploy: Vercel (static)
- Package manager: **npm**
- Backend: προγραμματισμένη εργασία σε GitHub Actions, μία φορά τη μέρα, σε Node + TypeScript. **Όχι** API server.
- Δεδομένα: append-only JSON στο repo (`data/`). Βάση δεν μπαίνει χωρίς ρητή απόφαση (ανοιχτό θέμα στο `docs/architecture.md`). Αν μπει, Postgres, όχι NoSQL.
- Πρόγνωση: Open-Meteo (ECMWF, GFS, ICON). Δωρεάν για μη εμπορική χρήση, με άδεια CC BY 4.0, άρα χρειάζεται attribution στο footer.
- Μετρήσεις: Meteostat (σταθμός αεροδρομίου), **χωρίς** συμπλήρωση κενών από μοντέλο.
- LLM: Claude API, μόνο για κείμενα.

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
  components/              EventCard, RangeGauge, StatusBadge, HazardList, ForecastVsOutcome
  layouts/BaseLayout.astro
  pages/                   index, events/[...slug], archive, scorecard, about
scripts/new-event.mjs      Generator νέου επεισοδίου
```

Σχεδιάζεται:

```
data/
  forecasts/YYYY-MM-DD.json     Η 4ήμερη πρόγνωση όπως ήταν το πρωί εκείνης της μέρας (append-only)
  observations/YYYY-MM-DD.json  Μετρήσεις σταθμού για εκείνη τη μέρα
src/lib/thresholds.ts           Όρια για κάθε φαινόμενο (ένα σημείο, ρυθμίζονται με backtest)
scripts/pipeline/               fetch → αποθήκευση → κανόνες → κείμενο LLM
.github/workflows/daily.yml     Καθημερινή εκτέλεση του pipeline
```

## Μοντέλο δεδομένων

### Στόχος: JSON (προτεινόμενη μορφή, οριστικοποιείται με Zod schema στο `src/lib/`)

`data/forecasts/2026-12-06.json`, η πρόγνωση που βγήκε εκείνο το πρωί για τις επόμενες 4 μέρες:

```json
{
  "issuedAt": "2026-12-06T08:37:00+02:00",
  "location": { "name": "Θεσσαλονίκη, κέντρο", "lat": 40.64, "lon": 22.94 },
  "days": [
    {
      "date": "2026-12-07",
      "leadDays": 1,
      "models": {
        "ecmwf": { "rainMm": 12.4, "maxGustKmh": 48, "minTempC": 3.1, "maxTempC": 11.0 },
        "gfs":   { "rainMm": 8.0,  "maxGustKmh": 55, "minTempC": 2.6, "maxTempC": 10.4 },
        "icon":  { "rainMm": 15.1, "maxGustKmh": 51, "minTempC": 3.4, "maxTempC": 11.2 }
      }
    }
  ]
}
```

`data/observations/2026-12-06.json`, τι μετρήθηκε εκείνη τη μέρα:

```json
{ "date": "2026-12-06", "station": "<όνομα σταθμού>", "rainMm": 3.2, "maxGustKmh": 41, "minTempC": 2.4, "maxTempC": 10.8 }
```

Τι υπολογίζεται από αυτά (σε κώδικα, ποτέ με το χέρι):

- **Εύρος πρόγνωσης** για μια μέρα και ένα `leadDays` (1–4): `[min, max]` των μοντέλων. Το εύρος είναι η διαφωνία τους.
- **Κατηγορία κάθε μέρας**, με βάση τα όρια του `thresholds.ts`:

  |  | Μετρήθηκε κακοκαιρία | Δεν μετρήθηκε |
  | --- | --- | --- |
  | **Προβλέφθηκε** | `hit` | `false_alarm` |
  | **Δεν προβλέφθηκε** | `miss` | `quiet` |

- **Επεισόδιο** = συνεχόμενες μέρες που δεν είναι `quiet`. Οι `quiet` μέρες δεν εμφανίζονται, αλλά μετράνε στα στατιστικά.
- **Ευστοχία ανά `leadDays`**: πόσο πετυχαίνει η πρόγνωση 4, 3, 2 και 1 μέρα πριν.

### Τρέχον: markdown επεισόδια (`src/content/events/`)

- `status`: `watch` → `forecast` → `ongoing` → `verified`
- `forecast.*`: **εύρη** `[min, max]` (rainMm, maxGustKmh, minTempC, maxTempC) + `confidence` + `sources`
- `outcome.*`: **μονές τιμές** από σταθμό + `verdict` (`hit | partial | miss | overforecast`)
- Το schema επιβάλλει: `verified` ⇔ υπάρχει `outcome`, και `window.end >= window.start`
- Ημερομηνίες στο frontmatter πάντα με offset Αθήνας: `2026-12-07T06:00:00+02:00` (το καλοκαίρι `+03:00`)

**Νέα μετρήσιμη παράμετρος** (π.χ. χιόνι σε cm): πρόσθεσέ τη (1) στο `forecast` ως `range.optional()` και στο `outcome` ως `z.number().optional()` στο `content.config.ts` και (2) στο `METRICS` του `lib/labels.ts`. Ο πίνακας σύγκρισης και το scorecard την παίρνουν αυτόματα. Όταν υπάρξει το JSON schema, πρόσθεσέ την και εκεί.

## Σχεδιασμός UI

- Παλέτα «Θερμαϊκός τον χειμώνα», tokens στο `global.css`. Ανοιχτά επεισόδια = σκούρες κάρτες (`--storm`), κλεισμένα = ανοιχτόχρωμες (`--surface`). Η απόχρωση έχει νόημα, μην την αλλάζεις για διακόσμηση.
- Γραμματοσειρά: Commissioner (`@fontsource-variable/commissioner`), με άξονες `FLAR`/`VOLM` μόνο στους τίτλους.
- Το `RangeGauge` είναι το βασικό οπτικό στοιχείο: η λωρίδα είναι το εύρος της πρόγνωσης, η γραμμή η μέτρηση. Πορτοκαλί (`--signal`) μόνο όταν η μέτρηση είναι εκτός εύρους.
- Χωρίς σκιές, gradients, κεφαλαία σε labels ή βελάκια σε links. Οι αρνητικοί αριθμοί γράφονται με «−» (U+2212).
- Πριν θεωρήσεις μια αλλαγή UI έτοιμη, έλεγξέ τη σε 390px πλάτος και σε dark mode.

## Κανόνες

1. **Οι προγνώσεις δεν αλλάζουν ποτέ εκ των υστέρων.** Τα `data/forecasts/*.json` είναι append-only: ένα αρχείο ανά μέρα, και κανένα παλιό αρχείο δεν διορθώνεται ή σβήνεται. Το ίδιο ισχύει για την ενότητα «Πρόγνωση» και το `forecast` ενός markdown επεισοδίου μετά το `window.start`. Το git history είναι η απόδειξη. Αν σου ζητηθεί να αλλάξεις μια παλιά πρόγνωση, πες το πριν το κάνεις.
2. **Κανένα αποτέλεσμα δεν πετιέται.** Οι αστοχίες και οι ψευδείς συναγερμοί μένουν στο αρχείο και στο scorecard.
3. **Το LLM γράφει μόνο κείμενο.** Αριθμούς, κατηγορίες και verdicts τα υπολογίζει ο κώδικας. Το LLM παίρνει JSON, και κάθε αριθμός με μονάδα στο κείμενό του πρέπει να υπάρχει σε αυτό το JSON. Ο έλεγχος γίνεται σε κώδικα.
4. **Η λογική σε καθαρό TypeScript** στο `src/lib/`, χωρίς εξάρτηση από Astro: όρια, κατηγορίες, scoring, schemas. Τη χρησιμοποιούν και το site και το pipeline.
5. **Τα components παίρνουν δεδομένα μόνο από props.** Η πρόσβαση στα δεδομένα γίνεται από ένα σημείο (π.χ. `getForecasts()`), ώστε μια μελλοντική μετάβαση σε Postgres να αλλάξει μόνο αυτό.
6. Όλο το UI κείμενο είναι στα **ελληνικά**, οι ώρες σε 24ωρη μορφή, η ζώνη ώρας `Europe/Athens` (μέσω `lib/format.ts`, ποτέ `toLocaleString` χωρίς timeZone).
7. Πριν θεωρήσεις μια αλλαγή τελειωμένη, τρέξε `npm run build`. Πρέπει να βγάζει 0 errors και 0 warnings.
8. Μην προσθέτεις dependencies χωρίς λόγο. Το project είναι σκόπιμα μικρό.
9. API keys (Anthropic, Meteostat) μόνο σε GitHub Secrets ή σε `.env`, ποτέ στο repo.
10. Τα αρχεία `*-paradeigma-*.md` είναι demo και σβήνονται όταν μπει το πρώτο πραγματικό επεισόδιο.

## Roadmap

Με αυτή τη σειρά, ένα βήμα τη φορά:

1. **Δεδομένα:** Zod schemas για τα JSON πρόγνωσης και μέτρησης, και `getForecasts()` / `getObservations()` στο `src/lib/`.
2. **Pipeline πρόγνωσης:** script που τραβάει την 4ήμερη πρόγνωση από το Open-Meteo και γράφει `data/forecasts/<σήμερα>.json`. Με `--dry-run` τυπώνει χωρίς να γράφει.
3. **Pipeline μετρήσεων:** Meteostat → `data/observations/<χθες>.json`.
4. **Κανόνες:** όρια στο `thresholds.ts`, κατηγορία ανά μέρα, επεισόδια. Backtest σε ιστορικά δεδομένα (π.χ. τον περσινό χειμώνα) πριν ενεργοποιηθεί οτιδήποτε.
5. **UI:** λωρίδα με τις επόμενες 4 μέρες στην αρχική. Scorecard με τις κατηγορίες και την ευστοχία ανά `leadDays`.
6. **GitHub Action:** καθημερινά γύρω στις 06:37 UTC, με `workflow_dispatch` για χειροκίνητη εκτέλεση. Τα JSON γίνονται commit απευθείας.
7. **LLM:** σύντομο σχόλιο για το 4ήμερο κάθε πρωί και απολογισμός όταν κλείνει ένα επεισόδιο, μέσω Claude API με τον έλεγχο αριθμών του κανόνα 3. Τα κείμενα ανοίγουν PR για έλεγχο.

Αργότερα: πιθανότητες από ensemble, δικός σταθμός Ecowitt, ειδοποιήσεις, RSS, Postgres όταν το χρειαστεί κάποιο από αυτά.
