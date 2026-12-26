const test = require('node:test'), assert = require('node:assert/strict'), BM = require('./load.js');
const run = (m, seconds, until = () => false) => { for (let i = 0; i < seconds / BM.STEP && !until(); i++) m.tick(BM.STEP); };
const fed = (opts = {}) => { // a match with a high shuttle on its way to you
  const m = new BM.Match({ seed: 1, ...opts }), from = { x: 0, y: 1, z: -4 }; m.state = 'rally'; m.hits = 3; m.launch(m.players[1], from, BM.loft(from, { x: 1, z: 5 }, 60), 'lift', 1, ''); m.events.length = 0; return m;
};

test('you serve by tapping the far side, and only on your serve', () => {
  const m = new BM.Match({ seed: 1, server: 1 }); assert.ok(!m.hit(m.players[0], 0, -4)); const mine = new BM.Match({ seed: 1 }); assert.ok(mine.hit(mine.players[0], -1, -5)); assert.equal(mine.state, 'rally'); assert.equal(mine.shuttle.last, 0);
});

test('run to the ring, tap as it closes, and the shuttle goes back', () => {
  const m = fed(), you = m.players[0]; m.move(you, m.mark.x, m.mark.z); run(m, 5, () => m.time >= m.mark.at); assert.ok(m.hit(you, -2, -6)); const e = m.events.find(e => e.type === 'hit');
  assert.equal(e.who, 0); assert.equal(e.word, 'Perfect'); assert.equal(e.kind, 'clear'); assert.ok(m.shuttle.path.end.z < -4);
});

test('the same tap in the air is a smash', () => {
  const m = fed(), you = m.players[0]; m.move(you, m.mark.x, m.mark.z); run(m, 5, () => m.time >= m.mark.at - 0.25); assert.ok(m.jump(you)); run(m, 0.2); m.hit(you, -2, -5); run(m, 0.3, () => m.shuttle.last === 0);
  const e = m.events.find(e => e.type === 'hit'); assert.equal(e.kind, 'smash'); assert.ok(e.kmh > 100, `${e.kmh} km/h`);
});

test('a little early waits for the shuttle; far too early misses', () => {
  let m = fed(), you = m.players[0]; m.move(you, m.mark.x, m.mark.z); run(m, 5, () => m.time >= m.mark.at - 0.3); m.hit(you, 0, -6); run(m, 1, () => m.shuttle.last === 0); assert.equal(m.shuttle.last, 0);
  m = fed(); you = m.players[0]; m.move(you, m.mark.x, m.mark.z); run(m, 0.2); m.hit(you, 0, -6); run(m, 0.8); assert.ok(m.events.some(e => e.type === 'miss' && e.who === 0));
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
