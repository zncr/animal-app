// The hole of the day: the same for everybody on a date, fair to play, remembered sensibly, and no trace of it left in the club.
const test = require('node:test'),
  assert = require('node:assert');
const GT = require('./load.js');
require('../js/play.js');
const D = GT.daily,
  R = GT.swinging,
  { SURF } = GT;
const dates = (from, n) => Array.from({ length: n }, (_, k) => D.shift(from, k));
const plain = C => JSON.stringify([C.kind.key, C.W.biome, C.hole, C.from, C.wind, C.sky, C.day, C.tod, C.usual, GT.hash(Array.from(C.W.s).join()), GT.hash(Array.from(C.W.h).join())]);
const on = key => D.make(dates('2026-07-01', 5).find(d => D.kindOn(d).key === key));

// A club in full swing, always the same one.
function club() {
  GT.R = GT.rng(12);
  GT.newGame({ biome: 'park', seed: 77, mode: 'sandbox', name: 'Home' });
  const W = GT.W,
    r = GT.rng(5);
  Object.assign(GT.S, { id: 'home', made: 1 });
  W.own.fill(1);
  W.stars = 3;
  W.rep = 60;
  for (let k = 0; k < 600 && W.holes.length < 4; k++) {
    const p = GT.planHole(W, GT.shapeHole(r.pick(GT.SHAPES), r.int(14, 82), r.int(14, 82), r() * 6.283, false));
    if (!p.wrong.length) GT.addHole(p);
  }
  for (let k = 0; k < 1200; k++) GT.step();
  return GT.S;
}
// A challenge as play.js would play it: shots, thuds and splashes that the rest of the game can hear.
function round(date) {
  const C = D.make(date),
    home = D.swap(C, { name: 'Pat' });
  assert.ok(GT.S.demo && GT.W === C.W);
  const p = D.spot(C, 0);
  for (let k = 0; k < 4; k++) {
    const g = { skill: 0.5, reach: GT.reachOf(0.5) },
      o = GT.swing(C.W, g, GT.plan(C.W, g, C.hole.pin, p.x, p.y, GT.wind), p.x, p.y, GT.rng(k));
    o.pin = C.hole.pin;
    o.wind = GT.wind;
    const q = GT.shoot(C.W, o);
    GT.emit('shot', { g: { kind: 'you' }, x: p.x, y: p.y, club: 'driver', q });
    GT.emit(q.res === 'water' ? 'splash' : 'thud', { x: q.end.x, y: q.end.y, surf: GT.surfAt(C.W, q.end.x, q.end.y), g: { kind: 'you' } });
  }
  home();
  home(); // twice does no harm
}
const state = () => JSON.stringify([GT.pack(GT.S), GT.golfers.map(g => [g.name, g.x, g.y, g.state, g.mood]), GT.beasts.map(b => [b.kind, b.x, b.y, b.state]), GT.crew.map(c => [c.x, c.y]), GT.sky, GT.wind, GT.S.tod, GT.W.rev]);

test('dates are the player’s own, and five days bring five kinds', () => {
  assert.equal(D.date(new Date(2026, 4, 9, 23, 59)), '2026-05-09');
  assert.equal(D.shift('2026-12-31', 1), '2027-01-01');
  assert.equal(D.shift('2028-03-01', -1), '2028-02-29');
  assert.equal(new Set(dates('2026-05-01', 5).map(d => D.kindOn(d).key)).size, 5);
});

test('a date gives the same hole to everybody, whatever club they come from', () => {
  const L = dates('2026-06-01', 5);
  GT.R = GT.rng(1);
  GT.newGame({ biome: 'park', seed: 5, name: 'One' });
  const a = L.map(d => plain(D.make(d)));
  GT.R = GT.rng(999);
  GT.newGame({ biome: 'desert', seed: 88, mode: 'sandbox', name: 'Two' });
  for (let k = 0; k < 100; k++) GT.step();
  assert.deepEqual(L.map(d => plain(D.make(d))), a);
  assert.notEqual(plain(D.make('2026-06-06')), a[0]);
});

test('the days to come can be played, and better players do better', () => {
  for (const date of dates('2026-07-01', 20)) {
    const C = D.make(date),
      mph = Math.hypot(C.wind.x, C.wind.y);
    assert.ok(D.better(C.kind.key, C.usual.pro, C.usual.club), `${date}: ${C.usual.pro} and ${C.usual.club}`);
    assert.ok(Number.isFinite(C.usual.club) && Number.isFinite(C.usual.pro), date);
    assert.ok(mph >= C.kind.wind[0] - 0.01 && mph <= C.kind.wind[1] + 0.01, date);
    if (C.from) assert.equal(C.from.length, C.kind.tries);
    for (const q of C.from || []) assert.equal(GT.surfAt(C.W, q.x, q.y), C.kind.key === 'sand' ? SURF.SAND : SURF.GREEN, date);
  }
});

test('what a ball is worth', () => {
  const near = on('near'),
    pin = near.hole.pin,
    at = (dx, res) => ({ res: res || 'ok', end: { x: pin.x + dx, y: pin.y } });
  assert.ok(Math.abs(D.worth(near, at(0.5), near.hole.tee) - 0.5) < 1e-9);
  assert.equal(D.worth(near, at(0.02, 'holed'), near.hole.tee), 0);
  assert.equal(D.worth(near, at(0.5, 'water'), near.hole.tee), null);
  assert.equal(D.score(near, [null, 0.7, 0.4]), 0.4);
  assert.equal(D.score(near, [null, null]), null);
  const drive = on('drive'),
    tee = drive.hole.tee;
  assert.equal(D.worth(drive, { res: 'ok', end: drive.hole.pin }, tee), GT.dist(drive.hole.pin.x, drive.hole.pin.y, tee.x, tee.y));
  assert.equal(D.worth(drive, { res: 'out', end: drive.hole.pin }, tee), null);
  assert.equal(D.score(drive, [null, 20, 24]), 24);
  assert.equal(D.score(on('putt'), [0.5, 0, 0.25, 0.25]), 1);
});

test('the best of the day is kept, and days in a row are counted', () => {
  GT.settings.daily = undefined;
  assert.equal(D.run('2026-05-10'), 0);
  assert.deepEqual(D.note('2026-05-10', 'near', 0.9), { best: true, first: true });
  assert.deepEqual(D.note('2026-05-10', 'near', 1.2), { best: false, first: false });
  assert.deepEqual(D.note('2026-05-10', 'near', 0.4), { best: true, first: false });
  assert.deepEqual(D.record().days['2026-05-10'], { k: 'near', v: 0.4, n: 3 });
  assert.equal(D.run('2026-05-11'), 1, 'today is still to come');
  assert.equal(D.run('2026-05-12'), 0, 'a day was missed');
  D.note('2026-05-11', 'drive', null);
  assert.deepEqual(D.note('2026-05-11', 'drive', 21), { best: true, first: false });
  assert.deepEqual(D.note('2026-05-11', 'drive', 19), { best: false, first: false });
  assert.equal(D.run('2026-05-11'), 2);
  D.note('2026-05-13', 'sand', 8);
  assert.equal(D.run('2026-05-13'), 1);
  assert.deepEqual(D.week('2026-05-13').map(q => (q.r ? q.r.v : '-')), [8, '-', 21, 0.4, '-', '-', '-']);
  GT.settings.daily = undefined;
  for (const d of dates('2026-01-01', 70)) D.note(d, D.kindOn(d).key, 1);
  assert.equal(D.run('2026-03-11'), 70, 'a long run outlives the days that are kept');
  assert.equal(Object.keys(D.record().days).length, 40);
});

test('two devices are joined day by day, and nonsense is thrown out', () => {
  const a = { days: { '2026-05-10': { k: 'near', v: 0.4, n: 2 }, '2026-05-11': { k: 'drive', v: 20, n: 1 } }, last: '2026-05-11', run: 2 },
    b = { days: { '2026-05-10': { k: 'near', v: 0.6, n: 5 }, '2026-05-11': { k: 'drive', v: 24, n: 1 }, '2026-05-12': { k: 'gale', v: 4, n: 1 } }, last: '2026-05-12', run: 1 },
    J = D.join(a, b);
  assert.deepEqual(J, { days: { '2026-05-10': { k: 'near', v: 0.4, n: 5 }, '2026-05-11': { k: 'drive', v: 24, n: 1 }, '2026-05-12': { k: 'gale', v: 4, n: 1 } }, last: '2026-05-12', run: 3 });
  assert.deepEqual(D.join(b, a), J);
  assert.deepEqual(D.clean({ days: { x: {}, '2026-05-10': { k: 'chess', v: 1 }, '2026-05-11': { k: 'near', v: 'low', n: -4 } }, last: 'ever', run: 1e9 }), { days: { '2026-05-11': { k: 'near', v: null, n: 1 } }, last: '2026-05-11', run: 1 });
  assert.deepEqual(D.clean('hello'), { days: {}, last: '', run: 0 });
});

test('the club is exactly as it was afterwards, and so is what can be undone', () => {
  const S = club(),
    W = GT.W,
    things = () => [GT.sky, GT.wind, GT.crew, GT.golfers, GT.beasts, ...GT.golfers, ...GT.beasts],
    refs = things(),
    was = state();
  assert.ok(GT.golfers.length > 0, 'there are people about');
  for (const date of dates('2026-08-01', 5)) round(date);
  assert.equal(GT.S, S);
  assert.equal(GT.W, W);
  assert.ok(things().every((q, i) => q === refs[i]));
  assert.equal(state(), was);
  const holes = W.holes.length;
  GT.undo();
  assert.equal(W.holes.length, holes - 1, 'undo takes back the club’s own last hole');
});

test('and it goes on as if nothing had happened', () => {
  const later = rounds => {
    club();
    for (const date of dates('2026-08-02', rounds)) round(date);
    GT.R = GT.rng(4242);
    for (let k = 0; k < 800; k++) GT.step();
    return JSON.stringify([GT.S.money, GT.S.tod, GT.S.day, GT.golfers.map(g => [g.name, g.x, g.y, g.state, g.mood])]);
  };
  assert.equal(later(3), later(0));
});

test('making it announces nothing, and a failure leaves the club alone', () => {
  const S = club(),
    was = state();
  let heard = 0;
  for (const e of ['land', 'edit', 'holes', 'newHole', 'undo', 'money']) GT.on(e, () => heard++);
  D.make('2026-09-09');
  assert.equal(heard, 0);
  const plan = GT.planHole;
  GT.planHole = () => {
    throw new Error('no');
  };
  assert.throws(() => D.make('2026-09-10'));
  GT.planHole = plan;
  assert.equal(GT.S, S);
  assert.equal(state(), was);
});
