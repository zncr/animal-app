/* The season: home screen, car development, drivers, race weekend briefing and results. */
(function () {
  'use strict';
  const RM = window.RM, $ = id => document.getElementById(id), LAPS = 15, ROUNDS = 5, KEY = 'pitwall-season-1', RACE = 'pitwall-race-1', LINES = 'pitwall-lines-1';
  const pace = RM.lapText, ty = RM.tyreButton, css = RM.css, m1 = v => v.toFixed(1) + 'm', team = i => RM.TEAMS[i], sw = i => `<i class="sw" style="background:${team(i).col}"></i>`;
  RM.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let S, tracks = [], demo, cur = null, last = 0, acc = 0, screen = 'home', gen = 0, hiring = -1, lastRace = null;

  const HELP = [['Pace', 'Harder driving uses more of the grip. Flat out wears tyres almost twice as fast and invites mistakes.'], ['Engine', 'Rich adds power and burns 14% more fuel. Lean stretches a stint.'], ['Battery', 'Charge costs a little speed and stores energy. Boost spends it, best used to pass or to hold someone off.'], ['Racing', 'Attack takes more risks to pass. Defend covers the inside before corners, which costs time.'], ['Team', 'Hold places stops your drivers fighting each other. Swap lets the one behind through, and the one in front will not enjoy it.'], ['DRS', 'Opens by itself within a second of the car ahead, from lap 2, in marked zones on a dry track.'], ['Safety car', 'Bunches the field up and makes a pit stop cost about half as much. Nobody may pass until the line at the restart.'], ['Damage', 'A broken front wing costs downforce until it is changed, which takes 8.5 seconds. Penalties are served at the next stop, or added at the flag.'], ['Radar', 'Shows real showers moving with the wind. The forecast gets surer as rain gets closer.'], ['Pit stops', 'Fuel goes in at 9 kg a second while tyres are changed, so a big fuel load means a longer stop.']];
  /* ---------- saved state ---------- */
  const store = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; /* private window or full: play on without saving */ } };
  const fetchKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const newSeason = () => ({ seed: Math.floor(Math.random() * 1e9), team: 3, round: 0, results: [], locked: false, dev: RM.freshDev(), money: RM.START_BUDGET, bank: RM.TEAMS.map(() => RM.START_BUDGET), news: [], fitted: [], year: 1, P: RM.freshPeople(), rep: 50, champs: [], heads: [], goal: null, deal: null, grid: null });
  const save = () => store(KEY, S);
  const load = () => { const s = fetchKey(KEY); return s && Number.isFinite(s.seed) && Array.isArray(s.results) ? Object.assign(newSeason(), s) : null; };
  const locked = () => S.locked || S.round > 0, over = () => S.round >= ROUNDS;
  const savedRace = () => { const q = fetchKey(RACE); return q && q.seed === S.seed && q.round === S.round && q.f ? q : null; };
  const show = id => { screen = id; for (const s of ['home', 'brief', 'race', 'result']) $(s).hidden = s !== id; window.scrollTo(0, 0); };

  /* ---------- standings ---------- */
  function standings() {
    const D = {}, T = RM.TEAMS.map((_, i) => ({ i, p: 0, best: 99 })); S.P.seats.forEach((k, i) => { D[k] = { k, team: i >> 1, p: 0 }; });
    S.results.forEach(r => r.order.forEach((id, i) => { const k = r.who ? r.who[id] : S.P.seats[id], out = r.out.includes(id), q = D[k] || (D[k] = { k, team: id >> 1, p: 0, gone: true }); if (!out) { q.p += RM.POINTS[i] || 0; T[id >> 1].p += RM.POINTS[i] || 0; T[id >> 1].best = Math.min(T[id >> 1].best, i); } }));
    return { drivers: Object.values(D).sort((a, b) => b.p - a.p), teams: T.sort((a, b) => b.p - a.p || a.best - b.best) };
  }
  // Where the team stands: by points once there are some, by car speed before that.
  const rankOf = i => { if (S.round) return standings().teams.findIndex(q => q.i === i) + 1; return tracks[0] ? RM.paceRank(tracks[0])[i] : i + 1; };
  const nameOf = k => (S.P.people[k] || { name: k }).name;

  function makeTracks(done) {                                  // one circuit per frame so the page stays alive
    const my = ++gen; tracks = []; const r = RM.rng(S.seed), mix = () => { const a = [0, 1, 2, 3, 4]; for (let i = 4; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const st = mix(), th = mix(), themes = ['parkland', 'desert', 'coast', 'autumn', 'highland'];
    const next = i => { if (my !== gen) return; if (i === 5) return done && done(); tracks[i] = RM.makeTrack((S.seed + i * 7919) >>> 0, { style: st[i], theme: themes[th[i]] }); calendar(); if (i === 0) { setGoal(); if (screen === 'home') { offices(); startDemo(); } } if (i === S.round && screen === 'home') develop(); setTimeout(next, 20, i + 1); };
    calendar(); setTimeout(next, 30, 0);
  }
  function setGoal() { if (S.goal || S.round) return; const n = Math.max(1, RM.paceRank(tracks[0])[S.team] - 1); S.goal = { n, pay: 8 + n }; save(); }

  /* ---------- home ---------- */
  function calendar() {
    $('cal').innerHTML = [0, 1, 2, 3, 4].map(i => {
      const t = tracks[i], res = S.results[i]; if (!t) return `<div class="trk"><svg viewBox="0 0 320 200"></svg><b>Race ${i + 1}</b><span>Laying out the circuit</span></div>`;
      const mine = res && res.order.map((id, p) => [id, p + 1]).filter(q => q[0] >> 1 === S.team).map(q => res.out.includes(q[0]) ? 'Out' : 'P' + q[1]).join(' and ');
      return `<div class="trk${i === S.round ? ' now' : ''}">${RM.mapSVG(t)}<b>${t.name}</b><span>${t.style.label}</span><span>${(t.L / 1000).toFixed(2)} km, ${t.corners.length} turns</span><span>${Math.round(t.climb)} m of hills</span><span>Lap about ${pace(t.lapTime)}</span>${mine ? `<em>Finished ${mine}</em>` : i === S.round ? '<em>Next race</em>' : ''}</div>`;
    }).join('');
    const q = !over() && savedRace(); $('go').disabled = !tracks[Math.min(4, S.round)]; $('go').textContent = over() ? `Start season ${S.year + 1}` : q ? `Resume the race on lap ${q.lap}` : 'Go to race ' + (S.round + 1); $('again').hidden = !q;
  }
  function home() {
    RM.fitParts(S.dev); RM.seat(S.P); show('home'); hiring = -1; const T = standings(), own = T.teams.findIndex(q => q.i === S.team) + 1, champ = T.drivers[0];
    $('heroText').textContent = over() ? `Season ${S.year} is over. ${team(S.team).name} finished P${own} in the teams' championship, and ${nameOf(champ.k)} is champion.` : S.round ? `Season ${S.year}. ${team(S.team).name} are P${own} in the teams' championship with ${ROUNDS - S.round} ${S.round === ROUNDS - 1 ? 'race' : 'races'} to go.` : S.year > 1 ? `Season ${S.year}. New rules, new circuits, and everyone starts from zero.` : 'Two cars, five circuits nobody has raced before. You make the calls and your drivers do the rest.';
    calendar(); develop(); offices();
  }
  function offices() { teams(); drivers(); tables(); headlines(); }
  function teams() {
    const free = !locked() && S.year === 1, move = !locked() && S.year > 1 && tracks[0], rank = move ? RM.paceRank(tracks[0]) : [];
    const card = (t, i, no) => `<button data-team="${i}" aria-pressed="${i === S.team}" ${no ? 'disabled' : ''}><canvas width="192" height="78" data-c="${i}"></canvas><span>${t.name}<small>${no || [0, 1].map(k => S.P.people[S.P.seats[i * 2 + k]].name).join(', ')}</small></span></button>`;
    $('teams').innerHTML = free || move ? RM.TEAMS.map((t, i) => card(t, i, move && i !== S.team && S.rep < RM.wantsManager(rank[i]) ? 'Wants a manager with better results' : '')).join('') : card(team(S.team), S.team, '');
    $('teamNote').textContent = free ? 'Pick before the first race. Top teams have faster cars; the lower ones are a harder job.' : move ? `Your reputation is ${Math.round(S.rep)} out of 100. You can stay, or move to any team that will have you, until the first race.` : `You are signed with this team until the season ends. Your reputation is ${Math.round(S.rep)} out of 100.`;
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
    const past = S.champs.map(c => `Season ${c.year}: ${c.driver} was champion for ${c.team}, and you finished P${c.own} with ${c.mine}.`); $('news').hidden = !S.heads.length && !past.length;
    $('news').innerHTML = `<h2>News</h2><ul>${S.heads.map(h => `<li>${h}</li>`).join('')}${past.reverse().map(h => `<li class="note">${h}</li>`).join('')}</ul>`;
  }

  /* ---------- drivers and the transfer market ---------- */
  const bar = (v, lo, hi) => `<u class="bar1"><i style="width:${Math.round(Math.max(4, Math.min(100, (v - lo) / (hi - lo) * 100)))}%"></i></u>`;
  function drivers() {
    const D = standings().drivers;
    $('squad').innerHTML = [0, 1].map(k => { const key = S.P.seats[S.team * 2 + k], d = S.P.people[key], p = D.find(q => q.k === key); return `<div class="box"><header><h3>${d.name}</h3><span class="note">Age ${d.age}${S.round ? `, ${p.p} ${p.p === 1 ? 'point' : 'points'}` : ''}</span></header>
      <dl class="traits"><dt>Speed</dt><dd>${bar(d.skill, 0.65, 1)}<b>${Math.round(d.skill * 100)}</b></dd><dt>Consistency</dt><dd>${bar(d.steady, 0.65, 1)}<b>${Math.round(d.steady * 100)}</b></dd><dt>Form</dt><dd>${RM.formWord(d.form)}</dd><dt>Morale</dt><dd>${RM.moraleWord(d.morale)}</dd>${d.rival && d.heat >= 1 ? `<dt>Rival</dt><dd>${nameOf(d.rival)}</dd>` : ''}</dl>
      <button data-hire="${k}" aria-expanded="${hiring === k}" ${over() ? 'disabled' : ''}>${hiring === k ? 'Close the list' : 'Look for a replacement'}</button></div>`; }).join('');
    const el = $('market'); el.hidden = hiring < 0; if (hiring < 0) { el.innerHTML = ''; return; }
    const old = S.P.people[S.P.seats[S.team * 2 + hiring]], list = RM.market(S.P, S.team, rankOf(S.team));
    el.innerHTML = `<p class="note">Who could replace ${old.name}? You have ${m1(S.money)}. Free drivers cost less than those under contract elsewhere.</p><div class="scroll tall"><table><thead><tr><th>Driver</th><th class="opt">Now at</th><th class="n opt">Age</th><th class="n">Speed</th><th class="n opt">Consistency</th><th class="opt">Form</th><th class="n">Fee</th><th></th></tr></thead><tbody>${list.map(q => `<tr><td>${q.team === null ? '' : sw(q.team)}${q.d.name}</td><td class="opt">${q.team === null ? 'Free' : team(q.team).name}</td><td class="n opt">${q.d.age}</td><td class="n">${Math.round(q.d.skill * 100)}</td><td class="n opt">${Math.round(q.d.steady * 100)}</td><td class="opt">${RM.formWord(q.d.form)}</td><td class="n">${m1(q.fee)}</td><td class="n">${q.no ? `<span class="note">${q.no}</span>` : `<button data-sign="${q.key}" ${q.fee > S.money ? 'disabled' : ''}>Sign</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  }
  $('drivers').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.hire) { hiring = hiring === +b.dataset.hire ? -1 : +b.dataset.hire; return drivers(); } if (!b.dataset.sign) return;
    const q = RM.market(S.P, S.team, rankOf(S.team)).find(x => x.key === b.dataset.sign); if (!q || q.no || q.fee > S.money) return; const seat = S.team * 2 + hiring, old = S.P.people[S.P.seats[seat]].name, moved = RM.sign(S.P, seat, q.key);
    S.money -= q.fee; S.heads.unshift(`${q.d.name} signs for ${team(S.team).name}, replacing ${old}${moved ? `. ${S.P.people[moved].name} takes the empty seat at ${team(q.team).name}` : ''}.`); S.heads.length = Math.min(8, S.heads.length); S.grid = null; store(RACE, null); hiring = -1; save(); develop(); offices(); calendar();
  };

  /* ---------- development ---------- */
  function develop() {
    const el = $('devel'), t = tracks[S.round]; el.hidden = over(); if (el.hidden) return; if (!t) { el.innerHTML = ''; return; }
    const me = RM.CARS[S.team], D = S.dev[S.team], laps = RM.CARS.map((c, i) => ({ c, i, t: RM.carLap(t, c) })).sort((a, b) => a.t - b.t), worst = laps[9].t - laps[0].t || 1;
    const news = S.news.length ? 'New on the grid: ' + RM.TEAMS.map((q, i) => [q.name, S.news.filter(n => n.team === i).map(n => RM.PARTS[n.part].name.toLowerCase())]).filter(q => q[1].length).map(q => `${q[0]} (${q[1].join(', ')})`).join('; ') + '.' : 'Rivals will fit their first parts when you head to race 1.';
    el.innerHTML = `<div class="dhead"><h2>Car development</h2><p><b>${m1(S.money)}</b> to spend on parts and drivers. Results and sponsors bring in more, and so does being a smaller team.</p></div>
      <div class="cols dcols"><div class="parts">${RM.PARTS.map((q, k) => { const L = D.level[k], cost = RM.partCost(k, L), max = L >= RM.MAX_LEVEL; return `<div class="part"><div><h3>${q.name}</h3><p>${q.text}</p></div><span class="pips" role="img" aria-label="Level ${L} of ${RM.MAX_LEVEL}">${Array.from({ length: RM.MAX_LEVEL }, (_, i) => `<i class="${i < L ? 'f' : ''}"></i>`).join('')}</span><span class="worth">${max ? 'Fully developed' : 'About ' + RM.partWorth(t, me, k)}</span><button data-part="${k}" ${max || cost > S.money ? 'disabled' : ''}>${max ? 'Done' : 'Fit for ' + cost + 'm'}</button></div>`; }).join('')}</div>
      <div><h3>Car pace at ${t.name}</h3><p class="note">Seconds a lap off the quickest car, before driver skill.</p><ol class="pacebars">${laps.map(q => `<li class="${q.i === S.team ? 'me' : ''}"><span>${q.c.name}</span><u><i style="width:${Math.max(1, (q.t - laps[0].t) / worst * 100)}%;background:${q.c.col}"></i></u><b>${q === laps[0] ? 'Best' : '+' + (q.t - laps[0].t).toFixed(2)}</b></li>`).join('')}</ol>
      <p class="note" aria-live="polite">${S.fitted.length ? 'Your latest part: ' + S.fitted[S.fitted.length - 1] : news}</p>${S.fitted.length && S.news.length ? `<p class="note">${news}</p>` : ''}</div></div>`;
  }
  $('devel').onclick = e => {
    const b = e.target.closest('[data-part]'); if (!b) return; const k = +b.dataset.part, t = tracks[S.round], was = RM.CARS[S.team], cost = RM.partCost(k, S.dev[S.team].level[k]); if (cost > S.money) return;
    const n = S.dev[S.team].level.reduce((a, q) => a + q, 0), got = RM.fitPart(S.dev, S.team, k, RM.rng(S.seed + S.team * 131 + n * 7717 + k * 53)), q = got / RM.PARTS[k].step;
    S.money -= cost; S.fitted.push(`${RM.PARTS[k].name.toLowerCase()}, worth ${RM.partWorth(t, was, k, got)}. ${q > 1.1 ? 'Better than the factory expected.' : q < 0.9 ? 'Less than the factory hoped.' : 'Right on target.'}`);
    RM.fitParts(S.dev); save(); develop(); const again = $('devel').querySelector(`[data-part="${k}"]`); if (again && !again.disabled) again.focus();
  };
  function startDemo() {                                       // a real race, run by the AI, behind the title
    const t = tracks[Math.min(4, S.round)] || tracks[0]; if (!t) return;
    const r = RM.rng(S.seed), E = RM.entrants(), lines = E.map(() => t.line);
    demo = new RM.Race({ track: t, lines, laps: 40, seed: S.seed, grid: E.map(e => e.id).sort(() => r() - 0.5), weather: { rain: () => 0, chance: () => 0 }, playerTeam: -1, start: Object.fromEntries(E.map(e => [e.id, { tyre: 'M', fuelLaps: 9 }])) });
    for (let i = 0; i < 620; i++) demo.step();
    demoView.set(demo); demoView.zoom = innerWidth < 700 ? 6 : 9; demoView.showPlan = false;
  }
  const demoView = new RM.View($('demo'));

  /* ---------- race weekend ---------- */
  const lineKey = i => [S.seed, i, S.P.seats.join(), S.dev.map(d => d.level.join('')).join()].join('|');
  function briefing(then) {
    if (!S.locked) { S.locked = true; if (!S.round) S.news = RM.rivalsDevelop(S.dev, S.bank, S.team, RM.rng(S.seed ^ 0x51ed)); }
    RM.fitParts(S.dev); RM.seat(S.P); const i = S.round, t = tracks[i], r = RM.rng(S.seed + i * 101 + 7), W = RM.makeWeather(r, LAPS, t.lapTime * 1.04), Q = RM.makeWeather(RM.rng(S.seed + i * 101 + 9), RM.QUALI / t.lapTime, t.lapTime);
    if (!S.deal || S.deal.round !== i) S.deal = { round: i, offers: RM.sponsorOffers(t, S.team, RM.rng(S.seed + i * 311 + 5)), pick: 0 }; save();
    cur = { t, W, Q, lines: [], setup: {}, plans: RM.planRace(t, LAPS, W.rain(0) > 0.1 ? W.rain(0) * 0.9 : 0, RM.CARS[S.team].care), grid: S.grid }; if (then) return learn(then); show('brief');
    $('bName').textContent = `Race ${i + 1}: ${t.name}`;
    { const w = Math.min(760, $('bMap').clientWidth || 760); $('bMap').innerHTML = RM.mapSVG(t, { full: true, w, h: Math.round(w * 0.7), pad: w < 500 ? 24 : 34 }); } graphs();
    const stop = t.corners.slice().sort((a, b) => a.speed - b.speed)[0];
    $('bFacts').innerHTML = [['Length', (t.L / 1000).toFixed(2) + ' km'], ['Turns', t.corners.length], ['Race', LAPS + ' laps'], ['Top speed', Math.round(t.ref.top * 3.6) + ' km/h'], ['Slowest', `T${stop.no}, ${Math.round(stop.speed * 3.6)} km/h`], ['Pit stop costs', 'about ' + Math.round(t.pit.loss + 5) + ' s'], ['Hills', `${Math.round(t.climb)} m, up to ${Math.round(Math.max(...t.sl) * 100)}%`], ['Tyre wear', t.abrasion > 1.07 ? 'High' : t.abrasion < 0.95 ? 'Low' : 'Medium'], ['Air', W.air + ' °C']].map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('');
    const ch = Array.from({ length: LAPS }, (_, k) => W.chance(k * t.lapTime * 1.04)), hi = Math.max(...ch);
    $('bWx').innerHTML = ch.map((c, k) => `<div title="Lap ${k + 1}: ${Math.round(c * 100)}%"><i style="height:${Math.round(c * 52)}px"></i><span>${k + 1}</span></div>`).join('');
    $('bOut').textContent = RM.outlook(W, 0, t.lapTime * 1.04, LAPS * t.lapTime * 1.04); $('bWxN').textContent = hi < 0.03 ? 'Chance of rain on each lap: none.' : `Chance of rain on each lap, up to ${Math.round(hi * 100)}%.`;
    $('bQx').textContent = 'Qualifying: ' + RM.outlook(Q, 0, t.lapTime, RM.QUALI).replace(' before the finish', ' during the session').replace('to the finish', 'to the end');
    $('bWhen').value = 0; bRadar(); [0, 1].forEach(k => usePlan(S.team * 2 + k, cur.plans[Math.min(k, cur.plans.length - 1)])); setupCards(); deals(); stage(false); learn();
  }
  // Practice: each driver works out their own line, one per slice. Lines are kept, so coming back is quick.
  function learn(then) {
    const i = S.round, me = cur, t = cur.t, key = lineKey(i), kept = fetchKey(LINES), done = () => { me.ready = true; if (then) return then(); $('prac').querySelector('p').textContent = 'Every driver has worked out their own line.'; $('pracP').hidden = true; stage(true); };
    if (kept && kept.key === key) { me.lines = RM.unpackLines(t, kept.lines); return done(); }
    const it = RM.practiceSession(t, S.seed + i); let n = 0; $('pracP').hidden = false; $('pracP').value = 0; $('pracT').textContent = 'Drivers are heading out.';
    const tick = () => { if (cur !== me) return; const q = it.next(); if (q.done) { store(LINES, { key, lines: RM.packLines(me.lines) }); return done(); } me.lines[q.value.id] = q.value.line; n++; $('pracP').value = n; $('pracT').textContent = `${RM.entrants()[q.value.id].name} has found a line: ${pace(q.value.line.time)}. ${20 - n} drivers still learning the circuit.`; setTimeout(tick, 12); }; setTimeout(tick, 50);
  }
  function stage(ready) {                                      // before qualifying, or between it and the race
    const E = RM.entrants(), g = cur.grid; $('start').disabled = !ready; $('start').textContent = g ? 'Start race' : 'Go to qualifying'; $('bStart').hidden = !g; $('bNoGrid').hidden = !!g;
    $('bGrid').innerHTML = g ? g.map((q, p) => `<li class="${E[q.id].team === S.team ? 'me' : ''}"><b>${p + 1}</b>${sw(E[q.id].team)}<span>${E[q.id].name}</span><span>${q.time ? pace(q.time) : 'No time'}</span></li>`).join('') : ''; $('prac').hidden = !!g && ready; deals();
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
  const usePlan = (id, p) => { cur.setup[id] = { tyre: p.stints[0].tyre, fuelLaps: Math.min(Math.floor(RM.maxFuelLaps(cur.t)), p.stints[0].laps + 0.5), plan: p }; };
  const stints = p => `<span class="stints">${p.stints.map(s => `<i style="flex:${s.laps};background:${RM.TYRES[s.tyre].col}">${s.laps}</i>`).join('')}</span>`;
  function setupCards() {
    const max = RM.maxFuelLaps(cur.t), E = RM.entrants();
    $('bCars').innerHTML = [0, 1].map(k => {
      const id = S.team * 2 + k, s = cur.setup[id]; return `<div class="box" data-id="${id}"><header><h3>${E[id].name}</h3><span class="note">Start on ${RM.TYRES[s.tyre].name.toLowerCase()}s</span></header>
      <div class="plans">${cur.plans.map((p, i) => `<button data-plan="${i}" aria-pressed="${s.plan === p}">${p.stops === 1 ? '1 stop' : p.stops + ' stops'} ${stints(p)}<span>${i ? '+' + (p.cost - cur.plans[0].cost).toFixed(1) + ' s' : 'Fastest'}</span></button>`).join('')}</div>
      <div class="row">${['S', 'M', 'H', 'I', 'W'].map(q => ty(q, `data-ty="${q}"`, s.tyre === q)).join('')}<span class="step"><button data-f="-1" aria-label="Less fuel">&minus;</button><output>${s.fuelLaps.toFixed(1)} laps</output><button data-f="1" aria-label="More fuel" ${s.fuelLaps >= max ? 'disabled' : ''}>+</button></span></div></div>`; }).join('');
  }
  $('bCars').onclick = e => { const b = e.target.closest('button'); if (!b) return; const id = +b.closest('.box').dataset.id, s = cur.setup[id]; if (b.dataset.plan) usePlan(id, cur.plans[b.dataset.plan]); else if (b.dataset.ty) { s.tyre = b.dataset.ty; s.plan = null; } else if (b.dataset.f) { s.fuelLaps = Math.max(2, Math.min(RM.maxFuelLaps(cur.t), s.fuelLaps + +b.dataset.f)); s.plan = null; } setupCards(); };

  const P = RM.pitwall, deal = () => S.deal && S.deal.offers[S.deal.pick];
  function qualify() {
    show('race'); P.open({ team: S.team, goal: null, race: new RM.Qualifying({ track: cur.t, lines: cur.lines, seed: S.seed * 5 + S.round, weather: cur.Q, playerTeam: S.team }), done: R => { cur.grid = S.grid = R.grid(); save(); P.close(); show('brief'); graphs(); bRadar(); stage(true); } });
  }
  const raceOpts = setup => ({ track: cur.t, lines: cur.lines, laps: LAPS, seed: S.seed * 3 + S.round, grid: cur.grid.map(g => g.id), weather: cur.W, playerTeam: S.team, start: setup });
  const enter = race => { show('race'); P.open({ team: S.team, goal: deal(), race, done: finish, save: R => store(RACE, { seed: S.seed, round: S.round, lap: R.leadLap(), setup: cur.setup, f: RM.freeze(R) }) }); };
  function resume() { const q = savedRace(); $('go').disabled = true; $('go').textContent = 'Getting the cars back on track'; setTimeout(() => briefing(() => { cur.setup = q.setup; enter(RM.thaw(raceOpts(Object.fromEntries(Object.entries(q.setup).map(([k, v]) => [k, { tyre: v.tyre, fuelLaps: v.fuelLaps }]))), q.f)); }), 30); }

  /* ---------- results ---------- */
  function finish(R, tape) {
    const E = RM.expected(R.track), mine = R.order.filter(c => c.player), pts = c => c.state === 'out' ? 0 : RM.POINTS[c.pos - 1] || 0, who = S.P.seats.slice(), D = deal(), won = D && RM.targetMet(D, R);
    S.results[S.round] = { order: R.order.map(c => c.id), out: R.order.filter(c => c.state === 'out').map(c => c.id), who }; const T = standings().teams, rank = i => T.findIndex(q => q.i === i) + 1, got = RM.TEAMS.map((_, i) => R.cars.filter(c => c.team === i).reduce((a, c) => a + pts(c), 0));
    const pay = RM.income(got[S.team], rank(S.team)), extra = won ? D.pay : 0; S.money += pay + extra; S.bank = S.bank.map((b, i) => i === S.team ? 0 : b + RM.income(got[i], rank(i))); S.heads = RM.reflect(S.P, R, E, RM.rng(S.seed + S.round * 77 + 3), S.team);
    S.rep = Math.max(0, Math.min(100, S.rep + mine.reduce((a, c) => a + Math.max(-2, Math.min(3, (E[c.id] - (c.state === 'out' ? E[c.id] + 2 : c.pos)) * 0.5)), 0))); S.round++; S.fitted = []; S.grid = null; S.deal = null; store(RACE, null);
    S.news = S.round < ROUNDS ? RM.rivalsDevelop(S.dev, S.bank, S.team, RM.rng(S.seed + S.round * 9001)) : []; let end = ''; if (over()) end = seasonEnd(); save();
    const f = R.fast && R.cars[R.fast.id], pens = R.cars.reduce((a, c) => a + c.pens.length, 0);
    $('fName').textContent = R.track.name + ': result'; $('fSum').textContent = `${R.order[0].name} wins. ${mine.map(c => c.state === 'out' ? `${c.name} did not finish` : `${c.name} came home P${c.pos}`).join(' and ')}, worth ${got[S.team]} ${got[S.team] === 1 ? 'point' : 'points'} and ${pay}m. There were ${R.passes} on-track passes and ${pens} ${pens === 1 ? 'penalty' : 'penalties'}, and ${f.name} set the fastest lap at ${pace(R.fast.t)}.${end}`;
    $('fDeal').textContent = D ? `Sponsor target: ${RM.targetText(D)}. ${won ? `Delivered, and they paid ${m1(extra)}.` : 'Missed, so no bonus.'}` : ''; $('fDeal').className = 'lead ' + (won ? 'k-good' : ''); $('fNews').textContent = S.heads.join(' ');
    $('fTab').innerHTML = `<thead><tr><th>Pos</th><th>Driver</th><th class="opt">Team</th><th class="opt n">Grid</th><th>Tyres</th><th class="n">Best lap</th><th class="n">Gap</th><th class="n opt">Penalty</th><th class="n">Pts</th></tr></thead><tbody>${R.order.map((c, i) => { const s = c.pens.reduce((a, p) => a + p.sec, 0); return `<tr class="${c.player ? 'me' : ''}"><td>${i + 1}</td><td>${sw(c.team)}${c.name}</td><td class="opt">${c.tm.name}</td><td class="opt n">${c.grid}</td><td style="white-space:nowrap">${c.stints.join('')}</td><td class="n">${pace(c.best)}</td><td class="n">${c.state === 'out' ? 'Out, lap ' + (c.outLap + 1) : i === 0 ? pace(c.finish - R.green) : c.laps < R.order[0].laps ? '+' + (R.order[0].laps - c.laps) + ' lap' : '+' + (c.finish - R.order[0].finish).toFixed(1)}</td><td class="n opt">${s ? s + ' s' : ''}</td><td class="n">${pts(c)}</td></tr>`; }).join('')}</tbody>`;
    const M = R.moments.filter(m => m.t - 7 >= tape.start).sort((a, b) => score(b, R) - score(a, R)).filter((m, i, A) => A.findIndex(q => q.text === m.text) === i).slice(0, 6).sort((a, b) => a.t - b.t); lastRace = { R, tape }; $('fReel').hidden = !M.length; $('fMoments').innerHTML = M.map(m => `<button data-t="${m.t}" data-a="${m.a}"><b>Lap ${m.lap}</b> ${m.text}</button>`).join(''); show('result');
  }
  const score = (m, R) => (m.kind === 'pass' ? 2 + (R.cars[m.a].player ? 2 : 0) : m.kind === 'contact' ? 3 : 2.5) + (m.b >= 0 && R.cars[m.b].player ? 1 : 0) + m.t / 1e4;
  $('fMoments').onclick = e => { const b = e.target.closest('button'); if (!b || !lastRace) return; show('race'); P.watch(b.dataset.t - 7, +b.dataset.t + 4, +b.dataset.a, b.textContent, () => show('result')); };

  /* ---------- end of a season ---------- */
  function seasonEnd() {
    const T = standings(), own = T.teams.findIndex(q => q.i === S.team) + 1, c = T.drivers[0], ok = S.goal && own <= S.goal.n; if (ok) S.money += S.goal.pay; S.rep = Math.max(0, Math.min(100, S.rep + (S.goal ? (S.goal.n + 1 - own) * 4 : 0) + (c.team === S.team ? 6 : 0) + (own === 1 ? 8 : 0)));
    S.champs.push({ year: S.year, driver: nameOf(c.k), team: team(c.team).name, own, mine: team(S.team).name }); if (S.goal) S.heads.unshift(ok ? `Season target met: P${own}. The title sponsor pays ${S.goal.pay}m.` : `The title sponsor wanted P${S.goal.n} or better. You finished P${own}.`); return ` The season is over: ${nameOf(c.k)} is champion, and ${team(S.team).name} finish P${own}.`;
  }
  function nextSeason() {
    const st = standings().teams.map(q => q.i), r = RM.rng(S.seed ^ 0x7777); S.bank[S.team] = 0; const news = RM.winter(S.P, r, S.team, st);
    Object.assign(S, { seed: Math.floor(r() * 1e9), year: S.year + 1, round: 0, results: [], locked: false, dev: RM.carryOver(S.dev), money: S.money + 6, bank: S.bank.map(b => b + 10), news: [], fitted: [], goal: null, deal: null, grid: null, heads: news }); save(); demo = null; cur = null; tracks = []; home(); makeTracks();
  }

  /* ---------- wiring ---------- */
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; requestAnimationFrame(frame);
    if (screen === 'home' && demo && scrollY < innerHeight) { acc = Math.min(acc + (RM.calm ? 0 : dt), 0.3); while (acc >= RM.DT) { demo.step(); acc -= RM.DT; } demoView.draw(acc / RM.DT, dt, demo.order[Math.min(6, demo.order.length - 1)].id, innerWidth < 700 ? null : { l: 420 }); if (demo.phase === 'over') startDemo(); }
    else if (screen === 'race') P.frame(dt);
  }
  $('go').onclick = () => over() ? nextSeason() : savedRace() ? resume() : briefing(); $('again').onclick = () => { store(RACE, null); S.grid = null; save(); briefing(); };
  $('back').onclick = () => { cur = null; home(); }; $('start').onclick = () => cur.grid ? enter(new RM.Race(raceOpts(cur.setup))) : qualify(); $('next').onclick = () => { P.close(); lastRace = null; cur = null; home(); startDemo(); };
  $('teams').onclick = e => {
    const b = e.target.closest('button'); if (!b || locked() || +b.dataset.team === S.team) return; const to = +b.dataset.team; if (S.year === 1) { S.dev = RM.freshDev(); S.money = RM.START_BUDGET; } else { S.bank[S.team] = S.money; S.money = S.bank[to]; }
    S.team = to; S.fitted = []; S.goal = null; if (tracks[0]) setGoal(); save(); home();
  };
  const restart = () => { const t = S.team; S = newSeason(); S.team = t; store(RACE, null); save(); $('freshAsk').hidden = true; $('fresh').hidden = false; demo = null; tracks = []; home(); makeTracks(); };
  $('fresh').onclick = () => { if (!S.round && S.year === 1) return restart(); $('fresh').hidden = true; $('freshAsk').hidden = false; }; $('freshYes').onclick = restart; $('freshNo').onclick = () => { $('freshAsk').hidden = true; $('fresh').hidden = false; };
  addEventListener('resize', () => { if (screen === 'brief' && cur) { graphs(); bRadar(); } });
  const boot = d => { S = (d && d.S && Object.assign(newSeason(), d.S)) || load() || newSeason(); home(); makeTracks(); requestAnimationFrame(frame); };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
