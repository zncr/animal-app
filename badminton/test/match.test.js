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

/* --- stamina, barriers and serves --- */
const still = (opts = {}) => { const m = new BM.Match({ seed: 5, level: 0.5, ...opts }); m.brain.tick = () => {}; m.state = 'rally'; m.began = m.time; m.shuttle.last = 1; return m; };
const wait = (m, seconds) => { for (let i = 0; i < seconds / BM.STEP; i++) m.tick(BM.STEP); };
test('a short point costs no stamina, a long one slows you down, and some animals last longer', () => {
  const after = (you, s) => { const m = still({ you }); wait(m, s); return m; };
  assert.equal(after('fox', 1.4).players[0].energy, 1); assert.ok(after('fox', 3).players[0].energy > 0.95);
  const mid = after('fox', 8); assert.ok(mid.quick(mid.players[0]) < mid.players[0].speed * 0.8, 'eight seconds is long enough to feel it');
  const m = after('fox', 16), p = m.players[0]; assert.ok(p.energy < 0.5, String(p.energy)); assert.ok(m.quick(p) < p.speed * 0.85 && m.quick(p) > p.speed * 0.45);
  assert.ok(after('cheetah', 12).players[0].energy < after('elephant', 12).players[0].energy - 0.2); for (const id in BM.ANIMALS) assert.ok(BM.ANIMALS[id].stamina > 0);
});
test('most stamina comes back after a point, but not all, and it is saved', () => {
  const m = still(), p = m.players[0]; p.energy = 0.2; Object.assign(m.shuttle, { x: 0, y: 0.03, z: 4 }); m.shuttle.path = BM.fly({ x: 0, y: 1, z: 4 }, { x: 0, y: 0, z: 0.1 }); m.hits = 4; m.land();
  assert.equal(m.state, 'point'); const back = m.save(); wait(m, 1.2); assert.ok(Math.abs(p.energy - 0.72) < 1e-9, String(p.energy)); assert.ok(Math.abs(new BM.Match(back).players[0].energy - 0.72) < 1e-9);
});
test('running past the barrier crashes into it, and stopping short does not', () => {
  const run = x => { const m = still(), p = m.players[0]; m.move(p, x, 3.4); let far = 0, dazed = 0; for (let i = 0; i < 180; i++) { m.tick(BM.STEP); far = Math.max(far, p.x); dazed = Math.max(dazed, p.stun); } return { m, p, far, dazed, bumps: m.events.filter(e => e.type === 'bump') }; };
  const hit = run(9); assert.equal(hit.bumps.length, 1); assert.ok(hit.bumps[0].hard && hit.dazed > 0.5 && hit.p.energy < 0.8); assert.ok(hit.far <= BM.EDGE.x + 1e-9);
  for (const x of [2.5, 3.2]) { const ok = run(x); assert.equal(ok.bumps.length, 0); assert.equal(ok.p.energy, 1); assert.equal(ok.dazed, 0); }
  const soft = run(3.4); assert.equal(soft.bumps.length, 1); assert.ok(!soft.bumps[0].hard && soft.dazed === 0 && soft.p.energy < 1 && soft.p.energy > 0.9);
});
test('the ring is never past a barrier, and nobody gets through one', () => {
  for (let i = 0; i < 16; i++) { const ids = Object.keys(BM.ANIMALS), m = new BM.Match({ you: ids[i % 8], foe: ids[(i + 3) % 8], venue: Object.keys(BM.VENUES)[i % 4], level: 0.7, seed: i }), bot = BM.thumb(m);
    while (m.state !== 'over' && m.time < 3000) { bot(); m.tick(BM.STEP); m.events.length = 0; for (const p of m.players) assert.ok(Math.abs(p.x) <= BM.EDGE.x + 1e-9 && Math.abs(p.z) <= BM.EDGE.z + 1e-9 && p.energy >= 0 && p.energy <= 1); if (m.mark) assert.ok(Math.abs(m.mark.x) < BM.EDGE.x && m.mark.z < BM.EDGE.z); } }
});
test('opponents chasing a wide shot sometimes crash', () => {
  let n = 0; for (let i = 0; i < 12; i++) n += BM.play({ you: 'fox', foe: ['panda', 'elephant', 'frog'][i % 3], level: 0.6, seed: i }, { smash: 0.7 }).log.filter(e => e.type === 'bump' && e.who === 1).length; assert.ok(n >= 3, `${n} bumps`);
});
test('every serve is flat: up is long, down is short, and all of them go in', () => {
  for (const venue in BM.VENUES) for (const way of ['up', 'down', 'side']) for (let seed = 1; seed < 12; seed++) for (const lean of [-1, 0, 1]) {
    const m = new BM.Match({ seed, venue, score: [seed % 2, 0] }); m.swing(m.players[0], way, lean); const { path } = m.shuttle, tag = `${venue} ${way} ${seed}`;
    assert.ok(path.top < 2.6, `${tag} rose to ${path.top}`); assert.equal(path.net, '', tag); assert.ok(BM.isIn(path.end.x, path.end.z, 1, m.box), tag); assert.ok(way === 'down' ? path.end.z > -3.2 : path.end.z < -5, tag);
  }
  for (let seed = 1; seed < 30; seed++) { const m = new BM.Match({ seed, server: 1, level: seed / 30, venue: 'beach' }); while (m.state === 'serve') m.tick(BM.STEP); assert.ok(m.shuttle.path.top < 2.9 && !m.shuttle.path.net, `theirs rose to ${m.shuttle.path.top}`); }
});
