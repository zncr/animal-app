/* The season: home screen, factory, race weekend briefing and results. Drivers, crew, buildings, the
 * founding of a team and the record book are in office.js. */
(function () {
  'use strict';
  const RM = window.RM, $ = id => document.getElementById(id), ROUNDS = 10, KEY = 'pitwall-season-1', RACE = 'pitwall-race-1', LINES = 'pitwall-lines-1', MARK = 'pitwall-cloud-1', CAP = RM.CAP;
  const pace = RM.lapText, ty = RM.tyreButton, css = RM.css, m1 = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1) + 'm', pct = v => Math.round(v * 100) + '%', team = i => RM.TEAMS[i], sw = i => `<i class="sw" style="background:${team(i).col}"></i>`;
  RM.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let S, tracks = [], demo, cur = null, last = 0, acc = 0, screen = 'home', page = 'season', gen = 0, lastRace = null, LAPS = RM.LAPS;      // LAPS: the length of this weekend's race

  /* ---------- saved state ---------- */
  const store = (k, v) => { if (k !== LINES) cloud.touch(); try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; /* private window or full: play on without saving */ } };
  const fetchKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const blank = () => ({ team: 9, round: 0, results: [], locked: false, dev: RM.freshDev(), money: RM.START_BUDGET, bank: RM.TEAMS.map(() => RM.START_BUDGET), cap: CAP, news: [], fitted: [], docked: [], holes: null, rounds: ROUNDS, rules: 3, year: 1, past: RM.PAST, rep: 50, heads: [], goal: null, deal: null, grid: null, run: null, low: RM.TEAMS.map(() => 0), tally: RM.freshTally() });
  // A new game: ninety-nine seasons are run on paper, and the last team in the final one makes way for yours.
  function newSeason() {
    const seed = Math.floor(Math.random() * 1e9), r = RM.rng(seed ^ 0x3c3c), w = RM.makeWorld({ seed }), s = Object.assign(blank(), { seed, own: true, founded: false, W: w.W, teams: w.teams, P: w.P }); s.cal = RM.calendar(s.W, r, 1 + s.past, w.cal).cal; RM.scout(s.P, r, everyone(s), 0);
    s.dev.forEach((F, i) => { if (i < 9) for (const q of RM.SITES) { const lv = Math.max(0, Math.min(3, Math.round((6 - i) * 0.25 + r.gauss() * 0.7))); if (lv) F.sites[q.key] = { lv, wait: 0 }; } });      // the leading teams already own a few buildings
    s.holes = RM.newHoles(r); s.dev[1 + Math.floor(r() * 4)].has[s.holes[0]] = 1; return s;      // and one of them has a special part, so there is something to copy from the first day
  }
  const everyone = s => new Set(Object.keys(s.W.drv).concat(Object.values(s.P.people).map(d => d.name), s.W.champs.flatMap(c => [c[1], c[5], c[6]]))), yr = (y, s) => (y || S.year) + (s || S).past;
  const save = () => store(KEY, S);
  const load = () => { const s = fetchKey(KEY); return s && Number.isFinite(s.seed) && Array.isArray(s.results) ? upgrade(s) : null; };
  // Seasons from before the factory had five races and simpler parts. They finish as they started, on the circuits they started with.
  // Games from before the record book get a history that leads up to the grid they already have.
  const upgrade = s => {
    if (!s.W && !s.round && !s.locked && (s.year || 1) === 1) return newSeason(); RM.setTeams(s.teams || RM.FIRST_TEAMS); const o = Object.assign(blank(), s);
    if (!s.W) { o.own = false; o.founded = true; o.team = s.team; o.teams = RM.FIRST_TEAMS.map(t => { const q = Object.assign({}, t, { since: 1 }); delete q.d; return q; }); o.P = s.P || RM.freshPeople(); RM.contracts(o.P); o.W = RM.makeWorld({ seed: s.seed, teams: RM.FIRST_TEAMS, P: o.P }).W; o.teams.forEach(t => { t.since = (o.W.tm[t.name] || [0, 0, 0, 1])[3]; }); (s.champs || []).forEach(c => { o.W.champs.push([c.year + o.past, c.driver, c.team, 0, '', '', '']); o.W.own.push([c.year + o.past, c.mine, c.own, '', '', '']); }); delete o.champs; o.cal = null; RM.scout(o.P, RM.rng(s.seed ^ 0x99), everyone(o), 0); o.heads = ['The record book is new: 99 earlier seasons, with the careers of everybody on the grid. Contracts, young drivers, pit crew practice and buildings are new too.'].concat(s.heads || []); }
    if ((s.dev || []).some(d => !d.on)) { o.news = []; if (s.W) o.heads = ['The factory works differently now. You no longer pick parts: share your people out over six areas, and upgrades arrive by themselves. From next season there are ten races.'].concat(s.heads || []).slice(0, 12); } o.dev = RM.upgradeDev(o.dev); delete o.tried; if (!s.cap) { const on = s.round || s.locked; if (on) o.cap = 45; o.heads = [`${on ? `From next season the cost cap is ${CAP}m instead of 45m` : `The cost cap is now ${CAP}m a season instead of 45m`}, enough for ${Math.round(CAP / RM.PAY / ROUNDS)} people.`].concat(o.heads || []).slice(0, 12); } o.teams.forEach(t => { t.name = RM.cleanName(t.name) || 'Team'; }); if (!s.rounds) { o.rounds = s.round || s.locked ? 5 : ROUNDS; o.rules = o.year + 2; o.news = []; o.fitted = []; } return o; };
  const locked = () => S.locked || S.round > 0, over = () => S.round >= S.rounds, mine = () => S.dev[S.team], newRules = () => S.rules === S.year + 1;
  const savedRace = () => { const q = fetchKey(RACE); return q && q.seed === S.seed && q.round === S.round && q.f ? q : null; };
  const show = id => { const was = screen; screen = id; if (was !== id && (id === 'home' || id === 'menu')) setTimeout(cloud.wake, 0); for (const s of ['menu', 'home', 'found', 'brief', 'race', 'result']) $(s).hidden = s !== id; window.scrollTo(0, 0); };

  /* ---------- standings ---------- */
  function standings() {
    const D = {}, T = RM.TEAMS.map((_, i) => ({ i, p: 0, best: 99 })); S.P.seats.forEach((k, i) => { D[k] = { k, team: i >> 1, p: 0 }; });
    S.results.forEach(r => r.order.forEach((id, i) => { const k = r.who ? r.who[id] : S.P.seats[id], out = r.out.includes(id), q = D[k] || (D[k] = { k, team: id >> 1, p: 0, gone: true }); if (!out) { q.p += RM.POINTS[i] || 0; T[id >> 1].p += RM.POINTS[i] || 0; T[id >> 1].best = Math.min(T[id >> 1].best, i); } }));
    T.forEach(q => { q.p = Math.max(0, q.p - (S.docked[q.i] || 0)); });
    return { drivers: Object.values(D).sort((a, b) => b.p - a.p), teams: T.sort((a, b) => b.p - a.p || a.best - b.best) };
  }
  // Where the team stands: by points once there are some, by car speed before that.
  const rankOf = i => { if (S.round) return standings().teams.findIndex(q => q.i === i) + 1; return tracks[0] ? RM.paceRank(tracks[0])[i] : i + 1; };
  const nameOf = k => (S.P.people[k] || { name: k }).name;

  /* Long sums are done in small pieces, so that buttons and pictures keep working on a slow phone. While
   * a race is on they get a sliver of each moment, and while drivers are practising they wait. Circuits
   * for later races (`later`) also wait for the practice done ahead of time. */
  const slices = (it, alive, then, later) => { const go = () => { if (!alive()) return; const wait = learning ? it !== learning : later && early && early.on; if (!wait) { const end = performance.now() + (screen === 'race' ? 4 : 22); do { const q = it.next(); if (q.done) return then(q.value); } while (performance.now() < end); } setTimeout(go, wait ? 120 : screen === 'race' ? 20 : 0); }; setTimeout(go, 0); };
  let learning = null, early = null;                           // the practice being waited for, and practice done ahead of time

  function makeTracks() {                                      // the next race first, then the ones after it
    const my = ++gen; tracks = []; early = null; const r = RM.rng(S.seed), mix = () => { const a = [0, 1, 2, 3, 4]; for (let i = 4; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const st = mix(), th = mix(), more = a => { const b = mix(); if (b[0] === a[4]) b.push(b.shift()); return a.concat(b); }, ST = more(st), TH = more(th), themes = ['parkland', 'desert', 'coast', 'autumn', 'highland'];
    const now = Math.min(S.rounds - 1, S.round), order = [now], rest = Array.from({ length: S.rounds }, (_, i) => i).filter(i => i !== now); order.push(...S.cal ? rest.filter(i => i > now).concat(rest.filter(i => i < now)) : rest);      // without a calendar the names depend on the order they are made in
    const next = q => {
      if (my !== gen) return; if (screen === 'menu' && q) return setTimeout(next, 200, q);      // the rest can wait until the start screen has been left
      if (q === order.length) { if (!S.cal) { S.cal = tracks.map((t, k) => ({ n: t.name, s: t.seed, st: ST[k], th: TH[k], from: yr(), old: 1 })); save(); } if (screen === 'home') { develop(); if (page === 'book') O.book(); } return; }
      const i = order[q], c = S.cal && S.cal[i]; slices(c ? RM.trackSteps(c.s, RM.circuitOpts(c)) : RM.trackSteps((S.seed + i * 7919) >>> 0, { style: ST[i], theme: themes[TH[i]], old: true }), () => my === gen, t => {
        tracks[i] = t; const C = c && RM.circuitRecord(S.W, c); if (C && C.rec && !C.rec.t) C.rec.t = RM.lapRecord(C.rec, t);
        if (!c) for (let k = 0; k < S.rounds; k++) if (k !== i && tracks[k] && tracks[k].name === t.name) t.name = t.name + ' Park';
        calendar(); if (!q) { setGoal(); if (screen === 'home') { develop(); offices(); startDemo(); } } next(q + 1);
      }, q > 0);
    };
    calendar(); next(0);
  }
  /* The next race's practice starts while you are still on the home screen. A line only counts if the driver
   * and the car are still the same when the weekend begins. */
  const carOf = e => JSON.stringify([e.skill, RM.carSpec(RM.CARS[e.team], 38, 1)]);
  function* practiceAll(t, seed, A) { for (const e of RM.entrants()) { const s = carOf(e), was = A.lines[e.id]; if (!was || was.s !== s) A.lines[e.id] = { s, line: yield* RM.practiceOf(t, seed, e) }; yield e.id; } }
  function practiseAhead() {
    const i = S.round, t = tracks[i], kept = t && fetchKey(LINES); if (!t || !S.founded || over() || learning || (kept && kept.key === lineKey(i)) || (early && early.t === t && early.on)) return;
    if (!early || early.t !== t) early = { t, lines: [] }; const A = early; A.on = true; slices(practiceAll(t, S.seed + i, A), () => early === A && screen === 'home' ? true : (A.on = false), () => { A.on = false; });
  }
  function setGoal() { if (S.goal || S.round || !S.founded || !tracks[0]) return; const n = Math.max(1, RM.paceRank(tracks[0])[S.team] - 1); S.goal = { n, pay: Math.round(6 + n * 0.6) }; save(); }

  /* ---------- home ---------- */
  // What has happened at a circuit before, for the calendar and the briefing.
  const circuitOf = i => S.cal && S.cal[i] ? RM.circuitRecord(S.W, S.cal[i]) : null;
  function story(i, t) { const C = circuitOf(i); if (!C || !C.w.length) return S.results[i] ? '' : '<span>New circuit</span>'; const w = C.w[C.w.length - 1]; return `${S.year > 1 && S.cal[i].on === yr() ? '<span>Back on the calendar</span>' : ''}<span>Lap record ${pace(RM.lapRecord(C.rec, t))}, ${C.rec.who}</span><span>Last won by ${w[1]}, season ${w[0]}</span>`; }
  function calendar() {
    $('cal').innerHTML = Array.from({ length: S.rounds }, (_, i) => {
      const t = tracks[i], res = S.results[i]; if (!t) return `<div class="trk"><svg viewBox="0 0 320 200"></svg><b>Race ${i + 1}</b><span>Laying out the circuit</span></div>`;
      const ours = res && res.order.map((id, p) => [id, p + 1]).filter(q => q[0] >> 1 === S.team).map(q => res.out.includes(q[0]) ? 'Out' : 'P' + q[1]).join(' and ');
      return `<div class="trk${i === S.round ? ' now' : ''}">${RM.mapSVG(t)}<b>${t.name}</b><span>${t.style.label}</span><span>${(t.L / 1000).toFixed(2)} km, ${t.corners.length} turns</span><span>${Math.round(t.climb)} m of hills</span><span>Lap about ${pace(t.lapTime)}</span>${story(i, t)}${ours ? `<em>Finished ${ours}</em>` : i === S.round ? '<em>Next race</em>' : ''}</div>`;
    }).join('');
    const q = !over() && savedRace(); $('go').disabled = !tracks[Math.min(S.rounds - 1, S.round)]; $('go').textContent = over() ? `Start season ${yr() + 1}` : q ? `Resume the race on lap ${q.lap}` : 'Go to race ' + (S.round + 1); $('again').hidden = !q;
  }
  function home() {
    RM.CAP = S.cap; RM.setTeams(S.teams); RM.fitParts(S.dev); RM.seat(S.P); show('home'); O.close(); const T = standings(), own = T.teams.findIndex(q => q.i === S.team) + 1, champ = T.drivers[0];
    $('heroText').textContent = over() ? `Season ${yr()} is over. ${team(S.team).name} finished P${own} in the teams' championship, and ${nameOf(champ.k)} is champion.` : S.round ? `Season ${yr()}. ${team(S.team).name} are P${own} in the teams' championship with ${S.rounds - S.round} ${S.round === S.rounds - 1 ? 'race' : 'races'} to go.` : S.year > 1 ? `Season ${yr()}. ${S.born ? 'New rules and new cars. Nobody knows who has got it right.' : 'Everyone starts from zero points again.'}` : `Season ${yr()}, ${S.own ? `and the first for ${team(S.team).name}. Two cars, ${tally(S.rounds)} circuits, and nobody expects anything of you.` : `and your first with ${team(S.team).name}. Two cars and ${tally(S.rounds)} circuits.`}`;
    calendar(); develop(); offices(); turn(page);
  }
  function offices() { teams(); O.drivers(); O.works(); tables(); headlines(); $('purse').innerHTML = purse(); }
  // The four pages under the picture.
  function turn(to) { page = to; for (const p of ['season', 'factory', 'drivers', 'book']) $('pg' + p[0].toUpperCase() + p.slice(1)).hidden = p !== to; $('home').classList.toggle('slim', to !== 'season'); $('htabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.page === to)); if (to === 'book') O.book(); }
  $('htabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; turn(b.dataset.page); const y = $('htabs').offsetTop; if (scrollY > y) scrollTo(0, y); };
  function teams() {
    const free = false, move = !S.own && !locked() && S.year > 1 && tracks[0], rank = move ? RM.paceRank(tracks[0]) : [];
    const card = (t, i, no) => `<button data-team="${i}" aria-pressed="${i === S.team}" ${no ? 'disabled' : ''}><canvas width="192" height="78" data-c="${i}"></canvas><span>${t.name}<small>${no || [0, 1].map(k => S.P.people[S.P.seats[i * 2 + k]].name).join(', ')}</small></span></button>`;
    $('teams').innerHTML = free || move ? RM.TEAMS.map((t, i) => card(t, i, move && i !== S.team && S.rep < RM.wantsManager(rank[i]) ? 'Wants a manager with better results' : '')).join('') : card(team(S.team), S.team, '');
    $('ownAsk').hidden = S.own;
    $('teamNote').textContent = S.own ? `Your own team, racing since season ${team(S.team).since}. Its reputation is ${Math.round(S.rep)} out of 100, and a good one makes better drivers willing to join.` : move ? `Your reputation is ${Math.round(S.rep)} out of 100. You can stay, or move to any team that will have you, until the first race.` : `You are signed with this team until the season ends. Your reputation is ${Math.round(S.rep)} out of 100.`;
    $('teams').querySelectorAll('canvas').forEach(c => { const g = c.getContext('2d'); g.translate(94, 39); g.scale(33, 33); RM.drawCar(g, { tyre: { c: 'S' }, id: 0 }, team(c.dataset.c), null); });
    $('goal').hidden = !S.goal; if (S.goal) $('goal').textContent = `Your title sponsor wants P${S.goal.n} or better in the teams' championship this season, and pays ${S.goal.pay}m for it.`;
  }
  function tables() {
    if (!S.round) { $('table').innerHTML = `<p class="note">Points go to the top ten: ${RM.POINTS.join(', ')}. The tables fill in after race 1.</p><p class="foot"><button data-help>How to play</button></p>`; return; }
    const T = standings(), row = (me, i, a, b, p) => `<tr class="${me ? 'me' : ''}"><td>${i + 1}. ${a}${b}</td><td class="n">${p}</td></tr>`;
    $('table').innerHTML = `<div class="two"><table><thead><tr><th>Driver</th><th class="n">Points</th></tr></thead><tbody>${T.drivers.slice(0, 12).map((q, i) => row(q.team === S.team && !q.gone, i, sw(q.team), nameOf(q.k), q.p)).join('')}</tbody></table>
      <table><thead><tr><th>Team</th><th class="n">Points</th></tr></thead><tbody>${T.teams.map((q, i) => row(q.i === S.team, i, sw(q.i), team(q.i).name, q.p)).join('')}</tbody></table></div>`;
  }
  function headlines() {
    $('news').hidden = !S.heads.length; $('news').innerHTML = `<h2>News</h2><ul>${S.heads.map(h => `<li>${h}</li>`).join('')}</ul>`;
  }

  /* ---------- the factory ---------- */
  const wages = () => [0, 1].reduce((a, k) => a + (S.P.people[S.P.seats[S.team * 2 + k]].wage || 0), 0) + 0.1 * (S.P.juniors || []).length;
  const tally = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || n;
  const secs = v => `${Math.abs(v).toFixed(2)} s a lap`, folk = n => n === 1 ? '1 person' : n + ' people', races = n => n === 1 ? '1 race' : n + ' races', place = n => n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || Math.floor(n % 100 / 10) === 1 ? 0 : n % 10]), big = q => q[0].toUpperCase() + q.slice(1);
  const names = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || '';
  // The controls for one area: fewer, a slider, more, and how many that is.
  const sharing = (k, what) => { const F = mine(), n = F.on[k]; return `<div class="share"><button data-area="${k}" data-by="-1" aria-label="Fewer people on ${what}" ${n ? '' : 'disabled'}>&minus;</button><input type="range" min="0" max="${F.people}" value="${n}" data-area="${k}" aria-label="People on ${what}"><button data-area="${k}" data-by="1" aria-label="More people on ${what}" ${n < F.people ? '' : 'disabled'}>+</button><output data-n="${k}">${count(F, k)}</output></div>`; };
  const count = (F, k) => `<b>${F.on[k]}</b> ${Math.round(F.on[k] / F.people * 100)}%`;
  const when = n => S.round + n + 1 > S.rounds ? 'after the last race' : `ready for race ${S.round + n + 1}`;
  const purse = () => S.money > -0.05 ? `<b>${m1(S.money)}</b> in the bank` : `<b>${m1(-S.money)}</b> in debt`, chance = v => v < 0.01 ? 'under 1%' : pct(v);
  // What the drivers add to that, because a good car alone does not make a quick lap.
  function gapOf() { const L = S.P.seats.map((k, i) => [S.P.people[k], i >> 1]).sort((a, b) => b[0].skill - a[0].skill), me = L.find(q => q[1] === S.team)[0], top = L[0][0], v = RM.SKILL * (top.skill - me.skill); return v < 0.05 ? ` ${me.name} is as quick as any driver.` : ` Drivers come on top: <b>${me.name}, your quickest, is about ${v.toFixed(1)} s a lap slower than ${top.name}</b>, the best on the grid.`; }
  // Between the last race and the winter there is nothing to decide, so say what the year's work came to.
  function rested(el) {
    const F = mine(), t = tracks[S.rounds - 1], work = RM.nextWork(F), log = S.fitted.slice().reverse();
    el.innerHTML = `<div class="dhead"><h2>Factory</h2><p>${purse()}. The season is over, and ${folk(F.people)} are off until the next one starts.</p></div>
      <div class="cols"><div><h3>Next year's car</h3><p>${work > 0.5 && t ? `The work done so far is worth about <b>${secs(RM.nextWorth(t, RM.CARS[S.team], work, newRules()))}</b>, with a <b>${chance(RM.specialOdds(work, newRules()))}</b> chance of a special part.` : 'Nobody worked on it, so it starts from what this car has.'} ${newRules() ? 'The rules change this winter, so little else carries over.' : 'Most of what is on this car carries over.'}</p></div>
      <div><h3>Your upgrades</h3>${log.length ? `<ul class="log">${log.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="note">None this season.</p>'}</div></div>`;
  }
  function develop() {
    const el = $('devel'), t = tracks[S.round]; if (over()) return rested(el); if (!t) { el.innerHTML = ''; return; }
    const F = mine(), left = S.rounds - S.round, idle = RM.idle(F), staff = F.people * RM.PAY, week = staff + RM.upkeep(F) + wages(), plan = F.spent + staff * left, capOver = plan - RM.CAP, pen = RM.capPenalty(capOver), net = week - RM.income(0, rankOf(S.team)), dry = net > 0 ? Math.floor(S.money / net) : 99;
    const laps = RM.CARS.map((c, i) => ({ c, i, t: RM.carLap(t, c) })).sort((a, b) => a.t - b.t), worst = laps[9].t - laps[0].t || 1;
    const area = (q, k) => {
      const gaps = RM.areaGaps(k), gap = gaps[S.team], rank = gaps.filter(v => v < gap - 1e-9).length + 1, n = RM.racesTo(F, k);
      const where = rank === 1 ? 'The best on the grid' : `${place(rank)} of ten${k < 3 && gap >= 0.005 ? `, ${secs(gap)} behind the best` : ''}`;
      return `<li><div class="what"><h4>${q.name}</h4><p>${q.text}.</p><p class="stand">${where}.</p></div><div class="due"><p>${n === Infinity ? 'Nobody is working on it.' : `Next upgrade in about <b>${races(n)}</b>, ${when(n)}. <b>${pct(RM.oddsNow(F, k))}</b> chance to work.`}</p><progress max="${q.work}" value="${F.work[q.key]}" aria-label="Work done on the next upgrade"></progress></div>${sharing(q.key, q.name.toLowerCase())}</li>`;
    };
    const todo = RM.toCopy(S.dev, S.team), aim = todo.includes(F.copy) ? F.copy : (F.copy = todo[0] || null), copying = () => {
      const q = RM.special(aim), n = RM.copyLeft(F, aim), who = RM.haveSpecial(S.dev, aim).map(i => team(i).name), want = Math.ceil((q.hard - (F.got[aim] || 0)) / 5);
      return `<li class="hot"><div class="what"><h4>Copy the ${q.name}</h4><p>${names(who)} ${who.length > 1 ? 'have' : 'has'} it, and it is worth about ${secs(RM.fxWorth(t, RM.CARS[S.team], q.fx, 1))} here. ${q.text}.</p>${todo.length > 1 ? `<span class="seg" role="group" aria-label="What to copy">${todo.map(k => `<button data-copy="${k}" aria-pressed="${k === aim}">${big(RM.special(k).name)}</button>`).join('')}</span>` : ''}</div><div class="due"><p>${n === Infinity ? `Nobody is copying it. ${folk(want)} would take about 5 races.` : `On your car in about <b>${races(n)}</b>, ${when(n)}. A copy always works.`}</p><progress max="${q.hard}" value="${F.got[aim] || 0}" aria-label="Work done on the copy"></progress></div>${sharing('copy', 'copying')}</li>`; };
    const after = RM.nextWork(F, F.on.next * left), nextW = RM.nextWorth(t, RM.CARS[S.team], after, newRules());
    const own = Object.keys(F.has).map(k => { const n = RM.haveSpecial(S.dev, k).length - 1; return `<li><b>${big(RM.special(k).name)}.</b> ${RM.special(k).text}. ${n ? `${n === 1 ? 'One rival has' : n + ' rivals have'} it too.` : 'Nobody else has it.'}</li>`; });
    const rivals = f => RM.TEAMS.map((q, i) => [q.name, S.news.filter(n => n.team === i && f(n)).map(n => n.special ? 'copied the ' + RM.special(n.special).name : n.name)]).filter(q => q[1].length).map(q => `${q[0]} (${q[1].join(', ')})`).join('; '), good = rivals(n => n.ok), bad = rivals(n => !n.ok);
    el.innerHTML = `<div class="dhead"><h2>Factory</h2><p>${purse()}. Each race costs you <b>${m1(week)}</b>: ${m1(staff)} for ${folk(F.people)} and the parts they make, and ${m1(week - staff)} for drivers${RM.upkeep(F) ? ' and buildings' : ''}.</p></div>
      ${newRules() ? `<p class="rules"><b>New rules next season.</b> Almost nothing on this car will carry over and special parts will be banned, so next year's car matters more than usual.</p>` : ''}
      <div class="staff"><div><h3>${folk(F.people)}</h3><p>Each costs ${Math.round(RM.PAY * 1000)}k a race, parts included, and ${Math.round(RM.SIGNING * 1000)}k to hire.${dry < left ? ` <b class="warn">Without points, your money runs out after ${races(dry)}.</b>` : ''}</p></div>
        <span class="step hire"><button data-hire="-5" ${F.people - 5 < RM.FEWEST ? 'disabled' : ''} aria-label="Let 5 people go">&minus;5</button><button data-hire="-1" ${F.people <= RM.FEWEST ? 'disabled' : ''} aria-label="Let 1 person go">&minus;1</button><button data-hire="1" ${F.people >= RM.MOST || S.money < RM.SIGNING ? 'disabled' : ''} aria-label="Hire 1 person">+1</button><button data-hire="5" ${F.people + 5 > RM.MOST || S.money < 5 * RM.SIGNING ? 'disabled' : ''} aria-label="Hire 5 people">+5</button></span></div>
      <div class="cap${capOver > 0.05 ? ' over' : ''}"><span>Cost cap: ${m1(F.spent)} of ${RM.CAP}m used</span><u><i class="soon" style="width:${Math.min(100, plan / RM.CAP * 100)}%"></i><i style="width:${Math.min(100, F.spent / RM.CAP * 100)}%"></i></u>${pen ? `<p class="warn">With this many people you finish the season ${m1(capOver)} over. ${pen.odds < 1 ? `There is a ${pct(pen.odds)} chance the auditors find it` : 'The auditors will find it'}: a fine of ${m1(pen.fine)}, ${pen.points ? pen.points + ' team points lost, ' : ''}and ${pen.staff} fewer people next season.</p>` : `<p class="note">With this many people you finish the season at ${m1(plan)}. Drivers and buildings do not count.</p>`}</div>
      <div class="row between mixes"><p>${idle ? `<b class="warn">${folk(idle)} ${idle === 1 ? 'has' : 'have'} nothing to do.</b>` : 'Everyone is busy. Adding people to one area takes them from the biggest of the others. Or share them all out again:'}</p><span class="seg"><button data-mix="">Balanced</button><button data-mix="now">This year's car</button><button data-mix="next">Next year's car</button></span></div>
      <ul class="areas">${aim ? copying() : ''}${RM.AREAS.map(area).join('')}<li><div class="what"><h4>Next year's car</h4><p>${newRules() ? 'New rules, so this decides who starts ahead.' : 'Carries over into next season, on top of what this car has.'} The more work, the likelier your designers find a special part.</p></div><div class="due"><p>${after > 0.5 ? `On course for <b>${secs(nextW)}</b> next season, with a <b>${chance(RM.specialOdds(after, newRules()))}</b> chance of a special part.` : 'Nobody has started on it.'}</p></div>${sharing('next', "next year's car")}</li></ul>
      <div class="cols dcols"><div>${own.length ? `<h3>Special parts on your car</h3><ul class="log">${own.join('')}</ul><h3 class="gap">Your upgrades</h3>` : '<h3>Your upgrades</h3>'}${S.fitted.length ? `<ul class="log">${S.fitted.slice(-8).reverse().map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="note">None yet this season. They go on the car by themselves as soon as they are ready.</p>'}
        <h3 class="gap">Rivals</h3><p class="note" aria-live="polite">${good ? 'New on the grid: ' + good + '.' : S.round ? 'Nobody else brought anything that works to the next race.' : 'They start work when you head to race 1.'}${bad ? ` Went back to the old part: ${bad}.` : ''}</p></div>
      <div><h3>Car pace at ${t.name}</h3><p class="note">Seconds a lap off the quickest car, before driver skill.${gapOf()}</p><ol class="pacebars">${laps.map(q => `<li class="${q.i === S.team ? 'me' : ''}"><span>${q.c.name}</span><u><i style="width:${Math.max(1, (q.t - laps[0].t) / worst * 100)}%;background:${q.c.col}"></i></u><b>${q === laps[0] ? 'Best' : '+' + (q.t - laps[0].t).toFixed(2)}</b></li>`).join('')}</ol></div></div>`;
  }
  const staffed = again => { save(); develop(); O.works(); const f = again && $('devel').querySelector(again); if (f && !f.disabled) f.focus({ preventScroll: true }); };
  $('devel').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const F = mine(), d = b.dataset;
    if (d.hire) { if (+d.hire * RM.SIGNING > S.money) return; const came = RM.hire(F, +d.hire); if (came > 0) S.money -= came * RM.SIGNING; $('purse').innerHTML = purse(); staffed(`[data-hire="${d.hire}"]`); }
    else if (d.mix !== undefined) { RM.shareOut(F, RM.mixFor(S.dev, S.team, season(), d.mix)); staffed(`[data-mix="${d.mix}"]`); }
    else if (d.copy) { F.copy = d.copy; staffed(`[data-copy="${d.copy}"]`); }
    else if (d.area) { RM.move(F, d.area, F.on[d.area] + +d.by); staffed(`[data-area="${d.area}"][data-by="${d.by}"]`); }
  };
  // While a slider moves only the numbers follow. The rest is worked out when it is let go. Moving it back gives everyone back.
  let drag = null;
  $('devel').oninput = e => { const k = e.target.dataset.area, F = mine(); if (!k || e.target.type !== 'range') return; if (!drag || drag.k !== k || drag.of !== F.people) drag = { k, of: F.people, on: Object.assign({}, F.on) }; Object.assign(F.on, drag.on); RM.move(F, k, +e.target.value); $('devel').querySelectorAll('.share').forEach(q => { const i = q.querySelector('input'), a = i.dataset.area; if (a !== k) i.value = F.on[a]; q.querySelector('output').innerHTML = count(F, a); }); };
  $('devel').onchange = e => { drag = null; if (e.target.type === 'range') staffed(`input[data-area="${e.target.dataset.area}"]`); };
  function startDemo() {                                       // a real race, run by the AI, behind the title
    const t = tracks[Math.min(S.rounds - 1, S.round)]; if (!t) return; if (!demoView.cv.clientWidth) return practiseAhead();      // small phones hide the picture on the other pages
    const r = RM.rng(S.seed), E = RM.entrants(), lines = E.map(() => t.line);
    const D = new RM.Race({ track: t, lines, laps: 40, seed: S.seed, grid: E.map(e => e.id).sort(() => r() - 0.5), weather: { rain: () => 0, chance: () => 0 }, playerTeam: -1, start: Object.fromEntries(E.map(e => [e.id, { tyre: 'M', fuelLaps: 9 }])) });
    demoView.set(D); demoView.zoom = innerWidth < 700 ? 6 : 9; demoView.showPlan = false; demo = D; D.lead = true;
    slices((function* () { for (let q = 0; q < 620; q++) { D.step(); yield; } })(), () => demo === D, () => { D.lead = false; practiseAhead(); });      // the first half minute, before there is anything to look at
  }
  const demoView = new RM.View($('demo'));

  /* ---------- race weekend ---------- */
  const lineKey = i => [S.seed, i, S.P.seats.join()].join('|'), season = () => ({ round: S.round, rounds: S.rounds, rules: newRules(), track: tracks[Math.min(S.rounds - 1, S.round)] });
  function briefing(then) {
    if (!S.grid && !then) S.laps = RM.settings.laps; LAPS = S.laps || RM.LAPS;      // settled once qualifying has been run; races saved before there was a choice were 15 laps
    if (!S.locked) { S.locked = true; if (!S.round) { RM.fitParts(S.dev); RM.rivalsPlan(S.dev, S.bank, S.team, RM.rng(S.seed ^ 0x51ed), season()); } }
    RM.fitParts(S.dev); for (const k in S.P.people) S.P.people[k].rust = !!S.run && S.P.seats[S.team * 2 + S.run.seat] === k; RM.seat(S.P); const i = S.round, t = RM.forRace(tracks[i], LAPS), r = RM.rng(S.seed + i * 101 + 7), W = RM.makeWeather(r, LAPS, t.lapTime * 1.04), Q = RM.makeWeather(RM.rng(S.seed + i * 101 + 9), RM.QUALI / t.lapTime, t.lapTime);
    if (!S.deal || S.deal.round !== i) S.deal = { round: i, offers: RM.sponsorOffers(t, S.team, RM.rng(S.seed + i * 311 + 5)), pick: 0 }; save();
    cur = { t, W, Q, lines: [], setup: {}, wet0: W.rain(0) > 0.1 ? W.rain(0) * 0.9 : 0, grid: S.grid }; cur.plans = RM.planRace(t, LAPS, cur.wet0, RM.CARS[S.team].care, { carry: true }); if (then) return learn(then); show('brief');
    $('bName').textContent = `Race ${i + 1}: ${t.name}`;
    { const w = Math.min(760, $('bMap').clientWidth || 760); $('bMap').innerHTML = RM.mapSVG(t, { full: true, w, h: Math.round(w * 0.7), pad: w < 500 ? 24 : 34 }); } graphs();
    const stop = t.corners.slice().sort((a, b) => a.speed - b.speed)[0];
    $('bFacts').innerHTML = [['Length', (t.L / 1000).toFixed(2) + ' km'], ['Turns', t.corners.length], ['Race', LAPS + ' laps'], ['Top speed', Math.round(t.ref.top * 3.6) + ' km/h'], ['Slowest', `T${stop.no}, ${Math.round(stop.speed * 3.6)} km/h`], ['Pit stop costs', 'about ' + Math.round(t.pit.loss + 5) + ' s'], ['Hills', `${Math.round(t.climb)} m, up to ${Math.round(Math.max(...t.sl) * 100)}%`], ['Tyre wear', tracks[i].abrasion > 1.07 ? 'High' : tracks[i].abrasion < 0.95 ? 'Low' : 'Medium'], ['Air', W.air + ' °C']].map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('');
    const ch = Array.from({ length: LAPS }, (_, k) => W.chance(k * t.lapTime * 1.04)), hi = Math.max(...ch);
    { const C = circuitOf(i), w = C && C.w[C.w.length - 1], top = C && Object.entries(C.c).sort((a, b) => b[1] - a[1])[0]; $('bPast').textContent = w ? `Raced here since season ${C.from}. ${top[1] > 1 ? `${top[0]} won here most often, ${top[1]} times. ` : ''}The last winner was ${w[1]} for ${w[2]} in season ${w[0]}. Lap record: ${pace(RM.lapRecord(C.rec, t))} by ${C.rec.who}, season ${C.rec.y}.` : 'Nobody has raced here before.'; }
    $('bWx').style.setProperty('--n', LAPS); $('bWx').classList.toggle('many', LAPS > 20); $('bWhen').max = LAPS - 1;
    $('bWx').innerHTML = ch.map((c, k) => `<div title="Lap ${k + 1}: ${Math.round(c * 100)}%"><i style="height:${Math.round(c * 52)}px"></i><span>${k + 1}</span></div>`).join('');
    $('bOut').textContent = RM.outlook(W, 0, t.lapTime * 1.04, LAPS * t.lapTime * 1.04); $('bWxN').textContent = hi < 0.03 ? 'Chance of rain on each lap: none.' : `Chance of rain on each lap, up to ${Math.round(hi * 100)}%.`;
    $('bQx').textContent = 'Qualifying: ' + RM.outlook(Q, 0, t.lapTime, RM.QUALI).replace(' before the finish', ' during the session').replace('to the finish', 'to the end');
    $('bWhen').value = 0; bRadar(); [0, 1].forEach(k => usePlan(S.team * 2 + k, cur.plans[k && cur.plans[1] && cur.plans[1].cost - cur.plans[0].cost < 3 ? 1 : 0])); deals(); stage(false); learn();
  }
  // Practice: each driver works out their own line, one per slice. Lines are kept, so coming back is quick.
  function learn(then) {
    const i = S.round, me = cur, t = cur.t, key = lineKey(i), kept = fetchKey(LINES), done = () => { me.ready = true; if (then) return then(); $('prac').querySelector('p').textContent = 'Every driver has worked out their own line.' + (S.run && S.P.people[S.run.key] ? ` ${S.P.people[S.run.key].name} drove in place of ${S.P.people[S.P.seats[S.team * 2 + S.run.seat]].name}, who starts the weekend a little rusty.` : ''); $('pracP').hidden = true; stage(true); };
    if (kept && kept.key === key) { me.lines = RM.unpackLines(t, kept.lines); return done(); }
    const road = tracks[i];                                    // the line is the same whatever the length of the race
    if (!early || early.t !== road) early = { t: road, lines: [] }; const A = early, all = practiceAll(road, S.seed + i, A); let n = 0; $('pracP').hidden = false; $('pracP').value = 0; $('pracT').textContent = 'Drivers are heading out.';
    const it = learning = (function* () { for (const id of all) { if (id !== undefined) { me.lines[id] = A.lines[id].line; n++; $('pracP').value = n; $('pracT').textContent = `${RM.entrants()[id].name} has found a line: ${pace(me.lines[id].time)}. ${20 - n} drivers still learning the circuit.`; } yield; } })();
    const stop = () => { if (learning === it) learning = null; }; slices(it, () => cur === me || stop(), () => { stop(); early = null; store(LINES, { key, lines: RM.packLines(me.lines) }); done(); });
  }
  function stage(ready) {                                      // before qualifying, or between it and the race
    const E = RM.entrants(), g = cur.grid; $('start').disabled = !ready; $('start').textContent = g ? 'Start race' : 'Go to qualifying'; $('bStart').hidden = !ready; $('auto').textContent = g ? 'Skip race' : 'Skip qualifying and race'; if (g) lineUp(); setupCards(); $('bNoGrid').hidden = !!g;
    $('bGrid').innerHTML = g ? g.map((q, p) => `<li class="${E[q.id].team === S.team ? 'me' : ''}"><b>${p + 1}</b>${sw(E[q.id].team)}<span>${E[q.id].name}</span><span>${q.time ? pace(q.time) : 'No time'}</span></li>`).join('') : ''; $('prac').hidden = !!g && ready; deals();
  }
  function deals() { const D = S.deal, fixed = !!cur.grid; $('bDeals').innerHTML = D.offers.map((q, k) => `<button data-deal="${k}" aria-pressed="${D.pick === k}" ${fixed && D.pick !== k ? 'disabled' : ''}><span>${RM.targetText(q)}</span><b>${m1(q.pay)}</b></button>`).join(''); $('bDealN').textContent = fixed ? 'Agreed with your sponsor for this race.' : 'Pick one before qualifying. It pays only if you deliver. A race win brings ' + m1(RM.WIN) + ' more from your sponsors, whichever you pick.'; }
  $('bDeals').onclick = e => { const b = e.target.closest('[data-deal]'); if (b && !cur.grid) { S.deal.pick = +b.dataset.deal; save(); deals(); } };
  function graphs() { P.trace($('bTrace'), cur.t, [{ v: cur.t.ref.v, col: css('--red') }], true, 'Speed, km/h'); drawHills(cur.t); }
  function drawHills(t) {                                      // height along the lap, on the same scale as the speed trace above it
    const cv = $('bHill'), d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, N = RM.N; if (!w) return; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    const g = cv.getContext('2d'), X = i => 34 + (w - 42) * i / N, Y = z => h - 2 - (h - 24) * z / t.climb; g.scale(d, d); g.beginPath(); g.moveTo(X(0), h - 2); for (let i = 0; i <= N; i += 4) g.lineTo(X(i), Y(t.z[i % N])); g.lineTo(X(N), h - 2); g.closePath(); g.fillStyle = css('--rule'); g.fill();
    g.beginPath(); for (let i = 0; i <= N; i += 4) g.lineTo(X(i), Y(t.z[i % N])); g.strokeStyle = css('--mute'); g.lineWidth = 1.6; g.stroke();
    g.font = '500 13px Barlow, sans-serif'; g.fillStyle = css('--ink'); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText('Height, m', 36, 8); g.fillStyle = css('--mute'); g.textAlign = 'right'; g.fillText(Math.round(t.climb), 28, Y(t.climb)); g.fillText(0, 28, h - 8);
  }
  function bRadar() { if (!cur) return; const k = +$('bWhen').value; $('bWhenT').textContent = k ? `Radar forecast for lap ${k + 1}` : 'Radar at the start'; RM.drawRadar($('bRadar'), cur.W, cur.t, 0, k * cur.t.lapTime * 1.04); }
  $('bWhen').oninput = bRadar;
  /* Race fuel is settled before qualifying, because the cars qualify with it aboard. The tyres that do a car's best lap start the race. */
  const usePlan = (id, p) => { cur.setup[id] = { tyre: RM.TYRES[p.stints[0].tyre].wet ? 'S' : p.stints[0].tyre, fuelLaps: Math.max(RM.MIN_FUEL, Math.min(RM.maxFuelLaps(cur.t), p.stints[0].laps + 0.4)), plan: p }; };
  // After qualifying: what every car on the grid starts with. `free` cars may still choose their tyres.
  function lineUp() { if (cur.start) return; cur.start = {}; for (const q of cur.grid) { const s = RM.startOn(cur.t, LAPS, q, cur.wet0, RM.CARS[q.id >> 1].care); s.free = RM.startFree(q, cur.wet0); s.fixed = !!q.fuel; cur.start[q.id] = s; } }
  const stints = p => `<span class="stints">${p.stints.map(s => `<i style="flex:${s.laps};background:${RM.TYRES[s.tyre].col}">${s.laps}</i>`).join('')}</span>`;
  function setupCards() {
    const t = cur.t, max = RM.maxFuelLaps(t), E = RM.entrants(), g = cur.grid, least = RM.qualiCost(t, 'S', RM.MIN_FUEL), rain = cur.wet0 > 0.12;
    $('bStartH').textContent = g ? 'On the grid' : 'Race fuel and tyres';
    $('bStartN').textContent = g ? (rain ? 'It is raining at the start, so everyone may choose any tyre. The fuel stays as it was in qualifying.' : 'You start on the tyres that did your best lap, with the fuel you qualified on. In a dry race each car has to use a second type of dry tyre before the end.') : 'Choose before qualifying. You qualify with this fuel aboard and start the race with it. A light car is quicker in qualifying but has to stop sooner.' + (rain ? ' Rain is due at the start, so tyres should be free for everyone then.' : '');
    $('bCars').innerHTML = [0, 1].map(k => {
      const id = S.team * 2 + k, step = v => `<span class="step"><button data-f="-1" aria-label="Less fuel" ${v <= RM.MIN_FUEL ? 'disabled' : ''}>&minus;</button><output>${v.toFixed(1)} laps</output><button data-f="1" aria-label="More fuel" ${v >= max ? 'disabled' : ''}>+</button></span>`, tyres = (keys, on) => keys.map(q => ty(q, `data-ty="${q}"`, on === q)).join('');
      if (g) {
        const s = cur.start[id], T = RM.TYRES[s.tyre], wear = s.set ? s.set.wear : 0, L = RM.planRace(t, LAPS, cur.wet0, RM.CARS[S.team].care, { tyre: s.tyre, wear, fuelLaps: s.fuelLaps }).slice(0, 2);
        return `<div class="box" data-id="${id}"><header><h3>${E[id].name}</h3><span class="note">P${g.findIndex(q => q.id === id) + 1} on the grid</span></header>
          <p class="fixed"><i style="background:${T.col}"></i>${s.free ? T.name + 's, new' : `Used ${T.name.toLowerCase()}s, ${Math.round((1 - wear) * 100)}% left`}, ${s.fuelLaps.toFixed(1)} laps of fuel</p>${s.free ? `<div class="row">${tyres(['S', 'M', 'H', 'I', 'W'], s.tyre)}${s.fixed ? '' : step(s.fuelLaps)}</div>` : ''}
          <div class="plans">${L.map((p, i) => `<p>${p.stops === 1 ? '1 stop' : p.stops + ' stops'} ${stints(p)}<span>${i ? '+' + (p.cost - L[0].cost).toFixed(1) + ' s' : 'Fastest from here'}</span></p>`).join('')}</div></div>`;
      }
      const s = cur.setup[id], cost = RM.qualiCost(t, s.tyre, s.fuelLaps) - least; return `<div class="box" data-id="${id}"><header><h3>${E[id].name}</h3><span class="note">Qualifies on ${RM.TYRES[s.tyre].name.toLowerCase()}s</span></header>
      <div class="plans">${cur.plans.map((p, i) => `<button data-plan="${i}" aria-pressed="${s.plan === p}">${p.stops === 1 ? '1 stop' : p.stops + ' stops'} ${stints(p)}<span>${i ? '+' + (p.cost - cur.plans[0].cost).toFixed(1) + ' s' : 'Best guess'}</span></button>`).join('')}</div>
      <div class="row">${tyres(['S', 'M', 'H'], s.tyre)}${step(s.fuelLaps)}</div><p class="note">${cost < 0.03 ? 'As light as allowed, so the quickest possible qualifying lap.' : `About ${cost.toFixed(2)} s slower in qualifying than softs and the least fuel allowed.`}</p></div>`; }).join('');
  }
  $('bCars').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const id = +b.closest('.box').dataset.id, s = cur.grid ? cur.start[id] : cur.setup[id], max = RM.maxFuelLaps(cur.t);
    if (b.dataset.plan) usePlan(id, cur.plans[b.dataset.plan]); else if (b.dataset.ty) { s.tyre = b.dataset.ty; s.set = null; s.plan = null; } else if (b.dataset.f) { const v = Math.floor(s.fuelLaps) + 0.4 + +b.dataset.f; s.fuelLaps = Math.max(RM.MIN_FUEL, Math.min(max, v)); s.plan = null; } setupCards();
  };

  const P = RM.pitwall, deal = () => S.deal && S.deal.offers[S.deal.pick];
  function qualify(through) {                                  // through: on to the race and its result without stopping
    show('race'); P.open({ team: S.team, goal: null, race: new RM.Qualifying({ track: cur.t, lines: cur.lines, seed: S.seed * 5 + S.round, weather: cur.Q, playerTeam: S.team, raceLaps: LAPS, plan: cur.setup }), done: R => { cur.grid = S.grid = R.grid(); cur.start = null; save(); P.close(); if (through) { enter(new RM.Race(raceOpts())); return P.skip(); } show('brief'); graphs(); bRadar(); stage(true); } });
  }
  const raceOpts = () => { lineUp(); return ({ track: cur.t, lines: cur.lines, laps: LAPS, seed: S.seed * 3 + S.round, grid: cur.grid.map(g => g.id), weather: cur.W, playerTeam: S.team, start: cur.start }); };
  const enter = race => { show('race'); P.open({ team: S.team, goal: deal(), race, done: finish, save: R => store(RACE, { seed: S.seed, round: S.round, lap: R.leadLap(), f: RM.freeze(R) }) }); };
  function resume() { const q = savedRace(); $('go').disabled = true; $('go').textContent = 'Getting the cars back on track'; setTimeout(() => briefing(() => { enter(RM.thaw(raceOpts(), q.f)); }), 30); }

  /* ---------- results ---------- */
  function finish(R, tape) {
    const E = RM.expected(R.track), ours = R.order.filter(c => c.player), pts = c => c.state === 'out' ? 0 : RM.POINTS[c.pos - 1] || 0, who = S.P.seats.slice(), D = deal(), won = D && RM.targetMet(D, R);
    S.results[S.round] = { order: R.order.map(c => c.id), out: R.order.filter(c => c.state === 'out').map(c => c.id), who }; const T = standings().teams, rank = i => T.findIndex(q => q.i === i) + 1, got = RM.TEAMS.map((_, i) => R.cars.filter(c => c.team === i).reduce((a, c) => a + pts(c), 0));
    const pay = RM.income(got[S.team], rank(S.team)), extra = won ? D.pay : 0, bonus = R.order[0].state !== 'out' && R.order[0].team === S.team ? RM.WIN : 0; S.money += pay + extra + bonus; S.bank = S.bank.map((b, i) => i === S.team ? 0 : b + RM.income(got[i], rank(i))); S.heads = RM.reflect(S.P, R, E, RM.rng(S.seed + S.round * 77 + 3), S.team);
    S.rep = Math.max(0, Math.min(100, S.rep + ours.reduce((a, c) => a + Math.max(-2, Math.min(3, (E[c.id] - (c.state === 'out' ? E[c.id] + 2 : c.pos)) * 0.5)), 0) * 0.6)); S.round++; S.grid = null;
    who.forEach(k => { const d = S.P.people[k]; if (!d.since) d.since = yr(); }); RM.tally(S.tally, R, E, who, S.round); const book = S.cal ? RM.bookRace(S.W, R, who, S.P.people, yr(), S.cal[S.round - 1], S.team) : []; S.heads.unshift(...book.slice(0, 3)); S.deal = null; store(RACE, null);
    const F = mine(), wr = RM.rng(S.seed + S.round * 9001), before = RM.CARS[S.team], w = RM.workRace(F, S.team, wr), bills = { wages: wages(), people: w.cost, run: RM.upkeep(F) }, opened = RM.raiseSites(F), kids = RM.schoolRace(S.P, wr, RM.level(F, 'sim'), S.run && S.run.key); S.money -= bills.wages + bills.people + bills.run; S.bank = S.bank.map((b, i) => i === S.team ? 0 : Math.max(0, b - (S.P.people[S.P.seats[i * 2]].wage || 0) - (S.P.people[S.P.seats[i * 2 + 1]].wage || 0)));
    for (const n of opened) S.heads.unshift(`Your ${n.toLowerCase()} opens at level ${RM.level(F, RM.SITES.find(q => q.name === n).key)}.`); for (const q of kids) if (q.pos < 4) S.heads.push(`${q.d.name} ${q.pos === 1 ? 'wins' : `finishes P${q.pos} in`} the junior race.`); for (const k in S.P.people) S.P.people[k].rust = false; S.run = null; RM.seat(S.P);
    if (S.round === 5) for (const k of [0, 1]) { const d = S.P.people[S.P.seats[S.team * 2 + k]], keen = standings().teams.map(q => q.i).find((i, n) => i !== S.team && n + 1 <= RM.wants(d) && n + 1 < rank(S.team)); if (d.left === 1) S.heads.unshift(`${d.name}'s contract ends this season${keen === undefined ? '' : `, and ${team(keen).name} have been asking about them`}. Offer a new one before it does.`); }
    const arrived = w.up.map(q => { const A = RM.AREAS[q.area], dt = RM.fxWorth(R.track, before, A.fx, q.gain), what = [q.area < 3 && Math.abs(dt) >= 0.005 && `${secs(dt)} faster`, RM.fxText(A.fx, q.gain)].filter(Boolean).join(', '); return `${big(q.name)}: ${q.gain ? `${q.ok ? 'works' : 'weaker than hoped'}, ${what || 'hardly any difference'}` : 'did not work, so the old one went back on'}.`; });
    if (w.copied) arrived.unshift(`Your copy of the ${RM.special(w.copied).name} is ready, and it works: ${secs(RM.fxWorth(R.track, before, RM.special(w.copied).fx, F.has[w.copied]))} faster.`); S.fitted.push(...arrived.map(q => `<b>After race ${S.round}.</b> ${q}`)); S.fitted = S.fitted.slice(-12);
    const gone = RM.unpaid(F, S.money); if (gone) S.heads.unshift(`You could not pay everyone, so ${folk(gone)} left the factory.`);
    S.news = RM.rivalsWork(S.dev, S.bank, S.team, wr); for (const n of S.news) if (n.special && RM.haveSpecial(S.dev, n.special).length === 2) S.heads.push(`${team(n.team).name} are the first to copy the ${RM.special(n.special).name}.`); RM.endCopy(S.dev, S.team); if (!over()) { RM.fitParts(S.dev); RM.rivalsPlan(S.dev, S.bank, S.team, wr, season()); }
    let end = ''; if (over()) end = seasonEnd(); S.heads.length = Math.min(12, S.heads.length); save();
    const f = R.fast && R.cars[R.fast.id], pens = R.cars.reduce((a, c) => a + c.pens.length, 0);
    $('fName').textContent = R.track.name + ': result'; $('fSum').textContent = `${R.order[0].name} wins. ${ours.map(c => c.state === 'out' ? `${c.name} did not finish` : `${c.name} came home P${c.pos}`).join(' and ')}, worth ${got[S.team]} ${got[S.team] === 1 ? 'point' : 'points'} and ${pay}m. There were ${R.passes} on-track passes and ${pens} ${pens === 1 ? 'penalty' : 'penalties'}, and ${f.name} set the fastest lap at ${pace(R.fast.t)}.${end}`;
    $('fDeal').textContent = [bonus && `Your sponsors add ${m1(bonus)} for the win.`, D && `Sponsor target: ${RM.targetText(D)}. ${won ? `Delivered, and they paid ${m1(extra)}.` : 'Missed, so no bonus.'}`].filter(Boolean).join(' '); $('fDeal').className = 'lead ' + (won || bonus ? 'k-good' : ''); $('fNews').textContent = S.heads.join(' '); $('fUp').hidden = !arrived.length; $('fUp').innerHTML = arrived.length ? `<h2>From the factory</h2><ul class="log">${arrived.map(q => `<li>${q}</li>`).join('')}</ul>` : ''; $('fCost').textContent = `The race cost ${m1(bills.wages + bills.people + bills.run)}: ${[[bills.people, 'your people and their parts'], [bills.wages, 'drivers'], [bills.run, 'running your buildings']].filter(q => q[0] > 0.001).map(q => `${q[0].toFixed(2)}m for ${q[1]}`).join(', ')}. You have ${m1(S.money)}.`;
    RM.gapView($('fGap'), R); $('fTab').innerHTML = `<thead><tr><th>Pos</th><th>Driver</th><th class="opt">Team</th><th class="opt n">Grid</th><th>Tyres</th><th class="n">Best lap</th><th class="n">Gap</th><th class="n opt">Penalty</th><th class="n">Pts</th></tr></thead><tbody>${R.order.map((c, i) => { const s = c.pens.reduce((a, p) => a + p.sec, 0); return `<tr class="${c.player ? 'me' : ''}"><td>${i + 1}</td><td>${sw(c.team)}${c.name}</td><td class="opt">${c.tm.name}</td><td class="opt n">${c.grid}</td><td style="white-space:nowrap">${c.stints.join('')}</td><td class="n">${pace(c.best)}</td><td class="n">${c.state === 'out' ? 'Out, lap ' + (c.outLap + 1) : i === 0 ? pace(c.finish - R.green) : c.laps < R.order[0].laps ? '+' + (R.order[0].laps - c.laps) + ' lap' : '+' + (c.finish - R.order[0].finish).toFixed(1)}</td><td class="n opt">${s ? s + ' s' : ''}</td><td class="n">${pts(c)}</td></tr>`; }).join('')}</tbody>`; $('fEng').textContent = RM.engineerRecord(R);
    const M = R.moments.filter(m => m.t - 7 >= tape.start).sort((a, b) => score(b, R) - score(a, R)).filter((m, i, A) => A.findIndex(q => q.text === m.text) === i).slice(0, 6).sort((a, b) => a.t - b.t); lastRace = { R, tape }; $('fReel').hidden = !M.length; $('fMoments').innerHTML = M.map(m => `<button data-t="${m.t}" data-a="${m.a}"><b>Lap ${m.lap}</b> ${m.text}</button>`).join(''); show('result');
  }
  const score = (m, R) => (m.kind === 'pass' ? 2 + (R.cars[m.a].player ? 2 : 0) : m.kind === 'contact' ? 3 : 2.5) + (m.b >= 0 && R.cars[m.b].player ? 1 : 0) + m.t / 1e4;
  $('fMoments').onclick = e => { const b = e.target.closest('button'); if (!b || !lastRace) return; show('race'); P.watch(b.dataset.t - 7, +b.dataset.t + 4, +b.dataset.a, b.textContent, () => show('result')); };

  /* ---------- end of a season ---------- */
  function seasonEnd() {
    const found = RM.audit(S.dev, RM.rng(S.seed ^ 0x2b1d)), lost = q => `fined ${m1(q.fine)}${q.points ? `, loses ${q.points} points` : ''} and starts next season with ${folk(q.staff)} fewer`; S.docked = RM.TEAMS.map(() => 0);
    for (const q of found) { S.docked[q.team] = q.points; if (q.team === S.team) S.money -= q.fine; else S.bank[q.team] = Math.max(0, S.bank[q.team] - q.fine); }
    const books = found.map(q => `${team(q.team).name} broke the cost cap by ${m1(q.over)}: ${lost(q)}.`); if (mine().spent > RM.CAP && !found.some(q => q.team === S.team)) books.push(`You went ${m1(mine().spent - RM.CAP)} over the cost cap, and the auditors did not notice.`); S.heads.unshift(...books);
    const T = standings(), own = T.teams.findIndex(q => q.i === S.team) + 1, c = T.drivers[0], ok = S.goal && own <= S.goal.n; if (ok) S.money += S.goal.pay; S.rep = Math.max(0, Math.min(100, S.rep + (S.goal ? (S.goal.n + 1 - own) * 4 : 0) + (c.team === S.team ? 6 : 0) + (own === 1 ? 8 : 0)));
    const pts = Object.fromEntries(T.drivers.map(q => [q.k, q.p])), A = RM.awards(S.tally, pts, S.P.seats.filter(k => S.P.people[k].since === yr()), S.P), mineK = [0, 1].map(k => S.P.seats[S.team * 2 + k]), got = []; if (A.doty && mineK.includes(A.doty.key)) got.push('driver of the year'); if (A.rookie && mineK.includes(A.rookie.key)) got.push('best rookie'); if (A.crew && A.crew.team === S.team) got.push('fastest pit crew'); if (A.pass && A.pass.team === S.team) got.push('best overtake');
    RM.bookSeason(S.W, yr(), nameOf(c.k), team(c.team).name, c.p, team(T.teams[0].i).name, A, S.P.people); S.W.own.push([yr(), team(S.team).name, own, T.teams[own - 1].p, S.results.filter(q => q.order[0] >> 1 === S.team && !q.out.includes(q.order[0])).length, got.join(', ')]); S.money += got.length;
    S.heads.unshift(`Awards. ${[A.doty && `Driver of the year: ${A.doty.name}`, A.rookie && `Best rookie: ${A.rookie.name}`, A.crew && `Fastest pit crew: ${A.crew.name}, ${A.crew.avg.toFixed(1)} s for a short stop on average`, A.pass && `Best overtake: ${A.pass.text}, at ${A.pass.at}`].filter(Boolean).join('. ')}.${got.length ? ` You take ${got.length === 1 ? 'one of them, worth' : got.length + ', worth'} ${m1(got.length)}.` : ''}`);
    if (S.goal) S.heads.unshift(ok ? `Season target met: P${own}. The title sponsor pays ${S.goal.pay}m.` : `The title sponsor wanted P${S.goal.n} or better. You finished P${own}.`); return ` The season is over: ${nameOf(c.k)} is champion, and ${team(S.team).name} finish P${own}.`;
  }
  // Somebody has found a gap in the rules. It is news for everyone, and work for whoever wants to copy it.
  const spotted = L => { const by = {}; for (const q of L) (by[q.key] = by[q.key] || []).push(q.team); return Object.entries(by).map(([k, T]) => { const q = RM.special(k), me = T.includes(S.team), rest = T.filter(i => i !== S.team).map(i => team(i).name), worth = `about ${RM.specialWorth(k).toFixed(1)} s a lap`; return me ? `Your designers have found a gap in the rules: a ${q.name}, worth ${worth}. ${rest.length ? names(rest) + ' thought of it too.' : 'Nobody else has one, until they copy it.'}` : `${names(rest)} ${rest.length > 1 ? 'have' : 'has'} found a gap in the rules: a ${q.name}, worth ${worth}. Put people on copying it in the factory.`; }); };
  function nextSeason() {
    const st = standings().teams.map(q => q.i), r = RM.rng(S.seed ^ 0x7777); S.bank[S.team] = 0; const known = everyone(S), next = yr() + 1, titles = Object.fromEntries(Object.entries(S.W.drv).map(([n, q]) => [n, q[0]])), news = RM.winter(S.P, r, S.team, st, { year: next, names: known, sim: RM.level(mine(), 'sim'), titles }), born = newRules(), rules = born ? RM.nextRules(S.year + 1) : S.rules, special = RM.newCars(S.dev, born, r, S.holes);
    news.unshift(born ? 'New rules: every team has built a new car, and the old order counts for little.' : 'The rules stay the same, so most of last season\'s work is still on the car.');
    news.splice(1, 0, ...spotted(special.found));
    // a team that is last too often is sold, and comes back with a new name, new colours and some money behind it
    S.low = RM.TEAMS.map((_, i) => st.indexOf(i) > 7 ? (S.low[i] || 0) + 1 : 0); const weak = [st[9], st[8]].find(i => i !== S.team && S.low[i] > 1);
    if (weak !== undefined && r() < 0.35) { const was = S.teams[weak].name, F = S.dev[weak]; Object.assign(S.teams[weak], RM.freshTeam(r, S.teams, new Set(Object.keys(S.W.tm)), next)); RM.setTeams(S.teams); RM.fitParts(S.dev); for (const k of ['power', 'aero', 'grip']) F.fix[k] += (RM.CARS.reduce((a, c) => a + c[k], 0) / 10 - RM.CARS[weak][k]) * 0.6; S.low[weak] = 0; news.unshift(`${was} are sold. They race on as ${S.teams[weak].name}, with new money.`); }
    RM.scout(S.P, r, known, RM.level(mine(), 'sim')); const { cal, left, came } = RM.calendar(S.W, r, next, S.cal), fresh = came.filter(c => !c.last).map(c => c.n), back = came.filter(c => c.last).map(c => c.n);
    news.splice(1, 0, [left.length && `${names(left)} ${left.length > 1 ? 'leave' : 'leaves'} the calendar`, back.length && `${names(back)} ${back.length > 1 ? 'return' : 'returns'}`, fresh.length && `${names(fresh)} ${fresh.length > 1 ? 'are new circuits' : 'is a new circuit'}`].filter(Boolean).join('. ') + '.'); if (S.cap !== CAP) news.splice(1, 0, `The cost cap drops to ${CAP}m a season, enough for ${Math.round(CAP / RM.PAY / ROUNDS)} people.`);
    Object.assign(S, { cal, tally: RM.freshTally(), run: null, seed: Math.floor(r() * 1e9), year: S.year + 1, round: 0, results: [], locked: false, rounds: ROUNDS, cap: CAP, rules, born, docked: [], holes: special.holes, money: S.money + 3, bank: S.bank.map(b => Math.min(20, b) + 8), news: [], fitted: [], goal: null, deal: null, grid: null, heads: news.slice(0, 12) }); save(); demo = null; cur = null; tracks = []; home(); makeTracks(); page = 'season'; turn(page);
  }

  /* ---------- wiring ---------- */
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; requestAnimationFrame(frame);
    if (screen === 'home' && demo && !demo.lead && scrollY < innerHeight && demoView.cv.clientWidth) {
      acc = Math.min(acc + (RM.calm ? 0 : dt), 0.3); while (acc >= RM.DT) { demo.step(); acc -= RM.DT; } demoView.draw(acc / RM.DT, dt, demo.order[Math.min(6, demo.order.length - 1)].id, innerWidth < 700 ? null : { l: 420 }); if (demo.phase === 'over') startDemo();
    } else if (screen === 'home' && !demo && tracks[Math.min(S.rounds - 1, S.round)] && demoView.cv.clientWidth) startDemo();
    else if (screen === 'race') { if (demo) { demo = null; demoView.rest(); } P.frame(dt); }
  }
  $('go').onclick = () => over() ? nextSeason() : savedRace() ? resume() : briefing(); $('again').onclick = () => { store(RACE, null); S.grid = null; save(); briefing(); };
  $('back').onclick = () => { cur = null; home(); }; $('start').onclick = () => cur.grid ? enter(new RM.Race(raceOpts())) : qualify(); $('auto').onclick = () => { if (cur.grid) { enter(new RM.Race(raceOpts())); P.skip(); } else { qualify(true); P.skip(); } }; $('next').onclick = () => { P.close(); lastRace = null; cur = null; home(); startDemo(); };
  $('teams').onclick = e => {
    const b = e.target.closest('button'); if (!b || locked() || +b.dataset.team === S.team) return; const to = +b.dataset.team; S.bank[S.team] = S.money; S.money = S.bank[to];
    S.team = to; S.fitted = []; S.goal = null; if (tracks[0]) setGoal(); save(); home();
  };
  const app = { get S() { return S; }, tracks: () => tracks, standings, nameOf, over, save, redraw: () => { develop(); offices(); calendar(); if (page === 'book') O.book(); }, dropRace: () => store(RACE, null), start: () => { before = null; store(RACE, null); S.heads.push(...spotted(S.dev.flatMap((F, i) => Object.keys(F.has).map(key => ({ team: i, key }))))); save(); home(); setGoal(); offices(); if (tracks[0]) startDemo(); },
    pull: () => Math.max(1, rankOf(S.team) - Math.max(0, Math.round((S.rep - 50) / 15))) };      // a good name counts for a few places when drivers decide
  /* The start screen (menu.js). A new career is only saved once its team has been founded, so until then
   * the old one, `before`, can still be gone back to. */
  let before = null; const wake = () => { RM.setTeams(S.teams); RM.fitParts(S.dev); RM.seat(S.P); };
  const O = RM.office(app), begin = () => { wake(); page = 'season'; if (S.founded) home(); else { show('found'); O.found(); } makeTracks(); };
  // The automatic backup (cloud.js). It leaves a career that is still being founded alone.
  const claude = window.claude, uses = !!claude && typeof claude.use === 'function', cloud = RM.cloud({
    may: uses, on: () => RM.settings.cloud,
    async find() { const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = db && user && await user.id(); return id ? db.doc(`data/users/${id}/career`) : null; },
    copy: () => { if (!S || !S.founded || before) return null; const q = savedRace(), s = fetchKey(KEY), kept = s && s.seed === S.seed ? s : S; return { text: RM.packCareer(S, q, new Date().toISOString()), core: [kept, q] }; },      // as last stored: drawing a page fills in a few things that are not news
    take: q => career.put(q), taken: (q, had) => M.taken(q.season.teams[q.season.team].name, had), ask: () => M.open('pick'), tell: () => { if (M) M.cloud(); },
    place: () => screen === 'menu' && ['main', 'pick'].includes(M.at()) ? 'start' : screen === 'home' ? 'free' : 'busy',
    mark: v => { if (v === undefined) return fetchKey(MARK); try { localStorage.setItem(MARK, JSON.stringify(v)); } catch (e) { /* it is still remembered until the page closes */ } }
  });
  let M; const career = {
    cloud, show: () => show('menu'),
    copy: () => ({ text: RM.packCareer(S, savedRace(), new Date().toISOString()), file: RM.careerFile(S) }),
    peek: q => { const s = q.season; return { team: s.teams[s.team].name, season: yr(s.year, s), over: s.round >= s.rounds, race: Math.min(s.rounds, s.round + 1), races: s.rounds, lap: q.race ? +q.race.lap || 0 : 0, money: m1(Math.abs(s.money)), debt: s.money < -0.05 }; },
    put(q) {
      const old = [S, tracks, demo, cur, before]; gen++;
      try { S = upgrade(q.season); wake(); tracks = []; demo = cur = before = null; page = 'season'; home(); for (const p of ['factory', 'drivers', 'book', 'season']) turn(p); }      // every page is drawn once before the old career is let go
      catch (e) { [S, tracks, demo, cur, before] = old; if (S) { wake(); if (S.founded) { save(); page = 'season'; home(); turn(page); makeTracks(); } } show('menu'); return false; }
      store(KEY, S); store(RACE, q.race); store(LINES, null); makeTracks(); return true;
    },
    career() {
      if (!S || !S.founded) return null; const t = team(S.team), q = !over() && savedRace(), i = Math.min(S.rounds - 1, S.round), c = S.cal && S.cal[i];
      return { team: t.name, col: t.col, alt: t.alt, season: yr(), seasons: S.year, race: i + 1, races: S.rounds, over: over(), place: S.round ? rankOf(S.team) : 0, money: m1(Math.abs(S.money)), debt: S.money < -0.05, at: c ? c.n : '', lap: q ? q.lap : 0, laps: S.laps || RM.LAPS, grid: !!S.grid, fixed: S.grid ? S.laps || RM.LAPS : 0 };
    },
    carryOn() { page = 'season'; home(); if (tracks[0] && !demo) startDemo(); },
    begin() { if (S && S.founded) before = S; if (!S || S.founded) S = newSeason(); demo = cur = null; begin(); },
    wipe() { gen++; S = demo = cur = before = null; tracks = []; for (const k of [KEY, RACE, LINES]) store(k, null); cloud.wipe(); }
  };
  M = RM.menu(career);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cloud.flush(); else cloud.wake(); });
  $('toMenu').onclick = () => M.open(); $('ownTeam').onclick = () => M.open('new'); $('table').onclick = e => { if (e.target.closest('[data-help]')) M.open('help'); };
  $('fdBack').onclick = () => { if (before) { S = before; before = null; wake(); demo = null; makeTracks(); } M.open(); };
  addEventListener('resize', () => { if (screen === 'brief' && cur) { graphs(); bRadar(); } });
  // Opens on the start screen, except when a newer version of the page takes over from an open one.
  const boot = d => { const on = d && d.S && d.S.founded; S = on ? upgrade(d.S) : load(); if (on) begin(); else { M.open(); if (S && S.founded) { wake(); makeTracks(); M.redraw(); } } requestAnimationFrame(frame); cloud.start(); };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
