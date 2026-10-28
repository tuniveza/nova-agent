// Nova Phone with the music playing: live (the old music) against the new engine with the real singers.
// iPhone 15 profile, CPU slowed 4× (ns CLAUDE.md 2e). WEB_ROOT=web npx tsx .music-speed.ts
import { chromium, devices } from "playwright";
import { deskContext, base } from "./.desk-kit";
const phone = (({ defaultBrowserType, ...d }: any) => d)(devices["iPhone 15"]);
const browser = await chromium.launch();
for (const [name, local] of [["live (old music)", false], ["new (real singers)", true]] as [string, boolean][]) {
  const res: number[][] = [];
  for (let k = 0; k < 2; k++) {
    const ctx = await deskContext(browser, phone, local);
    const page = await ctx.newPage();
    await page.addInitScript(() => { try { localStorage.setItem("nova-music", "off"); } catch {} (window as any).__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) (window as any).__long.push(e.duration); }).observe({ type: "longtask", buffered: true }); });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Performance.enable");
    await page.goto(base + "/phone/#settings", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector('input[name="music"]', { timeout: 60000 });
    await page.waitForTimeout(4000);
    await page.evaluate(() => { (window as any).__long = []; });
    await page.locator('input[name="music"]').scrollIntoViewIfNeeded();
    await page.locator('label.switch:has(input[name="music"])').click();
    await page.waitForTimeout(6000);
    const m1 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x: any) => [x.name, x.value]));
    await page.waitForTimeout(8000);
    const m2 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x: any) => [x.name, x.value]));
    const long = (await page.evaluate(() => (window as any).__long)) as number[];
    const on = await page.evaluate(() => (window as any).NovaAmbient?.isPlaying?.());
    res.push([Math.max(0, ...long), (m2.TaskDuration - m1.TaskDuration) * 1000 / 2, on ? 1 : 0]);
    await ctx.close();
  }
  const avg = (i: number) => Math.round(res.reduce((a, r) => a + r[i], 0) / res.length);
  console.log(`${name.padEnd(20)} longest task ${String(avg(0)).padStart(4)} ms   busy per 4 s playing ${String(avg(1)).padStart(4)} ms   playing ${res.map((r) => r[2]).join(",")}`);
}
await browser.close();
