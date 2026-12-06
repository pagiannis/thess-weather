/**
 * Οι μέρες μιας πρόγνωσης: εύρος των μοντέλων ανά παράμετρο και τα φαινόμενα που ξεπερνούν τα όρια.
 * Καθαρό TypeScript, χωρίς Astro.
 */
import {
  METRIC_KEYS,
  MODELS,
  type DailyValues,
  type ForecastFile,
  type LeadDays,
  type MetricKey,
  type Model,
} from "./schemas.ts";
import { exceeds, HAZARD_RULES, MIN_MODELS, type HazardRule } from "./thresholds.ts";

export type DetectedHazard = HazardRule["hazard"];
export type Range = readonly [number, number];

const nonNull = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined;

/** `[min, max]` των μοντέλων: η διαφωνία τους. `null` αν κανένα δεν έδωσε τιμή. */
export function modelRange(models: Record<Model, DailyValues>, metric: MetricKey): Range | null {
  const vals = MODELS.map((m) => models[m][metric]).filter(nonNull);
  return vals.length ? [Math.min(...vals), Math.max(...vals)] : null;
}

/** Πόσα μοντέλα ξεπερνούν το όριο. */
export const modelsExceeding = (models: Record<Model, DailyValues>, rule: HazardRule) =>
  MODELS.map((m) => models[m][rule.metric]).filter((v): v is number => nonNull(v) && exceeds(rule, v)).length;

export const isPredicted = (models: Record<Model, DailyValues>, rule: HazardRule) =>
  modelsExceeding(models, rule) >= MIN_MODELS;

export interface OutlookDay {
  date: string;
  leadDays: LeadDays;
  issuedAt: string;
  /** `[min, max]` των μοντέλων ανά παράμετρο. */
  ranges: Record<MetricKey, Range | null>;
  /** Τα φαινόμενα που δίνουν τουλάχιστον `MIN_MODELS` μοντέλα. */
  hazards: DetectedHazard[];
  /** Πόσα μοντέλα ξεπερνούν το όριο κάθε φαινομένου. */
  agreeing: Record<DetectedHazard, number>;
}

export function outlookDay(issuedAt: string, day: ForecastFile["days"][number]): OutlookDay {
  return {
    date: day.date,
    leadDays: day.leadDays,
    issuedAt,
    ranges: Object.fromEntries(METRIC_KEYS.map((k) => [k, modelRange(day.models, k)])) as Record<MetricKey, Range | null>,
    hazards: HAZARD_RULES.filter((r) => isPredicted(day.models, r)).map((r) => r.hazard),
    agreeing: Object.fromEntries(HAZARD_RULES.map((r) => [r.hazard, modelsExceeding(day.models, r)])) as Record<
      DetectedHazard,
      number
    >,
  };
}

/** Οι μέρες μιας πρόγνωσης, όπως φαίνονται στη λωρίδα της αρχικής. */
export const outlook = (forecast: ForecastFile): OutlookDay[] => forecast.days.map((d) => outlookDay(forecast.issuedAt, d));

/** Όλες οι προγνώσεις για μία μέρα, από την παλαιότερη (4 μέρες πριν) στην πιο πρόσφατη. */
export function forecastsFor(date: string, forecasts: readonly ForecastFile[]): OutlookDay[] {
  return forecasts
    .flatMap((f) => f.days.filter((d) => d.date === date).map((d) => outlookDay(f.issuedAt, d)))
    .sort((a, b) => b.leadDays - a.leadDays);
}
