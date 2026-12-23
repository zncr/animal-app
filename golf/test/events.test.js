// Tournaments: booking, playing them out, the board, the player's part, and the money.
const test = require('node:test'),
  assert = require('node:assert'),
  GT = require('./load.js');

// A flat course with short holes side by side, ready to play.
function course(n, stars) {
  GT.R = GT.rng(11);
  GT.newGame({ biome: 'park', seed: 5, mode: 'career' });
  const S = GT.S,
    W = GT.W,
    F = GT.SURF;
  S.money = 1e6;
  W.own.fill(1);
  W.h.fill(1);
  W.o.fill(0);
  W.stars = stars;
  W.rep = 60;
  GT.lock = 0;
  for (let i = 0; i < W.s.length; i++) if (W.s[i] !== F.FLOOR) W.s[i] = F.ROUGH;
  for (let k = 0; k < n; k++) {
    const x = 5 + (k % 6) * 15,
      y = 6 + Math.floor(k / 6) * 24,
      long = k % 3 ? 11 : 15;
    const plan = GT.planHole(W, { tee: { x, y }, pin: { x, y: y + long }, bunkers: 1 }),
      r = GT.addHole(plan, 'Hole ' + (k + 1));
    assert.ok(r.ok, r.why);
  }
  GT.rateCourse(W);
  return W;
}
const toDay = day => {
  let guard = 0;
  while (GT.S.day < day && guard++ < 80000) GT.step();
};
const news = () => GT.S.news.map(n => n.text).join('\n');

test('reasons for refusing a tournament are plain and true', () => {
  const W = course(3, 1);
  assert.equal(GT.eventWhyNot(W, 'cup'), 'Needs 2 stars.');
  W.stars = 3;
  assert.match(GT.eventWhyNot(W, 'county'), /Needs 9 open holes\. You have 3\./);
  assert.match(GT.eventWhyNot(W, 'club'), /Needs 9 open holes\. You have 3\./);
  assert.ok(GT.EVENTS.every(E => E.holes === 9 || E.holes === 18), 'every tournament is over nine or eighteen holes');
  course(9, 1);
  assert.equal(GT.eventWhyNot(GT.W, 'club'), null);
  assert.match(GT.bookEvent('club', GT.S.day + 1).why, /three days/);
  assert.match(GT.bookEvent('club', GT.S.day + 30).why, /too far off/);
  GT.S.money = 10;
  assert.match(GT.eventWhyNot(GT.W, 'club'), /afford/);
});

test('a club day runs, ends with one champion, pays out and is remembered', () => {
  const W = course(9, 1),
    before = GT.S.money;
  assert.ok(GT.bookEvent('club', 3).ok);
  assert.equal(GT.S.money, before - GT.EVENTS[0].cost);
  assert.match(GT.eventWhyNot(W, 'club'), /already booked/);
  assert.equal(W.event.field.length, 9);
  assert.equal(new Set(W.event.field.map(p => p.name)).size, 9, 'no two players share a name');
  let live = false,
    closed = 0;
  GT.on('event', d => {
    if (d.state === 'live') {
      live = true;
      closed = GT.demand(W).golf;
    }
  });
  toDay(4);
  const e = W.event,
    rows = GT.board(W);
  assert.ok(live);
  assert.equal(closed, 0, 'visitors stay away on the day');
  assert.equal(e.state, 'done');
  assert.equal(GT.pace, 1);
  for (const p of e.field) {
    assert.equal(p.thru, 9);
    assert.equal(p.card.length, 9);
    assert.equal(
      p.total,
      p.card.reduce((a, n) => a + n, 0),
    );
  }
  assert.equal(rows[0].pos, 1);
  assert.ok(rows[0].won);
  assert.ok(rows.every((q, i) => !i || q.to >= rows[0].to));
  assert.equal(rows.filter(q => q.pos === 1).length, 1, 'a play-off settles ties');
  assert.equal(GT.S.book.champs[0].name, rows[0].name);
  assert.equal(GT.S.book.champs[0].event, 'Club day');
  assert.ok(news().includes(rows[0].name + ' wins the club day'));
  assert.ok(e.took > 0 && e.crowd > 0);
  assert.equal(W.held.club.n, 1);
  assert.match(GT.eventWhyNot(W, 'club'), /not long ago/);
});

test('small tournaments are played off handicap and big ones level', () => {
  const W = course(9, 3);
  assert.ok(GT.bookEvent('club', 3).ok);
  assert.ok(W.event.net && W.event.field.every(p => Number.isFinite(p.hcp)));
  toDay(4);
  assert.ok(
    GT.board(W).some(q => q.to < q.gross),
    'somebody was given a stroke',
  );
  W.g.fill(240);
  for (let k = 0; k < 200; k++) GT.step();
  const r = GT.bookEvent('county', 8);
  assert.ok(r.ok, r.why);
  assert.ok(!W.event.net);
  toDay(9);
  assert.equal(W.event.state, 'done');
  assert.ok(GT.board(W).every(q => q.to === q.gross));
});

test('a two day championship has a night in the middle and halves the field over two nines', () => {
  const W = course(18, 4),
    seen = [];
  const off = GT.on('event', d => seen.push(d.state));
  assert.ok(GT.bookEvent('national', 3).ok);
  toDay(4);
  assert.equal(W.event.state, 'live');
  assert.ok(W.event.field.every(p => p.thru === 9));
  toDay(5);
  off();
  assert.equal(W.event.state, 'done');
  assert.ok(W.event.field.every(p => p.thru === 18));
  assert.deepEqual(seen, ['booked', 'live', 'night', 'live', 'done']);
});

test('playing every hole yourself moves everyone else on hole by hole', () => {
  const W = course(9, 1),
    asked = [];
  const off = GT.on('event', d => {
    if (d.state === 'live') asked.push(d.play);
  });
  GT.bookEvent('club', 3);
  assert.ok(GT.enterEvent(true).ok);
  assert.equal(W.event.how, 'all');
  assert.equal(W.event.field.length, 10);
  toDay(3);
  GT.step();
  off();
  assert.deepEqual(asked, [true]);
  const holes = GT.eventHoles(W).map(id => W.holes.find(h => h.id === id)),
    card = [];
  assert.equal(holes.length, 9);
  holes.forEach((h, k) => {
    card.push({ id: h.id, par: h.par, n: 1 });
    GT.emit('played', { hole: h, n: 1, card });
    assert.ok(W.event.field.every(p => p.thru === k + 1));
    assert.equal(GT.board(W).find(q => q.you).thru, k + 1);
  });
  const money = GT.S.money;
  GT.emit('roundOver', { card, event: true });
  assert.equal(W.event.state, 'done');
  assert.ok(GT.board(W)[0].you, 'nine holes in one win it');
  assert.ok(GT.S.money > money);
  assert.ok(GT.S.today.prize > 0);
  assert.equal(GT.S.book.wins.length, 1);
  assert.ok(GT.S.book.champs[0].you);
  assert.match(news(), /You win the club day/);
});

test('the player can take over for the last three, or hand the rest to the game', () => {
  let W = course(9, 2);
  GT.bookEvent('cup', 3);
  GT.enterEvent('last');
  toDay(3);
  GT.step();
  assert.ok(
    W.event.field.every(p => p.thru === 6),
    'the first six have been played on paper',
  );
  assert.ok(GT.finishEvent().ok);
  assert.equal(W.event.state, 'done');
  assert.ok(W.event.field.every(p => p.thru === 9));
  assert.ok(GT.board(W).some(q => q.you));

  W = course(9, 2);
  GT.bookEvent('cup', 3);
  GT.enterEvent('auto');
  toDay(4);
  assert.equal(W.event.state, 'done');
  assert.equal(W.event.field.find(p => p.you).thru, 9);

  W = course(9, 1);
  GT.bookEvent('club', 3);
  GT.enterEvent('all');
  toDay(3);
  GT.step();
  assert.ok(GT.enterEvent(false).ok);
  assert.ok(!W.event.field.some(p => p.you));
  assert.ok(!GT.enterEvent('all').ok, 'too late to change your mind');
  toDay(4);
  assert.equal(W.event.state, 'done');
});

test('walking off tears up the card but the others finish', () => {
  const W = course(9, 1);
  GT.bookEvent('club', 3);
  GT.enterEvent('all');
  toDay(3);
  GT.step();
  GT.emit('roundOver', { card: [], event: true, quit: true });
  assert.equal(W.event.state, 'done');
  assert.ok(!GT.board(W).some(q => q.you));
  assert.equal(GT.S.book.wins.length, 0);
});

test('calling it off gives back a quarter and costs a little reputation', () => {
  const W = course(9, 1),
    rep = W.rep;
  GT.bookEvent('club', 5);
  const had = GT.S.money;
  assert.ok(GT.cancelEvent().ok);
  assert.equal(GT.S.money, had + 225);
  assert.ok(W.rep < rep);
  assert.equal(W.event, null);
});

test('hosting the major well wins the career, and hosting it badly does not', () => {
  let W = course(18, 5);
  W.g.fill(240);
  for (const type of ['snack', 'toilet']) for (let k = 0; k < 3; k++) GT.addBuild(W, type, 60 + k * 3, 90, 0);
  GT.courseMarks(W);
  for (const h of W.holes) {
    h.rate.fun = 7.5;
    h.rate.beauty = 7;
    h.stale = false;
  }
  let won = 0;
  const off = GT.on('event', d => {
    if (d.state === 'won') won++;
  });
  assert.ok(GT.bookEvent('major', 3).ok);
  for (let k = 0; k < 5; k++) GT.hire('green');
  toDay(5);
  assert.ok(W.event.mark >= GT.WELL, 'mark ' + W.event.mark);
  assert.equal(won, 1);
  assert.ok(GT.S.flags.won);

  W = course(18, 5);
  assert.ok(GT.bookEvent('major', 3).ok);
  W.g.fill(60);
  toDay(5);
  off();
  assert.ok(W.event.mark < GT.WELL);
  assert.ok(!GT.S.flags.won);
  assert.match(news(), /papers were not kind/);
});

test('a shorter one booked in an older game is still played', () => {
  const W = course(9, 1);
  assert.ok(GT.bookEvent('club', 3).ok);
  W.event.holes = W.event.holes.slice(0, 3);
  toDay(4);
  assert.equal(W.event.state, 'done');
  for (const p of W.event.field) assert.equal(p.card.length, 3);
});
