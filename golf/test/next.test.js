// What to do next: the right thing first, nothing the player cannot act on, and answers that match the club.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const club = (o) => { GT.R = GT.rng(5); GT.newGame(Object.assign({ biome: 'park', seed: 7 }, o)); return GT.W; };
const holes = (W, n) => { for (let k = 0; k < n; k++) { const s = GT.goodSpot(W); assert.ok(s, `a spot for hole ${k + 1}`); assert.ok(GT.addHole(s.plan).ok); } };
const run = days => { for (let k = 0; k < days * 3600; k++) GT.step(); };
const keys = W => GT.nextSteps(W).map(q => q.key);

test('a new club is told to build a hole, and then to look after it', () => {
  const W = club(); assert.strictEqual(GT.nextSteps(W)[0].text, 'Build your first hole');
  holes(W, 1); assert.strictEqual(GT.nextSteps(W)[0].key, 'hole'); assert.match(GT.nextSteps(W)[0].text, /hole 2 of 5/);
  GT.S.tod = 13; GT.S.flags.next = null; assert.strictEqual(GT.nextSteps(W)[0].key, 'keeper'); GT.hire('green'); GT.S.flags.next = null; assert.notStrictEqual(GT.nextSteps(W)[0].key, 'keeper');
});

test('a spot for a hole is on our own land, fits, and keeps clear of the other holes', () => {
  const W = club(); W.own.fill(1); holes(W, 6); const pars = new Set(W.holes.map(h => h.par)); assert.ok(pars.size === 3, 'a mixture of pars');
  for (const h of W.holes) { assert.ok(!h.wrong); for (const p of h.line) assert.ok(GT.owned(W, p.x, p.y)); for (const o of W.holes) if (o !== h) assert.ok(h.line.every(p => o.line.every(q => GT.dist(p.x, p.y, q.x, q.y) > 2)), 'they do not cross'); }
  assert.strictEqual(GT.goodSpot(W), GT.goodSpot(W), 'it is remembered while nothing changes');
});

test('something too dear becomes something to save for, with money left over for wages', () => {
  const W = club(); holes(W, 3); GT.S.money = 3000; const q = GT.nextSteps(W).find(s => s.saving); assert.ok(q); assert.match(q.text, /^Save up/); assert.ok(q.need > q.have); assert.strictEqual(q.have, 3000);
  GT.S.money = 1e6; assert.ok(!GT.nextSteps(W).some(s => s.saving));
});

test('grumbles turn into something to do, and are given a day once it is done', () => {
  const W = club(); W.own.fill(1); holes(W, 3); GT.S.money = 1e6; run(1.5); const what = 'Needing a toilet and not finding one'; W.week.down[what] = { n: 60, by: 900 };
  assert.ok(GT.grumbles(W).some(q => q.what === what)); assert.ok(keys(W).includes('toilet')); const b = GT.addBuild(W, 'toilet', 40, 40, 0); assert.ok(b);
  assert.ok(!GT.grumbles(W).some(q => q.what === what), 'it has just been seen to'); GT.S.day += 1; GT.S.tod += 1; W.eased.week = Math.floor(GT.S.day / 7); assert.ok(!GT.grumbles(W).some(q => q.what === what && q.n > 59), 'only the new ones count');
});

test('every grumble with a cure gives a whole suggestion', () => {
  const W = club(); W.own.fill(1); holes(W, 5); GT.S.money = 1e6; W.stars = 4; run(0.3); let n = 0;
  for (const what of Object.keys(GT.CURED)) { const q = GT.cure(W, what, 7); if (!q) continue; n++; for (const k of ['key', 'text', 'why', 'button']) assert.ok(q[k] && !/undefined|NaN|null/.test(q[k]), `${what}: ${k} is ${q[k]}`); assert.strictEqual(typeof q.go, 'function'); assert.ok(q.text.length < 40, q.text); }
  assert.ok(n > 14, `${n} cures`);
});

test('each thing the next star needs leads somewhere, at every rating', () => {
  for (const stars of [1, 2, 3, 4]) { const W = club(); W.own.fill(1); holes(W, 4); GT.S.money = 1e6; W.stars = stars; W.rep = 21; run(0.2); const L = GT.starSteps(W); assert.ok(L.length > 4); for (const q of L) { assert.ok(q.key); if (!q.done) assert.ok(q.step && q.step.text && q.step.go, `${stars} stars: ${q.key}`); else assert.strictEqual(q.step, null); } }
});

test('Morag has an answer to every question, at every stage', () => {
  for (const n of [0, 1, 5]) { const W = club(); W.own.fill(1); holes(W, n); run(n ? 2 : 0.2); for (const q of GT.QUESTIONS) { const a = GT.morag(W, q.key); assert.ok(a.text.length > 20 && !/undefined|NaN|null/.test(a.text), `${q.key}: ${a.text}`); for (const s of a.steps) assert.ok(s.text && s.button && !/undefined|NaN/.test(s.why), `${q.key}: ${s.why}`); } }
});

test('it works in the sandbox, after five stars, and with nonsense in the save', () => {
  let W = club({ mode: 'sandbox' }); W.own.fill(1); holes(W, 2); assert.ok(GT.nextSteps(W).length); assert.ok(!keys(W).includes('debt'));
  W = club(); W.own.fill(1); holes(W, 3); W.stars = 5; assert.ok(GT.nextSteps(W).length); assert.deepStrictEqual(GT.starSteps(W), []);
  for (const bad of [5, 'x', null, [], { week: 0, of: 7 }, { week: Math.floor(GT.S.day / 7), of: { 'Dull holes': 3 } }]) { W.eased = bad; assert.ok(GT.nextSteps(W).length); }
});

test('it is quick', () => { const W = club(); W.own.fill(1); holes(W, 6); run(1); GT.nextSteps(W); const t = performance.now(); for (let k = 0; k < 50; k++) GT.nextSteps(W); assert.ok((performance.now() - t) / 50 < 12); });
