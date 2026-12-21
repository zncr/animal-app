/* Screens, controls and the game loop. */
(function () {
  'use strict';
  const RM = window.RM, $ = id => document.getElementById(id), N = RM.N, LAPS = 15, KEY = 'pitwall-season-1';
  const pace = s => { if (s == null) return '–'; const m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); };
  const ty = (k, attrs, on) => `<button class="ty" style="--c:${RM.TYRES[k].col}" aria-pressed="${!!on}" aria-label="${RM.TYRES[k].name}" title="${RM.TYRES[k].name}" ${attrs}>${k}</button>`;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); RM.calm = calm.matches;
  let S, tracks = [], race = null, view, demo, cur = null, speed = 1, last = 0, acc = 0, focus = 0, uiT = 0, screen = 'home', shownMsgs = 0, tab = 'car0', gen = 0;

  const HELP = [['Pace', 'Harder driving uses more of the grip. Flat out wears tyres almost twice as fast and invites mistakes.'], ['Engine', 'Rich adds power and burns 14% more fuel. Lean stretches a stint.'], ['Battery', 'Charge costs a little speed and stores energy. Boost spends it, best used to pass or to hold someone off.'], ['Racing', 'Attack takes more risks to pass. Defend covers the inside before corners, which costs time.'], ['DRS', 'Opens by itself within a second of the car ahead, from lap 2, in marked zones on a dry track.'], ['Radar', 'Shows real showers moving with the wind. The forecast gets surer as rain gets closer, so time your switch to intermediates or wets by it.'], ['Pit stops', 'Fuel goes in at 9 kg a second while tyres are changed, so a big fuel load means a longer stop.']];
  /* ---------- season state ---------- */
  const newSeason = () => ({ seed: Math.floor(Math.random() * 1e9), team: 3, round: 0, results: [], locked: false, dev: RM.freshDev(), money: RM.START_BUDGET, bank: RM.TEAMS.map(() => RM.START_BUDGET), news: [], fitted: [] });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private window: play on without saving */ } };
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Number.isFinite(s.seed) && Array.isArray(s.results)) return Object.assign(newSeason(), s); } catch (e) { /* ignore */ } return null; };
  const locked = () => S.locked || S.round > 0;
  const points = () => { const d = new Array(20).fill(0); S.results.forEach(r => r.order.forEach((id, i) => { if (!r.out.includes(id)) d[id] += RM.POINTS[i] || 0; })); return d; };
  const show = id => { screen = id; for (const s of ['home', 'brief', 'race', 'result']) $(s).hidden = s !== id; window.scrollTo(0, 0); };

  function makeTracks(done) {                                  // one circuit per frame so the page stays alive
    const my = ++gen; tracks = []; const r = RM.rng(S.seed), mix = n => { const a = [0, 1, 2, 3, 4]; for (let i = 4; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const st = mix(), th = mix(), themes = ['parkland', 'desert', 'coast', 'autumn', 'highland'];
    const next = i => { if (my !== gen) return; if (i === 5) return done(); tracks[i] = RM.makeTrack((S.seed + i * 7919) >>> 0, { style: st[i], theme: themes[th[i]] }); calendar(); if (i === S.round) develop(); if (i === 0) startDemo(); setTimeout(next, 20, i + 1); };
    calendar(); setTimeout(next, 30, 0);
  }

  /* ---------- home ---------- */
  function calendar() {
    $('cal').innerHTML = [0, 1, 2, 3, 4].map(i => {
      const t = tracks[i], res = S.results[i]; if (!t) return `<div class="trk"><svg viewBox="0 0 320 200"></svg><b>Race ${i + 1}</b><span>Laying out the circuit</span></div>`;
      const mine = res && res.order.map((id, p) => [id, p + 1]).filter(q => q[0] >> 1 === S.team).map(q => res.out.includes(q[0]) ? 'Out' : 'P' + q[1]).join(' and ');
      return `<div class="trk${i === S.round ? ' now' : ''}">${RM.mapSVG(t)}<b>${t.name}</b><span>${t.style.label}</span><span>${(t.L / 1000).toFixed(2)} km, ${t.corners.length} turns</span><span>Lap about ${pace(t.lapTime)}</span>${mine ? `<em>Finished ${mine}</em>` : i === S.round ? '<em>Next race</em>' : ''}</div>`;
    }).join('');
    $('go').disabled = !tracks[Math.min(4, S.round)]; $('go').textContent = S.round > 4 ? 'Start a new season' : 'Go to race ' + (S.round + 1);
  }
  function home() {
    RM.fitParts(S.dev); show('home'); const p = points(), ent = RM.entrants();
    $('teams').innerHTML = RM.TEAMS.map((t, i) => `<button data-team="${i}" aria-pressed="${i === S.team}" ${locked() ? 'disabled' : ''}><canvas width="192" height="78" data-c="${i}"></canvas><span>${t.name}<small>${t.d.map(d => d[0]).join(', ')}</small></span></button>`).join('');
    if (locked()) { $('teams').innerHTML = $('teams').querySelectorAll('button')[S.team].outerHTML.replace('disabled', ''); $('teamNote').textContent = 'You are signed with this team until the season ends.'; } else $('teamNote').textContent = 'Pick before the first race. Top teams have faster cars; the lower ones are a harder job.';
    $('teams').querySelectorAll('canvas').forEach(c => { const g = c.getContext('2d'); g.translate(94, 39); g.scale(33, 33); RM.drawCar(g, { tyre: { c: 'S' }, id: 0 }, RM.TEAMS[c.dataset.c], null); });
    const rows = ent.map(e => ({ e, p: p[e.id] })).sort((a, b) => b.p - a.p || a.e.id - b.e.id), tm = RM.TEAMS.map((t, i) => ({ t, i, p: p[i * 2] + p[i * 2 + 1] })).sort((a, b) => b.p - a.p);
    const ownPos = tm.findIndex(q => q.i === S.team) + 1;
    $('heroText').textContent = S.round > 4 ? `Season over. ${RM.TEAMS[S.team].name} finished P${ownPos} in the teams' championship, and ${rows[0].e.name} is champion.` : S.round ? `${RM.TEAMS[S.team].name} are P${ownPos} in the teams' championship with ${5 - S.round} ${S.round === 4 ? 'race' : 'races'} to go.` : 'Two cars, five circuits nobody has raced before. You make the calls and your drivers do the rest.';
    $('table').innerHTML = S.round ? `<table><thead><tr><th>Driver</th><th class="n">Points</th></tr></thead><tbody>${rows.slice(0, 10).map((r, i) => `<tr class="${r.e.team === S.team ? 'me' : ''}"><td>${i + 1}. <i class="sw" style="background:${RM.TEAMS[r.e.team].col}"></i>${r.e.name}</td><td class="n">${r.p}</td></tr>`).join('')}</tbody></table>` : `<p class="note">Points go to the top ten: ${RM.POINTS.join(', ')}. The table fills in after race 1.</p><h2 style="margin-top:26px">What your orders do</h2><dl class="help">${HELP.map(h => `<dt>${h[0]}</dt><dd>${h[1]}</dd>`).join('')}</dl>`;
    calendar(); develop();
  }
  /* ---------- development ---------- */
  function develop() {
    const el = $('devel'), t = tracks[S.round]; el.hidden = S.round > 4; if (el.hidden) return; if (!t) { el.innerHTML = ''; return; }
    const me = RM.CARS[S.team], D = S.dev[S.team], laps = RM.CARS.map((c, i) => ({ c, i, t: RM.carLap(t, c) })).sort((a, b) => a.t - b.t), worst = laps[9].t - laps[0].t || 1;
    const news = S.news.length ? 'New on the grid: ' + RM.TEAMS.map((q, i) => [q.name, S.news.filter(n => n.team === i).map(n => RM.PARTS[n.part].name.toLowerCase())]).filter(q => q[1].length).map(q => `${q[0]} (${q[1].join(', ')})`).join('; ') + '.' : 'Rivals will fit their first parts when you head to race 1.';
    el.innerHTML = `<div class="dhead"><h2>Car development</h2><p><b>${S.money.toFixed(1)}m</b> to spend. Results bring in more, and so does being a smaller team.</p></div>
      <div class="cols dcols"><div class="parts">${RM.PARTS.map((q, k) => { const L = D.level[k], cost = RM.partCost(k, L), max = L >= RM.MAX_LEVEL; return `<div class="part"><div><h3>${q.name}</h3><p>${q.text}</p></div><span class="pips" role="img" aria-label="Level ${L} of ${RM.MAX_LEVEL}">${Array.from({ length: RM.MAX_LEVEL }, (_, i) => `<i class="${i < L ? 'f' : ''}"></i>`).join('')}</span><span class="worth">${max ? 'Fully developed' : 'About ' + RM.partWorth(t, me, k)}</span><button data-part="${k}" ${max || cost > S.money ? 'disabled' : ''}>${max ? 'Done' : 'Fit for ' + cost + 'm'}</button></div>`; }).join('')}</div>
      <div><h3>Car pace at ${t.name}</h3><p class="note">Seconds a lap off the quickest car, before driver skill.</p><ol class="pacebars">${laps.map(q => `<li class="${q.i === S.team ? 'me' : ''}"><span>${q.c.name}</span><u><i style="width:${Math.max(1, (q.t - laps[0].t) / worst * 100)}%;background:${q.c.col}"></i></u><b>${q === laps[0] ? 'Best' : '+' + (q.t - laps[0].t).toFixed(2)}</b></li>`).join('')}</ol>
      <p class="note" id="fitted" aria-live="polite">${S.fitted.length ? 'Your latest part: ' + S.fitted[S.fitted.length - 1] : news}</p>${S.fitted.length && S.news.length ? `<p class="note">${news}</p>` : ''}</div></div>`;
  }
  $('devel').onclick = e => {
    const b = e.target.closest('[data-part]'); if (!b) return; const k = +b.dataset.part, t = tracks[S.round], was = RM.CARS[S.team], cost = RM.partCost(k, S.dev[S.team].level[k]); if (cost > S.money) return;
    const n = S.dev[S.team].level.reduce((a, q) => a + q, 0), got = RM.fitPart(S.dev, S.team, k, RM.rng(S.seed + S.team * 131 + n * 7717 + k * 53)), q = got / RM.PARTS[k].step;
    S.money -= cost; S.fitted.push(`${RM.PARTS[k].name.toLowerCase()}, worth ${RM.partWorth(t, was, k, got)}. ${q > 1.1 ? 'Better than the factory expected.' : q < 0.9 ? 'Less than the factory hoped.' : 'Right on target.'}`);
    RM.fitParts(S.dev); save(); develop(); const again = $('devel').querySelector(`[data-part="${k}"]`); if (again && !again.disabled) again.focus();
  };
  function startDemo() {                                       // a real race, run by the AI, behind the title
    const t = tracks[Math.min(4, S.round)] || tracks[0]; if (!t) return;
    const r = RM.rng(S.seed), lines = RM.entrants().map(() => t.line);
    demo = new RM.Race({ track: t, lines, laps: 40, seed: S.seed, grid: RM.entrants().map(e => e.id).sort(() => r() - 0.5), weather: { rain: () => 0, chance: () => 0 }, playerTeam: -1, start: Object.fromEntries(RM.entrants().map(e => [e.id, { tyre: 'M', fuelLaps: 9 }])) });
    for (let i = 0; i < 620; i++) demo.step();
    demoView.set(demo); demoView.zoom = innerWidth < 700 ? 6 : 9; demoView.showPlan = false;
  }
  const demoView = new RM.View($('demo'));

  /* ---------- briefing ---------- */
  function briefing() {
    if (!S.locked) { S.locked = true; if (!S.round) S.news = RM.rivalsDevelop(S.dev, S.bank, S.team, RM.rng(S.seed ^ 0x51ed)); RM.fitParts(S.dev); save(); }
    const i = S.round, t = tracks[i], r = RM.rng(S.seed + i * 101 + 7), W = RM.makeWeather(r, LAPS, t.lapTime * 1.04);
    cur = { t, W, lines: [], setup: {}, plans: RM.planRace(t, LAPS, W.rain(0) > 0.1 ? W.rain(0) * 0.9 : 0, RM.CARS[S.team].care), r }; show('brief');
    $('bName').textContent = `Race ${i + 1}: ${t.name}`; $('start').disabled = true; $('bGrid').innerHTML = '<li>Set after practice.</li>';
    { const w = Math.min(760, $('bMap').clientWidth || 760); $('bMap').innerHTML = RM.mapSVG(t, { full: true, w, h: Math.round(w * 0.7), pad: w < 500 ? 24 : 34 }); } drawTrace($('bTrace'), t, [{ v: t.ref.v, col: css('--red') }], null, true, 'Speed, km/h'); drawHills(t);
    const stop = t.corners.slice().sort((a, b) => a.speed - b.speed)[0];
    $('bFacts').innerHTML = [['Length', (t.L / 1000).toFixed(2) + ' km'], ['Turns', t.corners.length], ['Race', LAPS + ' laps'], ['Top speed', Math.round(t.ref.top * 3.6) + ' km/h'], ['Slowest', `T${stop.no}, ${Math.round(stop.speed * 3.6)} km/h`], ['Pit stop costs', 'about ' + Math.round(t.pit.loss + 5) + ' s'], ['Hills', `${Math.round(t.climb)} m, up to ${Math.round(Math.max(...t.sl) * 100)}%`], ['Tyre wear', t.abrasion > 1.07 ? 'High' : t.abrasion < 0.95 ? 'Low' : 'Medium'], ['Air', W.air + ' °C']].map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('');
    const ch = Array.from({ length: LAPS }, (_, k) => W.chance(k * t.lapTime * 1.04)), hi = Math.max(...ch);
    $('bWx').innerHTML = ch.map((c, k) => `<div title="Lap ${k + 1}: ${Math.round(c * 100)}%"><i style="height:${Math.round(c * 52)}px"></i><span>${k + 1}</span></div>`).join('');
    $('bOut').textContent = RM.outlook(W, 0, t.lapTime * 1.04, LAPS * t.lapTime * 1.04); $('bWxN').textContent = hi < 0.03 ? 'Chance of rain on each lap: none.' : `Chance of rain on each lap, up to ${Math.round(hi * 100)}%.`;
    $('bWhen').value = 0; bRadar();
    [0, 1].forEach(k => { const id = S.team * 2 + k, p = cur.plans[Math.min(k, cur.plans.length - 1)]; usePlan(id, p); }); setupCards();
    // practice: each driver works out their own line, one per slice
    const it = RM.practiceSession(t, S.seed + i), me = cur; $('prac').hidden = false; let done = 0;
    const tick = () => {
      if (cur !== me || screen !== 'brief') return; const n = it.next();
      if (!n.done) { me.lines[n.value.id] = n.value.line; done++; const e = RM.entrants()[n.value.id]; $('pracP').value = done; $('pracT').textContent = `${e.name} has found a line: ${pace(n.value.line.time)}. ${20 - done} drivers still learning the circuit.`; return setTimeout(tick, 12); }
      me.grid = RM.qualify(t, me.lines, r); $('start').disabled = false; const E = RM.entrants();
      $('pracT').textContent = 'Every driver has worked out their own line. The grid is set.'; $('pracP').hidden = true;
      $('bGrid').innerHTML = me.grid.map((g, p) => `<li class="${E[g.id].team === S.team ? 'me' : ''}"><b>${p + 1}</b><i class="sw" style="background:${RM.TEAMS[E[g.id].team].col}"></i><span>${E[g.id].name}</span><span>${pace(g.time)}</span></li>`).join('');
    };
    $('pracP').hidden = false; $('pracP').value = 0; $('pracT').textContent = 'Drivers are heading out.'; setTimeout(tick, 50);
  }
  function bRadar() { if (!cur) return; const k = +$('bWhen').value; $('bWhenT').textContent = k ? `Radar forecast for lap ${k + 1}` : 'Radar now'; RM.drawRadar($('bRadar'), cur.W, cur.t, 0, k * cur.t.lapTime * 1.04); }
  $('bWhen').oninput = bRadar;
  const usePlan = (id, p) => { cur.setup[id] = { tyre: p.stints[0].tyre, fuelLaps: Math.min(Math.floor(RM.maxFuelLaps(cur.t)), p.stints[0].laps + (p.stints.length > 1 ? 0.5 : 0.5)), plan: p }; };
  const stints = p => `<span class="stints">${p.stints.map(s => `<i style="flex:${s.laps};background:${RM.TYRES[s.tyre].col}">${s.laps}</i>`).join('')}</span>`;
  function setupCards() {
    const max = RM.maxFuelLaps(cur.t), E = RM.entrants();
    $('bCars').innerHTML = [0, 1].map(k => {
      const id = S.team * 2 + k, s = cur.setup[id]; return `<div class="box" data-id="${id}"><header><h3>${E[id].name}</h3><span class="note">Start on ${RM.TYRES[s.tyre].name.toLowerCase()}s</span></header>
      <div class="plans">${cur.plans.map((p, i) => `<button data-plan="${i}" aria-pressed="${s.plan === p}">${p.stops === 1 ? '1 stop' : p.stops + ' stops'} ${stints(p)}<span>${i ? '+' + (p.cost - cur.plans[0].cost).toFixed(1) + ' s' : 'Fastest'}</span></button>`).join('')}</div>
      <div class="row">${['S', 'M', 'H', 'I', 'W'].map(q => ty(q, `data-ty="${q}"`, s.tyre === q)).join('')}<span class="step"><button data-f="-1" aria-label="Less fuel">&minus;</button><output>${s.fuelLaps.toFixed(1)} laps</output><button data-f="1" aria-label="More fuel" ${s.fuelLaps >= max ? 'disabled' : ''}>+</button></span></div></div>`; }).join('');
  }
  $('bCars').onclick = e => { const b = e.target.closest('button'); if (!b) return; const id = +b.closest('.box').dataset.id, s = cur.setup[id]; if (b.dataset.plan) usePlan(id, cur.plans[b.dataset.plan]); else if (b.dataset.ty) { s.tyre = b.dataset.ty; s.plan = null; } else if (b.dataset.f) { s.fuelLaps = Math.max(2, Math.min(RM.maxFuelLaps(cur.t), s.fuelLaps + +b.dataset.f)); s.plan = null; } setupCards(); };

  /* ---------- race ---------- */
  function startRace() {
    race = new RM.Race({ track: cur.t, lines: cur.lines, laps: LAPS, seed: S.seed * 3 + S.round, grid: cur.grid.map(g => g.id), weather: cur.W, playerTeam: S.team, start: cur.setup });
    window.__race = race; show('race'); view = view || new RM.View($('view')); view.set(race); view.mode = 'follow'; view.zoom = innerWidth < 700 ? 5 : 8; focus = S.team * 2; shownMsgs = 0; acc = 0; $('msgs').innerHTML = ''; setSpeed(1);
    race.cars.filter(c => c.player).forEach((c, k) => { c.want = { tyre: 'M', fuelLaps: 7 }; c.advT = -9; buildCard(k, c); });
    $('rows').innerHTML = Array.from({ length: 20 }, () => '<li><button><u></u><s></s><span></span><q></q><em></em></button></li>').join(''); tabs(); refreshUI(true);
  }
  function setSpeed(v) { speed = v; $('speeds').innerHTML = [[0, 'Pause'], [1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']].map(q => `<button data-v="${q[0]}" aria-pressed="${q[0] === v}">${q[1]}</button>`).join(''); }
  $('speeds').onclick = e => { if (e.target.dataset.v) setSpeed(+e.target.dataset.v); };
  const seg = (key, names, v) => `<div class="seg" data-key="${key}">${names.map((n, i) => `<button data-i="${i}" aria-pressed="${i === v}">${n}</button>`).join('')}</div>`;
  function buildCard(k, c) {
    const el = $('car' + k); el.dataset.id = c.id;
    el.innerHTML = `<header><i class="sw" style="background:${c.tm.col};height:26px;margin:0"></i><b data-t="pos"></b><h3>${c.name}</h3><button data-act="follow">Follow</button></header>
      <div class="stat"><div><span>Ahead</span><b data-t="ahead"></b></div><div><span>Behind</span><b data-t="behind"></b></div><div><span>Last lap</span><b data-t="last"></b></div><div><span>Best</span><b data-t="best"></b></div>
      <div><span data-t="tyreN"></span><b data-t="tyre"></b><div class="meter"><i data-m="tyre"></i></div></div><div><span>Tyre temp</span><b data-t="temp"></b></div><div><span>Fuel</span><b data-t="fuel"></b><div class="meter"><i data-m="fuel"></i></div></div><div><span>Battery</span><b data-t="soc"></b><div class="meter"><i data-m="soc"></i></div></div></div>
      <div class="ord"><span class="lab">Pace</span>${seg('pace', RM.PACE.map(p => p.name), c.pace)}<span class="lab">Engine</span>${seg('engine', RM.ENGINE.map(p => p.name), c.engine)}<span class="lab">Battery</span>${seg('ers', RM.ERS.map(p => p.name), c.ers)}<span class="lab">Racing</span>${seg('stance', RM.STANCE, c.stance)}</div>
      <div class="pitbox"><div class="row"><span data-w="tyres" class="row">${['S', 'M', 'H', 'I', 'W'].map(q => ty(q, `data-ty="${q}"`, q === c.want.tyre)).join('')}</span></div>
      <div class="row"><span class="step"><button data-f="-1" aria-label="Less fuel">&minus;</button><output data-t="want"></output><button data-f="1" aria-label="More fuel">+</button></span><button data-act="box" class="main" style="flex:1"></button></div>
      <p data-t="pit" class="note"></p><div class="advise"><p data-t="adv"></p><button data-act="use">Use this</button></div>
      <button data-act="auto" aria-pressed="false">Let the engineer call the stops</button></div>`;
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const g = b.parentElement.dataset.key;
      if (g) { c[g] = +b.dataset.i; if (g !== 'ers') c.think = 0; }
      else if (b.dataset.ty) { c.want.tyre = b.dataset.ty; if (c.order) c.order.tyre = b.dataset.ty; }
      else if (b.dataset.f) { c.want.fuelLaps = Math.max(1, Math.min(RM.maxFuelLaps(race.track), Math.round(c.want.fuelLaps + +b.dataset.f))); if (c.order) c.order.fuelLaps = c.want.fuelLaps + 0.3; }
      else if (b.dataset.act === 'follow') { focus = c.id; view.mode = 'follow'; view.pan = null; }
      else if (b.dataset.act === 'box') c.order = c.order ? null : { tyre: c.want.tyre, fuelLaps: Math.min(RM.maxFuelLaps(race.track), c.want.fuelLaps + 0.3) };
      else if (b.dataset.act === 'auto') c.auto = !c.auto;
      else if (b.dataset.act === 'use' && c.adv && c.adv.next) { c.want = { tyre: c.adv.next.tyre, fuelLaps: c.adv.next.laps }; if (c.adv.stopIn === 0) c.order = { tyre: c.want.tyre, fuelLaps: Math.min(RM.maxFuelLaps(race.track), c.want.fuelLaps + 0.4) }; }
      refreshUI(true);
    };
  }
  let ahead = 0;
  function radar() {
    const R = race, lap = R.track.lapTime * 1.06; $('rWhen').innerHTML || ($('rWhen').innerHTML = [[0, 'Now'], [1, '+1 lap'], [3, '+3 laps'], [6, '+6 laps']].map(q => `<button data-k="${q[0]}" aria-pressed="${q[0] === ahead}">${q[1]}</button>`).join(''));
    const end = R.time + Math.max(0, R.laps * R.track.L - R.order[0].D) / R.track.L * lap; if (R.time - (R.outT ?? -99) > 4 || R.outT > R.time) { R.outT = R.time; set($('rOut'), RM.outlook(R.weather, R.time, lap, end)); }
    if ($('rScope').offsetParent) RM.drawRadar($('rScope'), R.weather, R.track, R.time, ahead * lap);
  }
  $('rWhen').onclick = e => { const b = e.target.closest('button'); if (!b) return; ahead = +b.dataset.k; $('rWhen').querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); radar(); };
  $('rHide').onclick = () => { const h = !$('rBody').hidden; $('rBody').hidden = h; set($('rHide'), h ? 'Show' : 'Hide'); $('rHide').setAttribute('aria-expanded', !h); radar(); };
  const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  function refreshCard(k) {
    const el = $('car' + k), c = race.cars[el.dataset.id], q = n => el.querySelector(`[data-t="${n}"]`), m = (n, v, bad) => { const i = el.querySelector(`[data-m="${n}"]`); i.style.setProperty('--v', Math.round(v * 100) + '%'); i.style.background = bad ? 'var(--red)' : ''; };
    const o = race.order, up = o[c.pos - 2], dn = o[c.pos], T = RM.TYRES[c.tyre.c], B = race.track.burnLap, live = c.state === 'race';
    set(q('pos'), c.state === 'out' ? 'Out' : 'P' + c.pos); set(q('ahead'), up && c.int != null ? `${up.code} ${c.int.toFixed(1)}` : '–'); set(q('behind'), dn && dn.int != null ? `${dn.code} ${dn.int.toFixed(1)}` : '–'); set(q('last'), pace(c.last)); set(q('best'), pace(c.best));
    set(q('tyreN'), T.name); set(q('tyre'), Math.max(0, Math.round((1 - c.tyre.wear) * 100)) + '%'); m('tyre', Math.max(0, 1 - c.tyre.wear), c.tyre.wear > 0.7);
    const h = c.tyre.heat; set(q('temp'), Math.round(55 + h * 45) + '° ' + (h < 0.8 ? 'cold' : h > 1.12 ? 'hot' : 'good')); const fl = c.fuel / B; set(q('fuel'), fl.toFixed(1) + ' laps'); m('fuel', c.fuel / RM.PH.tank, fl < 1.3 && race.laps - c.laps > 1); set(q('soc'), Math.round(c.soc / RM.BATTERY * 100) + '%'); m('soc', c.soc / RM.BATTERY, c.soc < 0.4);
    el.querySelectorAll('.ord .seg').forEach(s => s.querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-pressed', c[s.dataset.key] === i); b.disabled = !live; }));
    el.querySelectorAll('.pitbox .ty').forEach(b => b.setAttribute('aria-pressed', b.dataset.ty === (c.order || c.want).tyre)); set(q('want'), Math.round(c.want.fuelLaps) + ' laps');
    const box = el.querySelector('[data-act="box"]'), left = race.laps - c.laps - 1; set(box, c.pit ? (c.pit.phase === 'stop' ? 'In the box' : 'In the pit lane') : c.order ? 'Cancel stop' : 'Box this lap'); box.disabled = !live || !!c.pit || race.flag;
    el.querySelector('[data-act="auto"]').setAttribute('aria-pressed', c.auto); el.querySelector('[data-act="follow"]').setAttribute('aria-pressed', focus === c.id && view.mode === 'follow');
    if (!live) { set(q('pit'), c.state === 'out' ? c.name + ' ' + c.why + '.' : 'Race finished.'); set(q('adv'), ''); el.querySelector('[data-act="use"]').hidden = true; return; }
    const j = race.rejoin(c, c.want.fuelLaps); set(q('pit'), c.pit && c.pit.phase === 'stop' ? `Stopped for ${c.pit.t.toFixed(1)} s, adding ${Math.round(c.pit.add)} kg.` : `${j.service.toFixed(1)} s stationary, ${Math.round(j.loss)} s lost in all. Rejoins about P${j.pos}.`);
    if (race.time - c.advT > 1.5) { c.advT = race.time; c.adv = race.advice(c); }
    const a = c.adv, use = el.querySelector('[data-act="use"]'); let txt = '', bad = false;
    if (race.phase === 'grid') txt = 'Waiting for the lights.'; else if (left > 0 && fl < 1.05 + (1 - (c.D / race.track.L % 1)) - 1 + 0.2 && !c.order) { txt = 'Fuel is critical. Box this lap.'; bad = true; } else if (!a || a.stopIn == null) txt = 'No more stops needed.'; else txt = `Engineer: ${a.stopIn === 0 ? 'box now' : a.stopIn === 1 ? 'box next lap' : 'box in ' + a.stopIn + ' laps'} for ${RM.TYRES[a.next.tyre].name.toLowerCase()}s, ${a.next.laps} laps of fuel.`;
    set(q('adv'), txt); q('adv').classList.toggle('warn', bad); use.hidden = !(a && a.next); 
  }
  function refreshUI(force) {
    const R = race, lap = R.leadLap(); set($('rLap'), R.phase === 'over' ? 'Finished' : `Lap ${lap}/${R.laps}`);
    radar(); const soon = R.weather.chance(R.time + 180, R.time); set($('rWx'), (R.rain > 0.05 ? (R.rain > 0.5 ? 'Heavy rain' : 'Light rain') : 'Dry sky') + (R.wet > 0.05 ? `, track ${Math.round(R.wet * 100)}% wet` : '') + (R.rain <= 0.05 && soon > 0.1 ? `, ${Math.round(soon * 100)}% rain in 2 laps` : ''));
    const fl = $('rFlag'); fl.hidden = !(R.vsc || R.flag); set(fl, R.flag ? 'Chequered flag' : 'Virtual safety car');
    const rows = $('rows').children; R.order.forEach((c, i) => {
      const b = rows[i].firstChild, [u, s, n, q, em] = b.children; b.dataset.id = c.id; b.className = (c.player ? 'me ' : '') + (c.id === focus ? 'fol ' : '') + (c.state === 'out' ? 'dim' : '');
      set(u, String(i + 1)); s.style.background = c.tm.col; set(n, c.code); set(q, c.tyre.c); q.style.borderColor = RM.TYRES[c.tyre.c].col;
      set(em, c.state === 'out' ? 'Out' : c.pit ? 'Pit' : i === 0 ? (R.time < R.green + 5 ? '' : 'Leader') : c.lapsDown ? '+' + c.lapsDown + ' lap' : c.int == null ? '' : '+' + c.int.toFixed(1));
    });
    refreshCard(0); refreshCard(1);
    if (R.msgs.length > shownMsgs) { const add = R.msgs.slice(shownMsgs); shownMsgs = R.msgs.length; for (const x of add) { const li = document.createElement('li'); li.className = 'k-' + x.kind; const b = document.createElement('b'); b.textContent = 'L' + x.lap; li.append(b, x.text); $('msgs').prepend(li); } while ($('msgs').children.length > 60) $('msgs').lastChild.remove(); }
    const L = $('lights'), t0 = R.green - R.time; L.hidden = !(R.phase === 'grid' || t0 > -0.5); [...L.children].forEach((x, i) => x.classList.toggle('lit', R.phase === 'grid' && R.time > 0.8 + i * 0.85));
    const c = R.cars[focus], z = $('trace'); if (z.offsetParent) drawTrace(z, R.track, [{ v: c.lastTrace, col: '#8d9296' }, { v: c.trace, col: '#fff', to: R.node(c.D) }], R.node(c.D), false, c.name);
    if (R.phase === 'over' && !R.shown) { R.shown = true; finish(); }
  }
  function dash() {
    const c = race.cars[focus], v = Math.round(c.v * 3.6), gear = c.v < 1 ? 'N' : [0, 95, 135, 175, 215, 255, 290, 318].filter(x => v >= x).length;
    const gl = Math.abs(c.ay || 0) / 9.81, gb = (c.ax || 0) / 9.81, up = race.track.sl[race.node(c.D)], slope = Math.abs(up) > 0.012 ? `, ${Math.round(Math.abs(up) * 100)}% ${up > 0 ? 'uphill' : 'downhill'}` : '';
    $('dash').innerHTML = `<div><b>${v}</b> km/h, gear ${gear}</div><div class="ped" aria-hidden="true"><i style="--v:${Math.round(c.thr * 100)}%;--c:#46c36f"></i><i style="--v:${Math.round(c.brk * 100)}%;--c:#ff4b3a"></i></div><small>${c.name}. ${gl.toFixed(1)} g cornering, ${Math.abs(gb).toFixed(1)} g ${gb < 0 ? 'braking' : 'accelerating'}${slope}${c.drs ? ' <span class="on">DRS open</span>' : ''}${c.ers === 2 && c.soc > 0 ? ' <span class="on">Boost</span>' : ''}</small>`;
  }
  const css = v => { const s = document.createElement('i'); s.style.color = `var(${v})`; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; };
  function drawTrace(cv, t, sets, at, light, name) {
    const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== Math.round(w * d)) cv.width = Math.round(w * d); if (cv.height !== Math.round(h * d)) cv.height = Math.round(h * d);
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const l = 34, X = i => l + (w - l - 8) * i / N, Y = v => h - 20 - (h - (name ? 42 : 30)) * Math.max(0, v * 3.6 - 40) / 330, mute = light ? css('--mute') : '#a9adb0';
    g.font = '500 13px Barlow, sans-serif'; g.fillStyle = mute; g.textBaseline = 'middle'; g.textAlign = 'right'; g.strokeStyle = light ? css('--rule') : '#33373a'; g.lineWidth = 1; for (const v of [100, 200, 300]) { g.fillText(v, l - 6, Y(v / 3.6)); g.beginPath(); g.moveTo(l, Y(v / 3.6)); g.lineTo(w - 8, Y(v / 3.6)); g.stroke(); }
    g.textAlign = 'center'; let lx = -99; for (const c of t.corners) { const x = X(c.apex); if (x - lx > 24) { g.fillText('T' + c.no, x, h - 9); lx = x; } }
    for (const s of sets) { if (!s.v) continue; g.strokeStyle = s.col; g.lineWidth = s.to === undefined ? 1.6 : 2; g.beginPath(); let on = false; const end = s.to === undefined ? N : s.to; for (let i = 0; i < end; i++) { if (!s.v[i]) { continue; } on ? g.lineTo(X(i), Y(s.v[i])) : g.moveTo(X(i), Y(s.v[i])); on = true; } g.stroke(); }
    g.textAlign = 'left'; g.fillStyle = light ? css('--ink') : '#fff'; if (name) g.fillText(light ? name : name + ', speed in km/h. Grey is their best lap.', l + 2, 9);
  }
  function drawHills(t) {                                      // height along the lap, on the same scale as the speed trace above it
    const cv = $('bHill'), d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    const g = cv.getContext('2d'), X = i => 34 + (w - 42) * i / N, Y = z => h - 2 - (h - 24) * z / t.climb; g.scale(d, d); g.beginPath(); g.moveTo(X(0), h - 2); for (let i = 0; i <= N; i += 4) g.lineTo(X(i), Y(t.z[i % N])); g.lineTo(X(N), h - 2); g.closePath(); g.fillStyle = css('--rule'); g.fill();
    g.beginPath(); for (let i = 0; i <= N; i += 4) g.lineTo(X(i), Y(t.z[i % N])); g.strokeStyle = css('--mute'); g.lineWidth = 1.6; g.stroke();
    g.font = '500 13px Barlow, sans-serif'; g.fillStyle = css('--ink'); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText('Height, m', 36, 8); g.fillStyle = css('--mute'); g.textAlign = 'right'; g.fillText(Math.round(t.climb), 28, Y(t.climb)); g.fillText(0, 28, h - 8);
  }
  function tabs() { const c = race.cars.filter(q => q.player); $('tabs').innerHTML = [['car0', c[0].code], ['car1', c[1].code], ['tower', 'Order'], ['radar', 'Radar'], ['radio', 'Radio']].map(q => `<button data-tab="${q[0]}" aria-pressed="${tab === q[0]}">${q[1]}</button>`).join(''); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('show', p.id === tab)); }
  $('tabs').onclick = e => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; const k = { car0: 0, car1: 1 }[tab]; if (k !== undefined) { focus = S.team * 2 + k; view.pan = null; } tabs(); refreshUI(); } };
  $('rows').onclick = e => { const b = e.target.closest('button'); if (b) { focus = +b.dataset.id; view.mode = 'follow'; view.pan = null; mapBtn(); refreshUI(); } };
  const mapBtn = () => { $('cMap').setAttribute('aria-pressed', view.mode === 'map'); $('cPlan').setAttribute('aria-pressed', view.showPlan); };
  $('cMap').onclick = () => { view.mode = view.mode === 'map' ? 'follow' : 'map'; view.pan = null; mapBtn(); }; $('cPlan').onclick = () => { view.showPlan = !view.showPlan; mapBtn(); };
  const zoom = k => { if (view.pan) view.pan.z = Math.max(0.15, Math.min(22, view.pan.z * k)); else { if (view.mode === 'map') { view.mode = 'follow'; view.zoom = 2.2; } else view.zoom = Math.max(1, Math.min(20, view.zoom * k)); } mapBtn(); };
  $('zIn').onclick = () => zoom(1.35); $('zOut').onclick = () => zoom(1 / 1.35);
  { const v = $('view'), pts = new Map(); let moved = 0, pinch = 0;
    v.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    v.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; v.setPointerCapture(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    v.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.offsetX - p[0], dy = e.offsetY - p[1]; pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved += Math.hypot(dx, dy); if (pts.size === 2) { const [a, b] = [...pts.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(q / pinch); pinch = q; return; } if (moved > 8) { view.pan = view.pan || { x: view.cam.x, y: view.cam.y, z: view.cam.z }; view.pan.x -= dx / view.cam.z; view.pan.y -= dy / view.cam.z; } });
    const up = e => { pts.delete(e.pointerId); if (e.type === 'pointerup' && moved < 8) { const id = view.hit(e.offsetX, e.offsetY); if (id != null) { focus = id; view.mode = 'follow'; } view.pan = null; mapBtn(); } }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); }
  addEventListener('keydown', e => { if (screen !== 'race' || e.target.closest('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; const k = { ' ': 0, 1: 1, 2: 2, 3: 4, 4: 8 }[e.key]; if (e.key === ' ' && e.target.closest('button')) return; if (k !== undefined) { e.preventDefault(); setSpeed(k === 0 && speed === 0 ? 1 : k); } else if (e.key === 'm') $('cMap').click(); });

  /* ---------- results ---------- */
  function finish() {
    const R = race, mine = R.order.filter(c => c.player), pts = c => c.state === 'out' ? 0 : RM.POINTS[c.pos - 1] || 0;
    S.results[S.round] = { order: R.order.map(c => c.id), out: R.order.filter(c => c.state === 'out').map(c => c.id) }; const gain = p0 => RM.TEAMS.map((_, i) => p0[i * 2] + p0[i * 2 + 1]), all = gain(points()), got = RM.TEAMS.map((_, i) => R.cars.filter(c => c.team === i).reduce((a, c) => a + pts(c), 0)), rank = i => 1 + all.filter(q => q > all[i]).length;
    const pay = RM.income(got[S.team], rank(S.team)); S.money += pay; S.bank = S.bank.map((b, i) => i === S.team ? 0 : b + RM.income(got[i], rank(i))); S.round++; S.fitted = [];
    S.news = S.round < 5 ? RM.rivalsDevelop(S.dev, S.bank, S.team, RM.rng(S.seed + S.round * 9001)) : []; save();
    $('fName').textContent = R.track.name + ': result'; const f = R.fast && R.cars[R.fast.id];
    $('fSum').textContent = `${R.order[0].name} wins. ${mine.map(c => c.state === 'out' ? `${c.name} did not finish` : `${c.name} came home P${c.pos}`).join(' and ')}, worth ${mine.reduce((a, c) => a + pts(c), 0)} points and ${pay}m for the development budget. There were ${R.passes} on-track passes, and ${f.name} set the fastest lap at ${pace(R.fast.t)}.`;
    $('fTab').innerHTML = `<thead><tr><th>Pos</th><th>Driver</th><th class="opt">Team</th><th class="opt n">Grid</th><th>Tyres</th><th class="n">Best lap</th><th class="n">Gap</th><th class="n">Pts</th></tr></thead><tbody>${R.order.map((c, i) => `<tr class="${c.player ? 'me' : ''}"><td>${i + 1}</td><td><i class="sw" style="background:${c.tm.col}"></i>${c.name}</td><td class="opt">${c.tm.name}</td><td class="opt n">${c.grid}</td><td style="white-space:nowrap">${c.stints.join('')}</td><td class="n">${pace(c.best)}</td><td class="n">${c.state === 'out' ? 'Out, lap ' + (c.outLap + 1) : i === 0 ? pace(c.finish - R.green) : c.laps < R.order[0].laps ? '+' + (R.order[0].laps - c.laps) + ' lap' : '+' + (c.finish - R.order[0].finish).toFixed(1)}</td><td class="n">${pts(c)}</td></tr>`).join('')}</tbody>`;
    setTimeout(() => { if (race === R) show('result'); }, 2500);
  }

  /* ---------- main loop ---------- */
  function run(R, V, dt, sp, foc, inset) {
    acc = Math.min(acc + dt * sp, 0.6 * Math.max(1, sp)); const t0 = performance.now(); while (acc >= RM.DT) { R.step(); acc -= RM.DT; if (performance.now() - t0 > 45) { acc = 0; break; } }
    V.draw(acc / RM.DT, dt, foc, inset);
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; requestAnimationFrame(frame);
    if (screen === 'home' && demo && scrollY < innerHeight) { const lead = demo.order[Math.min(6, demo.order.length - 1)].id; run(demo, demoView, dt, RM.calm ? 0 : 1, lead, innerWidth < 700 ? null : { l: 420 }); if (demo.phase === 'over') startDemo(); }
    else if (screen === 'race' && race) { run(race, view, dt, speed, focus, view.mode === 'map' && innerWidth < 1020 ? { t: 54, b: 54 } : null); uiT -= dt; if (uiT <= 0) { uiT = 0.2; refreshUI(); } dash(); }
  }

  /* ---------- wiring ---------- */
  $('go').onclick = () => { if (S.round > 4) return restart(); briefing(); };
  $('back').onclick = () => { cur = null; home(); }; $('start').onclick = startRace; $('next').onclick = () => { race = null; cur = null; home(); startDemo(); };
  $('teams').onclick = e => { const b = e.target.closest('button'); if (b && !locked()) { S.team = +b.dataset.team; S.dev = RM.freshDev(); S.money = RM.START_BUDGET; S.fitted = []; save(); home(); } };
  const restart = () => { const team = S.team; S = newSeason(); S.team = team; save(); $('freshAsk').hidden = true; $('fresh').hidden = false; demo = null; home(); makeTracks(() => {}); };
  $('fresh').onclick = () => { if (!S.round) return restart(); $('fresh').hidden = true; $('freshAsk').hidden = false; }; $('freshYes').onclick = restart; $('freshNo').onclick = () => { $('freshAsk').hidden = true; $('fresh').hidden = false; };
  addEventListener('resize', () => { if (screen !== 'brief' || !cur) return; drawTrace($('bTrace'), cur.t, [{ v: cur.t.ref.v, col: css('--red') }], null, true, 'Speed, km/h'); drawHills(cur.t); bRadar(); });
  const boot = d => { S = (d && d.S) || load() || newSeason(); home(); makeTracks(() => {}); requestAnimationFrame(frame); };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
