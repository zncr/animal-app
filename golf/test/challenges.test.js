// Challenge courses: the same start for everybody, their own rules, medals by day, and medals that follow the player.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const run = n => { for (let i = 0; i < n; i++) GT.step(); };
GT.settings = GT.settings || {}; GT.saveSettings = GT.saveSettings || (() => {});

test('every challenge starts with its own land, money and a goal not reached yet', () => {
  const D = GT.PLOTS * GT.PLOTS;
  for (const q of GT.CHALLENGES) {
    const S = GT.startChallenge(q.key); assert.strictEqual(S.biome || S.sites[0].biome, q.biome); assert.strictEqual(S.money, q.money, q.key); assert.strictEqual(S.loan, q.loan || 0); assert.strictEqual(S.mode, 'career');
    const N = GT.chalNow(); assert.strictEqual(N.day, 1); assert.strictEqual(N.next, 3); assert.ok(N.have < N.need, `${q.key} is not done at the start`); assert.ok(!/undefined|NaN/.test(GT.chalSays(N) + GT.goalText(q))); assert.ok(q.days[0] < q.days[1] && q.days[1] < q.days[2]);
    if (q.set) { assert.ok(GT.openHoles(GT.W).length >= 7, q.key); const own = GT.landHave(GT.W); assert.ok(own < D, 'not all the land'); for (const h of GT.W.holes) for (const p of h.line) assert.ok(GT.owned(GT.W, Math.floor(p.x), Math.floor(p.y)), `${q.key}: a hole on somebody else’s land`); }
    run(200); assert.ok(!S.chal.over, `${q.key} is not over after a moment`);
  }
});

test('the same course for everybody', () => {
  const look = () => { GT.startChallenge('rush'); return JSON.stringify([GT.W.holes.map(h => [h.tee, h.pin]), GT.W.builds.map(b => [b.type, b.x, b.y]), [...GT.W.own]]); };
  GT.R = GT.rng(1); const a = look(); GT.R = GT.rng(2); run(50); assert.strictEqual(look(), a);
});

test('gold, silver and bronze by the day, and too late', () => {
  for (const [day, medal] of [[1, 3], [14, 3], [15, 2], [20, 1], [26, 1]]) {
    const S = GT.startChallenge('bank'); let e = null; const f = x => { e = e || x; }; GT.on('challenge', f); S.day = day - 1; S.loan = 0; run(40); assert.ok(e, `day ${day}`); assert.strictEqual(e.medal, medal, `day ${day}`); assert.strictEqual(S.chal.over, day); assert.strictEqual(GT.chalLive(), null);
  }
  const S = GT.startChallenge('bank'); S.day = 25; run(40); assert.ok(!S.chal.over); S.day = 26; run(40); assert.strictEqual(S.chal.over, 27); assert.strictEqual(S.chal.medal, 0);
});

test('no more land on the village green, no loans in the hard one, and only until it is over', () => {
  let S = GT.startChallenge('green'); S.money = 1e6; const W = GT.W, free = () => { for (let p = 0; p < W.own.length; p++) if (GT.plotFree(W, p)) return p; return -1; };
  assert.strictEqual(free(), -1); assert.strictEqual(GT.buyPlot([...W.own].indexOf(0)).ok, false); S.chal.over = 3; const p = free(); assert.ok(p >= 0); assert.ok(GT.buyPlot(p).ok);
  S = GT.startChallenge('climb'); assert.strictEqual(GT.borrow(1000).ok, false); S.chal.over = 3; assert.ok(GT.borrow(1000).ok);
});

test('the best medal is kept, travels, and rubbish is thrown away', () => {
  GT.settings.medals = {}; let S = GT.startChallenge('bank'); S.day = 18; S.loan = 0; run(40); assert.deepStrictEqual(GT.settings.medals.bank, { m: 2, d: 19 });
  S = GT.startChallenge('bank'); S.day = 24; S.loan = 0; run(40); assert.deepStrictEqual(GT.settings.medals.bank, { m: 2, d: 19 });
  assert.ok(GT.notes.medals.join({ bank: { m: 3, d: 9 }, rush: { m: 1, d: 16 }, nonsense: { m: 3 }, open: { m: 7 } })); assert.deepStrictEqual(GT.notes.medals.get(), { bank: { m: 3, d: 9 }, rush: { m: 1, d: 16 } }); assert.strictEqual(GT.notes.medals.join({ bank: { m: 1, d: 25 } }), false);
  assert.deepStrictEqual(GT.goodMedals('x'), {}); assert.deepStrictEqual(GT.goodMedals(null), {}); assert.strictEqual(GT.goodChal({ key: '__proto__' }), undefined); assert.strictEqual(GT.goodChal(5), undefined);
});

test('a saved challenge goes on where it was', () => {
  const S = GT.startChallenge('stars'); run(4000); const o = GT.unpack(JSON.stringify(GT.pack())); assert.deepStrictEqual(o.chal, S.chal); GT.newGame({ biome: 'park', seed: 3 }); assert.strictEqual(GT.chalNow(), null); assert.strictEqual(GT.unpack(JSON.stringify(GT.pack())).chal, undefined);
});

test('a tee dug into a slope is built up until a drive clears the bank, and a pond leaves the next green alone', () => {
  GT.R = GT.rng(2); GT.newGame({ biome: 'links', seed: 27 }); let W = GT.W; W.own.fill(1); GT.S.money = 1e9; const V = GT.N + 1; let done = 0;
  for (let k = 0; k < 7; k++) { const s = GT.goodSpot(W); assert.ok(GT.addHole(s.plan).ok); } for (const h of W.holes) { assert.ok(GT.bankAhead(W, h.tee, h.line) < 0.6, `hole ${W.holes.indexOf(h) + 1}`); const r = GT.rateHole(W, h); assert.ok(r.fun > 3.5, `${r.fun}`); assert.ok(r.avg[1] < 11, 'people get round it'); }
  for (const h of W.holes) { const at = []; for (let y = 0; y < GT.N; y++) for (let x = 0; x < GT.N; x++) if (W.s[y * GT.N + x] === GT.SURF.GREEN && GT.dist(x, y, h.pin.x, h.pin.y) < 4) at.push(y * V + x); const was = at.map(k => W.h[k]); const r = GT.stamp('pond', h.pin.x + 5, h.pin.y + 1, 1, 1, 0); if (!r.ok) continue; done++; const wet = k => [0, 1, V, V + 1].some(d => { const x = (k - d) % V, y = Math.floor((k - d) / V); return x < GT.N && W.s[y * GT.N + x] === GT.SURF.WATER; }); at.forEach((k, i) => { if (!wet(k)) assert.strictEqual(W.h[k], was[i]); }); }
  assert.ok(done, 'dug a pond');
});
