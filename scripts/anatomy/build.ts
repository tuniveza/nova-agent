// The anatomy PDF from the last shoot (shoot.ts): one page per screen, numbered badges on the real screenshot
// and a key beside it. No sign-in here: it only reads <out dir>/data.json and <out dir>/shots/.
//   npx tsx scripts/anatomy/build.ts <out dir> <pdf path>
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { SCREENS, type Screen } from "./screens";

const out = resolve(process.argv[2] || "anatomy-out");
const pdfPath = resolve(process.argv[3] || "anatomy.pdf");
const data = JSON.parse(readFileSync(join(out, "data.json"), "utf8"));
const here = resolve(import.meta.dirname);
const template = readFileSync(join(here, "template.html"), "utf8");
mkdirSync(join(out, "small"), { recursive: true });

const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const DATE = "24 October 2026";

// Page sizes (CSS px of an A4 landscape page: 1123 × 794)
const W = 1123, H = 794, PAD = 34;

type Shot = { s: Screen; vp: { width: number; height: number }; parts: any[]; file: string; tag: string; n: number };
const shots: Shot[] = [];
let deskN = 0, phoneN = 0;
for (const s of SCREENS) {
  const d = data[s.id];
  if (!d) { console.log(`not shot: ${s.id} (left out)`); continue; }
  const small = join(out, "small", `${s.id}.jpg`);
  // (compressed for print: about 2 image pixels per page pixel)
  const width = s.profile === "iphone" ? 860 : s.profile === "iphone-side" ? 1500 : 1700;
  execFileSync("magick", [join(out, "shots", `${s.id}.jpg`), "-resize", `${width}x`, "-strip", "-quality", "80", "-sampling-factor", "4:2:0", small]);
  // (the config's parts, in its order and words, each with the box found at the last shoot; a part added since
  // that shoot is left out until the next one)
  const keyOf = (p: any) => `${p.sel}|${p.text || ""}|${p.nth || 0}|${p.in || ""}`;
  const boxes = new Map(d.parts.map((p: any) => [keyOf(p), p.box]));
  const unshot = s.parts.filter((p) => !boxes.has(keyOf(p)));
  if (unshot.length) console.log(`${s.id}: not in the last shoot, left out (shoot again): ${unshot.map((p) => p.name).join(", ")}`);
  const parts = s.parts.map((p) => ({ ...p, box: boxes.get(keyOf(p)) as number[] | null })).filter((p) => p.box && p.box[2] > 1 && p.box[3] > 1);
  const n = s.app === "desk" ? ++deskN : ++phoneN;
  shots.push({ s, vp: d.vp, parts, file: pathToFileURL(small).href, tag: `${s.app === "desk" ? "Desk" : "Phone"} page ${n}`, n });
}

// Where each badge sits: a corner of its part, outside it when there's room, never on another badge
function placeBadges(parts: any[], scale: number, iw: number, ih: number) {
  const R = 11; // badge radius, page px
  const taken: [number, number][] = [];
  return parts.map((p) => {
    const [x, y, w, h] = p.box.map((v: number) => v * scale);
    const c = [
      [x - 6, y - 6], [x + w + 6, y - 6], [x - 6, y + h + 6], [x + w + 6, y + h + 6],
      [x + w / 2, y - 8], [x - 8, y + h / 2], [x + w + 8, y + h / 2], [x + w / 2, y + h + 8],
      [x + R + 2, y + R + 2], [x + w - R - 2, y + R + 2],
    ];
    const clamp = ([cx, cy]: number[]) => [Math.min(iw - R, Math.max(R, cx)), Math.min(ih - R, Math.max(R, cy))];
    let best = clamp(c[0]), bestD = -1;
    for (const k of c) {
      const q = clamp(k);
      const d = Math.min(99, ...taken.map(([a, b]) => Math.hypot(a - q[0], b - q[1])));
      if (d >= 2 * R + 3) { best = q; bestD = 99; break; }
      if (d > bestD) { best = q; bestD = d; }
    }
    taken.push([best[0], best[1]]);
    return { x, y, w, h, bx: best[0], by: best[1] };
  });
}

function screenPage(sh: Shot, pageNo: number) {
  const { s, vp, parts } = sh;
  const below = s.profile === "1366x400" || s.profile === "iphone-side";
  const headH = 64;
  const bodyH = H - 2 * PAD - headH;
  let iw: number, ih: number;
  if (below) {
    const keyH = Math.ceil(parts.length / 2) * 40 + 8;
    iw = W - 2 * PAD;
    ih = iw * vp.height / vp.width;
    if (ih > bodyH - keyH - 16) { ih = bodyH - keyH - 16; iw = ih * vp.width / vp.height; }
  } else {
    const keyW = s.app === "desk" ? 352 : 470;
    iw = W - 2 * PAD - keyW - 26;
    ih = iw * vp.height / vp.width;
    if (ih > bodyH) { ih = bodyH; iw = ih * vp.width / vp.height; }
  }
  const scale = iw / vp.width;
  const spots = placeBadges(parts, scale, iw, ih);
  const marks = spots.map((b, i) => `
      <div class="outline" style="left:${b.x.toFixed(1)}px;top:${b.y.toFixed(1)}px;width:${b.w.toFixed(1)}px;height:${b.h.toFixed(1)}px"></div>`).join("")
    + spots.map((b, i) => `<div class="badge" style="left:${b.bx.toFixed(1)}px;top:${b.by.toFixed(1)}px">${i + 1}</div>`).join("");
  const key = parts.map((p: any, i: number) => `<li><span class="num">${i + 1}</span><span class="kt"><b>${esc(p.name)}</b><span>${esc(p.what)}</span></span></li>`).join("");
  return `
  <section class="page screen ${s.app} ${below ? "below" : "side"}">
    <header class="head">
      <span class="tag ${s.app}">${esc(sh.tag)}</span>
      <div class="ht"><h2>${esc(s.title)}</h2><p>${esc(s.blurb)}</p></div>
      <span class="dev">${esc(DEVICE[s.profile])}</span>
    </header>
    <div class="body">
      <div class="left" style="width:${iw.toFixed(1)}px">
        <div class="shot" style="width:${iw.toFixed(1)}px;height:${ih.toFixed(1)}px">
          <img src="${sh.file}" alt="">
          ${marks}
        </div>
        ${below ? "" : '<ol class="key key-under"></ol>'}
      </div>
      <ol class="key key-main">${key}</ol>
    </div>
    <footer class="foot"><span>The anatomy of Nova Desk and Nova Phone</span><span>${pageNo}</span></footer>
  </section>`;
}
const DEVICE: Record<string, string> = {
  "1440x900": "Computer · 1440 × 900",
  "1366x400": "Short computer window · 1366 × 400",
  iphone: "iPhone 15 · upright",
  "iphone-side": "iPhone 15 · on its side",
};

// ---- the pages ----
const desk = shots.filter((x) => x.s.app === "desk");
const phone = shots.filter((x) => x.s.app === "phone");
const contents = (list: Shot[], first: number) => list.map((x, i) => `<li><span class="tag ${x.s.app}">${esc(x.tag)}</span><span>${esc(x.s.title)}</span></li>`).join("");
const deskHome = shots.find((x) => x.s.id === "desk-home");
const phoneToday = shots.find((x) => x.s.id === "phone-today");

const pages: string[] = [];
pages.push(`
  <section class="page cover">
    <div class="cover-in">
      <p class="kicker">Nova · ${DATE}</p>
      <h1>The anatomy of<br><em>Nova Desk</em> and <em>Nova Phone</em></h1>
      <p class="lede">Every part you can see, with a number and a name.</p>
      <div class="how">
        <h3>How to use it</h3>
        <ol>
          <li><b>Find the screen.</b> One screen on each page.</li>
          <li><b>Find the number</b> on the picture. The key beside it says what it is.</li>
          <li><b>Tell me the page and the number.</b> For example: “Desk page 2, number 5”.</li>
        </ol>
      </div>
    </div>
    <div class="toc">
      <div><h3><span class="dot desk"></span>Nova Desk</h3><ol>${contents(desk, 3)}</ol></div>
      <div><h3><span class="dot phone"></span>Nova Phone</h3><ol>${contents(phone, 3 + desk.length)}</ol></div>
    </div>
  </section>`);

pages.push(`
  <section class="page two">
    <header class="head"><span class="tag both">The two apps</span><div class="ht"><h2>The two apps in one look</h2><p>One server, one sign-in, one theme. Two layouts.</p></div></header>
    <div class="apps">
      <div class="app desk">
        <div class="thumb">${deskHome ? `<img src="${deskHome.file}" alt="">` : ""}</div>
        <h3>Nova Desk</h3>
        <p class="addr">/agent/</p>
        <p><b>For:</b> computers, and tablets on their side.</p>
      </div>
      <div class="app phone">
        <div class="thumb">${phoneToday ? `<img src="${phoneToday.file}" alt="">` : ""}</div>
        <h3>Nova Phone</h3>
        <p class="addr">/phone/</p>
        <p><b>For:</b> phones, and tablets held upright.</p>
      </div>
      <div class="areas">
        <h3>The big areas</h3>
        <ul>
          <li><b>Brand</b><span>The title panel, the planet, the big headings.</span></li>
          <li><b>Navigation panels</b><span>The Nova dock (Desk) or Nova tiles (Phone).</span></li>
          <li><b>Nova tablets</b><span>The Nova tiles in one slim row, phone on its side.</span></li>
          <li><b>Status panels</b><span>The status bar along the bottom (Desk).</span></li>
          <li><b>Content panels</b><span>What you work in: Agent, Quests, a panel.</span></li>
          <li><b>Nova panes</b><span>The framed box of each Portal section.</span></li>
          <li><b>When room runs out</b><span>Brand shrinks first. Content shrinks last.</span></li>
        </ul>
      </div>
    </div>
    <footer class="foot"><span>The anatomy of Nova Desk and Nova Phone</span><span>2</span></footer>
  </section>`);

let pageNo = 3;
for (const sh of [...desk, ...phone]) pages.push(screenPage(sh, pageNo++));

const GLOSS: [string, string][] = [
  ["Nova Desk", "The computer app, at /agent/."],
  ["Nova Phone", "The phone app, at /phone/."],
  ["Title panel", "The bar at the top. Part of the brand."],
  ["Navigation panel", "Reload, Back, Home, Forward, History. Or the tiles."],
  ["Nova dock", "Desk: every panel as a tile, along the bottom."],
  ["Nova tiles", "Phone: the eight main places, at the bottom."],
  ["Nova tablets", "The Nova tiles in one row, phone on its side."],
  ["Status bar", "The status panel: activity, Live, you, place, date, time."],
  ["Nova Tabs", "Portal's groups: Inbox, Bookings, Clients & Money…"],
  ["Nova pane", "The framed box of each Portal section."],
  ["Page bar", "‹ 1 / 2 ›. Turns pages when more than fits."],
  ["Backend", "Fixer, Computer, Observatory, Console, Manual, Index. Hold Agent."],
];
pages.push(`
  <section class="page gloss">
    <header class="head"><span class="tag both">Words</span><div class="ht"><h2>Glossary</h2><p>The names used in this guide.</p></div></header>
    <dl>${GLOSS.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl>
    <footer class="foot"><span>The anatomy of Nova Desk and Nova Phone</span><span>${pageNo}</span></footer>
  </section>`);

const html = template.replace("<!--PAGES-->", pages.join("\n"));
const htmlPath = join(out, "anatomy.html");
writeFileSync(htmlPath, html);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
// (a key too long for the room beside its picture: its last entries go under the picture, two columns)
await page.evaluate(() => {
  for (const pg of document.querySelectorAll(".screen.side")) {
    const main = pg.querySelector(".key-main") as HTMLElement, under = pg.querySelector(".key-under") as HTMLElement;
    if (main.scrollHeight > main.clientHeight + 1) main.classList.add("tight");
    while (main.scrollHeight > main.clientHeight + 1 && main.children.length > 1) under.prepend(main.lastElementChild!);
    if (under.children.length) under.classList.add("used");
  }
});
// (anything spilling out of its page is a fault: reported, never printed silently)
const spill = await page.evaluate(() => [...document.querySelectorAll(".page")].flatMap((p, i) => {
  const pr = p.getBoundingClientRect();
  return [...p.querySelectorAll("*")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > pr.right + 0.5 || r.bottom > pr.bottom + 0.5); }).slice(0, 2).map((e) => `page ${i + 1}: ${e.className || e.tagName}`);
}));
await page.pdf({ path: pdfPath, width: "297mm", height: "210mm", printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
await browser.close();
console.log(`${pdfPath}: ${pages.length} pages, ${(statSync(pdfPath).size / 1048576).toFixed(1)} MB${spill.length ? `\nSPILLS: ${spill.join("; ")}` : ""}`);
