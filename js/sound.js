// All sound is synthesised, so there are no audio files to load. The tunes are in music.js.
'use strict';

Z.sound = (() => {
  // Effects and music each have a volume of their own, so either can be switched off.
  let ctx = null, effects = null, tunes = null, noiseBuffer = null;
  const on = { effects: true, music: true };
  let timer = 0, step = 0, nextTime = 0, song = null;
  const last = {};
  const freq = midi => 440 * 2 ** ((midi - 69) / 12);
  const live = () => ctx && ctx.state === 'running';

  // Browsers only allow audio after a tap or key press, so call this from one.
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch { return; }
      const squash = ctx.createDynamicsCompressor();
      squash.connect(ctx.destination);
      effects = ctx.createGain();
      tunes = ctx.createGain();
      effects.gain.value = on.effects ? 0.8 : 0;
      tunes.gain.value = on.music ? 0.8 : 0;
      effects.connect(squash);
      tunes.connect(squash);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function tone(from, to, len, vol, type = 'square', time = ctx.currentTime, out = effects) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, time + len);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + len);
    osc.connect(gain).connect(out);
    osc.start(time);
    osc.stop(time + len + 0.02);
  }
  function noise(len, vol, from, to = from, time = ctx.currentTime, type = 'lowpass', out = effects) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noiseBuffer;
    filter.type = type;
    filter.frequency.setValueAtTime(from, time);
    filter.frequency.exponentialRampToValueAtTime(to, time + len);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + len);
    src.connect(filter).connect(gain).connect(out);
    src.start(time, Math.random() * 0.3);
    src.stop(time + len);
  }
  const notes = (list, gap, len, vol, type) => list.forEach((m, i) => tone(freq(m), freq(m), len, vol, type, ctx.currentTime + i * gap));

  const FX = {
    shot: () => tone(1100, 420, 0.05, 0.018),
    ping: () => tone(2100, 1500, 0.04, 0.03, 'triangle'),
    zap: () => { tone(1900, 300, 0.07, 0.05, 'sawtooth'); noise(0.08, 0.08, 5000, 2500); },
    boom: () => { noise(0.3, 0.22, 1800, 200); tone(150, 45, 0.22, 0.14, 'triangle'); },
    splash: () => { noise(0.45, 0.22, 900, 2600); },
    bigboom: () => { noise(0.9, 0.5, 1500, 90); tone(110, 28, 0.7, 0.35, 'triangle'); },
    hurt: () => { noise(0.14, 0.25, 2600, 600); tone(230, 80, 0.16, 0.12); },
    rock: () => { noise(0.35, 0.45, 700, 120); tone(90, 40, 0.3, 0.3, 'triangle'); },
    pickup: () => notes([76, 83, 88], 0.06, 0.12, 0.07),
    credit: () => tone(1568, 1568, 0.06, 0.03, 'triangle'),
    dive: () => { tone(620, 240, 0.22, 0.05, 'triangle'); noise(0.25, 0.06, 1600, 500); },
    climb: () => { tone(240, 620, 0.22, 0.05, 'triangle'); noise(0.25, 0.06, 500, 1600); },
    missile: () => noise(0.25, 0.08, 900, 3200),
    charge: () => tone(180, 900, 0.8, 0.05, 'sawtooth'),
    beam: () => { tone(140, 110, 0.7, 0.1, 'sawtooth'); noise(0.6, 0.08, 3000, 1500); },
    laser: () => { tone(95, 60, 1.25, 0.3, 'sawtooth'); tone(1400, 500, 1.1, 0.05, 'sawtooth'); noise(1.2, 0.25, 5000, 1200); },
    ready: () => notes([79, 91], 0.07, 0.12, 0.05, 'triangle'),
    bomb: () => { noise(1.3, 0.6, 3000, 60); tone(70, 25, 1.1, 0.5, 'triangle'); },
    warning: () => { for (let i = 0; i < 3; i++) tone(440, 330, 0.3, 0.09, 'sawtooth', ctx.currentTime + i * 0.42); },
    buy: () => notes([72, 79, 84], 0.05, 0.12, 0.08, 'triangle'),
    click: () => tone(700, 700, 0.03, 0.05, 'triangle'),
    win: () => notes([64, 67, 71, 76, 79, 83], 0.11, 0.3, 0.08),
    lose: () => notes([64, 60, 57, 52], 0.18, 0.35, 0.09),
  };
  // The same effect can't retrigger within a few ms: big chain reactions would clip.
  function play(name) {
    if (!live() || !on.effects) return;
    if (ctx.currentTime - (last[name] ?? -1) < 0.045) return;
    last[name] = ctx.currentTime;
    FX[name]();
  }

  // ---- Music: plays the scores in music.js ----------------------------------
  // waves: [shape, times the note, level, detune]. cut: low-pass. hold: sustains, rather than dying away.
  const INSTRUMENTS = {
    square: { waves: [['square', 1, 1, 0]] },
    sawtooth: { waves: [['sawtooth', 1, 1, 0]] },
    triangle: { waves: [['triangle', 1, 1, 0]] },
    bass: { waves: [['sawtooth', 1, 0.7, 0], ['square', 1, 0.3, 4]], cut: 750 },
    bell: { waves: [['sine', 1, 1, 0], ['sine', 2.76, 0.35, 0], ['sine', 5.4, 0.12, 0]] },
    keys: { waves: [['sine', 1, 1, 0], ['triangle', 2, 0.14, 3], ['sine', 4, 0.05, 0]] },
    wood: { waves: [['sine', 1, 1, 0], ['sine', 3.9, 0.3, 0]] },
    flute: { waves: [['triangle', 1, 1, 0], ['sine', 2, 0.15, 3]], attack: 0.04, hold: true },
    reed: { waves: [['square', 1, 0.45, -4], ['sawtooth', 1, 0.45, 5]], cut: 1700, attack: 0.015, hold: true },
    lead: { waves: [['sawtooth', 1, 0.5, -7], ['sawtooth', 1, 0.5, 7]], cut: 2600, attack: 0.015, hold: true },
    pad: { waves: [['sawtooth', 1, 0.5, -9], ['sawtooth', 1, 0.5, 9]], cut: 900, attack: 0.3, hold: true },
    horn: { waves: [['sawtooth', 1, 0.6, -5], ['sawtooth', 1.5, 0.3, 5]], cut: 480, attack: 0.18, hold: true },
  };
  function note(name, midi, time, len, vol, out, echo) {
    const { waves, cut, attack = 0, hold } = INSTRUMENTS[name], gain = ctx.createGain(), end = time + len + (hold ? 0.08 : 0);
    if (attack) {
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + Math.min(attack, len / 2));
    } else gain.gain.setValueAtTime(vol, time);
    if (hold) gain.gain.setValueAtTime(vol, time + len * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    let into = gain;
    if (cut) {
      into = ctx.createBiquadFilter();
      into.type = 'lowpass';
      into.frequency.value = cut;
      into.connect(gain);
    }
    for (const [shape, times, level, detune] of waves) {
      const osc = ctx.createOscillator(), part = ctx.createGain();
      osc.type = shape;
      osc.frequency.setValueAtTime(freq(midi) * times, time);
      osc.detune.value = detune;
      part.gain.value = level;
      osc.connect(part).connect(into);
      osc.start(time);
      osc.stop(end + 0.02);
    }
    gain.connect(out.dry);
    if (echo) {
      const send = ctx.createGain();
      send.gain.value = echo;
      gain.connect(send).connect(out.echo);
    }
  }
  const DRUMS = {
    kick: (t, out) => tone(130, 40, 0.14, 0.3, 'sine', t, out),
    stomp: (t, out) => { tone(120, 40, 0.34, 0.5, 'sine', t, out); tone(210, 70, 0.09, 0.16, 'triangle', t, out); noise(0.12, 0.22, 420, 120, t, 'lowpass', out); },
    snare: (t, out) => noise(0.12, 0.09, 2400, 900, t, 'bandpass', out),
    gate: (t, out) => { noise(0.26, 0.2, 1900, 700, t, 'bandpass', out); tone(190, 120, 0.12, 0.08, 'triangle', t, out); },
    hat: (t, out) => noise(0.03, 0.025, 7000, 7000, t, 'highpass', out),
    ride: (t, out) => noise(0.16, 0.018, 8500, 8500, t, 'highpass', out),
    shaker: (t, out) => noise(0.05, 0.022, 5200, 6500, t, 'highpass', out),
    rim: (t, out) => tone(1700, 1100, 0.035, 0.05, 'triangle', t, out),
    tom: (t, out, n) => tone(95 + n * 32, 58 + n * 20, 0.24, 0.17, 'sine', t, out),
    clank: (t, out) => { noise(0.09, 0.08, 3600, 2800, t, 'bandpass', out); tone(523, 510, 0.1, 0.018, 'square', t, out); tone(741, 730, 0.08, 0.014, 'square', t, out); },
  };
  const CHORDS = { m: [0, 3, 7], M: [0, 4, 7] };

  // Each song gets its own output, so it can be faded out while the next one starts.
  function wire(s, beat) {
    const dry = ctx.createGain(), echo = ctx.createDelay(1), again = ctx.createGain();
    dry.gain.value = s.gain;
    echo.delayTime.value = beat * 3;
    again.gain.value = 0.38;
    echo.connect(again).connect(echo);
    echo.connect(dry);
    dry.connect(tunes);
    s.out = { dry, echo, again };
    // Where each melody's notes start.
    s.lines = {};
    for (const [key, part] of Object.entries(s.parts)) {
      if (!part.line) continue;
      const at = new Map();
      let total = 0;
      for (const word of part.line.split(' ')) {
        const [n, len] = word.split('/');
        if (n !== '-') at.set(total, [Number(n), Number(len)]);
        total += Number(len);
      }
      s.lines[key] = { at, total };
    }
  }
  function hush({ out }) {
    if (!out || !ctx) return;
    out.dry.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    setTimeout(() => { for (const node of Object.values(out)) node.disconnect(); }, 900);
  }

  function playStep(s, n, time, beat) {
    const bar = Math.floor(n / 16), form = s.fight ? s.boss : s.form;
    const [shift, kind] = s.chords[bar % s.chords.length], chord = CHORDS[kind];
    const pitch = i => chord[i % 3] + 12 * Math.floor(i / 3);
    for (const key of form[Math.floor(bar / s.chords.length) % form.length]) {
      const part = s.parts[key];
      if (part.line) {
        const { at, total } = s.lines[key], found = at.get(n % total);
        if (found) note(part.inst, s.root + part.up + found[0], time, found[1] * beat * 0.92, part.vol, s.out, part.echo);
        continue;
      }
      const mark = part.play[n % part.play.length];
      if (mark === '.') continue;
      const value = parseInt(mark, 36);
      if (part.drum) { DRUMS[part.drum](time, s.out.dry, value); continue; }
      const base = s.root + part.up + (part.fixed ? 0 : shift);
      for (const add of part.triad ? chord : [part.chord ? pitch(value) : value]) note(part.inst, base + add, time, part.len, part.vol, s.out, part.echo);
    }
  }
  function schedule() {
    if (!live() || !song) return;
    const beat = 60 / song.bpm[song.fight ? 1 : 0] / 4;
    if (!song.out) wire(song, beat);
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    for (; nextTime < ctx.currentTime + 0.25; nextTime += beat) playStep(song, step++, nextTime, beat);
  }

  return {
    unlock, play,
    // Start a theme from music.js, or stop with no name. One that is already playing carries on.
    music(name, boss = false) {
      if (song && song.name === name && song.fight === boss) return;
      clearInterval(timer);
      if (song) hush(song);
      song = Z.SONGS[name] ? { ...Z.SONGS[name], name, fight: boss, out: null } : null;
      step = nextTime = 0;
      if (song) timer = setInterval(schedule, 60);
    },
    wake() { if (ctx) unlock(); },
    suspend() { if (live()) ctx.suspend().catch(() => {}); },
    // kind: 'effects' or 'music'.
    turn(kind, value) {
      on[kind] = value;
      if (ctx) (kind === 'music' ? tunes : effects).gain.setValueAtTime(value ? 0.8 : 0, ctx.currentTime);
    },
  };
})();
