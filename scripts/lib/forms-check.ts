// Blink on every form (scripts/forms.ts; scripts/deploy-check.ts runs it in one long-lived browser): the forms, the
// places and the check of one form, every place in turn in one window (its own context), as forms.ts always has.
import { join } from "node:path";
import { devices, type Browser, type BrowserContext } from "playwright";
import { measureStrict } from "../../src/fixer/strict";
import { session, cookieOf, signedInAgain, type Looks } from "./looks";
import { routeLocal } from "./serve";
import { gotoReady, placeFrame, watchErrors, shot, INIT_WATCH } from "./page";

export type Form = { name: string; form: string; opts: Record<string, unknown> };
const dev = (name: string, form: string, side = false): Form => {
  const { defaultBrowserType, ...d } = devices[side ? `${name} landscape` : name] as any;
  return { name: name + (side ? " side" : ""), form, opts: d };
};
const win = (w: number, h: number): Form => ({ name: `Computer ${w}x${h}`, form: "desktop", opts: { viewport: { width: w, height: h } } });
export const FORMS: Form[] = [
  win(1920, 1080), win(1440, 900), win(1366, 768), win(1280, 720), win(1024, 768), win(800, 700), win(700, 900), win(480, 800),
  win(1366, 400), win(977, 308), win(900, 320),
  dev("iPhone SE (3rd gen)", "phone-up"), dev("iPhone 15", "phone-up"), dev("iPhone 17 Pro Max", "phone-up"), dev("Galaxy S24", "phone-up"), dev("Pixel 8a", "phone-up"),
  dev("iPhone SE (3rd gen)", "phone-side", true), dev("iPhone 15", "phone-side", true), dev("iPhone 17 Pro Max", "phone-side", true), dev("Pixel 8a", "phone-side", true),
  dev("iPad Mini", "tablet-up"), dev("Galaxy Tab S9", "tablet-up"), dev("iPad Pro 11", "tablet-up"),
  dev("iPad Mini", "tablet-side", true), dev("Galaxy Tab S9", "tablet-side", true), dev("iPad Pro 11", "tablet-side", true),
];
export type Place = [string, string, string?];
export const PLACES: Place[] = [
  ["Agent", "/agent/"], ["Manual", "/agent/", '[data-act="manual"], #tabbar [data-tab="manual"]'],
  ["Portal", "/portal/?view=inbox"], ["Today", "/portal/?view=today"], ["Calendar", "/calendar/"], ["Notes", "/notes/"], ["Board", "/board/"], ["Index", "/app/memory/"],
  ["Quests", "/quests/"], ["Fixer", "/fixer/"], ["Computer", "/computer/"], ["Observatory", "/observatory/"], ["Console", "/console/"],
  ["Lossless", "/lossless/"], ["Invoicer", "/invoicer/"], ["Contracts", "/contracts/"],
];
export const slug = (x: string) => x.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
export type Row = { place: string; form: string; kind: string; problems: string[]; errors: string[]; notes: string[]; infra: string[] };
export type Opts = { root?: string | null; out: string; track?: (ctx: BrowserContext) => void; log?: (x: string) => void };

// (squashed: a content panel too small to show what's in it)
export const squashed = () => {
  const SEL = "#main > .view:not([hidden]), .nova-pane:not([hidden]), .cpanel, [data-pane]";
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(SEL)) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.display === "none" || cs.visibility === "hidden" || el.closest("[hidden], [aria-hidden='true']")) continue;
    if (el.parentElement && el.parentElement.closest(SEL)) continue;
    if (r.height < 90 || r.width < 150) out.push(`${el.id ? "#" + el.id : el.tagName.toLowerCase() + "." + (el.classList[0] || "")}${el.dataset.pane ? `[${el.dataset.pane}]` : ""} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return out;
};

// (off the theme: anything coloured far from every colour of the page's own theme, the biggest first; and the
// theme's highlight, so a panel in another theme from the page it's opened in shows)
export const offTheme = () => {
  const root = getComputedStyle(document.documentElement);
  const parse = (c: string) => { const m = c.match(/rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+))?/); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
  const hsl = ([r, g, b]: number[]) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, s, l];
  };
  const probe = document.createElement("i");
  document.body.append(probe);
  const toRgb = (v: string) => { probe.style.color = v; return parse(getComputedStyle(probe).color); };
  const theme = ["--hi", "--accent", "--accent-2", "--lilac", "--gold", "--soft", "--rose"].map((k) => root.getPropertyValue(k).trim()).filter(Boolean).map(toRgb).filter(Boolean).map((c) => hsl(c as number[])).filter(([, s, l]) => s > 0.25 && l > 0.12 && l < 0.92).map(([h]) => h);
  // (the status colours mean the same in every theme: done / heads-up / off; they're allowed too)
  for (const k of ["--ok", "--warn", "--bad"]) { const c = toRgb(root.getPropertyValue(k).trim() || "transparent"); if (c && c[3]) theme.push(hsl(c as number[])[0]); }
  const hiRgb = toRgb(root.getPropertyValue("--hi").trim() || "#000");
  probe.remove();
  const near = (h: number) => Math.min(...theme.map((t) => Math.min(Math.abs(t - h), 360 - Math.abs(t - h))));
  const hits = new Map<string, number>();
  if (theme.length) for (const el of document.querySelectorAll<HTMLElement>("body *")) {
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 300 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || el.closest("[hidden], svg, canvas, img, video, [aria-hidden='true']")) continue;
    // (colours shown on purpose: theme swatches, a card's colour you chose, code and terminal colours)
    if (el.closest(".swatch, .look-swatch, [data-look-theme], .theme-swatch, .board .card, .card[class*='c-'], .term, .code, pre, code, [data-own-colour]")) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || +cs.opacity < 0.3) continue;
    const cols: [string, string][] = [["fill", cs.backgroundColor], ["edge", parseFloat(cs.borderTopWidth) > 0 ? cs.borderTopColor : ""]];
    for (const m of cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)) cols.push(["fill", m[0]]);
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) cols.push(["text", cs.color]);
    for (const [what, c] of cols) {
      const p = c && parse(c);
      if (!p || p[3] < 0.35) continue;
      const [h, s, l] = hsl(p);
      if (s < 0.35 || l < 0.15 || l > 0.9 || near(h) <= 40) continue;
      const k = `${el.id ? "#" + el.id : el.tagName.toLowerCase() + (el.classList[0] ? "." + el.classList[0] : "")} ${what} hsl(${Math.round(h)},${Math.round(s * 100)}%,${Math.round(l * 100)}%)`;
      hits.set(k, (hits.get(k) || 0) + r.width * r.height);
    }
  }
  return { hi: hiRgb ? Math.round(hsl(hiRgb as number[])[0]) : -1, themeHues: theme.map(Math.round), off: [...hits].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k) };
};

async function one(ctx: BrowserContext, f: Form, [place, url, tap]: Place, out: string): Promise<Row> {
  const page = await ctx.newPage();
  const w = watchErrors(page);
  const notes: string[] = [];
  const found: string[] = [];
  const infra: string[] = [];
  try {
    const path = url.split("?")[0];
    found.push(...(await gotoReady(page, url, path, notes)));
    await page.waitForTimeout(5000);
    if (tap) { await page.locator(tap).first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(2500); }
    // (the panel's frame afresh from its element, before every step)
    const panel = path === "/agent/" ? null : await placeFrame(page, path);
    const frames = [page.mainFrame(), ...(panel && panel !== page.mainFrame() ? [panel] : [])];
    let pageHue = -1;
    for (const fr0 of frames) {
      const inPanel = fr0 !== page.mainFrame();
      const fr = inPanel ? (await placeFrame(page, path)) || fr0 : fr0;
      const where = inPanel ? " (in panel)" : "";
      await fr.evaluate(() => (window as any).NovaOneScreen?.now()).catch(() => {});
      await page.waitForTimeout(300);
      const got = await fr.evaluate(() => document.documentElement.dataset.form || "none").catch(() => "?");
      if (got !== f.form) found.push(`[form] got ${got}, should be ${f.form}${where}`);
      const st = ((await fr.evaluate(measureStrict).catch(() => [])) as any[]).filter((x) => x.rule === "offscreen" || x.rule === "onescreen");
      for (const x of st) found.push(`[${x.rule}] ${String(x.what).slice(0, 50)} — ${String(x.why).slice(0, 90)}${where}`);
      for (const x of (await fr.evaluate(squashed).catch(() => [])) as string[]) found.push(`[squashed] ${x}${where}`);
      const col = (await fr.evaluate(offTheme).catch(() => null)) as { hi: number; themeHues: number[]; off: string[] } | null;
      if (col) {
        if (!inPanel) pageHue = col.hi;
        else if (pageHue >= 0 && col.hi >= 0 && Math.min(Math.abs(pageHue - col.hi), 360 - Math.abs(pageHue - col.hi)) > 30) found.push(`[colour] the panel's theme (hue ${col.hi}) isn't the page's (hue ${pageHue})`);
        for (const x of col.off) found.push(`[colour] off the theme (hues ${col.themeHues.join("/")}): ${x}${where}`);
      }
    }
    if (!(await shot(page, w, join(out, `${slug(place)}--${slug(f.name)}.png`)))) notes.push("screenshot timed out");
  } catch (e) { infra.push(String(e).split("\n")[0].slice(0, 160)); }
  w.stop();
  await page.close().catch(() => {});
  return { place, form: f.name, kind: f.form, problems: found, errors: [...new Set(w.errors)], notes: [...notes, ...w.notes], infra };
}
// One form: its own window (context), every place in turn; a place looked at while the session was taken is done again
export async function formRows(browser: Browser, f: Form, places: Place[], o: Opts): Promise<Row[]> {
  let s: Looks = await session();
  const ctx = await browser.newContext({ ...f.opts, serviceWorkers: "block" } as any);
  o.track?.(ctx);
  const rows: Row[] = [];
  try {
    await ctx.addCookies([cookieOf(s)]);
    await ctx.addInitScript({ content: INIT_WATCH });
    if (o.root !== null) await routeLocal(ctx, o.root);
    for (const p of places) {
      let r!: Row;
      for (let n = 0; n < 3; n++) {
        const used = s;
        r = await one(ctx, f, p, o.out);
        const again = await signedInAgain(ctx, used);
        if (!again) break;
        s = again;
        o.log?.(`${p[0]} · ${f.name}: signed in again (the session was taken), doing it again`);
      }
      rows.push(r);
    }
  } finally { await ctx.close().catch(() => {}); }
  return rows;
}
