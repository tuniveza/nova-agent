/* Nova Ambient: Nova's never-ending space ambient music for all of Nova Agent (Cosmo Glass).
   Everything is made live with the Web Audio API: no audio files, no libraries, no network.
   Calm and sparse, but always moving: slow glass pads (48–72 bpm) that change every two or
   four bars in floating progressions, a soft deep drone on each chord's root, and a slow melody
   of four-bar motifs that come back and get answered, often by a second voice, with long rests
   in between. It develops in sections: an intro, A and B, and now and then a breakdown.
   Kept low so it sits behind everything, warm (no bright highs), never the same twice.

   Pieces: six take turns, each for a few minutes, crossfading slowly into the next (never the
   same piece twice running):
     Nebula            slow glass pads, a crystal chime melody answered by a soft sine, glass
                       chords rolling up now and then, star twinkles and far air
     Orbit             a soft glass arpeggio circling the chords, a slow low pulse, a singing
                       bowl melody answered by a chime an octave up
     Deep field        a far choir, deep drones, a very sparse singing bowl motif answered an
                       octave down, dim distant stars
     Aurora            shimmering glass pads that slowly beat, a gliding sine lead like a far
                       theremin, answered by a chime
     Solar wind        swells of soft noise drifting in pitch, a low breathing pulse, an ice
                       kalimba motif answered by a soft sine
     Starlight lounge  the old warmth, in glass: Rhodes chords, a round bass, a very soft slow
                       beat (often resting), vibraphone answered by a chime, stars
   All of them are in or next to D lydian (the sound effects' key), so they always fit.

   Seeds: every listen is generated from a seed (a short code like "K7M2QX"). The seed
   chooses the order of the pieces, each piece's key and mode, its tempo, its progressions,
   motifs and melody shapes, its bass, when the beat plays, the size of the reverb and
   the echo, and its textures. A new random seed each session; a liked one can be kept (it then
   plays every time) or typed back in to hear that variation again.
     NovaAmbient.seed()            the seed playing now
     NovaAmbient.setSeed("K7M2QX") play that variation (crossfades)
     NovaAmbient.newSeed()         a fresh random variation
     NovaAmbient.keepSeed(true)    play this seed every time (false: a new one each session)
     NovaAmbient.piece()           { id, name } of the piece playing now
     window 'novaambientseed' event (every page and panel): { seed, kept, piece }

   One player for the whole app: it plays in Nova Agent's main page, so it carries on
   while panels open and close. Inside a panel this file just hands over to that one.
   On or off is remembered on the device ("nova-music"); when it was on, it starts
   again on the first tap (browsers only allow sound after a tap). It pauses (fading
   out) while the app is hidden and fades back in when it's shown again.
   The colour of the theme tints it, subtly: warm themes a touch darker, cool a touch airier.

   Usage (from a tap/click handler):
     NovaAmbient.toggle().then(playing => ...)
     NovaAmbient.setVolume(0.4)
     NovaAmbient.onchange = playing => updateButton(playing)
     window.addEventListener('novaambientchange', e => e.detail.on)  // every page, every panel
*/
(function () {
  'use strict';
  if (window.NovaAmbient) return;

  // Inside a panel: use the main page's player (same site), so there's only ever one
  let main = null;
  try { if (window.top !== window && window.top.NovaAmbient) main = window.top.NovaAmbient; } catch (e) { /* another site's page */ }
  if (main) {
    const call = (name, ...args) => (typeof main[name] === 'function' ? main[name](...args) : null);
    const here = {
      start: () => main.start(),
      stop: () => main.stop(),
      toggle: () => main.toggle(),
      setVolume: (v) => main.setVolume(v),
      isPlaying: () => main.isPlaying(),
      wanted: () => main.wanted(),
      nudge: () => main.nudge(),
      seed: () => call('seed'),
      setSeed: (s) => call('setSeed', s),
      newSeed: () => call('newSeed'),
      keepSeed: (on) => call('keepSeed', on),
      keepFor: (mode) => call('keepFor', mode),
      keepMode: () => call('keepMode'),
      volume: () => call('volume'),
      keptSeed: () => call('keptSeed'),
      piece: () => call('piece'),
      pieces: main.pieces,
      onchange: null
    };
    window.addEventListener('novaambientchange', (e) => {
      if (typeof here.onchange === 'function') { try { here.onchange(e.detail.on); } catch (err) { /* listener's problem */ } }
    });
    window.NovaAmbient = here;
    return;
  }

  const KEY = 'nova-music';
  const SEED_KEY = 'nova-music-seed';   // a kept seed (plays every time); none: a new one each session
  const LAST_KEY = 'nova-music-last';   // the seed heard most recently (so it can be found again)

  // ---- Seeds: a small, fast, repeatable random number generator ------------------
  const SEED_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  function randomSeed() {
    let s = '';
    const n = new Uint32Array(6);
    try { crypto.getRandomValues(n); } catch (e) { for (let i = 0; i < 6; i++) n[i] = Math.floor(Math.random() * 4294967296); }
    for (let i = 0; i < 6; i++) s += SEED_CHARS[n[i] % SEED_CHARS.length];
    return s;
  }
  function cleanSeed(s) {
    const v = String(s == null ? '' : s).toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 12);
    return v || null;
  }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  // mulberry32: one stream of numbers in [0, 1) from a 32-bit number
  function rngFrom(n) {
    let a = n >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Each part of the music has its own stream, so the same seed always gives the same choices
  // whatever order the scheduler happens to ask in
  const stream = (seed, label) => rngFrom(hashStr(seed + '|' + label));
  const rr = (r, a, b) => a + r() * (b - a);
  const pk = (r, list) => list[Math.floor(r() * list.length)];
  function weighted(r, items, weights) {
    let x = r() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) { if ((x -= weights[i]) <= 0) return items[i]; }
    return items[items.length - 1];
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---- Keys and chords -----------------------------------------------------------------
  // Every key is one of the three note-sets around D lydian (A major's notes; D major's, one
  // note away; E major's, one note away the other side), so the sound effects always fit.
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const MODE_DEG = { ionian: 0, dorian: 1, lydian: 3, mixolydian: 4, aeolian: 5 };
  function makeKey(r, modes) {
    const home = weighted(r, [9, 2, 4], [0.55, 0.3, 0.15]);
    const mode = pk(r, modes);
    const d = MODE_DEG[mode];
    const steps = [];
    for (let i = 0; i < 7; i++) steps.push((MAJOR[(d + i) % 7] - MAJOR[d] + 12) % 12);
    return { tonic: (home + MAJOR[d]) % 12, steps, mode };
  }
  // Semitones above the key's tonic of scale step n (any whole number, up or down)
  const semi = (key, n) => 12 * Math.floor(n / 7) + key.steps[((n % 7) + 7) % 7];
  // The MIDI note of the tonic nearest to a note
  const tonicNear = (key, near) => near + ((((key.tonic - near) % 12) + 18) % 12) - 6;
  function quality(key, d) {
    const third = semi(key, d + 2) - semi(key, d), fifth = semi(key, d + 4) - semi(key, d);
    return fifth !== 7 ? 'dim' : third === 4 ? 'maj' : 'min';
  }
  // Wandering chords on the scale's major and minor chords: moves by fourths and fifths a little
  // more likely, home a little more likely, the ones heard lately less likely
  function Harmony(key, r) {
    const ok = [0, 1, 2, 3, 4, 5, 6].filter((d) => quality(key, d) !== 'dim');
    let cur = 0;
    const recent = [0];
    return {
      next() {
        const opts = ok.filter((d) => d !== cur);
        const w = opts.map((d) => {
          const m = (((d - cur) % 7) + 7) % 7;
          let x = m === 3 || m === 4 ? 1.4 : m === 1 || m === 6 ? 1 : 0.85;
          if (d === 0) x *= 1.3;
          return x / (1 + 2 * recent.filter((q) => q === d).length);
        });
        cur = weighted(r, opts, w);
        recent.push(cur);
        if (recent.length > 5) recent.shift();
        return cur;
      },
      get cur() { return cur; }
    };
  }
  // Voicings: which chord tones (0 root, 1 third, 2 fifth, 3 seventh, 4 ninth, 5 eleventh) in which octave
  const STYLES = {
    open:   [[0, 0], [2, 0], [4, 0], [1, 1], [3, 1]],
    wide:   [[0, 0], [2, 0], [1, 1], [4, 1], [2, 2]],
    eleven: [[0, 0], [2, 0], [3, 0], [4, 1], [5, 1]],
    air:    [[0, 0], [2, 0], [4, 0], [1, 1]],
    sus:    [[0, 0], [2, 0], [0, 1], [4, 1]]
  };
  // A chord's notes in a style, placed near a centre (and near the last chord, so they move
  // smoothly), with any muddy close rubs in the low register taken out
  function voice(key, d, style, center, prev) {
    const root = semi(key, d);
    const q = quality(key, d);
    const offs = [];
    for (const [k, oct] of STYLES[style]) {
      let kk = k;
      const t = semi(key, d + 2 * k) - root;
      if (k === 4 && t % 12 === 1) kk = 2;                                  // no flat ninths
      if (k === 5 && !((q === 'min' && t % 12 === 5) || (q === 'maj' && t % 12 === 6))) kk = 2; // only lush elevenths
      offs.push(semi(key, d + 2 * kk) + 12 * oct);
    }
    const mean = offs.reduce((a, b) => a + b, 0) / offs.length;
    const target = prev ? 0.5 * center + 0.5 * prev.reduce((a, b) => a + b, 0) / prev.length : center;
    const base = tonicNear(key, Math.round(target - mean));
    const notes = [];
    for (const n of offs.map((o) => o + base).sort((x, y) => x - y)) {
      if (notes.some((m) => n - m === 0 || (n - m <= 1 && n < 70) || (n - m <= 2 && n < 55))) continue;
      notes.push(n);
    }
    return notes;
  }
  const bassOf = (key, d, lo) => { const pc = (key.tonic + semi(key, d)) % 12; return lo + ((pc - lo) % 12 + 12) % 12; };

  // A soft curve for the very end: does nothing at all to anything quieter than −10 dBFS (the
  // music is far below that), and rounds off anything louder so it can never clip
  function safetyCurve() {
    const n = 4097, c = new Float32Array(n), T = 0.3;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
      c[i] = a <= T ? x : Math.sign(x) * (T + (1 - T) * Math.tanh((a - T) / (1 - T)));
    }
    return c;
  }

  // =====================================================================================
  // The engine: one seed's music on one audio context (the live one, or an offline one for checks)
  // =====================================================================================
  const PIECE_NAMES = { nebula: 'Nebula', orbit: 'Orbit', deep: 'Deep field', aurora: 'Aurora', wind: 'Solar wind', lounge: 'Starlight lounge' };
  // How loud each piece sits, so they all match Nebula (measured: scripts/audio-levels.mjs)
  const TRIM = { nebula: 1, orbit: 1.3, deep: 1.15, aurora: 1, wind: 1.3, lounge: 1.15 };

  function Engine(ctx, dest, seed, opts) {
    opts = opts || {};
    const S = (label) => stream(seed, label);
    const prog = S('programme');
    let tone = opts.tone || 0;      // −1 warm theme … +1 cool theme
    const bright = () => 1 + 0.05 * tone;
    const held = new Set();          // long-running sources, stopped when the engine goes
    const stats = { lead: 0, bass: 0, chord: 0, drum: 0 }; // notes played, per player (for checks)

    // ---- Small helpers --------------------------------------------------------
    function gain(value) { const g = ctx.createGain(); g.gain.value = value; return g; }
    function osc(type, freq) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
    function filter(type, freq, q) {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      return f;
    }
    // Stereo placement; very old Safari has no StereoPanner, so just pass through.
    function panner(v) {
      if (!ctx.createStereoPanner) return gain(1);
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, v));
      return p;
    }
    // Glide a parameter from wherever it is now to a new value (no clicks).
    function glide(param, value, seconds) {
      const now = ctx.currentTime;
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
      param.linearRampToValueAtTime(value, now + seconds);
    }
    // A soft swell: fade up, hold, then fade away. Returns when it's silent.
    function envelope(g, t, peak, attack, hold, release) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.setValueAtTime(peak, t + hold);
      g.gain.setTargetAtTime(0, t + hold, release / 5);
      return t + hold + release + 0.5;
    }
    // When a sound finishes, unplug all its nodes so nothing piles up over hours.
    // (links: [from, toParam] connections from shared wobblers into this sound's params)
    function disposeWhenDone(source, nodes, links) {
      source.onended = () => {
        for (const n of nodes) { try { n.disconnect(); } catch (e) { /* already gone */ } }
        if (links) for (const [from, to] of links) { try { from.disconnect(to); } catch (e) { /* already gone */ } }
      };
    }

    // ---- Reverb: a procedural "big room" impulse response -----------------------
    // Stereo noise that decays over several seconds and gets darker as it fades.
    function makeImpulse(seconds, r) {
      const rate = ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buf = ctx.createBuffer(2, len, rate);
      const dark = rr(r, 0.65, 0.85);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let smooth = 0;
        for (let i = 0; i < len; i++) {
          const t = i / rate;
          const k = 0.9 - dark * (i / len);                 // brightness falls over time
          smooth += k * ((r() * 2 - 1) - smooth);
          const fadeIn = Math.min(1, i / (rate * 0.01));    // no sharp start
          d[i] = smooth * Math.exp(-6.9 * t / seconds) * (1 - i / len) * fadeIn;
        }
      }
      return buf;
    }

    // Looping noise beds (white, pink or brown), made once, seamless where they loop
    const noiseCache = {};
    function loopNoise(kind) {
      if (noiseCache[kind]) return noiseCache[kind];
      const rate = ctx.sampleRate, len = Math.floor(rate * 6), fade = Math.floor(rate * 0.5);
      const buf = ctx.createBuffer(2, len, rate);
      const r = S('noise:' + kind);
      for (let ch = 0; ch < 2; ch++) {
        const g = new Float32Array(len + fade);
        let b0 = 0, b1 = 0, b2 = 0, br = 0, peak = 1e-9;
        for (let i = 0; i < g.length; i++) {
          const x = r() * 2 - 1;
          if (kind === 'pink') {
            b0 = 0.99765 * b0 + x * 0.099046; b1 = 0.963 * b1 + x * 0.2965164; b2 = 0.57 * b2 + x * 1.0526913;
            g[i] = b0 + b1 + b2 + x * 0.1848;
          } else if (kind === 'brown') {
            br = (br + 0.02 * x) / 1.02; g[i] = br;
          } else g[i] = x;
        }
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          d[i] = i < fade ? g[i] * Math.sqrt(i / fade) + g[len + i] * Math.sqrt(1 - i / fade) : g[i];
          peak = Math.max(peak, Math.abs(d[i]));
        }
        for (let i = 0; i < len; i++) d[i] /= peak;
      }
      noiseCache[kind] = buf;
      return buf;
    }
    function noiseSource(kind, r) {
      const s = ctx.createBufferSource();
      s.buffer = loopNoise(kind);
      s.loop = true;
      s.loopStart = 0; s.loopEnd = s.buffer.duration;
      s.playbackRate.value = r ? rr(r, 0.97, 1.03) : 1;
      return s;
    }

    // ---- The mixing desk (once per engine) ---------------------------------------------
    // Master: gentle compressor, a soft top end like an old tape, then the engine's fader.
    const fader = gain(opts.instant ? 1 : 0);
    fader.connect(dest);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 3;
    comp.attack.value = 0.05; comp.release.value = 0.6;
    // (a record's mix, not a game's: the low end lifted, a clearer top, a drier room)
    const warmBase = rr(prog, 8800, 10400);
    const warm = filter('lowpass', warmBase * (1 + 0.07 * tone), 0.3);
    // (and a trim after the compressor: the fuller mix sits as quietly as the old one did)
    const trim = gain(0.42);
    comp.connect(warm).connect(trim).connect(fader);
    const weight = ctx.createBiquadFilter();
    weight.type = 'lowshelf'; weight.frequency.value = 130; weight.gain.value = 5;
    weight.connect(comp);
    // Reverb send/return: its size is part of the seed.
    const reverbIn = gain(1);
    const verb = ctx.createConvolver();
    const roomSize = rr(prog, 4.6, 7.2);
    verb.buffer = makeImpulse(roomSize, S('room'));
    const verbOut = gain(0.55);
    reverbIn.connect(verb);
    verb.connect(verbOut);
    verbOut.connect(weight);
    // Two soft, darkened echoes (one for the piece playing, one for the piece coming in), each
    // piece setting its own echo time while its line is quiet.
    const lines = [0, 1].map(() => {
      const delay = ctx.createDelay(2);
      delay.delayTime.value = 0.52;                 // roughly a dotted eighth
      const echoTone = filter('lowpass', 2200, 0.3);
      const back = gain(0.35);
      const echoOut = gain(0.3);
      delay.connect(echoTone).connect(back).connect(delay); // feedback loop
      echoTone.connect(echoOut);
      echoOut.connect(weight);
      echoOut.connect(reverbIn);
      return { input: delay, back, echoTone };
    });

    // ---- Pieces: each one plays for a few minutes, then crossfades into the next ----------
    let index = 0;
    let pieces = [];
    let switchAt = Infinity;
    let fadeNext = 0.05;
    let last = null;
    const order = [];
    const history = [];
    function nextName() {
      if (opts.piece) return opts.piece;
      if (!order.length) {
        const names = Object.keys(BUILD);
        for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(prog() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
        if (names[0] === last) names.push(names.shift());
        order.push(...names);
      }
      return order.shift();
    }
    const equalPower = (up, level) => {
      const c = new Float32Array(33);
      for (let i = 0; i < 33; i++) { const x = i / 32; c[i] = level * (up ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2)); }
      return c;
    };
    function begin(t, fadeIn) {
      const name = nextName();
      last = name;
      const len = opts.piece ? Infinity : (opts.pieceSeconds || rr(prog, 240, 480));
      const fadeOut = opts.fadeSeconds || rr(prog, 16, 26);
      const end = t + len + fadeOut;
      const i = index++;
      const r = (label) => S('p' + i + ':' + name + ':' + label);
      const line = lines[i % 2];
      const trim = TRIM[name] || 1;
      const p = { id: name, name: PIECE_NAMES[name], i, t0: t, end, fadeAt: end - fadeOut, r, line, schedule: () => {} };
      p.ins = [gain(0), gain(0), gain(0)];
      p.ins[0].connect(weight); p.ins[1].connect(reverbIn); p.ins[2].connect(line.input);
      for (const g of p.ins) {
        g.gain.setValueCurveAtTime(equalPower(true, trim), t, Math.max(0.05, fadeIn));
        if (isFinite(end)) g.gain.setValueCurveAtTime(equalPower(false, trim), end - fadeOut, fadeOut);
      }
      // A piece's echo: its own time and feedback, set while its line is quiet
      line.input.delayTime.setValueAtTime(rr(r('echo'), 0.38, 0.7), t);
      line.back.gain.setValueAtTime(rr(r('echo'), 0.28, 0.4), t);
      // A bus into the piece's dry, reverb and echo sends
      p.layer = (dry, wet, echo) => {
        const g = gain(1);
        if (dry) g.connect(gain(dry)).connect(p.ins[0]);
        if (wet) g.connect(gain(wet)).connect(p.ins[1]);
        if (echo) g.connect(gain(echo)).connect(p.ins[2]);
        return g;
      };
      // Events may still begin a little way into the fade-out
      p.alive = (at) => at < end - fadeOut * 0.6;
      // Keep a source going for the whole piece
      p.hold = (src) => {
        held.add(src);
        src.start(t);
        if (isFinite(end)) src.stop(end + 0.5);
        src.onended = () => { held.delete(src); try { src.disconnect(); } catch (e) { /* gone */ } };
        return src;
      };
      BUILD[name](p);
      pieces.push(p);
      history.push({ id: name, at: t });
      switchAt = t + len;
      fadeNext = fadeOut;
      return p;
    }

    // ================= Space ambient: slow glass, crystal chimes and soft deep drones =================
    // Each piece moves slowly (48–72 bpm, chosen by the seed) with four players:
    //   chords  glass pads (or a far choir, or a glass Rhodes) that change every two or four bars in
    //           floating progressions, voiced so they move smoothly; in Orbit a soft glass arpeggio,
    //           in Nebula a slow roll of glass now and then
    //   bass    a soft, deep drone on each chord's root that swells in and lets go (Orbit and Solar
    //           wind: a slow low pulse; Starlight lounge: a round bass line)
    //   lead    a slow, sparse melody of four-bar motifs that come back and are answered, often by a
    //           second voice (crystal chime, singing bowl, a soft sine like a far theremin, ice kalimba)
    //   drums   only in Starlight lounge: a very soft, slow beat, often resting
    // The music develops in sections: a short intro, then A and B (two progressions, each with its
    // own motif) and now and then a breakdown (pads, a long drone, one lone phrase).

    // Progressions as scale steps (0 = the key's home chord), four chords each
    const PROGS = {
      float: [[0, 1, 0, 5], [0, 5, 3, 1], [3, 1, 0, 0], [0, 2, 1, 5], [5, 3, 0, 1], [0, 4, 1, 5], [3, 0, 5, 1], [0, 3, 1, 2]],
      deep: [[0, 5, 3, 0], [0, 3, 5, 6], [0, 6, 3, 4], [5, 3, 0, 6], [0, 2, 5, 3], [3, 5, 0, 0], [0, 6, 5, 3]]
    };
    // Melody rhythms: [beat, length in beats] across four bars (16 beats): few notes, long ones, room
    const RHYTHMS = [
      [[0, 3], [3, 1], [4, 6], [12, 3]],
      [[0, 1.5], [1.5, 1.5], [3, 5], [10, 2], [12, 3.5]],
      [[0, 2], [2, 2], [4, 1], [5, 7]],
      [[1, 1], [2, 1], [3, 4], [8, 2], [10, 5]],
      [[0, 4], [4, 2], [6, 7]],
      [[0.5, 1.5], [2, 2], [4, 4], [9, 1], [10, 4]],
      [[0, 1], [1, 1], [2, 6], [10, 1], [11, 4]],
      [[2, 2], [4, 3], [7, 1], [8, 6]]
    ];
    // Melody shapes, as scale steps from note to note: a leap up and a slow fall, a sigh, a question,
    // a held note that falls away, a dip and a rise...
    const SHAPES = [[4, -1, -1, -2], [-1, -2, 3, -1], [2, 1, 2, -3], [3, 0, -1, -2], [-3, 4, 1, -2], [1, -1, 3, -2], [5, -2, -1, -1], [-2, -1, 4, -1]];
    // Which four-bar slots of a section have a phrase: c the motif (the call), c2 the motif with a new
    // ending, a the answer (turned the other way, coming home, often in the second voice), - a rest
    const SLOTS = {
      intro: [['-'], ['c']],
      A: [['c', '-', 'a', '-'], ['c', 'a', '-', '-'], ['c', '-', 'c2', 'a'], ['c', '-', '-', 'a'], ['-', 'c', 'a', '-']],
      B: [['c', 'a', '-', '-'], ['-', 'c', '-', 'a'], ['c', '-', 'a', 'c2']],
      break: [['-', 'c'], ['c', '-'], ['-', 'a']]
    };
    // Bass, one bar each: [beat, what, length in beats]. R root, 5 fifth, 3 third, 8 octave, A a note
    // leading into the next chord's root. (A drone holds each root until the chord changes.)
    const BASS = {
      pulse: [[[0, 'R', 1.6], [2, 'R', 1.6]], [[0, 'R', 2.6], [3, '5', 0.9]], [[0, 'R', 1.2], [1.5, 'R', 0.4], [2, '8', 1.6]]],
      swell: [[[0, 'R', 3.6]], [[0, 'R', 2.4], [2.5, '5', 1.4]]],
      lounge: [[[0, 'R', 2.5], [2.75, '5', 0.75], [3.5, 'A', 0.5]], [[0, 'R', 1.75], [2, '3', 1], [3, '5', 1]], [[0, 'R', 3.25], [3.5, 'A', 0.5]]]
    };
    // Starlight lounge's glass Rhodes, how it's played in a bar: [beat, length in beats] ('bar': held)
    const COMP = [[[0, 'bar']], [[0, 2], [2.5, 1.5]], [[0, 1.5], [2, 2]], [[0, 2.5], [3.5, 0.5]]];
    // Orbit's glass arpeggio: when the notes fall in a bar (beats), and the order of the chord's notes
    const ARP_RHYTHMS = [[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 0.75, 1.5, 2, 2.75, 3.5], [0, 1, 1.5, 2.5, 3], [0, 0.5, 1.5, 2, 3]];
    const ARP_ORDERS = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 1, 2, 3, 2, 1], [3, 2, 1, 0, 1, 2], [0, 2, 3, 1]];
    // The pieces
    const SPACE = {
      nebula: { modes: ['lydian', 'ionian', 'lydian'], bpm: [54, 62], chordBars: [2, 4], comp: 'bloom', pad: 'glass', voicing: 'air', bass: 'drone', lead: 'chime', answer: 'theremin', answerOct: -12, mel: [69, 86], extras: ['stars', 'air'] },
      orbit: { modes: ['ionian', 'mixolydian', 'lydian'], bpm: [58, 66], chordBars: [2], comp: 'arp', pad: 'glass', padLevel: 0.6, voicing: 'sus', bass: 'pulse', lead: 'bowl', answer: 'chime', answerOct: 12, mel: [62, 77] },
      deep: { modes: ['aeolian', 'dorian'], bpm: [48, 56], chordBars: [4], comp: 'pads', pad: 'choir', voicing: 'open', bass: 'drone', low: 0.85, lead: 'bowl', answer: 'bowl', answerOct: -12, mel: [64, 79], sparse: true, extras: ['dimstars', 'air'] },
      aurora: { modes: ['lydian', 'dorian'], bpm: [52, 60], chordBars: [2, 4], comp: 'pads', pad: 'shimmer', voicing: 'wide', bass: 'drone', lead: 'theremin', answer: 'chime', answerOct: 12, mel: [60, 76], extras: ['air'] },
      wind: { modes: ['dorian', 'mixolydian'], bpm: [56, 64], chordBars: [2], comp: 'pads', pad: 'glass', padLevel: 0.9, voicing: 'sus', bass: 'swell', low: 0.85, lead: 'ice', answer: 'theremin', answerOct: -12, mel: [64, 81], extras: ['wind'] },
      lounge: { modes: ['ionian', 'dorian', 'lydian'], bpm: [64, 72], swing: [0.52, 0.57], chordBars: [1, 2], comp: 'rhodes', pad: 'glass', padLevel: 0.5, voicing: 'eleven', bass: 'lounge', lead: 'vibes', answer: 'chime', answerOct: 12, mel: [62, 79], drums: 0.7, extras: ['stars'] }
    };

    // ---- The instruments (shared by every piece) ------------------------------------------
    // One short burst of noise, made once, for the drums (each hit starts somewhere else in it)
    let burst = null;
    function noiseBurst() {
      if (burst) return burst;
      const rate = ctx.sampleRate, len = Math.floor(rate * 2);
      burst = ctx.createBuffer(1, len, rate);
      const d = burst.getChannelData(0), r = S('burst');
      for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
      return burst;
    }
    function noiseHit(r) {
      const s = ctx.createBufferSource();
      s.buffer = noiseBurst();
      return { src: s, offset: rr(r, 0, 1.5) };
    }

    // A soft electric piano (Rhodes-like FM: a sine tine that mellows as it rings), for the lounge
    function rhodes(bus, midi, t, len, level, pan) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan);
      place.connect(bus);
      const amp = gain(0);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.01);
      amp.gain.setTargetAtTime(level * 0.55, t + 0.02, 0.6);
      amp.gain.setTargetAtTime(0, t + Math.max(0.08, len), 0.18);
      amp.connect(place);
      const carrier = osc('sine', f), mod = osc('sine', f), depth = gain(0);
      depth.gain.setValueAtTime(f * 0.9, t);
      depth.gain.setTargetAtTime(f * 0.06, t, 0.3);
      mod.connect(depth).connect(carrier.frequency);
      const trem = osc('sine', 4.5), tremAmt = gain(level * 0.18);
      trem.connect(tremAmt).connect(amp.gain);
      carrier.connect(amp);
      const end = t + Math.max(0.08, len) + 1.5;
      for (const o of [carrier, mod, trem]) { o.start(t); o.stop(end); }
      disposeWhenDone(carrier, [carrier, mod, depth, trem, tremAmt, amp, place]);
    }
    // A glass pad: a pure sine and a soft triangle a few cents apart, an octave of glass above, and
    // a slow bloom of the filter as it swells. shimmer: further apart, so it slowly beats like an aurora
    function glassPad(bus, midi, t, len, level, pan, r, shimmer) {
      stats.chord++;
      const f = mtof(midi);
      const out = gain(0), place = panner(pan);
      out.connect(place).connect(bus);
      const lp = filter('lowpass', f * 1.5, 0.5);
      const a = osc('sine', f), b = osc('triangle', f), c = osc('sine', f * 2), cAmt = gain(shimmer ? 0.16 : 0.1);
      const spread = shimmer ? rr(r, 7, 11) : rr(r, 3, 5);
      a.detune.value = -spread; b.detune.value = spread; c.detune.value = shimmer ? rr(r, 4, 9) : 0;
      a.connect(out); b.connect(lp).connect(out); c.connect(cAmt).connect(out);
      const attack = Math.min(len * 0.7, rr(r, 1.8, 3.2));
      lp.frequency.setValueAtTime(f * 1.5, t);
      lp.frequency.linearRampToValueAtTime(Math.min(3200, f * rr(r, 3, 4.5)) * bright(), t + attack + len * 0.4);
      lp.frequency.linearRampToValueAtTime(f * 1.8, t + len + 2.5);
      const end = envelope(out, t, level, attack, len, 3);
      for (const o of [a, b, c]) { o.start(t); o.stop(end); }
      disposeWhenDone(a, [a, b, c, cAmt, lp, out, place]);
    }
    // A far choir: a soft saw sung through two vowel bands ("oo", "oh" or "ah"), a pure sine under it
    function choir(bus, midi, t, len, level, pan, r, vowel) {
      stats.chord++;
      const f = mtof(midi);
      const out = gain(0), place = panner(pan);
      out.connect(place).connect(bus);
      const a = osc('sawtooth', f), f1 = filter('bandpass', vowel[0], 2.5), f2 = filter('bandpass', vowel[1], 3.5), f2Amt = gain(0.35), lp = filter('lowpass', 1500 * bright(), 0.3);
      a.detune.value = rr(r, -6, 6);
      a.connect(f1).connect(lp); a.connect(f2).connect(f2Amt).connect(lp);
      const s = osc('sine', f), sAmt = gain(0.4);
      s.connect(sAmt).connect(out);
      lp.connect(out);
      const end = envelope(out, t, level, Math.min(len * 0.7, rr(r, 2.5, 4)), len, 3.5);
      for (const o of [a, s]) { o.start(t); o.stop(end); }
      disposeWhenDone(a, [a, s, f1, f2, f2Amt, lp, sAmt, out, place]);
    }
    // A tapped glass: a sine with a soft octave that fades first
    function glassPluck(bus, midi, t, level, pan, ring) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan), amp = gain(0), upAmt = gain(0);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.012);
      amp.gain.setTargetAtTime(0, t + 0.015, ring);
      upAmt.gain.setValueAtTime(0.25, t);
      upAmt.gain.setTargetAtTime(0, t, ring * 0.3);
      const a = osc('sine', f), b = osc('sine', f * 2);
      a.connect(amp); b.connect(upAmt).connect(amp);
      amp.connect(place).connect(bus);
      const end = t + ring * 6 + 0.1;
      a.start(t); b.start(t); a.stop(end); b.stop(end);
      disposeWhenDone(a, [a, b, upAmt, amp, place]);
    }
    // The deep bass: a round sine, its octave (so small speakers hear it) and a little filtered
    // warmth; it swells in (slowly, for a drone) and lets go softly
    function deepBass(bus, midi, t, len, level, attack) {
      stats.bass++;
      const f = mtof(midi);
      const hold = Math.max(attack + 0.05, len), rel = Math.max(0.12, Math.min(0.9, attack));
      const amp = gain(0), lp = filter('lowpass', 320 * bright(), 0.5);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + attack);
      amp.gain.setTargetAtTime(level * 0.75, t + attack, Math.max(0.3, len * 0.3));
      amp.gain.setTargetAtTime(0, t + hold, rel);
      const sub = osc('sine', f), up = osc('sine', f * 2), upAmt = gain(0.22), body = osc('triangle', f), bodyAmt = gain(0.35);
      sub.connect(amp); up.connect(upAmt).connect(amp); body.connect(bodyAmt).connect(lp).connect(amp);
      amp.connect(bus);
      const end = t + hold + rel * 5 + 0.2;
      for (const o of [sub, up, body]) { o.start(t); o.stop(end); }
      disposeWhenDone(sub, [sub, up, upAmt, body, bodyAmt, lp, amp]);
    }
    // The lounge's bass: round and a little firmer, so the slow beat has a line under it
    function bassNote(bus, midi, t, len, level) {
      stats.bass++;
      const f = mtof(midi);
      const amp = gain(0), lp = filter('lowpass', 600 * bright(), 0.8);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.025);
      amp.gain.setTargetAtTime(level * 0.7, t + 0.03, 0.35);
      amp.gain.setTargetAtTime(0, t + Math.max(0.1, len), 0.08);
      const sub = osc('sine', f), body = osc('sawtooth', f), bodyAmt = gain(0.3), up = osc('sine', f * 2), upAmt = gain(0.14);
      sub.connect(amp);
      body.connect(bodyAmt).connect(lp);
      up.connect(upAmt).connect(lp);
      lp.connect(amp);
      amp.connect(bus);
      const end = t + Math.max(0.1, len) + 0.6;
      for (const o of [sub, body, up]) { o.start(t); o.stop(end); }
      disposeWhenDone(sub, [sub, body, bodyAmt, up, upAmt, lp, amp]);
    }
    // The lead voices
    let lastLead = { f: 0, t: -99 };     // (so the theremin can glide in from the note before)
    function lead(kind, bus, midi, t, len, level, pan, r) {
      stats.lead++;
      const f = mtof(midi);
      const place = panner(pan);
      place.connect(bus);
      const amp = gain(0);
      amp.connect(place);
      const nodes = [amp, place];
      const srcs = [];
      let end;
      if (kind === 'chime') {
        // A crystal chime: a pure tone with two glassy, inharmonic partials that fade first
        const a = osc('sine', f), b = osc('sine', f * 2.76), bAmt = gain(0), c = osc('sine', f * 5.4), cAmt = gain(0);
        bAmt.gain.setValueAtTime(0.2, t); bAmt.gain.setTargetAtTime(0, t, 0.35);
        cAmt.gain.setValueAtTime(f * 5.4 < 5200 ? 0.04 : 0, t); cAmt.gain.setTargetAtTime(0, t, 0.08);
        a.connect(amp); b.connect(bAmt).connect(amp); c.connect(cAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.006);
        amp.gain.setTargetAtTime(0, t + 0.01, 1.1 + Math.min(0.9, len * 0.15));
        end = t + 7;
        srcs.push(a, b, c); nodes.push(bAmt, cAmt);
      } else if (kind === 'bowl') {
        // A singing bowl: a soft strike, two tones a breath apart that slowly beat, a glassy partial
        const a = osc('sine', f), b = osc('sine', f * rr(r, 1.0015, 1.0035)), bAmt = gain(0.6), c = osc('sine', f * 2.71), cAmt = gain(0);
        cAmt.gain.setValueAtTime(0.12, t); cAmt.gain.setTargetAtTime(0, t, 0.6);
        a.connect(amp); b.connect(bAmt).connect(amp); c.connect(cAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.03);
        amp.gain.setTargetAtTime(level * 0.55, t + 0.04, 0.6);
        amp.gain.setTargetAtTime(0, t + Math.max(0.6, len), 1.3);
        end = t + Math.max(0.6, len) + 7;
        srcs.push(a, b, c); nodes.push(bAmt, cAmt);
      } else if (kind === 'theremin') {
        // A soft sine, like a far theremin: it glides in from the note before, swells, and sings with
        // a slow vibrato that comes in late
        const a = osc('sine', f), b = osc('triangle', f), bAmt = gain(0.12), lp = filter('lowpass', 1400 * bright(), 0.4);
        const from = t - lastLead.t < 5 && lastLead.f ? lastLead.f : f;
        for (const o of [a, b]) { o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.22); }
        a.connect(amp); b.connect(bAmt).connect(lp).connect(amp);
        const vib = osc('sine', rr(r, 4.4, 5.4)), vibAmt = gain(0);
        vibAmt.gain.setValueAtTime(0, t + 0.3);
        vibAmt.gain.linearRampToValueAtTime(f * 0.006, t + 0.3 + Math.min(1.2, len));
        vib.connect(vibAmt); vibAmt.connect(a.frequency); vibAmt.connect(b.frequency);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.3);
        amp.gain.setTargetAtTime(level * 0.8, t + 0.32, 0.8);
        amp.gain.setTargetAtTime(0, t + Math.max(0.35, len), 0.25);
        end = t + Math.max(0.35, len) + 1.6;
        srcs.push(a, b, vib); nodes.push(bAmt, lp, vibAmt);
      } else if (kind === 'ice') {
        // Ice kalimba: a tine's pure tone, a quick glassy overtone and an octave that fades first
        const a = osc('sine', f), b = osc('sine', f * 3.9), bAmt = gain(0), c = osc('sine', f * 2), cAmt = gain(0);
        bAmt.gain.setValueAtTime(0.1, t); bAmt.gain.setTargetAtTime(0, t, 0.05);
        cAmt.gain.setValueAtTime(0.14, t); cAmt.gain.setTargetAtTime(0, t, 0.3);
        a.connect(amp); b.connect(bAmt).connect(amp); c.connect(cAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.004);
        amp.gain.setTargetAtTime(0, t + 0.008, 0.55);
        end = t + 3.5;
        srcs.push(a, b, c); nodes.push(bAmt, cAmt);
      } else {
        // vibes: a vibraphone, a pure bar, a quieter fourth partial that fades fast, a slow shimmer
        const a = osc('sine', f), b = osc('sine', f * 4), bAmt = gain(0);
        bAmt.gain.setValueAtTime(level * 0.12, t);
        bAmt.gain.setTargetAtTime(0, t, 0.08);
        a.connect(amp); b.connect(bAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.006);
        amp.gain.setTargetAtTime(0, t + 0.01, Math.min(1.4, 0.45 + len * 0.4));
        const trem = osc('sine', 5.2), tremAmt = gain(level * 0.22);
        trem.connect(tremAmt).connect(amp.gain);
        end = t + 4;
        srcs.push(a, b, trem); nodes.push(bAmt, tremAmt);
      }
      lastLead = { f, t };
      for (const o of srcs) { o.start(t); o.stop(end); }
      disposeWhenDone(srcs[0], [...srcs, ...nodes]);
    }
    // The lounge's drums: all soft, warm and low
    function kick(bus, t, level) {
      stats.drum++;
      const o = osc('sine', 120), amp = gain(0), lp = filter('lowpass', 200, 0.5);
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.005);
      amp.gain.setTargetAtTime(0, t + 0.02, 0.15);
      o.connect(lp).connect(amp).connect(bus);
      o.start(t); o.stop(t + 0.9);
      disposeWhenDone(o, [o, lp, amp]);
    }
    function noiseDrum(bus, t, level, pan, r, o) {
      stats.drum++;
      const { src, offset } = noiseHit(r);
      const f = filter(o.type, o.freq, o.q), lp = filter('lowpass', o.top || 5200, 0.3), amp = gain(0), place = panner(pan);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + o.attack);
      amp.gain.setTargetAtTime(0, t + o.attack + 0.002, o.decay);
      src.connect(f).connect(lp).connect(amp).connect(place).connect(bus);
      src.start(t, offset, o.decay * 8 + 0.05);
      disposeWhenDone(src, [src, f, lp, amp, place]);
    }
    const rim = (bus, t, level, pan, r) => noiseDrum(bus, t, level, pan, r, { type: 'bandpass', freq: 1200, q: 1.6, attack: 0.003, decay: 0.035, top: 3000 });
    const shaker = (bus, t, level, pan, r) => noiseDrum(bus, t, level, pan, r, { type: 'highpass', freq: 2400, q: 0.5, attack: 0.012, decay: 0.04, top: 5500 });

    // ---- Textures for some pieces ---------------------------------------------------------
    function stars(p, key, bus, r, o) {
      // High notes of the key, now and then, like little stars twinkling (dim: lower, rarer, fainter)
      o = o || { lo: 72, hi: 90, gap: [5, 12], level: 0.014 };
      const tonic = tonicNear(key, o.lo + 4);
      const notes = [-3, -2, 0, 1, 2, 4, 5, 7, 8, 9].map((n) => tonic + semi(key, n)).filter((m) => m >= o.lo && m <= o.hi);
      let next = p.t0 + rr(r, 3, 6);
      return (now, horizon) => {
        if (next < now - 0.5) next = now + rr(r, 1, 3);
        while (next < horizon && p.alive(next)) {
          const f = mtof(pk(r, notes)), place = panner(rr(r, -0.7, 0.7)), body = gain(0);
          body.gain.setValueAtTime(0, next);
          body.gain.linearRampToValueAtTime(o.level, next + 0.01);
          body.gain.setTargetAtTime(0, next + 0.012, rr(r, 0.6, 1.1));
          const a = osc('sine', f);
          a.connect(body).connect(place).connect(bus);
          a.start(next); a.stop(next + 6);
          disposeWhenDone(a, [a, body, place]);
          next += rr(r, o.gap[0], o.gap[1]);
        }
      };
    }
    function bed(p, kind, bus, r) {
      // air: a far ocean of air; wind: solar wind, slow swells of soft noise that drift in pitch
      const src = noiseSource(kind === 'wind' ? 'pink' : 'white', r);
      const level = gain(kind === 'wind' ? 0.012 : 0.01);
      const swell = osc('sine', kind === 'wind' ? rr(r, 0.05, 0.08) : rr(r, 0.03, 0.06)), swellAmt = gain(kind === 'wind' ? 0.009 : 0.004);
      swell.connect(swellAmt).connect(level.gain);
      if (kind === 'wind') {
        const bp = filter('bandpass', rr(r, 500, 800), 0.9), lp = filter('lowpass', 2000 * bright(), 0.3);
        const drift = osc('sine', rr(r, 0.017, 0.03)), driftAmt = gain(rr(r, 250, 380));
        drift.connect(driftAmt).connect(bp.frequency);
        src.connect(bp).connect(lp).connect(level).connect(bus);
        p.hold(drift);
      } else {
        src.connect(filter('highpass', 120, 0.3)).connect(filter('lowpass', 550, 0.3)).connect(level).connect(bus);
      }
      p.hold(src); p.hold(swell);
    }

    // ---- A piece plays ------------------------------------------------------------------------
    function space(p) {
      const cfg = SPACE[p.id];
      const r = p.r('groove'), rh = p.r('harmony'), rm = p.r('melody'), rb = p.r('bass'), rd = p.r('drums'), rv = p.r('voices'), rf = p.r('form');
      const key = makeKey(rh, cfg.modes);
      const minorish = quality(key, 0) === 'min';
      const fix = (d) => (quality(key, d) === 'dim' ? (d + 2) % 7 : d);
      const bpm = rr(r, cfg.bpm[0], cfg.bpm[1]);
      const beat = 60 / bpm;
      const swing = cfg.swing ? rr(r, cfg.swing[0], cfg.swing[1]) : 0.5;
      // A beat position (0, 0.5, 2.75...) in a bar starting at t0 (swung, in the lounge)
      const at = (t0, pos) => {
        const whole = Math.floor(pos + 1e-9), f = pos - whole;
        return t0 + (whole + (Math.abs(f - 0.5) < 1e-6 ? swing : f)) * beat;
      };
      const loose = () => rr(rv, -0.006, 0.006);
      // The echo follows the beat (a dotted eighth)
      if (p.line) p.line.input.delayTime.setValueAtTime(Math.min(1.9, beat * 0.75), p.t0);

      const chordBus = p.layer(0.5, 0.6, 0.2);
      const padBus = p.layer(0.35, 0.95, 0.05);
      const bassBus = p.layer(1, 0.1, 0);
      const leadBus = p.layer(0.45, 0.75, 0.4);
      const drumBus = p.layer(0.9, 0.12, 0);
      const fxBus = p.layer(0.5, 0.9, 0.4);
      const chordTone = filter('lowpass', rr(r, 2000, 2600) * bright(), 0.4);
      chordTone.connect(chordBus);
      const vowel = pk(rv, [[400, 800], [500, 950], [650, 1080]]);

      // Progressions: A and B, different
      const family = minorish ? PROGS.deep : PROGS.float;
      const progA = pk(rh, family).map(fix);
      let progB = pk(rh, family).map(fix);
      for (let i = 0; i < 6 && progB.join() === progA.join(); i++) progB = pk(rh, family).map(fix);
      const chordBars = pk(r, cfg.chordBars);

      // The form
      let section = null, sectionBar = 0;
      const kinds = [];
      const motifs = {};
      function makeMotif() {
        const rhythms = cfg.sparse ? RHYTHMS.filter((x) => x.length <= 4) : RHYTHMS;
        const rhythm = pk(rm, rhythms), shape = pk(rm, SHAPES);
        const steps = rhythm.slice(1).map((_, i) => {
          const s = shape[i % shape.length];
          return rm() < 0.25 ? (s > 0 ? s - 1 : s + 1) || 1 : s;
        });
        return { rhythm, steps };
      }
      function newSection() {
        const prev = section ? section.kind : null;
        let kind;
        if (!prev) kind = 'intro';
        else if (prev === 'intro' || prev === 'break') kind = 'A';
        else {
          const breakOk = !kinds.slice(-2).includes('break');
          kind = weighted(rf, ['A', 'B', 'break'], [prev === 'A' ? 0.7 : 1.4, prev === 'B' ? 0.25 : 1.3, breakOk ? 0.6 : 0]);
        }
        kinds.push(kind);
        const part = kind === 'B' ? 'B' : 'A';
        // The motif comes back each time (so it's remembered), freshened now and then
        if (!motifs[part] || (kind !== 'break' && rm() < 0.3)) motifs[part] = makeMotif();
        section = {
          kind,
          bars: kind === 'intro' ? 4 : kind === 'break' ? 8 : 16,
          prog: kind === 'B' ? progB : progA,
          drums: (kind === 'A' || kind === 'B') && cfg.drums && rd() < cfg.drums,
          slots: pk(rm, SLOTS[kind]),
          motif: motifs[part],
          arp: { rhythm: pk(rv, ARP_RHYTHMS), order: pk(rv, ARP_ORDERS) }
        };
        sectionBar = 0;
      }
      const chordAt = (bar) => section.prog[Math.floor(Math.min(bar, section.bars - 1) / chordBars) % section.prog.length];

      // Melody: scale steps from the key's tonic, kept in the piece's own range
      const melBase = tonicNear(key, cfg.mel[0] + 4);
      const melMidi = (ix) => melBase + semi(key, ix);
      const isTone = (ix, d, withSeventh) => { const k = (((ix - d) % 7) + 7) % 7; return k === 0 || k === 2 || k === 4 || (withSeventh && k === 6); };
      function nearestTone(ix, d, withSeventh) {
        for (const o of [0, -1, 1, -2, 2, -3, 3]) if (isTone(ix + o, d, withSeventh)) return ix + o;
        return ix;
      }
      function inRange(ix) {
        while (melMidi(ix) > cfg.mel[1]) ix -= 7;
        while (melMidi(ix) < cfg.mel[0]) ix += 7;
        return ix;
      }
      let melIx = 2 + Math.floor(rm() * 4);
      const LEVEL = { chime: 0.026, bowl: 0.028, theremin: 0.022, ice: 0.026, vibes: 0.026 };
      function phrase(variant, t0, bar0) {
        const m = section.motif;
        let steps = m.steps.slice();
        if (variant === 'a') steps = steps.map((s) => -s);
        if (variant === 'c2' && steps.length) steps[steps.length - 1] = steps[steps.length - 1] > 0 ? -2 : 3;
        const voiceKind = variant === 'a' && cfg.answer ? cfg.answer : cfg.lead;
        const oct = variant === 'a' ? cfg.answerOct || 0 : 0;
        const chordFor = (pos) => chordAt(bar0 + Math.floor(pos / 4));
        let ix = nearestTone(melIx, chordFor(m.rhythm[0][0]), false);
        const pan = rr(rv, -0.3, 0.3);
        m.rhythm.forEach(([pos, dur], i) => {
          if (i) ix += steps[i - 1];
          const strong = Math.abs(pos - Math.round(pos)) < 1e-6 && Math.round(pos) % 2 === 0;
          const last = i === m.rhythm.length - 1;
          if (strong) ix = nearestTone(ix, chordFor(pos), true);
          if (last) ix = variant === 'a' ? nearestTone(ix, 0, false) : nearestTone(ix, chordFor(pos), false);
          ix = inRange(ix);
          let midi = melMidi(ix) + oct;
          while (midi > 88) midi -= 12;
          while (midi < 50) midi += 12;
          const t = at(t0, pos) + loose();
          if (p.alive(t)) lead(voiceKind, leadBus, midi, t, dur * beat * 0.92, LEVEL[voiceKind] * rr(rv, 0.85, 1.05), pan, rv);
        });
        melIx = ix;
      }

      // Chords for one bar
      let prevPad = null, prevKeys = null, prevArp = null, prevDeg = null;
      let keysVoicing = null, arpNotes = null, arpStep = 0;
      function chordsBar(t0, d, changed, barsLeft) {
        const quiet = section.kind === 'break' || section.kind === 'intro';
        if (changed) {
          const notes = voice(key, d, cfg.voicing, 58, prevPad);
          prevPad = notes;
          const len = beat * 4 * barsLeft - 0.3;
          const level = (cfg.pad === 'choir' ? 0.02 : 0.0095) * (cfg.padLevel || 1) * (quiet && cfg.padLevel ? 1.3 : 1);
          notes.forEach((m, i) => {
            const pan = (i / Math.max(1, notes.length - 1) - 0.5) * 1.1, t = t0 + rr(rv, 0, 0.4);
            if (cfg.pad === 'choir') choir(padBus, m, t, len, level, pan, rv, vowel);
            else glassPad(padBus, m, t, len, level, pan, rv, cfg.pad === 'shimmer');
          });
        }
        if (cfg.comp === 'bloom') {
          // Nebula: now and then the chord rolls up slowly in glass, or one high glass note rings
          if (changed && rv() < 0.6) {
            const notes = voice(key, d, 'air', 72, null), gap = rr(rv, 0.25, 0.45) * beat;
            notes.forEach((m, i) => { const t = at(t0, 0.5) + i * gap; if (p.alive(t)) glassPluck(chordTone, m, t, 0.0065, (i / Math.max(1, notes.length - 1) - 0.5) * 0.9, 1.4); });
          } else if (!changed && rv() < 0.3) {
            const notes = voice(key, d, 'air', 74, null), t = at(t0, pk(rv, [1, 1.5, 2.5]));
            if (p.alive(t)) glassPluck(chordTone, pk(rv, notes), t, 0.006, rr(rv, -0.5, 0.5), 1.6);
          }
        } else if (cfg.comp === 'arp') {
          // Orbit: a soft glass arpeggio circling the chord (resting in the intro and breakdowns)
          if (changed || !arpNotes) { arpNotes = voice(key, d, 'air', 67, prevArp); prevArp = arpNotes; }
          if (quiet) return;
          const { rhythm, order } = section.arp;
          for (const pos of rhythm) {
            const t = at(t0, pos) + loose();
            const m = arpNotes[order[arpStep++ % order.length] % arpNotes.length];
            if (p.alive(t)) glassPluck(chordTone, m, t, (pos === 0 ? 0.0068 : 0.0055) * rr(rv, 0.85, 1.05), Math.sin(arpStep * 1.3) * 0.5, 0.5);
          }
        } else if (cfg.comp === 'rhodes') {
          // Starlight lounge: a glass Rhodes, held in the intro and breakdowns, gently played otherwise
          if (changed || !keysVoicing) { keysVoicing = voice(key, d, cfg.voicing, 61, prevKeys); prevKeys = keysVoicing; }
          const pattern = quiet ? [[0, 'bar']] : pk(rv, COMP);
          for (const [pos, len] of pattern) {
            if (len === 'bar' && !changed) continue;
            const hold = len === 'bar' ? beat * 4 * barsLeft - 0.1 : len * beat * 0.95;
            const t = at(t0, pos) + loose();
            if (!p.alive(t)) continue;
            keysVoicing.forEach((m, i) => {
              const roll = pos === 0 ? i * rr(rv, 0.01, 0.03) : 0;
              rhodes(chordTone, m, t + roll, hold, len === 'bar' ? 0.01 : 0.011, (i / Math.max(1, keysVoicing.length - 1) - 0.5) * 0.8);
            });
          }
        }
      }
      // Bass for one bar
      function bassBar(t0, d, next, changed, barsLeft) {
        if (section.kind === 'intro' && sectionBar < 2) return;
        const interval = (k) => semi(key, d + k) - semi(key, d);
        const low = (m, hi) => { while (m > hi) m -= 12; while (m < 31) m += 12; return m; };
        const root = bassOf(key, d, 31);
        if (cfg.bass === 'drone' || section.kind === 'break') {
          // A deep drone on the root until the chord changes; now and then its fifth glows above it
          // (in the intro it comes in on the third bar, for the rest of that chord)
          const left = Math.min(chordBars - (sectionBar % chordBars), section.bars - sectionBar);
          if (changed || (section.kind === 'intro' && sectionBar === 2)) deepBass(bassBus, low(root, 45), t0 + loose(), beat * 4 * (changed ? barsLeft : left) - 0.2, 0.06 * (cfg.low || 1), rr(rb, 0.8, 1.6));
          else if (rb() < 0.35) deepBass(bassBus, low(root, 45) + interval(4), at(t0, 2), beat * 1.8, 0.028 * (cfg.low || 1), 0.6);
          return;
        }
        const pattern = pk(rb, BASS[cfg.bass]);
        pattern.forEach(([pos, what, len]) => {
          let m = root;
          if (what === '5') m = root + interval(4);
          else if (what === '3') m = root + interval(2);
          else if (what === '8') m = root + 12;
          else if (what === 'A') {
            let nr = bassOf(key, next, 31);
            if (Math.abs(nr - root) > 6) nr += nr > root ? -12 : 12;
            const below = semi(key, next) - semi(key, next - 1), above = semi(key, next + 1) - semi(key, next);
            m = rb() < 0.55 ? nr - below : nr + above;
            if (next === d) m = root + interval(4);
          }
          m = low(m, cfg.bass === 'lounge' ? 52 : 47);
          // Now and then a note is left out, so the line breathes
          if (pos > 0 && rb() < 0.15) return;
          const t = at(t0, pos) + loose();
          if (!p.alive(t)) return;
          if (cfg.bass === 'lounge') bassNote(bassBus, m, t, len * beat * 0.9, 0.068 * rr(rv, 0.9, 1.05));
          else deepBass(bassBus, m, t, len * beat * 0.9, (cfg.bass === 'swell' ? 0.055 : 0.05) * (cfg.low || 1) * rr(rv, 0.9, 1.05), cfg.bass === 'swell' ? 0.5 : 0.07);
        });
      }
      // The lounge's slow beat, in sixteenths of a bar (0–15)
      const KIT = { kick: [0, 10], rim: [12], shaker: [6, 14] };
      function drumsBar(t0) {
        // (none while the piece fades out: the next one comes in gently, without them)
        if (!section.drums || t0 > p.fadeAt - 1) return;
        const step = (s) => at(t0, s / 4) + loose();
        for (const s of KIT.kick) if (s === 0 || rd() > 0.25) kick(drumBus, step(s), s === 0 ? 0.06 : 0.042);
        for (const s of KIT.rim) if (rd() > 0.15) rim(drumBus, step(s), 0.009 * rr(rd, 0.8, 1.1), 0.15, rd);
        for (const s of KIT.shaker) if (rd() > 0.2) shaker(drumBus, step(s), 0.0034 * rr(rd, 0.7, 1.1), 0.35, rd);
      }

      const extras = (cfg.extras || []).map((x) => {
        if (x === 'stars') return stars(p, key, fxBus, p.r('stars'));
        if (x === 'dimstars') return stars(p, key, fxBus, p.r('stars'), { lo: 67, hi: 84, gap: [9, 20], level: 0.011 });
        bed(p, x, fxBus, p.r(x));
        return null;
      }).filter(Boolean);

      let nextBar = p.t0 + 0.15;
      newSection();
      p.schedule = (now, horizon) => {
        if (nextBar < now - 0.5) nextBar = now + 0.15;
        for (const x of extras) x(now, horizon);
        while (nextBar < horizon && p.alive(nextBar)) {
          if (sectionBar >= section.bars) newSection();
          const t0 = nextBar;
          const d = chordAt(sectionBar);
          const changed = sectionBar % chordBars === 0 || d !== prevDeg;
          const barsLeft = changed ? Math.min(chordBars, section.bars - sectionBar) : 1;
          const nextD = sectionBar + 1 < section.bars ? chordAt(sectionBar + 1) : section.prog[0];
          chordsBar(t0, d, changed, barsLeft);
          bassBar(t0, d, nextD, changed, barsLeft);
          drumsBar(t0);
          if (sectionBar % 4 === 0) {
            const slot = section.slots[sectionBar / 4] || '-';
            if (slot !== '-') phrase(slot, t0, sectionBar);
          }
          prevDeg = d;
          sectionBar++;
          nextBar += beat * 4;
        }
      };
    }

    const BUILD = Object.fromEntries(Object.keys(SPACE).map((id) => [id, space]));

    // ---- Lookahead scheduling ----------------------------------------------------------
    function tick(now, ahead) {
      const horizon = now + ahead;
      if (!pieces.length && switchAt === Infinity) begin(now + 0.1, 0.05);
      while (switchAt < horizon) begin(switchAt, fadeNext);
      for (const p of pieces) if (p.t0 < horizon) p.schedule(now, horizon);
      pieces = pieces.filter((p) => {
        if (p.end < now - 10) { for (const g of p.ins) { try { g.disconnect(); } catch (e) { /* gone */ } } return false; }
        return true;
      });
    }
    function current(now) {
      let p = null;
      for (const q of pieces) if (q.t0 <= now + 0.5 && (!p || q.t0 > p.t0)) p = q;
      return p ? { id: p.id, name: p.name } : null;
    }
    return {
      seed,
      fader,
      roomSize,
      tick,
      current,
      history,
      stats,
      fadeIn(seconds) { glide(fader.gain, 1, seconds); },
      fadeOut(seconds) { glide(fader.gain, 0, seconds); },
      setTone(t) {
        tone = Math.max(-1, Math.min(1, Number(t) || 0));
        glide(warm.frequency, warmBase * (1 + 0.07 * tone), 6);
      },
      dispose() {
        for (const s of held) { try { s.stop(); } catch (e) { /* not started */ } }
        held.clear();
        try { fader.disconnect(); } catch (e) { /* gone */ }
      }
    };
  }

  // =====================================================================================
  // The live player
  // =====================================================================================
  const MAX_GAIN = 0.5;      // master level at volume 1 (quiet on purpose: it sits behind everything)
  const FADE_IN = 4;         // seconds
  const FADE_OUT = 2;        // seconds
  const SEED_FADE = 8;       // seconds, from one variation to another

  let ctx = null;            // the AudioContext, created on the first start()
  let master = null;         // the volume knob
  let engine = null;         // the variation playing now
  let playing = false;
  let paused = false;        // hidden: faded out and suspended, still "on"
  let volume = 0.4;
  let timer = null;          // lookahead scheduler interval
  let stopTimer = null;      // pending "suspend after fade-out"
  let pauseTimer = null;

  // This session's seed: the kept one, or a fresh one
  function keptSeed() { try { return cleanSeed(localStorage.getItem(SEED_KEY)); } catch (e) { return null; } }
  // How long the same music plays (the gear's "Same music for"): each visit (a new one every time,
  // the start), a day, a week, or always (the kept seed). A day or a week keeps the seed with an end
  // time ("nova-music-keep": { mode, seed, until }); after it, a fresh one starts the next stretch.
  const KEEP_KEY = 'nova-music-keep';
  const KEEP_MS = { day: 24 * 3600e3, week: 7 * 24 * 3600e3 };
  function keepRecord() { try { return JSON.parse(localStorage.getItem(KEEP_KEY) || 'null'); } catch (e) { return null; } }
  function keepMode() { return keptSeed() ? 'always' : (keepRecord() && KEEP_MS[keepRecord().mode] ? keepRecord().mode : 'visit'); }
  function startingSeed() {
    const kept = keptSeed();
    if (kept) return kept;
    const r = keepRecord();
    if (r && KEEP_MS[r.mode]) {
      if (cleanSeed(r.seed) && Date.now() < r.until) return cleanSeed(r.seed);
      const fresh = randomSeed();
      remember(KEEP_KEY, JSON.stringify({ mode: r.mode, seed: fresh, until: Date.now() + KEEP_MS[r.mode] }));
      return fresh;
    }
    return randomSeed();
  }
  let seed = startingSeed();

  // The theme's colour, as a tilt from warm (−1) to cool (+1), for a subtle tint
  function themeTone() {
    try {
      const s = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      let rgb = null;
      const hex = s.match(/^#([0-9a-f]{6})$/i);
      if (hex) rgb = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16) / 255);
      const fn = s.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
      if (fn) rgb = [fn[1], fn[2], fn[3]].map((v) => Number(v) / 255);
      if (!rgb) return 0;
      const [r, g, b] = rgb, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
      if (c < 0.05) return 0;
      let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
      h = (h * 60 + 360) % 360;
      const sat = c / (1 - Math.abs(mx + mn - 1) || 1);
      return Math.max(-1, Math.min(1, Math.cos(((h - 215) * Math.PI) / 180) * Math.min(1, sat * 1.4)));
    } catch (e) { return 0; }
  }
  function retint() { setTimeout(() => { if (engine) engine.setTone(themeTone()); }, 80); }
  window.addEventListener('novathemechange', retint);
  window.addEventListener('novalookchange', retint);
  window.addEventListener('storage', (e) => { if (e.key === 'nova-theme' || e.key === 'nova-look') retint(); });

  function tick() {
    if (!ctx || ctx.state !== 'running' || !engine) return;
    // Hidden (another window or app): plan 30 s ahead, since the browser only wakes us now and
    // then, so the music carries on in the background as it always has
    engine.tick(ctx.currentTime, document.hidden ? 30 : 1.5);
  }

  // ---- Context setup (lazy, inside a user gesture for iOS) --------------------
  function ensureContext() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    // Let iOS treat this as media playback (plays with the ringer switch off).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
    try { ctx = new AC({ latencyHint: 'playback' }); } catch (e) { ctx = new AC(); }
    master = ctx.createGain();
    master.gain.value = 0;
    const safety = ctx.createWaveShaper();
    safety.curve = safetyCurve();
    master.connect(safety).connect(ctx.destination);
    engine = Engine(ctx, master, seed, { instant: true, tone: themeTone() });
    remember(LAST_KEY, seed);
    return true;
  }

  // Older iOS only unlocks audio after something actually plays in a tap.
  function unlock() {
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    s.connect(ctx.destination);
    s.onended = () => s.disconnect();
    s.start(0);
  }

  function glideMaster(value, seconds) {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(value, now + seconds);
  }

  // Hidden: fade out and rest (no sound, no work); shown: fade back in where it left off
  function pauseHidden() {
    if (!playing || !ctx || paused) return;
    paused = true;
    glideMaster(0, 0.8);
    clearTimeout(pauseTimer);
    pauseTimer = setTimeout(() => {
      if (!paused) return;
      clearInterval(timer);
      timer = null;
      ctx.suspend().catch(() => {});
    }, 1000);
  }
  function resumeShown() {
    if (!paused || !ctx) return;
    paused = false;
    clearTimeout(pauseTimer);
    ctx.resume().catch(() => {}).then(() => {
      if (!playing || paused) return;
      if (!timer) timer = setInterval(tick, 200);
      tick();
      glideMaster(volume * MAX_GAIN, 2.5);
    });
  }

  // If the OS interrupted us (phone call, other app), try again on the next tap.
  function wake() {
    if (paused && !document.hidden) return resumeShown();
    if (playing && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  document.addEventListener('pointerdown', wake, true);
  document.addEventListener('touchend', wake, { capture: true, passive: true });
  document.addEventListener('keydown', wake, true);
  // The music keeps playing while Nova Agent is in the background (as before); back in view, it
  // picks up straight away if the system had paused it
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  function setPlaying(value) {
    if (playing === value) return;
    playing = value;
    if (typeof api.onchange === 'function') {
      try { api.onchange(playing); } catch (e) { /* listener's problem, not ours */ }
    }
    tellEveryPage('novaambientchange', { on: playing });
  }

  // Tell this page and every panel inside it (they show the music switch too)
  function tellEveryPage(type, detail) {
    (function tell(w) {
      try { w.dispatchEvent(new w.CustomEvent(type, { detail })); } catch (e) { return; }
      for (let i = 0; i < w.frames.length; i++) tell(w.frames[i]);
    })(window);
  }
  function tellSeed() { tellEveryPage('novaambientseed', { seed, kept: keptSeed() === seed, piece: piece() }); }

  // On or off, remembered on this device
  function wanted() {
    try {
      const v = localStorage.getItem(KEY);
      if (v) return v === 'on';
      return false;
    } catch (e) { return false; }
  }
  function remember(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* private window */ }
  }

  // A tap anywhere (here or in a panel): music that was on last time starts again
  function nudge() {
    if (playing) return wake();
    if (starting || !wanted()) return;
    start(false).catch(() => {});
  }
  let starting = false;
  document.addEventListener('pointerdown', nudge, true);
  document.addEventListener('keydown', nudge, true);

  // ---- Public API ---------------------------------------------------------------
  async function start(save = true) {
    if (save) remember(KEY, 'on');
    if (!ensureContext()) return;
    starting = true;
    clearTimeout(stopTimer);
    stopTimer = null;
    unlock();
    // resume() can hang while iOS has us "interrupted", so don't wait forever.
    await Promise.race([
      ctx.resume().catch(() => {}),
      new Promise((r) => setTimeout(r, 1500))
    ]);
    paused = false;
    if (!timer) timer = setInterval(tick, 200);
    tick();
    glideMaster(volume * MAX_GAIN, FADE_IN);
    starting = false;
    setPlaying(true);
    tellSeed();
  }

  function stop() {
    remember(KEY, 'off');
    if (!ctx || !playing) return;
    setPlaying(false);
    paused = false;
    clearTimeout(pauseTimer);
    glideMaster(0, FADE_OUT);
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (playing) return;                 // started again during the fade
      clearInterval(timer);
      timer = null;
      ctx.suspend().catch(() => {});
    }, FADE_OUT * 1000 + 200);
  }

  async function toggle() {
    if (playing) stop();
    else await start();
    return playing;
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (ctx && playing && !paused) glideMaster(volume * MAX_GAIN, 0.4);
  }

  // Another variation: the old one fades away as the new one fades in
  function setSeed(code) {
    const s = cleanSeed(code);
    if (!s) return seed;
    const wasKept = keptSeed() === seed;
    seed = s;
    if (wasKept) remember(SEED_KEY, s);
    const r = keepRecord();
    if (r && KEEP_MS[r.mode]) remember(KEEP_KEY, JSON.stringify({ ...r, seed: s }));
    if (ctx) {
      remember(LAST_KEY, s);
      const old = engine;
      engine = Engine(ctx, master, s, { tone: themeTone() });
      if (ctx.state === 'running') {
        tick();
        engine.fadeIn(SEED_FADE);
        if (old) { old.fadeOut(SEED_FADE); setTimeout(() => old.dispose(), SEED_FADE * 1000 + 3000); }
      } else {
        // Not playing: swap straight away
        engine.fadeIn(0.01);
        if (old) old.dispose();
      }
    }
    tellSeed();
    return seed;
  }
  function keepSeed(on) {
    try {
      if (on) localStorage.setItem(SEED_KEY, seed);
      else localStorage.removeItem(SEED_KEY);
    } catch (e) { /* private window */ }
    tellSeed();
    return Boolean(on);
  }
  function keepFor(mode) {
    if (mode === 'always') { keepSeed(true); try { localStorage.removeItem(KEEP_KEY); } catch (e) {} }
    else {
      keepSeed(false);
      if (KEEP_MS[mode]) remember(KEEP_KEY, JSON.stringify({ mode, seed, until: Date.now() + KEEP_MS[mode] }));
      else try { localStorage.removeItem(KEEP_KEY); } catch (e) {}
    }
    tellSeed();
    return keepMode();
  }
  function piece() {
    if (!engine || !ctx) return null;
    return engine.current(ctx.currentTime);
  }

  // The saved volume (Portal's Options → Ambient music volume; 40 out of 100 to begin with)
  try {
    const saved = JSON.parse(localStorage.getItem('nova-options') || '{}').volume;
    volume = (typeof saved === 'number' ? saved : 40) / 100;
  } catch (e) { volume = 0.4; }
  window.addEventListener('storage', (e) => {
    if (e.key !== 'nova-options') return;
    try { const v = JSON.parse(e.newValue || '{}').volume; if (typeof v === 'number') setVolume(v / 100); } catch (err) { /* ignore */ }
  });

  // ---- Offline checks (scripts/audio-levels.mjs, test/audio-levels.spec.ts) ---------------
  // Render a seed's music without a speaker and measure it: peak and loudness, in dBFS.
  async function render(o) {
    o = o || {};
    const rate = o.rate || 44100, seconds = o.seconds || 60;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const octx = new OAC(2, Math.ceil(rate * seconds), rate);
    const vol = octx.createGain();
    vol.gain.value = (o.volume == null ? 0.4 : o.volume) * MAX_GAIN;
    const safety = octx.createWaveShaper();
    safety.curve = safetyCurve();
    // Measure before the safety curve, so it can't hide anything
    vol.connect(octx.destination);
    const eng = Engine(octx, vol, cleanSeed(o.seed) || randomSeed(), { instant: true, piece: o.piece, pieceSeconds: o.pieceSeconds, fadeSeconds: o.fadeSeconds, tone: o.tone || 0 });
    eng.tick(0, seconds);
    const buf = await octx.startRendering();
    let peak = 0, peakAt = 0, sum = 0, loud = 0;
    const win = Math.floor(rate * 0.4);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let i = 0, w = 0, n = 0; i < L.length; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      if (a > peak) { peak = a; peakAt = i / rate; }
      const e = (L[i] * L[i] + R[i] * R[i]) / 2;
      sum += e; w += e; n++;
      if (n === win) { loud = Math.max(loud, w / n); w = 0; n = 0; }
    }
    const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
    const out = {
      seed: eng.seed,
      pieces: eng.history.map((h) => h.id),
      room: eng.roomSize,
      peakDb: db(peak),
      peakAt,
      rmsDb: db(Math.sqrt(sum / L.length)),
      loudestDb: db(Math.sqrt(loud)),   // the loudest 0.4 s, as RMS
      clipped: peak >= 1,
      notes: { ...eng.stats }           // how many notes each player played
    };
    if (o.analyse || o.wav) {
      // How much of the sound is bass (under 150 Hz, a two-pole low-pass), and the longest quiet gap
      const k = Math.exp(-2 * Math.PI * 150 / rate);
      let y1 = 0, y2 = 0, lowSum = 0, gap = 0, longest = 0, wsum = 0, wn = 0;
      const gw = Math.floor(rate * 0.1);
      for (let i = 0; i < L.length; i++) {
        const x = (L[i] + R[i]) / 2;
        y1 = (1 - k) * x + k * y1; y2 = (1 - k) * y1 + k * y2;
        lowSum += y2 * y2;
        wsum += x * x; wn++;
        if (wn === gw) { if (Math.sqrt(wsum / wn) < 3e-4) { gap += 0.1; longest = Math.max(longest, gap); } else gap = 0; wsum = 0; wn = 0; }
      }
      out.lowShare = lowSum / Math.max(1e-12, L.reduce((a, x, i) => a + ((x + R[i]) / 2) ** 2, 0));
      out.longestGap = longest;
    }
    if (o.wav) {
      // A 16-bit WAV of it, as base64 (scripts/music-previews.mjs saves these)
      const n = L.length, bytes = new Uint8Array(44 + n * 4), v = new DataView(bytes.buffer);
      const str = (at, t) => { for (let i = 0; i < t.length; i++) bytes[at + i] = t.charCodeAt(i); };
      str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
      v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
      const gainUp = o.wavGain || 1;
      for (let i = 0; i < n; i++) {
        v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i] * gainUp)) * 32767, true);
        v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i] * gainUp)) * 32767, true);
      }
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      out.wav = btoa(bin);
    }
    return out;
  }

  const api = {
    start: () => start(true), stop, toggle, setVolume, isPlaying: () => playing, wanted, nudge,
    seed: () => seed, setSeed, newSeed: () => setSeed(randomSeed()), keepSeed, keptSeed, keepFor, keepMode, volume: () => volume, piece,
    pieces: Object.keys(PIECE_NAMES).map((id) => ({ id, name: PIECE_NAMES[id] })),
    onchange: null,
    _render: render
  };
  window.NovaAmbient = api;
})();
