// Zone balance and checks, simulated flights and pictures. Settings come from the query, see tests/README.md.
(() => {
  const q = new URLSearchParams(location.search), out = [];
  window.addEventListener('error', e => { out.push('ERROR ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno); flush(); });
  const pre = document.createElement('pre'); pre.id = 'out'; pre.style.cssText = 'display:none';
  document.body.append(pre);
  const flush = () => { pre.textContent = out.join('\n'); };
  const mode_freeze = () => { const real = Z.game.update; S.terrain.hit = () => null; const u = Z.game.update; u(1e-4, { x: 0, y: 0, fire: false }); Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; }; const G = Z.game, zone = +(q.get('zone') || 0), kit = +(q.get('up') || 0), save = Z.save.data;
  const setKit = f => { for (const u of Z.UPGRADES) save.upgrades[u.id] = Math.round(u.costs.length * f); for (const p of (q.get('picks') || '').split(',')) for (const u of Z.UPGRADES) if (u.options?.some(o => o.id === p)) save.picks[u.id] = p; };

  // Looks 0.8s ahead along nine headings and picks the safest, then lines up targets.
  function bot(S) {
    if (q.get('w')) Z.FIELD_W = +q.get('w'); const F = Z.FIELD_W - .9, p = S.player, sp = (15 + 4 * (Z.FIELD_W / 12 - 1)) * (1 + 0.12 * (S.up('engine') || 0)); let best = -1e9, pick = [0, 0];
    const foes = S.enemies.filter(e => e.y > p.y && e.y < 17 && Math.abs(e.x) < F && !e.locked && !e.under);
    const cost = e => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) * .3 - (e.type === S.level.target?.kind ? 8 : 0) + ((!!(e.info.ground || e.info.sea || e.info.low) !== p.low && e.type !== 'gate') ? 6 : 0);
    foes.sort((a, b) => cost(a) - cost(b));
    if (foes[0] && foes[0].type !== 'gate' && !!(foes[0].info.ground || foes[0].info.sea || foes[0].info.low) !== p.low && S.time > (S.lastDive || 0) + .8) { S.lastDive = S.time; G.dive(); }
    let goal = 0; if (foes.length) goal = foes[0].x;
    const near = S.pickups.filter(k => k.y < 8).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (near && Math.hypot(near.x - p.x, near.y - p.y) < 11) goal = near.x;
    for (const dx of [-1, -0.5, 0, 0.5, 1]) for (const dy of [-1, 0, 1]) {
      let s = 0;
      for (let t = 0.05; t < 1.1; t += 0.07) {
        const x = Math.max(-F, Math.min(F, p.x + dx * sp * Math.min(t, 0.6))), y = Math.max(-16.4, Math.min(12, p.y + dy * sp * Math.min(t, 0.5)));
        const w = 1.3 - t;
        for (const b of S.shots) { const d = Math.hypot(b.x + b.vx * t - x, b.y + b.vy * t - y); if (d < 1.5) s -= (1.7 - d) * 60 * w; }
        if (S.terrain.hit(x, y + S.dist + S.level.scroll * t, 1.5)) s -= 130 * w;
        for (const e of S.enemies) if (!(e.info.ground || e.info.sea || e.info.low) && (!p.low || e.type === 'gate' || e.type === 'missile')) { const d = Math.hypot(e.x - x, e.y - y - (e.vy || 0) * t); if (d < e.r + 2) s -= 40 * w; if (e.type === 'gate' && Math.abs(e.y - y) < 4) s -= 20; }
        for (const c of S.shells) if (Math.hypot(c.x - x, c.y - y) < (c.blast || 1.8) + .8) s -= 30 * w; for (const e of S.enemies) for (const l of e.lamps || []) if (l.on && Math.hypot(l.x - x, l.y - y) < l.r + .5) s -= 14 * w;
        for (const e of S.enemies) if (e.link) { const vy = e.y - 5.2 * t, dx = e.link.x - e.x, dy = e.link.y - e.y, k = Math.max(0, Math.min(1, ((x - e.x) * dx + (y - vy) * dy) / (dx * dx + dy * dy))), d = Math.hypot(e.x + dx * k - x, vy + dy * k - y); if (d < 1.8) s -= (2 - d) * 40 * w; } for (const b of S.beams) { if (b.x === undefined) continue; const ux = Math.cos(b.angle + b.spin * t), uy = Math.sin(b.angle + b.spin * t), rx = x - b.x, ry = y - b.y; if (rx * ux + ry * uy > 0 && Math.abs(rx * uy - ry * ux) < b.width / 2 + 1.1) s -= 40 * w; }
      }
      // look further ahead at rock
      const x1 = Math.max(-F, Math.min(F, p.x + dx * 7));
      for (let a = 4; a < 24; a += 2) if (S.terrain.hit(x1, p.y + S.dist + a, 1.3)) s -= 14 - a * 0.4;
      s -= Math.abs(p.x + dx * 4 - goal) * 1.6 + Math.abs(p.y + dy * 3 + 9) * 1.1;
      if (s > best) { best = s; pick = [dx, dy]; }
    }
    if (p.bombs && best < -260 && p.armor < p.maxArmor * 0.5) G.bomb();
    if (S.up('laser') && !p.laser && foes.some(e => Math.abs(e.x - p.x) < 2 && !!(e.info.ground || e.info.sea || e.info.low) === p.low && (e.maxHp > 60 || e.info.boss) && e.y < 15)) G.laser();
    return { x: pick[0], y: pick[1], fire: true, slow: false, drag: null };
  }

  const duel = (run, n, want = {}) => { // straight to a made-up boss at depth n
    for (let k = 1; k < n; k++) { run.bosses = k - 1; const c = Z.endless.deal(run).cards; Z.endless.take(run, c[Math.floor(Z.hash(run.seed, k, 77) * c.length)]); }
    run.sector = n; let L = Z.endless.sector(run); if (q.get('own')) { const H = L.plan ? null : L; let at = 0; for (L = H; !L; ) { run.sector = 3 * Math.ceil(n / 3); run.past = []; run.seed++; L = Z.endless.sector(run); if (L.boss === 'citadel') L = null; } const hp = (3500 * (1 + .4 * (n - 1))) / (3500 * (1 + .4 * (run.sector - 1))); L.heft *= hp ** .7; run.sector = n; } if (want.hull) { let c = 0, d; for (;;) { const at = ++c; let i = 0; d = Z.forge.design(n, want.theme || L.theme, 3000 * (1 + .4 * (n - 1)) ** .7, () => Z.hash(run.seed + at * 31, 5, ++i)); if (d.hull === want.hull && (!want.pods || d.pods.length >= want.pods)) break; } L.plan = d; L.theme = d.theme; L.palette = Z.LEVELS.find(z => z.theme === d.theme).palette; L.boss = 'forged'; }
    return L; };
  if (q.get('do') === 'sim' && q.get('duel')) { const from = +q.get('from'), w = +q.get('w'); for (let i = 0; i < +(q.get('n') || 8); i++) { const n = [1, 2, 4, 5, 7, 8][i % 6], run = Z.endless.begin((from + i) * 101 + w); Z.FIELD_W = w; const L = duel(run, n); let end = null; G.start(L, run.up, { banner() {}, toast() {}, hint() {}, pick() { end = 'won'; S.done = true; }, end() { end = 'dead'; } }, run); const S = G.state, p = S.player; S.queue = []; S.dist = L.length; let dmg = 0, t0 = 0, out0 = 0, maxS = 0, held = null, until = 0, low = 0;
      while (!end && S.time < 260) { const was = p.armor + p.shield; if (S.time >= until || !held) { until = S.time + .22; held = bot(S); if (Math.random() < .18) { held.x = Math.floor(Math.random() * 3) - 1; held.y = Math.floor(Math.random() * 3) - 1; } } const sh = p.shieldDelay; G.update(1 / 60, held); if (S.phase === 'boss') { if (!t0 && S.boss.fight > 0) t0 = S.time; const lost = was - p.armor - p.shield; if (lost > 0) dmg += lost; p.armor = p.maxArmor; const b = S.boss; if (b.fight) { if (b.hull) { const over = Math.abs(b.x) + b.hull.half - w; out0 = Math.max(out0, over); } if (b.y < low) low = b.y; } maxS = Math.max(maxS, S.shots.length); if (!isFinite(b.x + b.y + b.hp)) { out.push('FAIL NaN'); break; } } }
      out.push(`DUEL w${w} n${n} ${L.plan ? L.plan.hull + ' ' + L.plan.last + ' ' + L.plan.pods.map(x => x.kind).join('+') : L.boss} ${S.phase === 'won' || end === 'won' ? 'won' : 'open=' + S.boss.open + ' pods=' + S.enemies.filter(e => e.type === 'pod').length} t=${Math.round(S.time - t0)} dmg=${Math.round(dmg)} over=${out0.toFixed(1)} shots=${maxS}`); } flush(); return; }
  if (q.get('do') === 'sim' && q.get('endless')) { const f = +q.get('kits'); for (let i = 0; i < 1e9; i++) { if (i >= +(q.get('n') || 2)) break; setKit(f); if (q.get('w')) Z.FIELD_W = +q.get('w'); let end = null, h = null, un = 0, per = [], paid = [], had = 0, backs = [], lastBoss = '', boss = 0, was = 1, t0 = 0; const run = Z.endless.begin(), pol = q.get('pol'), choose = () => { const c = Z.endless.deal(run).cards; return pol === 'gun' ? c[0] : c[Math.floor(Math.random() * c.length)]; }; Z.endless.take(run, choose()); const from = +(q.get('from') || 1); for (; run.sector < from; run.sector++) { run.bosses++; Z.endless.take(run, choose()); } was = from; G.start(Z.endless.sector(run), run.up, { banner() {}, toast() {}, hint() {}, pick() { const shop = q.get('shop'); if (shop === 'spend') for (const id of ['repair', 'repair', 'repair', 'bomb', 'redeal']) if (id !== 'repair' || S.player.armor < S.player.maxArmor * .8) G.buy(id); G.onward(choose()); }, ...(q.get('shop') && { fallen() { backs.push(`s${run.sector}@${Math.round(S.time)}`); G.buyBack(); } }), end: r => { end = r; } }, run); const S = G.state; if (from > 1) S.player.power = from; while (!end && S.time < +(q.get('max') || 900)) { if (S.time >= un || !h) { un = S.time + .22; h = bot(S); if (Math.random() < .18) { h.x = Math.floor(Math.random() * 3) - 1; h.y = Math.floor(Math.random() * 3) - 1; } } G.update(1 / 60, h); if (S.phase === 'boss' && !boss) { boss = S.time; lastBoss = S.level.boss + '@' + run.sector; } if (run.sector !== was) { per.push(`${lastBoss}:${Math.round(boss - t0)}+${Math.round(S.time - boss)}`); paid.push(Math.round(S.credits + run.spent - had)); had = S.credits + run.spent; was = run.sector; t0 = S.time; boss = 0; } } out.push(`END ${end ? 'down' : 'limit'} sector ${run.sector} t=${Math.round(S.time)} score ${Math.floor(run.score)} ${end ? S.level.theme + ' ' + S.phase + ' ' + 'phase' : ''} ${JSON.stringify(run.up).replace(/"/g, '')} boost ${S.player.power} paid ${paid.join(',')} backs[${backs.join(' ')}] sectors(fly+boss): ${per.join(' ')}`); } flush(); return; }
  const idle0 = { x: 0, y: 0, fire: false, slow: false, drag: null };
  let held = null, until = 0;
  function human(S) { if (S.time < until && held) return held; until = S.time + 0.22; held = bot(S); if (Math.random() < 0.18) { held.x = Math.floor(Math.random() * 3) - 1; held.y = Math.floor(Math.random() * 3) - 1; } return held; }
  const pilot = q.get('human') ? human : bot;
  if (q.get('do') === 'sim' && q.get('audit')) {
    // Independent of the generator: 1-unit grid, real collision with the plane's radius,
    // sideways speed limited to what the plane can do while the zone scrolls.
    for (const w of (q.get('widths') || '12,17,22,24').split(',').map(Number)) for (const [z, L] of Z.LEVELS.entries()) {
      Z.FIELD_W = w; const t0 = performance.now(); const T = Z.makeTerrain(L); T.hit(0, 5); const ms = performance.now() - t0; const X = Math.floor(w - .9), N = X * 2 + 1, H = L.length + 30;
      const open = []; for (let Y = 0; Y <= H; Y++) { const r = new Uint8Array(N); for (let i = 0; i < N; i++) r[i] = T.hit(i - X, Y, .9) ? 0 : 1; open.push(r); }
      const moves = (Y, i) => { const o = [], lim = Y & 1 ? 2 : 1; for (const s of [-1, 1]) for (let d = s === 1 ? 1 : 0; d <= lim; d++) { const k = i + s * d; if (k < 0 || k >= N || !open[Y][k]) break; if (open[Y + 1][k]) o.push(k); } return o; };
      const good = [], depth = []; good[H] = Uint8Array.from(open[H]); depth[H] = new Uint16Array(N);
      for (let Y = H - 1; Y >= 0; Y--) { good[Y] = new Uint8Array(N); depth[Y] = new Uint16Array(N); for (let i = 0; i < N; i++) { if (!open[Y][i]) continue; const m = moves(Y, i); good[Y][i] = m.some(k => good[Y + 1][k]) ? 1 : 0; if (!good[Y][i]) depth[Y][i] = 1 + Math.max(0, ...m.map(k => depth[Y + 1][k])); } }
      // Only count traps the player can actually fly into.
      let reach = Uint8Array.from(open[0]); const traps = []; let last = -99;
      for (let Y = 0; Y < H; Y++) { const nx = new Uint8Array(N); for (let i = 0; i < N; i++) if (reach[i]) { if (depth[Y][i] >= 8 && Y - last > 12) { traps.push(`${Y}@${i - X}(${depth[Y][i]})`); last = Y; } for (const k of moves(Y, i)) nx[k] = 1; } reach = nx; }
      out.push(`${traps.length ? 'FAIL' : 'PASS'} zone ${z + 1} width ${w * 2}: ${traps.length} dead ends 8+ long, built in ${ms.toFixed(0)}ms ${traps.slice(0, 14).join(' ')}${reach.some(v => v) ? '' : ' NO WAY THROUGH'}`);
      T.dispose();
    }
    flush();
  } else if (q.get('do') === 'sim' && q.get('checks')) {
    const ok = (n, v) => out.push((v ? 'PASS ' : 'FAIL ') + n), $ = i => document.getElementById(i), idle = { x: 0, y: 0, fire: false, slow: false, drag: null };
    const fly = z => { save.unlocked = 7; $('to-mission').click(); document.querySelectorAll('#zones button')[z].click(); $('launch').click(); return G.state; };
    const toBoss = S => { S.queue = []; S.dist = S.level.length; let g = 0; while (!(S.boss && S.boss.fight > 0.2) && g++ < 3000) { S.player.armor = 100; G.update(1 / 60, idle); } };
    $('play').click(); let S = fly(0); toBoss(S);
    S.player.armor = 1; S.player.shield = 0; S.player.safe = 0; S.shots.push({ x: S.player.x, y: S.player.y, vx: 0, vy: 0, r: .4, t: 1 }); G.update(1 / 60, idle);
    ok('bullet kills player', S.phase === 'dead'); S.boss.hp = 1; S.rounds.push({ x: S.boss.x, y: S.boss.y, vx: 0, vy: 0, a: 0, dmg: 99 }); G.update(1 / 60, idle);
    ok('no win after death', S.phase === 'dead'); for (let i = 0; i < 200; i++) G.update(1 / 60, idle); ok('death shows result', !$('result').hidden && $('result-title').textContent === 'Shot down');
    Z.ui.show('hangar'); save.credits = 0; save.earned = {}; S = fly(0); toBoss(S); S.boss.hp = 1; S.rounds.push({ x: S.boss.x, y: S.boss.y, vx: 0, vy: 0, a: 0, dmg: 99 }); G.update(1 / 60, idle);
    ok('boss kill wins', S.phase === 'won'); $('pause').click(); $('abandon').click(); ok('abandon after win pays clear reward', save.earned['0clear'] && save.credits >= 3500 && !$('result').hidden);
    Z.ui.show('hangar'); S = fly(1); S.shake = 1; Z.gl.view.camX = 0; for (let i = 0; i < 300; i++) G.render(false); ok('camera steady while shaking', Z.gl.view.camX === 0);
    S.queue = []; for (let i = 0; i < 120; i++) G.update(1 / 60, idle); S.player.x = 0; S.player.y = -5; S.enemies.length = 0; const x0 = S.player.x;
    for (let i = 0; i < 60; i++) { S.player.safe = 1; G.update(1 / 60, { ...idle, drag: { x: 8, y: 3 } }); } ok('drag moves plane', Math.abs(S.player.x - 8) < .3 && Math.abs(S.player.y - 3) < .3);
    S.shots.push({ x: 0, y: 0, vx: 0, vy: 0, r: .3, t: 0 }); const b = S.player.bombs; G.bomb(); ok('bomb clears bullets', !S.shots.length && S.player.bombs === b - 1);
    for (const w of [12, 22]) for (const z of [0, 1, 2, 3, 4, 5, 6]) { Z.FIELD_W = w; G.start(z, Z.save.loadout(), { banner() {}, toast() {}, hint() {}, end() {} }); const R = G.state; R.queue = []; let jump = 0, deep = 0, longest = 0, hits = 0;
      for (let i = 0; R.dist < R.level.length - 20 && i < 9000; i++) { const P = R.player, x = P.x, y = P.y; P.armor = 100; const seg = Math.floor(i / 150) % 4, inp = { ...idle, x: [1, 0, -1, 0][seg], y: [0, 1, 0, -1][seg] }; if (seg === 1) inp.drag = { x: x > 0 ? w : -w, y: 10 }; G.update(1 / 60, inp);
        if (i > 90) jump = Math.max(jump, Math.hypot(P.x - x, P.y - y)); if (R.terrain.hit(P.x, P.y + R.dist)) { deep++; longest = Math.max(longest, deep); } else deep = 0; }
      ok(`ramming zone ${z} width ${w * 2}: biggest step ${jump.toFixed(2)}, longest inside rock ${(longest / 60).toFixed(2)}s, ${R.rockHits} hits`, jump < 2 && longest < 90); }
    Z.gl.resize(true); S = (Z.ui.show('hangar'), fly(1)); S.queue = [];
    for (const [wing, missile, want] of [[0, 0, 0], [1, 0, 2], [3, 0, 4], [0, 1, 2], [3, 3, 6]]) { G.start(0, { wing, missile }, { banner() {}, toast() {}, hint() {}, end() {} }); const R = G.state; R.queue = []; for (let i = 0; i < 80; i++) G.update(1 / 60, idle); mk0(R); let seek = 0, shots = 0; for (let i = 0; i < 100; i++) { G.update(1 / 60, { ...idle, fire: true, x: i < 50 ? 1 : -1 }); seek = Math.max(seek, R.seekers.length); shots = Math.max(shots, R.rounds.filter(b => Math.abs(b.vx) > 1).length); }
      const far = Math.max(0, ...R.player.wingmen.map(d => Math.hypot(d.x - R.player.x, d.y - R.player.y))); ok('guns ' + wing + ' missiles ' + missile + ': ' + R.player.wingmen.length + ' drones, furthest ' + far.toFixed(1), R.player.wingmen.length === want && far < 7 && !!seek === !!missile && !!shots === !!wing); }
    function mk0(R) { R.enemies.push({ type: 'transport', info: Z.ENEMIES.transport, x: 0, x0: 0, y: 14, r: 2, hp: 1e5, maxHp: 1e5, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1, clock: {}, seed: 1, vx: 0, vy: 0 }); }
    Z.ui.show('hangar'); S = fly(1); S.queue = [];
    const good = localStorage.getItem('zone-z-save'); ok('save written', good && JSON.parse(good).credits > 0);
    for (const w of [12, 22]) { Z.FIELD_W = w; Z.LEVELS.forEach((L, z) => {
      const T = Z.makeTerrain(L), tag = `zone ${z} width ${w * 2}: `; let solid = 0, n = 0, blocked = 0, worst = 99;
      for (let Y = 0; Y < L.length; Y += 1.5) { for (let x = -w; x <= w; x += 1) { n++; if (T.hit(x, Y)) solid++; }
        const c = T.nearestRoute(0, Y); let d = 0; while (d < 12 && !T.hit(c + d, Y) && !T.hit(c - d, Y)) d += .2; worst = Math.min(worst, d); if (d < 2.4) blocked++; }
      ok(tag + `route open (tightest ${worst.toFixed(1)} each side, ${(solid / n * 100).toFixed(0)}% rock)`, !blocked);
      let bad = 0; for (const e of L.script) if (Z.ENEMIES[e.type].ground) { const sea = Z.ENEMIES[e.type].sea, s = T.site(e.x * w / 12, e.Y, sea ? "sea" : "pad"); if (!(sea ? T.sailable : T.buildable)(s.x, s.Y) || !T.exposed(s.x, s.Y)) bad++; } ok(tag + 'ground sites clear and visible, ' + bad + ' bad', !bad);
      const t0 = performance.now(); T.draw(300, Z.gl.view); out.push(`  ${tag}${(performance.now() - t0).toFixed(0)}ms for first screen`); T.dispose();
    }); }
    Z.gl.resize(true); S.player.safe = 9; S.enemies.length = 0; S.rounds.length = 0; const mk = t => { S.enemies.length = 0; const e = { type: t, info: Z.ENEMIES[t], x: 0, x0: 0, y: 5, wx: 0, wy: S.dist + 5, z: 0, r: 1, hp: 1e3, maxHp: 1e3, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1, clock: {}, seed: 1 }; S.enemies.push(e); return e; };
    for (const [type, low, want] of [['depot', false, false], ['depot', true, true], ['transport', false, true], ['transport', true, false]]) { const e = mk(type); S.rounds.length = 0; S.rounds.push({ x: e.x, y: e.y, vx: 0, vy: 0, a: 0, dmg: 5, low }); S.terrain.hit = () => null; G.update(1 / 60, idle); ok(`${low ? 'low' : 'high'} round ${want ? 'hits' : 'misses'} ${type}`, (e.hp < 1e3) === want); }
    for (const [type, contract, want] of [['depot', 0, 250], ['depot', 3, 325], ['transport', 0, 450], ['turret', 0, 0]]) { G.start(0, { contract }, { banner() {}, toast() {}, hint() {}, end() {} }); const T = G.state, info = Z.ENEMIES[type]; T.queue = []; T.luck = -9; T.terrain.hit = () => null; T.player.safe = 9; T.player.x = 9; T.player.y = -14;
      T.enemies.push({ type, info, x: 0, x0: 0, y: 5, wx: 0, wy: T.dist + 5, z: 0, r: 1, hp: 1, maxHp: 1, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1, clock: {}, seed: 1 }); T.rounds.push({ x: 0, y: 5, vx: 0, vy: 0, a: 0, dmg: 9, low: !!info.ground }); G.update(1 / 60, idle);
      const pay = want || info.value; ok(`${type}, contract ${contract}: ${pay} credits at once, ${want ? 'shown over the wreck' : 'with no number'}, nothing to collect [${T.credits}]`, Math.round(T.credits) === pay && !T.pickups.length && JSON.stringify(T.sums.map(m => m.n)) === JSON.stringify(want ? [want] : [])); G.render(false); for (let i = 0; i < 90; i++) G.update(1 / 60, idle); if (want) ok('the number goes away', !T.sums.length); }
    flush();
  } else if (q.get('do') === 'sim') {
    for (const z of (q.get('zones') || '0,1,2').split(',').map(Number)) for (const f of (q.get('kits') || '0').split(',').map(Number)) {
      const runs = [];
      for (let n = 0; n < +(q.get('n') || 3); n++) {
        setKit(f); until = 0; let end = null, bossAt = 0, hurtBy = {};
        if (q.get('w')) Z.FIELD_W = +q.get('w');
        G.start(z, Z.save.loadout(), { banner() {}, toast() {}, hint() {}, end: r => { end = r; } });
        const S = G.state; let last = S.player.armor + S.player.shield, maxShots = 0;
        while (!end && S.time < 420) {
          const god = q.get('god'); if (god) S.player.armor = S.player.maxArmor;
          G.update(1 / 60, pilot(S)); if (S.phase === 'boss' && !bossAt) bossAt = S.time;
          maxShots = Math.max(maxShots, S.shots.length);
        }
        runs.push(`${end ? (end.won ? 'WON' : 'died') : 'TIMEOUT'} t=${S.time.toFixed(0)} d=${S.dist.toFixed(0)} boss=${bossAt ? (S.time - bossAt).toFixed(0) + 's' : '-'} cr=${S.credits} tgt=${S.targets}/${S.level.target.need} kills=${S.killed}/${S.spawned} rock=${S.rockHits} armor=${S.player.armor.toFixed(0)} maxShots=${maxShots} st=${S.boss?.stage ?? '-'} pr=${+!!(S.player.twin || S.player.superBomb)}`);
      }
      out.push(`zone ${z} kit ${f}\n  ` + runs.join('\n  '));
    }
    flush();
  } else {
    setKit(kit); save.unlocked = 7; if (kit) save.credits = 5230; if (q.get('open')) { for (let i = 0; i < 7; i++) save.earned[i + 'clear'] = true; save.endless = { score: 128400, sector: 9, distance: 5230, time: 872, bosses: 8 }; Z.ui.show('title'); }
    if (q.get('screen') === 'title') return;
    document.getElementById('play').click();
    if (q.get('choose')) document.querySelector('[data-id=' + q.get('choose') + ']').click();
    if (q.get('screen') === 'hangar') return;
    document.getElementById('to-mission').click(); document.querySelectorAll('#zones button')[zone].click();
    if (q.get('screen') === 'mission') return;
    if (q.get('bombs')) { const deal = Z.endless.deal; Z.endless.deal = run => { run.up = { bomb: 3 }; for (let s = 1; s < 4000; s++) { const seed = run.seed; run.seed = s; const d = deal(run); run.seed = seed; if (d.cards.some(c => c.id === 'superBomb')) { run.up = { bomb: 1 }; const e = [...Array(400).keys()].map(i => deal({ ...run, seed: i, bosses: 1 }).cards.find(c => c.id === 'bomb')).find(Boolean); d.cards[1] = e; return d; } } return deal(run); }; }
    document.getElementById('launch').click(); if (zone === 7) { const n = +(q.get('nth') || 0); if (q.get('screen') === 'cards' && !n) return; const real = performance.now.bind(performance); let skew = 600; performance.now = () => real() + skew; const tap = i => { skew += 600; document.getElementById('deck').children[i].click(); }; tap(0); if (n) { const S = G.state; for (let k = 1; k <= n; k++) { S.run.bosses = k; S.run.sector = k; S.rockHits = 0; S.player.armor = 71; S.credits = +(q.get('credits') || 9000); G.finish(true); if (k < n) tap(k % 3); } Z.game.update = () => {}; return; } }
    if (q.get('cloud')) { const S = G.state; S.phase = 'won'; S.phaseTime = 3; Z.ui.hud(S); document.getElementById('fade').style.transition = 'none'; Z.game.update = () => {}; return; } if (q.get('sec')) { const S = G.state; S.run.sector = +q.get('sec'); S.run.score = 48213; S.time = 90; G.enter(Z.endless.sector(S.run)); }
    if (q.get('hull')) { const n = +(q.get('n') || 4), run = Z.endless.begin(+(q.get('seed') || 5)), L = duel(run, n, { hull: q.get('hull'), theme: q.get('theme'), pods: +(q.get('pods') || 0) }); G.start(L, run.up, { banner() {}, toast() {}, hint() {}, pick() {}, end() {} }, run); const S = G.state, P = S.player; S.queue = []; S.dist = L.length; S.terrain.hit = () => null; const cut = +(q.get('kill') || 0), T = +(q.get('ct') || 3); for (let i = 0; i < 3000 && !(S.boss?.fight > T && (!q.get('lunge') || S.boss.lunge > .6)); i++) { P.armor = 100; P.safe = 1; P.x = +(q.get('px') || 0); P.y = -10; for (const e of S.enemies) if (e.type === 'pod' && S.boss.fight > T - 1.6 && S.enemies.filter(o => o.type === 'pod').indexOf(e) < cut && !S.cut) { e.locked = false; S.rounds.push({ x: e.x, y: e.y, vx: 0, vy: 0, a: 0, dmg: 9e3, low: false }); } if (S.boss?.fight > T - 1.5) S.cut = 1; G.update(1 / 60, idle0); if (q.get('fell') && S.boss?.fight > T - .8) { S.boss.locked = false; S.boss.hp = 1; S.rounds.push({ x: S.boss.x, y: S.boss.y, vx: 0, vy: 0, a: 0, dmg: 9e3, low: false }); if (S.phase === 'won' && S.phaseTime > .7) break; } } P.safe = 0; Z.ui.hud(S); Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; return; }
    const S = G.state, to = +(q.get('to') || 100), boss = +(q.get('boss') || 0);
    if (boss) { S.queue = []; S.dist = S.level.length; }
    let guard = 0;
    while (guard++ < 40000 && G.state && !S.done && (boss ? !(S.boss && S.boss.fight > boss) : S.dist < to)) { S.player.armor = S.player.maxArmor; if (boss && S.boss) { S.boss.hp = Math.max(S.boss.hp, S.boss.maxHp * +(q.get('hp') || 0.9)); if (S.boss.fight && q.get('hp')) { S.boss.hp = S.boss.maxHp * +q.get('hp'); if (q.get('noarms')) for (const e of S.enemies) if (e.type === 'arm') e.gone = true; } } G.update(1 / 60, bot(S)); }
    if (q.get('breach')) { for (const e of S.enemies) if (e.info.part) e.hp = 1; S.player.x = 0; S.player.y = -9; for (const e of S.enemies) if (e.info.part) { S.rounds.push({ x: e.x, y: e.y, vx: 0, vy: 0, a: 0, dmg: 9, low: true }); } for (let i = 0; i < +q.get('breach') * 60; i++) { S.player.armor = 999; S.player.safe = 1; S.player.low = true; G.update(1 / 60, idle0); } S.player.safe = 0; Z.ui.hud(S); Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; } if (q.get('trans')) { S.boss.hp = S.boss.maxHp * .335; for (let i = 0; i < 200 && S.boss.stage !== 1; i++) G.update(1 / 60, idle0); S.boss.hp = S.boss.maxHp * .32; for (let i = 0; i < +q.get('trans') * 60; i++) { S.player.armor = 999; G.update(1 / 60, idle0); } const u = Z.game.update; Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; }
    if (q.get('split')) { document.getElementById('banner').style.display = 'none'; S.boss.hp = 1; S.terrain.hit = () => null; for (let i = 0; i < +q.get('split') * 60; i++) { S.player.armor = 100; G.update(1 / 60, idle0); if (q.get('down') && i === 60) S.enemies.find(e => e.type === q.get('down')).hp = 0.01; } Z.ui.hud(S); Z.game.update = () => {}; }
    if (q.get('cit')) { const st = +q.get('cit'), P = S.player, b = S.boss; S.terrain.hit = () => null; const go = n => { for (let i = 0; i < n; i++) { P.armor = 100; P.safe = 1; P.x = +(q.get('px') || 0); P.y = -9; G.update(1 / 60, idle0); } }; if (st) { for (const e of S.enemies) if (e.info.part) { e.gone = true; } } if (st > 1) { while (b.stage < 1) go(1); b.hp = b.maxHp * .72; go(1); } if (st > 2) { while (b.stage < 2) go(1); b.hp = b.maxHp * .38; go(1); } if (st && !q.get('mid')) while (b.stage < st) go(1); if (q.get('twin')) P.twin = true; go(+(q.get('ct') || 0) * 60); if (q.get('twin')) { P.laser = 0; G.laser(); go(45); } if (q.get('sb')) { P.superBomb = true; G.bomb(); go(9); } P.safe = 0; P.low = st === 0; P.depth = st === 0 ? 1 : 0; Z.ui.hud(S); Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; }
    if (q.get('until')) { const w = q.get('until'), P = S.player; for (let i = 0; i < 4000; i++) { P.armor = 100; P.safe = 1; P.x = 0; P.y = -8; P.low = true; if (w === 'relay' || w === 'searchlight' || w === 'submarine' || w === 'freighter' ? S.enemies.some(e => e.type === w && !e.under && e.y < 7 && e.y > -4) : w === 'wire' ? S.enemies.some(e => e.link && e.y < 6) : w === 'raider' ? S.enemies.some(e => e.type === w && !e.under && e.t > 2.2) : w === 'shells' ? S.shells.filter(c => c.blast && c.t > .75).length > 2 : S.beams.some(b => b.e.type === w && b.e.y < 13 && b.t > b.warn * (q.get('warn') ? .6 : 1.25))) break; G.update(1 / 60, idle0); } P.safe = 0; P.depth = 1; Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; }
    if (q.get('paid')) { S.queue = []; S.shots = []; S.player.safe = 0; S.player.low = true; [['depot', -7, 6], ['relay', 0, 9], ['freighter', 7, 4], ['transport', 3, -1], ['raider', -4, -2]].forEach(([type, x, y]) => { const e = { type, info: Z.ENEMIES[type], x, x0: x, y, wx: x, wy: S.dist + y, z: 0, r: 1, hp: 1, maxHp: 1, yaw: 0, roll: 0, t: 0, flash: 0, scale: 1, clock: {}, seed: 1 }; S.enemies.push(e); S.rounds.push({ x, y, vx: 0, vy: 0, a: 0, dmg: 9, low: !!e.info.ground || !!e.info.low }); }); for (let i = 0; i < +q.get('paid') * 60; i++) G.update(1 / 60, idle0); Z.ui.hud(S); Z.game.update = () => {}; }
    if (q.get('supply')) { const P = S.player; S.enemies = []; S.shots = []; S.terrain.hit = () => null; S.queue = [{ type: 'transport', x: 0, Y: S.dist }]; for (let i = 0; i < +q.get('supply') * 60; i++) { P.armor = 100; P.safe = 1; P.x = 6; P.y = -11; G.update(1 / 60, idle0); } P.safe = 0; Z.ui.hud(S); Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; }
    if (q.get('zap')) { const P = S.player; if (q.get('zap') === 'low') P.low = true; P.laser = 0; if (!q.get('rock')) S.terrain.hit = () => null; G.laser(); for (let i = 0; i < 45; i++) { P.armor = 100; G.update(1 / 60, idle0); } Z.ui.hud(S); Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; }
    if (q.get('pose')) { const P = S.player; P.low = q.get('pose') !== 'high'; for (const d of P.wingmen) d.x = undefined; P.depth = { high: 0, low: 1, mid: .45 }[q.get('pose')]; P.x = 0; P.y = -4; P.roll = 0; P.safe = 0; P.vx = 0; if (q.get('shield')) { const how = q.get('shield'); S.time = how === 'hit' ? 301 : 300.2; P.shield = P.maxShield * (how === 'over' ? 1.5 : 1); P.shieldDelay = 9; if (how === 'hit') P.struck = { from: +(q.get('from') || 0.8), t: 0.1 }; } S.shots.length = 0; S.rounds.forEach(b => { b.low = P.low; }); Z.gl.view.camX = 0; S.terrain.hit = () => null; const u = Z.game.update; u(1e-4, { x: 0, y: 0, fire: false }); Z.game.update = () => {}; document.getElementById('banner').style.display = 'none'; }
    if (q.get('fallen')) { S.credits = +q.get('fallen'); S.run.sector = 7; S.player.power = 4; S.was = 'boss'; S.phase = 'dead'; S.phaseTime = 3; G.update(1 / 60, idle0); Z.game.update = () => {}; }
    if (q.get('over')) { S.player.shield = S.player.maxShield + 30; Z.ui.hud(S); Z.game.update = () => {}; }
    if (q.get('screen') === 'paused') document.getElementById('pause').click();
    if (q.get('screen') === 'result' && zone === 7) { Z.game.state.run.score = 131250; Z.game.state.run.kills = 412; Z.game.finish(false); } else if (q.get('screen') === 'result') Z.ui.settle({ won: true, index: zone, credits: 4210, targets: 8, killed: 50, spawned: 60, rockHits: 1 });
    out.push('ok'); flush();
  }
})();
