// A second course in the same country: where the plots lie, buying one, and what both courses share.
const test = require('node:test'), assert = require('node:assert/strict'), GT = require('./load.js'), N = GT.N;
const start = (biome, seed) => { GT.R = GT.rng(3); GT.newGame({ biome, seed }); GT.W.stars = 3; GT.S.money = 1e6; return GT.W; };
const by = (p, q) => Math.hypot(Math.max(0, p.x - q.x, q.x - p.x - N), Math.max(0, p.y - q.y, q.y - p.y - N));

test('the plots keep clear of the land, the towns, the courses, the roads, the sea and each other', () => {
  for (const biome of ['park', 'links', 'desert', 'mountain']) for (const seed of [1, 7, 9, 40, 93]) {
    const W = start(biome, seed), G = GT.region(W), L = GT.lots(W), id = biome + seed; assert.ok(L.length >= 2, `${id} has ${L.length}`); assert.equal(GT.lots(W), L);
    L.forEach((p, i) => {
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) >= N + 8, id); assert.ok(Math.abs(p.x) < GT.FAR && Math.abs(p.y) < GT.FAR);
      for (const t of [...G.towns, ...G.clubs]) assert.ok(by(p, t) > t.R - 2, id); for (const R of G.roads) for (const q of R) assert.ok(by(p, q) >= 4, id + ' a road');
      if (G.sea) for (const [x, y] of [[0, 0], [N, 0], [0, N], [N, N]]) assert.ok(GT.atSea(G.sea, p.x + x, p.y + y) < 0, id + ' in the sea');
      for (const q of L.slice(0, i)) assert.ok(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) >= N + 8, id);
    });
  }
});

test('it takes three stars and the money, and then it is a course of its own', () => {
  const W = start('links', 7), q = GT.lots(W)[0]; W.stars = 2; assert.match(GT.buyLot(W, 0).why, /three stars/); W.stars = 3; GT.S.money = 5; assert.match(GT.buyLot(W, 0).why, /afford/);
  GT.S.money = 1e6; const cost = GT.lotPrice(W, q), r = GT.buyLot(W, 0); assert.ok(r.ok, r.why); assert.equal(GT.S.money, 1e6 - cost); assert.match(GT.buyLot(W, 0).why, /yours already/);
  const V = r.site; assert.equal(V.biome, 'links'); assert.equal(GT.S.sites[1], V); assert.ok(GT.lotPrice(W, q) > cost, 'the next one costs more');
  let edge = 0; for (let k = 0; k < N; k++) for (const i of [k, k * N, k * N + N - 1]) edge += V.s[i] === GT.SURF.WATER; assert.ok(edge < 12, 'no sea in the middle of the land');
  const D = GT.drives(W); assert.equal(D.length, 1); const end = D[0][D[0].length - 1]; assert.ok(GT.region(W).roads.some(R => R.some(p => Math.hypot(p.x - end.x, p.y - end.y) < 0.1)), 'its drive ends at a road');
  for (const p of D[0].slice(1)) assert.ok(GT.outsideBy(p.x, p.y) > 0, 'not across the first course');
});

test('each course sees the other, and the towns and neighbours are the same', () => {
  const W = start('park', 7), q = GT.lots(W)[1], V = GT.buyLot(W, 1).site; const from = GT.plots(W).find(p => p.site); assert.equal(from.site, V); assert.equal(from.key, 'p1');
  const A = GT.region(W); assert.ok(GT.goSite(1).ok); const B = GT.region(V), back = GT.plots(V).find(p => p.key === 'pr'); assert.equal(back.site, W); assert.equal(back.x, -q.x);
  A.towns.forEach((t, i) => { assert.equal(B.towns[i].x, t.x - q.x); assert.equal(B.towns[i].town.name, t.town.name); assert.equal(B.towns[i].town, V.county.towns[i]); });
  A.clubs.forEach((c, i) => { assert.equal(B.clubs[i].holes[3].pin.y, c.holes[3].pin.y - q.y); assert.equal(V.rivals.clubs[i].name, W.rivals.clubs[i].name); });
  assert.equal(GT.plots(V).length, GT.lots(W).length); assert.ok(V.county.towns[q.town].miles < W.county.towns[q.town].miles + 0.1, 'nearer to its own town');
  // Time goes by at one, and the other hears of it.
  for (let d = 0; d < 21; d++) { GT.S.day++; GT.emit('dayStart', GT.S.day); }
  assert.deepEqual(W.county.towns.map(t => t.people), V.county.towns.map(t => t.people)); assert.deepEqual(W.rivals.clubs.map(c => [c.holes, c.stars, c.fee]), V.rivals.clubs.map(c => [c.holes, c.stars, c.fee]));
  assert.ok(GT.goSite(0).ok); assert.equal(GT.placePull(W).by, 1); assert.equal(GT.placePull(V).by, q.by);
});

test('two courses survive being saved, and nonsense about where they lie does no harm', () => {
  const W = start('desert', 9); GT.buyLot(W, 0); GT.buyLot(W, 1); const S = GT.pack(), T = GT.unpack(JSON.stringify(S)); assert.deepEqual(T.sites[1].near, GT.S.sites[1].near); assert.equal(T.sites[0].near, undefined);
  const was = GT.lots(W).map(p => [p.x, p.y]); GT.S = T; GT.enter(1); assert.deepEqual(GT.lots(GT.W).map(p => [p.x, p.y]), was); assert.equal(GT.plots(GT.W).filter(p => p.site).length, 2);
  S.sites[1].near = { of: 7, k: 'x' }; S.sites[2].near.of = 'nobody'; const U = GT.unpack(S); GT.S = U; for (const i of [1, 2]) { GT.enter(i); assert.ok(GT.region(GT.W).towns.length === 6); assert.equal(GT.placePull(GT.W).by, 1); GT.demand(GT.W); }
});

test('three stars bring the news, and Morag suggests it once the first course has nine holes', () => {
  const W = start('park', 7), heard = []; const off = GT.on('tell', e => heard.push(e)); GT.emit('star', { W, stars: 3 }); if (typeof off === 'function') off();
  assert.ok(GT.S.news.some(n => /second course/.test(n.text) && /^p\d$/.test(n.at.place)), 'a message with the way there');
  assert.ok(!GT.nextSteps(W).some(q => q.key === 'second')); W.own.fill(1); for (let k = 0; k < 9; k++) { const s = GT.goodSpot(W); if (s) GT.addHole(s.plan); }
  assert.equal(GT.openHoles(W).length, 9); assert.ok(GT.nextSteps(W).some(q => q.key === 'second')); GT.buyLot(W, 0); assert.ok(!GT.nextSteps(W).some(q => q.key === 'second'));
});
