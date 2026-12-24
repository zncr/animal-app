/* Challenge courses: short games with land of their own, one thing to manage and a medal for how quickly it is done. They are played like
 * any other club, and whoever likes the place can keep it afterwards.
 *
 * S.chal = { key, over: 0 or the day it ended plus one, medal: 0 none, 1 bronze, 2 silver, 3 gold }
 * GT.settings.medals = { key: {m: best medal, d: fewest days} } follows the player to their other devices beside the saves. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    m = v => GT.money(v),
    open = W => GT.openHoles(W),
    marks = W => GT.courseMarks(W);
  const MEDALS = (GT.MEDALS = ['', 'Bronze', 'Silver', 'Gold']);

  /* ---------- a course that is there already ---------- */
  function course(S, W, n, o) {
    const purse = S.money;
    S.money = 1e9;
    // Whole fields, the nearest to the clubhouse first, until there is room.
    const P = GT.PLOTS,
      hut = W.builds.find(b => b.type === 'club'),
      far = L => L.reduce((a, p) => a + GT.dist(((p % P) + 0.5) * GT.PLOT, (((p / P) | 0) + 0.5) * GT.PLOT, hut.x, hut.y), 0) / L.length;
    for (const L of GT.fields(W).sort((a, b) => far(a) - far(b))) if (GT.landHave(W) < o.land) for (const p of L) W.own[p] = 1;
    for (let k = 0; k < n; k++) {
      const s = GT.goodSpot(W);
      if (!s || !GT.addHole(s.plan).ok) break;
    }
    const near = (type, h) => {
      for (let R = 3; R < 16; R++) for (let a = 0; a < 16; a++) {
        const x = Math.round(h.pin.x + Math.cos(a * 0.3927) * R), y = Math.round(h.pin.y + Math.sin(a * 0.3927) * R); // prettier-ignore
        if (!GT.canBuild(W, type, x, y, 0) && W.holes.every(q => q.line.every(p => GT.dist(p.x, p.y, x, y) > 3.2)) && GT.build(type, x, y, 0).ok) return;
      }
    };
    const L = W.holes;
    for (const [type, k] of o.builds || []) if (L[k]) near(type, L[k]);
    // Trees and flowers beside the holes, for a place somebody has been proud of.
    if (o.pretty) {
      const r = GT.rng(o.pretty);
      for (const h of L) for (const [k, p] of h.line.entries()) for (const side of [-1, 1]) {
        const q = h.line[k + 1] || h.line[k - 1], D = GT.dist(p.x, p.y, q.x, q.y) || 1, off = side * r.range(3.8, 6), x = Math.round(p.x - ((q.y - p.y) / D) * off), y = Math.round(p.y + ((q.x - p.x) / D) * off); // prettier-ignore
        if (r() > 0.55 || !GT.owned(W, x, y) || L.some(z => z.line.some(c => GT.dist(c.x, c.y, x, y) < 3.4))) continue;
        const i = GT.at(x, y);
        if (W.s[i] === GT.SURF.FLOOR || W.s[i] === GT.SURF.WATER || W.b[i]) continue;
        if (r() < 0.4) W.s[i] = GT.SURF.FLOWERS;
        else W.o[i] = r.pick(GT.BIOMES[W.biome].trees);
      }
    }
    if (o.grass !== undefined) for (let i = 0; i < W.g.length; i++) W.g[i] = Math.round(W.g[i] * o.grass);
    if (o.club) W.builds.find(b => b.type === 'club').lvl = o.club;
    for (let k = 0; k < (o.keepers || 0); k++) GT.hire('green');
    W.rep = o.rep;
    W.stars = o.stars || 1;
    S.money = purse;
    S.today = {};
    W.rev++;
    for (const h of L) GT.freshen(W, h);
    GT.rateCourse(W);
    W.fee = Math.max(1, Math.round(GT.feeFair(W)));
    GT.skipGoals(W);
    GT.undoClear();
  }
  // Profit of the last whole day from the club itself, without building, borrowing, gifts and sponsors.
  const NOT = { build: 1, land: 1, loan: 1, other: 1, perks: 1, prize: 1, event: 1 };
  const profit = d => (d ? Object.entries(d.cats).reduce((a, [k, v]) => a + (NOT[k] ? 0 : v), 0) : 0);
  const best = (S, W, f) => (W.daily || []).reduce((a, q) => Math.max(a, f(q)), 0);

  /* ---------- the challenges ---------- */
  // days: how many days a gold, a silver and a bronze medal allow. now: {have, need} so far. tip: what helps, on the first page.
  const LIST = (GT.CHALLENGES = [
    { key: 'open', name: 'Open for business', club: 'Hopeful Meadow', biome: 'park', seed: 4242, diff: 0, money: 90000, days: [4, 6, 10],
      line: 'A field, a shed and a good feeling. An easy one to start with.', goal: 'Send 150 golfers home happy', tip: 'More holes bring more people. Toilets, food and a greenkeeper keep them happy.',
      now: (S, W) => ({ have: Math.min(150, W.stats.happy || 0), need: 150 }) },
    { key: 'bank', name: 'The bank is at the door', club: 'Sinking Sands', biome: 'park', seed: 77, diff: 1, money: 6000, loan: 45000, days: [14, 19, 26],
      line: 'The last owner left nine holes, a jungle for grass and a very large bill.', goal: 'Pay back the whole loan', tip: 'The grass comes first, or nobody pays. Money goes back to the bank under Club, then Money.',
      set: (S, W) => course(S, W, 9, { land: 60, rep: 24, grass: 0.45, builds: [['toilet', 4]] }), now: S => ({ have: 45000 - S.loan, need: 45000, cash: true }) },
    { key: 'cliff', name: 'Nine on the cliff', club: 'Vertigo Bay', biome: 'links', seed: 3131, diff: 1, money: 90000, days: [6, 10, 16],
      line: 'Wind, sea and a long way down. The club wants nine holes worth the walk.', goal: 'Nine open holes with 6.8 marks on average', tip: 'Each hole’s page says what would lift its marks. Trees, flowers and bunkers all help.',
      now: (S, W) => { const n = open(W).length; return { have: n < 9 ? n : Math.min(6.8, Math.floor(marks(W).fun * 10) / 10), need: n < 9 ? 9 : 6.8, what: n < 9 ? 'holes' : 'marks' }; } },
    { key: 'green', name: 'The village green', club: 'Little Patch', biome: 'park', seed: 1905, diff: 1, money: 80000, days: [5, 9, 14], noLand: true,
      line: 'One small field between a church and a pond, and the council will not sell another inch.', goal: 'Make $2,200 of profit in one day', tip: 'Short holes fit best. Food, trolleys and a fair price bring in the rest.', cash: 2200,
      now: S => ({ have: Math.max(0, Math.min(2200, Math.round(S.ledger.reduce((a, d) => Math.max(a, profit(d)), 0)))), need: 2200, cash: true }) },
    { key: 'rush', name: 'Rush hour', club: 'Elbow Park', biome: 'park', seed: 606, diff: 1, money: 25000, days: [5, 9, 15],
      line: 'A magazine has called it the best course in the county. Everybody read it.', goal: 'Send 75 golfers home happy in one day', tip: 'Long lines and long waits spoil the day. Look at tee times, toilets and snack bars.',
      set: (S, W) => { course(S, W, 9, { land: 60, pretty: 3, rep: 62, stars: 2, keepers: 2, club: 1, builds: [['toilet', 4], ['snack', 5]] }); W.hype = 0.5; }, now: (S, W) => ({ have: Math.min(75, Math.max(W.tally ? W.tally.happy : 0, best(S, W, q => q.happy))), need: 75 }) },
    { key: 'bloom', name: 'Make the desert bloom', club: 'Dusty Bottom', biome: 'desert', seed: 88, diff: 1, money: 85000, days: [8, 12, 18],
      line: 'Sand, rocks and one cactus that has given up. A painter is coming, and expects something to paint.', goal: 'Six open holes with views of 6.5 out of 10', tip: 'Water, trees and flowers near the tees and greens lift the view most.',
      now: (S, W) => { const n = open(W).length; return { have: n < 6 ? n : Math.min(6.5, Math.floor(marks(W).beauty * 10) / 10), need: n < 6 ? 6 : 6.5, what: n < 6 ? 'holes' : 'views' }; } },
    { key: 'stars', name: 'Star struck', club: 'Gossip Hill', biome: 'mountain', seed: 1212, diff: 1, money: 30000, days: [8, 12, 20],
      line: 'Famous people like it up here, because nobody can find them. Each is fussy about something.', goal: 'Delight three famous visitors', tip: 'You hear who is coming, and what they want, two days ahead. See Club, then Famous visitors.',
      set: (S, W) => { course(S, W, 7, { land: 60, pretty: 8, rep: 50, stars: 2, keepers: 2, builds: [['toilet', 3], ['snack', 4]] }); S.flags['open.famous'] = 0; }, now: (S, W) => ({ have: Math.min(3, W.famous ? W.famous.log.filter(q => q[2] === 2).length : 0), need: 3 }) },
    { key: 'climb', name: 'No favours', club: 'Bootstrap', biome: 'mountain', seed: 909, diff: 2, money: 60000, days: [21, 28, 38], noLoan: true,
      line: 'Fussy golfers, high prices and a bank that laughed at you. For those who know what they are doing.', goal: 'Reach three stars without a loan', tip: 'The Club page says what the next star needs.',
      now: (S, W) => ({ have: Math.min(3, W.stars), need: 3 }) },
  ]);
  const of = key => LIST.find(q => q.key === key);
  // The one being played, or null. over: it has been decided.
  GT.chal = S => (S && S.chal && of(S.chal.key)) || null;
  const live = () => (GT.S && !GT.S.demo && GT.S.chal && !GT.S.chal.over ? of(GT.S.chal.key) : null);
  GT.chalLive = live;
  GT.goalText = q => (q.cash ? q.goal.replace('$2,200', m(q.cash)) : q.goal);
  const best3 = key => (GT.settings && GT.settings.medals && GT.settings.medals[key]) || null;
  GT.medalOf = key => (best3(key) || { m: 0 }).m;
  // Which medal somebody would get for finishing on this day of it.
  const medalFor = (q, d) => (d <= q.days[0] ? 3 : d <= q.days[1] ? 2 : d <= q.days[2] ? 1 : 0);
  const today = () => GT.S.day + 1;
  // How it stands: {q, have, need, cash, what, day, left: days until the bronze has gone, next: medal still to be had, until: its last day}
  GT.chalNow = function () {
    const S = GT.S,
      q = GT.chal(S);
    if (!q) return null;
    const d = S.chal.over || today(),
      k = medalFor(q, d);
    return Object.assign({ q, day: d, left: q.days[2] - d, next: k, until: k ? q.days[3 - k] : 0, over: S.chal.over, medal: S.chal.medal }, q.now(S, S.sites[0]));
  };
  // So far, in a few words.
  GT.chalSays = function (N) {
    const f = v => (N.cash ? m(v) : GT.commas(v));
    return N.what === 'holes' ? `${N.have} of ${N.need} holes` : N.what ? `${N.what === 'views' ? 'Views' : 'Marks'} ${N.have.toFixed(1)} of ${N.need}` : `${f(N.have)} of ${f(N.need)}`;
  };

  GT.startChallenge = function (key, o) {
    const q = of(key),
      keep = GT.R;
    if (!q) return null;
    let S;
    GT.R = GT.rng(q.seed * 7 + 5); // the same course for everybody
    try {
      S = GT.newGame(Object.assign({ name: q.club, biome: q.biome, seed: q.seed, diff: q.diff, mode: 'career' }, o));
      S.chal = { key, over: 0, medal: 0 };
      S.money = q.money;
      S.loan = q.loan || 0;
      if (q.set) q.set(S, GT.W);
      if (GT.free()) S.mode = 'career';
    } finally {
      GT.R = keep;
    }
    GT.emit('money');
    return S;
  };

  /* ---------- what is not allowed ---------- */
  const plotFree = GT.plotFree,
    buyPlot = GT.buyPlot,
    borrow = GT.borrow,
    takeAway = GT.takeAway,
    lotWhyNot = GT.lotWhyNot,
    nextLot = GT.nextLot;
  const rule = k => !!(live() && live()[k]);
  GT.plotFree = (W, p) => !rule('noLand') && plotFree(W, p);
  GT.buyPlot = p => (rule('noLand') ? { ok: false, why: 'The council will not sell any more.' } : buyPlot(p));
  GT.borrow = n => (rule('noLoan') ? { ok: false, why: 'No loans in this challenge.' } : borrow(n));
  GT.takeAway = (S, ms) => (S.chal && !S.chal.over ? null : takeAway(S, ms)); // no earning while nobody is playing
  GT.lotWhyNot = (W, q) => (live() ? 'Finish the challenge first.' : lotWhyNot(W, q));
  GT.nextLot = W => (live() ? null : nextLot(W));

  /* ---------- winning and losing ---------- */
  function end(medal) {
    const S = GT.S,
      q = of(S.chal.key);
    S.chal.over = today();
    S.chal.medal = medal;
    if (medal && GT.settings) {
      const M = tidy(GT.settings.medals),
        was = M[q.key];
      M[q.key] = { m: Math.max(medal, was ? was.m : 0), d: Math.min(today(), was ? was.d : 999) };
      GT.settings.medals = M;
      if (GT.saveSettings) GT.saveSettings();
      if (GT.saves && GT.saves.note) GT.saves.note('medals');
    }
    GT.tell(medal ? `${q.name}: done in ${GT.plural(today(), 'day')}. ${MEDALS[medal]} medal!` : `${q.name}: the time is up.`, medal ? 'good' : 'bad');
    GT.emit('challenge', { q, medal, day: S.chal.over });
  }
  const check = () => {
    const q = live();
    if (!q) return;
    const N = q.now(GT.S, GT.S.sites[0]);
    if (N.have >= N.need && !(N.what === 'holes')) return end(medalFor(q, today()));
    if (today() > q.days[2]) end(0);
  };
  let beat = 0;
  GT.systems.push({
    name: 'challenge',
    reset() {
      beat = 0;
    },
    step(dt) {
      if ((beat += dt) < 1) return;
      beat = 0;
      check();
    },
  });
  // The famous come more often here, and with less warning.
  GT.quickFame = () => !!(live() && live().key === 'stars');

  /* ---------- the medals ---------- */
  function tidy(o) {
    const out = {};
    if (o && typeof o === 'object') for (const q of LIST) {
      const v = o[q.key];
      if (v && [1, 2, 3].includes(v.m)) out[q.key] = { m: v.m, d: Number.isInteger(v.d) && v.d > 0 ? Math.min(v.d, 999) : 999 };
    }
    return out;
  }
  GT.goodMedals = tidy;
  GT.notes = GT.notes || {};
  GT.notes.medals = {
    get: () => { const M = tidy(GT.settings.medals); return Object.keys(M).length ? M : null; }, // prettier-ignore
    join(theirs) {
      const was = tidy(GT.settings.medals),
        them = tidy(theirs),
        out = {};
      for (const q of LIST) {
        const a = was[q.key], b = them[q.key]; // prettier-ignore
        if (a || b) out[q.key] = { m: Math.max(a ? a.m : 0, b ? b.m : 0), d: Math.min(a ? a.d : 999, b ? b.d : 999) };
      }
      if (JSON.stringify(out) === JSON.stringify(was)) return false;
      GT.settings.medals = out;
      if (GT.saveSettings) GT.saveSettings();
      return true;
    },
  };
  GT.goodChal = c => (c && typeof c === 'object' && typeof c.key === 'string' && of(c.key) ? { key: c.key, over: Number.isInteger(c.over) && c.over > 0 ? c.over : 0, medal: [1, 2, 3].includes(c.medal) ? c.medal : 0 } : undefined);

  /* ---------- advice (next.js) ---------- */
  // kit: the ways of doing something that next.js has.
  GT.chalSteps = function (W, kit, add) {
    const q = live(),
      S = GT.S;
    if (!q || W !== S.sites[0]) return;
    const N = GT.chalNow(),
      why = `${GT.goalText(q)}. ${GT.chalSays(N)} so far.`,
      n = open(W).length;
    if (q.key === 'bank' && S.loan && S.day > 1) {
      const spare = S.money - Math.max(3000, GT.dayCosts(W).all * 2),
        sum = Math.min(S.loan, Math.floor(spare / 1000) * 1000);
      if (sum >= Math.min(S.loan, 3000)) add({ key: 'repay', text: `Pay back ${m(sum)}`, why: `${why} You can spare it, and it costs interest every day.`, button: 'Pay it back', go: () => GT.repay(sum) }, 80);
    }
    if ((q.key === 'cliff' || q.key === 'bloom') && N.what === 'holes') add(kit.buildHole(W, why, N.need), 91);
    if ((q.key === 'cliff' && N.what === 'marks') || (q.key === 'bloom' && N.what === 'views')) {
      const by = q.key === 'cliff' ? 'fun' : 'beauty',
        h = open(W).filter(z => z.rate).sort((a, b) => a.rate[by] - b.rate[by])[0];
      const no = h && h.rate.notes.find(z => z[0] === 'bad');
      if (h) add(Object.assign({ key: 'lift', text: `Lift hole ${W.holes.indexOf(h) + 1}`, why: `${why} This one is the lowest, with ${h.rate[by].toFixed(1)}. ${by === 'fun' && no ? no[1] : 'Trees, flowers and water close to it all help.'}` }, kit.seeHole(W, h)), 93);
    }
    if (q.key === 'green' && n < 9) add(kit.buildHole(W, why), 90);
  };
})();
