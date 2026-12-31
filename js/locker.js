// The dress uniform in your locker: a rank for your best endless score, a patch for each
// zone, ribbons for how deep you have been, and medals. All of it is drawn as SVG.
'use strict';

Z.locker = (() => {
  const INK = '#0e1118', CREAM = '#f4efe2', GOLD = '#ffd23f', CYAN = '#6ff3ff';

  // ---- What there is to earn -----------------------------------------------
  const RANKS = [
    ['Cadet', 0], ['Pilot', 10000], ['Wingman', 50000], ['Flight Leader', 125000], ['Captain', 250000],
    ['Major', 500000], ['Squadron Leader', 1e6], ['Wing Commander', 1.75e6], ['Air Marshal', 2.75e6], ['Zone Ace', 4e6],
  ].map(([name, score]) => ({ name, score }));
  const GOALS = ['clear', 'target', 'kills', 'clean'];
  const DEPTHS = [5, 10, 15, 20, 25];
  const every = (save, goal) => Z.LEVELS.every((_, i) => save.earned[i + goal]);
  const MEDALS = [
    { id: 'campaign', name: 'Campaign Star', how: 'Clear every zone', met: s => every(s, 'clear') },
    { id: 'honors', name: 'Full Honors', how: 'Meet every objective in every zone', met: s => GOALS.every(g => every(s, g)) },
    { id: 'untouched', name: 'Untouched', how: 'Clear every zone without touching rock', met: s => every(s, 'clean') },
    { id: 'oneflight', name: 'One Flight', how: 'Reach sector 15 without buying back in', met: s => s.endless?.solo >= 15 },
  ];
  const rankFor = score => RANKS.findLastIndex(r => score >= r.score);

  // ---- Drawing helpers -----------------------------------------------------
  const pts = list => list.map(p => p.map(n => +n.toFixed(1)).join(',')).join(' ');
  const poly = (list, fill, more = '') => `<polygon points="${pts(list)}" fill="${fill}" ${more}/>`;
  const line = (list, color, w, more = '') => `<polyline points="${pts(list)}" fill="none" stroke="${color}" stroke-width="${w}" ${more}/>`;
  const rect = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
  const g = (inner, at = '', more = '') => `<g ${at && `transform="${at}"`} ${more}>${inner}</g>`;
  const round = (n, r, turn = 0, x = 0, y = 0) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2; return [x + Math.sin(a) * r, y - Math.cos(a) * r]; });
  const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
  const EDGE = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"`;
  // A cut gem or boss: facets round a flat top, lit from the upper left.
  function gem(n, r, color, { turn = 0, x = 0, y = 0, top = 0.55 } = {}) {
    const a = round(n, r, turn, x, y), b = round(n, r * top, turn, x, y);
    return poly(a, color, EDGE) + a.map((p, i) => {
      const j = (i + 1) % n, mid = turn + (i + 0.5) / n * Math.PI * 2;
      return poly([p, a[j], b[j], b[i]], shade(color, 0.86 + 0.34 * Math.cos(mid + 0.8)));
    }).join('') + poly(b, shade(color, 1.08));
  }
  // A star with every point split into a lit and a shaded half.
  function star(n, r, color, { inner = 0.42, x = 0, y = 0, turn = 0, edge = true } = {}) {
    const at = (i, far) => { const a = turn + i / n * Math.PI; return [x + Math.sin(a) * far, y - Math.cos(a) * far]; };
    const tips = Array.from({ length: n * 2 }, (_, i) => at(i, i % 2 ? r * inner : r));
    return poly(tips, color, edge ? EDGE : '') + tips.map((p, i) => poly([[x, y], p, tips[(i + 1) % (n * 2)]], shade(color, i % 2 ? 1.12 : 0.74))).join('');
  }

  // ---- Rank ----------------------------------------------------------------
  // Counted, like real insignia: one to three steel bars, then one to three gold chevrons
  // under a gem, then one to three large gems, and at the top a ring of five.
  // Drawn along the shoulder board, with the neck to the left. About 200 by 80.
  const STEEL = '#c9d3e0', BRASS = '#f0bd3a';
  // A long cut gem, lit from the upper left.
  function cut(x, y, w, h, color, turn = 0) {
    const at = k => [[-w, 0], [-w * 0.5, -h], [w * 0.5, -h], [w, 0], [w * 0.5, h], [-w * 0.5, h]].map(([a, b]) => [a * k, b * k]), a = at(1), b = at(0.56);
    return g(poly(a, color, EDGE) + a.map((p, i) => poly([p, a[(i + 1) % 6], b[(i + 1) % 6], b[i]], shade(color, [1.25, 1.12, 0.86, 0.6, 0.72, 0.95][i]))).join('') + poly(b, shade(color, 1.04)) + poly([b[0], b[1], b[2]], '#ffffff', 'opacity=".45"'), `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn})`);
  }
  function badge(rank) {
    const kind = Math.floor(rank / 3), n = rank % 3 + 1, row = (gap, each) => Array.from({ length: n }, (_, i) => each((i - (n - 1) / 2) * gap)).join('');
    if (kind === 0) return row(34, x => poly([[x - 9, -34], [x + 9, -34], [x + 9, 34], [x - 9, 34]], STEEL, EDGE) + poly([[x - 9, -34], [x + 9, -34], [x + 4, -28], [x - 4, -28], [x - 4, 28], [x - 9, 34]], '#ffffff') + poly([[x + 9, -34], [x + 9, 34], [x - 9, 34], [x - 4, 28], [x + 4, 28], [x + 4, -28]], '#8492a6'));
    if (kind === 1) {
      const from = -(50 + n * 22) / 2;
      return cut(from + 18, 0, 25, 17, STEEL) + Array.from({ length: n }, (_, i) => { const x = from + 40 + i * 22; return poly([[x + 26, -36], [x + 40, -36], [x + 14, 0], [x + 40, 36], [x + 26, 36], [x, 0]], BRASS, EDGE) + poly([[x + 26, -36], [x + 40, -36], [x + 14, 0], [x, 0]], '#ffdf7e'); }).join('');
    }
    if (kind === 2) return row(68, x => cut(x, 0, 31, 24, CYAN));
    return Array.from({ length: 5 }, (_, i) => { const a = (i / 5 - 0.5) * Math.PI * 2; return cut(Math.cos(a) * 29, Math.sin(a) * 27, 16, 11.5, CYAN); }).join('');
  }

  // ---- Zone patches --------------------------------------------------------
  // Flags, 132 by 84 and centred on 0, 0: a few flat colours and one plain shape each.
  const PW = 66, PH = 42;
  const FLAGS = {
    canyon: ['#ffc062', () => poly([[-PW, -PH], [-6, PH], [-PW, PH]], '#b3341c') + poly([[PW, -PH], [6, PH], [PW, PH]], '#b3341c')], // a gorge
    floes: ['#1c4f9c', () => rect(-PW, 18, PW * 2, 24, '#8fd0f0') + poly([[-34, 18], [0, -28], [34, 18]], '#ffffff')], // an iceberg
    harbor: ['#0d7f86', () => line([[-88, 20], [-66, -12], [-44, 20], [-22, -12], [0, 20], [22, -12], [44, 20], [66, -12], [88, 20]], '#ffffff', 15, 'stroke-linejoin="miter"')], // waves
    jungle: ['#17693a', () => poly([[-40, 26], [-34, -4], [-10, -24], [40, -28], [34, 2], [10, 22]], '#a6e34d') + line([[-46, 30], [22, -16]], '#17693a', 6)], // a leaf
    clouds: ['#f2869a', () => poly(round(20, 30, 0, 0, 10), '#ffd84a') + rect(-PW, 10, PW * 2, 34, '#ffffff')], // the sun on the cloud tops
    city: ['#141c46', () => poly(round(20, 25, 0, -4, -8), '#f7eecb') + poly(round(20, 22, 0, 8, -13), '#141c46') + rect(-PW, 26, PW * 2, 9, '#ffc83d')], // the moon and the mile
    fortress: ['#5b2f91', () => poly([[-28, -28], [28, -28], [28, -14], [-4, 14], [28, 14], [28, 28], [-28, 28], [-28, 14], [4, -14], [-28, -14]], '#ff5468')],
  };
  function patch(theme, got, id) {
    const [base, art] = FLAGS[theme], box = (d, fill, more) => rect(-PW - d, -PH - d, PW * 2 + d * 2, PH * 2 + d * 2, fill, more);
    if (!got.clear) return box(2, '#000', 'fill-opacity=".2"') + box(-3, 'none', `stroke="${CREAM}" stroke-width="2.2" stroke-dasharray="8 6" opacity=".55"`);
    // The border is thread wound over the edge, in gold once every objective is met.
    const full = GOALS.every(goal => got[goal]), thread = full ? '#f3bd35' : shade(base, 0.62);
    return rect(-PW + 1, -PH + 4, PW * 2 + 6, PH * 2 + 6, INK, 'opacity=".45"') + `<clipPath id="${id}">${rect(-PW, -PH, PW * 2, PH * 2, '#000')}</clipPath>`
      + g(rect(-PW, -PH, PW * 2, PH * 2, base) + art() + Array.from({ length: 20 }, (_, i) => rect(-PW, -PH + i * 4.2 + 2, PW * 2, 1.1, '#000', 'opacity=".09"')).join(''), '', `clip-path="url(#${id})"`)
      + box(0, 'none', `stroke="${INK}" stroke-width="10" stroke-linejoin="round"`) + box(0, 'none', `stroke="${thread}" stroke-width="7" stroke-linejoin="round"`) + box(0, 'none', `stroke="${shade(thread, 1.35)}" stroke-width="7" stroke-dasharray="1.5 2.5"`);
  }
  // Beside the patch, a star for each of the other objectives.
  const stars = got => ['target', 'kills', 'clean'].map((goal, i) => got.clear && got[goal] ? star(5, 12, GOLD, { x: 0, y: (i - 1) * 27 }) : poly(round(8, 3.5, 0, 0, (i - 1) * 27), INK, 'opacity=".4"')).join('');

  // ---- Ribbons and medals --------------------------------------------------
  const STRIPES = {
    5: ['#2f7d4f', '#f4efe2', '#2f7d4f', '#f4efe2', '#2f7d4f'], 10: ['#1f6fae', '#ffd23f', '#1f6fae', '#ffd23f', '#1f6fae'], 15: ['#d8432f', '#f4efe2', '#1a2350', '#f4efe2', '#d8432f'],
    20: ['#33204f', '#ff8a3d', '#ffd23f', '#ff8a3d', '#33204f'], 25: ['#0e1118', '#6ff3ff', '#f4efe2', '#6ff3ff', '#0e1118'],
    campaign: ['#1f4fa8', '#f4efe2', '#d8432f', '#f4efe2', '#1f4fa8'], untouched: ['#f4efe2', '#2aa0ad', '#f4efe2', '#2aa0ad', '#f4efe2'], oneflight: ['#33204f', '#6ff3ff', '#33204f', '#6ff3ff', '#33204f'],
  };
  const WIDTHS = [0.26, 0.12, 0.24, 0.12, 0.26];
  function cloth(key, w, h) {
    let x = -w / 2;
    return STRIPES[key].map((c, i) => { const r = rect(x.toFixed(1), 0, (WIDTHS[i] * w + 0.4).toFixed(1), h, c); x += WIDTHS[i] * w; return r; }).join('');
  }
  const RW = 68, RH = 22;
  const ribbon = (depth, got) => got ? rect(-RW / 2 + 1, 3, RW, RH, INK, 'opacity=".5"') + cloth(depth, RW, RH) + rect(-RW / 2, 0, RW, RH * 0.35, '#fff', 'opacity=".14"') + rect(-RW / 2, 0, RW, RH, 'none', EDGE)
    : rect(-RW / 2 + 2, 2, RW - 4, RH - 4, '#000', `fill-opacity=".2" stroke="${CREAM}" stroke-width="1.6" stroke-dasharray="5 4" opacity=".5"`);
  const DEVICES = {
    campaign: () => star(5, 32, GOLD) + gem(5, 12, '#d8432f', { turn: Math.PI }),
    untouched: () => poly(round(4, 33), '#8d9db1', EDGE) + gem(4, 33, '#c3cedb', { top: 0.7 }) + g(poly([[0, -17], [4, -4], [17, 8], [17, 12], [4, 9], [3, 15], [8, 19], [-8, 19], [-3, 15], [-4, 9], [-17, 12], [-17, 8], [-4, -4]], '#ffffff', EDGE) + poly([[0, -17], [4, -4], [17, 8], [17, 12], [4, 9], [3, 15], [8, 19], [0, 19]], '#2aa0ad')),
    oneflight: () => gem(6, 31, '#8a5bd6', { top: 0.76 }) + poly([[0, -21], [11, 15], [0, 7], [-11, 15]], GOLD, EDGE) + poly([[0, -21], [11, 15], [0, 7]], '#c98a1c'),
  };
  function medal({ id }, got) {
    const w = 44, drape = [[-w / 2, 0], [w / 2, 0], [w / 2, 44], [0, 60], [-w / 2, 44]];
    if (!got) return poly(drape, '#000', `fill-opacity=".2" stroke="${CREAM}" stroke-width="1.8" stroke-dasharray="5 4" opacity=".5"`) + poly(round(8, 24, Math.PI / 8, 0, 90), '#000', `fill-opacity=".2" stroke="${CREAM}" stroke-width="1.8" stroke-dasharray="5 4" opacity=".5"`);
    return `<clipPath id="cloth-${id}"><polygon points="${pts(drape)}"/></clipPath>` + poly(drape.map(([x, y]) => [x + 2, y + 4]), INK, 'opacity=".5"') + g(cloth(id, w, 62), '', `clip-path="url(#cloth-${id})"`)
      + poly([[0, 0], [w / 2, 0], [w / 2, 44], [0, 60]], '#000', 'opacity=".16"') + poly(drape, 'none', EDGE) + rect(-w / 2 - 3, -5, w + 6, 8, '#d9a02f', EDGE) + poly(round(8, 6, 0, 0, 60), '#d9a02f', EDGE) + g(DEVICES[id](), 'translate(0 90)');
  }

  // ---- The uniform in its locker -------------------------------------------
  // Only one shoulder of it, close up, in a picture 1000 by 760. The slope runs from the
  // collar at the upper left down to the sleeve on the right.
  const money = n => Math.round(n).toLocaleString('en-US');
  // It carries on past the picture on every side but the top, for screens of other shapes.
  const FLOOR = 2200;
  function room() {
    let out = rect(-900, 0, 3000, FLOOR, '#1b202d');
    for (let i = -5; i < 15; i++) out += rect(-190 + i * 150, 0, 142, FLOOR, i % 2 ? '#232a3a' : '#1f2534');
    return out + rect(-900, 24, 3000, 16, '#7f899e') + rect(-900, 36, 3000, 6, '#434c60');
  }
  // Where a fold through a and b reaches the bottom.
  const down = (a, b) => [a[0] + (b[0] - a[0]) * (FLOOR - a[1]) / (b[1] - a[1]), FLOOR];
  const SLEEVE = [[440, 60], [905, 216], [976, 300], down([976, 300], [1050, 760])], OUTLINE = [...SLEEVE, ...SLEEVE.map(([x, y]) => [300 - x, y]).reverse()];
  function tunic() {
    const hem = SLEEVE[3], arm = down([880, 330], [934, 760]), side = down([858, 470], [890, 760]), chest = down([560, 250], [640, 760]), front = [150, FLOOR];
    return poly(OUTLINE.map(([x, y]) => [x + 20, y + 14]), '#000', 'opacity=".4"') + poly(OUTLINE, '#25335f', EDGE)
      // Broad flat folds, lit from the upper left
      + poly([[440, 60], [905, 216], [880, 330], [560, 250]], '#2f3f76') + poly([[905, 216], [976, 300], hem, arm, [880, 330]], '#1f2b54') + poly([[905, 216], [976, 300], [880, 330]], '#394b88')
      + poly([[880, 330], arm, side, [858, 470]], '#111830') + poly([[560, 250], [880, 330], [858, 470], side, chest], '#25335f') + poly([[560, 250], [880, 330], [858, 470]], '#293869')
      + poly([[150, 60], [440, 60], [560, 250], chest, front], '#2a3969') + poly([...OUTLINE.slice(4), [150, 60], front], '#202c55') + poly([front, [150, 440], down([150, 440], [262, 760])], '#1d284d')
      + line([[150, 60], front], INK, 4) + line([[158, 60], [158, FLOOR]], '#c99a35', 5);
  }
  // A plain stand-up collar. It goes on last, as the sash and the neck ribbon run under it.
  function collar() {
    const right = [[150, 62], [270, 34], [380, -14], [420, -14], [440, 62], [300, 128], [150, 162]], left = right.map(([x, y]) => [300 - x, y]);
    const rib = (x0, y0, x1, y1) => line([[x0, y0], [x1, y1]], '#121a35', 2, 'opacity=".55"');
    return poly([...left, ...right.slice().reverse()].map(([x, y]) => [x + 3, y + 11]), '#000', 'opacity=".35"') + poly([[-120, -14], [380, -14], [270, 40], [150, 68], [30, 40]], '#0c1122')
      + poly(left, '#202b55', EDGE) + poly(right, '#31427c', EDGE) + poly([[270, 34], [380, -14], [420, -14], [440, 62], [300, 128]], '#273566') + poly([[380, -14], [420, -14], [440, 62]], '#1c274d')
      + [[190, 55, 194, 150], [230, 46, 240, 140], [308, 20, 338, 108], [344, 4, 384, 88], [110, 55, 106, 150], [70, 46, 60, 140]].map(r => rib(...r)).join('')
      + line([[-80, -14], [30, 34], [150, 62], [270, 34], [380, -14]], '#d9a02f', 5) + line([[150, 62], [150, 162]], INK, 4);
  }
  // Full Honors, worn at the throat: a large cut gem held in six gold claws.
  const BAND = [[[410, 64], [300, 122], [150, 222]], [[425, 66], [314, 160], [150, 268]]]; // its ribbon, right half
  function jewel() {
    const n = 12, half = Math.PI / n, a = round(n, 58), b = round(n, 41, half), c = round(n / 2, 27, half), green = '#1fbf74', lit = turn => 0.88 + 0.5 * Math.cos(turn + 0.75);
    let out = poly(round(12, 69, half), '#b97f1e', EDGE) + poly(round(12, 63, half), '#5e3d0c') + poly(a, green, EDGE);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, turn = i / n * Math.PI * 2;
      out += poly([a[i], a[j], b[i]], shade(green, lit(turn + half))) + poly([a[j], b[j], b[i]], shade(green, lit(turn + half * 2) * (i % 2 ? 1.12 : 0.8)));
      if (i % 2 === 0) out += poly([b[i], b[j], c[i / 2]], shade(green, lit(turn + half) * 1.1)) + poly([b[j], b[(i + 2) % n], c[(i / 2 + 1) % 6], c[i / 2]], shade(green, lit(turn + half * 3) * 0.9));
    }
    out += poly(c, '#5cf0ab') + poly([c[5], c[0], c[1]], '#c9ffe4') + poly([c[2], c[3], c[4]], '#2fd088');
    for (let i = 0; i < 6; i++) out += g(poly([[-12, -76], [12, -76], [13, -58], [7, -42], [0, -31], [-5, -44], [-12, -58]], '#f0bd3a', EDGE) + poly([[0, -76], [12, -76], [13, -58], [7, -42], [0, -31], [2, -56]], '#b97f1e') + poly([[-12, -76], [0, -76], [2, -56], [-7, -58]], '#ffe08a'), `rotate(${i * 60 + 30})`);
    return out;
  }
  function honors(got) {
    const right = [...BAND[0], ...BAND[1].slice().reverse()], flip = list => list.map(([x, y]) => [300 - x, y]);
    const dash = `fill-opacity=".2" stroke="${CREAM}" stroke-width="2.4" stroke-dasharray="8 6" opacity=".5"`;
    if (!got) return poly([...BAND[0], ...flip(BAND[0]).reverse().slice(1), ...flip(BAND[1]), ...BAND[1].slice().reverse().slice(1)], '#000', dash) + poly(round(12, 62, 0, 150, 342), '#000', dash);
    const mid = k => BAND[0].map(([x, y], i) => [x + (BAND[1][i][0] - x) * k, y + (BAND[1][i][1] - y) * k]), stripe = k => [...mid(k), ...mid(1 - k).reverse()];
    return poly(right.map(([x, y]) => [x, y + 9]), '#000', 'opacity=".3"') + poly(flip(right), '#4f9fd6', EDGE) + poly(flip(stripe(0.34)), '#d9d2bf') + poly(right, '#7cc6f2', EDGE) + poly(stripe(0.34), CREAM)
      + poly([[128, 226], [172, 226], [166, 278], [134, 278]], '#d9a02f', EDGE) + poly([[128, 226], [150, 226], [150, 278], [134, 278]], '#ffe08a') + poly(round(12, 72, 0, 154, 354), '#000', 'opacity=".35"') + g(jewel(), 'translate(150 342)');
  }
  // The sash hangs from the shoulder, beside the collar, and crosses to the other hip.
  const FROM = [498, 78], TO = [150, 800], WIDE = 226, LEN = Math.hypot(TO[0] - FROM[0], TO[1] - FROM[1]), LEAN = Math.atan2(FROM[0] - TO[0], TO[1] - FROM[1]) * 180 / Math.PI;
  const onSash = (along, across) => { const [dx, dy] = [(TO[0] - FROM[0]) / LEN, (TO[1] - FROM[1]) / LEN]; return [FROM[0] + dx * along + dy * across, FROM[1] + dy * along - dx * across]; };
  function sash() {
    const w = WIDE / 2, strip = (a, b, c, more) => poly([onSash(-90, a), onSash(LEN + 1500, a), onSash(LEN + 1500, b), onSash(-90, b)], c, more);
    return strip(w, w + 14, '#000', 'opacity=".35"') + strip(-w, w, '#8f2a26', EDGE) + strip(-w, -20, '#a03029') + strip(-w, -w + 11, '#f0c04e') + strip(w - 11, w, '#d9a02f') + strip(-w + 16, -w + 19, '#6d1a18') + strip(w - 19, w - 16, '#6d1a18');
  }

  // Everything on it can be picked: `item` gives what to say about each.
  function draw(save) {
    const best = save.endless?.score || 0, deep = save.endless?.deep || 0, rank = rankFor(best), next = RANKS[rank + 1];
    const item = (inner, at, name, note, more = '') => g(`<title>${name}. ${note}</title>${inner}`, at, `class="item" tabindex="0" role="button" data-name="${name}" data-note="${note}" ${more}`);
    const place = ([x, y], turn = 0) => `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})`;
    const top = MEDALS.find(m => m.id === 'honors'), won = m => m.met(save), about = m => won(m) ? `Earned: ${m.how.toLowerCase()}.` : `${m.how}.`;
    let out = room() + tunic() + item(honors(won(top)), '', top.name, about(top)) + `<clipPath id="cloth"><polygon points="${pts(OUTLINE)}"/></clipPath>` + g(sash(), '', 'clip-path="url(#cloth)"') + line([[440, 60], [905, 216]], INK, 3) + collar();
    Z.LEVELS.forEach((zone, i) => {
      const got = Object.fromEntries(GOALS.map(goal => [goal, !!save.earned[i + goal]])), n = GOALS.slice(1).filter(goal => got[goal]).length;
      const left = [['target', zone.target.label], ['kills', 'Destroy 60% of enemies'], ['clean', 'Never touch the rock']].filter(([goal]) => !got[goal]).map(([, label]) => label);
      const note = !got.clear ? 'Clear this zone to earn its patch.' : left.length ? `Cleared, with ${n} of 3 stars. Still to do: ${left.join(', ')}.` : 'Cleared, with every objective met.';
      out += item(g(patch(zone.theme, got, `patch-${i}`), 'translate(-14 0)') + g(stars(got), 'translate(77 0)'), place(onSash(84 + i * 97.5, 0), LEAN), zone.name, note);
    });
    // The shoulder board, with the neck end to the left
    const shape = [[-158, 0], [-132, -56], [166, -56], [166, 56], [-132, 56]], within = [[-146, 0], [-125, -46], [156, -46], [156, 46], [-125, 46]];
    const board = poly(shape, '#000', 'opacity=".4" transform="translate(5 12)"') + poly(shape, '#10182f', EDGE) + poly([[-158, 0], [-132, -56], [166, -56], [166, 0]], '#1a2547') + poly(within, 'none', 'stroke="#d9a02f" stroke-width="6"');
    out += item(board + g(badge(rank), 'translate(8 0) scale(1.2)'), place([752, 222], 18.5), RANKS[rank].name, best ? `Best endless score ${money(best)}. ${next ? `${next.name} at ${money(next.score)}.` : 'The highest rank there is.'}` : 'Fly endless mode to earn your first promotion.', 'data-rank');
    DEPTHS.forEach((d, i) => { out += item(g(ribbon(d, deep >= d), 'scale(1.5)'), place(i < 3 ? [548 + i * 108, 358] : [602 + (i - 3) * 108, 396]), `Sector ${d}`, deep >= d ? `Your deepest run reached sector ${deep}.` : `Reach sector ${d} in endless mode.`); });
    MEDALS.filter(m => m !== top).forEach((m, i) => { out += item(g(medal(m, won(m)), 'scale(1.5)'), place([536 + i * 120, 462]), m.name, about(m)); });
    return out;
  }

  return { RANKS, MEDALS, DEPTHS, rankFor, badge, patch, medal, honors, ribbon, draw };
})();
