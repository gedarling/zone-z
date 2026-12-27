// Every aircraft and building, built from flat facets in code.
// Models point "up" (+y), with +z towards the camera.
'use strict';

Z.models = (() => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  function builder() {
    const out = [];
    // Everything is seen from above, so all normals are made to face up.
    function tri(a, b, c, color) {
      const u = sub(b, a), v = sub(c, a);
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const len = Math.hypot(...n) || 1, sign = n[2] < 0 ? -1 : 1;
      n = n.map(k => k / len * sign);
      const rgb = Z.rgb(color);
      for (const p of [a, b, c]) out.push(...p, ...n, ...rgb);
    }
    const quad = (a, b, c, d, color) => { tri(a, b, c, color); tri(a, c, d, color); };

    const self = {
      // A ridge-backed body: stations are [y, halfWidth, height].
      spine(stations, color, x = 0, z = 0, color2 = color) {
        for (let i = 1; i < stations.length; i++) {
          const [y0, w0, h0] = stations[i - 1], [y1, w1, h1] = stations[i];
          quad([x - w0, y0, z], [x, y0, z + h0], [x, y1, z + h1], [x - w1, y1, z], color);
          quad([x + w0, y0, z], [x, y0, z + h0], [x, y1, z + h1], [x + w1, y1, z], color2);
        }
        return self;
      },
      // A flat-topped slab with sloping sides. `inset` shrinks the top face.
      slab(points, z0, z1, color, { inset = 0.8, side = color } = {}) {
        const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
        const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
        const top = points.map(([x, y]) => [cx + (x - cx) * inset, cy + (y - cy) * inset, z1]);
        points.forEach(([x, y], i) => {
          const j = (i + 1) % points.length;
          quad([x, y, z0], [...points[j], z0], top[j], top[i], side);
          tri(top[i], top[j], [cx, cy, z1], color);
        });
        return self;
      },
      // The same slab on both sides of the centre line.
      wings(points, z0, z1, color, opts) {
        self.slab(points, z0, z1, color, opts);
        return self.slab(points.map(([x, y]) => [-x, y]), z0, z1, color, opts);
      },
      // A thin four-cornered sheet at any angle, on both sides of the centre line.
      sheets(points, color) {
        quad(...points, color);
        quad(...points.map(([x, y, z]) => [-x, y, z]), color);
        return self;
      },
      prism(sides, r, z0, z1, color, { x = 0, y = 0, rot = 0, inset = 0.8, side = color } = {}) {
        const pts = Array.from({ length: sides }, (_, i) => {
          const a = rot + i / sides * Math.PI * 2;
          return [x + Math.cos(a) * r, y + Math.sin(a) * r];
        });
        return self.slab(pts, z0, z1, color, { inset, side });
      },
      box: (x, y, w, h, z0, z1, color, opts) =>
        self.slab([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], z0, z1, color, opts),
      done: () => Z.gl.mesh(out),
    };
    return self;
  }

  const DARK = '#2a2f3d', STEEL = '#59627a', WHITE = '#fdf6e6', GLASS = '#1b4a63';

  function build() {
    const m = {};

    // A fifth-generation fighter: chined nose, clipped-diamond wings, canted twin
    // tails, large tailplanes and flat nozzles.
    m.player = builder()
      .wings([[0.5, 0.72], [1.82, -0.5], [1.82, -0.84], [1.3, -1.12], [0.5, -1.3]], 0, 0.2, '#d3dce7', { side: '#8d9db1', inset: 0.9 })
      .wings([[0.42, -1.25], [1.18, -1.78], [1.18, -2.02], [0.78, -2.36], [0.42, -2.05]], 0, 0.16, '#c3cedb', { side: '#8595aa', inset: 0.88 })
      .slab([[0, 2.55], [0.24, 1.75], [0.36, 1.12], [0.64, 0.78], [0.66, -1.0], [0.5, -1.9], [-0.5, -1.9], [-0.66, -1.0], [-0.64, 0.78], [-0.36, 1.12], [-0.24, 1.75]], 0.05, 0.42, '#e6ecf3', { side: '#9eadc0', inset: 0.8 })
      .spine([[2.3, 0.02, 0.02], [1.5, 0.2, 0.22], [0.5, 0.3, 0.34], [-0.9, 0.3, 0.26], [-1.8, 0.2, 0.08]], '#ffffff', 0, 0.38, '#bcc8d6')
      .sheets([[0.42, 0.92, 0.45], [0.62, 0.7, 0.45], [0.5, 0.55, 0.47], [0.34, 0.7, 0.47]], '#39465a') // intakes
      .box(0.25, -1.98, 0.4, 0.34, 0.1, 0.36, '#39465a', { side: '#1f2733', inset: 0.85 })
      .box(-0.25, -1.98, 0.4, 0.34, 0.1, 0.36, '#39465a', { side: '#1f2733', inset: 0.85 })
      .sheets([[0.52, -0.62, 0.4], [0.9, -1.12, 1.15], [0.94, -1.48, 1.15], [0.6, -1.6, 0.4]], '#aab8ca') // canted tails
      .spine([[1.62, 0.03, 0.3], [1.25, 0.17, 0.52], [0.78, 0.19, 0.56], [0.3, 0.04, 0.42]], '#e8ae3f', 0, 0.38, '#8a5d1c')
      .done();
    // Running lights, drawn separately so they can change colour with height.
    m.lights = builder()
      .sheets([[1.62, -0.36, 0.3], [1.86, -0.52, 0.3], [1.86, -0.86, 0.3], [1.62, -0.96, 0.3]], WHITE)
      .sheets([[0.66, 0.55, 0.3], [1.6, -0.33, 0.3], [1.6, -0.47, 0.3], [0.66, 0.4, 0.3]], WHITE)
      .sheets([[0.86, -1.1, 1.2], [0.95, -1.14, 1.2], [0.99, -1.48, 1.2], [0.88, -1.5, 1.2]], WHITE)
      .sheets([[0.98, -1.76, 0.24], [1.2, -1.8, 0.24], [1.2, -2.02, 0.24], [0.98, -2.16, 0.24]], WHITE)
      .done();
    // Escort drones: guns, missiles, and the temporary pair from the power-up.
    m.gunDrone = builder()
      .wings([[0.12, 0.2], [0.72, -0.3], [0.62, -0.58], [0.12, -0.42]], 0, 0.18, '#d3dce7', { side: '#8d9db1' })
      .box(0, 0.5, 0.16, 0.7, 0.1, 0.32, '#39465a')
      .prism(6, 0.36, 0, 0.42, '#f3f6fa', { side: '#9eadc0' }).done();
    m.missileDrone = builder()
      .slab([[-0.3, 0.5], [0.3, 0.5], [0.5, -0.5], [-0.5, -0.5]], 0, 0.3, '#d3dce7', { side: '#8d9db1' })
      .box(0.42, 0.08, 0.24, 0.95, 0.1, 0.42, '#39465a', { side: '#1f2733' })
      .box(-0.42, 0.08, 0.24, 0.95, 0.1, 0.42, '#39465a', { side: '#1f2733' }).done();
    m.escortDrone = builder()
      .slab([[0, 0.75], [0.6, -0.5], [0, -0.2], [-0.6, -0.5]], 0, 0.3, '#f3f6fa', { inset: 0.6, side: '#9eadc0' }).done();
    m.droneLight = builder().prism(6, 0.17, 0.42, 0.5, WHITE).done();
    // ---- Fighters
    m.dart = builder()
      .wings([[0.15, 0.3], [1.15, -0.85], [1.0, -1.1], [0.15, -0.6]], 0, 0.25, '#ff4b3e', { side: '#c22c28' })
      .spine([[1.4, 0.02, 0.05], [0.4, 0.3, 0.55], [-1.0, 0.24, 0.35]], '#ff6b57', 0, 0.05, '#e03a30')
      .spine([[0.5, 0.03, 0.5], [0.1, 0.15, 0.7], [-0.3, 0.03, 0.55]], DARK, 0, 0.1).done();
    m.viper = builder()
      .wings([[0.2, -0.3], [1.3, 0.75], [1.45, 0.45], [0.95, -0.7], [0.2, -0.85]], 0, 0.25, '#ff9a2e', { side: '#c96a10' })
      .spine([[1.0, 0.03, 0.05], [0.2, 0.28, 0.5], [-1.0, 0.22, 0.3]], '#ffb45c', 0, 0.05, '#ee8317')
      .spine([[0.35, 0.03, 0.5], [0, 0.14, 0.66], [-0.4, 0.03, 0.5]], DARK, 0, 0.1).done();
    m.wasp = builder()
      .slab([[0, 1.3], [0.42, -0.1], [0.85, -0.9], [0, -0.5], [-0.85, -0.9], [-0.42, -0.1]], 0, 0.45, '#ffe94a', { inset: 0.45, side: '#e0b70f' })
      .prism(4, 0.25, 0.4, 0.65, '#ff3b30', { y: 0 }).done();

    // ---- Heavies
    m.hornet = builder()
      .wings([[0.3, 0.55], [2.0, 0.35], [2.0, -0.35], [0.3, -0.6]], 0, 0.3, '#ffc21a', { side: '#c78a08' })
      .prism(8, 0.62, 0.15, 0.4, DARK, { x: 1.75, side: STEEL })
      .prism(8, 0.62, 0.15, 0.4, DARK, { x: -1.75, side: STEEL })
      .spine([[1.4, 0.25, 0.2], [0.8, 0.5, 0.65], [-0.6, 0.5, 0.65], [-1.7, 0.12, 0.2]], '#ffd65a', 0, 0.1, '#eba90f')
      .spine([[1.3, 0.1, 0.45], [0.8, 0.28, 0.8], [0.3, 0.1, 0.75]], DARK, 0, 0.1).done();
    m.lancer = builder()
      .wings([[0.4, 1.5], [0.9, 1.7], [1.3, -0.9], [0.4, -1.3]], 0, 0.45, '#ff4fa3', { side: '#b82470' })
      .box(0, -0.4, 1.0, 1.7, 0, 0.6, '#ff86c0', { side: '#d33a88' })
      .prism(6, 0.42, 0.5, 0.85, WHITE, { y: -0.3, side: '#ffc4e0' }).done();
    m.hammer = builder()
      .slab([[-2.1, 0.5], [2.1, 0.5], [1.8, -0.9], [-1.8, -0.9]], 0, 0.45, '#e8443a', { side: '#9e2522', inset: 0.85 })
      .box(1.45, 0.25, 0.7, 1.7, 0.2, 0.65, WHITE, { side: '#c9b9a6' })
      .box(-1.45, 0.25, 0.7, 1.7, 0.2, 0.65, WHITE, { side: '#c9b9a6' })
      .spine([[1.3, 0.15, 0.2], [0.7, 0.5, 0.75], [-1.0, 0.5, 0.7], [-1.6, 0.3, 0.3]], '#ff7566', 0, 0.2, '#d8362d')
      .spine([[0.95, 0.06, 0.6], [0.6, 0.24, 0.9], [0.1, 0.06, 0.8]], DARK, 0, 0.2).done();
    const pin = builder().prism(6, 0.85, 0.1, 0.7, '#ff8be0', { side: '#c23ba0' }).prism(6, 0.38, 0.6, 0.95, WHITE);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2, r = (x, y) => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y];
      pin.slab([r(0.5, -0.4), r(1.9, -0.15), r(1.9, 0.45), r(0.5, 0.4)], 0, 0.4, '#ff5fd2', { side: '#a92a8a' });
    }
    m.pinwheel = pin.done();
    m.transport = builder()
      .wings([[0.6, 0.8], [3.0, 0.1], [3.0, -0.4], [0.6, -0.6]], 0, 0.3, '#ff8a3d', { side: '#b8531a' })
      .wings([[0.2, -2.2], [1.3, -2.7], [1.3, -3.0], [0.2, -2.9]], 0, 0.3, '#ff8a3d', { side: '#b8531a' })
      .spine([[2.6, 0.3, 0.3], [1.9, 0.8, 0.8], [-1.6, 0.8, 0.8], [-3.0, 0.2, 0.3]], '#ffb072', 0, 0.1, '#e8742a')
      .box(0, 0.1, 0.8, 1.8, 0.6, 1.0, '#ffd23f', { side: '#b98a12' }).done();
    m.missile = builder().spine([[0.8, 0.02, 0.05], [0.4, 0.17, 0.3], [-0.5, 0.17, 0.3]], WHITE, 0, 0, '#ff5a4a')
      .wings([[0.1, -0.2], [0.42, -0.6], [0.1, -0.55]], 0, 0.1, '#ff3b30').done();
    m.mine = builder().prism(8, 0.75, 0, 0.4, '#ff3b30', { side: '#8e1d1b' }).prism(4, 0.42, 0.3, 0.7, WHITE).done();

    // ---- Ground targets, on a dark pad so they stand out from the terrain
    const pad = () => builder().prism(6, 1.5, -1.5, 0.1, DARK, { inset: 0.92, side: '#171a24' });
    m.turret = pad().prism(8, 1.0, 0.1, 0.6, '#ff6a3a', { side: '#a83716' }).done();
    m.barrels = builder().box(0.25, 0.8, 0.26, 1.5, 0.55, 0.85, WHITE).box(-0.25, 0.8, 0.26, 1.5, 0.55, 0.85, WHITE)
      .prism(6, 0.55, 0.55, 1.0, '#ff9a75').done();
    m.flak = pad().box(0, 0, 1.9, 1.9, 0.1, 0.55, '#ffc21a', { side: '#9a6a05' })
      .prism(8, 0.62, 0.5, 1.1, DARK, { side: '#ff4b3e', inset: 0.7 }).done();
    m.tank = builder().box(0.72, 0, 0.5, 2.3, -0.6, 0.4, DARK, { side: '#171a24' }).box(-0.72, 0, 0.5, 2.3, -0.6, 0.4, DARK, { side: '#171a24' })
      .box(0, 0, 1.2, 2.0, -0.4, 0.65, '#ff8a3d', { side: '#a34a14' }).prism(6, 0.55, 0.6, 1.0, WHITE, { side: '#ffb072' }).done();
    m.lasertank = builder().box(0.8, 0, 0.55, 2.5, -0.6, 0.4, DARK, { side: '#171a24' }).box(-0.8, 0, 0.55, 2.5, -0.6, 0.4, DARK, { side: '#171a24' })
      .box(0, 0, 1.3, 2.2, -0.4, 0.6, '#ff4fa3', { side: '#8a1d56' }).done();
    m.emitter = builder().prism(6, 0.68, 0.6, 1.05, WHITE, { side: '#ffc4e0' }).box(0, 0.95, 0.42, 1.5, 0.6, 0.95, DARK, { side: '#171a24' })
      .prism(6, 0.36, 0.6, 1.1, '#ff2f6d', { y: 1.75 }).done();
    m.flakcannon = pad().prism(8, 1.25, 0.1, 0.55, '#e8443a', { side: '#7d1b1b', inset: 0.85 }).done();
    m.flakBarrels = builder().box(0, -0.2, 1.7, 1.2, 0.55, 1.05, '#ffd23f', { side: '#a06f08' })
      .box(0.48, 1.05, 0.5, 1.9, 0.6, 1.1, WHITE, { side: '#b9a48d' }).box(-0.48, 1.05, 0.5, 1.9, 0.6, 1.1, WHITE, { side: '#b9a48d' })
      .box(0.48, 1.85, 0.66, 0.4, 0.6, 1.2, DARK).box(-0.48, 1.85, 0.66, 0.4, 0.6, 1.2, DARK).done();
    m.searchlight = pad().prism(6, 1.05, 0.1, 0.6, '#ff6a3a', { side: '#8a2f12' }).done();
    m.lampHead = builder().prism(8, 0.85, 0.6, 1.2, DARK, { side: STEEL, inset: 0.95 }).prism(8, 0.62, 1.15, 1.35, '#fff6cf', { side: '#ffd23f' }).box(0, 0.85, 1.3, 0.35, 0.6, 1.1, '#ffd23f', { side: '#a06f08' }).done();
    m.relay = pad().prism(6, 0.95, 0.1, 0.6, '#ffd23f', { side: '#a87a0c' }).prism(8, 0.8, 0.9, 1.25, WHITE, { x: 0.15, y: -0.1, side: '#ff6a3a', inset: 1.25 })
      .prism(4, 0.3, 1.2, 1.9, '#ff4b3e').done();
    m.sam = pad().box(0, -0.1, 1.5, 1.7, 0.1, 0.5, '#e8443a', { side: '#8e1d1b' })
      .box(0.42, 0, 0.42, 1.7, 0.5, 1.1, WHITE, { side: '#c9b9a6' }).box(-0.42, 0, 0.42, 1.7, 0.5, 1.1, WHITE, { side: '#c9b9a6' }).done();
    m.depot = pad().prism(8, 0.62, 0.1, 1.1, '#ffd23f', { x: 0.55, y: 0.45, side: '#a87a0c' })
      .prism(8, 0.62, 0.1, 1.1, '#ffd23f', { x: -0.6, y: 0.35, side: '#a87a0c' })
      .prism(8, 0.62, 0.1, 1.1, WHITE, { x: 0, y: -0.7, side: '#a87a0c' }).done();
    m.generator = pad().prism(4, 1.1, 0.1, 0.8, '#ffd23f', { side: '#a87a0c' })
      .prism(4, 0.55, 0.7, 1.5, WHITE, { rot: 0.785, side: '#ff9a2e' }).done();

    // Low flyers are blue, so they stand apart from the warm colours up high.
    m.raider = builder()
      .wings([[0.2, 0.5], [1.5, -0.5], [1.6, -1.15], [0.95, -0.95], [0.2, -0.9]], 0, 0.25, '#3a66ff', { side: '#1a2c8c' })
      .wings([[1.35, 0.35], [1.6, 0.35], [1.62, -1.1], [1.35, -1.0]], 0.1, 0.42, '#ffd23f', { side: '#a06f08' })
      .spine([[1.7, 0.04, 0.1], [0.6, 0.36, 0.55], [-1.0, 0.32, 0.45], [-1.4, 0.15, 0.2]], '#6f92ff', 0, 0.05, '#2747cc')
      .spine([[0.75, 0.03, 0.5], [0.35, 0.17, 0.72], [-0.15, 0.03, 0.55]], '#ffd23f', 0, 0.1).done();
    m.balloon = builder()
      .prism(10, 1.0, 0, 0.35, '#c22c28', { side: '#7d1b1b', inset: 0.95 }).prism(10, 0.95, 0.35, 0.95, '#ff5a4a', { side: '#d8382f', inset: 0.62 })
      .prism(10, 0.59, 0.95, 1.15, WHITE, { side: '#ff8a7a', inset: 0.6 }).prism(4, 0.24, 1.15, 1.4, '#ffd23f').done();
    // ---- Ships
    m.wake = builder().sheets([[0.5, -1.2, 0], [1.0, -1.4, 0], [2.3, -5.6, 0], [1.9, -5.6, 0]], WHITE).sheets([[0, -2.6, 0], [0.3, -2.6, 0], [0.55, -6.2, 0], [0.25, -6.2, 0]], WHITE).done();
    m.submarine = builder()
      .wings([[0.3, -1.6], [1.3, -2.1], [1.3, -2.6], [0.3, -2.3]], -0.2, 0.15, '#e8443a', { side: '#7d1b1b' })
      .wings([[0.4, 1.4], [1.25, 1.1], [1.25, 0.75], [0.4, 0.8]], 0, 0.3, '#e8443a', { side: '#7d1b1b' })
      .spine([[2.7, 0.1, 0.2], [2.0, 0.6, 0.6], [-1.4, 0.65, 0.7], [-2.7, 0.12, 0.2]], '#ffb45c', 0, -0.2, '#d8701a')
      .box(0, 0.35, 0.6, 1.3, 0.3, 1.1, DARK, { side: STEEL }).box(0, 0.6, 0.3, 0.4, 1.0, 1.4, WHITE).done();
    m.freighter = builder()
      .slab([[0, 3.0], [0.75, 2.2], [0.95, 1.2], [0.95, -2.3], [0.7, -2.7], [-0.7, -2.7], [-0.95, -2.3], [-0.95, 1.2], [-0.75, 2.2]], -0.7, 0.3, '#ff6a3a', { side: '#8a2f12', inset: 0.92 })
      .box(0, 1.2, 1.2, 0.95, 0.3, 0.85, '#ffd23f', { side: '#a87a0c', inset: 0.92 }).box(0, 0.1, 1.2, 0.95, 0.3, 0.85, WHITE, { side: '#b9a48d', inset: 0.92 }).box(0, -1.0, 1.2, 0.95, 0.3, 0.85, '#ffd23f', { side: '#a87a0c', inset: 0.92 })
      .box(0, -2.05, 1.3, 0.7, 0.3, 1.3, WHITE, { side: STEEL }).done();

    // ---- Bosses
    // Dreadnought: a battleship in two halves under a bridge, and the submarine inside it.
    const deckPlate = { side: '#4a5268', inset: 0.95 };
    m.dreadFore = builder()
      .slab([[0, 12], [1.6, 9.8], [2.9, 6.6], [3.7, 3], [3.8, -0.5], [1.6, 0.3], [0, -0.5], [-1.8, 0.4], [-3.8, -0.5], [-3.7, 3], [-2.9, 6.6], [-1.6, 9.8]], -1, 1, '#ff8a3d', { side: '#8a3b10', inset: 0.95 })
      .slab([[0, 10.2], [1.9, 6.6], [2.9, 3], [2.9, 0.3], [-2.9, 0.3], [-2.9, 3], [-1.9, 6.6]], 0.95, 1.2, '#59627a', deckPlate)
      .box(0, 9, 0.35, 1.6, 1.1, 1.4, WHITE).done();
    m.dreadAft = builder()
      .slab([[3.8, 0.5], [3.8, -7.6], [2.9, -11], [-2.9, -11], [-3.8, -7.6], [-3.8, 0.5], [-1.6, -0.3], [0, 0.5], [1.8, -0.4]], -1, 1, '#ff8a3d', { side: '#8a3b10', inset: 0.95 })
      .slab([[2.9, -0.2], [2.9, -7.2], [2.2, -10], [-2.2, -10], [-2.9, -7.2], [-2.9, -0.2]], 0.95, 1.2, '#59627a', deckPlate).done();
    m.dreadBridge = builder()
      .box(0, 0, 5.4, 1.7, 1.1, 2.0, '#fdf6e6', { side: '#b9a48d', inset: 0.92 })
      .box(0.7, 0, 2.2, 1.3, 1.9, 2.8, '#ffd23f', { side: '#a06f08' }).box(1.35, 0, 0.35, 1.0, 2.6, 2.95, '#8fe3ff')
      .prism(8, 0.62, 1.1, 2.4, DARK, { y: 5.45, side: '#e8443a' }).prism(8, 0.62, 1.1, 2.4, DARK, { y: -5.45, side: '#e8443a' }).done();
    m.gunmount = builder().prism(8, 1.75, 0, 0.5, '#e8443a', { side: '#7d1b1b', inset: 0.88 }).done();
    m.samRack = builder().box(0, 0, 1.9, 1.4, 0.5, 0.8, DARK).box(0.55, 0.1, 0.7, 2.2, 0.7, 1.2, WHITE, { side: '#b9a48d' }).box(-0.55, 0.1, 0.7, 2.2, 0.7, 1.2, WHITE, { side: '#b9a48d' })
      .prism(6, 0.24, 1.1, 1.4, '#ff4b3e', { x: 0.55, y: 0.7 }).prism(6, 0.24, 1.1, 1.4, '#ff4b3e', { x: -0.55, y: 0.7 }).done();
    m.diveboat = builder()
      .wings([[0.8, 3.6], [3.3, 2.8], [3.3, 1.9], [0.8, 2.0]], 0, 0.45, '#e8443a', { side: '#7d1b1b' })
      .wings([[0.6, -4.0], [3.0, -5.3], [3.0, -6.3], [0.5, -5.7]], 0, 0.45, '#e8443a', { side: '#7d1b1b' })
      .spine([[6.4, 0.2, 0.4], [5.2, 1.15, 1.2], [3.2, 1.65, 1.7], [-2.6, 1.6, 1.7], [-5.0, 0.8, 0.9], [-6.5, 0.15, 0.3]], '#ffc65a', 0, -0.2, '#cf8420')
      .box(0, 1.1, 1.3, 2.8, 1.2, 2.3, DARK, { side: STEEL }).box(0, 1.7, 0.9, 0.6, 2.2, 2.6, '#8fe3ff')
      .wings([[0.35, -1.0], [1.0, -1.0], [1.0, -1.7], [0.35, -1.7]], 1.3, 1.75, '#ff4b3e', { side: DARK }).wings([[0.35, -2.2], [1.0, -2.2], [1.0, -2.9], [0.35, -2.9]], 1.3, 1.75, '#ff4b3e', { side: DARK }).done();
    m.anvil = builder()
      .wings([[1.0, 2.0], [7.2, -0.6], [7.2, -1.8], [1.0, -1.6]], 0, 0.6, '#d8382f', { side: '#7d1b1b', inset: 0.9 })
      .wings([[4.8, 0.6], [6.0, 0.1], [6.0, -1.7], [4.8, -1.7]], 0.5, 1.1, WHITE, { side: '#b9a48d' })
      .wings([[2.4, 1.6], [3.6, 1.2], [3.6, -1.8], [2.4, -1.8]], 0.5, 1.2, DARK, { side: STEEL })
      .wings([[0.4, -3.0], [2.6, -3.8], [2.6, -4.5], [0.4, -4.2]], 0, 0.5, '#ff6b57', { side: '#7d1b1b' })
      .spine([[4.2, 0.3, 0.3], [2.8, 1.2, 1.4], [-2.2, 1.2, 1.4], [-4.4, 0.4, 0.5]], '#ff6b57', 0, 0.3, '#c22c28')
      .spine([[3.2, 0.2, 1.0], [2.5, 0.6, 1.75], [1.5, 0.2, 1.6]], '#ffd23f', 0, 0.3, '#c98f12').done();
    m.leviathan = builder()
      .prism(8, 5.0, 0, 0.8, '#ff8a3d', { rot: 0.3927, side: '#8a3b10', inset: 0.9 })
      .prism(8, 3.4, 0.7, 1.3, DARK, { rot: 0.3927, side: STEEL })
      .prism(8, 1.9, 1.2, 2.0, '#ff4b3e', { side: '#ffd23f' })
      .prism(4, 0.9, 1.9, 2.5, WHITE).done();
    m.arm = builder().prism(6, 1.5, 0, 0.9, '#ffc21a', { side: '#8d6206' }).prism(6, 0.8, 0.8, 1.2, DARK).done();
    // Hydra: three craft held together by clamps. Each shows what it fires.
    const VIOLET = '#a24bff', PLUM = '#43157d';
    m.hydraLaser = builder()
      .wings([[0.5, 1.4], [2.0, -0.7], [2.0, -1.8], [0.5, -1.4]], 0, 0.5, VIOLET, { side: PLUM, inset: 0.9 })
      .spine([[3.4, 0.35, 0.4], [1.8, 0.85, 1.0], [-1.6, 0.85, 1.0], [-2.7, 0.3, 0.4]], '#c48aff', 0, 0.2, '#7a2fd6')
      .prism(8, 0.75, 0.9, 1.5, '#ff2f8a', { y: 1.2, side: '#8a1048' }).prism(8, 0.4, 1.4, 1.75, WHITE, { y: 1.2 }).done();
    m.hydraMissile = builder()
      .wings([[0.5, 1.5], [2.1, 0.6], [2.1, -1.5], [0.5, -1.7]], 0, 0.5, VIOLET, { side: PLUM, inset: 0.9 })
      .spine([[2.2, 0.3, 0.4], [1.2, 0.75, 1.0], [-1.6, 0.75, 1.0], [-2.4, 0.3, 0.4]], '#c48aff', 0, 0.2, '#7a2fd6')
      .box(1.45, 0.1, 0.8, 2.3, 0.4, 0.95, WHITE, { side: '#b7a3cf' }).box(-1.45, 0.1, 0.8, 2.3, 0.4, 0.95, WHITE, { side: '#b7a3cf' })
      .prism(6, 0.28, 0.9, 1.15, '#ff4b3e', { x: 1.45, y: 0.6 }).prism(6, 0.28, 0.9, 1.15, '#ff4b3e', { x: -1.45, y: 0.6 })
      .prism(6, 0.28, 0.9, 1.15, '#ff4b3e', { x: 1.45, y: -0.4 }).prism(6, 0.28, 0.9, 1.15, '#ff4b3e', { x: -1.45, y: -0.4 }).done();
    m.hydraFan = builder()
      .wings([[0.5, 1.2], [2.2, 1.0], [2.0, -0.9], [0.5, -1.8]], 0, 0.5, VIOLET, { side: PLUM, inset: 0.9 })
      .box(0, 1.7, 0.4, 1.9, 0.3, 0.75, DARK).box(0.8, 1.4, 0.4, 1.7, 0.3, 0.75, DARK).box(-0.8, 1.4, 0.4, 1.7, 0.3, 0.75, DARK)
      .spine([[1.6, 0.6, 0.6], [0.8, 0.95, 1.0], [-1.6, 0.8, 1.0], [-2.4, 0.3, 0.4]], '#c48aff', 0, 0.2, '#7a2fd6')
      .prism(6, 0.62, 0.9, 1.4, '#ffd23f', { side: '#a06f08' }).done();
    m.hydraClamp = builder().box(0, 0, 1.3, 1.7, -0.1, 0.35, DARK, { side: STEEL }).box(0, 0.35, 1.3, 0.35, 0.35, 0.5, '#ffd23f').box(0, -0.35, 1.3, 0.35, 0.35, 0.5, '#ffd23f').done();
    // Albatross: one great wing, with a launch bay on either side.
    m.albatross = builder()
      .wings([[0, 3.6], [1.6, 2.4], [6.2, 0.6], [9.6, -2.0], [9.2, -3.6], [5.8, -2.0], [2.6, -1.9], [0, -2.9]], 0, 0.7, '#e0283f', { side: '#6e1026', inset: 0.92 })
      .wings([[8.2, -1.4], [9.0, -2.1], [8.8, -3.0], [8.0, -2.6]], 0.6, 1.0, '#ffd23f', { side: '#a06f08' })
      .wings([[6.0, 0.35], [6.6, 0.1], [6.5, -1.95], [5.9, -1.75]], 0.6, 0.95, WHITE, { side: '#c98b8b' })
      .box(3.7, -0.35, 2.7, 2.1, 0.55, 0.95, WHITE, { side: '#c98b8b', inset: 0.95 }).box(-3.7, -0.35, 2.7, 2.1, 0.55, 0.95, WHITE, { side: '#c98b8b', inset: 0.95 })
      .box(3.7, -0.35, 2.1, 1.5, 0.95, 1.05, DARK).box(-3.7, -0.35, 2.1, 1.5, 0.95, 1.05, DARK)
      .prism(8, 0.62, 0.5, 1.2, DARK, { x: 1.55, y: -1.5, side: STEEL }).prism(8, 0.62, 0.5, 1.2, DARK, { x: -1.55, y: -1.5, side: STEEL })
      .spine([[3.8, 0.1, 0.3], [2.4, 0.8, 1.2], [-1.2, 0.95, 1.4], [-3.0, 0.2, 0.4]], '#ff6b78', 0, 0.3, '#b81c34')
      .spine([[2.9, 0.1, 1.0], [2.0, 0.45, 1.65], [1.0, 0.1, 1.5]], '#ffd23f', 0, 0.3, '#c98f12').done();
    // Blackout: a twin-hulled airship with a bridge slung between the hulls.
    const airship = builder()
      .wings([[0, 1.5], [6.4, 0.7], [6.4, -1.0], [0, -1.8]], 0, 0.45, STEEL, { side: DARK, inset: 0.92 })
      .wings([[3.4, -3.2], [5.6, -4.8], [5.6, -5.7], [3.2, -5.0]], 0, 0.5, '#e8443a', { side: '#7d1b1b' })
      .wings([[0.4, -3.4], [2.9, -3.4], [2.9, -4.3], [0.4, -4.1]], 0, 0.4, STEEL, { side: DARK })
      .prism(8, 0.85, 0.2, 0.9, DARK, { x: 6.2, y: -0.1, side: STEEL }).prism(8, 0.85, 0.2, 0.9, DARK, { x: -6.2, y: -0.1, side: STEEL });
    for (const s of [-1, 1]) {
      airship.spine([[5.4, 0.25, 0.4], [4.2, 1.1, 1.3], [2.0, 1.55, 1.8], [-2.4, 1.5, 1.8], [-4.6, 0.75, 0.9], [-5.5, 0.15, 0.3]], '#ffc65a', s * 3.2, 0.1, '#cf8420');
      for (const y of [2.6, 0, -2.6]) airship.box(s * 3.2, y, 0.7, 0.7, 1.7, 2.1, '#e8443a', { side: '#7d1b1b' });
      airship.prism(8, 0.6, 1.0, 1.6, '#fff6cf', { x: s * 3.2, y: 4.3, side: DARK });
    }
    m.blackout = airship.box(0, 0.2, 2.0, 3.6, 0.3, 1.2, DARK, { side: '#171a24' }).box(0, 1.4, 1.4, 0.7, 1.1, 1.5, '#8fe3ff', { side: STEEL })
      .prism(8, 0.6, 1.1, 1.7, '#ff4b3e', { y: -0.4, side: '#7d1b1b' }).done();
    m.zenith = builder()
      .wings([[0.4, 3.2], [2.6, 1.4], [8.2, -2.6], [7.6, -3.6], [2.4, -1.4], [0.4, -2.0]], 0, 0.7, '#ff3d7f', { side: '#7a1238', inset: 0.88 })
      .wings([[2.2, 1.0], [3.4, 0.1], [3.4, -1.4], [2.2, -1.0]], 0.6, 1.2, WHITE, { side: '#c98ba0' })
      .wings([[5.0, -1.0], [6.0, -1.7], [6.0, -2.7], [5.0, -2.2]], 0.6, 1.1, '#ffd23f', { side: '#a06f08' })
      .spine([[4.6, 0.1, 0.2], [2.6, 0.9, 1.4], [-1.4, 1.1, 1.6], [-3.4, 0.2, 0.4]], '#ff7aa8', 0, 0.3, '#d02560')
      .prism(6, 0.75, 1.5, 2.3, '#ffe94a', { side: '#ff9a2e' }).done();
    // Zenith after its outer wings snap off, with torn edges, and the two pieces.
    m.zenithCore = builder()
      .wings([[4.3, -0.5], [5.15, -0.72], [5.1, -0.95], [4.2, -0.9]], 0.1, 0.35, STEEL, { side: DARK })
      .wings([[4.3, -1.5], [5.3, -1.8], [5.2, -2.0], [4.2, -1.85]], 0.1, 0.35, STEEL, { side: DARK })
      .wings([[3.7, 0.5], [4.85, -0.2], [4.35, -0.8], [4.9, -1.35], [4.4, -2.25], [3.6, -1.85]], 0, 0.5, '#ff9a2e', { side: '#8a2b10', inset: 0.95 })
      .wings([[0.4, 3.2], [2.6, 1.4], [4.6, -0.03], [4.1, -0.75], [4.65, -1.3], [4.15, -2.14], [2.4, -1.4], [0.4, -2.0]], 0, 0.7, '#ff3d7f', { side: '#7a1238', inset: 0.95 })
      .wings([[2.2, 1.0], [3.4, 0.1], [3.4, -1.4], [2.2, -1.0]], 0.6, 1.2, WHITE, { side: '#c98ba0' })
      .spine([[4.6, 0.1, 0.2], [2.6, 0.9, 1.4], [-1.4, 1.1, 1.6], [-3.4, 0.2, 0.4]], '#ff7aa8', 0, 0.3, '#d02560')
      .prism(6, 0.75, 1.5, 2.3, '#ffe94a', { side: '#ff9a2e' }).done();
    const [tx, ty] = Z.ZENITH_TIP;
    for (const side of [-1, 1]) {
      const at = points => points.map(([x, y]) => [(x - tx) * side, y - ty]);
      m[side < 0 ? 'zenithTipL' : 'zenithTipR'] = builder()
        .slab(at([[4.8, -0.17], [6, -1.03], [5.6, -2.75], [4.45, -2.27], [5.0, -1.4], [4.35, -0.8]]), 0, 0.5, '#ff9a2e', { side: '#8a2b10', inset: 0.95 })
        .slab(at([[5.0, -0.31], [8.2, -2.6], [7.6, -3.6], [4.7, -2.37], [5.2, -1.4], [4.6, -0.85]]), 0, 0.7, '#ff3d7f', { side: '#7a1238', inset: 0.92 })
        .slab(at([[5.0, -1.0], [6.0, -1.7], [6.0, -2.7], [5.0, -2.2]]), 0.6, 1.1, '#ffd23f', { side: '#a06f08' }).done();
    }
    return m;
  }

  return { build, list: null };
})();
