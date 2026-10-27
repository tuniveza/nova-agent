// Cosmo Glass's answer to a touch (cosmo-glass.css): the glass lights under the finger and the sheen brightens,
// then both fade (.cg-tap, 0.7 s). Only opacity animates, so a tap never repaints the page; nothing runs between
// touches (rule 2e "still when idle"). (The first version also slid every sheen when scrolling or tilting the
// phone, and the tapped one across: that repainted every pane and lagged, the user, 27 Oct 2026.)
// The battery saver (html.nova-saver) keeps it still.
//   window.NovaCosmoGlass = { list(), get(), set(id), name(id) }  the glass to choose (Settings → Look → Glass)
//     and { textures(), getTex(), setTex(id), texName(id) }  the texture to choose (Settings → Look → Texture)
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
  // The glass to choose (Settings → Look → Glass): Cosmo, or one of the user's picks from the Glass Wall (27 Oct
  // 2026; Cathedral taken out the same day, the user: "cathedral is terrible"). Saved on this phone as "nova-glass";
  // look.js puts it on the page before the first frame.
  const GLASS = [
    { id: "cosmo", name: "Cosmo", tag: "Clear nebula glass" },
    { id: "graphite", name: "Graphite", tag: "Dark grey, muted" },
    { id: "volcanic", name: "Volcanic", tag: "Black, heat from below" },
    { id: "glossy", name: "Glossy", tag: "A bubble of light on top" },
    { id: "oil", name: "Oil slick", tag: "Violet, teal and amber" },
  ];
  const known = (id) => GLASS.some((g) => g.id === id);
  const get = () => (known(root.dataset.glass) ? root.dataset.glass : "cosmo");
  function set(id) {
    if (!known(id)) id = "cosmo";
    if (id === "cosmo") delete root.dataset.glass; else root.dataset.glass = id;
    try { if (id === "cosmo") localStorage.removeItem("nova-glass"); else localStorage.setItem("nova-glass", id); } catch (err) {}
    return id;
  }
  if (root.dataset.glass && !known(root.dataset.glass)) set("cosmo");
  // The texture to choose (Settings → Look → Texture): none, or one of the user's 10 picks (27 Oct 2026). Saved on
  // this phone as "nova-tex"; look.js puts it on the page before the first frame.
  const TEX = [
    { id: "none", name: "None", tag: "Clear glass" },
    { id: "darkweave", name: "Darkweave", tag: "Woven dark-matter fibre", px: 6 },
    { id: "planck", name: "Planck", tag: "The finest weave there is", px: 3 },
    { id: "pulsar", name: "Pulsar", tag: "Tiny overlapping scales", px: 4 },
    { id: "neutron", name: "Neutron", tag: "Neutron-star crust: tiny packed lumps", px: 4 },
    { id: "orbit", name: "Orbit", tag: "An even diagonal twill", px: 6 },
    { id: "meteor", name: "Meteor", tag: "Meteorite iron crosshatch", px: 48 },
    { id: "asteroid", name: "Asteroid", tag: "Small tilted rock flakes", px: 32 },
    { id: "tektite", name: "Tektite", tag: "Impact glass with soft dimples", px: 32 },
    { id: "binary", name: "Binary", tag: "Paired atoms of two sizes", px: 4 },
    { id: "magnetar", name: "Magnetar", tag: "A honeycomb of two atom sizes", px: 6 },
  ];
  const knownTex = (id) => TEX.some((t) => t.id === id);
  const getTex = () => (knownTex(root.dataset.tex) ? root.dataset.tex : "none");
  function setTex(id) {
    if (!knownTex(id)) id = "none";
    if (id === "none") delete root.dataset.tex; else root.dataset.tex = id;
    try { if (id === "none") localStorage.removeItem("nova-tex"); else localStorage.setItem("nova-tex", id); } catch (err) {}
    return id;
  }
  if (root.dataset.tex && !knownTex(root.dataset.tex)) setTex("none");
  window.NovaCosmoGlass = {
    list: () => GLASS.slice(), get, set, name: (id) => (GLASS.find((g) => g.id === id) || GLASS[0]).name,
    textures: () => TEX.slice(), getTex, setTex, texName: (id) => (TEX.find((t) => t.id === id) || TEX[0]).name,
  };
})();
