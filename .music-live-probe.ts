// Nova Phone's music with the real singers: Settings → Background music on, the singers' file fetched and decoded,
// the two new switches (Long notes, Crystal chimes) work, strict and errors. iPhone 15, WEB_ROOT=web.
//   WEB_ROOT=web npx tsx .music-live-probe.ts       ENGINE=webkit in the Playwright container
import { chromium, webkit, devices } from "playwright";
import { deskContext, base } from "./.desk-kit";
import { measureStrict } from "./src/fixer/strict";
const dev = (({ defaultBrowserType, ...d }: any) => d)(devices["iPhone 15"]);
const browser = await (process.env.ENGINE === "webkit" ? webkit : chromium).launch();
const ctx = await deskContext(browser, dev, true);
const page = await ctx.newPage();
const errs: string[] = [], got: string[] = [];
page.on("console", (m) => { if (m.type() === "error" && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 140)); });
page.on("pageerror", (e) => errs.push("PAGE " + String(e).slice(0, 140)));
page.on("response", (r) => { if (/ambient|voices/.test(r.url())) got.push(`${r.status()} ${new URL(r.url()).pathname}`); });
await page.addInitScript(() => { try { localStorage.setItem("nova-music", "off"); localStorage.removeItem("nova-music-long"); localStorage.removeItem("nova-music-crystal"); } catch {} });
await page.goto(base + "/phone/#settings", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector('input[name="music"]', { timeout: 40000 });
await page.waitForTimeout(1500);
await page.locator('input[name="music"]').scrollIntoViewIfNeeded();
await page.locator('label.switch:has(input[name="music"])').click();
let info: any = null;
for (let i = 0; i < 30; i++) { await page.waitForTimeout(500); info = await page.evaluate(() => (window as any).NovaAmbient?._info?.()); if (info?.voices) break; }
const playing = await page.evaluate(() => (window as any).NovaAmbient?.isPlaying?.());
await page.locator('label.switch:has(input[name="musiclong"])').click();
await page.locator('label.switch:has(input[name="musiccrystal"])').click();
await page.waitForTimeout(600);
const opts = await page.evaluate(() => [(window as any).NovaAmbient.longNotes(), (window as any).NovaAmbient.crystals(), localStorage.getItem("nova-music-long"), localStorage.getItem("nova-music-crystal")]);
await page.waitForTimeout(4000);
const notes = await page.evaluate(() => (window as any).NovaAmbient?._info?.());
await page.locator('input[name="musiclong"]').scrollIntoViewIfNeeded();
await page.screenshot({ path: ".checks/music-live.png" });
const strict = ((await page.evaluate(measureStrict).catch(() => [])) as any[]).map((x) => `[${x.rule}] ${String(x.what).slice(0, 60)}`);
console.log(`engine ${process.env.ENGINE || "chromium"}; fetched ${got.join(", ")}; playing ${playing}; voices loaded ${info?.voices}; piece ${info?.name} bar ${notes?.bar}; long/crystal ${opts.join(" ")}`);
console.log(`strict ${strict.length ? strict.join(" | ") : 0}; errors ${errs.length} ${errs.join(" | ")}`);
await ctx.close(); await browser.close();
