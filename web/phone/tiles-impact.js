// Nova Phone: the Impact finish's own icons (Cosmo + Tektite). The user, 27 Oct 2026: each finish's icons should
// "really fit their vibes and redesign them, not reuse". Impact is tektite, the glass a meteorite strike flings into
// the sky and freezes: every drawing is a piece of smooth dark glass (teardrops, dumbbells, buttons, splashes) with a
// bright rim of light on its upper-left edge, a soft glow caught inside, and molten lines where the old drawings had
// marks. Same viewBox (0 0 48 48) and the same meaning per place as tiles.js; colours are classes (tiles-impact.css),
// never style attributes, and each icon's gradients carry ids of its own (im-<icon>-…).
(() => {
  const f = (n) => +n.toFixed(2);
  // ---- shapes ----
  const circ = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`;
  const rrect = (x, y, w, h, r) => `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 -${r} ${r}h${f(2 * r - w)}a${r} ${r} 0 0 1 -${r} -${r}v${f(2 * r - h)}a${r} ${r} 0 0 1 ${r} -${r}z`;
  const at = (cx, cy, r, deg) => [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)];
  // a teardrop: round end at (cx, cy), tail out to (tx, ty), sides swelling slightly like molten glass
  const tear = (cx, cy, r, tx, ty) => {
    const d = Math.hypot(tx - cx, ty - cy), phi = Math.atan2(ty - cy, tx - cx) * 180 / Math.PI, a = Math.acos(r / d) * 180 / Math.PI;
    const p1 = at(cx, cy, r, phi + a), p2 = at(cx, cy, r, phi - a);
    const c1 = at(cx, cy, r * 1.02, phi + a * .55), c2 = at(cx, cy, r * 1.02, phi - a * .55);
    return `M${f(tx)} ${f(ty)}Q${f((c1[0] + tx) / 2)} ${f((c1[1] + ty) / 2)} ${f(p1[0])} ${f(p1[1])}A${f(r)} ${f(r)} 0 1 1 ${f(p2[0])} ${f(p2[1])}Q${f((c2[0] + tx) / 2)} ${f((c2[1] + ty) / 2)} ${f(tx)} ${f(ty)}z`;
  };
  // a rounded bar (a glass rod) from one point to another
  const bar = (x1, y1, x2, y2, w) => {
    const r = w / 2, phi = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const a = at(x1, y1, r, phi - 90), b = at(x2, y2, r, phi - 90), c = at(x2, y2, r, phi + 90), d = at(x1, y1, r, phi + 90);
    return `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}A${r} ${r} 0 0 1 ${f(c[0])} ${f(c[1])}L${f(d[0])} ${f(d[1])}A${r} ${r} 0 0 1 ${f(a[0])} ${f(a[1])}z`;
  };
  // a ring head with an open jaw (the Fixer's wrench), jaw facing deg
  const jaw = (cx, cy, R, w, depth, deg) => {
    const u = [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)], n = [-u[1], u[0]], a = Math.sqrt(R * R - w * w);
    const p = (s, t) => [cx + s * u[0] + t * n[0], cy + s * u[1] + t * n[1]];
    const P1 = p(a, w), P2 = p(a, -w), Q2 = p(depth, -w), Q1 = p(depth, w);
    return `M${f(P1[0])} ${f(P1[1])}A${R} ${R} 0 1 1 ${f(P2[0])} ${f(P2[1])}L${f(Q2[0])} ${f(Q2[1])}A${w} ${w} 0 0 0 ${f(Q1[0])} ${f(Q1[1])}z`;
  };
  // ---- the glass ----
  // each icon's own gradients: b the dark glass body (lit top-left), g the light caught inside (lower-right),
  // r the rim of light (bright top-left, a coloured glint where the light leaves lower-right), m molten glass
  const defs = (n, rot) => {
    const t = rot ? ` gradientTransform="rotate(${rot} .5 .5)"` : "";
    return `<defs><radialGradient id="im-${n}-b" cx=".34" cy=".26" r=".9" fx=".28" fy=".18"${t}><stop offset="0" class="im-k1"/><stop offset=".48" class="im-k2"/><stop offset="1" class="im-k3"/></radialGradient>`
      + `<radialGradient id="im-${n}-g" cx=".62" cy=".68" r=".52"${t}><stop offset="0" class="im-q1"/><stop offset=".5" class="im-q2"/><stop offset="1" class="im-q0"/></radialGradient>`
      + `<linearGradient id="im-${n}-r" x1="0" y1="0" x2="1" y2="1"${t}><stop offset=".08" class="im-r1"/><stop offset=".46" class="im-r0"/><stop offset=".74" class="im-r0"/><stop offset="1" class="im-rq"/></linearGradient>`
      + `<linearGradient id="im-${n}-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="im-m1"/><stop offset=".45" class="im-m2"/><stop offset="1" class="im-m3"/></linearGradient></defs>`;
  };
  const glass = (n, d, extra = "") => `<path d="${d}" fill="url(#im-${n}-b)"${extra}/><path d="${d}" fill="url(#im-${n}-g)"${extra}/><path d="${d}" class="im-edge" stroke="url(#im-${n}-r)"${extra}/>`;
  const molten = (n, d) => `<path d="${d}" fill="url(#im-${n}-m)"/><path d="${d}" class="im-medge"/>`;
  const groove = (d) => `<path d="${d}" class="im-lip" transform="translate(.4 .6)"/><path d="${d}" class="im-groove"/>`;
  const melt = (d) => `<path d="${d}" class="im-melt-w"/><path d="${d}" class="im-melt"/>`;
  const pit = (d) => `<path d="${d}" class="im-pit"/>`;
  const shine = (cx, cy, r, a0 = 198, a1 = 248) => { const p = at(cx, cy, r, a0), q = at(cx, cy, r, a1); return `<path d="M${f(p[0])} ${f(p[1])}A${f(r)} ${f(r)} 0 0 1 ${f(q[0])} ${f(q[1])}" class="im-shl"/>`; };
  const dot = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" class="im-spec"/>`;
  const drop = (n, cx, cy, r) => glass(n, circ(cx, cy, r)) + dot(cx - r * .36, cy - r * .38, r * .34);
  const bead = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${f(r * 1.9)}" class="im-halo"/><circle cx="${cx}" cy="${cy}" r="${r}" class="im-hot"/>`;
  const spark = (x, y, r, k = "im-spark") => `<path d="M${x} ${f(y - r)}L${f(x + r * .26)} ${f(y - r * .26)}L${f(x + r)} ${y}L${f(x + r * .26)} ${f(y + r * .26)}L${x} ${f(y + r)}L${f(x - r * .26)} ${f(y + r * .26)}L${f(x - r)} ${y}L${f(x - r * .26)} ${f(y - r * .26)}z" class="${k}"/>`;

  const I = {};
  // Agent: a glass speech bubble dripping its tail, the Nova N molten inside it
  I.chat = (n) => defs(n) + glass(n, "M15.6 31.2C14.4 35.6 11.6 39.4 7.4 42.2C13.4 41.8 18.4 39.2 22 35.4Z")
    + glass(n, circ(25.5, 20.5, 15)) + shine(25.5, 20.5, 11.6)
    + melt("M19.6 26.6V15.4l11.8 10.8V14.6") + drop(n, 41.6, 6.6, 2) + drop(n, 44.4, 11.4, 1.1);
  // Portal: a molten glass planet with a splash ring flung round it
  I.portal = (n) => {
    const ring = (half) => `<g transform="rotate(-14 24 26)"><path d="${half ? "M44.5 26A20.5 5.8 0 0 1 3.5 26" : "M3.5 26A20.5 5.8 0 0 1 44.5 26"}" class="im-band"/><path d="${half ? "M44.5 26A20.5 5.8 0 0 1 3.5 26" : "M3.5 26A20.5 5.8 0 0 1 44.5 26"}" class="im-bandhi" transform="translate(0 -.9)"/></g>`;
    return defs(n) + ring(false) + glass(n, circ(24, 26, 12.5)) + groove("M13.6 20.4c4.6 3 16.2 3 20.8 0") + shine(24, 26, 9.6) + ring(true)
      + drop(n, 41.4, 11, 2.1) + drop(n, 44.4, 6, 1.2);
  };
  // Calendar: a glass moon with impact dimples over a row of glass beads, each lit to a phase
  I.calendar = (n) => {
    const dimple = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" class="im-pit"/><path d="M${f(x + r * .9)} ${f(y - r * .4)}A${r} ${r} 0 0 1 ${f(x - r * .4)} ${f(y + r * .9)}" class="im-pitlit"/>`;
    return defs(n) + glass(n, circ(24, 17.5, 13)) + dimple(19.4, 14.4, 3) + dimple(28.6, 21.6, 2.4) + dimple(28.4, 10.6, 1.5) + shine(24, 17.5, 10.2, 196, 236)
      + glass(n, circ(8.5, 40, 3.4)) + bead(8.5, 40, 2.4)
      + glass(n, circ(18.8, 40, 3.4)) + `<path d="M18.8 37.4a2.6 2.6 0 0 1 0 5.2z" class="im-hot"/>`
      + glass(n, circ(29.2, 40, 3.4)) + `<path d="M29.2 37.4a2.6 2.6 0 0 1 0 5.2a1.3 2.6 0 0 0 0-5.2z" class="im-hot"/>`
      + glass(n, circ(39.5, 40, 3.4)) + dot(38.3, 38.8, .9);
  };
  // Notes: a long glass teardrop for a quill, grooved like a feather, writing a molten line
  I.notes = (n) => defs(n) + glass(n, "M8.6 41.4C13.6 31.4 21.8 17 32.8 9.4C38.4 5.6 44.2 6.4 43 11.8C41.4 17.6 30.4 29.4 8.6 41.4Z")
    + groove("M12 38.2C20.6 28.6 29.8 18.6 39.6 10.4") + groove("M29.8 17.4l3.4 3.4M24.6 23.2l3.2 3")
    + `<path d="M35 9.4C37.4 7.8 40 7.4 41.2 8.4" class="im-shl"/>`
    + melt("M15 44c2.3-2.4 4.4-2.4 6.6 0s4.4 2.4 6.6 0 4.4-2.4 6.6 0") + drop(n, 7.6, 43.2, 1.3);
  // Board: a pressed glass slab with cards sunk into it, one glowing
  I.board = (n) => defs(n) + glass(n, rrect(4.5, 9, 39, 30, 8)) + `<path d="M8 22V17.5a6 6 0 0 1 5.8-5.6h9" class="im-shl"/>`
    + pit(rrect(10, 14.5, 13, 9.5, 2.8)) + molten(n, rrect(26, 14.5, 12, 9.5, 2.8)) + pit(rrect(10, 27.5, 28, 6.5, 2.6))
    + bead(32, 14.2, 1.7) + drop(n, 41.4, 43.4, 1.4);
  // Index: glass beads joined by molten necks (dumbbell tektites), a network of what's known
  I.index = (n) => {
    const neck = (a, b) => `<path d="M${a}L${b}" class="im-neck"/><path d="M${a}L${b}" class="im-neckhi" transform="translate(-.5 -.6)"/>`;
    return defs(n) + neck("10.5 33", "19 19.5") + neck("19 19.5", "33 13") + neck("19 19.5", "36 31") + neck("33 13", "36 31") + neck("36 31", "24 39")
      + glass(n, circ(10.5, 33, 3.8)) + glass(n, circ(33, 13, 4.6)) + glass(n, circ(36, 31, 4.4)) + glass(n, circ(24, 39, 3.2))
      + glass(n, circ(19, 19.5, 6)) + bead(19, 19.5, 2.2) + shine(19, 19.5, 4.2) + shine(33, 13, 3.1) + shine(36, 31, 3)
      + dot(9.4, 31.8, .9) + dot(23.1, 38.1, .8) + drop(n, 41.4, 5.8, 1.2);
  };
  // Quests: a molten comet-drop streaking up the trail to a glass flagpole and its molten pennant
  I.quests = (n) => defs(n) + drop(n, 9.6, 39.4, 1.2) + drop(n, 15.4, 36.8, 1.5)
    + glass(n, tear(27.4, 30.2, 6, 5.6, 43)) + shine(27.4, 30.2, 4.3, 190, 250) + bead(28.9, 31.7, 1.9)
    + glass(n, rrect(35.4, 4.6, 4.4, 32.6, 2.2)) + molten(n, "M39.8 5.8C43.4 5.2 45.4 7.6 45.6 10.8C42.4 11 40.8 12.8 39.8 15.6Z")
    + `<path d="M36.9 8v12" class="im-shl"/>` + spark(9.5, 9.5, 2.4) + dot(21, 7, .8);
  // Missions: a glass rocket shaped like a flight-formed tektite, a molten window and a molten flame
  I.missions = (n) => defs(n, -45) + `<g transform="rotate(45 24 24)">`
    + molten(n, "M19.4 31.4C19.8 36.4 22 41.4 24 44.6C26 41.4 28.2 36.4 28.6 31.4Z")
    + glass(n, "M17.8 22.4 11.8 30.2 12.2 34 17.8 31.2Z") + glass(n, "M30.2 22.4 36.2 30.2 35.8 34 30.2 31.2Z")
    + glass(n, "M24 3.4C31 9 32.6 20.2 30.6 31.4H17.4C15.4 20.2 17 9 24 3.4Z")
    + `<path d="M21.4 8.4C19.4 11.6 18.6 15.4 18.6 19.4" class="im-shl"/>` + groove("M19.4 26.4h9.2")
    + `<circle cx="24" cy="16" r="3.6" class="im-pit"/>` + bead(24, 16, 2.4) + `</g>`
    + spark(9.5, 8.5, 2.6) + dot(42, 40, .9);
  // Lossless: a tektite button, its rippled rings a record's grooves, a molten heart
  I.lossless = (n) => defs(n) + glass(n, circ(24, 24.5, 17.6))
    + groove(circ(24, 24.5, 13.2)) + groove(circ(24, 24.5, 9.2)) + `<circle cx="24" cy="24.5" r="5" class="im-pit"/>` + bead(24, 24.5, 3.1)
    + shine(24, 24.5, 15.4, 200, 242) + drop(n, 42.6, 5.6, 1.6) + drop(n, 45, 10.2, .9);
  // Visualizer: a splash crown, molten spikes flung up to different heights like a spectrum
  I.visualizer = (n) => {
    const spike = (x, top) => molten(n, `M${f(x - 2.7)} 37C${f(x - 1.8)} 31 ${f(x - 1.1)} ${f(top + 4.5)} ${x} ${top}C${f(x + 1.1)} ${f(top + 4.5)} ${f(x + 1.8)} 31 ${f(x + 2.7)} 37Z`);
    return defs(n) + spike(10.6, 27) + spike(17.3, 17.4) + spike(24, 9.4) + spike(30.7, 19.2) + spike(37.4, 25.4)
      + drop(n, 17.3, 12.6, 1.4) + drop(n, 24, 4.6, 1.5) + drop(n, 30.7, 14.4, 1.2) + drop(n, 10.6, 22.6, 1) + drop(n, 37.4, 21, 1)
      + glass(n, "M5.4 37.6C5.4 33.6 13.8 32.2 24 32.2S42.6 33.6 42.6 37.6S34.2 43.6 24 43.6S5.4 41.6 5.4 37.6Z")
      + `<path d="M9.4 36.2C13 34.6 18.4 34.2 24 34.2" class="im-shl"/>`;
  };
  // Console: a glass slab with a molten prompt
  I.console = (n) => defs(n) + glass(n, rrect(4, 8.5, 40, 31, 8))
    + `<path d="M7.6 21V16.5a5.6 5.6 0 0 1 5.6-5.6h9" class="im-shl"/>` + melt("M13 18.6l7 5.4-7 5.4") + melt("M24 30h10.4")
    + groove("M31 14.4h7") + drop(n, 41.8, 43.4, 1.3);
  // Observatory: a glass dome on a glass plinth, its slit glowing, a glass telescope on a molten crescent
  I.observatory = (n) => defs(n) + `<path d="M41 3.4a5.6 5.6 0 1 0 4.2 9.6A6.6 6.6 0 0 1 41 3.4z" class="im-hot"/>`
    + glass(n, "M8 35A16 16 0 0 1 40 35Z") + molten(n, "M22.2 19.2h3.6V35h-3.6z") + glass(n, bar(24.2, 26.6, 36.4, 14.4, 4.2))
    + shine(24, 35, 12.6, 200, 238) + glass(n, rrect(5, 34.5, 38, 6.8, 2.6)) + groove("M9 37.8h30") + spark(9.5, 9, 2.6) + dot(26, 6.5, .8);
  // Computer: a glass screen with a molten pulse, on a dumbbell neck and a tektite-button foot
  I.computer = (n) => defs(n) + glass(n, "M20.6 32.6C21.2 35.6 21 37.2 18.4 39.6H29.6C27 37.2 26.8 35.6 27.4 32.6Z")
    + glass(n, "M14 41.2C14 39.6 18.4 38.6 24 38.6S34 39.6 34 41.2S29.6 43.8 24 43.8S14 42.8 14 41.2Z")
    + glass(n, rrect(5, 8, 38, 26, 6.5)) + pit(rrect(9, 12, 30, 18, 3.5)) + melt("M12 21.8h4.6l2.6-5.6 4 10 3-7 2 2.6h7.4")
    + `<path d="M7.8 19.6V14.6a4.6 4.6 0 0 1 4.6-4.6h8" class="im-shl"/>` + spark(41.5, 4.8, 2.6);
  // Invoicer: a glass page, a glossy folded corner, lines cut in it and a molten £
  I.invoicer = (n) => defs(n) + glass(n, "M11.6 6.4h17.2l8.8 8.8v25.4a3.6 3.6 0 0 1-3.6 3.6H15.2a3.6 3.6 0 0 1-3.6-3.6z")
    + `<path d="M28.8 6.4v6.4a2.4 2.4 0 0 0 2.4 2.4h6.4z" class="im-flap"/>` + `<path d="M14.6 30V11.4a2.2 2.2 0 0 1 2.2-2.2h6" class="im-shl"/>`
    + groove("M17 16.4h8M17 21.4h14.6M17 26.4h14.6") + melt("M31 31.4a3.4 3.4 0 0 0-6 2.2v5m-2.6-3.6h5.8m-6 3.6h9.4")
    + spark(42, 6.5, 2.6);
  // The Fixer: a glass wrench, a dumbbell tektite with an open jaw at one end and a bead at the other
  I.fixer = (n) => defs(n) + glass(n, bar(14.6, 33.4, 29, 19, 6.6)) + glass(n, jaw(31, 17, 9.4, 3.2, 2.4, -45)) + shine(31, 17, 7, 150, 215)
    + glass(n, circ(12, 36, 5.6)) + shine(12, 36, 4, 196, 250) + dot(13.4, 37.4, 1.2) + spark(40.5, 33.5, 3) + dot(8, 9, .9) + dot(42, 43, .8);
  // Manual: an open book of curved glass, a molten constellation on one page and a star on the other
  I.manual = (n) => defs(n) + glass(n, "M24 14C19 10.4 12 9.4 5 10.4v27.2c7-1 14 0 19 3.6z") + glass(n, "M24 14c5-3.6 12-4.6 19-3.6v27.2c-7-1-14 0-19 3.6z")
    + groove("M24 14.4v26.2") + `<path d="M8 14.6c4.6-.6 9.2 0 12.4 1.6" class="im-shl"/>`
    + melt("M9.6 19l5 3.6 4-2.2 1.6 5.6M14.6 22.6l-2 6.8") + bead(9.6, 19, 1.1) + bead(14.6, 22.6, 1.3) + bead(18.6, 20.4, 1) + bead(20.2, 26, 1) + bead(12.6, 29.4, 1)
    + spark(33.6, 25.4, 5, "im-starhot") + spark(42.5, 5.5, 2.4) + dot(6, 5.5, .8);

  const out = {};
  for (const k of Object.keys(I)) out[k] = I[k](k);
  window.NovaTileArt = Object.assign(window.NovaTileArt || {}, { impact: out });
})();
