// Every button on Nova Phone is entirely touchable (the user, 22 Nov 2026: "stop buttons on nova phone from being
// overlaped by the nova handle and nova tiles.. buttons should be entirely touchable"). On each screen, upright and
// sideways, every button, link, field and tappable row outside the Nova tiles is scrolled into view the way a
// finger would (to the bottom edge of its scroll area, the worst case), then its centre and four points just
// inside its corners are hit-tested. Anything else on top at any of them (the Nova handle, the tiles, a bar) is
// reported. Signed in through the shared looks session (.desk-kit), so never beside another check.
//   WEB_ROOT=<tree> npx tsx scripts/check-covered.ts [--live] [screens,…]
import { chromium, devices } from "playwright";
import { deskContext } from "../.desk-kit";

const args = process.argv.slice(2);
const live = args.includes("--live");
const screens = (args.find((a) => !a.startsWith("--")) || "#today,#inbox,#inbox/alerts,#inbox/approvals,#agent,#agent/files,#money,#contracts,#clients,#bookings,#bot,#more,#settings,#you").split(",");
const PROFILES: [string, any][] = [
  ["iPhone 15", (({ defaultBrowserType, ...d }: any) => d)(devices["iPhone 15"])],
  ["iPhone 15 side", (({ defaultBrowserType, ...d }: any) => d)(devices["iPhone 15 landscape"])],
  ["Pixel 7", (({ defaultBrowserType, ...d }: any) => d)(devices["Pixel 7"])],
];

const probe = () => {
  const SEL = "a[href], button, input:not([type=hidden]), textarea, select, summary, [role=button], [role=tab], .row.tap";
  const dock = document.querySelector(".tabs");
  const name = (el: Element) => {
    const t = (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.getAttribute("placeholder") || el.tagName).replace(/\s+/g, " ").trim();
    return t.slice(0, 40);
  };
  const tag = (el: Element | null) => (el ? `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.classList.length ? "." + [...el.classList].slice(0, 2).join(".") : ""}` : "nothing");
  const out: string[] = [];
  const els = [...document.querySelectorAll(SEL)].filter((el) => !dock?.contains(el) && !el.closest("[hidden], dialog:not([open]), [inert], .sr-only"));
  for (const el of els) {
    const st = getComputedStyle(el);
    if (st.visibility === "hidden" || st.display === "none" || st.pointerEvents === "none" || Number(st.opacity) === 0) continue;
    let r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    r = el.getBoundingClientRect();
    // (still out of the window after scrolling: something that can't be reached at all, also worth knowing)
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) { out.push(`unreachable  ${name(el)}  (${tag(el)})`); continue; }
    const ix = Math.min(4, r.width / 4), iy = Math.min(4, r.height / 4);
    const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + ix, r.top + iy], [r.right - ix, r.top + iy], [r.left + ix, r.bottom - iy], [r.right - ix, r.bottom - iy]];
    const hits = new Set<string>();
    for (const [x, y] of pts) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) { hits.add("off the screen"); continue; }
      const h = document.elementFromPoint(x, y);
      if (h && (h === el || el.contains(h) || h.contains(el))) continue;
      // (a label, or a part of the same control drawn over it, is the same thing to a finger)
      if (h && h.closest("label") && h.closest("label")!.contains(el)) continue;
      hits.add(h && (h.closest(".nt-grip") ? "the Nova handle" : dock?.contains(h) ? "the Nova tiles" : tag(h)) || "nothing");
    }
    if (hits.size) out.push(`covered  ${name(el)}  (${tag(el)})  by ${[...hits].join(", ")}`);
  }
  return out;
};

const browser = await chromium.launch();
let bad = 0;
for (const [pname, opts] of PROFILES) {
  const ctx = await deskContext(browser, opts, !live);
  for (const s of screens) {
    const page = await ctx.newPage();
    try {
      await page.goto(`https://nova.novacane.co.uk/phone/${s}`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForLoadState("load", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(3500);
      const found = (await page.evaluate(probe)) as string[];
      const uniq = [...new Set(found)];
      bad += uniq.length;
      console.log(`${uniq.length ? "BAD " : "ok  "} ${pname.padEnd(15)} ${s.padEnd(18)} ${uniq.length} covered`);
      for (const f of uniq.slice(0, 12)) console.log(`       ${f}`);
      if (uniq.length > 12) console.log(`       … ${uniq.length - 12} more`);
    } catch (e) { console.log(`ERR  ${pname} ${s} ${String(e).slice(0, 120)}`); bad++; }
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(bad ? `COVERED: ${bad}` : "EVERY BUTTON TOUCHABLE");
process.exit(bad ? 1 : 0);
