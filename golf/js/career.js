/* What belongs to the player and not to a club: skill points, the skill tree, the clubs that were sold, and the trophies of the young golfers.
 * It is kept in GT.settings.career and follows the player to other devices (GT.notes.career).
 *
 * career = { clubs: { id: { s: stars, g: goals reached, h: people who went home happy } }: the best each club ever did,
 *   sold: [{ id, name, day, price, stars, holes, biome, a, b, badge, lvl, at }], skills: { branch: step }, auto: does Morag choose,
 *   won: { what: points }, cups: [{ id, cup, who, year, club, big }], told: points the player has heard about }
 * Points are never stored: they are worked out from what was done, so two devices can be joined without counting anything twice. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v),
    whole = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.round(clamp(v, lo, hi)) : lo),
    text = (v, n) => GT.cleanName(typeof v === 'string' ? v : '', n),
    hex = (v, or) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or),
    isId = v => typeof v === 'string' && /^[\w.:-]{1,60}$/.test(v) && v !== '__proto__';

  /* ---------- the tree ---------- */
  const COST = (GT.SKILL_COST = [2, 3, 4]);
  // steps: {name, line, gives: what it opens, in a few words}. The first step of each opens the door to its guests, the others bring more of them.
  const TREE = (GT.TREE = [
    {
      key: 'easy',
      name: 'Easygoing',
      who: 'Families, beginners and holidaymakers',
      want: 'They like short, dry, cheerful holes, something to eat and a toilet that is not far away.',
      steps: [
        { name: 'A welcome mat', line: 'Families and beginners hear about you.', gives: ['More families and beginners', 'Two gentle holes to build'] },
        { name: 'Room to play', line: 'The children have somewhere to go while somebody looks for a ball.', gives: ['Adventure playground', 'The picnic, a wide par 5'] },
        { name: 'Holiday favourite', line: 'You are in the brochure, between the zoo and the steam railway.', gives: ['Many more holidaymakers', 'They spend half as much again on food'] },
      ],
    },
    {
      key: 'serious',
      name: 'Serious',
      who: 'Club players, low handicaps and touring pros',
      want: 'They like hard holes, fast greens and good grass. A gentle course bores them.',
      steps: [
        { name: 'A proper test', line: 'Good players start to ask how hard it is. They are hoping for bad news.', gives: ['More good players', 'Deep pot bunkers', 'The long carry, a hard par 4'] },
        { name: 'Championship tees', line: 'So far back that some of them need a map.', gives: ['Extra-long back tees', 'The cape and the moat, two hard holes'] },
        { name: 'On the tour’s map', line: 'Touring pros come to practise, and to complain in good company.', gives: ['Many more very good players', 'The monster, a brutal par 5'] },
      ],
    },
    {
      key: 'business',
      name: 'Business',
      who: 'Companies and wealthy guests',
      want: 'They like comfort, tidy grass and no waiting. They pay well for all three.',
      steps: [
        { name: 'Good manners', line: 'Somebody holds the door open, and it is not the wind.', gives: ['More wealthy guests, who spend more', 'Companies ring more often'] },
        { name: 'The private lounge', line: 'Deep chairs and a view of other people’s bunker shots.', gives: ['Private lounge', 'Companies pay a quarter more'] },
        { name: 'Private days', line: 'One company, one course, one very long lunch.', gives: ['Companies that book the whole course for a day', 'Many more wealthy guests'] },
      ],
    },
  ]);
  const branch = key => TREE.find(q => q.key === key) || null;

  /* ---------- the record ---------- */
  function tidy(o) {
    o = isObj(o) ? o : {};
    const out = { clubs: {}, sold: [], skills: {}, auto: o.auto === true, won: {}, cups: [], told: whole(o.told, 0, 9999) };
    if (isObj(o.clubs)) for (const [id, q] of Object.entries(o.clubs)) if (isId(id) && isObj(q)) out.clubs[id] = { s: whole(q.s, 0, 5), g: whole(q.g, 0, 200), h: whole(q.h, 0, 1e7) };
    const keep = Object.keys(out.clubs);
    if (keep.length > 60) for (const id of keep.sort((a, b) => ofClub(out.clubs[b]) - ofClub(out.clubs[a])).slice(60)) delete out.clubs[id];
    const seen = new Set();
    for (const q of Array.isArray(o.sold) ? o.sold : [])
      if (isObj(q) && isId(q.id) && !seen.has(q.id) && seen.size < 40) {
        seen.add(q.id);
        out.sold.push({ id: q.id, name: text(q.name, 28) || 'The old place', day: whole(q.day, 0, 1e6), price: whole(q.price, 0, 1e9), stars: whole(q.stars, 1, 5), holes: whole(q.holes, 0, 90), biome: GT.BIOMES[q.biome] ? q.biome : 'park', a: hex(q.a, '#0f7c78'), b: hex(q.b, '#ffd23f'), badge: whole(q.badge, 0, 7), lvl: clamp(+q.lvl || 0.1, 0.05, 1), at: whole(q.at, 0, 1e14) });
      }
    out.sold.sort((a, b) => b.at - a.at);
    if (isObj(o.skills)) for (const q of TREE) if (whole(o.skills[q.key], 0, 3)) out.skills[q.key] = whole(o.skills[q.key], 0, 3);
    if (isObj(o.won)) for (const [k, v] of Object.entries(o.won).slice(0, 400)) if (isId(k) && whole(v, 0, 5)) out.won[k] = whole(v, 0, 5);
    const cups = new Set();
    for (const q of Array.isArray(o.cups) ? o.cups : [])
      if (isObj(q) && isId(q.id) && !cups.has(q.id) && cups.size < 200) {
        cups.add(q.id);
        out.cups.push({ id: q.id, cup: text(q.cup, 60) || 'A cup', who: text(q.who, 40) || 'Somebody', year: whole(q.year, 1, 1e4), club: text(q.club, 28), big: whole(q.big, 0, 4), at: whole(q.at, 0, 1e14) });
      }
    out.cups.sort((a, b) => b.at - a.at);
    return out;
  }
  GT.goodCareer = tidy;
  let was = null, // the object in the settings that has been looked at already
    kept = null;
  const career = (GT.career = () => {
    if (!GT.settings) GT.settings = {};
    if (GT.settings.career !== kept || !kept) kept = GT.settings.career = tidy(GT.settings.career);
    return kept;
  });
  const save = () => {
    if (GT.saveSettings) GT.saveSettings();
    if (GT.saves && GT.saves.note) GT.saves.note('career');
  };
  function join(a, b) {
    a = tidy(a);
    b = tidy(b);
    const out = tidy(a),
      most = (x, y, f) => { for (const [k, v] of Object.entries(y)) x[k] = f(x[k], v); }; // prettier-ignore
    most(out.clubs, b.clubs, (p, q) => (p ? { s: Math.max(p.s, q.s), g: Math.max(p.g, q.g), h: Math.max(p.h, q.h) } : q));
    most(out.skills, b.skills, (p, q) => Math.max(p || 0, q));
    most(out.won, b.won, (p, q) => Math.max(p || 0, q));
    out.sold = a.sold.concat(b.sold);
    out.cups = a.cups.concat(b.cups);
    out.told = Math.max(a.told, b.told);
    return tidy(out);
  }
  GT.joinCareers = join;
  GT.notes = GT.notes || {};
  GT.notes.career = {
    get: () => { const C = career(); return Object.keys(C.clubs).length || C.sold.length ? C : null; }, // prettier-ignore
    join(theirs) {
      const before = JSON.stringify(career());
      GT.settings.career = join(career(), theirs);
      if (JSON.stringify(career()) === before) return false;
      if (GT.saveSettings) GT.saveSettings();
      return true;
    },
  };

  /* ---------- points ---------- */
  const STARS = [0, 0, 1, 3, 5, 8],
    HAPPY = [100, 300, 700, 1500, 3000, 6000, 12000],
    SALE = [20000, 60000, 150000, 350000, 700000];
  const over = (L, v) => L.filter(n => v >= n).length;
  const ofClub = q => STARS[q.s] + Math.floor(q.g / 4) + over(HAPPY, q.h);
  const medals = () => Object.values((GT.goodMedals && GT.goodMedals(GT.settings.medals)) || {}).reduce((a, q) => a + q.m, 0);
  // Where the points come from: {stars, goals, happy, medals, sold, kids, all, spent, left}
  GT.skillPoints = function () {
    const C = career(),
      L = Object.values(C.clubs),
      add = f => L.reduce((a, q) => a + f(q), 0),
      out = { stars: add(q => STARS[q.s]), goals: add(q => Math.floor(q.g / 4)), happy: add(q => over(HAPPY, q.h)), medals: medals(), sold: C.sold.reduce((a, q) => a + over(SALE, q.price), 0), kids: Object.values(C.won).reduce((a, v) => a + v, 0) };
    out.all = Object.values(out).reduce((a, v) => a + v, 0);
    out.spent = Object.values(C.skills).reduce((a, n) => a + COST.slice(0, n).reduce((x, v) => x + v, 0), 0);
    out.left = Math.max(0, out.all - out.spent);
    return out;
  };
  // What brings the next point soonest, for the page.
  GT.nextPoint = function (W) {
    const q = career().clubs[GT.S.id] || { s: W.stars, g: 0, h: 0 },
      h = HAPPY.find(n => n > q.h),
      out = [];
    if (W.stars < 5) out.push(`${['', '', 'Two', 'Three', 'Four', 'Five'][W.stars + 1]} stars bring ${GT.plural(STARS[W.stars + 1] - STARS[W.stars], 'point')}.`);
    out.push(`${GT.plural(4 - (q.g % 4), 'more goal')} ${q.g % 4 === 3 ? 'brings' : 'bring'} 1 point.`);
    if (h) out.push(`${GT.commas(h - q.h)} more happy golfers bring 1 point.`);
    return out;
  };
  const counts = S => !!S && !S.demo && S.mode === 'career' && !(S.chal && !S.chal.over);
  // The most this club has ever done goes into the record.
  function look(S) {
    if (!counts(S) || !isId(S.id)) return;
    const C = career(),
      q = C.clubs[S.id] || { s: 0, g: 0, h: 0 },
      now = {
        s: Math.max(q.s, ...S.sites.map(W => W.stars || 1)),
        g: Math.max(q.g, Object.keys(S.flags).filter(k => k.startsWith('goal.')).length),
        h: Math.max(q.h, S.sites.reduce((a, W) => a + ((W.stats && W.stats.happy) || 0), 0)),
      };
    if (now.s === q.s && now.g === q.g && now.h === q.h) return;
    const before = ofClub(q);
    C.clubs[S.id] = now;
    if (ofClub(now) !== before) save();
  }

  /* ---------- skills ---------- */
  // How many steps of a branch the player has here and now. In a sandbox everything is open, and in a challenge everybody starts level.
  GT.skill = function (key) {
    const S = GT.S;
    if (!S || S.demo || (S.chal && !S.chal.over)) return 0;
    if (S.mode === 'sandbox') return 3;
    return career().skills[key] || 0;
  };
  // Is something open that needs a step? need: {key, n}. Things without a need are always open.
  GT.skillOpen = need => !need || GT.skill(need.key) >= need.n;
  GT.skillWords = need => `${branch(need.key).name}, step ${need.n}`;
  GT.canLearn = function (key) {
    const q = branch(key),
      n = career().skills[key] || 0;
    if (!q) return 'There is no such skill.';
    if (n >= 3) return 'You know all of it.';
    const short = COST[n] - GT.skillPoints().left;
    return short > 0 ? `${GT.plural(short, 'more point')} needed.` : null;
  };
  GT.learn = function (key, by) {
    const why = GT.canLearn(key);
    if (why) return { ok: false, why };
    const C = career(),
      n = (C.skills[key] = (C.skills[key] || 0) + 1),
      q = branch(key),
      step = q.steps[n - 1];
    save();
    if (GT.W) GT.W.rev++;
    GT.tell(by === 'Morag' ? `Morag picked a skill for you: ${step.name}. ${step.gives[0]}.` : `New skill: ${step.name}. ${step.gives[0]}.`, 'good', null, 'club:skills');
    GT.emit('skill', { q, n, step });
    return { ok: true, q, n, step };
  };
  GT.moragPicks = on => {
    career().auto = !!on;
    save();
    if (on) spend();
  };
  // Morag goes by the course: what it suits already, then whatever is furthest behind.
  GT.moragsPick = function (W) {
    const C = career(),
      fit = GT.clientFit ? GT.clientFit(W) : {};
    const L = TREE.filter(q => (C.skills[q.key] || 0) < 3).map(q => ({ q, v: (q.fit ? q.fit(W) : fit[q.key] ? fit[q.key].v : 0.4) - (C.skills[q.key] || 0) * 0.16 }));
    L.sort((a, b) => b.v - a.v);
    return L.length ? L[0].q.key : null;
  };
  function spend() {
    if (!career().auto || !counts(GT.S)) return;
    for (let k = 0; k < 12; k++) {
      const key = GT.moragsPick(GT.W);
      if (!key || GT.canLearn(key)) return;
      GT.learn(key, 'Morag');
    }
  }

  let beat = 0;
  GT.systems.push({
    name: 'career',
    reset() {
      beat = 0;
    },
    step(dt) {
      if ((beat += dt) < 2) return;
      beat = 0;
      const S = GT.S;
      if (!counts(S)) return;
      look(S);
      const P = GT.skillPoints(),
        C = career(),
        n = P.all - C.told;
      if (n <= 0) return;
      const first = !C.told;
      C.told = P.all;
      save();
      if (!C.auto) GT.tell(first ? `You have earned ${GT.plural(n, 'skill point')}. Choose what sort of club this is going to be.` : `${GT.plural(n, 'skill point')} earned. You have ${P.left} to spend.`, 'good', null, 'club:skills');
      GT.emit('points', { n, first, left: P.left });
      spend();
    },
  });

  /* ---------- what a club is worth ---------- */
  const TIMES = [0, 0.55, 0.8, 1, 1.2, 1.4], // by stars
    ALONG = { share: 0.2, most: 75000 };
  GT.SALE_SHARE = ALONG.share;
  // What the land that was bought would fetch: the price goes up with every field, as in GT.plotPrice.
  const landWorth = W => {
    let sum = 0;
    for (let n = 0; n < GT.landHave(W) - GT.START_LAND; n++) sum += 600 + (n / 4) * 35 + (n / 4) ** 2 * 0.6;
    return GT.costOf(sum * GT.BIOMES[W.biome].land * 0.6);
  };
  /* What somebody would pay today: {rows: [{name, v}], price, bank, loan, all: what is left in the end, take: what comes along to the next club}. */
  GT.clubOffer = function (S) {
    S = S || GT.S;
    const best = Math.max(...S.sites.map(W => W.stars)),
      by = TIMES[best],
      sum = f => S.sites.reduce((a, W) => a + f(W), 0),
      near = v => Math.round((v * by) / 100) * 100,
      day = GT.usualDay ? GT.usualDay(S) : 0;
    const rows = [
      { name: 'The land', v: near(sum(landWorth) + 6000 * S.sites.length) },
      { name: 'The holes', v: near(GT.costOf(sum(W => W.holes.reduce((a, h) => a + (h.rate && !h.wrong ? Math.max(200, (h.rate.fun - 2) * 1100) : 200), 0)))) },
      { name: 'The buildings', v: near(sum(W => W.builds.reduce((a, b) => { let v = 0; for (let k = 0; k <= (b.lvl || 0); k++) v += GT.buildCost(b.type, k) || 0; return a + v * 0.5; }, 0))) }, // prettier-ignore
      { name: 'What it earns', v: near(Math.max(0, day) * 24) },
      { name: 'The members', v: near(sum(W => W.members.length * (W.dues || 0) * 0.5)) },
      { name: 'The name of the club', v: near(sum(W => (W.rep - 32) * 130 * W.stars)) },
    ].filter(q => q.v);
    const price = Math.max(1000, rows.reduce((a, q) => a + q.v, 0)),
      bank = Math.round(S.money),
      loan = Math.round(S.loan || 0),
      all = Math.max(0, price + bank - loan);
    return { rows, price, bank, loan, all, stars: best, take: Math.round(Math.min(ALONG.most, all * ALONG.share) / 100) * 100 };
  };
  GT.canSell = function (S) {
    S = S || GT.S;
    if (!S || S.demo || S.mode === 'sandbox') return 'There is nobody to sell a sandbox to.';
    if (S.chal && !S.chal.over) return 'Finish the challenge first.';
    if (GT.W.event && GT.W.event.state === 'live') return 'Wait until the tournament is over.';
    if (!GT.openHoles(GT.W).length && S.sites.length === 1) return 'Nobody will buy a field with a shed. Open a hole first.';
    return null;
  };
  const MINE = [0, 0.08, 0.32, 0.58, 0.8, 0.95]; // about where a club with so many stars stands among the rivals (rivals.js)
  // Everything the player takes to the next club. Nothing has happened yet: that is up to GT.moveOn.
  GT.packUp = function () {
    const why = GT.canSell();
    if (why) return { ok: false, why };
    const S = GT.S,
      q = GT.clubOffer(S),
      W = S.sites.reduce((a, w) => (w.stars > a.stars || (w.stars === a.stars && w.rep > a.rep) ? w : a), S.sites[0]),
      C = GT.clubLook();
    look(S);
    return {
      ok: true,
      take: q.take,
      all: q.all,
      sold: { id: S.id, name: S.name, day: S.day, price: q.price, stars: q.stars, holes: S.sites.reduce((a, w) => a + GT.openHoles(w).length, 0), biome: W.biome, a: C.a, b: C.b, badge: C.badge || 0, lvl: clamp(MINE[W.stars] + (W.rep - 45) * 0.002, 0.08, 0.96), at: Date.now() },
      me: JSON.parse(JSON.stringify(S.me)),
      diff: S.diff,
      kids: S.kids ? JSON.parse(JSON.stringify(S.kids)) : null,
    };
  };
  // The new club has just been made (GT.newGame). The old one is written down as sold, and the money, the young golfers and the old club come along.
  GT.moveOn = function (box) {
    const S = GT.S,
      C = career();
    C.sold = [box.sold].concat(C.sold.filter(q => q.id !== box.sold.id));
    S.money += box.take;
    S.flags.moved = box.take || 1;
    S.old = C.sold.slice(0, 3).map(q => ({ name: q.name, a: q.a, b: q.b, badge: q.badge, lvl: q.lvl, stars: q.stars }));
    for (const W of S.sites) delete W.rivals; // the neighbours are made again, with the old club among them
    if (box.kids) S.kids = box.kids;
    if (GT.kidsMoved) GT.kidsMoved(S);
    save();
    kept = null;
    GT.emit('movedOn', box);
  };
  GT.goodOld = o =>
    (Array.isArray(o) ? o : [])
      .filter(isObj)
      .slice(0, 3)
      .map(q => ({ name: text(q.name, 28) || 'The old place', a: hex(q.a, '#0f7c78'), b: hex(q.b, '#ffd23f'), badge: whole(q.badge, 0, 7), lvl: clamp(+q.lvl || 0.1, 0.05, 1), stars: whole(q.stars, 1, 5) }));
  // Something won by one of the young golfers (kids.js), kept for good.
  GT.careerCup = function (cup, points) {
    const C = career();
    if (!C.cups.some(q => q.id === cup.id)) C.cups.unshift(Object.assign({ at: Date.now(), club: GT.S.name, year: GT.year() }, cup));
    const key = cup.key || cup.id;
    if (points && counts(GT.S)) C.won[key] = Math.max(C.won[key] || 0, points);
    kept = null;
    career();
    save();
  };
})();
