// Low-poly landscape in four layers: river, valley floor, shelves and peaks.
//
// Only peaks reach flight height (z = 0), so only peaks are solid. Each layer is
// a field of numbers on a grid, "inside" where the number is above zero, and
// straight between grid points. The meshes and hit() both use that same field,
// so a peak's bright rim is its exact collision edge.
'use strict';

Z.hash = (a, b = 0, c = 0) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

Z.makeTerrain = level => {
  const { palette: P, seed } = level;
  const FW = Z.FIELD_W;
  const FLOOR = -16, SHELF = -8, WATER = -17.4;
  const CELL = 2.5, CHUNK = 20, GROUND = 4;
  const HALF = Math.max(28, Math.ceil((Z.gl.view.halfW * 1.42 + 4) / CELL)); // grid columns each side of the centre
  const EDGE = CELL * HALF;
  const rnd = (a, b, c = 0) => Z.hash(a, b, seed * 97 + c);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const chunks = new Map();

  // ---- Noise ---------------------------------------------------------------
  function noise(x, y, k) {
    const i = Math.floor(x), j = Math.floor(y);
    let u = x - i, v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = rnd(i, j, k), b = rnd(i + 1, j, k), c = rnd(i, j + 1, k), d = rnd(i + 1, j + 1, k);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const layered = (x, y, size, k) => noise(x / size, y / size, k) * 0.62 + noise(x / size * 2.3, y / size * 2.3, k + 1) * 0.27 + noise(x / size * 5, y / size * 5, k + 2) * 0.11;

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
  // two on a wide one, so mountains fork the way instead of funnelling it.
  const routeCount = FW >= 16 ? 2 : 1;
  function route(k, Y) {
    const reach = FW - 5, p = seed * 1.7 + k * 2.6;
    return clamp(Math.sin(Y / (41 - k * 9) + p) * reach * 0.62 + Math.sin(Y / (17 + k * 4) + p * 2) * reach * 0.26, -reach, reach);
  }
  const clearance = (k, Y) => 4.4 + noise(Y / 19, k * 7.7, 60) * 2.6;
  function nearestRoute(x, Y) {
    let best = route(0, Y);
    for (let k = 1; k < routeCount; k++) if (Math.abs(route(k, Y) - x) < Math.abs(best - x)) best = route(k, Y);
    return best;
  }
  const river = Y => Math.sin(Y / 47 + seed) * 13 + Math.sin(Y / 21 + seed * 3) * 5;
  const riverDepth = (x, Y) => 3.2 + noise(Y / 15, 3, 61) * 2.6 - Math.abs(x - river(Y));
  const road = Y => Math.sin(Y / 60 + seed * 2.2) * 17 + Math.sin(Y / 26 + seed) * 4;

  // Peak values straight from the noise, before dead ends are closed.
  const LAST = Math.ceil((level.length + 30) / CELL); // beyond this row lies the boss's open arena
  const lanes = new Map(); // row -> extra ways through, as [x, half-width]
  const natural = new Map(); // the slow part, kept because rows are read many times
  function naturalPeaks(j) {
    let out = natural.get(j);
    if (out) return out;
    const Y = j * CELL, rug = ruggedness(Y), arena = clamp((Y - level.length) / 25, 0, 1);
    out = new Float32Array(HALF * 2 + 1);
    for (let i = -HALF; i <= HALF; i++) {
      const x = i * CELL;
      const outside = clamp((Math.abs(x) - FW - 1) / 9, 0, 1); // the flanks are more mountainous
      let v = (layered(x, Y, 15, 10) - (0.84 - 0.38 * rug - 0.25 * outside)) * 26;
      for (let k = 0; k < routeCount; k++) v = Math.min(v, Math.abs(x - route(k, Y)) - clearance(k, Y));
      if (Math.abs(x) < FW + 3) v = Math.min(v, 30 - arena * 32);
      out[i + HALF] = v;
    }
    natural.set(j, out);
    return out;
  }
  function rawPeaks(j) {
    const cuts = lanes.get(j);
    if (!cuts) return naturalPeaks(j);
    const out = naturalPeaks(j).slice();
    for (const [x, half] of cuts) for (let i = -HALF; i <= HALF; i++) out[i + HALF] = Math.min(out[i + HALF], Math.abs(i * CELL - x) - half);
    return out;
  }
  // Gaps between mountains can look like a way through and then close up, or lead
  // out of the field. Working back from the end of the zone finds every place you
  // can't fly on from. Long dead ends are cut through to rejoin the main route;
  // the short notches left over are filled with rock.
  const REACH = Math.floor((FW - 0.9) / CELL); // outermost grid column you can fly along
  const slip = j => (j & 1 ? 2 : 1); // how far sideways the plane can get, in columns per row
  function survey() {
    const clear = [], leads = [];
    const isClear = (j, i) => clear[j].has(i);
    const steps = (j, i) => { // columns in row j + 1 that can be reached from column i
      const to = [];
      for (const s of [-1, 1]) for (let d = s < 0 ? 0 : 1; d <= slip(j) && isClear(j, i + s * d); d++) if (isClear(j + 1, i + s * d)) to.push(i + s * d);
      return to;
    };
    for (let j = 0; j <= LAST; j++) {
      const v = rawPeaks(j), open = i => v[i + HALF] <= 0;
      clear[j] = new Set();
      for (let i = -REACH; i <= REACH; i++) if (open(i) && open(i - 1) && open(i + 1)) clear[j].add(i);
    }
    leads[LAST] = clear[LAST];
    for (let j = LAST - 1; j >= 0; j--) {
      leads[j] = new Set();
      for (const i of clear[j]) if (steps(j, i).some(k => leads[j + 1].has(k))) leads[j].add(i);
    }
    // Follow each dead end up to its tip, keeping count of how long it is.
    const tips = [];
    let length = new Map();
    for (let j = 0; j < LAST; j++) {
      const next = new Map();
      for (const i of clear[j]) {
        if (leads[j].has(i)) continue;
        const n = (length.get(i) || 0) + 1, to = steps(j, i);
        if (!to.length && n >= 3) tips.push({ i, j });
        for (const k of to) if (!leads[j + 1].has(k)) next.set(k, Math.max(next.get(k) || 0, n));
      }
      length = next;
    }
    return { leads, tips };
  }
  const { leads } = (() => {
    let found = survey();
    for (let pass = 0; pass < 10 && found.tips.length; pass++) {
      let busyUntil = -1;
      for (const { i, j } of found.tips) {
        if (j < busyUntil) continue; // one cut per stretch, then look again
        let x = i * CELL;
        for (let k = j - 1; k <= LAST; k++) {
          if (!lanes.has(k)) lanes.set(k, []);
          lanes.get(k).push([x, 4 + noise(k / 5, i, 62) * 1.6]);
          if (k > j + 1 && Math.abs(x - nearestRoute(x, k * CELL)) < 3) { busyUntil = k; break; }
          x += clamp(nearestRoute(x, k * CELL) - x, -1.7, 1.7) + (noise(k / 3, i, 63) - 0.5) * 0.8;
        }
      }
      found = survey();
    }
    return found;
  })();
  const isFilled = (j, i, v) => j >= 0 && j < LAST && Math.abs(i) <= REACH && v[i + HALF] <= 0 && ![-1, 0, 1].some(d => leads[j].has(i + d));
  // One row of grid values for both upper layers.
  const rows = new Map();
  function row(j) {
    let r = rows.get(j);
    if (r) return r;
    const Y = j * CELL, near = [j - 1, j, j + 1].map(rawPeaks);
    // Rock here, whether from the noise or filled in? The filled edge carries on past the field.
    const rock = (n, i) => near[n][i + HALF] > 0 || isFilled(j + n - 1, i, near[n]) || (Math.abs(i) > REACH && Math.abs(i) <= REACH + 3 && isFilled(j + n - 1, Math.sign(i) * REACH, near[n]));
    r = { peak: near[1].slice(), shelf: new Float32Array(HALF * 2 + 1) };
    for (let i = -HALF; i <= HALF; i++) {
      const x = i * CELL;
      let v = r.peak[i + HALF];
      if (v <= 0 && Math.abs(i) < HALF && rock(1, i)) { // low at its edges, higher inside
        let around = 0;
        for (let n = 0; n < 3; n++) for (let d = -1; d <= 1; d++) if (rock(n, i + d)) around++;
        v = 0.3 + (around / 9) ** 2 * 2.4 + noise(x / 5, Y / 5, 48);
      }
      // Avoid exact zeros, which would make zero-length edges.
      r.peak[i + HALF] = v || -0.01;
      r.shelf[i + HALF] = Math.max(v + 3.6 + noise(x / 7, Y / 7, 14) * 4, (layered(x, Y, 19, 20) - 0.56) * 26) || -0.01;
    }
    rows.set(j, r);
    return r;
  }

  // Value at any point. Each grid square is two flat triangles, split the same
  // way the mesh splits them.
  const flipped = (i, j) => ((i + j) & 1) === 0;
  function value(kind, x, Y) {
    const gx = clamp(x / CELL, -HALF, HALF - 0.001), gy = Y / CELL;
    const i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j;
    const lo = row(j)[kind], hi = row(j + 1)[kind], n = i + HALF;
    const a = lo[n], b = lo[n + 1], c = hi[n], d = hi[n + 1];
    if (flipped(i, j)) return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
  }
  function uphill(kind, x, Y) {
    const gx = value(kind, x + 1.3, Y) - value(kind, x - 1.3, Y), gy = value(kind, x, Y + 1.3) - value(kind, x, Y - 1.3);
    const len = Math.hypot(gx, gy) || 1;
    return [gx / len, gy / len];
  }

  // ---- Collision -----------------------------------------------------------
  const RAYS = Array.from({ length: 12 }, (_, i) => [Math.cos(i / 12 * Math.PI * 2), Math.sin(i / 12 * Math.PI * 2)]);
  // Does a circle at world (x, Y) touch a peak? Returns the push that clears it.
  function hit(x, Y, r = 0) {
    const centre = value('peak', x, Y) > 0;
    if (!r) return centre ? { nx: 0, ny: 0, depth: 0 } : null;
    let sx = 0, sy = 0, count = centre ? 1 : 0;
    for (const [cx, cy] of RAYS) if (value('peak', x + cx * r, Y + cy * r) > 0) { sx -= cx; sy -= cy; count++; }
    if (!count) return null;
    let len = Math.hypot(sx, sy);
    if (centre || len < 0.3) { const g = uphill('peak', x, Y); sx = -g[0]; sy = -g[1]; len = 1; }
    const nx = sx / len, ny = sy / len;
    let depth = 0.12;
    const touching = d => value('peak', x + nx * d, Y + ny * d) > 0 || RAYS.some(([cx, cy]) => value('peak', x + nx * d + cx * r, Y + ny * d + cy * r) > 0);
    while (depth < 4 && touching(depth)) depth += 0.12;
    return { nx, ny, depth };
  }

  // ---- Heights below flight level ------------------------------------------
  function groundCorner(i, j) {
    const x = i * GROUND + (rnd(i, j, 22) - 0.5) * 1.9, Y = j * GROUND + (rnd(i, j, 23) - 0.5) * 1.9;
    const wet = P.water && riverDepth(x, Y) > 0;
    return [x, Y, wet ? WATER : FLOOR + (layered(x, Y, 12, 30) - 0.5) * P.relief + (rnd(i, j, 24) - 0.5) * 0.9, wet];
  }
  const shelfHeight = (x, Y) => SHELF + (noise(x / 6, Y / 6, 33) - 0.5) * 2.4;
  function surface(x, Y) {
    if (value('shelf', x, Y) > 0) return shelfHeight(x, Y);
    const i = Math.floor(x / GROUND), j = Math.floor(Y / GROUND);
    return Math.max(groundCorner(i, j)[2], groundCorner(i + 1, j)[2], groundCorner(i, j + 1)[2], groundCorner(i + 1, j + 1)[2]);
  }
  // Level, dry ground well away from cliffs?
  function buildable(x, Y, margin = 2.2) {
    if (P.water && riverDepth(x, Y) > -2) return false;
    const here = value('shelf', x, Y) > 0;
    for (const [cx, cy] of [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]]) {
      if (value('peak', x + cx, Y + cy) > -0.8 || (value('shelf', x + cx, Y + cy) > 0) !== here) return false;
    }
    return true;
  }
  // Is the place where it appears at flight height within reach and clear of peaks?
  function exposed(x, Y) {
    const px = x * Z.CAM_HEIGHT / (Z.CAM_HEIGHT - surface(x, Y) - 0.5);
    return Math.abs(px) <= FW - 0.9 && [0, -4].every(d => value('peak', px, Y + d) <= -0.8);
  }
  // The nearest good spot to (x, Y) for something that stands on the ground.
  function site(x, Y) {
    const limit = FW * 1.2;
    for (let d = 0; d < 26; d += 1.3) for (const dy of [0, 3, -3]) for (const s of d ? [1, -1] : [1]) {
      const tx = x + d * s;
      if (Math.abs(tx) < limit && buildable(tx, Y + dy) && exposed(tx, Y + dy)) return { x: tx, Y: Y + dy };
    }
    return { x: nearestRoute(x, Y), Y };
  }
  // Keep a flyer that travels with the terrain out over open air.
  function airway(x, Y, sway = 0) {
    for (const dy of [0, 5]) for (const dx of [-sway, 0, sway]) {
      if (value('peak', x + dx, Y + dy) > -0.8) return { x: nearestRoute(x, Y), sway: Math.min(sway, 2.6) };
    }
    return { x, sway };
  }
  // The open gap around the nearest route, for gates.
  function gap(x, Y) {
    const c = nearestRoute(x, Y);
    const reach = s => { let d = 2; while (d < 9 && value('peak', c + s * d, Y) <= 0) d += 0.2; return c + s * d; };
    return [reach(-1), reach(1)];
  }

  // ---- Meshes --------------------------------------------------------------
  function buildChunk(c) {
    const out = [];
    const Y0 = c * CHUNK, Y1 = Y0 + CHUNK;
    const pick = (list, a, b) => list[Math.floor(rnd(Math.round(a), Math.round(b), 30) * list.length)];

    function tri(a, b, d, hex, shade = 1) {
      const u0 = b[0] - a[0], u1 = b[1] - a[1], u2 = b[2] - a[2], v0 = d[0] - a[0], v1 = d[1] - a[1], v2 = d[2] - a[2];
      let nx = u1 * v2 - u2 * v1, ny = u2 * v0 - u0 * v2, nz = u0 * v1 - u1 * v0;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-6) return;
      const k = (nz < 0 ? -1 : 1) / len;
      nx *= k; ny *= k; nz *= k;
      const col = Z.rgb(hex), r = col[0] * shade, g = col[1] * shade, bl = col[2] * shade;
      out.push(a[0], a[1], a[2], nx, ny, nz, r, g, bl, b[0], b[1], b[2], nx, ny, nz, r, g, bl, d[0], d[1], d[2], nx, ny, nz, r, g, bl);
    }
    const quad = (a, b, d, e, hex, shade) => { tri(a, b, d, hex, shade); tri(a, d, e, hex, shade); };

    // Light comes from the upper left, so high ground shades what lies to its lower right.
    function shadow(x, Y, onShelf) {
      if (value('peak', x - 2.6, Y + 2.2) > 0 || value('peak', x - 5, Y + 4.2) > 0) return 0.62;
      if (!onShelf && value('shelf', x - 2.4, Y + 2) > 0) return 0.76;
      return 1;
    }

    // Valley floor and river
    for (let j = Y0 / GROUND; j < Y1 / GROUND; j++) for (let i = -Math.ceil(EDGE / GROUND); i < Math.ceil(EDGE / GROUND); i++) {
      const a = groundCorner(i, j), b = groundCorner(i + 1, j), d = groundCorner(i, j + 1), e = groundCorner(i + 1, j + 1);
      (((i + j) & 1) ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]]).forEach((t, k) => {
        const x = (t[0][0] + t[1][0] + t[2][0]) / 3, Y = (t[0][1] + t[1][1] + t[2][1]) / 3;
        const wet = t[0][3] && t[1][3] && t[2][3], bank = !wet && (t[0][3] || t[1][3] || t[2][3]);
        tri(t[0], t[1], t[2], pick(wet ? P.water : bank ? P.bank : P.ground, i * 2 + k, j), shadow(x, Y, false));
      });
    }

    // Shelves and peaks: fill the inside of each field and hang cliffs from its edge.
    function layer(kind, height, colors, cliff, rim, rimWidth) {
      // Scatter points well inside the edge so the facets don't line up in a grid.
      const inside = p => {
        const loose = clamp((p.v - 1) / 2, 0, 1) * 1.7, i = Math.round(p.x / CELL), j = Math.round(p.Y / CELL);
        const x = p.x + (rnd(i, j, 45) - 0.5) * loose, Y = p.Y + (rnd(i, j, 46) - 0.5) * loose;
        return { x, Y, z: height(x, Y, p.v) };
      };
      const edgePoint = (p, q) => { // where the field crosses zero between two grid points
        const t = p.v / (p.v - q.v), x = p.x + (q.x - p.x) * t, Y = p.Y + (q.Y - p.Y) * t;
        return { x, Y, edge: true, z: height(x, Y, 0), up: uphill(kind, x, Y) };
      };
      for (let j = Y0 / CELL; j < Y1 / CELL; j++) {
        const lo = row(j)[kind], hi = row(j + 1)[kind];
        for (let i = -HALF; i < HALF; i++) {
          const n = i + HALF;
          if (lo[n] <= 0 && lo[n + 1] <= 0 && hi[n] <= 0 && hi[n + 1] <= 0) continue;
          const at = (ii, jj, v) => ({ x: ii * CELL, Y: jj * CELL, v });
          const a = at(i, j, lo[n]), b = at(i + 1, j, lo[n + 1]), d = at(i, j + 1, hi[n]), e = at(i + 1, j + 1, hi[n + 1]);
          (flipped(i, j) ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]]).forEach((t, half) => {
            const poly = [];
            for (let k = 0; k < 3; k++) {
              const p = t[k], q = t[(k + 1) % 3];
              if (p.v > 0) poly.push(inside(p));
              if (p.v > 0 !== q.v > 0) poly.push(edgePoint(p, q));
            }
            if (poly.length < 3) return;
            const pt = p => [p.x, p.Y, p.z], hex = pick(colors, i * 2 + half, j + (kind === 'peak' ? 500 : 900));
            const mx = (t[0].x + t[1].x + t[2].x) / 3, mY = (t[0].Y + t[1].Y + t[2].Y) / 3;
            const shade = kind === 'shelf' ? shadow(mx, mY, true) : 1;
            for (let k = 2; k < poly.length; k++) tri(pt(poly[0]), pt(poly[k - 1]), pt(poly[k]), hex, shade);
            const [p, q] = poly.filter(o => o.edge);
            if (!q) return;
            const inner = o => [o.x + o.up[0] * rimWidth, o.Y + o.up[1] * rimWidth, o.z + 0.1];
            const lip = o => [o.x, o.Y, o.z + 0.1];
            quad(lip(p), lip(q), inner(q), inner(p), rim, shade);
            for (let s = 1; s < cliff.length; s++) {
              const drop = (o, [d0, dz]) => {
                const rough = 0.75 + rnd(Math.round(o.x * 9), Math.round(o.Y * 9), s) * 0.5;
                return [o.x - o.up[0] * d0 * rough, o.Y - o.up[1] * d0 * rough, o.z + dz];
              };
              // Both points derive their roughness from position, so neighbours always meet.
              const top = s === 1 ? pt : o => { const r = 0.75 + rnd(Math.round(o.x * 9), Math.round(o.Y * 9), s - 1) * 0.5; return [o.x - o.up[0] * cliff[s - 1][0] * r, o.Y - o.up[1] * cliff[s - 1][0] * r, o.z + cliff[s - 1][1]]; };
              quad(top(p), top(q), drop(q, cliff[s]), drop(p, cliff[s]), P.wall[(s + (rnd(i, j, 41) > 0.7 ? 1 : 0)) % P.wall.length], shade);
            }
          });
        }
      }
    }
    layer('shelf', shelfHeight, P.mid, [[0, 0], [0.5, -3.2], [1.2, -3.8], [2, -11]], P.midRim, 0.22);
    // Peaks keep rising from their rim into ridges.
    const peakHeight = (x, Y, v) => (v <= 0 ? 0 : Math.min(5.5, v * 0.5) * (0.45 + noise(x / 4, Y / 4, 35) * 1.1));
    layer('peak', peakHeight, P.top, [[0, 0], [0.45, -2.8], [1.25, -3.3], [1.7, -7], [2.5, -7.5], [3.4, -19]], P.rim, 0.36);

    // ---- Landmarks
    function box(x, Y, w, h, z0, z1, hex, turn = 0, shade = 1) {
      const cs = Math.cos(turn), sn = Math.sin(turn);
      const p = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => [x + (a * cs - b * sn) / 2, Y + (a * sn + b * cs) / 2]);
      for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; quad([...p[k], z0], [...p[q], z0], [...p[q], z1], [...p[k], z1], hex, shade * 0.62); }
      quad([...p[0], z1], [...p[1], z1], [...p[2], z1], [...p[3], z1], hex, shade);
    }
    function cone(x, Y, r, z0, z1, sides, hex, shade = 1, lean = 0) {
      for (let k = 0; k < sides; k++) {
        const p = k / sides * 6.283 + x, q = (k + 1) / sides * 6.283 + x;
        tri([x + Math.cos(p) * r, Y + Math.sin(p) * r, z0], [x + Math.cos(q) * r, Y + Math.sin(q) * r, z0], [x + lean, Y + lean * 0.6, z1], hex, shade);
      }
    }
    const D = P.decor;
    const LANDMARKS = {
      scrub(x, Y, z, s, h) { for (let k = 0; k < 4; k++) cone(x + (h(k) - 0.5) * 4, Y + (h(k + 9) - 0.5) * 4, 0.35 + h(k + 5) * 0.4, z - 0.3, z + 0.7, 5, D.plant, s); },
      pines(x, Y, z, s, h) { for (let k = 0; k < 6; k++) cone(x + (h(k) - 0.5) * 6, Y + (h(k + 9) - 0.5) * 6, 0.6 + h(k + 5) * 0.4, z - 0.4, z + 2.4, 5, D.plant, s * (0.85 + h(k + 3) * 0.3)); },
      spires(x, Y, z, s, h) { for (let k = 0; k < 4; k++) cone(x + (h(k) - 0.5) * 4, Y + (h(k + 9) - 0.5) * 4, 0.5 + h(k + 5) * 0.6, z - 0.5, z + 1.5 + h(k + 2) * 2.5, 4, D.stone, s, h(k + 4) - 0.5); },
      crater(x, Y, z, s, h) {
        const r = 1.8 + h(1) * 1.4;
        for (let k = 0; k < 9; k++) {
          const p = k / 9 * 6.283, q = (k + 1) / 9 * 6.283, at = (a, m, zz) => [x + Math.cos(a) * r * m, Y + Math.sin(a) * r * m, zz];
          quad(at(p, 1.35, z), at(q, 1.35, z), at(q, 1, z + 0.6), at(p, 1, z + 0.6), D.stone, s);
          quad(at(p, 1, z + 0.6), at(q, 1, z + 0.6), at(q, 0.55, z + 0.05), at(p, 0.55, z + 0.05), D.stone, s * 0.5);
          tri(at(p, 0.55, z + 0.05), at(q, 0.55, z + 0.05), [x, Y, z + 0.05], D.stone, s * 0.35);
        }
      },
      town(x, Y, z, s, h) {
        const turn = h(20) * 1.5;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const k = a * 3 + b + 10;
          if (h(k) < 0.22) continue;
          const px = a * 2.2, py = b * 2.2, tall = 0.6 + h(k + 11) * D.tall;
          box(x + px * Math.cos(turn) - py * Math.sin(turn), Y + px * Math.sin(turn) + py * Math.cos(turn), 1.2 + h(k + 3) * 0.6, 1.2 + h(k + 6) * 0.6, z - 0.8, z + tall, h(k + 2) > 0.5 ? D.wall : D.roof, turn, s);
        }
      },
    };
    const STEP = 7;
    for (let j = Math.ceil(Y0 / STEP); j * STEP < Y1; j++) for (let i = 2 - Math.ceil(EDGE / STEP); i <= Math.ceil(EDGE / STEP) - 2; i++) {
      const h = k => rnd(i * 31 + k, j, 80);
      if (h(50) > 0.62) continue;
      const x = i * STEP + (h(51) - 0.5) * 5, Y = j * STEP + (h(52) - 0.5) * 5;
      if (!buildable(x, Y, 2.6) || Math.abs(x - road(Y)) < 3.4) continue;
      const settled = noise(x / 26, Y / 26, 90) > 0.62;
      LANDMARKS[settled ? 'town' : D.kinds[Math.floor(h(53) * D.kinds.length)]](x, Y, surface(x, Y), shadow(x, Y, value('shelf', x, Y) > 0), h);
    }

    // A road that keeps to the valley floor and passes under the shelves.
    if (D.road) for (let Y = Y0; Y < Y1; Y += 2) {
      const a = road(Y), b = road(Y + 2);
      if (P.water && (riverDepth(a, Y) > -0.5 || riverDepth(b, Y + 2) > -0.5)) { box((a + b) / 2, Y + 1, 2.2, 2.6, -15, -14.4, D.wall); continue; }
      const za = surface(a, Y), zb = surface(b, Y + 2);
      if (Math.abs(za - zb) > 3) continue;
      const s = shadow(a, Y, false);
      quad([a - 0.9, Y, za + 0.25], [a + 0.9, Y, za + 0.25], [b + 0.9, Y + 2, zb + 0.25], [b - 0.9, Y + 2, zb + 0.25], D.road, s);
      if ((Y / 2) & 1) quad([a - 0.1, Y, za + 0.35], [a + 0.1, Y, za + 0.35], [b + 0.1, Y + 1.2, zb + 0.35], [b - 0.1, Y + 1.2, zb + 0.35], P.midRim, s);
    }

    // Viaducts stride across the whole valley between the peaks.
    for (const V of level.viaducts) {
      if (V < Y0 || V >= Y1) continue;
      for (let x = -EDGE; x < EDGE; x += 5) {
        box(x + 2.5, V, 5, 2, -6.6, -5.7, D.wall, 0, shadow(x + 2.5, V, true));
        box(x + 2.5, V + 0.85, 5, 0.25, -5.7, -5.3, D.roof);
        box(x + 2.5, V - 0.85, 5, 0.25, -5.7, -5.3, D.roof);
        box(x, V, 0.8, 1.4, -18, -6.6, D.stone);
      }
    }
    return Z.gl.mesh(out);
  }

  function draw(dist, view) {
    // The ground is further away than flight height, so more of it is visible.
    const reach = (Z.CAM_HEIGHT + 18) / Z.CAM_HEIGHT;
    const from = Math.floor((dist + view.camY - view.halfH * reach - 3) / CHUNK);
    const to = Math.floor((dist + view.camY + view.halfH * reach + 3) / CHUNK);
    for (const [c, m] of chunks) if (c < from || c > to + 1) { Z.gl.free(m); chunks.delete(c); }
    for (let c = from; c <= to; c++) {
      if (!chunks.has(c)) chunks.set(c, buildChunk(c));
      Z.gl.draw(chunks.get(c), Z.gl.matrix(0, -dist, 0));
    }
    // Build one chunk ahead while it is still out of sight.
    if (!chunks.has(to + 1)) chunks.set(to + 1, buildChunk(to + 1));
  }

  return {
    hit, value, surface, buildable, site, airway, gap, nearestRoute, draw,
    dispose() { for (const m of chunks.values()) Z.gl.free(m); chunks.clear(); },
  };
};
