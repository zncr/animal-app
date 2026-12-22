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
