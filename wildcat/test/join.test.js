// "From here to there": the game works out where the pipe starts, its size and any pump, and what it promises is what flows.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { join, doLink, places, buys } from '../js/helper.js';
import { N } from '../js/data.js';
import { X, Y } from '../js/geology.js';
import { site } from './site.js';
const quiet = g => { g.effects = []; g.ask = null; g.lastBad = g.asked = 1e9; }, go = (g, n) => { for (let d = 0; d < n; d++) { quiet(g); G.tick(g); } };

test('oil from a well can be sent to a city or refinery in one step, and arrives', () => {
  let tried = 0, came = 0; const why = [];
  for (const seed of [5, 7]) { const base = site(seed), n = base.g.world.buyers.map((b, k) => k).filter(k => buys(base.g, 'b' + k, 'oil')).sort((a, b) => { const d = k => Math.hypot(X(base.g.world.buyers[k].i) - X(base.g.wells[0].i), Y(base.g.world.buyers[k].i) - Y(base.g.wells[0].i)); return d(a) - d(b); }).slice(0, 3);
    for (const k of n) { const { g, W, k: tank } = site(seed); go(g, 3); const L = join(g, W, 'b' + k); tried++; if (L.no) { why.push(L.no); continue; } assert.equal(L.id, tank, 'starts at the tank'); assert.equal(doLink(g, L), null); go(g, 12); const f = g.flow.nodes['b' + k]?.in?.oil || 0; assert.ok(f > 20, `only ${f} arrives`); came++; } }
  assert.ok(came >= tried * .8, `${came} of ${tried}: ${why}`);
});
test('a pipe that is already in use can be moved, and a failed move leaves the old one', () => {
  const { g, k } = site(5); go(g, 3); const T = places(g).to.filter(id => id[0] === 'b' && buys(g, id, 'oil')), ok = T.filter(b => !join(g, k, b).no).slice(0, 2); assert.equal(ok.length, 2);
  assert.equal(doLink(g, join(g, k, ok[0])), null); const n = g.pipes.length, L = join(g, k, ok[1]); assert.ok(L.swap); const cash = g.cash; g.cash = 10; assert.match(doLink(g, L), /cash/); assert.equal(g.pipes.length, n); g.cash = cash; assert.equal(doLink(g, L), null); assert.equal(join(g, k, ok[1]).no?.includes('already'), true);
});
test('when it cannot work, it says why', () => {
  const { g, W, k } = site(5); go(g, 2); const gas = g.world.buyers.findIndex(b => b.key === 'gasline'), oil = g.world.buyers.findIndex(b => b.key === 'refinery');
  assert.match(join(g, k, 'b' + gas).no, /takes gas/); assert.match(join(g, 'b' + oil, k).no, /only buys/); assert.match(join(g, k, W).no, /away from wells/); g.pipes = []; assert.match(join(g, W, 'b' + oil).no, /separator/);
});
test('no town is offered crude it will not pay for', () => { const { g, k } = site(5); go(g, 2); const c = g.world.buyers.findIndex(b => b.key === 'city'); assert.match(join(g, k, 'b' + c).no, /takes gas, petrol, diesel and heating oil.*refinery first/); });
test('the cost quoted is the cost paid', () => { const { g, k } = site(5); go(g, 3); const b = places(g).to.find(id => id[0] === 'b' && buys(g, id, 'oil') && !join(g, k, id).no), L = join(g, k, b), c = g.cash; assert.equal(doLink(g, L), null); assert.ok(Math.abs(c - g.cash - L.cost) < L.cost * .01, `${c - g.cash} against ${L.cost}`); });
