// What belongs to the player: skill points, the skill tree, the guests it brings, harder holes, and selling the club.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const run = n => { for (let i = 0; i < n; i++) GT.step(); };
const clean = () => { GT.settings = {}; GT.saveSettings = () => {}; };
const day = () => { const d = GT.S.day; while (GT.S.day === d) GT.step(); };
// A flat field with some holes of the wanted shapes.
function club(shapes, o) {
  GT.R = GT.rng(5); GT.newGame(Object.assign({ biome: 'park', seed: 5, mode: 'career', diff: 1 }, o)); const W = GT.W; W.own.fill(1); GT.S.money = 1e7;
  let k = 0; if (shapes) for (let i = 0; i < 60 && k < shapes.length; i++) { const S = GT.SHAPES.find(q => q.key === shapes[k]); for (let t = 0; t < 80; t++) { const p = GT.planHole(W, GT.shapeHole(S, 10 + GT.R() * 76, 10 + GT.R() * 76, GT.R() * 6.3)); if (GT.addHole(p).ok) { k++; break; } } }
  return W;
}

test('points come from stars, goals, happy golfers, medals and sales, and are spent on steps', () => {
  clean(); club(['short']); const S = GT.S; run(60); assert.strictEqual(GT.skillPoints().all, 0);
  GT.W.stars = 3; for (let i = 0; i < 9; i++) S.flags['goal.x' + i] = 1; GT.W.stats.happy = 350; run(60);
  let P = GT.skillPoints(); assert.strictEqual(P.stars, 3); assert.strictEqual(P.goals, 2); assert.strictEqual(P.happy, 2); assert.strictEqual(P.left, 7);
  GT.W.stars = 2; run(60); assert.strictEqual(GT.skillPoints().stars, 3, 'the best is what counts');
  assert.ok(GT.learn('easy').ok); assert.strictEqual(GT.skillPoints().left, 5); assert.ok(GT.learn('easy').ok); assert.strictEqual(GT.skillPoints().left, 2); const r = GT.learn('easy'); assert.ok(!r.ok && /2 more points/.test(r.why), r.why);
  assert.ok(!GT.learn('nonsense').ok); GT.settings.medals = { bank: { m: 3, d: 9 } }; assert.strictEqual(GT.skillPoints().medals, 3); assert.ok(GT.nextPoint(GT.W).every(t => !/undefined|NaN/.test(t)));
});

test('nothing that was there before needs a skill, and challenges and sandboxes are level', () => {
  clean(); const W = club(['short']); for (const [k, B] of Object.entries(GT.BUILDS)) assert.strictEqual(!!B.skill, k === 'play' || k === 'lounge', k);
  assert.deepStrictEqual(GT.SHAPES.filter(q => !GT.shapeOpen(q)).map(q => q.key).sort(), ['cape', 'carry', 'garden', 'meadow', 'moat', 'monster', 'picnic']);
  W.stars = 5; assert.match(GT.canBuild(W, 'play', 50, 50, 0), /Easygoing, step 2/); assert.ok(!GT.build('play', 50, 50, 0).ok);
  GT.settings.career = { skills: { easy: 2 } }; assert.ok(!/skill/.test(GT.canBuild(W, 'play', 50, 50, 0) || ''));
  GT.startChallenge('bank'); assert.strictEqual(GT.skill('easy'), 0); clean(); GT.newGame({ mode: 'sandbox', biome: 'park', seed: 3 }); assert.strictEqual(GT.skill('serious'), 3);
});

test('Morag spends the points on what suits the course, if she is asked to', () => {
  clean(); club(['short', 'pond', 'straight', 'left', 'short', 'straight']); GT.W.stars = 4; GT.W.cut = 0; run(60); assert.strictEqual(GT.skillPoints().spent, 0); GT.moragPicks(true); const P = GT.skillPoints(); assert.ok(P.spent >= 2); assert.ok(GT.career().skills[GT.TREE[0].key], 'a gentle course goes for easygoing people');
});

test('each kind of guest goes by what the course is like, and they come once the door is open', () => {
  clean(); GT.settings.career = { skills: { easy: 3, serious: 3, business: 3 } };
  let W = club(['short', 'straight', 'garden', 'meadow', 'short', 'meadow']); W.cut = 0; const soft = GT.clientFit(W); W = club(['moat', 'cape', 'monster', 'carry', 'moat', 'cape']); W.cut = 2; W.rev++; const hard = GT.clientFit(W);
  assert.ok(soft.easy.v > hard.easy.v + 0.1, `${soft.easy.v} ${hard.easy.v}`); assert.ok(hard.serious.v > soft.serious.v + 0.2, `${soft.serious.v} ${hard.serious.v}`);
  for (const f of [soft, hard]) for (const q of Object.values(f)) { assert.ok(q.v >= 0 && q.v <= 1); assert.ok(Math.abs(q.parts.reduce((a, z) => a + z.share, 0) - 1) < 1e-9); for (const z of q.parts) assert.ok(z.v >= 0 && z.v <= 1 && z.tip); }
  let n = 0, all = 0; for (let i = 0; i < 1500; i++) { const L = GT.sortGroup(W, [{ skill: 0.5 + i / 1e6, look: {} }, { skill: 0.5, look: {} }]); all++; if (L[0].sort === 'serious') { n++; assert.strictEqual(L[1].sort, 'serious'); assert.ok(L[0].skill >= 0.55 && L[0].about); } } assert.ok(n > all * 0.05, `${n} of ${all}`);
  clean(); assert.strictEqual(GT.clientPull(W, 'serious'), 0); assert.ok(!GT.sortGroup(W, [{ skill: 0.5, look: {} }])[0].sort); assert.deepStrictEqual(GT.clientReasons(W), []);
});

test('pot bunkers and a far tee make a hole harder, and go away again', () => {
  clean(); GT.settings.career = { skills: { serious: 3 } }; const W = club(['beach', 'left', 'moat']); let both = 0;
  for (const h of W.holes) { GT.rateHole(W, h); const was = h.rate.tough, len = GT.teeLen(W, h, 'back'), a = GT.setPots(h, true); assert.ok(a.ok, a.why); const b = GT.setFar(h, true); GT.rateHole(W, h); if (b.ok) { both++; assert.ok(GT.teeLen(W, h, 'back') > len + 0.5); } assert.ok(h.rate.tough >= was - 0.6, `${was} ${h.rate.tough}`);
    const o = GT.unpack(JSON.stringify(GT.pack())).sites[0].holes.find(q => q.id === h.id); assert.strictEqual(!!o.pots, true); assert.strictEqual(!!o.far, !!b.ok); assert.ok(GT.setPots(h, false).ok); assert.ok(GT.setFar(h, false).ok); assert.ok(!h.pots && !h.far); }
  assert.ok(both, 'one of them had room'); clean(); assert.ok(!GT.setPots(W.holes[0], true).ok); assert.ok(!GT.setFar(W.holes[0], true).ok);
});

test('a better club fetches more, and a poor one little', () => {
  clean(); let W = club(['short']); W.own.forEach((_, p) => { W.own[p] = p < 24 ? 1 : 0; }); GT.S.money = 0; const poor = GT.clubOffer(); club(['short', 'pond', 'left', 'straight', 'beach', 'stream', 'lake', 'right', 'island']); GT.W.stars = 4; GT.W.rep = 70; const good = GT.clubOffer(); assert.ok(good.price > poor.price * 3, `${poor.price} ${good.price}`); assert.ok(good.take <= 75000);
  GT.S.money = -3000; GT.S.loan = 1e6; const broke = GT.clubOffer(); assert.strictEqual(broke.all, 0); assert.strictEqual(broke.take, 0);
  GT.newGame({ biome: 'park', seed: 5, mode: 'sandbox' }); assert.ok(GT.canSell()); GT.newGame({ biome: 'park', seed: 5, mode: 'career' }); assert.ok(GT.canSell(), 'no holes');
});

test('selling: the money, the skills and the old club come along, once', () => {
  clean(); GT.settings.career = { skills: { easy: 1 } }; club(['short', 'left', 'pond']); GT.S.name = 'Old Bogey'; GT.S.id = 'old1'; GT.W.stars = 3; run(60); const me = GT.S.me; me.name = 'Sam'; const box = GT.packUp(); assert.ok(box.ok); assert.strictEqual(GT.career().sold.length, 0, 'not sold yet');
  GT.newGame({ biome: 'links', seed: 9, mode: 'career', diff: box.diff, me: box.me, name: 'New Bogey' }); const start = GT.S.money; GT.moveOn(box); GT.moveOn(Object.assign({}, box, { take: 0 }));
  assert.strictEqual(GT.S.money, start + box.take); assert.strictEqual(GT.career().sold.length, 1); assert.strictEqual(GT.S.me.name, 'Sam'); assert.strictEqual(GT.skill('easy'), 1); assert.ok(GT.skillPoints().sold >= 1);
  for (let i = 0; i < 2; i++) day(); const L = GT.rivals(GT.W).clubs; const it = L.find(c => c.old); assert.ok(it, 'it is one of the rivals'); assert.strictEqual(it.name, 'Old Bogey');
  const o = GT.unpack(JSON.stringify(GT.pack())); assert.strictEqual(o.old[0].name, 'Old Bogey');
});

test('two devices put their careers together without counting twice, and rubbish is thrown away', () => {
  const a = { clubs: { c1: { s: 3, g: 5, h: 10 } }, skills: { easy: 2 }, won: { k1: 2 } }, b = { clubs: { c1: { s: 2, g: 9, h: 400 }, c2: { s: 4 } }, skills: { easy: 1, serious: 1 }, won: { k1: 2, k2: 1 } }, J = GT.joinCareers(a, b);
  assert.deepStrictEqual(J.clubs, { c1: { s: 3, g: 9, h: 400 }, c2: { s: 4, g: 0, h: 0 } }); assert.deepStrictEqual(J.skills, { easy: 2, serious: 1 }); assert.deepStrictEqual(J.won, { k1: 2, k2: 1 }); assert.deepStrictEqual(GT.joinCareers(J, a), J);
  for (const x of [null, 5, 'x', [], { clubs: 5, sold: {}, skills: { easy: 99, nope: 3 }, cups: [null, 4], won: [] }, JSON.parse('{"clubs":{"__proto__":{"s":5}}}')]) { const g = GT.goodCareer(x); assert.ok(g.clubs && Array.isArray(g.sold)); assert.ok(!g.skills.nope); assert.ok((g.skills.easy || 0) <= 3); }
});

test('a company takes the whole course for a day', () => {
  clean(); GT.settings.career = { skills: { business: 3 } }; const W = club(['short', 'left', 'pond', 'straight', 'lake', 'short']); W.stars = 4; W.builds.find(b => b.type === 'club').lvl = 2; day(); if (W.fete) W.fete.ask = null; assert.ok(GT.askParty(W, { kind: 'private' }) !== false); const F = W.fete; assert.ok(F && F.ask, JSON.stringify(F)); assert.strictEqual(F.ask.kind, 'private'); assert.ok(F.ask.sum > 500 || F.ask.price > 500 || Object.values(F.ask).some(v => v > 500), JSON.stringify(F.ask));
});
