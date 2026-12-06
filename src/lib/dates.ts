/** Ημερολογιακές μέρες και ώρες στη ζώνη Europe/Athens. Καθαρό TypeScript, για site και pipeline. */

export const TZ = "Europe/Athens";

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Η ημερομηνία στην Αθήνα, ως "YYYY-MM-DD". */
export const athensDate = (d: Date = new Date()) => dayFmt.format(d);

const stampFmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "longOffset",
});

/** Η ώρα Αθήνας σε ISO με offset: "2026-12-06T08:37:00+02:00". */
export function athensTimestamp(d: Date = new Date()): string {
  const [date, time, tz] = stampFmt.format(d).split(" "); // "2026-12-06 08:37:00 GMT+02:00"
  const offset = tz.replace("GMT", "") || "+00:00";
  return `${date}T${time}${offset}`;
}

/** "2026-12-06" + 2 → "2026-12-08". Ημερολογιακές μέρες, χωρίς ζώνη ώρας. */
export function addDaysIso(isoDay: string, days: number): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Μέρες από το `from` ως το `to` (θετικό αν το `to` είναι μετά). */
export function daysBetween(from: string, to: string): number {
  const t = (s: string) => Date.parse(`${s}T00:00:00Z`);
  return Math.round((t(to) - t(from)) / 86_400_000);
}
