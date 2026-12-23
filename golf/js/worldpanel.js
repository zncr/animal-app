/* The world championship on the page Events: what it takes to ask, what the committee said, and what has to be ready (world.js). */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { A, m, btn, inDays, beep, oops } = P.parts;
  const rows = L => L.map(q => `<div class="need ${q.done ? '' : 'no'}">${q.done ? GT.icon('check') : '<i class="box1"></i>'}<span>${safe(q.text)}</span></div>`).join('');
  P.world = function (W) {
    if (!GT.worldShown(W)) return '';
    const K = GT.WORLD,
      w = W.world || { state: '', again: 0, said: '' },
      live = W.event && W.event.key === 'world' && W.event.state === 'live';
    if (live) return '';
    if (w.state === 'won') {
      const T = GT.worldTasks(W),
        r = Math.round(GT.worldReady(W) * 100);
      return `<div class="top1"><h3>The world championship, ${inDays(w.day)}</h3><p>${GT.dateText(w.day)}, for four days. Every hole is played twice.</p>
        <div class="meter"><i style="width:${r}%"></i></div><p class="dim">${r}% ready. This counts for almost half of the mark, and the grass, the holes and the weather for the rest. ${GT.WELL} out of 100 is a success.</p>
        ${rows(T)}${w.tv ? '' : `<div class="wrap">${btn('worldtv', '', `Put up the television village, ${m(K.TV)}`, 'main', !GT.can(K.TV))}</div>`}</div>`;
    }
    if (w.state === 'asked') return `<div class="top1"><h3>The committee is coming, ${inDays(w.look)}</h3><p>They will walk round and look at everything. They hope for grass in 82% condition, and no mess.</p>${rows(GT.worldNeeds(W))}</div>`;
    const why = GT.worldWhyNot(W),
      needs = GT.worldNeeds(W);
    return `<section><h3>The world championship</h3><p>Four days, the best players in the world and thousands of people. You have to ask for it, and then get everything ready.</p>${w.said ? `<p class="warn">Last time: ${safe(w.said)}</p>` : ''}${rows(needs)}
      <p class="dim">Asking costs ${m(K.ASK)}. If they say yes, you pay in ${m(K.PURSE)} of prize money and have at least three weeks.</p>${why && needs.every(q => q.done) ? `<p class="warn">${why}</p>` : ''}
      <div class="wrap">${btn('worldask', '', `Ask for it, ${m(K.ASK)}`, 'main', !!why)}</div></section>`;
  };
  A.worldask = () => {
    const r = GT.askWorld(GT.W);
    if (!r.ok) return oops(r.why);
    beep('good');
  };
  A.worldtv = () => {
    const r = GT.buyTv(GT.W);
    if (!r.ok) return oops(r.why);
    beep('build');
  };
})();
