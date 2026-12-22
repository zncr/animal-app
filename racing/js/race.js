/* Race simulation: 20 cars integrated in fixed 0.05 s steps. Every car drives its own
 * braking envelope for its current fuel, tyres, engine mode and the weather. */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const N = RM.N, PH = RM.PH, CP = 32, SEG = 128, SPLIT = 14;      // SPLIT: s between team-mates below which the second would have to wait for the first at a stop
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
  RM.TEAMS.forEach(t => { t.drag = t.brake = t.trac = t.care = t.fail = 1; t.sure = t.crew; });      // drag, braking, traction, tyre wear and failure rate: all teams start level
  RM.FIRST_TEAMS = RM.TEAMS.map(t => Object.assign({}, t));
  // Every game has its own ten teams. The list is swapped in place, so everything that holds on to it sees the change.
  RM.setTeams = list => { RM.TEAMS.splice(0, 10, ...list.map(t => Object.assign({ drag: 1, brake: 1, trac: 1, care: 1, fail: 1, sure: t.crew }, t))); };
  RM.PACE = [
    { name: 'Save', grip: 0.969, wear: 0.65, risk: 0.3 }, { name: 'Steady', grip: 0.985, wear: 1, risk: 1 },
    { name: 'Push', grip: 0.9945, wear: 1.3, risk: 1.7 }, { name: 'Flat out', grip: 1.002, wear: 1.75, risk: 3.2 }
  ];
  RM.ENGINE = [{ name: 'Lean', power: 0.955, burn: 0.87 }, { name: 'Normal', power: 1, burn: 1 }, { name: 'Rich', power: 1.04, burn: 1.14 }];
  RM.STANCE = ['Defend', 'Normal', 'Attack'];
  RM.POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  // What a driver's speed is worth: about RM.SKILL seconds a lap for a whole 1.00 of it, so ten points on the
  // screen are 0.9 s, and half as much again in heavy rain. TYPICAL is an ordinary driver, who is no quicker or slower for it.
  const TYPICAL = 0.87; RM.SKILL = 9.2;
  const drvGrip = RM.driverGrip = (p, wet) => 0.99073 + 0.165 * (1 + 0.5 * (wet || 0)) * (p - TYPICAL);

  RM.ERS = [{ name: 'Charge', kw: -45, store: 0.055 }, { name: 'Auto', kw: 0, store: 0 }, { name: 'Boost', kw: 110, store: 0 }];
  RM.BATTERY = 4;                                              // MJ
  const TOW = RM.TOW = 0.44, OVER = 118, LEN = RM.CAR_LEN;

  const practiceCar = e => RM.carSpec(RM.CARS[e.team], 38, 0.985 * drvGrip(e.skill));
  // Rebuild a saved line from its offsets alone.
  RM.lineFrom = (track, n, e) => RM.practice(track, n, practiceCar(e), { rounds: 0 });
  // Every driver learns the circuit in their own car. Yields after each driver so a page can stay responsive.
  RM.practiceSession = function* (track, seed) {
    for (const e of RM.entrants()) {
      const r = RM.rng(seed * 31 + e.id * 977);
      const car = practiceCar(e);
      const wide = r.range(0.88, 1);                          // everyone starts from a different first guess
      const line = RM.practice(track, track.seedLine.n.map(n => n * wide), car, { rounds: 5, shy: 0.25 * (1 - e.skill) });
      yield { id: e.id, line };
    }
  };
  RM.qualify = function (track, lines, r) {
    return RM.entrants().map(e => {
      const c = RM.carSpec(RM.CARS[e.team], 8, drvGrip(e.skill) * (1 + r.gauss() * 0.003), 1.03);
      return { id: e.id, time: RM.lapSim(track, lines[e.id], c).time };
    }).sort((a, b) => a.time - b.time);
  };

  class Race {
    // o: { track, lines, laps, seed, grid:[id...], weather, playerTeam, start:{carId:{tyre,fuelLaps}} }
    constructor(o) {
      Object.assign(this, { track: o.track, laps: o.laps, weather: o.weather, playerTeam: o.playerTeam });
      this.often = 1 / (o.track.span || 1);                    // breakdowns and mistakes a lap, so that a race of any length loses about as many cars
      const t = this.track; this.r = RM.rng(o.seed); this.er = RM.rng(o.seed ^ 0x3e19); this.calls = []; this.stopLog = []; this.bestPass = null; this.time = 0; this.slips = this.gifts = 0; this.green = 5.2 + this.r() * 1.2; this.phase = 'grid'; this.passes = 0;
      this.vsc = null; this.sc = null; this.slow = null; this.drsD = t.L; this.cases = []; this.clashes = []; this.orders = {}; this.moments = []; this.pairs = {}; this.bumps = {}; this.contacts = 0; this.msgs = []; this.cpT = []; this.flag = false; this.fast = null;
      this.rain = this.weather.rain(0); this.wet = this.rain > 0.1 ? this.rain * 0.9 : 0;
      // the road, in 128 pieces: rubber laid on the racing line, and loose rubber lying beside it
      this.rub = new Float32Array(SEG).fill(o.rubber === undefined ? 0.35 * (1 - this.wet) : o.rubber); this.marb = new Float32Array(SEG); this.laid = this.rub[0];
      this.cars = RM.entrants().map(e => {
        const tm = RM.CARS[e.team], pos = o.grid.indexOf(e.id), st = (o.start && o.start[e.id]) || this.aiStart(t);
        const side = pos % 2 ? -1 : 1, D = -(9 + pos * 8), n = side * Math.min(3.2, t.width / 4);
        const car = Object.assign({}, e, {
          tm, D, v: 0, n, gn: n, pn: n, pD: D, psi: 0, pp: 0, kc: 0, a: 0, use: 0, tT: new Float64Array(N), tV: new Float32Array(N), join: 0, lane: false, launch: 0.93 + 0.07 * this.r() * (0.6 + 0.4 * e.steady), dmg: 0, wing: 0, floor: 0, flat: false, pen: 0, pens: [], offs: 0, led: false, gave: 0, morale: e.morale ?? 0.6, mood: e.mood || 0, rival: e.rival ?? -1, lets: -1, block: -1, keep: false, coolK: 1, queued: 0, stood: 0, hw: 0.4, held: 0, waving: 0, wide: false, player: e.team === o.playerTeam, auto: e.team === o.playerTeam && (o.auto || [1]).includes(e.id & 1),      // auto: the engineer looks after this car. Unless told otherwise that is the player's second one, until they give it an order
          tyre: RM.newTyre(st.tyre, 0.7, st.set), canBoost: false, lock: 0, fuel: Math.min(PH.tank, st.fuelLaps * t.burnLap),
          pace: 1, engine: 1, stance: 1, ers: 1, soc: RM.BATTERY * 0.75, drs: false, drsOK: -1, state: 'race', order: null, stops: 0,
          lapT0: 0, laps: 0, lapTimes: [], best: null, cond: RM.carSpec(tm, 0, 1),
          plan: new RM.Planner(t, o.lines[e.id]), think: this.r() * 0.1, move: null, brave: 0, form: 1, slip: 0, slipT: 0, cornerIdx: -1,
          react: 0.18 + this.r() * 0.16, grid: pos + 1, pos: pos + 1, cp: -1, thr: 0, brk: 0, pit: null, dirty: 0, tow: 0,
          blind: this.r.gauss(), stints: [st.tyre], gap: 0, int: 0, ahead: null, aGap: 1e9, near: [], fwd: [], ax: 0, ay: 0, trace: new Float32Array(N), lastTrace: null, lost: Array(12).fill(0)      // seconds lost so far, by cause (gaps.js)
        });
        return car;
      });
      this.order = this.cars.slice().sort((a, b) => a.grid - b.grid);
      this.cars.forEach(c => { c.cond.loose = this.marb; this.condition(c); });
    }
    // What an AI team starts with. `carry`: chosen before qualifying, so it has to do for both.
    aiStart(t, carry) {
      this.plans = this.plans || RM.planRace(t, carry || this.laps, this.wet, 1, carry ? { carry: true } : null);
      const lo = this.plans[0].cost, w = this.plans.map(p => Math.exp(-(p.cost - lo) / 3)); let q = this.r() * w.reduce((a, b) => a + b), k = 0;
      while (k < w.length - 1 && (q -= w[k]) > 0) k++;
      const s = this.plans[k].stints[0], maxL = RM.maxFuelLaps(t);
      return { tyre: s.tyre, fuelLaps: Math.min(maxL, Math.max(3, s.laps + Math.round(this.r.gauss() * 0.45)) + 0.4) };
    }
    say(text, kind, car) { this.msgs.push({ t: this.time, lap: this.leadLap(), text, kind: kind || 'info', car: car ? car.id : null }); }
    // How good was that pass? Further up the field, without DRS, in the wet, round the outside and on tyres no better than theirs all count for more.
    rate(c, o) {
      const corner = c.cornerIdx >= 0 && this.track.corners[c.cornerIdx], outside = corner && Math.sign(c.n - o.n) === -corner.sign && Math.abs(c.n - o.n) > 1.4, free = c.drsOK < 0, score = 2.4 * (1 - c.pos / 21) + (free ? 0.9 : 0) + (this.wet > 0.2 ? 0.7 : 0) + (outside ? 1.1 : 0) + clamp(c.tyre.wear - o.tyre.wear, -0.5, 0.6) * 1.4 + (c.pos === 1 ? 0.9 : 0) + (o.mood > 0 ? 0.2 : 0);
      if (!this.bestPass || score > this.bestPass.score) this.bestPass = { score: Math.round(score * 1000) / 1000, a: c.id, b: o.id, lap: c.laps + 1, text: `${c.name} on ${o.name} for ${c.pos === 1 ? 'the lead' : 'P' + c.pos}${outside ? ', round the outside' : ''}${this.wet > 0.2 ? ' in the wet' : free ? ', without DRS' : ''}` };
    }
    mark(kind, a, b) { this.moments.push({ t: this.time, kind, a: a.id, b: b ? b.id : -1, lap: this.leadLap(), text: kind === 'pass' ? `${a.name} passes ${b.name}` : kind === 'contact' ? `${a.name} and ${b.name} touch` : `${a.name} is out` }); }      // worth watching again
    leadLap() { return clamp(Math.floor(this.order[0].D / this.track.L) + 1, 1, this.laps); }
    node(D) { const L = this.track.L; return Math.floor(((D % L) + L) % L / this.track.ds) % N; }
    x(c) { const L = this.track.L, s = ((c.D % L) + L) % L; return s > L / 2 ? s - L : s; }   // metres from the start line

    condition(c) {                                             // what the car can do right now
      const k = c.cond, y = c.tyre, h = y.h, F = y.flat, cold = 0.055 * clamp(1 - y.heat, 0, 1), hot = 0.12 * Math.max(0, Math.max(h[0], h[1], h[2], h[3]) - 1.06), hurt = 0.018 * Math.max(F[0], F[1], F[2], F[3]) + 0.02 * y.grain + 0.012 * y.pick;
      k.mass = PH.dry + c.fuel;
      k.grip = c.tm.grip * drvGrip(c.skill, this.wet) * RM.PACE[c.pace].grip * RM.tyreGrip(y.c, y.wear, this.wet) * (1 - cold - hot - hurt) * (0.9945 + 0.010 * this.laid) * c.form * (c.flat ? 1 - 0.3 * clamp((this.time - c.flatT) / 5, 0, 1) : 1);
      const kw = (c.ers === 2 && (c.soc <= 0 || !c.canBoost) ? 0 : RM.ERS[c.ers].kw) * clamp(((c.ers === 2 ? OVER : 96) - c.v) / 16, 0, 1);      // boost only for a car within a second of the one ahead; the motor fades out near top speed
      k.power = c.fuel <= 0 ? 0.02 : c.tm.power * RM.ENGINE[c.engine].power + kw * 1e3 / PH.power;
      k.drag = c.tm.drag * (1 - TOW * c.tow) * (c.drs ? RM.DRS_DRAG : 1); k.aero = c.tm.aero * (1 - 0.009 * c.dirty) * (1 - 0.16 * c.dmg);   // following closely, or a broken wing, costs downforce
    }
    paceEstimate(c) { return this.track.lapTime * Math.pow(c.cond.grip / 0.985, -this.track.kGrip) + this.track.kFuel * c.fuel - (c.cond.power - 1) * 18 + 3 * c.dmg; }

    step() {
      const dt = RM.DT, t = this.track, L = t.L; this.time += dt;
      this.stepWeather(dt);
      this.caution(dt); this.stewards(); this.stepOrders();
      if (this.phase === 'grid' && this.time >= this.green) { this.phase = 'race'; this.cars.forEach(c => { c.lapT0 = this.time; }); this.say('Lights out and away they go!', 'flag'); }
      const run = this.cars.filter(c => c.state === 'race' || c.state === 'done');
      for (const c of this.cars) { c.pD = c.D; c.pn = c.n; c.pp = c.psi; }
      for (const c of run) c.s = ((c.D % L) + L) % L;
      run.sort((a, b) => a.s - b.s);
      if (this.phase !== 'grid') {
        for (let i = 0; i < run.length; i++) this.sense(run, i, dt);
        this.pairUp(run, dt); this.fileIn(run);
        for (const c of run) { c.think -= dt; if (!c.pit && c.think <= 0) { this.decide(c); c.think = c.near.length || c.aGap < 40 ? 0.1 : 0.2; } }
        for (let i = 0; i < run.length; i++) this.drive(run, i, dt);
        this.touch(run); if (this.account) this.account(run, dt);
      }
      for (const c of this.cars) if (c.state === 'out') this.stranded(c, dt);
      this.rank(); this.engineer(dt);
      if (this.phase !== 'over' && this.over()) { this.phase = 'over'; this.rank(); this.say(this.order[0].name + (this.quali ? ' takes pole position.' : ' wins the race.'), 'flag'); }
    }
    over() { return !this.cars.some(c => c.state === 'race'); }
    stranded(c, dt) {                                          // a retired car rolls off the road and stops
      c.outT += dt; if (c.outT > 6) return; const to = c.side * (this.track.width / 2 + 9);
      c.v = Math.max(0, c.v - (c.spin ? 16 : 9) * dt); c.D += c.v * dt; c.n += clamp(to - c.n, -7 * dt, 7 * dt) * Math.min(1, c.v / 6 + 0.25); c.psi += c.spin * dt * Math.min(1, c.v / 25); c.a = c.thr = c.brk = 0;
    }
    stepWeather(dt) {
      const was = this.rain; this.rain = this.weather.rain(this.time);
      if ((this.sweepT = (this.sweepT || 0) + dt) >= 1) { let s = 0; const wash = 0.004 * this.rain; for (let i = 0; i < SEG; i++) { this.rub[i] *= 1 - wash; this.marb[i] *= 1 - 2 * wash; s += this.rub[i]; } this.laid = s / SEG * (1 - 0.6 * this.wet); this.sweepT = 0; }      // rain washes the road clean
      const rise = this.rain * 0.013 * Math.max(0, Math.min(1, this.rain * 1.2) - this.wet), dry = this.wet > this.rain * 1.2 ? 0.0032 : 0;
      this.wet = clamp(this.wet + (rise - dry) * dt, 0, 1);
      if (was <= 0.08 && this.rain > 0.08 && this.time > 1) this.say('Rain is falling on the circuit.', 'weather');
      if (was > 0.08 && this.rain <= 0.08) this.say('The rain has stopped. Track starting to dry.', 'weather');
    }

    useBattery(c) {                                            // AI: save it, then spend it where a pass is on
      if (this.slow) { c.ers = 0; return; }                    // nothing to race for: fill it up for the restart
      const run = this.straightLeft(this.node(c.D)) * this.track.ds, close = c.ahead && c.aGap < c.v * 1.2, full = c.soc / RM.BATTERY;
      c.ers = close || c.near.length ? (run > 200 && full > 0.05 ? 2 : 1) : full < 0.7 && !(c.behind && c.bGap < c.v) ? 0 : 1;      // spend it on the straights behind someone, fill it when alone
    }
    retire(c, why, onTrack) {
      c.state = 'out'; c.outT = 0; c.why = why; c.outLap = c.laps; c.pit = null; c.drs = false;
      const k = this.track.k[this.node(c.D)]; c.side = Math.abs(c.n) > 2 && !onTrack ? Math.sign(c.n) : k > 0 ? -1 : 1; c.spin = /spins|slides/.test(why) ? (this.r() < 0.5 ? -2.2 : 2.2) : 0;
      this.say(c.name + ' ' + why + '. Out of the race.', 'bad', c);
      this.mark('out', c); if (onTrack) this.neutralise(c);
    }
    pitThisLap(c) { return !!c.order && !this.flag && Math.floor((c.D + this.track.L / 2) / this.track.L) < this.laps; }

    // Pit entry, box and exit: caps the speed, and says when to stop on a mark.
    pitDrive(c, run, lim, dt) {
      const t = this.track, P = t.pit, x0 = this.x(c), line = P.a + 60, res = { lim, stop: false, dist: 0, queue: 1e9 };
      if (!this.pitThisLap(c) && !c.pit) return res;
      if (!c.pit && x0 > line - 300 && x0 < line && c.v * c.v > P.limit * P.limit + 2 * 34 * (line - x0) + 60) return res;      // told too late to slow down for the lane: come in next time round
      if (x0 < line && x0 > line - 300) {                        // brake for the line, earlier if someone is close in front: gaps shrink as everyone slows
        let early = 0; for (const o of run) if (o !== c && (o.pit || this.pitThisLap(o))) { const d = this.rel(o, c); if (d > 0 && d < 60 && this.x(o) < line + 40) early = Math.max(early, LEN + 1.5 + 0.12 * P.limit - d * P.limit / Math.max(P.limit, o.v)); }
        res.lim = Math.min(res.lim, Math.sqrt(P.limit * P.limit + 2 * 17 * Math.max(0, line - x0 - 5 - c.v * 0.1 - early)));
      }
      if (!c.pit && x0 >= P.a && x0 < P.a + 60) { c.pit = { phase: 'in', t: 0 }; c.b0 = c.n; c.drs = false; c.move = null; if (this.r() < 0.02 * (1.9 - c.steady)) this.penalise(c, 5, 'speeding in the pit lane'); }
      if (!c.pit) return res;
      if (x0 >= line && x0 < P.b - 55) res.lim = Math.min(res.lim, P.limit);
      const box = P.boxX(c.team), mate = run.find(o => o !== c && o.team === c.team && o.pit && this.rel(o, c) > 0 && this.x(o) <= box + LEN + 1), mark = mate ? box - 8 : box, left = mark - x0; c.pit.mark = mark; c.pit.wait = !!mate && c.pit.phase === 'in' && left < 1;      // second in the queue: tucked in behind, out of the lane
      if (c.pit.phase === 'in') {
        if (left < 40) res.lim = Math.min(res.lim, Math.sqrt(13 * Math.max(0, left)) + 0.5);      // creep up when the box ahead clears, rather than overshoot it
        if (c.pit.wait || (mate && c.v < 2)) c.queued += dt; if (!mate && left < 0.6 && c.v < 1.6) this.beginStop(c);
        else if (left < c.v * c.v / 15 + 0.5 && x0 >= line && c.v < P.limit + 1) { res.lim = 0; res.stop = true; res.dist = left; }
      } else if (c.pit.phase === 'stop') { res.lim = 0; c.pit.t += dt; if (c.pit.t >= c.pit.need) this.endStop(c); }
      for (const o of run) {                                    // queue behind whoever is in the same lane
        if (o === c || (o.pit ? (o.pit.phase === 'stop' || o.pit.wait) && o.team !== c.team : !(this.pitThisLap(o) && this.x(o) > line - 300 && this.x(o) < line))) continue; const g = this.rel(o, c) - LEN;
        if (g > -LEN && g < 240) { const free = g - 1.2 - 0.12 * c.v; res.queue = Math.min(res.queue, free > 0 ? Math.sqrt(o.v * o.v + 2 * 12 * free) : Math.max(0, o.v + free * 2)); }
      }
      return res;
    }
    pitPath(c) {
      const t = this.track, P = t.pit, x = this.x(c), edge = t.pitSign * (t.width / 2 - 1.6);
      if (x < P.a + P.blend) c.n = c.b0 + (P.lane - c.b0) * sm((x - P.a) / P.blend);
      else if (x > P.b - P.blend) c.n = P.lane + (edge - P.lane) * sm((x - P.b + P.blend) / P.blend);
      else { const bx = P.boxX(c.team), q = c.pit.phase === 'out' ? sm(1 - (x - bx) / 13) * (x >= bx - 1 ? 1 : 0) : c.pit.side = Math.max(c.pit.side || 0, sm(1 - ((c.pit.mark || bx) - x) / 13)); c.n = P.lane + (P.box - P.lane) * q; }
      if (c.pit.phase === 'out' && x > P.b - 150) c.join = 9;       // about to come out: everyone on the track can see it
      if (x >= P.b && x < P.b + 100) { c.pit = null; c.think = 0; c.join = 9; c.lane = true; c.kc = 0; }
    }
    beginStop(c) {
      const o = c.order, target = Math.min(PH.tank, o.fuelLaps * this.track.burnLap), add = Math.max(0, target - c.fuel), r = this.r, q = r();
      const big = 0.004 + 0.055 * Math.max(0, 1 - c.tm.sure), slow = q > 1 - big ? r.range(2, 5.5) : q > 1 - big - 0.02 - 0.4 * Math.max(0, 1 - c.tm.sure) ? r.range(0.4, 1.3) : 0;
      const nose = c.wing > 0.25 && c.fixNose !== false;            // a penalty is served first, before anyone touches the car
      c.v = 0; Object.assign(c.pit, { phase: 'stop', t: 0, add, slow, nose, pen: c.pen, new: o.tyre, need: c.pen + Math.max(RM.serviceTime(add), nose ? RM.WING_TIME : 0) + RM.crewTime(c.tm) + r() * 0.35 + slow }); this.stopLog.push([c.team, Math.round((c.pit.need - c.pen - Math.max(RM.serviceTime(add), nose ? RM.WING_TIME : 0)) * 100) / 100]); c.pen = 0;
    }
    endStop(c) {
      const p = c.pit, coming = this.cars.some(o => o !== c && o.pit && o.pit.phase !== 'stop' && o.v > 2 && o.team !== c.team && this.rel(c, o) > -2 && this.rel(c, o) < 24);
      if (this.cars.some(o => o !== c && o.pit && o.pit.phase !== 'stop' && !o.pit.wait && this.rel(o, c) >= 0 && this.rel(o, c) < LEN + 2)) { p.need = p.t + 0.15; return; }      // nowhere to go yet
      if (coming && !p.rash) { if (!p.held && this.r() < 0.05) p.rash = true; else { p.held = true; p.need = p.t + 0.15; return; } }      // held until the lane is clear, or not
      if (p.rash) this.penalise(c, 5, 'an unsafe release'); if (p.nose) this.hurt(c, -c.wing); c.flat = false;
      p.phase = 'out'; c.fuel += p.add; c.tyre = RM.newTyre(p.new, 0.6); c.stops++; c.stood += p.t - (p.pen || 0); c.stints.push(p.new); c.order = null; c.lastStop = p.t;
      this.say(`${c.name}: ${p.t.toFixed(1)} s stop, ${RM.TYRES[p.new].name.toLowerCase()} tyres, ${Math.round(p.add)} kg of fuel${p.nose ? ', new front wing' : ''}${p.pen ? `, after a ${p.pen} s penalty` : ''}${p.slow > 1.5 ? '. Slow stop, a wheel stuck' : ''}.`, c.player ? 'pit' : 'info', c);
    }
    checkpoints(c, D0) {
      const step = this.track.L / CP, a = Math.floor(D0 / step), b = Math.floor(c.D / step);
      if (b <= a || b < 0) return;
      const now = this.time - RM.DT * (c.D - b * step) / Math.max(1e-6, c.D - D0);      // the instant it crossed, not the end of the step
      (this.cpT[b] = this.cpT[b] || new Float64Array(20))[c.id] = now; c.cp = b;
      if (b % CP || !b) return;
      const T = now - c.lapT0; c.lapT0 = now; c.laps = b / CP; c.lapTimes.push(T); c.last = T; c.tyre.age++; if (this.order[0] === c) c.led = true;
      if (T <= (c.best || 1e9)) c.lastTrace = Float32Array.from(c.trace);
      if (!c.best || T < c.best) c.best = T;
      if (!this.fast || T < this.fast.t) this.fast = { t: T, id: c.id };
      if (c.laps >= this.laps && !this.flag) { this.flag = true; this.say(c.name + ' takes the chequered flag.', 'flag', c); }
      if (this.flag) { const one = RM.needsOther(this, c); c.state = 'done'; c.finish = now + c.pen; c.pit = null; c.flat = false; c.drs = false; if (one) this.penalise(c, RM.ONE_TYRE, 'using only one type of dry tyre'); }
    }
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
          if (w[key2] === o.id && c.laps > 0) { this.passes++; this.rate(c, o); const gift = this.time - (o.erred || -99) < 10; if (gift) this.gifts++; if (c.player || o.player || c.pos === 1) { this.mark('pass', c, o); this.say(`${c.name} passes ${o.name} for ${c.pos === 1 ? 'the lead' : 'P' + c.pos}${gift ? ` after a mistake by ${o.name.split(' ').pop()}` : c.drsOK >= 0 ? ' with DRS' : ''}.`, c.player ? 'good' : o.player ? 'warn' : 'info', c); } }
          w[key2] = c.id;
        }
      });
    }

    /* ---------- pit wall ---------- */
    wetAhead() { const up = this.weather.rain(this.time + 45); return clamp(up > this.wet ? this.wet + (up - this.wet) * 0.45 : this.wet - (up < this.wet * 0.5 ? 0.12 : 0), 0, 1); }
    advice(c, opts) {
      const t = this.track, L = t.L, done = Math.floor(c.D / L), part = 1 - ((c.D / L) - done);
      if (c.D < 0 || c.pit || c.state !== 'race') return null;
      const T = RM.TYRES[c.tyre.c], pw = RM.PACE[c.pace].wear * c.tm.care, hard = c.player && !c.auto ? pw : c.tm.care;      // a team that manages its own pace plans on a steady one: the last laps of a stint are no guide to the next
      return RM.advise(t, { left: this.laps - done - 1, tyre: c.tyre.c, wear: c.tyre.wear + part * t.abrasion * pw / T.life, fuel: Math.max(0, c.fuel - part * t.burnLap * RM.ENGINE[c.engine].burn), wet: this.wetAhead(), lossMul: this.easy ? 0.55 : 1, wearMul: Math.max(0.8, hard), need: RM.onlyTyre(c), extra: (opts && opts.extra) || 0 });
    }
    call(c) {                                                    // the AI pit wall thinks once a lap, before pit entry
      const left = this.laps - c.laps - 1, t = this.track;
      if (c.player && !c.auto) {
        if (!c.order && left > 0 && c.flat) this.say(c.name + ' has a puncture. Box now!', 'bad', c);
        else if (!c.order && left > 0 && c.fuel < this.track.burnLap * 1.25) this.say(c.name + ' will run out of fuel next lap. Box now!', 'bad', c);
        return;
      }
      if (c.player && c.stay > c.laps && !c.flat && c.wing < 0.55 && c.fuel > this.track.burnLap * 1.25) return;      // told to wait for the rain
      const mate = this.cars.find(o => o !== c && o.team === c.team), clash = mate.order && Math.abs(mate.D - c.D) < 500 && mate.D > c.D ? 6 : 0;
      const a = this.advice(c, { extra: clash });
      // Both cars due on the next lap: the second would have to wait for the first, so one comes in now.
      let split = false; if (a && !c.order && !mate.order && !mate.pit && mate.state === 'race' && a.stopIn === 1 && a.nowNext && a.nowCost < 4 && !this.slow && Math.abs(mate.D - c.D) < SPLIT * t.L / t.lapTime) { const b = this.advice(mate); split = !!b && b.stopIn === 1 && (mate.D < c.D || (mate.player && !mate.auto)); }
      if (a && !c.order && (split || a.stopIn === 0 || (a.nowCost !== undefined && a.nowCost < 0.6 + 0.5 * c.blind))) {
        const r = a.stopIn === 0 ? a : null, nx = split ? a.nowNext : (r || a).next;
        if (nx) { let laps = Math.min(left, r || split ? nx.laps : Math.min(left, nx.laps + 1)); c.order = { tyre: nx.tyre, fuelLaps: Math.min(laps + 0.45, RM.maxFuelLaps(this.track)) }; if (c.player) this.say(`Boxing ${c.name} this lap for ${RM.TYRES[nx.tyre].name.toLowerCase()} tyres${this.easy ? ', while stops cost less' : !!RM.TYRES[nx.tyre].wet !== !!RM.TYRES[c.tyre.c].wet ? ', the right ones for this road' : ''}.`, 'pit', c); }
      }
      if (!c.order && left > 0 && (c.flat || c.wing > 0.55)) this.emergency(c);
      if (!c.player) this.aiOrders(c); this.manage(c, left);
    }
    // How a car nobody is telling what to do should be driven for the next lap.
    manage(c, left) {
      // Tyre life spent now slows every later lap on the set, so pushing pays only near the end of a stint, or to finish off a car ahead.
      const was = c.pace, y = c.tyre, lapsFuel = c.fuel / this.track.burnLap, togo = c.order ? 0 : Math.min(left, lapsFuel - 1), near = c.int !== null && c.int < 0.8 && y.wear < 0.5 && y.age > 1;
      c.pace = y.wear > 0.85 && togo > 0.5 ? 0 : (togo < 1.2 && y.wear < 0.8) ? 3 : (togo < 2.6 && y.wear < 0.75) || (near && c.brave > 0.9) ? 2 : 1;
      c.engine = lapsFuel < left + 1 && lapsFuel % 1 < 0.3 ? 0 : lapsFuel > left + 1.6 && left < 3 ? 2 : 1;
      const behind = this.order[c.pos]; c.stance = c.int !== null && c.int < 1 ? 2 : behind && behind.int !== null && behind.int < 0.7 && (left < 4 || c.wary) ? 0 : 1;
      if (c.player && c.pace !== was && c.pace !== c.told && (c.pace === 0 || c.pace === 3)) this.say(`${c.name} is told to ${c.pace ? 'go flat out' : 'save the tyres'}.`, 'info', c); if (c.pace === 0 || c.pace === 3) c.told = c.pace; else if (y.age < 1) c.told = -1;
    }
    /* Who runs a player's car. take: the player gives it orders. give: back to the engineer, who starts from
     * how the car is now. Both are safe at any moment, and do nothing if it is already so. */
    take(c) {
      if (!c.player || !c.auto) return false; c.auto = false; c.call = null; c.stay = 0; c.ers = 1;      // the engineer changes the battery at every corner, so do not leave it wherever that was
      if (!this.quali && c.state === 'race') this.say(`You are running ${c.name}'s car now${c.order ? `. It is on its way in for ${RM.TYRES[c.order.tyre].name.toLowerCase()} tyres` : ''}.`, 'info', c); return true;
    }
    give(c) {
      if (!c.player || c.auto) return false; c.auto = true; c.call = null; c.stay = 0; if (this.quali || c.state !== 'race') return true;
      const x = this.x(c), P = this.track.pit; if (!c.pit && !(c.order && x > P.a - 300 && x < P.a + 60)) { c.order = null; if (this.phase === 'race' && c.D > 0) { const part = (c.D / this.track.L) % 1; if (part > 0.78 && part < 0.97) this.call(c); else this.manage(c, this.laps - c.laps - 1); } }
      this.say(`The engineer is running ${c.name}'s car.`, 'info', c); return true;
    }
    // Where would this car come out if it stopped at the end of the lap?
    rejoin(c, fuelLaps) {
      const add = Math.max(0, fuelLaps * this.track.burnLap - Math.max(0, c.fuel - 0.5 * this.track.burnLap)); let loss = this.track.pit.loss * (this.easy ? 0.55 : 1) + Math.max(RM.serviceTime(add), c.wing > 0.25 && c.fixNose !== false ? RM.WING_TIME : 0) + c.pen;
      // Both cars in on the same lap: whichever comes second waits until the first has gone.
      const m = this.cars[c.id ^ 1], apart = (m.D - c.D) / this.track.L * this.track.lapTime, both = m.state === 'race' && (m.order || (m.pit && m.pit.phase !== 'out')) && Math.abs(apart) < SPLIT, first = both && (apart > 0 ? m.order || { fuelLaps: 0 } : { fuelLaps }), car = apart > 0 ? m : c;
      const wait = both ? Math.max(0, RM.serviceTime(Math.max(0, first.fuelLaps * this.track.burnLap - car.fuel)) + 4 - Math.abs(apart)) : 0; if (apart > 0) loss += wait;
      let p = 1; for (const o of this.order) { if (o === c || o.state !== 'race') continue; if (o.pos < c.pos) p++; else if (o.gap !== null && c.gap !== null && o.gap - c.gap < loss) p++; }
      return { pos: p, loss, wait, first: apart <= 0, service: Math.max(RM.serviceTime(add), c.wing > 0.25 && c.fixNose !== false ? RM.WING_TIME : 0) + c.pen, add };
    }
  }
  RM.Race = Race;
})(typeof window !== 'undefined' ? window : globalThis);
