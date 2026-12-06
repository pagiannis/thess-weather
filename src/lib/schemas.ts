/**
 * Zod schemas για τα JSON του `data/`. Καθαρό TypeScript, χωρίς Astro:
 * τα χρησιμοποιούν και το site και το pipeline (`scripts/pipeline/`).
 */
import { z } from "zod";
import { addDaysIso } from "./dates.ts";

/** Τα μοντέλα που αποθηκεύονται σε κάθε πρόγνωση. */
export const MODELS = ["ecmwf", "gfs", "icon"] as const;
export type Model = (typeof MODELS)[number];

/** Οι μετρήσιμες παράμετροι, ίδιες σε πρόγνωση και μέτρηση. Labels/μονάδες: `METRICS` στο `labels.ts`. */
export const METRIC_KEYS = ["rainMm", "maxGustKmh", "minTempC", "maxTempC"] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

/** Πόσες μέρες μπροστά κοιτάει κάθε πρόγνωση. */
export const LEAD_DAYS = [1, 2, 3, 4] as const;
export type LeadDays = (typeof LEAD_DAYS)[number];

const isoDate = z.iso.date();
/** `null` = η τιμή δεν υπάρχει. Ποτέ 0 στη θέση του κενού. */
const value = z.number().nullable();

/** Μία τιμή ανά παράμετρο. Κοινό σχήμα για ένα μοντέλο και για μία μέτρηση. */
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

/** Από πού προήλθε κάθε τιμή μέτρησης (π.χ. "ghcnh metar"). `null` όταν η τιμή λείπει. */
const SourcesSchema = z.strictObject({
  rainMm: z.string().nullable(),
  maxGustKmh: z.string().nullable(),
  minTempC: z.string().nullable(),
  maxTempC: z.string().nullable(),
});

/** `data/observations/YYYY-MM-DD.json`: τι μέτρησε ο σταθμός εκείνη τη μέρα. Μόνο μετρήσεις, χωρίς τιμές μοντέλου. */
export const ObservationFileSchema = z.strictObject({
  date: isoDate,
  station: z.strictObject({ id: z.string().min(1), name: z.string().min(1) }),
  fetchedAt: z.iso.datetime({ offset: true }),
  ...DailyValuesSchema.shape,
  sources: SourcesSchema,
});
export type ObservationFile = z.infer<typeof ObservationFileSchema>;

