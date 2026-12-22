/* Shared by the full-race tests: runs a race and measures how it looks. */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const near = (v, lo, hi, what) => assert.ok(v >= lo && v <= hi, `${what}: ${v.toFixed(2)} not in ${lo}..${hi}`);

/* What a spectator would notice. Measured over a whole race with 20 cars:
 * phantom - braking hard where neither a corner nor a car calls for it
 * jolt    - the pedals moving faster than a foot can
 * overlap - two cars drawn on top of each other */
function watch(R) {
  const q = { on: 0, phantom: 0, jolt: 0, overlap: 0, wide: 0 }, a0 = new Map(), t = R.track;
  while (R.phase !== 'over' && R.time < 2700) {
    R.step(); const on = R.cars.filter(c => c.state === 'race' && !c.pit); for (const c of R.cars) if (c.pit) a0.delete(c.id);
    for (const c of on) {
      q.on++; if (c.wide) q.wide++; const was = a0.get(c.id); a0.set(c.id, c.a);
      if (was !== undefined && Math.abs(c.a - was) > 24 && c.v > 5) q.jolt++;
      const i = R.node(c.D), V = c.plan.env; let need = false; for (let k = 0; k < 14; k++) if (V[(i + k) % RM.N] < c.v + 2) need = true;
      const close = c.near.length || c.fwd.some(o => R.rel(o, c) < 45); if (c.brk > 0.3 && !need && !close && !R.slow && !c.order && c.slipT <= 0 && !c.wide) q.phantom++;
    }
    for (const c of on) for (const o of c.fwd) { if (R.rel(o, c) > 6) break; if (!o.pit) { const x = RM.overlap(RM.pose(t, c.D, c.n, c.psi), RM.pose(t, o.D, o.n, o.psi)); if (x && x.pen > 0.25) q.overlap++; } }
  }
  return { phantom: q.phantom / q.on * 100, jolts: q.jolt, overlap: q.overlap * RM.DT, wide: q.wide / q.on * 100 };
}
exports.watch = watch;
exports.fullRace = (k, wet) => test(`full race ${k}${wet ? ' with rain' : ''}`, () => {
  const t = RM.makeTrack(500 + k * 31, { style: k }), lines = [], r = RM.rng(k);
  for (const x of RM.practiceSession(t, k)) lines[x.id] = x.line;
  assert.ok(new Set(lines.map(l => l.n[300].toFixed(4))).size > 15, 'drivers find their own lines');
  const W = { rain: s => wet && s > 400 && s < 900 ? 0.7 : 0, chance: () => 0 };
  const R = new RM.Race({ track: t, lines, laps: 15, seed: k, grid: RM.qualify(t, lines, r).map(q => q.id), weather: W, playerTeam: -1 }); if (wet) R.neutralise = () => {};      // a safety car halves the passing here, and has a test of its own
  const q = watch(R), fin = R.cars.filter(c => c.state === 'done');
  console.log(`  passes ${R.passes}, contacts ${R.contacts}, braking for nothing ${q.phantom.toFixed(2)}%, overlap ${q.overlap.toFixed(1)} s, off the road ${q.wide.toFixed(2)}%, finishers ${fin.length}, winner stints ${R.order[0].stints.join('')}, fastest ${R.fast.t.toFixed(2)} vs ${t.lapTime.toFixed(2)}`);
  assert.equal(R.phase, 'over'); assert.ok(fin.length >= 14, 'most cars finish: ' + fin.length);
  assert.ok(q.phantom < 1, 'no random braking'); assert.equal(q.jolts, 0, 'pedals move at human speed'); assert.ok(q.overlap < 2, 'cars are solid'); assert.ok(q.wide < 1, 'cars stay on the road');
  assert.ok(R.contacts < 20, 'contact is unusual'); assert.ok(R.passes > (k === 1 ? 4 : 15), 'there is real passing: ' + R.passes);
  assert.ok(fin.every(c => c.stops >= 1), 'everyone has to refuel'); near(R.fast.t, t.lapTime - 4, t.lapTime + 5, 'fastest lap');
  if (wet) assert.ok(fin.filter(c => c.stints.some(s => s === 'I' || s === 'W')).length >= 14, 'teams react to rain');
});
