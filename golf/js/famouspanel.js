/* The page with the famous visitors: who is coming, what they care about and how that stands, who lives by the course, and who has been. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, mug, beep, oops } = P.parts;
  const face = (q, px) => mug(q.look, px || 64);
  const head = (q, says, more) => `<div class="wrap" style="flex-wrap:nowrap">${face(q)}<div class="grow"><h3>${safe(q.name)}</h3><p class="dim">${safe(q.of)}.${says ? ` ${says}` : ''}</p></div>${more || ''}</div>`;
  const find = q => (q.here ? btn('golfer', q.here.id, 'Find', 'small') : '');
  const HOW = ['Let down', 'All right', 'Delighted'];
  V.club.famous = function () {
    const W = GT.W,
      F = GT.famousList(W),
      step = k => GT.nextSteps(W).find(q => q.key === k);
    let out = '';
    if (F.ask)
      out += `<section>${head(F.ask, '', find(F.ask))}<div class="top1"><p><b>Wants to live here.</b> You choose the spot, beside a fairway.</p><p>${F.ask.sum ? `They pay <b class="up">${m(F.ask.sum)}</b> for the land and ${m(GT.villaRent(W))} a day in ground rent. ` : ''}A house takes a little off the views near it.</p><div class="wrap">${btn('placevilla', '', 'Choose a spot', 'main')}${btn('novilla', '', 'Not this time', 'small')}</div><p class="dim">${F.ask.by > GT.S.day ? `They will wait until ${GT.dateText(F.ask.by)}.` : 'Today is the last day.'}</p></div></section>`;
    if (F.due) {
      const q = F.due,
        k = step('famous');
      out += `<section>${head(q, '', find(q))}<div class="top1"><p><b>${q.on ? 'Here now' : `Coming on ${GT.dateText(q.day)}`}.</b> What they want: ${safe(q.want.toLowerCase())}.</p><p class="${q.now.ok ? 'up' : 'warn'}">${q.now.ok ? 'Ready. ' : 'Not yet. '}${safe(q.now.says)}</p>${q.pay ? `<p class="dim">Get it right and keep them cheerful, and they leave about ${m(q.pay)}.</p>` : ''}${k && k.go ? `<div class="wrap">${btn('readyfor', '', k.button, 'main')}</div>` : ''}</div></section>`;
    }
    if (!F.due && !F.ask) out += `<p class="lead">${GT.famousOpen(W) ? 'Nobody famous has said they are coming just now. Word usually arrives every few days.' : 'Famous people come once you have two stars and six holes.'}</p>`;
    if (F.homes.length) out += `<section><h3>Neighbours</h3><div class="list">${F.homes.map(q => `<div>${face(q, 48)}<span class="grow"><b>${safe(q.name)}</b><small>Has paid ${m((q.b.paid || 0) + (q.b.cash || 0))} so far</small></span>${btn('seevilla', q.b.id, 'Show me', 'small')}</div>`).join('')}</div><p class="dim">Each pays ${m(GT.villaRent(W))} a day. There is room for ${GT.BUILDS.villa.most} houses at most.</p></section>`;
    if (F.met.length) out += `<section><h3>Have been here</h3><div class="list">${F.met.map(q => `<div>${face(q, 48)}<span class="grow"><b>${safe(q.name)}</b><small>Wants ${safe(q.want.charAt(0).toLowerCase() + q.want.slice(1))}</small></span><span class="${['down', '', 'up'][q.best]}">${HOW[q.best]}</span></div>`).join('')}</div></section>`;
    return out + (F.left ? `<p class="dim">${GT.plural(F.left, 'famous person', 'famous people')} ${F.left === 1 ? 'has' : 'have'} never been.</p>` : '');
  };
  // The page of a house, in place of the usual one for a building.
  P.villa = function (b) {
    const q = GT.famousList(GT.W).homes.find(h => h.b === b);
    if (!q) return '<p class="lead">Nobody is in.</p>';
    return `${head(q, q.here ? 'Out on the course.' : 'At home.', find(q))}<div class="list"><div><span class="grow">Paid for the land</span><b class="num">${m(b.paid || 0)}</b></div><div><span class="grow">Ground rent</span><b class="num">${m(GT.villaRent(GT.W))} a day</b></div><div><span class="grow">Rent so far</span><b class="num">${m(b.cash || 0)}</b></div></div>
      <p class="dim">They play every few days. The house takes a little off the views near it.</p><div class="wrap">${btn('buyvilla', b.id, `Buy it back, ${m(GT.villaBack(b))}`, 'small bad')}</div>`;
  };
  GT.placeVilla = function () {
    const W = GT.W,
      s = GT.villaSpot(W);
    GT.tools.open('house');
    GT.tools.act('house', 'villa');
    if (s) GT.look(s.x + 1.5, s.y + 1, undefined, 600);
  };
  A.placevilla = () => GT.placeVilla();
  A.novilla = () => {
    const r = GT.refuseVilla(GT.W);
    if (!r.ok) return oops(r.why);
    beep('tap');
    GT.note(`${r.name} took it well.`, 'info');
    P.refresh();
  };
  A.readyfor = () => {
    const k = GT.nextSteps(GT.W).find(q => q.key === 'famous');
    if (k && k.go) k.go();
  };
  A.seevilla = v => {
    const b = GT.W.builds.find(q => q.id === +v);
    if (!b) return;
    P.open('building', { id: b.id });
    GT.look(b.x + 1.5, b.y + 1, undefined, 600);
  };
  A.buyvilla = v => {
    const b = GT.W.builds.find(q => q.id === +v);
    if (!b) return;
    GT.ask('Buy the house back?', `It costs ${m(GT.villaBack(b))}. They will move out, and the ground goes back to grass.`, 'Buy it back', () => {
      const r = GT.demolish(b);
      if (!r.ok) return oops(r.why);
      beep('cash');
      P.close();
    });
  };
})();
