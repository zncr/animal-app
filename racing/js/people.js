/* Drivers as people, and the money around them. Form and morale move with results, clashes on track
 * turn into rivalries, drivers can be signed and lost, sponsors set targets, and seasons follow on
 * from each other with everyone a year older. All state is plain data on S, the saved season. */
(function (root) {
  'use strict';
  const RM = root.RM, clamp = (v, a, b) => v < a ? a : v > b ? b : v, half = v => Math.round(v * 2) / 2;
  const AGES = [31, 26, 29, 23, 27, 33, 30, 22, 28, 34, 25, 24, 32, 21, 22, 35, 20, 36, 23, 27];
  const RESERVES = [['Emil Sandqvist', 'SAN', 0.80, 0.80, 21], ['Noor Haddad', 'HAD', 0.79, 0.86, 22], ['Teo Marchetti', 'MAR', 0.84, 0.72, 24], ['Greta Lindholm', 'LIH', 0.82, 0.9, 34], ['Kofi Asante', 'ASA', 0.78, 0.82, 19], ['Raul Benitez', 'BEN', 0.86, 0.84, 36]];
  const GIVEN = 'Arlo Maya Bastien Yuna Tor Priya Leon Ada Rui Zoe Ivo Selin Jude Nils Carmen Otis Ines Jonah Mika Akio Luca Freya Sanna Hugo Clara Pavel Mateo Elliot Nia Viktor Emil Noor Teo Greta Kofi Raul Amara Bruno Celia Dmitri Elsa Farid Gwen Hana Idris Jana Kaito Lena Milo Nadia Oskar Paola Quinn Rosa Stefan Tariq Uma Vera Wendell Ximena Yannick Zara Anders Bianca Cormac Delia Enzo Fatima Goran Helga Isak Joana Karim Linnea Marek Nora Omar Petra Rafael Sofia Tomas Ulla Vikram Willa'.split(' ');
  const FAMILY = 'Finch Kowal Roche Seki Eikeland Nair Vogt Mensah Tavares Lambert Petkov Aksoy Carrick Overgaard Rios Webb Caldeira Pryce Sorell Venn Tanabe Halvorsen Brisk Delacroix Barrow Demir Novak Quiroga Shaw Fairweather Lang Sandqvist Haddad Marchetti Lindholm Asante Benitez Abara Bellweather Castellane Dragomir Escobedo Falk Grimaldi Hartigan Ishikawa Jovanovic Kessler Laurent Moreau Nakagawa Oduya Pellegrini Quist Rasmussen Santoro Takeda Underhill Vasquez Wolff Yilmaz Zielinski Amsel Brandvold Corrigan Dietrich Eklund Ferreira Gallagher Hidalgo Ivarsson Jansky Kovacs Leclair Mbeki Navarro Osei Pacheco Rahimi Solheim Tremblay Ueda Valtonen Whitlock Xavier Yardley Zapata Adeyemi Bergstrom Cardoso Dunmore Engstrom Fontaine Guerra Holloway Inoue Jimenez Krause Lozano Mahler Nystrom Orlov Prescott Rinaldi Stavros Thorne Urquhart Vance Wickham'.split(' ');
  const person = (name, code, skill, steady, age, pot) => ({ name, code, skill, steady, age, pot: pot || Math.min(0.99, skill + Math.max(0, 27 - age) * 0.014), form: 0, morale: 0.6, rival: null, heat: 0 });
  // Three letters for the timing screen, unlike anybody else's.
  const codeFor = (P, name) => { const L = name.split(' ').pop().toUpperCase(), f = name[0].toUpperCase(), try3 = [L.slice(0, 3), L.slice(0, 2) + L[3], L[0] + L.slice(2, 4), f + L.slice(0, 2), L.slice(0, 2) + L.slice(-1)]; for (const q of try3) if (q.length === 3 && !P.people[q]) return q; for (let i = 0; i < 26; i++) { const q = L.slice(0, 2) + String.fromCharCode(65 + i); if (!P.people[q]) return q; } return f + L[1] + Math.floor(Math.random() * 10); };
  /* Somebody new. `names` is a set of every name ever used, so nobody shares one. o: { age, skill, pot, year } */
  RM.newPerson = function (P, r, names, o) {
    let n, g = 0; do n = r.pick(GIVEN) + ' ' + r.pick(FAMILY); while (names.has(n) && ++g < 400); names.add(n); const code = codeFor(P, n), s = o.skill ?? r.range(0.74, 0.82);
    P.people[code] = person(n, code, s, r.range(0.72, 0.88), o.age ?? 18 + Math.floor(r() * 3), o.pot ?? Math.min(0.99, s + (o.age > 26 ? 0.01 : r.range(0.04, 0.2)))); return code;
  };

  RM.freshPeople = function () {
    const people = {}, seats = []; RM.TEAMS.flatMap(t => t.d).forEach((d, i) => { people[d[1]] = person(d[0], d[1], d[2], d[3], AGES[i]); seats.push(d[1]); });
    RESERVES.forEach(d => { people[d[1]] = person(...d); }); return { people, seats, free: RESERVES.map(d => d[1]) };
  };
  // Who sits where. Called whenever a season is loaded or a driver moves.
  RM.seat = function (P) { RM.SEATS = P ? P.seats.map(k => P.people[k]) : RM.TEAMS.flatMap((t, i) => t.d.map((d, k) => person(d[0], d[1], d[2], d[3], AGES[i * 2 + k]))); };
  RM.entrants = () => RM.SEATS.map((d, id) => ({
    id, team: id >> 1, name: d.name, code: d.code, skill: clamp(d.skill + d.form * 0.03 - (d.rust ? 0.015 : 0), 0.6, 1), steady: clamp(d.steady + (d.morale - 0.6) * 0.08, 0.6, 0.99), morale: d.morale, mood: d.form,
    rival: d.rival && d.heat >= 1 ? RM.SEATS.findIndex(o => o.code === d.rival) : -1
  }));
  RM.formWord = f => f > 0.45 ? 'On fire' : f > 0.15 ? 'In form' : f > -0.15 ? 'Steady' : f > -0.45 ? 'Off form' : 'Struggling';
  RM.moraleWord = m => m > 0.78 ? 'Delighted' : m > 0.52 ? 'Happy' : m > 0.35 ? 'Unsettled' : 'Unhappy';

  // Where each seat ought to finish at this circuit, on car and driver alone. 1 is best.
  RM.expected = function (track) {
    const s = RM.entrants().map(e => { const c = RM.CARS[e.team]; return { id: e.id, t: RM.lapSim(track, track.line, RM.carSpec(c, 30, 0.985 * RM.driverGrip(e.skill))).time }; }).sort((a, b) => a.t - b.t);
    const out = []; s.forEach((q, i) => { out[q.id] = i + 1; }); return out;
  };

  /* After a race: compare what happened with what was expected. Returns a few lines of news about the player's drivers. */
  RM.reflect = function (P, race, exp, r, own) {
    const news = [], D = race.cars.map(c => P.people[P.seats[c.id]]);
    race.cars.forEach(c => {
      const d = D[c.id], mate = race.cars[c.id ^ 1], out = c.state === 'out', gain = out ? (/spins|slides|damage/.test(c.why) ? -0.8 : -0.15) : clamp((exp[c.id] - c.pos) / 6, -1, 1), was = d.form;
      d.form = clamp(d.form * 0.55 + gain * 0.5 + r.gauss() * 0.08, -1, 1);
      d.morale = clamp(d.morale + (0.6 - d.morale) * 0.12 + gain * 0.12 + (mate.state === 'done' && !out ? (c.pos < mate.pos ? 0.04 : -0.03) : 0) - (c.gave || 0) * 0.13 - (c.pos === 1 ? -0.1 : 0), 0, 1);
      d.heat *= 0.7; if (d.heat < 0.5) { d.heat = 0; d.rival = null; }
      if (c.team === own && Math.abs(d.form - was) > 0.3) news.push(`${d.name} is ${d.form > was ? 'growing in confidence' : 'low on confidence'} after that race.`);
      if (c.team === own && c.gave) news.push(`${d.name} did not enjoy giving up a place.`);
    });
    for (const [a, b] of race.clashes) for (const [x, y] of [[a, b], [b, a]]) if (x >> 1 !== y >> 1) { const d = D[x], o = D[y]; if (d.rival === o.code) d.heat += 1; else if (d.heat < 1) { d.rival = o.code; d.heat = 1.2; } if (x >> 1 === own && d.rival === o.code) news.push(`${d.name} and ${o.name} have a score to settle.`); }
    return Array.from(new Set(news));
  };

  /* ---------- contracts and the transfer market ---------- */
  // Good drivers are plenty and great ones are few, so the price climbs ever faster: 4m for an 82, 11m for a 90, 29m for a 97.
  const star = d => clamp((d.skill - 0.70) / 0.27, 0, 1.1);
  RM.fee = d => { const x = star(d); return half(1 + (4 * x + 24 * x ** 4) * (d.age > 33 ? 0.7 : 1) + (d.age < 24 ? 1 : 0)); };
  RM.freeFee = d => half(RM.fee(d) * (0.5 + 0.35 * star(d) ** 2));      // nobody to buy them from, though a great one still knows their worth
  RM.wants = d => d.skill > 0.93 ? 3 : d.skill > 0.885 ? 5 : d.skill > 0.84 ? 8 : 10;      // lowest team, by standing, a driver would join
  // Wage for each race, in millions, on a contract of n seasons. The young would rather wait and see, the old would rather be safe.
  RM.wage = (d, n) => Math.round((0.15 + 0.3 * star(d) + 2.4 * star(d) ** 4) * (d.age < 25 ? [1, 1.1, 1.22] : d.age < 31 ? [1.05, 1, 1] : [1, 1.03, 1.12])[(n || 1) - 1] * 20) / 20;
  RM.longest = d => d.age >= 35 ? 1 : d.age >= 33 ? 2 : 3;      // seasons they will still commit to
  const sign = (d, n) => { n = Math.min(n, RM.longest(d)); d.left = n; d.wage = RM.wage(d, n); };
  // Contracts for people who have none yet, in seasons saved before there were any.
  RM.contracts = P => { P.seats.forEach((k, i) => { const d = P.people[k]; if (d.left === undefined) sign(d, 1 + (i * 7 + d.age) % 3); }); P.free.forEach(k => { P.people[k].left = 0; }); };
  // Ending a contract early costs half of what was left on it. `races` is how many remain this season.
  RM.payOff = (d, races) => half((d.wage || 0) * (races + ((d.left || 1) - 1) * 10) * 0.5);
  // Everyone the player could talk to, with the price and any reason they say no.
  RM.market = function (P, own, rank) {
    const seats = P.seats.map((k, i) => [k, i]).filter(q => q[1] >> 1 !== own).concat(P.free.map(k => [k, -1]));
    return seats.map(([key, seat]) => { const d = P.people[key], team = seat < 0 ? null : seat >> 1, want = d.morale < 0.4 ? 10 : RM.wants(d) + (seat < 0 ? 3 : 0);      // somebody without a seat is less choosy
      return { key, d, seat, team, fee: seat < 0 ? RM.freeFee(d) : half(RM.fee(d) * (1.1 + 0.25 * (d.left || 1))), no: rank > want ? `Top-${want} teams only` : '' }; }).sort((a, b) => b.d.skill - a.d.skill);
  };
  // Put driver `key` in the player's seat for n seasons. A rival who loses a driver takes the best one still free.
  RM.sign = function (P, seat, key, n) {
    const old = P.seats[seat], from = P.seats.indexOf(key); P.free = P.free.filter(k => k !== key); if (P.juniors) P.juniors = P.juniors.filter(k => k !== key); P.free.push(old); P.seats[seat] = key; P.people[key].morale = Math.max(0.75, P.people[key].morale); P.people[old].morale = Math.min(P.people[old].morale, 0.5); P.people[old].left = 0; sign(P.people[key], n || 1); delete P.people[key].junior;
    if (from >= 0) { const best = P.free.slice().sort((a, b) => P.people[b].skill - P.people[a].skill)[0]; P.free = P.free.filter(k => k !== best); P.seats[from] = best; sign(P.people[best], 1); } RM.seat(P); return from >= 0 ? P.seats[from] : null;
  };
  // Would one of your own drivers sign again, and for what? rank is the team's standing.
  RM.renewal = (d, rank, n) => ({ wage: RM.wage(d, n), no: d.morale < 0.35 ? 'Too unhappy to sign again' : rank > RM.wants(d) + 2 ? `Wants a top-${RM.wants(d)} team` : '' });
  RM.renew = (d, n) => { sign(d, n + 1); d.wage = RM.wage(d, n); d.morale = Math.min(1, d.morale + 0.06); };      // n seasons on top of the one being raced

  /* ---------- young drivers ---------- */
  const MOST = RM.JUNIORS = 2, junior = d => Object.assign(d, { junior: true, left: 0, wage: 0.1 });
  // Four teenagers to look at, new every winter. How good they could get is only known roughly.
  RM.scout = function (P, r, names, sharp) {
    for (const k of P.scouts || []) if (!(P.juniors || []).includes(k) && !P.seats.includes(k) && !P.free.includes(k)) delete P.people[k]; P.scouts = []; P.juniors = P.juniors || [];
    for (let i = 0; i < 4; i++) { const s = r.range(0.66, 0.755), k = RM.newPerson(P, r, names, { age: 16 + Math.floor(r() * 3), skill: s, pot: clamp(s + r.range(0.08, 0.30), 0.78, 0.99) }), d = junior(P.people[k]), w = 0.075 - 0.018 * (sharp || 0), at = r(); d.seen = [Math.max(d.skill, d.pot - w * at), Math.min(0.99, d.pot + w * (1 - at))]; P.scouts.push(k); }
  };
  RM.juniorFee = d => half(0.5 + 7 * Math.pow(clamp(((d.seen[0] + d.seen[1]) / 2 - 0.80) / 0.17, 0, 1), 2));
  // A race weekend in the junior series. `sim` is the simulator's level, `ran` the junior who drove your car in practice.
  RM.schoolRace = function (P, r, sim, ran) {
    return (P.juniors || []).map(k => { const d = P.people[k], pos = clamp(Math.round(13 - (d.skill - 0.62) * 62 + r.gauss() * 2.4), 1, 14); d.skill += Math.min(Math.max(0, d.pot - d.skill), (r.range(0.0015, 0.0055) + (k === ran ? 0.006 : 0)) * (1 + 0.2 * sim)); d.steady = Math.min(0.9, d.steady + 0.002 + (k === ran ? 0.004 : 0)); (d.runs || (d.runs = [])).push(pos); if (d.runs.length > 8) d.runs.shift(); return { d, pos }; });
  };

  /* ---------- sponsors ---------- */
  RM.sponsorOffers = function (track, own, r) {
    const E = RM.expected(track), mine = [own * 2, own * 2 + 1].map(i => E[i]).sort((a, b) => a - b), teams = RM.TEAMS.map((t, i) => ({ i, best: Math.min(E[i * 2], E[i * 2 + 1]) })).filter(q => q.i !== own), foe = teams.filter(q => q.best < mine[1] + 2).sort((a, b) => b.best - a.best)[0] || teams[0];
    const up = (v, by) => clamp(Math.round(v - by), 1, 18);
    const all = [
      { kind: 'one', n: up(mine[0], 2), pay: 2.5 }, { kind: 'one', n: up(mine[0], 4), pay: 4 }, { kind: 'both', n: clamp(mine[1] + 1, 4, 17), pay: 2.5 }, { kind: 'both', n: clamp(mine[1] - 1, 3, 15), pay: 3.5 }, { kind: 'beat', n: foe.i, pay: 3 },
      { kind: 'fast', pay: mine[0] < 5 ? 2.5 : 4 }, { kind: 'clean', pay: 1.5 }, { kind: 'gain', n: 4, pay: 2.5 }, { kind: 'grid', n: up(mine[0], 2), pay: 2 }, { kind: 'lead', pay: mine[0] < 4 ? 2 : 4 }
    ];
    const out = []; while (out.length < 3) { const q = r.pick(all); if (!out.some(o => o.kind === q.kind)) out.push(Object.assign({}, q)); } return out.sort((a, b) => a.pay - b.pay);
  };
  RM.targetText = o => ({ one: o.n === 1 ? 'Win the race' : `Get a car home in the top ${o.n}`, both: `Finish with both cars in the top ${o.n}`, beat: `Finish ahead of both ${o.kind === 'beat' ? RM.TEAMS[o.n].name : ''} cars`, fast: 'Set the fastest lap', clean: 'Finish with both cars and no penalties', gain: `Gain ${o.n} places on the grid position with one car`, grid: o.n === 1 ? 'Start from pole' : `Start a car in the top ${o.n}`, lead: 'Lead at the end of any lap' })[o.kind];
  // Is the target met as things stand? Used live during the race and again at the flag.
  RM.targetMet = function (o, race) {
    const m = race.cars.filter(c => c.player), pos = c => c.state === 'out' ? 99 : c.pos, best = Math.min(...m.map(pos));
    switch (o.kind) {
      case 'one': return best <= o.n; case 'both': return m.every(c => pos(c) <= o.n); case 'beat': return race.cars.filter(c => c.team === o.n).every(c => best < pos(c));
      case 'fast': return !!race.fast && race.cars[race.fast.id].player; case 'clean': return m.every(c => c.state !== 'out' && !c.pens.length); case 'gain': return m.some(c => c.state !== 'out' && c.grid - c.pos >= o.n);
      case 'grid': return m.some(c => c.grid <= o.n); case 'lead': return m.some(c => c.led); default: return false;
    }
  };

  /* ---------- from one season to the next ---------- */
  RM.paceRank = function (track) { const s = RM.CARS.map((c, i) => ({ i, t: RM.carLap(track, c) })).sort((a, b) => a.t - b.t), out = []; s.forEach((q, i) => { out[q.i] = i + 1; }); return out; };
  RM.wantsManager = rank => 87 - 7 * rank;                    // reputation needed to be hired by the team with the rank-th best car
  /* Winter. Everyone is a year older, some retire, and every contract that has run out is up for grabs:
   * the best teams choose first, the player last. Rivals have so much to spend on two drivers, more for the
   * best teams, so hardly anyone can pay two great ones. The top three always find the money for one. Returns news lines.
   * o: { year: the season about to start, names: every name used, sim: the player's simulator level, titles: name -> titles } */
  RM.winter = function (P, r, own, standing, o) {
    o = o || {}; const news = [], names = o.names || new Set(Object.values(P.people).map(d => d.name)), was = P.seats.slice(), at = {}, D = P.people, young = P.juniors || [], team = t => RM.TEAMS[t].name; was.forEach((k, i) => { at[k] = i >> 1; });
    for (const k of P.seats.concat(P.free, young)) {
      const d = D[k], mine = at[k] === own || young.includes(k); d.age++; d.skill = clamp(d.skill + (d.age < 27 ? Math.min(Math.max(0, d.pot - d.skill), r.range(0.004, 0.028) * (mine ? 1 + 0.12 * (o.sim || 0) : 1)) : d.age < 33 ? r.range(-0.008, 0.008) : -r.range(0.004, 0.022)), 0.66, 0.99);
      d.steady = clamp(d.steady + (d.age < 30 ? r.range(0, 0.015) : r.range(-0.006, 0.006)), 0.7, 0.98); d.form *= 0.3; d.heat *= 0.5; d.morale += (0.6 - d.morale) * 0.5; if (!d.junior) d.left = Math.max(0, (d.left || 0) - 1);
    }
    const quits = k => D[k].left < 1 && D[k].age > 35 && r() < 0.3 + (D[k].age - 36) * 0.2, gone = P.seats.concat(P.free).filter(quits), pool = P.free.filter(k => !gone.includes(k)), open = [];
    P.seats.forEach((k, i) => { if (D[k].left >= 1) return; open.push(i); if (!gone.includes(k)) pool.push(k); });
    for (const k of young.slice()) if (D[k].age > 21) { P.juniors = P.juniors.filter(x => x !== k); delete D[k].junior; pool.push(k); news.push(`${D[k].name} is too old for the junior series now and is free to sign for anybody, you included.`); }
    for (const k of pool.slice()) if (at[k] === undefined && !young.includes(k) && D[k].age > 34 && r() < 0.6) { pool.splice(pool.indexOf(k), 1); delete D[k]; }      // nobody has called for a while
    for (let i = Math.min(5, pool.length - open.length); i < 7; i++) pool.push(RM.newPerson(P, r, names, {}));
    const pays = (k, rank, mate) => RM.wage(D[k], 2) <= 2.2 - 0.13 * (rank - 1) - mate || (rank <= 3 && mate < 0.95), mateOf = i => { const d = D[P.seats[i ^ 1]]; return d && d.left >= 1 ? RM.wage(d, 2) : 0.6; };
    const take = k => { pool.splice(pool.indexOf(k), 1); return k; };
    for (const t of standing.filter(q => q !== own).concat(own >= 0 ? [own] : [])) for (const i of open) {
      if (i >> 1 !== t) continue; const rank = standing.indexOf(t) + 1, me = P.seats[i], stay = pool.includes(me);
      if (t === own && stay) { take(me); sign(D[me], 1); news.unshift(`Nobody tempted ${D[me].name} away, so they stay with you for one more season at ${D[me].wage.toFixed(2)}m a race.`); continue; }
      const value = k => D[k].skill + (D[k].age < 25 ? (D[k].pot - D[k].skill) * 0.35 : 0) + (k === me ? 0.022 : 0) - (D[k].age > 33 ? 0.02 : 0) + r.gauss() * 0.012, mate = mateOf(i), fit = pool.filter(k => pays(k, rank, mate)), best = (fit.length ? fit : pool).map(k => [value(k), k]).sort((a, b) => b[0] - a[0])[0][1];
      take(best); P.seats[i] = best; sign(D[best], 1 + Math.floor(r() * 3)); if (!D[best].since) D[best].since = o.year || 0; if (t === own) sign(D[best], 1);
    }
    // who went where, the player's own losses first and then the best known
    const moves = P.seats.map((k, i) => ({ k, i, from: at[k] })).filter(q => q.from !== q.i >> 1).sort((a, b) => D[b.k].skill - D[a.k].skill), say = [];
    for (const q of moves) { const d = D[q.k], t = q.i >> 1, x = q.from === own && own >= 0; if (t === own) news.unshift(`${d.name} takes the empty seat in your team for one season.`); else if (x) news.unshift(`${d.name} leaves you for ${team(t)}. Their contract had run out.`); else say.push(`${d.name} joins ${team(t)}${q.from === undefined ? d.since === o.year ? ' for a first season' : '' : ' from ' + team(q.from)}.`); }
    for (const k of gone) { const n = (o.titles && o.titles[D[k].name]) || 0; if (at[k] === own && own >= 0) news.unshift(`${D[k].name} retires at ${D[k].age}.`); else if (at[k] !== undefined) say.splice(n ? 0 : 3, 0, `${D[k].name} retires at ${D[k].age}${n ? n === 1 ? ', a champion' : `, champion ${n} times` : ''}.`); }
    P.free = pool.sort((a, b) => D[b].skill + (D[b].pot - D[b].skill) * 0.3 - D[a].skill - (D[a].pot - D[a].skill) * 0.3); for (const k of gone) delete D[k]; while (P.free.length > 10) delete D[P.free.pop()]; P.free.forEach(k => { D[k].left = 0; });
    for (const k in D) { const d = D[k]; if (d.rival && !D[d.rival]) { d.rival = null; d.heat = 0; } } RM.seat(P); return news.concat(say.slice(0, 6));
  };
  RM.seat(null);
})(typeof window !== 'undefined' ? window : globalThis);
