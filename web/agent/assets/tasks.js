// Nova Agent — Tasks: every task in Notes, from the Agent panel.
// In Notes, a "heading 3" with the word TASK in it is a task, with a status kept on the heading
// (Waiting, Soon, Working on it, Taking longer than expected, Done: see web/notes/js/tasks.js).
// The Tasks button (by Files, and in the header on a phone) lists them, from every note, each
// with how it's going: the ones on the go first, Done last. The list always fits on the screen,
// whatever its size: when there are more tasks than room, the most recently changed ones are
// shown (and "+N more" opens Notes). It keeps up by itself: Notes says when a note changes on
// this device, and Nova Bot is asked for the team's changes every 15 seconds.
//   Tap a task: Notes opens at it.  Tap its status: Notes opens at it with the status menu, so
//   the change is saved by Notes itself.  Chat: the task goes into the message box, ready to send,
//   just like Notes' own Chat button.
// It reads the notes where Notes keeps them: this browser's own (Local) notes, and the team's
// (Shared) notes from Nova Bot, with the copy Notes keeps here (changes waiting to go up win).
// It only ever reads: nothing here writes a note.
(() => {
  'use strict';
  const STATUSES = [
    { id: 'waiting', label: 'Waiting', short: 'Waiting' },
    { id: 'soon', label: 'Soon', short: 'Soon' },
    { id: 'working', label: 'Working on it', short: 'Working on it' },
    { id: 'longer', label: 'Taking longer than expected', short: 'Taking longer' },
    { id: 'done', label: 'Done', short: 'Done' },
  ];
  // The order on the list: on the go first, then coming up, then waiting; Done last
  const ORDER = ['working', 'longer', 'soon', 'waiting', 'done'];
  const nameOf = (id) => (STATUSES.find((s) => s.id === id) || STATUSES[0]).label;
  const shortOf = (id) => (STATUSES.find((s) => s.id === id) || STATUSES[0]).short;
  const statusOf = (v) => (STATUSES.some((s) => s.id === v) ? v : 'waiting');
  // Notes looks for new changes every 15 seconds while it's on screen; so does this list
  const POLL_MS = 15000;

  // ---------- A NOTE'S TASKS (the same rule as Notes' js/tasks.js) ----------

  const isTask = (h) => /\btask\b/i.test(h.textContent || '');
  // A note's words, one line per paragraph, list item or row (innerText needs a page on screen)
  function textOf(n) {
    const c = n.cloneNode(true);
    for (const br of c.querySelectorAll('br')) br.replaceWith('\n');
    for (const b of c.querySelectorAll('p, li, div, tr, h4, h5, h6, blockquote, pre')) b.prepend('\n');
    return c.textContent.replace(/[ \t ]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
  }
  // What's written under a task (until the next heading), for the chat
  function bodyOf(h) {
    const parts = [];
    for (let n = h.nextElementSibling; n && !/^(H1|H2|H3)$/.test(n.tagName) && !n.classList.contains('title'); n = n.nextElementSibling) {
      const t = textOf(n);
      if (t) parts.push(t);
    }
    return parts.join('\n').slice(0, 1500);
  }
  // A note's HTML as a page that's only read (nothing in it runs or loads)
  const parse = (html) => new DOMParser().parseFromString(`<!doctype html><body>${html || ''}`, 'text/html');

  // Every task in a note: { noteId, noteTitle, shared, updated, index, title, status, at, body }
  // (`at`: when Notes last set its status, if it has)
  function tasksIn(note) {
    const doc = parse(note.html);
    const heads = [...doc.body.children].filter((h) => h.tagName === 'H3' && isTask(h));
    return heads.map((h, index) => ({
      noteId: note.id,
      noteTitle: note.title || 'Untitled note',
      shared: note.shared === true,
      updated: note.updated || '',
      index,
      title: h.textContent.trim(),
      status: statusOf(h.getAttribute('data-task')),
      at: /^\d{4}-\d\d-\d\dT/.test(h.getAttribute('data-task-at') || '') ? h.getAttribute('data-task-at') : '',
      body: bodyOf(h),
    }));
  }

  // The words handed to Agent: the same as Notes' own Chat button
  function chatText(t) {
    return `Let's talk about this task from my note "${t.noteTitle}": ${t.title}\nStatus: ${nameOf(t.status)}${t.body ? `\n\nWhat the note says about it:\n${t.body}` : ''}`;
  }

  // Grouped by status, in ORDER; newest notes first, and in the note's own order within one
  function group(tasks) {
    const sorted = [...tasks].sort((a, b) => b.updated.localeCompare(a.updated) || a.noteId.localeCompare(b.noteId) || a.index - b.index);
    return ORDER.map((id) => ({ id, label: nameOf(id), tasks: sorted.filter((t) => t.status === id) }));
  }

  // When each task last changed: its status's own time from Notes, or when this device saw it
  // change (a new name or status), or, the first time it's seen, when its note last changed.
  // `memory` (task → { s: status, at }) is what this device saw last time; returns the new one.
  function stamp(tasks, memory, now) {
    const next = {};
    for (const t of tasks) {
      const key = `${t.noteId}|${t.title}`;
      const was = memory[key];
      const seen = was ? (was.s === t.status ? was.at : now) : t.updated || now;
      t.changed = [seen, t.at].filter(Boolean).sort().pop() || '';
      next[key] = { s: t.status, at: seen };
    }
    return next;
  }

  // As many as fit: the most recently changed first; then shown on the go first, Done last
  function choose(tasks, room) {
    const latest = [...tasks].sort((a, b) => (b.changed || '').localeCompare(a.changed || ''));
    const shown = latest.slice(0, Math.max(0, room));
    shown.sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (b.changed || '').localeCompare(a.changed || ''));
    return { shown, more: latest.length - shown.length };
  }

  // The team's notes as Notes would show them: the copy kept here, with Nova Bot's newer
  // versions on top, except notes changed here that haven't gone up yet (those are newer)
  function mergeShared(cache, fromBot, pending, signedIn) {
    if (signedIn === false) return [];
    const out = new Map(cache.map((n) => [n.id, n]));
    for (const raw of fromBot) {
      if (pending.has(raw.id)) continue;
      if (raw.deleted) out.delete(raw.id);
      else if (!out.has(raw.id) || (out.get(raw.id).rev || 0) <= (raw.rev || 0)) out.set(raw.id, raw);
    }
    return [...out.values()].map((n) => ({ ...n, shared: true }));
  }

  // ---------- WHERE NOTES KEEPS THEM ----------

  // One of Notes' IndexedDB stores, read in full. Opened exactly as Notes opens it, so that if it
  // isn't there yet it's made just as Notes would make it.
  function readStore(name) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('notes', { keyPath: 'id' });
        req.onerror = req.onblocked = () => resolve(null);
        req.onsuccess = () => {
          const d = req.result;
          try {
            const all = d.transaction('notes', 'readonly').objectStore('notes').getAll();
            all.onsuccess = () => { resolve(all.result || []); d.close(); };
            all.onerror = () => { resolve(null); d.close(); };
          } catch (err) {
            resolve(null);
            d.close();
          }
        };
      } catch (err) {
        resolve(null);
      }
    });
  }
  const lsGet = (key, fallback) => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (err) {
      return fallback;
    }
  };

  // What Nova Bot has said about the team's notes (kept for this visit; only changes are asked for)
  const bot = { cursor: 0, notes: new Map(), signedIn: null };
  async function pullBot() {
    try {
      for (let rounds = 0; rounds < 50; rounds++) {
        const res = await fetch(`/notes-api/changes?since=${bot.cursor}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
        if (res.status === 401) { bot.signedIn = false; bot.notes.clear(); bot.cursor = 0; return; }
        if (!res.ok) return; // Nova Agent on the PC has no shared notes; Nova Bot busy: the copy here will do
        const data = await res.json();
        bot.signedIn = true;
        for (const n of data.notes || []) bot.notes.set(n.id, n);
        bot.cursor = data.cursor || bot.cursor;
        if (data.more !== true) return;
      }
    } catch (err) {
      // Offline: the copy kept here will do
    }
  }

  async function allNotes(pull) {
    if (pull) await pullBot();
    const local = (await readStore('nova-notes')) || Object.values(lsGet('nova-notes/notes-v1', {}));
    const cache = (await readStore('nova-notes-shared')) || [];
    const pending = new Set(Object.keys(lsGet('nova-notes/shared-queue', {})));
    const shared = mergeShared(cache, [...bot.notes.values()], pending, bot.signedIn);
    const ids = new Set(shared.map((n) => n.id));
    return [...local.filter((n) => n && !ids.has(n.id)).map((n) => ({ ...n, shared: false })), ...shared];
  }

  // Reading a note again only when it has changed
  const seen = new Map(); // note id → { key, tasks }
  async function allTasks(pull) {
    const notes = (await allNotes(pull)).filter((n) => n && typeof n.html === 'string' && /<h3/i.test(n.html));
    const out = [];
    for (const n of notes) {
      const key = `${n.updated}|${n.rev || ''}|${n.title}|${n.html.length}|${n.shared === true}`;
      let hit = seen.get(n.id);
      if (!hit || hit.key !== key) seen.set(n.id, (hit = { key, tasks: tasksIn(n) }));
      out.push(...hit.tasks);
    }
    return out;
  }

  window.NovaTasks = { statuses: STATUSES, order: ORDER, tasksIn, chatText, group, stamp, choose, mergeShared, allTasks };


  // ---------- THE LIST (in the Agent panel) ----------

  const $ = (id) => document.getElementById(id);
  const btn = $('tasks-btn');
  if (!btn || !$('input')) return; // Not on Nova Agent's page (e.g. a test page)
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const CHAT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V15h.5A2.5 2.5 0 0 1 5 12.5z"/></svg>';
  const FILTER_KEY = 'nova-agent/tasks-filter';
  const SEEN_KEY = 'nova-agent/tasks-seen';
  // Room around the list's window, so it never touches the screen's edges
  const EDGE = 8;

  const dlg = document.createElement('dialog');
  dlg.className = 'rhythm tasks-dlg';
  dlg.id = 'tasks-dlg';
  dlg.setAttribute('aria-labelledby', 'tasks-title');
  dlg.innerHTML = `<div class="rh">
    <button type="button" class="icon-btn suite-x" data-close aria-label="Close">✕</button>
    <h3 id="tasks-title">Tasks</h3>
    <p class="tk-intro">Every task in Notes, and how it's going. Tap one to open it in Notes, tap its status to change it there, or chat about it here.</p>
    <div class="tk-filters" role="tablist" aria-label="Show"></div>
    <ol class="tk-list" aria-live="polite"></ol>
    <p class="tk-more" hidden><button type="button" class="mini" data-tk-notes></button></p>
    <p class="tk-foot"></p>
  </div>`;
  document.body.append(dlg);
  const rh = dlg.querySelector('.rh');
  const listEl = dlg.querySelector('.tk-list');
  const filtersEl = dlg.querySelector('.tk-filters');
  const moreEl = dlg.querySelector('.tk-more');
  const footEl = dlg.querySelector('.tk-foot');

  let tasks = [];
  let filter = 'all';
  try { filter = sessionStorage.getItem(FILTER_KEY) || 'all'; } catch (err) {}
  if (filter !== 'all' && !ORDER.includes(filter)) filter = 'all';
  let checked = null;
  let memory = lsGet(SEEN_KEY, {});

  // The number on the button: tasks that aren't done yet
  const counts = [btn];
  function paintCount() {
    const open = tasks.filter((t) => t.status !== 'done').length;
    for (const b of counts) {
      let c = b.querySelector('.tk-count');
      if (!c) { c = document.createElement('b'); c.className = 'tk-count'; c.setAttribute('aria-hidden', 'true'); b.append(c); }
      c.textContent = open > 99 ? '99+' : String(open);
      c.hidden = !open;
      b.title = open ? `Tasks from Notes: ${open} still to do` : 'Tasks from Notes';
      b.setAttribute('aria-label', b.title);
    }
  }

  // Reading the notes again (one at a time; a change meanwhile means one more read after)
  let busy = null;
  let again = false;
  let againPull = false;
  function refresh(pull) {
    if (busy) {
      again = true;
      againPull = againPull || pull;
      return busy;
    }
    busy = (async () => {
      try {
        const fresh = await allTasks(pull);
        memory = stamp(fresh, memory, new Date().toISOString());
        try { localStorage.setItem(SEEN_KEY, JSON.stringify(memory)); } catch (err) {}
        tasks = fresh;
        checked = new Date();
        paintCount();
        if (dlg.open) paint();
      } catch (err) {
        if (dlg.open && !tasks.length) listEl.innerHTML = '<li class="tk-empty">Couldn’t read your notes just now.</li>';
      } finally {
        busy = null;
        if (again) {
          const p = againPull;
          again = againPull = false;
          refresh(p);
        }
      }
    })();
    return busy;
  }

  function rowHtml(t) {
    return `<li class="tk st-${t.status}" data-tk="${esc(`${t.noteId}|${t.index}`)}">
      <button type="button" class="tk-go" data-tk-go title="${esc(t.title)}: open it in Notes"><span class="tk-title">${esc(t.title)}</span><span class="tk-note">in <b>${esc(t.noteTitle)}</b> · ${t.shared ? 'Shared' : 'Local'}</span></button>
      <button type="button" class="tk-st" data-tk-st title="${esc(nameOf(t.status))}: tap to change it in Notes">${esc(shortOf(t.status))}</button>
      <button type="button" class="tk-chat" data-tk-chat title="Talk about this task with Agent" aria-label="Talk about this task with Agent">${CHAT_ICON}</button>
    </li>`;
  }

  // Draw the list, with only as many tasks as the screen has room for
  function paint() {
    const groups = group(tasks);
    filtersEl.innerHTML = [['all', 'All', tasks.length], ...groups.map((g) => [g.id, shortOf(g.id), g.tasks.length])]
      .map(([id, label, n]) => `<button type="button" role="tab" class="tk-filter${id === 'all' ? '' : ` st-${id}`}" data-filter="${id}" aria-selected="${filter === id}" title="${esc(id === 'all' ? 'Every task' : nameOf(id))}">${esc(label)} <b>${n}</b></button>`)
      .join('');
    const notesCount = new Set(tasks.map((t) => t.noteId)).size;
    const when = checked ? checked.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    footEl.textContent = [tasks.length ? `From ${notesCount} note${notesCount === 1 ? '' : 's'}` : '', when ? `up to date ${when}` : '', bot.signedIn === false ? 'sign in to include the team’s notes' : '']
      .filter(Boolean).join(' · ');
    const wanted = filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);
    if (!wanted.length) {
      moreEl.hidden = true;
      listEl.innerHTML = tasks.length
        ? `<li class="tk-empty">Nothing ${filter === 'done' ? 'done' : `in “${esc(nameOf(filter))}”`} right now.</li>`
        : '<li class="tk-empty">No tasks yet. In Notes, write a <b>heading 3</b> with the word <b>TASK</b> in it, and it shows up here. <button type="button" class="mini" data-tk-notes>✎ Open Notes</button></li>';
      fitWindow();
      return;
    }
    const room = roomFor(wanted);
    const { shown, more } = choose(wanted, room);
    listEl.innerHTML = shown.map(rowHtml).join('');
    moreEl.hidden = !more;
    moreEl.querySelector('button').textContent = `+${more} more · open Notes`;
    fitWindow();
  }

  // The window's own size: never taller or wider than the screen
  function screenSize() {
    const vv = window.visualViewport;
    return { w: Math.floor(vv ? vv.width : innerWidth), h: Math.floor(vv ? vv.height : innerHeight) };
  }
  function fitWindow() {
    const { w, h } = screenSize();
    dlg.style.maxHeight = `${h - EDGE * 2}px`;
    dlg.style.maxWidth = `${w - EDGE * 2}px`;
  }
  // How many rows fit: measured, with the rest of the window drawn as it will be
  function roomFor(wanted) {
    fitWindow();
    const { h } = screenSize();
    const most = h - EDGE * 2;
    listEl.innerHTML = rowHtml(wanted[0]);
    const row = listEl.firstElementChild.getBoundingClientRect().height;
    const gap = parseFloat(getComputedStyle(listEl).rowGap) || 0;
    listEl.innerHTML = '';
    const without = (moreEl.hidden = true, rh.getBoundingClientRect().height);
    const all = wanted.length * row + (wanted.length - 1) * gap;
    if (without + all <= most) return wanted.length;
    moreEl.hidden = false;
    moreEl.querySelector('button').textContent = `+${wanted.length} more · open Notes`;
    const withMore = rh.getBoundingClientRect().height;
    return Math.max(0, Math.floor((most - withMore + gap) / (row + gap)));
  }

  const taskOf = (el) => {
    const li = el.closest('[data-tk]');
    return li && tasks.find((t) => `${t.noteId}|${t.index}` === li.dataset.tk);
  };

  // Notes, at the task (Nova Agent's own way of opening a panel)
  function openInNotes(t, withStatus) {
    dlg.close();
    const address = t ? `/notes/?note=${encodeURIComponent(t.noteId)}&task=${t.index}&title=${encodeURIComponent(t.title)}${withStatus ? '&status=1' : ''}` : '/notes/';
    if (!(window.NovaAgent && window.NovaAgent.open(address))) location.href = `/agent/?open=${encodeURIComponent(address)}`;
  }
  // The task, in the message box: the same conversation, ready to send
  function chatAbout(t) {
    dlg.close();
    const viewer = $('viewer');
    if (viewer && !viewer.hidden && $('viewer-close')) $('viewer-close').click();
    // On a phone: back to Agent, if Quests or Missions was showing
    const main = $('main');
    if (main && main.dataset.pane && main.dataset.pane !== 'chat') {
      const tab = document.querySelector('#tabbar [data-tab="pane:chat"]');
      if (tab) tab.click();
    }
    const input = $('input');
    input.value = chatText(t);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(() => input.focus(), 120);
  }

  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) return dlg.close();
    const f = e.target.closest('[data-filter]');
    if (f) {
      filter = f.dataset.filter;
      try { sessionStorage.setItem(FILTER_KEY, filter); } catch (err) {}
      return paint();
    }
    if (e.target.closest('[data-tk-notes]')) return openInNotes(null);
    const t = taskOf(e.target);
    if (!t) return;
    if (e.target.closest('[data-tk-go]')) openInNotes(t, false);
    else if (e.target.closest('[data-tk-st]')) openInNotes(t, true);
    else if (e.target.closest('[data-tk-chat]')) chatAbout(t);
  });

  function openList() {
    if (!dlg.open) dlg.showModal();
    if (!checked) listEl.innerHTML = '<li class="tk-empty">Loading…</li>';
    paint();
    refresh(true);
  }
  btn.addEventListener('click', openList);

  // On a phone the Agent panel's own header steps aside: the button sits in the top bar instead
  const left = document.querySelector('.topbar .top-side.left');
  if (left) {
    const phone = document.createElement('button');
    phone.type = 'button';
    phone.className = 'icon-btn phone-only tk-btn';
    phone.id = 'phone-tasks';
    phone.innerHTML = btn.innerHTML;
    phone.setAttribute('aria-haspopup', 'dialog');
    phone.addEventListener('click', openList);
    left.append(phone);
    counts.push(phone);
  }

  // A new size of screen (turning the phone, the keyboard, a resized window): fit again
  let fitting = 0;
  const refit = () => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(() => dlg.open && paint());
  };
  addEventListener('resize', refit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);

  // Keeping up by itself:
  // · Notes on this device (in a panel or another tab) says each time a note changes
  let soon = 0;
  const changed = () => {
    clearTimeout(soon);
    soon = setTimeout(() => refresh(false), 120);
  };
  try {
    if ('BroadcastChannel' in window) new BroadcastChannel('nova-notes').addEventListener('message', changed);
  } catch (err) {}
  addEventListener('storage', (e) => (!e.key || e.key.startsWith('nova-notes/')) && changed());
  // · the team's changes (and other devices'): asked of Nova Bot every 15 seconds, as Notes does,
  //   and whenever Nova Agent comes back into view
  setInterval(() => document.visibilityState === 'visible' && refresh(true), POLL_MS);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh(true));
  addEventListener('focus', () => refresh(true));
  // · closing a panel
  const viewer = $('viewer');
  if (viewer) new MutationObserver(() => viewer.hidden && refresh(false)).observe(viewer, { attributes: true, attributeFilter: ['hidden'] });
  // The number on the button from the start
  refresh(true);
})();
