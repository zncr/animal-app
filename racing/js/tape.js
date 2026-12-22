/* Two ways of keeping a race: the tape records where every car was, ten times a second, so any moment
 * can be watched again; freeze and thaw store a race in progress so it survives closing the page. */
(function (root) {
  'use strict';
  const RM = root.RM, F = 8, CHUNK = 400, PIT = 1, OUT = 2, DRS = 4, BOOST = 8, BRAKE = 16, AWAY = 32, SLIDE = 64, WIDE = 128;

  RM.Tape = class {
    constructor(race) { this.race = race; this.n = race.cars.length; this.row = (this.n + 1) * F; this.chunks = []; this.times = []; this.odd = 0; }
    push() {                                                   // call after every step of the race
      if (this.odd++ % 2) return; const R = this.race, k = this.times.length, c = Math.floor(k / CHUNK); if (!this.chunks[c]) this.chunks[c] = new Float32Array(CHUNK * this.row); const A = this.chunks[c]; let q = (k % CHUNK) * this.row;
      for (const o of R.cars) { A[q] = o.D; A[q + 1] = o.n; A[q + 2] = o.psi; A[q + 3] = o.v; A[q + 4] = o.kc; A[q + 5] = o.pos; A[q + 6] = 'SMHIW'.indexOf(o.tyre.c); A[q + 7] = (o.pit ? PIT : 0) | (o.state === 'out' ? OUT : 0) | (o.drs ? DRS : 0) | (o.ers === 2 && o.thr > 0.95 && o.soc > 0 ? BOOST : 0) | (o.brk > 0.05 ? BRAKE : 0) | (o.state === 'garage' || (o.state === 'out' && o.outT > 40) ? AWAY : 0) | (o.slipT > 0 || o.lock > 0 ? SLIDE : 0) | (o.wide ? WIDE : 0); q += F; }
      const S = R.sc; A[q] = S ? S.D : 0; A[q + 1] = S ? S.n : 0; A[q + 2] = S ? S.psi : 0; A[q + 3] = S ? 1 : 0; A[q + 4] = R.wet; A[q + 5] = R.rain; this.times.push(R.time);
    }
    get start() { return this.times.length ? this.times[0] : Infinity; }
    get end() { return this.times.length ? this.times[this.times.length - 1] : 0; }
    // A stand-in for the race that the camera can film.
    ghost() {
      const R = this.race; return { track: R.track, laps: R.laps, quali: R.quali, green: R.green, time: 0, wet: 0, rain: 0, sc: null, replay: true, node: D => R.node(D), cars: R.cars.map(c => ({ id: c.id, code: c.code, name: c.name, tm: c.tm, team: c.team, player: c.player, plan: c.plan, tyre: { c: 'S' }, D: 0, pD: 0, n: 0, pn: 0, psi: 0, pp: 0, v: 0, kc: 0, thr: 0, brk: 0, ers: 1, soc: 1, slipT: 0, outT: 0, pit: null, state: 'race', pos: 1 })) };
    }
    // Set the stand-in to time T. Returns how far between two frames that is, for smooth drawing.
    show(G, T) {
      const X = this.times, last = X.length - 1; let lo = 0, hi = last; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (X[m] <= T) lo = m; else hi = m; } const at = k => [this.chunks[Math.floor(k / CHUNK)], (k % CHUNK) * this.row], [A, a] = at(lo), [B, b] = at(Math.min(last, lo + 1)), u = Math.max(0, Math.min(1, (T - X[lo]) / Math.max(1e-6, X[Math.min(last, lo + 1)] - X[lo])));
      G.cars.forEach((c, i) => { const p = a + i * F, q = b + i * F, f = B[q + 7], jump = Math.abs(B[q] - A[p]) > 30; c.pD = jump ? B[q] : A[p]; c.D = B[q]; c.pn = jump ? B[q + 1] : A[p + 1]; c.n = B[q + 1]; c.pp = jump ? B[q + 2] : A[p + 2]; c.psi = B[q + 2]; c.v = A[p + 3] + (B[q + 3] - A[p + 3]) * u; c.kc = B[q + 4]; c.pos = B[q + 5]; c.tyre.c = 'SMHIW'[B[q + 6]]; c.state = f & AWAY ? 'garage' : f & OUT ? 'out' : 'race'; c.pit = f & PIT ? {} : null; c.drs = !!(f & DRS); c.ers = f & BOOST ? 2 : 1; c.thr = f & BOOST ? 1 : 0.5; c.brk = f & BRAKE ? 1 : 0; c.slipT = f & SLIDE ? 1 : 0; });
      const p = a + this.n * F, q = b + this.n * F; G.sc = B[q + 3] ? { pD: A[p + 3] ? A[p] : B[q], D: B[q], pn: A[p + 3] ? A[p + 1] : B[q + 1], n: B[q + 1], pp: A[p + 2], psi: B[q + 2], phase: 'lead' } : null; G.wet = B[q + 4]; G.rain = B[q + 5]; G.time = T; return u;
    }
  };

  /* ---------- saving a race in progress ---------- */
  const SKIP = new Set(['tm', 'plan', 'cond', 'ahead', 'behind', 'near', 'fwd', 'tT', 'tV', 'trace', 'lastTrace', 'cpl', 'name', 'code', 'own', 'ownT']);
  const RACE = ['time', 'green', 'phase', 'passes', 'contacts', 'vsc', 'slow', 'drsD', 'cases', 'clashes', 'orders', 'flag', 'fast', 'rain', 'wet', 'bumps', 'pairs', 'won', 'scUsed', 'restart', 'laid', 'calls', 'stopLog', 'bestPass'];
  const neat = (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e6) / 1e6 : v;
  RM.packLines = lines => lines.map(l => Array.from(l.n, v => Math.round(v * 1e4)));
  RM.unpackLines = (track, packed) => { const E = RM.entrants(); return packed.map((n, i) => RM.lineFrom(track, Float64Array.from(n, v => v / 1e4), E[i])); };
  RM.freeze = function (R) {
    const cars = R.cars.map(c => { const o = {}; for (const k in c) if (!SKIP.has(k) && typeof c[k] !== 'function') o[k] = c[k]; o.trail = []; const i = R.node(c.D); for (let q = 0; q < RM.N / 2; q++) { const j = (i - q + RM.N) % RM.N, age = R.time - c.tT[j]; if (!(c.tT[j] > 0) || age > 7) break; o.trail.push(Math.round(age * 100), Math.round(c.tV[j] * 10)); }      // when it passed each point behind it, which the driver following goes by
      o.next = []; for (let q = 1; q <= 60; q++) o.next.push(Math.round(c.tV[(i + q) % RM.N] * 10));      // and how fast it went here last lap
      if (c.player && c.lastTrace) o.best4 = Array.from(c.lastTrace, v => Math.round(v * 10)); return o; }), top = R.cpT.length, from = Math.max(0, top - 100), cp = [];
    for (let b = from; b < top; b++) cp.push(R.cpT[b] ? Array.from(R.cpT[b], v => Math.round(v * 1e3) / 1e3) : null);
    const o = { road: [R.rub, R.marb].map(A => Array.from(A, v => Math.round(v * 1e3) / 1e3)), cars, from, cp, rng: R.r.state(), erng: R.er.state(), sc: R.sc, order: R.order.map(c => c.id), msgs: R.msgs.slice(-60), moments: [] }; for (const k of RACE) o[k] = R[k]; return JSON.parse(JSON.stringify(o, neat));
  };
  // `o` is what the race was created with; `f` is what freeze returned.
  RM.thaw = function (o, f) {
    const R = new RM.Race(o), L = R.track.L, copy = v => JSON.parse(JSON.stringify(v)); R.moments = []; R.msgs = f.msgs;
    const fill = () => { for (const k of RACE) if (f[k] !== undefined) R[k] = copy(f[k]); R.sc = copy(f.sc); R.r.state(f.rng); if (f.erng !== undefined) R.er.state(f.erng); f.cars.forEach((s, i) => { const c = R.cars[i], q = copy(s); delete q.best4; delete q.trail; delete q.next; if (q.tyre && !q.tyre.w) q.tyre = RM.newTyre(q.tyre.c, q.tyre.heat, q.tyre); Object.assign(c, q); if (!q.lost) c.lost = null; if (c.aGap === null) c.aGap = 1e9; if (c.bGap === null) c.bGap = 1e9; c.pD = c.D; c.pn = c.n; c.pp = c.psi; }); };
    fill(); if (f.road) { R.rub.set(f.road[0]); R.marb.set(f.road[1]); } R.order = f.order.map(id => R.cars[id]); f.cp.forEach((v, i) => { if (v) R.cpT[f.from + i] = Float64Array.from(v); });
    f.cars.forEach((s, i) => { const c = R.cars[i], w = s.trail || []; if (s.best4) c.lastTrace = Float32Array.from(s.best4, v => v / 10); for (let q = 0; q < w.length; q += 2) { const j = (R.node(c.D) - q / 2 + RM.N) % RM.N; c.tT[j] = R.time - w[q] / 100; c.tV[j] = w[q + 1] / 10; } (s.next || []).forEach((v, q) => { c.tV[(R.node(c.D) + 1 + q) % RM.N] = v / 10; }); });
    // Plans are not stored. Let everyone think twice, the second time knowing what the others intend, then put back whatever that changed.
    const run = R.cars.filter(c => c.state === 'race' || c.state === 'done'); for (const c of run) c.s = ((c.D % L) + L) % L; run.sort((a, b) => a.s - b.s);
    for (let k = 0; k < 2; k++) { for (let i = 0; i < run.length; i++) R.sense(run, i, 0); for (const c of run) { R.condition(c); if (!c.pit) R.decide(c); } fill(); }
    return R;
  };
})(typeof window !== 'undefined' ? window : globalThis);
