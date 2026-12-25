// Blocks, ramps and towers on a diagonal grid of tiles, seen from a tilted camera.
//
// Tiles are diamonds, twice as wide as they are tall. Tile (i, j) has its lowest
// corner at x = (i - j) * TW, Y = (i + j) * TH. Four tiles make a cell, and each
// cell is one kind of ground: peak, shelf, floor, water or pit.
//
// Only peaks reach flight height (z = 0), so only peaks are solid. The camera tilt
// moves lower things down the screen but leaves flight height alone, so a peak's
// bright rim is its exact collision edge.
'use strict';

Z.hash = (a, b = 0, c = 0) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

Z.makeTerrain = level => {
  const { palette: P, seed } = level;
  const FW = Z.FIELD_W, TILT = Z.TILT;
  const FLOOR = -11, SHELF = -6, WATER = -13.5, PIT = -18, STEP = 2.2;
  const TW = 1.5, TH = 0.9, CW = TW * 2, CH = TH * 2; // half-sizes of a tile and of a cell
  const EDGE = Math.max(48, Z.gl.view.halfW + 5); // how far to each side the ground is drawn
  const CHUNK = 20; // tile rows per mesh
  const rnd = (a, b, c = 0) => Z.hash(a, b, seed * 97 + c);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const memo = make => {
    const known = new Map();
    return (i, j) => {
      const key = i * 65536 + j;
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
  const layered = (x, y, size, k) => noise(x / size, y / size, k) * 0.68 + noise(x / size * 2.3, y / size * 2.3, k + 1) * 0.32;

  // ---- The lie of the land -------------------------------------------------
  // level.land is [distance, ruggedness 0-1] keyframes.
  function ruggedness(Y) {
    const L = level.land;
    for (let i = 1; i < L.length; i++) if (Y < L[i][0]) {
      const t = clamp((Y - L[i - 1][0]) / (L[i][0] - L[i - 1][0]), 0, 1);
      return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t;
    }
    return L[L.length - 1][1];
  }
  // Winding routes that are always kept clear of peaks: one on a narrow field,
  // two on a wide one, so peaks fork the way instead of funnelling it.
  const routeCount = FW >= 16 ? 2 : 1;
  function route(k, Y) {
    const reach = FW - 5, p = seed * 1.7 + k * 2.6;
    return clamp(Math.sin(Y / (41 - k * 9) + p) * reach * 0.62 + Math.sin(Y / (17 + k * 4) + p * 2) * reach * 0.26, -reach, reach);
  }
  const clearance = (k, Y) => 3.7 + noise(Y / 19, k * 7.7, 60) * 2;
  function nearestRoute(x, Y) {
    let best = route(0, Y);
    for (let k = 1; k < routeCount; k++) if (Math.abs(route(k, Y) - x) < Math.abs(best - x)) best = route(k, Y);
    return best;
  }
  const river = Y => Math.sin(Y / 47 + seed) * 13 + Math.sin(Y / 21 + seed * 3) * 5;

  // ---- Cells ---------------------------------------------------------------
  const cellX = (i, j) => (i - j) * CW, cellY = (i, j) => (i + j + 1) * CH; // centre
  const cellAt = (x, Y) => [Math.floor((Y / CH + x / CW) / 2), Math.floor((Y / CH - x / CW) / 2)];
  // Does a band of half-width `half` around x at height Y touch the cell?
  const bandTouches = (i, j, x, Y, half) => {
    const across = CW * (1 - Math.abs(Y - cellY(i, j)) / CH);
    return across > 0 && Math.abs(x - cellX(i, j)) < half + across;
  };

  function naturalPeak(i, j) {
    const x = cellX(i, j), Y = cellY(i, j);
    if (Y > level.length + 6 && Math.abs(x) < FW + 5) return false; // the boss's open arena
    const outside = clamp((Math.abs(x) - FW - 1) / 9, 0, 1); // the flanks are higher
    if (layered(x, Y * 1.3, 16, 10) < 0.8 - 0.36 * ruggedness(Y) - 0.22 * outside) return false;
    for (let k = 0; k < routeCount; k++) for (const dy of [-1.2, -0.6, 0, 0.6, 1.2]) {
      if (bandTouches(i, j, route(k, Y + dy), Y + dy, clearance(k, Y + dy))) return false;
    }
    return true;
  }
  const changed = new Map(); // cells opened or filled below
  const natural = memo(naturalPeak);
  const isPeak = (i, j) => { const c = changed.get(i * 65536 + j); return c === undefined ? natural(i, j) : c; };
  const solid = (x, Y) => { const [i, j] = cellAt(x, Y); return isPeak(i, j); };
  const RAYS = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * Math.PI * 2), Math.sin(i / 16 * Math.PI * 2)]);
  const near = (x, Y, r) => solid(x, Y) || RAYS.some(([cx, cy]) => solid(x + cx * r, Y + cy * r));

  // Gaps between peaks can look like a way through and then close up, or lead out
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
  // Every cell that touches a box around (x, Y).
  function* cellsNear(x, Y, dx, dy) {
    const s0 = Math.floor((Y - dy) / CH) - 2, s1 = Math.ceil((Y + dy) / CH) + 1;
    for (let s = s0; s <= s1; s++) for (let d = Math.floor((x - dx) / CW) - 1; d <= Math.ceil((x + dx) / CW) + 1; d++) {
      if (!((s + d) & 1)) yield [(s + d) / 2, (s - d) / 2];
    }
  }
  (() => {
    let found = survey();
    for (let pass = 0; pass < 12 && found.tips.length; pass++) {
      let busyUntil = -1;
      for (const [tx, tY] of found.tips) {
        if (tY < busyUntil) continue; // one cut per stretch, then look again
        for (let x = tx, Y = tY - 1; Y <= LAST; Y++) {
          for (const [i, j] of cellsNear(x, Y, 3, 1)) if (isPeak(i, j) && bandTouches(i, j, x, Y, 2.6)) changed.set(i * 65536 + j, false);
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
      const [i, j] = cellAt(c - SIDE, Y), x = cellX(i, j), mid = cellY(i, j);
      if (isPeak(i, j)) continue;
      let free = true;
      for (let y = Math.max(0, Math.floor(mid - 4)); y <= Math.min(LAST, mid + 4) && free; y++) for (let k = 0; k < COLS; k++) {
        if (leads[y * COLS + k] && Math.abs(k - SIDE - x) / (CW + 2) + Math.abs(y - mid) / (CH + 1.6) < 1) { free = false; break; }
      }
      if (free) changed.set(i * 65536 + j, true);
    }
  })();

  // Raised walkways zigzag across the zone at each viaduct.
  function onWalkway(i, j) {
    const d = i - j, s = i + j, k = ((d % 8) + 8) % 8;
    return level.viaducts.some(V => s === Math.round(V / CH / 2) * 2 + Math.abs(k - 4));
  }
  const wet = (i, j) => P.water && Math.abs(cellX(i, j) - river(cellY(i, j))) < 2.6 + noise(cellY(i, j) / 15, 3, 61) * 2.6;
  const kind = memo((i, j) => {
    if (isPeak(i, j)) return 'peak';
    if (onWalkway(i, j)) return 'shelf';
    if (wet(i, j)) return 'water';
    if (layered(cellX(i, j), cellY(i, j) * 1.3, 17, 20) > 0.57) return 'shelf';
    return rnd(i, j, 21) < 0.035 ? 'pit' : 'floor';
  });
  const BASE = { peak: 0, shelf: SHELF, floor: FLOOR, water: WATER, pit: PIT };

  // What stands on each cell: a base height, plus maybe a ramp, tower or cone.
  const cell = memo((i, j) => {
    const type = kind(i, j), c = { type, z: BASE[type], ramp: 0, cone: 0, tower: -1, towerZ: 0 };
    const luck = rnd(i, j, 22);
    if (type === 'peak') {
      // Steps above flight height stay well inside, so they never hide the real edge.
      let deep = true;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (kind(i + a, j + b) !== 'peak') deep = false;
      if (deep) c.z = STEP * Math.floor(noise(cellX(i, j) / 9, cellY(i, j) / 6, 23) * 2.6);
      else if (luck < 0.1) c.cone = 1.9;
    } else if (type === 'shelf') {
      // Ramps run down towards the camera, where you can see them.
      if (luck < 0.45 && kind(i - 1, j) === 'floor' && kind(i + 1, j) === 'shelf') c.ramp = 1;
      else if (luck > 0.55 && kind(i, j - 1) === 'floor' && kind(i, j + 1) === 'shelf') c.ramp = 2;
    } else if (type === 'floor') {
      if (luck < 0.045) { c.z += 1.6; c.cone = 2.6; }
      else if (luck < 0.15) { c.tower = Math.floor(rnd(i, j, 24) * 4); c.towerZ = FLOOR + 2 + rnd(i, j, 25) * 6; }
    }
    return c;
  });
  // Heights of a tile's corners, in the order (i, j), (i+1, j), (i+1, j+1), (i, j+1).
  function corners(i, j) {
    const c = cell(i >> 1, j >> 1), a = i & 1, b = j & 1;
    if (c.ramp) {
      const at = c.ramp === 1 ? [a, a + 1, a + 1, a] : [b, b, b + 1, b + 1];
      return at.map(v => FLOOR + (SHELF - FLOOR) * v / 2);
    }
    const z = c.tower === a + b * 2 ? c.towerZ : c.z;
    return [z, z, z, z];
  }
  function surface(x, Y) {
    const u = (Y / TH + x / TW) / 2, v = (Y / TH - x / TW) / 2, i = Math.floor(u), j = Math.floor(v);
    const [a, b, , d] = corners(i, j);
    return a + (b - a) * (u - i) + (d - a) * (v - j);
  }

  // ---- Collision -----------------------------------------------------------
  // Does a circle at world (x, Y) touch a peak? Returns the push that clears it.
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
      search: for (let d = 0.5; d < 9; d += 0.5) for (const [cx, cy] of RAYS) if (!solid(x + cx * d, Y + cy * d)) { nx = cx; ny = cy; break search; }
    }
    let depth = 0.12;
    while (depth < 4 && near(x + nx * depth, Y + ny * depth, r)) depth += 0.12;
    return { nx, ny, depth };
  }

  // ---- Places for things to stand or fly -----------------------------------
  // Level, dry ground with room around it?
  function buildable(x, Y, margin = 1.7) {
    const z = surface(x, Y);
    if (z !== FLOOR && z !== SHELF) return false;
    return [[margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([cx, cy]) => surface(x + cx, Y + cy) === z);
  }
  // Can the camera see this spot, and can a plane fly over where it appears?
  function exposed(x, Y) {
    if (Math.abs(x) > FW - 0.9) return false;
    const z = surface(x, Y);
    for (const dx of [-1, 0, 1]) for (let up = 0.6; z + up < 4.5; up += 0.6) if (surface(x + dx, Y - 1 - up * TILT) > z + up) return false;
    return [0, -4].every(d => !near(x, Y + z * TILT + d, 0.8));
  }
  // The nearest good spot to (x, Y) for something that stands on the ground.
  function site(x, Y) {
    for (const far of [0, 8, 14]) for (let d = 0; d < FW * 2; d += 1) for (const dy of [0, 2, -2, 4, -4, 6, -6]) for (const s of d ? [1, -1] : [1]) {
      const tx = x + d * s, tY = Y + far + dy; // further along only if nothing nearer will do
      if (Math.abs(tx) <= FW - 0.9 && buildable(tx, tY) && exposed(tx, tY)) return { x: tx, Y: tY };
    }
    return { x: nearestRoute(x, Y), Y };
  }
  // Keep a flyer that travels with the terrain out over open air.
  function airway(x, Y, sway = 0) {
    for (const dy of [0, 5]) for (const dx of [-sway, 0, sway]) {
      if (near(x + dx, Y + dy, 0.9)) return { x: nearestRoute(x, Y), sway: Math.min(sway, 2.6) };
    }
    return { x, sway };
  }
  // The open gap around the nearest route, for gates.
  function gap(x, Y) {
    const c = nearestRoute(x, Y);
    const reach = s => { let d = 2; while (d < 9 && !solid(c + s * d, Y)) d += 0.2; return c + s * d; };
    return [reach(-1), reach(1)];
  }

  // ---- Meshes --------------------------------------------------------------
  function buildChunk(n) {
    const out = [], line = Z.rgb(P.line);
    // Colours are painted flat: every face uses the normal that the light hits squarely.
    const vertex = (p, r, g, b) => out.push(p[0], p[1], p[2], -0.51, 0.41, 0.756, r, g, b);
    function face(points, c, shade) {
      const k = shade / 1.12, r = c[0] * k, g = c[1] * k, b = c[2] * k;
      for (let i = 2; i < points.length; i++) { vertex(points[0], r, g, b); vertex(points[i - 1], r, g, b); vertex(points[i], r, g, b); }
    }
    const at = (i, j, z) => [(i - j) * TW, (i + j) * TH, z];
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

    // Light comes from the left, so tall things shade what lies to their right.
    function lit(x, Y, z) {
      for (let d = 1; d <= 5; d++) if (surface(x - d * 1.5, Y + d * 0.3) > z + 0.4 + d * 1.5) return 0.52;
      return 1;
    }
    // A vertical wall under one tile edge, from its top (pt, qt) to its foot (pz, qz):
    // two painted stripes on a dark backing.
    function wall(pt, qt, pz, qz, color, shade) {
      const pb = [pt[0], pt[1], pz], qb = [qt[0], qt[1], qz];
      face([pt, qt, qb, pb], line, shade);
      const top = t => mix(pt, qt, t), foot = t => mix(pb, qb, t), lift = p => [p[0], p[1] - 0.02, p[2]];
      face([top(0.07), top(0.93), foot(0.93), foot(0.07)].map(lift), color, shade);
    }
    const bright = Z.rgb(P.wall[0]), dark = Z.rgb(P.wall[1]), rim = Z.rgb(P.rim), white = Z.rgb('#f4f6fa');

    for (let s = n * CHUNK; s < (n + 1) * CHUNK; s++) for (let d = -Math.ceil(EDGE / TW); d <= EDGE / TW; d++) {
      if ((s + d) & 1) continue;
      const i = (s + d) / 2, j = (s - d) / 2, c = cell(i >> 1, j >> 1), z = corners(i, j);
      const p = [at(i, j, z[0]), at(i + 1, j, z[1]), at(i + 1, j + 1, z[2]), at(i, j + 1, z[3])];
      const x = d * TW, Y = (s + 1) * TH, mid = (z[0] + z[2]) / 2;
      const shade = lit(x, Y, mid);

      // Top: a tile inset on a dark backing, which shows through as the grid.
      const m = [x, Y, mid + 0.02], inset = c.type === 'peak' ? 0.94 : 0.92;
      face(p, line, shade);
      let list = P[c.type === 'peak' ? 'top' : c.type === 'shelf' ? 'mid' : c.type === 'water' ? 'water' : c.type === 'pit' ? 'pit' : 'ground'];
      if (c.type === 'floor' && c.tower < 0 && !c.cone && noise(x / 9, Y / 6, 51) > 0.74) list = P.accent;
      const slope = c.ramp === 1 ? 1.18 : c.ramp === 2 ? 0.8 : 1; // ramps catch the light like walls do
      face(p.map(q => { const r = mix(m, q, inset); return [r[0], r[1], r[2] + 0.02]; }), Z.rgb(list[Math.floor(rnd(i, j, 30) * list.length)]), shade * slope);

      // Walls. Only the two faces towards the camera can be seen.
      const right = corners(i, j - 1), left = corners(i - 1, j);
      if (z[0] > right[3] || z[1] > right[2]) wall(p[0], p[1], Math.min(z[0], right[3]), Math.min(z[1], right[2]), dark, 1);
      if (z[0] > left[1] || z[3] > left[2]) wall(p[0], p[3], Math.min(z[0], left[1]), Math.min(z[3], left[2]), bright, lit(x - TW, Y - TH, (z[0] + left[1]) / 2));

      // The bright rim marks exactly where a peak becomes solid.
      if (c.type === 'peak') [[i, j - 1], [i + 1, j], [i, j + 1], [i - 1, j]].forEach(([a, b], k) => {
        if (isPeak(a >> 1, b >> 1)) return;
        const q = p[k], r = p[(k + 1) % 4], up = v => [v[0], v[1], v[2] + 0.06];
        face([q, r, mix(r, m, 0.2), mix(q, m, 0.2)].map(up), rim, 1);
      });

      // A faceted cone in the middle of the cell.
      if (c.cone && (i & 1) && (j & 1)) {
        const cx = x, cy = Y - TH, z0 = c.z + 0.05, R = 0.66;
        const ring = (a, r, h) => [cx + Math.cos(a) * CW * r, cy + Math.sin(a) * CH * r, z0 + h];
        for (let k = 0; k < 10; k++) {
          const a = k / 10 * 6.2832, b = (k + 1) / 10 * 6.2832, side = 0.74 - 0.38 * Math.cos((a + b) / 2);
          const lower = [ring(a, R, 0), ring(b, R, 0), ring(b, R * 0.55, c.cone * 0.6), ring(a, R * 0.55, c.cone * 0.6)];
          face(lower, white, side * 0.92);
          face([lower[3], lower[2], [cx, cy, z0 + c.cone]], white, side);
        }
      }
    }
    return Z.gl.mesh(out);
  }

  const chunks = new Map();
  function draw(dist, view) {
    // Low ground is drawn further down the screen, so look further ahead for it.
    const rows = Y => Math.floor(Y / TH / CHUNK);
    const from = rows(dist + view.bottom - 6), to = rows(dist + view.top - PIT * TILT + 2);
    for (const [c, m] of chunks) if (c < from || c > to + 1) { Z.gl.free(m); chunks.delete(c); }
    for (let c = from; c <= to; c++) {
      if (!chunks.has(c)) chunks.set(c, buildChunk(c));
      Z.gl.draw(chunks.get(c), Z.gl.matrix(0, -dist, 0));
    }
    // Build one chunk ahead while it is still out of sight.
    if (!chunks.has(to + 1)) chunks.set(to + 1, buildChunk(to + 1));
  }

  return {
    hit, solid, surface, buildable, exposed, site, airway, gap, nearestRoute, draw,
    DEEPEST: FLOOR, // lowest ground that anything stands on
    dispose() { for (const m of chunks.values()) Z.gl.free(m); chunks.clear(); },
  };
};
