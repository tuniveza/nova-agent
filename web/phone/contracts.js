// Nova Phone: Contracts and agreements (the user, 2 Nov 2026: "inside of nova phone on the nova invoicer area have a
// horizontal split button layout with one … saying contracts and agreements and one saying nova invoicer", then
// "please can the contract related ui be on one screen as much as possible and in a similar vein as … the invoicer",
// and "make sure it works sideways on the phone too"). Made the way Money (money.js, the Invoicer) is: the same totals
// strip, filters, list rows, steps as tabs at the top, sheets and fields, so the two tiles feel like one pair.
//   The list   drafts, waiting for a signature and signed at the top (a tap shows those); filters (All, Draft, Sent,
//              Signature due, Completed, Cancelled); a row opens that contract in place; + starts one from a template
//   A contract three steps as tabs at its top, kept there while the step scrolls under them:
//              Write  its title, the details that fill its blanks, the fee and terms, its clauses and who signs, saved
//                     as you go (each save a new version); sideways, the details and the clauses side by side
//              Agent  tell Nova Agent what to change ("payment terms to 60 days", "add a liability clause"): it
//                     changes the contract itself and says what it changed; the contract beside it (sideways) or above
//                     it (upright), drawn again after every change
//              Sign   where it is, who has signed, and what can be done now (send for signature, remind, a Google
//                     Doc, open to print, back to draft, cancel), the contract as the signer sees it, and its versions
//                     (Restore an older one while it's a draft)
// Sending, cancelling and removing are for an admin, as Money's approving is. Nova Agent never sends or signs.
//
// Its addresses: #contracts (?filter=draft|sent|signature_due|completed|cancelled)  #contracts/new (the templates)
//                #contracts/<id> (?tab=write|agent|sign; no tab: its next step)
// Everything comes from Nova Bot's /app/api/contracts (src/contracts.js there).
// Simpler, with Edit and a Guide (the user, 9 Dec 2026: "redo the contract ui on the nova phone and nova desk so it's a
// lot more sane and simplified to use but also highly customizable; also add an edit function and make it very easy to
// use with a guide"), the same as Nova Desk's Contracts (web/contracts/):
//   Edit    beside where it is: a draft opens Words on the page (tap a clause to change it, a yellow blank to fill it);
//           a sent one goes back to draft first (an admin); a signed one is copied into a new draft
//   Guide   what each stage is for, with a tip under each stage (on or off), shown once by itself
//   Words   one part at a time: the clauses (↑ ↓ to move, Copy, "Put in a detail"), Ask Nova Agent, or On the page
//   Details your own details too (a track title, a room…), used in any clause as {{its_name}}
//   Send    the main buttons first; the rest under More
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, row, list, field, empty, api, post, toast, confirm, form: sheetForm, busy, initials } = N;
  const A = "/app/api/contracts";
  const STATUS = { draft: ["Draft", ""], sent: ["Sent", ""], signature_due: ["Signature due", "warn"], completed: ["Completed", "ok"], cancelled: ["Cancelled", "bad"] };
  const COLOR = { draft: "grey", sent: "blue", signature_due: "amber", completed: "green", cancelled: "red" };
  const FILTERS = [["all", "All"], ["draft", "Draft"], ["sent", "Sent"], ["signature_due", "Due"], ["completed", "Signed"], ["cancelled", "Cancelled"]];
  const FILTER_SAY = { all: "Every contract", draft: "Drafts", sent: "Sent", signature_due: "Signature due", completed: "Completed", cancelled: "Cancelled" };
  const SIGNER = { pending: ["Not sent", ""], sent: ["Sent", ""], viewed: ["Opened", ""], signed: ["Signed", "ok"], declined: ["Declined", "bad"] };
  const ROLES = [["client", "Client"], ["studio", "Studio"], ["other", "Other"]];
  // A contract in guided stages, one after the other (the user, 2 Nov 2026: "can you make the contract creation; etc be
  // in guided stages that happen one after the other"), as the Invoicer's: each says what it's for, Next leads on
  const STEPS = [["who", "Who"], ["details", "Details"], ["words", "Words"], ["send", "Send"]];
  const STEP_SAY = { who: "Who it's between and who signs", details: "The project, the dates and the fee", words: "Its clauses, if you want to change them (or ask Nova Agent to)", send: "Check it, send it, sign it" };
  // (the old addresses still lead somewhere: Write → Who, Agent → Words, Sign → Send)
  const OLD_TAB = { write: "who", agent: "words", sign: "send" };
  // (the details that say who it's between, on Who; every other detail on Details)
  const WHO_KEYS = ["party_b_name", "party_b_email", "party_b_address", "party_a_name", "party_a_email"];
  // (the details' names, as the studio says them; any other detail gets its own key made readable)
  const LABELS = { party_a_name: "Studio (party A)", party_a_email: "Studio's email", party_b_name: "Client (party B)", party_b_email: "Client's email", party_b_address: "Client's address", project: "Project", start_date: "Start date", end_date: "End date", effective_date: "Starts on", sessions: "Sessions", tracks: "Songs", location: "Where", royalty_percent: "Royalty %", credit: "Credit as" };
  // (Nova Bot's own names for them, from the list, when it's been read)
  let FIELD_NAMES = {};
  const labelOf = (k) => LABELS[k] || FIELD_NAMES[k] || String(k).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  // (the fee and the payment terms are the pricing's, shown once there)
  const PRICED = ["fee", "deposit", "payment_terms"];
  const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
  const when = (v) => { const d = N.asDate(v); return d ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" }) : ""; };
  const toPence = (t) => { const s = String(t ?? "").replace(/[£,\s]/g, ""); const n = Number(s); return s !== "" && Number.isFinite(n) ? Math.round(n * 100) : NaN; };
  const pounds = (p) => (p == null || p === "" ? "" : ((Number(p) || 0) / 100).toFixed(2));
  const pill = (s) => { const [name, cls] = STATUS[s] || [s || "Draft", ""]; return `<span class="pill${cls ? ` ${cls}` : ""}">${esc(name)}</span>`; };
  const swap = (h) => history.replaceState(history.state, "", h);
  // (the API's names, either way it writes them)
  function norm(c) {
    if (!c) return c;
    const g = (a, b) => (c[a] !== undefined ? c[a] : c[b]);
    return {
      ...c, status: c.status || "draft", dueDate: g("dueDate", "due_date") || "", googleDocUrl: g("googleDocUrl", "google_doc_url") || "", googleDocId: g("googleDocId", "google_doc_id") || "",
      sentAt: g("sentAt", "sent_at"), completedAt: g("completedAt", "completed_at"), cancelledAt: g("cancelledAt", "cancelled_at"), updatedAt: g("updatedAt", "updated_at"),
      fields: typeof c.fields === "string" ? JSON.parse(c.fields || "{}") : c.fields || {}, clauses: typeof c.clauses === "string" ? JSON.parse(c.clauses || "[]") : c.clauses || [],
      pricing: typeof c.pricing === "string" ? JSON.parse(c.pricing || "{}") : c.pricing || {}, signatories: (c.signatories || []).map((s) => ({ ...s, signedAt: s.signedAt || s.signed_at, link: s.link || s.url || "" })),
    };
  }
  const draft = (c) => c.status === "draft";
  const waiting = (c) => c.status === "sent" || c.status === "signature_due";

  let filter = "all", listData = null;
  // (Words shows one part at a time: the clauses, the talk with Nova Agent, or the contract on the page)
  let wordsView = "clauses";
  // (what Nova Agent and you said about each contract, while the app is open)
  const chats = new Map();

  function where() {
    const h = location.hash.slice(1), qi = h.indexOf("?");
    return { parts: (qi < 0 ? h : h.slice(0, qi)).split("/").slice(1).filter(Boolean), ask: new URLSearchParams(qi < 0 ? "" : h.slice(qi + 1)) };
  }

  let shownStep = "";
  N.section({
    id: "contracts",
    shown() {
      const { parts, ask } = where();
      const step = parts[0] ? `${parts[0]}:${ask.get("tab") || ""}` : "list";
      if (step !== shownStep) N.scroller().scrollTop = 0;
      shownStep = step;
    },
    name: "Contracts and agreements",
    // (the bar's title: the whole name doesn't fit on one line beside its buttons, and a title never wraps)
    title: "Contracts",
    tile: "contracts",
    async draw(box, _path, ui) {
      await Promise.all([N.css("money.css"), N.css("contracts.css")]);
      const { parts, ask } = where();
      if (parts[0] && parts[0] !== "new" && /^\w[\w-]*$/.test(parts[0])) return drawContract(box, parts[0], ui, ask);
      return drawList(box, ui, ask, parts[0] === "new");
    },
  });

  // ---- The list ----
  const statsBar = (rows) => {
    const n = (f) => rows.filter(f).length;
    const due = n((c) => c.status === "signature_due");
    const one = (f, cls, b, sp, label) => `<button type="button" class="money-stat${cls}" data-f="${f}" aria-label="${esc(label)}"><b>${b}</b><span>${sp}</span></button>`;
    return `<div class="money-stats" data-pg-stay data-pg-pin>${one("draft", "", n(draft), "Drafts", "Show the drafts")}${one(due ? "signature_due" : "sent", due ? " bad" : "", n(waiting), due ? `To sign · ${due} due` : "To sign", "Show the ones waiting for a signature")}${one("completed", "", n((c) => c.status === "completed"), "Signed", "Show the signed ones")}</div>`;
  };
  const filtersBar = () => `<div class="money-filters ct-filters" data-chips data-pg-stay role="tablist" aria-label="Which contracts">${FILTERS.map(([f, l]) => `<button type="button" class="money-filter" role="tab" data-f="${f}" aria-selected="${f === filter}" aria-label="${esc(FILTER_SAY[f])}">${l}</button>`).join("")}</div>`;
  const rowOf = (c) => {
    const who = c.clientName || c.client_name || "";
    const signers = Number(c.signers) || 0, signed = Number(c.signed) || 0;
    return row({
      href: `#contracts/${encodeURIComponent(c.id)}`, lead: `<span class="av">${esc(initials(who || c.title))}</span>`, title: c.title || c.number || "A contract",
      text: [c.number, who, signers ? `${signed} of ${signers} signed` : "No one to sign yet"].filter(Boolean).join(" · "), end: pill(c.status), color: COLOR[c.status] || "grey", cls: "ct-row", card: true,
    }).replace("<li>", `<li class="ct-sw" data-ct="${esc(c.id)}">`).replace(/<\/li>$/, `${swBehind(c)}</li>`);
  };
  // ---- Removing one: swipe a row left (the user, 10 Dec 2026: "I can't delete contracts from the contracts ui …
  // shouldn't there be a slide and delete functionality in the contracts list"). The same as Money's invoice list: a
  // short swipe leaves Remove showing (a tap on it asks first); a long one asks at once. A draft or a cancelled one is
  // removed for good; one out for signing is cancelled first (its signing links stop working), then removed; a signed
  // one is kept, as the record of what was signed. Only an admin removes, as only an admin sends.
  const cantRemove = (c, admin) => (c.status === "completed" ? "Signed: kept as the record" : !admin ? "Only an admin removes" : "");
  const swBehind = (c) => { const no = cantRemove(c, !!listData?.canDecide); return `<span class="money-behind${no ? " no" : ""}">${no ? `<span>${esc(no)}</span>` : `<button type="button" class="money-rm" data-rm tabindex="-1">${icon("trash")}Remove</button>`}</span>`; };
  async function removeContract(c) {
    const name = c.number || "this contract";
    const text = waiting(c) ? "It's out for signing. Removing it cancels it first, so its signing links stop working, then removes it and its history for good."
      : c.status === "cancelled" ? "It was cancelled. It and its history are removed for good."
      : "The draft and its versions are removed for good. It was never sent.";
    if (!(await confirm({ title: `Remove ${name}?`, text, ok: waiting(c) ? `Yes, cancel and remove ${name}` : `Yes, remove ${name}`, danger: true }))) return false;
    const at = `${A}/${encodeURIComponent(c.id)}`;
    try {
      if (waiting(c)) await post(`${at}/cancel`, { note: "Removed" });
      await api(at, { method: "DELETE" });
    } catch (err) { toast(err.message, true); return false; }
    toast(`${name} removed`);
    return true;
  }
  const SW_OPEN = 104;
  let swOpen = null, swQuiet = 0;
  // (the click a finger makes letting go of a swipe does nothing; a new press starts afresh)
  addEventListener("pointerdown", () => { swQuiet = 0; }, true);
  addEventListener("click", (e) => { if (swQuiet && Date.now() - swQuiet < 700 && e.target.closest?.(".ct-sw")) { swQuiet = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  function slide(li, x, ease = true) {
    const r = li?.isConnected && li.querySelector(".row");
    if (!r) return;
    r.style.setProperty("transition", ease ? "transform .22s ease" : "none");
    if (x) r.style.setProperty("transform", `translateX(${x}px)`); else r.style.removeProperty("transform");
    li.classList.toggle("sw-on", !!x);
  }
  function shut() { slide(swOpen, 0); swOpen = null; }
  function wireSwipe(box) {
    const of = (li) => (listData.contracts || []).find((c) => String(c.id) === li?.dataset.ct);
    const tryRemove = async (li) => {
      const c = of(li);
      if (!c) return shut();
      const no = cantRemove(c, !!listData.canDecide);
      if (no) { shut(); return toast(no === "Only an admin removes" ? "Only an admin removes contracts." : `${c.number || "It"} is signed, so it's kept as the record of what was signed.`, true); }
      swOpen = li; slide(li, -li.clientWidth);
      if (await removeContract(c)) { swOpen = null; listData.contracts = listData.contracts.filter((x) => x !== c); N.show(); } else shut();
    };
    let p = null;
    box.addEventListener("pointerdown", (e) => {
      const li = e.target.closest(".ct-sw");
      if (!li || (e.pointerType === "mouse" && e.button !== 0) || e.target.closest("[data-rm]")) return;
      if (swOpen && swOpen !== li) shut();
      p = { li, id: e.pointerId, x0: e.clientX, y0: e.clientY, base: swOpen === li ? -SW_OPEN : 0, x: 0, mode: "", step: swOpen === li ? 1 : 0 };
    });
    box.addEventListener("pointermove", (e) => {
      if (!p || e.pointerId !== p.id) return;
      const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
      if (!p.mode) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { p = null; return; }
        if (Math.abs(dx) < 10) return;
        p.mode = "swipe";
        try { p.li.setPointerCapture(e.pointerId); } catch (err) {}
      }
      p.x = Math.max(-p.li.clientWidth, Math.min(0, p.base + dx));
      slide(p.li, p.x, false);
      // (a short buzz as Remove shows, a firmer one past the point where letting go asks at once)
      const step = p.x < -p.li.clientWidth * 0.55 ? 2 : p.x < -SW_OPEN / 2 ? 1 : 0;
      if (step > p.step) { try { navigator.vibrate?.(step === 2 ? 22 : 10); } catch (err) {} }
      p.step = step;
    });
    const end = (e) => {
      if (!p || e.pointerId !== p.id) return;
      const { li, x, mode } = p;
      p = null;
      if (mode !== "swipe") return;
      swQuiet = Date.now();
      if (e.type === "pointerup" && x < -li.clientWidth * 0.55) return tryRemove(li);
      if (e.type === "pointerup" && x < -SW_OPEN / 2) { swOpen = li; slide(li, -SW_OPEN); } else { if (swOpen === li) swOpen = null; slide(li, 0); }
    };
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
    box.addEventListener("dragstart", (e) => { if (e.target.closest?.(".ct-sw")) e.preventDefault(); });
    box.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-rm]");
      if (rm) { e.preventDefault(); e.stopPropagation(); return tryRemove(rm.closest(".ct-sw")); }
      // (a tap while a row shows Remove puts it back, and opens nothing)
      if (swOpen?.isConnected) { e.preventDefault(); e.stopPropagation(); shut(); }
    }, true);
  }
  function listHtml() {
    const rows = (listData.contracts || []).filter((c) => filter === "all" || c.status === filter || (filter === "sent" && c.status === "signature_due"));
    if (rows.length) return list(rows.map(rowOf));
    return (listData.contracts || []).length
      ? empty({ icon: "search", title: `No ${FILTER_SAY[filter].toLowerCase()} right now`, action: `<button type="button" class="btn" data-f="all">Show every contract</button>` })
      : empty({ icon: "edit", title: "No contracts yet", text: "Start one from a template: Nova Agent can change it for you as you talk.", action: `<button type="button" class="btn main" data-new>${icon("plus")} New contract</button>` });
  }
  async function drawList(box, ui, ask, picking) {
    ui.action({ icon: "plus", label: "New contract", run: () => pickTemplate() });
    if (ask.get("filter") && FILTERS.some(([f]) => f === ask.get("filter"))) filter = ask.get("filter");
    listData = await api(A);
    box.innerHTML = `${statsBar(listData.contracts || [])}${filtersBar()}<div data-ct-list>${listHtml()}</div>${(listData.contracts || []).length ? `<p class="ct-swipe-say">Swipe a contract left to remove it.</p>` : ""}`;
    swOpen = null;
    wireSwipe(box);
    box.addEventListener("click", (e) => {
      const f = e.target.closest("[data-f]");
      if (f) {
        filter = f.dataset.f;
        box.querySelectorAll("[data-chips] [data-f]").forEach((c) => c.setAttribute("aria-selected", String(c.dataset.f === filter)));
        box.querySelector("[data-ct-list]").innerHTML = listHtml();
        swap(filter === "all" ? "#contracts" : `#contracts?filter=${filter}`);
        N.scroller().scrollTop = 0;
        return;
      }
      if (e.target.closest("[data-new]")) pickTemplate();
    });
    if (picking) { swap("#contracts"); setTimeout(() => pickTemplate(), 0); }
  }
  // (a template's short name, so it fits its button whole: "Non-disclosure agreement (NDA)" → "NDA")
  const tplShort = (name) => { const n = String(name || ""), m = n.match(/\(([A-Z]{2,6})\)\s*$/); return m ? m[1] : n.replace(/\s+agreement$/i, ""); };
  async function pickTemplate() {
    let t = listData?.templates;
    if (!t) { try { listData = await api(A); t = listData.templates; } catch (err) { return toast(err.message, true); } }
    if (!t || !t.length) return toast("There are no templates to start from", true);
    // (one sheet: which template, and who it's for, so Who is done before it opens; the user, 2 Nov 2026: "reduce the
    // amount of clicks by substantial amount and the scrolling as well")
    return sheetForm(`<h2 class="sheet-title">New contract</h2>
      <form class="form" data-f novalidate>
        <fieldset class="field ct-tpls"><legend>From</legend><div class="ct-tpl-list" role="radiogroup" aria-label="Template">${t.map((x, i) => `<button type="button" class="chip ct-tpl" role="radio" data-tpl="${esc(x.id)}" aria-checked="${i === 0}" aria-label="${esc(x.name)}">${esc(tplShort(x.name))}</button>`).join("")}</div></fieldset>
        ${field({ label: "Client's name", name: "name", attrs: 'maxlength="120" autocomplete="off"' })}
        ${field({ label: "Client's email", name: "email", type: "email", attrs: 'maxlength="200" autocomplete="off"' })}
        <p class="form-said bad" role="status"></p>
        <div class="btns"><button class="btn main wide" type="submit">Start it</button><button type="button" class="btn wide" data-agent>${icon("agent")} Ask Agent to write it</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div>
      </form>`, (el, done) => {
      const fm = el.querySelector("[data-f]"), said = el.querySelector(".form-said");
      let tpl = t[0].id;
      // (Agent writes it from what's said and puts it here, a draft: the words wait in its box, never sent by themselves)
      el.querySelector("[data-agent]").onclick = () => {
        const name = fm.elements.name.value.trim(), email = fm.elements.email.value.trim(), kind = (t.find((x) => x.id === tpl) || t[0]).name;
        done(null);
        const words = `Write a ${String(kind).toLowerCase()}${name ? ` for ${name}` : ""}${email ? ` (${email})` : ""}: `;
        if (N.agentSay) N.agentSay(words); else location.hash = `#agent?say=${encodeURIComponent(words)}`;
      };
      el.querySelector(".ct-tpl-list").addEventListener("click", (e) => { const b = e.target.closest("[data-tpl]"); if (!b) return; tpl = b.dataset.tpl; for (const x of el.querySelectorAll("[data-tpl]")) x.setAttribute("aria-checked", String(x === b)); });
      el.querySelector("[data-no]").onclick = () => done(null);
      fm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = fm.elements.name.value.trim(), email = fm.elements.email.value.trim();
        if (email && !EMAIL_OK.test(email)) { said.textContent = "That email doesn't look right."; return; }
        try {
          const r = await busy(fm.querySelector("[type=submit]"), "Starting…", () => post(A, { template: tpl, fields: { ...(name ? { party_b_name: name } : {}), ...(email ? { party_b_email: email } : {}) } }));
          const c = norm(r.contract || r);
          done(true);
          toast(`${c.number || "Contract"} started`);
          // (it opens on the first stage that still needs something)
          location.hash = `#contracts/${encodeURIComponent(c.id)}`;
        } catch (err) { said.textContent = err.message; }
      });
    });
  }

  // ---- A contract ----
  const stripHtml = (c) => {
    const signers = c.signatories.length, signed = c.signatories.filter((s) => s.status === "signed").length;
    return `<div class="ct-strip" data-pg-stay data-ct-strip>${pill(c.status)}<span class="ct-strip-say" data-ct-say-state><button type="button" class="ct-link ct-verlink" data-versions aria-label="Version ${esc(c.version || 1)}: see its versions">Version ${esc(c.version || 1)}</button> · ${signers ? `${signed} of ${signers} signed` : "no one to sign yet"}${c.missing?.length ? ` · ${c.missing.length} to fill` : ""}</span><button type="button" class="btn quiet money-small ct-guide" data-ct-guide aria-label="Guide: how Contracts works">?</button></div>`;
  };
  const tabsHtml = (on, c) => { const done = doneOf(c); return `<nav class="money-tabs ct-tabs" data-pg-stay data-pg-pin aria-label="The contract's stages">${STEPS.map(([s, l], n) => `<a class="money-tab${done.has(s) ? " money-done" : ""}" href="#contracts/${encodeURIComponent(c.id)}?tab=${s}" data-step="${s}"${s === on ? ' aria-current="page"' : ""}><b aria-hidden="true">${done.has(s) ? "✓" : n + 1}</b>${l}${done.has(s) ? '<span class="sr"> (done)</span>' : ""}</a>`).join("")}</nav>`; };
  // (a stage is done when what it asks for is there: Who when the client's name and email are and someone signs;
  // Details when nothing's left to fill; Words once it's sent; Send once everyone has signed)
  const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  function doneOf(c) {
    const d = new Set();
    if (c.fields.party_b_name && EMAIL_OK.test(c.fields.party_b_email || "") && c.signatories.length) d.add("who");
    if (d.has("who") && !(c.missing || []).some((m) => !WHO_KEYS.includes(m.key))) d.add("details");
    if (!draft(c) && c.status !== "cancelled") d.add("words");
    if (c.status === "completed") d.add("send");
    return d;
  }
  // (where it opens: a draft at its first stage not done yet, anything sent on Send)
  const nextStage = (c) => { if (!draft(c)) return "send"; const d = doneOf(c); return ["who", "details"].find((s) => !d.has(s)) || "send"; };
  // (what the stage is for and its tip in one slim box, so the stage itself has the room: the user, 10 Dec 2026, "make
  // all areas on contract more viewable")
  const stageHead = (s) => { const n = STEPS.findIndex(([x]) => x === s); return `<p class="money-stagehead ct-stagehead"><b>Stage ${n + 1} of ${STEPS.length}</b> · ${esc(STEP_SAY[s])}${tipsOn() ? `<span class="ct-tip">${esc(TIP[s])}</span>` : ""}</p>`; };
  // (a tip under each stage, on until it's turned off in the Guide)
  const TIP = {
    who: "Tip: the client's email is where their signing link goes. You sign for the studio.",
    details: "Tip: yellow words in the contract are still blank. Tap one on Words → On the page to fill it.",
    words: "Tip: On the page shows the contract. Tap any clause there to change its words.",
    send: "Tip: Send + sign sends it, then opens your own signing page straight away.",
  };
  const pref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const tipsOn = () => pref("nova-contracts-tips", "on") === "on";
  // (Details leads on to Send: Words, changing the clauses, is there in the tabs when it's wanted)
  const nextBtn = (s) => { const n = STEPS.findIndex(([x]) => x === s), to = s === "details" ? STEPS[3] : STEPS[n + 1]; return to ? `<button type="button" class="btn wide money-next ct-next" data-go="${to[0]}">Next: ${to[1]} ${icon("next")}</button>` : ""; };
  const lockedNote = (c) => (draft(c) ? "" : `<p class="money-say small muted ct-locked">${icon("clock")} It's ${esc((STATUS[c.status] || [c.status])[0].toLowerCase())}: to change it, <button type="button" class="ct-link" data-ct-edit>press Edit</button>.</p>`);
  // (the contract as the signer sees it: a page to print, and its PDF)
  const docSrc = (c) => `${A}/${encodeURIComponent(c.id)}/document`;
  const pdfSrc = (c) => `${A}/${encodeURIComponent(c.id)}/pdf`;
  // The boxes a step scrolls in (.ct-scroll): the edge with more beyond it fades, as on the Invoicer's list, and the
  // Nova bar on the tiles follows the box last scrolled (else the shown step's first box with more in it). Only a
  // scroll or a change of size does anything; nothing runs while idle.
  function boxes(body) {
    let last = null, soon = 0;
    const shown = () => [...body.querySelectorAll(".ct-pane:not([hidden]).ct-scroll, .ct-pane:not([hidden]) .ct-scroll")].filter((el) => el.clientHeight && el.scrollHeight - el.clientHeight > 2);
    const edge = (el) => {
      const more = el.scrollHeight - el.clientHeight > 2;
      el.classList.toggle("sc-up", more && el.scrollTop > 2);
      el.classList.toggle("sc-down", more && el.scrollTop + el.clientHeight < el.scrollHeight - 2);
    };
    body.edges = () => { soon = 0; for (const el of body.querySelectorAll(".ct-pane:not([hidden]).ct-scroll, .ct-pane:not([hidden]) .ct-scroll")) edge(el); };
    const later = () => { if (!soon) soon = requestAnimationFrame(body.edges); };
    body.addEventListener("scroll", (e) => { if (e.target.classList?.contains("ct-scroll")) { last = e.target; later(); } }, { capture: true, passive: true });
    if (window.ResizeObserver) { const ro = new ResizeObserver(later); for (const el of body.querySelectorAll(".ct-scroll")) ro.observe(el); }
    new MutationObserver(later).observe(body, { childList: true, subtree: true });
    body.railPick = () => (last && last.isConnected && !last.closest("[hidden]") && last.scrollHeight - last.clientHeight > 2 ? last : shown()[0] || body);
    requestAnimationFrame(body.edges);
  }

  async function drawContract(box, id, ui, ask) {
    ui.back(filter === "all" ? "#contracts" : `#contracts?filter=${filter}`);
    const [data, all] = await Promise.all([api(`${A}/${encodeURIComponent(id)}`), listData ? Promise.resolve(listData) : api(A).catch(() => null)]);
    if (all) { listData = all; FIELD_NAMES = all.fields || FIELD_NAMES; }
    let C = norm(data.contract);
    data.providers = data.providers || all?.providers || {};
    const canDecide = !!data.canDecide;
    ui.title(C.number || "Contract");
    // (Edit in the title bar, so the contract keeps the room under it)
    ui.action({ icon: "edit", label: "Edit this contract", run: () => edit() });
    // (its step: the one asked for, else the one it's at)
    const asked = OLD_TAB[ask.get("tab")] || ask.get("tab");
    const tab = STEPS.some(([s]) => s === asked) ? asked : nextStage(C);
    // (one screen, never scrolled as a whole (the user, 2 Nov 2026: "no offscreen and if there needs to be it's a
    // scrollable area within a set boundary much like the invoicer", "the least amount of scrolling and clicking"):
    // the steps and where it is stay put at the top; under them each part of a step scrolls inside its own box, the
    // Nova bar following the one being scrolled)
    const pane = (s, html) => `<div class="ct-pane ct-stage ct-pane-${s}" data-pane="${s}"${tab === s ? "" : " hidden"}>${stageHead(s)}${html}${nextBtn(s)}</div>`;
    box.innerHTML = `<div class="ct-head">${tabsHtml(tab, C)}${stripHtml(C)}</div>
      <div class="ct-body" data-own-rail>${pane("who", whoHtml(C))}${pane("details", detailsHtml(C))}${pane("words", wordsHtml(C, data.html || ""))}${pane("send", signHtml(C, data, canDecide))}</div>`;
    if (!ask.get("tab") || OLD_TAB[ask.get("tab")]) swap(`#contracts/${encodeURIComponent(C.id)}?tab=${tab}`);
    const body = box.querySelector(".ct-body");
    boxes(body);
    // (a change saved: the strip and the contract's picture drawn again; the steps' buttons when one is shown next)
    const set = (c, html) => {
      C = norm(c);
      const s = box.querySelector("[data-ct-strip]");
      if (s) s.outerHTML = stripHtml(C);
      if (html) for (const d of box.querySelectorAll("[data-ct-doc]")) d.innerHTML = html;
      const k = box.querySelector("[data-ct-clauses]");
      if (k) k.innerHTML = clausesHtml(C);
      // (the stages' ticks follow what's filled in)
      const d = doneOf(C);
      box.querySelectorAll(".ct-tabs .money-tab").forEach((a, n) => { const on = d.has(a.dataset.step); a.classList.toggle("money-done", on); a.querySelector("b").textContent = on ? "✓" : n + 1; });
      stale = true;
    };
    let stale = false;
    // (the steps: one tap each, drawn in place; the contract's pictures drawn again if it changed meanwhile)
    const showStep = (s) => {
      box.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== s; });
      box.querySelectorAll(".ct-tabs .money-tab").forEach((a) => (a.dataset.step === s ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
      swap(`#contracts/${encodeURIComponent(C.id)}?tab=${s}`);
      shownStep = `${C.id}:${s}`;
      // (Send shows the contract as it is now: drawn again if it changed meanwhile)
      if (stale && s === "send") { stale = false; N.show(); return; }
      const pane = box.querySelector(`[data-pane="${s}"]`);
      for (const el of [pane, ...pane.querySelectorAll(".ct-scroll")]) el.scrollTop = el.matches("[data-ct-msgs]") ? el.scrollHeight : 0;
      body.edges?.();
      if (s === "words" && !matchMedia("(pointer: coarse)").matches) box.querySelector("[data-ct-say]")?.focus({ preventScroll: true });
    };
    box.querySelector(".ct-tabs").addEventListener("click", (e) => {
      const a = e.target.closest(".money-tab");
      if (!a) return;
      e.preventDefault();
      if (a.getAttribute("aria-current") !== "page") showStep(a.dataset.step);
    });
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) { e.preventDefault(); showStep(b.dataset.go); } });
    wireWrite(box, () => C, set, canDecide);
    wireAgent(box, () => C, set);
    wireSign(box, () => C, data, canDecide);
    // Words: one part at a time
    const setView = (v) => {
      wordsView = v;
      box.querySelectorAll("[data-wv]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.wv === v)));
      box.querySelectorAll("[data-wv-pane]").forEach((p) => { p.hidden = p.dataset.wvPane !== v; });
      const m = box.querySelector("[data-ct-msgs]");
      if (v === "talk" && m) requestAnimationFrame(() => { m.scrollTop = m.scrollHeight; });
      body.edges?.();
    };
    // Edit: any contract, from anywhere
    const edit = async () => {
      if (draft(C)) {
        if (!box.querySelector('[data-pane="words"]:not([hidden])')) showStep("words");
        setView("page");
        toast("Tap a clause to change it. Yellow means still blank.");
        return;
      }
      if (C.status === "completed") {
        if (!(await confirm({ title: "Make a copy to change?", text: "It's signed by everyone, so it can never change. A copy is a new draft with the same details, fee and clauses, ready to change and send.", ok: "Make a copy" }))) return;
        return copyContract(C);
      }
      if (!canDecide) return toast("An admin can take it back to draft so it can change.", true);
      if (!(await confirm({ title: "Back to draft to change it?", text: "Signing stops: the signers' links stop working and any signatures so far are cleared. Change it, then send it again.", ok: "Back to draft" }))) return;
      try { await post(`${A}/${encodeURIComponent(C.id)}/draft`); toast(`${C.number || "It"} is a draft again`); wordsView = "page"; swap(`#contracts/${encodeURIComponent(C.id)}?tab=words`); N.show(); } catch (err) { toast(err.message, true); }
    };
    // (a yellow blank in the contract: to its box, on Who or Details; before a tap on its clause opens the clause)
    box.addEventListener("click", (e) => {
      const mark = e.target.closest("[data-ct-doc] .nc-missing");
      if (!mark || !draft(C)) return;
      const name = mark.textContent.replace(/^\[|\]$/g, "").trim().toLowerCase();
      const m = (C.missing || []).find((x) => String(x.name || "").toLowerCase() === name || labelOf(x.key).toLowerCase() === name);
      if (!m) return;
      e.stopPropagation(); e.preventDefault();
      showStep(WHO_KEYS.includes(m.key) ? "who" : "details");
      const inp = box.querySelector(`[data-ct-form] [name="f:${CSS.escape(m.key)}"]`);
      if (inp) { inp.scrollIntoView({ block: "center" }); inp.focus({ preventScroll: true }); }
    }, true);
    box.addEventListener("click", async (e) => {
      const t = e.target;
      if (t.closest("[data-ct-edit]")) { edit(); return; }
      if (t.closest("[data-ct-guide]")) { guide(showStep); return; }
      const v = t.closest("[data-wv]");
      if (v) { setView(v.dataset.wv); return; }
      const mo = t.closest("[data-ct-more]");
      if (mo) { const m = box.querySelector("[data-ct-more-box]"); if (m) { m.hidden = !m.hidden; mo.setAttribute("aria-expanded", String(!m.hidden)); body.edges?.(); } return; }
      if (t.closest("[data-ct-own]")) { ownDetails(C); return; }
      const mv = t.closest("[data-ct-move]");
      if (mv) {
        const i = Number(mv.dataset.ctMove), j = i + Number(mv.dataset.by);
        if (j < 0 || j >= C.clauses.length) return;
        const next = C.clauses.slice(); [next[i], next[j]] = [next[j], next[i]];
        try { const r = await busy(mv, "…", () => patch(C, { clauses: next, note: `Moved: ${C.clauses[i].heading}` })); set(r.contract, r.html); toast("Clause moved"); } catch (err) { toast(err.message, true); }
      }
    });
    if (pref("nova-contracts-guide-seen", "") !== "1") setTimeout(() => guide(showStep), 400);
  }

  // Guide: what each stage is for; the tips under each stage on or off
  function guide(go) {
    setPref("nova-contracts-guide-seen", "1");
    const was = tipsOn();
    const step = (n, s, name, text) => `<li class="ct-gstep"><b class="ct-gn">${n}</b><span><b>${name}</b> ${text}</span><button type="button" class="btn money-small" data-gs="${s}">Go</button></li>`;
    return sheetForm(`<h2 class="sheet-title">How Contracts works</h2>
      <p class="sheet-text">Four stages, one after the other. A ✓ on a stage means it's done.</p>
      <ol class="list ct-guide-list">
        ${step(1, "who", "Who.", "The client's name and email, and who signs. You sign for the studio.")}
        ${step(2, "details", "Details.", "Fill the blanks: project, dates, fee. Add your own detail if one is missing.")}
        ${step(3, "words", "Words.", "Change the wording: tap a clause, move it with ↑ ↓, or ask Nova Agent.")}
        ${step(4, "send", "Send.", "Send it. Each signer gets a link. Sign now signs it straight away.")}
      </ol>
      <p class="sheet-text"><b>Edit</b> changes any contract. A sent one goes back to draft first. A signed one is copied.</p>
      ${N.choices({ label: "Tips under each stage", name: "tips", value: was ? "on" : "off", options: [["on", "On"], ["off", "Off"]] })}
      <div class="btns"><button type="button" class="btn main wide" data-no>Got it</button></div>`, (el, done) => {
      const finish = (s) => {
        const now = (el.querySelector('[name="tips"]:checked') || el.querySelector('[name="tips"]'))?.value || (was ? "on" : "off");
        setPref("nova-contracts-tips", now);
        done(true);
        if (s) go(s);
        if ((now === "on") !== was) N.show();
      };
      el.querySelector("[data-no]").onclick = () => finish(null);
      el.addEventListener("click", (e) => { const g = e.target.closest("[data-gs]"); if (g) finish(g.dataset.gs); });
    });
  }
  // A signed contract never changes: Edit makes a copy, a new draft with the same details, fee and clauses
  async function copyContract(c) {
    try {
      const r = await post(A, { template: c.template, fields: { ...(c.fields.party_b_name ? { party_b_name: c.fields.party_b_name } : {}), ...(c.fields.party_b_email ? { party_b_email: c.fields.party_b_email } : {}) } });
      const n = norm(r.contract || r);
      const fields = Object.fromEntries(Object.entries(c.fields).filter(([k]) => !PRICED.includes(k)));
      await patch(n, { title: `${c.title} (copy)`.slice(0, 200), fields, clauses: c.clauses, pricing: c.pricing, dueDate: null, note: `Copied from ${c.number}` });
      toast(`${n.number || "The copy"} made: change it, then send it`);
      listData = null;
      location.hash = `#contracts/${encodeURIComponent(n.id)}?tab=details`;
    } catch (err) { toast(err.message, true); }
  }
  // Your own details: a name and what it says, used in any clause as {{its_name}} ("Put in a detail" on a clause)
  const keyFor = (name) => String(name).toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  function ownDetails(c) {
    const own = ownKeys(c);
    return sheetForm(`<h2 class="sheet-title">Your own details</h2>
      <p class="sheet-text">A detail the template doesn't have, like a track title. Put it in a clause with “Put in a detail”.</p>
      ${own.length ? `<ul class="list ct-own-list">${own.map((k) => `<li><span class="ct-who"><b>${esc(labelOf(k))}</b><span>${esc(c.fields[k])}</span></span><button type="button" class="btn quiet money-small" data-drop="${esc(k)}">Remove</button></li>`).join("")}</ul>` : ""}
      <form class="form" data-f novalidate>
        ${field({ label: "Its name", name: "name", attrs: 'maxlength="40" autocomplete="off" placeholder="Track title"' })}
        ${field({ label: "What it says", name: "value", attrs: 'maxlength="2000" autocomplete="off" placeholder="The Walkthrough"' })}
        <p class="form-said bad" role="status"></p>
        <div class="btns"><button class="btn main wide" type="submit">Add it</button><button type="button" class="btn quiet wide" data-no>Close</button></div>
      </form>`, (el, done) => {
      const fm = el.querySelector("[data-f]"), said = el.querySelector(".form-said");
      el.querySelector("[data-no]").onclick = () => done(null);
      el.addEventListener("click", async (e) => {
        const d = e.target.closest("[data-drop]");
        if (!d) return;
        try { await busy(d, "…", () => patch(c, { fields: { [d.dataset.drop]: null }, note: `Took off: ${labelOf(d.dataset.drop)}` })); done(true); toast(`${labelOf(d.dataset.drop)} taken off`); N.show(); } catch (err) { said.textContent = err.message; }
      });
      fm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = fm.elements.name.value.trim(), value = fm.elements.value.value.trim(), key = keyFor(name);
        if (!key) { said.textContent = "Give it a name with letters in it."; return; }
        if (PRICED.includes(key)) { said.textContent = "That one comes from the fee boxes: use those."; return; }
        if (!value) { said.textContent = "Say what it says, too."; return; }
        try { await busy(fm.querySelector("[type=submit]"), "Adding…", () => patch(c, { fields: { [key]: value }, note: `Added a detail: ${name}` })); LABELS[key] = LABELS[key] || name; done(true); toast(`“${name}” added`); N.show(); } catch (err) { said.textContent = err.message; }
      });
    });
  }

  // ---- Who and Details: saved as you go (each save a new version) ----
  const fieldOf = (c, k, miss, lock) => field({ label: `${labelOf(k)}${miss.has(k) ? " ·\u00a0to fill" : ""}`, name: `f:${k}`, type: /_date$/.test(k) ? "date" : /_email$/.test(k) ? "email" : "text", value: c.fields[k] ?? "", attrs: `maxlength="300" autocomplete="off"${lock}` });
  const signersHtml = (c) => `<div class="money-top"><h3 class="money-h">Who signs · ${c.signatories.length}</h3>${draft(c) ? `<button type="button" class="btn money-small" data-signer="new">${icon("plus")} Add</button>` : ""}</div>
    ${c.signatories.length ? `<ul class="list ct-signers">${c.signatories.map((s) => `<li><button type="button" class="ct-signer" data-content-card data-signer="${esc(s.id)}"><span class="av">${esc(initials(s.name))}</span><span class="ct-who"><b>${esc(s.name || s.email)}</b><span>${esc(roleSay(s))} · ${esc(s.email || "")}</span></span>${signerPill(s)}</button></li>`).join("")}</ul>` : `<p class="money-say muted">No one to sign yet: add the client.</p>`}`;
  function whoHtml(c) {
    const lock = draft(c) ? "" : " disabled", miss = new Set((c.missing || []).map((m) => m.key));
    const keys = WHO_KEYS.filter((k) => k in c.fields || miss.has(k) || k === "party_b_name" || k === "party_b_email");
    return `<div class="ct-scroll ct-stage-body ct-two">${lockedNote(c)}
      <form class="form ct-form" data-ct-form novalidate><div class="ct-grid">${keys.map((k) => fieldOf(c, k, miss, lock)).join("")}</div><p class="form-said small muted" role="status" data-ct-said>${draft(c) ? "Saved as you go." : ""}</p></form>
      <div class="ct-col">${signersHtml(c)}</div></div>`;
  }
  function detailsHtml(c) {
    const lock = draft(c) ? "" : " disabled", miss = new Set((c.missing || []).map((m) => m.key));
    // (the ones still to fill first, so they're on the first screen)
    const keys = [...new Set([...(c.missing || []).map((m) => m.key), ...Object.keys(c.fields)])].filter((k) => !PRICED.includes(k) && !WHO_KEYS.includes(k));
    const p = c.pricing || {};
    return `<div class="ct-scroll ct-stage-body">${lockedNote(c)}
      <form class="form ct-form" data-ct-form novalidate>
        ${field({ label: "Title", name: "title", value: c.title || "", attrs: `maxlength="160" autocomplete="off"${lock}` })}
        <div class="ct-grid">${keys.map((k) => fieldOf(c, k, miss, lock)).join("")}</div>
        ${draft(c) ? `<button type="button" class="btn quiet money-small ct-own" data-ct-own>${icon("plus")} Your own detail${ownKeys(c).length ? ` · ${ownKeys(c).length}` : ""}</button>` : ""}
        <div class="ct-grid ct-price">
          ${field({ label: "Fee (£)", name: "p:amount", value: pounds(p.amountPence), attrs: `inputmode="decimal" autocomplete="off"${lock}` })}
          ${field({ label: "Deposit %", name: "p:deposit", type: "number", value: p.depositPercent ?? "", attrs: `min="0" max="100" step="1"${lock}` })}
          ${field({ label: "Payment terms", name: "p:terms", value: p.paymentTerms || "", attrs: `maxlength="120" autocomplete="off"${lock}` })}
          ${field({ label: "Sign by", name: "dueDate", type: "date", value: String(c.dueDate || "").slice(0, 10), attrs: lock })}
        </div>
        <p class="form-said small muted" role="status" data-ct-said>${draft(c) ? "Saved as you go." : ""}</p>
      </form></div>`;
  }
  // (a clause's words in full, as they'll read: each {{blank}} its value, or its name in yellow while it's empty; the
  // user, 10 Dec 2026: "text in any area is seeable")
  const valueOf = (c, k) => {
    const p = c.pricing || {}, gbp = (n) => `£${((Number(n) || 0) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (k === "fee") return p.amountPence > 0 ? gbp(p.amountPence) : "";
    if (k === "deposit") return p.amountPence > 0 && p.depositPercent > 0 ? `${gbp(Math.round((p.amountPence * p.depositPercent) / 100))} (${p.depositPercent}%)` : p.depositPercent === 0 ? "nothing" : "";
    if (k === "payment_terms") return p.paymentTerms || "";
    if (k === "governing_law") return c.fields?.[k] || "England and Wales";
    return String(c.fields?.[k] ?? "").trim();
  };
  const blanksIn = (c, text) => esc(String(text || "")).replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => { const v = valueOf(c, k); return v ? `<i class="ct-filled">${esc(v)}</i>` : `<mark class="ct-blank">${esc(labelOf(k))}</mark>`; });
  // (a detail the templates don't have: one the studio added itself)
  const ownKeys = (c) => Object.keys(c.fields).filter((k) => !LABELS[k] && !FIELD_NAMES[k] && !PRICED.includes(k));
  const clausesHtml = (c) => `<div class="money-top"><h3 class="money-h">Clauses · ${c.clauses.length}</h3>${draft(c) ? `<button type="button" class="btn money-small" data-clause="new">${icon("plus")} Add</button>` : ""}<button type="button" class="btn money-small" data-ct-allwords>${icon("book")} All words</button></div>
    ${c.clauses.length ? `<ul class="list ct-clauses">${c.clauses.map((k, i) => `<li class="ct-clause-li"><button type="button" class="ct-clause" data-content-card data-clause="${esc(k.id)}"><b>${i + 1}. ${esc(k.heading || "Clause")}</b><span>${blanksIn(c, k.body)}</span></button>${draft(c) ? `<span class="ct-moves"><button type="button" class="icon-btn ct-mv" data-ct-move="${i}" data-by="-1"${i ? "" : " disabled"} aria-label="Move ${esc(k.heading)} up">↑</button><button type="button" class="icon-btn ct-mv" data-ct-move="${i}" data-by="1"${i < c.clauses.length - 1 ? "" : " disabled"} aria-label="Move ${esc(k.heading)} down">↓</button></span>` : ""}</li>`).join("")}</ul>` : `<p class="money-say muted">No clauses yet: add one, or ask Nova Agent to.</p>`}`;
  // (whoever made the contract signs it for the studio (the user, 2 Nov 2026: "the signature can be for whoever made
  // the contract"): Nova Bot adds them when it's made; marked You here, and offered first when the studio's signer
  // has been taken off)
  const meNow = () => { try { return N.me?.() || {}; } catch { return {}; } };
  const mine = (s) => !!s.email && String(s.email).toLowerCase() === String(meNow().email || "").toLowerCase();
  const roleSay = (s) => `${mine(s) ? "You · " : ""}${(ROLES.find(([r]) => r === s.role) || [0, s.role || ""])[1]}`;
  const signerPill = (s) => { const [n, cls] = SIGNER[s.status] || [s.status || "Not sent", ""]; return `<span class="pill${cls ? ` ${cls}` : ""}">${esc(n)}</span>`; };
  async function patch(c, body) {
    return api(`${A}/${encodeURIComponent(c.id)}`, { method: "PATCH", body: JSON.stringify(body) });
  }
  function wireWrite(box, get, set, canDecide) {
    const forms = [...box.querySelectorAll("[data-ct-form]")], saids = [...box.querySelectorAll("[data-ct-said]")];
    const el = (n) => box.querySelector(`[data-ct-form] [name="${n}"]`);
    const say = (t, bad) => { for (const x of saids) { x.textContent = t; x.classList.toggle("bad", !!bad); } };
    // (each change saved by itself a moment after it's made: no Save button to forget)
    let soon = 0, saving = Promise.resolve();
    const save = () => {
      clearTimeout(soon);
      const c = get();
      if (!draft(c)) return;
      const fields = { ...c.fields };
      for (const x of box.querySelectorAll("[data-ct-form] [name^='f:']")) fields[x.name.slice(2)] = x.value.trim();
      const amount = el("p:amount").value.trim(), pence = amount === "" ? 0 : toPence(amount);
      if (Number.isNaN(pence)) { say("The fee isn't a number of pounds.", true); return; }
      const dep = el("p:deposit").value.trim();
      const pricing = { amountPence: pence, paymentTerms: el("p:terms").value.trim(), ...(dep === "" ? {} : { depositPercent: Math.max(0, Math.min(100, Math.round(Number(dep)))) }) };
      for (const k of PRICED) delete fields[k];
      const body = { title: el("title").value.trim() || c.title, fields, pricing, dueDate: el("dueDate").value || null, note: "Changed by hand" };
      say("Saving…");
      saving = saving.then(() => patch(c, body)).then((r) => { set(r.contract, r.html); say(`Saved · version ${get().version || ""}`.trim()); }, (err) => say(err.message, true));
    };
    for (const f of forms) {
      f.addEventListener("input", () => { clearTimeout(soon); soon = setTimeout(save, 1200); });
      f.addEventListener("change", save);
      f.addEventListener("submit", (e) => { e.preventDefault(); save(); });
    }
    // (Next, or another stage, saves what's being typed first)
    box.querySelector(".ct-tabs")?.addEventListener("click", () => { if (soon) save(); }, true);
    box.addEventListener("click", (e) => { if (soon && e.target.closest("[data-go]")) save(); }, true);
    box.addEventListener("click", async (e) => {
      const k = e.target.closest("[data-clause]"), s = e.target.closest("[data-signer]"), d = e.target.closest("[data-ct-delete]");
      if (k) { await saving; editClause(get(), k.dataset.clause); }
      else if (s) { await saving; editSigner(get(), s.dataset.signer); }
      else if (d && canDecide) { if (await removeContract(get())) location.hash = "#contracts"; }
    });
  }
  function editClause(c, id) {
    const at = c.clauses.findIndex((k) => String(k.id) === String(id)), k = at < 0 ? { heading: "", body: "" } : c.clauses[at];
    const can = draft(c);
    return sheetForm(`<h2 class="sheet-title">${at < 0 ? "A new clause" : `${at + 1}. ${esc(k.heading || "Clause")}`}</h2>
      <form class="form" data-f novalidate>
        ${field({ label: "Heading", name: "heading", value: k.heading || "", required: true, attrs: `maxlength="120" autocomplete="off"${can ? "" : " disabled"}` })}
        ${field({ label: "What it says", name: "body", type: "textarea", rows: 5, value: k.body || "", required: true, attrs: `maxlength="6000"${can ? "" : " disabled"}` })}
        ${can ? `<div class="ct-ins"><p class="small muted">Put in a detail</p><div class="ct-ins-list">${[...new Set([...Object.keys(c.fields), ...(c.missing || []).map((m) => m.key), ...PRICED])].map((f) => `<button type="button" class="chip ct-chip" data-ins="${esc(f)}">${esc(labelOf(f))}</button>`).join("")}</div></div>` : ""}
        <p class="form-said bad" role="status"></p>
        <div class="btns">${can ? `<button class="btn main wide" type="submit">${at < 0 ? "Add the clause" : "Save the clause"}</button>${at < 0 ? "" : `<button type="button" class="btn wide" data-dup>Copy the clause</button><button type="button" class="btn danger wide" data-del>Remove the clause</button>`}` : ""}<button type="button" class="btn quiet wide" data-no>${can ? "Cancel" : "Close"}</button></div>
      </form>`, (el, done) => {
      const fm = el.querySelector("[data-f]"), said = el.querySelector(".form-said");
      el.querySelector("[data-no]").onclick = () => done(null);
      const send = async (clauses, words, said2, note, btn) => {
        try { await busy(btn, words, () => patch(c, { clauses, note })); done(true); toast(said2); N.show(); } catch (err) { said.textContent = err.message; }
      };
      el.querySelector("[data-del]")?.addEventListener("click", (e) => send(c.clauses.filter((_, i) => i !== at), "Removing…", "Clause removed", `Removed: ${k.heading}`, e.currentTarget));
      el.querySelector("[data-dup]")?.addEventListener("click", (e) => { const next = c.clauses.slice(); next.splice(at + 1, 0, { id: `c${Date.now().toString(36)}`, heading: `${fm.elements.heading.value.trim() || k.heading} (copy)`, body: fm.elements.body.value.trim() || k.body }); send(next, "Copying…", "Clause copied", `Copied: ${k.heading}`, e.currentTarget); });
      // (a detail put in where the cursor was, as {{its_name}}: the contract shows what it says)
      let lastBox = fm.elements.body;
      fm.elements.heading.addEventListener("focus", () => { lastBox = fm.elements.heading; });
      fm.elements.body.addEventListener("focus", () => { lastBox = fm.elements.body; });
      el.querySelector(".ct-ins")?.addEventListener("click", (e) => {
        const b = e.target.closest("[data-ins]"); if (!b) return;
        const bx = lastBox, put = `{{${b.dataset.ins}}}`, st = bx.selectionStart ?? bx.value.length, en = bx.selectionEnd ?? st;
        bx.value = bx.value.slice(0, st) + put + bx.value.slice(en);
        bx.focus(); bx.setSelectionRange(st + put.length, st + put.length);
      });
      fm.addEventListener("submit", (e) => {
        e.preventDefault();
        const heading = fm.elements.heading.value.trim(), body = fm.elements.body.value.trim();
        if (!heading || !body) { said.textContent = "Give it a heading and its words."; return; }
        const next = c.clauses.slice();
        if (at < 0) next.push({ id: `c${Date.now().toString(36)}`, heading, body }); else next[at] = { ...k, heading, body };
        send(next, at < 0 ? "Adding…" : "Saving…", at < 0 ? "Clause added" : "Clause saved", `${at < 0 ? "Added" : "Changed"}: ${heading}`, fm.querySelector("[type=submit]"));
      });
    });
  }
  function editSigner(c, id) {
    const s = id === "new" ? null : c.signatories.find((x) => String(x.id) === String(id));
    if (s) {
      return sheetForm(`<h2 class="sheet-title">${esc(s.name || s.email)}</h2><p class="sheet-text">${esc(roleSay(s))} · ${esc(s.email || "")} · ${esc((SIGNER[s.status] || [s.status])[0])}${s.signedAt ? ` ${esc(when(s.signedAt))}` : ""}</p>
        <div class="btns">${s.link ? `<button type="button" class="btn wide" data-copy>${icon("link")} Copy their signing link</button>` : ""}${draft(c) ? `<button type="button" class="btn danger wide" data-del>Take them off</button>` : ""}<button type="button" class="btn quiet wide" data-no>Close</button></div>`, (el, done) => {
        el.querySelector("[data-no]").onclick = () => done(null);
        el.querySelector("[data-copy]")?.addEventListener("click", () => { copy(s.link); done(true); });
        el.querySelector("[data-del]")?.addEventListener("click", async (e) => {
          try { await busy(e.currentTarget, "Taking them off…", () => api(`${A}/${encodeURIComponent(c.id)}/signatories/${encodeURIComponent(s.id)}`, { method: "DELETE" })); done(true); toast(`${s.name || "Signer"} taken off`); N.show(); } catch (err) { toast(err.message, true); }
        });
      });
    }
    const me = meNow();
    const client = c.signatories.some((x) => x.role === "client") ? null : { name: c.fields.party_b_name || "", email: c.fields.party_b_email || "", role: "client" };
    const studio = c.signatories.some((x) => x.role === "studio") || !me.email ? null : { name: me.display_name || "", email: me.email, role: "studio" };
    const pre = client || studio || { name: "", email: "", role: "studio" };
    return sheetForm(`<h2 class="sheet-title">Who else signs</h2>
      <form class="form" data-f novalidate>
        ${field({ label: "Name", name: "name", value: pre.name, required: true, attrs: 'maxlength="120" autocomplete="off"' })}
        ${field({ label: "Email", name: "email", type: "email", value: pre.email, required: true, attrs: 'maxlength="200"' })}
        ${N.choices({ label: "Signs as", name: "role", value: pre.role, options: ROLES })}
        <p class="form-said bad" role="status"></p>
        <div class="btns"><button class="btn main wide" type="submit">Add them</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div>
      </form>`, (el, done) => {
      const fm = el.querySelector("[data-f]"), said = el.querySelector(".form-said");
      el.querySelector("[data-no]").onclick = () => done(null);
      fm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = fm.elements.name.value.trim(), email = fm.elements.email.value.trim(), role = fm.elements.role.value || "client";
        if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { said.textContent = "Their name and a real email, please."; return; }
        try { await busy(fm.querySelector("[type=submit]"), "Adding…", () => post(`${A}/${encodeURIComponent(c.id)}/signatories`, { name, email, role })); done(true); toast(`${name} added`); N.show(); } catch (err) { said.textContent = err.message; }
      });
    });
  }

  // ---- Agent: say what to change; it changes the contract and says what it did ----
  // (a tap puts the words in the box to send or change; the words short so two sit on a line)
  const SUGGEST = [["Terms to 60 days", "Change the payment terms to 60 days"], ["Add a liability clause", "Add a liability clause"], ["Simpler words", "Make the language simpler and shorter"], ["Fee to £500", "Change the fee to £500"]];
  const bubble = (m) => `<div class="ct-msg ${m.role === "me" ? "me" : "nova"}${m.bad ? " bad" : ""}"><p>${esc(m.text)}</p>${m.changes?.length ? `<ul class="ct-changes">${m.changes.map((x) => `<li>${icon("check")}<span>${esc(x.summary || x.tool)}</span></li>`).join("")}</ul>` : ""}</div>`;
  function wordsHtml(c, html) {
    const talk = chats.get(String(c.id)) || [];
    const views = [["clauses", "Clauses"], ["talk", "Ask Agent"], ["page", "On the page"]];
    const hid = (v) => (wordsView === v ? "" : " hidden");
    return `<div class="ct-scroll ct-stage-body">${lockedNote(c)}
      <div class="ct-seg" role="tablist" aria-label="Words">${views.map(([v, l]) => `<button type="button" role="tab" class="chip" data-wv="${v}" aria-selected="${wordsView === v}">${l}</button>`).join("")}</div>
      <div class="ct-wv" data-wv-pane="clauses"${hid("clauses")}><div class="ct-col" data-ct-clauses>${clausesHtml(c)}</div></div>
      <div class="ct-wv" data-wv-pane="talk"${hid("talk")}><div class="ct-talk">
        <div class="ct-msgs" data-ct-msgs aria-live="polite">${talk.length ? talk.map(bubble).join("") : `<div class="ct-msg nova"><p>${draft(c) ? "Tell me what to change and I'll change the contract itself: the terms, the fee, a clause, who signs." : "It's out for signing, so I can't change it now. Press Edit, then tell me what to change."}</p></div>`}</div>
        ${draft(c) ? `<div class="ct-suggest" data-chips>${SUGGEST.map(([l, w]) => `<button type="button" class="chip ct-chip" data-suggest="${esc(w)}" aria-label="Ask: ${esc(w)}">${esc(l)}</button>`).join("")}</div>
        <form class="ct-ask" data-ct-ask novalidate><label class="sr" for="ct-say">What to change</label><textarea class="input ct-say" id="ct-say" data-ct-say rows="1" maxlength="2000" placeholder="What should change?"></textarea><button type="submit" class="btn main ct-send" data-ct-send aria-label="Send to Nova Agent">${icon("send")}</button></form>` : ""}
      </div></div>
      <div class="ct-wv" data-wv-pane="page"${hid("page")}><p class="money-say small muted ct-page-say">${draft(c) ? "Tap a clause to change it. Yellow means still blank: tap it to fill it in." : "Press Edit to change it."}</p><div class="ct-doc ct-tap" data-ct-doc>${html}</div></div>
    </div>`;
  }
  function wireAgent(box, get, set) {
    // (the talk opens on what was said last)
    const m0 = box.querySelector("[data-ct-msgs]");
    if (m0) requestAnimationFrame(() => { m0.scrollTop = m0.scrollHeight; });
    const fm = box.querySelector("[data-ct-ask]");
    if (!fm) return;
    const say = fm.querySelector("[data-ct-say]"), msgs = box.querySelector("[data-ct-msgs]");
    box.querySelector(".ct-suggest")?.addEventListener("click", (e) => { const b = e.target.closest("[data-suggest]"); if (b) { say.value = b.dataset.suggest; say.focus(); say.dispatchEvent(new Event("input", { bubbles: true })); } });
    say.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); fm.requestSubmit(); } });
    fm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = say.value.trim();
      if (!text) { say.focus(); return; }
      const c = get(), key = String(c.id);
      const talk = chats.get(key) || [];
      chats.set(key, talk);
      const history = talk.slice(-12).map((m) => ({ role: m.role === "me" ? "user" : "assistant", text: m.text }));
      talk.push({ role: "me", text });
      if (talk.length === 1) msgs.innerHTML = "";
      msgs.insertAdjacentHTML("beforeend", bubble(talk[talk.length - 1]) + `<div class="ct-msg nova ct-thinking" data-thinking><p>Changing it…</p></div>`);
      say.value = "";
      say.dispatchEvent(new Event("input", { bubbles: true }));
      // (what was just said, and the box to write in, kept in view: sideways the contract beside it is taller)
      const into = () => { msgs.scrollTop = msgs.scrollHeight; };
      into();
      const btn = fm.querySelector("[data-ct-send]");
      btn.disabled = true;
      try {
        const r = await post(`${A}/${encodeURIComponent(c.id)}/agent`, { message: text, history });
        const m = { role: "nova", text: r.reply || (r.changes?.length ? "Done." : "Nothing changed."), changes: r.changes || [] };
        talk.push(m);
        msgs.querySelector("[data-thinking]")?.remove();
        msgs.insertAdjacentHTML("beforeend", bubble(m));
        if (r.contract) set(r.contract, r.html);
        if (m.changes.length) toast(`${m.changes.length} change${m.changes.length === 1 ? "" : "s"} made`);
      } catch (err) {
        msgs.querySelector("[data-thinking]")?.remove();
        const m = { role: "nova", text: err.message, bad: true };
        talk.push(m);
        msgs.insertAdjacentHTML("beforeend", bubble(m));
        toast(err.message, true);
      } finally { btn.disabled = false; into(); }
    });
  }

  // ---- Sign: where it is, who has signed, what can be done now; the contract; its versions ----
  function stateSay(c) {
    const left = c.signatories.filter((s) => s.status !== "signed").length;
    if (c.status === "draft") return c.signatories.length ? "Not sent yet." : "Not sent yet: add who signs on Who.";
    if (c.status === "sent") return `Sent${c.sentAt ? ` ${when(c.sentAt)}` : ""}: waiting for ${left} of ${c.signatories.length}.`;
    if (c.status === "signature_due") return `Signature due${c.dueDate ? ` since ${day(c.dueDate)}` : ""}: waiting for ${left} of ${c.signatories.length}.`;
    if (c.status === "completed") return `Signed by everyone${c.completedAt ? ` · ${when(c.completedAt)}` : ""}.`;
    return `Cancelled${c.cancelledAt ? ` ${when(c.cancelledAt)}` : ""}${c.cancel_note || c.cancelNote ? `: ${c.cancel_note || c.cancelNote}` : "."}`;
  }
  // (the buttons, first: a drawing over a short name, all on one or two lines; the main one stands out)
  const act = (cls, attrs, ic, name, label) => `<button type="button" class="btn ct-act${cls}" ${attrs}${label ? ` aria-label="${esc(label)}"` : ""}>${icon(ic)}<span>${name}</span></button>`;
  const actLink = (href, ic, name, label) => `<a class="btn ct-act" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(label)}">${icon(ic)}<span>${name}</span></a>`;
  function signHtml(c, data, canDecide) {
    const b = [];
    const missing = c.missing || [];
    // (one tap sends it; when you sign too, the same tap opens your signing page once it's sent)
    const meSigns = c.signatories.some(mine);
    if (draft(c) && canDecide) b.push(act(" main", `data-act="send"${missing.length || !c.signatories.length ? " disabled" : ""}`, "send", meSigns ? "Send + sign" : "Send", meSigns ? "Send it, then sign it yourself" : "Send it to sign"));
    const meToSign = waiting(c) && c.signatories.some((s) => mine(s) && !["signed", "declined"].includes(s.status));
    if (meToSign) b.push(act(" main", "data-signme", "edit", "Sign now", "Sign it now, yourself"));
    if (waiting(c) && canDecide) b.push(act(meToSign ? "" : " main", 'data-act="remind"', "bell", "Remind", "Remind who hasn't signed"));
    b.push(c.googleDocUrl ? actLink(c.googleDocUrl, "link", "Google Doc", "Open the Google Doc") : act("", 'data-act="google"', "plus", "Google Doc", "Make a Google Doc of it"));
    if (c.googleDocUrl && draft(c)) b.push(act("", 'data-act="google"', "refresh", "Update Doc", "Update the Google Doc"));
    // (the PDF kept on the phone, or shared from it: the user, 10 Dec 2026, "be able to download and share as pdf")
    b.push(act(" ct-keep", 'data-pdf="save"', "download", "PDF", "Download it as a PDF"));
    b.push(act(" ct-keep", 'data-pdf="share"', "share", "Share", "Share it as a PDF"));
    b.push(act("", "data-ct-copyall", "notes", "Copy all", "Copy all its words"));
    b.push(act("", "data-ct-allwords", "book", "All words", draft(c) ? "See, change, copy or paste all its words at once" : "See and copy all its words"));
    b.push(actLink(docSrc(c), "eye", "Print", "Open it to print"));
    if ((waiting(c) || c.status === "cancelled") && canDecide) b.push(act("", 'data-act="draft"', "edit", "To draft", "Back to draft"));
    if ((waiting(c) || draft(c)) && canDecide && c.status !== "draft") b.push(act(" danger", 'data-act="cancel"', "close", "Cancel", "Cancel it"));
    if (c.status !== "completed" && canDecide) b.push(act(" quiet", "data-ct-delete", "trash", "Remove", draft(c) ? "Remove this draft" : waiting(c) ? "Cancel and remove it" : "Remove it"));
    // (simpler: the main buttons and the PDF first; the rest under More)
    const isMain = (h) => / main"| ct-keep"/.test(h) || /data-act="(send|remind)"|data-signme/.test(h);
    const first = b.filter(Boolean).filter(isMain), rest = b.filter(Boolean).filter((h) => !isMain(h));
    const html = data.html || "";
    return `<div class="ct-split ct-scroll">
      <div class="ct-col ct-scroll">
        <div class="ct-acts">${first.join("")}${rest.length ? act("", 'data-ct-more aria-expanded="false"', "more", "More", "More: Google Doc, print, back to draft, cancel, remove") : ""}</div>
        ${rest.length ? `<div class="ct-acts ct-more" data-ct-more-box hidden>${rest.join("")}</div>` : ""}
        <div class="card ct-state"><p class="money-sumline">${esc(stateSay(c))}</p>${!canDecide && (draft(c) || waiting(c)) ? `<p class="small muted">An admin sends it, reminds and cancels.</p>` : ""}
          ${draft(c) && canDecide && !missing.length && c.signatories.length ? `<p class="small muted ct-sendmore"><button type="button" class="ct-link" data-act="sendmore">Send with a note${(data.providers || {}).dropboxSign ? " or through Dropbox Sign" : ""}</button></p>` : ""}
          ${draft(c) && missing.length ? `<p class="ct-missing small">${icon("edit")} Send waits for ${missing.length === 1 ? "one blank" : `${missing.length} blanks`}: ${esc(missing.map((m) => m.name).join(", "))}.</p><button type="button" class="btn money-small ct-fillin" data-go="${missing.some((m) => WHO_KEYS.includes(m.key)) ? "who" : "details"}">${icon("edit")} Fill ${missing.length === 1 ? "it" : "them"} in</button>` : ""}
          ${c.signatories.length ? `<ul class="ct-signlist">${[...c.signatories].sort((x, y) => mine(y) - mine(x)).map((s) => `<li><span class="ct-who"><b>${esc(s.name || s.email)}${mine(s) ? ` <small class="muted">(you)</small>` : ""}</b><span>${esc(s.email || "")}${s.signedAt ? ` · ${esc(when(s.signedAt))}` : ""}</span></span>${signerPill(s)}${mine(s) && waiting(c) && !["signed", "declined"].includes(s.status) ? `<button type="button" class="btn main ct-signme" data-signme>${icon("edit")} Sign now</button>` : ""}${s.link ? `<button type="button" class="icon-btn ct-copy" data-copy="${esc(s.link)}" aria-label="Copy ${esc(s.name || "their")} signing link">${icon("link")}</button>` : ""}</li>`).join("")}</ul>` : `<button type="button" class="btn wide" data-go="who">${icon("user")} Add who signs</button>`}
        </div>
      </div>
      <div class="ct-doc ct-full ct-scroll" data-ct-doc>${html}</div>
    </div>`;
  }
  // Sign it now: your own signing page, the one the email links to, in a sheet here (the user, 2 Nov 2026: a "Sign
  // it now" button next to your name). Signing there is the real thing; closing the sheet shows where it's got to.
  async function signMe(c, btn) {
    let url;
    try { url = (await busy(btn, "Opening…", () => post(`${A}/${encodeURIComponent(c.id)}/signme`, {}))).url; } catch (err) { return toast(err.message, true); }
    if (!url) return toast("Couldn't open your signing page", true);
    await sheetForm(`<h2 class="sheet-title">Sign ${esc(c.number || "it")}</h2>
      <iframe class="ct-signframe" src="${esc(url)}" title="Your signing page"></iframe>
      <div class="btns"><button type="button" class="btn quiet wide" data-no>Close</button></div>`, (el, done) => { el.querySelector("[data-no]").onclick = () => done(true); });
    N.show();
  }
  // (its versions, in a sheet: looked at now and then, so they don't take room from the contract)
  function versionsSheet(c, versions) {
    return sheetForm(`<h2 class="sheet-title">Versions · ${versions.length}</h2>
      <ul class="list ct-versions">${versions.slice(0, 30).map((v) => `<li><div class="ct-ver"><span class="ct-who"><b>v${esc(v.version)} · ${esc(v.note || "Changed")}</b><span>${esc([v.by, when(v.at)].filter(Boolean).join(" · "))}</span></span>${draft(c) && Number(v.version) !== Number(c.version) ? `<button type="button" class="btn money-small" data-restore="${esc(v.version)}">Restore</button>` : Number(v.version) === Number(c.version) ? `<span class="pill">Now</span>` : ""}</div></li>`).join("")}</ul>
      <p class="sheet-text">${draft(c) ? "Restore puts it back as it was then, as a new version: nothing is lost." : "Restoring is for drafts: Back to draft first."}</p>
      <div class="btns"><button type="button" class="btn quiet wide" data-no>Close</button></div>`, (el, done) => {
      el.querySelector("[data-no]").onclick = () => done(null);
      el.addEventListener("click", async (e) => {
        const rs = e.target.closest("[data-restore]");
        if (!rs) return;
        const v = rs.dataset.restore;
        try { await busy(rs, "Restoring…", () => post(`${A}/${encodeURIComponent(c.id)}/restore`, { version: Number(v) })); done(true); toast(`Version ${v} restored`); N.show(); } catch (err) { toast(err.message, true); }
      });
    });
  }
  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => toast("Signing link copied"), () => toast("Couldn't copy here: the link is " + text, true));
  }
  // ---- The PDF, kept or shared; all its words at once (the user, 10 Dec 2026: "the contract functionality needs to be
  // complete; with entire editing, entire copying, entire pasting … be able to download and share as pdf") ----
  const fileName = (c) => `${String(c.number || "contract").replace(/[^\w-]+/g, "-")} ${String(c.title || "").replace(/[\\/:*?"<>|]+/g, " ").trim()}`.trim().slice(0, 90) + ".pdf";
  async function pdfFile(c) {
    const r = await fetch(pdfSrc(c), { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) throw new Error(r.status === 401 ? "Sign in again to get the PDF." : `The PDF didn't come (${r.status}).`);
    if (!/application\/pdf/.test(r.headers.get("Content-Type") || "")) return null;
    return new File([await r.blob()], fileName(c), { type: "application/pdf" });
  }
  function saveFile(file) {
    const url = URL.createObjectURL(file), a = document.createElement("a");
    a.href = url; a.download = file.name; a.rel = "noopener";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  async function doPdf(c, how, btn) {
    let file;
    try { file = await busy(btn, how === "share" ? "Making it…" : "Saving…", () => pdfFile(c)); } catch (err) { return toast(err.message, true); }
    // (no PDF maker just now: it opens ready to print, where Save as PDF makes one)
    if (!file) { window.open(docSrc(c), "_blank", "noopener"); return toast("It opened ready to print: choose Save as PDF there", true); }
    if (how === "share") {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `${c.number || "Contract"}: ${c.title || ""}`.trim() }); return; } catch (err) { if (err && err.name === "AbortError") return; }
      }
      saveFile(file);
      return toast("This phone can't share files from here: it's saved, so share it from your files", true);
    }
    saveFile(file);
    toast(`${file.name} saved`);
  }
  // (the contract's words as text: each clause numbered, its heading on its own line, then its words)
  const asText = (clauses) => clauses.map((k, i) => `${i + 1}. ${String(k.heading || "Clause").trim()}\n${String(k.body || "").trim()}`).join("\n\n");
  // (text back into clauses: a line like "3. Heading", "3) Heading", "## Heading" or "Clause 3: Heading" starts one; with
  // none, each paragraph is one, its first short line the heading)
  function fromText(text, old = []) {
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    const head = /^\s*(?:(?:clause\s+)?\d{1,2}[.):]\s*|#{1,3}\s+)(.{1,200})$/i;
    const out = [];
    let cur = null;
    if (lines.some((l) => head.test(l))) {
      for (const l of lines) {
        const m = l.match(head);
        if (m) { cur = { heading: m[1].trim(), body: [] }; out.push(cur); } else if (cur) cur.body.push(l); else if (l.trim()) { cur = { heading: "Introduction", body: [l] }; out.push(cur); }
      }
    } else {
      for (const para of String(text || "").split(/\n\s*\n/)) {
        const ls = para.split("\n").map((x) => x.trim()).filter(Boolean);
        if (!ls.length) continue;
        const first = ls[0], short = first.length <= 80 && !/[.;:,]$/.test(first) && ls.length > 1;
        out.push({ heading: short ? first : `Clause ${out.length + 1}`, body: short ? ls.slice(1) : ls });
      }
    }
    const byHead = new Map(old.map((k) => [String(k.heading || "").trim().toLowerCase(), k.id]));
    const taken = new Set();
    return out.map((k) => {
      const body = (Array.isArray(k.body) ? k.body.join("\n") : k.body).replace(/\n{3,}/g, "\n\n").trim();
      let id = byHead.get(k.heading.toLowerCase());
      if (!id || taken.has(id)) id = `c${Date.now().toString(36)}${out.indexOf(k)}`;
      taken.add(id);
      return { id, heading: k.heading.slice(0, 200), body: body || k.heading };
    }).filter((k) => k.heading || k.body);
  }
  async function copyText(text, said) {
    try { await navigator.clipboard.writeText(text); toast(said); return true; } catch {
      // (an older phone or a closed permission: the words picked, ready for the phone's own Copy)
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
      document.body.append(ta); ta.select(); ta.setSelectionRange(0, text.length);
      let ok = false; try { ok = document.execCommand("copy"); } catch {}
      ta.remove();
      toast(ok ? said : "Couldn't copy here: open All words and copy from there", !ok);
      return ok;
    }
  }
  const docText = (box) => (box.querySelector("[data-ct-doc]")?.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
  function allWords(c, box) {
    const can = draft(c);
    return sheetForm(`<h2 class="sheet-title">All words · ${esc(c.number || "")}</h2>
      <p class="sheet-text">${can ? "Every clause at once. Change anything, paste a whole contract in, or copy it all. A line like “3. Heading” starts a clause; {{…}} are the blanks." : "Every clause at once, to read or copy. To change it, press Edit first."}</p>
      <form class="form ct-allform" data-f novalidate>
        <label class="sr" for="ct-all">All its words</label>
        <div class="ct-allbtns">
          <button type="button" class="btn" data-all="copy">${icon("notes")} Copy all</button>
          ${can ? `<button type="button" class="btn" data-all="paste">${icon("download")} Paste</button><button type="button" class="btn quiet" data-all="undo" hidden>Undo</button>` : ""}
          <button type="button" class="btn" data-all="copyfilled">${icon("check")} Copy as it reads</button>
        </div>
        <textarea class="input ct-all" id="ct-all" name="all" spellcheck="true" ${can ? "" : "readonly"}>${esc(asText(c.clauses))}</textarea>
        <p class="form-said small muted" role="status" data-said></p>
        <div class="btns">${can ? `<button class="btn main wide" type="submit">Save all</button>` : ""}<button type="button" class="btn quiet wide" data-no>${can ? "Cancel" : "Close"}</button></div>
      </form>`, (el, done) => {
      const fm = el.querySelector("[data-f]"), ta = fm.elements.all, said = el.querySelector("[data-said]");
      let before = "";
      const count = () => { const n = fromText(ta.value, c.clauses).length; said.textContent = `${n} clause${n === 1 ? "" : "s"} · ${ta.value.length.toLocaleString("en-GB")} letters`; said.classList.remove("bad"); };
      count();
      ta.addEventListener("input", count);
      el.querySelector("[data-no]").onclick = () => done(null);
      el.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-all]");
        if (!b) return;
        const job = b.dataset.all;
        if (job === "copy") return copyText(ta.value, "All its words copied");
        if (job === "copyfilled") return copyText(docText(box) || ta.value, "Copied as it reads");
        if (job === "undo") { ta.value = before; b.hidden = true; count(); return; }
        if (job === "paste") {
          let text = "";
          try { text = await navigator.clipboard.readText(); } catch {}
          if (!text.trim()) { ta.focus(); ta.select(); said.textContent = "Press and hold in the box, then Paste: this phone won't hand the copied words over directly."; return; }
          before = ta.value; ta.value = text.trim(); count();
          const u = el.querySelector('[data-all="undo"]'); if (u) u.hidden = false;
          toast("Pasted: check it, then Save all");
        }
      });
      fm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const clauses = fromText(ta.value, c.clauses);
        if (!clauses.length) { said.textContent = "There are no words to save."; said.classList.add("bad"); return; }
        if (clauses.length > 60) { said.textContent = "That's more than 60 clauses: join some together."; said.classList.add("bad"); return; }
        try { await busy(fm.querySelector("[type=submit]"), "Saving…", () => patch(c, { clauses, note: "Changed all its words" })); done(true); toast(`Saved: ${clauses.length} clauses`); N.show(); } catch (err) { said.textContent = err.message; said.classList.add("bad"); }
      });
    });
  }
  function wireSign(box, get, data, canDecide) {
    box.addEventListener("click", async (e) => {
      const pf = e.target.closest("[data-pdf]");
      if (pf) { doPdf(get(), pf.dataset.pdf, pf); return; }
      if (e.target.closest("[data-ct-copyall]")) { copyText(docText(box) || asText(get().clauses), "All its words copied"); return; }
      if (e.target.closest("[data-ct-allwords]")) { allWords(get(), box); return; }
      const cp = e.target.closest("[data-copy]");
      if (cp && cp.dataset.copy) { copy(cp.dataset.copy); return; }
      const me1 = e.target.closest("[data-signme]");
      if (me1) { signMe(get(), me1); return; }
      if (e.target.closest("[data-versions]")) { if ((data.versions || []).length) versionsSheet(get(), data.versions); else toast("This is its first version"); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const c = get(), at = `${A}/${encodeURIComponent(c.id)}`, act = b.dataset.act;
      try {
        if (act === "send") {
          const r = await busy(b, "Sending…", () => post(`${at}/send`, { via: "nova", message: "" }));
          if (r && r.problem) toast(r.problem, true); else toast(`${c.number || "It"} sent to sign`);
          const after = norm(r.contract || c);
          if (after.signatories.some((s) => mine(s) && !["signed", "declined"].includes(s.status)) && waiting(after)) return signMe(after, b);
          return N.show();
        }
        if (act === "sendmore") return sendSheet(c, data);
        if (act === "remind") { const r = await busy(b, "Reminding…", () => post(`${at}/remind`)); if (r && r.problem) toast(r.problem, true); else toast("Reminder sent"); return N.show(); }
        if (act === "google") {
          const r = await busy(b, c.googleDocUrl ? "Updating…" : "Making it…", () => post(`${at}/google`));
          const url = r.url || r.googleDocUrl;
          toast(c.googleDocUrl ? "Google Doc updated" : "Google Doc made", false, url ? { action: "Open", run: () => window.open(url, "_blank", "noopener") } : null);
          return N.show();
        }
        if (act === "draft") {
          if (!(await confirm({ title: "Back to draft?", text: "Signing stops: the signers' links stop working and any signatures so far are cleared. Change it, then send it again.", ok: "Back to draft" }))) return;
          await post(`${at}/draft`); toast(`${c.number || "It"} is a draft again`); return N.show();
        }
        if (act === "cancel") return cancelSheet(c);
      } catch (err) { toast(err.message, true); }
    });
  }
  function sendSheet(c, data) {
    if (!c.signatories.length) { toast("Add who signs first (on Who)", true); return; }
    const missing = c.signatories.filter((s) => !s.email);
    const prov = (data && data.providers) || listData?.providers || {};
    return sheetForm(`<h2 class="sheet-title">Send ${esc(c.number || "it")} to sign</h2><p class="sheet-text">${esc(c.signatories.map((s) => `${s.name} (${s.email || "no email"})`).join(", "))} each get an email with a link to read and sign it.</p>
      <form class="form" data-f novalidate>
        ${prov.dropboxSign ? N.choices({ label: "Signed with", name: "via", value: "nova", options: [["nova", "Nova's page"], ["dropbox_sign", "Dropbox Sign"]] }) : ""}
        ${field({ label: "A note in the email (optional)", name: "message", type: "textarea", rows: 2, attrs: 'maxlength="1000"' })}
        <p class="form-said bad" role="status">${missing.length ? esc(`${missing.map((s) => s.name).join(", ")} has no email.`) : ""}</p>
        <div class="btns"><button class="btn main wide" type="submit"${missing.length ? " disabled" : ""}>${icon("send")} Send it</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div>
      </form>`, (el, done) => {
      const fm = el.querySelector("[data-f]"), said = el.querySelector(".form-said");
      el.querySelector("[data-no]").onclick = () => done(null);
      fm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const r = await busy(fm.querySelector("[type=submit]"), "Sending…", () => post(`${A}/${encodeURIComponent(c.id)}/send`, { via: fm.elements.via?.value || "nova", message: fm.elements.message.value.trim() }));
          done(true);
          if (r && r.problem) toast(r.problem, true); else toast(`${c.number || "It"} sent to sign`);
          N.show();
        } catch (err) { said.textContent = err.message; }
      });
    });
  }
  function cancelSheet(c) {
    return sheetForm(`<h2 class="sheet-title">Cancel ${esc(c.number || "it")}?</h2><p class="sheet-text">Signing stops and the signers' links stop working. It stays in the list as cancelled.</p>
      <form class="form" data-f novalidate>${field({ label: "Why (optional)", name: "note", attrs: 'maxlength="500" autocomplete="off"' })}<p class="form-said bad" role="status"></p>
      <div class="btns"><button class="btn danger wide" type="submit">Cancel the contract</button><button type="button" class="btn quiet wide" data-no>Keep it</button></div></form>`, (el, done) => {
      const fm = el.querySelector("[data-f]"), said = el.querySelector(".form-said");
      el.querySelector("[data-no]").onclick = () => done(null);
      fm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try { await busy(fm.querySelector("[type=submit]"), "Cancelling…", () => post(`${A}/${encodeURIComponent(c.id)}/cancel`, { note: fm.elements.note.value.trim() })); done(true); toast(`${c.number || "It"} cancelled`); N.show(); } catch (err) { said.textContent = err.message; }
      });
    });
  }

})();
