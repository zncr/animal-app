// The four neighbours: where they come from, how people compare, the league and its cup, matches at home and away, letters and saves.
const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('fs'),
  path = require('path'),
  GT = require('./load.js');

// A club with ready-made holes and some members. o: {holes, members, days, seed, biome, diff, mode}
function club(o) {
  o = { holes: 6, members: 10, days: 0, seed: 3, biome: 'park', diff: 1, mode: 'career', ...o };
  GT.R = GT.rng(o.seed);
  GT.newGame({ biome: o.biome, seed: 7, diff: o.diff, mode: o.mode });
  const W = GT.W,
    r = GT.rng(4);
  GT.S.money = 1e6;
  W.own.fill(1);
  for (let k = 0; k < 2000 && W.holes.length < o.holes; k++) {
    const q = GT.planHole(W, GT.shapeHole(r.pick(GT.SHAPES), r.int(14, 82), r.int(14, 82), r() * 6.283, false));
    if (!q.wrong.length) GT.addHole(q);
  }
  for (let k = 0; k < o.members; k++) {
    const q = GT.newPerson(r);
    W.members.push({ id: 'm' + k, name: q.name, look: q.look, skill: q.skill, reach: q.reach, mood: 60, since: 0, fav: null, grudge: null, why: '', visits: 1, best: null, paidTo: 99, last: 0 });
  }
  if (o.members) W.stars = 2;
  W.rep = 50;
  W.fee = Math.round(GT.feeFair(W));
  if (o.holes) GT.hire('green');
  runTo(o.days);
  return W;
}
const runTo = (day, tod) => {
  while (GT.S.day < day || (tod && GT.S.day === day && GT.S.tod < tod)) GT.step();
};
const quiet = W => (W.rivals.asked = GT.S.day + 999); // nobody writes to suggest a match

const load = S => { GT.S = S; GT.enter(S.cur); };

test('every game has four clubs of its own, and they make sense on any land and at any difficulty', () => {
  const seen = new Set();
  for (const biome of ['park', 'links', 'desert', 'mountain'])
    for (const diff of [0, 1, 2]) {
      GT.newGame({ biome, diff, mode: diff === 2 ? 'sandbox' : 'career' });
      const L = GT.W.rivals.clubs;
      assert.equal(L.length, 4);
      assert.equal(new Set(L.map(c => c.key)).size, 4);
      for (const c of L) assert.ok(c.name && c.who && c.look && c.fee >= 1 && c.holes >= 1 && c.holes <= 18 && c.stars >= 1 && c.stars <= 5 && c.rep > 0 && GT.rivalAbout(c), JSON.stringify(c));
      assert.ok(L[0].lvl < L[3].lvl, 'there is a weakest and a strongest');
      seen.add(L.map(c => c.name).join());
    }
  assert.ok(seen.size >= 8, `${seen.size} different neighbourhoods in 12 games`);
});

test('people compare, by at most eight per cent, and what they say is true', () => {
  const W = club();
  for (const [rep, fee] of [[5, 40], [5, 1], [50, 9], [100, 1], [100, 60]]) {
    W.rep = rep;
    W.fee = fee;
    const q = GT.rivalPull(W),
      text = q.by >= 1 ? q.up : q.down;
    assert.ok(q.by >= 0.92 && q.by <= 1.08, `${q.by}`);
    const c = W.rivals.clubs.find(x => text.includes(x.name));
    if (!c) continue;
    if (/better/.test(text)) assert.equal(/you are better/.test(text), W.rep > c.rep, text);
    else assert.equal(/you are cheaper/.test(text), c.fee > W.fee, text);
  }
  W.rep = 5;
  W.fee = 40;
  assert.ok(GT.demandWhy(W).some(q => !q.up && W.rivals.clubs.some(c => q.text.includes(c.name))), 'it is among the reasons on the club page');
});

test('the league counts what it says, and the winner of a year gets a cup', () => {
  const W = club({ members: 0 });
  quiet(W);
  runTo(6, 20);
  const rows = GT.rivalTable(W);
  assert.equal(rows.length, 5);
  for (const q of rows) assert.equal(q.season, q.parts.happy + q.parts.grass + q.parts.best + q.parts.match);
  assert.ok(rows.every((q, k) => !k || rows[k - 1].year >= q.year));
  assert.equal(Math.max(...rows.map(q => q.parts.grass)), 4);
  assert.ok(GT.rivalAdvice(W).length >= 1 && GT.rivalLine(W));
  runTo(7);
  assert.equal(W.rivals.last.length, 5);
  assert.deepEqual(W.rivals.prev.slice().sort(), [1, 2, 3, 4, 5]);
  assert.equal(W.rivals.you.pts, W.rivals.last[0], 'a season is added to the year');
  runTo(27, 20);
  W.rivals.you.pts = 60;
  const money = GT.S.money;
  runTo(28);
  assert.equal(GT.S.book.cups.length, 1);
  assert.ok(GT.S.money > money - 3000);
  assert.ok(GT.S.news.some(n => /won the league/.test(n.text)));
  assert.equal(W.rivals.you.pts, 0, 'and a new year starts from nothing');
});

test('a match at home is played on the course by real people, and decides the points', () => {
  const W = club({ holes: 9, days: 2 });
  quiet(W);
  const day = GT.S.day + 3,
    r = GT.bookMatch(W, 2, true, day);
  assert.ok(r.ok, r.why);
  const M = r.match,
    rows = W.sheet.days[day].filter(q => /^Match with/.test(q.w));
  assert.equal(rows.length, Math.ceil(M.team.length / 2));
  assert.equal(new Set(W.sheet.days[day].filter(q => q.s !== 2).map(q => q.t)).size, W.sheet.days[day].filter(q => q.s !== 2).length, 'nobody shares a tee time');
  const guests = new Set();
  let twice = 0,
    past = null;
  GT.on('match', d => d.state === 'done' && (past = d.past));
  runTo(day);
  assert.ok(!W.rivals.match || W.rivals.match.state === 'live');
  while (GT.S.day === day) {
    GT.step();
    const ids = GT.golfers.map(g => g.memberId).filter(Boolean);
    if (new Set(ids).size < ids.length) twice++;
    for (const g of GT.golfers) if (g.team) guests.add(g.id);
  }
  assert.ok(past, 'there is a result by the end of the day');
  assert.equal(guests.size, M.team.length);
  assert.equal(twice, 0, 'nobody is on the course twice');
  assert.equal(past.us + past.them, past.pairs.length);
  assert.ok(past.text.length > 10 && past.says);
  assert.equal(W.rivals.clubs[1].score.reduce((a, v) => a + v, 0), 1);
  assert.equal(W.rivals.match, null);
});

test('a match away is worked out during the day, and the team stays away from the course', () => {
  const W = club({ holes: 3 });
  quiet(W);
  const r = GT.bookMatch(W, 4, false, 2);
  assert.ok(r.ok, r.why);
  assert.equal(GT.bookMatch(W, 1, false, 3).ok, false, 'one at a time');
  const team = r.match.team.slice();
  runTo(2, 12);
  assert.equal(W.rivals.match.state, 'live');
  assert.ok(!GT.golfers.some(g => team.includes(g.memberId)));
  runTo(2, 19);
  const past = W.rivals.past[0];
  assert.ok(past && !past.home && past.pairs.length === team.length);
  assert.equal(W.rivals.you.mp, past.us > past.them ? 3 : past.us < past.them ? 0 : 1);
  assert.equal(GT.matchDays(W).some(d => d < 7), false, 'one match a season counts');
});

test('teams can be changed within reason, and a club that is short of members is told so', () => {
  const W = club({ holes: 3 });
  assert.ok(GT.bookMatch(W, 1, false, 3).ok);
  assert.equal(GT.matchTeam(W, ['m1', 'm2', 'm3']).ok, false);
  assert.equal(GT.matchTeam(W, ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6']).ok, false);
  assert.ok(GT.matchTeam(W, ['m0', 'm1', 'm2', 'm3']).ok);
  assert.deepEqual(W.rivals.match.team, ['m0', 'm1', 'm2', 'm3']);
  // The team have left, and whoever joins goes again, so nobody can take their place.
  for (let h = 7; h <= 36; h++) {
    W.members.length = Math.min(2, W.members.length);
    runTo(h < 21 ? 2 : 3, h < 21 ? h : h - 15 + 0.02);
  }
  runTo(3, 21 - 0.1);
  assert.equal(W.rivals.match, null, 'the match is put off, and nothing breaks');
  assert.match(GT.matchWhyNot(W, 1, false), /four members/);
});

test('the owners write now and then, never more than one letter in three days', () => {
  const W = club({ members: 8 }),
    days = [];
  GT.on('letter', d => d.W === W && days.push(GT.S.day));
  runTo(24);
  assert.ok(days.length >= 2, `${days.length} letters`);
  for (let k = 1; k < days.length; k++) assert.ok(days[k] - days[k - 1] >= 3, days.join());
});

test('saves keep the neighbours, a match that is being played, and old saves get neighbours too', () => {
  const W = club({ holes: 9, days: 2 });
  quiet(W);
  assert.ok(GT.bookMatch(W, 2, true, 4).ok);
  runTo(4, 12);
  assert.equal(W.rivals.match.state, 'live');
  const text = JSON.stringify(GT.pack()),
    before = JSON.parse(JSON.stringify(W.rivals));
  load(GT.unpack(JSON.parse(text)));
  const R = GT.W.rivals;
  assert.deepEqual(R.clubs.map(c => [c.key, c.name, c.fee, c.pts, c.happy]), before.clubs.map(c => [c.key, c.name, c.fee, c.pts, c.happy]));
  assert.equal(R.match.pairs.length, before.match.pairs.length);
  runTo(5);
  assert.equal(GT.W.rivals.past.length, 1, 'the match was finished after loading');
  const old = JSON.parse(text);
  for (const s of old.sites) delete s.rivals;
  delete old.book.cups;
  load(GT.unpack(old));
  assert.equal(GT.W.rivals.clubs.length, 4);
  runTo(GT.S.day + 1);
});

test('nonsense in a save does no harm', () => {
  const W = club({ holes: 3 });
  assert.ok(GT.bookMatch(W, 2, false, 2).ok);
  runTo(2, 11);
  const good = JSON.stringify(GT.pack()),
    bad = [null, 7, 'x', [], {}, { a: 1 }, -5, 1e99, [null, 3], true],
    keys = Object.keys(JSON.parse(good).sites[0].rivals);
  let n = 0;
  for (const key of keys)
    for (const v of bad) {
      const o = JSON.parse(good),
        R = o.sites[0].rivals;
      R[key] = v;
      if (key === 'match') R.match = { ...JSON.parse(good).sites[0].rivals.match, pairs: v, k: n % 2 ? v : [{ t: 1, k: [99, 98, 97], s: 0 }] };
      if (key === 'clubs') R.clubs = JSON.parse(good).sites[0].rivals.clubs.map((c, k) => (k === n % 4 ? { ...c, look: v, lvl: v } : { ...c, work: v, hap: v, score: v }));
      o.book.cups = v;
      load(GT.unpack(o));
      for (let k = 0; k < 30; k++) GT.step();
      assert.equal(GT.rivalTable(GT.W).length, 5);
      assert.ok(GT.rivalLine(GT.W) && GT.W.rivals.clubs.every(c => c.fee >= 1 && Number.isFinite(c.lvl)));
      n++;
    }
  assert.ok(n > 100);
});

test('the owners can be asked for a game, and what they say keeps to the rules of the house', () => {
  club({ holes: 1, members: 0 });
  const L = GT.rivalsToPlay.flatMap(f => f());
  assert.equal(L.length, 4);
  for (const q of L) assert.ok(q.name && q.look && q.skill > 0 && Number.isFinite(q.hcp) && q.line);
  const words = fs.readFileSync(path.join(__dirname, '../js/rivals.js'), 'utf8').split('/* ---------- the owners')[1].match(/'(?:[^'\\]|\\.)*'/g);
  for (const w of words) assert.ok(!/[!—]|\p{Extended_Pictographic}/u.test(w), w);
});
