// The whole pre-deploy check, one command (ns CLAUDE.md 2c, 2d, 2e, 2f). Run by scripts/deploy-check.sh, which
// builds the trees first (scripts/deploy-trees.sh: before = live as it is, after = live + only the given files).
//   node_modules/.bin/tsx scripts/deploy-check.ts <run dir> [--places A,B] <web files…>
// 1. one looks session for the whole run (scripts/lib/looks.ts), ended once at the end;
// 2. all at once, one long-lived browser per engine (scripts/engine-run.ts): Blink here, WebKit and Gecko each in
//    ONE Playwright container started once for the run. Each browser first proves its tool noise
//    (scripts/lib/noise.ts), then runs its tasks side by side, each in its own context, the before and after trees
//    of the same profile next to each other:
//      - Blink: every form (scripts/lib/forms-check.ts, as forms.ts), every touched place (or --places);
//      - WebKit and Gecko: the tablet-on-its-side and computer profiles (scripts/lib/desk.ts, as desk-check.ts) on
//        the touched Desk places, with Agent (which hosts them all);
//      - when web/phone/ or web/shared/ is touched: Nova Phone on all three (scripts/lib/phone.ts, as phone-check.ts);
//    only how many run at once is limited (DEPLOY_CHECK_CHROMIUM / _WEBKIT / _FIREFOX), never what each does.
//    Every task has a hard time limit; one that ran out of time, stopped, or met a time-out on the way (a place that
//    never opened, fonts that never came) is done again ALONE with its pair from the other tree, in the same
//    container, before it's called a fault or a pass (2f.5), and the output says so;
// 3. then speed, alone (na/.checks/perf.lock: never beside another speed run), the moment the machine is quiet: scripts/perf.ts on the touched places and their host, every
//    device, each tree twice, interleaved before, after, before, after; a number only counts as slower when both
//    after runs are worse than both before runs by more than its margin (layout shift, idle layouts and repainting
//    animations: by anything at all), and the bars of 2e are checked on the after runs;
// 4. a progress line per finished item; then one table: per place × engine/form, problems before → after (new ones
//    marked), errors (new, or also on live), speed before → after; DEPLOY OK or DEPLOY BLOCKED with the reasons,
//    the total time and each stage's. Blocked by anything new; what's also on live is listed but doesn't block.
//    On DEPLOY OK it writes <run dir>/passed.json (the files and their sha256), which scripts/deploy-files.sh needs.
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, openSync, closeSync, symlinkSync, unlinkSync, realpathSync, appendFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { cpus } from "node:os";
import { NA, LOOKS_FILE, hold } from "./lib/looks";
import { DESK_PLACES, DESK_PROFILES, affected, phoneLoads } from "./lib/places";
import { FORMS } from "./lib/forms-check";
import { perfLock } from "./lib/perflock";
import { PROFILES as PHONES } from "./lib/phone";

const t0 = Date.now();
const argv = process.argv.slice(2);
const run = resolve(argv.shift() || "");
let pickPlaces: string[] | null = null;
const files: string[] = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--places") pickPlaces = argv[++i].split(",");
  else if (argv[i].startsWith("--places=")) pickPlaces = argv[i].slice(9).split(",");
  else files.push(argv[i].replace(/^web\//, ""));
}
if (!existsSync(join(run, "before/.live-layout")) || !files.length) { console.error("usage: scripts/deploy-check.sh [--places A,B] <web files…>"); process.exit(2); }
const runId = basename(run).replace(/[^a-z0-9-]/gi, "");
const TREES = { before: join(run, "before"), after: join(run, "after") } as const;
type Tree = keyof typeof TREES;
// (each app only on its own screens, 2c.6: Nova Desk on computers and tablets on their side, Nova Phone on phones and
// upright tablets; both when the change is in what both load)
const touched = affected(files, new Set([...phoneLoads(TREES.before), ...phoneLoads(TREES.after)]));
if (pickPlaces) {
  const keep = (p: string) => p === "Agent" || pickPlaces!.includes(p);
  touched.desk = touched.desk.filter(keep);
  touched.forms = touched.forms.map((f) => ({ ...f, places: f.places.filter(keep) }));
  touched.perf = touched.perf.map((x) => ({ ...x, places: x.places.filter((p) => p.startsWith("Phone ") || keep(p)) }));
}
const slug = (x: string) => x.replace(/[^a-z0-9]+/gi, "-").toLowerCase().replace(/^-|-$/g, "");
const ENGINE: Record<string, string> = { chromium: "Blink", webkit: "WebKit", firefox: "Gecko" };
const version = JSON.parse(readFileSync(join(NA, "node_modules/playwright/package.json"), "utf8")).version;
const IMAGE = `mcr.microsoft.com/playwright:v${version}-noble`;
const n = cpus().length;
const CAP: Record<string, number> = {
  chromium: +(process.env.DEPLOY_CHECK_CHROMIUM || 0) || Math.max(2, Math.round(n / 2)),
  webkit: +(process.env.DEPLOY_CHECK_WEBKIT || 0) || Math.max(2, Math.round(n * 0.4)),
  firefox: +(process.env.DEPLOY_CHECK_FIREFOX || 0) || Math.max(2, Math.round(n / 3)),
};
const realModules = realpathSync(join(NA, "node_modules"));
const log = (x: string) => console.log(x);
const secs = (ms: number) => ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`;
const clock = () => { const t = Math.round((Date.now() - t0) / 1000); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

// ---- processes and containers: tracked by PID group and by name, cleaned up by name
const procs = new Map<number, ChildProcess>();
const containers = new Set<string>();
function spawnTracked(cmd: string, args: string[], env: Record<string, string>, logFile: string, onLine?: (l: string) => void, onPid?: (pid: number) => void): Promise<number | null> {
  const fd = openSync(logFile, "a");
  return new Promise((res) => {
    const child = spawn(cmd, args, { cwd: NA, env: { ...process.env, ...env }, detached: true, stdio: ["ignore", "pipe", fd] });
    if (child.pid) { procs.set(child.pid, child); onPid?.(child.pid); }
    let buf = "";
    child.stdout!.on("data", (d) => { appendFileSync(logFile, d); buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); onLine?.(l); } });
    let done = false;
    const finish = (code: number | null) => { if (done) return; done = true; if (child.pid) procs.delete(child.pid); try { closeSync(fd); } catch {} res(code); };
    child.on("exit", (c) => setTimeout(() => finish(c), 50));
    child.on("error", (e) => { appendFileSync(logFile, `couldn't start: ${e}\n`); finish(-1); });
  });
}
function killGroup(pid: number) {
  try { process.kill(-pid, "SIGTERM"); } catch {}
  setTimeout(() => { try { process.kill(-pid, "SIGKILL"); } catch {} }, 5000).unref();
}
function removeContainer(name: string) { try { execFileSync("podman", ["rm", "-f", "-t", "2", name], { stdio: "ignore" }); } catch {} containers.delete(name); }
function cleanup() {
  for (const pid of [...procs.keys()]) killGroup(pid);
  for (const c of [...containers]) removeContainer(c);
  try {
    const names = execFileSync("podman", ["ps", "-a", "--filter", `name=^deploycheck-${runId}-`, "--format", "{{.Names}}"], { encoding: "utf8" }).split("\n").filter(Boolean);
    if (names.length) execFileSync("podman", ["rm", "-f", "-t", "2", ...names], { stdio: "ignore" });
  } catch {}
}
// One container per engine, started once for the run (the image is pulled only when it isn't here yet)
function startContainer(engine: string): string {
  const name = `deploycheck-${runId}-${engine}`;
  removeContainer(name);
  execFileSync("podman", ["run", "-d", "--rm", "--init", "--name", name, "--network=host", "--ipc=host", "--userns=keep-id", "-e", "HOME=/tmp", "-e", "NODE_OPTIONS=--dns-result-order=ipv4first",
    "-v", `${NA}:${NA}`, ...(realModules !== join(NA, "node_modules") ? ["-v", `${realModules}:${realModules}`] : []), "-w", NA, IMAGE, "sleep", "infinity"], { stdio: "ignore" });
  containers.add(name);
  return name;
}

// ---- tasks: what each engine's browser does (the same as forms.ts / desk-check.ts / phone-check.ts on their own)
type Job = { id: string; pair: string; kind: "forms" | "desk" | "phone" | "perf"; tree: Tree; engine: string; name: string; places: string[]; out: string; limit: number;
  result?: any; timedOut?: boolean; error?: string; ms?: number; history: string[] };
const out = (x: string) => join(run, "out", x);
const jobs: Job[] = [];
const add = (j: Omit<Job, "history" | "id" | "out">, dir: string) => { for (const tree of ["before", "after"] as Tree[]) jobs.push({ ...j, tree, id: `${j.pair} · ${tree}`, out: out(`${dir}-${tree}`), history: [] }); };
for (const e of ["webkit", "firefox", "chromium"]) if (touched.phone) for (const [name] of PHONES[e]) add({ pair: `phone ${e} ${name}`, kind: "phone", engine: e, name, places: [], limit: 20 * 60_000 } as any, "phone");
for (const f of FORMS) for (const { kind, places } of touched.forms) if (f.form === kind) add({ pair: `forms ${f.name}`, kind: "forms", engine: "chromium", name: f.name, places, limit: 120_000 + places.length * 60_000 } as any, "forms");
if (touched.deskApp) for (const e of ["webkit", "firefox"]) for (const name of DESK_PROFILES[e]) add({ pair: `desk ${e} ${name}`, kind: "desk", engine: e, name, places: touched.desk, limit: 150_000 + touched.desk.length * 90_000 } as any, "desk");
const proven: Record<string, string> = {};
const proofLines: string[] = [];
let doneN = 0;
// One engine's browser on these jobs (cap at once). In the container when it isn't Blink.
async function engineRun(engine: string, list: Job[], cap: number, stage: string): Promise<void> {
  if (!list.length) return;
  mkdirSync(out("runs"), { recursive: true });
  const tf = out(`runs/${engine}-${stage}.json`), rf = out(`runs/${engine}-${stage}.jsonl`), lf = out(`runs/${engine}-${stage}.log`);
  writeFileSync(tf, JSON.stringify(list.map((j) => ({ id: j.id, kind: j.kind, root: TREES[j.tree], out: j.out, name: j.name, places: j.places, limit: stage === "alone" ? j.limit * 2 : j.limit }))));
  writeFileSync(rf, "");
  for (const j of list) mkdirSync(j.out, { recursive: true });
  const env: Record<string, string> = { LOOKS_FILE, LOOKS_HELD: "1", HEADERS_DIR: join(run, "headers"), RUN_CONCURRENCY: String(cap), ...(proven[engine] !== undefined ? { NOISE_PROVEN: proven[engine] || "-" } : {}), ...(stage === "alone" ? { ONE_AT_A_TIME: "1" } : {}) };
  const args = ["scripts/engine-run.ts", engine, tf, rf];
  // (a watchdog: no task finished for longer than the longest task may take → the runner is stopped; what it
  // hadn't finished counts as ran out of time and is done again alone)
  const longest = Math.max(...list.map((j) => j.limit)) * (stage === "alone" ? 2 : 1) + 120_000;
  let last = Date.now(), container = "", pid = 0;
  const onLine = (l: string) => {
    if (l.startsWith("DONE ")) { last = Date.now(); doneN++; log(`[${clock()}] ${ENGINE[engine]}${stage === "alone" ? " (alone)" : ""}: ${l.slice(5)}  (${doneN}/${jobs.length})`); }
    else if (l.startsWith("PROVEN ")) proven[engine] = l.slice(7).trim();
    else if (/^ {2}\w+ (screenshot-style|interactive-widget)/.test(l)) proofLines.push(l);
    else if (/signed in again|went away/.test(l)) log(`[${clock()}] ${ENGINE[engine]}: ${l.trim()}`);
  };
  let p: Promise<number | null>;
  if (engine === "chromium") p = spawnTracked(join(NA, "node_modules/.bin/tsx"), args, env, lf, onLine, (x) => (pid = x));
  else {
    container = `deploycheck-${runId}-${engine}`;
    if (!containers.has(container)) startContainer(engine);
    p = spawnTracked("podman", ["exec", ...Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]), container, "node_modules/.bin/tsx", ...args], {}, lf, onLine);
  }
  const dog = setInterval(() => {
    if (Date.now() - last < longest) return;
    log(`[${clock()}] ${ENGINE[engine]}: nothing finished for ${secs(Date.now() - last)}: stopping that browser`);
    clearInterval(dog);
    if (container) removeContainer(container);
    if (pid) killGroup(pid);
  }, 15_000);
  await p;
  clearInterval(dog);
  const got = new Map(readFileSync(rf, "utf8").split("\n").filter(Boolean).map((l) => { const x = JSON.parse(l); return [x.id, x]; }));
  for (const j of list) {
    const r = got.get(j.id);
    j.result = r ? r.result : null; j.timedOut = r ? r.timedOut : true; j.error = r ? r.error : "its browser stopped before it finished"; j.ms = r ? r.ms : 0;
    j.history.push(`${stage === "alone" ? "alone" : "side by side"}: ${!r ? "never finished (the browser was stopped)" : r.timedOut ? `ran out of time (${secs(stage === "alone" ? j.limit * 2 : j.limit)})` : r.error ? `stopped: ${r.error}` : "done"} in ${secs(j.ms || 0)}`);
  }
}
// (anything that may have been the machine being busy rather than the app: done again alone)
function shaky(job: Job): string | null {
  if (job.timedOut) return "ran out of time";
  if (job.result == null) return `stopped: ${job.error || "no results"}`;
  if (job.kind === "forms" || job.kind === "desk") {
    const rows = job.result as any[];
    const inf = rows.find((r) => r.infra.length);
    if (inf) return `stopped at ${inf.place}: ${inf.infra[0]}`;
    const timeout = (p: string) => /^\[ready\]|^\[fonts\] still loading/.test(p);
    const slow = rows.find((r) => r.problems.some(timeout));
    if (slow) return `a time-out at ${slow.place}: ${slow.problems.find(timeout)}`;
  }
  if (job.kind === "phone") {
    const st = (job.result as any[]).find((p) => /^stopped:|Timeout \d+ms exceeded|^\[ready\]|^\[fonts\] still loading/.test(p.what));
    if (st) return `${st.where}: ${st.what.slice(0, 100)}`;
  }
  if (job.kind === "perf" && (job.result as any[]).some((r) => r.error)) return `a measurement failed: ${(job.result as any[]).find((r) => r.error).error}`;
  return null;
}

// ---- the run
const release = await hold();
process.env.LOOKS_FILE = LOOKS_FILE;
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(sig, () => { log(`\nstopped (${sig}): cleaning up`); cleanup(); release().finally(() => process.exit(130)); });
const phases: string[] = [];
let busyNote = "";
const perfRuns: Job[] = [];
const aloneNotes: string[] = [];
try {
let phaseT = Date.now();
try { execFileSync("podman", ["image", "exists", IMAGE], { stdio: "ignore" }); }
catch { log(`getting ${IMAGE} (once; kept for every run after)…`); execFileSync("podman", ["pull", IMAGE], { stdio: "inherit" }); }
log(`deploy check ${runId}: ${files.join(" ")}`);
log(`  touches: ${touched.deskApp ? `Nova Desk (${touched.desk.join(", ")}: computers and tablets on their side)` : ""}${touched.deskApp && touched.phone ? " and " : ""}${touched.phone ? "Nova Phone (phones and upright tablets)" : ""}`);
log(`  side by side: ${jobs.length} tasks in 3 browsers (Blink ${jobs.filter((j) => j.engine === "chromium").length}, up to ${CAP.chromium} at once; WebKit ${jobs.filter((j) => j.engine === "webkit").length}, up to ${CAP.webkit}; Gecko ${jobs.filter((j) => j.engine === "firefox").length}, up to ${CAP.firefox})`);
for (const e of ["webkit", "firefox"]) startContainer(e);
phases.push(`containers started: ${secs(Date.now() - phaseT)}`);
phaseT = Date.now();
await Promise.all(["chromium", "webkit", "firefox"].map((e) => engineRun(e, jobs.filter((j) => j.engine === e), CAP[e], "side")));
phases.push(`side by side (${jobs.length} tasks, 3 browsers, noise proofs included): ${secs(Date.now() - phaseT)}`);
// alone: anything that may have been the busy machine, with its pair from the other tree, engine by engine
phaseT = Date.now();
const again = new Map<string, string>();
for (const j of jobs) { const why = shaky(j); if (why && !again.has(j.pair)) again.set(j.pair, `${j.tree}: ${why}`); }
if (again.size) {
  log(`[${clock()}] doing ${again.size} again alone: ${[...again.keys()].join(", ")}`);
  for (const e of ["chromium", "webkit", "firefox"]) await engineRun(e, jobs.filter((j) => j.engine === e && again.has(j.pair)), 1, "alone");
  for (const [pair, why] of again) {
    const still = jobs.filter((x) => x.pair === pair).map((x) => shaky(x)).filter(Boolean);
    aloneNotes.push(`${pair} (side by side, ${why}) → alone: ${still.length ? "STILL " + still.join("; ") : "fine"}`);
  }
  phases.push(`done again alone (${again.size}): ${secs(Date.now() - phaseT)}`);
}
for (const c of [...containers]) removeContainer(c);

// speed, alone, on a quiet machine
phaseT = Date.now();
// (each app's places on its own devices only: one perf.ts per app in each run)
const perfSegs = touched.perf.filter((x) => x.places.length);
if (perfSegs.length) {
  for (const [k, tree] of [[1, "before"], [1, "after"], [2, "before"], [2, "after"]] as [number, Tree][]) for (const [si, seg] of perfSegs.entries())
    perfRuns.push({ id: `perf ${tree} ${k}${perfSegs.length > 1 ? (si ? " phone" : " desk") : ""}`, pair: `perf ${tree} ${k}`, kind: "perf", tree, engine: "chromium", name: seg.devices.join(","), places: seg.places, out: out(`perf-${tree}-${k}-${si}`), limit: 300_000 + seg.places.length * 7 * 45_000, history: [] });
  // (one speed run at a time, whoever runs it: the lock for the whole stage, then a quiet machine before each run)
  const unlock = await perfLock((x) => log(`[${clock()}]${x}`));
  try {
  for (const p of perfRuns) {
    for (let tries = 0; tries < 2; tries++) {
      const q = await quiet();
      if (q) busyNote ||= q;
      const t = Date.now();
      mkdirSync(p.out, { recursive: true });
      let timedOut = false;
      let ppid = 0;
      const pr = spawnTracked(join(NA, "node_modules/.bin/tsx"), ["scripts/perf.ts", p.out, "local", p.name, p.places.join(",")], { LOOKS_FILE, LOOKS_HELD: "1", PERF_LOCK_HELD: "1", HEADERS_DIR: join(run, "headers"), WEB_ROOT: TREES[p.tree] }, join(p.out, "perf.log"), undefined, (x) => (ppid = x));
      const timer = setTimeout(() => { timedOut = true; if (ppid) killGroup(ppid); }, p.limit);
      await pr; clearTimeout(timer);
      p.timedOut = timedOut; p.ms = Date.now() - t;
      try { p.result = JSON.parse(readFileSync(join(p.out, "perf.json"), "utf8")); } catch { p.result = null; }
      p.history.push(`${timedOut ? "ran out of time" : "done"} in ${secs(p.ms)}`);
      const why = shaky(p);
      log(`[${clock()}] speed ${p.id}: ${secs(p.ms)}${why ? ` (${why}: measuring again)` : ""}`);
      if (!why) break;
    }
  }
  } finally { unlock(); }
  phases.push(`speed, alone (4 runs: before, after, before, after): ${secs(Date.now() - phaseT)}`);
}
// (no other work here: the processors under 15% busy over 3 s, waited for up to 10 minutes)
async function quiet(): Promise<string> {
  const busy = async () => {
    const stat = () => readFileSync("/proc/stat", "utf8").split("\n")[0].split(/\s+/).slice(1).map(Number);
    const a = stat(); await new Promise((r) => setTimeout(r, 3000)); const b = stat();
    const d = b.map((x, i) => x - a[i]); const total = d.reduce((x, y) => x + y, 0);
    return total ? 1 - (d[3] + d[4]) / total : 0;
  };
  const until = Date.now() + 600_000;
  let b = await busy();
  while (b > 0.15 && Date.now() < until) { log(`  waiting for a quiet machine (processors ${Math.round(b * 100)}% busy, want under 15%)`); await new Promise((r) => setTimeout(r, 10_000)); b = await busy(); }
  return b > 0.15 ? `the machine never went quiet in 10 minutes (processors ${Math.round(b * 100)}% busy: other work running beside the check)` : "";
}

// ---- comparing
const norm = (x: string) => x.replace(/\d+(\.\d+)?/g, "#").replace(/\s+/g, " ").trim();
function diff(b: string[], a: string[]) {
  const left = new Map<string, number>();
  for (const x of b) left.set(norm(x), (left.get(norm(x)) || 0) + 1);
  const fresh: string[] = [], old: string[] = [];
  for (const x of a) { const k = norm(x); if (left.get(k)) { left.set(k, left.get(k)! - 1); old.push(x); } else fresh.push(x); }
  return { fresh, old };
}
type Line = { place: string; what: string; pb: number; pa: number; pnew: string[]; enew: string[]; eold: string[]; speed: string; failed: string[] };
const lines: Line[] = [];
const blocked: string[] = [];
const alsoLive = new Map<string, string>(); // (normalised → as found)
const also = (where: string, x: string) => { if (!alsoLive.has(where + norm(x))) alsoLive.set(where + norm(x), `${where}: ${x}`); };
const byKey = (rows: any[], key: (r: any) => string) => new Map(rows.map((r) => [key(r), r]));
function collect(kind: "forms" | "desk") {
  const groups = new Map<string, Line>();
  for (const pair of new Set(jobs.filter((j) => j.kind === kind).map((j) => j.pair))) {
    const [jb, ja] = (["before", "after"] as Tree[]).map((t) => jobs.find((j) => j.pair === pair && j.tree === t)!);
    const key = (r: any) => `${r.place}|${r.form || r.profile}`;
    const B = byKey(jb.result || [], key), A = byKey(ja.result || [], key);
    for (const [k, ra] of A) {
      const rb = B.get(k) || { problems: [], errors: [] };
      const what = kind === "forms" ? `Blink · ${ra.kind}` : `${ENGINE[ra.engine]} · ${ra.kind}`;
      const g = groups.get(ra.place + "|" + what) || { place: ra.place, what, pb: 0, pa: 0, pnew: [], enew: [], eold: [], speed: "", failed: [] };
      g.pb += rb.problems.length; g.pa += ra.problems.length;
      const d = diff(rb.problems, ra.problems);
      g.pnew.push(...d.fresh.map((x) => `${ra.form || ra.profile}: ${x}`));
      const e = diff(rb.errors, ra.errors);
      g.enew.push(...e.fresh.map((x) => `${ra.form || ra.profile}: ${x}`));
      g.eold.push(...e.old);
      e.old.forEach((x) => also(ra.place, x));
      if (ra.infra.length) g.failed.push(`${ra.form || ra.profile}: ${ra.infra[0]}`);
      groups.set(ra.place + "|" + what, g);
    }
    for (const j of [jb, ja]) if (j.result == null || j.timedOut) blocked.push(`${j.id}: couldn't be checked (${j.history.join("; ")})`);
  }
  return [...groups.values()];
}
lines.push(...collect("forms"), ...collect("desk"));
// Nova Phone (each engine's phone profiles together)
if (touched.phone) for (const e of ["webkit", "firefox", "chromium"]) {
  const mine = (t: Tree) => jobs.filter((j) => j.kind === "phone" && j.engine === e && j.tree === t);
  const flat = (t: Tree) => mine(t).flatMap((j) => (j.result || []).map((p: any) => `${p.where.replace(/^\w+ · /, "")}: ${p.what}`));
  const b = flat("before"), a = flat("after");
  const d = diff(b, a);
  const isErr = (x: string) => /: (HTTP \d|page error|BLOCKED|UNHANDLED|Failed to load|.*error)/i.test(x);
  lines.push({ place: "Nova Phone", what: `${ENGINE[e]} · phones`, pb: b.length, pa: a.length, pnew: d.fresh.filter((x) => !isErr(x)), enew: d.fresh.filter(isErr), eold: d.old.filter(isErr), speed: "", failed: [] });
  d.old.forEach((x) => also(`Nova Phone (${ENGINE[e]})`, x));
  for (const j of [...mine("before"), ...mine("after")]) if (j.result == null || j.timedOut) blocked.push(`${j.id}: couldn't be checked (${j.history.join("; ")})`);
}

const speedBlocked: string[] = [];
// speed
type M = { k: string; label: string; abs: number; rel: number; strict?: boolean; unit: string };
const METRICS: M[] = [
  { k: "load", label: "load", abs: 150, rel: 0.1, unit: "ms" }, { k: "blocking", label: "blocking", abs: 50, rel: 0.15, unit: "ms" },
  { k: "longest", label: "longest task", abs: 50, rel: 0.15, unit: "ms" }, { k: "shift", label: "layout shift", abs: 0.0005, rel: 0, strict: true, unit: "" },
  { k: "idleLayouts", label: "idle layouts", abs: 0, rel: 0, strict: true, unit: "" }, { k: "idleTaskMs", label: "idle busy", abs: 30, rel: 0.2, unit: "ms" },
  { k: "idleScriptMs", label: "idle script", abs: 20, rel: 0.2, unit: "ms" }, { k: "slowFrames", label: "slow frames", abs: 2, rel: 0.25, unit: "" },
  { k: "paintAnims", label: "repainting animations", abs: 0, rel: 0, strict: true, unit: "" }, { k: "switchMs", label: "switch", abs: 150, rel: 0.15, unit: "ms" },
];
const speedLines: string[] = [];
const speedVerdict = new Map<string, { slower: string[]; faster: string[]; bars: string[] }>();
if (perfRuns.length) {
  const get = (tree: Tree, n: number) => perfRuns.filter((p) => p.pair === `perf ${tree} ${n}`).flatMap((p) => (p.result || []) as any[]);
  const runs = { b1: get("before", 1), b2: get("before", 2), a1: get("after", 1), a2: get("after", 2) };
  const keys = new Set([...runs.a1, ...runs.a2, ...runs.b1, ...runs.b2].map((r) => `${r.place}|${r.device}|${r.form}`));
  const pick = (rows: any[], k: string) => rows.find((r) => `${r.place}|${r.device}|${r.form}` === k);
  for (const k of keys) {
    const [place, device, form] = k.split("|");
    const r = { b1: pick(runs.b1, k), b2: pick(runs.b2, k), a1: pick(runs.a1, k), a2: pick(runs.a2, k) };
    const v = speedVerdict.get(`${place}|${form}`) || { slower: [], faster: [], bars: [] };
    if (!r.b1 || !r.b2 || !r.a1 || !r.a2 || r.b1.error || r.b2.error || r.a1.error || r.a2.error) { blocked.push(`speed of ${place} on ${device}: couldn't be measured in all four runs`); speedLines.push(`${place.padEnd(14)} ${device.padEnd(24)} not measured in every run`); continue; }
    const cells: string[] = [];
    for (const m of METRICS) {
      const val = (x: any) => (typeof x[m.k] === "number" ? x[m.k] : null);
      const [b1, b2, a1, a2] = [val(r.b1), val(r.b2), val(r.a1), val(r.a2)];
      if (b1 == null || b2 == null || a1 == null || a2 == null) continue;
      const bmax = Math.max(b1, b2), bmin = Math.min(b1, b2), amax = Math.max(a1, a2), amin = Math.min(a1, a2);
      const margin = Math.max(m.abs, m.rel * bmax);
      const f = (x: number) => (m.k === "shift" ? x.toFixed(3) : String(x));
      if (amin > bmax + margin) { const x = `${m.label} ${f(bmin)}–${f(bmax)} → ${f(amin)}–${f(amax)}${m.unit} (${device})`; v.slower.push(x); speedBlocked.push(`${place}: slower: ${x}`); }
      else if (amax < bmin - margin && !m.strict) v.faster.push(`${m.label} (${device})`);
      if (["load", "blocking", "shift", "idleTaskMs", "switchMs"].includes(m.k)) cells.push(`${m.label} ${f(b1)}/${f(b2)}→${f(a1)}/${f(a2)}`);
    }
    // the bars (2e), on the after runs: missed in both after runs; new when both before runs met them
    const phoneish = form.startsWith("phone");
    const BARS: [string, (x: any) => boolean][] = [
      [`first screen over ${form === "desktop" ? "1.5" : "2.5"} s`, (x) => x.load > (form === "desktop" ? 1500 : 2500)],
      ["a task over 300 ms", (x) => phoneish && x.longest > 300], ["idle busy over 150 ms per 4 s", (x) => x.idleTaskMs > 150], ["layout shift over 0.1", (x) => x.shift > 0.1],
    ];
    for (const [bar, miss] of BARS) {
      if (!(miss(r.a1) && miss(r.a2))) continue;
      if (!miss(r.b1) && !miss(r.b2)) { v.bars.push(`${bar} (${device}) NEW`); speedBlocked.push(`${place}: misses a speed bar it met before: ${bar} (${device})`); }
      else { v.bars.push(`${bar} (${device}, also on live)`); also(place, `speed bar missed: ${bar} (${device})`); }
    }
    speedVerdict.set(`${place}|${form}`, v);
    speedLines.push(`${place.padEnd(14)} ${device.padEnd(24)} ${cells.join("  ")}`);
  }
}
// (a busy machine makes the numbers wrong, 2f.5: then nothing can be said about speed, and that blocks)
if (busyNote) { if (perfRuns.length) blocked.push(`speed: ${busyNote}; nothing can be said about faster or slower: run again when nothing else runs`); }
else blocked.push(...speedBlocked);
for (const l of lines) {
  if (l.what.startsWith("Blink") && l.place !== "Nova Phone") {
    const v = speedVerdict.get(`${l.place}|${l.what.split(" · ")[1]}`);
    l.speed = !v ? "-" : busyNote ? "not comparable (busy machine)" : v.slower.length ? `SLOWER: ${v.slower.join("; ")}` : v.faster.length ? `same or faster (${v.faster.length} faster)` : "same";
    if (v && v.bars.some((b) => b.endsWith("NEW"))) l.speed += ` · NEW bar missed: ${v.bars.filter((b) => b.endsWith("NEW")).join("; ")}`;
  } else if (l.place === "Nova Phone" && l.what.startsWith("Blink")) {
    const vs = [...speedVerdict].filter(([k]) => k.startsWith("Phone ")).map(([, v]) => v);
    const slower = vs.flatMap((v) => v.slower), faster = vs.flatMap((v) => v.faster), bars = vs.flatMap((v) => v.bars.filter((b) => b.endsWith("NEW")));
    l.speed = !vs.length ? "-" : slower.length ? `SLOWER: ${slower.join("; ")}` : faster.length ? `same or faster (${faster.length} faster)` : "same";
    if (bars.length) l.speed += ` · NEW bar missed: ${bars.join("; ")}`;
  } else l.speed = "(speed: Blink only)";
}
// ---- the table
const order = (l: Line) => [DESK_PLACES.indexOf(l.place) < 0 ? 99 : DESK_PLACES.indexOf(l.place), l.what];
lines.sort((x, y) => { const [a1, a2] = order(x), [b1, b2] = order(y); return (a1 as number) - (b1 as number) || String(a2).localeCompare(String(b2)); });
const T: string[] = [];
const pad = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
T.push(`${pad("place", 12)} ${pad("engine · form", 22)} ${pad("problems before → after", 26)} ${pad("errors", 30)} speed before → after`);
T.push("-".repeat(130));
for (const l of lines) {
  const prob = `${l.pb} → ${l.pa}${l.pnew.length ? `  (${l.pnew.length} NEW)` : ""}`;
  const err = l.enew.length || l.eold.length ? `${l.enew.length} new, ${l.eold.length} also on live` : "none";
  T.push(`${pad(l.place, 12)} ${pad(l.what, 22)} ${pad(prob, 26)} ${pad(err, 30)} ${l.speed}${l.failed.length ? `  STOPPED: ${l.failed[0]}` : ""}`);
  for (const x of l.pnew) blocked.push(`${l.place} · ${l.what}: new problem: ${x}`);
  for (const x of l.enew) blocked.push(`${l.place} · ${l.what}: new error: ${x}`);
  for (const x of l.failed) blocked.push(`${l.place} · ${l.what}: stopped even alone: ${x}`);
}
const cut = (xs: string[], n: number) => (xs.length > n ? [...xs.slice(0, n), `… and ${xs.length - n} more`] : xs);
log("\n" + T.join("\n"));
if (speedLines.length) log("\nspeed (Blink, phones at 4× slower, tablets and laptop 2×; each: before run 1/run 2 → after run 1/run 2):\n" + speedLines.sort().join("\n"));
const news = [...new Set(blocked)];
if (news.length) log("\nwhat's new (blocks the deploy):\n  " + cut(news, 60).join("\n  "));
if (alsoLive.size) log("\nalso on live (reported, not blocking):\n  " + cut([...alsoLive.values()].sort(), 40).join("\n  "));
if (proofLines.length) log("\nnoise proofs (with the app's code left out):\n" + proofLines.join("\n") + `\n  dropped where proven: ${Object.entries(proven).map(([e, p]) => `${ENGINE[e]}: ${p || "nothing"}`).join(", ")}`);
if (aloneNotes.length) log("\ndone again alone (2f.5):\n  " + aloneNotes.join("\n  "));
if (busyNote) log("\n" + busyNote);
const total = Date.now() - t0;
{
  const fk = (k: string) => FORMS.filter((f) => f.form === k).length;
  const ran = [
    ...touched.forms.map((f) => `Blink ${f.kind} (${fk(f.kind)} forms) × ${f.places.length === DESK_PLACES.length ? "every place" : f.places.join(", ")}`),
    ...(touched.deskApp ? [`WebKit ${DESK_PROFILES.webkit.length} and Gecko ${DESK_PROFILES.firefox.length} computer and tablet-on-its-side profiles × ${touched.desk.join(", ")} (one container per engine, ${IMAGE})`] : []),
    ...(touched.phone ? [`Nova Phone on WebKit, Gecko and Blink, all ${Object.values(PHONES).reduce((a, x) => a + x.length, 0)} phone and upright-tablet profiles`] : []),
  ];
  log(`\nwhat ran (each app only on its own screens, 2c.6), each on before and after: ${ran.join("; ")}; ${perfSegs.length ? `speed: perf.ts × 4 (${perfSegs.map((x) => `${x.places.join(", ")} on ${x.devices.join("/")}`).join("; ")})` : "speed: nothing touched"}. Not run: ${[!touched.deskApp && "Nova Desk (not touched)", !touched.phone && "Nova Phone (not touched)"].filter(Boolean).join(", ") || "nothing"}.`);
}
log(`how long: ${secs(total)} (${phases.join("; ")})`);
const sha = (f: string) => execFileSync("sha256sum", [f], { encoding: "utf8" }).split(" ")[0];
if (!news.length) {
  const tsv = readFileSync(join(run, "files.tsv"), "utf8").trim().split("\n").map((l) => l.split("\t"));
  writeFileSync(join(run, "passed.json"), JSON.stringify({ at: new Date().toISOString(), files: tsv.map(([f, l, n, o]) => ({ file: f, live: l, sha256: n, before: o })), checked: files }, null, 1));
  for (const [f, , n] of tsv) if (sha(join(NA, "web", f)) !== n) { log(`\nDEPLOY BLOCKED: web/${f} changed while it was being checked`); process.exitCode = 1; }
  if (!process.exitCode) {
    try { unlinkSync(join(NA, ".checks/deploy/last-pass")); } catch {}
    try { symlinkSync(run, join(NA, ".checks/deploy/last-pass")); } catch {}
    log(`\nDEPLOY OK: ${files.join(" ")} (passed: ${join(run, "passed.json")}; deploy with scripts/deploy-files.sh ${files.join(" ")})`);
  }
} else {
  log(`\nDEPLOY BLOCKED: ${news.length} reason(s), above`);
  process.exitCode = 1;
}
} finally {
  cleanup();
  await release();
}
