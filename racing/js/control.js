/* Race control and what goes wrong on track: safety car, virtual safety car, damage, penalties and
 * team orders. The safety car is a real car on the road: it waits at the pit exit, picks up the
 * leader, bunches the field behind it for a lap, and pulls in. */
(function (root) {
  'use strict';
  const RM = root.RM, N = RM.N, LEN = RM.CAR_LEN;
  const SC_TOP = 52, SC_K = 0.68, STRIKES = 4;                 // m/s; share of racing speed; track-limit strikes before a penalty
  const WING = RM.WING_TIME = 8.5;                             // s to change a broken nose
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  // Speed of the safety car round the lap: a brisk road car, never braking or accelerating hard.
  function calmSpeeds(t) {
    if (t.scv) return t.scv; const V = Float32Array.from(t.ref.v, v => Math.min(SC_TOP, v * SC_K));
    for (let q = 2 * N; q >= 0; q--) V[q % N] = Math.min(V[q % N], Math.sqrt(V[(q + 1) % N] ** 2 + 2 * 7 * t.ds));
    for (let q = 0; q < 2 * N; q++) V[(q + 1) % N] = Math.min(V[(q + 1) % N], Math.sqrt(V[q % N] ** 2 + 2 * 5 * t.ds));
    return (t.scv = V);
  }

  Object.defineProperties(RM.Race.prototype, Object.getOwnPropertyDescriptors({      // not Object.assign, which would copy the value of `easy` and not the getter
    /* ---------- slowing the race down ---------- */
    get easy() { return !!((this.vsc && !this.vsc.end) || (this.sc && this.sc.phase !== 'leave')); },      // pit stops are cheap right now
    neutralise(c) {                                            // a car is stuck: often marshals clear it, sometimes the race must slow down, and one full safety car a race is enough
      if (this.flag || this.vsc || this.sc || this.quali) return; const q = this.r(), left = this.laps - this.leadLap();
      if (q < 0.3 && left >= 4 && !this.scUsed) this.callSafetyCar(); else if (q < (this.scUsed ? 0.3 : 0.5)) { this.vsc = { t0: this.time, until: this.time + this.r.range(55, 105) }; this.say('Virtual safety car. No overtaking, and pit stops cost less time.', 'flag'); }
    },
    callSafetyCar() {
      const t = this.track; this.scUsed = true; this.sc = { phase: 'wait', D: 0, n: t.pitSign * (t.width / 2 + 7), v: 0, psi: 0, pD: 0, pn: 0, pp: 0, t0: this.time, caught: false, free: [] };
      this.sc.D = this.sc.pD = t.pit.b - 40; this.sc.pn = this.sc.n; this.say('Safety car. Slow down, no overtaking. The field will bunch up behind it.', 'flag');
    },
    // Seconds between cars under caution: enough for daylight at the slowest corner on the circuit, so that a queue flows through it instead of bunching up. Opened as the field slows.
    queueGap(k, u) { const t = this.track; if (!t.crawl) t.crawl = Math.min(...t.ref.v); return 0.3 + (clamp((LEN + 5) / (t.crawl * k), 0.5, 1.2) - 0.3) * u; },
    caution(dt) {
      if (this.sc) this.stepSafetyCar(dt);
      const V = this.vsc; if (!V) return;
      if (this.time > V.until) { V.end = V.end || (this.say('Virtual safety car ending. Racing again.', 'flag'), this.time); if (this.time > V.end + 2) { this.vsc = this.slow = null; return; } }
      const u = V.end ? 1 - (this.time - V.end) / 2 : clamp((this.time - V.t0) / 5, 0, 1);      // eased in and out, so nobody stamps on the brakes
      this.slow = { k: 1 - 0.30 * u, top: 95 - 38 * u, gap: this.queueGap(0.70, u) };
    },
    stepSafetyCar(dt) {
      const S = this.sc, t = this.track, L = t.L, P = t.pit; S.pD = S.D; S.pn = S.n; S.pp = S.psi;
      const lead = this.order.find(c => c.state === 'race' && !c.pit), u = S.phase === 'leave' ? 1 - (this.time - S.green) / 2 : clamp((this.time - S.t0) / 5, 0, 1);
      this.slow = u > 0 ? { k: 1 - 0.17 * u, top: 95 - 23 * u, gap: this.queueGap(0.75, u) } : null;
      if (S.phase === 'wait' && !S.off && this.time - S.t0 > 130) { S.off = true; this.restart = this.time; this.say('The track is clear and the safety car is not needed. Green flag!', 'flag'); }
      if (!lead || this.flag || S.off) { if (S.phase !== 'leave') { S.phase = 'leave'; S.green = this.time; } if (this.time > S.green + 3) this.sc = this.slow = null; return; }
      if (S.phase === 'wait') {
        const gap = c => ((P.b - c.D) % L + L) % L, here = c => gap(c) <= 330 && gap(c) >= 120;
        const first = here(lead) ? lead : this.time - S.t0 > 75 && this.order.find(c => c.state === 'race' && !c.pit && here(c)); if (!first) return;      // the leader may be in the pits as it goes by, so it does not wait for ever
        const d = gap(first); S.phase = 'lead'; S.D = S.pD = first.D + d - 40; S.end = first.D + d - P.b + P.a + L; return;
      }
      if (!S.caught && this.rel(S, lead) < 190) { S.caught = true; S.free = this.cars.filter(c => c.state === 'race' && !c.pit && this.rel(c, lead) > 0 && this.rel(S, c) > 0).map(c => c.id); }      // anyone between it and the leader is waved past
      S.free = S.free.filter(id => this.rel(S, this.cars[id]) > -LEN && this.cars[id].state === 'race');
      const want = calmSpeeds(t)[this.node(S.D)] * (S.caught ? S.free.length ? 0.75 : 1 : 0.55); S.v += clamp(want - S.v, -9 * dt, 6 * dt);
      S.D += S.v * dt; const edge = t.pitSign * (t.width / 2 - 1.4), line = t.line.n[this.node(S.D)], x = this.x(S);
      let to = S.caught && !S.free.length ? line : edge;
      if (S.phase === 'leave') to = edge + (P.lane - edge) * sm((S.D - S.end) / P.blend);
      S.n += clamp(to - S.n, -(S.phase === 'leave' ? 14 : 3.2) * dt, (S.phase === 'leave' ? 14 : 3.2) * dt); S.psi = Math.atan2(S.n - S.pn, Math.max(0.3, S.D - S.pD));
      if (S.phase === 'lead' && S.D > S.end - L * 0.45) {
        const q = this.queue(), loose = q.filter((c, i) => i && this.rel(q[i - 1], c) > 1.6 * Math.max(20, c.v) + 20).length;
        if (loose > 6 && !S.extra && this.laps - this.leadLap() > 5) { S.extra = true; S.end += L; } else { S.phase = 'in'; this.say('Safety car in this lap. Get ready for the restart.', 'flag'); }
      }
      if (S.phase === 'in' && S.D >= S.end) { S.phase = 'leave'; S.green = this.restart = this.time; this.drsD = lead.D - this.x(lead) + L; this.say('Safety car is in. Green flag! No passing before the line.', 'flag'); }
      if (S.phase === 'leave' && this.time > S.green + 14) this.sc = null;
    },
    queue() { const S = this.sc, L = this.track.L; return this.cars.filter(c => c.state === 'race' && !c.pit).sort((a, b) => ((S.D - a.D) % L + L) % L - ((S.D - b.D) % L + L) % L); },
    behindSafetyCar(c, lim) {                                  // speed limit from the safety car itself
      const S = this.sc; if (!S || !S.caught || S.phase === 'leave' || S.free.includes(c.id)) return lim; const g = this.rel(S, c) - 13 - 0.45 * c.v;
      return g > 220 || g < -60 ? lim : Math.min(lim, g > 0 ? Math.sqrt(S.v * S.v + 2 * 7 * g) : Math.max(S.v * 0.6, S.v + g * 0.5));
    },
    held(c) { return !!this.slow || (this.sc && this.sc.phase === 'leave' && this.x(c) < 0 && this.x(c) > this.track.pit.a - 1500); },      // no passing under caution, or before the line at a restart

    /* ---------- damage ---------- */
    hurt(c, wing, floor) { c.wing = Math.min(1, c.wing + wing); c.floor = Math.min(1, c.floor + (floor || 0)); c.dmg = c.wing + 0.6 * c.floor; },
    puncture(c) {
      if (c.flat || c.state !== 'race' || c.pit) return; c.flat = true; c.flatT = this.time; c.flatV = Math.max(48, c.v); this.say(c.name + ' has a puncture and must limp back to the pits.', 'bad', c);
      if (!c.player || c.auto) this.emergency(c);
    },
    emergency(c) { if (c.order || this.quali) return; const left = this.laps - c.laps - 1, a = left > 0 && this.advice(c), nx = a && a.next; if (left > 0) c.order = { tyre: nx ? nx.tyre : c.tyre.c, fuelLaps: Math.min(RM.maxFuelLaps(this.track), (nx ? nx.laps : left) + 0.45) }; },
    contact(c, o, hit, along) {                                // `hit` is the closing speed in m/s; `along` means nose to tail, c behind o
      const k = c.id < o.id ? c.id * 32 + o.id : o.id * 32 + c.id, last = this.bumps[k]; this.bumps[k] = this.time; if (last && this.time - last < 3) return;
      this.contacts++; if (hit < 1.5 || this.time < this.green + 0.5) return; const r = this.r; this.mark('contact', c, o);
      this.clashes.push([c.id, o.id]); let text = `${c.name} and ${o.name} touch`;
      if (along) {
        if (hit > 3) { this.hurt(c, clamp((hit - 2) / 11 * r.range(0.5, 1.2), 0, 1)); text = `${c.name} runs into the back of ${o.name}` + (c.wing > 0.3 ? ' and breaks a front wing' : ''); }
        if (hit > 5 && r() < 0.3) this.puncture(o);
      } else if (r() < 0.10 * hit) { const q = r() < 0.5 ? c : o; if (r() < 0.35) this.puncture(q); else { this.hurt(q, 0, r.range(0.2, 0.6)); text += `. ${q.name} has floor damage`; } }
      this.say(text + '.', c.player || o.player ? 'bad' : 'warn', c.player ? c : o);
      // A proper hit bends the suspension: likelier the harder it is, and half as likely for the car that was hit.
      const bad = clamp((hit - 3.5) / 11, 0, 0.65); if (r() < bad * 0.5) this.retire(o, 'has too much damage to go on', true); if (r() < bad) return this.retire(c, 'has too much damage to go on', true);
      if (along && hit > 3.5) this.cases.push({ at: this.time + r.range(18, 40), id: c.id, sec: hit > 9 ? 10 : 5, why: 'causing a collision with ' + o.name, sure: 0.75 });
    },

    /* ---------- penalties ---------- */
    stewards() {
      for (const q of this.cases) if (this.time >= q.at && !q.done) { q.done = true; const c = this.cars[q.id]; if (c.state === 'out') continue; if (this.r() < q.sure) this.penalise(c, q.sec, q.why); else this.say(`Stewards: no further action for ${c.name}.`, c.player ? 'good' : 'info', c); }
    },
    penalise(c, sec, why) {
      if (this.quali) return; c.pens.push({ sec, why }); if (c.state === 'done') c.finish += sec; else c.pen += sec;
      this.say(`${sec} second penalty for ${c.name}: ${why}.`, c.player ? 'bad' : 'warn', c);
    },
    strike(c) {                                                // all four wheels over the line
      if (this.quali) { c.spoilt = true; return; } if (this.time < this.green + 20 || c.flat || this.slow) return; c.offs++;
      if (c.offs >= STRIKES) { c.offs = 0; this.penalise(c, 5, 'exceeding track limits'); } else if (c.offs === STRIKES - 1) this.say(`${c.name} is warned about track limits. Once more is a penalty.`, c.player ? 'bad' : 'info', c);
    },

    /* ---------- team orders ----------
     * free: race each other. hold: nobody passes. swap: the car ahead lets the other one by, then hold. */
    teamOrder(team, kind) {
      const [a, b] = this.cars.filter(c => c.team === team); a.lets = b.lets = -1; a.keep = b.keep = kind === 'hold'; this.orders[team] = kind; if (kind !== 'swap') return;
      const [front, back] = a.D > b.D ? [a, b] : [b, a]; if (front.state !== 'race' || back.state !== 'race') { this.orders[team] = 'free'; return; }
      if (back.pos !== front.pos + 1 || front.D - back.D > 4 * Math.max(30, front.v)) { this.orders[team] = 'free'; this.say(`${back.name} is not close enough behind ${front.name} to swap places.`, 'info', front); return; }
      if (front.morale < 0.4 && this.r() < 0.6) { this.orders[team] = 'free'; this.say(`${front.name} refuses: "I'm not giving this place away."`, front.player ? 'bad' : 'info', front); return; }
      front.lets = back.id; if (front.player) this.say(`${front.name}: "Understood, I'll let ${back.name.split(' ')[0]} through."`, 'info', front); else this.say(`${front.tm.name} tells ${front.name} to let ${back.name} by.`, 'info', front);
    },
    stepOrders() {
      for (const c of this.cars) if (c.lets >= 0) { const o = this.cars[c.lets]; if (c.state !== 'race' || o.state !== 'race') { this.teamOrder(c.team, 'free'); continue; } if (o.D < c.D && o.pos > c.pos + 1) { this.teamOrder(c.team, 'free'); if (c.player) this.say('Swap called off: another car is between your two.', 'info', c); continue; } if (o.D - c.D > LEN + 4) { this.teamOrder(c.team, 'hold'); c.gave = (c.gave || 0) + 1; if (c.player) this.say(`Swap done. ${o.name} is ahead.`, 'good', o); } }
    },
    aiOrders(c) {                                              // once a lap: is the slower team-mate in the way?
      const m = this.cars.find(o => o !== c && o.team === c.team); if (c.player || m.state !== 'race' || m.pit || c.laps < 2 || this.orders[c.team] === 'swap' || this.order[c.pos - 2] !== m || c.int === null || c.int > 1.3) return;
      if (this.paceEstimate(m) - this.paceEstimate(c) > 0.45 && this.r() < 0.4) this.teamOrder(c.team, 'swap');
    }
  }));
})(typeof window !== 'undefined' ? window : globalThis);
