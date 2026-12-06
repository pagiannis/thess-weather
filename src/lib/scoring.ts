import { METRICS, type MetricKey, type Verdict } from "./labels";
import type { WeatherEvent } from "./events";

export interface MetricComparison {
  key: MetricKey;
  label: string;
  unit: string;
  forecast?: readonly [number, number];
  actual?: number;
  /** true αν η πραγματική τιμή έπεσε μέσα στο εύρος της πρόγνωσης. */
  inRange?: boolean;
  /** Απόσταση από το πλησιέστερο όριο του εύρους (0 αν είναι μέσα). Θετικό = πάνω από το εύρος. */
  miss?: number;
}

/** Πρόγνωση vs πραγματικό για κάθε παράμετρο που υπάρχει σε τουλάχιστον ένα από τα δύο. */
export function compareMetrics(event: WeatherEvent): MetricComparison[] {
  const { forecast, outcome } = event.data;
  return METRICS.flatMap(({ key, label, unit }) => {
    const f = forecast[key];
    const a = outcome?.[key];
    if (f === undefined && a === undefined) return [];
    const row: MetricComparison = { key, label, unit, forecast: f, actual: a };
    if (f !== undefined && a !== undefined) {
      const [min, max] = f;
      row.miss = a < min ? a - min : a > max ? a - max : 0;
      row.inRange = row.miss === 0;
    }
    return [row];
  });
}

export interface Scorecard {
  total: number;
  byVerdict: Record<Verdict, number>;
  /** (hit + 0.5 · partial) / total, 0–1. null αν δεν υπάρχουν verified επεισόδια. */
  score: number | null;
  /** Ανά παράμετρο: πόσες φορές το πραγματικό έπεσε μέσα στο εύρος. */
  metrics: { key: MetricKey; label: string; unit: string; compared: number; inRange: number; meanAbsMiss: number }[];
}

export function buildScorecard(verified: WeatherEvent[]): Scorecard {
  const byVerdict: Record<Verdict, number> = { hit: 0, partial: 0, miss: 0, overforecast: 0 };
  for (const e of verified) if (e.data.outcome) byVerdict[e.data.outcome.verdict]++;

  const total = verified.length;
  const score = total ? (byVerdict.hit + 0.5 * byVerdict.partial) / total : null;

  const metrics = METRICS.map(({ key, label, unit }) => {
    const rows = verified.flatMap(compareMetrics).filter((r) => r.key === key && r.miss !== undefined);
    const inRange = rows.filter((r) => r.inRange).length;
    const meanAbsMiss = rows.length ? rows.reduce((s, r) => s + Math.abs(r.miss!), 0) / rows.length : 0;
    return { key, label, unit, compared: rows.length, inRange, meanAbsMiss };
  }).filter((m) => m.compared > 0);

  return { total, byVerdict, score, metrics };
}
