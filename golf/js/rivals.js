/* The neighbours. Four other clubs lie near every course you own, each with an owner, colours, prices and a life of its own: they build,
 * hold fetes, have good weeks and bad ones. Some people compare them with you before they set out. Together the five clubs have a
 * league: every season they are compared on a few things, after four seasons there is a cup, and now and then two of them play a match.
 * Everybody means well. Nothing here can close a club, yours or theirs.
 *
 * W.rivals = { clubs: [four], you: {happy, today, mp, pts}, prev: places after last season, last: points taken last season, match, past, ... }
 * In every list of five, number 0 is the player and 1 to 4 are the clubs. The words the owners use are in OWNERS at the end. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    lerp = GT.lerp,
    m = v => GT.money(v),
    count = n => Math.round(n).toLocaleString('en-US');
  const HAPPY = 62, // the mood at which a face starts to smile, as in GT.face
    TEAM = [4, 6], // fewest and most in a team
    POST = 3; // days between one letter and the next
  const daily = (W, what, day) => GT.rng(GT.hash(`${GT.S.id}.${W.id}.${what}.${day === undefined ? GT.S.day : day}`)); // the same day always goes the same way

  /* ---------- how good a club is ---------- */
  // Everything about a neighbour follows from one number, lvl: 0 is a field with three holes and 1 a grand club with five stars.
  // happy: how many people go home happy in an ordinary week. best: marks for the best nine holes added up. The columns are what a
  // careful player reaches after about 0, 3, 6, 10, 18 and 28 weeks.
  const LADDER = {
    happy: [90, 190, 310, 470, 720, 1000],
    best: [15, 28, 40, 49, 55, 59],
    grass: [0.72, 0.79, 0.83, 0.86, 0.89, 0.91],
    holes: [3, 5, 8, 10, 14, 18],
    rep: [24, 44, 58, 68, 75, 84],
  };
  const at = (key, v) => {
    const L = LADDER[key],
      k = clamp(v, 0, 1) * (L.length - 1),
      i = Math.min(L.length - 2, Math.floor(k));
    return lerp(L[i], L[i + 1], k - i);
  };
  const starsAt = v => (v < 0.22 ? 1 : v < 0.5 ? 2 : v < 0.75 ? 3 : v < 0.93 ? 4 : 5);
  const MINE = [0.08, 0.32, 0.58, 0.8, 0.95]; // about where a player with one to five stars stands on the same ladder
  // Where each of the four starts, and how far it can go. The first is there to be passed in a few weeks, the last not for a long time.
  const PLACES = [
    { role: 'low', from: 0.21, to: 0.62 },
    { role: 'mid', from: 0.35, to: 0.7 },
    { role: 'mid', from: 0.49, to: 0.85 },
    { role: 'top', from: 0.69, to: 0.98 },
  ];
  const PACE = [1.3, 1, 0.7]; // on Hard the neighbours have a hard time too

  const of = c => OWNERS[c.key];
  const hapOf = c => of(c).haps[c.hap] || HAPS[c.hap] || HAPS.quiet;
  const grassOf = c => clamp(at('grass', c.lvl) + (of(c).grass || 0) + c.dg + (hapOf(c).g || 0), 0.4, 0.98);
  const bestOf = c => clamp(at('best', c.lvl) + (of(c).best || 0), 5, 88);
  const theirs = c => ({ happy: c.happy, grass: Math.round(grassOf(c) * 100), best: Math.round(bestOf(c)) });

  /* ---------- a new neighbourhood ---------- */
  function makeClubs(W) {
    const S = GT.S,
      r = GT.rng(GT.hash(`${S.id}.${W.id}.${W.seed}.rivals`)),
      used = new Set(S.sites.flatMap(s => (s !== W && s.rivals ? s.rivals.clubs.map(c => c.key) : []))),
      names = new Set(S.sites.map(s => s.name).concat(S.name)),
      out = [];
    for (const P of PLACES) {
      const all = Object.keys(OWNERS).filter(k => OWNERS[k].role === P.role && !out.some(c => c.key === k)),
        fresh = all.filter(k => !used.has(k)),
        key = r.pick(fresh.length ? fresh : all),
        O = OWNERS[key],
        last = r.pick(GT.LAST),
        first = r.pick(GT.FIRST);
      let second = r.pick(GT.FIRST);
      while (second === first) second = r.pick(GT.FIRST);
      out.push({
        key,
        name: r.pick(O.clubs.filter(n => !names.has(n))) || O.clubs[0],
        a: O.colours[0],
        b: O.colours[1],
        badge: O.badge,
        who: O.who(first, last, second),
        look: Object.assign(GT.randomLook(r), O.look),
        look2: O.look2 ? Object.assign(GT.randomLook(r), O.look2) : null,
        lvl: P.from + r.range(-0.02, 0.02),
        top: P.to,
        rep: 0,
        fee: 0,
        holes: 0,
        stars: 0,
        hap: 'quiet',
        dh: 1, // how good a season it is for visitors, and for the grass
        dg: 0,
        cut: 1, // what they do to a fair price
        work: null,
        happy: 0,
        today: 0,
        full: 0.5,
        pts: 0,
        mp: null, // points from a match this season, null if they have not played
        score: [0, 0, 0], // matches with the player: the player's wins, theirs, halved
        ours: false, // is their trophy in the player's cabinet?
      });
    }
    // Clubs the player has sold (career.js) are among them, each in the place it is good enough for, run by whoever lives there now.
    const free = PLACES.map((_, i) => i);
    for (const o of S.old || []) {
      if (!free.length) break;
      const i = free.sort((x, y) => Math.abs(PLACES[x].from - o.lvl) - Math.abs(PLACES[y].from - o.lvl))[0],
        c = out[i];
      free.splice(0, 1);
      Object.assign(c, { name: o.name, a: o.a, b: o.b, badge: o.badge, lvl: o.lvl, top: Math.max(c.top, Math.min(1, o.lvl + 0.12)), old: true });
    }
    return out;
  }
  // The neighbours of a course. They have been there all along, so in a club that has been going for a while they are further on.
  GT.rivals = function (W) {
    if (W.rivals) return W.rivals;
    const kin = GT.kinRivals && GT.kinRivals(W), // a second course in the same country has the same neighbours (lands.js)
      S = GT.S,
      R = (W.rivals = {
        clubs: kin || makeClubs(W),
        you: { happy: 0, today: 0, per: 0, mp: null, pts: 0, stat: null },
        prev: null,
        last: null,
        first: S.day, // the league counts from here
        match: null,
        past: [],
        post: [],
        wrote: S.day - 1,
        met: false,
        asked: S.day,
        sorry: -99,
        few: -99,
        letters: [],
        log: [],
      }),
      weeks = clamp(Math.floor((S.day - (W.made || 0)) / GT.WEEK), 0, 80);
    if (kin) {
      newDay(W, R);
      return R;
    }
    for (const c of R.clubs) {
      c.holes = Math.floor(at('holes', c.lvl));
      c.stars = starsAt(c.lvl);
      c.rep = at('rep', c.lvl) + (of(c).rep || 0);
    }
    for (let k = weeks; k >= 0; k--) newSeason(W, R, S.day - k * GT.WEEK, true);
    R.log = [];
    newDay(W, R);
    return R;
  };

  /* ---------- their weeks ---------- */
  // What may happen to any of them. w: how often. h: how many times as many people go home happy. g: grass. fee, rep: price and name.
  const HAPS = {
    quiet: { w: 8, text: '' },
    offer: { w: 2, fee: 0.75, h: 1.05, text: 'A quarter off green fees this week.' },
    fete: { w: 1.5, h: 1.18, text: 'A village fete on the practice ground. The marrows are enormous.' },
    fungus: { w: 1.2, g: -0.09, text: 'Fungus on four of the greens.' },
    wedding: { w: 1.2, h: 0.86, text: 'A wedding at the weekend, so half the course is roped off.' },
    mower: { w: 1.2, g: 0.04, text: 'A new mower, and everybody wants a go on it.' },
    screen: { w: 0.8, h: 1.2, rep: 2, text: 'Somebody from the television has come and is pointing at things.' },
    pipe: { w: 1.2, g: -0.05, h: 0.93, text: 'A burst pipe. The practice green is a pond.' },
    cup: { w: 1.5, h: 1.15, text: 'They are holding a cup of their own this week.' },
    cook: { w: 1.2, h: 0.9, text: 'The cook is away, and people are being brave.' },
    record: { w: 1, rep: 1.5, h: 1.04, text: 'Somebody has broken the course record and mentions it often.' },
  };
  const WORKS = ['a bigger clubhouse', 'a driving range', 'a halfway house', 'a row of benches with a view', 'a pond, on purpose', 'a practice green shaped like a bean', 'three hundred trees', 'new bunkers to replace the old bunkers'];
  const log = (R, i, text) => {
    R.log.unshift({ day: GT.S.day, i, text });
    if (R.log.length > 8) R.log.length = 8;
  };
  // What a fair hole costs there, by the same sum as GT.feeFair uses for the player's.
  const STAR_WORTH = [1, 1.12, 1.32, 1.55, 1.75];
  const worthOf = c =>
    (2.6 + 1.2 * (bestOf(c) / Math.min(9, c.holes))) * (0.62 + 0.42 * grassOf(c)) * STAR_WORTH[c.stars - 1] * (0.9 + c.rep / 400) * GT.DIFFS[GT.S.diff].pay;

  // Monday morning: what sort of week it will be, how the building work is getting on, and what a hole costs.
  function newSeason(W, R, day, quiet) {
    const r = daily(W, 'season', day),
      mine = MINE[W.stars - 1];
    R.clubs.forEach((c, k) => {
      const O = of(c),
        all = { ...HAPS, ...O.haps };
      let roll = r() * Object.values(all).reduce((a, q) => a + (q.w || 1), 0);
      c.hap = Object.keys(all).find(key => (roll -= all[key].w || 1) <= 0) || 'quiet';
      c.dh = clamp(1 + r.normal() * 0.08 * (O.wild || 1), 0.75, 1.3);
      c.dg = clamp(r.normal() * 0.02 * (O.wild || 1), -0.06, 0.05);
      c.cut = (O.fee || 1) * (1 + r.range(-1, 1) * (O.moody || 0.05));
      // They grow by what they build. The further from their best, the quicker; and they take their time when the player is far behind.
      if (!c.work) {
        const weeks = r.int(1, 3),
          gap = mine - c.lvl,
          pace = PACE[GT.S.diff] * (gap > 0 ? 1 + gap : Math.max(0.45, 1 + gap)),
          by = Math.max(0, c.top - c.lvl) * (1 - Math.exp(-0.075 * pace * weeks)),
          more = Math.floor(at('holes', c.lvl + by)) - c.holes;
        c.work = { left: weeks, by, holes: Math.max(0, more), what: more > 0 ? '' : r.pick(WORKS) };
      } else if (--c.work.left <= 0) {
        const q = c.work,
          was = c.stars;
        c.lvl = Math.min(1, c.lvl + q.by);
        c.holes = Math.min(18, c.holes + q.holes);
        c.stars = Math.max(was, starsAt(c.lvl));
        c.work = null;
        if (!quiet) {
          log(R, k + 1, q.holes ? `${c.name} has opened ${q.holes === 1 ? 'a new hole' : GT.plural(q.holes, 'new hole')}. That makes ${c.holes}.` : `${c.name} has finished ${q.what}.`);
          // Tapping this shows the new hole, on the big map.
          if (q.holes && GT.hasRegion && GT.hasRegion(W)) GT.tell(`${c.name} has opened ${q.holes === 1 ? 'a new hole' : GT.plural(q.holes, 'new hole')}. Tap to have a look.`, 'rival', { place: 'c' + k });
          if (c.stars > was) log(R, k + 1, `${c.name} has earned a star and now has ${c.stars}.`);
        }
      }
      c.rep = clamp(lerp(c.rep, at('rep', c.lvl) + (O.rep || 0), 0.35) + (hapOf(c).rep || 0), 0, 100);
      c.fee = Math.max(1, Math.round(worthOf(c) * c.cut * (hapOf(c).fee || 1)));
    });
  }
  // How many people will go home happy from each of them today. The same weather and the same day of the week as at the player's.
  function newDay(W, R) {
    const r = daily(W, 'day'),
      pull = GT.dayPull ? GT.dayPull(W, GT.S.day) : 1,
      crowd = GT.DIFFS[GT.S.diff].crowd;
    for (const c of R.clubs) {
      const many = (at('happy', c.lvl) / GT.WEEK) * (of(c).happy || 1) * c.dh * (hapOf(c).h || 1) * pull * crowd * (1 - edge(W, c).all) * (1 + r.normal() * 0.06);
      c.today = Math.max(0, Math.round(many));
      c.full = clamp(c.today / 0.6 / (c.holes * 14 + 10), 0.03, 1);
    }
  }
  // As the day goes on they get closer to that number.
  const sofar = c => c.happy + Math.round(c.today * clamp((GT.S.tod - 8) / 12, 0, 1));

  /* ---------- people compare ---------- */
  // How many more or fewer come to the player because of one of them: q for what people say about the two, p for what a hole costs.
  const SAY = 0.0006,
    COST = 0.03,
    MOST = 0.08;
  function edge(W, c) {
    const q = clamp((W.rep - c.rep) * SAY, -0.03, 0.03),
      p = clamp(Math.log(c.fee / Math.max(1, W.fee)) * COST, -0.03, 0.03);
    return { q, p, all: q + p };
  }
  // For the list of reasons in club.js: {by, up, down}. The sentence is the strongest true one on the side that wins.
  GT.rivalPull = function (W) {
    const R = W.rivals;
    if (!R) return null;
    const L = R.clubs.map(c => ({ c, ...edge(W, c) })),
      by = clamp(L.reduce((a, q) => a + q.all, 0), -MOST, MOST),
      up = by >= 0;
    let top = null;
    for (const q of L)
      for (const k of ['q', 'p']) {
        const v = up ? q[k] : -q[k];
        if (v > 0.001 && (!top || v > top.v) && (k === 'p' || Math.abs(W.rep - q.c.rep) >= 2)) top = { v, k, c: q.c };
      }
    if (!top) return { by: 1 + by, up: '', down: '' };
    const n = top.c.name,
      fee = m(top.c.fee);
    return top.k === 'q'
      ? { by: 1 + by, up: `People say you are better than ${n}.`, down: `People say ${n} is better, and some go there instead.` }
      : { by: 1 + by, up: `A hole at ${n} costs ${fee}, so you are cheaper.`, down: `${n} is cheaper this week, at ${fee} a hole.` };
  };

  /* ---------- the league ---------- */
  GT.LEAGUE = [
    { key: 'happy', name: 'Happy visitors' },
    { key: 'grass', name: 'Grass' },
    { key: 'best', name: 'Best nine holes' },
  ];
  const PTS = 4, // for the best of the five; each place further down is worth one less
    WIN = 3,
    DRAW = 1,
    PRIZE = [2500, 1200, 600];
  GT.LEAGUE_WIN = WIN;
  GT.LEAGUE_PRIZE = PRIZE;
  function mine(W) {
    const you = W.rivals.you,
      happy = you.happy + you.today;
    if (W !== GT.W && you.stat) return { happy, grass: you.stat.grass, best: you.stat.best }; // the manager keeps things as they were
    const L = GT.openHoles(W),
      best = L.map(h => (h.rate ? h.rate.fun : 0)).sort((a, b) => b - a).slice(0, 9);
    return { happy, grass: L.length && GT.courseCondition ? Math.round(GT.courseCondition(W) * 100) : 0, best: Math.round(best.reduce((a, v) => a + v, 0)) };
  }
  // The five clubs as they stand: [{i, name, stat, parts, season, year, place, was}], best first.
  GT.rivalTable = function (W, done) {
    const R = GT.rivals(W),
      rows = [{ i: 0, name: W.name, look: GT.clubLook(), stat: mine(W), mp: R.you.mp, pts: R.you.pts }].concat(
        R.clubs.map((c, k) => ({ i: k + 1, name: c.name, look: c, stat: { ...theirs(c), happy: done ? c.happy : sofar(c) }, mp: c.mp, pts: c.pts })),
      );
    for (const q of rows) {
      q.parts = { match: q.mp || 0 };
      for (const { key } of GT.LEAGUE) q.parts[key] = q.stat[key] > 0 ? PTS - rows.filter(o => o.stat[key] > q.stat[key]).length : 0;
      q.season = Object.values(q.parts).reduce((a, v) => a + v, 0);
      q.year = q.pts + q.season;
      q.was = R.prev ? R.prev[q.i] : null;
    }
    rows.sort((a, b) => b.year - a.year || b.season - a.season || b.stat.happy - a.stat.happy || a.i - b.i);
    rows.forEach((q, k) => (q.place = k + 1));
    return rows;
  };
  const placeWord = n => ['', 'first', 'second', 'third', 'fourth', 'last'][n];
  GT.placeWord = placeWord;
  // The player beside the others, thing by thing: {key, name, mine, best, who, place, pts, next, gap}. next is the club just above.
  GT.rivalCompare = function (W) {
    const rows = GT.rivalTable(W),
      me = rows.find(q => !q.i);
    return GT.LEAGUE.map(({ key, name }) => {
      const L = rows.slice().sort((a, b) => b.stat[key] - a.stat[key]),
        above = L.filter(q => q.stat[key] > me.stat[key]),
        next = above[above.length - 1] || null;
      return { key, name, mine: me.stat[key], best: L[0].stat[key], who: L[0].i ? L[0].name : '', pts: me.parts[key], next: next && next.name, gap: next ? next.stat[key] - me.stat[key] + 1 : 0 };
    });
  };
  // What would gain the most points, in plain words, best first.
  GT.rivalAdvice = function (W) {
    const R = GT.rivals(W),
      n = GT.openHoles(W).length,
      out = [],
      M = R.match,
      thisWeek = d => Math.floor(d / GT.WEEK) === Math.floor(GT.S.day / GT.WEEK);
    if (!n) return ['Open a hole. The league cannot give points to a field.'];
    if (M && M.state !== 'asked' && thisWeek(M.day)) out.push(`Beat ${R.clubs[M.i - 1].name} in the match. A win is worth ${WIN} points.`);
    else if (!M && R.you.mp === null && W.members.length >= TEAM[0] && matchDays(W).some(thisWeek)) out.push(`Play a match. A win is worth ${WIN} points, and you have not played one this season.`);
    const HARD = { happy: 1 / 60, grass: 1 / 5, best: 1 / 6 };
    const near = GT.rivalCompare(W)
      .filter(q => q.next)
      .sort((a, b) => a.gap * HARD[a.key] - b.gap * HARD[b.key])[0];
    if (near) {
      const pass = `would pass ${near.next}, which is worth a point`;
      if (near.key === 'happy') out.push(`Send ${count(near.gap)} more people home happy. That ${pass}.`);
      if (near.key === 'grass') out.push(`Bring the grass up by ${near.gap}%. That ${pass}.`);
      if (near.key === 'best')
        out.push(n < 9 ? `Open another hole. Nine count and you have ${n}. Another ${GT.plural(near.gap, 'mark')} ${pass}.` : `Make a hole better. Another ${GT.plural(near.gap, 'mark')} on your best nine ${pass}.`);
    } else out.push('Keep it up. You lead in all three.');
    return out;
  };
  // One line for the page about the club.
  GT.rivalLine = function (W) {
    const R = GT.rivals(W),
      M = R.match;
    if (M && M.state === 'asked') return `${R.clubs[M.i - 1].name} would like a match.`;
    if (M && M.state === 'live') return `The match with ${R.clubs[M.i - 1].name} is being played today.`;
    const rows = GT.rivalTable(W),
      me = rows.find(q => !q.i),
      by = me.place === 1 ? me.year - rows[1].year : rows[0].year - me.year,
      pts = by ? ` by ${GT.plural(by, 'point')}` : ', just';
    return me.place === 1 ? `You lead the league${pts}.` : `You are ${placeWord(me.place)} in the league. ${rows[0].name} leads${pts}.`;
  };

  // Sunday night: count the points, and after the fourth season give somebody the cup.
  function closeSeason(W, R, day) {
    const rows = GT.rivalTable(W, true),
      all = [R.you, ...R.clubs],
      old = R.prev;
    for (const q of rows) all[q.i].pts = q.year;
    R.prev = [0, 1, 2, 3, 4].map(i => rows.find(q => q.i === i).place);
    R.last = [0, 1, 2, 3, 4].map(i => rows.find(q => q.i === i).season);
    const me = R.prev[0];
    if (day % GT.YEAR === GT.YEAR - 1) closeYear(W, R, rows, day);
    else if (old && GT.openHoles(W).length) {
      // The one just behind, or just in front, has something to say about it.
      const below = R.clubs.map((c, k) => k + 1).filter(i => old[i] < old[0] && R.prev[i] > me).sort((a, b) => R.prev[a] - R.prev[b]),
        above = R.clubs.map((c, k) => k + 1).filter(i => old[i] > old[0] && R.prev[i] < me).sort((a, b) => R.prev[b] - R.prev[a]);
      if (below.length) write(R, below[0], 'passed');
      else if (above.length) write(R, above[0], 'passes');
    }
    for (const q of all) {
      q.happy = 0;
      q.mp = null;
    }
  }
  function closeYear(W, R, rows, day) {
    const S = GT.S,
      year = GT.year(day),
      me = rows.find(q => !q.i),
      top = rows[0],
      sum = GT.free() ? 0 : PRIZE[me.place - 1] || 0,
      where = W === GT.W ? '' : ` at ${W.name}`;
    if (sum) GT.earn(sum, 'other');
    if (me.place === 1) {
      S.book.cups = [{ year, at: W.name, pts: top.year }].concat(S.book.cups || []);
      if (GT.isOpen('rivals')) GT.tell(`You have won the league${where} for year ${year}, with ${GT.plural(top.year, 'point')}. The cup is yours${sum ? `, and so is ${m(sum)}` : ''}.`, 'good');
      write(R, rows[1].i, 'champ');
      GT.emit('leagueCup', { W, year, rows });
    } else {
      if (GT.isOpen('rivals')) GT.tell(`${top.name} wins the league${where} for year ${year}, with ${GT.plural(top.year, 'point')}. You came ${placeWord(me.place)}${sum ? ` and get ${m(sum)}` : ''}.`, 'info');
      write(R, top.i, 'mine');
    }
    for (const q of [R.you, ...R.clubs]) q.pts = 0;
  }

  /* ---------- letters ---------- */
  const say = (c, key, v) => {
    const L = of(c).says[key] || '';
    return L.replace(/\{(\w+)\}/g, (_, k) => (v && v[k] !== undefined ? v[k] : ''));
  };
  GT.rivalSays = (c, key) => say(c, key);
  // Something happened that an owner would write about. It goes out when the last letter is a few days old, or not at all.
  const write = (R, i, key, days) => {
    R.post = R.post.filter(q => q.key !== key);
    R.post.push({ i, key, until: GT.S.day + (days || 4) });
  };
  const ORDER = ['champ', 'mine', 'star', 'passed', 'passes', 'greens'];
  function deliver(W, R) {
    const S = GT.S;
    if (S.demo || !GT.openHoles(W).length) return;
    R.post = R.post.filter(q => q.until >= S.day);
    if (S.day - R.wrote < (R.met ? POST : 2)) return;
    if (!R.met) {
      // The first to say hello is the club nearest to the player in the table, which is also the first one to pass.
      R.met = true;
      return send(W, R, 1, say(R.clubs[0], 'hello'), 'The other clubs are under Events.');
    }
    const q = R.post.filter(p => p.key !== 'greens' || GT.courseCondition(W) < 0.7).sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))[0];
    if (!q) return ask(W, R);
    R.post = R.post.filter(p => p !== q);
    send(W, R, q.i, say(R.clubs[q.i - 1], q.key));
  }
  function send(W, R, i, text, more) {
    if (!GT.isOpen('rivals')) return;
    const c = R.clubs[i - 1];
    R.wrote = GT.S.day;
    R.letters.unshift({ day: GT.S.day, i, text });
    if (R.letters.length > 6) R.letters.length = 6;
    GT.tell(`${c.who}, ${c.name}: “${text}”${more ? ' ' + more : ''}`, 'info');
    GT.emit('letter', { W, i, text });
  }
  GT.on('star', d => {
    const R = d.W.rivals;
    if (R) write(R, daily(d.W, 'star').int(1, 4), 'star');
  });

  /* ---------- the people who play for them ---------- */
  // The owner, sometimes two of them, and the same few members every time.
  GT.rivalSquad = function (W, i) {
    const c = GT.rivals(W).clubs[i - 1],
      O = of(c),
      r = GT.rng(GT.hash(`${GT.S.id}.${W.id}.${c.key}.squad`)),
      two = c.look2 && c.who.match(/^(\S+) and (\S+) (.+)$/),
      out = [],
      put = (name, look, skill, owner) => out.push({ name, look, skill: clamp(skill, 0.05, 0.9), reach: GT.reachOf(clamp(skill, 0.05, 0.9)), owner: !!owner });
    put(two ? `${two[1]} ${two[3]}` : c.who, c.look, O.skill, true);
    if (two) put(`${two[2]} ${two[3]}`, c.look2, O.skill + 0.05, true);
    const seen = new Set(out.map(q => q.name));
    while (out.length < TEAM[1]) {
      const name = GT.personName(r),
        look = GT.randomLook(r),
        skill = 0.3 + c.lvl * 0.12 + r.normal() * 0.14;
      if (seen.has(name)) continue;
      seen.add(name);
      put(name, Object.assign(look, { shirt: c.a, pattern: 0 }), skill); // in the colours of their club
    }
    return out.map(q => ({ ...q, hcp: GT.hcpOf(q.skill) }));
  };
  // For anybody who wants to play an owner (play.js and its friends).
  (GT.rivalsToPlay = GT.rivalsToPlay || []).push(() =>
    GT.S && GT.W
      ? GT.rivals(GT.W).clubs.map((c, k) => {
          const q = GT.rivalSquad(GT.W, k + 1)[0];
          return { name: q.name, look: q.look, skill: q.skill, hcp: q.hcp, line: say(c, 'play') };
        })
      : [],
  );

  /* ---------- arranging a match ---------- */
  /* R.match = { i: club, home, day, state: 'asked', 'booked' or 'live', until, team: [ids of members],
   *   k: holes for each group [{t: tee time, k: [ids], s: 0 to come, 1 out, 2 in}], par: for a match away, the holes on paper,
   *   pairs: [{a: member id, an, ah, b, bh, g: group, give: strokes per hole (below nothing: to b), got: [[a, b]], end}] } */
  const label = c => `Match with ${c.name}`;
  const snowed = (W, d) => W.biome === 'mountain' && GT.season(d) === 3;
  const busyDay = (W, d) => !!(GT.partyOn && GT.partyOn(W, d)) || !!W.event && W.event.state !== 'done' && d >= W.event.day && d < W.event.day + (W.event.days || 1);
  // Days on which a match could be played. One match a season counts, so that is how many there are.
  function matchDays(W) {
    const R = GT.rivals(W),
      S = GT.S,
      L = [];
    for (let d = S.day + 2; d <= S.day + 8; d++) {
      const now = Math.floor(d / GT.WEEK) === Math.floor(S.day / GT.WEEK);
      if ((now && R.you.mp !== null) || snowed(W, d) || busyDay(W, d)) continue;
      L.push(d);
    }
    return L;
  }
  GT.matchDays = matchDays;
  GT.matchWhyNot = function (W, i, home) {
    const R = GT.rivals(W),
      n = W.members.length;
    if (R.match) return R.match.state === 'asked' ? `${R.clubs[R.match.i - 1].name} is waiting for an answer.` : 'One match at a time.';
    if (n < TEAM[0]) return W.stars < 2 && !GT.free() ? 'A team needs four members, and members come with your second star.' : `A team needs four members. You have ${n}.`;
    if (home && GT.openHoles(W).length < 3) return 'A match needs three open holes.';
    if (!matchDays(W).length) return snowed(W, GT.S.day + 2) ? 'Everything is under snow until spring.' : 'You have played this season. Ask again in a few days.';
    return null;
  };
  // A sensible team: cheerful people play a little better, and those who have not been for a while are keen.
  GT.teamFor = function (W, n) {
    const good = q => q.mood + q.skill * 30 + Math.min(6, GT.S.day - (q.last || q.since || 0)) * 2;
    return W.members
      .slice()
      .sort((a, b) => good(b) - good(a) || (a.id < b.id ? -1 : 1))
      .slice(0, n);
  };
  const sizeFor = (W, home) => (W.members.length < TEAM[1] || (home && GT.openHoles(W).length < 9) ? TEAM[0] : TEAM[1]);
  const byHcp = (W, ids) => ids.map(id => W.members.find(q => q.id === id)).filter(Boolean).sort((a, b) => b.skill - a.skill);

  const rowsOf = (W, M) => (W.sheet && W.sheet.days[M.day]) || [];
  // Does this tee time belong to today's match at home? The match sends its own people out.
  GT.matchRow = (W, r) => {
    const M = W.rivals && W.rivals.match;
    return !!M && M.home && M.day === GT.S.day && M.k.some(g => r.t === g.t && r.w === g.w);
  };
  const rowOf = (W, M, g) => rowsOf(W, M).find(r => r.t === g.t && r.w === g.w);
  function freeRows(W, M, keep) {
    for (const g of M.k.splice(keep || 0)) {
      const L = rowsOf(W, M),
        k = L.findIndex(r => r.t === g.t && r.w === g.w);
      if (k >= 0) L.splice(k, 1);
    }
  }
  // Nobody can be in two places. Members in the team give up any other time they had booked for that day.
  function clearDay(W, M) {
    const L = rowsOf(W, M),
      ours = new Set(M.k.map(g => rowOf(W, M, g)));
    for (const r of L.slice()) {
      if (!r.m || ours.has(r) || !r.m.some(id => M.team.includes(id))) continue;
      r.m = r.m.filter(id => !M.team.includes(id));
      r.n = r.m.length;
      if (!r.n) L.splice(L.indexOf(r), 1);
    }
  }
  /* Tee times for a match at home: one for every two pairs, close together and all over the same number of holes. They are written on the
   * tee sheet like any other booking, so the holes are clear for them and nobody queues. False, and nothing changed, if the day is too full. */
  const ASK = [22, 34, 14, 6], // from about nine, eleven, eight or, at a pinch, seven o’clock
    LATE = 60; // no match starts after two in the afternoon
  function freeTime(W, M, from, many) {
    const L = rowsOf(W, M).filter(r => r.s !== 2),
      taken = new Set(L.map(r => r.t)),
      T = GT.sheetTimes(W, L);
    for (let t = from; t <= LATE; t++) {
      const run = taken.has(t) ? null : GT.sheetRun(W, T, 4, ((GT.teeTod(t) - GT.OPEN) * GT.DAY) / (GT.SHUT - GT.OPEN), many);
      if (run && run.holes.length === many && run.wait <= 3) return { t, k: run.holes };
    }
    return null;
  }
  function bookTimes(W, M, dry) {
    const c = GT.rivals(W).clubs[M.i - 1],
      need = Math.ceil(M.team.length / 2),
      n = GT.openHoles(W).length,
      had = Math.min(M.k.length, need);
    if (!GT.sheetTimes || GT.closedOn(W, M.day)) return false;
    freeRows(W, M, need);
    if (had === need) return true;
    const sheet = W.sheet || (W.sheet = { days: {}, no: {}, per: 0 }),
      L = (sheet.days[M.day] = sheet.days[M.day] || []);
    for (const many of had ? [M.k[0].k.length] : [4, 3].filter(k => k <= n))
      for (const first of had ? [M.k[had - 1].t + 1] : ASK) {
        for (let from = first; M.k.length < need; from = M.k[M.k.length - 1].t + 1) {
          const q = freeTime(W, M, from, many);
          if (!q) break;
          L.push({ t: q.t, n: 4, w: label(c), k: q.k.slice(), f: 0, o: 1, s: 0, m: [] });
          M.k.push({ t: q.t, w: label(c), k: q.k.slice(), s: 0 });
        }
        if (M.k.length === need) return true;
        freeRows(W, M, had);
      }
    return takeOver(W, M, need, had, dry);
  }
  // A day that is full: some visitors give up their times and are rung up, and most of them can come on another day. The holes are
  // busy at the same times as before, so still nobody queues. M.moved and M.gone count the groups. dry: only to see if it could be done.
  function takeOver(W, M, need, had, dry) {
    const c = W.rivals.clubs[M.i - 1],
      L = rowsOf(W, M),
      many = had ? M.k[0].k.length : 3,
      after = had ? M.k[had - 1].t : ASK[3],
      n = need - had,
      may = L.filter(r => !r.s && !r.m && r.n > 1 && r.k.length >= many && r.t > after && r.t <= LATE + 8).sort((a, b) => a.t - b.t);
    let from = -1;
    for (let k = 0; k + n <= may.length; k++) if (from < 0 || may[k + n - 1].t - may[k].t < may[from + n - 1].t - may[from].t) from = k;
    if (from < 0) return false;
    for (const r of may.slice(from, from + n)) {
      L.splice(L.indexOf(r), 1, { t: r.t, n: 4, w: label(c), k: r.k.slice(0, many), f: 0, o: 1, s: 0, m: [] });
      M.k.push({ t: r.t, w: label(c), k: r.k.slice(0, many), s: 0 });
      if (dry) continue;
      const to = [M.day - 1, M.day + 1, M.day + 2].find(d => d > GT.S.day && d <= GT.S.day + GT.TEE_AHEAD && GT.bookTee(W, d, { n: r.n, name: r.w }, r.t));
      if (to) M.moved = (M.moved || 0) + 1;
      else M.gone = (M.gone || 0) + 1;
    }
    return true;
  }
  // Could a match be played here on that day? One that is full of members, or that has too few tee times left, will not do.
  let rooms = new Map(),
    roomsOf = '';
  GT.matchRoom = function (W, i, day) {
    const key = `${W.id}.${W.rev}.${GT.S.day}.${GT.openHoles(W).length}`,
      M = { i, home: true, day, team: ['', '', '', ''], k: [] },
      L = rowsOf(W, M),
      had = `${day}.${L.length}`;
    if (key !== roomsOf) rooms = new Map();
    roomsOf = key;
    if (rooms.has(had)) return rooms.get(had);
    const keep = L.slice(),
      ok = bookTimes(W, M, true);
    if (W.sheet) W.sheet.days[day] = keep;
    rooms.set(had, ok);
    return ok;
  };
  // Which members go off at which time: the best players last, as is proper.
  function nameRows(W, M) {
    const L = byHcp(W, M.team).reverse();
    M.k.forEach((g, k) => {
      const row = rowOf(W, M, g);
      if (!row) return;
      row.m = L.slice(k * 2, k * 2 + 2).map(q => q.id);
      row.n = row.m.length * 2;
    });
    clearDay(W, M);
  }
  GT.bookMatch = function (W, i, home, day) {
    const R = GT.rivals(W),
      c = R.clubs[i - 1],
      was = R.match,
      no = why => ({ ok: false, why });
    if (!c) return no('There is no such club.');
    if (was && was.state === 'asked') R.match = null;
    const why = GT.matchWhyNot(W, i, home) || (matchDays(W).includes(day) ? null : 'That day is no good for a match.');
    if (why) {
      R.match = was;
      return no(why);
    }
    const M = { i, home: !!home, day, state: 'booked', team: GT.teamFor(W, sizeFor(W, home)).map(q => q.id), k: [], pairs: [] };
    // Six of a side if there is room for them, and otherwise four.
    if (home && !bookTimes(W, M) && ((M.team = M.team.slice(0, TEAM[0])), !bookTimes(W, M))) {
      R.match = was;
      return no('There are not enough tee times left that day. Try another day, or go to them.');
    }
    R.match = M;
    if (home) nameRows(W, M);
    else clearDay(W, M);
    GT.emit('match', { W, M, state: 'booked' });
    return { ok: true, match: M, says: say(c, 'yes'), moved: M.moved || 0, gone: M.gone || 0 };
  };
  // Change who plays. ids: four to six members.
  GT.matchTeam = function (W, ids) {
    const M = GT.rivals(W).match,
      L = [...new Set(ids)].filter(id => W.members.some(q => q.id === id));
    if (!M || M.state !== 'booked') return { ok: false, why: 'The team has already gone out.' };
    if (L.length < TEAM[0]) return { ok: false, why: 'A team needs at least four.' };
    if (L.length > TEAM[1]) return { ok: false, why: 'Six is the most in a team.' };
    const was = M.team;
    M.team = L;
    if (M.home) {
      if (!bookTimes(W, M)) {
        M.team = was;
        nameRows(W, M);
        return { ok: false, why: 'There is no tee time left for another pair that day.' };
      }
      nameRows(W, M);
    } else clearDay(W, M);
    return { ok: true };
  };
  // An owner wrote to suggest a match. yes: play it, at theirs if there is no room at home that day.
  GT.answerMatch = function (W, yes) {
    const R = GT.rivals(W),
      M = R.match;
    if (!M || M.state !== 'asked') return { ok: false, why: 'Nobody is waiting for an answer.' };
    if (!yes) {
      R.match = null;
      R.asked = GT.S.day;
      return { ok: true };
    }
    let r = GT.bookMatch(W, M.i, M.home, M.day);
    if (!r.ok && M.home) {
      R.match = M;
      r = GT.bookMatch(W, M.i, false, M.day);
      if (r.ok) r.away = true;
    }
    if (!r.ok) R.match = null;
    return r;
  };
  GT.dropMatch = function (W) {
    const R = GT.rivals(W),
      M = R.match;
    if (!M || M.state !== 'booked') return { ok: false, why: 'There is nothing to call off.' };
    freeRows(W, M);
    R.match = null;
    R.asked = GT.S.day;
    GT.emit('match', { W, M, state: 'off' });
    return { ok: true };
  };
  // Now and then somebody would like a game, if there is a team to play and nothing on.
  function ask(W, R) {
    const S = GT.S,
      r = daily(W, 'ask');
    if (!GT.isOpen('rivals') || R.match || S.day - R.asked < 7 || GT.openHoles(W).length < 3 || r() > 0.5) return;
    if (W.members.length < TEAM[0]) {
      if (W.stars < 2 || S.day - R.few < GT.YEAR) return; // before that nobody can join anyway
      R.few = S.day;
      const i = r.int(1, 4);
      return send(W, R, i, say(R.clubs[i - 1], 'few'));
    }
    const days = matchDays(W).filter(d => d >= S.day + 3 && d <= S.day + 6);
    if (!days.length) return;
    const lately = R.past[0] && R.past[0].i,
      i = r.pick([1, 2, 3, 4].filter(k => k !== lately)),
      home = r.chance(0.5),
      day = r.pick(days);
    R.match = { i, home, day, state: 'asked', until: S.day + 2, team: [], k: [], pairs: [] };
    R.asked = S.day;
    send(W, R, i, say(R.clubs[i - 1], 'invite'), `They suggest ${GT.DAYS[GT.weekday(day)]}, ${home ? 'here' : 'at their place'}. Answer under Events.`);
  }
  // A tournament on the day of a match: the match gives way.
  GT.on('event', d => {
    const W = GT.W,
      e = d && d.e,
      R = W && W.rivals,
      M = R && R.match;
    if (!e || d.state !== 'booked' || !M || M.state === 'live' || !busyDay(W, M.day)) return;
    freeRows(W, M);
    const c = R.clubs[M.i - 1],
      end = e.day + (e.days || 1);
    if (M.state === 'asked') return void (R.match = null);
    for (const day of [end, end + 1, end + 2]) {
      if (snowed(W, day)) continue;
      M.day = day;
      if (M.home && !bookTimes(W, M)) continue;
      if (M.home) nameRows(W, M);
      else clearDay(W, M);
      return GT.tell(`The match with ${c.name} makes way for the tournament. It is now on ${GT.DAYS[GT.weekday(day)]}.`, 'info');
    }
    R.match = null;
    GT.tell(`The match with ${c.name} makes way for the tournament. They say another time will do.`, 'info');
  });

  /* ---------- match play ---------- */
  // Each pair plays for holes: the better player gives the other a shot on the hardest ones, as many as the handicaps say.
  function pairUp(W, M) {
    const R = GT.rivals(W),
      c = R.clubs[M.i - 1],
      us = byHcp(W, M.team).reverse(),
      them = GT.rivalSquad(W, M.i).slice(0, us.length).sort((a, b) => a.skill - b.skill),
      r = daily(W, 'pairs', M.day);
    if (!M.home) {
      M.par = Array.from({ length: Math.min(9, Math.max(3, c.holes)) }, (_, k) => [4, 3, 4, 5, 4, 4, 3, 5, 4][k]);
      M.k = [{ t: 0, k: M.par.map((_, k) => k), s: 0 }];
    }
    const tough = id => (M.home ? ((W.holes.find(h => h.id === id) || {}).rate || { tough: 5 }).tough : 0) + r() * 0.01;
    M.pairs = us.map((q, k) => {
      const foe = them[k],
        g = M.home ? Math.floor(k / 2) : 0,
        L = M.k[g].k,
        hcp = GT.hcpOf(q.skill),
        shots = Math.round(((hcp - foe.hcp) * L.length) / 18),
        give = L.map(() => 0),
        hard = L.map((id, n) => ({ n, v: tough(id) })).sort((a, b) => b.v - a.v);
      for (let s = 0; s < Math.abs(shots); s++) give[hard[s % L.length].n] += Math.sign(shots);
      return { a: q.id, an: q.name, ah: hcp, b: foe.name, bh: foe.hcp, boss: foe.owner, g, shots, give, got: [], end: false };
    });
  }
  // How a pair stands: up is how many holes the member has won more than the other, over when it cannot be caught any more.
  function stand(M, p) {
    const n = M.k[p.g].k.length;
    let up = 0,
      thru = 0;
    for (let k = 0; k < n; k++) {
      const [a, b] = p.got[k] || [];
      if (!a || !b) break;
      thru++;
      up += Math.sign(b + Math.min(0, p.give[k]) - (a - Math.max(0, p.give[k])));
      if (Math.abs(up) > n - thru) return { up, thru, over: true, text: thru === n ? `${Math.abs(up)} up` : `${Math.abs(up)} and ${n - thru}` };
    }
    return { up, thru, over: thru === n, text: !up ? 'halved' : `${Math.abs(up)} up${thru < n ? ` after ${thru}` : ''}` };
  }
  GT.matchStand = stand;
  // People in good spirits play a little better than usual, and so do the members of a good club.
  const spirits = q => clamp((q.mood - 60) * 0.0012, -0.04, 0.045);
  const ourSkill = q => clamp(q.skill + spirits(q), 0.03, 0.95);
  const theirSkill = (c, q) => clamp(q.skill + (c.lvl - 0.5) * 0.03 + (c.dh - 1) * 0.1, 0.03, 0.95);

  // A hole on paper: a real one if the match is at home, an ordinary one of that par if it is not.
  function paperHole(W, M, id, skill, r) {
    const h = M.home && W.holes.find(q => q.id === id);
    if (h) return GT.playOut(W, { skill, reach: GT.reachOf(skill), tees: 'mid' }, h, GT.wind, r, h.par + 5).n;
    const par = M.home ? 4 : M.par[id],
      hcp = GT.hcpOf(skill);
    return clamp(par + Math.round(hcp / 17 + 0.1 + r.normal() * (0.75 + Math.max(0, hcp) * 0.014)), par === 3 ? 1 : par - 2, par + 5);
  }
  function onPaper(W, M, p, k, r) {
    const q = W.members.find(x => x.id === p.a),
      c = W.rivals.clubs[M.i - 1],
      foe = GT.skillOf(p.bh),
      s = (p.got[k] = p.got[k] || [0, 0]);
    if (!s[0]) s[0] = paperHole(W, M, M.k[p.g].k[k], q ? ourSkill(q) : GT.skillOf(p.ah), r);
    if (!s[1]) s[1] = paperHole(W, M, M.k[p.g].k[k], theirSkill(c, { skill: foe }), r);
  }

  // A group that never went out: all of it on paper.
  function onPaperAll(W, M, k) {
    const r = daily(W, `paper${k}`);
    for (const p of M.pairs) if (p.g === k) for (let n = 0; n < M.k[k].k.length; n++) onPaper(W, M, p, n, r);
    cameIn(W, M, M.k[k]);
  }

  /* ---------- the day of a match ---------- */
  let out = new Map(), // group in M.k to the people on the course. Not saved: after loading a game they are sent out again
    beat = 0;
  const secs = tod => ((tod - GT.S.tod) * GT.DAY) / (GT.SHUT - GT.OPEN);

  function callOff(W, R, why) {
    const M = R.match;
    freeRows(W, M);
    R.match = null;
    GT.tell(why, 'info');
    GT.emit('match', { W, M, state: 'off' });
  }
  function begin(W, R) {
    const M = R.match,
      c = R.clubs[M.i - 1],
      here = W === GT.W,
      sky = GT.todaysWeather ? GT.todaysWeather(W).kind : 'sun';
    out = here ? new Map() : out;
    M.team = M.team.filter(id => W.members.some(q => q.id === id));
    if (M.team.length < TEAM[0])
      for (const q of GT.teamFor(W, TEAM[1])) if (M.team.length < TEAM[0] && !M.team.includes(q.id)) M.team.push(q.id);
    if (M.team.length < TEAM[0]) return callOff(W, R, `You are short of players for the match with ${c.name}. They have put the kettle on and will wait for another day.`);
    if (sky === 'snow') return callOff(W, R, `The match with ${c.name} is off. Nobody could find the ball, or the course.`);
    if (busyDay(W, GT.S.day)) return callOff(W, R, `The match with ${c.name} makes way for the tournament. They say another time will do.`);
    if (M.home) {
      // Holes may have come and gone since the times were booked.
      const ok = id => W.holes.some(h => h.id === id && h.open && !h.wrong);
      for (const g of M.k) g.k = g.k.filter(ok);
      if (M.k.some(g => !g.k.length || !rowOf(W, M, g)) || M.k.length < Math.ceil(M.team.length / 2)) return callOff(W, R, `There is not enough course left for the match with ${c.name}. They will come another day.`);
      nameRows(W, M);
    } else {
      clearDay(W, M);
    }
    for (const q of W.members) if (M.team.includes(q.id)) q.last = GT.S.day; // no other round for them today, here or anywhere
    pairUp(W, M);
    M.state = 'live';
    if (here) GT.tell(M.home ? `${c.name} are coming for the match today. The first group goes out at ${GT.clockText(GT.teeTod(M.k[0].t))}.` : `Your team has left for ${c.name}, with sandwiches.`, 'info');
    GT.emit('match', { W, M, state: 'live' });
  }
  // One group walks out: two of ours and two of theirs, playing their holes like everybody else.
  function sendOut(W, M, g, k, row) {
    const c = W.rivals.clubs[M.i - 1],
      mates = M.pairs.filter(p => p.g === k),
      from = Math.min(...mates.map(p => stand(M, { ...p }).thru)),
      squad = GT.rivalSquad(W, M.i),
      who = new Map(),
      L = [];
    for (const p of mates) {
      const q = W.members.find(x => x.id === p.a),
        f = squad.find(x => x.name === p.b) || squad[0];
      if (q) L.push([p, 0, { name: q.name, look: q.look, skill: ourSkill(q), reach: q.reach, memberId: q.id, mood: q.mood }]);
      L.push([p, 1, { name: f.name, look: f.look, skill: theirSkill(c, f), reach: f.reach, mood: 64 }]);
    }
    const holes = g.k.slice(from);
    g.s = 1;
    if (row) row.s = 1;
    for (const q of W.members) if (mates.some(p => p.a === q.id)) q.last = GT.S.day;
    const grp =
      holes.length &&
      GT.spawnGroup({
        kind: 'member',
        players: L.map(q => q[2]),
        holes,
        row: row || undefined,
        onHole(x, h, n) {
          const w = who.get(x),
            i = h && g.k.indexOf(h.id);
          if (!w || i < 0 || M.state !== 'live') return;
          const s = (w[0].got[i] = w[0].got[i] || [0, 0]);
          if (!s[w[1]]) s[w[1]] = n;
        },
        onDone: () => cameIn(W, M, g),
      });
    if (!grp) return cameIn(W, M, g);
    grp.players.forEach((x, j) => {
      who.set(x, L[j]);
      if (L[j][1]) x.team = c.name;
    });
    out.set(g, grp);
  }
  // A group is in. If the weather, or somebody's temper, sent them home early, the score stands as it was.
  function cameIn(W, M, g) {
    if (g.s === 2) return;
    g.s = 2;
    out.delete(g);
    if (M.k.every(q => q.s === 2) && W.rivals.match === M) settle(W, M);
  }
  // Somebody from the match who is out there now, one of ours if possible, for the camera.
  GT.matchPerson = W => {
    const L = W === GT.W ? [...out.values()].flatMap(grp => grp.players) : [];
    return L.find(g => g.memberId) || L[0] || null;
  };
  function play(W, R) {
    const M = R.match,
      tod = GT.S.tod;
    if (!M.home) {
      // Away: the office hears how it is going from time to time.
      const n = M.par.length,
        r = daily(W, `away${Math.floor(tod * 4)}`),
        to = Math.floor(clamp((tod - 9.5) / 7.5, 0, 1) * n);
      for (const p of M.pairs) for (let k = 0; k < to; k++) if (!p.got[k]) onPaper(W, M, p, k, r);
      if (tod > 18) onPaperAll(W, M, 0);
      return;
    }
    M.k.forEach((g, k) => {
      if (R.match !== M) return;
      const row = rowOf(W, M, g),
        grp = out.get(g);
      if (!g.s && tod >= 17) onPaperAll(W, M, k);
      else if (!g.s) {
        const left = secs(GT.teeTod(g.t));
        if (!row) sendOut(W, M, g, k, null);
        else if (left < GT.setOut(W, row) + 0.8) sendOut(W, M, g, k, left > -6 ? row : null);
      } else if (g.s === 1 && !grp) {
        if (tod < 17) sendOut(W, M, g, k, null);
        else cameIn(W, M, g);
      } else if (g.s === 1 && !GT.groups.includes(grp)) cameIn(W, M, g);
    });
  }
  // At the end of the day everything that was not played is played on paper, and the result is read out.
  function finishMatch(W, R) {
    const M = R.match;
    M.k.forEach((g, k) => {
      if (R.match !== M || g.s === 2) return;
      if (g.s && W === GT.W && M.home) cameIn(W, M, g); // they were out there, and what they did stands
      else onPaperAll(W, M, k);
    });
  }

  const half = v => (v % 1 ? `${v > 1 ? Math.floor(v) : ''}½` : String(v));
  GT.halfText = half;
  function settle(W, M) {
    const R = W.rivals,
      c = R.clubs[M.i - 1],
      r = daily(W, 'after'),
      here = W === GT.W;
    if (M.pairs.every(p => !stand(M, p).thru)) return callOff(W, R, `The match with ${c.name} never got going. Everybody had lunch instead, and they will come another day.`);
    R.match = null;
    let us = 0;
    const pairs = M.pairs.map(p => {
      const s = stand(M, p),
        v = Math.sign(s.up);
      us += (v + 1) / 2;
      return { a: p.an, id: p.a, b: p.b, boss: !!p.boss, v, text: s.text, by: Math.abs(s.up), thru: s.thru };
    });
    const them = pairs.length - us,
      won = Math.sign(us - them);
    R.you.mp = won > 0 ? WIN : won ? 0 : DRAW;
    c.mp = won < 0 ? WIN : won ? 0 : DRAW;
    c.score[won > 0 ? 0 : won ? 1 : 2]++;
    for (const p of pairs) {
      const q = W.members.find(x => x.id === p.id);
      if (q) q.mood = Math.min(100, q.mood + (p.v > 0 ? 7 : p.v ? 3 : 5)); // even losing beats staying at home
    }
    const moved = (won > 0 && !c.ours) || (won < 0 && c.ours),
      cup = of(c).cup;
    if (won) c.ours = won > 0;
    const text = account(pairs, won, M, r, here && M.home && GT.todaysWeather ? GT.todaysWeather(W).kind : '');
    const T = { day: GT.S.day, i: M.i, home: M.home, us, them, holes: M.k[0].k.length, text, says: say(c, won > 0 ? 'win' : won ? 'lose' : 'half'), cup: moved ? (won > 0 ? `You bring home ${cup}.` : `${cup[0].toUpperCase() + cup.slice(1)} goes back to them.`) : '', pairs };
    R.past.unshift(T);
    if (R.past.length > 6) R.past.length = 6;
    R.asked = Math.max(R.asked, GT.S.day - 3);
    const score = won > 0 ? `beat ${c.name} ${half(us)} to ${half(them)}` : won ? `lost to ${c.name}, ${half(them)} to ${half(us)}` : `drew with ${c.name}, ${half(us)} each`,
      who = here ? 'You' : W.name;
    GT.tell(`${who} ${score}. ${text}${T.cup ? ' ' + T.cup : ''}`, won > 0 ? 'good' : 'info');
    GT.emit('match', { W, M, state: 'done', past: T });
  }
  const GLAD = ['did not mention it for almost a minute', 'has rung everybody they know', 'is having the ball framed', 'walked in backwards so as to keep looking at the flag', 'bought a drink for the whole bar, then asked what it cost'];
  const SORE = ['blames the breakfast', 'was last seen talking to a tree', 'says the holes were smaller than advertised', 'would like to try again in better trousers', 'has given the putter to a passing child'];
  // How a pair ended, from the player's side: 2 and 1, 2 up, or for those who lost on the last hole, by 2 holes.
  const ended = p => (p.v < 0 && / up$/.test(p.text) ? `by ${p.by === 1 ? 'one hole' : GT.plural(p.by, 'hole')}` : p.text);
  GT.pairEnded = p => (p.v ? `${p.v > 0 ? 'Won' : 'Lost'} ${ended(p)}` : 'Halved');
  // What people will say about it. Every score in here is one that was played.
  function account(pairs, won, M, r, sky) {
    const by = L => L.slice().sort((a, b) => b.by - a.by)[0],
      best = by(pairs.filter(p => p.v > 0)),
      worst = by(pairs.filter(p => p.v < 0)),
      boss = pairs.find(p => p.boss && p.v),
      short = M.home && pairs.some(p => p.thru < M.k[0].k.length && !/ and /.test(p.text)),
      L = [];
    const good = p => `${p.a} beat ${p.b} ${ended(p)} and ${r.pick(GLAD)}.`,
      bad = p => `${p.a} lost to ${p.b} ${ended(p)} and ${r.pick(SORE)}.`;
    if (won >= 0 && best) L.push(good(best));
    if (won < 0 && worst) L.push(bad(worst));
    if (boss && !L.some(t => t.includes(boss.b)) && r.chance(0.7)) L.push(boss.v > 0 ? good(boss) : `${boss.b} won ${boss.text}, and was very nice about it.`);
    else if (won > 0 && worst && r.chance(0.5)) L.push(bad(worst));
    if (!L.length) L.push('Nobody could be separated, and in the end somebody had to turn the lights off.');
    if (short) L.push(sky === 'storm' ? 'Thunder brought some of them in early, and the score stood.' : 'It got late, so for some of them the score stood as it was.');
    else if (sky === 'rain' && r.chance(0.6)) L.push('It rained, and nobody admitted to noticing.');
    return L.join(' ');
  }

  /* ---------- day by day ---------- */
  GT.on('leave', e => {
    const W = GT.W,
      g = e.g;
    if (W && W.rivals && g.mood >= HAPPY && ((g.card && g.card.length) || g.spent > 0)) W.rivals.you.today++;
  });
  GT.on('dayEnd', day => {
    if (GT.S.demo) return;
    for (const W of GT.S.sites) {
      const R = GT.rivals(W),
        M = R.match;
      if (M && M.day <= day && M.state !== 'asked') {
        if (M.state === 'booked') begin(W, R); // a course the player is not at today
        if (R.match === M) finishMatch(W, R);
      }
      const you = R.you;
      if (W === GT.W || !you.stat) you.stat = mine(W);
      if (W === GT.W) you.per = you.per ? lerp(you.per, you.today, 0.3) : you.today;
      else you.today = Math.round(you.per); // the manager sends about as many home happy as you did
      for (const c of [you, ...R.clubs]) {
        c.happy += c.today;
        c.today = 0;
      }
      // The rest of the neighbourhood plays its matches on Saturday.
      if (GT.weekday(day) === 5) othersPlay(W, R);
      if (GT.weekday(day) === GT.WEEK - 1) {
        closeSeason(W, R, day);
        newSeason(W, R, day + 1);
      }
    }
  });
  function othersPlay(W, R) {
    const r = daily(W, 'others'),
      M = R.match,
      busy = M && M.state !== 'asked' && Math.floor(M.day / GT.WEEK) === Math.floor(GT.S.day / GT.WEEK) ? M.i : 0,
      L = [1, 2, 3, 4].filter(i => R.clubs[i - 1].mp === null && i !== busy);
    if (snowed(W, GT.S.day)) return;
    while (L.length > 1) {
      const [a, b] = [0, 0].map(() => L.splice(Math.floor(r() * L.length), 1)[0]),
        A = R.clubs[a - 1],
        B = R.clubs[b - 1],
        odds = 0.5 + (A.lvl - B.lvl) * 0.35 + (A.dh - B.dh) * 0.4;
      let n = 0;
      for (let k = 0; k < 6; k++) n += r() < 0.16 ? 0.5 : r() < odds ? 1 : 0;
      const [x, y, u, v] = n >= 3 ? [A, B, n, 6 - n] : [B, A, 6 - n, n];
      x.mp = u === v ? DRAW : WIN;
      y.mp = u === v ? DRAW : 0;
      log(R, n >= 3 ? a : b, u === v ? `${x.name} and ${y.name} drew, ${half(u)} each.` : `${x.name} beat ${y.name}, ${half(u)} to ${half(v)}.`);
    }
  }
  GT.on('dayStart', day => {
    if (GT.S.demo) return;
    for (const W of GT.S.sites) newDay(W, GT.rivals(W));
    const W = GT.W,
      R = W.rivals,
      M = R.match;
    if (M && M.state === 'asked' && day > M.until) {
      R.match = null;
      log(R, M.i, `${R.clubs[M.i - 1].name} played among themselves instead. No offence was taken.`);
    } else if (M && M.state === 'booked' && day >= M.day) begin(W, R);
    // A kind word about the greens, from somebody whose own are better. Once a fortnight is plenty.
    if (GT.openHoles(W).length > 2 && GT.courseCondition && GT.courseCondition(W) < 0.68 && day - R.sorry > 13) {
      const best = R.clubs.map((c, k) => k + 1).sort((a, b) => grassOf(R.clubs[b - 1]) - grassOf(R.clubs[a - 1]))[0];
      if (grassOf(R.clubs[best - 1]) > GT.courseCondition(W) + 0.08) {
        R.sorry = day;
        write(R, best, 'greens', 3);
      }
    }
  });
  let mail = -1; // the day the post was last looked at
  GT.systems.push({
    name: 'rivals',
    step(dt, W) {
      if ((beat += dt) < 0.25) return;
      beat = 0;
      const R = GT.rivals(W);
      if (R.match && R.match.state === 'live') play(W, R);
      if (mail !== GT.S.day && GT.S.tod > 8.5) {
        mail = GT.S.day;
        deliver(W, R);
      }
    },
    reset() {
      out = new Map();
      beat = 0;
      mail = GT.S && GT.S.tod > 8.5 ? GT.S.day : -1;
    },
  });
  GT.on('enter', W => {
    if (GT.S.demo) return;
    const R = GT.rivals(W),
      M = R.match;
    if (M && M.state === 'booked' && GT.S.day >= M.day) begin(W, R);
  });

  /* ---------- the owners ---------- */
  /* role: weakest (low), middle or strongest (top) of the four. clubs: names to pick from. skill: how well they play themselves. cup: what the
   * two clubs play for. grass, best, happy, rep, fee: what they are better or worse at than others of their size. wild, moody: how much
   * their weeks and their prices go up and down. haps: weeks that only they have.
   * says: hello, passed (you go above them), passes (they go above you), win and lose (you did), half, greens (yours are poor), star (you got one),
   * invite, few (you have too few members), yes, champ (you won the year), mine (they did), play (before a round with the player). */
  const OWNERS = {
    grains: {
      role: 'low',
      clubs: ['Golden Grains', 'Sandy Filter', 'Much Posing'],
      colours: ['#ff8fab', '#ffe3a3'],
      badge: 6,
      who: (first, last) => `${first} ${last}`,
      look: { style: 5, hair: 3, hat: 2, hatCol: '#ffffff', shirt: '#ff8fab', legs: '#ffffff', pattern: 2 },
      about: 'Has two million followers and one fairway. The rest is sand, because sand photographs well.',
      skill: 0.34,
      grass: -0.06,
      rep: 3,
      fee: 1.12,
      wild: 1.5,
      moody: 0.12,
      cup: 'the Golden Bucket and Spade',
      haps: {
        viral: { w: 2, h: 1.25, rep: 2, text: 'A film of somebody stuck in a bunker has done very well.' },
        filter: { w: 1, h: 0.85, text: 'People have noticed that the lake is a filter.' },
      },
      says: {
        hello: 'Hi, neighbour. We are basically a beach with flags. There are five clubs in the league, so come and be fifth with us.',
        passed: 'You have gone above us in the table. I am telling everybody that I discovered you.',
        passes: 'We are above you in the table now. I have made a short film about it, but it is a kind film.',
        win: 'You were wonderful. I have cropped myself out of the last hole.',
        lose: 'We won, and I did not even need to edit it.',
        half: 'A draw. Everybody looks good in a draw.',
        greens: 'Your greens are a bit brown. Have you tried a warmer filter, or water?',
        star: 'Another star. It suits you. Which side is your good side?',
        invite: 'A match between our clubs would do well with my followers. Bring your members and a clean shirt.',
        few: 'I wanted to ask you for a match, but a team is four members and you have not got four. I can wait. I have content.',
        yes: 'Lovely. I will bring a light and somebody to hold it.',
        champ: 'You have won the league. I was there before you were famous, and I have the pictures.',
        mine: 'We won the league. I cried, twice, because the first one was out of focus.',
        play: 'Mind the bunker. It is most of the course.',
      },
    },
    sheep: {
      role: 'low',
      clubs: ['Ewe Turn', 'Old Pasture', 'Nether Fleece'],
      colours: ['#6a8f3c', '#f4f1e8'],
      badge: 4,
      who: (first, last) => `${first} ${last}`,
      look: { style: 1, hair: 5, hat: 3, hatCol: '#d9c38a', shirt: '#6a8f3c', legs: '#7a5230', pattern: 2 },
      about: 'A sheep farmer who cut nine circles in a field one wet Tuesday and never looked back. The sheep are on the committee.',
      skill: 0.42,
      grass: 0.03,
      best: -3,
      fee: 0.9,
      cup: 'the Silver Sheep, which is painted wool',
      haps: {
        lambs: { w: 1.6, h: 1.18, text: 'There are lambs on the practice ground, and nobody is practising.' },
        loose: { w: 1.4, g: 0.05, h: 0.9, text: 'The flock got onto the back holes. The grass has never been shorter.' },
      },
      says: {
        hello: 'Morning. I have the field with the flags in it, over the hill. Five clubs play in the league. The sheep say you will do well.',
        passed: 'You have gone above us in the table. The sheep took it badly, but then they take most things badly.',
        passes: 'We have gone above you in the table. I was as surprised as you are. I had to sit on a bale.',
        win: 'Fair and square, that was. You can have the trophy. Do not wash it.',
        lose: 'We won one. I have told the whole barn.',
        half: 'A draw will do. Everybody got fed.',
        greens: 'Your greens want some care. I can lend you forty staff. They work for grass.',
        star: 'Another star, I hear. We only have the ones in the sky, but there are plenty of them.',
        invite: 'Would your lot fancy a match? Mine have been practising in the barn, and it shows, mostly on the barn.',
        few: 'I would like a match with you, but it takes four members and you are short. No rush. I am used to waiting for things to grow.',
        yes: 'Right you are. I will shut the gate, so mind you shut it as well.',
        champ: 'You have won the league, and nobody here minds. We had a cake. The sheep had most of it.',
        mine: 'We have won the league. I do not know how. I have checked the sums with a neighbour.',
        play: 'If a sheep picks up your ball, you play the sheep.',
      },
    },
    spoon: {
      role: 'low',
      clubs: ['Silver Spoon', 'Trust Fund Hill', 'Upper Allowance'],
      colours: ['#7a3fc4', '#dfe4ea'],
      badge: 6,
      who: (first, last) => `${first} ${last}`,
      look: { style: 0, hair: 3, hat: 4, hatCol: '#7a3fc4', shirt: '#f4f1e8', legs: '#e8b7d0', pattern: 2 },
      about: 'Got the club for a birthday and had asked for a pony. Is trying very hard, and has started to say please.',
      skill: 0.26,
      best: 2,
      happy: 0.94,
      fee: 1.18,
      moody: 0.14,
      cup: 'a very small silver spoon',
      haps: {
        statue: { w: 1.4, h: 0.92, text: 'A statue of the owner has arrived. It is facing the wrong way.' },
        float: { w: 1.4, h: 1.15, text: 'Free ice cream for everybody, because nobody said they could not.' },
      },
      says: {
        hello: 'Hello. I have a golf club too. It was a present. There is a league with five of us in it, and I am told I cannot simply buy the cup.',
        passed: 'You are above me in the table. I asked if it could be turned upside down, and it cannot.',
        passes: 'I am above you in the table, and I did that myself. Mostly myself.',
        win: 'Well played. That is what one says, and this time I also mean it.',
        lose: 'We won. I have never won anything that was not already mine.',
        half: 'Half each. I am learning to share, and this was good practice.',
        greens: 'Your greens look poorly. I sent flowers, and then I was told that is not how it works.',
        star: 'You have another star. I asked where you bought it, and people laughed.',
        invite: 'Would your members play mine? I have ordered sandwiches with the crusts still on, to seem ordinary.',
        few: 'I would like to play you at golf, but a team is four members. I offered to lend you some of mine, and it seems they are people.',
        yes: 'Splendid. I shall carry my own bag, once somebody has shown me which end.',
        champ: 'You have won the league, and I clapped. It was my idea to clap.',
        mine: 'We have won the league. Father rang. He asked what a league is, but he rang.',
        play: 'I have had one lesson, but it was a very expensive one.',
      },
    },
    colonel: {
      role: 'mid',
      clubs: ['Upper Ruling', 'Fort Divot', 'Attention Hill'],
      colours: ['#4b5d2a', '#d43c2f'],
      badge: 3,
      who: (first, last) => `Colonel ${last}`,
      look: { style: 1, hair: 6, hat: 4, hatCol: '#4b5d2a', shirt: '#8a7a4a', legs: '#4b5d2a', pattern: 0 },
      about: 'Retired from the army, but not from giving orders. Measures the grass every morning, one blade at a time.',
      skill: 0.55,
      grass: 0.05,
      happy: 0.92,
      wild: 0.6,
      moody: 0.02,
      cup: 'the Brass Ruler',
      haps: {
        parade: { w: 1.6, h: 0.9, g: 0.03, text: 'Visitors have been asked to line up by height.' },
        smile: { w: 1.4, h: 1.15, text: 'The colonel smiled on Tuesday, and people have been coming to see if it was true.' },
      },
      says: {
        passed: 'You have taken our position in the table. Neatly done. We shall regroup after tea.',
        passes: 'We have advanced past you in the table. Nothing personal. The grass was ready, and so were we.',
        win: 'Beaten, fairly, by the better side. I have written it in the book, in ink.',
        lose: 'Victory. Your members were brave, and one of them was very nearly straight.',
        half: 'A draw. Honour is satisfied, and lunch was punctual.',
        greens: 'I happened to pass your greens with a ruler. Get some water on them, and somebody who worries.',
        star: 'Another star. In my day we polished them. Congratulations.',
        invite: 'I propose a match. Bring your best people, clean shoes and an umbrella. I shall bring the rules.',
        few: 'I had hoped to propose a match, but you cannot field four members. No shame in it. Recruit, and report back.',
        yes: 'Good. We shall arrive at the exact minute, and then wait politely for everybody else.',
        champ: 'You have won the league. I have ordered our flag to be raised for you, but only for a day.',
        mine: 'The league is ours this year. We allowed ourselves one biscuit each.',
        play: 'I play by the book. I have brought the book.',
      },
    },
    sisters: {
      role: 'mid',
      clubs: ['Thistle Down', 'Two Minds', 'Quarrel Green'],
      colours: ['#2f86d1', '#ffd23f'],
      badge: 1,
      who: (first, last, second) => `${first} and ${second} ${last}`,
      look: { style: 2, hair: 4, hat: 0, shirt: '#2f86d1', legs: '#f4f1e8', pattern: 0 },
      look2: { style: 4, hair: 4, hat: 2, hatCol: '#ffd23f', shirt: '#ffd23f', legs: '#2b3a55', pattern: 0 },
      about: 'Two sisters who own exactly half each and agree on nothing. There are two first tees, and only one of them is used.',
      skill: 0.48,
      best: 3,
      wild: 1.3,
      moody: 0.1,
      cup: 'half a silver plate, because the sisters own the other half',
      haps: {
        row: { w: 1.6, h: 0.88, text: 'The sisters are not speaking, so there are two menus and neither has soup.' },
        peace: { w: 1.2, h: 1.18, text: 'The sisters agreed on something. People have come to see it.' },
      },
      says: {
        passed: 'You are above us in the table. One of us is delighted for you. The other one is writing this.',
        passes: 'We are above you in the table. We both said so at the same time, which was frightening.',
        win: 'You won. We have each explained to the other whose fault it was.',
        lose: 'We won, and for a whole evening nobody argued. Thank you for that.',
        half: 'A draw. One of us wanted to win and the other wanted to go home, so it worked out.',
        greens: 'Your greens need water. No, they need rest. We have agreed that they need something.',
        star: 'Another star for you. One of us said you would get it. We cannot agree on which.',
        invite: 'We would like a match with your members. We decided this together, by tossing a coin until one of us was tired.',
        few: 'We wanted to ask you for a match, but a team needs four members. We are only two, and we find even that a lot.',
        yes: 'Good, we will be there. We are coming in two cars.',
        champ: 'You have won the league. We sent a card. We sent two cards.',
        mine: 'We have won the league. The cup spends the week with one of us and the weekend with the other.',
        play: 'My sister says to aim left. I would aim right.',
      },
    },
    cogs: {
      role: 'mid',
      clubs: ['Cogwheel Common', 'Sprocket Heath', 'Little Robotham'],
      colours: ['#4a5a6a', '#ff8a2b'],
      badge: 0,
      who: (first, last) => `${first} ${last}`,
      look: { style: 4, hair: 0, hat: 1, hatCol: '#ff8a2b', shirt: '#4a5a6a', legs: '#3a3a3c', pattern: 0 },
      about: 'An engineer whose robots cut the grass, serve the soup and apologise. On most days they do it in that order.',
      skill: 0.44,
      grass: 0.03,
      wild: 1.4,
      fee: 0.94,
      cup: 'a cup that waves by itself',
      haps: {
        update: { w: 1.6, g: -0.06, text: 'The mowers are being updated and have stopped in a circle.' },
        sing: { w: 1.4, h: 1.2, text: 'The robots have learned to sing. Nobody taught them.' },
      },
      says: {
        passed: 'You are above us in the table. I ran the numbers again, and you are still above us. Well done.',
        passes: 'We have passed you in the table. The mowers did a small lap. I did not program that.',
        win: 'You won. I have found the fault, and it is putting.',
        lose: 'We won. The probability was not high, so I am having it framed.',
        half: 'A draw. Very elegant. The robots were confused, and then they clapped.',
        greens: 'One of my mowers wandered over to your greens and came back sad. I think they are dry.',
        star: 'Another star. I have updated the map, the database and a robot called Kevin.',
        invite: 'I have calculated that a match between our clubs would be fun. The error bars are large, but all of it is fun.',
        few: 'I tried to arrange a match with you, but the form needs four members on your side. I will ask again. It is automatic.',
        yes: 'Confirmed. A robot will meet you. Please do not tip it over.',
        champ: 'You have won the league. The robots asked to send you their regards, and I have checked them for spelling.',
        mine: 'We have won the league. The robots carried me round the clubhouse, twice, and then could not stop.',
        play: 'My swing is 94 per cent efficient. The rest goes into the trees.',
      },
    },
    actor: {
      role: 'mid',
      clubs: ['Curtain Green', 'Encore Park', 'Matinee Hill'],
      colours: ['#a3213a', '#ffd23f'],
      badge: 5,
      who: (first, last) => `${first} ${last}`,
      look: { style: 5, hair: 6, hat: 0, shirt: '#a3213a', legs: '#1c2b33', pattern: 0 },
      about: 'An old actor who bows after every putt. The course is lit from below, and there is always somebody in the rough holding a skull.',
      skill: 0.4,
      best: 4,
      grass: -0.02,
      wild: 1.2,
      moody: 0.08,
      cup: 'a skull with a handle on each side',
      haps: {
        storm: { w: 1.4, h: 1.18, text: 'A play on the ninth green, with real weather.' },
        cold: { w: 1.2, h: 0.88, text: 'The owner has a cold, and everybody has been told about it.' },
      },
      says: {
        passed: 'You have risen above us in the table. I took the news standing, by a window, in good light.',
        passes: 'We have risen above you in the table. I practised looking modest, and then I went out and was not.',
        win: 'You won, and I wept. It was the best thing I have done in years. The weeping, I mean.',
        lose: 'We won. There were four curtain calls. The members only wanted to get to their cars.',
        half: 'A draw. A daring end. Half the audience did not know when to clap.',
        greens: 'I saw your greens and thought of the desert scene in my third film. That was not a comedy.',
        star: 'Another star. I have been one for forty years, and it still itches a little.',
        invite: 'Your members against mine, at dawn. Or at about nine. Nine is easier for the coffee.',
        few: 'I had written a match for our two clubs, but there are four speaking parts on your side and nobody to play them. Later, perhaps.',
        yes: 'Marvellous. We shall enter from the left.',
        champ: 'You have won the league. I shall say only two words, and then speak for twenty minutes. Well done.',
        mine: 'We have won the league. I would like to thank everybody, by name, starting with my first teacher.',
        play: 'If I miss, it was in the script.',
      },
    },
    kind: {
      role: 'top',
      clubs: ['Buttercup Hollow', 'Gentle Slope', 'Softly Green'],
      colours: ['#ffb000', '#ffffff'],
      badge: 7,
      who: (first, last) => `${first} ${last}`,
      look: { style: 4, hair: 6, hat: 3, hatCol: '#f3e6bd', shirt: '#ffd97a', legs: '#6fb7a5', pattern: 3 },
      about: 'Says sorry to the ball before hitting it. Has never spoken an unkind word and somehow wins nearly everything.',
      skill: 0.6,
      happy: 1.1,
      best: -2,
      rep: 3,
      wild: 0.7,
      fee: 0.96,
      cup: 'the Good Teapot',
      haps: {
        cake: { w: 1.8, h: 1.14, text: 'There was cake for everybody, and then somehow more cake.' },
        duck: { w: 1.2, h: 0.92, text: 'A duck is nesting on the seventh, so the seventh is closed. It is a very nice duck.' },
      },
      says: {
        passed: 'You are above us in the table, and I could not be happier. I have knitted you something. It is not finished.',
        passes: 'I am so sorry, we seem to have gone above you in the table. I did ask them to slow down.',
        win: 'You won, and you did it so nicely. I have put a cake in your car.',
        lose: 'I am sorry, dear, we won again. I kept hitting it badly and it kept going in.',
        half: 'A draw is the nicest result. Everybody gets a biscuit.',
        greens: 'Your greens look tired. I expect they work hard. Do give them a drink from me.',
        star: 'Another star. I told everybody at the bus stop, and some of them were not even waiting for a bus.',
        invite: 'Would your members like to come and play with mine? There will be a match as well as the cake.',
        few: 'I would love a match, but a team is four members, and you are still finding yours. They will come. You are lovely.',
        yes: 'Oh, how nice. Tell me who does not eat nuts.',
        champ: 'You have won the league. I cried a little and then made scones. They are outside your door.',
        mine: 'I am afraid we have won the league. I tried to give the cup away, but it has our name on it.',
        play: 'After you, dear. And sorry, in advance.',
      },
    },
    captain: {
      role: 'top',
      clubs: ['Anchor Down', 'Starboard Green', 'Low Tide'],
      colours: ['#1c3f5e', '#ffffff'],
      badge: 2,
      who: (first, last) => `Captain ${last}`,
      look: { style: 1, hair: 6, hat: 1, hatCol: '#ffffff', shirt: '#1c3f5e', legs: '#f4f1e8', pattern: 1 },
      about: 'Forty years at sea, and still calls the clubhouse the ship. Nobody may leave before the tide does.',
      skill: 0.58,
      grass: 0.02,
      fee: 1.05,
      cup: 'a ship in a bottle, without the ship',
      haps: {
        fog: { w: 1.4, h: 0.9, text: 'The foghorn has been going since Monday. There is no fog.' },
        fleet: { w: 1.4, h: 1.18, text: 'A whole ship’s crew is ashore, and all of them can putt.' },
      },
      says: {
        passed: 'You have overtaken us in the table. I dipped the flag to you. It is the custom, and also the wind.',
        passes: 'We have overtaken you in the table. We passed on the left and we waved.',
        win: 'A fine win. We went down with all hands, and then we went up again for lunch.',
        lose: 'We won. Your crew played well in heavy grass.',
        half: 'A draw. Both ships home, nobody wet, apart from the one who fell in.',
        greens: 'Your greens are dry as a biscuit, and I have known some biscuits. Water, and plenty of it.',
        star: 'Another star. I steered by those for forty years. Yours looks steady.',
        invite: 'What do you say to a match, club against club? Wind permitting. Wind not permitting, we go anyway.',
        few: 'I would sail over for a match, but you need a crew of four members. Find them, and hoist something.',
        yes: 'Aye. We sail at first light and arrive around ten.',
        champ: 'You have won the league. The whole ship stood to attention, and one of us saluted with the wrong hand.',
        mine: 'The league is ours. I have had the cup nailed to a table, in case of waves.',
        play: 'I have played in worse. I have played on worse, and it was moving.',
      },
    },
    count: {
      role: 'top',
      clubs: ['Even Par', 'Ledger Green', 'Net Score'],
      colours: ['#22313a', '#7fd6a0'],
      badge: 2,
      who: (first, last) => `${first} ${last}`,
      look: { style: 0, hair: 2, hat: 0, shirt: '#ffffff', legs: '#22313a', pattern: 1 },
      about: 'An accountant who took up golf because the scores have to add up. Knows what every daisy costs.',
      skill: 0.62,
      happy: 0.94,
      best: 3,
      wild: 0.5,
      moody: 0.02,
      cup: 'the Golden Receipt',
      haps: {
        audit: { w: 1.4, h: 0.9, text: 'They are counting everything this week, including the visitors’ sandwiches.' },
        sale: { w: 1.4, fee: 0.8, h: 1.06, text: 'A fifth off green fees. The sum was checked three times.' },
      },
      says: {
        passed: 'You are above us in the table. I have been through the figures, and they are correct. Congratulations.',
        passes: 'We are above you in the table. I mention it only because it is true.',
        win: 'You won. I have entered it under losses, with a small star next to it.',
        lose: 'We won. I allowed myself to round up, just this once.',
        half: 'A draw. It balances. I have never been so moved.',
        greens: 'Your greens are losing value. Water costs little. I can show you a chart, and I would like to.',
        star: 'Another star. That is an increase, and I approve of increases.',
        invite: 'I suggest a match between our clubs. The cost is nothing and the benefit is lunch.',
        few: 'I would like to suggest a match, but a team is four members and I count fewer. I have counted twice.',
        yes: 'Agreed. I will bring three pencils and a spare scorecard.',
        champ: 'You have won the league. I checked the total, and then I checked it again because I enjoyed it.',
        mine: 'We have won the league, by the usual method, which is adding.',
        play: 'I keep my own score. I also keep yours.',
      },
    },
  };
  GT.rivalAbout = c => (c.old ? 'This was your club once. ' : '') + of(c).about;
  GT.rivalWeek = c => hapOf(c).text; // what sort of week they are having, empty for an ordinary one
  GT.rivalCup = c => of(c).cup;

  /* ---------- from a save ---------- */
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v),
    num = (v, or, lo, hi) => clamp(typeof v === 'number' && isFinite(v) ? v : or, lo, hi),
    whole = (v, or, lo, hi) => Math.round(num(v, or, lo, hi)),
    list = v => (Array.isArray(v) ? v : []),
    text = (v, n) => (typeof v === 'string' ? v.slice(0, n || 400) : ''),
    hex = (v, or) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or),
    points = v => (v === null || v === undefined ? null : whole(v, 0, 0, WIN)),
    five = (v, hi) => (Array.isArray(v) && v.length === 5 && v.every(x => Number.isInteger(x) && x >= 0 && x <= hi) ? v.slice() : null);
  const goodLook = l =>
    isObj(l)
      ? {
          skin: whole(l.skin, 1, 0, 5),
          hair: whole(l.hair, 1, 0, 6),
          style: whole(l.style, 0, 0, 5),
          shirt: hex(l.shirt, '#ffffff'),
          legs: hex(l.legs, '#f4f1e8'),
          hat: whole(l.hat, 0, 0, 4),
          hatCol: hex(l.hatCol, '#ffffff'),
          pattern: whole(l.pattern, 0, 0, 3),
        }
      : null;
  function goodOne(c) {
    if (!isObj(c) || !Object.prototype.hasOwnProperty.call(OWNERS, c.key)) return null;
    const O = OWNERS[c.key],
      w = isObj(c.work) ? c.work : null,
      look = goodLook(c.look);
    if (!look || !text(c.who) || !text(c.name)) return null;
    return {
      key: c.key,
      name: GT.cleanName(c.name, 28) || O.clubs[0],
      a: hex(c.a, O.colours[0]),
      b: hex(c.b, O.colours[1]),
      badge: whole(c.badge, O.badge, 0, 7),
      who: GT.cleanName(c.who, 60) || 'Somebody',
      look,
      look2: O.look2 ? goodLook(c.look2) : null,
      lvl: num(c.lvl, 0.3, 0, 1),
      top: num(c.top, 0.7, 0, 1),
      rep: num(c.rep, 40, 0, 100),
      fee: whole(c.fee, 8, 1, 1e4),
      holes: whole(c.holes, 5, 1, 18),
      stars: whole(c.stars, 1, 1, 5),
      hap: typeof c.hap === 'string' && Object.prototype.hasOwnProperty.call({ ...HAPS, ...O.haps }, c.hap) ? c.hap : 'quiet',
      dh: num(c.dh, 1, 0.5, 1.5),
      dg: num(c.dg, 0, -0.1, 0.1),
      cut: num(c.cut, 1, 0.5, 2),
      work: w ? { left: whole(w.left, 1, 0, 9), by: num(w.by, 0, 0, 0.3), holes: whole(w.holes, 0, 0, 6), what: text(w.what, 80) } : null,
      happy: whole(c.happy, 0, 0, 1e5),
      today: whole(c.today, 0, 0, 1e4),
      full: num(c.full, 0.5, 0, 1),
      pts: whole(c.pts, 0, 0, 999),
      mp: points(c.mp),
      score: [0, 1, 2].map(k => whole(list(c.score)[k], 0, 0, 1e5)),
      ours: !!c.ours,
      old: !!c.old,
    };
  }
  const isId = v => typeof v === 'string' || typeof v === 'number';
  function goodMatch(M) {
    if (!isObj(M) || !['asked', 'booked', 'live'].includes(M.state) || ![1, 2, 3, 4].includes(M.i) || !Number.isInteger(M.day) || M.day < 0) return null;
    const out = { i: M.i, home: !!M.home, day: M.day, state: M.state, team: list(M.team).filter(isId).slice(0, TEAM[1]), k: [], pairs: [] };
    if (M.state === 'asked') out.until = whole(M.until, M.day - 1, 0, M.day);
    for (const g of list(M.k).slice(0, 3)) {
      if (!isObj(g) || !list(g.k).length || !g.k.every(Number.isInteger)) return null;
      out.k.push({ t: whole(g.t, 0, 0, 120), k: g.k.slice(0, 18), w: text(g.w, 60), s: whole(g.s, 0, 0, 2) });
    }
    if (M.state === 'asked') return out;
    if (M.home && !out.k.length) return null;
    if (M.state === 'booked') return out;
    if (!M.home) {
      out.par = list(M.par).map(v => whole(v, 4, 3, 5));
      if (out.k.length !== 1 || out.par.length !== out.k[0].k.length) return null;
      out.k[0].k = out.par.map((_, k) => k);
    }
    for (const p of list(M.pairs).slice(0, TEAM[1])) {
      if (!isObj(p) || !isId(p.a) || !out.k[p.g]) return null;
      const n = out.k[p.g].k.length;
      out.pairs.push({
        a: p.a,
        an: text(p.an, 60) || 'Somebody',
        ah: num(p.ah, 18, -10, 54),
        b: text(p.b, 60) || 'Somebody',
        bh: num(p.bh, 18, -10, 54),
        boss: !!p.boss,
        g: p.g,
        shots: whole(p.shots, 0, -36, 36),
        give: Array.from({ length: n }, (_, k) => whole(list(p.give)[k], 0, -4, 4)),
        got: list(p.got)
          .slice(0, n)
          .map(q => [0, 1].map(k => whole(list(q)[k], 0, 0, 30))),
      });
    }
    return out.pairs.length ? out : null;
  }
  // The clubs of a save, or nothing at all if they make no sense: then the game finds new neighbours.
  GT.goodRivals = function (o) {
    if (!isObj(o) || !Array.isArray(o.clubs) || o.clubs.length !== 4) return undefined;
    const clubs = o.clubs.map(goodOne),
      you = isObj(o.you) ? o.you : {},
      stat = isObj(you.stat) ? you.stat : null,
      who = v => [1, 2, 3, 4].includes(v);
    if (clubs.some(c => !c) || new Set(clubs.map(c => c.key)).size !== 4) return undefined;
    return {
      clubs,
      you: {
        happy: whole(you.happy, 0, 0, 1e5),
        today: whole(you.today, 0, 0, 1e4),
        per: num(you.per, 0, 0, 1e4),
        mp: points(you.mp),
        pts: whole(you.pts, 0, 0, 999),
        stat: stat ? { happy: whole(stat.happy, 0, 0, 1e5), grass: whole(stat.grass, 0, 0, 100), best: whole(stat.best, 0, 0, 90) } : null,
      },
      prev: five(o.prev, 5),
      last: five(o.last, 99),
      first: whole(o.first, 0, 0, 1e6),
      match: goodMatch(o.match),
      past: list(o.past)
        .filter(q => isObj(q) && who(q.i) && Number.isInteger(q.day))
        .slice(0, 6)
        .map(q => ({
          day: q.day,
          i: q.i,
          home: !!q.home,
          us: num(q.us, 0, 0, 6),
          them: num(q.them, 0, 0, 6),
          holes: whole(q.holes, 9, 1, 18),
          text: text(q.text, 600),
          says: text(q.says),
          cup: text(q.cup),
          pairs: list(q.pairs)
            .filter(isObj)
            .slice(0, 6)
            .map(p => ({ a: text(p.a, 60), id: isId(p.id) ? p.id : null, b: text(p.b, 60), boss: !!p.boss, v: whole(p.v, 0, -1, 1), text: text(p.text, 30), by: whole(p.by, 0, 0, 18), thru: whole(p.thru, 0, 0, 18) })),
        })),
      post: list(o.post)
        .filter(q => isObj(q) && who(q.i) && ORDER.includes(q.key))
        .slice(0, 8)
        .map(q => ({ i: q.i, key: q.key, until: whole(q.until, 0, 0, 1e6) })),
      wrote: whole(o.wrote, 0, -1, 1e6),
      met: !!o.met,
      asked: whole(o.asked, 0, 0, 1e6),
      sorry: whole(o.sorry, -99, -99, 1e6),
      few: whole(o.few, -99, -99, 1e6),
      letters: list(o.letters)
        .filter(q => isObj(q) && who(q.i) && text(q.text))
        .slice(0, 6)
        .map(q => ({ day: whole(q.day, 0, 0, 1e6), i: q.i, text: text(q.text) })),
      log: list(o.log)
        .filter(q => isObj(q) && who(q.i) && text(q.text))
        .slice(0, 8)
        .map(q => ({ day: whole(q.day, 0, 0, 1e6), i: q.i, text: text(q.text) })),
    };
  };
  // The league cups in the record book.
  GT.goodCups = v =>
    list(v)
      .filter(isObj)
      .slice(0, 60)
      .map(q => ({ year: whole(q.year, 1, 1, 1e4), at: GT.cleanName(q.at, 28), pts: whole(q.pts, 0, 0, 999) }));
})();
