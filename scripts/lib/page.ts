// Opening a place and watching it, the same on every engine (ns CLAUDE.md 2d, 2f).
//
// Ready, not "load": in WebKit the Agent page's load event often never fires (its live streams, /quests/events
// and /calendar-api/events, keep it "loading"), so waiting for load timed out, on live too. A place is ready when:
//   - the page has its DOM (domcontentloaded), and load has fired or 15 s have passed;
//   - the document that shows the place (the panel's own frame inside Nova Agent, else the page) has finished
//     parsing and drawn something, twice in a row half a second apart at the same address (so a place that sends
//     itself on to Nova Agent, or a phone sent to Nova Phone, has got there);
//   - its fonts are in (every font face it asked for loaded, at most 10 s; one still loading or failed is a problem).
// The caller then waits its usual settle time (the same as before, never shorter).
//
// Frames: Nova Agent gives each panel its own iframe, and in Firefox page.frames() often keeps reporting a panel
// as about:blank or "detached" although it shows fine, so the panel's frame is always taken from the element
// (#viewer-frame) afresh, before every step.
//
// Errors: console errors, page errors, blocked styles and scripts (CSP, from securitypolicyviolation) and every
// answer of 500 or more. Only noise the check itself causes is dropped, and only noise proven to be the tool's
// (scripts/noise-proof.ts proves each one, with the app's code left out, at the start of every deploy check):
//   - WebKit reports Playwright's own screenshot <style> as a CSP violation: dropped only while a screenshot is
//     being taken, and only for style-src;
//   - WebKit warns about the viewport key interactive-widget (an Android Chrome key WebKit ignores): dropped only
//     when that document's own viewport meta has the key, and counted in the notes.
import type { Frame, Page, ConsoleMessage } from "playwright";
import { base } from "./looks";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pathOf = (u: string) => { try { return new URL(u).pathname; } catch { return ""; } };

// The panel's frame: from the #viewer-frame element, looked up now
export async function viewerFrame(page: Page): Promise<Frame | null> {
  const el = await page.$("#viewer-frame").catch(() => null);
  if (!el) return null;
  const fr = await el.contentFrame().catch(() => null);
  await el.dispose().catch(() => {});
  return fr;
}
// The document showing this place (path: the place's address, e.g. /calendar/; "/agent/" or none: the page).
// Inside Nova Agent (the page at /agent/…) that's the panel's frame; anywhere else (the place on its own, or Nova
// Phone, where phones go) it's the page itself.
export async function placeFrame(page: Page, path?: string): Promise<Frame | null> {
  if (!path || path === "/agent/" || !pathOf(page.url()).startsWith("/agent/")) return page.mainFrame();
  const fr = await viewerFrame(page);
  return fr && pathOf(fr.url()).startsWith(path) ? fr : null;
}
const drawn = () => document.readyState !== "loading" && !!document.body && document.body.children.length > 0;
// (each font face the page asked for: none still loading. Not document.fonts.ready: by the spec it waits for the
// document to finish loading too, which in WebKit Nova's live streams never let it do; Playwright's screenshots wait
// for it as well, so they're told not to, PW_TEST_SCREENSHOT_NO_FONTS_READY, this being the fonts check instead)
const fontsIn = () => new Promise<string>((res) => {
  const end = Date.now() + 10000;
  const look = () => {
    const faces = [...(document.fonts as any)] as FontFace[];
    const loading = faces.filter((f) => f.status === "loading").map((f) => f.family);
    if (loading.length && Date.now() < end) return void setTimeout(look, 200);
    // (font-display: optional faces are allowed to give up: the page then keeps its fallback font, by design)
    const failed = faces.filter((f) => f.status === "error" && (f as any).display !== "optional").map((f) => f.family);
    res(loading.length ? `still loading after 10 s: ${[...new Set(loading)].join(", ")}` : failed.length ? `failed to load: ${[...new Set(failed)].join(", ")}` : "");
  };
  look();
});
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = "1";

// Wait until the place is ready (see the top). Returns the problems found on the way (never opened, fonts).
export async function waitReady(page: Page, path?: string, notes: string[] = []): Promise<string[]> {
  const problems: string[] = [];
  await page.waitForLoadState("domcontentloaded", { timeout: 30000 }).catch(() => {});
  if (!(await page.waitForLoadState("load", { timeout: 15000 }).then(() => true, () => false))) notes.push("load hadn't fired after 15 s (live streams keep it loading): went by the ready signal");
  // (ready twice in a row, half a second apart, at the same addresses: a place that sends itself on to Nova
  // Agent has gone there by then)
  const until = Date.now() + 30000;
  let fr: Frame | null = null, last = "", steady = 0;
  while (Date.now() < until) {
    fr = await placeFrame(page, path);
    const ok = !!fr && (await page.mainFrame().evaluate(drawn).catch(() => false)) && (await fr.evaluate(drawn).catch(() => false));
    const at = page.url() + " " + (fr ? fr.url() : "");
    steady = ok && at === last ? steady + 1 : ok ? 1 : 0;
    last = at;
    if (steady >= 2) break;
    await sleep(500);
  }
  if (steady < 2) {
    fr = await placeFrame(page, path);
    const panel = await viewerFrame(page);
    problems.push(fr ? `[ready] ${path || "the page"} didn't finish drawing in 30 s` : `[ready] ${path} never opened (the page is at ${pathOf(page.url())}, its panel at ${(panel && pathOf(panel.url())) || "none"})`);
  }
  for (const f of new Set([page.mainFrame(), ...(fr ? [fr] : [])])) {
    const bad = await f.evaluate(fontsIn).catch(() => "");
    if (bad) problems.push(`[fonts] ${bad}${f === page.mainFrame() ? "" : " (in panel)"}`);
  }
  return problems;
}
export async function gotoReady(page: Page, url: string, path?: string, notes: string[] = []) {
  await page.goto(url.startsWith("http") ? url : base + url, { waitUntil: "domcontentloaded", timeout: 45000 });
  return waitReady(page, path, notes);
}

// Console errors, page errors, CSP blocks and HTTP >= 500, with only proven tool noise dropped.
// proven: which noises scripts/noise-proof.ts has shown to be the tool's (NOISE_PROVEN, comma list;
// default: none, so nothing is dropped unless proven).
// (window.__name: tsx names inner functions with it; the functions this hands the page need it there too)
export const INIT_WATCH = "window.__name = window.__name || ((f) => f); addEventListener('securitypolicyviolation', (e) => console.error('BLOCKED ' + e.violatedDirective + ' ' + (e.sourceFile || '') + ':' + e.lineNumber + ' ' + (e.sample || '').slice(0, 60)), true); addEventListener('unhandledrejection', (e) => console.error('UNHANDLED ' + (e.reason && e.reason.message || e.reason)));";
export type Watch = { errors: string[]; notes: string[]; shooting: boolean; stop: () => void };
export function watchErrors(page: Page, opts: { ignore?: (m: ConsoleMessage) => boolean; known5xx?: (url: string, status: number) => boolean } = {}): Watch {
  const proven = new Set((process.env.NOISE_PROVEN || "").split(",").filter(Boolean));
  const w: Watch = { errors: [], notes: [], shooting: false, stop: () => {} };
  const bad = new Set<string>();
  const counts = new Map<string, number>();
  const note = (n: string) => counts.set(n, (counts.get(n) || 0) + 1);
  const onResponse = (r: any) => {
    const st = r.status();
    if (st < 500) return;
    if (opts.known5xx && opts.known5xx(r.url(), st)) return;
    bad.add(r.url());
    w.errors.push(`HTTP ${st} ${r.url().split("?")[0].slice(0, 140)}`);
  };
  const onConsole = async (m: ConsoleMessage) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (opts.ignore && opts.ignore(m)) return;
    // (the same failed answer is already reported by its address, above)
    if (/status of 5\d\d/.test(t) && bad.has(m.location()?.url || "")) return;
    if (w.shooting && proven.has("screenshot-style") && (/^BLOCKED style-src/.test(t) || /Refused to apply .*style/i.test(t))) { note("Playwright's screenshot <style> reported by the page's CSP (WebKit; proven tool noise)"); return; }
    if (proven.has("interactive-widget") && /^Viewport argument key "interactive-widget" not recognized and ignored\.?$/.test(t.trim())) {
      const own = await ownWidgetMeta(page, m.location()?.url || "");
      if (own) { note("WebKit ignores the viewport key interactive-widget in the page's own meta (Android-only key; proven harmless)"); return; }
    }
    w.errors.push(t.replace(/\s+/g, " ").slice(0, 200));
  };
  const onPageError = (e: Error) => w.errors.push(`page error: ${String(e.message || e).slice(0, 160)}`);
  page.on("response", onResponse);
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  w.stop = () => {
    page.off("response", onResponse); page.off("console", onConsole); page.off("pageerror", onPageError);
    for (const [n, c] of counts) w.notes.push(`${n} ×${c}`);
  };
  return w;
}
// Has the document that logged it (or, unknown, any document on the page) interactive-widget in its own viewport meta?
// (by its app's folder, not the whole address: Nova Agent rewrites its own address, /agent/?open=… → /agent/apps/…)
async function ownWidgetMeta(page: Page, url: string) {
  const app = (u: string) => { try { const x = new URL(u); return x.origin + "/" + x.pathname.split("/")[1]; } catch { return u; } };
  for (const f of page.frames()) {
    if (url && app(f.url()) !== app(url)) continue;
    if (await f.evaluate(() => /interactive-widget/.test(document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "")).catch(() => false)) return true;
  }
  return false;
}
// A screenshot, with the screenshot's own noise marked; never hangs (WebKit can wait for fonts forever)
export async function shot(page: Page, w: Watch | null, path: string) {
  if (w) w.shooting = true;
  const ok = await page.screenshot({ path, timeout: 20000 }).then(() => true, () => false);
  await sleep(400);
  if (w) w.shooting = false;
  return ok;
}
