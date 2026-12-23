// The clubhouse: kitchen, rooms and looks; the companies who choose between the clubs; and the daily figures.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
function club(n, lvl, seed) {
  GT.R = GT.rng(seed || 11); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; W.own.fill(1); GT.S.money = 1e6;
  for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); W.stars = 3; W.rep = 55; W.builds.find(b => b.type === 'club').lvl = lvl; for (let k = 0; k < Math.ceil(n / 3); k++) GT.hire('green'); W.fee = Math.round(GT.feeFair(W)); return W;
}
const days = n => { for (let end = GT.S.day + n; GT.S.day < end;) GT.step(); };

test('kitchen and rooms wait for the clubhouse, cost money and pay it back', () => {
  const W = club(6, 0); assert.match(GT.houseWhyNot(W, 'food'), /Needs the clubhouse/); assert.equal(GT.improveHouse(W, 'food').ok, false); assert.equal(W.house, undefined, 'reading leaves no trace');
  const b = W.builds.find(q => q.type === 'club'); b.lvl = 1; const had = GT.S.money, keep = GT.dayCosts(W).keep, room = GT.memberRoom(W); assert.ok(GT.improveHouse(W, 'food').ok); assert.ok(GT.improveHouse(W, 'seat').ok);
  assert.equal(GT.S.money, had - GT.costOf(3500) - GT.costOf(3000)); assert.equal(GT.dayCosts(W).keep, keep + 45); assert.ok(GT.memberRoom(W) > room); assert.ok(GT.kitchenSells(W) > 1); assert.match(GT.houseWhyNot(W, 'food'), /Needs the pavilion/);
  b.lvl = 3; for (let k = 0; k < 2; k++) assert.ok(GT.improveHouse(W, 'food').ok); assert.equal(GT.improveHouse(W, 'food').ok, false); GT.S.money = 5; assert.match(GT.houseWhyNot(W, 'seat'), /afford/);
});

test('companies come only to a club with a kitchen, rooms and six holes, and better ones win more of them', () => {
  const W = club(6, 3); assert.match(GT.companiesWhyNot(W), /kitchen/); assert.equal(GT.companyLooks(W), null); GT.improveHouse(W, 'food'); assert.match(GT.companiesWhyNot(W), /dining room/); GT.improveHouse(W, 'seat'); assert.equal(GT.companiesWhyNot(W), null);
  assert.equal(GT.venues(W).length, 5); const L = [GT.companyShare(W)]; for (let k = 0; k < 2; k++) { GT.improveHouse(W, 'food'); GT.improveHouse(W, 'seat'); L.push(GT.companyShare(W)); } assert.ok(L[0] < L[1] && L[1] < L[2], L.join()); assert.ok(L[0] >= 3 && L[2] <= 90, L.join());
  let us = 0, them = 0; for (let k = 0; k < 200; k++) { W.soc = null; const p = GT.companyLooks(W); if (!p) continue; if (p.club) { them++; assert.ok(GT.whyPick(p).includes(p.club)); assert.equal(W.soc && W.soc.ask, null); } else { us++; assert.ok(GT.isCompany(W.soc.ask)); } } assert.ok(us > 200 * L[2] / 100 * 0.7, `${us} against ${them}, share ${L[2]}`); assert.ok(W.house.picks.length <= 6);
});

test('a company pays a good deal more than a society, room and all', () => {
  const W = club(9, 2); GT.improveHouse(W, 'food'); GT.improveHouse(W, 'seat'); const mean = who => { let a = 0; for (let k = 0; k < 40; k++) { W.soc = null; const q = GT.askSociety(W, { who: typeof who === 'number' ? who : GT.pickCompany(W), day: 5 }); a += q.sum / q.n; } return a / 40; };
  const soc = mean(4), co = mean(null); assert.ok(co > soc * 1.6, `${co.toFixed(0)} against ${soc.toFixed(0)} a head`); for (let k = 0; k < 60; k++) { W.soc = null; assert.ok(!GT.isCompany(GT.askSociety(W, { day: 5 }))); }
  W.soc = null; const q = GT.askSociety(W, { who: GT.pickCompany(W) }); assert.ok(q.hire > 0); assert.ok(GT.answerSociety(W, true).ok); assert.deepStrictEqual(GT.goodSociety(JSON.parse(JSON.stringify(W.soc))), W.soc); let hired = 0; const day = q.day; GT.on('dayEnd', d => { if (d === day) hired = GT.S.today.party || hired; });
  while (GT.S.day <= q.day + 1) { GT.step(); if (GT.sky.kind !== 'sun') GT.sky = Object.assign({}, GT.sky, { kind: 'sun', rain: 0, wind: 4 }); } const p = W.soc.done.find(d => d.who === q.who); assert.ok(p && p.n && p.paid > q.sum * 0.55, JSON.stringify(p));
});

test('colours and decorations are kept, and nonsense in a save does no harm', () => {
  const W = club(3, 1); GT.paintHouse(W, 'wall', 3); GT.paintHouse(W, 'roof', 99); assert.equal(W.house.roof, GT.ROOFS.length - 1); assert.ok(GT.buyDecor(W, 'goose').ok); assert.equal(GT.buyDecor(W, 'goose').ok, false); assert.equal(GT.buyDecor(W, 'moat').ok, false);
  assert.deepStrictEqual(GT.goodHouse(JSON.parse(JSON.stringify(W.house))), W.house); for (const bad of [5, 'x', [], { food: 9, seat: -4, wall: 'red', decor: ['goose', 'goose', 7, 'constructor'], picks: [null, { who: 3 }], last: NaN }]) { const h = GT.goodHouse(bad); if (h) assert.ok(h.food <= 3 && h.seat >= 0 && h.decor.length <= 1 && h.picks.length === 0); }
  assert.equal(GT.goodHouse(undefined), undefined);
});

test('the day is written down each evening, averages are right, and a save keeps them', () => {
  const W = club(6, 1); assert.equal(GT.statRows(W, 7).n, 0); days(5); assert.equal(W.daily.length, 5); const Q = GT.statRows(W, 7), of = k => Q.rows.find(r => r.T.key === k); assert.equal(Q.n, 5); assert.equal(Q.hired, 2);
  const L = W.daily, sum = k => L.reduce((a, q) => a + q[k], 0); assert.ok(sum('v') > 20); assert.ok(Math.abs(of('spent').now - sum('spent') / sum('v')) < 1e-9); assert.ok(of('first').now <= of('wait').now); assert.ok(of('mood').now > 0 && of('mood').now <= 100); assert.equal(of('net').now, L.reduce((a, q) => a + q.net, 0) / 5);
  assert.deepStrictEqual(GT.goodDaily(JSON.parse(JSON.stringify(L))), GT.goodDaily(L)); assert.equal(GT.goodDaily([1, null, { day: 'x' }, { day: 3, n: 'a', left: { hole: 2, odd: 9 } }]).length, 1); assert.deepStrictEqual(GT.goodDaily('no'), []); days(60); assert.equal(W.daily.length, 56);
});

test('what the greenkeepers do not get to is listed, with how many more it would take', () => {
  const W = club(9, 1); W.staff = []; GT.crew = []; days(2); let U = GT.undone(W); assert.ok(U.more >= 2, `${U.more}`); assert.match(U.says, /Nobody/); assert.ok(W.daily[W.daily.length - 1].left.hole === 9); while (GT.S.tod < 14) GT.step(); U = GT.undone(W); const q = U.list.find(k => k.key === 'hole'); assert.equal(q.n, 9); assert.deepEqual(q.holes, [1, 2, 3, 4, 5, 6, 7, 8, 9]); assert.equal(q.days, 2);
  GT.hire('green'); assert.match(GT.undone(W).says, /Your greenkeeper can keep about \d+ holes?/); for (let k = 0; k < 4; k++) GT.hire('green'); days(6); U = GT.undone(W); assert.equal(U.more, 0, U.says + JSON.stringify(W.daily.slice(-3).map(d => d.left)));
});
