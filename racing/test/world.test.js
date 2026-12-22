const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const home = () => { RM.setTeams(RM.FIRST_TEAMS); RM.fitParts(null); RM.seat(null); }, copy = v => JSON.parse(JSON.stringify(v));

test('ninety-nine seasons: a full grid, honest books and a different world every time', () => {
  const lead = new Set();
  for (let s = 1; s <= 12; s++) {
    const { W, teams, P } = RM.makeWorld({ seed: s * 911 }), D = P.seats.map(k => P.people[k]); lead.add(W.champs[98][1]);
    assert.equal(W.champs.length, 99); assert.deepEqual(W.champs.map(c => c[0]), Array.from({ length: 99 }, (_, i) => i + 1));
    assert.equal(new Set(P.seats).size, 20); assert.equal(new Set(teams.map(t => t.name)).size, 10); assert.equal(new Set(Object.values(P.people).map(d => d.name)).size, Object.keys(P.people).length);
    for (const d of D) { assert.ok(d.age >= 17 && d.age <= 41 && d.skill >= 0.66 && d.skill <= 0.99 && d.left >= 1 && d.wage > 0, JSON.stringify(d)); }
    const won = {}; W.champs.forEach(c => { won[c[1]] = (won[c[1]] || 0) + 1; }); for (const n in won) assert.equal(W.drv[n][0], won[n], n);      // titles agree with the list of champions
    assert.ok(Math.max(...Object.values(won)) >= 3 && Object.keys(won).length > 25, 'some greats, many champions'); assert.ok(Object.keys(W.tm).length > 11, 'teams come and go');
    assert.ok(teams[0].aero > teams[9].aero && teams[0].power > teams[9].power - 0.004); assert.ok(W.circ.length === 26 && W.circ.some(c => c.from > 60) && new Set(W.circ.map(c => c.n)).size === 26);
    assert.ok(JSON.stringify({ W, P, teams }).length < 40000, 'small enough to save');
  }
  assert.ok(lead.size > 9); home();
});
test('an existing grid gets a past that leads up to it', () => {
  home(); const P = RM.freshPeople(), { W } = RM.makeWorld({ seed: 5, teams: RM.FIRST_TEAMS, P }); assert.equal(RM.TEAMS[0].name, 'Vantor');
  for (const t of RM.FIRST_TEAMS) assert.ok(W.tm[t.name] && W.tm[t.name][4] === 99, t.name + ' raced in season 99');
  for (const k of P.seats) { const d = P.people[k], q = W.drv[d.name]; assert.ok(q && q[7] === 99 && q[6] >= 99 - d.age + 17 && d.since === q[6], d.name); } home();
});
test('calendars: one or two circuits change each season, and lap records are times once the circuit exists', () => {
  const { W, cal: was } = RM.makeWorld({ seed: 77 }), r = RM.rng(4), back = was.map(c => RM.circuitRecord(W, c)); assert.equal(was.length, 10); assert.ok(back.every(c => c && c.w.length), 'all of them have a past'); let cal = was, moved = 0;
  for (let y = 100; y < 130; y++) { const q = RM.calendar(W, r, y, cal), n = q.cal.filter((c, i) => c.n !== cal[i].n).length; assert.ok(n === q.left.length && n === q.came.length && (n === 1 || n === 2), n + ' changes'); assert.equal(new Set(q.cal.map(c => c.n)).size, 10); assert.ok(q.came.every(c => c.last < y - 2), 'nobody comes straight back'); assert.ok(q.cal.every(c => RM.circuitRecord(W, c))); assert.ok(W.circ.length >= 26 && W.circ.length < 45); q.cal.forEach(c => { const C = RM.circuitRecord(W, c); C.last = y; C.mine = true; }); moved += n; cal = q.cal; } assert.ok(moved > 35 && moved < 55);
  const short = RM.calendar(W, r, 130, cal.slice(0, 8)); assert.equal(short.cal.length, 10, 'a season saved with eight races grows to ten'); assert.ok(cal.slice(0, 8).every(c => short.cal.some(q => q.n === c.n)));
  const t = RM.makeTrack(back[0].s, RM.circuitOpts(back[0])), again = RM.makeTrack(back[0].s, RM.circuitOpts(back[0])); assert.equal(t.name, back[0].n); assert.deepEqual(t.x, again.x); const rec = RM.lapRecord(back[0].rec, t); assert.ok(rec > t.lapTime && rec < t.lapTime * 1.03); home();
});
test('contracts: they run out, the best teams choose first, and yours can be tempted away', () => {
  let left = 0, stayed = 0, renewed = 0;
  for (let s = 1; s <= 30; s++) {
    const { P, teams } = RM.makeWorld({ seed: s * 37 }), r = RM.rng(s), order = teams.map((_, i) => i), a = P.seats[18], b = P.seats[19]; P.people[a].left = 1; P.people[a].skill = 0.9; P.people[a].age = 26; P.people[b].left = 1; P.people[b].age = 27; RM.renew(P.people[b], 2); assert.equal(P.people[b].left, 3);
    const news = RM.winter(P, r, 9, order, { year: 101 }); assert.equal(new Set(P.seats).size, 20); assert.ok(P.seats.every(k => P.people[k] && P.people[k].left >= 1)); if (P.seats[19] === b) renewed++; if (P.seats[18] === a) stayed++; else { left++; assert.ok(news.some(n => /leaves you for/.test(n)), news.join()); }
  }
  assert.equal(renewed, 30, 'a signed contract holds'); assert.ok(left > 8, left + ' of 30 good drivers were taken'); home();
});
test('market: free drivers are cheap, contracts are not, and wages follow skill', () => {
  const { P } = RM.makeWorld({ seed: 12 }), L = RM.market(P, 9, 1); for (const q of L) assert.ok(q.fee >= 0.5 && !q.no); const good = { skill: 0.95, age: 28 }, poor = { skill: 0.76, age: 28 }; assert.ok(RM.wage(good, 1) > 3 * RM.wage(poor, 1)); assert.ok(RM.wage({ skill: 0.8, age: 20 }, 3) > RM.wage({ skill: 0.8, age: 20 }, 1));
  const free = L.find(q => q.team === null), rival = L.find(q => q.team !== null), was = rival.team; RM.sign(P, 18, free.key, 2); assert.equal(P.people[free.key].left, Math.min(2, RM.longest(P.people[free.key]))); const sub = RM.sign(P, 19, rival.key, 3); assert.ok(sub && P.seats.indexOf(sub) >> 1 === was); assert.equal(new Set(P.seats).size, 20); assert.ok(RM.payOff({ wage: 1, left: 2 }, 10) === 10); home();
});
test('young drivers: improve race by race, faster with practice and a simulator', () => {
  const grow = (sim, ran) => { let up = 0; for (let s = 1; s <= 20; s++) { const { P } = RM.makeWorld({ seed: s }), r = RM.rng(s); RM.scout(P, r, new Set(), 0); const k = P.scouts[0], d = P.people[k]; assert.ok(d.seen[0] <= d.pot + 1e-9 && d.seen[1] >= d.pot - 1e-9 && d.age < 19); d.pot = 0.99; P.juniors.push(k); const was = d.skill; for (let i = 0; i < 8; i++) RM.schoolRace(P, r, sim, ran ? k : null); up += d.skill - was; } return up / 20; };
  const a = grow(0, false), b = grow(0, true), c = grow(3, true); assert.ok(a > 0.015 && b > a * 1.5 && c > b * 1.3, [a, b, c].join()); home();
});
test('pit crew: people on it make stops quicker and cleaner; buildings are paid outside the cap', () => {
  home(); const dev = RM.freshDev(), F = dev[8], r = RM.rng(2); RM.fitParts(dev); const was = Object.assign({}, RM.CARS[8]); RM.move(F, 'pit', 10); for (let i = 0; i < 10; i++) { RM.workRace(F, 8, r); RM.fitParts(dev); } const now = RM.CARS[8]; assert.ok(RM.stopMean(now) < RM.stopMean(was) - 0.2, 'quicker'); assert.ok(RM.stopSlips(now) < RM.stopSlips(was)); assert.ok(now.crew <= RM.crewTop(F) + 1e-9);
  RM.move(F, 'pit', 0); const c = now.crew; RM.workRace(F, 8, r); RM.fitParts(dev); assert.ok(RM.CARS[8].crew < c, 'nobody practises, and it slips');
  const spent = F.spent, odds = RM.oddsNow(F, 0), next = RM.nextWork(F); assert.equal(RM.build(F, 'tunnel'), RM.siteCost('tunnel', 0)); assert.equal(F.spent, spent); for (let i = 0; i < RM.SITE_TIME; i++) { assert.equal(RM.level(F, 'tunnel'), 0); RM.raiseSites(F); } assert.equal(RM.level(F, 'tunnel'), 1); assert.ok(RM.oddsNow(F, 0) > odds && RM.nextWork(F) > next); home();
});
test('drivers: speed counts for a lot, great ones cost far more, and rivals can rarely pay two', () => {
  const t = RM.makeTrack(901, { style: 1 }), lap = (skill, wet) => RM.lapSim(t, t.line, RM.carSpec(RM.CARS[4], 30, 0.985 * RM.driverGrip(skill, wet))).time, dry = lap(0.8) - lap(0.9), wet = lap(0.8, 1) - lap(0.9, 1);
  assert.ok(dry > 0.75 && dry < 1.1, 'ten points of speed: ' + dry.toFixed(2) + ' s a lap'); assert.ok(wet > dry * 1.3, 'more in the rain'); assert.ok(Math.abs(dry - 0.1 * RM.SKILL) < 0.15, 'what the screens say is what the road gives');
  const d = skill => ({ skill, age: 28 }); assert.ok(RM.fee(d(0.95)) > 2.5 * RM.fee(d(0.88)) && RM.wage(d(0.95), 2) > 2.4 * RM.wage(d(0.88), 2)); assert.ok(RM.fee(d(0.82)) <= 4.5, 'ordinary drivers stay cheap'); assert.ok(RM.freeFee(d(0.95)) > 0.7 * RM.fee(d(0.95)) && RM.freeFee(d(0.78)) <= 0.65 * RM.fee(d(0.78)));
  let two = 0, idle = 0; for (let s = 1; s <= 12; s++) { const { P } = RM.makeWorld({ seed: s * 91 }), k = P.seats.map(q => P.people[q].skill), best = Math.max(...k); for (let i = 0; i < 20; i += 2) if (Math.min(k[i], k[i + 1]) > 0.9) two++; if (Math.max(...P.free.map(q => P.people[q].skill)) > best) idle++; }
  assert.ok(two <= 14, two + ' teams with two great drivers in twelve worlds'); assert.ok(idle <= 2, idle + ' worlds where the best driver has no seat'); home();
});
