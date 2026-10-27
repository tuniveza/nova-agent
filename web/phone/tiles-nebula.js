// Nova Phone: the Nebula finish's own icons (Cosmo glass, clear). The user, 27 Oct 2026: "make new icons for each
// nova tile combo", each finish drawn new, not reused. Nebula is soft space colour: every drawing is a small piece of
// the night sky in its tile's own colour. Its bodies run in a gentle gradient from the tile's colour (lit from the top
// left) into deep space, with a soft cloud of star-forming gas held inside them, a faint lit edge on the upper left
// (never an outline or a glow), tinted lines for the marks, and one small twinkle. Same viewBox (0 0 48 48) and the
// same meaning per place as tiles.js; colours are classes (tiles-nebula.css), never style attributes, and each
// icon's gradients and clips carry ids of its own (nb-<icon>-…).
(() => {
  const f = (n) => +n.toFixed(2);
  const circ = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`;
  const rrect = (x, y, w, h, r) => `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 -${r} ${r}h${f(2 * r - w)}a${r} ${r} 0 0 1 -${r} -${r}v${f(2 * r - h)}a${r} ${r} 0 0 1 ${r} -${r}z`;

  // ---- the gradients (stop colours are classes, so they follow each tile's colour and the theme) ----
  const stops = (list) => list.map(([o, c]) => `<stop offset="${o}" class="nb-k-${c}"/>`).join("");
  const LIN = 'x1=".15" y1=".05" x2=".85" y2=".95"';
  const GRAD = {
    b: (id) => `<linearGradient id="${id}" ${LIN}>${stops([[0, "lit"], [.5, "mid"], [1, "deep"]])}</linearGradient>`, // a body: colour into deep space
    c: (id) => `<linearGradient id="${id}" ${LIN}>${stops([[0, "pale"], [.45, "lit"], [1, "mid"]])}</linearGradient>`, // a bright piece
    p: (id) => `<linearGradient id="${id}" x1=".3" y1="0" x2=".7" y2="1">${stops([[0, "pale"], [1, "gas"]])}</linearGradient>`, // pale into rosy gas
    d: (id) => `<linearGradient id="${id}" ${LIN}>${stops([[0, "dlit"], [1, "dark"]])}</linearGradient>`, // a dark glass pane
    o: (id) => `<radialGradient id="${id}" cx=".36" cy=".32" r=".74">${stops([[0, "pale"], [.34, "lit"], [.7, "mid"], [1, "deep"]])}</radialGradient>`, // an orb
    g: (id) => `<radialGradient id="${id}">${stops([[0, "gas"], [.5, "gas2"], [1, "gas0"]])}</radialGradient>`, // rosy gas
    v: (id) => `<radialGradient id="${id}">${stops([[0, "vio"], [.5, "vio2"], [1, "vio0"]])}</radialGradient>`, // violet gas
    r: (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops([[0, "rim"], [.55, "rim0"]])}</linearGradient>`, // the lit edge
    w: (id) => `<linearGradient id="${id}" x1="1" y1="0" x2="0" y2="1">${stops([[0, "warm"], [.55, "gas"], [1, "gas0"]])}</linearGradient>`, // a flame
  };
  // only the gradients a drawing uses go into its <defs>, with its own clips and extra gradients
  const build = (n, body, extra = "") => {
    const used = [...new Set([...body.matchAll(new RegExp(`#nb-${n}-([a-z])\\)`, "g"))].map((m) => m[1]))].filter((k) => GRAD[k]);
    return `<defs>${used.map((k) => GRAD[k](`nb-${n}-${k}`)).join("")}${extra}</defs>${body}`;
  };

  // ---- shapes ----
  const fill = (n, d, g = "b", extra = "") => `<path d="${d}" fill="url(#nb-${n}-${g})"${extra}/>`;
  const rim = (n, d) => `<path d="${d}" fill="none" stroke="url(#nb-${n}-r)" class="nb-rim"/>`;
  const body = (n, d, g = "b") => fill(n, d, g) + rim(n, d);
  const orb = (n, cx, cy, r, g = "o") => body(n, circ(cx, cy, r), g);
  // a soft cloud of gas, kept inside a shape when given its clip
  const gas = (n, cx, cy, rx, ry, rot = 0, g = "g", clip = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ""} fill="url(#nb-${n}-${g})"${clip ? ` clip-path="url(#nb-${n}-${clip})"` : ""}/>`;
  const clip = (n, k, d) => `<clipPath id="nb-${n}-${k}"><path d="${d}"/></clipPath>`;
  const ln = (d, cls = "nb-ln") => `<path d="${d}" class="${cls}"/>`;
  // a twinkle: four soft points, used sparingly
  const tw = (x, y, r, cls = "nb-tw") => {
    const k = r * 0.2;
    return `<path d="M${f(x)} ${f(y - r)}Q${f(x + k)} ${f(y - k)} ${f(x + r)} ${f(y)}Q${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + r)}Q${f(x - k)} ${f(y + k)} ${f(x - r)} ${f(y)}Q${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - r)}z" class="${cls}"/>`;
  };
  const dot = (x, y, r, cls = "nb-dot") => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`;
  // half an ellipse (an orbit's back or front half), turned
  const half = (cx, cy, rx, ry, rot, front, cls) => `<path d="M${f(cx - rx)} ${cy}A${rx} ${ry} 0 0 ${front ? 0 : 1} ${f(cx + rx)} ${cy}" transform="rotate(${rot} ${cx} ${cy})" class="${cls}"/>`;

  const I = {};

  // Agent: a round speech bubble of nebula glass on a tilted orbit, the Nova N inside
  I.chat = (n) => {
    const bub = "M18.76 34.98Q13.6 38.4 9.4 41.2Q11.6 35.6 12.53 30.03A14 14 0 1 1 18.76 34.98z";
    return build(n, half(24, 22, 21, 6, -18, false, "nb-orbit-b") + fill(n, bub)
      + gas(n, 19.5, 17.5, 9, 6, -32, "g", "k") + gas(n, 29.5, 27.5, 8, 5, -32, "v", "k") + rim(n, bub)
      + half(24, 22, 21, 6, -18, true, "nb-orbit") + ln("M19 28V16.4l10 11.2V16", "nb-ln nb-n")
      + tw(7.5, 7.5, 3.2) + dot(42, 40, .9), clip(n, "k", bub));
  };
  // Portal: a ringed planet, gas banded across it, a small pale moon
  I.portal = (n) => build(n, half(24, 25, 19.8, 5.6, -14, false, "nb-ring-b") + orb(n, 24, 25, 12)
    + gas(n, 23, 20.5, 12, 2.8, -10, "g", "k") + gas(n, 25, 29, 11, 2.4, -10, "v", "k")
    + half(24, 25, 19.8, 5.6, -14, true, "nb-ring") + orb(n, 39.5, 9.5, 3.2, "p")
    + tw(8.5, 9, 3) + dot(7, 40, .8) + dot(42, 41, .8), clip(n, "k", circ(24, 25, 12)));
  // Calendar: the moon, its craters and shaded side, and its phases in a row beneath
  I.calendar = (n) => build(n, fill(n, circ(24, 18.5, 12.5), "o")
    + dot(19.5, 14.5, 2.6, "nb-crater") + dot(28.2, 22, 1.9, "nb-crater") + dot(26.5, 11.8, 1.2, "nb-crater") + dot(18.8, 23, 1.1, "nb-crater")
    + `<path d="M24 6a12.5 12.5 0 0 1 0 25a7.5 12.5 0 0 0 0-25z" class="nb-shade"/>` + rim(n, circ(24, 18.5, 12.5))
    + dot(9.5, 40.5, 2.5, "nb-phr") + `<path d="M19.2 37.8a2.7 2.7 0 0 1 0 5.4z" class="nb-ph"/>` + dot(19.2, 40.5, 2.5, "nb-phr")
    + `<path d="M28.8 37.8a2.7 2.7 0 0 1 0 5.4a1.5 2.7 0 0 1 0-5.4z" class="nb-ph"/>` + dot(28.8, 40.5, 2.5, "nb-phr")
    + orb(n, 38.5, 40.5, 2.8, "p") + tw(41.5, 7.5, 3) + dot(6, 9, .9));
  // Notes: a page with a constellation written on it, and a quill of pale gas
  I.notes = (n) => {
    const page = "M8 10h19l8 8v22a2.5 2.5 0 0 1-2.5 2.5h-22A2.5 2.5 0 0 1 8 40z";
    const quill = "M44 3C31.5 5 24.5 14 22.6 29l-1.2 7.6 3.6-5.8C35.5 26.5 42 15.8 44 3z";
    return build(n, fill(n, page) + gas(n, 15, 33, 10, 6.5, -20, "v", "k") + rim(n, page)
      + fill(n, "M27 10v6a2 2 0 0 0 2 2h6z", "c")
      + ln("M13.5 23 19.5 28.5 13 34 22 37", "nb-ln-t") + tw(13.5, 23, 2.4) + dot(19.5, 28.5, 1.3, "nb-star") + dot(13, 34, 1.2, "nb-star") + dot(22, 37, 1.3, "nb-star")
      + body(n, quill, "p") + ln("M42.6 5 23.4 33.5M29 15l4 2M27 20l4.5 1.5M25.5 25l4 1", "nb-ink-t")
      + tw(40.5, 38.5, 2.4), clip(n, "k", page));
  };
  // Board: a dark glass board with a nebula inside, three bright cards pinned on it
  I.board = (n) => {
    const pane = rrect(4, 8, 40, 32, 6);
    return build(n, fill(n, pane, "d") + gas(n, 33, 33, 14, 8, -15, "v", "k") + gas(n, 11, 14, 9, 6, -20, "g", "k") + rim(n, pane)
      + `<g transform="rotate(-6 16 18.5)">${body(n, rrect(9, 13, 14, 11, 2.2), "c")}</g>`
      + `<g transform="rotate(5 32 20)">${body(n, rrect(25, 15, 14, 10, 2.2), "p")}</g>`
      + `<g transform="rotate(-2 23 32)">${body(n, rrect(12, 28, 22, 8, 2.2), "b")}</g>`
      + dot(32, 15.4, 1.9, "nb-star") + tw(42, 5, 2.4), clip(n, "k", pane));
  };
  // Index: a constellation drawn over a soft cloud of gas, its brightest star twinkling
  I.index = (n) => build(n, gas(n, 24, 24, 20, 13, -14, "v") + gas(n, 20, 23, 10, 7, -14, "g")
    + ln("M9 31l9-9 7 3.5 7-11.5 8 3M18 22l-3-10M25 25.5l4 11", "nb-ln-t")
    + orb(n, 18, 22, 2.7, "p") + dot(9, 31, 1.8, "nb-star") + dot(25, 25.5, 1.7, "nb-star") + dot(40, 17, 1.6, "nb-star")
    + dot(15, 12, 1.5, "nb-star") + dot(29, 36.5, 1.7, "nb-star") + tw(32, 14, 4.4) + dot(42, 40, .8));
  // Quests: a comet's trail of gas rising to a little flag
  I.quests = (n) => build(n, gas(n, 29.5, 29.2, 8.5, 8.5, 0, "g")
    + `<path d="M5 41.8C13 36.4 20.4 31.4 26.4 26L31.8 32.4C24.4 33.6 14.4 37.2 5 41.8z" fill="url(#nb-${n}-t)"/>`
    + orb(n, 29.5, 29.2, 4.8) + ln("M37.5 32V7", "nb-ln nb-pole") + body(n, "M37.5 7.2l8 3.7-8 3.7z", "c")
    + dot(13, 36.6, 1, "nb-star") + tw(10, 9, 3) + dot(24, 8, .8),
  `<linearGradient id="nb-${n}-t" gradientUnits="userSpaceOnUse" x1="5" y1="42" x2="30" y2="29">${stops([[0, "gas0"], [.5, "gas2"], [1, "pale"]])}</linearGradient>`);
  // Missions: a rocket of nebula glass, its flame warm and its exhaust a soft cloud
  I.missions = (n) => {
    const hull = "M37.5 5.5c3.6-.9 6 1.5 5 5.1L29.6 31.3 16.7 18.4z";
    return build(n, gas(n, 12, 36, 10, 6, -45, "g")
      + fill(n, "M14.5 31c-3.4 1.2-6.6 5.4-8 11 5.6-1.4 9.8-4.6 11-8z", "w") + `<path d="M12.5 33c-1.6.8-3 2.8-3.6 5.6 2.8-.6 4.8-2 5.6-3.6z" class="nb-star"/>`
      + `<path d="M18 18.5l-7.5 1-4.5 5.5 9 .8zM29.5 30l-1 7.5-5.5 4.5-.8-9z" class="nb-fin"/>`
      + body(n, hull) + fill(n, "M37.5 5.5c3.6-.9 6 1.5 5 5.1l-4 4-5.1-5.1z", "c")
      + dot(31, 17, 3.7, "nb-port") + orb(n, 31, 17, 2.2, "p") + tw(9, 9, 3) + dot(42, 40, .9) + dot(21, 6, .8));
  };
  // Lossless: a record of dark glass with a nebula in its grooves, sound rippling out both sides
  I.lossless = (n) => {
    const disc = circ(24, 24, 12.5);
    return build(n, fill(n, disc, "d") + gas(n, 19, 19, 9, 5, -38, "g", "k") + gas(n, 29.5, 29.5, 8, 4.5, -38, "v", "k") + rim(n, disc)
      + dot(24, 24, 9.6, "nb-groove") + dot(24, 24, 7.2, "nb-groove") + orb(n, 24, 24, 4) + dot(24, 24, .9, "nb-hole")
      + ln("M36.64 13.39A16.5 16.5 0 0 1 36.64 34.61M11.36 34.61A16.5 16.5 0 0 1 11.36 13.39", "nb-ln nb-wave")
      + ln("M39.7 10.82A20.5 20.5 0 0 1 39.7 37.18M8.3 37.18A20.5 20.5 0 0 1 8.3 10.82", "nb-ln-t nb-wave2")
      + tw(7, 6.5, 2.8) + dot(42, 42, .8), clip(n, "k", disc));
  };
  // Visualizer: a spiral galaxy, two arms of gas round a bright core
  I.visualizer = (n) => {
    const arm = "M24 24c2.6 0 3.6 2.6 1.9 4.4-2.5 2.6-7.3 1.2-8.2-2.8-1.3-5.6 4-10 9.6-9.4 7 .8 10.8 7.4 9 13.8-2 7.6-10.4 11-17.5 8.6";
    return build(n, gas(n, 24, 24, 20, 15, -28, "v") + ln(arm, "nb-arm-w") + ln(arm, "nb-arm")
      + `<g transform="rotate(180 24 24)">${ln(arm, "nb-arm-w nb-arm-w2")}${ln(arm, "nb-arm nb-arm2")}</g>`
      + gas(n, 24, 24, 7.5, 7.5, 0, "g") + orb(n, 24, 24, 3.4, "p") + tw(41, 8, 2.8) + dot(7, 40, .9));
  };
  // Console: a dark glass screen with a nebula in its corner, a prompt and a cursor
  I.console = (n) => {
    const pane = rrect(4, 9, 40, 30, 7);
    return build(n, fill(n, pane, "d") + gas(n, 35, 33, 13, 8, -20, "v", "k") + gas(n, 10, 13, 8, 5, -20, "g", "k") + rim(n, pane)
      + ln("M13 19.5l7 5-7 5", "nb-ln nb-prompt") + ln("M24.5 30h10.5", "nb-ln nb-cursor") + tw(38.5, 15.5, 2.4), clip(n, "k", pane));
  };
  // Observatory: a dome under a crescent moon, its telescope out of the slit, gas in the sky behind
  I.observatory = (n) => {
    const dome = "M9 34a15 15 0 0 1 30 0z";
    return build(n, gas(n, 27, 20, 16, 9, -18, "v") + fill(n, "M39 4a6.4 6.4 0 1 0 4.6 10.8A7.6 7.6 0 0 1 39 4z", "p")
      + tw(10, 8, 2.8) + dot(22, 6, .9) + dot(30, 11, .7)
      + body(n, dome) + `<path d="M22 19.6h4V34h-4z" class="nb-slit"/>` + body(n, "M24.5 22.5 34 13l2.6 2.6-9.5 9.5z", "c")
      + body(n, "M6 34h36v5.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z", "d") + ln("M6.6 34h34.8", "nb-ln-t nb-sill"));
  };
  // Computer: a screen with a live line on a nebula, on a small stand
  I.computer = (n) => {
    const scr = rrect(9.5, 11.5, 29, 18, 3);
    return build(n, body(n, rrect(6, 8, 36, 25, 5)) + fill(n, scr, "d") + gas(n, 31, 25, 10, 6, -18, "v", "k") + gas(n, 15, 15, 6, 4, -18, "g", "k")
      + ln("M12 22h5l2.5-6 4 10 3-7 2 3h7.5", "nb-ln nb-pulse") + fill(n, "M19.5 33h9l2 5.5h-13z", "c") + ln("M13 40h22", "nb-ln nb-foot")
      + tw(41.5, 4.6, 2.6), clip(n, "k", scr));
  };
  // Invoicer: a page with its lines and a £, a pale folded corner, gas in its lower corner
  I.invoicer = (n) => {
    const page = "M11.5 6h17.5l8.5 8.5v26a3 3 0 0 1-3 3h-20a3 3 0 0 1-3-3z";
    return build(n, fill(n, page) + gas(n, 15, 37, 8, 5, -20, "v", "k") + rim(n, page) + fill(n, "M29 6v6.5a2 2 0 0 0 2 2h6.5z", "c")
      + ln("M16 15h8.5M16 20h15M16 25h15", "nb-ln-s") + ln("M31 31.5a3.6 3.6 0 0 0-6.4 2.2V38m-2.6-3.6h6M22 38h9.5", "nb-ln nb-pound")
      + tw(42.5, 5, 2.6), clip(n, "k", page));
  };
  // The Fixer: an open-ended wrench of pale glass crossing a tilted orbit, a spark beside it. Drawn lying flat with
  // its jaw to the right, then turned so the jaw opens to the top right (so its gradients run top-left to bottom-right)
  I.fixer = (n) => {
    const wrench = "M6.5 -2.6H2.6A2.6 2.6 0 0 0 2.6 2.6H6.5A7 7 0 0 1 -6.5 2.6H-22A2.6 2.6 0 0 1 -22 -2.6H-6.5A7 7 0 0 1 6.5 -2.6z";
    return build(n, half(24, 25, 20, 5.5, -24, false, "nb-orbit-b")
      + `<g transform="translate(31 17) rotate(-45)">${fill(n, wrench, "s")}${rim(n, wrench)}${ln("M-20.5 0H-8", "nb-ink-t")}${dot(-22, 0, 1.1, "nb-hole")}</g>`
      + half(24, 25, 20, 5.5, -24, true, "nb-orbit") + tw(39.5, 34.5, 3.4) + dot(9, 11, .9) + dot(42, 8, .8),
    `<linearGradient id="nb-${n}-s" x1="0" y1="0" x2="0" y2="1">${stops([[0, "pale"], [.45, "lit"], [1, "mid"]])}</linearGradient>`);
  };
  // Manual: an open book, a constellation on one page and a star on the other
  I.manual = (n) => {
    const left = "M24 13C19 10 12 9.5 5.5 10.5v27c6.5-1 13.5-.5 18.5 2.5z", right = "M24 13c5-3 12-3.5 18.5-2.5v27c-6.5-1-13.5-.5-18.5 2.5z";
    return build(n, fill(n, left) + gas(n, 13, 32, 9, 6, -15, "v", "k") + rim(n, left) + body(n, right, "c") + ln("M24 13.4v26.4", "nb-ink")
      + ln("M10 18l5 4 4-2.5 1.5 6M15 22l-2 7", "nb-ln-t") + dot(10, 18, 1.3, "nb-star") + dot(15, 22, 1.4, "nb-star") + dot(19, 19.5, 1.1, "nb-star")
      + dot(20.5, 25.5, 1.1, "nb-star") + dot(13, 29, 1.2, "nb-star") + tw(33.5, 24.5, 4.6, "nb-tw-ink") + tw(42.5, 5, 2.4) + dot(6, 6, .8), clip(n, "k", left));
  };

  const out = {};
  for (const k of Object.keys(I)) out[k] = I[k](k);
  window.NovaTileArt = Object.assign(window.NovaTileArt || {}, { nebula: out });
})();
