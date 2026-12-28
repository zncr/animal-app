const { test } = require('node:test'), assert = require('node:assert'), BM = require('./load.js');
const ready = m => { while (!m.ready) m.tick(BM.STEP); return m; };

test('a low pick-up of a drop is short and high, an early one is not', () => {
  const lift = y => { let deep = 0, over = 0, top = 0; for (let seed = 1; seed <= 60; seed++) { const m = new BM.Match({ seed, level: 0.5 }); m.brain.tick = () => {}; m.state = 'rally'; m.hits = 4; Object.assign(m.shuttle, { x: 0.5, y, z: 1.2, kind: 'drop', last: 1 }); m.strike(m.players[0], { x: 0, z: -5.8 }, 1, 'Perfect'); const { path } = m.shuttle; if (path.end.z < 0 && !path.net) { over++; deep -= path.end.z; top += path.top; } } return { deep: deep / over, over, top: top / over }; };
  const early = lift(1.2), low = lift(0.3); assert.ok(early.deep > 5.3 && early.over === 60, JSON.stringify(early)); assert.ok(low.deep < 4 && low.over < 50 && low.over > 15, JSON.stringify(low));
});
test('getting up from a low shot takes longer', () => {
  const tired = y => { const m = new BM.Match({ seed: 3 }); m.state = 'rally'; m.hits = 4; Object.assign(m.shuttle, { x: 0, y, z: 1.2, kind: 'drop', last: 1 }); m.strike(m.players[0], { x: 0, z: -5.8 }, 1); return m.players[0]; };
  assert.ok(tired(0.3).tired > tired(1.2).tired + 0.2); assert.ok(tired(0.3).swing.low > 0.9 && tired(1.2).swing.low === 0);
});
test('a serve goes where it was tapped', () => {
  for (let seed = 1; seed <= 40; seed++) for (const venue of ['hall', 'beach']) { const m = ready(new BM.Match({ seed, venue, score: [seed % 2, 0] })), aim = { x: m.box * (0.5 + seed % 5 * 0.4), z: -(2.5 + seed % 7 * 0.5) }; m.serve(m.players[0], aim); const { end } = m.shuttle.path; assert.ok(Math.hypot(end.x - aim.x, end.z - aim.z) < 0.6, `${venue} ${seed}`); }
});
test('two people can play: both get a ring, run back by themselves, and neither is slowed or helped', () => {
  const m = new BM.Match({ you: 'fox', foe: 'fox', duo: true, level: 0.25, seed: 5 }), [a, b] = m.players; assert.equal(a.speed, b.speed); assert.ok(b.human);
  ready(m).swing(a, 'up'); assert.ok(b.mark && !a.mark); const { mark } = b; assert.ok(mark.z < 0);
  m.move(b, mark.x, mark.z); while (m.time < mark.at - 0.02) m.tick(BM.STEP); assert.ok(m.swing(b, 'side')); for (let i = 0; i < 60 && m.shuttle.last !== 1; i++) m.tick(BM.STEP);
  assert.equal(m.shuttle.last, 1); assert.ok(a.mark && a.mark.z > 0); for (let i = 0; i < 40; i++) m.tick(BM.STEP); assert.ok(b.tx === 0 && b.tz === -3.5);
});
test('a two-player match can be played to the end with either side serving', () => {
  const m = new BM.Match({ you: 'frog', foe: 'cheetah', duo: true, level: 0.25, seed: 8 }), r = BM.random(3); const seen = [null, null];
  while (m.state !== 'over' && m.time < 3000) {
    m.tick(BM.STEP); const p = m.players[m.server]; if (m.state === 'serve' && m.ready && m.time - m.since > 0.4) assert.ok(m.swing(p, r() < 0.5 ? 'up' : 'down'));
    if (m.state === 'rally') for (const q of m.players) if (q.mark && m.shuttle.last !== q.id) { if (seen[q.id] !== q.mark) { seen[q.id] = q.mark; q.skip = false; m.move(q, q.mark.x, q.mark.z); } if (!q.wait && !q.skip && m.time > q.mark.at - 0.05) { q.skip = r() < 0.15; if (!q.skip) m.swing(q, ['up', 'down', 'side'][Math.floor(r() * 3)]); } if (q.meter >= 1) m.special(q); }
  }
  assert.equal(m.state, 'over'); assert.ok(m.score[0] > 2 && m.score[1] > 2, m.score.join('-'));
});
test('every drill feeds, counts, and can be hit', () => {
  for (const kind in BM.DRILLS) {
    const m = new BM.Drill({ you: 'fox', kind, seed: 4 }), y = m.players[0], log = []; let mark = null;
    while (m.tries < 30 && m.time < 400) {
      m.tick(BM.STEP); log.push(...m.events.splice(0).filter(e => e.type === 'drill'));
      if (m.state === 'serve' && m.ready) m.serve(y, m.target);
      if (m.state === 'rally' && y.mark && m.shuttle.last === 1) { if (mark !== y.mark) { mark = y.mark; m.move(y, mark.x, mark.z); } if (!y.wait && m.time > mark.at - (kind === 'smash' ? 0.25 : 0.05)) m.swing(y, { smash: 'up', drop: 'down', save: 'side' }[kind], m.target ? Math.sign(m.target.x) : 0); }
    }
    assert.equal(m.tries, 30, kind); assert.equal(log.length, 30); assert.equal(m.got, log.filter(e => e.on).length); assert.ok(m.got >= 15, `${kind}: ${m.got} of 30, ${log.map(e => e.why).join()}`); assert.equal(y.energy, 1); assert.equal(m.state === 'over', false);
  }
});
test('cups open prizes in order: one, two and three', () => {
  assert.equal(BM.PRIZES.length, 12); assert.deepEqual(BM.winPrizes(0, 0).map(p => p.id), ['cap']); assert.equal(BM.winPrizes(3, 2).length, 3); assert.equal(BM.winPrizes(11, 2).length, 1); assert.equal(BM.winPrizes(12, 1).length, 0);
  assert.equal(BM.opened([[], [], []]), 0); assert.equal(BM.opened([['fox', 'frog'], ['fox'], []]), 4); assert.equal(BM.opened([['a', 'b', 'c'], ['a', 'b'], ['a', 'b', 'c']]), 12); assert.equal(BM.prize('hat', 'cap').name, 'Cap'); assert.equal(BM.prize('hat', undefined), undefined);
});
