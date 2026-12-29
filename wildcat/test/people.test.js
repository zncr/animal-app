// People: experts help, cost, learn, leave, and pay for themselves only once there is enough work for them.
import test from 'node:test'; import assert from 'node:assert/strict';
import { act, acts } from '../js/blowout.js';
import * as G from '../js/game.js';
import { ROLES, QUIRKS, TROUBLE } from '../js/data.js';
import { RES, payAt, blockOf } from '../js/geology.js';
import { prospect, seen } from '../js/survey.js';
import { startWell, drillDay, complete, preset } from '../js/drill.js';
import { potential } from '../js/flow.js';
import { cost } from '../js/money.js';
import * as people from '../js/people.js';
import { rng } from '../js/rng.js';
import panel from '../js/panels/people.js';
import { site } from './site.js';

const g = G.newGame({ seed: 4 }), W = g.world, expert = (role, skill, quirks = []) => ({ id: 900, role, name: 'Test Person', age: 40, years: 15, quirks, skill, top: skill, ask: 1, since: 0, wage: ROLES[role].wage });
const put = (g, role, s, q) => g.people.staff[role] = s ? expert(role, s, q) : null;

test('a new company can choose from a small market, and hiring one of each role works', () => {
  const h = G.newGame({ seed: 4, era: 'wild' }), m = h.people.market; assert.equal(m.length, 6); assert.equal(new Set(m.map(p => p.role)).size, 4); for (const p of m) { assert.ok(p.skill > 0 && p.skill < 1 && p.quirks.length); assert.ok(p.wage > 1e5 && p.wage < 8e5, `${p.wage}`); assert.ok(cost(h, p.wage) < 15e3); }
  const p = m[0], cash = h.cash; assert.equal(people.skill(h, p.role), 0); assert.equal(people.hire(h, p.id), null); assert.equal(people.skill(h, p.role), p.skill); assert.ok(h.cash < cash); const twin = m.find(o => o.role === p.role && o !== p); if (twin) assert.match(people.hire(h, twin.id), /already/); assert.equal(people.fire(h, p.role), null); assert.equal(people.skill(h, p.role), 0);
  assert.match(panel.html(h), /Looking for work/); assert.equal(panel.dialog(h), null); for (const q of Object.values(QUIRKS)) assert.ok(q.text && q.for.length && Object.keys(q).length > 3);
});
test('odds get closer to the truth with a better geologist', () => {
  g.cash = 1e12; for (let b = 0; b < 576; b++) { G.survey(g, 's2d', G.blockCell(b)); if (b % 3 === 0) G.survey(g, 's3d', G.blockCell(b)); } g.day = 100; const spots = [...Array(192 * 192).keys()].filter(i => i % 41 === 5 && (seen(g, 's2d', i) || seen(g, 's3d', i)));
  const miss = s => { put(g, 'geo', s); let e = 0, n = 0; for (const i of spots) for (const o of prospect(g, i)) if (!o.tight) { e += (o.chance - (payAt(W, o.k, i) > 4)) ** 2; n++; } return e / n; }, a = [0, .4, .9].map(miss); put(g, 'geo', 0); assert.ok(a[1] < a[0] * .97 && a[2] < a[1] * .97, a.join());
});
test('a drilling boss makes wells quicker and cheaper', () => {
  const t = W.traps.filter(t => t.fill && W.height[t.crestAt] > 0 && t.layer !== RES[2]), run = s => { put(g, 'boss', s); const r = rng(8); let c = 0, d = 0; for (let n = 0; n < 240; n++) { const f = t[n % t.length], w = startWell(g, { i: f.crestAt, k: f.layer, rig: 'rotary', mud: 'mid', casing: 'full' }); while (w.state === 'drilling') { if (g.blow) act(g, acts(g)[0].key); else drillDay(g, w, r); } c += w.spent / 240; d += w.days / 240; g.wells = []; } put(g, 'boss', 0); return [c, d]; };
  const [c0, d0] = run(0), [c1, d1] = run(.8); assert.ok(d1 < d0 * .95, `${d0} ${d1} days`); const saved = c0 - c1; assert.ok(saved > 40e3 && saved < 400e3, `saves ${saved} a well`);
});
test('an engineer earns the pay back with a few good wells, not with one', () => {
  const t = W.traps.find(t => t.fill && t.type === 'oil' && t.layer === RES[0] && W.height[t.crestAt] > 0), w = startWell(g, { i: t.crestAt, k: t.layer, rig: 'rotary', mud: 'mid', casing: 'basic' }); w.state = 'decide'; w.found = [{ k: t.layer, pay: 20, fluid: 'oil', trap: t.id }]; assert.equal(complete(g, w, t.layer, 'natural'), null);
  const a = potential(g, w).oil; put(g, 'eng', .6); const b = potential(g, w).oil; put(g, 'eng', 0); g.wells = []; const lift = b / a - 1, year = lift * 10e3 * 365; assert.ok(lift > .02 && year < ROLES.eng.wage && year * 4 > ROLES.eng.wage, `${year} a year on a well earning 10k a day`);
});
test('a dealmaker, too, needs a company of some size', () => { put(g, 'deal', .6); const T = people.terms(g); put(g, 'deal', 0); const gain = (wells, leases) => (T.sale - 1) * wells * 3.65e6 + (1 - T.lease) * leases * 110e3; assert.ok(gain(1, 3) < ROLES.deal.wage && gain(5, 6) > ROLES.deal.wage * .9, `${gain(5, 6)}`); assert.deepEqual(people.terms(g), { lease: 1, sale: 1, loan: 1 }); });
test('people learn on the job, rivals call at most about twice a year, and offers can be matched or lost', () => {
  const h = { ...g, day: 0, news: [], month: { in: {}, out: {} }, wells: [{ owner: 1, state: 'drilling' }, { owner: 1, state: 'flowing' }], people: null }; Object.assign(h, { world: W, year: 2030 }); people.start(h); const r = rng(3); let offers = 0; put(h, 'boss', .4, ['restless']); h.people.staff.boss.top = .8; put(h, 'eng', .4); put(h, 'geo', .5, ['restless']); put(h, 'deal', .5, ['restless']);
  for (let d = 0; d < 365 * 6; d++) { h.day++; people.day(h, r); if (h.people.offer) { offers++; assert.match(panel.dialog(h), /has an offer/); const { role, wage } = h.people.offer; people.answer(h, true); assert.equal(h.people.staff[role].wage, wage); } assert.ok(h.people.market.length <= 6); }
  assert.ok(h.people.staff.boss.skill > .5); assert.ok(offers >= 3 && offers <= 13, `${offers} offers in 6 years`); assert.ok(h.month.out.Wages > 2e6);
  h.people.offer = { role: 'geo', from: 'Halloran Oil', wage: 4e5, day: h.day }; people.answer(h, false); assert.equal(h.people.staff.geo, null); assert.ok(TROUBLE.quake.why);
});
test('a game with experts, a frack and a disposal well is the same after loading', () => {
  const { g } = site(), i = g.wells[0].i; for (const p of [...g.people.market]) if (!g.people.staff[p.role]) people.hire(g, p.id); const w = g.wells[0], k = w.comp.k; g.waste.pond = g.waste.keep = true; assert.equal(G.complete(g, w.id, k, 'frac', preset(g, w, k, 'big')), null); const n = { id: g.next++, key: 'inject', i: i + 3 }; g.nodes.push(n); g.pipes.push({ id: g.next++, from: 'n' + g.nodes.find(n => n.key === 'sep').id, to: 'n' + n.id, kind: 'water', size: 'p3', path: [i, i], km: .1 }); g.waste.at[n.id] = { p: 900, put: 0, n: 0, first: null, top: 0, said: -99, max: null, limit: null, until: 0 };
  const h = G.load(G.save(g)); for (let d = 0; d < 365; d++) { G.tick(g); G.tick(h); } assert.equal(G.save(g), G.save(h)); assert.equal(blockOf(i), blockOf(h.wells[0].i));
});
