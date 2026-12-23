// The county: towns that grow, where people come from, posters, and neighbours who leave a new club alone.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const club = (n, o) => { GT.R = GT.rng(5); GT.newGame(Object.assign({ biome: 'park', seed: 7 }, o)); const W = GT.W; GT.S.money = 3e6; W.own.fill(1); for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); return W; };
const days = n => { const d = GT.S.day + n; while (GT.S.day < d) GT.step(); };

test('every county has six towns with names of their own, and stays the same', () => {
  const a = JSON.stringify(GT.county(club(1)).towns), W = GT.W; assert.equal(JSON.stringify(GT.county(W).towns), a); const T = GT.county(W).towns; assert.equal(T.length, 6); assert.equal(new Set(T.map(t => t.name)).size, 6); for (let i = 1; i < 6; i++) assert.ok(T[i].miles > T[i - 1].miles && T[i].people > T[i - 1].people);
});

test('visitors come from somewhere, all are counted, and a famous club draws them from further away', () => {
  const run = stars => { const W = club(6); W.stars = stars; W.rep = stars * 18; let seen = 0; const S = GT.spawnGroup; GT.spawnGroup = o => { const g = S(o); if (g && g.kind === 'visitor') { seen += g.players.length; for (const p of g.players) assert.ok(typeof p.town[0] === "string" && p.town[1] > 0); } return g; }; days(4); GT.spawnGroup = S; const q = GT.whereFrom(W, W.county.week); assert.equal(q.all, seen); assert.ok(seen > 30); return { half: q.half, far: W.county.week.far, best: W.county.best }; };
  const small = run(1), big = run(5); assert.ok(big.half > small.half, JSON.stringify([small, big])); assert.equal(small.far, 0); assert.ok(big.best.miles > small.best.miles);
});

test('towns grow slowly by themselves and faster near a good club, and it helps only a little', () => {
  const run = (stars, rep) => { const W = club(1); GT.county(W); GT.S.demo = false; for (let k = 0; k < 140; k++) { W.stars = stars; W.rep = rep; GT.S.day++; GT.emit('dayStart', GT.S.day); } return { up: W.county.towns.map(t => t.people / t.from), by: GT.townPull(W).by }; };
  const poor = run(1, 10), good = run(5, 85); assert.ok(poor.up[0] > 1.2 && poor.up[0] < 1.9, String(poor.up)); assert.ok(good.up[0] > 3 && good.up[0] > good.up[5] * 1.8, String(good.up)); assert.ok(good.by > poor.by && good.by <= 1.15, `${poor.by} ${good.by}`);
});

test('posters cost money, bring people for a week and come down', () => {
  const W = club(5); W.stars = 2; GT.county(W); const cash = GT.S.money, was = GT.posterPull(W).by; assert.equal(was, 1); assert.ok(GT.putPosters(W, 2).ok); assert.ok(GT.S.money < cash); assert.ok(GT.posterPull(W).by > 1.02 && GT.posterPull(W).by <= 1.25); assert.ok(!GT.putPosters(W, 2).ok); for (let i = 0; i < 6; i++) GT.putPosters(W, i); assert.ok(GT.posterPull(W).by <= 1.25); days(7); assert.equal(GT.posterPull(W).by, 1); GT.S.money = 0; assert.ok(!GT.putPosters(W, 1).ok); assert.ok(!GT.putPosters(W, 9).ok);
});

test('golfers of a town choose between the clubs, and rivals take nobody from a club with one star', () => {
  const W = club(6); W.stars = 2; W.rep = 40; const t = GT.county(W).towns[1], a = GT.townShare(W, t); assert.ok(Math.abs(a.reduce((x, v) => x + v, 0) - 1) < 1e-9); W.stars = 5; W.rep = 90; const b = GT.townShare(W, t)[0]; assert.ok(b > a[0]); W.fee *= 4; assert.ok(GT.townShare(W, t)[0] < b);
  GT.rivals(W); W.stars = 1; W.rep = 0; const q = GT.rivalPull(W); assert.ok(!q || q.by >= 1); W.stars = 2; assert.ok(GT.rivalPull(W).by < 1);
});

test('the week turns over, and saves keep it and put nonsense right', () => {
  const W = club(4); days(8); assert.ok(W.county.last && GT.whereFrom(W, W.county.last).all > 0); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.deepEqual(S.sites[0].county, JSON.parse(JSON.stringify(W.county)));
  assert.equal(GT.goodCounty(null), undefined); assert.equal(GT.goodCounty({ towns: [1] }), undefined); const o = JSON.parse(JSON.stringify(W.county)); o.towns[0] = { people: 'x', name: 5 }; o.ads = { 1: 'a', 2: 3 }; o.week = 7; o.best = {}; const g = GT.goodCounty(o); assert.ok(g.towns[0].people > 0 && g.towns[0].name); assert.deepEqual(g.ads, { 2: 3 }); assert.equal(g.best, null); assert.equal(g.week.n.length, 6);
});
