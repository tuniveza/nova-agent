// Nova Desk's places on one browser engine (ns CLAUDE.md 2c, 2d): WebKit (Safari, every iPad) and Gecko (Firefox)
// on the tablet-on-its-side and computer profiles, the way scripts/forms.ts checks Blink. For each profile × place:
//   - the form look.js picked (html[data-form]) is the one that device should get;
//   - the Fixer's strict rules (src/fixer/strict.ts measureStrict: off the screen, one screen, one line), on the
//     page and in the place's own panel;
//   - console errors, page errors, blocked styles and scripts (CSP) and answers of 500 or more (scripts/lib/page.ts:
//     only noise scripts/noise-proof.ts proved to be the tool's is dropped, NOISE_PROVEN);
//   - the place opens and draws (the ready signal: WebKit's load event can wait forever on Nova's live streams);
// with a screenshot of each.
//   npx tsx scripts/desk-check.ts <webkit|firefox|chromium> <out dir> <profiles> <places> [local|live]
//     profiles: a comma list of names below (or "all" for the engine's own list); places: names as in forms.ts
// "local" (the default) serves WEB_ROOT (or this folder's web/) over the live site with live's own headers.
// WebKit and Firefox need the Playwright container (this computer lacks WebKit's libraries): scripts/deploy-check.sh
// runs one container per profile, side by side. Signed in with the shared looks session (scripts/lib/looks.ts);
// a screen looked at while the session was taken is done again. The check itself is scripts/lib/desk.ts. Writes <out>/desk.json; exits 0 (the caller
// compares).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, webkit, firefox } from "playwright";
import { hold } from "./lib/looks";
import { DESK_PROFILES } from "./lib/places";
import { deskRows, type DeskRow } from "./lib/desk";

const engine = (process.argv[2] || "webkit") as "webkit" | "chromium" | "firefox";
const out = process.argv[3] || ".desk-check";
const local = process.argv[6] !== "live";
mkdirSync(out, { recursive: true });
const pickProfiles = !process.argv[4] || process.argv[4] === "all" ? DESK_PROFILES[engine] : process.argv[4].split(",");
const pickPlaces = (process.argv[5] || "Agent").split(",");

const release = await hold();
const browser = await ({ webkit, chromium, firefox }[engine]).launch();
const rows: DeskRow[] = [];
try {
  // (every profile at once, each its own window, the same steps and waits as one at a time; ONE_AT_A_TIME=1: in turn)
  const each = async (name: string) => {
    try {
      for (const r of await deskRows(browser, engine, name, pickPlaces, { root: local ? undefined : null, out, log: console.log })) {
        rows.push(r);
        console.log(`${engine} · ${name} · ${r.place}: ${r.problems.length} problem(s), ${r.errors.length} error(s)${r.infra.length ? " STOPPED " + r.infra[0] : ""}`);
        for (const x of [...r.problems, ...r.errors.map((e) => "[error] " + e)].slice(0, 12)) console.log("    " + x);
      }
    } catch (e) { rows.push({ place: "*", profile: name, engine, kind: "?", problems: [], errors: [], notes: [], infra: [String(e).split("\n")[0].slice(0, 160)] }); }
  };
  if (process.env.ONE_AT_A_TIME === "1") for (const n of pickProfiles) await each(n);
  else await Promise.all(pickProfiles.map(each));
} finally {
  await browser.close();
  await release();
}
writeFileSync(join(out, "desk.json"), JSON.stringify(rows, null, 1));
