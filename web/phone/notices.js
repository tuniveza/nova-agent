// Nova Phone: the always-on piece (small, loaded with the page; the rest of Agent loads only when it's opened).
// (Quest reminders, their cards with Done, +15 min and Start, and the live line to Nova Agent's quests,
// /quests/events, are gone since 22 Nov 2026: the user, "board, quest and note entirely remove them".)
//   - A notification tapped while Nova Phone is open (the service worker's "nova-open"): that place, here.
//     "nova-push": the screen in view is brought up to date.
//   - N.place(address): a Nova Desk address (/invoicer/?invoice=32, /portal/?view=campaigns&campaign=5 …) as the
//     Nova Phone place (#money/invoice/32, #outreach/campaign/5 …), or null for one that isn't a place here.
//   - N.agentSay(text) and the address #agent?say=<text>: Agent opens with the text in its box (never sent by
//     itself). N.takeSay() hands it to Agent once.
//   - N.chime(kind): Nova's calm chime (Web Audio, made on the first tap; off with the sound setting "nova-sfx").
(() => {
  "use strict";
  function start() {
    const N = window.NovaPhone;
    if (!N || N.notices) return;

    // ---- Nova Desk's addresses, as places in Nova Phone ----
    const DESK = /^\/(portal|invoicer|calendar|notes|quests|board|app|fixer|computer|observatory|console|visualizer|lossless|agent|phone|contracts)(\/|$)/;
    function place(address) {
      const s = String(address || "").trim();
      if (!s) return null;
      if (s.startsWith("#")) return s;
      let u;
      try { u = new URL(s, location.origin); } catch (e) { return null; }
      let p = u.pathname;
      if (!DESK.test(p)) return null;
      if (u.origin !== location.origin && !/^https?:$/.test(u.protocol)) return null;
      // (Nova Bot's own addresses, /app/…, are Portal's)
      if (p === "/app" || (p.startsWith("/app/") && !p.startsWith("/app/memory"))) p = `/portal/${p.slice(5).replace(/^\//, "")}`;
      const q = u.searchParams, id = (k) => encodeURIComponent(q.get(k) || "");
      if (p.startsWith("/phone")) return u.hash || "#today";
      // (any Invoicer address, job and all: Money reads Desk's own ?invoice=&do=… form)
      if (p.startsWith("/invoicer")) return `#money/${u.search}`;
      // (Contracts: Desk's /contracts/#<id>?stage=… is the Contract tile's #contracts/<id>, on the same stage)
      if (p.startsWith("/contracts")) { const h = u.hash.slice(1), id = h.split("?")[0], st = new URLSearchParams(h.split("?")[1] || "").get("stage"); return /^\d{1,12}$/.test(id) ? `#contracts/${id}${st ? `?tab=${encodeURIComponent(st)}` : ""}` : "#contracts"; }
      // (Quests, Notes, Board and the Calendar app aren't in Nova Phone since 22 Nov 2026: a quest, the Agent's chat,
      // where Nova Agent is asked about it; the calendar on Portal's Today; Notes and Board, Alerts, where what came in is)
      if (p.startsWith("/calendar")) return "#today";
      if (p.startsWith("/quests")) return "#agent";
      if (p.startsWith("/notes") || p.startsWith("/board")) return "#inbox/alerts";
      if (p.startsWith("/app/memory")) return "#index";
      // (the Fixer isn't in Nova Phone since 28 Oct 2026: its one switch, Auto-fix, is in Settings)
      if (p.startsWith("/fixer")) return "#settings";
      for (const k of ["computer", "observatory", "console", "visualizer", "lossless"]) if (p.startsWith(`/${k}`)) return `#${k}`;
      if (p.startsWith("/agent")) {
        const open = q.get("open");
        if (open === "manual") return "#help";
        if (open && open !== "pane:chat") return place(open) || "#agent";
        return "#agent";
      }
      // Portal: an invite link (its own sign-up screen), then its views
      if (q.get("invite")) return `#join/${id("invite")}`;
      const v = q.get("view") || u.hash.slice(1).split(/[/?&]/)[0] || "";
      if (v === "enquiries" || v === "inbox") return q.get("enquiry") ? `#inbox/enquiry/${id("enquiry")}` : "#inbox";
      if (u.hash === "#nova") return "#inbox/alerts";
      if (v === "conversations" || v === "chats") return q.get("chat") ? `#inbox/chat/${id("chat")}` : "#inbox/chats";
      if (v === "approvals") return q.get("action") ? `#inbox/approvals/${id("action")}` : "#inbox/approvals";
      if (v === "alerts") return "#inbox/alerts";
      if (v === "campaigns") return q.get("campaign") ? `#outreach/campaign/${id("campaign")}` : q.get("outreach") ? `#outreach/one/${id("outreach")}` : "#outreach";
      if (v === "social") return q.get("post") ? `#outreach/social/${id("post")}` : "#outreach/social";
      if (v === "funnel") return "#outreach/funnel";
      if (v === "outreach") return "#outreach";
      if (v === "clients") return q.get("client") ? `#clients/${id("client")}` : "#clients";
      if (v === "money" || v === "invoices") return q.get("invoice") ? `#money/invoice/${id("invoice")}` : "#money";
      if (v === "quests" || v === "missions") return "#agent";
      if (v === "manage") return "#crew";
      if (v === "google") return "#google";
      // (Test stuff isn't in Nova Phone since 28 Oct 2026: Desk's link to it opens the admin places)
      if (v === "tests") return "#more/admin";
      if (v === "profile" || v === "you") return "#you";
      return "#today";
    }

    // ---- A message to start from, in Agent's box (#agent?say=…, N.agentSay) ----
    let pendingSay = "";
    function readSay() {
      const m = location.hash.match(/^#agent\?(?:[^#]*&)?say=([^&]*)/);
      if (!m) return false;
      try { pendingSay = decodeURIComponent(m[1].replace(/\+/g, " ")).slice(0, 4000); } catch (e) { pendingSay = m[1]; }
      history.replaceState(history.state, "", "#agent");
      return true;
    }
    function agentSay(text) {
      pendingSay = String(text || "").slice(0, 4000);
      if (location.hash === "#agent") N.show(); else location.hash = "#agent";
    }
    const takeSay = () => { readSay(); const t = pendingSay; pendingSay = ""; return t; };
    // (a link to #agent?say=… anywhere: the same, without the address ever showing the words)
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest('a[href^="#agent?"]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey) return;
      const m = a.getAttribute("href").match(/[?&]say=([^&]*)/);
      if (!m) return;
      e.preventDefault();
      try { agentSay(decodeURIComponent(m[1].replace(/\+/g, " "))); } catch (err) { agentSay(m[1]); }
    }, true);
    addEventListener("hashchange", () => { if (readSay()) N.show(); });
    if (readSay()) N.show();

    // ---- The chime: calm, quiet and warm, never quite the same twice (the user: no bright, chatty sounds) ----
    // In D lydian, the key of Nova's music: soft sines that swell in and fade slowly, through a gentle low-pass,
    // the loudest moment well under −24 dB. One or two notes, spaced slowly; a chord blooms rather than runs.
    const D4 = 293.66, FS4 = 369.99, A4 = 440;
    const CHIMES = {
      message: [[0, A4], [0, D4, 0.5]],
      done: [[0, D4], [0, FS4, 0.8], [0.34, A4, 0.6]],
    };
    const AC = window.AudioContext || window.webkitAudioContext;
    let ctx = null, out = null, sleep = 0, lastAt = 0;
    const soundOn = () => { try { return localStorage.getItem("nova-sfx") !== "off"; } catch (e) { return true; } };
    function wake() {
      if (!AC) return null;
      if (!ctx) {
        try {
          ctx = new AC();
          const lp = ctx.createBiquadFilter();
          lp.type = "lowpass"; lp.frequency.value = 1700; lp.Q.value = 0.4;
          out = ctx.createGain();
          out.gain.value = 0.04;
          out.connect(lp); lp.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      // (asleep again 10 s after the last sound: a running sound maker keeps the phone's audio awake in silence)
      clearTimeout(sleep);
      sleep = setTimeout(() => { if (ctx && ctx.state === "running") ctx.suspend().catch(() => {}); }, 10000);
      return ctx;
    }
    // (phones allow sound only after a tap: the sound maker is made on the first one, with the sound on)
    const unlock = () => {
      if (ctx || !soundOn()) return;
      if (wake()) {
        try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {}
        removeEventListener("pointerdown", unlock, true);
      }
    };
    addEventListener("pointerdown", unlock, { capture: true, passive: true });
    function chime(kind) {
      if (!soundOn() || document.hidden) return;
      const now = Date.now();
      // (sparse: never two within 1.5 s)
      if (now - lastAt < 1500) return;
      const c = wake();
      if (!c || c.state === "closed") return;
      lastAt = now;
      const notes = CHIMES[kind] || CHIMES.message;
      const t0 = c.currentTime + 0.05;
      const drift = 1 + (Math.random() - 0.5) * 0.004; // (a hair different each time)
      const spread = 0.9 + Math.random() * 0.25;
      for (const [at, f, loud = 1] of notes) {
        const t = t0 + at * spread;
        const o = c.createOscillator(), g = c.createGain();
        o.type = "sine";
        o.frequency.value = f * drift;
        o.connect(g); g.connect(out);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.6 * loud, t + 0.09 + Math.random() * 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
        o.start(t); o.stop(t + 2.3);
      }
    }

    // ---- The service worker: a notification tapped, or one arriving, while Nova Phone is open ----
    const typing = () => !!document.querySelector("input:focus, textarea:focus, [contenteditable]:focus, form.dirty, dialog[open]");
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => {
      const d = e.data || {};
      if (d.type === "nova-open") { const to = place(d.url) || "#inbox/alerts"; if (location.hash !== to) location.hash = to; else N.show(); }
      else if (d.type === "nova-push") { if (!typing()) N.show(); }
    });

    N.place = place;
    N.agentSay = agentSay;
    N.takeSay = takeSay;
    N.chime = chime;
    // (here: inbox.js and Agent know this piece is loaded; inbox.js leaves taps on notifications to it)
    N.notices = {};
  }
  if (window.NovaPhone) start(); else addEventListener("DOMContentLoaded", start, { once: true });
})();
