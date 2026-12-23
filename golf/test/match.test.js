// Matches: shots by handicap, whose turn it is, when a hole and a match are over, what is remembered, and whether it is fair.
const test = require('node:test'),
  assert = require('node:assert');
const GT = require('./load.js');
require('../js/play.js');
const M = GT.match,
  R = GT.swinging;

// A park with a few simple holes.
function course(n) {
  GT.R = GT.rng(7);
  GT.newGame({ biome: 'park', seed: 77, mode: 'sandbox', name: 'Match Park' });
  const W = GT.W,
    r = GT.rng(5);
  W.own.fill(1);
  for (let k = 0; k < 3000 && W.holes.length < n; k++) {
    const x = r.range(6, 90),
      y = r.range(6, 90),
      a = r() * 6.28,
      L = r.range(13, 44),
      u = x + Math.cos(a) * L,
      v = y + Math.sin(a) * L;
    if (u > 6 && v > 6 && u < 90 && v < 90) GT.addHole(GT.planHole(W, { tee: { x, y }, pin: { x: u, y: v } }));
  }
  assert.equal(W.holes.length, n);
  W.holes.forEach(h => GT.rateHole(W, h));
  return W;
}
const foe = (skill, more) => Object.assign({ key: 'x', kind: 'Member', name: 'Ada Smith', look: {}, skill, reach: GT.reachOf(skill), hcp: GT.hcpOf(skill) }, more);
const pair = (W, holes, mine, theirs) => {
  const T = M.begin(W, holes, mine, foe(GT.skillOf(theirs), { hcp: theirs }));
  return T;
};
const on = (T, h) => {
  M.hole(T, h, R.begin(T.W, h));
  return T;
};
const holeOut = (p, n) => Object.assign(p, { n, done: true, x: p.hole.pin.x, y: p.hole.pin.y });

test('shots are the difference in handicap for the holes played, on the hardest holes first', () => {
  const W = course(9),
    H = W.holes,
    hard = H.slice().sort((a, b) => b.rate.tough - a.rate.tough);
  let s = M.shots(W, H, 24, 14);
  assert.deepEqual([s.n, s.to], [5, 'me']);
  assert.deepEqual(Object.keys(s.at).map(Number).sort((a, b) => a - b), hard.slice(0, 5).map(h => h.id).sort((a, b) => a - b));
  s = M.shots(W, H, 4, 32);
  assert.deepEqual([s.n, s.to], [14, 'foe']);
  assert.equal(H.reduce((a, h) => a + s.at[h.id], 0), 14);
  assert.equal(s.at[hard[0].id], 2, 'the hardest hole gets the second shot first');
  assert.equal(s.at[hard[8].id], 1);
  s = M.shots(W, H.slice(0, 1), 24, 20);
  assert.deepEqual([s.n, s.to], [0, null]);
  assert.equal(M.shots(W, H.slice(0, 3), 24, 6).n, 3);
});

test('the winner of the last hole goes first, then whoever is further away', () => {
  const W = course(3),
    T = pair(W, W.holes, 10, 10),
    h = W.holes[0];
  on(T, h);
  assert.equal(M.next(T), 'me');
  Object.assign(T.P, { n: 1, x: h.pin.x + 5, y: h.pin.y });
  assert.equal(M.next(T), 'foe', 'both tee off before anybody plays a second');
  Object.assign(T.Q, { n: 1, x: h.pin.x + 6, y: h.pin.y });
  assert.equal(M.next(T), 'foe');
  Object.assign(T.Q, { n: 2, x: h.pin.x + 1, y: h.pin.y });
  assert.equal(M.next(T), 'me');
  holeOut(T.P, 4);
  assert.equal(M.next(T), 'foe', 'they can still halve it with two more');
  T.Q.n = 4;
  assert.equal(M.next(T), 'end', 'and now they cannot');
  assert.equal(M.settle(T), 'won');
  on(T, W.holes[1]);
  assert.equal(M.next(T), 'me');
  holeOut(T.Q, 3);
  T.P.n = 3;
  assert.equal(M.next(T), 'end');
  assert.equal(M.settle(T), 'lost');
  on(T, W.holes[2]);
  assert.equal(M.next(T), 'foe', 'the honour went over with the hole');
});

test('shots received count on the holes where they are given', () => {
  const W = course(3),
    T = pair(W, W.holes, 24, 6);
  on(T, W.holes[0]);
  assert.equal(M.gets(T, 'me'), 1);
  holeOut(T.Q, 4);
  T.P.n = 4;
  assert.equal(M.next(T), 'me', 'five with a shot is a half');
  holeOut(T.P, 5);
  assert.equal(M.settle(T), 'half');
  on(T, W.holes[1]);
  holeOut(T.P, 4);
  T.Q.n = 3;
  assert.equal(M.next(T), 'end', 'a four with a shot cannot be caught by a four');
  assert.equal(M.settle(T), 'won');
});

test('picking up loses the hole, and so does giving it up', () => {
  const W = course(3),
    T = pair(W, W.holes, 10, 10);
  on(T, W.holes[0]);
  Object.assign(T.P, { n: 10, done: true, up: true });
  T.Q.n = 7;
  assert.equal(M.next(T), 'end');
  assert.equal(M.settle(T), 'lost');
  assert.equal(T.done[0].me, null);
  on(T, W.holes[1]);
  Object.assign(T.Q, { n: 10, done: true, up: true });
  T.P.n = 8;
  assert.equal(M.settle(T), 'won');
  on(T, W.holes[2]);
  T.P.n = 1;
  T.gaveUp = 'me';
  assert.equal(M.next(T), 'end');
  assert.equal(M.settle(T), 'lost');
  assert.deepEqual([T.over.how, T.over.words], ['lost', 'one up']);
});

test('a match stops when it cannot be caught, and is called by its old name', () => {
  const W = course(9),
    play = (how, holes) => {
      const T = pair(W, holes || W.holes, 10, 10);
      for (let i = 0; i < how.length && !T.over; i++) {
        on(T, T.holes[i]);
        holeOut(T.P, how[i] === 'w' ? 3 : how[i] === 'l' ? 5 : 4);
        holeOut(T.Q, 4);
        M.settle(T);
      }
      return T;
    };
  assert.equal(play('wwhw').over, null, 'three up with five to play');
  assert.deepEqual(play('wwwhhhhhh').over, { how: 'won', words: '3 and 2', at: 7 });
  assert.deepEqual(play('lllllww').over, { how: 'lost', words: '5 and 4', at: 5 });
  assert.deepEqual(play('whhhhhhhh').over, { how: 'won', words: 'one up', at: 9 });
  assert.deepEqual(play('wwwhhhhll').over && play('wwwhhhhll').over.words, '3 and 2');
  assert.deepEqual(play('wwhhhhhhh').over, { how: 'won', words: '2 and 1', at: 8 });
  assert.deepEqual(play('wlhhhhhhh').over, { how: 'half', words: 'halved', at: 9 });
  assert.deepEqual(play('w', W.holes.slice(0, 1)).over, { how: 'won', words: 'one up', at: 1 });
  assert.equal(M.standing(play('wwhl')), '1 up');
  assert.equal(M.standing(play('l')), '1 down');
  assert.equal(M.standing(play('wl')), 'All square');
});

test('short putts are given, and a hopeless hole is given up', () => {
  const W = course(1),
    h = W.holes[0],
    T = pair(W, W.holes, 10, 10);
  on(T, h);
  assert.equal(M.given(T.P), false, 'not from the tee');
  Object.assign(T.P, { n: 3, x: h.pin.x + 0.05, y: h.pin.y });
  assert.ok(M.given(T.P));
  T.P.x = h.pin.x + 0.1;
  assert.equal(M.given(T.P), false);
  Object.assign(T.Q, { n: 5, x: h.pin.x + 9, y: h.pin.y });
  assert.ok(M.hopeless(T));
  T.Q.n = 2;
  assert.equal(M.hopeless(T), false);
  T.P.x = h.pin.x + 0.05;
  M.give(T.P);
  assert.deepEqual([T.P.n, T.P.putts, T.P.done], [4, 1, true]);
});

test('a hole that was given up goes on the card as what it would have been, within reason', () => {
  const W = course(2),
    T = pair(W, W.holes, 10, 10),
    h = W.holes[0];
  on(T, h);
  GT.R = GT.rng(3);
  const fromTee = M.likely(T, 0.5, 0.95);
  assert.ok(fromTee >= h.par && fromTee <= h.par + 2, `${fromTee} on a par ${h.par}`);
  T.P.n = 14;
  assert.equal(M.likely(T, 0.5, 0.95), h.par + 2);
  Object.assign(T.P, { n: 2, x: h.pin.x + 0.1, y: h.pin.y });
  assert.equal(M.likely(T, 0.5, 0.95), 3);
});

test('handicaps keep it fair', () => {
  const W = course(9),
    wind = { x: 0, y: 0 },
    rate = (a, b) => {
      GT.R = GT.rng(99);
      let sum = 0;
      const games = 220;
      for (let g = 0; g < games; g++) {
        const T = M.begin(W, W.holes, a, foe(GT.skillOf(b), { hcp: b })),
          me = { skill: GT.skillOf(a), reach: GT.reachOf(GT.skillOf(a)), tees: 'mid' }; // both start from the middle in a match
        T.foe.tees = 'mid';
        for (const h of W.holes) {
          on(T, h);
          holeOut(T.P, GT.playOut(W, me, h, wind, GT.R, 10).n);
          holeOut(T.Q, GT.playOut(W, T.foe, h, wind, GT.R, 10).n);
          M.settle(T);
          if (T.over) break;
        }
        sum += T.over.how === 'won' ? 1 : T.over.how === 'half' ? 0.5 : 0;
      }
      return sum / games;
    };
  for (const [a, b] of [[24, 8], [8, 24], [18, 18], [30, 0]]) {
    const v = rate(a, b);
    assert.ok(v > 0.3 && v < 0.7, `${a} against ${b} wins ${v.toFixed(2)}`);
  }
});

test('the opponent plays the hole to its end with the game’s own shots', () => {
  const W = course(3),
    T = pair(W, W.holes, 10, 12);
  GT.R = GT.rng(4);
  for (const h of W.holes) {
    on(T, h);
    let k = 0;
    while (!T.Q.done && k++ < 20) {
      const s = M.swing(T, { x: 3, y: 1 });
      assert.ok(s.q.pts.length >= 3);
      R.take(T.Q, s.q, s.club);
      if (M.given(T.Q)) M.give(T.Q);
    }
    assert.ok(T.Q.done && T.Q.n >= 1 && T.Q.n <= R.most(h.par));
  }
});

test('results are remembered, talked about and felt, once a day', () => {
  const W = course(3),
    S = GT.S;
  S.me.name = 'Pat';
  const m = { id: 5, name: 'Ada Smith', look: {}, skill: 0.5, reach: 0.9, mood: 60, visits: 1, since: 0, paidTo: 99 };
  W.members.push(m);
  let told = null,
    heard = 0;
  GT.on('match', r => (told = r));
  const match = how => {
    const T = M.begin(W, W.holes.slice(0, 1), 10, foe(0.5, { member: m, done: () => heard++ }));
    on(T, W.holes[0]);
    holeOut(T.P, how === 'won' ? 3 : how === 'lost' ? 5 : 4);
    holeOut(T.Q, 4 + (T.shots.to === 'foe' ? 1 : 0) - (T.shots.to === 'me' ? 1 : 0));
    M.settle(T);
    M.finish(T);
  };
  match('lost');
  assert.equal(m.mood, 64);
  assert.equal(told.how, 'lost');
  assert.equal(heard, 1);
  assert.match(S.news[0].text, /Ada Smith beat Pat, one up/);
  match('won');
  match('won');
  match('half');
  assert.equal(m.mood, 64, 'only the first match of the day changes a mood');
  assert.deepEqual(S.book.duels['Ada Smith'], { w: 2, h: 1, l: 1, day: S.day });
  assert.equal(M.tale('Ada Smith'), 'You have won 2, lost 1, halved 1. They owe you a pie.');
  assert.equal(M.tale('Nobody'), '');
  const back = GT.unpack(JSON.stringify(GT.pack(S)));
  assert.deepEqual(back.book.duels, S.book.duels);
});

test('records from a strange save are cleaned', () => {
  const many = Object.fromEntries(Array.from({ length: 200 }, (_, k) => ['P' + k, { w: 1, day: k }]));
  const L = GT.goodDuels(many);
  assert.equal(Object.keys(L).length, 60);
  assert.ok(L.P199 && !L.P0);
  assert.deepEqual(GT.goodDuels({ A: { w: 'x', l: -3, h: 2.5, day: NaN }, B: 7, C: null }), { A: { w: 0, h: 2, l: 0, day: 0 } });
  assert.deepEqual(GT.goodDuels(null), {});
});

test('there is always somebody to play: members, visitors, pros, rivals, and Morag when nobody else is about', () => {
  const W = course(3);
  GT.golfers.splice(0);
  W.members = [];
  W.staff = [];
  GT.rivalsToPlay.splice(0);
  assert.deepEqual(M.people(0).map(o => o.name), ['Morag Peat']);
  const g = Object.assign({ id: 'g1', kind: 'visitor', group: { state: 'play' } }, GT.newPerson());
  GT.golfers.push(g);
  assert.deepEqual(M.people(0).map(o => o.kind), ['Visitor', 'Greenkeeper']);
  for (let k = 0; k < 11; k++) W.members.push(Object.assign({ id: 100 + k, mood: 60 }, GT.newPerson(), { name: 'Member ' + k }));
  GT.rivalsToPlay.push(() => [{ name: 'Lady Birch', look: {}, skill: 0.8, line: 'Owns the course next door.' }], () => null, () => { throw new Error('broken'); });
  const quiet = console.error;
  console.error = () => {};
  const L = M.people(0);
  assert.deepEqual(L.map(o => o.key), M.people(0).map(o => o.key), 'the list does not jump about');
  console.error = quiet;
  assert.equal(L.filter(o => o.member).length, 4);
  const lady = L.find(o => o.name === 'Lady Birch');
  assert.equal(lady.hcp, GT.hcpOf(0.8));
  assert.equal(lady.line, 'Owns the course next door.');
  assert.equal(M.pages(), 3);
  const seen = new Set([0, 1, 2].flatMap(p => M.members(p).map(m => m.id)));
  assert.equal(seen.size, 11, 'every member is on some page');
  GT.S.book.duels = { 'Member 3': { w: 1, h: 0, l: 0, day: 1 } };
  assert.ok(M.members(0).some(m => m.name === 'Member 3'), 'somebody you have played is offered again');
  GT.rivalsToPlay.splice(0);
  GT.golfers.splice(0);
  assert.deepEqual([M.lengths(1), M.lengths(2), M.lengths(5), M.lengths(9), M.lengths(18), M.lengths(0)], [[1], [1, 2], [1, 3, 5], [1, 3, 6, 9], [1, 3, 6, 9], []]);
});
