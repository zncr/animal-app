/* The world before you arrive, and the record of everything since. Ninety-nine seasons are run on paper
 * when a game begins: drivers turn up young, peak and retire, teams rise, fall and fold, circuits come
 * and go. What is left at the end is the grid you race against. After that the same book is kept from
 * real results: champions, wins, lap records and awards.
 *
 * The book W is plain data, kept short because it is saved with the season:
 *   champs [year, driver, team, points, best team, driver of the year, best rookie, pit crew, overtake]
 *   drv    name -> [titles, wins, podiums, poles, starts, points, first year, last year]
 *   tm     name -> [drivers' titles, team titles, wins, first year, last year]
 *   circ   { n: name, s: seed, st: style, th: theme, from, w: [[year, driver, team]...], c: name -> wins, rec } */
(function (root) {
  'use strict';
  const RM = root.RM, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  RM.PAST = 99;
  const T = 0, W = 1, POD = 2, POLE = 3, ST = 4, PTS = 5, FROM = 6, TO = 7, ROUNDS = 10;
  const NEW_TEAMS = [['Halcyon', '#2f86d1', '#ffffff'], ['Corvane', '#8c1d40', '#f1d9a7'], ['Redstart', '#e2442f', '#1d1d1f'], ['Argent', '#a9b2ba', '#c8102e'], ['Tessera', '#1b998b', '#ffd166'], ['Bluefin', '#123f7a', '#5fd0ff'], ['Ostara', '#7ab648', '#ffffff'], ['Quillon', '#5b2a86', '#ffb000'], ['Vesper', '#2b2d42', '#ef8354'], ['Ironbridge', '#7d4f2a', '#f3e9d2'], ['Zephyr', '#64c7e8', '#0b2545'], ['Calder', '#d97a00', '#ffffff'], ['Monarch', '#c9a227', '#101820'], ['Falkirk', '#14532d', '#ffffff'], ['Nordlys', '#0e7490', '#c8ff4d'], ['Peregrine', '#4a5568', '#ffcf33'], ['Cinder', '#9b2226', '#ffb703'], ['Lumen', '#f2d024', '#0b3d91'], ['Harrow', '#3a5a40', '#e9c46a'], ['Tidewater', '#00687a', '#ffffff'], ['Basalt', '#2f3437', '#7dd3fc'], ['Kingfisher', '#0077b6', '#ff9f1c'], ['Larkspur', '#5a4fcf', '#ffffff'], ['Marlowe', '#6b1e1e', '#ffffff'], ['Pinnacle', '#c71f66', '#111111'], ['Sable Works', '#1e1b1b', '#e5383b'], ['Rosso Alto', '#b3001b', '#ffe066'], ['Verdant', '#2a9d3f', '#111111'], ['Copperline', '#b4632d', '#111111'], ['Aurelio', '#e09f3e', '#540b0e'], ['Winterbourne', '#89a7c2', '#1b263b'], ['Solstice', '#ff6b35', '#ffffff'], ['Mistral', '#4895ef', '#f1faee'], ['Obsidian', '#25232a', '#b388eb']];
  const LAND = {
    parkland: [['Ash', 'Elder', 'Marlow', 'Thorn', 'Beck', 'Oak', 'Wester', 'Fern', 'Haver', 'Lang'], ['combe Park', 'field', 'bury Vale', ' Heath', 'ley Park', 'wick Green']],
    desert: [['Al Rimal', 'Mesa Roja', 'Qasr Sahra', 'Wadi Noor', 'Sandover', 'Tierra Seca', 'Red Butte', 'Dar Zahir', 'Salt Pan', 'Agua Honda'], ['', ' Flats', ' Oasis', ' Raceway']],
    coast: [['Porto', 'Cala', 'Baia', 'Punta', 'Costa', 'Marina', 'Isla', 'Faro', 'Riva'], [' Velar', ' Serena', ' Azul', ' Dorada', ' Lunar', ' Brava', ' del Sur']],
    autumn: [['Roten', 'Maple', 'Kastanien', 'Hollow', 'Amber', 'Birken', 'Copper', 'Russet', 'Linden', 'Hazel'], [' Ring', ' Ridge', 'wood', ' Forest']],
    highland: [['Glen', 'Storr', 'Skar', 'High', 'Stone', 'Kirk', 'Raven', 'Cairn'], [' Corrie', ' Alvar', 'holt', 'moor', ' Brevik', ' Estrel', ' Fell']]
  };
  const THEMES = ['parkland', 'desert', 'coast', 'autumn', 'highland'];

  /* ---------- circuits ---------- */
  function newCircuit(r, used, year, st, th, list) {
    let n = '', a, b, k = 0; do { const L = LAND[THEMES[th]]; a = r.pick(L[0]); b = r.pick(L[1]); n = a + b; if (++k > 40) n += ' ' + 'ABCDEFGH'[k % 8]; } while (used.has(n) || (k < 25 && list && list.some(c => c && (c.n.startsWith(a) || k < 16 && b && c.n.endsWith(b))))); used.add(n);
    return { n, s: Math.floor(r() * 1e9), st, th, from: year, w: [], c: {}, rec: null };
  }
  const plain = c => Object.assign({ n: c.n, s: c.s, st: c.st, th: c.th, from: c.from }, c.old ? { old: 1 } : null);
  const famous = c => Object.values(c.c).reduce((a, b) => a + b, 0) + (c.mine ? 6 : 0);
  const mix = (r, n) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /* Ten circuits for a season. Most stay from the one before (`was`): one or two leave, and as many take their
   * places, either from the sixteen waiting in the wings or newly built. The book holds them all, so a circuit that
   * comes back brings its lap record and its winners with it. Returns { cal, left, came }: the calendar, with `on`
   * for the season each circuit joined it, the names of those that left, and those that came. */
  const POOL = 26, same = (a, b) => a.n === b.n && a.s === b.s;
  RM.calendar = function (W, r, year, was) {
    const cal = (was || []).slice(0, ROUNDS).map(c => Object.assign(plain(c), { on: c.on || year - 1 })), used = new Set(W.circ.concat(cal).map(c => c.n)), book = c => RM.circuitRecord(W, c), left = [], came = [];
    const waiting = () => W.circ.filter(c => !cal.some(q => same(q, c)) && !left.some(q => same(q, c))), top = (L, f) => L.map(c => [f(c), c]).sort((a, b) => b[0] - a[0])[0][1], few = (k, v) => cal.filter(c => c[k] === v).length < ROUNDS / 5;
    const build = (st, th) => { const c = newCircuit(r, used, year, st, th, W.circ); W.circ.push(c); return c; }, rare = (k, L) => [0, 1, 2, 3, 4].map(v => [L.filter(c => c[k] === v).length + r() * 0.5, v]).sort((a, b) => a[0] - b[0])[0][1];
    while (waiting().length < POOL - ROUNDS) build(rare('st', W.circ), rare('th', W.circ));
    if (cal.length === ROUNDS) for (let n = r() < 0.5 ? 1 : 2; n; n--) { const L = cal.filter(c => c.on < year - 1), c = top(L.length ? L : cal, q => { const C = book(q); return r() * 3 + Math.min(8, year - q.on) * 0.15 - (C ? famous(C) * 0.05 : 0); }); left.push(c); cal[cal.indexOf(c)] = null; const i = cal.indexOf(null); cal.splice(i, 1); c.at = i; }
    const place = (c, i) => { const q = Object.assign(plain(c), { on: year }); came.push(Object.assign({ last: c.last || 0 }, q)); cal.splice(i, 0, q); };
    for (const q of left.slice().reverse()) place(r() < 0.3 ? build(q.st, q.th) : top(waiting(), c => r() * 3 + (c.mine ? 0 : 0.8) + famous(c) * 0.05 - (c.last > year - 4 ? 9 : 0) + (few('st', c.st) ? 1.5 : 0) + (few('th', c.th) ? 0.8 : 0)), q.at);
    while (cal.length < ROUNDS) place(top(waiting(), c => r() * 2 + (few('st', c.st) ? 3 : 0) + (few('th', c.th) ? 2 : 0)), cal.length);
    for (let L = waiting().filter(c => !c.mine); waiting().length + left.length > POOL - ROUNDS && L.length; L = waiting().filter(c => !c.mine)) W.circ.splice(W.circ.indexOf(top(L, c => -famous(c) + (year - (c.last || c.from)) * 0.2)), 1);      // the least missed is closed for good
    return { cal, left: left.map(c => c.n), came };
  };
  RM.circuitOpts = c => ({ style: c.st, theme: THEMES[c.th], name: c.n, old: !!c.old });
  RM.themeIndex = key => THEMES.indexOf(key);
  RM.circuitRecord = (W, c) => W && W.circ.find(q => q.n === c.n && q.s === c.s) || null;
  // Records set in the paper years are kept as a share of the circuit's lap time and turned into a time once the circuit exists.
  RM.lapRecord = (rec, track) => rec ? rec.t || Math.round(rec.k * track.lapTime * 1000) / 1000 : null;

  /* ---------- the paper years ---------- */
  const line = (B, k, n, year) => { const q = B[k] || (B[k] = Array(n).fill(0)); if (!q[n - 2]) q[n - 2] = year; q[n - 1] = year; return q; };
  const drvLine = (W, name, year) => line(W.drv, name, 8, year), tmLine = (W, name, year) => line(W.tm, name, 5, year);
  const spec = (z, lean) => ({ power: 1 + 0.0105 * clamp(z * 0.85 + lean, -1.3, 1.2), aero: 1 + 0.027 * clamp(z * 0.95 - lean * 0.5, -1.25, 1.25), grip: 1 + 0.004 * clamp(z, -1.1, 1.1) });
  const hue = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return v; }, apart = (a, b) => { const x = hue(a), y = hue(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  RM.freshTeam = function (r, list, gone, year) {
    const free = NEW_TEAMS.concat(RM.FIRST_TEAMS.map(t => [t.name, t.col, t.alt])).filter(q => !list.some(t => t && t.name === q[0]) && !gone.has(q[0])), clear = free.filter(q => list.every(t => !t || apart(t.col, q[1]) > 58)), q = r.pick(clear.length ? clear : free.length ? free : [['Team ' + year, '#808080', '#ffffff']]);
    return { name: q[0], col: q[1], alt: q[2], since: year };
  };

  /* o: { seed, teams, P }. With teams and P the history is made to lead up to a grid that already exists,
   * for games begun before there was any history. */
  RM.makeWorld = function (o) {
    const r = RM.rng((o.seed ^ 0x5a17e) >>> 0), B = { champs: [], drv: {}, tm: {}, circ: [], own: [] }, gone = new Set(), names = new Set(), due = (o.teams || []).map(t => t.name), Y = RM.PAST;
    const list = []; for (let i = 0; i < 10; i++) { const t = o.teams && i % 2 ? o.teams[i] : null; list.push(t ? { name: t.name, col: t.col, alt: t.alt, since: 1 } : RM.freshTeam(r, list.concat(o.teams || []), gone, 1)); list[i].z = r.gauss() * 0.6; list[i].lean = r.range(-0.35, 0.35); list[i].low = 0; }
    const P = { people: {}, seats: [], free: [] }, hold = RM.TEAMS.slice(); RM.setTeams(list.map(t => Object.assign({ power: 1, aero: 1, grip: 1, crew: 0.8 }, t)));
    if (o.P) for (const k in o.P.people) names.add(o.P.people[k].name);
    for (let i = 0; i < 27; i++) { const age = 19 + Math.floor(r() * 16), k = RM.newPerson(P, r, names, { age, skill: r.range(0.74, 0.86) + Math.min(8, age - 18) * 0.008, year: 1 }); if (i < 20) { P.seats.push(k); P.people[k].since = 1; P.people[k].left = 1 + i % 3; } else P.free.push(k); }
    // the drivers of an existing grid get the careers their ages allow
    const real = o.P ? o.P.seats.map((k, i) => ({ d: o.P.people[k], team: i >> 1, from: Math.max(1, Y - (o.P.people[k].age - 20)) })) : [];
    let shake = 4, cal = null;
    for (let y = 1; y <= Y; y++) {
      if (--shake <= 0) { shake = 4 + Math.floor(r() * 3); for (const t of list) t.z = t.z * 0.45 + r.gauss() * 0.55; }      // new rules
      const seat = P.seats.map((k, i) => ({ d: P.people[k], i, team: i >> 1 })); for (const q of real) if (y >= q.from) { const s = q.seat !== undefined && r() < 0.65 ? q.seat : (q.seat = pickSeat(q, y)); seat[s] = { d: { name: q.d.name, skill: clamp(q.d.skill - Math.max(0, 6 - (y - q.from)) * 0.02, 0.7, 1) }, i: s, team: s >> 1, real: true }; }
      cal = RM.calendar(B, r, y, cal).cal; const pts = {}, tp = list.map(() => 0), form = seat.map(() => r.gauss() * 0.16), over = seat.map(() => 0), exp = seat.map(q => [q, 0.62 * list[q.team].z + RM.SKILL * (q.d.skill - 0.85)]).sort((a, b) => b[1] - a[1]); exp.forEach((q, i) => { q[0].exp = i + 1; });
      for (const c of cal) {
        const C = RM.circuitRecord(B, c), pace = seat.map((q, i) => 0.62 * list[q.team].z + RM.SKILL * (q.d.skill - 0.85) + form[i]), grid = pace.map((p, i) => [p + r.gauss() * 0.22, i]).sort((a, b) => b[0] - a[0]), run = pace.map((p, i) => [r() < 0.09 ? -99 : p + r.gauss() * 0.42, i]).sort((a, b) => b[0] - a[0]);
        drvLine(B, seat[grid[0][1]].d.name, y)[POLE]++;
        run.forEach(([p, i], pos) => { const q = seat[i], D = drvLine(B, q.d.name, y), n = p > -50 ? RM.POINTS[pos] || 0 : 0; D[ST]++; D[PTS] += n; if (pos < 3) D[POD]++; if (!pos) { D[W]++; tmLine(B, list[q.team].name, y)[2]++; won(C, y, q.d.name, list[q.team].name); } pts[q.d.name] = (pts[q.d.name] || 0) + n; tp[q.team] += n; over[i] += p > -50 ? q.exp - pos - 1 : -2; });
        C.last = y; const k = 1.0105 + r() * 0.008, h = seat[run[Math.floor(r() * 4)][1]]; if (!C.rec || k < C.rec.k - 0.0002) C.rec = { k: Math.round(k * 1e5) / 1e5, who: h.d.name, team: list[h.team].name, y };
      }
      const top = Object.entries(pts).sort((a, b) => b[1] - a[1])[0], tops = seat.find(q => q.d.name === top[0]).team, stand = list.map((_, i) => i).sort((a, b) => tp[b] - tp[a]), dy = seat.slice().sort((a, b) => over[b.i] + (pts[b.d.name] || 0) * 0.09 - over[a.i] - (pts[a.d.name] || 0) * 0.09)[0].d.name, rk = seat.filter(q => B.drv[q.d.name][FROM] === y).sort((a, b) => pts[b.d.name] - pts[a.d.name])[0];
      drvLine(B, top[0], y)[T]++; tmLine(B, list[tops].name, y)[0]++; tmLine(B, list[stand[0]].name, y)[1]++; list.forEach(t => tmLine(B, t.name, y));
      B.champs.push([y, top[0], list[tops].name, top[1], list[stand[0]].name, dy, rk && y > 1 ? rk.d.name : '', list.map(t => [t.z * 0.4 + r.gauss(), t.name]).sort((a, b) => b[0] - a[0])[0][1]]);
      // winter
      list.forEach((t, i) => { t.z = clamp(t.z * 0.93 + r.gauss() * 0.17, -1.35, 1.35); t.low = stand.indexOf(i) > 7 ? t.low + 1 : 0; });
      const weak = stand[9], left = Y - y, waiting = due.filter(n => !list.some(t => t.name === n)), keep = i => o.teams && due.includes(list[i].name);
      if (waiting.length && left <= waiting.length * 7 + 2 || (!waiting.length || left > 60) && list[weak].low > 2 && r() < 0.35 && !keep(weak) && left > 3) {
        const i = keep(weak) ? stand.slice().reverse().find(k => !keep(k)) : weak; gone.add(list[i].name); const n = waiting[0], t = n ? o.teams.find(q => q.name === n) : null; list[i] = Object.assign(t && left < 62 ? { name: t.name, col: t.col, alt: t.alt, since: y + 1 } : RM.freshTeam(r, list.concat(o.teams || []), gone, y + 1), { z: r.range(-1, 0.1), lean: r.range(-0.35, 0.35), low: 0 }); }
      RM.setTeams(list.map(t => Object.assign({ power: 1, aero: 1, grip: 1, crew: 0.8 }, t))); RM.winter(P, r, -1, stand, { year: y + 1, names });
    }
    function pickSeat(q, y) { const want = y >= Y - 1 ? q.team : list.map((t, i) => [t.z * (0.3 + 3 * (q.d.skill - 0.8)) + r.gauss() * 0.5 + (o.teams[q.team].name === t.name ? 0.5 : 0), i]).sort((a, b) => b[0] - a[0])[0][1], taken = real.filter(x => x !== q && x.seat !== undefined && y >= x.from).map(x => x.seat); for (let k = 0; k < 20; k++) { const s = (want * 2 + k) % 20; if (!taken.includes(s)) return s; } return want * 2; }
    B.y = Y; prune(B, new Set(Object.values(P.people).map(d => d.name).concat(real.map(q => q.d.name))));
    if (o.P) { for (const d of Object.values(o.P.people)) if (B.drv[d.name]) d.since = B.drv[d.name][6]; RM.setTeams(hold); return { W: B, cal }; }
    const last = list.map((t, i) => [t.z + r.gauss() * 0.08, i]).sort((a, b) => b[0] - a[0]), mid = last.reduce((a, q) => a + q[0], 0) / 10, sd = Math.sqrt(last.reduce((a, q) => a + (q[0] - mid) ** 2, 0) / 10) || 1;
    // the ten teams as they now stand, best first. The gap from best to worst is always about the same, so every world is a fair race.
    const teams = last.map(([z, i]) => { const t = list[i], v = clamp((z - mid) / sd * 0.72, -1.2, 1.2), crew = clamp(0.79 + v * 0.07 + r.gauss() * 0.06, 0.62, 0.95); return Object.assign({ name: t.name, col: t.col, alt: t.alt, since: t.since, crew: +crew.toFixed(3), sure: +clamp(crew + r.gauss() * 0.06, 0.6, 0.95).toFixed(3) }, spec(v, t.lean)); });
    P.seats = last.flatMap(([, i]) => [P.seats[i * 2], P.seats[i * 2 + 1]]); RM.setTeams(teams); RM.seat(P); return { W: B, teams, P, cal };
  };
  const won = (C, y, who, team) => { C.w.push([y, who, team]); if (C.w.length > 6) C.w.shift(); C.c[who] = (C.c[who] || 0) + 1; };
  // Forget the drivers and teams nobody would look up.
  function prune(B, now) {
    const D = Object.entries(B.drv), rank = i => new Set(D.slice().sort((a, b) => b[1][i] - a[1][i]).slice(0, 12).map(q => q[0])), keep = [T, W, POD, POLE, ST, PTS].map(rank); for (const [n, q] of D) if (!q[T] && !now.has(n) && !keep.some(s => s.has(n))) delete B.drv[n];
    for (const n in B.tm) { const q = B.tm[n]; if (!q[0] && !q[1] && q[2] < 3 && q[4] < B.y) delete B.tm[n]; } for (const c of B.circ) { const L = Object.entries(c.c).sort((a, b) => b[1] - a[1]); c.c = Object.fromEntries(L.slice(0, 6)); }
  }

  /* ---------- keeping the book from real results ---------- */
  // After a race. `yr` is the year on the calendar, c the circuit's record in the calendar.
  RM.bookRace = function (B, R, seats, people, yr, c, own) {
    const name = id => people[seats[id]].name, news = []; let C = RM.circuitRecord(B, c); if (!C) { C = Object.assign(plain(c), { from: yr, w: [], c: {}, rec: null }); B.circ.push(C); } if (!C.w.length) C.from = yr; C.mine = true; C.last = yr;
    R.order.forEach((q, i) => { const D = drvLine(B, name(q.id), yr), out = q.state === 'out'; D[ST]++; if (q.grid === 1) D[POLE]++; if (out) return; D[PTS] += RM.POINTS[i] || 0; if (i < 3) D[POD]++; if (!i) { D[W]++; tmLine(B, q.tm.name, yr)[2]++; won(C, yr, name(q.id), q.tm.name); if (D[W] === 1) news.push(`${name(q.id)} wins a race for the first time.`); else if (D[W] % 10 === 0) news.push(`That is win number ${D[W]} for ${name(q.id)}.`); } });
    if (R.fast) { const was = RM.lapRecord(C.rec, R.track), f = R.fast; if (!was || f.t < was - 0.0005) { if (was) news.push(`${name(f.id)} breaks the lap record at ${c.n}: ${RM.lapTimeText(f.t)}, beating the ${RM.lapTimeText(was)} ${C.rec.who === name(f.id) ? 'they' : C.rec.who} set in season ${C.rec.y}.`); C.rec = { t: Math.round(f.t * 1000) / 1000, who: name(f.id), team: R.cars[f.id].tm.name, y: yr, own: R.cars[f.id].team === own }; } }
    return news;
  };
  RM.lapTimeText = s => { const m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); };

  /* The season's awards are worked out from a tally kept race by race:
   *   over  driver key -> places gained on what car and driver should have managed
   *   stops team -> [number, seconds lost by the crew]        pass  the best single overtake so far */
  RM.freshTally = () => ({ over: {}, stops: {}, pass: null, wins: {} });
  RM.tally = function (A, R, exp, seats, round) {
    R.cars.forEach(c => { const k = seats[c.id]; A.over[k] = (A.over[k] || 0) + (c.state === 'out' ? /spins|slides|damage/.test(c.why) ? -5 : -1 : exp[c.id] - c.pos); }); const w = R.order[0]; if (w.state !== 'out') A.wins[seats[w.id]] = (A.wins[seats[w.id]] || 0) + 1;
    for (const [team, lost] of R.stopLog || []) { const q = A.stops[team] || (A.stops[team] = [0, 0]); q[0]++; q[1] += lost; }
    const b = R.bestPass; if (b && (!A.pass || b.score > A.pass.score)) A.pass = { score: b.score, who: seats[b.a], a: R.cars[b.a].name, team: b.a >> 1, text: b.text, at: R.track.name, lap: b.lap, round };
  };
  // points: driver key -> points. rookies: keys of drivers in their first season. Returns { doty, rookie, crew, pass }, each { key or team, text }.
  RM.awards = function (A, points, rookies, P) {
    const name = k => (P.people[k] || { name: k }).name, best = (keys, f) => keys.slice().sort((a, b) => f(b) - f(a))[0], ks = Object.keys(A.over), doty = best(ks, k => A.over[k] + (points[k] || 0) * 0.09), rk = best(rookies.filter(k => A.over[k] !== undefined), k => (points[k] || 0) * 10 + A.over[k]), crew = Object.entries(A.stops).filter(q => q[1][0] >= 5).sort((a, b) => a[1][1] / a[1][0] - b[1][1] / b[1][0])[0];
    return { doty: doty && { key: doty, name: name(doty) }, rookie: rk && { key: rk, name: name(rk) }, crew: crew && { team: +crew[0], name: RM.TEAMS[crew[0]].name, avg: crew[1][1] / crew[1][0] + RM.TYRE_CHANGE }, pass: A.pass && Object.assign({}, A.pass) };
  };
  RM.bookSeason = function (B, year, champ, champTeam, points, bestTeam, a, people) {
    drvLine(B, champ, year)[T]++; tmLine(B, champTeam, year)[0]++; tmLine(B, bestTeam, year)[1]++; RM.TEAMS.forEach(t => tmLine(B, t.name, year));
    B.champs.push([year, champ, champTeam, points, bestTeam, a.doty ? a.doty.name : '', a.rookie ? a.rookie.name : '', a.crew ? a.crew.name : '', a.pass ? a.pass.text : '']); B.y = year;
    B.circ.sort((x, y) => (y.mine ? 50 : 0) + famous(y) - (x.mine ? 50 : 0) - famous(x)); if (B.circ.length > 26) B.circ.length = 26; prune(B, new Set(Object.values(people).map(d => d.name)));
  };
  // The leading names in one column of the book. col as in the list at the top of this file.
  RM.bookTop = (B, what, col, n) => Object.entries(B[what]).filter(q => q[1][col] > 0).sort((a, b) => b[1][col] - a[1][col] || a[1][what === 'drv' ? ST : 2] - b[1][what === 'drv' ? ST : 2]).slice(0, n);
})(typeof window !== 'undefined' ? window : globalThis);
