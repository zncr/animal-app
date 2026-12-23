// Society days: asked for, fitted in, played, fed and paid for with one bill.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
function club(n, o) {
  GT.R = GT.rng(11); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; W.own.fill(1); GT.S.money = 1e6;
  for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); W.stars = 2; W.rep = 45; W.builds.find(b => b.type === 'club').lvl = 1; for (let k = 0; k < Math.ceil(n / 4); k++) GT.hire('green'); W.fee = Math.round(GT.feeFair(W));
  GT.sky = Object.assign({}, GT.sky, { kind: 'sun', rain: 0 }); return W;
}
const day = f => { const d = GT.S.day; while (GT.S.day === d) { GT.step(); if (f) f(); } };

test('they ask, are answered, and stand on the sheet at their own times', () => {
  const W = club(6), q = GT.askSociety(W); assert.ok(q); assert.ok(q.n >= 12 && q.n <= 20 && q.n % 4 === 0); assert.ok(q.day > GT.S.day + 2 && q.day <= GT.S.day + 6); assert.ok(q.lunch > 0); assert.strictEqual(q.sum, Math.round(q.n * (q.f * q.k + q.lunch)));
  assert.strictEqual(GT.askSociety(W), null, 'one at a time'); const before = GT.weekPlan(W).booked; assert.ok(GT.answerSociety(W, true).ok);
  const rows = GT.teeRows(W, q.day).filter(r => r.q === q.id); assert.strictEqual(rows.reduce((a, r) => a + r.n, 0), q.n); assert.strictEqual(new Set(rows.map(r => r.t)).size, rows.length); for (const r of rows) assert.ok(GT.teeTod(r.t) < 12);
  assert.ok(GT.weekPlan(W).booked >= before + q.n * q.f * q.k * 0.99, 'the money is planned'); assert.ok(GT.weekPlan(W).rows.some(r => r.name === 'Society lunches')); assert.strictEqual(W.soc.ask, null);
});

test('they come on the day, play, eat and pay one bill, and nobody is charged at the desk', () => {
  let W, q, fees = 0, tries = 0, paid = null; const off = GT.on; const seen = new Set(); let charged = 0;
  W = club(6); q = GT.askSociety(W, { who: 0 }); assert.ok(GT.answerSociety(W, true).ok); GT.on('leave', e => { const r = e.g.group.row; if (r && r.q === q.id) { seen.add(e.g.id); if (e.g.paid) charged++; } });
  while (GT.S.day <= q.day + 1 && tries++ < 12) day(() => { if (GT.sky.kind !== 'sun') GT.sky = Object.assign({}, GT.sky, { kind: 'sun', rain: 0, wind: 4 }); }); paid = W.soc.done[0]; assert.ok(paid, 'it is over'); assert.strictEqual(paid.who, 0);
  assert.ok(paid.n >= q.n * 0.7, `${paid.n} of ${q.n} played`); assert.strictEqual(charged, 0); assert.ok(paid.paid > q.sum * 0.6 && paid.paid < q.sum * 1.2, `paid ${paid.paid}, expected about ${q.sum}`); assert.ok(paid.mood > 40, `mood ${paid.mood}`); assert.deepStrictEqual(W.soc.days, []);
});

test('no is no, and silence loses them', () => {
  let W = club(5); GT.askSociety(W); assert.ok(GT.answerSociety(W, false).ok); assert.strictEqual(W.soc.ask, null); assert.deepStrictEqual(W.soc.days, []); assert.strictEqual(GT.answerSociety(W, true).ok, false);
  W = club(5); GT.askSociety(W); day(); day(); assert.ok(!W.soc.ask || W.soc.ask.by >= GT.S.day);
});

test('they can be asked for more, once', () => {
  let up = 0, same = 0, gone = 0; for (let k = 0; k < 40; k++) { const W = club(3); GT.R = GT.rng(k * 7 + 1); const q = GT.askSociety(W), was = q.sum, r = GT.haggleSociety(W); assert.ok(r.ok && r.said); if (r.gone) { gone++; assert.strictEqual(W.soc.ask, null); } else { q.sum > was ? up++ : same++; assert.strictEqual(GT.haggleSociety(W).ok, false); } } assert.ok(up > 8 && same > 2 && gone > 0, `${up} ${same} ${gone}`);
});

test('a tournament on the day turns them away, and removed holes do no harm', () => {
  let W = club(9); const q = GT.askSociety(W); GT.answerSociety(W, true); const rep = W.rep; assert.ok(GT.bookEvent('club', q.day).ok); assert.deepStrictEqual(W.soc.days, []); assert.ok(W.rep < rep); assert.ok(!GT.teeRows(W, q.day).length);
  W = club(5); const p = GT.askSociety(W); GT.answerSociety(W, true); for (const h of W.holes.slice()) GT.dropHole(h); for (let k = 0; k < 9 && GT.S.day <= p.day + 1; k++) day(); assert.deepStrictEqual(W.soc.days, []);
});

test('it needs three holes, and nonsense in a save does no harm', () => {
  const W = club(2); assert.strictEqual(GT.askSociety(W), null); for (const bad of [undefined, 5, 'x', [], { ask: 7, days: 'q', done: [1, null, { who: 99 }], last: NaN }, { ask: { who: 1, id: 'a', day: 5, n: 1e9, f: -5, k: 'x' }, days: [{}] }]) { const s = GT.goodSociety(bad); assert.ok(Array.isArray(s.days) && Array.isArray(s.done)); if (s.ask) assert.ok(s.ask.n <= 20 && s.ask.f >= 0 && isFinite(s.ask.sum)); }
  const V = club(5); GT.askSociety(V); GT.answerSociety(V, true); assert.deepStrictEqual(GT.goodSociety(JSON.parse(JSON.stringify(V.soc))), V.soc);
});
