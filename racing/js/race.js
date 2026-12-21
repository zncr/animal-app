/* Race simulation: 20 cars integrated in fixed 0.05 s steps. Every car drives its own
 * braking envelope for its current fuel, tyres, engine mode and the weather. */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const N = RM.N, PH = RM.PH, CP = 32;
  RM.DT = 0.05; RM.CAR_LEN = 5.4;

  RM.TEAMS = [
    { name: 'Vantor', col: '#d3122a', alt: '#ffffff', power: 1.010, aero: 1.03, grip: 1.004, crew: 0.9, d: [['Rafe Lindqvist', 'LIN', 0.97, 0.93], ['Tomas Okoro', 'OKO', 0.88, 0.9]] },
    { name: 'Helix GP', col: '#0fa3a3', alt: '#111111', power: 1.012, aero: 1.015, grip: 1.003, crew: 0.85, d: [['Ines Caldeira', 'CAL', 0.95, 0.95], ['Jonah Pryce', 'PRY', 0.84, 0.86]] },
    { name: 'Orbis', col: '#f47a00', alt: '#10214a', power: 1.004, aero: 1.03, grip: 1.002, crew: 0.95, d: [['Mika Sorell', 'SOR', 0.93, 0.85], ['Dario Venn', 'VEN', 0.9, 0.92]] },
    { name: 'Castellan', col: '#1c3fae', alt: '#ffd400', power: 1.006, aero: 1.0, grip: 1.001, crew: 0.8, d: [['Akio Tanabe', 'TAN', 0.91, 0.94], ['Luca Ferrand', 'FER', 0.82, 0.83]] },
    { name: 'Northline', col: '#6f7d88', alt: '#d6ff3f', power: 1.0, aero: 1.005, grip: 1.0, crew: 0.85, d: [['Freya Halvorsen', 'HAL', 0.9, 0.9], ['Ben Achterberg', 'ACH', 0.8, 0.88]] },
    { name: 'Meridian', col: '#e05a9b', alt: '#ffffff', power: 1.002, aero: 0.99, grip: 0.999, crew: 0.75, d: [['Sanna Brisk', 'BRI', 0.86, 0.87], ['Oscar Delacroix', 'DEL', 0.83, 0.8]] },
    { name: 'Tarmac Union', col: '#1f7a3d', alt: '#f4e9c8', power: 0.996, aero: 0.995, grip: 0.999, crew: 0.8, d: [['Hugo Barrow', 'BAR', 0.85, 0.91], ['Yusuf Demir', 'DEM', 0.81, 0.84]] },
    { name: 'Kestrel', col: '#7a3fc4', alt: '#ffffff', power: 0.992, aero: 0.985, grip: 0.998, crew: 0.7, d: [['Clara Novak', 'NOV', 0.87, 0.82], ['Pavel Ruzic', 'RUZ', 0.75, 0.85]] },
    { name: 'Solano', col: '#e8c400', alt: '#222222', power: 0.994, aero: 0.975, grip: 0.997, crew: 0.65, d: [['Mateo Quiroga', 'QUI', 0.83, 0.79], ['Elliot Shaw', 'SHA', 0.76, 0.86]] },
    { name: 'Ardent', col: '#3b3b3b', alt: '#ff4b2b', power: 0.988, aero: 0.97, grip: 0.996, crew: 0.7, d: [['Nia Fairweather', 'FAI', 0.84, 0.84], ['Viktor Lang', 'LAN', 0.72, 0.78]] }
  ];
  RM.TEAMS.forEach(t => { t.care = 1; t.fail = 1; });           // tyre wear and failure rate, improved by development
  RM.PACE = [
    { name: 'Save', grip: 0.970, wear: 0.62, risk: 0.3 }, { name: 'Steady', grip: 0.985, wear: 1, risk: 1 },
    { name: 'Push', grip: 0.993, wear: 1.35, risk: 1.8 }, { name: 'Flat out', grip: 1.0, wear: 1.85, risk: 3.4 }
  ];
  RM.ENGINE = [{ name: 'Lean', power: 0.955, burn: 0.87 }, { name: 'Normal', power: 1, burn: 1 }, { name: 'Rich', power: 1.03, burn: 1.14 }];
  RM.STANCE = ['Defend', 'Normal', 'Attack'];
  RM.POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const drvGrip = p => 0.976 + 0.026 * (p - 0.7) / 0.3;          // roughly half a second a lap from best to worst

  RM.entrants = () => RM.TEAMS.flatMap((tm, ti) => tm.d.map((d, k) => ({ id: ti * 2 + k, team: ti, name: d[0], code: d[1], skill: d[2], steady: d[3] })));

  RM.ERS = [{ name: 'Charge', kw: -45, store: 0.055 }, { name: 'Auto', kw: 0, store: 0 }, { name: 'Boost', kw: 125, store: 0 }];
  RM.BATTERY = 4;                                              // MJ
  const DRS_DRAG = 0.80, LEN = RM.CAR_LEN, NOSE = 6.4;          // NOSE: closer than this counts as alongside

  // Every driver learns the circuit in their own car. Yields after each driver so a page can stay responsive.
  RM.practiceSession = function* (track, seed) {
    const lim = track.width / 2 - RM.EDGE;
    for (const e of RM.entrants()) {
      const tm = RM.CARS[e.team], r = RM.rng(seed * 31 + e.id * 977);
      const car = { mass: PH.dry + 38, grip: 0.985 * tm.grip * drvGrip(e.skill), power: tm.power, aero: tm.aero, drag: 1 };
      const wide = r.range(0.88, 1);                          // everyone starts from a different first guess
      const line = RM.practice(track, track.seedLine.n.map(n => n * wide), car, { rounds: 5, lim: lim - 0.25 * (1 - e.skill) });
      yield { id: e.id, line };
    }
  };
  RM.qualify = function (track, lines, r) {
    return RM.entrants().map(e => {
      const tm = RM.CARS[e.team];
      const c = { mass: PH.dry + 8, grip: tm.grip * drvGrip(e.skill) * (1 + r.gauss() * 0.003), power: tm.power * 1.03, aero: tm.aero, drag: 1 };
      return { id: e.id, time: RM.lapSim(track, lines[e.id], c).time };
    }).sort((a, b) => a.time - b.time);
  };

  class Race {
    // o: { track, lines, laps, seed, grid:[id...], weather, playerTeam, start:{carId:{tyre,fuelLaps}} }
    constructor(o) {
      Object.assign(this, { track: o.track, laps: o.laps, weather: o.weather, playerTeam: o.playerTeam });
      this.r = RM.rng(o.seed); this.time = 0; this.green = 5.2 + this.r() * 1.2; this.phase = 'grid'; this.passes = 0;
      this.vsc = null; this.msgs = []; this.cpT = []; this.flag = false; this.fast = null;
      this.rain = this.weather.rain(0); this.wet = this.rain > 0.1 ? this.rain * 0.9 : 0;
      const t = this.track;
      this.cars = RM.entrants().map(e => {
        const tm = RM.CARS[e.team], pos = o.grid.indexOf(e.id), st = (o.start && o.start[e.id]) || this.aiStart(t);
        const side = pos % 2 ? -1 : 1, D = -(9 + pos * 8), n = side * Math.min(3.2, t.width / 4);
        const car = Object.assign({}, e, {
          tm, D, v: 0, n, pn: n, pD: D, player: e.team === o.playerTeam, auto: false,
          tyre: { c: st.tyre, wear: 0, heat: 0.7, age: 0 }, fuel: Math.min(PH.tank, st.fuelLaps * t.burnLap),
          pace: 1, engine: 1, stance: 1, ers: 1, soc: RM.BATTERY * 0.75, drs: false, drsOK: -1, state: 'race', order: null, stops: 0,
          lapT0: 0, laps: 0, lapTimes: [], best: null, cond: { mass: 0, grip: 1, power: 1, aero: tm.aero, drag: 1 },
          plan: new RM.Planner(t, o.lines[e.id]), think: 0, move: null, brave: 0, form: 1, slip: 0, slipT: 0, cornerIdx: -1,
          react: 0.18 + this.r() * 0.16, grid: pos + 1, pos: pos + 1, cp: -1, thr: 0, brk: 0, pit: null, dirty: 0, tow: 0, sideT: 0,
          blind: this.r.gauss(), stints: [st.tyre], gap: 0, int: 0, ahead: null, aGap: 1e9, near: [], ax: 0, ay: 0, trace: new Float32Array(N), lastTrace: null
        });
        const i0 = this.node(D) - 2; for (let q = -2; q < RM.H + 6; q++) { const j = (i0 + q + N) & (N - 1), u = clamp((q - 14) / 50, 0, 1); car.plan.n[j] = n * (1 - u) + car.plan.home.n[j] * u; }
        return car;
      });
      this.order = this.cars.slice().sort((a, b) => a.grid - b.grid);
      this.cars.forEach(c => this.condition(c));
    }
    aiStart(t) {
      this.plans = this.plans || RM.planRace(t, this.laps, this.wet);
      const lo = this.plans[0].cost, w = this.plans.map(p => Math.exp(-(p.cost - lo) / 6)); let q = this.r() * w.reduce((a, b) => a + b), k = 0;
      while (k < w.length - 1 && (q -= w[k]) > 0) k++;
      const s = this.plans[k].stints[0], maxL = RM.maxFuelLaps(t);
      return { tyre: s.tyre, fuelLaps: Math.min(maxL, Math.max(3, s.laps + Math.round(this.r.gauss() * 0.7)) + 0.4) };
    }
    say(text, kind, car) { this.msgs.push({ t: this.time, lap: this.leadLap(), text, kind: kind || 'info', car: car ? car.id : null }); }
    leadLap() { return clamp(Math.floor(this.order[0].D / this.track.L) + 1, 1, this.laps); }
    node(D) { const L = this.track.L; return Math.floor(((D % L) + L) % L / this.track.ds) % N; }
    x(c) { const L = this.track.L, s = ((c.D % L) + L) % L; return s > L / 2 ? s - L : s; }   // metres from the start line

    condition(c) {                                             // what the car can do right now
      const k = c.cond, y = c.tyre, cold = 0.055 * clamp(1 - y.heat, 0, 1), hot = 0.12 * Math.max(0, y.heat - 1.12);
      k.mass = PH.dry + c.fuel;
      k.grip = c.tm.grip * drvGrip(c.skill) * RM.PACE[c.pace].grip * RM.tyreGrip(y.c, y.wear, this.wet) * (1 - cold - hot) * c.form;
      const kw = c.ers === 2 && c.soc <= 0 ? 0 : RM.ERS[c.ers].kw;
      k.power = c.fuel <= 0 ? 0.02 : c.tm.power * RM.ENGINE[c.engine].power + kw * 1e3 / PH.power;
      k.drag = (1 - 0.28 * c.tow) * (c.drs ? DRS_DRAG : 1);
    }
    paceEstimate(c) { return this.track.lapTime * Math.pow(c.cond.grip / 0.985, -this.track.kGrip) + this.track.kFuel * c.fuel - (c.cond.power - 1) * 18; }

    step() {
      const dt = RM.DT, t = this.track, L = t.L; this.time += dt;
      this.stepWeather(dt);
      if (this.vsc && this.time > this.vsc.until) { this.vsc = null; this.say('Virtual safety car ending. Racing again.', 'flag'); }
      if (this.phase === 'grid' && this.time >= this.green) { this.phase = 'race'; this.cars.forEach(c => { c.lapT0 = this.time; }); this.say('Lights out and away they go!', 'flag'); }
      const run = this.cars.filter(c => c.state === 'race');
      for (const c of this.cars) { c.pD = c.D; c.pn = c.n; }
      for (const c of run) c.s = ((c.D % L) + L) % L;
      run.sort((a, b) => a.s - b.s);
      if (this.phase === 'race') {
        for (let i = 0; i < run.length; i++) this.look(run, i, dt);
        for (const c of run) { c.think -= dt; if (!c.pit && c.think <= 0) { this.decide(c); c.think = c.near.length ? 0.15 : 0.3; } }
        for (let i = 0; i < run.length; i++) this.drive(run, i, dt);
      }
      for (const c of this.cars) if (c.state === 'done') this.cool(c, dt); else if (c.state === 'out') c.outT += dt;
      this.rank();
      if (this.phase !== 'over' && !this.cars.some(c => c.state === 'race')) { this.phase = 'over'; this.say('Chequered flag. Race complete.', 'flag'); }
    }
    stepWeather(dt) {
      const was = this.rain; this.rain = this.weather.rain(this.time);
      const rise = this.rain * 0.013 * Math.max(0, Math.min(1, this.rain * 1.2) - this.wet), dry = this.wet > this.rain * 1.2 ? 0.0032 : 0;
      this.wet = clamp(this.wet + (rise - dry) * dt, 0, 1);
      if (was <= 0.08 && this.rain > 0.08 && this.time > 1) this.say('Rain is falling on the circuit.', 'weather');
      if (was > 0.08 && this.rain <= 0.08) this.say('The rain has stopped. Track starting to dry.', 'weather');
    }

    // Who is around me? Sets the car ahead, cars alongside, slipstream and dirty air.
    look(run, i, dt) {
      const c = run[i], t = this.track, L = t.L, m = run.length, idx = this.node(c.D);
      c.near.length = 0; c.ahead = null; c.aGap = 1e9; c.behind = null; c.tow = c.dirty = 0; c.side = null; if (c.pit) return;
      const beside = this.time - this.green < 5 ? 10.5 : NOSE;     // off the line the field is two by two
      for (let q = 1; q <= Math.min(6, m - 1); q++) {
        const o = run[(i + q) % m]; if (o.pit) continue; const g = (o.s - c.s + L) % L; if (g > 160) break;
        if (g < beside) { c.near.push(o); c.side = c.side || o; } else if (!c.ahead) { c.ahead = o; c.aGap = g - LEN; }
      }
      for (let q = 1; q <= Math.min(5, m - 1); q++) {
        const o = run[(i - q + m) % m]; if (o.pit) continue; const g = (c.s - o.s + L) % L; if (g > 70) break;
        if (g < beside) { c.near.push(o); c.side = c.side || o; } else if (!c.behind) { c.behind = o; c.bGap = g - LEN; }
      }
      if (c.ahead) {
        const inline = clamp(1.25 - Math.abs(c.ahead.n - c.n) / 2.4, 0, 1);
        c.tow = clamp(1 - c.aGap / 75, 0, 1) * inline; c.dirty = clamp(1 - c.aGap / 40, 0, 1) * inline;
      }
      c.sideT = c.side ? c.sideT + dt : Math.max(0, c.sideT - 3 * dt);
      if (t.nextCorner[idx] !== c.cornerIdx) this.newCorner(c, t.nextCorner[idx]);
      // DRS: within a second of the car ahead at the start of the zone, dry track, from lap 2
      const z = t.inDrs[idx];
      if (z < 0) { c.drs = false; c.drsOK = -1; }
      else if (c.drsOK !== z && c.drsOK !== -2 - z) c.drsOK = c.D > L && !this.vsc && this.wet < 0.12 && ((c.ahead && c.aGap < c.v * 1.0) || (c.side && c.side.D > c.D)) ? z : -2 - z;
      c.drs = z >= 0 && c.drsOK === z && !c.brk && !this.vsc && Math.abs(c.kap || 0) < 1 / 500;
    }

    /* Plan the next ~390 m. In clear air that is the driver's own line. Near other cars the corridor
     * narrows, and with a car close ahead the driver compares a pass on each side with staying put. */
    decide(c) {
      const t = this.track, P = c.plan, L = t.L, i0 = this.node(c.D), ds = t.ds, lim = P.lim;
      this.condition(c); if (this.time - this.green < 1) c.tow = 0;
      const lapped = o => c.D - o.D > L * 0.5;
      P.open();
      const room = 1.16, W = 2.25, left = c.near.filter(o => o.n > c.n || (o.n === c.n && o.id > c.id)).length, right = c.near.length - left, slack = c.near.length === 1 ? 0.8 : 0;
      for (const o of c.near) {                                 // share the road with each car alongside
        const sg = o.n < c.n || (o.n === c.n && o.id < c.id) ? 1 : -1;     // +1: they are on my right
        let d = ((c.D - o.D) % L + L) % L; if (d > L / 2) d -= L;
        const kR = sg > 0 ? right : right + 1, kL = c.near.length + 1 - kR;  // cars to each side of the dividing line
        const mid = clamp((c.n + o.n) / 2 - sg * 1.0 * clamp(d / LEN, -1, 1), -lim + kR * W - 1.1 + slack, lim - kL * W + 1.1 - slack);   // the car in front gets the better half
        for (let q = 2; q < 70; q++) if (sg > 0) P.lo[q] = Math.max(P.lo[q], mid + room); else P.hi[q] = Math.min(P.hi[q], mid - room);
        P.tight = true;
      }
      const ease = () => {                                      // a car can only move across so quickly
        for (let q = 2; q < RM.H; q++) {
          const T = q * ds / Math.max(8, c.v), s = 0.15 + 3.2 * T * T;
          P.lo[q] = Math.min(P.lo[q], c.n + s); P.hi[q] = Math.max(P.hi[q], c.n - s);
          if (P.lo[q] > P.hi[q]) { const m = (P.lo[q] + P.hi[q]) / 2; P.lo[q] = m - 0.02; P.hi[q] = m + 0.02; }
        }
      };
      // if the car was nudged off its plan, plan from where it really is
      { const f = c.s / ds - Math.floor(c.s / ds), i1 = (i0 + 1) & (N - 1), off = c.n - (P.n[i0] * (1 - f) + P.n[i1] * f); if (Math.abs(off) > 0.12) for (let q = -1; q < 2; q++) P.n[(i0 + q) & (N - 1)] += off; }
      if (this.time - this.green < 4.5 && !P.tight) for (let q = 2; q < 40; q++) { P.lo[q] = c.n - 0.3; P.hi[q] = c.n + 0.3; }

      const a = c.ahead, cn = this.brakingZone(c, i0);
      // defending: cover the inside before the braking zone
      const b = c.behind;
      if (b && !c.near.length && !this.vsc && c.stance === 0 && c.bGap < 24 && cn.d > 6 && cn.d < 60 && !lapped(b) && !(b.D - c.D > L / 2)) {
        for (let q = 5; q < Math.min(cn.d, 70); q++) { const s = cn.sign * lim * 0.15; if (cn.sign > 0) P.lo[q] = Math.max(P.lo[q], s); else P.hi[q] = Math.min(P.hi[q], s); }
      }
      ease();
      const lo0 = Float64Array.from(P.lo), hi0 = Float64Array.from(P.hi);
      const base = Float64Array.from(P.solve(i0, c.v, P.tmp));
      let path = base;

      if (a && !this.vsc && c.aGap < 45 && this.time - this.green > 4) {
        const blue = lapped(a), close = (c.v - a.v), kT = cn.d;
        if (c.move && (c.move.of !== a.id || this.time > c.move.until)) c.move = null;
        const urge = c.aGap < 9 + Math.max(0, close) * 1.3 + c.v * 0.10;
        if (urge && (kT > 5 || c.move)) {
          const sides = c.move ? [c.move.side] : [cn.sign, -cn.sign]; let pick = null;
          for (const sg of sides) {
            P.lo.set(lo0); P.hi.set(hi0);
            const from = Math.max(3, Math.round(Math.min(c.aGap + 2, 6 + c.v * 0.35) / ds));
            for (let q = from; q < RM.H - 4; q++) {
              const w = a.plan.n[(i0 + q) & (N - 1)];
              if (sg > 0) P.lo[q] = Math.max(P.lo[q], Math.min(w + 2.35, lim - 0.15)); else P.hi[q] = Math.min(P.hi[q], Math.max(w - 2.35, -lim + 0.15));
            }
            ease();
            const p = Float64Array.from(P.solve(i0, c.v, P.tmp)), k = Math.min(kT, 74), keep = c.cond.drag;
            c.cond.drag = (1 - 0.28 * c.tow * 0.4) * (c.drs ? DRS_DRAG : 1);
            const T = P.pace(i0, p, c.cond, c.v, this.time, false), V = P.V[k]; c.cond.drag = keep;
            const behind = (T[k] - a.plan.at[(i0 + k) & (N - 1)]) * V;       // metres behind at the braking point
            const need = blue ? 25 : (sg === cn.sign ? 5.0 : 0.8) + c.brave * 2.6 + (a.stance === 0 ? -1 : 0) + (c.move ? 5 : 0);
            if (behind < need && (!pick || behind - (sg === cn.sign ? 3 : 0) < pick.score)) pick = { side: sg, p, score: behind - (sg === cn.sign ? 3 : 0) };
          }
          if (pick) { path = pick.p; if (!c.move) c.move = { of: a.id, side: pick.side, until: this.time + 3.2 }; } else c.move = null;
        }
      } else if (!c.near.length) c.move = null;
      P.pace(i0, path, c.cond, c.v, this.time, true);
      if (b && c.D < b.D - L / 2 && c.bGap < 25) c.yield = 1; else c.yield = 0;
    }
    // Next place where the speed must drop by at least a gear: nodes ahead and which way it turns.
    brakingZone(c, i0) {
      const E = c.plan.home.env, V = this.track.ref.v; let q = 3;
      while (q < RM.H - 4) {
        const j = (i0 + q) & (N - 1), m = (i0 + q + 8) & (N - 1);
        if (V[m] < V[j] - 7) { let e = q + 8; while (e < q + 40 && V[(i0 + e + 1) & (N - 1)] < V[(i0 + e) & (N - 1)]) e++; const cr = this.track.corners[this.track.nextCorner[(i0 + e - 2 + N) & (N - 1)]]; return { d: q, sign: cr.sign, apex: e }; }
        q++;
      }
      return { d: RM.H - 6, sign: this.track.corners[this.track.nextCorner[(i0 + RM.H) & (N - 1)]].sign, apex: RM.H };
    }

    newCorner(c, idx) {
      c.cornerIdx = idx; const r = this.r;
      c.form = clamp(1 + (c.form - 1) * 0.85 + r.gauss() * 0.0016 * (1.7 - c.steady), 0.985, 1.01);
      c.brave = (c.skill - 0.85) * 2 + (c.stance - 1) * 0.8 + r.gauss() * 0.55;
      if (!c.player || c.auto) this.useBattery(c);
      const p = 0.00036 * RM.PACE[c.pace].risk * (2.1 - c.steady) * (1 + 7 * Math.max(0, c.tyre.wear - 0.75)) * (1 + 1.4 * this.wet) * (1 + 0.8 * c.dirty) * (c.stance === 2 ? 1.3 : 1) * (c.side ? 1.4 : 1);
      if (this.vsc || this.time - this.green < 12 || c.pit || r() > p) return;
      if (r() < 0.07) return this.retire(c, r() < 0.5 ? 'spins into the barrier' : 'slides off and is beached in the gravel', true);
      c.slip = r.range(0.72, 0.86); c.slipT = r.range(1, 2.6); c.tyre.wear += 0.03;
      if (c.player || r() < 0.4) this.say(c.name + (r() < 0.5 ? ' locks up and runs wide.' : ' has a slide and loses time.'), 'warn', c);
    }
    useBattery(c) {                                            // AI: save it, then spend it where a pass is on
      const near = c.ahead && c.aGap < c.v * 0.75, chased = c.behind && c.bGap < c.v * 0.55, full = c.soc / RM.BATTERY, last = this.laps - c.laps <= 2;
      c.ers = (near || c.side) && full > 0.12 ? 2 : chased && full > 0.4 ? 2 : last && full > 0.1 ? 2 : full > 0.93 ? 2 : full < 0.45 && !chased ? 0 : 1;
    }
    retire(c, why, onTrack) {
      c.state = 'out'; c.outT = 0; c.why = why; c.outLap = c.laps; c.pit = null;
      const k = this.track.k[this.node(c.D)]; c.n = c.pn = (k > 0 ? -1 : 1) * (this.track.width / 2 + 9);
      this.say(c.name + ' ' + why + '. Out of the race.', 'bad', c);
      if (onTrack && this.r() < 0.6 && !this.flag && !this.vsc) {
        this.vsc = { until: this.time + this.r.range(55, 105) }; this.say('Virtual safety car. No overtaking, and pit stops cost less time.', 'flag');
      }
    }
    pitThisLap(c) { return !!c.order && !this.flag && Math.floor((c.D + this.track.L / 2) / this.track.L) < this.laps; }

    drive(run, i, dt) {
      const c = run[i], t = this.track, L = t.L, k = c.cond, P = t.pit, Q = c.plan, x0 = this.x(c);
      const at = (A, q) => { const u = q - Math.floor(q), a = Math.floor(q) & (N - 1), b = (a + 1) & (N - 1); return A[a] + (A[b] - A[a]) * u; };
      const f = c.s / t.ds; let lim, kap, str;
      this.condition(c);
      if (!c.pit) {
        lim = at(Q.env, (c.s + c.v * dt) / t.ds); kap = at(Q.k, f); str = Q.str[Math.floor(f) & (N - 1)];
        if (lim < 88) lim *= 1 - 0.012 * c.dirty;                // turbulent air costs downforce in corners
        if (c.slipT > 0) { c.slipT -= dt; if (lim < 80) lim *= c.slip; }
        if (this.vsc) lim = Math.min(lim * 0.72, 58);
        if (c.yield) lim *= 0.94;
        if (c.sideT > 8 && c.side && c.D < c.side.D) lim *= 0.985; // long stalemate: the car behind gives up the place
      } else { lim = 95; kap = 0; str = 1; }

      // pit entry, box and exit
      if (this.pitThisLap(c) || c.pit) {
        const line = P.a + 60;
        if (x0 < line && x0 > line - 260) lim = Math.min(lim, Math.sqrt(P.limit * P.limit + 2 * 30 * (line - x0)));
        if (!c.pit && x0 >= P.a && x0 < P.a + 60) { c.pit = { phase: 'in', t: 0 }; c.b0 = c.n; c.drs = false; c.move = null; }
        if (c.pit) {
          if (x0 >= line && x0 < P.b - 55) lim = Math.min(lim, P.limit);
          const box = P.boxX(c.team), mate = run.find(o => o !== c && o.team === c.team && o.pit && o.pit.phase !== 'out' && o.D > c.D && this.x(o) <= box + 1);
          const stop = mate ? box - 8 : box;
          if (c.pit.phase === 'in') {
            lim = Math.min(lim, Math.sqrt(2 * 11 * Math.max(0, stop - x0 - 0.05)));
            if (!mate && x0 > box - 0.6 && c.v < 1.6) this.beginStop(c);
          } else if (c.pit.phase === 'stop') { lim = 0; c.pit.t += dt; if (c.pit.t >= c.pit.need) this.endStop(c); }
        }
      }

      // never drive into the car in front
      for (let q = 1; q <= Math.min(5, run.length - 1); q++) {
        const o = run[(i + q) % run.length]; if (!!o.pit !== !!c.pit) continue;
        const g = (o.s - c.s + L) % L - LEN; if (g > 60) break;
        if (c.pit && o.pit.phase === 'stop' && o.team !== c.team) continue;
        const d = Math.abs(o.n - c.n), there = c.pit ? 0 : Math.abs(at(Q.n, (o.s + Math.max(0, g) * 0.6) / t.ds) - at(o.plan.n, (o.s + Math.max(0, g) * 0.6) / t.ds));
        if (d > 1.95 && (g < 1 || there > 1.85)) continue;
        if (g > 1 && there > 1.95 && (o.v - c.v) + g * 1.6 > 0) continue;       // already pulling out to pass
        const gap = 0.7 + 0.022 * c.v;
        lim = Math.min(lim, Math.max(0, o.v + (g - gap) * (g < gap ? 2.4 : 1.15)));
      }
      // three or more abreast into a corner: whoever is furthest back lifts. Touching: the rear car backs out.
      if (!c.pit) for (const o of c.near) {
        let d = ((o.D - c.D) % L + L) % L; if (d > L / 2) d -= L;
        if (d < 0 || (d === 0 && o.id > c.id)) continue;
        if (Math.abs(o.n - c.n) < 1.85 && d < LEN) lim = Math.min(lim, Math.max(4, o.v - 2.5));
        else if (c.near.length > 1 && d > 1.2 && this.time - this.green > 5) lim = Math.min(lim, Math.max(4, o.v - 1.2));
      }
      if (this.time - this.green < c.react) lim = 0;

      const old = c.v, o = this.o || (this.o = { drive: 0 }), acc = RM.driveAcc(k, old, kap, o);
      let v = old + acc * dt; c.brk = 0; c.thr = 1;
      if (v > lim) {
        const max = RM.brakeAcc(k, old, kap) * 1.1; v = Math.max(lim, old - max * dt);
        const drag = RM.HALF_RHO * PH.CdA * k.drag * old * old / k.mass, dec = (old - v) / dt;
        c.brk = dec > drag + 1.2 ? clamp(dec / max, 0, 1) : 0; c.thr = c.brk ? 0 : clamp(1 - (acc - (v - old) / dt) / Math.max(1, o.drive), 0, 1);
      }
      c.v = v = Math.max(0, v); c.kap = kap; const ax = c.ax = (v - old) / dt; c.ay = v * v * kap;
      // fuel and battery
      const need = Math.max(0, Math.min(o.drive, ax + RM.HALF_RHO * PH.CdA * k.drag * old * old / k.mass + PH.roll * PH.G)), E = RM.ERS[c.ers];
      if (c.fuel > 0) {
        c.fuel -= (need * k.mass * old * Math.min(1, 1 / k.power) * PH.burnPerJ * t.fuelScale * RM.ENGINE[c.engine].burn + 0.004) * dt;
        if (c.fuel <= 0) { c.fuel = 0; if (!this.flag) this.say(c.name + ' is out of fuel!', 'bad', c); }
      }
      if (E.kw > 0 && c.thr > 0.95 && old > 25) c.soc -= E.kw / 1e3 * dt; else c.soc += (c.brk > 0 ? 0.025 : c.thr > 0.9 ? E.store : E.store * 1.4) * dt;
      if (c.soc <= 0) { c.soc = 0; if (c.ers === 2) { c.ers = 0; if (c.player) this.say(c.name + ': battery empty, recharging.', 'info', c); } } else if (c.soc > RM.BATTERY) c.soc = RM.BATTERY;
      // tyres
      const y = c.tyre, T = RM.TYRES[y.c], rate = RM.wearRate(v, c.ay, ax), work = rate / (t.ref.wear / t.ref.time);
      y.wear += rate * dt / t.ref.wear * t.abrasion / T.life * RM.PACE[c.pace].wear * RM.tyreWearMul(y.c, this.wet) * (1.8 - 0.9 * c.steady) * c.tm.care * (1 + 0.12 * c.dirty);
      const heatTo = clamp(0.62 + 0.36 * Math.min(work, 1.6) + (RM.PACE[c.pace].wear - 1) * 0.16 + 0.07 * c.dirty - 0.12 * this.wet * (T.wet ? 0 : 1), 0.3, 1.35);
      y.heat += (heatTo - y.heat) * dt / 30 * T.warm; if (c.pit && c.pit.phase === 'stop') y.heat = Math.max(y.heat, 0.55);

      c.trace[Math.floor(f) & (N - 1)] = v;
      const D0 = c.D; c.D += (old + v) / 2 * dt / str;
      if (c.pit) this.pitPath(c); else {
        const want = at(Q.n, ((c.D % L) + L) % L / t.ds), max = (0.3 + 0.16 * Math.min(c.v, 45)) * dt, was = c.n; c.n += clamp(want - c.n, -max, max);
        for (const o of c.near) {                               // keep a car's width between the wheels
          const now = c.n - o.n; let d = Math.abs(((c.D - o.D) % L + L * 1.5) % L - L / 2); if (d > LEN) continue;
          if (Math.abs(now) < 1.95) { const sg = Math.sign(was - o.n) || (c.id > o.id ? 1 : -1); c.n = clamp(o.n + sg * Math.min(1.95, Math.max(Math.abs(was - o.n), Math.abs(now)) + 1.6 * dt), -t.width / 2, t.width / 2); }
        }
      }
      this.checkpoints(c, D0);
      if (c.state !== 'race') return;
      if (Math.floor(D0 / L + 0.22) < Math.floor(c.D / L + 0.22)) this.call(c);
      if (c.fuel <= 0 && c.v < 9 && !c.pit) this.retire(c, 'runs dry and pulls off', false);
      else if (!c.pit && this.r() < 1.0e-6 * c.tm.fail) this.retire(c, this.r.pick(['has a gearbox failure', 'loses hydraulic pressure', 'has an engine failure']), true);
    }
    pitPath(c) {
      const t = this.track, P = t.pit, x = this.x(c), edge = t.pitSign * (t.width / 2 - 1.6);
      if (x < P.a + P.blend) c.n = c.b0 + (P.lane - c.b0) * sm((x - P.a) / P.blend);
      else if (x > P.b - P.blend) c.n = P.lane + (edge - P.lane) * sm((x - P.b + P.blend) / P.blend);
      else { const bx = P.boxX(c.team), q = c.pit.phase === 'out' ? sm(1 - (x - bx) / 13) * (x >= bx - 1 ? 1 : 0) : sm(1 - (bx - x) / 13); c.n = P.lane + (P.box - P.lane) * q; }
      if (x >= P.b && x < P.b + 100) { c.pit = null; c.think = 0; const i = this.node(c.D); for (let q = -1; q < 5; q++) c.plan.n[(i + q) & (N - 1)] = c.n; }
    }
    beginStop(c) {
      const o = c.order, target = Math.min(PH.tank, o.fuelLaps * this.track.burnLap), add = Math.max(0, target - c.fuel), r = this.r, q = r();
      const slow = q > 0.965 + 0.025 * c.tm.crew ? r.range(2, 5.5) : q > 0.85 ? r.range(0.4, 1.3) : 0;
      c.v = 0; Object.assign(c.pit, { phase: 'stop', t: 0, add, slow, new: o.tyre, need: RM.serviceTime(add) + Math.max(0, 1 - c.tm.crew) * RM.CREW + r() * 0.35 + slow });
    }
    endStop(c) {
      const p = c.pit; p.phase = 'out'; c.fuel += p.add; c.tyre = { c: p.new, wear: 0, heat: 0.6, age: 0 }; c.stops++; c.stints.push(p.new); c.order = null; c.lastStop = p.t;
      this.say(`${c.name}: ${p.t.toFixed(1)} s stop, ${RM.TYRES[p.new].name.toLowerCase()} tyres, ${Math.round(p.add)} kg of fuel${p.slow > 1.5 ? '. Slow stop, a wheel stuck' : ''}.`, c.player ? 'pit' : 'info', c);
    }
    checkpoints(c, D0) {
      const step = this.track.L / CP, a = Math.floor(D0 / step), b = Math.floor(c.D / step);
      if (b <= a || b < 0) return;
      const now = this.time - RM.DT * (c.D - b * step) / Math.max(1e-6, c.D - D0);      // the instant it crossed, not the end of the step
      (this.cpT[b] = this.cpT[b] || new Float64Array(20))[c.id] = now; c.cp = b;
      if (b % CP || !b) return;
      const T = now - c.lapT0; c.lapT0 = now; c.laps = b / CP; c.lapTimes.push(T); c.last = T; c.tyre.age++;
      if (T <= (c.best || 1e9)) c.lastTrace = Float32Array.from(c.trace);
      if (!c.best || T < c.best) c.best = T;
      if (!this.fast || T < this.fast.t) this.fast = { t: T, id: c.id };
      if (c.laps >= this.laps && !this.flag) { this.flag = true; this.say(c.name + ' wins!', 'flag', c); }
      if (this.flag) { c.state = 'done'; c.finish = now; c.pit = null; c.drs = false; }
    }
    cool(c, dt) { const t = this.track, i = this.node(c.D); c.v = Math.min(c.v + clamp(45 - c.v, -8 * dt, 3 * dt), t.ref.v[i] * 0.7); c.D += c.v * dt; c.n += clamp(t.line.n[i] - c.n, -2 * dt, 2 * dt); c.thr = 0; c.brk = 0; }
    rank() {
      const key = c => c.state === 'out' ? -1e9 + c.D : c.state === 'done' ? 1e9 + c.laps * 1e6 - c.finish : c.D;
      const L = this.track.L;
      this.order.sort((a, b) => key(b) - key(a)); const lead = this.order[0];
      this.order.forEach((c, i) => {
        // count a pass once it sticks: both cars racing, out of the pits, and clear by a car length
        c.pos = i + 1; if (c.state === 'out' || c.cp < 0) { c.gap = c.int = null; return; }
        const T = this.cpT[c.cp], up = this.order[i - 1];
        c.lapsDown = Math.max(0, Math.floor((lead.D - c.D) / L));
        c.gap = T[lead.id] ? T[c.id] - T[lead.id] : null; c.int = up && T[up.id] ? T[c.id] - T[up.id] : null;
        if (c.int !== null && c.int <= 0) c.int = Math.max(0, up.D - c.D) / Math.max(15, c.v);   // passed since the last timing line
        const o = this.order[i + 1]; if (!o) return;
        const w = this.won || (this.won = {}), key2 = c.id < o.id ? c.id * 20 + o.id : o.id * 20 + c.id;
        if (c.pit || o.pit || c.state !== 'race' || o.state !== 'race') { w[key2] = undefined; return; }
        if (c.D - o.D > LEN * 1.15 && w[key2] !== c.id) {
          if (w[key2] === o.id && c.laps > 0) { this.passes++; if (c.player || o.player) this.say(`${c.name} passes ${o.name} for P${c.pos}${c.drsOK >= 0 ? ' with DRS' : ''}.`, c.player ? 'good' : 'warn', c); }
          w[key2] = c.id;
        }
      });
    }

    /* ---------- pit wall ---------- */
    wetAhead() { const up = this.weather.rain(this.time + 45); return clamp(up > this.wet ? this.wet + (up - this.wet) * 0.45 : this.wet - (up < this.wet * 0.5 ? 0.12 : 0), 0, 1); }
    advice(c, opts) {
      const t = this.track, L = t.L, done = Math.floor(c.D / L), part = 1 - ((c.D / L) - done);
      if (c.D < 0 || c.pit || c.state !== 'race') return null;
      const T = RM.TYRES[c.tyre.c], pw = RM.PACE[c.pace].wear * c.tm.care;
      return RM.advise(t, { left: this.laps - done - 1, tyre: c.tyre.c, wear: c.tyre.wear + part * t.abrasion * pw / T.life, fuel: Math.max(0, c.fuel - part * t.burnLap * RM.ENGINE[c.engine].burn), wet: this.wetAhead(), lossMul: this.vsc ? 0.55 : 1, wearMul: Math.max(0.8, pw), extra: (opts && opts.extra) || 0 });
    }
    call(c) {                                                    // the AI pit wall thinks once a lap, before pit entry
      const left = this.laps - c.laps - 1;
      if (c.player && !c.auto) {
        if (!c.order && left > 0 && c.fuel < this.track.burnLap * 1.25) this.say(c.name + ' will run out of fuel next lap. Box now!', 'bad', c);
        return;
      }
      const mate = this.cars.find(o => o !== c && o.team === c.team), clash = mate.order && Math.abs(mate.D - c.D) < 500 && mate.D > c.D ? 6 : 0;
      const a = this.advice(c, { extra: clash });
      if (a && !c.order && (a.stopIn === 0 || (a.nowCost !== undefined && a.nowCost < 0.6 + 0.5 * c.blind))) {
        const r = a.stopIn === 0 ? a : null, nx = (r || a).next;
        if (nx) { let laps = Math.min(left, r ? nx.laps : Math.min(left, nx.laps + 1)); c.order = { tyre: nx.tyre, fuelLaps: Math.min(laps + 0.45, RM.maxFuelLaps(this.track)) }; if (c.player) this.say(`Boxing ${c.name} this lap for ${RM.TYRES[nx.tyre].name.toLowerCase()}s.`, 'pit', c); }
      }
      if (c.player) return;
      const lapsFuel = c.fuel / this.track.burnLap, urgent = left < 2 || c.order || (c.int !== null && c.int < 1);
      c.pace = c.tyre.wear > 0.85 ? 0 : urgent && c.tyre.wear < 0.7 ? 2 : 1; if (left < 1 && c.tyre.wear < 0.75) c.pace = 3;
      c.engine = lapsFuel < left + 1 && lapsFuel % 1 < 0.3 ? 0 : lapsFuel > left + 1.6 && left < 3 ? 2 : 1;
      const behind = this.order[c.pos]; c.stance = c.int !== null && c.int < 0.9 ? 2 : behind && behind.int !== null && behind.int < 0.7 ? 0 : 1;
    }
    // Where would this car come out if it stopped at the end of the lap?
    rejoin(c, fuelLaps) {
      const add = Math.max(0, fuelLaps * this.track.burnLap - Math.max(0, c.fuel - 0.5 * this.track.burnLap)), loss = this.track.pit.loss * (this.vsc ? 0.55 : 1) + RM.serviceTime(add);
      let p = 1; for (const o of this.order) { if (o === c || o.state !== 'race') continue; if (o.pos < c.pos) p++; else if (o.gap !== null && c.gap !== null && o.gap - c.gap < loss) p++; }
      return { pos: p, loss, service: RM.serviceTime(add), add };
    }
  }
  RM.Race = Race;
})(typeof window !== 'undefined' ? window : globalThis);
