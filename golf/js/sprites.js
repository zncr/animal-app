/* The drawing box: colours, trees and rocks, chunky golfers, animals, vehicles, small pictures and thought bubbles.
 * Everything is drawn by code around its own feet, at the size it has at zoom 1 (one square is 64 by 32, one unit of height is 40).
 * Pictures that are used again and again are kept as small bitmaps by art.sprite. Nothing here touches the page until it is asked to draw. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { OBJ, SURF } = GT,
    art = (GT.art = {}),
    TAU = Math.PI * 2;

  /* ---------- colours: lists of red, green, blue ---------- */
  const known = new Map();
  const rgb = (art.rgb = function (c) {
    if (typeof c !== 'string') return c || [128, 128, 128];
    let v = known.get(c);
    if (v) return v;
    let h = c.replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    const n = parseInt(h, 16);
    v = Number.isNaN(n) ? [128, 128, 128] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    known.set(c, v);
    return v;
  });
  const mix = (art.mix = (a, b, t) => {
    a = rgb(a);
    b = rgb(b);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  });
  const css = (art.css = (c, al) => {
    c = rgb(c);
    const r = (c[0] + 0.5) | 0,
      g = (c[1] + 0.5) | 0,
      b = (c[2] + 0.5) | 0;
    return al === undefined ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${al})`;
  });
  // Lighter (k above 0, towards warm sunlight) or darker (below 0, towards cool shade).
  const tone = (art.tone = function (c, k) {
    c = rgb(c);
    return k < 0 ? mix(c, [c[0] * 0.28 + 6, c[1] * 0.3 + 8, c[2] * 0.42 + 26], -k) : mix(c, [255, 250, 222], k);
  });
  const T = (c, k) => css(tone(c, k));
  // The club's two colours and its badge.
  art.club = () => (GT.clubLook && GT.clubLook()) || { a: '#ff5a4f', b: '#ffffff', badge: 0 };

  /* ---------- bitmaps kept for reuse ---------- */
  art.canvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  };
  art.STEPS = [0.35, 0.5, 0.71, 1, 1.41, 2, 2.83, 4, 5.2];
  art.stepFor = s => {
    for (let i = 0; i < art.STEPS.length; i++) if (art.STEPS[i] >= s * 0.93) return i;
    return art.STEPS.length - 1;
  };
  const kept = new Map();
  let total = 0,
    clock = 0;
  art.budget = 14e6; // pixels, all sprites together
  // box is [left, top, right, bottom] around the feet at zoom 1; draw(ctx) paints there. Returns {img, x, y, s, used}.
  art.sprite = function (key, box, step, draw) {
    const id = key + '@' + step;
    let e = kept.get(id);
    if (e) {
      e.used = clock;
      return e;
    }
    const s = art.STEPS[step],
      w = Math.ceil((box[2] - box[0]) * s) + 2,
      h = Math.ceil((box[3] - box[1]) * s) + 2,
      img = art.canvas(w, h),
      c = img.getContext('2d');
    c.setTransform(s, 0, 0, s, 1 - box[0] * s, 1 - box[1] * s);
    draw(c);
    e = { img, x: box[0] - 1 / s, y: box[1] - 1 / s, w: w / s, h: h / s, s, used: clock, px: w * h };
    kept.set(id, e);
    total += e.px;
    return e;
  };
  art.tick = function () {
    clock++;
    if (total < art.budget || clock % 30) return;
    const old = [...kept].sort((a, b) => a[1].used - b[1].used);
    for (const [id, e] of old) {
      if (total < art.budget * 0.7 || clock - e.used < 60) break;
      kept.delete(id);
      total -= e.px;
      e.gone = true;
    }
  };
  art.forget = part => {
    for (const [id, e] of [...kept])
      if (!part || id.startsWith(part)) {
        kept.delete(id);
        total -= e.px;
        e.gone = true;
      }
  };
  art.now = () => clock;
  art.stats = () => ({ sprites: kept.size, mpx: total / 1e6 });

  /* ---------- simple shapes ---------- */
  const disc = (c, x, y, r, col) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, TAU);
    c.fill();
  };
  const oval = (art.oval = (c, x, y, rx, ry, col, turn) => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn || 0, 0, TAU);
    c.fill();
  });
  const line = (art.line = (c, pts, w, col) => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.stroke();
  });
  const poly = (art.poly = (c, pts, col) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    c.fill();
  });
  art.round = (c, x, y, w, h, r) => {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };
  // A thick line with round ends, as a path that can be filled or clipped to.
  const pill = (c, x0, y0, x1, y1, r) => {
    const a = Math.atan2(y1 - y0, x1 - x0);
    c.beginPath();
    c.arc(x0, y0, r, a + Math.PI / 2, a + Math.PI * 1.5);
    c.arc(x1, y1, r, a - Math.PI / 2, a + Math.PI / 2);
    c.closePath();
  };

  /* ---------- trees, rocks and other things that grow ---------- */
  // One puff of leaves: dark underneath, the main colour, and light from the upper left.
  function puff(c, x, y, r, col, k) {
    disc(c, x, y, r, T(col, -0.3 + k));
    disc(c, x - r * 0.1, y - r * 0.13, r * 0.88, T(col, -0.04 + k));
    disc(c, x - r * 0.26, y - r * 0.32, r * 0.56, T(col, 0.16 + k));
  }
  // A crown made of puffs, painted from the back to the front, darker to the lower right.
  function crown(c, puffs, col, R, cx, cy) {
    c.fillStyle = T(col, -0.42);
    for (const p of puffs) {
      c.beginPath();
      c.arc(p[0] + 1.2, p[1] + 1.6, p[2], 0, TAU);
      c.fill();
    }
    for (const p of puffs) {
      const k = GT.clamp((-((p[0] - cx) * 0.55 + (p[1] - cy) * 0.75) / R) * 0.22, -0.2, 0.2);
      puff(c, p[0], p[1], p[2], p[3] || col, k);
    }
  }
  // Small marks that say leaves: short curved strokes, light on the lit side.
  function leaves(c, r, n, cx, cy, rx, ry, col) {
    for (let i = 0; i < n; i++) {
      const a = r() * TAU,
        d = Math.sqrt(r()) * 0.85,
        x = cx + Math.cos(a) * d * rx,
        y = cy + Math.sin(a) * d * ry,
        lit = (x - cx) / rx + ((y - cy) / ry) * 1.2 < 0;
      c.strokeStyle = css(tone(col, lit ? 0.38 : -0.32), 0.75);
      c.lineWidth = 1;
      c.beginPath();
      c.arc(x, y, 1.9, Math.PI * 1.05, Math.PI * 1.8);
      c.stroke();
    }
  }
  const trunk = (c, x, w, top, col, lean) => {
    lean = lean || 0;
    poly(c, [x - w * 0.75, 0, x - w * 0.42 + lean, top, x + w * 0.42 + lean, top, x + w * 0.85, 0.5], T(col, -0.28));
    poly(c, [x - w * 0.75, 0, x - w * 0.42 + lean, top, x + w * 0.06 + lean, top, x + w * 0.15, 0.5], T(col, 0.08));
  };
  function boughs(c, r, x, y, len, a, w, col, depth) {
    const nx = x + Math.cos(a) * len,
      ny = y + Math.sin(a) * len;
    line(c, [x, y, nx, ny], w, T(col, depth % 2 ? -0.18 : 0.06));
    if (depth <= 0) return;
    for (const s of [-1, 1]) boughs(c, r, nx, ny, len * (0.62 + r() * 0.16), a + s * (0.36 + r() * 0.3), w * 0.62, col, depth - 1);
  }
  const FALL = ['#e8902e', '#d9622b', '#efb02f', '#c94f2e', '#e07a2a'];
  const LEAF = {
    [OBJ.OAK]: [['#6cbd3e', '#62b33b', '#79c545'], ['#4ca33a', '#429838', '#57ab3f'], FALL],
    [OBJ.BIRCH]: [
      ['#a3d75c', '#97cf55', '#aedd68'],
      ['#7fc24c', '#74b947', '#8bcb55'],
      ['#f5c935', '#efb82c', '#f8d654'],
    ],
    [OBJ.CHERRY]: [
      ['#ff9fc4', '#ffb3d1', '#ff8cb8'],
      ['#5fb54a', '#54ab46', '#6abf50'],
      ['#d9503f', '#c9433b', '#e2663f'],
    ],
  };
  art.leafy = { crown, leaves, boughs, LEAF }; // for trees that are drawn elsewhere
  function broad(c, r, v, o, kind) {
    const birch = kind === OBJ.BIRCH,
      cherry = kind === OBJ.CHERRY,
      bark = birch ? '#f1efe6' : cherry ? '#7a4b41' : '#86603f',
      H = (o.tall ? 152 : birch ? 60 : cherry ? 46 : 62) * o.size,
      R = (o.tall ? (birch ? 25 : 39) : birch ? 15 : cherry ? 21 : 24) * o.size,
      cy = -H + R * 0.92;
    if (o.season === 3 && !o.green) return bare(c, r, bark, H, R, birch, o);
    const bloom = o.season === 0 && !o.green && !birch && !cherry && v % 3 === 1; // one in three is out in blossom
    const col = o.tint(bloom ? (v % 2 ? '#fbe3ee' : '#ffd0e0') : r.pick(LEAF[kind][Math.min(2, o.season)]));
    trunk(c, 0, (birch ? 5 : 7.5) * (o.tall ? 1.7 : 1), cy + R * 0.3, o.tint(bark), birch ? 1.5 : 0);
    if (birch) for (let i = 0; i < (o.tall ? 14 : 5); i++) line(c, [-2.4 + r() * 2, -5 - i * 6, 0.6 + r() * 1.6, -5 - i * 6], 1.3, '#4a4642');
    else line(c, [0.5, cy + R * 0.75, 5, cy + R * 0.3], 2.6, T(o.tint(bark), -0.2));
    if (o.tall && !birch)
      for (const [s, h] of [[-1, 0.42], [1, 0.52]]) line(c, [0, -H * (h - 0.1), s * R * 0.5, -H * h - 6], 4, T(o.tint(bark), -0.1));
    const puffs = [],
      n = birch ? (o.tall ? 10 : 7) : o.tall ? 11 : 9,
      deep = o.tall ? 3 : 1.75; // how far down the leaves of a birch hang
    if (birch)
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1),
          w = Math.sin(Math.PI * (0.18 + t * 0.74));
        puffs.push([(i % 2 ? 1 : -1) * w * R * 0.5 * r.range(0.6, 1) + 1.5, -H + R * 0.5 + t * R * deep, R * (0.42 + w * 0.22)]);
      }
    else {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r() * 0.5,
          d = i % 3 === 0 ? 0.42 : 0.64;
        puffs.push([Math.cos(a) * R * d * 1.08, cy + Math.sin(a) * R * d * 0.82, R * r.range(0.4, 0.52)]);
      }
      puffs.push([-R * 0.14, cy - R * 0.16, R * 0.6]);
      // Clumps of leaves on the lower branches.
      if (o.tall) for (const [x, h, q] of [[-0.62, 0.46, 0.34], [0.66, 0.57, 0.4], [-0.5, 0.58, 0.36]]) puffs.push([x * R, -H * h, q * R]);
    }
    puffs.sort((a, b) => a[1] - b[1]);
    if (!birch) puffs.push([-R * 0.2, cy - R * 0.22, R * 0.46]);
    crown(c, puffs, col, R, 0, cy);
    leaves(c, r, birch ? 12 : 18, -1, cy + (birch ? R * 0.3 : 0), R * 0.92, R * (birch ? 1.1 : 0.85), col);
    if ((cherry && o.season === 0) || bloom)
      for (let i = 0; i < 14; i++) {
        const a = r() * TAU,
          d = Math.sqrt(r()) * R * 0.95;
        disc(c, Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, 1.4, i % 3 ? '#fff0f6' : '#e85f97');
      }
    if (cherry && o.season === 1)
      for (let i = 0; i < 7; i++) {
        const a = r() * TAU,
          d = Math.sqrt(r()) * R * 0.85;
        disc(c, Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 1.7, '#d8243c');
      }
  }
  function bare(c, r, bark, H, R, birch, o) {
    const col = o.tint(bark);
    trunk(c, 0, (birch ? 4.5 : 7) * (o.tall ? 1.7 : 1), -H * 0.42, col, 0);
    for (const a of [-2.35, -1.95, -1.5, -1.12, -0.75]) boughs(c, r, 0, -H * 0.4, H * 0.24 * r.range(0.85, 1.1), a, (birch ? 2.2 : 3.2) * (o.tall ? 1.6 : 1), col, o.tall ? 3 : 2);
    if (o.frost)
      for (let i = 0; i < 16; i++) {
        const a = -Math.PI * r(),
          d = R * r.range(0.45, 1.05);
        oval(c, Math.cos(a) * d, -H * 0.55 + Math.sin(a) * d * 0.9, 2.6, 1.3, 'rgba(255,255,255,.9)');
      }
  }
  function pine(c, r, v, o) {
    const H = (o.tall ? 158 : 78) * o.size * r.range(0.92, 1.08),
      col = o.tint(r.pick(['#2f8f5b', '#2a8454', '#3a9862'])),
      n = o.tall ? 7 : 4,
      W = (o.tall ? 31 : 19) * o.size,
      foot = o.tall ? 24 : 9;
    trunk(c, 0, o.tall ? 10 : 6, -foot - 5, o.tint('#7d5637'));
    for (let i = 0; i < n; i++) {
      const t = i / n,
        base = -foot - t * H * (o.tall ? 0.74 : 0.7),
        top = base - H * (o.tall ? 0.28 - t * 0.08 : 0.42 - t * 0.12),
        w = W * (1 - t * 0.68),
        k = t * 0.1;
      const skirt = (sh, sx) => {
        c.beginPath();
        c.moveTo(sx * 0.4, top);
        c.quadraticCurveTo(w * 0.35 + sx, base - H * 0.12, w * sh + sx, base - 2);
        for (let j = 3; j >= -3; j--) {
          const x = (w * sh * j) / 3.5 + sx;
          c.quadraticCurveTo(x + w * 0.12, base + 5.5 * (1 - Math.abs(j) / 5), x - w * 0.13, base + (j % 2 ? 0.6 : 2.4));
        }
        c.quadraticCurveTo(-w * 0.35 + sx, base - H * 0.12, sx * 0.4, top);
        c.closePath();
      };
      c.fillStyle = T(col, -0.42 + k);
      skirt(1.02, 0.6);
      c.fill();
      c.save();
      skirt(1, 0);
      c.clip();
      c.fillStyle = T(col, -0.08 + k);
      c.fillRect(-60, top - 5, 120, 80);
      poly(c, [0, top - 4, -w * 1.3, top - 4, -w * 1.3, base + 8, -w * 0.25, base + 8, -w * 0.02, top + 6], T(col, 0.12 + k));
      poly(c, [2, top, w * 1.4, base - 4, w * 1.4, base + 9, w * 0.42, base + 9], T(col, -0.26 + k));
      if (o.snow) {
        c.fillStyle = '#f7fbff';
        c.beginPath();
        c.moveTo(0, top - 2);
        c.lineTo(w * 0.62, base - H * 0.1);
        for (let j = 2; j >= -2; j--)
          c.quadraticCurveTo(w * (j * 0.3 + 0.1), base - H * 0.02, w * (j * 0.3 - 0.12), base - H * (0.1 + (j % 2 ? 0.03 : 0)));
        c.closePath();
        c.fill();
        poly(c, [1, top, w * 0.62, base - H * 0.1, w * 0.2, base - H * 0.08], 'rgba(170,195,225,.55)');
      }
      c.restore();
    }
  }
  function palm(c, r, v, o) {
    const H = (o.tall ? 150 : 66) * o.size,
      lean = (v % 2 ? 1 : -1) * r.range(5, 10) * (o.tall ? 1.8 : 1),
      col = o.tint(r.pick(['#4caf4a', '#43a546', '#5ab84c'])),
      px = t => lean * t * t,
      n = 9;
    for (let i = 0; i < n; i++) {
      const t = i / n,
        t1 = (i + 1) / n,
        w = (4.6 - t * 1.8) * (o.tall ? 1.5 : 1);
      poly(c, [px(t) - w * 0.82, -H * t, px(t1) - w, -H * t1, px(t1) + w, -H * t1, px(t) + w * 0.82, -H * t], T('#b98a58', -0.22));
      poly(c, [px(t) - w * 0.82, -H * t, px(t1) - w, -H * t1, px(t1) + w * 0.1, -H * t1, px(t), -H * t], T('#c99a63', 0.1));
    }
    const frond = (a, L, k) => {
      const ex = lean + Math.cos(a) * L,
        ey = -H + Math.sin(a) * L * 0.5 + L * 0.36,
        mx = lean + Math.cos(a) * L * 0.55,
        my = -H + Math.sin(a) * L * 0.42 - L * 0.3,
        nx = -(ey - my),
        ny = ex - mx,
        q = Math.hypot(nx, ny) || 1;
      for (const s of [1, -1]) {
        c.fillStyle = T(col, k + (s * nx < 0 ? 0.12 : -0.14));
        c.beginPath();
        c.moveTo(lean, -H);
        c.quadraticCurveTo(mx, my, ex, ey);
        c.quadraticCurveTo(mx + (nx / q) * 7 * s, my + (ny / q) * 7 * s + 2, lean, -H);
        c.fill();
      }
    };
    const list = [];
    for (let i = 0; i < 9; i++) list.push((i / 9) * TAU + v * 0.4);
    list.sort((a, b) => Math.sin(a) - Math.sin(b));
    for (const a of list) frond(a, (o.tall ? 40 : 27) * o.size, Math.sin(a) < -0.2 ? -0.2 : Math.cos(a) < 0 ? 0.08 : -0.04);
    disc(c, lean - 2.5, -H + 2.5, 2.6, '#a8642f');
    disc(c, lean + 2.6, -H + 3, 2.6, '#8d5127');
    disc(c, lean - 3.2, -H + 1.7, 1, '#d99a5b');
  }
  function cactus(c, r, v, o) {
    const H = 34 * o.size * r.range(0.9, 1.15),
      col = o.tint(r.pick(['#4c9c5b', '#55a862', '#459255'])),
      arm = (x, y, dx, up, w) => {
        for (const [k, q, off] of [
          [-0.32, 1, 0.7],
          [0.02, 0.8, -0.5],
        ])
          line(c, [x + off * 0.4, y, x + dx + off * 0.4, y, x + dx + off * 0.4, y - up], w * q, T(col, k));
        line(c, [x + dx - w * 0.2, y - 2, x + dx - w * 0.2, y - up], 1, T(col, 0.36));
      };
    const f = v % 2 ? 1 : -1;
    arm(0, -H * 0.42, 9 * f, H * 0.34, 5.6);
    if (v % 3) arm(0, -H * 0.6, -8 * f, H * 0.26, 5);
    line(c, [0.6, -2, 0.6, -H], 9.4, T(col, -0.32));
    line(c, [-0.5, -2.5, -0.5, -H], 7.8, T(col, 0));
    line(c, [-2.6, -3, -2.6, -H], 1.3, T(col, 0.34));
    line(c, [0.8, -3, 0.8, -H - 1], 1, T(col, -0.24));
    line(c, [-0.9, -3, -0.9, -H - 2], 0.8, T(col, 0.18));
    if (o.season < 2) {
      for (const [x, y] of [
        [-1, -H - 4.5],
        [9 * f, -H * 0.76 - 3],
      ]) {
        disc(c, x, y, 2.6, '#ff6f9c');
        disc(c, x - 0.5, y - 0.6, 1.2, '#ffe06b');
      }
    }
  }
  function bush(c, r, v, o) {
    const gorse = o.biome === 'links',
      col = o.tint(
        gorse
          ? r.pick(['#6e9a3f', '#648f3b'])
          : o.season === 2
            ? r.pick(['#b8a03a', '#c98236', '#8fa83f'])
            : r.pick(['#58ab45', '#4d9f42', '#66b64c']),
      ),
      R = 12 * o.size,
      puffs = [
        [-7, -8, R * 0.6],
        [7, -8, R * 0.58],
        [0, -11, R * 0.72],
        [-3, -5.5, R * 0.6],
        [5, -5, R * 0.52],
      ];
    crown(c, puffs, col, R, 0, -8);
    leaves(c, r, 8, 0, -9, R, R * 0.7, col);
    const dots = (n, a, b) => {
      for (let i = 0; i < n; i++) {
        const t = r() * TAU,
          d = Math.sqrt(r()) * R * 0.95;
        const x = Math.cos(t) * d,
          y = -9 + Math.sin(t) * d * 0.72;
        disc(c, x, y, 1.7, a);
        disc(c, x - 0.4, y - 0.5, 0.9, b);
      }
    };
    if (gorse) dots(o.season === 3 ? 6 : 17, '#f2b91f', '#ffe15c');
    else if (o.season === 0) dots(8, '#ffffff', '#ffe0ec');
    else if (o.season >= 2) dots(8, '#c9302f', '#ff7a5e');
    if (o.frost) oval(c, -3, -17, 7, 2.4, 'rgba(255,255,255,.85)');
  }
  function rock(c, r, v, o) {
    const base = o.biome === 'desert' ? '#cf7548' : o.biome === 'links' ? '#a9a294' : '#9aa0a3',
      col = o.tint(base),
      s = o.size * r.range(0.85, 1.15),
      f = v % 2 ? 1 : -1,
      P = p => p.map((q, i) => (i % 2 ? q * s : q * s * f));
    const one = (x, y, k) => {
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      poly(c, P([-14, 0, -12, -9, -4, -16, 6, -14, 13, -6, 14, 1, 2, 4]), T(col, f > 0 ? -0.3 : -0.02));
      poly(c, P([-14, 0, -12, -9, -4, -16, 1, -8, 2, 4]), T(col, f > 0 ? 0.04 : -0.32));
      poly(c, P([-12, -9, -4, -16, 6, -14, 13, -6, 1, -8]), T(col, 0.3));
      c.restore();
    };
    one(v % 3 ? 8 * f : -8 * f, 2, 0.55);
    one(0, 0, 1);
    if (o.biome !== 'desert') {
      oval(c, -4, -2, 3.4, 1.3, 'rgba(110,150,70,.55)');
    }
    if (o.frost) poly(c, P([-10, -11, -4, -16, 6, -14, 10, -9, 1, -9]), 'rgba(255,255,255,.9)');
  }
  function scrub(c, r, v, o) {
    const col = o.tint(r.pick(['#a69a4e', '#b58f4c', '#8f9550']));
    for (let i = 0; i < 17; i++) {
      const a = -Math.PI * (0.08 + (0.84 * i) / 16) + r.range(-0.1, 0.1),
        L = r.range(8, 15) * o.size;
      line(
        c,
        [r.range(-3, 3), 0, Math.cos(a) * L * 0.6, Math.sin(a) * L * 0.62, Math.cos(a) * L * 1.1, Math.sin(a) * L * 0.85],
        1.5,
        T(col, i % 3 === 0 ? 0.28 : i % 3 === 1 ? -0.05 : -0.32),
      );
    }
    if (v % 2) for (let i = 0; i < 4; i++) disc(c, r.range(-9, 9), r.range(-12, -6), 1.2, '#f4d66b');
  }
  function reeds(c, r, v, o) {
    const col = o.tint(o.season === 2 ? '#c2a548' : o.season === 3 ? '#cdb77c' : '#6fae48');
    for (let i = 0; i < 13; i++) {
      const x = r.range(-12, 12),
        L = r.range(11, 20) * o.size,
        b = r.range(-4, 5);
      c.strokeStyle = T(col, r.range(-0.3, 0.25));
      c.lineWidth = 1.7;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, r.range(-1, 3));
      c.quadraticCurveTo(x, -L * 0.6, x + b, -L);
      c.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const x = -9 + i * 6 + r.range(-2, 2),
        L = r.range(15, 22);
      line(c, [x, 0, x, -L], 1.2, T('#8a9a4a', -0.1));
      line(c, [x, -L + 5, x, -L], 3, '#7a4a2b');
      line(c, [x - 0.7, -L + 4.5, x - 0.7, -L + 1], 1, '#a86f43');
    }
  }
  const GROW = {
    [OBJ.OAK]: broad,
    [OBJ.BIRCH]: broad,
    [OBJ.CHERRY]: broad,
    [OBJ.PINE]: pine,
    [OBJ.PALM]: palm,
    [OBJ.CACTUS]: cactus,
    [OBJ.BUSH]: bush,
    [OBJ.ROCK]: rock,
    [OBJ.SCRUB]: scrub,
    [OBJ.REEDS]: reeds,
  };
  art.TREE_BOX = {
    [OBJ.OAK]: [-32, -76, 32, 6],
    [OBJ.BIRCH]: [-24, -74, 24, 6],
    [OBJ.PINE]: [-26, -98, 26, 8],
    [OBJ.PALM]: [-44, -96, 44, 6],
    [OBJ.CACTUS]: [-18, -52, 18, 5],
    [OBJ.BUSH]: [-20, -26, 20, 6],
    [OBJ.ROCK]: [-24, -24, 24, 8],
    [OBJ.CHERRY]: [-30, -58, 30, 6],
    [OBJ.SCRUB]: [-18, -18, 18, 4],
    [OBJ.REEDS]: [-20, -28, 20, 6],
    [OBJ.TALLOAK]: [-52, -176, 52, 8],
    [OBJ.TALLBIRCH]: [-36, -176, 36, 8],
    [OBJ.TALLPINE]: [-42, -196, 42, 10],
    [OBJ.TALLPALM]: [-70, -190, 70, 8],
  };
  art.VARIANTS = 6;
  // o: {biome, season, dull (land that is not yours yet), snow}. The same kind and variant always look the same.
  art.tree = function (c, kind, v, o) {
    const tall = !!GT.OBJECTS[kind].of;
    kind = GT.kindOf(kind);
    const r = GT.rng(kind * 977 + v * 131 + 5),
      cold = o.season === 3 && (o.biome === 'park' || o.biome === 'mountain'),
      haze = o.haze || [196, 208, 196];
    const opt = {
      biome: o.biome,
      season: o.season,
      snow: o.snow || (o.biome === 'mountain' && o.season === 3),
      frost: cold,
      green: o.biome === 'desert',
      tall,
      size: tall ? 0.94 + (v % 3) * 0.05 : 0.9 + (v % 3) * 0.09,
      tint: col => {
        let k = cold ? mix(col, [225, 236, 240], 0.16) : rgb(col);
        if (o.dull) k = mix(k, haze, 0.42);
        return k;
      },
    };
    c.lineCap = 'round';
    (GROW[kind] || bush)(c, r, v, opt, kind);
  };

  /* ---------- toys: things built from balls and rods that can face any way ---------- */
  // yaw is the way the toy looks on the screen: 0 to the right, a quarter turn towards us, half a turn to the left. Points are [forward, right, up].
  function Toy(px, yaw) {
    const C = Math.cos(yaw),
      S = Math.sin(yaw),
      parts = [];
    const at = p => [(p[0] * C - p[1] * S) * px, ((p[0] * S + p[1] * C) * 0.5 - p[2]) * px],
      near = p => (p[0] * S + p[1] * C) * 0.866 + p[2] * 0.5;
    const add = (key, bias, draw) => parts.push({ k: key + (bias || 0), draw });
    const toy = {
      at,
      near,
      px,
      C,
      S,
      ball: (p, r, col, o) => {
        o = o || {};
        add(near(p), o.bias, (c, ol) => {
          const [x, y] = at(p),
            R = r * px,
            ry = R * (o.flat || 1);
          if (ol) return oval(c, x, y, R + ol, ry + ol, toy.ink);
          oval(c, x, y, R, ry, T(col, -0.24));
          oval(c, x - R * 0.09, y - ry * 0.11, R * 0.9, ry * 0.88, css(col));
          if (!o.matt) oval(c, x - R * 0.32, y - ry * 0.4, R * 0.42, ry * 0.36, css(tone(col, 0.5), 0.55));
          if (o.over) o.over(c, x, y, R);
        });
        return toy;
      },
      rod: (p, q, w, col, o) => {
        o = o || {};
        add((near(p) + near(q)) / 2, o.bias, (c, ol) => {
          const [x0, y0] = at(p),
            [x1, y1] = at(q),
            r = (w * px) / 2;
          if (ol) {
            c.fillStyle = toy.ink;
            pill(c, x0, y0, x1, y1, r + (o.thin ? ol * 0.6 : ol));
            c.fill();
            return;
          }
          c.fillStyle = T(col, -0.24);
          pill(c, x0, y0, x1, y1, r);
          c.fill();
          c.fillStyle = css(col);
          pill(c, x0 - r * 0.16, y0 - r * 0.1, x1 - r * 0.16, y1 - r * 0.1, r * 0.82);
          c.fill();
          if (o.over) {
            c.save();
            pill(c, x0, y0, x1, y1, r);
            c.clip();
            o.over(c, x0, y0, x1, y1, r);
            c.restore();
          }
        });
        return toy;
      },
      // A box from [f0, s0, z0] to [f1, s1, z1], showing its top and the two sides that face us.
      box: (a, b, col, o) => {
        o = o || {};
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        add(near(m), o.bias, (c, ol) => {
          const K = [
              [a[0], a[1]],
              [b[0], a[1]],
              [b[0], b[1]],
              [a[0], b[1]],
            ],
            faces = [];
          for (let i = 0; i < 4; i++) {
            const p = K[i],
              q = K[(i + 1) % 4],
              nf = q[1] - p[1],
              ns = p[0] - q[0],
              L = Math.hypot(nf, ns) || 1;
            if ((nf * S + ns * C) / L > 0.02)
              faces.push([
                [...at([p[0], p[1], a[2]]), ...at([q[0], q[1], a[2]]), ...at([q[0], q[1], b[2]]), ...at([p[0], p[1], b[2]])],
                -(nf * C - ns * S) / L,
              ]);
          }
          const top = K.flatMap(p => at([p[0], p[1], b[2]]));
          if (ol) {
            for (const f of [...faces.map(f => f[0]), top]) line(c, [...f, f[0], f[1]], ol * 2, toy.ink);
            return;
          }
          for (const [f, l] of faces) {
            poly(c, f, T(col, -0.16 + l * 0.16));
          }
          poly(c, top, T(o.top || col, 0.16));
          if (o.over) o.over(c, top);
        });
        return toy;
      },
      part: (p, bias, draw) => {
        add(near(p), bias, draw);
        return toy;
      },
      ink: 'rgba(38,34,48,.82)',
      paint: (c, ol) => {
        parts.sort((a, b) => a.k - b.k);
        if (ol) for (const p of parts) p.draw(c, ol);
        for (const p of parts) p.draw(c, 0);
      },
    };
    return toy;
  }
  art.Toy = Toy;

  /* ---------- people ---------- */
  art.SKIN = ['#ffd9bd', '#f6c199', '#e3a273', '#c07f50', '#935a35', '#643c26'];
  art.HAIR = ['#2c2622', '#5b3a24', '#96602f', '#e0b04c', '#c8562c', '#b9b9bd', '#f3f1ea'];
  const G0 = -0.05; // ankles sink a little into the grass
  // Where hands and feet are for each pose. Index 0 is the left hand or foot, 1 the right. A golfer who swings has the target on the left.
  function stance(pose, t) {
    const j = {
        lean: 0,
        drop: 0,
        up: 0,
        feet: [
          [0, -0.075, 0],
          [0, 0.075, 0],
        ],
        hands: [
          [0.03, -0.2, 0.3],
          [0.03, 0.2, 0.3],
        ],
        nod: 0,
        mouth: 'smile',
        club: null,
        item: null,
        bag: false,
      },
      w = Math.sin(t * 2.1);
    if (pose === 'walk') {
      const a = t * 9.4,
        s = Math.sin(a),
        k = Math.cos(a);
      j.up = Math.abs(k) * 0.028;
      j.lean = 0.03;
      j.bag = true;
      j.feet = [
        [s * 0.15, -0.07, Math.max(0, k) * 0.075],
        [-s * 0.15, 0.07, Math.max(0, -k) * 0.075],
      ];
      j.hands = [
        [-s * 0.15 + 0.02, -0.2, 0.32 + Math.abs(s) * 0.03],
        [s * 0.15 + 0.02, 0.2, 0.32 + Math.abs(s) * 0.03],
      ];
    } else if (pose === 'aim' || pose === 'putt' || pose === 'swing') {
      j.lean = 0.07;
      j.nod = 0.05;
      j.feet = [
        [0, -0.12, 0],
        [0, 0.12, 0],
      ];
      let a = 0,
        cock = 1;
      j.mouth = 'flat';
      if (pose === 'aim') a = Math.sin(t * 3.2) * 0.07;
      if (pose === 'putt') a = t < 0.3 ? t * 1.3 : t < 0.45 ? 0.39 - (t - 0.3) * 4.8 : Math.max(-0.4, -0.33 - (t - 0.45) * 0.2);
      if (pose === 'swing') {
        const e = x => x * x * (3 - 2 * x);
        if (t < 0.26) {
          a = e(t / 0.26) * 2.35;
          cock = 1.45;
        } else if (t < 0.4) {
          const q = (t - 0.26) / 0.14;
          a = 2.35 * (1 - q * q);
          cock = 1.45 - q * 0.45;
        } else {
          const q = Math.min(1, (t - 0.4) / 0.2);
          a = -e(q) * 2.55;
          cock = 1 + q * 0.45;
          j.nod = 0.05 - q * 0.05;
          j.lean = 0.07 - q * 0.05;
          if (q > 0.5) j.feet[1] = [-0.02, 0.1, 0.03];
          j.twist = -q * 0.9;
          j.mouth = 'smile';
        }
        if (t < 0.4) j.twist = a * 0.22;
      }
      const R = 0.29,
        hs = Math.sin(a) * R,
        hz = 0.58 - Math.cos(a) * R,
        hf = 0.19 - Math.abs(Math.sin(a)) * 0.05,
        L = pose === 'putt' ? 0.3 : 0.38,
        b = a * cock,
        H = [hf, hs, hz];
      j.hands = [
        [hf + 0.01, hs - 0.02, hz],
        [hf, hs + 0.02, hz - 0.03],
      ];
      const out = Math.cos(a) * 0.55;
      j.club = [H, [hf + L * Math.max(0.05, out) * 0.9, hs + Math.sin(b) * L, Math.max(0.015, hz - Math.cos(b) * L * 0.86)]];
      j.putter = pose === 'putt';
    } else if (pose === 'cheer') {
      const h = Math.abs(Math.sin(t * 6.5));
      j.up = h * 0.13;
      j.hands = [
        [0.02, -0.25, 0.86 + w * 0.02],
        [0.02, 0.25, 0.86 - w * 0.02],
      ];
      j.feet = [
        [0.02, -0.1, h * 0.03],
        [-0.02, 0.1, h * 0.05],
      ];
      j.club = [
        [0.02, 0.25, 0.86],
        [0.02, 0.42, 1.2],
      ];
      j.mouth = 'open';
    } else if (pose === 'sulk') {
      j.lean = 0.09;
      j.nod = 0.1;
      j.drop = 0.03;
      j.hands = [
        [0.14, -0.15, 0.2],
        [0.14, 0.15, 0.2],
      ];
      j.mouth = 'frown';
      j.club = [
        [0.14, 0.15, 0.2],
        [0.42, 0.24, 0.02],
      ];
    } else if (pose === 'sit') {
      j.drop = 0.1;
      j.feet = [
        [0.27, -0.08, 0.02],
        [0.27, 0.08, 0.02],
      ];
      j.hands = [
        [0.18, -0.1, 0.27],
        [0.18, 0.1, 0.27],
      ];
    } else if (pose === 'eat') {
      const b = Math.max(0, Math.sin(t * 5));
      j.hands[1] = [0.2, 0.05, 0.6 + b * 0.05];
      j.item = 'roll';
      j.mouth = b > 0.5 ? 'open' : 'smile';
    } else if (pose === 'look') {
      j.hands[1] = [0.2, 0.13, 0.84];
      j.lean = 0.03;
      j.mouth = 'flat';
      j.club = [
        [0.05, -0.21, 0.32],
        [0.07, -0.25, 0.02],
      ];
    } else if (pose === 'photo') {
      j.hands = [
        [0.23, -0.1, 0.72],
        [0.23, 0.1, 0.72],
      ];
      j.lean = -0.02;
      j.item = 'camera';
    } else if (pose === 'work') {
      const p = Math.sin(t * 5);
      j.lean = 0.07;
      j.hands = [
        [0.2 + p * 0.05, -0.08, 0.4],
        [0.12 + p * 0.05, 0.13, 0.5],
      ];
      j.item = 'rake';
      j.swayF = p * 0.07;
      j.mouth = 'flat';
    } else if (pose === 'drive') {
      j.drop = 0.08;
      j.feet = [
        [0.24, -0.08, 0.06],
        [0.24, 0.08, 0.06],
      ];
      j.hands = [
        [0.27, -0.1, 0.44],
        [0.27, 0.1, 0.44],
      ];
    } else if (pose === 'wave') {
      j.hands[1] = [0.05, 0.27 + Math.sin(t * 9) * 0.06, 0.86];
      j.mouth = 'open';
    } else {
      j.up = w * 0.004;
      j.club = [
        [0.08, 0.2, 0.33],
        [0.13, 0.25, 0.015],
      ];
      j.hands[1] = [0.08, 0.2, 0.34];
      if (Math.sin(t * 0.7) > 0.6) j.hands[0] = [0.06, -0.16, 0.36];
    }
    return j;
  }
  const LOOK0 = { skin: 1, hair: 1, style: 0, shirt: '#ff5a5f', legs: '#f4f1e8', hat: 1, hatCol: '#ffd23f', pattern: 0 };
  function shirt(c, x0, y0, x1, y1, r, look, dark) {
    const p = look.pattern | 0,
      L = Math.hypot(x1 - x0, y1 - y0) + r * 2;
    c.save();
    c.translate(x0, y0);
    c.rotate(Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2);
    const col = css(tone(look.shirt, 0.62), 0.85),
      alt = css(tone(look.shirt, -0.45), 0.6);
    if (p === 1) {
      c.fillStyle = col;
      for (let k = 0; k < 5; k++) c.fillRect(-r * 1.3, r - L * (0.2 + k * 0.2) - L * 0.045, r * 2.6, L * 0.09);
    }
    if (p === 2)
      for (let k = 0; k < 4; k++)
        for (let i = -1; i < 2; i++) {
          const x = i * r * 0.78 + (k % 2 ? r * 0.39 : 0),
            y = r - L * (0.1 + k * 0.24);
          poly(c, [x, y - L * 0.13, x + r * 0.34, y, x, y + L * 0.13, x - r * 0.34, y], k % 2 ? alt : col);
        }
    if (p === 3)
      for (let k = 0; k < 6; k++)
        for (let i = -2; i < 3; i++) disc(c, i * r * 0.48 + (k % 2 ? r * 0.24 : 0), r - L * (0.08 + k * 0.16), r * 0.11, col);
    if (p === 4) {
      c.fillStyle = '#ffe23d';
      for (const s of [-0.78, 0.36]) c.fillRect(s * r, -L * 1.2, r * 0.42, L * 2.4);
      c.fillRect(-r * 1.3, r - L * 0.46, r * 2.6, L * 0.17);
      c.fillStyle = '#ff8a2b';
      c.fillRect(-r * 1.3, r - L * 0.4, r * 2.6, L * 0.05);
    }
    c.fillStyle = 'rgba(30,24,60,.16)';
    c.fillRect(r * 0.42, -L * 1.2, r, L * 2.4);
    if (dark) {
      c.fillStyle = 'rgba(30,24,60,.22)';
      c.fillRect(-r * 1.4, r * 0.62, r * 2.8, r * 0.5);
    }
    c.restore();
  }
  function hairOn(t, H, R, look, away) {
    const st = look.style | 0,
      col = art.HAIR[look.hair | 0] || art.HAIR[1],
      p = (f, s, z) => [H[0] + f * R, H[1] + s * R, H[2] + z * R],
      hat = look.hat | 0;
    if (st !== 1) {
      t.ball(p(-0.2, 0, hat && hat !== 2 ? 0.02 : 0.16), R * 1.03, col, { matt: true });
      if (!hat || hat === 2) for (const s of [-0.5, 0, 0.5]) t.ball(p(0.42 - Math.abs(s) * 0.3, s, 0.82), R * 0.42, col, { matt: true, bias: 0.05 });
      else for (const s of [-0.86, 0.86]) t.ball(p(0.05, s, 0.1), R * 0.24, col, { matt: true });
    }
    if (st === 1) {
      for (const s of [-0.93, 0.93]) t.ball(p(-0.12, s, -0.02), R * 0.3, col, { matt: true });
      t.ball(p(-0.55, 0, -0.22), R * 0.62, col, { matt: true });
      t.rod(p(0.86, -0.3, -0.42), p(0.86, 0.3, -0.42), R * 0.24, col, { bias: 0.08 });
    }
    if (st === 2) for (const s of [-0.82, 0.82]) t.rod(p(-0.1, s, 0.35), p(0.02, s, -0.72), R * 0.52, col, { bias: -0.02 });
    if (st === 3) {
      t.ball(p(-1.02, 0, 0.5), R * 0.3, look.shirt, {});
      t.rod(p(-1.2, 0, 0.42), p(-1.55, 0, -0.75), R * 0.42, col);
    }
    if (st === 4)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU,
          q = 0.86;
        t.ball(p(Math.cos(a) * q - 0.18, Math.sin(a) * q, 0.42 - Math.cos(a) * 0.2), R * 0.46, col);
      }
    if (st === 4 && (!hat || hat === 2)) t.ball(p(-0.1, 0, 0.95), R * 0.6, col);
    if (st === 5) {
      t.rod(p(-0.55, 0, 0.2), p(-0.62, 0, -1.25), R * 1.35, col, { bias: -0.04 });
      for (const s of [-0.88, 0.88]) t.rod(p(-0.12, s, 0.2), p(-0.05, s * 0.96, -0.95), R * 0.34, col, { bias: -0.02 });
    }
    return away;
  }
  function hatOn(t, H, R, look) {
    const kind = look.hat | 0;
    if (!kind) return;
    const col = look.hatCol || '#ffffff',
      z0 = kind === 4 ? 0.56 : kind === 3 ? 0.52 : 0.46,
      R1 = R * 0.98,
      { C, S } = t;
    const ring = (z, k) => {
        const [x, y] = t.at([H[0], H[1], H[2] + z * R]);
        return [x, y, R1 * k * t.px];
      },
      peak = kind === 3 ? null : [H[0] + R * (kind === 4 ? 0.9 : 1.2), H[1], H[2] + R * (z0 + 0.02)];
    const brim = (c, ol) => {
      const [x, y, r] = ring(z0 + 0.02, 1);
      const w = r * (kind === 4 ? 0.8 : 0.92),
        out = r * (kind === 4 ? 1.24 : 1.72),
        P = (a, q) => [x + Math.cos(a + t.yaw) * q, y + Math.sin(a + t.yaw) * q * 0.5];
      const a = P(-0.95, w),
        b = P(-0.45, out),
        m = P(0, out * 1.03),
        d = P(0.45, out),
        e = P(0.95, w),
        path = o => {
          c.beginPath();
          c.moveTo(a[0], a[1] + o);
          c.quadraticCurveTo(b[0], b[1] + o, m[0], m[1] + o);
          c.quadraticCurveTo(d[0], d[1] + o, e[0], e[1] + o);
          c.closePath();
        };
      if (ol) {
        path(0);
        c.strokeStyle = t.ink;
        c.lineJoin = 'round';
        c.lineWidth = ol * 2;
        c.stroke();
        path(R * t.px * 0.1);
        c.stroke();
        return;
      }
      path(R * t.px * 0.1);
      c.fillStyle = T(col, -0.42);
      c.fill();
      path(0);
      c.fillStyle = T(col, S > 0 ? -0.12 : -0.05);
      c.fill();
    };
    const dome = (c, ol) => {
      const [x, y, r] = ring(z0, 1),
        top = R * t.px * (kind === 4 ? 0.5 : kind === 3 ? 0.78 : 0.74),
        w = r * (kind === 4 ? 1.12 : 1),
        path = o => {
          c.beginPath();
          c.moveTo(x - w - o, y);
          c.bezierCurveTo(x - w * 0.98 - o, y - top * 1.25 - o, x + w * 0.98 + o, y - top * 1.25 - o, x + w + o, y);
          c.ellipse(x, y, w + o, w * 0.46 + o, 0, 0, Math.PI);
          c.closePath();
        };
      if (ol) {
        path(ol);
        c.fillStyle = t.ink;
        c.fill();
        return;
      }
      path(0);
      c.fillStyle = T(col, -0.2);
      c.fill();
      c.save();
      path(0);
      c.clip();
      oval(c, x - w * 0.16, y - top * 0.36, w * 0.95, top * 0.85, css(col));
      oval(c, x - w * 0.4, y - top * 0.62, w * 0.36, top * 0.24, css(tone(col, 0.6), 0.6));
      if (kind === 1) {
        c.strokeStyle = css(tone(col, -0.4), 0.5);
        c.lineWidth = w * 0.07;
        c.beginPath();
        c.moveTo(x, y - top);
        c.quadraticCurveTo(x + C * w * 0.7, y - top * 0.4, x + C * w * 0.95, y + S * w * 0.45);
        c.stroke();
      }
      c.restore();
      disc(c, x, y - top * 0.93, w * 0.12, T(col, -0.2));
    };
    const band = (c, ol) => {
      const [x, y, r] = ring(z0, 1);
      c.lineWidth = r * 0.3 + (ol || 0) * 2;
      c.strokeStyle = ol ? t.ink : css(col);
      c.lineCap = 'butt';
      c.beginPath();
      c.ellipse(x, y - r * 0.08, r * 0.96, r * 0.48, 0, S > -0.2 ? 0.06 : -0.1, Math.PI + (S > -0.2 ? -0.06 : 0.1));
      c.stroke();
    };
    const wide = (c, ol) => {
      const [x, y, r] = ring(z0 - 0.06, 1);
      if (ol) return oval(c, x, y + r * 0.1, r * 1.36 + ol, r * 0.68 + ol, t.ink);
      oval(c, x, y + r * 0.13, r * 1.36, r * 0.66, T(col, -0.42));
      oval(c, x, y + r * 0.03, r * 1.34, r * 0.64, T(col, -0.08));
    };
    const h = [H[0], H[1], H[2] + R * 0.6];
    if (kind === 3)
      t.part(h, 0.1, (c, ol) => {
        wide(c, ol);
        dome(c, ol);
      });
    else
      t.part(h, 0.1, (c, ol) => {
        if (S < 0) brim(c, ol);
        if (kind === 2) band(c, ol);
        else dome(c, ol);
        if (S >= 0) brim(c, ol);
      });
    return peak;
  }
  function face(c, t, H, R, look, j) {
    const on = (f, s, z) => {
        const L = Math.hypot(f, s, z),
          p = [f / L, s / L, z / L];
        return { p: t.at([H[0] + p[0] * R, H[1] + p[1] * R, H[2] + p[2] * R]), v: (p[0] * t.S + p[1] * t.C) * 0.866 + p[2] * 0.5 };
      },
      r = R * t.px,
      skin = art.SKIN[look.skin | 0] || art.SKIN[1],
      ink = '#2a2430';
    for (const s of [-1, 1]) {
      const q = on(0.78, s * 0.62, -0.34);
      if (q.v > 0.2) oval(c, q.p[0], q.p[1], r * 0.17, r * 0.12, 'rgba(240,90,90,.32)');
    }
    for (const s of [-1, 1]) {
      const q = on(0.9, s * 0.4, 0.0);
      if (q.v < 0.16) continue;
      const k = Math.min(1, 0.45 + q.v * 0.7);
      oval(c, q.p[0], q.p[1], r * 0.125 * k, r * 0.19, ink);
      if (r > 9) disc(c, q.p[0] - r * 0.03, q.p[1] - r * 0.07, r * 0.05, '#fff');
      if (j.mouth === 'frown' || j.mouth === 'flat') {
        const a = on(0.85, s * 0.18, 0.3),
          b = on(0.8, s * 0.62, j.mouth === 'frown' ? 0.22 : 0.36);
        if (a.v > 0.2 && b.v > 0.1) line(c, [...a.p, ...b.p], r * 0.08, T(art.HAIR[look.hair | 0] || ink, -0.2));
      }
    }
    const m = on(0.92, 0, -0.5);
    if (m.v > 0.1) {
      const [x, y] = m.p,
        w = r * 0.26 * Math.min(1, 0.35 + m.v);
      c.strokeStyle = '#7a2f2f';
      c.lineWidth = r * 0.085;
      c.lineCap = 'round';
      c.beginPath();
      if (j.mouth === 'open') {
        oval(c, x, y + r * 0.04, w * 0.72, r * 0.17, '#8c2f35');
        oval(c, x, y + r * 0.12, w * 0.45, r * 0.07, '#ff8f8f');
      } else if (j.mouth === 'frown') {
        c.arc(x, y + w * 0.9, w * 0.9, -Math.PI * 0.8, -Math.PI * 0.2);
        c.stroke();
      } else if (j.mouth === 'flat') {
        c.moveTo(x - w * 0.6, y);
        c.lineTo(x + w * 0.6, y);
        c.stroke();
      } else {
        c.arc(x, y - w * 0.7, w, Math.PI * 0.18, Math.PI * 0.82);
        c.stroke();
      }
    }
    const n = on(1, 0, -0.14);
    if (n.v > -0.1) {
      disc(c, n.p[0] + t.C * r * 0.08, n.p[1] + r * 0.02, r * 0.13, T(skin, -0.2));
      disc(c, n.p[0] + t.C * r * 0.08 - r * 0.02, n.p[1] - r * 0.02, r * 0.1, T(skin, 0.06));
    }
  }
  // o: {pose, t, bag (carries a bag when walking), crew}. yaw as for Toy. px is the height of the person.
  function person(c, look, px, yaw, o) {
    look = Object.assign({}, LOOK0, look);
    const swing = o.pose === 'aim' || o.pose === 'swing' || o.pose === 'putt',
      j = toolStance(stance(o.pose, o.t || 0), o.pose === 'work' && o.tool, o.t || 0),
      t = Toy(px, swing ? yaw + Math.PI / 2 : yaw);
    t.yaw = swing ? yaw + Math.PI / 2 : yaw;
    if (o.ink) t.ink = o.ink;
    const skin = art.SKIN[look.skin | 0] || look.skinCol || art.SKIN[1],
      up = j.up - j.drop + G0 * 0,
      L = j.lean,
      hip = [0, 0, 0.27 + up],
      chest = [L, 0, 0.5 + up],
      R = 0.205,
      H = [L + 0.01 + j.nod * 0.6, 0, 0.785 + up - j.nod * 0.5],
      f = j.swayF || 0;
    if (look.skinCol) art.SKIN[9] = look.skinCol;
    for (const k of [0, 1]) {
      const s = k ? 0.075 : -0.075,
        foot = j.feet[k],
        a = [foot[0], foot[1], foot[2] + 0.075 + (o.pose === 'cheer' ? j.up : 0)];
      t.rod([hip[0], s, hip[2]], a, 0.125, look.legs, { bias: -0.02 });
      t.rod([a[0] - 0.02, a[1], a[2] - 0.035], [a[0] + 0.07, a[1] + (k ? 0.01 : -0.01), a[2] - 0.04], 0.1, look.shoes || '#fffaf0', { matt: true });
    }
    t.rod([hip[0] + L * 0.1, 0, hip[2] + 0.045], chest, 0.335, look.shirt, {
      over: (g, x0, y0, x1, y1, r) => shirt(g, x0, y0, x1, y1, r, look, true),
    });
    for (const k of [0, 1]) {
      const s = k ? 1 : -1,
        sh = [L * 0.9 + (j.twist ? j.twist * 0.06 * s : 0), s * 0.165, 0.525 + up],
        h = [j.hands[k][0] + f, j.hands[k][1], j.hands[k][2] + (o.pose === 'cheer' ? j.up : 0)],
        e = [(sh[0] + h[0]) / 2 - 0.02, (sh[1] + h[1]) / 2 + s * (swing ? 0.045 : 0.035), (sh[2] + h[2]) / 2 - 0.01];
      t.rod(sh, e, 0.115, look.shirt, { bias: 0.015 });
      t.rod(e, h, 0.082, look.sleeves ? look.shirt : skin, { bias: 0.02 });
      t.ball(h, 0.054, k === 0 && (!o.crew || o.crew === 'pro') ? look.glove || '#ffffff' : skin, { bias: 0.03, matt: true });
    }
    t.ball(H, R, skin, {
      matt: true,
      over: (g, x, y, r) => {
        oval(g, x - r * 0.3, y - r * 0.38, r * 0.4, r * 0.3, 'rgba(255,255,255,.22)');
        face(g, t, H, R, look, j);
      },
    });
    for (const s of [-1, 1]) t.ball([H[0] - 0.02, s * R * 1.0, H[2] - 0.015], 0.043, skin, { matt: true });
    hairOn(t, H, R, look);
    hatOn(t, H, R, look);
    if (look.collar) {
      t.rod([L * 0.95 - 0.02, -0.07, 0.6 + up], [L * 0.95 - 0.02, 0.07, 0.6 + up], 0.14, look.collar, { bias: 0.01, matt: true });
      t.ball([L + 0.13, -0.09, 0.5 + up], 0.036, look.collar, { bias: 0.04, matt: true });
    }
    if (j.club && (!o.crew || o.crew === 'pro')) club(t, j.club[0], j.club[1], j.putter);
    if (j.bag && o.bag) bag(t, L, up, look);
    if (j.item === 'rake') rake(t, j, f, o.tool);
    if (j.item === 'camera') {
      t.box([0.24, -0.1, 0.7], [0.31, 0.1, 0.83], '#3a4250', { bias: 0.12 });
      t.ball([0.33, 0, 0.765], 0.045, '#8fd3ee', { bias: 0.14 });
    }
    if (j.item === 'roll') t.rod([0.2, -0.03, j.hands[1][2] + 0.03], [0.22, 0.11, j.hands[1][2] + 0.03], 0.075, '#d98a3d', { bias: 0.1 });
    t.paint(c, px * 0.021);
    if (o.pose === 'sulk') cloudlet(c, px, o.t || 0);
  }
  const club = (t, a, b, putter) => {
    t.rod(a, b, 0.024, '#59616b', { bias: 0.03, thin: true });
    t.rod(b, [b[0] + (putter ? 0.075 : 0.06), b[1], Math.max(0.02, b[2])], 0.06, '#b9c3cc', { bias: 0.04 });
  };
  const bag = (t, L, up, look) => {
    const a = [-0.2, 0.09, 0.2 + up],
      b = [-0.24, -0.05, 0.6 + up];
    for (const [x, z, col] of [
      [0, 0.15, '#c9d1d8'],
      [0.045, 0.12, '#8d5b36'],
      [-0.04, 0.11, '#c9d1d8'],
    ]) {
      const p = [b[0] - 0.02, b[1] - 0.04 + x, b[2] + z + 0.02];
      t.rod(b, p, 0.02, '#59616b', { thin: true });
      t.rod(p, [p[0] + 0.04, p[1], p[2]], 0.055, col);
    }
    t.rod(a, b, 0.165, look.hatCol || '#e8503f', {
      over: (g, x0, y0, x1, y1, r) => {
        line(g, [x0 + (x1 - x0) * 0.8 - r, y0 + (y1 - y0) * 0.8, x0 + (x1 - x0) * 0.8 + r, y0 + (y1 - y0) * 0.8], r * 0.4, 'rgba(255,255,255,.75)');
      },
    });
  };
  // What greenkeepers do with their hands, by the job they are on.
  function toolStance(j, tool, t) {
    if (!tool || tool === 'mower' || tool === 'mow' || tool === 'rake') return j;
    const p = Math.sin(t * 5);
    if (tool === 'hole') {
      j.drop = 0.1;
      j.lean = 0.12;
      j.nod = 0.08;
      j.swayF = 0;
      j.feet = [
        [0.12, -0.09, 0],
        [-0.16, 0.09, 0],
      ];
      j.hands = [
        [0.3, -0.1, 0.36 + p * 0.03],
        [0.3, 0.1, 0.36 + p * 0.03],
      ];
    } else if (tool === 'mend') {
      j.lean = 0.14;
      j.nod = 0.1;
      j.drop = 0.03;
      j.swayF = 0;
      j.hands = [
        [0.24, -0.06, 0.34 + p * 0.03],
        [0.22, 0.08, 0.42 + p * 0.03],
      ];
    } else if (tool === 'clean') {
      j.lean = 0.1;
      j.nod = 0.06;
      j.hands = [
        [0.24 + p * 0.03, -0.06, 0.36],
        [0.14 + p * 0.03, 0.12, 0.46],
      ];
    } else {
      j.lean = 0.04;
      j.swayF = 0;
      j.hands = [
        [0.2, -0.1 + p * 0.05, 0.4],
        [0.16, 0.16, 0.42],
      ];
    }
    return j;
  }
  function rake(t, j, f, tool) {
    const p = Math.sin((j.time || 0) * 5),
      h0 = j.hands[0],
      h1 = j.hands[1];
    if (tool === 'hole') {
      const z = 0.36 + (h0[2] - 0.36);
      t.rod([0.33, -0.12, z], [0.33, 0.12, z], 0.035, '#3d454e', { bias: 0.05 });
      t.rod([0.33, 0, z], [0.33, 0, 0.1], 0.035, '#8c97a1', { bias: 0.05, thin: true });
      t.rod([0.33, 0, 0.12], [0.33, 0, 0.0], 0.13, '#c9d1d8', { bias: 0.05 });
      t.rod([0.5, 0.16, 0.03], [0.5, 0.16, 0.05], 0.13, '#7a4f2f', { bias: 0.02 });
      return;
    }
    if (tool === 'mend') {
      t.rod(h1, [0.38, 0.0, 0.08], 0.03, '#b07a45', { bias: 0.05, thin: true });
      for (const s of [-0.04, 0, 0.04]) t.rod([0.38, s, 0.1], [0.42, s, 0.0], 0.018, '#59616b', { bias: 0.05, thin: true });
      return;
    }
    if (tool === 'clean') {
      t.rod([h1[0] + f - 0.06, 0.14, 0.62], [0.42 + f, -0.08, 0.05], 0.03, '#b07a45', { bias: 0.05, thin: true });
      t.box([0.36 + f, -0.16, 0.0], [0.5 + f, 0.0, 0.05], '#59616b', { bias: 0.05 });
      t.rod([0.06, -0.34, 0.02], [0.06, -0.34, 0.16], 0.15, art.club().b, { bias: -0.02 });
      return;
    }
    if (tool === 'water') {
      const a = [h0[0] + 0.02, h0[1], h0[2]],
        n = [0.4, h0[1] * 1.4, 0.42];
      t.rod([-0.5, 0.34, 0.02], [-0.1, 0.24, 0.02], 0.045, '#2f9e6a', { thin: true, bias: -0.1 });
      t.rod([-0.1, 0.24, 0.02], h1, 0.045, '#2f9e6a', { thin: true });
      t.rod(h1, n, 0.045, '#2f9e6a', { bias: 0.04, thin: true });
      t.rod(n, [0.47, n[1] * 1.1, 0.43], 0.04, '#f2b632', { bias: 0.05 });
      for (let i = 0; i < 5; i++) {
        const k = (i + 0.5) / 5;
        t.ball([0.5 + k * 0.2, n[1] * (1.1 + k * 0.6) + ((i % 2) - 0.5) * 0.06, 0.44 - k * k * 0.42], 0.022 + k * 0.012, '#bfe6fb', { bias: 0.08 });
      }
      void a;
      return;
    }
    if (tool === 'leaves') {
      t.box([-0.32, -0.12, 0.34], [-0.16, 0.12, 0.62], '#ff8a2b', { bias: -0.04 });
      t.rod([-0.1, 0.2, 0.42], h1, 0.075, '#3d454e', { bias: 0.02 });
      t.rod(h1, [0.46, 0.02, 0.14], 0.085, '#3d454e', { bias: 0.05 });
      ['#e8842c', '#d9a52f', '#c5532d', '#f0c04a'].forEach((c, i) =>
        t.ball([0.54 + ((i * 0.37 + (p + 1) * 0.1) % 0.16), (i - 1.5) * 0.09, 0.05 + ((i * 0.29 + p * 0.06 + 0.1) % 0.2)], 0.035, c, {
          flat: 0.6,
          bias: 0.08,
          matt: true,
        }),
      );
      return;
    }
    if (tool === 'treat') {
      t.rod([-0.24, 0, 0.32], [-0.24, 0, 0.58], 0.2, '#f5f1e4', { bias: -0.04 });
      t.rod([-0.24, 0, 0.6], [-0.24, 0, 0.63], 0.09, '#3aa7e0', { bias: -0.03 });
      t.rod(h0, [0.44, h0[1] * 1.3, 0.2], 0.026, '#59616b', { bias: 0.05, thin: true });
      for (let i = 0; i < 5; i++)
        t.ball([0.46 + (i % 3) * 0.06, h0[1] * 1.3 + (i - 2) * 0.05, 0.14 - (i % 2) * 0.07], 0.026, '#e4f5ff', { bias: 0.08, matt: true });
      return;
    }
    if (tool === 'mower' || tool === 'mow') {
      const x = 0.42 + f;
      t.rod([0.18 + f, -0.1, 0.44], [x - 0.02, -0.08, 0.16], 0.03, '#59616b', { thin: true });
      t.rod([0.18 + f, 0.1, 0.44], [x - 0.02, 0.08, 0.16], 0.03, '#59616b', { thin: true });
      t.box([x - 0.06, -0.15, 0.06], [x + 0.2, 0.15, 0.17], '#e8443a', { bias: 0.02 });
      t.ball([x + 0.07, 0, 0.21], 0.07, '#444b55');
      for (const s of [-0.16, 0.16]) for (const g of [-0.02, 0.17]) t.ball([x + g, s, 0.05], 0.05, '#2c2f36', { matt: true, bias: 0.01 });
      return;
    }
    const a = [j.hands[1][0] + f - 0.08, 0.2, 0.62],
      b = [0.44 + f, -0.12, 0.03];
    t.rod(a, b, 0.03, '#b07a45', { bias: 0.05, thin: true });
    t.rod([b[0], b[1] - 0.12, b[2]], [b[0] + 0.02, b[1] + 0.12, b[2]], 0.045, '#5c6670', { bias: 0.05 });
  }
  function cloudlet(c, px, t) {
    c.save();
    c.translate(px * 0.02, -px * (1.13 + Math.sin(t * 3) * 0.015));
    c.strokeStyle = '#4a4558';
    c.lineWidth = px * 0.028;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU * 3.2,
        r = px * (0.045 + 0.028 * Math.sin(i * 1.7));
      const x = Math.cos(a) * r * 1.9,
        y = Math.sin(a) * r;
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
    c.restore();
  }
  art.person = person;
  art.PERSON_BOX = [-0.62, -1.42, 0.62, 0.34]; // in heights of the person
  // How many different pictures a pose has, and how fast they change.
  const FRAMES = {
    walk: [8, 0.668],
    stand: [1, 9],
    aim: [4, 1.96],
    swing: [14, 0.7],
    putt: [8, 0.8],
    cheer: [6, 0.967],
    sulk: [2, 2],
    sit: [1, 9],
    eat: [4, 1.257],
    look: [1, 9],
    photo: [1, 9],
    work: [6, 1.257],
    drive: [1, 9],
    wave: [6, 0.698],
  };
  art.frame = function (pose, t) {
    const f = FRAMES[pose] || FRAMES.stand;
    if (f[0] === 1) return 0;
    const once = pose === 'swing' || pose === 'putt',
      k = once ? Math.min(0.999, Math.max(0, t) / f[1]) : (t / f[1]) % 1;
    return Math.floor((k < 0 ? k + 1 : k) * f[0]);
  };
  art.frameTime = (pose, k) => {
    const f = FRAMES[pose] || FRAMES.stand;
    return f[0] === 1 ? 0 : ((k + (pose === 'swing' ? 0.5 : 0)) / f[0]) * f[1];
  };
  art.lookKey = l => (l ? `${l.skin}${l.hair}${l.style}${l.hat}${l.pattern}${l.shirt}${l.legs}${l.hatCol}${l.collar || ''}` : '-');
  const DIRS = 16;
  art.dirOf = yaw => {
    const k = Math.round((yaw / TAU) * DIRS) % DIRS;
    return k < 0 ? k + DIRS : k;
  };
  // A bitmap of a person. px is the height at zoom 1.
  art.personSprite = function (look, px, yaw, pose, t, o, step) {
    const k = art.frame(pose, t),
      d = art.dirOf(yaw),
      key = `p${px}|${art.lookKey(look)}|${pose}${k}|${d}|${o.bag ? 1 : 0}${o.crew || ''}${o.tool || ''}`,
      B = art.PERSON_BOX;
    return art.sprite(key, [B[0] * px, B[1] * px, B[2] * px, B[3] * px], step, c =>
      person(c, look, px, (d / DIRS) * TAU, { pose, t: art.frameTime(pose, k), bag: o.bag, crew: o.crew, tool: o.tool }),
    );
  };
  GT.drawPerson = function (ctx, look, px, o) {
    o = o || {};
    const yaw = (o.face === undefined ? 0.35 : o.face) + Math.PI / 4;
    ctx.save();
    person(ctx, look, px, yaw, { pose: o.pose || 'stand', t: o.t || 0, bag: o.bag, crew: o.crew, tool: o.tool, ink: o.ink });
    ctx.restore();
  };

  /* ---------- buggies and drinks carts ---------- */
  art.BUGGY_BOX = [-46, -62, 46, 26];
  // Drawn in two goes, so that people sit between the back and the front: part 0 the body, part 1 the posts and the roof.
  art.buggy = function (c, yaw, kind, col, part) {
    const t = Toy(44, yaw),
      cart = kind === 'cart',
      body = col || (cart ? '#ff6f61' : '#f7f3e6'),
      roof = cart ? '#ffffff' : art.club().a,
      strip = cart ? art.club().a : art.club().b;
    t.yaw = yaw;
    if (part === 0) {
      for (const f of [-0.36, 0.4])
        for (const s of [-0.27, 0.27])
          t.rod([f, s - 0.03 * Math.sign(s), 0.1], [f, s + 0.02 * Math.sign(s), 0.1], 0.2, '#2f333b', {
            bias: -0.05,
            over: (g, x0, y0, x1, y1, r) => {
              disc(g, x1, y1, r * 0.45, '#d5dbe0');
            },
          });
      t.box([-0.55, -0.27, 0.12], [0.3, 0.27, 0.26], body, {});
      t.box([0.3, -0.25, 0.12], [0.6, 0.25, 0.42], body, { bias: 0.02 });
      t.box([-0.3, -0.24, 0.26], [0.02, 0.24, 0.36], '#4a5568', { bias: 0 });
      t.box([-0.36, -0.24, 0.3], [-0.28, 0.24, 0.62], '#4a5568', { bias: -0.04 });
      if (cart) {
        t.box([-0.62, -0.27, 0.26], [-0.36, 0.27, 0.56], '#ffffff', { top: '#8fd6f5', bias: -0.06 });
        for (let i = 0; i < 4; i++)
          t.rod([-0.5, -0.19 + i * 0.125, 0.56], [-0.5, -0.19 + i * 0.125, 0.68], 0.07, ['#ff8a3d', '#5bc24f', '#ffd23f', '#e8436b'][i], {
            bias: -0.03,
          });
      } else {
        t.rod([-0.5, -0.12, 0.3], [-0.54, -0.12, 0.7], 0.15, '#e8503f', { bias: -0.06 });
        t.rod([-0.5, 0.12, 0.3], [-0.54, 0.12, 0.7], 0.15, '#3b82c4', { bias: -0.06 });
      }
      t.ball([0.61, -0.17, 0.32], 0.045, '#fff3b0', { bias: 0.05 });
      t.ball([0.61, 0.17, 0.32], 0.045, '#fff3b0', { bias: 0.05 });
      t.paint(c, 0.9);
      return;
    }
    for (const [f, s] of [
      [-0.34, -0.23],
      [-0.34, 0.23],
      [0.34, -0.23],
      [0.34, 0.23],
    ])
      t.rod([f, s, 0.4], [f * 0.94, s, 1.13], 0.035, '#e6ebee', { thin: true });
    t.box([-0.46, -0.3, 1.12], [0.44, 0.3, 1.19], roof, {
      bias: 1,
      over: (g, p) => {
        for (let i = 0; i < (cart ? 4 : 1); i++) {
          const a = cart ? (i * 2) / 8 : 0.4,
            b = cart ? (i * 2 + 1) / 8 : 0.6,
            P = (u, v) => [p[0] + (p[2] - p[0]) * u + (p[6] - p[0]) * v, p[1] + (p[3] - p[1]) * u + (p[7] - p[1]) * v];
          poly(g, [...P(a, 0), ...P(b, 0), ...P(b, 1), ...P(a, 1)], css(strip));
        }
      },
    });
    t.paint(c, 0.9);
  };
  art.buggySprite = (yaw, kind, part, step) => {
    const d = art.dirOf(yaw);
    return art.sprite(`b${kind}${part}|${d}`, art.BUGGY_BOX, step, c => art.buggy(c, (d / DIRS) * TAU, kind, null, part));
  };

  /* ---------- ride-on mowers and golf trolleys ---------- */
  // The parts of a mower, for a toy with 40 pixels to the unit. front: only what is in front of the driver, or only the rest.
  const mowerParts = (art.mowerParts = function (t, ride, only) {
    const big = ride > 1,
      body = big ? '#f2a02c' : '#e8443a',
      dark = '#2f333b',
      wheel = (f, s, r, w) =>
        t.rod([f, s - w, r], [f, s + w, r], r * 2, dark, {
          over: (g, x0, y0, x1, y1, q) => {
            disc(g, x1, y1, q * 0.45, big ? '#ffffff' : '#ffd23f');
          },
        });
    if (only !== 'back') {
      t.box([0.14, -0.15, 0.16], [0.46, 0.15, 0.36], body, { bias: 0.03 });
      t.box([0.46, -0.13, 0.18], [0.49, 0.13, 0.32], '#3d454e', { bias: 0.04 });
      for (const s of [-0.09, 0.09]) t.ball([0.5, s, 0.3], 0.028, '#fff3b0', { bias: 0.06 });
      t.rod([0.16, 0, 0.36], [0.06, 0, 0.5], 0.03, dark, { thin: true, bias: 0.03 });
      if (big)
        for (const s of [-0.34, 0, 0.34]) {
          t.rod([0.66, s - 0.13, 0.08], [0.66, s + 0.13, 0.08], 0.15, '#4a525c', { bias: 0.05 });
          t.box([0.58, s - 0.15, 0.12], [0.74, s + 0.15, 0.19], body, { bias: 0.06 });
        }
    }
    if (only === 'front') return;
    for (const s of [-0.19, 0.19]) {
      wheel(-0.2, s * (big ? 1.25 : 1), big ? 0.15 : 0.13, 0.045);
      wheel(0.32, s * 0.95, big ? 0.11 : 0.08, 0.035);
    }
    if (!big) t.box([-0.14, -0.27, 0.04], [0.2, 0.27, 0.12], '#c8372e', { bias: -0.05 });
    t.box([-0.3, -0.15, 0.14], [0.14, 0.15, 0.24], body, { bias: -0.03 });
    t.box([-0.2, -0.12, 0.24], [0.02, 0.12, 0.3], dark, { bias: -0.03 });
    t.box([-0.26, -0.12, 0.28], [-0.2, 0.12, 0.48], dark, { bias: -0.05 });
    if (big) {
      for (const s of [-0.17, 0.17]) t.rod([-0.3, s, 0.24], [-0.3, s, 0.98], 0.03, '#e6ebee', { thin: true, bias: -0.05 });
      t.rod([-0.3, -0.17, 0.98], [-0.3, 0.17, 0.98], 0.035, '#e6ebee', { bias: -0.05 });
    } else t.box([-0.52, -0.16, 0.12], [-0.32, 0.16, 0.4], '#59616b', { top: '#7fbf4d', bias: -0.06 });
  });
  // Somebody on a ride-on mower, all in one bitmap.
  art.riderSprite = function (look, yaw, ride, t, step) {
    const d = art.dirOf(yaw);
    return art.sprite(`r${ride}|${art.lookKey(look)}|${d}`, [-44, -62, 44, 26], step, c => {
      const a = (d / DIRS) * TAU,
        near = Math.sin(a) > -0.05,
        go = only => {
          const m = Toy(46, a);
          m.yaw = a;
          mowerParts(m, ride, only);
          m.paint(c, 0.9);
        };
      if (!near) go('front');
      go('back');
      c.save();
      c.translate(-Math.cos(a) * 5, -9 - Math.sin(a) * 2.5);
      person(c, look, 38, a, { pose: 'drive', t: 0, crew: 'green' });
      c.restore();
      if (near) go('front');
    });
  };
  // A bag of clubs on two wheels. The handle points forward, to the hand that pulls it.
  art.trolleyParts = function (t, col) {
    for (const s of [-0.15, 0.15])
      t.rod([0, s - 0.02 * Math.sign(s), 0.1], [0, s + 0.02 * Math.sign(s), 0.1], 0.2, '#2f333b', {
        over: (g, x0, y0, x1, y1, r) => disc(g, x1, y1, r * 0.45, '#d5dbe0'),
      });
    t.rod([0, -0.13, 0.1], [0, 0.13, 0.1], 0.03, '#8c97a1', { thin: true });
    t.rod([0.02, 0, 0.13], [0.26, 0, 0.62], 0.035, '#8c97a1', { thin: true, bias: -0.02 });
    t.rod([0.26, 0, 0.62], [0.4, 0, 0.5], 0.035, '#3d454e', { bias: 0.02 });
    t.rod([0.0, 0, 0.16], [0.17, 0, 0.55], 0.17, col, {
      bias: 0.02,
      over: (g, x0, y0, x1, y1, r) =>
        line(
          g,
          [x0 + (x1 - x0) * 0.75 - r, y0 + (y1 - y0) * 0.75, x0 + (x1 - x0) * 0.75 + r, y0 + (y1 - y0) * 0.75],
          r * 0.4,
          'rgba(255,255,255,.75)',
        ),
    });
    for (const [s, k] of [
      [-0.05, 0.14],
      [0.01, 0.18],
      [0.05, 0.13],
    ]) {
      t.rod([0.17, s, 0.55], [0.17 + k * 0.45, s * 1.6, 0.55 + k], 0.02, '#59616b', { thin: true });
      t.ball([0.18 + k * 0.45, s * 1.6, 0.56 + k], 0.034, '#c9d1d8');
    }
  };
  art.trolleySprite = (yaw, col, step) => {
    const d = art.dirOf(yaw);
    return art.sprite(`y${col}|${d}`, [-24, -40, 24, 12], step, c => {
      const t = Toy(42, (d / DIRS) * TAU);
      art.trolleyParts(t, col);
      t.paint(c, 0.8);
    });
  };

  /* ---------- animals ---------- */
  // Each is a toy whose unit is one square of height (40 pixels). q is how far through its movement it is, 0 to 1; mode is still, run, fly, eat, dig or swim.
  const legs = (t, w, h, fs, ss, col, run, th) => {
    fs.forEach((f, i) =>
      ss.forEach((s, k) => {
        const a = run === null ? 0 : Math.sin((run + ((i + k) % 2) * 0.5) * TAU) * h * 0.55;
        t.rod([f, s, h], [f + a, s, 0.02 + (run === null ? 0 : Math.max(0, Math.cos((run + ((i + k) % 2) * 0.5) * TAU)) * h * 0.3)], th || w, col, {
          bias: -0.03,
        });
      }),
    );
  };
  const eyes = (t, f, s, z, r) => {
    for (const k of [-1, 1]) t.ball([f, s * k, z], r || 0.018, '#241f2b', { matt: true, bias: 0.05 });
  };
  const run = (m, q) => (m === 'run' ? q : null),
    hop = (m, q, h) => (m === 'run' ? Math.abs(Math.sin(q * Math.PI)) * h : 0);
  const BEASTS = {
    rabbit: (t, m, q) => {
      const u = hop(m, q, 0.14),
        g = m === 'eat' ? -0.05 : 0,
        col = '#b98d63';
      t.ball([-0.04, 0, 0.12 + u], 0.12, col);
      t.ball([-0.17, 0, 0.13 + u], 0.055, '#fffaf0');
      t.ball([0.1, 0, 0.22 + u + g], 0.085, col);
      eyes(t, 0.15, 0.055, 0.24 + u + g);
      t.ball([0.185, 0, 0.21 + u + g], 0.017, '#ff8f9f', { bias: 0.05 });
      for (const s of [-0.04, 0.04]) t.rod([0.07, s, 0.28 + u + g], [0.02 - u * 0.5, s * 1.4, 0.43 + u + g], 0.05, tone(col, -0.05));
      for (const s of [-0.06, 0.06]) t.rod([0.03, s, 0.03 + u], [0.1, s, 0.025 + u * 0.7], 0.05, tone(col, 0.2));
    },
    hare: (t, m, q) => {
      const u = hop(m, q, 0.2),
        g = m === 'eat' ? -0.1 : 0,
        col = '#c79a5e';
      t.rod([-0.12, 0, 0.17 + u], [0.08, 0, 0.2 + u], 0.19, col);
      t.ball([-0.22, 0, 0.2 + u], 0.05, '#fffaf0');
      t.ball([0.17, 0, 0.32 + u + g], 0.08, col);
      eyes(t, 0.22, 0.05, 0.34 + u + g);
      for (const s of [-0.035, 0.035]) t.rod([0.14, s, 0.38 + u + g], [0.07 - u * 0.4, s * 2, 0.6 + u + g], 0.05, tone(col, -0.12));
      legs(t, 0.045, 0.14, [-0.12, 0.1], [-0.05, 0.05], tone(col, 0.1), run(m, q));
    },
    deer: (t, m, q) => {
      const col = '#c07a42',
        u = hop(m, (q * 2) % 1, 0.08),
        g = m === 'eat' ? 1 : 0,
        H = g ? [0.42, 0, 0.18] : [0.36, 0, 0.78 + u];
      legs(t, 0.05, 0.34, [-0.2, 0.18], [-0.07, 0.07], tone(col, -0.12), run(m, q));
      t.rod([-0.2, 0, 0.44 + u], [0.18, 0, 0.45 + u], 0.24, col, {
        over: (c, x0, y0, x1, y1, r) => {
          for (let i = 0; i < 6; i++)
            disc(c, x0 + (x1 - x0) * (i / 5.5) + (i % 2) * 2, y0 + ((y1 - y0) * i) / 5.5 - r * 0.4 + (i % 3) * r * 0.3, r * 0.12, '#fbe7c8');
        },
      });
      t.ball([-0.32, 0, 0.5 + u], 0.045, '#fffaf0');
      t.rod([0.2, 0, 0.5 + u], [H[0] - 0.06, 0, H[2] - 0.02], 0.12, col);
      t.ball(H, 0.085, col);
      t.rod(H, [H[0] + 0.1, 0, H[2] - 0.04], 0.075, tone(col, 0.2));
      t.ball([H[0] + 0.15, 0, H[2] - 0.045], 0.022, '#2a2430', { bias: 0.04 });
      eyes(t, H[0] + 0.05, 0.065, H[2] + 0.03, 0.02);
      for (const s of [-1, 1]) {
        t.rod([H[0] - 0.03, s * 0.06, H[2] + 0.05], [H[0] - 0.05, s * 0.13, H[2] + 0.1], 0.04, tone(col, -0.1));
        const a = [H[0] - 0.02, s * 0.03, H[2] + 0.07],
          b = [H[0] - 0.06, s * 0.12, H[2] + 0.24];
        t.rod(a, b, 0.024, '#8a5f3a', { thin: true });
        t.rod([H[0] - 0.045, s * 0.08, H[2] + 0.17], [H[0] + 0.04, s * 0.12, H[2] + 0.25], 0.022, '#8a5f3a', { thin: true });
      }
    },
    duck: (t, m, q) => {
      const fly = m === 'fly',
        swim = m === 'swim',
        z = swim ? 0.04 : 0.13,
        col = '#8d6b4e';
      if (!swim && !fly) legs(t, 0.03, 0.08, [0], [-0.045, 0.045], '#f08c2e', run(m, q));
      t.rod([-0.1, 0, z + 0.03], [0.06, 0, z], 0.17, col);
      t.rod([-0.15, 0, z + 0.05], [-0.22, 0, z + 0.1], 0.06, tone(col, 0.35));
      wings(t, fly, q, 0.02, z + 0.05, 0.28, tone(col, -0.1));
      t.rod([0.08, 0, z + 0.05], [0.12, 0, z + 0.14], 0.075, '#fffaf0');
      const g = m === 'eat' ? -0.1 : 0;
      t.ball([0.13, 0, z + 0.19 + g], 0.068, '#1f8a5b');
      t.rod([0.18, 0, z + 0.175 + g], [0.25, 0, z + 0.165 + g], 0.045, '#f5b51f');
      eyes(t, 0.165, 0.045, z + 0.215 + g, 0.014);
    },
    goose: (t, m, q) => {
      const fly = m === 'fly',
        swim = m === 'swim',
        z = swim ? 0.06 : 0.24,
        col = '#b9ab98',
        g = m === 'eat';
      if (!swim && !fly) legs(t, 0.035, 0.14, [0], [-0.06, 0.06], '#3b3a3f', run(m, q));
      t.rod([-0.14, 0, z + 0.03], [0.1, 0, z], 0.25, col);
      t.rod([-0.2, 0, z + 0.06], [-0.3, 0, z + 0.09], 0.09, '#fffaf0');
      wings(t, fly, q, 0, z + 0.08, 0.42, tone(col, -0.18));
      const H = g ? [0.32, 0, 0.08] : fly ? [0.38, 0, z + 0.1] : [0.2, 0, z + 0.38];
      t.rod([0.12, 0, z + 0.06], H, 0.075, '#2d2b30');
      t.ball(H, 0.065, '#2d2b30');
      t.ball([H[0] - 0.005, 0, H[2] - 0.03], 0.055, '#fffaf0', { bias: 0.015 });
      t.rod([H[0] + 0.05, 0, H[2] - 0.01], [H[0] + 0.12, 0, H[2] - 0.025], 0.04, '#2d2b30', { bias: 0.02 });
      eyes(t, H[0] + 0.035, 0.045, H[2] + 0.02, 0.013);
    },
    gull: (t, m, q) => {
      const fly = m === 'fly',
        z = fly ? 0 : m === 'swim' ? 0.05 : 0.14;
      if (!fly && m !== 'swim') legs(t, 0.028, 0.09, [0], [-0.04, 0.04], '#f2a13b', run(m, q));
      t.rod([-0.1, 0, z + 0.03], [0.08, 0, z + 0.02], 0.13, '#ffffff');
      t.rod([-0.12, 0, z + 0.03], [-0.2, 0, z + 0.05], 0.06, '#e8ecef');
      wings(t, fly, q, 0, z + 0.06, 0.4, '#aab7c2', '#3a3f47');
      t.ball([0.13, 0, z + 0.1 + (m === 'eat' ? -0.07 : 0)], 0.062, '#ffffff');
      t.rod([0.18, 0, z + 0.09 + (m === 'eat' ? -0.08 : 0)], [0.24, 0, z + 0.075 + (m === 'eat' ? -0.09 : 0)], 0.03, '#f5b51f');
      eyes(t, 0.165, 0.04, z + 0.12 + (m === 'eat' ? -0.07 : 0), 0.013);
    },
    squirrel: (t, m, q) => {
      const u = hop(m, q, 0.1),
        col = '#c8642f';
      t.ball([-0.02, 0, 0.1 + u], 0.09, col);
      t.ball([0.03, 0, 0.09 + u], 0.06, '#fbe7c8', { bias: 0.01 });
      t.ball([0.07, 0, 0.21 + u], 0.07, col);
      t.rod([-0.1, 0, 0.08 + u], [-0.19, 0, 0.24 + u], 0.11, tone(col, 0.1));
      t.ball([-0.17, 0, 0.32 + u], 0.065, tone(col, 0.18));
      eyes(t, 0.12, 0.04, 0.225 + u, 0.015);
      for (const s of [-0.045, 0.045]) t.rod([0.05, s, 0.26 + u], [0.035, s * 1.2, 0.31 + u], 0.035, col);
      if (m !== 'run') t.ball([0.13, 0, 0.13], 0.035, '#8a5a30', { bias: 0.05 });
    },
    sheep: (t, m, q) => {
      const g = m === 'eat' ? -0.2 : 0,
        w = '#fbf7ea';
      legs(t, 0.06, 0.16, [-0.13, 0.13], [-0.08, 0.08], '#3a353c', run(m, q));
      for (const [f, s, z, r] of [
        [-0.16, 0, 0.3, 0.14],
        [0.02, 0, 0.27, 0.16],
        [0, -0.1, 0.32, 0.12],
        [0, 0.1, 0.32, 0.12],
        [-0.12, 0.09, 0.33, 0.11],
        [-0.12, -0.09, 0.33, 0.11],
        [0.14, 0, 0.32, 0.13],
        [-0.04, 0, 0.42, 0.12],
        [0.1, 0, 0.41, 0.1],
      ])
        t.ball([f, s, z], r, w);
      t.rod([0.25, 0, 0.4 + g], [0.33, 0, 0.34 + g], 0.11, '#3a353c', { bias: 0.02 });
      for (const s of [-1, 1]) t.rod([0.23, s * 0.06, 0.42 + g], [0.2, s * 0.13, 0.4 + g], 0.045, '#3a353c');
      for (const s of [-1, 1]) t.ball([0.31, s * 0.045, 0.4 + g], 0.02, '#ffffff', { matt: true, bias: 0.05 });
      t.ball([0.23, 0, 0.47 + g], 0.07, w, { bias: 0.02 });
    },
    goat: (t, m, q) => {
      const g = m === 'eat' ? -0.26 : 0,
        w = '#f3eee2';
      legs(t, 0.05, 0.22, [-0.13, 0.13], [-0.07, 0.07], '#d8cfbd', run(m, q));
      t.rod([-0.15, 0, 0.33], [0.14, 0, 0.35], 0.23, w);
      for (const f of [-0.1, 0, 0.1]) t.rod([f, 0.06, 0.24], [f, 0.07, 0.19], 0.08, tone(w, -0.05), { bias: -0.01 });
      t.rod([0.16, 0, 0.4], [0.25, 0, 0.55 + g], 0.11, w);
      t.ball([0.28, 0, 0.58 + g], 0.078, w);
      t.rod([0.3, 0, 0.56 + g], [0.37, 0, 0.52 + g], 0.07, tone(w, -0.08));
      t.rod([0.33, 0, 0.48 + g], [0.34, 0, 0.4 + g], 0.04, '#ffffff');
      eyes(t, 0.33, 0.055, 0.6 + g, 0.016);
      for (const s of [-1, 1]) {
        t.rod([0.25, s * 0.03, 0.64 + g], [0.17, s * 0.06, 0.8 + g], 0.036, '#8a7a63');
        t.rod([0.17, s * 0.06, 0.8 + g], [0.09, s * 0.08, 0.83 + g], 0.028, '#8a7a63');
        t.rod([0.24, s * 0.07, 0.6 + g], [0.21, s * 0.13, 0.57 + g], 0.035, '#d8cfbd');
      }
      t.rod([-0.26, 0, 0.42], [-0.3, 0, 0.48], 0.05, '#ffffff');
    },
    marmot: (t, m, q) => {
      const up = m === 'idle',
        col = '#a87f52',
        u = hop(m, q, 0.05);
      if (up) {
        t.rod([-0.02, 0, 0.1], [0, 0, 0.27], 0.19, col);
        t.ball([0.05, 0, 0.18], 0.075, '#e6c795', { bias: 0.02 });
        t.ball([0.03, 0, 0.41], 0.09, col);
        eyes(t, 0.09, 0.05, 0.43, 0.016);
        t.ball([0.12, 0, 0.4], 0.03, '#3a2c22', { bias: 0.03 });
        for (const s of [-1, 1]) {
          t.rod([0.05, s * 0.09, 0.28], [0.12, s * 0.04, 0.24], 0.045, tone(col, -0.12));
          t.ball([0, s * 0.07, 0.48], 0.03, col);
        }
      } else {
        t.rod([-0.12, 0, 0.12 + u], [0.08, 0, 0.12 + u], 0.19, col);
        t.ball([0.17, 0, 0.16 + u], 0.08, col);
        eyes(t, 0.22, 0.045, 0.18 + u, 0.015);
        t.rod([-0.2, 0, 0.1 + u], [-0.31, 0, 0.12 + u], 0.06, tone(col, -0.25));
        legs(t, 0.05, 0.06, [-0.1, 0.07], [-0.07, 0.07], tone(col, -0.2), run(m, q));
      }
    },
    lizard: (t, m, q) => {
      const col = '#5fb36b',
        w = m === 'run' ? Math.sin(q * TAU) * 0.05 : 0;
      t.rod([-0.1, w, 0.06], [0.08, 0, 0.07], 0.095, col);
      t.rod([-0.12, w, 0.05], [-0.3, -w * 2, 0.035], 0.05, tone(col, -0.1));
      t.rod([-0.3, -w * 2, 0.035], [-0.42, w, 0.03], 0.026, tone(col, -0.15));
      t.rod([0.1, 0, 0.08], [0.18, 0, 0.09], 0.08, tone(col, 0.1));
      eyes(t, 0.17, 0.04, 0.125, 0.016);
      for (const f of [-0.08, 0.07])
        for (const s of [-1, 1])
          t.rod([f, s * 0.04, 0.05], [f + (m === 'run' ? Math.sin(q * TAU + f * 20) * 0.05 : 0.02), s * 0.11, 0.015], 0.03, tone(col, -0.12));
      for (const f of [-0.07, 0, 0.07]) t.ball([f, 0, 0.115], 0.02, '#ffd54f', { bias: 0.02, matt: true });
    },
    roadrunner: (t, m, q) => {
      const col = '#7b6a5a';
      legs(t, 0.026, 0.17, [0], [-0.04, 0.04], '#d9a441', run(m, q));
      t.rod([-0.08, 0, 0.23], [0.06, 0, 0.24], 0.14, col, {
        over: (c, x0, y0, x1, y1, r) => {
          for (let i = 0; i < 5; i++)
            line(c, [x0 + i * r * 0.6 - r * 0.5, y0 - r * 0.4, x0 + i * r * 0.6 - r * 0.2, y0 + r * 0.5], r * 0.14, 'rgba(255,248,230,.6)');
        },
      });
      t.rod([-0.12, 0, 0.25], [-0.36, 0, m === 'run' ? 0.26 : 0.4], 0.055, tone(col, -0.2));
      t.rod([0.07, 0, 0.27], [0.12, 0, 0.42], 0.055, '#cdb89a');
      t.ball([0.14, 0, 0.45], 0.056, col);
      t.rod([0.18, 0, 0.445], [0.3, 0, 0.43], 0.028, '#3a3f47');
      for (const a of [0.02, -0.03, -0.08]) t.rod([0.12, 0, 0.49], [0.06 + a, 0, 0.58 + a * 0.4], 0.028, '#3b4a6b');
      eyes(t, 0.17, 0.04, 0.465, 0.015);
    },
    gopher: (t, m, q) => {
      const col = '#a5713f',
        d = m === 'dig' ? Math.abs(Math.sin(q * TAU)) * 0.06 : m === 'run' ? 0.02 : 0;
      t.rod([-0.02, 0, 0.02 + d], [0, 0, 0.17 + d], 0.17, col);
      t.ball([0.05, 0, 0.09 + d], 0.065, '#e8cda0', { bias: 0.02 });
      t.ball([0.02, 0, 0.27 + d], 0.095, col);
      eyes(t, 0.09, 0.05, 0.3 + d, 0.018);
      t.ball([0.125, 0, 0.265 + d], 0.025, '#3a2320', { bias: 0.05 });
      t.box([0.1, -0.022, 0.205 + d], [0.12, 0.022, 0.245 + d], '#ffffff', { bias: 0.08 });
      for (const s of [-1, 1]) {
        t.ball([-0.01, s * 0.075, 0.345 + d], 0.028, col);
        t.rod([0.04, s * 0.08, 0.15 + d], [0.12, s * 0.05, 0.13 + (m === 'dig' ? Math.sin(q * TAU + s) * 0.05 : 0)], 0.045, tone(col, -0.15));
      }
    },
  };
  // Folded on the ground, beating in the air.
  function wings(t, fly, q, f, z, span, col, tip) {
    for (const s of [-1, 1]) {
      if (!fly) {
        t.rod([f + 0.03, s * span * 0.2, z], [f - span * 0.45, s * span * 0.17, z + 0.01], span * 0.22, col, { bias: 0.02 });
        continue;
      }
      const a = Math.sin(q * TAU) * 0.75,
        m = [f - 0.01, s * span * 0.5, z + Math.sin(a) * span * 0.42],
        e = [f - span * 0.2, s * span, z + Math.sin(a * 0.8) * span * 0.62];
      t.rod([f, s * 0.03, z], m, span * 0.24, col, { bias: 0.03 });
      t.rod(m, e, span * 0.17, tip || tone(col, -0.12), { bias: 0.03 });
    }
  }
  const PACE = { run: 0.34, fly: 0.42, dig: 0.3, idle: 1, eat: 1, swim: 1 },
    KEEP = { run: 6, fly: 8, dig: 4 };
  art.beast = function (c, kind, yaw, mode, q) {
    const t = Toy(40 * 1.25, yaw);
    t.yaw = yaw;
    (BEASTS[kind] || BEASTS.rabbit)(t, mode, q);
    t.paint(c, 0.75);
  };
  art.BEASTS = Object.keys(BEASTS);
  art.beastSprite = function (kind, yaw, mode, t, step) {
    const n = KEEP[mode] || 1,
      q = Math.floor(((t / (PACE[mode] || 1)) % 1) * n) / n,
      d = art.dirOf(yaw);
    return art.sprite(`a${kind}|${mode}${q}|${d}`, [-34, -58, 34, 22], step, c => {
      if (mode === 'swim') {
        c.save();
        c.beginPath();
        c.rect(-40, -80, 80, 82.5);
        c.clip();
        art.beast(c, kind, (d / DIRS) * TAU, mode, q);
        c.restore();
      } else art.beast(c, kind, (d / DIRS) * TAU, mode, q);
    });
  };

  /* ---------- small pictures for thoughts ---------- */
  // Each is drawn in a box from -10 to 10.
  const star = (c, x, y, r, col) => {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        q = i % 2 ? r * 0.46 : r;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
    c.fill();
  };
  const smiley = (c, col, mouth, extra) => {
    disc(c, 0, 0, 9, T(col, -0.25));
    disc(c, -0.5, -0.6, 8.3, css(col));
    oval(c, -3, -1.8, 1.1, 1.7, '#3a2a2a');
    oval(c, 3, -1.8, 1.1, 1.7, '#3a2a2a');
    c.strokeStyle = '#3a2a2a';
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.beginPath();
    mouth(c);
    c.stroke();
    if (extra) extra(c);
  };
  const drop = (c, x, y, r, col) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x, y - r * 1.7);
    c.bezierCurveTo(x + r * 0.4, y - r * 0.8, x + r, y - r * 0.4, x + r, y + r * 0.1);
    c.arc(x, y + r * 0.1, r, 0, Math.PI);
    c.bezierCurveTo(x - r, y - r * 0.4, x - r * 0.4, y - r * 0.8, x, y - r * 1.7);
    c.fill();
  };
  const PICS = (art.PICS = {
    happy: c => smiley(c, '#ffd23f', g => g.arc(0, 0.6, 4.6, 0.25, Math.PI - 0.25)),
    cross: c =>
      smiley(
        c,
        '#ff6a55',
        g => g.arc(0, 6.6, 3.8, Math.PI + 0.5, -0.5),
        g => {
          line(g, [-5.4, -5.6, -1.4, -4], 1.5, '#3a2a2a');
          line(g, [5.4, -5.6, 1.4, -4], 1.5, '#3a2a2a');
        },
      ),
    sad: c =>
      smiley(
        c,
        '#8fc7f0',
        g => g.arc(0, 6.4, 3.6, Math.PI + 0.45, -0.45),
        g => drop(g, 4.4, 3, 1.7, '#2f86d1'),
      ),
    wow: c =>
      smiley(
        c,
        '#ffd23f',
        () => 0,
        g => oval(g, 0, 3.4, 2.1, 2.9, '#8c2f35'),
      ),
    food: c => {
      line(c, [-5.4, 3, 5.4, -3], 9, '#b8692c');
      line(c, [-5.6, 2.4, 5.2, -3.6], 7, '#e2a04f');
      line(c, [-7.2, 4, 7.2, -4], 4, '#c23b2e');
      line(c, [-7, 3.4, 7, -4.6], 2, '#ff7d5e');
      line(c, [-4, 0.6, -2, 1.6, -1, -0.8, 1, 0.2, 2, -2.2, 4, -1.4], 1.2, '#ffe06b');
    },
    drink: c => {
      poly(c, [-5.6, -4.4, 5.6, -4.4, 4.2, 9, -4.2, 9], '#d5521f');
      poly(c, [-5, -2, 5, -2, 4, 8.4, -4, 8.4], '#ffa52e');
      poly(c, [-5, -2, -2.6, -2, -2.4, 8.4, -4, 8.4], '#ffd06b');
      line(c, [1, -3, 3.6, -10, 6.2, -10], 1.7, '#ff5a7a');
      disc(c, -5, -4.6, 3, '#8bd14f');
      disc(c, -5, -4.6, 1.9, '#d7f5a8');
    },
    toilet: c => {
      art.round(c, -5.5, -9, 11, 7, 1.5);
      c.fillStyle = '#dfe8ee';
      c.fill();
      art.round(c, -5.5, -9, 9, 5.6, 1.5);
      c.fillStyle = '#ffffff';
      c.fill();
      c.strokeStyle = '#8fa6b5';
      c.lineWidth = 0.9;
      art.round(c, -5.5, -9, 11, 7, 1.5);
      c.stroke();
      poly(c, [-3.4, 2, 3.4, 2, 2.6, 9, -2.6, 9], '#cfdbe3');
      oval(c, 0, 0.6, 7.2, 4, '#8fa6b5');
      oval(c, 0, 0.2, 6.6, 3.5, '#ffffff');
      oval(c, 0, 0.4, 4.2, 2, '#7cc6ea');
    },
    rest: c => {
      for (const x of [-6, 6]) line(c, [x, 0, x, 8], 2, '#5b4632');
      art.round(c, -9, 0.4, 18, 3, 1);
      c.fillStyle = '#b9763f';
      c.fill();
      art.round(c, -9, -6.6, 18, 2.6, 1);
      c.fillStyle = '#d18f52';
      c.fill();
      art.round(c, -9, -3.2, 18, 2.4, 1);
      c.fillStyle = '#c27f45';
      c.fill();
    },
    money: c => {
      disc(c, 1, 1, 8.6, '#b87a12');
      disc(c, 0, 0, 8.6, '#ffcf3a');
      c.strokeStyle = '#d99a1c';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, 0, 6.2, 0, TAU);
      c.stroke();
      c.fillStyle = '#a56a0c';
      c.font = '800 11px Grandstander, Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(GT.currency || '$', 0, 0.8);
    },
    flower: c => {
      line(c, [0, 1, 0.6, 9], 1.7, '#3f9a3c');
      oval(c, 3.4, 6, 3, 1.4, '#56b34a', -0.5);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        disc(c, Math.cos(a) * 4.6, -2.6 + Math.sin(a) * 4.6, 3, i % 2 ? '#ff8fbb' : '#ff74aa');
      }
      disc(c, 0, -2.6, 2.8, '#ffd23f');
    },
    water: c => {
      drop(c, 0, 2.6, 6.4, '#2f86d1');
      drop(c, -0.5, 2.2, 5.4, '#4fb0f0');
      oval(c, -2.4, 3, 1.3, 2.3, 'rgba(255,255,255,.8)', 0.3);
    },
    sand: c => {
      oval(c, 0, 4, 9.4, 4.6, '#d2a95e');
      oval(c, -0.4, 3.2, 8.6, 3.8, '#f8e3aa');
      disc(c, 2, 0.4, 3.4, '#c9d1d8');
      disc(c, 1.6, 0, 3, '#ffffff');
      for (const [x, y] of [
        [-6, -4],
        [-3, -7],
        [-7.4, -0.6],
        [-1.6, -4],
      ])
        disc(c, x, y, 1.1, '#e6c680');
    },
    tree: c => {
      line(c, [0, 3, 0, 9], 2.6, '#86603f');
      for (const [x, y, r] of [
        [-4, -0.6, 4.4],
        [4, -0.4, 4.2],
        [0, -4.6, 5],
      ])
        puff(c, x, y, r, '#58b046', 0);
    },
    clock: c => {
      disc(c, 0.6, 0.8, 9, '#8a96a3');
      disc(c, 0, 0, 9, '#ff6f61');
      disc(c, 0, 0, 7, '#ffffff');
      line(c, [0, 0, 0, -5], 1.7, '#2a2430');
      line(c, [0, 0, 3.4, 1.6], 1.7, '#2a2430');
      disc(c, 0, 0, 1.1, '#ff6f61');
    },
    pal: c => PICS.star(c),
    star: c => {
      star(c, 0.6, 1.2, 9.6, '#d18c10');
      star(c, 0, 0.4, 9.2, '#ffd23f');
      star(c, -0.8, -0.4, 5, '#fff0a8');
    },
    heart: c => {
      const h = (s, col) => {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(0, 8 * s);
        c.bezierCurveTo(-13 * s, -1 * s, -7 * s, -10.5 * s, 0, -4 * s);
        c.bezierCurveTo(7 * s, -10.5 * s, 13 * s, -1 * s, 0, 8 * s);
        c.fill();
      };
      h(1.05, '#c22a45');
      h(0.93, '#ff5a72');
      oval(c, -3.8, -3.2, 1.9, 1.3, 'rgba(255,255,255,.75)', -0.6);
    },
    ball: c => {
      disc(c, 0.7, 0.9, 8.4, '#aab4bd');
      disc(c, 0, 0, 8.3, '#ffffff');
      for (const [x, y] of [
        [-3, -3],
        [1, -4.6],
        [4, -1.6],
        [0.4, -0.4],
        [-3.6, 1.6],
        [3, 3.2],
        [-0.4, 4.6],
      ])
        disc(c, x, y, 1.1, '#d4dce2');
    },
    sun: c => {
      c.strokeStyle = '#ffb21f';
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        c.beginPath();
        c.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
        c.lineTo(Math.cos(a) * 9.4, Math.sin(a) * 9.4);
        c.stroke();
      }
      disc(c, 0, 0, 5.4, '#ffb21f');
      disc(c, -0.6, -0.7, 4.6, '#ffd84d');
    },
    rain: c => {
      for (const [x, y, r] of [
        [-4, -2, 4],
        [3.6, -2, 4.2],
        [0, -4.6, 5],
      ])
        disc(c, x, y, r, '#8fa3b3');
      art.round(c, -7.6, -3, 15.2, 5, 2.5);
      c.fillStyle = '#a9bac8';
      c.fill();
      for (const x of [-4.4, 0, 4.4]) line(c, [x + 0.6, 4.4, x - 0.8, 8.4], 1.8, '#3d9be0');
    },
    zzz: c => {
      c.strokeStyle = '#5a6bc0';
      c.lineCap = c.lineJoin = 'round';
      for (const [x, y, s] of [
        [-5, 4, 1.25],
        [1.2, -1, 1],
        [6, -5.6, 0.75],
      ]) {
        c.lineWidth = 2 * s;
        c.beginPath();
        c.moveTo(x - 2.6 * s, y - 2.6 * s);
        c.lineTo(x + 2.6 * s, y - 2.6 * s);
        c.lineTo(x - 2.6 * s, y + 2.6 * s);
        c.lineTo(x + 2.6 * s, y + 2.6 * s);
        c.stroke();
      }
    },
    trophy: c => {
      c.strokeStyle = '#d99a1c';
      c.lineWidth = 1.8;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.arc(s * 5.4, -4.4, 3, 0, TAU);
        c.stroke();
      }
      poly(c, [-5.6, -8.6, 5.6, -8.6, 4.4, -1, 1.4, 2, -1.4, 2, -4.4, -1], '#ffc72e');
      poly(c, [-5.6, -8.6, -2, -8.6, -1.4, 1.4, -4.4, -1], '#ffe680');
      c.fillStyle = '#d99a1c';
      c.fillRect(-1.2, 2, 2.4, 3.4);
      art.round(c, -5, 5, 10, 4, 1);
      c.fillStyle = '#6b4a2c';
      c.fill();
    },
    bird: c => {
      disc(c, -0.6, 1, 6.4, '#3f96d8');
      disc(c, -1, 0.4, 5.6, '#62b6ee');
      disc(c, 0.6, 3, 3.9, '#fff3dc');
      poly(c, [5.2, -1.6, 9.4, 0.2, 5.2, 1.8], '#ffab2e');
      disc(c, 2.6, -1.8, 1.3, '#2a2430');
      poly(c, [-6, 0, -10, -3.6, -8.8, 2.4], '#2f7fc0');
      oval(c, -2.6, 2, 3, 2, '#2f7fc0', 0.5);
    },
    grass: c => {
      for (const [x, b, h, k] of [
        [-6, -3, 9, -0.2],
        [-3, -1.6, 13, 0.05],
        [0, 0.6, 15, 0.2],
        [3.2, 2, 12, 0],
        [6, 3.4, 9, -0.25],
      ]) {
        c.fillStyle = T('#6abf45', k);
        c.beginPath();
        c.moveTo(x - 1.7, 8);
        c.quadraticCurveTo(x - 0.6, 8 - h * 0.6, x + b, 8 - h);
        c.quadraticCurveTo(x + 1.6, 8 - h * 0.5, x + 1.7, 8);
        c.fill();
      }
    },
  });
  art.BUBBLE_BOX = [-19, -46, 19, 2];
  // A thought: a white cloud with a tail, and the picture inside. The tail ends at the origin.
  art.bubble = function (c, kind) {
    const cloud = (o, col) => {
      c.fillStyle = col;
      for (const [x, y, r] of [
        [-8.5, -28, 7.6],
        [8.5, -28, 7.6],
        [0, -33.5, 9.5],
        [0, -22, 9],
        [-6, -23.5, 7.6],
        [6.4, -23.4, 7.6],
        [-6.4, -33, 7.4],
        [6.6, -33, 7.4],
      ]) {
        c.beginPath();
        c.arc(x, y, r + o, 0, TAU);
        c.fill();
      }
      c.beginPath();
      c.arc(1.6, -9, 3.2 + o, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(0, -3, 1.7 + o * 0.8, 0, TAU);
      c.fill();
    };
    cloud(1.5, 'rgba(38,44,60,.75)');
    cloud(0, '#ffffff');
    c.save();
    c.translate(0, -28);
    c.scale(0.98, 0.98);
    (PICS[kind] || PICS.happy)(c);
    c.restore();
  };
  art.bubbleSprite = (kind, step) => art.sprite('u' + kind, art.BUBBLE_BOX, step, c => art.bubble(c, kind));

  /* ---------- pictures for buttons ---------- */
  const CREW_LOOK = {
    green: { skin: 2, hair: 1, shirt: '#3d8b4f', legs: '#7a5c3e', hat: 3, hatCol: '#d9c38a', shoes: '#4a3a2c' },
    marshal: { skin: 0, hair: 5, style: 1, shirt: '#ff8a2b', legs: '#2f4858', hat: 1, hatCol: '#ffffff' },
    cart: { skin: 4, hair: 0, style: 3, shirt: '#ff6f91', legs: '#ffffff', hat: 2, hatCol: '#ffffff' },
  };
  // The teaching professional wears the club's colour, with a white collar, white trousers and a visor.
  CREW_LOOK.pro = { skin: 2, hair: 0, style: 0, legs: '#ffffff', hat: 2, hatCol: '#ffffff', shoes: '#3a4048', collar: '#ffffff' };
  // Everyone who works here wears the club's colour. Marshals have a bright vest over it.
  const uniform = kind => {
    const C = CREW_LOOK[kind],
      L = art.club();
    return (
      C &&
      Object.assign({ pattern: 0 }, C, { shirt: L.a }, kind === 'marshal' ? { pattern: 4, hatCol: L.a } : kind === 'cart' ? { hatCol: L.b } : null)
    );
  };
  art.crewLook = (kind, look) => {
    const u = uniform(kind);
    if (u && look) {
      delete u.skin;
      delete u.hair;
      delete u.style;
    }
    return Object.assign({}, look, u);
  };
  // Fit a box [l, t, r, b] into w by h, then draw.
  function fit(ctx, box, w, h, draw) {
    const s = Math.min(w / (box[2] - box[0]), h / (box[3] - box[1])) * 0.94;
    ctx.save();
    ctx.translate(w / 2 - ((box[0] + box[2]) / 2) * s, h / 2 - ((box[1] + box[3]) / 2) * s);
    ctx.scale(s, s);
    draw(ctx);
    ctx.restore();
  }
  GT.drawThing = function (ctx, kind, key, w, h) {
    const W = GT.W,
      biome = W ? W.biome : 'park',
      season = GT.S ? GT.season() : 1;
    if (kind === 'obj') {
      const B = art.TREE_BOX[key];
      if (B)
        fit(ctx, [B[0], B[1], B[2], 8], w, h, c => {
          oval(c, 5, 1, (B[2] - B[0]) * 0.34, (B[2] - B[0]) * 0.15, 'rgba(20,45,50,.2)');
          art.tree(c, +key, 1, { biome: key == OBJ.BUSH ? 'park' : biome, season: season === 3 ? 1 : season });
        });
      return;
    }
    if (kind === 'staff') {
      fit(ctx, key === 'cart' ? [-46, -62, 46, 24] : [-24, -52, 34, 10], w, h, c => {
        oval(c, 2, 1, 15, 6, 'rgba(20,45,50,.2)');
        if (key === 'cart') {
          art.buggy(c, 0.6, 'cart', null, 0);
          c.save();
          c.translate(-4, -8);
          person(c, uniform('cart'), 42, 0.6, { pose: 'drive', t: 0, crew: 'cart' });
          c.restore();
          art.buggy(c, 0.6, 'cart', null, 1);
        } else person(c, uniform(key), 44, 0.7, { pose: key === 'green' ? 'work' : key === 'pro' ? 'stand' : 'wave', t: 0.1, crew: key });
      });
      return;
    }
    if (kind === 'surf') {
      if (art.swatch) fit(ctx, [-34, -20, 34, 28], w, h, c => art.swatch(c, +key, biome, season));
      return;
    }
    if (kind === 'build' && art.buildIcon) {
      const [type, lvl] = String(key).split(':');
      art.buildIcon(ctx, type, +(lvl || 0), w, h, fit);
    }
  };
})();
