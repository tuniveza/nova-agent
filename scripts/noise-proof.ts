// Proves which console messages are the check's own noise on one engine, with the app's code left out
// (ns CLAUDE.md 2f.4: never mark something as noise without first proving it). Each proof is a bare page made
// here, with none of Nova's files:
//   screenshot-style   a page whose CSP allows styles only from itself: nothing is reported while it just sits
//                      there, and a report of a blocked style appears only while Playwright takes a screenshot
//                      (Playwright adds a <style> of its own to take it). Proven: that report, only while a
//                      screenshot is being taken, is the tool's.
//   interactive-widget a page with only a viewport meta: with the key interactive-widget the engine warns about it,
//                      without the key it doesn't, and the rest of the meta still works (the page is as wide as the
//                      device). Proven: the warning comes from the page's own meta and is harmless (the engine
//                      ignores an Android-only key, nothing else changes).
//   npx tsx scripts/noise-proof.ts <webkit|firefox|chromium>
// Prints one line: PROVEN <comma list> (and the evidence). scripts/deploy-check.sh runs it on every engine at the
// start of each run and passes what's proven to that engine's checks (NOISE_PROVEN); nothing else is ever dropped.
import { chromium, webkit, firefox } from "playwright";
import { proveNoise } from "./lib/noise";

const engine = (process.argv[2] || "chromium") as "webkit" | "chromium" | "firefox";
const browser = await ({ webkit, chromium, firefox }[engine]).launch();
try {
  const { proven, evidence } = await proveNoise(browser, engine);
  for (const e of evidence) console.log(`  ${e}`);
  console.log(`PROVEN ${proven.join(",")}`);
} finally { await browser.close(); }
