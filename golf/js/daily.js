/* The hole of the day: one small challenge for every date, the same for everybody, on a piece of land of its own.
 *
 * The first half makes the challenge from the date, keeps the player's best scores, and puts the club aside and back again; it needs no page.
 * The second half is the round and the cards.
 *
 * GT.settings.daily = { days: { '2026-05-14': { k: kind, v: best score or null, n: tries } }, last: the last date played, run: days in a row }.
 * Scores are in squares for distances and in strokes for the rest. The record follows the player to their other devices beside the saves. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { SURF, N, clamp } = GT,
    D = (GT.daily = {});

  /* ---------- the kinds, taken in turn ---------- */
  // tries: balls or places to play from. low: a lower score is better. single: every ball is one stroke and is measured where it stops.
  D.KINDS = [
    { key: 'near', name: 'Nearest the pin', shapes: ['short', 'pond', 'island', 'beach', 'cannon'], tries: 3, low: true, single: true, wind: [4, 13], line: 'Three balls from the tee. The closest dry one counts.' },
    { key: 'drive', name: 'Longest drive', shapes: ['long', 'straight'], tries: 3, low: false, single: true, wind: [2, 11], line: 'Three balls from the tee. The longest that stops on the fairway counts.' },
    { key: 'gale', name: 'One hole in a gale', shapes: ['straight', 'left', 'right', 'lake', 'stream', 'temptation', 'cannon', 'snake'], tries: 1, low: true, wind: [17, 25], line: 'Play the hole in as few strokes as you can. Hold on to your hat.' },
    { key: 'sand', name: 'Out of the sand', shapes: ['beach'], tries: 3, low: true, wind: [2, 8], line: 'Three bunkers. Get out and down from each in as few strokes as you can.' },
    { key: 'putt', name: 'Long putts', shapes: ['straight', 'left', 'right', 'temptation'], tries: 4, low: true, single: true, wind: [1, 6], line: 'Four long putts, one stroke each. What is left over is added up.' },
  ];
  D.kind = key => D.KINDS.find(k => k.key === key) || null;

  /* ---------- dates ---------- */
  const two = n => String(n).padStart(2, '0');
  D.now = () => new Date();
  // The player's own date, so the challenge changes at their midnight.
  D.date = d => {
    d = d || D.now();
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  };
  const DATE = /^(\d{4})-(\d\d)-(\d\d)$/;
  const dayNo = date => {
    const q = DATE.exec(date);
    return q ? Math.round(Date.UTC(+q[1], +q[2] - 1, +q[3]) / 864e5) : NaN;
  };
  D.shift = (date, by) => new Date((dayNo(date) + by) * 864e5).toISOString().slice(0, 10);
  D.kindOn = date => D.KINDS[((dayNo(date) % 5) + 5) % 5];

  /* ---------- making the challenge ---------- */
  // Everybody plays with the same borrowed clubs and the same middling abilities. Only the face and the name are the player's own.
  const BORROWED = { clubs: 1, ab: { power: 5, accuracy: 5, short: 5, putt: 5 } };
  const stage = (W, day, tod, me, club) => ({
    v: 1, id: 'daily', demo: true, name: 'Hole of the day', mode: 'sandbox', diff: 1, made: 0, saved: 0, played: 0, day, tod, money: 1e9, loan: 0,
    me: Object.assign({}, me, BORROWED, { ab: Object.assign({}, BORROWED.ab), rounds: [], loose: [] }), club: Object.assign({ a: '#0f7c78', b: '#ffd23f', badge: 0 }, club),
    sites: W ? [W] : [], cur: 0, flags: {}, book: { holes: {}, aces: [], rounds: [], wins: [], champs: [] }, news: [], ledger: [], today: {},
  });
  const SKIES = { sun: [0.12, 0], cloud: [0.75, 0], rain: [0.9, 0.55] };
  const spots = (W, pin, test) => {
    const out = [];
    for (let y = Math.floor(pin.y - 7); y <= pin.y + 7; y++) for (let x = Math.floor(pin.x - 7); x <= pin.x + 7; x++) if (GT.inside(x, y) && GT.surfAt(W, x + 0.5, y + 0.5) === test) out.push({ x: x + 0.5, y: y + 0.5, d: GT.dist(x + 0.5, y + 0.5, pin.x, pin.y) });
    return out;
  };
  // Where each ball is played from, when that is not the tee. Null if this green will not do.
  const FROM = {
    // three different bunkers, or at least different ends of them, none of them a tap from the flag
    sand(W, h, r) {
      const L = spots(W, h.pin, SURF.SAND).filter(p => p.d > 2.2 && p.d < 5.6 && [0.4, -0.4].every(o => GT.surfAt(W, p.x + o, p.y) === SURF.SAND || GT.surfAt(W, p.x, p.y + o) === SURF.SAND)),
        out = [];
      while (L.length && out.length < 3) {
        const p = L.splice(r.int(0, L.length - 1), 1)[0];
        if (out.every(q => GT.dist(p.x, p.y, q.x, q.y) > 2.6)) out.push(p);
      }
      return out.length === 3 ? out : null;
    },
    // each a little longer than the one before
    putt(W, h, r) {
      const out = [];
      for (const base of [0.85, 1.2, 1.55, 1.9]) {
        const far = base * r.range(0.85, 1.12);
        const L = [];
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2,
            p = { x: h.pin.x + Math.cos(a) * far, y: h.pin.y + Math.sin(a) * far };
          if ([0, 0.5, 1].every(t => GT.surfAt(W, GT.lerp(p.x, h.pin.x, t), GT.lerp(p.y, h.pin.y, t)) === SURF.GREEN) && out.every(q => GT.dist(p.x, p.y, q.x, q.y) > 0.8)) L.push(p);
        }
        if (!L.length) return null;
        out.push(r.pick(L));
      }
      return out;
    },
  };
  // The challenge of a date: {date, kind, W, hole, from, sky, wind, day, tod}. The date is the seed, so it comes out the same everywhere.
  D.make = function (date) {
    const seed = GT.hash('fore sale ' + date),
      r = GT.rng(seed),
      kind = D.kindOn(date),
      keep = { S: GT.S, W: GT.W, R: GT.R, emit: GT.emit };
    const biome = r.pick(['park', 'park', 'links', 'links', 'desert', 'mountain']),
      day = r.int(0, 20), // spring to autumn; nobody should have to putt on snow
      mph = r.range(kind.wind[0], kind.wind[1]),
      dir = r() * Math.PI * 2,
      weather = biome === 'desert' ? 'sun' : r.pick(['sun', 'sun', 'cloud', kind.key === 'gale' ? 'rain' : 'cloud']);
    let out = null;
    // The club must not hear of any of this, so nothing is announced while the land is being made.
    GT.emit = () => {};
    GT.R = GT.rng(seed + 1);
    try {
      for (let field = 0; field < 12 && !out; field++) {
        GT.S = stage(null, day, 12);
        const W = GT.makeSite(biome, 1 + ((seed + field * 7919) % 999983), 'Hole of the day');
        W.id = 'daily';
        W.rev = 1e6 + (seed % 1e6) * 100; // never the same number as a real course, for those who remember things by it
        W.own.fill(1);
        GT.S.sites.push(W);
        GT.W = W;
        GT.reindex(W);
        for (let k = 0; k < 260 && !out; k++) {
          const shape = r.pick(kind.shapes),
            S = GT.SHAPES.find(q => q.key === shape),
            plan = GT.planHole(W, GT.shapeHole(S, r.int(16, 80), r.int(14, 74), r() * Math.PI * 2, r() < 0.5));
          if (plan.wrong.length) continue;
          const made = GT.addHole(plan);
          if (!made.ok) continue;
          const h = made.hole,
            from = FROM[kind.key] ? FROM[kind.key](W, h, r) : null;
          if (FROM[kind.key] && !from) {
            W.holes = []; // the green stays behind, as a bit of somebody else's course
            continue;
          }
          const C = { date, kind, W, hole: h, from, day, tod: r.range(8.5, 17.5), sky: { kind: weather, cloud: SKIES[weather][0], rain: SKIES[weather][1], temp: r.int(11, 24), wind: mph, dir, text: '' }, wind: { x: Math.cos(dir) * mph, y: Math.sin(dir) * mph } };
          // A fair test: a better player does better, and a drive can find the fairway at all.
          C.usual = { club: usual(C, 0.5, seed), pro: usual(C, 1, seed) };
          if (D.better(kind.key, C.usual.pro, C.usual.club) && (kind.key !== 'drive' || C.usual.club > 15)) out = C;
          else W.holes = [];
        }
      }
    } finally {
      Object.assign(GT, keep);
    }
    out.grass = out.W.g.slice();
    return out;
  };
  // Where ball number k is played from.
  D.spot = (C, k) => (C.from ? C.from[k] : C.hole.tee);
  // What one ball is worth once it has stopped: a number, or null if it does not count. from is where it was hit.
  D.worth = function (C, q, from) {
    const pin = C.hole.pin,
      d = q.res === 'holed' ? 0 : GT.dist(q.end.x, q.end.y, pin.x, pin.y);
    if (C.kind.key === 'drive') {
      const s = q.res === 'ok' ? GT.surfAt(C.W, q.end.x, q.end.y) : -1;
      return s === SURF.FAIRWAY || s === SURF.GREEN ? GT.dist(q.end.x, q.end.y, from.x, from.y) : null;
    }
    if (C.kind.key === 'putt') return d;
    return q.res === 'ok' || q.res === 'holed' ? d : null;
  };
  // The score so far, from what each ball was worth: the best one, or all of them added up.
  D.score = function (C, L) {
    const K = C.kind;
    if (K.key === 'near' || K.key === 'drive') {
      const real = L.filter(v => v !== null);
      return real.length ? (K.low ? Math.min(...real) : Math.max(...real)) : null;
    }
    return L.reduce((a, v) => a + v, 0);
  };
  // What somebody of a certain standard usually manages, found by letting them play it on paper: the middle of many tries, or the average number of strokes.
  function usual(C, skill, seed) {
    const g = { skill, reach: GT.reachOf(skill) },
      r = GT.rng(seed + 7),
      L = [],
      K = C.kind;
    for (let i = 0; i < 61; i++) {
      const balls = [];
      for (let k = 0; k < K.tries; k++) {
        const p = D.spot(C, k);
        if (K.single) {
          const o = GT.swing(C.W, g, GT.plan(C.W, g, C.hole.pin, p.x, p.y, C.wind), p.x, p.y, r);
          o.pin = C.hole.pin;
          o.wind = C.wind;
          balls.push(D.worth(C, GT.shoot(C.W, o), p));
        } else balls.push(GT.playOut(C.W, g, Object.assign({}, C.hole, { tee: p, tees: null }), C.wind, r, C.hole.par + 6).n);
      }
      L.push(D.score(C, balls));
    }
    if (!K.single) return Math.round((L.reduce((a, v) => a + v, 0) / L.length) * 10) / 10;
    const worst = K.low ? Infinity : 0,
      S = L.map(v => (v === null ? worst : v)).sort((a, b) => a - b);
    return S[S.length >> 1];
  }

  /* ---------- the record ---------- */
  const KEEP = 40; // days
  D.better = (key, a, b) => a !== null && (b === null || b === undefined || (D.kind(key).low ? a < b : a > b));
  // Whatever was kept, in good order.
  D.clean = function (o) {
    const out = { days: {}, last: '', run: 0 };
    if (!o || typeof o !== 'object') return out;
    for (const [date, r] of Object.entries(o.days && typeof o.days === 'object' ? o.days : {})) if (Number.isFinite(dayNo(date)) && r && D.kind(r.k)) out.days[date] = { k: r.k, v: Number.isFinite(r.v) && r.v >= 0 ? r.v : null, n: Math.max(1, Math.floor(r.n) || 1) };
    const L = Object.keys(out.days).sort();
    for (const date of L.slice(0, -KEEP)) delete out.days[date];
    if (!L.length) return out;
    out.last = L[L.length - 1];
    // the days on record may show a longer run than the number does, after two devices have been joined
    let n = 1;
    while (out.days[D.shift(out.last, -n)]) n++;
    out.run = Math.max(n, o.last === out.last && Number.isFinite(o.run) ? Math.floor(o.run) : 0);
    return out;
  };
  D.record = () => (GT.settings.daily = D.clean(GT.settings.daily));
  // Days in a row up to today. Today may still be missing.
  D.run = function (date) {
    const R = D.record();
    date = date || D.date();
    return R.last === date || R.last === D.shift(date, -1) ? R.run : 0;
  };
  // Write down a try. Gives {best: whether it is the best of the day, first: whether it was the first try of the day}.
  D.note = function (date, key, v) {
    const R = D.record(),
      was = R.days[date],
      best = D.better(key, v, was ? was.v : null);
    if (!was) {
      R.run = R.last && D.shift(date, -1) === R.last ? R.run + 1 : 1;
      if (R.last < date) R.last = date;
    }
    R.days[date] = { k: key, v: best ? v : was ? was.v : null, n: was ? was.n + 1 : 1 };
    GT.settings.daily = D.clean(R);
    if (GT.saveSettings) GT.saveSettings();
    if (GT.saves && GT.saves.note) GT.saves.note('daily');
    return { best, first: !was };
  };
  // The last seven days, today first: {date, kind, r}, where r is missing if it was not played.
  D.week = function (date) {
    const R = D.record();
    date = date || D.date();
    return Array.from({ length: 7 }, (_, k) => {
      const d = D.shift(date, -k);
      return { date: d, kind: D.kindOn(d), r: R.days[d] || null };
    });
  };
  // The best of two records, day by day.
  D.join = function (a, b) {
    a = D.clean(a);
    b = D.clean(b);
    const out = { days: Object.assign({}, a.days), last: a.last > b.last ? a.last : b.last, run: 0 };
    for (const [date, r] of Object.entries(b.days)) {
      const q = out.days[date];
      out.days[date] = !q ? r : { k: q.k, v: q.k === r.k && D.better(q.k, r.v, q.v) ? r.v : q.v, n: Math.max(q.n, r.n) };
    }
    out.run = Math.max(a.last === out.last ? a.run : 0, b.last === out.last ? b.run : 0);
    return D.clean(out);
  };
  // Kept online too, where there is a database (see save.js).
  GT.notes = GT.notes || {};
  GT.notes.daily = {
    get: () => (D.record().last ? D.record() : null),
    join(theirs) {
      const was = JSON.stringify(D.record());
      GT.settings.daily = D.join(D.record(), theirs);
      if (JSON.stringify(GT.settings.daily) === was) return false;
      GT.saveSettings();
      return true;
    },
  };

  /* ---------- the club, put aside ---------- */
  // Swaps the whole game for the challenge and gives back the function that undoes it. The club itself is not touched: its save, its course,
  // its weather and everybody in it are put to one side as they are, and the same things come back.
  D.swap = function (C, me) {
    const keep = { S: GT.S, W: GT.W, sky: GT.sky, wind: GT.wind, crew: GT.crew, heat: GT.heat, ghost: GT.ghost, follow: GT.follow },
      crowds = [GT.golfers, GT.beasts].filter(Boolean).map(L => [L, L.splice(0)]);
    let back = false;
    C.W.g.set(C.grass); // yesterday's divots are not today's problem
    Object.assign(GT, { S: stage(C.W, C.day, C.tod, me || (keep.S && keep.S.me), keep.S && keep.S.club), W: C.W, sky: Object.assign({}, C.sky), wind: Object.assign({}, C.wind), crew: [], heat: null, ghost: null, follow: null });
    const paths = GT.redraw ? GT.redraw() : null;
    return function () {
      if (back) return;
      back = true;
      Object.assign(GT, keep);
      for (const [L, all] of crowds) L.splice(0, L.length, ...all);
      if (GT.redraw) GT.redraw(paths);
    };
  };

  /* ==================== what you see and touch ==================== */
  if (typeof document === 'undefined') return;
  const safe = GT.safe,
    pick = L => L[Math.floor(Math.random() * L.length)];
  // A score in words, and shorter for a tight place.
  D.text = function (key, v) {
    if (v === null || v === undefined) return 'No score';
    if (key === 'drive') return GT.play.length(v);
    if (D.kind(key).single) return v ? GT.play.feet(v) : 'In the hole';
    return v % 1 ? `${v.toFixed(1)} strokes` : GT.plural(v, 'stroke');
  };
  const brief = (key, v) => (v === null ? '–' : v === 0 ? 'Holed' : D.kind(key).single ? D.text(key, v) : v % 1 ? v.toFixed(1) : String(v));
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const spoken = date => {
    const q = new Date(dayNo(date) * 864e5);
    return `${DAYS[q.getUTCDay()]} ${q.getUTCDate()} ${MONTHS[q.getUTCMonth()]}`;
  };
  const inRow = n => (n > 1 ? `${n} days in a row` : n ? 'One day in a row. It is a start.' : '');
  let made = null; // today's challenge, once it has been made
  const today = () => {
    const date = D.date();
    if (!made || made.date !== date) made = D.make(date);
    return made;
  };
  const LAND = { park: 'Parkland', links: 'By the sea', desert: 'Desert', mountain: 'Up a mountain' };

  /* ---------- the way in ---------- */
  // Today's challenge and how the player stands, for the title screen and the Play panel.
  D.teaser = function () {
    const date = D.date(),
      r = D.record().days[date];
    return { name: D.kindOn(date).name, how: r && r.v !== null ? `Your best today: ${D.text(r.k, r.v)}` : r ? 'No score yet today' : 'Not played yet' };
  };
  D.panel = function () {
    const t = D.teaser();
    return `<section><h3>Hole of the day</h3><div class="list"><button data-act="daily" data-v=""><span class="grow"><b>${t.name}</b><small>${t.how}</small></span>${GT.icon('play')}</button></div></section>`;
  };
  const week = date => `<ol class="dd-week">${D.week(date).map((q, k) => `<li${q.r ? '' : ' class="none"'}><b>${k ? DAYS[new Date(dayNo(q.date) * 864e5).getUTCDay()].slice(0, 3) : 'Today'}</b><span>${q.kind.name}</span><strong>${q.r ? brief(q.r.k, q.r.v) : ''}</strong></li>`).join('')}</ol>`;
  const marks = C => `A club player usually manages <b>${D.text(C.kind.key, C.usual.club)}</b>, a professional <b>${D.text(C.kind.key, C.usual.pro)}</b>.`;
  D.open = function () {
    const C = today(),
      r = D.record().days[C.date],
      run = D.run(C.date);
    GT.modal(
      `<header><h2>Hole of the day</h2><button data-x aria-label="Close">${GT.icon('close')}</button></header><div class="body dd"><p><b>${spoken(C.date)}: ${C.kind.name.toLowerCase()}</b></p><p>${C.kind.line} Everybody gets the same hole today, and the same borrowed clubs.</p>
      <p>${LAND[C.W.biome]}, ${GT.windWords(C.sky.wind)}. ${marks(C)}</p><div class="big"><div><b>${r ? brief(r.k, r.v) : 'None'}</b><span>your best today</span></div><div><b>${run}</b><span>${run === 1 ? 'day' : 'days'} in a row</span></div></div>${week(C.date)}</div>
      <div class="foot"><button data-x>Not now</button><button class="main" data-yes>${r ? 'Have another go' : 'Play'}</button></div>`,
      box => {
        box.querySelector('[data-yes]').onclick = () => {
          GT.shut();
          D.play(C);
        };
      },
    );
  };

  /* ---------- the round ---------- */
  D.play = async function (C) {
    const title = GT.menu.on;
    // The club is saved first, since it cannot save itself while it is put aside.
    if (!title && GT.S && !GT.S.demo && GT.settings.autosave !== false) {
      try {
        await GT.saves.put();
      } catch (e) {
        /* saving will complain by itself, soon enough */
      }
    }
    if (GT.play.on) return false;
    GT.panels.close();
    GT.tools.close();
    if (title) GT.menu.hide();
    const me = title ? GT.settings.me || GT.S.me : GT.S.me,
      home = D.swap(C, me);
    let ok = false;
    try {
      ok = GT.play.start({ holes: [C.hole], rules: rules(C, home, title) });
    } finally {
      if (!ok && !GT.play.on) {
        home();
        if (title) GT.menu.show();
      }
    }
    return ok;
  };
  const GOOD = ['The rest of the world may now have a go.', 'Tell people. They will pretend to be interested.', 'You will be unbearable at breakfast.', 'Somebody should ring the newspaper.'],
    FAIR = ['Respectable. Nobody rang anybody.', 'You have done worse. So has everyone.', 'Perfectly decent, in a certain light.'],
    POOR = ['The hole sends its regards.', 'It is only one day out of many.', 'You can always try again. The hole is not going anywhere until midnight.'],
    NONE = ['Nothing counted, but the walk was nice.', 'The balls are somewhere. That is all we can say.'];

  function rules(C, home, title) {
    const K = C.kind,
      h = C.hole,
      last = K.tries - 1,
      noun = K.key === 'sand' ? 'Bunker' : K.key === 'putt' ? 'Putt' : 'Ball';
    let G = null,
      X = null,
      k = 0, // which ball, bunker or putt this is
      worth = [], // what each was worth so far
      noted = false, // whether this try is in the record
      left = []; // balls left lying where they stopped
    const hello = [K.name, K.tries > 1 ? `${noun} 1 of ${K.tries}.` : `${Math.round(C.sky.wind)} mph. Good luck.`];
    const score = () => (worth.length ? D.score(C, worth) : null);
    const bestSoFar = () => K.key === 'near' || K.key === 'drive';
    const clear = () => {
      GT.extraBalls = GT.extraBalls.filter(b => !left.includes(b));
      left = [];
    };
    function strip() {
      const r = D.record().days[C.date],
        v = score();
      X.strip(`<span><b>${K.tries > 1 ? `${noun} ${Math.min(k + 1, K.tries)} of ${K.tries}` : safe(h.name)}</b><small>${r && r.v !== null ? `Today’s best ${brief(K.key, r.v)}` : 'No score yet'}</small></span>${K.tries > 1 ? `<strong>${worth.length ? brief(K.key, v) : '–'}<small>${bestSoFar() ? 'best so far' : 'so far'}</small></strong>` : ''}`);
    }
    // The next ball goes down, without the tour of the hole that comes before the first.
    function next() {
      k++;
      const P = (G.P = GT.swinging.begin(C.W, h));
      Object.assign(P, { x: D.spot(C, k).x, y: D.spot(C, k).y });
      strip();
      X.showBall(true);
      X.lineUp(true);
      X.say(`${noun} ${k + 1}`, k === last ? 'The last one.' : '');
    }
    // This try goes in the record: when it is over, or when the player has had enough and what they have is worth something.
    function note() {
      if (noted || !worth.length) return null;
      if (worth.length < K.tries && !(bestSoFar() && score() !== null)) return null;
      noted = true;
      return D.note(C.date, K.key, score());
    }
    function done() {
      const v = score(),
        N0 = note() || { best: false },
        r = D.record().days[C.date],
        run = D.run(C.date),
        pro = D.better(K.key, v, C.usual.pro) || v === C.usual.pro,
        club = D.better(K.key, v, C.usual.club) || v === C.usual.club,
        parts = K.tries > 1 ? `<ol class="dd-parts">${worth.map((w, i) => `<li><span>${noun} ${i + 1}</span><b>${brief(K.key, w)}</b></li>`).join('')}</ol>` : '';
      if (N0.best && GT.sound && GT.sound.ui) GT.sound.ui('star');
      X.phase('sheet');
      X.card(`<header class="${N0.best ? 'good' : ''}"><h2>${v === null ? 'No score' : D.text(K.key, v)}</h2></header><div class="pl-body"><p class="pl-line">${v === null ? pick(NONE) : pro ? pick(GOOD) : club ? pick(FAIR) : pick(POOR)}</p>${parts}
        ${N0.best ? '<p class="pl-rec">Your best today.</p>' : ''}<div class="pl-nums dd-nums"><div><b>${brief(K.key, r ? r.v : null)}</b><small>best today</small></div><div><b>${run}</b><small>${run === 1 ? 'day' : 'days'} in a row</small></div></div><p>${marks(C)}</p></div>
        <footer><button data-go="once">Try again</button><button data-go="leave" class="main">Done</button></footer>`);
    }
    return {
      join(g, x) {
        G = g;
        X = x;
      },
      hole(P) {
        k = 0;
        P.x = D.spot(C, 0).x;
        P.y = D.spot(C, 0).y;
        strip();
        return hello;
      },
      onward(go) {
        go();
        if (G.phase === 'aim' && !k && !G.P.n && C.from) X.say(...hello); // no tour of the hole here, so there was no time to read it
      },
      tally(P) {
        X.put('.pl-name', K.name);
        return [K.single ? '' : P.done ? GT.plural(P.n, 'stroke') : `Shot ${P.n + 1}`, ''];
      },
      shot(res, q) {
        if (!K.single) return false;
        const P = G.P,
          w = D.worth(C, q, D.spot(C, k)),
          was = score(),
          putt = K.key === 'putt';
        worth.push(w);
        const better = w !== null && w === score() && w !== was;
        if (res === 'holed') GT.emit('holed', { g: G.me, hole: h, n: 1 });
        if (res === 'holed' && !putt) GT.emit('ace', { g: G.me, hole: h });
        G.me.pose = res === 'holed' ? 'cheer' : 'look';
        G.me.t = 0;
        const surf = GT.SURFACES[GT.surfAt(C.W, q.end.x, q.end.y)].key;
        if (res === 'holed') X.say(putt ? 'In the hole' : 'Hole in one', putt ? 'Nothing to add.' : 'You will not beat that.');
        else if (putt) X.say(D.text(K.key, w), k < last ? `${D.text(K.key, score())} so far.` : '');
        else if (w === null) X.say(q.res === 'water' ? 'Splash' : q.res === 'out' ? 'Out of bounds' : GT.play.length(GT.dist(q.end.x, q.end.y, P.hole.tee.x, P.hole.tee.y)), q.res === 'ok' ? `But ${X.place(surf)}, so it does not count.` : 'That one does not count.');
        else X.say(D.text(K.key, w), better ? (was === null ? 'That one counts.' : 'Your best so far.') : 'Not as good as your best.');
        // The ball stays where it is, so there is something to aim at, and something to beat.
        if (q.res === 'ok' && !putt) {
          const b = { x: q.end.x, y: q.end.y, h: GT.heightAt(C.W, q.end.x, q.end.y), tint: '#ffd23f' };
          left.push(b);
          GT.extraBalls.push(b);
        }
        X.showBall(false);
        strip();
        G.wait = 1900;
        G.then = k < last ? next : done;
        return true;
      },
      over(P) {
        worth.push(P.n);
        strip();
        if (k >= last) return done();
        X.card(`<header class="${P.n <= 2 ? 'good' : ''}"><h2>${P.up ? 'Picked up' : `Down in ${P.n}`}</h2></header><div class="pl-body"><p class="pl-line">${P.up ? 'Even the rake gave up.' : P.n <= 2 ? 'Up and down. Very tidy.' : P.n === 3 ? 'Out, on, in. No complaints.' : 'The sand had views on that.'}</p><p><b>${GT.plural(score(), 'stroke')} so far.</b></p></div><footer><button data-go="nextone" class="main">Bunker ${k + 2}</button></footer>`);
      },
      menu: () => `<button data-go="once">Start again</button><button data-go="leave">Stop here</button>`,
      go(what) {
        if (what === 'nextone') {
          X.hideCard();
          G.phase = 'wait';
          next();
        } else if (what === 'once') {
          note();
          clear();
          X.hideCard();
          C.W.g.set(C.grass);
          worth = [];
          noted = false;
          G.then = null;
          G.card.length = 0;
          G.at = -1;
          X.nextHole();
        } else return false;
        return true;
      },
      leave() {
        note();
        clear();
        home();
        if (title) GT.menu.show();
      },
    };
  }
})();
