/**
 * Πότε μια μέρα της πρόγνωσης μετράει ως κακοκαιρία και ανοίγει επεισόδιο. Το μόνο σημείο όπου ορίζονται τα όρια.
 */
import type { Hazard, MetricKey } from "./schemas.ts";

export type Comparison = ">=" | "<=";

export interface HazardRule {
  hazard: Extract<Hazard, "rain" | "wind" | "cold" | "heat">;
  metric: MetricKey;
  op: Comparison;
  value: number;
}

export const HAZARD_RULES: readonly HazardRule[] = [
  { hazard: "rain", metric: "rainMm", op: ">=", value: 20 },
  { hazard: "wind", metric: "maxGustKmh", op: ">=", value: 60 },
  { hazard: "cold", metric: "minTempC", op: "<=", value: -3 },
  { hazard: "heat", metric: "maxTempC", op: ">=", value: 37 },
];

/** Πόσα μοντέλα πρέπει να ξεπερνούν το όριο: δύο από τα τρία. */
export const MIN_MODELS = 2;

export const exceeds = (rule: Pick<HazardRule, "op" | "value">, v: number) =>
  rule.op === ">=" ? v >= rule.value : v <= rule.value;

export const ruleFor = (hazard: Hazard) => HAZARD_RULES.find((r) => r.hazard === hazard);
