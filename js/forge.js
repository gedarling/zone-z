// Made-up bosses for endless mode, put together from hand-made hulls and weapon pods.
//
// Everything here is in the model's own frame: +y is the nose, and a boss flies nose
// down the screen. Pods come in matching pairs, or singly on the centre line.
'use strict';

Z.forge = (() => {
  const DARK = '#2a2f3d', STEEL = '#59627a', WHITE = '#fdf6e6';
  const both = (x, y, r) => [[x, y, r], [-x, y, r]];

  // pairs and centre: where pods can go. core: the part that opens up. y: how high up the
  // screen it holds. half: half its width. move: how it gets about, see STEER in game.js.
  // Each also has a big attack of its own, see SIGNATURE there.
  const HULLS = {
    bomber: {
      pairs: [[3.6, 0.3], [6.4, -0.8]], centre: [0, 3.7], core: [0, -0.6], y: 9.5, half: 7.6, move: 'patrol',
      circles: [[0, 3, 1.4], [0, 0, 1.7], [0, -3, 1.4], ...both(3.5, 0.2, 1.5), ...both(6.3, -0.9, 1.2)],
      build: (b, c) => b
        .wings([[1, 2.4], [7.7, -0.2], [7.7, -2.0], [1, -2.0]], 0, 0.6, c.main, { side: c.dark, inset: 0.92 })
        .wings([[4.7, 1.0], [5.3, 0.8], [5.3, -1.9], [4.7, -1.9]], 0.5, 0.9, c.mark, { side: c.dark })
        .wings([[0.4, -3.2], [3.0, -4.3], [3.0, -5.2], [0.4, -4.8]], 0, 0.5, c.light, { side: c.dark })
        .spine([[5.4, 0.3, 0.3], [3.8, 1.3, 1.1], [-2.8, 1.3, 1.1], [-5.2, 0.4, 0.5]], c.light, 0, 0.2, c.main),
    },
    wing: {
      pairs: [[3.2, 0.2], [5.8, -1.2], [8.2, -2.7]], centre: [0, 2.7], core: [0, -0.4], y: 10, half: 9.2, move: 'weave',
      circles: [[0, 1.6, 1.5], [0, -0.7, 1.6], ...both(3, 0, 1.5), ...both(5.7, -1.3, 1.4), ...both(8.1, -2.7, 1.1)],
      build: (b, c) => b
        .wings([[0, 3.8], [3.2, 1.9], [9.3, -2.0], [8.9, -3.9], [5, -2.6], [2.2, -1.8], [0, -2.6]], 0, 0.7, c.main, { side: c.dark, inset: 0.93 })
        .wings([[4.2, 0.6], [4.8, 0.2], [4.8, -2.2], [4.2, -2.0]], 0.6, 0.95, c.mark, { side: c.dark })
        .prism(8, 0.62, 0.5, 1.1, DARK, { x: 1.7, y: -1.6, side: STEEL }).prism(8, 0.62, 0.5, 1.1, DARK, { x: -1.7, y: -1.6, side: STEEL })
        .spine([[3.6, 0.1, 0.4], [1.8, 1.2, 1.0], [-1.6, 1.2, 1.0], [-2.7, 0.3, 0.4]], c.light, 0, 0.3, c.main),
    },
    twin: {
      pairs: [[4, 2.7], [4, -2.1], [7.1, -1.1]], centre: [0, 2.1], core: [0, -0.6], y: 9.5, half: 7.8, move: 'dart',
      circles: [[0, 0, 1.6], ...both(4, 3, 1.4), ...both(4, 0, 1.5), ...both(4, -3, 1.4), ...both(7, -1.1, 1)],
      build: (b, c) => {
        b.wings([[0, 1.5], [4, 1.0], [4, -1.3], [0, -1.7]], 0, 0.5, STEEL, { side: DARK, inset: 0.95 })
          .wings([[4.8, 0.7], [8.0, -0.3], [8.0, -1.9], [4.8, -1.8]], 0, 0.5, c.main, { side: c.dark, inset: 0.92 })
          .wings([[0, -3.5], [3.8, -3.7], [3.8, -4.6], [0, -4.4]], 0, 0.45, c.mark, { side: c.dark })
          .box(0, 0.6, 2.6, 4.6, 0.3, 0.9, c.main, { side: c.dark, inset: 0.92 });
        for (const x of [-4, 4]) b.spine([[5.5, 0.25, 0.4], [4.1, 1.35, 0.9], [-3.6, 1.35, 0.9], [-5.3, 0.3, 0.4]], c.light, x, 0.2, c.main);
        return b;
      },
    },
    ring: {
      pairs: [[5.1, 0], [3.6, 3.6], [3.6, -3.6]], centre: [0, 5.1], core: [0, 0], y: 8.8, half: 6.2, move: 'roll',
      circles: [[0, 0, 2.1], [0, 5.1, 1.2], [0, -5.1, 1.2], ...both(5.1, 0, 1.2), ...both(3.6, 3.6, 1.2), ...both(3.6, -3.6, 1.2), ...both(3.2, 0, 0.7)],
      build: (b, c) => {
        const at = (k, r) => { const a = (k + 0.5) / 8 * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
        b.box(0, 0, 9, 1.3, 0, 0.5, STEEL, { side: DARK, inset: 0.96 }).box(0, 0, 1.3, 9, 0, 0.5, STEEL, { side: DARK, inset: 0.96 });
        for (let k = 0; k < 8; k++) b.slab([at(k, 6.3), at(k + 1, 6.3), at(k + 1, 4.2), at(k, 4.2)], 0, 0.8, k % 2 ? c.main : c.light, { side: c.dark, inset: 0.93 });
        return b.prism(8, 2.3, 0.2, 0.95, c.main, { rot: Math.PI / 8, side: c.dark, inset: 0.9 });
      },
    },
    gunship: {
      pairs: [[2.9, 0.4], [3.4, -4.4]], centre: [0, 5.3], core: [0, -1.8], y: 8.5, half: 4.4, move: 'charge',
      circles: [[0, 5.6, 1.2], [0, 3, 1.7], [0, 0, 1.9], [0, -3, 1.9], [0, -5.3, 1.4], ...both(2.9, 0.4, 1), ...both(3.4, -4.6, 1)],
      build: (b, c) => b
        .wings([[1.4, 2.4], [4.1, 1.2], [4.1, -0.7], [1.4, -1.4]], 0, 0.55, c.main, { side: c.dark, inset: 0.92 })
        .wings([[1.4, -2.8], [4.6, -4.0], [4.6, -5.6], [1.3, -5.4]], 0, 0.55, c.main, { side: c.dark, inset: 0.92 })
        .slab([[0, 7.6], [1.4, 5.8], [2.1, 2.6], [2.1, -4.6], [1.3, -6.6], [-1.3, -6.6], [-2.1, -4.6], [-2.1, 2.6], [-1.4, 5.8]], 0, 0.9, c.light, { side: c.dark, inset: 0.88 })
        .box(0, 1.9, 2.0, 1.0, 0.85, 1.3, c.mark, { side: c.dark }).prism(8, 0.7, 0.8, 1.3, DARK, { x: 0.8, y: -5.3, side: STEEL }).prism(8, 0.7, 0.8, 1.3, DARK, { x: -0.8, y: -5.3, side: STEEL }),
    },
  };

  // What a pod can be. top: the model on its base, which says what it fires. cost: how
  // much of a sector's threat budget it uses. lone: only on the centre line.
  const PODS = {
    fan: { top: 'podFan', cost: 1 },
    cannon: { top: 'barrels', cost: 1 },
    rack: { top: 'samRack', cost: 1.25 },
    mortar: { top: 'flakBarrels', cost: 1.5, from: 2 },
    bay: { top: 'podBay', cost: 1.5, from: 2, still: true },
    lance: { top: 'emitter', cost: 2, from: 2, lone: true }, // one sweeping beam always leaves a way round
  };
  const LAST = ['spiral', 'rings', 'cross', 'star']; // what the core does once it opens

  // Hull colours for each theme, picked to stand out from the land there.
  const paint = (main, light, dark, mark) => ({ main, light, dark, mark });
  const PAINT = {
    canyon: paint('#d8382f', '#ff6b57', '#7d1b1b', '#ffd23f'),
    floes: paint('#ff8a3d', '#ffb072', '#8a3b10', '#ffe94a'),
    harbor: paint('#e0409a', '#ff86c0', '#7a1650', '#ffd23f'),
    jungle: paint('#a24bff', '#c48aff', '#43157d', '#ffd23f'),
    clouds: paint('#e0283f', '#ff6b78', '#6e1026', '#ffd23f'),
    city: paint('#ffb02e', '#ffd65a', '#8a5a08', '#ff4b3e'),
    fortress: paint('#ff6a3a', '#ff9a75', '#8a2f12', '#ffe94a'),
  };

  // A name is a word for the zone, then one for the hull that hints at how it attacks.
  const FIRST = {
    canyon: ['Jagged', 'Broken', 'Scorched', 'Dusty', 'Smouldering'],
    floes: ['Frozen', 'Bitter', 'Pale', 'Hollow', 'Shivering'],
    harbor: ['Sunken', 'Ironclad', 'Drowned', 'Rusted', 'Abyssal'],
    jungle: ['Feral', 'Silent', 'Venomous', 'Thorned', 'Lurking'],
    clouds: ['Gilded', 'Howling', 'Soaring', 'Radiant', 'Stormborn'],
    city: ['Restless', 'Burning', 'Electric', 'Neon', 'Sleepless'],
    fortress: ['Final', 'Ashen', 'Grim', 'Ruthless', 'Dread'],
  };
  const SECOND = {
    bomber: ['Goliath', 'Colossus', 'Behemoth', 'Mammoth', 'Titan', 'Thunderhead'], // carpet bombing
    wing: ['Shrike', 'Vulture', 'Condor', 'Kestrel', 'Raven', 'Scythe'], // a swoop
    twin: ['Mantis', 'Scorpion', 'Mandible', 'Vise', 'Gemini', 'Jackal'], // a pincer
    ring: ['Cyclone', 'Maelstrom', 'Vortex', 'Tempest', 'Halo', 'Corona'], // a pinwheel
    gunship: ['Juggernaut', 'Minotaur', 'Rhino', 'Halberd', 'Harpoon', 'Bull'], // a charge
  };

  // Draw up the boss for sector n. `roll` gives numbers from 0 to 1, `not` is a hull to
  // leave out, and `said` lists the name words used so far in the run, which this adds to.
  function design(n, theme, health, roll, not, said = []) {
    const pick = list => list[Math.floor(roll() * list.length)], take = list => list.splice(Math.floor(roll() * list.length), 1)[0];
    // No word comes back until the rest of its list has been used.
    const word = list => {
      const uses = w => said.filter(x => x === w).length, least = Math.min(...list.map(uses)), w = pick(list.filter(x => uses(x) === least));
      said.push(w);
      return w;
    };
    const hull = pick(Object.keys(HULLS).filter(h => h !== not)), H = HULLS[hull];
    let budget = Math.min(9, 3 + 0.7 * n);
    const slots = [...H.pairs], used = new Set(), groups = [];
    const fit = (at, count) => {
      const kinds = Object.keys(PODS).filter(k => !used.has(k) && n >= (PODS[k].from || 1) && (count === 1 || !PODS[k].lone) && PODS[k].cost * count <= budget);
      if (!kinds.length) return;
      const kind = pick(kinds);
      used.add(kind);
      budget -= PODS[kind].cost * count;
      groups.push({ kind, at: count === 1 ? [at] : [at, [-at[0], at[1]]] });
    };
    fit(take(slots), 2);
    if (roll() < 0.65) fit(H.centre, 1);
    while (slots.length && groups.flatMap(g => g.at).length < 5) fit(take(slots), 2);
    if (groups.length < 2) fit(H.centre, 1); // always more than one kind of trouble
    const pods = groups.flatMap((g, group) => g.at.map(at => ({ kind: g.kind, at, group })));
    return {
      hull, theme, name: `${word(FIRST[theme])} ${word(SECOND[hull])}`, last: pick(LAST), groups: groups.length,
      pods: pods.map(p => ({ ...p, hp: health * 0.55 / pods.length })), hp: health * 0.45,
      opens: Math.floor(pods.length / 2), // the core opens when this many pods are left
      pairUp: n >= 5 && groups.length > 2, // from here two groups fire at a time
    };
  }

  // Build the models a design needs. Only one hull is kept at a time.
  function fit(plan) {
    const m = Z.models.list, B = Z.models.builder;
    if (!m.podBase) {
      m.podBase = B().prism(8, 1.45, 0, 0.55, WHITE, { side: '#8d8577', inset: 0.88 }).prism(8, 1.0, 0.5, 0.62, DARK).done();
      m.podFan = B().prism(6, 0.72, 0.5, 1.1, '#ffd23f', { side: '#a06f08' }).box(0, 0.95, 0.32, 1.3, 0.55, 0.9, DARK)
        .slab([[0.35, 0.4], [0.65, 0.2], [1.25, 1.3], [0.95, 1.45]], 0.55, 0.9, DARK).slab([[-0.35, 0.4], [-0.65, 0.2], [-1.25, 1.3], [-0.95, 1.45]], 0.55, 0.9, DARK).done();
      m.podBay = B().box(0, 0, 2.1, 2.1, 0.5, 0.9, '#ff6a3a', { side: '#8a2f12' }).box(0, 0, 1.5, 1.5, 0.88, 0.95, '#151822', { inset: 1 })
        .box(0.45, 0, 0.2, 1.5, 0.94, 1.0, '#ffd23f', { inset: 1 }).box(-0.45, 0, 0.2, 1.5, 0.94, 1.0, '#ffd23f', { inset: 1 }).done();
      m.coreShut = B().prism(8, 1.5, 0, 0.7, STEEL, { side: DARK, inset: 0.85 }).box(0, 0, 2.3, 0.4, 0.65, 0.85, DARK).box(0, 0, 0.4, 2.3, 0.65, 0.85, DARK).done();
      m.coreOpen = B().prism(8, 1.5, 0, 0.45, DARK, { side: '#151822', inset: 0.92 }).prism(8, 1.1, 0.4, 0.9, '#ff2f6d', { side: '#8a1048', inset: 0.7 }).prism(8, 0.5, 0.85, 1.15, '#ffffff').done();
    }
    if (m.forged) Z.gl.free(m.forged);
    const b = HULLS[plan.hull].build(B(), PAINT[plan.theme]);
    m.forged = b.done();
  }

  return { HULLS, PODS, FIRST, SECOND, design, fit };
})();
