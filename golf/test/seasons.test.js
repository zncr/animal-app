// The seasons: snow at Christmas and only then, and a summer evening that runs itself.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const club = (n, biome) => { GT.R = GT.rng(5); GT.newGame({ biome: biome || 'park', seed: 7 }); const W = GT.W; GT.S.money = 3e6; W.own.fill(1); for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); return W; };
const till = f => { for (let k = 0; k < 60000 && !f(); k++) GT.step(); assert.ok(f(), 'got there'); };

test('it snows at Christmas in the park and by the sea, frost melts by ten, and the desert has neither', () => {
  const W = club(1); assert.deepEqual([20, 21, 23, 24, 26, 27].map(d => GT.seasonSnow(W, d, 12)), [0, 0, 0, 2, 2, 0]); assert.equal(GT.seasonSnow(W, 22, 8), 1); assert.equal(GT.seasonSnow(W, 52, 12), 2, 'every year'); GT.S.day = 24; assert.equal(GT.todaysWeather(W).kind, 'snow'); for (const d of [25, 26]) { GT.S.day = d; assert.ok(!['rain', 'storm'].includes(GT.todaysWeather(W).kind)); }
  assert.equal(GT.seasonSnow(club(1, 'desert'), 24, 8), 0); assert.equal(GT.seasonSnow(club(1, 'mountain'), 21, 15), 2);
});

test('the summer evening is announced, brings people late, and is over by itself', () => {
  const W = club(4), said = [], off = GT.on('news', n => said.push(n.text)); GT.S.day = 8; GT.S.tod = 20.9; till(() => GT.S.day === 9); assert.equal(W.summer.day, 12); assert.ok(said.some(t => /Summer evening golf is on Saturday/.test(t))); assert.equal(GT.lastTee(), 19.25);
  GT.S.day = 11; GT.S.tod = 20.9; till(() => GT.S.day === 12); assert.equal(GT.lastTee(), 20); assert.equal(GT.partyCrowd(W, 12), 1); const cash = GT.S.today && GT.S.today.food || 0; till(() => GT.S.tod > 17.5); assert.equal(GT.partyCrowd(W, 12), 1.7); till(() => GT.S.day === 13); assert.ok(W.summer.done[0].came >= 12, JSON.stringify(W.summer)); assert.equal(GT.lastTee(), 19.25); assert.ok(said.some(t => /summer evening\. Somebody/.test(t)));
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.deepEqual(S.sites[0].summer, W.summer); if (typeof off === 'function') off();
});

test('it can be called off, moves out of the way of a tournament, and bad saves are put right', () => {
  const W = club(4); GT.summerSet(W, false); GT.S.day = 8; GT.S.tod = 20.9; till(() => GT.S.day === 9); assert.ok(!GT.summerNight(W, 12)); GT.summerSet(W, true); W.event = { key: GT.EVENTS[0].key, name: 'X', day: 12, days: 1, state: 'booked' }; GT.S.day = 36; GT.S.tod = 20.9; W.event.day = 40; till(() => GT.S.day === 37); assert.equal(W.summer.day, 41);
  assert.equal(GT.goodSummer(3), undefined); assert.deepEqual(GT.goodSummer({ day: 'x', came: -4, done: [1, null, { year: 'a' }] }), { off: false, day: -1, came: 0, done: [{ year: 0, came: 0 }] });
});
