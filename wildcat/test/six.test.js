// The monthly reasons, fields with a nature, grudges, big projects, turning points and the story.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { potential } from '../js/flow.js';
import { oldKit } from '../js/helper.js';
import { begin as open } from '../js/opening.js';
import * as A from '../js/auctions.js';
import { next } from '../js/path.js';
import { advice } from '../js/reasons.js';
import * as C from '../js/character.js';
import * as F from '../js/grudges.js';
import * as P from '../js/projects.js';
import * as T from '../js/turns.js';
import { score, total, retire } from '../js/story.js';
import { PANELS } from '../js/panels/index.js';
import { firm, blocksOf } from '../js/rivals.js';
import { movers } from '../js/money.js';
import { site } from './site.js';

const calm = g => { g.effects = g.effects.filter(e => e.kind !== 'shut'); g.lastBad = g.day; g.spilt = 1e9; g.offer = null; g.raid = null; g.over = false; if (g.auction?.phase) A.skip(g); g.seller = null; };
const page = (g, k, ...a) => PANELS.map(p => p[k]?.(g, ...a) || '').join('');

test('the reasons for a month add up exactly to the change in cash', () => {
  for (const [seed, era] of [[3, 'modern'], [8, 'wild']]) {
    const g = G.newGame({ seed, era }); open(g, oldKit); let last = g.why.cash, months = 0; assert.ok(last > 0);
    while (g.day < 400 && !g.over) { if (g.auction.phase) A.skip(g); g.seller = null; const s = next(g); if (s.act && !s.act.run()) continue; const cash = g.cash; G.tick(g); const L = g.why.last; if (L?.day !== g.day) continue; months++; const all = L.top.reduce((a, o) => a + o.by, 0) + L.rest + L.usual; assert.ok(Math.abs(all - (L.to - L.from)) < 25, `${seed} day ${g.day}: ${all} against ${L.to - L.from}`); assert.ok(L.top.length <= 3 && L.top.every((o, k) => !k || Math.abs(o.by) <= Math.abs(L.top[k - 1].by))); assert.ok(Math.abs(L.to - cash) < 2, 'the month ends where the day before did'); assert.ok(Math.abs(L.from - last) < 2); last = L.to; assert.ok(advice(g).text); }
    assert.ok(months >= 12); const h = page(g, 'html', { tab: '' }); assert.ok(!/undefined|NaN/.test(h), h.match(/.{60}(undefined|NaN).{40}/)?.[0]);
  }
});
test('fields differ, first finds are ordinary, and each nature has a cure that pays', () => {
  const n = { sour: 0, heavy: 0, tense: 0, salt: 0, null: 0 }; for (const seed of [1, 2, 3, 4, 5]) { const g = G.newGame({ seed, era: 'modern' }); open(g, oldKit); for (const t of g.world.traps) if (t.fill) n[C.traitOf(g, t)]++; for (const t of g.tips) if (t.trap != null) assert.ok(!['sour', 'heavy'].includes(C.traitOf(g, g.world.traps[t.trap]))); }
  const all = Object.values(n).reduce((a, b) => a + b, 0); for (const k of ['sour', 'heavy', 'tense', 'salt']) assert.ok(n[k] / all > .02 && n[k] / all < .4, `${k} ${JSON.stringify(n)}`); assert.ok(n.null / all > .3, JSON.stringify(n));
  const { g } = site(5), w = g.wells[0], t = g.world.traps[w.comp.trap]; const plain = potential(g, w, 6).oil; delete g.plain; const kind = C.traitOf(g, t); assert.equal(kind, 'heavy'); const thick = potential(g, w, 6).oil; assert.ok(thick < plain * .7); for (let d = 0; d < 3; d++) { calm(g); G.tick(g); } assert.ok(g.met.includes(t.id)); assert.ok(C.burden(g, w) > 0); assert.match(page(g, 'well', w), /Thick oil/); assert.equal(next(g).act.text.startsWith('Add'), true, next(g).say);
  const key = C.openCures(g, 'heavy').includes('steam') ? 'steam' : 'thin'; assert.equal(C.cure(g, w.id, key), null); assert.ok(potential(g, w, 6).oil > thick * 1.5); assert.equal(C.cure(g, w.id, 'sweet'), 'This well does not need that'); assert.match(page(g, 'well', w), /at work/);
});
test('a rival outbid too often holds a grudge, overpays to spite you, and can be bought off', () => {
  const g = G.newGame({ seed: 4 }); assert.equal(F.spite(g, 2), 1); for (let k = 0; k < 5; k++) F.afterLot(g, { b: 40 + k, who: 1, log: [[2, 1], [1, 2], [2, 3], [1, 4]] }); const f = firm(g, 2); assert.ok(f.feel <= -60); assert.ok(F.spite(g, 2) > 1.1 && F.spite(g, 2) < 1.4); assert.equal(f.mem.length, 5); assert.equal(F.word(f.feel), 'Hates you');
  F.afterLot(g, { b: 9, who: 3, log: [[3, 1], [2, 2]] }); assert.equal(firm(g, 3).feel || 0, 0);   // nothing to do with you
  g.offer = { who: 2, kind: 'truce', price: 1e5, ends: g.day + 9 }; assert.match(page(g, 'dialog'), /has an offer/); const c = g.cash; assert.equal(F.answer(g, true), null); assert.equal(g.cash, c - 1e5); assert.ok(f.feel > 0 && f.calm > g.day); assert.equal(g.offer, null);
});
test('each kind of offer can be taken, and years of rivals bring some', () => {
  const kinds = {}; for (const seed of [2, 7, 9]) { const g = G.newGame({ seed }); g.cash = 4e7; open(g, oldKit); g.cash = 4e7; while (g.day < 1500) { g.cash = Math.max(g.cash, 2e7); if (g.auction?.phase) A.skip(g); g.seller = null; if (g.offer) { const o = g.offer; kinds[o.kind] = (kinds[o.kind] || 0) + 1; assert.ok(!/undefined|NaN/.test(page(g, 'dialog'))); const c = g.cash, no = F.answer(g, o.kind !== 'whole'); if (!no && ['land', 'well'].includes(o.kind)) assert.ok(g.cash > c); } g.over = false; const s = next(g); if (!s.act || s.act.run()) G.tick(g); } } assert.ok(Object.values(kinds).reduce((a, b) => a + b, 0) >= 5, JSON.stringify(kinds)); assert.ok(Object.keys(kinds).length >= 2, JSON.stringify(kinds));
});
test('a big project takes years, asks on the way, and then pays', () => {
  const g = G.newGame({ seed: 5, era: 'modern' }); assert.match(P.begin(g, 'lng'), /in hand/); g.cash = 5e10; for (const k of ['arctic', 'lng', 'deep']) { const c0 = P.priceOf(g, k); assert.equal(P.begin(g, k), null); assert.match(P.begin(g, 'arctic'), /./); const p = g.big[k]; if (k === 'deep') assert.ok(g.world.height[p.i] < 0); else assert.ok(g.world.height[p.i] > 0); let asks = 0; while (p.state === 'work') { calm(g); g.turn = null; g.cash = Math.max(g.cash, 1e10); if (p.ask) { asks++; assert.match(page(g, 'dialog'), /Nothing can go wrong/); P.decide(g, asks % 2); } G.tick(g); } assert.equal(asks, 2); assert.ok(p.spent > c0 * .8 && p.spent < c0 * 2, `${k} ${p.spent / c0}`); assert.ok(p.opened - p.day > P.BIG[k].days * .95); const y = p.spent / P.daily(g, k) / 365; assert.ok(y > 1.2 && y < 9, `${k} pays back in ${y} years`); }
  assert.match(page(g, 'html', {}), /Gas port|frozen gas port/i); const v = g.cash; calm(g); G.tick(g); assert.ok(g.month.in['Big projects'] > 0 && v);
});
test('turning points come at random, warn first, and are sometimes wrong', () => {
  const first = [], kinds = new Set(); let real = 0, all = 0; for (let seed = 1; seed <= 12; seed++) { const g = { seed, era: 'modern', day: 0, year: 1950 + seed, rand: true, cash: 1e9, debt: 0, news: [], effects: [], earned: [1e4], month: { in: {}, out: {} }, price: { oil: 70 }, flow: { sold: { oil: 100 } }, nodes: [], next: 1 }; let had = null; for (; g.day < 9000; g.day++) { T.day(g); const t = g.turn; if (t.ask) T.choose(g, 'wait'); if (t.phase === 'sign' && had !== t) { had = t; all++; kinds.add(t.key); if (first.length < seed) first.push(g.day); assert.ok(t.hits - g.day >= 45); } if (t.phase === 'hit' && !t.counted) { t.counted = 1; real++; } if (g.day % 50 === 0) g.effects = g.effects.filter(e => e.ends > g.day); } }
  assert.ok(new Set(first).size >= 9, `not on fixed dates ${first}`); assert.ok(kinds.size >= 6); assert.ok(real / all > .6 && real / all < .9, `${real} of ${all}`);
  const g = G.newGame({ seed: 3, era: 'wild' }); assert.ok(!movers(g, 'oil').some(m => /times we live/.test(m.name)), 'the old dates are gone');
});
test('getting ready helps when it should and costs when it should not', () => {
  const run = (key, real, plan) => { const { g } = site(5); g.turn = { next: 0, key, phase: 'sign', ask: true, day: g.day, hits: g.day + 1, real, choice: null }; assert.match(page(g, 'dialog'), /What will you do/); const c = g.cash; assert.equal(T.choose(g, plan), null); for (let d = 0; d < 60; d++) { calm(g); G.tick(g); if (g.turn) g.turn.show = false; } return { paid: (g.month.out['Price cover'] || 0) + g.months.reduce((a, m) => a + (m.out['Price cover'] || 0), 0), got: (g.month.in['Price cover'] || 0) + g.months.reduce((a, m) => a + (m.in['Price cover'] || 0), 0), oil: g.price.oil, c }; };
  const a = run('embargo', true, 'bet'), b = run('glut', true, 'bet'), c = run('glut', true, 'cover'), d = run('embargo', true, 'cover'); assert.ok(a.got > a.paid * 1.5); assert.ok(b.got < b.paid * .6); assert.ok(c.got > c.paid * .4, 'and it runs on for almost two years'); assert.equal(d.got, 0); assert.ok(a.oil > b.oil * 1.6);
});
test('the story keeps its firsts, and the score grows and stays in bounds', () => {
  const { g } = site(5); g.wells[0].told = false; for (let d = 0; d < 40; d++) { calm(g); G.tick(g); } assert.ok(g.story.list.some(o => /First oil/.test(o.title)), JSON.stringify(g.story.list.map(o => o.title))); assert.ok(g.story.list.some(o => o.key === 'best')); const S = score(g); assert.ok(S.every(([, v]) => v >= 0)); assert.ok(total(g) > 0 && total(g) <= 1000);
  assert.equal(retire(g), null); assert.ok(g.over); assert.match(page(g, 'dialog'), /You retired/); assert.ok(!/undefined|NaN/.test(page(g, 'html', {})));
});
test('a save from before these parts still runs', () => {
  const { g } = site(5), o = JSON.parse(G.save(g)); for (const k of ['traits', 'more', 'rand', 'plain', 'met', 'why', 'story', 'turn', 'cover', 'turned']) delete o[k]; const h = G.load(JSON.stringify(o)); assert.equal(h.traits, true); assert.notEqual(C.traitOf(h, h.world.traps[h.wells[0].comp.trap]), 'heavy'); for (let d = 0; d < 70; d++) { calm(h); G.tick(h); } assert.ok(h.why.last && h.story.list); assert.ok(!/undefined|NaN/.test(page(h, 'html', {}))); assert.ok(blocksOf(h, 1).length);
});
