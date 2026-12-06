// Ανοίγει επεισόδιο με το χέρι, για ό,τι δεν βγαίνει από την πρόγνωση (καταιγίδες, χιόνι, ομίχλη, χαλάζι)
// ή που θέλεις να το ανοίξεις πριν το δουν τα μοντέλα.
//
// Χρήση: npm run new -- <πρώτη μέρα> [<τελευταία μέρα>] <φαινόμενα> ["Τίτλος"]
//   npm run new -- 2026-12-14 storm
//   npm run new -- 2026-12-14 2026-12-15 storm,wind "Καταιγίδες Κυριακής"
//
// Φαινόμενα: rain, storm, wind, snow, cold, heat, fog, hail

import { caseId, sortHazards } from "../src/lib/cases.ts";
import { getCases } from "../src/lib/data.ts";
import { addDaysIso, athensTimestamp } from "../src/lib/dates.ts";
import { HAZARDS, CaseFileSchema, type Hazard } from "../src/lib/schemas.ts";
import { writeCaseJson, writeCaseTemplate } from "./pipeline/case-files.ts";

const USAGE = 'Χρήση: npm run new -- YYYY-MM-DD [YYYY-MM-DD] storm,wind ["Τίτλος"]';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const start = args.shift();
if (!start || !DATE.test(start)) fail(USAGE);
const end = args[0] && DATE.test(args[0]) ? args.shift()! : start;
const hazardArg = args.shift();
if (!hazardArg) fail(USAGE);
const title = args.join(" ").trim() || undefined;

const unknown = hazardArg.split(",").filter((h) => !(HAZARDS as readonly string[]).includes(h));
if (unknown.length) fail(`Άγνωστο φαινόμενο: ${unknown.join(", ")}. Επιτρέπονται: ${HAZARDS.join(", ")}`);
const hazards = sortHazards(hazardArg.split(",") as Hazard[]);

const cases = getCases();
const near = cases.find((c) => c.end >= addDaysIso(start, -1) && c.start <= addDaysIso(end, 1));
if (near) {
  fail(
    `Υπάρχει ήδη επεισόδιο σε αυτές τις μέρες: ${near.id} (${near.start} ως ${near.end}).\n` +
      `Πρόσθεσε τα φαινόμενα στο src/content/cases/${near.id}.md, π.χ. hazards: [${hazards.join(", ")}]`,
  );
}

let id = caseId(start, hazards);
for (let n = 2; cases.some((c) => c.id === id); n++) id = `${caseId(start, hazards)}-${n}`;

const now = athensTimestamp();
const parsed = CaseFileSchema.safeParse({
  id,
  openedAt: now,
  openedBy: "author",
  start,
  end,
  hazards,
  updatedAt: now,
});
if (!parsed.success) fail(parsed.error.message);

console.log(`✓ ${writeCaseJson(parsed.data)}`);
const md = writeCaseTemplate(parsed.data, title);
console.log(md ? `✓ ${md}` : `Το κείμενο υπήρχε ήδη: src/content/cases/${id}.md`);
