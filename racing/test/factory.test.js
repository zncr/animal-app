/* The factory: people, areas, upgrades, special parts, the cost cap, next year's car and rule changes. */
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js');
const near = (v, lo, hi, what) => assert.ok(v >= lo && v <= hi, `${what}: ${v} not in ${lo}..${hi}`), T = [0, 1, 2, 3, 4].map(k => RM.makeTrack(900 + k, { style: k })), avg = c => T.reduce((a, t) => a + RM.carLap(t, c), 0) / T.length, sum = a => a.reduce((x, y) => x + y, 0);
const only = (F, k, n) => { for (const q of RM.WORK) F.on[q] = 0; F.on[k] = n === undefined ? F.people : n; }, home = () => { RM.setTeams(RM.FIRST_TEAMS); RM.fitParts(null); };
function season(dev, bank, own, r, rules, mine) {
  RM.fitParts(dev); for (let q = 0; q < 10; q++) { const at = { round: q, rounds: 10, rules }; RM.rivalsPlan(dev, bank, own, r, at); if (mine) { mine(dev[own], q, at); RM.workRace(dev[own], own, r); RM.endCopy(dev, own); } RM.rivalsWork(dev, bank, own, r); dev.forEach((_, i) => { bank[i] += RM.income(10, i + 1) - 1.5; }); RM.fitParts(dev); }
}

test('areas: each upgrade helps, and each suits some circuits more than others', () => {
  const car = RM.CARS[4]; RM.AREAS.forEach((q, k) => { const w = T.map(t => RM.fxWorth(t, car, q.fx, 1)); if (k < 3) { near(Math.min(...w), 0.05, 0.3, q.name + ' seconds a lap'); assert.ok(Math.max(...w) / Math.min(...w) > 1.05, q.name + ' depends on the circuit'); } else assert.ok(RM.fxText(q.fx, 1).length > 5); assert.ok(!/undefined|NaN/.test(RM.fxText(q.fx, 0.3))); assert.equal(new Set(q.parts).size, q.parts.length); });
  const best = k => { const w = T.map(t => RM.fxWorth(t, car, RM.AREAS[k].fx, 1)); return w.indexOf(Math.max(...w)); }; assert.notEqual(best(1), best(2), 'engine and brakes are not wanted at the same place');
});
test('balance: no area is a bargain or a waste, and every level of every building does something', () => {
  const per = RM.AREAS.map(q => Object.keys(q.fx).reduce((a, k) => a + RM.SEC[k] * q.fx[k], 0) / q.work * q.odds), top = Math.max(...per.slice(0, 4)), low = Math.min(...per.slice(0, 4)); assert.ok(top / low < 1.35, per.map(v => v.toFixed(5)).join()); assert.ok(per[4] > low * 0.4, 'pit crew work lasts for good, so it may do less at once');
  for (const k of ['aero', 'drag', 'power', 'grip', 'brake', 'trac']) { const d = { aero: 0.02, drag: -0.03, power: 0.03, grip: 0.005, brake: 0.05, trac: 0.03 }[k], w = sum(T.map(t => RM.fxWorth(t, RM.CARS[9], { [k]: d }, 1))) / 5 / d; near(w / RM.SEC[k], 0.65, 1.35, k + ' is worth what the factory thinks'); }
  const F = RM.freshFactory(); let stop = 9, odds = 0, next = 0, fast = 99; for (let lv = 0; lv < 4; lv++) { for (const q of RM.SITES) F.sites[q.key] = { lv, wait: 0 }; F.next = 100; F.on.aero = 5; const s = RM.crewTime({ crew: RM.crewTop(F) }), o = RM.oddsNow(F, 0), n = RM.nextWork(F), r = (RM.AREAS[0].work / 5) / (1 + lv * 0.12); assert.ok(s < stop - 0.1 && o > odds && n > next && r < fast, 'level ' + lv); stop = s; odds = o; next = n; fast = r; }
});
test('people: hiring, letting go and sharing out never lose anybody', () => {
  const r = RM.rng(3), F = RM.freshFactory(); assert.equal(F.people, RM.PEOPLE); assert.equal(RM.idle(F), 0);
  for (let i = 0; i < 400; i++) { const u = r(); if (u < 0.4) RM.hire(F, Math.round(r.range(-9, 9))); else if (u < 0.8) RM.move(F, r.pick(RM.WORK), r.range(-3, F.people + 5)); else RM.shareOut(F, { aero: r(), next: r(), pit: r() }); near(F.people, RM.FEWEST, RM.MOST, 'people'); assert.ok(RM.idle(F) >= 0); for (const k of RM.WORK) assert.ok(Number.isInteger(F.on[k]) && F.on[k] >= 0, k + ' ' + F.on[k]); }
  RM.shareOut(F, { aero: 1, engine: 1 }); assert.equal(RM.idle(F), 0); assert.ok(Math.abs(F.on.aero - F.on.engine) < 2); const G = RM.freshFactory(); RM.move(G, 'pit', 2); const idle = RM.idle(G), aero = G.on.aero; assert.ok(idle > 0); RM.hire(G, -idle); assert.equal(G.on.aero, aero, 'whoever has nothing to do leaves first');
  RM.hire(G, 40); assert.ok(G.on.aero > aero * 1.6, 'new people are spread like the rest');
});
test('upgrades arrive by themselves, when promised, and more people make them sooner and surer', () => {
  home(); const F = RM.freshFactory(), G = RM.freshFactory(); only(F, 'aero', 6); only(G, 'aero', 20); assert.ok(RM.racesTo(G, 0) < RM.racesTo(F, 0)); assert.ok(RM.oddsNow(G, 0) > RM.oddsNow(F, 0)); assert.equal(RM.racesTo(F, 1), Infinity);
  const r = RM.rng(11), n = RM.racesTo(F, 0); for (let i = 1; i < n; i++) { assert.equal(RM.workRace(F, 9, r).up.length, 0); assert.equal(RM.racesTo(F, 0), n - i, 'the count goes down by one each race'); } assert.equal(RM.workRace(F, 9, r).up.length, 1);
  assert.ok(Math.abs(F.spent - n * F.people * RM.PAY) < 1e-9, 'everyone is paid, and it counts'); assert.ok(F.work.aero < 6, 'only what is left over goes towards the next');
});
test('upgrades work as often as promised, and a car that is behind gains more', () => {
  home(); for (const [i, n] of [[0, 8], [9, 20]]) { let ok = 0, all = 0, weak = 0, none = 0, said = 0; for (let s = 0; s < 2500; s++) { const F = RM.freshFactory(80), r = RM.rng(s * 7 + 1); only(F, 'engine', n); said += RM.oddsNow(F, 1); let q; do q = RM.workRace(F, i, r).up[0]; while (!q); all++; if (q.ok) ok++; else if (q.gain) weak++; else none++; assert.equal(F.add.power > 0, q.gain > 0); } near(ok / all - said / all, -0.03, 0.03, 'share that works, against the promise'); assert.ok(weak > all * 0.05 && none > all * 0.08); }
  const F = RM.freshFactory(); assert.ok(RM.upGain(F, 0, 0.6) > 2 * RM.upGain(F, 0, 0)); F.n.aero = 4; assert.ok(RM.upGain(F, 0, 0) < 0.8, 'each success leaves less to find');
  const gaps = RM.areaGaps(0); assert.equal(Math.min(...gaps), 0); assert.ok(gaps.every(g => g >= 0));
});
test('special parts: worth a step ahead, copied by mid-season, gone with the rules', () => {
  home(); assert.ok(RM.SPECIALS.length >= 10); for (const s of RM.SPECIALS) { near(sum(T.map(t => RM.fxWorth(t, RM.CARS[4], s.fx, 1))) / 5, 0.12, 0.75, s.name); assert.ok(s.text && s.year > 1900); }
  const dev = RM.freshDev(), key = 'diffuser'; dev[2].has[key] = 1; const was = avg(RM.CARS[2]); RM.fitParts(dev); assert.ok(avg(RM.CARS[2]) < was - 0.3); assert.deepEqual(RM.toCopy(dev, 9), [key]); assert.deepEqual(RM.toCopy(dev, 2), []);
  const F = dev[9]; F.copy = key; RM.hire(F, 14); only(F, 'copy', 11); F.on.aero = F.people - 11; const n = RM.copyLeft(F, key); near(n, 4, 6, 'races to copy with eleven people'); const r = RM.rng(4); for (let i = 1; i <= n; i++) assert.equal(!!RM.workRace(F, 9, r).copied, i === n); near(F.has[key], 0.85, 1, 'share of the original'); RM.endCopy(dev, 9); assert.equal(F.on.copy, 0); assert.equal(RM.idle(F), 0, 'they go back to other work');
  assert.ok(RM.specialOdds(400, true) > RM.specialOdds(100, true) * 3 && RM.specialOdds(300, true) > RM.specialOdds(300, false) * 1.5 && RM.specialOdds(1e4, true) < 0.5);
  const N = RM.newCars(dev, true, r, ['duct', 'fan', 'turbo']); assert.ok(!dev[2].has[key], 'forbidden by the new rules'); assert.equal(new Set(N.holes).size, 3); assert.ok(!N.holes.some(k => ['duct', 'fan', 'turbo'].includes(k)), 'new rules leave new gaps'); home();
});
test('only a few teams find something special, and the rivals copy it by about mid-season', () => {
  let normal = 0, fresh = 0, years = 0; const when = []; for (let s = 0; s < 14; s++) { const dev = RM.freshDev(), bank = RM.TEAMS.map(() => 18), r = RM.rng(s + 50); let holes = RM.newHoles(r); dev[1].has[holes[0]] = 1; RM.fitParts(dev);
    for (let q = 0; q < 10; q++) { RM.rivalsPlan(dev, bank, -1, r, { round: q, rounds: 10, rules: false }); for (const n of RM.rivalsWork(dev, bank, -1, r)) if (n.special) when.push(q + 1); RM.fitParts(dev); } const a = RM.newCars(dev, false, r, holes); assert.deepEqual(a.holes, holes); normal += a.found.length; season(dev, bank, -1, r, true); fresh += RM.newCars(dev, true, r, holes).found.length; years++; }
  near(normal / years, 0.05, 1.3, 'found in a normal winter, of ten teams'); near(fresh / years, 1, 3.2, 'found under new rules, of ten teams'); when.sort((a, b) => a - b); near(when[when.length >> 1], 4, 7, 'race by which half have copied it'); home();
});
test('rivals develop within the same rules, and some break the cap', () => {
  let caught = 0, over = 0; for (let s = 0; s < 10; s++) {
    home(); const dev = RM.freshDev(), bank = RM.TEAMS.map(() => RM.START_BUDGET), r = RM.rng(s), was = RM.TEAMS.map(avg); season(dev, bank, 3, r, false); const now = RM.CARS.map(avg);
    now.forEach((v, i) => { if (i === 3) assert.equal(v, was[i], 'nobody touches your car'); else near(was[i] - v, 0.2, 3.3, 'gained in a season'); }); assert.ok(bank.every(b => b >= 0)); assert.ok(dev.every(F => RM.idle(F) >= 0 && F.spent < RM.CAP * 1.2)); assert.equal(dev[3].spent, 0);
    const n = dev.filter(F => F.spent > RM.CAP).length, A = RM.audit(dev, r); over += n; caught += A.length; assert.ok(A.length <= n); for (const q of A) { assert.ok(q.fine > 0 && q.staff > 0); const F = dev[q.team], had = F.people; assert.equal(F.cut, q.staff); RM.newCars([F], false, r, ['duct']); assert.equal(F.people, Math.max(RM.FEWEST, had - q.staff)); }
  } assert.ok(over > 0 && caught <= over, `over ${over}, caught ${caught}`); home();
  assert.equal(RM.capPenalty(0), null); assert.ok(RM.capPenalty(8).points > RM.capPenalty(4).points && RM.capPenalty(4).points > RM.capPenalty(1).points && RM.capPenalty(8).odds > RM.capPenalty(1).odds);
  const F = RM.freshFactory(60); assert.equal(RM.unpaid(F, 3), 0); assert.ok(RM.unpaid(F, -2) >= 2); assert.ok(F.people < 60 && RM.idle(F) === 0); for (let i = 0; i < 50; i++) RM.unpaid(F, -9); assert.equal(F.people, RM.FEWEST);
});
test('winter: most of the car carries over, unless the rules change', () => {
  const lap = (dev, i) => { RM.fitParts(dev); return avg(RM.CARS[i]); }, base = avg(RM.TEAMS[5]);
  const go = (rules, next) => { const dev = RM.freshDev(); dev[5].add.aero = 0.03; dev[5].add.power = 0.04; const found = base - lap(dev, 5); dev[5].next = next; RM.newCars(dev, rules, RM.rng(8), ['duct']); dev.forEach(F => { F.has = {}; }); return { found, dev, kept: base - lap(dev, 5) }; };
  const a = go(false, 0); near(a.kept / a.found, 0.8, 0.95, 'share kept in a normal winter'); const b = go(true, 0), c = go(true, 200), d = go(false, 200); near((c.kept - b.kept) / (d.kept - a.kept), 1.6, 3.2, 'early work counts far more under new rules');
  const spread = dev => { RM.fitParts(dev); const l = RM.CARS.map(avg); return Math.max(...l) - Math.min(...l); }; assert.ok(spread(RM.freshDev()) > spread(go(true, 0).dev) * 1.1, 'new rules bring the field together');
  assert.equal(RM.nextRules(3), 6); assert.equal(RM.nextRules(6), 9);
  // Several seasons on, the cars are still sane.
  const dev = RM.freshDev(), bank = RM.TEAMS.map(() => 14), r = RM.rng(5); let rules = 3, holes = RM.newHoles(r); for (let y = 1; y <= 9; y++) { const n = rules === y + 1; season(dev, bank, -1, r, n); near(Math.min(...RM.CARS.map(avg)), base - 9, base, 'fastest lap in season ' + y); near(spread(dev), 0.3, 3.2, 'spread of the field'); holes = RM.newCars(dev, n, r, holes).holes; if (n) rules = RM.nextRules(y + 1); }
  home();
});
test('a manager who works at it climbs, and one who does nothing stays at the back', () => {
  const run = (seed, busy) => { const r = RM.rng(seed), dev = RM.freshDev(), bank = RM.TEAMS.map(() => 18); let holes = RM.newHoles(r), rank; dev[2].has[holes[0]] = 1; Object.assign(dev[9].fix, { aero: -0.03, power: -0.012, grip: -0.004 });
    for (let y = 1; y <= 3; y++) { season(dev, bank, 9, r, y === 2, (F, q, at) => { if (!busy) return; RM.hire(F, Math.min(3, Math.floor((RM.CAP - F.spent) / RM.PAY / (10 - q)) - F.people)); RM.shareOut(F, RM.mixFor(dev, 9, at)); }); const l = RM.CARS.map(avg); rank = l.filter(v => v < l[9]).length + 1; if (y < 3) holes = RM.newCars(dev, y === 2, r, holes).holes; } return rank; };
  const S = [1, 2, 3, 4, 5, 6], good = sum(S.map(s => run(s, true))) / 6, lazy = sum(S.map(s => run(s, false))) / 6; home(); assert.ok(good < 6.5 && lazy > 8 && good < lazy - 2.5, `working at it ${good}, doing nothing ${lazy}`);
});
test('seasons saved with earlier factories still load', () => {
  home(); const first = RM.TEAMS.map(() => ({ level: [2, 0, 1, 0, 0, 1], add: [0.03, 0, 0.002, 0, 0, 0.07] })), A = RM.upgradeDev(first); RM.fitParts(A); assert.ok(avg(RM.CARS[4]) < avg(RM.TEAMS[4]) - 0.2);
  const z = () => Object.fromEntries(['power', 'aero', 'grip', 'drag', 'brake', 'trac', 'care', 'fail', 'crew', 'sure'].map(k => [k, 0])), old = RM.TEAMS.map(() => ({ fix: z(), add: Object.assign(z(), { aero: 0.02 }), done: Array(9).fill(0), learn: Array(9).fill(0), jobs: [{ id: 0, part: 1, size: 1, eng: 4, need: 12, got: 8, sum: 32 }], shelf: [{ id: 1, part: 6, size: 0, odds: 0.7, tests: 0, busy: false }], next: 20, nextEng: 3, staff: 12, spent: 11, seq: 2, drill: 3, chief: true, sites: { tunnel: { lv: 1, wait: 0 } } })), B = RM.upgradeDev(old); RM.fitParts(B); assert.ok(avg(RM.CARS[4]) < avg(RM.TEAMS[4]) - 0.3);
  assert.equal(B[9].people, RM.PEOPLE); assert.ok(B[4].work.aero > 5 && B[4].work.engine > 5 && B[4].next > 50); assert.equal(B[4].spent, 11); assert.equal(RM.level(B[4], 'tunnel'), 1); assert.equal(RM.upgradeDev(B)[0], B[0], 'done only once'); RM.workRace(B[4], 4, RM.rng(1)); home();
});
test('new rules wipe out nearly all of the old gap, and the cap pays for sixty people', () => {
  RM.setTeams(RM.FIRST_TEAMS); let was = 0, now = 0; for (let s = 1; s <= 300; s++) { const dev = RM.freshDev(); RM.fitParts(dev); was += RM.CARS[0].aero - RM.CARS[9].aero; RM.newCars(dev, true, RM.rng(s * 13)); RM.fitParts(dev); now += RM.CARS[0].aero - RM.CARS[9].aero; }
  assert.ok(now / was > -0.05 && now / was < 0.16, 'share of the gap that is left: ' + (now / was).toFixed(3)); assert.equal(Math.round(RM.CAP / RM.PAY / 10), 60); const dev = RM.freshDev(); assert.ok(dev.slice(0, 9).every(F => F.people <= 60 && F.people > 36)); RM.fitParts(null);
});
