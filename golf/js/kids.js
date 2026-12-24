/* The player's young golfers: children who turn out to be good while they play the course, learn what the course teaches, and go to tournaments
 * at other clubs, from the children's class to the World Golf Tour. They belong to the player and come along when the club is sold (career.js).
 *
 * S.kids = { day: the last day looked after, on: id of the one being looked after, list: [kid, up to 4], cand: the child who is playing now and may be
 *   offered, next: day another may turn up, ev: day of the next tournaments, cups: { stage: which tournament and course come next }, ask: a story
 *   waiting for an answer, story: day of the next one, told: stories told, rival, tour: the World Golf Tour season, buzz, show: 'ask' or 'results', n: dice }
 * kid = { id, name, look, age, born: day the age counts from, ab: { hit, straight, short, putt, nerve } 0 to 100, gift, talent, trait, form, joy, stage 0 to 4,
 *   pts, wins, best, gear 0 to 3, kit, focus, res: [{ day, cup, stage, pos, of, over }], found, titles } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp;
  const AB = (GT.ABS = {
    hit: { name: 'Long hitting', learn: 'long holes', tip: 'Longer holes and a driving range teach it.' },
    straight: { name: 'Straight hitting', learn: 'narrow holes', tip: 'Trees beside the fairways and a driving range teach it.' },
    short: { name: 'Bunkers and chips', learn: 'sand', tip: 'Bunkers teach it, and pot bunkers teach it faster.' },
    putt: { name: 'Putting', learn: 'fast, sloping greens', tip: 'Sloping greens, a faster cut and a practice green teach it.' },
    nerve: { name: 'Nerve', learn: 'water and hard holes', tip: 'Water, hard holes and tournaments teach it.' },
  });
  const KEYS = Object.keys(AB);
  // need: points before the next stage. lvl: how good the others are.
  const STAGES = (GT.KID_STAGES = [
    { name: 'Children’s class', short: 'Children', need: 14, lvl: 20, sd: 7, n: 12, holes: 9, rep: 0.4 },
    { name: 'County juniors', short: 'County', need: 18, lvl: 37, sd: 7, n: 16, holes: 9, rep: 0.8 },
    { name: 'National juniors', short: 'National', need: 20, lvl: 53, sd: 6.5, n: 20, holes: 18, rep: 1.4 },
    { name: 'Professional', short: 'Pro', need: 22, lvl: 67, sd: 6, n: 24, holes: 18, rep: 2 },
    { name: 'World Golf Tour', short: 'World', need: 0, lvl: 76.5, sd: 5, n: 24, holes: 18, rep: 3 },
  ]);
  const CUPS = [
    ['The Saturday Cup', 'The Orange Squash Trophy', 'The Half-Term Shield', 'The Bobble Hat Bowl', 'The Wellington Boot'],
    ['The County Juniors', 'The Three Towns Cup', 'The Mayor’s Medal', 'The County Schools Shield', 'The Milk Jug'],
    ['The National Juniors', 'The Acorn Trophy', 'The Lighthouse Shield', 'The Young Players’ Cup', 'The Silver Thimble'],
    ['The Biscuit Makers’ Classic', 'The Ferry Town Open', 'The Northern Professional', 'The Umbrella Championship', 'The Winter Open'],
    ['The Desert Classic', 'The Highland Open', 'The Island Championship', 'The Capital Cup', 'The Grand Final'],
  ];
  // The course a tournament is played on: what it asks for most.
  const VENUES = (GT.VENUES = {
    long: { says: 'long and wide open', suits: 'big hitters', w: { hit: 0.42, straight: 0.12, short: 0.14, putt: 0.18, nerve: 0.14 } },
    narrow: { says: 'narrow, with trees on both sides', suits: 'straight hitters', w: { hit: 0.1, straight: 0.44, short: 0.16, putt: 0.18, nerve: 0.12 } },
    sandy: { says: 'full of sand', suits: 'good bunker players', w: { hit: 0.14, straight: 0.18, short: 0.4, putt: 0.18, nerve: 0.1 } },
    quick: { says: 'known for greens like glass', suits: 'good putters', w: { hit: 0.12, straight: 0.14, short: 0.18, putt: 0.44, nerve: 0.12 } },
    windy: { says: 'by the sea, in a wind that never stops', suits: 'steady nerves', w: { hit: 0.14, straight: 0.24, short: 0.16, putt: 0.14, nerve: 0.32 } },
    wet: { says: 'half under water', suits: 'steady nerves and straight hitters', w: { hit: 0.12, straight: 0.32, short: 0.12, putt: 0.14, nerve: 0.3 } },
  });
  const PLACES = Object.keys(VENUES);
  const GEAR = (GT.GEAR = [
    { name: 'Cut-down clubs', line: 'Sawn off by an uncle. One of them is a hockey stick.', cost: 0, up: -3 },
    { name: 'A proper half set', line: 'Seven clubs that all belong to each other.', cost: 700, from: 0, up: 0 },
    { name: 'Fitted clubs', line: 'Made to measure, with room to grow.', cost: 3500, from: 1, up: 2.5 },
    { name: 'Tour clubs', line: 'The best there is. No more excuses.', cost: 14000, from: 2, up: 5 },
  ]);
  const KIT = (GT.KID_KIT = 300);
  const TRAITS = (GT.KID_TRAITS = {
    worrier: { name: 'Worries', line: 'Has checked the bag for the right ball four times.', nerve: 0.75, sd: 1 },
    showoff: { name: 'Shows off', line: 'Never lays up. Has not heard of it.', nerve: 1.1, sd: 1.25 },
    dreamer: { name: 'Dreams', line: 'Was watching a cloud. Sorry, what?', nerve: 1, sd: 1.12 },
    grafter: { name: 'Works hard', line: 'Is still on the practice green. It is dark.', nerve: 1, sd: 1, learn: 1.08 },
    joker: { name: 'Jokes', line: 'Has put a rubber frog in every hole.', nerve: 1.15, sd: 1.05 },
    quiet: { name: 'Keeps quiet', line: 'Said hello once, in spring.', nerve: 1.05, sd: 0.88 },
    stubborn: { name: 'Stubborn', line: 'Knows best. Now and then this is true.', nerve: 1.1, sd: 1, learn: 0.96 },
  });
  const MOST = 4, // the one looked after and three others
    GAP = 4, // days between tournaments
    SEASON = 5;

  /* ---------- the book ---------- */
  const live = () => { const S = GT.S; return !!S && !S.demo && !!GT.W && !(S.chal && !S.chal.over); }; // prettier-ignore
  GT.kidsOn = live;
  function book() {
    const S = GT.S;
    return S.kids || (S.kids = { day: S.day, on: null, list: [], cand: null, next: 0, ev: 0, cups: {}, ask: null, story: 0, told: [], rival: null, tour: null, buzz: null, show: 'ask', n: 0 });
  }
  GT.kids = book;
  const roll = () => { const K = book(); return GT.rng(GT.hash(`${GT.S.id}.kids.${K.n++}`)); }; // prettier-ignore
  const byId = (GT.kidOf = id => book().list.find(k => k.id === id) || null);
  const lead = (GT.leadOf = () => byId(book().on));
  const first = (GT.kidShort = k => k.name.split(' ')[0]);
  GT.kidLevel = k => KEYS.reduce((a, q) => a + k.ab[q], 0) / KEYS.length;
  GT.kidAge = k => k.age + Math.floor(Math.max(0, GT.S.day - k.born) / 7);
  const skillOf = lvl => clamp(0.05 + lvl * 0.0095, 0.08, 0.95);
  GT.kidSkill = k => skillOf(GT.kidLevel(k));
  GT.kidLook = function (k) {
    const L = Object.assign({}, k.look, { kid: GT.kidAge(k) < 14 });
    if (k.kit && GT.clubLook) {
      const c = GT.clubLook();
      Object.assign(L, { shirt: c.a, pattern: 0, hat: L.hat || 1, hatCol: c.b });
    }
    return L;
  };

  /* ---------- what the course teaches ---------- */
  let seen = { key: '', p: null };
  // { hit: 0 to 1, ... }: how much there is to learn here of each thing.
  GT.kidLessons = function (W) {
    const L = GT.openHoles(W),
      key = [W.id, W.rev, W.cut, L.length, W.builds.length].join();
    if (seen.key === key) return seen.p;
    const has = t => W.builds.some(b => b.type === t),
      n = L.length || 1,
      sum = f => L.reduce((a, h) => a + f(h), 0) / n,
      rate = (h, k) => (h.rate ? h.rate[k] : 0),
      trees = h => {
        let all = 0,
          got = 0;
        for (const p of h.line)
          for (let d = -4; d <= 4; d++)
            for (let e = -4; e <= 4; e++) {
              const x = Math.floor(p.x + d),
                y = Math.floor(p.y + e);
              if (!GT.inside(x, y)) continue;
              all++;
              const o = W.o[GT.at(x, y)];
              if (o && o !== 7) got++;
            }
        return all ? got / all : 0;
      };
    const p = L.length
      ? {
          hit: (sum(h => h.len) - 22) / 22 + (has('range') ? 0.18 : 0),
          straight: 0.12 + sum(trees) * 4.4 + (has('range') ? 0.12 : 0),
          short: 0.12 + sum(h => rate(h, 'sand')) * 2.6 + sum(h => (h.pots ? 0.35 : 0)),
          putt: 0.1 + sum(h => GT.slopeOf(h)) * 0.2 + [0, 0.12, 0.3][W.cut === undefined ? 1 : W.cut] + (has('putt') ? 0.16 : 0),
          nerve: 0.05 + sum(h => Math.min(1, rate(h, 'water') * 1.2)) * 0.5 + sum(h => rate(h, 'tough')) * 0.055 + (W.biome === 'links' ? 0.12 : 0),
        }
      : { hit: 0, straight: 0, short: 0, putt: 0, nerve: 0 };
    for (const k of KEYS) p[k] = clamp(p[k], 0, 1);
    seen = { key, p };
    return p;
  };
  // How good the teaching is: {v: about 0.8 to 1.45, why: [{text, up}]}
  GT.kidTeaching = function (W) {
    const why = [];
    let v = 0.86;
    const add = (n, text, no) => { if (n > 0) { v += n; why.push({ text, up: true }); } else if (no) why.push({ text: no, up: false }); }; // prettier-ignore
    add(W.builds.some(b => b.type === 'academy') ? 0.14 : 0, 'The junior academy', 'A junior academy would help.');
    const pros = GT.pros ? GT.pros(W).length : 0;
    add(Math.min(2, pros) * 0.06, `${GT.plural(pros, 'golf pro')} to learn from`, GT.isOpen('pros') ? 'A golf pro to learn from would help.' : '');
    add([0, 0.06, 0.24, 0.3][GT.skill ? GT.skill('academy') : 0], 'Your academy skills');
    add(GT.openHoles(W).length >= 9 ? 0.06 : 0, 'Nine holes or more to practise on', 'More holes to practise on would help.');
    return { v, why };
  };
  // What each ability needs most: the player's choice, or what the coach would work on (the weakest that the next course asks for).
  GT.kidFocus = function (k) {
    if (k.focus) return k.focus;
    const V = VENUES[nextCup(k.stage).place].w;
    return KEYS.slice().sort((a, b) => k.ab[a] - V[a] * 60 - (k.ab[b] - V[b] * 60))[0];
  };
  // As far as a course can take them in one thing: the more there is to learn, the further. Somebody who already knows more forgets nothing.
  const reach = (GT.kidReach = (W, k, q) => clamp(75 + (GT.kidTeaching(W).v - 0.86) * 9 + GT.kidLessons(W)[q] * 24 + (q === k.good ? 5 : q === k.bad ? -5 : 0) + (k.talent - 1) * 25, 50, 99));
  function train(W, k, on) {
    const L = GT.kidLessons(W),
      mean = KEYS.reduce((a, q) => a + L[q], 0) / KEYS.length,
      T = TRAITS[k.trait],
      focus = GT.kidFocus(k),
      rate = 0.028 * GT.kidTeaching(W).v * k.talent * (T.learn || 1) * (on ? 1 : 0.72) * (0.85 + k.joy / 330) * (0.9 + mean * 0.35);
    for (const q of KEYS) {
      const w = (0.55 + L[q]) / (0.55 + mean);
      k.ab[q] = clamp(k.ab[q] + Math.max(0, reach(W, k, q) - k.ab[q]) * rate * w * (k.gift[q] || 1) * (q === focus ? (k.focus ? 1.6 : 1.4) : 0.93) * (q === 'nerve' ? T.nerve : 1), 0, 99);
    }
  }

  /* ---------- finding them ---------- */
  function newKid(r, o) {
    const K = book(),
      eye = GT.skill ? GT.skill('academy') > 2 : false,
      best = lead(),
      up = best ? GT.kidLevel(best) : 0,
      base = 13 + r() * 5 + (up > 30 ? Math.min(34, (up - 30) * r.range(0.45, 0.95)) : 0), // later ones have already learned something elsewhere
      a = r.pick(KEYS),
      b = r.pick(KEYS.filter(q => q !== a)),
      used = new Set(K.list.map(k => k.trait));
    const ab = {},
      gift = {};
    for (const q of KEYS) {
      gift[q] = q === a ? 1.3 : q === b ? 0.78 : 1;
      ab[q] = clamp(base + r.normal() * 3 + (q === a ? 6 : q === b ? -4 : 0), 4, 70);
    }
    const look = GT.randomLook(r);
    look.kid = true;
    look.hair = r.int(0, 4); // no grey hair yet
    return Object.assign({ id: 'k' + Math.floor(r() * 36 ** 6).toString(36), name: GT.personName(r), look, age: base > 26 ? r.int(12, 14) : r.int(9, 11), born: GT.S.day, ab, gift, good: a, bad: b, talent: clamp((K.list.length ? r.range(0.86, 1.2) : r.range(1.02, 1.14)) + (eye ? 0.1 : 0), 0.8, 1.3), trait: r.pick(Object.keys(TRAITS).filter(t => !used.has(t))), form: 0, joy: 66, stage: base > 40 ? 2 : base > 26 ? 1 : 0, pts: 0, wins: 0, best: 0, gear: base > 26 ? 1 : 0, kit: false, focus: null, res: [], found: GT.S.day, titles: 0 }, o);
  }
  GT.newKid = newKid;
  const grown = () => (GT.skill && GT.skill('academy') ? 0.6 : 1);
  // After the round: did the child do well? Yes. That is why we are talking about them.
  GT.on('leave', ({ g }) => {
    if (!g || !g.kidId || !live()) return;
    const K = book(),
      c = K.cand;
    if (!c || c.kid.id !== g.kidId) return;
    if ((g.card || []).length < 2) {
      K.cand = null;
      K.next = GT.S.day + 1;
      return;
    }
    c.done = true;
    c.card = g.card.map(q => [q.n, q.par]);
    GT.emit('kidFound', { kid: c.kid, card: c.card });
  });
  // The answer: keep an eye on them or not. drop: who has to go when there are four already.
  GT.pickKid = function (yes, drop) {
    const K = book(),
      c = K.cand;
    if (!c) return { ok: false, why: 'They have gone home.' };
    if (!yes) {
      K.cand = null;
      K.next = GT.S.day + Math.round((K.list.length >= MOST ? 14 : K.list.length ? 7 : 3) * grown());
      return { ok: true };
    }
    if (K.list.length >= MOST) {
      if (!byId(drop) || drop === K.on) return { ok: false, why: 'You are watching three already. Let one of them go first.' };
      K.list = K.list.filter(k => k.id !== drop);
    }
    const k = c.kid;
    k.born = k.found = GT.S.day;
    K.list.push(k);
    K.cand = null;
    K.next = GT.S.day + Math.round((K.list.length >= MOST ? 14 : 6) * grown());
    if (!lead()) {
      K.on = k.id;
      K.ev = GT.S.day + 2;
      K.story = GT.S.day + 5;
    }
    GT.emit('kid', { kid: k, what: 'joined' });
    return { ok: true, kid: k, lead: K.on === k.id };
  };
  GT.leadKid = function (id) {
    const k = byId(id);
    if (!k) return { ok: false, why: 'They have gone home.' };
    book().on = id;
    k.joy = clamp(k.joy + 12, 0, 100);
    return { ok: true, kid: k };
  };
  GT.dropKid = function (id) {
    const K = book();
    if (!byId(id)) return { ok: false, why: 'They have gone home.' };
    K.list = K.list.filter(k => k.id !== id);
    if (K.on === id) {
      const best = K.list.slice().sort((a, b) => rank(b) - rank(a))[0];
      K.on = best ? best.id : null;
      K.ask = null;
    }
    K.next = Math.min(K.next, GT.S.day + 2);
    return { ok: true };
  };

  /* ---------- on the course ---------- */
  // They come to practise most days, and a child who may be good comes with somebody who brought a flask.
  let today = { day: -1, out: {} };
  function kidsDue(W) {
    const S = GT.S;
    if (!live() || !GT.openHoles(W).length || S.tod < 9 || S.tod > 16 || (GT.skyNow && GT.skyNow() < 0.4) || (GT.closedOn && GT.closedOn(W, S.day))) return null;
    const K = book();
    if (today.day !== S.day || today.S !== S) today = { S, day: S.day, out: {} };
    const player = k => ({ name: k.name, skill: GT.kidSkill(k), reach: clamp(0.5 + k.ab.hit * 0.0066, 0.5, 1.15), look: GT.kidLook(k), kidId: k.id, mood: 74 });
    const grownUp = r => { const p = GT.newPerson(r); p.look.kid = false; return p; }; // prettier-ignore
    if (!K.cand && S.day >= K.next && S.day > 0 && S.tod > 10 && S.tod < 13.5 && GT.openHoles(W).length >= 3) {
      const r = roll();
      K.cand = { day: S.day, kid: newKid(r), done: false };
    }
    if (K.cand && !K.cand.done && !today.out.cand && S.tod < 13.5) {
      today.out.cand = 1;
      return { key: 'kid', players: [player(K.cand.kid), grownUp(roll())] };
    }
    const on = lead();
    if (on && !today.out.on && S.tod > 10 + (GT.hash(on.id + S.day) % 40) / 10 && K.ev !== S.day) {
      today.out.on = 1;
      const pals = K.list.filter(k => k !== on && GT.hash(k.id + S.day) % 2).slice(0, 2);
      return { key: 'kid', players: [player(on)].concat(pals.map(player), pals.length ? [] : [grownUp(roll())]) };
    }
    return null;
  }
  const due = GT.regularDue;
  GT.regularDue = W => kidsDue(W) || (due ? due(W) : null);
  (GT.rivalsToPlay = GT.rivalsToPlay || []).push(() =>
    GT.S && live() && GT.S.kids
      ? GT.S.kids.list.map(k => ({ name: k.name, look: GT.kidLook(k), skill: GT.kidSkill(k), kind: 'Your young golfer', line: TRAITS[k.trait].line, done: () => GT.kidPlayed(k.id) }))
      : [],
  );
  // A round with the owner does them good, once a day.
  GT.kidPlayed = function (id) {
    const k = byId(id);
    if (!k || k.played === GT.S.day) return;
    k.played = GT.S.day;
    k.joy = clamp(k.joy + 10, 0, 100);
    k.ab.nerve = Math.min(99, k.ab.nerve + 0.8);
  };

  /* ---------- things to buy ---------- */
  GT.gearNext = k => GEAR[k.gear + 1] || null;
  GT.buyGear = function (id) {
    const k = byId(id),
      q = k && GT.gearNext(k);
    if (!q) return { ok: false, why: 'There is nothing better.' };
    if (k.stage < q.from) return { ok: false, why: `Wait until they play in the ${STAGES[q.from].name.toLowerCase()}.` };
    if (!GT.can(q.cost)) return { ok: false, why: 'You cannot afford that yet.' };
    GT.spend(q.cost, 'other');
    k.gear++;
    k.joy = clamp(k.joy + 14, 0, 100);
    return { ok: true, gear: q };
  };
  GT.buyKit = function (id) {
    const k = byId(id);
    if (!k || k.kit) return { ok: false, why: 'They are wearing it.' };
    if (!GT.can(KIT)) return { ok: false, why: 'You cannot afford that yet.' };
    GT.spend(KIT, 'other');
    k.kit = true;
    k.joy = clamp(k.joy + 8, 0, 100);
    return { ok: true };
  };

  /* ---------- tournaments ---------- */
  // Which one comes next for a stage: {cup, place, holes, of}
  function nextCup(stage) {
    const K = book(),
      n = K.cups[stage] || 0,
      names = CUPS[stage],
      w = GT.rng(GT.hash(`${GT.S.id}.${stage}.${n}.place`));
    let place = w.pick(PLACES);
    if (stage === 4) place = ['long', 'windy', 'wet', 'narrow', 'quick'][n % 5];
    return { cup: names[n % names.length], place, stage, n, holes: STAGES[stage].holes, of: STAGES[stage].n };
  }
  GT.kidCup = k => Object.assign({ day: book().ev }, nextCup(k.stage));
  function makeRival(r) {
    const C = GT.rivals ? GT.rivals(GT.W).clubs : [],
      c = C.length ? r.pick(C) : { name: 'the other side of the county', a: '#8a3ffc', b: '#ffffff' },
      look = Object.assign(GT.randomLook(r), { shirt: c.a, pattern: 0, hat: 1, hatCol: c.b, kid: true });
    return { name: GT.personName(r), look, club: c.name, gap: 3 + r() * 3, won: 0, lost: 0, trait: r.pick(['smug', 'nice', 'loud']) };
  }
  const NEAR = ['Lower Shank', 'Hookham', 'Little Divot', 'Great Slicing', 'Duck End', 'Upper Fescue', 'Tidewater', 'Pinfold', 'Sandy Bottom', 'Marsh End'],
    LANDS = ['Scotland', 'Japan', 'Spain', 'Australia', 'Canada', 'Kenya', 'Sweden', 'Korea', 'Ireland', 'Mexico', 'India', 'Wales', 'Chile', 'Norway', 'South Africa', 'Italy'];
  const flat = (r, lvl, sd) => { const o = {}; for (const q of KEYS) o[q] = clamp(lvl + r.normal() * sd * 0.7, 2, 99); return o; }; // prettier-ignore
  // The others in a tournament. On the World Golf Tour they are the same people all season.
  function others(r, stage, n) {
    const Q = STAGES[stage],
      K = book(),
      names = new Set(K.list.map(k => k.name).concat(K.rival ? K.rival.name : []));
    const make = () => {
      let name = GT.personName(r);
      while (names.has(name)) name = GT.personName(r);
      names.add(name);
      const lvl = Q.lvl + r.normal() * Q.sd;
      return { name, from: r.pick(stage > 2 ? LANDS : NEAR), lvl };
    };
    if (stage < 4) return Array.from({ length: n }, make);
    if (!K.tour) K.tour = { year: (K.tours = (K.tours || 0) + 1), done: 0, field: Array.from({ length: Q.n }, make), pts: {} };
    return K.tour.field.filter(q => !K.list.some(k => k.name === q.name)).slice(0, n);
  }
  // How good somebody is on a course of this kind, 0 to 100.
  const fits = (ab, place) => { const w = VENUES[place].w; return KEYS.reduce((a, q) => a + ab[q] * w[q], 0); }; // prettier-ignore
  GT.kidFits = (k, place) => fits(k.ab, place) - GT.kidLevel(k);
  /* A tournament, hole by hole: { cup, place, stage, day, pars, rows: [{ name, from, kidId, rival, holes: [over par], cum, over, pos }] in the order they finished,
   *   playoff: names, shots: the big moments for each of the player's golfers } */
  function play(stage, mine) {
    const K = book(),
      q = nextCup(stage),
      r = roll(),
      Q = STAGES[stage],
      on = mine.find(k => k.id === K.on) || null;
    const pars = Array.from({ length: Q.holes }, (_, i) => [4, 5, 3, 4, 4, 3, 5, 4, 4][(i + q.n) % 9]);
    const field = mine.map(k => ({ name: k.name, kidId: k.id, from: GT.S.name, s: fits(k.ab, q.place) + GEAR[k.gear].up + k.form * 4 + (k.joy - 60) * 0.05, nerve: k.ab.nerve, sd: TRAITS[k.trait].sd }));
    if (on) {
      if (!K.rival) K.rival = makeRival(r);
      field.push({ name: K.rival.name, rival: true, from: K.rival.club, s: GT.kidLevel(on) * 0.5 + Q.lvl * 0.5 + K.rival.gap + r.normal() * 4, nerve: GT.kidLevel(on), sd: 1 });
    }
    for (const p of others(r, stage, Q.n - field.length)) {
      const ab = flat(r, p.lvl, Q.sd);
      field.push({ name: p.name, from: p.from, s: fits(ab, q.place) + r.normal() * 2, nerve: ab.nerve, sd: 1 });
    }
    for (const p of field) Object.assign(p, { holes: [], cum: [], over: 0 });
    pars.forEach((par, i) => {
      const top = Math.min(...field.map(p => p.over)),
        late = i >= pars.length - 4 && i > 3;
      for (const p of field) {
        const close = late && p.over - top <= 3,
          at = 0.98 - p.s * 0.0122 + (par === 5 ? -0.12 : par === 3 ? 0.06 : 0) + (close ? (62 - p.nerve) * 0.006 : 0);
        let v = Math.round(at + r.normal() * 0.72 * p.sd);
        v = clamp(v, par === 3 ? -1 : -2, 4);
        p.next = v;
      }
      for (const p of field) {
        p.holes.push(p.next);
        p.cum.push((p.over += p.next));
      }
    });
    // Level at the top: they go on until somebody wins a hole.
    const low = Math.min(...field.map(p => p.over)),
      tied = field.filter(p => p.over === low);
    let win = tied[0];
    if (tied.length > 1) for (const p of tied) if (r() * (40 + p.nerve + p.s * 0.6) > r() * (40 + win.nerve + win.s * 0.6)) win = p;
    const rows = field.sort((a, b) => a.over - b.over || (b === win) - (a === win));
    rows.forEach((p, i) => { p.pos = i === 0 ? 1 : p.over === rows[i - 1].over && rows[i - 1] !== win ? rows[i - 1].pos : i + 1; }); // prettier-ignore
    const E = { cup: q.cup, place: q.place, stage, day: GT.S.day, pars, playoff: tied.length > 1 ? tied.map(p => p.name) : null, rows };
    if (on) E.shots = shots(r, E, on);
    for (const p of rows) for (const k of ['s', 'nerve', 'sd', 'next']) delete p[k];
    K.cups[stage] = q.n + 1;
    return E;
  }
  GT.kidPlay = play;

  /* The big shots of one player's round, a handful of holes: [{ i: hole, who, par, over, kind, ok, say, then }]. Scores are fixed already, so a shot shows how one came about. */
  const TELL = {
    ace: [['drive', true, 'The tee shot at the short {n} hole.', 'It bounces, it rolls, and it is gone. A hole in one!']],
    eagle: [['iron', true, 'The second shot at the {n}, from a long way back.', 'It stops three feet away. That will be an eagle.'], ['putt', true, 'Thirty feet for an eagle at the {n}.', 'All the way across the green, and in!']],
    birdie: [['putt', true, 'Twelve feet for a birdie at the {n}.', 'In it goes. {f} pretends it was easy.'], ['iron', true, 'An iron over the corner at the {n}.', 'Stone dead. A birdie, and somebody drops a sandwich.'], ['chip', true, 'A chip from the back of the {n} green.', 'It hits the flag and falls in!'], ['sand', true, 'Out of a deep bunker at the {n}.', 'Sand everywhere, and the ball beside the hole. Birdie.']],
    par: [['putt', true, 'Eight feet to save par at the {n}.', 'Round the edge, and down. Breathe out.'], ['chip', true, 'Short of the {n} green, with a slope in the way.', 'Up, over and in. That is a very good par.'], ['iron', true, 'A long iron into the {n} green, over everything.', 'On the green, and two putts for par.'], ['drive', true, 'The {n} is no place for a crooked drive.', 'Straight down the middle. Par, and no trouble at all.'], ['sand', true, 'In the bunker at the {n}, with nothing but green to work with.', 'Out softly, to a foot. Par.']],
    bogey: [['putt', false, 'Five feet for par at the {n}.', 'It slides by. A shot gone.'], ['sand', false, 'A steep bunker beside the {n} green.', 'It takes two goes. Bogey, and sand in both shoes.'], ['drive', false, 'Out comes the big stick at the {n}.', 'Off to the left, into somebody’s picnic. Bogey.'], ['putt', false, 'A long one across the {n} green. Two putts will do.', 'Three of them, in the end. {f} glares at the hole.'], ['chip', false, 'A little chip at the {n}. It looks simple.', 'Too short, and back down the slope. Bogey.']],
    bad: [['drive', false, 'The drive at the {n}. The driver comes out.', 'Into the trees. A squirrel is not pleased.'], ['iron', false, 'Water in front of the {n} green. {f} goes for it.', 'Splash. The duck gives it two out of ten.'], ['sand', false, 'In the bunker at the {n}.', 'Still in the bunker at the {n}.'], ['chip', false, 'Behind the {n} green, on a bare patch.', 'Across the green and off the other side. And then back again.']],
  };
  const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'last'];
  function shots(r, E, kid) {
    const me = E.rows.find(p => p.kidId === kid.id),
      riv = E.rows.find(p => p.rival),
      N = E.pars.length,
      out = [],
      used = new Set();
    const add = (p, i) => {
      const over = p.holes[i],
        par = E.pars[i],
        key = over <= -2 ? 'eagle' : over === -1 ? 'birdie' : over === 0 ? 'par' : over === 1 ? 'bogey' : 'bad',
        set = TELL[key].filter(z => !(par === 3 && z[0] === 'drive')),
        fresh = set.filter(z => !used.has(z[2])),
        z = r.pick(fresh.length ? fresh : set);
      used.add(z[2]);
      const nth = i === N - 1 ? 'last' : NTH[i],
        put = t => t.replace(/\{n\}/g, nth).replace(/\{f\}/g, p.name.split(' ')[0]);
      out.push({ i, who: p.kidId ? 'me' : 'rival', name: p.name, par, over, kind: z[0], ok: z[1], say: put(z[2]), then: put(z[3]) });
    };
    const big = me.holes.map((v, i) => ({ i, v: v <= -2 ? 5 : v === -1 ? 3 : v >= 2 ? 2.6 : v === 1 ? 0.6 : 0.5, r: r() })).map(q => ({ i: q.i, v: q.v + q.r + q.i / N }));
    const pick = new Set(big.filter(q => q.i < N - 1).sort((a, b) => b.v - a.v).slice(0, N > 9 ? 5 : 4).map(q => q.i)); // prettier-ignore
    pick.add(N - 1);
    // One of the rival's, when it matters.
    const late = riv ? riv.holes.map((v, i) => ({ v, i })).filter(q => q.i >= N / 2 && q.i < N - 1 && q.v < 0) : [];
    for (let i = 0; i < N; i++) {
      if (riv && late.length && late[late.length - 1].i === i && Math.abs(riv.cum[i] - me.cum[i]) <= 4) add(riv, i);
      if (pick.has(i)) add(me, i);
    }
    return out;
  }

  const PAY = [0, 10, 7, 5, 4, 4]; // points for the first five places
  const paid = (pos, of) => PAY[pos] || (pos <= of / 2 ? 2 : 1);
  const TOUR = [0, 100, 72, 56, 45, 38, 32, 28, 24, 21, 18, 16, 14, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  // The points table of the World Golf Tour: [{ name, pts, kidId, rival }]
  GT.kidTable = function () {
    const T = book().tour;
    if (!T) return [];
    return Object.entries(T.pts).map(([name, pts]) => ({ name, pts, kidId: (book().list.find(k => k.name === name) || {}).id, rival: !!book().rival && book().rival.name === name })).sort((a, b) => b.pts - a.pts); // prettier-ignore
  };
  const POINTS = [0, 1, 1, 2, 2]; // skill points for the first win at each stage
  function reward(W, k, res, E) {
    const Q = STAGES[E.stage],
      share = res.pos === 1 ? 1 : res.pos <= 3 ? 0.4 : 0;
    W.rep = Math.min(100, W.rep + Q.rep * share * (k.kit ? 1.25 : 1));
    if (res.pos === 1) {
      book().buzz = { until: GT.S.day + 6, by: [0.02, 0.035, 0.05, 0.07, 0.1][E.stage], id: k.id, name: k.name };
      if (GT.careerCup) GT.careerCup({ id: `${k.id}.${E.stage}.${GT.hash(E.cup + E.day + GT.S.id).toString(36)}`, key: `${k.id}.s${E.stage}`, cup: E.cup, who: k.name, big: E.stage }, POINTS[E.stage]);
    }
  }
  // What a tournament did to one of them.
  function after(W, k, E) {
    const p = E.rows.find(q => q.kidId === k.id),
      res = { day: E.day, cup: E.cup, stage: E.stage, pos: p.pos, of: E.rows.length, over: p.over },
      pts = paid(p.pos, E.rows.length),
      T = TRAITS[k.trait],
      half = p.pos <= E.rows.length / 2;
    k.res.unshift(res);
    if (k.res.length > 12) k.res.length = 12;
    k.pts += pts;
    if (p.pos === 1) k.wins++;
    if (!k.best || E.stage * 100 - p.pos > k.best) k.best = E.stage * 100 - p.pos;
    k.ab.nerve = clamp(k.ab.nerve + (0.9 + (p.pos <= 3 ? 1.1 : 0)) * T.nerve * (1 - k.ab.nerve / 110), 0, 99);
    k.joy = clamp(k.joy + (p.pos === 1 ? 14 : p.pos <= 3 ? 8 : half ? 2 : -7), 5, 100);
    k.form = clamp(k.form * 0.5 + (p.pos === 1 ? 0.3 : p.pos <= 3 ? 0.2 : half ? 0 : -0.15) + roll().normal() * 0.42, -1, 1);
    reward(W, k, res, E);
    const out = { res, pts, up: null };
    if (k.stage < 4 && k.pts >= STAGES[k.stage].need) {
      k.stage++;
      k.pts = 0;
      out.up = k.stage;
    }
    return out;
  }
  function day() {
    const K = book(),
      W = GT.W,
      done = [];
    const by = [0, 1, 2, 3, 4].map(s => K.list.filter(k => k.stage === s));
    by.forEach((L, stage) => {
      if (!L.length) return;
      const E = play(stage, L);
      if (stage === 4) {
        const T = K.tour,
          last = T.done === SEASON - 1;
        for (const p of E.rows) T.pts[p.name] = (T.pts[p.name] || 0) + (TOUR[p.pos] || 0) * (last ? 2 : 1);
        T.done++;
        E.tour = { year: T.year, done: T.done, of: SEASON };
      }
      const outs = L.map(k => ({ kid: k, ...after(W, k, E) }));
      if (stage === 4 && K.tour.done >= SEASON) {
        const table = GT.kidTable(),
          top = byId(table[0].kidId);
        E.table = table.slice(0, 8);
        if (top) {
          top.titles++;
          E.champion = top.id;
          W.rep = Math.min(100, W.rep + 6);
          K.buzz = { until: GT.S.day + 14, by: 0.16, id: top.id, name: top.name, champ: true };
          if (GT.careerCup) GT.careerCup({ id: `${top.id}.w${K.tour.year}.${GT.S.id}`, key: `${top.id}.world`, cup: 'The World Golf Tour', who: top.name, big: 4 }, 4);
        }
        K.tour = null;
      }
      done.push({ E, outs });
    });
    K.ev = GT.S.day + GAP;
    const on = lead(),
      mine = on && done.find(d => d.outs.some(o => o.kid === on));
    if (mine && K.rival) {
      const a = mine.E.rows.find(p => p.kidId === on.id),
        b = mine.E.rows.find(p => p.rival);
      if (b) {
        if (a.pos < b.pos) K.rival.won++;
        else K.rival.lost++;
        K.rival.gap = clamp(K.rival.gap + (a.pos < b.pos ? 0.5 : -0.4), -1, 7);
      }
    }
    GT.emit('kidCup', { on, main: mine || null, all: done, others: done.flatMap(d => d.outs).filter(o => o.kid !== on) });
  }
  GT.kidDay = day;

  /* ---------- one overtaking the other ---------- */
  const rank = (GT.kidRank = k => GT.kidLevel(k) + k.stage * 4);
  function overtaken() {
    const K = book(),
      on = lead();
    if (!on || K.list.length < 2) return;
    const top = K.list.filter(k => k !== on).sort((a, b) => rank(b) - rank(a))[0];
    if (rank(top) < rank(on) + 2.5 || (top.passed && GT.S.day - top.passed < 14)) return;
    top.passed = GT.S.day || 1;
    GT.emit('kidPassed', { kid: top, on });
  }

  /* ---------- little stories ---------- */
  const all = (k, n) => { for (const q of KEYS) k.ab[q] = clamp(k.ab[q] + n, 0, 99); }, // prettier-ignore
    joy = (k, n) => { k.joy = clamp(k.joy + n, 5, 100); }, // prettier-ignore
    form = (k, n) => { k.form = clamp(k.form + n, -1, 1); }, // prettier-ignore
    up = (k, q, n) => { k.ab[q] = clamp(k.ab[q] + n, 0, 99); }; // prettier-ignore
  // {f}: the first name. {r}: the rival. Each answer: [button, what it does, what happened].
  const STORIES = (GT.KID_STORIES = {
    sick: { when: k => k.trait === 'worrier' || k.ab.nerve < 40, title: 'Butterflies', text: '{f} has been sick twice and says it was the sandwich. It was not the sandwich. There is a tournament soon.', a: ['Tell a story about your own worst round', k => { up(k, 'nerve', 3); joy(k, 6); }, 'It was a very bad round. {f} laughed until the hiccups came, and forgot to be nervous.'], b: ['Practise the first tee shot, over and over', k => { up(k, 'straight', 2); joy(k, -3); }, 'After sixty of them the first tee is only a place with a peg in it.'] }, // prettier-ignore
    crowd: { when: k => k.trait === 'showoff', title: 'The trick shot', text: '{f} wants to hit a drive off the top of a teapot, in front of people, for a video.', a: ['Let them', k => { joy(k, 14); up(k, 'hit', 1.5); }, 'The teapot survived. The video has been seen by a great many people, and most of them now want a teapot.'], b: ['Keep the teapot in the kitchen', k => { up(k, 'straight', 2); joy(k, -6); }, '{f} sulked, and then hit forty very straight ones to show you.'] }, // prettier-ignore
    cloud: { when: k => k.trait === 'dreamer', title: 'Lost, near the seventh', text: '{f} went to look for a ball two hours ago, and has been found drawing a heron.', a: ['Admire the heron', k => { joy(k, 12); }, 'It is a good heron. It hangs in the clubhouse now, and {f} walks past it rather slowly.'], b: ['Hand over a pencil and a yardage book', k => { up(k, 'short', 2); up(k, 'putt', 1); }, '{f} has drawn every green on the course, with the slopes. And a heron on each.'] }, // prettier-ignore
    night: { when: k => k.trait === 'grafter', title: 'Still out there', text: 'It is dark, and {f} is putting by the light of a bicycle.', a: ['Send them home to bed', k => { joy(k, 8); form(k, 0.35); }, '{f} slept for eleven hours and came back sharper than the pencils.'], b: ['Hold the bicycle', k => { up(k, 'putt', 3); joy(k, -4); }, 'Another two hundred putts. You both have a cold now.'] }, // prettier-ignore
    frog: { when: k => k.trait === 'joker', title: 'The frog in the cup', text: 'A lady member has putted out and met a rubber frog. She would like a word with whoever did it.', a: ['Say it was you', k => { joy(k, 13); }, 'She did not believe you, but {f} will never forget it.'], b: ['Make {f} say sorry', k => { up(k, 'nerve', 3); joy(k, -4); }, 'It took some courage. She turned out to be a joker too, and has kept the frog.'] }, // prettier-ignore
    words: { when: k => k.trait === 'quiet', title: 'A speech', text: '{f} has been asked to say a few words at the prize giving. {f} has never said a few words.', a: ['Practise it together', k => { up(k, 'nerve', 3); }, 'The speech was "Thank you." It got the longest applause of the evening.'], b: ['Ask if a wave would do', k => { joy(k, 10); }, 'A wave was fine. People said it was moving.'] }, // prettier-ignore
    grip: { when: k => k.trait === 'stubborn', title: 'My way', text: 'The coach wants to change the grip. {f} does not. Neither of them has blinked since Tuesday.', a: ['Back the coach', k => { up(k, 'straight', 3.5); joy(k, -8); }, 'It felt dreadful for three days, and then the ball began to go straight. Nobody has mentioned it.'], b: ['Back {f}', k => { joy(k, 10); up(k, 'nerve', 1.5); }, '"Told you," said {f}, and holed the next four.'] }, // prettier-ignore
    grow: { when: (k, a) => a >= 12 && a <= 15, title: 'Growing', text: '{f} has grown four inches since the spring, and the clubs have not.', a: ['Pay for longer ones, $300', k => { GT.spend(300, 'other'); up(k, 'hit', 3.5); }, 'The ball goes a good deal further now. So does the breakfast bill.'], b: ['Wait until the growing stops', k => { up(k, 'hit', 1.5); form(k, -0.25); }, '{f} is hitting it further, and stooping.'] }, // prettier-ignore
    exam: { when: (k, a) => a >= 13 && a <= 18, title: 'Exams', text: 'There are exams next week. {f} has made a timetable, and it is mostly golf.', a: ['School first', k => { joy(k, 5); form(k, 0.25); all(k, -0.3); }, '{f} passed everything, even the one about rivers, and came back glad to see a bunker.'], b: ['An hour of putting between books', k => { up(k, 'putt', 2); joy(k, -4); }, 'It worked, mostly. The essay about the war mentions greens.'] }, // prettier-ignore
    rival: { when: (k, a, K) => !!K.rival, title: 'A word from {r}', text: '{r} has told everybody that {f} only wins when the wind is blowing. It has reached {f}.', a: ['Say nothing, and practise', k => { all(k, 0.7); }, 'There is a photograph of {r} on the back of the range door. It has some marks on it.'], b: ['Invite {r} for a game and cake', k => { joy(k, 9); up(k, 'nerve', 1.5); }, 'They had a very good afternoon and ate all the cake. They still want to beat each other.'] }, // prettier-ignore
    putter: { when: () => true, title: 'The broken putter', text: '{f} says the putter fell. It seems to have fallen across a knee.', a: ['Buy another, $150', k => { GT.spend(150, 'other'); joy(k, 9); }, '{f} said thank you, and sorry, and has given the new one a name.'], b: ['Putt with a wedge until Friday', k => { up(k, 'short', 2.5); up(k, 'putt', 1); joy(k, -5); }, 'It has done wonders for the chipping. The putter was mended with tape.'] }, // prettier-ignore
    slump: { when: k => k.form < -0.3 || k.joy < 45, title: 'It has all gone wrong', text: '{f} cannot hit a thing, and has asked what else people do on Saturdays.', a: ['Two days off, and the seaside', k => { joy(k, 20); k.form = Math.max(k.form, 0.1); }, '{f} came back sunburnt and hit the first one down the middle.'], b: ['Back to the very beginning', k => { up(k, 'straight', 2.5); form(k, 0.3); }, 'Feet, hands, ball. By the evening it was a golf swing again.'] }, // prettier-ignore
    paper: { when: k => k.stage >= 1 && k.wins > 0, title: 'In the paper', text: 'The local paper wants to write about {f}, with a photograph beside a tractor.', a: ['Do it, with the club behind them', (k, W) => { W.rep = Math.min(100, W.rep + 1); joy(k, 4); }, 'A whole page. The tractor looks very well, and the club looks even better.'], b: ['Let them practise in peace', k => { all(k, 0.6); }, 'The paper wrote about a large marrow instead.'] }, // prettier-ignore
    offer: { when: k => k.stage >= 2, title: 'Another club asks', text: 'A smart club two counties away has offered {f} a room, a coach and a bicycle.', a: ['Give them a bicycle, $400', k => { GT.spend(400, 'other'); joy(k, 16); }, 'It is red. The smart club has been told that {f} is quite happy where they are.'], b: ['Let {f} decide', k => { joy(k, 5); up(k, 'nerve', 2.5); }, '{f} went to look, came back, and said that their soup was no good.'] }, // prettier-ignore
    home: { when: k => k.stage >= 3, title: 'A long way from home', text: '{f} rings from a hotel. The room is nice, the food is nice, and it is all horrible.', a: ['Drive there with a cake, $200', k => { GT.spend(200, 'other'); joy(k, 18); }, 'Six hours each way. The cake had moved, but {f} did not mind.'], b: ['Talk until they fall asleep', k => { joy(k, 8); up(k, 'nerve', 2); }, 'You talked about drains, mostly. It worked.'] }, // prettier-ignore
    caddie: { when: k => k.stage >= 3, title: 'Who carries the bag?', text: '{f} needs a caddie. There is a man with thirty years of tour golf, and there is {f}’s gran.', a: ['The man with the notebook, $900', k => { GT.spend(900, 'other'); up(k, 'straight', 1.5); up(k, 'putt', 1.5); }, 'He knows every blade of grass by name. He does not know any jokes.'], b: ['Gran', k => { joy(k, 14); up(k, 'nerve', 2.5); }, 'She told a famous player to tuck his shirt in. {f} has never been calmer.'] }, // prettier-ignore
  });
  const fill = (t, k) => { const R = book().rival; return t.replace(/\{f\}/g, first(k)).replace(/\{r\}/g, R ? R.name.split(' ')[0] : 'the other one'); }; // prettier-ignore
  function tell() {
    const K = book(),
      k = lead();
    if (!k || K.ask) return;
    const a = GT.kidAge(k),
      r = roll(),
      key = r.pick(Object.keys(STORIES).filter(s => !K.told.includes(`${k.id}.${s}`) && STORIES[s].when(k, a, K)).flatMap(s => (s === 'slump' || STORIES[s].when.length < 1 ? [s] : [s, s]))) || null;
    K.story = GT.S.day + r.int(6, 8);
    if (!key) return;
    K.told.push(`${k.id}.${key}`);
    if (K.told.length > 60) K.told.shift();
    K.ask = { key, id: k.id, day: GT.S.day };
    GT.emit('kidStory', GT.kidAsk());
  }
  GT.kidAsk = function () {
    const q = GT.S && GT.S.kids && GT.S.kids.ask,
      k = q && byId(q.id),
      s = k && STORIES[q.key];
    return s ? { kid: k, key: q.key, title: fill(s.title, k), text: fill(s.text, k), a: fill(s.a[0], k), b: fill(s.b[0], k) } : null;
  };
  GT.answerKid = function (which) {
    const q = GT.kidAsk();
    if (!q) return null;
    const z = STORIES[q.key][which === 'b' ? 'b' : 'a'];
    z[1](q.kid, GT.W);
    book().ask = null;
    return { kid: q.kid, text: fill(z[2], q.kid) };
  };

  /* ---------- the days ---------- */
  GT.on('dayStart', () => {
    if (!live() || !GT.S.kids) return;
    const K = book(),
      W = GT.W,
      S = GT.S;
    K.day = S.day;
    if (K.cand && K.cand.done && S.day - K.cand.day > 1) GT.pickKid(!K.list.length); // nobody answered: the first one is taken on, others are let go
    else if (K.cand && !K.cand.done && S.day - K.cand.day > 1) { K.cand = null; K.next = S.day; } // prettier-ignore
    if (!K.list.length) return;
    if (GT.openHoles(W).length) for (const k of K.list) train(W, k, k.id === K.on);
    for (const k of K.list) k.joy += (62 - k.joy) * 0.06;
    if (K.ask && S.day - K.ask.day > 2) {
      const r = GT.answerKid('b');
      if (r) GT.tell(r.text, 'info', null, 'club:kids');
    }
    if (S.day >= K.story && K.ev !== S.day) tell();
    overtaken();
  });
  let beat = 0;
  GT.systems.push({
    name: 'kids',
    reset() {
      beat = 0;
      today = { day: -1, out: {} };
    },
    step(dt) {
      if ((beat += dt) < 1) return;
      beat = 0;
      const S = GT.S,
        K = S.kids;
      if (!K || !live() || !K.list.length) return;
      if (S.day >= K.ev && S.tod >= 13) day();
    },
  });

  /* ---------- what it does for the club ---------- */
  // For the reasons why people come (club.js).
  GT.kidReasons = function () {
    const K = live() && GT.S.kids,
      b = K && K.buzz;
    if (!b || GT.S.day > b.until) return [];
    return [{ key: 'kid', by: 1 + b.by, up: b.champ ? `Everybody wants to see where ${b.name} learned to play.` : `${b.name} won, and people want to see the club.`, down: '', least: 0.01 }];
  };
  if (GT.TREE)
    GT.TREE.push({
      key: 'academy',
      name: 'Academy',
      who: 'Children with big plans',
      want: 'A young golfer learns whatever your course teaches, and takes it to tournaments all over the world.',
      fit: () => (live() && GT.S.kids && GT.S.kids.list.length ? 0.52 + Math.min(0.2, GT.S.kids.list.length * 0.05) : 0.2),
      steps: [
        { name: 'Open afternoons', line: 'Anybody under twelve may have a go. Bring a coat.', gives: ['Promising children turn up more often', 'Your young golfers learn a little faster'] },
        { name: 'Good coaching', line: 'Somebody who can say what went wrong, and does not.', gives: ['Your young golfers learn a good deal faster'] },
        { name: 'An eye for talent', line: 'You can hear it in the sound of the ball.', gives: ['The children you find have more talent', 'They learn a little faster still'] },
      ],
    });

  /* ---------- a new club, and saves ---------- */
  // They have come along to another club (career.js): the days are counted from the new one's first day.
  GT.kidsMoved = function (S) {
    const K = S.kids;
    if (!K) return;
    const by = S.day - (K.day || 0);
    for (const k of K.list) {
      for (const q of ['born', 'found']) k[q] += by;
      for (const q of k.res) q.day += by;
      delete k.passed;
      delete k.played;
    }
    K.day = S.day;
    K.ev = S.day + 3;
    K.story = S.day + 5;
    K.next = S.day + 6;
    K.cand = K.ask = K.buzz = null;
  };
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v),
    num = (v, or, lo, hi) => clamp(typeof v === 'number' && isFinite(v) ? v : or, lo, hi),
    int = (v, or, lo, hi) => Math.round(num(v, or, lo, hi)),
    text = (v, n, or) => GT.cleanName(typeof v === 'string' ? v : '', n) || or,
    DAY = [-1e6, 1e6];
  function goodKid(o) {
    if (!isObj(o) || !isObj(o.ab) || !isObj(o.look) || !/^k[a-z0-9]{1,12}$/.test(o.id)) return null;
    const ab = {},
      gift = {};
    for (const q of KEYS) {
      ab[q] = num(o.ab[q], 15, 0, 99);
      gift[q] = num(isObj(o.gift) ? o.gift[q] : 1, 1, 0.5, 1.6);
    }
    const own = (T, k, or) => (Object.prototype.hasOwnProperty.call(T, k) ? k : or);
    const k = { id: o.id, name: text(o.name, 40, 'Somebody small'), look: Object.assign({}, o.look), age: int(o.age, 10, 5, 60), born: int(o.born, 0, ...DAY), ab, gift, good: own(AB, o.good, 'putt'), bad: own(AB, o.bad, 'hit'), talent: num(o.talent, 1, 0.7, 1.4), trait: own(TRAITS, o.trait, 'quiet'), form: num(o.form, 0, -1, 1), joy: num(o.joy, 60, 0, 100), stage: int(o.stage, 0, 0, 4), pts: int(o.pts, 0, 0, 999), wins: int(o.wins, 0, 0, 9999), best: num(o.best, 0, -100, 500), gear: int(o.gear, 0, 0, 3), kit: o.kit === true, focus: own(AB, o.focus, null), found: int(o.found, 0, ...DAY), titles: int(o.titles, 0, 0, 999), res: [] };
    for (const q of Array.isArray(o.res) ? o.res.slice(0, 12) : []) if (isObj(q)) k.res.push({ day: int(q.day, 0, ...DAY), cup: text(q.cup, 50, 'A cup'), stage: int(q.stage, 0, 0, 4), pos: int(q.pos, 9, 1, 99), of: int(q.of, 12, 1, 99), over: int(q.over, 0, -99, 99) }); // prettier-ignore
    for (const q of ['passed', 'played']) if (typeof o[q] === 'number') k[q] = int(o[q], 0, ...DAY);
    return k;
  }
  GT.goodKids = function (o) {
    if (!isObj(o)) return undefined;
    const list = [];
    for (const q of Array.isArray(o.list) ? o.list : []) {
      const k = goodKid(q);
      if (k && list.length < MOST && !list.some(z => z.id === k.id)) list.push(k);
    }
    const K = { day: int(o.day, 0, ...DAY), on: list.some(k => k.id === o.on) ? o.on : list.length ? list[0].id : null, list, cand: null, next: int(o.next, 0, ...DAY), ev: int(o.ev, 0, ...DAY), cups: {}, ask: null, story: int(o.story, 0, ...DAY), told: (Array.isArray(o.told) ? o.told : []).filter(t => typeof t === 'string' && t.length < 40).slice(-60), rival: null, tour: null, buzz: null, show: o.show === 'results' ? 'results' : 'ask', n: int(o.n, 0, 0, 1e9), tours: int(o.tours, 0, 0, 1e4) };
    if (isObj(o.cups)) for (let s = 0; s < 5; s++) if (o.cups[s]) K.cups[s] = int(o.cups[s], 0, 0, 1e6);
    if (isObj(o.cand) && goodKid(o.cand.kid)) K.cand = { day: int(o.cand.day, 0, ...DAY), kid: goodKid(o.cand.kid), done: o.cand.done === true, card: Array.isArray(o.cand.card) ? o.cand.card.slice(0, 18).filter(Array.isArray).map(c => [int(c[0], 4, 1, 30), int(c[1], 4, 3, 5)]) : [] };
    if (isObj(o.ask) && Object.prototype.hasOwnProperty.call(STORIES, o.ask.key) && list.some(k => k.id === o.ask.id)) K.ask = { key: o.ask.key, id: o.ask.id, day: int(o.ask.day, 0, ...DAY) };
    if (isObj(o.rival) && isObj(o.rival.look)) K.rival = { name: text(o.rival.name, 40, 'Rosalind Crane'), look: Object.assign({}, o.rival.look), club: text(o.rival.club, 40, 'another club'), gap: num(o.rival.gap, 3, -5, 10), won: int(o.rival.won, 0, 0, 9999), lost: int(o.rival.lost, 0, 0, 9999), trait: ['smug', 'nice', 'loud'].includes(o.rival.trait) ? o.rival.trait : 'nice' };
    if (isObj(o.tour) && Array.isArray(o.tour.field)) {
      const T = { year: int(o.tour.year, 1, 1, 1e4), done: int(o.tour.done, 0, 0, SEASON - 1), field: o.tour.field.slice(0, 30).filter(isObj).map(q => ({ name: text(q.name, 40, 'Somebody'), from: text(q.from, 30, 'Wales'), lvl: num(q.lvl, 79, 0, 99) })), pts: {} };
      if (isObj(o.tour.pts)) for (const [n, v] of Object.entries(o.tour.pts).slice(0, 40)) if (text(n, 40, '') === n && n !== '__proto__') T.pts[n] = int(v, 0, 0, 1e4);
      if (T.field.length > 15) K.tour = T;
    }
    if (isObj(o.buzz)) K.buzz = { until: int(o.buzz.until, 0, ...DAY), by: num(o.buzz.by, 0, 0, 0.2), id: String(o.buzz.id).slice(0, 14), name: text(o.buzz.name, 40, 'Your golfer'), champ: o.buzz.champ === true };
    return K;
  };
})();
