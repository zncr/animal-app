/* The page with goals and sponsors, the yellow pin over something that is happening on the course, and the money made while the game was closed. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, beep, oops } = P.parts;
  const big = s => s.charAt(0).toUpperCase() + s.slice(1);
  const bar = (have, need) => `<span class="meter"><i style="background:var(--teal);width:${GT.clamp((have / need) * 100, 0, 100).toFixed(0)}%"></i></span>`;
  // Goals to do now. short: for the front page of the club.
  P.jobRows = (W, short) =>
    GT.jobs(W)
      .map(
        q => `<div class="job ${q.done ? 'done' : ''}"><span class="grow"><b>${safe(q.text)}</b>${short ? '' : `<small>${q.tip}</small>`}${bar(q.have, q.need)}<small>${q.show}</small></span>
        <span class="pay"><b class="num up">${m(q.pay)}</b>${q.done ? btn('collect', q.key, 'Collect', 'small main') : short ? '' : btn('swapjob', q.key, 'Swap', 'small', GT.swapWhyNot(W))}</span></div>`,
      )
      .join('');
  const firm = d => `<i class="firm" style="background:${d.col}"></i>`;
  function sponsors(W) {
    const B = GT.perks(W),
      room = GT.sponsorRoom(W),
      left = B.by - GT.S.day;
    const offers = B.offers.length
      ? `<p><b>Two companies are asking.</b> You can say yes to one. ${left > 0 ? `They want to know in ${GT.plural(left, 'day')}.` : 'They want to know today.'}</p>
        ${B.offers.map((d, i) => `<div class="deal"><div class="split"><b>${firm(d)}${safe(big(d.who))}</b><b class="num up">${m(d.pay)} now</b></div><p>${GT.termText(d)}, for a week.</p><p class="dim">Then ${m(d.bonus)} more if you kept to it.${d.hard ? ' This one is harder to keep.' : ''}</p>${btn('sponsor', i, 'Sign with them', i ? 'small' : 'small main')}</div>`).join('')}
        <div class="wrap">${btn('sponsor', -1, 'Neither of them', 'small')}</div>`
      : '';
    const deals = B.deals
      .map(d => {
        const q = GT.dealNow(W, d),
          k = W.holes.findIndex(h => h.id === d.hole);
        return `<div class="deal"><div class="split"><b>${firm(d)}${safe(big(d.who))}</b><b class="num">${q.left ? `${GT.plural(q.left, 'day')} left` : 'Last day'}</b></div><p>${GT.termText(d)}.</p>
        <p class="${q.ok || d.from === GT.S.day ? 'dim' : 'warn'}">${d.from === GT.S.day ? 'It starts today.' : `Last evening: ${q.last}.`} ${d.slips ? `You missed it on ${GT.plural(d.slips, 'day')}. ` : ''}${q.spare > 0 ? `${big(GT.plural(q.spare, 'bad day'))} ${q.spare === 1 ? 'is' : 'are'} still allowed.` : 'One more bad day and they leave.'}</p>
        <p class="dim">${k >= 0 ? `Their name is on the sign at hole ${k + 1}. ` : ''}The bonus is ${m(d.bonus)}.</p></div>`;
      })
      .join('');
    return `<section><h3>Sponsors</h3><p class="dim">A company pays at once to put its name on one of your holes for a week, and asks for something in return.</p>${offers}${deals}
      ${!offers && !deals ? '<p>Nobody has asked just now. They come by every few days.</p>' : ''}<p class="dim">You can have ${GT.plural(room, 'sponsor')} at a time${room < 3 ? ', and one more for every five holes' : ''}.</p></section>`;
  }
  V.club.jobs = function () {
    const W = GT.W;
    if (!GT.perksOpen(W)) return `<p class="lead">${GT.free() ? 'In the sandbox nobody needs the money, so there are no goals or sponsors.' : 'Goals that pay and sponsors start when you have six holes open.'}</p>`;
    const L = GT.jobs(W);
    return `<section><h3>Goals that pay</h3>${L.length ? `<div class="list">${P.jobRows(W)}</div><p class="dim">When you collect one, a new one comes the next morning. You can swap one goal a day.</p>` : '<p>New goals come tomorrow morning.</p>'}</section>${sponsors(W)}`;
  };
  A.collect = v => {
    const r = GT.collectJobs(GT.W, v);
    if (!r.ok) return oops(r.why);
    beep('cash');
    GT.note(`${m(r.sum)} for the club.`, 'good');
    P.refresh();
  };
  A.swapjob = v => {
    const r = GT.swapJob(GT.W, v);
    if (!r.ok) return oops(r.why);
    beep('tap');
    P.refresh();
  };
  A.sponsor = v => {
    const r = GT.answerSponsor(GT.W, +v);
    if (!r.ok) return oops(r.why);
    if (r.deal) {
      beep('cash');
      GT.note(`${big(r.deal.who)} paid ${m(r.deal.pay)}.${r.hole ? ` Their name is on ${r.hole.name}.` : ''}`, 'good');
    } else beep('tap');
    P.refresh();
  };

  /* ---------- the pin ---------- */
  const pin = document.createElement('button');
  pin.id = 'pin';
  pin.hidden = true;
  pin.innerHTML = '<span><i>!</i></span>';
  document.getElementById('stage').after(pin);
  const $ = id => document.getElementById(id);
  function place() {
    requestAnimationFrame(place);
    const W = GT.W,
      ev = W && !GT.S.demo && $('title').hidden && !(GT.play && GT.play.on) && GT.perks(W).ev;
    let on = false;
    if (ev) {
      const p = GT.toScreen(ev.x, ev.y);
      on = p.x > -30 && p.x < innerWidth + 30 && p.y > 0 && p.y < innerHeight + 60;
      if (on) pin.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
    if (pin.hidden === on) {
      pin.hidden = !on;
      if (on) pin.setAttribute('aria-label', GT.surpriseNow(W).title);
    }
  }
  requestAnimationFrame(place);
  GT.showSurprise = function () {
    const W = GT.W,
      q = GT.surpriseNow(W);
    if (!q) return;
    beep('tap');
    GT.moment(
      `<header><h2>${safe(q.title)}</h2><button data-x aria-label="Close">${GT.icon('close')}</button></header><div class="body"><p class="lead">${safe(q.text)}</p></div><div class="foot stack">${q.picks.map((t, i) => `<button data-pick="${i}" class="${i ? '' : 'main'}">${safe(t)}</button>`).join('')}</div>`,
      box => {
        for (const b of box.querySelectorAll('[data-pick]'))
          b.onclick = () => {
            const r = GT.answerSurprise(W, +b.dataset.pick);
            if (!r.ok) return GT.shut();
            beep('cash');
            box.querySelector('.lead').textContent = r.said;
            const foot = box.querySelector('.foot');
            foot.innerHTML = '<button class="main">Good</button>';
            foot.firstChild.onclick = () => GT.shut();
            foot.firstChild.focus();
          };
      },
    );
  };
  pin.onclick = GT.showSurprise;

  /* ---------- while you were away ---------- */
  const long = h => (h < 1.5 ? `${Math.max(1, Math.round((h * 60) / 5) * 5)} minutes` : h < 36 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days`);
  function back(ms) {
    const S = GT.S,
      q = GT.takeAway(S, ms);
    if (!q) return;
    GT.moment(
      `<header><h2>While you were away</h2></header><div class="body"><p class="lead">You were gone for ${long(q.hours)}. The club kept going and made <b class="up">${m(q.sum)}</b>.</p><p>${q.full ? 'That is two days of profit, the most it can make without you.' : 'It makes a day’s profit every four hours, up to two days.'}</p></div><div class="foot"><button class="main" data-x>Back to work</button></div>`,
    );
  }
  GT.on('loaded', S => {
    const ms = S.saved ? Date.now() - S.saved : 0;
    setTimeout(() => GT.S === S && back(ms), 700);
  });
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') left = Date.now();
    else if (left && GT.S && !GT.S.demo && $('title').hidden) {
      back(Date.now() - left);
      left = 0;
    }
  });
})();
