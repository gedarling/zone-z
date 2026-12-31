// Quick checks of the rules, without a flight, a drawing or a menu. Only the files in $logic in
// browser.ps1 are loaded, so these also prove that those files stand on their own.
(() => {
  const o = [], pre = document.createElement('pre'); pre.id = 'out'; document.body.append(pre);
  const ok = (name, good) => o.push(`${good ? 'PASS' : 'FAIL'} ${name}`);
  const same = (name, got, want) => ok(`${name}${JSON.stringify(got) === JSON.stringify(want) ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`, JSON.stringify(got) === JSON.stringify(want));
  // Checks that hold for many cases report the first few that broke them.
  const none = (name, bad) => ok(`${name}${bad.length ? `: ${[...new Set(bad)].slice(0, 5).join(', ')}` : ''}`, !bad.length);
  const R = Z.rules, E = Z.endless, F = Z.forge, has = (levels = {}) => id => levels[id] || 0, round = (n, by = 1000) => Math.round(n * by) / by;
  const steps = Z.UPGRADES.flatMap(s => (s.options || [s]).map(side => ({ ...side, costs: s.costs }))), step = id => steps.find(s => s.id === id);
  const levels = (id, f) => [0, ...step(id).costs.map((_, i) => i + 1)].map(n => round(f(has({ [id]: n }))));
  const numbers = id => step(id).notes.map(n => +n.replace(/,/g, '').match(/\d+/)[0]); // the first number in each note

  // ---- Upgrades: what the hangar says is what you get ----
  none('every upgrade has a price and a note for each level, and prices rise', steps.flatMap(s => s.costs.length === s.notes.length && s.costs.every((c, i) => c > (s.costs[i - 1] || 0)) ? [] : s.id));
  ok('no upgrade is listed twice', new Set(steps.map(s => s.id)).size === steps.length);
  same('armor notes', levels('armor', R.armor).slice(1), numbers('armor'));
  same('shield notes', levels('shield', R.shield).slice(1), numbers('shield'));
  same('shield recharges faster where the notes say so', levels('shield', R.recharge), [7, 7, 10, 10, 13]);
  same('bomb bay notes', levels('bomb', R.bombs).slice(1), numbers('bomb'));
  same('engine notes', levels('engine', up => (R.speed(up, 1) / R.speed(has(), 1) - 1) * 100).slice(1), numbers('engine'));
  same('rapid feed notes', levels('rapid', up => (R.fireRate(up) - 1) * 100).slice(1), numbers('rapid'));
  same('piercing notes', levels('pierce', up => (R.pierced(up, 1) - 1) * 100).slice(1), step('pierce').notes.map(n => +n.match(/(\d+)%/)[1]));
  same('ram plating notes', levels('plating', up => (1 - R.impact(up)) * 100).slice(1), numbers('plating'));
  same('salvage contract notes', levels('contract', up => R.pay(up, 1000) / 10 - 100).slice(1), numbers('contract'));
  same('supply beacon notes', levels('beacon', up => (R.luck(up, 1) - 1) * 100).slice(1), numbers('beacon'));
  same('big laser notes', Z.LASER.recharge.slice(1), numbers('laser'));
  same('magnet reaches further', levels('magnet', up => R.magnet(up, 1)), [3.4, 7, 14]);
  ok('weapon tables have a row for every level', Z.CANNON.length === 9 && Z.WING.length === step('wing').costs.length + 1 && Z.MISSILE.length === step('missile').costs.length + 1);

  // ---- Weapons ----
  const damage = (levels, boost) => R.cannon(has(levels), boost).reduce((sum, [, , d]) => sum + d, 0);
  none('every cannon level and boost hits harder than the last', [0, 1, 2, 3, 4].flatMap(cannon => [1, 2, 3, 4, 5, 20].flatMap(boost => damage({ cannon }, boost) > damage({ cannon }, boost - 1) ? [] : `cannon ${cannon} boost ${boost}`)));
  ok('boosts past +3 add 6% each', Math.abs(damage({}, 8) / damage({}, 3) - 1.3) < 1e-9);
  { const before = JSON.stringify(Z.CANNON); R.cannon(has({ cannon: 4 }), 12); ok('boosts leave the weapon table alone', JSON.stringify(Z.CANNON) === before); }
  same('bombs you can carry in endless', levels('bomb', up => R.bombRoom(up, true)), [4, 5, 6, 7]);
  same('and in the zones', levels('bomb', up => R.bombRoom(up, false)), [6, 6, 6, 6]);
  same('bombs back after a boss', levels('bomb', R.bombsBack), [1, 2, 2, 2]);
  same('bomb damage', [[false, false], [false, true], [true, false], [true, true]].map(([big, endless]) => Object.values(R.bombDamage(big, endless))), [[220, 130], [220, 130], [800, 400], [550, 300]]);

  // ---- Enemies and pickups ----
  const { hornet, anvil, pod } = Z.ENEMIES;
  same('enemy health in the zones', [0, 1, 2].map(tier => R.health(hornet, { tier })), [75, 112.5, 150]);
  same('bosses and their parts go by heft', [R.health(anvil, { tier: 2 }), R.health(anvil, { tier: 2, heft: 1.5, tough: 9 }), R.health(pod, { tier: 2, heft: 2, tough: 9 })], [2700, 4050, 600]);
  same('and everything else in endless by tough', R.health(hornet, { tier: 9, heft: 3, tough: 2 }), 150);
  same('bullet damage rises with the tier, up to a point', [0, 1, 10, 30].map(tier => round(R.bulletDamage({ tier }, 1))), [12, 14.4, 36, 36]);
  ok('and is lower on a wide field, where more are fired', R.bulletDamage({ tier: 1 }, 2) < R.bulletDamage({ tier: 1 }, 1));
  { const run = E.begin(3), hits = Array.from({ length: 40 }, (_, i) => R.bulletDamage(E.sector(Object.assign(run, { sector: i + 1 })), 1)); ok('in endless bullets hurt more every sector', hits.every((h, i) => !i || h > hits[i - 1])); same('but not by much more late on', [11, 21, 31].map(n => round(hits[n - 1], 10)), [36, 46.8, 57.6]); }
  same('and enemy health up to sector 13 is as it was tuned', [1, 5, 9, 13].map(n => round(R.tough(n))), [1, 2.12, 3.24, 4.36]);
  { const p = { power: 0, armor: 100, maxArmor: 100, bombs: 2, drones: 0 }, odds = more => R.odds({ ...p, ...more }, 6);
    ok('no repairs at full armor, and most when badly hurt', odds().repair === 0 && odds({ armor: 90 }).repair > 0 && odds({ armor: 40 }).repair > odds({ armor: 90 }).repair);
    ok('no cannon boosts at +3', odds({ power: 2 }).power > 0 && odds({ power: 3 }).power === 0);
    ok('no bombs when nearly full, no drones while you have them', odds({ bombs: 4 }).bomb > 0 && odds({ bombs: 5 }).bomb === 0 && odds({ drones: 5 }).drones === 0); }
  none('every enemy is worth something and has a size', Object.entries(Z.ENEMIES).flatMap(([k, e]) => e.hp > 0 && e.r > 0 && e.value > 0 ? [] : k));

  // ---- The zones ----
  const gifts = ['power', 'repair', 'shield', 'drones', 'bomb'];
  const wrong = (tag, L) => L.script.flatMap(e => !Z.ENEMIES[e.type] ? `${tag} unknown ${e.type}` : !(e.Y >= 0 && e.Y < L.length) ? `${tag} ${e.type} at ${e.Y}` : Math.abs(e.x) > 12 ? `${tag} ${e.type} off the side` : e.gift && !gifts.includes(e.gift) ? `${tag} gift ${e.gift}` : []);
  none('zone enemies exist, and arrive on the field before the boss', Z.LEVELS.flatMap(L => wrong(L.name, L)));
  ok('zones get tougher in order', Z.LEVELS.every((L, i) => !i || L.tier > Z.LEVELS[i - 1].tier));
  none('every zone has a boss', Z.LEVELS.flatMap(L => Z.ENEMIES[L.boss]?.boss ? [] : L.name));

  // ---- Endless sectors ----
  { const bad = [], early = [], themes = new Set(); let last = 0;
    for (let r = 0; r < 60; r++) { const run = E.begin(r * 977 + 5), again = E.begin(r * 977 + 5), seen = [];
      for (let n = 1; n <= 30; n++) { run.sector = again.sector = n; const L = E.sector(run), tag = `run ${r} sector ${n}`; themes.add(L.theme);
        if (JSON.stringify(L) !== JSON.stringify(E.sector(again))) bad.push(`${tag} differs with the same seed`);
        if (seen.slice(-3).includes(L.theme)) bad.push(`${tag} repeats ${L.theme}`); seen.push(L.theme);
        if (L.length < 560 || L.length > 640 || L.script.length < 25) bad.push(`${tag} is ${L.length} long with ${L.script.length} enemies`);
        if (L.land.some(([, h]) => !(h >= 0 && h <= 1)) || L.land.at(-1)[1] !== 0) bad.push(`${tag} land`);
        if ((n % 3 === 0) === !!L.plan || L.boss !== (L.plan ? 'forged' : Z.LEVELS.find(z => z.theme === L.theme).boss)) bad.push(`${tag} boss ${L.boss}`);
        if (L.boss === 'citadel' && n < 5) early.push(tag);
        if (!(L.heft > 0 && L.tough >= 1 && L.tier >= 0)) bad.push(`${tag} strength`);
        if (r === 0) { if (L.tough <= last) bad.push(`${tag} is no tougher`); last = L.tough; }
        bad.push(...wrong(tag, L)); } }
    none('1,800 sectors keep the rules', bad); none('no Citadel before sector 5', early); ok('every theme turns up', themes.size === Z.LEVELS.length); }

  // ---- Made-up bosses ----
  { const bad = [], used = { hulls: new Set(), kinds: new Set(), last: new Set(), names: new Set() };
    for (let r = 0; r < 300; r++) { const run = E.begin(r * 577 + 3); let before = '';
      for (const n of [1, 2, 4, 5, 7, 8, 10, 11]) { run.sector = n; const d = E.sector(run).plan, H = F.HULLS[d.hull], spots = d.pods.map(p => p.at), apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d.hull === before) bad.push('same hull twice'); before = d.hull;
        used.hulls.add(d.hull); used.last.add(d.last); used.names.add(d.name); d.pods.forEach(p => used.kinds.add(p.kind));
        if (/undefined/.test(d.name)) bad.push('name'); if (d.pods.length < 2 || d.pods.length > 6) bad.push(`${d.pods.length} pods`); if (d.groups < 2) bad.push('one kind of pod');
        for (const p of d.pods) { const P = F.PODS[p.kind]; if (n < (P.from || 1)) bad.push(`early ${p.kind}`); if (P.lone && p.at[0]) bad.push(`${p.kind} off the middle`); if (p.at[0] && !d.pods.some(q => q.kind === p.kind && q.at[0] === -p.at[0] && q.at[1] === p.at[1])) bad.push(`lopsided ${d.hull}`); if (apart(p.at, H.core) < 2.6) bad.push(`pod on the core of ${d.hull}`); }
        if (spots.some((a, i) => spots.some((b, j) => i < j && apart(a, b) < 2.6))) bad.push(`pods touch on ${d.hull}`);
        if (Math.abs((d.hp + d.pods.reduce((a, p) => a + p.hp, 0)) / (R.bossHealth(n)) - 1) > 1e-6) bad.push('health');
        if (d.opens < 1 || d.opens >= d.pods.length) bad.push(`opens at ${d.opens} of ${d.pods.length}`); } }
    none('2,400 made-up bosses keep the rules', bad); ok('every hull, pod and last attack is used', used.hulls.size === Object.keys(F.HULLS).length && used.kinds.size === Object.keys(F.PODS).length && used.last.size === 4 && used.names.size > 150); }

  // ---- Upgrade cards ----
  { const bad = [], firsts = new Set(); let ran = 0, special = 0; const powers = { focus: 0, payload: 0 };
    for (let r = 0; r < 400; r++) { const run = E.begin(r * 131 + 7);
      for (let k = 0; k < 45; k++) { run.bosses = k; const d = E.deal(run), c = d.cards;
        if (JSON.stringify(d) !== JSON.stringify(E.deal(run))) bad.push('not repeatable');
        if (c.length !== 3) bad.push(`${c.length} cards`);
        if (c.some(x => Z.STATS.some(s => s.id === x.id))) ran++;
        if (!k) firsts.add(c[0].id);
        if (c.length > 3 || new Set(c.map(x => x.id)).size !== c.length) bad.push('the same card twice');
        if (k < 5 && new Set(c.map(x => x.group)).size !== 3) bad.push('not one from each tree');
        if (d.big !== (k > 0 && k % 3 === 0)) bad.push('big deal at the wrong time');
        for (const x of c) {
          if (x.id === 'contract') bad.push('credits are no use here'); if (!x.name || !x.note || /undefined|NaN/.test(x.note)) bad.push(`note of ${x.id}`);
          if (x.id === 'twin' || x.id === 'superBomb') { special++; if (!run.up[x.id === 'twin' ? 'laser' : 'bomb']) bad.push(`${x.id} without its weapon`); continue; }
          if (x.id === 'patch') { if (k < 15) bad.push('a repair too soon'); continue; }
          const stat = Z.STATS.find(s => s.id === x.id), extra = Z.EXTRAS.find(s => s.id === x.id), tree = (stat || extra) && Z.TREES.find(t => t.id === (stat || extra).tree);
          if (extra && !run.up[extra.needs]) bad.push(`${x.id} before ${extra.needs}`);
          if (stat) { if (x.id in powers) powers[x.id]++; const full = stat.needs ? run.up[stat.needs] === step(stat.needs).costs.length : tree.steps.every(s => (s.options || [s]).some(o => o.id === 'contract' || run.up[o.id] === s.costs.length)) && Z.EXTRAS.every(e => e.tree !== tree.id || !run.up[e.needs] || run.up[e.id] === e.notes.length); if (!full) bad.push(`${x.id} before the rest`); if (x.from !== (run.up[x.id] || 0) || x.level !== x.from + (d.big ? 2 : 1)) bad.push(`levels of ${x.id}`); continue; }
          if (x.from !== (run.up[x.id] || 0) || x.level <= x.from || x.level > x.most || x.level - x.from > (d.big ? 2 : 1)) bad.push(`levels of ${x.id}`);
          if (Z.UPGRADES.some(s => s.options?.some(a => a.id === x.id) && s.options.some(a => a.id !== x.id && run.up[a.id]))) bad.push('both sides of a fork');
          if (x.id === 'bomb' && +x.note.match(/\d+/)[0] !== R.bombRoom(has({ bomb: x.level }), true)) bad.push('bomb bay note'); if (x.id === 'armor' && +x.note.match(/\d+/)[0] !== R.armor(has({ armor: x.level }))) bad.push('armor note'); }
        E.take(run, c[Math.floor(Z.hash(r, k, 3) * c.length)]); } }
    none('cards keep the rules for 45 deals', bad); ok(`and never run out: ${ran} deals with a stat card`, ran > 4000 && special > 100); ok('laser and bomb power are both dealt', powers.focus > 200 && powers.payload > 200); none('endless cards are not sold in the hangar', [...Z.EXTRAS, ...Z.STATS].flatMap(x => steps.some(s => s.id === x.id) ? x.id : [])); ok('any weapon can come first', firsts.size === 7); }

  // ---- Spending credits in endless ----
  { const P = R.prices, bad = []; for (let n = 1; n < 40; n++) { for (const f of [P.redeal(n, 0), P.repair(n, 25), P.bomb(n), P.buyBack(n, 0)]) if (f % 50 || f <= 0) bad.push(`price ${f}`); if (P.redeal(n, 1) !== 2 * P.redeal(n, 0) || P.buyBack(n, 3) !== 8 * P.buyBack(n, 0) || P.buyBack(n + 1, 0) <= P.buyBack(n, 0) || P.bomb(n + 1) <= P.bomb(n) || P.repair(n + 1, 25) <= P.repair(n, 25)) bad.push(`prices at ${n}`); }
    none('prices rise with the sector, and double each time', bad); same('what a way back in costs', [7, 18].map(n => [P.buyBack(n, 0), P.buyBack(n, 1)]), [[32000, 64000], [54000, 108000]]); }
  { const bad = []; let none0 = 0; for (let r = 0; r < 200; r++) { const run = E.begin(r * 77 + 3); for (let k = 1; k < 45; k++) { run.bosses = k; const first = E.deal(run).cards.map(c => c.id), next = E.redeal(run); if (next) { Object.assign(run, next); const c = E.deal(run).cards; if (c.length !== 3 || new Set(c.map(x => x.id)).size !== 3) bad.push('three different cards'); if (c.every(x => first.includes(x.id))) bad.push('nothing new'); if (k < 5 && c.some(x => first.includes(x.id) && x.id !== 'twin' && x.id !== 'superBomb')) bad.push(`shown twice at ${k}`); E.take(run, c[r % 3]); if (run.redeals || run.shown.length) bad.push('not reset'); } else { none0++; E.take(run, E.deal(run).cards[r % 3]); } } }
    none('a redeal brings other cards', bad); }

  // ---- Endless cards and elites ----
  { const extra = id => Z.EXTRAS.find(x => x.id === id), at = (id, f) => [0, 1, 2, 3].map(n => round(f(has({ [id]: n }))));
    same('burning rounds notes', at('flame', up => R.flame(up) * 100).slice(1), extra('flame').notes.map(n => +n.match(/(\d+)%/)[1]));
    same('explosive warheads get wider and stronger', Z.BLAST.slice(1).map(b => [b.r, b.share]), [[2.5, 0.5], [3.2, 0.75], [4, 1]]);
    same('chain lightning notes', extra('chain').notes.map(n => +n.match(/\d+/)[0]), [1, 2, 3]); ok('at half damage', Z.CHAIN.share === 0.5);
    same('live shield notes', at('shock', up => R.shock(up, Z.ENEMIES.hornet, { tough: 2 })), [0, 60, 120, 180]); same('and bosses shrug most of it off', R.shock(has({ shock: 1 }), Z.ENEMIES.anvil, { tough: 2 }), 15); ok('and what a shock costs', extra('shock').notes[0].includes(`${Z.SHOCK.cost} shield`));
    same('stat cards add up', [0, 1, 10].map(n => [round(R.might(has({ might: n }))), round(R.guard(has({ guard: n })))]), [[1, 1], [1.05, 0.952], [1.5, 0.667]]); same('and say so', Z.STATS.map(s => +s.note(() => 10).match(/(\d+)%/)[1]), [50, 33, 500, 250]); same('laser and bomb power', [0, 1, 4].map(n => [R.focus(has({ focus: n })), R.payload(has({ payload: n }))]), [[1, 1], [1.5, 1.25], [3, 2]]);
    const bad = [], traits = new Set(); let early = 0, count = [0, 0], groups = 0; for (let r = 0; r < 60; r++) { const run = E.begin(r * 977 + 5); for (let n = 1; n <= 30; n++) { run.sector = n; const L = E.sector(run), elites = L.script.filter(e => e.elite); if (n < Z.ELITE.from) early += elites.length; if (n === 10) count[0] += elites.length; if (n === 30) count[1] += elites.length; for (const e of elites) { traits.add(e.elite); if (!['hornet', 'hammer', 'lancer', 'pinwheel'].includes(e.type)) bad.push(e.type); } } }
    ok('no elites before sector 10', !early); ok(`more of them later: ${round(count[0] / 60, 10)} a sector at 10, ${round(count[1] / 60, 10)} at 30`, count[0] > 40 && count[1] > count[0] * 1.5); none('only the bigger aircraft', bad); ok('every trait turns up', traits.size === 3); }

  // Cards have to keep up with enemies: how long a hornet lasts against a typical set of them.
  { const dps = (up, boost) => { const u = has(up), m = Z.MISSILE[u('missile')], rate = R.fireRate(u); return R.cannon(u, boost).reduce((s, [, , d]) => s + R.pierced(u, d), 0) * 8 * rate * (1 + R.flame(u)) + (u('wing') ? Z.WING[u('wing')].reduce((s, [, d]) => s + 2 * R.pierced(u, d), 0) * 4 * rate * (1 + R.flame(u)) : 0) + (m ? m.n * m.dmg / m.every : 0); }, hit = (up, boost) => dps(up, boost) * R.might(has(up));
    const times = Array.from({ length: 41 }, () => []), one = E.begin(1), tough = times.map((_, n) => n && E.sector(Object.assign(one, { sector: n })).tough);
    for (let r = 0; r < 400; r++) { const run = E.begin(r * 131 + 7); for (let n = 1; n <= 40; n++) { run.bosses = n - 1; const c = E.deal(run).cards; E.take(run, c[Math.floor(Z.hash(r, n, 3) * c.length)]); times[n].push(75 * tough[n] / hit(run.up, n > 1 ? n + 1 : 1)); } }
    { const last = n => { const all = []; for (let r = 0; r < 200; r++) { const run = E.begin(r * 131 + 7); for (let k = 1; k <= n; k++) { run.bosses = k - 1; E.take(run, E.deal(run).cards[0]); } all.push(75 * tough[n] / hit(run.up, n + 1)); } return all.sort((a, b) => a - b)[100]; }, t = [12, 20, 28, 34, 40].map(last); ok(`taking only guns doesn't keep up for ever either, at 12 20 28 34 40: ${t.map(x => x.toFixed(2)).join(' ')}`, t[4] > t[2] * 1.3); }
    const middle = n => times[n].sort((a, b) => a - b)[200];
    const about = [5, 8, 12, 16, 20, 24, 28].map(n => middle(n)); ok(`a hornet lasts about a second from sector 5 to 28: ${about.map(t => t.toFixed(2)).join(' ')}`, about.every(t => t > 0.8 && t < 1.25));
    ok(`and ever longer once only stat cards are left: ${middle(34).toFixed(2)} ${middle(40).toFixed(2)}`, middle(34) > 1.15 && middle(40) > middle(34) * 1.15); }

  // ---- Saves ----
  const get = new XMLHttpRequest(); get.open('GET', 'js/save.js', false); get.send();
  const load = saved => { const store = { 'zone-z-save': typeof saved === 'string' ? saved : JSON.stringify(saved) }, z = { ...Z }; new Function('Z', 'localStorage', get.responseText)(z, { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }); return { save: z.save, store }; };
  { const { save: fresh } = load(null); ok('a new player', fresh.data.credits === 0 && fresh.data.unlocked === 1 && !fresh.started() && fresh.data.effects && fresh.data.music);
    for (const [name, saved] of [['broken', '{oops'], ['a number', '5'], ['a list', '[]'], ['odd values', { version: 7, credits: 'lots', unlocked: -3, upgrades: { cannon: 99, armor: null }, earned: 7, endless: 3 }]]) { const d = load(saved).save.data; ok(`a save that is ${name} still loads`, d.credits === 0 && d.unlocked === 1 && (d.upgrades.cannon || 0) <= 4); }
    const old = load({ credits: 100, unlocked: 2, upgrades: { cannon: 2, wing: 1, missile: 2 }, earned: { '0clear': true }, sound: false }).save; ok('the first version: keeps the better drones, pays back the others', old.data.credits === 1900 && old.loadout().missile === 2 && !old.loadout().wing && !old.data.effects && !old.data.music);
    const moved = load({ version: 2, credits: 500, unlocked: 3, upgrades: {}, picks: {}, earned: { '0clear': true, '1clear': true, '2clear': true } }).save.data; same('zones added since move progress along', [Object.keys(moved.earned), moved.unlocked], [['0clear', '1clear', '6clear'], 7]);
    const now = load({ version: 7, credits: 7, unlocked: 4, upgrades: { bomb: 2 }, picks: { bomb: 'laser' }, earned: {}, endless: { score: 9, sector: 2, distance: 3, time: 4, bosses: 1 }, music: false }); ok('the current version', now.save.data.credits === 7 && now.save.loadout().laser === 2 && now.save.loadout().bomb === undefined && now.save.data.endless.score === 9 && !now.save.data.music && now.save.data.effects);
    now.save.write(); same('writing and loading changes nothing', load(now.store['zone-z-save']).save.data, now.save.data); now.save.reset(); ok('a reset keeps the settings', now.save.data.credits === 0 && !now.save.started() && !now.save.data.music); }
  { const older = more => load({ version: 6, unlocked: 7, earned: {}, endless: { score: 9, sector: 28, distance: 3, time: 4, bosses: 27, ...more } }).save.data.endless;
    same('an older save: its longest run counts for the ribbons, and without buying back in if it did not', [older(), older({ rebuys: 1 })].map(e => [e.deep, e.solo]), [[28, 28], [28, 0]]); }

  // ---- Names of made-up bosses ----
  { const bad = [], all = [...Object.values(F.FIRST), ...Object.values(F.SECOND)].flat(), seen = new Set();
    same('names: words for every zone and hull, none listed twice', [Object.keys(F.FIRST).sort(), Object.keys(F.SECOND).sort(), new Set(all).size], [Z.LEVELS.map(l => l.theme).sort(), Object.keys(F.HULLS).sort(), all.length]);
    for (let seed = 1; seed <= 40; seed++) { const run = E.begin(seed), used = {};
      for (run.sector = 1; run.sector <= 40; run.sector++) { const { plan } = E.sector(run); if (!plan) continue; const [a, b] = plan.name.split(' '); seen.add(a).add(b);
        for (const [w, list] of [[a, F.FIRST[plan.theme]], [b, F.SECOND[plan.hull]]]) { if (!list.includes(w)) bad.push(`${plan.name} on a ${plan.hull} in ${plan.theme}`); if ((used[w] || 0) > Math.min(...list.map(x => used[x] || 0))) bad.push(`${w} back too soon`); used[w] = (used[w] || 0) + 1; } } }
    none('names fit the zone and hull, and words take turns', bad); same('every word gets used', all.filter(w => !seen.has(w)), []); }

  // ---- Endless records ----
  { const run = more => ({ score: 100.7, sector: 9, distance: 900, bosses: 8, rebuys: 0, solo: 0, ...more }), first = E.record(null, run(), 60).saved;
    same('the first run sets every record', first, { sector: 9, distance: 900, time: 60, bosses: 8, rebuys: 0, score: 100, deep: 9, solo: 9 });
    const bought = E.record(first, run({ sector: 20, distance: 2000, rebuys: 2, solo: 16 }), 90).saved; same('a run with buy-backs counts up to the first one', [bought.sector, bought.deep, bought.solo, bought.rebuys], [20, 20, 16, 2]);
    const later = E.record(bought, run({ sector: 19, distance: 2100, rebuys: 1, solo: 3 }), 90).saved; same('a longer run never takes a sector away', [later.sector, later.deep, later.solo], [19, 20, 16]);
    const short = E.record(bought, run({ sector: 2, distance: 90, score: 5000 }), 9); ok('a short run can still have the best score', short.best && !short.far && short.saved.score === 5000 && short.saved.sector === 20); }

  // ---- The locker ----
  { const L = Z.locker, GOALS = ['clear', 'target', 'kills', 'clean'], bad = [], save = (goals, endless = null, zones = Z.LEVELS.length) => ({ earned: Object.fromEntries(Z.LEVELS.slice(0, zones).flatMap((_, i) => goals.map(goal => [i + goal, true]))), endless });
    L.RANKS.forEach((r, i) => { if (L.rankFor(r.score) !== i || (i && L.rankFor(r.score - 1) !== i - 1)) bad.push(r.name); }); none('each rank starts at its score', bad);
    const won = s => L.MEDALS.filter(m => m.met(s)).map(m => m.id);
    same('medals: a new player, all zones, one short, no rock, everything', [won(save([])), won(save(['clear'])), won(save(['clear'], null, 6)), won(save(['clear', 'clean'])), won(save(GOALS))], [[], ['campaign'], [], ['campaign', 'untouched'], ['campaign', 'honors', 'untouched']]);
    same('One Flight needs sector 15 without buying back in', [14, 15].map(solo => won(save([], { deep: 20, solo })).length), [0, 1]);
    const count = (s, what) => L.draw(s).split(what).length - 1, items = Z.LEVELS.length + 1 + L.DEPTHS.length + L.MEDALS.length;
    same('everything is on the uniform, earned or not', [save([]), save(GOALS, { score: 5e6, sector: 30, deep: 30, solo: 30 })].map(s => count(s, 'class="item"')), [items, items]);
    ok('a new uniform is all outlines, a full one has none', count(save([]), 'stroke-dasharray="8 6"') >= Z.LEVELS.length && !count(save(GOALS, { score: 5e6, sector: 30, deep: 30, solo: 30 }), 'stroke-dasharray="8 6"'));
    ok('nothing left undefined', !L.RANKS.some(r => /undefined|NaN/.test(L.draw(save(['clear'], { score: r.score, sector: 3, deep: 3, solo: 3 }, 3))))); }
  pre.textContent = o.join('\n');
})();
