/* Drawing: the circuit, its surroundings, the cars and the camera. World units are metres.
 *
 * Everything that stands still (land, road, buildings, crowd, trees) is painted once into square tiles, at the
 * exact size it is shown, and copied to the screen from then on. Only cars, smoke, rain, the driver's plan and
 * labels are drawn afresh for every frame. That is what keeps a slow phone smooth. */
(function (root) {
  'use strict';
  const RM = root.RM, N = RM.N, TAU = Math.PI * 2; let fonts = 0;      // counts up when lettering has loaded
  const THEME = {
    parkland: { ground: '#7fa65a', patch: '#8bb164', run: '#c9b98a', tree: ['#3f6b35', '#4d7d3f', '#35602f'], hi: '#6b9a52', trees: 620, road: '#4a4c50' },
    desert: { ground: '#dcb983', patch: '#e4c492', run: '#c79f68', tree: ['#7f8a4a', '#6d7a40', '#8f9555'], hi: '#a5aa6a', trees: 170, road: '#54514f' },
    coast: { ground: '#a9bd78', patch: '#b7c986', run: '#e2d3a4', tree: ['#4e8050', '#5d8f58', '#437447'], hi: '#7aa96c', trees: 380, road: '#4c4f55', water: '#4aa3c4', shore: '#ecdcae' },
    autumn: { ground: '#a3a45c', patch: '#afae68', run: '#c8b083', tree: ['#c4622d', '#d98a32', '#a8482a'], hi: '#eaa94e', trees: 680, road: '#4a4a4d' },
    highland: { ground: '#8aa07a', patch: '#97ab86', run: '#b9b4a2', tree: ['#2f5a49', '#3a6853', '#294f42'], hi: '#548670', trees: 460, road: '#484b50' }
  };
  RM.THEME = THEME;

  RM.scenery = function (t) {
    if (t.scene) return t.scene;
    const r = RM.rng(t.seed ^ 0x5bd1e995), th = THEME[t.theme], S = { th };
    const bx = [Math.min(...t.x), Math.min(...t.y), Math.max(...t.x), Math.max(...t.y)]; S.box = bx;
    const near = (x, y) => { let d = 1e9; for (let i = 0; i < N; i += 4) { const a = t.x[i] - x, b = t.y[i] - y, q = a * a + b * b; if (q < d) d = q; } return Math.sqrt(d); };
    const edge = (i, off) => { i = (i + N) % N; return [t.x[i] + t.nx[i] * off, t.y[i] + t.ny[i] * off]; };
    const path = (pts, close) => { const p = new Path2D(), b = p.box = [1e9, 1e9, -1e9, -1e9]; pts.forEach((q, i) => { i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]); b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); if (close) p.closePath(); return p; };      // box: so that a tile can leave out what lies beyond it
    const span = (a, b, off) => { const o = []; for (let i = a; i <= b; i++) o.push(edge(i, typeof off === 'function' ? off((i - a) / Math.max(1, b - a), t.half[(i + N) % N]) : off)); return o; };
    const w = t.width / 2, all = Array.from({ length: N }, (_, i) => i);
    // the road itself, as the space between its two edges: it widens where cars brake
    const rim = d => [1, -1].map(s => all.map(i => edge(i, s * (t.half[i] + d)))); S.edge = rim(0.25); S.tar = rim(-0.15);
    // where loose rubber gathers: scattered specks either side of the racing line, eight nodes to a group
    S.marb = Array.from({ length: N / 8 }, (_, k) => Array.from({ length: 34 }, () => { const i = k * 8 + Math.floor(r() * 8), s = r() < 0.5 ? -1 : 1, n = t.line.n[i] + s * (2.1 + Math.abs(r.gauss()) * 1.5); if (Math.abs(n) > t.half[i] - 0.2) return null; const p = edge(i, n), u = r() * t.ds; return [p[0] - t.ny[i] * -u, p[1] + t.nx[i] * -u, r.range(0.10, 0.24)]; }).filter(Boolean));
    S.centre = all.map(i => [t.x[i], t.y[i]]); S.line = all.map(i => [t.line.x[i], t.line.y[i]]);
    // run-off outside each corner, fanning out where a car would leave the road
    S.runoff = []; S.kerb = [];
    for (const c of t.corners) {
      const out = -c.sign, ext = Math.round(clamp(c.speed * 0.9, 18, 70) / t.ds), a = c.from - 3, b = c.to + ext, wide = clamp(c.speed * 0.42, 8, 20);
      S.runoff.push(path(span(a, b, (u, h) => out * h).concat(span(a, b, (u, h) => out * (h + wide * Math.sin(Math.PI * Math.min(1, u * 1.08)) + 0.5)).reverse()), true));
      const ka = c.apex - Math.round(16 / t.ds) - 1, kb = c.apex + Math.round(16 / t.ds) + 1;
      S.kerb.push(path(span(Math.max(c.from - 2, ka), Math.min(c.to + 2, kb), (u, h) => c.sign * (h + 0.35))));
      S.kerb.push(path(span(c.to - 1, c.to + Math.round(34 / t.ds), (u, h) => out * (h + 0.35))));
    }
    // pit lane
    const P = t.pit, at = (x, off) => { const f = ((x % t.L) + t.L) % t.L / t.ds, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f); return [(t.x[i] + t.nx[i] * off) * (1 - u) + (t.x[j] + t.nx[j] * off) * u, (t.y[i] + t.ny[i] * off) * (1 - u) + (t.y[j] + t.ny[j] * off) * u]; };
    S.at = at; const sm = x => x * x * (3 - 2 * x), q = [];
    for (let x = P.a; x <= P.b; x += 5) { const e = t.pitSign * (w - 1.6), u = x < P.a + P.blend ? sm((x - P.a) / P.blend) : x > P.b - P.blend ? sm((P.b - x) / P.blend) : 1; q.push(at(x, e + (P.lane - e) * u)); }
    S.pit = path(q); S.angle = Math.atan2(at(20, 0)[1] - at(0, 0)[1], at(20, 0)[0] - at(0, 0)[0]);
    const quad = (x0, x1, o0, o1) => path([at(x0, o0), at(x1, o0), at(x1, o1), at(x0, o1)], true), g = t.pitSign;
    S.apron = quad(-108, 108, g * (w + 8.5), g * (w + 21)); S.wall = path([at(P.a + 95, g * (w + 6)), at(P.b - 95, g * (w + 6))]);
    S.garage = quad(-108, 108, g * (w + 21), g * (w + 36)); S.roof = quad(-108, 108, g * (w + 27), g * (w + 36));
    S.bays = RM.TEAMS.map((tm, i) => ({ col: tm.col, alt: tm.alt, door: quad(P.boxX(i) - 8, P.boxX(i) + 8, g * (w + 21), g * (w + 26)), box: quad(P.boxX(i) - 4, P.boxX(i) + 4, g * (w + 15.4), g * (w + 19.6)) }));
    S.slots = Array.from({ length: 20 }, (_, i) => { const x = -(9 + i * 8), n = (i % 2 ? -1 : 1) * Math.min(3.2, t.width / 4); return path([at(x - 0.5, n - 1.3), at(x + 3.1, n - 1.3), at(x + 3.1, n + 1.3), at(x - 0.5, n + 1.3)]); });
    S.finish = []; for (let a = 0; a < 2; a++) for (let b = 0; b < 14; b++) if ((a + b) % 2) S.finish.push(quad(a * 0.9, a * 0.9 + 0.9, -w + b * t.width / 14, -w + (b + 1) * t.width / 14));
    // grandstands: opposite the pits and outside the slowest corners
    S.stands = []; const stand = (cx, cy, ang, len, dep) => { const c = Math.cos(ang), s = Math.sin(ang), k = (a, b) => [cx + a * c - b * s, cy + a * s + b * c]; const pts = []; for (let i = 0; i < len * dep / 2.6; i++) pts.push([...k(r.range(-len / 2 + 1, len / 2 - 1), r.range(-dep / 2 + 1, dep / 2 - 3)), Math.floor(r() * 5)]); S.stands.push({ body: path([k(-len / 2, -dep / 2), k(len / 2, -dep / 2), k(len / 2, dep / 2), k(-len / 2, dep / 2)], true), roof: path([k(-len / 2, dep / 2 - 3), k(len / 2, dep / 2 - 3), k(len / 2, dep / 2 + 1), k(-len / 2, dep / 2 + 1)], true), pts, cx, cy, rad: len / 2 }); };
    for (const x of [-120, -40, 40, 120]) { const c = at(x, -g * (w + 24)); stand(c[0], c[1], S.angle + (g > 0 ? Math.PI : 0), 70, 15); }
    t.corners.slice().sort((a, b) => a.speed - b.speed).slice(0, 5).forEach(c => { const i = c.apex, c0 = edge(i, -c.sign * (w + 40)); if (near(c0[0], c0[1]) < w + 32) return; stand(c0[0], c0[1], Math.atan2(t.ny[i], t.nx[i]) - Math.PI / 2 + (c.sign > 0 ? Math.PI : 0), 52, 14); });
    // braking boards
    S.boards = []; const V = t.ref.v;
    for (const c of t.corners) { let top = c.from; while (V[(top - 1 + N) % N] > V[top % N] && c.from - top < 60) top = (top - 1 + N) % N; if (V[top] - c.speed < 32) continue; for (const d of [150, 100, 50]) { const j = c.from - Math.round(d / t.ds), p = edge(j, -c.sign * (t.half[(j + N) % N] + 3)); S.boards.push({ x: p[0], y: p[1], d }); } }
    S.drs = t.drs.map(z => path(span(z.from, z.from + ((z.to - z.from + N) % N), (u, h) => h + 1.4)));
    // water on one side of a coastal circuit, patches of ground, trees
    const pad = 420, W = bx[2] - bx[0], Hh = bx[3] - bx[1];
    if (th.water) { const pts = [], side = t.pitSign; const y0 = i => { const x = bx[0] - pad + (W + 2 * pad) * i / 40; let e = side > 0 ? bx[1] : bx[3]; for (let k = 0; k < N; k += 8) if (Math.abs(t.x[k] - x) < 90) e = side > 0 ? e : e; return [x, (side > 0 ? bx[1] - 62 : bx[3] + 62) + Math.sin(i * 0.9 + t.seed) * 16 + Math.sin(i * 0.37) * 14]; }; for (let i = 0; i <= 40; i++) pts.push(y0(i)); const far = side > 0 ? bx[1] - 1500 : bx[3] + 1500; S.water = path(pts.concat([[bx[2] + pad + 900, pts[40][1]], [bx[2] + pad + 900, far], [bx[0] - pad - 900, far], [bx[0] - pad - 900, pts[0][1]]]), true); S.seaY = side > 0 ? y => y < bx[1] - 40 : y => y > bx[3] + 40; }
    S.patch = []; for (let i = 0; i < 46; i++) { const x = r.range(bx[0] - pad, bx[2] + pad), y = r.range(bx[1] - pad, bx[3] + pad), a = r.range(30, 130), p = new Path2D(); p.ellipse(x, y, a, a * r.range(0.4, 0.8), r() * 3, 0, TAU); p.box = [x - a, y - a, x + a, y + a]; S.patch.push(p); }
    S.relief = relief(t, [bx[0] - pad, bx[1] - pad, bx[2] + pad, bx[3] + pad]);
    S.trees = []; const clump = []; for (let i = 0; i < 60; i++) clump.push([r.range(bx[0] - 260, bx[2] + 260), r.range(bx[1] - 260, bx[3] + 260), r.range(25, 90)]);
    const pc = at(0, g * (w + 28)); let guard = 0;
    while (S.trees.length < th.trees && guard++ < 9000) { const c = r.pick(clump), x = c[0] + r.gauss() * c[2], y = c[1] + r.gauss() * c[2], s = r.range(2.6, 6); if (near(x, y) < w + 27 + s || Math.hypot(x - pc[0], y - pc[1]) < 150 || (S.seaY && S.seaY(y)) || S.stands.some(q => Math.hypot(q.cx - x, q.cy - y) < q.rad + 8)) continue; S.trees.push({ x, y, s, c: Math.floor(r() * 3) }); }
    S.trees.sort((a, b) => a.y - b.y);
    return (t.scene = S);
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, widths = new Map();
  const wideAs = (g, s) => { const k = g.font + s + fonts; let w = widths.get(k); if (w === undefined) { if (widths.size > 900) widths.clear(); widths.set(k, w = g.measureText(s).width); } return w; };      // measuring the same few names again and again is slow

  // The lie of the land: light from the top left on the slopes, and a contour line every 4 metres of height.
  function relief(t, b) {
    const W = 220, H = Math.round(W * (b[3] - b[1]) / (b[2] - b[0])), sx = (b[2] - b[0]) / W, sy = (b[3] - b[1]) / H, z = new Float32Array((W + 1) * (H + 1)), at = (i, j) => z[j * (W + 1) + i];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) z[j * (W + 1) + i] = t.land(b[0] + i * sx, b[1] + j * sy);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), im = g.createImageData(W, H), Q = 11, cols = Math.ceil(W / Q), lines = [];      // contours in blocks of 11 squares by 11
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = at(i, j), c = at(i + 1, j), d = at(i, j + 1), e = at(i + 1, j + 1), s = clamp((c - a + e - d) / sx * 1.1 + (d - a + e - c) / sy * 1.1, -0.3, 0.3), o = (j * W + i) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = s > 0 ? 255 : 10; im.data[o + 3] = Math.abs(s) * 330;
      for (let q = Math.ceil(Math.min(a, c, d, e) / 4) * 4; q < Math.max(a, c, d, e); q += 4) {
        const p = [], x = b[0] + i * sx, y = b[1] + j * sy, cut = (u, v, x0, y0, x1, y1) => { if ((u < q) !== (v < q)) { const f = (q - u) / (v - u); p.push([x + (x0 + (x1 - x0) * f) * sx, y + (y0 + (y1 - y0) * f) * sy]); } };
        cut(a, c, 0, 0, 1, 0); cut(c, e, 1, 0, 1, 1); cut(e, d, 1, 1, 0, 1); cut(d, a, 0, 1, 0, 0);
        if (p.length > 1) { const n = Math.floor(j / Q) * cols + Math.floor(i / Q); let l = lines[n]; if (!l) { l = lines[n] = new Path2D(); const bx = b[0] + Math.floor(i / Q) * Q * sx, by = b[1] + Math.floor(j / Q) * Q * sy; l.box = [bx, by, bx + Q * sx, by + Q * sy]; } for (let k = 0; k + 1 < p.length; k += 2) { l.moveTo(p[k][0], p[k][1]); l.lineTo(p[k + 1][0], p[k + 1][1]); } }
      }
    }
    g.putImageData(im, 0, 0); return { cv, b, lines: lines.filter(Boolean) };
  }

  /* Top-down open-wheel car, nose towards +x, drawn in metres. */
  function car(g, c, tm, lit) {
    const T = RM.TYRES[c.tyre.c], tyre = (x, y, l, w, a) => { g.save(); g.translate(x, y); if (a) g.rotate(a); g.fillStyle = '#17181a'; g.fillRect(-l / 2, -w / 2, l, w); g.fillStyle = T.col; g.fillRect(-l * 0.3, y > 0 ? w / 2 - 0.09 : -w / 2, l * 0.6, 0.09); g.restore(); }, steer = clamp((c.kc || 0) * 6, -0.45, 0.45);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(-0.05, 0.3, 2.8, 1.0, 0, 0, TAU); g.fill();
    g.strokeStyle = '#2b2c2e'; g.lineWidth = 0.09; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(1.15, 0.2 * s); g.lineTo(1.65, 0.75 * s); g.moveTo(1.9, 0.2 * s); g.lineTo(1.65, 0.75 * s); g.moveTo(-1.5, 0.2 * s); g.lineTo(-1.75, 0.7 * s); } g.stroke();
    tyre(1.65, -0.83, 0.68, 0.34, steer); tyre(1.65, 0.83, 0.68, 0.34, steer); tyre(-1.75, -0.8, 0.7, 0.42); tyre(-1.75, 0.8, 0.7, 0.42);
    g.fillStyle = '#1d1e20'; g.beginPath(); g.moveTo(1.0, -0.42); g.lineTo(0.6, -0.78); g.lineTo(-1.3, -0.72); g.lineTo(-1.3, 0.72); g.lineTo(0.6, 0.78); g.lineTo(1.0, 0.42); g.fill();      // floor
    g.fillStyle = tm.col; g.beginPath(); g.moveTo(2.62, -0.1); g.lineTo(1.2, -0.24); g.lineTo(0.62, -0.3); g.quadraticCurveTo(0.45, -0.7, 0.1, -0.7); g.lineTo(-0.5, -0.62); g.quadraticCurveTo(-1.3, -0.35, -2.2, -0.14); g.lineTo(-2.2, 0.14); g.quadraticCurveTo(-1.3, 0.35, -0.5, 0.62); g.lineTo(0.1, 0.7); g.quadraticCurveTo(0.45, 0.7, 0.62, 0.3); g.lineTo(1.2, 0.24); g.lineTo(2.62, 0.1); g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(2.5, -0.08); g.lineTo(0.6, -0.27); g.lineTo(0.1, -0.62); g.lineTo(-0.5, -0.55); g.lineTo(-0.3, -0.35); g.lineTo(2.5, -0.02); g.fill();
    g.fillStyle = tm.alt; g.fillRect(-1.9, -0.06, 1.3, 0.12); g.fillRect(1.35, -0.07, 0.9, 0.14);
    const lost = c.wing > 0.25 ? 0.95 : 0;                     // a broken front wing has lost its right half
    g.fillStyle = tm.col; g.fillRect(2.25, -0.95 + lost, 0.34, 1.9 - lost); g.fillStyle = tm.alt; if (!lost) g.fillRect(2.25, -0.95, 0.34, 0.16); g.fillRect(2.25, 0.79, 0.34, 0.16); g.fillStyle = '#1d1e20'; g.fillRect(2.5, -0.9 + lost, 0.09, 1.8 - lost);
    g.fillStyle = '#111'; g.beginPath(); g.ellipse(0.2, 0, 0.48, 0.27, 0, 0, TAU); g.fill(); g.fillStyle = c.id % 2 ? '#ffe23a' : '#f7f7f7'; g.beginPath(); g.arc(0.1, 0, 0.17, 0, TAU); g.fill();
    g.strokeStyle = '#26282a'; g.lineWidth = 0.08; g.beginPath(); g.moveTo(0.78, 0); g.lineTo(0.5, 0); g.ellipse(0.12, 0, 0.42, 0.29, 0, -1, 1); g.stroke();
    g.fillStyle = tm.col; if (c.drs) { g.fillRect(-2.62, -0.62, 0.09, 1.24); g.fillRect(-2.4, -0.62, 0.09, 1.24); } else g.fillRect(-2.62, -0.62, 0.36, 1.24);
    g.fillStyle = '#1d1e20'; g.fillRect(-2.66, -0.68, 0.46, 0.08); g.fillRect(-2.66, 0.6, 0.46, 0.08);
    if (lit) { g.fillStyle = lit; g.fillRect(-2.74, -0.14, 0.14, 0.28); }
  }
  RM.drawCar = car;
  // The safety car: a silver road car with its roof lights going.
  function safetyCar(g, time, lights) {
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(-0.05, 0.25, 2.6, 1.15, 0, 0, TAU); g.fill();
    g.fillStyle = '#17181a'; for (const x of [-1.45, 1.45]) for (const y of [-0.93, 0.93]) g.fillRect(x - 0.36, y - 0.14, 0.72, 0.28);
    g.fillStyle = '#c9ced2'; g.beginPath(); g.moveTo(2.3, -0.62); g.quadraticCurveTo(2.5, 0, 2.3, 0.62); g.quadraticCurveTo(1.9, 1.0, 1.1, 0.97); g.lineTo(-1.9, 0.97); g.quadraticCurveTo(-2.35, 0.9, -2.35, 0.6); g.lineTo(-2.35, -0.6); g.quadraticCurveTo(-2.35, -0.9, -1.9, -0.97); g.lineTo(1.1, -0.97); g.quadraticCurveTo(1.9, -1.0, 2.3, -0.62); g.fill();
    g.fillStyle = '#c8102e'; g.fillRect(0.95, -0.28, 1.4, 0.56); g.fillStyle = '#20262b'; g.beginPath(); g.moveTo(0.85, -0.72); g.lineTo(0.3, -0.62); g.lineTo(-1.0, -0.62); g.lineTo(-1.55, -0.72); g.lineTo(-1.55, 0.72); g.lineTo(-1.0, 0.62); g.lineTo(0.3, 0.62); g.lineTo(0.85, 0.72); g.fill(); g.fillStyle = '#d9dde0'; g.fillRect(-0.95, -0.58, 1.2, 1.16);
    g.fillStyle = '#33383d'; g.fillRect(-0.5, -0.55, 0.26, 1.1); if (lights) { g.fillStyle = Math.sin(time * 14) > 0 ? '#ffab1a' : '#7a4a00'; g.fillRect(-0.5, -0.52, 0.26, 0.42); g.fillStyle = Math.sin(time * 14) > 0 ? '#7a4a00' : '#ffab1a'; g.fillRect(-0.5, 0.1, 0.26, 0.42); }
  }

  /* ---------- everything that stands still ---------- */
  const near = (p, V, m) => { const b = p.box; return b[2] > V[0] - m && b[0] < V[2] + m && b[3] > V[1] - m && b[1] < V[3] + m; };
  // The stretches of the lap that cross an area, as [first node, last node] with a little to spare.
  function runs(t, V, m) {
    const inside = i => { i &= N - 1; return t.x[i] > V[0] - m && t.x[i] < V[2] + m && t.y[i] > V[1] - m && t.y[i] < V[3] + m; }; let a = 0; while (a < N && inside(a)) a++; if (a === N) return [[0, N]];
    const out = []; for (let q = a; q < a + N; q++) if (inside(q)) { const from = q; while (inside(q)) q++; out.push([from - 2, q + 1]); } return out;
  }
  const trail = (g, P, a, b) => { for (let i = a; i <= b; i++) { const q = P[i & (N - 1)]; i === a ? g.moveTo(q[0], q[1]) : g.lineTo(q[0], q[1]); } if (b - a === N) g.closePath(); };
  /* Paint the part of the circuit inside V, at z pixels a metre. `look` is what does change, slowly: how wet
   * the road is, how dark the racing line has become and how much loose rubber lies in each place. */
  function paint(g, t, S, V, z, look) {
    const th = S.th, w = t.width, L = runs(t, V, 18 + 4 / z), wide = (P, W) => { g.lineWidth = W; g.beginPath(); for (const [a, b] of L) trail(g, P, a, b); g.stroke(); };
    const band = E => { for (const [a, b] of L) { g.beginPath(); trail(g, E[0], a, b); if (b - a === N) { trail(g, E[1], a, b); g.fill('evenodd'); } else { for (let i = b; i >= a; i--) { const q = E[1][i & (N - 1)]; g.lineTo(q[0], q[1]); } g.fill(); } } };
    g.lineJoin = 'round'; g.lineCap = 'butt'; g.fillStyle = th.ground; g.fillRect(V[0] - 1, V[1] - 1, V[2] - V[0] + 2, V[3] - V[1] + 2);
    g.fillStyle = th.patch; for (const p of S.patch) if (near(p, V, 0)) g.fill(p);
    { const q = S.relief; g.drawImage(q.cv, q.b[0], q.b[1], q.b[2] - q.b[0], q.b[3] - q.b[1]); g.strokeStyle = 'rgba(30,40,25,.17)'; g.lineWidth = Math.max(0.5, 0.8 / z); for (const p of q.lines) if (near(p, V, 2 / z + 1)) g.stroke(p); }
    if (S.water && near(S.water, V, 14)) { g.strokeStyle = th.shore; g.lineWidth = 26; g.stroke(S.water); g.fillStyle = th.water; g.fill(S.water); }
    // road
    g.fillStyle = th.run; for (const p of S.runoff) if (near(p, V, 1)) g.fill(p);
    g.strokeStyle = g.fillStyle = '#eceae4'; wide(S.centre, Math.max(w + 0.5, 3.4 / z)); band(S.edge);
    const pits = near(S.garage, V, 260); if (pits) { g.strokeStyle = '#8c8c8a'; g.lineWidth = 6.6; g.stroke(S.pit); g.fillStyle = '#8c8c8a'; g.fill(S.apron); }
    g.strokeStyle = g.fillStyle = shade(th.road, -look.wet * 0.28); wide(S.centre, Math.max(w - 0.3, 2.2 / z)); band(S.tar);
    if (z > 0.8) {
      g.strokeStyle = look.damp ? 'rgba(170,190,205,.10)' : `rgba(18,18,20,${0.09 + 0.17 * look.laid})`; wide(S.line, 4.6); wide(S.line, 2.4);      // the line darkens as rubber goes down
      if (z > 2.4 && look.marb) { g.fillStyle = 'rgba(16,16,18,.75)'; S.marb.forEach((M, k) => { const n = specks(look.marb, M, k), x = t.x[k * 8], y = t.y[k * 8]; if (n && x > V[0] - 60 && x < V[2] + 60 && y > V[1] - 60 && y < V[3] + 60) for (let i = 0; i < n; i++) g.fillRect(M[i][0], M[i][1], M[i][2], M[i][2]); }); }
      { const K = S.kerb.filter(p => near(p, V, 2)); g.lineWidth = 1.1; g.strokeStyle = '#f2f0ea'; K.forEach(p => g.stroke(p)); g.strokeStyle = '#cf2230'; g.setLineDash([2, 2]); K.forEach(p => g.stroke(p)); g.setLineDash([]); }
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 0.16; if (z > 1.6) for (const p of S.slots) if (near(p, V, 1)) g.stroke(p);
      g.strokeStyle = '#35c06b'; g.lineWidth = 0.7; g.setLineDash([5, 4]); for (const p of S.drs) if (near(p, V, 1)) g.stroke(p); g.setLineDash([]);
    }
    g.fillStyle = '#fff'; for (const p of S.finish) if (near(p, V, 0)) g.fill(p); if (z < 0.8) { const a = S.at(0, -w * 1.3), b = S.at(0, w * 1.3); g.strokeStyle = '#fff'; g.lineWidth = 3 / z; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    // paddock
    if (pits) { g.strokeStyle = '#d9d7d0'; g.lineWidth = 0.9; g.stroke(S.wall); g.fillStyle = '#dcdad3'; g.fill(S.garage); S.bays.forEach(b => { g.fillStyle = b.col; g.fill(b.door); if (z > 1.5) { g.strokeStyle = b.alt === '#111111' || b.alt === '#222222' ? '#fff' : b.alt; g.lineWidth = 0.2; g.stroke(b.box); } }); g.fillStyle = '#f4f3ee'; g.fill(S.roof); }
    const seen = (x, y, m) => x > V[0] - m && x < V[2] + m && y > V[1] - m && y < V[3] + m, crowd = ['#d9443f', '#f1f1ee', '#3e6fb5', '#e9c53c', '#3a3d42'];
    for (const s of S.stands) if (seen(s.cx, s.cy, 60)) { g.fillStyle = '#8f9499'; g.fill(s.body); if (z > 1.6) for (const p of s.pts) if (seen(p[0], p[1], 1)) { g.fillStyle = crowd[p[2]]; g.fillRect(p[0], p[1], 0.8, 0.8); } g.fillStyle = '#eceff1'; g.fill(s.roof); }
    if (z > 1.8) for (const b of S.boards) if (seen(b.x, b.y, 5)) { g.fillStyle = '#fff'; g.fillRect(b.x - 2, b.y - 1.2, 4, 2.4); g.fillStyle = '#111'; g.font = '700 2px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.d, b.x, b.y + 0.1); }
    // trees stand at least 20 m clear of the road and cars stop within 9 m of it, so nothing that moves is ever under one
    for (const q of S.trees) if (seen(q.x, q.y, 12)) { g.fillStyle = 'rgba(20,30,20,.22)'; g.beginPath(); g.arc(q.x + q.s * 0.35, q.y + q.s * 0.4, q.s, 0, TAU); g.fill(); g.fillStyle = th.tree[q.c]; g.beginPath(); g.arc(q.x, q.y, q.s, 0, TAU); g.fill(); if (z > 0.9) { g.fillStyle = th.hi; g.globalAlpha = 0.55; g.beginPath(); g.arc(q.x - q.s * 0.28, q.y - q.s * 0.3, q.s * 0.52, 0, TAU); g.fill(); g.globalAlpha = 1; } }
    if (z < 0.9 || z > 1.8) { g.fillStyle = 'rgba(20,22,24,.62)'; g.font = `600 ${13 / z}px "Barlow Condensed", Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const c of t.corners) { const off = -c.sign * (t.half[c.apex] + (z < 0.9 ? 15 / z : 9)), x = t.x[c.apex] + t.nx[c.apex] * off, y = t.y[c.apex] + t.ny[c.apex] * off; if (seen(x, y, 40 / z)) g.fillText(z < 0.9 ? c.no : 'Turn ' + c.no, x, y); } }
  }
  const specks = (marb, M, k) => Math.round(Math.min(1, marb[k] * 1.5) * M.length);      // how many of a group's specks lie there so far

  /* Tiles: squares of painted ground, kept for the size being shown and the one before it. */
  const SIDE = 512; if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { fonts++; });      // braking boards are lettered: paint them again once the lettering has arrived
  class Tiles {
    constructor() { this.levels = []; this.spare = []; this.now = 0; }
    clear() { for (const l of this.levels) for (const c of l.map.values()) this.spare.push(c.cv); this.levels = []; while (this.spare.length > 24) this.free(this.spare.pop()); }
    rest() { this.clear(); while (this.spare.length) this.free(this.spare.pop()); }      // hand the memory back
    free(cv) { cv.width = cv.height = 0; }
    make(L, i, j, t, S, look) {
      const k = i + ',' + j; let c = L.map.get(k); if (!c) { const cv = this.spare.pop() || document.createElement('canvas'); if (cv.width !== SIDE) cv.width = cv.height = SIDE; c = { i, j, cv, g: cv.getContext('2d', { alpha: false }) }; L.map.set(k, c); }
      const s = L.scale, V = [i * SIDE / s, j * SIDE / s, (i + 1) * SIDE / s, (j + 1) * SIDE / s]; c.g.setTransform(s, 0, 0, s, -i * SIDE, -j * SIDE); paint(c.g, t, S, V, L.z, look); c.sig = this.sig(V, L.z, t, S, look); c.V = V; c.used = this.now; return c;
    }
    sig(V, z, t, S, look) { let n = 0; if (z > 2.4 && look.marb) for (let k = 0; k < S.marb.length; k++) { const x = t.x[k * 8], y = t.y[k * 8]; if (x > V[0] - 60 && x < V[2] + 60 && y > V[1] - 60 && y < V[3] + 60) n += specks(look.marb, S.marb[k], k); } return look.key + '|' + n; }
    level(z, scale) { let L = this.levels.find(l => l.scale === scale); if (!L) { L = { z, scale, map: new Map() }; this.levels.unshift(L); for (const l of this.levels.splice(2)) for (const c of l.map.values()) this.spare.push(c.cv); } else if (this.levels[0] !== L) this.levels.reverse(); return L; }
    // Paint one tile of the size the camera is on its way to. True once that whole screen is ready.
    ready(t, S, z, scale, ox, oy, w, h, look) { const L = this.level(z, scale); for (let j = Math.floor(oy / SIDE); j <= Math.floor((oy + h - 1) / SIDE); j++) for (let i = Math.floor(ox / SIDE); i <= Math.floor((ox + w - 1) / SIDE); i++) if (!L.map.has(i + ',' + j)) { this.make(L, i, j, t, S, look); return false; } return true; }
    // Far out, where painting is slowest, stretch tiles of nearly the right size instead. False if they do not fill the screen.
    stretch(g, scale, ox, oy, w, h) {
      for (const L of this.levels) { const k = scale / L.scale; if (k < 0.45 || k > 5) continue; const a = ox / k, b = oy / k, A = [], i0 = Math.floor(a / SIDE), i1 = Math.floor((a + w / k - 1e-6) / SIDE), j0 = Math.floor(b / SIDE), j1 = Math.floor((b + h / k - 1e-6) / SIDE); if ((i1 - i0 + 1) * (j1 - j0 + 1) > L.map.size) continue; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) A.push(L.map.get(i + ',' + j)); if (A.some(c => !c)) continue;
        const X = i => Math.round(i * SIDE * k - ox), Y = j => Math.round(j * SIDE * k - oy); for (const c of A) g.drawImage(c.cv, X(c.i), Y(c.j), X(c.i + 1) - X(c.i), Y(c.j + 1) - Y(c.j)); return true; } return false;
    }
    /* Cover the screen, whose top left corner is at (ox, oy) in pixels, w by h. False if too much is still to be
     * painted, which only happens just after the size has changed: then the caller paints straight to the screen. */
    show(g, t, S, z, scale, ox, oy, w, h, look, vx, vy) {
      this.now++; const L = this.level(z, scale);
      const i0 = Math.floor(ox / SIDE), i1 = Math.floor((ox + w - 1) / SIDE), j0 = Math.floor(oy / SIDE), j1 = Math.floor((oy + h - 1) / SIDE), gaps = [], here = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = L.map.get(i + ',' + j); if (c) { c.used = this.now; here.push(c); } else gaps.push([i, j]); }
      const many = gaps.length > 4; for (const [i, j] of many ? gaps.slice(0, 2) : gaps) { const c = this.make(L, i, j, t, S, look); here.push(c); } if (many) return false;
      for (const c of here) g.drawImage(c.cv, c.i * SIDE - ox, c.j * SIDE - oy);
      if (!gaps.length) {                                      // time to spare: refresh a tile the race has changed, or paint the next one the camera will need
        const old = here[this.now % here.length]; if (old.sig !== this.sig(old.V, L.z, t, S, look)) this.make(L, old.i, old.j, t, S, look);
        else { const i = vx > 0 ? i1 + 1 : i0 - 1, j = vy > 0 ? j1 + 1 : j0 - 1, todo = []; if (Math.abs(vx) > 1) for (let q = j0; q <= j1; q++) todo.push([i, q]); if (Math.abs(vy) > 1) for (let q = i0; q <= i1; q++) todo.push([q, j]); if (Math.abs(vx) > 1 && Math.abs(vy) > 1) todo.push([i, j]); const n = todo.find(q => !L.map.has(q[0] + ',' + q[1])); if (n) this.make(L, n[0], n[1], t, S, look); }
      }
      const most = Math.max(12, Math.round((i1 - i0 + 1) * (j1 - j0 + 1) * 1.8)); let all = 0; for (const l of this.levels) all += l.map.size;
      while (all > most) { let worst = null, from = null; for (const l of this.levels) for (const [k, c] of l.map) if (!worst || c.used < worst.used) { worst = c; worst.k = k; from = l; } if (worst.used === this.now) break; from.map.delete(worst.k); if (this.spare.length < 3) this.spare.push(worst.cv); else this.free(worst.cv); all--; }
      return true;
    }
  }

  class View {
    constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.cam = { x: 0, y: 0, z: 1, init: false }; this.mode = 'follow'; this.zoom = 5; this.showPlan = true; this.puffs = []; this.pan = null; this.pos = new Map(); this.tiles = new Tiles(); }
    set(race) { if (this.t !== race.track) this.tiles.clear(); this.race = race; this.t = race.track; this.S = RM.scenery(this.t); this.cam.init = false; this.puffs.length = 0; this.pan = null; this.laid = this.marb = undefined; }
    rest() { this.tiles.rest(); }                              // off the screen for a while
    // The state of the road, in steps too small to see, so that tiles need not be painted again for nothing.
    look(R) { if (!R.replay) { this.laid = R.laid; this.marb = R.marb; } const o = { wet: Math.round(R.wet * 20) / 20, damp: R.wet > 0.15, laid: Math.round((this.laid ?? 0.5) * 20) / 20, marb: this.marb }; o.key = o.wet + '|' + (o.damp ? 'd' : o.laid) + '|' + fonts; return o; }
    size() { const d = Math.min(2, root.devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight; if (this.cv.width !== Math.round(w * d) || this.cv.height !== Math.round(h * d)) { this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); } this.d = d; this.w = w; this.h = h; }
    fit(inset) { const b = this.S.box, p = Object.assign({ l: 24, r: 24, t: 24, b: 24 }, inset), W = this.w - p.l - p.r, H = this.h - p.t - p.b, z = Math.min(W / (b[2] - b[0] + 60), H / (b[3] - b[1] + 60)); return { x: (b[0] + b[2]) / 2 - (p.l - p.r) / 2 / z, y: (b[1] + b[3]) / 2 - (p.t - p.b) / 2 / z, z }; }
    place(c, u) {                                              // interpolated world position and heading
      const mix = (a, b) => a + (b - a) * u, q = RM.pose(this.t, mix(c.pD, c.D), mix(c.pn, c.n), mix(c.pp, c.psi)); this.pos.set(c.id, q); return q;
    }
    draw(u, dt, focus, inset) {
      this.size(); const g = this.g, R = this.race, t = this.t, S = this.S, th = S.th, w = t.width; if (!this.w) return;
      const cars = R.cars.filter(c => c.state !== 'garage' && !(c.state === 'out' && c.outT > 40)), pos = new Map(); this.pos.clear(); cars.forEach(c => pos.set(c.id, this.place(c, u)));
      // camera
      let goal; const f = pos.get(focus);
      if (this.mode === 'map' || !f) goal = this.fit(inset); else { const c = R.cars[focus], look = Math.min(this.w, this.h) * 0.16 / this.zoom * Math.min(1, c.v / 70); goal = { x: f.x + Math.cos(f.h) * look, y: f.y + Math.sin(f.h) * look, z: this.zoom }; const p = inset || {}; goal.x -= ((p.l || 0) - (p.r || 0)) / 2 / this.zoom; goal.y -= ((p.t || 0) - (p.b || 0)) / 2 / this.zoom; }
      if (this.pan) { goal = Object.assign({}, this.pan); }
      const C = this.cam; if (!C.init) { Object.assign(C, goal, { init: true, fx: goal.x, fy: goal.y }); }
      const far = Math.hypot(goal.x - C.x, goal.y - C.y) * goal.z > 500, k = 1 - Math.exp(-dt * (far ? 3 : 9)); C.z *= Math.pow(goal.z / C.z, 1 - Math.exp(-dt * 5)); if (Math.abs(C.z / goal.z - 1) < 0.003) C.z = goal.z; C.x += (goal.x - C.x) * k; C.y += (goal.y - C.y) * k;
      if (this.last && f && this.mode !== 'map' && !this.pan) { C.x += (goal.x - this.last.x) * (1 - k) * (far ? 0 : 1); C.y += (goal.y - this.last.y) * (1 - k) * (far ? 0 : 1); } this.last = goal;
      const z = C.z, scale = z * this.d, ox = Math.round((C.x - this.w / 2 / z) * scale), oy = Math.round((C.y - this.h / 2 / z) * scale), X0 = ox / scale, Y0 = oy / scale, X1 = X0 + this.w / z, Y1 = Y0 + this.h / z, seen = (x, y, m) => x > X0 - m && x < X1 + m && y > Y0 - m && y < Y1 + m;
      // the ground: copied from tiles, or painted afresh while the size is changing
      const look = this.look(R), W = this.cv.width, Hh = this.cv.height; let done = false;
      if (C.z === goal.z) { g.setTransform(1, 0, 0, 1, 0, 0); done = this.tiles.show(g, t, S, z, scale, ox, oy, W, Hh, look, ox - (this.ox ?? ox), oy - (this.oy ?? oy)); }
      else { if (goal.z === this.to) { const s = goal.z * this.d; this.tiles.ready(t, S, goal.z, s, Math.round((goal.x - this.w / 2 / goal.z) * s), Math.round((goal.y - this.h / 2 / goal.z) * s), W, Hh, look); } if (z < 1.3) { g.setTransform(1, 0, 0, 1, 0, 0); done = this.tiles.stretch(g, scale, ox, oy, W, Hh); } } this.ox = ox; this.oy = oy; this.to = goal.z;
      g.setTransform(scale, 0, 0, scale, -ox, -oy); g.lineJoin = 'round'; g.lineCap = 'butt'; if (!done) paint(g, t, S, [X0, Y0, X1, Y1], z, look);
      if (this.showPlan && f && z > 0.8 && !R.replay) this.plan(g, R.cars[focus]);
      // cars
      const order = cars.slice().sort((a, b) => (a.id === focus) - (b.id === focus)), big = z * 5.4 > 11;
      this.fx(g, cars, pos, dt, big, R);
      if (big) for (const c of order) { const p = pos.get(c.id); if (!seen(p.x, p.y, 8)) continue; g.save(); g.translate(p.x, p.y); g.rotate(p.h); if (z < 3.2) g.scale(3.2 / z, 3.2 / z); if (c.ers === 2 && c.thr > 0.95 && c.v > 25 && c.soc > 0) { g.fillStyle = 'rgba(70,190,255,.55)'; g.beginPath(); g.moveTo(-2.6, -0.3); g.lineTo(-4.6 - Math.random() * 1.4, 0); g.lineTo(-2.6, 0.3); g.fill(); } car(g, c, c.tm, c.brk > 0.05 ? '#ff2a1a' : c.ers === 0 && Math.sin(R.time * 18) > 0 ? '#ff7a5a' : R.wet > 0.2 ? '#c02' : null); g.restore(); }
      const S1 = R.sc && place1(t, R.sc, u); if (S1 && big && seen(S1.x, S1.y, 8)) { g.save(); g.translate(S1.x, S1.y); g.rotate(S1.h); if (z < 3.2) g.scale(3.2 / z, 3.2 / z); safetyCar(g, R.time, R.sc.phase !== 'in' && R.sc.phase !== 'leave'); g.restore(); }
      // screen-space labels
      g.setTransform(this.d, 0, 0, this.d, 0, 0); const sx = x => (x - X0) * z, sy = y => (y - Y0) * z;
      if (S1) { const x = sx(S1.x), y = sy(S1.y); if (!big) { g.fillStyle = Math.sin(R.time * 14) > 0 ? '#ffab1a' : '#fff'; g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); g.stroke(); } tag(g, 'Safety car', x, y - (big ? Math.max(24, z * 3.2) : 19), '#ffab1a', '#141618'); }
      for (const c of order) {
        const p = pos.get(c.id), x = sx(p.x), y = sy(p.y); if (x < -30 || y < -30 || x > this.w + 30 || y > this.h + 30) continue; const mine = c.player || c.id === focus;
        if (!big) { g.beginPath(); g.arc(x, y, mine ? 7.5 : 5, 0, TAU); g.fillStyle = c.state === 'out' ? '#777' : c.tm.col; g.fill(); g.lineWidth = mine ? 2.5 : 1.3; g.strokeStyle = '#fff'; g.stroke(); }
        if ((mine || z > 2.4) && c.state !== 'done') { const s = c.code + (mine && !big ? '' : ' ' + c.pos); g.font = `700 ${mine ? 14 : 13}px "Barlow Condensed", Barlow, sans-serif`; const W = wideAs(g, s) + 10, oy = y - (big ? Math.max(24, z * 3.2) : 19); g.fillStyle = mine ? c.tm.col : 'rgba(22,24,26,.78)'; g.fillRect(x - W / 2, oy - 9, W, 18); g.fillStyle = mine ? ink(c.tm.col) : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, oy + 0.5); }
      }
      if (R.rain > 0.05) { g.fillStyle = `rgba(40,52,66,${0.24 * R.rain})`; g.fillRect(0, 0, this.w, this.h); g.strokeStyle = 'rgba(225,236,245,.42)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 130 * R.rain; i++) { const x = Math.random() * this.w, y = Math.random() * this.h; g.moveTo(x, y); g.lineTo(x - 3, y + 13); } g.stroke(); }
    }
    plan(g, c) {                                               // what this driver intends to do over the next few hundred metres
      if (c.pit || c.state !== 'race') return; const t = this.t, Q = c.plan, i0 = this.race.node(c.D) + 1, V = Q.env; let v = c.v; g.lineWidth = 0.55; g.lineCap = 'round';
      for (let q = 0; q < 62; q++) { const a = (i0 + q) & (N - 1), b = (a + 1) & (N - 1), up = Math.sqrt(v * v + 2 * RM.driveAcc(c.cond, v, Q.k[a]) * t.ds * Q.str[a]), n = Math.min(up, V[b]), s = n < v - 0.4 ? '255,70,50' : n > v + 0.12 ? '90,235,120' : '255,220,70'; g.strokeStyle = `rgba(${s},${0.95 * (1 - q / 64)})`; g.beginPath(); g.moveTo(t.x[a] + t.nx[a] * Q.n[a], t.y[a] + t.ny[a] * Q.n[a]); g.lineTo(t.x[b] + t.nx[b] * Q.n[b], t.y[b] + t.ny[b] * Q.n[b]); g.stroke(); v = n; }
      g.lineCap = 'butt';
    }
    fx(g, cars, pos, dt, big, R) {
      if (big && !RM.calm) for (const c of cars) { const p = pos.get(c.id); if (c.v < 8 || c.state !== 'race') continue; if (R.wet > 0.15 && Math.random() < 0.8) this.puffs.push({ x: p.x - Math.cos(p.h) * 3, y: p.y - Math.sin(p.h) * 3, vx: Math.cos(p.h) * c.v * 0.35, vy: Math.sin(p.h) * c.v * 0.35, a: 0, l: 0.7, s: 1.1, c: '225,232,238', o: 0.32 * Math.min(1, R.wet * 2) }); if ((c.slipT > 0 || c.lock > 0) && Math.random() < 0.7) this.puffs.push({ x: p.x, y: p.y, vx: Math.cos(p.h) * 6, vy: Math.sin(p.h) * 6, a: 0, l: 1.1, s: 1.2, c: '240,240,240', o: 0.6 }); }
      if (this.puffs.length > 420) this.puffs.splice(0, this.puffs.length - 420);
      for (const q of this.puffs) { q.a += dt; q.x += q.vx * dt; q.y += q.vy * dt; const u = q.a / q.l; if (u < 1 && big) { g.fillStyle = `rgba(${q.c},${q.o * (1 - u)})`; g.beginPath(); g.arc(q.x, q.y, q.s * (1 + 2.2 * u), 0, TAU); g.fill(); } }
      this.puffs = this.puffs.filter(q => q.a < q.l);
    }
    hit(px, py) { const C = this.cam; let b = null, d = 34; for (const [id, p] of this.pos) { const q = Math.hypot((p.x - C.x) * C.z + this.w / 2 - px, (p.y - C.y) * C.z + this.h / 2 - py); if (q < d) { d = q; b = id; } } return b; }
  }
  RM.View = View;
  const place1 = (t, S, u) => RM.pose(t, S.pD + (S.D - S.pD) * u, S.pn + (S.n - S.pn) * u, S.pp + (S.psi - S.pp) * u);
  function tag(g, s, x, y, back, fore) { g.font = '700 14px "Barlow Condensed", Barlow, sans-serif'; const w = wideAs(g, s) + 10; g.fillStyle = back; g.fillRect(x - w / 2, y - 9, w, 18); g.fillStyle = fore; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + 0.5); }
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.round(clamp(v * (1 + k), 0, 255)); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; }
  function ink(hex) { const n = parseInt(hex.slice(1), 16); return (n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 > 150 ? '#141618' : '#fff'; }
  RM.ink = ink;

  /* Circuit map for cards and the briefing: coloured by braking, cornering and acceleration. */
  RM.mapSVG = function (t, o) {
    o = o || {}; const x0 = Math.min(...t.x), y0 = Math.min(...t.y), W = Math.max(...t.x) - x0, H = Math.max(...t.y) - y0, vw = o.w || 320, vh = o.h || 200, pad = o.pad ?? 14, k = Math.min((vw - 2 * pad) / W, (vh - 2 * pad) / H), ox = (vw - W * k) / 2, oy = (vh - H * k) / 2;
    const P = (x, y) => ((x - x0) * k + ox).toFixed(1) + ' ' + ((y - y0) * k + oy).toFixed(1), l = t.line, V = t.ref.v; let s = '';
    const step = o.full ? 1 : 3; let d = ''; for (let i = 0; i < N; i += step) d += (i ? 'L' : 'M') + P(t.x[i], t.y[i]); d += 'Z';
    s += `<path d="${d}" fill="none" stroke="var(--road)" stroke-width="${o.full ? Math.max(8, t.width * k + 3) : 4.5}" stroke-linejoin="round"/>`;
    if (o.full) {
      const seg = { b: '', a: '', c: '' }; let last = '';
      for (let i = 0; i < N; i++) { const j = (i + 1) % N, ac = (V[j] * V[j] - V[i] * V[i]) / 2 / l.ds[i], c = ac < -5 ? 'b' : ac > 1.5 ? 'a' : 'c'; seg[c] += (c === last ? '' : 'M' + P(l.x[i], l.y[i])) + 'L' + P(l.x[j], l.y[j]); last = c; }
      s += `<path d="${seg.a}" class="ma"/><path d="${seg.c}" class="mc"/><path d="${seg.b}" class="mb"/>`;
      t.drs.forEach(z => { let e = ''; const n = (z.to - z.from + N) % N; for (let q = 0; q <= n; q += 2) { const i = (z.from + q) % N; e += (q ? 'L' : 'M') + P(t.x[i] + t.nx[i] * 9 / k, t.y[i] + t.ny[i] * 9 / k); } s += `<path d="${e}" class="md"/>`; });
      t.corners.forEach(c => { const i = c.apex, q = -c.sign * (17 / k), [x, y] = P(t.x[i] + t.nx[i] * q, t.y[i] + t.ny[i] * q).split(' '); s += `<text x="${x}" y="${+y + 4.5}">${c.no}</text>`; });
    }
    const a = P(t.x[0] - t.nx[0] * 7 / k, t.y[0] - t.ny[0] * 7 / k), b = P(t.x[0] + t.nx[0] * 7 / k, t.y[0] + t.ny[0] * 7 / k);
    return `<svg viewBox="0 0 ${vw} ${vh}" role="img" aria-label="Map of ${t.name}">${s}<path d="M${a}L${b}" stroke="var(--red)" stroke-width="3"/></svg>`;
  };
})(window);
