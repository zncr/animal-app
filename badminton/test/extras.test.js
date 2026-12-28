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

test('a sprint gets there sooner, costs stamina and stops on arrival', () => {
  const run = (sprint, energy = 1) => { const m = new BM.Match({ seed: 2 }), p = m.players[0]; m.brain.tick = () => {}; m.state = 'rally'; m.began = m.time = 1; m.shuttle.last = 1; p.x = p.tx = -2; p.z = p.tz = 5; p.energy = energy; m.move(p, 1.8, 1.2, sprint); let t = 0; while (Math.hypot(p.x - 1.8, p.z - 1.2) > 0.25 && t < 5) { m.run(p, BM.STEP); m.tire(p, BM.STEP); t += BM.STEP; } for (let i = 0; i < 30; i++) m.run(p, BM.STEP); return { t, p, m }; };
  const jog = run(false), fast = run(true), tired = run(true, 0.05), weary = run(true, 0.5); assert.ok(fast.t < jog.t * 0.82, `${fast.t} ${jog.t}`); assert.ok(fast.p.energy < jog.p.energy - 0.1); assert.equal(fast.p.dash, false); assert.ok(weary.t < run(false, 0.5).t * 0.7);
  assert.equal(tired.m.events.filter(e => e.type === 'sprint').length, 0, 'too tired'); assert.equal(fast.m.events.filter(e => e.type === 'sprint').length, 1);
});
test('sprinting to the ring moves it to a higher, earlier spot, and tapping again keeps the sprint going', () => {
  let better = 0, late = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const m = new BM.Match({ seed, level: 0.5 }), p = m.players[0]; m.brain.tick = () => {}; m.state = 'rally'; m.hits = 4; p.x = p.tx = -1; p.z = p.tz = 5; const from = { x: 0, y: 2, z: -2.5 }; m.launch(m.players[1], from, BM.attack(from, { x: 1.4, z: 1.2 }, 22, 0.13), 'drop', 1, ''); const was = p.mark; if (!was.late) continue; late++;
    m.move(p, was.x, was.z, true); assert.ok(p.dash); assert.ok(p.mark.y >= was.y && p.mark.at <= was.at); assert.equal(p.tx, p.mark.x); if (p.mark.y > was.y + 0.15) better++; m.move(p, p.mark.x + 0.2, p.mark.z); assert.ok(p.dash); m.move(p, -2, 6); assert.ok(!p.dash);
  }
  assert.ok(late > 5 && better > late / 2, `${better} of ${late}`);
});
test('nobody sprints outside a rally, and practice sprints are free', () => {
  const m = new BM.Match({ seed: 2, server: 1 }); m.move(m.players[0], 1, 4, true); assert.equal(m.players[0].dash, false);
  const d = new BM.Drill({ kind: 'save', seed: 2 }); while (!d.mark) d.tick(BM.STEP); d.move(d.players[0], d.mark.x, d.mark.z, true); assert.ok(d.players[0].dash); for (let i = 0; i < 30; i++) d.tick(BM.STEP); assert.equal(d.players[0].energy, 1);
});
