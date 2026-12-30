// Tiled ground with solid blocks standing on it.
//
// There are two heights that matter: the ground, which you fly over, and the tops
// of the blocks at flight height (z = 0), which you can't. The land is a grid of
// square cells, each four tiles. Outside corners of a block are cut at 45 degrees.
//
// The ground has its own relief: terraces, ramps and water. It is all well below low
// flight, so it is only there to look at and for tanks to drive over.
//
// The camera sees flight height 1:1, so a block's bright rim is its exact collision
// edge. The ground is further away, so it scrolls slower.
'use strict';

Z.hash = (a, b = 0, c = 0) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// What gives each zone its character. `grain` is how wide and long the blocks run.
Z.THEMES = {
  // Long walls with stepped shoulders, a river, and roads that bridge it.
  canyon: { grain: [10, 40], road: 17, river: true, benches: true },
  // Ice floes and scattered bergs on open sea.
  floes: { grain: [9, 10], sea: true },
  // Thick trees and old ruins along a river, with stone causeways over it.
  jungle: { grain: [12, 17], road: 23, river: true, benches: true, trees: true },
  // Towers on a street grid, with lit windows that can go dark.
  city: { city: true },
  // Mostly open water, with a few rigs, moored carriers, islands and causeways.
  harbor: { harbor: true, road: 31 },
  // A sea of cloud with gaps in it. Now and then a mountain top or a sky fortress comes through.
  clouds: { clouds: true },
  // Bunkers, canals and a runway, the same on both sides.
  fortress: { mirror: true },
};

Z.makeTerrain = level => {
  const { palette: P, seed } = level, theme = Z.THEMES[level.theme];
  const FW = Z.FIELD_W;
  const GROUND = -10, WATER = -12, TERRACE = -7.6, SEA = WATER + 0.8; // SEA is the top of a swell, where ships float
  const TILE = 2, CELL = TILE * 2, CHUNK = 10; // CHUNK is in tiles
  const EDGE = Math.max(60, Z.gl.view.halfW * 1.3 + 6); // how far to each side the ground is drawn
  const rnd = (a, b, c = 0) => Z.hash(a, b, seed * 97 + c);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const keyOf = (i, j) => i * 65536 + j;
  const memo = make => {
    const known = new Map();
    return (i, j) => {
      const key = keyOf(i, j);
      let v = known.get(key);
      if (v === undefined) known.set(key, v = make(i, j));
      return v;
    };
  };

  function noise(x, y, k) {
    const i = Math.floor(x), j = Math.floor(y);
    let u = x - i, v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = rnd(i, j, k), b = rnd(i + 1, j, k), c = rnd(i, j + 1, k), d = rnd(i + 1, j + 1, k);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  // ---- The lie of the land -------------------------------------------------
  // level.land is [distance, density 0-1] keyframes.
  function density(Y) {
    const L = level.land;
    for (let i = 1; i < L.length; i++) if (Y < L[i][0]) {
      const t = clamp((Y - L[i - 1][0]) / (L[i][0] - L[i - 1][0]), 0, 1);
      return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t;
    }
    return L[L.length - 1][1];
  }
  // Winding routes that are always kept clear: one on a narrow field, two on a
  // wide one, so blocks fork the way instead of funnelling it.
  const routeCount = FW >= 16 || theme.mirror ? 2 : 1;
  const ease = t => t * t * (3 - 2 * t);
  function route(k, Y) {
    if (theme.mirror) { // two straight lanes that jog in and out together
      const far = s => rnd(s, 0, 80) * Math.min(FW - 3.5, 18), s = Math.floor(Y / 44), t = clamp((Y / 44 - s) * 44 / 28, 0, 1);
      return (k ? -1 : 1) * (far(s - 1) + (far(s) - far(s - 1)) * ease(t));
    }
    const reach = FW - 5, p = seed * 1.7 + k * 2.6;
    return clamp(Math.sin(Y / (41 - k * 9) + p) * reach * 0.62 + Math.sin(Y / (17 + k * 4) + p * 2) * reach * 0.26, -reach, reach);
  }
  const clearance = (k, Y) => 3.7 + (theme.mirror ? 0.3 : noise(Y / 19, k * 7.7, 60) * 2);
  function nearestRoute(x, Y) {
    let best = route(0, Y);
    for (let k = 1; k < routeCount; k++) if (Math.abs(route(k, Y) - x) < Math.abs(best - x)) best = route(k, Y);
    return best;
  }
  const river = Y => Math.sin(Y / 47 + seed) * 13 + Math.sin(Y / 21 + seed * 3) * 5;

  // ---- Blocks --------------------------------------------------------------
  const mid = i => (i + 0.5) * CELL;
  const across = i => theme.mirror && i < 0 ? -1 - i : i; // the matching column on the right-hand side
  const bandTouches = (i, x, half) => Math.abs(x - mid(i)) < half + CELL / 2;

  const wrap = (j, n) => ((j % n) + n) % n;
  // The city is a grid of lots, three cells by five, with a street on every side.
  // The harbor's lots are one cell longer, with water between them.
  const plot = theme.city || theme.clouds ? 6 : theme.harbor ? 7 : 0;
  const peak = (i, j) => !!theme.clouds && rnd(i >> 2, Math.floor(j / plot), 12) < 0.5; // a mountain rather than a fortress
  const lane = i => plot > 0 && wrap(i, 4) === 3, street = j => plot > 0 && wrap(j, plot) === plot - 1;
  const offshore = j => !!theme.harbor && mid(j) > level.length - 14; // the boss is a ship, and needs open sea
  const road = (i, j) => theme.city ? lane(i) || street(j) : !!theme.road && wrap(j, theme.road) === 5 && !offshore(j);

  // The plane starts in the middle, so nothing stands straight ahead of it for the first few seconds.
  const runUp = (i, j) => mid(j) < 40 && Math.abs(mid(i)) < CELL;

  const natural = memo((i, j) => {
    const x = mid(i), Y = mid(j);
    if (runUp(i, j)) return false;
    if (Y > level.length + 6 && Math.abs(x) < FW + 5) return false; // the boss's open arena
    const outside = clamp((Math.abs(x) - FW - 1) / 9, 0, 1); // the flanks are more built up
    if (theme.mirror) { // rectangular bunkers with streets between them, merging into solid walls
      const a = across(i), thick = density(Y) + 0.25 * outside;
      if (thick < 0.9 && (a % 4 === 3 || ((j % 6) + 6) % 6 === 5)) return false;
      if (rnd(a >> 2, Math.floor(j / 6), 10) > thick * 0.85 + (thick >= 0.9 ? 0.15 : 0)) return false;
    } else if (plot) {
      const thick = density(Y) + (theme.harbor || theme.clouds ? 0.08 : 0.25) * outside;
      if (thick < 0.9 && (lane(i) || street(j))) return false;
      if (peak(i, j) && noise(x / 5, Y / 5, 13) < 0.36) return false; // ragged edges
      if (rnd(i >> 2, Math.floor(j / plot), 10) > thick * 0.8 + (thick >= 0.9 ? 0.2 : 0)) return false;
    } else {
      const [gx, gy] = theme.grain, v = noise(x / gx, Y / gy, 10) * 0.7 + noise(x / gx * 2.2, Y / gy * 2.4, 11) * 0.3;
      if (v < 0.8 - 0.36 * density(Y) - 0.22 * outside) return false;
    }
    for (let k = 0; k < routeCount; k++) for (const dy of [-2, -1, 0, 1, 2]) if (bandTouches(i, route(k, Y + dy), clearance(k, Y + dy))) return false;
    return true;
  });
  const changed = new Map(); // cells opened or filled below
  const change = (i, j, v) => { changed.set(keyOf(i, j), v); if (theme.mirror) changed.set(keyOf(-1 - i, j), v); };
  const isBlock = (i, j) => { const c = changed.get(keyOf(i, j)); return c === undefined ? natural(i, j) : c; };
  // Is the corner of a block on side (sx, sy) cut off?
  const cut = (i, j, sx, sy) => !isBlock(i + sx, j) && !isBlock(i, j + sy) && !isBlock(i + sx, j + sy);

  function solid(x, Y) {
    const i = Math.floor(x / CELL), j = Math.floor(Y / CELL);
    if (!isBlock(i, j)) return false;
    const dx = x - mid(i), dy = Y - mid(j);
    return Math.abs(dx) + Math.abs(dy) <= CELL - TILE || !cut(i, j, dx < 0 ? -1 : 1, dy < 0 ? -1 : 1);
  }
  const RAYS = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * Math.PI * 2), Math.sin(i / 16 * Math.PI * 2)]);
  const near = (x, Y, r) => solid(x, Y) || RAYS.some(([cx, cy]) => solid(x + cx * r, Y + cy * r));

  // Gaps between blocks can look like a way through and then close up, or lead out
  // of the field. Working back from the end of the zone finds every place you can't
  // fly on from. Long dead ends are cut through to rejoin the main route, and the
  // short notches left over are filled in.
  const LAST = level.length + 30, SIDE = Math.floor(FW - 0.9), COLS = SIDE * 2 + 1;
  function survey() {
    // One point per unit. Clear means the plane fits there.
    const wide = COLS + 2, rock = new Uint8Array(wide * (LAST + 3)), clear = new Uint8Array(COLS * (LAST + 1));
    for (let Y = -1; Y <= LAST + 1; Y++) for (let c = 0; c < wide; c++) rock[(Y + 1) * wide + c] = solid(c - 1 - SIDE, Y) ? 1 : 0;
    for (let Y = 0; Y <= LAST; Y++) for (let c = 0; c < COLS; c++) {
      let n = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) n += rock[(Y + a) * wide + c + b];
      clear[Y * COLS + c] = n && near(c - SIDE, Y, 0.9) ? 0 : 1;
    }
    const steps = (Y, c) => { // columns in the next row that can be reached from column c
      const to = [], slip = Y & 1 ? 2 : 1;
      for (const s of [-1, 1]) for (let d = s < 0 ? 0 : 1; d <= slip; d++) {
        const n = c + s * d;
        if (n < 0 || n >= COLS || !clear[Y * COLS + n]) break;
        if (clear[(Y + 1) * COLS + n]) to.push(n);
      }
      return to;
    };
    const leads = new Uint8Array(clear.length);
    for (let c = 0; c < COLS; c++) leads[LAST * COLS + c] = clear[LAST * COLS + c];
    for (let Y = LAST - 1; Y >= 0; Y--) for (let c = 0; c < COLS; c++) {
      if (clear[Y * COLS + c] && steps(Y, c).some(n => leads[(Y + 1) * COLS + n])) leads[Y * COLS + c] = 1;
    }
    // Follow each dead end up to its tip, keeping count of how long it is.
    const tips = [], length = new Uint16Array(clear.length);
    for (let Y = 0; Y < LAST; Y++) for (let c = 0; c < COLS; c++) {
      const at = Y * COLS + c;
      if (!clear[at] || leads[at]) continue;
      const n = length[at] + 1, to = steps(Y, c);
      if (!to.length && n >= 6) tips.push([c - SIDE, Y]);
      for (const k of to) length[(Y + 1) * COLS + k] = Math.max(length[(Y + 1) * COLS + k], n);
    }
    return { clear, leads, tips };
  }
  (() => {
    let found = survey();
    for (let pass = 0; pass < 12 && found.tips.length; pass++) {
      let busyUntil = -1;
      for (const [tx, tY] of found.tips) {
        if (tY < busyUntil) continue; // one cut per stretch, then look again
        for (let x = tx, Y = tY - 1; Y <= LAST; Y++) {
          const j = Math.floor(Y / CELL);
          for (let i = Math.floor((x - 2.4) / CELL); i <= Math.floor((x + 2.4) / CELL); i++) if (isBlock(i, j)) change(i, j, false);
          const to = nearestRoute(x, Y);
          if (Y > tY + 2 && Math.abs(x - to) < 2) { busyUntil = Y; break; }
          x += clamp(to - x, -0.7, 0.7);
        }
      }
      found = survey();
    }
    const { clear, leads } = found;
    for (let Y = 0; Y < level.length; Y++) for (let c = 0; c < COLS; c++) {
      if (!clear[Y * COLS + c] || leads[Y * COLS + c]) continue;
      const i = Math.floor((c - SIDE) / CELL), j = Math.floor(Y / CELL);
      if (isBlock(i, j) || runUp(i, j)) continue;
      const free = i => {
        for (let y = Math.max(0, j * CELL - 1); y <= Math.min(LAST, (j + 1) * CELL + 1); y++) {
          for (let k = Math.max(0, i * CELL - 1 + SIDE); k <= Math.min(COLS - 1, (i + 1) * CELL + 1 + SIDE); k++) if (leads[y * COLS + k]) return false;
        }
        return true;
      };
      if (free(i) && (!theme.mirror || free(-1 - i))) change(i, j, true);
    }
  })();

  // ---- Collision -----------------------------------------------------------
  // Does a circle at world (x, Y) touch a block? Returns the push that clears it.
  function hit(x, Y, r = 0) {
    const centre = solid(x, Y);
    if (!r) return centre ? { nx: 0, ny: 0, depth: 0 } : null;
    let sx = 0, sy = 0, count = centre ? 1 : 0;
    for (const [cx, cy] of RAYS) if (solid(x + cx * r, Y + cy * r)) { sx -= cx; sy -= cy; count++; }
    if (!count) return null;
    const len = Math.hypot(sx, sy);
    let nx = sx / len, ny = sy / len;
    if (centre || len < 0.3) { // no clear side: head for the nearest open air
      [nx, ny] = [0, -1];
      search: for (let d = 0.5; d < 12; d += 0.5) for (const [cx, cy] of RAYS) if (!solid(x + cx * d, Y + cy * d)) { nx = cx; ny = cy; break search; }
    }
    let depth = 0.12;
    while (depth < 4 && near(x + nx * depth, Y + ny * depth, r)) depth += 0.12;
    return { nx, ny, depth };
  }

  // ---- Relief on the ground ------------------------------------------------
  const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const runway = (i, j) => !!theme.mirror && across(i) === 0 && density(mid(j)) < 0.7;
  const wet = memo((i, j) => {
    if (theme.city || road(i, j) || runway(i, j)) return false;
    const x = mid(i), Y = mid(j);
    if (theme.harbor) return offshore(j) || noise(x / 10, Y / 12, 62) < 0.76;
    if (theme.clouds) return noise(x / 11, Y / 8, 62) > 0.7; // a gap, with the land far below
    if (theme.river) return Math.abs(x - river(Y)) < 2.4 + noise(j / 4, 3, 61) * 2.4;
    if (theme.sea) return noise(x / 15, Y / 13, 62) * 0.75 + noise(x / 6, Y / 6, 63) * 0.25 > 0.5;
    const s = Math.floor(j / 14); // canals: a straight cut in each stretch, with a crossing
    return rnd(s, 1, 64) < 0.8 && across(i) === 2 + Math.floor(rnd(s, 2, 64) * 4) && wrap(j, 14) !== 6 && wrap(j, 14) !== 13;
  });
  const flat = (i, j) => !isBlock(i, j) && !wet(i, j);
  const billow = memo((i, j) => !!theme.clouds && noise(mid(i) / 8, mid(j) / 6, 66) > 0.48); // cloud one step up
  const swell = memo((i, j) => !!theme.harbor && wet(i, j) && !offshore(j) && noise(mid(i) / 7, mid(j) / 5, 66) > 0.56); // a wave one step up
  const raised = memo((i, j) => {
    if (!flat(i, j) || road(i, j) || runway(i, j)) return false;
    if (theme.mirror) {
      const a = across(i);
      return a % 5 !== 0 && wrap(j, 7) > 1 && rnd(Math.floor(a / 5), Math.floor(j / 7), 70) < 0.5;
    }
    if (theme.city) return wrap(i, 4) > 0 && rnd(i >> 2, Math.floor(j / 6), 70) < 0.4;
    const v = noise(mid(i) / 10, mid(j) / 15, 70);
    return v > 0.6 || (!!theme.benches && v > 0.36 && SIDES.some(([a, b]) => isBlock(i + a, j + b)));
  });
  // Ramps run from open ground up to a terrace. This is the side they rise towards.
  const ramp = memo((i, j) => {
    if (theme.clouds || !flat(i, j) || raised(i, j) || road(i, j) || runway(i, j) || rnd(across(i), j, 71) > 0.35) return -1;
    return SIDES.findIndex(([a, b]) => raised(i + a, j + b) && flat(i - a, j - b) && !raised(i - a, j - b) && !raised(i + b, j + a) && !raised(i - b, j - a));
  });
  // Height at (x, Y) taken as part of cell (i, j), whose edges can be higher than next door.
  function heightIn(i, j, x, Y) {
    if (isBlock(i, j)) return GROUND;
    if (wet(i, j)) return swell(i, j) ? SEA : WATER;
    if (raised(i, j)) return TERRACE;
    const r = ramp(i, j);
    if (r < 0) return billow(i, j) ? GROUND + 1.2 : GROUND;
    const [a, b] = SIDES[r];
    return GROUND + (TERRACE - GROUND) * clamp(((x - mid(i)) * a + (Y - mid(j)) * b) / CELL + 0.5, 0, 1);
  }
  const floor = (x, Y) => heightIn(Math.floor(x / CELL), Math.floor(Y / CELL), x, Y);

  // ---- Places for things to stand or fly -----------------------------------
  // Scenery stands on some of the empty cells.
  const prop = memo((i, j) => !isBlock(i, j) && !road(i, j) && !runway(i, j) && ramp(i, j) < 0 && (!wet(i, j) || !!theme.sea || (!!theme.harbor && !offshore(j))) && rnd(across(i), j, 22) < (theme.clouds ? 0.2 : theme.harbor ? (wet(i, j) ? 0.05 : 0.18) : theme.city ? 0.4 : theme.trees ? (noise(mid(i) / 9, mid(j) / 9, 65) > 0.52 ? 0.5 : 0.08) : 0.07));
  const pads = new Set(); // cells kept for one ground target each, with a landing pad drawn under it
  function buildable(x, Y, margin = 1.5) {
    const z = floor(x, Y);
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([a, b]) => {
      const i = Math.floor((x + a * margin) / CELL), j = Math.floor((Y + b * margin) / CELL);
      return flat(i, j) && ramp(i, j) < 0 && !prop(i, j) && heightIn(i, j, x, Y) === z;
    });
  }
  // Would a terrace just down the screen hide the feet of something standing here?
  const sunken = (x, Y) => { const i = Math.floor(x / CELL), j = Math.floor(Y / CELL); return !raised(i, j) && (raised(i, j - 1) || ramp(i, j - 1) >= 0); };
  // Can something on tracks move from here to `ahead`? Ramps are fine, steps are not.
  function drivable(x, Y, ahead) {
    if (sunken(ahead, Y)) return false;
    const step = ahead < x ? -0.5 : 0.5, n = Math.ceil(Math.abs(ahead - x) / 0.5);
    for (const side of [-1.2, 1.2]) {
      let last = floor(x, Y + side);
      for (let k = 0; k <= n; k++) {
        const i = Math.floor((x + k * step) / CELL), j = Math.floor((Y + side) / CELL), z = floor(x + k * step, Y + side);
        if (!flat(i, j) || prop(i, j) || pads.has(keyOf(i, j)) || Math.abs(z - last) > 0.35 || Math.abs(z - floor(x + k * step, Y)) > 0.1) return false;
        last = z;
      }
    }
    return true;
  }
  // Is there open water here, wide enough for a hull?
  const sailable = (x, Y) => [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].every(([a, b]) => {
    const i = Math.floor((x + a) / CELL), j = Math.floor((Y + b) / CELL);
    return !isBlock(i, j) && wet(i, j) && !prop(i, j) && !raised(i, j - 1);
  });
  // Follow the line of sight up from this spot at a few points in its trip down the
  // screen. Can the camera see it, and can a plane fly over where it appears?
  function exposed(x, Y) {
    const from = floor(x, Y);
    if (Math.abs(x) > (FW - 0.9) * (Z.CAM_HEIGHT - from) / Z.CAM_HEIGHT) return false;
    return [13, 6, -1].every(y => {
      const wy = y * (1 - from / Z.CAM_HEIGHT) - from * Z.TILT; // how far up the map it is when it appears at y
      return [from * 0.7, from * 0.35, 0].every(z => {
        const k = (Z.CAM_HEIGHT - z) / (Z.CAM_HEIGHT - from);
        return !near(x * k, Y - wy + (wy + from * Z.TILT) * k - z * Z.TILT, 0.9);
      });
    });
  }
  // The nearest good cell to (x, Y) for something that stands on the ground. Tanks
  // also want room to drive, and a cell no other tank starts in. Ships want the same on water.
  // kind is 'pad', 'tank' or 'sea'.
  const parked = new Set();
  const roomy = (x, Y) => [-4, 4].some(d => drivable(x, Y, x + d) && exposed(x + d / 2, Y));
  const SPOTS = {
    pad: (i, j) => !sunken(mid(i), mid(j)) && buildable(mid(i), mid(j)) && exposed(mid(i), mid(j)),
    tank: (i, j) => SPOTS.pad(i, j) && !parked.has(keyOf(i, j)) && roomy(mid(i), mid(j)),
    sea: (i, j) => !parked.has(keyOf(i, j)) && sailable(mid(i), mid(j)) && exposed(mid(i), mid(j)) && [[0, 1], [1, 0], [-1, 0]].some(([a, b]) => [1, 2].every(n => sailable(mid(i + a * n), mid(j + b * n)) && exposed(mid(i + a * n), mid(j + b * n)))),
  };
  function site(x, Y, kind = 'pad') {
    const ci = Math.floor(x / CELL), cj = Math.floor(Y / CELL), reach = Math.ceil(FW * 2.4 / CELL);
    for (const far of [0, 2, 4, 6, 8]) for (let d = 0; d < reach; d++) for (const dj of [0, 1, -1]) for (const s of d ? [1, -1] : [1]) {
      const i = ci + d * s, j = cj + far + dj; // further along only if nothing nearer will do
      if (!pads.has(keyOf(i, j)) && SPOTS[kind](i, j)) return { x: mid(i), Y: mid(j) };
    }
    return kind === 'tank' ? site(x, Y) : { x: nearestRoute(x, Y), Y, poor: true }; // nowhere good
  }
  function reserve(x, Y, kind = 'pad') {
    const spot = site(x, Y, kind);
    (kind === 'pad' ? pads : parked).add(keyOf(Math.floor(spot.x / CELL), Math.floor(spot.Y / CELL)));
    return spot;
  }
  // Keep a flyer that travels with the terrain out over open air.
  function airway(x, Y, sway = 0) {
    for (const dy of [0, 5]) for (const dx of [-sway, 0, sway]) {
      if (near(x + dx, Y + dy, 0.9)) return { x: nearestRoute(x, Y), sway: Math.min(sway, 2.6) };
    }
    return { x, sway };
  }

  // ---- Meshes --------------------------------------------------------------
  function buildChunk(n) {
    const out = [], lamps = [], line = Z.rgb(P.line), rim = Z.rgb(P.rim), white = Z.rgb('#f4f6fa');
    const [bright, front, dark] = P.wall.map(Z.rgb);
    // Colours are painted flat: every face uses the normal that the light hits squarely.
    let sink = out; // lights go in a mesh of their own, so they can be switched off
    const vertex = (p, r, g, b) => sink.push(p[0], p[1], p[2], -0.51, 0.41, 0.756, r, g, b);
    function face(points, c, shade = 1) {
      const k = shade / 1.12, r = c[0] * k, g = c[1] * k, b = c[2] * k;
      for (let i = 2; i < points.length; i++) { vertex(points[0], r, g, b); vertex(points[i - 1], r, g, b); vertex(points[i], r, g, b); }
    }
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const pick = (list, i, j) => Z.rgb(list[Math.floor(rnd(i, j, 30) * list.length)]);

    // A tile inset on a dark backing, which shows through as the grid.
    function tile(points, c, shade, gap = 0.05) {
      const m = points.reduce((a, p) => [a[0] + p[0] / points.length, a[1] + p[1] / points.length, p[2]], [0, 0, 0]);
      face(points, line, shade);
      face(points.map(p => { const q = mix(p, m, gap); return [q[0], q[1], q[2] + 0.03]; }), c, shade);
    }
    // A wall from the edge pq down to z, in stripes. Its colour depends on which way
    // it faces: the light comes from the left.
    // The foot can slope, as [z at p, z at q]. `soft` fades it towards the ground colour,
    // so relief you can fly over never looks like a solid block.
    const earth = Z.rgb(P.ground[0]);
    function wall(p, q, foot, stripes = 2, soft = 0) {
      const [zp, zq] = Array.isArray(foot) ? foot : [foot, foot];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / len, ny = (p[0] - q[0]) / len;
      const c = nx < -0.9 ? bright : nx > 0.9 ? dark : ny < 0 ? (nx < -0.1 ? mix(bright, front, 0.5) : nx > 0.1 ? mix(front, dark, 0.5) : front) : dark;
      const paint = soft ? mix(c, earth, soft) : c;
      const at = (t, low) => { const m = mix(p, q, t); return [m[0] + nx * 0.02, m[1] + ny * 0.02, low ? zp + (zq - zp) * t : m[2]]; };
      face([p, q, [q[0], q[1], zq], [p[0], p[1], zp]], line);
      for (let k = 0; k < stripes; k++) {
        const a = (k + 0.07) / stripes, b = (k + 0.93) / stripes;
        face([at(a), at(b), at(b, true), at(a, true)], paint);
      }
    }
    // Lit windows on a wall from pq down to z.
    const glass = (P.lamps || []).map(Z.rgb);
    const light = draw => { sink = lamps; draw(); sink = out; };
    function windows(p, q, foot, rows) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / len, ny = (p[0] - q[0]) / len, cols = Math.max(1, Math.round(len / 0.8)), tall = (p[2] - foot) / rows;
      const at = (t, z) => { const m = mix(p, q, t); return [m[0] + nx * 0.05, m[1] + ny * 0.05, z]; };
      light(() => {
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
          const luck = rnd(Math.round((p[0] + q[0]) * 8) + k * 31, Math.round((p[1] + q[1]) * 8) + r * 17, 27);
          if (luck > 0.45) continue;
          const z = p[2] - tall * r, a = (k + 0.26) / cols, b = (k + 0.74) / cols;
          face([at(a, z - tall * 0.25), at(b, z - tall * 0.25), at(b, z - tall * 0.78), at(a, z - tall * 0.78)], glass[Math.floor(luck * 60) % glass.length], 0.72 + luck * 0.6);
        }
      });
    }
    // Blocks throw long shadows to the lower right.
    function lit(x, Y) {
      for (const d of [1, 2.6, 4.2]) if (solid(x - d, Y + d * 0.55)) return 0.5;
      return 1;
    }
    function pyramid(x, Y, z, r, h) {
      const c = [[x - r, Y - r, z], [x + r, Y - r, z], [x + r, Y + r, z], [x - r, Y + r, z]], tip = [x, Y, z + h];
      [0.74, 0.46, 0.6, 1].forEach((shade, k) => {
        const p = c[k], q = c[(k + 1) % 4];
        face([p, q, tip], line);
        const m = mix(mix(p, q, 0.5), tip, 0.33), lift = v => { const w = mix(v, m, 0.13); return [w[0], w[1], w[2] + 0.05]; };
        face([p, q, tip].map(lift), white, shade);
      });
    }
    const ngon = (x, Y, z, r, n = 8) => Array.from({ length: n }, (_, k) => { const a = (k + 0.5) / n * Math.PI * 2; return [x + Math.cos(a) * r, Y + Math.sin(a) * r, z]; });
    const square = (x, Y, z, r) => [[x - r, Y - r, z], [x + r, Y - r, z], [x + r, Y + r, z], [x - r, Y + r, z]];
    // A raised drum or slab: striped sides and a flat top.
    function slab(shape, foot, top, stripes) {
      shape.forEach((p, k) => wall(p, shape[(k + 1) % shape.length], foot, stripes, 0.15));
      tile(shape, top, 0.85, 0.08);
    }
    // Flat paint, a little above the tiles.
    const patch = (x0, y0, x1, y1, z, c, shade) => face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], c, shade);
    const froth = mix(white, Z.rgb(P.water[0]), 0.35), stone = Z.rgb(P.top[0]), chalk = mix(rim, earth, 0.45), hazard = mix(bright, earth, 0.15);

    // Trees are stacks of leafy tiers, lighter towards the top.
    const leaf = (P.leaf || []).map(Z.rgb);
    function tree(x, Y, z, r) {
      let foot = z;
      [[1, 0.8], [0.7, 1.4], [0.36, 1.9]].forEach(([k, h], n) => { slab(ngon(x, Y, z + h * Math.min(1, r / 1.4), r * k, 6), foot, leaf[n], 1); foot = z + h * Math.min(1, r / 1.4); });
    }
    // Low offices and houses, well below flight.
    function house(x, Y, z, r, h) {
      const shape = square(x, Y, z + h, r);
      slab(shape, z, stone, 1);
      shape.forEach((p, k) => windows(p, shape[(k + 1) % 4], z, h > 1.2 ? 2 : 1));
      const luck = rnd(Math.round(x * 8), Math.round(Y * 8), 28); // a skylight
      if (luck < 0.6) light(() => { for (const v of [-0.3, 0.3]) face(square(x + (luck - 0.3) * r, Y + v * r, z + h + 0.08, r * 0.2), glass[Math.floor(luck * 50) % 3]); });
    }
    // Heaps of cloud: plain rounded steps, with none of the lines that mark solid things.
    const cream = Z.rgb(P.raised[0]), dusk = Z.rgb(P.ground[0]);
    function puff(x, Y, z, r, h) {
      const s = ngon(x, Y, z + h, r, 8);
      s.forEach((p, k) => { const q = s[(k + 1) % 8], side = (q[1] - p[1]) / Math.hypot(q[0] - p[0], q[1] - p[1]); face([p, q, [q[0], q[1], z], [p[0], p[1], z]], mix(cream, dusk, 0.4 + 0.45 * side), 1.1); });
      face(s, mix(cream, white, 0.35), 1.12);
    }
    // What is on top of a mountain or a sky fortress.
    function summit(i, j) {
      const x = mid(i), Y = mid(j), z = 0.08, c = wrap(i, 4), r = wrap(j, plot), luck = rnd(i, j, 32);
      if (peak(i, j)) {
        if (luck < 0.6) pyramid(x, Y, z, 1.1 + luck * 1.1, 1 + luck * 2.2);
        if (luck < 0.3) pyramid(x + 1.2, Y - 1.2, z, 0.6, 0.8);
      } else if (c === 1 && r === 2) { // the great dome
        slab(ngon(x, Y, z + 0.7, 1.75), z, stone, 1);
        slab(ngon(x, Y, z + 1.4, 1.25), z + 0.7, bright, 1);
        slab(ngon(x, Y, z + 1.9, 0.6), z + 1.4, white, 1);
      } else if (c !== 1 && (r === 0 || r === plot - 2)) { // corner towers
        slab(square(x, Y, z + 1.1, 0.95), z, stone, 1);
        pyramid(x, Y, z + 1.15, 0.8, 1);
      } else if (c === 1) patch(x - 0.7, Y - 2, x + 0.7, Y + 2, z, front, 0.9); // an avenue
      else if (luck < 0.6) { slab(oblong(x, Y, z + 0.6, 1.1, 0.8), z, stone, 1); slab(oblong(x, Y, z + 0.95, 0.6, 0.45), z + 0.6, bright, 1); }
    }
    const oblong = (x, Y, z, w, h) => [[x - w, Y - h, z], [x + w, Y - h, z], [x + w, Y + h, z], [x - w, Y + h, z]];
    // Rows of shipping containers.
    const cargo = theme.harbor && [front, stone, mix(Z.rgb(P.water[0]), white, 0.3), dark];
    function containers(x, Y, z, i, j) {
      for (const u of [-1, 0, 1]) {
        const luck = rnd(i * 3 + u, j, 31);
        if (luck < 0.85) slab(oblong(x + u * 0.72, Y + (luck - 0.4) * 0.5, z + (luck < 0.3 ? 1.1 : 0.6), 0.3, 0.95), z, cargo[Math.floor(luck * 40) % 4], 1);
      }
    }
    // What is on top of a harbor block: a flight deck, a rig or a container yard.
    function deck(i, j) {
      const x = mid(i), Y = mid(j), z = 0.08, c = wrap(i, 4), r = wrap(j, plot), kind = rnd(i >> 2, Math.floor(j / plot), 12);
      const whole = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => !cut(i, j, a, b));
      if (kind < 0.42) {
        if (c === 1 && (r === 0 || r === plot - 2)) for (const u of [-0.9, -0.3, 0.3, 0.9]) patch(x + u - 0.15, Y - 0.9, x + u + 0.15, Y + 0.9, z, white, 0.95);
        else if (c === 1) patch(x - 0.13, Y - 1.2, x + 0.13, Y + 1.2, z, white, 0.95);
        else if (c === 0 && whole) patch(x + 1.3, Y - 2, x + 1.42, Y + 2, z, hazard, 1);
        else if (c === 2 && r === 3) { slab(oblong(x + 0.4, Y, z + 0.9, 0.7, 1.5), z, stone, 1); slab(oblong(x + 0.4, Y + 0.4, z + 1.5, 0.45, 0.6), z + 0.9, white, 1); }
        else if (c === 2 && whole) patch(x - 1.42, Y - 2, x - 1.3, Y + 2, z, hazard, 1);
      } else if (kind < 0.72) {
        if (c === 1 && r === 3) { // helipad
          face(ngon(x, Y, z, 1.6, 10), white, 0.95);
          face(ngon(x, Y, z + 0.03, 1.38, 10), dark, 1);
          for (const u of [-0.45, 0.45]) patch(x + u - 0.12, Y - 0.7, x + u + 0.12, Y + 0.7, z + 0.06, white, 1);
          patch(x - 0.4, Y - 0.12, x + 0.4, Y + 0.12, z + 0.06, white, 1);
        } else if (c === 1 && r === 1) pyramid(x, Y, z, 1.2, 1.7); // derrick
        else if ((c + r) & 1) { slab(ngon(x, Y, z + 0.7, 1.2), z, stone, 1); face(ngon(x, Y, z + 0.8, 0.55), front, 0.9); }
      } else if (rnd(i, j, 32) < 0.7) containers(x, Y, z, i, j);
    }
    function scenery(i, j) {
      const x = mid(i), Y = mid(j), z = heightIn(i, j, x, Y), kind = rnd(across(i), j, 24);
      if (theme.clouds) {
        const s = kind < 0.5 ? 1 : -1;
        puff(x + 1.5 * s, Y - 0.5, z, 1.35, 0.55);
        if (kind > 0.25 && kind < 0.75) puff(x - 1.5 * s, Y - 0.9, z, 1.1, 0.4);
        puff(x - 0.2 * s, Y + 0.3, z, 1.9, 0.8);
        puff(x - 0.4 * s, Y + 0.6, z + 0.8, 1.15, 0.55);
        return;
      }
      if (theme.harbor) {
        if (wet(i, j)) { slab(ngon(x, Y, z + 0.5, 0.75), z, front, 1); pyramid(x, Y, z + 0.55, 0.42, 1.1); } // a buoy
        else if (kind < 0.6) containers(x, Y, z, i, j);
        else { slab(square(x, Y, z + 1, 1.6), z, stone); slab(oblong(x, Y, z + 1.4, 0.5, 1.4), z + 1, front, 1); } // a warehouse
        return;
      }
      if (theme.sea) { // ice peaks, on land and adrift
        pyramid(x - 0.2, Y + 0.2, z, 1.5, 1.9);
        if (kind < 0.6) pyramid(x + 1.25, Y - 1.25, z, 0.65, 0.9);
      } else if (theme.city) {
        if (kind < 0.45) { house(x, Y, z, 1.6, 1.3); slab(square(x - 0.4, Y + 0.4, z + 1.8, 0.7), z + 1.3, stone, 1); } else if (kind < 0.8) { house(x - 0.9, Y + 0.8, z, 0.85, 1.5); house(x + 0.95, Y - 0.6, z, 0.8, 0.9); } else { house(x, Y - 0.8, z, 0.9, 0.9); slab(ngon(x + 0.3, Y + 1, z + 1.6, 0.8), z, stone, 1); }
      } else if (theme.trees) {
        if (kind < 0.14) { // a small stepped ruin
          slab(square(x, Y, z + 0.8, 1.7), z, stone);
          slab(square(x, Y, z + 1.6, 1.05), z + 0.8, stone);
          face(square(x, Y, z + 1.7, 0.45), dark);
        } else {
          const s = kind < 0.57 ? 1 : -1;
          tree(x - 0.35 * s, Y + 0.3, z, 1.55);
          tree(x + 1.25 * s, Y - 1.15, z, 0.8);
          if (kind > 0.4) tree(x + 1.3 * s, Y + 1.3, z, 0.65);
        }
      } else if (theme.mirror) { // silos and vents
        if (kind < 0.55) { slab(ngon(x, Y, z + 1.8, 1.6), z, stone, 1); face(ngon(x, Y, z + 1.9, 0.75), dark); } else for (const s of [-1, 1]) slab(square(x + s * 0.85, Y, z + 1, 0.6), z, stone, 1);
      } else if (kind < 0.5) { // mesas
        slab(square(x, Y, z + 1, 1.7), z, stone);
        slab(square(x, Y, z + 2, 1), z + 1, stone);
      } else {
        slab(square(x, Y, z + 0.9, 1.7), z, stone);
        pyramid(x, Y, z + 0.95, 1.3, 1);
      }
    }
    // Everything painted on one cell: ramp stripes, roads, runways and landing pads.
    function markings(i, j) {
      const x = mid(i), Y = mid(j), z = heightIn(i, j, x, Y) + 0.07, r = ramp(i, j), k = lit(x, Y);
      if (theme.harbor && wet(i, j)) { // crests, in steps
        const luck = rnd(i, j, 29), s = luck < 0.2 ? 1 : -1;
        if (luck < 0.4 && !prop(i, j)) for (const n of [0, 1, 2]) patch(x - 1.3 + n * 0.88, Y + s * (n - 1) * 0.3 - 0.07, x - 0.42 + n * 0.88, Y + s * (n - 1) * 0.3 + 0.07, z, froth, k * 0.75);
      } else if (r >= 0) {
        const [a, b] = SIDES[r], rise = (TERRACE - GROUND) / CELL;
        const at = (u, v) => [x + a * u - b * v, Y + b * u + a * v, z + rise * u + 0.03];
        for (const u of [-1.3, 0.1]) for (const s of [-1, 1]) { // arrows pointing up the slope
          const arrow = [at(u + 0.5, 0), at(u + 1.1, 0), at(u + 0.5, 1.4 * s), at(u - 0.1, 1.4 * s)];
          face(arrow, chalk, k);
        }
      } else if (theme.city && road(i, j)) {
        const down = lane(i), over = street(j), spot = (dx, dy) => light(() => { face(ngon(x + dx, Y + dy, z + 0.02, 1.15, 8), mix(glass[1], earth, 0.72)); face(ngon(x + dx, Y + dy, z + 0.05, 0.7, 8), mix(glass[1], earth, 0.4)); face(ngon(x + dx, Y + dy, z + 0.08, 0.28, 6), glass[2]); });
        if (down && over) { // a crossing, striped on each side
          for (const u of [-1.2, -0.4, 0.4, 1.2]) for (const s of [-1, 1]) { patch(x + u - 0.2, Y + s * 1.6 - 0.3, x + u + 0.2, Y + s * 1.6 + 0.3, z, chalk, k * 0.8); patch(x + s * 1.6 - 0.3, Y + u - 0.2, x + s * 1.6 + 0.3, Y + u + 0.2, z, chalk, k * 0.8); }
        } else {
          for (const u of [-1, 1]) if (down) patch(x - 0.09, Y + u - 0.55, x + 0.09, Y + u + 0.55, z, chalk, k); else patch(x + u - 0.55, Y - 0.09, x + u + 0.55, Y + 0.09, z, chalk, k);
          if ((down ? j : i) & 1) for (const s of [-1, 1]) spot(down ? s * 1.65 : 0, down ? 0 : s * 1.65);
        }
      } else if (road(i, j) && theme.trees) { // worn flagstones
        for (const u of [-1, 1]) for (const v of [-1, 0, 1]) if (rnd(i * 2 + u, j * 3 + v, 25) < 0.75) patch(x + u - 0.75, Y + v * 1.2 - 0.45, x + u + 0.75, Y + v * 1.2 + 0.45, z, chalk, k * (0.62 + 0.2 * rnd(i * 2 + u, j * 3 + v, 26)));
      } else if (road(i, j)) {
        for (const s of [-1, 1]) patch(x - 2, Y + s * 1.7 - 0.08, x + 2, Y + s * 1.7 + 0.08, z, chalk, k * 0.8);
        patch(x - 1, Y - 0.13, x + 1, Y + 0.13, z, hazard, k);
      } else if (runway(i, j)) {
        const s = i < 0 ? -1 : 1; // the runway is two cells wide
        patch(x + s * 1.5 - 0.1, Y - 2, x + s * 1.5 + 0.1, Y + 2, z, chalk, k * 0.8);
        if (wrap(j, 9) === 4) for (const d of [-1, 0, 1]) patch(x + d * 0.9 - 0.2, Y - 1.4, x + d * 0.9 + 0.2, Y + 1.4, z, chalk, k);
        else if (i === 0) patch(-0.16, Y - 1.1, 0.16, Y + 1.1, z, chalk, k);
      }
      if (pads.has(keyOf(i, j))) {
        face(ngon(x, Y, z + 0.03, 1.95), hazard, k);
        face(ngon(x, Y, z + 0.06, 1.72), line, k);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const cx = x + a * 1.65, cy = Y + b * 1.65; patch(cx - 0.18, cy - 0.18, cx + 0.18, cy + 0.18, z + 0.03, chalk, k); }
      }
    }
    // The height of the ground at (x, Y) in one tile. Under a cut corner it is plain ground;
    // under the rest of a block there is none to see.
    function tileHeight(ti, tj, x, Y) {
      const i = ti >> 1, j = tj >> 1;
      if (!isBlock(i, j)) return heightIn(i, j, x, Y);
      return cut(i, j, ti & 1 ? 1 : -1, tj & 1 ? 1 : -1) ? GROUND : null;
    }
    const half = TILE / 2;
    for (let tj = n * CHUNK; tj < (n + 1) * CHUNK; tj++) for (let ti = -Math.ceil(EDGE / TILE); ti < EDGE / TILE; ti++) {
      const i = ti >> 1, j = tj >> 1, x = (ti + 0.5) * TILE, Y = (tj + 0.5) * TILE;
      const sx = ti & 1 ? 1 : -1, sy = tj & 1 ? 1 : -1; // which corner of its cell this tile is
      const box = (r, z) => [[x - r, Y - r, z], [x + r, Y - r, z], [x + r, Y + r, z], [x - r, Y + r, z]]; // anticlockwise from lower left
      const block = isBlock(i, j), trimmed = block && cut(i, j, sx, sy);

      if (!block || trimmed) {
        const water = !block && wet(i, j), high = !block && raised(i, j), slope = block ? -1 : ramp(i, j);
        const paint = water ? P.water : high ? P.raised : billow(i, j) ? P.billow : noise(x / 11, Y / 17, 51) > 0.72 && !road(i, j) && !runway(i, j) ? P.accent : P.ground;
        const tone = slope < 0 ? 1 : [0.86, 1.3, 1.15, 0.72][slope]; // by the way a ramp faces, lit from the left
        // Quarter tiles share the shading, so shadow edges are finer than the grid.
        const c = pick(paint, ti, tj), at = p => [p[0], p[1], block ? GROUND : heightIn(i, j, p[0], p[1])], b = box(half, 0).map(at), m = at([x, Y]);
        face(b, theme.clouds ? mix(c, dusk, water ? 0.12 : 0.3) : line, lit(x, Y));
        const e = b.map((p, k) => mix(p, b[(k + 1) % 4], 0.5));
        for (let k = 0; k < 4; k++) {
          const quarter = [b[k], e[k], m, e[(k + 3) % 4]].map(p => { const q = mix(p, m, 0.05); return [q[0], q[1], q[2] + 0.03]; });
          face(quarter, c, tone * lit((b[k][0] + x) / 2, (b[k][1] + Y) / 2));
        }
        // Foam along the water's edge, and down the face of each swell.
        if (water && theme.harbor) SIDES.forEach(([a, d], k) => {
          const oi = (ti + a) >> 1, oj = (tj + d) >> 1, open = !isBlock(oi, oj) && wet(oi, oj);
          if ((oi === i && oj === j) || (open && swell(oi, oj) >= swell(i, j))) return;
          const p = b[k], q = b[(k + 1) % 4], ix = -a * 0.2, iy = -d * 0.2, shade = lit(x, Y);
          face([p, q, [q[0] + ix, q[1] + iy, q[2]], [p[0] + ix, p[1] + iy, p[2]]].map(v => [v[0], v[1], v[2] + 0.06]), froth, shade * 0.9);
          if (open) face([p, q, [q[0], q[1], WATER], [p[0], p[1], WATER]], mix(c, white, 0.14), shade);
        });
        // Wherever this tile stands higher than the next, its side shows.
        if (!water) SIDES.forEach(([a, d], k) => {
          const oi = (ti + a) >> 1, oj = (tj + d) >> 1;
          const p = b[k], q = b[(k + 1) % 4], foot = [p, q].map(v => tileHeight(ti + a, tj + d, v[0], v[1]));
          if ((oi === i && oj === j) || foot[0] === null) return;
          if (p[2] - foot[0] < 0.01 && q[2] - foot[1] < 0.01) return;
          if (p[2] < foot[0] - 0.01 || q[2] < foot[1] - 0.01) return;
          if (theme.clouds) { // the edge billows out, with a bright lip
            const base = Z.rgb(paint[0]), deep = Z.rgb(P.water[0]), cx = (p[0] + q[0]) / 2 - a * 0.45, cy = (p[1] + q[1]) / 2 - d * 0.45, r = 1.2 + 0.25 * rnd(ti * 4 + k, tj, 33), tone = lit(x, Y);
            face([p, q, [q[0], q[1], foot[1]], [p[0], p[1], foot[0]]], mix(base, deep, [0.38, 0.55, 0.45, 0.12][k]), tone);
            const s = ngon(cx, cy, p[2] + 0.05, r);
            s.forEach((v, n) => { const w = s[(n + 1) % 8], side = (w[1] - v[1]) / Math.hypot(w[0] - v[0], w[1] - v[1]); face([v, w, [w[0], w[1], foot[1]], [v[0], v[1], foot[0]]], mix(base, deep, 0.33 + 0.22 * side), tone); });
            face(s, mix(c, white, 0.3), tone);
            face(ngon(cx - a * 0.25, cy - d * 0.25, p[2] + 0.08, r - 0.12), c, tone);
            return;
          }
          wall(p, q, foot, 2, 0.3);
          if (slope < 0) { // a thin light edge along the drop
            const lift = v => [v[0], v[1], v[2] + 0.06], ix = -a * 0.14, iy = -d * 0.14;
            face([p, q, [q[0] + ix, q[1] + iy, q[2]], [p[0] + ix, p[1] + iy, p[2]]].map(lift), chalk, lit(x, Y) * 0.8);
          }
        });
        if (!block && sx > 0 && sy > 0) {
          markings(i, j);
          if (prop(i, j) && !pads.has(keyOf(i, j))) scenery(i, j);
        }
      }
      if (block) {
        let shape = box(half, 0);
        const drop = [[-1, -1], [1, -1], [1, 1], [-1, 1]].findIndex(([a, b]) => a === sx && b === sy);
        if (trimmed) shape = shape.filter((_, k) => k !== drop);
        // The middle of a big block is dimmer, so the eye goes to its edges.
        const inner = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => isBlock(i + a, j + b));
        tile(shape, pick(peak(i, j) ? P.rock : P.top, ti, tj), inner ? 0.8 : 1);
        // Walls and the bright rim go on every edge that has open air beyond it.
        shape.forEach((p, k) => {
          const q = shape[(k + 1) % shape.length], slant = p[0] !== q[0] && p[1] !== q[1];
          if (!slant) {
            const ox = (p[0] + q[0]) / 2 + (q[1] - p[1]) / TILE * 0.5, oy = (p[1] + q[1]) / 2 - (q[0] - p[0]) / TILE * 0.5;
            if (isBlock(Math.floor(ox / CELL), Math.floor(oy / CELL))) return;
          }
          wall(p, q, wet(Math.floor((p[0] + q[0]) / 2 / CELL + (q[1] - p[1]) / TILE * 0.1), Math.floor((p[1] + q[1]) / 2 / CELL - (q[0] - p[0]) / TILE * 0.1)) ? WATER : GROUND);
          if (theme.city || (theme.clouds && !peak(i, j))) windows(p, q, GROUND, 5);
          // An even strip just inside the edge.
          const w = 0.24 / Math.hypot(q[0] - p[0], q[1] - p[1]), ix = (p[1] - q[1]) * w, iy = (q[0] - p[0]) * w;
          face([p, q, [q[0] + ix, q[1] + iy], [p[0] + ix, p[1] + iy]].map(v => [v[0], v[1], 0.06]), rim);
        });
        if (theme.harbor && sx > 0 && sy > 0) deck(i, j);
        if (theme.clouds && sx > 0 && sy > 0) summit(i, j);
        // Pyramids mark the middle of the bigger blocks.
        if (!theme.harbor && !theme.clouds && sx > 0 && sy > 0 && rnd(i, j, 23) < 0.22 && [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]].every(([a, b]) => isBlock(i + a, j + b))) {
          const px = (i + 1) * CELL, py = (j + 1) * CELL;
          if (theme.city) { slab(square(px - 0.5, py, 0.7, 1.1), 0.04, stone); slab(ngon(px + 1.3, py + 0.8, 0.9, 0.6), 0.04, stone, 1); } else if (theme.trees) { slab(square(px, py, 0.6, 1.7), 0.04, stone); slab(square(px, py, 1.1, 1), 0.6, stone); } else pyramid(px, py, 0.04, 1.6, 1.1);
        }
      }
    }
    return { ground: Z.gl.mesh(out), lamps: Z.gl.mesh(lamps) };
  }
  const discard = c => { Z.gl.free(c.ground); Z.gl.free(c.lamps); };

  const chunks = new Map();
  // `dark` runs from 0 to 1 in a power cut. The lights go out one stretch at a time.
  const night = [...Z.rgb(P.clear), 0], unlit = [...Z.rgb(P.line), 0];
  function draw(dist, view, dark = 0) {
    // The ground is further away than flight height, so more of it is in view.
    const rows = Y => Math.floor(Y / TILE / CHUNK), reach = view.halfH * (Z.CAM_HEIGHT - WATER) / Z.CAM_HEIGHT;
    const from = rows(dist + view.camY - reach - 2), to = rows(dist + view.camY + reach - WATER * Z.TILT + 2);
    for (const [c, m] of chunks) if (c < from || c > to + 1) { discard(m); chunks.delete(c); }
    for (let c = from; c <= to; c++) {
      if (!chunks.has(c)) chunks.set(c, buildChunk(c));
      const { ground, lamps } = chunks.get(c);
      night[3] = dark * 0.5;
      Z.gl.draw(ground, Z.gl.matrix(0, -dist, 0), night);
      unlit[3] = clamp((dark - 0.75 * Z.hash(c, 5)) * 6, 0, 0.94);
      Z.gl.draw(lamps, Z.gl.matrix(0, -dist, 0), unlit);
    }
    // Build one chunk ahead while it is still out of sight.
    if (!chunks.has(to + 1)) chunks.set(to + 1, buildChunk(to + 1));
  }

  return {
    GROUND, SEA, hit, solid, floor, buildable, drivable, sailable, exposed, site, reserve, airway, nearestRoute, draw,
    dispose() { for (const m of chunks.values()) discard(m); chunks.clear(); },
  };
};
