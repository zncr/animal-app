/* The strip at the top of the screen that says what to do next, and Morag's page with the reasons, the rest of the list and answers
 * to questions. What they say is worked out in next.js. */
(function () {
  'use strict';
  const GT = globalThis.GT, $ = id => document.getElementById(id), P = GT.panels, safe = GT.safe, m = GT.money;
  const LOOK = { skin: 1, hair: 4, style: 3, shirt: '#2f7d3a', legs: '#5b4a3a', hat: 4, hatCol: '#7d6a4f', pattern: 2 };
  const steps = {};                                 // what the buttons on the page do at the moment, by where they are
  const figure = (q, v) => q.cash ? m(v) : GT.commas(Math.round(v * 10) / 10);
  const bar = q => q.need ? `<span class="meter"><i style="width:${GT.clamp(q.have / q.need * 100, 0, 100).toFixed(0)}%"></i></span><small class="num">${figure(q, q.have)} of ${figure(q, q.need)}</small>` : '';
  const button = (where, q, main) => { steps[where] = q; return q.go ? `<button class="${main ? 'main' : 'small'}" data-act="step" data-v="${where}">${q.button}</button>` : ''; };
  const face = () => '<canvas data-morag width="144" height="144" aria-hidden="true"></canvas>';
  // One of the smaller suggestions.
  const line = (where, q) => `<div class="also"><span class="grow"><b>${safe(q.text)}</b><small>${q.why}</small></span>${button(where, q)}</div>`;

  P.views.next = {
    title: () => 'What next?',
    main() {
      const W = GT.W, ask = P.data.ask, said = ask && GT.morag(W, ask);
      const questions = `<section><h3>Ask Morag</h3><div class="ask">${GT.QUESTIONS.filter(q => q.key !== ask).map(q => `<button class="small" data-act="ask" data-v="${q.key}">${q.ask}</button>`).join('')}</div></section>`;
      if (said) return `<div class="morag">${face()}<div><h3>${GT.QUESTIONS.find(q => q.key === ask).ask}</h3><p>${said.text}</p></div></div>${said.steps.length ? `<div class="list">${said.steps.map((q, i) => line('ask' + i, q)).join('')}</div>` : ''}<div class="wrap">${`<button class="small" data-act="ask" data-v="">What to do next</button>`}</div>${questions}`;
      const L = GT.nextSteps(W), top = L[0], rest = L.slice(1, 4), stars = W.stars < 5 ? GT.starSteps(W) : [], left = stars.filter(q => !q.done).length;
      return `${P.chalCard ? P.chalCard() : ''}${top ? `<div class="top1"><h3>${safe(top.text)}</h3><p>${top.why}</p>${top.need ? `<div class="how">${bar(top)}</div>` : ''}<div class="wrap">${button('top', top, true)}</div></div>` : '<p class="lead">Nothing needs you. Put your feet up.</p>'}
      ${rest.length ? `<section><h3>Also worth doing</h3><div class="list">${rest.map((q, i) => line('also' + i, q)).join('')}</div></section>` : ''}
      ${stars.length ? `<section><h3>For the ${['', 'second', 'third', 'fourth', 'fifth'][W.stars]} star</h3><p class="dim">${left ? `${GT.plural(stars.length - left, 'thing')} of ${stars.length} done. Tap one to get on with it.` : 'Everything is done. The guide will be round this evening.'}</p>${P.starRows(stars)}</section>` : ''}
      ${questions}`;
    },
    after(el) { for (const c of el.querySelectorAll('canvas[data-morag]')) { const g = c.getContext('2d'); g.save(); g.translate(72, 268); try { GT.drawPerson(g, LOOK, 281, { pose: 'stand', face: 0.7, t: 0 }); } catch (e) { console.error(e); } g.restore(); } },
  };
  // What the next star needs. The rows that are not done yet take you to what would help.
  P.starRows = L => L.map(q => q.done || !q.step ? `<div class="need ${q.done ? '' : 'no'}">${q.done ? GT.icon('check') : '<i class="box1"></i>'}<span>${q.text}</span></div>` : (steps['star.' + q.key] = q.step, `<button class="need no do" data-act="step" data-v="star.${q.key}"><i class="box1"></i><span class="grow">${q.text}<small>${safe(q.step.text)}</small></span>${GT.icon('go')}</button>`)).join('');
  Object.assign(P.acts, {
    ask: v => { P.data.ask = v || null; const b = $('panel').querySelector('.body'); if (b) b.scrollTop = 0; },
    step: v => { const q = steps[v]; if (!q || !q.go) return; const r = q.go(); if (r && r.ok === false && r.why) { if (GT.sound && GT.sound.ui) GT.sound.ui('no'); GT.note(r.why, 'bad'); } else if (r && r.ok && GT.sound && GT.sound.ui) GT.sound.ui('cash'); late = 0; },
  });

  /* ---------- the strip ---------- */
  const el = $('next'); let shown = '', late = 0;
  const hidden = () => !GT.S || GT.S.demo || GT.menu.on || (GT.play && GT.play.on) || (GT.settings.next === false && !(GT.chalLive && GT.chalLive())) || GT.tools.job || (GT.tools.on && (GT.phone() || innerHeight < 500)) || P.name === 'next' || [0, 1, 2].includes(GT.S.flags.guide);
  function strip() {
    if (hidden()) { if (!el.hidden) { el.hidden = true; shown = ''; } return; }
    if (Date.now() - late < 900) return; late = Date.now(); let q; try { q = GT.nextSteps(GT.W)[0]; } catch (e) { console.error(e); } if (!q) { el.hidden = true; return; }
    GT.S.flags.next = q.key; const html = `${GT.icon('flag')}<span class="grow"><small>${(P.chalLine && P.chalLine()) || 'Next'}</small><b>${safe(q.text)}</b>${q.need ? `<span class="meter"><i style="width:${GT.clamp(q.have / q.need * 100, 0, 100).toFixed(0)}%"></i></span>` : ''}</span>${GT.icon('go')}`; if (html === shown && !el.hidden) return;
    const text = el.dataset.text; el.innerHTML = html; el.hidden = false; shown = html; if (text !== q.text) { el.dataset.text = q.text; el.classList.remove('new'); void el.offsetWidth; el.classList.add('new'); }
  }
  el.onclick = () => { if (GT.sound && GT.sound.ui) GT.sound.ui('tap'); GT.tools.close(); P.open('next'); strip(); };
  setInterval(strip, 250);
})();
