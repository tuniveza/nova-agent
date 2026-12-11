// WebKit and Gecko on Nova Desk's places (scripts/desk-check.ts; scripts/deploy-check.ts runs it in one long-lived
// browser per engine): the profiles, and the check of one profile, every place in turn in its own window.
import { join } from "node:path";
import { devices, type Browser, type BrowserContext } from "playwright";
import { measureStrict } from "../../src/fixer/strict";
import { session, cookieOf, signedInAgain, type Looks } from "./looks";
import { routeLocal } from "./serve";
import { gotoReady, placeFrame, watchErrors, shot, INIT_WATCH } from "./page";
import { PLACES as FORM_PLACES, slug, type Opts } from "./forms-check";

export type Profile = { name: string; form: string; opts: Record<string, unknown> };
export function profile(engine: string, name: string): Profile {
  const m = name.match(/^Computer (\d+)x(\d+)$/);
  if (m) return { name, form: "desktop", opts: { viewport: { width: +m[1], height: +m[2] } } };
  const { defaultBrowserType, ...d } = devices[name] as any;
  if (engine === "firefox") delete d.isMobile; // (Firefox has no isMobile; touch and size stay)
  return { name, form: /landscape/.test(name) ? "tablet-side" : "desktop", opts: d };
}
export const PLACES: Record<string, [string, string?]> = Object.fromEntries(FORM_PLACES.map(([n, u, t]) => [n, [u, t]]));
export type DeskRow = { place: string; profile: string; engine: string; kind: string; problems: string[]; errors: string[]; notes: string[]; infra: string[] };

async function one(ctx: BrowserContext, engine: string, p: Profile, place: string, out: string): Promise<DeskRow> {
  const [url, tap] = PLACES[place];
  const path = url.split("?")[0];
  const page = await ctx.newPage();
  const w = watchErrors(page);
  const notes: string[] = [], problems: string[] = [], infra: string[] = [];
  try {
    problems.push(...(await gotoReady(page, url, path, notes)));
    await page.waitForTimeout(5000);
    if (tap) { await page.locator(tap).first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(2500); }
    for (const inPanel of path === "/agent/" ? [false] : [false, true]) {
      // (the panel's frame afresh from its element, before every step)
      const fr = inPanel ? await placeFrame(page, path) : page.mainFrame();
      if (!fr || (inPanel && fr === page.mainFrame())) continue;
      const where = inPanel ? " (in panel)" : "";
      await fr.evaluate(() => (window as any).NovaOneScreen?.now()).catch(() => {});
      await page.waitForTimeout(300);
      const got = await fr.evaluate(() => document.documentElement.dataset.form || "none").catch(() => "?");
      if (got !== p.form) problems.push(`[form] got ${got}, should be ${p.form}${where}`);
      for (const x of (await fr.evaluate(measureStrict).catch(() => [])) as any[]) problems.push(`[${x.rule}] ${String(x.what).slice(0, 60)} — ${String(x.why).slice(0, 90)}${where}`);
    }
    if (!(await shot(page, w, join(out, `${engine}-${slug(p.name)}-${slug(place)}.png`)))) notes.push("screenshot timed out");
  } catch (e) { infra.push(String(e).split("\n")[0].slice(0, 160)); }
  w.stop();
  await page.close().catch(() => {});
  return { place, profile: p.name, engine, kind: p.form, problems, errors: [...new Set(w.errors)], notes: [...notes, ...w.notes], infra };
}

export async function deskRows(browser: Browser, engine: string, name: string, places: string[], o: Opts): Promise<DeskRow[]> {
  const p = profile(engine, name);
  let s: Looks = await session();
  const ctx = await browser.newContext({ ...p.opts, serviceWorkers: "block" } as any);
  o.track?.(ctx);
  const rows: DeskRow[] = [];
  try {
    await ctx.addCookies([cookieOf(s)]);
    await ctx.addInitScript({ content: INIT_WATCH });
    if (o.root !== null) await routeLocal(ctx, o.root);
    for (const place of places.filter((x) => PLACES[x])) {
      let r!: DeskRow;
      for (let n = 0; n < 3; n++) {
        const used = s;
        r = await one(ctx, engine, p, place, o.out);
        const again = await signedInAgain(ctx, used);
        if (!again) break;
        s = again;
        o.log?.(`${engine} · ${p.name} · ${place}: signed in again (the session was taken), doing it again`);
      }
      rows.push(r);
    }
  } finally { await ctx.close().catch(() => {}); }
  return rows;
}
