/* node --test racing/test   (no dependencies) */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const near = (v, lo, hi, what) => assert.ok(v >= lo && v <= hi, `${what}: ${v.toFixed(2)} not in ${lo}..${hi}`);

test('acceleration and braking match real cars', () => {
  const c = RM.refCar(); let v = 0, t = 0; const at = {};
  while (v < 200 / 3.6) { v += RM.driveAcc(c, v, 0) * 0.002; t += 0.002; if (v >= 100 / 3.6 && !at[100]) at[100] = t; }
  near(at[100], 2.2, 3.0, '0-100 km/h (real: about 2.6 s)'); near(t, 4.0, 5.2, '0-200 km/h (real: about 4.5 s)');
  let d = 0; v = 326 / 3.6; t = 0; while (v > 77 / 3.6) { v -= RM.brakeAcc(c, v, 0) * 0.002; d += v * 0.002; t += 0.002; }
  near(d, 115, 145, '326-77 km/h metres (Brembo, Miami: 131 m)'); near(t, 2.3, 3.1, '326-77 km/h seconds (Brembo, Miami: 2.8 s)');
});
for (let i = 0; i < 5; i++) test('circuit style ' + RM.STYLES[i].key, () => {
  for (const seed of [11, 222, 3333]) {
    const t = RM.makeTrack(seed + i, { style: i });
    near(t.lapTime, 86, 95, 'lap time'); near(t.corners.length, 17, 27, 'turns'); near(t.L, 3800, 7800, 'length');
    assert.ok(t.lapTime < t.curveTime && t.curveTime < t.centreTime, 'practised line beats least-curvature beats road centre');
    assert.ok(t.line.n.every(n => Math.abs(n) <= t.width / 2 - RM.EDGE + 1e-9), 'line stays on the road');
    const V = t.ref.v; for (let j = 0; j < RM.N; j++) assert.ok(V[j] * V[j] * Math.abs(t.line.k[j]) <= RM.peak(RM.refCar(), V[j], t.kv[j]) * 1.01, 'never exceeds cornering grip');
    assert.deepEqual(RM.makeTrack(seed + i, { style: i }).x, t.x, 'same seed, same circuit');
  }
});
test('rain falls only when a radar cell is overhead, and the forecast is honest', () => {
  let likely = 0, right = 0, unlikely = 0, wrong = 0, wet = 0;
  for (let s = 0; s < 300; s++) {
    const W = RM.makeWeather(RM.rng(s * 13 + 5), 15, 94); let any = false;
    for (let t = 0; t < 1400; t += 100) {
      const R = W.rain(t); any = any || R > RM.WET; assert.equal(R, W.field(0, 0, t)); near(R, 0, 1, 'rain');
      assert.ok((W.chance(t, t) > 0.5) === (R > RM.WET), 'the radar is right about now');
      const c = W.chance(t + 280, t), came = W.rain(t + 280) > RM.WET; if (c > 0.85) { likely++; right += came; } if (c < 0.15) { unlikely++; wrong += came; }
    }
    wet += any;
  }
  assert.ok(right / likely > 0.85 && wrong / unlikely < 0.05, `three laps out: ${right}/${likely} and ${wrong}/${unlikely}`); near(wet / 300, 0.35, 0.6, 'share of wet races');
});
test('development makes cars faster and reshuffles the field', () => {
  const t = RM.makeTrack(77, { style: 1 }), dev = RM.freshDev(), before = RM.CARS.map(c => RM.carLap(t, c));
  [0, 1, 2].forEach(k => { const d = RM.freshDev(); RM.fitPart(d, 5, k, RM.rng(1)); RM.fitParts(d); near(before[5] - RM.carLap(t, RM.CARS[5]), 0.05, 0.35, RM.PARTS[k].name + ' seconds a lap'); assert.equal(RM.carLap(t, RM.CARS[4]), before[4]); });
  const bank = RM.TEAMS.map(() => 10); for (let q = 0; q < 5; q++) { RM.rivalsDevelop(dev, bank, 3, RM.rng(q)); for (let i = 0; i < 10; i++) bank[i] += RM.income(10, i + 1); }
  assert.ok(bank.every(b => b >= 0), 'nobody overspends'); assert.equal(dev[3].level.reduce((a, b) => a + b), 0, 'rivals never spend for the player');
  RM.fitParts(dev); const after = RM.CARS.map(c => RM.carLap(t, c)); assert.ok(after.every((v, i) => i === 3 ? v === before[i] : v < before[i])); RM.fitParts(null);
});
test('hills: gentle enough to drive, level at the pits, and they change grip and speed', () => {
  for (let i = 0; i < 5; i++) {
    const t = RM.makeTrack(40 + i, { style: i }), top = v => Math.max(...Array.from(v, Math.abs));
    near(t.climb, 5, 70, 'height from lowest to highest point, m'); assert.ok(top(t.sl) <= 0.081 && top(t.kv) <= 1 / 890, 'no cliffs'); near(t.z[RM.N - 1] - t.z[0], -0.6, 0.6, 'the lap closes');
    assert.ok([0, 10, 30, RM.N - 10, RM.N - 30].every(q => Math.abs(t.sl[q]) < 0.004), 'level at the pits');
  }
  const c = RM.refCar(); assert.ok(RM.cornerSpeed(c, 1 / 150, -1 / 900) < RM.cornerSpeed(c, 1 / 150, 0) && RM.cornerSpeed(c, 1 / 150, 1 / 900) > RM.cornerSpeed(c, 1 / 150, 0), 'a crest costs grip and a dip adds it');
  assert.ok(RM.driveAcc(c, 60, 0, null, 0, 0.08) < RM.driveAcc(c, 60, 0) - 0.7 && RM.brakeAcc(c, 60, 0, 0, -0.08) < RM.brakeAcc(c, 60, 0) - 0.7, 'gravity counts on slopes');
});
