// Goals that pay, sponsors, surprises, happy visitors and the money made while the game is closed.
const test = require('node:test'), assert = require('node:assert/strict'), GT = require('./load.js');

const DAY = o => Object.assign({ day: GT.S.day, n: 80, happy: 40, played: 80, wait: 800, mood: 80 * 60, grass: 80, left: { hole: 0, sand: 0 } }, o);
const club = (n, o) => {
  GT.R = GT.rng(5);
  GT.S = GT.newGame({ mode: 'career', biome: 'park', seed: 5, name: 'Perks' });
  GT.enter(0);
  const W = GT.W;
  W.holes = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'H' + (i + 1), par: 4, open: true, line: [{ x: 30 + i, y: 40 }, { x: 30 + i, y: 44 }], pin: { x: 30 + i, y: 45 }, tee: { x: 30 + i, y: 40 }, rate: { fun: 5 + i / 10 }, play: { n: 0, strokes: 0 } }));
  Object.assign(W, { stars: 2, rep: 50 }, o);
  W.daily = [DAY()];
  GT.S.ledger = [1000, 1200, 5000, 1100, 900].map(net => ({ day: 1, net, cats: { food: 400 } }));
  return W;
};
const morning = () => {
  GT.S.day++;
  GT.S.today = {};
  GT.emit('dayStart', {});
};

test('a happy visitor counts twice towards a star, and an old game is given a fair share', () => {
  const W = club(9);
  W.stats.visitors = 1000;
  W.stats.happy = 700;
  assert.equal(GT.starVisitors(W), 1700);
  const q = GT.starList(W).find(x => x.key === 'visitors');
  assert.equal(q.have, 1700);
  assert.match(q.text, /twice/);
  const o = JSON.parse(JSON.stringify(GT.pack()));
  delete o.sites[0].stats.happy;
  assert.equal(GT.unpack(o).sites[0].stats.happy, 550);
});

test('three goals are on offer from six holes on, each can be done, and the money waits to be collected', () => {
  const W = club(4);
  morning();
  assert.equal(GT.jobs(W).length, 0);
  W.holes = club(9).holes;
  const Z = GT.W;
  morning();
  assert.equal(GT.jobs(Z).length, 3);
  assert.equal(new Set(GT.jobs(Z).map(j => j.key)).size, 3);
  for (const j of GT.jobs(Z)) assert.ok(j.pay >= 300 && j.need > 0 && !j.done && j.have < j.need && j.text.length > 8 && j.tip, JSON.stringify(j));
  const swap = GT.jobs(Z)[0].key;
  assert.ok(GT.swapJob(Z, swap).ok);
  assert.ok(!GT.jobs(Z).some(j => j.key === swap));
  assert.ok(!GT.swapJob(Z, GT.jobs(Z)[0].key).ok, 'one swap a day');
  Z.perks.jobs = [{ key: 'par', need: 1, had: 0, pay: 700, done: false }, { key: 'food', need: 1000, had: 0, pay: 500, done: false }];
  GT.emit('played', { hole: Z.holes[0], n: 5 });
  GT.emit('played', { hole: Z.holes[0], n: 4 });
  GT.S.today.food = 400;
  GT.closePerks(Z);
  GT.S.today = { food: 650 };
  for (let k = 0; k < 30; k++) GT.systems.find(s => s.name === 'perks').step(0.05, Z);
  assert.deepEqual(GT.jobs(Z).map(j => j.done), [true, true]);
  const was = GT.S.money;
  assert.equal(GT.collectJobs(Z).sum, 1200);
  assert.equal(GT.S.money, was + 1200);
  assert.ok(!GT.collectJobs(Z).ok, 'only once');
  morning();
  assert.equal(GT.jobs(Z).length, 3);
});

test('a sponsor pays at once, pays again if the promise is kept, and leaves if it is not', () => {
  const W = club(10);
  GT.askSponsors(W);
  const [a, b] = GT.perks(W).offers;
  assert.ok(b.pay > a.pay && a.who !== b.who);
  let was = GT.S.money;
  const r = GT.answerSponsor(W, 0);
  assert.ok(r.ok && GT.S.money === was + a.pay);
  assert.equal(GT.sponsorOf(W, r.hole), r.deal);
  assert.equal(GT.perks(W).offers.length, 0);
  Object.assign(r.deal, { term: 'grass', v: 75 });
  was = GT.S.money;
  for (let k = 0; k < 7; k++) {
    W.daily = [DAY({ grass: k < 2 ? 60 : 80 })];
    GT.closePerks(W);
    GT.S.day++;
  }
  assert.equal(GT.perks(W).deals.length, 0);
  assert.equal(GT.S.money, was + a.bonus, 'two bad days are allowed');
  GT.askSponsors(W);
  const q = GT.answerSponsor(W, 1).deal;
  Object.assign(q, { term: 'people', v: 90 });
  was = GT.S.money;
  for (let k = 0; k < 3; k++) {
    W.daily = [DAY()];
    GT.closePerks(W);
    GT.S.day++;
  }
  assert.equal(GT.perks(W).deals.length, 0);
  assert.equal(GT.S.money, was);
});

test('every surprise can be answered both ways, and one nobody taps goes away', () => {
  const W = club(9);
  GT.S.day = 9;
  const KEYS = 'dog tv star bus coin ring ace paint van clubs goose film soup'.split(' ');
  for (const k of KEYS)
    for (const n of [0, 1]) {
      if (!W.builds.some(b => b.type === 'club')) W.builds.push({ id: 999, type: 'club', x: 40, y: 60, rot: 0, lvl: 1 });
      assert.ok(GT.surprise(W, k), k);
      assert.equal(GT.surprise(W), null, 'one at a time');
      assert.equal(GT.surpriseNow(W).picks.length, 2);
      const r = GT.answerSurprise(W, n);
      assert.ok(r.ok && r.said.length > 15 && !/undefined|NaN/.test(r.said), r.said);
      assert.equal(GT.surpriseNow(W), null);
    }
  GT.surprise(W, 'dog');
  GT.S.played = W.perks.ev.until + 1;
  for (let k = 0; k < 30; k++) GT.systems.find(s => s.name === 'perks').step(0.05, W);
  assert.equal(W.perks.ev, null);
});

test('a closed game earns an ordinary day every four hours, two at the most, and nothing for a short break', () => {
  club(9);
  const S = GT.S,
    H = 3600000;
  assert.equal(GT.awayPay(S, 10 * 60000), null);
  assert.equal(GT.awayPay(S, 4 * H).sum, 1100, 'the middle day, so one tournament does not count');
  assert.deepEqual([GT.awayPay(S, 90 * H).sum, GT.awayPay(S, 90 * H).full], [2200, true]);
  for (const d of S.ledger) d.net = -500;
  assert.equal(GT.awayPay(S, 90 * H), null, 'and it never costs anything');
});

test('goals, sponsors and surprises are kept in a save, and rubbish is thrown away', () => {
  const W = club(10);
  morning();
  W.perks.offers = [];
  GT.askSponsors(W);
  GT.answerSponsor(W, 1);
  GT.surprise(W, 'tv') || GT.surprise(W);
  const Z = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))).sites[0];
  assert.deepEqual(JSON.parse(JSON.stringify(Z.perks)), JSON.parse(JSON.stringify(W.perks)));
  assert.equal(GT.goodPerks('x'), undefined);
  const bad = GT.goodPerks({ jobs: [{ key: 'constructor' }, { key: 'food', need: 'a' }, null], offers: [{ who: 'nobody', term: 'grass' }], deals: 7, ev: { key: 'dog', x: -4, y: 2 }, seen: ['toString', 'dog'] });
  assert.deepEqual([bad.jobs.length, bad.jobs[0].need, bad.offers.length, bad.deals.length, bad.ev, bad.seen], [1, 1, 0, 0, null, ['dog']]);
});
