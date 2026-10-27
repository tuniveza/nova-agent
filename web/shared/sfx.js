// Nova Agent sound effects: space ambient, to go with the Cosmo Glass look (glass made of nebula:
// dark, frosted, with faint dust and star specks). Crystal chimes that swell in slowly and shimmer
// as they fade, soft deep drones under the big moments (hello, done, a message), breaths of "solar
// wind" (soft filtered noise) for opening and closing, gentle detuned pads, and now and then a
// faint star twinkle, low-passed so it's never piercing. Calm and sparse: nothing strikes, chords
// swell in together instead of running up like a game, and taps are a soft touch on frosted glass.
// Made live with the Web Audio API (no sound files), around D (D lydian, the same key as the
// ambient music in ambient.js, voiced in open fourths and fifths so it floats), placed across left
// and right and washed in a long, dark room of reverb and a slow echo. Kept quiet.
//
// Every panel has its own sounds, in keeping with what it's for (all in the same key): Notes is
// soft stardust and paper, Calendar an orbital chime that drifts across as it rings, Portal a deep
// planet drone, Index droplets echoing in a cavern, Observatory the wide night sky, Lossless audio
// a glass Rhodes, Visualizer glints of light and Quests a kalimba made of ice. Buttons that
// open a panel sound like that panel, and each button keeps its own note, so different buttons
// sound a little different (the same one always the same). A part of a page can choose its theme
// with data-sfx-theme="notes|calendar|portal|index|observatory|lossless|visualizer|quests|agent".
//
// Sounds play by themselves: one listener works out what kind of thing was pressed (a tab, a
// switch, a tick box, a menu item, a link, a "send", a "delete"...). An element can choose its own
// sound with data-sfx="tap|tab|open|close|on|off|check|uncheck|pick|menu|nav|send|done|remove|
// error|message|welcome|none".
// Switched off and on with NovaSfx.setEnabled(false/true); remembered on the device.
// The extras (scrolling, typing, sliders, dragging, hovering) are barely there and have their own
// switch, NovaSfx.setExtraEnabled(false/true), also remembered on the device (off to begin with).
// With it on come the gentle, tactile extras too: a soft solar-wind whisper while you keep
// scrolling (or drag a scrollbar), soft fabric when the mouse arrives on a sheet, a soft brush
// sliding the way a tab moved, a felt touch under switches, a crystal shimmer when the theme
// changes and a low drone unfolding when a panel opens. Each one is varied a little every time,
// and they keep well apart (at most 24 extras a minute).
//   window.NovaSfx = { play(name), enabled(), setEnabled(on), toggle(),
//                      extraEnabled(), setExtraEnabled(on), toggleExtra() }
(() => {
  "use strict";
  if (window.NovaSfx) return;
  const KEY = "nova-sfx";
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let dry = null; // straight to the speakers
  let wet = null; // into the reverb
  let echo = null; // into the soft echo
  let last = 0;
  // Set for each sound as it plays: how loud (lower when sounds come thick and fast) and a tiny
  // pitch difference, so no two plays are exactly alike
  let level = 1;
  let jitter = 1;

  // The extra, very quiet sounds (scrolling, typing, sliders, dragging, hovering) have their
  // own switch: off unless switched on on this device (calm first), and only while sounds are on
  const EXTRA = "nova-sfx-extra";
  function extraEnabled() {
    try {
      return enabled() && localStorage.getItem(EXTRA) === "on";
    } catch (err) {
      return false;
    }
  }
  function setExtraEnabled(on) {
    try {
      localStorage.setItem(EXTRA, on ? "on" : "off");
    } catch (err) {}
    window.dispatchEvent(new CustomEvent("novasfxchange", { detail: { on: enabled(), extra: Boolean(on) } }));
    if (on) play("hover", true);
    return Boolean(on);
  }

  // On unless switched off on this device
  function enabled() {
    try {
      return localStorage.getItem(KEY) !== "off";
    } catch (err) {
      return true;
    }
  }
  function setEnabled(on) {
    try {
      localStorage.setItem(KEY, on ? "on" : "off");
    } catch (err) {}
    window.dispatchEvent(new CustomEvent("novasfxchange", { detail: { on: Boolean(on) } }));
    if (on) play("welcome");
    return Boolean(on);
  }

  // A wide, dark, shimmering space: stereo noise that fades over a few seconds
  function room(seconds) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let smooth = 0;
      for (let i = 0; i < len; i++) {
        const k = 0.7 - 0.55 * (i / len); // darker as it fades
        smooth += k * (Math.random() * 2 - 1 - smooth);
        d[i] = smooth * Math.exp((-6.5 * i) / len) * Math.min(1, i / (rate * 0.008));
      }
    }
    return buf;
  }

  // The sound maker, made on the first press (browsers only allow sound after one)
  function ready() {
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      desk();
    }
    if (ctx.state === "suspended") ctx.resume();
    // (asleep 10 s after the last sound, its echoes long gone: a running sound maker keeps the phone's
    // audio awake even in silence; the next sound wakes it, 22 Oct 2026)
    clearTimeout(ready.sleep);
    if (typeof ctx.suspend === "function") ready.sleep = setTimeout(() => ctx && ctx.state === "running" && ctx.suspend().catch(() => {}), 10000);
    return ctx;
  }
  // The mixing desk on the current sound maker (the live one, or an offline one for checks)
  function desk() {
    {
      // Everything meets in a gentle limiter, then the overall volume
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -20;
      limit.knee.value = 18;
      limit.ratio.value = 5;
      // Calm and soft: well down in volume, and a warm top end so nothing is ever bright or sharp
      const master = ctx.createGain();
      master.gain.value = 0.36;
      const warm = ctx.createBiquadFilter();
      warm.type = "lowpass";
      warm.frequency.value = 2600;
      warm.Q.value = 0.4;
      limit.connect(warm).connect(master).connect(ctx.destination);
      dry = limit;
      // Reverb
      wet = ctx.createGain();
      const verb = ctx.createConvolver();
      verb.buffer = room(3.6);
      const verbOut = ctx.createGain();
      verbOut.gain.value = 0.85; // more space around everything: lush, not dry
      wet.connect(verb).connect(verbOut).connect(limit);
      // A soft, darkened echo that bounces slowly left and right
      echo = ctx.createGain();
      const left = ctx.createDelay(1), right = ctx.createDelay(1);
      left.delayTime.value = 0.23;
      right.delayTime.value = 0.37;
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = 2600;
      const back = ctx.createGain();
      back.gain.value = 0.32;
      const merge = ctx.createChannelMerger(2);
      echo.connect(tone);
      tone.connect(left).connect(merge, 0, 0);
      tone.connect(right).connect(merge, 0, 1);
      left.connect(back);
      right.connect(back);
      back.connect(tone);
      const echoOut = ctx.createGain();
      echoOut.gain.value = 0.4;
      merge.connect(echoOut);
      echoOut.connect(limit);
      echoOut.connect(wet);
    }
  }

  // Where a sound sits, left (-1) to right (1); old Safari has no panner, so it stays centred
  function place(pan, { room: r = 0.35, echo: e = 0 } = {}) {
    const g = ctx.createGain();
    g.gain.value = level;
    g.parts = []; // its panner and sends, unplugged with it
    let out = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      g.pan = p.pan; // so a sound can drift across
      g.parts.push(p);
      out = p;
    }
    out.connect(dry);
    if (r) {
      const s = ctx.createGain();
      s.gain.value = r;
      out.connect(s).connect(wet);
      g.parts.push(s);
    }
    if (e) {
      const s = ctx.createGain();
      s.gain.value = e;
      out.connect(s).connect(echo);
      g.parts.push(s);
    }
    return g;
  }

  // Unplug a sound's parts once it's finished, so nothing piles up
  function tidy(source, nodes) {
    const all = nodes.flatMap((n) => [n, ...(n.parts || [])]);
    source.onended = () => all.forEach((n) => { try { n.disconnect(); } catch (err) {} });
  }

  // ---- The voices: space ambient ----
  const clamp = (x) => Math.max(-1, Math.min(1, x));
  // An oscillator, started and stopped
  function tone(freq, t, end, type = "sine") {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.start(t);
    o.stop(end);
    return o;
  }
  function gainOf(v) {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  }

  // A crystal chime: a sine that swells in slowly (never a strike), a twin a few cents sharp so it
  // shimmers as it fades, a faint glassy overtone (2.76 times up, like a rubbed glass) that melts
  // away first, and a warm sine an octave under it. Long, soft tails.
  // orbit: it drifts across, left and right, as it rings (Calendar); glide: it rises into its
  // note like a droplet (Index); partial: where its glassy overtone sits
  function glass(freq, at, { gain = 0.02, length = 1.6, pan = 0, attack = 0.1, sparkle = 0.4, warmth = 0.3, shimmer = 4, partial = 2.76, orbit = 0, glide = 1, room: r = 0.55, echo: e = 0 } = {}) {
    freq *= jitter;
    attack = Math.max(attack, 0.06);
    sparkle = Math.min(sparkle, 1);
    const t = ctx.currentTime + at, end = t + length + 0.1;
    const out = place(pan, { room: r, echo: e });
    if (orbit && out.pan) {
      out.pan.setValueAtTime(clamp(pan - orbit), t);
      out.pan.linearRampToValueAtTime(clamp(pan + orbit), t + length * 0.6);
      out.pan.linearRampToValueAtTime(clamp(pan), t + length);
    }
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    amp.connect(out);
    const body = tone(freq, t, end);
    if (glide !== 1) {
      body.frequency.setValueAtTime(freq * glide, t);
      body.frequency.exponentialRampToValueAtTime(freq, t + 0.12);
    }
    const twin = tone(freq, t, end);
    twin.detune.value = shimmer;
    const twinAmt = gainOf(0.5);
    body.connect(amp);
    twin.connect(twinAmt).connect(amp);
    const nodes = [out, amp, body, twin, twinAmt];
    if (sparkle > 0) {
      const over = tone(freq * partial, t, end);
      const overAmt = ctx.createGain();
      overAmt.gain.setValueAtTime(0.0001, t);
      overAmt.gain.exponentialRampToValueAtTime(0.1 * sparkle, t + attack);
      overAmt.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.05, length * 0.45));
      over.connect(overAmt).connect(amp);
      nodes.push(over, overAmt);
    }
    if (warmth) {
      const low = tone(freq / 2, t, end);
      const lowAmt = ctx.createGain();
      lowAmt.gain.setValueAtTime(0.0001, t);
      lowAmt.gain.exponentialRampToValueAtTime(gain * warmth, t + attack * 1.5);
      lowAmt.gain.exponentialRampToValueAtTime(0.0001, t + length);
      low.connect(lowAmt).connect(out);
      nodes.push(low, lowAmt);
    }
    tidy(body, nodes);
  }
  // The panels' own kinds of glass (all the same chime, coloured differently)
  const orbital = (f, at0, o) => glass(f, at0, { orbit: 0.6, partial: 3, sparkle: 0.5, warmth: 0.15, shimmer: 3, ...o }); // Calendar
  const droplet = (f, at0, o) => glass(f, at0, { glide: 0.92, attack: 0.06, sparkle: 0.3, warmth: 0, echo: 0.45, room: 0.8, ...o }); // Index
  const mote = (f, at0, o) => glass(f, at0, { sparkle: 0.08, warmth: 0.45, shimmer: 3, ...o }); // Notes: soft and papery
  const glint = (f, at0, o) => glass(f, at0, { attack: 0.06, sparkle: 1, warmth: 0, shimmer: 7, ...o }); // Visualizer

  // A soft touch (taps): a warm sine that eases in and fades (no click), a quiet sine an octave
  // under it for body, low-passed, and a breath of glass on top that's gone almost at once.
  // Like a fingertip on a pane of frosted glass.
  function touch(freq, at, { gain = 0.015, length = 0.45, pan = 0, room: r = 0.5 } = {}) {
    freq *= jitter;
    const t = ctx.currentTime + at, end = t + length + 0.3;
    const out = place(pan, { room: r });
    const soft = lowpass(900, 0.3);
    const amp = ctx.createGain();
    // Eases in over 40 ms along an S-curve (no corner, so no click), then fades away
    ease(amp.gain, t, gain, 0.04, length);
    soft.connect(amp).connect(out);
    const o = tone(freq, t, end);
    const under = tone(freq / 2, t, end);
    const underAmt = gainOf(0.45);
    o.connect(soft);
    under.connect(underAmt).connect(soft);
    const over = tone(freq * 2.76, t, t + 0.3);
    const overAmt = gainOf(0);
    ease(overAmt.gain, t, gain * 0.05, 0.03, 0.12);
    over.connect(overAmt).connect(out);
    tidy(o, [o, under, underAmt, over, overAmt, soft, amp, out]);
  }

  // A pad swell under the big moments: two soft triangles per note a few cents apart, through a
  // filter that opens slowly and closes again (warm, no bright edge)
  function pad(freqs, at, { gain = 0.008, length = 2.4 } = {}) {
    const t = ctx.currentTime + at, end = t + length + 0.1;
    freqs.forEach((f, i) => {
      const out = place((i / Math.max(1, freqs.length - 1) - 0.5) * 1.1, { room: 0.8 });
      const lp = lowpass(300, 0.4);
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.linearRampToValueAtTime(1100, t + length * 0.45);
      lp.frequency.linearRampToValueAtTime(350, t + length);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(gain, t + length * 0.4);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
      const a = tone(f * jitter, t, end, "triangle"), b = tone(f * jitter, t, end, "triangle");
      a.detune.value = -8;
      b.detune.value = 8;
      a.connect(lp);
      b.connect(lp);
      lp.connect(amp).connect(out);
      tidy(a, [a, b, lp, amp, out]);
    });
  }

  // A soft deep drone (big moments, planets, the night sky): a low sine and its octave, swelling
  // in slowly and swaying a little in level as it goes
  function drone(freq, at, { gain = 0.012, length = 2.4, room: r = 0.6 } = {}) {
    freq *= jitter;
    const t = ctx.currentTime + at, end = t + length + 0.1;
    const out = place(0, { room: r });
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + length * 0.35);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    const sway = gainOf(0.8), depth = gainOf(0.2);
    const lfo = tone(vary(0.32, 0.25), t, end);
    lfo.connect(depth).connect(sway.gain);
    const a = tone(freq, t, end), b = tone(freq * 2, t, end);
    b.detune.value = 3;
    const bAmt = gainOf(0.35);
    a.connect(sway);
    b.connect(bAmt).connect(sway);
    sway.connect(amp).connect(out);
    tidy(a, [a, b, bAmt, lfo, depth, sway, amp, out]);
  }

  // Solar wind (opening and closing things): soft noise through a band that sweeps slowly up or
  // down, low-passed warm, drifting across, left to right or back
  function wind(at, { from = 400, to = 1400, gain = 0.01, length = 0.6, panFrom = -0.4, panTo = 0.4, room: r = 0.6 } = {}) {
    to = Math.min(to, 1600);
    from = Math.min(from, 1600);
    length = vary(length, 0.1);
    const t = ctx.currentTime + at;
    const src = noise();
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + length);
    const lp = lowpass(1700);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + length * 0.45);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    const out = place(panFrom, { room: r });
    if (out.pan) {
      out.pan.setValueAtTime(panFrom, t);
      out.pan.linearRampToValueAtTime(panTo, t + length);
    }
    src.connect(bp).connect(lp).connect(amp).connect(out);
    src.start(t, Math.random());
    src.stop(t + length + 0.05);
    tidy(src, [src, bp, lp, amp, out]);
  }

  // A star twinkle: a faint, high tone that flickers as it fades, low-passed so it's never
  // piercing (always very quiet)
  function twinkle(freq, at, { gain = 0.004, pan = (Math.random() - 0.5) * 1.2, room: r = 0.8, echo: e = 0.3 } = {}) {
    freq = Math.min(freq * jitter, 2000);
    const t = ctx.currentTime + at, length = vary(1, 0.2), end = t + length + 0.1;
    const out = place(pan, { room: r, echo: e });
    const lp = lowpass(2100, 0.3);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.06);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    const flick = gainOf(0.7), depth = gainOf(0.3);
    const lfo = tone(vary(9, 0.25), t, end);
    lfo.connect(depth).connect(flick.gain);
    const o = tone(freq, t, end);
    o.connect(flick).connect(amp).connect(lp).connect(out);
    tidy(o, [o, lfo, depth, flick, amp, lp, out]);
  }

  // An S-shaped rise (gentle at the start, so nothing clicks), then a gentle fade. Made of
  // short straight ramps, which (unlike a value curve) never clash if the moment is late.
  function ease(param, t, peak, rise, fade) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak * 0.12, t + rise * 0.35);
    param.linearRampToValueAtTime(peak * 0.7, t + rise * 0.7);
    param.linearRampToValueAtTime(peak, t + rise);
    param.setTargetAtTime(0, t + rise, fade / 4);
  }
  // Soft noise, made once and reused
  let noiseBuf = null;
  function noise() {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    return src;
  }

  // Stardust (Notes): a few tiny grains of soft noise scattered over a moment, like a soft pencil
  // or a fingertip on paper
  function dust(at, { gain = 0.008, grains = 4, from = 900, to = 1900, spread = 0.25, pan = 0 } = {}) {
    for (let i = 0; i < grains; i++) {
      const t = ctx.currentTime + at + Math.random() * spread;
      const out = place(clamp(pan + (Math.random() - 0.5) * 0.8), { room: 0.45 });
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = from + Math.random() * (to - from);
      bp.Q.value = 1.8;
      const amp = gainOf(0);
      ease(amp.gain, t, vary(gain, 0.4), 0.01, 0.06);
      const n = noise();
      n.connect(bp).connect(amp).connect(out);
      n.start(t, Math.random());
      n.stop(t + 0.15);
      tidy(n, [n, bp, amp, out]);
    }
  }

  // Paper (Notes): a soft rustle or a page turning (noise with a gentle, uneven flutter, swept in tone)
  function paper(at, { gain = 0.02, length = 0.3, from = 1100, to = 1900, pan = 0, panTo = pan, room: r = 0.4 } = {}) {
    gain *= 0.4;
    length *= 1.4;
    const t = ctx.currentTime + at;
    const out = place(pan, { room: r });
    if (out.pan) { out.pan.setValueAtTime(pan, t); out.pan.linearRampToValueAtTime(panTo, t + length); }
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(Math.min(from, 2200), t);
    bp.frequency.exponentialRampToValueAtTime(Math.min(to, 2200), t + length);
    const amp = ctx.createGain();
    const steps = 24;
    const curve = new Float32Array(steps).map((_, i) => gain * Math.sin(Math.PI * (i / (steps - 1))) ** 1.5 * (0.55 + 0.45 * Math.random()));
    curve[0] = 0; curve[steps - 1] = 0;
    amp.gain.setValueCurveAtTime(curve, t, length);
    const n = noise();
    n.connect(bp).connect(amp).connect(out);
    n.start(t, Math.random());
    n.stop(t + length + 0.02);
    tidy(n, [n, bp, amp, out]);
  }

  // A kalimba made of ice (Quests): a round tone that blooms quickly but softly, a twin a hair
  // apart for a frosty shimmer, and a glassy tine overtone that's gone in a moment
  function ice(freq, at, { gain = 0.016, length = 1.1, pan = 0, echo: e = 0, room: r = 0.55 } = {}) {
    freq *= jitter;
    length *= 1.2;
    const t = ctx.currentTime + at, end = t + length + 0.4;
    const out = place(pan, { room: r, echo: e });
    const amp = gainOf(0);
    ease(amp.gain, t, gain, 0.03, length);
    amp.connect(out);
    const o = tone(freq, t, end), twin = tone(freq, t, end);
    twin.detune.value = 7;
    const twinAmt = gainOf(0.4);
    o.connect(amp);
    twin.connect(twinAmt).connect(amp);
    const tine = tone(freq * 4.2, t, t + 0.5);
    const tineAmt = gainOf(0);
    ease(tineAmt.gain, t, 0.07, 0.02, 0.14);
    tine.connect(tineAmt).connect(amp);
    tidy(o, [o, twin, twinAmt, tine, tineAmt, amp, out]);
  }

  // A glass Rhodes (Lossless audio): a soft electric piano (FM), a glassy bell partial that fades
  // first, and a slow tremolo that sways it gently left and right
  function rhodes(freq, at, { gain = 0.016, length = 1.4, pan = 0, echo: e = 0.2, room: r = 0.5 } = {}) {
    freq *= jitter;
    const t = ctx.currentTime + at, end = t + length + 0.3;
    const out = place(pan, { room: r, echo: e });
    const nodes = [out];
    if (out.pan) {
      const lfo = tone(vary(0.9, 0.2), t, end), depth = gainOf(0.25);
      lfo.connect(depth).connect(out.pan);
      nodes.push(lfo, depth);
    }
    const amp = gainOf(0);
    ease(amp.gain, t, gain, 0.035, length);
    amp.connect(out);
    const car = tone(freq, t, end), mod = tone(freq, t, end);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(freq * 0.35, t);
    depth.gain.setTargetAtTime(freq * 0.03, t, 0.3);
    mod.connect(depth).connect(car.frequency);
    car.connect(amp);
    const bell = tone(freq * 4, t, t + 0.8), bellAmt = gainOf(0);
    ease(bellAmt.gain, t, 0.06, 0.03, 0.3);
    bell.connect(bellAmt).connect(amp);
    nodes.push(amp, car, mod, depth, bell, bellAmt);
    tidy(car, nodes);
  }

  // ---- The gentle extras' own textures: soft, tactile, close-up (like ASMR), never a beep ----
  // A little different every time: moved at random within a narrow range
  const vary = (x, spread) => x * (1 + (Math.random() * 2 - 1) * spread);
  function lowpass(freq, q = 0.5) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  // Soft fabric: a slow breath of low, filtered noise brushing past (a sheet drifting by, a tab
  // sliding across), with an optional warm under-tone
  function fabric(at, { gain = 0.01, length = 0.8, from = 300, to = 700, pan = 0, panTo = pan, under = 0, room: r = 0.5 } = {}) {
    const t = ctx.currentTime + at;
    length = vary(length, 0.12);
    const out = place(pan, { room: r });
    if (out.pan) { out.pan.setValueAtTime(pan, t); out.pan.linearRampToValueAtTime(panTo, t + length); }
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = vary(0.7, 0.2);
    bp.frequency.setValueAtTime(vary(Math.min(from, 1400), 0.1), t);
    bp.frequency.exponentialRampToValueAtTime(vary(Math.min(to, 1400), 0.1), t + length);
    const lp = lowpass(1400);
    const amp = ctx.createGain();
    amp.gain.value = 0;
    ease(amp.gain, t, vary(gain, 0.15), length * 0.45, length * 0.55);
    const n = noise();
    n.loop = true;
    n.connect(bp).connect(lp).connect(amp).connect(out);
    n.start(t, Math.random());
    n.stop(t + length * 1.8 + 0.1);
    const nodes = [n, bp, lp, amp, out];
    if (under) {
      const o = ctx.createOscillator();
      o.frequency.value = vary(under * jitter, 0.006);
      const og = ctx.createGain();
      og.gain.value = 0;
      ease(og.gain, t, gain * 0.5, length * 0.5, length * 0.6);
      o.connect(og).connect(out);
      o.start(t);
      o.stop(t + length * 1.8 + 0.1);
      nodes.push(o, og);
    }
    tidy(n, nodes);
  }

  // A felt touch (switches): a muffled, soft "thock", like pressing a felt-covered key
  function felt(at, { gain = 0.02, freq = 140, pan = 0 } = {}) {
    const t = ctx.currentTime + at;
    const out = place(pan, { room: 0.25 });
    const lp = lowpass(vary(420, 0.12));
    const amp = ctx.createGain();
    amp.gain.value = 0;
    ease(amp.gain, t, vary(gain, 0.15), 0.014, vary(0.09, 0.15));
    const n = noise();
    n.loop = true;
    n.connect(lp).connect(amp).connect(out);
    const body = ctx.createOscillator();
    body.frequency.value = vary(freq * jitter, 0.04);
    const bodyAmt = ctx.createGain();
    bodyAmt.gain.value = 0;
    ease(bodyAmt.gain, t, gain * 0.6, 0.02, 0.12);
    body.connect(bodyAmt).connect(out);
    n.start(t, Math.random());
    body.start(t);
    n.stop(t + 0.6);
    body.stop(t + 0.6);
    tidy(n, [n, lp, amp, body, bodyAmt, out]);
  }

  // A crystal shimmer (the theme changing): an open chord of glass swelling in, one note after
  // another, slow and soft, with a star twinkle over it and a breath of air; never the same
  // chord twice running
  let lastShimmer = -1;
  function shimmer(at, { gain = 0.0055, length = 2.6 } = {}) {
    const chords = [[N.B4, N.E5, N.A5], [N.Cs5, N.Fs5, N.B5], [N.A4, N.D5, N.Gs5], [N.Fs4, N.B4, N.E5, N.A5], [N.E4, N.B4, N.Fs5]];
    let c = Math.floor(Math.random() * chords.length);
    if (c === lastShimmer) c = (c + 1 + Math.floor(Math.random() * (chords.length - 1))) % chords.length;
    lastShimmer = c;
    let when = at;
    chords[c].forEach((f, i, a) => {
      glass(f, when, { gain: vary(gain, 0.15), length: vary(length, 0.1), attack: vary(0.45, 0.25), sparkle: 0.6, warmth: 0.2, shimmer: 6, pan: (i / Math.max(1, a.length - 1) - 0.5), room: 0.8, echo: 0.15 });
      when += vary(0.16, 0.3);
    });
    twinkle([N.Cs6, N.E6, N.Gs5][Math.floor(Math.random() * 3)], at + vary(0.6, 0.2), { gain: 0.0025 });
    fabric(at, { gain: 0.005, length: 1.4, from: 400, to: 1000, pan: -0.3, panTo: 0.3, room: 0.7 });
  }

  // The notes: D lydian (D E F# G# A B C#), mostly in the middle range so nothing is shrill
  const N = { D2: 73.42, A2: 110, B2: 123.47, D3: 146.83, E3: 164.81, Fs3: 185, A3: 220, B3: 246.94, Cs4: 277.18, D4: 293.66, E4: 329.63, Fs4: 369.99, Gs4: 415.3, A4: 440, B4: 493.88, Cs5: 554.37, D5: 587.33, E5: 659.25, Fs5: 739.99, Gs5: 830.61, A5: 880, B5: 987.77, Cs6: 1108.73, D6: 1174.66, E6: 1318.51, Fs6: 1479.98 };
  // Each button keeps its own note (v = 0, 1, 2…, worked out from what it's called), so different
  // buttons sound a little different, and the same button always sounds the same
  const at = (list, v) => list[(v || 0) % list.length];
  const wobble = () => (Math.random() - 0.5) * 0.3;
  // A choice from a list, never the same as last time for that list
  const lastPick = {};
  const fresh = (list, key) => {
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastPick[key]) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    lastPick[key] = i;
    return list[i];
  };
  // Now and then a star twinkle over a big moment (very faint)
  const maybeTwinkle = (at0, chance = 0.5, o) => Math.random() < chance && twinkle(fresh([N.Cs6, N.E6, N.Gs5, N.B5], "twinkle"), at0, o);

  // A chord that blooms: its notes swell in together (a hair apart, like a soft strum), never a run
  // Now and then a chord leaves out one of its inner notes, so it's voiced a little differently
  // Calm: never more than three notes at once (lowest, highest and one between, chosen afresh)
  const voiced = (freqs) => {
    let f = freqs.length > 2 && Math.random() < 0.35 ? freqs.filter((_, i) => i !== 1 + Math.floor(Math.random() * (freqs.length - 2))) : freqs;
    if (f.length > 3) f = [f[0], f[1 + Math.floor(Math.random() * (f.length - 2))], f[f.length - 1]];
    return f;
  };
  const bloom = (freqs, at0, opts) => voiced(freqs).forEach((f, i) => glass(f, at0 + i * 0.04, { pan: (i / Math.max(1, freqs.length - 1) - 0.5) * 0.9, ...opts }));
  const together = (fn, freqs, at0, opts) => voiced(freqs).forEach((f, i) => fn(f, at0 + i * 0.04, { pan: (i / Math.max(1, freqs.length - 1) - 0.5) * 0.8, ...opts }));
  // The big chords, in open fifths and fourths (a few, so "done" is never the same twice running)
  const OPEN = [[N.A4, N.E5, N.B5], [N.B4, N.E5, N.A5], [N.Fs4, N.Cs5, N.Gs5], [N.D5, N.A5, N.E6]];

  // ---- Nova Agent's own sounds (Chat, and anything without a theme of its own) ----
  const SOUNDS = {
    // A light tap on anything: a soft touch on frosted glass
    tap: (k, v) => touch(at([N.B3, N.D4, N.E4, N.A4, N.Cs5], v), 0, { gain: 0.015, pan: wobble() }),
    // Switching tabs or views: a little solar wind and one crystal tone
    tab: (k, v) => {
      wind(0, { from: 700, to: 1300, gain: 0.005, length: 0.35, panFrom: -0.2, panTo: 0.2 });
      glass(at([N.E5, N.B4, N.Gs5, N.Cs5], v), 0.02, { gain: 0.019, length: 1.2 });
    },
    // Opening a sheet, dialog, menu or panel: the wind rising, and an open chord swelling in
    open: () => {
      wind(0, { from: 350, to: 1400, gain: 0.01, length: 0.7 });
      bloom([N.B4, N.E5, N.A5], 0.08, { gain: 0.016, length: 1.8, attack: 0.12 });
      maybeTwinkle(0.45, 0.3);
    },
    // Closing it again: the wind falls, a low fifth settles
    close: () => {
      wind(0, { from: 1300, to: 350, gain: 0.009, length: 0.6, panFrom: 0.4, panTo: -0.4 });
      bloom([N.D4, N.A4], 0.05, { gain: 0.01, length: 1.2, attack: 0.08, warmth: 0.3, sparkle: 0.15 });
    },
    // A switch turned on / off: an open fifth, or a lower fourth settling onto D
    on: () => bloom([N.E5, N.B5], 0, { gain: 0.017, length: 1.3, attack: 0.07 }),
    off: () => bloom([N.A4, N.D5], 0, { gain: 0.016, length: 1.0, attack: 0.07, warmth: 0.45, sparkle: 0.15 }),
    // A tick box (not a switch): a little lighter than a switch
    check: () => bloom([N.Fs5, N.B5], 0, { gain: 0.012, length: 0.9, attack: 0.07 }),
    uncheck: () => glass(N.B4, 0, { gain: 0.0125, length: 0.8, attack: 0.07, warmth: 0.45, sparkle: 0.1 }),
    // Choosing from a list or a menu
    pick: (k, v) => glass(at([N.E5, N.Gs5, N.B5, N.Cs6, N.A5], v), 0, { gain: 0.0125, length: 0.9, attack: 0.07, sparkle: 0.5 }),
    menu: (k, v) => touch(at([N.E5, N.Fs5, N.B4, N.A4], v), 0, { gain: 0.011, length: 0.4, pan: wobble() }),
    // Following a link to somewhere else: a little breath forward
    nav: () => {
      wind(0, { from: 600, to: 1300, gain: 0.005, length: 0.4, panFrom: -0.3, panTo: 0.3 });
      touch(N.A4, 0.05, { gain: 0.011, length: 0.45 });
    },
    // Sending a message or saving something: the wind flying off to the right, an open fifth
    // following it into the echo, and a faint star at the end
    send: () => {
      wind(0, { from: 450, to: 1500, gain: 0.009, length: 0.6, panFrom: -0.5, panTo: 0.6 });
      bloom([N.D5, N.A5], 0.08, { gain: 0.016, length: 1.6, attack: 0.08, echo: 0.4 });
      twinkle(fresh([N.E6, N.Cs6], "send"), 0.4, { gain: 0.0035 });
    },
    // Something finished: a deep drone and a soft pad, an open chord of glass swelling over them
    done: () => {
      drone(N.D3, 0, { gain: 0.012, length: 2.8 });
      pad([N.A3, N.E4], 0.05, { gain: 0.006, length: 2.6 });
      bloom(fresh(OPEN, "done"), 0.12, { gain: 0.017, length: 2.2, attack: 0.14, echo: 0.3 });
      maybeTwinkle(0.7, 0.6);
    },
    // Removing or deleting: a soft low touch, and the wind sinking away
    remove: () => {
      touch(N.A3, 0, { gain: 0.026, length: 0.5 });
      wind(0.03, { from: 1100, to: 260, gain: 0.007, length: 0.55, panFrom: 0.2, panTo: -0.3 });
    },
    // Something went wrong: two low, muted tones together, a question left open (no sparkle)
    error: () => bloom([N.D4, N.Gs4], 0, { gain: 0.024, length: 0.7, sparkle: 0, warmth: 0.6, attack: 0.06, room: 0.25 }),
    // A message arrived: a soft drone, two crystal tones a fourth apart, echoing away
    message: () => {
      drone(N.D3, 0, { gain: 0.008, length: 2.2 });
      glass(N.A5, 0.03, { gain: 0.019, length: 1.4, pan: -0.2, attack: 0.08, echo: 0.3 });
      glass(N.E5, 0.22, { gain: 0.018, length: 1.8, pan: 0.25, attack: 0.09, echo: 0.45 });
    },
    // ---- The extras: barely there ----
    // Scrolling: a breath of wind, quieter the slower you go (strength 0–1)
    scroll: (k = 0.5) => wind(0, { from: 500 + 400 * k, to: 800 + 600 * k, gain: 0.0023 + 0.0037 * k, length: 0.3, panFrom: -0.15, panTo: 0.15 }),
    // Typing: the softest touch per key, a little different each time
    key: () => touch(N.E5 * (1 + (Math.random() - 0.5) * 0.06), 0, { gain: 0.0045, length: 0.09, pan: (Math.random() - 0.5) * 0.4 }),
    // A slider: a soft tone that rises and falls with it (k = 0–1 along the slider)
    slide: (k = 0.5) => {
      const steps = [N.A3, N.D4, N.E4, N.A4, N.B4, N.D5, N.E5, N.A5, N.B5, N.Cs6];
      glass(steps[Math.round(k * (steps.length - 1))], 0, { gain: 0.008, length: 0.6, attack: 0.07, sparkle: 0.2, warmth: 0.4 });
    },
    // Dragging: picking something up (wind rising, a soft tone) and putting it down (a low touch)
    lift: () => {
      wind(0, { from: 450, to: 1200, gain: 0.0045, length: 0.35 });
      glass(N.Cs5, 0.03, { gain: 0.009, length: 0.8, attack: 0.08, sparkle: 0.3 });
    },
    nudge: () => touch(N.E4, 0, { gain: 0.0094, length: 0.12 }),
    place: () => {
      touch(N.A3, 0, { gain: 0.028, length: 0.4 });
      glass(N.E5, 0.05, { gain: 0.009, length: 1.0, attack: 0.08, sparkle: 0.3 });
    },
    // Hovering over a tile with a mouse: an extra-faint star twinkle
    hover: () => twinkle([N.B5, N.Cs6, N.E6, N.Gs5][Math.floor(Math.random() * 4)], 0, { gain: 0.0035, pan: (Math.random() - 0.5) * 0.8 }),
    // Scrollbars: a soft touch when you take hold of one, a quiet tone that rises and falls with
    // where you are as you drag it (k = 0 top … 1 bottom), and a gentle settle when you let go
    grab: () => touch(N.A3, 0, { gain: 0.02, length: 0.35 }),
    scrub: (k = 0.5) => {
      const steps = [N.E4, N.Fs4, N.A4, N.B4, N.Cs5, N.E5, N.Fs5];
      touch(steps[Math.round((1 - k) * (steps.length - 1))], 0, { gain: 0.0074, length: 0.16 });
    },
    release: () => glass(N.D5, 0, { gain: 0.0105, length: 0.8, attack: 0.08, sparkle: 0.1, warmth: 0.5 }),
    // ---- The gentle extras (with the quiet extras' switch): soft, tactile, never twice the same ----
    // Arriving on a sheet, dialog or menu with the mouse: soft fabric drifting by, a low hum
    sheet: () => fabric(0, { gain: 0.0055, length: 0.9, from: 260, to: 520, pan: wobble(), under: [N.A2, N.E3, N.B2][Math.floor(Math.random() * 3)] }),
    // Switching tabs: a soft brush that slides the way you moved (k = −1 left, 1 right)
    swish: (k) => {
      const dir = k < 0 ? -1 : 1;
      fabric(0, { gain: 0.01, length: 0.42, from: 520, to: 900, pan: -0.45 * dir, panTo: 0.45 * dir, room: 0.35 });
    },
    // A switch or tick box: a muffled felt touch under its tones (a little lower when off)
    felt: (k) => felt(0, { gain: 0.021, freq: k === 0 ? 110 : 139, pan: wobble() }),
    // The theme changing: a crystal shimmer
    shimmer: () => shimmer(0),
    // A panel opening: a low drone unfolding (a root and the fourth above it) and a breath of wind
    unfold: (k, v) => {
      const root = at([N.A2, N.E3, N.B2, N.Fs3], v);
      drone(root, 0, { gain: 0.0055, length: 1.9 });
      drone(root * 4 / 3, 0.15, { gain: 0.003, length: 1.7 });
      fabric(0.02, { gain: 0.006, length: 0.9, from: 280, to: 800, pan: -0.2, panTo: 0.2, room: 0.7 });
    },
    // Hello (sound switched on): a deep drone and a pad, three crystal tones in open fifths
    // (A–E–B) swelling in slowly over them, and a star appearing
    welcome: () => {
      drone(N.D3, 0, { gain: 0.014, length: 3 });
      pad([N.A3, N.E4], 0.1, { gain: 0.006, length: 2.8 });
      [N.A4, N.E5, N.B5].forEach((f, i) => glass(f, 0.25 + i * 0.09, { gain: 0.019, length: 2.4, attack: 0.15, pan: (i - 1) * 0.4, echo: 0.35, room: 0.7 }));
      twinkle(fresh([N.Gs5, N.Cs6], "welcome"), 0.95, { gain: 0.0035 });
    },
  };

  // ---- Each panel's own sounds, in keeping with what it's for (anything a panel leaves out
  // uses Nova Agent's own above). All in the same key, so they sit together. ----
  const THEMES = {
    // Notes: soft stardust and paper. Grains of dust, pages turning, soft papery glass underneath.
    notes: {
      tap: () => dust(0, { gain: 0.008, grains: 3, spread: 0.12, pan: wobble() }),
      tab: (k, v) => { paper(0, { gain: 0.01, length: 0.2, from: 1200, to: 1900 }); mote(at([N.E4, N.B4, N.A4], v), 0.04, { gain: 0.014, length: 0.9 }); },
      open: () => { paper(0, { gain: 0.016, length: 0.45, from: 900, to: 1900, pan: -0.4, panTo: 0.4 }); together(mote, [N.D4, N.A4, N.E5], 0.12, { gain: 0.013, length: 1.6 }); dust(0.5, { gain: 0.005 }); },
      close: () => { paper(0, { gain: 0.014, length: 0.32, from: 1900, to: 900, pan: 0.4, panTo: -0.4 }); mote(N.A3 * 2, 0.1, { gain: 0.015, length: 1.0 }); },
      send: () => { paper(0, { gain: 0.014, length: 0.3, from: 1000, to: 2000, pan: -0.3, panTo: 0.5 }); together(mote, [N.B4, N.E5], 0.08, { gain: 0.014, length: 1.3, echo: 0.2 }); dust(0.35, { gain: 0.005, grains: 3 }); },
      done: () => { paper(0, { gain: 0.01, length: 0.3 }); together(mote, [N.D4, N.A4, N.E5, N.B5], 0.06, { gain: 0.013, length: 2, echo: 0.25 }); dust(0.45, { gain: 0.005, grains: 5, spread: 0.5 }); },
      remove: () => { paper(0, { gain: 0.018, length: 0.5, from: 1900, to: 600, pan: 0.2, panTo: -0.3 }); touch(N.B3, 0.12, { gain: 0.016, length: 0.3 }); },
      check: () => { dust(0, { gain: 0.007, grains: 2, spread: 0.06 }); paper(0.02, { gain: 0.008, length: 0.1, from: 1700, to: 2000 }); },
      uncheck: () => paper(0, { gain: 0.01, length: 0.14, from: 1900, to: 1200 }),
      pick: (k, v) => mote(at([N.E5, N.Gs5, N.Cs5, N.B4], v), 0, { gain: 0.012, length: 0.8 }),
      menu: (k, v) => paper(0, { gain: 0.009, length: 0.12, from: at([1300, 1500, 1700], v), to: 1900 }),
      key: () => dust(0, { gain: 0.004, grains: 1, spread: 0 }),
      scroll: (k = 0.5) => paper(0, { gain: 0.003 + 0.004 * k, length: 0.22, from: 1100, to: 1600 }),
      lift: () => paper(0, { gain: 0.012, length: 0.22, from: 1000, to: 1900 }),
      place: () => { paper(0, { gain: 0.01, length: 0.18, from: 1900, to: 1000 }); touch(N.A3, 0.08, { gain: 0.016, length: 0.3 }); },
      hover: () => dust(0, { gain: 0.004, grains: 2, spread: 0.15 }),
      message: () => { drone(N.D3, 0, { gain: 0.006, length: 2 }); together(mote, [N.B4, N.Fs5], 0.03, { gain: 0.013, length: 1.4, echo: 0.3 }); },
    },
    // Calendar: orbits and days. Chimes that drift across as they ring, like moons going round.
    calendar: {
      tap: (k, v) => orbital(at([N.A5, N.E5, N.B5, N.Fs5], v), 0, { gain: 0.008, length: 0.6, sparkle: 0.2, warmth: 0, pan: wobble() }),
      tab: (k, v) => orbital(at([N.E5, N.B4, N.A5], v), 0, { gain: 0.013, length: 1.1 }),
      open: () => { wind(0, { from: 400, to: 1200, gain: 0.007, length: 0.6 }); together(orbital, [N.A4, N.E5, N.B5], 0.1, { gain: 0.013, length: 1.9 }); },
      close: () => { wind(0, { from: 1200, to: 400, gain: 0.006, length: 0.5, panFrom: 0.3, panTo: -0.3 }); orbital(N.A4, 0.04, { gain: 0.014, length: 1.2 }); },
      send: () => together(orbital, [N.D5, N.A5, N.E6], 0.02, { gain: 0.0105, length: 1.9, echo: 0.3 }),
      done: () => { drone(N.D3, 0, { gain: 0.011, length: 2.6 }); together(orbital, fresh([[N.B4, N.Fs5, N.Cs6], [N.A4, N.E5, N.B5], [N.E5, N.A5, N.D6]], "calendar-done"), 0.06, { gain: 0.013, length: 2.4, echo: 0.3 }); maybeTwinkle(0.8, 0.4); },
      remove: () => { wind(0, { from: 1100, to: 300, gain: 0.008, length: 0.5 }); touch(N.A3, 0.1, { gain: 0.016, length: 0.3 }); },
      on: () => together(orbital, [N.E5, N.B5], 0, { gain: 0.0125, length: 1.2 }),
      off: () => orbital(N.A4, 0, { gain: 0.012, length: 0.8, sparkle: 0.2 }),
      check: () => orbital(N.B5, 0, { gain: 0.01, length: 0.7, sparkle: 0.3 }),
      uncheck: () => orbital(N.E5, 0, { gain: 0.009, length: 0.6, sparkle: 0.1 }),
      pick: (k, v) => orbital(at([N.Gs5, N.E5, N.Cs6, N.B5], v), 0, { gain: 0.0105, length: 1.2 }),
      menu: (k, v) => touch(at([N.E5, N.B4, N.A4], v), 0, { gain: 0.011, length: 0.25 }),
      nudge: () => touch(N.B4, 0, { gain: 0.006, length: 0.08 }),
      lift: () => { wind(0, { from: 500, to: 1100, gain: 0.004, length: 0.3 }); orbital(N.E5, 0.02, { gain: 0.008, length: 0.6 }); },
      place: () => { touch(N.A3, 0, { gain: 0.018, length: 0.3 }); orbital(N.E5, 0.05, { gain: 0.008, length: 0.9 }); },
      scroll: (k = 0.5) => wind(0, { from: 900, to: 1300, gain: 0.002 + 0.003 * k, length: 0.2 }),
      key: () => touch(N.E5 * (1 + (Math.random() - 0.5) * 0.04), 0, { gain: 0.004, length: 0.06 }),
      hover: () => twinkle([N.Cs6, N.E6, N.Gs5][Math.floor(Math.random() * 3)], 0, { gain: 0.003 }),
      message: () => { drone(N.D3, 0, { gain: 0.006, length: 2 }); orbital(N.A5, 0, { gain: 0.013, length: 1.4 }); orbital(N.E5, 0.18, { gain: 0.012, length: 1.6 }); },
    },
    // Portal: the studio's planet and its station. A deep planet drone, roomier glass.
    portal: {
      tap: (k, v) => touch(at([N.A3, N.D4, N.E4, N.B3], v), 0, { gain: 0.016, length: 0.6, pan: wobble() }),
      tab: (k, v) => { drone(at([N.A2, N.D3, N.E3], v), 0, { gain: 0.007, length: 0.9 }); glass(at([N.E5, N.B4, N.A5], v), 0.03, { gain: 0.016, length: 1.5, attack: 0.12, room: 0.75 }); },
      open: () => { drone(N.D3, 0, { gain: 0.012, length: 1.8 }); wind(0, { from: 300, to: 1300, gain: 0.008, length: 0.9 }); bloom([N.A4, N.E5, N.B5], 0.1, { gain: 0.015, length: 1.9, attack: 0.12, room: 0.75 }); },
      close: () => { wind(0, { from: 1300, to: 300, gain: 0.007, length: 0.7 }); glass(N.E4, 0.05, { gain: 0.013, length: 1.3, attack: 0.08, warmth: 0.45, room: 0.75 }); },
      send: () => { wind(0, { from: 400, to: 1500, gain: 0.008, length: 0.7, panFrom: -0.5, panTo: 0.6 }); bloom([N.E5, N.A5], 0.08, { gain: 0.015, length: 1.9, attack: 0.08, echo: 0.45, room: 0.75 }); },
      done: () => { drone(N.D2, 0, { gain: 0.016, length: 3 }); bloom(fresh([[N.Fs4, N.Cs5, N.Gs5], [N.A4, N.E5, N.B5], [N.B4, N.E5, N.A5]], "portal-done"), 0.12, { gain: 0.015, length: 2.4, attack: 0.14, echo: 0.35, room: 0.75 }); maybeTwinkle(0.8, 0.5); },
      message: () => { drone(N.A2, 0, { gain: 0.008, length: 2.2 }); glass(N.B5, 0.03, { gain: 0.015, length: 1.6, attack: 0.09, echo: 0.4, room: 0.75 }); glass(N.E5, 0.22, { gain: 0.015, length: 2, attack: 0.1, echo: 0.5, room: 0.75 }); },
      pick: (k, v) => glass(at([N.B4, N.E5, N.Gs5], v), 0, { gain: 0.012, length: 1.2, attack: 0.08, room: 0.75 }),
      hover: () => glass([N.E5, N.B5, N.Gs5][Math.floor(Math.random() * 3)], 0, { gain: 0.0035, length: 1.4, attack: 0.12, sparkle: 0.1, warmth: 0, room: 0.8 }),
    },
    // Index: the memory. Droplets falling in a cavern, echoing away as they're recalled or stored.
    index: {
      tap: (k, v) => droplet(at([N.E5, N.B5, N.A5, N.Fs5], v), 0, { gain: 0.011, length: 0.7, echo: 0.35, pan: wobble() }),
      tab: (k, v) => droplet(at([N.Cs6, N.Gs5, N.E5], v), 0, { gain: 0.011, length: 1.0, echo: 0.5 }),
      open: () => { wind(0, { from: 500, to: 1300, gain: 0.006, length: 0.6 }); together(droplet, [N.E5, N.A5, N.D6], 0.08, { gain: 0.011, length: 1.4, echo: 0.5 }); },
      close: () => droplet(N.B4, 0, { gain: 0.012, length: 0.9, echo: 0.4 }),
      send: () => { together(droplet, [N.A4, N.E5, N.B5], 0, { gain: 0.012, length: 1.5, echo: 0.55 }); drone(N.D3, 0, { gain: 0.007, length: 1.8 }); },
      done: () => { drone(N.D3, 0, { gain: 0.009, length: 2.4 }); together(droplet, fresh([[N.D5, N.A5, N.E6], [N.E5, N.B5, N.Fs5], [N.A4, N.D5, N.Gs5]], "index-done"), 0.04, { gain: 0.011, length: 2, echo: 0.5 }); },
      remove: () => { droplet(N.A4, 0, { gain: 0.013, length: 0.7, glide: 1.06, echo: 0.3 }); wind(0.06, { from: 1000, to: 260, gain: 0.006, length: 0.55 }); },
      key: () => droplet(N.E6 * (1 + (Math.random() - 0.5) * 0.04), 0, { gain: 0.003, length: 0.15, echo: 0 }),
      hover: () => droplet([N.Cs6, N.E6, N.Gs5][Math.floor(Math.random() * 3)], 0, { gain: 0.003, length: 0.6, echo: 0.4 }),
    },
    // Observatory: the night sky. Very wide and slow: faint stars over a deep, quiet drone.
    observatory: {
      tap: (k, v) => glass(at([N.E5, N.B5, N.A5, N.Fs5], v), 0, { gain: 0.0095, length: 1.6, attack: 0.1, sparkle: 0.2, warmth: 0.2, room: 0.85, pan: wobble() * 2 }),
      tab: (k, v) => { drone(at([N.D3, N.A2], v), 0, { gain: 0.007, length: 1.3 }); glass(at([N.B5, N.E5, N.Gs5], v), 0.04, { gain: 0.012, length: 1.8, attack: 0.12, room: 0.85 }); },
      open: () => { drone(N.D3, 0, { gain: 0.011, length: 2.6 }); wind(0, { from: 250, to: 1200, gain: 0.008, length: 1.2 }); bloom([N.A4, N.E5, N.B5], 0.18, { gain: 0.012, length: 2.2, attack: 0.18, room: 0.9 }); twinkle(N.Cs6, 0.7, { gain: 0.003, pan: wobble() * 4 }); },
      close: () => { wind(0, { from: 1200, to: 250, gain: 0.007, length: 0.9 }); glass(N.B4, 0.05, { gain: 0.012, length: 1.6, attack: 0.12, room: 0.9 }); },
      done: () => { drone(N.D3, 0, { gain: 0.011, length: 3.2 }); bloom(fresh(OPEN, "observatory-done"), 0.12, { gain: 0.012, length: 2.6, attack: 0.16, echo: 0.4, room: 0.9 }); twinkle(N.E6, 0.8, { gain: 0.003, pan: -0.6 }); twinkle(N.Gs5, 1.3, { gain: 0.003, pan: 0.6 }); },
      hover: () => twinkle([N.Gs5, N.Cs6, N.E6][Math.floor(Math.random() * 3)], 0, { gain: 0.003, pan: wobble() * 3 }),
    },
    // Lossless audio: the studio. A glass Rhodes, warm and swaying, in open fourths.
    lossless: {
      tap: (k, v) => rhodes(at([N.D4, N.A3, N.E4, N.B3], v), 0, { gain: 0.015, length: 0.6, echo: 0.1, pan: wobble() }),
      tab: (k, v) => rhodes(at([N.E5, N.B4, N.A4], v), 0, { gain: 0.013, length: 0.9 }),
      open: () => together(rhodes, [N.B3, N.E4, N.A4, N.D5], 0.02, { gain: 0.012, length: 1.5, echo: 0.25 }),
      close: () => together(rhodes, [N.A3, N.D4], 0, { gain: 0.012, length: 0.9 }),
      on: () => { pad([N.D3, N.A3], 0, { gain: 0.007, length: 1.2 }); rhodes(N.E5, 0.08, { gain: 0.013, length: 1.1 }); },
      off: () => rhodes(N.B3, 0, { gain: 0.012, length: 0.8 }),
      send: () => together(rhodes, [N.D4, N.A4, N.E5], 0.02, { gain: 0.012, length: 1.3, echo: 0.35 }),
      done: () => { pad([N.D3, N.A3], 0, { gain: 0.007, length: 2.2 }); together(rhodes, [N.Fs4, N.B4, N.E5, N.A5], 0.05, { gain: 0.011, length: 1.9, echo: 0.3 }); },
      hover: () => rhodes([N.E5, N.A5, N.B5][Math.floor(Math.random() * 3)], 0, { gain: 0.003, length: 0.6 }),
    },
    // Visualizer: light and data. Glints of glass that catch the light and ripple across.
    visualizer: {
      tap: (k, v) => glint(at([N.E5, N.B5, N.Fs5, N.A5], v), 0, { gain: 0.011, length: 0.7, echo: 0.2, pan: wobble() * 2 }),
      tab: (k, v) => { wind(0, { from: 900, to: 1500, gain: 0.004, length: 0.3 }); glint(at([N.Gs5, N.Cs6, N.E5], v), 0.03, { gain: 0.011, length: 0.9, echo: 0.3 }); },
      open: () => { bloom([N.B4, N.Fs5, N.Cs6], 0.02, { gain: 0.012, length: 1.4, attack: 0.07, sparkle: 1, warmth: 0, echo: 0.35 }); maybeTwinkle(0.4, 0.6); },
    },
    // Quests (in Nova Agent): small steps of the day. A kalimba made of ice.
    quests: {
      tap: (k, v) => ice(at([N.E5, N.B4, N.A5, N.Fs5], v), 0, { gain: 0.013, length: 0.7, pan: wobble() }),
      tab: (k, v) => ice(at([N.B5, N.Gs5, N.E5], v), 0, { gain: 0.013, length: 0.9 }),
      done: () => { together(ice, fresh([[N.A4, N.E5, N.B5], [N.B4, N.E5, N.A5], [N.D5, N.A5, N.E6]], "quests-done"), 0.02, { gain: 0.013, length: 1.7, echo: 0.3 }); drone(N.D3, 0, { gain: 0.009, length: 2 }); maybeTwinkle(0.6, 0.5); },
      check: () => together(ice, [N.Fs5, N.B5], 0, { gain: 0.012, length: 1.0, echo: 0.2 }),
      remove: () => ice(N.E4, 0, { gain: 0.015, length: 0.7 }),
    },
  };

  // Which panel a page, a link or a button belongs to
  function themeFromPath(p) {
    p = String(p || "");
    if (/^pane:quests|#quests/.test(p)) return "quests";
    if (/^pane:/.test(p)) return "agent";
    if (/\/notes(\/|$)/.test(p)) return "notes";
    if (/\/calendar(\/|$)/.test(p)) return "calendar";
    if (/\/(portal|admin)(\/|$)/.test(p)) return "portal";
    if (/\/(app\/memory|index)(\/|$)/.test(p)) return "index";
    if (/\/observatory(\/|$)/.test(p)) return "observatory";
    if (/\/lossless(\/|$)/.test(p)) return "lossless";
    if (/\/visuali[sz]er|\/agent\/page/.test(p)) return "visualizer";
    return "agent";
  }
  const PAGE_THEME = themeFromPath(location.pathname);
  function themeOf(el) {
    if (!el || !el.closest) return PAGE_THEME;
    const marked = el.closest("[data-sfx-theme]");
    if (marked) return marked.dataset.sfxTheme;
    // A button that opens a panel sounds like that panel
    const opener = el.closest("a.suite-app, [data-tab], [data-open]");
    if (opener) return themeFromPath(opener.dataset.tab || opener.dataset.open || (opener.dataset.pane ? "pane:" + opener.dataset.pane : "") || opener.getAttribute("href"));
    return PAGE_THEME;
  }
  // A small number from what a button is called, so each one keeps its own note
  function variantOf(el) {
    if (!el || !el.getAttribute) return 0;
    const name = el.id || el.getAttribute("aria-label") || el.title || (el.textContent || "").trim().slice(0, 40) || String(el.className);
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return h % 7;
  }

  const EXTRAS = new Set(["scroll", "key", "slide", "lift", "nudge", "place", "hover", "sheet", "swish", "felt", "shimmer", "unfold"]);
  // The least time between two of the same (scrubbing a scrollbar: an occasional soft tone, never a run)
  const GAPS = { scroll: 260, key: 35, slide: 70, nudge: 60, hover: 120, scrub: 1100, sheet: 4000, swish: 900, felt: 400, shimmer: 6000, unfold: 5000 };
  // The gentle extras keep apart from each other too, and there's a cap on how many play in a
  // minute (typing, sliders and nudges count a quarter each): calm, never chatty
  const SOFT = new Set(["sheet", "swish", "felt", "shimmer", "unfold"]);
  const SOFT_GAP = 350;
  const PER_MINUTE = 24;
  const extraLog = [];
  let lastSoft = 0;
  function allowExtra(name) {
    const now = performance.now();
    while (extraLog.length && now - extraLog[0].at > 60000) extraLog.shift();
    if (SOFT.has(name) && now - lastSoft < SOFT_GAP) return false;
    const w = name === "key" || name === "slide" || name === "nudge" ? 0.25 : 1;
    if (extraLog.reduce((a, e) => a + e.w, 0) + w > PER_MINUTE) return false;
    extraLog.push({ at: now, w });
    if (SOFT.has(name)) lastSoft = now;
    return true;
  }
  const lastOf = {};
  const SMALL = new Set(["tap", "tab", "menu", "pick", "check", "uncheck", "nav"]);
  let lastSmall = 0;
  const lastVariant = {};
  let busy = 0;
  let busyAt = 0;
  function play(name, arg, el, themeName) {
    if (!SOUNDS[name]) return;
    const extra = EXTRAS.has(name);
    if (extra ? !extraEnabled() : !enabled()) return;
    const now = performance.now();
    if (extra) {
      // Each extra keeps to its own pace, so it never turns into noise
      if (now - (lastOf[name] ?? -1e9) < (GAPS[name] || 45)) return;
      lastOf[name] = now;
      // Before the first real press, browsers keep sound off: don't wake it for these
      if (!ctx && name !== "lift" && name !== "place") return;
      if (!allowExtra(name)) return;
    } else {
      // Never a pile-up of sounds from one press
      if (now - last < 45) return;
      if (GAPS[name] && now - (lastOf[name] ?? -1e9) < GAPS[name]) return;
      if (GAPS[name]) lastOf[name] = now;
      // Calm, not chatty: the small sounds (taps, tabs, menus…) keep well apart, and the same
      // one doesn't come straight back
      if (SMALL.has(name)) {
        if (now - lastSmall < 380 || now - (lastOf[name] ?? -1e9) < 1100) return;
        lastSmall = now;
        lastOf[name] = now;
      }
      last = now;
    }
    try {
      if (!ready()) return;
      const theme = THEMES[themeName || themeOf(el)] || {};
      // Never the same note twice running: each play moves to another of the button's notes
      let v = variantOf(el) + Math.floor(Math.random() * 7);
      if (v % 7 === lastVariant[name]) v += 1 + Math.floor(Math.random() * 3);
      lastVariant[name] = v % 7;
      // The more sounds in quick succession, the softer they get (down to a third); a pause
      // of a couple of seconds brings them back
      busy = Math.max(0, busy - (now - busyAt) / 2000) + (extra ? 0.15 : 1);
      busyAt = now;
      level = Math.max(0.33, 1 - Math.max(0, busy - 2) * 0.12) * (0.92 + Math.random() * 0.08);
      jitter = 1 + (Math.random() - 0.5) * 0.008; // about a tenth of a semitone either way
      (theme[name] || SOUNDS[name])(typeof arg === "number" ? arg : undefined, v);
    } catch (err) {}
    level = 1;
    jitter = 1;
  }

  // Work out which sound a press should make
  const words = (el) => `${el.getAttribute("aria-label") || ""} ${el.title || ""} ${el.textContent || ""} ${el.className || ""} ${el.id || ""}`.toLowerCase();
  function soundFor(el) {
    const chosen = el.closest("[data-sfx]");
    if (chosen) return chosen.dataset.sfx;
    const ticked = el.checked || el.getAttribute("aria-checked") === "true";
    if (el.matches('[role="switch"], .switch input, .option-switch input')) return ticked ? "on" : "off";
    if (el.matches('input[type="checkbox"], input[type="radio"]')) return ticked ? "check" : "uncheck";
    if (el.matches('[role="tab"], .tab, .seg button, .chips .chip, [role="menuitemradio"], [data-tab]')) return "tab";
    if (el.matches('[role="menuitem"], [role="option"]')) return "menu";
    if (el.matches("summary")) return el.parentElement && el.parentElement.open ? "close" : "open";
    const w = words(el);
    if (/\b(delete|remove|clear|discard|trash|unblock)\b|×|✕|card-delete/.test(w) && !/close/.test(w)) return "remove";
    if (/\bclose\b|cancel|dismiss|back\b/.test(w)) return "close";
    if (el.getAttribute("aria-haspopup") || /\bopen\b|menu|more|options|settings|suite|brand/.test(w)) return "open";
    if (/\b(done|finish|complete|✓|mark done|session done)\b/.test(w)) return "done";
    if (el.type === "submit" || /\b(send|save|add|plan|create|start|▶|sign in|book|export|copy)\b|primary|go\b/.test(w)) return "send";
    // A link to somewhere else (not a button made from a link)
    if (el.matches("a[href]") && !el.matches('[role="button"], .btn, .chip, .suite-app') && !/^#|^javascript:/.test(el.getAttribute("href"))) return "nav";
    return "tap";
  }

  // Every press, anywhere (switches make their sound when they change, so they say on or off)
  // Which way a tab moves: from the one chosen now to the one pressed (−1 left, 1 right)
  function tabDirection(el) {
    const group = el.closest('[role="tablist"], .tabs, .seg, .chips, nav, header, footer') || el.parentElement;
    if (!group) return Math.random() < 0.5 ? -1 : 1;
    const was = Array.from(group.querySelectorAll('[aria-selected="true"], [aria-pressed="true"], [aria-current="page"], [aria-current="true"], .active, .on')).find((x) => x !== el && !x.contains(el) && !el.contains(x));
    if (!was) return Math.random() < 0.5 ? -1 : 1;
    const a = was.getBoundingClientRect(), b = el.getBoundingClientRect();
    return b.left + b.width / 2 < a.left + a.width / 2 ? -1 : 1;
  }
  document.addEventListener(
    "click",
    (e) => {
      const el = e.target.closest('button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="option"], summary, .chip, .tab, .theme-swatch');
      if (!el || el.disabled || el.matches('input[type="checkbox"], input[type="radio"]')) return;
      const sound = soundFor(el);
      play(sound, undefined, el);
      // The gentle extras: a soft brush that slides the way the tab moved
      if (sound === "tab" && extraEnabled()) play("swish", tabDirection(el), el);
    },
    true
  );
  document.addEventListener(
    "change",
    (e) => {
      const el = e.target;
      if (el.matches && el.matches('input[type="checkbox"], input[type="radio"]')) {
        const sound = soundFor(el);
        play(sound, undefined, el);
        // The gentle extras: a felt touch under a switch or tick box
        if (sound !== "none" && el.type === "checkbox") play("felt", el.checked ? 1 : 0, el);
      } else if (el.matches && el.matches("select")) play("pick", undefined, el);
    },
    true
  );

  // ---- Scrollbars: taking hold of one, dragging it, letting go ----
  let grabbed = null;
  document.addEventListener(
    "pointerdown",
    (e) => {
      const el = e.target === document.documentElement ? document.scrollingElement || e.target : e.target;
      if (!el || !el.getBoundingClientRect || e.button !== 0) return;
      const r = el.getBoundingClientRect();
      // On its scrollbar: past the content's width (or height), inside the box
      const onBar = (el.scrollHeight > el.clientHeight && e.clientX > r.left + el.clientLeft + el.clientWidth && e.clientX <= r.right) ||
        (el.scrollWidth > el.clientWidth && e.clientY > r.top + el.clientTop + el.clientHeight && e.clientY <= r.bottom);
      if (!onBar) return;
      grabbed = el;
      play("grab", undefined, el);
    },
    true
  );
  const letGo = () => { if (grabbed) { play("release", undefined, grabbed); grabbed = null; } };
  addEventListener("pointerup", letGo, true);
  addEventListener("pointercancel", letGo, true);
  document.addEventListener(
    "scroll",
    (e) => {
      if (!grabbed) return;
      const el = e.target === document ? document.scrollingElement : e.target;
      if (el !== grabbed) return;
      const room = el.scrollHeight - el.clientHeight;
      play("scrub", room > 0 ? el.scrollTop / room : 0.5, el);
    },
    { capture: true, passive: true }
  );

  // ---- Scrolling: a soft solar-wind whisper that follows the scrolling ----
  // Not a sound per step: one soft, continuous texture of warm filtered noise that only comes in
  // once scrolling has gone on for a moment, swells gently with the speed, and fades away when
  // the scrolling stops. Each panel tints it (Notes papery, Portal and the night sky deeper),
  // and every run is a little different. Dragging a scrollbar's thumb makes it a touch fuller.
  const TEXTURE = { notes: [1100, 1], calendar: [650, 0.8], portal: [420, 0.7], observatory: [360, 0.7], index: [700, 0.8], lossless: [520, 0.8] };
  const VELVET = 0.016; // its level at full speed (before the overall volume): barely there
  function velvetVoice(kind, theme, t) {
    const [centre, q] = TEXTURE[theme] || [560, 0.8];
    const n = noise();
    n.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = vary(centre * (kind === "drag" ? 0.8 : 1), 0.1);
    bp.Q.value = vary(q, 0.2);
    const lp = lowpass(1500);
    const amp = ctx.createGain();
    amp.gain.value = 0;
    const out = place((Math.random() - 0.5) * 0.4, { room: 0.35 });
    n.connect(bp).connect(lp).connect(amp).connect(out);
    n.start(t, Math.random() * 1.5);
    return { n, bp, lp, amp, out, centre: bp.frequency.value, full: kind === "drag" ? 1.25 : 1, fed: 0 };
  }
  function velvetLevel(v, k, t) {
    v.amp.gain.setTargetAtTime(k * VELVET * v.full * level, t, 0.18);
    v.bp.frequency.setTargetAtTime(v.centre * (0.92 + 0.2 * k), t, 0.35);
  }
  function velvetFade(v, t) {
    v.amp.gain.setTargetAtTime(0, t, 0.22);
    v.n.stop(t + 1.6);
    tidy(v.n, [v.n, v.bp, v.lp, v.amp, v.out]);
  }
  let velvet = null;
  let velvetSince = 0;
  let velvetLast = 0;
  let velvetIdle = null;
  function feelScroll(speed, el, kind) {
    if (!ctx || !extraEnabled()) return;
    const now = performance.now();
    if (now - velvetLast > 250) velvetSince = now; // a new run of scrolling
    velvetLast = now;
    if (now - velvetSince < 300) return; // only sustained scrolling, never a flick's first moment
    try {
      if (!velvet) {
        if (!allowExtra("scroll")) return; // one run counts as one extra sound
        ready();
        level = 1;
        velvet = velvetVoice(kind, themeOf(el), ctx.currentTime);
      }
      if (now - velvet.fed > 60) {
        velvet.fed = now;
        velvetLevel(velvet, Math.pow(Math.min(1, speed / 2.5), 0.7), ctx.currentTime);
      }
    } catch (err) {
      return;
    }
    clearTimeout(velvetIdle);
    velvetIdle = setTimeout(() => {
      if (velvet) { try { velvetFade(velvet, ctx.currentTime); } catch (err) {} velvet = null; }
    }, 160);
  }

  // ---- The extras, found by themselves ----
  // Scrolling anywhere (the page or anything inside it): the velvet texture, fuller the faster
  const scrolled = new WeakMap();
  document.addEventListener(
    "scroll",
    (e) => {
      const el = e.target === document ? document.scrollingElement || document.documentElement : e.target;
      if (!el || typeof el.scrollTop !== "number") return;
      const pos = el.scrollTop + el.scrollLeft;
      const was = scrolled.get(el);
      scrolled.set(el, { pos, at: performance.now() });
      if (!was) return;
      const speed = Math.abs(pos - was.pos) / Math.max(16, performance.now() - was.at); // px per ms
      if (speed > 0.05) feelScroll(speed, el, grabbed === el ? "drag" : "scroll");
    },
    { capture: true, passive: true }
  );
  // Arriving on a sheet, dialog or menu with the mouse: soft fabric drifting by (once per sheet)
  let onSheet = null;
  document.addEventListener(
    "pointerover",
    (e) => {
      if (e.pointerType !== "mouse" || !e.target.closest) return;
      const el = e.target.closest('[role="dialog"], dialog[open], .sheet, .modal, .drawer, [role="menu"], [data-sheet]');
      if (!el || el === onSheet) return;
      onSheet = el;
      play("sheet", undefined, el);
    },
    true
  );
  document.addEventListener("pointerout", (e) => { if (onSheet && !onSheet.contains(e.relatedTarget)) onSheet = null; }, true);
  // The theme changing: a gentle shimmer
  window.addEventListener("novathemechange", () => play("shimmer"));
  // (and when the look for all of Nova Agent changes to another theme: look.js)
  const lookOf = (d) => `${(d && d.theme) || ""}|${d && d.planet ? 1 : 0}`;
  let lookWas = null;
  try { lookWas = lookOf(JSON.parse(localStorage.getItem("nova-look") || "{}")); } catch (err) {}
  window.addEventListener("novalookchange", (e) => {
    const now = lookOf(e.detail);
    if (now !== lookWas) play("shimmer");
    lookWas = now;
  });
  // A panel opening (a panel's page loading in its frame, just after a press): a warm unfolding
  let pressedAt = -1e9;
  const pressed = () => (pressedAt = performance.now());
  document.addEventListener("pointerdown", pressed, true);
  document.addEventListener("keydown", pressed, true);
  document.addEventListener(
    "load",
    (e) => {
      const f = e.target;
      if (!f || f.tagName !== "IFRAME" || performance.now() - pressedAt > 2500 || !f.getClientRects().length) return;
      let path = "";
      try { path = new URL(f.src, location.href).pathname; } catch (err) {}
      play("unfold", undefined, f, themeFromPath(path));
    },
    true
  );
  // Typing in a box: one tiny touch per key (not for shortcuts or held keys)
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      const typing = t && (t.isContentEditable || (t.matches && t.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"])')));
      if (typing && (e.key.length === 1 || e.key === "Backspace" || e.key === "Enter")) play("key", undefined, t);
    },
    true
  );
  // Sliders: the tone follows where it is
  document.addEventListener(
    "input",
    (e) => {
      const r = e.target;
      if (!r.matches || !r.matches('input[type="range"]')) return;
      const min = Number(r.min) || 0, max = Number(r.max) || 100;
      play("slide", (Number(r.value) - min) / (max - min || 1), r);
    },
    true
  );
  // Dragging things (anything the browser drags; Calendar's note cards call lift/nudge/place itself)
  document.addEventListener("dragstart", (e) => play("lift", undefined, e.target), true);
  document.addEventListener("drop", (e) => play("place", undefined, e.target), true);
  // Hovering with a mouse over a tile or card: one faint shimmer as you arrive on it
  let hovered = null;
  document.addEventListener(
    "pointerover",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const el = e.target.closest && e.target.closest('.suite-app, .tg-items [data-tab], .tile, .card, .stat, .note-item, [data-hover-sfx]');
      if (!el || el === hovered) return;
      hovered = el;
      play("hover", undefined, el);
    },
    true
  );
  document.addEventListener("pointerout", (e) => { if (hovered && !hovered.contains(e.relatedTarget)) hovered = null; }, true);

  // The ambient music lives in Nova Agent's main page (ambient.js). A press inside a panel
  // counts as a press there too, so music that was on last time can start again from here.
  document.addEventListener(
    "pointerdown",
    () => {
      try {
        if (window.top !== window && window.top.NovaAmbient && window.top.NovaAmbient.nudge) window.top.NovaAmbient.nudge();
      } catch (err) {} // a page from somewhere else: not ours to nudge
    },
    true
  );

  // play(name) from a panel's own code sounds like that panel; play(name, undefined, element)
  // like the element's panel (and with that element's own note)
  // ---- Offline checks (scripts/audio-levels.mjs, test/audio-levels.spec.ts) ----
  // Render one sound without a speaker and measure it: peak and loudness in dBFS. "velvet" is
  // the scrolling texture, fed a run of scroll speeds (px per ms, one every 60 ms).
  async function render(name, o = {}) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const rate = o.rate || 44100;
    const seconds = o.seconds || 4;
    const octx = new OAC(2, Math.ceil(rate * seconds), rate);
    const saved = [ctx, dry, wet, echo, noiseBuf];
    ctx = octx;
    noiseBuf = null;
    try {
      desk();
      level = 1;
      jitter = 1 + (Math.random() - 0.5) * 0.008;
      if (name === "velvet") {
        const speeds = o.profile || [0.6, 1, 1.6, 2.4, 3, 3, 2.6, 2, 1.4, 1, 0.8, 0.6, 1.2, 2, 3.2, 3.6, 3, 2, 1, 0.5];
        const v = velvetVoice(o.kind || "scroll", o.theme, 0.05);
        speeds.forEach((s, i) => velvetLevel(v, Math.pow(Math.min(1, s / 2.5), 0.7), 0.05 + i * 0.06));
        velvetFade(v, 0.05 + speeds.length * 0.06 + 0.16);
      } else {
        const theme = THEMES[o.theme] || {};
        (theme[name] || SOUNDS[name])(typeof o.arg === "number" ? o.arg : undefined, o.variant || 0);
      }
    } finally {
      [ctx, dry, wet, echo, noiseBuf] = saved;
      level = 1;
      jitter = 1;
    }
    const buf = await octx.startRendering();
    let peak = 0;
    let loud = 0;
    const win = Math.floor(rate * 0.1);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let i = 0, w = 0, n = 0; i < L.length; i++) {
      peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
      w += (L[i] * L[i] + R[i] * R[i]) / 2;
      if (++n === win) { loud = Math.max(loud, w / n); w = 0; n = 0; }
    }
    const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
    return { name, theme: o.theme || "agent", peakDb: db(peak), loudestDb: db(Math.sqrt(loud)), clipped: peak >= 1 };
  }
  const names = () => ({ sounds: Object.keys(SOUNDS), extras: Array.from(EXTRAS), soft: Array.from(SOFT), themes: Object.fromEntries(Object.entries(THEMES).map(([k, v]) => [k, Object.keys(v)])) });

  window.NovaSfx = { play, enabled, setEnabled, toggle: () => setEnabled(!enabled()), extraEnabled, setExtraEnabled, toggleExtra: () => setExtraEnabled(!extraEnabled()), _render: render, _names: names };
})();
