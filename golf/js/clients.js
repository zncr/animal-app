/* The three kinds of guest that the skill tree opens the door to: easygoing people, serious golfers and people with money.
 * A skill opens the door (GT.skill). How many walk through it is up to the course: GT.clientFit(W) says how well it suits each kind and why.
 * No course suits everybody, since what the serious ones want is what the easygoing ones do not.
 *
 * A golfer of one of these kinds has g.sort = 'easy', 'serious' or 'business'. W.guests = { w: week, n: { sort: people this week }, was: last week }. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp;
  const SORTS = (GT.SORTED = {
    easy: { name: 'Easygoing', one: ['Out for a cheerful day', 'On holiday', 'New to golf', 'Here with the family'] },
    serious: { name: 'Serious', one: ['Here for a proper test', 'A low handicap, and says so', 'Practising for a tournament'] },
    business: { name: 'Business', one: ['Here on expenses', 'Somebody important', 'Has a car with a driver in it'] },
  });
  const KEYS = Object.keys(SORTS),
    PULL = [0, 0.12, 0.21, 0.32]; // how many more golfers a course that suits them perfectly gets, by step

  /* ---------- buildings ---------- */
  Object.assign(GT.BUILDS, {
    play: { name: 'Adventure playground', w: 4, d: 4, cost: [12000], keep: [55], star: [2], pull: 15, take: [9], look: 0.5, only: 1, skill: { key: 'easy', n: 2 }, line: 'A tower, a slide and a rope bridge. Parents get a whole coffee while it is still hot.' },
    lounge: { name: 'Private lounge', w: 4, d: 3, cost: [36000], keep: [150], star: [3], take: [0], look: 0.4, only: 1, skill: { key: 'business', n: 2 }, line: 'Deep chairs, good carpets and a door that closes. Wealthy guests spend more here, and companies pay a quarter more.' },
  });
  const has = (W, t) => W.builds.some(b => b.type === t),
    level = W => W.builds.reduce((a, b) => (b.type === 'club' ? Math.max(a, b.lvl || 0) : a), 0);
  const canBuild = GT.canBuild;
  GT.canBuild = function (W, type, x, y, rot) {
    const T = GT.BUILDS[type];
    return T && T.skill && !GT.skillOpen(T.skill) ? `Needs a skill: ${GT.skillWords(T.skill)}.` : canBuild(W, type, x, y, rot);
  };

  /* ---------- how well the course suits them ---------- */
  const part = (name, share, v, tip) => ({ name, share, v: clamp(Number.isFinite(v) ? v : 0, 0, 1), tip });
  let kept = { key: '', at: -9, fit: null };
  // { easy: { v: 0 to 1, parts: [{ name, share, v, tip }] }, serious: ..., business: ... }
  GT.clientFit = function (W) {
    const S = GT.S,
      L = GT.openHoles(W),
      key = [W.id, W.rev, L.length, W.fee, W.cut, W.stars].join();
    if (kept.key === key && S.played - kept.at < 4 && S.played >= kept.at) return kept.fit;
    const n = L.length || 1,
      sum = f => L.reduce((a, h) => a + f(h), 0) / n,
      tough = GT.courseMarks(W).tough || 3,
      len = sum(h => h.len),
      wet = sum(h => (h.rate ? h.rate.water : 0)),
      grass = L.length ? GT.courseCondition(W) : 0,
      waits = L.map(h => (GT.waitAt ? GT.waitAt(h) : null)).filter(v => v !== null),
      wait = waits.length ? waits.reduce((a, v) => a + v, 0) / waits.length : 12,
      H = GT.house ? GT.house(W) : { food: 0, seat: 0 },
      cut = W.cut === undefined ? 1 : W.cut,
      loo = has(W, 'toilet') || has(W, 'cafe') || level(W) > 0,
      food = has(W, 'snack') || has(W, 'cafe') || level(W) > 0,
      few = L.length ? Math.min(1, L.length / 6) : 0;
    const sets = {
      easy: [
        part('Gentle holes', 0.28, (5.2 - tough) / 2.8, 'Easier holes suit them: wide fairways, fewer bunkers.'),
        part('Short holes', 0.14, (43 - len) / 16, 'A few more short holes would suit them.'),
        part('Dry holes', 0.18, 1 - wet * 2.6, 'Less water in the way would save them a fortune in balls.'),
        part('Food and toilets', 0.18, (food ? 0.5 : 0) + (loo ? 0.5 : 0), food ? 'They need toilets.' : 'They need something to eat out on the course.'),
        part('Things for the family', 0.22, (has(W, 'play') ? 0.55 : 0) + (has(W, 'crazy') ? 0.45 : 0) + (has(W, 'putt') ? 0.2 : 0), has(W, 'crazy') ? 'An adventure playground would bring them in.' : 'Crazy golf or a practice green would bring them in.'),
      ],
      serious: [
        part('Hard holes', 0.36, (tough - 2.2) / 2.6, 'They want harder holes: longer, narrower, with sand and water in play.'),
        part('Fast greens', 0.16, [0, 0.45, 1][cut], 'Cut the greens faster, under Staff.'),
        part('Good grass', 0.2, (grass - 0.5) / 0.32, 'Better grass would impress them. More greenkeepers would help.'),
        part('Long holes', 0.12, (len - 27) / 12, 'They like a hole they have to hit twice, properly.'),
        part('A full round', 0.16, L.length / 18, 'They want more holes.'),
      ],
      business: [
        part('The clubhouse', 0.26, level(W) / 3, 'A better clubhouse is what they look at first.'),
        part('Food and seating', 0.24, (H.food + H.seat) / 5, 'Better food and seating, under Clubhouse.'),
        part('No waiting', 0.18, 1 - (wait - 8) / 30, 'They hate queues. Longer gaps between tee times would help.'),
        part('Tidy grass', 0.14, (grass - 0.45) / 0.35, 'The grass should look as if somebody ironed it.'),
        part('Little comforts', 0.18, (has(W, 'lounge') ? 0.5 : 0) + (has(W, 'buggy') ? 0.35 : 0) + (has(W, 'fount') ? 0.25 : 0), has(W, 'buggy') ? 'A private lounge would make them stay.' : 'Buggies would please them.'),
      ],
    };
    const fit = {};
    for (const k of KEYS) fit[k] = { v: few * sets[k].reduce((a, q) => a + q.share * q.v, 0), parts: sets[k] };
    kept = { key, at: S.played, fit };
    return fit;
  };
  // Below this the course hardly interests them at all.
  const LEAST = 0.22;
  GT.clientPull = function (W, key) {
    const n = GT.skill(key);
    if (!n || !GT.openHoles(W).length) return 0;
    return PULL[n] * clamp((GT.clientFit(W)[key].v - LEAST) / (0.85 - LEAST), 0, 1);
  };
  const UP = { easy: 'Families and holidaymakers like it here.', serious: 'Good players come for a proper test.', business: 'Wealthy guests like the comfort.' },
    DOWN = { easy: 'Families want an easier day out than this.', serious: 'Serious golfers find little to test them here.', business: 'Wealthy guests want more comfort than this.' };
  // For the reasons why people come or stay away (club.js).
  GT.clientReasons = W =>
    KEYS.filter(k => GT.skill(k)).map(k => {
      const v = GT.clientPull(W, k);
      return { key: k, by: 1 + v, up: UP[k], down: '', least: 0.02, none: v < 0.01 ? DOWN[k] : '' };
    });

  /* ---------- who comes ---------- */
  const box = W => {
    const w = Math.floor(GT.S.day / GT.WEEK),
      o = W.guests;
    if (o && o.w === w && o.n) return o;
    return (W.guests = { w, n: { easy: 0, serious: 0, business: 0, all: 0 }, was: o && o.w === w - 1 && o.n ? o.n : null });
  };
  // {now: {sort: people so far this week, all}, was: the week before or null}
  GT.guestsBySort = W => { const q = box(W); return { now: q.n, was: q.was }; }; // prettier-ignore
  const SUITS = ['#2b2f3a', '#3b4a6b', '#5a4a42', '#f4f1e8'],
    BRIGHT = ['#ff8a3d', '#ffd23f', '#6ecb63', '#4fb7e6', '#ff8fbb'];
  // A new group of visitors, as they come through the gate. Some of them belong to one of these kinds, and then all of them do.
  GT.sortGroup = function (W, L) {
    if (GT.S.demo || !L.length) return L;
    const P = KEYS.map(k => [k, GT.clientPull(W, k)]).filter(q => q[1] > 0);
    if (!P.length) return L;
    // Dice of its own, so that a club without these skills goes on just as it would have.
    const r = GT.rng(GT.hash(`${W.seed}.${GT.S.day}.${GT.S.tod.toFixed(3)}.${L[0].name || ''}${L[0].skill}.sort`)),
      all = 1 + P.reduce((a, q) => a + q[1], 0);
    let at = r() * all - 1;
    const pick = at < 0 ? null : P.find(q => (at -= q[1]) < 0);
    if (!pick) return L;
    const sort = pick[0],
      n = GT.skill(sort),
      one = r.pick(SORTS[sort].one);
    L.forEach((p, k) => {
      p.sort = sort;
      p.about = one;
      p.look = Object.assign({}, p.look);
      if (sort === 'easy') {
        p.skill = clamp(0.2 + r.normal() * 0.09, 0.03, 0.42);
        p.look.shirt = r.pick(BRIGHT);
        if (k && r() < 0.5) {
          p.look.kid = true;
          p.skill = 0.05 + r() * 0.12;
        }
      } else if (sort === 'serious') p.skill = clamp([0, 0.68, 0.76, 0.84][n] + r.normal() * 0.07, 0.55, 0.97);
      else {
        p.skill = clamp(0.42 + r.normal() * 0.13, 0.12, 0.8);
        p.look.shirt = r.pick(SUITS);
        p.look.pattern = 0;
      }
      p.reach = clamp(GT.reachOf(p.skill) + r.normal() * 0.03, p.look.kid ? 0.45 : 0.6, 1.25);
    });
    return L;
  };
  GT.on('arrive', ({ g }) => {
    if (!g || g.kind !== 'visitor' || GT.S.demo) return;
    const q = box(GT.W).n;
    q.all++;
    if (g.sort && q[g.sort] !== undefined) q[g.sort]++;
  });

  /* ---------- what they think of it ---------- */
  const think = (key, kind, d, rest, ...lines) => (GT.THOUGHTS[key] = { key, kind, d, rest, lines, last: -1 });
  think('justRight', 'happy', 3, 40, 'I have still got all my balls. This is my kind of golf.', 'Even I can play {hole}, and I have seen me play.', 'We are all smiling. Usually one of us is crying by now.');
  think('realTest', 'happy', 4, 40, '{hole} asked me a very hard question. I loved it.', 'Now that is a golf hole. It hates me.', '{hole} is brutal. I am telling all my friends.');
  think('tooSoft', 'cross', -2.5, 45, '{hole} would not frighten my grandmother. Little does.', 'I could play {hole} with an umbrella.', 'Pretty. I was hoping for something with teeth.');
  think('smooth', 'happy', 3, 45, 'Everything here just works. I must own something like it.', 'Nobody has made me wait. I hardly know what to do with my temper.', 'I may buy the place. How much is it?');
  think('beyondUs', 'cross', -3.5, 40, '{hole} is for people who practise.', 'The children have learned some new words on {hole}.', 'We came for a nice day out, and {hole} happened.');
  think('potted', 'cross', -1.5, 60, 'I went into that bunker as a younger person.', 'There is a ladder missing from that bunker.', 'I could hear them talking about me from up there.');
  think('playFun', 'happy', 5, 24, 'My daughter is king of the tower and is making laws.', 'I went down the slide. We shall not speak of the slide.', 'The children are worn out. This is the best club in the county.');
  const after = GT.feels.after;
  GT.feels.after = function (W, g, h, n) {
    const r = h.rate;
    if (!g.sort || !r) return after(W, g, h, n);
    const v = { hole: h.name };
    if (g.sort === 'easy') {
      if (r.tough > 4.6 && n >= h.par + 2) return GT.feel(g, 'beyondUs', undefined, v);
      if (r.tough < 3.4 && GT.R() < 0.4) return GT.feel(g, 'justRight', undefined, v);
    } else if (g.sort === 'serious') {
      if (r.tough > 4.2 && GT.R() < 0.6) return GT.feel(g, 'realTest', undefined, v);
      if (r.tough < 2 && GT.R() < 0.4) return GT.feel(g, 'tooSoft', undefined, v);
    } else if (GT.condition(W, h) > 0.72 && g.waited < 12 && GT.R() < 0.3) return GT.feel(g, 'smooth', undefined, v);
    return after(W, g, h, n);
  };
  // Holidaymakers eat, and people with money buy the good wine, if they are enjoying themselves.
  GT.on('leave', ({ g }) => {
    const W = GT.W;
    if (!g || !g.sort || g.kind !== 'visitor' || !W || !GT.isHappy(g.mood)) return;
    const other = Math.max(0, (g.spent || 0) - (g.paid || 0));
    let more = 0;
    if (g.sort === 'easy' && GT.skill('easy') > 2) more = other * 0.5;
    else if (g.sort === 'business') more = ((g.paid || 0) * 0.35 + other * 0.5) * (has(W, 'lounge') ? 1.5 : 1);
    more = Math.round(more);
    if (more > 0) GT.earn(more, 'food');
  });

  /* ---------- companies ---------- */
  const hire = GT.roomHire,
    lookFor = GT.companyLooks;
  if (hire) GT.roomHire = W => Math.round(hire(W) * (has(W, 'lounge') ? 1.9 : 1) + (has(W, 'lounge') ? 150 : 0));
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo) return;
    // They ring more often once somebody has manners.
    if (GT.skill('business') && lookFor && !GT.companiesWhyNot(W) && GT.R() < 0.14 + 0.05 * GT.skill('business')) GT.companyLooks(W);
    // And one of them may want the whole place.
    if (GT.skill('business') > 2 && !(W.fete && W.fete.ask) && level(W) > 0 && GT.openHoles(W).length >= 6 && S.day - ((W.fete && W.fete.last) || -9) >= 3 && GT.R() < 0.16) GT.askParty(W, { kind: 'private' });
  });
})();
