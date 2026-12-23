// Landmarks: what they cost and need, the views they make, the hole they make famous, the people they bring, and what golfers think of them.
const test = require('node:test'),
  assert = require('node:assert'),
  GT = require('./load.js'),
  { SURF, N } = GT;
const REAL = GT.demand;

// Flat land with two holes far apart: hole 1 runs up the map at x 30, hole 2 at x 66.
function course(biome) {
  GT.demand = REAL;
  GT.R = GT.rng(7);
  GT.newGame({ biome: biome || 'park', seed: 5, mode: 'sandbox' });
  const W = GT.W;
  W.own.fill(1);
  W.h.fill(1);
  W.o.fill(0);
  for (let i = 0; i < N * N; i++) if (W.s[i] !== SURF.FLOOR && W.s[i] !== SURF.PATH) W.s[i] = SURF.ROUGH;
  GT.reindex(W);
  for (const x of [30, 66]) {
    const r = GT.addHole(GT.planHole(W, { tee: { x, y: 78 }, pin: { x, y: 56 } }), 'Hole at ' + x);
    assert.ok(r.ok, r.why);
  }
  for (const h of W.holes) GT.rateHole(W, h);
  W.rep = 60;
  W.stars = 5;
  return W;
}
const put = (type, x, y) => {
  const r = GT.build(type, x, y, 0);
  assert.ok(r.ok, `${type}: ${r.why}`);
  return r.build;
};
const why = W => GT.demandWhy(W).map(q => q.text);
const send = (W, n) => GT.spawnGroup({ kind: 'visitor', players: Array.from({ length: n }, () => GT.newPerson()), holes: W.holes.map(h => h.id) });

test('every kind of land has landmarks that suit it, and their descriptions say so', () => {
  const words = { park: /parkland/, links: /sea/, desert: /desert/, mountain: /mountains/ };
  assert.ok(GT.MARKS.length >= 6 && GT.MARKS.length <= 8);
  for (const land in GT.BIOMES) {
    const L = GT.MARKS.filter(k => (GT.BUILDS[k].suits || []).includes(land));
    assert.ok(L.length >= 2, land);
    for (const k of L) assert.match(GT.BUILDS[k].line, words[land], k);
  }
  for (const k of GT.MARKS) {
    const b = GT.BUILDS[k];
    assert.ok(b.star[0] >= 1 && b.star[0] <= 4 && b.cost[0] > 0 && b.keep[0] > 0 && b.look > 0 && b.draw > 0, k);
    assert.ok(!/[!\u2014]/.test(b.line), k);
  }
  const by = GT.MARKS.map(k => GT.BUILDS[k]).sort((a, b) => a.cost[0] - b.cost[0]);
  for (let i = 1; i < by.length; i++) assert.ok(by[i].star[0] >= by[i - 1].star[0] && by[i].draw >= by[i - 1].draw, by[i].name);
});

test('there is one of each at most, and it can be undone or pulled down and built again', () => {
  const W = course(),
    n = W.builds.length;
  put('mill', 33, 66);
  assert.equal(GT.canBuild(W, 'mill', 40, 66, 0), 'You already have one.');
  assert.equal(GT.canBuild(W, 'oak', 40, 66, 0), null);
  GT.undo();
  assert.equal(W.builds.length, n);
  const b = put('mill', 40, 66);
  assert.ok(GT.demolish(b).ok);
  assert.equal(GT.canBuild(W, 'mill', 40, 66, 0), null);
});

test('a landmark lifts the view of the holes near it, more where it suits the land, and less the further off it is', () => {
  const rise = (land, type) => {
    const W = course(land),
      was = W.holes.map(h => GT.rateHole(W, h).beauty);
    put(type, 34, 60);
    return W.holes.map((h, i) => GT.rateHole(W, h).beauty - was[i]);
  };
  const [near, far] = rise('desert', 'arch');
  assert.ok(near > 0.4, `only ${near}`);
  assert.equal(far, 0);
  assert.ok(near > rise('park', 'arch')[0] * 1.3);
  const W = course();
  put('castle', 34, 60);
  let last = 99;
  for (let d = 2; d < 18; d += 2) {
    const v = GT.markView(W, 35.5 + d, 61.5);
    assert.ok(v < last || v === 0);
    last = v;
  }
  assert.equal(last, 0);
  // A row of them is not worth the sum of its parts.
  const one = GT.markView(W, 36, 66);
  put('falls', 34, 68);
  assert.ok(GT.markView(W, 36, 66) < one * 2);
});

test('a lighthouse is at home beside a lake as well as by the sea, and the holes notice when the lake comes or goes', () => {
  assert.ok(GT.markSuits(course('links'), { type: 'light', x: 34, y: 60, rot: 0 }));
  const W = course(),
    b = put('light', 34, 60),
    dry = GT.rateHole(W, W.holes[0]).beauty;
  assert.equal(GT.markSuits(W, b), false);
  assert.ok(GT.paint(GT.brush(39, 61, 5), SURF.WATER).ok);
  assert.equal(GT.markSuits(W, b), true);
  assert.ok(W.holes.every(h => h.stale || !h.rate), 'the holes should be looked at again');
  assert.ok(GT.rateHole(W, W.holes[0]).beauty > dry + 0.2);
});

test('the nearest open hole becomes famous for it, and another one if that hole is closed', () => {
  const W = course(),
    [one, two] = W.holes;
  const b = put('mill', 34, 66);
  assert.equal(GT.fameOf(W, b), one);
  assert.equal(GT.knownFor(W, one), 'Famous for its windmill.');
  assert.equal(GT.knownFor(W, two), '');
  put('phone', 27, 60);
  assert.equal(GT.knownFor(W, one), 'Famous for its windmill and telephone box.');
  one.open = false;
  assert.equal(GT.fameOf(W, b), null);
  const r = GT.addHole(GT.planHole(W, { tee: { x: 41, y: 78 }, pin: { x: 41, y: 56 } }), 'The New One');
  assert.ok(r.ok, r.why);
  assert.equal(GT.fameOf(W, b), r.hole);
  one.open = true;
  assert.equal(GT.fameOf(W, b), one);
});

test('it brings people while a hole is famous for it, and the Club page says how many', () => {
  const W = course(),
    before = GT.crowdToday(W);
  assert.equal(before.marks, 0);
  const b = put('castle', 34, 60),
    now = GT.crowdToday(W);
  assert.ok(now.marks > 4, `only ${now.marks}`);
  assert.ok(now.golf > before.golf + now.marks - 0.01);
  assert.ok(why(W).includes(`The ruined castle brings in about ${Math.round(now.marks)} people a day.`), why(W).join('\n'));
  const day = GT.golfOn(W, GT.S.day + 1).golf;
  GT.demolish(b);
  assert.ok(GT.golfOn(W, GT.S.day + 1).golf < day - 4, 'the tee sheet of tomorrow should know of it as well');
  assert.equal(GT.crowdToday(W).marks, 0);
});

test('nobody comes to see a landmark that is far from any hole, and the Club page says that too', () => {
  const W = course();
  put('castle', 47, 20);
  assert.equal(GT.crowdToday(W).marks, 0);
  assert.ok(why(W).includes('Nobody comes to see the ruined castle. It is too far from any open hole.'));
});

test('a bad name keeps them away, and the reason fades with it', () => {
  const W = course();
  put('castle', 34, 60);
  const at = rep => {
    W.rep = rep;
    W.rev++;
    GT.S.played += 2;
    return GT.crowdToday(W).marks;
  };
  const good = at(60),
    middling = at(25),
    bad = at(8);
  assert.ok(good > middling * 1.8 && middling > 0, `${good}, ${middling}`);
  assert.equal(bad, 0);
  assert.ok(why(W).includes('People would come to see the ruined castle, but the club has a poor name.'));
});

test('each one after the first brings fewer than it would alone', () => {
  const W = course('mountain'),
    said = type => +/about (\d+) p/.exec(GT.markHere(W, { type, x: 34, y: 60, rot: 0 }))[1];
  const alone = said('balloon');
  put('castle', 34, 66);
  put('falls', 24, 66);
  assert.ok(said('balloon') < alone);
  const all = GT.markDraw(W);
  put('balloon', 34, 60);
  assert.ok(GT.markDraw(W) > all && GT.markDraw(W) - all < alone);
});

test('before it is built the player is told what it would do on that spot, and it comes true', () => {
  const W = course('mountain'),
    b = { type: 'falls', x: 34, y: 60, rot: 0 },
    text = GT.markHere(W, b);
  assert.match(text, /make Hole at 30 famous/);
  put('falls', 34, 60);
  assert.equal(Math.round(GT.markDraw(W)), +/about (\d+) p/.exec(text)[1]);
  assert.match(GT.markHere(W, { type: 'mill', x: 47, y: 20, rot: 0 }), /^Too far/);
});

test('golfers have something to say when they first see one, once each, and may take its picture without holding up play', () => {
  const W = course(),
    h = W.holes[0],
    b = put('light', 33, 77),
    L = send(W, 4).players;
  let n = 0,
    snaps = 0;
  const off = L.map(g => ((g.mood = 50), g));
  for (let k = 0; k < 6; k++) GT.seeMarks(W, off, h);
  for (const g of L) {
    const t = g.thoughts.filter(q => q.key === 'seeLight');
    assert.ok(t.length < 2);
    n += t.length;
    if (g.snap) {
      snaps++;
      assert.ok(GT.dist(g.snap.x, g.snap.y, b.x + 1, b.y + 1) < 0.01);
      let secs = 0;
      while (g.snap && secs < 20) {
        GT.snapping(g, 0.05);
        secs += 0.05;
      }
      assert.ok(secs < 5, 'a picture takes a moment');
    }
  }
  assert.ok(n > 0);
  assert.ok(snaps <= 1);
});

test('a day with landmarks: people see them on their round, some take pictures, and rounds take no longer', () => {
  const day = marks => {
    const W = course();
    if (marks) {
      put('light', 33, 76);
      put('oak', 69, 74);
    }
    GT.R = GT.rng(3);
    GT.demand = () => ({ golf: 30, member: 0, range: 0, family: 0 });
    let seen = 0,
      posed = 0,
      time = 0,
      gone = 0;
    const off = GT.on('leave', e => {
      if (!e.g.card || e.g.card.length < 2) return;
      gone++;
      time += GT.S.played - e.g.came;
    });
    const feel = GT.feel;
    GT.feel = (g, key, ...rest) => {
      const t = feel(g, key, ...rest);
      if (t && /^see[A-Z]/.test(key)) seen++;
      return t;
    };
    const start = GT.S.day;
    for (let k = 0; k < 9000 && GT.S.day === start; k++) {
      GT.step();
      for (const g of GT.golfers) {
        if (g.came === undefined) g.came = GT.S.played;
        if (g.pose === 'photo') posed++;
      }
    }
    off();
    GT.feel = feel;
    return { seen, posed, gone, mean: time / gone };
  };
  const without = day(false),
    having = day(true);
  assert.equal(without.seen + without.posed, 0);
  assert.ok(having.seen > having.gone * 0.4, `${having.seen} of ${having.gone} noticed`);
  assert.ok(having.posed > 20, `${having.posed} moments of posing`);
  assert.ok(having.mean < without.mean * 1.12, `a round took ${having.mean.toFixed(1)} s and not ${without.mean.toFixed(1)}`);
  GT.demand = REAL;
});

test('landmarks are kept in a saved game and in the code of a course', () => {
  const W = course('links');
  put('light', 34, 60);
  put('phone', 27, 60);
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))),
    types = S.sites[0].builds.map(b => b.type);
  assert.ok(types.includes('light') && types.includes('phone'));
  // The place of a kind in the list is what a code says, so nothing in it may ever move.
  const back = GT.readCode(GT.shareCode(W)).builds.map(b => [b.type, b.x, b.y]);
  for (const b of W.builds) assert.ok(back.some(q => q[0] === b.type && q[1] === b.x && q[2] === b.y), b.type);
  assert.deepEqual(GT.MARKS, ['phone', 'oak', 'arch', 'mill', 'balloon', 'light', 'castle', 'falls']);
});
