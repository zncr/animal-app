/* Settings, and races of 8 and 25 laps: tyres and fuel last the same share of any race, so the same
 * number of stops makes sense, and 15 laps is exactly the race it always was. */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js'); require('../js/menu.js');
const dry = { rain: () => 0, chance: () => 0, cells: [] }, ids = () => RM.entrants().map(e => e.id), mean = A => A.reduce((a, b) => a + b, 0) / A.length;

test('settings: normal at first, kept when sensible, put right when not', () => {
  const normal = { sound: true, laps: 15, speed: 1, look: 'auto', cloud: true }; assert.deepEqual(RM.readSettings(null, null), normal); assert.deepEqual(RM.readSettings('{broken', null), normal); assert.deepEqual(RM.readSettings('null', 'on'), normal);
  assert.deepEqual(RM.readSettings('{"laps":25,"speed":4,"look":"dark","sound":false}', null), { sound: false, laps: 25, speed: 4, look: 'dark', cloud: true });
  assert.deepEqual(RM.readSettings('{"laps":900,"speed":"4","look":"pink","extra":1}', null), normal);
  assert.equal(RM.readSettings(null, 'off').sound, false, 'the old sound switch still counts'); assert.equal(RM.readSettings('{"sound":true}', 'off').sound, true, 'until a setting replaces it');
});

test('race length: the same share of tyres and fuel, and one to three stops, at 8, 15 and 25 laps', () => {
  for (const seed of [11, 24, 52]) {
    const t = RM.makeTrack(seed); assert.equal(RM.forRace(t, 15), t); assert.equal(RM.forQuali(t), t);
    for (const laps of [8, 25]) {
      const T = RM.forRace(t, laps), near = (a, b, w) => assert.ok(Math.abs(a / b - 1) < 1e-9, `${w} at ${laps} laps`); assert.equal(RM.forRace(t, laps), T); near(T.abrasion * laps, t.abrasion * 15, 'tyre wear'); near(T.burnLap * laps, t.burnLap * 15, 'fuel');
      assert.ok(Math.abs(RM.maxFuelLaps(T) / laps - RM.maxFuelLaps(t) / 15) < 0.02, 'a full tank'); near(RM.forQuali(T).abrasion, t.abrasion, 'wear in qualifying'); assert.equal(RM.forQuali(T).burnLap, T.burnLap);
      const L = RM.planRace(T, laps, 0, 1, { carry: true }); assert.ok(L[0].stops >= 1 && L[0].stops <= 3, `${laps} laps: ${L[0].stops} stops`); assert.equal(L[0].stints.reduce((a, s) => a + s.laps, 0), laps);
      assert.ok(L.some(p => p !== L[0] && p.cost - L[0].cost < 12), 'there is a real choice of strategy');
    }
  }
});

function weekend(laps, seed) {
  const base = RM.makeTrack(seed), t = RM.forRace(base, laps), lines = ids().map(() => base.line), Q = new RM.Qualifying({ track: t, lines, seed, weather: dry, playerTeam: 4, raceLaps: laps }); Q.cars.forEach(c => { if (c.player) c.auto = true; }); while (Q.phase !== 'over') Q.step();
  const start = {}; for (const q of Q.grid()) start[q.id] = RM.startOn(t, laps, q, 0, 1); const o = { track: t, lines, laps, seed: seed + 1, grid: Q.grid().map(q => q.id), weather: dry, playerTeam: 4, start }, R = new RM.Race(o); R.cars.forEach(c => { if (c.player) c.auto = true; }); return { o, R, worn: mean(Q.grid().filter(q => q.set).map(q => q.set.wear)) };
}
const check = (R, laps) => {
  const F = R.order.filter(c => c.state === 'done'), stops = mean(F.map(c => c.stops)); console.log(`  ${laps} laps: ${stops.toFixed(1)} stops a car, ${F.length} finish`);
  assert.equal(R.order[0].laps, laps); assert.ok(F.length >= 14, F.length + ' finish'); assert.ok(stops >= 0.9 && stops <= 3.4, stops + ' stops'); assert.ok(!R.cars.some(c => /runs dry/.test(c.why || '')), 'nobody runs out of fuel');
};

test('a short race works from qualifying to the flag, and can be saved half way', () => {
  const { o, R, worn } = weekend(8, 737); assert.ok(worn > 0.1 && worn < 0.42, 'qualifying wears a set as much as ever: ' + worn.toFixed(2)); while (R.leadLap() < 4) R.step();
  const S = RM.thaw(o, JSON.parse(JSON.stringify(RM.freeze(R)))); assert.equal(S.laps, 8); assert.equal(S.track.burnLap, R.track.burnLap); S.cars.forEach(c => { if (c.player) c.auto = true; });
  while (R.phase !== 'over') R.step(); while (S.phase !== 'over') S.step(); check(R, 8); check(S, 8);
});

test('a long race works from qualifying to the flag', () => { const { R } = weekend(25, 811); while (R.phase !== 'over') R.step(); check(R, 25); });
