import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';

import { RES, blockOf } from '../js/geology.js';
import { canDrill, drillDay, guess, startWell } from '../js/drill.js';
import { stiff, thought, knowsRock, siteAt, ease, creep, dropAt, pipeSums, buildDays } from '../js/engineer.js';
import { trip, place, SHIPS } from '../js/seas.js';
import { setUp, doAll, sellTo, doLink, verdict, bestSpots } from '../js/helper.js';
import { flowDay } from '../js/flow.js';
import { site } from './site.js';
const g0 = G.newGame({ seed: 1 }), W = g0.world, land = [...W.height.keys()].filter(i => W.height[i] > 5 && i % 97 === 0);
const hole = (g, i, k = RES[0], rig = 'rotary') => { const p = { i, k, rig, mud: 'mid', casing: 'full', side: 0 }; if (canDrill(g, p)) return null; const e = guess(g, p), w = startWell(g, p); let d = 0; while (w.state === 'drilling' && d++ < 900) drillDay(g, w, () => .999); return { e, w, d }; };
test('drilling takes about as long as the crew says, and every hour is accounted for', () => {
  const g = G.newGame({ seed: 1 }); g.cash = 1e12; let real = 0, said = 0, n = 0; for (const i of land.slice(0, 40)) { const o = hole(g, i, RES[n % 2]); if (!o) continue; n++; real += o.d; said += o.e.days; assert.ok(o.d > o.e.days * .6 && o.d < o.e.days * 1.7, `${o.d} against ${o.e.days}`); const h = Object.values(o.w.clock).reduce((a, b) => a + b, 0) / 24; assert.ok(Math.abs(h - o.d) <= 1.01, `${h} hours-days of ${o.d}`); }
  assert.ok(n > 20 && Math.abs(real / said - 1) < .15, `${real} ${said}`);
});
test('tough rock drills slower than soft rock', () => { const s = [...land].sort((a, b) => stiff(W, a) - stiff(W, b)), run = l => { const g = G.newGame({ seed: 1 }); g.cash = 1e12; let h = 0; for (const i of l) { const o = hole(g, i); h += o ? o.w.clock.bit / o.w.depth : 0; } return h; }; assert.ok(run(s.slice(-6)) > run(s.slice(0, 6)) * 1.3); });
test('hardness is only a guess until scanned', () => { const g = G.newGame({ seed: 1 }), i = land.find(i => Math.abs(stiff(g.world, i) - thought(g, i)) > .15); assert.equal(knowsRock(g, i), false); g.cash = 1e9; G.survey(g, 's2d', i, 'x'); for (let d = 0; d < 16; d++) G.tick(g); assert.ok(knowsRock(g, i)); assert.equal(thought(g, i), stiff(g.world, i)); });
test('steep, wet and frozen ground needs more work first', () => { const c = land.map(i => siteAt(g0, i).days); assert.ok(Math.min(...c) >= 3 && Math.max(...c) > 8); for (const i of land) { const e = ease(g0, i); assert.ok(e.score >= 0 && e.score <= 1 && e.word); } });
test('oil far away takes far longer, and most of the pressure is lost beside the hole', () => { assert.ok(Math.abs(creep(100, 20, .2, 500) / creep(10, 20, .2, 500) - 100) < 1e-6); assert.ok(dropAt(3) > .5); assert.equal(dropAt(300), 0); assert.ok(Math.abs(dropAt(.1) - 1) < 1e-9); });
test('twice the flow rubs four times as hard', () => { const p = { size: 'p6', kind: 'oil', km: 5, path: [land[0], land[1]] }; assert.ok(Math.abs(pipeSums(W, p, 4000).rub / pipeSums(W, p, 2000).rub - 4) < 1e-6); });
test('buildings take time and do nothing until they are ready', () => {
  const g = G.newGame({ seed: 5 }); g.cash = 1e9; const i = g.world.start; let c = -1; for (const o of land) { G.lease(g, blockOf(o)); if (!G.canBuild(g, 'tank', o)) { c = o; break; } } assert.equal(G.build(g, 'tank', c), null); const n = g.nodes.at(-1); assert.equal(n.ready, g.day + buildDays(g, 'tank', c)); assert.ok(n.ready > g.day + 5); while (g.day < n.ready) G.tick(g); assert.ok(g.news.some(x => x.title === 'Tank battery is ready')); assert.ok(i);
});
test('one button builds all a well needs, and then its oil is sold', () => {
  const { g, W: id } = site(5), w = g.wells.find(o => 'w' + o.id === id); g.pipes = []; g.nodes = g.nodes.filter(n => n.key === 'office'); const p = setUp(g, w); assert.ok(!p.no, p.no); assert.ok(p.steps.length >= 4); const had = g.cash; assert.equal(doAll(g, p), null); assert.ok(Math.abs(had - g.cash - p.cost) < p.cost * .05); g.quick = true; flowDay(g, false); for (let d = 0; d < 3; d++) G.tick(g); assert.ok(g.flow.sold.oil > 50); assert.equal(setUp(g, w), null);
  const sep = g.nodes.find(n => n.key === 'sep'), L = sellTo(g, 'n' + sep.id), gas = L.find(o => o.kind === 'gas'); if (gas) { const c = g.cash; assert.equal(doLink(g, gas), null); assert.ok(g.cash < c); G.tick(g); assert.ok(g.flow.sold.gas > 10); }
});
test('advice uses only what is known', () => { const g = G.newGame({ seed: 2 }); g.cash = 1e9; assert.deepEqual(bestSpots(g), []); const i = g.world.start; assert.equal(verdict(g, i).tone, 'none'); G.survey(g, 's2d', i, 'x'); for (let d = 0; d < 16; d++) G.tick(g); assert.notEqual(verdict(g, i).word, 'Nobody knows yet'); for (const s of bestSpots(g)) assert.ok(s.chance >= .2 && g.owner[blockOf(s.i)] < 2); });
test('faster ships burn far more fuel, and a ship loads, sails, unloads and comes home', () => {
  const g = G.newGame({ seed: 5 }), a = trip(g, 'tamaro', 'large', 'oil', SHIPS.large.hold, 'slow'), b = trip(g, 'tamaro', 'large', 'oil', SHIPS.large.hold, 'fast'); assert.ok(b.burn > a.burn * 2.5); assert.ok(b.days < a.days);
  g.nodes.push({ id: 999, key: 'port', i: g.world.start, store: { oil: 5e5 } }); g.cash = 1e9; return import('../js/seas.js').then(S => { assert.equal(S.send(g, 'vesland', 'medium', 'oil'), null); const seen = new Set(); let far = 0; for (let d = 0; d < 40; d++) { for (const v of g.seas.ships) { const p = place(g, v); seen.add(p.at); assert.ok(p.f >= far - 1e-9); far = p.f; } for (const v of g.seas.back || []) seen.add(place(g, v).at); G.tick(g); } assert.deepEqual([...seen], ['load', 'sea', 'unload', 'back']); assert.equal(g.seas.back.length, 0); });
});
