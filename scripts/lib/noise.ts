// The tool's own noise, proven per engine with the app's code left out (see scripts/noise-proof.ts).
import { devices, type Browser } from "playwright";
import { INIT_WATCH } from "./page";
const U = "https://nova.novacane.co.uk/__noise-proof";

export async function proveNoise(browser: Browser, engine: string) {
const proven: string[] = [];
const evidence: string[] = [];
async function page(html: string, headers: Record<string, string>, opts: Record<string, unknown> = {}) {
  const ctx = await browser.newContext(opts as any);
  await ctx.route(U + "**", (r) => r.fulfill({ status: 200, body: html, headers: { "content-type": "text/html; charset=utf-8", ...headers } }));
  await ctx.addInitScript({ content: INIT_WATCH });
  const p = await ctx.newPage();
  const msgs: string[] = [];
  p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") msgs.push(m.text()); });
  await p.goto(U, { waitUntil: "load", timeout: 30000 });
  await p.waitForTimeout(1500);
  return { ctx, p, msgs };
}

{
  // screenshot-style
  {
    const { ctx, p, msgs } = await page("<!doctype html><title>proof</title><p>Just words.</p>", { "content-security-policy": "default-src 'self'; style-src 'self'" });
    const idle = msgs.filter((m) => /style/i.test(m)).length;
    msgs.length = 0;
    await p.screenshot({ timeout: 20000 });
    await p.waitForTimeout(800);
    const during = msgs.filter((m) => /^BLOCKED style-src/.test(m) || /Refused to apply .*style/i.test(m));
    if (!idle && during.length) { proven.push("screenshot-style"); evidence.push(`screenshot-style: 0 reports before, ${during.length} during the screenshot ("${during[0].slice(0, 80)}")`); }
    else evidence.push(`screenshot-style: not seen on ${engine} (before ${idle}, during ${during.length}): nothing dropped`);
    await ctx.close();
  }
  // interactive-widget
  {
    const dev = engine === "firefox" ? { viewport: { width: 1180, height: 820 }, hasTouch: true } : (() => { const { defaultBrowserType, ...d } = devices["iPad Pro 11 landscape"] as any; return d; })();
    const meta = (extra: string) => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1${extra}"><title>proof</title><p>Just words.</p>`;
    const warn = (ms: string[]) => ms.filter((m) => /interactive-widget/.test(m));
    const a = await page(meta(", interactive-widget=resizes-content"), {}, dev);
    const wA = await a.p.evaluate(() => innerWidth);
    const b = await page(meta(""), {}, dev);
    const wB = await b.p.evaluate(() => innerWidth);
    const width = (dev as any).viewport.width;
    if (warn(a.msgs).length && !warn(b.msgs).length && wA === wB && wA === width) { proven.push("interactive-widget"); evidence.push(`interactive-widget: warned only with the key ("${warn(a.msgs)[0].slice(0, 80)}"), the page ${wA}px wide either way (the device's ${width}px)`); }
    else evidence.push(`interactive-widget: with the key ${warn(a.msgs).length} warning(s), without ${warn(b.msgs).length}, widths ${wA}/${wB} of ${width}: ${warn(a.msgs).length ? "NOT proven harmless, reported" : "not seen on " + engine}`);
    await a.ctx.close(); await b.ctx.close();
  }
}
return { proven, evidence: evidence.map((e) => `${engine} ${e}`) };
}
