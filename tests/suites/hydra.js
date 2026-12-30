// Hydra, and saves from before each zone was added. seed: 1 to 4 for whole flights.
(() => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message + e.lineno); pre.textContent = o.join('\n'); });
const ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n), G = Z.game, idle = { x: 0, y: 0, fire: false, slow: false, drag: null }, d = Z.save.data;
const seed = +(new URLSearchParams(location.search).get('seed') || 0);
if (seed) {
  const saves = [null, { version: 2, credits: 500, unlocked: 3, upgrades: { cannon: 1 }, picks: {}, earned: { '0clear': true, '1clear': true, '2clear': true, '2target': true } }, { version: 2, credits: 5, unlocked: 2, upgrades: {}, picks: {}, earned: { '0clear': true } }, { credits: 5, unlocked: 3, upgrades: { wing: 1 }, earned: { '2clean': true } }, { version: 3, credits: 5, unlocked: 4, upgrades: {}, picks: {}, earned: { '2clear': true, '3clear': true } }];
  if (!sessionStorage.s) { sessionStorage.s = 1; localStorage.setItem('zone-z-save', JSON.stringify(saves[seed])); location.reload(); return; }
  const e = Object.keys(d.earned).sort().join();
  if (seed === 1) { ok('Zone Z progress moves with it: ' + e, d.unlocked === 7 && e === '0clear,1clear,6clear,6target'); Z.save.write(); const r = JSON.parse(localStorage.getItem('zone-z-save')); ok('converted once', r.version === 6 && r.unlocked === 7); }
  if (seed === 2) ok('Glacier Line next stays next', d.unlocked === 2 && e === '0clear');
  if (seed === 3) ok('oldest save converts too', d.unlocked === 7 && e === '6clean' && d.upgrades.drones === 1);
  if (seed === 4) ok('version 3 save: jungle stays, Zone Z moves', d.unlocked === 7 && e === '3clear,6clear');
  pre.textContent = o.join('\n'); return; }
ok('zone order and tiers', Z.LEVELS.map(l => l.name + l.tier).join() === 'Redrock Reach0,Glacier Line1,Breakwater1.25,Emerald Basin1.5,Cloudbreak1.6,Midnight Mile1.75,Zone Z2');
let banners = []; const hooks = { banner: a => banners.push(a), toast() {}, hint() {}, end: r => { ended = r; } }; let ended = null;
const go = (S, n, f) => { for (let i = 0; i < n && !ended; i++) { S.player.armor = 100; S.player.shield = 40; G.update(1 / 60, idle); f?.(i); } };
const boss = () => { ended = null; banners = []; G.start(3, {}, hooks); const S = G.state; S.queue = []; S.dist = S.level.length; let n = 0; while (!(S.boss?.fight > .1) && n++ < 1500) go(S, 1); return S; };
const bar = S => S.enemies.filter(e => e.info.boss && !e.gone).reduce((a, e) => a + e.hp, 0) / S.bossHp;
const kill = (S, e) => { S.shots = []; S.rounds = [{ x: e.x, y: e.y, vx: 0, vy: 0, a: 0, dmg: 9e9, low: false }]; e.gone || G.update(1 / 600, idle); };
let S = boss(); const at = (x, y) => { const hp = S.boss.hp; S.rounds = [{ x: S.boss.x + x, y: S.boss.y + y, vx: 0, vy: 0, a: 0, dmg: 1, low: false }]; G.update(1 / 600, idle); return S.boss.hp < hp; };
ok('every part of the whole ship can be hit', at(0, -2) && at(-4.2, .4) && at(4.2, .4) && at(0, 0)); let used = { shot: 0, beam: 0, missile: 0 }; go(S, 640, () => { used.shot += S.shots.length; used.beam += S.beams.length; used.missile += S.enemies.some(e => e.type === 'missile'); }); ok('whole ship uses all three attacks', used.shot && used.beam && used.missile);
const was = [S.boss.x, S.boss.y]; kill(S, S.boss); go(S, 1); const heads = () => S.enemies.filter(e => e.info.head && !e.gone); ok('a huge hit still splits it, at half: ' + bar(S).toFixed(2), S.phase === 'boss' && heads().length === 3 && Math.abs(bar(S) - .5) < .01 && S.debris.length === 2);
used = {}; let far = 0, gap = 99; go(S, 900, () => { for (const b of S.beams) used[b.e.type] = 1; for (const e of S.enemies) if (e.type === 'missile') used.m = 1; const h = heads(); for (const e of h) far = Math.max(far, Math.abs(e.x)); }); ok('heads all attack, stay on the field: ' + far.toFixed(1), used.hydraLaser && used.m && S.shots.length && far < Z.FIELD_W);
const order = heads(); kill(S, order[0]); ok('first head down, fight goes on', S.phase === 'boss' && heads().length === 2 && banners.at(-1) === 'Two heads left'); go(S, 60); kill(S, order[1]); ok('second', S.phase === 'boss' && banners.at(-1) === 'One head left'); go(S, 60); ok('bar shows what is left: ' + bar(S).toFixed(3), Math.abs(bar(S) - 1 / 6) < .01); kill(S, order[2]); ok('last head wins, paid 3200 in all: ' + S.credits, S.phase === 'won' && S.credits === 3200); go(S, 400); ok('result comes up', ended?.won);
for (const last of [0, 1, 2]) { S = boss(); kill(S, S.boss); go(S, 30); const h = heads(); h.filter((_, i) => i !== last).forEach(e => kill(S, e)); let n = 0; S.shots = []; go(S, 300, () => { n = Math.max(n, S.shots.length); }); ok(`last one standing (${h[last].type}) fires bullets: ${n}`, n > 10); }
S = boss(); kill(S, S.boss); go(S, 2); heads().forEach(e => { e.hp = 100; }); S.player.bombs = 1; G.bomb(); ok('a bomb can finish all three at once', S.phase === 'won');
S = boss(); kill(S, S.boss); go(S, 2); S.phase = 'dead'; S.phaseTime = 0; heads().forEach(e => kill(S, e)); ok('no win after being shot down', S.phase === 'dead');
// laser tank
ended = null; G.start(3, {}, hooks); S = G.state; S.queue = []; S.terrain.hit = () => null; go(S, 120); S.terrain.drivable = () => true; S.terrain.exposed = () => true;
const tank = () => { S.enemies = []; S.beams = []; const e = { type: 'lasertank', info: Z.ENEMIES.lasertank, x: 0, y: 0, wx: 0, wy: S.dist + 16, z: -9.5, r: 1.3, hp: 100, maxHp: 100, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1.2, clock: {}, seed: 1, vx: 0, vy: 0 }; S.enemies.push(e); return e; };
let e = tank(), n = 0; while (!S.beams.length && n++ < 400) go(S, 1); const b = S.beams[0], ang = b?.angle, wx = e.wx; const hp = () => S.player.armor + S.player.shield;
S.player.safe = 0; let hurtWarn = false; for (let i = 0; i < 55; i++) { const h = hp(); G.update(1 / 60, idle); if (hp() < h - .01) hurtWarn = true; } ok('warns first, harmless, holding still and holding its line', b && !hurtWarn && b.t < b.warn && e.wx === wx && b.angle === ang);
S.player.shield = 0; S.player.armor = 100; S.player.safe = 0; let burnt = false; const bx = S.player.x; for (let i = 0; i < 20; i++) { const rx = b.x + Math.cos(ang) * 12, ry = b.y + Math.sin(ang) * 12; S.player.x = rx; S.player.y = ry; G.update(1 / 60, idle); if (S.player.armor < 100) burnt = true; } ok('then burns along that line', burnt);
go(S, 60); ok('drives on afterwards', e.wx !== wx);
e = tank(); n = 0; while (!S.beams.length && n++ < 400) go(S, 1); S.terrain.hit = (x, Y) => Y - S.dist < S.beams[0]?.y - 4 ? { nx: 0, ny: 1, depth: .1 } : null; const y0 = S.beams[0].y; for (let i = 0; i < 3; i++) { S.player.safe = 1; G.update(1 / 600, idle); } ok('beam stops at rock: ' + S.beams[0].len, S.beams[0].len < 8);
S.terrain.hit = () => null; S.player.low = false; e.hp = 5; const r = { x: e.x, y: e.y, vx: 0, vy: 0, a: 0, dmg: 99, low: false }; S.rounds = [{ ...r }]; G.update(1 / 600, idle); const high = e.gone; S.rounds = [{ ...r, x: e.x, y: e.y, low: true }]; G.update(1 / 600, idle); ok('only killed from low flight, and its beam dies with it', !high && e.gone && !S.beams.length);
pre.textContent = o.join('\n'); })();
