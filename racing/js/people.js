/* Drivers as people, and the money around them. Form and morale move with results, clashes on track
 * turn into rivalries, drivers can be signed and lost, sponsors set targets, and seasons follow on
 * from each other with everyone a year older. All state is plain data on S, the saved season. */
(function (root) {
  'use strict';
  const RM = root.RM, clamp = (v, a, b) => v < a ? a : v > b ? b : v, half = v => Math.round(v * 2) / 2;
  const AGES = [31, 26, 29, 23, 27, 33, 30, 22, 28, 34, 25, 24, 32, 21, 22, 35, 20, 36, 23, 27];
  const RESERVES = [['Emil Sandqvist', 'SAN', 0.80, 0.80, 21], ['Noor Haddad', 'HAD', 0.79, 0.86, 22], ['Teo Marchetti', 'MAR', 0.84, 0.72, 24], ['Greta Lindholm', 'LIH', 0.82, 0.9, 34], ['Kofi Asante', 'ASA', 0.78, 0.82, 19], ['Raul Benitez', 'BEN', 0.86, 0.84, 36]];
  const ROOKIES = [['Arlo Finch', 'FIN'], ['Maya Kowal', 'KOW'], ['Bastien Roche', 'ROC'], ['Yuna Seki', 'SEK'], ['Tor Eikeland', 'EIK'], ['Priya Nair', 'NAI'], ['Leon Vogt', 'VOG'], ['Ada Mensah', 'MEN'], ['Rui Tavares', 'TAV'], ['Zoe Lambert', 'LAM'], ['Ivo Petkov', 'PET'], ['Selin Aksoy', 'AKS'], ['Jude Carrick', 'CRR'], ['Nils Overgaard', 'OVE'], ['Carmen Rios', 'RIO'], ['Otis Webb', 'WEB']];
  const person = (name, code, skill, steady, age, pot) => ({ name, code, skill, steady, age, pot: pot || Math.min(0.99, skill + Math.max(0, 27 - age) * 0.014), form: 0, morale: 0.6, rival: null, heat: 0 });

  RM.freshPeople = function () {
    const people = {}, seats = []; RM.TEAMS.flatMap(t => t.d).forEach((d, i) => { people[d[1]] = person(d[0], d[1], d[2], d[3], AGES[i]); seats.push(d[1]); });
    RESERVES.forEach(d => { people[d[1]] = person(...d); }); return { people, seats, free: RESERVES.map(d => d[1]) };
  };
  // Who sits where. Called whenever a season is loaded or a driver moves.
  RM.seat = function (P) { RM.SEATS = P ? P.seats.map(k => P.people[k]) : RM.TEAMS.flatMap((t, i) => t.d.map((d, k) => person(d[0], d[1], d[2], d[3], AGES[i * 2 + k]))); };
  RM.entrants = () => RM.SEATS.map((d, id) => ({
    id, team: id >> 1, name: d.name, code: d.code, skill: clamp(d.skill + d.form * 0.03, 0.6, 1), steady: clamp(d.steady + (d.morale - 0.6) * 0.08, 0.6, 0.99), morale: d.morale, mood: d.form,
    rival: d.rival && d.heat >= 1 ? RM.SEATS.findIndex(o => o.code === d.rival) : -1
  }));
  RM.formWord = f => f > 0.45 ? 'On fire' : f > 0.15 ? 'In form' : f > -0.15 ? 'Steady' : f > -0.45 ? 'Off form' : 'Struggling';
  RM.moraleWord = m => m > 0.78 ? 'Delighted' : m > 0.52 ? 'Happy' : m > 0.35 ? 'Unsettled' : 'Unhappy';

  // Where each seat ought to finish at this circuit, on car and driver alone. 1 is best.
  RM.expected = function (track) {
    const s = RM.entrants().map(e => { const c = RM.CARS[e.team]; return { id: e.id, t: RM.lapSim(track, track.line, { mass: RM.PH.dry + 30, grip: 0.985 * c.grip * (0.976 + 0.026 * (e.skill - 0.7) / 0.3), power: c.power, aero: c.aero, drag: 1 }).time }; }).sort((a, b) => a.t - b.t);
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

  /* ---------- transfer market ---------- */
  RM.fee = d => half(1 + 15 * Math.pow(clamp((d.skill - 0.70) / 0.27, 0, 1.1), 2) * (d.age > 33 ? 0.7 : 1) + (d.age < 24 ? 1 : 0));
  RM.wants = d => d.skill > 0.93 ? 3 : d.skill > 0.885 ? 5 : d.skill > 0.84 ? 8 : 10;      // lowest team, by standing, a driver would join
  // Everyone the player could talk to, with the price and any reason they say no.
  RM.market = function (P, own, rank) {
    const seats = P.seats.map((k, i) => [k, i]).filter(q => q[1] >> 1 !== own).concat(P.free.map(k => [k, -1]));
    return seats.map(([key, seat]) => { const d = P.people[key], team = seat < 0 ? null : seat >> 1, want = d.morale < 0.4 ? 10 : RM.wants(d); return { key, d, seat, team, fee: half(RM.fee(d) * (seat < 0 ? 1 : 1.4)), no: rank > want ? `Wants a top-${want} team` : '' }; }).sort((a, b) => b.d.skill - a.d.skill);
  };
  // Put driver `key` in the player's seat. A rival who loses a driver takes the best one still free.
  RM.sign = function (P, seat, key) {
    const old = P.seats[seat], from = P.seats.indexOf(key); P.free = P.free.filter(k => k !== key); P.free.push(old); P.seats[seat] = key; P.people[key].morale = 0.75; P.people[old].morale = Math.min(P.people[old].morale, 0.5);
    if (from >= 0) { const best = P.free.slice().sort((a, b) => P.people[b].skill - P.people[a].skill)[0]; P.free = P.free.filter(k => k !== best); P.seats[from] = best; } RM.seat(P); return from >= 0 ? P.seats[from] : null;
  };

  /* ---------- sponsors ---------- */
  RM.sponsorOffers = function (track, own, r) {
    const E = RM.expected(track), mine = [own * 2, own * 2 + 1].map(i => E[i]).sort((a, b) => a - b), teams = RM.TEAMS.map((t, i) => ({ i, best: Math.min(E[i * 2], E[i * 2 + 1]) })).filter(q => q.i !== own), foe = teams.filter(q => q.best < mine[1] + 2).sort((a, b) => b.best - a.best)[0] || teams[0];
    const up = (v, by) => clamp(Math.round(v - by), 1, 18);
    const all = [
      { kind: 'one', n: up(mine[0], 2), pay: 4 }, { kind: 'one', n: up(mine[0], 4), pay: 6.5 }, { kind: 'both', n: clamp(mine[1] + 1, 4, 17), pay: 4.5 }, { kind: 'both', n: clamp(mine[1] - 1, 3, 15), pay: 6 }, { kind: 'beat', n: foe.i, pay: 5 },
      { kind: 'fast', pay: mine[0] < 5 ? 4 : 7 }, { kind: 'clean', pay: 2.5 }, { kind: 'gain', n: 4, pay: 4 }, { kind: 'grid', n: up(mine[0], 2), pay: 3.5 }, { kind: 'lead', pay: mine[0] < 4 ? 3 : 6.5 }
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
  // Everyone is a year older. Returns news lines.
  RM.winter = function (P, r, own, standing) {
    const news = [], used = new Set(Object.values(P.people).map(d => d.name)), all = P.seats.concat(P.free);
    for (const k of all) { const d = P.people[k]; d.age++; d.skill = clamp(d.skill + (d.age < 27 ? Math.min(d.pot - d.skill, r.range(0.004, 0.028)) : d.age < 33 ? r.range(-0.008, 0.008) : -r.range(0.004, 0.022)), 0.68, 0.99); d.steady = clamp(d.steady + (d.age < 30 ? r.range(0, 0.015) : r.range(-0.006, 0.006)), 0.7, 0.98); d.form *= 0.3; d.heat *= 0.5; d.morale += (0.6 - d.morale) * 0.5; }
    const fresh = () => { const q = ROOKIES.find(x => !used.has(x[0]) && !P.people[x[1]]); if (!q) return; used.add(q[0]); const s = r.range(0.74, 0.82); P.people[q[1]] = person(q[0], q[1], s, r.range(0.72, 0.86), 18 + Math.floor(r() * 3), Math.min(0.99, s + r.range(0.04, 0.2))); P.free.push(q[1]); return q; };
    const best = () => P.free.filter(k => P.people[k].age < 37).sort((a, b) => P.people[b].skill - P.people[a].skill)[0];
    fresh(); fresh();
    for (const k of all) { const d = P.people[k]; if (d.age < 37 || r() > 0.3 + (d.age - 37) * 0.2) continue; const s = P.seats.indexOf(k); if (s >> 1 === own && s >= 0) continue; P.free = P.free.filter(x => x !== k); if (s >= 0) { const b = best(); P.free = P.free.filter(x => x !== b); P.seats[s] = b; news.push(`${d.name} retires. ${P.people[b].name} takes the seat at ${RM.TEAMS[s >> 1].name}.`); } delete P.people[k]; fresh(); }
    // the stronger teams help themselves to better drivers
    for (const t of standing) {
      if (t === own || r() > 0.4) continue; const s = P.people[P.seats[t * 2]].skill < P.people[P.seats[t * 2 + 1]].skill ? t * 2 : t * 2 + 1, me = P.people[P.seats[s]], rank = standing.indexOf(t) + 1;
      const pick = RM.market(P, t, rank).find(q => !q.no && q.d.skill > me.skill + 0.025 && (q.team === null || (q.team !== own && standing.indexOf(q.team) > standing.indexOf(t)))); if (!pick) continue;
      const repl = RM.sign(P, s, pick.key); news.push(`${pick.d.name} joins ${RM.TEAMS[t].name}${pick.team === null ? '' : ' from ' + RM.TEAMS[pick.team].name}, replacing ${me.name}${repl && repl !== me.code ? `. ${P.people[repl].name} moves in at ${RM.TEAMS[pick.team].name}` : ''}.`);
    }
    for (const k in P.people) { const d = P.people[k]; if (d.rival && !P.people[d.rival]) { d.rival = null; d.heat = 0; } } P.free.sort((a, b) => P.people[b].skill - P.people[a].skill); while (P.free.length > 9) delete P.people[P.free.pop()]; RM.seat(P); return news;
  };
  RM.carryOver = dev => dev.map(d => ({ level: d.level.map(l => Math.floor(l / 2)), add: d.add.map((a, k) => d.level[k] ? a * Math.floor(d.level[k] / 2) / d.level[k] : 0) }));      // new rules each year: half of the work still counts
  RM.seat(null);
})(typeof window !== 'undefined' ? window : globalThis);
