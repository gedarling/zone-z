// Breakwater: ships, submarines and Dreadnought. part: 12, 22 or boss.
(() => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message + e.lineno); pre.textContent = o.join('\n'); });
const ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n), G = Z.game, idle = { x: 0, y: 0, fire: false, slow: false, drag: null };
let banners = [], ended = null; const hooks = { banner: a => banners.push(a), toast() {}, hint() {}, end: r => { ended = r; } };
const step = (S, n, f) => { for (let i = 0; i < n && !ended; i++) { S.player.armor = 100; S.player.shield = 40; S.player.safe = 1; f?.(i); G.update(1 / 60, idle); } };
const shot = (S, e, low, dx = 0, dy = 0, dmg = 1) => { const h = e.hp; S.rounds = [{ x: e.x + dx, y: e.y + dy, vx: 0, vy: 0, a: 0, dmg, low }]; G.update(1 / 600, idle); return e.hp < h || e.gone; };
// Every ship in the zone, followed for its whole life, at both widths
const part = new URLSearchParams(location.search).get('part');
for (const w of part === 'boss' ? [] : [+part]) { Z.FIELD_W = w; ended = null; G.start(2, {}, hooks); const S = G.state; S.queue = S.queue.filter(s => Z.ENEMIES[s.type].sea); const want = S.queue.length;
  const seen = new Map(); let ashore = 0, worst = '', fired = new Set(), upTime = new Map();
  for (let i = 0; i < 7200 && S.phase === 'fly'; i++) { S.player.x = 0; S.player.y = -14; step(S, 1); for (const e of S.enemies) { if (!e.info.sea || !e.info.ground) continue; if (!seen.has(e)) seen.set(e, [e.wx, e.wy, e.type]); if (S.terrain.solid(e.wx, e.wy) || S.terrain.floor(e.wx, e.wy) > -11) { ashore++; worst = e.type + e.wy.toFixed(); } if (e.fired) fired.add(e); if (!e.under && e.y < 16 && e.y > -14 && Math.abs(e.x) < w) upTime.set(e, (upTime.get(e) || 0) + 1 / 60); } }
  const all = [...seen], moved = all.filter(([e, [x, y]]) => Math.hypot(e.wx - x, e.wy - y) > 3).length, subs = all.filter(([e]) => e.type === 'submarine'), fr = all.filter(([e]) => e.type === 'freighter'), least = l => Math.min(...l.map(([e]) => upTime.get(e) || 0)).toFixed(1);
  ok(`width ${w * 2}: ${all.length} of ${want} vessels appear, never aground (${ashore} ${worst})`, all.length === want && !ashore);
  ok(`width ${w * 2}: ${moved} of ${all.length} sail somewhere`, moved > all.length * 0.6);
  ok(`width ${w * 2}: ${fired.size} of ${subs.length} submarines fire; least time in reach ${least(subs)}s, supply ships ${least(fr)}s`, fired.size >= subs.length - 1 && +least(subs) > 1.2 && +least(fr) > 2);
  ok(`width ${w * 2}: ${fr.length} supply ships`, fr.length >= 9); }
if (part !== 'boss') { for (const L of [Z.LEVELS[2]]) { Z.FIELD_W = +part; const T = Z.makeTerrain(L); for (const e of L.script) if (Z.ENEMIES[e.type].ground) { const sea = Z.ENEMIES[e.type].sea, p = T.site(e.x * part / 12, e.Y, sea ? 'sea' : 'pad'); if (!(sea ? T.sailable : T.buildable)(p.x, p.Y) || !T.exposed(p.x, p.Y)) o.push('  no spot: ' + e.type + '@' + e.Y); } } pre.textContent = o.join('\n'); return; }
Z.FIELD_W = 12;
// Submarine rules
ended = null; G.start(2, {}, hooks); let S = G.state; S.queue = []; S.terrain.hit = () => null; step(S, 120); S.terrain.sailable = () => true; S.terrain.exposed = () => true;
const e = { type: 'submarine', info: Z.ENEMIES.submarine, x: 0, y: 0, wx: 0, wy: S.dist + 14, z: S.terrain.SEA, r: 1.35, hp: 100, maxHp: 100, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1.2, clock: {}, seed: 1, vx: 0, vy: 0, sunk: 1, under: true, up: 0, wait: 0.3 }; S.enemies.push(e); step(S, 1);
ok('submerged: safe from guns and bombs', !shot(S, e, true) && !shot(S, e, false) && (G.bomb(), e.hp === 100));
let n = 0; while (e.under && n++ < 200) step(S, 1); ok('comes up, and only low fire hits it', n < 200 && !shot(S, e, false) && shot(S, e, true));
n = 0; while (!S.enemies.some(m => m.type === 'missile') && n++ < 200) step(S, 1); ok('fires three missiles', S.enemies.filter(m => m.type === 'missile').length === 3);
n = 0; while (!e.under && n++ < 300) step(S, 1); ok('dives again', e.under);
const f = { ...e, type: 'freighter', info: Z.ENEMIES.freighter, hp: 1, clock: {}, under: undefined, sunk: undefined, wy: S.dist + 10, gone: false, circles: null }; S.enemies = [f]; step(S, 2); shot(S, f, true, 0, 0, 9); ok('sinking a supply ship counts', S.targets === 1);
// Boss
ended = null; banners = []; G.start(2, {}, hooks); S = G.state; S.queue = []; S.dist = S.level.length; n = 0; while (!(S.boss?.fight > .1) && n++ < 1500) step(S, 1); const b = S.boss, guns = S.enemies.filter(x => x.type === 'gunmount');
ok('boss arrives with four turrets, told to fly low', guns.length === 4 && banners.includes('Fly low to hit it') && S.bossHp === Z.ENEMIES.dreadnought.hp + 4 * Z.ENEMIES.gunmount.hp);
ok('hull cannot be hit, by guns or bombs', !shot(S, b, true) && !shot(S, b, false) && (G.bomb(), b.hp === b.maxHp)); guns.forEach(g => { g.hp = Z.ENEMIES.gunmount.hp; });
ok('turrets need low flight', guns.every(g => !shot(S, g, false) && shot(S, g, true)));
S.player.low = true; const p0 = S.player.armor; S.player.x = b.x; S.player.y = b.y - 5; S.player.safe = 0; S.shots = []; S.beams = []; S.shells = []; const a0 = S.player.armor + S.player.shield; G.update(1 / 600, idle); ok('flying over the ship is safe', S.player.armor + S.player.shield >= a0 - 0.01);
let most = 0; for (let x = -11; x <= 11; x += 0.5) { guns.forEach(g => { g.hp = 460; }); S.player.x = x; S.player.y = -9; S.player.low = true; const c = guns.filter(g => Math.abs(g.x - x) < Z.LASER.width / 2 + g.r).length; most = Math.max(most, c); } ok('big laser covers at most ' + most + ' turret', most === 1); ok('every turret can be reached: ' + guns.map(g => g.x.toFixed()), guns.every(g => Math.abs(g.x) < 11.1 + g.r));
const attacks = alone => { S.shots = []; S.shells = []; S.beams = []; S.enemies = S.enemies.filter(x => x.type !== 'missile'); guns.forEach((g, i) => { g.gone = i !== alone; g.clock = {}; }); S.enemies = [b, guns[alone]]; const u = new Set(); S.player.x = 0; S.player.y = -10; step(S, 330, () => { S.player.x = 0; S.player.y = -10; if (S.shots.length) u.add('shots'); if (S.shells.length) u.add('shells'); if (S.beams.length) u.add('beam'); if (S.enemies.some(x => x.type === 'missile')) u.add('missile'); }); return [...u].join(); };
const kinds = [0, 1, 2, 3].map(attacks); ok('each turret has its own attack: ' + kinds, new Set(kinds).size === 4 && kinds.every(k => k && !k.includes(',')));
guns[3].hp = 1; shot(S, guns[3], true, 0, 0, 9); step(S, 2); ok('last turret gone: hull breaches, shots cleared', b.stage === 1 && banners.at(-1) === 'Hull breached' && !S.shots.length && b.under);
ok('not beaten yet, submarine is under', S.phase === 'boss' && !shot(S, b, true)); n = 0; while (b.under && n++ < 400) step(S, 1); ok('it surfaces after ' + (n / 60).toFixed(1) + 's', n < 200);
ok('hit along its length, from low flight only', shot(S, b, true, 0, 4) && shot(S, b, true, 0, -4) && !shot(S, b, false));
const spots = []; let last = false, inside = true; step(S, 2400, () => { const up = b.up > 0; if (up && !last) spots.push(b.x); last = up; if (Math.abs(b.x) > 12) inside = false; }); ok('comes up in different places: ' + spots.map(x => x.toFixed()), spots.length >= 4 && spots.every((x, i) => !i || Math.abs(x - spots[i - 1]) > 2) && inside);
b.hp = b.maxHp * .4; n = 0; while (!b.under && n++ < 600) step(S, 1); const u = new Set(); step(S, 420, () => { if (S.shells.length) u.add('shells'); if (S.shots.length) u.add('shots'); if (S.enemies.some(x => x.type === 'missile')) u.add('missile'); }); ok('below half health it adds flak: ' + [...u], u.size === 3);
n = 0; while (b.under && n++ < 400) step(S, 1); b.hp = 1; shot(S, b, true, 0, 0, 9); ok('win', S.phase === 'won'); step(S, 400); ok('result comes up', ended?.won);
pre.textContent = o.join('\n'); })();
