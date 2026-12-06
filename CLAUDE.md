# CLAUDE.md

Ερασιτεχνικό site για κακοκαιρίες στη Θεσσαλονίκη. **Στόχος:** κάθε κακοκαιρία έχει δική της σελίδα. Η καθημερινή 4ήμερη πρόγνωση δείχνει πότε έρχεται μία, και τότε ανοίγει ένα επεισόδιο. Ο συγγραφέας γράφει στη σελίδα του πώς εξελίσσεται, μέρα με τη μέρα, και όταν τελειώσει το κλείνει και πηγαίνει στο αρχείο (human in the loop).

Μετρήσεις σταθμού και ευστοχία (κατηγορίες, scorecard) **αφαιρέθηκαν** στις 6/12/2026. Το [`docs/architecture.md`](docs/architecture.md) περιγράφει ακόμα την προηγούμενη κατεύθυνση: ισχύουν τα μέρη του για το backend, το pipeline και την αποθήκευση, όχι για τις κατηγορίες και την ευστοχία.

## Κατάσταση

- **Τι υπάρχει:** καθημερινό pipeline (GitHub Action) γράφει την 4ήμερη πρόγνωση σε JSON στο `data/forecasts/`. Η αρχική δείχνει τη λωρίδα των επόμενων 4 ημερών, τα ανοιχτά επεισόδια και τους πρόσφατους απολογισμούς. Τα επεισόδια είναι markdown (`src/content/events/`) και ανοίγουν με το χέρι (`npm run new`).
- **Υπό συζήτηση:** πώς η πρόγνωση εντοπίζει μια κακοκαιρία και ανοίγει επεισόδιο. Τα όρια του `thresholds.ts` και το `isPredicted` του `outlook.ts` είναι η αφετηρία, αλλά δεν χρησιμοποιούνται ακόμα στο site. Μην υλοποιήσεις τέτοια λογική πριν συμφωνηθεί.

## Stack

- Astro 7, static output, χωρίς UI framework
- Content Collections με Zod schema (`src/content.config.ts`)
- Plain CSS με custom properties (`src/styles/global.css`) και scoped `<style>` ανά component. Όχι Tailwind
- Deploy: Vercel (static)
- Package manager: **npm**
- Backend: προγραμματισμένη εργασία σε GitHub Actions, μία φορά τη μέρα, σε Node + TypeScript. **Όχι** API server.
- Δεδομένα: append-only JSON στο repo (`data/`). Βάση δεν μπαίνει χωρίς ρητή απόφαση (ανοιχτό θέμα στο `docs/architecture.md`). Αν μπει, Postgres, όχι NoSQL.
- Τα scripts του pipeline είναι `.ts` και τρέχουν απευθείας με `node` (type stripping, Node ≥ 22.18), χωρίς build ή `tsx`. Γι' αυτό: imports με κατάληξη `.ts`, σχετικά paths (όχι `@/`) σε ό,τι φορτώνει το pipeline, και μόνο «erasable» TypeScript (`erasableSyntaxOnly`: όχι `enum`, `namespace`, parameter properties).
- Πρόγνωση: Open-Meteo (`ecmwf_ifs`, `gfs_seamless`, `icon_seamless`, ρυθμίσεις στο `scripts/pipeline/config.ts`). Δωρεάν για μη εμπορική χρήση, με άδεια CC BY 4.0, άρα attribution στο footer (υπάρχει).
- LLM: Claude API, μόνο για κείμενα (δεν χρησιμοποιείται ακόμα).

## Εντολές

```bash
npm run dev                                     # localhost:4321, δείχνει και τα drafts
npm run build                                   # astro check + build (πρέπει να περνάει χωρίς errors)
npm run new -- 2026-12-14 "Καταιγίδες Κυριακής" # νέο επεισόδιο (status: watch, draft: true)

npm run pipeline:forecast -- --dry-run          # η σημερινή 4ήμερη πρόγνωση, χωρίς να γραφτεί
npm run data:check                              # όλα τα data/*.json περνούν τα schemas
```

Χωρίς `--dry-run`, το pipeline γράφει στο `data/`. Για δοκιμές, το `DATA_DIR` δείχνει αλλού.

## Δομή

```
src/
  content.config.ts        Zod schema των επεισοδίων (η πηγή αλήθειας για το frontmatter)
  content/events/*.md      Ένα αρχείο ανά επεισόδιο: YYYY-MM-DD-slug.md (ημερομηνία έναρξης)
  lib/
    schemas.ts             Zod schema του JSON πρόγνωσης (ForecastFile), MODELS, METRIC_KEYS, LEAD_DAYS
    data.ts                getForecasts / getLatestForecast: το μόνο σημείο που διαβάζει το data/ (DATA_DIR για δοκιμές)
    outlook.ts             outlook (οι μέρες μιας πρόγνωσης), modelRange, isPredicted
    thresholds.ts          Όρια ανά φαινόμενο, MODEL_AGREEMENT (πρόταση, δεν χρησιμοποιείται ακόμα)
    dates.ts               Μέρες και ώρες Αθήνας (athensDate, athensTimestamp, addDaysIso)
    events.ts              getEvents / activeEvents / verifiedEvents (φιλτράρει drafts στο production)
    labels.ts              Ελληνικά labels για status/hazards/confidence + λίστα METRICS
    format.ts              Ημερομηνίες σε Europe/Athens, 24ωρη μορφή, αριθμοί και εύρη με «−»
  components/              ForecastStrip, EventCard, ForecastSummary, RangeGauge, StatusBadge, HazardList
  layouts/BaseLayout.astro
  pages/                   index, events/[...slug], archive, about
data/
  forecasts/YYYY-MM-DD.json     Η 4ήμερη πρόγνωση όπως ήταν το πρωί εκείνης της μέρας (append-only)
scripts/
  new-event.mjs                 Generator νέου επεισοδίου
  pipeline/
    config.ts                   Σημείο πρόγνωσης και μοντέλα
    forecast.ts                 Open-Meteo → data/forecasts/<σήμερα>.json (δεν ξαναγράφει υπάρχον)
    check.ts                    Έλεγχος όλων των JSON
.github/workflows/daily.yml     06:37 UTC: πρόγνωση, έλεγχος, commit στο data/
```

## Μοντέλο δεδομένων

### JSON (`data/`, schema στο `src/lib/schemas.ts`)

`data/forecasts/2026-12-06.json`, η πρόγνωση που βγήκε εκείνο το πρωί για τις επόμενες 4 μέρες:

```json
{
  "issuedAt": "2026-12-06T08:37:00+02:00",
  "location": { "name": "Θεσσαλονίκη, κέντρο", "lat": 40.64, "lon": 22.94 },
  "source": { "name": "Open-Meteo", "models": { "ecmwf": "ecmwf_ifs", "gfs": "gfs_seamless", "icon": "icon_seamless" } },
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

- Κάθε τιμή μοντέλου μπορεί να είναι `null` = λείπει. Ποτέ 0 στη θέση του κενού.
- Το όνομα του αρχείου είναι η μέρα έκδοσης, ίδια με το `issuedAt`. Το `data.ts` το ελέγχει.
- **Εύρος πρόγνωσης** για μια μέρα: `[min, max]` των μοντέλων, υπολογισμένο σε κώδικα. Το εύρος είναι η διαφωνία τους.

### Markdown επεισόδια (`src/content/events/`)

- `status`: `watch` → `forecast` → `ongoing` → `verified` (κλεισμένο, με απολογισμό στο κείμενο)
- `forecast.*`: **εύρη** `[min, max]` (rainMm, maxGustKmh, minTempC, maxTempC) + `confidence` + `sources`
- Ενότητες κειμένου: «Πρόγνωση», «Ενημερώσεις» (με ημερομηνία), «Απολογισμός»
- Το schema επιβάλλει `window.end >= window.start`
- Ημερομηνίες στο frontmatter πάντα με offset Αθήνας: `2026-12-07T06:00:00+02:00` (το καλοκαίρι `+03:00`)

**Νέα παράμετρος πρόγνωσης** (π.χ. χιόνι σε cm): πρόσθεσέ τη (1) στο `forecast` ως `range.optional()` στο `content.config.ts`, (2) στο `METRICS` και στο `METRIC_SHORT` του `lib/labels.ts`, (3) στο `METRIC_KEYS` και στο `DailyValuesSchema` του `lib/schemas.ts`, και (4) στα `VARIABLES` του `forecast.ts`. Τα παλιά JSON δεν θα έχουν το νέο πεδίο: κάν' το `.nullable().optional()` και όχι υποχρεωτικό, γιατί οι παλιές προγνώσεις δεν αλλάζουν.

## Σχεδιασμός UI

- Παλέτα «Θερμαϊκός τον χειμώνα», tokens στο `global.css`. Ανοιχτά επεισόδια = σκούρες κάρτες (`--storm`), κλεισμένα = ανοιχτόχρωμες (`--surface`). Η απόχρωση έχει νόημα, μην την αλλάζεις για διακόσμηση.
- Γραμματοσειρά: Commissioner (`@fontsource-variable/commissioner`), με άξονες `FLAR`/`VOLM` μόνο στους τίτλους.
- Το `RangeGauge` είναι το βασικό οπτικό στοιχείο: η λωρίδα είναι το εύρος της πρόγνωσης.
- Χωρίς σκιές, gradients, κεφαλαία σε labels ή βελάκια σε links. Οι αρνητικοί αριθμοί γράφονται με «−» (U+2212).
- Πριν θεωρήσεις μια αλλαγή UI έτοιμη, έλεγξέ τη σε 390px πλάτος και σε dark mode.

## Κανόνες

1. **Οι προγνώσεις δεν αλλάζουν ποτέ εκ των υστέρων.** Τα `data/forecasts/*.json` είναι append-only: ένα αρχείο ανά μέρα, και κανένα παλιό αρχείο δεν διορθώνεται ή σβήνεται. Το ίδιο ισχύει για την ενότητα «Πρόγνωση» και το `forecast` ενός markdown επεισοδίου μετά το `window.start`. Το git history είναι η απόδειξη. Αν σου ζητηθεί να αλλάξεις μια παλιά πρόγνωση, πες το πριν το κάνεις.
2. **Κανένα επεισόδιο δεν πετιέται.** Και όσα δεν εξελίχθηκαν όπως προβλέφθηκε μένουν στο αρχείο.
3. **Το LLM γράφει μόνο κείμενο.** Αριθμούς τους υπολογίζει ο κώδικας. Το LLM παίρνει JSON, και κάθε αριθμός με μονάδα στο κείμενό του πρέπει να υπάρχει σε αυτό το JSON. Ο έλεγχος γίνεται σε κώδικα.
4. **Η λογική σε καθαρό TypeScript** στο `src/lib/`, χωρίς εξάρτηση από Astro: όρια, schemas, υπολογισμοί πάνω στην πρόγνωση. Τη χρησιμοποιούν και το site και το pipeline.
5. **Τα components παίρνουν δεδομένα μόνο από props.** Η πρόσβαση στα δεδομένα γίνεται από ένα σημείο (π.χ. `getForecasts()`), ώστε μια μελλοντική μετάβαση σε Postgres να αλλάξει μόνο αυτό.
6. Όλο το UI κείμενο είναι στα **ελληνικά**, οι ώρες σε 24ωρη μορφή, η ζώνη ώρας `Europe/Athens` (μέσω `lib/format.ts`, ποτέ `toLocaleString` χωρίς timeZone).
7. Πριν θεωρήσεις μια αλλαγή τελειωμένη, τρέξε `npm run build`. Πρέπει να βγάζει 0 errors και 0 warnings.
8. Μην προσθέτεις dependencies χωρίς λόγο. Το project είναι σκόπιμα μικρό.
9. API keys (Anthropic) μόνο σε GitHub Secrets ή σε `.env`, ποτέ στο repo. Το Open-Meteo δεν χρειάζεται key.
10. Τα αρχεία `*-paradeigma-*.md` είναι demo και σβήνονται όταν μπει το πρώτο πραγματικό επεισόδιο.

## Roadmap

1. ✓ **Αφαίρεση** μετρήσεων σταθμού και ευστοχίας (pipeline μετρήσεων, backtest, scorecard, `outcome`/`verdict`).
2. **Συζήτηση** της νέας λογικής: πότε η πρόγνωση ανοίγει επεισόδιο, πώς το ενημερώνει ο συγγραφέας, πότε κλείνει και πηγαίνει στο αρχείο.
3. **Υλοποίηση** της λογικής που θα συμφωνηθεί, ένα βήμα τη φορά.

Αργότερα: RSS, ειδοποιήσεις, LLM για προσχέδια κειμένων (με τον κανόνα 3), Postgres όταν το χρειαστεί κάποιο από αυτά.
