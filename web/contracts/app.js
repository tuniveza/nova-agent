// Contracts and agreements on Nova Desk (the user, 9 Dec 2026: "redo the contract ui on the nova phone and nova desk so
// it's a lot more sane and simplified to use but also highly customizable; also add an edit function and make it very
// easy to use with a guide"). The same contracts, stages and buttons as Nova Phone's Contracts (phone/contracts.js),
// laid out for a computer: the contracts on the left, the contract in four stages in the middle, and the contract as the
// signer sees it on the right, where a click on a clause changes its words and a click on a yellow blank goes to its box.
//   Stages   Who (who it's between, who signs) → Details (the blanks, the fee, your own details) → Words (the clauses:
//            change, move, add, or ask Nova Agent) → Send (send, remind, sign now, Google Doc, back to draft, cancel)
//   Edit     changes any contract: a draft at once; a sent one goes back to draft first (an admin); a signed one is
//            copied into a new draft, since a signed contract never changes
//   Guide    what each stage is for, with a tip under each stage (on or off)
//   Layout   hide the list or the contract column, bigger or smaller words, tips on or off (kept in this browser)
// Sending, reminding, cancelling and removing are for an admin, as on Nova Phone; Nova Agent never sends or signs.
// Its address: #<id>?stage=who|details|words|send (no stage: the first one still needing something).

const $ = (id) => document.getElementById(id);
const A = "/app/api/contracts";
const STATUS = { draft: ["Draft", ""], sent: ["Sent", "info"], signature_due: ["Signature due", "warn"], completed: ["Signed", "ok"], cancelled: ["Cancelled", "bad"] };
const FILTERS = [["all", "All"], ["draft", "Drafts"], ["sent", "Sent"], ["signature_due", "Due"], ["completed", "Signed"], ["cancelled", "Cancelled"]];
const SIGNER = { pending: ["Not sent", ""], sent: ["Sent", "info"], viewed: ["Opened", "info"], signed: ["Signed", "ok"], declined: ["Declined", "bad"] };
const ROLES = [["client", "Client"], ["studio", "Studio"], ["other", "Other"]];
const STEPS = [["who", "Who"], ["details", "Details"], ["words", "Words"], ["send", "Send"]];
const STEP_SAY = { who: "Who it's between and who signs", details: "The blanks: the project, the dates and the fee", words: "Its clauses: change, move or add them, or ask Nova Agent", send: "Check it, send it, sign it" };
const TIP = {
  who: "Tip: the client's email is where their signing link goes. You sign for the studio.",
  details: "Tip: yellow words in the contract on the right are still blank. Click one to jump to its box.",
  words: "Tip: click any clause in the contract on the right to change its words.",
  send: "Tip: Send + sign sends it, then opens your own signing page straight away.",
};
const WHO_KEYS = ["party_b_name", "party_b_email", "party_b_address", "party_a_name", "party_a_email"];
const LABELS = { party_a_name: "Studio (party A)", party_a_email: "Studio's email", party_b_name: "Client (party B)", party_b_email: "Client's email", party_b_address: "Client's address", project: "Project", start_date: "Start date", end_date: "End date", effective_date: "Starts on", sessions: "Sessions", tracks: "Songs", location: "Where", royalty_percent: "Royalty %", credit: "Credit as" };
const PRICED = ["fee", "deposit", "payment_terms"];
const SUGGEST = [["Terms to 60 days", "Change the payment terms to 60 days"], ["Add a liability clause", "Add a liability clause"], ["Simpler words", "Make the language simpler and shorter"], ["Fee to £500", "Change the fee to £500"]];
const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

let data = null; // the last /contracts answer: the list, counts, templates, fields, providers
let FIELD_NAMES = {};
let filter = "all", search = "";
let C = null, D = null; // the open contract (normalised) and its whole answer (html, versions, canDecide)
let stage = "who";
let wordsView = "clauses"; // Words: the clauses, or the talk with Nova Agent
let me = {};
const chats = new Map();

// ---- Layout: kept in this browser ----
const PREF_KEY = "nova-contracts-layout";
const prefs = { list: true, doc: true, size: "m", tips: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREF_KEY) || "{}")); } catch {}
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} };
function applyPrefs() {
  const b = $("board");
  b.classList.toggle("no-list", !prefs.list);
  b.classList.toggle("no-doc", !prefs.doc);
  document.documentElement.dataset.ctSize = prefs.size;
  showTip();
}

// ---- Talking to Nova Bot ----
class Problem extends Error {}
async function api(path, { method = "GET", body } = {}) {
  const headers = { Accept: "application/json", "X-Nova-App": "portal" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res;
  try {
    res = await fetch(path, { method, credentials: "same-origin", headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Problem("Can't reach Nova Bot. Check the connection and try again.");
  }
  let out = {};
  try { out = await res.json(); } catch {}
  if (res.status === 401) throw new Problem("Sign in to Portal first (Apps → Portal), then come back.");
  if (!res.ok) throw new Problem(out.error || `That didn't work (${res.status}).`);
  return out;
}
const post = (path, body = {}) => api(path, { method: "POST", body });
const at = (c = C) => `${A}/${encodeURIComponent(c.id)}`;

// ---- Small things ----
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const labelOf = (k) => LABELS[k] || FIELD_NAMES[k] || String(k).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const isOwnDetail = (k) => !LABELS[k] && !FIELD_NAMES[k];
const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const when = (v) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(+d) ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" }) : ""; };
const toPence = (t) => { const s = String(t ?? "").replace(/[£,\s]/g, ""); const n = Number(s); return s !== "" && Number.isFinite(n) ? Math.round(n * 100) : NaN; };
const pounds = (p) => (p == null || p === "" ? "" : ((Number(p) || 0) / 100).toFixed(2));
const tag = (s, map = STATUS) => { const [name, cls] = map[s] || [s || "Draft", ""]; return `<span class="tag ${cls}">${esc(name)}</span>`; };
const draft = (c) => c.status === "draft";
const waiting = (c) => c.status === "sent" || c.status === "signature_due";
const mine = (s) => !!s.email && String(s.email).toLowerCase() === String(me.email || "").toLowerCase();
const roleSay = (s) => `${mine(s) ? "You · " : ""}${(ROLES.find(([r]) => r === s.role) || [0, s.role || ""])[1]}`;
function norm(c) {
  if (!c) return c;
  const g = (a, b) => (c[a] !== undefined ? c[a] : c[b]);
  const j = (v, d) => (typeof v === "string" ? JSON.parse(v || d) : v || JSON.parse(d));
  return {
    ...c, status: c.status || "draft", dueDate: g("dueDate", "due_date") || "", googleDocUrl: g("googleDocUrl", "google_doc_url") || "",
    sentAt: g("sentAt", "sent_at"), completedAt: g("completedAt", "completed_at"), cancelledAt: g("cancelledAt", "cancelled_at"),
    fields: j(c.fields, "{}"), clauses: j(c.clauses, "[]"), pricing: j(c.pricing, "{}"),
    signatories: (c.signatories || []).map((s) => ({ ...s, signedAt: s.signedAt || s.signed_at, link: s.link || s.url || "" })),
  };
}
let sayTimer = 0;
function say(text, bad = false) {
  const m = $("message");
  m.textContent = text || "";
  m.classList.toggle("bad", bad);
  m.hidden = !text;
  clearTimeout(sayTimer);
  if (text && !bad) sayTimer = setTimeout(() => say(""), 6000);
}
async function busy(btn, words, run) {
  const was = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.textContent = words; }
  try { return await run(); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = was; } }
}
function copy(text) {
  navigator.clipboard?.writeText(text).then(() => say("Signing link copied"), () => say("Couldn't copy here: the link is " + text, true));
}

// ---- The one dialog: open(html, wire) → a promise of what wire's done() was given ----
let closing = null;
function sheet(html, wire, wide = false) {
  const d = $("sheet"), box = $("sheet-in");
  if (d.open) { closing?.(null); d.close(); }
  box.innerHTML = html;
  d.classList.toggle("wide", wide);
  return new Promise((resolve) => {
    let over = false;
    const done = (v) => { if (over) return; over = true; closing = null; if (d.open) d.close(); resolve(v); };
    closing = done;
    d.onclose = () => done(null);
    d.showModal();
    wire(box, done);
    box.querySelector("[autofocus], input:not([type=hidden]), textarea")?.focus();
  });
}
function ask({ title, text, ok, danger }) {
  return sheet(`<h2 class="nt-h" id="sheet-title">${esc(title)}</h2><p class="sheet-text">${esc(text)}</p>
    <div class="sheet-btns"><button type="button" class="ghost" data-no>Not now</button><button type="button" class="${danger ? "danger" : "primary"}" data-yes>${esc(ok)}</button></div>`, (el, done) => {
    el.querySelector("[data-no]").onclick = () => done(false);
    el.querySelector("[data-yes]").onclick = () => done(true);
  });
}
const fieldHtml = (label, name, value = "", { type = "text", attrs = "", hint = "" } = {}) =>
  `<label class="fld"><span class="nt-label">${label}</span>${type === "textarea" ? `<textarea class="field" name="${esc(name)}" ${attrs}>${esc(value)}</textarea>` : `<input class="field" type="${type}" name="${esc(name)}" value="${esc(value)}" ${attrs}>`}${hint ? `<small class="muted">${hint}</small>` : ""}</label>`;

// ---- The list ----
function statsHtml(rows) {
  const n = (f) => rows.filter(f).length;
  const due = n((c) => c.status === "signature_due");
  const one = (f, cls, b, sp, label) => `<button type="button" class="stat${cls}" data-f="${f}" title="${esc(label)}"><b>${b}</b><span>${sp}</span></button>`;
  return one("draft", "", n(draft), "Drafts", "Show the drafts") + one(due ? "signature_due" : "sent", due ? " bad" : "", n(waiting), due ? `To sign · ${due} due` : "To sign", "Show the ones waiting for a signature") + one("completed", "", n((c) => c.status === "completed"), "Signed", "Show the signed ones");
}
function drawList() {
  const all = data?.contracts || [];
  $("stats").innerHTML = statsHtml(all);
  $("filters").innerHTML = FILTERS.map(([f, l]) => `<button type="button" data-f="${f}" aria-pressed="${f === filter}">${l}</button>`).join("");
  const q = search.trim().toLowerCase();
  const rows = all.filter((c) => (filter === "all" || c.status === filter || (filter === "sent" && c.status === "signature_due")) && (!q || [c.title, c.number, c.clientName].join(" ").toLowerCase().includes(q)));
  $("list").innerHTML = rows.length
    ? rows.map((c) => `<li><button type="button" class="ct-row" data-id="${esc(c.id)}" aria-current="${C && String(C.id) === String(c.id)}"><span class="who"><b>${esc(c.title || c.number || "A contract")}</b><small>${esc([c.number, c.clientName].filter(Boolean).join(" · "))}</small><small>${Number(c.signers) ? `${Number(c.signed) || 0} of ${Number(c.signers)} signed` : "No one to sign yet"}</small></span>${tag(c.status)}</button>${data?.canDecide && c.status !== "completed" ? `<button type="button" class="ghost rm-row" data-rm="${esc(c.id)}" title="${c.status === "draft" ? "Remove this draft" : c.status === "cancelled" ? "Remove it" : "Cancel and remove it"}" aria-label="Remove ${esc(c.number || c.title || "this contract")}">✕</button>` : ""}</li>`).join("")
    : `<li class="empty">${all.length ? "None here. " : "No contracts yet. "}<button type="button" class="ghost" data-${all.length ? 'f="all"' : "new"}>${all.length ? "Show every contract" : "Start one"}</button></li>`;
}
async function loadList() {
  data = await api(A);
  FIELD_NAMES = data.fields || {};
  drawList();
}
$("list").addEventListener("click", (e) => {
  const rm = e.target.closest("[data-rm]");
  if (rm) { const c = (data?.contracts || []).find((x) => String(x.id) === rm.dataset.rm); if (c) removeContract(c); return; }
  const r = e.target.closest("[data-id]");
  if (r) { location.hash = `#${r.dataset.id}`; part("work"); return; }
  if (e.target.closest("[data-new]")) newContract();
});
for (const id of ["stats", "filters", "list"]) $(id).addEventListener("click", (e) => { const f = e.target.closest("[data-f]"); if (f) { filter = f.dataset.f; drawList(); } });
$("search").addEventListener("input", (e) => { search = e.target.value; drawList(); });
$("new-btn").onclick = () => newContract();

// New contract: which template, and who it's for, in one go
// (a template's short name, so it fits its button whole: "Non-disclosure agreement (NDA)" → "NDA")
const tplShort = (name) => { const n = String(name || ""), m = n.match(/\(([A-Z]{2,6})\)\s*$/); return m ? m[1] : n.replace(/\s+agreement$/i, ""); };
async function newContract() {
  let t = data?.templates;
  if (!t) { try { await loadList(); t = data.templates; } catch (err) { return say(err.message, true); } }
  if (!t?.length) return say("There are no templates to start from", true);
  return sheet(`<h2 class="nt-h" id="sheet-title">New contract</h2>
    <form class="sheet-form" data-f novalidate>
      <fieldset class="tpls"><legend class="nt-label">Start from</legend><div class="tpl-list" role="radiogroup" aria-label="Template">${t.map((x, i) => `<button type="button" role="radio" data-tpl="${esc(x.id)}" aria-checked="${i === 0}" title="${esc(x.say || x.name)}">${esc(tplShort(x.name))}</button>`).join("")}</div></fieldset>
      <p class="muted small" data-tpl-say>${esc(t[0].say || "")}</p>
      <div class="grid2">${fieldHtml("Client's name", "name", "", { attrs: 'maxlength="120" autocomplete="off" autofocus' })}${fieldHtml("Client's email", "email", "", { type: "email", attrs: 'maxlength="200" autocomplete="off"' })}</div>
      <label class="fld"><span class="nt-label">Tell Nova Agent what to write (if you like)</span><textarea class="field" name="brief" rows="3" maxlength="2000" placeholder="3 recording sessions from 4 January, £600, 50% deposit, the client owns the masters"></textarea></label>
      <p class="said bad" role="status"></p>
      <div class="sheet-btns"><button type="button" class="ghost" data-no>Cancel</button><button type="submit" class="primary">Start it</button></div>
    </form>`, (el, done) => {
    const fm = el.querySelector("[data-f]"), said = el.querySelector(".said");
    let tpl = t[0].id;
    el.querySelector(".tpl-list").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tpl]"); if (!b) return;
      tpl = b.dataset.tpl;
      for (const x of el.querySelectorAll("[data-tpl]")) x.setAttribute("aria-checked", String(x === b));
      el.querySelector("[data-tpl-say]").textContent = (t.find((x) => x.id === tpl) || {}).say || "";
    });
    el.querySelector("[data-no]").onclick = () => done(null);
    fm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = fm.elements.name.value.trim(), email = fm.elements.email.value.trim();
      if (email && !EMAIL_OK.test(email)) { said.textContent = "That email doesn't look right."; return; }
      try {
        const brief = fm.elements.brief.value.trim(), go = fm.querySelector("[type=submit]");
        const r = await busy(go, "Starting…", () => post(A, { template: tpl, fields: { ...(name ? { party_b_name: name } : {}), ...(email ? { party_b_email: email } : {}) } }));
        const c = norm(r.contract || r);
        // (Agent writes it from the few words: the details, the fee and any clauses asked for, in the draft itself)
        let wrote = "";
        if (brief) {
          try { const a = await busy(go, "Nova Agent is writing it…", () => post(`${at(c)}/agent`, { message: `Write this contract from what I say. Fill every detail I give and change or add clauses for anything special: ${brief}`, history: [] })); wrote = a.reply || ""; chats.set(String(c.id), [{ role: "me", text: brief }, { role: "nova", text: a.reply || "Done.", changes: a.changes || [] }]); } catch (err) { wrote = `Nova Agent couldn't write it just now (${err.message}): it's started from the template instead.`; }
        }
        done(true);
        say(wrote ? `${c.number || "Contract"} written: ${wrote}` : `${c.number || "Contract"} started`);
        await loadList().catch(() => {});
        location.hash = `#${c.id}`;
        part("work");
      } catch (err) { said.textContent = err.message; }
    });
  });
}

// ---- One contract ----
function doneOf(c) {
  const d = new Set();
  if (c.fields.party_b_name && EMAIL_OK.test(c.fields.party_b_email || "") && c.signatories.length) d.add("who");
  if (d.has("who") && !(c.missing || []).some((m) => !WHO_KEYS.includes(m.key))) d.add("details");
  if (!draft(c) && c.status !== "cancelled") d.add("words");
  if (c.status === "completed") d.add("send");
  return d;
}
const nextStage = (c) => { if (!draft(c)) return "send"; const d = doneOf(c); return ["who", "details"].find((s) => !d.has(s)) || "send"; };
function where() {
  const h = location.hash.slice(1), qi = h.indexOf("?");
  return { id: (qi < 0 ? h : h.slice(0, qi)).replace(/\/.*$/, ""), stage: new URLSearchParams(qi < 0 ? "" : h.slice(qi + 1)).get("stage") };
}
const swap = () => history.replaceState(history.state, "", `#${C.id}?stage=${stage}`);

async function openContract(id, wanted) {
  try {
    const r = await api(`${A}/${encodeURIComponent(id)}`);
    D = r; C = norm(r.contract);
    D.providers = D.providers || data?.providers || {};
  } catch (err) { say(err.message, true); return; }
  stage = STEPS.some(([s]) => s === wanted) ? wanted : nextStage(C);
  swap();
  drawContract();
  drawList();
  if (!seenGuide()) guide();
}
function drawContract() {
  const d = doneOf(C);
  $("stages").innerHTML = STEPS.map(([s, l], n) => `<button type="button" data-step="${s}" class="${d.has(s) ? "done" : ""}"${s === stage ? ' aria-current="step"' : ""}><b aria-hidden="true">${d.has(s) ? "✓" : n + 1}</b>${l}</button>`).join("");
  const signers = C.signatories.length, signed = C.signatories.filter((s) => s.status === "signed").length;
  $("strip").innerHTML = `${tag(C.status)}<b class="num">${esc(C.number || "")}</b><span>${esc(C.title || "")}</span><span class="muted">· <button type="button" class="link" data-versions title="See its versions">version ${esc(C.version || 1)}</button> · ${signers ? `${signed} of ${signers} signed` : "no one to sign yet"}${C.missing?.length ? ` · <b class="warn">${C.missing.length} to fill</b>` : ""}</span>`;
  $("stage-say").innerHTML = `<b>Stage ${STEPS.findIndex(([s]) => s === stage) + 1} of 4</b> · ${esc(STEP_SAY[stage])}`;
  const eb = $("edit-btn");
  eb.disabled = false;
  eb.title = draft(C) ? "Change its words: click a clause on the right, or use the list here" : C.status === "completed" ? "It's signed, so it can't change: make an editable copy" : "Take it back to draft so it can change";
  drawStage();
  drawDoc();
  showTip();
  const pdf = $("pdf-btn"), pr = $("print-btn");
  pdf.href = `${at()}/pdf`; pr.href = `${at()}/document`;
  pdf.removeAttribute("aria-disabled"); pr.removeAttribute("aria-disabled");
  for (const id of ["share-btn", "copy-btn", "all-btn"]) $(id).disabled = false;
}
function showTip() {
  const t = $("tip");
  if (!t) return;
  t.hidden = !(prefs.tips && C);
  if (C) t.textContent = TIP[stage] || "";
}
function drawDoc() {
  $("doc").innerHTML = D?.html || `<p class="empty">The contract shows here.</p>`;
  $("doc").classList.toggle("can-edit", !!C && draft(C));
  $("doc-say").textContent = !C ? "" : draft(C) ? "Click a clause to change it. Yellow means still blank: click it to fill it in." : C.status === "completed" ? "Signed by everyone. Edit makes a copy you can change." : "Out for signing. Edit takes it back to draft first.";
}
// (a change saved: the contract, its picture and the stages' ticks drawn again; the stage's boxes left as they are)
function set(r, { redraw = false } = {}) {
  if (r.contract) C = norm(r.contract);
  if (r.html !== undefined) D.html = r.html;
  if (r.versions) D.versions = r.versions;
  if (redraw) drawContract();
  else {
    const d = doneOf(C);
    for (const b of $("stages").querySelectorAll("[data-step]")) { const on = d.has(b.dataset.step); b.classList.toggle("done", on); b.querySelector("b").textContent = on ? "✓" : STEPS.findIndex(([s]) => s === b.dataset.step) + 1; }
    const keep = $("stage-body").scrollTop;
    drawDoc();
    const s = $("strip").querySelector("[data-versions]");
    if (s) s.textContent = `version ${C.version || 1}`;
    $("stage-body").scrollTop = keep;
  }
  const row = (data?.contracts || []).find((x) => String(x.id) === String(C.id));
  if (row) { row.title = C.title; row.status = C.status; row.signers = C.signatories.length; row.signed = C.signatories.filter((s) => s.status === "signed").length; row.clientName = C.fields.party_b_name || row.clientName; drawList(); }
}
async function reload(nextStageName) {
  await openContract(C.id, nextStageName || stage);
  loadList().catch(() => {});
}
function goStage(s) {
  if (!C) return;
  flushSave();
  stage = s;
  swap();
  drawContract();
  $("stage-body").scrollTop = 0;
}
$("stages").addEventListener("click", (e) => { const b = e.target.closest("[data-step]"); if (b) goStage(b.dataset.step); });
$("strip").addEventListener("click", (e) => { if (e.target.closest("[data-versions]")) versions(); });

// ---- The stages ----
const lock = () => (draft(C) ? "" : " disabled");
const lockedNote = () => (draft(C) ? "" : `<p class="locked">It's ${esc((STATUS[C.status] || [C.status])[0].toLowerCase())}, so it can't change now. <button type="button" class="link" data-edit>Edit it</button></p>`);
function inputFor(k, miss) {
  const type = /_date$/.test(k) ? "date" : /_email$/.test(k) ? "email" : "text";
  const own = isOwnDetail(k) && draft(C) ? `<button type="button" class="x" data-drop="${esc(k)}" title="Take “${esc(labelOf(k))}” off this contract" aria-label="Remove ${esc(labelOf(k))}">✕</button>` : "";
  return `<label class="fld${miss.has(k) ? " miss" : ""}" data-key="${esc(k)}"><span class="nt-label">${esc(labelOf(k))}${miss.has(k) ? ' <b class="warn">to fill</b>' : ""}${isOwnDetail(k) ? ' <small class="muted">your own</small>' : ""}${own}</span><input class="field" type="${type}" name="f:${esc(k)}" value="${esc(C.fields[k] ?? "")}" maxlength="2000" autocomplete="off"${lock()}></label>`;
}
function whoHtml() {
  const miss = new Set((C.missing || []).map((m) => m.key));
  const keys = WHO_KEYS.filter((k) => k in C.fields || miss.has(k) || k === "party_b_name" || k === "party_b_email");
  return `${lockedNote()}<form class="ct-form" data-form novalidate><div class="grid2">${keys.map((k) => inputFor(k, miss)).join("")}</div></form>
    <div class="sub-head"><h3 class="nt-label">Who signs · ${C.signatories.length}</h3>${draft(C) ? `<button type="button" class="ghost small-btn" data-signer="new">+ Add someone</button>` : ""}</div>
    ${C.signatories.length ? `<ul class="rows">${C.signatories.map((s) => `<li><button type="button" class="row" data-signer="${esc(s.id)}"><span class="who"><b>${esc(s.name || s.email)}</b><small>${esc(roleSay(s))} · ${esc(s.email || "")}</small></span>${tag(s.status, SIGNER)}</button></li>`).join("")}</ul>` : `<p class="muted">No one to sign yet: add the client.</p>`}`;
}
function detailsHtml() {
  const miss = new Set((C.missing || []).map((m) => m.key));
  const keys = [...new Set([...(C.missing || []).map((m) => m.key), ...Object.keys(C.fields)])].filter((k) => !PRICED.includes(k) && !WHO_KEYS.includes(k));
  const p = C.pricing || {};
  return `${lockedNote()}<form class="ct-form" data-form novalidate>
    ${fieldHtml("Title", "title", C.title || "", { attrs: `maxlength="160" autocomplete="off"${lock()}` })}
    <div class="grid2">${keys.map((k) => inputFor(k, miss)).join("")}</div>
    ${draft(C) ? `<button type="button" class="ghost small-btn add-detail" data-add-detail title="A detail of your own (a track title, a session room…): it can be used in any clause">+ Add your own detail</button>` : ""}
    <h3 class="nt-label sub">The money</h3>
    <div class="grid4">
      ${fieldHtml("Fee (£)", "p:amount", pounds(p.amountPence), { attrs: `inputmode="decimal" autocomplete="off"${lock()}` })}
      ${fieldHtml("Deposit %", "p:deposit", p.depositPercent ?? "", { type: "number", attrs: `min="0" max="100" step="1"${lock()}` })}
      ${fieldHtml("Payment terms", "p:terms", p.paymentTerms || "", { attrs: `maxlength="120" autocomplete="off"${lock()}` })}
      ${fieldHtml("Sign by", "dueDate", String(C.dueDate || "").slice(0, 10), { type: "date", attrs: lock() })}
    </div></form>`;
}
// (a clause's words in full, as they'll read: each {{blank}} its value, or its name in yellow while it's empty; the
// user, 10 Dec 2026: "text in any area is seeable" … "make all areas on contract more viewable")
function valueOf(k) {
  const p = C.pricing || {}, gbp = (n) => `£${((Number(n) || 0) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (k === "fee") return p.amountPence > 0 ? gbp(p.amountPence) : "";
  if (k === "deposit") return p.amountPence > 0 && p.depositPercent > 0 ? `${gbp(Math.round((p.amountPence * p.depositPercent) / 100))} (${p.depositPercent}%)` : p.depositPercent === 0 ? "nothing" : "";
  if (k === "payment_terms") return p.paymentTerms || "";
  if (k === "governing_law") return C.fields?.[k] || "England and Wales";
  return String(C.fields?.[k] ?? "").trim();
}
const blanksIn = (text) => esc(String(text || "")).replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => { const v = valueOf(k); return v ? `<i class="filled">${esc(v)}</i>` : `<mark class="blank">${esc(labelOf(k))}</mark>`; });
function clausesHtml() {
  const can = draft(C);
  return `<div class="sub-head"><h3 class="nt-label">Clauses · ${C.clauses.length}</h3><span class="sub-tools">${can ? `<button type="button" class="ghost small-btn" data-clause="new">+ Add a clause</button>` : ""}<button type="button" class="ghost small-btn" data-allwords title="Every clause at once: change it, paste a whole contract in, or copy it all">All words</button></span></div>
    ${C.clauses.length ? `<ol class="rows clauses">${C.clauses.map((k, i) => `<li><button type="button" class="row clause" data-clause="${esc(k.id)}"><span class="who"><b>${i + 1}. ${esc(k.heading || "Clause")}</b><small class="clause-words">${blanksIn(k.body)}</small></span></button>${can ? `<span class="moves"><button type="button" class="ghost mv" data-move="${i}" data-by="-1" ${i ? "" : "disabled"} title="Move it up" aria-label="Move ${esc(k.heading)} up">↑</button><button type="button" class="ghost mv" data-move="${i}" data-by="1" ${i < C.clauses.length - 1 ? "" : "disabled"} title="Move it down" aria-label="Move ${esc(k.heading)} down">↓</button></span>` : ""}</li>`).join("")}</ol>` : `<p class="muted">No clauses yet: add one, or ask Nova Agent to.</p>`}`;
}
const bubble = (m) => `<div class="msg ${m.role === "me" ? "me" : "nova"}${m.bad ? " bad" : ""}"><p>${esc(m.text)}</p>${m.changes?.length ? `<ul class="changes">${m.changes.map((x) => `<li>✓ ${esc(x.summary || x.tool)}</li>`).join("")}</ul>` : ""}</div>`;
function talkHtml() {
  const talk = chats.get(String(C.id)) || [];
  return `<div class="msgs" id="msgs" data-os-skip aria-live="polite">${talk.length ? talk.map(bubble).join("") : `<div class="msg nova"><p>${draft(C) ? "Tell me what to change and I'll change the contract itself: the terms, the fee, a clause, who signs." : "It's out for signing, so I can't change it now. Press Edit to take it back to draft, then tell me what to change."}</p></div>`}</div>
    ${draft(C) ? `<div class="suggest">${SUGGEST.map(([l, w]) => `<button type="button" class="ghost small-btn" data-suggest="${esc(w)}">${esc(l)}</button>`).join("")}</div>
    <form class="ask" id="ask" novalidate><label class="sr" for="say">What to change</label><textarea class="field" id="say" rows="2" maxlength="2000" placeholder="What should change? (Enter sends)"></textarea><button type="submit" class="primary" id="ask-send">Send</button></form>` : ""}`;
}
function wordsHtml() {
  return `${lockedNote()}<div class="seg" role="tablist" aria-label="Words">
    <button type="button" role="tab" data-view="clauses" aria-selected="${wordsView === "clauses"}">The clauses</button>
    <button type="button" role="tab" data-view="talk" aria-selected="${wordsView === "talk"}">Ask Nova Agent</button></div>
    <div class="words-in">${wordsView === "talk" ? talkHtml() : clausesHtml()}</div>`;
}
function stateSay(c) {
  const left = c.signatories.filter((s) => s.status !== "signed").length;
  if (c.status === "draft") return c.signatories.length ? "Not sent yet." : "Not sent yet: add who signs on Who.";
  if (c.status === "sent") return `Sent${c.sentAt ? ` ${when(c.sentAt)}` : ""}: waiting for ${left} of ${c.signatories.length}.`;
  if (c.status === "signature_due") return `Signature due${c.dueDate ? ` since ${day(c.dueDate)}` : ""}: waiting for ${left} of ${c.signatories.length}.`;
  if (c.status === "completed") return `Signed by everyone${c.completedAt ? ` · ${when(c.completedAt)}` : ""}.`;
  return `Cancelled${c.cancelledAt ? ` ${when(c.cancelledAt)}` : ""}${c.cancelNote ? `: ${c.cancelNote}` : "."}`;
}
function sendHtml() {
  const c = C, can = !!D.canDecide, missing = c.missing || [];
  const meSigns = c.signatories.some(mine);
  const meToSign = waiting(c) && c.signatories.some((s) => mine(s) && !["signed", "declined"].includes(s.status));
  const main = [], more = [];
  if (draft(c) && can) main.push(`<button type="button" class="primary big" data-act="send"${missing.length || !c.signatories.length ? " disabled" : ""}>${meSigns ? "Send + sign" : "Send it to sign"}</button>`);
  if (draft(c) && can && !missing.length && c.signatories.length) main.push(`<button type="button" class="ghost" data-act="sendmore">Send with a note${(D.providers || {}).dropboxSign ? " or Dropbox Sign" : ""}</button>`);
  if (meToSign) main.push(`<button type="button" class="primary big" data-signme>Sign now</button>`);
  if (waiting(c) && can) main.push(`<button type="button" class="${meToSign ? "ghost" : "primary big"}" data-act="remind">Remind</button>`);
  more.push(c.googleDocUrl ? `<a class="btn ghost" href="${esc(c.googleDocUrl)}" target="_blank" rel="noopener">Open the Google Doc</a>` : `<button type="button" class="ghost" data-act="google">Make a Google Doc</button>`);
  if (c.googleDocUrl && draft(c)) more.push(`<button type="button" class="ghost" data-act="google">Update the Google Doc</button>`);
  more.push(`<button type="button" class="ghost" data-versions>Versions</button>`);
  if ((waiting(c) || c.status === "cancelled") && can) more.push(`<button type="button" class="ghost" data-act="draft">Back to draft</button>`);
  if (waiting(c) && can) more.push(`<button type="button" class="danger" data-act="cancel">Cancel it</button>`);
  if (c.status !== "completed" && can) more.push(`<button type="button" class="danger" data-delete>${draft(c) ? "Remove this draft" : waiting(c) ? "Cancel and remove" : "Remove it"}</button>`);
  return `<div class="state"><p class="state-say">${esc(stateSay(c))}</p>
      ${!can && (draft(c) || waiting(c)) ? `<p class="small muted">An admin sends it, reminds and cancels.</p>` : ""}
      ${draft(c) && missing.length ? `<p class="warn small">Send waits for: ${esc(missing.map((m) => m.name).join(", "))}. <button type="button" class="link" data-fill>Fill them in</button></p>` : ""}</div>
    ${main.length ? `<div class="acts main-acts">${main.join("")}</div>` : ""}
    ${c.signatories.length ? `<ul class="rows signlist">${[...c.signatories].sort((x, y) => mine(y) - mine(x)).map((s) => `<li class="signrow"><span class="who"><b>${esc(s.name || s.email)}${mine(s) ? ` <small class="muted">(you)</small>` : ""}</b><small>${esc(s.email || "")}${s.signedAt ? ` · ${esc(when(s.signedAt))}` : ""}</small></span>${tag(s.status, SIGNER)}${mine(s) && waiting(c) && !["signed", "declined"].includes(s.status) ? `<button type="button" class="primary small-btn" data-signme>Sign now</button>` : ""}${s.link ? `<button type="button" class="ghost small-btn" data-copy="${esc(s.link)}" title="Copy ${esc(s.name || "their")} signing link">Copy link</button>` : ""}</li>`).join("")}</ul>` : `<button type="button" class="ghost" data-go="who">Add who signs</button>`}
    <h3 class="nt-label sub">More</h3><div class="acts">${more.join("")}</div>`;
}
function drawStage() {
  const body = $("stage-body");
  body.innerHTML = stage === "who" ? whoHtml() : stage === "details" ? detailsHtml() : stage === "words" ? wordsHtml() : sendHtml();
  const n = STEPS.findIndex(([s]) => s === stage);
  const back = STEPS[n - 1], next = stage === "details" ? STEPS[3] : STEPS[n + 1];
  $("stage-foot").innerHTML = `${back ? `<button type="button" class="ghost" data-go="${back[0]}">← ${back[1]}</button>` : "<span></span>"}<span class="said muted small" id="said" role="status">${draft(C) && stage !== "send" ? "Saved as you go." : ""}</span>${next ? `<button type="button" class="primary" data-go="${next[0]}">Next: ${next[1]} →</button>` : "<span></span>"}`;
  wireForm();
  if (stage === "words" && wordsView === "talk") wireTalk();
}

// Who and Details: each change saved by itself a moment after it's made (each save a new version)
let soon = 0, saving = Promise.resolve();
function said(t, bad) { const s = $("said"); if (s) { s.textContent = t; s.classList.toggle("bad", !!bad); } }
function save() {
  clearTimeout(soon); soon = 0;
  if (!C || !draft(C)) return saving;
  const fm = $("stage-body").querySelector("[data-form]");
  if (!fm) return saving;
  const body = { note: "Changed by hand" };
  const fields = {};
  for (const x of fm.querySelectorAll("[name^='f:']")) fields[x.name.slice(2)] = x.value.trim();
  if (Object.keys(fields).length) body.fields = fields;
  const el = (n) => fm.querySelector(`[name="${n}"]`);
  if (el("title")) {
    body.title = el("title").value.trim() || C.title;
    const amount = el("p:amount").value.trim(), pence = amount === "" ? 0 : toPence(amount);
    if (Number.isNaN(pence)) { said("The fee isn't a number of pounds.", true); return saving; }
    const dep = el("p:deposit").value.trim();
    body.pricing = { amountPence: pence, paymentTerms: el("p:terms").value.trim(), ...(dep === "" ? {} : { depositPercent: Math.max(0, Math.min(100, Math.round(Number(dep)))) }) };
    body.dueDate = el("dueDate").value || null;
  }
  said("Saving…");
  saving = saving.then(() => api(at(), { method: "PATCH", body })).then((r) => { set(r); said(`Saved · version ${C.version || ""}`); }, (err) => said(err.message, true));
  return saving;
}
const flushSave = () => { if (soon) save(); };
function wireForm() {
  const fm = $("stage-body").querySelector("[data-form]");
  if (!fm) return;
  fm.addEventListener("input", () => { clearTimeout(soon); soon = setTimeout(save, 1200); });
  fm.addEventListener("change", () => save());
  fm.addEventListener("submit", (e) => { e.preventDefault(); save(); });
}

// The middle column's clicks
document.querySelector(".work-col").addEventListener("click", async (e) => {
  const t = e.target;
  const go = t.closest("[data-go]");
  if (go) { goStage(go.dataset.go); return; }
  if (t.closest("[data-edit]")) { edit(); return; }
  if (t.closest("[data-allwords]")) { allWords(); return; }
  const v = t.closest("[data-view]");
  if (v) { wordsView = v.dataset.view; drawStage(); return; }
  const mv = t.closest("[data-move]");
  if (mv) { await saving; moveClause(Number(mv.dataset.move), Number(mv.dataset.by), mv); return; }
  const k = t.closest("[data-clause]");
  if (k) { await saving; editClause(k.dataset.clause); return; }
  const s = t.closest("[data-signer]");
  if (s) { await saving; editSigner(s.dataset.signer); return; }
  if (t.closest("[data-add-detail]")) { await save(); addDetail(); return; }
  const dr = t.closest("[data-drop]");
  if (dr) { e.preventDefault(); await save(); dropDetail(dr.dataset.drop); return; }
  if (t.closest("[data-fill]")) { const m = C.missing || []; goStage(m.some((x) => WHO_KEYS.includes(x.key)) ? "who" : "details"); return; }
  const sg = t.closest("[data-suggest]");
  if (sg) { const box = $("say"); box.value = sg.dataset.suggest; box.focus(); return; }
  const cp = t.closest("[data-copy]");
  if (cp) { copy(cp.dataset.copy); return; }
  const sm = t.closest("[data-signme]");
  if (sm) { signMe(C, sm); return; }
  if (t.closest("[data-versions]")) { versions(); return; }
  if (t.closest("[data-delete]")) { removeDraft(); return; }
  const a = t.closest("[data-act]");
  if (a) act(a.dataset.act, a);
});

// ---- Edit: any contract, from any stage ----
async function edit() {
  if (!C) return;
  if (draft(C)) {
    wordsView = "clauses";
    if (stage !== "words") goStage("words");
    if (!prefs.doc) { prefs.doc = true; savePrefs(); applyPrefs(); }
    say("Click a clause in the contract on the right to change it, or pick one from the list.");
    $("doc").classList.add("flash"); setTimeout(() => $("doc").classList.remove("flash"), 1600);
    return;
  }
  if (C.status === "completed") {
    if (!(await ask({ title: "Make a copy to change?", text: "It's signed by everyone, so it can never change. A copy is a new draft with the same details, fee and clauses, ready to change and send.", ok: "Make a copy" }))) return;
    return copyContract();
  }
  if (!D.canDecide) return say("An admin can take it back to draft so it can change.", true);
  if (!(await ask({ title: "Back to draft to change it?", text: "Signing stops: the signers' links stop working and any signatures so far are cleared. Change it, then send it again.", ok: "Back to draft" }))) return;
  try { await post(`${at()}/draft`); say(`${C.number || "It"} is a draft again: change what you need`); wordsView = "clauses"; await reload("words"); } catch (err) { say(err.message, true); }
}
$("edit-btn").onclick = () => edit();
async function copyContract() {
  const c = C;
  try {
    const r = await post(A, { template: c.template, fields: { ...(c.fields.party_b_name ? { party_b_name: c.fields.party_b_name } : {}), ...(c.fields.party_b_email ? { party_b_email: c.fields.party_b_email } : {}) } });
    const n = norm(r.contract || r);
    const fields = Object.fromEntries(Object.entries(c.fields).filter(([k]) => !PRICED.includes(k)));
    await api(at(n), { method: "PATCH", body: { title: `${c.title} (copy)`.slice(0, 200), fields, clauses: c.clauses, pricing: c.pricing, dueDate: null, note: `Copied from ${c.number}` } });
    say(`${n.number || "The copy"} made from ${c.number}: change it, then send it`);
    await loadList().catch(() => {});
    location.hash = `#${n.id}?stage=details`;
  } catch (err) { say(err.message, true); }
}

// A click on the contract on the right: a clause opens to change; a yellow blank goes to its box
$("doc").addEventListener("click", (e) => {
  if (!C) return;
  const mark = e.target.closest(".nc-missing");
  if (mark) {
    const name = mark.textContent.replace(/^\[|\]$/g, "").trim().toLowerCase();
    const m = (C.missing || []).find((x) => String(x.name || "").toLowerCase() === name) || (C.missing || []).find((x) => labelOf(x.key).toLowerCase() === name);
    if (m) return focusField(m.key);
  }
  const li = e.target.closest("[data-clause]");
  if (li) { if (draft(C)) editClause(li.dataset.clause); else edit(); }
});
function focusField(key) {
  goStage(WHO_KEYS.includes(key) ? "who" : "details");
  part("work");
  const inp = $("stage-body").querySelector(`[name="f:${CSS.escape(key)}"]`);
  if (inp) { inp.scrollIntoView({ block: "center" }); inp.focus(); inp.closest(".fld")?.classList.add("flash"); setTimeout(() => inp.closest(".fld")?.classList.remove("flash"), 1600); }
}

// ---- Clauses ----
const insertChips = () => {
  const keys = [...new Set([...Object.keys(C.fields), ...(C.missing || []).map((m) => m.key), ...PRICED])];
  return `<div class="ins"><span class="nt-label">Put in a detail</span><div class="chips-row">${keys.map((k) => `<button type="button" class="ghost small-btn" data-ins="${esc(k)}" title="Puts {{${esc(k)}}} where the cursor is: it shows as ${esc(labelOf(k))} in the contract">${esc(labelOf(k))}</button>`).join("")}</div></div>`;
};
function editClause(id) {
  const atI = C.clauses.findIndex((k) => String(k.id) === String(id)), k = atI < 0 ? { heading: "", body: "" } : C.clauses[atI];
  const can = draft(C);
  return sheet(`<h2 class="nt-h" id="sheet-title">${atI < 0 ? "A new clause" : `${atI + 1}. ${esc(k.heading || "Clause")}`}</h2>
    <form class="sheet-form" data-f novalidate>
      ${fieldHtml("Heading", "heading", k.heading || "", { attrs: `maxlength="200" autocomplete="off"${can ? "" : " disabled"}` })}
      ${fieldHtml("What it says", "body", k.body || "", { type: "textarea", attrs: `rows="9" maxlength="8000"${can ? "" : " disabled"}` })}
      ${can ? insertChips() : ""}
      <p class="said bad" role="status"></p>
      <div class="sheet-btns">${can && atI >= 0 ? `<button type="button" class="danger" data-del>Remove it</button><button type="button" class="ghost" data-dup title="Add a copy of it under it">Copy it</button>` : ""}<span class="grow"></span><button type="button" class="ghost" data-no>${can ? "Cancel" : "Close"}</button>${can ? `<button type="submit" class="primary">${atI < 0 ? "Add the clause" : "Save"}</button>` : `<button type="button" class="primary" data-edit-it>Edit</button>`}</div>
    </form>`, (el, done) => {
    const fm = el.querySelector("[data-f]"), saidEl = el.querySelector(".said");
    el.querySelector("[data-no]").onclick = () => done(null);
    el.querySelector("[data-edit-it]")?.addEventListener("click", () => { done(null); edit(); });
    let lastBox = fm.elements.body;
    fm.elements.heading.addEventListener("focus", () => { lastBox = fm.elements.heading; });
    fm.elements.body.addEventListener("focus", () => { lastBox = fm.elements.body; });
    el.querySelector(".ins")?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ins]"); if (!b) return;
      const box = lastBox, put = `{{${b.dataset.ins}}}`, s = box.selectionStart ?? box.value.length, en = box.selectionEnd ?? s;
      box.value = box.value.slice(0, s) + put + box.value.slice(en);
      box.focus(); box.setSelectionRange(s + put.length, s + put.length);
    });
    const send = async (clauses, words, done2, note, btn) => {
      try { const r = await busy(btn, words, () => api(at(), { method: "PATCH", body: { clauses, note } })); done(true); set(r, { redraw: true }); say(done2); } catch (err) { saidEl.textContent = err.message; }
    };
    el.querySelector("[data-del]")?.addEventListener("click", (e) => send(C.clauses.filter((_, i) => i !== atI), "Removing…", "Clause removed", `Removed: ${k.heading}`, e.currentTarget));
    el.querySelector("[data-dup]")?.addEventListener("click", (e) => { const next = C.clauses.slice(); next.splice(atI + 1, 0, { heading: `${fm.elements.heading.value.trim() || k.heading} (copy)`, body: fm.elements.body.value.trim() || k.body }); send(next, "Copying…", "Clause copied", `Copied: ${k.heading}`, e.currentTarget); });
    fm.addEventListener("submit", (e) => {
      e.preventDefault();
      const heading = fm.elements.heading.value.trim(), body = fm.elements.body.value.trim();
      if (!heading || !body) { saidEl.textContent = "Give it a heading and its words."; return; }
      const next = C.clauses.slice();
      if (atI < 0) next.push({ heading, body }); else next[atI] = { ...k, heading, body };
      send(next, atI < 0 ? "Adding…" : "Saving…", atI < 0 ? "Clause added" : "Clause saved", `${atI < 0 ? "Added" : "Changed"}: ${heading}`, fm.querySelector("[type=submit]"));
    });
  }, true);
}
async function moveClause(i, by, btn) {
  const j = i + by;
  if (j < 0 || j >= C.clauses.length) return;
  const next = C.clauses.slice();
  [next[i], next[j]] = [next[j], next[i]];
  try { const r = await busy(btn, "…", () => api(at(), { method: "PATCH", body: { clauses: next, note: `Moved: ${C.clauses[i].heading}` } })); set(r, { redraw: true }); } catch (err) { say(err.message, true); }
}

// ---- Your own details: a name and what it says, usable in any clause as {{its_name}} ----
const keyFor = (name) => String(name).toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
function addDetail() {
  return sheet(`<h2 class="nt-h" id="sheet-title">Add your own detail</h2>
    <p class="sheet-text">A detail this template doesn't have, like a track title or a room. Once it's added, put it in any clause with “Put in a detail”.</p>
    <form class="sheet-form" data-f novalidate>
      ${fieldHtml("Its name", "name", "", { attrs: 'maxlength="40" autocomplete="off" autofocus placeholder="Track title"' })}
      ${fieldHtml("What it says", "value", "", { attrs: 'maxlength="2000" autocomplete="off" placeholder="The Walkthrough"' })}
      <p class="said bad" role="status"></p>
      <div class="sheet-btns"><span class="grow"></span><button type="button" class="ghost" data-no>Cancel</button><button type="submit" class="primary">Add it</button></div>
    </form>`, (el, done) => {
    const fm = el.querySelector("[data-f]"), saidEl = el.querySelector(".said");
    el.querySelector("[data-no]").onclick = () => done(null);
    fm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = fm.elements.name.value.trim(), value = fm.elements.value.value.trim(), key = keyFor(name);
      if (!key) { saidEl.textContent = "Give it a name with letters in it."; return; }
      if (PRICED.includes(key)) { saidEl.textContent = "That one comes from the money boxes: use those instead."; return; }
      if (!value) { saidEl.textContent = "Say what it says, too."; return; }
      try {
        const r = await busy(fm.querySelector("[type=submit]"), "Adding…", () => api(at(), { method: "PATCH", body: { fields: { [key]: value }, note: `Added a detail: ${name}` } }));
        LABELS[key] = LABELS[key] || name;
        done(true); set(r, { redraw: true }); say(`“${name}” added: put it in a clause from Words`);
      } catch (err) { saidEl.textContent = err.message; }
    });
  });
}
async function dropDetail(key) {
  if (!(await ask({ title: `Take “${labelOf(key)}” off?`, text: "Any clause that uses it shows it as a yellow blank until it's filled again or taken out of the clause.", ok: "Take it off", danger: true }))) return;
  try { const r = await api(at(), { method: "PATCH", body: { fields: { [key]: null }, note: `Took off: ${labelOf(key)}` } }); set(r, { redraw: true }); say(`${labelOf(key)} taken off`); } catch (err) { say(err.message, true); }
}

// ---- Signers ----
function editSigner(id) {
  const s = id === "new" ? null : C.signatories.find((x) => String(x.id) === String(id));
  if (s) {
    return sheet(`<h2 class="nt-h" id="sheet-title">${esc(s.name || s.email)}</h2><p class="sheet-text">${esc(roleSay(s))} · ${esc(s.email || "")} · ${esc((SIGNER[s.status] || [s.status])[0])}${s.signedAt ? ` ${esc(when(s.signedAt))}` : ""}</p>
      <div class="sheet-btns">${draft(C) ? `<button type="button" class="danger" data-del>Take them off</button>` : ""}<span class="grow"></span>${s.link ? `<button type="button" class="ghost" data-cp>Copy their signing link</button>` : ""}<button type="button" class="primary" data-no>Close</button></div>`, (el, done) => {
      el.querySelector("[data-no]").onclick = () => done(null);
      el.querySelector("[data-cp]")?.addEventListener("click", () => { copy(s.link); done(true); });
      el.querySelector("[data-del]")?.addEventListener("click", async (e) => {
        try { const r = await busy(e.currentTarget, "Taking them off…", () => api(`${at()}/signatories/${encodeURIComponent(s.id)}`, { method: "DELETE" })); done(true); set(r, { redraw: true }); say(`${s.name || "Signer"} taken off`); } catch (err) { say(err.message, true); }
      });
    });
  }
  const client = C.signatories.some((x) => x.role === "client") ? null : { name: C.fields.party_b_name || "", email: C.fields.party_b_email || "", role: "client" };
  const studio = C.signatories.some((x) => x.role === "studio") || !me.email ? null : { name: me.display_name || "", email: me.email, role: "studio" };
  const pre = client || studio || { name: "", email: "", role: "other" };
  return sheet(`<h2 class="nt-h" id="sheet-title">Who else signs</h2>
    <form class="sheet-form" data-f novalidate>
      <div class="grid2">${fieldHtml("Name", "name", pre.name, { attrs: 'maxlength="120" autocomplete="off" autofocus' })}${fieldHtml("Email", "email", pre.email, { type: "email", attrs: 'maxlength="200"' })}</div>
      <fieldset class="tpls"><legend class="nt-label">Signs as</legend><div class="tpl-list" role="radiogroup">${ROLES.map(([r, l]) => `<button type="button" role="radio" data-role="${r}" aria-checked="${r === pre.role}">${l}</button>`).join("")}</div></fieldset>
      <p class="said bad" role="status"></p>
      <div class="sheet-btns"><span class="grow"></span><button type="button" class="ghost" data-no>Cancel</button><button type="submit" class="primary">Add them</button></div>
    </form>`, (el, done) => {
    const fm = el.querySelector("[data-f]"), saidEl = el.querySelector(".said");
    let role = pre.role;
    el.querySelector(".tpl-list").addEventListener("click", (e) => { const b = e.target.closest("[data-role]"); if (!b) return; role = b.dataset.role; for (const x of el.querySelectorAll("[data-role]")) x.setAttribute("aria-checked", String(x === b)); });
    el.querySelector("[data-no]").onclick = () => done(null);
    fm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = fm.elements.name.value.trim(), email = fm.elements.email.value.trim();
      if (!name || !EMAIL_OK.test(email)) { saidEl.textContent = "Their name and a real email, please."; return; }
      try { const r = await busy(fm.querySelector("[type=submit]"), "Adding…", () => post(`${at()}/signatories`, { name, email, role })); done(true); set(r, { redraw: true }); say(`${name} added`); } catch (err) { saidEl.textContent = err.message; }
    });
  });
}

// ---- Nova Agent: say what to change; it changes the contract and says what it did ----
function wireTalk() {
  const fm = $("ask"), msgs = $("msgs");
  if (msgs) requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
  if (!fm) return;
  const box = $("say");
  if (matchMedia("(pointer: fine)").matches) box.focus({ preventScroll: true });
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); fm.requestSubmit(); } });
  fm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = box.value.trim();
    if (!text) { box.focus(); return; }
    const c = C, key = String(c.id);
    const talk = chats.get(key) || [];
    chats.set(key, talk);
    const history = talk.slice(-12).map((m) => ({ role: m.role === "me" ? "user" : "assistant", text: m.text }));
    talk.push({ role: "me", text });
    if (talk.length === 1) msgs.innerHTML = "";
    msgs.insertAdjacentHTML("beforeend", bubble(talk[talk.length - 1]) + `<div class="msg nova thinking" data-thinking><p>Changing it…</p></div>`);
    box.value = "";
    msgs.scrollTop = msgs.scrollHeight;
    const btn = $("ask-send");
    btn.disabled = true;
    try {
      const r = await post(`${at(c)}/agent`, { message: text, history });
      const m = { role: "nova", text: r.reply || (r.changes?.length ? "Done." : "Nothing changed."), changes: r.changes || [] };
      talk.push(m);
      msgs.querySelector("[data-thinking]")?.remove();
      msgs.insertAdjacentHTML("beforeend", bubble(m));
      if (r.contract) set(r);
      if (m.changes.length) say(`${m.changes.length} change${m.changes.length === 1 ? "" : "s"} made`);
    } catch (err) {
      msgs.querySelector("[data-thinking]")?.remove();
      const m = { role: "nova", text: err.message, bad: true };
      talk.push(m);
      msgs.insertAdjacentHTML("beforeend", bubble(m));
    } finally { btn.disabled = false; msgs.scrollTop = msgs.scrollHeight; }
  });
}

// ---- Send: send, remind, sign now, Google Doc, back to draft, cancel, remove; versions ----
async function act(what, b) {
  const c = C;
  try {
    if (what === "send") {
      const r = await busy(b, "Sending…", () => post(`${at()}/send`, { via: "nova", message: "" }));
      if (r && r.problem) say(r.problem, true); else say(`${c.number || "It"} sent to sign`);
      const after = norm(r.contract || c);
      await reload("send");
      if (after.signatories.some((s) => mine(s) && !["signed", "declined"].includes(s.status)) && waiting(after)) signMe(after);
      return;
    }
    if (what === "sendmore") return sendSheet();
    if (what === "remind") { const r = await busy(b, "Reminding…", () => post(`${at()}/remind`)); if (r && r.problem) say(r.problem, true); else say("Reminder sent"); return reload(); }
    if (what === "google") {
      const r = await busy(b, c.googleDocUrl ? "Updating…" : "Making it…", () => post(`${at()}/google`));
      say(c.googleDocUrl ? "Google Doc updated" : "Google Doc made");
      const url = r.url || r.googleDocUrl;
      if (url && !c.googleDocUrl) window.open(url, "_blank", "noopener");
      return reload();
    }
    if (what === "draft") {
      if (!(await ask({ title: "Back to draft?", text: "Signing stops: the signers' links stop working and any signatures so far are cleared. Change it, then send it again.", ok: "Back to draft" }))) return;
      await post(`${at()}/draft`); say(`${c.number || "It"} is a draft again`); return reload("words");
    }
    if (what === "cancel") return cancelSheet();
  } catch (err) { say(err.message, true); }
}
// Removing one, from its row in the list (✕) or from Send → More (the user, 10 Dec 2026: "I can't delete contracts
// from the contracts ui"): a draft or a cancelled one is removed for good; one out for signing is cancelled first (its
// signing links stop working), then removed; a signed one is kept, as the record of what was signed. Admins only.
async function removeContract(c) {
  if (!c) return;
  const name = c.number || "this contract", out = waiting(c);
  const text = out ? "It's out for signing. Removing it cancels it first, so its signing links stop working, then removes it and its history for good."
    : c.status === "cancelled" ? "It was cancelled. It and its history are removed for good."
    : "The draft and its versions are removed for good. It was never sent.";
  if (!(await ask({ title: `Remove ${name}?`, text, ok: out ? `Yes, cancel and remove ${name}` : `Yes, remove ${name}`, danger: true }))) return;
  try {
    if (out) await post(`${at(c)}/cancel`, { note: "Removed" });
    await api(at(c), { method: "DELETE" });
  } catch (err) { return say(err.message, true); }
  say(`${name} removed`);
  if (C && String(C.id) === String(c.id)) { C = null; D = null; history.replaceState(null, "", location.pathname + location.search); emptyWork(); }
  await loadList().catch(() => {});
}
const removeDraft = () => removeContract(C);
function sendSheet() {
  const c = C;
  if (!c.signatories.length) { say("Add who signs first (on Who)", true); return; }
  const noEmail = c.signatories.filter((s) => !s.email);
  const prov = D.providers || data?.providers || {};
  return sheet(`<h2 class="nt-h" id="sheet-title">Send ${esc(c.number || "it")} to sign</h2><p class="sheet-text">${esc(c.signatories.map((s) => `${s.name} (${s.email || "no email"})`).join(", "))} each get an email with a link to read and sign it.</p>
    <form class="sheet-form" data-f novalidate>
      ${prov.dropboxSign ? `<fieldset class="tpls"><legend class="nt-label">Signed with</legend><div class="tpl-list" role="radiogroup"><button type="button" role="radio" data-via="nova" aria-checked="true">Nova's page</button><button type="button" role="radio" data-via="dropbox_sign" aria-checked="false">Dropbox Sign</button></div></fieldset>` : ""}
      ${fieldHtml("A note in the email (optional)", "message", "", { type: "textarea", attrs: 'rows="3" maxlength="1000"' })}
      <p class="said bad" role="status">${noEmail.length ? esc(`${noEmail.map((s) => s.name).join(", ")} has no email.`) : ""}</p>
      <div class="sheet-btns"><span class="grow"></span><button type="button" class="ghost" data-no>Cancel</button><button type="submit" class="primary"${noEmail.length ? " disabled" : ""}>Send it</button></div>
    </form>`, (el, done) => {
    const fm = el.querySelector("[data-f]"), saidEl = el.querySelector(".said");
    let via = "nova";
    el.querySelector(".tpl-list")?.addEventListener("click", (e) => { const b = e.target.closest("[data-via]"); if (!b) return; via = b.dataset.via; for (const x of el.querySelectorAll("[data-via]")) x.setAttribute("aria-checked", String(x === b)); });
    el.querySelector("[data-no]").onclick = () => done(null);
    fm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const r = await busy(fm.querySelector("[type=submit]"), "Sending…", () => post(`${at()}/send`, { via, message: fm.elements.message.value.trim() }));
        done(true);
        if (r && r.problem) say(r.problem, true); else say(`${c.number || "It"} sent to sign`);
        reload("send");
      } catch (err) { saidEl.textContent = err.message; }
    });
  });
}
function cancelSheet() {
  const c = C;
  return sheet(`<h2 class="nt-h" id="sheet-title">Cancel ${esc(c.number || "it")}?</h2><p class="sheet-text">Signing stops and the signers' links stop working. It stays in the list as cancelled.</p>
    <form class="sheet-form" data-f novalidate>${fieldHtml("Why (optional)", "note", "", { attrs: 'maxlength="500" autocomplete="off"' })}<p class="said bad" role="status"></p>
    <div class="sheet-btns"><span class="grow"></span><button type="button" class="ghost" data-no>Keep it</button><button type="submit" class="danger">Cancel the contract</button></div></form>`, (el, done) => {
    const fm = el.querySelector("[data-f]"), saidEl = el.querySelector(".said");
    el.querySelector("[data-no]").onclick = () => done(null);
    fm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await busy(fm.querySelector("[type=submit]"), "Cancelling…", () => post(`${at()}/cancel`, { note: fm.elements.note.value.trim() })); done(true); say(`${c.number || "It"} cancelled`); reload("send"); } catch (err) { saidEl.textContent = err.message; }
    });
  });
}
// Sign it now: your own signing page (the one the email links to), in the dialog
async function signMe(c, btn) {
  let url;
  try { url = (await busy(btn, "Opening…", () => post(`${at(c)}/signme`, {}))).url; } catch (err) { return say(err.message, true); }
  if (!url) return say("Couldn't open your signing page", true);
  await sheet(`<h2 class="nt-h" id="sheet-title">Sign ${esc(c.number || "it")}</h2>
    <iframe class="signframe" src="${esc(url)}" title="Your signing page"></iframe>
    <div class="sheet-btns"><span class="grow"></span><button type="button" class="primary" data-no>Close</button></div>`, (el, done) => { el.querySelector("[data-no]").onclick = () => done(true); }, true);
  reload("send");
}
function versions() {
  const c = C, list = D?.versions || [];
  if (!list.length) return say("This is its first version");
  return sheet(`<h2 class="nt-h" id="sheet-title">Versions · ${list.length}</h2>
    <ul class="rows versions scroll">${list.slice(0, 50).map((v) => `<li class="signrow"><span class="who"><b>v${esc(v.version)} · ${esc(v.note || "Changed")}</b><small>${esc([v.by, when(v.at)].filter(Boolean).join(" · "))}</small></span>${draft(c) && Number(v.version) !== Number(c.version) ? `<button type="button" class="ghost small-btn" data-restore="${esc(v.version)}">Restore</button>` : Number(v.version) === Number(c.version) ? `<span class="tag">Now</span>` : ""}</li>`).join("")}</ul>
    <p class="sheet-text">${draft(c) ? "Restore puts it back as it was then, as a new version: nothing is lost." : "Restoring is for drafts: press Edit first."}</p>
    <div class="sheet-btns"><span class="grow"></span><button type="button" class="primary" data-no>Close</button></div>`, (el, done) => {
    el.querySelector("[data-no]").onclick = () => done(null);
    el.addEventListener("click", async (e) => {
      const rs = e.target.closest("[data-restore]");
      if (!rs) return;
      try { await busy(rs, "Restoring…", () => post(`${at(c)}/restore`, { version: Number(rs.dataset.restore) })); done(true); say(`Version ${rs.dataset.restore} restored`); reload(); } catch (err) { say(err.message, true); }
    });
  });
}

// ---- Guide: what each stage is for, and tips under each stage ----
const GUIDE_KEY = "nova-contracts-guide-seen";
const seenGuide = () => { try { return localStorage.getItem(GUIDE_KEY) === "1"; } catch { return true; } };
function guide() {
  try { localStorage.setItem(GUIDE_KEY, "1"); } catch {}
  const step = (n, s, name, text) => `<li><b class="gn">${n}</b><span><b>${name}</b> ${text}</span>${C ? `<button type="button" class="ghost small-btn" data-gs="${s}">Go there</button>` : ""}</li>`;
  return sheet(`<h2 class="nt-h" id="sheet-title">How Contracts works</h2>
    <p class="sheet-text">A contract goes through four stages, left to right. The ticks at the top show what's done.</p>
    <ol class="guide">
      ${step(1, "who", "Who.", "Type the client's name and email. Add anyone else who signs. You sign for the studio.")}
      ${step(2, "details", "Details.", "Fill in the blanks: the project, the dates and the fee. Yellow words in the contract are still blank. Add your own detail if the template doesn't have one.")}
      ${step(3, "words", "Words.", "Change the wording if you want to. Click a clause to change it, use ↑ ↓ to move it, or ask Nova Agent in plain words.")}
      ${step(4, "send", "Send.", "Press Send. Each signer gets an email with a link. Sign now lets you sign straight away.")}
    </ol>
    <p class="sheet-text"><b>Edit</b> (top right) changes any contract. A sent one goes back to draft first. A signed one is copied into a new draft.</p>
    <p class="sheet-text"><b>Layout</b> hides a column or makes the words bigger. Everything saves by itself as you type.</p>
    <label class="check"><input type="checkbox" data-tips ${prefs.tips ? "checked" : ""}> Show a tip under each stage</label>
    <div class="sheet-btns"><span class="grow"></span><button type="button" class="primary" data-no>Got it</button></div>`, (el, done) => {
    el.querySelector("[data-no]").onclick = () => done(null);
    el.querySelector("[data-tips]").onchange = (e) => { prefs.tips = e.target.checked; savePrefs(); applyPrefs(); };
    el.addEventListener("click", (e) => { const g = e.target.closest("[data-gs]"); if (g) { done(true); goStage(g.dataset.gs); part("work"); } });
  });
}
$("guide-btn").onclick = () => guide();

// ---- Layout: what's shown, how big the words are, tips ----
// ---- The PDF, kept or shared; all its words at once (the user, 10 Dec 2026: "the contract functionality needs to be
// complete; with entire editing, entire copying, entire pasting … be able to download and share as pdf") ----
const fileName = (c) => `${String(c.number || "contract").replace(/[^\w-]+/g, "-")} ${String(c.title || "").replace(/[\\/:*?"<>|]+/g, " ").trim()}`.trim().slice(0, 90) + ".pdf";
async function pdfFile(c) {
  const r = await fetch(`${at(c)}/pdf`, { credentials: "same-origin", cache: "no-store" });
  if (!r.ok) throw new Problem(r.status === 401 ? "Sign in to Portal again to get the PDF." : `The PDF didn't come (${r.status}).`);
  if (!/application\/pdf/.test(r.headers.get("Content-Type") || "")) return null;
  return new File([await r.blob()], fileName(c), { type: "application/pdf" });
}
function saveFile(file) {
  const url = URL.createObjectURL(file), a = document.createElement("a");
  a.href = url; a.download = file.name; a.rel = "noopener";
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
async function doPdf(how, btn) {
  if (!C) return;
  const c = C;
  let file;
  try { file = await busy(btn, how === "share" ? "Making it…" : "Saving…", () => pdfFile(c)); } catch (err) { return say(err.message, true); }
  // (no PDF maker just now: it opens ready to print, where Save as PDF makes one)
  if (!file) { window.open(`${at(c)}/document`, "_blank", "noopener"); return say("It opened ready to print: choose Save as PDF there.", true); }
  if (how === "share") {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `${c.number || "Contract"}: ${c.title || ""}`.trim() }); return; } catch (err) { if (err && err.name === "AbortError") return; }
    }
    saveFile(file);
    return say(`${file.name} saved: this computer can't share files from here, so share it from your downloads.`);
  }
  saveFile(file);
  say(`${file.name} saved`);
}
$("pdf-btn").addEventListener("click", (e) => { if (!C) return; e.preventDefault(); doPdf("save", e.currentTarget); });
$("share-btn").addEventListener("click", (e) => doPdf("share", e.currentTarget));
$("copy-btn").addEventListener("click", () => { if (C) copyText(docText() || asText(C.clauses), "All its words copied"); });
$("all-btn").addEventListener("click", () => allWords());
// (the words as text: each clause numbered, its heading on its own line, then its words)
const asText = (clauses) => clauses.map((k, i) => `${i + 1}. ${String(k.heading || "Clause").trim()}\n${String(k.body || "").trim()}`).join("\n\n");
// (text back into clauses: "3. Heading", "3) Heading", "## Heading" or "Clause 3: Heading" starts one; with none, each
// paragraph is one, its first short line the heading)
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
  return out.map((k, n) => {
    const body = (Array.isArray(k.body) ? k.body.join("\n") : k.body).replace(/\n{3,}/g, "\n\n").trim();
    let id = byHead.get(k.heading.toLowerCase());
    if (!id || taken.has(id)) id = `c${Date.now().toString(36)}${n}`;
    taken.add(id);
    return { id, heading: k.heading.slice(0, 200), body: body || k.heading };
  });
}
async function copyText(text, words) {
  try { await navigator.clipboard.writeText(text); say(words); return true; } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    ta.remove();
    say(ok ? words : "Couldn't copy here: open All words and copy from there.", !ok);
    return ok;
  }
}
const docText = () => ($("doc")?.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
function allWords() {
  if (!C) return;
  const c = C, can = draft(c);
  return sheet(`<h2 class="nt-h" id="sheet-title">All words · ${esc(c.number || "")}</h2>
    <p class="sheet-text">${can ? "Every clause at once. Change anything, paste a whole contract in, or copy it all. A line like “3. Heading” starts a clause; {{…}} are the blanks." : "Every clause at once, to read or copy. To change it, press Edit first."}</p>
    <form class="sheet-form all-form" data-f novalidate>
      <div class="all-btns">
        <button type="button" class="ghost" data-all="copy">Copy all</button>
        ${can ? `<button type="button" class="ghost" data-all="paste">Paste</button><button type="button" class="ghost" data-all="undo" hidden>Undo the paste</button>` : ""}
        <button type="button" class="ghost" data-all="copyfilled">Copy as it reads</button>
        <span class="said muted small" data-said role="status"></span>
      </div>
      <label class="sr" for="all-words">All its words</label>
      <textarea class="field all-words" id="all-words" name="all" spellcheck="true" ${can ? "" : "readonly"}>${esc(asText(c.clauses))}</textarea>
      <div class="sheet-btns"><button type="button" class="ghost" data-no>${can ? "Cancel" : "Close"}</button>${can ? `<span class="grow"></span><button type="submit" class="primary">Save all</button>` : ""}</div>
    </form>`, (el, done) => {
    const fm = el.querySelector("[data-f]"), ta = fm.elements.all, said2 = el.querySelector("[data-said]");
    let before = "";
    const count = () => { const n = fromText(ta.value, c.clauses).length; said2.textContent = `${n} clause${n === 1 ? "" : "s"} · ${ta.value.length.toLocaleString("en-GB")} letters`; said2.classList.remove("bad"); };
    count();
    ta.addEventListener("input", count);
    el.querySelector("[data-no]").onclick = () => done(null);
    el.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-all]");
      if (!b) return;
      const job = b.dataset.all;
      if (job === "copy") return copyText(ta.value, "All its words copied");
      if (job === "copyfilled") return copyText(docText() || ta.value, "Copied as it reads");
      if (job === "undo") { ta.value = before; b.hidden = true; count(); return; }
      if (job === "paste") {
        let text = "";
        try { text = await navigator.clipboard.readText(); } catch {}
        if (!text.trim()) { ta.focus(); ta.select(); said2.textContent = "Press Ctrl+V in the box: this browser won't hand the copied words over directly."; return; }
        before = ta.value; ta.value = text.trim(); count();
        const u = el.querySelector('[data-all="undo"]'); if (u) u.hidden = false;
        say("Pasted: check it, then Save all");
      }
    });
    fm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const clauses = fromText(ta.value, c.clauses);
      if (!clauses.length) { said2.textContent = "There are no words to save."; said2.classList.add("bad"); return; }
      if (clauses.length > 60) { said2.textContent = "That's more than 60 clauses: join some together."; said2.classList.add("bad"); return; }
      try { const r = await busy(fm.querySelector("[type=submit]"), "Saving…", () => api(at(c), { method: "PATCH", body: { clauses, note: "Changed all its words" } })); done(true); set(r, { redraw: true }); say(`Saved: ${clauses.length} clauses`); } catch (err) { said2.textContent = err.message; said2.classList.add("bad"); }
    });
  }, true);
}
function layout() {
  const sizes = [["s", "Small"], ["m", "Medium"], ["l", "Large"]];
  return sheet(`<h2 class="nt-h" id="sheet-title">Layout</h2>
    <p class="sheet-text">Kept on this computer.</p>
    <label class="check"><input type="checkbox" data-p="list" ${prefs.list ? "checked" : ""}> Show the contracts list (left)</label>
    <label class="check"><input type="checkbox" data-p="doc" ${prefs.doc ? "checked" : ""}> Show the contract (right)</label>
    <label class="check"><input type="checkbox" data-p="tips" ${prefs.tips ? "checked" : ""}> Show a tip under each stage</label>
    <fieldset class="tpls"><legend class="nt-label">Size of the words</legend><div class="tpl-list" role="radiogroup">${sizes.map(([v, l]) => `<button type="button" role="radio" data-size="${v}" aria-checked="${prefs.size === v}">${l}</button>`).join("")}</div></fieldset>
    <div class="sheet-btns"><button type="button" class="ghost" data-reset>Back to how it was</button><span class="grow"></span><button type="button" class="primary" data-no>Done</button></div>`, (el, done) => {
    el.querySelector("[data-no]").onclick = () => done(null);
    for (const c of el.querySelectorAll("[data-p]")) c.onchange = () => { prefs[c.dataset.p] = c.checked; savePrefs(); applyPrefs(); };
    el.querySelector(".tpl-list").addEventListener("click", (e) => { const b = e.target.closest("[data-size]"); if (!b) return; prefs.size = b.dataset.size; for (const x of el.querySelectorAll("[data-size]")) x.setAttribute("aria-checked", String(x === b)); savePrefs(); applyPrefs(); });
    el.querySelector("[data-reset]").onclick = () => { Object.assign(prefs, { list: true, doc: true, size: "m", tips: true }); savePrefs(); applyPrefs(); done(null); };
  });
}
$("layout-btn").onclick = () => layout();

// ---- A narrow window: one part at a time ----
function part(p) {
  document.body.dataset.part = p;
  for (const b of $("parts").querySelectorAll("[data-part]")) b.setAttribute("aria-selected", String(b.dataset.part === p));
}
$("parts").addEventListener("click", (e) => { const b = e.target.closest("[data-part]"); if (b) part(b.dataset.part); });

function emptyWork() {
  $("stages").innerHTML = STEPS.map(([s, l], n) => `<button type="button" disabled><b aria-hidden="true">${n + 1}</b>${l}</button>`).join("");
  $("strip").innerHTML = "";
  $("stage-say").textContent = "";
  $("stage-body").innerHTML = `<p class="empty">Choose a contract on the left, or <button type="button" class="link" id="start-one">start a new one</button>.</p>`;
  $("start-one")?.addEventListener("click", () => newContract());
  $("stage-foot").innerHTML = "";
  $("edit-btn").disabled = true;
  $("doc").innerHTML = `<p class="empty">The contract shows here.</p>`;
  $("doc-say").textContent = "";
  for (const a of [$("pdf-btn"), $("print-btn")]) { a.setAttribute("aria-disabled", "true"); a.href = "#"; }
  for (const id of ["share-btn", "copy-btn", "all-btn"]) $(id).disabled = true;
  showTip();
}

// ---- Start ----
window.addEventListener("hashchange", () => {
  const w = where();
  if (w.id && (!C || String(C.id) !== w.id)) openContract(w.id, w.stage);
  else if (C && w.stage && w.stage !== stage && STEPS.some(([s]) => s === w.stage)) goStage(w.stage);
});
(async () => {
  applyPrefs();
  part("list");
  emptyWork();
  api("/auth/me").then((d) => { me = d.staff || d.user || d || {}; }).catch(() => {});
  try { await loadList(); } catch (err) { say(err.message, true); $("list").innerHTML = `<li class="empty">${esc(err.message)}</li>`; return; }
  const w = where();
  if (w.id) { await openContract(w.id, w.stage); part("work"); }
  else if (!seenGuide()) guide();
})();
