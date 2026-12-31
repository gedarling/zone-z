// Tiny WebGL renderer. Two kinds of drawing:
//   mesh()/draw()  lit, flat-shaded 3D models and terrain
//   fx.*           unlit 2D shapes on the flight plane (bullets, sparks, beams)
//
// The flight plane is z = 0, so everything the player can touch maps 1:1 to the
// screen. Ground is below (z < 0) and is seen at a tilt; aircraft are seen from above.
'use strict';

const Z = window.Z = {};

Z.CAM_HEIGHT = 46;
Z.TILT = 0.36; // how far down the screen the terrain moves per unit of depth
Z.FIELD_W = 12; // half-width of the playfield: 12 on upright phones, up to 24 on wide screens
Z.FIELD_H = 18; // half-height
Z.INK = '#0e1118';

Z.rgb = (() => {
  const cache = new Map();
  return hex => {
    let c = cache.get(hex);
    if (!c) {
      const n = parseInt(hex.slice(1), 16);
      cache.set(hex, c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]);
    }
    return c;
  };
})();

Z.gl = (() => {
  let gl, canvas, lit, flat, generation = 0;
  const view = { top: 18, bottom: -18, left: -12, right: 12, camX: 0, camY: 0, scale: 20 };
  const proj = new Float32Array(16);

  const LIT_VS = `
    attribute vec3 a_pos, a_normal, a_color;
    uniform mat4 u_proj, u_model;
    uniform vec4 u_flat, u_fog;
    varying vec3 v_color;
    void main() {
      vec4 world = u_model * vec4(a_pos, 1.0);
      vec3 n = normalize(mat3(u_model) * a_normal + vec3(0.0, 0.0, 0.00001));
      float light = 0.5 + 0.62 * max(dot(n, vec3(-0.51, 0.41, 0.756)), 0.0);
      vec3 c = mix(a_color * light, u_flat.rgb, u_flat.a);
      v_color = mix(c, u_fog.rgb, clamp(-world.z / 16.0, 0.0, 1.0) * u_fog.a);
      gl_Position = u_proj * world;
    }`;
  const LIT_FS = `
    precision mediump float;
    varying vec3 v_color;
    uniform float u_alpha;
    void main() { gl_FragColor = vec4(v_color, u_alpha); }`;
  const FLAT_VS = `
    attribute vec2 a_pos;
    attribute vec4 a_color;
    uniform mat4 u_proj;
    varying vec4 v_color;
    void main() { v_color = a_color; gl_Position = u_proj * vec4(a_pos, 0.0, 1.0); }`;
  const FLAT_FS = `
    precision mediump float;
    varying vec4 v_color;
    void main() { gl_FragColor = v_color; }`;

  function program(vs, fs, attribs, uniforms) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    attribs.forEach((name, i) => gl.bindAttribLocation(p, i, name));
    gl.linkProgram(p);
    const u = {};
    for (const name of uniforms) u[name] = gl.getUniformLocation(p, 'u_' + name);
    return { p, u };
  }

  // Runs at startup and again if the browser throws the GL context away.
  function setup() {
    generation++;
    lit = program(LIT_VS, LIT_FS, ['a_pos', 'a_normal', 'a_color'], ['proj', 'model', 'flat', 'fog', 'alpha']);
    flat = program(FLAT_VS, FLAT_FS, ['a_pos', 'a_color'], ['proj']);
    for (const layer of layers) layer.buffer = gl.createBuffer();
    gl.enable(gl.BLEND);
    gl.depthFunc(gl.LEQUAL);
  }

  function init(target) {
    canvas = target;
    const opts = { antialias: true, alpha: false, powerPreference: 'high-performance' };
    gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return false;
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', setup);
    setup();
    return true;
  }

  // Fit the playfield. Wide windows get a wider field, filling about 70% of the
  // width; it stays fixed during a flight (keepField). Spare height on tall phones
  // goes mostly below the playfield, where the player's thumb is.
  function resize(keepField) {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (!keepField) Z.FIELD_W = Math.max(12, Math.min(24, Math.round(w / h * 36.5 / 2 * 0.7)));
    const s = Math.min(w / (Z.FIELD_W * 2 + 1), h / 36.5);
    const extra = Math.max(0, h / s - 36.5);
    view.scale = s;
    view.halfW = w / 2 / s;
    view.halfH = h / 2 / s;
    view.camY = -0.15 * extra;
    view.top = view.camY + view.halfH;
    view.bottom = view.camY - view.halfH;
  }

  // An overhead camera. With `tilt`, each unit of depth also shifts things down the
  // screen, which turns walls towards the viewer. Flight height never moves.
  function camera(camX, camY, tilt) {
    const near = 10, far = 90, D = Z.CAM_HEIGHT;
    proj.fill(0);
    proj[0] = D / view.halfW;
    proj[5] = D / view.halfH;
    proj[9] = tilt * proj[5];
    proj[10] = -(far + near) / (far - near);
    proj[11] = -1;
    // Fold the camera translation into the projection.
    proj[12] = -camX * proj[0];
    proj[13] = -camY * proj[5];
    proj[14] = -D * proj[10] - 2 * far * near / (far - near);
    proj[15] = D;
    gl.uniformMatrix4fv(lit.u.proj, false, proj);
  }

  // The terrain is drawn first, tilted.
  function begin(camX, camY, clear, tilt = Z.TILT) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(clear[0], clear[1], clear[2], 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(lit.p);
    camera(camX, camY, tilt);
    for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    fog([0, 0, 0], 0);
  }

  // Then aircraft go on top, seen from straight above.
  function overhead(camX, camY) {
    camera(camX, camY, 0);
    // A translucent draw leaves depth writes off, and that would block the clear too.
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }
  const fog = (c, amount) => gl.uniform4f(lit.u.fog, c[0], c[1], c[2], amount);
  // data: 9 floats per vertex (position, normal, colour)
  const mesh = data => ({ data: new Float32Array(data), count: data.length / 9, buffer: null, generation: 0 });
  function free(m) {
    if (m.buffer && m.generation === generation) gl.deleteBuffer(m.buffer);
    m.buffer = null;
  }

  const NO_FLAT = [0, 0, 0, 0];
  function draw(m, matrix, flatColor = NO_FLAT, alpha = 1) {
    if (!m.count) return;
    if (!m.buffer || m.generation !== generation) {
      m.buffer = gl.createBuffer();
      m.generation = generation;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
    } else gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer);
    for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
    gl.uniformMatrix4fv(lit.u.model, false, matrix);
    gl.uniform4fv(lit.u.flat, flatColor);
    gl.uniform1f(lit.u.alpha, alpha);
    gl.depthMask(alpha === 1);
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
  }

  // Position, turn (yaw), bank (roll), then tilt the whole thing (pitch).
  // The returned array is reused by the next call.
  const M = new Float32Array(16);
  function matrix(x, y, z, yaw = 0, roll = 0, scale = 1, pitch = 0, squash = 1) {
    const c = Math.cos(yaw), s = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    const cp = Math.cos(pitch), sp = Math.sin(pitch), sz = scale * squash;
    M[0] = c * cr * scale; M[1] = (cp * s * cr + sp * sr) * scale; M[2] = (sp * s * cr - cp * sr) * scale; M[3] = 0;
    M[4] = -s * scale; M[5] = cp * c * scale; M[6] = sp * c * scale; M[7] = 0;
    M[8] = c * sr * sz; M[9] = (cp * s * sr - sp * cr) * sz; M[10] = (sp * s * sr + cp * cr) * sz; M[11] = 0;
    M[12] = x; M[13] = y; M[14] = z; M[15] = 1;
    return M;
  }

  // ---- Flat shapes, batched ------------------------------------------------
  const MAX = 90000; // vertices per layer
  const layers = [0, 1].map(() => ({ data: new Float32Array(MAX * 6), n: 0, buffer: null }));
  const NORMAL = 0, GLOW = 1;

  function vertex(L, x, y, c, a) {
    if (L.n >= MAX) return;
    const d = L.data, i = L.n++ * 6;
    d[i] = x; d[i + 1] = y; d[i + 2] = c[0]; d[i + 3] = c[1]; d[i + 4] = c[2]; d[i + 5] = a;
  }
  function tri(layer, x1, y1, x2, y2, x3, y3, c, a = 1, a3 = a) {
    const L = layers[layer];
    if (L.n + 3 > MAX) return;
    vertex(L, x1, y1, c, a); vertex(L, x2, y2, c, a); vertex(L, x3, y3, c, a3);
  }
  function ngon(layer, x, y, r, sides, rot, c, a = 1) {
    for (let i = 0; i < sides; i++) {
      const p = rot + i / sides * 6.28319, q = rot + (i + 1) / sides * 6.28319;
      tri(layer, x + Math.cos(p) * r, y + Math.sin(p) * r, x + Math.cos(q) * r, y + Math.sin(q) * r, x, y, c, a);
    }
  }
  function ring(layer, x, y, r0, r1, sides, rot, c, a = 1) {
    for (let i = 0; i < sides; i++) {
      const p = rot + i / sides * 6.28319, q = rot + (i + 1) / sides * 6.28319;
      const cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q);
      tri(layer, x + cp * r0, y + sp * r0, x + cp * r1, y + sp * r1, x + cq * r1, y + sq * r1, c, a);
      tri(layer, x + cp * r0, y + sp * r0, x + cq * r1, y + sq * r1, x + cq * r0, y + sq * r0, c, a);
    }
  }
  // A bar `len` long, centred on (x, y) and pointing along `angle`.
  function bar(layer, x, y, len, width, angle, c, a = 1) {
    const dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
    const nx = -Math.sin(angle) * width / 2, ny = Math.cos(angle) * width / 2;
    tri(layer, x - dx - nx, y - dy - ny, x + dx - nx, y + dy - ny, x + dx + nx, y + dy + ny, c, a);
    tri(layer, x - dx - nx, y - dy - ny, x + dx + nx, y + dy + ny, x - dx + nx, y - dy + ny, c, a);
  }

  function flush() {
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(flat.p);
    gl.uniformMatrix4fv(flat.u.proj, false, proj);
    gl.disableVertexAttribArray(2);
    layers.forEach((L, i) => {
      if (!L.n) return;
      gl.blendFunc(gl.SRC_ALPHA, i === GLOW ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, L.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, L.data.subarray(0, L.n * 6), gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
      gl.drawArrays(gl.TRIANGLES, 0, L.n);
      L.n = 0;
    });
  }

  // Draw the flat shapes so far now, so that models drawn after this go on top of them.
  function under() {
    flush();
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(lit.p);
    gl.enableVertexAttribArray(2);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  return { init, resize, view, begin, overhead, fog, mesh, free, draw, matrix, flush, under, fx: { NORMAL, GLOW, tri, ngon, ring, bar } };
})();
