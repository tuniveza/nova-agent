// Nova Phone's Invoicer: how far each step scrolls, and where its first settings sit. Upright and sideways: a sent
// invoice's Create, Look and Send, and a new invoice's three steps; strict, errors, screenshots. Writes are blocked.
//   WEB_ROOT=web npx tsx .invoicer-layout-probe.ts <out dir>      ENGINE=webkit in the Playwright container
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, webkit, devices } from "playwright";
import { deskContext, base } from "./.desk-kit";
import { measureStrict } from "./src/fixer/strict";

const out = process.argv[2] || ".invoicer-layout-probe";
mkdirSync(out, { recursive: true });
const ENGINE = process.env.ENGINE === "webkit" ? "webkit" : "chromium";
const strip = ({ defaultBrowserType, ...d }: any) => d;
const FORMS: Record<string, any> = { up: strip(devices["iPhone 15"]), side: strip(devices["iPhone 15 landscape"]) };
const browser = await (ENGINE === "webkit" ? webkit : chromium).launch();
const lines: string[] = [];
for (const [form, dev] of Object.entries(FORMS)) {
  const ctx = await deskContext(browser, dev, true);
  await ctx.route("**/app/api/**", (r) => {
    const q = r.request();
    if (q.method() !== "GET" && !/\/app\/api\/money\/invoices\/preview(\/pdf)?$/.test(new URL(q.url()).pathname)) return r.fulfill({ status: 403, contentType: "application/json", body: '{"error":"blocked by the probe"}' });
    return r.fallback();
  });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" && !/Refused to apply a stylesheet|blocked by the probe|status of 403|status of 401/.test(m.text())) errs.push(m.text().slice(0, 140)); });
  page.on("pageerror", (e) => errs.push("PAGE " + String(e).slice(0, 140)));
  await page.goto(base + "/phone/#money", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".money-rows .row, .money-rows a", { timeout: 40000 });
  await page.waitForTimeout(1200);
  const all: any[] = await page.evaluate(async () => (await (await fetch("/app/api/money?status=all", { credentials: "same-origin" })).json()).invoices || []);
  const pick = all.find((i) => ["sent", "part_paid"].includes(i.status)) || all.find((i) => ["draft", "pending_approval"].includes(i.status)) || all[0];
  const wait = all.find((i) => ["draft", "pending_approval"].includes(i.status));
  lines.push(`== ${ENGINE} ${form} ${dev.viewport.width}x${dev.viewport.height}; invoice ${pick?.number} (${pick?.status})${wait ? `, waiting ${wait.number}` : ""}`);
  const measure = () => page.evaluate(() => {
    const tabs = document.querySelector(".money-tabs") as HTMLElement;
    let sc: HTMLElement | null = tabs?.parentElement || null;
    while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    const el = sc || (document.scrollingElement as HTMLElement);
    const pane = [...document.querySelectorAll("[data-pane]")].find((p) => !(p as HTMLElement).hidden) as HTMLElement;
    const top = (sel: string) => { const x = pane?.querySelector(sel) as HTMLElement | null; return x ? Math.round(x.getBoundingClientRect().top) : -1; };
    const vh = innerHeight;
    return { over: Math.max(0, el.scrollHeight - el.clientHeight), view: el.clientHeight, vh, first: pane ? [...pane.children].filter((c) => (c as HTMLElement).offsetHeight).slice(0, 3).map((c) => `${(c as HTMLElement).className.split(" ").slice(0, 2).join(".") || c.tagName}@${Math.round(c.getBoundingClientRect().top)}`).join(" ") : "-", colour: top('input[name="theme"]'), send: top("[data-send]"), submit: top("[type=submit]"), add: top("[data-add]") };
  });
  const shot = async (h: string, name: string) => {
    await page.evaluate((x) => { location.hash = x; }, h);
    await page.waitForSelector(".money-tabs", { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const m = await measure();
    lines.push(`  ${name.padEnd(12)} scrolls ${String(m.over).padStart(5)}px (view ${m.view}) colour@${m.colour} send@${m.send} submit@${m.submit} add@${m.add} | ${m.first}`);
    await page.screenshot({ path: join(out, `${ENGINE}-${form}-${name}.png`) });
  };
  if (pick) for (const t of ["create", "look", "send"]) await shot(`#money/invoice/${pick.id}?tab=${t}`, `inv-${t}`);
  if (wait) await shot(`#money/invoice/${wait.id}?tab=send`, "wait-send");
  for (const t of ["create", "look", "send"]) await shot(`#money/new?tab=${t}`, `new-${t}`);
  const strict = ((await page.evaluate(measureStrict).catch(() => [])) as any[]).map((x) => `[${x.rule}] ${String(x.what).slice(0, 60)}`);
  lines.push(`  strict ${strict.length ? strict.join(" | ") : 0}; errors ${errs.length} ${errs.join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(lines.join("\n"));
