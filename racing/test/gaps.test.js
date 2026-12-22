// Where the time went, team-mates at the pit box, and careers kept as files.
const test = require('node:test'), assert = require('node:assert'), RM = require('./load.js'); require('../js/backup.js');
const t = RM.makeTrack(4242, { style: 2 }), lines = RM.entrants().map(() => t.line), dry = { rain: () => 0, chance: () => 0, cells: [] }, grid = [...Array(20).keys()];
const race = o => { const R = new RM.Race(Object.assign({ track: t, lines, laps: 8, seed: 3, grid, weather: dry, playerTeam: 3 }, o)); R.cars.forEach(c => { if (c.player) c.auto = true; }); return R; }, run = R => { while (R.phase !== 'over') R.step(); return R; }, why = (g, k) => g.rows.find(r => r.why === k).s;

test('gaps: the causes add up to the real gap for every pair, and little is left unexplained', () => {
  const R = run(race({ laps: 10 })), F = R.order.filter(c => c.state === 'done'), left = []; assert.ok(F.length > 12);
  for (const c of F) for (const o of [F[0], F[5]]) { if (c === o) continue; const g = RM.gapTo(R, c, o), sum = g.rows.reduce((a, r) => a + r.s, 0); assert.ok(Math.abs(sum - g.total) < 1e-6); if (c.laps === o.laps) assert.ok(Math.abs(g.total - (c.finish - o.finish)) < 1e-6); else assert.ok(Math.sign(g.total) === Math.sign(o.laps - c.laps)); left.push(why(g, 'rest')); const back = RM.gapTo(R, o, c); assert.ok(Math.abs(back.total + g.total) < 1e-6); }
  assert.ok(Math.sqrt(left.reduce((a, v) => a + v * v, 0) / left.length) < 4, 'unexplained');
});

test('gaps: each cause is put down to the right thing', () => {
  const A = run(race({ laps: 6, seed: 9 })), slow = race({ laps: 6, seed: 9 }), c = slow.cars[6]; c.auto = false; while (slow.phase !== 'over') { c.pace = 0; if (!c.order && c.laps === 2 && !c.stops) c.order = { tyre: c.stints[0] === 'M' ? 'H' : 'M', fuelLaps: 5 }; slow.step(); }
  const lost = (R, k) => R.cars[6].lost[RM.GAPS.indexOf(k)]; assert.ok(lost(slow, 'orders') > lost(A, 'orders') + 2, 'saving tyres shows as orders');
  const p = race({ laps: 6, seed: 9 }); while (p.phase !== 'over') { p.step(); if (p.time > p.green + 60 && !p.told) { p.told = 1; p.penalise(p.cars[6], 10, 'a test'); } } const o = p.order.find(q => q.id !== 6 && q.state === 'done' && !q.pens.length), g = RM.gapTo(p, p.cars[6], o); assert.ok(Math.abs(why(g, 'penalty') - 10) < 0.3, 'penalty ' + why(g, 'penalty'));
  o.name = 'Zed Twin'; p.cars[12].name = 'Amy Twin'; assert.match(RM.gapStory(p, p.cars[6], o).head, / Z\. Twin/, 'an initial when two drivers share a surname');
  for (const c of p.cars.slice(6, 8)) for (const { o } of RM.gapRivals(p, c)) { const s = RM.gapStory(p, c, o); assert.match(s.head, /^(P\d+|Out on lap \d+), .+\.$/); assert.ok(!/undefined|NaN/.test(s.head + s.tip + s.rows.map(r => r.name + r.note).join())); assert.ok(Math.abs(s.rows.reduce((a, r) => a + r.s, 0) - s.total) < 0.06); }
});

test('gaps: kept through a saved race, left out for one saved before they existed, and frozen when a car retires', () => {
  const R = race({ laps: 6 }); while (R.leadLap() < 3) R.step(); const o = { track: t, lines, laps: 6, seed: 3, grid, weather: dry, playerTeam: 3 }, f = JSON.parse(JSON.stringify(RM.freeze(R))), S = RM.thaw(o, f); S.cars.forEach((c, i) => c.lost.forEach((v, k) => assert.ok(Math.abs(v - R.cars[i].lost[k]) < 1e-3)));
  const old = JSON.parse(JSON.stringify(f)); old.cars.forEach(c => { delete c.lost; }); const O = run(RM.thaw(o, old)); assert.deepEqual(RM.gapRivals(O, O.cars[6]), []);
  S.retire(S.cars[6], 'has an engine failure'); S.step(); const lead = S.cars[S.cars[6].outAt[0].id], at = RM.gapTo(S, S.cars[6], lead).total; run(S); assert.equal(RM.gapTo(S, S.cars[6], lead).total, at); assert.match(RM.gapStory(S, S.cars[6], lead).head, /^Out on lap [23], /);
});

test('pit stops: both cars due together come in a lap apart, and the pit box says so if they do not', () => {
  const R = race({ laps: 12, playerTeam: 9 }); while (R.time < R.green + 40) R.step(); const a = R.cars[6], b = R.cars[7]; R.advice = (c) => ({ stopIn: c.laps ? 0 : 1, next: { tyre: 'H', laps: 6 }, nowNext: { tyre: 'H', laps: 7 }, nowCost: 2 }); R.manage = () => {}; b.D = a.D - 60; R.call(a); R.call(b); assert.ok(a.order && !b.order, 'the car in front comes in first');
  const j = R.rejoin(b, 6); assert.ok(j.wait > 2 && !j.first, 'wait ' + j.wait); assert.ok(R.rejoin(a, 6).wait === 0 || R.rejoin(a, 6).first); b.order = { tyre: 'H', fuelLaps: 6.4 }; assert.ok(R.rejoin(a, 6).first && R.rejoin(a, 6).wait > 2); assert.ok(R.rejoin(R.cars[2], 6).wait === 0);
});

test('pit lane: the limit holds for every box, so no team gains by where it stops', () => {
  const need = [0, 1, 5, 9].map(k => { const R = race({ laps: 5, playerTeam: k }), c = R.cars[k * 2]; c.tm = Object.assign({}, R.cars[0].tm); c.auto = false; for (const o of R.cars) if (o !== c) { o.state = 'out'; o.outT = 99; o.outAt = []; } let fast = 0, lane = 0; while (R.phase !== 'over' && !(c.stops && !c.pit)) { if (!c.order && !c.stops && c.D > t.L * 1.4) c.order = { tyre: 'H', fuelLaps: 5 }; R.step(); if (c.pit && c.pit.phase !== 'stop') lane += RM.DT; if (c.pit && R.x(c) > t.pit.a + 64 && R.x(c) < t.pit.b - 60) fast = Math.max(fast, c.v); } assert.ok(fast < t.pit.limit * 1.06, `team ${k}: ${(fast * 3.6).toFixed(0)} km/h`); return lane; });
  assert.ok(Math.max(...need) - Math.min(...need) < 0.4, need.map(v => v.toFixed(1)).join());
});

const career = () => { const w = RM.makeWorld({ seed: 77 }); return { seed: 77, team: 9, founded: true, own: true, year: 2, past: 99, round: 0, rounds: 10, results: [], money: 12.5, bank: w.teams.map(() => 9), teams: w.teams, P: w.P, W: w.W, dev: RM.freshDev(), tally: RM.freshTally(), heads: ['News'], fitted: ['<b>After race 1.</b> Floor: works.'] }; };
test('backup: a career comes back exactly as it was, as a file or as text', async () => {
  const S = JSON.parse(JSON.stringify(career())), text = RM.packCareer(S, { seed: 77, round: 0, lap: 3, f: { cars: Array(20).fill({}) } }, '2026-12-22T10:00:00.000Z'), q = RM.readCareer(text); assert.deepEqual(q.season, S); assert.equal(q.race.lap, 3); assert.equal(q.saved.slice(0, 10), '2026-12-22'); assert.match(RM.careerFile(S), /^pit-wall-[a-z0-9-]+-season-101-race-1\.json$/);
  const short = await RM.squeeze(text); assert.ok(short.length < text.length * 0.6); assert.equal(await RM.expand('\n ' + short.replace(/(.{60})/g, '$1\n') + ' '), text, 'even if the lines were broken up'); assert.equal(await RM.expand(text), text);
  assert.equal(RM.readCareer(RM.packCareer(S, { seed: 5, round: 0, f: { cars: [] } }, '')).race, null, 'a race from another career is left behind');
});
test('backup: anything else is refused with a reason, and text cannot carry code on to the page', async () => {
  const S = career(), text = RM.packCareer(S, null, ''), no = (x, m) => assert.throws(() => RM.readCareer(x), m), as = f => { const o = JSON.parse(text); f(o); return JSON.stringify(o); };
  no('', /not a career/); no('hello', /not a career/); no('{"a":1}', /not a career/); no('null', /not a career/); no(text.slice(0, -40), /damaged/); no(as(o => { o.v = 9; }), /newer/); await assert.rejects(RM.expand((await RM.squeeze(text)).slice(0, -30)), /damaged/);
  for (const f of [o => { o.season.teams.pop(); }, o => { o.season.P.seats[3] = 'nobody'; }, o => { o.season.money = 'lots'; }, o => { o.season.round = 4; }, o => { o.season.team = 12; }, o => { o.season.teams[2].col = 'red;x:url(a)'; }, o => { delete o.season.W; }]) no(as(f), /damaged/);
  const w = RM.readCareer(as(o => { o.season.teams[9].name = '<img src=x onerror="a()">'; o.season.heads = ['<b>Fine</b> <b onclick=a()>no', '<<b>script>']; o.season.W.drv['<i>x'] = [1]; })).season, all = JSON.stringify([w.teams[9].name, w.heads, Object.keys(w.W.drv)]).replace(/<\/?b>/g, ''); assert.ok(!/[<>]/.test(all), all);
});
