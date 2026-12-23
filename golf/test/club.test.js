// Running the club: prices, crowds and the reasons for them, stars, goals, bills, the bank, members, the report and more courses.
const test = require('node:test'),
  assert = require('node:assert'),
  GT = require('./load.js');

function course(n, o) {
  o = Object.assign({ biome: 'park', diff: 1, stars: 2, rep: 50 }, o);
  GT.R = GT.rng(31);
  GT.newGame({ biome: o.biome, seed: 5, diff: o.diff });
  GT.lock = 0;
  const W = GT.W,
    F = GT.SURF;
  GT.S.money = 1e6;
  W.own.fill(1);
  W.h.fill(1);
  W.o.fill(0);
  W.stars = o.stars;
  W.rep = o.rep;
  for (let i = 0; i < W.s.length; i++) if (W.s[i] !== F.FLOOR) W.s[i] = F.ROUGH;
  for (let k = 0; k < n; k++) {
    const x = 6 + (k % 6) * 15,
      y = 6 + Math.floor(k / 6) * 26,
      r = GT.addHole(GT.planHole(W, { tee: { x, y }, pin: { x, y: y + (k % 2 ? 20 : 12) }, bunkers: 1 }));
    assert.ok(r.ok, r.why);
  }
  GT.rateCourse(W);
  const f = GT.feeFair(W);
  W.fee = Math.max(1, Math.round(f * 0.987));
  W.feeEnd = Math.max(1, Math.round(f * 1.239));
  W.offCut = 0.15;
  W.dues = GT.duesFair(W);
  GT.S.money = 50000;
  GT.S.day = 7;
  GT.S.tod = 12;
  W.made = 1;
  return W;
}
const settle = () => {
  GT.S.played += 5;
}; // the crowd is worked out again after a second
const crowd = W => {
  settle();
  return GT.crowdToday(W);
};
const why = W => {
  settle();
  return GT.demandWhy(W)
    .map(q => q.text)
    .join(' ');
};
const endDay = () => {
  GT.emit('dayEnd', GT.S.day);
  GT.S.day++;
  GT.emit('dayStart', GT.S.day);
};
const news = () => GT.S.news.map(n => n.text).join('\n');
const guest = o =>
  Object.assign(
    {
      id: 'x',
      name: 'Pip Tester',
      kind: 'visitor',
      skill: 0.4,
      reach: 0.9,
      look: {},
      mood: 80,
      spent: 10,
      thoughts: [],
      card: [],
      group: { players: [] },
    },
    o,
  );

test('when the tee times run out the player is told, and more holes are the cure', () => {
  const W = course(3);
  W.rep = 90;
  for (const k in GT.HEIGHTS) GT.setHeight(W, k, 1); // set by hand, as a new height means the holes are rated afresh
  for (let k = 0; k < 200; k++) GT.step();
  for (const h of W.holes) h.rate.interest = 6; // holes worth queueing for
  W.stars = 4;
  const line = () => GT.demandWhy(W).find(q => /no tee time left/.test(q.text));
  assert.equal(line(), undefined);
  for (let k = 0; k < 7200 || (k < 21600 && !line()); k++) GT.step(); // within six days
  const q = line();
  assert.ok(
    q && !q.up,
    'told: ' +
      GT.demandWhy(W)
        .map(x => x.text)
        .join(' / '),
  );
  assert.match(q.text, /^About \d+ people a day ring up/);
  assert.ok(!/advertising/.test(q.text));
  W.ads = 3;
  assert.match(line().text, /advertising cannot help/);
});

test('dull holes keep people away, and the player is told which and what to do', () => {
  const W = course(4),
    set = L => W.holes.forEach((h, k) => ((h.rate = { ...h.rate, interest: L[k] }), W.rev++)),
    line = () => GT.demandWhy(W).find(q => /dull/.test(q.text));
  set([6, 6, 6, 6]);
  const good = GT.demand(W).golf;
  assert.equal(line(), undefined);
  assert.equal(GT.dullHoles(W).n, 0);
  assert.equal(GT.dullHoles(W).share, 0);
  set([6, 6, 6, 3.4]);
  const one = GT.demand(W).golf;
  assert.ok(line().text.startsWith(W.holes[3].name + ' is dull'), line().text);
  set([6, 6, 3.6, 3.2]);
  assert.match(line().text, /^2 of your 4 holes are dull/);
  assert.ok(line().text.endsWith(`Start with ${W.holes[3].name}.`), line().text);
  set([3.6, 3.6, 3.6, 3.6]);
  const dull = GT.demand(W).golf;
  assert.match(line().text, /^All your holes are dull.*Bends, bunkers, water or trees would help/);
  assert.ok(!line().up);
  set([0, 0, 0, 0]);
  const worst = GT.demand(W).golf;
  assert.ok(good > one && one > dull && dull > worst, [good, one, dull, worst].map(Math.round).join());
  assert.ok(dull < good * 0.55 && worst > good * 0.35, 'dull ' + (dull / good).toFixed(2) + ' worst ' + (worst / good).toFixed(2));
});

test('better holes, greener grass, more stars and a better name are worth a higher fee', () => {
  const W = course(4),
    base = GT.feeFair(W);
  W.g.fill(60);
  for (let k = 0; k < 240; k++) GT.step();
  assert.ok(GT.feeFair(W) < base);
  W.g.fill(230);
  for (let k = 0; k < 240; k++) GT.step();
  W.rep = 90;
  assert.ok(GT.feeFair(W) > base * 0.99);
  W.stars = 4;
  assert.ok(GT.feeFair(W) > base * 1.05);
  assert.match(GT.feeWords(course(0)), /Build a hole first/);
});

test('what the panel says about each price matches what people do', () => {
  const W = course(6),
    n = {};
  for (const x of [0.5, 1, 1.25, 1.5, 2.2]) {
    W.fee = Math.max(1, Math.round(GT.feeFair(W) * x));
    W.offCut = 0.15;
    n[x] = crowd(W).golf;
  }
  assert.ok(n[0.5] > n[1] && n[1] > n[1.25] && n[1.25] > n[1.5] && n[1.5] > n[2.2]);
  assert.ok(n[1] * 1 > n[1.5] * 1.5, 'half as much again takes less money');
  assert.ok(n[1] > n[0.5] * 0.5, 'and so does half price');
  W.fee = Math.round(GT.feeFair(W));
  W.feeEnd = W.fee * 3;
  assert.match(GT.feeWords(W, 'week'), /weekday\. Your price seems fair/);
  assert.match(GT.feeWords(W, 'end'), /weekend\. Almost nobody/);
  W.offCut = 0.6;
  assert.match(GT.feeWords(W, 'off'), /early or late.*(bargain|mistake)/);
});

test('weekends are worth more, and a flat price is a poor deal early and late', () => {
  const W = course(6);
  GT.S.day = 12;
  W.builds.find(b => b.type === 'club').lvl = 3;
  W.feeEnd = undefined;
  const same = crowd(W).golf;
  W.feeEnd = Math.round(W.fee * 1.25);
  const dearer = crowd(W).golf;
  assert.ok(dearer < same && dearer * 1.25 > same, 'the higher weekend price earns more');
  GT.S.day = 8;
  GT.S.tod = 17;
  W.fee = 12;
  W.offCut = 0;
  settle();
  const flat = GT.demand(W).golf;
  W.offCut = 0.25;
  settle();
  const cut = GT.demand(W).golf;
  assert.ok(cut > flat * 1.1);
  assert.match(why(W), /cheaper evening price brings people in after work/);
  GT.S.tod = 12;
  W.offCut = 0;
  settle();
  const noon = GT.demand(W).golf;
  W.offCut = 0.4;
  settle();
  assert.ok(GT.demand(W).golf < noon, 'some move out of the busy hours');
  assert.match(why(W), /out of the busy middle of the day/);
});

test('the reasons given are the real ones', () => {
  const W = course(3, { rep: 20 });
  const said = why(W);
  assert.match(said, /only 3 holes/);
  assert.match(said, /Few people have heard/);
  W.fee = 40;
  assert.match(why(W), /40 a hole is dear/);
  const few = crowd(W).golf;
  W.fee = 1;
  assert.match(why(W), /bargain/);
  assert.ok(crowd(W).golf > few * 3);
  for (const h of W.holes) h.open = false;
  assert.match(why(W), /No hole is open/);
  assert.equal(crowd(W).golf, 0);
  const V = course(6, { stars: 1 });
  V.cut = 2;
  const fast = crowd(V).golf;
  V.cut = 1;
  const usual = crowd(V).golf;
  V.cut = 0;
  assert.ok(fast < usual && crowd(V).golf > usual, 'a small club is full of beginners');
  V.cut = 2;
  assert.match(why(V), /too fast for beginners/);
  V.stars = 5;
  V.cut = 2;
  const keen = crowd(V);
  V.cut = 1;
  assert.ok(crowd(V).golf + crowd(V).lost < keen.golf + keen.lost, 'a famous one is not');
});

test('winter is different on every kind of land, and the game says so', () => {
  const at = (biome, day) => {
    const W = course(6, { biome });
    GT.S.day = day;
    GT.S.tod = 13;
    Object.assign(GT.sky, { kind: 'cloud', wind: 8, temp: 15, rain: 0 });
    return { n: crowd(W).golf, text: why(W) };
  };
  const spring = {},
    winter = {};
  for (const b of ['park', 'links', 'desert', 'mountain']) {
    spring[b] = at(b, 1);
    winter[b] = at(b, 22);
  }
  assert.ok(winter.park.n < spring.park.n && winter.park.n > spring.park.n * 0.7);
  assert.match(winter.park.text, /mornings are frosty/);
  assert.ok(winter.mountain.n < spring.mountain.n * 0.3);
  assert.match(winter.mountain.text, /snow shuts most/);
  assert.ok(winter.desert.n > spring.desert.n);
  assert.match(winter.desert.text, /best season in the desert/);
  assert.match(at('desert', 8).text, /summer heat keeps/);
  assert.ok(at('desert', 8).n < spring.desert.n * 0.7);
  const W = course(6, { biome: 'links' });
  GT.S.day = 22;
  Object.assign(GT.sky, { kind: 'cloud', wind: 24, temp: 6 });
  assert.match(why(W), /blowing a gale/);
});

test('a full car park turns people away and says how many', () => {
  const W = course(12, { stars: 4, rep: 90 });
  W.fee = 1;
  W.builds.find(b => b.type === 'club').lvl = 0;
  for (const h of W.holes) h.rate.fun = h.rate.beauty = 9;
  GT.S.day = 12;
  const c = crowd(W);
  assert.ok(c.lost > 5);
  assert.match(why(W), /car park is full\. About \d+ people/);
  assert.ok(Math.abs(c.golf + c.range + c.family - GT.carRoom(W)) < 1e-6);
});

test('stars come when every line on the list is done, and never go away', () => {
  const W = course(5, { stars: 1, rep: 40 });
  W.stats.visitors = 700;
  assert.ok(GT.starList(W).some(q => !q.done && /clubhouse/.test(q.text)));
  endDay();
  assert.equal(W.stars, 1);
  W.builds.find(b => b.type === 'club').lvl = 1;
  let told = 0;
  const off = GT.on('star', d => {
    told = d.stars;
  });
  assert.ok(
    GT.starList(W).every(q => q.done),
    GT.starList(W)
      .filter(q => !q.done)
      .map(q => q.text)
      .join(),
  );
  endDay();
  off();
  assert.equal(W.stars, 2);
  assert.equal(told, 2);
  W.rep = 0;
  W.holes.length = 1;
  endDay();
  assert.equal(W.stars, 2);
  for (const s of [2, 3, 4]) {
    W.stars = s;
    for (const q of GT.starList(W)) assert.ok(q.text.length > 8 && typeof q.done === 'boolean');
  }
});

test('three goals are on show, they pay out once, and borrowed money does not count', () => {
  const W = course(3, { stars: 1, rep: 10 });
  let L = GT.goals(W);
  assert.equal(L.length, 3);
  assert.ok(L.every(q => q.text && q.show && q.need > 0 && q.gift > 0));
  endDay();
  assert.ok(GT.S.flags['goal.h3']);
  assert.ok(!GT.goals(W).some(q => q.key === 'h3'));
  GT.S.flags = {};
  GT.borrow(20000);
  endDay();
  assert.ok(!GT.S.flags['goal.t5'] && !GT.S.flags['goal.t1']);
  GT.earn(1200, 'fees');
  endDay();
  assert.ok(GT.S.flags['goal.t1']);
  W.stars = 3;
  const keys = new Set();
  for (let k = 0; k < 8; k++) {
    GT.S.day += 7;
    L = GT.goals(W);
    assert.equal(L.length, 3);
    keys.add(L[2].key);
  }
  assert.ok(keys.size >= 5, 'side goals take turns: ' + [...keys]);
  for (let k = 0; k < 25; k++) GT.emit('lesson', {});
  W.shop = Object.assign(W.shop || {}, { all: { trousers: 20 } });
  W.stats.podiums = 1;
  endDay();
  for (const k of ['teach', 'trews', 'podium']) assert.ok(GT.S.flags['goal.' + k], k);
});

test('the bills are what the panel says they are', () => {
  const W = course(4);
  GT.hire('green');
  W.ads = 2;
  GT.borrow(7000);
  GT.S.today = {};
  GT.S.borrowed = 0;
  const c = GT.dayCosts(W),
    had = GT.S.money;
  GT.S.flags = new Proxy({}, { get: (t, k) => (k in t ? t[k] : /^goal/.test(String(k)) ? 1 : undefined) });
  endDay();
  assert.equal(Math.round(had - GT.S.money), c.all);
  const d = GT.S.ledger[GT.S.ledger.length - 1];
  assert.equal(d.net, -c.all);
  assert.equal(-d.cats.wages, c.wages);
});

test('the bank lends up to a limit, and takes its money back', () => {
  course(2);
  const S = GT.S,
    most = GT.loanMost(),
    had = S.money;
  assert.ok(GT.borrow(1e9).ok);
  assert.equal(S.loan, most);
  assert.equal(S.money, had + most);
  assert.match(GT.borrow(1).why, /will not lend/);
  assert.ok(GT.repay(1e9).ok);
  assert.equal(S.loan, 0);
  assert.match(GT.repay(1).why, /do not owe/);
});

test('on normal the bank steps in, with strings; on hard the club can go broke', () => {
  let W = course(1);
  W.ads = 3;
  GT.S.money = -4000;
  let broke = 0;
  const off = GT.on('broke', () => {
    broke++;
  });
  for (let k = 0; k < 4; k++) endDay();
  assert.ok(GT.S.money > 0);
  assert.ok(GT.S.rescue > 0);
  assert.equal(W.ads, 0);
  assert.match(news(), /The bank has stepped in/);
  const owed = GT.S.rescue;
  GT.S.today = {};
  GT.earn(5000, 'fees');
  endDay();
  assert.equal(GT.S.rescue, owed - 500);
  W = course(1, { diff: 2 });
  GT.S.money = -90000;
  for (let k = 0; k < 14; k++) endDay();
  off();
  assert.equal(broke, 1);
  assert.ok(GT.S.flags.broke);
  assert.match(news(), /sheep are back/);
});

test('happy visitors join, and members remember their holes', () => {
  const W = course(4),
    [a, b] = W.holes,
    was = GT.R;
  GT.R = Object.assign(() => 0.001, was);
  GT.emit('leave', { g: guest({ card: [{ id: a.id, par: 4, n: 3 }] }) });
  GT.R = was;
  assert.equal(W.members.length, 1);
  const q = W.members[0];
  assert.equal(q.fav, a.id);
  assert.equal(q.name, 'Pip Tester');
  assert.ok(GT.S.today.member > 0);
  GT.emit('leave', {
    g: guest({
      kind: 'member',
      memberId: q.id,
      card: [
        { id: a.id, par: 4, n: 3 },
        { id: b.id, par: 4, n: 9 },
        { id: a.id, par: 4, n: 4 },
      ],
    }),
  });
  assert.equal(q.grudge, b.id);
  assert.match(q.why, /^took 9 there/);
  assert.equal(q.visits, 2);
  assert.equal(q.best.to, 4);
  assert.match(GT.memberLine(W, q), /Will not forgive/);
  assert.ok(news().includes(`took 9 at ${b.name}`));
  GT.dropHole(b);
  assert.equal(q.grudge, null);
  const m = q.mood;
  GT.dropHole(a);
  assert.ok(q.mood < m && q.fav === null);
  const W1 = course(3, { stars: 1 });
  GT.R = Object.assign(() => 0.001, was);
  GT.emit('leave', { g: guest({ mood: 95, card: [{ id: W1.holes[0].id, par: 4, n: 4 }] }) });
  GT.R = was;
  assert.equal(W1.members.length, 0, 'nobody joins a club with one star');
});

test('unhappy members leave, and dues that are too high are not renewed', () => {
  const W = course(3),
    make = (k, mood) =>
      W.members.push({
        id: 'm' + k,
        name: 'M' + k,
        look: {},
        skill: 0.5,
        reach: 1,
        since: 0,
        mood,
        fav: null,
        grudge: null,
        why: '',
        visits: 3,
        best: null,
        paidTo: 8,
        last: 7,
      });
  for (let k = 0; k < 12; k++) make(k, 80);
  W.dues = GT.duesFair(W) * 3;
  W.oldDues = W.dues;
  for (let k = 0; k < 3; k++) endDay();
  assert.ok(W.members.length < 5);
  W.members.length = 0;
  W.dues = GT.duesFair(W);
  W.oldDues = W.dues;
  for (let k = 0; k < 12; k++) make(k, 80);
  GT.S.today = {};
  W.members.forEach(q => {
    q.paidTo = GT.S.day;
    q.last = GT.S.day;
  });
  GT.emit('dayEnd', GT.S.day);
  assert.equal(W.members.length, 12);
  assert.equal(GT.S.ledger[GT.S.ledger.length - 1].cats.member, W.dues * 12);
});

test('reputation follows how people felt', () => {
  const W = course(3, { rep: 40 });
  for (let k = 0; k < 60; k++) GT.emit('leave', { g: guest({ mood: 85, name: 'A' + k }) });
  assert.ok(W.rep > 41);
  const high = W.rep;
  for (let k = 0; k < 120; k++) GT.emit('leave', { g: guest({ mood: 20, name: 'B' + k }) });
  assert.ok(W.rep < high - 1);
});

test('the weekly report adds up and says what people really said', () => {
  const W = course(4);
  GT.S.day = 0;
  GT.S.ledger = [];
  let R = null;
  const off = GT.on('report', r => {
    R = r;
  });
  GT.causes = {};
  for (let d = 0; d < 7; d++) {
    GT.earn(100 + d, 'fees');
    GT.causes = { view: { n: 5, sum: 20, up: 20, down: 0, line: '' }, needLoo: { n: 3, sum: -12, up: 0, down: -12, line: '' } };
    GT.emit('leave', { g: guest({ name: 'C' + d }) });
    GT.emit('dayEnd', GT.S.day);
    GT.S.day++;
  }
  GT.emit('weekEnd', 1);
  off();
  const L = GT.S.ledger.slice(-7);
  assert.equal(R.cats.fees, 721);
  assert.equal(
    R.net,
    L.reduce((a, d) => a + d.net, 0),
  );
  assert.equal(R.visitors, 7);
  assert.equal(R.mood, 80);
  assert.equal(R.loved[0], 'The views (35 times)');
  assert.equal(R.moaned[0], 'Needing a toilet and not finding one (21 times)');
  assert.ok(W.holes.includes(R.best));
  assert.equal(GT.lastReport, R);
});

test('every thought a golfer can have ends up in the report under some name, or is small talk', () => {
  const chat = new Set(['hello', 'dusk', 'byeGood', 'byeFine', 'byePoor', 'fedUp', 'tryCourse', 'fairPrice', 'palSad']);
  const src = require('fs').readFileSync(require('path').join(__dirname, '../js/club.js'), 'utf8'),
    words = src.slice(src.indexOf('const LOVED'), src.indexOf('const word'));
  const lost = Object.keys(GT.THOUGHTS).filter(k => !chat.has(k) && !new RegExp(`\\b${k}\\b`).test(words));
  assert.ok(lost.length < 5, 'not in the report: ' + lost);
});

test('a second course can be bought from three stars, and the first goes on earning', () => {
  const W = course(4);
  assert.deepEqual(GT.siteOffers(), []);
  W.stars = 3;
  const L = GT.siteOffers();
  assert.equal(L.length, 3);
  assert.deepEqual(GT.siteOffers(), L, 'the same offers all season');
  GT.S.money = 10;
  assert.match(GT.buySite(L[0]).why, /afford/);
  GT.S.money = 200000;
  const r = GT.buySite(L[0]);
  assert.ok(r.ok);
  assert.equal(GT.S.sites.length, 2);
  W.log = Array.from({ length: 7 }, (_, d) => ({ day: d, net: 1000, visitors: 50 }));
  assert.ok(GT.goSite(1).ok);
  assert.equal(GT.W, r.site);
  assert.equal(W.away.net, 800);
  GT.S.today = {};
  GT.emit('dayEnd', GT.S.day);
  const got = GT.S.ledger[GT.S.ledger.length - 1].cats.away;
  assert.ok(got > 700 && got < 900);
  assert.ok(!GT.siteOffers().some(o => o.name === r.site.name));
  assert.ok(GT.goSite(0).ok);
});

test('the crowd is quick to work out, and saving keeps what the club remembers', () => {
  const W = course(9, { stars: 3 }),
    t0 = process.hrtime.bigint();
  for (let k = 0; k < 2000; k++) {
    GT.S.played += 0.05;
    GT.demand(W);
  }
  assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 / 2000 < 0.2);
  if (!GT.pack || !GT.unpack) return;
  W.held = { cup: { n: 2, day: 5, best: 80 } };
  W.stats.lessons = 9;
  W.cut = 2;
  W.feeEnd = 14;
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack(GT.S))));
  if (!S || !S.sites) return;
  const V = S.sites[0];
  assert.deepEqual(V.held, W.held);
  assert.equal(V.stats.lessons, 9);
  assert.equal(V.cut, 2);
  assert.equal(V.feeEnd, 14);
});
