/**
 * Επεισόδια: πότε ανοίγουν από την πρόγνωση, πώς μεγαλώνουν, σε ποια φάση βρίσκονται.
 * Καθαρό TypeScript, χωρίς Astro. Το χρησιμοποιούν το pipeline (`applyForecast`) και το site (`caseView`).
 */
import { addDaysIso, daysBetween } from "./dates.ts";
import { forecastsFor, outlook, type DetectedHazard, type OutlookDay, type Range } from "./outlook.ts";
import { HAZARDS, type CaseFile, type ForecastFile, type Hazard, type LeadDays, type MetricKey } from "./schemas.ts";
import { ruleFor } from "./thresholds.ts";

/** Έρχεται → σε εξέλιξη → κλειστό (στο αρχείο). Βγαίνει από τις ημερομηνίες, δεν γράφεται πουθενά. */
export type CaseStatus = "upcoming" | "ongoing" | "closed";

/** Πάντα με τη σειρά του `HAZARDS`, χωρίς διπλά. */
export const sortHazards = (hazards: Iterable<Hazard>): Hazard[] => {
  const set = new Set(hazards);
  return HAZARDS.filter((h) => set.has(h));
};

/** Συνεχόμενες μέρες μιας πρόγνωσης με κακοκαιρία. */
export interface Run {
  start: string;
  end: string;
  hazards: Hazard[];
  days: { date: string; hazards: Hazard[] }[];
}

export function detectRuns(days: readonly OutlookDay[]): Run[] {
  const runs: Run[] = [];
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!day.hazards.length) continue;
    const entry = { date: day.date, hazards: sortHazards(day.hazards) };
    const last = runs.at(-1);
    if (last && daysBetween(last.end, day.date) === 1) {
      last.end = day.date;
      last.hazards = sortHazards([...last.hazards, ...day.hazards]);
      last.days.push(entry);
    } else {
      runs.push({ start: day.date, end: day.date, hazards: entry.hazards, days: [entry] });
    }
  }
  return runs;
}

/** Λατινικά για τα URLs: /events/2026-12-09-vroxi-anemos */
const HAZARD_SLUG: Record<Hazard, string> = {
  rain: "vroxi",
  storm: "kataigides",
  wind: "anemos",
  snow: "xioni",
  cold: "psyxos",
  heat: "kafsonas",
  fog: "omixli",
  hail: "xalazi",
};

export const caseId = (start: string, hazards: readonly Hazard[]) =>
  [start, ...sortHazards(hazards).map((h) => HAZARD_SLUG[h])].join("-");

export interface CaseChange {
  kind: "opened" | "extended";
  case: CaseFile;
}

/**
 * Εφαρμόζει μία πρόγνωση στα επεισόδια. Κάθε σειρά συνεχόμενων ημερών με κακοκαιρία:
 * - αν επικαλύπτει ένα επεισόδιο ή συνεχίζει αμέσως πριν ή μετά από αυτό, το μεγαλώνει,
 * - αλλιώς (υπάρχει έστω και μία μέρα κενό) ανοίγει νέο.
 * Ένα επεισόδιο δεν μικραίνει ποτέ: αν η πρόγνωση υποχωρήσει, μένει όπως ήταν.
 * Δύο επεισόδια δεν ενώνονται ούτε επικαλύπτονται: αν μια σειρά γεφυρώνει δύο, το πρώτο μεγαλώνει ως την παραμονή
 * του δεύτερου.
 */
export function applyForecast(
  cases: readonly CaseFile[],
  forecast: ForecastFile,
): { cases: CaseFile[]; changes: CaseChange[] } {
  const next = cases.map((c) => ({ ...c, hazards: [...c.hazards] }));
  const changes = new Map<string, CaseChange>();
  const byStart = (a: { start: string }, b: { start: string }) => a.start.localeCompare(b.start);
  const sub = (run: Run, from: string, to: string): Run => {
    const days = run.days.filter((d) => d.date >= from && d.date <= to);
    return { start: from, end: to, days, hazards: sortHazards(days.flatMap((d) => d.hazards)) };
  };

  const queue = detectRuns(outlook(forecast));
  for (let run = queue.shift(); run; run = queue.shift()) {
    // Πρώτα ένα επεισόδιο που επικαλύπτει τη σειρά, αλλιώς ένα που την ακουμπά.
    const overlapping = next.filter((c) => c.end >= run.start && c.start <= run.end).sort(byStart)[0];
    const match =
      overlapping ??
      next.filter((c) => c.end >= addDaysIso(run.start, -1) && c.start <= addDaysIso(run.end, 1)).sort(byStart)[0];

    if (!match) {
      let id = caseId(run.start, run.hazards);
      for (let n = 2; next.some((c) => c.id === id); n++) id = `${caseId(run.start, run.hazards)}-${n}`;
      const opened: CaseFile = {
        id,
        openedAt: forecast.issuedAt,
        openedBy: "forecast",
        start: run.start,
        end: run.end,
        hazards: run.hazards,
        updatedAt: forecast.issuedAt,
      };
      next.push(opened);
      changes.set(id, { kind: "opened", case: opened });
      continue;
    }

    // Ως την παραμονή του επόμενου επεισοδίου. Ό,τι περισσεύει της σειράς πάει σε εκείνο.
    const following = next.filter((c) => c.start > match.start).sort(byStart)[0];
    const limit = following ? addDaysIso(following.start, -1) : run.end;
    const end = [match.end, run.end < limit ? run.end : limit].sort().at(-1)!;
    const start = run.start < match.start ? run.start : match.start;
    if (run.end > end) queue.unshift(sub(run, addDaysIso(end, 1), run.end));

    const hazards = sortHazards([...match.hazards, ...sub(run, start, end).hazards]);
    if (start === match.start && end === match.end && hazards.join() === match.hazards.join()) continue;
    Object.assign(match, { start, end, hazards, updatedAt: forecast.issuedAt });
    if (!changes.has(match.id)) changes.set(match.id, { kind: "extended", case: match });
  }

  return { cases: next.sort(byStart), changes: [...changes.values()] };
}

export function caseStatus(c: Pick<CaseFile, "start" | "end">, today: string): CaseStatus {
  if (today < c.start) return "upcoming";
  return today <= c.end ? "ongoing" : "closed";
}

/** Όλες οι μέρες του επεισοδίου. */
export const caseDates = (c: Pick<CaseFile, "start" | "end">) =>
  Array.from({ length: daysBetween(c.start, c.end) + 1 }, (_, i) => addDaysIso(c.start, i));

/** Η πιο πρόσφατη πρόγνωση για κάθε μέρα του επεισοδίου (για ό,τι έχει περάσει: η τελευταία πριν από τη μέρα). */
const latestPerDay = (c: CaseFile, forecasts: readonly ForecastFile[]) =>
  caseDates(c).flatMap((d) => forecastsFor(d, forecasts).slice(-1));

/** Ένα νούμερο για την περίληψη: η πιο έντονη μέρα ενός φαινομένου, κατά την πιο πρόσφατη πρόγνωση. */
export interface CaseFact {
  hazard: DetectedHazard;
  metric: MetricKey;
  date: string;
  range: Range;
  /** Πόσα από τα τρία μοντέλα ξεπερνούν το όριο εκείνη τη μέρα. */
  agreeing: number;
  threshold: number;
  leadDays: LeadDays;
  issuedAt: string;
}

export function caseFacts(c: CaseFile, forecasts: readonly ForecastFile[], hazards: readonly Hazard[]): CaseFact[] {
  const latest = latestPerDay(c, forecasts);
  return hazards.flatMap((hazard) => {
    const rule = ruleFor(hazard);
    if (!rule) return [];
    const candidates = latest.flatMap((o) => {
      const range = o.ranges[rule.metric];
      return range ? [{ o, range }] : [];
    });
    if (!candidates.length) return [];
    // Η πιο έντονη μέρα: η μεγαλύτερη τιμή (βροχή, ριπή, ζέστη) ή η μικρότερη (κρύο).
    const worst = candidates.reduce((a, b) => (rule.op === ">=" ? (b.range[1] > a.range[1] ? b : a) : b.range[0] < a.range[0] ? b : a));
    return [
      {
        hazard: rule.hazard,
        metric: rule.metric,
        date: worst.o.date,
        range: worst.range,
        agreeing: worst.o.agreeing[rule.hazard],
        threshold: rule.value,
        leadDays: worst.o.leadDays,
        issuedAt: worst.o.issuedAt,
      },
    ];
  });
}

/**
 * Δίνει ακόμα η πιο πρόσφατη πρόγνωση κάποια μέρα του επεισοδίου με κάποιο από τα φαινόμενά του;
 * `false` = η πρόγνωση υποχώρησε. `null` = δεν μπορεί να ειπωθεί (χωρίς πρόγνωση ή μόνο φαινόμενα που βάζει ο συγγραφέας).
 */
export function stillForecast(c: CaseFile, forecasts: readonly ForecastFile[]): boolean | null {
  const detectable = c.hazards.filter((h) => ruleFor(h));
  const latest = latestPerDay(c, forecasts);
  if (!detectable.length || !latest.length) return null;
  return latest.some((o) => o.hazards.some((h) => detectable.includes(h)));
}

/** Ό,τι χρειάζεται η σελίδα και η κάρτα ενός επεισοδίου. */
export interface CaseView extends CaseFile {
  status: CaseStatus;
  /** Της πρόγνωσης μαζί με όσα πρόσθεσε ο συγγραφέας. */
  allHazards: Hazard[];
  stillForecast: boolean | null;
  facts: CaseFact[];
}

export function caseView(
  c: CaseFile,
  forecasts: readonly ForecastFile[],
  today: string,
  extraHazards: readonly Hazard[] = [],
): CaseView {
  const allHazards = sortHazards([...c.hazards, ...extraHazards]);
  return {
    ...c,
    status: caseStatus(c, today),
    allHazards,
    stillForecast: stillForecast(c, forecasts),
    facts: caseFacts(c, forecasts, allHazards),
  };
}
