// Nova Phone: the Halo finish's own icons (Cosmo glass, Glossy, no texture). The user, 27 Oct 2026: "make new icons
// for each nova tile combo", each finish drawn new. Halo is a soft gloss of light: every drawing is a pearl (a smooth,
// rounded body lit from the top left, a pearly highlight, a lighter rim where light wraps round its back), floating in
// a gentle aura of its own colour, often circled by a thin ring of light like a planet's ring or a moon halo.
// Marks inside are soft rounded lines; nothing is neon, nothing sticks out like a sticker.
// Same viewBox (0 0 48 48) and the same meaning per place as tiles.js; colours are classes (tiles-halo.css), never
// style attributes, and each icon's gradients carry ids of its own (hl-<icon>-…).
(() => {
  const f = (n) => +n.toFixed(2);
  const rad = (d) => d * Math.PI / 180;
  const at = (cx, cy, r, deg) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];
  // ---- shapes ----
  const circ = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`;
  const rrect = (x, y, w, h, r) => `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 -${r} ${r}h${f(2 * r - w)}a${r} ${r} 0 0 1 -${r} -${r}v${f(2 * r - h)}a${r} ${r} 0 0 1 ${r} -${r}z`;
  // an arc of a circle, from one angle to another (degrees, clockwise from three o'clock)
  const arc = (cx, cy, r, a0, a1) => { const p = at(cx, cy, r, a0), q = at(cx, cy, r, a1);
    return `M${f(p[0])} ${f(p[1])}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f(q[0])} ${f(q[1])}`; };
  // a tilted ring of light: its back half (over the top, drawn behind) or front half (under, drawn in front)
  const ell = (cx, cy, rx, ry, deg, part) => {
    const p0 = at(cx, cy, rx, deg), p1 = at(cx, cy, rx, deg + 180);
    const front = `M${f(p0[0])} ${f(p0[1])}A${rx} ${ry} ${deg} 0 1 ${f(p1[0])} ${f(p1[1])}`;
    const back = `M${f(p1[0])} ${f(p1[1])}A${rx} ${ry} ${deg} 0 1 ${f(p0[0])} ${f(p0[1])}`;
    return part === "front" ? front : part === "back" ? back : front + back.replace(/^M[^A]+/, "");
  };
  // a soft four-point star of light
  const starP = (x, y, r) => { const k = r * .2;
    return `M${f(x)} ${f(y - r)}Q${f(x + k)} ${f(y - k)} ${f(x + r)} ${f(y)}Q${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + r)}Q${f(x - k)} ${f(y + k)} ${f(x - r)} ${f(y)}Q${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - r)}z`; };
  // a rounded rod from one point to another
  const bar = (x1, y1, x2, y2, w) => {
    const r = w / 2, phi = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const a = at(x1, y1, r, phi - 90), b = at(x2, y2, r, phi - 90), c = at(x2, y2, r, phi + 90), d = at(x1, y1, r, phi + 90);
    return `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}A${r} ${r} 0 0 1 ${f(c[0])} ${f(c[1])}L${f(d[0])} ${f(d[1])}A${r} ${r} 0 0 1 ${f(a[0])} ${f(a[1])}z`;
  };
  // a ring head with an open jaw (the Fixer's wrench), jaw facing deg
  const jaw = (cx, cy, R, w, depth, deg) => {
    const u = [Math.cos(rad(deg)), Math.sin(rad(deg))], n = [-u[1], u[0]], a = Math.sqrt(R * R - w * w);
    const p = (s, t) => [cx + s * u[0] + t * n[0], cy + s * u[1] + t * n[1]];
    const P1 = p(a, w), P2 = p(a, -w), Q2 = p(depth, -w), Q1 = p(depth, w);
    return `M${f(P1[0])} ${f(P1[1])}A${R} ${R} 0 1 1 ${f(P2[0])} ${f(P2[1])}L${f(Q2[0])} ${f(Q2[1])}A${w} ${w} 0 0 0 ${f(Q1[0])} ${f(Q1[1])}z`;
  };

  // ---- the light ----
  // each icon's own gradients: a the aura, p the pearl (lit top left, rim light at the back), q a second pearl in the
  // theme's second colour, r the ring of light (bright top left, fading bottom right), g the pearly highlight,
  // i a soft light inside
  const defs = (n, extra = "") => `<defs>`
    + `<radialGradient id="hl-${n}-a"><stop offset="0" class="hl-a1"/><stop offset=".5" class="hl-a2"/><stop offset="1" class="hl-a0"/></radialGradient>`
    + `<radialGradient id="hl-${n}-p" cx=".4" cy=".36" r=".72" fx=".3" fy=".24"><stop offset="0" class="hl-p0"/><stop offset=".38" class="hl-p1"/><stop offset=".84" class="hl-p2"/><stop offset="1" class="hl-p3"/></radialGradient>`
    + `<radialGradient id="hl-${n}-q" cx=".4" cy=".36" r=".72" fx=".3" fy=".24"><stop offset="0" class="hl-q0"/><stop offset=".4" class="hl-q1"/><stop offset=".86" class="hl-q2"/><stop offset="1" class="hl-q3"/></radialGradient>`
    + `<linearGradient id="hl-${n}-r" gradientUnits="userSpaceOnUse" x1="6" y1="5" x2="42" y2="43"><stop offset="0" class="hl-r0"/><stop offset=".55" class="hl-r1"/><stop offset="1" class="hl-r2"/></linearGradient>`
    + `<linearGradient id="hl-${n}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="hl-g0"/><stop offset="1" class="hl-g1"/></linearGradient>`
    + `<radialGradient id="hl-${n}-i"><stop offset="0" class="hl-i1"/><stop offset="1" class="hl-i0"/></radialGradient>`
    + extra + `</defs>`;
  const aura = (n, cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#hl-${n}-a)"/>`;
  const pearl = (n, d) => `<path d="${d}" fill="url(#hl-${n}-p)" class="hl-body"/>`;
  const pearl2 = (n, d) => `<path d="${d}" fill="url(#hl-${n}-q)" class="hl-body"/>`;
  const gloss = (n, cx, cy, rx, ry, deg = 0) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${deg ? ` transform="rotate(${deg} ${cx} ${cy})"` : ""} fill="url(#hl-${n}-g)" class="hl-gloss"/>`;
  const inner = (n, cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#hl-${n}-i)"/>`;
  const ring = (n, d, cls = "hl-ring") => `<path d="${d}" stroke="url(#hl-${n}-r)" class="${cls}"/>`;
  const ink = (d, cls = "hl-ink") => `<path d="${d}" class="${cls}"/>`;
  const glow = (d) => `<path d="${d}" class="hl-glow-w"/><path d="${d}" class="hl-glow"/>`;
  const well = (d) => `<path d="${d}" class="hl-well"/>`;
  const spec = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" class="hl-spec"/>`;
  const spark = (x, y, r, cls = "hl-spark") => `<path d="${starP(x, y, r)}" class="${cls}"/>`;
  const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" class="hl-dot"/>`;
  // a little pearl: shaded ball with its own glint
  const bead = (n, x, y, r, alt) => (alt ? pearl2 : pearl)(n, circ(x, y, r)) + spec(f(x - r * .36), f(y - r * .4), f(Math.max(.45, r * .3)));

  const I = {};
  // Agent: a pearl speech bubble with Nova's N, circled by a tilted ring of light
  I.chat = (n) => defs(n) + aura(n, 24, 23, 21.5) + ring(n, ell(24, 22.5, 21, 5.6, -16, "back"), "hl-ring hl-ring-back")
    + pearl(n, "M13.17 27.25A12.5 12.5 0 1 1 18.72 32.33Q15.6 35.4 11 38Q13.4 33.2 13.17 27.25z")
    + gloss(n, 19.6, 14.4, 6.6, 3.4, -28) + ink("M19.4 26.4V16.6L28.6 25.8V16")
    + ring(n, ell(24, 22.5, 21, 5.6, -16, "front")) + spark(41, 8.5, 2.8) + dot(7, 8, .8) + dot(42.5, 38, .8);
  // Portal: a pearl planet in a wide ring, a small moon beside it
  I.portal = (n) => defs(n) + aura(n, 24, 25, 21) + ring(n, ell(24, 25.5, 20.5, 5.2, -12, "back"), "hl-ring hl-ring-back")
    + pearl(n, circ(24, 25, 11.5)) + ink("M14.4 22.6c4.6 1.8 14.6 1.6 19.4-.6M13.6 28.4c5 1.6 16 1.4 20.6-.8", "hl-band")
    + gloss(n, 19.8, 18.6, 5.4, 2.8, -30) + ring(n, ell(24, 25.5, 20.5, 5.2, -12, "front"))
    + bead(n, 39.5, 9.5, 3.4, true) + spark(8.5, 8, 2.4) + dot(42, 41, .8) + dot(6, 41, .7);
  // Calendar: a pearl moon in its moon halo, the month's phases beneath
  I.calendar = (n) => {
    const ph = (x, kind) => kind === "new" ? `<circle cx="${x}" cy="40" r="2.5" class="hl-phase-o"/>`
      : kind === "cres" ? `<path d="M${x} 37.3A2.7 2.7 0 0 1 ${x} 42.7A1.5 2.7 0 0 0 ${x} 37.3z" class="hl-phase"/><circle cx="${x}" cy="40" r="2.5" class="hl-phase-o"/>`
      : kind === "half" ? `<path d="M${x} 37.3A2.7 2.7 0 0 1 ${x} 42.7z" class="hl-phase"/><circle cx="${x}" cy="40" r="2.5" class="hl-phase-o"/>`
      : `<circle cx="${x}" cy="40" r="2.7" class="hl-phase"/>`;
    return defs(n) + aura(n, 24, 18, 17) + `<circle cx="24" cy="18" r="14.6" stroke="url(#hl-${n}-r)" class="hl-ring hl-ring-t"/>`
      + pearl(n, circ(24, 18, 10.4)) + `<circle cx="27.6" cy="21.2" r="2.3" class="hl-crater"/><circle cx="20.6" cy="22.4" r="1.3" class="hl-crater"/><circle cx="28" cy="13.6" r="1.2" class="hl-crater"/>`
      + gloss(n, 20.2, 12.6, 5.2, 2.8, -32) + ph(10.5, "new") + ph(19.5, "cres") + ph(28.5, "half") + ph(37.5, "full")
      + spark(41.5, 6.5, 2.4) + dot(6.5, 8, .8);
  };
  // Notes: a soft page with written lines, a pearl feather quill writing on it
  I.notes = (n) => defs(n) + aura(n, 22, 26, 19) + pearl(n, rrect(7.5, 10, 23, 31, 5))
    + gloss(n, 15, 12.6, 5.6, 1.6) + ink("M12.4 19.4h11M12.4 24.8h13M12.4 30.2h7.6", "hl-ink hl-ink-t")
    + pearl2(n, "M43.2 4.4C33.6 6 26 14 23.4 29.4l-.8 5.8 3.4-4.6C35.6 26.2 41.6 16.4 43.2 4.4z")
    + ink("M42.4 5.6 24.2 32.6", "hl-spine") + ink("M22.6 35.2 20.8 39.6", "hl-ink hl-ink-t")
    + `<path d="M39.6 9.6C36 12.2 32.8 15.8 30.6 20" class="hl-shl"/>` + spark(39.5, 38.5, 2.4) + dot(6, 6, .8);
  // Board: a pearl board, cards of light pinned on its glass
  I.board = (n) => defs(n) + aura(n, 24, 24, 21.5) + pearl(n, rrect(4.5, 8, 39, 32, 8))
    + well(rrect(8.2, 11.6, 31.6, 24.8, 5)) + pearl2(n, rrect(11, 14.6, 13, 9.6, 3)) + pearl(n, rrect(26.2, 14.6, 10.8, 9.6, 3))
    + `<path d="${rrect(11, 27, 26, 6.4, 3.2)}" class="hl-card hl-card-2"/>` + gloss(n, 15.6, 16.6, 3.8, 1.2)
    + bead(n, 31.6, 14.6, 2.1) + gloss(n, 16, 9.8, 8, 1.3) + spark(41.5, 5, 2.4) + dot(6, 43, .7);
  // Index: a constellation of pearls joined by threads of light, inside an oval halo
  I.index = (n) => defs(n) + aura(n, 24, 24, 21.5) + ring(n, ell(24, 24.5, 20, 13.6, -10), "hl-ring hl-ring-t")
    + ink("M10 30.5 18 22 25.5 26 32 14 40 17.5M18 22 15 12.5M25.5 26 29 36", "hl-link")
    + bead(n, 18, 22, 4.4) + bead(n, 32, 14, 4.8, true) + bead(n, 25.5, 26, 3.2) + bead(n, 10, 30.5, 3.1, true)
    + bead(n, 40, 17.5, 2.9) + bead(n, 15, 12.5, 2.7, true) + bead(n, 29, 36, 3.1) + dot(42.5, 40, .8) + dot(5, 8, .8);
  // Quests: a trail of light winding to a pearl hill, a flag planted on its top
  I.quests = (n) => defs(n) + aura(n, 30, 28, 17) + `<path d="M4.8 42C8.6 38.4 12.6 40.2 16.4 37.6" class="hl-trail"/>`
    + `<path d="M30.6 27.6V6.4" class="hl-pole"/>` + pearl2(n, "M30.6 6.6c3.2-1.4 6.4 1.4 10.8 0v8.4c-4.4 1.4-7.6-1.4-10.8 0z")
    + gloss(n, 34.6, 8.4, 3, 1) + pearl(n, "M17 42C19.4 33 24.4 27.6 30.6 27.6S41.8 33 44.2 42Q30.6 43.6 17 42z")
    + gloss(n, 26.6, 31.2, 4.2, 1.6, -34)
    + spark(10.5, 10, 2.6) + dot(21, 8, .8) + dot(42, 41, .8);
  // Missions: a pearl rocket climbing to the top right on a soft flame, a ring of light round its flight
  I.missions = (n) => defs(n, `<radialGradient id="hl-${n}-l" cx=".3" cy=".5" r=".8" fx=".18" fy=".42"><stop offset="0" class="hl-p0"/><stop offset=".4" class="hl-p1"/><stop offset=".85" class="hl-p2"/><stop offset="1" class="hl-p3"/></radialGradient>`)
    + aura(n, 25, 23, 20.5) + ring(n, ell(24, 24, 20.5, 6.2, 35, "back"), "hl-ring hl-ring-back")
    + `<g transform="rotate(45 24 24)">`
    + `<path d="M20.6 33C20.4 37.4 22.2 40.8 24 44.4C25.8 40.8 27.6 37.4 27.4 33z" class="hl-flame"/><path d="M22.4 33C22.4 36 23 38.2 24 40.2C25 38.2 25.6 36 25.6 33z" class="hl-flame-in"/>`
    + `<path d="M18.2 23.8C14.2 25.4 12.2 29 12.6 34.6L18.4 31.4zM29.8 23.8C33.8 25.4 35.8 29 35.4 34.6L29.6 31.4z" fill="url(#hl-${n}-q)" class="hl-body"/>`
    + `<path d="M24 3.6C29.6 7.6 31 15 30.6 24L30 32.6Q24 34.4 18 32.6L17.4 24C17 15 18.4 7.6 24 3.6z" fill="url(#hl-${n}-l)" class="hl-body"/>`
    + `<circle cx="24" cy="17" r="3.8" class="hl-well"/><circle cx="24" cy="17" r="3.8" class="hl-port"/>` + spec(22.9, 15.8, 1)
    + `<path d="M20.4 10.6C21 8.6 22.2 7 23.4 6" class="hl-shl"/></g>`
    + ring(n, ell(24, 24, 20.5, 6.2, 35, "front")) + spark(9, 8.5, 2.6) + dot(42, 41, .8) + dot(20, 5.5, .8);
  // Lossless: a pearl disc, its grooves rings of light, sound arcs either side
  I.lossless = (n) => defs(n) + aura(n, 24, 24, 21.5) + ring(n, arc(24, 24, 18.4, -38, 38)) + ring(n, arc(24, 24, 18.4, 142, 218))
    + ring(n, arc(24, 24, 21.4, -24, 24), "hl-ring hl-ring-back") + ring(n, arc(24, 24, 21.4, 156, 204), "hl-ring hl-ring-back")
    + pearl(n, circ(24, 24, 14)) + `<circle cx="24" cy="24" r="10.8" class="hl-groove"/><circle cx="24" cy="24" r="7.8" class="hl-groove"/>`
    + `<path d="${arc(24, 24, 11.6, 196, 252)}" class="hl-sheen"/><path d="${arc(24, 24, 9.2, 18, 62)}" class="hl-sheen hl-sheen-2"/>`
    + pearl2(n, circ(24, 24, 4.6)) + `<circle cx="24" cy="24" r="1.6" class="hl-well"/>` + gloss(n, 19.4, 15.2, 5.6, 2.4, -30)
    + spark(7, 7.5, 2.4) + dot(42, 8, .8) + dot(41, 41, .8);
  // Visualizer: two arms of light swirling out of a pearl, in ripples of its own halo
  I.visualizer = (n) => {
    const sw = "M24 24c2.6 0 3.6 2.6 1.9 4.4-2.5 2.6-7.3 1.2-8.2-2.8-1.3-5.6 4-10 9.6-9.4 7 .8 10.8 7.4 9 13.8-2 7.6-10.4 11-17.5 8.6";
    return defs(n) + aura(n, 24, 24, 21.5) + `<circle cx="24" cy="24" r="18.6" stroke="url(#hl-${n}-r)" class="hl-ring hl-ring-t"/>`
      + `<circle cx="24" cy="24" r="13" class="hl-ripple"/>`
      + `<path d="${sw}" class="hl-swirl-w"/><path d="${sw}" class="hl-swirl"/>`
      + `<g transform="rotate(180 24 24)"><path d="${sw}" class="hl-swirl-w"/><path d="${sw}" class="hl-swirl hl-swirl-2"/></g>`
      + bead(n, 24, 24, 5.2) + inner(n, 24, 24, 9) + spark(40.5, 7.5, 2.4) + dot(7, 41, .8) + dot(41.5, 40.5, .7);
  };
  // Console: a pearl window, its screen a pool of soft dark, a prompt and cursor of light
  I.console = (n) => defs(n) + aura(n, 24, 24, 21.5) + pearl(n, rrect(4.5, 8.5, 39, 31, 8))
    + well(rrect(8.6, 13, 30.8, 22.4, 5)) + inner(n, 20, 24, 12) + glow("M14.4 19.6l6 4.6-6 4.6") + glow("M24.4 29.6h9")
    + gloss(n, 15, 10.6, 7.6, 1.3) + spark(42, 5, 2.4) + dot(6, 43, .7);
  // Observatory: a pearl dome on its base, the telescope out of its open slit, a crescent moon in its halo
  I.observatory = (n) => defs(n) + aura(n, 24, 31, 19.5) + `<circle cx="38.6" cy="10" r="6.8" stroke="url(#hl-${n}-r)" class="hl-ring hl-ring-t"/>`
    + `<path d="M38.4 5.2a5 5 0 1 0 4.6 7.8A6 6 0 0 1 38.4 5.2z" class="hl-moon"/>`
    + pearl(n, "M8.6 35.2A15.4 15.4 0 0 1 39.4 35.2z") + well(rrect(22, 20.2, 4, 15, 1.8))
    + pearl2(n, bar(24.2, 27.4, 34.2, 17.4, 4)) + spec(33.2, 17.6, .9) + gloss(n, 17.4, 24.8, 4.6, 2.2, -38)
    + pearl2(n, rrect(5, 34.6, 38, 7, 3.2)) + ink("M9 36.4h30", "hl-lip")
    + spark(10, 8.5, 2.6) + dot(22.5, 6.5, .9) + dot(29, 11.5, .7);
  // Computer: a pearl screen with a live line of light, on a soft neck and foot
  I.computer = (n) => defs(n) + aura(n, 24, 22, 21) + pearl2(n, "M20.6 33.4h6.8l1.2 5.4h-9.2z") + pearl2(n, rrect(13.6, 38.2, 20.8, 4, 2))
    + pearl(n, rrect(5, 7.6, 38, 26.4, 6.6)) + well(rrect(9, 11.6, 30, 18.4, 3.8)) + inner(n, 24, 21, 13)
    + glow("M12.4 22h4.4l2.6-5.6 4 10 3-7 2 2.6h7.2") + gloss(n, 15, 9.6, 7.4, 1.2) + spark(42, 4.6, 2.4) + dot(6.5, 42, .8);
  // Invoicer: a soft page with lines, a pearl coin with a £ resting on it
  I.invoicer = (n) => defs(n) + aura(n, 23, 24, 20) + pearl(n, "M11.5 6h17l9 9v25.5a3.5 3.5 0 0 1-3.5 3.5H15a3.5 3.5 0 0 1-3.5-3.5z")
    + `<path d="M28.5 6v6.5a2.5 2.5 0 0 0 2.5 2.5h6.5z" class="hl-fold"/>` + gloss(n, 17.6, 8.6, 4.6, 1.3)
    + ink("M16.2 16h8M16.2 21h13.6M16.2 26h7", "hl-ink hl-ink-t")
    + `<circle cx="31.4" cy="35" r="10" stroke="url(#hl-${n}-r)" class="hl-ring hl-ring-t"/>` + pearl2(n, circ(31.4, 35, 7.6))
    + gloss(n, 29, 30.4, 3.6, 1.6, -30) + ink("M33.9 31.9a2.9 2.9 0 0 0-5.1 1.9v4.5M26.9 35h4.6M26.6 38.3h7.4")
    + spark(42, 5.5, 2.4);
  // The Fixer: a pearl wrench, a ring of light turning round it
  I.fixer = (n) => defs(n) + aura(n, 24, 24, 20) + ring(n, ell(24, 24.5, 20.5, 5.8, -24, "back"), "hl-ring hl-ring-back")
    + pearl(n, bar(12.4, 35.6, 27.4, 20.6, 6.6)) + pearl(n, jaw(31, 17, 9.8, 3.4, 2.2, -45))
    + `<circle cx="12.6" cy="35.4" r="1.6" class="hl-well"/>` + gloss(n, 26.8, 12, 4.2, 2, -40)
    + ring(n, ell(24, 24.5, 20.5, 5.8, -24, "front")) + spark(40.5, 36, 2.8) + dot(8, 9, .9) + dot(42, 43.5, .7);
  // Manual: an open book of pearl pages, a star of light floating over it in its halo
  I.manual = (n) => defs(n) + aura(n, 24, 26, 20.5) + inner(n, 24, 8.8, 7) + ring(n, ell(24, 9.4, 8.4, 2.3, -10, "back"), "hl-ring hl-ring-t hl-ring-back")
    + pearl(n, "M24 20C19 16.4 12 15.4 5 16.4v24.2c7-1 14 0 19 3z") + pearl2(n, "M24 20c5-3.6 12-4.6 19-3.6v24.2c-7-1-14 0-19 3z")
    + ink("M24 20.6v22", "hl-lip") + ink("M9 22.4c3.8-.4 7.4 0 10.6 1.4M9 27.6c3.8-.4 7.4 0 10.6 1.4M9 32.8c3.8-.4 6 0 8 1", "hl-ink hl-ink-t")
    + ink("M28.4 23.8c3.2-1.4 6.8-1.8 10.6-1.4M28.4 29c3.2-1.4 6.8-1.8 10.6-1.4", "hl-ink hl-ink-t")
    + gloss(n, 11, 18.2, 4.4, 1.2, -6) + spark(24, 8.8, 4.2, "hl-star") + ring(n, ell(24, 9.4, 8.4, 2.3, -10, "front"), "hl-ring hl-ring-t") + dot(7, 7, .8) + dot(42, 9, .8);

  const out = {};
  for (const k of Object.keys(I)) out[k] = I[k](k);
  window.NovaTileArt = Object.assign(window.NovaTileArt || {}, { halo: out });
})();
