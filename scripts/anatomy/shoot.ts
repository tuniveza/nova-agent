// The anatomy PDF's screenshots (run by make.sh; see screens.ts for what is shot and labelled).
// Signs in once through the shared looks session (scripts/lib/looks.ts via .desk-kit), opens every screen on the
// LIVE site in Chromium, read-only (no clicks that change anything), takes a JPEG, and finds each labelled part's
// box from the DOM (getBoundingClientRect, frames offset by their iframe). Then lets go of the looks session.
//   npx tsx scripts/anatomy/shoot.ts <out dir>            (out dir gets shots/*.jpg and data.json)
//   INVENTORY=1 …                                          (also writes inventory/<screen>.json: every visible part)
//   ONLY=desk-home,phone-today …                           (just these screens; the rest kept from last time)
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium, devices, type Page, type Frame } from "playwright";
import { deskContext } from "../../.desk-kit";
import { gotoReady, viewerFrame } from "../lib/page";
import { hold } from "../lib/looks";
import { SCREENS, type Screen } from "./screens";

const out = process.argv[2] || "anatomy-out";
const inventory = process.env.INVENTORY === "1";
const only = (process.env.ONLY || "").split(",").filter(Boolean);
mkdirSync(join(out, "shots"), { recursive: true });
if (inventory) mkdirSync(join(out, "inventory"), { recursive: true });

const noType = ({ defaultBrowserType, ...d }: any) => d;
const PROFILES: Record<string, Record<string, unknown>> = {
  "1440x900": { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 },
  "1366x400": { viewport: { width: 1366, height: 400 }, deviceScaleFactor: 1.5 },
  iphone: noType(devices["iPhone 15"]),
  "iphone-side": noType(devices["iPhone 15 landscape"]),
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// (in the page) every visible part worth naming, for writing screens.ts
const INVENTORY_FN = () => {
  const out: any[] = [];
  const seen = new Set<Element>();
  const sel = "[id], [aria-label], button, a, nav, header, main, section, aside, h1, h2, h3, h4, [role=button], [role=tab], [class*=tile], [class*=card], [class*=pane], [class*=bar], [class*=tab]";
  for (const el of document.querySelectorAll(sel)) {
    if (seen.has(el)) continue;
    seen.add(el);
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || +cs.opacity === 0 || cs.display === "none") continue;
    const cls = typeof (el as any).className === "string" ? (el as any).className.trim().split(/\s+/).slice(0, 4).join(".") : "";
    out.push({
      d: el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (cls ? "." + cls : ""),
      label: el.getAttribute("aria-label") || el.getAttribute("title") || "",
      text: ((el as HTMLElement).innerText || "").replace(/\s+/g, " ").trim().slice(0, 50),
      r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    });
    if (out.length > 400) break;
  }
  return out;
};

// (in the page) a part's box: "a || b" = the box round both; "host >>> inner" = inside host's shadow root;
// text: the smallest visible match whose words include it; else the nth visible match (0 = first)
const BOX_FN = ([sel, text, nth]: [string, string, number]) => {
  const vis = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none") return null;
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null;
    return r;
  };
  const all = (s: string): Element[] => {
    const [host, inner] = s.split(" >>> ");
    if (!inner) return [...document.querySelectorAll(host)];
    return [...document.querySelectorAll(host)].flatMap((h) => (h.shadowRoot ? [...h.shadowRoot.querySelectorAll(inner)] : []));
  };
  const one = (s0: string) => {
    const every = / ALL$/.test(s0.trim());
    const s = s0.trim().replace(/ ALL$/, "");
    const found: DOMRect[] = [];
    for (const el of all(s)) {
      if (text && !(((el as HTMLElement).innerText || "") + " " + (el.getAttribute("aria-label") || "")).toLowerCase().includes(text.toLowerCase())) continue;
      const r = vis(el);
      if (r) found.push(r);
    }
    if (!found.length) return null;
    if (every) { const l = Math.min(...found.map((r) => r.left)), t = Math.min(...found.map((r) => r.top)); return new DOMRect(l, t, Math.max(...found.map((r) => r.right)) - l, Math.max(...found.map((r) => r.bottom)) - t); }
    if (text) return found.sort((a, b) => a.width * a.height - b.width * b.height)[0];
    return found[nth || 0] || null;
  };
  let box: number[] | null = null;
  for (const s of sel.split("||")) {
    const r = one(s);
    if (!r) return null;
    const b = [Math.max(0, r.left), Math.max(0, r.top), Math.min(innerWidth, r.right), Math.min(innerHeight, r.bottom)];
    box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
  }
  return box && [box[0], box[1], box[2] - box[0], box[3] - box[1]];
};

async function frameOffset(page: Page): Promise<[number, number]> {
  const r = await page.evaluate(() => { const f = document.getElementById("viewer-frame"); if (!f) return null; const b = f.getBoundingClientRect(); return [b.left + f.clientLeft, b.top + f.clientTop]; });
  return (r as [number, number]) || [0, 0];
}

async function settle(fr: Frame | Page) {
  await (fr as any).evaluate(() => (window as any).NovaOneScreen?.now()).catch(() => {});
}

async function doScreen(page: Page, s: Screen) {
  await gotoReady(page, s.url, s.path);
  await sleep(s.wait ?? 6000);
  if (s.setup) { await s.setup(page); await sleep(2500); }
  let frame: Frame | null = null;
  if (s.path && s.path !== "/agent/") { frame = await viewerFrame(page); if (frame) await settle(frame); }
  await settle(page);
  // (the mouse away from everything, so no hover state shows)
  await page.mouse.move(2, 2).catch(() => {});
  await sleep(1200);
  const file = join(out, "shots", `${s.id}.jpg`);
  await page.screenshot({ path: file, type: "jpeg", quality: 92, animations: "disabled", timeout: 30000 });
  const vp = page.viewportSize()!;
  const off = frame ? await frameOffset(page) : [0, 0];
  const parts: any[] = [];
  const missing: string[] = [];
  for (const [i, p] of s.parts.entries()) {
    const where = p.in === "frame" ? frame : page;
    let box = where ? ((await (where as any).evaluate(BOX_FN, [p.sel, p.text || "", p.nth || 0]).catch(() => null)) as number[] | null) : null;
    if (box && p.in === "frame") box = [box[0] + off[0], box[1] + off[1], box[2], box[3]];
    if (!box) missing.push(`${i + 1} ${p.name} (${p.sel})`);
    parts.push({ ...p, box });
  }
  if (inventory) {
    const inv: any = { main: await page.evaluate(INVENTORY_FN) };
    if (frame) inv.frame = { offset: off, items: await frame.evaluate(INVENTORY_FN).catch(() => []) };
    writeFileSync(join(out, "inventory", `${s.id}.json`), JSON.stringify(inv, null, 1));
  }
  return { id: s.id, vp, parts, missing };
}

const release = await hold();
const browser = await chromium.launch();
const dataFile = join(out, "data.json");
const data: Record<string, any> = existsSync(dataFile) && only.length ? JSON.parse(readFileSync(dataFile, "utf8")) : {};
const t0 = Date.now();
try {
  for (const prof of Object.keys(PROFILES)) {
    const list = SCREENS.filter((s) => s.profile === prof && (!only.length || only.includes(s.id)));
    if (!list.length) continue;
    // (the live files, never this tree's: the anatomy shows what is live)
    const ctx = await deskContext(browser, PROFILES[prof], false);
    for (const s of list) {
      const page = await ctx.newPage();
      try {
        const r = await doScreen(page, s);
        data[s.id] = { ...r, shotAt: new Date().toISOString() };
        console.log(`${s.id.padEnd(22)} ${r.parts.length - r.missing.length}/${r.parts.length} parts found${r.missing.length ? "  MISSING: " + r.missing.join("; ") : ""}`);
      } catch (e) {
        console.log(`${s.id.padEnd(22)} FAILED ${String(e).slice(0, 160)}`);
      }
      await page.close();
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  await release();
}
writeFileSync(dataFile, JSON.stringify(data, null, 1));
console.log(`shot in ${Math.round((Date.now() - t0) / 1000)} s; looks session let go`);
void execFileSync;
