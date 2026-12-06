/**
 * Οι επόμενες μέρες όπως τις δίνει μια πρόγνωση: εύρος των μοντέλων ανά παράμετρο και πιθανά φαινόμενα.
 * Καθαρό TypeScript, χωρίς Astro.
 */
import { METRIC_KEYS, MODELS, type DailyValues, type ForecastFile, type LeadDays, type MetricKey, type Model } from "./schemas.ts";
import { exceeds, HAZARD_RULES, MODEL_AGREEMENT, type HazardRule } from "./thresholds.ts";

export type Hazard = HazardRule["hazard"];
export type Range = readonly [number, number];

export interface Settings {
  rules: readonly HazardRule[];
  agreement: number;
}
export const DEFAULT_SETTINGS: Settings = { rules: HAZARD_RULES, agreement: MODEL_AGREEMENT };

const nonNull = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined;

/** `[min, max]` των μοντέλων: η διαφωνία τους. `null` αν κανένα δεν έδωσε τιμή. */
export function modelRange(models: Record<Model, DailyValues>, metric: MetricKey): Range | null {
  const vals = MODELS.map((m) => models[m][metric]).filter(nonNull);
  return vals.length ? [Math.min(...vals), Math.max(...vals)] : null;
}

/** Αν τα μοντέλα δίνουν το φαινόμενο. `null` αν κανένα δεν έδωσε τιμή. */
export function isPredicted(models: Record<Model, DailyValues>, rule: HazardRule, agreement: number): boolean | null {
  const vals = MODELS.map((m) => models[m][rule.metric]).filter(nonNull);
  if (!vals.length) return null;
  return vals.filter((v) => exceeds(rule, v)).length / vals.length >= agreement;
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
