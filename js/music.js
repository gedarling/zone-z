// The score: one theme per zone and one for the hangar, played by js/sound.js in sixteenth-note steps.
//
// chords  one per bar: [semitones from the root, 'm' minor or 'M' major]
// form    the arrangement: which parts play, by letter. Each entry lasts once through the chords.
// boss    the same for the boss fight, which is also faster
// gain    evens out how loud the themes are
// parts   drum: a sound in sound.js. inst: an instrument there.
//   play  a pattern that repeats, one character per step, '.' for a rest. Letters go on from 9.
//         Counts semitones above the bar's chord, or with `chord` steps up through its notes.
//   line  a melody in "semitones above the root/steps" notes, '-' for a rest
//   up    semitones to move by. len: seconds. echo: how much goes to the echo.
'use strict';

Z.SONGS = {
  // Between missions: soft keys and an easy pulse. The tune opens on the same notes as Redrock's.
  hangar: {
    root: 45, bpm: [84], gain: 0.7, chords: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M'], [0, 'm'], [-4, 'M'], [5, 'm'], [-2, 'M']],
    form: ['pe', 'pebt', 'pebthl', 'pebthrl'],
    parts: {
      p: { inst: 'pad', play: '0...............', triad: true, up: 0, len: 2.7, vol: 0.035 },
      e: { inst: 'keys', play: '0..2..4...3.....1..2..3...4...2.', chord: true, up: 12, len: 1.1, vol: 0.07, echo: 0.35 },
      b: { inst: 'triangle', play: '0.........0.7...', up: -12, len: 0.6, vol: 0.13 },
      t: { drum: 'tom', play: '0.......' }, h: { drum: 'shaker', play: '..x...x...x...x.' }, r: { drum: 'rim', play: '....x.......x..x' },
      l: {
        inst: 'flute', up: 24, vol: 0.035, echo: 0.45,
        line: '0/4 7/4 12/6 10/2 8/6 7/2 8/8 7/8 3/4 5/4 5/12 -/4 0/4 7/4 12/6 14/2 15/6 12/2 8/8 12/4 8/4 5/6 7/2 2/12 -/4',
      },
    },
  },
  // Redrock Reach: a dusty, driving chase.
  canyon: {
    root: 45, bpm: [128, 146], gain: 1, chords: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M']],
    form: ['bkshi', 'bksha'], boss: ['bksha'],
    parts: {
      b: { inst: 'sawtooth', play: '0.0.0.0.0.000.0.', up: -12, len: 0.13, vol: 0.085 },
      k: { drum: 'kick', play: 'x.....x.x.......' }, s: { drum: 'snare', play: '....x...' }, h: { drum: 'hat', play: '.x' },
      a: { inst: 'square', play: '07cfc7fj', up: 12, len: 0.1, vol: 0.022 },
      i: { inst: 'square', play: '0...c...c...f...', up: 12, len: 0.1, vol: 0.022 },
    },
  },
  // Glacier Line: glassy bells over a slow, heavy half-time beat.
  floes: {
    root: 43, bpm: [120, 140], gain: 0.58, chords: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']],
    form: ['kbat', 'kshbat', 'kshbapl', 'kshbaptl'], boss: ['KshBapl', 'KshBat'],
    parts: {
      b: { inst: 'bass', play: '0.....0.0...0...', up: -12, len: 0.26, vol: 0.2 },
      B: { inst: 'bass', play: '0.00..0.0.00.0.0', up: -12, len: 0.15, vol: 0.2 },
      k: { drum: 'kick', play: 'x.......x.x.....' }, K: { drum: 'kick', play: 'x...x...x.x.x...' },
      s: { drum: 'gate', play: '........x.......' }, h: { drum: 'hat', play: '..x...x...x.x.x.' },
      a: { inst: 'bell', play: '0.2.4.5.3.5.4.2.', chord: true, up: 24, len: 0.5, vol: 0.05, echo: 0.4 },
      t: { inst: 'bell', play: '......5.......4...3.......5.....', chord: true, up: 36, len: 0.8, vol: 0.03, echo: 0.6 },
      p: { inst: 'pad', play: '0...............', triad: true, up: 12, len: 1.9, vol: 0.03 },
      l: { inst: 'flute', up: 24, vol: 0.06, echo: 0.35, line: '7/6 5/2 3/8 3/8 0/4 2/4 3/6 5/2 7/8 5/8 2/8' },
    },
  },
  // Breakwater: "Santiana", a traditional shanty, to the tune in R. R. Terry's Shanty Book
  // (1921). A foghorn, a squeezebox and stamping feet; the boss brings a heavier stamp.
  harbor: {
    root: 47, bpm: [96, 106], gain: 0.6, chords: [[0, 'm'], [3, 'M'], [0, 'm'], [-2, 'M'], [3, 'M'], [-2, 'M'], [-4, 'M'], [0, 'm']],
    form: ['fkb', 'fkbcl', 'fkshbcl', 'fkshbplv'], boss: ['fKsBpl', 'fKshBplv'],
    parts: {
      f: { inst: 'horn', play: '0'.padEnd(128, '.'), up: -12, len: 2.2, vol: 0.13, echo: 0.3 },
      b: { inst: 'bass', play: '0.......0.....7.', up: -12, len: 0.4, vol: 0.2 },
      B: { inst: 'bass', play: '0...0...0...0.7.', up: -12, len: 0.3, vol: 0.22 },
      k: { drum: 'stomp', play: 'x.......x.......' }, K: { drum: 'stomp', play: 'x...x...x...x.x.' },
      s: { drum: 'snare', play: '....x.......x...' }, h: { drum: 'shaker', play: '..x...x...x...x.' },
      c: { inst: 'reed', play: '....0.......0...', triad: true, up: 12, len: 0.16, vol: 0.022 },
      p: { inst: 'pad', play: '0...............', triad: true, up: 0, len: 2.3, vol: 0.035 },
      l: {
        inst: 'reed', up: 12, vol: 0.1, echo: 0.2,
        line: '0/6 2/2 3/4 5/4 7/4 5/2 3/2 5/4 10/4 7/6 0/2 0/6 2/2 3/4 5/8 5/4 '
          + '7/6 3/2 5/6 2/2 3/4 2/2 0/2 -2/4 0/2 2/2 3/6 0/2 2/6 -2/2 -5/4 0/4 0/4 -5/4',
      },
    },
  },
  // Emerald Basin: drums and marimbas, one of them running in threes against the beat.
  jungle: {
    root: 42, bpm: [116, 134], gain: 0.55, chords: [[0, 'm'], [0, 'm'], [-2, 'M'], [-5, 'm']],
    form: ['kdx', 'kdxbm', 'kdxrbmn', 'kdxrbml', 'kdxrbmnl'], boss: ['KdxrBmn', 'KdxrBml'],
    parts: {
      d: { drum: 'tom', play: '0..2..1.0..2.3.1' }, x: { drum: 'shaker', play: 'x.xxx.xxx.xxx.xx' },
      k: { drum: 'kick', play: 'x..x..x...x.x...' }, K: { drum: 'kick', play: 'x..xx..xx..xx.x.' },
      r: { drum: 'rim', play: '....x.......x..x' },
      b: { inst: 'bass', play: '0..0..0...0.7...', up: -12, len: 0.2, vol: 0.2 },
      B: { inst: 'bass', play: '0.00.00.0.00.707', up: -12, len: 0.13, vol: 0.2 },
      m: { inst: 'wood', play: '0.2.3.1.4.2.', chord: true, up: 24, len: 0.22, vol: 0.09, echo: 0.15 },
      n: { inst: 'wood', play: '..4..3....5..4..', chord: true, up: 24, len: 0.26, vol: 0.07, echo: 0.3 },
      l: { inst: 'flute', up: 24, vol: 0.075, echo: 0.35, line: '-/4 7/2 10/2 12/6 10/2 7/3 5/3 3/2 5/8 -/4 5/2 7/2 10/6 5/2 7/3 10/3 14/2 7/8' },
    },
  },
  // Cloudbreak: bright and soaring, the only theme in a major key.
  clouds: {
    root: 48, bpm: [126, 142], gain: 0.8, chords: [[0, 'M'], [2, 'M'], [-3, 'm'], [-5, 'M']],
    form: ['pia', 'kbhpa', 'kcbhpal', 'kcbhpal', 'kcbhg'], boss: ['kcBhgl', 'kcBhgp'],
    parts: {
      b: { inst: 'bass', play: '0..00.0.0..00.7.', up: -12, len: 0.18, vol: 0.2 },
      B: { inst: 'bass', play: '0.c00.c00.c00.c0', up: -12, len: 0.13, vol: 0.2 },
      k: { drum: 'kick', play: 'x...' }, c: { drum: 'snare', play: '....x...' }, h: { drum: 'hat', play: '..x...xx' },
      i: { drum: 'ride', play: 'x...x.x.' },
      p: { inst: 'pad', play: '0...............', triad: true, up: 12, len: 1.85, vol: 0.035 },
      a: { inst: 'triangle', play: '0.1.2.3.4.3.2.1.', chord: true, up: 12, len: 0.2, vol: 0.06, echo: 0.35 },
      g: { inst: 'square', play: '0123432134565432', chord: true, up: 12, len: 0.1, vol: 0.02, echo: 0.3 },
      l: { inst: 'lead', up: 24, vol: 0.045, echo: 0.35, line: '7/6 4/2 7/4 12/4 9/10 7/2 6/4 12/6 11/2 9/8 7/6 9/2 11/4 14/4' },
    },
  },
  // Midnight Mile: neon and headlights, with a pumping bass and a big gated snare.
  city: {
    root: 40, bpm: [108, 128], gain: 0.8, chords: [[0, 'm'], [-4, 'M'], [5, 'm'], [-5, 'M']],
    form: ['kbh', 'kgbha', 'kgbhpl', 'kgbhpal'], boss: ['kgBhpl', 'kgBha'],
    parts: {
      b: { inst: 'bass', play: '0.c.0.c.0.c.0.cc', up: -12, len: 0.2, vol: 0.2 },
      B: { inst: 'bass', play: '00c000c000c000cc', up: -12, len: 0.12, vol: 0.2 },
      k: { drum: 'kick', play: 'x...' }, g: { drum: 'gate', play: '....x...' }, h: { drum: 'hat', play: 'x.xxx.xx' },
      p: { inst: 'pad', play: '0...............', triad: true, up: 12, len: 2.1, vol: 0.035 },
      a: { inst: 'square', play: '0.2.1.2.3.2.1.24', chord: true, up: 24, len: 0.12, vol: 0.016, echo: 0.5 },
      l: { inst: 'lead', up: 12, vol: 0.06, echo: 0.45, line: '12/3 10/3 7/6 3/4 8/3 7/3 3/10 12/3 10/3 8/6 5/4 7/6 11/2 14/4 11/4' },
    },
  },
  // Zone Z: a machine march. The second chord sits a half step up, so it never settles.
  fortress: {
    root: 41, bpm: [136, 152], gain: 0.6, chords: [[0, 'm'], [1, 'M'], [0, 'm'], [-2, 'm']],
    form: ['kbo', 'kmbo', 'kmxbop', 'kmxbol', 'kmxbal'], boss: ['KmxBol', 'KmxBal', 'KmxBop'],
    parts: {
      b: { inst: 'bass', play: '0.00.00c0.00.0c0', up: -12, len: 0.13, vol: 0.2 },
      B: { inst: 'bass', play: '0000c0000000c0c0', up: -12, len: 0.1, vol: 0.19 },
      k: { drum: 'kick', play: 'x..x..x.x..x..x.' }, K: { drum: 'kick', play: 'x.x.x..xx.x.x.xx' },
      m: { drum: 'snare', play: '....x..x.x..x.xx' }, x: { drum: 'clank', play: '..x.......x...x.' },
      o: { inst: 'reed', play: '0...1...0...3.1.', fixed: true, up: 0, len: 0.2, vol: 0.09 },
      p: { inst: 'pad', play: '0...............', triad: true, up: 0, len: 1.7, vol: 0.05 },
      a: { inst: 'square', play: '02130213', chord: true, up: 12, len: 0.08, vol: 0.022, echo: 0.2 },
      l: { inst: 'lead', up: 12, vol: 0.065, echo: 0.3, line: '12/4 13/4 12/8 13/4 8/4 5/8 12/4 15/4 13/4 12/4 10/6 13/2 17/4 13/4' },
    },
  },
};
Z.SONGS.harbor.parts.v = { ...Z.SONGS.harbor.parts.l, inst: 'flute', up: 24, vol: 0.04, echo: 0.4 }; // a whistle doubles the tune
