// The leaderboards: players at the club, the hundred best clubs, and the yearly club championship.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const club = (holes, members) => { GT.R = GT.rng(3); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; GT.S.money = 1e6; W.own.fill(1); for (let k = 0; k < holes; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); W.stars = 3; W.rep = 50; W.builds.find(b => b.type === 'club').lvl = 2; for (let k = 0; k < (members || 0); k++) W.members.push({ id: 'm' + k, name: 'Member ' + k, look: GT.randomLook(GT.R), skill: 0.2 + k * 0.03, reach: 0.9, since: 0, mood: 60, fav: null, grudge: null, why: '', visits: 3, best: null, paidTo: 99, last: 0 }); return W; };
const days = n => { const d = GT.S.day + n; while (GT.S.day < d) GT.step(); };

test('everybody is on the list, in the order asked for', () => {
  const W = club(4, 9); W.members[2].best = { to: -3, holes: 9 }; W.members[3].best = { to: 5, holes: 9 }; W.members[4].wins = 2; const L = GT.players(W, 'hcp'); assert.equal(L.length, 10); for (let i = 1; i < L.length; i++) assert.ok(L[i].hcp >= L[i - 1].hcp);
  assert.equal(GT.players(W, 'best')[0].id, 'm2'); assert.equal(GT.players(W, 'wins')[0].id, 'm4'); assert.equal(GT.players(W, 'nonsense')[0].id, L[0].id); GT.emit('ace', { g: { memberId: 'm5', name: 'Member 5' }, hole: W.holes[0] }); assert.equal(GT.players(W, 'aces')[0].id, 'm5');
  GT.addRound({ card: W.holes.map(h => ({ id: h.id, par: h.par, n: h.par - 1 })) }); assert.deepEqual(GT.players(W).find(q => q.kind === 'you').best, { to: -4, holes: 4 });
});

test('a hundred clubs with names of their own, and a poor club is not one of them', () => {
  const W = club(1); const L = GT.country(W); assert.equal(L.length, 101); assert.equal(new Set(L.map(c => c.name)).size, 101); assert.equal(GT.rankOf(W), 0); assert.equal(L.filter(c => c.near).length, 4); for (let i = 1; i < L.length; i++) assert.ok(L[i].pts <= L[i - 1].pts); assert.deepEqual(GT.country(W).map(c => c.name), L.map(c => c.name), 'the same when asked again'); assert.equal(GT.clubPoints(W).reduce((a, q) => a + q.of, 0), 100);
});

test('a better club climbs, and each new height is paid for once', () => {
  const W = club(9); GT.hire('green'); GT.hire('green'); W.rep = 75; W.held = { club: { n: 1, day: 0, best: 60 }, cup: { n: 1, day: 0, best: 60 } }; const pos = GT.rankOf(W); assert.ok(pos > 0 && pos < 95, `place ${pos}`); days(7); const n = W.ranks.best, took = () => GT.S.ledger.reduce((a, d) => a + (d.cats.prize || 0), 0) + (GT.S.today.prize || 0); assert.ok(n >= 1); assert.ok(W.ranks.pos); const was = W.ranks.best; days(7); assert.ok(W.ranks.best >= was); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.deepEqual(S.sites[0].ranks, W.ranks); assert.deepEqual(GT.goodRanks({ pos: 'x', was: 1e9, best: -4 }), { pos: 0, was: 100, best: 0 });
});

test('the club championship is for members, and the winner goes on the honours board', () => {
  const W = club(9, 5); assert.match(GT.eventWhyNot(W, 'champs'), /Needs 8 members/); for (let k = 5; k < 12; k++) W.members.push(Object.assign({}, W.members[0], { id: 'm' + k, name: 'Member ' + k, skill: 0.3 + k * 0.03 }));
  assert.equal(GT.eventWhyNot(W, 'champs'), null); const r = GT.bookEvent('champs', GT.S.day + 3); assert.ok(r.ok, r.why); assert.ok(r.event.field.every(p => p.member)); assert.ok(GT.enterEvent('auto').ok); W.members.splice(3, 1); days(4); const H = GT.honours(W); assert.equal(H.length, 1); assert.equal(W.event.state, 'done'); assert.ok(W.event.field.every(p => p.you || W.members.some(q => q.id === p.id) || p.member)); assert.ok(W.event.field.some(p => p.you)); if (!H[0].you) assert.equal(W.members.find(q => q.name === H[0].name).wins, 1);
  assert.match(GT.eventWhyNot(W, 'champs'), /not long ago/); W.name = 'Another name'; assert.equal(GT.honours(W).length, 1, 'a new name keeps the board');
});
