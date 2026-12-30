// Cities, contracts, refining and the market: goods add up, prices answer to supply, and a refinery pays for itself.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { GOODS, REFINE, UNITS, N } from '../js/data.js';
import { blockOf, X, Y } from '../js/geology.js';
import { bid, room, wants } from '../js/trade.js';
import { day, settle, makeOffer, accept, open } from '../js/cities.js';
import { made, setMix, addUnit, bestMix, PRODUCTS, mixOf, all } from '../js/refine.js';
import { foundOil, marketDay, movers } from '../js/money.js';
import { rng } from '../js/rng.js';
import { site } from './site.js';

const quiet = g => { g.effects = []; g.ask = null; g.lastBad = g.asked = 1e9; }, sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const near = (a, b, e = .5) => assert.ok(Math.abs(a - b) < e, `${a} against ${b}`);
// The usual test field, with a refinery fed from its tank.
function plant(seed = 8, units = []) {
  const s = site(seed), { g, k } = s, i = [...Array(N * N).keys()].find(c => blockOf(c) === blockOf(g.wells[0].i) && !G.canBuild(g, 'refine', c)), c0 = g.cash; assert.equal(G.build(g, 'refine', i), null);
  const n = g.nodes[g.nodes.length - 1]; g.pipes.push({ id: g.next++, from: k, to: 'n' + n.id, kind: 'oil', size: 'p6', path: [i, i], km: .5 }); for (const u of units) assert.equal(addUnit(g, n.id, u), null); return { ...s, n, spent: c0 - g.cash };
}
const cities = g => Object.keys(g.cities).map(Number);

test('a barrel adds up, whatever the mix, and the money matches the goods', () => {
  const { g, n } = plant(); for (const [k, v] of [['petrol', .3], ['heating', .45], ['diesel', .2]]) { assert.equal(setMix(g, n.id, k, v), null); const o = made(g, n, 1000); near(o.petrol + o.diesel + o.heating + o.plastics / REFINE.tonne + o.heavy + o.lost, 1000, .01); assert.ok(o.heavy >= 0); assert.ok(sum(mixOf(g, n)) <= all(n) + 1e-9); }
  for (let d = 0; d < 12; d++) { quiet(g); G.tick(g); } const f = g.flow, x = f.nodes['n' + n.id]; assert.ok(x.in.oil > 100); near(f.sold.oil || 0, 0); near(x.in.oil * .95, PRODUCTS.reduce((a, k) => a + (f.sold[k] || 0) / (k === 'plastics' ? REFINE.tonne : 1), 0) + x.heavy, .1);
  for (const k of ['petrol', 'diesel', 'heating']) near(sum(Object.fromEntries(Object.entries(f.bought).map(([b, o]) => [b, o[k] || 0]))), f.sold[k] || 0, .01);
  for (let k = 0; k < 2; k++) g.nodes.push({ id: g.next++, key: 'refine', i: 1 + k, ready: 1e9 }); assert.match(G.canBuild(g, 'refine', 0), /already have 3/); g.nodes.length -= 2;
});
test('a refinery with a fair amount of crude pays back in one to three and a half years', () => {
  // Both companies live in the same market, or chance swings in the oil price would drown the difference.
  const years = [1, 2, 3].map(v => {
    const raw = site(8), ref = plant(8), both = [raw, ref]; for (const s of both) { s.g.r = rng(v * 977 + 5); s.from = s.g.cash; }
    for (let d = 0; d < 730; d++) { if (d % 90 === 9) bestMix(ref.g, ref.n.id); for (const s of both) { quiet(s.g); G.tick(s.g); } ref.g.drift = { ...raw.g.drift }; ref.g.price = { ...ref.g.price, ...raw.g.price }; }
    return ref.spent / ((ref.g.cash - ref.from - raw.g.cash + raw.from) / 2);
  }).sort((a, b) => a - b); console.log('years', years.map(y => y.toFixed(1)).join(' ')); assert.ok(years[1] > 1 && years[1] < 3.5, years.join(' '));
});
test('units allow more, once their year has come', () => { const { g, n } = plant(5); setMix(g, n.id, 'plastics', .2); assert.equal(mixOf(g, n).plastics, 0); assert.equal(addUnit(g, n.id, 'plastic'), null); setMix(g, n.id, 'plastics', .2); near(mixOf(g, n).plastics, .2, .001); assert.match(addUnit(g, n.id, 'plastic'), /already/); for (const u of Object.values(UNITS)) assert.ok(u.how && u.text); });
test('crude is never lost when it meets a refinery that is too small', () => { const { g, n } = plant(5), t = g.nodes.find(o => o.key === 'tank'); t.stock = 8900; quiet(g); G.tick(g); near(g.flow.nodes['n' + n.id].in.oil, 2000, 1); assert.ok(t.stock > 6800); });

test('short cities pay more, flooded ones less, and well supplied ones grow', () => {
  assert.ok(settle(.5) > settle(.8) && settle(.8) > settle(1) && settle(1) > settle(1.1)); const g = G.newGame({ seed: 4 }), [a, b] = cities(g), B = g.world.buyers, r = rng(1); for (const c of [a, b]) { g.cities[c].reach = .6; for (const k in g.cities[c].others) g.cities[c].others[k] = .6; }
  const p0 = bid(g, B[a], 'petrol') / g.price.petrol; for (let d = 0; d < 300; d++) { quiet(g); g.day++; g.flow = { nodes: {}, bought: { [a]: Object.fromEntries(['petrol', 'diesel', 'heating', 'gas', 'power', 'plastics'].map(k => [k, room(g, B[a], k)])) } }; day(g, r); }
  assert.ok(bid(g, B[a], 'petrol') / g.price.petrol < p0 * .85); assert.ok(bid(g, B[b], 'petrol') / g.price.petrol > p0 * .97); assert.ok(g.cities[a].grow > g.cities[b].grow + .01); assert.ok(g.cities[a].people / g.cities[a].start > g.cities[b].people / g.cities[b].start);
});
test('needs follow the year and the season', () => {
  const g = G.newGame({ seed: 4, era: 'wild' }), b = g.world.buyers[cities(g)[0]], m = G.newGame({ seed: 4 }), each = (q, k) => wants(q, b, k) / q.cities[cities(q)[0]].people; assert.equal(wants(g, b, 'plastics'), 0); assert.equal(bid(g, b, 'plastics'), 0); assert.ok(each(g, 'petrol') < each(m, 'petrol') / 50); assert.ok(wants(g, b, 'oil') > 0); assert.equal(wants(m, b, 'oil'), 0);
  for (const c of cities(m)) { const p = room(m, m.world.buyers[c], 'power') / m.cities[c].people * 1000; assert.ok(p > 4 && p < 16, `${p} MWh a thousand people`); }
  const jan = wants(m, b, 'gas'), jp = wants(m, b, 'petrol'); m.day = 182; assert.ok(wants(m, b, 'gas') < jan * .6); assert.ok(wants(m, b, 'petrol') > jp);
});
test('a contract pays its price, fines what is missing, and ends after three bad months', () => {
  const { g } = site(5), k = g.world.buyers.findIndex(b => b.key === 'refinery'), r = rng(3); for (let d = 0; d < 10; d++) { quiet(g); G.tick(g); } g.contracts = []; const c = makeOffer(g, r, k, 'oil'); c.amount = 60; c.price = g.price.oil * 3; assert.equal(accept(g, c.id), null); assert.match(accept(g, c.id), /gone/);
  quiet(g); G.tick(g); assert.ok(g.flow.bought[k].oil >= 60); near(g.earned[g.earned.length - 1], 60 * c.price + (g.flow.bought[k].oil - 60) * bid(g, g.world.buyers[k], 'oil'), 1);
  c.starts = g.day; c.ends = g.day + 270; g.nodes.find(n => n.key === 'tank').trucks = false; let fines = 0; for (let d = 0; d < 92; d++) { const m = g.months.length, was = g.month.out['Contract fines'] || 0; quiet(g); G.tick(g); fines += (g.month.out['Contract fines'] || 0) - (g.months.length === m ? was : 0); } near(fines, 60 * 30 * c.fine * 3, 1); assert.equal(open(g).length, 0); assert.ok(g.trust < 0);
});
test('a huge find pushes the price down for a while, a small one does not', () => {
  const g = G.newGame({ seed: 4 }), p = g.price.oil, q = g.price.gas, n = g.news.length; foundOil(g, { barrels: 2e5, who: 2 }); assert.ok(g.price.oil > p * .98); assert.equal(g.news.length, n); foundOil(g, { barrels: 9e7, type: 'oil', who: 2, i: 5 }); assert.ok(g.price.oil < p * .9 && g.price.oil > p * .7); assert.equal(g.price.gas, q); assert.match(g.news[0].title, /oil find/); assert.ok(g.price.petrol < GOODS.petrol.price * .95);
  const find = () => movers(g, 'oil').find(m => m.name === 'Recent finds')?.by || 0, low = find(), r = rng(2); for (let d = 0; d < 730; d++) { g.day++; marketDay(g, r); } assert.ok(find() > low * .2); for (const k in GOODS) assert.ok(g.price[k] > 0);
});
test('a pump sends petrol on to a city, and all of it is sold', () => {
  const { g, n } = plant(8), far = k => Math.hypot(X(g.world.buyers[k].i) - X(n.i), Y(g.world.buyers[k].i) - Y(n.i)), k = cities(g).sort((a, b) => far(a) - far(b))[0]; g.nodes.push({ id: g.next++, key: 'pump', i: n.i }); const p = 'n' + (g.next - 1);
  assert.deepEqual(G.kindsBetween(g, 'n' + n.id, 'b' + k).sort(), ['diesel', 'heating', 'petrol']); g.pipes.push({ id: g.next++, from: 'n' + n.id, to: p, kind: 'petrol', size: 'p3', path: [n.i, n.i], km: .1 }); assert.equal(G.pipe(g, p, 'b' + k, 'petrol', 'p6', 1), null); for (let d = 0; d < 6; d++) { quiet(g); G.tick(g); }
  const f = g.flow.nodes['n' + n.id]; assert.equal(f.piped.petrol, k); assert.ok(f.sent.petrol > 20); near(f.out.petrol, (f.sent.petrol || 0) + (f.trucked.petrol?.q || 0) + (f.spare.petrol || 0), .01); near(g.flow.sold.petrol, f.sent.petrol + (f.trucked.petrol?.q || 0), .01);
});
