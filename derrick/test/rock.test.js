import test from 'node:test';
import assert from 'node:assert/strict';
import { ground, reading, SIZES, fluidAt, rockAt, ROCK, WIDE, inPocket, topOf } from '../js/ground.js';
import * as B from '../js/bit.js';
import { slotX } from '../js/company.js';

const lot = (seed, size = 'small', oil = true, scan = 2) => ({ seed, size, oil, scan, like: 1e5 });
const best = (p, rig) => { const e = reading(p, p.scan), side = B.RIGS[rig].turn + e.half * .6; let s = 0, b = 1e9; for (let k = 0; k < 8; k++) for (const o of [-side, side]) { const v = Math.abs(e.x + o - slotX(k)); if (v < b) { b = v; s = k; } } return slotX(s); };

test('the same land is always the same, and oil lies where its size says', () => {
  for (const size of Object.keys(SIZES)) for (let s = 1; s < 25; s++) {
    const p = lot(s * 13, size), G = ground(p), S = SIZES[size]; assert.equal(G, ground({ ...p })); assert.ok(G.main.y >= S.deep[0] && G.main.y <= S.deep[1]); assert.ok(G.bbl >= S.bbl[0] && G.bbl <= S.bbl[1]); assert.ok(G.main.x - G.main.half > 0 && G.main.x + G.main.half < WIDE); assert.ok(G.cells.length > 20);
    for (const [x, y] of G.cells) assert.ok(inPocket(G.main, x, y, 8)); assert.ok(G.layers.at(-1).top < G.deep); for (let k = 1; k < G.layers.length; k++) assert.notEqual(G.layers[k].kind, G.layers[k - 1].kind); assert.ok(ROCK[rockAt(G, 300, 400)]); for (let k = 1; k < G.layers.length; k++) assert.ok(topOf(G, k, 200) < topOf(G, k + 1, 200));
  }
});
test('dry land has a pocket too, but only water in it', () => { const G = ground(lot(9, 'medium', false)); assert.equal(G.main.fluid, 'water'); assert.equal(G.bbl, 0); assert.ok(G.pockets.every(p => p.fluid !== 'oil')); });
test('better scans are surer and nearer the truth', () => {
  const off = [0, 0, 0, 0], sure = [0, 0, 0, 0]; for (let s = 1; s <= 300; s++) for (const l of [1, 2, 3]) { const p = lot(s * 7, 'medium', s % 2 === 0, l), r = reading(p, l), G = ground(p); off[l] += Math.abs(r.x - G.main.x); sure[l] += Math.abs(r.chance - (p.oil ? 1 : 0)); assert.ok(r.lo < r.hi && r.chance > 0 && r.chance < 1); }
  assert.ok(off[1] > off[2] && off[2] > off[3]); assert.ok(sure[1] > sure[2] && sure[2] > sure[3]);
});
test('a chance of oil means what it says', () => { const bin = {}; for (let s = 1; s <= 4000; s++) { const p = lot(s * 3 + 1, 'small', (s * 7919) % 100 < 55, 2), r = reading(p, 2), b = bin[r.chance.toFixed(3)] ||= [0, 0, r.chance]; b[0]++; if (p.oil) b[1]++; } for (const [n, oil, c] of Object.values(bin)) if (n > 200) assert.ok(Math.abs(oil / n - c) < .08, `${c} but ${oil / n}`); });

test('the bit moves only while you hold, and cools when you let go', () => {
  const p = lot(5), d = B.start(p, 500, 1); B.step(p, d, [600, 400], false, .1); assert.equal(d.len, 0); for (let k = 0; k < 40; k++) B.step(p, d, [500, 400], true, .05); assert.ok(d.y > 30); const y = d.y; d.heat = .5; B.step(p, d, [500, 400], false, .2); assert.equal(d.y, y); assert.ok(d.heat < .5);
});
test('it never bends tighter than the rig allows, and better rigs bend tighter', () => {
  const turn = rig => { const p = lot(5), d = B.start(p, 300, rig); for (let k = 0; k < 3000 && d.x < 420; k++) { const a = d.a, l = d.len; B.step(p, d, [1500, d.y], true, .05); if (d.ask) B.answer(p, d, Object.keys(B.TROUBLE[d.ask].picks)[0], () => .9); assert.ok(Math.abs(d.a - a) <= (d.len - l) / B.RIGS[rig].turn + 1e-9); if (d.full || d.edge) break; } return d.y; };
  const y = [1, 2, 3, 4, 5].map(turn); for (let k = 1; k < 5; k++) assert.ok(y[k] < y[k - 1]);
});
test('pipe runs out, and pulling back gives it back', () => { const p = lot(8, 'giant'), d = B.start(p, 800, 1); for (let k = 0; k < 9000 && !d.full; k++) { B.step(p, d, [800, 5000], true, .05); if (d.ask) B.answer(p, d, Object.keys(B.TROUBLE[d.ask].picks)[0]); } assert.ok(d.full); assert.ok(d.len <= B.RIGS[1].max + .001); const l = d.len; B.back(d, 100); assert.ok(d.len < l - 90 && !d.full); });
test('hard rock costs more, goes slower and burns out a bit that never rests', () => {
  const p = lot(5), G = ground(p), l = G.lumps[0]; const go = (x, y) => { const d = B.start(p, x, 1); d.x = x; d.y = y; d.len = 10; B.step(p, d, [x, y + 90], true, .05); return d; }, h = go(l.x, l.y), s = go(5 + 700, 20); assert.equal(h.now, 'granite'); assert.ok(h.len < s.len); assert.ok((h.cost - B.SETUP) / (h.len - 10) > (s.cost - B.SETUP) / (s.len - 10)); assert.ok(h.heat > 0);
  const d = B.start(p, 700, 1); d.x = l.x; d.y = l.y; for (let k = 0; k < 400 && !d.ask; k++) { d.x = l.x; d.y = l.y; B.step(p, d, null, true, .05); } assert.equal(d.ask, 'burnt'); B.answer(p, d, 'swap'); assert.equal(d.ask, null); assert.ok(d.cost > 21e3);
});
test('gas stops the drill until you choose, and each choice does what it says', () => {
  let n = 0; for (let s = 1; s < 60 && n < 12; s++) { const p = lot(s * 11, 'medium'), G = ground(p), gas = G.pockets.find(q => q.fluid === 'gas'); if (!gas) continue; n++; const at = () => { const d = B.start(p, gas.x, 2); for (let y = 0; y < gas.y - 40; y += 6) d.path.push([gas.x, y]); d.x = gas.x; d.y = gas.y - 40; d.len = gas.y - 40; for (let k = 0; k < 900 && !d.ask; k++) B.step(p, d, [gas.x, 5000], true, .05); return d; };
    let d = at(); if (d.ask !== 'gas') continue; const y = d.y; B.step(p, d, [gas.x, 5000], true, .1); assert.equal(d.y, y); const c = d.cost; B.answer(p, d, 'mud'); assert.equal(d.cost - c, 38e3); B.step(p, d, [gas.x, 5000], true, .1); assert.equal(d.ask, null); d = at(); B.answer(p, d, 'back'); assert.ok(d.y < y - 60); d = at(); assert.ok(B.answer(p, d, 'risk', () => .1).blew); assert.ok(d.cost > c + 1e5); d = at(); assert.ok(!B.answer(p, d, 'risk', () => .9).blew); }
  assert.ok(n >= 5);
});
test('the mud shows more oil the nearer you are, and none on dry land', () => { const p = lot(21), G = ground(p), m = G.main, T = y => B.trace(p, { x: m.x, y }); assert.equal(T(m.y), 1); assert.ok(T(m.y - 100) > T(m.y - 250) && T(m.y - 250) > T(m.y - 400)); assert.equal(B.trace(lot(21, 'small', false), { x: 800, y: 500 }), 0); });
test('only metres inside the oil count, also after pulling back', () => { const p = lot(33, 'medium', true, 3), d = B.start(p, best(p, 2), 2); B.crew(p, d, reading(p, 3), () => true); assert.ok(d.contact > 80); const was = d.contact; B.recount(p, d); assert.ok(Math.abs(d.contact - was) < 14); B.back(d, 5000); B.recount(p, d); assert.equal(d.contact, 0); });
test('no money, no drilling', () => { const p = lot(5), d = B.start(p, 500, 1); B.step(p, d, [500, 900], true, .1, () => false); assert.equal(d.len, 0); assert.ok(d.broke); });
test('the crew finds the oil more often with a better scan', () => { const hit = scan => { let n = 0; for (let s = 1; s <= 40; s++) { const p = lot(s * 77, 'small', true, scan), d = B.start(p, best(p, 1), 1); B.crew(p, d, reading(p, scan), () => true); if (d.contact >= 8) n++; } return n / 40; }, a = hit(1), b = hit(2), c = hit(3); assert.ok(a <= b && b <= c); assert.ok(b > .75 && c > .92, `${a} ${b} ${c}`); });
test('steering well beats drilling straight down', () => { let up = 0, along = 0; for (let s = 1; s <= 20; s++) { const p = lot(s * 31, 'small', true, 3), m = ground(p).main, d = B.start(p, m.x, 1); for (let k = 0; k < 4000 && d.y < m.y + 60 && !d.full; k++) { B.step(p, d, [m.x, 5000], true, .05); if (d.ask) B.answer(p, d, Object.keys(B.TROUBLE[d.ask].picks)[0]); } up += d.contact; const e = B.start(p, best(p, 1), 1); B.crew(p, e, reading(p, 3), () => true); along += e.contact; } assert.ok(along > up * 2.5); });
