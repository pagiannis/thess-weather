const TZ = "Europe/Athens";

const dateFmt = new Intl.DateTimeFormat("el-GR", {
  timeZone: TZ,
  day: "numeric",
  month: "long",
  year: "numeric",
});

const dateTimeFmt = new Intl.DateTimeFormat("el-GR", {
  timeZone: TZ,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dayFmt = new Intl.DateTimeFormat("el-GR", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });

export const formatDate = (d: Date) => dateFmt.format(d);

/** "2026-12-07" → "Δευ 7 Δεκ". Για ημερολογιακές μέρες χωρίς ώρα. */
export const formatDay = (isoDate: string) => dayFmt.format(new Date(`${isoDate}T12:00:00Z`));

/** Αριθμός με ελληνική υποδιαστολή και «−» (U+2212) για τα αρνητικά. */
export const formatNumber = (n: number, digits = 1) =>
  n.toLocaleString("el-GR", { maximumFractionDigits: digits }).replace("-", "−");
export const formatDateTime = (d: Date) => dateTimeFmt.format(d);

/** "Σάβ 7 Δεκ, 06:00 → Κυρ 8 Δεκ, 12:00" */
export const formatWindow = (w: { start: Date; end: Date }) =>
  `${formatDateTime(w.start)} → ${formatDateTime(w.end)}`;

/** "10–20 mm", ή "−2 έως 1 °C" όταν υπάρχει αρνητικό (το "−2–1" μπερδεύει). */
export const formatRange = (r: readonly [number, number], unit: string) =>
  r[0] === r[1]
    ? `${formatNumber(r[0])} ${unit}`
    : r[0] < 0 || r[1] < 0
      ? `${formatNumber(r[0])} έως ${formatNumber(r[1])} ${unit}`
      : `${formatNumber(r[0])}–${formatNumber(r[1])} ${unit}`;

export const yearOf = (d: Date) => Number(new Intl.DateTimeFormat("en", { timeZone: TZ, year: "numeric" }).format(d));
