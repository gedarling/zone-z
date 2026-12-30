// Saved progress, menus and the in-flight display.
'use strict';

Z.save = (() => {
  const KEY = 'zone-z-save';
  // upgrades: level of each step. picks: the chosen side of each fork.
  // endless: { score, sector, distance, time, bosses }, the best score and the longest run,
  // which can be from different flights.
  const fresh = () => ({ version: 6, credits: 0, upgrades: {}, picks: {}, unlocked: 1, earned: {}, endless: null, effects: true, music: true, autofire: true });
  let data = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === 'object') {
      const whole = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
      if (!saved.version && saved.upgrades) convert(saved, whole);
      if (!(saved.version >= 3)) makeRoom(saved, 2); // Emerald Basin
      if (!(saved.version >= 4)) makeRoom(saved, 3); // Midnight Mile
      if (!(saved.version >= 5)) makeRoom(saved, 2); // Breakwater
      if (!(saved.version >= 6)) makeRoom(saved, 4); // Cloudbreak
      data.credits = whole(saved.credits, 9999999);
      data.unlocked = Math.max(1, whole(saved.unlocked, Z.LEVELS.length));
      for (const u of Z.UPGRADES) {
        data.upgrades[u.id] = whole(saved.upgrades?.[u.id], u.costs.length);
        if (u.options?.some(o => o.id === saved.picks?.[u.id])) data.picks[u.id] = saved.picks[u.id];
      }
      if (saved.earned && typeof saved.earned === 'object') data.earned = saved.earned;
      if (saved.endless && typeof saved.endless === 'object') {
        data.endless = {};
        for (const k of ['score', 'sector', 'distance', 'time', 'bosses']) data.endless[k] = whole(saved.endless[k], 1e12);
      }
      // Older saves have one switch for all sound.
      for (const k of ['effects', 'music']) data[k] = (saved[k] ?? saved.sound) !== false;
      data.autofire = saved.autofire !== false;
    }
  } catch { /* no save, or storage is blocked: play without one */ }
  // A zone was added at this place in the list, moving the later ones along by one.
  function makeRoom(old, at) {
    if (Number(old.unlocked) > at) old.unlocked = Number(old.unlocked) + 1;
    if (old.earned && typeof old.earned === 'object') old.earned = Object.fromEntries(Object.entries(old.earned).map(([k, v]) => [Number(k[0]) >= at ? Number(k[0]) + 1 + k.slice(1) : k, v]));
  }
  // The first version sold gun and missile drones separately. Keep the better pair
  // and pay back what the other one cost.
  function convert(old, whole) {
    const prices = { wing: [1800, 3600, 5800], missile: [2200, 4200, 6800] };
    const wing = whole(old.upgrades.wing, 3), missile = whole(old.upgrades.missile, 3);
    const [keep, drop] = missile > wing ? ['missile', 'wing'] : ['wing', 'missile'];
    old.upgrades.drones = Math.max(wing, missile);
    old.picks = { drones: keep };
    old.credits = whole(old.credits, 9999999) + prices[drop].slice(0, Math.min(wing, missile)).reduce((a, b) => a + b, 0);
  }
  return {
    data,
    write() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage blocked */ } },
    // The level of everything that is switched on, by name.
    loadout() {
      const out = {};
      for (const u of Z.UPGRADES) out[u.options ? data.picks[u.id] || u.options[0].id : u.id] = data.upgrades[u.id] || 0;
      return out;
    },
    started: () => data.credits > 0 || data.unlocked > 1 || Object.values(data.upgrades).some(Boolean) || Object.keys(data.earned).length > 0,
    // Back to a new game. Settings are kept, and `data` stays the same object because others hold on to it.
    reset() {
      const { effects, music, autofire } = data;
      Object.assign(data, fresh(), { effects, music, autofire });
      this.write();
    },
  };
})();

Z.ui = (() => {
  const $ = id => document.getElementById(id);
  const save = Z.save.data;
  const money = n => Math.round(n).toLocaleString('en-US');
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const SCREENS = ['title', 'hangar', 'mission', 'cards', 'paused', 'result', 'reset', 'nogl'];
  const ENDLESS = Z.LEVELS.length; // its place in the mission list, after the zones
  let zone = Math.min(save.unlocked, Z.LEVELS.length) - 1;

  // Show one screen (or none, in flight) and put focus on its main button.
  function show(name) {
    for (const s of SCREENS) $(s).hidden = s !== name;
    $('hud').hidden = !(name === null || name === 'paused');
    if (name === 'hangar') drawHangar();
    if (name === 'mission') drawMissions();
    if (name === 'title') { $('reset-open').hidden = !Z.save.started(); drawRecords(); }
    if (name) {
      $(name).scrollTop = 0;
      $(name).querySelector('.primary')?.focus({ preventScroll: true });
    } else if (document.activeElement) document.activeElement.blur();
  }

  // ---- Rewards -------------------------------------------------------------
  // The first time each objective is met it pays in full; repeats pay 40%.
  function objectives(index) {
    const L = Z.LEVELS[index];
    return [
      { id: 'clear', label: 'Clear the zone', reward: L.reward, met: r => r.won },
      { id: 'target', label: L.target.label, reward: L.target.reward, met: r => r.won && r.targets >= L.target.need },
      { id: 'kills', label: 'Destroy 60% of enemies', reward: L.reward * 0.4, met: r => r.won && r.killed >= r.spawned * 0.6 },
      { id: 'clean', label: 'Never touch the rock', reward: L.reward * 0.3, met: r => r.won && r.rockHits === 0 },
    ].map(o => {
      const key = index + o.id;
      return { ...o, key, pays: Math.round(o.reward * (save.earned[key] ? 0.4 : 1)) };
    });
  }

  // ---- Missions ------------------------------------------------------------
  function drawMissions() {
    $('zones').replaceChildren(...[...Z.LEVELS, { name: 'Endless' }].map((L, i) => {
      const endless = i === ENDLESS, locked = endless ? !Z.endless.open() : i >= save.unlocked;
      const b = el('button');
      b.type = 'button';
      b.disabled = locked;
      b.setAttribute('aria-pressed', i === zone);
      b.append(el('span', '', L.name), el('span', '', locked ? (endless ? 'Clear every zone' : 'Locked') : endless ? (save.endless ? `Best ${money(save.endless.score)}` : '') : save.earned[i + 'clear'] ? 'Cleared' : ''));
      b.onclick = () => { zone = i; Z.sound.play('click'); drawMissions(); $('zones').children[i].focus(); };
      return b;
    }));
    if (zone === ENDLESS) {
      const list = el('ul');
      for (const [label, value] of longest() || []) list.append(row(label, value));
      $('brief').replaceChildren(el('p', '', 'Sector after sector, each with a boss at the end, until you are shot down. You start with a basic plane, not your own, and pick an upgrade after every boss. Points are worth more the deeper you get.'), ...(save.endless ? [el('h3', '', 'Longest run'), list] : []));
      return;
    }
    const list = el('ul');
    for (const o of objectives(zone)) {
      const li = el('li');
      li.append(el('span', '', o.label), el('span', 'num', money(o.pays)));
      list.append(li);
    }
    $('brief').replaceChildren(el('p', '', Z.LEVELS[zone].brief), list);
  }

  // ---- Endless records -----------------------------------------------------
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const row = (label, value, cls = '') => {
    const li = el('li', cls);
    li.append(el('span', '', label), el('span', 'num', value));
    return li;
  };
  const longest = (r = save.endless) => r && [['Sector reached', r.sector], ['Distance', `${money(Z.endless.km(r.distance))} km`], ['Time', clock(r.time)], ['Bosses beaten', r.bosses]];
  function drawRecords() {
    const r = save.endless;
    $('records').hidden = !r;
    if (!r) return;
    $('record-score').textContent = money(r.score);
    $('record-run').textContent = `Sector ${r.sector}, ${money(Z.endless.km(r.distance))} km, ${clock(r.time)}, ${r.bosses} ${r.bosses === 1 ? 'boss' : 'bosses'}`;
  }

  // Three upgrade cards. The first deal comes before launch, the rest between sectors.
  let choices = null;
  function deal(run, text, chosen) {
    const { big, cards } = Z.endless.deal(run), first = !run.bosses, shownAt = performance.now();
    $('cards-back').hidden = !first;
    $('cards-title').textContent = first ? 'Choose an upgrade' : big ? 'Choose a big upgrade' : `Sector ${run.sector} cleared`;
    $('cards-text').textContent = text;
    $('deck').replaceChildren(...cards.map(c => {
      const b = el('button', 'card'), pips = el('span', 'pips');
      b.type = 'button';
      for (let i = 0; i < c.most; i++) pips.append(el('i', i < c.from ? 'on' : i < c.level ? 'new' : ''));
      b.append(el('span', 'kind', c.group), el('strong', '', c.name), pips, el('span', 'note', c.note));
      b.onclick = () => {
        if (!choices || performance.now() - shownAt < 450) return; // a tap meant for the flight must not pick one
        choices = null;
        Z.sound.play('buy');
        chosen(c);
      };
      return b;
    }));
    const have = parts.filter(p => run.up[p.id]).map(p => `${p.name} ${run.up[p.id]}`);
    if (run.up.twin) have.push('Twin laser');
    if (run.up.superBomb) have.push('Super bombs');
    $('fitted').textContent = have.length ? `Fitted: ${have.join(', ')}` : '';
    choices = [...$('deck').children];
    choices[0].focus({ preventScroll: true });
  }
  function cardKey(code) {
    const step = { ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 }[code], n = Number(/^(?:Digit|Numpad)([1-3])$/.exec(code)?.[1]);
    if (step) choices[(choices.indexOf(document.activeElement) + step + choices.length) % choices.length].focus();
    else if (n) choices[n - 1]?.click();
  }

  // The end of an endless run.
  function settleRun({ run, time, credits, down }) {
    const old = save.endless, score = Math.floor(run.score), now = { sector: run.sector, distance: Math.round(run.distance), time: Math.round(time), bosses: run.bosses };
    const best = score > 0 && score > (old?.score || 0), far = now.distance > (old?.distance || 0);
    save.endless = { ...(far || !old ? now : old), score: best ? score : old?.score || 0 };
    save.credits += credits;
    Z.save.write();
    $('result-title').textContent = `${down ? 'Shot down' : 'Run ended'} in sector ${run.sector}`;
    $('result-text').textContent = best && far ? 'Your best score and your longest run.' : best ? 'Your best score.' : far ? 'Your longest run.' : `Your best score is ${money(old.score)}.`;
    $('ledger').replaceChildren(row('Score', money(score), 'top'), ...longest(now).slice(1).map(([label, value]) => row(label, value)), row('Kills', money(run.kills)));
    $('result-total').textContent = money(credits);
    $('result-earned').textContent = 'Credits earned';
    show('result');
  }

  // ---- Hangar --------------------------------------------------------------
  let chosen = 'cannon'; // the upgrade shown in the detail strip
  // Every buyable thing, with its step and tree. The sides of a fork count separately.
  const parts = Z.TREES.flatMap(tree => tree.steps.flatMap((step, i) => (step.options || [step]).map(o => ({ id: o.id, name: o.name, notes: o.notes, step, tree, before: tree.steps[i - 1] }))));
  const partOf = id => parts.find(p => p.id === id);
  const levelOf = step => save.upgrades[step.id] || 0;
  const isOpen = p => !p.before || levelOf(p.step) > 0 || levelOf(p.before) > 0;
  // At level 0 nothing on a fork is chosen yet.
  const isActive = p => levelOf(p.step) > 0 && (!p.step.options || (save.picks[p.step.id] || p.step.options[0].id) === p.id);
  const nameOf = step => step.options ? step.options.map(o => o.name).join(' or ') : step.name;

  function drawHangar(focus) {
    $('wallet').textContent = money(save.credits);
    const tab = partOf(chosen).tree.id;
    $('tabs').replaceChildren(...Z.TREES.map(tree => {
      const b = el('button', '', tree.name);
      b.type = 'button';
      b.setAttribute('aria-pressed', tree.id === tab);
      b.onclick = () => { chosen = parts.find(p => p.tree === tree).id; Z.sound.play('click'); drawHangar(); $('tabs').querySelector('[aria-pressed=true]').focus(); };
      return b;
    }));
    $('trees').replaceChildren(...Z.TREES.map(tree => {
      const box = el('div', `panel tree${tree.id === tab ? ' current' : ''}`);
      box.append(el('h3', '', tree.name));
      for (const step of tree.steps) {
        const mine = parts.filter(p => p.step === step), row = el('div', `step${step.options ? ' fork' : ''}${isOpen(mine[0]) ? ' open' : ''}${levelOf(step) ? ' owned' : ''}`);
        row.append(...mine.map(drawPart));
        if (step.options) row.append(el('span', 'or', 'or'));
        box.append(row);
      }
      return box;
    }));
    drawDetail();
    if (focus) $('trees').querySelector(`[data-id=${focus}]`).focus();
  }

  function drawPart(p) {
    const level = levelOf(p.step), cost = p.step.costs[level], open = isOpen(p), active = isActive(p);
    const lit = active || !level, pips = el('span', 'pips');
    p.step.costs.forEach((_, i) => pips.append(el('i', active && i < level ? 'on' : '')));
    const can = open && lit && cost !== undefined && save.credits >= cost;
    const b = el('button', `part${open ? '' : ' locked'}${active ? ' active' : ''}${lit ? '' : ' unused'}${can ? ' can' : ''}`);
    b.type = 'button';
    b.dataset.id = p.id;
    b.setAttribute('aria-pressed', p.id === chosen);
    b.setAttribute('aria-label', `${p.name}, ${!open ? 'locked' : !lit ? 'not equipped' : `level ${level} of ${p.step.costs.length}`}${can ? ', can afford' : ''}`);
    b.append(el('span', '', p.name), pips);
    b.onclick = () => { chosen = p.id; Z.sound.play('click'); drawHangar(p.id); };
    return b;
  }

  function drawDetail() {
    const p = partOf(chosen), { step } = p, level = levelOf(step), cost = step.costs[level], active = isActive(p);
    const swap = level > 0 && !active, max = cost === undefined;
    $('detail-name').textContent = p.name;
    $('detail-level').textContent = level ? `Level ${level} of ${step.costs.length}` : '';
    const lines = [];
    if (swap) lines.push(p.notes[level - 1]);
    else {
      if (level) lines.push(`Now: ${p.notes[level - 1]}`);
      if (!max) lines.push(level ? `Next: ${p.notes[level]}` : p.notes[0]);
    }
    if (step.options && !active) lines.push(swap ? 'Keeps the same level.' : 'Equip one side of a fork. Swapping is free.');
    $('detail-text').replaceChildren(...lines.map(t => el('span', '', t)));
    const b = $('buy'), can = swap || (isOpen(p) && !max && save.credits >= cost);
    b.textContent = swap ? 'Swap to this' : max ? 'Fully upgraded' : !isOpen(p) ? `Needs ${nameOf(p.before)}` : can ? `Buy for ${money(cost)}` : `${money(cost)} credits`;
    b.setAttribute('aria-disabled', !can);
    b.onclick = () => {
      if (!can) return;
      if (!swap) { save.credits -= cost; save.upgrades[step.id] = level + 1; }
      if (step.options) save.picks[step.id] = p.id;
      Z.save.write();
      Z.sound.play('buy');
      drawHangar();
      b.focus();
    };
  }

  function reset() {
    Z.save.reset();
    zone = 0;
    chosen = 'cannon';
  }

  // ---- Results -------------------------------------------------------------
  function settle(r) {
    if (r.run) { settleRun(r); return; }
    $('result-earned').textContent = 'Earned';
    const early = !Z.endless.open();
    const L = r.level, index = Z.LEVELS.indexOf(L), last = index === Z.LEVELS.length - 1;
    let total = r.credits;
    const rows = [['Kills and salvage', r.credits, true]];
    if (r.won) {
      for (const o of objectives(index)) {
        const met = o.met(r);
        if (met) { total += o.pays; save.earned[o.key] = true; }
        rows.push([o.label, met ? o.pays : 0, met]);
      }
      save.unlocked = Math.max(save.unlocked, Math.min(Z.LEVELS.length, index + 2));
      zone = Math.min(index + 1, Z.LEVELS.length - 1);
    } else zone = index;
    save.credits += total;
    Z.save.write();

    $('result-title').textContent = r.won ? (last ? 'Zone Z has fallen' : `${L.name} cleared`) : 'Shot down';
    $('result-text').textContent = r.won
      ? (last ? `The fortress is gone. ${early && Z.endless.open() ? 'Endless is open: see how far you can get.' : 'Every zone is open to fly again.'}` : `${Z.LEVELS[index + 1].name} is open.`)
      : 'You keep what you earned. Upgrade and go again.';
    $('ledger').replaceChildren(...rows.map(([label, amount, met]) => {
      const li = el('li', met ? '' : 'missed');
      li.append(el('span', '', label), el('span', 'num', met ? money(amount) : 'Missed'));
      return li;
    }));
    $('result-total').textContent = money(total);
    show('result');
  }

  // ---- In flight -----------------------------------------------------------
  let bannerTimer = 0, toastTimer = 0;
  function banner(title, text) {
    $('banner').firstElementChild.textContent = title;
    $('banner').lastElementChild.textContent = text;
    $('banner').classList.add('on');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 2600);
  }
  function toast(text, time = 1500) {
    $('toast').textContent = text;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), time);
  }

  // Only touch the page when a value really changed.
  const shown = {};
  const set = (key, value, apply) => { if (shown[key] !== value) { shown[key] = value; apply(value); } };
  const width = id => v => { $(id).style.transform = `scaleX(${v})`; };
  function hud(S) {
    const p = S.player;
    set('shield', Math.min(1, Math.round(p.shield / p.maxShield * 100) / 100), width('shield'));
    // An overcharge is what the shield holds past full. It shows as a gold bar and a number.
    set('over', Math.max(0, Math.ceil(p.shield - p.maxShield)), v => { document.querySelector('.shield').classList.toggle('over', v > 0); document.querySelector('.shield span').textContent = v ? `Shield +${v}` : 'Shield'; });
    set('armor', Math.round(p.armor / p.maxArmor * 100) / 100, v => { width('armor')(v); document.querySelector('.armor').classList.toggle('low', v < 0.3); });
    const { run } = S, T = S.level.target;
    set('credits', run ? Math.floor(run.score) : S.credits, v => { $('credits').textContent = money(v); });
    set('fade', !!run && S.phase === 'won' && S.phaseTime > 2.8, v => { $('fade').classList.toggle('on', v); }); // cleared by fadeIn
    const noun = T && { depot: 'Depots', transport: 'Supply planes', freighter: 'Supply ships', relay: 'Relays', raider: 'Raiders', searchlight: 'Searchlights', generator: 'Generators' }[T.kind];
    set('target', run ? `Sector ${run.sector}, points x${run.sector}` : `${noun} ${Math.min(S.targets, T.need)} of ${T.need}`, v => { $('target').textContent = v; });
    set('bombs', p.bombs, v => {
      $('bombs').textContent = v;
      $('bomb').classList.toggle('empty', !v);
      $('bomb').setAttribute('aria-label', `Drop bomb, ${v} left`);
    });
    const recharge = Z.LASER.recharge[S.up('laser')];
    set('hasLaser', recharge > 0, v => { $('laser').hidden = !v; });
    if (recharge) {
      set('laserFill', Math.round((1 - p.laser / recharge) * 60) / 60, v => { $('laser').style.setProperty('--ready', v); });
      set('laserWait', Math.ceil(p.laser), v => {
        $('laser-wait').textContent = v || '';
        $('laser').classList.toggle('empty', v > 0);
      });
      set('laserReady', p.laser <= 0, v => { $('laser').setAttribute('aria-label', v ? 'Fire laser' : 'Laser recharging'); });
    }
    set('low', p.low, v => {
      $('dive').classList.toggle('low', v);
      $('dive').setAttribute('aria-label', v ? 'Flying low, hitting ground targets. Climb' : 'Flying high, hitting aircraft. Dive');
    });
    set('extras', [p.power && `Cannon boost +${p.power}`, p.twin && 'Twin laser', p.superBomb && 'Super bombs'].filter(Boolean).join(', '), v => { $('extras').textContent = v; });
    const boss = S.phase === 'boss' && S.boss;
    set('boss', boss ? S.boss.info.boss : '', v => { $('bossbar').hidden = !v; $('bossname').textContent = v; });
    if (boss) {
      const parts = S.enemies.filter(e => e.info.boss || e.info.part);
      set('bosshp', Math.max(0, Math.round(parts.reduce((s, e) => s + e.hp, 0) / S.bossHp * 200) / 200), width('bosshp'));
    }
  }

  function drawToggles() {
    for (const b of document.querySelectorAll('[data-toggle]')) {
      const k = b.dataset.toggle;
      b.textContent = `${{ effects: 'Effects', music: 'Music', autofire: 'Auto-fire' }[k]}: ${save[k] ? 'on' : 'off'}`;
    }
  }

  return { $, ENDLESS, show, deal, cardKey, reset, settle, banner, toast, hud, drawToggles, get zone() { return zone; }, get chosen() { return partOf(chosen).step.id; } };
})();
