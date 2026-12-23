/* The page Leaderboards: who is best at the club, and how the club stands in the country (board.js). */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, seg, mug } = P.parts;
  const par = to => (to === 0 ? 'Level' : to < 0 ? `${-to} under` : `${to} over`);
  let sort = 'hcp';
  const what = { you: 'You', member: 'Member', pro: 'Golf pro' };
  const row = q => `<div class="${q.kind === 'you' ? 'mine' : ''}"><b class="num rk">${q.pos}</b>${mug(q.look, 36)}<span class="grow"><b>${safe(q.name)}</b><small>${what[q.kind]}${q.best && sort !== 'best' ? `, best ${par(q.best.to).toLowerCase()} (${GT.plural(q.best.holes, 'hole')})` : sort === 'best' && q.best ? `, ${GT.plural(q.best.holes, 'hole')}` : ''}${q.wins && sort !== 'wins' ? `, ${GT.plural(q.wins, 'win')}` : ''}</small></span><b class="num">${sort === 'hcp' ? GT.hcpText(q.hcp) : sort === 'best' ? (q.best ? par(q.best.to) : 'None') : q[sort]}</b></div>`;
  P.honours = W => {
    const L = GT.honours(W);
    return `<section><h3>Honours board</h3>${L.length ? `<div class="oak">${L.slice(0, 16).map(c => `<div><span>Year ${c.year}</span><b>${safe(c.name)}</b></div>`).join('')}</div>` : '<p class="dim">Hold a club championship and the winner’s name goes up here in gold paint.</p>'}</section>`;
  };
  V.board = {
    up: 'club',
    title: () => 'Leaderboards',
    tabs: () => [['main', 'Our players'], ...(GT.isOpen('ranks') ? [['land', 'Clubs in the country']] : [])],
    main() {
      const W = GT.W,
        L = GT.players(W, sort),
        you = L.find(q => q.kind === 'you'),
        top = L.slice(0, 12),
        rest = L.slice(12);
      return `<div>${seg('ranksort', Object.entries(GT.SORTS).map(([k, q]) => [k, q.name]), sort)}</div>
      <div class="list">${top.map(row).join('')}${top.includes(you) ? '' : row(you)}</div>
      ${rest.length ? `<details><summary>${GT.plural(rest.length, 'more player')}</summary><div class="list">${rest.map(row).join('')}</div></details>` : ''}
      ${L.length < 2 ? '<p class="dim">You are the only one here so far. Members arrive with the second star.</p>' : ''}
      ${GT.isOpen('champ') ? P.honours(W) : ''}`;
    },
    land() {
      const W = GT.W,
        L = GT.country(W),
        you = L.find(c => c.you),
        inn = you.pos <= 100,
        K = W.ranks || { pos: 0, was: 0 },
        next = GT.nextRank(W),
        near = Math.min(you.pos, 100),
        show = [...new Set([1, 2, 3, ...[-3, -2, -1, 0, 1, 2, 3].map(k => near + k)])].filter(k => k > 0 && k <= 100),
        line = c => `<tr class="${c.you ? 'me' : ''}"><td>${c.pos <= 100 ? c.pos : ''}</td><td>${safe(c.name)}${c.near ? ' <small>next door</small>' : ''}</td><td class="n"><b>${c.pts.toFixed(1)}</b></td></tr>`,
        rows = [];
      show.forEach((k, i) => {
        if (i && k - show[i - 1] > 1) rows.push('<tr class="gap"><td colspan="3"></td></tr>');
        rows.push(line(L[k - 1]));
      });
      if (!inn) rows.push('<tr class="gap"><td colspan="3"></td></tr>', line(you));
      const parts = GT.clubPoints(W),
        weak = parts.slice().sort((a, b) => b.of - b.have - (a.of - a.have))[0];
      return `<div class="big"><div><b>${inn ? you.pos : 'Not yet'}</b><span>${inn ? 'in the country' : 'in the hundred best'}</span></div><div><b>${you.pts.toFixed(1)}</b><span>points of 100</span></div><div><b>${K.pos && K.was ? (K.was === K.pos ? 'Same' : `${K.was > K.pos ? 'Up' : 'Down'} ${Math.abs(K.was - K.pos)}`) : 'New'}</b><span>last Monday</span></div></div>
      ${next && !(inn && you.pos <= next.at) ? `<p>${next.at === 1 ? 'First place' : `A place in the top ${next.at}`} is worth ${m(next.gift)}. ${inn || next.at < 100 ? '' : `The last of the hundred has ${L[99].pts.toFixed(1)} points.`}</p>` : inn && next ? `<p>If you are still there on Monday, the almanac sends ${m(next.gift)}.</p>` : ''}
      <table class="rank"><thead><tr><th>Place</th><th>Club</th><th class="n">Points</th></tr></thead><tbody>${rows.join('')}</tbody></table>
      <section><h3>Where our points come from</h3><div class="bars pts" style="margin-top:8px">${parts.map(q => `<div><span>${q.name}</span><span class="meter"><i style="width:${((q.have / q.of) * 100).toFixed(0)}%"></i></span><span class="num" style="white-space:nowrap">${q.have.toFixed(0)} of ${q.of}</span></div>`).join('')}</div><p class="dim">Most to gain: ${weak.name.toLowerCase()}. ${weak.text}</p></section>
      <details><summary>All hundred</summary><table class="rank"><tbody>${L.slice(0, 100).map(line).join('')}</tbody></table></details>`;
    },
  };
  A.ranksort = v => {
    sort = GT.SORTS[v] ? v : 'hcp';
  };
})();
