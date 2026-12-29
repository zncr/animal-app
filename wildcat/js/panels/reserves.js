// Statistics: tables in the style of a spreadsheet, reserves, and forecasts. What is shown and how it is sorted is
// kept here and not in the save.
import { REGIONS, GOODS } from '../data.js';
import { TABLES, FILTERS, table, forecast } from '../stats.js';
import { fields, byRegion, byCompany, unfound, claims } from '../reserves.js';
import { nameOf } from '../rivals.js';
import { esc, big, fmt, pct, press, dl, day } from '../kit.js';

const V = { page: 'tables', table: 'wells', filter: { wells: 'on', fields: 'oil', land: 'mine' }, sort: {}, full: false, oil: 0, wells: 0, good: 'oil', copied: '' };
const page = typeof document !== 'undefined';

// ---- Tables ----
const month = (g, m) => { const t = day(g, m.d).split(' '); return m.year ? `Year to ${t[1]} ${t[2]}` : `${t[1]} ${t[2]}`; };
const raw = v => v && typeof v === 'object' ? v.d : v;
const show = (g, v, kind) => v == null ? '' : kind === 'num' ? fmt(v) : kind === 'money' ? big(v) : kind === 'pct' ? pct(v) : kind === 'day' ? day(g, v) : kind === 'size' ? (v / 1e6).toFixed(1) : kind === 'month' ? month(g, v) : esc(v);
function view(g) {
  const t = table(g, V.table, V.filter[V.table]), [c, d] = V.sort[V.table] || [null, 1], rows = t.rows.slice();
  if (c != null) rows.sort((a, b) => { const x = raw(a[c]), y = raw(b[c]); return x == null ? 1 : y == null ? -1 : (typeof x === 'string' ? x.localeCompare(y, 'en-GB', { numeric: true }) : x - y) * d; });
  return { ...t, rows, c, d, total: t.cols.map(([, , add], k) => add ? rows.reduce((a, r) => a + (r[k] || 0), 0) : null) };
}
function sheet(g) {
  const t = view(g), words = k => ['text', 'day', 'month'].includes(k), F = FILTERS[V.table];
  return `<div class="choice" role="group" aria-label="Table">${Object.entries(TABLES).map(([k, n]) => `<button data-do="stTable" data-v="${k}" ${press(V.table === k)}>${n}</button>`).join('')}</div>
  <div class="tools">${F ? `<div class="seg" role="group" aria-label="Show">${Object.entries(F).map(([k, n]) => `<button data-do="stFilter" data-v="${k}" ${press(V.filter[V.table] === k)}>${n}</button>`).join('')}</div>` : ''}<button data-do="stCopy">${V.copied || 'Copy'}</button></div>
  ${t.rows.length ? `<div class="grid" id="stGrid" tabindex="0" role="region" aria-label="${TABLES[V.table]}, scrolls sideways"><table><thead><tr>${t.cols.map(([n, k], i) => `<th scope="col" class="${words(k) ? '' : 'n'}" ${t.c === i ? `aria-sort="${t.d > 0 ? 'ascending' : 'descending'}"` : ''}><button data-do="stSort" data-v="${i}">${n}<i aria-hidden="true">${t.c === i ? t.d > 0 ? '▲' : '▼' : ''}</i></button></th>`).join('')}</tr></thead>
  <tbody>${t.rows.map(r => `<tr>${r.map((v, i) => i ? `<td class="${words(t.cols[i][1]) ? '' : 'n'}">${show(g, v, t.cols[i][1])}</td>` : `<th scope="row">${show(g, v, t.cols[i][1])}</th>`).join('')}</tr>`).join('')}</tbody>
  ${t.total.some(v => v != null) ? `<tfoot><tr>${t.total.map((v, i) => i ? `<td class="n">${show(g, v, t.cols[i][1])}</td>` : `<th scope="row">Total of ${t.rows.length}</th>`).join('')}</tr></tfoot>` : ''}</table></div><p class="note" style="margin-top:8px">${t.note} Tap a heading to sort.</p>` : `<p class="note" style="margin-top:12px">${{ wells: 'No wells to show yet.', fields: `Nobody has found ${V.filter.fields} yet.`, land: 'No land to show yet.', goods: 'Nothing sold yet.', months: 'The first month has not ended yet.' }[V.table] || 'Nothing to show yet.'}</p>`}`;
}
// Plain figures with tabs between, ready to paste into a real spreadsheet.
export function copyText(g) { const t = view(g), put = (v, k) => v == null ? '' : k === 'month' ? month(g, v) : k === 'day' ? day(g, v) : k === 'pct' ? +v.toFixed(3) : typeof v === 'number' ? +v.toFixed(Math.abs(v) < 100 ? 2 : 0) : String(v).replace(/[\t\n]/g, ' '); return [t.cols.map(c => c[0]), ...t.rows.map(r => r.map((v, i) => put(v, t.cols[i][1])))].map(r => r.join('\t')).join('\n'); }

// ---- Charts ----
// One line with a pale band, past months to the left of today. The figures sit in data-pts for the read-out below.
const W = 340, H = 186, PX = 44, PR = 54, PT = 10, PB = 24;
function nice(lo, hi) { const s = (hi - lo) / 3 || 1, m = 10 ** Math.floor(Math.log10(s)), k = [1, 2, 2.5, 5, 10].find(k => k * m >= s) * m, a = []; for (let v = Math.ceil(lo / k) * k; v <= hi + k * 1e-6; v += k) a.push(Math.abs(v) < k * 1e-6 ? 0 : v); return a; }
function chart(id, title, f, pts, past, unit) {
  const all = [...past.map(p => p[1]), ...pts.flatMap(p => [p.low, p.high])], t0 = past.length ? past[0][0] : 0, lo = Math.min(0, ...all), hi = Math.max(...all, lo + 1), x = t => PX + (t - t0) / (5 - t0) * (W - PX - PR), y = v => PT + (hi - v) / (hi - lo) * (H - PT - PB), xy = (t, v) => `${x(t).toFixed(1)} ${y(v).toFixed(1)}`;
  const line = `M${[...past.map(p => xy(...p)), ...pts.map((p, k) => xy(k / 12, p.mid))].join('L')}`, area = `M${pts.map((p, k) => xy(k / 12, p.high)).join('L')}L${pts.map((p, k) => xy(k / 12, p.low)).reverse().join('L')}Z`, e = pts[pts.length - 1];
  const ends = [['High', e.high], ['Middle', e.mid], ['Low', e.low]].map(([n, v]) => [n, v, y(v) + 4]); ends[1][2] = Math.max(ends[1][2], ends[0][2] + 13); ends[2][2] = Math.max(ends[2][2], ends[1][2] + 13); const over = ends[2][2] - (H - PB + 6); if (over > 0) { ends[2][2] -= over; ends[1][2] = Math.min(ends[1][2], ends[2][2] - 13); ends[0][2] = Math.min(ends[0][2], ends[1][2] - 13); }
  const data = JSON.stringify([...past.map(([t, v]) => [+t.toFixed(3), +v.toPrecision(4)]), ...pts.map((p, k) => [+(k / 12).toFixed(3), +p.mid.toPrecision(4), +p.low.toPrecision(4), +p.high.toPrecision(4)])]);
  return `<figure class="chart"><h3>${title}</h3><svg viewBox="0 0 ${W} ${H}" id="${id}" tabindex="0" role="img" aria-label="${title}. Now ${f(pts[0].mid)}. In five years ${f(e.mid)}, likely between ${f(e.low)} and ${f(e.high)}. Use the arrow keys to read values." data-pts='${data}' data-money="${unit === '$' ? 1 : ''}" data-unit="${unit === '$' ? '' : unit}" data-t0="${t0}">
  ${nice(lo, hi).map(v => `<path class="g" d="M${PX} ${y(v).toFixed(1)}H${W - PR}"/><text x="${PX - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${f(v).replace(/\.(\d*?)0+(?=\D*$)/, (_, d) => d ? '.' + d : '')}</text>`).join('')}
  <path class="b" d="${area}"/><path class="l" d="${line}"/>${past.length ? `<path class="now" d="M${x(0).toFixed(1)} ${PT}V${H - PB}"/>` : ''}
  <text x="${x(0).toFixed(1)}" y="${H - 6}" text-anchor="middle">Now</text>${[1, 3, 5].map(t => `<text x="${x(t).toFixed(1)}" y="${H - 6}" text-anchor="middle">+${t} y</text>`).join('')}
  ${ends.map(([, v, q], k) => `<text class="${k === 1 ? 'm' : ''}" x="${W - PR + 5}" y="${q.toFixed(1)}">${f(v)}</text>`).join('')}<g class="c" hidden><path/><circle r="4.5"/></g></svg><output for="${id}">In 1 year: ${f(pts[12].mid)}, likely ${f(pts[12].low)} to ${f(pts[12].high)}</output></figure>`;
}
const num = v => Math.abs(v) >= 1e4 ? big(v, '') : fmt(v);
let memo = null;
function ahead(g) {   // worked out once a month, so the page stays still while the clock runs
  const key = [g.stats.last, g.wells.length, g.wells.filter(w => w.state === 'flowing').length, g.nodes.length, g.pipes.length, Math.round(g.debt), V.oil, V.wells, V.good].join(); if (memo?.key !== key || memo.g !== g) memo = { key, g, f: forecast(g, V) }; return memo.f;
}
function future(g) {
  const f = ahead(g), G = GOODS[V.good], back = fn => { const m = g.stats.m.slice(-24); return m.map((o, k) => [-(m.length - 1 - k) / 12 - .01, fn(o, k)]); }, gas = f.per.some(p => p.good === 'gas') || V.good === 'gas';
  const sold = back(o => (o.q[V.good] || 0) / 30.4), prices = g.prices[V.good], past = prices.slice(-104).filter((_, k, a) => (a.length - 1 - k) % 4 === 0), P = past.map((v, k) => [-(past.length - 1 - k) * 28 / 365 - .01, v]), step = (name, key, v, lo, hi, by, text) => `<div class="step"><span>${name}<b>${text}</b></span><button data-do="stWhat" data-k="${key}" data-v="${v - by}" ${v <= lo ? 'disabled' : ''} aria-label="${name}: less">Less</button><button data-do="stWhat" data-k="${key}" data-v="${v + by}" ${v >= hi ? 'disabled' : ''} aria-label="${name}: more">More</button></div>`;
  const wells = f.per.filter(p => p.good === V.good).sort((a, b) => b.now - a.now), cell = b => `<td class="n">${num(b.mid)}<small>${num(b.low)} to ${num(b.high)}</small></td>`;
  return `<p class="note">Based on how your wells have run down so far, your books and past prices. About eight times in ten the truth should fall in the pale band.</p>
  <h3>What if</h3>${step('Oil price', 'oil', V.oil, -60, 100, 10, V.oil ? `${V.oil > 0 ? '+' : ''}${V.oil}%` : 'As expected')}${step('New wells a year', 'wells', V.wells, 0, 12, 1, V.wells || 'None')}${V.wells ? `<p class="note">Counts on ${pct(f.fresh.odds)} of them finding something, ${fmt(f.fresh.rate)} barrels a day at first, and ${big(f.fresh.cost)} each.</p>` : ''}
  ${gas ? `<div class="choice" style="margin-top:12px">${['oil', 'gas'].map(k => `<button data-do="stGood" data-v="${k}" ${press(V.good === k)}>${GOODS[k].name}</button>`).join('')}</div>` : ''}
  <div class="charts">${chart('chOut', `${G.name} a day, ${G.units}`, num, f.output, sold, G.unit)}${chart('chCash', 'Cash', big, f.cash, back(o => o.cash), '$')}${chart('chPrice', `${G.name} price, a ${G.unit}`, big, f.price, P, '$')}</div>
  <h3>In figures</h3><div class="grid"><table><thead><tr><th scope="col">Likely range</th>${[1, 3, 5].map(y => `<th scope="col" class="n">${y} ${y === 1 ? 'year' : 'years'}</th>`).join('')}</tr></thead><tbody>${[[`${G.name} a day`, f.output, num], ['Cash', f.cash, big], [`${G.name} price`, f.price, big]].map(([n, a, w]) => `<tr><th scope="row">${n}</th>${[12, 36, 60].map(k => `<td class="n">${w(a[k].mid)}<small>${w(a[k].low)} to ${w(a[k].high)}</small></td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${wells.length ? `<h3>Each well, ${G.units} a day</h3><div class="grid" id="stEach" tabindex="0" role="region" aria-label="Forecast for each well"><table><thead><tr><th scope="col">Well</th><th scope="col" class="n">Now</th>${[1, 3, 5].map(y => `<th scope="col" class="n">${y} ${y === 1 ? 'year' : 'years'}</th>`).join('')}</tr></thead><tbody>${wells.map(p => `<tr><th scope="row">${esc(p.name)}</th><td class="n">${num(p.now)}</td>${p.years.map(cell).join('')}</tr>`).join('')}</tbody></table></div><p class="note" style="margin-top:8px">If you leave each well as it is. A new pump would change its line.</p>` : ''}`;
}

// ---- Reserves ----
function ground(g) {
  const list = fields(g), R = byRegion(g, list), C = byCompany(g, list), U = unfound(g, list), m = v => (v / 1e6).toFixed(1), k = V.good, u = k === 'oil' ? 'million barrels' : 'billion cubic feet', who = [1, ...g.firms.filter(f => f.state !== 'gone').map(f => f.who), 0], row = (n, p, more) => `<tr><th scope="row">${n}</th><td class="n">${m(p.prov)}</td><td class="n">${m(p.prob)}</td><td class="n">${m(p.poss)}</td>${more}</tr>`, all = o => Object.values(o).reduce((a, p) => { for (const q in a) a[q] += p[k][q]; return a; }, { prov: 0, prob: 0, poss: 0, made: 0 }), head = more => `<thead><tr><th scope="col"></th><th scope="col" class="n">Proven</th><th scope="col" class="n">Probable</th><th scope="col" class="n">Possible</th>${more}</tr></thead>`;
  return `<div class="choice" style="margin-top:12px">${['oil', 'gas'].map(q => `<button data-do="stGood" data-v="${q}" ${press(k === q)}>${GOODS[q].name}</button>`).join('')}</div>
  <p class="note" style="margin-top:8px">Our geologists' estimates of what could still be got out, in ${u}. Proven is as good as certain. Probable is as likely as not. Possible would need luck.</p>
  <h3>By region</h3><div class="grid" id="stReg" tabindex="0" role="region" aria-label="Reserves by region"><table>${head('<th scope="col" class="n">Still to find</th>')}<tbody>${Object.keys(REGIONS).map(r => row(REGIONS[r].name, R[r][k], `<td class="n">${fmt(U[r][k][1] / 1e6)}<small>${fmt(U[r][k][0] / 1e6)} to ${fmt(U[r][k][2] / 1e6)}</small></td>`)).join('')}</tbody><tfoot>${row('Total', all(R), '<td></td>')}</tfoot></table></div><p class="note" style="margin-top:8px">Still to find is a rough guess from how much such country usually holds. It says nothing about where.</p>
  <h3>By company</h3><div class="grid" id="stCo" tabindex="0" role="region" aria-label="Reserves by company"><table>${head('<th scope="col" class="n">They say</th>')}<tbody>${who.map(w => row(w === 1 ? esc(g.name) : w ? esc(nameOf(g, w)) : 'Unleased land', C[w][k], `<td class="n">${w > 1 ? m(claims(g, w)[k]) : ''}</td>`)).join('')}</tbody><tfoot>${row('Total', all(C), '<td></td>')}</tfoot></table></div><p class="note" style="margin-top:8px">Each field is shared out by whose land lies over it. Rivals publish their own figures, and some of them boast.</p>
  ${list.length ? '' : dl([['Fields found so far', 'None']])}<p class="note" style="margin-top:8px">More wells, 3D seismic and time all narrow these figures. The Fields table shows each one.</p>`;
}

function body(g) { keep(); return `<div class="choice" role="group" aria-label="Statistics pages">${[['tables', 'Tables'], ['future', 'Forecasts'], ['ground', 'Reserves']].map(([k, n]) => `<button data-do="stPage" data-v="${k}" ${press(V.page === k)}>${n}</button>`).join('')}</div>${V.page === 'tables' ? `<div style="height:8px"></div>${sheet(g)}` : V.page === 'future' ? `<div style="height:8px"></div>${future(g)}` : ground(g)}`; }
// The page is rebuilt when a figure changes. This puts the sideways scroll, the focus and the read-out back afterwards.
function keep() {
  if (!page) return; const at = [...document.querySelectorAll('.grid[id]')].map(e => [e, e.id, e.scrollLeft, e.scrollTop, e.closest('#ask') ? '#ask ' : '#body ']), f = document.activeElement, box = f?.closest?.('#ask'), sel = f?.dataset?.do?.startsWith('st') ? `${box ? '#ask ' : '#body '}[data-do="${f.dataset.do}"][data-v="${f.dataset.v ?? ''}"]${f.dataset.k ? `[data-k="${f.dataset.k}"]` : ''}` : null, top = box?.scrollTop;
  queueMicrotask(() => { for (const [e, id, x, y, b] of at) { const n = document.querySelector(`${b}#${id}`); if (n && n !== e) { n.scrollLeft = x; n.scrollTop = y; } } if (box && top) box.scrollTop = top; if (f && !f.isConnected && sel) document.querySelector(sel)?.focus({ preventScroll: true }); });
}
let last = '', lastKey = '';
export default {
  tab: 'Statistics',
  html(g) { return V.full ? '<h2>Statistics</h2>' : `<h2>Statistics</h2><div class="row" style="margin:10px 0"><button data-do="stFull" data-v="1">Open full screen</button></div>${body(g)}`; },
  dialog(g) {
    if (!V.full) return null; const key = JSON.stringify([V, g.day, g.seed, g.wells.length]); if (key !== lastKey) { lastKey = key; last = `<div class="wide"><header><h2>Statistics</h2><button data-do="stFull" data-v="">Close</button></header>${body(g)}</div>`; } return last;
  },
  DO: {
    stFull(g, v) { V.full = !!v; return null; }, stPage(g, v) { V.page = v; return null; }, stTable(g, v) { V.table = v; V.copied = ''; return null; }, stFilter(g, v) { V.filter[V.table] = v; return null; }, stGood(g, v) { V.good = v; return null; },
    stSort(g, v) { const c = +v, s = V.sort[V.table], text = ['text'].includes(table(g, V.table, V.filter[V.table]).cols[c][1]); V.sort[V.table] = s?.[0] === c ? [c, -s[1]] : [c, text ? 1 : -1]; return null; },
    stWhat(g, v, d) { V[d.k] = +v; return null; },
    stCopy(g) { const text = copyText(g), ok = () => { V.copied = 'Copied'; setTimeout(() => { V.copied = ''; }, 2500); }, old = () => { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; document.body.append(t); t.select(); let did = false; try { did = document.execCommand('copy'); } catch { /* not allowed */ } t.remove(); if (did) ok(); else V.copied = 'Copying is blocked here'; }; if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(ok, old); else old(); return null; },
  },
};

// Reading values off a chart: move over it, tap it, or use the arrow keys.
if (page) {
  const read = (s, k) => {
    const P = JSON.parse(s.dataset.pts), t0 = +s.dataset.t0, p = P[k = Math.max(0, Math.min(P.length - 1, k))]; s.dataset.at = k; const f = v => s.dataset.money ? big(v) : num(v), x = PX + (p[0] - t0) / (5 - t0) * (W - PX - PR), l = s.querySelector('.l').getAttribute('d').slice(1).split('L')[k].split(' '), c = s.querySelector('.c'), n = Math.round(p[0] * 12);
    c.removeAttribute('hidden'); c.querySelector('path').setAttribute('d', `M${x.toFixed(1)} ${PT}V${H - PB}`); c.querySelector('circle').setAttribute('cx', l[0]); c.querySelector('circle').setAttribute('cy', l[1]);
    const when = n === 0 ? 'Now' : n < 0 ? `${-n} ${n === -1 ? 'month' : 'months'} ago` : n % 12 ? `In ${n} ${n === 1 ? 'month' : 'months'}` : `In ${n / 12} ${n === 12 ? 'year' : 'years'}`; s.parentNode.querySelector('output').textContent = `${when}: ${f(p[1])}${p.length > 2 && n > 0 ? `, likely ${f(p[2])} to ${f(p[3])}` : ''}`;
  };
  const point = e => { const s = e.target.closest?.('svg[data-pts]'); if (!s) return; const r = s.getBoundingClientRect(), P = JSON.parse(s.dataset.pts), t0 = +s.dataset.t0, t = t0 + ((e.clientX - r.left) / r.width * W - PX) / (W - PX - PR) * (5 - t0); let k = 0; P.forEach((p, n) => { if (Math.abs(p[0] - t) < Math.abs(P[k][0] - t)) k = n; }); read(s, k); };
  document.addEventListener('pointermove', point); document.addEventListener('pointerdown', point);
  document.addEventListener('keydown', e => { const s = e.target.closest?.('svg[data-pts]'), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!s || !d) return; e.preventDefault(); const P = JSON.parse(s.dataset.pts); read(s, (s.dataset.at ? +s.dataset.at : P.findIndex(p => p[0] >= 0)) + d); });
}
