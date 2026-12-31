// Tuning lives here: weapons, shop prices, enemy stats and the zones.
'use strict';

// ---- Upgrade trees ---------------------------------------------------------
// Each tree is bought from the top down: one level of a step opens the next.
// costs[i] is the price of going from level i to level i + 1.
// A step with `options` is a fork. Both sides share its level, only the chosen one
// works, and swapping is free.
Z.TREES = [
  {
    id: 'offense', name: 'Offense',
    steps: [
      { id: 'cannon', name: 'Main cannon', costs: [1200, 2600, 4600, 7500], notes: ['Heavier rounds', 'Adds a third barrel', 'Adds a wider pair', 'Five heavy barrels'] },
      {
        id: 'rounds', costs: [1000, 2200, 4000],
        options: [
          { id: 'rapid', name: 'Rapid feed', notes: ['Guns fire 10% faster', 'Guns fire 20% faster', 'Guns fire 30% faster'] },
          { id: 'pierce', name: 'Piercing rounds', notes: ['Rounds pass through 1 target, +5% damage', 'Rounds pass through 2 targets, +10% damage', 'Rounds pass through 3 targets, +15% damage'] },
        ],
      },
      {
        id: 'drones', costs: [1900, 3800, 6200],
        options: [
          { id: 'wing', name: 'Gun drones', notes: ['Two drones that fire angled shots', 'Two drones with heavier rounds', 'Four gun drones'] },
          { id: 'missile', name: 'Missile drones', notes: ['Two drones that launch seekers', 'Two drones that reload faster', 'Two seekers from each drone'] },
        ],
      },
      {
        id: 'bomb', costs: [1000, 2400, 4200],
        options: [
          { id: 'bomb', name: 'Bomb bay', notes: ['Start with 3 bombs', 'Start with 4 bombs', 'Start with 5 bombs'] },
          { id: 'laser', name: 'Big laser', notes: ['Burns everything ahead, every 20 seconds', 'Recharges in 15 seconds', 'Recharges in 10 seconds'] },
        ],
      },
    ],
  },
  {
    id: 'defense', name: 'Defense',
    steps: [
      { id: 'armor', name: 'Armor', costs: [900, 1800, 3200, 5200], notes: ['125 armor', '150 armor', '175 armor', '200 armor'] },
      {
        id: 'hull', costs: [900, 1800, 3200],
        options: [
          { id: 'plating', name: 'Ram plating', notes: ['Rock and collisions hurt 25% less', 'Rock and collisions hurt 45% less', 'Rock and collisions hurt 60% less'] },
          { id: 'repair', name: 'Field repair', notes: ['1 armor back for every 2 kills', '1 armor back for every kill', '3 armor back for every 2 kills'] },
        ],
      },
      { id: 'shield', name: 'Shield', costs: [1100, 2100, 3600, 5600], notes: ['60 shield', '80 shield, faster recharge', '100 shield', '120 shield, fastest recharge'] },
    ],
  },
  {
    id: 'utility', name: 'Utility',
    steps: [
      { id: 'engine', name: 'Engine', costs: [800, 1700, 3000], notes: ['12% faster', '24% faster', '36% faster'] },
      { id: 'magnet', name: 'Salvage magnet', costs: [600, 1400], notes: ['Pull power-ups from further away', 'Pull power-ups from most of the screen'] },
      {
        id: 'systems', costs: [900, 1800, 3200],
        options: [
          { id: 'contract', name: 'Salvage contract', notes: ['Earn 10% more in flight', 'Earn 20% more in flight', 'Earn 30% more in flight'] },
          { id: 'beacon', name: 'Supply beacon', notes: ['Power-ups drop 25% more often', 'Power-ups drop 50% more often', 'Power-ups drop 75% more often'] },
        ],
      },
    ],
  },
];
Z.UPGRADES = Z.TREES.flatMap(tree => tree.steps);

// ---- Endless cards -----------------------------------------------------------
// Only dealt in endless mode, never sold in the hangar. Each builds on something from the
// trees, so it is only dealt once you have what it `needs`.
Z.EXTRAS = [
  { id: 'flame', tree: 'offense', needs: 'cannon', name: 'Burning rounds', notes: ['Guns set enemies on fire for 15% extra damage', 'Guns set enemies on fire for 30% extra damage', 'Guns set enemies on fire for 45% extra damage'] },
  { id: 'chain', tree: 'offense', needs: 'wing', name: 'Chain lightning', notes: ['Gun drone hits jump to 1 more enemy close by, for half damage', 'Gun drone hits jump to 2 more enemies, for half damage', 'Gun drone hits jump to 3 more enemies, for half damage'] },
  { id: 'blast', tree: 'offense', needs: 'missile', name: 'Explosive warheads', notes: ['Missiles explode, for half damage to everything close by', 'Missiles explode wider, for 75% damage to everything close by', 'Missiles explode widest, for full damage to everything close by'] },
  { id: 'shock', tree: 'defense', needs: 'shield', name: 'Live shield', notes: ['Shocks enemies that touch your shield. Each shock uses 5 shield', 'Shocks enemies that touch your shield, twice as hard', 'Shocks enemies that touch your shield, three times as hard'] },
];
// Dealt for as long as a run lasts, once everything else in the tree is fitted. Those that
// `need` a weapon only wait for that weapon to reach its last level.
Z.STATS = [
  { id: 'might', tree: 'offense', name: 'Firepower', note: up => `Everything you have does ${Math.round((Z.rules.might(up) - 1) * 100)}% more damage in all` },
  { id: 'guard', tree: 'defense', name: 'Toughness', note: up => `You take ${Math.round((1 - Z.rules.guard(up)) * 100)}% less damage in all` },
  { id: 'focus', tree: 'offense', needs: 'laser', level: 3, name: 'Laser power', note: up => `The laser does ${Math.round((Z.rules.focus(up) - 1) * 100)}% more damage in all` },
  { id: 'payload', tree: 'offense', needs: 'bomb', level: 3, name: 'Bomb power', note: up => `Bombs do ${Math.round((Z.rules.payload(up) - 1) * 100)}% more damage in all` },
];

// ---- Player weapons: [x offset, angle, damage] per round --------------------
// Shop levels use rows 1-5. In-flight power-ups can push it up to row 8.
Z.CANNON = [
  null,
  [[-0.35, 0, 3], [0.35, 0, 3]],
  [[-0.35, 0, 4], [0.35, 0, 4]],
  [[-0.45, 0, 4], [0, 0, 4], [0.45, 0, 4]],
  [[-0.3, 0, 4.2], [0.3, 0, 4.2], [-0.7, 0.06, 4], [0.7, -0.06, 4]],
  [[-0.4, 0, 4.6], [0, 0, 4.6], [0.4, 0, 4.6], [-0.8, 0.07, 4.4], [0.8, -0.07, 4.4]],
  [[-0.4, 0, 5.4], [0, 0, 5.4], [0.4, 0, 5.4], [-0.8, 0.07, 5.2], [0.8, -0.07, 5.2]],
  [[-0.4, 0, 5.2], [0, 0, 5.2], [0.4, 0, 5.2], [-0.8, 0.05, 5], [0.8, -0.05, 5], [-1, 0.13, 5], [1, -0.13, 5]],
  [[-0.4, 0, 6.2], [0, 0, 6.2], [0.4, 0, 6.2], [-0.8, 0.05, 6], [0.8, -0.05, 6], [-1, 0.13, 6], [1, -0.13, 6]],
];
// Gun drones, one entry per pair of drones: [angle, damage].
Z.WING = [null, [[0.22, 3]], [[0.22, 5]], [[0.2, 5], [0.42, 5]]];
Z.MISSILE = [null, { n: 2, every: 1.6, dmg: 18 }, { n: 2, every: 1.05, dmg: 22 }, { n: 4, every: 1.15, dmg: 24 }];

// Big laser. recharge: seconds from one shot to the next, by level. dps: damage per second.
// twin: how far each beam of the twin laser is from the middle.
Z.LASER = { recharge: [0, 20, 15, 10], charge: 0.3, burn: 1.2, width: 2.2, dps: 260, twin: 1.75 };
// Explosive warheads, by level: how far the blast reaches, and its share of the missile's damage.
Z.BLAST = [null, { r: 2.5, share: 0.5 }, { r: 3.2, share: 0.75 }, { r: 4, share: 1 }];
// Chain lightning: how far each jump can go, and its share of the round's damage.
Z.CHAIN = { reach: 6, share: 0.5 };
// Live shield. every: seconds between shocks to the same enemy. cost: shield used by each.
// boss: the share of the damage that bosses and their parts take.
Z.SHOCK = { damage: [0, 30, 60, 90], every: 0.3, cost: 5, reach: 2.5, boss: 0.25 };
// Bomb damage to bosses and to everything else. Super bombs also burn off bullets for a while.
// They do less in endless, where you can have them for the whole run.
Z.BOMB = { boss: 220, rest: 130, superBoss: 800, superRest: 400, endlessBoss: 550, endlessRest: 300, burn: 2 };

// ---- Enemies ---------------------------------------------------------------
// r: hit radius. value: credits. drop: chance weight towards the next power-up.
// guns: a boss's four turrets, which have their own health.
Z.ENEMIES = {
  dart: { hp: 10, r: 0.95, value: 40, drop: 0.07 },
  viper: { hp: 14, r: 1.0, value: 45, drop: 0.07 },
  wasp: { hp: 12, r: 0.85, value: 50, drop: 0.07 },
  hornet: { hp: 75, r: 1.5, value: 130, drop: 0.3 },
  lancer: { hp: 95, r: 1.4, value: 150, drop: 0.35 },
  hammer: { hp: 130, r: 1.7, value: 190, drop: 0.4 },
  pinwheel: { hp: 120, r: 1.6, value: 190, drop: 0.4 },
  transport: { hp: 190, r: 2.0, value: 250, drop: 0.3, salvage: 200 },
  missile: { hp: 5, r: 0.5, value: 5, drop: 0 },
  mine: { hp: 14, r: 0.8, value: 15, drop: 0.02 },
  turret: { hp: 32, r: 1.25, value: 70, drop: 0.12, ground: true },
  flak: { hp: 55, r: 1.25, value: 100, drop: 0.18, ground: true },
  tank: { hp: 38, r: 1.2, value: 80, drop: 0.12, ground: true, tracks: true },
  sam: { hp: 60, r: 1.3, value: 130, drop: 0.2, ground: true },
  // Tracked enemies drive about. The laser tank stops, marks a line, then burns along it.
  lasertank: { hp: 60, r: 1.3, value: 140, drop: 0.2, ground: true, tracks: true },
  // Fires a salvo of shells that each blast a wide circle.
  flakcannon: { hp: 95, r: 1.45, value: 170, drop: 0.25, ground: true },
  // Its light calls down a shell on you if you stay in it.
  searchlight: { hp: 70, r: 1.4, value: 130, drop: 0.12, ground: true, salvage: 200 },
  // Ships live on the water. A submarine can only be hit while it is up.
  submarine: { hp: 60, r: 1.35, value: 140, drop: 0.2, ground: true, sea: true },
  freighter: { hp: 75, r: 1.2, value: 130, drop: 0.12, ground: true, sea: true, salvage: 200 },
  // Flies low, just over the clouds, so it can only be hit from low flight.
  raider: { hp: 42, r: 1.15, value: 110, drop: 0.14, low: true, salvage: 100 },
  // Mines on balloons, strung together with live wire. Popping one cuts the wires on it.
  balloon: { hp: 26, r: 0.95, value: 35, drop: 0.05 },
  relay: { hp: 60, r: 1.4, value: 120, drop: 0.12, ground: true, salvage: 200 },
  depot: { hp: 45, r: 1.4, value: 100, drop: 0.1, ground: true, salvage: 150 },
  generator: { hp: 80, r: 1.4, value: 140, drop: 0.15, ground: true, salvage: 200 },
  anvil: { hp: 2700, r: 2, value: 1500, boss: 'Anvil', circles: [[0, 1.5, 1.5], [0, -1.5, 1.5], [-3, -0.4, 1.2], [3, -0.4, 1.2], [-5.4, -0.8, 1.2], [5.4, -0.8, 1.2]] },
  leviathan: { hp: 3800, r: 3.4, value: 2500, boss: 'Leviathan', guns: 'arm' },
  arm: { hp: 560, r: 1.5, value: 250, drop: 0.35, part: true },
  // A battleship. Its turrets go first, then the submarine inside breaks out. `sea` puts it down on the water.
  dreadnought: { hp: 2600, r: 2, value: 2400, boss: 'Dreadnought', guns: 'gunmount', sea: true, circles: [[0, 3.9, 1.5], [0, 1.3, 1.8], [0, -1.3, 1.8], [0, -3.9, 1.5]] },
  gunmount: { hp: 460, r: 1.6, value: 250, drop: 0.35, sea: true, part: true },
  // Splits into its three heads at half health. They share what is left.
  hydra: { hp: 7200, r: 2, value: 800, boss: 'Hydra', splits: 0.5, circles: [[0, 2.6, 1.3], [0, 0, 1.7], [-4.2, -0.4, 2], [4.2, -0.4, 2]] },
  hydraLaser: { hp: 1200, r: 2, value: 800, boss: 'Hydra', head: true, circles: [[0, 1.6, 1.3], [0, -0.8, 1.7]] },
  hydraMissile: { hp: 1200, r: 2, value: 800, boss: 'Hydra', head: true },
  hydraFan: { hp: 1200, r: 2, value: 800, boss: 'Hydra', head: true },
  // A flying wing that launches fighters from two bays.
  albatross: { hp: 9200, r: 2, value: 3400, boss: 'Albatross', circles: [[0, 1.7, 1.6], [0, -0.7, 1.6], [-2.8, 0.5, 1.6], [2.8, 0.5, 1.6], [-5.4, -0.8, 1.5], [5.4, -0.8, 1.5], [-7.9, -2.2, 1.2], [7.9, -2.2, 1.2]] },
  blackout: { hp: 8800, r: 2, value: 3600, boss: 'Blackout', circles: [[-3.2, 2.8, 1.5], [3.2, 2.8, 1.5], [-3.2, 0, 1.7], [3.2, 0, 1.7], [-3.2, -3, 1.4], [3.2, -3, 1.4], [0, 0, 1.7]] },
  // Endless mode's made-up bosses, and the pods they carry. Z.forge fills in the rest.
  forged: { hp: 2000, r: 2, value: 2000, boss: 'Unknown' },
  pod: { hp: 300, r: 1.45, value: 200, drop: 0.35, part: true },
  // A flying fortress in four sections, one for each phase. `floors` is how much health is
  // left when the hangar and then the furnace are finished. Its guns have health of their own.
  citadel: { hp: 12000, r: 2, value: 5000, boss: 'Citadel', guns: 'citadelGun', floors: [1, 0.72, 0.38, 0] },
  citadelGun: { hp: 500, r: 1.6, value: 250, drop: 0.3, sea: true, part: true },
};

// Elites: some of the bigger aircraft in endless, from this sector on. They have more health,
// and always drop a power-up. Each has one trait:
//   double  fires everything twice
//   escort  can't be hurt until the wasps circling it are gone
//   last    leaves a charge behind, which bursts into a ring of bullets
Z.ELITE = { from: 10, health: 2, traits: ['double', 'last', 'escort'], wasps: 4, fuse: 1, ring: 16 };

// ---- Zone-building helpers -------------------------------------------------
// Y is distance along the zone. x runs from -12 to 12 and is stretched to fit wider
// screens. land is how mountainous the ground is, as [distance, 0 to 1]. Something at Y enters at the top of the screen
// when the terrain at that same Y does.
function script() {
  const list = [];
  const api = {
    list,
    one(Y, type, x, opts = {}) { list.push({ Y, type, x, ...opts }); return api; },
    line(Y, type, xs, opts) { xs.forEach(x => api.one(Y, type, x, opts)); return api; },
    stream(Y, type, x, n, gap, opts) { for (let i = 0; i < n; i++) api.one(Y + i * gap, type, x, opts); return api; },
  };
  return api;
}

// tier sets how tough enemies are, how fast bullets fly and how much they hurt.
Z.LEVELS = [
  // ==========================================================================
  {
    name: 'Redrock Reach', theme: 'canyon', tier: 0, seed: 3, scroll: 9, length: 900, boss: 'anvil',
    brief: 'Fuel depots line the canyon floor. Burn them, then deal with the bomber they feed.',
    target: { kind: 'depot', need: 6, label: 'Destroy 6 fuel depots', reward: 1200 },
    reward: 2000,
    palette: {
      clear: '#241a1c', fog: '#2a1c22', line: '#26242b',
      top: ['#b9b7b8', '#c4c2c2', '#aeacae'], ground: ['#646268', '#6b696f', '#5d5b61'],
      wall: ['#e08a1e', '#b8481a', '#76230f'], rim: '#fff3d6', accent: ['#8a4a3a', '#7f4335'], raised: ['#94705f', '#9b7665'], water: ['#35597a', '#3b6286'],
    },
    land: [[0, 0.1], [40, 0.35], [215, 0.4], [245, 0.95], [450, 0.9], [480, 0.25], [550, 0.6], [715, 0.6], [745, 1], [850, 1], [885, 0]],
    script: script()
      .line(25, 'dart', [-5, 5])
      .stream(48, 'dart', -7, 4, 5, { amp: 2, turn: 1 })
      .stream(78, 'dart', 7, 4, 5, { amp: 2, turn: -1 })
      .one(85, 'depot', -7).one(104, 'depot', 6)
      .line(108, 'wasp', [-8, 0, 8])
      .one(126, 'turret', -4)
      .one(130, 'hornet', 0, { gift: 'power' })
      .one(150, 'depot', 9)
      .line(166, 'dart', [-9, -3, 3, 9])
      .one(178, 'turret', 7).one(186, 'depot', -8)
      .stream(190, 'viper', -5, 5, 5, { amp: 5 })
      .one(214, 'hornet', -6).one(214, 'hornet', 6)
      // canyon
      .one(268, 'turret', -4).one(290, 'depot', 5)
      .stream(296, 'viper', 0, 4, 5, { amp: 3 })
      .one(330, 'depot', -5).one(345, 'turret', 3)
      .one(372, 'turret', 5)
      .line(385, 'wasp', [1, 6])
      .one(400, 'depot', -4)
      // open ground
      .one(468, 'hammer', 0, { gift: 'repair' })
      .one(478, 'depot', -9).one(494, 'depot', 8)
      .stream(500, 'dart', -8, 5, 4, { turn: 1 })
      .stream(502, 'dart', 8, 5, 4, { turn: -1 })
      .one(530, 'flak', 0)
      // pillars
      .line(560, 'dart', [-4, 4])
      .one(572, 'turret', -7).one(596, 'depot', 3)
      .stream(604, 'viper', 3, 5, 5, { amp: 5 })
      .one(620, 'turret', 6)
      .line(640, 'wasp', [-7, 7])
      .one(644, 'flak', -4)
      .one(660, 'hornet', 0, { gift: 'power' })
      .one(692, 'depot', -2)
      .line(700, 'dart', [-8, -3, 3, 8])
      // second canyon
      .stream(756, 'viper', -3, 5, 5, { amp: 3 })
      .one(775, 'turret', -5).one(818, 'turret', 6)
      .one(846, 'hornet', 0, { gift: 'shield' })
      // ground forces
      .stream(62, 'tank', 3, 3, 4).stream(155, 'tank', -5, 3, 4).one(236, 'sam', 2).stream(312, 'tank', 0, 3, 4)
      .one(358, 'sam', -4).stream(515, 'tank', 6, 4, 4).one(585, 'sam', 5).stream(675, 'tank', -5, 3, 4).one(725, 'sam', 0).stream(790, 'tank', 3, 3, 4)
      .list,
  },
  // ==========================================================================
  {
    name: 'Glacier Line', theme: 'floes', tier: 1, seed: 8, scroll: 9.5, length: 1020, boss: 'leviathan',
    brief: 'Supply planes are crossing the ice. Bring them down before they slip past you.',
    target: { kind: 'transport', need: 4, label: 'Shoot down 4 supply planes', reward: 2000 },
    reward: 3500,
    palette: {
      clear: '#0c1a2a', fog: '#0d2036', line: '#1c2530',
      top: ['#b4bac0', '#bfc5cb', '#a9afb6'], ground: ['#5e666f', '#656d76', '#575f68'],
      wall: ['#35b4f2', '#1a76b8', '#0f3f6c'], rim: '#f2feff', accent: ['#3f7f8f', '#3a7583'], raised: ['#7f95a5', '#879dad'], water: ['#0f3a5c', '#124468'],
    },
    land: [[0, 0.15], [140, 0.5], [295, 0.45], [325, 0.95], [485, 0.9], [515, 0.2], [585, 0.6], [770, 0.35], [810, 1], [945, 0.95], [985, 0]],
    script: script()
      .stream(25, 'viper', 0, 6, 4, { amp: 7 })
      .one(50, 'transport', -6)
      .line(62, 'dart', [-9, 9]).line(70, 'dart', [-5, 5])
      .one(92, 'lancer', 0, { gift: 'power' })
      .line(118, 'wasp', [-9, -3, 3, 9])
      .one(124, 'transport', 6)
      // icebergs
      .line(150, 'dart', [-6, 0, 6])
      .one(165, 'mine', -4).one(172, 'mine', 5).one(196, 'mine', 0)
      .stream(180, 'viper', -4, 5, 5, { amp: 5 })
      .one(208, 'turret', 4)
      .one(218, 'transport', 0)
      .one(234, 'flak', -5)
      .line(252, 'wasp', [-6, 0, 6])
      .one(276, 'hammer', -5, { gift: 'repair' })
      // ice canyon
      .one(340, 'turret', 4).one(362, 'turret', -5)
      .stream(372, 'viper', 4, 4, 5, { amp: 2 })
      .one(398, 'flak', 4)
      .line(440, 'wasp', [3, 7])
      .one(462, 'turret', 5).one(478, 'turret', -5)
      .one(500, 'pinwheel', 0, { gift: 'drones' })
      // open water
      .one(520, 'transport', -7).one(536, 'transport', 7)
      .stream(530, 'dart', -9, 5, 4, { turn: 1 })
      .stream(545, 'dart', 9, 5, 4, { turn: -1 })
      .one(568, 'lancer', -5).one(568, 'lancer', 5)
      // second berg field
      .line(605, 'dart', [-8, -3, 3, 8])
      .one(618, 'mine', 0).one(640, 'mine', -5).one(662, 'mine', 5)
      .one(630, 'hornet', 0, { gift: 'power' })
      .one(655, 'transport', 4)
      .stream(675, 'viper', 0, 6, 4, { amp: 6 })
      .one(690, 'flak', 3).one(712, 'turret', -5)
      .line(715, 'wasp', [-8, -3, 3, 8])
      .one(748, 'hammer', 5).one(748, 'hornet', -5)
      .one(772, 'transport', 0, { gift: 'shield' })
      // last canyon
      .stream(824, 'viper', 0, 5, 4, { amp: 3 })
      .one(846, 'turret', 4).one(872, 'flak', -4)
      .line(905, 'wasp', [-2, 2])
      .one(925, 'hornet', 0, { gift: 'bomb' })
      .one(965, 'hornet', -6, { gift: 'repair' }).one(965, 'hornet', 6, { gift: 'power' })
      // ground forces
      .stream(80, 'tank', -5, 3, 4).one(136, 'sam', 3).stream(262, 'tank', 5, 3, 4).one(330, 'sam', -3)
      .stream(455, 'tank', 0, 4, 4).one(552, 'sam', 0).stream(600, 'tank', 6, 3, 4).one(702, 'sam', -6).stream(785, 'tank', -4, 4, 4).one(860, 'sam', 2)
      .list,
  },
  // ==========================================================================
  {
    name: 'Breakwater', theme: 'harbor', tier: 1.25, seed: 21, scroll: 9.6, length: 1065, boss: 'dreadnought',
    brief: 'Supply ships feed a fleet out on the open water. Sink them, and watch the water for submarines.',
    target: { kind: 'freighter', need: 6, label: 'Sink 6 supply ships', reward: 2250 },
    reward: 4100,
    palette: {
      clear: '#05232a', fog: '#072c34', line: '#0c2328',
      top: ['#c3beb2', '#cdc8bc', '#b8b3a7'], ground: ['#77746a', '#7f7c72', '#6f6c62'],
      wall: ['#f3d58e', '#c4924e', '#6f4a2b'], rim: '#fffae0', accent: ['#857a5c', '#7d7256'], raised: ['#a8946c', '#b09c74'], water: ['#0e555f', '#105c66', '#0c4d57'],
    },
    land: [[0, 0], [70, 0.12], [250, 0.15], [285, 0.42], [400, 0.4], [435, 0.05], [560, 0.18], [740, 0.18], [770, 0.45], [880, 0.42], [915, 0.06], [1040, 0]],
    script: script()
      .stream(25, 'dart', -6, 5, 4, { turn: 1 }).line(38, 'viper', [-4, 6], { amp: 4 })
      .one(58, 'freighter', 5)
      .one(68, 'hornet', 0, { gift: 'power' })
      .one(84, 'submarine', -4)
      .line(98, 'wasp', [-8, 0, 8])
      // outer harbor
      .one(118, 'freighter', -6).one(132, 'turret', 5)
      .stream(140, 'viper', 0, 5, 4, { amp: 6 })
      .one(172, 'mine', -5).one(180, 'mine', 4)
      .one(190, 'lancer', 0)
      .one(204, 'freighter', 4).one(214, 'flak', -4)
      .stream(222, 'dart', 8, 5, 4, { turn: -1 })
      .one(246, 'hammer', 0, { gift: 'repair' })
      // first rigs
      .one(280, 'turret', -4).one(296, 'submarine', 2)
      .line(310, 'wasp', [-4, 0, 4])
      .one(330, 'freighter', -3)
      .stream(342, 'viper', 0, 5, 4, { amp: 2.5 })
      .one(376, 'flak', 4).one(392, 'submarine', -3)
      .one(408, 'hornet', 0, { gift: 'shield' })
      // open water
      .one(452, 'pinwheel', 0, { gift: 'drones' })
      .one(462, 'freighter', -7).one(474, 'freighter', 7)
      .stream(480, 'dart', -9, 5, 4, { turn: 1 }).stream(488, 'dart', 9, 5, 4, { turn: -1 })
      .one(508, 'submarine', -5).one(514, 'submarine', 5)
      .one(526, 'lancer', -5).one(526, 'hornet', 5)
      // inner harbor
      .line(560, 'dart', [-8, -3, 3, 8])
      .one(574, 'mine', 0).one(592, 'mine', 5).one(610, 'mine', -5)
      .one(582, 'freighter', 3).one(600, 'turret', -5)
      .one(616, 'hammer', 0, { gift: 'power' })
      .one(632, 'submarine', 4)
      .stream(640, 'viper', 0, 6, 4, { amp: 6 })
      .one(668, 'freighter', -4).one(642, 'flak', -5)
      .line(690, 'wasp', [-8, -3, 3, 8])
      .one(712, 'lancer', 5).one(712, 'hornet', -5, { gift: 'repair' })
      // second rigs
      .one(762, 'turret', 4).one(778, 'submarine', -2)
      .stream(784, 'viper', 0, 5, 4, { amp: 2.5 })
      .one(810, 'freighter', 3)
      .line(826, 'wasp', [-4, 0, 4])
      .one(846, 'flak', -4)
      .one(872, 'hornet', 0, { gift: 'bomb' })
      // the roads
      .one(918, 'pinwheel', 5).one(918, 'hammer', -5, { gift: 'shield' })
      .stream(938, 'dart', -8, 5, 3, { turn: 1 }).stream(946, 'dart', 8, 5, 3, { turn: -1 })
      .one(958, 'freighter', -4).one(970, 'submarine', 4)
      .line(980, 'wasp', [-7, 0, 7])
      .one(1006, 'hornet', -6, { gift: 'repair' }).one(1006, 'lancer', 6, { gift: 'power' })
      // ground forces
      .one(150, 'sam', 3).stream(256, 'tank', -5, 2, 4).one(394, 'sam', -3)
      .one(518, 'sam', 0).stream(765, 'tank', 0, 2, 2).one(985, 'sam', 0)
      .list,
  },
  // ==========================================================================
  {
    name: 'Emerald Basin', theme: 'jungle', tier: 1.5, seed: 5, scroll: 9.75, length: 1110, boss: 'hydra',
    brief: "Relay masts under the canopy guide the fortress's guns. Cut them off, and watch for laser tanks.",
    target: { kind: 'relay', need: 5, label: 'Destroy 5 relay masts', reward: 2500 },
    reward: 4700,
    palette: {
      clear: '#0f1f1a', fog: '#12261f', line: '#1b2420',
      top: ['#b3b8b0', '#bec3bb', '#a8ada5'], ground: ['#535e52', '#5a6559', '#4c574b'],
      wall: ['#a4d63c', '#3f9440', '#164a2c'], rim: '#f7ffdc', accent: ['#4a6b3f', '#446439'], raised: ['#7d8460', '#858c68'], water: ['#1f5560', '#245d68'],
      leaf: ['#2f7a3a', '#48a043', '#7cc64a'],
    },
    land: [[0, 0.15], [90, 0.45], [250, 0.5], [285, 0.95], [440, 0.9], [475, 0.3], [560, 0.6], [740, 0.55], [775, 1], [925, 1], [960, 0.45], [1050, 0.6], [1085, 0]],
    script: script()
      .stream(25, 'viper', -4, 5, 4, { amp: 5 }).line(40, 'dart', [-9, 9])
      .one(62, 'relay', 6)
      .one(70, 'hornet', 0, { gift: 'power' })
      .line(98, 'wasp', [-8, -3, 3, 8])
      .one(118, 'lasertank', -3)
      // undergrowth
      .one(138, 'turret', 5).one(150, 'relay', -7)
      .stream(158, 'dart', 8, 5, 4, { turn: -1 })
      .one(186, 'lancer', 0)
      .one(196, 'mine', -5).one(208, 'mine', 4)
      .one(216, 'lasertank', 5).one(228, 'flak', -4)
      .stream(236, 'viper', 0, 6, 4, { amp: 6 })
      .one(262, 'hammer', 4, { gift: 'repair' })
      // first gorge
      .one(300, 'turret', -4).one(322, 'relay', 4)
      .line(335, 'wasp', [-4, 0, 4])
      .one(356, 'flak', 3)
      .stream(366, 'viper', 2, 5, 4, { amp: 2.5 })
      .one(400, 'turret', 5).one(418, 'relay', -4)
      .one(430, 'hornet', 0, { gift: 'shield' })
      // clearing
      .one(480, 'pinwheel', 0, { gift: 'drones' })
      .one(492, 'lasertank', -6).one(500, 'lasertank', 6)
      .stream(506, 'dart', -9, 5, 4, { turn: 1 }).stream(514, 'dart', 9, 5, 4, { turn: -1 })
      .one(540, 'relay', 0)
      .one(548, 'lancer', -5).one(548, 'hornet', 5)
      // ruins
      .line(585, 'dart', [-8, -3, 3, 8])
      .one(598, 'mine', 0).one(616, 'mine', -5).one(636, 'mine', 5)
      .one(606, 'flak', 5).one(626, 'relay', -6)
      .one(640, 'hammer', 0, { gift: 'power' })
      .stream(660, 'viper', 0, 6, 4, { amp: 7 })
      .one(676, 'lasertank', 0)
      .line(700, 'wasp', [-9, -5, 5, 9])
      .one(712, 'turret', -5).one(722, 'relay', 6)
      .one(738, 'lancer', 5).one(738, 'hornet', -5, { gift: 'repair' })
      // second gorge
      .one(790, 'turret', 4)
      .stream(798, 'viper', -1, 5, 4, { amp: 2.5 })
      .one(820, 'flak', -4).one(842, 'relay', 3)
      .line(856, 'wasp', [-3, 1, 5])
      .one(872, 'lasertank', -3)
      .one(900, 'hornet', 0, { gift: 'bomb' })
      // last stretch
      .one(950, 'pinwheel', -5).one(950, 'hammer', 5, { gift: 'shield' })
      .stream(975, 'dart', -8, 5, 3, { turn: 1 }).stream(983, 'dart', 8, 5, 3, { turn: -1 })
      .one(1000, 'relay', -3).one(1010, 'lasertank', 4)
      .line(1025, 'wasp', [-7, 0, 7])
      .one(1052, 'hornet', -6, { gift: 'repair' }).one(1052, 'lancer', 6, { gift: 'power' })
      // ground forces
      .stream(82, 'tank', 4, 3, 4).one(172, 'sam', 3).stream(270, 'tank', -5, 3, 4).one(345, 'sam', -3).stream(450, 'tank', 3, 4, 4)
      .one(570, 'sam', 0).stream(650, 'tank', 5, 3, 4).one(755, 'sam', -5).stream(808, 'tank', 0, 3, 4).one(890, 'sam', 3).stream(935, 'tank', -4, 4, 4).one(1030, 'sam', 0)
      .list,
  },
  // ==========================================================================
  {
    name: 'Cloudbreak', theme: 'clouds', tier: 1.6, seed: 9, scroll: 9.8, length: 1130, boss: 'albatross',
    brief: 'Raiders skim the cloud tops. Drop down after them, and shoot out the balloons to cut their wires.',
    target: { kind: 'raider', need: 15, label: 'Shoot down 15 raiders', reward: 2600 },
    reward: 5000,
    palette: {
      clear: '#4a3a63', fog: '#6a4a70', line: '#2c1d36',
      top: ['#d6c9c4', '#dfd3ce', '#ccbeba'], rock: ['#94859a', '#9d8ea3', '#8a7b91'], ground: ['#a97688', '#af7c8d', '#a47083'],
      wall: ['#ffc56b', '#d0644f', '#5c2a55'], rim: '#fff6dc', accent: ['#b27f8b', '#b78590'], billow: ['#c48c8c', '#ca9290', '#be8688'], raised: ['#e2ad97', '#e7b49d'], water: ['#51457a', '#54487e', '#4e4277'],
      lamps: ['#fff0b8', '#ffd98a', '#ffffff'],
    },
    land: [[0, 0], [80, 0.08], [250, 0.12], [285, 0.42], [390, 0.4], [425, 0.03], [570, 0.14], [745, 0.14], [780, 0.48], [890, 0.45], [925, 0.05], [1105, 0]],
    script: script()
      .stream(25, 'dart', 7, 5, 4, { turn: -1 }).line(42, 'raider', [-4, 4])
      .one(62, 'hornet', 0, { gift: 'power' })
      .one(80, 'balloon', -3, { chain: 2, span: 6 })
      .line(96, 'wasp', [-8, 0, 8])
      .one(112, 'raider', 5)
      // first cloud sea
      .one(130, 'balloon', 4, { chain: 3, span: 5 })
      .stream(142, 'viper', -3, 6, 4, { amp: 5 })
      .line(168, 'raider', [-6, 0])
      .one(188, 'lancer', 4).one(196, 'hornet', -5)
      .one(214, 'balloon', 0, { chain: 2, span: 7 })
      .stream(222, 'dart', -8, 5, 4, { turn: 1 })
      .one(240, 'raider', 4)
      .one(256, 'hammer', 0, { gift: 'repair' })
      // first peaks
      .line(294, 'raider', [-3, 3])
      .line(316, 'wasp', [-4, 0, 4])
      .one(334, 'balloon', 0, { chain: 2, span: 5 })
      .stream(346, 'viper', 0, 5, 4, { amp: 3 })
      .one(376, 'raider', 0)
      .one(404, 'hornet', 0, { gift: 'shield' })
      // open sky
      .one(440, 'pinwheel', -5).one(440, 'pinwheel', 5, { gift: 'drones' })
      .line(456, 'raider', [-7, 0, 7])
      .stream(476, 'dart', -9, 6, 3, { turn: 1 }).stream(484, 'dart', 9, 6, 3, { turn: -1 })
      .one(510, 'balloon', -4, { chain: 3, span: 5 }).one(526, 'balloon', 5, { chain: 2, span: 6 })
      .one(540, 'lancer', 0).line(552, 'raider', [-6, 6])
      // second cloud sea
      .line(582, 'dart', [-8, -3, 3, 8])
      .one(598, 'hammer', 5, { gift: 'power' })
      .one(612, 'raider', -4)
      .stream(626, 'viper', 0, 7, 4, { amp: 7 })
      .one(652, 'balloon', 0, { chain: 4, span: 5 })
      .line(670, 'raider', [-3, 5])
      .line(690, 'wasp', [-9, -5, 0, 5, 9])
      .one(712, 'hornet', -5).one(712, 'lancer', 5, { gift: 'repair' })
      .one(738, 'balloon', -3, { chain: 2, span: 7 })
      // second peaks
      .line(788, 'raider', [-3, 3])
      .stream(800, 'viper', 0, 5, 4, { amp: 2.5 })
      .line(826, 'wasp', [-4, 0, 4])
      .one(844, 'balloon', 0, { chain: 2, span: 5 })
      .one(860, 'raider', 1)
      .one(884, 'hornet', 0, { gift: 'bomb' })
      // last stretch
      .one(930, 'pinwheel', 0).one(934, 'hammer', -6, { gift: 'shield' })
      .line(952, 'raider', [-6, 0, 6])
      .stream(968, 'dart', -8, 6, 3, { turn: 1 }).stream(976, 'dart', 8, 6, 3, { turn: -1 })
      .one(1000, 'balloon', 3, { chain: 3, span: 5 })
      .line(1016, 'wasp', [-7, 0, 7]).one(1024, 'raider', -4)
      .one(1044, 'lancer', 0).one(1050, 'hornet', 6, { gift: 'power' })
      .stream(1064, 'viper', 0, 6, 4, { amp: 6 })
      .one(1096, 'hornet', 0, { gift: 'repair' })
      .list,
  },
  // ==========================================================================
  {
    name: 'Midnight Mile', theme: 'city', tier: 1.75, seed: 11, scroll: 9.9, length: 1150, boss: 'blackout',
    brief: 'The city sleeps under its searchlights. Knock them out, stay clear of the flak, and keep out of the light.',
    target: { kind: 'searchlight', need: 6, label: 'Destroy 6 searchlights', reward: 2750 },
    reward: 5300,
    palette: {
      clear: '#070b18', fog: '#0b1124', line: '#0a0e1c',
      top: ['#8089a0', '#8a93aa', '#767f96'], ground: ['#2c3450', '#313a58', '#272f49'],
      wall: ['#4a5e9c', '#2f3d70', '#1a2348'], rim: '#ffe3a3', accent: ['#26324f', '#2a3757'], raised: ['#46527a', '#4d5984'], water: ['#142c4e', '#173258'],
      lamps: ['#ffd27a', '#ffb648', '#fff0c4'],
    },
    land: [[0, 0.2], [80, 0.5], [255, 0.55], [290, 0.95], [420, 0.95], [455, 0.35], [540, 0.65], [720, 0.6], [755, 1], [900, 1], [935, 0.5], [1080, 0.65], [1115, 0.9], [1130, 0]],
    script: script()
      .stream(25, 'dart', -7, 5, 4, { turn: 1 }).stream(33, 'viper', 5, 4, 4, { amp: 4 })
      .one(55, 'searchlight', 5)
      .one(72, 'hornet', 0, { gift: 'power' })
      .line(96, 'wasp', [-8, -3, 3, 8])
      .one(112, 'flakcannon', -4)
      // downtown
      .one(140, 'searchlight', -6).one(152, 'turret', 4)
      .stream(160, 'viper', 0, 6, 4, { amp: 6 })
      .one(190, 'lancer', -5).one(190, 'lancer', 5)
      .one(206, 'flakcannon', 4).one(222, 'searchlight', 0)
      .stream(230, 'dart', 8, 5, 4, { turn: -1 })
      .one(258, 'hammer', 0, { gift: 'repair' })
      // first high street
      .one(300, 'turret', -4).one(318, 'searchlight', 4)
      .line(330, 'wasp', [-4, 0, 4])
      .one(350, 'flakcannon', -3)
      .stream(360, 'viper', 0, 5, 4, { amp: 2.5 })
      .one(392, 'turret', 5).one(405, 'searchlight', -5)
      .one(425, 'hornet', 0, { gift: 'shield' })
      // parks
      .one(465, 'pinwheel', -5).one(465, 'pinwheel', 5, { gift: 'drones' })
      .one(482, 'flakcannon', 0)
      .stream(495, 'dart', -9, 6, 3, { turn: 1 }).stream(505, 'dart', 9, 6, 3, { turn: -1 })
      .one(530, 'searchlight', 6)
      .one(542, 'lancer', 0).one(548, 'hornet', -6)
      // uptown
      .line(580, 'dart', [-8, -3, 3, 8])
      .one(594, 'mine', 4).one(610, 'mine', -4).one(630, 'mine', 0)
      .one(604, 'flakcannon', -5).one(622, 'searchlight', -2)
      .one(640, 'hammer', 5, { gift: 'power' })
      .stream(655, 'viper', 0, 7, 4, { amp: 7 })
      .one(682, 'turret', 6).one(690, 'searchlight', 3)
      .line(700, 'wasp', [-9, -5, 0, 5, 9])
      .one(718, 'hornet', -5).one(718, 'lancer', 5, { gift: 'repair' })
      // second high street
      .one(768, 'flakcannon', 4)
      .stream(780, 'viper', 0, 5, 4, { amp: 2 })
      .one(808, 'searchlight', -4)
      .line(822, 'wasp', [-5, -1, 3])
      .one(842, 'turret', 4).one(856, 'flakcannon', -4)
      .one(880, 'hornet', 0, { gift: 'bomb' })
      // the river end
      .one(925, 'pinwheel', 0).one(930, 'hammer', -6, { gift: 'shield' })
      .stream(950, 'dart', -8, 6, 3, { turn: 1 }).stream(958, 'dart', 8, 6, 3, { turn: -1 })
      .one(975, 'searchlight', 4).one(990, 'flakcannon', -3)
      .line(1005, 'wasp', [-8, -4, 0, 4, 8])
      .one(1030, 'lancer', 0).one(1036, 'hornet', 6, { gift: 'power' })
      .stream(1055, 'viper', 0, 6, 4, { amp: 6 })
      .one(1092, 'hornet', 0, { gift: 'repair' })
      // ground forces
      .stream(82, 'tank', 3, 3, 4).one(175, 'lasertank', -4).stream(245, 'tank', 4, 3, 4).one(285, 'sam', -3).stream(372, 'tank', 0, 3, 4)
      .one(450, 'sam', 5).stream(515, 'tank', -5, 4, 4).one(565, 'lasertank', 4).stream(668, 'tank', -4, 3, 4).one(740, 'sam', 0)
      .stream(792, 'tank', 3, 3, 4).one(908, 'lasertank', 0).stream(1015, 'tank', 5, 4, 4).one(1070, 'sam', -4)
      .list,
  },
  // ==========================================================================
  {
    name: 'Zone Z', theme: 'fortress', tier: 2, seed: 14, scroll: 10, length: 1200, boss: 'citadel',
    brief: 'The fortress itself. Its generators sit in the trench. Knock them out on the way in.',
    target: { kind: 'generator', need: 6, label: 'Destroy 6 generators', reward: 3000 },
    reward: 6000,
    palette: {
      clear: '#150f26', fog: '#1a1230', line: '#1d1a28',
      top: ['#b2afbd', '#bdbac8', '#a7a4b2'], ground: ['#575367', '#5e5a6e', '#504c60'],
      wall: ['#a578ff', '#6a3cc8', '#391a78'], rim: '#efe6ff', accent: ['#5a4a94', '#524389'], raised: ['#7a7096', '#81779d'], water: ['#1d6a5c', '#217566'],
    },
    land: [[0, 0.25], [105, 0.3], [135, 0.95], [305, 0.95], [340, 0.3], [400, 0.6], [590, 0.5], [630, 1], [840, 1], [875, 0.45], [1035, 0.6], [1055, 1], [1145, 1], [1175, 0]],
    script: script()
      .stream(25, 'dart', -8, 5, 4, { turn: 1 }).stream(25, 'dart', 8, 5, 4, { turn: -1 })
      .one(48, 'generator', -7).one(60, 'generator', 7)
      .one(58, 'pinwheel', 0, { gift: 'power' })
      .line(88, 'wasp', [-9, -5, 5, 9])
      // trench one
      .one(150, 'flakcannon', -4).one(170, 'generator', -6)
      .stream(172, 'viper', 0.7, 5, 4, { amp: 1.5 })
      .one(204, 'turret', 6).one(212, 'turret', 4)
      .one(230, 'generator', -5)
      .line(240, 'wasp', [-4, -1])
      .one(280, 'hornet', 0, { gift: 'shield' })
      .one(312, 'hammer', -5).one(312, 'hammer', 5, { gift: 'repair' })
      // open
      .one(345, 'lancer', -6).one(345, 'lancer', 6)
      .one(352, 'generator', 0)
      .stream(365, 'viper', 0, 8, 3, { amp: 8 })
      // pillars
      .line(405, 'dart', [-8, 0, 8]).one(412, 'flakcannon', 5)
      .one(425, 'mine', -4).one(445, 'mine', 4).one(468, 'mine', -3)
      .one(440, 'pinwheel', 0, { gift: 'power' })
      .one(455, 'generator', -4)
      .line(480, 'wasp', [-8, -3, 3, 8])
      .one(496, 'turret', 5).one(517, 'flak', -5)
      .one(505, 'hornet', -5).one(505, 'hornet', 5)
      .stream(530, 'viper', 0, 6, 4, { amp: 5 })
      .one(560, 'generator', 4)
      .one(575, 'hammer', 0, { gift: 'drones' })
      .one(590, 'lancer', 0)
      // trench two
      .one(650, 'turret', -5).one(655, 'turret', 5)
      .line(668, 'wasp', [-7, -3])
      .one(682, 'flakcannon', -4).one(702, 'generator', 6)
      .stream(706, 'viper', -2.4, 5, 4, { amp: 1.3 })
      .one(730, 'generator', -5)
      .one(752, 'turret', 5)
      .one(820, 'hornet', 0, { gift: 'bomb' })
      .one(862, 'pinwheel', -6).one(862, 'pinwheel', 6, { gift: 'repair' })
      // last pillars
      .stream(895, 'dart', -9, 6, 3, { turn: 1 }).stream(905, 'dart', 9, 6, 3, { turn: -1 })
      .one(925, 'generator', 0)
      .one(930, 'mine', 5).one(948, 'mine', -5)
      .one(950, 'hammer', 0, { gift: 'power' })
      .line(975, 'wasp', [-8, -4, 0, 4, 8])
      .one(995, 'flakcannon', 0)
      .one(1012, 'lancer', -6).one(1012, 'hornet', 5)
      // gatehouse
      .one(1070, 'turret', -5).one(1075, 'turret', 5)
      .stream(1080, 'viper', -1, 6, 4, { amp: 3 })
      .one(1112, 'generator', 5)
      .one(1140, 'hornet', 0, { gift: 'shield' })
      .one(1158, 'hornet', 0, { gift: 'repair' })
      // ground forces
      .stream(75, 'tank', 0, 4, 4).one(140, 'sam', 5).stream(195, 'tank', -4, 3, 4).one(292, 'sam', 0).stream(330, 'tank', 5, 3, 4).one(350, 'lasertank', -4)
      .one(430, 'sam', 0).stream(545, 'tank', -5, 3, 4).one(566, 'lasertank', 3).one(610, 'sam', -5).one(612, 'sam', 5).stream(690, 'tank', 0, 3, 4).one(765, 'sam', -3)
      .stream(880, 'tank', 4, 3, 4).one(905, 'lasertank', -4).one(985, 'sam', -5).stream(1055, 'tank', 0, 2, 4).one(1066, 'lasertank', 2).one(1125, 'sam', 3)
      .list,
  },
];
