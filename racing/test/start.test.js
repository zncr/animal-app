/* The start and the first two corners, where twenty cars arrive at once. A burst is a car that
 * speeds up and has to slow again within three seconds, somewhere a car on its own would not have. */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
function bursts(H, from) {
  let n = 0; for (const h of H) {
    let lo = 0; for (let i = 1; i < h.length; i++) {
      if (h[i].v <= h[lo].v) { lo = i; continue; } let hi = i; while (i < h.length && h[i].v > h[hi].v - 2) { if (h[i].v > h[hi].v) hi = i; i++; } if (i >= h.length) break;
      const up = h[hi].v - h[lo].v, free = Math.max(...h.slice(lo, hi + 1).map(q => q.ref)) - h[lo].ref; if (up > 2.5 && free < 0.6 * up && h[hi].t - h[lo].t < 3 && h[hi].v < 0.93 * h[hi].ref && h[lo].x > from) n++; lo = i;
    }
  } return n;
}
test('starts: the field files into the first two corners without surging', () => {
  let n = 0, cars = 0, hits = 0; const slow = [];
  for (let k = 0; k < 5; k++) {
    const t = RM.makeTrack(500 + k * 31, { style: k }), lines = RM.entrants().map(() => t.line), T1 = t.corners[0].apex * t.ds, end = (t.corners[1].apex + 20) * t.ds;
    for (const seed of [3, 14]) {
      const R = new RM.Race({ track: t, lines, laps: 15, seed: k + seed, grid: RM.entrants().map(e => e.id), weather: { rain: () => 0, chance: () => 0 }, playerTeam: -1 }), H = R.cars.map(() => []), apex = []; R.neutralise = () => {};
      while (R.time < 40) { R.step(); for (const c of R.cars) if (c.state === 'race' && c.D > 60 && c.D < end) { H[c.id].push({ t: R.time, x: c.D, v: c.v, ref: t.ref.v[R.node(c.D)] }); if (!apex[c.id] && c.D > T1) apex[c.id] = c.v; } }
      n += bursts(H, T1 * 0.35); cars += 20; hits += R.contacts; slow.push(Math.min(...apex.filter(Boolean)) / Math.max(...apex.filter(Boolean)));
    }
  }
  const worst = Math.min(...slow), mean = slow.reduce((a, b) => a + b, 0) / slow.length; console.log(`  bursts ${(n / cars).toFixed(2)} a car, contacts ${(hits / 10).toFixed(1)} a start, slowest car at turn 1 ${(mean * 100).toFixed(0)}% of the quickest, at worst ${(worst * 100).toFixed(0)}%`);
  assert.ok(n / cars < 0.5, 'cars do not surge and brake: ' + (n / cars).toFixed(2)); assert.ok(hits / 10 < 5, 'starts are mostly clean'); assert.ok(mean > 0.5, 'the back of the field keeps moving');
});
test('a queue under caution flows through a hairpin without cars running into each other', () => {
  for (const style of [1, 2]) {
    const t = RM.makeTrack(762, { style }), R = new RM.Race({ track: t, lines: RM.entrants().map(() => t.line), laps: 15, seed: 2, grid: RM.entrants().map(e => e.id), weather: { rain: () => 0, chance: () => 0 }, playerTeam: -1 }); R.neutralise = () => {};
    while (R.time < 150) R.step(); const n = R.contacts; R.callSafetyCar(); while (R.sc && R.time < 420) R.step(); assert.ok(R.time < 420, 'it ends'); assert.ok(R.contacts - n <= 2, `style ${style}: ${R.contacts - n} touches behind the safety car`);
  }
});
test('cars leaving the pits make the first corner, and a busy pit lane is not a trap', () => {
  const t = RM.makeTrack(432161, { style: 1 }), R = new RM.Race({ track: t, lines: RM.entrants().map(() => t.line), laps: 15, seed: 9, grid: RM.entrants().map(e => e.id), weather: { rain: () => 0, chance: () => 0 }, playerTeam: -1 }); R.neutralise = () => {}; let wide = 0; const f = R.strike.bind(R); R.strike = c => { if (c.D % t.L < 600) wide++; f(c); };
  while (R.time < 200) R.step(); for (const c of R.cars) if (c.state === 'race' && !c.pit) c.order = { tyre: 'H', fuelLaps: 8 }; while (R.time < 420) R.step();      // everyone at once, as when the rain comes
  assert.ok(R.cars.filter(c => c.stops).length > 14); assert.ok(wide <= 2, wide + ' ran wide at turn 1'); assert.ok(R.cars.filter(c => c.pens.some(p => /unsafe/.test(p.why))).length <= 4, 'unsafe releases are rare');
});
test('pit lane: with everyone in at once nobody gets stuck, misses the box or parks inside a team-mate', () => {
  const t = RM.makeTrack(309, { style: 1 }), R = new RM.Race({ track: t, lines: RM.entrants().map(() => t.line), laps: 8, seed: 2, grid: RM.entrants().map(e => e.id), weather: { rain: () => 0, chance: () => 0 }, playerTeam: -1 }); R.neutralise = () => {}; let miss = 0, same = 0; const was = {};
  while (R.phase !== 'over' && R.time < 1300) { R.step(); if (Math.abs(R.time % 300 - 150) < 0.03) for (const c of R.cars) if (c.state === 'race' && !c.pit) c.order = { tyre: 'H', fuelLaps: 5 };
    for (const c of R.cars) { const s = !!(c.pit && c.pit.phase === 'stop'), m = R.cars[c.id ^ 1]; if (s && !was[c.id]) miss = Math.max(miss, Math.abs(R.x(c) - t.pit.boxX(c.team))); was[c.id] = s; if (c.id < m.id && c.pit && m.pit && Math.abs(R.rel(c, m)) < 4.8 && Math.abs(c.n - m.n) < 1.5) same += RM.DT; } }
  assert.equal(R.phase, 'over', 'the race ends'); assert.ok(miss < 1, 'missed a box by ' + miss.toFixed(1)); assert.ok(same < 5, `team-mates overlapped for ${same.toFixed(1)} s`); assert.ok(Math.max(...R.cars.map(c => c.lastStop || 0)) < 40, 'nobody waits forever');
});
