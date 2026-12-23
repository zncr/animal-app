/* Tournaments, from a club day with a raffle to the major. Booking one, who comes to play, sending them round,
 * the leaderboard, a play-off if it is needed, tickets and fame, and the champion's place in the record book.
 * The two small ones are played off handicap, so that anyone can win. The player can enter and play every hole, only the last
 * three, or none: when the player has the club in hand everyone else plays on paper beside them, one hole at a time. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v),
    lower = s => s.toLowerCase();

  /* star: rating needed. cost: paid when it is booked, with the purse in it. tickets: price of one. crowd: people who come to
   * watch on a fine day at a well known club. sponsor: what sponsors pay. fame: most reputation it can bring, and upto: the
   * reputation it can no longer add to, because everyone who follows such things knows you already. gap: days before
   * the same one can be held again. grass: condition the committee asks for. skill: from the weakest player to the best.
   * net: played off handicap. own: for members only, and the fewest it takes. entry: what each of them pays to play. */
  GT.EVENTS = [
    {
      key: 'club',
      name: 'Club day',
      star: 1,
      holes: 9,
      days: 1,
      cost: 900,
      purse: 300,
      field: 9,
      tickets: 4,
      crowd: 110,
      sponsor: 250,
      fame: 3,
      upto: 45,
      gap: 10,
      grass: 0,
      net: true,
      skill: [0.15, 0.5],
      line: 'Locals, a raffle and a very small cup.',
    },
    {
      key: 'champs',
      name: 'Club championship',
      star: 2,
      holes: 9,
      days: 1,
      cost: 600,
      purse: 0,
      field: 24,
      tickets: 0,
      crowd: 60,
      sponsor: 0,
      entry: 20,
      fame: 2,
      upto: 60,
      gap: 28,
      grass: 0,
      net: true,
      own: 8, // only members play, and at least this many
      skill: [0.05, 0.95],
      line: 'Members only, once a year. The winner’s name goes on the honours board.',
    },
    {
      key: 'cup',
      name: 'Local cup',
      star: 2,
      holes: 9,
      days: 1,
      cost: 5000,
      purse: 2000,
      field: 18,
      tickets: 8,
      crowd: 380,
      sponsor: 1800,
      fame: 5,
      upto: 60,
      gap: 12,
      grass: 45,
      net: true,
      skill: [0.35, 0.72],
      line: 'The best golfers of nine villages, and their mothers.',
    },
    {
      key: 'county',
      name: 'County open',
      star: 3,
      holes: 9,
      days: 1,
      cost: 18000,
      purse: 9000,
      field: 27,
      tickets: 13,
      crowd: 1150,
      sponsor: 6500,
      fame: 7,
      upto: 74,
      gap: 14,
      grass: 58,
      skill: [0.6, 0.88],
      line: 'Real professionals, a tent with a carpet, and a man with a radio.',
    },
    {
      key: 'national',
      name: 'National championship',
      star: 4,
      holes: 18,
      days: 2,
      cost: 60000,
      purse: 32000,
      field: 36,
      tickets: 19,
      crowd: 1700,
      sponsor: 18000,
      fame: 9,
      upto: 88,
      gap: 21,
      grass: 66,
      skill: [0.8, 0.97],
      line: 'Two days, grandstands, and people whispering into microphones.',
    },
    {
      key: 'major',
      name: 'The major',
      star: 5,
      holes: 18,
      days: 2,
      cost: 160000,
      purse: 90000,
      field: 45,
      tickets: 30,
      crowd: 4300,
      sponsor: 60000,
      fame: 12,
      upto: 100,
      gap: 28,
      grass: 74,
      skill: [0.88, 1],
      line: 'The one everybody has heard of. This is what the shed was for.',
    },
    {
      key: 'world',
      name: 'World championship',
      star: 5,
      holes: 18,
      rounds: 2, // each hole twice, over four days
      days: 4,
      cost: 0,
      purse: 120000,
      field: 48,
      tickets: 18,
      crowd: 4600,
      sponsor: 110000,
      fame: 14,
      upto: 115,
      gap: 28,
      grass: 0,
      bid: true, // not to be booked: world.js puts it on
      skill: [0.9, 1],
      line: 'Four days, the best players in the world, and Morag in a tie.',
    },
  ];
  const typeOf = key => GT.EVENTS.find(T => T.key === key);
  const the = T => 'the ' + lower(T.name).replace(/^the /, '');
  // Handicaps live in me.js. The plain sums here are only for when it is not there.
  const hcpOf = p => (p.you && GT.handicap ? GT.handicap() : GT.hcpOf ? GT.hcpOf(p.skill) : Math.round(GT.lerp(34, -3, p.skill)));
  const given = (p, holes) => Math.round(GT.shotsFor ? GT.shotsFor(p.hcp || 0, holes) : ((p.hcp || 0) * holes) / 18);
  const PRIZES = [0.4, 0.2, 0.12, 0.08, 0.06, 0.05, 0.04, 0.03, 0.01, 0.01];

  /* ---------- would it go well ---------- */
  const cutOf = W => (W.cut === undefined ? 1 : W.cut);
  const CUT = ['slow', 'neither slow nor fast', 'fast'];
  // Enough toilets and food for the number of holes: 1 is plenty.
  function places(W, need) {
    const n = W.builds.filter(b => (GT.BUILDS[b.type].need || []).includes(need) && !(b.type === 'club' && !b.lvl)).length;
    return clamp(n / Math.max(1, GT.openHoles(W).length / 6), 0, 1);
  }
  const DRY = { rain: 0.5, storm: 0.1, fog: 0.7, frost: 0.6, snow: 0 };
  // A mark out of 100 for holding a tournament here: grass, holes, comfort and the weather. notes say what helped and what hurt.
  // key: which tournament, since the big ones also have an opinion about the greens.
  GT.eventOutlook = function (W, sky, key) {
    const g = GT.courseCondition ? GT.courseCondition(W) : 0.9,
      all = GT.courseMarks ? GT.courseMarks(W).all : 6,
      loos = places(W, 'toilet'),
      food = places(W, 'food'),
      dry = DRY[sky || 'sun'] === undefined ? 1 : DRY[sky || 'sun'],
      notes = [],
      say = (up, text) => notes.push({ up, text });
    if (g > 0.85) say(true, 'The greens were a credit to the club.');
    else if (g < 0.62) say(false, 'The grass was in a poor state.');
    if (all > 6.4) say(true, 'The holes made for exciting golf.');
    else if (all < 5) say(false, 'The holes were rather dull for a tournament.');
    if (loos < 0.7) say(false, 'The queue for the toilets was longer than the last hole.');
    if (food < 0.7) say(false, 'There was hardly anything to eat.');
    if (loos >= 1 && food >= 1) say(true, 'Everyone was well fed and comfortable.');
    if (dry < 0.6) say(false, 'The weather did not help.');
    if (likesFast(key) && cutOf(W) === 2) say(true, 'The committee loved the fast greens.');
    if (likesFast(key) && cutOf(W) === 0) say(false, 'The committee found the greens much too slow.');
    const all1 = Math.round(45 * clamp((g - 0.4) / 0.48, 0, 1) + 25 * clamp((all - 3.8) / 3.2, 0, 1) + 10 * loos + 10 * food + 10 * dry);
    if (key !== 'world') return { mark: all1, notes };
    // Here the getting ready counts for almost half.
    const ready = GT.worldReady(W);
    say(ready > 0.9, ready > 0.9 ? 'Everything was ready, down to the last flag.' : 'Not everything was ready.');
    return { mark: Math.round(all1 * 0.58 + 42 * ready), notes };
  };
  const likesFast = key => !!key && typeOf(key).star > 2;
  GT.WELL = 65; // the mark the major needs before anyone calls it a success
  // What the committee would like to see, and whether it is so: [{text, done}]. None of it stops anybody from booking.
  GT.eventWishes = function (W, key) {
    const g = Math.round((GT.courseCondition ? GT.courseCondition(W) : 1) * 100),
      all = GT.courseMarks ? GT.courseMarks(W).all : 6,
      n = GT.openHoles(W).length,
      L = [
        { text: `Grass in 88% condition. Yours is ${g}%.`, done: g >= 88 },
        { text: `Holes worth 7 out of 10 taken together. Yours get ${all.toFixed(1)}.`, done: all >= 6.95 },
        {
          text: `A toilet and somewhere to eat for every six holes. You have ${GT.plural(n, 'hole')}.`,
          done: places(W, 'toilet') >= 1 && places(W, 'food') >= 1,
        },
      ];
    if (likesFast(key)) L.push({ text: `Fast greens. Yours are ${CUT[cutOf(W)]}.`, done: cutOf(W) === 2 });
    return L;
  };

  /* ---------- booking ---------- */
  const lastHeld = (W, key) => (W.held && W.held[key] ? W.held[key].day : -99);
  GT.eventWhyNot = function (W, key) {
    const T = typeOf(key);
    if (!T) return 'There is no such tournament.';
    if (T.bid) return 'They have to be asked, and to say yes.';
    if (W.stars < T.star && !GT.free()) return `Needs ${GT.plural(T.star, 'star')}.`;
    if (T.own && W.members.length < T.own) return `Needs ${T.own} members. You have ${W.members.length}.`;
    const n = GT.openHoles(W).length;
    if (n < T.holes) return `Needs ${T.holes} open holes. You have ${n}.`;
    if (W.event && W.event.state !== 'done')
      return W.event.state === 'live' ? 'One tournament at a time.' : `The ${lower(W.event.name).replace(/^the /, '')} is already booked.`;
    const wait = lastHeld(W, key) + T.gap - 3 - GT.S.day;
    if (wait > 0 && !GT.free()) return `You held one not long ago. Ask again in ${GT.plural(wait, 'day')}.`;
    const g = Math.round((GT.courseCondition ? GT.courseCondition(W) : 1) * 100);
    if (g < T.grass) return `The organisers want the grass in ${T.grass}% condition. Yours is ${g}%.`;
    if (!GT.can(T.cost)) return 'You cannot afford that yet.';
    return null;
  };
  GT.bookEvent = function (key, day) {
    const W = GT.W,
      S = GT.S,
      why = GT.eventWhyNot(W, key),
      T = typeOf(key),
      no = t => ({ ok: false, why: t });
    if (why) return no(why);
    day = Math.round(day);
    if (!(day >= S.day + 3)) return no('Players need at least three days’ notice.');
    if (day > S.day + 14) return no('That is too far off. Two weeks ahead is the most.');
    if (!GT.free() && day < lastHeld(W, key) + T.gap) return no('That is too soon after the last one.');
    for (let d = day; d < day + T.days; d++) if (GT.partyOn && GT.partyOn(W, d)) return no('There is a party here that day. Pick another.');
    for (let d = day; d < day + T.days; d++)
      if (W.biome === 'mountain' && GT.season(d) === 3) return no('The course is under snow in winter. Pick another day.');
    if (GT.worldClash && GT.worldClash(W, day, T.days)) return no('The world championship is coming, and the course needs a week’s rest before it.');
    GT.spend(T.cost, 'event');
    return GT.putOn(W, key, day);
  };
  // Put it in the diary. The money has been dealt with.
  GT.putOn = function (W, key, day) {
    const T = typeOf(key);
    const holes = GT.openHoles(W)
      .slice(0, T.holes)
      .map(h => h.id);
    W.event = {
      key,
      name: T.name,
      day,
      days: T.days,
      state: 'booked',
      holes,
      field: makeField(W, T),
      purse: T.purse,
      net: !!T.net,
      me: false,
      how: false,
      mark: 0,
    };
    clubPros(W, W.event);
    GT.tell(`${T.name.replace(/^The /, 'The ')} booked for ${GT.dateText(day)}. ${GT.plural(W.event.field.length, T.own ? 'member' : 'player')} have said yes.`, 'good');
    if (likesFast(key) && cutOf(W) !== 2) GT.tell(`The committee is fond of fast greens. Yours are ${CUT[cutOf(W)]}.`, 'info');
    GT.emit('event', { e: W.event, state: 'booked' });
    return { ok: true, event: W.event };
  };
  GT.cancelEvent = function () {
    const W = GT.W,
      e = W.event;
    if (!e || e.state !== 'booked') return { ok: false, why: e && e.state === 'live' ? 'It has already started.' : 'Nothing is booked.' };
    const T = typeOf(e.key),
      back = Math.round(T.cost / 4);
    W.event = null;
    GT.earn(back, 'event');
    W.rep = Math.max(0, W.rep - T.fame / 4);
    GT.tell(
      `${the(T).replace(/^t/, 'T')} is called off. ${back ? `${m(back)} of the deposit came back, and p` : 'P'}eople are talking.`,
      'bad',
    );
    GT.emit('event', { e, state: 'off' });
    return { ok: true, back };
  };
  /* The player joins in, changes how, or changes their mind. how: 'all' to play every hole, 'last' to play only the last three,
   * 'auto' to send their golfer round without them, false to stay out. Possible until the player's first ball of the day is hit. */
  GT.enterEvent = function (how) {
    const W = GT.W,
      e = W.event,
      S = GT.S;
    if (!e || e.state === 'done') return { ok: false, why: 'Nothing is booked.' };
    how = how === true ? 'all' : ['all', 'last', 'auto'].includes(how) ? how : false;
    const on = e.state === 'live',
      hand = byHand(e),
      me = e.field.find(p => p.you);
    if (how === (e.how || false)) return { ok: true };
    if (on && !me) return { ok: false, why: 'It has already started.' };
    if (on && how && (!hand || me.thru > dayNo(e) * perDay(e))) return { ok: false, why: 'You have already teed off.' };
    e.how = how;
    e.me = !!how;
    if (!how) {
      e.field = e.field.filter(p => !p.you);
      if (on) GT.tell(`You have stepped down from ${the(typeOf(e.key))}. The others play on without you.`, 'info');
    } else if (!me) e.field.push(entry({ id: 'you', name: S.me.name, look: { ...S.me }, you: true }));
    fitMe(e);
    if (on && hand && !byHand(e)) sendOut(W);
    news(W);
    return { ok: true };
  };
  // Is the player holding the club today? With 'last' that is only so on the last day.
  const byHand = e => !!e.me && (e.how === 'all' || (e.how === 'last' && dayNo(e) >= e.days - 1));
  // The player's golfer as good as training and clubs have made them.
  function fitMe(e) {
    const p = e.field.find(q => q.you),
      kit = GT.meKit ? GT.meKit() : {};
    if (p) {
      p.skill = kit.skill === undefined ? 0.4 : clamp(kit.skill, 0, 1);
      p.reach = (kit.reach || 0.9) * ((GT.CLUBSETS || [])[GT.S.me.clubs] || { reach: 1 }).reach;
      p.hcp = hcpOf(p);
    }
  }
  // A round the game played for the player counts towards their handicap as well. from: the first hole of it.
  function countRound(W, e, from) {
    const p = e.field.find(q => q.you);
    if (!p || !p.ids || !GT.addRound) return;
    const card = p.card.map((n, i) => ({ id: p.ids[i], par: (holeOf(W, p.ids[i]) || { par: 4 }).par, n }));
    GT.addRound({ name: e.name, card: card.slice(from), event: true, auto: true });
  }
  // Stop playing and let the game finish today's round. Works in the middle of a round, too.
  GT.finishEvent = function () {
    const q = mine();
    if (!q) return { ok: false, why: 'You are not playing in a tournament at the moment.' };
    const playing = GT.play && GT.play.on;
    fitMe(q.e);
    finishOnPaper(q.W);
    news(q.W);
    if (!playing) countRound(q.W, q.e, dayNo(q.e) * perDay(q.e)); // play.js counts the rounds it knows about
    GT.S.tod = Math.max(GT.S.tod, 17);
    endDay(q.W);
    if (playing && GT.play.stop) GT.play.stop();
    return { ok: true };
  };

  /* ---------- who plays ---------- */
  // The same few dozen professionals turn up year after year, so names on the leaderboard become familiar.
  let tour = { id: null, list: [] };
  function pros() {
    if (tour.id === GT.S.id) return tour.list;
    const r = GT.rng(GT.hash(GT.S.id + '.tour')),
      names = new Set(),
      list = [];
    while (list.length < 70) {
      const name = GT.personName(r);
      if (names.has(name)) continue;
      names.add(name);
      const look = GT.randomLook ? GT.randomLook(r) : null;
      list.push({ id: 'p' + list.length, name, look, skill: 0.5 + 0.5 * r(), long: r.normal() * 0.04 });
    }
    tour = { id: GT.S.id, list: list.sort((a, b) => b.skill - a.skill) };
    return tour.list;
  }
  const ownField = (W, T) => W.members.slice().sort((a, b) => b.skill - a.skill).slice(0, T.field).map(q => entry({ id: q.id, name: q.name, look: q.look, skill: q.skill, reach: q.reach, member: true }));
  function makeField(W, T) {
    if (T.own) return ownField(W, T);
    const r = GT.R,
      names = new Set(),
      out = [],
      put = p => {
        if (names.has(p.name) || out.length >= T.field) return;
        names.add(p.name);
        out.push(entry(p));
      },
      skill = () => GT.lerp(T.skill[0], T.skill[1], r());
    // Members play in the small ones. The last champion always comes back to defend the title.
    if (T.star < 3)
      for (const q of W.members
        .slice()
        .sort((a, b) => b.skill - a.skill)
        .slice(0, Math.floor(T.field / 3)))
        put({ id: q.id, name: q.name, look: q.look, skill: clamp(q.skill, T.skill[0], T.skill[1]), reach: q.reach, member: true });
    const last = GT.S.book.champs.find(c => c.key === T.key && !c.you),
      old = last && pros().find(p => p.name === last.name);
    if (T.star > 2) {
      if (old) put({ ...old, skill: Math.max(skill(), T.skill[1] - 0.02) });
      const L = pros().slice();
      while (out.length < T.field && L.length) {
        const p = L.splice(Math.floor(r() ** 1.5 * L.length), 1)[0];
        put({ ...p, skill: GT.lerp(T.skill[0], T.skill[1], clamp((p.skill - 0.5) * 2 * 0.8 + r() * 0.2, 0, 1)) });
      }
    }
    while (out.length < T.field) put(guest(T, out.length));
    return out;
  }
  // One line of the field. How far they hit goes with how good they are, and p.long is their own bit extra.
  const reachOf = skill => (GT.reachOf ? GT.reachOf(skill) : 0.7 + 0.45 * skill);
  const entry = p => {
    const q = { card: [], par: 0, total: 0, thru: 0, ...p };
    if (!q.reach) q.reach = Math.round((reachOf(q.skill || 0.4) + (q.long === undefined ? GT.R.normal() * 0.04 : q.long)) * 1000) / 1000;
    q.hcp = hcpOf(q);
    return q;
  };
  function guest(T, k) {
    const r = GT.R,
      p = GT.newPerson ? GT.newPerson(r) : { name: GT.personName(r), look: null };
    return { id: 'l' + k, name: p.name, look: p.look, skill: r.range(...T.skill) };
  }
  // The club's own professionals take the places of the weakest visitors. Asked again on the day, since pros come and go.
  function clubPros(W, e) {
    const L = GT.proField ? GT.proField(W) : [],
      T = typeOf(e.key);
    if (T.own) {
      e.field = ownField(W, T).concat(e.field.filter(p => p.you));
      return;
    }
    e.field = e.field.filter(p => !p.ours || L.some(q => q.id === p.id));
    for (const q of L) {
      if (e.field.some(p => p.id === q.id)) continue;
      const out = e.field.filter(p => !p.you && !p.ours && !p.member).sort((a, b) => a.skill - b.skill)[0];
      if (out && e.field.length >= T.field) e.field = e.field.filter(p => p !== out);
      e.field.push(entry({ ...q, ours: true }));
    }
    for (let k = 0; e.field.filter(p => !p.you).length < T.field; k++) e.field.push(entry(guest(T, `${GT.S.day}.${k}`)));
  }

  /* ---------- the board ---------- */
  const score = (e, p) => p.total - p.par - (e.net ? given(p, p.thru) : 0);
  let table = { e: null, at: -1, rows: [] },
    change = 0;
  const news = W => {
    change++;
    GT.emit('board', GT.board(W));
  };
  // Everyone, best first: {name, look, to, gross, thru, you, ours, pos}. to is the score that counts against par: after handicap where
  // that applies, and gross is without it. Those who have not started come last.
  GT.board = function (W) {
    const e = W && W.event;
    if (!e) return [];
    if (table.e === e && table.at === change) return table.rows;
    const rows = e.field.map(p => ({
      id: p.id,
      name: p.name,
      look: p.look,
      to: score(e, p),
      gross: p.total - p.par,
      hcp: p.hcp,
      thru: p.thru,
      you: !!p.you,
      ours: !!p.ours,
      member: !!p.member,
      won: e.champ === p.id,
    }));
    rows.sort((a, b) => b.won - a.won || (b.thru > 0) - (a.thru > 0) || a.to - b.to || b.thru - a.thru || (a.name < b.name ? -1 : 1));
    rows.forEach((q, i) => {
      const up = rows[i - 1];
      q.pos = up && up.to === q.to && !up.won && up.thru > 0 === q.thru > 0 ? up.pos : i + 1;
    });
    table = { e, at: change, rows };
    return rows;
  };

  /* ---------- the day itself ---------- */
  // What is happening today and is not worth saving: groups out on the course, or the clock for playing on paper.
  let day = null;
  const perDay = e => Math.ceil(e.holes.length / e.days),
    dayNo = e => GT.S.day - e.day;
  // The holes, by place in the list, that a player plays on one day. In the long ones half the field starts on the back nine.
  function todays(e, i, d) {
    const n = perDay(e),
      half = e.days > 1 && !e.field[i].you && i % 2 ? 1 : 0,
      from = ((d + half) % e.days) * n;
    return e.holes.slice(from, from + n);
  }
  GT.eventHoles = W => {
    const e = W.event;
    if (!e) return [];
    const n = perDay(e),
      d = clamp(dayNo(e), 0, e.days - 1);
    return e.holes.slice(d * n, d * n + n);
  };
  const due = e => perDay(e) * (dayNo(e) + 1);
  const holeOf = (W, id) => W.holes.find(h => h.id === id);

  function begin(W) {
    const e = W.event,
      T = typeOf(e.key);
    e.state = 'live';
    if (GT.clearCourse) GT.clearCourse(true);
    day = null;
    clubPros(W, e);
    fitMe(e);
    const size = Math.min(T.holes, e.holes.length); // one booked in an older game may be shorter
    e.holes = e.holes.filter(id => {
      const h = holeOf(W, id);
      return h && !h.wrong;
    });
    const rounds = T.rounds || 1;
    for (const h of GT.openHoles(W)) if (e.holes.length < size && !e.holes.includes(h.id)) e.holes.push(h.id);
    if (e.holes.length < size) {
      W.event = null;
      W.rep = Math.max(0, W.rep - T.fame / 2);
      GT.tell(`There are not enough open holes for ${the(T)}. The players have gone home, and they are not happy.`, 'bad');
      GT.emit('event', { e, state: 'off' });
      return;
    }
    for (let k = 1, L = e.holes.slice(); k < rounds; k++) e.holes = e.holes.concat(L);
    GT.tell(
      e.how === 'all'
        ? `${T.name} starts today, and you are playing.`
        : `${T.name} has begun. The course is closed to visitors${e.days > 1 ? ` for ${['', '', 'two', 'three', 'four'][e.days]} days` : ' today'}.`,
      'good',
    );
    startDay(W);
  }
  // Each morning either the player is asked to the tee (play: true in the event) or everyone is sent out.
  function startDay(W) {
    const e = W.event,
      hand = byHand(e);
    day = null;
    if (GT.setUpAll) GT.setUpAll(W);
    fitMe(e);
    // With only the last three to play, the holes before those are played on paper by everyone.
    if (hand && e.how === 'last') {
      const n = perDay(e),
        to = dayNo(e) * n + Math.max(0, n - 3);
      e.field.forEach((p, i) => {
        const L = todays(e, i, dayNo(e));
        while (p.thru < to) onPaper(W, p, L[p.thru - dayNo(e) * n]);
      });
      news(W);
    }
    GT.emit('event', { e, state: 'live', play: hand });
    if (!byHand(e) && W.event === e && !day) sendOut(W);
  }
  // Put today's players on the course in threes, one group to a tee, leaders together.
  function sendOut(W) {
    const e = W.event,
      d = dayNo(e);
    day = { d, left: 0, t: 0, played: 0, all: 0, walk: false };
    const orders = new Map();
    e.field.forEach((p, i) => {
      const key = todays(e, i, d).join();
      if (!orders.has(key)) orders.set(key, []);
      orders.get(key).push(p);
    });
    for (const L of orders.values()) L.sort((a, b) => a.total - a.par - (b.total - b.par));
    for (const [key, L] of orders) {
      const ids = key.split(',').map(Number),
        teams = Math.ceil(L.length / 3);
      for (let k = 0; k < teams; k++) {
        const three = L.slice(Math.floor((k * L.length) / teams), Math.floor(((k + 1) * L.length) / teams)),
          g = k % ids.length,
          order = ids.slice(g).concat(ids.slice(0, g)),
          done = three.map(p => p.thru - d * ids.length),
          at = Math.max(0, ...done);
        three.forEach((p, j) => {
          for (let q = Math.max(0, done[j]); q < at; q++) onPaper(W, p, order[q]);
        }); // after loading a game, players who were a hole behind catch up
        const rest = order.slice(at);
        if (!rest.length) continue;
        day.all += rest.length * three.length;
        const players = three.map(p => ({ name: p.name, look: p.look, skill: p.skill, reach: p.reach, memberId: p.member ? p.id : undefined, tees: GT.eventTees(e.key) }));
        const who = new Map(),
          group =
            GT.spawnGroup &&
            GT.spawnGroup({
              kind: 'pro',
              players,
              holes: rest,
              start: 0,
              nerve: k ? 1 : 1.06,
              onHole: (g, hole, n) => {
                const p = who.get(g) || three.find(q => q.name === g.name);
                if (p && W.event === e && e.state === 'live' && p.thru < due(e)) {
                  mark(W, p, hole.id ? hole : holeOf(W, hole), n);
                  news(W);
                }
              },
            });
        if (group) {
          day.walk = true;
          group.players.forEach((g, j) => {
            who.set(g, three[j]);
            if (three[j].you) g.you = true;
            if (three[j].ours) g.ours = true;
          });
        } else (day.paper = day.paper || []).push({ three, rest: rest.slice() });
      }
    }
    GT.pace = 0.5;
    news(W);
  }
  function mark(W, p, hole, n) {
    if (!hole) return;
    p.card.push(n);
    if (p.you) p.ids = (p.ids || []).concat(hole.id);
    p.par += hole.par;
    p.total += n;
    p.thru++;
    if (day) day.played++;
  }
  const onPaper = (W, p, id) => {
    const h = holeOf(W, id);
    if (h) mark(W, p, h, GT.playOut(W, { ...p, tees: GT.eventTees(W.event.key) }, h, GT.wind, GT.R, h.par + 5).n);
    else {
      p.card.push(4);
      p.par += 4;
      p.total += 4;
      p.thru++;
    }
  };
  // Bring everyone up to the end of the day without waiting for them.
  function finishOnPaper(W) {
    const e = W.event,
      d = dayNo(e);
    e.field.forEach((p, i) => {
      const L = todays(e, i, d);
      while (p.thru < due(e)) onPaper(W, p, L[p.thru - d * L.length]);
    });
  }

  // Slows or hurries the clock so that the last putt drops in the late afternoon.
  function tick(dt, W) {
    const e = W.event;
    if (!e || e.state !== 'live' || (day && day.over)) return;
    const tod = GT.S.tod;
    if (byHand(e)) {
      if (day && day.again) {
        day.again -= dt;
        if (day.again <= 0) {
          day.again = 0;
          GT.emit('event', { e, state: 'live', play: true });
        }
      }
      if (tod > 18 && !(GT.play && GT.play.on)) GT.finishEvent();
      return;
    }
    if (!day) return sendOut(W);
    day.t += dt;
    day.left -= dt;
    if (day.paper && day.left <= 0) {
      day.left = 14;
      for (const q of day.paper) {
        const id = q.rest.shift();
        if (id !== undefined) for (const p of q.three) onPaper(W, p, id);
      }
      news(W);
    }
    if (e.field.every(p => p.thru >= due(e))) return endDay(W);
    if (day.t > 5 && Math.floor(day.t / 2) !== Math.floor((day.t - dt) / 2)) {
      const f = day.played / day.all,
        need = f > 0.12 ? (day.t * (1 - f)) / f + 8 : 200,
        hours = 17.5 - tod;
      GT.pace = hours > 0 ? clamp((hours * GT.DAY) / (GT.SHUT - GT.OPEN) / need, 0.12, 1.4) : 0.1;
    }
    if (tod > 20) {
      finishOnPaper(W);
      if (GT.clearCourse) GT.clearCourse();
      news(W);
      endDay(W);
    }
  }

  // The last putt of the day: count the tickets, and on the last day find the champion.
  function endDay(W) {
    const e = W.event,
      T = typeOf(e.key),
      kind = GT.todaysWeather ? GT.todaysWeather(W).kind : 'sun',
      view = GT.eventOutlook(W, kind, e.key);
    day = { over: true };
    GT.pace = 1;
    const sky = { sun: 1.05, cloud: 1, rain: 0.65, storm: 0.4, fog: 0.8, frost: 0.7, snow: 0.3 }[kind],
      came = Math.round(T.crowd * (0.45 + W.rep * 0.0065) * sky * (0.75 + view.mark / 300) * (1 + 0.1 * (T.own ? 0 : GT.seats ? GT.seats(W) : 0))),
      stalls = W.builds.filter(b => (GT.BUILDS[b.type].need || []).includes('food')).length;
    const tickets = came * T.tickets + (T.entry && !dayNo(e) ? T.entry * e.field.filter(p => !p.you).length : 0),
      food = Math.round(came * 2.6 * W.food * clamp(0.5 + stalls * 0.18, 0, 1.4)),
      sponsor = Math.round(T.sponsor / T.days);
    GT.earn(tickets, 'event');
    GT.earn(sponsor, 'event');
    GT.earn(food, 'food');
    e.mark = (e.mark || 0) + view.mark / e.days;
    e.crowd = (e.crowd || 0) + came;
    e.took = (e.took || 0) + tickets + sponsor + food;
    e.notes = view.notes;
    if (dayNo(e) < e.days - 1) {
      const top = GT.board(W)[0];
      GT.tell(
        `${e.days > 2 ? `Day ${dayNo(e) + 1} of ${e.days} of` : 'Halfway through'} ${the(T)}, ${top.you ? 'you lead' : top.name + ' leads'} at ${par(top.to)}. ${came.toLocaleString('en-US')} people came to watch.`,
        'info',
      );
      GT.emit('event', { e, state: 'night' });
      return;
    }
    crown(W, e, T);
  }
  const par = to => (to === 0 ? 'level par' : to < 0 ? `${-to} under` : `${to} over`);

  function crown(W, e, T) {
    const S = GT.S;
    let rows = GT.board(W),
      tied = rows.filter(q => q.to === rows[0].to),
      extra = 0;
    const tie = tied.map(q => e.field.find(p => p.id === q.id)),
      last = holeOf(W, e.holes[e.holes.length - 1]);
    // A play-off: the last hole again and again until one of them is better than the rest.
    let L = tie.slice();
    while (L.length > 1 && extra < 12 && last) {
      extra++;
      const n = L.map(p => GT.playOut(W, { ...p, tees: GT.eventTees(e.key) }, last, GT.wind, GT.R, 10).n),
        low = Math.min(...n);
      L = L.filter((p, i) => n[i] === low);
    }
    const champ = L[0],
      to = score(e, champ),
      next = rows.find(q => q.id !== champ.id),
      by = next ? next.to - to : 0;
    e.champ = champ.id;
    e.state = 'done';
    change++;
    rows = GT.board(W);
    e.mark = Math.round(e.mark);
    W.held = W.held || {};
    const h = (W.held[e.key] = W.held[e.key] || { n: 0, day: 0, best: 0 });
    h.n++;
    h.day = S.day;
    h.best = Math.max(h.best, e.mark);
    const again = S.book.champs.find(c => c.key === e.key && c.name === champ.name);
    S.book.champs.unshift({
      day: S.day,
      key: e.key,
      event: T.name,
      name: champ.name,
      to,
      gross: champ.total - champ.par,
      net: !!e.net,
      you: !!champ.you,
      ours: !!champ.ours,
      at: W.name,
      site: W.id,
    });
    const how = extra ? `after a play-off over ${GT.plural(extra, 'hole')}` : by > 1 ? `${by} shots clear` : 'by a single shot',
      at = par(to) + (e.net ? ' after handicap' : '');
    GT.tell(`${champ.you ? 'You win' : champ.name + ' wins'} ${the(T)} at ${at}, ${how}.${again && !champ.you ? ' Again.' : ''}`, 'good');
    const q = W.members.find(x => x.id === champ.id);
    if (T.own) GT.tell(`${champ.you ? 'Your name' : champ.name + '’s name'} goes on the honours board, in gold paint.`, 'good');
    if (q) {
      q.mood = Math.min(100, q.mood + 20);
      if (!T.own) GT.tell(`${q.name} is one of your own members. There will be no living with them.`, 'good');
    }
    if (rows.some(p => p.ours && p.pos <= 3)) W.stats.podiums = (W.stats.podiums || 0) + 1;
    if (champ.ours) GT.tell(`${champ.name} is your own professional. The shop has sold out of photographs.`, 'good');
    const me = rows.find(r => r.you);
    if (me) {
      const sum = Math.round(T.purse * (PRIZES[me.pos - 1] || 0));
      if (sum) {
        GT.earn(sum, 'prize');
        GT.tell(`You came ${place(me.pos)} and won ${m(sum)}.`, 'good');
      }
      if (champ.you) S.book.wins.unshift({ day: S.day, event: T.name, to });
      if (e.how === 'auto') countRound(W, e, 0);
    }
    const went = clamp((e.mark - 42) / 45, -0.7, 1);
    const pleased = likesFast(e.key) ? [0.88, 1, 1.12][cutOf(W)] : 1; // fast greens are worth a little extra fame at the big ones
    e.fame = Math.round(T.fame * (went > 0 ? went * pleased * clamp((T.upto - W.rep) / 15, 0, 1) : went) * 10) / 10;
    W.rep = clamp(W.rep + e.fame, 0, 100);
    if (e.fame > 0) W.hype = Math.min(0.4, (W.hype || 0) + T.star * 0.05 * clamp(e.mark / 80, 0, 1));
    const bad = e.notes.find(n => !n.up),
      good = e.notes.find(n => n.up);
    const well = e.fame >= 0,
      verdict = well ? (good ? good.text : 'It went smoothly.') : bad ? bad.text : 'It could have gone better.';
    GT.tell(`${e.crowd.toLocaleString('en-US')} people came and spent ${m(e.took)}. ${verdict}`, well ? 'good' : 'bad');
    GT.emit('event', { e, state: 'done' });
    if (e.key === 'major') {
      if (e.mark >= GT.WELL) {
        if (!S.flags.won) {
          S.flags.won = S.day + 1;
          GT.tell(`You have hosted the major, and hosted it well. ${S.name} is on the map for good.`, 'good');
          GT.emit('event', { e, state: 'won' });
        }
      } else GT.tell(`The papers were not kind about the major. ${bad ? bad.text + ' ' : ''}Put that right and ask for it again.`, 'bad');
    }
  }
  const place = n =>
    ({ 1: 'first', 2: 'second', 3: 'third' })[n] ||
    n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

  /* ---------- when the player is in it ---------- */
  const mine = () => {
    const W = GT.W,
      e = W && W.event;
    return e && e.state === 'live' && byHand(e) && !(day && day.over) ? { W, e, me: e.field.find(p => p.you) } : null;
  };
  GT.on('played', d => {
    const q = mine();
    if (!q || !d || !d.hole || q.me.thru >= due(q.e) || !GT.eventHoles(q.W).includes(d.hole.id) || (GT.play && GT.play.event === false)) return;
    mark(q.W, q.me, d.hole, d.n);
    const n = dayNo(q.e);
    q.e.field.forEach((p, i) => {
      const L = todays(q.e, i, n),
        k = p.thru - n * L.length;
      if (!p.you && p.thru < due(q.e)) onPaper(q.W, p, L[k]);
    });
    news(q.W);
  });
  GT.on('roundOver', d => {
    const q = mine();
    if (!q || (d && d.event === false)) return;
    if (q.me.thru < due(q.e)) {
      q.e.field = q.e.field.filter(p => !p.you);
      q.e.me = false;
      q.e.how = false;
      GT.tell('You left before the end, so your card does not count.', 'info');
    }
    finishOnPaper(q.W);
    news(q.W);
    GT.S.tod = Math.max(GT.S.tod, 17);
    endDay(q.W);
  });

  // The club calls this before it counts the day's takings, so that nothing is left hanging overnight.
  GT.closeEventDay = function () {
    const W = GT.W,
      e = W.event;
    if (e && e.state === 'live' && !(day && day.over)) {
      fitMe(e);
      finishOnPaper(W);
      endDay(W);
    }
    GT.pace = 1;
  };
  GT.on('dayStart', d => {
    const W = GT.W,
      e = W && W.event;
    if (!e) return;
    if (e.state === 'booked' && d >= e.day) {
      e.day = d;
      begin(W);
    } else if (e.state === 'live') startDay(W);
  });
  GT.systems.push({
    name: 'events',
    step: tick,
    // After loading a game in the middle of a tournament the groups go out again from where they were.
    reset(W) {
      GT.pace = 1;
      const e = W.event,
        over = e && e.state === 'live' && e.field.every(p => p.thru >= due(e));
      day = over ? { over: true } : e && e.state === 'live' && byHand(e) ? { again: 1.5 } : null;
      table.e = null;
    },
  });
})();
