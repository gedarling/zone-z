// The upgrade trees, and the oldest saves. seed=1 tests a converted save.
(() => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message + e.lineno); pre.textContent = o.join('\n'); });
const $ = i => document.getElementById(i), ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n), raw = () => JSON.parse(localStorage.getItem('zone-z-save'));
if (location.search.includes('seed=1') && !sessionStorage.s) { sessionStorage.s = 1; localStorage.setItem('zone-z-save', JSON.stringify({ credits: 100, unlocked: 2, upgrades: { cannon: 2, wing: 1, missile: 2, armor: 3, shield: 1, engine: 2, bomb: 1, magnet: 2 }, earned: { '0clear': true }, sound: false, autofire: true })); location.reload(); return; }
const d = Z.save.data, part = id => { document.querySelector(`[data-id=${id}]`).click(); return $('buy'); }, off = () => $('buy').getAttribute('aria-disabled') === 'true';
if (location.search.includes('seed=1')) {
  const L = Z.save.loadout(); ok('old save: keeps missile drones 2, drops gun drones, refunds 1800: ' + JSON.stringify(L) + d.credits, L.missile === 2 && L.wing === undefined && d.credits === 1900 && L.shield === 1 && L.armor === 3 && L.magnet === 2 && L.bomb === 1 && d.unlocked === 2 && d.effects === false && d.music === false && d.sound === undefined);
  $('play').click(); part('shield'); ok('credits carry their symbol', $('buy').querySelector('.coin') && $('wallet').querySelector('.coin')); ok('owned shield can be used and bought though the fork above is empty', $('buy').textContent.includes('2,100') && $('detail-level').textContent === 'Level 1 of 4');
  d.credits = 9999; part('shield').click(); ok('converted save is written once', raw().version === 7 && raw().credits === 7899 && raw().upgrades.shield === 2);
  pre.textContent = o.join('\n'); return; }
d.credits = 10000; $('play').click();
part('rapid'); ok('locked until the step above', off() && $('buy').textContent === 'Needs Main cannon'); $('buy').click(); ok('locked cannot be bought', d.credits === 10000);
part('cannon').click(); ok('buy', d.credits === 8800 && raw().upgrades.cannon === 1 && document.activeElement === $('buy'));
part('missile'); ok('two steps down still locked: ' + $('buy').textContent, off());
part('pierce').click(); ok('buying a side of a fork picks it', d.credits === 7800 && Z.save.loadout().pierce === 1 && Z.save.loadout().rapid === undefined);
part('rapid'); ok('other side offers a swap', $('buy').textContent === 'Swap to this'); $('buy').click(); ok('swap is free and keeps the level', d.credits === 7800 && Z.save.loadout().rapid === 1 && raw().picks.rounds === 'rapid');
$('buy').click(); ok('next level goes on after a swap', d.upgrades.rounds === 2 && d.credits === 5600);
d.credits = 10; part('cannon'); ok('cannot afford', off()); $('buy').click(); ok('no debt', d.credits === 10);
d.credits = 1e6; for (let n = 0; n < 40; n++) for (const u of Z.UPGRADES) { const b = part(u.options ? u.options[0].id : u.id); if (!off()) b.click(); }
ok('everything can be filled', Z.UPGRADES.every(u => d.upgrades[u.id] === u.costs.length)); o.push('  all upgrades cost ' + (1e6 - d.credits));
// effects
const none = { banner() {}, toast() {}, hint() {}, end() {} }, idle = { x: 0, y: 0, fire: false, slow: false, drag: null }, G = Z.game;
const fly = kit => { G.start(0, kit, none); const S = G.state; S.queue = []; S.terrain.hit = () => null; for (let i = 0; i < 200; i++) G.update(1 / 60, idle); return S; };
const foe = (S, type, x, y, hp) => { const e = { type, info: Z.ENEMIES[type], x, x0: x, y, r: 1, hp, maxHp: hp, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1, clock: {}, seed: 1, vx: 0, vy: 0 }; S.enemies.push(e); return e; };
const shots = kit => { const S = fly(kit); let n = 0, last = new Set(); for (let i = 0; i < 600; i++) { G.update(1 / 60, { ...idle, fire: true }); for (const b of S.rounds) if (!last.has(b)) { last.add(b); n++; } } return n; };
const a = shots({}), b = shots({ rapid: 3 }); ok(`rapid feed: ${a} to ${b} rounds in 10s`, Math.abs(b / a - 1.3) < .03);
{ const S = fly({}), p = S.player, hit = shot => { p.safe = 0; p.struck = null; p.shield = shot.shield ?? 40; p.shieldDelay = 9; S.enemies = []; S.shots = [{ x: p.x, y: p.y, r: .3, t: 0, ...shot }]; G.update(1 / 60, { x: 0, y: 0 }); return p.struck; };
  ok('the shield lights up on the side it was hit', [[-5, 0, 0], [0, -5, Math.PI / 2], [0, 5, -Math.PI / 2]].every(([vx, vy, from]) => Math.abs(hit({ vx, vy }).from - from) < .01)); ok('but not when it is empty', hit({ vx: 0, vy: -5, shield: 0 }) === null);
  hit({ vx: 0, vy: -5 }); for (let i = 0; i < 40; i++) G.update(1 / 60, { x: 0, y: 0 }); ok('and goes out again', p.struck === null); }
for (const [k, want] of [[0, 1], [1, 2], [2, 3], [3, 4]]) { const S = fly({ pierce: k }), list = [0, 1, 2, 3, 4, 5].map(i => foe(S, 'transport', 0, 12 + i * 0.01, 1000)); S.rounds = []; G.state.enemies = list; const p = S.player; p.x = 0; p.y = 0; let one = 0; for (let i = 0; i < 40 && !S.rounds.length; i++) { p.x = 0; G.update(1 / 60, { ...idle, fire: true }); } S.rounds.length = 1; for (let i = 0; i < 60; i++) G.update(1 / 60, idle); const hit = list.filter(e => e.hp < 1000).length, dmg = Math.max(...list.map(e => 1000 - e.hp)); ok(`pierce ${k}: one round hit ${hit} targets for ${dmg.toFixed(2)}`, hit === want && Math.abs(dmg - 3 * (1 + .05 * k)) < .01); }
for (const [k, want] of [[0, 30], [2, 16.5], [3, 12]]) { const S = fly({ plating: k }), p = S.player, was = p.shield + p.armor; p.safe = 0; S.terrain.hit = () => ({ nx: 1, ny: 0, depth: .1 }); G.update(1 / 61, idle); ok(`plating ${k}: rock costs ${(was - p.shield - p.armor).toFixed(1)}`, Math.abs(was - p.shield - p.armor - want) < .2); }
for (const [kit, armor, cr] of [[{}, 50, 40], [{ repair: 3 }, 51.5, 40], [{ contract: 3 }, 50, 52]]) { const S = fly(kit); S.player.armor = 50; S.credits = 0; const e = foe(S, 'dart', 5, 5, 1); S.rounds = [{ x: 5, y: 5, vx: 0, vy: 0, a: 0, dmg: 9, low: false }]; G.update(1 / 60, idle); ok(`kill with ${JSON.stringify(kit)}: armor ${S.player.armor}, credits ${S.credits}`, S.player.armor === armor && S.credits === cr); }
for (const type of ['turret', 'flakcannon', 'tank', 'lasertank', 'sam']) { // ground guns follow you, then face down the screen once you are past
  const S = fly({}), p = S.player, e = foe(S, type, 4, 5, 1e5), key = type === 'sam' ? 'yaw' : 'yaw2', off = a => Math.abs(Math.atan2(Math.sin(e[key] + Math.PI / 2 - a), Math.cos(e[key] + Math.PI / 2 - a))); Object.assign(e, { wx: 4, wy: S.dist + 5, z: -10 }); S.level = { ...S.level, scroll: 0 };
  const fly2 = (n, y) => { for (let i = 0; i < n; i++) { p.x = -4; p.y = y; p.armor = 100; p.safe = 1; G.update(1 / 60, idle); } }; fly2(200, -10); if (type === 'lasertank') for (let i = 0; i < 200 && S.beams.length; i++) fly2(1, -10); const aimed = off(Math.atan2(p.y - e.y, p.x - e.x)); fly2(150, 13); const rest = off(-Math.PI / 2); const n = () => S.shots.length + S.shells.length + S.beams.length + S.enemies.length; S.shots.length = S.shells.length = S.beams.length = 0; S.enemies = [e]; let fired = 0; for (let i = 0; i < 300; i++) { fly2(1, 13); fired = Math.max(fired, n() - 1); }
  ok(`${type} follows you (off by ${aimed.toFixed(2)}), then faces forward (${rest.toFixed(2)}) and holds fire (${fired})`, aimed < .1 && rest < .01 && !fired); }
for (const [k, want] of [[0, .37], [3, .4225]]) { const S = fly({ beacon: k }); foe(S, 'dart', 5, 5, 1); S.rounds = [{ x: 5, y: 5, vx: 0, vy: 0, a: 0, dmg: 9, low: false }]; G.update(1 / 60, idle); ok(`beacon ${k}: luck ${S.luck.toFixed(4)}`, Math.abs(S.luck - want) < 1e-6); }
pre.textContent = o.join('\n'); })();
