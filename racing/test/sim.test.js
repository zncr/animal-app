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
    assert.ok(t.line.n.every((n, j) => Math.abs(n) <= t.half[j] - RM.EDGE + 1e-9), 'line stays on the road');
    near(Math.max(...t.half) * 2 - t.width, 1, 3.5, 'extra metres of road where cars brake'); assert.ok(t.half[0] * 2 === t.width, 'the grid is the normal width');
    const gap = (c, j) => ((c.from - t.corners[(j + t.corners.length - 1) % t.corners.length].to + RM.N) % RM.N) * t.ds; assert.ok(t.corners.filter((c, j) => { let top = 0; for (let q = 0; q < gap(c, j) / t.ds; q++) top = Math.max(top, t.ref.v[(c.from - q + RM.N) % RM.N]); return gap(c, j) > 300 && top - c.speed > 22; }).length >= 2, 'at least two good places to pass');
    assert.ok(t.drs.length >= 2 && t.drs.length <= 4, 'DRS zones: ' + t.drs.length); near(t.load.reduce((a, b) => a + b), 3.99, 4.01, 'work shared by four tyres');
    const V = t.ref.v; for (let j = 0; j < RM.N; j++) assert.ok(V[j] * V[j] * Math.abs(t.line.k[j]) <= RM.peak(RM.refCar(), V[j], t.kv[j]) * 1.01, 'never exceeds cornering grip');
    assert.deepEqual(RM.makeTrack(seed + i, { style: i }).x, t.x, 'same seed, same circuit');
  }
});
test('seasons that began on the first circuits keep them', () => {
  const t = RM.makeTrack(531, { style: 1, old: true }); near(t.lapTime, 93.0414, 93.0415, 'lap time as first drawn'); near(t.line.n[300], -4.6798, -4.6797, 'racing line as first drawn'); assert.ok(t.half.every(v => v === t.width / 2));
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
test('hills: gentle enough to drive, level at the pits, and they change grip and speed', () => {
  for (let i = 0; i < 5; i++) {
    const t = RM.makeTrack(40 + i, { style: i }), top = v => Math.max(...Array.from(v, Math.abs));
    near(t.climb, 5, 70, 'height from lowest to highest point, m'); assert.ok(top(t.sl) <= 0.081 && top(t.kv) <= 1 / 890, 'no cliffs'); near(t.z[RM.N - 1] - t.z[0], -0.6, 0.6, 'the lap closes');
    assert.ok([0, 10, 30, RM.N - 10, RM.N - 30].every(q => Math.abs(t.sl[q]) < 0.004), 'level at the pits');
  }
  const c = RM.refCar(); assert.ok(RM.cornerSpeed(c, 1 / 150, -1 / 900) < RM.cornerSpeed(c, 1 / 150, 0) && RM.cornerSpeed(c, 1 / 150, 1 / 900) > RM.cornerSpeed(c, 1 / 150, 0), 'a crest costs grip and a dip adds it');
  assert.ok(RM.driveAcc(c, 60, 0, null, 0, 0.08) < RM.driveAcc(c, 60, 0) - 0.7 && RM.brakeAcc(c, 60, 0, 0, -0.08) < RM.brakeAcc(c, 60, 0) - 0.7, 'gravity counts on slopes');
});
