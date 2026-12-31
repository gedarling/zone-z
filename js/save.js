// Saved progress: loading it, bringing older saves up to date, and writing it.
'use strict';

Z.save = (() => {
  const KEY = 'zone-z-save';
  // upgrades: level of each step. picks: the chosen side of each fork.
  // endless: { score, sector, distance, time, bosses, rebuys, deep, solo }: the best score, the
  // longest run, the deepest sector, and the deepest reached without buying back in. These can
  // be from different flights.
  const fresh = () => ({ version: 7, credits: 0, upgrades: {}, picks: {}, unlocked: 1, earned: {}, endless: null, effects: true, music: true, autofire: true });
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
        for (const k of ['score', 'sector', 'distance', 'time', 'bosses', 'rebuys', 'deep', 'solo']) data.endless[k] = whole(saved.endless[k], 1e12);
        if (!(saved.version >= 7)) { // only had the longest run
          data.endless.deep = data.endless.sector;
          data.endless.solo = data.endless.rebuys ? 0 : data.endless.sector;
        }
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

