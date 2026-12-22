/* How a driver decides where to put the car.
 *
 * RM.practice  - before the race every driver works out a personal line for the whole lap by trying
 *                small changes and keeping those that lower the simulated lap time in that car.
 *                Late apexes, wide entries and early throttle come out of this; nothing is scripted.
 * RM.Planner   - during the race each car re-plans the next ~390 m from where it actually is, inside
 *                whatever corridor the cars around it leave free, then works out its own braking
 *                points and speeds for that path with its current grip, fuel and power.
 */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const N = RM.N, M = N - 1, VCAP = 112, RCH = 0.85;

  const kink = (x, y, a, i, b) => {
    const ax = x[i] - x[a], ay = y[i] - y[a], bx = x[b] - x[i], by = y[b] - y[i], cx = ax + bx, cy = ay + by;
    return 2 * (ax * by - ay * bx) / Math.sqrt((ax * ax + ay * ay) * (bx * bx + by * by) * (cx * cx + cy * cy));
  };

  RM.practice = function (t, n0, car, opts) {
    const o = Object.assign({ rounds: 5, shy: 0 }, opts), lim = t.lim.map(v => v - o.shy);      // shy: how far this driver stays from the edge of the road
    const n = Float64Array.from(n0), x = new Float64Array(N), y = new Float64Array(N), k = new Float64Array(N), ds = new Float64Array(N);
    const E = new Float64Array(N), F = new Float64Array(N), C = new Float64Array(N), V = t.kv, Z = t.sl;
    const put = i => { x[i] = t.x[i] + n[i] * t.nx[i]; y[i] = t.y[i] + n[i] * t.ny[i]; };
    const geo = i => { const b = (i + 1) & M; k[i] = kink(x, y, (i - 1) & M, i, b); ds[i] = Math.hypot(x[b] - x[i], y[b] - y[i]); };
    const back = i => { const j = (i + 1) & M; if (C[i] <= E[j]) return C[i]; const w = Math.sqrt(E[j] * E[j] + 2 * RM.brakeAcc(car, E[j], k[j], V[j], Z[j]) * ds[i]); return w < C[i] ? w : C[i]; };
    const fwd = i => { const w = Math.sqrt(Math.max(9, F[i] * F[i] + 2 * RM.driveAcc(car, F[i], k[i], null, V[i], Z[i]) * ds[i])), j = (i + 1) & M; return w < E[j] ? w : E[j]; };
    // time over one step, plus a small charge for snapping the steering from one lock to the other
    const cost = i => { const j = (i + 1) & M, v = (F[i] + F[j]) / 2, jerk = v * v * (k[j] - k[i]) / 25; return ds[i] / v + jerk * jerk * 0.06; };
    const full = () => {
      for (let i = 0; i < N; i++) put(i);
      for (let i = 0; i < N; i++) geo(i);
      for (let i = 0; i < N; i++) { C[i] = RM.cornerSpeed(car, k[i], V[i]); E[i] = C[i]; }
      for (let q = 2 * N - 1; q >= 0; q--) E[q & M] = back(q & M);
      F.set(E); for (let q = 0; q < 2 * N; q++) F[(q + 1) & M] = fwd(q & M);
      let s = 0; for (let i = 0; i < N; i++) s += cost(i); return s;
    };
    let total = full();
    const save = [n, x, y, k, ds, E, F, C].map(a => [a, new Float64Array(N)]);
    const step = {};
    /* Try moving a bump of half-width h centred on node i by d metres. Only the affected stretch is
     * re-simulated: back to where braking is unchanged, forward to where speed has converged. */
    const attempt = (i, h, d) => {
      const a = i - h, b = i + h; let lo = a - 1, hi = b + 1;
      const keep = (q) => { q &= M; for (const [src, dst] of save) dst[q] = src[q]; };
      const undo = () => { for (let q = lo - 1; q <= hi + 1; q++) { const j = q & M; for (const [src, dst] of save) src[j] = dst[j]; } };
      for (let q = lo - 1; q <= hi + 1; q++) keep(q);
      let old = 0, now = 0, moved = false;
      for (let q = a + 1; q < b; q++) { const j = q & M, c = Math.cos((q - i) / h * Math.PI / 2), v = Math.max(-lim[j], Math.min(lim[j], n[j] + d * c * c)); if (v !== n[j]) { n[j] = v; put(j); moved = true; } }
      if (!moved) return 0;
      for (let q = a - 1; q <= b; q++) { const j = q & M; geo(j); C[j] = RM.cornerSpeed(car, k[j], V[j]); }
      for (let q = b; ; q--) {
        const j = q & M; if (q < lo) { lo = q; keep(q - 1); }
        const e = back(j), same = q < a - 1 && Math.abs(e - E[j]) < 1e-6; E[j] = e; if (same || b - q > 300) break;
      }
      for (let q = lo; ; q++) {
        const j = (q + 1) & M; if (q + 1 > hi) { hi = q + 1; keep(q + 2); }
        const f = fwd(q & M), same = q > b && Math.abs(f - F[j]) < 1e-5; F[j] = f; if (same || q - lo > 700) break;
      }
      for (let q = lo; q < hi; q++) now += cost(q & M);
      const Fs = save[6][1], ks = save[3][1], dss = save[4][1];
      for (let q = lo; q < hi; q++) { const u = q & M, w = (q + 1) & M, v = (Fs[u] + Fs[w]) / 2, jerk = v * v * (ks[w] - ks[u]) / 25; old += dss[u] / v + jerk * jerk * 0.06; }
      if (now < old - 1e-6) return old - now;
      undo(); return 0;
    };
    const run = round => {
      for (const h of o.bumps || [18, 10, 6, 4]) {
        const gap = Math.max(2, h >> 1);
        for (let i = (round * 3) % gap; i < N; i += gap) {
          const id = h * 4096 + i; let d = step[id] ?? (step[id] = h > 10 ? 1.2 : 0.5);
          let g = attempt(i, h, d); if (!g) { d = -d; g = attempt(i, h, d); }
          if (g) { total -= g; let z = 0; while (z++ < 4 && (g = attempt(i, h, d))) total -= g; step[id] = d * 1.25; } else step[id] = d * 0.45;
        }
      }
      total = full();
    };
    const out = () => {
      let time = 0; for (let i = 0; i < N; i++) time += ds[i] / ((F[i] + F[(i + 1) & M]) / 2);
      return { n, x, y, k, ds, kv: V, sl: Z, v: F, env: E, time, L: ds.reduce((p, q) => p + q, 0) };
    };
    for (let q = 0; q < o.rounds; q++) run(q);
    return out();
  };

  /* ---------- live planning ---------- */
  const H = RM.H = 80;                                        // nodes looked ahead
  const d0 = new Float64Array(H + 4), d1 = new Float64Array(H + 4), d2 = new Float64Array(H + 4), rhs = new Float64Array(H + 4);
  const e0 = new Float64Array(H + 4), e1 = new Float64Array(H + 4), e2 = new Float64Array(H + 4), rr = new Float64Array(H + 4);

  class Planner {
    constructor(t, home) {                                    // home: this driver's own line from practice
      this.t = t; this.home = home;
      this.n = Float64Array.from(home.n); this.k = Float64Array.from(home.k); this.str = Float64Array.from(home.ds, d => d / t.ds);
      this.env = Float64Array.from(home.env); this.at = new Float64Array(N);
      this.lo = new Float64Array(H + 4); this.hi = new Float64Array(H + 4); this.tmp = new Float64Array(H + 4);
      this.hx = new Float64Array(N); this.hy = new Float64Array(N);     // bending of the home line
      for (let i = 0; i < N; i++) { const a = (i - 1) & M, b = (i + 1) & M; this.hx[i] = home.x[a] - 2 * home.x[i] + home.x[b]; this.hy[i] = home.y[a] - 2 * home.y[i] + home.y[b]; }
    }
    open(i0) { const W = this.t.lim; for (let q = 0; q < H + 4; q++) { const w = W[(i0 + q) & M]; this.lo[q] = -w; this.hi[q] = w; } }

    /* Smoothest path from the car's current position and direction, inside lo..hi, that rejoins the
     * home line. Minimises bending relative to the home line (or absolute bending when squeezed)
     * by solving a five-diagonal system, adding stiff springs wherever a limit is broken. */
    // the driver's own line, unchanged
    straight(i0) { const o = new Float64Array(H + 4); for (let q = 0; q < H + 4; q++) o[q] = this.home.n[(i0 + q) & M]; return o; }

    solve(i0, v, out, m1, n0, n1) {
      const t = this.t, h = this.home.n, lo = this.lo, hi = this.hi, reach = Math.max(15, Math.min(RCH * 85, v * RCH)) / t.ds;
      const mu = 1 / (reach * reach * reach * reach);
      let beta = 1;
      for (let q = 3; q < 50; q++) { const j = (i0 + q) & M; if (h[j] < lo[q] - 0.3 || h[j] > hi[q] + 0.3) { beta = 0.25; break; } }
      out[0] = n0; out[1] = n1;                                // where the car is and where it points
      d0.fill(0); d1.fill(0); d2.fill(0); rhs.fill(0);
      // unknowns are q = 2..H-1; q < 2 and q >= H are fixed
      const fixed = q => q < 2 ? (q < 0 ? m1 : out[q]) : q >= H ? h[(i0 + q) & M] : null;
      for (let c = 1; c <= H; c++) {
        const j = (i0 + c) & M, a = (j - 1) & M, b = (j + 1) & M;
        let rx = t.x[a] - 2 * t.x[j] + t.x[b] - beta * this.hx[j], ry = t.y[a] - 2 * t.y[j] + t.y[b] - beta * this.hy[j];
        const gx = [t.nx[a], -2 * t.nx[j], t.nx[b]], gy = [t.ny[a], -2 * t.ny[j], t.ny[b]];
        for (let u = 0; u < 3; u++) { const f = fixed(c - 1 + u); if (f !== null) { rx += f * gx[u]; ry += f * gy[u]; } }
        for (let u = 0; u < 3; u++) {
          const p = c - 1 + u; if (p < 2 || p >= H) continue;
          rhs[p] -= rx * gx[u] + ry * gy[u]; d0[p] += gx[u] * gx[u] + gy[u] * gy[u];
          if (u < 2 && p + 1 < H) d1[p] += gx[u] * gx[u + 1] + gy[u] * gy[u + 1];
          if (u < 1 && p + 2 < H) d2[p] += gx[u] * gx[u + 2] + gy[u] * gy[u + 2];
        }
      }
      for (let p = 2; p < H; p++) { const w = mu * (beta < 1 ? 0.15 : 1); d0[p] += w; rhs[p] += w * h[(i0 + p) & M]; }
      const act = this.act || (this.act = new Int8Array(H + 4)); act.fill(0);
      for (let it = 0; it < 7; it++) {
        const W = 0.6;
        for (let p = 2; p < H; p++) {
          e0[p] = d0[p]; rr[p] = rhs[p]; if (act[p]) { e0[p] += W; rr[p] += W * (act[p] > 0 ? hi[p] : lo[p]); }
          e1[p] = d1[p]; e2[p] = d2[p];
        }
        for (let p = 2; p < H; p++) {                          // LDL' factorisation of the band matrix
          const a = e1[p], b = e2[p], D = e0[p], u = a / D, w = b / D;
          if (p + 1 < H) { e0[p + 1] -= a * u; rr[p + 1] -= u * rr[p]; if (p + 2 < H) { e1[p + 1] -= b * u; e0[p + 2] -= b * w; rr[p + 2] -= w * rr[p]; } }
          e1[p] = u; e2[p] = w; rr[p] /= D;
        }
        for (let p = H - 1; p >= 2; p--) out[p] = rr[p] - (p + 1 < H ? e1[p] * out[p + 1] : 0) - (p + 2 < H ? e2[p] * out[p + 2] : 0);
        let ch = 0;
        for (let p = 2; p < H; p++) { const a = out[p] > hi[p] + 0.02 ? 1 : out[p] < lo[p] - 0.02 ? -1 : act[p] && Math.abs(out[p] - (act[p] > 0 ? hi[p] : lo[p])) < 0.02 ? act[p] : 0; if (a !== act[p]) { act[p] = a; ch = 1; } }
        if (!ch) break;
      }
      for (let p = 2; p < H; p++) { const L = Math.max(t.lim[(i0 + p) & M] + 0.25, Math.abs(n0) - 0.02 * p * p); if (out[p] > L) out[p] = L; else if (out[p] < -L) out[p] = -L; }
      return out;
    }

    /* Speeds along a candidate path: corner limits, braking pass, then drive forward from speed v.
     * Returns arrival times at each node; `write` stores the result as the car's plan. */
    pace(i0, path, cond, v, now, write) {
      const t = this.t, h = this.home.n, X = this.X || (this.X = new Float64Array(H + 4)), Y = this.Y || (this.Y = new Float64Array(H + 4));
      const K = this.K || (this.K = new Float64Array(H + 4)), S = this.S || (this.S = new Float64Array(H + 4)), E = this.E || (this.E = new Float64Array(H + 4)), T = this.T || (this.T = new Float64Array(H + 4)), V = this.V || (this.V = new Float64Array(H + 4));
      for (let q = 0; q < H; q++) { const j = (i0 + q) & M; X[q] = t.x[j] + path[q] * t.nx[j]; Y[q] = t.y[j] + path[q] * t.ny[j]; }
      for (let q = 0; q < H - 1; q++) S[q] = Math.hypot(X[q + 1] - X[q], Y[q + 1] - Y[q]); S[H - 1] = t.ds;
      for (let q = 1; q < H - 1; q++) K[q] = kink(X, Y, q - 1, q, q + 1); K[0] = K[1]; K[H - 1] = this.home.k[(i0 + H - 1) & M];
      const g = cond.grip, loose = cond.loose, plan = g * 0.982;                     // drivers aim just inside the limit, so there is something left to correct with
      for (let q = H - 1; q >= 0; q--) {
        const off = Math.abs(path[q] - h[(i0 + q) & M]); cond.grip = plan * (1 - (loose ? 0.004 + 0.016 * loose[((i0 + q) & M) >> 3] : 0.010) * Math.min(1, off / 3.5));     // less grip off line, and less still where loose rubber has gathered
        const ks = q > 0 && q < H - 1 ? (K[q - 1] + 2 * K[q] + K[q + 1]) / 4 : K[q];
        const j = (i0 + q) & M, j1 = (j + 1) & M; let c = RM.cornerSpeed(cond, ks, t.kv[j]);
        if (q === H - 1) c = Math.min(c, this.home.env[(i0 + q) & M]);
        else if (c > E[q + 1]) c = Math.min(c, Math.sqrt(E[q + 1] * E[q + 1] + 2 * RM.brakeAcc(cond, E[q + 1], K[q + 1], t.kv[j1], t.sl[j1]) * S[q]));
        E[q] = c;
      }
      cond.grip = g;
      T[0] = now; V[0] = Math.max(4, v);
      for (let q = 0; q < H - 1; q++) {
        const w = Math.sqrt(Math.max(16, V[q] * V[q] + 2 * RM.driveAcc(cond, V[q], K[q], null, t.kv[(i0 + q) & M], t.sl[(i0 + q) & M]) * S[q]));
        V[q + 1] = Math.max(4, Math.min(w, Math.max(E[q + 1], V[q] - 3))); T[q + 1] = T[q] + 2 * S[q] / (V[q] + V[q + 1]);
      }
      if (write) for (let q = 0; q < H; q++) { const j = (i0 + q) & M; this.n[j] = path[q]; if (q) this.k[j] = q < H - 1 ? (K[q - 1] + 2 * K[q] + K[q + 1]) / 4 : K[q]; this.str[j] = S[q] / t.ds; this.env[j] = E[q]; this.at[j] = T[q]; }
      if (write) for (let q = 0; q < 6; q++) { const j = (i0 + H + q) & M; this.n[j] = h[j]; }
      return T;
    }
  }
  RM.Planner = Planner;
})(typeof window !== "undefined" ? window : globalThis);
