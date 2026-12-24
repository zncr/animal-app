// The people on the course: that they come, pay, play, stop, moan and go home, and never get stuck, whatever happens to the land.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
const BUBBLES = ['happy', 'cross', 'food', 'drink', 'toilet', 'rest', 'money', 'flower', 'water', 'sand', 'tree', 'clock', 'star', 'heart', 'ball', 'sun',
'rain', 'zzz',
  'trophy', 'sad', 'wow', 'bird', 'grass'];
const OWN = {}; for (const k of ['demand', 'findLesson', 'endLesson', 'dropLesson', 'shopSale', 'feeNow', 'feeWhen', 'feeFair', 'healing']) OWN[k] = GT[k];

// A flat field near the clubhouse with n short holes, and as many people as the test asks for.
function course(n, golf) {
  Object.assign(GT, OWN); GT.R = GT.rng(7); GT.newGame({ biome: 'park', seed: 5, mode: 'sandbox' }); const W = GT.W; W.own.fill(1); W.h.fill(1); W.o.fill(0);
  for (let i = 0; i < N * N; i++) if (W.s[i] !== SURF.FLOOR && W.s[i] !== SURF.PATH) W.s[i] = SURF.ROUGH;
  GT.reindex(W);
  for (let k = 0; k < n; k++) {
    const x = 16 + k * 9, far = 80 - (k % 3 === 1 ? 14 : 24), a = { x, y: 80 }, b = { x, y: far },
      r = GT.addHole(GT.planHole(W, k % 2 ? { tee: b, pin: a } : { tee: a, pin: b }), 'Hole ' + (k + 1));
    assert.ok(r.ok, r.why);
  }
  W.fee = Math.max(1, Math.floor(GT.feeFair(W) * 0.85)); GT.demand = () => ({ golf: golf || 0, member: 0, range: 0, family: 0 }); return W;
}
function put(W, type, x, y) { const r = GT.build(type, x, y, 0); assert.ok(r.ok, r.why); return W.builds[W.builds.length - 1]; }
const until = (tod, each) => { const day = GT.S.day; for (let k = 0; k < 9000 && GT.S.day === day && GT.S.tod < tod; k++) { GT.step(); if (each) each(); } };
const nextDay = each => until(99, each);
const heard = (name, f) => { const L = [], off = GT.on(name, e => L.push(e)); f(); off(); return L; };
const send = (W, n, o) => GT.spawnGroup(Object.assign({ kind: 'visitor', players: Array.from({ length: n }, () => GT.newPerson()),
  holes: W.holes.map(h => h.id) }, o));

// Watches everyone, and complains about jumps, frozen people and people inside each other.
function watcher() {
  const last = new Map(), w = { jump: 0, longest: 0, where: '', close: 0, seen: 0 };
  w.look = () => {
    const L = GT.golfers;
    for (const g of L) {
      assert.ok(Number.isFinite(g.x + g.y + g.face + g.mood), `${g.name} has a broken number while ${g.state}`); assert.ok(GT.inside(g.x, g.y), 'off the map');
      w.seen++;
      const p = last.get(g.id); if (p) w.jump = Math.max(w.jump, GT.dist(p.x, p.y, g.x, g.y)); last.set(g.id, { x: g.x, y: g.y });
      const age = GT.S.played - g.since; if (age > w.longest) { w.longest = age; w.where = `${g.group.state}/${g.state}`; }
    }
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (Math.abs(L[i].x - L[j].x) < 0.04
      && Math.abs(L[i].y - L[j].y) < 0.04) w.close++;
  };
  w.check = () => {
    assert.ok(w.jump < 0.6, `somebody jumped ${w.jump.toFixed(2)} squares`); assert.ok(w.longest < 80, `${w.longest.toFixed(0)} seconds in ${w.where}`);
    assert.ok(w.close <= w.seen * 0.002, `${w.close} times two people stood in one place`); assert.equal(GT.golfers.length, 0);
    assert.equal(GT.groups.length, 0);
  };
  return w;
}

test('there are plenty of thoughts, each with a picture the game can draw', () => {
  const lines = [];
  for (const [k, t] of Object.entries(GT.THOUGHTS)) {
    assert.ok(BUBBLES.includes(t.kind), `${k}: ${t.kind}`); assert.ok(t.lines.length, k); lines.push(...t.lines);
  }
  assert.ok(lines.length >= 200, `${lines.length} lines`); assert.equal(new Set(lines).size, lines.length, 'a line is used twice');
  for (const s of lines.filter(q => !/^\{\w+\}$/.test(q))) { assert.ok(!/\p{Extended_Pictographic}|!!|[A-Z]{5,}/u.test(s), s); assert.ok(s.length < 130, s); assert.match(s, /[.?]$/); }
});

test('a feeling moves the mood, says why, and is not repeated straight away', () => {
  const g = send(course(1), 1).players[0]; g.mood = 60; const t = GT.feel(g, 'awful', undefined, { hole: 'The Long One' }); assert.ok(g.mood < 60);
  assert.equal(g.thoughts[0], t);
  assert.ok(!/[{}]/.test(t.t)); assert.equal(GT.feel(g, 'awful'), null); assert.equal(GT.causes.awful.n, 1); assert.ok(GT.causes.awful.sum < 0);
  for (const k in GT.THOUGHTS) GT.feel(g, k); assert.ok(g.thoughts.length <= 12); assert.ok(g.mood >= 0 && g.mood <= 100);
  for (const m of [0, 30, 55, 80, 100]) assert.ok(GT.moodWords(m));
});

test('visitors come in by the gate, pay, play what they paid for, and go home', () => {
  const W = course(3, 4), w = watcher(), come = [];
  const gone = heard('leave', () => come.push(...heard('arrive', () => nextDay(() => {
    w.look(); for (const g of GT.golfers) g.from = g.from || { x: g.x, y: g.y };
  }))));
  assert.ok(gone.length >= 8, `only ${gone.length} people`); assert.equal(gone.length, come.length); w.check();
  assert.ok(gone.every(({ g }) => GT.dist(g.from.x, g.from.y, W.gate.x + 1, N) < 2.5), 'somebody did not arrive at the gate');
  const played = gone.map(e => e.g).filter(g => g.card.length); assert.ok(played.length >= gone.length * 0.6, 'most people should get a game');
  for (const g of played) {
    assert.ok(g.paid > 0 && g.spent >= g.paid, `${g.name} paid ${g.paid}`); assert.ok(g.best && g.worst && g.best.n - g.best.par <= g.worst.n - g.worst.par);
    for (const c of g.card) assert.ok(c.n >= 1 && c.n <= c.par + 5);
  }
  assert.equal(W.holes.reduce((a, h) => a + h.play.n, 0), played.reduce((a, g) => a + g.card.length, 0));
  assert.ok(W.holes.every(h => h.play.n > 0), 'a hole nobody played');
});

test('the same seed gives the same day', () => {
  const day = () => {
    course(2, 4); return heard('leave', () => nextDay()).map(({ g }) => `${g.name} ${g.mood.toFixed(6)} ${g.spent} ${g.card.map(c => c.n)}`).join('; ');
  };
  const a = day(); assert.ok(a.length > 50); assert.equal(day(), a);
});

test('a strong pair is quicker round a hole than a weak four, and neither takes all day', () => {
  const time = (n, skill) => {
    const W = course(3); let secs = 0, k = 0;
    for (let d = 0; d < 12; d++) {
      for (const e of heard('groupHole', () => {
        send(W, n, { players: Array.from({ length: n }, () => ({ name: 'A', skill, reach: 0.71 + skill * 0.26 })) }); nextDay();
      })) { secs += e.secs; k++; }
    }
    assert.ok(k >= 6); return secs / k;
  };
  const quick = time(2, 0.85), slow = time(4, 0.12); assert.ok(quick > 7 && quick < 20, `strong pair ${quick.toFixed(1)} s`);
  assert.ok(slow > quick * 1.15 && slow < 55, `weak four ${slow.toFixed(1)} s, strong pair ${quick.toFixed(1)} s`);
});

test('good players notice when beginners hold them up', () => {
  const W = course(1), of = (n, skill) => ({ players: Array.from({ length: n }, () => ({ name: 'A', skill, reach: 0.9 })) }); let fast = null;
  const slow = [1, 2, 3].map(() => send(W, 4, of(4, 0.02)));
  nextDay(() => { if (!fast && slow.every(q => q.h && q.state !== 'totee')) fast = send(W, 2, of(2, 0.85)).players.slice(); });
  assert.ok(fast.some(g => g.felt.slowAhead !== undefined)); assert.ok(fast[0].waited > 15, `${fast[0].waited} minutes`);
});

test('people hit about as far as real golfers of their handicap, and are mostly high handicaps', () => {
  course(1); GT.W.stars = 1; const L = Array.from({ length: 600 }, () => GT.newPerson()), mean = f => L.reduce((a, g) => a + f(g), 0) / L.length;
  const hcp = mean(g => GT.hcpOf(g.skill)); assert.ok(hcp > 19 && hcp < 26, `a typical visitor plays off ${hcp.toFixed(1)}`);
  assert.ok(Math.abs(mean(g => g.reach - GT.reachOf(g.skill))) < 0.01);
  assert.ok(L.some(g => g.reach > GT.reachOf(g.skill) + 0.04) && L.some(g => g.reach < GT.reachOf(g.skill) - 0.04));
});

test('trolleys are hired by some, paid for once, quicker to walk with and easier on the legs', () => {
  const W = course(3, 6), b = put(W, 'trolley', 24, 84), all = new Set(); let done = 0;
  for (let k = 0; k < 4; k++) done += heard('leave', () => nextDay(() => { for (const g of GT.golfers) all.add(g); })).length;
  const L = [...all].filter(g => g.card.length), got = L.filter(g => g.trolley); assert.ok(done > 30);
  assert.ok(got.length > L.length * 0.12 && got.length < L.length * 0.6, `${got.length} of ${L.length}`);
  assert.equal(b.cash, got.length * GT.stat(b, 'take')); assert.ok(got.some(g => g.felt.trolley !== undefined));
  assert.ok(L.some(g => !g.trolley && got.some(q => q.group === g.group)), 'not everybody in a group wants one');
  const far = trolley => { const g = send(W, 1, { players: [{ name: 'A', skill: 0.5,
  reach: 0.9 }] }).players[0]; g.trolley = trolley; g.pace = 1; g.tick = GT.S.played + 0.3;
    Object.assign(g.need, { rest: 0, food: 0, drink: 0, toilet: 0 }); let d = 0, x = g.x, y = g.y;
    // Only the walk up to the gate counts, not standing there to pay.
    for (let k = 0; k < 40; k++) { GT.step(); if (k < 12) d += GT.dist(x, y, g.x, g.y); x = g.x; y = g.y; } const rest = g.need.rest; GT.clearCourse(true); return { d,
    rest }; };
  GT.demand = () => ({ golf: 0, member: 0, range: 0, family: 0 }); GT.clearCourse(true); const on = far(true), off = far(false);
  assert.ok(on.d > off.d * 1.05, `${on.d.toFixed(1)} and ${off.d.toFixed(1)}`); assert.ok(on.rest < off.rest * 0.8);
});

test('golfers say something about aerated greens, fungus and a course set up that morning', () => {
  const play = change => {
    const W = course(2); W.g.fill(230); change(W); const L = send(W, 4).players.slice(); nextDay(); return new Set(L.flatMap(g => Object.keys(g.felt)));
  };
  assert.ok(play(() => { GT.healing = () => 0.9; }).has('tined'));
  assert.ok(play(W => { W.sick = [{ hole: W.holes[0].id, v: 0.5 }]; GT.healing = () => 0; }).has('fungus'));
  let fresh = 0;
  for (let k = 0; k < 6; k++) if (play(W => {
    GT.healing = () => 0; delete W.sick; W.holes.forEach(h => { h.setup = GT.S.day; }); GT.R = GT.rng(20 + k);
  }).has('freshCut')) fresh++;
  assert.ok(fresh >= 1);
  const dull = play(W => { GT.healing = () => 0; delete W.sick; W.holes.forEach(h => { h.setup = GT.S.day - 1; }); });
  for (const k of ['tined', 'fungus', 'freshCut']) assert.ok(!dull.has(k), k);
});

test('a hole closed or removed in the middle of a round leaves nobody behind', () => {
  for (const spoil of [W => { W.holes[1].open = false; }, W => GT.dropHole(W.holes[1]), W => { while (W.holes.length) GT.dropHole(W.holes[0]); }]) {
    const W = course(3, 6), w = watcher(); until(10, w.look); assert.ok(GT.groups.some(q => q.state === 'play')); spoil(W); nextDay(w.look); w.check();
  }
});

test('water and walls that appear underfoot are walked out of', () => {
  const W = course(3, 6), w = watcher(), wet = () => GT.golfers.filter(g => GT.surfAt(W, g.x, g.y) === SURF.WATER).length; until(9.5, w.look);
  for (const g of GT.golfers.slice(0, 4)) GT.paint(GT.brush(g.x, g.y, 3), SURF.WATER);
  assert.ok(wet() > 0); until(10.3, w.look); assert.equal(wet(), 0, 'somebody is still in the water');
  for (const g of GT.golfers.slice(0, 5)) GT.build('toilet', Math.floor(g.x), Math.floor(g.y), 0); nextDay(w.look); w.check();
});

test('a clubhouse nobody can reach sends people home cross, and nobody pays', () => {
  const W = course(2, 5), c = W.builds[0], [cw, cd] = GT.footprint(c);
  for (let y = c.y - 2; y < c.y + cd + 2; y++) for (let x = c.x - 2; x < c.x + cw + 2; x++) if (GT.inside(x, y)
    && (y === c.y - 2 || y === c.y + cd + 1 || x === c.x - 2 || x === c.x + cw + 1)) W.s[y * N + x] = SURF.WATER;
  W.rev++; const w = watcher(), gone = heard('leave', () => nextDay(w.look)); assert.ok(gone.length > 3); w.check();
  assert.ok(gone.every(({ g }) => g.spent === 0 && g.felt.moat !== undefined));
});

test('a silly price turns people away and a bargain cheers them up', () => {
  const day = k => {
    const W = course(2, 5); GT.feeNow = () => GT.feeFair(W) * k; GT.feeWhen = () => 1; const L = heard('leave', () => nextDay()).map(e => e.g);
    return { mood: L.reduce((a, g) => a + g.mood, 0) / L.length, away: L.filter(g => g.felt.tooDear !== undefined).length / L.length };
  };
  const low = day(0.6), high = day(2); assert.ok(low.mood > high.mood + 10, `${low.mood} and ${high.mood}`); assert.equal(low.away, 0);
  assert.ok(high.away > 0.25);
});

test('the fee is the one for that hour, fixed at the desk, and judged against what the hour is worth', () => {
  const W = course(2); GT.feeFair = () => 14; GT.feeNow = () => GT.S.tod < 12 ? 7 : 14; GT.feeWhen = () => GT.S.tod < 12 ? 0.5 : 1;
  const early = send(W, 1, { holes: [] }).players[0]; until(12); const late = send(W, 1, { holes: [] }).players[0]; nextDay();
  assert.equal(early.paid % 7, 0); assert.ok(early.paid > 0); assert.equal(late.paid % 14, 0); assert.ok(late.paid > 0);
  assert.ok(Math.abs(early.saw.ratio - late.saw.ratio) < 1e-9, 'half the price at half the worth is the same deal');
});

test('people in need stop at a snack bar, pay there, and feel better for it', () => {
  const W = course(2), b = put(W, 'snack', 22, 82), L = send(W, 2).players.slice(); for (const g of L) { g.need.food = 90; g.need.toilet = 0; } nextDay();
  assert.ok(b.cash > 0); assert.ok(L.some(g => g.felt.fed !== undefined)); assert.ok(L.every(g => g.need.food < 60));
});

test('at the range everybody has a mat, and a spare one is waited for', () => {
  const W = course(1); W.holes.length = 0; const b = put(W, 'range', 60, 20); GT.demand = () => ({ golf: 0, member: 0, range: 9, family: 0 });
  GT.findLesson = null; let most = 0, wait = 0;
  nextDay(() => {
    const on = GT.golfers.filter(g => g.state === 'use' && !g.goal && g.spot.b === b), mats = on.filter(g => g.spot.slot < 6);
    most = Math.max(most, mats.length); wait += on.length - mats.length; assert.equal(new Set(on.map(g => g.spot.slot)).size, on.length, 'two on one mat');
    for (const g of mats) assert.ok(g.x > b.x && g.x < b.x + 7 && g.y > b.y + 20 && g.y < b.y + 21, 'not on a mat');
  });
  assert.equal(most, 6); assert.ok(wait > 0); assert.ok(b.cash > 0);
});

test('professionals and your own golfer play on: no paying, no stopping, no leaving early', () => {
  for (const kind of ['pro', 'you']) {
    const W = course(3), b = put(W, 'snack', 22, 82), card = []; let done = 0;
    const grp = send(W, 1,
      { kind, players: [{ name: 'Ada', skill: 0.7, reach: 1.01, look: {} }], start: 1, onHole: (g, h, n) => card.push([h.id, n]), onDone: () => done++ }),
      g = grp.players[0];
    const left = heard('leave', () => nextDay(() => {
      assert.notEqual(grp.state, 'stop'); GT.sky = { kind: 'storm', rain: 1, temp: 8, wind: 10, cloud: 1, dir: 0 };
    }));
    assert.equal(left.length, 0); assert.equal(done, 1); assert.equal(b.cash, 0);
    assert.deepEqual(card.map(c => c[0]), [1, 2, 0].map(k => W.holes[k].id)); assert.ok(card.every(c => c[1] > 0)); assert.equal(g.spent, 0);
    assert.equal(g.skill, 0.7); assert.equal(g.reach, 1.01); assert.equal(GT.golfers.length, 0);
  }
});

test('a lesson is walked to, given once, and dropped if the building goes', () => {
  for (const gone of [false, true]) {
    const W = course(2), b = put(W, 'putt', 24, 84); let booked = 0, ended = 0, dropped = 0, far = 99;
    GT.findLesson = g => booked++ ? null : (g.lesson = { pro: { name: 'Morag', fame: 10, skill: 0.5, trait: 'patient' }, b, price: 30, g });
    GT.endLesson = (g, q) => { ended++; q.g.lesson = null; far = GT.dist(g.x, g.y, b.x + 2, b.y + 2); }; GT.dropLesson = q => { dropped++; q.g.lesson = null; };
    const grp = send(W, 2, { holes: [] }), L = grp.players.slice(); let cut = false;
    nextDay(() => { if (gone && !cut && grp.state === 'stop' && L.some(g => g.state === 'use')) { cut = true; GT.demolish(b); } }); assert.ok(booked >= 1);
    assert.deepEqual([ended, dropped], gone ? [0, 1] : [1, 0]); assert.ok(L.every(g => g.card.length), 'they should still get their game');
    if (!gone) {
      assert.ok(far < 3, `taught ${far.toFixed(1)} squares away`); assert.ok(L.some(g => g.felt.taught !== undefined || g.felt.legend !== undefined));
    }
  }
});

test('the shop is asked once for each customer, and nobody pays twice', () => {
  const W = course(2, 6), b = put(W, 'shop', 24, 84), L = []; GT.findLesson = null;
  GT.shopSale = (g, q) => { assert.equal(q, b); L.push(g); return L.length % 2 ? { key: 'hats', name: 'a hat', sum: 19, dear: false } : null; };
  for (let k = 0; k < 4; k++) nextDay(); assert.ok(L.length >= 3, `${L.length} customers`); assert.equal(new Set(L).size, L.length); assert.equal(b.cash, 0);
  assert.ok(L[0].felt.found !== undefined);
});

test('an opinion comes from what they have met, and agrees with the state of the place', () => {
  const visit = (turf, fee) => {
    const W = course(2); W.g.fill(turf); GT.feeNow = () => GT.feeFair(W) * fee; GT.feeWhen = () => 1; const g = send(W, 1, { holes: [] }).players[0];
    const first = GT.opinion(g); nextDay(() => { W.g.fill(turf); }); return { first, last: Object.fromEntries(GT.opinion(g).map(q => [q.key, q.v])) };
  };
  const good = visit(250, 0.8), poor = visit(30, 1.25); assert.deepEqual(good.first.map(q => q.key), ['holes', 'views', 'grass', 'price', 'pace', 'comforts']);
  assert.ok(good.first.every(q => q.name && q.v === null), 'they have only just come in');
  for (const o of [good.last, poor.last]) for (const k of ['holes', 'views', 'grass', 'price', 'pace']) assert.ok(o[k] >= 0 && o[k] <= 10, `${k} is ${o[k]}`);
  assert.ok(good.last.grass > poor.last.grass + 3); assert.ok(good.last.price > poor.last.price + 3);
});

test('treats cost money, work once, and lift the mood', () => {
  const W = course(2), g = send(W, 2, { holes: [] }).players[0]; assert.equal(GT.treat(g, 'refund').ok, false, 'nothing paid yet'); until(99,
  () => { if (g.card.length && !g.treats.drink) { const cash = GT.S.today.other || 0, paid = g.paid;
    g.mood = 25; g.need.drink = 80; g.lost = 2; let m = g.mood;
    for (const [kind, cost] of [['drink', 5], ['balls', 15], ['refund', paid]]) {
      const r = GT.treat(g, kind); assert.deepEqual([r.ok, r.cost], [true, cost], r.why); assert.ok(g.mood > m, kind); m = g.mood;
      assert.equal(GT.treat(g, kind).ok, false);
    }
    assert.equal(g.need.drink, 0); assert.ok(paid > 0); assert.equal(g.paid, 0); assert.equal(Math.round((GT.S.today.other || 0) - cash),
    -(20 + paid)); assert.equal(GT.opinion(g).find(q => q.key === 'price').v, 10); } }); assert.ok(g.treats.refund);
  const p = send(W, 1, { kind: 'pro' }).players[0]; assert.equal(GT.treat(p, 'drink').ok, false); assert.equal(GT.treat(null, 'drink').ok, false);
  assert.equal(GT.treat(p, 'cake').ok, false); GT.clearCourse(true); assert.equal(GT.treat(g, 'balls').ok, false);
});

test('one golfer can be sent home at any moment while the others play on', () => {
  for (const when of [g => g.state === 'desk', g => g.group.state === 'queue', g => g.state === 'swing', g => g.fly, g => g.group.state === 'play'
  && g.state === 'wait']) {
    const W = course(3), w = watcher(), grp = send(W, 3), L = grp.players.slice(); let out = null;
    const left = heard('leave', () => nextDay(() => {
      w.look(); const g = !out && L.find(when);
      if (g) {
        out = g; const m = g.mood; assert.deepEqual(GT.sendHome(g), { ok: true, why: '' }); assert.ok(g.mood < m - 5); assert.equal(GT.sendHome(g).ok, false);
        assert.equal(GT.doing(g), 'Going home');
      }
    }));
    assert.ok(out); w.check(); assert.equal(left.length, 3); assert.equal(left[0].g, out, 'the one sent home goes first');
    for (const g of L) if (g !== out) assert.equal(g.card.length, 3, 'the others should finish');
  }
  const W = course(2); let done = 0; const g = send(W, 1, { onDone: () => done++ }).players[0]; until(8); assert.ok(GT.sendHome(g).ok); assert.equal(done, 1);
  nextDay(); assert.equal(GT.groups.length, 0); for (const kind of ['pro', 'you']) assert.equal(GT.sendHome(send(W, 1, { kind }).players[0]).ok, false);
});

test('the rest of the game can ask who is where and what they are doing', () => {
  const W = course(2, 6); let busy = 0;
  until(10, () => { for (const h of W.holes) busy = Math.max(busy, GT.busy(h)); for (const g of GT.golfers) assert.match(GT.doing(g), /^[A-Z].+/); });
  assert.ok(busy >= 1); const g = GT.golfers[0]; assert.equal(GT.findGolfer(g.id), g);
  assert.equal(GT.findGolfer('nobody'), null); const L = GT.golfers.slice(); GT.clearCourse(); assert.ok(L.every(q => q.group.state === 'home'));
  GT.clearCourse(true); assert.equal(GT.golfers.length, 0);
});

test('a full course is cheap to run', () => {
  const W = course(8, 60), s = GT.systems.find(q => q.name === 'golfers'); let n = 0, ms = 0, most = 0; until(9);
  until(16, () => {
    most = Math.max(most, GT.golfers.length); n++; const a = process.hrtime.bigint(); s.step(0, W); ms += Number(process.hrtime.bigint() - a) / 1e6;
  });
  assert.ok(most > 40, `${most} people`); assert.ok(ms / n < 1.5, `${(ms / n).toFixed(2)} ms a step`);
});
