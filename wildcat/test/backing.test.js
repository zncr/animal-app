// Paying for big buildings with other people's money: nobody gets free cash, and everyone gets what they were promised.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import * as B from '../js/backing.js';
import { N } from '../js/data.js';
import { blockOf } from '../js/geology.js';
import { site } from './site.js';
const quiet = g => { g.effects = []; g.ask = null; g.lastBad = g.asked = 1e9; };

function ready(way, seed = 5) {
  const { g } = site(seed); g.brought = 1e9; g.earned = Array(90).fill(1e5); for (const f of g.firms) f.cash = 1e9;
  const i = [...Array(N * N).keys()].find(c => blockOf(c) === blockOf(g.wells[0].i) && !G.canBuild(g, 'refine', c)), c = G.buildCost(g, 'refine', i), cash = g.cash;
  assert.equal(G.build(g, 'refine', i, way), null); const n = g.nodes.at(-1); return { g, n, c, cash, i };
}
const go = (g, days, each) => { for (let d = 0; d < days; d++) { quiet(g); each?.(); G.tick(g); } };
const near = (a, b, t = 2) => assert.ok(Math.abs(a - b) < t, `${a} is not ${b}`);

test('each way of paying takes the right share out of your cash', () => {
  for (const [way, you] of [['own', 1], ['loan', .35], ['half', .5], ['fund', .2]]) { const { g, n, c, cash } = ready(way); near(cash - g.cash, c * you); assert.equal(!!n.loan, way === 'loan'); assert.equal(!!n.mate, way === 'half' || way === 'fund'); }
});
test('a small thing can only be paid for outright', () => { const { g } = site(5); assert.deepEqual(B.ways(g, 'tank', 1e5).map(w => w.id), ['own']); });
test('a loan is paid off in five years, and costs more than was lent', () => {
  const { g, n } = ready('loan'), lent = n.loan.left; n.ready = 0; let paid = 0, months = 0; while (n.loan && months < 80) { const a = g.cash; g.day = n.loan.next || g.day; B.day(g); if (g.cash < a) { paid += a - g.cash; } else g.day++; months++; }
  assert.ok(!n.loan && paid > lent * 1.2 && paid < lent * 1.3, `paid ${paid} on ${lent}`);
});
test('three missed payments cost you the building, and never two', () => {
  const { g, n } = ready('loan'); n.ready = 0; g.cash = 0; B.day(g); for (let k = 0; k < 2; k++) { g.day += 30; B.day(g); } assert.ok(g.nodes.includes(n)); g.day += 30; B.day(g); assert.ok(!g.nodes.includes(n));
});
test('you cannot pull down a building that others have paid for', () => { for (const way of ['loan', 'half', 'fund']) { const { g, n } = ready(way); assert.match(G.remove(g, 'n' + n.id), /first/); g.cash = 1e9; assert.equal(way === 'loan' ? B.payOff(g, n.id) : B.buyOut(g, n.id), null); assert.equal(G.remove(g, 'n' + n.id), null); } });
test('investors take 60% of profit and nothing of a loss, and leave once paid', () => {
  const { g, n } = ready('fund'); n.ready = 0; n.key = 'wind'; const m = n.mate; g.flow = { nodes: { ['n' + n.id]: { sum: 0 } } }; let a = g.cash; B.day(g); near(g.cash, a);
  g.flow.nodes['n' + n.id].sum = 1e5; const p = B.profitOf(g, n); a = g.cash; B.day(g); near(a - g.cash, p * .6); m.got = m.goal - 1; B.day(g); assert.equal(n.mate, null);
});
test('a partner carries half of a loss as well as half of a profit', () => {
  const { g, n } = ready('half'); n.ready = 0; n.key = 'wind'; g.flow = { nodes: { ['n' + n.id]: { sum: 0 } } }; const p = B.profitOf(g, n); let a = g.cash; assert.ok(p < 0); B.day(g); near(g.cash - a, -p / 2);
});
test('what a refinery is said to make is close to what it really adds', () => {
  const run = fed => { const { g, n } = ready('own'), t = g.nodes.find(o => o.key === 'tank'); assert.equal(G.build(g, 'jack', g.wells[0].i), null); n.ready = 0; if (fed) assert.equal(G.pipe(g, 'n' + t.id, 'n' + n.id, 'oil', 'p3', 0), null); else g.nodes = g.nodes.filter(o => o !== n); go(g, 40); const a = g.cash; let said = 0; go(g, 60, () => { if (fed) said += B.profitOf(g, n); }); return { day: (g.cash - a) / 60, said: said / 60 }; };
  const a = run(true), b = run(false), real = a.day - b.day; console.log(JSON.stringify({ a, b, real })); assert.ok(a.said > 0 && a.said / real > .6 && a.said / real < 1.5, `said ${a.said}, really ${real}`);
});
test('an old save without any of this still runs', () => { const { g } = site(5); for (const n of g.nodes) { delete n.loan; delete n.mate; } delete g.cross; go(g, 3); assert.equal(B.owed(g), 0); });
