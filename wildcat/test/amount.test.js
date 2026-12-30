// How much a scan says is there: honest ranges, and nothing before anyone has looked.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { amount, range, GET } from '../js/amount.js';
import { topOf } from '../js/helper.js';

const look = (key, seeds) => { let n = 0, inside = 0; for (let seed = 1; seed <= seeds; seed++) {
  const g = G.newGame({ seed }), w = g.world, L = w.traps.filter(t => t.fill && w.height[t.crestAt] > 0); g.cash = 1e12; for (const t of L) G.survey(g, key, t.crestAt, 'x'); for (const s of g.surveys) s.ends = 0;
  for (const t of L) { const top = topOf(g, t.crestAt), a = w.trapAt[top.k][t.crestAt] === t.id && amount(g, t.crestAt, top); if (!a || a.type !== t.type) continue; n++; const v = t.inPlace * GET[t.type]; if (v >= a.low && v <= a.high) inside++; } } return [inside / n, n]; };
test('nothing is said about a place nobody has scanned', () => { const g = G.newGame({ seed: 3 }); assert.equal(amount(g, g.world.traps[0].crestAt), null); });
test('the truth lies in the range about eight times in ten', () => { for (const key of ['s2d', 's3d']) { const [p, n] = look(key, 9); assert.ok(n > 40 && p > .68 && p < .93, `${key}: ${p.toFixed(2)} of ${n}`); } });
test('a 3D scan gives a narrower range than a 2D line', () => { const g = G.newGame({ seed: 4 }), t = g.world.traps.find(t => t.fill && g.world.height[t.crestAt] > 0); g.cash = 1e12; const wide = k => { G.survey(g, k, t.crestAt, 'x'); g.surveys.at(-1).ends = 0; const a = amount(g, t.crestAt); return a.high / a.low; }; assert.ok(wide('s2d') > wide('s3d')); });
test('amounts read as plain words', () => { assert.equal(range({ low: 2.1e6, high: 8.44e6, type: 'oil' }), '2.1 to 8.4 million barrels of oil'); assert.equal(range({ low: 4e5, high: 2e6, type: 'oil' }), '400,000 to 2.0 million barrels of oil'); assert.equal(range({ low: 5e6, high: 2e7, type: 'gas' }), '5.0 to 20 billion cubic feet of gas'); });
