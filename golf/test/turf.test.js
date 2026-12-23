// The grass looks after itself: what Morag picks, that the player can take over and hand back, and greenkeepers who learn.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT;
const club = (n, o) => { GT.R = GT.rng(5); GT.newGame(Object.assign({ biome: 'park', seed: 7 }, o)); const W = GT.W; GT.S.money = 3e6; W.own.fill(1); for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); return W; };
const days = n => { const d = GT.S.day + n; while (GT.S.day < d) GT.step(); };

test('every land starts with grass that suits it, and the ball feels the heights', () => {
  for (const [biome, g] of [['park', 'rye'], ['links', 'fescue'], ['desert', 'sun'], ['mountain', 'fescue']]) { const W = club(1, { biome }); assert.equal(GT.turf(W).grass.fairway, g); }
  const W = club(1), L = GT.LIES, at = s => [L[SURF[s]].drag, L[SURF[s]].pow, L[SURF[s]].miss], f = at('FAIRWAY'), r = at('ROUGH'), g = L[SURF.GREEN].drag; GT.setHeight(W, 'fairway', 2); GT.setHeight(W, 'rough', 2); assert.ok(at('FAIRWAY')[0] < f[0]); assert.ok(at('ROUGH')[1] < r[1] && at('ROUGH')[2] > r[2]); assert.ok(GT.sow(W, 'green', 'bent').ok); assert.ok(L[SURF.GREEN].drag < g); GT.setHeight(W, 'fairway', 1); GT.setHeight(W, 'rough', 1); assert.deepEqual(at('FAIRWAY'), f); club(1); assert.equal(L[SURF.GREEN].drag, g, 'a new club has its own grass');
});

test('Morag keeps it long for beginners and short for good players, and says so without going on about it', () => {
  const W = club(5); GT.hire('green'); GT.hire('green'); W.stars = 1; const said = []; const off = GT.on('news', n => /Morag/.test(n.text) && said.push(n.text)); days(3); assert.equal(GT.heightOf(W, 'green'), 0); assert.equal(GT.heightOf(W, 'rough'), 0); assert.ok(said.length >= 1 && said.length <= 2, said.join('|')); assert.match(said[0], /looks after the grass/);
  W.stars = 5; W.g.fill(245); days(6); assert.equal(GT.heightOf(W, 'green'), 2, JSON.stringify(W.turf)); assert.equal(GT.turf(W).grass.green, 'bent'); assert.ok(said.length <= 5, said.join('|')); for (const t of said) { assert.ok(!/undefined|NaN/.test(t), t); const why = t.split(/greens|fairways|rough/).map(q => q.trim()).filter(q => q.length > 20); assert.equal(new Set(why).size, why.length, t); } if (typeof off === 'function') off();
});

test('worn out greens are left to grow, and cut short before a big tournament', () => {
  const W = club(9); for (let k = 0; k < 4; k++) GT.hire('green'); W.stars = 5; W.turf = undefined; W.g.fill(70); days(2); assert.equal(GT.heightOf(W, 'green'), 0); assert.match(GT.turf(W).why.green, /recovered/); const E = GT.EVENTS.find(e => e.star >= 3); W.event = { key: E.key, name: E.name, day: GT.S.day + 3, days: 1, state: 'booked' }; GT.setHeight(W, 'green', 'auto'); assert.equal(GT.heightOf(W, 'green'), 2); assert.match(GT.turf(W).why.green, /tournament/);
});

test('what the player sets is left alone until it is handed back', () => {
  const W = club(5); GT.hire('green'); W.stars = 1; GT.setCut(W, 2); GT.setHeight(W, 'rough', 2); days(8); assert.equal(GT.heightOf(W, 'green'), 2); assert.equal(GT.heightOf(W, 'rough'), 2); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))), T = S.sites[0].turf; assert.ok(T.mine.green && T.mine.rough && !T.mine.fairway); assert.equal(T.cut.rough, 2); GT.setHeight(W, 'green', 'auto'); assert.equal(GT.heightOf(W, 'green'), 0); assert.ok(!GT.byHand(W, 'green'));
  GT.S.money = 0; assert.ok(!GT.sow(W, 'fairway', 'sun').ok); assert.equal(GT.turf(W).grass.fairway, 'rye'); GT.S.money = 1e5; const cash = GT.S.money; assert.ok(GT.sow(W, 'fairway', 'sun').ok); assert.ok(GT.S.money < cash);
});

test('greenkeepers get better at what they do, go on courses and come back', () => {
  const W = club(4); W.turf = undefined; for (let k = 0; k < 3; k++) GT.hire('green'); const s = W.staff[0]; GT.setFirst(s, 'green'); W.stars = 3; assert.equal(GT.knack(s, 'green'), 1); days(9); assert.ok(GT.knack(s, 'green') > 1.03 && GT.knack(s, 'green') < 1.31, String(GT.knack(s, 'green')));
  for (const q of W.staff) q.away = null; const was = s.skill, n = s.courses || 0; assert.ok(GT.school(W, s).ok); assert.ok(!GT.crew.some(c => c.staff === s)); assert.ok(!GT.school(W, W.staff[1]).ok, 'one at a time'); const o = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))).sites[0].staff[0]; assert.ok(o.away && o.away.back > 0); days(3); assert.ok(!s.away); assert.equal(s.courses, n + 1); assert.ok(s.skill > was + 0.05); assert.ok(GT.crew.some(c => c.staff === s));
});

test('dry land grass suffers less in a drought, and a broken save is put right', () => {
  const W = club(2); assert.ok(GT.turfThirst(W, SURF.FAIRWAY) > 1); W.turf.grass.fairway = 'sun'; assert.ok(GT.turfThirst(W, SURF.FAIRWAY) < 0.6); assert.equal(GT.turfThirst(W, SURF.SAND), 1);
  for (const bad of [null, 5, [], 'x', { cut: 'x', grass: { green: '__proto__' }, mine: 7, last: { green: 'a' } }, { cut: { fairway: 99 } }]) { const T = GT.goodTurf(bad); if (T) { assert.ok(T.cut.fairway === 1 && GT.GRASS[T.grass.green]); } } const k = GT.goodKeeper({ away: 5, did: { green: -4 }, courses: 99 }); assert.equal(k.away, null); assert.equal(k.did.green, 0); assert.equal(k.courses, 3);
});
