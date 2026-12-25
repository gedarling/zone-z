// Tuning lives here: weapons, shop prices, enemy stats and the three zones.
'use strict';

// ---- Shop ------------------------------------------------------------------
// costs[i] is the price of going from level i to level i + 1.
Z.UPGRADES = [
  { id: 'cannon', name: 'Main cannon', costs: [1200, 2600, 4600, 7500], notes: ['Heavier rounds', 'Adds a third barrel', 'Adds a wider pair', 'Five heavy barrels'] },
  { id: 'wing', name: 'Gun drones', costs: [1800, 3600, 5800], notes: ['Two drones that fire angled shots', 'Heavier drone rounds', 'Four gun drones'] },
  { id: 'missile', name: 'Missile drones', costs: [2200, 4200, 6800], notes: ['Two drones that launch seekers', 'Faster reload', 'Two seekers from each drone'] },
  { id: 'armor', name: 'Armor', costs: [900, 1800, 3200, 5200], notes: ['+25 armor', '+25 armor', '+25 armor', '+25 armor'] },
  { id: 'shield', name: 'Shield', costs: [1100, 2100, 3600, 5600], notes: ['+20 shield', '+20 shield, faster recharge', '+20 shield', '+20 shield, faster recharge'] },
  { id: 'engine', name: 'Engine', costs: [800, 1700, 3000], notes: ['+12% speed', '+12% speed', '+12% speed'] },
  { id: 'bomb', name: 'Bomb bay', costs: [1000, 2400], notes: ['Start with 3 bombs', 'Start with 4 bombs'] },
  { id: 'magnet', name: 'Salvage magnet', costs: [600, 1400], notes: ['Pull pickups from further away', 'Pull pickups from most of the screen'] },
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

// ---- Enemies ---------------------------------------------------------------
// r: hit radius. value: credits. drop: chance weight towards the next power-up.
Z.ENEMIES = {
  dart: { hp: 10, r: 0.95, value: 40, drop: 0.07 },
  viper: { hp: 14, r: 1.0, value: 45, drop: 0.07 },
  wasp: { hp: 12, r: 0.85, value: 50, drop: 0.07 },
  hornet: { hp: 75, r: 1.5, value: 130, drop: 0.3 },
  lancer: { hp: 95, r: 1.4, value: 150, drop: 0.35 },
  hammer: { hp: 130, r: 1.7, value: 190, drop: 0.4 },
  pinwheel: { hp: 120, r: 1.6, value: 190, drop: 0.4 },
  transport: { hp: 190, r: 2.0, value: 250, drop: 0.3, salvage: 4 },
  missile: { hp: 5, r: 0.5, value: 5, drop: 0 },
  mine: { hp: 14, r: 0.8, value: 15, drop: 0.02 },
  turret: { hp: 32, r: 1.25, value: 70, drop: 0.12, ground: true },
  flak: { hp: 55, r: 1.25, value: 100, drop: 0.18, ground: true },
  tank: { hp: 38, r: 1.2, value: 80, drop: 0.12, ground: true },
  sam: { hp: 60, r: 1.3, value: 130, drop: 0.2, ground: true },
  depot: { hp: 45, r: 1.4, value: 100, drop: 0.1, ground: true, salvage: 3 },
  generator: { hp: 80, r: 1.4, value: 140, drop: 0.15, ground: true, salvage: 4 },
  gate: { hp: 130, r: 1, value: 120, drop: 0.3 },
  anvil: { hp: 2700, r: 2, value: 1500, boss: 'Anvil', circles: [[0, 1.5, 1.5], [0, -1.5, 1.5], [-3, -0.4, 1.2], [3, -0.4, 1.2], [-5.4, -0.8, 1.2], [5.4, -0.8, 1.2]] },
  leviathan: { hp: 3800, r: 3.4, value: 2500, boss: 'Leviathan' },
  arm: { hp: 560, r: 1.5, value: 250, drop: 0.35 },
  zenith: { hp: 11000, r: 2, value: 4000, boss: 'Zenith', circles: [[0, 2, 1.4], [0, -0.8, 1.6], [-3, -0.6, 1.3], [3, -0.6, 1.3], [-5.6, -2.2, 1.2], [5.6, -2.2, 1.2]] },
};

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

Z.LEVELS = [
  // ==========================================================================
  {
    name: 'Redrock Reach', seed: 3, scroll: 9, length: 900, root: 45, boss: 'anvil',
    brief: 'Fuel depots line the canyon floor. Burn them, then deal with the bomber they feed.',
    target: { kind: 'depot', need: 6, label: 'Destroy 6 fuel depots', reward: 1200 },
    reward: 2000,
    palette: {
      clear: '#2c2730', fog: '#33303f', relief: 5,
      ground: ['#4c4047', '#56484b', '#5e4d4e', '#52444a'], bank: ['#6b5a52', '#64544f'], water: ['#2f4a5a', '#345262', '#2b4454'],
      mid: ['#6d5650', '#765d54', '#65504c'], midRim: '#8f7263',
      wall: ['#8a5f4e', '#6d4c47', '#9a6c56', '#5f4443'],
      top: ['#a17a66', '#ad866f', '#94705f', '#b9927a'], rim: '#ffd9a6',
      decor: { kinds: ['scrub', 'scrub', 'spires', 'crater'], plant: '#5d6650', stone: '#80665a', wall: '#8c7a70', roof: '#6b4f4c', road: '#3d363f', tall: 1.4 },
    },
    land: [[0, 0.1], [40, 0.35], [215, 0.4], [245, 0.95], [450, 0.9], [480, 0.25], [550, 0.6], [715, 0.6], [745, 1], [850, 1], [885, 0]],
    viaducts: [70, 345, 610],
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
      .one(430, 'gate', 0)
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
      .one(806, 'gate', 0)
      .one(846, 'hornet', 0, { gift: 'shield' })
      // ground forces
      .stream(62, 'tank', 3, 3, 4).stream(155, 'tank', -5, 3, 4).one(236, 'sam', 2).stream(312, 'tank', 0, 3, 4)
      .one(358, 'sam', -4).stream(515, 'tank', 6, 4, 4).one(585, 'sam', 5).stream(675, 'tank', -5, 3, 4).one(725, 'sam', 0).stream(790, 'tank', 3, 3, 4)
      .list,
  },
  // ==========================================================================
  {
    name: 'Glacier Line', seed: 8, scroll: 9.5, length: 1020, root: 43, boss: 'leviathan',
    brief: 'Supply planes are crossing the ice. Bring them down before they slip past you.',
    target: { kind: 'transport', need: 4, label: 'Shoot down 4 supply planes', reward: 2000 },
    reward: 3500,
    palette: {
      clear: '#16242f', fog: '#1b3140', relief: 5,
      ground: ['#3f5d6b', '#486977', '#385362'], bank: ['#6b8d9a', '#7497a4'], water: ['#142c3b', '#173242', '#122634'],
      mid: ['#54788a', '#5d8495', '#4b6c7e'], midRim: '#86aab8',
      wall: ['#4a7087', '#365568', '#5a849a', '#2f4a5c'],
      top: ['#93b6c4', '#a3c4d0', '#84a8b7', '#b4d1db'], rim: '#f2feff',
      decor: { kinds: ['pines', 'pines', 'spires'], plant: '#2f5a55', stone: '#7fa3b2', wall: '#8296a0', roof: '#4f5f6e', tall: 0.9 },
    },
    land: [[0, 0.15], [140, 0.5], [295, 0.45], [325, 0.95], [485, 0.9], [515, 0.2], [585, 0.6], [770, 0.35], [810, 1], [945, 0.95], [985, 0]],
    viaducts: [240, 700],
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
      .one(420, 'gate', 0)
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
      .one(895, 'gate', 0)
      .line(905, 'wasp', [-2, 2])
      .one(925, 'gate', 0, { gift: 'bomb' })
      .one(965, 'hornet', -6, { gift: 'repair' }).one(965, 'hornet', 6, { gift: 'power' })
      // ground forces
      .stream(80, 'tank', -5, 3, 4).one(136, 'sam', 3).stream(262, 'tank', 5, 3, 4).one(330, 'sam', -3)
      .stream(455, 'tank', 0, 4, 4).one(552, 'sam', 0).stream(600, 'tank', 6, 3, 4).one(702, 'sam', -6).stream(785, 'tank', -4, 4, 4).one(860, 'sam', 2)
      .list,
  },
  // ==========================================================================
  {
    name: 'Zone Z', seed: 14, scroll: 10, length: 1200, root: 41, boss: 'zenith',
    brief: 'The fortress itself. Its generators sit in the trench. Knock them out on the way in.',
    target: { kind: 'generator', need: 6, label: 'Destroy 6 generators', reward: 3000 },
    reward: 6000,
    palette: {
      clear: '#14111f', fog: '#1c1830', relief: 4,
      ground: ['#29233f', '#2f2847', '#251f37', '#342c4f'], bank: ['#463a5e', '#4d4066'], water: ['#5c2a55', '#66305c', '#53254d'],
      mid: ['#3d3560', '#443b69', '#372f57'], midRim: '#6a5f96',
      wall: ['#4d4371', '#393155', '#594e80', '#302948'],
      top: ['#6f669b', '#7a71a8', '#645b8d', '#867db5'], rim: '#d5c6ff',
      decor: { kinds: ['crater', 'spires', 'spires'], plant: '#4a3f6e', stone: '#5d5385', wall: '#5a5478', roof: '#38335a', road: '#1e1a2e', tall: 3 },
    },
    land: [[0, 0.25], [105, 0.3], [135, 0.95], [305, 0.95], [340, 0.3], [400, 0.6], [590, 0.5], [630, 1], [840, 1], [875, 0.45], [1035, 0.6], [1055, 1], [1145, 1], [1175, 0]],
    viaducts: [90, 420, 885, 1020],
    script: script()
      .stream(25, 'dart', -8, 5, 4, { turn: 1 }).stream(25, 'dart', 8, 5, 4, { turn: -1 })
      .one(48, 'generator', -7).one(60, 'generator', 7)
      .one(58, 'pinwheel', 0, { gift: 'power' })
      .line(88, 'wasp', [-9, -5, 5, 9])
      // trench one
      .one(150, 'flak', -4).one(170, 'generator', -6)
      .stream(172, 'viper', 0.7, 5, 4, { amp: 1.5 })
      .one(204, 'turret', 6).one(212, 'turret', 4)
      .one(230, 'generator', -5)
      .line(240, 'wasp', [-4, -1])
      .one(262, 'gate', 0).one(280, 'gate', 0, { gift: 'shield' })
      .one(312, 'hammer', -5).one(312, 'hammer', 5, { gift: 'repair' })
      // open
      .one(345, 'lancer', -6).one(345, 'lancer', 6)
      .one(352, 'generator', 0)
      .stream(365, 'viper', 0, 8, 3, { amp: 8 })
      // pillars
      .line(405, 'dart', [-8, 0, 8]).one(412, 'flak', 5)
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
      .one(682, 'flak', -4).one(702, 'generator', 6)
      .stream(706, 'viper', -2.4, 5, 4, { amp: 1.3 })
      .one(730, 'generator', -5)
      .one(752, 'turret', 5)
      .one(780, 'gate', 0).one(800, 'gate', 0).one(820, 'gate', 0, { gift: 'bomb' })
      .one(862, 'pinwheel', -6).one(862, 'pinwheel', 6, { gift: 'repair' })
      // last pillars
      .stream(895, 'dart', -9, 6, 3, { turn: 1 }).stream(905, 'dart', 9, 6, 3, { turn: -1 })
      .one(925, 'generator', 0)
      .one(930, 'mine', 5).one(948, 'mine', -5)
      .one(950, 'hammer', 0, { gift: 'power' })
      .line(975, 'wasp', [-8, -4, 0, 4, 8])
      .one(995, 'flak', 0)
      .one(1012, 'lancer', -6).one(1012, 'hornet', 5)
      // gatehouse
      .one(1070, 'turret', -5).one(1075, 'turret', 5)
      .stream(1080, 'viper', -1, 6, 4, { amp: 3 })
      .one(1112, 'generator', 5)
      .one(1140, 'gate', 0, { gift: 'shield' })
      .one(1158, 'hornet', 0, { gift: 'repair' })
      // ground forces
      .stream(75, 'tank', 0, 4, 4).one(140, 'sam', 5).stream(195, 'tank', -4, 3, 4).one(292, 'sam', 0).stream(330, 'tank', 5, 4, 4)
      .one(430, 'sam', 0).stream(545, 'tank', -5, 4, 4).one(610, 'sam', -5).one(612, 'sam', 5).stream(690, 'tank', 0, 3, 4).one(765, 'sam', -3)
      .stream(880, 'tank', 4, 4, 4).one(985, 'sam', -5).stream(1055, 'tank', 0, 3, 4).one(1125, 'sam', 3)
      .list,
  },
];
