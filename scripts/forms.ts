// Every place in the Nova suite on every form (22 Oct 2026, the user: "THE ENTIRE NOVA-SUITE NEEDS TO HAVE
// CHANGES SO THERE UNIFIED"; ns/CLAUDE.md 2c). Opens each place as real devices see it: phones and tablets
// upright and on their side with their own user agent, pixel density and touch (Playwright's device list),
// and computer windows from full size down to narrow and short. For each it checks:
//   - the form look.js picked (html[data-form]) is the one that device should get;
//   - nothing is off the screen and nothing scrolls (the Fixer's strict rules: offscreen, onescreen);
//   - no content panel is squashed (a Nova pane or content panel under 90px tall or 150px wide);
//   - and, beside those, console errors, page errors, blocked styles and scripts (CSP) and answers of 500 or more
//     (scripts/lib/page.ts: only proven tool noise dropped);
// and saves a screenshot of each, with one contact sheet per place (place × form) to look over.
//
//   npx tsx scripts/forms.ts <out dir> [local|live] [forms] [places]
//     forms: a comma list of names below, or desktop / phone-up / phone-side / tablet-up / tablet-side (all of
//     that form); places: a comma list of names (Portal, Agent, Calendar…)
// "local" serves a tree of web files over the live site with live's own headers (scripts/lib/serve.ts): this
// folder's web/, or WEB_ROOT (the before and after trees of scripts/deploy-check.sh). Signed in with the shared
// looks session (scripts/lib/looks.ts: it only looks, nothing can be sent or saved; started once for a whole run,
// and when it's taken mid-run the screen is done again with the new one). Places open by the ready signal
// (scripts/lib/page.ts), then the same 5 s settle as always.
// The check itself is scripts/lib/forms-check.ts (scripts/deploy-check.ts runs it in one long-lived browser).
// Writes <out>/forms.json (every place × form: its problems, errors and notes) as well as the list below.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";
import { hold } from "./lib/looks";
import { FORMS as ALL, PLACES as EVERY, formRows, slug, type Row } from "./lib/forms-check";

const out = process.argv[2] || "forms-out";
const local = process.argv[3] !== "live";
const pickForms = process.argv[4] ? process.argv[4].split(",") : null;
const pickPlaces = process.argv[5] ? process.argv[5].split(",") : null;
const FORMS = ALL.filter((f) => !pickForms || pickForms.includes(f.name) || pickForms.includes(f.form));
const PLACES = EVERY.filter((p) => !pickPlaces || pickPlaces.includes(p[0]));

const release = await hold();
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const results: string[] = [];
const json: Row[] = [];
try {
  let i = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (i < FORMS.length) {
      const f = FORMS[i++];
      const rows = await formRows(browser, f, PLACES, { root: local ? undefined : null, out, log: console.log });
      for (const r of rows) {
        json.push(r);
        for (const x of r.problems.slice(0, 8)) results.push(`${r.place} | ${f.name} | ${x}`);
        if (r.problems.length > 8) results.push(`${r.place} | ${f.name} | … and ${r.problems.length - 8} more`);
        for (const x of r.errors.slice(0, 4)) results.push(`${r.place} | ${f.name} | [error] ${x}`);
        for (const x of r.infra) results.push(`${r.place} | ${f.name} | ERROR ${x}`);
      }
      console.log(`done ${f.name}`);
    }
  }));
} finally { await browser.close(); await release(); }
writeFileSync(join(out, "forms.json"), JSON.stringify(json, null, 1));
// (a contact sheet per place: every form side by side)
if (FORMS.length > 1) for (const [place] of PLACES) {
  const shots = FORMS.map((f) => join(out, `${slug(place)}--${slug(f.name)}.png`)).filter((p) => existsSync(p));
  if (shots.length) try {
    execFileSync("montage", [...shots.flatMap((p) => ["-label", p.split("--")[1].replace(/\.png$/, ""), p]), "-geometry", "360x360>+6+6", "-tile", "6x", "-background", "#111", "-fill", "#ddd", join(out, `sheet-${slug(place)}.png`)]);
  } catch (e) {}
}
console.log(results.sort().join("\n") || "Every place on every form: right form, nothing off the screen or scrolling, nothing squashed");
console.log(`${results.length} finding(s)`);
