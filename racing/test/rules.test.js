const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const t = RM.makeTrack(4242, { style: 2 }), lines = RM.entrants().map(() => t.line), dry = { rain: () => 0, chance: () => 0, cells: [] }, grid = [...Array(20).keys()];
const race = o => new RM.Race(Object.assign({ track: t, lines, laps: 5, seed: 3, grid, weather: dry, playerTeam: 3 }, o)), run = (R, s) => { const end = R.time + s; while (R.time < end && R.phase !== 'over') R.step(); };

test('the race starts on the tyres of the best qualifying lap, with the fuel carried then', () => {
  const plan = { 6: { tyre: 'S', fuelLaps: 4 }, 7: { tyre: 'H', fuelLaps: 9.4 } }, Q = new RM.Qualifying({ track: t, lines, seed: 9, weather: dry, playerTeam: 3, raceLaps: 15, plan }); Q.cars.forEach(c => { c.auto = true; }); while (Q.phase !== 'over') Q.step();
  const G = Q.grid(); assert.equal(G.length, 20); for (const q of G) if (q.time) { const c = Q.cars[q.id]; assert.ok(q.set && q.set.wear > 0.05 && q.set.wear < 0.75, 'worn: ' + q.set.wear); assert.equal(q.set.c, c.bestSet.c); assert.ok(q.fuel >= RM.MIN_FUEL); }
  assert.equal(G.find(q => q.id === 6).fuel, 4); assert.equal(G.find(q => q.id === 7).set.c, 'H'); assert.ok(new Set(G.map(q => Math.round(q.fuel))).size > 2, 'teams choose different fuel');
  const start = Object.fromEntries(G.map(q => [q.id, RM.startOn(t, 15, q, 0, 1)])), R = race({ laps: 15, grid: G.map(q => q.id), start }); for (const q of G) { const c = R.cars[q.id]; assert.ok(Math.abs(c.fuel / t.burnLap - q.fuel) < 0.01); if (q.set) { assert.equal(c.tyre.c, q.set.c); assert.ok(Math.abs(c.tyre.wear - q.set.wear) < 0.01); assert.ok(c.tyre.age >= 2); } }
  const wet = RM.startOn(t, 15, G[0], 0.8, 1); assert.ok(!wet.set && RM.TYRES[wet.tyre].wet, 'free choice in the rain'); assert.equal(wet.fuelLaps, G[0].fuel);
});
test('a lighter car is quicker in qualifying, and heavy tyres cost time', () => { assert.ok(RM.qualiCost(t, 'S', 8) > RM.qualiCost(t, 'S', 4) + 0.2); assert.ok(RM.qualiCost(t, 'H', 4) > RM.qualiCost(t, 'M', 4) && RM.qualiCost(t, 'M', 4) > RM.qualiCost(t, 'S', 4)); });
test('battery boost only works within a second of a car in front', () => {
  const R = race({}); R.cars.forEach(c => { if (c.player) c.ers = 2; }); let used = 0, alone = 0, seen = 0, far = 0;
  while (R.phase !== 'over' && R.time < 400) { const was = R.cars.map(c => c.soc); R.step(); if (R.phase !== 'race') continue; R.cars.forEach((c, i) => { if (c.pit || c.state !== 'race') return; seen++; if (c.canBoost && !R.cars.some(o => o !== c && !o.pit && Math.abs(R.rel(o, c)) < Math.max(60, c.v * 1.3))) far++; if (c.soc < was[i] - 1e-6) { used++; if (!c.canBoost) alone++; } }); }
  assert.ok(used > 200, used + ' of ' + seen); assert.equal(alone, 0); assert.ok(far < 20, 'boost with nobody near: ' + far + ' of ' + seen);      // the car in front may turn into the pits at that very moment
  const lead = R.order[0]; assert.ok(lead.state === 'done' || !lead.canBoost || R.order[1].D > lead.D - 40);
});
test('tyres: lock-ups leave flat spots, pushing cold tears them, both cost grip, and new tyres cure it', () => {
  const R = race({}); run(R, 60); const c = R.cars[6], g = () => { R.condition(c); return c.cond.grip; }, was = g(); R.lockUp(c, 1, 0.6, false); assert.ok(Math.max(c.tyre.flat[0], c.tyre.flat[1]) > 0.2); assert.ok(g() < was); c.tyre.grain = 0.8; const torn = g(); assert.ok(torn < was - 0.01); c.tyre = RM.newTyre('M', 0.9); assert.ok(g() > torn);
});
test('the road: rubber builds on the line, loose rubber gathers beside it, rain washes both away', () => {
  const R = race({ laps: 15 }), rub = R.laid; run(R, 420); assert.ok(R.laid > rub + 0.02, 'rubbered in'); const m = R.marb.reduce((a, b) => a + b) / 128; assert.ok(m > 0.02, 'marbles ' + m); R.weather = { rain: () => 1, chance: () => 1, cells: [] }; run(R, 150); assert.ok(R.marb.reduce((a, b) => a + b) / 128 < m * 0.8);
});
test('engineer: speaks to the player only, acts when told to, and is not always right', () => {
  let calls = 0; const r = RM.rng(2);
  for (let k = 0; k < 2; k++) { const W = RM.makeWeather(RM.rng(40 + k), 15, t.lapTime), R = race({ laps: 15, seed: 20 + k, weather: W, auto: [] }); R.cars.forEach(c => { if (c.player) c.want = { tyre: 'M', fuelLaps: 7 }; });
    while (R.phase !== 'over' && R.time < 1700) { R.step(); for (const c of R.cars) { if (c.call) assert.ok(c.player && c.call.text && c.call.sure >= 0 && c.call.sure <= 2); if (c.call && R.time - c.call.at > 3) { calls++; const a = c.call.act, yes = r() < 0.5; R.answer(c, yes); assert.equal(c.call, null); if (yes && a.box) assert.equal(c.order.tyre, a.box.tyre); if (yes && a.pace !== undefined) assert.equal(c.pace, a.pace); } } } }
  assert.ok(calls >= 3 && calls < 60, calls + ' calls');
  for (let k = 0; k < 2; k++) { const R = race({ laps: 15, seed: 80 + k, auto: [] }); let must = 0; while (R.phase !== 'over' && R.time < 1900) { R.step(); for (const c of R.cars) if (c.call && R.time - c.call.at > 3) { if (c.call.kind === 'must') { must++; assert.equal(c.call.sure, 2); } R.answer(c, c.call.kind === 'must'); } }      // stopping only when there is no choice still gets both cars home
    assert.ok(must >= R.cars.filter(c => c.player && c.state !== 'out').length, must + ' calls to stop'); for (const c of R.cars) if (c.player && c.state !== 'out') assert.ok(c.fuel > 0 && c.laps >= 14, c.code + ' ran dry on lap ' + c.laps); }
});
test('awards: every race adds to the tally, and the season has its winners', () => {
  const A = RM.freshTally(), seats = RM.SEATS.map(d => d.code), P = { people: Object.fromEntries(RM.SEATS.map(d => [d.code, d])) }; for (let k = 0; k < 2; k++) { const R = race({ laps: 9, seed: 60 + k }); while (R.phase !== 'over') R.step(); assert.ok(R.bestPass && R.stopLog.length > 4); RM.tally(A, R, RM.expected(t), seats, k + 1); }
  A.stops[2] = [9, 0.1]; const q = RM.awards(A, { LIN: 50 }, ['QUI'], P); assert.ok(q.doty.name && q.pass.text.includes(' on ')); assert.equal(q.rookie.key, 'QUI'); assert.equal(q.crew.team, 2);
});
