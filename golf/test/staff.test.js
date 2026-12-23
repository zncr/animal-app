// Greenkeepers, marshals and drinks carts, and the grass they look after.
const test = require('node:test'),
  assert = require('node:assert'),
  GT = require('./load.js');

// n holes side by side on flat ground.
function course(n) {
  GT.R = GT.rng(21);
  GT.newGame({ biome: 'park', seed: 5 });
  GT.lock = 0;
  const W = GT.W,
    F = GT.SURF;
  GT.S.money = 1e6;
  W.own.fill(1);
  W.h.fill(1);
  W.o.fill(0);
  W.stars = 2;
  for (let i = 0; i < W.s.length; i++) if (W.s[i] !== F.FLOOR) W.s[i] = F.ROUGH;
  for (let k = 0; k < n; k++) {
    const x = 6 + (k % 6) * 15,
      y = 6 + Math.floor(k / 6) * 26,
      r = GT.addHole(
        GT.planHole(W, {
          tee: { x, y },
          pin: { x: x + (k % 2 ? 3 : 0), y: y + (k % 2 ? 20 : 30) > 88 ? y + 20 : y + (k % 2 ? 20 : 30) },
          bunkers: 2,
        }),
      );
    assert.ok(r.ok, r.why);
  }
  GT.rateCourse(W);
  return W;
}
const days = n => {
  for (let k = 0; k < 3600 * n; k++) GT.step();
};

test('without greenkeepers the grass wears out within two weeks but never quite dies', () => {
  const W = course(3),
    at = [GT.courseCondition(W)];
  assert.ok(at[0] > 0.8);
  days(7);
  at.push(GT.courseCondition(W));
  days(7);
  at.push(GT.courseCondition(W));
  assert.ok(at[1] < 0.75 && at[2] < 0.45 && at[2] < at[1], 'grass ' + at.join());
  const left = [...W.g].filter((g, i) => W.s[i] === GT.SURF.GREEN);
  assert.ok(left.reduce((a, g) => a + g, 0) / left.length > 15);
});

test('one decent greenkeeper manages about four holes, and not nine', () => {
  let W = course(4);
  let r = GT.hire('green');
  assert.ok(r.ok);
  r.staff.skill = 0.5;
  days(10);
  const four = GT.courseCondition(W);
  assert.ok(four > 0.68, 'four holes ' + four);
  W = course(9);
  r = GT.hire('green');
  r.staff.skill = 0.5;
  days(10);
  const nine = GT.courseCondition(W);
  assert.ok(nine < four - 0.08 && nine < 0.75, `nine holes ${nine}, four ${four}`);
});

test('a better greenkeeper gets better grass, and a zone keeps them on their holes', () => {
  const W = course(4),
    r = GT.hire('green');
  r.staff.skill = 0.9;
  const only = W.holes.slice(0, 1).map(h => h.id);
  GT.zone(r.staff, only);
  assert.deepEqual(r.staff.zone, only);
  days(8);
  assert.ok(GT.condition(W, W.holes[0]) > 0.9);
  assert.ok(GT.condition(W, W.holes[3]) < 0.6);
  GT.dropHole(W.holes[0]);
  assert.equal(r.staff.zone, 'all', 'a zone with no holes left becomes everywhere');
});

test('what a greenkeeper does first is done first, and the rest still gets done', () => {
  const W = course(4),
    s = GT.hire('green').staff;
  s.skill = 0.7;
  assert.equal(s.first, 'any');
  assert.ok(!GT.setFirst(s, 'gnomes').ok);
  W.g.fill(200);
  for (const [first, kind] of [
    ['fairway', 'FAIRWAY'],
    ['sand', 'SAND'],
    ['green', 'GREEN'],
  ]) {
    assert.ok(GT.setFirst(s, first).ok);
    W.g.fill(150);
    days(0.02);
    GT.crew[0].job = GT.crew[0].round = null;
    for (const h of W.holes) h.setup = GT.S.day;
    W.sick = [];
    const seen = [],
      sys = GT.systems.find(q => q.name === 'staff');
    GT.S.tod = 9;
    for (let k = 0; k < 900 && seen.length < 3; k++) {
      const c = GT.crew[0],
        was = c.pose;
      sys.step(0.05, W);
      if (c.pose === 'work' && was !== 'work') seen.push(GT.surfAt(W, c.x, c.y));
    }
    const okay = first === 'green' ? [GT.SURF.GREEN, GT.SURF.TEE] : [GT.SURF[kind]];
    assert.ok(seen.length === 3 && seen.every(v => okay.includes(v)), first + ' ' + seen);
  }
  days(3);
  assert.ok(GT.courseCondition(W) > 0.6);
});

test('every morning each hole is set up: a new hole in the green, bunkers raked, and the marks left alone', () => {
  const W = course(4);
  GT.hire('green');
  GT.hire('green');
  const was = W.holes.map(h => ({ pin: h.pin, par: h.par, rate: h.rate, stale: !!h.stale }));
  assert.ok(GT.careToday(W).every(q => q.done === 0 || q.key === 'fairway'));
  let cut = 0;
  const said = new Set(),
    off = GT.on('pin', h => {
      cut++;
      assert.equal(GT.surfAt(W, h.pin.x, h.pin.y), GT.SURF.GREEN);
      assert.ok(!GT.groups.some(g => g.h === h), 'never while people are playing it');
    });
  for (let k = 0; k < 2400; k++) {
    GT.step();
    const c = GT.crew[0];
    if (c.job) {
      assert.ok(['hole', 'mow', 'rake', 'water', 'mend', 'leaves', 'treat', 'clean'].includes(c.job.kind));
      said.add(GT.jobText(c));
    }
  }
  assert.ok(W.holes.every(h => h.setup === GT.S.day));
  W.holes.forEach((h, i) => {
    assert.equal(h.par, was[i].par);
    assert.equal(h.rate, was[i].rate);
    assert.equal(!!h.stale, was[i].stale);
    assert.ok(Math.abs(GT.lineLength(h.line) - h.len) < 1e-6);
  });
  const care = Object.fromEntries(GT.careToday(W).map(q => [q.key, q]));
  assert.equal(care.hole.done, 4);
  assert.equal(care.green.of, 4);
  assert.equal(care.sand.done, care.sand.of);
  assert.ok(
    [...said].some(t => /^Cutting a new hole on the \d(st|nd|rd|th)$/.test(t)),
    [...said].join(),
  );
  days(3);
  off();
  // A flag stays where it is on a day when people are already playing the hole, so not every hole gets a new one each day.
  assert.ok(cut > 4 && cut <= 16, `flags moved in four days on four holes: ${cut}`);
  assert.ok(GT.careToday(W).find(q => q.key === 'fairway').done >= 2);
});

test('greens on holes nobody has set up wear faster', () => {
  const run = set => {
    const W = course(2);
    W.g.fill(230);
    for (let d = 0; d < 3; d++)
      for (let k = 0; k < 3600; k++) {
        for (const h of W.holes) h.setup = set ? GT.S.day : -1;
        GT.step();
      }
    let a = 0,
      n = 0;
    for (let i = 0; i < W.s.length; i++)
      if (W.s[i] === GT.SURF.GREEN) {
        a += W.g[i];
        n++;
      }
    return 230 - a / n;
  };
  const kept = run(true),
    left = run(false);
  assert.ok(left > kept * 1.2 && left < kept * 1.6, `${left} against ${kept}`);
});

test('aerating: refused for good reasons, bumpy for two days, then tougher greens', () => {
  const W = course(3);
  assert.match(GT.aerateWhyNot(W), /need a greenkeeper/);
  GT.hire('green');
  assert.equal(GT.aerateWhyNot(W), null);
  W.stats.days = 20;
  assert.equal(GT.airState(W).key, 'soon');
  W.stats.days = 40;
  assert.equal(GT.airState(W).key, 'due');
  const had = GT.S.money,
    fee = GT.feeFair(W),
    r = GT.aerate(W);
  assert.ok(r.ok);
  assert.equal(GT.S.money, had - r.cost);
  assert.ok(GT.healing(W) > 0.98);
  assert.ok(GT.feeFair(W) < fee);
  assert.equal(GT.airState(W).key, 'healing');
  assert.ok(!GT.aerate(W).ok);
  GT.S.day += 1;
  assert.ok(GT.healing(W) > 0.3 && GT.healing(W) < 0.7);
  GT.S.day += 2;
  assert.equal(GT.healing(W), 0);
  assert.equal(GT.airState(W).key, 'fine');
  assert.match(GT.aerateWhyNot(W), /only 3 days ago/);
  GT.S.day += 7;
  W.event = { state: 'booked', day: GT.S.day + 2 };
  assert.match(GT.aerateWhyNot(W), /tournament/);
  W.event = null;
  assert.equal(GT.aerateWhyNot(W), null);
  const wear = tined => {
    const V = course(2);
    V.g.fill(230);
    V.stats.days = 56;
    if (tined) V.tined = GT.S.day;
    days(3);
    let a = 0,
      n = 0;
    for (let i = 0; i < V.s.length; i++)
      if (V.s[i] === GT.SURF.GREEN) {
        a += V.g[i];
        n++;
      }
    return 230 - a / n;
  };
  assert.ok(wear(true) < wear(false) * 0.75);
});

test('fungus gets worse until a greenkeeper treats it', () => {
  let W;
  const run = ill => {
    W = course(3);
    const h = W.holes[1];
    if (ill) W.sick = [{ hole: h.id, v: 0.3 }];
    W.g.fill(230);
    days(2);
    return GT.condition(W, h);
  };
  const well = run(false),
    ill = run(true);
  assert.ok(W.sick[0].v > 0.5);
  assert.ok(ill < well - 0.03, `${ill} against ${well}`);
  W = course(3);
  GT.hire('green');
  W.sick = [{ hole: W.holes[1].id, v: 0.3 }];
  let seen = '';
  for (let k = 0; k < 3000; k++) {
    GT.step();
    const j = GT.crew[0].job;
    if (j && j.kind === 'treat') seen = GT.jobText(GT.crew[0]);
  }
  assert.equal(seen, 'Treating fungus on the 2nd');
  assert.equal(W.sick.length, 0);
});

test('a mower garage makes the same person do much more, and riding is for grass only', () => {
  const run = lvl => {
    const W = course(8);
    GT.hire('green').staff.skill = 0.5;
    if (lvl) {
      const p = W.holes[0].pin,
        r = GT.addBuild(W, 'shed', 45, 90, 0);
      assert.ok(r);
      W.builds.find(b => b.type === 'shed').lvl = lvl;
    }
    let rode = 0,
      foot = 0;
    for (let k = 0; k < 3600 * 8; k++) {
      GT.step();
      const c = GT.crew[0];
      if (c.pose === 'work') {
        if (c.ride) {
          rode++;
          assert.notEqual(GT.surfAt(W, c.x, c.y), GT.SURF.SAND);
        } else foot++;
      }
    }
    return { c: GT.courseCondition(W), rode, foot };
  };
  const hand = run(0),
    ride = run(1),
    fleet = run(2);
  assert.equal(hand.rode, 0);
  assert.ok(ride.rode > 0 && ride.foot > 0);
  assert.ok(ride.c > hand.c + 0.03, `${ride.c} against ${hand.c}`);
  assert.ok(fleet.c >= ride.c - 0.01, `${fleet.c} against ${ride.c}`);
});

test('fast greens wear faster than slow ones', () => {
  const run = cut => {
    const W = course(2);
    GT.setCut(W, cut); // by hand, or Morag would change it back
    W.g.fill(230);
    days(4);
    let a = 0,
      n = 0;
    for (let i = 0; i < W.s.length; i++)
      if (W.s[i] === GT.SURF.GREEN) {
        a += W.g[i];
        n++;
      }
    return 230 - a / n;
  };
  const slow = run(0),
    usual = run(1),
    fast = run(2);
  assert.ok(slow < usual * 0.88 && fast > usual * 1.2, [slow, usual, fast].join());
});

test('sprinklers keep grass alive in dry weather', () => {
  const W = course(2),
    a = W.holes[0],
    b = W.holes[1];
  W.g.fill(230);
  for (let y = 8; y < 40; y += 8) GT.addBuild(W, 'sprink', 9, y, 0);
  GT.freshen(W, a);
  const sky = W.sky;
  for (let d = 0; d < 6; d++) {
    sky.damp = 0;
    days(1);
  }
  assert.ok(GT.condition(W, a) > GT.condition(W, b) + 0.05, GT.condition(W, a) + ' against ' + GT.condition(W, b));
});

test('messes are cleared up and the picture is told about changed grass, gently', () => {
  const W = course(3);
  GT.hire('green');
  const p = W.holes[1].pin;
  W.mess = [{ id: 1, kind: 'hole', x: p.x, y: p.y, day: 0 }];
  let told = 0;
  const off = GT.on('turf', b => {
    told++;
    assert.ok(b.x1 >= b.x0 && b.y1 >= b.y0 && b.x1 - b.x0 < 16);
  });
  let gone = false;
  const o2 = GT.on('mess', d => {
    if (d.gone) gone = true;
  });
  days(1);
  off();
  o2();
  assert.ok(gone);
  assert.ok(!W.mess.some(q => q.id === 1));
  assert.ok(told > 3 && told < 200, 'told ' + told);
});

test('hiring and firing: reasons, limits, and the last day is paid', () => {
  const W = course(1);
  W.stars = 1;
  assert.match(GT.hire('cart').why, /Needs 2 stars/);
  W.stars = 2;
  assert.ok(GT.hire('cart').ok);
  const s = GT.hire('marshal').staff;
  assert.equal(s.wage, GT.STAFF.marshal.wage);
  assert.equal(GT.crew.length, 2);
  GT.S.tod = 15;
  const had = GT.S.money;
  assert.ok(GT.fire(s).ok);
  assert.equal(GT.S.money, had - s.wage);
  assert.equal(GT.crew.length, 1);
  assert.ok(!GT.fire(s).ok);
  for (let k = 0; k < 12; k++) assert.ok(GT.hire('green').ok);
  assert.match(GT.hire('green').why, /as many as you can have/);
});

test('staff get better and dearer with the weeks', () => {
  const W = course(1),
    s = GT.hire('green').staff,
    skill = s.skill,
    wage = s.wage;
  for (let k = 0; k < 20; k++) GT.emit('weekEnd', k);
  assert.ok(s.skill > skill + 0.1 && s.skill < 1);
  assert.ok(s.wage > wage && s.wage < wage * 2);
  assert.equal(W.staff.length, 1);
});

test('a drinks cart finds a thirsty golfer', () => {
  const W = course(2);
  GT.hire('cart');
  const W0 = GT.golfers,
    t = W.holes[0].tee;
  const g = { kind: 'visitor', x: t.x, y: t.y, mood: 50, need: { drink: 95, food: 60, rest: 10 }, spent: 0, thoughts: [], group: { players: [] } };
  W0.push(g);
  const cart = GT.crew[0],
    sys = GT.systems.find(s => s.name === 'staff');
  GT.S.tod = 12;
  for (let k = 0; k < 900 && !g.spent; k++) sys.step(0.05, W);
  W0.splice(W0.indexOf(g), 1);
  assert.ok(g.spent > 0 && g.need.drink < 40 && g.mood > 50);
  assert.ok(GT.S.today.food > 0);
  assert.equal(cart.pose, 'drive');
});

test('golf pros stand where pros.js wants them and vanish while away', () => {
  const W = course(1),
    was = GT.proPost,
    p = W.holes[0].tee;
  GT.proPost = () => ({ x: p.x, y: p.y, face: 1 });
  const s = {
    id: 999,
    kind: 'pro',
    name: 'Rex Thwack',
    look: {},
    skill: 0.9,
    best: 'putt',
    trait: 'zen',
    fame: 10,
    reach: 1,
    lessons: 0,
    earned: 0,
    wins: 0,
    plays: true,
    wage: 400,
    zone: 'all',
    since: 0,
    away: null,
  };
  W.staff.push(s);
  try {
    days(0.3);
    const c = GT.crew.find(q => q.staff === s);
    assert.ok(c, 'a new pro turns up');
    assert.ok(GT.dist(c.x, c.y, p.x, p.y) < 1);
    assert.ok(['look', 'wave'].includes(c.pose));
    s.away = { key: 'x', back: 9 };
    days(0.02);
    assert.ok(!GT.crew.some(q => q.staff === s));
    const w = s.wage;
    GT.emit('weekEnd', 1);
    assert.equal(s.wage, w);
    assert.ok(GT.dayCosts(W).wages >= 400);
  } finally {
    if (was) GT.proPost = was;
    else delete GT.proPost;
    W.staff = W.staff.filter(q => q !== s);
  }
});

test('a pro giving a lesson at the driving range gets to the pupil', () => {
  const W = course(2);
  GT.addBuild(W, 'range', 70, 60, 0);
  W.rep = 90;
  GT.S.money = 1e6;
  assert.ok(GT.hirePro(GT.proOffers()[0]).ok);
  const far = [],
    off = GT.on('lesson', d => {
      const c = GT.crew.find(q => q.staff === d.s);
      far.push(c ? GT.dist(c.x, c.y, d.g.x, d.g.y) : 99);
    });
  for (let d = 0; d < 6 && far.length < 8; d++) days(1);
  off();
  assert.ok(far.length >= 4, 'lessons: ' + far.length);
  assert.ok(
    far.every(v => v < 2),
    far.map(v => v.toFixed(1)).join(),
  );
});

test('the staff cost little to run', () => {
  const W = course(18 > 12 ? 12 : 18);
  for (let k = 0; k < 4; k++) GT.hire('green');
  GT.hire('marshal');
  GT.hire('cart');
  const sys = GT.systems.find(s => s.name === 'staff'),
    t0 = process.hrtime.bigint();
  GT.S.tod = 9;
  for (let k = 0; k < 2400; k++) sys.step(0.05, W);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 2400;
  assert.ok(ms < 0.5, ms + ' ms a step');
});
