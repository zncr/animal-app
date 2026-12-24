/* The list of all the holes with their numbers side by side, and the reasons people are cross, with something to do about each. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, btn, seg } = P.parts;
  const SORT = [['no', 'In order'], ['fun', 'Rating'], ['grass', 'Grass'], ['wait', 'Waiting'], ['mood', 'Mood']]; // prettier-ignore
  const level = (v, low, high) => (v === null ? '' : v < low ? 'low' : v < high ? 'mid' : 'ok');
  function facts(W, h, i) {
    const says = GT.holeSays(h);
    return { h, i, fun: h.rate ? h.rate.fun : null, grass: GT.condition(W, h) * 100, wait: GT.waitAt(h), mood: says.share, says };
  }
  const cell = (name, v, share, cls) => `<span class="${cls}"><small>${name}</small><b>${v}</b><i><i style="width:${Math.round(GT.clamp(share, 0, 1) * 100)}%"></i></i></span>`;
  function line(q) {
    const { h, i, says } = q,
      w = q.wait;
    return `<button class="holerow" data-act="holepage" data-v="${h.id}"><span class="top"><b class="no">${i + 1}</b><span class="grow"><b>${safe(h.name)}</b><small>Par ${h.par}, ${GT.far(h.len)}${h.wrong ? '. Closed: ' + safe(h.wrong) : h.open ? '' : '. Closed'}</small></span>${says.share === null ? '' : GT.face(says.share * 100)}</span>
      <span class="cells">${cell('Rating', q.fun === null ? '…' : q.fun.toFixed(1), (q.fun || 0) / 10, level(q.fun, 4.5, 6))}${cell('Grass', Math.round(q.grass) + '%', q.grass / 100, level(q.grass, 50, 70))}${cell('Waiting', w === null ? '…' : w < 1 ? 'None' : Math.round(w) + ' min', w === null ? 0 : w / 45, w === null ? '' : ['ok', 'mid', 'low'][GT.waitLevel(w)])}</span>
      ${says.up || says.down ? `<span class="says2">${says.up ? `<span><b class="up">+</b>${safe(says.up)}</span>` : ''}${says.down ? `<span><b class="down">−</b>${safe(says.down)}</span>` : ''}</span>` : '<span class="says2 dim">Nobody has said much about it yet.</span>'}</button>`;
  }
  V.club.holes = function () {
    const W = GT.W;
    if (!W.holes.length) return `<p class="lead">You have no holes yet.</p>`;
    const by = P.holeSort || 'no',
      L = W.holes.map((h, i) => facts(W, h, i)),
      last = v => (v === null ? 1e9 : v);
    if (by === 'wait') L.sort((a, b) => (b.wait === null ? -1 : b.wait) - (a.wait === null ? -1 : a.wait));
    else if (by !== 'no') L.sort((a, b) => last(a[by]) - last(b[by]));
    return `${L.length > 1 ? `<div><small class="dim">${by === 'no' ? 'Sort by' : 'Sorted, worst first'}</small>${seg('holesort', SORT, by)}</div>` : ''}<div class="holes">${L.map(line).join('')}</div><p class="dim">Tap a hole to see more or change it. The plus and minus are what people have liked and disliked most there over the last few days.</p>`;
  };
  A.holesort = v => {
    P.holeSort = v;
    P.refresh();
  };

  /* ---------- why people are cross ---------- */
  const fix = (what, n) => {
    const q = GT.cure(GT.W, what, Math.max(n, 2));
    return q && q.go ? q : null;
  };
  A.putright = v => {
    const q = fix(v, 2),
      r = q && q.go();
    if (r && r.ok === false && r.why) GT.note(r.why, 'bad');
    P.refresh();
  };
  const luck = what => (GT.isLuck(what) ? 'Nothing you can do about that one.' : '');
  // At the top of the list of golfers.
  P.crossHere = function () {
    const q = GT.whyCross(GT.W);
    if (!q.of) return '';
    if (!q.n) return `<p class="lead">Nobody here is unhappy.</p>`;
    const L = q.list.slice(0, 4);
    return `<section class="cross"><h3>${q.n} of ${q.of} ${q.n === 1 ? 'is' : 'are'} unhappy</h3>${L.map(o => {
      const f = fix(o.what, o.all);
      return `<div class="split"><span><b>${safe(o.what)}</b><small>${o.n ? `The main reason for ${GT.plural(o.n, 'person', 'people')}` : `Mentioned by ${GT.plural(o.all, 'person', 'people')}`}${f ? '' : luck(o.what) ? '. ' + luck(o.what) : ''}</small></span>${f ? `<button class="small" data-act="putright" data-v="${safe(o.what)}">${f.text}</button>` : ''}</div>`;
    }).join('')}</section>`;
  };
  // On one golfer's card.
  P.whyCard = function (g) {
    const { down, up } = GT.whyOf(g),
      top = Math.max(1, ...down.concat(up).map(q => q.by)),
      cross = GT.isCross(g);
    if (!down.length && !up.length) return '';
    const bar = (q, cls) => `<div class="whybar"><span><b class="${cls}">${cls === 'up' ? '+' : '−'}</b>${safe(q.what)}</span><span class="meter"><i style="width:${Math.max(6, (q.by / top) * 100).toFixed(0)}%;background:var(${cls === 'up' ? '--good' : '--coral'})"></i></span></div>`;
    const f = down[0] && fix(down[0].what, 2),
      D = down.slice(0, cross ? 4 : 2).map(q => bar(q, 'down')),
      U = up.slice(0, cross ? 2 : 4).map(q => bar(q, 'up'));
    return `<section><h3>${cross ? 'Why they are unhappy' : 'What made their mood'}</h3>${cross ? D.join('') + U.join('') : U.join('') + D.join('')}${cross && down[0] && down[0].line ? `<p class="dim">“${safe(down[0].line)}”</p>` : ''}${f ? `<div class="wrap">${`<button class="small" data-act="putright" data-v="${safe(down[0].what)}">${f.text}</button>`}</div>` : ''}</section>`;
  };
  // One line under a name in the list.
  P.whyLine = g => {
    const q = GT.isCross(g) ? GT.whyOf(g).down[0] : null;
    return q ? `<small class="why">${safe(q.what)}</small>` : '';
  };
})();
