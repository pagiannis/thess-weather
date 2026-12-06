import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

export const STATUSES = ["watch", "forecast", "ongoing", "verified"] as const;
export const HAZARDS = ["rain", "storm", "wind", "snow", "cold", "heat", "fog", "hail"] as const;
export const CONFIDENCE = ["low", "medium", "high"] as const;

/** Εύρος [min, max] — π.χ. βροχή 20–40 mm. */
const range = z
  .tuple([z.number(), z.number()])
  .refine(([min, max]) => min <= max, { message: "Το min πρέπει να είναι <= max" });

const forecast = z.object({
  rainMm: range.optional(),
  maxGustKmh: range.optional(),
  minTempC: range.optional(),
  maxTempC: range.optional(),
  confidence: z.enum(CONFIDENCE),
  /** Από πού βγήκε η πρόγνωση, π.χ. ["meteo.gr", "ECMWF", "GFS"] */
  sources: z.array(z.string()).min(1),
});

const events = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/events" }),
  schema: z
    .object({
      title: z.string(),
      summary: z.string().max(220),
      status: z.enum(STATUSES),
      draft: z.boolean().default(false),
      /** Πότε δημοσιεύτηκε η πρώτη εκδοχή (watch/forecast). */
      publishedAt: z.coerce.date(),
      /** Χρονικό παράθυρο που αφορά η κακοκαιρία. */
      window: z.object({
        start: z.coerce.date(),
        end: z.coerce.date(),
      }),
      hazards: z.array(z.enum(HAZARDS)).min(1),
      forecast,
      cover: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      if (data.window.end < data.window.start) {
        ctx.addIssue({ code: "custom", path: ["window", "end"], message: "Το end είναι πριν το start" });
      }
    }),
});

export const collections = { events };
