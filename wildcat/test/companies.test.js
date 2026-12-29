// Rivals, auctions, shares, reserves, research and forecasts.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import * as A from '../js/auctions.js';
import * as S from '../js/shares.js';
import * as V from '../js/reserves.js';
import * as Q from '../js/research.js';
import { TABLES, FILTERS, table, forecast } from '../js/stats.js';
import { blockOf } from '../js/geology.js';
import { blocksOf, touching, handOver } from '../js/rivals.js';
import { SHARES } from '../js/data.js';
import { site } from './site.js';

const run = (g, days, each) => { for (let d = 0; d < days; d++) { each?.(g); G.tick(g); } return g; };
const rich = g => { g.cash = Math.max(g.cash, 1e9); };
const until = (g, f, most = 4000) => { let n = 0; while (!f(g) && n++ < most) { rich(g); G.tick(g); } assert.ok(f(g), 'it never came'); return g; };
const finite = (o, at = 'g') => { if (typeof o === 'number') assert.ok(Number.isFinite(o), at); else if (o && typeof o === 'object') for (const k in o) finite(o[k], `${at}.${k}`); };
const base = (() => { const s = until(G.newGame({ seed: 8 }), g => g.auction.phase === 'list'); return G.save(s); })(), fresh = () => G.load(base);

test('nothing happens before day 150, and a sale is announced weeks ahead', () => {
  const g = run(G.newGame({ seed: 4 }), 149); assert.ok(!g.owner.some(o => o > 1)); assert.ok(!g.wells.length); assert.equal(g.auction.lots, null);
  until(g, g => g.auction.lots); assert.equal(g.auction.phase, null); assert.equal(g.auction.opens - g.day, 45); assert.match(G.lease(g, g.auction.lots[0].b), /auction/);
});
test('an auction ends, and the winner pays exactly the final price once', () => {
  const g = fresh(); g.cash = 5e7; const start = g.cash, cash = g.firms.map(f => f.cash); assert.equal(A.join(g), null); let guard = 0, k = 0;
  while (g.auction.phase === 'lot' && guard++ < 500) { const l = A.lot(g); if (l.done) { if (l.who) assert.equal(g.owner[l.b], l.who); A.next(g); k++; continue; } if (k % 2) A.drop(g); else assert.equal(A.bid(g, A.nextBid(l)), null); }
  assert.equal(g.auction.phase, 'done'); const lots = g.auction.lots, paid = who => lots.filter(l => l.who === who).reduce((a, l) => a + l.price, 0);
  assert.ok(lots.some(l => l.who === 1)); assert.ok(Math.abs(start - g.cash - paid(1)) < 1); g.firms.forEach((f, n) => assert.ok(Math.abs(cash[n] - f.cash - paid(f.who)) < 1)); A.close(g); assert.equal(g.auction.phase, null); assert.ok(g.auction.next > g.day);
});
test('skipping costs nothing, bids over your cash are refused, and time passing settles the sale', () => {
  const g = fresh(), c = g.cash = 2e5; A.join(g); assert.match(A.bid(g, 9e9), /cash/); assert.match(A.bid(g, 1), /next bid/); assert.equal(A.skip(g), null); assert.equal(g.cash, c); assert.equal(g.auction.phase, null); const h = fresh(); rich(h); G.tick(h); assert.equal(h.auction.lots, null);
});
test('land beside a proven find goes to auction, but can be asked for', () => {
  const { g } = site(5), b = blockOf(g.wells[0].i), n = g.owner.findIndex((o, c) => !o && c !== b && touching(b, c)); assert.equal(A.whyNotLease(g, n), null, 'early on it can still be leased'); g.day = 200; assert.match(G.lease(g, n), /auction/); assert.equal(A.ask(g, n), null); until(g, g => g.auction.lots); assert.ok(g.auction.lots.some(l => l.b === n));
});

test('estimates tighten with wells, 3D seismic and production', () => {
  const { g } = site(5), id = g.wells[0].comp.trap; G.tick(g); const f = () => V.fields(g).find(f => f.id === id), a = f(); assert.ok(a.low <= a.mid && a.mid <= a.high); g.surveys.push({ id: 900, key: 's3d', i: g.wells[0].i, dir: 'x', starts: 0, ends: 0 }); const b = f(); assert.ok(b.sigma < a.sigma * .9); const was = g.traps[id]; g.traps[id] = g.world.traps[id].inPlace * .28 * .4; const c = f(); assert.ok(c.sigma < b.sigma * .6); g.traps[id] = was;
});
test('nothing about undrilled traps leaks into the figures', () => {
  const { g } = site(5); G.tick(g); const see = () => JSON.stringify([V.fields(g), V.byRegion(g), V.byCompany(g), V.unfound(g), forecast(g), ...Object.keys(TABLES).map(k => table(g, k, Object.keys(FILTERS[k] || { a: 1 })[0]))]), a = see(); for (const t of g.world.traps) if (!g.reserves.known[t.id]) Object.assign(t, { fill: t.fill ? 0 : 1, type: 'gas', inPlace: 9e9, contact: 0 }); assert.equal(see(), a);
});
test('real amounts fall in the range about eight times in ten', () => {
  let n = 0, hit = 0; for (const seed of [11, 12, 13]) { const g = G.newGame({ seed }), w = g.world; for (const t of w.traps) if (t.fill) { g.reserves.known[t.id] = { day: 0, who: 2, i: t.crestAt }; } for (const f of V.fields(g)) { const real = w.traps[f.id].inPlace * (f.type === 'oil' ? .28 : .75); n++; if (real >= f.low && real <= f.high) hit++; } } assert.ok(n > 60 && hit / n > .66 && hit / n < .94, `${hit} of ${n}`);
});
test('sums by field, region and company agree', () => {
  const g = fresh(); run(g, 1400, rich); const list = V.fields(g), sum = (o, t, k) => Object.values(o).reduce((a, p) => a + p[t][k], 0); assert.ok(list.length > 2);
  for (const t of ['oil', 'gas']) for (const k of ['prov', 'prob', 'poss']) { const a = list.filter(f => f.type === t).reduce((a, f) => a + f[k], 0); for (const o of [V.byRegion(g), V.byCompany(g)]) assert.ok(Math.abs(sum(o, t, k) - a) <= a * 1e-9 + 1e-6, `${t} ${k}`); }
});

test('over half the shares brings the wells, land and debts, and output still sells', () => {
  const g = fresh(); until(g, g => g.firms.some(f => f.state === 'up' && g.wells.filter(w => w.owner === f.who && w.state === 'flowing').length > 1)); const f = g.firms.find(f => f.state === 'up' && g.wells.filter(w => w.owner === f.who && w.state === 'flowing').length > 1), who = f.who, land = blocksOf(g, who), wells = g.wells.filter(w => w.owner === who); f.debt = 1e6;
  g.cash = 1e10; assert.equal(S.buyShares(g, who, 49), null); assert.equal(f.state, 'up'); assert.equal(S.buyShares(g, who, 2), null); assert.equal(f.state, 'gone'); assert.ok(land.every(b => g.owner[b] === 1)); assert.ok(wells.every(w => w.owner === 1 && w.log && w.found)); assert.equal(g.debt, 1e6); assert.ok(!g.owner.includes(who));
  G.tick(g); const q = wells.filter(w => w.state === 'flowing').reduce((a, w) => a + (w.comp.fluid === 'oil' ? w.rate * g.price.oil : w.rate * g.price.gas), 0), got = (g.month.in.Oil || 0) + (g.month.in.Gas || 0); assert.ok(Math.abs(got - q * SHARES.cut) < q * .02, `${got} against ${q}`); run(g, 40, rich); finite(G.load(G.save(g)));
});
test('trading shares back and forth never makes money', () => { const g = fresh(), f = g.firms.find(f => f.state === 'up'); g.cash = 1e10; const c = g.cash; for (let k = 0; k < 5; k++) { for (let n = 0; n < 8; n++) S.buyShares(g, f.who, 5); while (f.yours > 0) S.sellShares(g, f.who, k % 2 ? 40 : 5); } assert.ok(g.cash < c); const h = fresh(); h.cash = 5e7; const e = h.cash; S.float(h, 40); S.buyBack(h, 40); assert.ok(h.cash < e); assert.equal(h.you.own, 100); });
const weak = harsh => { const g = fresh(); g.harsh = harsh; g.day = 400; g.stats.last = 400; g.cash = 5e6; S.float(g, 60); g.firms.forEach(f => { f.cash = 5e7; }); return g; };
test('a rival can take you over, but only after a warning, and faster when the game is brutal', () => {
  const time = harsh => { const g = weak(harsh); let warned = 0; for (let d = 0; d < 6000 && !g.over; d++) { g.cash = 5e6; G.tick(g); if (g.raid && !warned) warned = g.day; if (g.raid) assert.ok(warned); } assert.ok(g.over); assert.ok(g.news.some(n => /wants to take over/.test(n.title)) || warned); return g.day - warned; };
  const a = time('fair'), b = time('brutal'); assert.ok(a >= 119 && b >= 59 && b < a, `${a} and ${b} days`);
});
test('a takeover can be stopped by buying back, by a deal, or by paying the debt', () => {
  const raid = () => { const g = weak('brutal'); for (let d = 0; d < 4000 && !g.raid; d++) { g.cash = 5e6; G.tick(g); } assert.ok(g.raid); return g; }; let g = raid(); g.cash = 1e10; assert.equal(S.buyBack(g, 40), null); assert.equal(g.raid, null); g = raid(); const c = g.cash; assert.equal(S.takeStake(g), null); assert.ok(g.cash > c && !g.raid && g.you.quiet > g.day + 700);
  g = fresh(); g.day = 400; g.harsh = 'brutal'; g.debt = 9e6; g.firms.forEach(f => { f.cash = 5e7; }); for (let d = 0; d < 4000 && !g.raid; d++) { g.cash = 1e6; G.tick(g); } assert.equal(g.raid?.how, 'debt'); g.cash = 1e8; G.repay(g, 9e6); G.tick(g); assert.equal(g.raid, null);
});
test('selling a rival well on keeps its history', () => { const g = until(fresh(), g => g.wells.some(w => w.owner > 1 && w.state === 'flowing')), w = g.wells.find(w => w.owner > 1 && w.state === 'flowing'), c = w.comp.cum, who = w.owner === 2 ? 3 : 2; handOver(g, w, who); assert.equal(w.owner, who); assert.equal(w.comp.cum, c); });

test('research brings a tool forward, can wait, and later gives small gains', () => {
  const g = G.newGame({ seed: 4, era: 'wild' }); g.cash = 1e7; assert.match(G.survey(g, 'grav', 500), /1922/); assert.match(Q.begin(g, 's3d'), /Too far/); assert.equal(Q.begin(g, 'rotary'), 'Too far ahead. You can start on this in 1904'); run(g, 365 * 5, g => { g.cash = 1e7; }); assert.equal(Q.begin(g, 'rotary'), null); assert.match(Q.begin(g, 'p12'), /One project/); Q.pause(g); const left = g.research.now.left; run(g, 5); assert.equal(g.research.now.left, left); Q.pause(g); until(g, g => !g.research.now); assert.ok(g.early.rotary > 0 && g.early.rotary <= 10);
  const m = G.newGame({ seed: 4 }); m.cash = 1e8; assert.equal(Q.begin(m, 'drill'), null); until(m, m => !m.research.now); assert.equal(m.perks.drill, 1.08);
});

test('forecasts hold up against what then happens', () => {
  let n = 0, hit = 0, cash = 0, all = 0; for (const seed of [3, 5]) { const { g } = site(seed); for (const days of [150, 500]) { run(g, days, rich); const f = forecast(g), h = G.load(G.save(g)), id = g.wells[0].id; for (const y of [1, 2, 3]) { run(h, 365); if (y === 2) continue; const p = f.per.find(p => p.id === id).years[(y - 1) / 2], q = h.stats.w[id]?.h.at(-1) ?? 0; n++; if (q >= p.low - 1 && q <= p.high + 1) hit++; all++; if (h.cash >= f.cash[y * 12].low && h.cash <= f.cash[y * 12].high) cash++; } } }
  assert.ok(hit / n >= .6, `output ${hit} of ${n}`); assert.ok(cash / all >= .5, `cash ${cash} of ${all}`);
});
test('what-if inputs move the forecast the right way', () => { const { g } = site(3); run(g, 200); const a = forecast(g), b = forecast(g, { oil: 30 }), c = forecast(g, { wells: 4 }); assert.ok(b.cash[60].mid > a.cash[60].mid && b.price[60].mid > a.price[60].mid * 1.29); assert.ok(c.output[60].mid > a.output[60].mid); });

test('twenty years stay sane, quick and free of nonsense numbers', () => {
  for (const era of ['modern', 'wild']) { const g = G.newGame({ seed: 23, era }); run(g, 365 * 20, g => { g.cash = Math.max(g.cash, 1e6); }); finite(JSON.parse(G.save(g))); const n = g.wells.filter(w => w.owner > 1).length; assert.ok(n > 10 && n < 170, `${n} rival wells`); assert.ok(g.firms.some(f => f.state === 'up')); assert.ok(G.save(g).length < 2e5); for (const k in TABLES) for (const f of Object.keys(FILTERS[k] || { a: 1 })) finite(table(g, k, f)); finite(forecast(g)); assert.equal(g.stats.years.length >= 9, true); }
});
test('a saved game carries on the same through auctions and raids', () => { const g = fresh(); g.cash = 3e7; S.float(g, 60); A.join(g); A.bid(g, A.nextBid(A.lot(g))); const h = G.load(G.save(g)); for (const o of [g, h]) { A.drop(o); run(o, 900); } assert.equal(G.save(g), G.save(h)); });
