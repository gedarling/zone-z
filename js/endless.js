// Endless mode: sectors made up as you go, one after another until you are shot down.
//
// Each sector borrows the look, music and boss of one of the zones. The land and the
// enemies are new every time, but the enemies come in the hand-made formations below.
// Everything about a run follows from its seed.
'use strict';

Z.endless = (() => {
  // where: 'open' keeps a formation out of gorges. `from` is the first sector it can appear
  // in, and `len` is how much distance it takes up. s is 1 or -1, to mirror it. t is true
  // between walls.
  const AIR = [
    { len: 20, where: 'open', put: (a, Y, s) => a.stream(Y, 'dart', -8 * s, 5, 4, { turn: s }) },
    { len: 24, where: 'open', from: 2, put: (a, Y, s) => a.stream(Y, 'dart', -9 * s, 5, 4, { turn: s }).stream(Y + 8, 'dart', 9 * s, 5, 4, { turn: -s }) },
    { len: 12, where: 'open', put: (a, Y) => a.line(Y, 'dart', [-8, -3, 3, 8]) },
    { len: 24, put: (a, Y, s, t) => a.stream(Y, 'viper', 0, t ? 5 : 6, 4, { amp: t ? 2.5 : 6 }) },
    { len: 22, where: 'open', from: 3, put: (a, Y, s) => a.stream(Y, 'viper', -5 * s, 5, 4, { amp: 3 }).stream(Y + 4, 'viper', 5 * s, 5, 4, { amp: 3 }) },
    { len: 14, put: (a, Y, s, t) => a.line(Y, 'wasp', t ? [-4, 0, 4] : [-8, 0, 8]) },
    { len: 18, where: 'open', from: 4, put: (a, Y) => a.line(Y, 'wasp', [-9, -5, 0, 5, 9]) },
    { len: 20, from: 3, put: (a, Y, s, t) => a.line(Y, 'wasp', t ? [-3, 3] : [-6, 6]).stream(Y + 6, 'dart', 0, 4, 3, { amp: 2 }) },
  ];
  // Bigger aircraft, one of which carries a power-up.
  const LEADERS = [
    { len: 16, put: (a, Y, s, t, gift) => a.one(Y, 'hornet', 0, gift) },
    { len: 18, put: (a, Y, s, t, gift) => a.one(Y, 'hammer', 0, gift) },
    { len: 18, put: (a, Y, s, t, gift) => a.one(Y, 'lancer', 0, gift) },
    { len: 20, from: 2, put: (a, Y, s, t, gift) => a.one(Y, 'pinwheel', 0, gift) },
    { len: 22, where: 'open', from: 2, put: (a, Y, s, t, gift) => a.one(Y, 'hornet', -5 * s, gift).one(Y, 'lancer', 5 * s) },
    { len: 24, where: 'open', from: 3, put: (a, Y, s, t, gift) => a.one(Y, 'hammer', 5 * s, gift).one(Y + 4, 'pinwheel', -5 * s) },
    { len: 24, where: 'open', from: 5, put: (a, Y, s, t, gift) => a.one(Y, 'pinwheel', -5 * s, gift).one(Y, 'pinwheel', 5 * s).line(Y + 10, 'wasp', [-8, 0, 8]) },
    { len: 24, where: 'open', from: 6, put: (a, Y, s, t, gift) => a.line(Y, 'lancer', [-6, 6]).one(Y + 5, 'hammer', 0, gift) },
  ];
  const MINES = [
    { len: 34, from: 2, put: (a, Y, s) => a.one(Y, 'mine', -5 * s).one(Y + 14, 'mine', 4 * s).one(Y + 28, 'mine', -2 * s).line(Y + 20, 'dart', [-6, 6]) },
  ];
  const TURRETS = { put: (a, Y, s) => a.one(Y, 'turret', -5 * s).one(Y + 8, 'turret', 4 * s) };
  const FLAK = { put: (a, Y, s) => a.one(Y, 'flak', 4 * s) };
  const TANKS = { put: (a, Y, s) => a.stream(Y, 'tank', -4 * s, 3, 4) };
  const SAM = { put: (a, Y, s) => a.one(Y, 'sam', 3 * s) };
  const LASERTANK = { from: 2, put: (a, Y, s) => a.one(Y, 'lasertank', -4 * s) };
  const LASERTANKS = { from: 4, put: (a, Y, s) => a.one(Y, 'lasertank', -5 * s).one(Y + 6, 'lasertank', 5 * s) };
  const FLAKCANNON = { from: 2, put: (a, Y, s) => a.one(Y, 'flakcannon', -3 * s) };
  const BATTERY = { from: 4, put: (a, Y, s) => a.one(Y, 'flakcannon', 0).one(Y + 6, 'sam', 6 * s) };

  // What belongs to each theme. `most` is how built up its land gets.
  const THEMES = {
    canyon: { most: 1, air: [], ground: [
      { put: (a, Y, s) => a.one(Y, 'depot', -6 * s).one(Y + 6, 'turret', 3 * s) },
      { put: (a, Y, s) => a.one(Y, 'depot', 5 * s).one(Y + 12, 'depot', -5 * s) },
      TURRETS, FLAK, TANKS, SAM, LASERTANK] },
    floes: { most: 0.95, air: [
      { len: 20, put: (a, Y, s, t) => a.one(Y, 'transport', t ? 0 : 5 * s).line(Y + 8, 'dart', t ? [-3, 3] : [-9, 9]) },
      { len: 26, where: 'open', from: 3, put: (a, Y, s) => a.one(Y, 'transport', -7 * s).one(Y + 12, 'transport', 7 * s) },
      ...MINES], ground: [TURRETS, FLAK, TANKS, SAM] },
    harbor: { most: 0.44, air: MINES, ground: [
      { put: (a, Y, s) => a.one(Y, 'freighter', -5 * s) },
      { put: (a, Y, s) => a.one(Y, 'freighter', 4 * s).one(Y + 12, 'submarine', -4 * s) },
      { from: 2, put: (a, Y) => a.one(Y, 'submarine', -5).one(Y + 6, 'submarine', 5) },
      { put: (a, Y, s) => a.one(Y, 'turret', 4 * s) }, SAM] },
    jungle: { most: 1, air: MINES, ground: [
      { put: (a, Y, s) => a.one(Y, 'relay', 5 * s).one(Y + 10, 'turret', -4 * s) },
      { from: 2, put: (a, Y, s) => a.one(Y, 'relay', -4 * s).one(Y + 10, 'lasertank', 4 * s) },
      FLAK, TANKS, SAM, LASERTANK, LASERTANKS] },
    clouds: { most: 0.48, air: [
      { len: 14, put: (a, Y, s, t) => a.line(Y, 'raider', t ? [-3, 3] : [-6, 0, 6]) },
      { len: 14, put: (a, Y, s) => a.one(Y, 'raider', 4 * s).one(Y + 6, 'raider', -4 * s) },
      { len: 16, put: (a, Y, s, t) => a.one(Y, 'balloon', t ? 0 : 3 * s, { chain: 2, span: t ? 5 : 6 }) },
      { len: 18, where: 'open', from: 2, put: (a, Y, s) => a.one(Y, 'balloon', -4 * s, { chain: 3, span: 5 }) },
      { len: 20, where: 'open', from: 5, put: (a, Y) => a.one(Y, 'balloon', 0, { chain: 4, span: 5 }) }], ground: [] },
    city: { most: 1, air: MINES, ground: [
      { put: (a, Y, s) => a.one(Y, 'searchlight', 5 * s) },
      { from: 2, put: (a, Y, s) => a.one(Y, 'searchlight', -4 * s).one(Y + 10, 'flakcannon', 4 * s) },
      TURRETS, TANKS, SAM, LASERTANK, FLAKCANNON, BATTERY] },
    fortress: { most: 1, air: MINES, ground: [
      { put: (a, Y, s) => a.one(Y, 'generator', -5 * s).one(Y + 10, 'turret', 5 * s) },
      { put: (a, Y, s) => a.one(Y, 'generator', 6 * s).one(Y + 14, 'generator', -6 * s) },
      TURRETS, TANKS, SAM, LASERTANKS, FLAKCANNON, BATTERY] },
  };
  const GIFTS = ['power', 'repair', 'shield', 'drones', 'bomb'];
  const CITADEL_FROM = 5; // it is a long fight, so not too soon
  const handMade = n => n % 3 === 0; // the other bosses are made up by Z.forge

  const begin = (seed = Math.floor(Math.random() * 1e6)) => ({ seed, sector: 1, past: [], hull: '', said: [], up: {}, score: 0, bosses: 0, kills: 0, distance: 0, prize: false,
    redeals: 0, shown: [], rebuys: 0, solo: 0, spent: 0 }); // redeals and shown: since the last boss. solo: the sector of the first buy-back

  // Bosses were made for planes at different points in the game. This brings their health
  // most of the way to what suits sector n, but leaves the big ones bigger.
  // Some are hard to get shots into, or easy, so EVEN makes the fights a similar length.
  const EVEN = { dreadnought: 0.6, hydra: 0.8, blackout: 0.85, anvil: 1.35 };
  function heft(type, n) {
    const info = Z.ENEMIES[type], total = info.hp + (info.guns ? 4 * Z.ENEMIES[info.guns].hp : 0);
    return (3500 * (1 + 0.4 * (n - 1)) / total) ** 0.7 * (EVEN[type] || 1) * Z.rules.tough(n) / (1 + 0.28 * (n - 1));
  }

  // The next sector of a run. Themes don't come back until three others have been.
  function sector(run) {
    const n = run.sector;
    let count = 0;
    const roll = () => Z.hash(run.seed, n, ++count), between = (a, b) => a + roll() * (b - a), pick = list => list[Math.floor(roll() * list.length)];
    const zone = pick(Z.LEVELS.filter(l => !run.past.slice(-3).includes(l.theme) && (!handMade(n) || n >= CITADEL_FROM || l.boss !== 'citadel')));
    run.past.push(zone.theme);
    const theme = THEMES[zone.theme], length = 560 + Math.floor(between(0, 80));

    // Stretches of open ground, broken ground and gorge, never two gorges running.
    const land = [[0, 0.05]], gorges = [];
    let Y = Math.floor(between(50, 90)), last = 1;
    while (Y < length - 110) {
      const kind = last === 2 ? Math.floor(between(0, 2)) : last === 0 ? 1 + Math.floor(between(0, 2)) : pick([0, 2, 2]);
      const long = Math.min(between(95, 150), length - 60 - Y), dense = theme.most * [between(0.1, 0.3), between(0.45, 0.62), between(0.92, 1)][kind];
      land.push([Y + 25, dense], [Y + long, dense]);
      if (kind === 2) gorges.push([Y - 5, Y + long + 25]);
      Y += long;
      last = kind;
    }
    land.push([length - 25, 0]);
    const tight = at => gorges.some(([from, to]) => at > from && at < to);

    const a = script(), side = () => roll() < 0.5 ? -1 : 1;
    let previous = null;
    const suits = (f, t, at) => n >= (f.from || 1) && (!f.where || !t) && at + (f.len || 0) < length - 5; // all of it has to arrive before the boss
    const choose = (list, t, at) => {
      const fits = list.filter(f => suits(f, t, at));
      const fresh = fits.filter(f => f !== previous);
      return previous = pick(fresh.length ? fresh : fits);
    };
    // The air and the ground each keep their own time. Gaps close up as sectors go by.
    let gifts = Math.floor(between(0, GIFTS.length)), leaders = 0;
    for (let at = 25, k = 1; at < length - 30; k++) {
      const t = tight(at) || tight(at + 20), leader = k % 3 === 0;
      const local = theme.air.filter(f => suits(f, t, at));
      const f = choose(leader ? LEADERS : local.length && roll() < 0.4 ? local : AIR, t, at);
      const lead = leader && ++leaders % 4 ? { gift: GIFTS[gifts++ % GIFTS.length] } : {};
      // Escorts circle too wide for a gorge.
      if (leader && n >= Z.ELITE.from && roll() < Z.rules.elites(n)) lead.elite = pick(Z.ELITE.traits.filter(trait => !t || trait !== 'escort'));
      f.put(a, Math.round(at), side(), t, lead);
      at += f.len + Math.max(3, between(14, 20) - 1.4 * n);
    }
    if (theme.ground.length) for (let at = 45; at < length - 35;) {
      choose(theme.ground, tight(at), at).put(a, Math.round(at), side());
      at += Math.max(17, between(38, 48) - n * 2.5);
    }

    // Made-up bosses are a little quicker to beat than hand-made ones, which are the big events.
    const plan = handMade(n) ? null : Z.forge.design(n, zone.theme, Z.rules.bossHealth(n), roll, run.hull, run.said);
    if (plan) run.hull = plan.hull;
    return {
      name: `Sector ${n}`, place: zone.name, theme: zone.theme, palette: zone.palette, boss: plan ? 'forged' : zone.boss, plan, heft: plan ? 1 : heft(zone.boss, n),
      tough: Z.rules.tough(n), sting: Z.rules.sting(n),
      tier: 0.45 * (n - 1) + 0.06 * (n - 1) ** 2, seed: Math.floor(between(1, 5000)), scroll: Math.min(10.5, 9 + 0.15 * (n - 1)), length, land, script: a.list,
    };
  }

  // ---- Upgrade cards -------------------------------------------------------
  // A run starts with a basic plane. Before launch and after each boss you take one of
  // three cards, one from each hangar tree. run.up holds the level of everything taken.
  const NOTES = {
    armor: l => `${100 + l * 25} armor, and repairs what it adds`,
    bomb: l => `Carry up to ${4 + l} bombs. One more now, and 2 after each boss`,
  };
  const BIG = { laser: { id: 'twin', name: 'Twin laser', note: 'Two beams at once' }, bomb: { id: 'superBomb', name: 'Super bombs', note: 'More than double the damage, and clears all bullets for 2 seconds' } };
  function deal(run) {
    const n = run.bosses, big = n > 0 && n % 3 === 0, jump = big ? 2 : 1;
    let count = 0;
    // After a redeal, cards you haven't been shown since the last boss come first.
    const pick = list => {
      const fresh = list.filter(c => !run.shown.includes(c.id)), from = fresh.length ? fresh : list;
      return list.splice(list.indexOf(from[Math.floor(Z.hash(run.seed, 500 + n + 1000 * run.redeals, ++count) * from.length)]), 1)[0];
    };
    const piles = Z.TREES.map(tree => [...tree.steps.flatMap(step => {
      const sides = step.options || [step], taken = sides.find(o => run.up[o.id]);
      return sides.filter(o => o.id !== 'contract' && (!taken || o === taken) && (run.up[o.id] || 0) < step.costs.length).map(o => {
        const from = run.up[o.id] || 0, level = Math.min(step.costs.length, from + jump);
        const note = NOTES[o.id] ? NOTES[o.id](level) : o.id === 'cannon' ? o.notes.slice(from, level).join('. ') : o.notes[level - 1];
        return { id: o.id, name: o.name, group: tree.name, from, level, most: step.costs.length, note };
      });
    }), ...Z.EXTRAS.filter(x => x.tree === tree.id && run.up[x.needs] && (run.up[x.id] || 0) < x.notes.length).map(x => {
      const from = run.up[x.id] || 0, level = Math.min(x.notes.length, from + jump);
      return { id: x.id, name: x.name, group: tree.name, from, level, most: x.notes.length, note: x.notes[level - 1] };
    })]);
    // A tree with nothing left to fit goes on to cards that only add to the numbers.
    // The laser and bombs have their own, from when they are fully upgraded.
    Z.TREES.forEach((tree, i) => {
      const full = !piles[i].length;
      for (const s of Z.STATS) if (s.tree === tree.id && (s.needs ? run.up[s.needs] >= s.level : full)) {
        const from = run.up[s.id] || 0, level = from + jump;
        piles[i].push({ id: s.id, name: s.name, group: tree.name, from, level, most: 0, note: s.note(() => level) });
      }
    });
    // Every third boss, the weapon you fire yourself can take its last step.
    const special = big && Object.keys(BIG).find(id => run.up[id] && !run.up[BIG[id].id]);
    const cards = piles.map((pile, i) => !i && special ? { ...BIG[special], group: Z.TREES[0].name, from: 0, level: 1, most: 1 } : pile.length ? pick(pile) : null).filter(Boolean);
    const rest = piles.flat();
    while (cards.length < 3 && rest.length) cards.push(pick(rest));
    if (cards.length < 3) cards.push({ id: 'patch', name: 'Full repair', group: 'Utility', from: 0, level: 1, most: 0, note: 'Back to full armor' });
    return { big, cards };
  }
  const take = (run, card) => { run.up[card.id] = card.level; run.redeals = 0; run.shown = []; };
  // What a run looks like after paying for other cards, or null if there are no others to offer.
  function redeal(run) {
    const now = deal(run).cards.map(c => c.id), next = { redeals: run.redeals + 1, shown: [...run.shown, ...now] };
    return deal({ ...run, ...next }).cards.some(c => !now.includes(c.id)) ? next : null;
  }

  const open = () => Z.LEVELS.every((_, i) => Z.save.data.earned[i + 'clear']);
  const km = distance => Math.round(distance / 40);

  // What a finished run changes in the saved records. `now` is the run in the same shape.
  function record(old, run, time) {
    const score = Math.floor(run.score), now = { sector: run.sector, distance: Math.round(run.distance), time: Math.round(time), bosses: run.bosses, rebuys: run.rebuys };
    const best = score > 0 && score > (old?.score || 0), far = now.distance > (old?.distance || 0);
    const saved = {
      ...(far || !old ? now : old), score: best ? score : old?.score || 0,
      deep: Math.max(run.sector, old?.deep || 0), solo: Math.max(run.solo || run.sector, old?.solo || 0),
    };
    return { score, now, best, far, saved };
  }

  return { record, begin, sector, deal, redeal, take, open, km };
})();
