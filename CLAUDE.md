# CLAUDE.md

Ερασιτεχνικό site για κακοκαιρίες στη Θεσσαλονίκη. **Στόχος:** μια κυλιόμενη 4ήμερη πρόγνωση που αποθηκεύεται κάθε μέρα και συγκρίνεται με τις μετρήσεις. Έτσι φαίνεται η ευστοχία ανάλογα με το πόσες μέρες πριν έγινε η πρόγνωση. Τα επεισόδια δεν ορίζονται με το χέρι, προκύπτουν από τα δεδομένα.

**Η αρχιτεκτονική και οι αποφάσεις είναι στο [`docs/architecture.md`](docs/architecture.md). Διάβασέ το πριν αλλάξεις κάτι στο μοντέλο δεδομένων ή στο pipeline.**

## Κατάσταση

- **Τι υπάρχει:** τα βήματα 1–6 του Roadmap. Καθημερινό pipeline (GitHub Action) γράφει πρόγνωση και μετρήσεις σε JSON στο `data/`. Η αρχική δείχνει τη λωρίδα των επόμενων 4 ημερών, το scorecard το σφάλμα ανά `leadDays`.
- **Τα όρια δεν είναι τελικά:** `THRESHOLDS_FINAL = false` στο `thresholds.ts`. Όσο είναι `false`, το site δεν δείχνει κατηγορίες (hit/miss…) ούτε επεισόδια από τα δεδομένα. Γίνεται `true` μόνο μετά από backtest με αρκετές μετρήσεις (βλ. «Γνωστά προβλήματα»).
- Τα χειροκίνητα markdown επεισόδια (`src/content/events/`) συνεχίζουν να δουλεύουν, για προσωπικά κείμενα πάνω σε ένα επεισόδιο.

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
- Μετρήσεις: Meteostat, σταθμός 16622 (αεροδρόμιο Μακεδονία), από τα δημόσια time-series dumps (`data.meteostat.net/daily/{έτος}/16622.csv.gz`, χωρίς API key). Άδεια CC BY-NC 4.0. **Χωρίς** συμπλήρωση κενών από μοντέλο: κάθε τιμή έχει στήλη `_source`, και κρατιέται μόνο αν όλες οι πηγές της είναι στο `OBSERVED_SOURCES`. Το `dwd_mosmix` είναι μοντέλο και απορρίπτεται.
- LLM: Claude API, μόνο για κείμενα.

## Εντολές

```bash
npm run dev                                     # localhost:4321, δείχνει και τα drafts
npm run build                                   # astro check + build (πρέπει να περνάει χωρίς errors)
npm run new -- 2026-12-14 "Καταιγίδες Κυριακής" # νέο επεισόδιο (status: watch, draft: true)

npm run pipeline:forecast -- --dry-run          # η σημερινή 4ήμερη πρόγνωση, χωρίς να γραφτεί
npm run pipeline:observations -- --dry-run      # μετρήσεις των τελευταίων 21 ημερών (ή --date / --days)
npm run data:check                              # όλα τα data/*.json περνούν τα schemas
npm run backtest -- --ecmwf ecmwf_ifs025        # τα όρια σε ιστορικά δεδομένα (default: ο περσινός χειμώνας)
```

Χωρίς `--dry-run`, τα pipeline γράφουν στο `data/`. Για δοκιμές, το `DATA_DIR` δείχνει αλλού. Για προεπισκόπηση του site με τα δεδομένα του περσινού χειμώνα: `npm run backtest -- --ecmwf ecmwf_ifs025 --out ../preview-data` και μετά `DATA_DIR=../preview-data npm run dev`. Το backtest αρνείται να γράψει μέσα στο `data/`.

## Δομή

```
src/
  content.config.ts        Zod schema των επεισοδίων (η πηγή αλήθειας για το frontmatter)
  content/events/*.md      Ένα αρχείο ανά επεισόδιο: YYYY-MM-DD-slug.md (ημερομηνία έναρξης)
  lib/
    schemas.ts             Zod schemas των JSON (ForecastFile, ObservationFile), MODELS, METRIC_KEYS, LEAD_DAYS
    data.ts                getForecasts / getObservations: το μόνο σημείο που διαβάζει το data/ (DATA_DIR για δοκιμές)
    thresholds.ts          Όρια ανά φαινόμενο, MODEL_AGREEMENT, THRESHOLDS_FINAL
    verification.ts        verifyDays, findEpisodes, accuracyByLead, errorByLead, outlook
    dates.ts               Μέρες και ώρες Αθήνας (athensDate, athensTimestamp, addDaysIso)
    events.ts              getEvents / activeEvents / verifiedEvents (φιλτράρει drafts στο production)
    scoring.ts             compareMetrics (πρόγνωση vs πραγματικό), buildScorecard (markdown επεισόδια)
    labels.ts              Ελληνικά labels για status/hazards/verdicts/κατηγορίες + λίστα METRICS
    format.ts              Ημερομηνίες σε Europe/Athens, 24ωρη μορφή, αριθμοί με «−»
  components/              ForecastStrip, EpisodeCard, BarList, EventCard, RangeGauge, StatusBadge, HazardList, ForecastVsOutcome
  layouts/BaseLayout.astro
  pages/                   index, events/[...slug], archive, scorecard, about
data/
  forecasts/YYYY-MM-DD.json     Η 4ήμερη πρόγνωση όπως ήταν το πρωί εκείνης της μέρας (append-only)
  observations/YYYY-MM-DD.json  Μετρήσεις σταθμού για εκείνη τη μέρα (συμπληρώνονται όσο φτάνουν, δεν σβήνονται)
scripts/
  new-event.mjs                 Generator νέου επεισοδίου
  pipeline/
    config.ts                   Σημείο πρόγνωσης, μοντέλα, σταθμός, ποιες πηγές του Meteostat είναι μετρήσεις
    forecast.ts                 Open-Meteo → data/forecasts/<σήμερα>.json (δεν ξαναγράφει υπάρχον)
    observations.ts             Meteostat → data/observations/<μέρα>.json, για τις τελευταίες 21 μέρες
    meteostat.ts                Ανάγνωση των dumps του Meteostat και φιλτράρισμα των πηγών
    backtest.ts                 Τα όρια σε ιστορικά δεδομένα (Open-Meteo Previous Runs + Meteostat)
    check.ts                    Έλεγχος όλων των JSON
.github/workflows/daily.yml     06:37 UTC: πρόγνωση, μετρήσεις, έλεγχος, commit στο data/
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

`data/observations/2026-12-06.json`, τι μετρήθηκε εκείνη τη μέρα:

```json
{
  "date": "2026-12-06",
  "station": { "id": "16622", "name": "Αεροδρόμιο Μακεδονία" },
  "fetchedAt": "2026-12-15T08:37:00+02:00",
  "rainMm": null, "maxGustKmh": null, "minTempC": 2.4, "maxTempC": 10.8,
  "sources": { "rainMm": null, "maxGustKmh": null, "minTempC": "ghcnh", "maxTempC": "ghcnh metar" }
}
```

- Κάθε τιμή (μοντέλου ή μέτρησης) μπορεί να είναι `null` = λείπει. Ποτέ 0 στη θέση του κενού.
- Το όνομα του αρχείου είναι η μέρα: για πρόγνωση η μέρα έκδοσης (ίδια με το `issuedAt`), για μέτρηση η μέρα που μετρήθηκε. Το `data.ts` το ελέγχει.
- Μια μέτρηση γράφεται μόλις υπάρξει έστω μία τιμή, και συμπληρώνεται σε επόμενες εκτελέσεις. Μια τιμή που γράφτηκε δεν σβήνεται.

Τι υπολογίζεται από αυτά (σε κώδικα, ποτέ με το χέρι):

- **Εύρος πρόγνωσης** για μια μέρα και ένα `leadDays` (1–4): `[min, max]` των μοντέλων. Το εύρος είναι η διαφωνία τους.
- **Προβλέφθηκε** ένα φαινόμενο, όταν το δίνει τουλάχιστον το `MODEL_AGREEMENT` των διαθέσιμων μοντέλων (0.5 = δύο από τα τρία).
- **Κατηγορία κάθε μέρας**, με βάση τα όρια του `thresholds.ts`, χωριστά για κάθε φαινόμενο και κάθε `leadDays`. Χωρίς μέτρηση, η κατηγορία είναι `null` και δεν μετράει:

  |  | Μετρήθηκε κακοκαιρία | Δεν μετρήθηκε |
  | --- | --- | --- |
  | **Προβλέφθηκε** | `hit` | `false_alarm` |
  | **Δεν προβλέφθηκε** | `miss` | `quiet` |

- **Επεισόδιο** = συνεχόμενες μέρες όπου κάποια πρόγνωση (οποιουδήποτε `leadDays`) ή η μέτρηση ξεπέρασε κάποιο όριο. Ανοιχτό όσο δεν έχει τελειώσει ή περιμένει μετρήσεις (ως 21 μέρες). Οι `quiet` μέρες δεν εμφανίζονται, αλλά μετράνε στα στατιστικά.
- **Ευστοχία ανά `leadDays`**: CSI = hit / (hit + miss + false_alarm), μαζί με POD και FAR. Χωρίς τις `quiet`, αλλιώς βγαίνει πάντα κοντά στο 100%.
- **Σφάλμα ανά `leadDays`**: μέσο απόλυτο σφάλμα της διάμεσης τιμής των μοντέλων, και πόσο συχνά η μέτρηση πέφτει μέσα στο εύρος τους. Μετράει όλες τις μέρες, οπότε δίνει εικόνα πριν υπάρξουν κακοκαιρίες.

### Τρέχον: markdown επεισόδια (`src/content/events/`)

- `status`: `watch` → `forecast` → `ongoing` → `verified`
- `forecast.*`: **εύρη** `[min, max]` (rainMm, maxGustKmh, minTempC, maxTempC) + `confidence` + `sources`
- `outcome.*`: **μονές τιμές** από σταθμό + `verdict` (`hit | partial | miss | overforecast`)
- Το schema επιβάλλει: `verified` ⇔ υπάρχει `outcome`, και `window.end >= window.start`
- Ημερομηνίες στο frontmatter πάντα με offset Αθήνας: `2026-12-07T06:00:00+02:00` (το καλοκαίρι `+03:00`)

**Νέα μετρήσιμη παράμετρος** (π.χ. χιόνι σε cm): πρόσθεσέ τη (1) στο `forecast` ως `range.optional()` και στο `outcome` ως `z.number().optional()` στο `content.config.ts`, (2) στο `METRICS` και στο `METRIC_SHORT` του `lib/labels.ts`, (3) στο `METRIC_KEYS`, στο `DailyValuesSchema` και στο `SourcesSchema` του `lib/schemas.ts`, και (4) στα `VARIABLES` του `forecast.ts`, `COLUMNS` του `meteostat.ts` και `HOURLY` του `backtest.ts`. Τα παλιά JSON δεν θα έχουν το νέο πεδίο: κάν' το `.nullable().optional()` και όχι υποχρεωτικό, γιατί οι παλιές προγνώσεις δεν αλλάζουν.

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
9. API keys (Anthropic) μόνο σε GitHub Secrets ή σε `.env`, ποτέ στο repo. Το Meteostat και το Open-Meteo δεν χρειάζονται key.
10. Τα αρχεία `*-paradeigma-*.md` είναι demo και σβήνονται όταν μπει το πρώτο πραγματικό επεισόδιο.

## Γνωστά προβλήματα

- **Το Meteostat δεν δίνει μετρημένη βροχή ούτε ριπές για τον σταθμό 16622.** Η βροχή είναι σχεδόν πάντα από το μοντέλο DWD MOSMIX (απορρίπτεται), και ριπές σχεδόν δεν υπάρχουν. Τον χειμώνα 2025–26: 0 μέρες με μετρημένη βροχή, 1 με ριπή. Οι θερμοκρασίες έρχονται κανονικά, με καθυστέρηση ~10 ημερών. Χωρίς άλλη πηγή για βροχή και ριπές, τα όρια βροχής και ανέμου δεν μπορούν να ελεγχθούν και το `THRESHOLDS_FINAL` μένει `false`.
- **Το σημείο της πρόγνωσης (κέντρο) δεν είναι το σημείο της μέτρησης (αεροδρόμιο, ~13 km νοτιοανατολικά).** Η απόφαση πρέπει να παρθεί πριν γίνει commit η πρώτη πρόγνωση, γιατί οι προγνώσεις δεν αλλάζουν μετά.
- Τα αρχειοθετημένα runs του Open-Meteo δεν έχουν το `ecmwf_ifs` πριν το φθινόπωρο του 2025 ούτε ριπές ECMWF. Στο backtest χρησιμοποίησε `--ecmwf ecmwf_ifs025`.

## Roadmap

Με αυτή τη σειρά, ένα βήμα τη φορά:

1. ✓ **Δεδομένα:** Zod schemas για τα JSON πρόγνωσης και μέτρησης, και `getForecasts()` / `getObservations()` στο `src/lib/`.
2. ✓ **Pipeline πρόγνωσης:** script που τραβάει την 4ήμερη πρόγνωση από το Open-Meteo και γράφει `data/forecasts/<σήμερα>.json`. Με `--dry-run` τυπώνει χωρίς να γράφει.
3. ✓ **Pipeline μετρήσεων:** Meteostat → `data/observations/<μέρα>.json`, με επανέλεγχο των τελευταίων 21 ημερών.
4. **Κανόνες:** ✓ όρια στο `thresholds.ts`, κατηγορία ανά μέρα, επεισόδια, backtest. Μένει: πηγή για βροχή και ριπές, ρύθμιση των ορίων, `THRESHOLDS_FINAL = true`.
5. ✓ **UI:** λωρίδα με τις επόμενες 4 μέρες στην αρχική. Scorecard με το σφάλμα ανά `leadDays`, και με τις κατηγορίες όταν τα όρια γίνουν τελικά.
6. ✓ **GitHub Action:** καθημερινά γύρω στις 06:37 UTC, με `workflow_dispatch` για χειροκίνητη εκτέλεση. Τα JSON γίνονται commit απευθείας.
7. **LLM:** σύντομο σχόλιο για το 4ήμερο κάθε πρωί και απολογισμός όταν κλείνει ένα επεισόδιο, μέσω Claude API με τον έλεγχο αριθμών του κανόνα 3. Τα κείμενα ανοίγουν PR για έλεγχο.

Αργότερα: πιθανότητες από ensemble, δικός σταθμός Ecowitt, ειδοποιήσεις, RSS, Postgres όταν το χρειαστεί κάποιο από αυτά.
