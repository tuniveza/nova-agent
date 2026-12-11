// Nova Phone: Agent. Talking to Nova Agent (one conversation per person, kept by Nova Agent on the
// studio's PC, the same as on the computer), and what it runs for you:
//   Chat       the conversation, one question and its answer a page (or All); as you type, what the message will
//              become (a Calendar card, a look at the bookings, a question…) and the details picked out; under
//              each reply what Nova Agent did, each opening its place here, and cards to act on: files it wrote, a
//              reply it drafted (Approve & send), a booking change (Approve, Edit, Reject), an email campaign or a
//              one-to-one email
//   Files      what Nova Agent wrote: read it here (Markdown, tables, JSON, web pages), save, copy
// (The Plan and Rhythm tabs, Quests' day plan and its planner's settings, are gone since 22 Nov 2026: the user,
// "board, quest and note entirely remove them". Their old addresses open the chat.)
// When the studio's PC is off, Agent says so and looks again every 20 s; the rest of the app still works.
// Other places start a message here with #agent?say=<text> or NovaPhone.agentSay(text) (never sent by itself).
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, row, list, field, empty, api, post, toast, confirm, form: sheetForm, busy, ago } = N;
  const HDR = { "X-Nova-Visualizer": "1" };
  const act = (path, body) => post(path, body, HDR).then((r) => { if (r && r.ok === false) throw Object.assign(new Error(r.message || "That didn't work."), { data: r }); return r; });
  const isOff = (err) => err && (err.status === 503 || err.status === 502 || err.data?.pcOffline);
  const typing = () => !!document.querySelector("#page input:focus, #page textarea:focus, #page form.dirty, dialog[open]");
  const PARTS = [["chat", "Chat"], ["files", "Files"]];
  const partTabs = (on) => `<div class="seg agent-tabs">${PARTS.map(([p, l]) => `<a class="seg-a" href="#agent${p === "chat" ? "" : `/${p}`}" aria-selected="${p === on}">${l}</a>`).join("")}</div>`;
  const pcOff = () => `<div class="empty">${icon("globe")}<b>Nova Agent's computer is off</b><span>Agent and its files live on the studio's computer. Everything else here still works. This looks again every 20 seconds and comes back by itself.</span><button type="button" class="btn" data-again>${icon("refresh")} Try again</button></div>`;
  const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  // (a reply: Nova Phone's own sounds when they're loaded, sound.js; else the calm chime, notices.js)
  const chime = (k) => (N.sound ? N.sound(k) : N.chime && N.chime(k));

  // The always-on piece (Nova Desk's addresses as places, the chime, #agent?say=): loaded with the page, or now
  const noticesReady = N.notices ? Promise.resolve() : new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "notices.js";
    s.onload = s.onerror = () => resolve();
    document.head.append(s);
  });
  const place = (u) => (N.place ? N.place(u) : null);
  const say = (text) => (N.agentSay ? N.agentSay(text) : ((pendingSay = String(text || "")), location.hash === "#agent" ? N.show() : (location.hash = "#agent")));
  let pendingSay = "";

  // ---- Words ----
  // A reply: paragraphs, numbered and bulleted lists, headings, **bold**, *italics*, `code` and links
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, "$1<em>$2</em>").replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  function md(text) {
    const out = [];
    let open = null;
    for (const raw of String(text || "").split("\n")) {
      const line = raw.trimEnd();
      const m = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
      if (m) {
        const tag = m[1] ? "ol" : "ul";
        if (open !== tag) { if (open) out.push(`</${open}>`); open = tag; out.push(`<${tag}>`); }
        out.push(`<li>${inline(m[2])}</li>`);
        continue;
      }
      if (open) { out.push(`</${open}>`); open = null; }
      const h = line.match(/^\s*#{1,4}\s+(.*)$/);
      if (h) { out.push(`<h4 class="agent-h">${inline(h[1])}</h4>`); continue; }
      if (line.trim()) out.push(`<p>${inline(line)}</p>`);
    }
    if (open) out.push(`</${open}>`);
    return out.join("");
  }
  // A table that fits a phone: up to three columns as a table, more as one small card per row
  function table(head, rows, real = false) {
    if (real || head.length <= 3) return `<table class="agent-tbl"><thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, i) => `<td>${r[i] ?? ""}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    return `<div class="agent-cards">${rows.map((r) => `<dl class="agent-rowcard">${head.map((h, i) => (r[i] ? `<div><dt>${h}</dt><dd>${r[i]}</dd></div>` : "")).join("")}</dl>`).join("")}</div>`;
  }
  // A file's Markdown, fuller than a reply's: headings, tables, code, quotes, checklists, links
  function mdDoc(text, forNotes = false) {
    const lines = String(text || "").replace(/\r/g, "").split("\n");
    const il = (s) => inline(s).replace(/~~(.+?)~~/g, "<s>$1</s>");
    const out = [];
    let lst = null, para = [];
    const flushP = () => { if (para.length) out.push(`<p>${para.map(il).join("<br>")}</p>`); para = []; };
    const flushL = () => { if (lst) out.push(`</${lst}>`); lst = null; };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*```/.test(line)) {
        flushP(); flushL();
        const code = [];
        while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
        out.push(`<pre class="agent-pre"><code>${esc(code.join("\n"))}</code></pre>`);
        continue;
      }
      if (!line.trim()) { flushP(); if (lst && !/^\s*([-*+]|\d+[.)])\s/.test(lines[i + 1] || "")) flushL(); continue; }
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { flushP(); flushL(); const n = Math.min(4, h[1].length + 1); out.push(`<h${n}>${il(h[2])}</h${n}>`); continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flushP(); flushL(); out.push("<hr>"); continue; }
      if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || "")) {
        flushP(); flushL();
        const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => il(c.trim().replace(/\\\|/g, "|")));
        const head = cells(line); i++;
        const rows = [];
        while (i + 1 < lines.length && /^\s*\|.*\|\s*$/.test(lines[i + 1])) rows.push(cells(lines[++i]));
        out.push(table(head, rows, forNotes));
        continue;
      }
      const q = line.match(/^\s*>\s?(.*)$/);
      if (q) { flushP(); flushL(); out.push(`<blockquote>${il(q[1])}</blockquote>`); continue; }
      const li = line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/);
      if (li) {
        flushP();
        const tag = li[2] ? "ol" : "ul";
        if (lst !== tag) { flushL(); lst = tag; out.push(`<${tag}>`); }
        const task = li[3].match(/^\[( |x|X)\]\s+(.*)$/);
        out.push(task ? `<li class="agent-task${task[1] !== " " ? " done" : ""}">${il(task[2])}</li>` : `<li>${il(li[3])}</li>`);
        continue;
      }
      flushL();
      para.push(line.trim());
    }
    flushP(); flushL();
    return out.join("");
  }
  function csvRows(text) {
    const rows = []; let r = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
      else if (ch === '"') quoted = true;
      else if (ch === ",") { r.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; r.push(cell); rows.push(r); r = []; cell = ""; }
      else cell += ch;
    }
    if (cell || r.length) { r.push(cell); rows.push(r); }
    return rows.filter((x) => x.some((c) => c.trim()));
  }
  // A web page Nova Agent wrote, as words only (nothing in it can run: no scripts, styles, frames or forms)
  function safeHtml(html) {
    // (style attributes and blocks renamed before it's read: a parsed page is held to Nova Phone's rules, which block them)
    const doc = new DOMParser().parseFromString(String(html || "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[a-z][^>]*>/gi, (t) => t.replace(/\sstyle\s*=/gi, " data-style=")), "text/html");
    doc.querySelectorAll("script, style, link, meta, iframe, frame, object, embed, template, svg, math, form, input, button, select, textarea, noscript, img, picture, video, audio, canvas, base").forEach((el) => el.remove());
    const OK = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "B", "STRONG", "I", "EM", "U", "S", "A", "BR", "HR", "BLOCKQUOTE", "PRE", "CODE", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "SMALL", "SUP", "SUB", "MARK", "DL", "DT", "DD"]);
    for (const el of [...doc.body.querySelectorAll("*")]) {
      if (!OK.has(el.tagName)) { el.replaceWith(...el.childNodes); continue; }
      for (const a of [...el.attributes]) if (!(el.tagName === "A" && a.name === "href" && /^https?:/i.test(a.value))) el.removeAttribute(a.name);
      if (el.tagName === "A") { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); }
    }
    return doc.body.innerHTML;
  }

  // ---- The type cue: what a message will become, worked out as it's typed (no AI, so it's instant) ----
  const KINDS = {
    calendar: { icon: "▦", label: "Calendar card", hint: "A note card or day card in Calendar", send: "Add it" },
    studio: { icon: "♫", label: "Studio bookings", hint: "Looks at the studio's bookings (read-only)", send: "Check" },
    ask: { icon: "?", label: "Question", hint: "Nova Agent answers", send: "Ask" },
    chat: { icon: "✦", label: "Nova Agent", hint: "Just talking to Nova Agent", send: "Send" },
  };
  const DAYS = "(?:mon|tues|wednes|thurs|fri|satur|sun)day";
  const RX = {
    pulse: /\bevery\s+(?:(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)\b|second\b|minute\b|([1-4](?:\.\d+)?)\s*(?:m|mins?|minutes?)\b)/,
    repeat: new RegExp(`\\b(?:every|each)\\s+(?:other\\s+)?(?:day|morning|afternoon|evening|night|week|weekday|weekend|month|${DAYS}|\\d+\\s*(?:mins?|minutes?|hours?|hrs?|h|days?))\\b|\\b(?:daily|weekly|nightly|habit|routine)\\b`),
    calendar: /\b(?:note card|day card|calendar|birthday|anniversary)\b/,
    studio: /\b(?:bookings?|booked|appointments?|who'?s in)\b/,
    ask: /^(?:what|when|where|why|how|should|can|could|would|is|are|do|does|did|which|who|any)\b/,
  };
  function classify(text) {
    const t = String(text || "").trim().toLowerCase();
    if (t.length < 3) return null;
    let kind = "chat";
    if (RX.calendar.test(t)) kind = "calendar";
    else if (RX.studio.test(t)) kind = "studio";
    else if (/\?\s*$/.test(t) || RX.ask.test(t)) kind = "ask";
    return { kind, ...KINDS[kind], bits: pickOut(t) };
  }
  // The details worth showing: when, how long, how often, how many, where it's going
  function pickOut(t) {
    const bits = [];
    const add = (ic, m) => { if (m) bits.push(`${ic} ${m.replace(/\s+/g, " ").trim()}`); };
    add("⏳", (t.match(new RegExp(`\\b(?:by|before|until)\\s+(?:the\\s+)?(?:end of (?:the )?(?:year|month|week|day)|tomorrow|tonight|${DAYS}|christmas|new year(?:'?s)?|\\d{1,2}(?:st|nd|rd|th)?\\s+[a-z]{3,9}|[a-z]{3,9}\\s+\\d{1,2}(?:st|nd|rd|th)?)`)) || [])[0]
      || (t.match(/\b(?:\d+|one|two|three|four|five|six|a few|a couple of)\s+(?:months?|weeks?|days?)\s+(?:until|left|to go|to (?:finish|complete|do))\b/) || [])[0]);
    add("🕑", (t.match(new RegExp(`\\b(?:today|tonight|tomorrow(?: morning| afternoon| evening| night)?|this (?:morning|afternoon|evening|weekend)|next ${DAYS}|next week|on ${DAYS}|at \\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?|from \\d{1,2}(?::\\d{2})?\\s*(?:am|pm)? to \\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?)\\b`)) || [])[0]);
    const every = t.match(RX.pulse) || t.match(RX.repeat);
    add("∞", every && every[0]);
    if (!every) add("⏱", (t.match(/\b(?:\d+(?:\.\d+)?|an?|half an?)\s*(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/) || [])[0]);
    const count = t.match(/\b(\d+)[- ](release|week|day|song|post|video)s? (schedule|challenge|plan)\b/);
    add("#", count ? `${count[1]}-${count[2]} ${count[3]}` : (t.match(/\b\d+[- ]?(?:releases?|songs?|tracks?|posts?|videos?|episodes?|reels?|tiktoks?|beats?)\b/) || [])[0]);
    const PLACES = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", spotify: "Spotify", soundcloud: "SoundCloud", twitter: "Twitter", facebook: "Facebook", bandcamp: "Bandcamp", twitch: "Twitch" };
    const places = Object.keys(PLACES).filter((p) => t.includes(p));
    if (places.length) bits.push(`📱 ${places.map((p) => PLACES[p]).join(" · ")}`);
    const parts = [["release", "release"], ["content", "content"], ["film", "filming"], ["edit", "editing"], ["gear|hardware|interface|mic\\b", "gear"], ["mix|master", "mixing"], ["promo|market", "promo"]].filter(([rx]) => new RegExp(`\\b(?:${rx})`).test(t)).map(([, n]) => n);
    if (parts.length >= 2) bits.push(`🧭 ${parts.join(" · ")}`);
    add("📍", (t.match(/\b(?:at|to) the (?:gym|studio|shop|shops|park|office|venue|station|airport|bank|doctor'?s|dentist|post office|library)\b/) || [])[0]);
    return bits.slice(0, 6);
  }
  function cueHtml(text, fixed) {
    const c = classify(text);
    if (!c) return "";
    const k = fixed ? { ...c, ...KINDS[fixed], kind: fixed } : c;
    return `<span class="agent-cue-type" data-kind="${k.kind}"><i>${k.icon}</i>${esc(k.label)}</span><span class="agent-cue-hint">${esc(k.hint)}</span>${k.bits.length ? `<span class="agent-cue-bits">${k.bits.map((b) => `<span>${esc(b)}</span>`).join("")}</span>` : ""}`;
  }

  // ---- Is Nova Agent there: Live, Rehearsal (DRY_RUN), PC off, Signed out, Offline, and its model ----
  let status = null, statusAt = 0, offline = false;
  async function getStatus(fresh = false) {
    if (!fresh && status && Date.now() - statusAt < 20000) return status;
    try { const s = await api("/status"); status = { mode: s.live ? "live" : "rehearsal", model: s.model || "", connected: !!s.connected }; }
    catch (err) { status = { mode: err.signIn ? "out" : isOff(err) ? "off" : err.offline ? "offline" : "unknown" }; }
    statusAt = Date.now();
    return status;
  }
  const STATUS_WORDS = { live: "Live", rehearsal: "Rehearsal: DRY_RUN is on, nothing real is sent", off: "PC off", out: "Signed out", offline: "Offline", unknown: "Not answering" };
  const statusLine = (s) => (s ? `<p class="agent-status" data-mode="${s.mode}"><i aria-hidden="true"></i><span>${esc(STATUS_WORDS[s.mode])}${s.model ? ` · ${esc(s.model)}` : ""}${s.mode === "live" || s.mode === "rehearsal" ? (s.connected ? "" : " · not connected to Nova Bot") : ""}</span></p>` : "");
  // (the PC off: look again every 20 s while Agent is on screen; back, and the screen comes back)
  let pcT = 0;
  function watchPc() {
    if (pcT) return;
    pcT = setInterval(async () => {
      if (!location.hash.startsWith("#agent") && location.hash !== "#agent") { clearInterval(pcT); pcT = 0; return; }
      if (document.hidden) return;
      const s = await getStatus(true);
      if (s.mode === "live" || s.mode === "rehearsal") {
        clearInterval(pcT); pcT = 0; offline = false;
        if (!typing()) N.show(); else toast("The studio's computer is back");
      }
    }, 20000);
  }

  // ---- The conversation ----
  let talkTo = "", talkCount = -1;
  let messages = null, histAt = 0, waiting = false, waitKind = "", typed = "", paged = store.get("nova-phone/chat-pages", "pages") !== "all", pageAt = -1;
  let compact = store.get("nova-phone/chat-compact", "") === "1";
  const opened = new Set();
  const acts = new Map(); // "message:action" → the action, for its card
  const known = new Map(); // file id → file card
  // (each suggestion is something to say, a message's words, so it wraps like one: card in row(); the user (24 Oct 2026): "can shared/rules.js just be smartly integrated back into the base code for all of this")
  const SUGGEST = ["What's on this week?", "Note card Friday 2pm: mix review", "Make 31 October a Halloween day card", "What's booked tomorrow?", "How are you doing?"];
  // (the welcome fits the room whole, the user, 30 Oct 2026: "why is this nova agent introduction area offscreen can you
  // put it all on one card": the ideas are small chips, and a short room shows fewer of them, agent.css)
  const welcome = () => `<li class="agent-welcome card"><p class="kicker">✦ Nova Agent</p><h2 class="card-title">Hey, I'm Nova Agent</h2><p>Tell me what needs doing. I can run Calendar, check the studio's bookings and write files for you.</p><div class="agent-ideas">${SUGGEST.map((t) => `<button type="button" class="agent-idea" data-say="${esc(t)}">${esc(t)}</button>`).join("")}</div></li>`;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const pad = (n) => String(n).padStart(2, "0");
  // "Friday 9 October 2026" in a reply → 2026-10-09
  const dateIn = (text) => { const m = String(text || "").match(/\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\b/); return m ? `${m[3]}-${pad(MONTHS.indexOf(m[2]) + 1)}-${pad(m[1])}` : ""; };
  // Where each thing Nova Agent did is, here
  function placeOf(a) {
    const t = String(a.text || "");
    const at = typeof a.url === "string" && a.url ? place(a.url) : null;
    if (at) return at;
    if (a.kind === "draft") { const id = a.draft?.enquiryId || a.draft?.enquiry_id; return id ? `#inbox/enquiry/${encodeURIComponent(id)}` : "#inbox"; }
    if (a.kind === "booking") return "#inbox/approvals";
    if (a.kind === "file" || a.file) return a.file?.id ? `#agent/file/${encodeURIComponent(a.file.id)}` : "#agent/files";
    if (a.kind === "campaign") return a.campaign?.id ? `#outreach/campaign/${encodeURIComponent(a.campaign.id)}` : "#outreach";
    if (a.kind === "outreach") return a.outreach?.id ? `#outreach/one/${encodeURIComponent(a.outreach.id)}` : "#outreach/one";
    if (a.kind === "social") return "#outreach/social";
    // (a note card or day card: Calendar's app isn't in Nova Phone since 22 Nov 2026, so it's words only; the
    // bookings looked at: Portal's Bookings tab on that day)
    if (/\b(?:note card|day card)\b/i.test(t)) return "";
    if (/^Looked at (?:the studio's bookings|Acuity bookings|free times|blocked times)/.test(t)) { const d = dateIn(t); return d ? `#today/bookings/${d}` : "#today/bookings"; }
    if (/\binvoice\b/i.test(t)) return "#money";
    if (/\bexpense\b/i.test(t)) return "#money/expenses";
    // (a quest, blocked time or the rhythm: Quests' plan isn't in Nova Phone since 22 Nov 2026, so words only)
    return "";
  }
  const SYM = { removed: "✕", looked: "◎", file: "▤", draft: "✉", campaign: "✉", outreach: "✉", booking: "◷", social: "◈" };
  function chip(a) {
    const to = placeOf(a), words = `${SYM[a.kind] || "✦"} ${esc(a.text || a.kind)}`;
    return `<li>${to ? `<a href="${esc(to)}">${words}</a>` : words}</li>`;
  }
  // Each bubble says who it's from, "You" or "Nova Agent" (the user, 30 Oct 2026: "add a textual label saying who is
  // the agent and who is the person talking to it"). Compact (the user, 30 Oct 2026: "add a show and hide to compact
  // chat bubbles"): the head's Compact button folds every bubble to its first two lines, each with Show to open it
  // whole and Hide to fold it again; Full shows them all whole. Remembered on this phone.
  const sayWho = (me) => `<p class="say-who">${me ? "You" : "Nova Agent"}</p>`;
  const folded = (i) => compact && !opened.has(String(i));
  const fold = (i) => (compact ? `<button type="button" class="say-more" data-more="${i}" aria-expanded="${!folded(i)}">${folded(i) ? "Show" : "Hide"}</button>` : "");
  function bubble(m, i) {
    if (m.role === "user") return `<li class="say me${folded(i) ? " say-folded" : ""}" data-i="${i}">${sayWho(true)}<div class="say-body"><p class="pre">${esc(m.content)}</p></div>${fold(i)}</li>`;
    const as = m.actions || [];
    const cards = [];
    as.forEach((a, j) => {
      const k = `${i}:${j}`;
      acts.set(k, a);
      if (a.kind === "file" || a.file) cards.push(`<div class="agent-card" data-card="${a.file && a.file.url ? "file" : "filelink"}" data-k="${k}"></div>`);
      if (a.kind === "draft" && a.draft && a.draft.id) cards.push(`<div class="agent-card" data-card="draft" data-k="${k}"></div>`);
      if (a.kind === "booking" && a.booking && a.booking.id) cards.push(`<div class="agent-card" data-card="booking" data-k="${k}"></div>`);
      if (a.kind === "campaign" && a.campaign && a.campaign.id) cards.push(`<div class="agent-card" data-card="campaign" data-k="${k}"></div>`);
      if (a.kind === "outreach" && a.outreach && a.outreach.id) cards.push(`<div class="agent-card" data-card="outreach" data-k="${k}"></div>`);
    });
    return `<li class="say${cards.length ? " agent-wide" : ""}${m.error ? " agent-err" : ""}${folded(i) ? " say-folded" : ""}" data-i="${i}">${sayWho(false)}<div class="say-body">${m.error ? `<p>${esc(m.content)}</p>` : md(m.content)}${as.length ? `<ul class="acts">${as.map(chip).join("")}</ul>` : ""}${cards.join("")}</div>${fold(i)}</li>`;
  }
  // Pages: each thing you asked, with its answer (anything before the first goes on the first page)
  function pagesOf() {
    const pages = [];
    messages.forEach((m, i) => { if (m.role === "user" || !pages.length) pages.push([]); pages[pages.length - 1].push(i); });
    return pages;
  }
  async function loadHistory(force) {
    if (!force && messages && !offline && (waiting || Date.now() - histAt < 15000)) return;
    try { const r = await api("/chat/history"); messages = (r.messages || []).filter((m) => m && m.content != null); offline = false; histAt = Date.now(); }
    catch (err) { if (err.signIn) throw err; if (!isOff(err)) throw err; offline = true; messages = messages || []; }
  }
  // The welcome card fits the chat's room whole: every idea when there's room, then fewer from the end, then without
  // its paragraph and kicker (never under two ideas). Again when the room changes size (turning the phone, the
  // keyboard); hiding things inside never changes the room, so it can't loop.
  let welcomeWatch = null;
  function fitWelcome(box) {
    const talk = box.querySelector("#agent-talk"), card = talk && talk.querySelector(".agent-welcome");
    if (welcomeWatch) welcomeWatch.disconnect();
    if (!card) return;
    const fit = () => {
      const ideas = [...card.querySelectorAll(".agent-idea")], kicker = card.querySelector(".kicker"), words = card.querySelector(":scope > p:not(.kicker)");
      for (const el of [...ideas, kicker, words]) if (el) el.hidden = false;
      const over = () => card.scrollHeight > talk.clientHeight - 6;
      if (kicker && over()) kicker.hidden = true;
      let shown = ideas.length;
      while (shown > 2 && over()) ideas[--shown].hidden = true;
      if (words && over()) {
        // (without the words there's room again: as many ideas back as fit, and at least one)
        words.hidden = true;
        while (shown < ideas.length) { ideas[shown].hidden = false; if (over()) { ideas[shown].hidden = true; break; } shown++; }
        while (shown > 1 && over()) ideas[--shown].hidden = true;
      }
    };
    fit();
    if (window.ResizeObserver) { welcomeWatch = new ResizeObserver(() => { if (card.isConnected) fit(); }); welcomeWatch.observe(talk); }
  }
  async function drawChat(box, ui) {
    await noticesReady;
    // (All / Pages and Full / Compact are chosen in Settings → Agent chat now: read them again each time)
    const nowPaged = store.get("nova-phone/chat-pages", "pages") !== "all", nowCompact = store.get("nova-phone/chat-compact", "") === "1";
    if (nowPaged !== paged) { paged = nowPaged; pageAt = -1; talkTo = paged ? "top" : "end"; }
    if (nowCompact !== compact) { compact = nowCompact; opened.clear(); }
    const asked = (N.takeSay ? N.takeSay() : "") || pendingSay;
    pendingSay = "";
    if (asked && !typed.trim()) typed = asked;
    const [, s] = await Promise.all([loadHistory(false), getStatus(offline)]);
    if (offline || s.mode === "off") { offline = true; watchPc(); }
    if (messages.length) ui.action({ icon: "refresh", label: "Start a new conversation", run: startAgain });
    acts.clear();
    const k = classify(typed);
    const planning = "";
    // (the chat stays on one screen and only the bubbles scroll, the user, 29 Oct 2026: "make the chat be in one screen
    // instead of having to scroll; any new bubbles in the chat just moves to it and can scroll up and or down". A new
    // bubble, or being at the end already, shows the end; drawn again with nothing new, it stays where you'd scrolled)
    const was = document.getElementById("agent-talk"), count = messages.length + (waiting ? 1 : 0);
    if (talkTo !== "top") talkTo = !was || count !== talkCount || was.scrollHeight - was.scrollTop - was.clientHeight < 60 ? "end" : "";
    // (a new bubble: shown, whichever was in view; drawn again with nothing new, each bubble keeps where its words
    // were scrolled to)
    const keep = was && count === talkCount ? new Map([...was.querySelectorAll("li[data-i]")].map((li) => [li.dataset.i, li.scrollTop])) : null;
    if (count !== talkCount && talkCount >= 0) pageAt = -1;
    talkCount = count;
    const pages = pagesOf();
    const n = pageAt < 0 || pageAt >= pages.length ? pages.length - 1 : pageAt;
    const on = new Set(paged && pages.length ? pages[n] : messages.map((_, i) => i));
    // (the status line, the count and the Pages / Full switches are gone, the user, 30 Oct 2026: "can we remove this
    // panel": the two switches moved to Settings → Agent chat)
    box.innerHTML = `${partTabs("chat")}${offline ? pcOff() : ""}
      <ul class="talk agent-talk${paged && messages.length ? " agent-one" : ""}" id="agent-talk" data-own-scroll="talk">${messages.length ? messages.map((m, i) => bubble(m, i).replace(/^<li class="/, `<li class="${on.has(i) ? "" : "agent-off "}`)).join("") : offline ? "" : welcome()}${waiting ? `<li class="agent-typing"><span class="typing" aria-label="Nova Agent is writing"><i></i><i></i><i></i></span>${planning ? `<small>${esc(planning)}</small>` : ""}</li>` : ""}</ul>
      <form class="composer agent-composer" id="ask"><div class="agent-cue" id="agent-cue"${k ? "" : " hidden"}>${k ? cueHtml(typed) : ""}</div><label class="sr" for="ask-box">Message Nova Agent</label><textarea class="input" id="ask-box" rows="1" maxlength="4000" placeholder="Message Nova Agent"${offline ? " disabled" : ""}>${esc(typed)}</textarea><button class="btn main agent-send" type="submit"${waiting || offline ? " disabled" : ""}>${esc(k ? k.send : "Say")}</button></form>`;
    wireChat(box);
    wireCards(box);
    fitWelcome(box);
    // (a folded bubble whose words fit in its two lines anyway shows whole, with no Show)
    // (measured once it's on screen, and only bubbles in view: one shown later is measured when Show is pressed)
    if (compact) requestAnimationFrame(() => { for (const li of box.querySelectorAll("#agent-talk > li.say-folded:not(.agent-off)")) { const b = li.querySelector(".say-body"); if (b && b.isConnected && b.clientHeight && b.scrollHeight <= b.clientHeight + 2) { li.classList.remove("say-folded"); li.querySelector("[data-more]")?.remove(); } } });
    if (keep) for (const li of box.querySelectorAll("#agent-talk > li[data-i]")) if (keep.get(li.dataset.i)) li.scrollTop = keep.get(li.dataset.i);
  }
  function wireChat(box) {
    const f = box.querySelector("#ask"), ta = box.querySelector("#ask-box"), cue = box.querySelector("#agent-cue"), sendBtn = f.querySelector(".agent-send");
    f.addEventListener("submit", (ev) => { ev.preventDefault(); send(ta.value); });
    ta.addEventListener("input", () => {
      typed = ta.value;
      const k = classify(typed);
      cue.hidden = !k;
      cue.innerHTML = k ? cueHtml(typed) : "";
      // (the button above the box says what it does: Say, or what the message becomes, "Add it", "Check" and so on)
      sendBtn.textContent = k ? k.send : "Say";
    });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); f.requestSubmit(); } });
    // (opened with a message to start from: the box is ready for more)
    if (typed && document.activeElement !== ta) setTimeout(() => { if (ta.isConnected) { ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 150);
    box.addEventListener("click", (e) => {
      const s = e.target.closest("[data-say]");
      if (s) return send(s.dataset.say);
      if (e.target.closest("[data-paged]")) { paged = !paged; store.set("nova-phone/chat-pages", paged ? "pages" : "all"); pageAt = -1; talkTo = paged ? "top" : "end"; N.show(); }
      if (e.target.closest("[data-compact]")) { compact = !compact; store.set("nova-phone/chat-compact", compact ? "1" : ""); opened.clear(); N.show(); }
      // (Show and Hide open or fold that one bubble where it is, nothing else redrawn)
      const more = e.target.closest("[data-more]");
      if (more) {
        const i = more.dataset.more, li = more.closest("li"), open = !opened.has(i);
        if (open) opened.add(i); else opened.delete(i);
        li.classList.toggle("say-folded", !open);
        more.textContent = open ? "Hide" : "Show";
        more.setAttribute("aria-expanded", String(open));
      }
    });
    // Scrolling up and down changes what's in the bubbles, in place (the user, 29 Oct 2026: "when you scroll up and down
    // it actually just changes the contents of the bubble instead of move the bubble up and down off screen"): a bubble
    // taller than the room keeps its full capped size and its words scroll inside it ("the chat bubble stays it's full
    // capped size but scrolls it's contents inside"); once they're at their end, scrolling on brings the next one
    // (up: the one before). A clear sideways swipe does too.
    const talk = box.querySelector("#agent-talk");
    // (the chat on the Nova bar, in the chat's own quieter look: in Pages, the bubble whose words scroll; in All, the
    // whole chat. The shell starts it once the screen is in place: phone.js scrollArea)
    talk.dataset.rail = "chat";
    talk.railPick = () => (talk.classList.contains("agent-one") ? [...talk.querySelectorAll(":scope > li:not(.agent-off)")].reduce((a, li) => (li.scrollHeight - li.clientHeight > (a ? a.scrollHeight - a.clientHeight : 2) ? li : a), null) : talk);
    const edge = (el, down) => !el || (down ? el.scrollTop + el.clientHeight >= el.scrollHeight - 2 : el.scrollTop <= 1);
    const under = (t) => t.closest?.("#agent-talk > li") || null;
    let sx = 0, sy = 0, st0 = 0, atTop = true, atEnd = true;
    talk.addEventListener("touchstart", (e) => { const t = e.touches[0], b = under(e.target); sx = t.clientX; sy = t.clientY; st0 = Date.now(); atTop = edge(b, false); atEnd = edge(b, true); }, { passive: true });
    talk.addEventListener("touchend", (e) => {
      if (!paged) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Date.now() - st0 < 700 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) return turn(dx < 0 ? 1 : -1);
      if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.5) { if (dy < 0 && atEnd) turn(1); else if (dy > 0 && atTop) turn(-1); }
    }, { passive: true });
    let wheel = 0, wheelAt = 0;
    talk.addEventListener("wheel", (e) => {
      if (!paged || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      const down = e.deltaY > 0;
      if (!edge(under(e.target), down)) { wheel = 0; return; }
      if (Date.now() - wheelAt < 450) return;
      wheel += e.deltaY;
      if (Math.abs(wheel) > 90) { wheel = 0; wheelAt = Date.now(); turn(down ? 1 : -1); }
    }, { passive: true });
  }
  // (the bubbles changed in place, with nothing else on the screen drawn again: on to the next one from its start; back
  // to the one before from its end, as if it had scrolled into view)
  function turn(step) {
    const pages = pagesOf();
    const n = pageAt < 0 || pageAt >= pages.length ? pages.length - 1 : pageAt;
    const to = Math.max(0, Math.min(pages.length - 1, n + step));
    const talk = document.getElementById("agent-talk");
    if (to === n || !talk) return;
    pageAt = to === pages.length - 1 ? -1 : to;
    const on = new Set(pages[to]);
    const typing = talk.querySelector(".agent-typing");
    for (const li of talk.querySelectorAll(":scope > li[data-i]")) {
      li.classList.toggle("agent-off", !on.has(Number(li.dataset.i)));
      if (on.has(Number(li.dataset.i))) li.scrollTop = step > 0 ? 0 : li.scrollHeight;
    }
    if (typing) typing.classList.toggle("agent-off", to !== pages.length - 1);
    const c = document.querySelector(".agent-count");
    if (c) c.textContent = `${to + 1} of ${pages.length}`;
    talk.classList.remove("agent-in-next", "agent-in-back");
    void talk.offsetWidth;
    talk.classList.add(step > 0 ? "agent-in-next" : "agent-in-back");
  }
  async function send(text) {
    text = String(text || "").trim();
    const ta = document.getElementById("ask-box");
    if (!text) {
      // (nothing typed: the box is pointed out, instead of nothing happening)
      if (ta) { const was = ta.placeholder; ta.placeholder = "Type your message here first…"; ta.focus(); setTimeout(() => { if (ta.isConnected) ta.placeholder = was; }, 2500); }
      return;
    }
    if (waiting || offline) return;
    messages.push({ role: "user", content: text });
    waitKind = (classify(text) || {}).kind || "";
    waiting = true;
    typed = "";
    pageAt = -1;
    N.show();
    try {
      const r = await act("/actions/chat", { message: text });
      messages.push({ role: "assistant", content: r.reply || "", actions: r.actions || [] });
      histAt = Date.now();
      chime(r.actions && r.actions.length ? "done" : "message");
      if (r.actions && r.actions.length) filesAt = 0;
    } catch (err) {
      // (it didn't get there: the message goes back in the box to send again)
      messages.pop();
      if (!typed) typed = text;
      messages.push({ role: "assistant", error: true, local: true, content: isOff(err) ? "The studio's computer is off, so Nova Agent couldn't answer. Your message is back in the box: send it again once it's on." : err.signIn ? "You're signed out, so that didn't reach Nova Agent. Sign in, then send it again (it's back in the box)." : `That didn't reach Nova Agent: ${err.message} Your message is back in the box to send again.` });
      if (isOff(err)) { offline = true; watchPc(); }
    } finally {
      waiting = false;
      waitKind = "";
      if (location.hash === "" || location.hash === "#agent") N.show();
    }
  }
  async function startAgain() {
    if (!(await confirm({ title: "Start a new conversation?", text: "This clears the conversation with Nova Agent, on the computer too.", ok: "Clear it", danger: true }))) return;
    try { await act("/actions/chat/clear", {}); messages = []; pageAt = -1; toast("Cleared"); N.show(); } catch (err) { toast(err.message, true); }
  }

  // ---- The cards under a reply: drawn when their page shows, each checking where it's up to now ----
  const peeks = new Map();
  function peek(path, ttl = 15000) {
    const c = peeks.get(path);
    if (c && Date.now() - c.at < ttl) return c.p;
    const p = api(path, { cache: "no-store" });
    peeks.set(path, { at: Date.now(), p });
    p.catch(() => peeks.delete(path));
    return p;
  }
  const forget = (prefix) => { for (const k of [...peeks.keys()]) if (k.startsWith(prefix)) peeks.delete(k); };
  function wireCards(root) {
    for (const el of root.querySelectorAll(".agent-card[data-card]")) {
      if (el.closest(".agent-off") || el.dataset.drawn) continue;
      el.dataset.drawn = "1";
      const a = acts.get(el.dataset.k);
      if (!a) continue;
      try { CARDS[el.dataset.card](el, a); } catch (err) { console.warn("Nova Phone: a card", err); el.remove(); }
    }
  }
  const stateLine = (el, text, cls = "") => { const s = el.querySelector(".agent-state"); s.textContent = text; s.dataset.tone = cls; };
  const fsize = (b) => { b = Number(b) || 0; return b < 1000 ? `${b} B` : b < 1e6 ? `${(b / 1000).toFixed(1)} KB` : `${(b / 1e6).toFixed(1)} MB`; };
  const fwhen = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap]m)$/i, (m, x) => "\u00a0" + x.toLowerCase()); };
  function fileButtons(f, viewer = false) {
    known.set(f.id, f);
    return `${viewer ? "" : `<a class="agent-mini main" href="#agent/file/${encodeURIComponent(f.id)}">◎ Preview</a>`}<a class="agent-mini" href="${esc(f.url)}?download" download="${esc(f.name || "")}">⤓ Download</a><button type="button" class="agent-mini" data-fcopy="${esc(f.id)}">⧉ Copy</button>`;
  }
  const fileHead = (f) => `<div class="agent-file"><span class="agent-ftype" aria-hidden="true">${esc(f.type || "file")}</span><span class="agent-fwords"><b>${esc(f.title || f.name)}</b><span>${esc(f.name || "")}${f.size ? ` · ${fsize(f.size)}` : ""}${f.updated ? ` · ${esc(fwhen(f.updated))}` : ""}</span></span></div>`;
  const CARDS = {
    file(el, a) { el.innerHTML = `${fileHead(a.file)}<div class="agent-btns">${fileButtons(a.file)}</div>`; },
    // The safety net: a file named in the reply whose card couldn't be drawn: found in the list by its name
    async filelink(el, a) {
      const name = String(a.text || "").replace(/^(Wrote|Updated|Exported)\s+/i, "").trim();
      el.innerHTML = `<a class="agent-mini" href="#agent/files">▤ Open your files</a>`;
      try {
        const fl = (await peek("/files/list", 20000)).files || [];
        const f = fl.find((x) => x && (x.name === name || x.title === name));
        if (f) { known.set(f.id, f); el.innerHTML = `<a class="agent-mini" href="${esc(f.url)}?download" download="${esc(f.name)}">⤓ Download ${esc(f.name)}</a>`; }
      } catch (err) {}
    },
    // A reply Nova Agent drafted to an enquiry: nothing goes until a person presses Approve & send
    draft(el, a) {
      const d = a.draft;
      el.innerHTML = `<p class="agent-tag">Draft reply · waiting for approval</p><p class="agent-to">To ${esc(d.name || "")}${d.email ? ` &lt;${esc(d.email)}&gt;` : ""}</p><p class="agent-subj">${esc(`Re: ${d.subject || "your enquiry to Novacane Studios"}`)}</p><p class="agent-body pre">${esc(d.body || "")}</p><p class="agent-state">Checking…</p><div class="agent-btns"><button type="button" class="agent-mini main" data-ok hidden>✓ Approve &amp; send</button><a class="agent-mini" href="#inbox/enquiry/${encodeURIComponent(d.enquiryId)}">Open in Inbox</a></div>`;
      const ok = el.querySelector("[data-ok]");
      const path = `/app/api/enquiries/thread?id=${encodeURIComponent(d.enquiryId)}`;
      async function check() {
        let t;
        try { t = await peek(path); } catch (err) { ok.hidden = true; return stateLine(el, err.signIn ? "Approve it in Portal → Inbox (signed in). Nothing is sent until someone does." : err.message || "Open it in Inbox to approve it."); }
        const m = (t.messages || []).find((x) => x.id === d.id);
        ok.hidden = true;
        if (!m) return stateLine(el, "Discarded in Portal.");
        el.querySelector(".agent-body").textContent = m.body;
        d.body = m.body;
        if (m.status === "sent") return stateLine(el, `Sent ✓${m.approver_name ? ` · approved by ${m.approver_name}` : ""}`, "ok");
        if (m.status === "approved") return stateLine(el, "Sending…");
        if (m.status === "failed") return stateLine(el, `Didn’t send: ${String(m.error || "unknown reason").replace(/\.$/, "")}. Retry it in Inbox.`, "bad");
        if (t.enquiry && t.enquiry.state === "do-not-contact") return stateLine(el, "They’ve asked not to be contacted, so this can’t be sent.");
        if (!t.canSend) return stateLine(el, "Approve it in Portal → Inbox (sending needs a sign-in that can send).");
        ok.hidden = false;
        stateLine(el, `Not sent. Read it, then approve it to email ${d.name || "them"}.`);
      }
      ok.addEventListener("click", () => busy(ok, "Sending…", async () => {
        stateLine(el, "Sending…");
        try { await post("/app/api/enquiries/draft/approve", { messageId: d.id, body: d.body }); toast("Approved: it's on its way"); }
        catch (err) { stateLine(el, err.offline ? "Couldn’t reach Portal. Try again." : err.message || "Couldn’t send it.", "bad"); return; }
        forget(path);
        await check();
      }));
      check();
    },
    // A booking change waiting for an admin (old saved chats: Nova Agent no longer proposes them):
    // it happens only when an admin presses Approve
    booking(el, a0) {
      const a = { ...a0.booking };
      el.innerHTML = `<p class="agent-tag">Booking change · waiting for an admin</p><p class="agent-subj">${esc(a.summary || "")}</p>${a.reason ? `<p class="agent-to">Why: ${esc(a.reason)}</p>` : ""}<p class="agent-state">Checking…</p><div class="agent-btns"><button type="button" class="agent-mini main" data-ok hidden>✓ Approve</button><button type="button" class="agent-mini" data-edit hidden>✎ Edit</button><button type="button" class="agent-mini danger" data-no hidden>✕ Reject</button><a class="agent-mini" href="#inbox/approvals">Open in Approvals</a></div>`;
      const [ok, ed, no] = ["[data-ok]", "[data-edit]", "[data-no]"].map((s) => el.querySelector(s));
      const path = "/app/api/booking-actions?status=all";
      let canDecide = false;
      const buttons = (on) => { ok.hidden = no.hidden = !on; ed.hidden = !on || !(BOOKING_FIELDS[a.kind] || []).length; };
      async function check() {
        let t;
        try { t = await peek(path); } catch (err) { buttons(false); return stateLine(el, err.signIn ? "An admin approves this in Portal → Approvals. Nothing changes until then." : err.message || "Open it in Approvals to approve it."); }
        const now = (t.actions || []).find((x) => x.id === a.id);
        buttons(false);
        if (!now) return stateLine(el, "Open it in Approvals to see where it’s up to.");
        Object.assign(a, now);
        canDecide = !!t.canDecide;
        el.querySelector(".agent-subj").textContent = a.summary || "";
        const tag = el.querySelector(".agent-tag");
        if (a.status === "executed") { tag.textContent = "Booking change · done"; return stateLine(el, `Done ✓${a.decidedByName ? ` · approved by ${a.decidedByName}` : ""}`, "ok"); }
        if (a.status === "approved") return stateLine(el, "Approved · going through…");
        if (a.status === "failed") { tag.textContent = "Booking change · didn’t go through"; return stateLine(el, `Didn’t go through: ${String(a.error || "unknown reason").replace(/\.$/, "")}. Nothing else was changed.`, "bad"); }
        if (a.status === "rejected") { tag.textContent = "Booking change · rejected"; return stateLine(el, `Rejected${a.decidedByName ? ` by ${a.decidedByName}` : ""}. Nothing was changed.`); }
        if (!canDecide) return stateLine(el, "Waiting for an admin to approve it in Portal → Approvals. Nothing changes until then.");
        buttons(true);
        stateLine(el, "Not done yet. Check it, then approve it to make the change.");
      }
      async function decide(how, body, doing, btn) {
        await busy(btn, doing, async () => {
          try { const r = await post(`/app/api/booking-actions/${how}`, body); if (r && r.action) Object.assign(a, r.action); toast({ approve: "Approved", edit: "Saved", reject: "Rejected" }[how]); }
          catch (err) { stateLine(el, err.offline ? "Couldn’t reach Portal. Try again." : err.message || "That didn’t work.", "bad"); return; }
          forget("/app/api/booking-actions");
          await check();
        });
      }
      ok.addEventListener("click", () => decide("approve", { id: a.id }, "Approving…", ok));
      no.addEventListener("click", async () => { if (await confirm({ title: "Reject this booking change?", text: "Nothing changes.", ok: "Reject it", danger: true })) decide("reject", { id: a.id }, "Rejecting…", no); });
      ed.addEventListener("click", async () => {
        const v = await editBooking(a, canDecide);
        if (v) decide(v.how, { id: a.id, payload: v.payload }, v.how === "approve" ? "Approving…" : "Saving…", v.how === "approve" ? ok : ed);
      });
      check();
    },
    // An email campaign Nova Agent drafted: it goes to people when an admin presses Approve
    campaign(el, a0) {
      const c = { ...a0.campaign };
      let count = c.audienceCount === undefined ? null : c.audienceCount, counts = null, canDecide = false;
      el.innerHTML = `<p class="agent-tag">Email campaign · waiting for an admin</p><p class="agent-subj"></p><p class="agent-to"></p><p class="agent-body pre"></p><p class="agent-state">Checking…</p><div class="agent-btns"><button type="button" class="agent-mini main" data-ok hidden>✓ Approve</button><button type="button" class="agent-mini" data-edit hidden>✎ Edit</button><button type="button" class="agent-mini danger" data-no hidden>✕ Reject</button><a class="agent-mini" href="#outreach/campaign/${encodeURIComponent(c.id)}">Open in Outreach</a></div>`;
      const [ok, ed, no] = ["[data-ok]", "[data-edit]", "[data-no]"].map((s) => el.querySelector(s));
      const people = (n) => `${n} ${n === 1 ? "person" : "people"}`;
      function draw() {
        el.querySelector(".agent-subj").textContent = c.subject || "";
        const sent = c.status === "sent";
        el.querySelector(".agent-to").textContent = `To ${AUDIENCES[c.audience] || c.audience || ""}${sent && c.recipients != null ? ` · sent to ${people(c.recipients)}` : count != null ? ` · ${count} opted in` : ""} · ${sent && c.sentAt ? `sent ${ukWhen(c.sentAt)}` : c.sendAt ? `sends ${ukWhen(c.sendAt)} (UK time)` : "sends as soon as it’s approved"}`;
        el.querySelector(".agent-body").textContent = shortPreview(c.body);
      }
      async function check() {
        let t;
        try { t = await peek("/app/api/campaigns"); } catch (err) { ok.hidden = no.hidden = ed.hidden = true; return stateLine(el, err.signIn ? "An admin approves this in Portal → Campaigns. Nothing is sent until then." : err.message || "Open it in Outreach to approve it. Nothing is sent until an admin does."); }
        const now = (t.campaigns || []).find((x) => x.id === c.id);
        if (!now) { ok.hidden = no.hidden = ed.hidden = true; return stateLine(el, "Open it in Outreach to see where it’s up to."); }
        Object.assign(c, now);
        counts = t.audiences || null;
        if (counts && counts[c.audience] != null) count = counts[c.audience];
        canDecide = !!t.canDecide;
        draw();
        const waiting_ = c.status === "pending_approval" || c.status === "draft";
        ok.hidden = no.hidden = true;
        ed.hidden = !(waiting_ || c.status === "rejected");
        el.querySelector(".agent-tag").textContent = `Email campaign · ${waiting_ ? "waiting for an admin" : c.status === "sent" ? "sent" : c.status === "scheduled" ? "scheduled" : c.status === "rejected" ? "rejected" : c.status === "failed" ? "didn’t send" : "approved"}`;
        if (c.status === "sent") { const s = c.stats || {}; const base = Number(s.delivered) || Number(s.sent || c.recipients) || 0; return stateLine(el, `Sent ✓${c.decidedByName ? ` · approved by ${c.decidedByName}` : ""}${base && s.fetchedAt ? ` · ${Math.round(((Number(s.opened) || 0) / base) * 100)}% opened, ${Math.round(((Number(s.clicked) || 0) / base) * 100)}% clicked` : ""}`, "ok"); }
        if (c.status === "scheduled") return stateLine(el, `Approved${c.decidedByName ? ` by ${c.decidedByName}` : ""} · goes out ${ukWhen(c.sendAt)} (UK time)`, "ok");
        if (c.status === "approved") return stateLine(el, "Approved · going out now…");
        if (c.status === "failed") return stateLine(el, `Didn’t send: ${String(c.error || "unknown reason").replace(/\.$/, "")}. Nobody got it.`, "bad");
        if (c.status === "rejected") return stateLine(el, `Rejected${c.decidedByName ? ` by ${c.decidedByName}` : ""}${c.note ? `: “${c.note}”` : ""}. Nothing was sent; an edit sends it back for approval.`);
        if (!canDecide) return stateLine(el, "Waiting for an admin to approve it in Portal → Campaigns. Nothing is sent until then.");
        ok.hidden = no.hidden = false;
        stateLine(el, `Not sent. Read it (Open shows the whole email), then approve it to ${c.sendAt ? "schedule it." : "send it now."}`);
      }
      async function send_(path, body, doing, btn, done) {
        await busy(btn, doing, async () => {
          try { const r = await post(`/app/api/campaigns/${path}`, body); if (r && r.campaign) Object.assign(c, r.campaign); toast(done); }
          catch (err) { stateLine(el, err.offline ? "Couldn’t reach Portal. Try again." : err.message || "That didn’t work.", "bad"); return; }
          forget("/app/api/campaigns");
          await check();
        });
      }
      // Approve: sure first (it emails real people), after checking it's still what's on the card
      ok.addEventListener("click", async () => {
        if (!(await confirm({ title: c.sendAt ? "Schedule it?" : `Send it to ${count != null ? people(count) : "them"}?`, text: c.sendAt ? `It goes out ${ukWhen(c.sendAt)} (UK time).` : "It goes out now.", ok: c.sendAt ? "Schedule it" : "Send it" }))) return;
        const seen = c.updatedAt, was = c.status;
        let now = null;
        try { now = (await api(`/app/api/campaigns/${encodeURIComponent(c.id)}`, { cache: "no-store" })).campaign; } catch (err) {}
        if (!now || now.updatedAt !== seen || now.status !== was) { forget("/app/api/campaigns"); await check(); return stateLine(el, "It changed since the card was drawn: read it again, then approve.", "bad"); }
        send_(`${encodeURIComponent(c.id)}/approve`, {}, c.sendAt ? "Scheduling…" : "Sending…", ok, c.sendAt ? "Approved and scheduled" : "Approved and sending");
      });
      no.addEventListener("click", async () => { if (await confirm({ title: "Reject this campaign?", text: "Nothing is sent. An edit sends it back for approval.", ok: "Reject it", danger: true })) send_(`${encodeURIComponent(c.id)}/reject`, {}, "Rejecting…", no, "Rejected"); });
      ed.addEventListener("click", async () => { const v = await editCampaign(c, counts); if (v) send_(`${encodeURIComponent(c.id)}/edit`, v, "Saving…", ed, "Saved: it waits for approval again"); });
      draw();
      check();
    },
    // A one-to-one email Nova Agent drafted: checked and approved in Outreach, where it shows in full
    outreach(el, a) {
      const o = a.outreach;
      const waiting_ = o.status === "pending_approval" || o.status === "draft";
      const to = [o.toName, o.organisation].filter(Boolean).join(", ");
      el.innerHTML = `<p class="agent-tag">One-to-one email${waiting_ ? " · waiting for an admin" : ""}</p><p class="agent-subj">${esc(o.subject || "")}</p><p class="agent-to">${esc(`To ${to ? `${to} · ` : ""}${o.toEmail || ""}${o.kind === "client" && o.aboutBooking ? " · about their booking" : ""}`)}</p><p class="agent-body pre">${esc(shortPreview(o.body))}</p><p class="agent-state">${esc(waiting_ ? "Not sent: an admin approves it first" : o.status === "sent" ? "Sent" : o.status === "rejected" ? "Rejected" : o.status === "failed" ? "Didn’t send" : "Approved")}</p><div class="agent-btns"><a class="agent-mini${waiting_ ? " main" : ""}" href="#outreach/one/${encodeURIComponent(o.id)}">${waiting_ ? "Check &amp; approve in Outreach" : "Open in Outreach"}</a></div>`;
    },
  };
  const AUDIENCES = { fans: "Fans", clients: "Studio clients", everyone: "Everyone (fans and clients)" };
  const shortPreview = (body) => { const t = String(body || "").replace(/\*\*(.+?)\*\*/g, "$1").trim(); return t.length > 420 ? `${t.slice(0, 420).replace(/\s+\S*$/, "")}…` : t; };
  const ukWhen = (iso) => { const d = new Date(iso); return !iso || isNaN(d) ? "" : d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" }).replace(/^(\p{L}+),/u, "$1").replace(/\s?([ap]m)$/i, (m, x) => "\u00a0" + x.toLowerCase()); };
  // A UTC time as UK wall-clock "YYYY-MM-DDTHH:MM" (for a date-and-time box), and back
  const ukParts = (t) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  const ukLocal = (iso) => { const d = new Date(iso); if (!iso || isNaN(d)) return /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(iso || "") ? iso : ""; const p = ukParts(d); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
  const ukToIso = (local) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local || "");
    if (!m) return null;
    const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const offset = (t) => { const p = ukParts(t); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t; };
    let t = wall - offset(wall);
    t = wall - offset(t);
    return new Date(t).toISOString();
  };
  // The simple fields each kind of booking change can have changed before it's approved
  const BOOKING_FIELDS = {
    create: [["start", "When (UK)", "when"], ["firstName", "First name"], ["lastName", "Last name"], ["email", "Email"], ["phone", "Phone"], ["notes", "Notes", "long"], ["notifyClient", "Email the client", "tick"]],
    reschedule: [["start", "New time (UK)", "when"], ["notifyClient", "Email the client", "tick"]],
    cancel: [["note", "Cancel note", "long"], ["notifyClient", "Email the client", "tick"]],
    update: [["firstName", "First name"], ["lastName", "Last name"], ["email", "Email"], ["phone", "Phone"], ["notes", "Notes", "long"]],
    block_add: [["start", "From (UK)", "when"], ["end", "Until (UK)", "when"], ["notes", "Notes", "long"]],
    block_remove: [],
  };
  function editBooking(a, canDecide) {
    const p = a.payload || {};
    const fields = (BOOKING_FIELDS[a.kind] || []).map(([key, label, type]) => {
      if (type === "tick") return `<label class="switch"><span>${esc(label)}</span><input type="checkbox" role="switch" name="${key}"${p[key] !== false ? " checked" : ""}></label>`;
      if (type === "long") return field({ label, name: key, type: "textarea", rows: 3, value: p[key] || "", attrs: 'maxlength="2000"' });
      return field({ label, name: key, type: type === "when" ? "datetime-local" : key === "email" ? "email" : key === "phone" ? "tel" : "text", value: type === "when" ? ukLocal(p[key]) : p[key] || "" });
    }).join("");
    return sheetForm(`<h2 class="sheet-title">Change the booking change</h2><p class="sheet-text">${esc(a.summary || "")}</p><form class="form" data-f>${fields}<div class="btns">${canDecide ? `<button class="btn main wide" type="submit" data-how="approve">✓ Approve with these changes</button>` : ""}<button class="btn wide${canDecide ? "" : " main"}" type="submit" data-how="edit">Save changes</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div></form>`,
      (el, done) => {
        const f = el.querySelector("[data-f]");
        let how = "edit";
        f.querySelectorAll("[data-how]").forEach((b) => b.addEventListener("click", () => (how = b.dataset.how)));
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const out = { ...p };
          for (const [key, , type] of BOOKING_FIELDS[a.kind] || []) {
            const input = f.elements[key];
            if (type === "tick") out[key] = input.checked;
            else if (input.value.trim() || key in out) out[key] = input.value.trim();
          }
          done({ how, payload: out });
        };
        el.querySelector("[data-no]").onclick = () => done(null);
      });
  }
  function editCampaign(c, counts) {
    return sheetForm(`<h2 class="sheet-title">Change the campaign</h2><form class="form" data-f>${field({ label: "Subject", name: "subject", value: c.subject || "", attrs: 'maxlength="150"' })}${field({ label: "The email", name: "body", type: "textarea", rows: 8, value: c.body || "", attrs: 'maxlength="20000"' })}${field({ label: "Who it goes to", name: "audience", type: "select", value: c.audience, options: Object.entries(AUDIENCES).map(([k, l]) => [k, `${l}${counts && counts[k] != null ? ` · ${counts[k]} opted in` : ""}`]) })}${field({ label: "Send at (UK time)", name: "sendAt", type: "datetime-local", value: c.sendAt ? ukLocal(c.sendAt) : "", hint: "Empty: as soon as it’s approved" })}<p class="form-said" data-said></p><div class="btns"><button class="btn main wide" type="submit">Save changes</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div></form>`,
      (el, done) => {
        const f = el.querySelector("[data-f]"), said = el.querySelector("[data-said]");
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const x = f.elements, local = x.sendAt.value, sendAt = local ? ukToIso(local) : null;
          said.classList.add("bad");
          if (local && (!sendAt || Date.parse(sendAt) < Date.now())) { said.textContent = "Pick a send time that hasn’t passed, or leave it empty."; return; }
          if (!x.subject.value.trim() || !x.body.value.trim()) { said.textContent = "It needs a subject and the email."; return; }
          done({ subject: x.subject.value.trim(), body: x.body.value.trim(), audience: x.audience.value, sendAt });
        };
        el.querySelector("[data-no]").onclick = () => done(null);
      });
  }
  // Copy a file's words
  async function fileText(f) {
    const r = await fetch(f.url, { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) throw new Error(r.status === 404 ? "That file has been deleted." : `Couldn't open it (${r.status}).`);
    return r.text();
  }
  async function copyFile(f, btn) {
    try { await navigator.clipboard.writeText(await fileText(f)); const was = btn.textContent; btn.textContent = "✓ Copied"; setTimeout(() => { if (btn.isConnected) btn.textContent = was; }, 1600); }
    catch (err) { toast(err.message && /deleted|open it/.test(err.message) ? err.message : "Couldn't copy", true); }
  }
  // (the file buttons, wherever they are on the page)
  document.getElementById("page").addEventListener("click", (e) => {
    const c = e.target.closest("[data-fcopy]");
    const f = c && known.get(c.dataset.fcopy);
    if (f) copyFile(f, c);
  });

  N.section({
    id: "agent",
    name: "Agent",
    tile: "chat",
    bottom: (path) => !path[0] && !paged,
    shown(box) {
      const t = box.querySelector("#agent-talk");
      if (!t || !talkTo) return;
      // (to the end; a newest bubble taller than the box shows from its top, so a long reply reads from its start)
      const go = () => {
        if (!t.isConnected) return;
        const last = [...t.children].filter((c) => !c.classList.contains("agent-off")).pop();
        t.scrollTop = talkTo === "top" ? 0 : Math.min(t.scrollHeight - t.clientHeight, last ? last.offsetTop - 8 : Infinity);
      };
      go();
      // (and once more when the cards in the last reply have filled in)
      setTimeout(() => { go(); talkTo = ""; }, 400);
    },
    async draw(box, [part, a, b, c], ui) {
      await N.css("agent.css");
      // (the plan, Your rhythm and Missions are gone from Nova Phone: their old addresses open the chat)
      if (["plan", "rhythm", "missions", "mission"].includes(part)) { box.innerHTML = N.skeleton(2); queueMicrotask(() => location.replace("#agent")); return; }
      if (part === "files") return drawFiles(box, ui);
      if (part === "file") return drawFile(box, a, ui);
      return drawChat(box, ui);
    },
  });

  // (the studio's computer off: Files says so, with its tab still there)
  const offCard = async (box, tab, err) => { if (err.signIn) throw err; if (!isOff(err)) throw err; offline = true; watchPc(); box.innerHTML = partTabs(tab) + pcOff(); };

  // ---- Files Nova Agent wrote ----
  let files = [], filesAt = 0;
  async function loadFiles(maxAge = 0) {
    if (filesAt && Date.now() - filesAt < maxAge) return files;
    files = (await api("/files/list", { cache: "no-store" })).files || [];
    filesAt = Date.now();
    for (const f of files) known.set(f.id, f);
    return files;
  }
  async function drawFiles(box) {
    try { await loadFiles(0); } catch (err) { return offCard(box, "files", err); }
    box.innerHTML = `${partTabs("files")}<p class="muted small">Everything Nova Agent has written for you: read it, save it to this phone, or copy it. Ask Nova Agent for any document, list, plan or spreadsheet.</p>${files.length ? list(files.map((f) => row({ href: `#agent/file/${encodeURIComponent(f.id)}`, lead: `<span class="agent-ftype small">${esc(f.type || "file")}</span>`, title: f.title || f.name, text: [f.name, f.size ? fsize(f.size) : ""].filter(Boolean).join(" · "), end: esc(ago(f.updated)) }))) : empty({ icon: "notes", title: "No files yet", text: "Try “write me a release checklist as a file” in Nova Agent." , action: `<button type="button" class="btn" data-say-file>${icon("chat")} Ask for one</button>` })}`;
    box.querySelector("[data-say-file]")?.addEventListener("click", () => say("Write me a release checklist as a file"));
  }
  async function drawFile(box, id, ui) {
    ui.back("#agent/files");
    let f = known.get(id);
    if (!f) { try { await loadFiles(20000); } catch (err) { return offCard(box, "files", err); } f = known.get(id); }
    if (!f) { box.innerHTML = empty({ icon: "notes", title: "That file isn't there any more", action: '<a class="btn" href="#agent/files">Your files</a>' }); return; }
    ui.title(f.title || f.name || "File");
    const type = String(f.type || (f.name || "").split(".").pop() || "").toLowerCase();
    let body = "";
    try {
      const text = await fileText(f);
      if (type === "md" || type === "markdown") body = `<div class="card prose agent-doc">${mdDoc(text)}</div>`;
      else if (type === "csv") { const rows = csvRows(text); body = rows.length ? `<div class="card agent-doc">${table(rows[0].map(esc), rows.slice(1).map((r) => r.map(esc)))}<p class="muted small">${rows.length - 1} rows · opens in Excel, Numbers or Google Sheets</p></div>` : `<p class="muted">Empty.</p>`; }
      else if (type === "json") { let t = text; try { t = JSON.stringify(JSON.parse(text), null, 2); } catch (e) {} body = `<pre class="card agent-pre">${esc(t)}</pre>`; }
      else if (type === "html" || type === "htm") body = `<div class="card prose agent-doc">${safeHtml(text)}</div><p class="muted small">A web page, shown as its words only. Download it to see it as it was made.</p>`;
      else body = `<pre class="card agent-pre">${esc(text.slice(0, 100000))}</pre>`;
    } catch (err) { body = `<p class="muted">${esc(err.message)}</p>`; }
    box.innerHTML = `<div class="card"><div class="agent-file">${`<span class="agent-ftype" aria-hidden="true">${esc(f.type || "file")}</span>`}<span class="agent-fwords"><b>${esc(f.title || f.name)}</b><span>${esc(f.name || "")}${f.size ? ` · ${fsize(f.size)}` : ""}${f.updated ? ` · ${esc(fwhen(f.updated))}` : ""}</span></span></div><div class="agent-btns">${fileButtons(f, true)}<a class="agent-mini" href="${esc(f.url)}" target="_blank" rel="noopener">↗ Open</a><button type="button" class="agent-mini danger" data-del>${icon("trash")} Delete</button></div></div>${body}`;
    box.querySelector("[data-del]").addEventListener("click", async () => {
      if (!(await confirm({ title: `Delete “${f.title || f.name}”?`, ok: "Delete", danger: true }))) return;
      try { await act(`/actions/files/${encodeURIComponent(f.id)}/remove`, {}); files = files.filter((x) => x.id !== f.id); known.delete(f.id); filesAt = 0; toast("Deleted"); location.hash = "#agent/files"; } catch (err) { toast(err.message, true); }
    });
  }
})();
