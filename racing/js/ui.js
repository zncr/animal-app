/* The season: home screen, factory, race weekend briefing and results. Drivers, crew, buildings, the
 * founding of a team and the record book are in office.js. */
(function () {
  'use strict';
  const RM = window.RM, $ = id => document.getElementById(id), LAPS = 15, ROUNDS = 8, KEY = 'pitwall-season-1', RACE = 'pitwall-race-1', LINES = 'pitwall-lines-1';
  const pace = RM.lapText, ty = RM.tyreButton, css = RM.css, m1 = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1) + 'm', pct = v => Math.round(v * 100) + '%', team = i => RM.TEAMS[i], sw = i => `<i class="sw" style="background:${team(i).col}"></i>`;
  RM.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let S, tracks = [], demo, cur = null, last = 0, acc = 0, screen = 'home', page = 'season', gen = 0, lastRace = null;

  const HELP = [['Pace', 'Harder driving uses more of the grip. Flat out wears tyres almost twice as fast and invites mistakes.'], ['Engine', 'Rich adds power and burns 14% more fuel. Lean stretches a stint.'], ['Battery', 'Charge costs a little speed and stores energy. Boost spends it, but only works within a second of a car in front, so it is for attacking and never for defending. Leave it on Boost and it waits for its chance.'], ['Racing', 'Attack takes more risks to pass. Defend covers the inside before corners, which costs time.'], ['Team', 'Hold places stops your drivers fighting each other. Swap lets the one behind through, and the one in front will not enjoy it.'], ['DRS', 'Opens by itself within a second of the car ahead, from lap 2, in marked zones on a dry track.'], ['Safety car', 'Bunches the field up and makes a pit stop cost about half as much. Nobody may pass until the line at the restart.'], ['Damage', 'A broken front wing costs downforce until it is changed, which takes 8.5 seconds. Penalties are served at the next stop, or added at the flag.'], ['Tyres', 'You start on the set that did your best qualifying lap, as worn as it is. Pushing cold tyres tears them, overheating blisters them, and a locked wheel leaves a flat spot that stays until you change them. Off the racing line, loose rubber sticks to them and grip is lower.'], ['Engineer', 'Warns you when to stop, wait or attack, and says how sure they are. They can be wrong, so accept or ignore each call.'], ['Radar', 'Shows real showers moving with the wind. The forecast gets surer as rain gets closer.'], ['Pit stops', 'Fuel goes in at 9 kg a second while tyres are changed, so a big fuel load means a longer stop.']];
  /* ---------- saved state ---------- */
  const store = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; /* private window or full: play on without saving */ } };
  const fetchKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const blank = () => ({ team: 9, round: 0, results: [], locked: false, dev: RM.freshDev(), money: RM.START_BUDGET, bank: RM.TEAMS.map(() => RM.START_BUDGET), news: [], fitted: [], tried: [], docked: [], rounds: ROUNDS, rules: 3, year: 1, past: RM.PAST, rep: 50, heads: [], goal: null, deal: null, grid: null, run: null, low: RM.TEAMS.map(() => 0), tally: RM.freshTally() });
  // A new game: ninety-nine seasons are run on paper, and the last team in the final one makes way for yours.
  function newSeason() {
    const seed = Math.floor(Math.random() * 1e9), r = RM.rng(seed ^ 0x3c3c), w = RM.makeWorld({ seed }), s = Object.assign(blank(), { seed, own: true, founded: false, W: w.W, teams: w.teams, P: w.P }); s.cal = RM.calendar(s.W, r, 1 + s.past, 3); RM.scout(s.P, r, everyone(s), 0);
    s.dev.forEach((F, i) => { if (i < 9) for (const q of RM.SITES) { const lv = Math.max(0, Math.min(3, Math.round((6 - i) * 0.25 + r.gauss() * 0.7))); if (lv) F.sites[q.key] = { lv, wait: 0 }; } }); return s;      // the leading teams already own a few buildings
  }
  const everyone = s => new Set(Object.keys(s.W.drv).concat(Object.values(s.P.people).map(d => d.name), s.W.champs.flatMap(c => [c[1], c[5], c[6]]))), yr = y => (y || S.year) + S.past;
  const save = () => store(KEY, S);
  const load = () => { const s = fetchKey(KEY); return s && Number.isFinite(s.seed) && Array.isArray(s.results) ? upgrade(s) : null; };
  // Seasons from before the factory had five races and simpler parts. They finish as they started, on the circuits they started with.
  // Games from before the record book get a history that leads up to the grid they already have.
  const upgrade = s => {
    if (!s.W && !s.round && !s.locked && (s.year || 1) === 1) return newSeason(); RM.setTeams(s.teams || RM.FIRST_TEAMS); const o = Object.assign(blank(), s);
    if (!s.W) { o.own = false; o.founded = true; o.team = s.team; o.teams = RM.FIRST_TEAMS.map(t => { const q = Object.assign({}, t, { since: 1 }); delete q.d; return q; }); o.P = s.P || RM.freshPeople(); RM.contracts(o.P); o.W = RM.makeWorld({ seed: s.seed, teams: RM.FIRST_TEAMS, P: o.P }).W; o.teams.forEach(t => { t.since = (o.W.tm[t.name] || [0, 0, 0, 1])[3]; }); (s.champs || []).forEach(c => { o.W.champs.push([c.year + o.past, c.driver, c.team, 0, '', '', '']); o.W.own.push([c.year + o.past, c.mine, c.own, '', '', '']); }); delete o.champs; o.cal = null; RM.scout(o.P, RM.rng(s.seed ^ 0x99), everyone(o), 0); o.heads = ['The record book is new: 99 earlier seasons, with the careers of everybody on the grid. Contracts, young drivers, pit crew practice and buildings are new too.'].concat(s.heads || []); }
    o.dev = RM.upgradeDev(o.dev); o.teams.forEach(t => { t.name = RM.cleanName(t.name) || 'Team'; }); if (!s.rounds) { o.rounds = s.round || s.locked ? 5 : ROUNDS; o.rules = o.year + 2; o.news = []; o.fitted = []; } return o; };
  const locked = () => S.locked || S.round > 0, over = () => S.round >= S.rounds, mine = () => S.dev[S.team], newRules = () => S.rules === S.year + 1;
  const savedRace = () => { const q = fetchKey(RACE); return q && q.seed === S.seed && q.round === S.round && q.f ? q : null; };
  const show = id => { screen = id; for (const s of ['home', 'found', 'brief', 'race', 'result']) $(s).hidden = s !== id; window.scrollTo(0, 0); };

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
      if (my !== gen) return; if (q === order.length) { if (!S.cal) { S.cal = tracks.map((t, k) => ({ n: t.name, s: t.seed, st: ST[k], th: TH[k], from: yr(), old: 1 })); save(); } if (screen === 'home') { develop(); if (page === 'book') O.book(); } return; }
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
  function story(i, t) { const C = circuitOf(i); if (!C || !C.w.length) return S.results[i] ? '' : '<span>New circuit</span>'; const w = C.w[C.w.length - 1]; return `<span>Lap record ${pace(RM.lapRecord(C.rec, t))}, ${C.rec.who}</span><span>Last won by ${w[1]}, season ${w[0]}</span>`; }
  function calendar() {
    $('cal').innerHTML = Array.from({ length: S.rounds }, (_, i) => {
      const t = tracks[i], res = S.results[i]; if (!t) return `<div class="trk"><svg viewBox="0 0 320 200"></svg><b>Race ${i + 1}</b><span>Laying out the circuit</span></div>`;
      const ours = res && res.order.map((id, p) => [id, p + 1]).filter(q => q[0] >> 1 === S.team).map(q => res.out.includes(q[0]) ? 'Out' : 'P' + q[1]).join(' and ');
      return `<div class="trk${i === S.round ? ' now' : ''}">${RM.mapSVG(t)}<b>${t.name}</b><span>${t.style.label}</span><span>${(t.L / 1000).toFixed(2)} km, ${t.corners.length} turns</span><span>${Math.round(t.climb)} m of hills</span><span>Lap about ${pace(t.lapTime)}</span>${story(i, t)}${ours ? `<em>Finished ${ours}</em>` : i === S.round ? '<em>Next race</em>' : ''}</div>`;
    }).join('');
    const q = !over() && savedRace(); $('go').disabled = !tracks[Math.min(S.rounds - 1, S.round)]; $('go').textContent = over() ? `Start season ${yr() + 1}` : q ? `Resume the race on lap ${q.lap}` : 'Go to race ' + (S.round + 1); $('again').hidden = !q;
  }
  function home() {
    RM.setTeams(S.teams); RM.fitParts(S.dev); RM.seat(S.P); show('home'); O.close(); const T = standings(), own = T.teams.findIndex(q => q.i === S.team) + 1, champ = T.drivers[0];
    $('heroText').textContent = over() ? `Season ${yr()} is over. ${team(S.team).name} finished P${own} in the teams' championship, and ${nameOf(champ.k)} is champion.` : S.round ? `Season ${yr()}. ${team(S.team).name} are P${own} in the teams' championship with ${S.rounds - S.round} ${S.round === S.rounds - 1 ? 'race' : 'races'} to go.` : S.year > 1 ? `Season ${yr()}. ${S.born ? 'New rules, new cars, new circuits. Nobody knows who has got it right.' : 'New circuits, and everyone starts from zero points.'}` : `Season ${yr()}, ${S.own ? `and the first for ${team(S.team).name}. Two cars, eight circuits, and nobody expects anything of you.` : `and your first with ${team(S.team).name}. Two cars and eight circuits.`}`;
    calendar(); develop(); offices(); turn(page);
  }
  function offices() { teams(); O.drivers(); O.works(); tables(); headlines(); $('purse').innerHTML = `<b>${m1(S.money)}</b> in the bank`; }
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
    if (!S.round) { $('table').innerHTML = `<p class="note">Points go to the top ten: ${RM.POINTS.join(', ')}. The tables fill in after race 1.</p><h2 class="gh">What your orders do</h2><dl class="help">${HELP.map(h => `<dt>${h[0]}</dt><dd>${h[1]}</dd>`).join('')}</dl>`; return; }
    const T = standings(), row = (me, i, a, b, p) => `<tr class="${me ? 'me' : ''}"><td>${i + 1}. ${a}${b}</td><td class="n">${p}</td></tr>`;
    $('table').innerHTML = `<div class="two"><table><thead><tr><th>Driver</th><th class="n">Points</th></tr></thead><tbody>${T.drivers.slice(0, 12).map((q, i) => row(q.team === S.team && !q.gone, i, sw(q.team), nameOf(q.k), q.p)).join('')}</tbody></table>
      <table><thead><tr><th>Team</th><th class="n">Points</th></tr></thead><tbody>${T.teams.map((q, i) => row(q.i === S.team, i, sw(q.i), team(q.i).name, q.p)).join('')}</tbody></table></div>`;
  }
  function headlines() {
    $('news').hidden = !S.heads.length; $('news').innerHTML = `<h2>News</h2><ul>${S.heads.map(h => `<li>${h}</li>`).join('')}</ul>`;
  }

  /* ---------- the factory ---------- */
  let sums = { car: null };                                    // what a full step of each part is worth at each circuit, worked out once per car
  const worthAt = (part, i) => { const me = RM.CARS[S.team]; if (sums.car !== me) sums = { car: me }; const k = part * 100 + i; if (sums[k] === undefined) sums[k] = RM.partWorth(tracks[i], me, part, 1); return sums[k]; };
  // Average over the races a new part could still run in, and where it is worth most.
  function worthLeft(part, from) { let a = 0, n = 0, top = -1; for (let i = from; i < S.rounds; i++) if (tracks[i]) { const w = worthAt(part, i); a += w; n++; if (top < 0 || w > worthAt(part, top)) top = i; } return n ? { mean: a / n, top, sure: worthAt(part, top) > a / n * 1.12 } : null; }
  const wages = () => [0, 1].reduce((a, k) => a + (S.P.people[S.P.seats[S.team * 2 + k]].wage || 0), 0) + 0.1 * (S.P.juniors || []).length;
  const secs = v => `${Math.abs(v).toFixed(2)} s a lap`, sized = q => `${RM.PARTS[q.part].name}, ${RM.SIZES[q.size].name.toLowerCase()}`, people = n => n === 1 ? '1 engineer' : n + ' engineers';
  const stepper = (what, id, n, more) => `<span class="step"><button data-eng="${id}" data-by="-1" aria-label="Fewer engineers on ${what}" ${n ? '' : 'disabled'}>&minus;</button><output>${n}</output><button data-eng="${id}" data-by="1" aria-label="More engineers on ${what}" ${more ? '' : 'disabled'}>+</button></span>`;
  function develop() {
    const el = $('devel'), t = tracks[S.round]; el.hidden = over(); if (el.hidden) return; if (!t) { el.innerHTML = ''; return; }
    const F = mine(), idle = RM.idle(F), last = S.round + 1, later = (F.nextEng * RM.NEXT_COST + RM.DRILLS[F.drill || 0].cost) * (S.rounds - S.round), week = RM.DRILLS[F.drill || 0].cost + F.nextEng * RM.NEXT_COST + RM.upkeep(F) + wages(), capOver = F.spent + later - RM.CAP, pen = RM.capPenalty(capOver);
    const laps = RM.CARS.map((c, i) => ({ c, i, t: RM.carLap(t, c) })).sort((a, b) => a.t - b.t), worst = laps[9].t - laps[0].t || 1;
    const job = j => { const n = RM.racesLeft(j), at = S.round + 1 + n; return `<li><div><h4>${sized(j)}</h4><p>${!j.eng ? 'Nobody is working on it.' : at > S.rounds ? 'Will not be ready this season.' : `Ready for race ${at}.`} ${pct(RM.oddsNow(F, j))} chance to work.</p></div><progress max="${j.need}" value="${j.got}" aria-label="Work done"></progress>${stepper(RM.PARTS[j.part].name, j.id, j.eng, idle > 0 && j.eng < RM.ON_JOB)}</li>`; };
    const part = q => { const c = RM.testCost(q, F), run = S.tried.some(x => x.id === q.id), can = !run && !q.busy && q.tests < RM.TESTS && S.round + 1 < S.rounds; return `<li><div><h4>${sized(q)}</h4><p>${q.busy ? `In testing. Back for race ${S.round + 2} with a ${pct(RM.testedOdds(q.odds))} chance to work.` : run ? `Run in practice for race ${last}. Choose new or old before qualifying.` : `Finished, with a ${pct(q.odds)} chance to work. Try it in practice for race ${last}.`}</p></div>${can ? `<button class="wide" data-test="${q.id}" ${c > S.money ? 'disabled' : ''}>Test it first: ${m1(c)}<small>${pct(RM.testedOdds(q.odds))} chance, but misses race ${last}</small></button>` : ''}</li>`; };
    const row = (q, k) => {
      const on = RM.working(F, k), w = worthLeft(k, S.round + 1), eng = Math.min(4, idle) || 4;
      const btn = z => { const size = RM.SIZES[z], c = RM.jobCost(k, z), n = Math.ceil(RM.jobWork(k, z) / eng), at = last + n, late = at > S.rounds, gain = RM.jobGain(F, k, z), s = w ? w.mean * gain : 0; return `<button data-part="${k}" data-size="${z}" ${late || !idle || c > S.money ? 'disabled' : ''}>${size.name}, ${m1(c)}<small>${late ? 'Too late this season' : `${pct(RM.jobOdds(F, k, z, eng))} chance, race ${at}`}</small><small>${late ? '' : F.spent + later + c > RM.CAP ? '<b class="warn">Breaks the cap</b>' : s >= 0.005 ? 'Worth ' + s.toFixed(2) + ' s a lap' : RM.partExtra(k, gain).split(', ')[0]}</small></button>`; };
      return `<div class="part"><div><h4>${q.name}</h4><p>${q.text}.${w && w.sure ? ` Best at race ${w.top + 1}.` : ''}</p></div>${on ? `<p class="doing">${F.jobs.includes(on) ? 'Being worked on' : 'Finished, see above'}</p>` : btn(0) + btn(1)}</div>`;
    };
    const rivals = ok => RM.TEAMS.map((q, i) => [q.name, S.news.filter(n => n.team === i && n.ok === ok).map(n => RM.PARTS[n.part].name.toLowerCase())]).filter(q => q[1].length).map(q => `${q[0]} (${q[1].join(', ')})`).join('; '), good = rivals(true), bad = rivals(false);
    const nextW = RM.nextWorth(t, RM.CARS[S.team], (F.next + F.nextEng * (S.rounds - S.round)) * (1 + 0.12 * RM.level(F, 'tunnel')), newRules());
    el.innerHTML = `<div class="dhead"><h2>Factory</h2><p><b>${m1(S.money)}</b> to spend on parts and drivers. <b>${idle}</b> of ${F.staff} engineers free. Each race costs you <b>${m1(week)}</b>${week - wages() > 0.01 ? `, of which ${m1(wages())} is wages` : ' in wages'}.</p></div>
      <div class="cap${capOver > 0 ? ' over' : ''}"><span>Cost cap: ${m1(F.spent)} of ${RM.CAP}m used</span><u><i style="width:${Math.min(100, F.spent / RM.CAP * 100)}%"></i></u>${pen ? `<p class="warn">${F.spent > RM.CAP && !later ? `You are ${m1(capOver)} over.` : `You are on course to finish ${m1(capOver)} over, counting next year's car and pit crew practice.`} At the end of the season ${pen.odds < 1 ? `there is a ${pct(pen.odds)} chance the auditors find it` : 'the auditors will find it'}: a fine of ${m1(pen.fine)}, ${pen.points ? pen.points + ' team points lost, ' : ''}and ${pen.staff} fewer ${pen.staff === 1 ? 'engineer' : 'engineers'} next season.</p>` : `<p class="note">Parts, tests, next year's car and the pit crew count towards it. Drivers and buildings do not.</p>`}</div>
      ${newRules() ? `<p class="rules"><b>New rules next season.</b> Almost nothing on this car will carry over, so next year's car matters more than usual.</p>` : ''}
      <div class="cols dcols"><div>
        <h3>Projects</h3><ul class="jobs">${F.shelf.map(part).join('')}${F.jobs.map(job).join('')}
          <li><div><h4>Next year's car</h4><p>${F.next || F.nextEng ? `On course to be worth ${secs(nextW)} next season.` : `Nobody has started on it.`} ${m1(RM.NEXT_COST)} an engineer each race.</p></div>${stepper("next year's car", 'next', F.nextEng, idle > 0)}</li></ul>
        <h3 class="gap">Your new parts</h3>${S.fitted.length ? `<ul class="log">${S.fitted.slice(-6).reverse().map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="note">None yet this season.</p>'}</div>
      <div><h3>Car pace at ${t.name}</h3><p class="note">Seconds a lap off the quickest car, before driver skill.</p><ol class="pacebars">${laps.map(q => `<li class="${q.i === S.team ? 'me' : ''}"><span>${q.c.name}</span><u><i style="width:${Math.max(1, (q.t - laps[0].t) / worst * 100)}%;background:${q.c.col}"></i></u><b>${q === laps[0] ? 'Best' : '+' + (q.t - laps[0].t).toFixed(2)}</b></li>`).join('')}</ol>
        <h3 class="gap">Rivals</h3><p class="note" aria-live="polite">${good ? 'New on the grid: ' + good + '.' : S.round ? 'Nobody else brought anything that works to the next race.' : 'They start work when you head to race 1.'}${bad ? ` Went back to the old part: ${bad}.` : ''}</p></div></div>
      <h3 class="gap">Start a new part</h3>${S.round + 1 >= S.rounds ? '<p class="note">It is too late to finish another part this season. Engineers can still work on next year\'s car.</p>' : `<p class="note">${idle ? `Starts with ${people(Math.min(4, idle))}. More of them finish it sooner and make it likelier to work. You see the chance now, and find out in practice.` : 'All your engineers are busy. Take some off a project to start another.'}</p><div class="parts">${RM.PARTS.map(row).join('')}</div>`}`;
  }
  $('devel').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const F = mine(), d = b.dataset; let again = '';
    if (d.part) { const k = +d.part, z = +d.size, c = RM.jobCost(k, z); if (c > S.money || !RM.idle(F) || RM.working(F, k)) return; const id = F.seq; S.money -= RM.startJob(F, k, z, Math.min(4, RM.idle(F))); again = `[data-eng="${id}"][data-by="1"]`; }
    else if (d.test) { const q = F.shelf.find(x => x.id === +d.test); if (!q || q.busy || S.tried.some(x => x.id === q.id) || RM.testCost(q, F) > S.money) return; S.money -= RM.testPart(F, q); }
    else if (d.eng) { const by = +d.by, j = F.jobs.find(x => x.id === +d.eng); if (by > 0 && !RM.idle(F)) return; if (d.eng === 'next') F.nextEng = Math.max(0, F.nextEng + by); else if (j) j.eng = Math.max(0, Math.min(RM.ON_JOB, j.eng + by)); again = `[data-eng="${d.eng}"][data-by="${d.by}"]`; }
    save(); develop(); $('purse').innerHTML = `<b>${m1(S.money)}</b> in the bank`; O.works(); const f = again && $('devel').querySelector(again); if (f && !f.disabled) f.focus({ preventScroll: true });
  };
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
    if (!S.locked) { S.locked = true; if (!S.round) { RM.fitParts(S.dev); RM.rivalsPlan(S.dev, S.bank, S.team, RM.rng(S.seed ^ 0x51ed), season()); } }
    RM.fitParts(S.dev); for (const k in S.P.people) S.P.people[k].rust = !!S.run && S.P.seats[S.team * 2 + S.run.seat] === k; RM.seat(S.P); const i = S.round, t = tracks[i], r = RM.rng(S.seed + i * 101 + 7), W = RM.makeWeather(r, LAPS, t.lapTime * 1.04), Q = RM.makeWeather(RM.rng(S.seed + i * 101 + 9), RM.QUALI / t.lapTime, t.lapTime);
    if (!S.deal || S.deal.round !== i) S.deal = { round: i, offers: RM.sponsorOffers(t, S.team, RM.rng(S.seed + i * 311 + 5)), pick: 0 }; save();
    cur = { t, W, Q, lines: [], setup: {}, wet0: W.rain(0) > 0.1 ? W.rain(0) * 0.9 : 0, grid: S.grid }; cur.plans = RM.planRace(t, LAPS, cur.wet0, RM.CARS[S.team].care, { carry: true }); if (then) return learn(then); show('brief');
    $('bName').textContent = `Race ${i + 1}: ${t.name}`;
    { const w = Math.min(760, $('bMap').clientWidth || 760); $('bMap').innerHTML = RM.mapSVG(t, { full: true, w, h: Math.round(w * 0.7), pad: w < 500 ? 24 : 34 }); } graphs();
    const stop = t.corners.slice().sort((a, b) => a.speed - b.speed)[0];
    $('bFacts').innerHTML = [['Length', (t.L / 1000).toFixed(2) + ' km'], ['Turns', t.corners.length], ['Race', LAPS + ' laps'], ['Top speed', Math.round(t.ref.top * 3.6) + ' km/h'], ['Slowest', `T${stop.no}, ${Math.round(stop.speed * 3.6)} km/h`], ['Pit stop costs', 'about ' + Math.round(t.pit.loss + 5) + ' s'], ['Hills', `${Math.round(t.climb)} m, up to ${Math.round(Math.max(...t.sl) * 100)}%`], ['Tyre wear', t.abrasion > 1.07 ? 'High' : t.abrasion < 0.95 ? 'Low' : 'Medium'], ['Air', W.air + ' °C']].map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('');
    const ch = Array.from({ length: LAPS }, (_, k) => W.chance(k * t.lapTime * 1.04)), hi = Math.max(...ch);
    { const C = circuitOf(i), w = C && C.w[C.w.length - 1], top = C && Object.entries(C.c).sort((a, b) => b[1] - a[1])[0]; $('bPast').textContent = w ? `Raced here since season ${C.from}. ${top[1] > 1 ? `${top[0]} won here most often, ${top[1]} times. ` : ''}The last winner was ${w[1]} for ${w[2]} in season ${w[0]}. Lap record: ${pace(RM.lapRecord(C.rec, t))} by ${C.rec.who}, season ${C.rec.y}.` : 'Nobody has raced here before.'; }
    $('bWx').innerHTML = ch.map((c, k) => `<div title="Lap ${k + 1}: ${Math.round(c * 100)}%"><i style="height:${Math.round(c * 52)}px"></i><span>${k + 1}</span></div>`).join('');
    $('bOut').textContent = RM.outlook(W, 0, t.lapTime * 1.04, LAPS * t.lapTime * 1.04); $('bWxN').textContent = hi < 0.03 ? 'Chance of rain on each lap: none.' : `Chance of rain on each lap, up to ${Math.round(hi * 100)}%.`;
    $('bQx').textContent = 'Qualifying: ' + RM.outlook(Q, 0, t.lapTime, RM.QUALI).replace(' before the finish', ' during the session').replace('to the finish', 'to the end');
    $('bWhen').value = 0; bRadar(); [0, 1].forEach(k => usePlan(S.team * 2 + k, cur.plans[Math.min(k, cur.plans.length - 1)])); deals(); stage(false); learn();
  }
  // Practice: each driver works out their own line, one per slice. Lines are kept, so coming back is quick.
  function learn(then) {
    const i = S.round, me = cur, t = cur.t, key = lineKey(i), kept = fetchKey(LINES), done = () => { me.ready = true; if (then) return then(); $('prac').querySelector('p').textContent = 'Every driver has worked out their own line.' + (S.run && S.P.people[S.run.key] ? ` ${S.P.people[S.run.key].name} drove in place of ${S.P.people[S.P.seats[S.team * 2 + S.run.seat]].name}, who starts the weekend a little rusty.` : ''); $('pracP').hidden = true; stage(true); };
    if (kept && kept.key === key) { me.lines = RM.unpackLines(t, kept.lines); return done(); }
    if (!early || early.t !== t) early = { t, lines: [] }; const A = early, all = practiceAll(t, S.seed + i, A); let n = 0; $('pracP').hidden = false; $('pracP').value = 0; $('pracT').textContent = 'Drivers are heading out.';
    const it = learning = (function* () { for (const id of all) { if (id !== undefined) { me.lines[id] = A.lines[id].line; n++; $('pracP').value = n; $('pracT').textContent = `${RM.entrants()[id].name} has found a line: ${pace(me.lines[id].time)}. ${20 - n} drivers still learning the circuit.`; } yield; } })();
    const stop = () => { if (learning === it) learning = null; }; slices(it, () => cur === me || stop(), () => { stop(); early = null; store(LINES, { key, lines: RM.packLines(me.lines) }); done(); });
  }
  function stage(ready) {                                      // before qualifying, or between it and the race
    const E = RM.entrants(), g = cur.grid; $('start').disabled = !ready; $('start').textContent = g ? 'Start race' : 'Go to qualifying'; $('bStart').hidden = !ready; if (g) lineUp(); setupCards(); $('bNoGrid').hidden = !!g;
    $('bGrid').innerHTML = g ? g.map((q, p) => `<li class="${E[q.id].team === S.team ? 'me' : ''}"><b>${p + 1}</b>${sw(E[q.id].team)}<span>${E[q.id].name}</span><span>${q.time ? pace(q.time) : 'No time'}</span></li>`).join('') : ''; $('prac').hidden = !!g && ready; newParts(); deals();
  }
  /* New parts are run in practice against the old ones. Until qualifying the choice can still change. */
  const ready = () => mine().shelf.filter(q => !q.busy);
  function newParts() {
    const el = $('bParts'), L = cur.grid ? [] : ready(), me = RM.CARS[S.team], was = RM.carLap(cur.t, me); el.hidden = !L.length; if (el.hidden) { el.innerHTML = ''; return; }
    el.innerHTML = `<h2>New parts to try</h2><ul class="jobs">${L.map(q => {
      const T = S.tried.find(x => x.id === q.id); if (!T) return `<li><div><h4>${sized(q)}</h4><p>${pct(q.odds)} chance to work.</p></div><button data-try="${q.id}">Run it in practice</button></li>`;
      const dt = Math.round(was * 100) / 100 - Math.round((was - RM.partWorth(cur.t, me, q.part, T.gain)) * 100) / 100, extra = RM.partExtra(q.part, T.gain), share = T.gain / RM.jobGain(mine(), q.part, q.size), keep = keeps(T);
      return `<li class="tried"><div><h4>${sized(q)}</h4><p><b class="${T.gain > 0 ? 'k-good' : 'warn'}">${share > 0.8 ? 'It works.' : share > 0 ? 'Weaker than hoped.' : 'Worse than the old one.'}</b> ${Math.abs(dt) >= 0.005 ? `${pace(was - dt)} with it, ${pace(was)} without: ${secs(dt)} ${dt > 0 ? 'faster' : 'slower'}` : 'No difference on the stopwatch'}${extra ? `, ${extra}` : ''}.</p></div><span class="seg two2"><button data-use="${q.id}" data-keep="1" aria-pressed="${keep}">Use the new one</button><button data-use="${q.id}" data-keep="0" aria-pressed="${!keep}">Use the old one</button></span></li>`;
    }).join('')}</ul>`;
  }
  const keeps = T => T.keep === undefined ? T.gain > 0 : T.keep;
  $('bParts').onclick = e => {
    const b = e.target.closest('button'); if (!b || cur.grid) return; const d = b.dataset;
    if (d.try) { const q = mine().shelf.find(x => x.id === +d.try); if (q && !S.tried.some(x => x.id === q.id)) S.tried.push({ id: q.id, gain: RM.tryPart(mine(), q, S.seed + S.team * 977) }); } else if (d.use) S.tried.find(x => x.id === +d.use).keep = d.keep === '1';
    save(); newParts(); const f = $('bParts').querySelector(d.try ? `[data-use="${d.try}"][aria-pressed=true]` : `[data-use="${d.use}"][data-keep="${d.keep}"]`); if (f) f.focus({ preventScroll: true });
  };
  // The cars leave for qualifying: what was chosen goes on, what was rejected goes back.
  function settle() {
    const F = mine(); for (const T of S.tried) { const q = F.shelf.find(x => x.id === T.id); if (!q) continue; const dt = RM.partWorth(cur.t, RM.CARS[S.team], q.part, T.gain), x = RM.partExtra(q.part, T.gain), what = Math.abs(dt) >= 0.005 ? `${secs(dt)} ${dt > 0 ? 'faster' : 'slower'} at race ${S.round + 1}` : x; if (keeps(T)) { RM.keepPart(F, q, T.gain); S.fitted.push(`${sized(q)}: ${what}.`); } else { RM.dropPart(F, q); S.fitted.push(`${sized(q)}: ${what}, so the old one stayed on.`); } }
    S.tried = []; RM.fitParts(S.dev); save();
  }
  function deals() { const D = S.deal, fixed = !!cur.grid; $('bDeals').innerHTML = D.offers.map((q, k) => `<button data-deal="${k}" aria-pressed="${D.pick === k}" ${fixed && D.pick !== k ? 'disabled' : ''}><span>${RM.targetText(q)}</span><b>${m1(q.pay)}</b></button>`).join(''); $('bDealN').textContent = fixed ? 'Agreed with your sponsor for this race.' : 'Pick one before qualifying. It pays only if you deliver.'; }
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
    $('bStartN').textContent = g ? (rain ? 'It is raining at the start, so everyone may choose any tyre. The fuel stays as it was in qualifying.' : 'You start on the tyres that did your best lap, with the fuel you qualified on.') : 'Choose before qualifying. You qualify with this fuel aboard and start the race with it. A light car is quicker in qualifying but has to stop sooner.' + (rain ? ' Rain is due at the start, so tyres should be free for everyone then.' : '');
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
  function qualify() {
    settle(); show('race'); P.open({ team: S.team, goal: null, race: new RM.Qualifying({ track: cur.t, lines: cur.lines, seed: S.seed * 5 + S.round, weather: cur.Q, playerTeam: S.team, raceLaps: LAPS, plan: cur.setup }), done: R => { cur.grid = S.grid = R.grid(); cur.start = null; save(); P.close(); show('brief'); graphs(); bRadar(); stage(true); } });
  }
  const raceOpts = () => { lineUp(); return ({ track: cur.t, lines: cur.lines, laps: LAPS, seed: S.seed * 3 + S.round, grid: cur.grid.map(g => g.id), weather: cur.W, playerTeam: S.team, start: cur.start }); };
  const enter = race => { show('race'); P.open({ team: S.team, goal: deal(), race, done: finish, save: R => store(RACE, { seed: S.seed, round: S.round, lap: R.leadLap(), f: RM.freeze(R) }) }); };
  function resume() { const q = savedRace(); $('go').disabled = true; $('go').textContent = 'Getting the cars back on track'; setTimeout(() => briefing(() => { enter(RM.thaw(raceOpts(), q.f)); }), 30); }

  /* ---------- results ---------- */
  function finish(R, tape) {
    const E = RM.expected(R.track), ours = R.order.filter(c => c.player), pts = c => c.state === 'out' ? 0 : RM.POINTS[c.pos - 1] || 0, who = S.P.seats.slice(), D = deal(), won = D && RM.targetMet(D, R);
    S.results[S.round] = { order: R.order.map(c => c.id), out: R.order.filter(c => c.state === 'out').map(c => c.id), who }; const T = standings().teams, rank = i => T.findIndex(q => q.i === i) + 1, got = RM.TEAMS.map((_, i) => R.cars.filter(c => c.team === i).reduce((a, c) => a + pts(c), 0));
    const pay = RM.income(got[S.team], rank(S.team)), extra = won ? D.pay : 0; S.money += pay + extra; S.bank = S.bank.map((b, i) => i === S.team ? 0 : b + RM.income(got[i], rank(i))); S.heads = RM.reflect(S.P, R, E, RM.rng(S.seed + S.round * 77 + 3), S.team);
    S.rep = Math.max(0, Math.min(100, S.rep + ours.reduce((a, c) => a + Math.max(-2, Math.min(3, (E[c.id] - (c.state === 'out' ? E[c.id] + 2 : c.pos)) * 0.5)), 0) * 0.6)); S.round++; S.grid = null; S.tried = [];
    who.forEach(k => { const d = S.P.people[k]; if (!d.since) d.since = yr(); }); RM.tally(S.tally, R, E, who, S.round); const book = S.cal ? RM.bookRace(S.W, R, who, S.P.people, yr(), S.cal[S.round - 1], S.team) : []; S.heads.unshift(...book.slice(0, 3)); S.deal = null; store(RACE, null);
    const F = mine(), had = F.shelf.map(q => q.id), wr = RM.rng(S.seed + S.round * 9001); const bills = { wages: wages(), crew: RM.drillCrew(F, RM.TEAMS[S.team]), run: RM.upkeep(F), next: RM.workRace(F) }, opened = RM.raiseSites(F), kids = RM.schoolRace(S.P, wr, RM.level(F, 'sim'), S.run && S.run.key); S.money -= bills.wages + bills.crew + bills.run + bills.next; S.bank = S.bank.map((b, i) => i === S.team ? 0 : Math.max(0, b - (S.P.people[S.P.seats[i * 2]].wage || 0) - (S.P.people[S.P.seats[i * 2 + 1]].wage || 0)));
    for (const n of opened) S.heads.unshift(`Your ${n.toLowerCase()} opens at level ${RM.level(F, RM.SITES.find(q => q.name === n).key)}.`); for (const q of kids) if (q.pos < 4) S.heads.push(`${q.d.name} ${q.pos === 1 ? 'wins' : `finishes P${q.pos} in`} the junior race.`); for (const k in S.P.people) S.P.people[k].rust = false; S.run = null; RM.seat(S.P);
    if (S.round === 5) for (const k of [0, 1]) { const d = S.P.people[S.P.seats[S.team * 2 + k]], keen = standings().teams.map(q => q.i).find((i, n) => i !== S.team && n + 1 <= RM.wants(d) && n + 1 < rank(S.team)); if (d.left === 1) S.heads.unshift(`${d.name}'s contract ends this season${keen === undefined ? '' : `, and ${team(keen).name} have been asking about them`}. Offer a new one before it does.`); }
    S.news = RM.rivalsWork(S.dev, S.bank, S.team, wr, season()); if (!over()) { RM.fitParts(S.dev); RM.rivalsPlan(S.dev, S.bank, S.team, wr, season()); }
    if (!over()) { const fresh = F.shelf.filter(q => !had.includes(q.id)).map(q => RM.PARTS[q.part].name.toLowerCase()); if (fresh.length) S.heads.unshift(`The factory has finished the ${fresh.join(' and the ')}. Test ${fresh.length > 1 ? 'them' : 'it'} further, or try ${fresh.length > 1 ? 'them' : 'it'} in practice at race ${S.round + 1}.`); }
    let end = ''; if (over()) end = seasonEnd(); S.heads.length = Math.min(12, S.heads.length); save();
    const f = R.fast && R.cars[R.fast.id], pens = R.cars.reduce((a, c) => a + c.pens.length, 0);
    $('fName').textContent = R.track.name + ': result'; $('fSum').textContent = `${R.order[0].name} wins. ${ours.map(c => c.state === 'out' ? `${c.name} did not finish` : `${c.name} came home P${c.pos}`).join(' and ')}, worth ${got[S.team]} ${got[S.team] === 1 ? 'point' : 'points'} and ${pay}m. There were ${R.passes} on-track passes and ${pens} ${pens === 1 ? 'penalty' : 'penalties'}, and ${f.name} set the fastest lap at ${pace(R.fast.t)}.${end}`;
    $('fDeal').textContent = D ? `Sponsor target: ${RM.targetText(D)}. ${won ? `Delivered, and they paid ${m1(extra)}.` : 'Missed, so no bonus.'}` : ''; $('fDeal').className = 'lead ' + (won ? 'k-good' : ''); $('fNews').textContent = S.heads.join(' '); $('fCost').textContent = `The race cost ${m1(bills.wages + bills.crew + bills.run + bills.next)}: ${[[bills.wages, 'wages'], [bills.crew, 'pit crew practice'], [bills.next, 'next year\'s car'], [bills.run, 'running your buildings']].filter(q => q[0] > 0.001).map(q => `${q[0].toFixed(2)}m for ${q[1]}`).join(', ')}. You have ${m1(S.money)}.`;
    $('fTab').innerHTML = `<thead><tr><th>Pos</th><th>Driver</th><th class="opt">Team</th><th class="opt n">Grid</th><th>Tyres</th><th class="n">Best lap</th><th class="n">Gap</th><th class="n opt">Penalty</th><th class="n">Pts</th></tr></thead><tbody>${R.order.map((c, i) => { const s = c.pens.reduce((a, p) => a + p.sec, 0); return `<tr class="${c.player ? 'me' : ''}"><td>${i + 1}</td><td>${sw(c.team)}${c.name}</td><td class="opt">${c.tm.name}</td><td class="opt n">${c.grid}</td><td style="white-space:nowrap">${c.stints.join('')}</td><td class="n">${pace(c.best)}</td><td class="n">${c.state === 'out' ? 'Out, lap ' + (c.outLap + 1) : i === 0 ? pace(c.finish - R.green) : c.laps < R.order[0].laps ? '+' + (R.order[0].laps - c.laps) + ' lap' : '+' + (c.finish - R.order[0].finish).toFixed(1)}</td><td class="n opt">${s ? s + ' s' : ''}</td><td class="n">${pts(c)}</td></tr>`; }).join('')}</tbody>`; $('fEng').textContent = RM.engineerRecord(R);
    const M = R.moments.filter(m => m.t - 7 >= tape.start).sort((a, b) => score(b, R) - score(a, R)).filter((m, i, A) => A.findIndex(q => q.text === m.text) === i).slice(0, 6).sort((a, b) => a.t - b.t); lastRace = { R, tape }; $('fReel').hidden = !M.length; $('fMoments').innerHTML = M.map(m => `<button data-t="${m.t}" data-a="${m.a}"><b>Lap ${m.lap}</b> ${m.text}</button>`).join(''); show('result');
  }
  const score = (m, R) => (m.kind === 'pass' ? 2 + (R.cars[m.a].player ? 2 : 0) : m.kind === 'contact' ? 3 : 2.5) + (m.b >= 0 && R.cars[m.b].player ? 1 : 0) + m.t / 1e4;
  $('fMoments').onclick = e => { const b = e.target.closest('button'); if (!b || !lastRace) return; show('race'); P.watch(b.dataset.t - 7, +b.dataset.t + 4, +b.dataset.a, b.textContent, () => show('result')); };

  /* ---------- end of a season ---------- */
  function seasonEnd() {
    const found = RM.audit(S.dev, RM.rng(S.seed ^ 0x2b1d)), lost = q => `fined ${m1(q.fine)}${q.points ? `, loses ${q.points} points` : ''} and starts next season with ${people(RM.ENGINEERS - q.staff)}`; S.docked = RM.TEAMS.map(() => 0);
    for (const q of found) { S.docked[q.team] = q.points; if (q.team === S.team) S.money -= q.fine; else S.bank[q.team] = Math.max(0, S.bank[q.team] - q.fine); }
    const books = found.map(q => `${team(q.team).name} broke the cost cap by ${m1(q.over)}: ${lost(q)}.`); if (mine().spent > RM.CAP && !found.some(q => q.team === S.team)) books.push(`You went ${m1(mine().spent - RM.CAP)} over the cost cap, and the auditors did not notice.`); S.heads.unshift(...books);
    const T = standings(), own = T.teams.findIndex(q => q.i === S.team) + 1, c = T.drivers[0], ok = S.goal && own <= S.goal.n; if (ok) S.money += S.goal.pay; S.rep = Math.max(0, Math.min(100, S.rep + (S.goal ? (S.goal.n + 1 - own) * 4 : 0) + (c.team === S.team ? 6 : 0) + (own === 1 ? 8 : 0)));
    const pts = Object.fromEntries(T.drivers.map(q => [q.k, q.p])), A = RM.awards(S.tally, pts, S.P.seats.filter(k => S.P.people[k].since === yr()), S.P), mineK = [0, 1].map(k => S.P.seats[S.team * 2 + k]), got = []; if (A.doty && mineK.includes(A.doty.key)) got.push('driver of the year'); if (A.rookie && mineK.includes(A.rookie.key)) got.push('best rookie'); if (A.crew && A.crew.team === S.team) got.push('fastest pit crew'); if (A.pass && A.pass.team === S.team) got.push('best overtake');
    RM.bookSeason(S.W, yr(), nameOf(c.k), team(c.team).name, c.p, team(T.teams[0].i).name, A, S.P.people); S.W.own.push([yr(), team(S.team).name, own, T.teams[own - 1].p, S.results.filter(q => q.order[0] >> 1 === S.team && !q.out.includes(q.order[0])).length, got.join(', ')]); S.money += got.length;
    S.heads.unshift(`Awards. ${[A.doty && `Driver of the year: ${A.doty.name}`, A.rookie && `Best rookie: ${A.rookie.name}`, A.crew && `Fastest pit crew: ${A.crew.name}, ${A.crew.avg.toFixed(1)} s for a short stop on average`, A.pass && `Best overtake: ${A.pass.text}, at ${A.pass.at}`].filter(Boolean).join('. ')}.${got.length ? ` You take ${got.length === 1 ? 'one of them, worth' : got.length + ', worth'} ${m1(got.length)}.` : ''}`);
    if (S.goal) S.heads.unshift(ok ? `Season target met: P${own}. The title sponsor pays ${S.goal.pay}m.` : `The title sponsor wanted P${S.goal.n} or better. You finished P${own}.`); return ` The season is over: ${nameOf(c.k)} is champion, and ${team(S.team).name} finish P${own}.`;
  }
  function nextSeason() {
    const st = standings().teams.map(q => q.i), r = RM.rng(S.seed ^ 0x7777); S.bank[S.team] = 0; const names = everyone(S), next = yr() + 1, titles = Object.fromEntries(Object.entries(S.W.drv).map(([n, q]) => [n, q[0]])), news = RM.winter(S.P, r, S.team, st, { year: next, names, sim: RM.level(mine(), 'sim'), titles }), born = newRules(), rules = born ? RM.nextRules(S.year + 1, r) : S.rules; RM.newCars(S.dev, born, r);
    news.unshift(born ? 'New rules: every team has built a new car, and the old order counts for little.' : 'The rules stay the same, so three quarters of last season\'s work is still on the car.');
    // a team that is last too often is sold, and comes back with a new name, new colours and some money behind it
    S.low = RM.TEAMS.map((_, i) => st.indexOf(i) > 7 ? (S.low[i] || 0) + 1 : 0); const weak = [st[9], st[8]].find(i => i !== S.team && S.low[i] > 1);
    if (weak !== undefined && r() < 0.35) { const was = S.teams[weak].name, F = S.dev[weak]; Object.assign(S.teams[weak], RM.freshTeam(r, S.teams, new Set(Object.keys(S.W.tm)), next)); RM.setTeams(S.teams); RM.fitParts(S.dev); for (const k of ['power', 'aero', 'grip']) F.fix[k] += (RM.CARS.reduce((a, c) => a + c[k], 0) / 10 - RM.CARS[weak][k]) * 0.6; S.low[weak] = 0; news.unshift(`${was} are sold. They race on as ${S.teams[weak].name}, with new money.`); }
    RM.scout(S.P, r, names, RM.level(mine(), 'sim')); const cal = RM.calendar(S.W, r, next, 4), back = cal.filter(c => RM.circuitRecord(S.W, c)).map(c => c.n); news.push(`${back.slice(0, -1).join(', ')} and ${back[back.length - 1]} are back on the calendar.`);
    Object.assign(S, { cal, tally: RM.freshTally(), run: null, seed: Math.floor(r() * 1e9), year: S.year + 1, round: 0, results: [], locked: false, rounds: ROUNDS, rules, born, docked: [], tried: [], money: S.money + 6, bank: S.bank.map(b => Math.min(20, b) + 8), news: [], fitted: [], goal: null, deal: null, grid: null, heads: news.slice(0, 12) }); save(); demo = null; cur = null; tracks = []; home(); makeTracks(); page = 'season'; turn(page);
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
  $('back').onclick = () => { cur = null; home(); }; $('start').onclick = () => cur.grid ? enter(new RM.Race(raceOpts())) : qualify(); $('next').onclick = () => { P.close(); lastRace = null; cur = null; home(); startDemo(); };
  $('teams').onclick = e => {
    const b = e.target.closest('button'); if (!b || locked() || +b.dataset.team === S.team) return; const to = +b.dataset.team; S.bank[S.team] = S.money; S.money = S.bank[to];
    S.team = to; S.fitted = []; S.tried = []; S.goal = null; if (tracks[0]) setGoal(); save(); home();
  };
  const app = { get S() { return S; }, tracks: () => tracks, standings, nameOf, over, save, redraw: () => { develop(); offices(); calendar(); if (page === 'book') O.book(); }, dropRace: () => store(RACE, null), start: () => { home(); setGoal(); offices(); if (tracks[0]) startDemo(); },
    pull: () => Math.max(1, rankOf(S.team) - Math.max(0, Math.round((S.rep - 50) / 15))) };      // a good name counts for a few places when drivers decide
  const O = RM.office(app), begin = () => { RM.setTeams(S.teams); RM.fitParts(S.dev); RM.seat(S.P); page = 'season'; if (S.founded) home(); else { show('found'); O.found(); } makeTracks(); };
  const restart = () => { S = newSeason(); store(RACE, null); save(); $('freshAsk').hidden = true; $('fresh').hidden = false; demo = null; tracks = []; begin(); };
  $('fresh').onclick = () => { $('fresh').hidden = true; $('freshAsk').hidden = false; }; $('ownTeam').onclick = () => { $('fresh').onclick(); $('freshYes').scrollIntoView({ block: 'center' }); $('freshYes').focus({ preventScroll: true }); }; $('freshYes').onclick = restart; $('freshNo').onclick = () => { $('freshAsk').hidden = true; $('fresh').hidden = false; };
  addEventListener('resize', () => { if (screen === 'brief' && cur) { graphs(); bRadar(); } });
  const boot = d => { S = (d && d.S && upgrade(d.S)) || load() || newSeason(); begin(); requestAnimationFrame(frame); };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
