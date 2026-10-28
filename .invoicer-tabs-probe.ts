// Nova Phone's Invoicer: an invoice's three steps (Create, Look, Send) as tabs. Upright and sideways: each step tab
// on invoices at each status, the new invoice's steps, the old addresses landing on the right tab, an invoice opened
// from the list; strict, errors, words on one line, tabs ≥40px; screenshots. Writes to Money are blocked (only the
// live preview's POST goes through), so nothing is saved, approved or emailed.
//   WEB_ROOT=web npx tsx .invoicer-tabs-probe.ts <out dir>      ENGINE=webkit in the Playwright container
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, webkit, devices } from "playwright";
import { deskContext, base } from "./.desk-kit";
import { measureStrict } from "./src/fixer/strict";

const out = process.argv[2] || ".invoicer-tabs-probe";
mkdirSync(out, { recursive: true });
const ENGINE = process.env.ENGINE === "webkit" ? "webkit" : "chromium";
const strip = ({ defaultBrowserType, ...d }: any) => d;
const FORMS: Record<string, any> = { up: strip(devices["iPhone 15"]), side: strip(devices["iPhone 15 landscape"]) };
const browser = await (ENGINE === "webkit" ? webkit : chromium).launch();
const lines: string[] = [];
let fails = 0;
const bad = (s: string) => { fails++; lines.push(`  FAIL ${s}`); };

for (const [form, dev] of Object.entries(FORMS)) {
  const ctx = await deskContext(browser, dev, true);
  const blocked: string[] = [];
  await ctx.route("**/app/api/**", (r) => {
    const q = r.request();
    if (q.method() !== "GET" && !/\/app\/api\/money\/invoices\/preview(\/pdf)?$/.test(new URL(q.url()).pathname)) { blocked.push(`${q.method()} ${new URL(q.url()).pathname}`); return r.fulfill({ status: 403, contentType: "application/json", body: '{"error":"blocked by the probe"}' }); }
    return r.fallback();
  });
  const page = await ctx.newPage();
  const errs: string[] = [];
  // (the looks account can only look: the server refuses its POSTs, the live preview's too, with 401; that one is
  // the test account's, counted apart, never hidden)
  let preview401 = 0;
  page.on("console", (m) => { if (m.type() !== "error") return; if (/status of 401/.test(m.text()) && /\/app\/api\/money\/invoices\/preview/.test(m.location()?.url || "")) { preview401++; return; } if (!/Refused to apply a stylesheet|blocked by the probe|status of 403/.test(m.text())) errs.push(m.text().slice(0, 140)); });
  page.on("pageerror", (e) => errs.push("PAGE " + String(e).slice(0, 140)));
  page.on("download", (d) => d.cancel().catch(() => {}));
  const st401: string[] = [];
  page.on("response", (r) => { if (r.status() >= 400) st401.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}${new URL(r.url()).search.slice(0, 40)} @ ${page.url().split("#")[1] || ""}`); });
  await page.goto(base + "/phone/#money", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".money-rows .row, .money-rows a", { timeout: 40000 });
  await page.waitForTimeout(1500);
  lines.push(`== ${ENGINE} ${form} (${dev.viewport.width}x${dev.viewport.height}, data-form ${await page.evaluate(() => document.documentElement.dataset.form)})`);
  const all: any[] = await page.evaluate(async () => (await (await fetch("/app/api/money?status=all", { credentials: "same-origin" })).json()).invoices || []);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const pickOf = (f: (i: any) => boolean) => all.find(f);
  const picks: [string, any][] = ([
    ["to approve", pickOf((i) => ["draft", "pending_approval", "failed"].includes(i.status))],
    ["rejected", pickOf((i) => i.status === "rejected")],
    ["sent", pickOf((i) => ["sent", "part_paid"].includes(i.status) && !(i.dueDate < today))],
    ["overdue", pickOf((i) => ["sent", "part_paid"].includes(i.status) && i.dueDate < today)],
    ["paid", pickOf((i) => i.status === "paid")],
    ["removed", pickOf((i) => i.status === "void")],
  ] as [string, any][]).filter(([, i]) => i);
  lines.push(`  invoices ${all.length}; checking ${picks.map(([k, i]) => `${k} ${i.number} (#${i.id}, ${i.status})`).join(", ")}`);

  const go = async (h: string, sel = ".money-tabs") => {
    await page.evaluate((x) => { location.hash = x; }, h);
    await page.waitForSelector(sel, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1800);
  };
  const state = () => page.evaluate(() => {
    const on = document.querySelector('.money-tabs .money-tab[aria-current="page"]') as HTMLElement | null;
    const panes = [...document.querySelectorAll(".page [data-pane]")].filter((p) => !(p as HTMLElement).hidden).map((p) => (p as HTMLElement).dataset.pane);
    const tabs = [...document.querySelectorAll(".money-tabs .money-tab")].map((a) => { const r = a.getBoundingClientRect(); return { h: Math.round(r.height), top: Math.round(r.top), over: a.scrollWidth > a.clientWidth + 1 }; });
    const rows = new Set(tabs.map((t) => t.top)).size;
    // (a button's own words on one line: each button and tab no taller than one line of its text plus padding)
    const wrapped = [...document.querySelectorAll(".page .btn, .page .money-tab, .page .seg label, .page .chip")].filter((b) => {
      const r = b.getBoundingClientRect(); if (!r.width || !r.height) return false;
      const lh = parseFloat(getComputedStyle(b).lineHeight) || parseFloat(getComputedStyle(b).fontSize) * 1.25;
      const tops: number[] = [];
      const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (!n.textContent?.trim()) continue; const range = document.createRange(); range.selectNodeContents(n); for (const x of range.getClientRects()) if (x.width > 1) tops.push(x.top); }
      return tops.length > 1 && Math.max(...tops) - Math.min(...tops) > lh * 0.6;
    }).map((b) => (b.textContent || "").trim().slice(0, 30));
    return { on: on?.dataset.step || "-", panes, tabs, rows, wrapped, hash: location.hash, title: document.querySelector(".app header, header")?.textContent?.trim().slice(0, 40) };
  });
  const strict = async () => ((await page.evaluate(measureStrict).catch((e) => [{ rule: "probe", what: String(e) }])) as any[]).map((x) => `[${x.rule}] ${String(x.what).slice(0, 60)}`);
  const check = async (label: string, wantTab: string | null, shot?: string) => {
    const s = await state();
    const st = await strict();
    const minH = s.tabs.length ? Math.min(...s.tabs.map((t) => t.h)) : 0;
    const okTab = wantTab === null ? s.tabs.length === 0 : s.on === wantTab && s.panes.length === 1 && s.panes[0] === wantTab;
    const msg = `${label.padEnd(34)} tab ${s.on.padEnd(6)} pane ${String(s.panes.join(",") || "-").padEnd(6)} tabs ${s.tabs.length}×${minH}px rows ${s.rows}  strict ${st.length}  wrapped ${s.wrapped.length}  ${s.hash}`;
    lines.push(`  ${okTab && !st.length && !s.wrapped.length && (!s.tabs.length || (minH >= 40 && s.rows === 1 && !s.tabs.some((t) => t.over))) ? "ok  " : "BAD "} ${msg}${st.length ? " " + st.join(" | ") : ""}${s.wrapped.length ? " wrapped: " + s.wrapped.join(" | ") : ""}`);
    if (!okTab) bad(`${label}: wanted tab ${wantTab}, on ${s.on}, panes ${s.panes}`);
    if (st.length) bad(`${label}: strict ${st.join(" | ")}`);
    if (s.wrapped.length) bad(`${label}: words wrap ${s.wrapped.join(" | ")}`);
    if (s.tabs.length && (minH < 40 || s.rows !== 1 || s.tabs.some((t) => t.over))) bad(`${label}: tabs ${JSON.stringify(s.tabs)}`);
    if (shot) await page.screenshot({ path: join(out, `${ENGINE}-${form}-${shot}.png`) });
  };
  const tapTab = async (step: string) => {
    await page.click(`.money-tabs .money-tab[data-step="${step}"]`);
    await page.waitForTimeout(1800);
  };

  // An invoice opened from the list (a tap on its row)
  await page.locator(".money-rows a.row, .money-rows .row a, .money-rows [href^='#money/invoice/']").first().click();
  await page.waitForSelector(".money-tabs", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1800);
  { const s = await state(); lines.push(`  ${/^#money\/invoice\/\d+$/.test(s.hash) && s.on !== "-" ? "ok  " : "BAD "} row tap → ${s.hash}, opens on ${s.on}`); if (s.on === "-") bad("row tap: no tabs"); }

  // Each status: where it opens, then each step tab tapped
  for (const [k, inv] of picks) {
    await go(`#money/invoice/${inv.id}`);
    const s0 = await state();
    const expect = inv.status === "rejected" ? "create" : ["draft", "pending_approval", "failed"].includes(inv.status) ? "send" : null;
    lines.push(`  ${k} ${inv.number}: opens on ${s0.on}${expect && s0.on !== expect ? ` (wanted ${expect})` : ""}`);
    if (expect && s0.on !== expect) bad(`${k} opens on ${s0.on}, wanted ${expect}`);
    for (const step of ["create", "look", "send"]) {
      await tapTab(step);
      const s = await state();
      if (!s.hash.endsWith(`?tab=${step}`)) bad(`${k} ${step}: address ${s.hash}`);
      await check(`${k} → ${step}`, step, `${k.replace(/ /g, "-")}-${step}`);
    }
    // (Send's email as the client gets it: shown by See the email, under its words)
    await page.click('[data-pane="send"] [data-do="see"]');
    await page.waitForTimeout(2500);
    const mail = await page.evaluate(() => { const f = document.querySelector("[data-mailview] iframe") as HTMLIFrameElement | null; return f ? { src: (f.getAttribute("src") || "").split("?")[0], h: Math.round(f.getBoundingClientRect().height) } : null; });
    lines.push(`       email view: ${JSON.stringify(mail)}`);
    if (!mail || mail.h < 100) bad(`${k}: the email view isn't drawn ${JSON.stringify(mail)}`);
    await page.screenshot({ path: join(out, `${ENGINE}-${form}-${k.replace(/ /g, "-")}-send-email.png`) });
    // (Look's invoice drawn at full height)
    await tapTab("look");
    const doc = await page.evaluate(() => Math.round((document.querySelector("[data-doc]") as HTMLElement)?.getBoundingClientRect().height || 0));
    if (doc < 150) bad(`${k}: Look's invoice ${doc}px`);
  }

  // Old addresses land on the right tab
  const any = picks.find(([k]) => k === "sent") || picks.find(([k]) => k === "overdue") || picks[0];
  const w = picks.find(([k]) => k === "to approve") || any;
  if (any) {
    const id = any[1].id, num = any[1].number;
    for (const [h, want] of [[`#money/invoice/${id}/edit`, "create"], [`#money/edit/${id}`, "create"], [`#money/invoice/${id}/pdf`, "look"], [`#money/invoice/${id}/look`, "look"], [`#money/invoice/${id}/email`, "send"], [`#money/invoice/${id}/send`, "send"], [`#money/invoice/${id}/remind`, "send"], [`#money/invoice/${w[1].id}/approve`, "send"], [`#money/invoice/${id}/share`, "send"], [`#money/?invoice=${id}&do=pay`, "send"], [`#money/number/${num}/share`, "send"], [`#money/invoice/${id}?tab=look&stage=paid`, "look"], [`#money/invoice/${id}?stage=deposit`, null]] as [string, string | null][]) {
      await go(h);
      // (a sheet the job opened: closed, never sent)
      const sheet = await page.evaluate(() => { const d = document.querySelector("dialog[open], .sheet[open]") as any; const t = d?.querySelector(".sheet-title")?.textContent || ""; if (d) { (d.querySelector("[data-no]") as HTMLElement)?.click(); } return t; });
      await page.waitForTimeout(500);
      const s = await state();
      if (want === null) { lines.push(`  ${s.on !== "-" ? "ok  " : "BAD "} ${h.padEnd(44)} → its next step, ${s.on}`); if (s.on === "-") bad(`${h}: no tabs`); continue; }
      lines.push(`  ${s.on === want ? "ok  " : "BAD "} ${h.padEnd(44)} → ${s.on}${sheet ? ` (opened "${sheet}")` : ""}`);
      if (s.on !== want) bad(`${h} → ${s.on}, wanted ${want}`);
    }
    await go(`#money/invoice/${id}/history`, ".facts");
    const hs = await state();
    lines.push(`  ${hs.on === "-" && /History/.test(await page.title()) ? "ok  " : "BAD "} #money/invoice/${id}/history → its History screen ("${await page.title()}")`);
  }

  // A new invoice: Create, Look (the live preview), Send; Make with nothing filled in → back on Create, said why
  await go("#money/new");
  await check("new → (starts)", "create", "new-create");
  await tapTab("look");
  await page.waitForTimeout(1500);
  const live = await page.evaluate(() => Math.round((document.querySelector("[data-live]") as HTMLElement)?.getBoundingClientRect().height || 0));
  await check(`new → look (preview ${live}px)`, "look", "new-look");
  if (live < 150) bad(`new look: the live preview ${live}px`);
  await tapTab("send");
  await check("new → send", "send", "new-send");
  await page.click('[data-pane="send"] [type=submit]');
  await page.waitForTimeout(800);
  const said = await page.evaluate(() => document.querySelector("[data-said]")?.textContent || "");
  const s1 = await state();
  lines.push(`  ${s1.on === "create" && said ? "ok  " : "BAD "} Make with nothing filled in → ${s1.on}, said "${said}"`);
  if (s1.on !== "create" || !said) bad("new: Make with nothing filled in");
  await go("#money/new?tab=look&name=Probe%20Person");
  await page.waitForFunction(() => (document.querySelector('.money-tab[aria-current="page"]') as HTMLElement)?.dataset.step === "look" && (document.querySelector("[name=billName]") as HTMLInputElement)?.value, null, { timeout: 15000 }).catch(() => {});
  await check("#money/new?tab=look&name=…", "look");
  const nm = await page.evaluate(() => (document.querySelector("[name=billName]") as HTMLInputElement)?.value);
  if (nm !== "Probe Person") bad(`new ?name= kept: ${nm}`);
  // The list still as it was
  await go("#money?filter=overdue", ".money-rows");
  const lst = await page.evaluate(() => document.querySelector('[data-chips] [aria-pressed="true"]')?.textContent);
  lines.push(`  ${lst === "Overdue" ? "ok  " : "BAD "} #money?filter=overdue → the list, ${lst}`);
  await check("the list", null, "list");

  lines.push(`  errors ${errs.length}${errs.length ? ": " + [...new Set(errs)].join(" | ") : ""}; writes blocked ${blocked.length}${blocked.length ? ": " + [...new Set(blocked)].join(", ") : ""}`);
  lines.push(`  the live preview's POST refused for the looks account (401): ${preview401}`);
  if (st401.length) lines.push(`  responses ≥400: ${[...new Set(st401)].join(" | ")}`);
  if (errs.length) bad(`errors: ${[...new Set(errs)].join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(lines.join("\n"));
console.log(fails ? `PROBE: ${fails} FAIL` : "PROBE OK");
