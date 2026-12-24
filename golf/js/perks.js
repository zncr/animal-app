/* What keeps the money coming and the days interesting between one hole and the next.
 * Goals: three small jobs on offer at a time. Finish one, collect the money, and another comes the next morning.
 * Sponsors: companies pay at once to put their name on a hole for a week, and ask for something in return. Keep it and they pay more.
 * Surprises: now and then something happens on the course. Whoever taps it decides what to do about it.
 * While you are away: the club goes on earning for a few hours when the game is closed.
 *
 * W.perks = { jobs: [{key, need, had, pay, done}], swap: day a goal was last swapped, offers: [deal], by: last day to answer, last: day of the last offer,
 *             deals: [{who, col, hole: id, term, v, from, until, slips, pay, bonus}], ev: {key, x, y, until, hole} or null, next: when the next surprise may come, seen: [keys] } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v),
    R = () => dice;
  // Dice of its own, so that the rest of the game goes on as it would have.
  let rolls = 0;
  const dice = Object.assign(() => GT.rng(GT.hash(`${GT.S.id}.${GT.S.day}.${GT.S.tod.toFixed(3)}.${rolls++}`))(), { range: (a, b) => a + (b - a) * dice(), pick: L => L[Math.floor(dice() * L.length)] });
  const FROM = 6; // holes a club needs before anybody bothers
  const HAPPY = 60; // a mood above this counts as happy, as on the faces
  const fresh = () => ({ jobs: [], swap: -9, offers: [], by: 0, last: -9, deals: [], ev: null, next: 0, seen: [] });
  const NONE = Object.freeze(fresh());
  const look = (GT.perks = W => (W && W.perks) || NONE);
  const box = W => W.perks || (W.perks = fresh());
  const holes = W => GT.openHoles(W).length;
  const round = (v, to) => Math.max(to, Math.round(v / to) * to);
  GT.perksOpen = W => !GT.free() && holes(W) >= FROM;

  /* ---------- happy visitors count double towards a star ---------- */
  GT.isHappy = mood => mood > HAPPY;
  GT.starVisitors = W => (W.stats.visitors || 0) + (W.stats.happy || 0);

  /* ---------- goals ---------- */
  const lately = (W, f) => {
    const L = (W.daily || []).slice(-3);
    return L.length ? L.reduce((a, q) => a + f(q), 0) / L.length : 0;
  };
  const foodDay = () => {
    const L = GT.S.ledger.slice(-3);
    return L.length ? L.reduce((a, d) => a + Math.max(0, d.cats.food || 0), 0) / L.length : 0;
  };
  const planted = (W, sort) => {
    let n = 0;
    if (sort === 'flowers') for (const s of W.s) n += s === GT.SURF.FLOWERS;
    else for (const o of W.o) n += o > 0 && o !== GT.OBJ.ROCK && o !== GT.OBJ.REEDS && o !== GT.OBJ.BUSH && o !== GT.OBJ.SCRUB;
    return n;
  };
  const tally = (W, k) => (W.tally && W.tally[k]) || 0;
  // need: how many, going by how the club does now. now: what today adds. count: something that is counted as it stands.
  // night: looked at in the evening, with the figures of the day. worth: how much of the usual pay. Without need it is not offered.
  const JOBS = {
    food: { text: n => `Sell ${m(n)} of food and drink`, need: () => (foodDay() > 40 ? round(foodDay() * 1.7, 50) : 0), now: () => Math.max(0, GT.S.today.food || 0), worth: 1, tip: 'Snack bars, the clubhouse and the drinks cart all count.', cash: true },
    happy: { text: n => `Send ${n} golfers home happy`, need: W => round(lately(W, q => q.happy || q.n * 0.5) * 1.6, 5), now: W => tally(W, 'happy'), worth: 1.1, tip: 'Toilets, food, short waits and green grass make people happy.' },
    golfers: { text: n => `Welcome ${n} golfers`, need: W => round(lately(W, q => q.n) * 1.8, 5), now: W => tally(W, 'n'), worth: 0.9, tip: 'This one comes by itself. A fair price helps.' },
    flowers: { text: n => `Plant ${n} squares of flowers`, need: () => 25, count: W => planted(W, 'flowers'), worth: 0.8, tip: 'Under Build, Ground. Near a green looks best.' },
    trees: { text: n => `Plant ${n} trees`, need: () => 12, count: W => planted(W, 'trees'), worth: 0.8, tip: 'Under Build, Plants. Views get better too.' },
    par: { text: () => 'Make par or better on a hole yourself', need: () => 1, worth: 0.9, tip: 'Tap Play, or Play it on the page of a hole.' },
    members: { text: n => `Welcome ${n} new members`, need: W => (W.stars >= 2 && GT.memberRoom(W) - W.members.length >= 4 ? 3 : 0), worth: 1.2, tip: 'Visitors who go home happy ask to join.' },
    grass: { text: n => `Get the grass to ${n}%`, need: W => { const g = Math.round(GT.courseCondition(W) * 100); return g < 88 ? Math.min(92, g + 4) : 0; }, state: W => Math.round(GT.courseCondition(W) * 100), worth: 1.2, tip: 'More greenkeepers, or a better shed for them.' }, // prettier-ignore
    wait: { text: n => `End a day with waits under ${n} minutes a round`, need: W => { const w = lately(W, q => (q.played ? q.wait / q.played : 0)); return w > 12 ? Math.round(w * 0.85) : 0; }, night: (row, n) => row.played > 5 && row.wait / row.played < n, one: true, worth: 1.2, tip: 'A marshal, or more minutes between tee times.' }, // prettier-ignore
    neat: { text: () => 'Get every green mown and bunker raked in a day', need: W => (W.staff.some(s => s.kind === 'green') ? 1 : 0), night: row => !row.left.hole && !row.left.sand, one: true, worth: 1, tip: 'The Staff page shows what is not getting done.' },
  };
  const unit = W => GT.costOf(130 * Math.max(2, holes(W) - 2));
  function newJob(W) {
    const B = box(W),
      L = Object.keys(JOBS).filter(k => k !== B.old && !B.jobs.some(j => j.key === k) && JOBS[k].need(W) > 0);
    if (!L.length) return null;
    const key = R().pick(L),
      J = JOBS[key],
      j = { key, need: J.need(W), had: J.now ? -J.now(W) : J.count ? -J.count(W) : 0, pay: round(unit(W) * J.worth * R().range(0.9, 1.15), 10), done: false };
    B.jobs.push(j);
    return j;
  }
  const haveOf = (W, j) => {
    const J = JOBS[j.key];
    if (j.done) return j.need;
    if (J.state) return J.state(W);
    if (J.one) return 0;
    return clamp(Math.round(j.had + (J.now ? J.now(W) : J.count ? J.count(W) : 0)), 0, j.need);
  };
  function finish(W, j) {
    j.done = true;
    GT.tell(`Goal done: ${JOBS[j.key].text(j.need).replace(/^./, c => c.toLowerCase())}. ${m(j.pay)} is waiting for you.`, 'ask', null, 'club:jobs');
    GT.emit('perks', { W, done: j });
  }
  // The goals on offer: [{key, text, tip, have, need, pay, done, show}]
  GT.jobs = W =>
    look(W).jobs.map(j => {
      const J = JOBS[j.key],
        have = haveOf(W, j);
      return { key: j.key, text: J.text(j.need), tip: J.tip, have: J.one ? +j.done : have, need: J.one ? 1 : j.need, pay: j.pay, done: j.done, show: j.done ? 'Done' : J.one ? 'Looked at each evening' : J.cash ? `${m(have)} of ${m(j.need)}` : J.state ? `Now ${have}%` : `${GT.commas(have)} of ${GT.commas(j.need)}` };
    });
  GT.jobsDone = W => look(W).jobs.filter(j => j.done).length;
  // Takes the money for one goal, or for all that are done.
  GT.collectJobs = function (W, key) {
    const B = box(W),
      L = B.jobs.filter(j => j.done && (!key || j.key === key)),
      sum = L.reduce((a, j) => a + j.pay, 0);
    if (!sum) return { ok: false, why: 'That one is not done yet.' };
    B.jobs = B.jobs.filter(j => !L.includes(j));
    B.old = L[0].key;
    W.stats.jobs = (W.stats.jobs || 0) + L.length;
    GT.earn(sum, 'perks');
    GT.emit('money');
    return { ok: true, sum };
  };
  GT.swapWhyNot = W => (look(W).swap === GT.S.day ? 'One swap a day.' : null);
  GT.swapJob = function (W, key) {
    const B = box(W),
      j = B.jobs.find(q => q.key === key && !q.done),
      why = GT.swapWhyNot(W);
    if (!j || why) return { ok: false, why: why || 'That one has gone.' };
    B.jobs = B.jobs.filter(q => q !== j);
    B.old = key;
    B.swap = GT.S.day;
    newJob(W);
    return { ok: true };
  };
  function checkJobs(W) {
    for (const j of look(W).jobs) if (!j.done && !JOBS[j.key].one && haveOf(W, j) >= j.need) finish(W, j);
  }
  const counted = (key, by) => {
    const W = GT.W,
      j = W && look(W).jobs.find(q => q.key === key && !q.done);
    if (j) j.had += by;
  };
  GT.on('played', d => {
    if (!GT.S.demo && d.hole && d.n <= d.hole.par && GT.W.holes.includes(d.hole)) counted('par', 1);
  });
  GT.on('member', d => d.joined && counted('members', 1));

  /* ---------- sponsors ---------- */
  // v: the figure they ask for, easier or harder. ok: did the day pass? A day with hardly any golf is not held against you.
  const mood = q => (q.n ? q.mood / q.n : 0),
    waited = q => (q.played ? q.wait / q.played : 0),
    quiet = row => row.played < 8;
  const TERMS = {
    grass: { v: (W, hard) => clamp(Math.round(GT.courseCondition(W) * 100) + (hard ? 1 : -6), 40, 90), text: v => `Keep the grass at ${v}% or better`, ok: (row, v) => row.grass >= v, now: row => `${row.grass}%` },
    happy: { v: (W, hard) => clamp(Math.round(lately(W, mood)) + (hard ? 1 : -5), 35, 80), text: v => `Keep golfers’ happiness at ${v} or better`, ok: (row, v) => quiet(row) || mood(row) >= v, now: row => Math.round(mood(row)) },
    wait: { v: (W, hard) => Math.max(10, Math.round(lately(W, waited) * (hard ? 1 : 1.35))), text: v => `Keep waits under ${v} minutes a round`, ok: (row, v) => quiet(row) || waited(row) < v, now: row => `${Math.round(waited(row))} minutes` },
    people: { v: (W, hard) => Math.max(10, Math.round(lately(W, q => q.n) * (hard ? 0.95 : 0.7))), text: v => `Have at least ${v} golfers a day`, ok: (row, v) => row.closed || row.n >= v, now: row => row.n },
    neat: { hard: true, v: () => 1, text: () => 'Get every green mown and every bunker raked, each day', ok: row => row.closed || (!row.left.hole && !row.left.sand), now: row => (row.left.hole ? `${GT.plural(row.left.hole, 'green')} missed` : 'All done') },
  };
  GT.termText = d => TERMS[d.term].text(d.v);
  const DAYS = 7;
  const SPARE = 2; // bad days they put up with
  GT.sponsorRoom = W => clamp(Math.floor(holes(W) / 5), 1, 3);
  const dealFor = (W, hard, not) => {
    const r = R(),
      busy = look(W).deals.concat(not || []),
      firms = GT.COMPANIES.filter(c => !busy.some(d => d.who === c.name)),
      terms = Object.keys(TERMS).filter(k => (hard || !TERMS[k].hard) && !busy.some(d => d.term === k)),
      c = r.pick(firms),
      term = r.pick(terms.length ? terms : ['grass']),
      pay = round(GT.costOf(430 * holes(W)) * (hard ? 1.3 : 0.75) * r.range(0.92, 1.08), 50);
    return { who: c.name, col: c.shirt, term, v: TERMS[term].v(W, hard), hard: !!hard, pay, bonus: round(pay * 0.4, 50), slips: 0 };
  };
  GT.askSponsors = function (W) {
    const B = box(W);
    if (!GT.perksOpen(W) || B.offers.length || B.deals.length >= GT.sponsorRoom(W) || !(W.daily || []).length) return null;
    const a = dealFor(W, false);
    B.offers = [a, dealFor(W, true, [a])];
    B.by = GT.S.day + 2;
    B.last = GT.S.day;
    GT.tell(`Two sponsors want their name on a hole. One of them pays ${m(B.offers[1].pay)} today.`, 'ask', null, 'club:jobs');
    GT.emit('perks', { W });
    return B.offers;
  };
  // k: 0 or 1 to sign one of them, -1 to send both away.
  GT.answerSponsor = function (W, k) {
    const B = box(W),
      d = B.offers[k];
    if (!B.offers.length) return { ok: false, why: 'They have gone.' };
    B.offers = [];
    if (!d) return { ok: true };
    const h = GT.openHoles(W).filter(q => !B.deals.some(x => x.hole === q.id)).sort((a, b) => ((b.rate || {}).fun || 0) - ((a.rate || {}).fun || 0))[0]; // prettier-ignore
    Object.assign(d, { hole: h ? h.id : 0, from: GT.S.day, until: GT.S.day + DAYS });
    B.deals.push(d);
    GT.earn(d.pay, 'perks');
    GT.emit('money');
    GT.emit('perks', { W, signed: d });
    return { ok: true, deal: d, hole: h };
  };
  GT.sponsorOf = (W, h) => look(W).deals.find(d => d.hole === h.id) || null;
  const big = s => s.charAt(0).toUpperCase() + s.slice(1);
  // Each evening: did the club keep its side? club.js calls this once the figures of the day are written down.
  GT.closePerks = function (W) {
    if (!W.perks || !W.daily || !W.daily.length) return;
    const B = W.perks,
      row = Object.assign({}, W.daily[W.daily.length - 1], { closed: !!(W.event && W.event.day <= GT.S.day && W.event.state !== 'booked' && GT.S.day < W.event.day + (W.event.days || 1)) });
    for (const j of B.jobs) {
      const J = JOBS[j.key];
      if (j.done) continue;
      if (J.night && J.night(row, j.need)) finish(W, j);
      if (J.now) j.had += j.key === 'food' ? Math.max(0, GT.S.today.food || 0) : row[j.key === 'golfers' ? 'n' : 'happy'] || 0;
    }
    for (const d of B.deals.slice()) {
      if (!TERMS[d.term].ok(row, d.v)) {
        d.slips++;
        d.bad = GT.S.day;
      }
      if (d.slips > SPARE) {
        B.deals = B.deals.filter(q => q !== d);
        W.rep = Math.max(0, W.rep - 0.5);
        GT.tell(`${big(d.who)} took their sign down. You kept missing what they asked for, so there is no bonus.`, 'bad');
      } else if (GT.S.day >= d.until - 1) {
        B.deals = B.deals.filter(q => q !== d);
        GT.earn(d.bonus, 'perks');
        W.rep = Math.min(100, W.rep + 0.4);
        GT.tell(`${big(d.who)} had a good week here and paid the bonus of ${m(d.bonus)}.`, 'good');
      }
    }
  };
  // How each deal is going, in words, by the last evening's figures.
  GT.dealNow = function (W, d) {
    const row = (W.daily || [])[W.daily.length - 1];
    return { last: row ? TERMS[d.term].now(row) : '', ok: !row || TERMS[d.term].ok(row, d.v), left: Math.max(0, d.until - GT.S.day), spare: SPARE - d.slips };
  };
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo || !GT.perksOpen(W) || !(W.daily || []).length) return;
    const B = box(W);
    for (let k = B.jobs.length; k < 3; k++) newJob(W);
    if (B.offers.length && B.by < S.day) {
      B.offers = [];
      GT.tell('The sponsors heard nothing and put their names on a bus instead.', 'info');
    }
    if (!B.offers.length && S.day - B.last >= 3 && R()() < 0.6) GT.askSponsors(W);
  });

  /* ---------- surprises ---------- */
  const purse = W => GT.costOf(45 * clamp(holes(W), 3, 18));
  const cash = (W, k) => {
    const v = round(purse(W) * Math.abs(k) * R().range(0.85, 1.2), 10) * Math.sign(k);
    if (!GT.free()) GT.earn(v, 'perks');
    GT.emit('money');
    return m(Math.abs(v));
  };
  const rep = (W, v) => {
    W.rep = clamp(W.rep + v, 0, 100);
  };
  const buzz = (W, v) => {
    W.buzz = Math.min(0.6, (W.buzz || 0) + v);
  };
  const cheer = v => {
    for (const g of GT.golfers || []) if (g.mood !== undefined) g.mood = clamp(g.mood + v, 0, 100);
  };
  const luck = p => R()() < p;
  // at: where it happens. Each choice does something and says what came of it.
  const S1 = (key, at, title, text, ...picks) => ({ key, at, title, text, picks });
  const SURPRISES = [
    S1('dog', 'hole', 'A lost dog', 'A small dog has sat down on the green and will not move. It has a very expensive collar.',
      ['Look for the owner', W => (luck(0.7) ? `The owner is a judge, and cried. You have ${cash(W, 2.6)} and a card with a paw print.` : (rep(W, 0.5), 'The owner said thank you eleven times. That was all, but people saw.'))],
      ['Let it stay the day', () => (cheer(6), 'It carried balls back to people. Nobody has ever been so happy to lose one.')]),
    S1('tv', 'club', 'A television crew', '“We have a gap after the weather. Could we film here?” They have already put a light up.',
      ['Give them a tour', W => (buzz(W, 0.2), rep(W, 0.4), 'You were on for nine seconds. The telephone has not stopped, so expect a crowd for a few days.')],
      ['Charge them for it', W => `They looked surprised, and paid ${cash(W, 2.4)}.`]),
    S1('star', 'gate', 'Somebody famous', 'It is that actor, from the thing with the boat. They would rather not queue.',
      ['Let them go first', W => (cheer(-3), `The people behind grumbled. The actor left ${cash(W, 3)} in the tip jar.`)],
      ['Everybody waits here', W => (rep(W, 1), cheer(4), 'They waited, and signed everyone’s card while they did. It is all over the village.')]),
    S1('bus', 'gate', 'A bus has broken down', 'Forty people, one bus, and a driver on the telephone. They are looking at your clubhouse.',
      ['Sell them lunch', W => `Forty lunches and one sandwich for the driver: ${cash(W, 2.8)}.`],
      ['Give them tea and biscuits', W => (rep(W, 0.9), buzz(W, 0.08), 'They sang on the way out. Several have asked when they can come back.')]),
    S1('coin', 'hole', 'Beeping in the rough', 'Someone with a metal detector has found something under your fairway. “It could be Roman,” they say. “Or a tin.”',
      ['Dig it up', W => (luck(0.55) ? `A box of old coins! The museum pays ${cash(W, 4.4)}.` : `A tin. The turf cost ${cash(W, -0.7)} to put back.`)],
      ['Leave it be', W => (rep(W, 0.3), 'They left you half a pasty for being reasonable.')]),
    S1('ball', 'pond', 'The pond is full of balls', 'The water has gone down, and there are hundreds of golf balls on the bottom.',
      ['Fish them out and sell them', W => `Washed, sorted and sold: ${cash(W, 2.2)}.`],
      ['Give them to the children', W => (rep(W, 0.8), 'The village school has named a goldfish after you.')]),
    S1('ring', 'hole', 'Down on one knee', 'Somebody is proposing on the green, and the group behind is ready to play.',
      ['Hold everyone back', W => (cheer(5), rep(W, 0.4), `They said yes! Everyone clapped, and the family bought drinks: ${cash(W, 1.2)}.`)],
      ['Ask them to be quick', W => (luck(0.5) ? `“Yes!” in four seconds, a course record. They tipped you ${cash(W, 1.8)}.` : (rep(W, -0.5), 'The answer was yes, and the look you were given was not.'))]),
    S1('ace', 'hole', 'A hole in one, probably', 'A golfer swears it went straight in. Nobody saw. They would like it on the board.',
      ['Put it on the board', W => (cheer(3), luck(0.5) ? `They bought everybody a drink: ${cash(W, 1.9)}.` : 'They told the whole bar about it, twice, with actions.')],
      ['Ask for proof', W => (luck(0.4) ? (rep(W, 0.8), 'A greenkeeper saw it all. It was true, and now it is a legend.') : 'They went quiet and said it may have been a two.')]),
    S1('paint', 'hole', 'An easel on the fairway', 'A painter says the light is perfect just here, for about an hour.',
      ['Keep people off', W => (cheer(-2), `It sold before it was dry. Your share is ${cash(W, 2.6)}.`)],
      ['Ask for a picture of the club', W => (buzz(W, 0.12), 'It is in the post office window. People are asking where that is.')]),
    S1('van', 'club', 'An ice cream van', 'It plays half a tune and stops outside the clubhouse. “All right if I park here?”',
      ['For a share of it', W => `One in every three cones is yours: ${cash(W, 1.7)}.`],
      ['Free cones for everyone', W => (cheer(9), `The whole course went quiet, and then cheerful. It cost you ${cash(W, -0.6)}.`)]),
    S1('clubs', 'club', 'A box in the cellar', 'Behind the old chairs there is a set of wooden clubs, a hundred years old, wrapped in a newspaper.',
      ['Sell them', W => `A collector drove all night. ${cash(W, 3.2)}.`],
      ['Hang them in the bar', W => (rep(W, 1.1), 'Members bring people in just to look at them, and to say they are not for touching.')]),
    S1('goose', 'hole', 'A goose has a wallet', 'It is standing by the bunker with a wallet in its beak. It knows what it has.',
      ['Swap it for a sandwich', W => (rep(W, 0.4), `A fair trade. The owner gave you ${cash(W, 1.6)}.`)],
      ['Chase it', W => (luck(0.45) ? `You won. Nobody is sure how. ${cash(W, 2.4)} reward.` : (cheer(5), 'You did not win. Everyone on the course saw, and it has made their day.'))]),
    S1('film', 'hole', 'They want to blow up a bunker', 'A film company needs a small explosion. “Very small,” they say, holding their hands far apart.',
      ['Let them', W => (cheer(-4), `The sand came down by teatime. ${cash(W, 4)}.`)],
      ['Only if it is quiet', W => (buzz(W, 0.1), `They used a toy car instead and paid you ${cash(W, 1.4)}. The club is in the credits.`)]),
    S1('soup', 'club', 'The food critic', 'A quiet person in the corner is writing down everything about the soup.',
      ['Send out the best you have', W => (GT.house(W).food || luck(0.4) ? (buzz(W, 0.18), rep(W, 0.5), '“Worth getting lost for.” Tables are filling up.') : (rep(W, -0.4), '“Warm, in places.” A better kitchen would have helped.'))],
      ['Pretend not to notice', W => (luck(0.5) ? (rep(W, 0.5), '“Honest food, served by people who did not stare.”') : `They left a normal tip: ${cash(W, 0.8)}.`)]),
  ]; // prettier-ignore
  const eventOf = key => SURPRISES.find(q => q.key === key);
  function spotFor(W, at) {
    const c = W.builds.find(b => b.type === 'club');
    if (at === 'gate') return { x: clamp(W.gate.x + 1, 2, GT.N - 3), y: clamp(W.gate.y - 5, 2, GT.N - 3) };
    if (at === 'club' && c) return { x: c.x + 2.5, y: c.y + 5 };
    const L = GT.openHoles(W);
    if (at === 'pond') {
      for (const h of L.slice().sort(() => R()() - 0.5)) for (const p of h.line) for (const d of [3, -3, 5, -5]) if (GT.inside(p.x + d, p.y) && GT.surfAt(W, p.x + d, p.y) === GT.SURF.WATER) return { x: p.x + d, y: p.y, hole: h.id };
      return null;
    }
    const h = L.length && R().pick(L);
    if (!h) return null;
    // Beside the line of the hole, on dry land.
    for (let k = 0; k < 12; k++) {
      const p = h.line[Math.floor(h.line.length * R().range(0.5, 0.95))] || h.pin;
      if (GT.inside(p.x + 1.5, p.y + 0.5) && GT.surfAt(W, p.x + 1.5, p.y + 0.5) !== GT.SURF.WATER) return { x: p.x + 1.5, y: p.y + 0.5, hole: h.id };
    }
    return { x: h.pin.x, y: h.pin.y, hole: h.id };
  }
  // Something happens. key: which one, for tests. Gives the event, or null.
  GT.surprise = function (W, key) {
    const B = box(W);
    if (B.ev) return null;
    const L = SURPRISES.filter(q => (key ? q.key === key : !B.seen.includes(q.key))).sort(() => R()() - 0.5);
    for (const Q of L) {
      const p = spotFor(W, Q.at);
      if (!p) continue;
      B.ev = Object.assign({ key: Q.key, until: GT.S.played + GT.DAY * 0.9 }, p);
      B.seen = B.seen.concat(Q.key).slice(-9);
      GT.tell(`${Q.title}${p.hole ? ` on the ${GT.ordinal(W.holes.findIndex(h => h.id === p.hole) + 1)}` : ''}. Tap the yellow pin to see.`, 'ask', { x: p.x, y: p.y });
      GT.emit('perks', { W, ev: B.ev });
      return B.ev;
    }
    return null;
  };
  GT.ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  // {title, text, picks: [name, name]}, or null when there is nothing going on.
  GT.surpriseNow = W => {
    const ev = look(W).ev,
      Q = ev && eventOf(ev.key);
    return Q ? { ev, title: Q.title, text: Q.text, picks: Q.picks.map(p => p[0]) } : null;
  };
  const later = W => {
    box(W).next = GT.S.played + GT.DAY * R().range(0.8, 1.7);
  };
  GT.answerSurprise = function (W, k) {
    const q = look(W).ev,
      Q = q && eventOf(q.key);
    if (!Q || !Q.picks[k]) return { ok: false, why: 'It is over.' };
    const said = Q.picks[k][1](W);
    W.perks.ev = null;
    W.stats.surprises = (W.stats.surprises || 0) + 1;
    later(W);
    GT.emit('perks', { W });
    return { ok: true, said };
  };
  let beat = 0;
  GT.systems.push({
    name: 'perks',
    reset() {
      beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 1) return;
      beat = 0;
      const S = GT.S;
      if (S.demo) return;
      if (W.perks) checkJobs(W);
      if (holes(W) < 3 || S.day < 3) return;
      const B = box(W);
      if (B.ev && S.played > B.ev.until) {
        B.ev = null;
        later(W);
        GT.emit('perks', { W });
      }
      if (!B.next || B.next > S.played + GT.DAY * 3) later(W);
      if (!B.ev && S.played >= B.next && S.tod > 8.5 && S.tod < 16 && !(W.event && W.event.state === 'live')) if (!GT.surprise(W)) later(W);
    },
  });

  /* ---------- while you are away ---------- */
  const AWAY = { min: 20, day: 4, most: 2 }; // minutes before it counts, hours for one day's profit, and days at the most
  // What the club makes on an ordinary day: the middle one of the last five, without prizes and gifts.
  function ordinary(S) {
    const L = S.ledger.slice(-5).map(d => d.net - ['event', 'prize', 'other', 'perks', 'party'].reduce((a, k) => a + Math.max(0, (d.cats || {})[k] || 0), 0));
    return L.length < 3 ? 0 : L.sort((a, b) => a - b)[L.length >> 1];
  }
  GT.usualDay = ordinary;
  // {sum, hours, full: true when the club could not have made more}, or null.
  GT.awayPay = function (S, ms) {
    if (!S || S.demo || S.mode === 'sandbox' || S.flags.broke || !(ms > AWAY.min * 60000)) return null;
    const hours = ms / 3600000,
      days = Math.min(AWAY.most, hours / AWAY.day),
      sum = Math.round((ordinary(S) * days) / 10) * 10;
    return sum > 0 ? { sum, hours, full: days >= AWAY.most } : null;
  };
  GT.takeAway = function (S, ms) {
    const q = GT.awayPay(S, ms);
    if (q) {
      GT.earn(q.sum, 'perks');
      GT.emit('money');
    }
    return q;
  };

  /* ---------- from a save ---------- */
  GT.goodPerks = function (o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return undefined;
    const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d),
      list = v => (Array.isArray(v) ? v : []).filter(q => q && typeof q === 'object'),
      own = (T, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(T, k),
      deal = d => {
        const c = own(TERMS, d.term) && GT.COMPANIES.find(q => q.name === d.who);
        if (!c) return null;
        const q = { who: c.name, col: c.shirt, term: d.term, v: num(d.v, 0, 1e6, 0), hard: !!d.hard, pay: num(d.pay, 0, 1e6, 0), bonus: num(d.bonus, 0, 1e6, 0), slips: num(d.slips, 0, 9, 0) };
        for (const k of ['hole', 'from', 'until', 'bad']) if (Number.isInteger(d[k])) q[k] = d[k];
        return q;
      };
    const out = fresh();
    out.jobs = list(o.jobs)
      .filter((j, i, L) => own(JOBS, j.key) && L.findIndex(q => q.key === j.key) === i)
      .slice(0, 3)
      .map(j => ({ key: j.key, need: num(j.need, 1, 1e7, 1), had: num(j.had, -1e7, 1e7, 0), pay: num(j.pay, 0, 1e6, 0), done: !!j.done }));
    if (own(JOBS, o.old)) out.old = o.old;
    for (const k of ['swap', 'by', 'last']) out[k] = num(o[k], -9, 1e7, out[k]);
    out.next = num(o.next, 0, 1e12, 0);
    out.offers = list(o.offers).map(deal).filter(Boolean).slice(0, 2);
    out.deals = list(o.deals).map(deal).filter(d => d && Number.isInteger(d.until)).slice(0, 3);
    out.seen = (Array.isArray(o.seen) ? o.seen : []).filter(k => typeof k === 'string' && eventOf(k)).slice(-9);
    const e = o.ev;
    if (e && typeof e === 'object' && typeof e.key === 'string' && eventOf(e.key) && GT.inside(e.x, e.y)) {
      out.ev = { key: e.key, until: num(e.until, 0, 1e12, 0), x: e.x, y: e.y };
      if (Number.isInteger(e.hole)) out.ev.hole = e.hole;
    }
    return out;
  };
})();
