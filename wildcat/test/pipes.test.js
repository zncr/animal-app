// Pipes: hills stop oil, pumps get it over, wide pipes carry more, and nothing is lost on the way.
import test from 'node:test'; import assert from 'node:assert/strict';
import { N, CELL } from '../js/data.js';
import { pipeLimit, needs, flowDay, route, pathLength, order } from '../js/flow.js';
import * as G from '../js/game.js';
import { site } from './site.js';

const line = f => { const w = { height: new Float32Array(N * N) }; for (let x = 0; x < N; x++) w.height[x] = f(x); return w; }, path = [...Array(41).keys()];
test('oil from a tank runs downhill, but not uphill and not over a hill', () => {
  assert.ok(pipeLimit(line(x => 100 - x), path, 'oil', 'p6', .6, .2).cap > 1000); assert.equal(pipeLimit(line(x => 100 + x), path, 'oil', 'p6', .6, .2).cap, 0);
  const hill = pipeLimit(line(x => x === 20 ? 130 : 100 - x), path, 'oil', 'p6', .6, .2); assert.equal(hill.cap, 0); assert.equal(hill.stop, 20);
});
test('a pump station gets oil over about 500 m and no more', () => { const up = h => pipeLimit(line(x => x / 40 * h), path, 'oil', 'p6', 45, 2).cap; assert.ok(up(450) > 500); assert.equal(up(560), 0); });
test('a 6 inch line carries a real-world amount', () => { const q = pipeLimit(line(() => 50), path, 'oil', 'p6', 45, 2).cap; assert.ok(q > 15000 && q < 60000, `${q} barrels a day over 5 km`); });
test('wider pipes carry more', () => { let last = 0; for (const s of ['p3', 'p6', 'p12', 'p24']) { const q = pipeLimit(line(() => 50), path, 'oil', s, 45, 2).cap; assert.ok(q > last * 3); last = q; } });
test('gas ignores hills but needs pressure', () => { assert.ok(pipeLimit(line(x => x * 9), path, 'gas', 'p6', 70, 20).cap > 5000); assert.equal(pipeLimit(line(() => 0), path, 'gas', 'p6', 6, 20).cap, 0); });
test('needs() is the highest climb, not the last one', () => assert.ok(needs(line(x => x === 20 ? 120 : 0), path, 'oil', 1) > 9.9));
test('routes that avoid climbing are longer and lower', () => { const g = G.newGame({ seed: 9, region: 'desert' }), w = g.world, a = w.buyers[0].i, b = w.buyers[2].i, p = route(w, a, b, 0), q = route(w, a, b, 1), climb = p => p.reduce((s, i, k) => s + (k ? Math.max(0, w.height[i] - w.height[p[k - 1]]) : 0), 0); assert.ok(climb(q) < climb(p)); assert.ok(pathLength(w, q) >= pathLength(w, p) * .98); assert.equal(p[0], a); assert.equal(q[q.length - 1], b); });

test('what the well gives is what gets sold', () => { const { g, W, s, k } = site(); for (let d = 0; d < 8; d++) G.tick(g); const f = g.flow; assert.ok(f.nodes[W].oil > 20); assert.ok(Math.abs(f.nodes[W].oil - f.sold.oil) < .5, `${f.nodes[W].oil} against ${f.sold.oil}`); assert.ok(Math.abs(f.nodes[W].gas - f.nodes[s].burned) < .5); assert.equal(f.nodes[k].to !== undefined, true); });
test('a full tank with no trucks shuts the well in', () => { const { g, W, k } = site(); g.nodes.find(n => 'n' + n.id === k).trucks = false; for (let d = 0; d < 400; d++) G.tick(g); const f = flowDay(g, false); assert.ok(f.nodes[k].full > .99); assert.ok(f.nodes[W].oil < 2, `still flowing ${f.nodes[W].oil}`); });
test('pipes cannot run in a loop', () => { const { g, s, k } = site(); g.pipes.push({ id: 999, from: k, to: s, kind: 'oil', size: 'p3', path: [0, 1], km: 1 }); assert.equal(order(g), null); });
test('cells are the size the physics expects', () => assert.equal(CELL, 125));
