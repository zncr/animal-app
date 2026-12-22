// The two-compound rule, a second car that looks after itself, and small mistakes.
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const t = RM.makeTrack(4242, { style: 2 }), lines = RM.entrants().map(() => t.line), dry = { rain: () => 0, chance: () => 0, cells: [] }, grid = [...Array(20).keys()], two = L => L.some(k => RM.TYRES[k].wet) || new Set(L).size > 1;
const race = o => new RM.Race(Object.assign({ track: t, lines, laps: 8, seed: 3, grid, weather: dry, playerTeam: 3 }, o)), until = (R, f, s) => { const end = R.time + (s || 1500); while (R.phase !== 'over' && R.time < end && !f(R)) R.step(); };

test('two dry compounds: every plan uses them, at any race length, and rain sets a car free', () => {
  for (const laps of [8, 15, 25]) for (const o of [null, { carry: true }, { tyre: 'M', wear: 0.2, fuelLaps: 4.4 }, { tyre: 'H', wear: 0.1, fuelLaps: 6.4 }]) { const L = RM.planRace(t, laps, 0, 1, o); assert.ok(L.length); for (const p of L) { assert.ok(two(p.stints.map(s => s.tyre)) && !p.one, laps + ' laps: ' + p.stints.map(s => s.tyre).join('')); assert.equal(p.stints.reduce((a, s) => a + s.laps, 0), laps); } }
  const q = { left: 7, tyre: 'M', wear: 0.5, fuel: 1.5 * t.burnLap, wet: 0 }; for (const need of ['M', 'H']) { const a = RM.advise(t, Object.assign({ need }, q)); assert.ok(a.rest.some(s => s.tyre !== need), 'the rest of the race puts it right'); }
  const R = race({}), c = R.cars[6]; until(R, () => c.D > 100); assert.equal(RM.onlyTyre(c), c.stints[0]); assert.ok(RM.needsOther(R, c)); const k = c.stints[0], o = k === 'M' ? 'H' : 'M';
  assert.match(RM.orderNote(R, c, k, 20), /30 s/); assert.match(RM.orderNote(R, c, k, 2), /second type of dry tyre/); assert.equal(RM.orderNote(R, c, o, 20), ''); c.stints.push('I'); assert.ok(!RM.needsOther(R, c)); assert.equal(RM.orderNote(R, c, k, 20), ''); c.stints[1] = o; assert.equal(RM.onlyTyre(c), '');
});
test('two dry compounds: rivals keep to it, and a car that does not is penalised and told', () => {
  const R = race({ laps: 10, seed: 8 }), c = R.cars[6]; R.neutralise = () => {}; let said = 0, warned = 0; until(R, () => { if (c.call) { if (c.call.kind === 'other' || c.call.kind === 'same') warned++; R.answer(c, false); } if (c.state === 'race' && !c.order && !c.pit && c.fuel < 1.6 * t.burnLap && R.laps - c.laps > 1) c.order = { tyre: c.stints[0], fuelLaps: R.laps - c.laps }; return false; }); said = R.msgs.filter(e => /one type of dry tyre/.test(e.text)).length;
  assert.equal(new Set(c.stints).size, 1); if (c.state === 'done') { assert.ok(c.stops >= 1 && warned >= 1, 'warned ' + warned); assert.ok(c.pens.some(p => p.sec === RM.ONE_TYRE) && said >= 1); }
  for (const o of R.cars) if (o !== c && o.state === 'done') assert.ok(two(o.stints), o.code + ' ' + o.stints.join(''));
});
test('the second car looks after itself until you take over, and can be handed back', () => {
  const R = race({ laps: 10, seed: 5 }), a = R.cars[6], b = R.cars[7]; assert.ok(!a.auto && b.auto); assert.ok(race({ auto: [0, 1] }).cars[6].auto && !race({ auto: [] }).cars[7].auto);
  let asked = 0; until(R, () => { if (b.call) asked++; if (a.call) R.answer(a, a.call.kind === 'must' || a.call.kind === 'other'); return b.laps === 2; });
  assert.equal(R.give(b), false); assert.ok(R.take(b)); assert.equal(R.take(b), false); assert.ok(!b.auto && b.ers === 1); b.pace = 3; until(R, () => b.laps === 3); assert.equal(b.pace, 3, 'your setting stays'); assert.ok(R.give(b) && b.auto); b.pace = 1;
  until(R, () => { if (b.call) asked++; if (a.call) R.answer(a, a.call.kind === 'must' || a.call.kind === 'other'); return false; }, 2000);
  assert.equal(asked, 0, 'a car that is looked after is never asked'); if (b.state === 'done') { assert.ok(b.stops >= 1 && two(b.stints)); assert.ok(b.fuel > 0); } assert.ok(R.msgs.some(e => /Boxing/.test(e.text)), 'it says what it does'); assert.equal(R.cars.find(c => c.id === 8).auto, false);
  // taking over with a stop already ordered keeps the stop
  const S = race({ laps: 10, seed: 6 }), d = S.cars[7]; until(S, () => !!d.order && !d.pit); if (d.order) { const o = d.order; S.take(d); assert.equal(d.order, o); until(S, () => d.stops === 1, 200); assert.equal(d.stops, 1); }
});
test('small mistakes: likelier for shaky drivers, under pressure and on worn tyres, and they cost speed on the way out', () => {
  const R = race({ laps: 10, seed: 4 }); until(R, () => R.time > R.green + 60); const c = R.cars[2], next = t.corners.find(q => q.speed < 40), n = 4e4, rate = o => { let m = 0, big = 0; const was = {}; for (const k in o) { was[k] = c[k]; c[k] = o[k]; } for (let i = 0; i < n; i++) { c.oops = null; R.fumble(c, 0, next); if (c.oops) { m++; big += c.oops.size; assert.ok(c.oops.size >= 0.3 && c.oops.size <= (c.behind && c.ahead ? 2.3 : 1)); } } c.oops = null; Object.assign(c, was); size = big / m; return m / n; }; let size = 0;
  const worn = RM.newTyre('M', 0.9, null); worn.wear = 0.95; const fresh = RM.newTyre('M', 0.9), calm = rate({ steady: 0.95, behind: null, near: [], dirty: 0, tyre: fresh, pace: 1 }); assert.ok(calm > 0.0005 && calm < 0.02, 'calm driver alone: ' + calm);
  for (const [o, k] of [[{ steady: 0.8 }, 1.2], [{ behind: R.cars[3], bGap: 8 }, 1.5], [{ tyre: worn }, 1.5], [{ pace: 3 }, 1.5], [{ dirty: 1 }, 1.3]]) assert.ok(rate(Object.assign({ steady: 0.95, behind: null, near: [], dirty: 0, tyre: fresh, pace: 1 }, o)) > calm * k, Object.keys(o)[0]);
  rate({ steady: 0.8, behind: R.cars[3], bGap: 8, ahead: null }); const open = size; rate({ steady: 0.8, behind: R.cars[3], bGap: 8, ahead: R.cars[1], aGap: 8 }); assert.ok(size > open * 1.8, 'boxed in between two cars, a mistake is a bigger one');
  assert.ok(R.slips < 60); const S = race({ laps: 10, seed: 4 }); until(S, () => S.phase === 'over' && S.phase !== 'race'); assert.ok(S.slips >= 8 && S.slips < 110, S.slips + ' mistakes in ten laps');
});
