import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import * as O from '../js/opening.js';
import * as A from '../js/auctions.js';
import { oldKit, setUp, doAll, sellTo, brineKit } from '../js/helper.js';
import { next, AIMS } from '../js/path.js';
import { payAt, RES, column, blockOf } from '../js/geology.js';

const start = (seed, more = {}) => { const g = G.newGame({ seed, ...more }); O.begin(g, oldKit); return g; };
const open = (g, i, k, fluid, trap) => { const w = { id: g.next++, owner: 1, i, k, rig: 'rotary', mud: 'mid', casing: 'basic', side: 0, dir: 0, state: 'flowing', depth: 1500, run: 0, wait: 0, reached: k + 1, days: 0, spent: 0, log: [], found: [], open: true, name: 'T', comp: { k, how: 'natural', stages: 0, fluid, trap, day: 0, age: 0, cum: 0 } }; g.wells.push(w); g.owner[blockOf(i)] = 1; return w; };

test('a new company has rumours, some true and some not, and a well that earns', () => {
  for (const era of ['modern', 'wild']) for (const region of ['plains', 'desert', 'arctic', 'coast']) {
    const g = start(7, { era, region }), cash = g.cash; assert.ok(g.tips.length >= 4, `${era} ${region}`); assert.ok(g.tips.some(t => !t.real) && g.tips.filter(t => t.real && !t.empty).length >= 1);
    for (const t of g.tips) if (t.real && !t.empty) assert.ok(payAt(g.world, t.k, t.i) > 3);
    for (let d = 0; d < 50; d++) G.tick(g); assert.ok(g.cash > cash, `${era} ${region} earns`);
  }
});
test('one crew until the first of March, and then bidding', () => {
  const g = start(3), [a, b] = g.tips; assert.equal(G.survey(g, 'walk', a.i), null); assert.match(G.survey(g, 'walk', b.i), /crew/); assert.match(G.lease(g, blockOf(a.i)), /auction/);
  for (let d = 0; d < 12; d++) G.tick(g); assert.ok(O.verdictOf(g, a)); assert.equal(G.survey(g, 'walk', b.i), null); while (g.day < O.OPENS) G.tick(g); assert.equal(g.auction.phase, 'list'); assert.equal(A.join(g), null); assert.equal(g.auction.lots.length, g.tips.length);
});
test('backers pay for the first dry holes and no more', () => {
  const g = start(5); let paid = 0; for (let k = 0; k < 3; k++) { const w = open(g, g.world.start + 400 + k * 9, RES[0], 'oil', null); w.comp = null; w.state = 'decide'; w.spent = 1e6; w.found = [{ k: RES[0], pay: 0, fluid: 'water' }]; const c = g.cash; G.plug(g, w.id); if (g.cash - c > 5e5) paid++; } assert.equal(paid, 2);
});
test('a gas well flows once it has a pipe, waits until then, and burns nothing', () => {
  let n = 0; for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = G.newGame({ seed, quick: true }), t = g.world.traps.find(t => t.fill && t.type === 'gas' && g.world.height[t.crestAt] > 5); if (!t) continue; g.cash = 1e9; const w = open(g, t.crestAt, t.layer, 'gas', t.id); if (doAll(g, setUp(g, w))) continue; G.tick(g);
    const sep = g.nodes.find(n => n.key === 'sep'); assert.equal(g.flow.nodes['w' + w.id].gas, 0); assert.ok(!g.flow.nodes['n' + sep.id].burned); const o = sellTo(g, 'n' + sep.id).find(o => o.kind === 'gas'); if (!o) continue; g.pipes.push({ id: g.next++, from: 'n' + sep.id, to: o.to, kind: 'gas', size: 'p24', path: [sep.i, sep.i], km: 1 });
    G.tick(g); G.tick(g); assert.ok(!g.flow.nodes['n' + sep.id].burned); if (g.flow.nodes['w' + w.id].gas > 500) n++;
  } assert.ok(n >= 1, `${n} flowed`);
});
test('hot water becomes lithium with one press, and pays', () => {
  const g = G.newGame({ seed: 2, quick: true }), W = g.world, k = RES[0]; g.cash = 1e9; const i = [...W.li.keys()].filter(i => W.height[i] > 10 && !(column(W, i)[k].pay > 0) && Math.abs(i % 192 - W.start % 192) < 40 && !W.buyers.some(b => Math.abs(b.i - i) < 8)).sort((a, b) => W.li[b] - W.li[a])[0];
  const w = open(g, i, k, 'brine', null), p = brineKit(g, w, 'lith'); assert.equal(p.no, undefined); assert.equal(doAll(g, p), null); for (let d = 0; d < 6; d++) G.tick(g); assert.ok(g.flow.sold.lithium > 1); const c = g.cash; for (let d = 0; d < 30; d++) G.tick(g); assert.ok(g.cash > c + 3e5, `made ${Math.round(g.cash - c)}`);
});
test('there is always a next step for every aim, and nobody goes broke by following it for a year', () => {
  for (const [seed, aim] of [[1, 'oil'], [4, 'gas'], [6, 'oil']]) { const g = start(seed); g.aim = aim; while (g.day < 365 && !g.over) { if (g.auction.phase) A.skip(g); g.seller = null; const s = next(g); assert.ok(s.say); if (!s.act || s.act.run()) G.tick(g); } assert.ok(!g.over, `${seed} ${aim}`); }
  const g = start(2); for (const k in AIMS) assert.ok(next(g, k).say, k);
});
