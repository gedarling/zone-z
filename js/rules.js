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
  luck: (up, chance) => chance * (1 + 0.25 * up('beacon')), // towards the next power-up

  // ---- Its weapons -----------------------------------------------------------
  // `boost` is the cannon boosts picked up in flight. Up to 3 they give better guns.
  // Endless hands out more, and each of those only adds damage.
  FULL_BOOST: 3,
  fireRate: up => 1 + 0.1 * up('rapid'),
  pierced: (up, damage) => damage * (1 + 0.05 * up('pierce')),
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

  // ---- Enemies ---------------------------------------------------------------
  // Endless sets `heft` and `tough` for its sectors. Zones go by their tier.
  health: (info, level) => info.hp * (info.boss || info.part ? level.heft || 1 : level.tough || 1 + 0.5 * level.tier),
  bulletDamage: (tier, wide) => 12 * (1 + 0.2 * Math.min(tier, 10)) / (0.7 + 0.3 * wide),

  // How likely each power-up is to be the next one, given the plane `p`.
  odds: (p, room) => ({
    power: p.power < Z.rules.FULL_BOOST ? 3 : 0, // past that, endless only gives them out as gifts
    repair: p.armor < p.maxArmor * 0.5 ? 4 : p.armor < p.maxArmor ? 1.5 : 0,
    shield: 1.2, bomb: p.bombs < room - 1 ? 1 : 0, drones: p.drones > 0 ? 0 : 1.2,
  }),
};
