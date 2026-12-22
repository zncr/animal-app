/* Qualifying: twelve minutes, twenty cars, one lap that counts. The cars are the race cars on the
 * same road, carrying the fuel they will start the race with. The tyres that do a car's best lap are
 * the ones it starts on, as worn as they then are. In the rain, tyres for the start are free.
 * Each run is an out lap to warm the tyres and find a gap, a flying lap, and a lap back in.
 * The road gets quicker as rubber goes down, but going late means traffic and no second chance. */
(function (root) {
  'use strict';
  const RM = root.RM, N = RM.N, CP = 32, LEN = RM.CAR_LEN;
  RM.QUALI = 720;                                              // s
  RM.PUSH = [{ name: 'Safe lap', pace: 1 }, { name: 'Push', pace: 2 }, { name: 'Flat out', pace: 3 }];
  const MIN_FUEL = RM.MIN_FUEL = 3.5;                          // laps: enough for one run
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  RM.Qualifying = class extends RM.Race {
    // o: { track, lines, seed, weather, playerTeam, raceLaps, plan: { carId: { tyre, fuelLaps } } }
    constructor(o) {
      super(Object.assign({}, o, { track: RM.forQuali(o.track), laps: 999, rubber: 0, grid: RM.entrants().map(e => e.id), start: Object.fromEntries(RM.entrants().map(e => [e.id, { tyre: 'S', fuelLaps: 3 }])) }));
      const t = this.track, last = t.corners[t.corners.length - 1]; this.quali = true; this.phase = 'race'; this.green = -100; this.length = RM.QUALI; this.laps1 = 0; this.pole = null; this.ref = null;
      this.launch = (last.from - Math.round(60 / t.ds)) * t.ds / t.L;      // share of the lap after which an out lap turns into a run-up
      const outLap = t.lapTime * 1.32;
      this.cars.forEach(c => {
        Object.assign(c, { state: 'garage', run: null, sets: 3, push: 1, cruise: false, best: null, spoilt: false, cpl: new Float64Array(CP + 1), delta: null, tries: [], v: 0, kit: [], bestSet: null });
        const p = (o.plan && o.plan[c.id]) || this.aiStart(o.track, o.raceLaps || RM.LAPS); c.raceTyre = RM.TYRES[p.tyre].wet ? 'S' : p.tyre; c.raceFuel = Math.max(MIN_FUEL, Math.min(RM.maxFuelLaps(t), p.fuelLaps));
        c.plans = [this.r.range(4, 210), this.length - outLap - this.r.range(6, 85)];
      });
      this.order = this.cars.slice().sort((a, b) => b.skill - a.skill); this.rank();
    }
    over() { return this.time > this.length && !this.cars.some(c => c.state === 'race' && c.run === 'fly'); }
    leadLap() { return 0; }
    get left() { return Math.max(0, this.length - this.time); }
    canSend(c) { return c.state === 'garage' && (c.sets > 0 || c.kit.length > 0) && this.time < this.length - this.track.lapTime * 1.15; }
    // o: { tyre, push } for a new set, or { used: index into c.kit, push } to go again on one that has run
    send(c, o) {
      if (!this.canSend(c)) return false; const t = this.track, P = t.pit; o = o || {}; let set = o.used !== undefined ? c.kit[o.used] : null; if (!set && !c.sets) return false;
      if (set) { set.h.fill(0.6); set.heat = 0.6; } else { set = RM.newTyre(o.tyre || (this.wet > 0.45 ? 'W' : this.wet > 0.12 ? 'I' : c.raceTyre), 0.6); c.kit.push(set); c.sets--; }
      Object.assign(c, { state: 'race', run: 'out', cruise: true, spoilt: false, delta: null, D: t.L + P.boxX(c.team), n: P.box, psi: 0, kc: 0, v: 0, a: 0, pit: { phase: 'out', t: 0 }, b0: 0, order: null, fuel: c.raceFuel * t.burnLap, canBoost: false, lock: 0, soc: RM.BATTERY, engine: 2, stance: 1, move: null, think: 0, cornerIdx: -1, dmg: 0, wing: 0, floor: 0, flat: false });
      c.pD = c.D; c.pn = c.n; c.pp = 0; c.tyre = set; if (o.push !== undefined) c.push = o.push; c.pace = RM.PUSH[c.push].pace; c.s = ((c.D % t.L) + t.L) % t.L;
      c.plan.n.set(c.plan.home.n); c.plan.k.set(c.plan.home.k); c.plan.env.set(c.plan.home.env); if (c.player) this.say(c.name + ' is heading out.', 'info', c); return true;
    }
    abort(c) { if (c.state === 'race' && c.run !== 'in') { c.run = 'in'; c.cruise = true; c.delta = null; } }
    pitThisLap(c) { return c.run === 'in'; }
    beginStop(c) { c.state = 'garage'; c.pit = null; c.v = 0; c.run = null; c.cruise = false; c.near = []; c.fwd = []; c.waving = 0; if (c.player && !c.auto && this.canSend(c)) this.say(`${c.name} is back in the garage, ${c.sets} new ${c.sets === 1 ? 'set' : 'sets'} of tyres left.`, 'info', c); }
    call() {}
    aiOrders() {}
    useBattery(c) { c.ers = 1; }                               // boost is only for chasing another car, so nobody has it here
    target(c) { const o = super.target(c); return o && (this.yieldTo(o, c) === o) ? o : null; }

    // Out lap and in lap: well off the pace, dropping back near the end of the out lap to find clear road.
    cruiseLimit(c, lim) {
      let k = 0.80, top = 66; const part = (c.D / this.track.L) % 1, o = c.ahead;
      if (c.run === 'out' && !c.pit) {
        if (part > this.launch) { c.cruise = false; return lim; }
        if (part > 0.45 && o && o.cruise && o.run === 'out' && c.aGap < 4.5 * Math.max(18, c.v) && this.left > this.track.lapTime * (1 - part) * 1.5 + 6) k = 0.62;
      }
      return Math.min(lim * k, top);
    }
    checkpoints(c, D0) {
      const L = this.track.L, step = L / CP, a = Math.floor(D0 / step), b = Math.floor(c.D / step); if (b <= a) return;
      const now = this.time - RM.DT * (c.D - b * step) / Math.max(1e-6, c.D - D0), q = b % CP;
      if (c.run === 'fly') { c.cpl[q || CP] = now - c.lapT0; c.delta = this.ref ? now - c.lapT0 - this.ref[q || CP] : null; }
      if (q) return; this.laps1++; c.tyre.age++;
      if (c.run === 'fly') {
        const T = now - c.lapT0, was = this.pole && this.pole.t, first = !this.pole || T < this.pole.t; c.last = T; c.tries.push(c.spoilt ? null : T); c.run = 'in'; c.cruise = true; c.delta = null;
        if (c.spoilt) this.say(`${c.name}'s lap is deleted for track limits.`, c.player ? 'bad' : 'info', c);
        else {
          if (!c.best || T < c.best) { c.best = T; c.bestSet = c.tyre; c.lastTrace = Float32Array.from(c.trace); }
          if (first) { this.pole = { t: T, id: c.id }; this.ref = Float64Array.from(c.cpl); }
          this.rank(); if (first) this.say(`${c.name} goes fastest${was ? ' by ' + (was - T).toFixed(2) + ' s' : ''}.`, c.player ? 'good' : 'flag', c); else if (c.player) this.say(`${c.name} sets P${c.pos}, ${(T - this.pole.t).toFixed(2)} s off the best.`, 'info', c);
        }
      } else if (c.run === 'out' && !c.pit) {
        if (this.time > this.length) { c.run = 'in'; c.cruise = true; if (c.player) this.say(`${c.name} was too late to start a lap.`, 'bad', c); }
        else { c.run = 'fly'; c.cruise = false; c.lapT0 = now; c.spoilt = false; c.cpl.fill(0); }
      }
    }
    rank() {
      if (!this.quali) return super.rank();
      this.order.sort((a, b) => (a.best || 1e9) - (b.best || 1e9)); const top = this.order[0].best;
      this.order.forEach((c, i) => { c.pos = i + 1; c.gap = c.best && top ? c.best - top : null; c.int = null; c.lapsDown = 0; });
    }
    step() {
      super.step(); if (this.phase === 'over') return;
      if (this.time >= this.length && !this.flagged) { this.flagged = true; this.say('Chequered flag. Laps already started still count.', 'flag'); }
      for (const c of this.cars) if (c.state === 'garage' && (!c.player || c.auto)) {
        const wetSoon = this.weather.rain(this.time + 120) > 0.1 && this.rain < 0.05, at = c.plans[0]; if (at === undefined || (this.time < at && !(wetSoon && c.sets === 3 && this.r() < 0.01))) continue;
        c.plans.shift(); this.send(c, { push: c.sets === 3 ? 1 : 2 });      // a new set each time: the better lap decides which one starts the race
      }
    }
    /* Starting order, with the tyres and fuel each car must start on. Anyone without a time lines up at
     * the back. `set` is null when the start tyres are free: no lap, or a lap on wet-weather tyres. */
    grid() { return this.order.map(c => { const q = c.bestSet; return { id: c.id, time: c.best, fuel: c.raceFuel, set: q && !RM.TYRES[q.c].wet ? RM.packTyre(q) : null }; }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
