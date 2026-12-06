/**
 * Πρόγνωση vs μέτρηση για την κυλιόμενη 4ήμερη πρόγνωση: κατηγορία κάθε μέρας, επεισόδια, ευστοχία ανά `leadDays`.
 * Καθαρό TypeScript, χωρίς Astro. Το χρησιμοποιούν το site, το pipeline και το backtest.
 */
import { addDaysIso, daysBetween } from "./dates.ts";
import {
  LEAD_DAYS,
  METRIC_KEYS,
  MODELS,
  type DailyValues,
  type ForecastFile,
  type LeadDays,
  type MetricKey,
  type Model,
  type ObservationFile,
} from "./schemas.ts";
import { exceeds, HAZARD_RULES, MODEL_AGREEMENT, type HazardRule } from "./thresholds.ts";

export type Hazard = HazardRule["hazard"];

/**
 * Πόσες μέρες πίσω ξανακοιτάει το pipeline για μετρήσεις που άργησαν. Μετά από αυτό, μια μέτρηση που λείπει
 * δεν θα έρθει, και το επεισόδιο κλείνει χωρίς αυτήν.
 */
export const OBSERVATION_LOOKBACK_DAYS = 21;

/**
 * |                 | Μετρήθηκε     | Δεν μετρήθηκε |
 * | Προβλέφθηκε     | hit           | false_alarm   |
 * | Δεν προβλέφθηκε | miss          | quiet         |
 */
export const CATEGORIES = ["hit", "miss", "false_alarm", "quiet"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Settings {
  rules: readonly HazardRule[];
  agreement: number;
}
export const DEFAULT_SETTINGS: Settings = { rules: HAZARD_RULES, agreement: MODEL_AGREEMENT };

export type Range = readonly [number, number];

export interface HazardVerdict {
  hazard: Hazard;
  /** `null` αν κανένα μοντέλο δεν έδωσε τιμή. */
  predicted: boolean | null;
  /** `null` αν η μέτρηση λείπει (ακόμα, ή επειδή ο σταθμός δεν τη δίνει). */
  observed: boolean | null;
  /** `null` όταν λείπει η πρόγνωση ή η μέτρηση. */
  category: Category | null;
}

export interface LeadForecast {
  leadDays: LeadDays;
  issuedAt: string;
  models: Record<Model, DailyValues>;
  /** `[min, max]` των μοντέλων ανά παράμετρο: η διαφωνία τους. `null` αν κανένα δεν έδωσε τιμή. */
  ranges: Record<MetricKey, Range | null>;
  hazards: HazardVerdict[];
  /** Η κατηγορία της μέρας για αυτή την πρόγνωση, από τις κατηγορίες των φαινομένων. */
  category: Category | null;
}

export interface VerifiedDay {
  date: string;
  observation?: ObservationFile;
  /** Από την παλαιότερη (4 μέρες πριν) στην πιο πρόσφατη (1 μέρα πριν). */
  leads: LeadForecast[];
  predictedHazards: Hazard[];
  observedHazards: Hazard[];
  /** Μέρα επεισοδίου: κάποια πρόγνωση ή η μέτρηση ξεπέρασε κάποιο όριο. */
  flagged: boolean;
}

export interface Episode {
  start: string;
  end: string;
  days: VerifiedDay[];
  hazards: Hazard[];
  /** Ανοιχτό: δεν έχει τελειώσει ή περιμένει ακόμα μετρήσεις. */
  open: boolean;
}

const nonNull = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined;

export function modelRange(models: Record<Model, DailyValues>, metric: MetricKey): Range | null {
  const vals = MODELS.map((m) => models[m][metric]).filter(nonNull);
  return vals.length ? [Math.min(...vals), Math.max(...vals)] : null;
}

export function modelMedian(models: Record<Model, DailyValues>, metric: MetricKey): number | null {
  const vals = MODELS.map((m) => models[m][metric])
    .filter(nonNull)
    .sort((a, b) => a - b);
  if (!vals.length) return null;
  const mid = vals.length >> 1;
  return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
}

export function isPredicted(models: Record<Model, DailyValues>, rule: HazardRule, agreement: number): boolean | null {
  const vals = MODELS.map((m) => models[m][rule.metric]).filter(nonNull);
  if (!vals.length) return null;
  return vals.filter((v) => exceeds(rule, v)).length / vals.length >= agreement;
}

export function categorize(predicted: boolean | null, observed: boolean | null): Category | null {
  if (predicted === null || observed === null) return null;
  if (predicted) return observed ? "hit" : "false_alarm";
  return observed ? "miss" : "quiet";
}

/** Η κατηγορία μιας μέρας από τα φαινόμενα: επιτυχία > αστοχία > ψευδής συναγερμός > ήσυχη. */
function dayCategory(verdicts: HazardVerdict[]): Category | null {
  const cats = verdicts.map((v) => v.category);
  if (cats.includes("hit")) return "hit";
  if (cats.includes("miss")) return "miss";
  // Προβλέφθηκε κάτι που δεν μπορεί να ελεγχθεί ακόμα: η μέρα μένει ανοιχτή.
  if (verdicts.some((v) => v.predicted && v.category === null)) return null;
  if (cats.includes("false_alarm")) return "false_alarm";
  return cats.includes("quiet") ? "quiet" : null;
}

/** Όλες οι μέρες που έχουν πρόγνωση ή μέτρηση, παλαιότερη πρώτη. */
export function verifyDays(
  forecasts: readonly ForecastFile[],
  observations: readonly ObservationFile[],
  { rules, agreement }: Settings = DEFAULT_SETTINGS,
): VerifiedDay[] {
  const obsByDate = new Map(observations.map((o) => [o.date, o]));
  const leadsByDate = new Map<string, Omit<LeadForecast, "hazards" | "category" | "ranges">[]>();
  for (const f of forecasts) {
    for (const d of f.days) {
      const list = leadsByDate.get(d.date) ?? [];
      list.push({ leadDays: d.leadDays, issuedAt: f.issuedAt, models: d.models });
      leadsByDate.set(d.date, list);
    }
  }

  const dates = [...new Set([...leadsByDate.keys(), ...obsByDate.keys()])].sort();
  return dates.map((date) => {
    const observation = obsByDate.get(date);
    const observedFor = (rule: HazardRule) => {
      const v = observation?.[rule.metric];
      return nonNull(v) ? exceeds(rule, v) : null;
    };

    const leads = (leadsByDate.get(date) ?? [])
      .sort((a, b) => b.leadDays - a.leadDays)
      .map((lead): LeadForecast => {
        const hazards = rules.map((rule): HazardVerdict => {
          const predicted = isPredicted(lead.models, rule, agreement);
          const observed = observedFor(rule);
          return { hazard: rule.hazard, predicted, observed, category: categorize(predicted, observed) };
        });
        const ranges = Object.fromEntries(METRIC_KEYS.map((k) => [k, modelRange(lead.models, k)])) as Record<
          MetricKey,
          Range | null
        >;
        return { ...lead, ranges, hazards, category: dayCategory(hazards) };
      });

    const predictedHazards = rules
      .filter((r) => leads.some((l) => l.hazards.some((h) => h.hazard === r.hazard && h.predicted)))
      .map((r) => r.hazard);
    const observedHazards = rules.filter((r) => observedFor(r)).map((r) => r.hazard);

    return {
      date,
      observation,
      leads,
      predictedHazards,
      observedHazards,
      flagged: predictedHazards.length > 0 || observedHazards.length > 0,
    };
  });
}

export interface OutlookDay {
  date: string;
  leadDays: LeadDays;
  /** `[min, max]` των μοντέλων ανά παράμετρο. */
  ranges: Record<MetricKey, Range | null>;
  /** Τα φαινόμενα που δίνει η πρόγνωση, με βάση τα όρια. */
  hazards: Hazard[];
}

/** Οι μέρες μιας πρόγνωσης, όπως φαίνονται στη λωρίδα της αρχικής. */
export function outlook(forecast: ForecastFile, { rules, agreement }: Settings = DEFAULT_SETTINGS): OutlookDay[] {
  return forecast.days.map((d) => ({
    date: d.date,
    leadDays: d.leadDays,
    ranges: Object.fromEntries(METRIC_KEYS.map((k) => [k, modelRange(d.models, k)])) as Record<MetricKey, Range | null>,
    hazards: rules.filter((r) => isPredicted(d.models, r, agreement)).map((r) => r.hazard),
  }));
}

/**
 * Επεισόδιο = συνεχόμενες μέρες όπου κάποια πρόγνωση ή η μέτρηση ξεπέρασε κάποιο όριο.
 * `today` = η σημερινή μέρα στην Αθήνα, για να ξέρουμε αν το επεισόδιο έχει κλείσει.
 */
export function findEpisodes(days: readonly VerifiedDay[], today: string): Episode[] {
  const episodes: Episode[] = [];
  let current: VerifiedDay[] = [];
  const close = () => {
    if (!current.length) return;
    const start = current[0].date;
    const end = current.at(-1)!.date;
    const hazards = [...new Set(current.flatMap((d) => [...d.predictedHazards, ...d.observedHazards]))];
    const awaitingObservations =
      end >= addDaysIso(today, -OBSERVATION_LOOKBACK_DAYS) && current.some((d) => !d.observation);
    const open = end >= addDaysIso(today, -1) || awaitingObservations;
    episodes.push({ start, end, days: current, hazards, open });
    current = [];
  };
  for (const day of days) {
    const prev = current.at(-1);
    if (prev && daysBetween(prev.date, day.date) !== 1) close();
    if (day.flagged) current.push(day);
    else close();
  }
  close();
  return episodes;
}

export interface LeadAccuracy {
  leadDays: LeadDays;
  counts: Record<Category | "unknown", number>;
  /** hits / (hits + misses + false alarms). Δεν επηρεάζεται από τις πολλές ήσυχες μέρες. `null` χωρίς δείγμα. */
  csi: number | null;
  /** Πόσες από τις κακοκαιρίες που μετρήθηκαν είχαν προβλεφθεί. */
  pod: number | null;
  /** Πόσοι από τους συναγερμούς ήταν ψευδείς. */
  far: number | null;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

/** Ευστοχία ανά `leadDays`, μετρώντας κάθε φαινόμενο κάθε μέρας χωριστά. Με `hazard`, μόνο για εκείνο. */
export function accuracyByLead(days: readonly VerifiedDay[], hazard?: Hazard): LeadAccuracy[] {
  return [...LEAD_DAYS].reverse().map((leadDays) => {
    const counts = { hit: 0, miss: 0, false_alarm: 0, quiet: 0, unknown: 0 };
    for (const day of days) {
      const lead = day.leads.find((l) => l.leadDays === leadDays);
      if (!lead) continue;
      for (const v of lead.hazards) {
        if (hazard && v.hazard !== hazard) continue;
        counts[v.category ?? "unknown"]++;
      }
    }
    const { hit, miss, false_alarm } = counts;
    return {
      leadDays,
      counts,
      csi: ratio(hit, hit + miss + false_alarm),
      pod: ratio(hit, hit + miss),
      far: ratio(false_alarm, hit + false_alarm),
    };
  });
}

export interface LeadError {
  metric: MetricKey;
  leadDays: LeadDays;
  /** Μέρες με πρόγνωση και μέτρηση. */
  n: number;
  /** Μέσο απόλυτο σφάλμα της διάμεσης τιμής των μοντέλων. */
  mae: number | null;
  /** Μέσο σφάλμα με πρόσημο (θετικό = η πρόγνωση έβγαινε πιο ψηλά). */
  bias: number | null;
  /** Πόσες φορές η μέτρηση έπεσε μέσα στο εύρος των μοντέλων. */
  inRange: number;
}

/** Σφάλμα της πρόγνωσης ανά παράμετρο και `leadDays`, για όλες τις μέρες (όχι μόνο τις κακοκαιρίες). */
export function errorByLead(days: readonly VerifiedDay[]): LeadError[] {
  return METRIC_KEYS.flatMap((metric) =>
    [...LEAD_DAYS].reverse().map((leadDays) => {
      let n = 0;
      let absSum = 0;
      let sum = 0;
      let inRange = 0;
      for (const day of days) {
        const actual = day.observation?.[metric];
        const lead = day.leads.find((l) => l.leadDays === leadDays);
        const median = lead && modelMedian(lead.models, metric);
        const range = lead?.ranges[metric];
        if (!nonNull(actual) || !nonNull(median) || !range) continue;
        n++;
        absSum += Math.abs(median - actual);
        sum += median - actual;
        if (actual >= range[0] && actual <= range[1]) inRange++;
      }
      return { metric, leadDays, n, mae: ratio(absSum, n), bias: ratio(sum, n), inRange };
    }),
  );
}
