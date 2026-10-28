#!/usr/bin/env bash
# Builds the Nova music test player: one self-contained page that plays the live music engine
# (web/phone/ambient.js, Nova Phone's own copy, inlined) so the pieces and settings can be heard on a computer or phone.
#   bash scripts/music-player.sh      ->  .checks/music-player/index.html
# Run it again after every change to the music. The page is artifact content (no <html>/<body>),
# needs no network (fonts fall back), and uses the engine's test-only hooks _live, _mix and _info.
set -euo pipefail
NA="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$NA/web/phone/ambient.js"
OUT_DIR="$NA/.checks/music-player"
mkdir -p "$OUT_DIR"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cat > "$TMP/page.html" <<'HTML'
<title>Nova Music Player</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700&display=swap">
<style>
  :root {
    --bg: #06040D; --card: #110C1F; --card2: #1A1230; --line: #2E2350;
    --text: #F2EEFA; --dim: #A79DC2; --pink: #FF5FA8; --pink-dim: #5A2244; --ok: #7CF0C8;
    color-scheme: dark;
  }
  :root[data-theme="light"] { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--bg); color: var(--text); }
  body {
    font: 17px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    background: radial-gradient(ellipse at 50% -10%, #1C0F33 0%, var(--bg) 60%) fixed, var(--bg);
    overflow-x: hidden;
  }
  main { max-width: 640px; margin: 0 auto; padding: 20px 16px 48px; }
  h1, h2 { font-family: Orbitron, "Eurostile", "Segoe UI", system-ui, sans-serif; letter-spacing: 0.04em; margin: 0; }
  h1 { font-size: 26px; color: var(--pink); }
  h2 { font-size: 14px; color: var(--dim); text-transform: uppercase; margin: 28px 0 10px; }
  .sub { color: var(--dim); margin: 4px 0 18px; font-size: 15px; }
  button, input { font: inherit; color: inherit; }
  button {
    min-height: 52px; border-radius: 14px; border: 1px solid var(--line); background: var(--card);
    padding: 10px 16px; cursor: pointer; touch-action: manipulation; text-align: left;
  }
  button:hover { border-color: #4A3A78; }
  button:focus-visible, input:focus-visible { outline: 3px solid var(--pink); outline-offset: 2px; }
  #play {
    width: 100%; min-height: 72px; font-family: Orbitron, system-ui, sans-serif; font-size: 22px;
    text-align: center; background: var(--pink); color: #1A0612; border: 0; font-weight: 700;
  }
  #play.on { background: var(--card2); color: var(--pink); border: 2px solid var(--pink); }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; margin-top: 16px; }
  .now { font-family: Orbitron, system-ui, sans-serif; font-size: 22px; color: var(--pink); }
  .row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; }
  .row span:first-child { color: var(--dim); }
  .row span:last-child { text-align: right; font-variant-numeric: tabular-nums; }
  .sound { display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: var(--line); margin-right: 6px; vertical-align: 1px; }
  .sound.yes { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
  #pieces { display: grid; gap: 8px; }
  #pieces button { width: 100%; }
  #pieces button b { display: block; font-weight: 600; }
  #pieces button small { display: none; color: var(--dim); font-size: 14px; margin-top: 2px; }
  #pieces button.playing { border: 2px solid var(--pink); background: var(--card2); }
  #pieces button.playing b::after { content: "  \25B6  playing"; color: var(--pink); font-weight: 500; font-size: 14px; }
  #pieces button.playing small { display: block; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .three { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
  .two button, .three button { text-align: center; width: 100%; }
  .seg button[aria-pressed="true"] { background: var(--pink-dim); border: 2px solid var(--pink); }
  .wide { width: 100%; text-align: center; margin-top: 8px; }
  .hint { color: var(--dim); font-size: 14px; margin: 6px 0 0; }
  .vol { display: flex; align-items: center; gap: 12px; }
  .vol input { flex: 1; min-width: 0; height: 44px; accent-color: var(--pink); }
  .vol output { width: 3.2em; text-align: right; font-variant-numeric: tabular-nums; }
  .code { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 26px; letter-spacing: 0.12em; color: var(--pink); }
  .typecode { display: flex; gap: 8px; margin-top: 8px; }
  .typecode input {
    flex: 1; min-width: 0; min-height: 52px; border-radius: 14px; border: 1px solid var(--line);
    background: var(--card); padding: 0 14px; text-transform: uppercase; letter-spacing: 0.1em;
    font-family: ui-monospace, Menlo, Consolas, monospace;
  }
  .typecode button { text-align: center; }
  #msg { min-height: 1.4em; }
  footer { color: var(--dim); font-size: 13px; margin-top: 32px; text-align: center; }
  .three button { padding: 10px 6px; font-size: 16px; }
  .opt { text-align: center; width: 100%; padding: 10px 6px; font-size: 16px; }
  .opt[aria-pressed="true"] { background: var(--pink-dim); border: 2px solid var(--pink); }
  .parts button[aria-pressed="true"] { border: 2px solid #4A3A78; }
  .parts button[aria-pressed="false"] { color: var(--dim); text-decoration: line-through; background: transparent; border-style: dashed; }
  .band { padding: 6px 0 0; margin-top: 4px; border-top: 1px solid var(--line); font-size: 15px; }
  .band span:first-child { display: block; color: var(--dim); }
  .seedrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .seedrow button { text-align: center; }
  button { white-space: nowrap; }
  #pieces button small { white-space: normal; }
  /* A computer window: three columns, all on one screen */
  @media (min-width: 960px) and (min-height: 640px) {
    main { max-width: 1240px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0 28px; padding: 24px 24px 16px; }
    .col { min-width: 0; }
    h2 { margin: 18px 0 8px; }
    .col > h2:first-child { margin-top: 4px; }
    .hint { margin-top: 4px; }
    footer { grid-column: 1 / -1; margin-top: 16px; }
  }
</style>

<main>
 <div class="col">
  <h1>Nova Music</h1>
  <p class="sub">The live music engine. Not a recording.</p>

  <button id="play" type="button">▶ Play</button>

  <div class="card" aria-live="polite">
    <div class="now" id="r-piece">Not playing</div>
    <div class="row"><span>Part</span><span id="r-section">–</span></div>
    <div class="row"><span>Speed and key</span><span id="r-tempo">–</span></div>
    <div class="row"><span>This piece for</span><span id="r-piecetime">–</span></div>
    <div class="row"><span>Next piece</span><span id="r-change">–</span></div>
    <div class="row"><span>Listening for</span><span id="r-total">–</span></div>
    <div class="row"><span>Sound</span><span><i class="sound" id="r-dot"></i><span id="r-sound">off</span></span></div>
    <div class="band"><span>Instruments</span><span id="r-band">–</span></div>
  </div>
  <p class="hint">Sound starts only after a tap.<br>Turn the phone's sound on.</p>

  <h2>Volume</h2>
  <div class="vol">
    <input id="vol" type="range" min="0" max="100" step="1" value="40" aria-label="Volume">
    <output id="vol-out">40%</output>
  </div>
 </div>
 <div class="col">
  <h2>Pieces</h2>
  <div id="pieces"></div>
  <button id="next" class="wide" type="button">Next piece ⏭</button>
  <p class="hint">Tap a piece to hear it now.</p>
 </div>
 <div class="col">
  <h2>Change piece by itself</h2>
  <div class="two seg" id="auto">
    <button type="button" data-v="on" aria-pressed="true">On</button>
    <button type="button" data-v="off" aria-pressed="false">Off: stay</button>
  </div>
  <p class="hint">On: a new piece every 4 to 8 minutes.<br>Changing this starts the piece again.</p>

  <h2>Sound options</h2>
  <div class="two">
    <button type="button" class="opt" id="long" aria-pressed="false">Long notes: Off</button>
    <button type="button" class="opt" id="crystal" aria-pressed="false">Crystal chimes: Off</button>
  </div>
  <p class="hint">Heard from the next bar.</p>

  <h2>Voice</h2>
  <div class="three seg" id="voice">
    <button type="button" data-v="normal" aria-pressed="true">Normal</button>
    <button type="button" data-v="only" aria-pressed="false">Voice only</button>
    <button type="button" data-v="none" aria-pressed="false">No voice</button>
  </div>

  <h2>Parts: tap to mute</h2>
  <div class="three parts" id="parts">
    <button type="button" data-p="drums" aria-pressed="true">Drums</button>
    <button type="button" data-p="bass" aria-pressed="true">Bass</button>
    <button type="button" data-p="chords" aria-pressed="true">Chords</button>
    <button type="button" data-p="bells/lead" aria-pressed="true">Lead</button>
    <button type="button" data-p="voice" aria-pressed="true">Voice</button>
    <button type="button" data-p="bells/stars" aria-pressed="true">Stars</button>
  </div>

  <h2>Variation</h2>
  <div class="seedrow">
    <span class="code" id="seed">–</span>
    <button id="newseed" type="button">New variation</button>
  </div>
  <div class="typecode">
    <input id="code" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="Type a code" aria-label="Variation code">
    <button id="usecode" type="button">Play code</button>
  </div>
  <p class="hint" id="msg"></p>
 </div>

  <footer>Engine: ambient.js · built __BUILT__</footer>
</main>

<script>
/*__AMBIENT_JS__*/
</script>
<script>
(function () {
  'use strict';
  const NA = window.NovaAmbient;
  const INFO = /*__PIECE_INFO__*/;
  const SECTION = { intro: 'Intro', verse: 'Verse', chorus: 'Chorus', bridge: 'Breakdown' };
  const VOL_KEY = 'nova-music-player-volume';
  const $ = (id) => document.getElementById(id);
  const state = { auto: true, picked: null, startedAt: 0 };

  // The page starts quiet: never start by itself because the music was on last time
  NA.stop();

  const mmss = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const seg = (box, v) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));

  // Pieces
  const list = $('pieces');
  NA.pieces.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = p.id;
    b.innerHTML = '<b></b><small></small>';
    b.querySelector('b').textContent = p.name;
    b.querySelector('small').textContent = INFO[p.id] || '';
    b.addEventListener('click', () => playPiece(p.id));
    list.appendChild(b);
  });

  async function ensurePlaying() {
    if (!NA.isPlaying()) { await NA.start(); state.startedAt = Date.now(); }
  }
  async function playPiece(id) {
    state.picked = id;
    NA._live({ piece: id, stay: !state.auto });
    await ensurePlaying();
    draw();
  }
  function currentId() { const i = NA._info(); return (i && i.id) || state.picked; }

  $('play').addEventListener('click', async () => {
    if (NA.isPlaying()) NA.stop();
    else await ensurePlaying();
    draw();
  });
  $('next').addEventListener('click', () => {
    const ids = NA.pieces.map((p) => p.id), cur = currentId();
    const next = ids[(ids.indexOf(cur) + 1) % ids.length];
    playPiece(cur ? next : ids[0]);
  });
  $('auto').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.auto = b.dataset.v === 'on';
    seg($('auto'), b.dataset.v);
    const cur = currentId();
    if (cur) NA._live({ piece: cur, stay: !state.auto });
  });

  // Volume, remembered on this device
  function setVol(v) {
    $('vol').value = v; $('vol-out').textContent = v + '%';
    NA.setVolume(v / 100);
  }
  let savedVol = 40;
  try { const v = Number(localStorage.getItem(VOL_KEY)); if (localStorage.getItem(VOL_KEY) !== null && v >= 0 && v <= 100) savedVol = v; } catch (e) { /* storage blocked */ }
  setVol(savedVol);
  $('vol').addEventListener('input', () => {
    const v = Number($('vol').value);
    setVol(v);
    try { localStorage.setItem(VOL_KEY, String(v)); } catch (e) { /* storage blocked */ }
  });

  // Long notes and crystal chimes: one button each, tap to switch
  function drawOpts() {
    const l = NA.longNotes(), c = NA.crystals();
    $('long').textContent = 'Long notes: ' + (l ? 'On' : 'Off'); $('long').setAttribute('aria-pressed', String(l));
    $('crystal').textContent = 'Crystal chimes: ' + (c ? 'On' : 'Off'); $('crystal').setAttribute('aria-pressed', String(c));
  }
  $('long').addEventListener('click', () => { NA.setLongNotes(!NA.longNotes()); drawOpts(); });
  $('crystal').addEventListener('click', () => { NA.setCrystals(!NA.crystals()); drawOpts(); });
  drawOpts();

  // Voice and parts: one mix. Voice only = the voice alone; a muted part is silent
  const mix = { voiceOnly: false, muted: new Set() };
  function applyMix() {
    NA._mix({ solo: mix.voiceOnly ? 'voice' : null, mute: [...mix.muted] });
    seg($('voice'), mix.voiceOnly ? 'only' : mix.muted.has('voice') ? 'none' : 'normal');
    $('parts').querySelectorAll('button').forEach((b) => {
      const on = mix.voiceOnly ? b.dataset.p === 'voice' : !mix.muted.has(b.dataset.p);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  $('voice').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    mix.voiceOnly = b.dataset.v === 'only';
    if (b.dataset.v === 'none') mix.muted.add('voice'); else mix.muted.delete('voice');
    applyMix();
  });
  $('parts').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (mix.voiceOnly) { mix.voiceOnly = false; mix.muted = new Set(['drums', 'bass', 'chords', 'bells/lead', 'bells/stars']); }
    const p = b.dataset.p;
    if (mix.muted.has(p)) mix.muted.delete(p); else mix.muted.add(p);
    applyMix();
  });

  // Variations
  const CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  function randomCode() {
    const n = new Uint32Array(6);
    try { crypto.getRandomValues(n); } catch (e) { for (let i = 0; i < 6; i++) n[i] = Math.floor(Math.random() * 4294967296); }
    let s = ''; for (let i = 0; i < 6; i++) s += CHARS[n[i] % CHARS.length];
    return s;
  }
  async function playCode(code) {
    const cur = NA.isPlaying() ? currentId() : state.picked;
    NA._live({ seed: code, piece: cur, stay: !state.auto });
    await ensurePlaying();
    draw();
  }
  $('newseed').addEventListener('click', () => { $('msg').textContent = ''; playCode(randomCode()); });
  function useTyped() {
    const v = $('code').value.toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (!v) { $('msg').textContent = 'Type a code first, like K7M2QX.'; return; }
    $('msg').textContent = 'Playing ' + v + '.';
    playCode(v);
  }
  $('usecode').addEventListener('click', useTyped);
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') useTyped(); });

  // Live readout
  function bandText(b) {
    const parts = [['chords', b.comp], ['lead', b.lead], ['answers', b.answer], ['bass', b.bass], ['beat', b.beat + ', ' + b.snare], ['extra drums', b.perc], ['chorus colour', b.color]];
    let t = parts.filter(([, v]) => v && v !== 'none').map(([k, v]) => k + ': ' + v).join(' · ');
    if (NA.crystals()) t += ' · crystals on: glass instead, bell: ' + b.bell + (b.stars ? ', stars' : '');
    return t;
  }
  function draw() {
    const on = NA.isPlaying(), i = NA._info();
    $('play').textContent = on ? '■ Stop' : '▶ Play';
    $('play').classList.toggle('on', on);
    $('seed').textContent = i.seed || NA.seed() || '–';
    const id = on && i.id ? i.id : null;
    list.querySelectorAll('button').forEach((b) => b.classList.toggle('playing', b.dataset.id === id));
    $('r-piece').textContent = id ? i.name : 'Not playing';
    $('r-section').textContent = id && i.section ? SECTION[i.section] + ', bar ' + i.bar + ' of ' + i.bars : '–';
    $('r-tempo').textContent = id ? i.bpm + ' bpm · ' + i.key : '–';
    $('r-piecetime').textContent = id ? mmss(i.playedFor) : '–';
    $('r-change').textContent = !id ? '–' : i.changeIn == null ? 'stays on this one' : 'in ' + mmss(i.changeIn);
    $('r-band').textContent = id && i.band ? bandText(i.band) : '–';
    $('r-total').textContent = on && state.startedAt ? mmss((Date.now() - state.startedAt) / 1000) : '–';
    const sound = on && Number($('vol').value) > 0;
    $('r-dot').classList.toggle('yes', sound);
    $('r-sound').textContent = !on ? 'off' : sound ? 'on' : 'volume is 0';
  }
  window.addEventListener('novaambientchange', draw);
  window.addEventListener('novaambientseed', draw);
  setInterval(draw, 250);
  draw();
})();
</script>
HTML

node - "$SRC" "$TMP/page.html" "$OUT_DIR/index.html" "$NA/web/phone/music/voices.mp3" <<'JS'
const fs = require('fs');
const [src, tpl, out, voices] = process.argv.slice(2);
const engine = fs.readFileSync(src, 'utf8');
// One-line descriptions from the engine's header comment ("   Satellite  a glass arpeggio, ...")
const header = engine.slice(0, engine.indexOf('*/'));
const info = {};
for (const m of header.matchAll(/^\s+([A-Z][a-z]+)\s{2,}(\S.*)$/gm)) info[m[1].toLowerCase()] = m[2].trim();
for (const id of ['_live', '_mix', '_info']) if (!engine.includes(id + ':')) throw new Error('ambient.js has no ' + id + ' hook');
const safe = engine.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const built = new Date().toISOString().slice(0, 16).replace('T', ' ');
const page = fs.readFileSync(tpl, 'utf8')
  .replace('/*__AMBIENT_JS__*/', () => safe)
  .replace('/*__PIECE_INFO__*/', () => JSON.stringify(info))
  .replace('__BUILT__', built)
  // (the singers' notes, music/voices.mp3, inside the page: it has no server to fetch them from)
  .replace('<script>', () => `<script>window.NovaAmbientVoices = "data:audio/mpeg;base64,${fs.readFileSync(voices).toString('base64')}";</script>\n<script>`);
fs.writeFileSync(out, page);
console.log(`${out}  (${Math.round(page.length / 1024)} KB, ${Object.keys(info).length} piece descriptions)`);
JS
