/* What the staff are like. Everybody who works here (golf pros have their own, in pros.js) is good at one thing and hopeless at another, and both
 * change how they work. s.good and s.bad on a member of staff are keys of GT.TRAITS. People already here are found out in their first week.
 * GT.applicants(W, kind) is who wants a job this week: three for each kind of work, new on Mondays. */
(function () {
  'use strict';
  const GT = globalThis.GT;
  const ALL = ['green', 'marshal', 'cart'];
  /* walk: speed on foot or wheels. work: how much they get done. sand, grass: the same for bunkers, and for greens, tees and fairways only.
   * learn: how fast they improve. wage: against the usual. start: the hour they turn up. joy: mood of golfers they pass. scared: stays away from
   * animals and what they leave. hurry: what a marshal does to a slow group. sale: what a cart takes. line: what Morag says about them. */
  const T = (GT.TRAITS = {
    quick: { good: 1, name: 'Quick on their feet', line: 'Gets everywhere a third faster.', walk: 1.35 },
    worker: { good: 1, name: 'Works like two', line: 'Gets a third more done.', work: 1.35, for: ['green'] },
    raker: { good: 1, name: 'Brilliant with bunkers', line: 'Rakes sand twice as fast. It is almost art.', sand: 2.1, for: ['green'] },
    fingers: { good: 1, name: 'Green fingers', line: 'Grass gets better a quarter faster wherever they work.', grass: 1.28, for: ['green'] },
    charm: { good: 1, name: 'Everybody’s friend', line: 'Golfers cheer up when they walk by.', joy: 1 },
    learner: { good: 1, name: 'Quick to learn', line: 'Improves three times as fast as other people.', learn: 3 },
    cheap: { good: 1, name: 'Not in it for the money', line: 'Works for a quarter less.', wage: 0.75 },
    stare: { good: 1, name: 'A famous stare', line: 'Slow groups suddenly remember how to walk.', hurry: 1.5, for: ['marshal'] },
    patter: { good: 1, name: 'Could sell sand in a desert', line: 'People buy a third more from them.', sale: 1.35, for: ['cart'] },
    slow: { name: 'Never in a hurry', line: 'Walks a quarter slower than other people.', walk: 0.75 },
    grumpy: { name: 'Grumpy with visitors', line: 'Golfers like the place a little less after meeting them.', joy: -1 },
    geese: { name: 'Afraid of geese', line: 'Will not go near a goose, a gopher, or anything they leave behind.', scared: true, for: ['green', 'marshal'] },
    late: { name: 'Not a morning person', line: 'Turns up at nine, looking surprised.', start: 9 },
    dreamer: { name: 'A dreamer', line: 'Gets a fifth less done. Has lovely thoughts.', work: 0.8, for: ['green'] },
    sandy: { name: 'Hates bunkers', line: 'Takes twice as long over sand. It gets in their socks.', sand: 0.5, for: ['green'] },
    dear: { name: 'Knows what they are worth', line: 'Wants a quarter more pay than usual.', wage: 1.25 },
    stuck: { name: 'Has always done it this way', line: 'Hardly gets any better at the job.', learn: 0.2 },
    polite: { name: 'Far too polite', line: 'Asks slow groups to hurry only if they feel like it.', hurry: 0.45, for: ['marshal'] },
    sipper: { name: 'Drinks the stock', line: 'A quarter of what they sell goes missing. So does the lemonade.', sale: 0.75, for: ['cart'] },
  });
  const has = (s, k) => s && s[k] && Object.prototype.hasOwnProperty.call(T, s[k]) && T[s[k]];
  // How much a trait changes something, against 1: both of theirs together.
  GT.trait = function (s, key) {
    const a = has(s, 'good'),
      b = has(s, 'bad');
    return ((a && a[key]) || 1) * ((b && b[key]) || 1);
  };
  GT.isScared = s => !!(has(s, 'bad') || {}).scared;
  GT.startsAt = s => (has(s, 'bad') || {}).start || 0;
  const joyOf = s => ((has(s, 'good') || {}).joy || 0) + ((has(s, 'bad') || {}).joy || 0);
  // How much of the day's work a greenkeeper like this gets through, against 1.
  GT.traitPower = s => GT.trait(s, 'work') * (0.75 + 0.25 * GT.trait(s, 'grass')) * (0.7 + 0.3 * GT.trait(s, 'walk')) * (0.92 + 0.08 * GT.trait(s, 'sand')) * (GT.startsAt(s) ? 0.8 : 1);

  // Two that do not cancel each other out.
  const SAME = ['walk', 'work', 'sand', 'learn', 'wage', 'hurry', 'sale', 'joy'];
  function pair(r, kind) {
    const L = side => Object.keys(T).filter(k => !!T[k].good === side && (T[k].for || ALL).includes(kind)),
      good = r.pick(L(true)),
      bad = r.pick(L(false).filter(k => !SAME.some(q => T[k][q] && T[good][q])));
    return { good, bad };
  }
  const weekNow = () => Math.floor(GT.S.day / GT.WEEK);

  /* ---------- who wants a job ---------- */
  GT.applicants = function (W, kind) {
    const week = weekNow(),
      gone = (W.hiredOf && W.hiredOf.week === week && W.hiredOf.keys) || [],
      out = [];
    for (let i = 0; i < 3; i++) {
      const key = `${kind}.${i}`,
        r = GT.rng(GT.hash(`${GT.S.id}.${W.id}.${week}.${key}`)),
        p = GT.newPerson ? GT.newPerson(r) : { name: GT.personName(r) },
        t = pair(r, kind),
        skill = Math.round(r.range(0.3, 0.62) * 100) / 100;
      const wage = Math.round(GT.STAFF[kind].wage * (0.8 + skill * 0.45) * GT.trait(t, 'wage'));
      if (!gone.includes(key)) out.push({ key, kind, name: p.name, look: p.look, skill, wage, good: t.good, bad: t.bad });
    }
    return out;
  };
  GT.applicantTaken = function (W, key) {
    const week = weekNow();
    if (!W.hiredOf || W.hiredOf.week !== week) W.hiredOf = { week, keys: [] };
    W.hiredOf.keys.push(key);
  };
  // The same person without traits that the game does not know.
  GT.goodTraits = s => {
    s = Object.assign({}, s);
    if (!has(s, 'good') || !T[s.good].good) delete s.good;
    if (!has(s, 'bad') || T[s.bad].good) delete s.bad;
    return s;
  };

  /* ---------- getting to know somebody ---------- */
  // Anybody taken on without a look at their papers shows what they are like after a few days.
  GT.on('dayStart', () => {
    const W = GT.W;
    if (!W || GT.ALL_OPEN) return;
    const s = W.staff.find(q => q.kind !== 'pro' && !has(q, 'good') && GT.S.day - q.since >= 2);
    if (!s) return;
    Object.assign(s, pair(GT.rng(GT.hash(`${W.id}.${s.id}.${s.name}`)), s.kind));
    if (T[s.bad].wage) s.wage = Math.round(s.wage * 1.1);
    if (T[s.good].wage) s.wage = Math.round(s.wage * T[s.good].wage);
    GT.tell(`You are getting to know ${s.name}. ${T[s.good].name}, but also: ${T[s.bad].name.toLowerCase()}.`, 'info', undefined, 'club:staff');
  });

  /* ---------- meeting golfers ---------- */
  let wait = 0;
  GT.systems.push({
    name: 'traits',
    step(dt) {
      wait -= dt;
      if (wait > 0) return;
      wait = 1.5;
      for (const c of GT.crew || []) {
        const v = c.pose !== 'sit' && joyOf(c.staff);
        if (!v) continue;
        for (const g of GT.golfers || [])
          if (g.met !== c.staff.id && g.kind !== 'you' && g.kind !== 'pro' && GT.dist(g.x, g.y, c.x, c.y) < 3.2) {
            g.met = c.staff.id;
            GT.feel(g, v > 0 ? 'staffNice' : 'staffRude', undefined, { who: c.staff.name.split(' ')[0] });
          }
      }
    },
    reset() {
      wait = 0;
    },
  });
  GT.traitWords = s => ({ good: has(s, 'good') || null, bad: has(s, 'bad') || null });
})();
