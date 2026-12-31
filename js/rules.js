// The rules a flight goes by, as plain sums: no flight state, no drawing, no chance.
// js/game.js applies them, and tests/suites/unit.js checks them.
//
// `up` gives the level of an upgrade by its id, and 0 for one you don't have.
'use strict';

Z.rules = {
  // ---- The plane -------------------------------------------------------------
  armor: up => 100 + 25 * up('armor'),
  shield: up => 40 + 20 * up('shield'),
  recharge: up => 7 + 3 * Math.floor(up('shield') / 2), // shield a second
  speed: (up, wide) => (15 + 4 * (wide - 1)) * (1 + 0.12 * up('engine')),
  impact: up => [1, 0.75, 0.55, 0.4][up('plating')], // what is left of the damage from hitting things
  magnet: (up, wide) => [3.4, 7, 14][up('magnet')] * (0.6 + 0.4 * wide),
  pay: (up, credits) => Math.round(credits * (1 + 0.1 * up('contract'))),
  guard: up => 1 / (1 + 0.05 * up('guard')), // what is left of any damage
  luck: (up, chance) => chance * (1 + 0.25 * up('beacon')), // towards the next power-up

  // ---- Its weapons -----------------------------------------------------------
  // `boost` is the cannon boosts picked up in flight. Up to 3 they give better guns.
  // Endless hands out more, and each of those only adds damage.
  FULL_BOOST: 3,
  fireRate: up => 1 + 0.1 * up('rapid'),
  pierced: (up, damage) => damage * (1 + 0.05 * up('pierce')),
  might: up => 1 + 0.05 * up('might'), // on all the damage you do
  focus: up => 1 + 0.5 * up('focus'), // on the laser's
  payload: up => 1 + 0.25 * up('payload'), // on a bomb's. Less, because bombs also clear bullets
  flame: up => 0.15 * up('flame'), // the share of a round's damage that it does again as fire
  FADE: 1.2, // the share of a fire that burns off in a second
  shock: (up, info, level) => Z.SHOCK.damage[up('shock')] * (level.tough || 1) * (info.boss || info.part ? Z.SHOCK.boss : 1),
  cannon(up, boost) {
    const row = Z.CANNON[Math.min(8, 1 + up('cannon') + Math.min(this.FULL_BOOST, boost))], extra = 1 + 0.06 * Math.max(0, boost - this.FULL_BOOST);
    return row.map(([x, angle, damage]) => [x, angle, damage * extra]);
  },

  // ---- Bombs -----------------------------------------------------------------
  // In endless the bomb bay is for carrying more, and a boss gives back two at most.
  bombs: up => 2 + up('bomb'), // at the start
  bombRoom: (up, endless) => endless ? 4 + up('bomb') : 6,
  bombsBack: up => up('bomb') ? 2 : 1,
  bombDamage(big, endless) {
    const B = Z.BOMB;
    if (!big) return { boss: B.boss, rest: B.rest };
    return endless ? { boss: B.endlessBoss, rest: B.endlessRest } : { boss: B.superBoss, rest: B.superRest };
  },

  // ---- Spending credits, in endless ------------------------------------------
  // `n` is the sector. One pays about 6,000 to 10,000, so if you save up, the first way back in
  // comes within reach around sector 6, and a second one not until the late teens.
  prices: {
    round: x => Math.round(x / 50) * 50,
    redeal(n, times) { return this.round((1000 + 250 * n) * 2 ** times); }, // times: since the last boss
    repair(n, armor) { return Math.max(50, this.round((500 + 100 * n) * armor / 25)); },
    bomb(n) { return this.round(1500 + 250 * n); },
    buyBack(n, times) { return this.round((18000 + 2000 * n) * 2 ** times); }, // times: in the whole run
  },
  REPAIR: 25, // the most armor sold at once

  // ---- Enemies ---------------------------------------------------------------
  // Endless sets `heft`, `tough` and `sting` for its sectors. Zones go by their tier.
  health: (info, level) => info.hp * (info.boss || info.part ? level.heft || 1 : level.tough || 1 + 0.5 * level.tier),
  bulletDamage: (level, wide) => 12 * (1 + 0.2 * Math.min(level.tier, 10)) * (level.sting || 1) / (0.7 + 0.3 * wide),

  // How strong endless is at sector n. Enemy health has to stay in step with what the cards
  // and boosts add. They add up faster from about sector 13. By the late twenties most are
  // fitted and stat cards take over, which add less, so enemies get ahead and every run ends.
  tough: n => 1 + 0.28 * (n - 1) + 0.022 * Math.max(0, n - 13) ** 2 + 0.06 * Math.max(0, n - 26) ** 2, // everything but bosses
  // The health of a whole made-up boss. The zones' own are brought most of the way to it.
  bossHealth: n => 3000 * (1 + 0.4 * (n - 1)) ** 0.7 * Z.rules.tough(n) / (1 + 0.28 * (n - 1)),
  sting: n => 1 + 0.03 * Math.max(0, n - 11), // bullet damage, once the tier no longer adds to it

  // The chance that a group with a bigger aircraft in it is led by an elite.
  elites: n => n < Z.ELITE.from ? 0 : Math.min(0.35, 0.15 + 0.01 * (n - Z.ELITE.from)),

  // How likely each power-up is to be the next one, given the plane `p`.
  odds: (p, room) => ({
    power: p.power < Z.rules.FULL_BOOST ? 3 : 0, // past that, endless only gives them out as gifts
    repair: p.armor < p.maxArmor * 0.5 ? 4 : p.armor < p.maxArmor ? 1.5 : 0,
    shield: 1.2, bomb: p.bombs < room - 1 ? 1 : 0, drones: p.drones > 0 ? 0 : 1.2,
  }),
};
