/* The automatic backup, with pretend devices that share one pretend online document. What matters most is
 * what must never happen: a career replaced without the player knowing. */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const world = RM.makeWorld({ seed: 77 }), career = (money = 12.5, seed = 77) => JSON.parse(JSON.stringify({ seed, team: 9, founded: true, own: true, year: 2, past: 99, round: 0, rounds: 10, results: [], money, bank: world.teams.map(() => 9), teams: world.teams, P: world.P, W: world.W, dev: RM.freshDev(), tally: RM.freshTally(), heads: [], fitted: [] }));

function online() {
  const net = { doc: null, writes: 0, fail: null };
  const gate = k => { if (net.fail === k || net.fail === 'all') throw { code: 'unavailable' }; };
  net.ref = { async get() { gate('get'); const d = net.doc; return { exists: !!d, data: () => d, metadata: { fromCache: net.fail === 'cache' } }; }, async set(d) { gate('set'); net.doc = Object.freeze(JSON.parse(JSON.stringify(d))); net.writes++; gate('lost'); }, async delete() { gate('delete'); net.doc = null; } }; return net;
}
function device(net, S, mark) {
  const d = { S, on: true, place: 'start', asked: 0, taken: 0, mark: mark || null, timers: [], clock: 1e12 };
  d.C = RM.cloud({ may: true, find: async () => net.ref, on: () => d.on, copy: () => d.S && { text: RM.packCareer(d.S, null, ''), core: [d.S, null] }, take: q => { d.S = q.season; return true; }, taken: () => { d.taken++; }, ask: () => { d.asked++; }, tell() {}, place: () => d.place,
    mark: v => v === undefined ? d.mark : (d.mark = JSON.parse(JSON.stringify(v))), now: () => (d.clock += 1000), set: (f, ms) => { const t = { f, ms }; d.timers.push(t); return t; }, clear: t => { d.timers = d.timers.filter(q => q !== t); } });
  d.start = () => d.C.start(); d.again = () => device(net, d.S && JSON.parse(JSON.stringify(d.S)), d.mark);      // the page is closed and opened again
  d.play = async m => { d.S.money = m; d.C.touch(); assert.ok(d.timers.length <= 1); await d.C.sync(); }; return d;
}
const cash = async net => (RM.readCareer(await RM.expand(net.doc.text))).season.money;

test('automatic backup: a career follows its player from one device to another and back', async () => {
  const net = online(), A = device(net, career(10)), B = device(net, null); await A.start(); assert.equal(A.C.state, 'saved'); assert.equal(net.writes, 1); assert.ok(net.doc.text.length < 40000, net.doc.text.length + ' characters');
  await A.C.sync(); assert.equal(net.writes, 1, 'saved only when something has changed');
  await B.start(); assert.equal(B.S.money, 10); assert.equal(B.taken, 1); assert.equal(net.writes, 1); await B.play(20); assert.equal(await cash(net), 20);
  const A2 = A.again(); A2.S = Object.fromEntries(Object.entries(A2.S).reverse()); await A2.start(); assert.equal(A2.S.money, 20, 'nothing had happened here, so the newer copy is taken'); assert.equal(A2.asked, 0); await A2.play(30); assert.equal(await cash(net), 30); assert.equal(net.writes, 3);
});

test('automatic backup: when both have been played it asks, and keeps the one that is chosen', async () => {
  for (const pick of ['there', 'here', 'later']) {
    const net = online(), A = device(net, career(10)), B = device(net, null); await A.start(); await B.start(); await B.play(20); A.S.money = 15; A.C.touch(); await A.C.sync();
    assert.equal(A.C.state, 'ask'); assert.equal(A.asked, 1); assert.equal(A.S.money, 15); assert.equal(await cash(net), 20, 'nothing is replaced before the choice'); await A.play(16); assert.equal(await cash(net), 20); assert.equal(A.asked, 1);
    if (pick === 'there') { await B.play(21); await A.C.pick(true); assert.equal(A.S.money, 21, 'the newest copy, not the one from when it asked'); assert.equal(A.C.state, 'saved'); }
    if (pick === 'here') { await A.C.pick(false); assert.equal(await cash(net), 16); assert.equal(A.S.money, 16); const B2 = B.again(); await B2.start(); assert.equal(B2.S.money, 16); }
    if (pick === 'later') { const A2 = A.again(); await A2.start(); assert.equal(A2.asked, 1, 'it asks again next time'); assert.equal(await cash(net), 20); }
  }
  const net = online(), A = device(net, career(10)), B = device(net, career(99, 5)); await A.start(); await B.start(); assert.equal(B.C.state, 'ask', 'two careers that never met'); assert.equal(await cash(net), 10); assert.equal(B.S.money, 99);
});

test('automatic backup: never in the middle of a race, and only by itself on the start screen', async () => {
  const net = online(), A = device(net, career(10)), B = device(net, null); await A.start(); await B.start(); await B.play(20); const A2 = A.again(); A2.place = 'busy'; await A2.start(); assert.equal(A2.C.state, 'hold'); assert.equal(A2.asked + A2.taken, 0); await A2.play(11); assert.equal(await cash(net), 20);
  A2.place = 'free'; await A2.C.wake(); assert.equal(A2.asked, 1); const A3 = A.again(); A3.place = 'free'; await A3.start(); assert.equal(A3.asked, 1); assert.equal(A3.C.pair.spare, true, 'it says that nothing is lost'); assert.equal(A3.S.money, 10);
  const N = device(net, null); N.place = 'busy'; await N.start(); assert.equal(N.C.state, 'hold'); N.S = career(1, 9); N.place = 'free'; await N.C.wake(); assert.equal(N.asked, 1, 'a team was founded before the old career was found'); assert.equal(await cash(net), 20);
});

test('automatic backup: a bad connection never costs anything', async () => {
  const net = online(), A = device(net, career(10)); net.fail = 'cache'; await A.start(); assert.equal(A.C.state, 'late'); assert.equal(net.writes, 0, 'nothing is written on the word of an old answer'); assert.equal(A.timers.length, 1);
  net.fail = 'all'; await A.C.sync(); assert.equal(A.C.state, 'late'); net.fail = null; await A.C.sync(); assert.equal(A.C.state, 'saved');
  net.fail = 'lost'; await A.play(12); assert.equal(A.C.state, 'late'); assert.equal(await cash(net), 12); net.fail = null; const A2 = A.again(); A2.S.money = 13; await A2.start(); assert.equal(A2.asked, 0, 'its own save is not taken for another device'); assert.equal(await cash(net), 13);
});

test('automatic backup: a reset is for good, and a copy it cannot read is left alone', async () => {
  const net = online(), A = device(net, career(10)), B = device(net, null); await A.start(); await B.start(); net.fail = 'delete'; B.S = null; await B.C.wipe(); assert.ok(net.doc); net.fail = null; const B2 = B.again(); await B2.start(); assert.equal(net.doc, null); assert.equal(B2.S, null, 'the old career does not come back');
  const A2 = A.again(); await A2.start(); assert.equal(net.doc, null); assert.equal(A2.C.state, 'idle'); assert.equal(A2.S.money, 10); await A2.play(11); assert.equal(await cash(net), 11, 'the other device still has it, and it is saved again once it is played');
  for (const doc of [{ v: 2, stamp: 'x', at: '', text: 'new' }, { v: 1, stamp: 'y', at: '', text: '{"app":"other"}' }]) { net.doc = doc; const N = A2.again(); await N.start(); assert.equal(N.C.state, 'odd'); assert.match(N.C.why, /\.$/); await N.play(50); assert.equal(net.doc, doc); await N.C.replace(); assert.equal(await cash(net), 50); A2.S = N.S; A2.mark = N.mark; }
});

test('automatic backup: off means off, and it can be deleted', async () => {
  const net = online(), A = device(net, career(10)); A.on = false; await A.start(); assert.equal(A.C.state, 'off'); await A.play(11); assert.equal(net.writes, 0); assert.equal(A.timers.length, 0); A.on = true; await A.C.turn(); assert.equal(await cash(net), 11); A.on = false; await A.C.turn(); await A.play(12); assert.equal(await cash(net), 11); assert.ok(await A.C.erase()); assert.equal(net.doc, null);
  let told = 0; const C = RM.cloud({ may: true, find: async () => null, on: () => true, copy: () => null, mark: () => null, tell: () => { told++; } }); await C.start(); assert.equal(C.state, 'none'); await C.sync(); C.touch(); assert.ok(told); const D = RM.cloud({ may: false, mark: () => null }); await D.start(); assert.equal(D.state, 'none');
});
