import type { CollectionEntry } from "astro:content";
import type { LeadDays, MetricKey } from "./schemas.ts";
import type { Category } from "./verification.ts";

type Data = CollectionEntry<"events">["data"];
export type Status = Data["status"];
export type Hazard = Data["hazards"][number];
export type Verdict = NonNullable<Data["outcome"]>["verdict"];
export type Confidence = Data["forecast"]["confidence"];

export const STATUS_LABEL: Record<Status, string> = {
  watch: "Παρακολούθηση",
  forecast: "Πρόγνωση",
  ongoing: "Σε εξέλιξη",
  verified: "Απολογισμός",
};

export const HAZARD_LABEL: Record<Hazard, { label: string; icon: string }> = {
  rain: { label: "Βροχή", icon: "🌧️" },
  storm: { label: "Καταιγίδες", icon: "⛈️" },
  wind: { label: "Ισχυροί άνεμοι", icon: "💨" },
  snow: { label: "Χιόνι", icon: "❄️" },
  cold: { label: "Ψύχος", icon: "🥶" },
  heat: { label: "Καύσωνας", icon: "🔥" },
  fog: { label: "Ομίχλη", icon: "🌫️" },
  hail: { label: "Χαλάζι", icon: "🧊" },
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  hit: "Επιτυχία",
  partial: "Μερική επιτυχία",
  miss: "Αστοχία",
  overforecast: "Υπερεκτίμηση",
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  low: "Χαμηλή",
  medium: "Μέτρια",
  high: "Υψηλή",
};

/** Οι μετρήσιμες παράμετροι που συγκρίνουμε πρόγνωση ↔ πραγματικό. */
export const METRICS = [
  { key: "rainMm", label: "Βροχή", unit: "mm" },
  { key: "maxGustKmh", label: "Μέγιστη ριπή", unit: "km/h" },
  { key: "minTempC", label: "Ελάχιστη θερμοκρασία", unit: "°C" },
  { key: "maxTempC", label: "Μέγιστη θερμοκρασία", unit: "°C" },
] as const satisfies readonly { key: MetricKey; label: string; unit: string }[];

export type { MetricKey };

/** Κατηγορίες της κυλιόμενης πρόγνωσης (βλ. `verification.ts`). */
export const CATEGORY_LABEL: Record<Category, string> = {
  hit: "Επιτυχία",
  miss: "Αστοχία",
  false_alarm: "Ψευδής συναγερμός",
  quiet: "Ήσυχη μέρα",
};

export const LEAD_LABEL: Record<LeadDays, string> = {
  1: "1 μέρα πριν",
  2: "2 μέρες πριν",
  3: "3 μέρες πριν",
  4: "4 μέρες πριν",
};

/** Σύντομα ονόματα παραμέτρων, για στενές κάρτες. */
export const METRIC_SHORT: Record<MetricKey, string> = {
  rainMm: "Βροχή",
  maxGustKmh: "Ριπή",
  minTempC: "Ελάχιστη",
  maxTempC: "Μέγιστη",
};
