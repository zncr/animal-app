/* Panels: the club, its money, prices, staff and members, golfers, holes, buildings, tournaments, playing and records.
 * Each panel is a function that returns its content; an open panel is worked out again twice a second and only
 * redrawn when something in it changed. Buttons carry data-act and data-v and are handled in one place. */
(function () {
  'use strict';
  const GT = globalThis.GT, $ = id => document.getElementById(id), safe = GT.safe;
  const P = GT.panels = { name: null, data: {}, tab: {} }; let drawn = '', mugs = [], held = false;

  /* ---------- pieces ---------- */
  const m = (v, s) => GT.money(v, s), sign = v => `<span class="num ${v < 0 ? 'down' : v > 0 ? 'up' : ''}">${v > 0 ? '+' : ''}${m(v)}</span>`, btn = (act, v, text, cls, off) => `<button class="${cls || ''}" data-act="${act}" data-v="${safe(v === undefined ? '' : v)}" ${off ? 'disabled' : ''}>${text}</button>`;
  const meter = (v, max) => { const p = GT.clamp(v / (max || 10) * 100, 0, 100); return `<span class="meter"><i class="${p < 35 ? 'low' : p < 60 ? 'mid' : ''}" style="width:${p.toFixed(0)}%"></i></span>`; };
  const seg = (act, list, v) => `<span class="seg">${list.map(([k, n]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${String(k) === String(v)}">${n}</button>`).join('')}</span>`;
  const mug = (look, size) => { mugs.push(look); return `<canvas class="mug" data-mug="${mugs.length - 1}" width="${(size || 44) * 2}" height="${(size || 44) * 2}" style="width:${size || 44}px;height:${size || 44}px;flex:none;border-radius:50%;background:#cfeaf7"></canvas>`; };
  const pic = (kind, key, w) => `<canvas data-kind="${kind}" data-key="${key}" width="${(w || 72) * 2}" height="${Math.round((w || 72) * 4 / 3)}" style="width:${w || 72}px;flex:none"></canvas>`;
  const moodName = v => GT.moodWords ? GT.moodWords(v) : v > 60 ? 'Happy' : v > 38 ? 'All right' : 'Cross';
  const holeNo = id => { const i = GT.W.holes.findIndex(h => h.id === id); return i < 0 ? null : i + 1; }, holeText = id => { const n = holeNo(id); return n ? `${GT.W.holes[n - 1].name}, hole ${n}` : 'a hole that has gone'; };
  const inDays = d => { const n = d - GT.S.day; return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`; }, toPar = n => n === 0 ? 'level' : n > 0 ? '+' + n : '−' + -n;
  const row = (left, right) => `<div class="split"><span>${left}</span><b class="num">${right}</b></div>`;

  /* ---------- the club ---------- */
  const V = {};
  V.club = {
    title: () => GT.S.name, tabs: [['main', 'Club'], ['money', 'Money'], ['prices', 'Prices'], ['staff', 'Staff'], ['members', 'Members']],
    main() {
      const W = GT.W, need = W.stars < 5 && GT.starList ? GT.starList(W) : [], C = GT.rateCourse(W), why = GT.demandWhy ? GT.demandWhy(W) : [], open = GT.openHoles(W).length, today = GT.S.today;
      const take = Object.values(today).reduce((a, v) => a + v, 0);
      return `<div class="big"><div><b>${GT.golfers ? GT.golfers.length : 0}</b><span>people here now</span></div><div><b>${W.stats.visitors.toLocaleString('en-US')}</b><span>visitors so far</span></div><div><b class="${take < 0 ? 'down' : ''}">${m(take, 1)}</b><span>so far today</span></div></div>
      <section><h3>What people say about us</h3><div class="bars" style="margin-top:8px"><div><span>Reputation</span>${meter(W.rep, 100)}<span class="num">${Math.round(W.rep)}</span></div><div><span>Holes</span>${meter(C.fun)}<span class="num">${C.fun.toFixed(1)}</span></div><div><span>Views</span>${meter(C.beauty)}<span class="num">${C.beauty.toFixed(1)}</span></div><div><span>Variety</span>${meter(C.variety)}<span class="num">${C.variety.toFixed(1)}</span></div><div><span>Grass</span>${meter(GT.courseCondition && open ? GT.courseCondition(W) * 10 : 0)}<span class="num">${GT.courseCondition && open ? Math.round(GT.courseCondition(W) * 100) + '%' : 'none'}</span></div></div></section>
      <section><h3>${W.stars >= 5 ? 'Five stars. There is nowhere further up.' : `What the ${['', 'second', 'third', 'fourth', 'fifth'][W.stars]} star needs`}</h3>${need.map(n => `<div class="need ${n.done ? '' : 'no'}">${n.done ? GT.icon('check') : '<i class="box1"></i>'}<span>${n.text}</span></div>`).join('')}${W.stars >= 5 ? '<p>Hosting the major is the last thing left to do.</p>' : ''}</section>
      ${why.length ? `<section><h3>Why people come, or stay away</h3>${why.map(w => `<div class="need"><b class="${w.up ? 'up' : 'down'}" style="width:22px;text-align:center">${w.up ? '+' : '−'}</b><span>${w.text}</span></div>`).join('')}</section>` : ''}
      <div class="wrap">${btn('rename', '', 'Rename the club', 'small')}${btn('panel', 'book', 'Record book', 'small')}${btn('panel', 'news', 'News', 'small')}${GT.siteOffers ? btn('panel', 'sites', 'Your courses', 'small') : ''}</div>`;
    },
    money() {
      const S = GT.S, L = S.ledger.slice(-14), cats = {}; for (const d of S.ledger.slice(-7)) for (const k in d.cats) cats[k] = (cats[k] || 0) + d.cats[k]; const keys = Object.keys(GT.CATS).filter(k => S.today[k] || cats[k]), top = Math.max(1, ...L.map(d => Math.abs(d.net))), most = GT.loanMost ? GT.loanMost() : 0, days = Math.min(7, S.ledger.length);
      return `<div class="big"><div style="grid-column:span 2"><b class="${S.money < 0 ? 'down' : ''}">${GT.free() ? 'As much as you like' : m(S.money)}</b><span>in the bank</span></div><div><b>${m(S.loan, 1)}</b><span>owed</span></div></div>
      ${L.length ? `<section><h3>Profit each day</h3><div class="chart" style="margin-top:8px" role="img" aria-label="Profit each day for ${L.length} days">${L.map(d => `<i class="${d.net < 0 ? 'neg' : ''}" style="height:${(Math.abs(d.net) / top * 100).toFixed(0)}%" title="${GT.DAYS[GT.weekday(d.day)]}: ${m(d.net)}"></i>`).join('')}</div><p class="dim"><small>The last ${GT.plural(L.length, 'day')}. Red is a loss.</small></p></section>` : ''}
      <table><thead><tr><th></th><th class="n">Today</th><th class="n">Last ${days || 7} days</th></tr></thead><tbody>${keys.map(k => `<tr><td>${GT.CATS[k]}</td><td class="n">${S.today[k] ? sign(S.today[k]) : ''}</td><td class="n">${cats[k] ? sign(cats[k]) : ''}</td></tr>`).join('') || '<tr><td colspan="3">Nothing has happened yet.</td></tr>'}<tr class="sum"><td>Total</td><td class="n">${sign(keys.reduce((a, k) => a + (S.today[k] || 0), 0))}</td><td class="n">${sign(keys.reduce((a, k) => a + (cats[k] || 0), 0))}</td></tr></tbody></table><p class="dim"><small>Wages and upkeep are paid at the end of the day.</small></p>
      ${GT.free() ? '' : `<section><h3>The bank</h3><p>You owe ${m(S.loan)} and could owe up to ${m(most)}. Interest is ${(GT.DIFFS[S.diff].rate * 100).toFixed(1).replace('.0', '')}% a week.</p><div class="wrap" style="margin-top:8px">${btn('borrow', 10000, 'Borrow ' + m(10000), 'small', S.loan + 10000 > most)}${btn('repay', 10000, 'Pay back ' + m(Math.min(10000, S.loan || 10000)), 'small', !S.loan || S.money < Math.min(10000, S.loan))}${S.loan > 10000 ? btn('repay', S.loan, 'Pay it all', 'small', S.money < S.loan) : ''}</div></section>`}`;
    },
    prices() {
      const W = GT.W, fair = GT.feeFair ? GT.feeFair(W) : 8, ads = GT.ADS || [];
      return `<div><label for="inFee">Green fee for each hole <output id="outFee">${m(W.fee)}</output><small id="feeSay">${GT.feeWords ? GT.feeWords(W) : ''}</small></label><input id="inFee" type="range" min="1" max="${Math.max(30, Math.ceil(fair * 2.5), W.fee)}" step="1" value="${W.fee}" data-in="fee"></div>
      <div><label for="inFood">Food and drink prices <output id="outFood">${foodWord(W.food)}</output><small>Dearer food earns more from each customer, but hungry people complain about it.</small></label><input id="inFood" type="range" min="0.5" max="2.5" step="0.1" value="${W.food}" data-in="food"></div>
      <div><label for="inDues">Membership for a year <output id="outDues">${m(W.dues)}</output><small>${W.stars < 2 ? 'Nobody joins a one-star club. Members come with the second star.' : 'Members play for nothing once they have paid, and turn up in all weathers.'}</small></label><input id="inDues" type="range" min="200" max="6000" step="100" value="${W.dues}" data-in="dues" ${W.stars < 2 ? 'disabled' : ''}></div>
      <section><h3>Advertising</h3><div class="list">${ads.map((a, i) => `<button data-act="ads" data-v="${i}" aria-pressed="${W.ads === i}"><span class="grow"><b>${a.name}</b><small>${a.line}</small></span><b class="num">${a.cost ? m(a.cost) + ' a day' : 'Free'}</b>${W.ads === i ? GT.icon('check') : '<span class="ic"></span>'}</button>`).join('')}</div></section>`;
    },
    staff() {
      const W = GT.W, zones = [['all', 'Everywhere']]; if (W.holes.length > 9) zones.push(['a', 'Holes 1 to 9'], ['b', `Holes 10 to ${W.holes.length}`]); W.holes.forEach((h, i) => zones.push([String(h.id), 'Hole ' + (i + 1)]));
      const zoneOf = s => s.zone === 'all' ? 'all' : s.zone.length === 1 ? String(s.zone[0]) : holeNo(s.zone[0]) > 9 ? 'b' : 'a', greens = W.staff.filter(s => s.kind === 'green').length, open = GT.openHoles(W).length;
      return `<p class="lead">${!open ? 'No holes yet, so nothing to look after.' : !greens ? '<span class="warn">Nobody is looking after the grass.</span> It will not stay green by itself.' : open / greens > 5 ? `<span class="warn">${GT.plural(greens, 'greenkeeper')} for ${open} holes is a lot of mowing.</span> One can manage about four.` : 'The grass is in good hands.'}</p>
      <div class="list">${W.staff.map(s => `<div>${mug(s.look)}<span class="grow"><b>${safe(s.name)}</b><small>${GT.STAFF[s.kind].name}, ${s.skill > 0.7 ? 'very good' : s.skill > 0.4 ? 'decent' : 'keen'}, ${m(s.wage)} a day</small><select aria-label="Where ${safe(s.name)} works" data-in="zone" data-v="${s.id}" id="zone${s.id}" style="min-height:36px;padding:4px 8px;margin-top:5px">${zones.map(z => `<option value="${z[0]}" ${zoneOf(s) === z[0] ? 'selected' : ''}>${z[1]}</option>`).join('')}</select></span>${btn('fire', s.id, 'Let go', 'small plain bad')}</div>`).join('') || '<p class="dim">You have no staff.</p>'}</div>
      <section><h3>Take someone on</h3><div class="list">${Object.entries(GT.STAFF).map(([k, q]) => { const no = q.star && W.stars < q.star && !GT.free(); return `<div>${pic('staff', k, 56)}<span class="grow"><b>${q.name}</b><small>${q.line}</small></span>${btn('hire', k, no ? GT.plural(q.star, 'star') : `Hire<small>${m(q.wage)} a day</small>`, 'small', no)}</div>`; }).join('')}</div></section>`;
    },
    members() {
      const W = GT.W, room = GT.memberRoom ? GT.memberRoom(W) : 0; if (W.stars < 2 && !W.members.length) return '<p class="lead">Members arrive with your second star. They pay once a year, turn up often, have a favourite hole and remember every slight.</p>';
      const L = W.members.slice().sort((a, b) => a.mood - b.mood);
      return `<div class="big"><div><b>${W.members.length}</b><span>of ${room} places</span></div><div><b>${m(W.dues)}</b><span>a year each</span></div><div><b>${L.length ? Math.round(L.reduce((a, q) => a + q.mood, 0) / L.length) : 0}</b><span>average mood</span></div></div>${W.members.length >= room ? '<p>The club is full. A bigger clubhouse has room for more.</p>' : ''}
      <div class="list">${L.map(q => `<div>${mug(q.look)}<span class="grow"><b>${safe(q.name)}</b><small>${q.fav ? `Loves ${safe(holeText(q.fav))}. ` : ''}${q.grudge ? `Will not forgive ${safe(holeText(q.grudge))}${q.why ? `: ${safe(q.why)}` : ''}. ` : ''}${GT.plural(q.visits, 'visit')}.</small></span>${GT.face(q.mood)}</div>`).join('') || '<p class="dim">Nobody has joined yet. People who enjoy a visit will ask.</p>'}</div>`;
    },
  };
  const foodWord = v => v < 0.8 ? 'Cheap' : v < 1.15 ? 'Normal' : v < 1.6 ? 'Dear' : v < 2.1 ? 'Airport' : 'Daylight robbery';

  /* ---------- people ---------- */
  V.golfers = {
    title: () => 'Golfers', tabs: [['here', 'On the course'], ['talk', 'What they say']],
    here() {
      const L = (GT.golfers || []).slice().sort((a, b) => a.mood - b.mood); if (!L.length) return `<p class="lead">${GT.openHoles(GT.W).length ? 'Nobody is here at the moment. The gate opens at six and most people arrive in the morning.' : 'There is nothing here to play yet. Build a hole and they will come.'}</p>`;
      return `<p class="dim">${GT.plural(L.length, 'person', 'people')}, unhappiest first. Tap one to follow them.</p><div class="list">${L.slice(0, 60).map(g => `<button data-act="golfer" data-v="${safe(g.id)}">${mug(g.look)}<span class="grow"><b>${safe(g.name)}</b><small>${safe(doing(g))}</small></span>${GT.face(g.mood)}</button>`).join('')}</div>`;
    },
    talk() {
      const count = {}; for (const g of GT.golfers || []) for (const t of (g.thoughts || []).slice(0, 5)) { const q = count[t.t] = count[t.t] || { n: 0, g }; q.n++; } const L = Object.entries(count).sort((a, b) => b[1].n - a[1].n).slice(0, 24);
      return L.length ? `<div class="says">${L.map(([t, q]) => `<p>${safe(t)} <small>${safe(q.g.name)}${q.n > 1 ? ` and ${q.n - 1} more` : ''}</small></p>`).join('')}</div>` : '<p class="lead">Nobody has said anything yet.</p>';
    },
  };
  const doing = g => { const n = g.holeId ? holeNo(g.holeId) : null, thru = (g.card || []).length, s = (g.card || []).reduce((a, c) => a + c.n - c.par, 0); return g.kind === 'range' ? 'Here for the driving range' : g.kind === 'family' ? 'Here for the crazy golf' : `${n ? 'Hole ' + n : 'Walking'}${thru ? `, ${toPar(s)} after ${thru}` : ''}${g.kind === 'member' ? ', member' : g.kind === 'pro' ? ', professional' : ''}`; };
  V.golfer = {
    title: () => { const g = GT.findGolfer && GT.findGolfer(P.data.id); return g ? g.name : P.data.name || 'Gone home'; },
    main() {
      const g = GT.findGolfer && GT.findGolfer(P.data.id); if (!g) return `<p class="lead">${safe(P.data.name || 'They')} ${P.data.name ? 'has' : 'have'} gone home.</p>${btn('panel', 'golfers', 'Who else is here')}`; P.data.name = g.name;
      const need = g.need || {}, N = [['Hungry', need.food], ['Thirsty', need.drink], ['Needs the toilet', need.toilet], ['Tired', need.rest]];
      return `<div class="wrap" style="flex-wrap:nowrap">${mug(g.look, 84)}<div><h3>${safe(moodName(g.mood))}</h3><p class="dim">${safe(doing(g))}. ${g.skill > 0.9 ? 'Plays for a living.' : g.skill > 0.65 ? 'A good player.' : g.skill > 0.35 ? 'A decent player.' : 'Still learning.'}${g.spent ? ` Has spent ${m(g.spent)}.` : ''}</p></div></div>
      <div class="wrap">${btn('follow', g.id, GT.follow === g ? 'Stop following' : 'Follow', GT.follow === g ? 'yes small' : 'small')}</div>
      <div class="bars"><div><span>Mood</span>${meter(g.mood, 100)}<span class="num">${Math.round(g.mood)}</span></div></div>
      ${(g.card || []).length ? `<div class="scroll"><table><tr><th>Hole</th>${g.card.map(c => `<td class="n">${holeNo(c.id) || ''}</td>`).join('')}</tr><tr><th>Par</th>${g.card.map(c => `<td class="n">${c.par}</td>`).join('')}</tr><tr><th>Score</th>${g.card.map(c => `<td class="n"><b class="${c.n < c.par ? 'up' : c.n > c.par + 1 ? 'down' : ''}">${c.n}</b></td>`).join('')}</tr></table></div>` : ''}
      ${g.kind === 'pro' ? '' : `<section><h3>How they are doing</h3><div class="bars" style="margin-top:6px">${N.map(q => `<div><span>${q[0]}</span><span class="meter"><i class="${q[1] > 70 ? 'low' : q[1] > 45 ? 'mid' : ''}" style="width:${Math.round(q[1] || 0)}%"></i></span><span></span></div>`).join('')}</div></section>`}
      <section><h3>Thoughts</h3><div class="says" style="margin-top:8px">${(g.thoughts || []).slice(0, 8).map(t => `<p>${safe(t.t)} <small>${GT.clockText(t.tod)}</small></p>`).join('') || '<p>Nothing yet. It is early.</p>'}</div></section>`;
    },
  };

  /* ---------- a hole ---------- */
  V.hole = {
    title: () => { const h = hole(); return h ? `${GT.W.holes.indexOf(h) + 1}. ${h.name}` : 'Hole'; },
    main() {
      const h = hole(); if (!h) return '<p>That hole has gone.</p>'; const i = GT.W.holes.indexOf(h), r = h.rate, q = h.play, avg = q.n ? q.strokes / q.n : 0, cond = GT.condition ? GT.condition(GT.W, h) : 1, busy = GT.busy ? GT.busy(h) : 0;
      return `${h.wrong ? `<p class="warn">Closed: ${h.wrong}</p>` : ''}<div class="big"><div><b>Par ${h.par}</b><span>${Math.round(h.len * GT.YD)} yards</span></div><div><b>${r ? r.fun.toFixed(1) : '…'}</b><span>out of 10</span></div><div><b>${q.n ? avg.toFixed(1) : 'None'}</b><span>${q.n ? 'average score' : 'played yet'}</span></div></div>
      ${r ? `<div class="bars"><div><span>View</span>${meter(r.beauty)}<span class="num">${r.beauty.toFixed(1)}</span></div><div><span>Interest</span>${meter(r.interest)}<span class="num">${r.interest.toFixed(1)}</span></div><div><span>Difficulty</span><span class="meter"><i style="background:var(--teal);width:${r.tough * 10}%"></i></span><span class="num">${r.tough.toFixed(1)}</span></div><div><span>Grass</span>${meter(cond * 10)}<span class="num">${Math.round(cond * 100)}%</span></div></div>
      ${r.notes.length ? `<section>${r.notes.map(n => `<div class="need"><b class="${n[0] === 'good' ? 'up' : n[0] === 'bad' ? 'down' : ''}" style="width:22px;text-align:center">${n[0] === 'good' ? '+' : n[0] === 'bad' ? '−' : '•'}</b><span>${n[1]}</span></div>`).join('')}</section>` : ''}<p class="dim">Expect a beginner to take ${r.avg[0].toFixed(1)}, a club player ${r.avg[1].toFixed(1)} and a professional ${r.avg[2].toFixed(1)}.${q.best ? ` The record is ${q.best}, by ${safe(q.bestBy)}.` : ''}${q.aces ? ` ${GT.plural(q.aces, 'hole in one', 'holes in one')} so far.` : ''}${busy > 1 ? ` ${GT.plural(busy, 'group')} on it now.` : ''}</p>` : '<p class="dim">Sending some golfers round it to see how it plays.</p>'}
      <div class="wrap">${btn('playhole', h.id, GT.icon('play') + 'Play it', 'main', h.wrong)}${btn('openhole', h.id, h.open ? 'Close it' : 'Open it', '')}${btn('see', h.id, 'Show me', '')}</div>
      <section><h3>Change it</h3><div class="wrap" style="margin-top:8px">${btn('movepin', h.id, 'Move the flag', 'small')}${btn('movetee', h.id, 'Move the tee', 'small')}${btn('namehole', h.id, 'Rename', 'small')}${btn('uphole', h.id, 'Play earlier', 'small', i === 0)}${btn('downhole', h.id, 'Play later', 'small', i === GT.W.holes.length - 1)}${btn('drophole', h.id, 'Remove', 'small bad')}</div><p class="dim" style="margin-top:8px"><small>To change its shape, paint fairway, sand, water and trees from Build. The marks above follow within a moment.</small></p></section>`;
    },
  };
  const hole = () => GT.W.holes.find(h => h.id === +P.data.id);

  /* ---------- a building ---------- */
  V.building = {
    title: () => { const b = bld(); return b ? GT.buildName(b) : 'Building'; },
    main() {
      const b = bld(); if (!b) return '<p>That building has gone.</p>'; const T = GT.BUILDS[b.type], n = (b.lvl || 0) + 1, more = n < T.cost.length, why = more ? GT.canUpgrade(GT.W, b) : null, key = b.lvl ? `${b.type}:${b.lvl}` : b.type;
      return `<div class="wrap" style="flex-wrap:nowrap">${pic('build', key, 120)}<p>${T.line}</p></div><div class="list">${row('Costs to run', m(GT.stat(b, 'keep')) + ' a day')}${GT.stat(b, 'take') ? row('A customer spends', 'about ' + m(GT.stat(b, 'take') * (T.need && T.need.includes('food') ? GT.W.food : 1))) + row('Taken today', m(b.day || 0)) + row('Taken in all', m(b.cash || 0)) : ''}${GT.stat(b, 'pull') ? row('Brings in', `about ${GT.stat(b, 'pull')} people a day`) : ''}</div>
      ${more ? `<section><h3>Next: ${T.names ? T.names[n].toLowerCase() : 'bigger'}</h3><p>${upgradeText(b, n)}</p>${why ? `<p class="warn">${why}</p>` : ''}<div class="wrap" style="margin-top:8px">${btn('better', b.id, `Upgrade, ${m(GT.buildCost(b.type, n))}`, 'main', why)}</div></section>` : T.cost.length > 1 ? '<p>It is as good as it gets.</p>' : ''}
      ${b.type === 'club' ? '' : `<div class="wrap">${btn('knock', b.id, 'Pull it down', 'small bad')}</div>`}`;
    },
  };
  const bld = () => GT.W.builds.find(b => b.id === +P.data.id);
  function upgradeText(b, n) { const T = GT.BUILDS[b.type], up = k => Array.isArray(T[k]) ? T[k][n] : T[k], out = []; if (up('take') > GT.stat(b, 'take')) out.push(`Customers spend about ${m(up('take'))} each`); if (up('pull') > GT.stat(b, 'pull')) out.push(`it brings in about ${up('pull')} people a day`); if (b.type === 'club') out.push('there is room for more members'); out.push(`it costs ${m(up('keep'))} a day to run`); const s = out.join(', ').replace(/, ([^,]*)$/, ' and $1'); return s[0].toUpperCase() + s.slice(1) + '.'; }

  /* ---------- tournaments ---------- */
  V.events = {
    title: () => 'Tournaments',
    main() {
      const W = GT.W, E = W.event, L = GT.EVENTS || []; let head = '';
      if (E && E.state !== 'done') { const T = L.find(q => q.key === E.key) || {};
        if (E.state === 'live') head = `<section><h3>${safe(E.name)} is on now</h3><div style="margin-top:8px">${board(GT.board(W), 12)}</div></section>`;
        else head = `<section><h3>${safe(E.name)}, ${inDays(E.day)}</h3><p>${GT.dateText(E.day)}. ${GT.plural(E.holes.length, 'hole')}, ${E.field.length} players, a purse of ${m(E.purse)}. The course is closed to visitors that day.</p>${(() => { const f = GT.forecast && GT.forecast(E.day - GT.S.day + 1).find(q => q.day === E.day); return f ? `<p class="dim">Forecast: ${f.text}</p>` : ''; })()}<div class="wrap" style="margin-top:10px">${btn('enter', E.me ? '' : '1', E.me ? 'You are playing in it' : 'Play in it yourself', E.me ? 'yes' : 'main')}${btn('callof', '', 'Call it off', 'plain bad')}</div>${E.me ? '<p class="dim" style="margin-top:8px">When the day comes you will be asked to the first tee.</p>' : ''}</section>`; }
      return head + `<section><h3>${head ? 'All tournaments' : 'Host a tournament'}</h3><p class="dim">Tickets, sandwiches and fame. The course closes to visitors for the day.</p><div class="list">${L.map(T => { const why = GT.eventWhyNot(W, T.key); return `<div style="align-items:flex-start"><span class="grow"><b>${T.name}</b><small>${T.line}</small><small>${GT.plural(T.holes, 'hole')}, ${T.field} players${T.days > 1 ? `, ${T.days} days` : ''}. Costs ${m(T.cost)}, purse ${m(T.purse)}.</small>${why ? `<small class="warn">${why}</small>` : `<span class="wrap" style="margin-top:6px">${[4, 7, 14].map(d => btn('book', `${T.key}:${d}`, `${GT.DAYS[GT.weekday(GT.S.day + d)].slice(0, 3)}, in ${d} days`, 'small')).join('')}</span>`}</span></div>`; }).join('')}</div></section>
      ${GT.S.book.champs.length ? `<section><h3>Past champions</h3><div class="list">${GT.S.book.champs.slice(0, 8).map(c => `<div><span class="grow"><b>${safe(c.name)}${c.you ? ' (you)' : ''}</b><small>${safe(c.event)}, year ${GT.year(c.day)}</small></span><b class="num">${toPar(c.to)}</b></div>`).join('')}</div></section>` : ''}`;
    },
  };
  const board = (rows, n) => rows && rows.length ? `<table><thead><tr><th>Place</th><th>Player</th><th class="n">Score</th><th class="n">Holes</th></tr></thead><tbody>${rows.filter((r, i) => i < n || r.you).map(r => `<tr class="${r.you ? 'me' : ''}"><td>${r.pos}</td><td>${safe(r.name)}</td><td class="n"><b>${r.thru ? toPar(r.to) : ''}</b></td><td class="n">${r.thru || 'Not out'}</td></tr>`).join('')}</tbody></table>` : '<p class="dim">Nobody has finished a hole yet.</p>';
  GT.boardTable = board;

  /* ---------- more courses ---------- */
  V.sites = {
    title: () => 'Your courses',
    main() {
      const S = GT.S, offers = GT.siteOffers ? GT.siteOffers() : [], may = GT.free() || S.sites.some(s => s.stars >= 3);
      return `<div class="list">${S.sites.map((s, i) => `<div><span class="grow"><b>${safe(s.name)}</b><small>${GT.BIOMES[s.biome].name}, ${GT.plural(s.holes.length, 'hole')}, ${GT.plural(s.stars, 'star')}${i !== S.cur && s.away ? `, making ${m(s.away.net || 0)} a day without you` : ''}</small></span>${i === S.cur ? '<b class="up">Here</b>' : btn('gosite', i, 'Go there', 'small')}</div>`).join('')}</div>
      <section><h3>Land for sale elsewhere</h3>${may ? `<p class="dim">You start again with a shed and a field, but the money is shared. A manager runs the course you are not at, and keeps a fifth.</p><div class="list">${offers.map((o, i) => `<div><span class="grow"><b>${safe(o.name)}</b><small>${GT.BIOMES[o.biome].name}. ${safe(o.line)}</small></span>${btn('buysite', i, m(o.price, 1), 'main small', !GT.can(o.price))}</div>`).join('') || '<p>Nothing for sale this season.</p>'}</div>` : '<p>Get this course to three stars and the estate agents will start ringing.</p>'}</section>`;
    },
  };

  /* ---------- playing ---------- */
  V.play = {
    title: () => 'Play golf', tabs: [['go', 'Play'], ['you', 'Your golfer'], ['clubs', 'Your clubs']],
    go() {
      const L = GT.openHoles(GT.W), R = GT.S.book.rounds || []; if (!L.length) return '<p class="lead">There is no hole to play yet. Build one first.</p>';
      return `<p>The club stops and waits while you play.</p><div class="wrap">${btn('playall', '', `Play all ${GT.plural(L.length, 'hole')}`, 'main')}</div><div class="list">${L.map(h => { const b = GT.S.book.holes[h.id]; return `<div><span class="grow"><b>${GT.W.holes.indexOf(h) + 1}. ${safe(h.name)}</b><small>Par ${h.par}, ${Math.round(h.len * GT.YD)} yards${b ? `, record ${b.best} by ${safe(b.by)}` : ''}</small></span>${btn('playhole', h.id, 'Play', 'small')}</div>`; }).join('')}</div>
      ${R.length ? `<section><h3>Your best rounds</h3><div class="list">${R.slice().sort((a, b) => a.to / a.holes - b.to / b.holes).slice(0, 5).map(r => `<div><span class="grow"><b>${GT.plural(r.holes, 'hole')} in ${r.n}</b><small>${GT.dateText(r.day)}</small></span><b class="num">${toPar(r.to)}</b></div>`).join('')}</div></section>` : ''}`;
    },
    you: () => '<div id="dressHere"></div>',
    clubs() {
      const S = GT.S, L = GT.CLUBSETS || [], shop = GT.free() || GT.W.builds.some(b => b.type === 'shop'); return `<p>${shop ? 'Better clubs forgive a badly timed swing. They will not do the swinging.' : 'Better clubs are sold in a pro shop. You will need to build one.'}</p><div class="list">${L.map((c, i) => { const has = S.me.clubs >= i, star = c.star && GT.W.stars < c.star && !GT.free(); return `<div><span class="grow"><b>${c.name}</b><small>${c.line}</small></span>${has ? `<b class="up">${S.me.clubs === i ? 'In your bag' : 'Outgrown'}</b>` : btn('clubs', i, star ? GT.plural(c.star, 'star') : m(c.cost), 'small main', !shop || star || i !== S.me.clubs + 1 || !GT.can(c.cost))}</div>`; }).join('')}</div>`;
    },
    after(el) { const d = el.querySelector('#dressHere'); if (d && GT.dressUp) GT.dressUp(d, GT.S.me); },
  };

  V.book = {
    title: () => 'Record book',
    main() {
      const B = GT.S.book, W = GT.W; return `<section><h3>Hole records</h3><table><tbody>${W.holes.map((h, i) => { const b = B.holes[h.id]; return `<tr><td>${i + 1}. ${safe(h.name)}</td><td>${b ? safe(b.by) : ''}</td><td class="n"><b>${b ? b.best : ''}</b></td></tr>`; }).join('') || '<tr><td>No holes yet.</td></tr>'}</tbody></table></section>
      <section><h3>Holes in one</h3>${B.aces.length ? `<div class="list">${B.aces.slice(0, 12).map(a => `<div><span class="grow"><b>${safe(a.name || a.by || '')}</b><small>${safe(a.hole || a.holeName || '')}, year ${GT.year(a.day)}</small></span></div>`).join('')}</div>` : '<p class="dim">None yet. It will be somebody’s best day, and an expensive round of drinks.</p>'}</section>
      <section><h3>Champions</h3>${B.champs.length ? `<div class="list">${B.champs.map(c => `<div><span class="grow"><b>${safe(c.name)}</b><small>${safe(c.event)}, year ${GT.year(c.day)}</small></span><b class="num">${toPar(c.to)}</b></div>`).join('')}</div>` : '<p class="dim">Host a tournament and the winner goes in here for good.</p>'}</section>`;
    },
  };
  V.news = { title: () => 'News', main: () => `<div class="list">${GT.S.news.map((n, i) => `<button data-act="news" data-v="${i}" ${n.at ? '' : 'disabled style="opacity:1"'}><span class="grow">${safe(n.text)}<small>${GT.dateText(n.day)}</small></span>${n.at ? GT.icon('find') : ''}</button>`).join('') || '<p class="dim">No news is good news.</p>'}</div>` };

  /* ---------- opening, drawing and closing ---------- */
  P.open = function (name, data) { if (!V[name]) return; if (GT.tools.on || GT.tools.job) GT.tools.close(); const fresh = P.name !== name || (data && data.id !== P.data.id); P.name = name; P.data = data || {}; if (data && data.tab) P.tab[name] = data.tab; drawn = ''; draw(); if (fresh) { const b = $('panel').querySelector('.body'); if (b) b.scrollTop = 0; } GT.emit('panel', name); };
  P.close = function (quiet) { if (!P.name) return; P.name = null; $('panel').hidden = true; $('panel').innerHTML = ''; drawn = ''; if (!quiet) GT.emit('panel', null); else GT.emit('panel', null); };
  P.toggle = (name, data) => P.name === name && !data ? P.close() : P.open(name, data);
  P.refresh = () => { if (P.name) draw(); };
  function draw() {
    const v = V[P.name], el = $('panel'); if (!v || !GT.S) return P.close(); mugs = []; const tab = v.tabs ? P.tab[P.name] || v.tabs[0][0] : 'main'; let html;
    html = `<header><h2>${safe(v.title())}</h2><button data-act="close" aria-label="Close">${GT.icon('close')}</button></header>${v.tabs ? `<div class="ptabs" role="tablist">${v.tabs.map(([k, n]) => `<button role="tab" data-act="ptab" data-v="${k}" aria-selected="${k === tab}">${n}</button>`).join('')}</div>` : ''}<div class="body">${v[tab]()}</div>`;
    if (html === drawn) return; const busy = document.activeElement, typing = busy && el.contains(busy) && /INPUT|SELECT|TEXTAREA/.test(busy.tagName); if (drawn && (held || typing)) return; if (drawn && el.querySelector('#dressHere')) return;
    const b = el.querySelector('.body'), y = b ? b.scrollTop : 0, tabs = el.querySelector('.ptabs'), x = tabs ? tabs.scrollLeft : 0, key = busy && el.contains(busy) && busy.dataset ? [busy.dataset.act, busy.dataset.v] : null, had = el.dataset.at === P.name + tab;
    el.innerHTML = html; el.hidden = false; el.dataset.at = P.name + tab; drawn = html; if (had) el.querySelector('.body').scrollTop = y; const nt = el.querySelector('.ptabs'); if (nt) nt.scrollLeft = x; if (key) { const f = [...el.querySelectorAll('[data-act]')].find(q => q.dataset.act === key[0] && q.dataset.v === key[1]); if (f) f.focus({ preventScroll: true }); }
    P.paint(el); if (v.after) v.after(el);
  }
  // Faces and thumbnails are canvases; fill them in after the markup is there.
  P.paint = function (el, looks) { const L = looks || mugs; for (const c of el.querySelectorAll('canvas[data-mug]')) { const g = c.getContext('2d'), s = c.width; g.save(); g.translate(s / 2, s * 1.86); try { GT.drawPerson(g, L[+c.dataset.mug] || {}, s * 1.95, { pose: 'stand', face: 0.9, t: 0 }); } catch (e) { console.error(e); } g.restore(); } if (GT.drawThing) for (const c of el.querySelectorAll('canvas[data-kind]')) GT.thumb(c); };

  /* ---------- what the buttons do ---------- */
  const beep = k => GT.sound && GT.sound.ui && GT.sound.ui(k), oops = why => { if (why) { beep('no'); GT.note(why, 'bad'); } };
  const byId = id => GT.W.holes.find(h => h.id === +id);
  const A = {
    close: () => P.close(), ptab: v => { P.tab[P.name] = v; drawn = ''; $('panel').querySelector('.body').scrollTop = 0; }, panel: v => P.open(v),
    borrow: v => { const r = GT.borrow(+v); if (r && r.why) oops(r.why); else beep('cash'); }, repay: v => { const r = GT.repay(Math.min(+v, GT.S.loan)); if (r && r.why) oops(r.why); }, ads: v => { GT.W.ads = +v; },
    hire: v => { const r = GT.hire(v); if (r && r.why) oops(r.why); else beep('build'); }, fire: v => { const s = GT.W.staff.find(q => q.id === +v || q.id === v); if (s) GT.ask(`Let ${s.name} go?`, 'They will take their own mug with them.', 'Let them go', () => { GT.fire(s); P.refresh(); }); },
    golfer: v => { const g = GT.findGolfer(v) || GT.golfers.find(q => String(q.id) === v); if (g) { P.open('golfer', { id: g.id, name: g.name }); GT.look(g.x, g.y, Math.max(GT.view.z, 1), 500); } }, follow: v => { const g = GT.golfers.find(q => String(q.id) === v); GT.follow = GT.follow === g ? null : g; if (GT.follow && GT.view.z < 1) GT.look(g.x, g.y, 1.2, 500); },
    playhole: v => { const h = byId(v); if (h) startPlay([h]); }, playall: () => startPlay(GT.openHoles(GT.W)),
    openhole: v => { const h = byId(v); h.open = !h.open; GT.emit('holes', GT.W); }, see: v => { const h = byId(v), p = h.line[h.line.length >> 1]; GT.follow = null; GT.look(p.x, p.y, GT.clamp(GT.view.w / (h.len * 60), 0.45, 1.1), 600); },
    movepin: v => { const h = byId(v); GT.tools.start({ text: 'Tap a spot on a green for the flag.', click: p => { const r = GT.movePin(h, p.x, p.y); if (!r.ok) { oops(r.why); return false; } beep('build'); }, after: () => P.open('hole', { id: h.id }) }); }, movetee: v => { const h = byId(v); GT.tools.start({ text: 'Tap a tee square to start the hole from.', click: p => { const r = GT.moveTee(h, p.x, p.y); if (!r.ok) { oops(r.why); return false; } beep('build'); }, after: () => P.open('hole', { id: h.id }) }); },
    namehole: v => { const h = byId(v); GT.askText('Name this hole', h.name, 28, t => { h.name = t; GT.emit('holes', GT.W); P.refresh(); }); }, rename: () => GT.askText('Name the club', GT.S.name, 24, t => { if (GT.W.name === GT.S.name) GT.W.name = t; GT.S.name = t; GT.emit('settings'); P.refresh(); }),
    uphole: v => { const h = byId(v); GT.reorder(h, GT.W.holes.indexOf(h) - 1); }, downhole: v => { const h = byId(v); GT.reorder(h, GT.W.holes.indexOf(h) + 1); }, drophole: v => { const h = byId(v); GT.ask(`Remove ${h.name}?`, 'The grass and bunkers stay, but it stops being a hole and its records go. This cannot be undone.', 'Remove it', () => { GT.dropHole(h); P.close(); }); },
    better: v => { const b = GT.W.builds.find(q => q.id === +v), r = GT.upgrade(b); if (r.ok) beep('cash'); else oops(r.why); }, knock: v => { const b = GT.W.builds.find(q => q.id === +v); GT.ask(`Pull down the ${GT.buildName(b).toLowerCase()}?`, 'You get back about a quarter of what it cost.', 'Pull it down', () => { const r = GT.demolish(b); if (r.ok) P.close(); else oops(r.why); }); },
    enter: v => { const r = GT.enterEvent(!!v); if (r && r.why) oops(r.why); }, callof: () => GT.ask('Call it off?', 'Most of the deposit is lost, and people will talk.', 'Call it off', () => { GT.cancelEvent(); P.refresh(); }), book: v => { const [k, d] = v.split(':'), r = GT.bookEvent(k, GT.S.day + +d); if (r && r.why) oops(r.why); else beep('cash'); },
    gosite: v => { P.close(); GT.goSite(+v); }, buysite: v => { const o = GT.siteOffers()[+v]; GT.ask(`Buy ${o.name}?`, `${m(o.price)} for a shed and a field in the ${GT.BIOMES[o.biome].name.toLowerCase()}. You can go back and forth between your courses.`, 'Buy it', () => { const r = GT.buySite(o); if (r && r.why) oops(r.why); else { beep('star'); P.close(); GT.goSite(GT.S.sites.length - 1); } }); },
    clubs: v => { const c = GT.CLUBSETS[+v]; if (!GT.can(c.cost)) return oops('You cannot afford those yet.'); GT.spend(c.cost, 'other'); GT.S.me.clubs = +v; beep('cash'); }, news: v => { const n = GT.S.news[+v]; if (n && n.at) { GT.follow = null; GT.look(n.at.x, n.at.y, Math.max(1, GT.view.z), 600); } },
  };
  function startPlay(L) { P.close(); GT.tools.close(); GT.play.start({ holes: L }); }
  GT.panelAct = (a, v) => { if (A[a]) { A[a](v); P.refresh(); return true; } return false; };
  const el = $('panel');
  el.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; if (b.dataset.act !== 'better') beep('tap'); drawn = drawn && drawn + ' '; A[b.dataset.act] && A[b.dataset.act](b.dataset.v); if (P.name) draw(); });
  const change = e => {
    const i = e.target, k = i.dataset.in, W = GT.W; if (!k) return; if (k === 'fee') { W.fee = +i.value; $('outFee').textContent = m(W.fee); if (GT.feeWords) $('feeSay').textContent = GT.feeWords(W); } else if (k === 'food') { W.food = +i.value; $('outFood').textContent = foodWord(W.food); } else if (k === 'dues') { W.dues = +i.value; $('outDues').textContent = m(W.dues); }
    else if (k === 'zone' && e.type === 'change') { const s = W.staff.find(q => String(q.id) === i.dataset.v), v = i.value, ids = W.holes.map(h => h.id); if (s) GT.zone(s, v === 'all' ? 'all' : v === 'a' ? ids.slice(0, 9) : v === 'b' ? ids.slice(9) : [+v]); i.blur(); }
  };
  el.addEventListener('input', change); el.addEventListener('change', e => { change(e); if (e.target.type === 'range') e.target.blur(); });
  el.addEventListener('pointerdown', () => { held = true; }); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { held = false; });
})();
