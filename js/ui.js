// Saved progress, menus and the in-flight display.
'use strict';

Z.save = (() => {
  const KEY = 'zone-z-save';
  const fresh = () => ({ credits: 0, upgrades: {}, unlocked: 1, earned: {}, sound: true, autofire: true });
  let data = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === 'object') {
      const whole = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
      data.credits = whole(saved.credits, 9999999);
      data.unlocked = Math.max(1, whole(saved.unlocked, Z.LEVELS.length));
      for (const u of Z.UPGRADES) data.upgrades[u.id] = whole(saved.upgrades?.[u.id], u.costs.length);
      if (saved.earned && typeof saved.earned === 'object') data.earned = saved.earned;
      data.sound = saved.sound !== false;
      data.autofire = saved.autofire !== false;
    }
  } catch { /* no save, or storage is blocked: play without one */ }
  return {
    data,
    write() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage blocked */ } },
    started: () => data.credits > 0 || data.unlocked > 1 || Object.values(data.upgrades).some(Boolean) || Object.keys(data.earned).length > 0,
    // Back to a new game. Settings are kept, and `data` stays the same object because others hold on to it.
    reset() {
      const { sound, autofire } = data;
      Object.assign(data, fresh(), { sound, autofire });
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
  const SCREENS = ['title', 'hangar', 'paused', 'result', 'reset', 'nogl'];
  let zone = Math.min(save.unlocked, Z.LEVELS.length) - 1;

  // Show one screen (or none, in flight) and put focus on its main button.
  function show(name) {
    for (const s of SCREENS) $(s).hidden = s !== name;
    $('hud').hidden = !(name === null || name === 'paused');
    if (name === 'hangar') drawHangar();
    if (name === 'title') $('reset-open').hidden = !Z.save.started();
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

  // ---- Hangar --------------------------------------------------------------
  function drawHangar() {
    $('wallet').textContent = money(save.credits);
    $('zones').replaceChildren(...Z.LEVELS.map((L, i) => {
      const locked = i >= save.unlocked;
      const b = el('button');
      b.type = 'button';
      b.disabled = locked;
      b.setAttribute('aria-pressed', i === zone);
      b.append(el('span', '', L.name), el('span', '', locked ? 'Locked' : save.earned[i + 'clear'] ? 'Cleared' : ''));
      b.onclick = () => { zone = i; Z.sound.play('click'); drawHangar(); $('zones').children[i].focus(); };
      return b;
    }));

    const list = el('ul');
    for (const o of objectives(zone)) {
      const li = el('li');
      li.append(el('span', '', o.label), el('span', 'num', money(o.pays)));
      list.append(li);
    }
    $('brief').replaceChildren(el('p', '', Z.LEVELS[zone].brief), list);

    $('shop').replaceChildren(...Z.UPGRADES.map(u => {
      const level = save.upgrades[u.id] || 0, max = level >= u.costs.length, cost = u.costs[level];
      const li = el('li'), name = el('span', 'name', u.name), pips = el('span', 'pips');
      pips.setAttribute('role', 'img');
      pips.setAttribute('aria-label', `level ${level} of ${u.costs.length}`);
      u.costs.forEach((_, i) => pips.append(el('i', i < level ? 'on' : '')));
      name.append(pips);
      const b = el('button', 'num', max ? 'Full' : money(cost));
      const can = !max && save.credits >= cost;
      b.type = 'button';
      b.setAttribute('aria-disabled', !can);
      b.setAttribute('aria-label', max ? `${u.name} fully upgraded` : `Buy ${u.name} for ${money(cost)} credits${can ? '' : ', not enough credits'}`);
      b.onclick = () => {
        if (!can) return;
        save.credits -= cost;
        save.upgrades[u.id] = level + 1;
        Z.save.write();
        Z.sound.play('buy');
        drawHangar();
        $('shop').querySelector(`[data-id=${u.id}] button`).focus();
      };
      li.dataset.id = u.id;
      li.append(name, el('span', 'note', max ? 'Fully upgraded' : u.notes[level]), b);
      return li;
    }));
    $('launch').textContent = 'Launch';
  }

  function reset() {
    Z.save.reset();
    zone = 0;
  }

  // ---- Results -------------------------------------------------------------
  function settle(r) {
    let total = r.credits;
    const rows = [['Kills and salvage', r.credits, true]];
    if (r.won) {
      for (const o of objectives(r.index)) {
        const met = o.met(r);
        if (met) { total += o.pays; save.earned[o.key] = true; }
        rows.push([o.label, met ? o.pays : 0, met]);
      }
      save.unlocked = Math.max(save.unlocked, Math.min(Z.LEVELS.length, r.index + 2));
      zone = Math.min(r.index + 1, Z.LEVELS.length - 1);
    } else zone = r.index;
    save.credits += total;
    Z.save.write();

    const L = Z.LEVELS[r.index], last = r.index === Z.LEVELS.length - 1;
    $('result-title').textContent = r.won ? (last ? 'Zone Z has fallen' : `${L.name} cleared`) : 'Shot down';
    $('result-text').textContent = r.won
      ? (last ? 'The fortress is gone. Every zone is open to fly again.' : `${Z.LEVELS[r.index + 1].name} is open.`)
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
    set('armor', Math.round(p.armor / p.maxArmor * 100) / 100, v => { width('armor')(v); document.querySelector('.armor').classList.toggle('low', v < 0.3); });
    set('credits', S.credits, v => { $('credits').textContent = money(v); });
    const T = S.level.target, noun = { depot: 'Depots', transport: 'Supply planes', generator: 'Generators' }[T.kind];
    set('target', `${noun} ${Math.min(S.targets, T.need)} of ${T.need}`, v => { $('target').textContent = v; });
    set('bombs', p.bombs, v => {
      $('bombs').textContent = v;
      $('bomb').classList.toggle('empty', !v);
      $('bomb').setAttribute('aria-label', `Drop bomb, ${v} left`);
    });
    set('low', p.low, v => {
      $('dive').classList.toggle('low', v);
      $('dive').setAttribute('aria-label', v ? 'Flying low, hitting ground targets. Climb' : 'Flying high, hitting aircraft. Dive');
    });
    set('extras', p.power ? `Cannon boost +${p.power}` : '', v => { $('extras').textContent = v; });
    const boss = S.phase === 'boss' && S.boss;
    set('boss', boss ? S.boss.info.boss : '', v => { $('bossbar').hidden = !v; $('bossname').textContent = v; });
    if (boss) {
      const parts = S.enemies.filter(e => e === S.boss || e.type === 'arm');
      const full = S.boss.maxHp + (S.boss.type === 'leviathan' ? 4 * Z.ENEMIES.arm.hp : 0);
      set('bosshp', Math.max(0, Math.round(parts.reduce((s, e) => s + e.hp, 0) / full * 200) / 200), width('bosshp'));
    }
  }

  function drawToggles() {
    for (const b of document.querySelectorAll('[data-toggle]')) {
      const k = b.dataset.toggle;
      b.textContent = `${k === 'sound' ? 'Sound' : 'Auto-fire'}: ${save[k] ? 'on' : 'off'}`;
    }
  }

  return { $, show, reset, settle, banner, toast, hud, drawToggles, get zone() { return zone; } };
})();
