// Fracking and waste water: good plans pay, each mistake has its own price, and the ground gives warnings before it does harm.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { N, WASTE } from '../js/data.js';
import { X, Y, TIGHT, RES, blockOf, biome, faultAt } from '../js/geology.js';
import { complete, forecast, know, preset, testRock, lessons, completeCost } from '../js/drill.js';
import { knowsFault } from '../js/survey.js';
import { potential } from '../js/flow.js';
import * as waste from '../js/waste.js';
import { rng } from '../js/rng.js';

const g0 = G.newGame({ seed: 3 }), W = g0.world, far = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b));
const land = [...Array(N * N).keys()].filter(i => i % 11 === 0 && X(i) < N - 20 && W.height[i] > 5 && biome(W, i) === 'plains'), clear = land.filter(i => { for (let m = 0; m <= 16; m += 4) if (faultAt(W, i + m) < 1000) return false; return true; });
// A finished 2 km sideways hole in the black shale, made by hand, with nothing else in the game.
function ready(i, id = 1, side = 2000, k = TIGHT) {
  g0.cash = 1e9; g0.wells = []; g0.waste = null; waste.start(g0); g0.people.staff.eng = null;
  const w = { id, owner: 1, i, k, side, dir: 0, state: 'decide', depth: 3000, reached: k + 1, spent: 0, log: [], found: [{ k, pay: 30, fluid: 'tight' }], open: true, comp: null, name: 'Well ' + id }; g0.wells.push(w); return w;
}
const year = w => { let q = 0; for (let d = 0; d < 365; d += 5) { w.comp.age = d; q += potential(g0, w).oil * 5; } w.comp.age = 0; return q; }, run = (w, p) => { assert.equal(complete(g0, w, TIGHT, 'frac', p), null); return w.comp.job; };
const right = w => { testRock(g0, w, TIGHT); return preset(g0, w, TIGHT); };

test('every preset beats a plan picked blindly', () => {
  const r = rng(4), left = { low: 0, mid: 0, big: 0, blind: 0 };   // first year sales at $60 less the job
  for (let n = 0; n < 40; n++) for (const key in left) { const w = ready(clear[n * 7 % clear.length], n + 1), d = know(g0, w, TIGHT).deep, p = key === 'blind' ? { stages: r.int(3, 27), water: r.in(2000, 16000), sand: r.in(40, 400), press: r.in(.15, .27) * d } : preset(g0, w, TIGHT, key), c = completeCost(g0, w, TIGHT, 'frac', p); run(w, p); left[key] += (year(w) * 60 - c) / 40; }
  for (const key of ['low', 'mid', 'big']) assert.ok(left[key] > left.blind * 1.5 && left[key] > 1.5e6, JSON.stringify(left));
});
test('each mistake has its own result and its own explanation', () => {
  const i = clear[5], good = right(ready(i)), at = p => { const w = ready(i), J = run(w, { ...good, ...p }); return { J, y: year(w), c: w.comp, text: lessons(J).map(o => o.text).join(' ') }; }, best = at({});
  assert.match(best.text, /to plan/); assert.ok(best.J.open >= best.J.n * .9);
  const soft = at({ press: best.J.crack * .97 }); assert.ok(soft.J.open < best.J.n * .4 && soft.y < best.y * .4); assert.match(soft.text, /stages opened/);
  const hard = at({ press: best.J.crack * 1.33 }); assert.ok(hard.c.leak > 500 && hard.y < best.y * .7); assert.match(hard.text, /ran out of the layer/);
  const bare = at({ sand: 40 }); assert.ok(bare.c.fall > best.c.fall * 1.5); assert.match(bare.text, /Too little sand/);
  const jam = at({ water: 4000, sand: 300 }); assert.ok(jam.J.block > jam.J.n * .8); assert.match(jam.text, /Sand jammed/);
});
test('testing the rock narrows the range, the range holds the truth, and forecasts are mostly right', () => {
  let inside = 0, tested = 0, n = 0; for (let j = 0; j < 40; j++) {
    const w = ready(clear[j * 5 % clear.length], j + 1), a = know(g0, w, TIGHT), p = preset(g0, w, TIGHT), f = forecast(g0, w, TIGHT, p); run(w, p); const J = w.comp.job; n++; if (J.got >= f.lo && J.got <= f.hi) inside++; assert.ok(J.crack >= a.crack.lo - 1 && J.crack <= a.crack.hi + 1); assert.ok(J.brittle >= a.brittle.lo - .01 && J.brittle <= a.brittle.hi + .01);
    const v = ready(w.i, j + 1); testRock(g0, v, TIGHT); const b = know(g0, v, TIGHT); assert.ok(b.crack.hi - b.crack.lo < (a.crack.hi - a.crack.lo) * .5); const q = preset(g0, v, TIGHT); run(v, q); tested += year(v) - year(w);
  }
  assert.ok(inside / n > .7, `${inside} of ${n}`); assert.ok(tested / n * 60 > 60e3, `a test is worth ${tested / n * 60}`);
});
test('an unmapped fault is not given away, and leaving stages out near a mapped one works', () => {
  const i = land.find(i => faultAt(W, i + 8) < 200 && faultAt(W, i) > 700 && !knowsFault(g0, i)), w = ready(i), f = forecast(g0, w, TIGHT, 20); assert.equal(f.fault, null); assert.equal(f.near, 0); const J = run(w, 20); assert.ok(J.near > 0 && g0.shakes.length === 1); assert.match(lessons(J).map(o => o.text).join(' '), /fault/); assert.ok(knowsFault(g0, i));
  const v = ready(i); g0.waste.felt.push(i); const p = preset(g0, v, TIGHT), g = forecast(g0, v, TIGHT, p); assert.ok(p.skip && g.fault < 300 && g.n < p.stages); assert.equal(run(v, p).near, 0); assert.equal(g0.shakes.length, 0);
});
test('cracks that reach another well harm it', () => { const a = ready(clear[0]), p = right(a); run(a, p); const b = { ...a, id: 2, i: a.i + N, state: 'decide', comp: null, name: 'Well 2' }; g0.wells.push(b); const J = run(b, { ...p, water: 14000 }); assert.deepEqual(J.hit, ['Well 1']); assert.ok(a.comp.hurt < 1); });
test('a second frack helps a botched job more than a good one', () => { const gain = press => { const w = ready(clear[9]), p = right(w); run(w, { ...p, press: press * know(g0, w, TIGHT).crack.mid }); w.comp.age = 700; const was = potential(g0, w).oil; run(w, p); return potential(g0, w).oil - was; }; assert.ok(gain(.99) > gain(1.12) * 1.3); });
test('a frack in ordinary rock lifts the flow, and salty water is refused', () => { const t = W.traps.filter(t => t.fill && t.type === 'oil' && t.layer === RES[0] && W.height[t.crestAt] > 0)[0], w = ready(t.crestAt, 1, 0, RES[0]); w.found = [{ k: RES[0], pay: 20, fluid: 'oil', trap: t.id }]; complete(g0, w, RES[0], 'natural'); const a = potential(g0, w).oil; w.state = 'decide'; assert.equal(complete(g0, w, RES[0], 'frac'), null); assert.ok(potential(g0, w).oil > a * 1.1); w.found = [{ k: RES[0], pay: 0, fluid: 'water' }]; assert.match(complete(g0, w, RES[0], 'frac'), /salty/); });

// A whole well, from drilling to trucks. Rivals, events and price swings are held still.
function pays(seed, pick, plan) {
  const g = G.newGame({ seed }), w = g.world; g.cash = 1e9; const c = [...Array(N * N).keys()].filter(i => i % 7 === 0 && X(i) < N - 20 && w.height[i] > 5 && biome(w, i) === 'plains' && far(i, w.start) < 45 && !G.busy(g, i) && [0, 4, 8, 12, 16].every(m => faultAt(w, i + m) > 700)).sort((a, b) => w.sweet[b] - w.sweet[a]), i = c[Math.floor(pick * c.length)]; g.owner[blockOf(i)] = 1;
  assert.equal(G.drill(g, { i, k: TIGHT, rig: 'top', mud: 'mid', casing: 'full', side: 2000, dir: 0 }), null); const o = g.wells[0]; while (o.state === 'drilling') G.tick(g); assert.equal(G.complete(g, o.id, TIGHT, 'frac', plan(g, o)), null);
  const near = [...Array(N * N).keys()].filter(c => far(c, i) < 9 && !G.canBuild(g, 'sep', c)).sort((a, b) => far(a, i) - far(b, i)); G.build(g, 'sep', near[0]); G.build(g, 'tank', near[3]); const [S, T] = g.nodes.filter(n => n.key !== 'office').map(n => 'n' + n.id); assert.equal(G.pipe(g, 'w' + o.id, S, 'raw', 'p6', 0), null); g.pipes.push({ id: g.next++, from: S, to: T, kind: 'oil', size: 'p3', path: [near[0], near[0]], km: .1 });
  g.owner.fill(4); g.owner[blockOf(i)] = 1; const c0 = g.cash; for (let d = 1; d <= 900; d++) { for (const k in g.drift) g.drift[k] = 0; g.effects = []; g.ask = null; g.lastBad = g.asked = g.spilt = 1e9; G.tick(g); if (g.cash - c0 > o.spent) return d; } return Infinity;
}
test('a well-planned shale well pays back within two years, the landowner paid,, a poor one never', () => {
  const good = (g, w) => { testRock(g, w, TIGHT); return preset(g, w, TIGHT); }, d = [2, 4, 5].map(s => pays(s, .1, good)); assert.ok(d.every(d => d > 190 && d < 730), d.join());
  assert.equal(pays(4, .1, (g, w) => ({ ...preset(g, w, TIGHT), press: know(g, w, TIGHT).crack.lo * .9 })), Infinity); assert.equal(pays(5, .97, good), Infinity);
});

// ---- Waste water ----
const byFault = land.slice().sort((a, b) => faultAt(W, b) - faultAt(W, a)), dry = near => near ? land.filter(i => faultAt(W, i) < 300) : byFault.slice(0, 60);
function pumpDown(i, volume, { harsh = 'fair', days = 730, seed = 1, set, era = 2030 } = {}) {
  ready(clear[0]); g0.wells = []; g0.harsh = harsh; g0.day = 0; g0.nodes = [{ id: 1, key: 'office', i: W.start }, ...[i].flat().map((i, k) => ({ id: 50 + k, key: 'inject', i }))]; g0.month = { in: {}, out: {} }; g0.news = []; g0.year = era; const r = rng(seed), all = [], n = [i].flat().length; set?.(g0);
  for (let d = 0; d < days; d++) { g0.day++; g0.flow = { nodes: Object.fromEntries([i].flat().map((_, k) => ['n' + (50 + k), { put: volume / n }])) }; const was = g0.shakes.at(-1); waste.day(g0, r); for (const s of g0.shakes.slice(g0.shakes.indexOf(was) + 1)) all.push(s); }
  g0.harsh = 'fair'; return { all, out: g0.month.out, bad: all.find(s => s.size >= 3.4) };
}
test('more water near a fault means more and larger tremors; little water or a far fault means none', () => {
  const near = dry(true)[3], away = dry(false)[3], a = pumpDown(near, 200).all, b = pumpDown(near, 1500).all, c = pumpDown(near, 9000).all, top = l => Math.max(0, ...l.map(s => s.size)); assert.equal(a.length, 0); assert.ok(b.length > 2 && c.length > b.length * 1.4 && top(c) > top(b), `${b.length} ${c.length}`); assert.ok(pumpDown(away, 1500).all.length === 0); assert.ok(pumpDown(away, 9000).all.length < c.length / 2); assert.ok(g0.shakes.length <= 20);
});
test('on fair, harmless shakes and time to act come before harm; gentle never harms', () => {
  let hurt = 0; for (let s = 1; s < 9; s++) { const o = pumpDown(dry(true)[s * 3], 11000, { seed: s, era: 1965 }); assert.ok(o.all[0].size <= 2.2); if (o.bad) { hurt++; assert.ok(o.bad.day - o.all[0].day >= 60); assert.ok(o.all.filter(q => q.day < o.bad.day).length >= 4); assert.ok(o.out.Damages > 0); } assert.equal(pumpDown(dry(true)[s * 3], 11000, { seed: s, harsh: 'gentle' }).out.Damages, undefined); } assert.ok(hurt > 0);
});
test('the regulator steps in, but only from the 1970s', () => { const i = dry(true)[6]; pumpDown(i, 9000); assert.ok(g0.waste.at[50].limit != null || g0.news.some(n => /regulator/.test(n.title))); pumpDown(i, 9000, { era: 1960 }); assert.ok(!g0.news.some(n => /regulator/i.test(n.title + n.text))); });
test('spreading the water, holding back or keeping it for the next frack all calm the ground', () => {
  const i = dry(true)[4], far1 = dry(false).filter(j => far(i, j) > 40), all = pumpDown(i, 5000).all.length; assert.ok(pumpDown([i, far1[0]], 5000, { set: g => waste.setMax(g, 50, 500) }).all.length < all / 3);
  assert.ok(pumpDown(i, 5000, { set: g => waste.setMax(g, 50, 500) }).all.length < all / 3); const k = pumpDown(i, 3000, { days: 40, set: g => waste.buyPond(g) }); assert.equal(k.all.length, 0); assert.ok(g0.waste.stock > 1e5 && g0.waste.stock <= WASTE.hold);
  const kept = g0.waste.stock, w = ready(clear[2]), p = preset(g0, w, TIGHT), full = completeCost(g0, w, TIGHT, 'frac', p); g0.waste.stock = kept; assert.ok(completeCost(g0, w, TIGHT, 'frac', p) < full - 2e5); run(w, p); assert.ok(g0.waste.stock < kept);
});
