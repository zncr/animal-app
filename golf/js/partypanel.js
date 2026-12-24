/* The tab Parties under Events: weddings and charity days (parties.js). */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, inDays, beep, oops } = P.parts;
  const was = V.events.tabs;
  V.events.tabs = () => was().concat(GT.isOpen('parties') ? [['fetes', 'Parties']] : []);
  const sky = d => {
    const f = GT.forecast && GT.forecast(d - GT.S.day + 1).find(q => q.day === d);
    return f ? ` Forecast: ${f.text}` : '';
  };
  V.events.fetes = function () {
    const W = GT.W,
      B = W.fete || { ask: null, days: [], done: [] },
      q = B.ask,
      o = q && GT.partyOffer(W, q);
    return `${o ? `<div class="top1"><h3>${safe(o.title)}</h3><p><b>${GT.dateText(q.day)}, ${inDays(q.day)}.</b> ${safe(o.text)}</p><p class="dim">${safe(o.but)}${sky(q.day)}</p><div class="wrap">${btn('party', 'yes', 'Yes, they can have it', 'main')}${btn('party', 'no', 'No', 'small')}</div></div>` : ''}
      ${B.days.length ? `<section><h3>In the diary</h3><div class="list">${B.days.map(p => `<div><span class="grow"><b>${safe(GT.partyTitle(p))}</b><small>${GT.dateText(p.day)}, ${inDays(p.day)}. ${p.kind === 'charity' ? 'The green fees go to them.' : p.kind === 'grand' || p.kind === 'private' ? 'The course is closed.' : 'The course stays open.'}${sky(p.day)}</small></span>${p.sum ? `<b class="num up">${m(p.sum)}</b>` : ''}${p.day > GT.S.day ? btn('partyoff', p.id, 'Call off', 'small plain bad') : ''}</div>`).join('')}</div></section>` : ''}
      ${!o && !B.days.length ? '<p class="lead">Nobody has asked for a day at the moment. People ring about once a week.</p>' : ''}
      <section><h3>What makes a good party</h3><p>A pretty course, a real clubhouse, three places with toilets, and green grass. A fountain helps, and so does the sun. If it goes well they pay a little more and tell their friends.</p></section>
      ${B.done.length ? `<section><h3>So far</h3><div class="list">${B.done.map(p => `<div><span class="grow"><b>${safe(p.title)}</b><small>${safe(p.line)}</small></span><b class="num ${p.sum < 0 ? '' : 'up'}">${p.sum < 0 ? `${m(-p.sum)} given` : m(p.sum)}</b></div>`).join('')}</div></section>` : ''}`;
  };
  A.party = v => {
    const r = GT.answerParty(GT.W, v === 'yes');
    if (!r.ok) return oops(r.why);
    beep(v === 'yes' ? 'good' : 'tap');
  };
  A.partyoff = v => {
    const r = GT.dropParty(GT.W, v);
    if (!r.ok) oops(r.why);
  };
  // The children of the academy, on its own page.
  P.pupils = W => {
    const q = GT.academy(W);
    return `<section><h3>${q.L.length ? `${GT.plural(q.L.length, 'child', 'children')} on the books` : 'No children yet'}</h3><p class="dim">They come after school and on weekend mornings. After ${q.lessons} lessons they are good enough to join the club, if there is room.</p><div class="list">${q.L.slice().sort((a, b) => b.visits - a.visits).map(p => `<div>${P.parts.mug(p.look, 36)}<span class="grow"><b>${safe(p.name)}</b><span class="meter" style="display:block;margin-top:5px"><i style="width:${Math.min(100, (p.visits / q.lessons) * 100).toFixed(0)}%"></i></span></span><b class="num">${p.visits < q.lessons ? `${p.visits} of ${q.lessons}` : 'Waiting'}</b></div>`).join('')}</div></section>`;
  };
})();
