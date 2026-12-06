/** Κοινές κλίμακες για τις μπάρες (`RangeGauge`), ώστε μπάρες της ίδιας παραμέτρου να συγκρίνονται. */
import type { Range } from "./outlook.ts";
import type { MetricKey } from "./schemas.ts";

/** Η κλίμακα της βροχής και της ριπής ξεκινά από 0 και φτάνει τουλάχιστον ως εδώ, ώστε το 0 να φαίνεται μικρό. */
const MIN_TOP: Partial<Record<MetricKey, number>> = { rainMm: 10, maxGustKmh: 40 };

/** `extra`: τιμές που πρέπει να χωράνε στην κλίμακα, π.χ. το όριο. */
export function sharedDomain(
  key: MetricKey,
  ranges: readonly (Range | null)[],
  extra: readonly number[] = [],
): Range | undefined {
  const vals = [...ranges.flatMap((r) => (r ? [...r] : [])), ...extra];
  if (!vals.length) return undefined;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const minTop = MIN_TOP[key];
  return minTop === undefined ? [Math.floor(lo) - 2, Math.ceil(hi) + 2] : [0, Math.max(hi * 1.15, minTop)];
}
