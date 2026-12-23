/* The clubhouse page: the kitchen, the rooms, the companies who choose between the clubs of the county, and how the place looks. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, fold, meter, beep, oops } = P.parts;
  const NAMES = { food: 'food', seat: 'rooms', golf: 'course' };
  const dots = n => `<span class="lvls" role="img" aria-label="Level ${n} of 3">${[1, 2, 3].map(k => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span>`;

  function part(W, what, title, effect) {
    const L = what === 'food' ? GT.KITCHEN : GT.SEATING,
      n = GT.house(W)[what],
      T = L[n],
      N = L[n + 1],
      no = N && GT.houseWhyNot(W, what);
    return `<section><h3>${title}</h3><div class="split"><span><b>${T.name}</b></span>${dots(n)}</div><p class="dim">${T.line} ${effect(n)}</p>
      ${N ? `<div class="list"><div><span class="grow"><b>${N.name}</b><small>${N.line} ${m(N.keep)} a day to run.</small>${no ? `<small class="warn">${no}</small>` : ''}</span>${btn('house', what, `Improve<small>${m(GT.costOf(N.cost))}</small>`, 'small main', no)}</div></div>` : '<p class="up"><b>There is nothing better in the county.</b></p>'}</section>`;
  }
  function companies(W) {
    const no = GT.companiesWhyNot(W),
      L = GT.venues(W).slice().sort((a, b) => b.share - a.share),
      need = GT.venueNeeds(W),
      picks = GT.house(W).picks,
      soon = GT.companyDays(W);
    const row = q =>
      `<div class="venue ${q.us ? 'us' : ''}"><div class="split"><span><b>${safe(q.name)}</b>${q.us ? ' <small class="dim">you</small>' : ''}</span><b class="num">${q.share}%</b></div><div class="bars">${['food', 'seat', 'golf'].map(k => `<div><span>${{ food: 'Food', seat: 'Rooms', golf: 'Course' }[k]}</span>${meter(q[k])}<span class="num">${q[k].toFixed(1)}</span></div>`).join('')}</div></div>`;
    return `<section><h3>Company days</h3><p>Companies pay far more than other groups: dearer golf, a better lunch, and ${m(GT.roomHire(W))} to hire a room. They compare the clubs and pick one.</p>
      ${no ? `<p class="warn"><b>${no}</b></p>` : `<p>About <b>${GT.companyShare(W)} in 100</b> would pick you. Better ${NAMES[need]} would win the most of them over.</p>`}
      ${soon.length ? `<div class="list">${soon.map(q => `<div><span class="grow"><b>${safe(GT.societyName(q).replace(/^t/, 'T'))}</b><small>${q.n} people, ${P.parts.inDays(q.day)}</small></span><b class="num up">${m(q.sum)}</b></div>`).join('')}</div>` : ''}
      ${W.soc && W.soc.ask && GT.isCompany(W.soc.ask) ? btn('clubtab', 'tees', 'A company is waiting for an answer', 'main') : ''}
      ${fold('You and the other clubs', L.map(row).join(''), `You: ${GT.companyShare(W)}%`)}
      ${picks.length ? fold('Who chose what lately', `<div class="list">${picks.map(q => `<div><span class="grow"><b>${safe(q.who.replace(/^t/, 'T'))}</b><small>${safe(GT.whyPick(q))}</small></span><small class="dim">${P.when(q.day)}</small></div>`).join('')}</div>`, `${picks.filter(q => !q.club).length} of ${picks.length} chose you`) : ''}</section>`;
  }
  function looks(W) {
    const H = GT.house(W),
      sw = (what, L) => `<div class="swatches" role="group" aria-label="${what === 'wall' ? 'Walls' : 'Roof'}">${L.map(([name, col], k) => `<button data-act="housecol" data-v="${what}:${k}" aria-pressed="${H[what] === k}" aria-label="${name}" title="${name}"><i style="background:${col || 'repeating-linear-gradient(45deg,#fff 0 5px,#cfdcd6 5px 10px)'}"></i></button>`).join('')}</div>`;
    if (!GT.clubLvl(W)) return '<section><h3>How it looks</h3><p class="dim">Nobody paints a shed. Build a real clubhouse and you can choose its colours and dress it up.</p></section>';
    return `<section><h3>How it looks</h3><p class="lead">Walls</p>${sw('wall', GT.WALLS)}<p class="lead">Roof</p>${sw('roof', GT.ROOFS)}
      <div class="list">${Object.entries(GT.DECOR).map(([k, T]) => `<div><span class="grow"><b>${T.name}</b><small>${T.line}</small></span>${H.decor.includes(k) ? `<span class="up">${GT.icon('check')}</span>` : btn('decor', k, m(GT.costOf(T.cost)), 'small', !GT.can(GT.costOf(T.cost)))}</div>`).join('')}</div>
      <p class="dim"><small>Colours are free. The board by the door shows your stars, and the terrace fills up as the rooms get better.</small></p></section>`;
  }
  V.club.house = function () {
    const W = GT.W,
      b = W.builds.find(q => q.type === 'club'),
      lvl = GT.clubLvl(W),
      H = GT.house(W),
      T = GT.BUILDS.club;
    return `<div class="housepic"><canvas data-kind="build" data-key="club:${lvl}:${GT.houseLook ? GT.houseLook(W) : ''}" width="640" height="400"></canvas></div>
      <div class="split"><span><b>${T.names[lvl]}</b></span><span class="dim">${m(GT.stat(b, 'keep') + GT.houseKeep(W))} a day to run</span></div>
      ${T.names[lvl + 1] && b ? btn('building', b.id, `Look at the ${T.names[lvl + 1].toLowerCase()}`, 'small') : ''}
      ${part(W, 'food', 'Kitchen', n => (n ? `People spend ${n * 20}% more on food here, and enjoy it.` : 'Better food sells for more, and people go home happier.'))}
      ${part(W, 'seat', 'Seating', n => (n ? `Room for ${n * 10}% more members.` : 'Better rooms make space for more members.'))}
      ${companies(W)}
      ${looks(W)}
      <div class="wrap">${btn('colours', '', 'Club colours and badge', 'small')}${btn('rename', '', 'Rename the club', 'small')}</div>`;
  };
  A.house = v => {
    const r = GT.improveHouse(GT.W, v);
    if (!r.ok) return oops(r.why);
    beep('build');
    GT.note(`${r.name}: open for business.`, 'good');
  };
  A.housecol = v => {
    const [what, k] = v.split(':');
    GT.paintHouse(GT.W, what, k);
    beep('tap');
  };
  A.decor = v => {
    const r = GT.buyDecor(GT.W, v);
    if (!r.ok) return oops(r.why);
    beep('build');
  };
})();
