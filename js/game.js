// The flight itself: player, enemies, bullets, pickups, objectives.
// update() is pure simulation; render() draws the current state.
'use strict';

Z.game = (() => {
  const { FIELD_H: FH, CAM_HEIGHT: CAM } = Z;
  const LOW = -5.5; // height of low flight, between the ground and the tops of the blocks
  let FW = 12, WIDE = 1; // field half-width for this flight, and how that compares to a phone
  const TAU = Math.PI * 2, DOWN = -Math.PI / 2;
  const { NORMAL, GLOW, tri, ngon, ring, bar } = Z.gl.fx;
  const view = Z.gl.view, R = Z.rules;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const sfx = name => Z.sound.play(name);

  const WHITE = Z.rgb('#ffffff'), INK = Z.rgb(Z.INK), CYAN = Z.rgb('#6ff3ff'), HOT = Z.rgb('#ff2f6d'),
    AMBER = Z.rgb('#ffb02e'), FIRE = Z.rgb('#ff7a2e'), GREEN = Z.rgb('#3ddc84'), GOLD = Z.rgb('#ffd23f'), PALE = Z.rgb('#fff1b8');

  let S = null; // everything about the current flight

  // ==== Setup ===============================================================
  // Start a flight. The plane, credits and weapons last until it ends. A flight can go
  // on through several levels: enter() swaps in the next one. An endless one also has a
  // `run`, from Z.endless, which keeps its score.
  function start(level, upgrades, hooks, run = null) {
    dispose();
    const up = id => upgrades[id] || 0;
    FW = Z.FIELD_W;
    WIDE = FW / 12;
    const armor = R.armor(up), shield = R.shield(up);
    S = {
      hooks, up, run, time: 0, arrived: 0, credits: 0, luck: 0.3,
      player: {
        x: 0, y: -22, vx: 0, vy: 0, kx: 0, ky: 0, roll: 0,
        armor, maxArmor: armor, shield, maxShield: shield, shieldDelay: 0,
        safe: 2.5, gun: 0, wing: 0, missile: 1, power: 0, drones: 0, low: false, depth: 0, slide: 0, bombs: R.bombs(up), flash: 0, struck: null, laser: 0, lasing: 0, reach: [], twin: false, superBomb: false, burn: 0,
        wingmen: formation(upgrades).map(newDrone),
      },
    };
    enter(level);
    return S;
  }

  // Put the plane at the start of a level, with nothing left over from the last one.
  function enter(level) {
    S.terrain?.dispose();
    if (level.plan) Z.forge.fit(level.plan);
    Object.assign(S, {
      level, tier: level.tier, fierce: Math.min(level.tier, 3), terrain: Z.makeTerrain(level), queue: populate(level),
      dist: 0, phase: 'fly', phaseTime: 0, done: false, boss: null, bossHp: 0, wreck: null,
      enemies: [], shots: [], rounds: [], seekers: [], beams: [], shells: [], pickups: [], sums: [], sparks: [], rings: [], bolts: [], debris: [],
      dark: 0, pace: 1, shake: 0,
      spawned: 0, killed: 0, targets: 0, rockHits: 0,
    });
    // Pick spots for ground targets now, so landing pads can be drawn under the fixed
    // ones. Tanks go last, to keep clear of the pads.
    for (const kind of ['pad', 'tank', 'sea']) for (const s of S.queue) {
      const info = Z.ENEMIES[s.type];
      if (info.ground && standing(info) === kind) s.spot = S.terrain.reserve(s.x, s.Y, kind);
    }
    if (S.run) S.queue = S.queue.filter(s => !s.spot?.poor); // made-up land doesn't always have room
    S.hooks.banner(level.name, level.target ? level.target.label : level.place);
  }

  // Endless mode: a boss is down, so patch the plane up. Returns the bonus for a clean sector.
  function patchUp() {
    const { run, player: p } = S, bonus = S.rockHits ? 0 : 2000 * run.sector;
    if (bonus) score(2000);
    // Citadel's prize lasts until the next boss is down, unless a card made it yours for good.
    if (run.prize) { p.twin = p.superBomb = run.prize = false; refit(); }
    else run.prize = (p.twin && !S.up('twin')) || (p.superBomb && !S.up('superBomb'));
    p.armor = Math.min(p.maxArmor, p.armor + p.maxArmor * 0.3);
    addBombs(R.bombsBack(S.up));
    return bonus;
  }
  // Fit whatever the last card added.
  function refit() {
    const p = S.player, armor = R.armor(S.up), shield = R.shield(S.up);
    p.armor = S.up('patch') ? armor : p.armor + armor - p.maxArmor;
    S.run.up.patch = 0;
    p.shield += shield - p.maxShield;
    p.maxArmor = armor;
    p.maxShield = shield;
    p.twin ||= !!S.up('twin');
    p.superBomb ||= !!S.up('superBomb');
    p.wingmen = [...formation(S.run.up).map(newDrone), ...p.wingmen.filter(d => d.kind === 'escortDrone')];
  }
  // Take a card, then fly on into the next sector.
  function onward(card) {
    const { run, player: p } = S;
    Z.endless.take(run, card);
    if (card.id === 'bomb') addBombs(1);
    refit();
    Object.assign(p, { x: 0, y: -22, vx: 0, vy: 0, kx: 0, ky: 0, roll: 0, slide: 0, safe: 2.5, laser: 0, lasing: 0, burn: 0 });
    for (const d of p.wingmen) d.x = undefined;
    run.sector++;
    S.arrived = S.time;
    enter(Z.endless.sector(run));
    Z.sound.music(S.level.theme);
  }
  // What credits buy after a boss. `left` is false when there is nothing to sell.
  function shop() {
    const { run, player: p } = S, n = run.sector, P = R.prices, armor = Math.min(R.REPAIR, Math.ceil(p.maxArmor - p.armor));
    return [
      { id: 'redeal', name: 'Redeal cards', price: P.redeal(n, run.redeals), left: !!Z.endless.redeal(run) },
      { id: 'repair', name: armor > 0 ? `Repair ${armor} armor` : 'Armor is full', price: P.repair(n, armor), left: armor > 0 },
      { id: 'bomb', name: p.bombs < bombRoom() ? 'Buy a bomb' : 'Bombs are full', price: P.bomb(n), left: p.bombs < bombRoom() },
    ].map(o => ({ ...o, can: o.left && S.credits >= o.price }));
  }
  const spend = n => { S.credits -= n; S.run.spent += n; };
  function buy(id) {
    const { run, player: p } = S, { can, price } = shop().find(o => o.id === id);
    if (!can) return false;
    spend(price);
    if (id === 'redeal') Object.assign(run, Z.endless.redeal(run));
    if (id === 'repair') p.armor = Math.min(p.maxArmor, p.armor + R.REPAIR);
    if (id === 'bomb') addBombs(1);
    return true;
  }

  // Shot down in endless: pay to fly back in where you left off. The boss keeps its damage,
  // you keep your cards and lose half your cannon boosts. Losing them all left you too weak to last.
  const wayBack = () => R.prices.buyBack(S.run.sector, S.run.rebuys);
  function buyBack() {
    const p = S.player, price = wayBack();
    if (!S.done || S.phase !== 'dead' || S.credits < price) return false;
    spend(price);
    if (!S.run.rebuys++) S.run.solo = S.run.sector;
    Object.assign(p, {
      x: clamp(S.terrain.nearestRoute(p.x, S.dist - 10), -FW + 0.9, FW - 0.9), y: -22, vx: 0, vy: 0, kx: 0, ky: 0, roll: 0, slide: 0,
      armor: p.maxArmor, shield: p.maxShield, shieldDelay: 0, safe: 4, flash: 0, power: Math.ceil(p.power / 2), laser: 0, lasing: 0, burn: 0,
    });
    for (const d of p.wingmen) d.x = undefined;
    S.shots = [];
    S.shells = [];
    S.beams = [];
    S.enemies = S.enemies.filter(e => e.type !== 'missile');
    Object.assign(S, { phase: S.was, phaseTime: 0, arrived: S.time, done: false });
    Z.sound.music(S.level.theme, S.phase === 'boss');
    S.hooks.banner('Back in', S.phase === 'boss' ? 'It is still damaged' : '');
    return true;
  }
  // Points count for more the deeper you are.
  function score(n) { if (S.run) S.run.score += n * S.run.sector; }

  const standing = info => info.sea ? 'sea' : info.tracks ? 'tank' : 'pad'; // the kind of spot it needs

  // Zones are written for a 24-wide field. Stretch them to fit, and on wide
  // fields give some small enemies and objective targets a partner on the other side.
  function populate({ script, target }) {
    const out = [];
    script.forEach((s, i) => {
      const odds = s.type === target?.kind ? 0.45 : PAIRED.includes(s.type) ? 0.22 : 0;
      out.push({ ...s, x: s.x * WIDE });
      if (WIDE < 1.35 || Z.hash(i, 7) > odds) return;
      const x = Math.abs(s.x) < 2 ? (Z.hash(i, 8) < 0.5 ? -7 : 7) : -s.x;
      out.push({ ...s, x: x * WIDE, Y: s.Y + 4, turn: s.turn && -s.turn, gift: undefined });
    });
    return out;
  }
  const PAIRED = ['dart', 'viper', 'wasp', 'mine', 'balloon', 'turret', 'tank', 'lasertank', 'sam', 'flak'];

  // ==== Escort drones =======================================================
  // Bought weapons fly alongside as drones. `slot` is the place each one keeps,
  // relative to the plane.
  function formation(up) {
    const out = [], pair = (kind, x, y, index = 0) => { for (const s of [-1, 1]) out.push({ kind, side: s, index, slot: [s * x, y] }); };
    if (up.wing) pair('gunDrone', 2.7, -0.3);
    if (up.wing >= 3) pair('gunDrone', 3.7, -1.5, 1);
    if (up.missile) pair('missileDrone', 1.6, -3.1);
    return out;
  }
  // Each drone wanders a little around its slot, out of step with the others.
  const wander = (d, t) => {
    const k = d.slot[0] * 1.9 + d.slot[1];
    return [d.slot[0] + Math.sin(t * 1.7 + k) * 0.22, d.slot[1] + Math.sin(t * 2.3 + k * 2) * 0.26];
  };
  function updateDrones(dt) {
    const p = S.player, f = bodyScale(p);
    for (const d of p.wingmen) {
      let [x, y] = wander(d, S.time);
      // Tuck in close rather than hang over a mountain.
      const tight = S.terrain.hit(p.x + d.slot[0], p.y + d.slot[1] + S.dist, 0.5);
      d.tuck += ((tight ? 0.5 : 1) - d.tuck) * Math.min(1, dt * 8);
      x *= d.tuck;
      if (d.x === undefined) { d.x = p.x + x; d.y = p.y + y; }
      const before = d.x, ease = Math.min(1, dt * 11);
      d.x += (p.x + x * f - d.x) * ease;
      d.y += (p.y + y * f - d.y) * ease;
      d.roll += (clamp((d.x - before) / dt * 0.06, -0.8, 0.8) - d.roll) * ease;
      d.kick = Math.max(0, d.kick - dt * 5);
    }
  }
  const newDrone = d => ({ ...d, x: undefined, y: 0, roll: 0, kick: 0, tuck: 1 });
  const ESCORTS = [-1, 1].map(s => ({ kind: 'escortDrone', side: s, index: 0, slot: [s * 2.2, 1.7] }));

  function dispose() {
    if (S) S.terrain.dispose();
    S = null;
  }

  // ==== Effects =============================================================
  function spark(x, y, n, color, speed, size, life = 0.5) {
    for (let i = 0; i < n && S.sparks.length < 700; i++) {
      const a = Math.random() * TAU, v = speed * rand(0.25, 1);
      S.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: size * rand(0.5, 1.2), a, spin: rand(-9, 9), t: 0, life: life * rand(0.6, 1.3), color });
    }
  }
  const pulse = (x, y, r, color, life = 0.35) => S.rings.push({ x, y, r, color, t: 0, life });
  function explode(x, y, size) {
    spark(x, y, 5 + size * 5, FIRE, 5 + size * 4, 0.3 + size * 0.17, 0.55);
    spark(x, y, 3 + size * 3, GOLD, 4 + size * 3, 0.25 + size * 0.12, 0.45);
    spark(x, y, 3 + size * 3, INK, 4 + size * 2, 0.25 + size * 0.14, 0.8);
    pulse(x, y, 1.2 + size * 1.5, WHITE);
    S.shake = Math.min(1.2, S.shake + size * 0.1);
    sfx(size >= 3 ? 'bigboom' : 'boom');
  }

  // ==== Player ==============================================================
  const STRUCK = 0.55; // how long the shield stays lit where it was hit
  // `from` is the direction it came from, if it has one. The shield lights up on that side.
  function hurt(amount, sound = 'hurt', from = null) {
    const p = S.player;
    if (p.safe > 0 || S.phase === 'dead' || S.phase === 'won') return false;
    amount *= R.guard(S.up);
    const soaked = Math.min(p.shield, amount);
    p.shield -= soaked;
    if (soaked) p.struck = { from, t: 0 };
    p.armor -= amount - soaked;
    p.shieldDelay = 3;
    p.safe = 0.45;
    p.flash = 1;
    S.shake = Math.min(1.2, S.shake + 0.45);
    sfx(sound);
    if (p.armor <= 0) {
      p.armor = 0;
      explode(p.x, p.y, 4);
      for (const d of p.wingmen) explode(d.x, d.y, 0.8);
      spark(p.x, p.y, 24, WHITE, 16, 0.5, 1);
      S.was = S.phase;
      S.phase = 'dead';
      S.phaseTime = 0;
      S.beams.length = 0;
      Z.sound.music();
      sfx('lose');
    }
    return true;
  }

  const side = o => Math.atan2(o.y - S.player.y, o.x - S.player.x); // which side of you it is on

  const bombRoom = () => R.bombRoom(S.up, !!S.run);
  const addBombs = n => { S.player.bombs = Math.min(bombRoom(), S.player.bombs + n); };
  function bomb() {
    const p = S.player;
    if (p.bombs <= 0 || S.phase === 'dead' || S.phase === 'won' || p.y < -FH) return;
    p.bombs--;
    p.safe = Math.max(p.safe, 1.6);
    S.shots.length = S.shells.length = 0;
    S.shake = 1.2;
    pulse(p.x, p.y, 30, WHITE, 0.7);
    pulse(p.x, p.y, 22, AMBER, 0.9);
    sfx('bomb');
    const big = p.superBomb, { boss, rest } = R.bombDamage(big, !!S.run);
    if (big) {
      p.burn = Z.BOMB.burn;
      p.safe = Math.max(p.safe, Z.BOMB.burn);
      pulse(p.x, p.y, 38, FIRE, 1.2);
      for (let i = 0; i < 8; i++) explode(p.x + Math.cos(i / 8 * TAU) * 7, p.y + Math.sin(i / 8 * TAU) * 7, 2);
    }
    for (const e of [...S.enemies]) if (e.y < view.top + 1) damage(e, (e.info.boss ? boss : rest) * R.payload(S.up), true);
  }

  // The big laser: a moment to charge, then a beam straight ahead that moves with the plane.
  const beamsOf = p => p.twin ? [p.x - Z.LASER.twin, p.x + Z.LASER.twin] : [p.x];
  function laser() {
    const p = S.player;
    if (!S.up('laser') || p.laser > 0 || S.phase === 'dead' || S.phase === 'won' || S.time - S.arrived < 1) return;
    p.laser = Z.LASER.recharge[S.up('laser')];
    p.lasing = Z.LASER.charge + Z.LASER.burn;
    sfx('charge');
  }
  const burning = p => p.lasing > 0 && p.lasing <= Z.LASER.burn;
  function updateLaser(dt) {
    const p = S.player, { burn, dps, width } = Z.LASER;
    if (p.laser > 0 && (p.laser = Math.max(0, p.laser - dt)) === 0) { sfx('ready'); pulse(p.x, p.y, 3, lightColor(p), 0.4); }
    if (p.lasing <= 0) return;
    if (S.phase === 'won') { p.lasing = 0; return; }
    const before = p.lasing;
    p.lasing -= dt;
    if (!burning(p)) return;
    if (before > burn) sfx('laser');
    S.shake = Math.max(S.shake, 0.45);
    // Each beam reaches to the first block in the way, or the top of the screen.
    const from = p.y + 1.8, half = width / 2;
    p.reach = beamsOf(p).map(x => {
      let end = from;
      while (end < view.top + 1 && !S.terrain.hit(x, end + S.dist)) end += 0.4;
      return end;
    });
    for (const [i, x0] of beamsOf(p).entries()) {
      const end = p.reach[i];
      if (end < view.top) spark(x0, end, 1, WHITE, 12, 0.35, 0.3);
      for (const b of S.shots) if (Math.abs(b.x - x0) < half + b.r && b.y > from && b.y < end) { b.gone = true; spark(b.x, b.y, 1, HOT, 5, 0.25, 0.3); }
      for (const e of [...S.enemies]) {
        if (e.gone || e.locked || e.shut || (e.type !== 'missile' && !sameLevel(e, p.low))) continue;
        const parts = (e.circles || e.info.circles || [[0, 0, e.r]]).map(([dx, dy, r]) => [e.x - dx, e.y - dy, r]);
        const struck = parts.find(([x, y, r]) => Math.abs(x - x0) < half + r && y + r > from && y - r < end);
        if (!struck) continue;
        if (Math.random() < dt * 40) spark(clamp(struck[0], x0 - half, x0 + half), struck[1] - struck[2] * 0.6, 1, WHITE, 9, 0.35, 0.3);
        damage(e, dps * R.focus(S.up) * dt);
        if (S.phase === 'won') return;
      }
    }
  }

  const impact = () => R.impact(S.up);
  const earn = n => { S.credits += R.pay(S.up, n); };

  // Switch between high flight (hits aircraft) and low flight (hits ground targets).
  function dive() {
    const p = S.player;
    if (S.phase === 'dead' || S.phase === 'won' || S.time < 1) return;
    p.low = !p.low;
    pulse(p.x, p.y, 3.4, p.low ? GOLD : CYAN, 0.4);
    sfx(p.low ? 'dive' : 'climb');
  }

  function fire(x, y, angle, dmg, chain = 0) {
    const pierce = S.up('pierce'); // how many more targets it can go through
    S.rounds.push({ low: S.player.low, x, y, vx: Math.cos(angle) * 42, vy: Math.sin(angle) * 42, a: angle, dmg: R.pierced(S.up, dmg), pierce, struck: null, fire: R.flame(S.up), chain });
  }

  function updatePlayer(dt, input) {
    const p = S.player;
    p.safe = Math.max(0, p.safe - dt);
    p.flash = Math.max(0, p.flash - dt * 5);
    if (p.struck && (p.struck.t += dt) > STRUCK) p.struck = null;
    if (p.burn > 0) { // a super bomb keeps burning off bullets
      p.burn -= dt;
      S.shots.length = S.shells.length = 0;
      spark(p.x + rand(-FW, FW), p.y + rand(-4, 20), 1, Math.random() < 0.5 ? FIRE : GOLD, 6, 0.6, 0.5);
    }
    if (p.drones > 0 && (p.drones -= dt) <= 0) {
      p.drones = 0;
      p.wingmen = p.wingmen.filter(d => d.kind !== 'escortDrone');
    }

    if (S.phase === 'won') { // fly off the top
      p.vy += 30 * dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      p.vx *= 1 - 3 * dt;
      p.roll *= 1 - 5 * dt;
      return;
    }

    const top = R.speed(S.up, WIDE);
    p.depth += (p.low - p.depth) * Math.min(1, dt * 7);
    let wx = 0, wy = 0;
    if (input.drag) { // keep pace with the finger, a little faster than a key press
      wx = (input.drag.x - p.x) * 16;
      wy = (input.drag.y - p.y) * 16;
      const len = Math.hypot(wx, wy), max = top * 1.5;
      if (len > max) { wx *= max / len; wy *= max / len; }
    } else {
      const len = Math.hypot(input.x, input.y);
      const speed = top * (input.slow ? 0.45 : 1) / Math.max(1, len);
      wx = input.x * speed;
      wy = input.y * speed;
    }
    const grip = Math.min(1, dt * (input.drag ? 26 : 14));
    p.vx += (wx - p.vx) * grip;
    p.vy += (wy - p.vy) * grip;
    p.kx *= Math.exp(-6 * dt);
    p.ky *= Math.exp(-6 * dt);
    p.x = clamp(p.x + (p.vx + p.kx) * dt, -FW + 0.9, FW - 0.9);
    if (S.time - S.arrived < 1.2) p.y += (-10 - p.y) * Math.min(1, dt * 4); // fly in from below
    else p.y = clamp(p.y + (p.vy + p.ky) * dt, -FH + 2.6, FH - 3);
    p.roll += (clamp(p.vx / top, -1, 1) * 0.75 - p.roll) * Math.min(1, dt * 10);

    // Rock. Two passes, so being pushed off one face can't leave you in another.
    for (let pass = 0; pass < 2; pass++) {
      const h = S.terrain.hit(p.x, p.y + S.dist, 0.85 + 0.3 * p.depth);
      if (!h) { if (!pass) p.slide = 0; break; }
      h.depth = Math.min(h.depth, dt * 30); // a quick slide, never a jump
      // Pinned against the bottom edge: slide round the peak, keeping to one side until clear.
      const pinned = p.y <= -FH + 3.2 && (p.slide || h.ny < -0.3);
      if (pinned) {
        p.slide = p.slide || (S.terrain.nearestRoute(p.x, p.y + S.dist) < p.x ? -1 : 1);
        h.nx = p.slide;
        h.ny = 0;
        h.depth = dt * 30;
      } else p.slide = 0;
      p.x = clamp(p.x + h.nx * h.depth, -FW + 0.9, FW - 0.9);
      p.y = clamp(p.y + h.ny * h.depth, -FH + 2.6, FH - 3);
      const into = p.vx * h.nx + p.vy * h.ny;
      if (into < 0) { p.vx -= into * h.nx; p.vy -= into * h.ny; }
      if (pass === 0 && hurt(30 * impact(), 'rock', Math.atan2(-h.ny, -h.nx))) {
        S.rockHits++;
        p.safe = 1.1;
        p.kx = h.nx * 13;
        p.ky = h.ny * 13;
        spark(p.x - h.nx * 0.8, p.y - h.ny * 0.8, 14, Z.rgb(S.level.palette.rim), 10, 0.35);
      }
      if (pinned) break;
    }

    // Shield recharge
    p.shieldDelay -= dt;
    if (p.shieldDelay <= 0) p.shield = Math.min(p.maxShield, p.shield + R.recharge(S.up) * dt);

    // Weapons
    const rate = R.fireRate(S.up);
    if (input.fire && S.time > 1) {
      p.gun -= dt;
      p.wing -= dt;
      p.missile -= dt;
      if (p.gun <= 0) {
        p.gun = Math.max(0, p.gun + 0.125 / rate);
        for (const [dx, a, dmg] of R.cannon(S.up, p.power)) fire(p.x + dx, p.y + 1.6, Math.PI / 2 + a, dmg);
        for (const d of p.wingmen) if (d.kind === 'escortDrone') { fire(d.x, d.y + 0.6, Math.PI / 2, 4, S.up('chain')); d.kick = 0.6; }
        sfx('shot');
      }
      if (S.up('wing') && p.wing <= 0) {
        p.wing = 0.25 / rate;
        for (const d of p.wingmen) {
          if (d.kind !== 'gunDrone') continue;
          const [a, dmg] = Z.WING[S.up('wing')][d.index];
          fire(d.x, d.y + 0.7, Math.PI / 2 - d.side * a, dmg, S.up('chain'));
          d.kick = 1;
        }
      }
      if (S.up('missile') && p.missile <= 0 && S.enemies.some(e => targetable(e, p.low))) {
        const m = Z.MISSILE[S.up('missile')];
        p.missile = m.every;
        const racks = p.wingmen.filter(d => d.kind === 'missileDrone');
        for (let i = 0; i < m.n; i++) {
          const d = racks[i % 2], s = d.side;
          d.kick = 1;
          S.seekers.push({ x: d.x + s * 0.4, y: d.y + 0.3, a: Math.PI / 2 - s * (0.5 + 0.35 * (i >> 1)), v: 12, dmg: m.dmg, low: p.low, t: 0, target: null });
        }
        sfx('missile');
      }
    } else { p.gun = Math.max(0, p.gun - dt); p.wing = Math.max(0, p.wing - dt); p.missile = Math.max(0, p.missile - dt); }
  }

  // ==== Enemies =============================================================
  function spawn(type, x, y, opts = {}) {
    const info = Z.ENEMIES[type];
    const e = {
      type, info, x, y, x0: x, vx: 0, vy: 0, yaw: Math.PI, roll: 0, t: 0, flash: 0, scale: 1,
      hp: R.health(info, S.level), r: info.r, seed: Math.random() * TAU, clock: {}, ...opts,
    };
    if (e.elite) e.hp *= Z.ELITE.health;
    e.maxHp = e.hp;
    if (info.ground) {
      const spot = opts.spot || S.terrain.site(x, opts.Y, standing(info));
      e.wx = spot.x;
      e.wy = spot.Y;
      e.z = info.sea ? S.terrain.SEA : S.terrain.floor(e.wx, e.wy) + 0.5;
      e.scale = 1.2;
      if (type === 'submarine') Object.assign(e, { sunk: 1, under: true, up: 0, wait: 0.3 });
      e.yaw = 0;
      place(e);
    }
    if (['dart', 'viper', 'wasp', 'mine', 'transport', 'raider'].includes(type) && opts.Y) {
      const way = S.terrain.airway(x, opts.Y, type === 'viper' ? opts.amp || 4 : 0);
      e.x = e.x0 = way.x;
      if (type === 'viper') e.amp = way.sway;
    }
    S.enemies.push(e);
    if (type === 'raider') Object.assign(e, { sunk: opts.fly ? 0 : 1, under: !opts.fly, hold: opts.hold ?? rand(4, 9.5) });
    if (down(e) && !info.boss && !S.hinted) { S.hinted = true; S.hooks.hint(); }
    if (counts(e)) S.spawned++;
    if (e.elite) {
      if (e.elite === 'escort') for (let i = 0; i < Z.ELITE.wasps; i++) spawn('wasp', x, y, { launched: true, around: e, slot: i / Z.ELITE.wasps * TAU });
      if (!S.run.met) { S.run.met = true; S.hooks.toast('Elite: twice the health, and it drops a power-up', 3500); }
    }
    return e;
  }

  // Ground targets sit below the flight plane; find where they appear on it.
  function place(e) {
    const k = CAM / (CAM - e.z);
    e.x = view.camX + (e.wx - view.camX) * k;
    e.y = view.camY + (e.wy - S.dist + e.z * Z.TILT - view.camY) * k;
  }

  const onScreen = e => e.y < view.top - 0.5 && e.y > -FH && Math.abs(e.x) < FW + 1.5;
  // Which kills go towards the tally. Fighters a boss launches are left out.
  const counts = e => !e.info.boss && !e.info.part && !e.launched && !['missile', 'mine', 'balloon'].includes(e.type);
  // Things on the ground, the water or low over the clouds can only be hit from low flight. Submerged ones can't be hit at all.
  const down = e => !!(e.info.ground || e.info.sea || e.info.low);
  const sameLevel = (e, low) => !e.under && (e.anyHeight || down(e) === !!low);
  const targetable = (e, low) => onScreen(e) && e.type !== 'missile' && !e.locked && sameLevel(e, low);

  // True once every `gap` seconds, first firing after `delay`.
  function every(e, key, gap, dt, delay = gap) {
    e.clock[key] = (e.clock[key] ?? delay) - dt;
    if (e.clock[key] > 0) return false;
    e.clock[key] += gap;
    return true;
  }

  // The same, for a volley. Elites that fire twice are true again a moment later.
  function volley(e, key, gap, dt, delay) {
    const again = e.again > 0 && (e.again -= dt) <= 0;
    if (!every(e, key, gap, dt, delay)) return again;
    if (e.elite === 'double') e.again = 0.4;
    return true;
  }

  const aim = e => Math.atan2(S.player.y - e.y, S.player.x - e.x);
  // Ground guns only fire at what is still ahead of them, by at least `margin`. Turn the part
  // named by `key` to follow you until then, and back to face down the screen once you are past.
  function follow(e, dt, margin, key = 'yaw2') {
    const ahead = e.y > S.player.y + margin, want = (ahead ? aim(e) : DOWN) - Math.PI / 2;
    const diff = Math.atan2(Math.sin(want - e[key]), Math.cos(want - e[key])), most = (ahead ? 9 : 3) * dt;
    e[key] = e[key] === undefined ? want : e[key] + clamp(diff, -most, most);
    return ahead;
  }
  function shoot(x, y, angle, speed, r = 0.36) {
    if (S.shots.length > 500 || S.phase === 'dead' || S.phase === 'won') return;
    const v = speed * (1 + 0.08 * S.fierce); // capped, so bullets can always be dodged
    S.shots.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, r, t: 0 });
  }
  function fan(x, y, angle, n, spread, speed) {
    for (let i = 0; i < n; i++) shoot(x, y, angle + (i - (n - 1) / 2) * spread, speed);
  }
  function burst(x, y, n, speed, offset = 0) {
    for (let i = 0; i < n; i++) shoot(x, y, offset + i / n * TAU, speed);
  }
  // A beam shows a harmless warning line first, then burns along it. With "rock", it stops
  // at the first block in the way.
  function beam(e, dx, dy, angle, { warn = 0.9, life = 0.8, width = 0.9, spin = 0, rock = false, heat = false } = {}) {
    S.beams.push({ e, dx, dy, angle, warn, life, width, spin, rock, heat, t: 0 });
    sfx('charge');
  }

  // Fly to a height, hold there swaying, then leave.
  function hover(e, dt, y, sway, stay) {
    if (e.t < stay) {
      e.y += (y - e.y) * Math.min(1, dt * 1.8);
      e.x = e.x0 + Math.sin(e.t * 0.8 + (e.x0 < 0 ? Math.PI : 0)) * sway * WIDE;
    } else {
      e.vy -= 9 * dt;
      e.y += e.vy * dt;
    }
  }

  // Tracked enemies go back and forth over ground they can drive on.
  function drive(e, dt) {
    e.dir = e.dir || (e.seed > Math.PI ? 1 : -1);
    const T = S.terrain, free = dir => T.drivable(e.wx, e.wy, e.wx + dir * 2) && T.exposed(e.wx + dir * 0.8, e.wy);
    if (free(e.dir)) e.wx += e.dir * 2 * dt; else if (every(e, 'turn', 0.6, dt, 0) && free(-e.dir)) e.dir = -e.dir;
    e.z = Math.max(T.floor(e.wx - 1, e.wy), T.floor(e.wx + 1, e.wy)) + 0.5; // ride up over ramps
    e.yaw = -e.dir * Math.PI / 2;
  }

  // Ships keep to open water, and take the longest clear run, up the screen if there is a choice.
  const COURSES = [[0, 1], [1, 0], [-1, 0], [0, -1]];
  function sail(e, dt, speed) {
    const T = S.terrain, free = ([a, b]) => T.sailable(e.wx + a * 2.4, e.wy + b * 2.4) && T.exposed(e.wx + a, e.wy + b), fits = c => free(c) && T.sailable(e.wx - c[0] * 2.4, e.wy - c[1] * 2.4); // room for the stern to swing
    const run = ([a, b]) => { let n = 1; while (n < 6 && T.sailable(e.wx + a * (2.4 + n * 2), e.wy + b * (2.4 + n * 2)) && T.exposed(e.wx + a * n * 2, e.wy + b * n * 2)) n++; return n; };
    const choose = ok => COURSES.filter(ok).map(c => [c, run(c)]).sort((a, b) => b[1] - a[1])[0]?.[0];
    e.course ??= choose(free) || COURSES[0];
    if (free(e.course)) { e.wx += e.course[0] * speed * dt; e.wy += e.course[1] * speed * dt; } else if (every(e, 'turn', 0.5, dt, 0)) e.course = choose(fits) || e.course;
    const diff = Math.atan2(e.course[1], e.course[0]) - Math.PI / 2 - e.yaw;
    e.yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 3);
    const ux = -Math.sin(e.yaw) * 1.3, uy = Math.cos(e.yaw) * 1.3;
    e.circles = [[ux, uy, e.r], [0, 0, e.r], [-ux, -uy, e.r]];
  }
  // Rise or sink. sunk is 0 at the surface and 1 out of reach.
  function trim(e, dt) {
    e.sunk = clamp(e.sunk + (e.up > 0 ? -dt : dt) * 2.4, 0, 1);
    e.under = e.sunk > 0.35;
  }
  function splash(x, y, size) {
    spark(x, y, 6 + size * 5, WHITE, 4 + size * 3, 0.25 + size * 0.1, 0.6);
    pulse(x, y, 1.5 + size * 1.6, WHITE, 0.5);
    sfx('splash');
  }

  // A row of balloons with a wire from each to the next.
  function string(x, y, n, span) {
    const half = span * (n - 1) / 2, cx = clamp(x, Math.min(0, half + 1.2 - FW), Math.max(0, FW - half - 1.2));
    let last = null;
    for (let i = 0; i < n; i++) {
      const e = spawn('balloon', cx - half + i * span, y);
      if (last) last.link = e;
      last = e;
    }
  }

  const BRAINS = {
    // Quick fighter: one aimed shot, then peels away.
    dart(e, dt) {
      e.vy = -11.5;
      if (e.turn && e.t > 1) e.vx += e.turn * 15 * dt;
      else if (e.amp) e.vx = Math.cos(e.t * 2.4) * e.amp * 2.4;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.yaw = Math.atan2(e.vy, e.vx) - Math.PI / 2;
      e.roll = clamp(e.vx * 0.07, -0.7, 0.7);
      if (every(e, 'gun', 1.5, dt, 0.75)) shoot(e.x, e.y, aim(e), 11);
    },
    // Snakes down the screen firing pairs straight ahead.
    viper(e, dt) {
      const w = 2.1;
      e.y -= 9 * dt;
      e.vx = Math.cos(e.t * w) * (e.amp || 4) * w;
      e.x = e.x0 + Math.sin(e.t * w) * (e.amp || 4);
      e.yaw = Math.atan2(-9, e.vx) - Math.PI / 2;
      e.roll = clamp(e.vx * 0.06, -0.7, 0.7);
      if (every(e, 'gun', 1.4, dt, 0.8)) { shoot(e.x - 0.5, e.y - 0.6, DOWN, 14); shoot(e.x + 0.5, e.y - 0.6, DOWN, 14); }
    },
    // Hangs for a moment, flashes, then rams.
    wasp(e, dt) {
      if (e.around) { // an elite's escort
        const a = e.slot + e.t * 1.5, far = 3.5 * Math.min(1, 0.4 + e.t);
        e.x = e.around.x + Math.cos(a) * far;
        e.y = e.around.y + Math.sin(a) * far;
        e.yaw = a;
        if (e.around.gone) e.gone = true; // it can only have flown off
        return;
      }
      if (e.t < 1.7) {
        e.y += (11 - e.y) * Math.min(1, dt * 3);
        e.yaw = aim(e) - Math.PI / 2;
        if (e.t > 1.1) e.flash = Math.sin(e.t * 45) > 0 ? 0.8 : 0;
      } else {
        if (!e.dive) { e.dive = true; const a = aim(e); e.vx = Math.cos(a) * 9; e.vy = Math.sin(a) * 9; e.flash = 0; }
        const boost = Math.min(3, 1 + (e.t - 1.7) * 4);
        e.x += e.vx * boost * dt;
        e.y += e.vy * boost * dt;
      }
    },
    // Gunship: spread fans.
    hornet(e, dt) {
      hover(e, dt, 10, 3.5, 11);
      if (e.t < 11 && volley(e, 'fan', 1.9, dt, 1.4)) fan(e.x, e.y - 1.3, aim(e), 5 + Math.floor(S.fierce), 0.2, 8.5);
    },
    // Lines up above you, warns, then fires a beam straight down.
    lancer(e, dt) {
      const busy = S.beams.some(b => b.e === e);
      if (e.t < 13) {
        e.y += (12.5 - e.y) * Math.min(1, dt * 1.8);
        if (!busy) e.x += clamp(S.player.x - e.x, -5 * dt, 5 * dt);
        if (every(e, 'beam', 3.2, dt, 1.6)) for (const x of e.elite === 'double' ? [-1.5, 1.5] : [0]) beam(e, x, -1.2, DOWN);
      } else if (!busy) { e.vy -= 9 * dt; e.y += e.vy * dt; }
    },
    // Missile carrier: seekers you can shoot down.
    hammer(e, dt) {
      hover(e, dt, 9, 4, 14);
      if (e.t < 14 && volley(e, 'missile', 2.8, dt, 1.4)) {
        for (const s of [-1, 1]) spawn('missile', e.x + s * 1.45, e.y - 1, { a: DOWN + s * 0.6 });
        sfx('missile');
      }
    },
    missile(e, dt) {
      const want = aim(e), diff = Math.atan2(Math.sin(want - e.a), Math.cos(want - e.a));
      if (e.t < 3) e.a += clamp(diff, -2.1 * dt, 2.1 * dt);
      const v = Math.min(12, 6 + e.t * 5);
      e.x += Math.cos(e.a) * v * dt;
      e.y += Math.sin(e.a) * v * dt;
      e.yaw = e.a - Math.PI / 2;
      if (every(e, 'smoke', 0.05, dt)) spark(e.x - Math.cos(e.a) * 0.6, e.y - Math.sin(e.a) * 0.6, 1, AMBER, 1, 0.22, 0.3);
      if (e.t > 5 || S.terrain.hit(e.x, e.y + S.dist)) { explode(e.x, e.y, 0.6); e.gone = true; }
    },
    // Slow spinner: spiral arms.
    pinwheel(e, dt) {
      e.y -= (e.y > 9 ? 5 : 1.6) * dt;
      e.x = e.x0 + Math.sin(e.t * 0.6) * 2;
      e.yaw += 2.4 * dt;
      if (onScreen(e) && e.y > -8 && every(e, 'spiral', 0.24, dt, 0.6)) {
        const arms = e.elite === 'double' ? 5 : 3; // twice as many would leave no way through
        for (let i = 0; i < arms; i++) shoot(e.x, e.y, e.yaw + i / arms * TAU, 6.5);
      }
    },
    // Supply plane: unarmed except for the mines it drops out of the back. It flies the same way
    // as you, only slower, so they fall clear of it. It stops before one could land on top of you.
    transport(e, dt) {
      e.y -= 3.4 * dt;
      e.x = e.x0 + Math.sin(e.t * 0.7) * 2.5;
      e.yaw = 0;
      e.roll = Math.cos(e.t * 0.7) * 0.15;
      if (e.y > 0 && every(e, 'mine', 1.7, dt, 1.8)) spawn('mine', e.x, e.y - 3.4);
    },
    // Comes up out of the clouds, holds ahead of you firing bursts, then drops back in.
    raider(e, dt) {
      const T = S.terrain, away = e.t > (e.launched ? 7 : 8.5);
      if (e.fly && away) { e.vy -= 20 * dt; e.y += e.vy * dt; return; } // no cloud to hide in
      if (!e.fly) e.sunk = clamp(e.sunk + (away ? dt : -dt) * 1.3, 0, 1);
      e.under = e.sunk > 0.4;
      if (away && e.sunk === 1) { e.gone = true; return; }
      let tx = e.x0 + Math.sin(e.t * 0.9 + e.seed) * 3.5;
      for (const ahead of [0, 4, 8, 12, 16]) { // steer round whatever sticks up through the clouds
        const Y = e.y + S.dist + ahead;
        if (T.hit(e.x, Y, 1.6) || T.hit(tx, Y, 1.6)) { tx = T.nearestRoute(e.x, Y); break; }
      }
      tx = clamp(tx, 1.5 - FW, FW - 1.5);
      e.vx += (clamp((tx - e.x) * 2.2, -13, 13) - e.vx) * Math.min(1, dt * 5);
      e.x += e.vx * dt;
      e.y += (e.hold - e.y) * Math.min(1, dt * 1.6);
      e.roll = clamp(e.vx * 0.07, -0.6, 0.6);
      if (e.under || away) return;
      if (every(e, 'burst', 2.3, dt, 0.9)) e.left = 3;
      if (e.left && every(e, 'gun', 0.15, dt, 0)) { e.left--; shoot(e.x, e.y - 1.2, aim(e), 10); }
    },
    balloon(e, dt) {
      e.y -= 5.2 * dt;
      e.x = e.x0 + Math.sin(e.t * 0.9) * 0.8;
      e.yaw = Math.PI + Math.sin(e.t * 1.3 + e.seed) * 0.2;
    },
    // Arms when you come close; shooting it is always safe.
    mine(e, dt) {
      e.y -= 4.5 * dt;
      e.yaw += dt;
      const near = Math.hypot(S.player.x - e.x, S.player.y - e.y) < 5;
      if (near && !e.fuse && onScreen(e)) e.fuse = 0.75;
      if (e.fuse) {
        e.fuse -= dt;
        e.flash = Math.sin(e.fuse * 50) > 0 ? 0.9 : 0;
        if (e.fuse <= 0) { burst(e.x, e.y, 10, 7.5, e.seed); explode(e.x, e.y, 1); e.gone = true; }
      }
    },
    // Aimed three-round bursts.
    turret(e, dt) {
      const a = aim(e);
      if (!follow(e, dt, -1) || !onScreen(e)) return;
      if (every(e, 'burst', 2.3, dt, 0.8)) e.left = 3;
      if (e.left && every(e, 'gun', 0.13, dt, 0)) { e.left--; shoot(e.x + Math.cos(a) * 1.4, e.y + Math.sin(a) * 1.4, a, 10); }
    },
    // Lobs a shell at a marked spot; it bursts into a ring.
    flak(e, dt) {
      if (!onScreen(e) || e.y < S.player.y - 2) return;
      if (every(e, 'shell', 2.6, dt, 0.7)) {
        const p = S.player;
        S.shells.push({ x0: e.x, y0: e.y, x: clamp(p.x + p.vx * 0.4, -FW, FW), y: clamp(p.y + p.vy * 0.4, -FH, FH), t: 0, life: 1.25 });
        sfx('missile');
      }
    },
    // Fires a salvo at the area around you. Each shell fills its marked circle.
    flakcannon(e, dt) {
      const a = aim(e);
      if (follow(e, dt, -1) && onScreen(e) && every(e, 'salvo', 4.2, dt, 0.8)) { salvo(e.x + Math.cos(a) * 1.8, e.y + Math.sin(a) * 1.8, 4); e.flash = 0.6; }
    },
    searchlight(e, dt) {
      const lamp = (e.lamps ||= [{ mx: 0, my: 0, r: 2.1, heat: 0, rest: 0 }])[0], t = e.t * 0.8 + e.seed;
      sweep(e, lamp, e.x + Math.sin(t) * 6, e.y - 6 + Math.cos(t * 1.3) * 3, dt, 1);
      e.yaw2 = Math.atan2(lamp.y - e.y, lamp.x - e.x) - Math.PI / 2;
    },
    // Rolls back and forth over open ground, firing single heavy shots.
    tank(e, dt) {
      drive(e, dt);
      const a = aim(e);
      if (follow(e, dt, 2) && onScreen(e) && every(e, 'gun', 3, dt, 1.2)) shoot(e.x + Math.cos(a) * 1.4, e.y + Math.sin(a) * 1.4, a, 8, 0.52);
    },
    // Stops, marks a line to where you are, then burns along it.
    lasertank(e, dt) {
      if (S.beams.some(b => b.e === e)) return;
      drive(e, dt);
      const a = aim(e);
      if (follow(e, dt, 3) && onScreen(e) && every(e, 'beam', 2.4, dt, 0.7)) beam(e, Math.cos(a) * 2, Math.sin(a) * 2, a, { warn: 1, life: 0.6, width: 0.8, rock: true });
    },
    // Missile launcher: swings round, then lets one seeker go.
    sam(e, dt) {
      if (follow(e, dt, 3, 'yaw') && onScreen(e) && every(e, 'missile', 3.8, dt, 1.1)) { spawn('missile', e.x, e.y, { a: aim(e) }); e.flash = 0.8; sfx('missile'); }
    },
    // Glides under water, comes up to fire a spread of missiles, then goes back down.
    submarine(e, dt) {
      sail(e, dt, e.under ? 4 : 2);
      trim(e, dt);
      if (e.up > 0) {
        e.up -= dt;
        if (!e.fired && e.up < 2.3) {
          e.fired = true;
          for (const s of [-1, 0, 1]) spawn('missile', e.x + s * 0.7, e.y, { a: aim(e) + s * 0.7 });
          e.flash = 0.8;
          sfx('missile');
        }
        if (e.up <= 0) { e.wait = 1.6; splash(e.x, e.y, 0.6); }
      } else if (onScreen(e) && e.y < 14 && e.y > S.player.y + 2 && (e.wait -= dt) <= 0) { e.up = 3; e.fired = false; splash(e.x, e.y, 1); }
    },
    // Supply ship: unarmed, and heading away from you.
    freighter(e, dt) { sail(e, dt, 2.6); },
    depot() {},
    relay() {},
    generator(e, dt) { e.yaw += dt; },

    // ---- Bosses
    anvil(e, dt) {
      if (!bossEntry(e, dt, 9.5)) return;
      const rage = e.hp < e.maxHp * 0.5;
      e.x = Math.sin(e.fight * 0.55) * 4 * WIDE;
      e.roll = Math.cos(e.fight * 0.55) * 0.12;
      const cycle = e.fight % 12;
      if (cycle < 5) {
        if (every(e, 'fan', rage ? 0.85 : 1.15, dt, 0.5)) fan(e.x, e.y - 3.5, aim(e), rage ? 7 : 5, 0.19, 9);
      } else if (cycle < 9) {
        if (every(e, 'pair', 0.28, dt, 0.3)) for (const s of [-1, 1]) shoot(e.x + s * 5.4, e.y - 1.5, DOWN + s * Math.sin(e.fight * 2.2) * 0.5, 10.5);
      } else if (every(e, 'missile', 1.4, dt, 0.2)) {
        for (const s of rage ? [-3, -1, 1, 3] : [-3, 3]) spawn('missile', e.x + s, e.y - 1, { a: DOWN + s * 0.2 });
        sfx('missile');
      }
      if (rage && every(e, 'ring', 3.4, dt, 1)) burst(e.x, e.y, 14, 6.5, e.fight);
    },
    // Armored core: untouchable until its four gun arms are gone.
    leviathan(e, dt) {
      if (!bossEntry(e, dt, 7.5)) return;
      const arms = S.enemies.filter(a => a.type === 'arm').length;
      e.locked = arms > 0;
      e.yaw += (arms ? 0.35 : 0.7) * dt;
      if (arms) {
        if (every(e, 'ring', 3, dt, 1.5)) burst(e.x, e.y, 12, 6, e.yaw);
        return;
      }
      if (!e.open) {
        e.open = true;
        e.clock = {};
        S.hooks.banner('Core exposed', 'Hit it now');
        explode(e.x, e.y, 3);
      }
      e.x = Math.sin(e.fight * 0.5) * 3 * WIDE;
      const cycle = e.t % 11;
      if (cycle < 5.5) {
        e.clock.beams = 0; // ready for the next half
        if (every(e, 'spiral', 0.17, dt, 0.4)) for (let i = 0; i < 3; i++) shoot(e.x, e.y, -e.yaw * 2.2 + i / 3 * TAU, 7.5);
      } else if (every(e, 'beams', 11, dt, 0)) {
        // Three sweeping beams with a gap to stay in.
        for (let i = 0; i < 3; i++) beam(e, 0, 0, DOWN + 0.6 + i / 3 * TAU, { warn: 1.3, life: 3, width: 1, spin: 0.42 });
      } else if (every(e, 'aimed', 1.1, dt, 1.4)) fan(e.x, e.y - 2, aim(e), 3, 0.24, 9);
      if (e.hp < e.maxHp * 0.4 && every(e, 'mine', 3.2, dt, 0.5)) spawn('mine', rand(-9, 9) * WIDE, e.y + 3);
    },
    forged(e, dt) { command(e, dt); },
    pod(e, dt) {
      if (e.on === null) return;
      e.on += dt;
      ATTACKS[e.kind](e, dt);
    },
    arm(e, dt) {
      const a = e.parent.yaw + e.slot / 4 * TAU;
      e.x = e.parent.x + Math.cos(a) * 5.6;
      e.y = e.parent.y + Math.sin(a) * 5.6;
      e.yaw = 0;
      if (!e.parent.fight) return;
      if (e.slot % 2) {
        if (every(e, 'gun', 1.7, dt, 0.6 + e.slot * 0.4)) fan(e.x, e.y, aim(e), 3, 0.12, 9.5);
      } else if (every(e, 'shell', 3.4, dt, 1 + e.slot * 0.6)) {
        S.shells.push({ x0: e.x, y0: e.y, x: S.player.x, y: S.player.y, t: 0, life: 1.25 });
      }
    },
    // A battleship, side-on. Each turret has an attack of its own. With all four
    // gone the hull breaks in two, and the submarine inside comes out.
    dreadnought(e, dt) {
      const p = S.player;
      if (!e.placed) Object.assign(e, { placed: true, y: view.top + 6, yaw: BROADSIDE, under: true, sunk: 0, stage: 0, up: 0, smoke: [] });
      if (!bossEntry(e, dt, 8.8)) return;
      if (!e.stage) {
        if (!e.told) { e.told = true; S.hooks.banner(p.low ? 'Knock out its turrets' : 'Fly low to hit it', p.low ? 'Four of them' : 'Knock out all four turrets'); }
        e.x = Math.sin(e.fight * 0.35) * (2.5 + 6 * (WIDE - 1));
        e.y = 8.8 + Math.sin(e.fight * 0.5) * 0.6;
        for (const [dx, dy] of e.smoke) if (Math.random() < dt * 14) spark(e.x + dx, e.y + dy, 1, Math.random() < 0.6 ? INK : FIRE, 3, 0.45, 0.8);
        if (turretsUp()) return;
        Object.assign(e, { stage: 1, wreck: { x: e.x, y: e.y, t: 0 }, sunk: 1, yaw: Math.PI, wait: 2, to: [e.x, 8], clock: {} });
        S.shots.length = S.shells.length = 0;
        for (const x of [-7, 0, 7]) explode(e.x + x, e.y, 3);
        S.shake = 1.2;
        S.hooks.banner('Hull breached', 'Something is coming out');
      }
      if ((e.wreck.t += dt) < 2 && Math.random() < dt * 9) explode(e.wreck.x + rand(-9, 9), e.wreck.y + rand(-3, 3), 1.5);
      trim(e, dt);
      if (e.up <= 0) { // under water, on the way to somewhere else
        const k = Math.min(1, dt * 3);
        e.x += (e.to[0] - e.x) * k;
        e.y += (e.to[1] - e.y) * k;
        if ((e.wait -= dt) > 0) return;
        e.up = 5.6;
        e.clock = {};
        splash(e.x, e.y, 3);
        S.shake = Math.max(S.shake, 0.6);
        burst(e.x, e.y, 14, 6.2, e.fight);
        return;
      }
      const rage = e.hp < e.maxHp * 0.5;
      e.up -= dt;
      e.x = clamp(e.x + Math.sin(e.fight * 0.9) * 1.6 * dt, 3.5 - FW, FW - 3.5);
      if (every(e, 'missile', 2.7, dt, 0.7)) { for (const s of [-1.5, -0.5, 0.5, 1.5]) spawn('missile', e.x + s, e.y + 2, { a: DOWN + s * 0.55 }); sfx('missile'); }
      if (every(e, 'fan', rage ? 1.4 : 1.8, dt, 1.4)) fan(e.x, e.y - 6, Math.atan2(p.y - e.y + 6, p.x - e.x), 5, 0.19, 9.2);
      if (rage && every(e, 'ring', 2.2, dt, 1)) burst(e.x, e.y, 14, 6.5, e.fight);
      if (rage && every(e, 'salvo', 9, dt, 0.3)) salvo(e.x, e.y, 3);
      if (e.up > 0) return;
      splash(e.x, e.y, 2.5);
      e.wait = 2;
      let x = e.x;
      for (let i = 0; i < 12 && Math.abs(x - e.x) < 6; i++) x = rand(3.5 - FW, FW - 3.5);
      e.to = [x, rand(4.5, 9)];
    },
    // The last turrets fire faster.
    gunmount(e, dt) {
      const [dx, dy] = MOUNTS[e.slot], b = e.parent;
      e.x = b.x + dx;
      e.y = b.y + dy;
      const a = aim(e), t = dt * (1 + 0.2 * (4 - turretsUp()));
      if (!S.beams.some(k => k.e === e)) e.yaw2 = a - Math.PI / 2;
      if (!b.fight) return;
      if (e.slot === 0 && every(e, 'fan', 2, t, 0.8)) fan(e.x + Math.cos(a) * 2, e.y + Math.sin(a) * 2, a, 5, 0.18, 9.2);
      if (e.slot === 1 && every(e, 'missile', 3.6, t, 2)) { for (const s of [-1, 1]) spawn('missile', e.x + s * 0.7, e.y, { a: a + s * 0.6 }); e.flash = 0.6; sfx('missile'); }
      if (e.slot === 2 && every(e, 'salvo', 4.6, t, 3)) { salvo(e.x + Math.cos(a) * 2, e.y + Math.sin(a) * 2, 3); e.flash = 0.6; }
      if (e.slot === 3 && every(e, 'beam', 4.2, t, 1.4)) beam(e, Math.cos(a) * 2.6, Math.sin(a) * 2.6, a, { warn: 1.1, life: 0.7, width: 1.1 });
    },
    // Three craft clamped together. They take turns, then split up and all fight at once.
    hydra(e, dt) {
      if (!bossEntry(e, dt, 9)) return;
      if (e.hp <= e.maxHp * e.info.splits) { split(e); return; }
      const strain = clamp(1 - (e.hp / e.maxHp - e.info.splits) / 0.2, 0, 1);
      if (Math.random() < dt * 22 * strain) spark(e.x + (Math.random() < 0.5 ? -2.1 : 2.1), e.y + rand(-0.6, 1), 1, FIRE, 6, 0.32, 0.4);
      if (!S.beams.some(b => b.e === e)) e.sway = (e.sway || 0) + dt;
      e.x = Math.sin((e.sway || 0) * 0.55) * 4 * WIDE;
      e.y = 9 + Math.sin(e.fight * 0.9) * 0.5;
      const turn = e.fight % 10.5;
      if (turn < 3.5) { if (every(e, 'fan', 0.95, dt, 0.4)) fan(e.x + 4.2, e.y - 2.4, Math.atan2(S.player.y - e.y, S.player.x - e.x - 4.2), 5, 0.2, 9); }
      else if (turn < 7) {
        if (every(e, 'missile', 1.7, dt, 0.2)) { for (const s of [-1, 1]) spawn('missile', e.x - 4.2 + s * 1.4, e.y - 1, { a: DOWN + s * 0.5 }); sfx('missile'); }
        if (every(e, 'ring', 1.7, dt, 0.9)) burst(e.x, e.y, 14, 6.5, e.fight);
      } else if (turn < 9 && every(e, 'beam', 1.95, dt, 0.1)) beam(e, 0, -4, Math.atan2(S.player.y - e.y + 4, S.player.x - e.x), { warn: 1, life: 0.8, width: 1.2 });
    },
    // The heads. Each one lost makes the others faster.
    hydraLaser(e, dt) {
      e.fight += dt;
      const haste = 1 + 0.3 * headsDown();
      if (!S.beams.some(b => b.e === e)) e.x += clamp(S.player.x - e.x, -6 * dt, 6 * dt);
      e.y += (12 - e.y) * Math.min(1, dt * 1.6);
      if (every(e, 'beam', 3, dt * haste, 1.4)) beam(e, 0, -3.4, DOWN, { warn: 0.9, life: 0.8, width: 1.2 });
      if (headsDown() > 1 && every(e, 'ring', 1.8, dt, 1)) burst(e.x, e.y, 14, 6.8, e.fight);
    },
    hydraMissile(e, dt) {
      patrol(e, dt, -1, 5.5);
      if (every(e, 'missile', 3.4, dt * (1 + 0.3 * headsDown()), 1.6)) { for (const s of [-1, 1]) spawn('missile', e.x + s * 1.4, e.y - 1, { a: DOWN + s * 0.6 }); sfx('missile'); }
      if (headsDown() > 1 && every(e, 'fan', 1.5, dt, 1)) fan(e.x, e.y - 2, aim(e), 5, 0.2, 9);
    },
    hydraFan(e, dt) {
      patrol(e, dt, 1, 8.5);
      if (every(e, 'fan', 1.8, dt * (1 + 0.3 * headsDown()), 1.2)) fan(e.x, e.y - 2.6, aim(e), 5, 0.18, 9.5);
      if (headsDown() > 1 && every(e, 'ring', 2, dt, 1)) burst(e.x, e.y, 14, 6.8, e.fight);
    },
    // Sends fighters out of its bays. From half health they come at both heights, with balloons.
    albatross(e, dt) {
      if (!bossEntry(e, dt, 10)) return;
      const p = S.player, stage = e.hp > e.maxHp * 0.5 ? 0 : 1, out = type => S.enemies.filter(o => o.launched && o.type === type && !o.gone).length;
      if (stage !== e.stage) {
        if (e.stage !== undefined) {
          S.shots.length = 0;
          explode(e.x, e.y, 3);
          S.shake = 1;
          S.hooks.banner('All wings launching', 'High and low');
        }
        e.stage = stage;
        e.clock = {};
        e.bay = 0;
      }
      e.x = Math.sin(e.fight * 0.42) * (2 + 8 * (WIDE - 1));
      e.y = 10 + Math.sin(e.fight * 0.8) * 0.5;
      e.roll = Math.cos(e.fight * 0.42) * 0.08;
      // The bays light up for a moment, then the fighters come out.
      if (every(e, 'launch', stage ? 4.6 : 4.2, dt, 1)) { e.bay = 0.7; sfx('charge'); }
      if (e.bay > 0 && (e.bay -= dt) <= 0) {
        e.wave = (e.wave || 0) + 1;
        const low = stage && e.wave % 2 && out('raider') < 2;
        for (const s of [-1, 1]) {
          const x = e.x + s * 3.7;
          if (low) spawn('raider', x, e.y, { launched: true, hold: 3 + s * 1.5 });
          else if (stage) { if (out('wasp') < 4) spawn('wasp', x, e.y - 1, { launched: true }); }
          else for (const k of [0, 1]) spawn('dart', x + s * k * 1.6, e.y - 1 + k * 1.6, { launched: true, turn: -s });
          pulse(x, e.y, 2.4, WHITE);
        }
        sfx('missile');
      }
      if (every(e, 'fan', stage ? 2 : 2.3, dt, 1.8)) fan(e.x, e.y - 3.6, Math.atan2(p.y - e.y + 3.6, p.x - e.x), 5, 0.19, 9.4);
      if (!stage) {
        if (e.fight % 8 > 4 && every(e, 'pair', 0.34, dt, 0.2)) for (const s of [-1, 1]) shoot(e.x + s * 8.4, e.y + 1.4, DOWN + s * Math.sin(e.fight * 2) * 0.45, 9.5);
        return;
      }
      if (every(e, 'ring', 2.6, dt, 1.2)) burst(e.x, e.y, 15, 6.6, e.fight);
      if (every(e, 'string', 8, dt, 3)) string(clamp(p.x, 6 - FW, FW - 6), view.top + 2, 3, 4.5);
    },
    // Searchlights call down flak. At half health it cuts the city's power and hunts you.
    blackout(e, dt) {
      if (!bossEntry(e, dt, 9)) return;
      const stage = e.hp > e.maxHp * 0.5 ? 0 : 1, p = S.player;
      if (stage !== e.stage) {
        if (e.stage !== undefined) {
          S.shots.length = S.shells.length = 0;
          explode(e.x, e.y, 3);
          S.shake = 1;
          S.hooks.banner('Power cut', 'Keep out of the light');
        }
        e.stage = stage;
        e.clock = {};
        e.lamps = stage ? [{ mx: 0, my: -1.6, x: e.x, y: e.y - 8, r: 2.7, heat: 0, rest: 0.8 }] : [-1, 1].map(s => ({ mx: s * 3.2, my: -4.3, r: 2.4, heat: 0, rest: 0.8 }));
      }
      e.x = Math.sin(e.fight * 0.45) * 3.5 * WIDE;
      e.y = 9 + Math.sin(e.fight * 0.8) * 0.4;
      e.roll = Math.cos(e.fight * 0.45) * 0.07;
      if (!stage) {
        e.lamps.forEach((lamp, i) => { const s = i ? 1 : -1; sweep(e, lamp, s * (2 + 8 * Math.sin(e.fight * 0.75)) * WIDE, -7 + Math.cos(e.fight * 0.95 + i * 2) * 5, dt, 4); });
        if (every(e, 'fan', 2.2, dt, 1)) fan(e.x, e.y - 2, aim(e), 5, 0.2, 9);
        if (e.fight % 7 > 3.5 && every(e, 'pair', 0.36, dt, 0.2)) for (const s of [-1, 1]) shoot(e.x + s * 6.2, e.y - 1, DOWN + s * Math.sin(e.fight * 2) * 0.45, 9.5);
        return;
      }
      const lamp = e.lamps[0], dx = p.x - lamp.x, dy = p.y - lamp.y, d = Math.hypot(dx, dy) || 1, go = Math.min(d, 6.5 * dt);
      sweep(e, lamp, lamp.x + dx / d * go, lamp.y + dy / d * go, dt, 4);
      if (every(e, 'salvo', 5, dt, 2.2)) salvo(e.x, e.y - 2, 3);
      if (every(e, 'ring', 2, dt, 0.9)) burst(e.x, e.y, 16, 6.8, e.fight);
      if (every(e, 'fan', 2.4, dt, 1.6)) for (const s of [-1, 1]) fan(e.x + s * 3.2, e.y - 4.6, Math.atan2(p.y - e.y + 4.6, p.x - e.x - s * 3.2), 3, 0.18, 10);
      if (every(e, 'missile', 5.5, dt, 3)) { for (const s of [-1, 1]) spawn('missile', e.x + s * 6.2, e.y - 1, { a: DOWN + s * 0.4 }); sfx('missile'); }
    },
    // A flying fortress. Gun deck, hangar and furnace surround the core, and it turns to
    // bring each one to the front. When all three are gone the command tower breaks free.
    citadel(e, dt) {
      const p = S.player;
      if (!e.placed) Object.assign(e, { placed: true, y: view.top + 17, stage: 0, lift: 0, turn: 0, doors: 0, shift: 0, left: [0, 1, 2], smoke: [], heat: [0, 0, 0], under: true, circles: [] });
      if (!bossEntry(e, dt, CITADEL.y)) return;
      if (e.stage < 3) {
        e.x = Math.sin(e.fight * 0.32) * (1.5 + 8 * (WIDE - 1));
        e.y = CITADEL.y + Math.sin(e.fight * 0.6) * 0.4;
      }
      e.circles = citadelCircles(e);
      for (const [dx, dy] of e.smoke) if (Math.random() < dt * 14) spark(e.x + dx, e.y + dy, 1, Math.random() < 0.6 ? INK : FIRE, 3, 0.45, 0.8);
      if (e.shift) { crumble(e, dt); return; }

      if (e.stage === 0) {
        if (!e.told) { e.told = true; S.hooks.banner(p.low ? 'Knock out its guns' : 'Fly low to hit its guns', 'All four turrets'); }
        if (!S.enemies.some(o => o.type === 'citadelGun' && !o.gone)) e.shift = 1e-6;
        return;
      }
      e.floor = e.maxHp * e.info.floors[e.stage];
      if (e.stage < 3 && e.hp <= e.floor) { e.shift = 1e-6; return; }
      const front = e.y - CITADEL.R - 2.4;

      if (e.stage === 1) { // the hangar can only be hurt while its doors are open
        const t = e.cycle = ((e.cycle || 0) + dt) % 8, before = t - dt, at = k => before < k && t >= k;
        if (at(1.4)) sfx('charge');
        e.doors = clamp(e.doors + (t > 2.2 && t < 7.2 ? dt : -dt) * 2.4, 0, 1);
        e.shut = e.doors < 0.4;
        const out = type => S.enemies.filter(o => o.launched && o.type === type && !o.gone).length;
        const launch = (type, x, opts) => { spawn(type, e.x + x, front + 1.6, { launched: true, ...opts }); pulse(e.x + x, front + 1.6, 2, WHITE); sfx('missile'); };
        if (at(2.9)) for (const s of [-1, 1]) if (out('raider') < 2) launch('raider', s * 2.4, { fly: true, x0: s * 5 * WIDE, hold: -1 + s * 1.5 });
        if (at(4.3)) for (const s of [-1, 1]) launch('dart', s * 2.6, { turn: -s });
        if (at(5.5)) for (const s of [-1, 1]) if (out('wasp') < 4) launch('wasp', s * 2.6);
        if (every(e, 'fan', 2.1, dt, 1)) { const s = e.side = -(e.side || 1); fan(e.x + s * 7, front, Math.atan2(p.y - front, p.x - e.x - s * 7), 5, 0.18, 9.2); }
        if (e.shut && every(e, 'ring', 1.9, dt, 0.8)) burst(e.x, front, 16, 6.6, e.fight);
        return;
      }
      if (e.stage === 2) { // the furnace
        // Two of the three vents glow, then burn straight down the screen.
        if (every(e, 'vents', 4.4, dt, 1.2)) {
          e.cold = [0, 1, 2].filter(i => i !== e.cold)[Math.random() < 0.5 ? 0 : 1];
          for (const i of [0, 1, 2]) if (i !== e.cold) { e.heat[i] = 2.7; beam(e, VENTS[i], -CITADEL.R - 1.4, DOWN, { warn: 1.3, life: 1.4, width: 3.4, heat: true }); }
        }
        e.heat = e.heat.map(h => Math.max(0, h - dt));
        // Walls of fire with one gap, in between.
        if (every(e, 'wall', 4.4, dt, 3.9)) {
          const gap = clamp(p.x + rand(-6, 6), 4 - FW, FW - 4);
          for (let x = -FW; x <= FW; x += 1.3) if (Math.abs(x - gap) > 2.8) shoot(x, front - 0.5, DOWN, 7);
        }
        if (every(e, 'fan', 2, dt, 1.6)) fan(e.x + VENTS[e.cold ?? 1], front, Math.atan2(p.y - front, p.x - e.x - VENTS[e.cold ?? 1]), 5, 0.2, 9.6);
        if (every(e, 'missile', 5.2, dt, 3)) { for (const s of [-1, 1]) spawn('missile', e.x + s * 7, front + 1, { a: DOWN + s * 0.4 }); sfx('missile'); }
        return;
      }
      // The command tower on its own: small, quick and angry.
      const rage = e.hp < e.maxHp * CITADEL.rage;
      const ease = Math.min(1, dt * 1.8), aiming = S.beams.some(b => b.e === e);
      e.yaw += (-Math.PI - e.yaw) * ease;
      if (!aiming) e.sway += dt * (rage ? 1.25 : 1);
      e.x += (Math.sin(e.sway * 0.85) * 6.5 * WIDE - e.x) * ease;
      e.y += (8.5 + Math.sin(e.sway * 1.7) * 2.2 - e.y) * ease;
      if (every(e, 'beam', rage ? 3.1 : 3.8, dt, 1.6)) for (const s of [-1, 1]) {
        const dx = s * 2.6, dy = -1.2;
        beam(e, dx, dy, Math.atan2(p.y - e.y - dy, p.x - e.x - dx) + (rage ? 0 : s * 0.05), { warn: 1.05, life: 0.7, width: 1.1 });
      }
      if (every(e, 'ring', rage ? 1.7 : 2.2, dt, 0.9)) burst(e.x, e.y, 16, 6.8, e.fight);
      if (every(e, 'fan', rage ? 1.7 : 2.2, dt, 1.3)) fan(e.x, e.y - 3, Math.atan2(p.y - e.y + 3, p.x - e.x), 5, 0.17, 10);
      if (every(e, 'launch', 7, dt, 4)) { for (const s of [-1, 1]) spawn('dart', e.x + s * 2.5, e.y - 1, { launched: true, turn: -s }); sfx('missile'); }
    },
    // The turrets on Citadel's gun deck. The last ones fire faster.
    citadelGun(e, dt) {
      const b = e.parent;
      e.x = b.x + GUN_X[e.slot];
      e.y = b.y - CITADEL.R + 0.2;
      const a = aim(e), t = dt * (1 + 0.2 * (4 - S.enemies.filter(o => o.type === 'citadelGun' && !o.gone).length));
      if (!S.beams.some(k => k.e === e)) e.yaw2 = a - Math.PI / 2;
      if (!b.fight) return;
      if (e.slot === 0 || e.slot === 3) { if (every(e, 'beam', 4.2, t, e.slot ? 3.4 : 1.3)) beam(e, Math.cos(a) * 2.6, Math.sin(a) * 2.6, a, { warn: 1.1, life: 0.7, width: 1.1 }); }
      if (e.slot === 1 && every(e, 'missile', 3.6, t, 2)) { for (const s of [-1, 1]) spawn('missile', e.x + s * 0.7, e.y, { a: a + s * 0.6 }); e.flash = 0.6; sfx('missile'); }
      if (e.slot === 2 && every(e, 'salvo', 4.4, t, 2.6)) { salvo(e.x + Math.cos(a) * 2, e.y + Math.sin(a) * 2, 3); e.flash = 0.6; }
      if (e.slot === 2 && every(e, 'fan', 2.4, t, 1)) fan(e.x + Math.cos(a) * 2, e.y + Math.sin(a) * 2, a, 5, 0.18, 9.2);
    },
  };

  // ---- Made-up bosses ------------------------------------------------------
  // Put together a boss from its plan. The pods go first in the list, so that shots
  // find them before the hull underneath.
  function assemble(plan) {
    const hull = Z.forge.HULLS[plan.hull], others = S.enemies;
    S.enemies = [];
    const boss = spawn('forged', 0, view.top + 10, {
      plan, hull, circles: hull.circles, hp: plan.hp, info: { ...Z.ENEMIES.forged, boss: plan.name },
      locked: true, open: false, smoke: [], turn: -1, wait: 1, lunge: null, big: null, goal: 0, spin: 0,
    });
    S.enemies = [];
    for (const p of plan.pods) spawn('pod', 0, 40, { ...p, home: p.at, parent: boss, locked: true, on: null, yaw: 0, yaw2: Math.PI });
    seat(boss);
    S.enemies.push(boss, ...others);
    return boss;
  }
  const podsOf = boss => S.enemies.filter(e => e.type === 'pod' && e.parent === boss && !e.gone);
  // Where a spot on the hull is once the hull has turned. Only the ring turns.
  const spun = ({ spin }, [x, y]) => spin ? [x * Math.cos(spin) - y * Math.sin(spin), x * Math.sin(spin) + y * Math.cos(spin)] : [x, y];
  // Keep the pods on their mounts, and those that turn pointing at you.
  function seat(boss) {
    for (const p of podsOf(boss)) {
      p.at = spun(boss, p.home);
      p.x = boss.x - p.at[0];
      p.y = boss.y - p.at[1];
      if (!Z.forge.PODS[p.kind].still && !S.beams.some(b => b.e === p)) p.yaw2 = aim(p) - Math.PI / 2;
    }
  }
  const glide = (e, x, y, dt, top) => {
    e.x += clamp((x - e.x) * Math.min(1, dt * 2.5), -top * dt, top * dt);
    e.y += clamp((y - e.y) * Math.min(1, dt * 2.5), -top * dt, top * dt);
  };
  const span = e => FW - e.hull.half + 0.5; // as far to the side as a hull can go
  function wheel(e, turn) {
    e.spin += turn;
    e.yaw = Math.PI + e.spin;
    e.circles = e.hull.circles.map(([x, y, r]) => [...spun(e, [x, y]), r]);
  }
  // How each hull gets about. `room` is how far it can go to either side.
  const LUNGE = { warn: 1, down: 0.4, back: 1.6, reach: 14 };
  const STEER = {
    // Slow passes from one side of the field to the other.
    patrol(e, dt) {
      const far = span(e);
      e.goal ||= S.player.x < e.x ? -far : far;
      if (Math.abs(e.x - e.goal) < 0.7) e.goal = -e.goal;
      glide(e, e.goal, e.hull.y + Math.sin(e.fight * 0.9) * 0.4, dt, 4.5);
    },
    // Quick, banking figures of eight.
    weave(e, dt, room) {
      glide(e, Math.sin(e.fight * 0.8) * room, e.hull.y - 0.6 + Math.sin(e.fight * 1.6) * 2, dt, 13);
      e.roll = Math.cos(e.fight * 0.8) * 0.08;
    },
    // Darts to one of three spots, stops, and darts on.
    dart(e, dt, room) {
      if (every(e, 'shift', 1.9, dt, 1)) e.goal = [-room, 0, room].filter(x => Math.abs(x - e.goal) > 0.1).sort((a, b) => Math.abs(a - S.player.x) - Math.abs(b - S.player.x))[0];
      glide(e, e.goal, e.hull.y, dt, 20);
    },
    // Turns like a wheel, bringing each pod round to the front.
    roll(e, dt, room) {
      glide(e, Math.sin(e.fight * 0.6) * room, e.hull.y + Math.cos(e.fight * 0.6) * 1.2, dt, 8);
      if (!S.beams.some(b => b.e.parent === e)) wheel(e, dt * 0.5);
    },
    // Follows you about, then marks a lane and charges down it.
    charge(e, dt, room) {
      if (e.lunge === null) {
        glide(e, clamp(S.player.x, -room, room), e.hull.y, dt, 6.5);
        if (every(e, 'lunge', e.open ? 5.5 : 7, dt, 4.5)) { e.lunge = 0; sfx('charge'); }
        return;
      }
      const t = (e.lunge += dt) - LUNGE.warn, k = t < LUNGE.down ? t / LUNGE.down : 1 - (t - LUNGE.down) / LUNGE.back;
      if (t < 0) return;
      e.y = e.hull.y - LUNGE.reach * k * k * (t < LUNGE.down ? 1 : 3 - 2 * k); // slams down, then eases back
      if (t >= LUNGE.down + LUNGE.back) e.lunge = null;
    },
  };
  // Pods fire in turns, a group at a time, so more of them means more variety and not
  // just more bullets. The core opens when half are gone, and fights on beside the rest.
  const TURN = 2.7;
  // The big attack of each hull, apart from the gunship's charge above. begin() marks it, then
  // run() gets the time since, and returns true when it is over. All other guns wait.
  // There must always be a way to dodge one from anywhere, at any width: the tests check that.
  const SIGNATURE = {
    // Carpet bombing: rows of blasts across the field, set off in order as it flies along. One gap.
    bomber: {
      warn: 1.2, fall: 0.45,
      begin(e) {
        const p = S.player, side = e.x < 0 ? -1 : 1, last = this.pass = 1.6 + (WIDE - 1) * 0.9; // starts from the side it is nearer to
        const gap = clamp(p.x + (Math.random() < 0.5 ? -1 : 1) * rand(4, 8), 5 - FW, FW - 5), mid = clamp(p.y, -10, 0), n = Math.ceil(FW / 2);
        e.from = side;
        for (let i = 0; i <= n; i++) {
          const x = -FW + i / n * FW * 2, along = side < 0 ? i / n : 1 - i / n;
          if (Math.abs(x - gap) < 4.4) continue;
          for (const y of [-4.4, 0, 4.4]) S.shells.push({ x0: side * span(e) * (1 - 2 * along), y0: e.hull.y - 2, x, y: mid + y, t: 0, life: this.warn + along * last + this.fall, fall: this.fall, blast: 2.6 });
        }
      },
      run(e, dt, t) {
        const k = clamp((t - this.warn) / this.pass, 0, 1);
        glide(e, e.from * span(e) * (1 - 2 * k), e.hull.y, dt, t < this.warn ? 16 : 40);
        return t > this.warn + this.pass + this.fall;
      },
    },
    // Swoop: down one side, across, and up the other. On a narrow field there is no room beside
    // it, so there it stays high enough to pass over you.
    wing: {
      warn: 1.2, dive: 2.1,
      begin(e) {
        const low = FW < 18 ? -1 : clamp(S.player.y, -9, -4);
        e.path = { side: e.x < 0 ? -1 : 1, far: span(e), top: e.hull.y, drop: e.hull.y - low };
      },
      run(e, dt, t) {
        const [x, y] = swoop(e.path, clamp((t - this.warn) / this.dive, 0, 1));
        if (t < this.warn) glide(e, x, y, dt, 18);
        else {
          e.x += (x - e.x) * Math.min(1, dt * 14);
          e.y += (y - e.y) * Math.min(1, dt * 14);
          e.roll = Math.cos((t - this.warn) / this.dive * Math.PI) * 0.1;
          if (e.y > 1 && every(e, 'shed', 0.24, dt, 0)) for (const s of [-1, 1]) shoot(e.x + s * 6, e.y - 1, DOWN, 8);
        }
        return t > this.warn + this.dive;
      },
    },
    // Pincer: a beam down from each body with a lane between them, then it slides to one side.
    twin: {
      warn: 1.1, burn: 2.6,
      begin(e) {
        e.to = e.x > 0 ? -span(e) : span(e);
        e.pace = clamp((e.to - e.x) / this.burn, -4.5, 4.5);
        for (const s of [-1, 1]) beam(e, s * 4, -5.4, DOWN, { warn: this.warn, life: this.burn, width: 1.3 });
      },
      run(e, dt, t) {
        if (t < this.warn) return false;
        e.x += e.pace * dt;
        if (every(e, 'lane', 0.75, dt, 0.4)) shoot(e.x, e.y - 2.5, clamp(aim(e), DOWN - 0.2, DOWN + 0.2), 9);
        e.goal = e.x;
        return t > this.warn + this.burn;
      },
    },
    // Pinwheel: spins up in the middle, then sends out a wall of bullets with two gaps in it,
    // which swing from side to side, opposite ways.
    ring: {
      warn: 1.3, burst: 3,
      begin(e) {
        const p = S.player, most = Math.min(0.5, Math.atan((FW - 4) / 20));
        e.gap = { at: clamp(Math.atan2(p.x, e.hull.y - p.y), -most, most), most, way: p.x < 0 ? 1 : -1 };
      },
      run(e, dt, t) {
        const g = e.gap;
        glide(e, 0, e.hull.y, dt, 14);
        wheel(e, dt * (0.5 + 4.5 * Math.min(1, t / this.warn)) * Math.min(1, (this.warn + this.burst + 0.4 - t) * 2 + 0.1));
        if (t < this.warn || t > this.warn + this.burst) return t > this.warn + this.burst + 0.4;
        g.at += g.way * 0.3 * dt;
        if (Math.abs(g.at) > g.most) { g.at = Math.sign(g.at) * g.most; g.way = -g.way; }
        if (every(e, 'wall', 0.27, dt, 0)) {
          g.odd = !g.odd;
          for (let a = -1.52 + (g.odd ? 0.08 : 0); a <= 1.52; a += 0.16) if (Math.abs(a - g.at) > 0.2 && Math.abs(a + g.at) > 0.2) shoot(e.x, e.y, DOWN + a, 8);
          sfx('shot');
        }
        return false;
      },
    },
  };
  // A point on the wing's way down and round, k from 0 to 1.
  const swoop = ({ side, far, top, drop }, k) => [side * far * Math.cos(k * Math.PI), top - drop * Math.sin(k * Math.PI)];
  function command(e, dt) {
    if (!bossEntry(e, dt, e.hull.y)) { seat(e); return; }
    const sign = SIGNATURE[e.plan.hull];
    if (e.big === null) {
      STEER[e.hull.move](e, dt, Math.max(1.5, Math.min(span(e), 5 * WIDE)));
      if (sign && every(e, 'big', e.open ? 3.8 : 5, dt, 4)) e.due = true;
      if (e.due && !S.beams.some(b => b.e.parent === e || b.e === e)) { e.due = false; e.big = 0; sign.begin(e); sfx('charge'); }
    } else if (sign.run(e, dt, e.big += dt)) { e.big = null; e.roll = 0; }
    seat(e);
    const pods = podsOf(e), groups = [...new Set(pods.map(p => p.group))];
    for (const p of pods) p.locked = false;
    for (const spot of e.smoke) if (Math.random() < dt * 12) spark(e.x - spun(e, spot)[0], e.y - spun(e, spot)[1], 1, Math.random() < 0.6 ? INK : FIRE, 3, 0.45, 0.8);
    e.locked = !e.open;
    if (!e.open && pods.length <= e.plan.opens) {
      e.open = true;
      e.locked = false;
      S.hooks.banner('Core exposed', 'Hit it now');
      explode(e.x - e.hull.core[0], e.y - e.hull.core[1], 3);
      e.clock.last = 1.5;
    }
    if (e.lunge !== null || e.big !== null) { for (const p of pods) { p.on = null; p.lit = 0; } e.wait = 0.4; return; } // all other guns wait
    if ((e.wait -= dt) <= 0) {
      e.wait = TURN;
      e.turn++;
      const n = groups.length, now = [groups[e.turn % n]];
      if (e.plan.pairUp && n > 2 && !e.open) now.push(groups[(e.turn + (n >> 1)) % n]);
      for (const p of pods) { p.on = now.includes(p.group) ? 0 : null; p.clock = {}; }
    }
    if (e.open) FINALE[e.plan.last](e, dt, e.x - e.hull.core[0], e.y - e.hull.core[1]);
  }
  // What a pod does on its turn. e.on is how long the turn has lasted.
  const ATTACKS = {
    fan(e, dt) { if (every(e, 'fan', 1.05, dt, 0.3)) fan(e.x, e.y - 0.8, aim(e), 5, 0.2, 8.8); },
    cannon(e, dt) { if (e.on % 0.9 < 0.42 && every(e, 'gun', 0.13, dt, 0.05)) shoot(e.x, e.y - 0.8, aim(e), 10.5); },
    rack(e, dt) {
      if (!every(e, 'missile', 1.6, dt, 0.35)) return;
      spawn('missile', e.x, e.y - 0.6, { a: aim(e) + (e.at[0] ? Math.sign(e.at[0]) * -0.5 : 0) });
      e.flash = 0.6;
      sfx('missile');
    },
    mortar(e, dt) { if (every(e, 'salvo', 9, dt, 0.4)) { salvo(e.x, e.y, e.home[0] ? 2 : 3); e.flash = 0.6; } },
    bay(e, dt) {
      if (e.on < 0.8) { e.lit = e.on / 0.8; return; }
      e.lit = 0;
      if (!every(e, 'launch', 9, dt, 0) || S.enemies.filter(o => o.launched && !o.gone).length > 5) return;
      const wasp = e.parent.turn % 2 === 0;
      spawn(wasp ? 'wasp' : 'dart', e.x, e.y - 0.5, { launched: true, turn: wasp ? 0 : Math.sign(e.at[0]) });
      if (!wasp) spawn('dart', e.x, e.y + 1.4, { launched: true, turn: Math.sign(e.at[0]) });
      pulse(e.x, e.y, 2, WHITE);
      sfx('missile');
    },
    // A beam that starts to one side of you and sweeps across.
    lance(e, dt) {
      if (!every(e, 'beam', 9, dt, 0.1)) return;
      const s = Math.random() < 0.5 ? -1 : 1, a = aim(e) - s * 0.42;
      e.yaw2 = a - Math.PI / 2;
      beam(e, Math.cos(a) * 1.6, Math.sin(a) * 1.6, a, { warn: 1.1, life: 1.1, width: 1, spin: s * 0.55 });
    },
  };
  // What the core does once it is open.
  const FINALE = {
    spiral(e, dt, x, y) {
      if (!every(e, 'last', 0.16, dt)) return;
      e.twist = (e.twist || 0) + 0.31;
      for (const s of [0, Math.PI]) shoot(x, y, e.twist + s, 6.6);
    },
    rings(e, dt, x, y) { if (every(e, 'last', 1.6, dt)) { e.twist = (e.twist || 0) + Math.PI / 14; burst(x, y, 14, 6.4, e.twist); } },
    cross(e, dt, x, y) {
      if (every(e, 'last', 0.3, dt)) for (const s of [-1, 1]) shoot(x + s * 1.2, y, DOWN + s * (0.15 + 0.55 * Math.abs(Math.sin(e.fight * 1.3))), 9);
      if (every(e, 'aimed', 1.9, dt, 2)) fan(x, y, Math.atan2(S.player.y - y, S.player.x - x), 3, 0.16, 9);
    },
    star(e, dt, x, y) {
      if (!every(e, 'last', 3.2, dt)) return;
      const a = Math.atan2(S.player.y - y, S.player.x - x);
      for (const off of [-0.55, 0, 0.55]) beam(e, x - e.x, y - e.y, a + off, { warn: 1.1, life: 0.6, width: 0.9 });
    },
  };

  // Flak shells: the first is aimed where you are heading, the rest around it.
  function salvo(x0, y0, n) {
    const p = S.player, turn = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = turn + i / Math.max(1, n - 1) * TAU, far = i ? rand(4.2, 6) : 0;
      S.shells.push({ x0, y0, x: clamp(p.x + p.vx * 0.35 + Math.cos(a) * far, -FW, FW), y: clamp(p.y + p.vy * 0.35 + Math.sin(a) * far, -FH, FH), t: 0, life: 1.35 + i * 0.18, blast: 2.5 });
    }
    sfx('missile');
  }
  // Move a searchlight's pool of light. Staying in it for half a second calls down flak.
  function sweep(e, lamp, x, y, dt, shells) {
    const p = S.player;
    lamp.x = x;
    lamp.y = y;
    lamp.rest = Math.max(0, lamp.rest - dt);
    lamp.on = !e.info.ground || onScreen(e);
    const caught = lamp.on && !lamp.rest && S.phase !== 'dead' && Math.hypot(p.x - x, p.y - y) < lamp.r;
    lamp.heat = clamp(lamp.heat + (caught ? dt * 2 : -dt), 0, 1);
    if (lamp.heat < 1) return;
    lamp.heat = 0;
    lamp.rest = 2.6;
    salvo(e.x + lamp.mx, e.y + lamp.my, shells);
  }

  // Dreadnought points to the right. Its turrets, from stern to bow, are far enough apart
  // that the big laser can only reach one at a time.
  const BROADSIDE = -Math.PI / 2, MOUNTS = [[-8.3, 0], [-2.75, 0], [2.75, 0], [8.3, 0]], GUNS = ['barrels', 'samRack', 'flakBarrels', 'emitter'];
  const turretsUp = () => S.enemies.filter(e => e.type === 'gunmount' && !e.gone).length;
  // Where Hydra's pieces sit while they are joined, as [model, x, y].
  const HYDRA = [['hydraClamp', -2.1, 0.3], ['hydraClamp', 2.1, 0.3], ['hydraMissile', -4.2, 0.4], ['hydraFan', 4.2, 0.4], ['hydraLaser', 0, -0.8]];
  const headsDown = () => 3 - S.enemies.filter(e => e.info.head && !e.gone).length;
  // Wide sweeps: side is which way it goes first.
  function patrol(e, dt, side, y) {
    e.fight += dt;
    const tx = side * Math.cos(e.fight * 0.6) * 7.5 * WIDE, k = Math.min(1, dt * 1.6), vx = (tx - e.x) * k / dt;
    e.x += vx * dt;
    e.y += (y + Math.sin(e.fight * 1.1) * 1.2 - e.y) * k;
    e.roll = clamp(vx * 0.04, -0.4, 0.4);
  }
  function split(e) {
    e.gone = true;
    S.shots.length = 0;
    S.beams = S.beams.filter(b => b.e !== e);
    earn(e.info.value);
    for (const [mesh, dx, dy] of HYDRA) {
      const x = e.x + dx, y = e.y + dy;
      if (Z.ENEMIES[mesh]) { spawn(mesh, x, y, { fight: 0, hp: e.maxHp * e.info.splits / 3 }); continue; }
      const side = Math.sign(dx);
      S.debris.push({ mesh, x, y, z: 0, vx: side * 1.5, vy: 1, vz: 0, yaw: e.yaw, roll: 0, pitch: 0, side, t: 0 });
      explode(x, y, 2);
    }
    S.shake = 1;
    S.hooks.banner('Hydra has split', 'Destroy all three');
  }
  // The models that make up an enemy, and where each one is.
  function bodies(e) {
    if (e.type === 'hydra') return HYDRA.map(([mesh, dx, dy]) => ({ mesh, x: e.x + dx, y: e.y + dy, z: 0 }));
    if (e.type === 'citadel') return e.stage === 3 ? [{ mesh: 'citTower', x: e.x, y: e.y, z: 0 }] : []; // drawCitadel does the rest
    if (e.type === 'forged') {
      const [cx, cy] = e.hull.core;
      return [{ mesh: 'forged', x: e.x, y: e.y, z: 0 }, { mesh: e.open ? 'coreOpen' : 'coreShut', x: e.x - cx, y: e.y - cy, z: 1.1 }];
    }
    if (e.type === 'pod') return [{ mesh: 'podBase', x: e.x, y: e.y, z: 0.9, yaw: 0 }, { mesh: Z.forge.PODS[e.kind].top, x: e.x, y: e.y, z: 0.95, yaw: e.yaw2 }];
    return [{ mesh: e.type, x: e.x, y: e.y, z: 0 }];
  }

  // ---- Citadel. y: where its middle holds. R: how far out the sections sit. low: how far
  // down it starts, before it lifts off. rage: health at which the tower speeds up.
  const CITADEL = { y: 13.8, R: 7.5, low: -5.5, rage: 0.19 }, GUN_X = [-8.4, -2.8, 2.8, 8.4], VENTS = [-5.2, 0, 5.2];
  const SECTIONS = ['citGuns', 'citHangar', 'citFurnace'], BREAK = 1.5, TURNED = 3.6;
  // Everything it is made of right now, and where. Sections come as two halves.
  function sectionAt(e, i) {
    const a = DOWN + (i - e.turn) * TAU / 3;
    return { a, yaw: a - Math.PI / 2, x: e.x + Math.cos(a) * CITADEL.R, y: e.y + Math.sin(a) * CITADEL.R };
  }
  function citadelParts(e) {
    if (e.stage === 3) return [];
    const out = [{ mesh: 'citHull', x: e.x, y: e.y, yaw: Math.PI - e.turn * TAU / 3 }];
    for (const i of e.left || []) { const { x, y, yaw } = sectionAt(e, i); for (const half of ['L', 'R']) out.push({ mesh: SECTIONS[i] + half, x, y, yaw }); }
    return out;
  }
  function citadelCircles(e) {
    if (e.stage === 3) return [[0, 1.6, 1.7], [0, -0.8, 1.9], [-2.7, -0.2, 1.3], [2.7, -0.2, 1.3]];
    const out = [[0, 0, 5.6]];
    for (const i of e.left) {
      const { a } = sectionAt(e, i);
      for (const k of [-6, -3, 0, 3, 6]) out.push([-Math.cos(a) * CITADEL.R + Math.sin(a) * k, -Math.sin(a) * CITADEL.R - Math.cos(a) * k, 2.1]);
    }
    return out;
  }
  function wreckage(mesh, x, y, yaw, side, push = 3) {
    S.debris.push({ mesh, x, y, z: 0, vx: side * push, vy: 1.5, vz: 0, yaw, roll: 0, pitch: 0, side, t: 0 });
  }
  // Between phases: the finished section burns, tears off in two halves, and the fortress
  // turns the next one to the front. After the last, the whole hull drops from the tower.
  function crumble(e, dt) {
    const was = e.shift, now = e.shift += dt, at = t => was < t && now >= t, i = e.stage, last = i === 2;
    const front = e.y - CITADEL.R;
    if (was < 1e-4) {
      S.shots.length = S.shells.length = 0;
      S.beams = S.beams.filter(b => b.e !== e);
      e.shut = false;
      e.locked = true;
      e.anyHeight = false;
      e.heat = [0, 0, 0];
      S.shake = 1;
      S.hooks.banner(['Gun deck destroyed', 'Hangar destroyed', 'Citadel is breaking up'][i], ['Citadel is lifting off', 'The furnace is coming round', 'Its command tower is loose'][i]);
    }
    if (now < BREAK) {
      if (Math.random() < dt * 9) explode(e.x + rand(-9, 9), front + rand(-2.5, 2.5), rand(1, 2));
      if (i === 0) { // up to your height
        const k = Math.min(1, now / (BREAK - 0.1));
        e.lift = k * k * (3 - 2 * k);
        e.under = e.lift < 0.95;
      }
    }
    if (at(BREAK)) {
      const { x, y, yaw } = sectionAt(e, i);
      for (const [half, s] of [['L', 1], ['R', -1]]) { wreckage(SECTIONS[i] + half, x, y, yaw, s); explode(x + s * 5, y, 3); }
      e.left = e.left.filter(k => k !== i);
      e.smoke = [];
      e.lift = 1;
      e.under = false;
      S.shake = 1.2;
      if (i === 0) drop(S.up('laser') ? 'twinlaser' : 'superbomb', x, y - 1);
      drop('repair', x + (i ? 0 : 5), y - 1);
    }
    if (last) {
      if (Math.random() < dt * 8) explode(e.x + rand(-5, 5), e.y + rand(-5, 3), rand(1, 2.4));
      if (at(BREAK + 1.1)) {
        for (const [half, s] of [['L', -1], ['R', 1]]) wreckage('citHull' + half, e.x, e.y, Math.PI - e.turn * TAU / 3, s, 4);
        explode(e.x, e.y, 4);
        S.shake = 1.2;
        e.stage = 3;
        e.yaw = Math.PI - e.turn * TAU / 3; // it swings round to face you
        e.sway = Math.asin(clamp(e.x / (6.5 * WIDE), -1, 1)) / 0.85;
      } else if (now < BREAK + 1.1) return;
    } else {
      const k = clamp((now - BREAK - 0.2) / (TURNED - BREAK - 0.2), 0, 1);
      e.turn = i + k * k * (3 - 2 * k);
      if (now < TURNED) return;
      e.stage = i + 1;
      S.hooks.banner(['Hit it when the doors open', 'Stay clear of the vents'][i], ['Its fighters come high and low', 'You can hit the furnace from either height'][i]);
    }
    e.shift = 0;
    e.locked = false;
    e.anyHeight = e.stage === 2;
    e.shut = e.stage === 1;
    e.cycle = 0;
    e.clock = {};
    e.circles = citadelCircles(e);
  }

  // Broken pieces tumble down to the ground and are left behind.
  const seen = d => { const k = CAM / (CAM - d.z); return [view.camX + (d.x - view.camX) * k, view.camY + (d.y - view.camY) * k]; };
  function updateDebris(dt) {
    for (const d of S.debris) {
      d.t += dt;
      d.vz -= 4.5 * dt;
      d.vy += (-S.level.scroll - d.vy) * Math.min(1, dt * 0.9);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.yaw += d.side * 1.1 * dt;
      d.roll += d.side * 0.6 * dt;
      d.pitch += 0.3 * dt;
      const [x, y] = seen(d);
      if (Math.random() < dt * 28) spark(x + rand(-1, 1), y + rand(-1, 1), 1, Math.random() < 0.5 ? INK : FIRE, 2, 0.5, 0.7);
      if (d.z < S.terrain.GROUND + 0.8) { d.gone = true; explode(x, y, 2); }
    }
  }

  // Bosses glide in untouchable, then the fight clock starts.
  function bossEntry(e, dt, y) {
    if (!e.fight) {
      e.y += (y - e.y) * Math.min(1, dt * 1.3);
      e.locked = true;
      if (Math.abs(e.y - y) > 0.4) return false;
      e.locked = false;
      e.fight = 0;
    }
    e.fight += dt;
    return true;
  }

  function damage(e, amount, fromBomb) {
    if (e.gone || e.under || (S.phase === 'dead' && e.info.boss)) return; // no posthumous wins
    if (e.locked || (e.shut && !fromBomb)) { if (!fromBomb) sfx('ping'); return; } // bombs blast through shut doors
    e.hp -= amount * R.might(S.up);
    if (e.info.splits) e.hp = Math.max(e.hp, e.maxHp * e.info.splits); // it always splits first
    if (e.floor) e.hp = Math.max(e.hp, e.floor); // one section at a time
    e.flash = Math.max(e.flash, e.info.boss ? 0.3 : 0.6);
    if (e.hp <= 0) kill(e);
  }

  // Burning rounds leave a fire, which does its damage over the next couple of seconds.
  function burnOn(e, dt) {
    if (!(e.fire > 0) || e.locked || e.shut || e.under) return;
    const bit = e.fire * R.FADE * dt, flash = e.flash;
    e.fire = e.fire > 0.05 ? e.fire - bit : 0;
    if (Math.random() < dt * 16) spark(e.x + rand(-0.6, 0.6) * e.r, e.y + rand(-0.6, 0.6) * e.r, 1, Math.random() < 0.6 ? FIRE : GOLD, 3, 0.4, 0.45);
    damage(e, bit);
    e.flash = flash; // or it would stay white
  }
  // A live shield shocks whatever touches it.
  function shock(e, dt) {
    const p = S.player, { every, cost, reach } = Z.SHOCK;
    e.zap = Math.max(0, (e.zap || 0) - dt);
    if (e.zap || e.locked || e.shut || p.shield <= 0 || S.phase === 'won' || !touches(e, p.x, p.y, reach)) return;
    e.zap = every;
    p.shield = Math.max(0, p.shield - cost);
    p.shieldDelay = Math.max(p.shieldDelay, 1);
    S.bolts.push({ from: p, to: e, size: 1, t: 0, life: 0.16, seed: rand(0, 99) });
    spark(e.x, e.y, 4, CYAN, 8, 0.25, 0.3);
    sfx('zap');
    damage(e, R.shock(S.up, e.info, S.level));
  }
  // Chain lightning goes on from whatever a drone hit to the nearest enemy, and on again from there.
  function chainOn(b, struck) {
    const hit = [struck], { reach, share } = Z.CHAIN;
    for (let from = struck, n = b.chain; n > 0 && S.phase !== 'won'; n--) {
      const far = e => Math.hypot(e.x - from.x, e.y - from.y);
      const next = S.enemies.filter(e => !e.gone && !hit.includes(e) && targetable(e, b.low) && !e.shut && reaches(e, from.x, from.y, reach)).sort((a, b) => far(a) - far(b))[0];
      if (!next) return;
      hit.push(next);
      S.bolts.push({ from, to: next, size: 0.6, t: 0, life: 0.12, seed: rand(0, 99) });
      if (S.time > (S.crackle || 0)) { S.crackle = S.time + 0.2; sfx('zap'); } // drones fire too fast to hear each one
      damage(next, b.dmg * share);
      from = next;
    }
  }
  // Explosive warheads hurt everything around whatever they hit.
  function burstOn(m, struck) {
    const { r, share } = Z.BLAST[S.up('blast')];
    pulse(m.x, m.y, r, AMBER, 0.3);
    spark(m.x, m.y, 8, FIRE, 12, 0.4, 0.35);
    for (const e of [...S.enemies]) if (e !== struck && !e.gone && !e.locked && !e.shut && sameLevel(e, m.low) && reaches(e, m.x, m.y, r)) damage(e, m.dmg * share);
  }

  function kill(e) {
    e.gone = true;
    const { info } = e;
    if (info.head && headsDown() < 3) { // the others fight on
      S.beams = S.beams.filter(b => b.e !== e);
      earn(info.value);
      score(info.value);
      explode(e.x, e.y, 3);
      S.shake = 1;
      S.hooks.banner(headsDown() === 1 ? 'Two heads left' : 'One head left', '');
      return;
    }
    if (info.boss) {
      S.phase = 'won';
      S.phaseTime = 0;
      earn(info.value);
      score(info.value);
      if (S.run) S.run.bosses++;
      S.shots.length = S.beams.length = S.shells.length = 0;
      S.shake = 1.2;
      for (const other of S.enemies) if (!other.gone) { other.gone = true; explode(other.x, other.y, 1); }
      S.wreck = { x: e.x, y: e.y, t: 0 };
      if (e.type === 'forged') wreckage('forged', e.x, e.y, e.yaw, Math.random() < 0.5 ? -1 : 1, 1.5);
      S.player.vy = 0;
      Z.sound.music();
      sfx('win');
      return;
    }
    S.beams = S.beams.filter(b => b.e !== e);
    const worth = e.launched ? 10 : info.value, salvage = e.launched ? 0 : info.salvage || 0; // a boss is not a bank
    earn(worth + salvage);
    score(worth);
    if (salvage) { S.sums.push({ x: e.x, y: e.y, n: Math.round(R.pay(S.up, worth + salvage)), t: 0, life: 1.3 }); sfx('credit'); }
    if (counts(e)) {
      S.killed++;
      if (S.run) S.run.kills++;
      if (S.phase !== 'dead') S.player.armor = Math.min(S.player.maxArmor, S.player.armor + 0.5 * S.up('repair'));
    }
    if (e.type === S.level.target?.kind && !e.launched) {
      S.targets++;
      if (S.targets === S.level.target.need) S.hooks.banner('Objective complete', S.level.target.label);
    }
    if (e.type === 'citadelGun') { e.parent.smoke.push([GUN_X[e.slot], -CITADEL.R]); S.shake = Math.max(S.shake, 0.8); }
    if (e.type === 'pod') { e.parent.smoke.push(e.home); S.shake = Math.max(S.shake, 0.7); }
    if (e.type === 'gunmount') { e.parent.smoke.push(MOUNTS[e.slot]); S.shake = Math.max(S.shake, 0.8); }
    explode(e.x, e.y, clamp(info.r * 1.1, 0.7, 3));
    if (e.elite) drop(choosePower(), e.x, e.y);
    if (e.elite === 'last') { S.shells.push({ x0: e.x, y0: e.y, x: e.x, y: e.y, t: 0, life: Z.ELITE.fuse, ring: Z.ELITE.ring }); sfx('charge'); }
    if (e.gift) drop(e.gift, e.x, e.y);
    else {
      S.luck += R.luck(S.up, info.drop);
      if (S.luck >= 1 && info.drop) { S.luck -= 1; drop(choosePower(), e.x, e.y); }
    }
  }

  // ==== Amounts =============================================================
  // Numbers drawn on the field: strokes on a grid 2 wide and 4 high, y up.
  const FIGURES = {
    Z: [[0, 4, 2.2, 4], [2.2, 4, 0, 0], [0, 0, 2.2, 0], [-0.4, 2, 2.6, 2]], // credits: a Z with a bar, as in js/ui.js
    0: [[0, 0, 2, 0], [2, 0, 2, 4], [2, 4, 0, 4], [0, 4, 0, 0]], 1: [[1, 0, 1, 4], [1, 4, 0.3, 3.3]],
    2: [[0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0, 2, 0, 0], [0, 0, 2, 0]], 3: [[0, 4, 2, 4], [2, 4, 2, 0], [2, 0, 0, 0], [0.4, 2, 2, 2]],
    4: [[0, 4, 0, 1.6], [0, 1.6, 2, 1.6], [2, 4, 2, 0]], 5: [[2, 4, 0, 4], [0, 4, 0, 2], [0, 2, 2, 2], [2, 2, 2, 0], [2, 0, 0, 0]],
    6: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0], [2, 0, 2, 2], [2, 2, 0, 2]], 7: [[0, 4, 2, 4], [2, 4, 0.7, 0]],
    8: [[0, 0, 2, 0], [2, 0, 2, 4], [2, 4, 0, 4], [0, 4, 0, 0], [0, 2, 2, 2]], 9: [[2, 2, 0, 2], [0, 2, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [2, 0, 0, 0]],
  };
  function sum(n, x, y, alpha) {
    const text = `Z${n}`, size = 0.27, step = 3.1 * size, gap = 0.8 * size, wide = (text.length - 1) * step + 2 * size + gap, left = clamp(x - wide / 2, -FW + 0.6, FW - 0.6 - wide);
    for (const [w, c] of [[0.44, INK], [0.17, null]]) [...text].forEach((f, i) => {
      for (const [x0, y0, x1, y1] of FIGURES[f]) bar(NORMAL, left + i * step + (i && gap) + (x0 + x1) / 2 * size, y + (y0 + y1) / 2 * size, Math.hypot(x1 - x0, y1 - y0) * size + w, w, Math.atan2(y1 - y0, x1 - x0), c || (i ? WHITE : GOLD), alpha);
    });
  }

  // ==== Pickups =============================================================
  function choosePower() {
    const odds = R.odds(S.player, bombRoom());
    let roll = Math.random() * Object.values(odds).reduce((a, b) => a + b);
    for (const k in odds) if ((roll -= odds[k]) < 0) return k;
    return 'shield';
  }
  const drop = (kind, x, y) => S.pickups.push({ kind, x: clamp(x, -FW + 1.5, FW - 1.5), y, vx: rand(-2, 2), vy: rand(1, 4), t: 0 });

  const PICKUPS = {
    power: { name: p => p.power < R.FULL_BOOST || S.run ? 'Cannon boosted' : 'Cannon already at full boost, +200 credits', act: p => { if (p.power < R.FULL_BOOST || S.run) p.power++; else earn(200); } },
    repair: { name: 'Armor repaired', act: p => { p.armor = Math.min(p.maxArmor, p.armor + 35); } },
    shield: { name: 'Shield full, +30 for 6 seconds', act: p => { p.shield = p.maxShield + 30; p.shieldDelay = 6; } },
    bomb: { name: p => p.bombs < bombRoom() ? 'Bomb loaded' : 'No room for more bombs', act: () => addBombs(1) },
    // Citadel's prize, for the rest of the flight. Which one depends on the fork in the offense tree.
    twinlaser: { name: 'Twin laser: two beams at once', act: p => { p.twin = true; p.laser = 0; } },
    superbomb: { name: 'Super bombs: more damage, clears all bullets for 2 seconds', act: p => { p.superBomb = true; addBombs(1); } },
    drones: { name: 'Extra gun drones, 25 seconds', act: p => { if (!p.drones) p.wingmen.push(...ESCORTS.map(newDrone)); p.drones = 25; } },
  };

  function updatePickups(dt) {
    const p = S.player, reach = R.magnet(S.up, WIDE);
    for (const k of S.pickups) {
      k.t += dt;
      const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy) || 1;
      if (S.phase === 'won' || (d < reach && S.phase !== 'dead')) {
        const pull = Math.min(26, 8 + k.t * 8);
        k.vx = dx / d * pull;
        k.vy = dy / d * pull;
      } else {
        k.vx *= 1 - Math.min(1, dt * 1.5);
        k.vy += (-4.2 - k.vy) * Math.min(1, dt * 2);
      }
      k.x = clamp(k.x + k.vx * dt, -FW + 0.8, FW - 0.8);
      k.y += k.vy * dt;
      if (d < 1.7 && S.phase !== 'dead') {
        k.gone = true;
        const { name, act } = PICKUPS[k.kind], text = typeof name === 'function' ? name(p) : name;
        act(p);
        sfx('pickup');
        pulse(p.x, p.y, 3, GREEN);
        S.hooks.toast(text);
      }
      if (k.y < view.bottom - 2) k.gone = true;
    }
  }

  // ==== Main update =========================================================
  function touches(e, x, y, r) {
    const circles = e.circles || e.info.circles;
    if (circles) return circles.some(([dx, dy, cr]) => Math.hypot(e.x - dx - x, e.y - dy - y) < cr + r);
    return Math.hypot(e.x - x, e.y - y) < e.r + r;
  }

  // While a made-up boss has pods, your shots pass over its hull to reach them and only the core stops them.
  function reaches(e, x, y, r) {
    if (e.type === 'forged' && (!e.open || podsOf(e).length)) return Math.hypot(e.x - e.hull.core[0] - x, e.y - e.hull.core[1] - y) < (e.open ? 1.9 : 1.5) + r;
    return touches(e, x, y, r);
  }

  function step(dt, input) {
    S.time += dt;
    S.phaseTime += dt;
    // The water slows down while a ship lies across it.
    const slow = S.phase === 'boss' && S.boss.type === 'dreadnought' && !S.boss.stage ? 0.3 : 1;
    S.pace += (slow - S.pace) * Math.min(1, dt * 1.2);
    S.dist += S.level.scroll * S.pace * dt;
    S.shake = Math.max(0, S.shake - dt * 2.2);
    const p = S.player;
    view.camX += ((S.phase === 'dead' ? 0 : p.x * 0.11) - view.camX) * Math.min(1, dt * 6);
    if (S.phase !== 'dead') { updatePlayer(dt, input); updateDrones(dt); updateLaser(dt); }

    // Arrivals
    // In endless they keep coming while you are down, or they would all be waiting if you buy back in.
    if (S.phase === 'fly' || (S.run && S.phase === 'dead' && S.was === 'fly')) {
      const alive = S.phase === 'fly';
      if (S.run && alive) { S.run.distance += S.level.scroll * dt; score(S.level.scroll * dt); }
      // Ground targets are further from the camera, so they come into view earlier.
      // Worked out live, because turning a phone changes how far ahead you can see.
      const G = S.terrain.GROUND, groundAhead = view.camY + view.halfH * (CAM - G) / CAM - G * Z.TILT + 9;
      const due = s => s.Y - (Z.ENEMIES[s.type].ground ? groundAhead : view.top + 2) <= S.dist;
      const arriving = S.queue.filter(due);
      if (arriving.length) {
        S.queue = S.queue.filter(s => !due(s));
        for (const { type, x, ...opts } of arriving) {
          if (opts.chain) string(S.terrain.airway(x, opts.Y, opts.span * (opts.chain - 1) / 2).x, view.top + 2, opts.chain, opts.span);
          else spawn(type, x, view.top + 2, opts);
        }
      }
      if (alive && S.dist >= S.level.length && !S.enemies.some(e => !e.info.ground && e.type !== 'mine')) {
        S.phase = 'boss';
        S.boss = S.level.plan ? assemble(S.level.plan) : spawn(S.level.boss, 0, view.top + 8);
        if (S.boss.info.guns) for (let i = 0; i < 4; i++) spawn(S.boss.info.guns, 0, 40, { parent: S.boss, slot: i });
        S.bossHp = S.enemies.reduce((sum, e) => sum + (e.info.boss || e.info.part ? e.maxHp : 0), 0);
        S.hooks.banner('Warning', S.boss.info.boss + ' approaching');
        Z.sound.music(S.level.theme, true);
        sfx('warning');
      }
    }

    // Enemies
    const list = S.enemies.slice();
    for (const e of list) {
      if (e.gone) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt * 9);
      if (e.info.ground) place(e);
      if (e.elite === 'escort') e.locked = S.enemies.some(o => o.around === e && !o.gone);
      if (S.phase !== 'won') BRAINS[e.type](e, dt);
      burnOn(e, dt);
      if (e.y < view.bottom - 5 || (e.dive && e.y > view.top + 3) || (e.t > 2 && !e.info.ground && !e.info.boss && (Math.abs(e.x) > view.halfW + 4 && Math.abs(e.x) > FW + 8))) e.gone = true;
      const meets = !e.gone && !e.info.ground && !e.info.sea && !e.under && (e.anyHeight || !!e.info.low === p.low || e.type === 'missile') && S.phase !== 'dead';
      if (meets && S.up('shock')) shock(e, dt);
      if (meets && !e.gone && touches(e, p.x, p.y, 0.6)) {
        if (e.type === 'missile') { hurt(20 * impact(), 'hurt', side(e)); explode(e.x, e.y, 0.7); e.gone = true; }
        else if (hurt(25 * impact(), 'hurt', side(e))) { if (!e.info.boss && !e.locked) damage(e, 150); }
      }
    }

    // Player rounds
    const edge = Math.max(FW + 5, view.halfW + 3);
    for (const b of S.rounds) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > view.top + 0.5 || Math.abs(b.x) > edge) { b.gone = true; continue; }
      if (S.terrain.hit(b.x, b.y + S.dist)) { b.gone = true; spark(b.x, b.y, 2, Z.rgb(S.level.palette.rim), 5, 0.18, 0.25); continue; }
      for (const e of S.enemies) {
        if (e.gone || (e.type !== 'missile' && !sameLevel(e, b.low)) || !reaches(e, b.x, b.y, 0.25) || b.struck?.includes(e)) continue;
        if (b.pierce && !e.info.boss && !e.locked) { b.pierce--; (b.struck ||= []).push(e); } else b.gone = true;
        spark(b.x, b.y, e.locked || e.shut ? 1 : 2, e.locked || e.shut ? WHITE : CYAN, 6, 0.2, 0.2);
        if (b.fire && !e.locked && !e.shut) e.fire = (e.fire || 0) + b.dmg * b.fire;
        const open = !e.locked && !e.shut;
        damage(e, b.dmg);
        if (b.chain && open) chainOn(b, e);
        break;
      }
    }

    // Player missiles
    for (const m of S.seekers) {
      m.t += dt;
      if (!m.target || m.target.gone || !targetable(m.target, m.low)) {
        m.target = null;
        let best = Infinity;
        for (const e of S.enemies) {
          if (e.gone || !targetable(e, m.low)) continue;
          const d = Math.hypot(e.x - m.x, e.y - m.y);
          if (d < best) { best = d; m.target = e; }
        }
      }
      if (m.target) {
        const want = Math.atan2(m.target.y - m.y, m.target.x - m.x), diff = Math.atan2(Math.sin(want - m.a), Math.cos(want - m.a));
        m.a += clamp(diff, -7 * dt, 7 * dt);
      }
      m.v = Math.min(26, m.v + 30 * dt);
      m.x += Math.cos(m.a) * m.v * dt;
      m.y += Math.sin(m.a) * m.v * dt;
      if (Math.random() < dt * 40) spark(m.x, m.y, 1, AMBER, 1, 0.2, 0.25);
      const struck = S.enemies.find(e => !e.gone && sameLevel(e, m.low) && reaches(e, m.x, m.y, 0.4));
      if (struck) { damage(struck, m.dmg); m.gone = true; spark(m.x, m.y, 6, FIRE, 8, 0.3, 0.3); if (S.up('blast')) burstOn(m, struck); }
      else if (m.t > 3.5 || m.y > view.top + 3 || (m.t > 0.25 && S.terrain.hit(m.x, m.y + S.dist))) { m.gone = true; spark(m.x, m.y, 4, FIRE, 5, 0.25, 0.3); }
    }

    // Enemy bullets
    // Wide fields hold more enemies, so each hit there costs a little less.
    const pain = R.bulletDamage(S.level, WIDE);
    for (const b of S.shots) {
      b.t += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < view.bottom - 1 || b.y > view.top + 4 || Math.abs(b.x) > edge) b.gone = true;
      else if (b.t > 0.12 && S.terrain.hit(b.x, b.y + S.dist)) { b.gone = true; spark(b.x, b.y, 2, HOT, 4, 0.18, 0.25); }
      else if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + 0.42 && S.phase !== 'dead') { hurt(pain, 'hurt', b.vx || b.vy ? Math.atan2(-b.vy, -b.vx) : side(b)); b.gone = true; spark(b.x, b.y, 5, HOT, 7, 0.25, 0.3); }
    }

    // Flak shells
    for (const s of S.shells) {
      s.t += dt;
      if (s.t < s.life) continue;
      s.gone = true;
      if (s.blast) { // everything in the circle, and nothing outside it
        explode(s.x, s.y, s.blast);
        pulse(s.x, s.y, s.blast * 1.15, AMBER, 0.35);
        if (Math.hypot(s.x - p.x, s.y - p.y) < s.blast) hurt(pain * 1.6, 'hurt', side(s));
        continue;
      }
      explode(s.x, s.y, 0.8);
      burst(s.x, s.y, s.ring || 8, s.ring ? 7 : 8, s.x0);
      if (Math.hypot(s.x - p.x, s.y - p.y) < 1.9) hurt(pain * 1.3, 'hurt', side(s));
    }

    // Beams
    for (const b of S.beams) {
      const before = b.t;
      b.t += dt;
      if (b.e.gone || b.t > b.warn + b.life) { b.gone = true; continue; }
      b.x = b.e.x + b.dx;
      b.y = b.e.y + b.dy;
      b.len = 60;
      if (b.rock) for (b.len = 0.5; b.len < 60 && !S.terrain.hit(b.x + Math.cos(b.angle) * b.len, b.y + Math.sin(b.angle) * b.len + S.dist);) b.len += 0.5;
      if (b.t < b.warn) continue;
      if (before < b.warn) { sfx('beam'); S.shake = Math.min(1, S.shake + 0.3); }
      b.angle += b.spin * dt;
      const ux = Math.cos(b.angle), uy = Math.sin(b.angle), rx = p.x - b.x, ry = p.y - b.y;
      if (b.len < 60) spark(b.x + ux * b.len, b.y + uy * b.len, 1, HOT, 7, 0.25, 0.25);
      if (rx * ux + ry * uy > 0 && rx * ux + ry * uy < b.len && Math.abs(rx * uy - ry * ux) < b.width / 2 + 0.4) hurt(pain * 1.7, 'hurt', b.angle + Math.PI);
    }

    // Live wires between balloons
    for (const e of S.enemies) {
      if (!e.link || e.gone || e.link.gone || S.phase === 'won') { e.link = null; continue; }
      const dx = e.link.x - e.x, dy = e.link.y - e.y, k = clamp(((p.x - e.x) * dx + (p.y - e.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(e.x + dx * k - p.x, e.y + dy * k - p.y) < 0.6) hurt(pain * 1.4);
    }

    // Blackout's power cut, over when it goes down.
    S.dark = clamp(S.dark + (S.phase === 'boss' && S.boss.type === 'blackout' && S.boss.stage ? dt / 1.8 : -dt / 1.2), 0, 1);

    updatePickups(dt);
    updateDebris(dt);

    for (const s of S.sparks) {
      s.t += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 2 * dt;
      s.vy *= 1 - 2 * dt;
      s.a += s.spin * dt;
      if (s.t > s.life) s.gone = true;
    }
    for (const r of [...S.rings, ...S.bolts, ...S.sums]) if ((r.t += dt) > r.life) r.gone = true;

    if (S.wreck) { // the boss comes apart over a couple of seconds
      const w = S.wreck;
      if (Math.floor(w.t * 9) !== Math.floor((w.t + dt) * 9) && w.t < 2) explode(w.x + rand(-5, 5) * (1 - w.t / 3), w.y + rand(-3, 3), rand(1, 3));
      w.t += dt;
    }

    for (const key of ['enemies', 'rounds', 'seekers', 'shots', 'shells', 'beams', 'pickups', 'sums', 'sparks', 'rings', 'bolts', 'debris']) {
      if (S[key].some(o => o.gone)) S[key] = S[key].filter(o => !o.gone);
    }

    if (S.phase === 'dead' && S.phaseTime > 2.2) finish(false);
    else if (S.phase === 'won' && S.phaseTime > 3.6) finish(true);
  }

  function finish(won, quit = false) {
    if (S.done) return;
    S.done = true;
    if (won && S.run) { S.hooks.pick(patchUp()); return; } // onward() carries on from here
    if (S.run && S.phase === 'dead' && !quit && S.credits >= wayBack() && S.hooks.fallen) { S.hooks.fallen(wayBack()); return; } // buyBack() or giveUp()
    giveUp(won);
  }
  // Hand over the results.
  function giveUp(won = false) {
    S.hooks.end({
      won, level: S.level, credits: S.credits, run: S.run, time: S.time, down: S.phase === 'dead',
      targets: S.targets, killed: S.killed, spawned: S.spawned, rockHits: S.rockHits,
    });
  }

  function update(dt, input) {
    const steps = Math.max(1, Math.ceil(dt * 61));
    for (let i = 0; i < steps && S && !S.done; i++) step(dt / steps, input);
  }

  // ==== Drawing =============================================================
  const SHADOW = [0.03, 0.03, 0.06, 1];
  const flatInk = [...INK, 1], goldTrim = [...GOLD, 1];

  // A model with a crisp dark edge, so it reads against any terrain.
  function solid(mesh, x, y, z, yaw, roll, scale, flash = 0, pitch = 0, trim = null) {
    if (trim) for (const [far, color, down] of [[0.44, flatInk, 0.55], [0.33, trim, 0.45]]) { // a band of color inside another dark edge
      for (let i = 0; i < 8; i++) Z.gl.draw(mesh, Z.gl.matrix(x + Math.cos(i / 8 * TAU) * far, y + Math.sin(i / 8 * TAU) * far, z - down, yaw, roll, scale, pitch, 0.2), color);
    }
    const o = 0.11;
    for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o]]) Z.gl.draw(mesh, Z.gl.matrix(x + dx, y + dy, z - 0.35, yaw, roll, scale, pitch, 0.2), flatInk);
    Z.gl.draw(mesh, Z.gl.matrix(x, y, z, yaw, roll, scale, pitch), [1, 1, 1, flash]);
  }

  // Shadows fall on the ground, down and to the right.
  // `lift` is height: the shadow of something low is close by and dark.
  function shadow(mesh, x, y, yaw, roll, scale, lift = 1) {
    let z = S.terrain.GROUND + 0.3, wx, wy;
    for (let pass = 0; pass < 2; pass++) { // find the spot, then again at the height of the ground there
      const k = (CAM - z) / CAM;
      wx = view.camX + (x + 2.4 * lift - view.camX) * k;
      wy = view.camY + (y - 2.6 * lift - view.camY) * k - z * Z.TILT;
      if (!pass) z = S.terrain.floor(wx, wy + S.dist) + 0.3;
    }
    Z.gl.draw(mesh, Z.gl.matrix(wx, wy, z, yaw, roll, scale * 1.1, 0, 0.01), SHADOW, 0.38 + 0.3 * (1 - lift));
  }

  // Something on the water at (x, y) on the flight plane, `up` above the surface. It is
  // drawn larger to make up for the distance, so its size on screen is its real size.
  function afloat(mesh, x, y, up, yaw, scale, { flash = 0, pitch = 0, roll = 0, tint = null, alpha = 1 } = {}) {
    const z = S.terrain.SEA + up, k = (CAM - z) / CAM, wx = view.camX + (x - view.camX) * k, wy = view.camY + (y - view.camY) * k - z * Z.TILT;
    if (tint) Z.gl.draw(M(mesh), Z.gl.matrix(wx, wy, z, yaw, 0, scale * k, 0, 0.01), tint, alpha);
    else solid(M(mesh), wx, wy, z, yaw, roll, scale * k, flash, pitch);
  }
  const M = name => Z.models.list[name], FOAM = [...WHITE, 1], DEEP = [0.01, 0.07, 0.09, 1];
  function drawDreadnought(e) {
    const w = e.wreck || { x: e.x, y: e.y, t: 0 };
    if (w.t < 5) { // the halves part and go under
      const { x, y, t } = w, sink = -t * t * 0.32;
      if (!t) afloat('wake', x - 1, y, -0.05, BROADSIDE, 3.4, { tint: FOAM, alpha: 0.35 });
      afloat('dreadAft', x - t * 1.2, y - t * 0.3, sink, BROADSIDE - t * 0.05, 1, { pitch: t * 0.07 });
      afloat('dreadFore', x + t * 1.2, y + t * 0.3, sink, BROADSIDE + t * 0.06, 1, { pitch: -t * 0.07 });
      if (!t) afloat('dreadBridge', x, y, 0, BROADSIDE, 1);
    }
    if (!e.stage) return;
    afloat('diveboat', e.x, e.y, 0.05, e.yaw, 1, { tint: DEEP, alpha: 0.5 * e.sunk });
    if (e.sunk < 1) afloat('diveboat', e.x, e.y, -3.6 * e.sunk, e.yaw, 1, { flash: e.flash });
  }

  // Citadel starts low and lifts off, so it is drawn at whatever height it has reached.
  function drawCitadel(e) {
    if (!e.placed || e.stage === 3) return;
    const up = CITADEL.low * (1 - e.lift) - S.terrain.SEA, flash = e.flash;
    for (const b of citadelParts(e)) afloat(b.mesh, b.x, b.y, up, b.yaw, 1, { flash });
    afloat('citTower', e.x, e.y, up + 1.3, Math.PI - e.turn * TAU / 3, 0.9, { flash });
    if (!e.left.includes(1)) return;
    const { x, y, a, yaw } = sectionAt(e, 1), slide = e.doors * 3.7;
    for (const s of [-1, 1]) afloat(s < 0 ? 'citDoorL' : 'citDoorR', x + Math.sin(a) * slide * s, y - Math.cos(a) * slide * s, up + 0.02, yaw, 1, { flash });
  }

  // The player's height is shown on the plane itself: low flight is smaller, with
  // amber lights instead of cyan. Sizes match the drop so effects stay attached.
  const bodyScale = p => 1 - 0.1 * p.depth;
  const lightColor = p => CYAN.map((c, i) => c + (GOLD[i] - c) * p.depth);

  // The part of a ground enemy that turns to face its target.
  const TOPS = { turret: 'barrels', tank: 'barrels', lasertank: 'emitter', flakcannon: 'flakBarrels', searchlight: 'lampHead' };

  function render(calm) {
    if (!S) return;
    const { level, player: p } = S, P = level.palette, M = Z.models.list;
    const shake = calm ? 0 : S.shake * S.shake * 0.45;
    const camX = view.camX, camY = view.camY;
    const eyeX = camX + rand(-shake, shake), eyeY = camY + rand(-shake, shake);
    Z.gl.begin(eyeX, eyeY, Z.rgb(P.clear));
    Z.gl.fog(Z.rgb(P.fog), 0.5);
    S.terrain.draw(S.dist, view, S.dark);

    const alive = S.phase !== 'dead';
    // Shadows and ground targets share depth with the terrain, so walls hide them.
    for (const e of S.enemies) if (!down(e) && e.type !== 'pod') for (const b of bodies(e)) shadow(M[b.mesh], b.x, b.y, e.yaw, e.roll, e.scale);
    for (const e of S.enemies) if (e.type === 'citadel') for (const b of citadelParts(e)) shadow(M[b.mesh], b.x, b.y, b.yaw, 0, 1, 0.4 + 0.6 * e.lift);
    for (const e of S.enemies) if (e.info.low) shadow(M[e.type], e.x, e.y, e.yaw, e.roll, 0.85, 0.35);
    for (const d of S.debris) shadow(M[d.mesh], ...seen(d), d.yaw, d.roll, 1, Math.max(0, 1 + d.z / 10));
    if (alive) shadow(M.player, p.x, p.y, 0, p.roll, bodyScale(p), 1 - 0.72 * p.depth);
    Z.gl.fog([0, 0, 0], 0);
    for (const e of S.enemies) {
      if (e.info.low) afloat(e.type, e.x, e.y, 6.2 - 5.4 * e.sunk, e.yaw, 0.95, { flash: e.flash, roll: e.roll });
      if (e.type === 'dreadnought') drawDreadnought(e);
      if (e.type === 'citadel') drawCitadel(e);
      if (e.type === 'citadelGun' && e.parent.placed) {
        const up = CITADEL.low * (1 - e.parent.lift) - S.terrain.SEA + 0.95;
        afloat('gunmount', e.x, e.y, up, 0, 1, { flash: e.flash });
        afloat(['emitter', 'samRack', 'flakBarrels', 'emitter'][e.slot], e.x, e.y, up + 0.05, e.yaw2 || 0, 1.15, { flash: e.flash });
      }
      if (e.type === 'gunmount') {
        afloat('gunmount', e.x, e.y, 1.2, 0, 1, { flash: e.flash });
        afloat(GUNS[e.slot], e.x, e.y, 1.25, e.yaw2 || 0, 1.15, { flash: e.flash });
      }
      if (!e.info.ground) continue;
      if (e.info.sea) { // the wake, or a dark shape under the water
        const under = e.sunk > 0;
        Z.gl.draw(under ? M[e.type] : M.wake, Z.gl.matrix(e.wx, e.wy - S.dist, e.z + 0.06, e.yaw, 0, e.scale, 0, 0.01), under ? DEEP : FOAM, under ? 0.55 * e.sunk : 0.45);
        if (e.sunk >= 1) continue;
      }
      solid(M[e.type], e.wx, e.wy - S.dist, e.z - 2.8 * (e.sunk || 0), e.yaw, 0, e.scale, e.flash);
      if (TOPS[e.type]) Z.gl.draw(M[TOPS[e.type]], Z.gl.matrix(e.wx, e.wy - S.dist, e.z + (e.info.tracks ? 0.2 : 0), e.yaw2 || 0, 0, e.scale), [1, 1, 1, e.flash]);
    }

    // From here on everything is at flight height and drawn over the terrain.
    Z.gl.overhead(eyeX, eyeY);
    for (const d of S.debris) solid(M[d.mesh], d.x, d.y, d.z, d.yaw, d.roll, 1, 0, d.pitch);
    for (const e of S.enemies) {
      if (!down(e)) for (const b of bodies(e)) solid(M[b.mesh], b.x, b.y, b.z, b.yaw ?? e.yaw, e.roll, e.scale, e.flash, 0, e.elite && goldTrim);
    }
    const blink = p.safe > 0 && S.time > 1.5 && S.phase !== 'won' && Math.sin(S.time * 40) > 0.2;
    if (alive) {
      // Low flight is really drawn lower down, so the plane shrinks and passes under aircraft.
      const z = LOW * p.depth, k = (CAM - z) / CAM, px = camX + (p.x - camX) * k, py = camY + (p.y - camY) * k;
      if (p.shield > 0 || p.struck) { drawShield(p, calm); Z.gl.under(); }
      const size = bodyScale(p), pitch = (p.depth - p.low) * 0.75; // nose tips down to dive, up to climb
      solid(M.player, px, py, z, 0, p.roll, size, blink ? 0.55 : p.flash * 0.6, pitch);
      Z.gl.draw(M.lights, Z.gl.matrix(px, py, z + 0.02, 0, p.roll, size, pitch), [...lightColor(p), 1]);
      for (const d of p.wingmen) {
        if (d.kind === 'escortDrone' && p.drones < 4 && Math.sin(S.time * 20) < 0) continue; // about to leave
        const dx = camX + (d.x - camX) * k, dy = camY + (d.y - d.kick * 0.18 - camY) * k;
        solid(M[d.kind], dx, dy, z, 0, d.roll, size, 0, pitch);
        Z.gl.draw(M.droneLight, Z.gl.matrix(dx, dy, z + 0.05, 0, d.roll, size, pitch), [...lightColor(p), 1]);
      }
    }

    drawEffects(alive, calm);
    Z.gl.flush();
  }

  // Inside the shield, underneath the plane and any bullets: a glint now and then, and
  // facets that light up on the side that was hit.
  function drawShield(p, calm) {
    const R0 = 2.45 * bodyScale(p) * CAM / (CAM - LOW * p.depth), c = lightColor(p), over = p.shield > p.maxShield;
    const k = (S.time % (over ? 1.5 : 3)) / 0.5;
    if (!calm && p.shield > 0 && k < 1) {
      const a = -0.6, ux = Math.cos(a), uy = Math.sin(a), strength = 0.3 * Math.min(1, p.shield / p.maxShield) * Math.sin(k * Math.PI);
      const at = (d, s) => { const half = s * Math.sqrt(R0 * R0 - d * d); return [p.x + ux * d - uy * half, p.y + uy * d + ux * half]; };
      for (const [lag, wide, dim] of [[0, 0.7, 1], [1, 0.25, 0.7]]) { // a broad band with a thin one behind it
        const mid = (k * 2.6 - 1.3) * R0 - lag, d0 = clamp(mid - wide / 2, -R0, R0), d1 = clamp(mid + wide / 2, -R0, R0);
        const [q, r, s, u] = [at(d0, -1), at(d0, 1), at(d1, 1), at(d1, -1)];
        tri(GLOW, ...q, ...r, ...s, over ? WHITE : c, strength * dim);
        tri(GLOW, ...q, ...s, ...u, over ? WHITE : c, strength * dim);
      }
    }
    if (!p.struck) return;
    const { from, t } = p.struck, fade = 1 - t / STRUCK, step = TAU / 12, turn = S.time * 0.5; // in line with the twelve-sided ring
    for (let i = 0; i < 12; i++) {
      const a = turn + i * step, off = from === null ? 0.6 : Math.abs(Math.atan2(Math.sin(a + step / 2 - from), Math.cos(a + step / 2 - from)));
      const lit = clamp(fade * 1.6 - off * 0.75, 0, 1), inner = R0 * (0.5 + off * 0.3);
      if (!lit) continue;
      const x0 = Math.cos(a), y0 = Math.sin(a), x1 = Math.cos(a + step), y1 = Math.sin(a + step), col = i % 2 ? c : WHITE;
      tri(GLOW, p.x + x0 * inner, p.y + y0 * inner, p.x + x0 * R0, p.y + y0 * R0, p.x + x1 * R0, p.y + y1 * R0, col, lit * 0.75);
      tri(GLOW, p.x + x0 * inner, p.y + y0 * inner, p.x + x1 * R0, p.y + y1 * R0, p.x + x1 * inner, p.y + y1 * inner, c, lit * 0.6);
    }
  }

  function star(layer, x, y, r, c) {
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + i / 5 * TAU;
      tri(layer, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a + 2.4) * r * 0.45, y + Math.sin(a + 2.4) * r * 0.45, x + Math.cos(a - 2.4) * r * 0.45, y + Math.sin(a - 2.4) * r * 0.45, c);
    }
  }
  const ICONS = {
    power(x, y) { tri(NORMAL, x - 0.6, y - 0.05, x + 0.6, y - 0.05, x, y + 0.7, WHITE); bar(NORMAL, x, y - 0.32, 0.6, 0.42, Math.PI / 2, WHITE); },
    repair(x, y) { bar(NORMAL, x, y, 1.15, 0.38, 0, WHITE); bar(NORMAL, x, y, 1.15, 0.38, Math.PI / 2, WHITE); },
    shield(x, y) { ring(NORMAL, x, y, 0.34, 0.64, 6, Math.PI / 6, WHITE); },
    bomb(x, y) { star(NORMAL, x, y, 0.75, WHITE); },
    twinlaser(x, y) { for (const s of [-0.3, 0.3]) bar(NORMAL, x + s, y, 1.25, 0.32, Math.PI / 2, WHITE); },
    superbomb(x, y) { star(NORMAL, x, y, 0.95, WHITE); star(NORMAL, x, y, 0.5, FIRE); },
    drones(x, y) { for (const s of [-0.36, 0.36]) tri(NORMAL, x + s - 0.3, y - 0.4, x + s + 0.3, y - 0.4, x + s, y + 0.5, WHITE); },
  };

  function drawEffects(alive, calm) {
    const p = S.player, t = S.time;

    // Lightning from one place to another, in a color.
    const bolt = (x0, y0, x1, y1, seed, color, size = 1) => {
      const n = 9, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, at = [];
      for (let i = 0; i <= n; i++) {
        const wild = i % n ? (Z.hash(i, calm ? 0 : Math.floor(t * 18), Math.floor(seed * 99)) - 0.5) * 0.95 : 0;
        at.push([x0 + dx * i / n - dy / len * wild, y0 + dy * i / n + dx / len * wild]);
      }
      for (const [w, c, layer, k] of [[0.42, INK, NORMAL, 0.8], [0.24, color, NORMAL, 1], [0.1, WHITE, NORMAL, 1], [0.8, color, GLOW, 0.25]]) {
        for (let i = 0; i < n; i++) {
          const [x, y] = at[i], [u, v] = at[i + 1];
          bar(layer, (x + u) / 2, (y + v) / 2, Math.hypot(u - x, v - y) + 0.08, w * size, Math.atan2(v - y, u - x), c, k);
        }
      }
    };
    for (const e of S.enemies) if (e.link) bolt(e.x, e.y, e.link.x, e.link.y, e.seed, HOT); // the wires between balloons
    for (const b of S.bolts) bolt(b.from.x, b.from.y, b.to.x, b.to.y, b.seed, CYAN, b.size);
    // Elites: a barrier while the escort is alive, and a glow on one that will burst.
    for (const e of S.enemies) {
      if (e.elite === 'escort' && e.locked) ring(NORMAL, e.x, e.y, 2.3, 2.5, 8, -t, WHITE, 0.55 + 0.25 * Math.sin(t * 5));
      if (e.elite === 'last') ngon(GLOW, e.x, e.y, 1.5 + 0.25 * Math.sin(t * 7), 10, t, AMBER, 0.5);
    }
    // Made-up bosses: bays light up before a launch, a shut core has a barrier, and a
    // charge marks its lane first.
    for (const e of S.enemies) {
      if (e.type === 'pod' && e.lit > 0) ngon(GLOW, e.x, e.y, 1 + e.lit * 0.7, 6, 0, AMBER, 0.3 + 0.6 * e.lit);
      if (e.type !== 'forged') continue;
      const [cx, cy] = e.hull.core;
      if (!e.open) ring(NORMAL, e.x - cx, e.y - cy, 1.85, 2.05, 8, -t, WHITE, 0.55 + 0.25 * Math.sin(t * 5));
      else ngon(GLOW, e.x - cx, e.y - cy, 2 + 0.3 * Math.sin(t * 9), 10, t, HOT, 0.4);
      if (e.big !== null && e.big < SIGNATURE[e.plan.hull].warn) {
        const k = 0.45 + 0.3 * Math.sin(t * 22);
        if (e.plan.hull === 'wing') { // the way it will swoop, with its full width marked along it
          for (let i = 0, n = 26; i < n; i++) { const [x, y] = swoop(e.path, i / n), [u, v] = swoop(e.path, (i + 1) / n); bar(NORMAL, (x + u) / 2, (y + v) / 2, Math.hypot(u - x, v - y) + 0.1, 0.2, Math.atan2(v - y, u - x), HOT, 0.8); }
          for (let i = 0; i <= 6; i++) {
            const [x, y] = swoop(e.path, i / 6);
            for (const s of [-1, 1]) { tri(NORMAL, x, y - 3.2, x + s * 9.2, y + 2.2, x, y + 1.4, HOT, 0.13); bar(NORMAL, x + s * 4.6, y - 0.5, 10.7, 0.22, s * 0.53, HOT, k); }
          }
        }
        if (e.plan.hull === 'ring') for (const g of [e.gap.at, -e.gap.at]) for (const s of [-1, 1]) { // where the gaps will be
          const a = DOWN + g + s * 0.17, from = 6.8, len = 14;
          bar(NORMAL, e.x + Math.cos(a) * (from + len / 2), e.y + Math.sin(a) * (from + len / 2), len, 0.16, a, WHITE, k);
        }
      }
      if (e.lunge !== null && e.lunge < LUNGE.warn) {
        const k = 0.35 + 0.3 * Math.sin(t * 22), from = e.y - 7, len = from - view.bottom;
        for (const s of [-1, 1]) bar(NORMAL, e.x + s * 4.4, from - len / 2, len, 0.16, Math.PI / 2, HOT, 0.5 + k * 0.5);
        for (let y = from - 1; y > view.bottom; y -= 3.2) for (const s of [-1, 1]) bar(NORMAL, e.x + s * 0.9, y, 2.4, 0.4, Math.PI / 2 - s * 0.85, HOT, k);
      }
    }
    // Albatross's bays light up before a launch.
    for (const e of S.enemies) if (e.type === 'albatross' && e.bay > 0) for (const s of [-1, 1]) {
      const k = 1 - e.bay / 0.7;
      ngon(GLOW, e.x + s * 3.7, e.y + 0.35, 1.5 + k * 0.6, 6, 0, AMBER, 0.3 + 0.6 * k);
    }
    // Citadel: thrusters, bay lights before a launch, and vents heating up.
    for (const e of S.enemies) if (e.type === 'citadel' && e.placed) {
      const throb = 0.8 + 0.2 * Math.sin(t * 9);
      if (e.stage === 3) { for (const s of [-1, 1]) ngon(GLOW, e.x + s * 2.7, e.y + 0.4, 1.1, 8, 0, FIRE, 0.5 * throb); continue; }
      for (let i = 0; i < 3; i++) { const a = DOWN + (i + 0.5 - e.turn) * TAU / 3; ngon(GLOW, e.x + Math.cos(a) * 6.6, e.y + Math.sin(a) * 6.6, 1.5 + e.lift * 0.3, 10, 0, FIRE, 0.5 * throb); }
      const front = e.y - CITADEL.R;
      if (e.stage === 1 && !e.shift) {
        const k = e.doors || clamp((e.cycle - 1.4) / 0.8, 0, 1);
        for (const s of [-1, 1]) ngon(GLOW, e.x + s * 2.2, front - 0.6, 1.7, 6, 0, AMBER, 0.45 * k);
      }
      if (e.stage === 2 && !e.shift) VENTS.forEach((x, i) => {
        const h = e.heat[i], k = h > 1.4 ? 1 - (h - 1.4) / 1.3 : h / 1.4;
        ngon(GLOW, e.x + x, front - 0.4, 1.5 + k * 0.8, 8, 0, FIRE, 0.25 + 0.65 * k);
      });
    }
    // Bubbles show where a submarine is about to come up.
    for (const e of S.enemies) {
      if (!e.under || !(e.wait > 0) || e.wait > 1.3 || !onScreen(e)) continue;
      const [x, y] = e.to || [e.x, e.y], big = e.info.boss ? 2.6 : 1, k = 1 - e.wait / 1.3;
      ring(NORMAL, x, y, big * 1.5, big * 1.5 + 0.12, 16, 0, WHITE, 0.25 + 0.5 * k);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, far = big * 0.42 * Math.sqrt(i), s = ((t * 1.7 + i * 0.37) % 1) * (0.22 + 0.13 * big);
        ring(NORMAL, x + Math.cos(a) * far, y + Math.sin(a) * far, s, s + 0.09, 8, 0, WHITE, 0.85 * k);
      }
    }
    // Searchlights turn from pale to orange as they lock on.
    for (const e of S.enemies) for (const l of e.lamps || []) {
      if (!l.on || l.x === undefined || S.phase === 'won') continue;
      const c = PALE.map((v, i) => v + (FIRE[i] - v) * l.heat), k = (l.rest ? 0.45 : 1) * (1 + l.heat), mx = e.x + l.mx, my = e.y + l.my, a = Math.atan2(l.y - my, l.x - mx) + Math.PI / 2, ux = Math.cos(a) * l.r, uy = Math.sin(a) * l.r;
      tri(GLOW, l.x - ux, l.y - uy, l.x + ux, l.y + uy, mx, my, c, 0.1 * k, 0.32 * k);
      ngon(GLOW, l.x, l.y, l.r, 16, 0, c, 0.17 * k);
      ring(NORMAL, l.x, l.y, l.r - 0.1, l.r + 0.05, 16, 0, c, l.rest ? 0.3 : 0.85);
    }
    // In the power cut Blackout is lit by its own engines and vents.
    if (S.dark > 0) for (const e of S.enemies) if (e.type === 'blackout') {
      const k = S.dark * (0.75 + 0.25 * Math.sin(t * 5));
      for (const s of [-1, 1]) {
        for (const y of [2.6, 0, -2.6]) ngon(GLOW, e.x + s * 3.2, e.y + y, 0.95, 8, 0, FIRE, 0.42 * k);
        ngon(GLOW, e.x + s * 6.2, e.y + 0.1, 1.5, 10, t * 3, FIRE, 0.4 * k);
      }
    }

    // Pickups: green hexagons with a white symbol.
    for (const k of S.pickups) {
      const prize = k.kind === 'twinlaser' || k.kind === 'superbomb', r = (prize ? 1.6 : 1.15) + Math.sin(t * 6) * 0.06;
      if (prize) ngon(GLOW, k.x, k.y, 2.6 + Math.sin(t * 6) * 0.3, 12, t, GOLD, 0.45);
      ngon(NORMAL, k.x, k.y, r + 0.32, 6, t * 0.8, INK);
      ngon(NORMAL, k.x, k.y, r + 0.12, 6, t * 0.8, WHITE);
      ngon(NORMAL, k.x, k.y, r, 6, t * 0.8, Z.rgb(prize ? '#b8480f' : '#12924f'));
      ICONS[k.kind](k.x, k.y);
    }

    // What a wreck with salvage paid, rising from it.
    for (const m of S.sums) sum(m.n, m.x, m.y + (calm ? 1 : 0.4 + 1.8 * (1 - (1 - m.t / m.life) ** 2)), Math.min(1, (m.life - m.t) * 4));

    // Brackets mark ground targets your guns can reach right now.
    if (p.low) for (const e of S.enemies) {
      if (!down(e) || e.under || !onScreen(e)) continue;
      const r = e.info.boss ? 3.2 : e.info.part ? 1.95 : 1.55;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        for (const [w, c] of [[0.3, INK], [0.14, WHITE]]) {
          bar(NORMAL, e.x + sx * (r - 0.3), e.y + sy * r, 0.7, w, 0, c);
          bar(NORMAL, e.x + sx * r, e.y + sy * (r - 0.3), 0.7, w, Math.PI / 2, c);
        }
      }
    }

    // Player fire
    for (const b of S.rounds) {
      if (b.low) { // low rounds are shorter and amber
        bar(NORMAL, b.x, b.y, 0.95, 0.32, b.a, INK, 0.6);
        bar(NORMAL, b.x, b.y, 0.75, 0.18, b.a, GOLD);
        continue;
      }
      bar(NORMAL, b.x, b.y, 1.25, 0.34, b.a, INK, 0.55);
      bar(NORMAL, b.x, b.y, 1.05, 0.2, b.a, CYAN);
      bar(GLOW, b.x, b.y, 0.9, 0.3, b.a, CYAN, 0.35);
    }
    for (const m of S.seekers) {
      bar(NORMAL, m.x, m.y, 1.05, 0.46, m.a, INK);
      bar(NORMAL, m.x, m.y, 0.85, 0.28, m.a, GOLD);
    }
    if (alive && p.lasing > 0) {
      const { charge, burn, width } = Z.LASER, c = lightColor(p), nose = p.y + 1.7;
      if (!burning(p)) {
        const k = 1 - (p.lasing - burn) / charge;
        ngon(GLOW, p.x, nose, 0.3 + k * 1.1, 10, t * 9, c, 0.7);
        for (const x of beamsOf(p)) ngon(NORMAL, x, nose, 0.15 + k * 0.45, 8, -t * 9, WHITE);
        ring(GLOW, p.x, nose, 3.2 * (1 - k), 3.2 * (1 - k) + 0.25, 12, 0, c, 0.8);
      } else {
        const w = width * Math.min(1, p.lasing * 7, (burn - p.lasing) * 12 + 0.3) * (calm ? 1 : 0.94 + 0.06 * Math.sin(t * 60)), up = Math.PI / 2;
        beamsOf(p).forEach((x, i) => {
          const reach = p.reach[i] ?? nose, len = Math.max(0.1, reach - nose), y = nose + len / 2;
          bar(GLOW, x, y, len, w * 1.9, up, c, 0.2);
          bar(NORMAL, x, y, len, w + 0.3, up, INK, 0.45);
          bar(NORMAL, x, y, len, w, up, c);
          bar(NORMAL, x, y, len, w * 0.55, up, WHITE);
          ngon(NORMAL, x, nose + 0.35, w * 0.5, 10, t * 6, WHITE);
          if (reach < view.top) { ngon(GLOW, x, reach, w * 1.1, 10, t * 8, c, 0.6); ngon(NORMAL, x, reach, w * 0.6, 8, -t * 8, WHITE); }
        });
      }
    }
    if (alive) {
      // Exhaust
      const len = 1.1 + Math.random() * 0.5 + clamp(p.vy * 0.05, -0.4, 0.8), f = bodyScale(p) * CAM / (CAM - LOW * p.depth), tail = p.y - 2.1 * f;
      for (const s of [-0.25 * f, 0.25 * f]) {
        tri(GLOW, p.x + s - 0.18, tail, p.x + s + 0.18, tail, p.x + s, tail - len, FIRE, 0.9, 0);
        tri(GLOW, p.x + s - 0.1, tail, p.x + s + 0.1, tail, p.x + s, tail - len * 0.55, WHITE, 0.9, 0);
      }
      if (p.shield > 0) ring(GLOW, p.x, p.y, 2.45 * f, 2.58 * f + p.flash * 0.35, 12, t * 0.5, lightColor(p), 0.12 + 0.2 * p.shield / p.maxShield + p.flash * 0.5);
      if (p.shield > 0) for (let i = 0; i < S.up('shock') * 2; i++) { // sparks run round a live shield
        const beat = calm ? 0 : Math.floor(t * 12), a = Z.hash(i, beat, 3) * TAU, at = k => { const far = (2.5 + (Z.hash(i, beat, k) - 0.5) * 0.5) * f; return [p.x + Math.cos(a + k * 0.16) * far, p.y + Math.sin(a + k * 0.16) * far]; };
        for (let k = 0; k < 4; k++) { const [x, y] = at(k), [u, v] = at(k + 1); bar(NORMAL, (x + u) / 2, (y + v) / 2, Math.hypot(u - x, v - y) + 0.05, 0.09, Math.atan2(v - y, u - x), k % 2 ? WHITE : lightColor(p), 0.9); }
      }
    }

    // Bosses that can't be hurt yet wear a visible barrier.
    for (const e of S.enemies) if (e.type === 'leviathan' && e.locked) ring(NORMAL, e.x, e.y, 3.75, 4.0, 8, -t, WHITE, 0.55 + 0.25 * Math.sin(t * 5));

    for (const s of S.sparks) {
      const k = 1 - s.t / s.life, r = s.r * (0.4 + k * 0.6);
      ngon(NORMAL, s.x, s.y, r, 3, s.a, s.color, Math.min(1, k * 2));
    }
    for (const r of S.rings) {
      const k = r.t / r.life, e = 1 - (1 - k) * (1 - k);
      ring(GLOW, r.x, r.y, r.r * e * 0.82, r.r * e, 14, 0, r.color, (1 - k) * (calm ? 0.35 : 0.8));
    }

    // Flak: the marker closes on the spot the shell will land.
    for (const s of S.shells) {
      const k = s.t / s.life;
      if (s.blast) {
        ngon(GLOW, s.x, s.y, s.blast, 18, 0, FIRE, 0.1 + 0.25 * k);
        ring(NORMAL, s.x, s.y, s.blast - 0.2, s.blast + 0.08, 18, 0, INK, 0.7);
        ring(NORMAL, s.x, s.y, s.blast - 0.13, s.blast, 18, 0, FIRE);
        ring(NORMAL, s.x, s.y, s.blast * (1 - k), s.blast * (1 - k) + 0.18, 18, 0, WHITE, 0.9);
        const d = s.fall ? clamp((s.t - s.life) / s.fall + 1, 0, 1) : k; // some are only let go near the end
        if (!d) continue;
        const x = s.x0 + (s.x - s.x0) * d, y = s.y0 + (s.y - s.y0) * d, r = 0.4 + Math.sin(d * Math.PI) * 0.45;
        ngon(NORMAL, x, y, r + 0.15, 4, t * 7, INK);
        ngon(NORMAL, x, y, r, 4, t * 7, FIRE);
        continue;
      }
      ring(NORMAL, s.x, s.y, 1.65, 1.9, 12, 0, INK, 0.7);
      ring(NORMAL, s.x, s.y, 1.72, 1.85, 12, 0, AMBER);
      ring(NORMAL, s.x, s.y, 1.72 * (1 - k), 1.72 * (1 - k) + 0.16, 12, 0, AMBER);
      const x = s.x0 + (s.x - s.x0) * k, y = s.y0 + (s.y - s.y0) * k, r = 0.4 + Math.sin(k * Math.PI) * 0.5;
      ngon(NORMAL, x, y, r + 0.14, 6, t * 6, INK);
      ngon(NORMAL, x, y, r, 6, t * 6, AMBER);
    }

    for (const b of S.beams) {
      if (b.x === undefined) continue;
      const HUE = b.heat ? FIRE : HOT, CORE = b.heat ? PALE : WHITE;
      const len = b.len, cx = b.x + Math.cos(b.angle) * len / 2, cy = b.y + Math.sin(b.angle) * len / 2;
      if (b.t < b.warn) {
        const k = b.t / b.warn;
        bar(NORMAL, cx, cy, len, b.width * (1 - k * (b.heat ? 0 : 0.6)), b.angle, HUE, b.heat ? 0.12 + 0.16 * k : 0.16);
        bar(NORMAL, cx, cy, len, 0.12, b.angle, WHITE, 0.4 + 0.5 * k);
      } else {
        const w = b.width * Math.min(1, (b.warn + b.life - b.t) * 6, (b.t - b.warn) * 14 + 0.3);
        bar(NORMAL, cx, cy, len, w + 0.35, b.angle, INK, 0.7);
        bar(NORMAL, cx, cy, len, w, b.angle, HUE);
        bar(NORMAL, cx, cy, len, w * 0.45, b.angle, CORE);
        bar(GLOW, cx, cy, len, w * (b.heat ? 1.6 : 2.4), b.angle, HUE, 0.22);
      }
    }

    // Enemy bullets go last: nothing may ever hide them.
    for (const b of S.shots) {
      ngon(NORMAL, b.x, b.y, b.r + 0.17, 6, b.t * 5, INK);
      ngon(NORMAL, b.x, b.y, b.r, 6, b.t * 5, HOT);
      ngon(NORMAL, b.x, b.y, b.r * 0.5, 6, b.t * 5, WHITE);
    }

    // The edge of the field only shows when you come near it.
    for (const s of [-1, 1]) {
      const near = 1 - (FW - s * p.x - 0.9) / 3.5;
      if (near > 0 && alive && view.halfW > FW + 2) bar(NORMAL, s * (FW + 0.6), p.y, 9, 0.16, Math.PI / 2, WHITE, near * 0.7);
    }
  }

  return { start, enter, onward, shop, buy, buyBack, giveUp, wayBack, dispose, update, render, bomb, laser, dive, finish, formation, wander, get state() { return S; } };
})();
