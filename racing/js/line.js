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
  const N = RM.N, M = N - 1, VCAP = 105, RCH = 0.85;

  const kink = (x, y, a, i, b) => {
    const ax = x[i] - x[a], ay = y[i] - y[a], bx = x[b] - x[i], by = y[b] - y[i], cx = ax + bx, cy = ay + by;
    return 2 * (ax * by - ay * bx) / Math.sqrt((ax * ax + ay * ay) * (bx * bx + by * by) * (cx * cx + cy * cy));
  };

  RM.practice = function (t, n0, car, opts) {
    const o = Object.assign({ rounds: 5, shy: 0 }, opts), lim = t.lim.map(v => v - o.shy);      // shy: how far this driver stays from the edge of the road
    const n = Float64Array.from(n0), x = new Float64Array(N), y = new Float64Array(N), k = new Float64Array(N), ds = new Float64Array(N);
    const E = new Float64Array(N), F = new Float64Array(N), C = new Float64Array(N), V = t.kv, Z = t.sl;
    const tx = t.x, ty = t.y, tnx = t.nx, tny = t.ny, corner = RM.cornerSpeed, brake = RM.brakeAcc, drive = RM.driveAcc;
    const put = i => { x[i] = tx[i] + n[i] * tnx[i]; y[i] = ty[i] + n[i] * tny[i]; };
    const geo = i => { const b = (i + 1) & M, dx = x[b] - x[i], dy = y[b] - y[i]; k[i] = kink(x, y, (i - 1) & M, i, b); ds[i] = Math.sqrt(dx * dx + dy * dy); };
    const back = i => { const j = (i + 1) & M; if (C[i] <= E[j]) return C[i]; const w = Math.sqrt(E[j] * E[j] + 2 * brake(car, E[j], k[j], V[j], Z[j]) * ds[i]); return w < C[i] ? w : C[i]; };
    const fwd = i => { const w = Math.sqrt(Math.max(9, F[i] * F[i] + 2 * drive(car, F[i], k[i], null, V[i], Z[i]) * ds[i])), j = (i + 1) & M; return w < E[j] ? w : E[j]; };
    // time over one step, plus a small charge for snapping the steering from one lock to the other
    const cost = i => { const j = (i + 1) & M, v = (F[i] + F[j]) / 2, jerk = v * v * (k[j] - k[i]) / 25; return ds[i] / v + jerk * jerk * 0.06; };
    const full = () => {
      for (let i = 0; i < N; i++) put(i);
      for (let i = 0; i < N; i++) geo(i);
      for (let i = 0; i < N; i++) { C[i] = corner(car, k[i], V[i]); E[i] = C[i]; }
      for (let q = 2 * N - 1; q >= 0; q--) E[q & M] = back(q & M);
      F.set(E); for (let q = 0; q < 2 * N; q++) F[(q + 1) & M] = fwd(q & M);
      let s = 0; for (let i = 0; i < N; i++) s += cost(i); return s;
    };
    let total = full();
    // the last accepted line, copied node by node: eight plain arrays, because this runs a million times
    const nS = new Float64Array(N), xS = new Float64Array(N), yS = new Float64Array(N), kS = new Float64Array(N), dS = new Float64Array(N), ES = new Float64Array(N), FS = new Float64Array(N), CS = new Float64Array(N);
    const keep = q => { q &= M; nS[q] = n[q]; xS[q] = x[q]; yS[q] = y[q]; kS[q] = k[q]; dS[q] = ds[q]; ES[q] = E[q]; FS[q] = F[q]; CS[q] = C[q]; };
    const undo = (a, b) => { for (let i = a; i <= b; i++) { const q = i & M; n[q] = nS[q]; x[q] = xS[q]; y[q] = yS[q]; k[q] = kS[q]; ds[q] = dS[q]; E[q] = ES[q]; F[q] = FS[q]; C[q] = CS[q]; } };
    const step = {}, bump = {};
    /* Try moving a bump of half-width h centred on node i by d metres. Only the affected stretch is
     * re-simulated: back to where braking is unchanged, forward to where speed has converged. */
    const attempt = (i, h, d) => {
      const a = i - h, b = i + h, B = bump[h] || (bump[h] = Float64Array.from({ length: 2 * h + 1 }, (_, q) => { const c = Math.cos((q - h) / h * Math.PI / 2); return c; })); let lo = a - 1, hi = b + 1;
      for (let q = lo - 1; q <= hi + 1; q++) keep(q);
      let old = 0, now = 0, moved = false;
      for (let q = a + 1; q < b; q++) { const j = q & M, c = B[q - a], w = lim[j], u = n[j] + d * c * c, v = u > w ? w : u < -w ? -w : u; if (v !== n[j]) { n[j] = v; put(j); moved = true; } }
      if (!moved) return 0;
      for (let q = a - 1; q <= b; q++) { const j = q & M; geo(j); C[j] = corner(car, k[j], V[j]); }
      for (let q = b; ; q--) {
        const j = q & M; if (q < lo) { lo = q; keep(q - 1); }
        const e = back(j), same = q < a - 1 && Math.abs(e - E[j]) < 1e-6; E[j] = e; if (same || b - q > 300) break;
      }
      for (let q = lo; ; q++) {
        const j = (q + 1) & M; if (q + 1 > hi) { hi = q + 1; keep(q + 2); }
        const f = fwd(q & M), same = q > b && Math.abs(f - F[j]) < 1e-5; F[j] = f; if (same || q - lo > 700) break;
      }
      for (let q = lo; q < hi; q++) now += cost(q & M);
      for (let q = lo; q < hi; q++) { const u = q & M, w = (q + 1) & M, v = (FS[u] + FS[w]) / 2, jerk = v * v * (kS[w] - kS[u]) / 25; old += dS[u] / v + jerk * jerk * 0.06; }
      if (now < old - 1e-6) return old - now;
      undo(lo - 1, hi + 1); return 0;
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
      const tx = t.x, ty = t.y, tnx = t.nx, tny = t.ny, hx = this.hx, hy = this.hy;
      for (let c = 1; c <= H; c++) {
        const j = (i0 + c) & M, a = (j - 1) & M, b = (j + 1) & M, x0 = tnx[a], x1 = -2 * tnx[j], x2 = tnx[b], y0 = tny[a], y1 = -2 * tny[j], y2 = tny[b];
        let rx = tx[a] - 2 * tx[j] + tx[b] - beta * hx[j], ry = ty[a] - 2 * ty[j] + ty[b] - beta * hy[j];
        const p = c - 1, q = c, r = c + 1, fp = p < 2 || p >= H, fq = q < 2 || q >= H, fr = r >= H;
        if (fp) { const f = p < 2 ? out[p] : h[(i0 + p) & M]; rx += f * x0; ry += f * y0; }
        if (fq) { const f = q < 2 ? out[q] : h[(i0 + q) & M]; rx += f * x1; ry += f * y1; }
        if (fr) { const f = h[(i0 + r) & M]; rx += f * x2; ry += f * y2; }
        if (!fp) { rhs[p] -= rx * x0 + ry * y0; d0[p] += x0 * x0 + y0 * y0; if (!fq) d1[p] += x0 * x1 + y0 * y1; if (!fr) d2[p] += x0 * x2 + y0 * y2; }
        if (!fq) { rhs[q] -= rx * x1 + ry * y1; d0[q] += x1 * x1 + y1 * y1; if (!fr) d1[q] += x1 * x2 + y1 * y2; }
        if (!fr) { rhs[r] -= rx * x2 + ry * y2; d0[r] += x2 * x2 + y2 * y2; }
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
      const tx = t.x, ty = t.y, tnx = t.nx, tny = t.ny, kv = t.kv, sl = t.sl, env = this.home.env, PH = RM.PH, G = PH.G;
      for (let q = 0; q < H; q++) { const j = (i0 + q) & M; X[q] = tx[j] + path[q] * tnx[j]; Y[q] = ty[j] + path[q] * tny[j]; }
      for (let q = 0; q < H - 1; q++) { const dx = X[q + 1] - X[q], dy = Y[q + 1] - Y[q]; S[q] = Math.sqrt(dx * dx + dy * dy); } S[H - 1] = t.ds;
      for (let q = 1; q < H - 1; q++) K[q] = kink(X, Y, q - 1, q, q + 1); K[0] = K[1]; K[H - 1] = this.home.k[(i0 + H - 1) & M];
      // cornerSpeed, brakeAcc and driveAcc of physics.js, written out: this is where a race spends its time
      const g = cond.grip, loose = cond.loose, plan = g * 0.982, m = cond.mass, A = m * G, dn = RM.HALF_RHO * PH.ClA * cond.aero, dr = RM.HALF_RHO * PH.CdA * cond.drag, ls = PH.loadSens, bs = PH.brakeShare * cond.brake, ts = PH.tractionShare * cond.trac, pw = PH.power * cond.power, a0 = 1 + ls - ls * A / 7350, least = 0.35 * m * G, roll = PH.roll * G;      // drivers aim just inside the limit, so there is something left to correct with
      for (let q = H - 1; q >= 0; q--) {
        const j = (i0 + q) & M, off = Math.abs(path[q] - h[j]), grip = plan * (1 - (loose ? 0.004 + 0.016 * loose[j >> 3] : 0.010) * Math.min(1, off / 3.5));     // less grip off line, and less still where loose rubber has gathered
        const ks = Math.abs(q > 0 && q < H - 1 ? (K[q - 1] + 2 * K[q] + K[q + 1]) / 4 : K[q]); let c = VCAP; const m0 = PH.mu * grip;
        if (ks >= 1e-4) { const B = dn + m * kv[j], b = ls * B / 7350, qa = m0 * B * b, qb = m * ks - m0 * (B * a0 - A * b), qc = -m0 * A * a0, x = Math.abs(qa) < 1e-12 ? -qc / qb : 2 * -qc / (qb + Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc))); c = !(x > 0) || x > VCAP * VCAP ? VCAP : Math.sqrt(x); }
        if (q === H - 1) c = Math.min(c, env[j]);
        else if (c > E[q + 1]) {
          const j1 = (j + 1) & M, v = E[q + 1], load = Math.max(least, A + (dn + m * kv[j1]) * v * v), p = m0 * (1 - ls * (load / 7350 - 1)) * load / m, u = Math.min(1, v * v * Math.abs(K[q + 1]) / p);
          c = Math.min(c, Math.sqrt(v * v + 2 * (bs * p * Math.sqrt(1 - u * u) + dr * v * v / m + G * sl[j1]) * S[q]));
        }
        E[q] = c;
      }
      const mg = PH.mu * g; T[0] = now; V[0] = Math.max(4, v);
      for (let q = 0; q < H - 1; q++) {
        const j = (i0 + q) & M, w = V[q], load = Math.max(least, A + (dn + m * kv[j]) * w * w), p = mg * (1 - ls * (load / 7350 - 1)) * load / m, u = Math.min(1, w * w * Math.abs(K[q]) / p), a = Math.min(ts * p * Math.sqrt(1 - u * u), pw / Math.max(w, 8) / m) - dr * w * w / m - roll - G * sl[j];
        V[q + 1] = Math.max(4, Math.min(Math.sqrt(Math.max(16, w * w + 2 * a * S[q])), Math.max(E[q + 1], w - 3))); T[q + 1] = T[q] + 2 * S[q] / (w + V[q + 1]);
      }
      if (write) for (let q = 0; q < H; q++) { const j = (i0 + q) & M; this.n[j] = path[q]; if (q) this.k[j] = q < H - 1 ? (K[q - 1] + 2 * K[q] + K[q + 1]) / 4 : K[q]; this.str[j] = S[q] / t.ds; this.env[j] = E[q]; this.at[j] = T[q]; }
      if (write) for (let q = 0; q < 6; q++) { const j = (i0 + H + q) & M; this.n[j] = h[j]; }
      return T;
    }
  }
  RM.Planner = Planner;
})(typeof window !== "undefined" ? window : globalThis);
