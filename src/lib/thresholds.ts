/**
 * Πότε μια μέρα μετράει ως κακοκαιρία. Το μόνο σημείο όπου ορίζονται τα όρια.
 *
 * ΠΡΟΣΩΡΙΝΑ: οι τιμές είναι αρχική πρόταση και δεν χρησιμοποιούνται ακόμα στο site.
 */
import type { MetricKey } from "./schemas.ts";

export type Comparison = ">=" | "<=";

export interface HazardRule {
  /** Ίδια ονόματα με τα `HAZARDS` των markdown επεισοδίων. */
  hazard: "rain" | "wind" | "cold" | "heat";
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

/**
 * Μια κακοκαιρία θεωρείται ότι προβλέφθηκε όταν την δίνει τουλάχιστον αυτό το ποσοστό των διαθέσιμων μοντέλων.
 * 0.5 με τρία μοντέλα = τουλάχιστον δύο από τα τρία.
 */
export const MODEL_AGREEMENT = 0.5;

export const exceeds = (rule: Pick<HazardRule, "op" | "value">, v: number) =>
  rule.op === ">=" ? v >= rule.value : v <= rule.value;
