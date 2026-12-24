/* The young golfers on the page: the window when a child has done well, their page under Club, tournaments to watch shot by shot, and the trophy cabinet. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    icon = GT.icon,
    { V, A, m, btn, meter, fold, mug, beep, oops } = P.parts;
  const short = k => safe(GT.kidShort(k)),
    level = k => Math.round(GT.kidLevel(k)),
    par = n => (n === 0 ? 'level' : n > 0 ? `+${n}` : `−${-n}`),
    days = n => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`),
    place = n => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n] || `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`,
    KEYS = Object.keys(GT.ABS);
  // A face for a window: the canvases are painted when the window opens.
  const shots = [];
  const face = (look, size) => `<canvas class="mug" data-kidface="${shots.push(look) - 1}" width="${size * 2}" height="${size * 2}" style="width:${size}px;height:${size}px;flex:none;border-radius:50%;background:#cfeaf7"></canvas>`;
  function faces(box) {
    for (const c of box.querySelectorAll('canvas[data-kidface]')) {
      const g = c.getContext('2d'),
        s = c.width;
      g.save();
      g.translate(s / 2, s * 1.86);
      GT.drawPerson(g, shots[+c.dataset.kidface], s * 1.55, { face: 0.35 });
      g.restore();
    }
  }
  const TONES = ['#c8793a', '#c8793a', '#c9d3da', '#ffd23f', '#ffd23f'];
  const cup = (big, size, world) => `<svg viewBox="0 0 48 56" width="${size}" height="${Math.round(size * 1.17)}" aria-hidden="true"><path d="M13 10H5c0 9 4 14 11 15M35 10h8c0 9-4 14-11 15" fill="none" stroke="#1c2b33" stroke-width="3" stroke-linecap="round"/><path d="M11 5h26v12c0 10-5 16-13 16S11 27 11 17z" fill="${TONES[big]}" stroke="#1c2b33" stroke-width="2.500" stroke-linejoin="round"/><path d="M16 9h4v13c-3-3-4-6-4-9z" fill="#fff" opacity=".6"/><path d="M21 33h6v7h-6z" fill="${TONES[big]}" stroke="#1c2b33" stroke-width="2"/><path d="M12 40h24v11H12z" fill="${big > 2 ? '#0f7c78' : '#8c6440'}" stroke="#1c2b33" stroke-width="2.500" stroke-linejoin="round"/>${world ? '<circle cx="24" cy="17" r="7" fill="#4fb7e6" stroke="#1c2b33" stroke-width="1.800"/><path d="M19 15q3-4 6-1t-2 5-3 2zM26 20l3-2" fill="#6ecb63" stroke="#6ecb63"/>' : ''}</svg>`;

  /* ---------- their page ---------- */
  let shown = null;
  const bars = (k, W) => {
    const L = GT.kidLessons(W),
      F = GT.kidFocus(k);
    return `<div class="abil">${KEYS.map(q => `<div class="${q === F ? 'on' : ''}"><span>${GT.ABS[q].name}</span><span class="meter"><i style="width:${k.ab[q].toFixed(0)}%"></i><u style="left:${GT.kidReach(W, k, q).toFixed(0)}%"></u></span><b class="num">${Math.round(k.ab[q])}</b><small title="How much your course teaches">${'●'.repeat(1 + Math.min(2, Math.floor(L[q] * 3)))}</small></div>`).join('')}</div>`;
  };
  const road = k => `<ol class="road">${GT.KID_STAGES.map((s, i) => `<li class="${i < k.stage ? 'done' : i === k.stage ? 'here' : ''}"><i>${i < k.stage ? icon('check') : i + 1}</i><small>${s.short}</small></li>`).join('')}</ol>`;
  const spirits = k => (k.joy > 82 ? 'On top of the world' : k.joy > 64 ? 'Happy' : k.joy > 48 ? 'All right' : k.joy > 32 ? 'A bit low' : 'Miserable'),
    shape = k => (k.form > 0.45 ? 'in great form' : k.form > 0.15 ? 'in good form' : k.form > -0.2 ? 'playing as usual' : k.form > -0.5 ? 'out of form' : 'badly out of form');
  const cardOf = k => `<button class="kidrow" data-act="kidsee" data-v="${k.id}">${mug(GT.kidLook(k), 48)}<span class="grow"><b>${safe(k.name)}</b><small>${GT.kidAge(k)} years old, ${GT.KID_STAGES[k.stage].name.toLowerCase()}</small></span><span class="lvl"><b>${level(k)}</b><small>level</small></span></button>`;
  const theirs = L => `<section><h3>The others</h3>${L.map(q => cardOf(q)).join('')}</section>`;
  function tour() {
    const T = GT.kidTable();
    if (!T.length) return '';
    const K = GT.kids(),
      mine = T.findIndex(q => q.kidId === K.on),
      L = T.slice(0, 6).concat(mine > 5 ? [T[mine]] : []);
    return `<section><h3>World Golf Tour, after ${GT.plural(K.tour.done, 'event')} of 5</h3><div class="list">${L.map(q => `<div class="${q.kidId ? 'mine' : ''}"><b class="num">${T.indexOf(q) + 1}</b><span class="grow">${safe(q.name)}</span><b class="num">${q.pts}</b></div>`).join('')}</div></section>`;
  }
  V.club.kids = function () {
    const W = GT.W,
      S = GT.S;
    if (!GT.kidsOn()) return '<p class="lead">There is no time for young golfers in a challenge. They are waiting for you at your own club.</p>';
    const K = GT.kids(),
      k = GT.kidOf(shown) || GT.leadOf(),
      cups = GT.career().cups;
    if (!k)
      return `<p class="lead">Sooner or later a child will come to play here and turn out to be good.</p><p>${GT.openHoles(W).length < 3 ? 'Open three holes, and they will find you.' : 'One of them is bound to turn up in the next few days.'} You choose whom to look after. They learn what your course teaches, go to tournaments, and may end up on the World Golf Tour.</p>${cabinet(cups)}`;
    const on = k.id === K.on,
      Q = GT.KID_STAGES[k.stage],
      next = GT.kidCup(k),
      Pl = GT.VENUES[next.place],
      gear = GT.gearNext(k),
      here = GT.golfers.find(g => g.kidId === k.id && g.group && g.group.state !== 'home'),
      T = GT.kidTeaching(W),
      fit = GT.kidFits(k, next.place),
      ask = on && GT.kidAsk(),
      others = K.list.filter(q => q !== k);
    const gifts = `Best at ${GT.ABS[k.good].name.toLowerCase()}. ${GT.ABS[k.bad].name} does not come easily.`;
    return `<div class="kidtop">${mug(GT.kidLook(k), 88)}<div><h3>${safe(k.name)}</h3><p class="dim">${GT.kidAge(k)} years old, level ${level(k)}. ${on ? 'You look after them.' : 'You are keeping an eye on them.'}</p><p><b>${GT.KID_TRAITS[k.trait].name}.</b> ${GT.KID_TRAITS[k.trait].line}</p></div></div>
      ${ask ? `<div class="top1"><h3>${safe(ask.title)}</h3><p>${safe(ask.text)}</p><div class="wrap">${btn('kidsay', 'a', safe(ask.a), 'small main')}${btn('kidsay', 'b', safe(ask.b), 'small')}</div></div>` : ''}
      ${road(k)}<p>${k.titles ? `<b>${k.titles === 1 ? 'World champion' : `World champion ${k.titles} times`}.</b> ` : ''}${k.stage < 4 ? `${Math.min(k.pts, Q.need)} of ${Q.need} points towards the ${GT.KID_STAGES[k.stage + 1].name === 'Professional' ? 'professionals' : GT.KID_STAGES[k.stage + 1].name.replace(/^[CN]/, c => c.toLowerCase())}.` : 'Nobody plays anywhere higher than this.'} ${spirits(k)}, and ${shape(k)}.</p>${k.stage < 4 ? meter((Math.min(k.pts, Q.need) / Q.need) * 10) : ''}
      <section class="nextcup"><h3>${safe(next.cup)}</h3><p>${days(K.ev - S.day).replace(/^./, c => c.toUpperCase())}, against ${next.of - 1} others over ${next.holes} holes. The course is ${Pl.says}. ${fit > 2.5 ? `That suits ${short(k)}.` : fit < -2.5 ? `That does not suit ${short(k)}.` : ''}</p></section>
      <div class="wrap">${here ? btn('kidshow', k.id, 'Watch them practise', 'small') : ''}${btn('kidplay', k.id, 'Play a round', 'small')}${on ? '' : btn('kidlead', k.id, `Look after ${short(k)}`, 'small main')}</div>
      ${others.length ? theirs(others) : ''}
      <section><h3>What they can do</h3>${bars(k, W)}<p class="dim"><small>The dots show how much your course teaches, and the mark how far it could take them. ${gifts}</small></p></section>
      <section><h3>What to work on</h3><div class="wrap picks">${[['', 'The coach decides'], ...KEYS.map(q => [q, GT.ABS[q].name])].map(q => `<button class="small" data-act="kidfocus" data-v="${k.id}:${q[0]}" aria-pressed="${(k.focus || '') === q[0]}">${q[1]}</button>`).join('')}</div><p class="dim">${GT.ABS[GT.kidFocus(k)].tip}</p></section>
      <section><h3>Equipment</h3><div class="split" style="margin-top:6px"><span><b>${GT.GEAR[k.gear].name}</b><small class="dim" style="display:block">${GT.GEAR[k.gear].line}</small></span></div>${gear ? `<div class="split" style="margin-top:8px"><span><b>${gear.name}</b><small class="dim" style="display:block">${k.stage < gear.from ? `For the ${GT.KID_STAGES[gear.from].name.replace(/^[CN]/, c => c.toLowerCase())}, when they get there.` : gear.line}</small></span>${btn('kidgear', k.id, m(gear.cost), 'small', k.stage < gear.from || !GT.can(gear.cost))}</div>` : ''}${k.kit ? '' : `<div class="split" style="margin-top:8px"><span><b>A kit in your club’s colours</b><small class="dim" style="display:block">People will see where they come from.</small></span>${btn('kidkit', k.id, m(GT.KID_KIT), 'small', !GT.can(GT.KID_KIT))}</div>`}</section>
      ${tour()}
      ${K.rival && on ? `<section><h3>The rival</h3><div class="split" style="justify-content:flex-start;gap:10px;margin-top:6px">${mug(Object.assign({}, K.rival.look, { kid: GT.kidAge(k) < 14 }), 44)}<span><b>${safe(K.rival.name)}</b><small class="dim" style="display:block">${safe(K.rival.club)}. ${short(k)} has finished ahead ${GT.plural(K.rival.won, 'time')}, and behind ${GT.plural(K.rival.lost, 'time')}.</small></span></div></section>` : ''}
      ${k.res.length ? fold('How they have done', `<div class="list">${k.res.map(q => `<div><b class="num ${q.pos === 1 ? 'up' : ''}">${place(q.pos)}</b><span class="grow">${safe(q.cup)}<small>${GT.KID_STAGES[q.stage].name}, ${q.of} players</small></span><b class="num">${par(q.over)}</b></div>`).join('')}</div>`, GT.plural(k.wins, 'win')) : ''}
      ${fold('Who teaches them', `${T.why.map(w => `<div class="need"><b class="${w.up ? 'up' : 'down'}" style="width:22px;text-align:center">${w.up ? '+' : '−'}</b><span>${safe(w.text)}</span></div>`).join('')}`)}
      ${others.length ? '' : '<section><h3>Nobody else yet</h3><p class="dim">You can keep an eye on three more. When another child does well here, you will hear about it.</p></section>'}
      <div class="split"><span><b>Tournaments</b></span><span class="seg"><button data-act="kidshows" data-v="ask" aria-pressed="${K.show !== 'results'}">Ask me</button><button data-act="kidshows" data-v="results" aria-pressed="${K.show === 'results'}">Just tell me</button></span></div>
      ${cabinet(cups)}<div class="wrap">${btn('kiddrop', k.id, `Let ${short(k)} go`, 'small plain bad')}</div>`;
  };
  function cabinet(L) {
    return `<section><h3>Trophy cabinet</h3>${L.length ? `<div class="shelf">${L.slice(0, 24).map(q => `<div>${cup(q.big, 40, q.cup === 'The World Golf Tour')}<b>${safe(q.cup)}</b><small>${safe(q.who)}, year ${q.year}</small></div>`).join('')}</div>${L.length > 24 ? `<p class="dim">And ${L.length - 24} more in the cupboard.</p>` : ''}` : '<p class="dim">Empty, but somebody has dusted it.</p>'}</section>`;
  }
  const act = (v, f) => { const r = f(v); if (r && r.ok === false) oops(r.why); else beep('cash'); }; // prettier-ignore
  Object.assign(A, {
    kidsee: v => { shown = v; P.open('club', { tab: 'kids' }); const b = document.querySelector('#panel .body'); if (b) b.scrollTop = 0; }, // prettier-ignore
    kidlead: v => { const r = GT.leadKid(v); if (r.ok) { beep('star'); GT.note(`You look after ${r.kid.name} now.`, 'good'); } }, // prettier-ignore
    kidfocus: v => { const [id, q] = v.split(':'), k = GT.kidOf(id); if (k) k.focus = q || null; }, // prettier-ignore
    kidgear: v => act(v, GT.buyGear),
    kidkit: v => act(v, GT.buyKit),
    kidshows: v => { GT.kids().show = v; }, // prettier-ignore
    kidsay: v => { const r = GT.answerKid(v); if (r) said(r); }, // prettier-ignore
    kidshow: v => { const g = GT.golfers.find(q => q.kidId === v); if (!g) return oops('They have just gone home.'); if (GT.phone()) P.close(); GT.follow = g; GT.look(g.x, g.y, 1.2, 600); }, // prettier-ignore
    kidplay: v => { const k = GT.kidOf(v), i = GT.rivalsToPlay.findIndex(f => { try { return (f() || []).some(q => k && q.name === k.name && q.kind); } catch (e) { return false; } }); if (!GT.openHoles(GT.W).length) return oops('Open a hole first.'); if (k && i >= 0) GT.match.ask(`r${i}.${GT.rivalsToPlay[i]().findIndex(q => q.name === k.name)}`); }, // prettier-ignore
    kiddrop: v => { const k = GT.kidOf(v); if (k) GT.ask(`Let ${k.name} go?`, 'Another club will be glad to have them. They keep the trophies in your cabinet, and you will not see them again.', 'Let them go', () => { GT.dropKid(v); shown = null; P.refresh(); }); }, // prettier-ignore
  });
  // A line on the page of a golfer who is one of them.
  P.kidCard = g => (g.kidId && GT.kidsOn() && GT.kidOf(g.kidId) ? `<div class="wrap">${btn('kidsee', g.kidId, 'One of your young golfers', 'small main')}</div>` : '');

  /* ---------- a child has done well ---------- */
  const talking = () => GT.S && !GT.S.demo;
  GT.on('kidFound', ({ kid: k, card }) => {
    if (!talking()) return;
    const K = GT.kids(),
      n = card.reduce((a, c) => a + c[0], 0),
      best = card.slice().sort((a, b) => a[0] - a[1] - (b[0] - b[1]))[0],
      full = K.list.length > 3,
      firstOne = !K.list.length;
    const did = best[0] < best[1] ? `made a ${best[1] - best[0] === 1 ? 'birdie' : 'miracle'} on a par ${best[1]}` : best[0] === best[1] ? `played a par ${best[1]} in ${best[0]}, like a grown-up` : `got round ${GT.plural(card.length, 'hole')} in ${n}, and wanted to go again`;
    beep('star');
    GT.moment(
      `<header><h2>That child can play</h2></header><div class="body"><div class="kidtop">${face(k.look, 96)}<div><h3>${safe(k.name)}, ${GT.kidAge(k)}</h3><p>${did.replace(/^./, c => c.toUpperCase())}.</p></div></div>
      <p><b>${GT.KID_TRAITS[k.trait].name}.</b> ${GT.KID_TRAITS[k.trait].line}</p><p>Already good at <b>${GT.ABS[k.good].name.toLowerCase()}</b>. Level ${level(k)}${K.on ? `, and ${short(GT.leadOf())} is at ${level(GT.leadOf())}` : ''}.</p>
      <p class="dim">${firstOne ? 'Look after them, and they learn what your course teaches and go to tournaments, perhaps as far as the World Golf Tour.' : full ? 'You are watching three already, so one of those would have to go.' : `You would keep an eye on them. ${short(GT.leadOf())} stays the one you look after, unless you change your mind.`}</p>
      ${full ? `<label class="split"><span>Let go</span><select id="kidGo">${K.list.filter(q => q.id !== K.on).map(q => `<option value="${q.id}">${safe(q.name)}, level ${level(q)}</option>`).join('')}</select></label>` : ''}</div>
      <div class="foot stack"><button class="main" data-yes>${firstOne ? `Look after ${short(k)}` : `Keep an eye on ${short(k)}`}</button><button data-no>Not this time</button></div>`,
      box => {
        faces(box);
        const end = (yes, drop) => { const r = GT.pickKid(yes, drop); GT.shut(); if (r.ok && r.kid) { beep('cash'); GT.note(r.lead ? `You look after ${r.kid.name} now. Their first tournament is in two days.` : `You are keeping an eye on ${r.kid.name}.`, 'good'); P.refresh(); } }; // prettier-ignore
        box.querySelector('[data-yes]').onclick = () => end(true, full ? box.querySelector('#kidGo').value : undefined);
        box.querySelector('[data-no]').onclick = () => end(false);
      },
    );
  });
  GT.on('kidPassed', ({ kid: k, on }) => {
    if (!talking()) return;
    GT.moment(
      `<header><h2>Overtaken</h2></header><div class="body"><div class="versus"><div>${face(GT.kidLook(k), 84)}<b>${safe(k.name)}</b><small>level ${level(k)}, ${GT.KID_STAGES[k.stage].name.toLowerCase()}</small></div><div>${face(GT.kidLook(on), 84)}<b>${safe(on.name)}</b><small>level ${level(on)}, ${GT.KID_STAGES[on.stage].name.toLowerCase()}</small></div></div><p class="lead">You were only keeping an eye on ${short(k)}, who is now the better golfer. Whom do you look after?</p></div>
      <div class="foot stack"><button class="main" data-swap>${short(k)} from now on</button><button data-x>I stay with ${short(on)}</button></div>`,
      box => {
        faces(box);
        box.querySelector('[data-swap]').onclick = () => { GT.shut(); A.kidlead(k.id); P.refresh(); }; // prettier-ignore
      },
    );
  });

  /* ---------- little stories ---------- */
  const said = r => GT.moment(`<div class="body" style="padding-top:20px"><div class="kidtop">${face(GT.kidLook(r.kid), 72)}<p class="lead">${safe(r.text)}</p></div></div><div class="foot"><button class="main" data-x>Good</button></div>`, faces);
  GT.on('kidStory', q => {
    if (!talking() || !q) return;
    GT.moment(
      `<header><h2>${safe(q.title)}</h2></header><div class="body"><div class="kidtop">${face(GT.kidLook(q.kid), 88)}<p class="lead">${safe(q.text)}</p></div></div><div class="foot stack"><button data-say="a">${safe(q.a)}</button><button data-say="b">${safe(q.b)}</button></div>`,
      box => {
        faces(box);
        for (const b of box.querySelectorAll('[data-say]')) b.onclick = () => { beep('tap'); const r = GT.answerKid(b.dataset.say); GT.shut(); if (r) said(r); P.refresh(); }; // prettier-ignore
      },
    );
  });

  /* ---------- tournaments ---------- */
  const table = (rows, hole, K, few) => {
    const L = rows.map(p => ({ p, v: hole === null ? p.over : hole < 0 ? 0 : p.cum[hole] })).sort((a, b) => a.v - b.v || (hole === null ? rows.indexOf(a.p) - rows.indexOf(b.p) : 0));
    L.forEach((q, i) => { q.at = hole === null ? q.p.pos : i && L[i - 1].v === q.v ? L[i - 1].at : i + 1; }); // prettier-ignore
    const top = L.slice(0, few || 5),
      more = L.filter(q => (q.p.kidId || q.p.rival) && !top.includes(q));
    return `<div class="live">${top.concat(more).map(q => `<div class="${q.p.kidId ? (q.p.kidId === K.on ? 'mine' : 'ours') : q.p.rival ? 'riv' : ''}"><b class="num">${q.at}</b><span class="grow">${safe(q.p.name)}</span><b class="num ${q.v < 0 ? 'up' : ''}">${par(q.v)}</b></div>`).join('')}</div>`;
  };
  GT.on('kidCup', d => {
    if (!talking()) return;
    const K = GT.kids();
    for (const o of d.others) if (o.res.pos === 1 || o.up !== null) GT.tell(`${o.kid.name} ${o.res.pos === 1 ? `won ${o.res.cup}` : `came ${place(o.res.pos)} in ${o.res.cup}`}${o.up !== null ? ` and moves up: ${GT.KID_STAGES[o.up].name.toLowerCase()} next` : ''}.`, 'good', null, 'club:kids');
    if (!d.main) return;
    const E = d.main.E,
      o = d.main.outs.find(q => q.kid === d.on),
      k = d.on;
    if (K.show === 'results') {
      if (o.res.pos === 1 || o.up !== null || E.champion) return result(d);
      return GT.tell(`${k.name} came ${place(o.res.pos)} of ${o.res.of} in ${E.cup}.`, o.res.pos <= 3 ? 'good' : 'info', null, 'club:kids');
    }
    GT.moment(
      `<header><h2>${safe(E.cup)}</h2></header><div class="body"><div class="kidtop">${face(GT.kidLook(k), 88)}<div><h3>${safe(k.name)}</h3><p>${E.stage === 4 ? `World Golf Tour, event ${E.tour.done} of ${E.tour.of}.` : `${GT.KID_STAGES[E.stage].name}.`} ${E.rows.length} players, ${E.pars.length} holes.</p></div></div><p>The course is ${GT.VENUES[E.place].says}. ${E.rows.some(p => p.rival) ? `${safe(K.rival.name)} of ${safe(K.rival.club)} is here too, ${{ smug: 'and has already picked a place for the cup', nice: 'and has brought two sandwiches, one to share', loud: 'and can be heard from the car park' }[K.rival.trait]}.` : ''}</p></div>
      <div class="foot stack"><button class="main" data-watch>Watch the big shots</button><button data-res>Just the result</button></div>`,
      box => {
        faces(box);
        box.querySelector('[data-watch]').onclick = () => { GT.shut(); watch(d); }; // prettier-ignore
        box.querySelector('[data-res]').onclick = () => { GT.shut(); result(d); }; // prettier-ignore
      },
    );
  });

  // The end of it: who came where, and what it meant.
  function result(d) {
    const E = d.main.E,
      o = d.main.outs.find(q => q.kid === d.on),
      k = d.on,
      K = GT.kids(),
      pos = o.res.pos,
      riv = E.rows.find(p => p.rival),
      me = E.rows.find(p => p.kidId === k.id);
    const lines = { 1: `${short(k)} wins it!`, 2: `So close. ${short(k)} comes second.`, 3: `Third, and a very shiny spoon.` }[pos] || (pos <= 5 ? `${place(pos).replace(/^./, c => c.toUpperCase())} place. A good day’s golf.` : pos <= o.res.of / 2 ? `${place(pos).replace(/^./, c => c.toUpperCase())}. Not bad, and not what ${short(k)} wanted.` : `${place(pos).replace(/^./, c => c.toUpperCase())} of ${o.res.of}. One of those days.`);
    beep(pos <= 3 ? 'star' : 'tap');
    const others = d.others.filter(q => q.res.cup !== '').map(q => `${safe(q.kid.name)} came ${place(q.res.pos)}${q.res.cup === E.cup ? '' : ` in ${safe(q.res.cup)}`}`);
    GT.moment(
      `<header><h2>${safe(E.cup)}</h2></header><div class="body kidend">${pos === 1 ? cup(E.stage, 88) : face(GT.kidLook(k), 88)}<p class="lead"><b>${lines}</b>${E.playoff && me.over === E.rows[0].over ? (pos === 1 ? ' It took a play-off.' : ' It went to a play-off.') : ''}${riv ? ` ${safe(riv.name.split(' ')[0])} came ${place(riv.pos)}.` : ''}</p>
      ${table(E.rows, null, K)}
      ${o.up !== null ? `<div class="top1"><h3>${o.up === 4 ? 'On to the World Golf Tour!' : o.up === 3 ? `${short(k)} turns professional` : `Up to the ${GT.KID_STAGES[o.up].name.replace(/^[CN]/, c => c.toLowerCase())}`}</h3><p>${['', 'Longer courses, better players and a proper scoreboard.', 'The best children in the country, and their parents.', 'From now on they play for a living. Somebody will have to iron the shirts.', 'The best golfers there are, five events a season, and one of them learned to play at your club.'][o.up]}</p></div>` : k.stage < 4 ? `<p class="dim">${o.pts === 1 ? 'One point' : `${o.pts} points`}. ${k.pts} of the ${GT.KID_STAGES[k.stage].need} it takes to move up.</p>` : ''}
      ${E.stage === 4 && !E.table ? `<p class="dim">${place(GT.kidTable().findIndex(q => q.kidId === k.id) + 1).replace(/^./, c => c.toUpperCase())} on the World Golf Tour after ${GT.plural(E.tour.done, 'event')} of ${E.tour.of}.</p>` : ''}${others.length ? `<p class="dim">${others.join('. ')}.</p>` : ''}</div>
      <div class="foot"><button class="main" data-x>${E.table ? 'And the season?' : pos === 1 ? 'Well played' : 'On we go'}</button></div>`,
      faces,
    );
    if (E.table) season(E, k);
    P.refresh();
  }
  function season(E, k) {
    const top = GT.kidOf(E.champion),
      at = E.table.findIndex(q => q.kidId === k.id) + 1;
    GT.moment(
      `<header><h2>${top ? 'Champion of the world' : 'The World Golf Tour'}</h2></header><div class="body kidend">${top ? `<div class="champ">${face(GT.kidLook(top), 104)}${cup(4, 92, true)}</div><p class="lead"><b>${safe(top.name)} has won the World Golf Tour.</b> ${top.age < 14 ? `They came through your gate aged ${top.age}, with clubs that somebody’s uncle had sawn off.` : 'They came through your gate one day, and somebody said: that child can play.'} There is not a dry eye in the clubhouse. Morag says it is hay fever.</p>` : `<p class="lead">The season is over, and <b>${safe(E.table[0].name)}</b> has won it. ${at ? `${short(k)} came ${place(at)}.` : `${short(k)} did not make the first eight.`} There is always next season.</p>`}
      <div class="live">${E.table.map((q, i) => `<div class="${q.kidId ? 'mine' : q.rival ? 'riv' : ''}"><b class="num">${i + 1}</b><span class="grow">${safe(q.name)}</span><b class="num">${q.pts}</b></div>`).join('')}</div></div><div class="foot"><button class="main" data-x>${top ? 'Put it in the cabinet' : 'Next season, then'}</button></div>`,
      box => { faces(box); if (top) beep('star'); }, // prettier-ignore
    );
  }

  /* ---------- watching ---------- */
  const SKY = { long: ['#8fd3f5', '#d9f1fb'], narrow: ['#9ed8ee', '#e2f5ee'], sandy: ['#ffd9a0', '#fff1d6'], quick: ['#a8dcf7', '#eef8ff'], windy: ['#9fb9cf', '#dfe9f1'], wet: ['#8cc6e8', '#dff0f7'] };
  function scene(c, E, s, look, t) {
    const g = c.getContext('2d'),
      D = c.width / 360,
      H = c.height / D,
      ground = H * 0.74,
      far = s.kind === 'drive' || s.kind === 'iron',
      [sk0, sk1] = SKY[E.place];
    g.setTransform(D, 0, 0, D, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, sk0);
    sky.addColorStop(1, sk1);
    g.fillStyle = sky;
    g.fillRect(0, 0, 360, H);
    const blob = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; // prettier-ignore
    const drift = (t * (E.place === 'windy' ? 14 : 4)) % 420;
    for (const [x, y, r] of [[60, 34, 14], [80, 30, 18], [102, 36, 13], [250, 52, 11], [266, 48, 15], [284, 54, 10]]) blob(((x + drift) % 420) - 30, y, r, 'rgba(255,255,255,.85)'); // prettier-ignore
    if (E.place === 'windy' || E.place === 'wet') { g.fillStyle = '#5fb4dc'; g.fillRect(0, ground - 26, 360, 30); } // prettier-ignore
    g.fillStyle = E.place === 'sandy' ? '#d8b877' : '#8cc97c';
    g.beginPath();
    g.moveTo(0, ground);
    for (let x = 0; x <= 360; x += 12) g.lineTo(x, ground - 16 - Math.sin(x * 0.021 + E.stage) * 11 - Math.sin(x * 0.05) * 4);
    g.lineTo(360, ground);
    g.fill();
    const trees = E.place === 'narrow' ? 13 : E.place === 'windy' || E.place === 'sandy' ? 3 : 6;
    for (let i = 0; i < trees; i++) {
      const x = 96 + ((i * 263) / trees + (i % 3) * 9);
      g.fillStyle = '#7a5a3c';
      g.fillRect(x - 2, ground - 20, 4, 20);
      blob(x, ground - 28 - (i % 2) * 5, 13 + (i % 3) * 2, i % 2 ? '#3f9a4d' : '#53ad58');
    }
    // A row of people behind the green, more of them the bigger the tournament.
    for (let i = 0; i < 5 + E.stage * 6; i++) { const x = 200 + ((i * 53) % 152), y = ground - 3 - (i % 2) * 3; blob(x, y - 7, 3, ['#f2b48c', '#8d5a3b', '#e7a77c'][i % 3]); g.fillStyle = ['#ff5a5f', '#ffd23f', '#3d8bfd', '#fff', '#9b5de5'][i % 5]; g.fillRect(x - 3, y - 4, 6, 8); } // prettier-ignore
    g.fillStyle = '#5cb858';
    g.fillRect(0, ground, 360, H - ground);
    g.fillStyle = '#7fd474';
    g.beginPath();
    if (far) g.ellipse(292, ground + 13, 62, 9, 0, 0, 7);
    else g.ellipse(250, ground + 26, 190, 22, 0, 0, 7);
    g.fill();
    const hx = far ? 300 : 286,
      hy = far ? ground + 12 : ground + 25,
      px = 72,
      py = ground + 30;
    if (s.kind === 'sand') { g.fillStyle = '#c9a25f'; g.beginPath(); g.ellipse(px + 14, py + 3, 62, 13, 0, 0, 7); g.fill(); g.fillStyle = '#f3dfa8'; g.beginPath(); g.ellipse(px + 14, py + 5, 58, 11, 0, 0, 7); g.fill(); } // prettier-ignore
    if (!s.ok && s.kind === 'iron') { g.fillStyle = '#4aa8dc'; g.beginPath(); g.ellipse(214, ground + 16, 40, 8, 0, 0, 7); g.fill(); } // prettier-ignore
    g.fillStyle = '#1c2b33';
    g.beginPath();
    g.ellipse(hx, hy, far ? 3 : 7, far ? 1.2 : 2.6, 0, 0, 7);
    g.fill();
    if (s.kind !== 'putt') {
      const fh = far ? 34 : 58;
      g.fillRect(hx - 0.8, hy - fh, 1.8, fh);
      g.fillStyle = '#ff5a4f';
      g.beginPath();
      g.moveTo(hx + 1, hy - fh);
      g.lineTo(hx + (far ? 17 : 25), hy - fh + (far ? 6 : 8) + Math.sin(t * 5) * 1.5);
      g.lineTo(hx + 1, hy - fh + (far ? 12 : 16));
      g.fill();
    }
    /* the ball: t 0 to AIM waiting, then it flies for FLY seconds */
    const u = GT.clamp((t - AIM - 0.28) / FLY, 0, 1),
      bx = px + 25,
      by = py + 2;
    let x = bx,
      y = by,
      gone = false;
    if (u > 0) {
      if (s.kind === 'putt') {
        const e = 1 - (1 - u) ** 2.1,
          past = s.ok ? 0 : 1;
        x = bx + (hx + past * 24 - bx) * e;
        y = by + (hy - by) * e + Math.sin(e * 3.1) * (s.ok ? -7 : -10) - past * Math.max(0, e - 0.8) * 26;
        gone = s.ok && u >= 0.985;
      } else {
        const over = s.over <= -2 && s.par === 3,
          tx = s.ok ? (s.kind === 'chip' || over ? hx : hx - 9) : s.kind === 'iron' ? 214 : s.kind === 'sand' ? bx + 22 : s.kind === 'chip' ? hx - 70 : 226,
          ty = s.ok ? hy + (s.kind === 'chip' || over ? 0 : 3) : s.kind === 'iron' ? ground + 16 : s.kind === 'drive' ? ground - 14 : hy + 3,
          k = Math.min(1, u / 0.74),
          top = (s.kind === 'chip' ? 34 : s.kind === 'sand' ? (s.ok ? 58 : 20) : 118),
          stop = s.ok ? 26 : s.kind === 'chip' ? -26 : 0;
        x = bx + ((tx - stop - bx) * k * (1 - 0.28 * k)) / 0.72; // they slow down in the air, so they fall more steeply than they rise
        y = by + (ty - by) * k - Math.sin(k * Math.PI) * top;
        if (k >= 1) {
          const v = (u - 0.74) / 0.26,
            e = 1 - (1 - v) ** 2;
          x += stop * e;
          if (s.ok) y -= Math.abs(Math.sin(v * 6)) * 6 * (1 - v);
          if (!s.ok && (s.kind === 'iron' || s.kind === 'drive')) gone = true;
        }
        if (s.ok && (s.kind === 'chip' || over) && u >= 0.985) gone = true;
        if (!s.ok && s.kind === 'iron' && k >= 1) { const v = (u - 0.74) / 0.26; g.strokeStyle = `rgba(255,255,255,${1 - v})`; g.lineWidth = 2; for (const r of [8, 15]) { g.beginPath(); g.ellipse(tx, ty, r * (0.4 + v), r * 0.3 * (0.4 + v), 0, 0, 7); g.stroke(); } for (let i = -2; i < 3; i++) blob(tx + i * 7 * (0.5 + v), ty - Math.sin(v * 3.1) * (22 - Math.abs(i) * 5), 2, '#dff3fc'); } // prettier-ignore
        if (!s.ok && s.kind === 'drive' && k >= 1) { const v = (u - 0.74) / 0.26; for (let i = 0; i < 6; i++) { g.fillStyle = '#3f9a4d'; g.fillRect(tx + Math.sin(i * 2) * 14 * v, ty + v * 26 - (i % 3) * 6, 4, 3); } } // prettier-ignore
      }
      if (s.kind === 'sand' && u < 0.3) for (let i = 0; i < 9; i++) blob(bx + i * 5 * u * 5, by - Math.sin(u * 10) * (10 + ((i * 7) % 19)), 2, '#f3dfa8');
    }
    if (!gone) {
      g.fillStyle = 'rgba(20,40,30,.25)';
      g.beginPath();
      g.ellipse(x, Math.max(y, Math.min(by, hy)) + 2, 3.4, 1.3, 0, 0, 7);
      g.fill();
      blob(x, y - 2, far ? 2.8 : 3.4, '#fff');
      g.strokeStyle = '#1c2b33';
      g.lineWidth = 0.9;
      g.stroke();
    }
    const done = u >= 1,
      putt = s.kind === 'putt' || s.kind === 'chip',
      swing = t - AIM;
    g.save();
    g.translate(px, py);
    GT.drawPerson(g, look, 78, { face: -Math.PI / 4, pose: done ? (s.ok ? 'cheer' : 'sulk') : putt ? 'putt' : swing > 0 ? (swing > 0.95 ? 'look' : 'swing') : 'aim', t: done ? t - AIM - FLY : Math.max(0, swing) });
    g.restore();
    return done;
  }
  const AIM = 1.3,
    FLY = 1.7,
    REST = 1.9;
  function watch(d) {
    const E = d.main.E,
      k = d.on,
      K = GT.kids(),
      L = E.shots,
      looks = { me: GT.kidLook(k), rival: K.rival ? Object.assign({}, K.rival.look, { kid: GT.kidAge(k) < 14 }) : null };
    let i = 0,
      t = 0,
      was = 0,
      told = false,
      hit = false,
      on = true;
    const names = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' };
    GT.moment(
      `<header><h2>${safe(E.cup)}</h2></header><div class="body kidwatch"><div class="stagebox"><canvas width="720" height="400"></canvas><b class="tag" data-tag></b><b class="got" data-got hidden></b></div><p class="lead" data-line aria-live="polite"></p><div data-board></div></div><div class="foot"><button data-skip>Skip to the result</button><button class="main" data-next>Next</button></div>`,
      box => {
        const cv = box.querySelector('canvas'),
          line = box.querySelector('[data-line]'),
          got = box.querySelector('[data-got]'),
          end = () => { if (!on) return; on = false; GT.shut(); result(d); }; // prettier-ignore
        const set = () => {
          const s = L[i];
          t = 0;
          told = hit = false;
          box.querySelector('[data-tag]').textContent = `Hole ${s.i + 1}, par ${s.par}${s.who === 'rival' ? `. ${s.name}` : ''}`;
          line.textContent = s.say;
          got.hidden = true;
          box.querySelector('[data-board]').innerHTML = table(E.rows, s.i - 1, K, 4);
        };
        const next = () => { if (i >= L.length - 1) return end(); i++; set(); }; // prettier-ignore
        box.querySelector('[data-next]').onclick = () => { beep('tap'); if (!told && t < AIM + FLY) t = AIM + FLY + 0.28; else next(); }; // prettier-ignore
        box.querySelector('[data-skip]').onclick = () => { beep('tap'); end(); }; // prettier-ignore
        set();
        const frame = now => {
          if (!on || !box.isConnected) return;
          t += Math.min(0.05, was ? (now - was) / 1000 : 0);
          was = now;
          const s = L[i];
          if (!hit && t > AIM + 0.25) { hit = true; beep('tap'); } // prettier-ignore
          if (scene(cv, E, s, looks[s.who], t) && !told) {
            told = true;
            line.textContent = s.then;
            got.textContent = s.over <= -2 && s.par === 3 ? 'Hole in one' : names[s.over] || `${s.over} over`;
            got.className = `got ${s.over < 0 ? 'good' : s.over > 0 ? 'poor' : ''}`;
            got.hidden = false;
            beep(s.over < 0 ? 'star' : s.over > 1 ? 'no' : 'tap');
            box.querySelector('[data-board]').innerHTML = table(E.rows, s.i, K, 4);
          }
          if (t > AIM + FLY + 0.28 + REST) next();
          if (on) requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      },
    );
  }
  GT.kidWatch = { watch, result, scene };
})();
