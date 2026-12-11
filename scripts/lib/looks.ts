// The one looks session every check shares (ns CLAUDE.md 2f.3). Only one looks session can exist at a time
// (Nova Bot's looks-account.js: starting one deletes the last), so every check, probe and helper uses this module:
//   - the session lives in one file (LOOKS_FILE, default na/.checks/looks.json), shared by everything running,
//     on this computer and in the Playwright containers (the file is under na/, which they mount);
//   - session() hands out the current one. When it's gone (the Fixer's hourly check took it, or its 45 minutes
//     are nearly up) one process starts a new one under a lock and the rest pick that up instead of starting
//     their own;
//   - hold() marks this process as using it. The session is ended only when the last holder lets go, so the
//     outermost runner (deploy-check, phone-engines.sh, or a script run on its own) ends it, once, at the end.
//     Children of a holder (LOOKS_HELD=1, which hold() sets for them) never end it.
//   - signedInAgain(): call after each screen; true when the session changed while that screen was being looked
//     at, so the screen must be done again with the new one (its cookie is already added to the context).
//
//   npx tsx scripts/lib/looks.ts hold      (for shell scripts: holds until stopped, then lets go; prints "held")
//   npx tsx scripts/lib/looks.ts get       (prints the session as JSON, starting one if needed)
import { existsSync, readFileSync, writeFileSync, renameSync, openSync, closeSync, unlinkSync, statSync, mkdirSync, readdirSync, utimesSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hostname } from "node:os";
import type { BrowserContext } from "playwright";

export const base = "https://nova.novacane.co.uk";
export const NA = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const LOOKS_FILE = resolve(process.env.LOOKS_FILE || join(NA, ".checks/looks.json"));
const LOCK = LOOKS_FILE + ".lock";
const HOLDERS = LOOKS_FILE + ".holders";
const RENEW_AFTER = 38 * 60_000; // (a session lasts 45 minutes: a new one well before that, between screens)
const ALIVE = 40_000; // (a holder touches its file every 10 s)

export type Looks = { token: string; cookie: string; at?: number };
const key = () => (readFileSync(join(NA, ".env"), "utf8").match(/^AGENT_NOVA_KEY=(.*)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, "");
const call = (action: "start" | "end") =>
  fetch(`${base}/nova-agent/looks-session`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key()}` }, body: JSON.stringify({ action }) });
const read = (): Looks | null => { try { const s = JSON.parse(readFileSync(LOOKS_FILE, "utf8")); return s && s.token ? { cookie: "nova_session", ...s } : null; } catch { return null; } };
export const cookieOf = (s: Looks) => ({ name: s.cookie || "nova_session", value: s.token, url: base });
export async function valid(s: Looks) {
  const me = await fetch(`${base}/app/api/me`, { headers: { Cookie: `${s.cookie || "nova_session"}=${s.token}` } }).catch(() => null);
  return !!(me && me.ok);
}
const young = (s: Looks) => !s.at || Date.now() - s.at < RENEW_AFTER;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The session to use now (starting one only when there's none that works). gone: a token known not to work.
export async function session(gone?: string): Promise<Looks> {
  let s = read();
  if (s && s.token !== gone && young(s) && (await valid(s))) return s;
  mkdirSync(dirname(LOOKS_FILE), { recursive: true });
  for (let i = 0; i < 90; i++) {
    try {
      if (existsSync(LOCK) && Date.now() - statSync(LOCK).mtimeMs > 30_000) unlinkSync(LOCK);
      closeSync(openSync(LOCK, "wx"));
    } catch (e: any) {
      if (e && e.code !== "EEXIST" && e.code !== "ENOENT") throw e;
      await sleep(1000);
      continue;
    }
    try {
      // (someone else may have just started one)
      s = read();
      if (s && s.token !== gone && young(s) && (await valid(s))) return s;
      const n = (await (await call("start")).json()) as Looks;
      if (!n.token) throw new Error("no looks session");
      n.at = Date.now();
      writeFileSync(LOOKS_FILE + ".tmp" + process.pid, JSON.stringify(n));
      renameSync(LOOKS_FILE + ".tmp" + process.pid, LOOKS_FILE);
      if (s) console.log("[looks] the looks session was gone (or nearly 45 minutes old): started again");
      return n;
    } finally { try { unlinkSync(LOCK); } catch {} }
  }
  throw new Error("couldn't get a looks session (the lock stayed taken for 90 s)");
}

// After a screen: did the session change while it was looked at? Then the context gets the new cookie and the
// caller does that screen again.
export async function signedInAgain(ctx: BrowserContext, used: Looks): Promise<Looks | null> {
  const now = await session();
  if (now.token === used.token) return null;
  await ctx.addCookies([cookieOf(now)]);
  return now;
}

let held: (() => Promise<void>) | null = null;
// This process uses the session until the returned function is called (or the process ends). Only when no other
// holder is left is the session ended.
export async function hold(): Promise<() => Promise<void>> {
  if (held) return held;
  if (process.env.LOOKS_HELD === "1") return (held = async () => {});
  mkdirSync(HOLDERS, { recursive: true });
  // (holders that died without letting go: their files, long stale, cleared)
  for (const f of readdirSync(HOLDERS)) try { if (Date.now() - statSync(join(HOLDERS, f)).mtimeMs > 10 * 60_000) unlinkSync(join(HOLDERS, f)); } catch {}
  const me = join(HOLDERS, `${hostname()}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`);
  writeFileSync(me, String(process.pid));
  const beat = setInterval(() => { try { const t = new Date(); utimesSync(me, t, t); } catch {} }, 10_000);
  beat.unref();
  process.env.LOOKS_HELD = "1"; // (children: never end it)
  await session();
  let done = false;
  const release = async () => {
    if (done) return;
    done = true;
    clearInterval(beat);
    try { unlinkSync(me); } catch {}
    const others = readdirSync(HOLDERS).filter((f) => { try { return Date.now() - statSync(join(HOLDERS, f)).mtimeMs < ALIVE; } catch { return false; } });
    if (others.length) return;
    await call("end").catch(() => {});
    try { unlinkSync(LOOKS_FILE); } catch {}
  };
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(sig, () => { release().finally(() => process.exit(sig === "SIGINT" ? 130 : 143)); });
  process.once("beforeExit", () => { release(); });
  // (a process that exits at once, process.exit: at least its holder file goes; the session ends with its 45 minutes)
  process.once("exit", () => { try { unlinkSync(me); } catch {} });
  return (held = release);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const what = process.argv[2];
  if (what === "hold") {
    const release = await hold();
    console.log("held");
    const keep = setInterval(() => {}, 1 << 30);
    await new Promise<void>((res) => { for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.removeAllListeners(sig).once(sig, () => res()); });
    clearInterval(keep);
    await release();
    process.exit(0);
  } else if (what === "get") console.log(JSON.stringify(await session()));
  else { console.error("looks.ts hold | get"); process.exit(2); }
}
