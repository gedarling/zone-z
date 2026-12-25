// Tiled ground with solid blocks standing on it.
//
// There are two heights that matter: the ground, which you fly over, and the tops
// of the blocks at flight height (z = 0), which you can't. The land is a grid of
// square cells, each four tiles. Outside corners of a block are cut at 45 degrees.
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
  // Long walls.
  canyon: { grain: [10, 40] },
  // Scattered bergs.
  floes: { grain: [9, 10] },
  // Bunkers and straight lanes, the same on both sides.
  fortress: { mirror: true },
};

Z.makeTerrain = level => {
  const { palette: P, seed } = level, theme = Z.THEMES[level.theme];
  const FW = Z.FIELD_W;
  const GROUND = -10, WATER = -12;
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

  const natural = memo((i, j) => {
    const x = mid(i), Y = mid(j);
    if (Y > level.length + 6 && Math.abs(x) < FW + 5) return false; // the boss's open arena
    const outside = clamp((Math.abs(x) - FW - 1) / 9, 0, 1); // the flanks are more built up
    if (theme.mirror) { // rectangular bunkers with streets between them, merging into solid walls
      const a = across(i), thick = density(Y) + 0.25 * outside;
      if (thick < 0.9 && (a % 4 === 3 || ((j % 6) + 6) % 6 === 5)) return false;
      if (rnd(a >> 2, Math.floor(j / 6), 10) > thick * 0.85 + (thick >= 0.9 ? 0.15 : 0)) return false;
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
      if (isBlock(i, j)) continue;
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

  // ---- Places for things to stand or fly -----------------------------------
  const wet = memo((i, j) => !!P.water && Math.abs(mid(i) - river(mid(j))) < 2.4 + noise(j / 4, 3, 61) * 2.4);
  // Pyramids on low plinths, for scenery.
  const plinth = memo((i, j) => !isBlock(i, j) && !wet(i, j) && rnd(i, j, 22) < 0.05);
  function buildable(x, Y, margin = 1.5) {
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([a, b]) => {
      const i = Math.floor((x + a * margin) / CELL), j = Math.floor((Y + b * margin) / CELL);
      return !isBlock(i, j) && !wet(i, j) && !plinth(i, j);
    });
  }
  // Follow the line of sight up from this spot at a few points in its trip down the
  // screen. Can the camera see it, and can a plane fly over where it appears?
  function exposed(x, Y) {
    if (Math.abs(x) > (FW - 0.9) * (Z.CAM_HEIGHT - GROUND) / Z.CAM_HEIGHT) return false;
    return [13, 6, -1].every(y => {
      const wy = y * (1 - GROUND / Z.CAM_HEIGHT) - GROUND * Z.TILT; // how far up the map it is when it appears at y
      return [GROUND * 0.7, GROUND * 0.35, 0].every(z => {
        const k = (Z.CAM_HEIGHT - z) / (Z.CAM_HEIGHT - GROUND);
        return !near(x * k, Y - wy + (wy + GROUND * Z.TILT) * k - z * Z.TILT, 0.9);
      });
    });
  }
  // The nearest good spot to (x, Y) for something that stands on the ground.
  function site(x, Y) {
    for (const far of [0, 8, 14]) for (let d = 0; d < FW * 2.4; d += 1) for (const dy of [0, 2, -2, 4, -4, 6, -6]) for (const s of d ? [1, -1] : [1]) {
      const tx = x + d * s, tY = Y + far + dy; // further along only if nothing nearer will do
      if (buildable(tx, tY) && exposed(tx, tY)) return { x: tx, Y: tY };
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

  // ---- Meshes --------------------------------------------------------------
  function buildChunk(n) {
    const out = [], line = Z.rgb(P.line), rim = Z.rgb(P.rim), white = Z.rgb('#f4f6fa');
    const [bright, front, dark] = P.wall.map(Z.rgb);
    // Colours are painted flat: every face uses the normal that the light hits squarely.
    const vertex = (p, r, g, b) => out.push(p[0], p[1], p[2], -0.51, 0.41, 0.756, r, g, b);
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
    function wall(p, q, z, stripes = 2) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / len, ny = (p[0] - q[0]) / len;
      const c = nx < -0.9 ? bright : nx > 0.9 ? dark : ny < 0 ? (nx < -0.1 ? mix(bright, front, 0.5) : nx > 0.1 ? mix(front, dark, 0.5) : front) : dark;
      const at = (t, h) => { const m = mix(p, q, t); return [m[0] + nx * 0.02, m[1] + ny * 0.02, h]; };
      face([p, q, [q[0], q[1], z], [p[0], p[1], z]], line);
      for (let k = 0; k < stripes; k++) {
        const a = (k + 0.07) / stripes, b = (k + 0.93) / stripes;
        face([at(a, p[2]), at(b, p[2]), at(b, z), at(a, z)], c);
      }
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

    const half = TILE / 2, SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let tj = n * CHUNK; tj < (n + 1) * CHUNK; tj++) for (let ti = -Math.ceil(EDGE / TILE); ti < EDGE / TILE; ti++) {
      const i = ti >> 1, j = tj >> 1, x = (ti + 0.5) * TILE, Y = (tj + 0.5) * TILE;
      const sx = ti & 1 ? 1 : -1, sy = tj & 1 ? 1 : -1; // which corner of its cell this tile is
      const box = (r, z) => [[x - r, Y - r, z], [x + r, Y - r, z], [x + r, Y + r, z], [x - r, Y + r, z]]; // anticlockwise from lower left
      const block = isBlock(i, j), trimmed = block && cut(i, j, sx, sy);

      if (!block || trimmed) {
        const water = !block && wet(i, j), z = water ? WATER : GROUND;
        const paint = water ? P.water : noise(x / 11, Y / 17, 51) > 0.72 ? P.accent : P.ground;
        // Quarter tiles share the shading, so shadow edges are finer than the grid.
        const c = pick(paint, ti, tj), b = box(half, z), m = [x, Y, z];
        face(b, line, lit(x, Y));
        const e = b.map((p, k) => mix(p, b[(k + 1) % 4], 0.5));
        for (let k = 0; k < 4; k++) {
          const quarter = [b[k], e[k], m, e[(k + 3) % 4]].map(p => { const q = mix(p, m, 0.05); return [q[0], q[1], q[2] + 0.03]; });
          face(quarter, c, lit((b[k][0] + x) / 2, (b[k][1] + Y) / 2));
        }
        if (water) SIDES.forEach(([a, d], k) => {
          const oi = (ti + a) >> 1, oj = (tj + d) >> 1;
          if (isBlock(oi, oj) || wet(oi, oj)) return;
          const top = box(half, GROUND);
          wall(top[(k + 1) % 4], top[k], WATER); // banks face inwards
        });
      }
      if (block) {
        let shape = box(half, 0);
        const drop = [[-1, -1], [1, -1], [1, 1], [-1, 1]].findIndex(([a, b]) => a === sx && b === sy);
        if (trimmed) shape = shape.filter((_, k) => k !== drop);
        // The middle of a big block is dimmer, so the eye goes to its edges.
        const inner = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => isBlock(i + a, j + b));
        tile(shape, pick(P.top, ti, tj), inner ? 0.8 : 1);
        // Walls and the bright rim go on every edge that has open air beyond it.
        shape.forEach((p, k) => {
          const q = shape[(k + 1) % shape.length], slant = p[0] !== q[0] && p[1] !== q[1];
          if (!slant) {
            const ox = (p[0] + q[0]) / 2 + (q[1] - p[1]) / TILE * 0.5, oy = (p[1] + q[1]) / 2 - (q[0] - p[0]) / TILE * 0.5;
            if (isBlock(Math.floor(ox / CELL), Math.floor(oy / CELL))) return;
          }
          wall(p, q, wet(Math.floor((p[0] + q[0]) / 2 / CELL + (q[1] - p[1]) / TILE * 0.1), Math.floor((p[1] + q[1]) / 2 / CELL - (q[0] - p[0]) / TILE * 0.1)) ? WATER : GROUND);
          // An even strip just inside the edge.
          const w = 0.24 / Math.hypot(q[0] - p[0], q[1] - p[1]), ix = (p[1] - q[1]) * w, iy = (q[0] - p[0]) * w;
          face([p, q, [q[0] + ix, q[1] + iy], [p[0] + ix, p[1] + iy]].map(v => [v[0], v[1], 0.06]), rim);
        });
        // Pyramids mark the middle of the bigger blocks.
        if (sx > 0 && sy > 0 && rnd(i, j, 23) < 0.22 && [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]].every(([a, b]) => isBlock(i + a, j + b))) pyramid((i + 1) * CELL, (j + 1) * CELL, 0.04, 1.6, 1.1);
      } else if (plinth(i, j) && sx > 0 && sy > 0) {
        const cx = mid(i), cy = mid(j), r = 1.7, z = GROUND + 1.2, b = [[cx - r, cy - r, z], [cx + r, cy - r, z], [cx + r, cy + r, z], [cx - r, cy + r, z]];
        b.forEach((p, k) => wall(p, b[(k + 1) % 4], GROUND));
        tile(b, Z.rgb(P.top[0]), 0.8);
        pyramid(cx, cy, z + 0.05, 1.3, 1.3);
      }
    }
    return Z.gl.mesh(out);
  }

  const chunks = new Map();
  function draw(dist, view) {
    // The ground is further away than flight height, so more of it is in view.
    const rows = Y => Math.floor(Y / TILE / CHUNK), reach = view.halfH * (Z.CAM_HEIGHT - WATER) / Z.CAM_HEIGHT;
    const from = rows(dist + view.camY - reach - 2), to = rows(dist + view.camY + reach - WATER * Z.TILT + 2);
    for (const [c, m] of chunks) if (c < from || c > to + 1) { Z.gl.free(m); chunks.delete(c); }
    for (let c = from; c <= to; c++) {
      if (!chunks.has(c)) chunks.set(c, buildChunk(c));
      Z.gl.draw(chunks.get(c), Z.gl.matrix(0, -dist, 0));
    }
    // Build one chunk ahead while it is still out of sight.
    if (!chunks.has(to + 1)) chunks.set(to + 1, buildChunk(to + 1));
  }

  return {
    GROUND, hit, solid, buildable, exposed, site, airway, nearestRoute, draw,
    dispose() { for (const m of chunks.values()) Z.gl.free(m); chunks.clear(); },
  };
};
