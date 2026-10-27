// Cosmo Glass's answer to a touch (cosmo-glass.css): the glass lights under the finger and the sheen brightens,
// then both fade (.cg-tap, 0.7 s). Only opacity animates, so a tap never repaints the page; nothing runs between
// touches (rule 2e "still when idle"). (The first version also slid every sheen when scrolling or tilting the
// phone, and the tapped one across: that repainted every pane and lagged, the user, 27 Oct 2026.)
// The battery saver (html.nova-saver) keeps it still.
//   window.NovaCosmoGlass = {}
(() => {
  "use strict";
  if (window.NovaCosmoGlass) return;
  const root = document.documentElement;
  const PIECES = ".card, .list, .sum, .empty, .btn:not(.quiet), .chip, .top .icon-btn, .nt, .switch";
  const lit = new Map();
  addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || root.classList.contains("nova-saver")) return;
    const el = e.target instanceof Element ? e.target.closest(PIECES) : null;
    if (!el) return;
    // (where the finger is in it: straight from the event when it landed on the piece itself, so a tap doesn't
    // make the browser work out the page's layout first)
    let x = e.offsetX, y = e.offsetY;
    if (e.target !== el) { const r = el.getBoundingClientRect(); x = e.clientX - r.left; y = e.clientY - r.top; }
    el.style.setProperty("--cg-px", Math.round(x) + "px");
    el.style.setProperty("--cg-py", Math.round(y) + "px");
    clearTimeout(lit.get(el));
    if (el.classList.contains("cg-tap")) {
      // pressed again before it faded: start again on the next frame
      el.classList.remove("cg-tap");
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("cg-tap")));
    } else el.classList.add("cg-tap");
    lit.set(el, setTimeout(() => { el.classList.remove("cg-tap"); lit.delete(el); }, 750));
  }, { passive: true, capture: true });
  window.NovaCosmoGlass = {};
})();
