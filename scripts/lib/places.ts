import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
// Which places a change touches, and which profiles check them (scripts/deploy-check.ts, scripts/desk-check.ts).
export const DESK_PLACES = ["Agent", "Manual", "Portal", "Today", "Calendar", "Notes", "Board", "Index", "Quests", "Fixer", "Computer", "Observatory", "Console", "Lossless", "Invoicer", "Contracts"];
// (perf.ts's names: the Desk places it measures, and Nova Phone's busiest screens)
export const PERF_DESK = ["Agent", "Portal", "Today", "Calendar", "Notes", "Board", "Index", "Quests", "Fixer", "Computer", "Observatory", "Console", "Invoicer", "Contracts"];
export const PERF_PHONE = ["Phone Today", "Phone Inbox", "Phone Calendar", "Phone Money", "Phone More", "Phone Agent", "Phone Notes", "Phone Quests"];
// WebKit and Gecko on the tablet-on-its-side and computer profiles (Blink has every form, in forms.ts)
export const DESK_PROFILES: Record<string, string[]> = {
  webkit: ["iPad Pro 11 landscape", "iPad Mini landscape", "Desktop Safari", "Computer 1440x900", "Computer 1366x400", "Computer 1024x768", "Computer 977x308"],
  firefox: ["Galaxy Tab S9 landscape", "Desktop Firefox", "Computer 1440x900", "Computer 1366x400", "Computer 1024x768", "Computer 977x308"],
  chromium: ["Galaxy Tab S9 landscape", "Desktop Chrome", "Computer 1440x900", "Computer 1366x400", "Computer 1024x768", "Computer 977x308"],
};
const BY_DIR: Record<string, string[]> = {
  agent: ["Agent", "Manual"], portal: ["Portal", "Today"], calendar: ["Calendar"], notes: ["Notes"], board: ["Board"], index: ["Index"],
  quests: ["Quests"], fixer: ["Fixer"], computer: ["Computer"], observatory: ["Observatory"], console: ["Console"], lossless: ["Lossless"], invoicer: ["Invoicer"], contracts: ["Contracts"],
};
// live's path of a web/ file (web/agent/chat.html is live's agent/index.html; web/agent/assets/X is live's agent/X)
export const livePath = (f: string) => (f === "agent/chat.html" ? "agent/index.html" : f.startsWith("agent/assets/") ? "agent/" + f.slice(13) : f);
// What Nova Phone loads from outside web/phone/ (live paths), read from a tree's phone/ files
export function phoneLoads(tree: string): Set<string> {
  const got = new Set<string>();
  const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.(html|js|css|webmanifest|json)$/.test(e.name)) for (const m of readFileSync(f, "utf8").matchAll(/["'(`]\/([a-z-]+\/[A-Za-z0-9_./-]+\.[a-z0-9]+)/g)) if (!m[1].startsWith("phone/")) got.add(m[1]); } };
  try { walk(join(tree, "phone")); } catch {}
  return got;
}
// Which app a change is in (ns CLAUDE.md 2c.6): each app is checked only on its own screens.
//   Nova Desk (/agent/ and its panels): computer windows (every size) and tablets on their side;
//   Nova Phone (web/phone/): phones (upright and sideways) and upright tablets, on all three engines;
//   both: web/shared/ (which both load, and where the sign-in and the redirect that picks the app live), or anything
//   web/phone/ loads from outside it (phoneLoads).
// Returns the Desk places touched (with Agent, which hosts every panel; a change to web/agent/ touches every place it
// hosts), whether Nova Phone is touched, the forms for each, and perf.ts's places and devices for each.
export const DESK_FORMS = ["desktop", "tablet-side"];
export const PHONE_FORMS = ["phone-up", "phone-side", "tablet-up"];
export function affected(files: string[], loads: Set<string> = new Set()) {
  const desk = new Set<string>();
  let phone = false, deskApp = false;
  for (const f of files) {
    const dir = f.split("/")[0];
    if (dir === "shared") { DESK_PLACES.forEach((p) => desk.add(p)); phone = true; deskApp = true; continue; }
    if (dir === "phone") { phone = true; continue; }
    if (loads.has(livePath(f))) phone = true;
    deskApp = true;
    // (/agent/ hosts every Desk place: a change to it can move any of them)
    if (dir === "agent") DESK_PLACES.forEach((p) => desk.add(p));
    else (BY_DIR[dir] || []).forEach((p) => desk.add(p));
  }
  if (deskApp) desk.add("Agent");
  const deskList = DESK_PLACES.filter((p) => desk.has(p));
  return {
    desk: deskList, deskApp, phone,
    // (forms.ts on a phone or upright tablet: every place, each of which opens Nova Phone there)
    forms: [...(deskApp ? DESK_FORMS.map((k) => ({ kind: k, places: deskList })) : []), ...(phone ? PHONE_FORMS.map((k) => ({ kind: k, places: DESK_PLACES })) : [])],
    perf: [...(deskApp ? [{ places: PERF_DESK.filter((p) => desk.has(p)), devices: DESK_FORMS }] : []), ...(phone ? [{ places: PERF_PHONE, devices: PHONE_FORMS }] : [])],
  };
}
