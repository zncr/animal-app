/* The factory: projects, engineers, tests, the cost cap, next year's car and rule changes. */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const near = (v, lo, hi, what) => assert.ok(v >= lo && v <= hi, `${what}: ${v} not in ${lo}..${hi}`), T = [0, 1, 2, 3, 4].map(k => RM.makeTrack(900 + k, { style: k })), avg = c => T.reduce((a, t) => a + RM.carLap(t, c), 0) / T.length;
const plan = (dev, bank, own, r, round, rules) => RM.rivalsPlan(dev, bank, own, r, { round, rounds: 8, rules, track: T[round % 5] });
function season(dev, bank, own, r, rules, mine) { RM.fitParts(dev); plan(dev, bank, own, r, 0, rules); for (let q = 1; q <= 8; q++) { if (mine) mine(dev[own], q); RM.rivalsWork(dev, bank, own, r, { round: q, rounds: 8, rules }); dev.forEach((_, i) => { bank[i] += RM.income(10, i + 1); }); if (q < 8) plan(dev, bank, own, r, q, rules); } RM.fitParts(dev); }

test('parts: each helps, and each suits some circuits more than others', () => {
  const car = RM.CARS[4]; RM.PARTS.forEach((p, k) => { const w = T.map(t => RM.partWorth(t, car, k, 1)), hi = Math.max(...w), lo = Math.min(...w); if (p.key !== 'wheels') { near(lo, 0.02, 0.3, p.name + ' seconds a lap'); assert.ok(hi / lo > 1.1, p.name + ' depends on the circuit'); } assert.ok(!/undefined|NaN/.test(RM.partExtra(k, 1) + RM.partExtra(k, -0.5))); });
  const best = k => T.map(t => RM.partWorth(t, car, k, 1)).reduce((a, w, i, A) => w > A[a] ? i : a, 0); assert.notEqual(best(RM.PARTS.findIndex(p => p.key === 'rear')), best(RM.PARTS.findIndex(p => p.key === 'gearbox')));
});
test('projects: engineers buy speed and certainty, tests buy certainty with time', () => {
  const F = RM.freshFactory(); assert.ok(RM.jobOdds(F, 1, 1, 7) > RM.jobOdds(F, 1, 1, 3) && RM.jobOdds(F, 1, 0, 4) > RM.jobOdds(F, 1, 1, 4));
  RM.PARTS.forEach((_, k) => [0, 1].forEach(z => near(Math.ceil(RM.jobWork(k, z) / 4), 1, 3, 'races with four engineers')));
  const paid = RM.startJob(F, 0, 1, 4); assert.equal(F.spent, paid); assert.equal(RM.idle(F), 8); const n = RM.racesLeft(F.jobs[0]), seen = RM.oddsNow(F, F.jobs[0]); for (let q = 0; q < n; q++) { assert.equal(F.shelf.length, 0); RM.workRace(F); } assert.equal(F.jobs.length, 0); assert.equal(RM.idle(F), 12);
  const q = F.shelf[0]; assert.ok(Math.abs(q.odds - seen) < 1e-9, 'the chance shown beforehand is the chance it has'); RM.testPart(F, q); assert.ok(q.busy); RM.workRace(F); assert.ok(!q.busy && q.odds > seen + 0.08 && F.spent > paid);
  F.nextEng = 5; const c = RM.workRace(F); assert.equal(F.next, 5); assert.ok(Math.abs(c - 5 * RM.NEXT_COST) < 1e-9);
});
test('parts work as often as promised, and can be weaker or worse', () => {
  const F = RM.freshFactory(); for (const odds of [0.5, 0.8]) { let ok = 0, weak = 0, bad = 0; for (let id = 0; id < 4000; id++) { const q = { id, part: id % 9, size: id & 1, odds }, g = RM.tryPart(F, q, id * 31 + 5) / RM.jobGain(F, q.part, q.size); if (g > 0.8) ok++; else if (g > 0) weak++; else bad++; } near(ok / 4000, odds - 0.03, odds + 0.03, 'share that works'); assert.ok(weak > 300 && bad > 250); }
  const q = { id: 3, part: 2, size: 1, odds: 0.6 }; assert.equal(RM.tryPart(F, q, 42), RM.tryPart(F, q, 42), 'reloading the page does not change the answer');
  F.shelf = [q]; const g = 1.5; RM.keepPart(F, q, g); const dev = RM.freshDev(); dev[2] = F; const was = RM.carLap(T[0], RM.TEAMS[2]); RM.fitParts(dev); assert.ok(RM.carLap(T[0], RM.CARS[2]) < was - 0.05); assert.ok(RM.jobGain(F, 2, 0) < RM.jobGain(RM.freshFactory(), 2, 0), 'the next one finds less');
  F.shelf = [q]; const add = JSON.stringify(F.add); RM.dropPart(F, q); assert.equal(JSON.stringify(F.add), add, 'going back leaves the car alone'); assert.equal(F.learn[2], 1); RM.fitParts(null);
});
test('rivals develop within the same rules, and some break the cap', () => {
  let caught = 0, over = 0; for (let s = 0; s < 10; s++) {
    const dev = RM.freshDev(), bank = RM.TEAMS.map(() => RM.START_BUDGET), r = RM.rng(s), was = RM.TEAMS.map(avg); season(dev, bank, 3, r, false); const now = RM.CARS.map(avg);
    now.forEach((v, i) => { if (i === 3) assert.equal(v, was[i], 'nobody touches your car'); else near(was[i] - v, 0.05, 1.8, 'gained in a season'); }); assert.ok(bank.every(b => b >= 0)); assert.ok(dev.every(F => RM.idle(F) >= 0 && F.spent < RM.CAP * 1.2)); assert.equal(dev[3].spent, 0);
    const n = dev.filter(F => F.spent > RM.CAP).length, A = RM.audit(dev, r); over += n; caught += A.length; assert.ok(A.length <= n); for (const q of A) assert.ok(q.fine > 0 && q.staff > 0 && dev[q.team].cut === q.staff);
  } assert.ok(over > 2 && caught > 1 && caught < 40, `over ${over}, caught ${caught}`); RM.fitParts(null);
  assert.equal(RM.capPenalty(0), null); assert.ok(RM.capPenalty(8).points > RM.capPenalty(4).points && RM.capPenalty(4).points > RM.capPenalty(1).points && RM.capPenalty(8).odds > RM.capPenalty(1).odds);
});
test('winter: most of the car carries over, unless the rules change', () => {
  const lap = (dev, i) => { RM.fitParts(dev); return avg(RM.CARS[i]); }, base = avg(RM.TEAMS[5]);
  const go = (rules, next) => { const dev = RM.freshDev(); RM.keepPart(dev[5], { part: 1 }, 3); RM.keepPart(dev[5], { part: 6 }, 3); const found = base - lap(dev, 5); dev[5].next = next; RM.newCars(dev, rules, RM.rng(8)); return { found, dev, kept: base - lap(dev, 5) }; };
  const a = go(false, 0); near(a.kept / a.found, 0.6, 0.85, 'share kept in a normal winter'); const b = go(true, 0), c = go(true, 60), d = go(false, 60); near((c.kept - b.kept) / (d.kept - a.kept), 2, 3.2, 'early work counts far more under new rules');
  const spread = dev => { RM.fitParts(dev); const l = RM.CARS.map(avg); return Math.max(...l) - Math.min(...l); }; assert.ok(spread(RM.freshDev()) > spread(go(true, 0).dev) * 1.1, 'new rules bring the field together');
  // Several seasons on, the cars are still sane and staff cuts last one year.
  const dev = RM.freshDev(), bank = RM.TEAMS.map(() => 14), r = RM.rng(5); let rules = 3; dev[2].cut = 2; for (let y = 1; y <= 8; y++) { const n = rules === y + 1; season(dev, bank, -1, r, n); near(Math.min(...RM.CARS.map(avg)), base - 7, base, 'fastest lap in season ' + y); assert.ok(spread(dev) < 3.2, 'the field stays together: ' + spread(dev)); RM.newCars(dev, n, r); if (y === 1) assert.equal(dev[2].staff, 10); if (y === 2) assert.equal(dev[2].staff, 12); if (n) rules = RM.nextRules(y + 1, r); }
  RM.fitParts(null);
});
test('seasons saved before the factory still load', () => {
  const old = RM.TEAMS.map(() => ({ level: [2, 0, 1, 0, 0, 1], add: [0.03, 0, 0.002, 0, 0, 0.07] })), dev = RM.upgradeDev(old); RM.fitParts(dev); assert.ok(avg(RM.CARS[4]) < avg(RM.TEAMS[4]) - 0.2); assert.equal(RM.upgradeDev(dev)[0], dev[0]); RM.fitParts(null);
});
