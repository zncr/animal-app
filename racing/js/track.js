/* Random circuit generator + racing line solver.
 *
 * 1. A random polygon (one long pit straight, then doglegs, esses and hairpin spurs) is grown,
 *    rejecting anything that crosses or runs too close to itself.
 * 2. Corners are rounded with arcs, then smoothed so curvature ramps in like a real corner.
 * 3. The racing line is the path of least curvature inside the track limits, blended with the
 *    shortest path; the blend with the quickest simulated lap wins.
 * 4. The layout is rescaled until the simulated lap hits the target (about 90 s), then laid over hills.
 */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const N = 1024;               // nodes per lap (about 5 m apart)
  const EDGE = 0.85;            // car centre to track limit at the apex: outer tyre just on the kerb
  RM.N = N; RM.EDGE = EDGE;

  RM.rng = function (seed) {    // mulberry32
    let a = seed >>> 0;
    const r = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.state = v => v === undefined ? a : (a = v | 0);          // so that a saved race carries on with the same luck
    r.range = (lo, hi) => lo + (hi - lo) * r();
    r.pick = arr => arr[Math.floor(r() * arr.length)];
    r.gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    return r;
  };

  const STYLES = [
    { key: 'power', label: 'High speed', width: 14, straight: 860, turns: 21, tight: 0.30, fast: 0.45, abrasion: 0.95 },
    { key: 'technical', label: 'Technical', width: 12.5, straight: 700, turns: 26, tight: 0.55, fast: 0.15, abrasion: 1.0 },
    { key: 'flowing', label: 'Fast and flowing', width: 13, straight: 740, turns: 24, tight: 0.2, fast: 0.55, abrasion: 1.12 },
    { key: 'stopgo', label: 'Stop and go', width: 13.5, straight: 800, turns: 23, tight: 0.7, fast: 0.12, abrasion: 0.92 },
    { key: 'classic', label: 'Classic mix', width: 13, straight: 760, turns: 24, tight: 0.4, fast: 0.3, abrasion: 1.04 }
  ];
  const THEMES = ['parkland', 'desert', 'coast', 'autumn', 'highland'];
  const NAMES = {
    parkland: ['Ashcombe Park', 'Marlow Heath', 'Elderfield', 'Thornbury Vale'],
    desert: ['Al Rimal', 'Mesa Roja', 'Qasr Sahra', 'Sandover Flats'],
    coast: ['Porto Velar', 'Cala Serena', 'Baia Azul', 'Saltmere Bay'],
    autumn: ['Rotwald Ring', 'Maple Ridge', 'Kastanienring', 'Hollowood'],
    highland: ['Glen Corrie', 'Monte Alvar', 'Skarholt', 'Highmoor']
  };
  RM.STYLES = STYLES;

  /* ---------- geometry helpers ---------- */
  function segDist(a, b, c, d) {
    const cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    if (cr(a, b, c) * cr(a, b, d) < 0 && cr(c, d, a) * cr(c, d, b) < 0) return 0;
    const pd = (p, u, v) => {
      const dx = v[0] - u[0], dy = v[1] - u[1];
      const t = Math.max(0, Math.min(1, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(p[0] - u[0] - t * dx, p[1] - u[1] - t * dy);
    };
    return Math.min(pd(a, c, d), pd(b, c, d), pd(c, a, b), pd(d, a, b));
  }
  function polyOK(P, sep) {
    const n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n];
      const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]];
      const l1 = Math.hypot(...e1), l2 = Math.hypot(...e2);
      if (l1 < 70) return false;
      if ((e1[0] * e2[0] + e1[1] * e2[1]) / (l1 * l2) < -0.86) return false;   // sharper than ~30 degrees
      if (i > 1 && a[1] < 95) return false;                                    // keep the paddock side clear
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        if (segDist(a, b, P[j], P[(j + 1) % n]) < sep) return false;
      }
    }
    return true;
  }

  function growPolygon(r, st, old) {
    const S = st.straight, rx = r.range(0.75, 1.15) * S, ry = r.range(480, 760);
    // P[0] -> P[1] is the pit straight, along +x. The rest arcs over it, anticlockwise.
    let P = [[-S / 2, 0], [S / 2, 0]];
    const k = 5 + Math.floor(r() * 2);
    for (let i = 0; i < k; i++) {
      const a = Math.PI * (0.06 + 0.88 * (i + r.range(-0.25, 0.25) + 0.5) / k), q = r.range(0.72, 1.12);
      P.push([Math.cos(a) * rx * q, 130 + Math.sin(a) * ry * q]);
    }
    if (!polyOK(P, 75)) return null;
    // One or two deep folds, so the lap doubles back through its own infield.
    const folds = r() < 0.6 ? 2 : 1;
    for (let k = 0, made = 0; k < 60 && made < folds; k++) {
      const i = 1 + Math.floor(r() * (P.length - 1)), a = P[i], b = P[(i + 1) % P.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 260) continue;
      const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]];
      const m = L * r.range(0.35, 0.65), w = r.range(45, 75), d = r.range(260, 620), lean = r.range(-220, 220), fan = r.range(0, 60);
      const at = (t, h) => [a[0] + u[0] * t + v[0] * h, a[1] + u[1] * t + v[1] * h];
      const Q = P.slice(0, i + 1).concat([at(m - w, 0), at(m - w - fan + lean, d), at(m + w + fan + lean, d * r.range(0.8, 1.1)), at(m + w, 0)], P.slice(i + 1));
      if (polyOK(Q, 75)) { P = Q; made++; }
    }
    // A second place to pass: the longest side with a real corner at its end stays straight.
    if (!old) {
      let top = 400; const turn = i => { const m = P.length, a = P[(i + m - 1) % m], b = P[i % m], c = P[(i + 1) % m]; return Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); };
      let k = -1; for (let i = 1; i < P.length - 1; i++) { const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) * (turn(i + 1) > 1.1 ? 1 : 0.6); if (L > top) { top = L; k = i; } }
      if (k < 0) return null; P[k].keep = true; P[k + 1].stop = true;
    }
    let guard = 0;
    while (P.length < st.turns && guard++ < 500) {
      const lens = P.map((p, i) => { const q = P[(i + 1) % P.length]; return i === 0 || p.keep ? 0 : Math.hypot(q[0] - p[0], q[1] - p[1]); });
      let pick = r() * lens.reduce((a, b) => a + b * b, 0), i = 0;
      while (i < lens.length - 1 && (pick -= lens[i] * lens[i]) > 0) i++;
      const L = lens[i]; if (L < 190) continue;
      const a = P[i], b = P[(i + 1) % P.length];
      const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]], s = r() < 0.5 ? 1 : -1;
      const at = (t, h) => [a[0] + u[0] * t + v[0] * h * s, a[1] + u[1] * t + v[1] * h * s];
      const kind = r(); let add;
      if (kind < 0.36) add = [at(L * r.range(0.35, 0.65), L * r.range(0.14, 0.36))];
      else if (kind < 0.72 || L < 330) {                       // esses / chicane
        const m = L * r.range(0.4, 0.6), g = Math.min(L * 0.22, r.range(60, 130)), h = r.range(28, 75);
        add = [at(m - g, h), at(m + g, -h)];
      } else {                                                 // spur ending in a hairpin or a pair of tight corners
        const m = L * r.range(0.35, 0.65), w = r.range(80, 125), d = r.range(150, 330), lean = r.range(-60, 60);
        add = r() < 0.5 ? [at(m - w / 2, 0), at(m + lean, d), at(m + w * 1.1, r.range(0, 30))]
                        : [at(m - w / 2, 0), at(m - w / 2 + lean, d), at(m + w / 2 + lean, d), at(m + w / 2, 0)];
      }
      const Q = P.slice(0, i + 1).concat(add, P.slice(i + 1));
      if (polyOK(Q, 75)) P = Q;
    }
    return P.length >= st.turns ? P : null;
  }

  function assignRadii(P, r, st, old) {
    return P.map((p, i) => {
      if (!old && (i === 1 || p.stop)) return r.range(18, 32);  // the two best places to pass end in a slow corner
      if (i < 2) return r.range(24, 60);                       // heavy stop at each end of the pit straight
      const q = r();
      return q < st.tight ? r.range(17, 42) : q < 1 - st.fast ? r.range(45, 110) : r.range(120, 300);
    });
  }

  // Polygon + radii -> dense polyline of straights and arcs, starting at the start line.
  function roundCorners(P, R, f) {
    const n = P.length, pts = [];
    const Q = P.map(p => [p[0] * f, p[1] * f]);
    const len = Q.map((p, i) => Math.hypot(Q[(i + 1) % n][0] - p[0], Q[(i + 1) % n][1] - p[1]));
    const arcs = Q.map((p, i) => {
      const a = Q[(i + n - 1) % n], b = Q[(i + 1) % n], la = len[(i + n - 1) % n], lb = len[i];
      const u = [(p[0] - a[0]) / la, (p[1] - a[1]) / la], w = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
      const turn = Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]);
      const tn = Math.tan(Math.abs(turn) / 2) || 1e-6;
      const t = Math.min(R[i] * tn, 0.47 * Math.min(la, lb));
      return { p, u, w, turn, t, r: t / tn };
    });
    if (arcs.some(a => a.r < 15.5)) return null;
    const straight0 = arcs[0].t, straight1 = len[0] - arcs[1].t;
    const startX = straight0 + (straight1 - straight0) * 0.5;
    const line = (a, b) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / 2));
      for (let j = 0; j < k; j++) pts.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
    };
    const arc = c => {
      const a0 = [c.p[0] - c.u[0] * c.t, c.p[1] - c.u[1] * c.t], sg = Math.sign(c.turn) || 1;
      const o = [a0[0] - c.u[1] * c.r * sg, a0[1] + c.u[0] * c.r * sg];
      const k = Math.max(2, Math.ceil(Math.abs(c.turn) * c.r / 2)), th = Math.atan2(a0[1] - o[1], a0[0] - o[0]);
      for (let j = 0; j < k; j++) pts.push([o[0] + c.r * Math.cos(th + c.turn * j / k), o[1] + c.r * Math.sin(th + c.turn * j / k)]);
    };
    const start = [Q[0][0] + arcs[0].w[0] * startX, Q[0][1] + arcs[0].w[1] * startX];
    const end = c => [c.p[0] + c.w[0] * c.t, c.p[1] + c.w[1] * c.t], beg = c => [c.p[0] - c.u[0] * c.t, c.p[1] - c.u[1] * c.t];
    line(start, beg(arcs[1]));
    for (let i = 1; i < n; i++) { arc(arcs[i]); line(end(arcs[i]), beg(arcs[(i + 1) % n])); }
    arc(arcs[0]); line(end(arcs[0]), start);
    return { pts, straight: straight1 - straight0 };
  }

  function resample(pts, n) {
    const m = pts.length, cum = [0];
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % m]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const L = cum[m], x = new Float64Array(n), y = new Float64Array(n);
    for (let i = 0, j = 0; i < n; i++) {
      const s = L * i / n; while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1), a = pts[j], b = pts[(j + 1) % m];
      x[i] = a[0] + (b[0] - a[0]) * t; y[i] = a[1] + (b[1] - a[1]) * t;
    }
    return { x, y, L };
  }
  function smooth(a, times) {
    const n = a.length; let s = Float64Array.from(a);
    for (let k = 0; k < times; k++) { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = (s[(i + n - 1) % n] + 2 * s[i] + s[(i + 1) % n]) / 4; s = o; }
    return s;
  }
  function curvature(x, y) {
    const n = x.length, k = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const ax = x[i] - x[a], ay = y[i] - y[a], bx = x[b] - x[i], by = y[b] - y[i];
      k[i] = 2 * (ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) * Math.hypot(ax + bx, ay + by));
    }
    return k;
  }

  /* ---------- racing line ----------
   * Minimise sum |p[i-1]-2p[i]+p[i+1]|^2 + lam*sum |p[i+1]-p[i]|^2 with p = centre + n*normal,
   * lo <= n <= hi. Each node has a closed-form best n given its neighbours; sweep coarse to fine. */
  function solveLine(t, lo, hi, lam) {
    const n = new Float64Array(N), A = lo.length ? lo : new Float64Array(N).fill(lo), B = hi.length ? hi : new Float64Array(N).fill(hi), X = t.x, Y = t.y, U = t.nx, V = t.ny;      // the limits may differ from place to place
    for (let i = 0; i < N; i++) n[i] = (A[i] + B[i]) / 2;
    for (const h of [16, 8, 4, 2, 1]) {
      // In terms of the offsets alone, the best n of a node is a fixed number plus a fixed share of each of its four neighbours. Working those out first makes a sweep three times as quick.
      const m = N / h, l = lam * h * h / 256, den = 6 + 2 * l, w = 1.55, g = (4 + l) / den * w, f = w / den, sweeps = h === 1 ? 160 : 260, S = new Float64Array(m + 4), K = new Float64Array(m * 7);
      for (let q = 0, z = 0; q < m; q++, z += 7) {
        const i = q * h, a = (i - 2 * h) & (N - 1), b = (i - h) & (N - 1), c = (i + h) & (N - 1), d = (i + 2 * h) & (N - 1), u = U[i], v = V[i];
        K[z] = ((g * (X[b] + X[c]) - f * (X[a] + X[d])) - w * X[i]) * u + ((g * (Y[b] + Y[c]) - f * (Y[a] + Y[d])) - w * Y[i]) * v;
        K[z + 1] = -f * (U[a] * u + V[a] * v); K[z + 2] = g * (U[b] * u + V[b] * v); K[z + 3] = g * (U[c] * u + V[c] * v); K[z + 4] = -f * (U[d] * u + V[d] * v); K[z + 5] = A[i]; K[z + 6] = B[i]; S[q + 2] = n[i];
      }
      for (let k = 0; k < sweeps; k++) {                       // S holds the offsets with two spare places at each end, so that the lap joins up
        let p = S[0] = S[m], r = S[1] = S[m + 1], here = S[2], next = S[3]; S[m + 2] = here; S[m + 3] = next;
        for (let q = 0, z = 0; q < m; q++, z += 7) {
          if (q === m - 2) S[m + 2] = S[2]; else if (q === m - 1) S[m + 3] = S[3];
          const after = S[q + 4]; let v = K[z] + K[z + 1] * p + K[z + 3] * next + K[z + 4] * after - 0.55 * here + K[z + 2] * r; v = v < K[z + 5] ? K[z + 5] : v > K[z + 6] ? K[z + 6] : v;
          S[q + 2] = v; p = r; r = v; here = next; next = after;
        }
      }
      for (let q = 0; q < m; q++) n[q * h] = S[q + 2];
      if (h > 1) for (let i = 0; i < N; i += h) n[i + h / 2] = (n[i] + n[(i + h) % N]) / 2;
    }
    return finishLine(t, n);
  }
  function finishLine(t, n) {
    const x = new Float64Array(N), y = new Float64Array(N), ds = new Float64Array(N);
    for (let i = 0; i < N; i++) { x[i] = t.x[i] + n[i] * t.nx[i]; y[i] = t.y[i] + n[i] * t.ny[i]; }
    let L = 0;
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; ds[i] = Math.hypot(x[j] - x[i], y[j] - y[i]); L += ds[i]; }
    return { n, x, y, ds, L, k: smooth(curvature(x, y), 1), kv: t.kv, sl: t.sl };
  }

  function buildCentre(P, R, f, width) {
    const rc = roundCorners(P, R, f); if (!rc) return null;
    let c = resample(rc.pts, N);
    const passes = Math.round(2 * Math.pow(9 / (c.L / N), 2));        // ~9 m gaussian: clothoid-like entries
    const xs = smooth(c.x, passes), ys = smooth(c.y, passes);
    c = resample(Array.from(xs, (v, i) => [v, ys[i]]), N);
    const t = { x: c.x, y: c.y, L: c.L, ds: c.L / N, width, straight: rc.straight, nx: new Float64Array(N), ny: new Float64Array(N) };
    for (let i = 0; i < N; i++) {
      const a = (i + N - 1) % N, b = (i + 1) % N, dx = t.x[b] - t.x[a], dy = t.y[b] - t.y[a], l = Math.hypot(dx, dy);
      t.nx[i] = -dy / l; t.ny[i] = dx / l;                            // n > 0 is left of travel
    }
    t.k = smooth(curvature(t.x, t.y), 2);
    t.z = new Float64Array(N); t.kv = new Float64Array(N); t.sl = new Float64Array(N);
    return t;
  }
  /* The road is up to 3.4 m wider where cars brake hardest, so there is room to go in side by side.
   * t.half is half the width of the road at each node and t.lim is how far out a car's centre may go. */
  function widen(t, old) {
    const w = t.width / 2, X = new Float64Array(N); t.half = new Float64Array(N).fill(w); t.lim = new Float64Array(N).fill(w - EDGE); t.minus = t.lim.map(v => -v); if (old) return;
    const v = RM.lapSim(t, finishLine(t, X), RM.refCar()).v, clear = Math.min(t.straight / 2, 235) + 130, W = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      if (!(v[i] >= v[(i + N - 1) % N] && v[i] > v[(i + 1) % N])) continue; let e = i; while (v[(e + 1) % N] < v[e % N] && e - i < 90) e++; const drop = v[i] - v[e % N]; if (drop < 20) continue;
      for (let q = i - Math.round(70 / t.ds); q <= e + Math.round(12 / t.ds); q++) { const j = (q + N) % N, x = j * t.ds > t.L / 2 ? t.L - j * t.ds : j * t.ds; if (x > clear) W[j] = Math.max(W[j], 1.7 * Math.min(1, 0.35 + drop / 60)); }
    }
    const s = smooth(W, Math.round(2 * Math.pow(16 / t.ds, 2))); for (let i = 0; i < N; i++) { t.half[i] = w + s[i]; t.lim[i] = w + s[i] - EDGE; t.minus[i] = -t.lim[i]; }
  }
  // Long straights that end in heavy braking.
  function places(t, v, corners) { let k = 0; corners.forEach((c, j) => { const b = corners[(j + corners.length - 1) % corners.length], len = ((c.from - b.to + N) % N) * t.ds; let lo = 1e9, hi = 0; for (let i = c.from; i <= c.to; i++) lo = Math.min(lo, v[i]); for (let q = 0; q < len / t.ds; q++) hi = Math.max(hi, v[(c.from - q + N) % N]); if (len > 310 && hi - lo > 30) k++; }); return k; }
  function clear(t) {                                                 // no two parts of the lap too close
    const gap = Math.ceil(130 / t.ds);
    for (let i = 0; i < N; i += 3) for (let j = i + gap; j < N; j += 3) {
      if (N - (j - i) < gap) break;
      if (Math.hypot(t.x[i] - t.x[j], t.y[i] - t.y[j]) < 40) return false;
    }
    return true;
  }
  function findCorners(t) {
    const out = [], on = i => Math.abs(t.k[i]) > 1 / 280; let i = 0;
    while (i < N) {
      if (!on(i)) { i++; continue; }
      const sg = Math.sign(t.k[i]), s = i; let ang = 0, best = i;
      while (i < N && on(i) && Math.sign(t.k[i]) === sg) { ang += t.k[i] * t.ds; if (Math.abs(t.k[i]) > Math.abs(t.k[best])) best = i; i++; }
      if (Math.abs(ang) > 0.24) out.push({ from: s, to: i - 1, apex: best, sign: sg, angle: Math.abs(ang), radius: 1 / Math.abs(t.k[best]) });
    }
    out.forEach((c, j) => { c.no = j + 1; });
    return out;
  }

  RM.makeTrack = (seed, opts) => RM.inOneGo(RM.trackSteps(seed, opts));
  // The same in small pieces, so that a page can carry on in between.
  RM.trackSteps = function* (seed, opts) {
    opts = opts || {};
    const r = RM.rng(seed), st = STYLES[(opts.style ?? Math.floor(r() * STYLES.length)) % STYLES.length];
    const theme = opts.theme || r.pick(THEMES), target = r.range(88, 93);
    const width = st.width, old = !!opts.old;                        // old: a circuit exactly as first drawn, for seasons that began on it
    for (let tries = 0; tries < 400; tries++) {
      const P = growPolygon(r, st, old); if (!P) continue;
      const R = assignRadii(P, r, st, old);
      let f = 1, t, v, lap = 0, gain = 0.89;                             // gain: practised lap / least-curvature lap
      for (let k = 0; k < 9; k++) {
        t = buildCentre(P, R, f, width); if (!t) break;
        widen(t, old); const l = solveLine(t, t.minus, t.lim, 1), raw = RM.lapSim(t, l, RM.refCar()).time; lap = raw * gain;
        if (Math.abs(lap - target) < 0.5) {
          const p = yield* RM.practising(t, l.n, RM.refCar(), { rounds: 5 }), real = p.time; v = p.v;
          lap = real; if (Math.abs(real - target) < 0.9) break;
          gain = real / raw;
        }
        f *= Math.pow(target / lap, 1.35); yield;
      }
      if (!t || Math.abs(lap - target) > 1 || t.straight < 620 || !clear(t)) continue;
      const corners = findCorners(t);
      if (corners.length < 17 || corners.length > 27) continue;
      if (!old && v && places(t, v, corners) < 2) continue;
      if (r() < 0.5) {                                                // mirror half of them
        for (let i = 0; i < N; i++) { t.y[i] *= -1; const a = t.nx[i]; t.nx[i] = -a; t.k[i] *= -1; }
        corners.forEach(c => { c.sign *= -1; }); t.pitSign = 1;
      } else t.pitSign = -1;
      const rot = r.range(-0.5, 0.5), c = Math.cos(rot), s = Math.sin(rot);
      for (let i = 0; i < N; i++) {
        [t.x[i], t.y[i]] = [t.x[i] * c - t.y[i] * s, t.x[i] * s + t.y[i] * c];
        [t.nx[i], t.ny[i]] = [t.nx[i] * c - t.ny[i] * s, t.nx[i] * s + t.ny[i] * c];
      }
      hills(t, seed, theme); yield* finalise(t, corners, st, r, old);
      Object.assign(t, { seed, theme, style: st, name: opts.name || r.pick(NAMES[theme]) });
      return t;
    }
    throw new Error('No valid layout for seed ' + seed);
  };

  /* Hills. The land is a few broad waves of height; the road follows it, smoothed the way road builders
   * smooth it, level past the pits, and never steeper than 8% or sharper over a crest than cars can take. */
  const RELIEF = { parkland: 24, desert: 16, coast: 26, autumn: 36, highland: 52 };
  function hills(t, seed, theme) {
    const r = RM.rng(seed ^ 0x2f6e2b1), W = Array.from({ length: 6 }, (_, i) => { const a = r() * Math.PI * 2, l = r.range(700, 1100) / (1 + i * 0.35); return { x: Math.cos(a) * 2 * Math.PI / l, y: Math.sin(a) * 2 * Math.PI / l, p: r() * 6.283, h: r.range(0.6, 1) / (1 + i * 0.5) }; });
    const raw = (x, y) => { let s = 0; for (const w of W) s += w.h * Math.sin(x * w.x + y * w.y + w.p); return s; };
    let h = Float64Array.from(t.x, (x, i) => raw(x, t.y[i])); h = smooth(h, Math.round(2 * Math.pow(60 / t.ds, 2)));
    const lift = RELIEF[theme] * r.range(0.8, 1.2) / (Math.max(...h) - Math.min(...h)), half = Math.min(t.straight / 2, 235) + 40;
    let g = new Float64Array(N); const flat = new Float64Array(N);
    for (let i = 0; i < N; i++) { const x = Math.min(i, N - i) * t.ds, u = Math.max(0, Math.min(1, (x - half) / 160)); flat[i] = u * u * (3 - 2 * u); g[i] = (h[(i + 1) % N] - h[(i + N - 1) % N]) / (2 * t.ds) * lift * flat[i]; }
    const off = g.reduce((a, b) => a + b) / flat.reduce((a, b) => a + b); for (let i = 0; i < N; i++) g[i] -= off * flat[i];
    const bend = v => v.map((_, i) => (v[(i + 1) % N] - v[(i + N - 1) % N]) / (2 * t.ds)), top = v => v.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
    const k = Math.min(1, 0.08 / top(g), 1 / 900 / top(bend(g))); t.sl = g.map(v => v * k); t.kv = bend(t.sl);
    let z = 0; for (let i = 0; i < N; i++) { t.z[i] = z; z += t.sl[i] * t.ds; }
    const lo = Math.min(...t.z); t.z = t.z.map(v => v - lo); t.climb = Math.max(...t.z); t.land = (x, y) => raw(x, y) * lift * k;
  }

  function* finalise(t, corners, st, r, old) {
    // how fast the road itself turns between nodes, for cars steering relative to it
    t.kr = new Float64Array(N); for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = Math.atan2(t.nx[i] * t.ny[j] - t.ny[i] * t.nx[j], t.nx[i] * t.nx[j] + t.ny[i] * t.ny[j]); t.kr[i] += a / t.ds / 2; t.kr[j] += a / t.ds / 2; }
    t.corners = corners; t.abrasion = st.abrasion * r.range(0.95, 1.06);
    const ref = RM.refCar(); let best = null;
    for (const lam of [0.3, 1, 2.5, 5]) {
      const l = solveLine(t, t.minus, t.lim, lam), q = RM.lapSim(t, l, ref);
      if (!best || q.time < best.q.time) best = { l, q }; yield;
    }
    t.curveTime = best.q.time; t.seedLine = best.l;                   // least-curvature line, before anyone practises
    const l = yield* RM.practising(t, best.l.n, ref, { rounds: 5 }); best = { l, q: RM.lapSim(t, l, ref) };
    t.line = best.l; t.ref = best.q; t.centreTime = RM.lapSim(t, finishLine(t, new Float64Array(N)), ref).time;
    t.lapTime = best.q.time;
    // which tyre this circuit works hardest: share of the wear on each corner of the car, 1 is average
    { const V = best.q.v, W = [0, 0, 0, 0], s = [0, 0, 0, 0]; for (let i = 0; i < N; i++) { const j = (i + 1) % N, d = best.l.ds[i], ax = (V[j] * V[j] - V[i] * V[i]) / (2 * d), ay = V[i] * V[i] * best.l.k[i], w = RM.wearRate(V[i], ay, ax) * d / V[i]; RM.tyreShare(ay, ax, s); for (let q = 0; q < 4; q++) W[q] += w * s[q]; } const m = W.reduce((a, b) => a + b) / 4; t.load = W.map(v => v / m); t.skew = 0.6 + 0.4 * Math.max(...t.load); }
    corners.forEach(c => {
      let v = 1e9; for (let i = c.from; i <= c.to; i++) v = Math.min(v, best.q.v[i]);
      c.speed = v;
    });
    // next-corner lookup
    t.nextCorner = new Int16Array(N);
    for (let i = 0; i < N; i++) { let j = corners.findIndex(c => c.to >= i); t.nextCorner[i] = j < 0 ? 0 : j; }
    // pit lane, measured in metres from the start line
    const half = Math.min(t.straight / 2, 235);
    t.pit = { a: -half * 0.94, b: half * 0.94, blend: 85, lane: t.pitSign * (t.width / 2 + 13), box: t.pitSign * (t.width / 2 + 17.5), limit: 80 / 3.6 };
    t.pit.boxX = i => -90 + i * 20;
    const P = t.pit, v = (P.b - P.a) / P.limit; let race = 0;
    for (let i = 0; i < N; i++) { const x = i * t.ds > t.L / 2 ? i * t.ds - t.L : i * t.ds; if (x > P.a && x < P.b) race += best.l.ds[i] / best.q.v[i]; }
    P.loss = v - race + 3.6;                                          // + slowing, stopping and pulling away
    // DRS zones: the longest gaps between corners, from shortly after the exit to the braking point
    const gaps = corners.map((c, i) => { const d = corners[(i + 1) % corners.length]; return { from: c.to, len: (d.from - c.to + N) % N }; })
      .sort((a, b) => b.len - a.len), long = gaps.filter(g => g.len * t.ds > 330).slice(0, 3), few = !old && (long.length < 3 || st.key === 'technical');
    // Where passing is hard there are up to four zones, on shorter straights and starting sooner.
    t.drs = (few ? gaps.filter(g => g.len * t.ds > 200).slice(0, 4) : long).map(g => ({ from: (g.from + Math.round((few ? 30 : 60) / t.ds)) % N, to: (g.from + g.len) % N }));
    t.inDrs = new Int8Array(N).fill(-1);
    t.drs.forEach((z, q) => { for (let i = z.from; i !== z.to; i = (i + 1) % N) t.inDrs[i] = q; });
    // strategy coefficients, measured by re-running the lap simulation
    const alt = (g, m) => RM.lapSim(t, best.l, Object.assign({}, ref, { grip: ref.grip * g, mass: ref.mass + m })).time;
    t.burnLap = 6.8 * Math.sqrt(best.q.fuel / 5.3); t.fuelScale = t.burnLap / best.q.fuel;   // evens out thirst between circuits
    t.kFuel = (alt(1, 40) - best.q.time) / 40;
    t.kGrip = Math.log(alt(0.9, 0) / best.q.time) / -Math.log(0.9);
  }
})(typeof window !== 'undefined' ? window : globalThis);
