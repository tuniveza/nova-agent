// Portal → Outreach → Funnel → Aria, the studio's social media manager (Nova Bot's src/aria.js;
// GET /app/api/funnel/aria says it all). The first thing on the Funnel, as one dashboard with the chat in the
// middle (the user, 26 Oct 2026: "can you make everything about aria be on one dashboard with the chat in the
// center please … I don't want to click around to things at all"; "simplify the overall ui as much as possible
// but in a way that it's all still there"):
//   left     Aria's mark, one line on what's going on, what she can use (Claude, Metricool, Social); the counts
//            (a tap shows them on the right); the mix of posts against the aim; the brand profile, open
//   middle   the chat: each ask and what she said (her question, or what she wrote, its posts as chips that
//            open on the right, the next step: tweak, full script, outreach sequence), ideas to start with,
//            and the box to write in, always under it (post ideas, a week's plan or outreach; the platforms;
//            how many)
//   right    the next 7 days (a tap opens that post, "+ Plan" on an empty day), then each post (hook, captions
//            as tabs, hashtags, the time; sent on to Social, Metricool or posted by hand) and each outreach
//            message (three angles, sent by hand)
// On a computer it fills the Funnel's first page and each column has its own page bar (onescreen.js finds a
// column that has more than fits); in a short window the columns are one under the other, paged with the rest.
// Plain text only from the server (nothing drawn as HTML). funnel.js loads this with the Funnel
// (window.PortalAria.load), on the Funnel's own timer; PortalApp.kit lends the helpers.

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const K = () => window.PortalApp.kit;
  const el = (...a) => K().el(...a);

  const POST_STATUS = {
    idea: ["pill-draft", "Idea"],
    planned: ["pill-new", "Planned"],
    in_social: ["pill-open", "In Social"],
    metricool: ["pill-open", "On Metricool"],
    posted: ["pill-done", "Posted"],
    dropped: ["pill-stop", "Dropped"],
  };
  const REACH_STATUS = {
    drafted: ["pill-draft", "To send"],
    sent: ["pill-replied", "Sent"],
    replied: ["pill-done", "Replied"],
    dropped: ["pill-stop", "Dropped"],
  };
  // The filter chips: a status of a post, or of an outreach message
  const FILTERS = [
    ["ideas", "Ideas"],
    ["week", "This week"],
    ["planned", "Planned"],
    ["in_social", "In Social"],
    ["metricool", "Metricool"],
    ["posted", "Posted"],
    ["outreach", "To send"],
    ["sent", "Sent"],
    ["replied", "Replied"],
    ["dropped", "Dropped"],
    ["all", "Everything"],
  ];
  const EVENTS = { written: "Written", edited: "Changed", tweaked: "Tweaked", full: "Written in full", sequence: "Sequence", in_social: "Into Social", metricool: "On Metricool", idea: "Back to ideas", planned: "Planned", posted: "Posted", dropped: "Dropped", drafted: "Back to drafted", sent: "Sent", replied: "Replied" };
  // Where to post by hand, and someone's profile from their handle
  const POST_AT = { instagram: "https://www.instagram.com/", tiktok: "https://www.tiktok.com/upload", linkedin: "https://www.linkedin.com/feed/", x: "https://x.com/compose/post", facebook: "https://www.facebook.com/" };
  const PROFILE_AT = { instagram: (h) => `https://www.instagram.com/${h}/`, tiktok: (h) => `https://www.tiktok.com/@${h}`, x: (h) => `https://x.com/${h}`, facebook: (h) => `https://www.facebook.com/${h}`, linkedin: (h) => `https://www.linkedin.com/in/${h}/` };
  const PAGE = 30;
  // Each platform's monogram (a badge in the theme's colours, never a brand's)
  const MONO = { instagram: "IG", tiktok: "TT", linkedin: "in", x: "X", facebook: "f" };
  // What to ask for, short (one line beside the platforms; the full name on hover)
  const SEG = { ideas: "Ideas", week: "Week plan", outreach: "Outreach" };
  // Starters: one tap fills the box (and picks what to ask for)
  const STARTERS = [
    ["Reels for first-time singers", "ideas", "Reels that show first-time singers what a session here feels like", 3],
    ["Behind the scenes", "ideas", "Behind the scenes in the studio this week: the room, the gear, a session in progress", 3],
    ["A week of posts", "week", "A balanced week of posts for the studio", 5],
    ["Get people talking", "ideas", "Posts that get followers talking about their own music and what they're working on", 3],
    ["Winter session push", "ideas", "A winter push: getting artists in to record before the new year", 3],
    ["DM a producer we like", "outreach", "A producer whose beats we like: ask if they record vocals with their artists", 1],
  ];

  let data = null;
  let filter = null;
  let shown = PAGE;
  let mode = "ideas"; // Ask Aria: ideas, week or outreach
  let picked = null; // the platforms picked to ask about (null: the profile's)
  let doing = null; // { id, what: "edit" | "plan" | "tweak" | "posted" }: the card with a form open
  let busy = false; // Aria is writing
  const CHAT = 6; // asks shown in the chat (the newest)
  // A short computer window (under 600 tall, as look.js's win-short, from the whole window): cards too tall
  // for a page there, so they're cut between their rows
  const isShort = () => {
    let h = innerHeight;
    try {
      h = window.top.innerHeight;
    } catch {}
    return h < 600;
  };
  let short = isShort();
  const open = new Set(); // cards showing their script and history
  const working = new Set(); // cards Aria is working on

  const n = (x) => (Number(x) || 0).toLocaleString("en-GB");
  const plural = (x, one, many) => `${n(x)} ${Number(x) === 1 ? one : many || one + "s"}`;
  const wrote = (out) => `Aria wrote ${plural((out.items || []).length, "post or message", "posts or messages")}.`;
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const inDays = (d) => new Date(Date.now() + d * 86400000).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const dayName = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const whenText = (i) => (i.date ? dayName(i.date) + (i.time ? " at " + i.time : "") : "No day yet");
  const future = (i) => {
    if (!i.date || !i.time) return false;
    const iso = K().ukToIso(`${i.date}T${i.time}`);
    return Boolean(iso) && Date.parse(iso) > Date.now();
  };
  const platformName = (p) => (data && data.platforms[p]) || p;
  const itemById = (id) => data && data.items.find((i) => i.id === id);
  const isLive = (i) => i.kind === "post" && ["planned", "in_social", "metricool"].includes(i.status);
  const handleOf = (h) => {
    const m = /^@?([A-Za-z0-9._-]{1,60})$/.exec(String(h || "").trim());
    return m ? m[1] : null;
  };

  function matches(i, f) {
    if (f === "all") return true;
    if (i.kind === "post") {
      if (f === "ideas") return i.status === "idea";
      if (f === "week") return isLive(i) && i.date >= today() && i.date <= inDays(6);
      if (f === "planned") return i.status === "planned";
      return i.status === f;
    }
    if (f === "outreach") return i.status === "drafted";
    return i.status === f;
  }

  // The words that go out: the chosen caption, the call to action (if it isn't in it) and the hashtags
  // (the same as Nova Bot's postText)
  function postText(i) {
    const caption = (i.captions || [])[i.chosen || 0] || i.body || i.hook || "";
    const parts = [caption];
    if (i.cta && !caption.includes(i.cta)) parts.push(i.cta);
    if (i.hashtags && i.hashtags.length) parts.push(i.hashtags.join(" "));
    return parts.filter(Boolean).join("\n\n");
  }

  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = el("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.append(t);
      t.select();
      try {
        document.execCommand("copy");
      } catch {}
      t.remove();
    }
    K().toast((what || "Copied") + ": paste it where it goes.");
  }

  // ===== Loading =====

  async function load(opts) {
    const k = K();
    if (!k.running || !$("aria")) return;
    let got;
    try {
      got = await k.api("funnel/aria");
    } catch (err) {
      if (window.PortalOutreach && err.message !== "signed out") window.PortalOutreach.took("aria", null, err);
      if (window.PortalApp.view === "funnel" && err.message !== "signed out") {
        k.reconcile($("aria-status"), [el("p", "fn-line bad", err.status === 404 ? "Aria isn't switched on yet: Nova Bot needs its update." : "Couldn't load Aria: " + err.message)]);
      }
      return;
    }
    // (the room just opened, not a refresh: as the Funnel does, "first" is each time it's opened)
    const first = !data || Boolean(opts && opts.entered);
    data = got;
    // (Outreach's dashboard: Aria's line on the Funnel's panel, outreach-dash.js)
    if (window.PortalOutreach) window.PortalOutreach.took("aria", data);
    if (window.PortalApp.view !== "funnel") return;
    // Opened: start on whatever needs doing (or what the address asks for, ?aria=week…; ?aria=ask: the Ask box)
    if (first || !filter) {
      const c = (f) => data.items.filter((i) => matches(i, f)).length;
      filter = c("week") ? "week" : c("ideas") ? "ideas" : c("outreach") ? "outreach" : data.items.length ? "all" : "ideas";
      const wanted = new URLSearchParams(location.search).get("aria");
      if (wanted && FILTERS.some((f) => f[0] === wanted)) filter = wanted;
    }
    draw();
    // (?aria=ask, from Outreach's dashboard: the box to type in, on the page that shows it)
    if (first && new URLSearchParams(location.search).get("aria") === "ask") {
      const b = $("aria-brief");
      if (window.NovaOneScreen) window.NovaOneScreen.reveal(b);
      b.scrollIntoView({ block: "center" });
      b.focus({ preventScroll: true });
    }
  }

  async function act(path, body, okText) {
    try {
      const out = await K().api("funnel/aria/" + path, { body: body || {} });
      if (okText) K().toast(typeof okText === "function" ? okText(out) : okText);
      await load();
      return out;
    } catch (err) {
      if (err.message !== "signed out") K().toast(err.message);
      return null;
    }
  }

  // Aria writing (a minute or so): the button says so, and nothing else asks her at the same time
  async function write(button, path, body, done) {
    if (busy) {
      K().toast("Aria is still writing the last one.");
      return null;
    }
    busy = true;
    const id = Number((path.match(/^(\d+)\//) || [])[1]) || null;
    if (id) working.add(id);
    const was = button ? button.textContent : "";
    if (button) {
      button.disabled = true;
      button.textContent = "Aria is writing…";
    }
    drawAskButton();
    if (data) drawChat();
    try {
      const out = await K().api("funnel/aria/" + path, { body: body || {} });
      if (done) done(out);
      return out;
    } catch (err) {
      if (err.message !== "signed out") K().toast(err.message);
      return null;
    } finally {
      busy = false;
      if (id) working.delete(id);
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = was;
      }
      await load();
    }
  }

  // ===== Drawing =====

  function draw() {
    if (!data) return;
    fit();
    drawHero();
    drawStatus();
    drawAsk();
    drawChat();
    drawWeek();
    drawGlance();
    drawMix();
    drawFilter();
    if (!doing) drawList();
    drawProfile();
    heal();
  }

  // The dashboard: on a computer (and a tablet on its side) with room, the three columns fill the Funnel's first
  // page, one part that's never cut (data-os-keep), each column paging itself; otherwise (a short or narrow
  // window) the columns go one under the other and are paged with the rest, the week and the mix whole
  function fit() {
    const ar = $("aria");
    const view = $("view-funnel");
    if (!ar || !view || view.hidden) return;
    const form = document.documentElement.getAttribute("data-form") || "desktop";
    // (the page's room as onescreen.js counts it: the box inside its padding, less the title row with its
    // margins and the page bar's room under it, 44px, kept already when the Funnel is in pages)
    const head = view.querySelector(":scope > .view-head");
    const cs = getComputedStyle(view);
    const hs = head && getComputedStyle(head);
    const headH = head ? head.getBoundingClientRect().height + parseFloat(hs.marginTop) + parseFloat(hs.marginBottom) : 0;
    const bar = view.hasAttribute("data-os-paged") ? 0 : 44;
    const room = Math.floor(view.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - bar - headH - 4);
    const dash = !short && (form === "desktop" || form === "tablet-side") && view.clientWidth >= 880 && room >= 250;
    const was = ar.classList.contains("ar-dash") + ar.style.height;
    ar.classList.toggle("ar-dash", dash);
    ar.toggleAttribute("data-os-keep", dash);
    for (const id of ["aria-week", "aria-mix"]) $(id).toggleAttribute("data-os-keep", !short);
    $("aria-hero").setAttribute("data-os-keep", "");
    $("aria-ask").classList.toggle("ar-short", short);
    const want = dash ? room + "px" : "";
    if (ar.style.height !== want) ar.style.height = want;
    // (changed: the Funnel paged again now, so each column finds it has more than fits and pages itself)
    if (was !== ar.classList.contains("ar-dash") + ar.style.height) heal();
  }

  // A moment after the dashboard is drawn or sized, a column with more than fits that isn't in pages is laid
  // out again (onescreen.js's pass for the dashboard's own change of size can leave the columns whole, cut
  // at their foot; the next pass pages them). Once, not on a timer: nothing when everything's in pages.
  function heal(again = true) {
    clearTimeout(heal.t);
    heal.t = setTimeout(() => {
      const ar = $("aria");
      if (!ar || !ar.classList.contains("ar-dash") || $("view-funnel").hidden || ar.hasAttribute("data-os-off") || !window.NovaOneScreen) return;
      if (["aria-side", "aria-log", "aria-plan"].some((id) => $(id).scrollHeight > $(id).clientHeight + 2)) window.NovaOneScreen.now();
      // (and looked at once more, in case onescreen.js's own pass for the change came after this one)
      if (again) heal(false);
    }, again ? 600 : 1000);
  }

  // A platform's monogram badge (IG, TT, in, X, f): theme colours only, the name on hover and for screen readers
  function badge(p) {
    const b = el("span", "ar-badge", MONO[p] || "?");
    b.title = platformName(p);
    b.setAttribute("aria-label", platformName(p));
    return b;
  }

  // Who Aria is and what's going on: one line from the numbers, and what she can use (the pills)
  function drawHero() {
    const c = data.counts;
    const r = data.ready;
    const s = r.social || {};
    const last = data.asks[0];
    const bits = [];
    if (c.week) bits.push(`${plural(c.week, "post")} this week`);
    if (c.ideas) bits.push(`${plural(c.ideas, "idea")} without a day`);
    if (c.inSocial) bits.push(`${n(c.inSocial)} waiting in Social`);
    if (c.toSend) bits.push(`${plural(c.toSend, "DM")} to send`);
    if (c.replied) bits.push(plural(c.replied, "reply", "replies"));
    if (data.mix.total >= 4) bits.push(data.mix.advice ? data.mix.advice.replace(/\.$/, "").replace(/^./, (x) => x.toLowerCase()) : "the mix is on track");
    $("aria-summary").textContent = !r.claude
      ? "Aria needs Claude connected before she can write anything new."
      : last && last.question
        ? "Aria has a question for you, in the chat."
        : bits.length
          ? bits.join(" · ") + "."
          : "Nothing planned yet: ask for a week's plan.";
    const pill = (on, text, title) => {
      const p = el("span", "ar-pill" + (on ? " on" : ""), text);
      p.title = title;
      p.dataset.key = "pill-" + text;
      p.dataset.sig = K().sig(on, title);
      return p;
    };
    const social = ["facebook", "instagram"].filter((p) => s[p]);
    K().reconcile($("aria-pills"), [
      pill(r.claude, r.claude ? "Claude ready" : "Claude off", r.claude ? "Aria writes with Claude." : "Claude isn't connected here (ANTHROPIC_API_KEY)."),
      pill(r.metricool, r.metricool ? "Metricool on" : "Metricool off", r.metricool ? "Aria uses Metricool's best times; posts can go on its calendar." : "Not connected: best times come from Social's results; post by hand or through Social."),
      pill(social.length > 0, social.length === 2 ? "Social: FB + IG" : social.length ? `Social: ${social[0] === "facebook" ? "FB" : "IG"}` : "Social: by hand", social.length ? "Approved posts go out by themselves on " + social.map(platformName).join(" and ") + "." : "Facebook and Instagram aren't connected in Social: approved posts wait there to be posted by hand."),
    ]);
  }

  // Only what needs saying: Claude missing, Metricool's best times (and reading them again)
  function drawStatus() {
    const r = data.ready;
    const nodes = [];
    const line = (cls, text) => nodes.push(el("p", "fn-line " + cls, text));
    if (!r.claude) line("bad", "Aria needs Claude, and Claude isn't connected here (ANTHROPIC_API_KEY). Nothing new can be written until it is.");
    if (r.metricool) {
      const b = data.bestTimes;
      const parts = b && b.platforms ? Object.entries(b.platforms).filter(([, s]) => s && s.length).map(([p, s]) => `${platformName(p)} ${s[0].day.slice(0, 3)} ${String(s[0].hour).padStart(2, "0")}:00`) : [];
      if (parts.length) line("muted", "Metricool's best times this week: " + parts.join(", ") + ".");
      if (b && b.problem) line("bad", "Metricool's best times: " + b.problem);
      const btn = el("button", "btn small ghost ar-best", b && b.platforms ? "Read best times again" : "Get best times");
      btn.type = "button";
      btn.dataset.key = "best";
      btn.dataset.sig = K().sig(b && b.at);
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        btn.textContent = "Asking Metricool…";
        await act("best-times", {}, "Best times read from Metricool.");
      });
      nodes.push(btn);
    }
    K().reconcile($("aria-status"), nodes);
  }

  function tile(label, value, note, f, glyph) {
    const b = el("button", "fn-tile ar-tile" + (filter === f ? " on" : ""));
    b.type = "button";
    b.dataset.key = "tile-" + label;
    b.dataset.sig = K().sig(value, note, filter === f);
    b.setAttribute("aria-pressed", filter === f ? "true" : "false");
    const head = el("span", "ar-tile-head");
    head.append(el("i", "ar-glyph", glyph), el("span", "", label));
    head.firstChild.setAttribute("aria-hidden", "true");
    b.append(head, el("b", "", value));
    if (note) b.append(el("small", "", note));
    b.addEventListener("click", () => setFilter(f));
    return b;
  }

  function drawGlance() {
    const c = data.counts;
    K().reconcile($("aria-glance"), [
      tile("Ideas", n(c.ideas), "no day yet", "ideas", "✦"),
      tile("This week", n(c.week), `${n(c.planned)} planned in all`, "week", "◷"),
      tile("In Social", n(c.inSocial), "waiting for approval", "in_social", "◈"),
      tile("On Metricool", n(c.metricool), data.ready.metricool ? "on its calendar" : "not connected", "metricool", "▦"),
      tile("Posted", n(c.posted), "done", "posted", "✓"),
      tile("DMs to send", n(c.toSend), `${n(c.sent)} sent`, "outreach", "✉"),
      tile("Replies", n(c.replied), "to outreach", "replied", "↩"),
    ]);
  }

  // The mix: one bar of what's on the list by kind, the aim under it, and a legend (each kind's share and aim)
  function drawMix() {
    const box = $("aria-mix");
    const m = data.mix;
    const keys = Object.keys(data.pillars);
    const share = (k) => (m.total ? Math.round(((m.actual[k] || 0) / m.total) * 100) : 0);
    const head = el("div", "ar-box-head");
    head.append(el("h3", "card-title", "The mix of posts"), el("span", "card-meta", m.total ? plural(m.total, "post") : "No posts yet"));
    const bar = (label, widths, cls) => {
      const row = el("div", "ar-stack-row" + (cls ? " " + cls : ""));
      const s = el("div", "ar-stack");
      keys.forEach((k, at) => {
        const seg = el("i", "ar-k" + at);
        seg.style.width = `${widths(k)}%`;
        s.append(seg);
      });
      row.append(el("span", "ar-stack-label", label), s);
      return row;
    };
    const stack = el("div", "ar-stacks");
    stack.setAttribute("role", "img");
    stack.setAttribute("aria-label", "The mix: " + keys.map((k) => `${data.pillars[k]} ${share(k)}% (aim ${m.target[k] || 0}%)`).join(", "));
    stack.append(bar("Now", share, m.total ? "" : "empty"), bar("Aim", (k) => m.target[k] || 0, "aim"));
    const legend = el("div", "ar-legend");
    keys.forEach((k, at) => {
      const it = el("span", "ar-legend-item");
      it.append(el("i", "ar-sw ar-k" + at), el("span", "", data.pillars[k]), el("small", "", `${share(k)}% · aim ${m.target[k] || 0}%`));
      legend.append(it);
    });
    const advice = el("p", "fn-key", m.advice || (m.total ? "The mix is on track." : "It fills in as Aria writes."));
    box.dataset.sig = K().sig(m);
    box.replaceChildren(head, stack, legend, advice);
  }

  // The next 7 days: each day's planned posts (a tap opens that one in place); an empty day plans one
  function drawWeek() {
    const box = $("aria-week");
    const head = el("div", "ar-box-head");
    head.append(el("h3", "card-title", "The next 7 days"), el("span", "card-meta", data.counts.week ? `${plural(data.counts.week, "post")} planned` : "Nothing planned yet"));
    const grid = el("div", "ar-days");
    for (let d = 0; d < 7; d++) {
      const day = inDays(d);
      const at = new Date(day + "T12:00:00Z");
      const col = el("div", "ar-day" + (d === 0 ? " today" : ""));
      const top = el("div", "ar-day-top");
      top.append(el("span", "ar-day-name", d === 0 ? "Today" : at.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })), el("b", "ar-day-num", String(at.getUTCDate())));
      col.append(top);
      const posts = data.items.filter((i) => isLive(i) && i.date === day).sort((a, b) => ((a.time || "") < (b.time || "") ? -1 : 1));
      for (const i of posts) {
        const b = el("button", "ar-day-post");
        b.type = "button";
        // (its title is Aria's words, content: it wraps rather than hides; rules.js leaves it be, data-rules)
        b.setAttribute("data-content-card", "");
        b.setAttribute("data-rules", "off");
        b.title = `${platformName(i.platform)} · ${i.time || "no time"} · ${i.title || i.hook}`;
        const line = el("span", "ar-day-line");
        line.append(badge(i.platform), el("span", "ar-day-time", i.time || "–"));
        b.append(line, el("span", "ar-day-title", i.title || i.hook || "A post"));
        b.addEventListener("click", () => reveal(i));
        col.append(b);
      }
      if (!posts.length) {
        const p = el("button", "ar-day-plan", "+ Plan");
        p.type = "button";
        const long = at.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
        p.title = "Ask Aria for one post for " + long;
        p.addEventListener("click", () => startAsk("ideas", `One post for ${long}`, 1));
        col.append(p);
      }
      grid.append(col);
    }
    box.dataset.sig = K().sig(data.items.filter(isLive).map((i) => [i.id, i.date, i.time, i.title, i.platform]));
    box.replaceChildren(head, grid);
  }

  // Open one card in place: its part of the list, opened, on its page (onescreen.js)
  function reveal(i) {
    const f = FILTERS.find(([f]) => f !== "all" && f !== "week" && matches(i, f));
    filter = f ? f[0] : "all";
    shown = Math.max(PAGE, data.items.filter((x) => matches(x, filter)).findIndex((x) => x.id === i.id) + 1);
    open.add(i.id);
    draw();
    const card = document.querySelector(`#aria-list [data-key="a-${i.id}"]`);
    if (!card) return;
    if (window.NovaOneScreen) window.NovaOneScreen.reveal(card);
    card.scrollIntoView({ block: "nearest" });
    const b = card.querySelector("button");
    if (b) b.focus({ preventScroll: true });
  }

  // ===== Ask Aria =====

  // The box filled in (a starter, a day's "+ Plan"), ready to send: on its page, the cursor at the end
  function startAsk(m, brief, count) {
    mode = m;
    $("aria-count").value = count;
    $("aria-brief").value = brief;
    $("aria-ask").dataset.drawn = "";
    drawAsk();
    const b = $("aria-brief");
    if (window.NovaOneScreen) window.NovaOneScreen.reveal($("aria-ask"));
    $("aria-ask").scrollIntoView({ block: "nearest" });
    b.focus({ preventScroll: true });
    b.setSelectionRange(b.value.length, b.value.length);
  }

  function drawAsk() {
    const form = $("aria-ask");
    if (form.contains(document.activeElement) && form.dataset.drawn) {
      drawAskButton();
      return;
    }
    form.dataset.drawn = "1";
    K().reconcile(
      $("aria-mode"),
      Object.entries(data.modes).map(([key, name]) => {
        const b = el("button", "ar-seg-btn" + (mode === key ? " on" : ""), SEG[key] || name);
        b.title = name;
        b.type = "button";
        b.dataset.key = "m-" + key;
        b.dataset.sig = K().sig(mode === key);
        b.setAttribute("aria-pressed", mode === key ? "true" : "false");
        b.addEventListener("click", () => {
          mode = key;
          $("aria-count").value = key === "week" ? 5 : key === "outreach" ? 1 : 3;
          form.dataset.drawn = "";
          drawAsk();
        });
        return b;
      })
    );
    const on = new Set(picked || data.profile.platforms);
    K().reconcile(
      $("aria-platforms"),
      Object.entries(data.platforms).map(([key, name]) => {
        const b = el("button", "ar-plat" + (on.has(key) ? " on" : ""));
        b.type = "button";
        b.dataset.key = "p-" + key;
        b.dataset.sig = K().sig(on.has(key));
        b.title = name;
        b.setAttribute("aria-label", name);
        b.setAttribute("aria-pressed", on.has(key) ? "true" : "false");
        b.append(el("span", "ar-plat-mono", MONO[key] || key));
        b.lastChild.setAttribute("aria-hidden", "true");
        b.addEventListener("click", () => {
          const next = new Set(picked || data.profile.platforms);
          if (next.has(key)) next.delete(key);
          else next.add(key);
          if (!next.size) {
            K().toast("Pick at least one platform.");
            return;
          }
          picked = [...next];
          form.dataset.drawn = "";
          drawAsk();
        });
        return b;
      })
    );
    $("aria-who").hidden = mode !== "outreach";
    $("aria-brief-label").textContent = mode === "outreach" ? "What it's for (optional if you've said who)" : mode === "week" ? "What the week's about (optional)" : "What you want ideas for";
    $("aria-brief").placeholder = mode === "outreach" ? "Who to reach and why, e.g. a producer who posted a beat we liked: ask if they record vocals" : mode === "week" ? "What the week's about (optional), e.g. a new vocal booth, a late-night session offer" : "e.g. Reels on how a first session feels";
    drawAskButton();
  }

  function drawAskButton() {
    const b = $("aria-ask-go");
    if (!b) return;
    b.disabled = busy || !(data && data.ready.claude);
    b.textContent = busy ? "Aria is writing…" : mode === "week" ? "Plan the week" : mode === "outreach" ? "Write the messages" : "Ask Aria";
  }

  function step(by) {
    const c = $("aria-count");
    c.value = Math.min(10, Math.max(1, (Number(c.value) || 3) + by));
  }

  async function ask(e) {
    e.preventDefault();
    if (!data) return;
    const body = {
      mode,
      brief: $("aria-brief").value.trim(),
      platforms: picked || data.profile.platforms,
      count: Math.min(10, Math.max(1, Number($("aria-count").value) || 3)),
    };
    if (mode === "outreach") body.target = { name: $("aria-name").value.trim(), handle: $("aria-handle").value.trim(), notes: $("aria-notes").value.trim() };
    if (mode === "ideas" && !body.brief) {
      $("aria-brief").focus();
      K().toast("Say what you want ideas for (a line is enough), or tap a starter.");
      return;
    }
    if (mode === "outreach" && !body.brief && !body.target.name && !body.target.handle && !body.target.notes) {
      $("aria-name").focus();
      K().toast("Say who to reach (a name or handle), or what the messages are for.");
      return;
    }
    const out = await write($("aria-ask-go"), "ask", body, (out) => {
      if (out.ask && out.ask.question) K().toast("Aria has a question first.");
      else K().toast(wrote(out));
    });
    if (out && out.items && out.items.length) {
      $("aria-brief").value = "";
      for (const i of out.items) open.add(i.id);
      filter = out.items[0].kind === "outreach" ? "outreach" : "all";
      shown = PAGE;
      draw();
    }
    if (out && out.ask && out.ask.question) {
      const a = $("aria-log").querySelector("textarea");
      if (a) {
        if (window.NovaOneScreen) window.NovaOneScreen.reveal(a);
        a.focus();
      }
    }
  }

  // The chat: the newest asks, oldest first, each as you said it and as Aria answered (her questions and
  // your answers, then what she wrote: its posts and messages as chips that open on the right). The newest
  // carries what's next: her question to answer, or the next step (tweak, the full script, the outreach
  // sequence). Ideas to start with come last, over the box to write in.
  function drawChat() {
    const log = $("aria-log");
    const asks = data.asks.slice(0, CHAT).reverse();
    const last = data.asks[0];
    const sig = K().sig(asks.map((a) => [a.id, a.question, a.intro, a.itemIds, (a.answers || []).length]), asks.flatMap((a) => a.itemIds.map(itemById).filter(Boolean).map((i) => [i.id, i.title, i.status])), busy);
    // (unchanged, or you're typing in it: left as it is)
    if (log.dataset.sig === sig) return;
    if (log.contains(document.activeElement) && log.dataset.ask === String(last && last.id) + (last && last.question)) return;
    log.dataset.sig = sig;
    log.dataset.ask = String(last && last.id) + (last && last.question);
    const nodes = [];
    const orb = () => {
      const o = el("span", "ar-orb small");
      o.setAttribute("aria-hidden", "true");
      o.append(el("b", "", "A"));
      return o;
    };
    // (each message keyed, so a redraw keeps the chat on the page it was on, onescreen.js)
    const aria = (...kids) => {
      const row = el("div", "ar-msg ar-from-aria");
      row.dataset.key = "a" + nodes.length;
      const bubble = el("div", "ar-bubble");
      bubble.append(...kids.filter(Boolean));
      row.append(orb(), bubble);
      nodes.push(row);
      return bubble;
    };
    const you = (text, at) => {
      const row = el("div", "ar-msg ar-from-you");
      row.dataset.key = "y" + nodes.length;
      const bubble = el("div", "ar-bubble you");
      bubble.append(el("p", "ar-said", text));
      if (at) bubble.append(el("span", "ar-when", K().ukWhen(at)));
      row.append(bubble);
      nodes.push(row);
    };
    if (!asks.length) aria(el("p", "ar-intro", "Hi, I'm Aria, the studio's social media manager. Tell me what to post about in the box below, or tap one of these to start."));
    for (const a of asks) {
      const latest = a === last;
      const made = a.itemIds.map(itemById).filter(Boolean);
      const target = a.target ? [a.target.name, a.target.handle].filter(Boolean).join(" ") : "";
      you((data.modes[a.mode] || a.mode) + (a.brief ? ": " + a.brief : target ? ": " + target : ""), a.at);
      for (const qa of a.answers || []) {
        aria(el("p", "ar-question", qa.q));
        you(qa.a);
      }
      if (a.question) {
        const b = aria(el("p", "ar-question", a.question));
        if (latest) b.append(...askForm(a));
        continue;
      }
      const chips = el("div", "ar-made");
      for (const i of made) {
        const c = el("button", "ar-made-chip");
        c.type = "button";
        // (its title is Aria's words, content: it wraps rather than hides; rules.js leaves it be, data-rules)
        c.setAttribute("data-content-card", "");
        c.setAttribute("data-rules", "off");
        c.title = "Open #" + i.id + " on the right";
        c.append(badge(i.platform), el("span", "ar-made-id", "#" + i.id), el("span", "ar-made-title", i.kind === "post" ? i.title || i.hook || "A post" : "DM to " + (i.target.name || i.target.handle || "someone")));
        c.addEventListener("click", () => reveal(i));
        chips.append(c);
      }
      const b = aria(a.intro ? el("p", "ar-intro", a.intro) : null, made.length ? chips : el("p", "ar-said muted", "What she wrote has since been removed."));
      if (latest && made.length) b.append(...nextStep(made));
    }
    if (busy) aria(el("p", "ar-said muted", "Writing…"));
    // Ideas to start with: one tap fills the box (and picks what to ask for)
    const starters = el("div", "ar-starters");
    starters.setAttribute("role", "group");
    starters.setAttribute("aria-label", "Ideas to start with");
    for (const [label, m, brief, count] of STARTERS) {
      const b = el("button", "ar-starter", label);
      b.type = "button";
      b.title = brief;
      b.addEventListener("click", () => startAsk(m, brief, count));
      starters.append(b);
    }
    nodes.push(starters);
    log.replaceChildren(...nodes);
    // Something new: the chat turned to Aria's latest (when Aria's on the page showing)
    const latest = [...log.querySelectorAll(".ar-from-aria")].pop();
    if (latest && window.NovaOneScreen && !$("aria").hasAttribute("data-os-off") && $("aria").classList.contains("ar-dash")) window.NovaOneScreen.reveal(latest);
  }

  // Her question: answer it, or let her write
  function askForm(last) {
    const l = el("label", "cp-field");
    const t = el("textarea");
    t.rows = 2;
    t.maxLength = 1500;
    l.append(el("span", "", "Your answer"), t);
    const row = el("div", "actions");
    const button = (text, cls, fn) => {
      const b = el("button", "btn small" + (cls ? " " + cls : ""), text);
      b.type = "button";
      b.addEventListener("click", () => fn(b));
      row.append(b);
    };
    button("Answer", "", (b) => {
      if (!t.value.trim()) {
        t.focus();
        K().toast("Type your answer first.");
        return;
      }
      write(b, "ask", { askId: last.id, answer: t.value.trim() }, (out) => K().toast(out.ask && out.ask.question ? "Aria has one more question." : wrote(out))).then((out) => {
        if (out && out.items) for (const i of out.items) open.add(i.id);
      });
    });
    button("Just write it", "ghost", (b) => write(b, "ask", { askId: last.id, answer: "No more details: use your best judgement and write it now." }, (out) => K().toast(wrote(out))));
    return [l, row];
  }

  // What she wrote last: her closing question, and the next step for one of them or all
  function nextStep(made) {
    const ids = made.map((i) => "#" + i.id);
    const closing = el("p", "ar-closing", data.closing.replace("#[X]", ids.length === 1 ? ids[0] : ids.slice(0, -1).join(", ") + " or " + ids[ids.length - 1]));
    const which = el("select", "ar-which");
    which.setAttribute("aria-label", "Which one");
    if (made.length > 1) which.append(new Option(`All ${made.length}`, "all"));
    for (const i of made) which.append(new Option(`#${i.id} ${i.kind === "post" ? i.title || i.hook : i.target.name || i.target.handle || "Outreach"}`.slice(0, 60), String(i.id)));
    const note = el("textarea");
    note.rows = 1;
    note.maxLength = 1500;
    note.placeholder = "To tweak: what to change, e.g. shorter hooks, more playful";
    const pick = el("label", "cp-field");
    pick.append(el("span", "", "Which one"), which);
    const say = el("label", "cp-field ar-note");
    say.append(el("span", "", "What to change (for Tweak)"), note);
    const grid = el("div", "cp-grid ar-next-step");
    grid.append(pick, say);
    const row = el("div", "actions");
    const button = (text, cls, fn) => {
      const b = el("button", "btn small" + (cls ? " " + cls : ""), text);
      b.type = "button";
      b.addEventListener("click", () => fn(b));
      row.append(b);
    };
    const chosen = () => (which.value === "all" ? made : made.filter((i) => String(i.id) === which.value));
    button("Tweak these", "", async (b) => {
      if (!note.value.trim()) {
        note.focus();
        K().toast("Say what to change first.");
        return;
      }
      const list = chosen();
      // (one after another: Aria writes one thing at a time)
      let done = 0;
      for (const i of list) {
        const out = await write(b, `${i.id}/tweak`, { note: note.value.trim() });
        if (out) done++;
      }
      if (done) K().toast(`Aria tweaked ${done === 1 ? "it" : n(done)}.`);
    });
    button("Full script", "ghost", async (b) => {
      const list = chosen().filter((i) => i.kind === "post");
      if (!list.length) {
        K().toast("Full scripts are for posts: pick a post.");
        return;
      }
      if (list.length > 1) {
        K().toast("Pick one post for its full script.");
        which.focus();
        return;
      }
      const out = await write(b, `${list[0].id}/full`, {}, () => K().toast("Written in full."));
      if (out) reveal(list[0]);
    });
    button("Outreach sequence", "ghost", async (b) => {
      const list = chosen();
      if (list.length !== 1) {
        K().toast("Pick one for its outreach sequence.");
        which.focus();
        return;
      }
      const out = await write(b, `${list[0].id}/sequence`, {}, (o) => K().toast(o.items && o.items.length ? `Sequence written, with ${plural(o.items.length, "message set")}.` : "Sequence written."));
      if (out) {
        for (const i of out.items || []) open.add(i.id);
        reveal(list[0]);
      }
    });
    return [closing, grid, row];
  }

  // ===== The list =====

  function setFilter(f) {
    filter = f;
    shown = PAGE;
    doing = null;
    draw();
  }

  function drawFilter() {
    const count = (f) => data.items.filter((i) => matches(i, f)).length;
    K().reconcile(
      $("aria-filter"),
      FILTERS.map(([f, label]) => {
        const b = el("button", "chip" + (filter === f ? " active" : ""), `${label} ${count(f)}`);
        b.type = "button";
        b.dataset.key = "f-" + f;
        b.dataset.sig = K().sig(label, count(f), filter === f);
        b.setAttribute("aria-pressed", filter === f ? "true" : "false");
        b.addEventListener("click", () => setFilter(f));
        return b;
      })
    );
  }

  function drawList() {
    const list = $("aria-list");
    list.removeAttribute("aria-busy");
    const all = data.items.filter((i) => matches(i, filter));
    if (!all.length) {
      const words = {
        ideas: "No ideas waiting. Ask Aria for some in the chat.",
        week: "Nothing planned for the next 7 days. Ask Aria for a week's plan, or give an idea a day.",
        planned: "Nothing planned. Give an idea a day and time.",
        in_social: "Nothing waiting in Social.",
        metricool: data.ready.metricool ? "Nothing on the Metricool calendar from Aria." : "Metricool isn't connected.",
        posted: "Nothing posted yet.",
        outreach: "No messages to send. Ask Aria for outreach in the chat.",
        sent: "No messages sent yet.",
        replied: "No replies yet.",
        dropped: "Nothing dropped.",
        all: "Aria's list is empty. Ask her for post ideas in the chat.",
      };
      K().emptyState(list, words[filter]);
      return;
    }
    const nodes = all.slice(0, shown).map((i) => (i.kind === "post" ? postCard(i) : reachCard(i)));
    if (all.length > shown) {
      const more = el("button", "btn small ghost fn-more", `Show ${Math.min(PAGE, all.length - shown)} more`);
      more.type = "button";
      more.dataset.key = "more";
      more.dataset.sig = String(all.length - shown);
      more.addEventListener("click", () => {
        shown += PAGE;
        drawList();
      });
      nodes.push(more);
    }
    K().reconcile(list, nodes);
  }

  // A row of buttons; pressed twice for what sends something on (the first press says what it'll do)
  function buttons(row) {
    const button = (text, cls, fn) => {
      const b = el("button", "btn small" + (cls ? " " + cls : ""), text);
      b.type = "button";
      b.addEventListener("click", () => fn(b));
      row.append(b);
      return b;
    };
    const twice = (text, sure, cls, fn) =>
      button(text, cls, (b) => {
        if (b.dataset.sure !== "1") {
          b.dataset.sure = "1";
          b.textContent = sure;
          return;
        }
        fn(b);
      });
    const link = (text, href) => {
      const a = el("a", "btn small ghost", text);
      a.href = href;
      if (/^https?:/.test(href)) {
        a.target = "_blank";
        a.rel = "noopener";
      }
      row.append(a);
      return a;
    };
    return { button, twice, link };
  }

  function log(i) {
    const ul = el("ul", "cp-log");
    for (const e of (i.history || []).slice(-6)) ul.append(el("li", "", K().ukWhen(e.at) + " · " + (EVENTS[e.event] || e.event) + (e.by ? " · " + e.by : "") + (e.detail ? " · " + e.detail : "")));
    return ul;
  }

  function steps(i) {
    if (!i.sequence || !i.sequence.length) return null;
    const box = el("div", "ar-steps");
    box.append(el("h4", "dk-sub fn-sub", "Follow-up sequence (send by hand)"));
    for (const s of i.sequence) {
      const r = el("div", "ar-step");
      const b = el("button", "btn small ghost", "Copy");
      b.type = "button";
      b.addEventListener("click", () => copy(s.text, `Day ${s.day} copied`));
      r.append(el("b", "", `Day ${s.day}`), el("p", "", s.text), b);
      box.append(r);
    }
    return box;
  }

  // A card's head: the platform's badge, the title (Aria's words: it wraps), what it is, the status
  function cardHead(i, title, metaBits, pill) {
    const top = el("div", "ar-card-top");
    const t = el("div", "ar-card-title");
    t.setAttribute("data-content-card", "");
    t.setAttribute("data-rules", "off");
    t.append(el("h3", "card-title", title));
    const meta = el("div", "ar-meta");
    for (const b of metaBits) if (b) meta.append(b);
    t.append(meta);
    top.append(badge(i.platform), t, el("span", "ar-status " + pill[0], pill[1]));
    return top;
  }
  const metaText = (text) => (text ? el("span", "ar-meta-txt", text) : null);
  const labelled = (label, text, cls) => {
    if (!text) return null;
    const p = el("p", "ar-line" + (cls ? " " + cls : ""));
    p.append(el("span", "ar-line-label", label), el("span", "", text));
    return p;
  };

  function postCard(i) {
    const isOpen = open.has(i.id);
    const form = doing && doing.id === i.id ? doing.what : null;
    const c = el("article", "card cp-card fn-card ar-card ar-post" + (["posted", "dropped"].includes(i.status) ? " done" : ""));
    // (one thing: never cut between pages, onescreen.js; its title, caption and buttons stay together. In a
    // short window a card is taller than a page: there it's cut between its rows instead of drawn too small)
    if (!short) c.setAttribute("data-os-keep", "");
    c.dataset.key = "a-" + i.id;
    c.dataset.sig = K().sig(i, isOpen, form, working.has(i.id), data.ready, data.canDecide, short);
    const date = el("span", "ar-date" + (i.date ? "" : " none"), whenText(i));
    if (i.timeWhy && i.date) date.title = "Why then: " + i.timeWhy;
    c.append(cardHead(i, i.title || i.hook || "A post", [metaText([platformName(i.platform), i.format].filter(Boolean).join(" · ")), el("span", "ar-pillar ar-k" + Math.max(0, Object.keys(data.pillars).indexOf(i.pillar)), data.pillars[i.pillar] || i.pillar), date, metaText(`#${i.id}`)], POST_STATUS[i.status] || ["pill-stop", i.status]));
    if (working.has(i.id)) c.append(el("p", "appr-result", "Aria is working on this one…"));

    if (form === "edit") c.append(editFields(i));
    else if (form) c.append(smallForm(i, form));
    else {
      const body = el("div", "ar-card-body");
      // Left: the hook, the call to action, the picture or video, why then, the hashtags
      const left = el("div", "ar-card-col");
      if (i.hook) left.append(el("blockquote", "ar-hook", i.hook));
      for (const x of [labelled("Call to action", i.cta), labelled("Picture or video", i.visual), i.date && i.timeWhy ? labelled("Why then", i.timeWhy) : null]) if (x) left.append(x);
      if (i.url) {
        const p = el("p", "ar-line");
        const a = el("a", "", i.url);
        a.href = i.url;
        a.target = "_blank";
        a.rel = "noopener";
        p.append(el("span", "ar-line-label", "Posted at"), a);
        left.append(p);
      }
      if (i.hashtags && i.hashtags.length) {
        const tags = el("div", "ar-tags");
        for (const h of i.hashtags) tags.append(el("span", "ar-tag", h));
        left.append(tags);
      }
      body.append(left);
      // Right: the captions as tabs, the chosen one shown (it's the one that goes out)
      const caps = i.captions || [];
      if (caps.length) {
        const right = el("div", "ar-card-col ar-cap-col");
        const tabs = el("div", "ar-tabs");
        tabs.setAttribute("role", "group");
        tabs.setAttribute("aria-label", "Caption version (the chosen one goes out)");
        caps.forEach((_, k) => {
          const b = el("button", "ar-tab" + ((i.chosen || 0) === k ? " on" : ""), `Caption ${k + 1}`);
          b.type = "button";
          b.setAttribute("aria-pressed", (i.chosen || 0) === k ? "true" : "false");
          b.addEventListener("click", () => (i.chosen || 0) !== k && act(`${i.id}/edit`, { chosen: k }, `Caption ${k + 1} is the one that goes out.`));
          tabs.append(b);
        });
        right.append(tabs, el("div", "cp-plain ar-caption", caps[i.chosen || 0] || caps[0]));
        body.append(right);
      }
      c.append(body);
      if (isOpen) {
        if (i.body) {
          c.append(el("h4", "dk-sub fn-sub", /reel|video|short|tiktok/i.test(i.format + i.platform) ? "Script" : "The post"));
          c.append(el("div", "cp-plain ar-body", i.body));
        }
        const st = steps(i);
        if (st) c.append(st);
        if (i.history && i.history.length) c.append(log(i));
      }
    }

    // Buttons: what gets it out first, then the rest
    const row = el("div", "actions ar-primary");
    const more = el("div", "actions ar-secondary");
    const { button, twice, link } = buttons(row);
    const second = buttons(more);
    if (form) {
      if (form === "edit") button("Save", "", () => saveEdit(c, i));
      button("Cancel", "ghost", () => {
        doing = null;
        draw();
      });
    } else {
      const live = !["posted", "dropped"].includes(i.status);
      button("Copy", "", () => copy(postText(i), "Post copied"));
      if (POST_AT[i.platform] && live) link("Open " + platformName(i.platform).replace(/ \(.*\)$/, ""), POST_AT[i.platform]);
      if (live && !i.socialId && !i.metricoolId) button(i.date ? "Change time" : "Plan", "ghost", () => openForm(i, "plan"));
      // (one or the other: Social or Metricool, so nothing goes out twice)
      if (live && !i.socialId && !i.metricoolId && data.socialCan.includes(i.platform)) {
        twice("Into Social", `Send to Social for approval?`, "ghost", () => act(`${i.id}/social`, {}, "In Social: it waits there for an admin's approval."));
      }
      if (i.socialId) link("Open in Social", `/portal/?view=social&post=${i.socialId}`).addEventListener("click", (e) => openSocial(e, i.socialId));
      if (live && data.ready.metricool && !i.metricoolId && !i.socialId && future(i)) {
        twice("Metricool draft", "Put it on Metricool as a draft?", "ghost", () => act(`${i.id}/metricool`, { autoPublish: false }, "On the Metricool calendar as a draft: add the picture or video there."));
        if (data.canDecide && data.autoOk.includes(i.platform)) {
          twice("Post by itself", `Post on ${platformName(i.platform)} ${whenText(i)} by itself?`, "ghost", () => act(`${i.id}/metricool`, { autoPublish: true }, `Set: Metricool posts it on ${platformName(i.platform)} ${whenText(i)}.`));
        }
      }
      if (i.body || (i.history && i.history.length)) second.button(isOpen ? "Hide script" : "Show script", "ghost", () => toggle(i));
      if (live) second.button("Edit", "ghost", () => openForm(i, "edit"));
      if (live) second.button("Tweak", "ghost", () => openForm(i, "tweak"));
      if (live) second.button("Full script", "ghost", (b) => write(b, `${i.id}/full`, {}, () => {
        open.add(i.id);
        K().toast("Written in full.");
      }));
      if (live) second.button("Outreach sequence", "ghost", (b) => write(b, `${i.id}/sequence`, {}, (o) => {
        open.add(i.id);
        for (const x of o.items || []) open.add(x.id);
        K().toast(o.items && o.items.length ? `Sequence written, with ${plural(o.items.length, "message set")} under To send.` : "Sequence written.");
      }));
      if (live) second.button("Posted", "ghost", () => openForm(i, "posted"));
      if (i.status === "dropped") second.button("Bring back", "ghost", () => act(`${i.id}/status`, { status: i.date ? "planned" : "idea" }, "Back on the list."));
      else if (i.status !== "posted") second.button("Drop", "ghost", () => act(`${i.id}/status`, { status: "dropped" }, "Dropped: it's under Dropped if you want it back."));
      if (i.status === "posted") second.button("Not posted", "ghost", () => act(`${i.id}/status`, { status: i.date ? "planned" : "idea" }, "Back to planned."));
      second.twice("Remove", "Take it off the list?", "ghost", () => act(`${i.id}/remove`, {}, "Taken off Aria's list."));
    }
    c.append(row);
    if (more.children.length) c.append(more);
    return c;
  }

  function reachCard(i) {
    const isOpen = open.has(i.id);
    const form = doing && doing.id === i.id ? doing.what : null;
    const t = i.target || {};
    const c = el("article", "card cp-card fn-card ar-card ar-reach" + (["replied", "dropped"].includes(i.status) ? " done" : ""));
    // (one thing: never cut between pages, onescreen.js; its angles and buttons stay together; not in a short
    // window, as a post's)
    if (!short) c.setAttribute("data-os-keep", "");
    c.dataset.key = "a-" + i.id;
    c.dataset.sig = K().sig(i, isOpen, form, working.has(i.id), short);
    c.append(cardHead(i, t.name || t.handle || "Outreach", [metaText([platformName(i.platform), data.kinds[i.type] || i.type].filter(Boolean).join(" · ")), t.handle && t.name ? el("span", "ar-tag", t.handle) : null, i.forPost ? metaText(`for post #${i.forPost}`) : null, metaText(`#${i.id}`)], REACH_STATUS[i.status] || ["pill-stop", i.status]));
    for (const x of [labelled("Why them", i.why), labelled("What we know", t.notes)]) if (x) c.append(x);
    if (working.has(i.id)) c.append(el("p", "appr-result", "Aria is working on this one…"));
    if (form === "edit") c.append(editFields(i));
    else if (form) c.append(smallForm(i, form));
    else {
      // The three angles side by side, the chosen one marked; each copied on its own
      const grid = el("div", "ar-angles");
      for (const [key, name] of Object.entries(data.angles)) {
        const text = (i.angles || {})[key];
        if (!text) continue;
        const a = el("div", "ar-angle" + (i.chosen === key ? " on" : ""));
        const head = el("div", "ar-angle-head");
        head.append(el("span", "ar-abc", key), el("b", "", name));
        if (i.chosen === key) head.append(el("span", "pill-new", "Chosen"));
        const r = el("div", "actions");
        const { button } = buttons(r);
        button("Copy", "ghost", () => copy(text, `Angle ${key} copied`));
        if (i.chosen !== key && i.status === "drafted") button("Use this", "ghost", () => act(`${i.id}/edit`, { chosen: key }, `Angle ${key} chosen.`));
        a.append(head, el("p", "ar-angle-text", text), r);
        grid.append(a);
      }
      c.append(grid);
      const st = steps(i);
      if (st) c.append(st);
      if (isOpen && i.history && i.history.length) c.append(log(i));
    }

    const row = el("div", "actions ar-primary");
    const more = el("div", "actions ar-secondary");
    const { button, link } = buttons(row);
    const second = buttons(more);
    if (form) {
      if (form === "edit") button("Save", "", () => saveEdit(c, i));
      button("Cancel", "ghost", () => {
        doing = null;
        draw();
      });
    } else {
      const chosenText = (i.angles || {})[i.chosen] || "";
      if (chosenText) button("Copy chosen", "", () => copy(chosenText, `Angle ${i.chosen} copied`));
      const h = handleOf(t.handle);
      if (h && PROFILE_AT[i.platform]) link("Open profile", PROFILE_AT[i.platform](h));
      if (i.status === "drafted") button("Sent", "ghost", () => act(`${i.id}/status`, { status: "sent" }, "Marked sent. Press Replied when they answer."));
      if (i.status === "drafted" || i.status === "sent") button("Replied", "ghost", () => act(`${i.id}/status`, { status: "replied" }, "Marked replied."));
      if (i.status === "sent" || i.status === "replied") second.button("Not sent", "ghost", () => act(`${i.id}/status`, { status: "drafted" }, "Back to To send."));
      if (i.status !== "dropped") {
        second.button("Edit", "ghost", () => openForm(i, "edit"));
        second.button("Tweak", "ghost", () => openForm(i, "tweak"));
        second.button("Follow-up sequence", "ghost", (b) => write(b, `${i.id}/sequence`, {}, () => {
          open.add(i.id);
          K().toast("Follow-ups written: send them by hand if they don't answer.");
        }));
      }
      if (i.history && i.history.length) second.button(isOpen ? "Hide history" : "History", "ghost", () => toggle(i));
      if (i.status === "dropped") second.button("Bring back", "ghost", () => act(`${i.id}/status`, { status: "drafted" }, "Back to To send."));
      else if (i.status !== "replied") second.button("Drop", "ghost", () => act(`${i.id}/status`, { status: "dropped" }, "Dropped: it's under Dropped if you want it back."));
      second.twice("Remove", "Take it off the list?", "ghost", () => act(`${i.id}/remove`, {}, "Taken off Aria's list."));
    }
    c.append(row);
    if (more.children.length) c.append(more);
    return c;
  }

  function toggle(i) {
    if (open.has(i.id)) open.delete(i.id);
    else open.add(i.id);
    drawList();
  }

  function openForm(i, what) {
    doing = { id: i.id, what };
    drawList();
    const card = document.querySelector(`#aria-list [data-key="a-${i.id}"]`);
    const f = card && card.querySelector("input, textarea, select");
    if (f) f.focus();
  }

  // Social's post, opened in Portal (the same as its address)
  function openSocial(e, id) {
    if (!window.PortalPage || !window.PortalPage.go) return;
    e.preventDefault();
    window.PortalPage.go(`/portal/?view=social&post=${id}`);
  }

  // Plan (a day and time), Tweak (what to change), Posted (where it went)
  function smallForm(i, what) {
    const box = el("div", "appr-edit fn-edit ar-form");
    const grid = el("div", "cp-grid");
    const field = (label, input) => {
      const l = el("label", "cp-field");
      l.append(el("span", "", label), input);
      grid.append(l);
      return input;
    };
    const row = el("div", "actions");
    const { button } = buttons(row);
    if (what === "plan") {
      const d = el("input");
      d.type = "date";
      d.min = today();
      d.value = i.date || "";
      const t = el("input");
      t.type = "time";
      t.value = i.time || "18:00";
      field("Day (UK)", d);
      field("Time (UK)", t);
      box.append(grid);
      if (i.timeWhy) box.append(el("p", "card-foot", "Aria's reason: " + i.timeWhy));
      button("Save the time", "", async () => {
        if (!d.value) {
          d.focus();
          K().toast("Pick a day.");
          return;
        }
        const out = await act(`${i.id}/edit`, { date: d.value, time: t.value || null }, `Planned for ${dayName(d.value)}${t.value ? " at " + t.value : ""}.`);
        if (out) {
          doing = null;
          draw();
        }
      });
      if (i.date) {
        button("No day", "ghost", async () => {
          const out = await act(`${i.id}/edit`, { date: null, time: null }, "Back to ideas: no day.");
          if (out) {
            doing = null;
            draw();
          }
        });
      }
    } else if (what === "tweak") {
      const t = el("textarea");
      t.rows = 2;
      t.maxLength = 1500;
      t.placeholder = i.kind === "post" ? "e.g. a punchier hook, about vocals, less selling" : "e.g. shorter, mention their latest track";
      field("What to change", t);
      box.append(grid);
      button("Tweak it", "", (b) => {
        if (!t.value.trim()) {
          t.focus();
          K().toast("Say what to change first.");
          return;
        }
        const note = t.value.trim();
        doing = null;
        write(b, `${i.id}/tweak`, { note }, () => K().toast("Tweaked."));
      });
    } else if (what === "posted") {
      const u = el("input");
      u.type = "url";
      u.maxLength = 500;
      u.placeholder = "https://… (optional)";
      field("Its link, if you have it", u);
      box.append(grid);
      button("Mark posted", "", async () => {
        const url = u.value.trim();
        if (url && !/^https:\/\/\S+$/.test(url)) {
          u.focus();
          K().toast("The link starts with https://, or leave it empty.");
          return;
        }
        const out = await act(`${i.id}/status`, { status: "posted", url: url || undefined }, "Marked posted.");
        if (out) {
          doing = null;
          draw();
        }
      });
    }
    box.append(row);
    return box;
  }

  // The edit fields, filled from what's saved
  function editFields(i) {
    const box = el("div", "appr-edit fn-edit ar-form");
    const grid = el("div", "cp-grid");
    const field = (label, input, wide) => {
      const l = el("label", "cp-field" + (wide ? " fn-wide" : ""));
      l.append(el("span", "", label), input);
      grid.append(l);
    };
    const input = (key, value, max, type) => {
      const x = el("input");
      x.type = type || "text";
      x.value = value || "";
      if (max) x.maxLength = max;
      x.dataset.field = key;
      return x;
    };
    const area = (key, value, max, rows) => {
      const t = el("textarea");
      t.value = value || "";
      t.maxLength = max;
      t.rows = rows;
      t.dataset.field = key;
      return t;
    };
    const select = (key, options, value) => {
      const s = el("select");
      s.dataset.field = key;
      for (const [k, name] of Object.entries(options)) s.append(new Option(name, k, false, value === k));
      return s;
    };
    field("Platform", select("platform", data.platforms, i.platform));
    if (i.kind === "post") {
      field("Kind of post", select("pillar", data.pillars, i.pillar));
      field("Format", input("format", i.format, 40));
      field("Title", input("title", i.title, 120));
      field("Day (UK)", input("date", i.date, 0, "date"));
      field("Time (UK)", input("time", i.time, 0, "time"));
      field("Hook", area("hook", i.hook, 300, 2), true);
      field("Script or post", area("body", i.body, 6000, 8), true);
      for (let k = 0; k < 3; k++) {
        const t = area("caption", (i.captions || [])[k], 2200, 3);
        t.dataset.n = k;
        field(`Caption ${k + 1}`, t, true);
      }
      field("Call to action", area("cta", i.cta, 300, 2), true);
      field("Hashtags (spaces between)", input("hashtags", (i.hashtags || []).join(" "), 600), true);
      field("Picture or video", area("visual", i.visual, 600, 2), true);
    } else {
      const t = i.target || {};
      field("Name", input("name", t.name, 100));
      field("Handle", input("handle", t.handle, 100));
      field("What we know", area("notes", t.notes, 600, 2), true);
      for (const [key, name] of Object.entries(data.angles)) {
        const a = area("angle", (i.angles || {})[key], 1500, 4);
        a.dataset.n = key;
        field(`${key} · ${name}`, a, true);
      }
    }
    box.append(grid);
    return box;
  }

  async function saveEdit(c, i) {
    const body = {};
    const get = (k) => c.querySelector(`[data-field="${k}"]`);
    if (i.kind === "post") {
      for (const k of ["platform", "pillar", "format", "title", "hook", "body", "cta", "visual", "hashtags"]) body[k] = get(k).value;
      const caps = [...c.querySelectorAll('[data-field="caption"]')].map((t) => t.value.trim());
      body.captions = caps.filter(Boolean);
      if (!body.captions.length) {
        K().toast("Keep at least one caption.");
        return;
      }
      body.chosen = Math.min(i.chosen || 0, body.captions.length - 1);
      body.date = get("date").value || null;
      body.time = body.date ? get("time").value || null : null;
    } else {
      body.platform = get("platform").value;
      body.target = { name: get("name").value, handle: get("handle").value, notes: get("notes").value };
      body.angles = {};
      c.querySelectorAll('[data-field="angle"]').forEach((t) => (body.angles[t.dataset.n] = t.value));
    }
    const out = await act(`${i.id}/edit`, body, "Saved.");
    if (out) {
      doing = null;
      draw();
    }
  }

  // ===== The brand profile =====

  function drawProfile() {
    const box = $("aria-profile");
    if (box.contains(document.activeElement)) return;
    fillProfile(data.profile);
  }

  function fillProfile(p) {
    const box = $("aria-profile");
    const can = data.canDecide;
    const nodes = [];
    const grid = el("div", "cp-grid");
    const text = (key, label, max, rows) => {
      const l = el("label", "cp-field" + (rows ? " fn-wide" : ""));
      const i = rows ? el("textarea") : el("input");
      if (rows) i.rows = rows;
      else i.type = "text";
      i.maxLength = max;
      i.value = p[key] || "";
      i.dataset.prof = key;
      i.disabled = !can;
      l.append(el("span", "", label), i);
      grid.append(l);
    };
    text("brand", "Brand or name", 80);
    text("niche", "Niche or industry", 400, 2);
    text("audience", "Who it's for (the ideal follower or customer)", 400, 2);
    text("voice", "Voice and tone", 400, 2);
    text("offer", "Core offer or goal", 400, 2);
    nodes.push(grid);
    nodes.push(el("h4", "dk-sub fn-sub", "Platforms Aria writes for"));
    const plats = el("div", "ar-ticks");
    for (const [key, name] of Object.entries(data.platforms)) {
      const l = el("label", "cp-tick");
      const t = el("input");
      t.type = "checkbox";
      t.checked = p.platforms.includes(key);
      t.dataset.plat = key;
      t.disabled = !can;
      l.append(t, el("span", "", name));
      plats.append(l);
    }
    nodes.push(plats);
    nodes.push(el("h4", "dk-sub fn-sub", "The mix of posts (percent, adding up to 100)"));
    const mix = el("div", "cp-grid");
    for (const [key, name] of Object.entries(data.pillars)) {
      const l = el("label", "cp-field");
      const i = el("input");
      i.type = "number";
      i.min = 0;
      i.max = 100;
      i.step = 1;
      i.value = p.mix[key];
      i.dataset.mix = key;
      i.disabled = !can;
      l.append(el("span", "", name), i);
      mix.append(l);
    }
    nodes.push(mix);
    if (can) {
      const row = el("div", "actions");
      const save = el("button", "btn small", "Save the profile");
      save.type = "button";
      save.addEventListener("click", saveProfile);
      const reset = el("button", "btn small ghost", "Reset to the studio's");
      reset.type = "button";
      reset.addEventListener("click", () => {
        fillProfile(data.defaults);
        K().toast("The studio's profile is filled in: press Save the profile to keep it.");
      });
      row.append(save, reset);
      nodes.push(row);
    } else nodes.push(el("p", "card-foot", "An admin changes these, signed in to Portal in a browser."));
    box.replaceChildren(...nodes);
  }

  async function saveProfile() {
    const box = $("aria-profile");
    const body = { mix: {}, platforms: [] };
    box.querySelectorAll("[data-prof]").forEach((i) => (body[i.dataset.prof] = i.value));
    box.querySelectorAll("[data-plat]").forEach((i) => i.checked && body.platforms.push(i.dataset.plat));
    box.querySelectorAll("[data-mix]").forEach((i) => (body.mix[i.dataset.mix] = Number(i.value)));
    const sum = Object.values(body.mix).reduce((a, b) => a + b, 0);
    if (sum !== 100) {
      K().toast(`The mix must add up to 100 (it's ${sum}).`);
      return;
    }
    if (!body.platforms.length) {
      K().toast("Pick at least one platform.");
      return;
    }
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    try {
      await K().api("funnel/aria/profile", { body });
      K().toast("Aria's profile saved.");
      picked = null;
      await load();
    } catch (err) {
      if (err.message !== "signed out") K().toast(err.message);
    }
  }

  // ===== Wiring =====

  function wire() {
    const form = $("aria-ask");
    if (!form || form.dataset.wired) return;
    form.dataset.wired = "1";
    form.addEventListener("submit", ask);
    // (the Funnel's box sized again, as the Portal settles or a bar comes or goes: the dashboard with it; only
    // when its size changes, nothing on a timer)
    if (window.ResizeObserver && $("view-funnel")) new ResizeObserver(() => data && fit()).observe($("view-funnel"));
    // (a resize: the dashboard sized to the page again; made short or tall again, the cards drawn to suit)
    addEventListener("resize", () => {
      if (isShort() === short) return fit();
      short = isShort();
      fit();
      if (data && !doing) drawList();
    });
    $("aria-less").addEventListener("click", () => step(-1));
    $("aria-more").addEventListener("click", () => step(1));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();

  window.PortalAria = { load, setFilter };
})();
