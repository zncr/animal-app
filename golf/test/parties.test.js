// The junior academy, the simulators, weddings and charity days.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const put = (type, near) => { const W = GT.W, c = near || W.builds.find(b => b.type === 'club'); for (let r = 4; r < 40; r++) for (let a = 0; a < 24; a++) { const x = Math.round(c.x + Math.cos(a / 3.8) * r), y = Math.round(c.y + Math.sin(a / 3.8) * r); if (GT.inside(x, y) && !GT.canBuild(W, type, x, y, 0)) { const r = GT.build(type, x, y, 0); if (r.ok) return W.builds[W.builds.length - 1]; } } assert.fail('no room for ' + type); };
const club = holes => { GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; GT.S.money = 1e6; W.own.fill(1); W.stars = 3; W.rep = 60; W.builds.find(b => b.type === 'club').lvl = 2; for (let k = 0; k < holes; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); GT.hire('green'); return W; };
const days = n => { const d = GT.S.day + n; while (GT.S.day < d) GT.step(); };

test('children come to the academy after school, get better, and join the club', () => {
  const W = club(5); const b = put('academy'); let seen = 0, early = 0; const off = d => { if (d.g.kind === 'junior') { seen++; if (GT.weekday() < 5 && GT.S.tod < 14.5) early++; } }; GT.on('arrive', off); const joined = []; GT.on('member', d => d.joined && joined.push(d.m.name)); days(6); assert.ok(seen > 15, `${seen} lessons`); assert.equal(early, 0); assert.ok(b.cash > 0); assert.ok(W.pupils.length > 3 && W.pupils.length <= 16); assert.ok(W.pupils.every(p => p.look.kid));
  const p = W.pupils[0]; p.visits = 8; const n = W.members.length; days(3); assert.ok(!W.pupils.includes(p), 'grew up'); assert.ok(W.members.some(q => q.name === p.name && !q.look.kid)); assert.ok(W.members.length > n);
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.equal(S.sites[0].pupils.length, W.pupils.length); assert.deepEqual(GT.goodPupils([null, { look: 3 }, 'x']), []);
});

test('the simulators fill up when it rains', () => {
  const W = club(3); const b = put('sims'); GT.sky.kind = 'sun'; days(1); const at = k => { GT.sky.kind = k; W.rev++; return GT.crowdToday(W); }; const sun = at('sun'), rain = at('rain'); assert.ok(rain.sim > sun.sim * 1.2, `${sun.sim} ${rain.sim}`); assert.ok(rain.golf < sun.golf); days(2); assert.ok(b.cash > 0);
});

test('a small wedding is paid for and the course stays open; a grand one has the place to itself', () => {
  const W = club(6); W.rep = 70; const q = GT.askParty(W, { kind: 'wedding' }); assert.ok(q && q.sum > 1000, JSON.stringify(q)); assert.ok(GT.weekday(q.day) > 3); assert.ok(GT.answerParty(W, true).ok); assert.ok(!GT.closedOn(W, q.day)); const g = GT.askParty(W, { kind: 'grand' }); if (g) { assert.ok(g.sum > q.sum); assert.ok(GT.answerParty(W, true).ok); assert.ok(GT.closedOn(W, g.day)); assert.equal(GT.offerTee(W, [], 20, 2, 3), GT.offerTee(W, [], 20, 2, 3) && GT.offerTee(W, [], 20, 2, 3)); assert.equal(GT.bookTee(W, g.day, { n: 2, name: 'Ann' }, 20), null); assert.ok(!GT.bookEvent('club', g.day).ok); }
  let guests = 0, golf = 0; GT.on('arrive', d => { if (d.g.kind === 'guest') guests++; if (d.g.kind === 'visitor' && g && GT.S.day === g.day) golf++; }); days(12); assert.ok(guests >= 20, `${guests} guests`); assert.equal(W.fete.days.length, 0); assert.equal(W.fete.done.filter(d => d.kind !== 'charity').length, g ? 2 : 1); assert.ok(W.fete.done.every(d => d.sum > 0 && d.mark > 0)); assert.equal(golf, 0);
});

test('on a charity day the green fees are given away and the club is better liked', () => {
  const W = club(6); W.rep = 50; const q = GT.askParty(W, { kind: 'charity' }); assert.ok(GT.answerParty(W, true).ok); while (GT.S.day < q.day || GT.S.tod < 19) GT.step(); const fees = GT.S.today.fees, rep = W.rep; assert.ok(fees > 0); while (W.fete.days.length) GT.step(); assert.ok(GT.S.today.party <= -fees); assert.ok(W.rep > rep + 1); assert.match(W.fete.done[0].title, /^A day for the/);
});

test('saying no, calling off, and nonsense from a save', () => {
  const W = club(6); GT.askParty(W, { kind: 'wedding' }); assert.ok(GT.answerParty(W, false).ok); assert.equal(W.fete.days.length, 0); assert.ok(!GT.answerParty(W, true).ok); const q = GT.askParty(W, { kind: 'charity' }); GT.answerParty(W, true); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.deepEqual(S.sites[0].fete, W.fete); assert.ok(GT.dropParty(W, q.id).ok); assert.equal(GT.goodFete('x'), null); assert.deepEqual(GT.goodFete({ days: [{ kind: 'riot' }, 4], ask: [] }), { ask: null, days: [], last: -9, done: [] });
});
