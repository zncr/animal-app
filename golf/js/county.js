/* The county round the club: six towns that grow, the four rival clubs, and where everybody who plays here came from.
 * Towns grow by themselves, and those near a well-known club grow faster. How many people live there decides a little of how many come.
 * W.county = { towns: [{name, miles, turn, people, from, road, size}], clubs: [{miles, turn}], ads: {town: last day}, week, last, best: {miles, name} }
 * week and last = { n: [visitors from each town], far, abroad }. miles is by road, and turn is the direction in which it lies. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp;
  const NAMES = 'Muddlecombe,Nether Dimple,Upper Shanking,Bunkerton,Little Foozle,Wedgebury,Fairwater,Duckhook,Mulligan Cross,Tumblewick,Old Rakeham,Slicing Parva,Puttlesby,Great Divotham,Hookstone,Teasel Green,Wormley Flats,Sandwell Bottom'.split(',');
  const CITIES = 'Parchester,Port Albatross,Birdieham,Eaglesborough,New Mashie'.split(',');
  const FAR = [['the capital', 130], ['the north coast', 210], ['the lakes', 95], ['the islands', 260], ['the far west', 170]]; // prettier-ignore
  const ABROAD = [['Norway', 700], ['Japan', 5900], ['Canada', 3400], ['Portugal', 1000], ['New Zealand', 11400], ['Kenya', 4200]]; // prettier-ignore
  const START = [[3.5, 900], [6, 2400], [10, 7000], [15, 16000], [24, 52000], [38, 210000]]; // prettier-ignore
  const RIVALS = [5, 9, 14, 20];
  const ROUND = ['t0', 'c2', 't2', 'c0', 't4', 't1', 'c3', 't3', 'c1', 't5']; // who lies next to whom, going round
  const SIZES = [
    { name: 'village', least: 0 },
    { name: 'small town', least: 5000 },
    { name: 'town', least: 20000 },
    { name: 'city', least: 100000 },
  ];
  const ADS = 7, // days that posters stay up
    PULL = 0.5, // how many more come from a town with posters
    MOST = 0.25; // the most that all posters together can do
  const sizeOf = n => SIZES.reduce((a, q, i) => (n >= q.least ? i : a), 0);
  const blank = () => ({ n: START.map(() => 0), far: 0, abroad: 0 });
  GT.TOWN_SIZES = SIZES;

  GT.county = function (W) {
    if (W.county) return W.county;
    const kin = GT.kinCounty && GT.kinCounty(W); // a second course in the same country (lands.js)
    if (kin) return (W.county = kin);
    const r = GT.rng(GT.hash(`${W.id}.${W.seed}.county`)),
      names = NAMES.slice(),
      first = r() * 6.28,
      turn = {};
    ROUND.forEach((k, i) => (turn[k] = Math.round((first + (i / ROUND.length) * Math.PI * 2 + r.range(-0.09, 0.09)) * 1000) / 1000));
    const C = (W.county = {
      towns: START.map(([miles, people], i) => {
        const n = Math.round(people * r.range(0.85, 1.15));
        return { name: i === 5 ? r.pick(CITIES) : names.splice(r.int(0, names.length - 1), 1)[0], miles: Math.round(miles * r.range(0.9, 1.1) * 10) / 10, turn: turn['t' + i], people: n, from: n, road: false, size: sizeOf(n) };
      }),
      clubs: RIVALS.map((miles, i) => ({ miles: Math.round(miles * r.range(0.9, 1.1)), turn: turn['c' + i] })),
      ads: {},
      week: blank(),
      last: null,
      best: null,
    });
    return C;
  };

  /* ---------- who comes from where ---------- */
  // How far people will travel for a club, in miles. A new road makes the journey feel shorter.
  const reachOf = W => 3 + W.stars * 4.5;
  const feels = t => t.miles * (t.road ? 0.75 : 1);
  const fame = W => (W.stars / 5) * clamp(W.rep / 80, 0.1, 1);
  const adOn = (W, i) => GT.county(W).ads[i] !== undefined && GT.county(W).ads[i] >= GT.S.day;
  const weigh = (W, t, people) => people ** 0.8 * Math.exp(-feels(t) / reachOf(W));
  function weights(W) {
    return GT.county(W).towns.map((t, i) => weigh(W, t, t.people) * (adOn(W, i) ? 1 + PULL : 1));
  }
  // What part of the visitors comes from each town, posters aside.
  function parts(W) {
    const L = GT.county(W).towns.map(t => weigh(W, t, t.people)),
      sum = L.reduce((a, v) => a + v, 0) || 1;
    return L.map(v => v / sum);
  }
  // The golfers of a town choose between the player and the neighbours, by stars, name, price and distance: [you, club 1 ...], adding up to 1.
  GT.townShare = function (W, t) {
    const C = GT.county(W),
      R = GT.rivals(W),
      spot = q => [Math.cos(q.turn) * q.miles, Math.sin(q.turn) * q.miles],
      T = spot(t),
      far = q => {
        const p = spot(q);
        return Math.hypot(p[0] - T[0], p[1] - T[1]);
      },
      like = (stars, rep, fee, holes, miles) => (0.4 + stars * 0.4) * (0.4 + rep / 100) * Math.sqrt(Math.max(0, holes) / 9) * Math.max(1, fee) ** -0.3 * Math.exp(-miles / (4 + stars * 4)),
      L = [like(W.stars, W.rep, W.fee, GT.openHoles(W).length, feels(t)), ...R.clubs.map((c, i) => like(c.stars, c.rep, c.fee, c.holes, far(C.clubs[i])))],
      sum = L.reduce((a, v) => a + v, 0) || 1;
    return L.map(v => v / sum);
  };
  function origin(W, r) {
    const C = GT.county(W),
      far = W.stars > 2 ? (W.stars - 2) * 0.045 * clamp(W.rep / 70, 0, 1) : 0,
      abroad = W.stars > 3 ? (W.stars - 3) * 0.02 + (GT.S.flags.world ? 0.05 : 0) : 0,
      q = r();
    if (q < abroad) return { key: 'abroad', at: r.pick(ABROAD) };
    if (q < abroad + far) return { key: 'far', at: r.pick(FAR) };
    const L = weights(W);
    let roll = r() * L.reduce((a, v) => a + v, 0),
      i = 0;
    while (i < L.length - 1 && (roll -= L[i]) > 0) i++;
    return { key: i, at: [C.towns[i].name, C.towns[i].miles] };
  }
  const spawn = GT.spawnGroup;
  let count = 0;
  GT.spawnGroup = function (o) {
    const grp = spawn(o),
      W = GT.W;
    if (!grp || grp.kind !== 'visitor' || GT.S.demo) return grp;
    // Dice of its own, so that the rest of the game goes on as it would have.
    const q = origin(W, GT.rng(GT.hash(`${W.seed}.${GT.S.day}.${GT.S.tod.toFixed(3)}.${count++}`))),
      C = GT.county(W),
      n = grp.players.length;
    if (typeof q.key === 'number') C.week.n[q.key] += n;
    else C.week[q.key] += n;
    for (const g of grp.players) g.town = q.at;
    if (!C.best || q.at[1] > C.best.miles) C.best = { miles: q.at[1], name: q.at[0] };
    return grp;
  };
  // One week in full: {rows: [{key, name, miles, n}] nearest first, all, half: miles within which half of them live}.
  GT.whereFrom = function (W, week) {
    const C = GT.county(W),
      w = week || blank(),
      rows = C.towns.map((t, i) => ({ key: i, name: t.name, miles: t.miles, n: w.n[i] || 0 })).sort((a, b) => a.miles - b.miles),
      all = rows.reduce((a, q) => a + q.n, 0) + w.far + w.abroad;
    rows.push({ key: 'far', name: 'The rest of the country', miles: null, n: w.far }, { key: 'abroad', name: 'Other countries', miles: null, n: w.abroad });
    let sum = 0,
      half = null;
    for (const q of rows) if ((sum += q.n) >= all / 2 && half === null && all) half = q.miles === null ? 90 : q.miles;
    return { rows, all, half };
  };

  /* ---------- what it does to the crowd ---------- */
  // Bigger towns mean more golfers, but gently: {by, name of the town that did most}.
  GT.townPull = function (W) {
    if (!W.county) return { by: 1, name: '' };
    let now = 0,
      was = 0,
      top = null;
    for (const t of W.county.towns) {
      const a = weigh(W, t, t.people),
        b = weigh(W, t, t.from);
      now += a;
      was += b;
      if (!top || a - b > top.v) top = { v: a - b, name: t.name };
    }
    return { by: 1 + clamp((now / (was || 1) - 1) * 0.3, 0, 0.15), name: top ? top.name : '' };
  };
  GT.posterPull = function (W) {
    if (!W.county) return { by: 1, names: [] };
    const P = parts(W),
      on = P.map((v, i) => i).filter(i => adOn(W, i));
    return { by: 1 + Math.min(MOST, on.reduce((a, i) => a + P[i] * PULL, 0)), names: on.map(i => W.county.towns[i].name) };
  };
  GT.posterCost = (W, i) => GT.costOf(Math.round((100 + 5.5 * Math.sqrt(GT.county(W).towns[i].people)) / 10) * 10);
  // About how many more visitors a day the posters would bring.
  GT.posterGain = function (W, i) {
    const C = GT.county(W),
      w = C.last || C.week,
      days = C.last ? 7 : GT.weekday() + 0.5;
    return (GT.whereFrom(W, w).all / days) * parts(W)[i] * PULL;
  };
  GT.posterWhyNot = function (W, i) {
    if (!GT.county(W).towns[i]) return 'There is no such town.';
    if (adOn(W, i)) return 'Your posters are up already.';
    return GT.can(GT.posterCost(W, i)) ? null : 'You cannot afford that yet.';
  };
  GT.putPosters = function (W, i) {
    const why = GT.posterWhyNot(W, i);
    if (why) return { ok: false, why };
    GT.spend(GT.posterCost(W, i), 'ads');
    GT.county(W).ads[i] = GT.S.day + ADS - 1;
    return { ok: true };
  };
  GT.postersOn = adOn;

  /* ---------- towns grow ---------- */
  function grow(W) {
    const C = GT.county(W);
    for (const t of C.towns) {
      const rate = 0.002 + 0.014 * fame(W) * Math.exp(-t.miles / 14);
      t.people = Math.min(600000, t.from * 14, Math.round(t.people * (1 + rate) + 0.5));
      const size = sizeOf(t.people),
        near = t.miles < 16 && W.stars > 1;
      if (size > t.size) {
        t.size = size;
        GT.tell(`${t.name} has grown into a ${SIZES[size].name}.${near ? ' People say it is because of the golf.' : ''}`, 'good');
      } else if (!t.road && t.people > t.from * 1.5) {
        t.road = true;
        GT.tell(`A new road to ${t.name} has opened. The drive to the club is shorter now.`, 'good');
      }
    }
    for (const i in C.ads) if (C.ads[i] < GT.S.day) delete C.ads[i];
  }
  GT.on('dayStart', () => {
    const W = GT.W;
    if (!W || GT.S.demo) return;
    grow(W);
    if (GT.weekday() === 0) {
      W.county.last = W.county.week;
      W.county.week = blank();
    }
  });
  // The neighbours are friendly, and leave a club alone until it has found its feet.
  const pull = GT.rivalPull;
  GT.rivalPull = function (W) {
    const q = pull(W);
    return q && W.stars < 2 && q.by < 1 ? null : q;
  };

  GT.goodCounty = function (o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.towns) || o.towns.length !== START.length || !Array.isArray(o.clubs) || o.clubs.length !== RIVALS.length) return undefined;
    const n = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d),
      week = w => {
        const b = blank();
        if (!w || typeof w !== 'object') return b;
        b.n = b.n.map((_, i) => Math.floor(n(Array.isArray(w.n) ? w.n[i] : 0, 0)));
        b.far = Math.floor(n(w.far, 0));
        b.abroad = Math.floor(n(w.abroad, 0));
        return b;
      },
      ads = {};
    for (let i = 0; i < START.length; i++) if (o.ads && Number.isFinite(o.ads[i])) ads[i] = o.ads[i];
    return {
      towns: o.towns.map((t, i) => {
        t = t && typeof t === 'object' ? t : {};
        const from = clamp(n(t.from, START[i][1]), 100, 600000),
          people = clamp(Math.round(n(t.people, from)), 100, 600000);
        return { name: GT.cleanName(t.name, 28) || NAMES[i], miles: clamp(n(t.miles, START[i][0]), 1, 100), turn: Number.isFinite(t.turn) ? t.turn : i, people, from, road: !!t.road, size: sizeOf(people) };
      }),
      clubs: o.clubs.map((c, i) => ({ miles: clamp(n(c && c.miles, RIVALS[i]), 1, 100), turn: c && Number.isFinite(c.turn) ? c.turn : i + 0.5 })),
      ads,
      week: week(o.week),
      last: o.last ? week(o.last) : null,
      best: o.best && typeof o.best.name === 'string' && Number.isFinite(o.best.miles) ? { miles: o.best.miles, name: o.best.name.slice(0, 40) } : null,
    };
  };
})();
