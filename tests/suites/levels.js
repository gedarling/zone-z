// Moving between levels (part=enter), and a fingerprint of a zone (z, w) for compare.ps1.
(() => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message + e.lineno); pre.textContent = o.join('\n'); });
const q = new URLSearchParams(location.search), G = Z.game, V = Z.gl.view; let seed = 1;
Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n);
if (q.get('part') === 'enter') {
  let end = null; const banners = [], hooks = { banner: a => banners.push(a), toast() {}, hint() {}, end: r => { end = r; } }, idle = { x: 0, y: 0, fire: false, slow: false, drag: null };
  Z.FIELD_W = 12; G.start(Z.LEVELS[6], { laser: 2, wing: 1, armor: 2 }, hooks); const S = G.state, p = S.player;
  for (let i = 0; i < 1500; i++) { p.shield = 60; p.armor = 90; G.update(1 / 60, { ...idle, fire: true }); }
  S.queue = []; S.enemies = []; S.dist = S.level.length; for (let i = 0; i < 300 && S.phase !== 'boss'; i++) { p.armor = 90; G.update(1 / 60, idle); }
  p.twin = true; p.power = 2; p.bombs = 5; S.credits = 777; S.killed = 5; G.finish(true); ok('ends with the level', end.level === Z.LEVELS[6] && end.won);
  const t = S.time, terrain = S.terrain; let freed = false; const d = terrain.dispose; terrain.dispose = () => { freed = true; d(); };
  for (let i = 0; i < 7; i++) { const was = JSON.stringify([p, S.credits, S.time, S.luck]); G.enter(Z.LEVELS[i]); ok('swap leaves the plane alone', was === JSON.stringify([p, S.credits, S.time, S.luck]));
    ok(Z.LEVELS[i].name + ' entered', G.state === S && S.player === p && S.level === Z.LEVELS[i] && S.tier === S.level.tier && S.phase === 'fly' && !S.done && !S.enemies.length && !S.boss && S.dist === 0 && S.killed === 0);
    for (let k = 0; k < 600; k++) { p.armor = 90; p.shield = 60; G.update(1 / 60, idle); } ok('runs on', S.dist > 80 && S.enemies.length + S.spawned > 0); S.dist = S.level.length; S.queue = []; S.enemies = []; G.update(1 / 60, idle); ok('its own boss', S.boss?.type === Z.LEVELS[i].boss); G.render(false); }
  ok('old terrain freed', freed); ok('plane kept', p.twin && p.power >= 2 && p.maxArmor === 150 && p.wingmen.length >= 2 && S.credits >= 777 && S.time > t && S.up('laser') === 2); o.push('INFO ' + JSON.stringify([p.twin, p.power, p.maxArmor, p.wingmen.length, S.credits, S.time > t, S.up('laser')])); ok('banner each time', Z.LEVELS.every(l => banners.includes(l.name)));
} else {
  const w = +q.get('w'), z = +q.get('z'); Z.FIELD_W = w; seed = 5; let h = 0, end = null, n = 0; const mix = v => { h = Math.imul(h ^ Math.round((v || 0) * 1e4), 16777619) + 1 | 0; };
  const say = (...a) => { for (const c of a.join()) mix(c.charCodeAt(0)); }; const marks = [];
  G.start(z, { cannon: 3, rapid: 2, missile: 2, wing: 0, armor: 2, shield: 2, laser: 2, engine: 1, beacon: 1, repair: 1 }, { banner: say, toast: say, hint() { say('hint'); }, end: r => { end = r; } }); const S = G.state;
  while (!end && n++ < 60 * 260) { const t = n / 60; if (n % 300 === 0) G.dive(); if (n % 700 === 0) G.laser(); if (n % 1500 === 0) G.bomb(); if (S.phase !== 'won') S.player.armor = Math.max(S.player.armor, 60);
    G.update(1 / 60, { x: Math.sign(Math.sin(t * 0.7)), y: Math.sign(Math.sin(t * 0.31)) * (n % 3 ? 0 : 1), fire: true, slow: n % 900 > 700, drag: null });
    if (n % 5 === 0) { const p = S.player; [p.x, p.y, p.armor, p.shield, S.credits, S.luck, S.dist, S.spawned, S.killed, S.rockHits, S.shots.length, S.pickups.length, S.enemies.length].forEach(mix); for (const e of S.enemies) { mix(e.x); mix(e.y); mix(e.hp); } } if (n % 1800 === 0) marks.push(h); }
  o.push(`SAME z${z} w${w} steps ${n} phase ${S.phase} end ${end ? end.won + '/' + end.credits + '/' + end.killed + '/' + end.spawned + '/' + end.targets : '-'} hash ${h} ${marks.join(' ')}`);
}
pre.textContent = o.join('\n'); })();
