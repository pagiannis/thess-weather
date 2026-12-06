#!/usr/bin/env node
// Δημιουργεί νέο επεισόδιο σε status "watch".
// Χρήση: npm run new -- 2026-12-14 "Καταιγίδες Κυριακής"
//        (η ημερομηνία είναι η αναμενόμενη έναρξη της κακοκαιρίας)

import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [date, ...titleParts] = process.argv.slice(2);
const title = titleParts.join(" ").trim();

if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) {
  console.error('Χρήση: npm run new -- YYYY-MM-DD "Τίτλος επεισοδίου"');
  process.exit(1);
}

const GREEKLISH = {
  α: "a", ά: "a", β: "v", γ: "g", δ: "d", ε: "e", έ: "e", ζ: "z", η: "i", ή: "i", θ: "th",
  ι: "i", ί: "i", ϊ: "i", ΐ: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", ό: "o",
  π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", ύ: "y", ϋ: "y", ΰ: "y", φ: "f", χ: "x",
  ψ: "ps", ω: "o", ώ: "o",
};

const slug = title
  .toLowerCase()
  .split("")
  .map((c) => GREEKLISH[c] ?? c)
  .join("")
  .normalize("NFD")
  .replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

const file = join("src", "content", "events", `${date}-${slug}.md`);
if (existsSync(file)) {
  console.error(`Υπάρχει ήδη: ${file}`);
  process.exit(1);
}

// Τρέχουσα ώρα Αθήνας σε ISO με offset.
const now = new Date();
const athens = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Athens",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  timeZoneName: "longOffset",
}).format(now); // "2026-12-03 18:05:00 GMT+02:00"
const [d, t, tz] = athens.split(" ");
const offset = tz.replace("GMT", "") || "+00:00";
const publishedAt = `${d}T${t}${offset}`;

const content = `---
title: "${title.replace(/"/g, '\\"')}"
summary: ""
status: watch
draft: true
publishedAt: ${publishedAt}
window:
  start: ${date}T00:00:00${offset}
  end: ${date}T23:59:00${offset}
hazards: [rain]
forecast:
  confidence: low
  sources: [meteo.gr]
  # rainMm: [10, 20]
  # maxGustKmh: [40, 60]
  # minTempC: [0, 3]
  # maxTempC: [10, 12]
---

## Πρόγνωση

*Γράφτηκε ${d.split("-").reverse().slice(0, 2).join("/")}, ${t.slice(0, 5)}.*

## Ενημερώσεις

## Απολογισμός
`;

writeFileSync(file, content);
console.log(`✓ Δημιουργήθηκε: ${file}`);
console.log("  (είναι draft: true, άρα φαίνεται μόνο στο npm run dev μέχρι να το αλλάξεις)");
