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

  // Work that is written to pause now and then, done in one go.
  RM.inOneGo = it => { for (;;) { const q = it.next(); if (q.done) return q.value; } };
  RM.practice = (t, n0, car, opts) => RM.inOneGo(RM.practising(t, n0, car, opts));
  // One driver's practice: a first guess of their own, then as good a line as they find in their own car.
  RM.practiceOf = (track, seed, e) => { const wide = RM.rng(seed * 31 + e.id * 977).range(0.88, 1); return RM.practising(track, track.seedLine.n.map(n => n * wide), RM.carSpec(RM.CARS[e.team], 38, 0.985 * RM.driverGrip(e.skill)), { rounds: 5, shy: 0.25 * (1 - e.skill) }); };
  // The same as RM.practice in small pieces, a few milliseconds each, so that a page can carry on in between.
  RM.practising = function* (t, n0, car, opts) {
    const o = Object.assign({ rounds: 5, shy: 0 }, opts), lim = t.lim.map(v => v - o.shy);      // shy: how far this driver stays from the edge of the road
    const n = Float64Array.from(n0), x = new Float64Array(N), y = new Float64Array(N), k = new Float64Array(N), ds = new Float64Array(N);
    const E = new Float64Array(N), F = new Float64Array(N), C = new Float64Array(N), V = t.kv, Z = t.sl;
    const tx = t.x, ty = t.y, tnx = t.nx, tny = t.ny, cst = new Float64Array(N);      // cst: seconds over each step, and what snapping the steering costs
    // The car, as constants for the formulas of physics.js (peak, cornerSpeed, brakeAcc, driveAcc), which are written out below: they run many millions of times.
    const PH = RM.PH, G = PH.G, im = 1 / car.mass, A = G, dn = RM.HALF_RHO * PH.ClA * car.aero * im, dr = RM.HALF_RHO * PH.CdA * car.drag * im, s = PH.loadSens * car.mass / 7350, mu = PH.mu * car.grip, bs = PH.brakeShare * car.brake, ts = PH.tractionShare * car.trac, pw = PH.power * car.power * im, a0 = 1 + PH.loadSens, least = 0.35 * G, roll = PH.roll * G, B = Float64Array.from(V, v => dn + v), GZ = Float64Array.from(Z, v => G * v);      // everything per kilogram of car
    const corner = (kn, Bn) => { kn = kn < 0 ? -kn : kn; if (kn < 1e-4) return VCAP; const b = s * Bn, qa = mu * Bn * b, qb = kn - mu * (Bn * (a0 - s * A) - A * b), qc = -mu * A * (a0 - s * A), q = qb * qb - 4 * qa * qc, w = qa < 1e-15 && qa > -1e-15 ? -qc / qb : 2 * -qc / (qb + Math.sqrt(q > 0 ? q : 0)); return !(w > 0) || w > VCAP * VCAP ? VCAP : Math.sqrt(w); };
    // Speed before a step that still allows speed v after it, and speed after a step begun at speed v. k1, B1 and z1 belong to the node where the speed is v.
    // What is left of grip p once cornering takes q of it is the root of p*p - q*q.
    const slow = (v, k1, B1, z1, d) => { const w = v * v; let L = A + B1 * w; if (L < least) L = least; const p = mu * (a0 - s * L) * L, q = w * k1, r = p * p - q * q; return Math.sqrt(w + 2 * ((r > 0 ? bs * Math.sqrt(r) : 0) + dr * w + z1) * d); };
    const gain = (v, k1, B1, z1, d) => { const w = v * v; let L = A + B1 * w; if (L < least) L = least; const p = mu * (a0 - s * L) * L, q = w * k1, r = p * p - q * q, g = r > 0 ? ts * Math.sqrt(r) : 0, e = pw / (v > 8 ? v : 8), u = w + 2 * ((g < e ? g : e) - dr * w - roll - z1) * d; return Math.sqrt(u > 9 ? u : 9); };
    const cost = (v0, v1, k0, k1, d) => { const v = (v0 + v1) * 0.5, jerk = v * v * (k1 - k0); return d / v + jerk * jerk * 9.6e-5; };
    const full = () => {
      for (let i = 0; i < N; i++) { x[i] = tx[i] + n[i] * tnx[i]; y[i] = ty[i] + n[i] * tny[i]; }
      for (let i = 0; i < N; i++) { const b = (i + 1) & M, dx = x[b] - x[i], dy = y[b] - y[i]; k[i] = kink(x, y, (i - 1) & M, i, b); ds[i] = Math.sqrt(dx * dx + dy * dy); }
      for (let i = 0; i < N; i++) E[i] = C[i] = corner(k[i], B[i]);
      for (let q = 2 * N - 1; q >= 0; q--) { const i = q & M, j = (i + 1) & M; E[i] = C[i]; if (C[i] > E[j]) { const w = slow(E[j], k[j], B[j], GZ[j], ds[i]); if (w < C[i]) E[i] = w; } }
      F.set(E); for (let q = 0; q < 2 * N; q++) { const i = q & M, j = (i + 1) & M, w = gain(F[i], k[i], B[i], GZ[i], ds[i]); F[j] = w < E[j] ? w : E[j]; }
      for (let i = 0; i < N; i++) { const j = (i + 1) & M; cst[i] = cost(F[i], F[j], k[i], k[j], ds[i]); }
    };
    full();
    // what a change would give, worked out beside the accepted line and copied over only if it is quicker
    const n2 = new Float64Array(N), x2 = new Float64Array(N), y2 = new Float64Array(N), k2 = new Float64Array(N), d2 = new Float64Array(N), E2 = new Float64Array(N), F2 = new Float64Array(N), C2 = new Float64Array(N), t2 = new Float64Array(N);
    const step = {}, bump = {};
    /* Try moving a bump of half-width h centred on node i by d metres. Only the affected stretch is
     * re-simulated: back to where braking is unchanged, forward to where speed has converged. */
    const attempt = (i, h, d) => {
      const a = i - h, b = i + h, U = bump[h] || (bump[h] = Float64Array.from({ length: 2 * h + 1 }, (_, q) => Math.cos((q - h) / h * Math.PI / 2))); let moved = false;
      for (let q = a + 1; q < b; q++) { const j = q & M, c = U[q - a], w = lim[j], was = n[j], u = was + d * c * c, v = u > w ? w : u < -w ? -w : u; n2[j] = v; if (v !== was) moved = true; x2[j] = tx[j] + v * tnx[j]; y2[j] = ty[j] + v * tny[j]; }
      if (!moved) return 0;
      const a1 = (a - 1) & M, aa = a & M, bb = b & M, b1 = (b + 1) & M; x2[a1] = x[a1]; y2[a1] = y[a1]; x2[aa] = x[aa]; y2[aa] = y[aa]; x2[bb] = x[bb]; y2[bb] = y[bb]; x2[b1] = x[b1]; y2[b1] = y[b1]; k2[a1] = k[a1]; d2[a1] = ds[a1]; C2[a1] = C[a1]; k2[b1] = k[b1]; E2[b1] = E[b1];
      { let g = a1, j = aa, ax = x2[j] - x2[g], ay = y2[j] - y2[g], al = ax * ax + ay * ay; for (let q = a; q <= b; q++) { const e = (q + 1) & M, bx = x2[e] - x2[j], by = y2[e] - y2[j], bl = bx * bx + by * by, cx = ax + bx, cy = ay + by, kn = 2 * (ax * by - ay * bx) / Math.sqrt(al * bl * (cx * cx + cy * cy)); k2[j] = kn; d2[j] = Math.sqrt(bl); C2[j] = corner(kn, B[j]); g = j; j = e; ax = bx; ay = by; al = bl; } }
      let e = E[b1], j1 = b1, lo = b;
      for (; lo >= a - 1; lo--) { const j = lo & M, c = C2[j]; if (c > e) { const w = slow(e, k2[j1], B[j1], GZ[j1], d2[j]); e = w < c ? w : c; } else e = c; E2[j] = e; j1 = j; }
      for (; ; lo--) { const j = lo & M, c = C[j]; if (c > e) { const w = slow(e, k[j1], B[j1], GZ[j1], ds[j]); e = w < c ? w : c; } else e = c; E2[j] = e; j1 = j; if (Math.abs(e - E[j]) < 1e-6 || b - lo > 300) break; }
      let v = F[j1], old = 0, now = 0, j = j1, q = lo; F2[j] = v;
      for (; q < a - 1; q++) { const o = (q + 1) & M, w = gain(v, k[j], B[j], GZ[j], ds[j]), f = w < E2[o] ? w : E2[o]; F2[o] = f; old += cst[j]; now += t2[j] = cost(v, f, k[j], k[o], ds[j]); v = f; j = o; }
      for (; q <= b; q++) { const o = (q + 1) & M, w = gain(v, k2[j], B[j], GZ[j], d2[j]), f = w < E2[o] ? w : E2[o]; F2[o] = f; old += cst[j]; now += t2[j] = cost(v, f, k2[j], k2[o], d2[j]); v = f; j = o; }
      for (; ; q++) { const o = (q + 1) & M, w = gain(v, k[j], B[j], GZ[j], ds[j]), f = w < E[o] ? w : E[o]; F2[o] = f; old += cst[j]; now += t2[j] = cost(v, f, k[j], k[o], ds[j]); v = f; j = o; if (Math.abs(f - F[o]) < 1e-5 || q - lo > 700) break; }
      if (!(now < old - 1e-6)) return 0;
      const hi = q + 1; for (let p = a + 1; p < b; p++) { const i = p & M; n[i] = n2[i]; x[i] = x2[i]; y[i] = y2[i]; }
      for (let p = a; p <= b; p++) { const i = p & M; k[i] = k2[i]; ds[i] = d2[i]; C[i] = C2[i]; }
      for (let p = lo; p <= b; p++) E[p & M] = E2[p & M];
      for (let p = lo; p < hi; p++) { cst[p & M] = t2[p & M]; F[(p + 1) & M] = F2[(p + 1) & M]; }
      { const i = hi & M, o = (hi + 1) & M; cst[i] = cost(F[i], F[o], k[i], k[o], ds[i]); }
      return old - now;
    };
    const run = (round, h) => {                                // bumps of one width, all the way round
      const gap = Math.max(2, h >> 1);
      for (let i = (round * 3) % gap; i < N; i += gap) {
        const id = h * 4096 + i; let d = step[id] ?? (step[id] = h > 10 ? 1.2 : 0.5), g = attempt(i, h, d); if (!g) { d = -d; g = attempt(i, h, d); }
        if (g) { let z = 0; while (z++ < 4 && attempt(i, h, d)); step[id] = d * 1.25; } else step[id] = d * 0.45;
      }
    };
    const out = () => {
      let time = 0; for (let i = 0; i < N; i++) time += ds[i] / ((F[i] + F[(i + 1) & M]) / 2);
      return { n, x, y, k, ds, kv: V, sl: Z, v: F, env: E, time, L: ds.reduce((p, q) => p + q, 0) };
    };
    for (let q = 0; q < o.rounds; q++) { for (const h of o.bumps || [18, 10, 6, 4]) { run(q, h); yield; } full(); }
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
    straight(i0) { const o = this.own || (this.own = new Float64Array(H + 4)); for (let q = 0; q < H + 4; q++) o[q] = this.home.n[(i0 + q) & M]; return o; }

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
      // cornerSpeed, brakeAcc and driveAcc of physics.js, written out per kilogram of car as in RM.practice above: this is where a race spends its time
      const im = 1 / cond.mass, g = cond.grip, loose = cond.loose, dn = RM.HALF_RHO * PH.ClA * cond.aero * im, dr = RM.HALF_RHO * PH.CdA * cond.drag * im, s = PH.loadSens * cond.mass / 7350, a0 = 1 + PH.loadSens, aa = a0 - s * G, bs = PH.brakeShare * cond.brake, ts = PH.tractionShare * cond.trac, pw = PH.power * cond.power * im, least = 0.35 * G, roll = PH.roll * G, plan = PH.mu * g * 0.982;      // drivers aim just inside the limit, so there is something left to correct with
      let k1 = 0, Bn1 = 0, z1 = 0, e = 0;                      // the node after the one being worked out
      for (let q = H - 1; q >= 0; q--) {
        const j = (i0 + q) & M, d = path[q] - h[j], off = (d < 0 ? -d : d) / 3.5, m0 = plan * (1 - (loose ? 0.004 + 0.016 * loose[j >> 3] : 0.010) * (off < 1 ? off : 1)), Bn = dn + kv[j];     // less grip off line, and less still where loose rubber has gathered
        let ks = q > 0 && q < H - 1 ? (K[q - 1] + 2 * K[q] + K[q + 1]) * 0.25 : K[q], c = VCAP; if (ks < 0) ks = -ks;
        if (ks >= 1e-4) { const b = s * Bn, qa = m0 * Bn * b, qb = ks - m0 * (Bn * aa - G * b), qc = -m0 * G * aa, r = qb * qb - 4 * qa * qc, x = qa < 1e-15 && qa > -1e-15 ? -qc / qb : 2 * -qc / (qb + Math.sqrt(r > 0 ? r : 0)); if (x > 0 && x < VCAP * VCAP) c = Math.sqrt(x); }
        if (q === H - 1) c = Math.min(c, env[j]);
        else if (c > e) {
          const w = e * e; let L = G + Bn1 * w; if (L < least) L = least; const p = m0 * (a0 - s * L) * L, y = w * k1, r = p * p - y * y, x = w + 2 * ((r > 0 ? bs * Math.sqrt(r) : 0) + dr * w + z1) * S[q];
          if (x < c * c) c = Math.sqrt(x);
        }
        E[q] = e = c; k1 = K[q]; Bn1 = Bn; z1 = G * sl[j];
      }
      const mg = PH.mu * g; let w = v > 4 ? v : 4; T[0] = now; V[0] = w;
      for (let q = 0; q < H - 1; q++) {
        const j = (i0 + q) & M, y = w * w; let L = G + (dn + kv[j]) * y; if (L < least) L = least; const p = mg * (a0 - s * L) * L, u = y * K[q], r = p * p - u * u, f = r > 0 ? ts * Math.sqrt(r) : 0, en = pw / (w > 8 ? w : 8), x = y + 2 * ((f < en ? f : en) - dr * y - roll - G * sl[j]) * S[q], top = E[q + 1] > w - 3 ? E[q + 1] : w - 3; let n = Math.sqrt(x > 16 ? x : 16); if (n > top) n = top; if (n < 4) n = 4;
        T[q + 1] = T[q] + 2 * S[q] / (w + n); V[q + 1] = w = n;
      }
      if (write) for (let q = 0; q < H; q++) { const j = (i0 + q) & M; this.n[j] = path[q]; if (q) this.k[j] = q < H - 1 ? (K[q - 1] + 2 * K[q] + K[q + 1]) / 4 : K[q]; this.str[j] = S[q] / t.ds; this.env[j] = E[q]; this.at[j] = T[q]; }
      if (write) for (let q = 0; q < 6; q++) { const j = (i0 + H + q) & M; this.n[j] = h[j]; }
      return T;
    }
  }
  RM.Planner = Planner;
})(typeof window !== "undefined" ? window : globalThis);
