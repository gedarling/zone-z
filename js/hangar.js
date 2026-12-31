// The hangar: the jet parked side-on in its bay, wearing whatever has been bought.
//
// Drawn in its own units: x is along the jet (nose to the right), y is up from the
// floor, z is towards you. The jet is about 5 long.
'use strict';

Z.hangar = (() => {
  const LIFT = 0.5; // height of the jet's belly line above the floor
  const WALL = -4.5, FRONT = 1.7; // the bay runs from the back wall to the front of the platform

  function painter() {
    const out = [];
    // Flat colour: every face uses the normal that the light hits squarely.
    function poly(points, color, z = 0, shade = 1) {
      const c = Z.rgb(color), k = shade / 1.12;
      const put = p => out.push(p[0], p[1], p.length > 2 ? p[2] : z, -0.51, 0.41, 0.756, c[0] * k, c[1] * k, c[2] * k);
      for (let i = 2; i < points.length; i++) { put(points[0]); put(points[i - 1]); put(points[i]); }
    }
    const rect = (x0, y0, x1, y1, color, z, shade) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], color, z, shade);
    function line(x0, y0, x1, y1, w, color, z) {
      const len = Math.hypot(x1 - x0, y1 - y0), nx = (y0 - y1) / len * w / 2, ny = (x1 - x0) / len * w / 2;
      poly([[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]], color, z);
    }
    const disc = (x, y, r, color, z, n = 8) => poly(Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), color, z);
    // A crate standing on the floor, seen from slightly above.
    function box(x, z, w, h, d, color, y = 0) {
      const l = x - w / 2, r = x + w / 2, side = x > 0 ? l : r;
      poly([[l, y, z], [r, y, z], [r, y + h, z], [l, y + h, z]], color, 0, 0.85);
      poly([[l, y + h, z], [r, y + h, z], [r, y + h, z - d], [l, y + h, z - d]], color, 0, 1.15);
      poly([[side, y, z], [side, y + h, z], [side, y + h, z - d], [side, y, z - d]], color, 0, 0.6);
    }
    // The same thing drawn flat, so an outline behind it stays an outline.
    function crate(x, z, w, h, color, y) {
      const l = x - w / 2, r = x + w / 2;
      rect(l, y, r, y + h, color, z, 0.85);
      poly([[l, y + h], [r, y + h], [r - 0.05, y + h + 0.07], [l + 0.05, y + h + 0.07]], color, z, 1.15);
    }
    return { poly, rect, line, disc, box, crate, done: () => Z.gl.mesh(out) };
  }
  const INK = Z.INK, GOLD = '#ffd23f', CYAN = '#6ff3ff', STEEL = '#59627a', DARK = '#39465a';

  // ==== The building ========================================================
  function buildRoom() {
    const p = painter(), W = 16, TOP = 9;
    // Floor tiles, and the front of the platform below them
    p.poly([[-W, 0, WALL], [W, 0, WALL], [W, 0, FRONT], [-W, 0, FRONT]], '#232836');
    const depth = 0.775, gap = 0.02;
    for (let i = -20; i < 20; i++) for (let j = 0; j < 8; j++) {
      const x = i * 0.8, z = WALL + j * depth;
      p.poly([[x + gap, 0.004, z + gap], [x + 0.8 - gap, 0.004, z + gap], [x + 0.8 - gap, 0.004, z + depth - gap], [x + gap, 0.004, z + depth - gap]], (i + j) & 1 ? '#70757f' : '#686d78', 0, 0.62 + j * 0.05);
    }
    for (let i = -40; i < 40; i++) {
      const x = i * 0.4;
      p.poly([[x, -0.02], [x + 0.2, -0.02], [x + 0.08, -0.22], [x - 0.12, -0.22]], GOLD, FRONT, 0.9);
      p.poly([[x + 0.2, -0.02], [x + 0.4, -0.02], [x + 0.28, -0.22], [x + 0.08, -0.22]], INK, FRONT);
      p.rect(x + 0.02, -9, x + 0.38, -0.26, '#2c3344', FRONT, i & 1 ? 0.8 : 0.95);
    }
    // Parking box and the line out to the door
    const mark = (x0, z0, x1, z1, c) => p.poly([[x0, 0.01, z0], [x1, 0.01, z0], [x1, 0.01, z1], [x0, 0.01, z1]], c, 0, 0.9);
    for (const x of [-2.75, 2.8]) mark(x, -1.5, x + 0.08, 1.2, GOLD);
    for (const z of [-1.5, 1.12]) { mark(-2.75, z, -1.9, z + 0.08, GOLD); mark(2.03, z, 2.88, z + 0.08, GOLD); }
    for (let x = 3.2; x < 9; x += 0.9) mark(x, -0.12, x + 0.5, 0.02, '#e8e4d8');

    // Back wall: panels between ribs, with a striped foot
    p.rect(-W, 0, W, TOP, '#1c2230', WALL - 0.02);
    const DOOR = [3.7, 10.1], inDoor = x => x > DOOR[0] - 0.1 && x < DOOR[1] - 0.1;
    for (let i = -10; i < 10; i++) {
      const x = i * 1.6 + 0.5;
      for (let k = 0; k < 6; k++) {
        const y = 0.34 + k * 1.15;
        if (inDoor(x) && y < 3.3) continue;
        p.rect(x + 0.09, y, x + 1.51, y + 1.09, (i + k) & 1 ? '#3b4457' : '#363f51', WALL, 1 - k * 0.09);
      }
      if (!inDoor(x)) for (let s = 0; s < 4; s++) p.poly([[x + s * 0.4 + 0.1, 0.02], [x + s * 0.4 + 0.3, 0.02], [x + s * 0.4 + 0.42, 0.28], [x + s * 0.4 + 0.22, 0.28]], '#b98a1e', WALL + 0.01, 0.8);
      if (!inDoor(x - 0.2) || !inDoor(x + 0.2)) p.rect(x - 0.1, 0, x + 0.1, TOP, STEEL, WALL + 0.05, 0.75);
    }
    // Roof beams
    for (let i = -10; i < 10; i++) {
      p.line(i * 1.6, 3.75, i * 1.6 + 0.8, 4.35, 0.08, STEEL, WALL + 0.3);
      p.line(i * 1.6 + 0.8, 4.35, i * 1.6 + 1.6, 3.75, 0.08, STEEL, WALL + 0.3);
    }
    for (const y of [3.7, 4.35]) p.rect(-W, y, W, y + 0.12, '#6b7690', WALL + 0.32, 0.85);

    // The open door, looking out over the canyon at dusk
    const [d0, d1] = DOOR, z = WALL + 0.02;
    ['#ffcf7a', '#f7a65a', '#dd7a54', '#a95462', '#6e4468'].forEach((c, i) => p.rect(d0, 0.7 + i * 0.55, d1, 1.25 + i * 0.55, c, z, 0.95));
    p.poly([[d0, 0.7], [d1, 0.7], [d1, 1.75], [9.1, 1.75], [8.8, 1.3], [7.4, 1.3], [7.2, 1.95], [6.1, 1.95], [5.9, 1.2], [5.0, 1.2], [4.8, 1.6], [d0, 1.6]].slice(0, 2).concat([[d1, 1.15], [d0, 1.15]]), '#8d3f31', z + 0.01);
    for (const [a, b, h] of [[d0, 4.8, 1.6], [6, 7.25, 1.95], [8.9, d1, 1.75]]) {
      p.poly([[a, 0.9], [b + 0.25, 0.9], [b, h], [a, h]], '#8d3f31', z + 0.01);
      p.poly([[a, h - 0.12], [b, h - 0.12], [b, h], [a, h]], '#c9c5c2', z + 0.02);
    }
    p.rect(d0, 0, d1, 0.72, '#5a5058', z + 0.02);
    p.poly([[5.2, 0], [7, 0], [6.5, 0.72], [6.1, 0.72]], '#3d3a46', z + 0.03);
    for (const k of [0.05, 0.3, 0.52]) p.rect(6.22 + k * 0.1, k, 6.36 + k * 0.05, k + 0.13, '#e8e4d8', z + 0.04);
    p.rect(d0 - 0.16, 0, d0 + 0.04, 3.5, GOLD, WALL + 0.12, 0.85);
    p.rect(d1 - 0.04, 0, d1 + 0.16, 3.5, GOLD, WALL + 0.12, 0.85);
    for (let k = 0; k < 3; k++) p.rect(d0, 3.42 - k * 0.2, d1, 3.6 - k * 0.2, '#8b94a8', WALL + 0.12, 0.95 - k * 0.12); // the rolled-up shutter

    // A big stencilled Z
    for (const s of [[[-3.1, 2.75], [-1.3, 2.75], [-1.3, 3.05], [-3.1, 3.05]], [[-3.1, 1.25], [-1.3, 1.25], [-1.3, 1.55], [-3.1, 1.55]], [[-3.1, 1.55], [-2.7, 1.55], [-1.3, 2.75], [-1.7, 2.75]]]) p.poly(s, '#566079', WALL + 0.06);

    // Shelves, a tool cabinet and fuel drums
    for (const y of [0.05, 0.85, 1.65]) p.box(-5.6, -3.6, 2.4, 0.07, 0.5, '#7a849b', y);
    for (const x of [-6.75, -4.45]) p.rect(x - 0.04, 0, x + 0.04, 2.2, '#7a849b', -3.58, 0.8);
    [[-6.3, 0.12, '#b8481a'], [-5.6, 0.12, '#5d6b86'], [-4.95, 0.12, '#b98a1e'], [-6.1, 0.92, '#5d6b86'], [-5.2, 0.92, '#b8481a'], [-5.8, 1.72, '#b98a1e']].forEach(([x, y, c]) => p.box(x, -3.65, 0.52, 0.42, 0.35, c, y));
    p.box(-4.1, -2.2, 0.9, 0.95, 0.5, '#a5311f');
    for (let k = 0; k < 3; k++) { p.rect(-4.48, 0.12 + k * 0.28, -3.72, 0.34 + k * 0.28, '#c8452c', -2.18); p.rect(-4.25, 0.24 + k * 0.28, -3.95, 0.27 + k * 0.28, '#f4efe2', -2.17); }
    for (const [x, zz] of [[4.1, -2.6], [4.65, -2.3]]) {
      p.rect(x - 0.24, 0, x + 0.24, 0.72, '#2f7f8f', zz, 0.85);
      p.rect(x - 0.24, 0, x - 0.08, 0.72, '#2f7f8f', zz + 0.01, 1.15);
      for (const y of [0.22, 0.48]) p.rect(x - 0.25, y, x + 0.25, y + 0.04, '#1c4f5a', zz + 0.02);
      p.poly([[x - 0.24, 0.72, zz], [x + 0.24, 0.72, zz], [x + 0.17, 0.72, zz - 0.3], [x - 0.17, 0.72, zz - 0.3]], '#58b4c4');
    }
    // Hanging lamps
    for (const x of [-4.2, 0, 4.2]) {
      p.line(x, 3.1, x, 6, 0.04, INK, -1.5);
      p.poly([[x - 0.34, 2.95], [x + 0.34, 2.95], [x + 0.14, 3.15], [x - 0.14, 3.15]], '#8b94a8', -1.5);
      p.rect(x - 0.3, 2.9, x + 0.3, 2.95, '#fff3c4', -1.49, 1.1);
    }
    return p.done();
  }
  function buildGlow() {
    const p = painter();
    for (const x of [-4.2, 0, 4.2]) p.poly([[x - 0.3, 2.9], [x + 0.3, 2.9], [x + 1.7, 0.02], [x - 1.7, 0.02]], '#fff3c4', -1.48);
    return p.done();
  }
  function buildShadow() {
    const p = painter();
    p.poly([[2.5, 0.016, 0], [0.7, 0.016, 0.4], [-0.5, 0.016, 1.15], [-1.2, 0.016, 1.1], [-2.4, 0.016, 0.5], [-2.4, 0.016, -0.6], [-1, 0.016, -1.1], [0.7, 0.016, -0.4]], '#000000');
    return p.done();
  }

  // ==== The jet and what is fitted to it ====================================
  // z only sets what is in front of what.
  function buildJet(kit) {
    const p = painter(), on = id => kit[id] || 0;
    // Far side first
    p.poly([[-0.8, 0.62], [-1.36, 1.4], [-1.8, 1.4], [-1.85, 0.52]], '#7d8ca1', -0.3);
    p.line(-0.62, 0.05, -0.62, -0.36, 0.07, '#5f6b80', -0.3);
    p.disc(-0.62, -0.33, 0.17, '#12161f', -0.29);
    // Landing gear
    p.line(1.3, 0.12, 1.36, -0.36, 0.07, '#aab4c4', -0.04);
    p.disc(1.36, -0.37, 0.13, '#12161f', 0.12);
    p.disc(1.36, -0.37, 0.05, '#aab4c4', 0.13);
    p.poly([[1.42, 0.12], [1.72, 0.14], [1.66, -0.06], [1.46, -0.08]], '#c3cedb', -0.05);

    // Nozzle, body, and the paler upper half
    const heat = on('engine');
    p.poly([[-1.8, 0.54], [-2.3, 0.45], [-2.3, 0.24], [-1.8, 0.2]], DARK, 0);
    for (let k = 0; k < 3; k++) p.poly([[-1.9 - k * 0.14, 0.52 - k * 0.025], [-1.98 - k * 0.14, 0.506 - k * 0.025], [-1.98 - k * 0.14, 0.215 + k * 0.012], [-1.9 - k * 0.14, 0.205 + k * 0.012]], k < heat ? '#ff8a3d' : '#1f2733', 0.01);
    if (heat) p.poly([[-2.3, 0.43], [-2.36, 0.4], [-2.36, 0.28], [-2.3, 0.26]], '#ffcf7a', 0.01);
    p.poly([[2.6, 0.3], [1, 0.4], [-1.9, 0.4], [-1.9, 0.2], [-1.2, 0.07], [0.7, 0.04], [1.5, 0.12]], '#8d9db1', 0.02);
    p.poly([[0.95, 0.39], [-0.9, 0.4], [-1.2, 0.07], [0.7, 0.04]], '#a3b1c3', 0.03);
    p.poly([[2.6, 0.3], [1.75, 0.52], [1, 0.62], [0.2, 0.72], [-0.9, 0.68], [-1.9, 0.54], [-1.9, 0.4], [1, 0.4]], '#e6ecf3', 0.03);
    p.poly([[0.2, 0.72], [-0.9, 0.68], [-1.9, 0.54], [-1.5, 0.52], [-0.4, 0.6]], '#ffffff', 0.04);
    p.poly([[2.6, 0.3], [1.75, 0.52], [1.6, 0.4], [1.75, 0.35]], '#c3cedb', 0.04);
    // Intake, canopy and panel lines
    p.poly([[1.0, 0.38], [0.78, 0.07], [0.62, 0.06], [0.82, 0.38]], '#1f2733', 0.05);
    p.poly([[1.8, 0.51], [1.38, 0.8], [0.95, 0.87], [0.45, 0.78], [0.15, 0.7], [1, 0.61]], '#2b3648', 0.05);
    p.poly([[1.8, 0.51], [1.38, 0.8], [0.95, 0.87], [1.1, 0.64]], '#56677f', 0.06);
    p.line(0.95, 0.87, 0.88, 0.62, 0.03, DARK, 0.07);
    for (const [a, b, c, d] of [[0.2, 0.42, 0.1, 0.68], [-0.75, 0.42, -0.8, 0.66], [-0.2, 0.1, -0.3, 0.38], [1.55, 0.36, 1.5, 0.53]]) p.line(a, b, c, d, 0.018, '#8595aa', 0.07);
    // Near tail fin, wing and tailplane, with their bands of colour
    p.poly([[-0.95, 0.6], [-1.52, 1.45], [-1.98, 1.45], [-2.06, 1.3], [-1.95, 0.5]], '#c3cedb', 0.1);
    p.poly([[-1.35, 0.57], [-1.7, 1.45], [-1.98, 1.45], [-2.06, 1.3], [-1.95, 0.5]], '#aab8ca', 0.11);
    p.poly([[-1.52, 1.45], [-1.98, 1.45], [-2.06, 1.3], [-2.03, 1.08], [-1.27, 1.08]], CYAN, 0.12);
    p.poly([[-1.5, 0.34], [-2.02, 0.2], [-2.44, 0.2], [-2.2, 0.34]], '#c3cedb', 0.12);
    p.poly([[-2.02, 0.2], [-2.44, 0.2], [-2.41, 0.235], [-1.9, 0.235]], CYAN, 0.13);
    p.poly([[0.62, 0.4], [-0.42, 0.17], [-0.9, 0.17], [-1.12, 0.4]], '#d3dce7', 0.14);
    p.poly([[0.62, 0.4], [-0.42, 0.17], [-0.9, 0.17], [-0.88, 0.2], [-0.36, 0.21], [0.5, 0.41]], '#7f8ea4', 0.15);
    p.poly([[-0.42, 0.17], [-0.9, 0.17], [-1.02, 0.29], [0.12, 0.29]], CYAN, 0.16);
    p.line(-0.5, 0.17, -0.5, -0.34, 0.08, '#aab4c4', 0.1);
    p.disc(-0.5, -0.31, 0.19, '#12161f', 0.3);
    p.disc(-0.5, -0.31, 0.08, '#aab4c4', 0.31);

    // ---- Offense
    const barrel = 0.3 + 0.12 * on('cannon');
    p.rect(1.5, 0.2, 1.95 + barrel, 0.27, DARK, 0.08);
    if (on('cannon') > 1) p.rect(1.4, 0.1, 1.8 + barrel, 0.16, DARK, 0.08);
    if (on('cannon')) p.rect(1.86 + barrel, 0.185, 1.97 + barrel, 0.285, CYAN, 0.09);
    if (on('cannon') > 2) p.poly([[1.35, 0.3], [1.7, 0.3], [1.62, 0.06], [1.28, 0.06]], STEEL, 0.09);
    for (let k = 0; k < 2 + on('bomb'); k++) {
      const x = 0.55 - k * 0.27;
      p.poly([[x + 0.13, -0.03], [x + 0.06, 0.03], [x - 0.08, 0.03], [x - 0.13, 0.06], [x - 0.13, -0.12], [x - 0.08, -0.09], [x + 0.06, -0.09]], k < 2 ? '#ffb02e' : '#ffd23f', 0.2);
    }
    if (on('laser')) { // a long emitter slung under the nose, with a coil for each level
      p.poly([[1.05, 0.06], [0.98, -0.16], [0.74, -0.16], [0.8, 0.06]], DARK, 0.25);
      p.rect(0.98, -0.13, 1.95, -0.02, '#c3cedb', 0.25);
      p.rect(0.98, -0.13, 1.95, -0.09, '#8595aa', 0.26);
      for (let k = 0; k < on('laser'); k++) p.rect(1.12 + k * 0.2, -0.17, 1.2 + k * 0.2, 0.02, CYAN, 0.27);
      p.poly([[1.95, -0.17], [2.08, -0.2], [2.08, 0.05], [1.95, 0.02]], DARK, 0.27);
      p.rect(2.08, -0.13, 2.12, -0.02, CYAN, 0.27);
    }
    if (on('rapid')) { // an ammunition box with a belt running up to the gun
      p.crate(1.95, 0.95, 0.5, 0.32, '#5d6b86', -LIFT);
      for (let k = 0; k < 2 + on('rapid') * 2; k++) p.rect(1.76 + k * 0.05, -0.16 + k * 0.05, 1.84 + k * 0.05, -0.12 + k * 0.05, GOLD, 0.96);
    }
    for (let k = 0; k < on('pierce') * 2; k++) { // shells standing by the nose
      const x = 1.72 + k * 0.13;
      p.rect(x - 0.045, -LIFT, x + 0.045, -0.22, GOLD, 0.95);
      p.poly([[x - 0.045, -0.22], [x + 0.045, -0.22], [x, -0.06]], '#ff5a4a', 0.95);
    }

    // ---- Defense
    for (let k = 0; k < on('armor'); k++) {
      const x = 0.42 - k * 0.42;
      p.poly([[x + 0.18, 0.43], [x + 0.14, 0.62], [x - 0.2, 0.62], [x - 0.16, 0.43]], '#5f7ea6', 0.08);
      p.poly([[x + 0.14, 0.57], [x + 0.14, 0.62], [x - 0.2, 0.62], [x - 0.19, 0.57]], '#a9c4e6', 0.09);
    }
    if (on('plating')) {
      const x = 2.15 - 0.22 * on('plating');
      p.poly([[2.72, 0.3], [2.1, 0.5], [x, 0.5], [x - 0.08, 0.3], [x, 0.2], [2.1, 0.2]], '#e08a1e', 0.075);
      p.poly([[2.72, 0.3], [x - 0.08, 0.3], [x, 0.2], [2.1, 0.2]], '#b8481a', 0.076);
    }
    if (on('repair')) { // a repair arm at the tail
      p.crate(-1.75, 0.95, 0.5, 0.24, '#3ddc84', -LIFT);
      p.line(-1.75, -0.24, -1.5 - 0.05 * on('repair'), 0.02, 0.07, '#d3dce7', 0.8);
      p.line(-1.5 - 0.05 * on('repair'), 0.02, -1.3, 0.12, 0.06, '#d3dce7', 0.8);
      p.disc(-1.3, 0.12, 0.05, GOLD, 0.81);
      for (let k = 0; k < on('repair'); k++) p.rect(-1.92 + k * 0.13, -0.42, -1.84 + k * 0.13, -0.34, '#f4efe2', 0.96);
    }
    if (on('shield')) {
      p.poly([[-0.2, 0.7], [-0.3, 0.82], [-0.62, 0.82], [-0.76, 0.69]], DARK, 0.08);
      for (let k = 0; k < on('shield'); k++) p.rect(-0.62 + k * 0.1, 0.74, -0.56 + k * 0.1, 0.8, CYAN, 0.09);
    }

    // ---- Utility
    for (let k = 0; k < on('magnet'); k++) for (const [r, c] of [[0.12, '#ff5a4a'], [0.06, INK]]) p.disc(-1.25 - k * 0.28, 0.05, r, c, 0.2 + (r < 0.1 ? 0.01 : 0));
    for (let k = 0; k < on('contract'); k++) p.crate(-2.62 + (k % 2) * 0.44 + (k > 1 ? 0.22 : 0), 0.7, 0.38, 0.24, GOLD, -LIFT + (k > 1 ? 0.33 : 0));
    if (on('beacon')) {
      const h = 0.16 + 0.12 * on('beacon');
      p.line(0.02, 0.7, 0.02, 0.72 + h, 0.03, DARK, 0.08);
      for (let k = 0; k < on('beacon'); k++) p.line(-0.1 + k * 0.02, 0.8 + k * 0.1, 0.14 - k * 0.02, 0.8 + k * 0.1, 0.03, DARK, 0.08);
      p.disc(0.02, 0.74 + h, 0.05, '#3ddc84', 0.09);
    }
    return p.done();
  }
  function buildBubble() { // a faint shield round the jet
    const p = painter(), n = 20, at = (i, k) => { const a = i / n * Math.PI * 2; return [0.1 + Math.cos(a) * 2.95 * k, 0.45 + Math.sin(a) * 1.25 * k]; };
    for (let i = 0; i < n; i++) p.poly([at(i, 0.965), at(i + 1, 0.965), at(i + 1, 1), at(i, 1)], CYAN, 0.5);
    return p.done();
  }
  function buildCorners() {
    const p = painter();
    for (const a of [-1, 1]) for (const b of [-1, 1]) { p.line(a, b, a, b * 0.45, 0.1, '#ffffff', 0); p.line(a * 1.05, b, a * 0.45, b, 0.1, '#ffffff', 0); }
    return p.done();
  }

  // Where each step of the trees sits on the jet, for the marker: x, y, half-width, half-height.
  const SPOTS = {
    cannon: [2.05, 0.2, 0.62, 0.2], rounds: [2.05, -0.38, 0.45, 0.36], drones: [1.75, 1.22, 1.0, 0.36], bomb: [0.28, -0.03, 0.55, 0.2],
    armor: [-0.2, 0.53, 0.95, 0.2], shield: [-0.48, 0.76, 0.36, 0.16], engine: [-2.1, 0.36, 0.34, 0.26], magnet: [-1.4, 0.05, 0.36, 0.2],
  };
  const spotOf = (id, kit) => id === 'bomb' && kit.laser ? [1.43, -0.07, 0.75, 0.2] : id === 'drones' && kit.wing > 2 ? [0.95, 1.36, 1.95, 0.42] : id === 'hull' ? (kit.repair ? [-1.7, -0.3, 0.55, 0.42] : [2.2, 0.34, 0.6, 0.24]) : id === 'systems' ? (kit.beacon ? [0.02, 0.98, 0.24, 0.32] : [-2.52, -0.36, 0.55, 0.36]) : SPOTS[id];
  const PARKED = [[1.35, 1.2], [2.2, 1.15], [0.45, 1.42], [-0.45, 1.42]]; // drones hover above the nose

  let parts = null, jet = null, wearing = '', changed = -9;
  // `bay` is the free space on the page, in pixels. `chosen` is the upgrade to mark, if any.
  function draw(bay, kit, chosen, calm) {
    const { view } = Z.gl, t = performance.now() / 1000;
    parts ||= { room: buildRoom(), glow: buildGlow(), shadow: buildShadow(), bubble: buildBubble(), corners: buildCorners() };
    const key = JSON.stringify(kit);
    if (key !== wearing) {
      if (jet) { Z.gl.free(jet); changed = t; }
      jet = buildJet(kit);
      wearing = key;
    }
    const s = view.scale, w = bay.width / s, h = bay.height / s;
    const k = Math.min(h / 2.95, w / 5.7);
    const x = (bay.left + bay.width / 2 - innerWidth / 2) / s, bottom = view.camY - (bay.bottom - innerHeight / 2) / s;
    // The striped lip of the platform, which is nearer than the jet, meets the bottom of the bay.
    const eye = bottom + (1.75 + 0.24) * k * Z.CAM_HEIGHT / (Z.CAM_HEIGHT - FRONT * k), ground = eye - 1.75 * k;
    // Tilt moves the vanishing point from the middle of the screen to eye height in the bay.
    Z.gl.begin(0, view.camY, Z.rgb('#10141d'), -(eye - view.camY) / Z.CAM_HEIGHT);
    const at = (dx, dy, dz = 0, scale = 1) => Z.gl.matrix(x + dx * k, ground + dy * k, dz * k, 0, 0, k * scale);
    Z.gl.draw(parts.room, at(0, 0));
    Z.gl.draw(parts.shadow, at(0, 0), undefined, 0.4);
    const ink = [...Z.rgb(INK), 1], o = 0.022;
    for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o]]) Z.gl.draw(jet, at(dx, dy + LIFT, -0.03), ink);
    Z.gl.draw(jet, at(0, LIFT));

    const drones = Z.game.formation(kit), M = Z.models.list, cyan = [...Z.rgb(CYAN), 1];
    drones.forEach((d, i) => {
      const [dx, dy] = PARKED[i], bob = calm ? 0 : Math.sin(t * 1.6 + i * 1.9) * 0.05;
      const place = grow => Z.gl.matrix(x + dx * k, ground + (dy + LIFT + bob) * k, 0.4 * k, -Math.PI / 2, -0.9, k * 0.46 * grow);
      for (const [a, b] of [[-o, 0], [o, 0], [0, -o], [0, o]]) { const m = place(1); m[12] += a * k; m[13] += b * k; m[14] -= 0.12 * k; Z.gl.draw(M[d.kind], m, ink); }
      Z.gl.draw(M[d.kind], place(1));
      Z.gl.draw(M.droneLight, place(1), cyan);
    });
    Z.gl.draw(parts.glow, at(0, 0), undefined, 0.07);
    if (kit.shield) Z.gl.draw(parts.bubble, at(0, LIFT), undefined, 0.1 + 0.07 * kit.shield + (calm ? 0 : 0.05 * Math.sin(t * 2)));

    if (!chosen) { Z.gl.flush(); return; }
    // Corners mark the chosen upgrade, and snap in from wide when something is fitted.
    const [sx, sy, sw, sh] = spotOf(chosen, kit), late = calm ? 0 : Math.max(0, 1 - (t - changed) / 0.45), grow = 1 + late * late * 1.2 + (calm ? 0 : Math.sin(t * 4) * 0.03);
    for (const [a, c, z] of [[1.0, ink, 1.2], [0.94, [...Z.rgb(GOLD), 1], 1.22]]) {
      const m = at(sx, sy + LIFT, 0);
      m[0] *= sw * grow * a; m[5] *= sh * grow * a; m[10] = 0; m[14] = z * k; // in front of everything
      // Closer to the eye it would look bigger and drift outwards, so undo that.
      const f = (Z.CAM_HEIGHT - z * k) / Z.CAM_HEIGHT;
      m[0] *= f; m[5] *= f; m[12] *= f; m[13] = eye + (m[13] - eye) * f;
      Z.gl.draw(parts.corners, m, c);
    }
    Z.gl.flush();
  }
  return { draw };
})();