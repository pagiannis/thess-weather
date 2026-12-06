import { getCollection, type CollectionEntry } from "astro:content";

export type WeatherEvent = CollectionEntry<"events">;

/** Όλα τα επεισόδια· τα drafts φαίνονται μόνο στο `npm run dev`. */
export async function getEvents(): Promise<WeatherEvent[]> {
  const all = await getCollection("events", ({ data }) => import.meta.env.DEV || !data.draft);
  return all.sort((a, b) => b.data.window.start.getTime() - a.data.window.start.getTime());
}

/** Ό,τι δεν έχει κλείσει ακόμα (watch / forecast / ongoing), το πιο κοντινό πρώτο. */
export const activeEvents = (events: WeatherEvent[]) =>
  events
    .filter((e) => e.data.status !== "verified")
    .sort((a, b) => a.data.window.start.getTime() - b.data.window.start.getTime());

export const verifiedEvents = (events: WeatherEvent[]) => events.filter((e) => e.data.status === "verified");
