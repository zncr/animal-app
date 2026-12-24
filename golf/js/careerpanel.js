/* The page with the skill tree and who it brings, the page for selling the club, and what a hole gets from the skills. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, meter, fold, beep, oops } = P.parts;
  const ICONS = { easy: 'heart', serious: 'flag', business: 'coins', academy: 'staff' };
  const words = ['Hardly at all', 'A little', 'Fairly well', 'Well', 'Very well'];
  const suits = v => words[v < 0.2 ? 0 : v < 0.4 ? 1 : v < 0.6 ? 2 : v < 0.8 ? 3 : 4];

  /* ---------- the tree ---------- */
  function step(q, k, have, left) {
    const s = q.steps[k],
      on = have > k,
      next = have === k,
      cost = GT.SKILL_COST[k];
    return `<li class="${on ? 'on' : next ? 'next' : ''}"><i class="node" aria-hidden="true">${on ? GT.icon('check') : k + 1}</i><div><b>${safe(s.name)}</b><p class="dim">${safe(s.line)}</p><ul>${s.gives.map(g => `<li>${safe(g)}</li>`).join('')}</ul>${on ? '' : next ? btn('learn', q.key, `Learn it, ${GT.plural(cost, 'point')}`, left >= cost ? 'small main' : 'small', left < cost) : `<small class="dim">${GT.plural(cost, 'point')}</small>`}</div></li>`;
  }
  function guests(W, key) {
    const f = GT.clientFit(W)[key];
    if (!f) return '';
    const weak = f.parts.filter(q => q.v < 0.75).sort((a, b) => (1 - b.v) * b.share - (1 - a.v) * a.share);
    return `<div class="suits"><div class="split"><span>Your course suits them</span><b>${suits(f.v)}</b></div>${meter(f.v * 10)}${weak[0] ? `<p class="dim">${safe(weak[0].tip)}</p>` : ''}${fold('What they look at', `<div class="bars">${f.parts.map(q => `<div><span>${safe(q.name)}</span>${meter(q.v * 10)}<span class="num">${Math.round(q.v * 10)}</span></div>`).join('')}</div>`)}</div>`;
  }
  V.club.skills = function () {
    const W = GT.W,
      S = GT.S;
    if (S.mode === 'sandbox') return '<p class="lead">In a sandbox every skill is open. Build whatever you like.</p>';
    if (S.chal && !S.chal.over) return '<p class="lead">Everybody plays a challenge without skills, so that the medals are fair.</p>';
    const C = GT.career(),
      Q = GT.skillPoints(),
      open = GT.openHoles(W).length > 0;
    const from = [['Stars', Q.stars], ['Goals reached', Q.goals], ['Happy golfers', Q.happy], ['Challenge medals', Q.medals], ['Clubs sold', Q.sold], ['Your young golfers', Q.kids]]; // prettier-ignore
    const pick = Q.left && GT.moragsPick(W);
    return `<div class="top1 points"><div class="split"><h3>${Q.left ? `${GT.plural(Q.left, 'point')} to spend` : 'No points to spend'}</h3><b class="pts">${Q.left}</b></div><p>${GT.nextPoint(W).slice(0, 2).join(' ')}</p>
      <div class="split"><span><b>Let Morag choose</b><small class="dim" style="display:block">She goes by what suits your course.</small></span><span class="seg"><button data-act="moragpicks" data-v="1" aria-pressed="${C.auto}">On</button><button data-act="moragpicks" data-v="" aria-pressed="${!C.auto}">Off</button></span></div>
      ${!C.auto && pick && Q.left ? `<p class="dim">Morag would go for ${safe(GT.TREE.find(q => q.key === pick).name)}.</p>` : ''}</div>
      <p class="dim">Your skills are yours. They come with you if you sell the club. No course pleases everybody: what the serious ones want is what the easygoing ones do not.</p>
      <div class="tree">${GT.TREE.map(q => {
        const have = C.skills[q.key] || 0;
        return `<section class="branch b-${q.key}"><header>${GT.icon(ICONS[q.key] || 'star')}<div><h3>${safe(q.name)}</h3><small>${safe(q.who)}</small></div><b class="num">${have} of 3</b></header><p class="dim">${safe(q.want)}</p>${open && have && !q.fit ? guests(W, q.key) : ''}<ol>${q.steps.map((_, k) => step(q, k, have, Q.left)).join('')}</ol></section>`;
      }).join('')}</div>
      ${fold('Where your points came from', `<div class="list">${from.map(q => `<div><span class="grow">${q[0]}</span><b class="num">${q[1]}</b></div>`).join('')}<div><span class="grow"><b>Spent</b></span><b class="num">${Q.spent}</b></div></div>`, GT.plural(Q.all, 'point'))}`;
  };
  A.learn = v => {
    const r = GT.learn(v);
    if (!r.ok) return oops(r.why);
    beep('star');
    GT.moment(`<header><h2>${safe(r.step.name)}</h2></header><div class="body"><p class="lead">${safe(r.step.line)}</p><ul class="gives">${r.step.gives.map(g => `<li>${safe(g)}</li>`).join('')}</ul></div><div class="foot"><button class="main" data-x>Good</button></div>`);
  };
  A.moragpicks = v => GT.moragPicks(!!v);

  // Who came this week, for the page about the club's name.
  P.sortsHere = function (W) {
    const L = Object.keys(GT.SORTED).filter(k => GT.skill(k));
    if (!L.length || !GT.openHoles(W).length) return '';
    const q = GT.guestsBySort(W),
      n = q.was && q.now.all < 40 ? q.was : q.now;
    if (!n.all) return '';
    const other = n.all - L.reduce((a, k) => a + n[k], 0),
      top = Math.max(1, other, ...L.map(k => n[k]));
    return `<section><h3>Who comes to play</h3><div class="bars" style="margin-top:6px">${L.map(k => [GT.SORTED[k].name, n[k]]).concat([['Everyone else', other]]).map(z => `<div><span>${z[0]}</span><span class="meter"><i style="background:var(--teal);width:${((z[1] / top) * 100).toFixed(0)}%"></i></span><span class="num">${z[1]}</span></div>`).join('')}</div><p class="dim">${n === q.now ? 'So far this week.' : 'Last week.'}</p><div class="wrap">${btn('clubtab', 'skills', 'What they want', 'small')}</div></section>`; // prettier-ignore
  };

  /* ---------- a hole ---------- */
  P.hardHole = function (h) {
    if (h.wrong) return '';
    const pots = h.pots || GT.skillOpen(GT.HARD.pots),
      far = h.far || GT.skillOpen(GT.HARD.far);
    if (!pots && !far) return '';
    const sand = GT.hasSand(GT.W, h);
    return `<section><h3>Make it a proper test</h3>${pots ? `<div class="split" style="margin-top:8px"><span><b>Pot bunkers</b><small class="dim" style="display:block">${sand || h.pots ? 'Deep, with walls. Some people need two goes to get out.' : 'It has no bunkers to dig deeper.'}</small></span>${btn('pots', h.id, h.pots ? 'Fill them in' : `Dig, ${m(GT.potCost())}`, 'small', !h.pots && !sand)}</div>` : ''}${far ? `<div class="split" style="margin-top:8px"><span><b>Championship tee</b><small class="dim" style="display:block">The back tee goes as far back as your land allows.</small></span>${btn('fartee', h.id, h.far ? 'Put it back' : `Move it, ${m(GT.farCost())}`, 'small')}</div>` : ''}<p class="dim"><small>Good players love it. Beginners will not.</small></p></section>`;
  };
  const byId = v => GT.W.holes.find(h => h.id === +v);
  A.pots = v => {
    const h = byId(v),
      r = GT.setPots(h, !h.pots);
    if (!r.ok) return oops(r.why);
    beep('build');
  };
  A.fartee = v => {
    const h = byId(v),
      r = GT.setFar(h, !h.far);
    if (!r.ok) return oops(r.why);
    beep('build');
    if (h.far) GT.note(`From the back it is now ${GT.far(r.len)}.`, 'good');
  };

  /* ---------- selling up ---------- */
  function soldList() {
    const L = GT.career().sold;
    if (!L.length) return '';
    return `<section><h3>Clubs you have sold</h3><div class="list">${L.map(q => `<div><i class="dotc" style="background:${q.a};border-color:${q.b}"></i><span class="grow"><b>${safe(q.name)}</b><small>${GT.plural(q.stars, 'star')}, ${GT.plural(q.holes, 'hole')}, sold in year ${GT.year(q.day)}</small></span><b class="num">${m(q.price, 1)}</b></div>`).join('')}<div><span class="grow"><b>In all</b></span><b class="num up">${m(L.reduce((a, q) => a + q.price, 0), 1)}</b></div></div></section>`;
  }
  V.club.sell = function () {
    const S = GT.S,
      why = GT.canSell(S);
    if (why) return `<p class="lead">${safe(why)}</p>${soldList()}`;
    const q = GT.clubOffer(S),
      kids = S.kids && S.kids.list ? S.kids.list.length : 0,
      say = q.stars < 2 ? 'It is not much of an offer. It is not much of a club yet.' : q.stars < 4 ? 'A fair offer. A better club would fetch a good deal more.' : 'People have been fighting over this one.';
    const row = (name, v) => `<div><span class="grow">${name}</span><b class="num ${v < 0 ? 'down' : ''}">${v < 0 ? '−' : ''}${m(Math.abs(v))}</b></div>`;
    return `<div class="top1"><h3>Somebody would pay ${m(q.price)}</h3><p>${say}</p></div>
      <div class="list">${q.rows.map(r => row(r.name, r.v)).join('')}${q.bank ? row('Money in the bank', q.bank) : ''}${q.loan ? row('Your loan, paid back', -q.loan) : ''}<div><span class="grow"><b>Left for you</b></span><b class="num up">${m(q.all)}</b></div></div>
      <section><h3>What comes with you</h3><div class="need">${GT.icon('coins')}<span><b>${m(q.take)}</b> to put into the next club, on top of what it starts with. The rest is retired money, and goes on your career.</span></div><div class="need">${GT.icon('star')}<span>All your skills and trophies.</span></div>${kids ? `<div class="need">${GT.icon('staff')}<span>${kids === 1 ? 'Your young golfer' : `Your ${kids} young golfers`}.</span></div>` : ''}<div class="need">${GT.icon('flag')}<span>${safe(S.name)} goes on without you. It will be one of the rival clubs near your next one, under new owners.</span></div></section>
      <div class="wrap">${btn('sellup', '', `Sell and choose new land`, 'main')}</div><p class="dim">Nothing is sold until you have chosen the land and signed. Until then you can change your mind.</p>${soldList()}`;
  };
  GT.sellUp = async function () {
    const S = GT.S,
      box = GT.packUp();
    if (!box.ok) return oops(box.why);
    try {
      if (GT.saves) await GT.saves.put();
    } catch (e) {
      return GT.note((e && e.message) || 'The club could not be saved first, so nothing was sold.', 'bad');
    }
    if (GT.S !== S) return;
    P.close();
    await GT.menu.move(box);
  };
  A.sellup = () => GT.sellUp();
})();
