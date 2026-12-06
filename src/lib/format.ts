const TZ = "Europe/Athens";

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

const longDayFmt = new Intl.DateTimeFormat("el-GR", { timeZone: TZ, day: "numeric", month: "long" });
const dayNumFmt = new Intl.DateTimeFormat("el-GR", { timeZone: TZ, day: "numeric" });
const noon = (isoDate: string) => new Date(`${isoDate}T12:00:00Z`);

/** "9 Δεκεμβρίου", "9–10 Δεκεμβρίου", "30 Νοεμβρίου – 1 Δεκεμβρίου". */
export function formatDayRangeLong(start: string, end: string): string {
  if (start === end) return longDayFmt.format(noon(start));
  if (start.slice(0, 7) === end.slice(0, 7)) return `${dayNumFmt.format(noon(start))}–${longDayFmt.format(noon(end))}`;
  return `${longDayFmt.format(noon(start))} – ${longDayFmt.format(noon(end))}`;
}

/** "Τετ 9 Δεκ" ή "Τετ 9 Δεκ – Πέμ 10 Δεκ". */
export const formatDayRange = (start: string, end: string) =>
  start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`;

/** "2026-12-07" → "Δευ 7 Δεκ". Για ημερολογιακές μέρες χωρίς ώρα. */
export const formatDay = (isoDate: string) => dayFmt.format(noon(isoDate));

/** Αριθμός με ελληνική υποδιαστολή και «−» (U+2212) για τα αρνητικά. */
export const formatNumber = (n: number, digits = 1) =>
  n.toLocaleString("el-GR", { maximumFractionDigits: digits }).replace("-", "−");
export const formatDateTime = (d: Date) => dateTimeFmt.format(d);

/** "10–20 mm", ή "−2 έως 1 °C" όταν υπάρχει αρνητικό (το "−2–1" μπερδεύει). */
export const formatRange = (r: readonly [number, number], unit: string) =>
  r[0] === r[1]
    ? `${formatNumber(r[0])} ${unit}`
    : r[0] < 0 || r[1] < 0
      ? `${formatNumber(r[0])} έως ${formatNumber(r[1])} ${unit}`
      : `${formatNumber(r[0])}–${formatNumber(r[1])} ${unit}`;
