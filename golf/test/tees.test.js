// The tee sheet: times eight minutes apart, people who book, the price they were told, fewer queues and what is coming in.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');

// A club with n ready-made holes on land it owns, run for some days.
function club(n, days, seed) {
  GT.R = GT.rng(seed || 3); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W, r = GT.rng(4); GT.S.money = 1e6; W.own.fill(1);
  for (let k = 0; k < 1200 && W.holes.length < n; k++) { const q = GT.planHole(W, GT.shapeHole(r.pick(GT.SHAPES), r.int(14, 82), r.int(14, 82), r() * 6.283, false)); if (!q.wrong.length) GT.addHole(q); }
  assert.equal(W.holes.length, n); W.rep = 55; W.fee = Math.round(GT.feeFair(W)); GT.hire('green'); GT.hire('green'); while (GT.S.day < days) GT.step(); return W;
}
const all = W => Object.values(W.sheet.days).flat();

test('times are eight minutes apart, and no two groups have the same one', () => {
  assert.equal(GT.clockText(GT.teeTod(4)), '6:32'); assert.equal(Math.round((GT.teeTod(5) - GT.teeTod(4)) * 60), 8);
  const W = club(6, 8); assert.ok(all(W).length > 15, `${all(W).length} bookings`);
  for (const d in W.sheet.days) { const L = W.sheet.days[d].filter(r => r.s !== 2).map(r => r.t); assert.equal(new Set(L).size, L.length); assert.ok(+d >= GT.S.day && +d <= GT.S.day + GT.TEE_AHEAD); }
  const [soon, late] = [1, 6].map(k => GT.teeDay(W, GT.S.day + k).groups); assert.ok(soon > late, `${soon} tomorrow, ${late} in six days`);
});

test('a second group that wants the same time is offered one near it', () => {
  const W = club(3, 0), day = GT.S.day + 2, a = GT.bookTee(W, day, { n: 3, name: 'Ann Other' }, 12), b = GT.bookTee(W, day, { n: 2, name: 'Bob Other' }, 12);
  assert.equal(a.t, 12); assert.ok(b && b.t !== 12 && Math.abs(b.t - 12) <= 20); assert.equal(a.f, GT.feeNow(W, GT.teeTod(12), day)); assert.equal(GT.teeDay(W, day).booked, [a, b].reduce((s, r) => s + r.f * r.n * r.k.length, 0));
  let n = 0; while (GT.bookTee(W, day, { n: 4, name: 'Many More' }, 30)) assert.ok(++n < 60); assert.ok(n > 1, 'the sheet fills up, and then says no');
});

test('people who booked arrive, start close to their time and pay the price they were told', () => {
  const late = []; // one day can be unlucky, so three are judged together
  for (const seed of [3, 4, 5]) { const W = club(3, 4, seed); while (!GT.toCome(W).some(r => !r.m) || GT.S.tod < 6.1) GT.step(); for (const r of GT.toCome(W)) r.o = 0.01; W.fee += 5; W.feeEnd = W.fee; const seen = new Map();
  for (const day = GT.S.day; GT.S.day === day;) { GT.step(); for (const q of GT.groups) if (q.row && !q.at && q.state === 'play' && !seen.has(q.id)) { seen.set(q.id, q.row); late.push((GT.S.tod - GT.teeTod(q.row.t)) * 60); if (!q.row.m) for (const g of q.players) assert.equal(g.paid, q.row.f * q.row.k.length); } }
  assert.ok(seen.size >= 3, `${seen.size} groups`); }
  assert.ok(late.every(m => m > -9), 'nobody goes before their time'); late.sort((a, b) => a - b); assert.ok(late[late.length >> 1] < 25, `half of them wait less than ${late[late.length >> 1].toFixed(0)} minutes`);
});

test('those who book wait less than those who turn up', () => {
  let b = [0, 0], w = [0, 0], W; for (const seed of [3, 4, 5]) { W = club(6, 4, seed); const seen = new Set(); // one week can be unlucky, so three are judged together
  while (GT.S.day < 10) { GT.step(); for (const q of GT.groups) if (q.state === 'play' && !q.at && ['visitor', 'member'].includes(q.kind) && !seen.has(q.id)) { seen.add(q.id); const L = q.row ? b : w; L[0]++; L[1] += Math.max(0, q.teed - (q.queued || q.teed)); } } }
  assert.ok(b[0] > 40 && w[0] > 15, `${b[0]} booked, ${w[0]} turned up`); assert.ok(b[1] / b[0] < w[1] / w[0], `${(b[1] / b[0] * 5).toFixed(0)} against ${(w[1] / w[0] * 5).toFixed(0)} minutes`); assert.ok(W.stats.rounds > 100);
});

test('what the sheet calls likely is close to what comes in', () => {
  const W = club(6, 6); let said = 0, came = 0; for (let k = 0; k < 7; k++) { said += GT.teeDay(W, GT.S.day + 1).likely; const day = GT.S.day; while (GT.S.day < day + 2) GT.step(); came += GT.S.ledger[GT.S.ledger.length - 1].cats.fees || 0; }
  assert.ok(said / came > 0.7 && said / came < 1.4, `${said.toFixed(0)} said, ${came.toFixed(0)} came`);
  const P = GT.weekPlan(W); assert.ok(P.booked > 0 && P.likely >= P.booked && P.groups > 5); assert.equal(Math.round(P.total), Math.round(P.rows.reduce((a, r) => a + r.v, 0))); assert.ok(P.rows.some(r => /Wages/.test(r.name) && r.v < 0));
});

test('bad weather makes some of them call it off', () => {
  const W = club(6, 6); while (GT.S.tod < 6.05) GT.step(); const n = GT.toCome(W).length, day = GT.S.day; assert.ok(n > 5); for (const r of GT.toCome(W)) r.o = 1; const now = GT.skyNow; GT.skyNow = () => 0.15;
  while (GT.S.day === day && GT.S.tod < 20) GT.step(); GT.skyNow = now; assert.ok(GT.teeDay(W, day).off >= n * 0.5, `${GT.teeDay(W, day).off} of ${n}`);
});

test('members book too, for nothing, and one member never has two times on one day', () => {
  const W = club(6, 0); for (let k = 0; k < 40; k++) W.members.push({ id: 'm' + k, name: 'Member Number ' + k, skill: 0.4, reach: 0.9, look: GT.randomLook(GT.R), mood: 75, since: 0, paidTo: 999, last: -3 });
  while (GT.S.day < 6) GT.step(); const M = all(W).filter(r => r.m); assert.ok(M.length > 8, `${M.length}`); assert.ok(M.every(r => r.f === 0 && r.m.length === r.n));
  for (const d in W.sheet.days) { const ids = W.sheet.days[d].filter(r => r.m && r.s !== 2).flatMap(r => r.m); assert.equal(new Set(ids).size, ids.length); }
});

test('a tournament clears its day, and the people who had booked are moved', () => {
  const W = club(9, 6); W.stars = 5; W.rep = 90; const day = GT.S.day + 4; for (const t of [20, 40, 60]) assert.ok(GT.bookTee(W, day, { n: 2, name: 'Ann Other' }, t)); const E = GT.EVENTS.find(e => !GT.eventWhyNot(W, e.key)); assert.ok(E, 'something can be held');
  assert.ok(GT.bookEvent(E.key, day).ok); assert.equal(GT.teeRows(W, day).length, 0); assert.ok(GT.teeDay(W, day).closed); assert.equal(GT.bookTee(W, day, { n: 2, name: 'Late Caller' }), null); assert.ok(GT.S.news.some(n => /had booked for then/.test(n.text)));
});

test('the sheet survives a save, and nonsense in one does no harm', () => {
  const W = club(6, 5), o = JSON.parse(JSON.stringify(GT.pack(GT.S))), S = GT.unpack(o); assert.deepEqual(S.sites[0].sheet, JSON.parse(JSON.stringify(W.sheet))); assert.ok(JSON.stringify(W.sheet).length < 16000);
  assert.deepEqual(GT.goodSheet(null), { days: {}, no: {}, per: 0 }); assert.deepEqual(GT.goodSheet({ days: { x: [], 3: 'no', 4: [null, { t: 'a' }, { t: 5, n: 2, k: [1], w: '<b>', f: -3, s: 9 }] }, no: 7, per: 'x' }), { days: { 4: [{ t: 5, n: 2, w: 'b', k: [1], f: 0, o: 1, s: 2 }] }, no: {}, per: 0 });
  delete o.sites[0].sheet; const T = GT.unpack(o); GT.S = T; GT.enter ? GT.enter(0) : 0; for (let k = 0; k < 400; k++) GT.step();
});
