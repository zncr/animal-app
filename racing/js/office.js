/* The manager's office: founding a team, contracts, the transfer market, young drivers, the pit crew,
 * buildings and the record book. Everything here is a page that reads the saved season and changes it.
 * `app` is what the season file lends it: S (the season), save, redraw and a few small helpers. */
(function () {
  'use strict';
  const RM = window.RM, $ = id => document.getElementById(id), m1 = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1) + 'm', m2 = v => v.toFixed(2) + 'm', team = i => RM.TEAMS[i];
  const safe = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Names end up in many places on the page, so only plain characters are let in.
  RM.cleanName = s => String(s || '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/'/g, '’').replace(/\s+/g, ' ').trimStart().slice(0, 20);
  const seg = (key, names, v, off) => `<span class="seg" data-key="${key}">${names.map((n, i) => `<button data-i="${i}" aria-pressed="${i === v}" ${off ? 'disabled' : ''}>${n}</button>`).join('')}</span>`;
  const bar = (v, lo, hi) => `<u class="bar1"><i style="width:${Math.round(Math.max(4, Math.min(100, (v - lo) / (hi - lo) * 100)))}%"></i></u>`, sw = t => `<i class="sw" style="background:${t.col}"></i>`, p100 = v => Math.round(v * 100), seasons = n => n === 1 ? '1 season' : n + ' seasons', times = (n, a, b) => n === 1 ? '1 ' + a : n + ' ' + b;
  const PAINT = ['#d3122a', '#f47a00', '#e8c400', '#7ab648', '#1f7a3d', '#0fa3a3', '#2f86d1', '#1c3fae', '#7a3fc4', '#e05a9b', '#8c1d40', '#7d4f2a', '#a9b2ba', '#25282b', '#f4f2ec'];
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), apart = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const NAMES = ['Red Kite', 'Longshore', 'Atlas Works', 'Northgate', 'Silver Birch', 'Fenwick', 'Highwater', 'Bright Arrow', 'Lantern', 'Oxbow'];

  RM.office = function (app) {
    const O = {}, S = () => app.S, year = () => app.S.year + app.S.past, own = () => app.S.team, F = () => app.S.dev[app.S.team];
    let hiring = -1, years = 2, again = -1, sort = 0, F0 = null;

    // What a driver's speed is worth on the road, against somebody else's
    const worth = v => Math.abs(v * RM.SKILL) < 0.05 ? 'As fast as' : `${Math.abs(v * RM.SKILL).toFixed(1)} s a lap ${v > 0 ? 'faster than' : 'slower than'}`, usual = P => P.seats.reduce((a, k) => a + P.people[k].skill, 0) / P.seats.length;

    /* ---------- founding a team ---------- */
    // The two seats belong to the team that has just closed, so its drivers are free to sign as well.
    const pool = () => { const P = S().P; return P.seats.slice(18).map(k => ({ key: k, d: P.people[k], seat: -1, team: null, fee: RM.freeFee(P.people[k]) })).concat(RM.market(P, 9, 10).filter(q => !q.no)).sort((a, b) => b.d.skill - a.d.skill); };
    const bill = () => F0.pick.reduce((a, q) => a + q.fee, 0);
    O.found = function () {
      const s = S(), L = pool().filter(q => q.team === null).sort((a, b) => b.d.skill - a.d.skill || a.fee - b.fee), was = team(9), c = s.W.champs[s.W.champs.length - 1];
      F0 = { name: NAMES[s.seed % NAMES.length], col: PAINT.slice(0, 12).sort((a, b) => Math.min(...RM.TEAMS.slice(0, 9).map(t => apart(t.col, b))) - Math.min(...RM.TEAMS.slice(0, 9).map(t => apart(t.col, a))))[0], alt: '#f4f2ec', pick: L.slice(1, 3).map(q => Object.assign({ n: 2 }, q)), was: was.name }; if (apart(F0.col, F0.alt) < 120) F0.alt = '#25282b';
      $('fdText').textContent = `${RM.PAST} seasons have been raced without you. ${c[1]} is the champion, driving for ${c[2]}. ${was.name} finished at the back once too often and closed, so there is one empty garage at the end of the pit lane. It is yours, along with ${m1(RM.START_BUDGET)}.`;
      $('fdName').value = F0.name; paint(); crew(); $('fdGo').textContent = `Start season ${year()}`;
    };
    function paint() {
      const box = (id, v) => { $(id).innerHTML = PAINT.map(c => `<button data-c="${c}" aria-pressed="${c === v}" aria-label="Colour ${c}" style="background:${c}"></button>`).join('') + `<label class="any"><input type="color" value="${v}"><span>Other</span></label>`; }; box('fdCol', F0.col); box('fdAlt', F0.alt);
      const cv = $('fdCar'), d = Math.min(2, devicePixelRatio || 1); cv.width = 460 * d; cv.height = 190 * d; const g = cv.getContext('2d'); g.scale(d, d); g.translate(225, 95); g.scale(80, 80); RM.drawCar(g, { tyre: { c: 'S' }, id: 0 }, { col: F0.col, alt: F0.alt }, null);
      const near = RM.TEAMS.slice(0, 9).find(t => apart(t.col, F0.col) < 60), taken = RM.TEAMS.slice(0, 9).some(t => t.name.toLowerCase() === F0.name.trim().toLowerCase()), blank = !F0.name.trim();
      $('fdWarn').textContent = blank ? 'Your team needs a name.' : taken ? 'Another team on the grid already has that name.' : near ? `That is close to ${near.name}’s colour, so your cars may be hard to tell apart.` : ''; go(blank || taken);
    }
    function go(bad) { $('fdGo').disabled = bad || F0.pick.length !== 2 || bill() > RM.START_BUDGET; }
    function crew() {
      const L = pool(), mid = usual(S().P), left = RM.START_BUDGET - bill(), names = F0.pick.map(q => q.d.name); $('fdMoney').innerHTML = `${names.length ? `Signing <b>${names.join('</b> and <b>')}</b>. ` : ''}${names.length < 2 ? `Choose ${names.length ? 'one more driver' : 'two drivers'}. ` : ''}That leaves <b>${m1(left)}</b> for the car, and costs ${m2(F0.pick.reduce((a, q) => a + RM.wage(q.d, q.n), 0))} in wages each race.`; $('fdMoney').classList.toggle('warn', left < 0);
      $('fdYears').innerHTML = `Contract length ${seg('fy', ['1', '2', '3'], years - 1)} seasons`;
      $('fdList').innerHTML = `<table><thead><tr><th>Driver</th><th class="opt">Now at</th><th class="n opt">Age</th><th class="n">Speed</th><th class="n opt">Steady</th><th class="n">Fee</th><th class="n">Wage</th><th></th></tr></thead><tbody>${L.map(q => { const on = F0.pick.find(x => x.key === q.key), n = Math.min(RM.longest(q.d), on ? on.n : years); return `<tr class="${on ? 'me' : ''}"><td>${q.team === null ? '' : sw(team(q.team))}${q.d.name}<small>${worth(q.d.skill - mid)} average</small></td><td class="opt">${q.team === null ? 'Free' : team(q.team).name}</td><td class="n opt">${q.d.age}</td><td class="n">${p100(q.d.skill)}</td><td class="n opt">${p100(q.d.steady)}</td><td class="n">${m1(q.fee)}</td><td class="n">${m2(RM.wage(q.d, n))}</td><td class="n"><button data-pick="${q.key}" aria-pressed="${!!on}" ${!on && F0.pick.length > 1 ? 'disabled' : ''}>${on ? 'Chosen' : 'Choose'}</button></td></tr>`; }).join('')}</tbody></table>`;
      paintGo();
    }
    const paintGo = () => { const n = F0.name.trim(); go(!n || RM.TEAMS.slice(0, 9).some(t => t.name.toLowerCase() === n.toLowerCase())); };
    $('fdName').oninput = e => { const v = RM.cleanName(e.target.value); if (v !== e.target.value) e.target.value = v; F0.name = v; paint(); };
    for (const [id, key] of [['fdCol', 'col'], ['fdAlt', 'alt']]) { $(id).onclick = e => { const b = e.target.closest('button'); if (b) { F0[key] = b.dataset.c; paint(); } }; $(id).onchange = e => { if (e.target.type === 'color') { F0[key] = e.target.value; paint(); } }; }
    $('found').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !b.parentElement) return; if (b.parentElement.dataset.key === 'fy') { years = +b.dataset.i + 1; F0.pick.forEach(q => { q.n = Math.min(years, RM.longest(q.d)); }); return crew(); }
      if (b.dataset.pick) { const k = b.dataset.pick, i = F0.pick.findIndex(q => q.key === k); if (i >= 0) F0.pick.splice(i, 1); else if (F0.pick.length < 2) F0.pick.push(Object.assign({ n: years }, pool().find(q => q.key === k))); const y = $('fdList').scrollTop; crew(); $('fdList').scrollTop = y; return; }
      if (b.id !== 'fdGo') return; const s = S(), P = s.P, hold = P.seats.slice(18); let pick = F0.pick.slice(); if (pick[0].key === hold[1] || pick[1].key === hold[0]) pick = [pick[1], pick[0]];
      const todo = pick.map((q, i) => ({ q, seat: 18 + i })).sort((a, b) => (b.q.team === null) - (a.q.team === null)); s.money = RM.START_BUDGET - bill();      // free drivers first, or a rival who loses one might take them
      for (const { q, seat } of todo) { if (P.seats[seat] !== q.key) RM.sign(P, seat, q.key, q.n); else { const d = q.d; d.left = Math.min(q.n, RM.longest(d)); d.wage = RM.wage(d, d.left); d.morale = 0.8; } }
      Object.assign(s.teams[9], { name: F0.name.trim(), col: F0.col, alt: F0.alt, since: year(), crew: 0.68, sure: 0.68 }); s.founded = true; s.heads = [`${s.teams[9].name} join the grid for season ${year()}, in place of ${F0.was}.`]; RM.setTeams(s.teams); RM.seat(P); app.save(); app.start();
    });

    /* ---------- drivers ---------- */
    const dealText = d => d.left === undefined ? '' : `${d.left <= 1 ? 'Ends this season' : d.left === 2 ? 'This season and next' : 'This season and two more'}, ${m2(d.wage)} a race`, races = () => S().rounds - S().round;
    const past = d => { const q = S().W.drv[d.name]; return q ? `${times(q[1], 'win', 'wins')}, ${times(q[2], 'podium', 'podiums')}${q[0] ? `, ${times(q[0], 'title', 'titles')}` : ''}, racing since season ${q[6]}` : 'No races yet'; };
    O.drivers = function () {
      const s = S(), P = s.P, D = app.standings().drivers, over = app.over(), rank = app.pull(), mid = usual(P);
      $('squad').innerHTML = [0, 1].map(k => {
        const key = P.seats[own() * 2 + k], d = P.people[key], p = D.find(q => q.k === key), ask = again === k && d.left <= 1 ? [1, 2, 3].filter(n => n < 2 || n <= RM.longest(d)).map(n => [n, RM.renewal(d, rank, n)]) : null;
        return `<div class="box"><header><h3>${d.name}</h3><span class="note">Age ${d.age}${s.round && p ? `, ${times(p.p, 'point', 'points')}` : ''}</span></header>
        <dl class="traits"><dt>Speed</dt><dd>${bar(d.skill, 0.65, 1)}<b>${p100(d.skill)}</b></dd><dt>Pace</dt><dd>${worth(d.skill - mid)} the average driver</dd><dt>Consistency</dt><dd>${bar(d.steady, 0.65, 1)}<b>${p100(d.steady)}</b></dd><dt>Form</dt><dd>${RM.formWord(d.form)}</dd><dt>Morale</dt><dd>${RM.moraleWord(d.morale)}</dd>${d.rival && d.heat >= 1 ? `<dt>Rival</dt><dd>${app.nameOf(d.rival)}</dd>` : ''}<dt>Contract</dt><dd class="${d.left <= 1 ? 'warn' : ''}">${dealText(d)}</dd><dt>Career</dt><dd>${past(d)}</dd></dl>
        <div class="row">${d.left <= 1 ? `<button data-again="${k}" aria-expanded="${again === k}" ${over ? 'disabled' : ''}>${again === k ? 'Not now' : 'Offer a new contract'}</button>` : ''}<button data-hire="${k}" aria-expanded="${hiring === k}" ${over ? 'disabled' : ''}>${hiring === k ? 'Close the list' : 'Look for a replacement'}</button></div>
        ${ask ? ask[0][1].no ? `<p class="note">${d.name} will not sign: ${ask[0][1].no.toLowerCase()}.</p>` : `<div class="offers"><p class="note">After this season, for how long?</p>${ask.map(([n, q]) => `<button data-renew="${k}" data-n="${n}">${seasons(n)}, ${m2(q.wage)} a race</button>`).join('')}</div>` : ''}</div>`;
      }).join('');
      const el = $('market'); el.hidden = hiring < 0; if (hiring >= 0) {
        const old = P.people[P.seats[own() * 2 + hiring]], off = RM.payOff(old, races()), L = RM.market(P, own(), rank);
        el.innerHTML = `<div class="row between"><p class="note">Who could replace ${old.name}? Ending their contract costs ${m1(off)} on top of the fee. You have ${m1(s.money)}. Free drivers are cheapest.</p><p>Contract length ${seg('my', ['1', '2', '3'], years - 1)} seasons</p></div><div class="scroll tall"><table><thead><tr><th>Driver</th><th class="opt">Now at</th><th class="n opt">Age</th><th class="n">Speed</th><th class="n opt">Consistency</th><th class="opt">Form</th><th class="n">Fee</th><th class="n">Wage</th><th></th></tr></thead><tbody>${L.map(q => `<tr><td>${q.team === null ? '' : sw(team(q.team))}${q.d.name}<small>${worth(q.d.skill - old.skill)} ${old.name.split(' ').pop()}</small></td><td class="opt">${q.team === null ? 'Free' : `${team(q.team).name}, ${seasons(q.d.left || 1)}`}</td><td class="n opt">${q.d.age}</td><td class="n">${p100(q.d.skill)}</td><td class="n opt">${p100(q.d.steady)}</td><td class="opt">${RM.formWord(q.d.form)}</td><td class="n">${m1(q.fee)}</td><td class="n">${m2(RM.wage(q.d, Math.min(years, RM.longest(q.d))))}</td><td class="n">${q.no ? `<span class="note">${q.no}</span>` : `<button data-sign="${q.key}" ${q.fee + off > s.money ? 'disabled' : ''}>Sign</button>`}</td></tr>`).join('')}</tbody></table></div>`;
      } else el.innerHTML = '';
      juniors();
    };
    function juniors() {
      const s = S(), P = s.P, J = P.juniors || [], over = app.over(), two = [0, 1].map(k => P.people[P.seats[own() * 2 + k]]), last = q => q.name.split(' ').pop(), left = races(), run = s.run, reach = d => `${p100(d.seen[0])} to ${p100(d.seen[1])}`, set = !!s.grid;
      $('juniors').innerHTML = `<h2>Young drivers</h2><p class="note">You can have ${RM.JUNIORS} juniors. They race in the junior series every weekend for ${m1(0.1)} a race and get better as they go. A practice run in your car teaches them most, but the driver who sits out starts the weekend a little rusty.</p>
        ${J.length ? `<div class="squad">${J.map(k => { const d = P.people[k], at = run && run.key === k ? run.seat + 1 : 0; return `<div class="box"><header><h3>${d.name}</h3><span class="note">Age ${d.age}</span></header><dl class="traits"><dt>Speed now</dt><dd>${bar(d.skill, 0.65, 1)}<b>${p100(d.skill)}</b></dd><dt>Could reach</dt><dd>${reach(d)}</dd><dt>Results</dt><dd>${d.runs && d.runs.length ? d.runs.map(n => 'P' + n).join(', ') : 'No races yet'}</dd></dl>
          ${over ? '' : `<p class="lab2">Practice at race ${s.round + 1}</p>${`<div class="seg" data-key="run" data-j="${k}">${['Not this time', 'For ' + last(two[0]), 'For ' + last(two[1])].map((n, i) => `<button data-i="${i}" aria-pressed="${at === i}" ${set ? 'disabled' : ''}>${n}</button>`).join('')}</div>`}<p class="lab2">Give them a race seat for two seasons</p><div class="row">${two.map((d2, i) => { const c = RM.payOff(d2, left); return `<button data-up="${k}" data-seat="${i}" ${c > s.money || set ? 'disabled' : ''}>Replace ${last(d2)}, ${m1(c)}</button>`; }).join('')}<button data-drop="${k}">Let go</button></div>`}</div>`; }).join('')}</div>` : ''}
        ${(P.scouts || []).filter(k => !J.includes(k)).length ? `<h3 class="gap">Teenagers your scouts have found</h3><div class="scroll"><table><thead><tr><th>Driver</th><th class="n">Age</th><th class="n">Speed</th><th class="n">Could reach</th><th class="n">Fee</th><th></th></tr></thead><tbody>${P.scouts.filter(k => !J.includes(k)).map(k => { const d = P.people[k], c = RM.juniorFee(d); return `<tr><td>${d.name}</td><td class="n">${d.age}</td><td class="n">${p100(d.skill)}</td><td class="n">${reach(d)}</td><td class="n">${m1(c)}</td><td class="n"><button data-junior="${k}" ${J.length >= RM.JUNIORS || c > s.money || over ? 'disabled' : ''}>Sign</button></td></tr>`; }).join('')}</tbody></table></div>` : ''}`;
    }
    const news = t => { const s = S(); s.heads.unshift(t); s.heads.length = Math.min(9, s.heads.length); };
    const seated = () => { S().grid = null; app.dropRace(); hiring = again = -1; app.save(); app.redraw(); };
    $('drivers').onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const s = S(), P = s.P, d = b.dataset, box = b.parentElement;
      if (d.hire) { hiring = hiring === +d.hire ? -1 : +d.hire; again = -1; return O.drivers(); } if (d.again) { again = again === +d.again ? -1 : +d.again; hiring = -1; return O.drivers(); }
      if (box.dataset.key === 'my') { years = +d.i + 1; const y = $('market').querySelector('.tall').scrollTop; O.drivers(); $('market').querySelector('.tall').scrollTop = y; return; }
      if (box.dataset.key === 'run') { s.run = +d.i ? { key: box.dataset.j, seat: +d.i - 1 } : null; app.save(); return O.drivers(); }
      if (d.renew) { const q = P.people[P.seats[own() * 2 + +d.renew]]; if (RM.renewal(q, app.pull(), +d.n).no) return; RM.renew(q, +d.n); news(`${q.name} signs again, for ${seasons(+d.n)} after this one.`); again = -1; app.save(); return app.redraw(); }
      if (d.junior) { const q = P.people[d.junior], c = RM.juniorFee(q); if (c > s.money || P.juniors.length >= RM.JUNIORS) return; s.money -= c; P.juniors.push(d.junior); news(`${q.name}, ${q.age}, joins your junior team.`); app.save(); return app.redraw(); }
      if (d.drop) { P.juniors = P.juniors.filter(k => k !== d.drop); if (!P.scouts.includes(d.drop)) P.scouts.push(d.drop); if (s.run && s.run.key === d.drop) s.run = null; app.save(); return app.redraw(); }
      if (d.up) { const seat = own() * 2 + +d.seat, old = P.people[P.seats[seat]], c = RM.payOff(old, races()); if (c > s.money) return; s.money -= c; RM.sign(P, seat, d.up, 2); P.scouts = P.scouts.filter(k => k !== d.up); if (s.run) s.run = null; news(`${P.people[d.up].name} steps up from the junior series to race for you, replacing ${old.name}.`); return seated(); }
      if (!d.sign) return; const q = RM.market(P, own(), app.pull()).find(x => x.key === d.sign), seat = own() * 2 + hiring, old = P.people[P.seats[seat]], c = RM.payOff(old, races()); if (!q || q.no || q.fee + c > s.money) return;
      const moved = RM.sign(P, seat, q.key, years); s.money -= q.fee + c; if (s.run) s.run = null; news(`${q.d.name} signs for ${team(own()).name}, replacing ${old.name}${moved ? `. ${P.people[moved].name} takes the empty seat at ${team(q.team).name}` : ''}.`); seated();
    };

    /* ---------- pit crew and buildings ---------- */
    const place = n => n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || Math.floor(n % 100 / 10) === 1 ? 0 : n % 10]);
    O.works = function () {
      const s = S(), el = $('works'), f = F(), me = RM.CARS[own()], rank = k => RM.CARS.filter(c => c[k] > me[k] + 1e-9).length + 1, slip = RM.stopSlips(me); el.hidden = app.over(); if (el.hidden) return;
      el.innerHTML = `<div class="cols"><div><h3>Pit crew</h3><dl class="traits"><dt>Speed</dt><dd>${bar(me.crew, 0.5, 1.08)}<b>${p100(me.crew)}</b></dd><dt>Clean stops</dt><dd>${bar(me.sure, 0.5, 1.02)}<b>${p100(me.sure)}</b></dd></dl><p>A short stop takes them about ${RM.stopMean(me).toFixed(1)} s, ${rank('crew') === 1 ? 'the best' : place(rank('crew')) + ' best'} in the pit lane. Something goes wrong in ${slip < 0.034 ? 'very few' : `1 stop in ${Math.round(1 / slip)}`}.</p>
        <p class="note">People you put on the pit crew make it quicker and surer. With nobody on it, it slowly gets worse.</p></div>
        <div><h3>Buildings</h3><p class="note">Paid for in cash, outside the cost cap. They keep working season after season, and cost ${m2(RM.SITE_RUN)} a race to run for each level.${RM.SITES.some(q => !RM.building(f, q.key) && s.money > RM.siteCost(q.key, RM.level(f, q.key)) + 4 * f.people * RM.PAY) ? ' <b>You have enough to build and still pay everyone for four races.</b>' : ''}</p><ul class="jobs">${RM.SITES.map(q => { const lv = RM.level(f, q.key), wait = RM.building(f, q.key), c = RM.siteCost(q.key, lv); return `<li><div><h4>${q.name}${lv ? `, level ${lv}` : ''}</h4><p>${q.text}.</p></div>${wait ? `<span class="note">Level ${lv + 1} opens in ${wait === 1 ? '1 race' : wait + ' races'}</span>` : c === undefined ? '<span class="note">Finished</span>' : `<button class="wide" data-site="${q.key}" ${s.money < c ? 'disabled' : ''}>Build level ${lv + 1}, ${m1(c)}<small>Opens in ${RM.SITE_TIME} races</small></button>`}</li>`; }).join('')}</ul></div></div>`;
    };
    $('works').onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const s = S(), f = F(); if (b.dataset.site) { const k = b.dataset.site; if (RM.building(f, k) || s.money < RM.siteCost(k, RM.level(f, k))) return; s.money -= RM.build(f, k); } app.save(); app.redraw();
    };

    /* ---------- the record book ---------- */
    const COLS = ['Titles', 'Wins', 'Podiums', 'Poles'];
    O.book = function () {
      const s = S(), W = s.W, now = new Set(RM.SEATS.map(d => d.name)), T = app.tracks, mine = n => s.teams.some((t, i) => i === own() && t.name === n), who = n => `${n}${now.has(n) ? ' <span class="dot" title="Racing now"></span>' : ''}`;
      const D = RM.bookTop(W, 'drv', sort, 12), Q = RM.bookTop(W, 'tm', 1, 10), C = W.circ.slice().sort((a, b) => (b.last || 0) - (a.last || 0) || a.from - b.from), rec = c => { const i = (s.cal || []).findIndex(q => q.n === c.n && q.s === c.s), t = i >= 0 && T()[i]; return c.rec ? (c.rec.t || t ? RM.lapTimeText(RM.lapRecord(c.rec, t)) + ', ' : '') + `${c.rec.who} (${c.rec.y})` : ''; }, most = c => { const q = Object.entries(c.c).sort((a, b) => b[1] - a[1])[0]; return q ? `${q[0]}, ${q[1]}` : ''; };
      $('bookBody').innerHTML = `
        ${W.own.length ? `<h2>Your career</h2><div class="scroll"><table><thead><tr><th>Season</th><th>Team</th><th class="n">Finished</th><th class="n">Points</th><th class="n">Wins</th><th>Awards</th></tr></thead><tbody>${W.own.slice().reverse().map(q => `<tr><td>${q[0]}</td><td>${safe(q[1])}</td><td class="n">P${q[2]}</td><td class="n">${q[3]}</td><td class="n">${q[4]}</td><td>${q[5] || ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
        <div class="cols"><div><div class="row between"><h2>Drivers</h2>${seg('sort', COLS, sort)}</div><div class="scroll"><table><thead><tr><th>Driver</th><th class="n">${COLS[sort]}</th><th class="n opt">Starts</th><th class="n">Seasons</th></tr></thead><tbody>${D.map(([n, q], i) => `<tr><td>${i + 1}. ${who(n)}</td><td class="n"><b>${q[sort]}</b></td><td class="n opt">${q[4]}</td><td class="n">${q[6]} to ${q[7]}</td></tr>`).join('')}</tbody></table></div><p class="note"><span class="dot"></span> Racing now</p></div>
        <div><h2>Teams</h2><div class="scroll"><table><thead><tr><th>Team</th><th class="n">Team titles</th><th class="n opt">Drivers’ titles</th><th class="n">Wins</th><th class="n opt">Seasons</th></tr></thead><tbody>${Q.map(([n, q], i) => `<tr class="${mine(n) ? 'me' : ''}"><td>${i + 1}. ${safe(n)}</td><td class="n"><b>${q[1]}</b></td><td class="n opt">${q[0]}</td><td class="n">${q[2]}</td><td class="n opt">${q[3]} to ${q[4]}</td></tr>`).join('')}</tbody></table></div></div></div>
        <h2>Champions</h2><div class="scroll tall big"><table><thead><tr><th class="n">Season</th><th>Champion</th><th>Team</th><th class="n opt">Points</th><th class="opt">Best team</th><th class="opt">Driver of the year</th><th class="opt">Best rookie</th><th class="opt">Fastest pit crew</th></tr></thead><tbody>${W.champs.slice().reverse().map(c => `<tr class="${mine(c[2]) ? 'me' : ''}"><td class="n">${c[0]}</td><td>${who(c[1])}</td><td>${safe(c[2])}</td><td class="n opt">${c[3] || ''}</td><td class="opt">${safe(c[4] || '')}</td><td class="opt">${c[5] || ''}</td><td class="opt">${c[6] || ''}</td><td class="opt">${safe(c[7] || '')}</td></tr>`).join('')}</tbody></table></div>
        ${W.champs.some(c => c[8]) ? `<h2>Overtakes of the season</h2><ul class="log">${W.champs.filter(c => c[8]).reverse().slice(0, 12).map(c => `<li><b>Season ${c[0]}</b> ${c[8]}</li>`).join('')}</ul>` : ''}
        <h2>Circuits</h2><div class="scroll"><table><thead><tr><th>Circuit</th><th class="n opt">Since</th><th>Lap record</th><th class="opt">Most wins</th><th>Last winner</th></tr></thead><tbody>${C.filter(c => c.w.length).map(c => { const w = c.w[c.w.length - 1]; return `<tr><td>${c.n}</td><td class="n opt">${c.from}</td><td>${rec(c)}</td><td class="opt">${most(c)}</td><td>${w[1]} (${w[0]})</td></tr>`; }).join('')}</tbody></table></div><p class="note">The number in brackets is the season. Times from before your first season appear once the circuit is on your calendar.</p>`;
    };
    $('bookBody').onclick = e => { const b = e.target.closest('button'); if (b && b.parentElement.dataset.key === 'sort') { sort = +b.dataset.i; O.book(); const q = $('bookBody').querySelector(`[data-key=sort] [data-i="${sort}"]`); if (q) q.focus({ preventScroll: true }); } };
    O.close = () => { hiring = again = -1; };
    return O;
  };
})();
