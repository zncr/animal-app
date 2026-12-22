/* The voice on the radio. During a race your engineer watches both cars and speaks up when a decision
 * is due: cover a rival's stop, wait for rain, use a safety car, cool a tyre. You accept or ignore each
 * one. They work from estimates, so some calls are wrong; how sure they sound is a real clue. */
(function (root) {
  'use strict';
  const RM = root.RM, LAST = 26, REST = 30;                    // s a call stays open; s of quiet between calls to one car
  const SURE = RM.SURE = ['A hunch', 'Fairly sure', 'Sure'];
  const inLaps = n => n <= 0 ? 'any moment' : n === 1 ? 'in about 1 lap' : `in about ${n} laps`, low = k => RM.TYRES[k].name.toLowerCase() + 's';

  Object.defineProperties(RM.Race.prototype, Object.getOwnPropertyDescriptors({
    engineer(dt) {
      if (this.quali || this.playerTeam < 0 || this.phase !== 'race') return; if ((this.engT = (this.engT || 0) - dt) > 0) return; this.engT = 1;
      this.judge(); for (const c of this.cars) if (c.player) this.listen(c);
    },
    listen(c) {
      const q = c.call; if (q && (this.time > q.until || c.state !== 'race' || c.pit || (q.stop && c.order))) { c.call = null; c.callT = this.time; if (q.kind !== 'must' && q.kind !== 'other') (c.deaf || (c.deaf = {}))[q.kind] = c.laps + (q.kind === 'attack' ? 4 : 2); }      // no answer is an answer too: do not ask the same thing again at once
      if ((c.call && c.call.kind === 'must') || c.state !== 'race' || c.pit || this.flag) return;
      if (c.auto) { const n = this.time > this.green + 45 && this.idea(c); if (n && n.act.pace !== undefined) { c.pace = n.act.pace; this.say(`Engineer: ${n.text.replace(/ Ease off.*| Pushing now.*/, '')} ${c.name} is told to ease off.`, 'info', c); } return; }      // looked after: done, not asked
      const must = this.must(c) || this.same(c); if (!must && (c.call || this.time < this.green + 45 || this.time - (c.callT || -99) < REST)) return;
      const n = must || this.idea(c); if (!n || (c.deaf && c.deaf[n.kind] > c.laps)) return;
      c.call = Object.assign({ at: this.time, until: this.time + LAST }, n); if (n.claim) this.calls.push(Object.assign({ car: c.id, lap: c.laps + 1, right: null }, n.claim));
      this.say(`Engineer to ${c.name.split(' ')[0]}: ${n.text}`, 'call', c);
    },
    // No choice about this one: the car will not make another lap.
    must(c) {
      const t = this.track, part = (c.D / t.L) % 1, left = this.laps - c.laps - 1; if (c.auto || c.order || c.D < 0 || left < 1 || part > 0.8) return null;
      const dry = c.fuel / t.burnLap - (1 - part) < 1.04; if (!dry && !c.flat) return this.other(c, left); const a = this.advice(c), n = (a && (a.nowNext || a.next)) || { tyre: this.wet > 0.45 ? 'W' : this.wet > 0.12 ? 'I' : 'M', laps: left };
      return { kind: 'must', text: c.flat ? 'You have a puncture. Box this lap.' : `There is no fuel for another lap. Box now for ${low(n.tyre)}.`, sure: 2, stop: true, act: { box: { tyre: n.tyre, laps: n.laps } }, yes: 'Box this lap', no: 'Stay out' };
    },
    // The second dry compound: said while a stop still fits, once the fuel would last to the end or time is running out.
    other(c, left) {
      if (!RM.needsOther(this, c) || (left > 2 && c.fuel < (left + 0.9) * this.track.burnLap)) return null; const a = this.advice(c), n = a && (a.nowNext || a.next); if (!n || (left > 2 && a.stopIn > 1) || n.tyre === c.tyre.c) return null;
      return { kind: 'other', text: `You have only used ${low(c.tyre.c)}. Without a second type of dry tyre there is a ${RM.ONE_TYRE} second penalty at the flag. Box ${left > 2 ? 'soon' : 'now'} for ${low(n.tyre)}.`, sure: 2, stop: true, act: { box: { tyre: n.tyre, laps: n.laps } }, yes: 'Box this lap', no: 'Stay out' };
    },
    // An order for the same tyre again, with nothing left to put it right later.
    same(c) {
      const o = c.order, left = this.laps - c.laps - 1; if (!o || c.auto || o.told || o.tyre !== RM.onlyTyre(c) || o.fuelLaps < left - 0.1) return null; o.told = true; const a = this.advice(c), n = a && (a.nowNext || a.next); if (!n || n.tyre === o.tyre) return null;
      return { kind: 'same', text: `Those are ${low(o.tyre)} again, and there is a ${RM.ONE_TYRE} second penalty for using only one type of dry tyre. Fit ${low(n.tyre)} instead?`, sure: 2, act: { box: { tyre: n.tyre, laps: n.laps } }, yes: `Fit ${low(n.tyre)}`, no: `Keep ${low(o.tyre)}` };
    },
    // The most pressing thing to say to this car right now, if there is one.
    idea(c) {
      const t = this.track, r = this.er, y = c.tyre, part = (c.D / t.L) % 1, left = this.laps - c.laps - 1, adv = this.advice(c), lap = t.lapTime * 1.04, early = part < 0.72, stay = c.stay > c.laps;
      const box = (kind, text, sure, claim) => ({ kind, text, sure, claim, stop: true, act: { box: { tyre: adv.nowNext.tyre, laps: adv.nowNext.laps } }, yes: 'Box this lap', no: 'Stay out' });
      const soon = adv && adv.next && adv.nowNext && adv.stopIn !== null && !c.order && !c.auto;
      // a cheap stop
      if (this.easy && soon && early && adv.stopIn <= 5 && left > 1 && y.age >= 3) return box('caution', `${this.sc ? 'Safety car' : 'Virtual safety car'}. A stop costs about half as much now, and you need one anyway.`, 2);
      // rain on the way: is it worth waiting for?
      if (!RM.TYRES[y.c].wet && this.wet < 0.12 && this.rain < 0.05) {
        for (let n = 1; n <= 4 && n < left; n++) { const p = this.weather.chance(this.time + n * lap, this.time); if (p < 0.5) continue;
          if (!c.auto && !stay && (c.order || (soon && adv.stopIn <= n)) && c.fuel > (n + 0.6) * t.burnLap && y.wear + n * t.abrasion / RM.TYRES[y.c].life < 1.1) return { kind: 'rain', text: `Rain ${inLaps(n)}. Stay out until it comes and make one stop for wet tyres, not two.`, sure: p > 0.85 ? 2 : p > 0.65 ? 1 : 0, claim: { what: 'rain', by: this.time + (n + 1) * lap }, act: { stay: c.laps + n + 1 }, yes: 'Stay out', no: 'Ignore' }; break; }
      }
      // the wrong tyre for the road
      if (soon && early && !!RM.TYRES[adv.nowNext.tyre].wet !== !!RM.TYRES[y.c].wet && adv.stopIn <= 1 && !stay) return box('switch', `${RM.TYRES[adv.nowNext.tyre].name}s are the faster tyre now.`, 2);
      // tyres in trouble
      const hot = y.h.indexOf(Math.max(...y.h));
      if (y.h[hot] > 1.06 && c.pace >= 2) return { kind: 'hot', text: `The ${RM.CORNERS[hot]} tyre is overheating and starting to blister. Ease off for a lap.`, sure: 2, act: { pace: 1 }, yes: 'Ease off', no: 'Keep pushing' };
      if (y.heat < 0.75 && c.pace >= 2 && !RM.TYRES[y.c].wet && !this.slow) return { kind: 'cold', text: 'The tyres are still cold. Pushing now will tear the rubber.', sure: 2, act: { pace: 1 }, yes: 'Ease off', no: 'Keep pushing' };
      // stops around you
      if (soon && early && part > 0.25 && !stay && left > 2 && !this.slow && adv.nowCost < 3.5) {      // never for a stop that is far too early
        const dn = this.order[c.pos], up = this.order[c.pos - 2], racing = o => o && o.state === 'race' && !o.pit && o.team !== c.team, sure = right => { const q = r(); return right ? (q < 0.55 ? 2 : q < 0.9 ? 1 : 0) : q < 0.12 ? 2 : q < 0.5 ? 1 : 0; };
        if (racing(dn) && dn.int !== null && dn.int < 2.6 && adv.stopIn <= 3) {
          const a = this.advice(dn), due = !!dn.order || (a && a.stopIn !== null && a.stopIn <= 1), wrong = r() < 0.02; if ((due && r() < 0.12) || (!due && wrong)) return box('cover', `${dn.name} looks ready to stop and jump you on new tyres. Box first to cover it.`, sure(due), { what: 'stop', id: dn.id, n: dn.stops, by: this.time + 1.9 * lap });
        }
        if (racing(up) && c.int !== null && c.int < 2.2 && adv.stopIn <= 2 && adv.nowCost < 1) {      // an early stop that costs more than this loses the place more often than it wins it
          const a = this.advice(up); if (a && (a.stopIn === null || a.stopIn >= 1) && r() < 0.06) return box('jump', `You are stuck behind ${up.name}. Stop now and new tyres could put you ahead when they stop.`, a.stopIn === null ? 0 : 1); }
      }
      // a rival within reach
      if (c.canBoost && c.ahead && c.ahead.pos === c.pos - 1 && c.ahead.team !== c.team && c.soc > RM.BATTERY * 0.65 && c.ers !== 2 && !this.slow && r() < 0.04) return { kind: 'attack', text: `You are within a second of ${c.ahead.name} with a full battery. Go for it.`, sure: 1, act: { ers: 2, stance: 2 }, yes: 'Attack', no: 'Not yet' };
      return null;
    },
    answer(c, yes) {
      const q = c.call; if (!q) return; c.call = null; c.callT = this.time; (c.deaf || (c.deaf = {}))[q.kind] = c.laps + (q.kind === 'attack' ? 4 : yes ? 1 : 2); const a = q.act; if (!yes) return;
      if (a.box) { c.stay = 0; c.want = { tyre: a.box.tyre, fuelLaps: a.box.laps }; c.order = { tyre: a.box.tyre, fuelLaps: Math.min(RM.maxFuelLaps(this.track), a.box.laps + 0.4) }; }
      if (a.stay) { c.order = null; c.stay = a.stay; } for (const k of ['pace', 'ers', 'stance']) if (a[k] !== undefined) c[k] = a[k]; c.think = 0;
    },
    // Were they right? Only calls that claim something about the future can be checked.
    judge() { for (const q of this.calls) if (q.right === null) { if (q.what === 'rain' ? this.rain > 0.08 : this.cars[q.id].stops > q.n || !!this.cars[q.id].pit) q.right = true; else if (this.time > q.by) q.right = false; } }
  }));
  // One sentence for the result page.
  RM.engineerRecord = R => { const L = (R.calls || []).filter(q => q.right !== null), ok = L.filter(q => q.right).length; return L.length ? `Your engineer predicted rain or a rival's stop ${L.length === 1 ? 'once' : L.length === 2 ? 'twice' : L.length + ' times'} and was right ${ok === L.length ? (ok === 1 ? '' : 'every time') : ok ? (ok === 1 ? 'once' : ok === 2 ? 'twice' : ok + ' times') : 'about none of them'}.`.replace(' .', '.') : ''; };
})(typeof window !== 'undefined' ? window : globalThis);
