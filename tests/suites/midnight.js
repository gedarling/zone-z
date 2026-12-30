// Midnight Mile: searchlights, flak, relays and Blackout.
(() => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message + e.lineno); pre.textContent = o.join('\n'); });
const ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n), G = Z.game, idle = { x: 0, y: 0, fire: false, slow: false, drag: null };
let banners = [], ended = null; const hooks = { banner: a => banners.push(a), toast() {}, hint() {}, end: r => { ended = r; } };
const step = (S, n, f) => { for (let i = 0; i < n && !ended; i++) { S.player.armor = 100; S.player.shield = 40; f?.(i); G.update(1 / 60, idle); } };
const hp = S => S.player.armor + S.player.shield;
const fresh = () => { ended = null; G.start(5, {}, hooks); const S = G.state; S.queue = []; S.terrain.hit = () => null; step(S, 120); return S; };
const add = (S, type) => { const e = { type, info: Z.ENEMIES[type], x: 0, y: 0, wx: 0, wy: S.dist + 14, z: -9.5, r: 1.4, hp: 100, maxHp: 100, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1.2, clock: {}, seed: 1, vx: 0, vy: 0 }; S.enemies.push(e); return e; };
let S = fresh(); add(S, 'flakcannon'); let n = 0; while (!S.shells.length && n++ < 300) step(S, 1); ok('flak cannon fires four marked shells', S.shells.length === 4 && S.shells.every(s => s.blast === 2.5)); const shells = [...S.shells]; const spread = shells.slice(1).every(s => Math.hypot(s.x - shells[0].x, s.y - shells[0].y) > 2); ok('spread over an area', spread);
const blast = off => { const S = fresh(); S.enemies = []; S.shells = [{ x0: 0, y0: 9, x: 0, y: 0, t: 1.3, life: 1.35, blast: 2.5 }]; S.player.x = off; S.player.y = 0; S.player.safe = 0; S.player.armor = 100; S.player.shield = 0; S.player.vx = S.player.vy = 0; const a = S.player.armor; let shots = 0; for (let i = 0; i < 8; i++) { G.update(1 / 60, idle); shots += S.shots.length; } return [a - S.player.armor > 5, shots]; };
const inside = blast(2.2), out = blast(2.9); ok('hurts anywhere inside the circle, not outside, no bullets', inside[0] && !out[0] && !inside[1]);
S = fresh(); const e = add(S, 'searchlight'); step(S, 5); let l = e.lamps[0]; step(S, 12, () => { S.player.x = l.x; S.player.y = l.y; }); ok('a moment in the light is safe', !S.shells.length && l.heat > 0); step(S, 60, () => { if (!S.shells.length) { S.player.x = l.x; S.player.y = l.y; } }); ok('staying in it brings one shell', S.shells.length === 1);
S = fresh(); const e2 = add(S, 'searchlight'); step(S, 200, () => { S.player.x = 11; S.player.y = 14; }); ok('no light, no shell', !S.shells.length);
S.player.low = true; e2.hp = 1; S.rounds = [{ x: e2.x, y: e2.y, vx: 0, vy: 0, a: 0, dmg: 9, low: true }]; G.update(1 / 600, idle); ok('searchlight counts for the objective', S.targets === 1);
// boss
ended = null; banners = []; G.start(5, {}, hooks); S = G.state; S.queue = []; S.dist = S.level.length; n = 0; while (!(S.boss?.fight > .1) && n++ < 1500) step(S, 1); const b = S.boss;
const at = (x, y) => { const h = b.hp; S.rounds = [{ x: b.x + x, y: b.y + y, vx: 0, vy: 0, a: 0, dmg: 1, low: false }]; G.update(1 / 600, idle); return b.hp < h; };
ok('both hulls and the bridge can be hit', at(-3.2, -3) && at(3.2, 3) && at(0, 0)); step(S, 200); ok('lights on, two searchlights', S.dark === 0 && b.lamps.length === 2);
let k = 0; S.shells = []; step(S, 200, () => { const q = b.lamps[0]; if (!S.shells.length) { S.player.x = q.x; S.player.y = q.y; } k = Math.max(k, S.shells.length); }); ok('caught by it: barrage of ' + k, k >= 4);
b.hp = b.maxHp * .49; step(S, 1); ok('power cut starts, bullets cleared', banners.at(-1) === 'Power cut' && b.lamps.length === 1 && S.shots.length === 0); step(S, 130); ok('city goes dark', S.dark === 1);
let used = {}; step(S, 500, () => { if (S.shells.length) used.shell = 1; if (S.shots.length) used.shot = 1; if (S.enemies.some(e => e.type === 'missile')) used.missile = 1; }); ok('three attacks in the dark', used.shell && used.shot && used.missile);
b.hp = 1; S.rounds = [{ x: b.x, y: b.y, vx: 0, vy: 0, a: 0, dmg: 9, low: false }]; G.update(1 / 600, idle); step(S, 100); ok('win brings the lights back', S.phase === 'won' && S.dark === 0); step(S, 300); ok('result comes up', ended?.won);
pre.textContent = o.join('\n'); })();
