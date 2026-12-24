/* The front page of the club: one button for each page, with the number people look for, and the page on how the club is liked.
 * Every page behind a button has an arrow back (panels.js). A dot marks what is waiting for an answer. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, meter } = P.parts;
  const people = n => GT.plural(n, 'person', 'people');
  // [icon, name, what it says, action, value, whether something waits there]
  function tiles(W) {
    const S = GT.S,
      L = [],
      open = GT.openHoles(W).length,
      crew = W.staff.filter(s => s.kind !== 'pro').length,
      take = Object.values(S.today).reduce((a, v) => a + v, 0),
      add = (icon, name, says, act, v, dot) => L.push(`<button data-act="${act}" data-v="${v}">${GT.icon(icon)}<b>${name}</b><small>${safe(says)}</small>${dot ? `<i class="dot" role="img" aria-label="Something is waiting here"></i>` : ''}</button>`),
      page = (key, icon, name, says, dot) => add(icon, name, says, 'clubtab', key, dot);
    page('holes', 'flag', 'Holes', W.holes.length ? `${GT.plural(W.holes.length, 'hole')}, side by side` : 'None yet');
    page('tees', 'clock', 'Tee times', W.soc && W.soc.ask ? (GT.isCompany(W.soc.ask) ? 'A company asks' : 'A society asks') : open ? `${GT.weekPlan(W).groups} booked` : 'None yet', W.soc && W.soc.ask);
    page('money', 'coins', 'Money', `${take < 0 ? '−' : '+'}${m(Math.abs(take), 1)} today`);
    page('prices', 'tag', 'Prices', `${m(W.fee)} a hole`);
    page('staff', 'staff', 'Staff', crew ? people(crew) : 'Nobody yet', open && !W.staff.some(s => s.kind === 'green'));
    if (GT.isOpen('pros')) page('pros', 'pro', 'Pros', GT.pros(W).length ? people(GT.pros(W).length) : 'Nobody yet');
    if (GT.famousOpen(W) || W.famous) {
      const F = GT.famousList(W);
      page('famous', 'star', 'Famous', F.ask ? 'Wants a house' : F.due ? (F.due.on ? 'Here now' : `Coming ${GT.DAYS[GT.weekday(F.due.day)]}`) : F.homes.length ? `${GT.plural(F.homes.length, 'neighbour')}` : 'Nobody yet', F.ask);
    }
    if (GT.shopSpace(W)) page('shop', 'bag', 'Shop', `${m(Object.values(GT.shopOf(W).sold).reduce((a, v) => a + v.take, 0), 1)} this week`);
    if (GT.isOpen('members')) page('members', 'heart', 'Members', `${W.members.length} of ${GT.memberRoom(W)}`);
    page('house', 'house', 'Clubhouse', GT.companiesWhyNot(W) ? `Food and looks` : `${GT.companyShare(W)}% pick you`, W.soc && W.soc.ask && GT.isCompany(W.soc.ask));
    if (open && GT.kidsOn()) {
      const K = GT.kids(),
        k = GT.leadOf();
      page('kids', 'kid', 'Youngsters', !k ? 'Nobody yet' : K.ask ? 'A question' : K.ev <= S.day ? 'Playing today' : `${GT.kidShort(k)}, level ${Math.round(GT.kidLevel(k))}`, !!K.ask);
    }
    if (S.mode === 'career' && !(S.chal && !S.chal.over)) {
      const K = GT.skillPoints();
      if (K.all) page('skills', 'skill', 'Skills', K.left ? GT.plural(K.left, 'point') : `${Object.values(GT.career().skills).reduce((a, v) => a + v, 0)} learned`, K.left > 1 && !GT.career().auto && GT.TREE.some(q => !GT.canLearn(q.key)));
    }
    page('stats', 'chart', 'Statistics', W.daily && W.daily.length ? 'Day by day' : 'From tonight');
    if (open && GT.isOpen('county')) add('map', 'County map', 'Towns, visitors', 'panel', 'county');
    if (open && GT.isOpen('rivals')) {
      const M = GT.rivals(W).match,
        me = GT.rivalTable(W).find(q => !q.i),
        asked = M && M.state === 'asked';
      add('flag', 'Rival clubs', asked ? 'A match offer' : me ? `You are ${GT.placeWord(me.place)}` : 'The league', 'league', '', asked);
    }
    add('news', 'News', GT.unread ? `${GT.unread > 99 ? 'Over 99' : GT.unread} new` : S.news.length ? 'All read' : 'Nothing yet', 'panel', 'news');
    return L.join('');
  }
  V.club.main = function () {
    const W = GT.W,
      S = GT.S,
      need = W.stars < 5 && GT.starList ? GT.starList(W) : [],
      here = GT.golfers ? GT.golfers.length : 0,
      goals = GT.goals && !GT.free() ? GT.goals(W) : [],
      jobs = GT.perksOpen(W),
      waits = GT.jobsDone(W) || GT.perks(W).offers.length;
    return `${P.chalCard ? P.chalCard() : ''}<p><b>${people(here)}</b> here now, and <b>${GT.commas(W.stats.visitors)}</b> ${W.stats.visitors === 1 ? 'visitor' : 'visitors'} so far.</p>
      <div class="tiles">${tiles(W)}</div>
      <div class="wrap">${jobs ? btn('clubtab', 'jobs', 'Goals and sponsors', waits ? 'small main' : 'small') : ''}${btn('clubtab', 'about', `Reputation ${Math.round(W.rep)}`, 'small')}${GT.openHoles(W).length ? btn('panel', 'board', 'Leaders', 'small') : ''}${btn('panel', 'book', 'Records', 'small')}${GT.canSell(S) && !GT.career().sold.length ? '' : btn('clubtab', 'sell', 'Sell up', 'small')}${GT.siteOffers ? btn('panel', 'sites', 'Your courses', 'small') : ''}</div>
      <section><h3>${W.stars >= 5 ? 'Five stars. There is nowhere further up.' : `What the ${['', 'second', 'third', 'fourth', 'fifth'][W.stars]} star needs`}</h3>${need.length ? P.starRows(GT.starSteps(W)) : ''}${W.stars >= 5 ? `<p>${!GT.S.flags.won ? 'Next comes the major.' : !GT.S.flags.world ? 'What is left is the world championship. It is under Events.' : 'You have done everything there is to do, and you are still here. Morag is glad.'}</p>` : ''}</section>
      ${jobs && GT.jobs(W).length ? `<section><h3>Goals that pay</h3><div class="list">${P.jobRows(W, true)}</div></section>` : ''}
      ${goals.length ? `<section><h3>${jobs ? 'Milestones' : 'Goals'}</h3><div class="list">${goals.map(q => `<div><span class="grow"><b>${safe(q.text)}</b><span class="meter" style="display:block;margin-top:5px"><i style="background:var(--teal);width:${GT.clamp((q.have / q.need) * 100, 0, 100).toFixed(0)}%"></i></span></span><b class="num up">${m(q.gift)}</b></div>`).join('')}</div></section>` : ''}`;
  };
  V.club.about = function () {
    const W = GT.W,
      C = GT.rateCourse(W),
      open = GT.openHoles(W).length,
      why = GT.demandWhy ? GT.demandWhy(W) : [],
      grass = GT.courseCondition && open ? GT.courseCondition(W) : 0,
      left = GT.stagesLeft(),
      bar = (name, v, of, says) => `<div><span>${name}</span>${meter(v, of)}<span class="num">${says}</span></div>`;
    return `<section><h3>What people say about us</h3><div class="bars" style="margin-top:8px">${bar('Reputation', W.rep, 100, Math.round(W.rep))}${bar('Holes', C.fun, 10, C.fun.toFixed(1))}${bar('Views', C.beauty, 10, C.beauty.toFixed(1))}${bar('Variety', C.variety, 10, C.variety.toFixed(1))}${bar('Grass', grass, 1, open ? Math.round(grass * 100) + '%' : 'none')}</div></section>
      ${why.length ? `<section><h3>Why people come, or stay away</h3>${why.map(w => `<div class="need"><b class="${w.up ? 'up' : 'down'}" style="width:22px;text-align:center">${w.up ? '+' : '−'}</b><span>${w.text}</span></div>`).join('')}</section>` : ''}
      ${P.sortsHere ? P.sortsHere(W) : ''}
      ${left.length ? `<section><h3>Still to come</h3>${left.slice(0, 3).map(q => `<div class="split"><span>${q.name}</span><span class="dim">${q.need}</span></div>`).join('')}</section>` : ''}`;
  };
  A.goback = () => P.back();
})();
