const test = require('node:test'), assert = require('node:assert/strict'), BM = require('./load.js');
const run = (m, seconds, until = () => false) => { for (let i = 0; i < seconds / BM.STEP && !until(); i++) m.tick(BM.STEP); };
const fed = (opts = {}) => { // a match with a high shuttle on its way to you
  const m = new BM.Match({ seed: 1, ...opts }), from = { x: 0, y: 1, z: -4 }; m.state = 'rally'; m.hits = 3; m.launch(m.players[1], from, BM.loft(from, { x: 1, z: 5 }, 60), 'lift', 1, ''); m.events.length = 0; return m;
};

const swipeAt = (early, way, lean, opts) => { // run to the ring, then swipe that long before it closes
  const m = fed(opts), you = m.players[0]; m.move(you, m.mark.x, m.mark.z); run(m, 5, () => m.time >= m.mark.at - early); assert.ok(m.swing(you, way, lean)); run(m, 1, () => m.shuttle.last === 0); return m.events.find(e => e.type === 'hit' && e.who === 0) || m;
};

test('any swipe serves into the right box, and only on your serve', () => {
  const theirs = new BM.Match({ seed: 1, server: 1 }); assert.ok(!theirs.swing(theirs.players[0], 'up'));
  for (const way of ['up', 'down', 'side']) for (const score of [[0, 0], [1, 0]]) for (let seed = 0; seed < 12; seed++) { const m = new BM.Match({ seed, score }); assert.ok(m.swing(m.players[0], way)); assert.equal(m.shuttle.last, 0); const { end, net } = m.shuttle.path; assert.ok(!net && BM.isIn(end.x, end.z, 1, m.box), `${way} ${end.x},${end.z}`); }
});

test('a swipe as the ring closes hits, with nothing to aim', () => {
  for (let seed = 0; seed < 20; seed++) { const e = swipeAt(0, 'side', 0, { seed }); assert.equal(e.word, 'Perfect'); assert.ok(Math.abs(e.to.x) < 2.59 && e.to.z < 0 && e.to.z > -6.7, `${e.to.x},${e.to.z}`); }
});

test('the shot goes into the open court, or to the side the swipe leaned', () => {
  for (const x of [-1.5, 1.5]) { const m = fed(), you = m.players[0]; m.players[1].x = x; assert.equal(Math.sign(m.place(you, 'side', 0).x), -Math.sign(x)); for (const lean of [-1, 1]) assert.equal(Math.sign(m.place(you, 'side', lean).x), lean); }
});

test('swiping up smashes, just before the ring closes or right as it does; down is a drop', () => {
  for (const early of [0.35, 0.25, 0.12, 0]) { const e = swipeAt(early, 'up', 0); assert.equal(e.kind, 'smash', `${early} s before`); assert.ok(e.kmh > 100, `${e.kmh} km/h`); }
  assert.ok(swipeAt(0.28, 'up', 0).y > 2.4, 'jumps to meet it'); const drop = swipeAt(0, 'down', 0); assert.ok(drop.kind === 'drop' && drop.to.z > -2.6);
});

test('a little early waits for the shuttle; far too early misses', () => {
  assert.equal(swipeAt(0.3, 'side', 0).kind !== undefined, true);
  const m = fed(), you = m.players[0]; m.move(you, m.mark.x, m.mark.z); run(m, 0.2); m.swing(you, 'side'); run(m, 0.8); assert.ok(m.events.some(e => e.type === 'miss' && e.who === 0));
});

test('after a shot you run back to the middle, at every level, unless you tap elsewhere', () => {
  const hit = level => { const m = fed({ level }), you = m.players[0]; m.brain.tick = () => {}; m.move(you, m.mark.x, m.mark.z); run(m, 5, () => m.time >= m.mark.at); m.swing(you, 'side'); run(m, 1, () => m.shuttle.last === 0); assert.ok(Math.hypot(you.x, you.z - 3.5) > 1, 'starts away from it'); return m; };
  for (const level of [0, 0.5, 1]) { const m = hit(level), you = m.players[0]; run(m, 1.2); assert.equal(m.state, 'rally'); assert.ok(Math.hypot(you.x, you.z - 3.5) < 0.15, `level ${level}: ${you.x},${you.z}`); }
  const m = hit(0.5), you = m.players[0]; run(m, 0.3); m.move(you, -1.8, 5.5); run(m, 1.2); assert.equal(m.state, 'rally'); assert.ok(Math.hypot(you.x + 1.8, you.z - 5.5) < 0.15, `stays where you tapped: ${you.x},${you.z}`);
});

test('swipes are told apart by direction', () => {
  globalThis.document = undefined; require('../js/touch.js');
  assert.deepEqual(BM.swipeWay(0, -40), { way: 'up', lean: 0 }); assert.deepEqual(BM.swipeWay(25, -40), { way: 'up', lean: 1 }); assert.deepEqual(BM.swipeWay(-40, 5), { way: 'side', lean: -1 }); assert.deepEqual(BM.swipeWay(3, 40), { way: 'down', lean: 0 });
});

test('the ring says when a shot is going out', () => {
  const m = new BM.Match({ seed: 1 }), from = { x: 0, y: 1, z: -4 }; m.state = 'rally'; m.hits = 3; m.launch(m.players[1], from, BM.loft(from, { x: 0, z: 7.4 }, 60), 'lift', 1, ''); assert.ok(m.mark.out); run(m, 5, () => m.state === 'point'); assert.deepEqual(m.score, [1, 0]);
});

test('whole matches finish with a proper score, the winner of a rally serves, and nobody crosses the net', () => {
  for (let i = 0; i < 8; i++) {
    const ids = Object.keys(BM.ANIMALS), m = new BM.Match({ you: ids[i], foe: ids[7 - i], level: i / 7, seed: i }), bot = BM.thumb(m); let server = 0;
    while (m.state !== 'over' && m.time < 3000) { bot(); m.tick(BM.STEP); for (const p of m.players) assert.ok(p.side * p.z > 0.4 && p.y >= 0 && Number.isFinite(p.x)); for (const e of m.events.splice(0)) { if (e.type === 'point') { assert.equal(m.server, e.who); server++; } } }
    assert.equal(m.state, 'over'); assert.equal(server, m.score[0] + m.score[1]); assert.ok(BM.hasWon(...(m.winner ? [m.score[1], m.score[0]] : m.score)));
  }
});

test('a saved match carries on with its score, server and statistics', () => {
  const m = BM.play({ level: 0.3, seed: 4 }, {}, 60), was = JSON.parse(JSON.stringify(m.save())), n = new BM.Match(was); assert.deepEqual(n.score, m.score); assert.equal(n.server, m.server); assert.deepEqual(n.stats, m.stats); assert.equal(n.state, 'serve');
});
