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
    const V = t.ref.v; for (let j = 0; j < RM.N; j++) assert.ok(V[j] * V[j] * Math.abs(t.line.k[j]) <= RM.peak(RM.refCar(), V[j]) * 1.01, 'never exceeds cornering grip');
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
for (const [k, wet] of [[1, 0], [3, 0], [2, 1]]) test(`full race ${k}${wet ? ' with rain' : ''}`, () => {
  const t = RM.makeTrack(500 + k * 31, { style: k }), lines = [], r = RM.rng(k);
  for (const x of RM.practiceSession(t, k)) lines[x.id] = x.line;
  assert.ok(new Set(lines.map(l => l.n[300].toFixed(4))).size > 15, 'drivers find their own lines');
  const W = { rain: s => wet && s > 400 && s < 900 ? 0.7 : 0, chance: () => 0 };
  const R = new RM.Race({ track: t, lines, laps: 15, seed: k, grid: RM.qualify(t, lines, r).map(q => q.id), weather: W, playerTeam: -1 });
  let hits = 0, n = 0, off = 0;
  while (R.phase !== 'over' && R.time < 2600) {
    R.step(); if (n++ % 4) continue; const on = R.cars.filter(c => c.state === 'race' && !c.pit);
    for (const c of on) if (Math.abs(c.n) > t.width / 2 + 0.3) off++;
    for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) { const g = Math.abs(((on[a].D - on[b].D + t.L * 20.5) % t.L) - t.L / 2); if (g < 4.4 && Math.abs(on[a].n - on[b].n) < 1.5) hits++; }
  }
  const fin = R.cars.filter(c => c.state === 'done');
  assert.equal(R.phase, 'over'); assert.ok(fin.length >= 15, 'most cars finish: ' + fin.length); assert.equal(off, 0, 'cars on the road');
  assert.ok(hits < 60, 'cars do not drive through each other: ' + hits); assert.ok(R.passes > 40, 'plenty of passing: ' + R.passes);
  assert.ok(fin.every(c => c.stops >= 1), 'everyone has to refuel'); near(R.fast.t, t.lapTime - 4, t.lapTime + 5, 'fastest lap');
  if (wet) assert.ok(fin.filter(c => c.stints.some(s => s === 'I' || s === 'W')).length >= 14, 'teams react to rain');
  console.log(`  passes ${R.passes}, contact samples ${hits}, finishers ${fin.length}, winner stints ${R.order[0].stints.join('')}, fastest ${R.fast.t.toFixed(2)} vs ${t.lapTime.toFixed(2)}`);
});
