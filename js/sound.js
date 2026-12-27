// All sound is synthesised, so there are no audio files to load.
'use strict';

Z.sound = (() => {
  let ctx = null, master = null, noiseBuffer = null;
  let muted = false, timer = 0, step = 0, nextTime = 0, song = null;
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
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(squash).connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function tone(from, to, len, vol, type = 'square', time = ctx.currentTime) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, time + len);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + len);
    osc.connect(gain).connect(master);
    osc.start(time);
    osc.stop(time + len + 0.02);
  }
  function noise(len, vol, from, to = from, time = ctx.currentTime, type = 'lowpass') {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noiseBuffer;
    filter.type = type;
    filter.frequency.setValueAtTime(from, time);
    filter.frequency.exponentialRampToValueAtTime(to, time + len);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + len);
    src.connect(filter).connect(gain).connect(master);
    src.start(time, Math.random() * 0.3);
    src.stop(time + len);
  }
  const notes = (list, gap, len, vol, type) => list.forEach((m, i) => tone(freq(m), freq(m), len, vol, type, ctx.currentTime + i * gap));

  const FX = {
    shot: () => tone(1100, 420, 0.05, 0.018),
    ping: () => tone(2100, 1500, 0.04, 0.03, 'triangle'),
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
    if (!live() || muted) return;
    if (ctx.currentTime - (last[name] ?? -1) < 0.045) return;
    last[name] = ctx.currentTime;
    FX[name]();
  }

  // ---- Music: a driving 4-bar minor loop in sixteenths ----------------------
  const BARS = [0, 0, -4, -2];
  const ARP = [0, 7, 12, 15, 12, 7, 15, 19];
  function schedule() {
    if (!live() || !song) return;
    const beat = 60 / song.bpm / 4;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.25) {
      const s = step % 16, bar = BARS[(step >> 4) % 4], root = song.root + bar;
      if (s % 2 === 0 || s === 11) tone(freq(root - 12), freq(root - 12), 0.13, 0.085, 'sawtooth', nextTime);
      if (s % 8 === 0 || s === 6) tone(130, 40, 0.14, 0.3, 'sine', nextTime);
      if (s % 8 === 4) noise(0.12, 0.09, 2400, 900, nextTime, 'bandpass');
      if (s % 2 === 1) noise(0.03, 0.025, 7000, 7000, nextTime, 'highpass');
      const busy = song.boss || (step >> 6) % 2 === 1;
      if (busy || s % 4 === 0) tone(freq(root + 12 + ARP[(s >> (busy ? 0 : 1)) % 8]), freq(root + 12 + ARP[(s >> (busy ? 0 : 1)) % 8]), 0.1, 0.022, 'square', nextTime);
      nextTime += beat;
      step++;
    }
  }

  return {
    unlock, play,
    music(root, boss = false) {
      clearInterval(timer);
      song = root ? { root, boss, bpm: boss ? 146 : 128 } : null;
      step = 0;
      if (song) timer = setInterval(schedule, 60);
    },
    suspend() { if (live()) ctx.suspend().catch(() => {}); },
    setMuted(value) {
      muted = value;
      if (master) master.gain.setValueAtTime(muted ? 0 : 0.8, ctx.currentTime);
    },
  };
})();
