// Input, the frame loop, and moving between menus and flight.
'use strict';

(() => {
  const { $, show } = Z.ui;
  const canvas = $('view'), view = Z.gl.view, save = Z.save.data;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(hover: none) and (pointer: coarse)');
  let mode = 'title'; // title, hangar, locker, mission, cards, fly, paused, fallen, result
  let endedAt = 0;

  if (!Z.gl.init(canvas)) { show('nogl'); return; }
  Z.models.list = Z.models.build();

  // ==== Input ===============================================================
  const held = new Set();
  const MOVE = {
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
  };
  let finger = null; // { id, px, py, x, y }: x and y are where the plane should go

  function readInput() {
    let x = 0, y = 0;
    for (const code of held) if (MOVE[code]) { x += MOVE[code][0]; y += MOVE[code][1]; }
    x = Math.sign(x);
    y = Math.sign(y);
    return {
      x, y,
      slow: held.has('ShiftLeft') || held.has('ShiftRight'),
      fire: save.autofire || held.has('Space') || finger !== null,
      drag: finger && !x && !y ? finger : null,
    };
  }
  const release = () => { held.clear(); finger = null; };

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode !== 'paused') Z.sound.unlock();
    // A fire key still held when the flight ends must not press the results button.
    if (e.repeat && mode !== 'fly' && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
    if (mode === 'fly') {
      if (MOVE[e.code] || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      held.add(e.code);
      if (e.code === 'KeyB' || e.code === 'KeyX') Z.game.bomb();
      if (e.code === 'KeyF' || e.code === 'KeyZ') Z.game.laser();
      if (e.code === 'KeyE' || e.code === 'KeyC') Z.game.dive();
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
    } else if (mode === 'paused' && !e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) resume();
    else if (e.code === 'Escape' && !$('reset').hidden) closeReset();
    else if (mode === 'locker') { if (e.code === 'Escape') closeLocker(); else Z.ui.lockerKey(e.code); }
    else if (mode === 'cards' && !e.repeat) Z.ui.cardKey(e.code);
  });
  addEventListener('keyup', e => held.delete(e.code));

  canvas.addEventListener('pointerdown', e => {
    if (mode !== 'fly' || finger || e.button) return;
    const p = Z.game.state.player;
    finger = { id: e.pointerId, px: e.clientX, py: e.clientY, x: p.x, y: Z.game.state.time - Z.game.state.arrived < 1.2 ? -10 : p.y }; // the fly-in ends at y = -10
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!finger || e.pointerId !== finger.id) return;
    const gain = 1.25 / view.scale;
    finger.x = Math.max(0.9 - Z.FIELD_W, Math.min(Z.FIELD_W - 0.9, finger.x + (e.clientX - finger.px) * gain));
    finger.y = Math.max(-15.4, Math.min(15, finger.y - (e.clientY - finger.py) * gain));
    finger.px = e.clientX;
    finger.py = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { if (finger?.id === e.pointerId) finger = null; });
  // iOS only counts the end of a touch as permission to play sound.
  for (const type of ['pointerdown', 'pointerup', 'touchend']) addEventListener(type, () => { if (mode !== 'paused') Z.sound.unlock(); });
  addEventListener('contextmenu', e => { if (mode === 'fly') e.preventDefault(); });

  // ==== Moving between screens ==============================================
  function go(next) {
    mode = next;
    if (next === 'hangar' || next === 'mission') Z.sound.music('hangar');
    release();
    if (next !== 'fly' && next !== 'paused') $('fade').classList.remove('on');
    show(next === 'fly' ? null : next);
  }
  // Start dark, then let whatever is on the canvas show.
  function fadeIn() {
    const f = $('fade');
    f.style.transition = 'none';
    f.classList.add('on');
    f.getBoundingClientRect(); // makes the browser take the dark state first
    f.style.transition = '';
    f.classList.remove('on');
  }
  // Endless mode: offer three upgrades in the hangar, then carry on with the chosen one.
  let dealt = null; // the run that cards are out for, whose plane is in the hangar
  function offer(run, text, then) {
    dealt = run;
    go('cards');
    fadeIn();
    Z.sound.music('hangar');
    Z.ui.deal(run, text, card => {
      then(card);
      if (card.id === 'laser' && !card.from) laserHint();
      go('fly');
      fadeIn();
    });
  }
  const laserHint = () => Z.ui.toast(touch.matches ? 'Tap the beam button to fire the laser' : 'Press F to fire the laser', 4000);
  function launch() {
    if (Z.ui.zone !== Z.ui.ENDLESS) {
      fly(Z.LEVELS[Z.ui.zone], Z.save.loadout());
      if (Z.save.loadout().laser) laserHint();
      return;
    }
    const run = Z.endless.begin();
    offer(run, () => 'You start with a basic plane. Take one upgrade before you go.', card => {
      Z.endless.take(run, card);
      fly(Z.endless.sector(run), run.up, run);
    });
  }
  function fly(level, upgrades, run) {
    Z.sound.unlock();
    Z.game.start(level, upgrades, {
      banner: Z.ui.banner,
      toast: Z.ui.toast,
      hint: () => Z.ui.toast(touch.matches ? 'Tap the arrow to fly low and hit what is below' : 'Press E to fly low and hit what is below', 4000),
      pick(bonus) {
        const p = Z.game.state.player;
        offer(run, () => `${bonus ? `Clean flying: +${bonus.toLocaleString('en-US')} points. ` : ''}Armor ${Math.round(p.armor)} of ${p.maxArmor}, ${p.bombs} ${p.bombs === 1 ? 'bomb' : 'bombs'}.`, Z.game.onward);
      },
      fallen(price) {
        endedAt = performance.now();
        Z.ui.fallen(Z.game.state, price);
        go('fallen');
      },
      end(result) {
        Z.sound.music();
        mode = 'result';
        endedAt = performance.now();
        release();
        Z.ui.settle(result);
      },
    }, run);
    Z.sound.music(level.theme);
    go('fly');
  }
  function pause() {
    if (mode !== 'fly') return;
    $('abandon').textContent = Z.game.state.run ? 'End run, keep credits' : 'Return to hangar, keep credits';
    go('paused');
    Z.sound.suspend();
  }
  function resume() {
    Z.sound.unlock();
    go('fly');
  }
  function toHangar() {
    Z.game.dispose();
    Z.gl.resize();
    go('hangar');
  }

  $('play').onclick = () => go('hangar');
  $('to-locker').onclick = () => { Z.sound.play('click'); go('locker'); };
  const closeLocker = () => { go('hangar'); $('to-locker').focus({ preventScroll: true }); };
  $('locker-back').onclick = closeLocker;
  $('to-title').onclick = () => go('title');
  $('to-mission').onclick = () => go('mission');
  $('cards-back').onclick = () => go('mission');
  $('back').onclick = () => { go('hangar'); };
  // The question sits over the title screen, so the mode stays the same.
  const closeReset = () => { show('title'); if (!$('reset-open').hidden) $('reset-open').focus(); };
  $('reset-open').onclick = () => show('reset');
  $('reset-cancel').onclick = closeReset;
  $('reset-confirm').onclick = () => { Z.ui.reset(); closeReset(); };
  $('launch').onclick = launch;
  $('pause').onclick = pause;
  $('resume').onclick = resume;
  $('to-hangar').onclick = () => { if (performance.now() - endedAt > 700) toHangar(); };
  // As with the results, a tap meant for the flight must not press these.
  $('buy-back').onclick = () => { if (performance.now() - endedAt > 700 && Z.game.buyBack()) { Z.sound.play('buy'); go('fly'); } };
  $('give-up').onclick = () => { if (performance.now() - endedAt > 700) Z.game.giveUp(); };
  $('abandon').onclick = () => {
    Z.sound.unlock();
    if (Z.game.state.run) { Z.game.finish(false, true); return; }
    if (Z.game.state.phase === 'won') { Z.game.finish(true); return; } // already won: pay out in full
    save.credits += Z.game.state.credits;
    Z.save.write();
    Z.sound.music();
    toHangar();
  };
  $('dive').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'fly') Z.game.dive(); });
  // Fires on touch-down rather than on release: a bomb is a panic button.
  $('bomb').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'fly') Z.game.bomb(); });
  $('laser').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'fly') Z.game.laser(); });
  for (const b of document.querySelectorAll('[data-toggle]')) {
    b.onclick = () => {
      const k = b.dataset.toggle;
      save[k] = !save[k];
      Z.save.write();
      for (const kind of ['effects', 'music']) Z.sound.turn(kind, save[kind]);
      Z.ui.drawToggles();
    };
  }
  addEventListener('blur', () => { release(); pause(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { release(); pause(); Z.sound.suspend(); } else if (mode !== 'paused') Z.sound.wake();
  });

  // ==== Behind the menus: your plane over the selected zone =================
  let backdrop = null, backdropZone = -1, backdropWidth = 0, backdropView = 0, drift = 0;
  function drawMenu(dt) {
    const L = Z.LEVELS[Z.ui.zone] || Z.LEVELS.find(l => l.theme === 'clouds'); // endless flies over the clouds
    if (backdropZone !== Z.ui.zone || backdropWidth !== Z.FIELD_W || view.halfW > backdropView + 1) {
      backdrop?.dispose();
      backdropZone = Z.ui.zone;
      backdrop = Z.makeTerrain(L);
      backdropWidth = Z.FIELD_W;
      backdropView = view.halfW;
      drift = L.land[2][0] - 10;
    }
    const M = Z.models.list, t = performance.now() / 1000;
    drift += dt * (calm.matches ? 0 : 5);
    if (drift > L.length) drift = 0;
    view.camX = 0;
    Z.gl.begin(0, view.camY, Z.rgb(L.palette.clear));
    Z.gl.fog(Z.rgb(L.palette.fog), 0.5);
    backdrop.draw(drift, view);
    Z.gl.fog([0, 0, 0], 0);
    Z.gl.overhead(0, view.camY);
    if (mode === 'title') {
      const drones = Z.game.formation(Z.save.loadout());
      const reach = Math.max(2.3, ...drones.map(d => Math.abs(d.slot[0]) * 0.85 + 1.1));
      const scale = Math.min(3.6, innerWidth / view.scale / 2 / reach / 1.12), sway = calm.matches ? 0.35 : Math.sin(t * 0.6) * 0.5;
      const x = 0, y = view.camY + 0.5;
      const cyan = [...Z.rgb('#6ff3ff'), 1];
      for (const [m, color] of [[M.player], [M.lights, cyan]]) Z.gl.draw(m, Z.gl.matrix(x, y, 4, 0, sway, scale), color);
      // Bought drones join the plane here too, so a purchase shows at once.
      for (const d of drones) {
        const [dx, dy] = Z.game.wander(d, calm.matches ? 0 : t);
        for (const [m, color] of [[M[d.kind]], [M.droneLight, cyan]]) Z.gl.draw(m, Z.gl.matrix(x + dx * scale * 0.85, y + dy * scale * 0.85, 4, 0, sway * 0.5, scale), color);
      }
    }
    Z.gl.flush();
  }

  // ==== Frame loop ==========================================================
  Z.gl.resize();
  // Resizing clears the canvas, so redraw before the browser shows it.
  new ResizeObserver(() => {
    Z.gl.resize(!['title', 'hangar', 'locker', 'mission'].includes(mode) && !!Z.game.state);
    draw(0);
  }).observe(canvas);
  function draw(dt) {
    if (mode === 'locker') return; // it covers the canvas
    if (mode === 'hangar') Z.hangar.draw($('bay').getBoundingClientRect(), Z.save.loadout(), Z.ui.chosen, calm.matches);
    else if (mode === 'cards') Z.hangar.draw($('cards-bay').getBoundingClientRect(), dealt.up, null, calm.matches);
    else if (mode === 'title' || mode === 'mission' || !Z.game.state) drawMenu(dt);
    else Z.game.render(calm.matches);
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (mode === 'fly') {
      Z.game.update(dt, readInput());
      if (Z.game.state) Z.ui.hud(Z.game.state);
    }
    draw(dt);
  }

  for (const kind of ['effects', 'music']) Z.sound.turn(kind, save[kind]);
  Z.ui.drawToggles();
  go('title');
  requestAnimationFrame(frame);
})();
