// The company: wells pay back at a sensible pace, run down, and can ruin you; saves come back the same.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { ERAS, REGIONS, SURVEYS, TROUBLE } from '../js/data.js';
import { X, Y, RES, TIGHT, blockOf, payAt } from '../js/geology.js';
import { guess } from '../js/drill.js';
import { site } from './site.js';

const away = (t, s) => Math.hypot(X(t.crestAt) - X(s), Y(t.crestAt) - Y(s));
test('every start can afford a scan, a lease and two or three holes, not six', () => {
  for (const era of Object.keys(ERAS)) for (const region of Object.keys(REGIONS)) { const g = G.newGame({ seed: 3, region, era }), s = g.world.start, i = g.world.traps.filter(t => t.layer === RES[0] && t.fill && g.world.height[t.crestAt] > 0).sort((a, b) => away(a, s) - away(b, s))[0].crestAt, hole = guess(g, { i, k: RES[0], rig: era === 'wild' ? 'cable' : 'rotary', mud: 'mid', casing: 'basic' }).cost + G.leaseCost(g, blockOf(i)), n = g.cash / hole; assert.ok(n > 1.8 && n < 8, `${era} ${region}: ${n.toFixed(1)} holes`); }
});
test('a good well pays back within a year and then declines', () => {
  const { g } = site(3), cost = g.wells[0].spent + 3.5e5, start = g.cash; let first = 0, paid = null; for (let d = 0; d < 365 * 5; d++) { G.tick(g); if (d === 30) first = g.flow.sold.oil; if (paid === null && g.cash - start > cost) paid = d; }
  assert.ok(paid > 40 && paid < 365, `paid back on day ${paid}`); assert.ok((g.flow.sold.oil || 0) < first * .8, `${first} then ${g.flow.sold.oil}`);
});
test('dry holes and no income end in the bank closing you', () => { const g = G.newGame({ seed: 2 }); g.cash = 1000; G.lease(g, 0); g.owner[0] = 1; g.cash = -10; for (let d = 0; d < 60; d++) G.tick(g); assert.ok(g.over); const day = g.day; G.tick(g); assert.equal(g.day, day); });
test('a saved game carries on exactly as the first would have', () => { const { g } = site(), h = G.load(G.save(g)); for (let d = 0; d < 200; d++) { G.tick(g); G.tick(h); } assert.equal(G.save(g), G.save(h)); });
test('fracked shale starts strong and falls fast; unfracked shale gives nothing', () => {
  const g = G.newGame({ seed: 5 }); g.cash = 1e9; const i = 48 * 96 + 48; G.lease(g, blockOf(i)); assert.equal(G.drill(g, { i, k: TIGHT, rig: 'top', mud: 'mid', casing: 'full', side: 2000, dir: 0 }), null); let n = 0; while (g.wells[0].state === 'drilling' && n++ < 400) G.tick(g);
  assert.equal(g.wells[0].state, 'decide'); assert.equal(Math.round(g.wells[0].run), 2000); assert.equal(G.complete(g, g.wells[0].id, TIGHT, 'frac', 20), null);
  return import('../js/flow.js').then(({ potential }) => { const w = g.wells[0], a = potential(g, w).oil; w.comp.age = 365; const b = potential(g, w).oil; assert.ok(a > 250 && a < 1500, `${a} barrels a day`); assert.ok(b < a * .35); w.comp.how = 'natural'; assert.equal(potential(g, w).oil, 0); });
});
test('a mine needs a proved ore body, then earns', () => { const g = G.newGame({ seed: 5, quick: true }); g.cash = 1e9; const o = g.world.ores.find(o => o.kind === 'copper'); G.lease(g, blockOf(o.i)); assert.match(G.build(g, 'mine', o.i), /Prove/); assert.equal(G.survey(g, 'core', o.i), null); for (let d = 0; d < 8; d++) G.tick(g); const no = G.build(g, 'mine', o.i); if (no) { assert.match(no, /steep/); return; } G.tick(g); assert.ok(g.flow.sold.copper > 1); });
test('tools of the future are refused in 1900', () => { const g = G.newGame({ era: 'wild', seed: 4 }); g.cash = 1e9; assert.match(G.survey(g, 's3d', 500), /1985/); assert.equal(G.survey(g, 'walk', 500), null); });
test('rivals lease, drill and sometimes find something', () => { const g = G.newGame({ seed: 8 }); g.cash = 1e9; for (let d = 0; d < 365 * 4; d++) G.tick(g); const r = g.wells.filter(w => w.owner > 1); assert.ok(r.length >= 4, `${r.length} wells`); assert.ok(r.some(w => w.state === 'dry') || r.some(w => w.state === 'flowing')); assert.ok(g.owner.filter(o => o > 1).length < 66); });
test('all trouble and scans explain themselves', () => { for (const t of Object.values(TROUBLE)) assert.ok(t.what && t.why && t.fix); for (const s of Object.values(SURVEYS)) assert.ok(s.how && s.shows); assert.equal(typeof payAt, 'function'); });
