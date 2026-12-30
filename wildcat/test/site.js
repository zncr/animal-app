import assert from 'node:assert/strict';
import { N } from '../js/data.js';
import * as G from '../js/game.js';
import { RES, biome, blockOf, X, Y } from '../js/geology.js';
const far = (w, t) => Math.hypot(X(t.crestAt) - X(w.start), Y(t.crestAt) - Y(w.start));
// An ordinary field (no thick oil or poison gas) with one well, a separator and a tank, all placed by hand.
export function site(seed = 5) {
  const g = G.newGame({ seed, quick: true }); g.cash = 1e9; const w = g.world, t = w.traps.filter(t => t.fill && t.type === 'oil' && t.layer === RES[0] && w.height[t.crestAt] > 0 && biome(w, t.crestAt) === 'plains').filter(t => far(w, t) < 55).sort((a, b) => b.inPlace - a.inPlace)[0], i = t.crestAt; g.plain = [t.id]; assert.equal(G.lease(g, blockOf(i)), null);
  assert.equal(G.drill(g, { i, k: RES[0], rig: 'rotary', mud: 'mid', casing: 'full' }), null); while (g.wells[0].state === 'drilling') G.tick(g); assert.equal(G.complete(g, g.wells[0].id, RES[0], 'natural'), null);
  const near = [...Array(N * N).keys()].filter(c => blockOf(c) === blockOf(i) && !G.canBuild(g, 'sep', c)).sort((a, b) => Math.hypot(X(a) - X(i), Y(a) - Y(i)) - Math.hypot(X(b) - X(i), Y(b) - Y(i))); assert.equal(G.build(g, 'sep', near[0]), null); assert.equal(G.build(g, 'tank', near[3]), null);
  const [s, k] = g.nodes.filter(n => n.key !== 'office').map(n => 'n' + n.id), W = 'w' + g.wells[0].id; assert.equal(G.pipe(g, W, s, 'raw', 'p3', 0), null); g.pipes.push({ id: g.next++, from: s, to: k, kind: 'oil', size: 'p3', path: [near[0], near[0]], km: .1 }); return { g, s, k, W };
}
