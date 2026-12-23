// Greens with slopes: how steep they are, that balls still stop and drop, and that it can be undone and saved.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
const club = (n, biome) => { GT.R = GT.rng(5); GT.newGame({ biome: biome || 'park', seed: 7 }); const W = GT.W; GT.S.money = 3e6; W.own.fill(1); for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); return W; };
const steep = (W, h) => { let s = 0, n = 0; for (const i of GT.greenOf(W, h)) { s += Math.hypot(...GT.slopeAt(W, i % N + 0.5, (i / N | 0) + 0.5)); n++; } return s / n; };

test('new greens are gentle, and each step of the slider is steeper', () => {
  const W = club(9); for (const h of W.holes) assert.equal(h.slope, 1); const mean = v => { let s = 0; for (const h of W.holes) { assert.ok(GT.setSlope(h, v).ok); assert.equal(GT.slopeOf(h), v); s += steep(W, h); } return s / 9; }, L = [0, 1, 2, 3].map(mean); console.log('steepness', L.map(v => v.toFixed(3)).join(' ')); assert.ok(L[0] < 0.01 && L[1] > 0.015 && L[1] < 0.05 && L[2] > L[1] * 1.4 && L[3] > L[2] * 1.4 && L[3] < 0.16, L.join());
});

test('a putt bends, and is harder the wilder the green', () => {
  const W = club(9), putts = (skill, v) => { let n = 0, k = 0; for (const h of W.holes) { GT.setSlope(h, v); for (let r = 0; r < 40; r++) { n += GT.playOut(W, { skill, reach: GT.reachOf(skill), tees: 'mid' }, h, { x: 0, y: 0 }, GT.rng(r * 7 + h.id), 14).putts; k++; } } return n / k; };
  const weak = [0, 1, 3].map(v => putts(0.2, v)), good = [0, 1, 3].map(v => putts(0.9, v)); console.log('putts', weak.map(v => v.toFixed(2)).join(' '), '|', good.map(v => v.toFixed(2)).join(' ')); assert.ok(weak[2] > weak[0] + 0.15, weak.join()); assert.ok(weak[1] < weak[0] + 0.35, weak.join()); assert.ok(good[2] - good[0] < weak[2] - weak[0] + 0.1); assert.ok(weak[2] < 4.5, weak.join());
});

test('it costs money, can be undone, is saved, and leaves water and buildings alone', () => {
  const W = club(4), h = W.holes[1], was = W.h.slice(), cash = GT.S.money; assert.ok(GT.setSlope(h, 3).ok); assert.ok(GT.S.money < cash); assert.notDeepEqual(W.h, was); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.equal(S.sites[0].holes[1].slope, 3); GT.undo(); assert.equal(h.slope, 1); assert.deepEqual(W.h, was); assert.equal(GT.setSlope(h, 1).cost, 0);
  GT.S.money = 0; assert.ok(!GT.setSlope(h, 2).ok); assert.equal(h.slope, 1);
  const C = club(3), i = [...GT.greenOf(C, C.holes[0])][0] - 1; C.s[i] = SURF.WATER; const y = i / N | 0, x = i % N, V = N + 1, k = y * V + x + 1, at = C.h[k]; GT.setSlope(C.holes[0], 3); assert.equal(C.h[k], at);
});

test('the flag is kept off the steepest places', () => {
  const W = club(9); W.stars = 4; for (const h of W.holes) { GT.setSlope(h, 3); const L = [...GT.greenOf(W, h)].map(i => ({ x: i % N + 0.5, y: (i / N | 0) + 0.5 })), some = L.some(p => Math.hypot(...GT.slopeAt(W, p.x, p.y)) < 0.1); for (let d = 1; d < 6; d++) { GT.S.day = d; const p = GT.pickFlag(W, h, L); if (some) assert.ok(Math.hypot(...GT.slopeAt(W, p.x, p.y)) < 0.1); } }
});
