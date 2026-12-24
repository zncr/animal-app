// The young golfers: found on the course, taught by it, off to tournaments, up to the World Golf Tour, and along to the next club.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const KEYS = ['hit', 'straight', 'short', 'putt', 'nerve'];
function club(o) {
  GT.settings = {}; GT.saveSettings = () => {}; GT.R = GT.rng(5); GT.newGame(Object.assign({ biome: 'park', seed: 5, mode: 'career', diff: 1 }, o)); const W = GT.W; W.own.fill(1); GT.S.money = 1e7; for (let k = 0; k < 6; k++) GT.addHole(GT.goodSpot(W).plan); for (const h of W.holes) GT.rateHole(W, h); return W;
}
const days = n => { for (let i = 0; i < n * 3600; i++) GT.step(); };
const take = n => { const K = GT.kids(); K.cand = { day: GT.S.day, kid: GT.newKid(GT.rng(n)), done: true }; return GT.pickKid(true); };

test('a child comes to play, does well, and is offered; somebody to look after goes to a tournament', () => {
  club(); let found = null, cup = null, was = GT.S; GT.on('kidFound', e => { if (GT.S === was) found = found || e; }); GT.on('kidCup', e => { if (GT.S === was) cup = cup || e; });
  for (let i = 0; i < 3600 * 5 && !found; i++) GT.step(); assert.ok(found, 'found'); assert.ok(found.card.length >= 2); assert.ok(GT.S.day >= 1); const age = GT.kidAge(found.kid); assert.ok(age >= 8 && age < 14); assert.ok(found.kid.look.kid && found.kid.look.hair < 5);
  const r = GT.pickKid(true); assert.ok(r.ok && r.lead); assert.strictEqual(GT.leadOf(), r.kid); const before = GT.kidLevel(r.kid);
  let seen = false; for (let i = 0; i < 3600 * 4; i++) { GT.step(); seen = seen || GT.golfers.some(g => g.kidId === r.kid.id); } assert.ok(seen, 'they practise here'); assert.ok(GT.kidLevel(r.kid) > before + 2); assert.ok(cup, 'a tournament'); assert.strictEqual(cup.on, r.kid); assert.strictEqual(r.kid.res.length, 1); assert.ok(r.kid.pts > 0);
});

test('nobody turns up in a challenge or the demo, and nobody answers means the first is taken on', () => {
  GT.startChallenge('bank'); days(2); assert.ok(!GT.S.kids || !GT.S.kids.list.length); assert.ok(!GT.S.kids || !GT.S.kids.cand);
  club(); const K = GT.kids(); K.cand = { day: 0, kid: GT.newKid(GT.rng(3)), done: true }; GT.S.day = 2; GT.emit('dayStart', 2); assert.strictEqual(K.list.length, 1); assert.ok(GT.leadOf());
});

test('one to look after and three to watch, swapped and let go', () => {
  club(); for (let i = 0; i < 4; i++) assert.ok(take(i + 1).ok); const K = GT.kids(), a = K.list[0]; assert.strictEqual(K.on, a.id); const r = take(9); assert.ok(!r.ok); assert.ok(K.cand); assert.ok(!GT.pickKid(true, a.id).ok, 'not the one looked after'); assert.ok(GT.pickKid(true, K.list[1].id).ok); assert.strictEqual(K.list.length, 4);
  assert.ok(GT.leadKid(K.list[2].id).ok); assert.strictEqual(K.on, K.list[2].id); GT.dropKid(K.on); assert.strictEqual(K.list.length, 3); assert.ok(GT.leadOf()); for (const k of K.list.slice()) GT.dropKid(k.id); assert.strictEqual(GT.leadOf(), null); assert.ok(new Set(K.list.map(k => k.trait)).size === K.list.length);
});

test('they learn what the course teaches, more with a focus, a teacher and somebody looking after them', () => {
  const W = club(), L = GT.kidLessons(W); for (const q of KEYS) assert.ok(L[q] >= 0 && L[q] <= 1); for (const h of W.holes) h.slope = 3; W.cut = 2; W.rev++; assert.ok(GT.kidLessons(W).putt > L.putt + 0.2, 'wild fast greens teach putting');
  const grow = f => { GT.S.kids = undefined; take(4); const k = GT.leadOf(); GT.kids().next = 1e9; GT.kids().story = 1e9; f(k); const was = { ...k.ab }; for (let d = 1; d <= 12; d++) { GT.S.day = d; GT.kids().ev = 1e9; GT.emit('dayStart', d); } GT.S.day = 0; const out = { all: GT.kidLevel(k) }; for (const q of KEYS) out[q] = k.ab[q] - was[q]; return out; };
  const plain = grow(() => {}), putt = grow(k => { k.focus = 'putt'; }), watched = grow(k => { GT.kids().on = 'nobody'; }); assert.ok(putt.putt > plain.putt * 1.05 || plain.putt > 0 && putt.putt >= plain.putt); assert.ok(watched.all < plain.all - 2);
  W.builds.push({ id: 9e5, type: 'academy', lvl: 0, x: -40, y: -40 }); const taught = grow(() => {}); W.builds.pop(); assert.ok(taught.all > plain.all + 0.5, `${plain.all} ${taught.all}`);
});

test('a tournament adds up: places, scores, big shots that fit the score', () => {
  club(); take(1); take(2); const K = GT.kids(); for (let stage = 0; stage < 5; stage++) for (let n = 0; n < 6; n++) {
    for (const k of K.list) k.stage = stage; const E = GT.kidPlay(stage, K.list); assert.strictEqual(E.rows.length, GT.KID_STAGES[stage].n); assert.strictEqual(new Set(E.rows.map(p => p.name)).size, E.rows.length); assert.strictEqual(E.rows[0].pos, 1); assert.strictEqual(E.rows.filter(p => p.pos === 1).length, 1);
    E.rows.forEach((p, i) => { assert.strictEqual(p.holes.length, E.pars.length); assert.strictEqual(p.holes.reduce((a, v) => a + v, 0), p.over); assert.strictEqual(p.cum[p.cum.length - 1], p.over); if (i) { assert.ok(p.over >= E.rows[i - 1].over); assert.ok(p.pos >= E.rows[i - 1].pos); } });
    const me = E.rows.find(p => p.kidId === K.on), riv = E.rows.find(p => p.rival); assert.ok(riv); assert.ok(E.shots.length >= 4 && E.shots.length <= 13); assert.strictEqual(E.shots[E.shots.length - 1].i, E.pars.length - 1); let last = -1; for (const s of E.shots) { assert.ok(s.i >= last); last = s.i; assert.strictEqual(s.over, (s.who === 'me' ? me : riv).holes[s.i]); assert.ok(!/[{}]|undefined/.test(s.say + s.then)); assert.strictEqual(s.ok, s.over <= 0); }
  }
});

test('raised well they reach the World Golf Tour, and winning it leaves a trophy, points and a crowd', () => {
  const W = club(); take(1); const K = GT.kids(), k = GT.leadOf(); K.next = 1e9; W.builds.push({ id: 9e5, type: 'academy', lvl: 0, x: -40, y: -40 }); let on = 0;
  for (let d = 1; d <= 110 && !on; d++) { GT.S.day = d; GT.emit('dayStart', d); if (K.ask) assert.ok(GT.answerKid(d % 2 ? 'a' : 'b').text); const g = GT.gearNext(k); if (g && k.stage >= g.from) assert.ok(GT.buyGear(k.id).ok); if (d >= K.ev) GT.kidDay(); if (k.stage === 4) on = d; } assert.ok(on > 30 && on < 90, `day ${on}`);
  for (const q of KEYS) k.ab[q] = 99; k.joy = 100; const rep = (W.rep = 50); let won = 0; for (let n = 0; n < 10 && !k.titles; n++) { GT.S.day++; GT.kidDay(); } assert.strictEqual(k.titles, 1); assert.ok(GT.career().cups.some(q => q.cup === 'The World Golf Tour' && q.who === k.name)); assert.ok(GT.skillPoints().kids >= 4); assert.ok(W.rep > rep); assert.ok(GT.kidReasons().length); assert.strictEqual(GT.kidTable().length, 0, 'a new season');
});

test('every story reads well and has two answers that work', () => {
  club(); take(1); const K = GT.kids(), k = GT.leadOf(); GT.kidPlay(0, K.list); for (const key of Object.keys(GT.KID_STORIES)) for (const z of ['a', 'b']) { K.ask = { key, id: k.id, day: 0 }; const q = GT.kidAsk(); for (const t of [q.title, q.text, q.a, q.b]) assert.ok(t && !/[{}]|undefined/.test(t), t); const r = GT.answerKid(z); assert.ok(r.text && !/[{}]|undefined/.test(r.text)); assert.strictEqual(K.ask, null); for (const a of KEYS) assert.ok(k.ab[a] >= 0 && k.ab[a] <= 99); }
});

test('they are saved, survive rubbish, and come along to the next club', () => {
  club(); take(1); take(2); GT.S.day = 30; const K = GT.kids(), k = GT.leadOf(); k.stage = 4; GT.kidDay(); GT.emit('dayStart', 30); K.cand = { day: 30, kid: GT.newKid(GT.rng(5)), done: false }; const o = GT.unpack(JSON.stringify(GT.pack())); const near = v => JSON.parse(JSON.stringify(v, (_, q) => (typeof q === 'number' ? Math.round(q * 100) / 100 : q))); assert.deepStrictEqual(near(o.kids.list), near(K.list)); assert.strictEqual(o.kids.on, K.on); assert.ok(o.kids.tour && o.kids.rival && o.kids.cand); assert.deepStrictEqual(near(o.kids.tour), near(K.tour));
  for (const x of [null, 5, [], { list: [null, 4, { id: 'k1' }, { id: '__proto__', ab: {}, look: {} }, { id: 'k1', ab: { hit: 1e9 }, look: {}, trait: 'constructor' }], on: 'zz', tour: 5, ask: { key: 'toString' } }]) { const g = GT.goodKids(x); if (g) for (const q of g.list) { assert.ok(q.ab.hit <= 99); assert.ok(GT.KID_TRAITS[q.trait]); } }
  const age = GT.kidAge(k), box = GT.packUp(); assert.ok(box.kids); GT.newGame({ biome: 'links', seed: 8, mode: 'career' }); GT.moveOn(box); const n = GT.leadOf(); assert.strictEqual(n.id, k.id); assert.strictEqual(GT.kidAge(n), age); assert.ok(GT.kids().ev > GT.S.day && GT.kids().ev < 6);
});
