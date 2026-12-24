/* The daily figures behind the statistics page: what people spend, how long they wait, how happy they are, and what the staff got done.
 * They are counted as people go home and written down every evening, for eight weeks.
 *
 * W.daily = [{ day, n: golfers who went home, v: visitors among them, spent: by all visitors, wait: minutes waited on the course by all,
 *              first: minutes waited for the first tee by all, played: how many played, holes: holes played by all, mood: sum of moods,
 *              crew: people employed, wages, hired, gone, grass: 0 to 100, left: {key: how many jobs of that sort were not done}, keepers,
 *              take: all that came in, cost: all that went out in running the club, net }] */
(function () {
  'use strict';
  const GT = globalThis.GT,
    KEEP = 56;
  const zero = () => ({ n: 0, v: 0, spent: 0, wait: 0, first: 0, played: 0, holes: 0, mood: 0, happy: 0, hired: 0, gone: 0 });
  const today = W => W.tally || (W.tally = zero());

  GT.on('leave', ({ g }) => {
    const W = GT.W,
      n = (g.card || []).length;
    if (!W || !g.group || (g.kind !== 'visitor' && g.kind !== 'member')) return;
    const t = today(W);
    t.n++;
    t.mood += g.mood;
    if (GT.isHappy(g.mood)) t.happy++;
    if (g.kind === 'visitor') {
      t.v++;
      t.spent += Math.max(0, g.spent || 0);
    }
    if (!n) return;
    t.played++;
    t.holes += n;
    t.wait += g.waited || 0;
    t.first += Math.min(g.waited || 0, g.group.first || 0);
  });
  GT.on('fired', () => GT.W && today(GT.W).gone++);

  // Written down in the evening, once the bills are paid. club.js calls this while the day's takings are still there.
  GT.closeStats = function (W, day, cats, net) {
    const t = today(W);
    let take = 0,
      cost = 0;
    for (const k in cats) {
      if (k === 'build' || k === 'land') continue;
      if (cats[k] > 0) take += cats[k];
      else cost -= cats[k];
    }
    const left = {};
    if (GT.openHoles(W).length && GT.careLeft) for (const q of GT.careLeft(W)) left[q.key] = q.n;
    const row = Object.assign({}, t, {
      day,
      hired: W.staff.filter(s => s.since === day).length,
      spent: Math.round(t.spent),
      wait: Math.round(t.wait),
      first: Math.round(t.first),
      mood: Math.round(t.mood),
      crew: W.staff.length,
      keepers: W.staff.filter(s => s.kind === 'green').length,
      wages: Math.round(W.staff.reduce((a, s) => a + s.wage, 0)),
      grass: Math.round(GT.courseCondition(W) * 100),
      left,
      take: Math.round(take),
      cost: Math.round(cost),
      net,
    });
    W.daily = (W.daily || []).concat(row).slice(-KEEP);
    W.tally = zero();
  };

  /* ---------- what the page shows ---------- */
  const per = (a, b) => (b ? a / b : null),
    jobs = q => Object.values(q.left).reduce((a, v) => a + v, 0);
  // sum: what is added up. by: what it is shared between; a day without any of those has no figure. Without by it is so much a day.
  GT.STATS = [
    { part: 'Golfers', key: 'people', name: 'Golfers a day', sum: q => q.n, line: 'Visitors and members who went home.' },
    { key: 'mood', name: 'Happiness', sum: q => q.mood, by: q => q.n, line: 'How golfers felt on leaving, out of 100.' },
    { key: 'spent', name: 'Spent by each visitor', money: true, sum: q => q.spent, by: q => q.v, line: 'Green fees, food, shop and everything else.' },
    { part: 'Waiting', key: 'wait', name: 'Waiting in a round', unit: 'min', good: -1, sum: q => q.wait, by: q => q.played, line: 'All the time each golfer spent standing about at tees.' },
    { key: 'first', name: 'Queue for the first tee', unit: 'min', good: -1, sum: q => q.first, by: q => q.played, line: 'How much of that was before the first shot.' },
    { key: 'each', name: 'Waiting at each hole', unit: 'min', good: -1, sum: q => q.wait, by: q => q.holes, line: 'Long waits here mean too many groups, or a slow hole.' },
    { part: 'Money', key: 'take', name: 'Money in', money: true, sum: q => q.take, line: 'Everything the club earned.' },
    { key: 'cost', name: 'Money out', money: true, good: -1, sum: q => q.cost, line: 'Wages, upkeep, advertising and the rest, without building.' },
    { key: 'net', name: 'Profit', money: true, sum: q => q.net, line: 'What was left at the end of the day.' },
    { part: 'Staff and course', key: 'crew', name: 'People employed', good: 0, sum: q => q.crew, line: 'Greenkeepers, marshals, pros and everyone else.' },
    { key: 'wages', name: 'Wages', money: true, good: 0, sum: q => q.wages, line: 'What they are all paid.' },
    { key: 'jobs', name: 'Greenkeeping jobs not done', good: -1, sum: jobs, line: 'By the end of the day. If it stays high, you need more greenkeepers.' },
    { key: 'grass', name: 'Grass', sum: q => q.grass, unit: '%', line: 'The condition of the whole course.' },
  ];
  // The average of some days, or null when there is nothing to go by.
  const mean = (T, L) => {
    const by = L.reduce((a, q) => a + (T.by ? T.by(q) : 1), 0);
    return per(L.reduce((a, q) => a + T.sum(q), 0), by);
  };
  // days: how far to look back. Gives {rows: [{T, days: [{day, v}], now, was}], n: days there are}
  GT.statRows = function (W, days) {
    const all = W.daily || [],
      L = all.slice(-days),
      before = all.slice(-days * 2, -days);
    return {
      n: L.length,
      hired: L.reduce((a, q) => a + q.hired, 0),
      gone: L.reduce((a, q) => a + q.gone, 0),
      rows: GT.STATS.map(T => ({ T, days: L.map(q => ({ day: q.day, v: T.by ? per(T.sum(q), T.by(q)) : T.sum(q) })), now: mean(T, L), was: before.length >= Math.min(days, 7) ? mean(T, before) : null })),
    };
  };
  // Jobs the greenkeepers did not get to: today's once the morning is over, and until then yesterday's, with how often lately.
  // {when, list: [{key, name, n, holes, days: how many of the last seven evenings}], more: greenkeepers wanted, says}
  GT.undone = function (W) {
    const week = (W.daily || []).slice(-GT.WEEK),
      list = GT.careLeft(W).map(q => Object.assign(q, { days: week.filter(d => d.left[q.key]).length })),
      K = GT.keepersShort(W),
      late = GT.S.tod >= 13,
      often = week.length >= 3 && week.slice(-3).every(d => d.left.hole || d.left.sand || d.left.worn);
    const more = K.more || (often ? 1 : 0),
      can = Math.floor(K.can + 0.01);
    return {
      list: late ? list : list.filter(q => q.key !== 'hole' && q.key !== 'sand'),
      late,
      last: week[week.length - 1] || null,
      week,
      more,
      says: !K.crew
        ? 'Nobody is doing any of this. Hire a greenkeeper.'
        : more
          ? `${K.crew === 1 ? 'Your greenkeeper' : `Your ${K.crew} greenkeepers`} can keep about ${GT.plural(Math.min(can, K.holes), 'hole')} in good order, and you have ${K.holes}. ${more === 1 ? 'One more' : `${more} more`} would keep up${often && !K.more ? ', as jobs have been left three days running' : ''}.`
          : 'There are enough greenkeepers for this many holes.',
    };
  };

  /* ---------- from a save ---------- */
  GT.goodDaily = function (o) {
    const num = v => (typeof v === 'number' && isFinite(v) ? v : 0),
      out = [];
    for (const q of Array.isArray(o) ? o.slice(-KEEP) : []) {
      if (!q || typeof q !== 'object' || !Number.isInteger(q.day)) continue;
      const row = { left: {} };
      for (const k of ['n', 'v', 'spent', 'wait', 'first', 'played', 'holes', 'mood', 'happy', 'hired', 'gone', 'day', 'crew', 'keepers', 'wages', 'grass', 'take', 'cost', 'net']) row[k] = num(q[k]);
      if (q.left && typeof q.left === 'object') for (const k of ['hole', 'sand', 'fairway', 'worn', 'sick', 'mess']) if (num(q.left[k]) > 0) row.left[k] = num(q.left[k]);
      out.push(row);
    }
    return out;
  };
  GT.goodTally = o => {
    const t = zero();
    if (o && typeof o === 'object') for (const k in t) if (typeof o[k] === 'number' && isFinite(o[k])) t[k] = o[k];
    return t;
  };
})();
