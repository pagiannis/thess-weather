/** Ελληνικά labels. Καθαρό TypeScript, χωρίς Astro. */
import type { CaseStatus } from "./cases.ts";
import type { Hazard, MetricKey } from "./schemas.ts";

export type { CaseStatus, Hazard, MetricKey };

export const STATUS_LABEL: Record<CaseStatus, string> = {
  upcoming: "Έρχεται",
  ongoing: "Σε εξέλιξη",
  closed: "Στο αρχείο",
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

/** Οι παράμετροι της πρόγνωσης, με ελληνικό όνομα και μονάδα. */
export const METRICS = [
  { key: "rainMm", label: "Βροχή", unit: "mm" },
  { key: "maxGustKmh", label: "Μέγιστη ριπή", unit: "km/h" },
  { key: "minTempC", label: "Ελάχιστη θερμοκρασία", unit: "°C" },
  { key: "maxTempC", label: "Μέγιστη θερμοκρασία", unit: "°C" },
] as const satisfies readonly { key: MetricKey; label: string; unit: string }[];


/** Σύντομα ονόματα παραμέτρων, για στενές κάρτες. */
export const METRIC_SHORT: Record<MetricKey, string> = {
  rainMm: "Βροχή",
  maxGustKmh: "Ριπή",
  minTempC: "Ελάχιστη",
  maxTempC: "Μέγιστη",
};

/** "Βροχή", "Βροχή και ισχυροί άνεμοι", "Βροχή, ισχυροί άνεμοι και ψύχος". */
export function hazardPhrase(hazards: readonly Hazard[]): string {
  const words = hazards.map((h, i) => (i === 0 ? HAZARD_LABEL[h].label : HAZARD_LABEL[h].label.toLocaleLowerCase("el")));
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} και ${words.at(-1)}`;
}
