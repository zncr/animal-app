// Events: ten years at each level of harshness, warnings that can be acted on, and effects that are real and end.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { EVENTS, REGIONS, GOODS } from '../js/data.js';
import { strike, prepare, answer, rush, odds, setUpkeep } from '../js/events.js';
import { stopped, cost } from '../js/money.js';
import P from '../js/panels/events.js'; import C from '../js/panels/cities.js';
import { site } from './site.js';

test('every event is complete and explains itself', () => {
  assert.ok(Object.keys(EVENTS).length >= 28); for (const [k, E] of Object.entries(EVENTS)) {
    assert.ok(E.name && E.what && E.odds > 0, k); if (E.ask) { assert.ok(E.ask.length >= 2 && E.ask.length <= 3); assert.ok(E.ask.some(a => !a.bill), `${k}: one answer must be free`); for (const a of E.ask) assert.ok(a.label && a.text && a.say && a.do && (a.chance == null || (a.or && a.orSay))); } else assert.ok(E.do); if (E.group === 'accident' || E.group === 'nature') assert.ok(E.how, k);
    if (E.hard) assert.ok(E.warn.days > 3 && E.prep.bill); for (const w of E.where || []) assert.ok(REGIONS[w]); for (const g of [...Object.keys(E.do?.price || {}), ...Object.keys(E.do?.demand || {})]) assert.ok(GOODS[g]); assert.ok(!/[!\u2014]/.test(JSON.stringify(E)), k);
  }
});
for (const harsh of ['gentle', 'fair', 'brutal']) test(`ten years, ${harsh}`, () => {
  const { g } = site(8); g.harsh = harsh; g.cash = 4e6; let asks = [], n = 0, warned = 0; for (let d = 0; d < 3650 && !g.over; d++) {
    const id = g.next; G.tick(g); for (const e of g.effects) if (e.id >= id) { n++; if (e.kind === 'warn') warned++; } if (g.ask && g.asked === g.day) { asks.push(g.day); assert.ok(P.dialog(g)); }
    if (d % 500 === 0) { assert.ok(Number.isFinite(g.cash) && Object.values(g.price).every(p => p > 0)); const h = P.html(g) + C.html(g) + g.nodes.map(n => P.node(g, n) + C.node(g, n)).join('') + C.buyer(g, g.world.buyers[6]); assert.ok(!/NaN|undefined|null/.test(h)); }
  }
  assert.ok(n > 8, `${n} effects`); for (let k = 1; k < asks.length; k++) assert.ok(asks[k] - asks[k - 1] > 120); if (harsh !== 'brutal') { assert.ok(warned > 1); assert.ok(!g.over && g.cash > 0); }
});
test('acting on a warning saves the pipe; doing nothing breaks it until it is mended', () => {
  const go = act => { const { g, W } = site(5), id = 'p' + g.pipes[1].id; g.lastBad = g.asked = 1e9; g.effects.push({ id: g.next++, kind: 'warn', ev: 'burst', target: { i: g.wells[0].i, ids: [id], name: 'Oil pipe' }, from: g.day, ends: g.day + 3, name: 'x', ready: false }); if (act) assert.equal(prepare(g, g.next - 1), null); for (let d = 0; d < 5; d++) { G.tick(g); g.lastBad = 1e9; } return { g, id, W }; };
  const a = go(true); assert.equal(stopped(a.g, a.id), undefined); assert.ok(a.g.flow.sold.oil > 20); const { g, id, W } = go(false), e = stopped(g, id); assert.ok(e); assert.equal(g.flow.pipes[id.slice(1)]?.flow || 0, 0); assert.ok(g.flow.nodes[W].oil < 1); assert.match(g.past[0].text, /cost you \$/); const left = e.ends - g.day; assert.equal(rush(g, e.id), null); assert.ok(e.ends - g.day <= Math.ceil(left / 2)); for (let d = 0; d < 40; d++) { G.tick(g); g.lastBad = 1e9; } assert.equal(stopped(g, id), undefined); assert.ok(g.flow.pipes[id.slice(1)].flow > 20);
});
test('shut wells, taxes and higher costs last only as long as they should', () => {
  const { g, W } = site(5); g.lastBad = g.asked = 1e9; g.last = Object.fromEntries(Object.keys(EVENTS).map(k => [k, g.day])); const c = cost(g, 100), add = (kind, days, o) => g.effects.push({ id: g.next++, kind, from: g.day, ends: g.day + days, name: 'Test', ...o }); add('shut', 5, { ids: [W] }); add('cost', 3, { by: 1.1 }); add('tax', 9, { by: .5 }); assert.ok(Math.abs(cost(g, 100) - c * 1.1) < .001);
  G.tick(g); assert.equal(g.flow.nodes[W].oil, 0); for (let d = 0; d < 7; d++) G.tick(g); assert.ok((g.month.out.Taxes || 0) + (g.months[g.months.length - 1]?.out.Taxes || 0) > 0); assert.ok(g.flow.nodes[W].oil > 20); for (let d = 0; d < 3; d++) G.tick(g); assert.equal(g.effects.length, 0);
});
test('high upkeep prevents most accidents and low upkeep invites them', () => {
  const g = G.newGame({ seed: 4 }), out = {}; for (const v of ['high', 'normal', 'low']) { assert.equal(setUpkeep(g, v), null); for (let d = 0; d < 900; d++) G.tick(g); out[v] = odds(g, 'burst'); } assert.ok(out.low > out.normal * 1.6 && out.high < out.normal * .6, JSON.stringify(out)); assert.ok(setUpkeep(g, 'silly'));
});
test('an answer is final, does what it says, and is the same after loading', () => {
  const g = G.newGame({ seed: 4 }); g.ask = { ev: 'backer', target: {} }; g.asked = g.day; const h = G.load(G.save(g)), was = g.cash; for (const q of [g, h]) { assert.equal(answer(q, 0), null); assert.match(answer(q, 0), /settled/); } assert.ok(g.cash > was + 6e5); for (let d = 0; d < 300; d++) { G.tick(g); G.tick(h); } assert.equal(G.save(g), G.save(h));
  strike(g, g.r, 'slump'); for (let d = 0; d < 100; d++) G.tick(g); assert.ok(g.market.demand < .95);
});
test('a save in the middle of trouble carries on the same', () => { const { g } = site(8); g.harsh = 'brutal'; for (let d = 0; d < 300; d++) G.tick(g); const h = G.load(G.save(g)); for (let d = 0; d < 700; d++) { G.tick(g); G.tick(h); } assert.equal(G.save(g), G.save(h)); });
