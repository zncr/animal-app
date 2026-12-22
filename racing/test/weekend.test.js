/* The parts of a weekend around the racing itself: race control, qualifying, saving, people. */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const dry = { rain: () => 0, chance: () => 0 }, t = RM.makeTrack(531, { style: 1 }), lines = RM.entrants().map(() => t.line);
const race = o => new RM.Race({ track: t, lines, laps: 8, seed: 5, grid: RM.entrants().map(e => e.id), weather: dry, playerTeam: 3, ...o });
const run = (R, s) => { const T = R.time + s; while (R.time < T && R.phase !== 'over') R.step(); return R; };
const settled = R => { R.neutralise = () => {}; return run(R, 100); };      // no safety car except the one a test asks for

test('safety car: bunches the field, nobody passes, racing resumes', () => {
  const R = settled(race()), spread = () => { const q = R.cars.filter(c => c.state === 'race' && !c.pit).map(c => c.D); return Math.max(...q) - Math.min(...q); }, before = spread();
  R.callSafetyCar(); assert.ok(R.easy, 'pit stops are cheap'); let hit = 0, passes = null, low = Infinity;
  while (R.sc && R.sc.phase !== 'leave' && R.time < 700) {
    R.step(); if (!R.sc) break; if (R.sc.caught && !R.sc.free.length) { if (passes === null && R.time > R.sc.t0 + 30) passes = R.passes; low = Math.min(low, spread()); }
    for (const c of R.cars) if (c.state === 'race' && !c.pit && Math.abs(R.rel(R.sc, c)) < RM.CAR_LEN && Math.abs(c.n - R.sc.n) < 1.5) hit++;
  }
  assert.ok(R.sc && R.sc.phase === 'leave', 'it comes in'); assert.ok(low < before * 0.7, `field closes up: ${before.toFixed(0)} m to ${low.toFixed(0)} m`); assert.equal(hit, 0, 'nobody drives into it'); assert.ok(R.passes - passes <= 1, 'no passing behind it');
  run(R, 30); assert.equal(R.sc, null); assert.equal(R.slow, null); const pace = R.cars.filter(c => c.state === 'race' && !c.pit).map(c => c.v / t.ref.v[R.node(c.D)]).sort((a, b) => a - b); assert.ok(pace.length > 8 && pace[0] > 0.6 && pace[pace.length >> 1] > 0.88, `back at speed: ${pace.map(x => x.toFixed(2))}`);      // against what is normal at that spot
});

test('damage and penalties cost time, and stops put them right', () => {
  const R = settled(race()), c = R.cars[6]; const whole = R.paceEstimate(c); R.hurt(c, 0.8, 0); R.condition(c); assert.ok(R.paceEstimate(c) > whole, 'a broken wing is slower');
  R.penalise(c, 5, 'a test'); assert.equal(c.pen, 5); c.order = { tyre: 'M', fuelLaps: 6 }; while (c.stops < 1 && c.state === 'race' && R.time < 400) R.step();
  assert.equal(c.stops, 1); assert.equal(c.pen, 0, 'served'); assert.ok(c.wing < 0.05, 'new nose'); assert.ok(c.lastStop >= RM.WING_TIME + 5, 'both took their time: ' + c.lastStop.toFixed(1));
  const o = R.cars[10]; for (let i = 0; i < 4; i++) R.strike(o); assert.equal(o.pens.length, 1, 'four times off the road is a penalty');
  o.state = 'done'; o.finish = 1000; R.penalise(o, 10, 'late'); assert.equal(o.finish, 1010, 'added after the flag');
});

test('a punctured car limps home without being driven into at speed', () => {
  const R = settled(race()), c = R.cars[4], n = R.contacts; c.auto = true; R.puncture(c); assert.ok(c.flat && c.order, 'called in at once'); while (c.stops < 1 && c.state === 'race' && R.time < 500) R.step();
  assert.ok(c.state === 'out' || !c.flat, 'mended'); assert.ok(R.contacts - n <= 3);
});

test('team orders: swap changes the places, hold keeps them', () => {
  const grid = RM.entrants().map(e => e.id).filter(i => i >> 1 !== 3).concat([6, 7]), R = settled(race({ grid })), two = () => [R.cars[6], R.cars[7]].sort((x, y) => y.D - x.D), near = () => { const [a, b] = two(); return b.pos === a.pos + 1 && a.D - b.D < 100; };
  while (!near() && R.time < 400) R.step(); assert.ok(near(), 'they are together on the road'); const [a, b] = two(); a.morale = 1;
  R.teamOrder(3, 'swap'); assert.equal(R.orders[3], 'swap'); run(R, 60); assert.ok(b.D > a.D, 'the car behind was let through'); assert.equal(R.orders[3], 'hold'); assert.equal(a.gave, 1, 'and it is remembered'); run(R, 60); assert.ok(b.D > a.D, 'and it stays that way');
  b.D += 900; R.teamOrder(3, 'swap'); assert.equal(R.orders[3], 'free', 'not when they are far apart');
});

test('qualifying: everyone gets a time, and fast cars are at the front', () => {
  const Q = new RM.Qualifying({ track: t, lines, seed: 9, weather: dry, playerTeam: 3 }), mine = Q.cars.filter(c => c.player); assert.ok(Q.canSend(mine[0])); Q.send(mine[0], { tyre: 'S', push: 1 }); assert.equal(mine[0].sets, 2, 'a set of tyres is used'); mine[1].auto = true;
  while (Q.phase !== 'over' && Q.time < 1200) Q.step(); assert.equal(Q.phase, 'over'); const g = Q.grid(); assert.equal(new Set(g.map(q => q.id)).size, 20);
  assert.ok(g.filter(q => q.time).length >= 18, 'times set: ' + g.filter(q => q.time).length); assert.ok(mine[0].best > 0, 'the car sent out has a lap'); const at = g.map((q, i) => [q.id >> 1, i]), mean = k => at.filter(q => k(q[0])).reduce((s, q) => s + q[1], 0) / at.filter(q => k(q[0])).length;
  assert.ok(mean(i => i < 3) + 4 < mean(i => i > 6), 'top teams ahead of the bottom three'); assert.ok(Q.contacts <= 3);
  const T = g.filter(q => q.time).map(q => q.time); assert.ok(T.every((v, i) => !i || v >= T[i - 1]), 'sorted'); assert.ok(Math.abs(T[0] - t.lapTime) < 4, 'pole is a believable lap');
});

test('a race can be stored and carried on, and any moment watched again', () => {
  const R = race(), tape = new RM.Tape(R); while (R.time < 150) { R.step(); tape.push(); } const text = JSON.stringify(RM.freeze(R)); assert.ok(text.length < 120e3, 'small enough to keep: ' + text.length);
  const L = RM.unpackLines(t, JSON.parse(JSON.stringify(RM.packLines(lines)))), B = race({ lines: L }), T = RM.thaw({ track: t, lines: L, laps: 8, seed: 5, grid: B.order.map(c => c.id), weather: dry, playerTeam: 3 }, JSON.parse(text)); assert.equal(T.time.toFixed(3), R.time.toFixed(3));
  run(R, 1); run(T, 1); assert.deepEqual(T.order.map(c => c.code), R.order.map(c => c.code)); const off = T.cars.map(c => Math.abs(c.D - R.cars[c.id].D)); assert.ok(off.filter(v => v > 1.5).length <= 2 && Math.max(...off) < 5, 'everyone is where they were: ' + Math.max(...off).toFixed(2));      // plans are thought up again, so a car in a fight may differ a little
  run(T, 1200); assert.equal(T.phase, 'over', 'it can be finished');
  const G = tape.ghost(); tape.show(G, 140); const d140 = G.cars.map(c => c.D); tape.show(G, 141); assert.ok(G.cars.every((c, i) => c.D >= d140[i] - 0.1 && c.D - d140[i] < 110), 'the replay moves forwards');
});

test('drivers, sponsors and seasons', () => {
  const P = RM.freshPeople(), r = RM.rng(4); RM.seat(P); const E = RM.expected(t); assert.equal(new Set(E).size, 20); const R = run(race(), 1500); assert.equal(R.phase, 'over');
  const offers = RM.sponsorOffers(t, 3, r); assert.equal(new Set(offers.map(o => o.kind)).size, 3); for (const o of offers) { assert.equal(typeof RM.targetMet(o, R), 'boolean'); assert.ok(!/undefined|NaN/.test(RM.targetText(o)) && o.pay > 0); }
  RM.reflect(P, R, E, r, 3); for (const d of Object.values(P.people)) assert.ok(Math.abs(d.form) <= 1 && d.morale >= 0 && d.morale <= 1);
  const M = RM.market(P, 3, 4); assert.ok(M.some(q => q.no) && M.some(q => !q.no), 'some say no, some say yes'); const pick = M.find(q => !q.no && q.team !== null), old = P.seats[7]; RM.sign(P, 7, pick.key); assert.equal(P.seats[7], pick.key); assert.ok(P.free.includes(old) || P.seats.includes(old)); assert.equal(new Set(P.seats).size, 20);
  for (let y = 0; y < 12; y++) { const mine = P.seats.slice(6, 8).map(k => [k, P.people[k].left, P.people[k].age]); RM.winter(P, r, 3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); assert.equal(new Set(P.seats).size, 20, 'one driver a seat'); assert.ok(P.seats.concat(P.free).every(k => P.people[k])); mine.forEach(([k, left, age], i) => { if (left > 1 && age < 34) assert.equal(P.seats[6 + i], k, 'nobody takes a driver who is under contract'); }); }
  RM.seat(P); assert.ok(RM.entrants().every(e => e.skill >= 0.6 && e.skill <= 1)); RM.seat(null);
});
