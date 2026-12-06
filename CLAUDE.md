# CLAUDE.md

Ερασιτεχνικό site για κακοκαιρίες στη Θεσσαλονίκη. **Στόχος:** κάθε κακοκαιρία έχει δική της σελίδα. Η καθημερινή 4ήμερη πρόγνωση δείχνει πότε έρχεται μία, και τότε ανοίγει αυτόματα ένα επεισόδιο. Ο συγγραφέας γράφει στη σελίδα του, όποτε έχει χρόνο, τι περιμένει και πώς εξελίσσεται μέρα με τη μέρα. Όταν περάσει, το επεισόδιο πηγαίνει στο αρχείο (human in the loop).

Μετρήσεις σταθμού και ευστοχία (κατηγορίες, scorecard) **αφαιρέθηκαν** στις 6/12/2026. Το [`docs/architecture.md`](docs/architecture.md) περιγράφει ακόμα την προηγούμενη κατεύθυνση: ισχύουν τα μέρη του για το backend, το pipeline και την αποθήκευση, όχι για τις κατηγορίες και την ευστοχία.

## Κατάσταση

- **Τι υπάρχει:** καθημερινό pipeline (GitHub Action) γράφει την 4ήμερη πρόγνωση στο `data/forecasts/` και μετά ανοίγει ή μεγαλώνει επεισόδια (`data/cases/` + πρότυπο κειμένου στο `src/content/cases/`). Η αρχική δείχνει τη λωρίδα των επόμενων 4 ημερών, τα ανοιχτά επεισόδια και τα πρόσφατα του αρχείου. Κάθε επεισόδιο έχει σελίδα (`/events/<id>`) με τα νούμερα της πρόγνωσης, το κείμενο του συγγραφέα και το πώς άλλαξε η πρόγνωση μέρα με τη μέρα.
- **Επόμενο:** LLM για προσχέδιο κειμένου σε κάθε νέο επεισόδιο (με τον κανόνα 3). Δεν έχει ξεκινήσει.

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
npm run new -- 2026-12-14 storm                 # επεισόδιο με το χέρι (μία μέρα, καταιγίδες)
npm run new -- 2026-12-14 2026-12-15 storm,wind "Καταιγίδες Κυριακής"

npm run pipeline:forecast -- --dry-run          # η σημερινή 4ήμερη πρόγνωση, χωρίς να γραφτεί
npm run pipeline:cases -- --dry-run             # ποια επεισόδια θα άνοιγαν ή θα μεγάλωναν με την πιο πρόσφατη πρόγνωση
npm run data:check                              # όλα τα data/*.json περνούν τα schemas, χωρίς επικαλύψεις επεισοδίων
```

Χωρίς `--dry-run`, το pipeline γράφει στο `data/` και στο `src/content/cases/`. Για δοκιμές, το `DATA_DIR` και το `CASES_CONTENT_DIR` δείχνουν αλλού (και το site τα διαβάζει: `DATA_DIR=… CASES_CONTENT_DIR=… npm run dev`).

## Δομή

```
src/
  content.config.ts        Zod schema του frontmatter των κειμένων (collection `cases`)
  content/cases/<id>.md    Το κείμενο του συγγραφέα για κάθε επεισόδιο (εικόνες στο content/cases/<id>/)
  lib/
    schemas.ts             Zod schemas των JSON (ForecastFile, CaseFile), MODELS, METRIC_KEYS, HAZARDS, LEAD_DAYS
    data.ts                getForecasts / getLatestForecast / getCases: το μόνο σημείο που διαβάζει το data/
    thresholds.ts          HAZARD_RULES (όρια ανά φαινόμενο), MIN_MODELS (2 από τα 3)
    outlook.ts             outlook / forecastsFor: εύρη μοντέλων και φαινόμενα ανά μέρα πρόγνωσης
    cases.ts               applyForecast (άνοιγμα/μεγάλωμα), caseStatus, caseView, caseFacts, stillForecast
    case-text.ts           Τα κείμενα που γράφει ο κώδικας από τα νούμερα (factText, backedOffText)
    case-pages.ts          getCasePages: ενώνει JSON + κείμενο για τις σελίδες (το μόνο κομμάτι της lib/ με Astro)
    scale.ts               Κοινή κλίμακα για μπάρες της ίδιας παραμέτρου
    dates.ts               Μέρες και ώρες Αθήνας (athensDate, athensTimestamp, addDaysIso, daysBetween)
    labels.ts              Ελληνικά labels για status/hazards + λίστα METRICS, hazardPhrase
    format.ts              Ημερομηνίες σε Europe/Athens, 24ωρη μορφή, αριθμοί και εύρη με «−»
  components/              ForecastStrip, CaseCard, ForecastHistory, RangeGauge, StatusBadge, HazardList
  layouts/BaseLayout.astro
  pages/                   index, events/[id], archive, about
data/
  forecasts/YYYY-MM-DD.json     Η 4ήμερη πρόγνωση όπως ήταν το πρωί εκείνης της μέρας (append-only)
  cases/<id>.json               Ένα επεισόδιο: μέρες και φαινόμενα (τα γράφει το pipeline, μόνο μεγαλώνουν)
scripts/
  new-case.ts                   Επεισόδιο με το χέρι (npm run new)
  pipeline/
    config.ts                   Σημείο πρόγνωσης και μοντέλα
    forecast.ts                 Open-Meteo → data/forecasts/<σήμερα>.json (δεν ξαναγράφει υπάρχον)
    cases.ts                    Πιο πρόσφατη πρόγνωση → νέα ή μεγαλύτερα επεισόδια
    case-files.ts               Γράφει το JSON και το πρότυπο .md ενός επεισοδίου
    check.ts                    Έλεγχος όλων των JSON
.github/workflows/daily.yml     06:37 UTC: πρόγνωση, επεισόδια, έλεγχος, commit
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

### Επεισόδια

Ένα επεισόδιο είναι δύο αρχεία με το ίδιο `id` (`YYYY-MM-DD-<φαινόμενα>`, π.χ. `2026-12-09-vroxi-anemos`):

- `data/cases/<id>.json` (schema `CaseFileSchema`): `id`, `openedAt`, `openedBy` (`forecast` | `author`), `start`, `end`, `hazards`, `updatedAt`. **Το γράφει μόνο κώδικας** (pipeline ή `npm run new`).
- `src/content/cases/<id>.md`: **του συγγραφέα.** Το pipeline το δημιουργεί μία φορά ως πρότυπο και δεν το ξαναγγίζει (το workflow αποτυγχάνει αν αλλάξει υπάρχον). Frontmatter, όλα προαιρετικά: `title` (αλλιώς φτιάχνεται από φαινόμενα και μέρες), `summary`, `hazards` (επιπλέον φαινόμενα, π.χ. `storm`), `draft`, `cover`. Κείμενο χωρίς σταθερή δομή (πρόταση: «Τι περιμένω», «Ενημερώσεις» με ημερομηνία, «Τι έγινε»). Όσο έχει μόνο σχόλια, η σελίδα λέει «Δεν έχω γράψει ακόμα».

Κανόνες ανοίγματος (`applyForecast` στο `cases.ts`):

- Μια μέρα της πρόγνωσης έχει κακοκαιρία όταν τουλάχιστον `MIN_MODELS` (2) από τα 3 μοντέλα ξεπερνούν ένα όριο του `HAZARD_RULES`. Από την πρώτη μέρα που φαίνεται, δηλαδή ως και 4 μέρες πριν.
- Συνεχόμενες μέρες με κακοκαιρία = ένα επεισόδιο. Νέες μέρες που επικαλύπτουν ή ακουμπούν ένα επεισόδιο το μεγαλώνουν. Με έστω και μία μέρα κενό ανοίγει νέο.
- Ένα επεισόδιο δεν μικραίνει και δεν σβήνεται. Αν η πρόγνωση υποχωρήσει, μένει, και η σελίδα το γράφει (`stillForecast`).
- Δύο επεισόδια δεν ενώνονται ούτε επικαλύπτονται (`data:check`).
- Rain/wind/cold/heat βγαίνουν από την πρόγνωση. Storm/snow/fog/hail μόνο με το χέρι (`npm run new` ή `hazards` στο .md).

Φάση (`caseStatus`, από τις ημερομηνίες κατά το build): `upcoming` (Έρχεται) → `ongoing` (Σε εξέλιξη) → `closed` (Στο αρχείο), μετά την τελευταία μέρα. Δεν γράφεται πουθενά. Το site ξαναχτίζεται κάθε πρωί με το commit του Action.

Τα νούμερα της σελίδας (`caseFacts`, `ForecastHistory`) υπολογίζονται κάθε φορά από τα `data/forecasts/`. Για μέρες που πέρασαν δεν υπάρχει νεότερη πρόγνωση, άρα «παγώνουν» μόνα τους.

**Νέα παράμετρος πρόγνωσης** (π.χ. χιόνι σε cm): πρόσθεσέ τη (1) στο `METRICS` και στο `METRIC_SHORT` του `lib/labels.ts`, (2) στο `METRIC_KEYS` και στο `DailyValuesSchema` του `lib/schemas.ts`, (3) στα `VARIABLES` του `forecast.ts`, και (4) αν ανοίγει επεισόδια, ένα όριο στο `HAZARD_RULES`. Τα παλιά JSON δεν θα έχουν το νέο πεδίο: κάν' το `.nullable().optional()` και όχι υποχρεωτικό, γιατί οι παλιές προγνώσεις δεν αλλάζουν.

## Σχεδιασμός UI

- Παλέτα «Θερμαϊκός τον χειμώνα», tokens στο `global.css`. Ανοιχτά επεισόδια και μέρες της λωρίδας με κακοκαιρία = σκούρες κάρτες (`--storm`), αρχείο = ανοιχτόχρωμες (`--surface`). Η απόχρωση έχει νόημα, μην την αλλάζεις για διακόσμηση.
- Γραμματοσειρά: Commissioner (`@fontsource-variable/commissioner`), με άξονες `FLAR`/`VOLM` μόνο στους τίτλους.
- Το `RangeGauge` είναι το βασικό οπτικό στοιχείο: η λωρίδα είναι το εύρος της πρόγνωσης, η κάθετη γραμμή (`threshold`) το όριο.
- Χωρίς σκιές, gradients, κεφαλαία σε labels ή βελάκια σε links. Οι αρνητικοί αριθμοί γράφονται με «−» (U+2212).
- Πριν θεωρήσεις μια αλλαγή UI έτοιμη, έλεγξέ τη σε 390px πλάτος και σε dark mode.

## Κανόνες

1. **Οι προγνώσεις δεν αλλάζουν ποτέ εκ των υστέρων.** Τα `data/forecasts/*.json` είναι append-only: ένα αρχείο ανά μέρα, και κανένα παλιό αρχείο δεν διορθώνεται ή σβήνεται. Τα νούμερα των επεισοδίων υπολογίζονται από αυτά, ποτέ δεν γράφονται με το χέρι. Το git history είναι η απόδειξη. Αν σου ζητηθεί να αλλάξεις μια παλιά πρόγνωση, πες το πριν το κάνεις.
2. **Κανένα επεισόδιο δεν πετιέται ούτε μικραίνει.** Και όσα δεν ήρθαν μένουν στο αρχείο. Το κείμενο (`src/content/cases/*.md`) είναι του συγγραφέα: ο κώδικας μόνο δημιουργεί το πρότυπο.
3. **Το LLM γράφει μόνο κείμενο.** Αριθμούς τους υπολογίζει ο κώδικας. Το LLM παίρνει JSON, και κάθε αριθμός με μονάδα στο κείμενό του πρέπει να υπάρχει σε αυτό το JSON. Ο έλεγχος γίνεται σε κώδικα.
4. **Η λογική σε καθαρό TypeScript** στο `src/lib/`, χωρίς εξάρτηση από Astro: όρια, schemas, υπολογισμοί πάνω στην πρόγνωση. Τη χρησιμοποιούν και το site και το pipeline.
5. **Τα components παίρνουν δεδομένα μόνο από props.** Η πρόσβαση στα δεδομένα γίνεται από ένα σημείο (π.χ. `getForecasts()`), ώστε μια μελλοντική μετάβαση σε Postgres να αλλάξει μόνο αυτό.
6. Όλο το UI κείμενο είναι στα **ελληνικά**, οι ώρες σε 24ωρη μορφή, η ζώνη ώρας `Europe/Athens` (μέσω `lib/format.ts`, ποτέ `toLocaleString` χωρίς timeZone).
7. Πριν θεωρήσεις μια αλλαγή τελειωμένη, τρέξε `npm run build`. Πρέπει να βγάζει 0 errors και 0 warnings.
8. Μην προσθέτεις dependencies χωρίς λόγο. Το project είναι σκόπιμα μικρό.
9. API keys (Anthropic) μόνο σε GitHub Secrets ή σε `.env`, ποτέ στο repo. Το Open-Meteo δεν χρειάζεται key.

## Roadmap

1. ✓ **Αφαίρεση** μετρήσεων σταθμού και ευστοχίας (6/12/2026).
2. ✓ **Επεισόδια από την πρόγνωση**: αυτόματο άνοιγμα, σελίδα με νούμερα και ιστορικό πρόγνωσης, κείμενο του συγγραφέα, αρχείο.
3. **LLM για προσχέδιο κειμένου** σε κάθε νέο επεισόδιο, με τον κανόνα 3. Το προσχέδιο θα μπαίνει στο πρότυπο του .md, που μένει του συγγραφέα.

Αργότερα: RSS, ειδοποιήσεις (π.χ. όταν ανοίγει επεισόδιο), Postgres όταν το χρειαστεί κάποιο από αυτά.
