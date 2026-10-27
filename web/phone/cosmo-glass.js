// Cosmo Glass's sheen (cosmo-glass.css): it moves only when touched, then rests (the user, 27 Oct 2026; rule 2e
// "still when idle": no timers, no animation, nothing running between touches).
//   - a tap: the sheen sweeps across what was pressed and the glass lights under the finger (.cg-tap, ~1 s);
//   - scrolling: once it stops, every sheen glides a little the way it went (--cg-x on <html>);
//   - tilting (Android phones, which allow it without asking): the sheens follow the phone, only for a clear
//     tilt (6° or more) and at most twice a second. iPhones ask before letting a page see the tilt, so there
//     the sheen follows taps and scrolling only.
// The battery saver (html.nova-saver) keeps it still: no sweeps, no gliding, no tilt.
//   window.NovaCosmoGlass = { rest(x) }
(() => {
  "use strict";
  if (window.NovaCosmoGlass) return;
  const root = document.documentElement;
  const PIECES = ".card, .list, .sum, .empty, .btn:not(.quiet), .chip, .top .icon-btn, .nt, .switch";
  const still = () => root.classList.contains("nova-saver");
  let x = 34;
  const rest = (v) => {
    const next = Math.max(14, Math.min(58, v));
    if (Math.abs(next - x) < 0.5) return;
    x = next;
    root.style.setProperty("--cg-x", x.toFixed(1) + "%");
  };

  // ---- a tap ----
  const lit = new Map();
  addEventListener("pointerdown", (e) => {
    if (still() || !e.isPrimary) return;
    const el = e.target instanceof Element ? e.target.closest(PIECES) : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--cg-px", Math.round(e.clientX - r.left) + "px");
    el.style.setProperty("--cg-py", Math.round(e.clientY - r.top) + "px");
    clearTimeout(lit.get(el));
    if (el.classList.contains("cg-tap")) {
      // pressed again before it settled: start the sweep over on the next frame
      el.classList.remove("cg-tap");
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("cg-tap")));
    } else el.classList.add("cg-tap");
    lit.set(el, setTimeout(() => { el.classList.remove("cg-tap"); lit.delete(el); }, 1000));
  }, { passive: true, capture: true });

  // ---- scrolling: the sheen glides once the scrolling stops ----
  let moved = 0, lastTop = new WeakMap(), quiet = 0;
  addEventListener("scroll", (e) => {
    if (still()) return;
    const t = e.target === document ? document.scrollingElement : e.target;
    if (!(t instanceof Element)) return;
    const top = t.scrollTop, before = lastTop.has(t) ? lastTop.get(t) : top;
    lastTop.set(t, top);
    moved += top - before;
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      // a screenful down moves the light about a fifth of the way across; it drifts back the other way at the edges
      const step = Math.max(-12, Math.min(12, moved / 40));
      moved = 0;
      rest(x + step <= 14 || x + step >= 58 ? x - step : x + step);
    }, 140);
  }, { passive: true, capture: true });

  // ---- tilting (Android) ----
  const askFirst = typeof window.DeviceOrientationEvent === "function" && typeof DeviceOrientationEvent.requestPermission === "function";
  let lastTilt = 0;
  function onTilt(e) {
    if (still() || e.gamma == null) return;
    const now = Date.now();
    if (now - lastTilt < 500) return;
    const target = 36 + Math.max(-30, Math.min(30, e.gamma)) * 0.6;
    if (Math.abs(target - x) < 3.6) return; // about 6° of tilt
    lastTilt = now;
    rest(target);
  }
  const tiltOn = () => { if (!askFirst && "DeviceOrientationEvent" in window && !still()) addEventListener("deviceorientation", onTilt, { passive: true }); };
  const tiltOff = () => removeEventListener("deviceorientation", onTilt);
  // only while Nova Phone is on screen (the phone's motion sensor rests otherwise)
  document.addEventListener("visibilitychange", () => (document.hidden ? tiltOff() : tiltOn()));
  if (!document.hidden) tiltOn();

  window.NovaCosmoGlass = { rest };
})();
