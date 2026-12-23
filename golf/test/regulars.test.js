// The regulars: they turn up, ask, are thanked for, and remember.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
function club(n, stars) {
  GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; W.own.fill(1); GT.S.money = 1e6; for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok);
  W.stars = stars || 1; W.rep = 45; W.builds.find(b => b.type === 'club').lvl = 1; GT.hire('green'); W.fee = Math.round(GT.feeFair(W)); GT.sky = Object.assign({}, GT.sky, { kind: 'sun', rain: 0 }); return W;
}
const day = (n, f) => { const to = GT.S.day + (n || 1); while (GT.S.day < to) { GT.step(); if (f) f(); } }, fair = () => { if (GT.sky.kind !== 'sun') GT.sky = Object.assign({}, GT.sky, { kind: 'sun', rain: 0, wind: 4 }); };
const flowers = (W, n) => { const h = W.holes[0], L = []; for (let i = 0; i < W.s.length && L.length < n; i++) if (W.s[i] === GT.SURF.ROUGH && !W.o[i] && !W.b[i] && GT.whyNot(W, i % GT.N, i / GT.N | 0) === null) L.push(i); return GT.paint(L, GT.SURF.FLOWERS); };

test('the first of them comes in the first days, and asks for something', () => {
  const W = club(4); let seen = null; day(4, () => { fair(); const g = GT.golfers.find(q => q.pal); if (g) seen = g; }); assert.ok(seen, 'nobody came'); assert.strictEqual(seen.pal, 'oakes');
  const q = GT.regulars(W)[0]; assert.strictEqual(q.name, 'Blossom Oakes'); assert.ok(q.ask && q.ask.text); assert.ok(GT.nextSteps(W).some(s => s.key === 'pal.oakes')); assert.ok(!W.members.some(m => m.name === 'Blossom Oakes')); assert.strictEqual(q.story[q.story.length - 1].text, 'Came for the first time.');
});

test('a favour done is thanked for, remembered on the next visit, and followed by another', () => {
  const W = club(4); day(4, fair); const p = W.pals.of.oakes, cash = GT.S.money, rep = W.rep; assert.ok(p.ask); const r = flowers(W, 7); assert.ok(r.ok, r.why); for (let k = 0; k < 60; k++) GT.step(); assert.strictEqual(p.ask, null); assert.strictEqual(p.kept, 1); assert.ok(W.rep > rep); assert.ok(GT.S.money > cash - r.cost);
  let said = false; day(5, () => { fair(); const g = GT.golfers.find(q => q.pal === 'oakes'); if (g && g.thoughts.some(t => /counted them/.test(t.t))) said = true; }); assert.ok(said, 'she did not notice'); assert.strictEqual(p.ch, 1); assert.ok(p.ask, 'the next favour');
});

test('no is taken well, and silence is remembered', () => {
  let W = club(4); day(4, fair); assert.ok(GT.declineRegular(W, 'oakes').ok); assert.strictEqual(W.pals.of.oakes.ask, null); assert.strictEqual(GT.declineRegular(W, 'oakes').ok, false);
  W = club(4); day(4, fair); W.pals.of.oakes.ask.by = GT.S.day; day(1, fair); const p = W.pals.of.oakes; assert.ok(p.log.some(q => q[2] === 'late')); assert.strictEqual(p.ch, 0, 'the same favour will come up again');
});

test('every favour can be met, has a way to do it, and every story ends', () => {
  const W = club(3, 5); for (const key of Object.keys(GT.REGULARS)) {
    const w = GT.REGULARS[key], p = { from: 0, ch: 0, kept: 0, visits: 1, last: 0, next: 99, ask: null, log: [], end: 0 }; W.pals = { of: { [key]: p }, met: 0, today: [] };
    w.favours.forEach((f, i) => { assert.ok(f.want && f.ask && f.noted && f.sad && f.kept, key + i); p.ch = i; p.ask = { at: 0, by: 99, base: f.exact ? 0 : f.now(W) }; const s = GT.nextSteps(W).find(q => q.key === 'pal.' + key); assert.ok(s && s.go && s.button, `${key} ${f.want}`); assert.ok(!/undefined|NaN/.test(JSON.stringify(s)), JSON.stringify(s)); assert.ok(!/undefined|NaN/.test(JSON.stringify(GT.regulars(W)[0].story))); });
  }
});

test('Pip gets better year by year', () => {
  const W = club(3); W.pals = { of: { pip: { from: 0, ch: 0, kept: 0, visits: 1, last: 0, next: 0, ask: null, log: [], end: 0 } }, met: 0, today: [] }; GT.S.day = 1; const a = GT.regularSkill(W, 'pip'); assert.strictEqual(GT.pipAge(W), 9); GT.S.day = 57; assert.ok(GT.regularSkill(W, 'pip') > a + 0.2); assert.strictEqual(GT.pipAge(W), 11);
});

test('they survive a save, and nonsense in one does no harm', () => {
  const W = club(4); day(4, fair); assert.deepStrictEqual(JSON.parse(JSON.stringify(GT.goodRegulars(JSON.parse(JSON.stringify(W.pals))))), JSON.parse(JSON.stringify(W.pals)));
  for (const bad of [undefined, 3, 'x', [], { of: 7 }, { of: { oakes: 1, pip: { ch: 99, ask: { base: 'q' }, log: [[1, 2], ['a'], [1, 77, 'kept'], [1, 0, 'constructor']] }, nobody: {} }, today: [{ key: 'x' }, null] }]) { W.pals = GT.goodRegulars(bad); GT.regulars(W); GT.nextSteps(W); assert.ok(!W.pals.of.nobody); }
});
