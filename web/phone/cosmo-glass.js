// Cosmo Glass's answer to a touch (cosmo-glass.css): the glass lights under the finger and the sheen brightens,
// then both fade (.cg-tap, 0.7 s). Only opacity animates, so a tap never repaints the page; nothing runs between
// touches (rule 2e "still when idle"). (The first version also slid every sheen when scrolling or tilting the
// phone, and the tapped one across: that repainted every pane and lagged, the user, 27 Oct 2026.)
// The battery saver (html.nova-saver) keeps it still.
//   window.NovaCosmoGlass = { list(), get(), set(id), name(id) }  the glass to choose (Settings → Look → Glass)
//     and { textures(), getTex(), setTex(id), texName(id) }  the Nova tiles' texture
//     and { combos(), getCombo(), setCombo(id), comboName(id) }  the named glass + texture pairs Settings offers
//     and { icons(), getIcons(), setIcons(id), iconName(id), iconOptions(), iconOpts(), setIconOpts({pal, light, form}) }  the tiles' icons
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
  // The Nova tiles' glass (Settings → Look → Glass; the tiles only): Cosmo, or one of the user's picks from the Glass Wall (27 Oct
  // 2026; Cathedral taken out the same day, the user: "cathedral is terrible"). Saved on this phone as "nova-glass";
  // look.js puts it on the page before the first frame.
  const GLASS = [
    { id: "cosmo", name: "Cosmo", tag: "Clear nebula glass" },
    { id: "glossy", name: "Glossy", tag: "A soft bubble of light on top" },
    { id: "graphite", name: "Graphite", tag: "Grey, quiet tiles" },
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
  // The Nova tiles' texture (Settings → Look → Texture; the tiles only): none, Meteor or Tektite (the user's picks, 27 Oct 2026: they
  // liked them with Cosmo; the other eight were taken out). Saved on
  // this phone as "nova-tex"; look.js puts it on the page before the first frame.
  const TEX = [
    { id: "none", name: "None", tag: "Clear glass" },
    { id: "meteor", name: "Meteor", tag: "Meteorite iron crosshatch", px: 48 },
    { id: "tektite", name: "Tektite", tag: "Impact glass with soft dimples", px: 32 },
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
  // Each finish's own font for the tiles' names (cosmo-glass.css), fetched only when that finish is chosen
  const FONTS = { ironfall: "Rajdhani:wght@700", impact: "Exo+2:wght@700", moonrock: "Chakra+Petch:wght@700", halo: "Comfortaa:wght@700" };
  const fetched = new Set();
  function fontFor(id) {
    const f = FONTS[id];
    if (!f || fetched.has(f)) return;
    fetched.add(f);
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${f}&display=swap`;
    document.head.append(l);
  }
  // The tiles' icons (Settings → Look → Icons; the user, 27 Oct 2026, kept four from the icon-styles page: "original is
  // lovely", Medallion "and its variations", Space age "awesome in all its variations", Glyph with "a more fitting
  // backdrop"): Original is tiles.js's own drawings; the others are icons-<set>.js (+ .css), fetched only when chosen.
  // Each has its own font for the tiles' names (the user: "one different for each theme that fits properly"; Original
  // keeps the finish's). With them, optional changes: the icons' colouring, light and form (cosmo-glass.css), or "As
  // the finish".
  // Saved on this phone ("nova-icons", "nova-icon-pal", "nova-icon-light", "nova-icon-form"); look.js puts them on the
  // page before the first frame.
  const ICONS = [
    { id: "original", name: "Original", tag: "The drawings Nova has always had" },
    { id: "medallion", name: "Medallion", tag: "The same coin for every place", css: false, font: "Russo+One" },
    { id: "spaceage", name: "Space age", tag: "1960s space-age prints", css: true, font: "Righteous" },
    { id: "glyph", name: "Glyph", tag: "Bold rounded shapes on a smooth face", css: true, font: "Fredoka:wght@600" },
  ];
  const ICON_PAL = ["As the finish", "Tinted", "Soft", "White", "Tonal", "Pearl", "Gold", "Silver", "Inlay", "Duotone", "Pastel"];
  const ICON_LIGHT = ["As the finish", "Fine shadow", "Flat", "Soft drop", "Engraved", "Floating", "Rim light", "Inner glow", "Halo"];
  const ICON_FORM = ["Solid", "Line"];
  const knownIcons = (id) => ICONS.some((i) => i.id === id);
  const getIcons = () => (knownIcons(root.dataset.icons) ? root.dataset.icons : "original");
  const keepOpt = (attr, key, v) => { if (v) root.dataset[attr] = v; else delete root.dataset[attr]; try { v ? localStorage.setItem(key, v) : localStorage.removeItem(key); } catch (err) {} };
  const iconOpts = () => ({ pal: Number(root.dataset.iconPal || 0), light: Number(root.dataset.iconLight || 0), form: root.dataset.iconForm === "line" ? 1 : 0 });
  function setIconOpts({ pal, light, form } = {}) {
    if (pal !== undefined) keepOpt("iconPal", "nova-icon-pal", pal > 0 && pal < ICON_PAL.length ? String(pal) : "");
    if (light !== undefined) keepOpt("iconLight", "nova-icon-light", light > 0 && light < ICON_LIGHT.length ? String(light) : "");
    if (form !== undefined) keepOpt("iconForm", "nova-icon-form", form === 1 ? "line" : "");
    return iconOpts();
  }
  const artFiles = new Map();
  const own = new WeakMap();
  function paintArt() {
    const id = getIcons(), set = id !== "original" && window.NovaTileArt ? window.NovaTileArt[id] : null;
    for (const p of document.querySelectorAll(".nt > .pico[data-p]")) {
      const svg = p.querySelector("svg");
      if (!svg) continue;
      if (!own.has(svg)) own.set(svg, svg.innerHTML);
      const want = set && set[p.dataset.p] ? id : "";
      if ((svg.dataset.art || "") === want) continue;
      svg.innerHTML = want ? set[p.dataset.p] : own.get(svg);
      if (want) svg.dataset.art = want; else delete svg.dataset.art;
    }
  }
  function artFor(id) {
    const def = ICONS.find((i) => i.id === id);
    if (!def || id === "original") return paintArt();
    if (!artFiles.has(id)) {
      artFiles.set(id, new Promise((done) => {
        if (def.css) {
          const css = document.createElement("link");
          css.rel = "stylesheet";
          css.href = `/phone/icons-${id}.css`;
          document.head.append(css);
        }
        if (def.font) {
          const f = document.createElement("link");
          f.rel = "stylesheet";
          f.href = `https://fonts.googleapis.com/css2?family=${def.font}&display=swap`;
          document.head.append(f);
        }
        const js = document.createElement("script");
        js.src = `/phone/icons-${id}.js`;
        js.onload = js.onerror = done;
        document.head.append(js);
      }));
    }
    artFiles.get(id).then(paintArt);
  }
  function setIcons(id) {
    if (!knownIcons(id)) id = "original";
    keepOpt("icons", "nova-icons", id === "original" ? "" : id);
    artFor(id);
    return id;
  }
  if (root.dataset.icons && !knownIcons(root.dataset.icons)) setIcons("original");
  // (the tiles are drawn by the shell, after this file: paint them once they're there, and again if the bar is
  // drawn anew; only the bar is watched)
  function watchBar() {
    const bar = document.querySelector(".app > .tabs");
    if (!bar) return void setTimeout(watchBar, 300);
    artFor(getIcons());
    new MutationObserver(() => { if (getIcons() !== "original" || document.querySelector(".nt > .pico svg[data-art]")) paintArt(); }).observe(bar, { childList: true, subtree: true });
  }
  // The combinations the user liked, each with its own name (27 Oct 2026: "give those combinations fitting names
  // too"): what Settings offers, one tap each. Ironfall is kept under Legacy ("move the ironfall texture to a legacy
  // section ... get rid of it from the main themes"). A glass and texture that aren't one of them go back to Nebula.
  const COMBOS = [
    { id: "nebula", name: "Nebula", tag: "Cosmo glass, clear", glass: "cosmo", tex: "none" },
    { id: "ironfall", name: "Ironfall", tag: "Cosmo glass with meteorite iron", glass: "cosmo", tex: "meteor", legacy: true },
    { id: "impact", name: "Impact", tag: "Cosmo glass with tektite, impact glass", glass: "cosmo", tex: "tektite" },
    { id: "moonrock", name: "Moonrock", tag: "Graphite glass with tektite", glass: "graphite", tex: "tektite" },
    { id: "halo", name: "Halo", tag: "A soft gloss of light", glass: "glossy", tex: "none" },
  ];
  const getCombo = () => (COMBOS.find((c) => c.glass === get() && c.tex === getTex()) || COMBOS[0]).id;
  function setCombo(id) {
    const c = COMBOS.find((x) => x.id === id) || COMBOS[0];
    set(c.glass);
    setTex(c.tex);
    fontFor(c.id);
    return c.id;
  }
  if (!COMBOS.some((c) => c.glass === get() && c.tex === getTex())) setCombo("nebula");
  fontFor(getCombo());
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", watchBar, { once: true }); else watchBar();
  window.NovaCosmoGlass = {
    list: () => GLASS.slice(), get, set, name: (id) => (GLASS.find((g) => g.id === id) || GLASS[0]).name,
    textures: () => TEX.slice(), getTex, setTex, texName: (id) => (TEX.find((t) => t.id === id) || TEX[0]).name,
    combos: () => COMBOS.slice(), getCombo, setCombo, comboName: (id) => (COMBOS.find((c) => c.id === id) || COMBOS[0]).name,
    icons: () => ICONS.slice(), getIcons, setIcons, iconName: (id) => (ICONS.find((i) => i.id === id) || ICONS[0]).name,
    iconOptions: () => ({ pal: ICON_PAL.slice(), light: ICON_LIGHT.slice(), form: ICON_FORM.slice() }), iconOpts, setIconOpts,
  };
})();
