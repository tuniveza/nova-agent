import { chromium } from "playwright";
const [, , src, out, png] = process.argv;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 1200 } });
await p.goto("file://" + src, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
await p.emulateMedia({ media: "print" });
await p.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
await p.emulateMedia({ media: "screen" });
await p.screenshot({ path: png, fullPage: true });
await b.close();
