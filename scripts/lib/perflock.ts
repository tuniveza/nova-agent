// Only one speed run at a time (ns CLAUDE.md 2f.5: speed is measured alone). The lock is a file,
// na/.checks/perf.lock (PERF_LOCK to use another), holding who has it; the holder touches it every 10 s, so a lock
// whose holder died frees itself after 60 s. Anyone may hold it by hand too: while the file exists and is fresh
// (touched in the last 60 s, or made by hand with "touch" and kept fresh), every speed run waits.
//   await perfLock(log)  → release()        (scripts/deploy-check.ts takes it for its whole speed stage, perf.ts on
//                                             its own run; PERF_LOCK_HELD=1 means a parent already holds it)
import { closeSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { hostname } from "node:os";
import { NA } from "./looks";

export const PERF_LOCK = resolve(process.env.PERF_LOCK || join(NA, ".checks/perf.lock"));
const STALE = 60_000;
export async function perfLock(log: (x: string) => void = console.log): Promise<() => void> {
  if (process.env.PERF_LOCK_HELD === "1") return () => {};
  mkdirSync(dirname(PERF_LOCK), { recursive: true });
  const me = `${hostname()} ${process.pid} ${process.argv.slice(1, 3).join(" ")}`;
  let said = 0;
  for (;;) {
    try {
      const age = Date.now() - statSync(PERF_LOCK).mtimeMs;
      if (age > STALE) unlinkSync(PERF_LOCK);
    } catch {}
    try {
      closeSync(openSync(PERF_LOCK, "wx"));
      writeFileSync(PERF_LOCK, me);
      break;
    } catch (e: any) {
      if (e?.code !== "EEXIST") throw e;
      if (Date.now() - said > 60_000) { said = Date.now(); let who = ""; try { who = readFileSync(PERF_LOCK, "utf8").trim(); } catch {} log(`  waiting: another speed run holds ${PERF_LOCK}${who ? ` (${who})` : ""}`); }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const beat = setInterval(() => { try { const t = new Date(); utimesSync(PERF_LOCK, t, t); } catch {} }, 10_000);
  beat.unref();
  process.env.PERF_LOCK_HELD = "1";
  let done = false;
  const release = () => {
    if (done) return;
    done = true;
    clearInterval(beat);
    delete process.env.PERF_LOCK_HELD;
    try { if (readFileSync(PERF_LOCK, "utf8").trim() === me) unlinkSync(PERF_LOCK); } catch {}
  };
  process.once("exit", release);
  return release;
}
