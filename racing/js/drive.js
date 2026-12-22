/* How each car is driven, step by step. Cars are never placed on a line: a driver looks ahead, turns
 * the wheel and presses the pedals, and the car goes where that takes it.
 *
 *   sense   - who is around, slipstream, dirty air, DRS
 *   pairUp  - two cars side by side agree where the road is split, and who has the next corner
 *   decide  - ten times a second: pick a path (own line, a move on the car ahead, a defence)
 *   drive   - every 0.05 s: steering, throttle and brake, each limited by how fast a person can move them
 *   touch   - if two cars really do meet, they bump like solid objects
 */
(function (root) {
  'use strict';
  const RM = root.RM, N = RM.N, M = N - 1, PH = RM.PH, H = RM.H;
  const LEN = RM.CAR_LEN = 5.4, WID = RM.CAR_WID = 1.9;
  const ZONE = LEN + 2.5, CLEAR = LEN + 3.5;                   // closer than ZONE along the road counts as alongside, so both start leaving room before they overlap; a pair stays a pair until CLEAR
  const ROOM = 1.38;                                           // from a car's centre to the line dividing it from its neighbour
  const HEADWAY = 0.24, STEER = 0.07;                          // s: closest anyone follows on a straight; steering delay
  const DRS_DRAG = RM.DRS_DRAG = 0.81, TOW = RM.TOW, RUNUP = 0.12, DROP = 0.88, DIVE = 7, HOT = 0.4, ELL = 0.42, GAIN = 1.3, CAP = 0.7, LOOK = 0.5, CLOSE = 1.8, WIDE = 0.5, SHARE = 3.2;
  const FAR = 120, WAKE = 0.75;                                // m: how far back the air is still stirred up by cars beyond the next one, and how much of it reaches this car
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const at = (A, f) => { const q = Math.floor(f), u = f - q, a = q & M; return A[a] + (A[(a + 1) & M] - A[a]) * u; };
  const SHARES = [0, 0, 0, 0];
  const pairKey = (a, b) => a.id < b.id ? a.id * 32 + b.id : b.id * 32 + a.id;

  // World position and heading of a car from its place on the road.
  RM.pose = function (t, D, n, psi) {
    const f = ((D % t.L) + t.L) % t.L / t.ds, i = Math.floor(f) & M, j = (i + 1) & M, u = f - Math.floor(f);
    const nx = t.nx[i] + (t.nx[j] - t.nx[i]) * u, ny = t.ny[i] + (t.ny[j] - t.ny[i]) * u;
    return { x: t.x[i] + (t.x[j] - t.x[i]) * u + nx * n, y: t.y[i] + (t.y[j] - t.y[i]) * u + ny * n, h: Math.atan2(-nx, ny) + psi };
  };
  // Overlap of two car-sized rectangles: null, or the shallowest way out as a unit vector from b to a.
  RM.overlap = function (p, q) {
    const dx = p.x - q.x, dy = p.y - q.y; if (dx * dx + dy * dy > 34) return null;
    let best = null;
    for (const h of [p.h, q.h]) for (let k = 0; k < 2; k++) {
      const ux = k ? -Math.sin(h) : Math.cos(h), uy = k ? Math.cos(h) : Math.sin(h);
      const half = o => LEN / 2 * Math.abs(Math.cos(o.h) * ux + Math.sin(o.h) * uy) + WID / 2 * Math.abs(-Math.sin(o.h) * ux + Math.cos(o.h) * uy);
      const s = dx * ux + dy * uy, pen = half(p) + half(q) - Math.abs(s); if (pen <= 0) return null;
      if (!best || pen < best.pen) best = { pen, x: s < 0 ? -ux : ux, y: s < 0 ? -uy : uy, side: k };
    }
    return best;
  };

  Object.defineProperties(RM.Race.prototype, Object.getOwnPropertyDescriptors({
    rel(a, b) { const L = this.track.L; let d = (a.D - b.D) % L; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d; },   // metres a is ahead of b on the road

    sense(run, i, dt) {
      const c = run[i], t = this.track, L = t.L, m = run.length, idx = this.node(c.D);
      c.fwd = []; c.near = []; c.ahead = c.behind = null; c.aGap = c.bGap = 1e9; let tow = 0, dirty = 0;
      if (c.pit) return;
      for (let q = 1; q < Math.min(9, m); q++) { const o = run[(i + q) % m], g = (o.s - c.s + L) % L; if (g > 190) break; if (o.pit && !(o.join > 0)) continue; c.fwd.push(o); if (o.pit) continue; if (g < ZONE || (g < CLEAR && this.pairs[pairKey(c, o)])) c.near.push(o); if (!c.ahead && (g > ZONE || Math.abs(o.n - c.n) < 1.7)) { c.ahead = o; c.aGap = g - LEN; } }
      for (let q = 1; q < Math.min(6, m); q++) { const o = run[(i - q + m) % m], g = (c.s - o.s + L) % L; if (g > 120) break; if (o.pit) continue; if (g < ZONE || (g < CLEAR && this.pairs[pairKey(c, o)])) c.near.push(o); else if (!c.behind) { c.behind = o; c.bGap = g - LEN; } }
      if (c.ahead) { const line = clamp(1.3 - Math.abs(c.ahead.n - c.n) / 2.2, 0, 1); tow = clamp(1 - c.aGap / 70, 0, 1) * line; dirty = clamp(1 - c.aGap / 38, 0, 1) * line; }
      let still = 1 - tow; for (const o of c.fwd) { if (o === c.ahead || o.pit) continue; const g = this.rel(o, c) - LEN; if (g > FAR) break; if (g > 12) still *= 1 - WAKE * (1 - g / FAR) * clamp(1.3 - Math.abs(o.n - c.n) / (2.2 + 0.04 * g), 0, 1); } tow = 1 - still;      // a line of cars tows the last one hardest, and the wake spreads as it goes
      // battery boost: only while chasing, within a second of a car ahead or level with one not yet passed
      c.canBoost = !this.quali && !this.slow && this.time > this.green + 3 && ((!!c.ahead && c.aGap < c.v) || c.near.some(o => this.rel(o, c) > -LEN * 0.7));
      const k = Math.min(1, dt * 5); c.tow += (tow - c.tow) * k; c.dirty += (dirty - c.dirty) * k;
      if (t.nextCorner[idx] !== c.cornerIdx) this.newCorner(c, t.nextCorner[idx]);
      // DRS: within a second of the car ahead at the start of the zone, dry track, from lap 2
      const z = t.inDrs[idx];
      if (z < 0) { c.drs = false; c.drsOK = -1; }
      else if (c.drsOK !== z && c.drsOK !== -2 - z) c.drsOK = (this.quali ? !c.cruise && this.wet < 0.12 : !this.slow && c.D > this.drsD && this.wet < 0.12 && ((c.ahead && c.aGap < c.v) || c.near.some(o => this.rel(o, c) > 0))) ? z : -2 - z;
      c.drs = z >= 0 && c.drsOK === z && c.a > -4 && !this.slow && Math.abs(c.kc) < 1 / 500;
    },

    /* Side by side. The pair splits the road along one dividing line that both of them respect, and
     * before each corner they settle who has it: a car with its nose far enough up the inside does,
     * otherwise the car outside does. The other one brakes a touch earlier and slots in behind. */
    pairUp(run, dt) {
      const seen = {};
      for (const c of run) if (!c.pit) for (const o of c.near) {
        if (o.pit) continue; const k = pairKey(c, o); if (seen[k]) continue; seen[k] = 1;
        let p = this.pairs[k];
        if (!p) { if (Math.abs(c.n - o.n) < 1.75) continue;
          const back = this.rel(o, c) > 0 ? c : o, front = back === c ? o : c; if (this.rel(front, back) > LEN + 0.6 && Math.abs(at(back.plan.n, front.s / this.track.ds) - front.n) < 1.75) continue;      // one follows the other through a bend, not side by side
          const left = c.n > o.n ? c : o; p = this.pairs[k] = { l: left.id, r: (left === c ? o : c).id, t: 0, corner: -1, yields: -1, wide: this.time - this.green < 12 && this.r() < WIDE }; }
        p.t += dt; p.gone = 0;
      }
      for (const k in this.pairs) {
        const p = this.pairs[k]; if (!seen[k]) { p.gone = (p.gone || 0) + dt; if (p.gone > 0.12) { delete this.pairs[k]; } continue; }
        const l = this.cars[p.l], r = this.cars[p.r], z = this.brakingZone(l, this.node(l.D)), id = z.corner;
        const early = this.time - this.green < 15, roomy = this.bunched && z.corner >= 0 && 0.7 * this.track.ref.v[(this.node(l.D) + z.apex) & M] > Math.max(l.v, r.v);      // slow enough already to go round side by side
        if (roomy) { p.yields = this.yieldTo(l, r) ? p.yields : -1; }
        else if (z.d * this.track.ds < (early ? 1.5 : 0.7) * Math.max(l.v, 20) && p.corner !== id && this.time - this.green > 1.5) {
          p.corner = id; const inn = z.sign > 0 ? l : r, out = inn === l ? r : l;
          const lead = this.rel(inn, out) + (inn.v - out.v) * Math.min(2, z.d * this.track.ds / Math.max(20, inn.v)) + this.outbrake(inn, out, z.apex);
          const bold = p.wide && this.track.ref.v[(this.node(l.D) + z.apex) & M] < 64 ? lead < 5 && lead > -5 : this.r() < 0.78 + 0.15 * (out.stance - 1) + 0.6 * (out.skill - 0.85) && lead < 4 && lead > -4 && p.t < 14;
          const shut = inn.held && inn.held !== out.id && !early ? 2.5 : 0;      // the inside car would be further up if the next car were not in its way
          p.yields = lead > -3.5 - shut ? (bold ? -1 : out.id) : inn.id;
          if (this.yieldTo(l, r)) p.yields = this.yieldTo(l, r) === l ? l.id : r.id;
        } else if (p.t > 18 && p.yields < 0) p.yields = this.rel(l, r) > 0 ? r.id : l.id;
        const w = p.yields; if (w >= 0 && this.rel(this.cars[w], w === l.id ? r : l) > LEN * 0.8 && !this.yieldTo(l, r)) p.yields = w === l.id ? r.id : l.id;      // it got clear ahead after all
      }
    },
    // Metres gained on the brakes by the car with more grip, on fresher tyres or simply a better car, before the corner at node n ahead.
    outbrake(c, o, n) { const v = Math.max(c.v, o.v, 40), w = this.track.ref.v[(this.node(c.D) + n) & M]; return clamp((v * v - w * w) / 90 * (c.cond.grip / o.cond.grip - 1) * 3.6, -6, 12); },
    yieldTo(a, b) {                                            // blue flags and team orders: who must let the other go?
      const L = this.track.L, d = a.D - b.D; if (!this.quali && Math.abs(d) > L * 0.5 && a.state === b.state) return d > 0 ? b : a;
      if (a.state === 'done' && b.state !== 'done') return a; if (b.state === 'done' && a.state !== 'done') return b;
      if (!!a.flat !== !!b.flat) return a.flat ? a : b; if (!!a.cruise !== !!b.cruise) return a.cruise ? a : b;
      return a.lets === b.id ? a : b.lets === a.id ? b : null;
    },
    pairsOf(c) { const out = []; for (const o of c.near) { const p = this.pairs[pairKey(c, o)]; if (p) out.push([p, o]); } return out; },

    // Next place where the speed must drop by at least a gear: nodes ahead, which way it turns, where it turns in.
    brakingZone(c, i0) {
      const V = this.track.ref.v, C = this.track.corners, nc = this.track.nextCorner; let q = 2;
      while (q < H - 4) {
        const j = (i0 + q) & M, m = (i0 + q + 8) & M;
        if (V[m] < V[j] - 6) { let e = q + 8; while (e < q + 40 && V[(i0 + e + 1) & M] < V[(i0 + e) & M]) e++; const id = nc[(i0 + e - 2 + N) & M]; return { d: q, corner: id, sign: C[id].sign, apex: e, turn: Math.min(H - 6, Math.max(q + 2, e - 6)) }; }
        q++;
      }
      const id = nc[(i0 + H) & M]; return { d: H - 6, corner: -1, sign: C[id].sign, apex: H, turn: H - 6 };
    },

    straightLeft(i) {                                          // nodes from here to the next braking point, however far
      const t = this.track; if (!t.toBrake) { const V = t.ref.v, B = t.toBrake = new Int16Array(N); let next = 1e4; for (let q = 3 * N; q >= 0; q--) { if (V[(q + 8) & M] < V[q & M] - 6) next = q; if (q < N) B[q] = Math.min(400, next - q); } }
      return t.toBrake[i & M];
    },

    /* Plan the next ~390 m from where the car really is and the way it is really pointing. */
    decide(c) {
      const t = this.track, P = c.plan, ds = t.ds, f = c.s / ds, i0 = Math.floor(f) & M, TL = t.lim, lim = TL[i0], edge = t.width / 2 - RM.EDGE, u = f - Math.floor(f), h = P.home.n;
      this.condition(c); P.open(i0);
      const zone = this.brakingZone(c, i0), slope = Math.tan(clamp(c.psi, -0.6, 0.6)) * (1 - c.n * at(t.kr, f)), bend = clamp(c.kc - at(t.kr, f), -0.05, 0.05), young = this.time - this.green;
      const v = Math.max(8, c.v), hold = 0.25 * v, init = q => { const x = q * ds, z = Math.min(x, hold); return c.n + slope * x + bend * (z * x - z * z / 2); };   // where it goes if the driver changes nothing
      let busy = young < 6 && c.D < 500;
      const reach = (q, k) => { const T = Math.max(0, q - 1) * ds / v; return 0.10 + (k || 3.4) * T * T; };   // how far across a car can get by node q

      // share the road with every car alongside
      const PR = this.pairsOf(c);
      for (const [p, o] of PR) {
        busy = true; const mine = p.l === c.id, group = [c, ...c.near], left = mine ? c : o, right = mine ? o : c;
        const nl = group.filter(x => x === left || (x !== right && x.n > left.n)).length, nr = group.filter(x => x === right || (x !== left && x.n < right.n)).length;
        const mid = clamp((c.n + o.n) / 2, -lim + ROOM * 0.8, lim - ROOM * 0.8), oh = o.plan.home.n;
        const lean = x => Math.tan(clamp(x.psi, -0.5, 0.5)) * (1 - x.n * at(t.kr, x.s / ds)), drift = (lean(c) + lean(o)) / 2, carry = 0.7 * v;      // the line between them is already moving across the road with them
        const slot = p.yields === o.id ? o : c, clearing = p.yields >= 0 ? 1.0 + Math.max(0, LEN + 1.5 - Math.abs(this.rel(c, o))) / 5 + 0.2 * Math.max(0, slot.v - (slot === c ? o : c).v) : 6;
        for (let q = 2; q < H - 4 && (q * ds / v < clearing); q++) {
          const j = (i0 + q) & M, W = TL[j], lo = -W + 2 * ROOM * nr - ROOM, hi = W - 2 * ROOM * nl + ROOM, want = lo > hi ? (lo + hi) / 2 : clamp((h[j] + oh[j]) / 2 * Math.min(1, (hi - lo) / 2 / W), lo, hi), x = q * ds, go = mid + drift * (x < carry ? x : carry), d = clamp(go + clamp(want - go, -reach(q, SHARE), reach(q, SHARE)), Math.min(lo, mid), Math.max(hi, mid));
          if (mine) P.lo[q] = Math.max(P.lo[q], d + ROOM); else P.hi[q] = Math.min(P.hi[q], d - ROOM);
        }
      }
      // leaving the pits: stay by the pit wall until the first corner approaches; everyone else gives that lane room
      if (c.join <= 0 || zone.d <= 2) c.lane = false;             // once it has, for good: the next zone found is the second corner's
      if (c.lane) { busy = true; for (let q = 2; q < Math.min(zone.d, 60); q++) if (t.pitSign > 0) P.lo[q] = Math.max(P.lo[q], edge - 1.0); else P.hi[q] = Math.min(P.hi[q], -edge + 1.0); }
      for (const o of c.fwd) if (o.join > 0 && !(c.join > 0)) { busy = true; const g = Math.max(2, Math.floor((this.rel(o, c) - 20) / ds)); for (let q = g; q < Math.min(H - 4, g + 60); q++) if (t.pitSign > 0) P.hi[q] = Math.min(P.hi[q], edge - 4.2); else P.lo[q] = Math.max(P.lo[q], -edge + 4.2); }
      { const S = this.sc; if (S && S.phase === 'lead' && (!S.caught || S.free.includes(c.id))) { const g = this.rel(S, c); if (g > -LEN && g < 200) { busy = true; for (let q = Math.max(2, Math.floor((g - 30) / ds)); q < Math.min(H - 4, (g + 40) / ds); q++) if (t.pitSign > 0) P.hi[q] = Math.min(P.hi[q], edge - 3.6); else P.lo[q] = Math.max(P.lo[q], -edge + 3.6); } } }      // pass the safety car on the side it leaves free
      // off the line: keep to your own side until up to speed
      if (young < 3 && !PR.length) { busy = true; for (let q = 2; q < 60; q++) { const w = 0.35 + 0.08 * Math.max(0, q - 14); P.lo[q] = Math.max(P.lo[q], c.gn - w); P.hi[q] = Math.min(P.hi[q], c.gn + w); } }
      // holding someone up: one move to cover the inside before the braking zone
      const b = c.behind, was = c.guard, left = zone.d * ds / v; c.guard = false;
      // someone is already coming past: hold your line and leave them a car's width, all the way to the corner
      const rush = b && b.move && b.move.of === c.id && !PR.length && c.bGap < 6 + 1.6 * Math.max(0, b.v - c.v);
      if (rush) { busy = true; for (let q = 2; q < Math.min(H - 4, zone.turn); q++) { const w = TL[(i0 + q) & M] - 2 * ROOM; if (b.move.side > 0) P.hi[q] = Math.min(P.hi[q], w); else P.lo[q] = Math.max(P.lo[q], -w); } }
      if (b && !rush && !PR.length && !this.slow && ((c.stance === 0 && (c.wary || (c.player && !c.auto))) || c.block === b.id) && c.bGap < 0.38 * c.v && left > 0.3 && left < 3.2 && (was || (left > 1.2 && c.bGap > 7)) && c.a > -4 && this.yieldTo(c, b) !== c) {
        busy = c.guard = true; for (let q = 6; q < zone.d + 3; q++) { const s = zone.sign * lim * 0.12; if (zone.sign > 0) P.lo[q] = Math.max(P.lo[q], s); else P.hi[q] = Math.min(P.hi[q], s); }
      }
      // letting someone go: off line on the straight, and off the throttle
      const wave = [b, ...c.near].find(o => o && this.yieldTo(c, o) === c && Math.abs(this.rel(c, o)) < 0.9 * c.v); c.waving = wave && !this.slow ? 1 : 0;
      if (c.waving && !PR.length && zone.d > 8) { busy = true; const m = wave.move, side = m && m.of === c.id ? -m.side : Math.abs(c.n) > 1.2 ? Math.sign(c.n) : -zone.sign;      // away from the side the other driver has picked
        for (let q = 6; q < Math.min(zone.d, H - 4); q++) { const s = side * Math.max(lim * 0.45, Math.min(lim * 0.8, side * c.n)); if (side < 0) P.hi[q] = Math.min(P.hi[q], s); else P.lo[q] = Math.max(P.lo[q], s); } }

      const settle = () => { for (let q = 2; q < H; q++) { const r = reach(q), y = init(q - u); P.lo[q] = Math.min(P.lo[q], y + r); P.hi[q] = Math.max(P.hi[q], y - r); if (P.lo[q] > P.hi[q]) P.lo[q] = P.hi[q] = (P.lo[q] + P.hi[q]) / 2; } };
      const path = () => P.solve(i0, c.v, new Float64Array(H + 4), init(-1 - u), init(-u), init(1 - u));
      settle(); const lo0 = Float64Array.from(P.lo), hi0 = Float64Array.from(P.hi);
      const off = c.n - at(h, f), turned = Math.abs(slope - (h[(i0 + 1) & M] - h[i0]) / ds);
      let way = !busy && Math.abs(off) < 0.35 && turned < 0.03 ? P.straight(i0) : path();

      // a move on the car ahead
      const a = this.target(c); let go = null; c.eager = !!a && (c.stance > 0 || this.fumbled(a)) && this.yieldTo(a, c) !== c;
      if (a) {
        const free = this.yieldTo(a, c) === a || a.v < 0.72 * c.v, now = this.rel(a, c), tau = now / v, gift = this.fumbled(a), brave = c.brave + (gift ? 1.5 : 0) + (a.ahead && a.aGap < a.v * 0.8 ? 4.5 : 0), run = this.straightLeft(i0) * ds / v, on = c.move && c.move.of === a.id;   // run: seconds left before braking. Stuck in a queue, a driver takes the chances there are
        const bent = Math.max(Math.abs(c.kc), Math.abs(P.home.k[(i0 + 7) & M])) * v * v > (gift ? 24 : 14) && !free;      // busy with a corner: finish it first
        if (c.move && !on) c.move = null;
        if (free ? tau < 1.6 : on || (!bent && run > 0.3 && (now < LEN + (gift ? 22 : 10) + 1.5 * Math.max(0, c.v - a.v) || (run < 1.8 && now < LEN + 18)))) {
          const k = clamp(Math.min(this.straightLeft(i0), H - 8), 4, H - 8), more = this.straightLeft(i0) - k;
          for (const sg of on ? [c.move.side, -c.move.side] : [zone.sign, -zone.sign]) {
            if (on && (go || (sg !== c.move.side && now - LEN < 3 + 1.3 * Math.max(0, c.v - a.v)))) break;                                                                        // only switch sides if this one has closed, and never at the last moment
            P.lo.set(lo0); P.hi.set(hi0);
            const gap = now - LEN - 1, from = Math.max(3, Math.round(Math.max(6, c.v * clamp(gap / Math.max(0.5, c.v - a.v), Math.min(0.55, gap / c.v), 1)) / ds)),      // be beside it by the time it is caught, up to a second from now
              must = Math.min(zone.turn, from + Math.round((on ? 0.8 : 1.6) * c.v / ds)), till = Math.min(H - 4, zone.d * ds / v < 2.5 ? zone.turn + 2 : from + Math.round(2.6 * c.v / ds)); let fits = true, shut = false;
            for (let q = from; q < till; q++) { const j = (i0 + q) & M, w = a.plan.n[j], W = TL[j]; if (PR.length && (sg > 0 ? w + 2 * ROOM > hi0[q] + 0.25 : w - 2 * ROOM < lo0[q] - 0.25)) shut = true; if (sg > 0) { if (w + 2 * ROOM > W + 0.2 && q < must) fits = false; P.lo[q] = Math.max(P.lo[q], Math.min(w + 2 * ROOM, W - 0.1)); } else { if (w - 2 * ROOM < -W - 0.2 && q < must) fits = false; P.hi[q] = Math.min(P.hi[q], Math.max(w - 2 * ROOM, -W + 0.1)); } }
            if (shut || (!fits && !free)) continue;                                                      // no room, or someone is already there
            settle(); const p = path(), keep = c.cond.drag; c.cond.drag = c.tm.drag * (1 - TOW * c.tow * 0.6) * (c.drs ? DRS_DRAG : 1);
            const T = P.pace(i0, p, c.cond, c.v, this.time, false), V = P.V[k]; c.cond.drag = keep;
            let back = (T[k] - a.plan.at[(i0 + k) & M]) * V; const inside = sg === zone.sign;                 // metres behind when the braking starts
            if (more > 0 && back < now) back -= (now - back) / k * more * GAIN;                          // a longer straight than the plan covers: the run keeps building
            const need = free ? 60 : (inside ? DIVE : -1.5) + brave * 1.6 + (on ? (run > 0.7 ? 60 : 3) : 0) - (a.guard ? 1 : 0) + (gift ? 10 : 0) + this.outbrake(c, a, zone.apex), score = back - (inside ? 4 : 0);
            if (this.dbg) this.dbg(c, a, { sg, back, need, tau, k, more, inside, score, p });
            if (back < need && (!go || score < go.score)) go = { side: sg, p, score };
          }
        }
        if (go) { way = go.p; if (!c.move || c.move.side !== go.side) c.move = { of: a.id, side: go.side, t: this.time }; } else c.move = null;
      } else c.move = null;
      P.pace(i0, way, c.cond, c.v, this.time, true);
      if (c.held && !c.move) { const o = this.cars[c.held], A = P.at, B = o.plan.at; for (let q = 1; q < H; q++) { const j = (i0 + q) & M; if (B[j] > this.time - 1 && A[j] < B[j] + c.hw) A[j] = B[j] + c.hw; } }   // stuck in a queue: say so to the cars behind
    },
    target(c) {                                                // who could this car try to pass?
      if (this.held(c) || this.time - this.green < 2.5 || c.join > 0 || c.state !== 'race') return null;
      for (const o of c.fwd) { const g = this.rel(o, c); if (g > 1.7 * c.v) return null; if (o.join > 0 || this.pairs[pairKey(c, o)]) continue; if (this.holds(c, o)) return null; return o; }
      return null;
    },
    fumbled(o) { return this.time - o.erred < 6; },            // slow out of the last corner: go for it
    holds(c, o) { return c.team === o.team && c.keep && Math.abs(c.D - o.D) < this.track.L / 2; },      // team order: hold position

    newCorner(c, idx) {
      c.cornerIdx = idx; const r = this.r;
      c.form = clamp(1 + (c.form - 1) * 0.9 + r.gauss() * 0.0009 * (1.7 - c.steady), 0.99, 1.006);
      const foe = c.rival >= 0 && [c.ahead, c.behind].some(o => o && o.id === c.rival) ? 1 : 0;      // old scores to settle
      c.brave = (c.skill - 0.85) * 2 + (c.stance - 1) * 0.7 + c.mood * 0.3 + foe * 0.6 + r.gauss() * 0.5 + 0.4;
      c.wary = r() < 0.25 + c.mood * 0.1 + foe * 0.35; if (!c.player || c.auto || this.quali) this.useBattery(c);
      const y = c.tyre, next = this.track.corners[idx], off = Math.abs(c.n - c.plan.home.n[this.node(c.D)]) > 1.5 ? this.marb[this.node(c.D) >> 3] : 0;
      // A front wheel stops turning on the brakes: a puff of smoke and a flat spot. Likelier on cold or worn tyres, close behind someone, or on loose rubber.
      if (!c.pit && c.state === 'race' && !c.cruise && !this.slow && next.speed < 45 && this.time - this.green > 8 && r() < 0.0011 * RM.PACE[c.pace].risk * (4 - 3.33 * c.steady) * (1 + 6 * Math.max(0, 0.78 - y.heat) + 3 * Math.max(0, y.wear - 0.7)) * (c.move || c.near.length ? 2.2 : 1) * (1 + 1.5 * off) * (1 + this.wet)) this.lockUp(c, next.sign, r.range(0.08, 0.35));
      const p = (this.quali ? c.cruise ? 0 : 0.0012 : 0.00042) * RM.PACE[c.pace].risk * (4.8 - 4.15 * c.steady) * (1 + 7 * Math.max(0, c.tyre.wear - 0.75)) * (1 + 1.4 * this.wet) * (1 + 0.6 * c.dirty) * (1 + 2 * off) * (c.stance === 2 ? 1.3 : 1) * (c.near.length ? 1.5 : 1) * (1 + c.dmg);
      if (this.slow || this.time - this.green < 12 || c.pit || c.state !== 'race') return;
      if (r() > p * this.often) { this.fumble(c, idx, next); return; }
      if (r() < 0.10) return this.retire(c, r() < 0.5 ? 'spins into the barrier' : 'slides off and is beached in the gravel', true);
      if ((y.wear > 1 || Math.max(...y.flat) > 0.8) && r() < 0.25) return this.puncture(c);
      if (r() < 0.12) this.hurt(c, r.range(0.3, 0.7));
      c.slipT = r.range(0.7, 1.5); c.slip = r.range(0.80, 0.9); for (let q = 0; q < 4; q++) y.w[q] += 0.03;          // brakes too late: arrives too fast for the grip there is, and runs wide
      const lock = r() < 0.5; if (lock) this.lockUp(c, next.sign, r.range(0.2, 0.55), true);
      if (c.player || r() < 0.4) this.say(c.name + (lock ? ` locks up, flat-spots the ${RM.CORNERS[next.sign > 0 ? 0 : 1]} tyre and runs wide.` : ' has a slide and loses time.') + (c.wing > 0.25 ? ' The front wing is damaged.' : ''), 'warn', c);
    },

    /* Small mistakes, a few for each driver in a race: too much throttle and the rear wheels spin, or the
     * front washes out at the apex and the car runs wide. Either way the car is slow onto the next straight, and anyone
     * close behind can go for it. Rare for a calm driver alone, likelier with someone filling the mirrors,
     * in dirty air, in the wet, on tyres past their best and when pushing, and bigger with cars both ahead and behind. `c.oops` is one waiting to happen
     * at corner `at`, and then happening until `end`. */
    fumble(c, idx, next) {
      const y = c.tyre, b = c.behind, near = b && c.bGap < c.v ? 1 - c.bGap / Math.max(20, c.v) : 0; if (next.speed > 66 || c.cruise || c.oops) return;
      const p = 0.0026 * Math.min(2, 0.5 + this.straightLeft(next.to) * this.track.ds / 220) * (4.7 - 4.33 * c.steady) * (0.4 + 0.6 * RM.PACE[c.pace].risk) * (1 + 2.4 * near) * (1 + 0.8 * c.dirty) * (1 + 1.3 * this.wet) * (1 + 3 * Math.max(0, y.wear - 0.55) + 3 * Math.max(0, 0.78 - y.heat) + 4 * Math.max(0, Math.max(...y.h) - 1.03)) * (c.near.length ? 1.4 : 1) * (c.stance === 2 ? 1.5 : 1) * (1 + 0.5 * c.dmg);
      if (this.r() > p * this.often) return; const u = this.r(), shut = near > 0.2 && c.ahead && c.aGap < c.v * 1.1 ? 2.3 : 1; c.oops = { at: idx, size: Math.round((0.3 + 0.7 * u * Math.sqrt(u)) * shut * 100) / 100, wide: this.r() < 0.5, end: 0 };
    },
    // The mistake itself, from the apex on. Returns the share of the usual drive that reaches the road.
    slipping(c, f) {
      const o = c.oops, C = this.track.corners[o.at], past = ((Math.floor(f) - C.apex) % N + N) % N; if (this.slow || c.pit || c.slipT > 0) { c.oops = null; return 1; }
      if (!o.end) {
        if (past > 60) { if (past < N / 2) c.oops = null; return 1; } o.end = this.time + Math.min(3, 1 + (o.wide ? 1.1 : 1.8) * o.size); c.erred = this.time; this.slips++; const b = c.behind, turn = `turn ${C.no}`, did = o.wide ? `runs wide at ${turn}` : `gets wheelspin out of ${turn}`;
        for (let q = 2; q < 4; q++) { c.tyre.w[q] += 0.006 * o.size; c.tyre.h[q] += 0.03 * o.size; } if (o.size > 0.5 && !o.wide) c.lock = 0.3;
        if (!this.quali && c.player && o.size > 0.6) this.say(`${c.name} ${did} and loses time.`, 'warn', c); else if (!this.quali && b && b.player && c.bGap < 0.9 * c.v && o.size > 0.35 && this.time - (b.tipT || -99) > 45) { b.tipT = this.time; this.say(`${c.name} ${did}. A chance for ${b.name}.`, 'good', b); }
      }
      const left = o.end - this.time; if (left <= 0) { c.oops = null; return 1; } return 1 - Math.min(0.82, o.wide ? 0.35 + 0.35 * o.size : 0.4 + 0.4 * o.size) * Math.min(1, left / 0.35);
    },

    lockUp(c, sign, much, told) {                              // the inside front has the least weight on it, so that is the one that locks
      const q = sign > 0 ? 0 : 1, F = c.tyre.flat; F[q] = Math.min(1, F[q] + much); c.lock = 0.7; if (!told && c.player && !this.quali && F[q] > 0.15) this.say(`${c.name} locks a wheel. Flat spot on the ${RM.CORNERS[q]} tyre.`, 'warn', c);
    },

    /* How fast the traffic lets this car go at a point just ahead. Following is judged in time, not
     * metres: the car behind copies the speed the car in front had at the same place, a set time
     * later, so both brake at the same board and the gap closes up in slow corners as it does in life. */
    traffic(c, f, look, dt) {
      const t = this.track, ds = t.ds; let lim = 200; c.held = 0;
      // the gap that leaves daylight at the slowest point coming up, opened gradually on the way there
      const E = c.plan.env, B = c.fwd.length && this.rel(c.fwd[0], c) < c.v * 1.2 ? c.fwd[0].plan.env : E, i = Math.floor(f), v = Math.max(8, c.v), n = Math.min(76, Math.ceil(v * 5 / ds)); let hw = c.eager && Math.abs(c.kc) < 1 / 600 && this.straightLeft(i) * ds > 60 ? RUNUP : c.cap > 0 || this.time - this.green < 8 ? 0.12 : HEADWAY;      // lining up a pass: use the slipstream to close right up
      const ease = this.slow ? this.slow.k : 1, room = LEN + (this.slow ? 5.5 : 3.8);      // under caution corners are taken slower still, so the same daylight takes longer to open
      for (let q = 0; q < n; q += 2) { const j = (i + q) & M, e = Math.min(Math.min(E[j], B[j]) * ease, v + 3 + q * ds * 0.3), need = room / Math.max(5, e) - 0.055 * Math.max(0, q * ds / v - 1.3); if (need > hw) hw = need; }
      if (this.slow) hw = Math.max(hw, this.slow.gap); if (c.state === 'done') hw *= 2; c.hw = hw;
      const squeeze = 1 - c.n * at(t.kr, f);                     // the inside of a bend is shorter than the middle of the road
      const grab = CAP * RM.brakeAcc(c.cond, v, Math.abs(c.kc), 0, 0);      // how hard it could still brake: not much in mid-corner
      let k = 0;
      for (const o of c.fwd) {
        const g = this.rel(o, c) * (this.rel(o, c) < 25 ? squeeze : 1); if (g <= 0) continue; if (g > Math.max(40, c.v * 1.5) || ++k > 4) break;
        const pr = this.pairs[pairKey(c, o)], sep = Math.abs(o.n - c.n), then = Math.abs(at(c.plan.n, (o.s + Math.max(0, g - LEN) * 0.7) / ds) - at(o.plan.n, (o.s + Math.max(0, g - LEN) * 0.7) / ds));
        const beside = sep > WID + 0.3, clear = beside && (then > WID + 0.1 || g < LEN + 2), going = c.move && c.move.of === o.id;
        if (!(pr && pr.yields === c.id)) {
          if (pr && beside) continue;
          if (o.join > 0 && (beside || o.pit)) continue;
          if (beside && then > WID + 0.3 && this.time - this.green < 6 && c.D < 400) continue;             // off the line: only the car in your own row matters
          if (going && then > WID) { const need = WID + 0.55 - sep; if (need > 0) { const w = o.v + (g - LEN - 1.4) / (0.2 + Math.sqrt(need / 2)); if (w < lim) lim = w; } continue; }   // pulling out: be clear before arriving
          if (clear && o.v > c.v * 0.8 && g < LEN + 2) continue;
        } else if (this.bunched && beside && then > WID + 0.1) {               // giving way with clear road ahead of you: drop back over the time there is, there is no need to brake for it
          const z = this.brakingZone(c, i), w = o.v - clamp((LEN + 2.5 - g) / Math.max(0.7, z.d * ds / v + 0.4), 0, 7); if (w < lim) { lim = w; c.held = o.id; } continue;
        }
        // running beside somebody else, with this one a lane away: closer is safe, and leaves the fight to be finished
        const lane = !this.slow && !this.bunched && !pr && beside && then > WID + 0.2 && c.near.some(x => { const q = x !== o && Math.abs(x.n - c.n) > WID && this.pairs[pairKey(c, x)]; return q && q.yields !== c.id; }), gapT = lane ? Math.min(hw, Math.max(0.13, hw - 0.2)) : hw;
        const a = Math.floor(f + look) & M, T0 = at(o.tT, f), part = f + look - Math.floor(f + look), gone = clamp((o.s / ds - a + N) % N, 0.25, 1);
        const v0 = o.tV[(a + 1) & M] > 0 ? at(o.tV, f + look) : o.tV[a] + (o.v - o.tV[a]) * Math.min(1.5, part / gone);      // where it has not been yet, go by its last lap, or on the first lap by its speed right now
        const fresh = o.tT[a] > 0 && this.time - o.tT[a] < 6 && this.time - T0 < 6 && T0 > 0;
        let w;
        if (fresh && g > 0.5) { const tau = this.time - T0; w = v0 * clamp(1 + (tau - gapT) / (tau < gapT ? 0.75 : c.move || c.eager || !this.bunched ? 0.7 : CLOSE), DROP, 3); }      // a gap is closed over a couple of seconds, not with a burst of speed
        else { const want = Math.max(LEN + 1.6, gapT * o.v); w = Math.max(g < LEN + 1.6 ? 0 : o.v * DROP, o.v + (g - want) * 0.9); }      // so close that it has not passed the point ahead yet: the same gap, judged in metres
        if (pr && pr.yields === c.id && g < LEN + 1.5) w = Math.min(w, o.v - 1.5);
        w = Math.min(w, o.v + Math.sqrt(2 * grab * Math.max(0, g - LEN - 1.1)) - Math.max(0, LEN + 1.1 - g) * 2);   // never closer than the brakes can cope with
        if (o.a < -2 && o.v < c.v + 3) { const T = Math.min(LOOK, o.v / -o.a, Math.max(0, o.v - this.floor(o)) / -o.a), e = o.v + o.a * T, d = g - LEN - 1.1 + (o.v + e) / 2 * T - 0.12 * e; w = Math.min(w, Math.sqrt(e * e + 2 * grab * Math.max(0, d))); }   // it is still slowing: be ready for where it will be
        if (w < lim) { lim = w; c.held = o.id; }
      }
      for (const o of c.near) { const p = this.pairs[pairKey(c, o)], g = this.rel(o, c); if (p && p.yields === c.id && g <= 0) lim = Math.min(lim, Math.max(!this.bunched ? o.v * 0.95 : o.v - clamp((LEN + 2.5 - g) / Math.max(0.7, this.brakingZone(c, i).d * ds / v + 0.4), 1, 7), 0.8 * at(E, f + look))); }
      return lim;
    },

    // The speed a braking car is braking for: its corner, or the slowest car just ahead of it.
    floor(o) { const E = o.plan.env, i = this.node(o.D); let v = E[i]; for (let q = 2; q < 14; q += 2) v = Math.min(v, E[(i + q) & M]); for (let q = 0; q < 2 && q < o.fwd.length; q++) if (this.rel(o.fwd[q], o) < 30) v = Math.min(v, o.fwd[q].v); return v; },

    // The first lap, and half a minute after a safety car.
    get bunched() { const t = this.time - this.green; return !this.quali && (t < 75 || (this.restart > 0 && this.time - this.restart < 30)); },

    /* A corner only takes so many cars a second. When the field arrives in one bunch, as it does at
     * the start, everyone can see that. Each driver works out when there will be room for them at the
     * corner and picks one steady speed for the straight that gets them there at that moment, instead
     * of racing up to the queue and standing on the brakes. c.cap is that speed. */
    fileIn(run) {
      const t = this.track, ds = t.ds, m = run.length; for (const c of run) { c.cap = 0; c.late = 0; } if (this.slow || m < 2 || !this.bunched) return;
      let from = 0, most = 0; for (let i = 0; i < m; i++) { const g = ((run[(i + 1) % m].s - run[i].s) + t.L) % t.L; if (g > most) { most = g; from = i; } }      // start with a car that has clear road ahead
      let goal = -1, there = 0;                                // the corner the group is heading for, and when the last car so far gets there
      for (let k = 0; k < m; k++) {
        const c = run[(from - k + m) % m], o = k ? run[(from - k + 1 + m) % m] : null; if (c.pit || c.state !== 'race') { goal = -1; continue; }
        const i0 = this.node(c.D), z = this.brakingZone(c, i0); let far = z.apex; if (z.corner < 0) { far = this.straightLeft(i0) + 14; if (far > 130) { goal = -1; continue; } }
        const at = (i0 + far) & M, chain = o && goal >= 0 && Math.abs(((at - goal + N + 512) & M) - 512) < 6 && this.rel(o, c) < 90, end = chain ? (goal - i0 + N) & M : far; if (!chain) goal = at;
        let T = this.runTo(c, i0, end, 200);
        if (chain) {
          const p = this.pairs[pairKey(c, o)], slot = there + (p && p.wide && t.ref.v[goal] < 64 && this.rel(o, c) < 4.6 ? 0.09 : (LEN + 4.6) / Math.max(12, t.ref.v[goal]));
          c.late = slot - T; if (c.late > 0.04 && far * ds > 30) { let lo = 12, hi = 95; for (let q = 0; q < 7; q++) { const x = (lo + hi) / 2; if (this.runTo(c, i0, end, x) > slot) lo = x; else hi = x; } c.cap = hi; T = slot; } else T = Math.max(T, slot);
        }
        there = T;
      }
    },
    // Seconds from here to a point ahead without going faster than `cap`.
    runTo(c, i0, n, cap) {
      const V = this.track.ref.v, ds = this.track.ds; let v = Math.max(6, c.v), T = 0;
      for (let q = 1; q <= n; q += 2) { const top = Math.min(V[(i0 + q) & M], cap), a = v > top ? -(top < cap ? 45 : 5) : Math.min(13, 950 / v) - 0.0016 * v * v, w = v * v + 4 * a * ds; v = a < 0 && top < cap ? Math.max(top, Math.sqrt(Math.max(36, w))) : a < 0 ? Math.max(cap, Math.sqrt(Math.max(36, w))) : Math.min(top, Math.sqrt(Math.max(36, w))); T += 2 * ds / v; }
      return T;
    },

    drive(run, i, dt) {
      const c = run[i], t = this.track, L = t.L, k = c.cond, Q = c.plan, ds = t.ds, f = c.s / ds, old = c.v, racing = c.state === 'race';
      this.condition(c); if (c.join > 0) { c.join -= dt; if (old > 0.8 * at(Q.home.v, f)) c.join = Math.min(c.join, 1); }
      const kv = at(t.kv, f), sl = at(t.sl, f), ahead = Math.max(5, old * 0.14), look = (ahead + old * 0.05) / ds;
      let lim = 95, stop = false;
      if (!c.pit) {
        lim = at(Q.env, f + look) * c.form;
        if (c.slipT > 0) { c.slipT -= dt; lim *= 1 + 0.06 * (1 - c.slip) * 5; }
        if (this.slow) lim = Math.min(lim * this.slow.k, this.slow.top);
        if (c.state === 'done') { c.coolK = Math.max(0.68, (c.coolK || 1) - 0.06 * dt); lim = Math.min(lim * c.coolK, 55 + 40 * Math.max(0, c.coolK - 0.68) / 0.32); }
        if (c.waving && !c.flat && old > 38 && t.ref.v[Math.floor(f) & M] > 45) lim = Math.min(lim, old - 1.2);
        if (c.lets >= 0 && !this.slow) { const g = this.rel(c, this.cars[c.lets]); if (g > 0.8 * c.v) lim *= 0.9; }      // told to let a team-mate by: ease off until they arrive
        if (c.cruise) lim = this.cruiseLimit(c, lim);
        if (c.flat) { c.flatV = Math.max(48, c.flatV - 7 * dt); lim = Math.min(lim, c.flatV); }                // backs off gently: others are close behind
        if (c.cap > 0 && c.cap < lim) lim = Math.min(lim, Math.sqrt(Math.max(1, old * old + 2 * (ahead + old * 0.05) * clamp((c.cap - old) / 0.6, -5, 14))));      // a lift, never a stamp on the brakes
        lim = this.behindSafetyCar(c, Math.min(lim, this.traffic(c, f, look, dt)));
      }
      const pit = this.pitDrive(c, run, lim, dt); lim = pit.lim; stop = pit.stop;
      if (this.time - this.green < c.react) lim = 0;

      // the pedals: decide on an acceleration, then move towards it no faster than a foot can
      const o = this.o || (this.o = { drive: 0 }), grip = c.slipT > 0 ? c.slip : 1, kap = Math.abs(c.kc), g0 = k.grip; k.grip *= grip;
      let full = RM.driveAcc(k, old, kap, o, kv, sl); const brake = RM.brakeAcc(k, old, kap, kv, sl) * 1.06, drag = RM.HALF_RHO * PH.CdA * k.drag * old * old / k.mass + (old > 1 ? PH.roll * PH.G : 0) + PH.G * sl, pk = RM.peak(k, old, kv); k.grip = g0;
      if (this.time - this.green < 3.5) full *= c.launch; if (c.oops && full > 0) full *= this.slipping(c, f);
      const near = stop ? Math.max(0.25, pit.dist) : ahead + old * 0.05;
      let want = clamp((lim * lim - old * old) / (2 * near), -brake, full); if (lim <= 0 && old < 1.2) want = -old / dt;
      if (pit.queue < lim || (stop && pit.queue < old)) { want = Math.min(want, clamp((pit.queue * pit.queue - old * old) / (2 * Math.max(0.25, old * 0.12)), -brake, full)); if (pit.queue < 0.3 && old < 1.2) { lim = 0; want = -old / dt; } }      // behind another car in the pits: match it now, not further on
      const coast = -drag, now = c.a;
      let a; if (want < now) a = Math.max(want, now - (now > coast ? 190 : 420) * dt); else a = Math.min(want, now + (now < coast ? 300 : 55) * dt);
      if (lim <= 0 && old < 1.2) a = want;
      a = clamp(a, -brake, full); let v = Math.max(0, old + a * dt); if (old === 0 && v === 0) a = 0; c.a = a;
      const push = a + drag; c.thr = push > 0.02 ? clamp(push / Math.max(1, o.drive), 0, 1) : 0; c.brk = push < -0.8 ? clamp(-push / brake, 0, 1) : 0;

      // the wheel: follow the planned path, steering back towards it if the car has drifted
      let kc = 0; const s0 = c.D;
      if (c.pit) { c.v = v; c.D += (old + v) / 2 * dt; c.s = ((c.D % L) + L) % L; const was = c.n; this.pitPath(c); c.psi = v > 0.5 ? clamp((c.n - was) / Math.max(0.02, c.D - s0), -0.5, 0.5) : c.psi; c.kc = 0; }
      else {
        const g = f + old * STEER / ds, q = Math.floor(g) & M, slope = m => (Q.n[(m + 1) & M] - Q.n[(m - 1) & M]) / (2 * ds), u = g - Math.floor(g), sp = slope(q) * (1 - u) + slope(q + 1) * u, kr = at(t.kr, f);
        const far = old * STEER, turn = c.kc - kr / Math.max(0.4, 1 - c.n * kr), n1 = c.n + Math.sin(c.psi) * far + turn * far * far / 2, p1 = c.psi + turn * far;   // where the wheel movement will take effect
        const ell = clamp(old * ELL, 5.5, ELL * 75), e = at(Q.n, g) - n1, ep = Math.atan(sp / Math.max(0.4, 1 - n1 * kr)) - p1;
        kc = at(Q.k, g) + e / (ell * ell) + 2 * ep / ell; if (c.oops && c.oops.wide && c.oops.end) kc -= at(Q.k, g) * (0.05 + 0.09 * c.oops.size) * clamp((c.oops.end - this.time) / 0.4, 0, 1);      // the front washes out and the car runs wide
        // arriving too fast: ease the steering to free some grip for the brakes, and run a little wide
        const hot = clamp((old / Math.max(5, at(Q.env, f)) - 1.01) * 10, 0, HOT), top = Math.min(0.09, pk * grip * Math.sqrt(1 - hot * hot) / Math.max(25, old * old)), rate = Math.min(0.22, 170 / Math.max(100, old * old)) * dt;
        kc = clamp(kc, c.kc - rate, c.kc + rate); if (old < 3) kc = clamp(kc, -0.02, 0.02); c.kc = kc = clamp(kc, -top, top); c.v = v;
        for (let h = 0; h < 2; h++) { const vm = (old + v) / 2, sd = vm * Math.cos(c.psi) / Math.max(0.3, 1 - c.n * at(t.kr, c.D / ds % N + N)); c.D += sd * dt / 2; c.n += vm * Math.sin(c.psi) * dt / 2; c.psi += (vm * kc - at(t.kr, c.D / ds % N + N) * sd) * dt / 2; }
        c.psi = clamp(c.psi, -0.8, 0.8); this.offRoad(c, dt);
      }
      c.ax = (c.v - old) / dt; c.ay = v * v * kc; c.kap = kc; c.use = Math.min(1, Math.abs(c.ay) / pk);

      // fuel and battery
      const need = Math.max(0, Math.min(o.drive, push)), E = RM.ERS[c.ers];
      if (c.fuel > 0 && racing) {
        c.fuel -= (need * k.mass * old * Math.min(1, 1 / k.power) * PH.burnPerJ * t.fuelScale * RM.ENGINE[c.engine].burn + 0.004) * dt;
        if (c.fuel <= 0) { c.fuel = 0; if (!this.flag) this.say(c.name + ' is out of fuel!', 'bad', c); }
      }
      if (E.kw > 0 && !c.canBoost) c.soc += c.brk > 0 ? 0.20 * dt : 0; else if (E.kw > 0 && c.thr > 0.95 && old > 25) c.soc -= E.kw / 1e3 * dt; else c.soc += (c.brk > 0 ? 0.20 : c.thr > 0.9 ? E.store : E.store * 1.4) * dt;
      if (c.soc <= 0) { c.soc = 0; if (c.ers === 2) { c.ers = 0; if (c.player && racing) this.say(c.name + ': battery empty, recharging.', 'info', c); } } else if (c.soc > RM.BATTERY) c.soc = RM.BATTERY;
      // tyres
      const y = c.tyre, T = RM.TYRES[y.c], rate = RM.wearRate(v, c.ay, c.ax), work = rate / (t.ref.wear / t.ref.time);
      const dw = rate * dt / t.ref.wear * t.abrasion / T.life * RM.PACE[c.pace].wear * RM.tyreWearMul(y.c, this.wet) * (2.2 - 1.37 * c.steady) * c.tm.care * (1 + 0.08 * c.dirty);
      const warm = 0.62 + (RM.PACE[c.pace].wear - 1) * 0.16 + 0.05 * c.dirty - 0.12 * this.wet * (T.wet ? 0 : 1), W = y.w, Y = y.h, share = RM.tyreShare(c.ay, c.ax, SHARES), box = c.pit && c.pit.phase === 'stop';
      let most = 0, all = 0, heat = 0, hottest = 0;
      for (let q = 0; q < 4; q++) {                            // too hot and the surface blisters, which never heals; a flat spot wears faster
        W[q] += dw * share[q] * (1 + 0.5 * y.flat[q]) + (Y[q] > 1.03 ? (Y[q] - 1.03) * 0.009 * dt : 0); all += W[q]; if (W[q] > most) most = W[q];
        Y[q] += (clamp(warm + 0.36 * Math.min(work * (0.55 + 0.45 * share[q]), 2.4), 0.3, 1.4) - Y[q]) * dt / 30 * T.warm; if (box && Y[q] < 0.55) Y[q] = 0.55; heat += Y[q]; if (Y[q] > hottest) hottest = Y[q];
      }
      y.wear = (0.6 * all / 4 + 0.4 * most) / t.skew; y.heat = heat / 4;
      if (!T.wet && racing) { if (c.pace >= 2 && y.heat < 0.76 && !c.pit && !c.cruise && !this.slow) y.grain = Math.min(1, y.grain + (0.80 - y.heat) * 0.16 * dt); else if (y.grain > 0 && y.heat > 0.8) y.grain = Math.max(0, y.grain - (c.pace < 2 ? 0.006 : 0.003) * dt); }
      // the road under it: rubber goes down on the line and rolls off to the side
      if (!c.pit) { const g = (Math.floor(f) & M) >> 3, off = Math.abs(c.n - at(Q.home.n, f)); if (off < 1.4) { const dry = 1 - this.wet; this.rub[g] += 0.0042 * (1 - this.rub[g]) * dry * dt; this.marb[g] += 0.0036 * Math.min(2, work) * (1 - this.marb[g]) * dry * dt; if (y.pick > 0) y.pick = Math.max(0, y.pick - 0.05 * dt); } else if (off > 1.8 && this.marb[g] > 0.01) { y.pick = Math.min(1, y.pick + 0.35 * this.marb[g] * dt); this.marb[g] *= 1 - 0.3 * dt; } }
      if (c.lock > 0) c.lock -= dt;
      // leave a trace of when and how fast the car passed each point, for whoever is behind
      { const f0 = s0 / ds, f1 = c.D / ds; for (let q = Math.floor(f0) + 1; q <= f1; q++) { const u = (q - f0) / Math.max(1e-6, f1 - f0), j = ((q % N) + N) & M; c.tT[j] = this.time - dt * (1 - u); c.tV[j] = c.pit ? 0 : old + (v - old) * u; if (c.pit) c.tT[j] = 0; } }
      c.trace[Math.floor(f) & M] = v;
      if (!racing) return;
      this.checkpoints(c, s0);
      if (c.state !== 'race') return;
      if (Math.floor(s0 / L + 0.22) < Math.floor(c.D / L + 0.22)) this.call(c);
      if (c.fuel <= 0 && c.v < 9 && !c.pit) this.retire(c, 'runs dry and pulls off', false);
      else if (!c.pit && this.r() < 1.0e-6 * c.tm.fail * this.often) this.retire(c, this.r.pick(['has a gearbox failure', 'loses hydraulic pressure', 'has an engine failure']), true);
    },
    offRoad(c, dt) {                                           // run-off is slippery and slow
      const edge = this.track.half[this.node(c.D)] + 0.3, over = Math.abs(c.n) - edge; if (over > 0 && !c.wide && this.time - (c.wideT || -9) > 3) { c.wideT = this.time; this.strike(c); } c.wide = over > 0; if (!c.wide) return;
      c.v = Math.max(9, c.v - (3 + 5 * Math.min(1, over / 2)) * dt); if (over > 5) { c.n = Math.sign(c.n) * (edge + 5); c.psi *= 0.7; }
    },

    // Solid cars. A nudge from behind passes speed forward; a rub pushes both sideways.
    touch(run) {
      const t = this.track;
      for (let i = 0; i < run.length; i++) {
        const c = run[i]; if (c.pit) continue;
        for (const o of c.fwd || []) {
          if (this.rel(o, c) > LEN + 1.5) break; if (o.pit) continue; if (Math.abs(o.n - c.n) > 4) continue;
          const p = RM.pose(t, c.D, c.n, c.psi), q = RM.pose(t, o.D, o.n, o.psi), x = RM.overlap(p, q); if (!x) continue;
          const cv = [Math.cos(p.h) * c.v, Math.sin(p.h) * c.v], ov = [Math.cos(q.h) * o.v, Math.sin(q.h) * o.v], hit = -((cv[0] - ov[0]) * x.x + (cv[1] - ov[1]) * x.y);
          const along = Math.abs(Math.cos(q.h) * x.x + Math.sin(q.h) * x.y) > 0.7, i0 = this.node(c.D);
          if (along) { const m = (c.v + o.v) / 2; if (c.v > o.v) { c.v = m - 0.4; o.v = m + 0.2; c.a = Math.min(c.a, 0); } c.D -= x.pen * 0.6; o.D += x.pen * 0.4; }
          else { const sg = Math.sign(x.x * t.nx[i0] + x.y * t.ny[i0]) || 1, d = x.pen / 2 + 0.01; c.n += sg * d; o.n -= sg * d; if (hit > 0) { c.psi += sg * Math.min(0.02, hit / Math.max(20, c.v) * 0.7); o.psi -= sg * Math.min(0.02, hit / Math.max(20, o.v) * 0.7); } }
          this.contact(c, o, Math.max(0, hit), along);
        }
      }
    }
  }));
})(typeof window !== 'undefined' ? window : globalThis);
