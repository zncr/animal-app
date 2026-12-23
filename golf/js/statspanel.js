/* The statistics page: one small chart for each daily figure, with its average above it. Touch a bar and every chart shows that day.
 * Also the part of the staff page that says what the greenkeepers did not get to. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, seg, fold } = P.parts;
  const SPANS = [[7, 'Week'], [14, '2 weeks'], [28, 'Season'], [56, '8 weeks']]; // prettier-ignore
  const BEFORE = { 7: 'the week before', 14: 'the 2 weeks before', 28: 'the season before', 56: '' };
  const show = (T, v) => {
    if (v === null || v === undefined) return 'None';
    if (T.money) return m(Math.round(v));
    const r = Math.abs(v) < 10 && v % 1 ? v.toFixed(1) : GT.commas(Math.round(v));
    return r + (T.unit === 'min' ? ' min' : T.unit === '%' ? '%' : '');
  };
  const when = (P.when = d => `${GT.DAYS[GT.weekday(d)]}, week ${Math.floor(d / GT.WEEK) + 1}`);
  // Eight weeks is a bar for each week, anything shorter a bar for each day. day: the last day of the bar.
  function bars(row, span) {
    if (span < 56) return row.days.map(q => ({ day: q.day, v: q.v, name: when(q.day) }));
    const L = [];
    for (let i = row.days.length; i > 0; i -= 7) {
      const part = row.days.slice(Math.max(0, i - 7), i),
        good = part.filter(q => q.v !== null);
      L.unshift({ day: part[part.length - 1].day, v: good.length ? good.reduce((a, q) => a + q.v, 0) / good.length : null, name: `Week ${Math.floor(part[part.length - 1].day / GT.WEEK) + 1}` });
    }
    return L;
  }
  function change(row, span) {
    if (row.was === null || row.now === null || !row.was || !BEFORE[span]) return '';
    const by = Math.round(((row.now - row.was) / Math.abs(row.was)) * 100),
      good = row.T.good === undefined ? 1 : row.T.good;
    if (Math.abs(by) < 3) return `<small class="dim">Much the same as ${BEFORE[span]}</small>`;
    return `<small class="${!good ? 'dim' : by * good > 0 ? 'up' : 'down'}">${Math.abs(by) > 300 ? 'Far' : `${Math.abs(by)}%`} ${by > 0 ? 'more' : 'less'} than ${BEFORE[span]}</small>`;
  }
  function chart(row, span) {
    const L = bars(row, span),
      T = row.T,
      vals = L.map(q => q.v || 0),
      hi = Math.max(0, ...vals, row.now || 0),
      lo = Math.min(0, ...vals),
      all = hi - lo || 1,
      pct = v => ((v / all) * 100).toFixed(1),
      on = L.find(q => q.day === P.statDay),
      zero = (-lo / all) * 100;
    const days = L.length <= 7 && span < 56 ? `<div class="sdays" aria-hidden="true">${L.map(q => `<span>${GT.DAYS[GT.weekday(q.day)].slice(0, 2)}</span>`).join('')}</div>` : `<div class="sends" aria-hidden="true"><span>${when(row.days[0].day)}</span><span>${when(L[L.length - 1].day)}</span></div>`;
    return `<div class="stat"><div class="split"><span><b>${T.name}</b></span><b class="num big1">${show(T, on ? on.v : row.now)}</b></div><div class="split"><small class="dim">${on ? on.name : T.line}</small>${on ? '' : '<small class="dim">average</small>'}</div>
      <div class="sbars ${on ? 'one' : ''}" role="img" aria-label="${safe(T.name)}: ${show(T, row.now)} on average, from ${show(T, Math.min(...vals))} to ${show(T, Math.max(...vals))}">${L.map(q => `<span data-act="statday" data-v="${q.day}" class="${on === q ? 'on' : ''}" title="${q.name}: ${show(T, q.v)}">${q.v ? `<i class="${q.v < 0 ? 'neg' : ''}" style="bottom:${(q.v < 0 ? zero - +pct(-q.v) : zero).toFixed(1)}%;height:${pct(Math.abs(q.v))}%"></i>` : ''}</span>`).join('')}${lo < 0 ? `<u style="bottom:${zero.toFixed(1)}%"></u>` : ''}${row.now ? `<em style="bottom:${(zero + (row.now / all) * 100).toFixed(1)}%"></em>` : ''}</div>${days}${change(row, span)}</div>`;
  }
  V.club.stats = function () {
    const W = GT.W,
      span = P.statSpan || 7,
      Q = GT.statRows(W, span);
    if (!Q.n) return '<p class="lead">The first figures come in this evening, when the club closes. From then on you can see each day here.</p>';
    let part = '';
    const cards = Q.rows
      .map(row => {
        const head = row.T.part && row.T.part !== part ? `<h3>${(part = row.T.part)}</h3>` : '';
        return head + chart(row, span);
      })
      .join('');
    const on = P.statDay !== undefined && Q.rows[0].days.some(q => q.day === P.statDay);
    return `<div>${seg('statspan', SPANS, span)}</div>
      <p class="dim"><small>${Q.n < span ? `${GT.plural(Q.n, 'day')} so far. ` : ''}The dashed line is the average. Touch a bar to see that day on every chart.</small></p>
      ${on ? btn('statday', P.statDay, 'Show the averages again', 'small') : ''}
      <div class="stats">${cards}</div>
      <p>${Q.hired || Q.gone ? `In these ${GT.plural(Q.n, 'day')} you took on ${GT.plural(Q.hired, 'person', 'people')} and let ${Q.gone || 'nobody'} go.` : 'Nobody has been taken on or let go in this time.'}</p>
      ${fold('The figures as a table', `<table><thead><tr><th></th><th class="n">Average</th><th class="n">Lowest</th><th class="n">Highest</th></tr></thead><tbody>${Q.rows.map(r => {
        const v = r.days.map(q => q.v).filter(x => x !== null);
        return `<tr><td>${r.T.name}</td><td class="n">${show(r.T, r.now)}</td><td class="n">${v.length ? show(r.T, Math.min(...v)) : ''}</td><td class="n">${v.length ? show(r.T, Math.max(...v)) : ''}</td></tr>`;
      }).join('')}</tbody></table>`)}`;
  };
  A.statspan = v => {
    P.statSpan = +v;
    P.statDay = undefined;
  };
  A.statday = v => {
    P.statDay = P.statDay === +v ? undefined : +v;
  };

  /* ---------- on the staff page ---------- */
  P.undone = function (W) {
    const U = GT.undone(W),
      no = GT.hireWhyNot('green'),
      wage = GT.STAFF.green.wage,
      where = q => (q.holes.length ? ` on ${q.holes.length === 1 ? 'hole' : 'holes'} ${q.holes.slice(0, 6).join(', ')}${q.holes.length > 6 ? ` and ${q.holes.length - 6} more` : ''}` : '');
    const past = U.last && !U.late ? Object.entries(U.last.left).filter(([k]) => k === 'hole' || k === 'sand') : [],
      NAME = { hole: 'Greens not mown yesterday', sand: 'Bunkers not raked yesterday' };
    const line = (name, n, small) => `<div class="need"><b class="num down">${n}</b><span>${name}<small class="dim" style="display:block">${small}</small></span></div>`,
      often = d => (U.week.length > 1 && d ? `Left on ${d} of the last ${U.week.length} evenings` : '');
    const rows = past.map(([k, n]) => line(NAME[k], n, often(U.week.filter(d => d.left[k]).length))).concat(U.list.map(q => line(q.name, q.n, [where(q).trim().replace(/^on h/, 'H'), often(q.days)].filter(Boolean).join('. '))));
    return `<section class="undone"><h3>${rows.length ? 'Not getting done' : 'Everything is getting done'}</h3>${rows.join('')}
      <p class="${U.more ? 'warn' : 'dim'}">${rows.length || U.more ? U.says : 'The greenkeepers have been round every hole.'}</p>
      ${U.more ? btn('hire', 'green', `Hire a greenkeeper, ${m(wage)} a day`, 'small main', no) : ''}</section>`;
  };
})();
