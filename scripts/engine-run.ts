// One engine's share of a deploy check, in ONE long-lived browser (scripts/deploy-check.ts starts one of these per
// engine at the same time: Blink here, WebKit and Gecko each in one Playwright container started once for the run).
//   node_modules/.bin/tsx scripts/engine-run.ts <webkit|firefox|chromium> <tasks.json> <results.jsonl>
// First proves this engine's tool noise (scripts/lib/noise.ts, unless NOISE_PROVEN is given), then runs the tasks,
// RUN_CONCURRENCY at once, each in its own context(s) of the one browser, with exactly the checks, screens and
// waits the scripts on their own use (scripts/lib/forms-check.ts, desk.ts, phone.ts). Each task has a hard time
// limit: when it runs out, its contexts are closed and it's reported as timed out (deploy-check.ts does it again
// alone). A browser that dies is started again for the tasks still to come. Every finished task is one JSON line in
// <results.jsonl> and one "DONE" line on stdout.
import { appendFileSync, readFileSync } from "node:fs";
import { chromium, webkit, firefox, type Browser, type BrowserContext } from "playwright";
import { hold } from "./lib/looks";
import { proveNoise } from "./lib/noise";
import { FORMS, PLACES, formRows } from "./lib/forms-check";
import { deskRows } from "./lib/desk";
import { PROFILES, phoneProfile } from "./lib/phone";

export type Task = { id: string; kind: "forms" | "desk" | "phone"; root: string; out: string; name: string; places: string[]; limit: number };
const engine = process.argv[2] as "webkit" | "chromium" | "firefox";
const tasks = JSON.parse(readFileSync(process.argv[3], "utf8")) as Task[];
const results = process.argv[4];
const cap = Math.max(1, +(process.env.RUN_CONCURRENCY || 4));
const release = await hold();
const launcher = { webkit, chromium, firefox }[engine];
let browser: Browser = await launcher.launch();
let relaunching: Promise<Browser> | null = null;
async function live(): Promise<Browser> {
  if (browser.isConnected()) return browser;
  return (relaunching ||= (async () => { console.log(`(${engine}: the browser went away; starting it again)`); browser = await launcher.launch(); relaunching = null; return browser; })());
}
if (!process.env.NOISE_PROVEN) {
  const { proven, evidence } = await proveNoise(browser, engine);
  for (const e of evidence) console.log(`  ${e}`);
  console.log(`PROVEN ${proven.join(",")}`);
  process.env.NOISE_PROVEN = proven.join(",");
}

async function run(t: Task) {
  const ctxs = new Set<BrowserContext>();
  const track = (c: BrowserContext) => ctxs.add(c);
  const found: { where: string; what: string }[] = [];
  const t0 = Date.now();
  let timedOut = false, error = "";
  const b = await live();
  const work = (async () => {
    const o = { root: t.root, out: t.out, track, log: (x: string) => console.log(`  ${t.id}: ${x.trim()}`) };
    if (t.kind === "forms") return formRows(b, FORMS.find((f) => f.name === t.name)!, PLACES.filter((p) => t.places.includes(p[0])), o);
    if (t.kind === "desk") return deskRows(b, engine, t.name, t.places, o);
    const p = PROFILES[engine].find(([n]) => n === t.name)!;
    await phoneProfile(b, engine, p, { ...o, fail: (where, what) => found.push({ where, what }) }).catch((e) => found.push({ where: `${engine} · ${t.name}`, what: `stopped: ${String(e?.message || e).split("\n")[0].slice(0, 160)}` }));
    return found;
  })();
  let timer: NodeJS.Timeout | undefined;
  const result = await Promise.race([
    work.catch((e) => { error = String(e?.message || e).split("\n")[0].slice(0, 200); return null; }),
    new Promise<null>((res) => { timer = setTimeout(() => { timedOut = true; res(null); }, t.limit); }),
  ]);
  clearTimeout(timer);
  if (timedOut) { for (const c of ctxs) await c.close().catch(() => {}); await Promise.race([work.catch(() => {}), new Promise((r) => setTimeout(r, 15000))]); }
  const line = { id: t.id, ms: Date.now() - t0, timedOut, error, result: timedOut ? null : result };
  appendFileSync(results, JSON.stringify(line) + "\n");
  const rows = Array.isArray(result) ? (result as any[]) : [];
  const n = t.kind === "phone" ? rows.length : rows.reduce((a, r) => a + r.problems.length, 0);
  const e = t.kind === "phone" ? 0 : rows.reduce((a, r) => a + r.errors.length, 0);
  console.log(`DONE ${t.id} | ${Math.round(line.ms / 1000)} s | ${timedOut ? "RAN OUT OF TIME" : error ? "STOPPED " + error : t.kind === "phone" ? `${n} problem(s)` : `${n} problem(s), ${e} error(s)`}`);
}
try {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(cap, tasks.length) }, async () => { while (i < tasks.length) await run(tasks[i++]); }));
} finally {
  await browser.close().catch(() => {});
  await release();
}
