/**
 * Zod schemas για τα JSON του `data/`. Καθαρό TypeScript, χωρίς Astro:
 * τα χρησιμοποιούν και το site και το pipeline (`scripts/pipeline/`).
 */
import { z } from "zod";
import { addDaysIso } from "./dates.ts";

/** Τα μοντέλα που αποθηκεύονται σε κάθε πρόγνωση. */
export const MODELS = ["ecmwf", "gfs", "icon"] as const;
export type Model = (typeof MODELS)[number];

/** Οι παράμετροι της πρόγνωσης. Labels/μονάδες: `METRICS` στο `labels.ts`. */
export const METRIC_KEYS = ["rainMm", "maxGustKmh", "minTempC", "maxTempC"] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

/** Τα φαινόμενα ενός επεισοδίου. Τα rain/wind/cold/heat βγαίνουν από την πρόγνωση, τα υπόλοιπα μόνο με το χέρι. */
export const HAZARDS = ["rain", "storm", "wind", "snow", "cold", "heat", "fog", "hail"] as const;
export type Hazard = (typeof HAZARDS)[number];

/** Πόσες μέρες μπροστά κοιτάει κάθε πρόγνωση. */
export const LEAD_DAYS = [1, 2, 3, 4] as const;
export type LeadDays = (typeof LEAD_DAYS)[number];

const isoDate = z.iso.date();
/** `null` = η τιμή δεν υπάρχει. Ποτέ 0 στη θέση του κενού. */
const value = z.number().nullable();

/** Μία τιμή ανά παράμετρο, για ένα μοντέλο. */
export const DailyValuesSchema = z.strictObject({
  rainMm: value,
  maxGustKmh: value,
  minTempC: value,
  maxTempC: value,
});
export type DailyValues = z.infer<typeof DailyValuesSchema>;

export const ForecastDaySchema = z.strictObject({
  date: isoDate,
  leadDays: z.union(LEAD_DAYS.map((n) => z.literal(n))),
  models: z.strictObject({
    ecmwf: DailyValuesSchema,
    gfs: DailyValuesSchema,
    icon: DailyValuesSchema,
  }),
});
export type ForecastDay = z.infer<typeof ForecastDaySchema>;

/** `data/forecasts/YYYY-MM-DD.json`: η 4ήμερη πρόγνωση όπως ήταν όταν τραβήχτηκε. Append-only. */
export const ForecastFileSchema = z
  .strictObject({
    issuedAt: z.iso.datetime({ offset: true }),
    location: z.strictObject({
      name: z.string().min(1),
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
    }),
    /** Από πού και με ποια μοντέλα, όπως τα ονομάζει η πηγή (π.χ. `ecmwf_ifs`). */
    source: z.strictObject({
      name: z.string().min(1),
      models: z.strictObject({ ecmwf: z.string(), gfs: z.string(), icon: z.string() }),
    }),
    days: z.array(ForecastDaySchema).min(1).max(LEAD_DAYS.length),
  })
  .superRefine((file, ctx) => {
    const issued = file.issuedAt.slice(0, 10);
    file.days.forEach((day, i) => {
      if (day.date !== addDaysIso(issued, day.leadDays)) {
        ctx.addIssue({
          code: "custom",
          path: ["days", i, "date"],
          message: `${day.date} δεν απέχει ${day.leadDays} μέρες από το issuedAt (${issued})`,
        });
      }
    });
    const leads = file.days.map((d) => d.leadDays);
    if (new Set(leads).size !== leads.length) {
      ctx.addIssue({ code: "custom", path: ["days"], message: "Διπλό leadDays" });
    }
  });
export type ForecastFile = z.infer<typeof ForecastFileSchema>;

/**
 * `data/cases/<id>.json`: ένα επεισόδιο. Το γράφει το pipeline όταν η πρόγνωση δείξει κακοκαιρία,
 * και το μεγαλώνει (ποτέ δεν το μικραίνει) όσο η πρόγνωση δείχνει κι άλλες συνεχόμενες μέρες.
 * Το κείμενο του συγγραφέα είναι χωριστά, στο `src/content/cases/<id>.md`.
 */
export const CaseFileSchema = z
  .strictObject({
    /** "YYYY-MM-DD-slug": η πρώτη μέρα και τα φαινόμενα όταν άνοιξε. Δεν αλλάζει. */
    id: z.string().regex(/^\d{4}-\d{2}-\d{2}(-[a-z0-9]+)*$/),
    /** Πότε άνοιξε: το `issuedAt` της πρόγνωσης, ή η ώρα που το άνοιξε ο συγγραφέας. */
    openedAt: z.iso.datetime({ offset: true }),
    openedBy: z.enum(["forecast", "author"]),
    /** Η πρώτη και η τελευταία μέρα (ημερομηνίες Αθήνας). */
    start: isoDate,
    end: isoDate,
    hazards: z.array(z.enum(HAZARDS)).min(1),
    /** Η τελευταία φορά που το άλλαξε το pipeline. */
    updatedAt: z.iso.datetime({ offset: true }),
  })
  .refine((c) => c.end >= c.start, { path: ["end"], message: "Το end είναι πριν το start" });
export type CaseFile = z.infer<typeof CaseFileSchema>;
