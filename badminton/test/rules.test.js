const test = require('node:test'), assert = require('node:assert/strict'), BM = require('./load.js');

test('scoring: first to 11, two clear, 15 at the most', () => {
  assert.ok(BM.hasWon(11, 9)); assert.ok(!BM.hasWon(11, 10)); assert.ok(BM.hasWon(12, 10)); assert.ok(!BM.hasWon(14, 13)); assert.ok(BM.hasWon(15, 14)); assert.ok(!BM.hasWon(10, 0));
});

test('lines are in, and a serve has to reach the right box', () => {
  assert.ok(BM.isIn(2.59, -6.7, 1)); assert.ok(!BM.isIn(2.7, -5, 1)); assert.ok(!BM.isIn(0, -6.8, 1)); assert.ok(!BM.isIn(0, 2, 1), 'your own half');
  assert.ok(BM.isIn(-1, -3, 1, -1)); assert.ok(!BM.isIn(1, -3, 1, -1), 'wrong box'); assert.ok(!BM.isIn(-1, -1.5, 1, -1), 'short');
});

test('players serve from the right on even scores and the left on odd ones', () => {
  assert.equal(BM.serveX(1, 0), 1); assert.equal(BM.serveX(1, 3), -1); assert.equal(BM.serveX(-1, 0), -1); // the far player's right is our left
});

test('shots land where they were aimed and clear the net', () => {
  for (const y of [0.4, 1.2, 2.3, 2.9]) for (const z of [0.6, 3, 6]) for (const x of [-2.3, 0, 2.3]) for (const depth of [1, 3.5, 6.3]) {
    const from = { x, y, z }, to = { x: -x * 0.9, z: -depth };
    for (const v of [BM.attack(from, to, 60, 0.08), BM.loft(from, to, 50)]) {
      const f = BM.fly(from, v); assert.equal(f.net, '', `net from ${y} m up, ${z} m back, to ${depth}`); assert.ok(Math.hypot(f.end.x - to.x, f.end.z - to.z) < 0.15, `${f.end.x},${f.end.z} for ${to.x},${to.z}`);
    }
  }
});

test('a smash from higher up is faster, and a shuttle slows like a real one', () => {
  const smash = y => { const f = BM.fly({ x: 0, y, z: 4 }, BM.attack({ x: 0, y, z: 4 }, { x: 0, z: -4 }, 65, 0.07)); return f.pts.length; };
  assert.ok(smash(3) < smash(2.2)); const clear = BM.fly({ x: 0, y: 2.3, z: 6 }, BM.loft({ x: 0, y: 2.3, z: 6 }, { x: 0, z: -6 }, 47)), time = clear.pts.length * BM.STEP; assert.ok(time > 1.8 && time < 3.2, `a clear takes ${time} s`);
});
