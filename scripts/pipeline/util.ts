import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const USER_AGENT = "thess-weather-pipeline/1.0";

/** GET με timeout και δύο επαναλήψεις για σφάλματα δικτύου ή 5xx. */
export async function fetchWithRetry(url: string, init: RequestInit = {}, attempts = 3): Promise<Response> {
  let lastError: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { "user-agent": USER_AGENT, ...init.headers },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok || (res.status < 500 && res.status !== 429)) return res;
      lastError = new Error(`HTTP ${res.status} από ${url}`);
    } catch (err) {
      lastError = err;
    }
    if (i < attempts) await new Promise((r) => setTimeout(r, 2_000 * i));
  }
  throw lastError;
}

export const toJson = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;

/** Γράφει JSON. Με `overwrite: false` αποτυγχάνει αν το αρχείο υπάρχει ήδη. */
export function writeJson(path: string, data: unknown, { overwrite }: { overwrite: boolean }) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, toJson(data), { encoding: "utf8", flag: overwrite ? "w" : "wx" });
}

/** Στρογγυλεύει σε ένα δεκαδικό και κρατά το `null`. */
export const round1 = (n: number | null | undefined) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);
