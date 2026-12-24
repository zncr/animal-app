// Lines at the counters, stepping aside for a snack, why people are cross, and what the staff are like.
const test = require('node:test'), assert = require('node:assert/strict'), GT = require('./load.js'), { SURF, N } = GT;
function course(n, golf, seed) {
  GT.R = GT.rng(seed || 7); GT.newGame({ biome: 'park', seed: 5, mode: 'sandbox' }); const W = GT.W; W.own.fill(1); W.h.fill(1); W.o.fill(0);
  for (let i = 0; i < N * N; i++) if (W.s[i] !== SURF.FLOOR && W.s[i] !== SURF.PATH) W.s[i] = SURF.ROUGH;
  GT.reindex(W);
  for (let k = 0; k < n; k++) { const x = 16 + k * 9, a = { x, y: 80 }, b = { x, y: 60 }, r = GT.addHole(GT.planHole(W, k % 2 ? { tee: b, pin: a } : { tee: a, pin: b })); assert.ok(r.ok, r.why); }
  W.fee = 4; GT.demand = () => ({ golf: golf || 0, member: 0, range: 0, family: 0 }); return W;
}
const put = (W, type, x, y) => { const r = GT.build(type, x, y, 0); assert.ok(r.ok, r.why); return W.builds[W.builds.length - 1]; };
const day = each => { const d = GT.S.day; for (let k = 0; k < 9000 && GT.S.day === d; k++) { GT.step(); each(); } };

test('one person is served at a time, the others stand in line, and nobody stands inside another', () => {
  const W = course(6, 130), b = put(W, 'snack', 46, 71); put(W, 'toilet', 52, 71); let longest = 0, most = 0, close = 0, seen = 0;
  assert.equal(GT.hatches(b), 1);
  day(() => {
    const L = GT.golfers.filter(g => g.state === 'line' && g.counter === b), at = GT.golfers.filter(g => g.state === 'use' && g.counter === b);
    longest = Math.max(longest, L.length); most = Math.max(most, at.length);
    for (const p of L) for (const q of L) if (p !== q) { seen++; if (GT.dist(p.x, p.y, q.x, q.y) < 0.12) close++; }
  });
  assert.equal(most, 1, `${most} served at once`); assert.ok(longest >= 2, `the line was ${longest} long`); assert.ok(close <= seen * 0.05, `${close} of ${seen}`);
  const q = GT.lineTold(b); assert.ok(q && q.mins >= 0);
  assert.equal(GT.golfers.length, 0, 'everybody got home');
});

test('a bigger snack bar serves three at once and has shorter waits', () => {
  const run = lvl => { const W = course(6, 130), b = put(W, 'snack', 46, 71); b.lvl = lvl; let secs = 0; day(() => { secs += GT.golfers.filter(g => g.state === 'line' && g.counter === b).length; }); return { secs, n: b.used ? 1 : 0, at: GT.hatches(b) }; };
  const one = run(0), three = run(1); assert.equal(three.at, 3); assert.ok(three.secs < one.secs * 0.6, `${three.secs} against ${one.secs}`);
});

test('somebody who is hungry steps aside at a snack bar beside the hole, and then plays on', () => {
  let nips = 0; for (const seed of [3, 7, 11]) {
    const W = course(5, 60, seed); put(W, 'snack', 38, 70); put(W, 'toilet', 47, 70); const was = new Set();
    day(() => { for (const g of GT.golfers) if (g.nip && !was.has(g)) { was.add(g); nips++; } }); assert.equal(GT.golfers.length, 0);
  }
  assert.ok(nips > 3, `${nips} stepped aside`);
});

test('the reasons shown are the ones that moved the mood, and luck is not held against a hole', () => {
  const W = course(3), grp = GT.spawnGroup({ kind: 'visitor', players: [GT.newPerson()], holes: W.holes.map(h => h.id) }), g = grp.players[0], h = W.holes[1]; g.holeId = h.id;
  const t = GT.feel(g, 'leftLine', undefined, { b: 'the snack bar' }); assert.ok(t); GT.feel(g, 'staffNice', undefined, { who: 'Moss' });
  const q = GT.whyOf(g); assert.equal(q.down[0].what, 'Long lines for food and drink'); assert.equal(q.down[0].line, t.t); assert.equal(q.up[0].what, 'Friendly staff');
  g.mood = 20; const X = GT.whyCross(W); assert.equal(X.n, 1); assert.equal(X.list[0].what, 'Long lines for food and drink'); assert.ok(GT.cure(W, X.list[0].what, 3));
  assert.equal(GT.holeSays(h).down, 'Long lines for food and drink'); assert.equal(GT.holeSays(W.holes[0]).down, null);
  const V = GT.unpack(JSON.stringify(GT.pack())).sites[0]; for (const k in h.said) assert.ok(Math.abs(V.holes[1].said[k] - h.said[k]) < 0.001, k);
  const before = h.said['dLong lines for food and drink']; GT.emit('dayStart', 1); assert.ok(h.said['dLong lines for food and drink'] < before);
});

test('three people want each job every week, each good at one thing and bad at another', () => {
  const W = course(1);
  for (const kind of ['green', 'marshal', 'cart']) for (let week = 0; week < 8; week++) {
    GT.S.day = week * 7; const L = GT.applicants(W, kind); assert.equal(L.length, 3); assert.deepEqual(GT.applicants(W, kind), L);
    for (const p of L) { assert.ok(GT.TRAITS[p.good].good); assert.ok(!GT.TRAITS[p.bad].good); for (const k of [p.good, p.bad]) assert.ok(!GT.TRAITS[k].for || GT.TRAITS[k].for.includes(kind)); assert.ok(p.wage > 30 && p.wage < 160); }
  }
  GT.S.day = 0; const who = GT.applicants(W, 'green')[1], r = GT.hire('green', who); assert.ok(r.ok, r.why);
  assert.equal(r.staff.good, who.good); assert.equal(r.staff.wage, who.wage); assert.equal(GT.applicants(W, 'green').length, 2, 'the others can still be hired');
  const S = GT.pack(); let V = GT.unpack(JSON.stringify(S)).sites[0]; assert.equal(V.staff[0].bad, who.bad); assert.equal(GT.applicants(V, 'green').length, 2);
  S.sites[0].staff[0].bad = 'constructor'; S.sites[0].staff[0].good = 'slow'; V = GT.unpack(S).sites[0]; assert.ok(!('bad' in V.staff[0]) && !('good' in V.staff[0]));
  assert.equal(GT.trait({}, 'walk'), 1); assert.ok(GT.trait({ good: 'quick' }, 'walk') > 1);
});
