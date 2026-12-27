const { test } = require('node:test'), assert = require('node:assert'), BM = require('./load.js');

const IDS = Object.keys(BM.ANIMALS), step = (m, seconds) => { for (let i = 0; i < seconds / BM.STEP; i++) m.tick(BM.STEP); };
/* A rally with the computer standing still, and a shuttle on its way to you. */
const rally = (you, opts = {}) => {
  const m = new BM.Match({ you, foe: 'panda', level: 0.5, seed: 9, ...opts }); m.brain.tick = () => {}; m.state = 'rally'; m.hits = 4;
  m.feed = (x = 0.6, z = 4.4) => { const f = { x: 0, y: 1, z: -4 }; m.launch(m.players[1], f, BM.loft(f, { x, z }, 62, 0.3, m.air), 'lift', 1, ''); };
  m.hit = (way = 'side') => { const you = m.players[0]; m.move(you, m.mark.x, m.mark.z); while (m.time < m.mark.at - 0.02) m.tick(BM.STEP); m.swing(you, way); for (let i = 0; i < 60 && m.shuttle.last !== 0; i++) m.tick(BM.STEP); assert.equal(m.shuttle.last, 0, 'you hit it'); };
  m.players[0].meter = 1; m.feed(); return m;
};

test('every animal has a special move, and it needs a full meter', () => {
  assert.deepEqual(Object.keys(BM.SPECIALS), IDS);
  for (const id of IDS) {
    const m = rally(id), p = m.players[0]; p.meter = 0.99; assert.equal(m.special(p), false);
    p.meter = 1; assert.equal(m.special(p), true); assert.equal(p.meter, 0); assert.ok(p.armed || p.timed); assert.equal(m.special(p), false, 'only once');
  }
});
test('hitting fills the meter', () => { const m = rally('fox'), p = m.players[0]; p.meter = 0; m.hit(); assert.ok(p.meter > 0.05 && p.meter < 0.15); });
test('Trick shot: looks one way, lands the other', () => {
  const m = rally('fox'); m.special(m.players[0]); m.hit(); const { path } = m.shuttle;
  assert.ok(path.reveal > 0); assert.ok(path.end.x * path.decoy[path.decoy.length - 1].x < 0, 'the sides differ'); assert.ok(BM.isIn(path.end.x, path.end.z, 1, 0));
});
test('Heavy hit: the reply is high, short and slow', () => {
  const m = rally('panda'); m.special(m.players[0]); m.hit(); assert.ok(m.shuttle.heavy);
  const foe = m.players[1]; Object.assign(m.shuttle, { x: 0, y: 1.2, z: -5 }); m.strike(foe, { x: 0, z: 6 }, 1); assert.ok(m.shuttle.path.top > 3.5); assert.ok(Math.abs(m.shuttle.path.end.z) < 4.4); assert.equal(m.shuttle.heavy, false);
});
test('Moon jump: goes up and smashes by itself', () => {
  const m = rally('kangaroo'), p = m.players[0]; m.special(p); assert.ok(p.sky); let top = 0;
  for (let i = 0; i < 400 && m.shuttle.last === 1; i++) { m.tick(BM.STEP); top = Math.max(top, p.y); }
  assert.equal(m.shuttle.last, 0); assert.equal(m.shuttle.kind, 'smash'); assert.ok(top > 2, `jumped ${top}`);
});
test('Cheetah time: the match slows down, you do not, and it wears off', () => {
  const m = rally('cheetah'), p = m.players[0], was = p.speed; m.special(p); assert.equal(m.tempo, 0.5); assert.ok(p.speed * m.tempo > was);
  p.left = 0.01; step(m, 0.05); assert.equal(m.tempo, 1); assert.ok(Math.abs(p.speed - was) < 1e-9);
});
test('Ice court: the other player is slower to turn', () => {
  const far = ice => { const m = rally('penguin'); if (ice) m.special(m.players[0]); const foe = m.players[1]; foe.x = foe.vx = 0; m.move(foe, 2, -3.4); step(m, 0.35); return foe.x; };
  assert.ok(far(true) < far(false) * 0.6);
});
test('Big stomp: stops them for a moment', () => {
  const m = rally('elephant'), foe = m.players[1]; m.special(m.players[0]); m.hit(); assert.ok(foe.stun > 0.5); const x = foe.x; m.move(foe, 2, -3); step(m, 0.4); assert.ok(Math.abs(foe.x - x) < 0.05);
});
test('Big stretch: more reach, then back to normal', () => { const m = rally('flamingo'), p = m.players[0]; m.special(p); assert.ok(p.reach > p.a.reach * 1.7); p.left = 0.01; step(m, 0.05); assert.equal(p.reach, p.a.reach); });
test('Tongue snap: sends the shuttle back with no swipe', () => { const m = rally('frog'); m.special(m.players[0]); m.feed(); m.players[0].armed = 'frog'; for (let i = 0; i < 400 && m.shuttle.last === 1; i++) m.tick(BM.STEP); assert.equal(m.shuttle.last, 0); });

test('wind pushes the shuttle, and players partly allow for it', () => {
  const from = { x: 0, y: 1, z: 5 }, v = BM.loft(from, { x: 0, z: -5 }, 55); assert.ok(Math.abs(BM.fly(from, v).end.x) < 1e-9);
  assert.ok(BM.fly(from, v, { wind: 0.9, drag: 1 }).end.x > 0.4); assert.ok(BM.fly(from, v, { wind: -0.9, drag: 1 }).end.x < -0.4);
  const m = new BM.Match({ venue: 'beach', seed: 3, level: 0.5 }); assert.ok(Math.abs(m.air.wind) > 0.3); const end = BM.fly(from, m.solve(from, { x: 0, z: -5 }, t => BM.loft(from, t, 55, 0.3, m.air), 0.74), m.air).end; assert.ok(Math.abs(end.x) > 0.02 && Math.abs(end.x) < 0.45);
});
test('wind only blows on the beach', () => { for (const v in BM.VENUES) assert.equal(new BM.Match({ venue: v }).air.wind !== 0, v === 'beach', v); });
test('snow is slippery and rain makes the shuttle carry', () => {
  const run = venue => { const m = new BM.Match({ venue, seed: 2 }), p = m.players[0]; m.state = 'rally'; m.shuttle.last = 1; p.x = 0; m.move(p, 2.5, 3.4); for (let i = 0; i < 30; i++) m.run(p, BM.STEP); return p.x; };
  assert.ok(run('snow') < run('hall') * 0.7); const f = { x: 0, y: 1, z: 6 }, v = BM.loft(f, { x: 0, z: -3 }, 50); assert.ok(BM.fly(f, v, { wind: 0, drag: BM.VENUES.jungle.drag }).end.z < -4);
});
test('every round has a place, and each cup has three different ones', () => { for (let c = 0; c < 3; c++) { const all = [0, 1, 2].map(r => BM.venue(c, r)); assert.equal(new Set(all).size, 3); all.forEach(v => assert.ok(BM.VENUES[v])); } });
test('opponents use their moves, but not in the very first match', () => {
  const used = level => { let n = 0; IDS.forEach((foe, i) => { n += BM.play({ you: 'fox', foe, level, seed: i + 1 }).log.filter(e => e.type === 'special' && e.who === 1).length; }); return n; };
  assert.equal(used(0), 0); assert.ok(used(0.7) >= 8);
});
test('matches finish in every place with every animal, with nothing going astray', () => {
  Object.keys(BM.VENUES).forEach((venue, n) => IDS.forEach((you, i) => {
    const m = BM.play({ you, foe: IDS[(i + n + 1) % 8], venue, level: 0.6, seed: i * 7 + n }); assert.equal(m.state, 'over', `${you} ${venue}`);
    for (const p of m.players) assert.ok([p.x, p.y, p.z, p.speed, p.reach, p.meter].every(Number.isFinite) && p.meter <= 1);
  }));
});
test('a match saved before special moves existed still loads, and the meter is saved now', () => {
  const old = { you: 'fox', foe: 'panda', level: 0.2, score: [4, 6], server: 1, stats: { longest: 9, smashes: [1, 0], fastest: [200, 0] } }, m = new BM.Match({ ...old, venue: 'beach' });
  assert.deepEqual(m.score, [4, 6]); assert.equal(m.players[0].meter, 0.3); m.players[0].meter = 0.7; assert.equal(new BM.Match(m.save()).players[0].meter, 0.7);
});
