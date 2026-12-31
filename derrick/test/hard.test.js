// The harder rules: broken ground, water under the oil, gas above it, mud, drag, and going bankrupt.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/company.js';
import * as B from '../js/bit.js';
import { ground, bandAt, before, rockAt, fluidAt, topOf, toOil } from '../js/ground.js';

const land = (seed, hard, size = 'large') => ({ seed, size, oil: true, like: 1e6, scan: 3, hard, id: 1 });
const broken = [...Array(60).keys()].map(s => land(s + 1, 2)).filter(p => ground(p).fault);

test('old land without a level stays just as it was', () => { for (let s = 1; s < 9; s++) { const { hard, ...p } = land(s, 0), G = ground(p); assert.equal(G.fault, undefined); assert.equal(G.main.water, undefined); assert.ok(G.cells.length > 40); } });
test('fair ground is whole, hard ground is often broken, brutal more often', () => { const n = h => [...Array(80).keys()].filter(s => ground(land(s + 1, h)).fault).length; assert.equal(n(1), 0); assert.ok(n(2) > 35 && n(2) < 65, `${n(2)}`); assert.ok(n(3) > n(2)); });
test('across a fault the rock and the oil jump by the same height', () => {
  assert.ok(broken.length > 20); for (const p of broken) { const G = ground(p), F = G.fault, y = F.y - 300, x = F.x + (y - F.y) * F.lean; assert.equal(before(G, x - 1, y), y); assert.equal(before(G, x + 1, y), y - F.throw); assert.ok(Math.abs(F.throw) > G.main.thick * .7, 'big enough to lose the oil');
    for (const [a, b] of G.cells) assert.equal(bandAt(G, G.main, a, b), 'oil'); const right = G.cells.filter(([a, b]) => before(G, a, b) !== b), left = G.cells.filter(([a, b]) => before(G, a, b) === b); assert.ok(right.length && left.length, 'oil on both sides'); }
});
test('gas lies over oil, and oil over water', () => {
  for (let s = 1; s < 40; s++) { const G = ground(land(s, 1, 'giant')), m = G.main; let last = -1, seen = new Set(); for (let y = m.y - 200; y < m.y + 260; y += 2) { const b = bandAt(G, m, m.x, y); if (!b) continue; seen.add(b); const k = ['gas', 'oil', 'water'].indexOf(b); assert.ok(k >= last); last = k; } assert.ok(seen.has('oil') && seen.has('water') && seen.has('gas'), [...seen].join()); }
});
test('oil is never further than the nearest cell, and 0 inside it', () => { const p = land(4, 2), G = ground(p), [a, b] = G.cells[10]; assert.equal(toOil(G, a, b), 0); assert.ok(toOil(G, a, b - 400) > 250); });

const over = (p, mud) => { const G = ground(p), gas = G.pockets.find(q => q.fluid === 'gas' && q !== G.main && q.y < 950); if (!gas) return null; const d = B.start(p, gas.x, 4); d.mud = mud; for (let k = 0; k < 4000 && !d.ask && d.y < gas.y + gas.thick + 12; k++) { d.heat = 0; B.step(p, d, [gas.x, gas.y + 500], true, .05); } return d; };
test('light mud lets gas in, and medium mud holds it when it is not too deep', () => { let n = 0; for (let s = 1; s < 60; s++) { const p = land(s, 1), d = over(p, 1); if (!d || d.ask !== 'gas') continue; n++; const e = over(p, 2); assert.notEqual(e.ask, 'gas'); } assert.ok(n > 15, `${n}`); assert.equal(B.mudFor(500), 2); assert.equal(B.mudFor(1500), 3); });
test('heavy mud is slower and dearer', () => { const go = mud => { const d = B.start(land(3, 1), 800, 4); d.mud = mud; for (let k = 0; k < 100; k++) B.step(land(3, 1), d, null, true, .05); return [d.len, (d.cost - B.SETUP) / d.len]; }, a = go(1), b = go(3); assert.ok(a[0] > b[0] * 1.3); assert.ok(b[1] > a[1] * 1.2); });
test('a crooked hole runs out of pipe sooner', () => { const p = land(3, 2), d = B.start(p, 800, 1), e = B.start(p, 800, 1); for (let k = 0; k < 300; k++) { B.step(p, d, [d.x + Math.sin(k / 9) * 300, d.y + 60], true, .03); B.step(p, e, [800, e.y + 200], true, .03); d.heat = e.heat = 0; d.ask = e.ask = null; } assert.ok(d.drag > e.drag + 20); assert.ok(B.reach(d) < B.reach(e)); });
test('rock pushes the bit off line on hard, a little less on fair', () => { const off = h => { let s = 0; for (let k = 1; k < 25; k++) { const p = land(k, h), d = B.start(p, 800, 4); for (let n = 0; n < 220; n++) { B.step(p, d, null, true, .05); d.ask = null; d.heat = 0; } s += Math.abs(d.x - 800); } return s / 24; }, a = off(1), b = off(2), c = off(3); assert.ok(a > 2 && b > a * 1.4 && c > b, `${a} ${b} ${c}`); });

test('water in the hole takes the place of oil', () => { const p = { ...land(2, 2), left: null }; assert.equal(C.purity(100, 0), 1); assert.ok(C.purity(100, 50) < .7); assert.ok(C.purity(100, 50) > .5); });
test('each level starts poorer, pays more, and bids against bolder rivals', () => { const [, a, b, c] = C.HARD; for (const k of ['cash', 'saves']) assert.ok(a[k] > b[k] && b[k] > c[k], k); for (const k of ['fight', 'run', 'swing', 'rate', 'breaks']) assert.ok(a[k] < b[k] && b[k] < c[k], k); });
test('on brutal, a company with nothing goes bankrupt, and is told first', () => {
  const g = C.newGame({ seed: 3, hard: 3 }); g.cash = 3e3; g.debt = 5e6; const p = C.forSale(g)[0]; p.owner = 1; g.plots.push(); const kinds = new Set(); let days = 0;
  g.cash = -5e3; for (; days < 400 && !g.bust; days++) { if (!g.inbox.length && g.round.phase) { C.leaveRound(g); C.endRound(g); } while (g.inbox.length && !g.bust) { kinds.add(g.inbox[0].kind); C.reply(g, 'skip'); } if (g.sale) { C.pass(g); C.closeSale(g); } C.tick(g); } assert.ok(g.bust, 'it is over'); assert.ok(kinds.has('warn'), [...kinds].join()); assert.equal(g.saved, 0); assert.ok(days >= 30); assert.equal(C.tick(g), false);
  const h = C.load(C.save(g)); assert.ok(h.bust);
});
test('on hard, the bank helps once and only once', () => { const g = C.newGame({ seed: 3, hard: 2 }); let n = 0; for (let d = 0; d < 1200 && !g.bust; d++) { if (!g.inbox.length && g.round.phase) { C.leaveRound(g); C.endRound(g); } g.cash = Math.min(g.cash, 1e3); g.debt = Math.max(g.debt, 5e6); while (g.inbox.length && !g.bust) { if (g.inbox[0].kind === 'bank') n++; C.reply(g, 'skip'); } if (g.sale) { C.pass(g); C.closeSale(g); } C.tick(g); } assert.equal(n, 1); });
test('a fault seals, so a well empties only its own side', () => {
  let n = 0; for (const q of broken.slice(0, 12)) { const p = { ...q, left: ground(q).cells.map(() => 1) }, G = ground(p), side = ([a, b]) => before(G, a, b) !== b, by = G.cells.filter(c => !side(c)), [x, y] = by.reduce((a, b) => b[0] > a[0] ? b : a); const R = C.reachOf(p, [[x - 60, y], [x - 20, y], [x, y]].filter(c => !side(c))); assert.ok(R.length); for (const [k] of R) assert.equal(side(G.cells[k]), false); if (G.cells.some(c => side(c) && Math.hypot(c[0] - x, (c[1] - y) * 1.3) < 95)) n++; } assert.ok(n > 5, 'there was oil close by on the other side to leave alone');
});
test('a game saved before there were levels still opens and runs as fair', () => {
  const g = C.newGame({ seed: 6 }); delete g.hard; delete g.round; g.plots.forEach((p, k) => { for (const o of ['hard', 'lot', 'sealed', 'tale', 'by']) delete p[o]; p.sale = 30 + k * 18; }); const h = C.load(C.save(g)); assert.equal(C.rules(h).name, 'Fair'); for (let d = 0; d < 200; d++) { while (h.inbox.length) C.reply(h, 'skip'); if (h.sale) { C.pass(h); C.closeSale(h); } C.tick(h); } assert.ok(h.day > 150); assert.ok(Number.isFinite(h.cash));
});
