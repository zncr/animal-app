// Getting round: the average wait at each hole, and paths between holes.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF, N } = GT;
function club(n, biome, seed) { GT.R = GT.rng(5); GT.newGame({ biome: biome || 'park', seed: seed || 7 }); const W = GT.W; W.own.fill(1); GT.S.money = 1e6; for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); W.stars = 3; W.rep = 60; return W; }
const day = () => { const d = GT.S.day; while (GT.S.day === d) GT.step(); };

test('every walk gets a path, it goes only where a path may, and a second look finds nothing left to do', () => {
  for (const b of ['park', 'links', 'desert', 'mountain']) {
    const W = club(6, b), was = W.s.slice(), q = GT.pathsLeft(W), cash = GT.S.money; assert.strictEqual(GT.walks(W).length, 7); assert.ok(q.n > 0 && q.cost > 0, b);
    const r = GT.layPaths(); assert.ok(r.ok, r.why); assert.strictEqual(cash - GT.S.money, q.cost, `${b}: the price that was named`); assert.strictEqual(GT.pathsLeft(W).n, 0, b); assert.ok(GT.walks(W).every(w => w.joined || w.none));
    for (let i = 0; i < N * N; i++) if (W.s[i] !== was[i]) { assert.strictEqual(W.s[i], SURF.PATH); assert.ok(![SURF.GREEN, SURF.TEE, SURF.FAIRWAY, SURF.SAND].includes(was[i]), `${b}: paved over the hole`); assert.ok(!W.b[i]); }
    assert.ok(GT.undo()); assert.deepStrictEqual(W.s, was); assert.strictEqual(GT.S.money, cash);
  }
});

test('one path at a time, and none without the money', () => {
  const W = club(5), q = GT.walks(W).find(w => w.from && w.to && w.cells.length); GT.S.money = 1; assert.ok(!GT.layPaths(q.key).ok); GT.S.money = 1e5; const n = GT.pathsLeft(W).n; assert.ok(GT.layPaths(q.key).ok); assert.ok(GT.walks(W).find(w => w.key === q.key).joined); assert.ok(GT.pathsLeft(W).n < n); assert.ok(!GT.layPaths(q.key).ok);
});

test('land that is not owned is left alone', () => {
  const W = club(3); W.own.fill(0); W.rev++; const L = GT.walks(W); assert.ok(L.every(q => q.none && !q.cells.length)); assert.ok(!GT.layPaths().ok);
});

test('waits are counted for real play, and a crowded course waits longer than a quiet one', () => {
  const run = fee => { const W = club(3); W.fee = W.feeEnd = fee; for (let k = 0; k < 4; k++) day(); const L = W.holes.map(GT.waitAt); return L; };
  const busy = run(8), quiet = run(90); assert.ok(busy.every(v => v !== null && v >= 0 && v < 400), busy.join()); const sum = L => L.reduce((a, v) => a + (v || 0), 0); assert.ok(sum(busy) > sum(quiet), `${busy} and ${quiet}`); assert.strictEqual(GT.waitText(null), 'Not known yet');
});

test('the average follows recent days, and is kept in a save', () => {
  const W = club(2), h = W.holes[0], grp = { kind: 'visitor', h }; assert.strictEqual(GT.waitAt(h), null); for (let k = 0; k < 10; k++) { GT.heldUp(grp, 8); GT.waitOver(grp, h); } assert.strictEqual(Math.round(GT.waitAt(h)), 40); GT.heldUp({ kind: 'pro', h }, 500); assert.strictEqual(Math.round(GT.waitAt(h)), 40);
  for (let d = 0; d < 6; d++) GT.emit('dayStart', GT.S.day); for (let k = 0; k < 10; k++) GT.waitOver(grp, h); assert.ok(GT.waitAt(h) < 5);
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); const w = S.sites[0].holes[0].waits; assert.ok(Math.abs(w.n - h.waits.n) < 0.01 && Math.abs(w.s - h.waits.s) < 0.01); for (const bad of [null, 3, {}, { n: -1, s: 2 }, { n: 'x', s: 1 }]) assert.strictEqual(GT.goodWaits(bad), null);
});

test('hungry people go out of their way for food, more so the hungrier they are, and a snack bar on the way round is used', () => {
  assert.strictEqual(GT.wouldGo('food', 20), 0); for (let v = 31; v < 99; v++) assert.ok(GT.wouldGo('drink', v) >= GT.wouldGo('drink', v - 1)); assert.ok(GT.wouldGo('food', 90) > 25);
  const W = club(6), p = W.holes[1].pin; let spot = null, bd = 99; for (let y = 0; y < N - 2; y++) for (let x = 0; x < N - 2; x++) { const d = GT.dist(x, y, p.x, p.y); if (d > 3 && d < bd && !GT.canBuild(W, 'snack', x, y, 0)) { bd = d; spot = [x, y]; } }
  assert.ok(GT.build('snack', spot[0], spot[1], 0).ok); const b = W.builds.find(q => q.type === 'snack'); assert.ok(GT.handy(W, b).off < 20 && GT.handyText(W, b)); let came = 0; GT.on('leave', () => came++); for (let k = 0; k < 3; k++) day();
  assert.ok(b.cash / GT.stat(b, 'take') > came * 0.45, `${Math.round(b.cash / GT.stat(b, 'take'))} of ${came} ate there, ${GT.handyText(W, b)}`);
});
