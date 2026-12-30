// Monthly records kept small, the tables made from them, and forecasts. A forecast uses only what the player could
// know: the output of each well so far, the books, past prices and what such wells usually do. Never the ground itself.
import { GOODS, LAYERS, REGIONS, LEASE, SHARES, level } from './data.js';
import { blockOf, blockName, biome } from './geology.js';
import { clamp } from './rng.js';
import { date, lv, cost } from './money.js';
import { fields, byCompany, claims, sure } from './reserves.js';
import { nameOf, blocksOf, centre } from './rivals.js';
import { whole } from './shares.js';
import { flowDay } from './flow.js';

// Spending and income that does not come round every month.
export const ONCE = new Set(['Big projects', 'Deals', 'Price cover', 'Scans', 'Drilling', 'Building', 'Pipelines', 'Land', 'Shares', 'Shares sold', 'Takeovers', 'Research', 'Dividends paid', 'Emergencies', 'Clean-up', 'Contract fines', 'Trade talks', 'Influence', 'Partners', 'Insurance paid out']);
const sum = o => { let s = 0; for (const k in o) s += o[k]; return s; };
export const net = m => { let s = 0; for (const k in m.in) if (!ONCE.has(k)) s += m.in[k]; for (const k in m.out) if (!ONCE.has(k)) s -= m.out[k]; return s; };
// What a usual month leaves, without one-off spending. Averaged over the last n months.
export const profit = (g, n = 3) => { const a = g.months.slice(-n); return a.length ? a.reduce((s, m) => s + net(m), 0) / a.length : 0; };

export function start(g) { g.stats = { mon: 0, last: 0, tot: {}, m: [], years: [], w: {} }; }
// On the first of each month: one row for the company, and the average output of each well.
export function day(g) {
  if (!g.stats) start(g); const now = date(g), S = g.stats; if (now.getUTCMonth() === S.mon) return; S.mon = now.getUTCMonth();
  const days = Math.max(1, g.day - S.last), keep = {}, names = Object.fromEntries(Object.entries(GOODS).map(([k, G]) => [G.name, k])); let wells = 0;
  for (const w of g.wells) if (w.owner === 1 && w.state === 'flowing' && w.comp && w.comp.fluid !== 'brine') {
    const c = w.comp, o = keep[w.id] = S.w[w.id] || { c: 0, h: [] }; wells++; if (c.cum < o.c) { o.c = 0; o.h = []; } const q = (c.cum - o.c) / days; if (o.h.length || q > 0) o.h.push(+q.toPrecision(4)); o.c = Math.floor(c.cum); if (o.h.length > 36) o.h.shift();
  }
  S.w = keep; const m = g.months[g.months.length - 1] || { in: {}, out: {} }, q = {}, v = {};
  for (const k in g.total) { const d = g.total[k] - (S.tot[k] || 0); if (d > 0) q[k] = +d.toPrecision(5); S.tot[k] = +g.total[k].toPrecision(9); } for (const n in m.in) if (names[n]) v[names[n]] = Math.round(m.in[n]);
  S.m.push({ d: g.day - 1, n: 1, cash: Math.round(g.cash), debt: Math.round(g.debt), val: Math.round(whole(g, 1)), in: Math.round(sum(m.in)), out: Math.round(sum(m.out)), q, v, w: wells });
  // Ten years of months, then one row for each older year.
  if (S.m.length > 131) { const old = S.m.splice(0, 12), z = { ...old[11], n: 12, in: 0, out: 0, q: {}, v: {} }; for (const o of old) { z.in += o.in; z.out += o.out; for (const k in o.q) z.q[k] = (z.q[k] || 0) + o.q[k]; for (const k in o.v) z.v[k] = (z.v[k] || 0) + o.v[k]; } S.years.push(z); }
  S.last = g.day;
}

// ---- Tables ----
// Each is { cols: [[name, how to write it, add up?]], rows, note }. Kinds: text, num, money, pct, day, size (millions).
export const TABLES = { wells: 'Wells', fields: 'Fields', companies: 'Companies', land: 'Land', goods: 'Goods sold', months: 'Money by month' };
export const FILTERS = { wells: { on: 'Working', mine: 'All yours', rivals: 'Rivals' }, fields: { oil: 'Oil', gas: 'Gas' }, land: { mine: 'Yours', rivals: 'Rivals' } };
const STATE = { flowing: 'Working', drilling: 'Drilling', decide: 'To decide', dry: 'Dry', plugged: 'Closed' };
export function table(g, key, filter) {
  if (key === 'wells') {
    const list = g.wells.filter(w => filter === 'rivals' ? w.owner > 1 : w.owner === 1 && (filter === 'mine' || w.state === 'flowing'));
    const flow = g.flow || flowDay(g, false);   // a game just loaded has not had its first day yet
    if (filter === 'rivals') return { cols: [['Company', 'text'], ['Block', 'text'], ['State', 'text'], ['Found', 'text'], ['Layer', 'text'], ['Made so far', 'num']], rows: list.map(w => [nameOf(g, w.owner), blockName(blockOf(w.i)), STATE[w.state], w.comp?.fluid ? GOODS[w.comp.fluid].name : w.state === 'drilling' ? 'Not known' : 'Nothing', w.comp ? LAYERS[w.comp.k].name : '', w.comp?.cum || 0]), note: 'Made so far is in barrels of oil or thousand cubic feet of gas, as companies report it.' };
    return { cols: [['Well', 'text'], ['Block', 'text'], ['State', 'text'], ['Oil a day', 'num', 1], ['Gas a day', 'num', 1], ['Water a day', 'num', 1], ['Fall a year', 'pct'], ['Made so far', 'num'], ['Months open', 'num'], ['Cost', 'money', 1]], rows: list.map(w => { const f = flow?.nodes['w' + w.id] || {}, c = g.stats.w[w.id]?.h.length > 2 && curve(g, w); return [w.name, blockName(blockOf(w.i)), STATE[w.state], f.oil || 0, f.gas || 0, f.water || 0, c ? 1 - at(c, 1) / Math.max(.01, at(c, 0)) : null, w.comp?.cum || 0, w.comp ? Math.round((g.day - (w.comp.day ?? g.day)) / 30.4) : null, w.spent]; }), note: 'Oil and water in barrels, gas in thousand cubic feet. Fall a year is how fast the well is running down.' };
  }
  if (key === 'fields') return { cols: [['Field', 'text'], ['Region', 'text'], ['Found by', 'text'], ['Found', 'day'], ['Proven', 'size', 1], ['Probable', 'size', 1], ['Possible', 'size', 1], ['Made so far', 'size', 1], ['Your part', 'pct'], ['How sure', 'text']], rows: fields(g).filter(f => f.type === filter).map(f => [f.name, REGIONS[f.region].name, nameOf(g, f.who), f.day, f.prov, f.prob, f.poss, f.made, f.share[1] || 0, sure(f.sigma)]), note: filter === 'oil' ? 'In million barrels still in the ground that could be got out.' : 'In billion cubic feet still in the ground that could be got out.' };
  if (key === 'companies') { const b = byCompany(g); return { cols: [['Company', 'text'], ['Value', 'money', 1], ['Share price', 'money'], ['Cash', 'money', 1], ['Debt', 'money', 1], ['Income a year', 'money', 1], ['Working wells', 'num', 1], ['Dry holes', 'num', 1], ['Blocks', 'num', 1], ['Oil, our guess', 'size', 1], ['Oil, they say', 'size', 1], ['You own', 'pct']], rows: [1, ...g.firms.filter(f => f.state !== 'gone').map(f => f.who)].map(who => { const f = g.firms[who - 2], my = g.wells.filter(w => w.owner === who), on = !f || f.state === 'up'; return [nameOf(g, who) + (on ? '' : ' (broke)'), on ? whole(g, who) : 0, on ? whole(g, who) / SHARES.count : 0, f ? f.cash : g.cash, f ? f.debt : g.debt, f ? f.inc * 365 : profit(g) * 12, my.filter(w => w.state === 'flowing').length, who === 1 ? my.filter(w => w.found?.length && !w.found.some(o => o.pay > 0 && o.fluid !== 'tight')).length : my.filter(w => w.state === 'dry').length, blocksOf(g, who).length, b[who].oil.prov + b[who].oil.prob, f ? claims(g, who).oil : b[1].oil.prov + b[1].oil.prob, f ? f.yours / 100 : g.you.own / 100]; }), note: 'Oil is proven and probable, in million barrels.' }; }
  if (key === 'land') { const by = {}; for (const f of fields(g)) by[blockName(blockOf(f.i))] ||= f.name; const rows = []; g.owner.forEach((o, b) => { if (!o || (o === 1) !== (filter !== 'rivals')) return; const d = g.deeds[b]; rows.push([blockName(b), REGIONS[biome(g.world, centre(b))].name, nameOf(g, o), d ? d[0] : null, d ? d[1] : null, g.wells.filter(w => blockOf(w.i) === b && w.owner === o && w.state === 'flowing').length, by[blockName(b)] || '']); }); return { cols: [['Block', 'text'], ['Region', 'text'], ['Held by', 'text'], ['Since', 'day'], ['Paid', 'money', 1], ['Working wells', 'num', 1], ['Field found here', 'text']], rows, note: `Rent is ${LEASE.rent} dollars a day for each block in today's money.` }; }
  if (key === 'goods') { const y = g.stats.m.slice(-12), last = y[y.length - 1], tot = (f, k) => y.reduce((a, m) => a + (m[f][k] || 0), 0); return { cols: [['Good', 'text'], ['Unit', 'text'], ['Last month', 'num'], ['Last 12 months', 'num'], ['All time', 'num'], ['Income, 12 months', 'money', 1], ['Average price', 'money'], ['Price today', 'money']], rows: Object.entries(GOODS).filter(([k]) => g.total[k] > 0).map(([k, G]) => [G.name, G.unit, last?.q[k] || 0, tot('q', k), g.total[k], tot('v', k), tot('q', k) ? tot('v', k) / tot('q', k) : null, g.price[k]]), note: 'The average price is what you were really paid, after each buyer\'s terms.' }; }
  return { cols: [['Month', 'month'], ['Money in', 'money', 1], ['Money out', 'money', 1], ['Left over', 'money', 1], ['Cash', 'money'], ['Debt', 'money'], ['Company value', 'money'], ['Oil sold', 'num', 1], ['Gas sold', 'num', 1], ['Wells', 'num']], rows: [...g.stats.years, ...g.stats.m].reverse().map(m => [m.n > 1 ? { d: m.d, year: true } : { d: m.d }, m.in, m.out, m.in - m.out, m.cash, m.debt, m.val, m.q.oil || 0, m.q.gas || 0, m.w]), note: g.stats.years.length ? 'Months for the last ten years, then one row for each year.' : 'One row for each month that has ended.' };
}

// ---- Forecasts ----
const Z = 1.2816;   // eight outcomes in ten should fall between low and high
const USUAL = { fall: .55, spread: .85 };   // how fast wells run down in a year, before this one has shown its own habit
// The curve for one well: output now, how fast it falls, and how unsure that is.
export function curve(g, w) {
  const h = (g.stats.w[w.id]?.h || []).slice(), c = w.comp, tight = c.fluid === 'tight';
  if (h.length > 1) h.shift();                                             // the first month is only part of one
  let from = 0; for (let k = 1; k < h.length; k++) if (h[k] > h[k - 1] * 1.08 + 1) from = k;   // a new pump or pipe starts a new curve
  const main = c.fluid === 'gas' ? 'gas' : 'oil', live = g.flow?.nodes['w' + w.id]?.[main] || 0, last = h[h.length - 1] ?? 0, jump = live > last * 1.25 + 5;   // changed since the month ended
  const u = jump ? [] : h.slice(from).slice(-14), n = u.length, q = w.open === false ? 0 : n ? last : live;
  if (tight) return { q, age: c.age || 0, tight, n, fall: 0, unsure: .16 };
  let x = 0, y = 0, xx = 0, xy = 0; u.forEach((v, k) => { const l = Math.log(v + .5); x += k; y += l; xx += k * k; xy += k * l; });
  const slope = n > 2 ? -(n * xy - x * y) / (n * xx - x * x) * 12 : USUAL.fall, flat = n > 2 && slope < .06, trust = n > 2 ? flat ? .3 : (n - 1) / (n + 1) : 0;
  return { q, n, flat, fall: Math.exp(trust * Math.log(clamp(slope, .04, 6)) + (1 - trust) * Math.log(USUAL.fall)), unsure: USUAL.spread * Math.sqrt(1 - trust * .93) };
}
export const at = (c, t) => c.tight ? c.q * (1 + .0095 * c.age) / (1 + .0095 * (c.age + t * 365)) : c.q * Math.exp(-c.fall * t);
// Spread at t years, on a log scale: the fall itself may be wrong, and wells have surprises.
export const wide = (c, t) => c.tight ? .1 + c.unsure * Math.sqrt(t) : .05 + Math.min(3, c.fall * t * c.unsure + .12 * t);

export const MONTHS = 60;
// opts.oil: the oil price against today's forecast, such as -30 per cent. opts.wells: new wells a year. good: oil or gas.
export function forecast(g, { oil = 0, wells = 0, good = 'oil' } = {}) {
  const L = lv(g), mine = g.wells.filter(w => w.owner === 1 && w.state === 'flowing' && w.comp && w.comp.fluid !== 'brine'), T = Array.from({ length: MONTHS + 1 }, (_, k) => k / 12);
  const type = w => w.comp.fluid === 'gas' ? 'gas' : 'oil', per = mine.map(w => { const c = curve(g, w); return { id: w.id, name: w.name, good: type(w), now: c.q, years: [1, 3, 5].map(t => band(at(c, t), wide(c, t))), c }; });
  // Prices drift back to their usual level. The usual level is taken to rise as it has over the last ten years.
  const rise = Math.log(L / level(g.year - 10 + date(g).getUTCMonth() / 12)) / 10, price = k => { const G = GOODS[k], off = Math.log(g.price[k] / (G.price * L)), shift = k === 'oil' ? 1 + oil / 100 : 1; return T.map(t => ({ mid: G.price * L * Math.exp(rise * t + off * Math.exp(-1.28 * t)) * (t ? shift : 1), s: G.swing * .72 * Math.sqrt(1 - Math.exp(-2.56 * t)) + .02 * t })); }, P = { oil: price('oil'), gas: price('gas') };
  // New wells do what your own wells have done on average, or what is usual if you have too few.
  const tried = g.wells.filter(w => w.owner === 1 && !w.bought && w.state !== 'drilling' && w.state !== 'decide'), hits = tried.filter(w => w.comp), first = hits.map(w => Math.max(0, ...(g.stats.w[w.id]?.h || []).slice(0, 4))).filter(v => v > 0), enough = tried.length >= 4;
  const fresh = { odds: enough ? clamp(hits.length / tried.length, .1, .95) : .4, rate: first.length >= 3 ? first.reduce((a, b) => a + b, 0) / first.length : 180, cost: enough ? tried.reduce((a, w) => a + w.spent, 0) / tried.length + cost(g, 4.5e5) : cost(g, 2.3e6) };
  const added = t => { let q = 0; if (wells) for (let k = 1; k <= t * 12; k++) q += wells / 12 * fresh.odds * fresh.rate * Math.exp(-USUAL.fall * (t - k / 12)); return q; };
  // A sum of wells lands above the sum of their middles, because a lucky well can do far better but none can do worse than nothing.
  const out = (k, t) => { let mid = 0, one = 0, all = 0; for (const o of per) if (o.good === k) { const e = wide(o.c, t), v = at(o.c, t) * Math.exp(Math.min(.5, .15 * e * e)), s = v * e; mid += v; one += s * s; all += s; } const more = k === 'oil' ? added(t) : 0; mid += more; one += (more * .5) ** 2; all += more * .25; return { mid, s: mid > 0 ? Math.sqrt(.65 * one + .35 * all * all) / mid : 0 }; };
  const Q = { oil: T.map(t => out('oil', t)), gas: T.map(t => out('gas', t)) };
  // The books: income from oil and gas follows output and price, carting costs follow output, the rest stays as it is.
  const past = g.months.slice(-3), avg = (f, k) => past.reduce((a, m) => a + (m[f][k] || 0), 0) / Math.max(1, past.length), VARY = ['Trucks', 'Water', 'Burning gas'], inc = { oil: avg('in', 'Oil'), gas: avg('in', 'Gas') }, carts = VARY.reduce((a, k) => a + avg('out', k), 0), rent = blocksOf(g, 1).length * cost(g, LEASE.rent) * 30.4;
  const rest = profit(g) - inc.oil - inc.gas + carts - rent, base = { oil: Math.max(Q.oil[0].mid, 1), gas: Math.max(Q.gas[0].mid, 1) }, soldNow = avgSold(g, 'oil'), each = soldNow > 20 ? inc.oil / 30.4 / soldNow / g.price.oil : .95;
  let cash = g.cash, lo = 0, hi = 0; const C = [{ low: cash, mid: cash, high: cash }];
  for (let k = 1; k <= MONTHS; k++) {
    const flow = Q.oil[0].mid > 1 ? Q.oil[k].mid / base.oil : 0, gasFlow = Q.gas[0].mid > 1 ? Q.gas[k].mid / base.gas : flow, up = Math.exp(rise * k / 12), old = Q.oil[0].mid > 1 ? inc.oil * flow : added(T[k]) * g.price.oil * each * 30.4, I = old * P.oil[k].mid / g.price.oil, J = inc.gas * gasFlow * P.gas[k].mid / g.price.gas;
    cash += I + J + (rest - carts * flow) * up - wells / 12 * fresh.cost * up;
    const s = Math.hypot(I * Math.hypot(Q.oil[k].s, P.oil[k].s), J * Math.hypot(Q.gas[k].s, P.gas[k].s)), more = Math.abs(rest) * .06; lo += s * .7 + more; hi += s * .62 + more; const w = wells / 12 * fresh.cost * .25 * Math.sqrt(k * 12 / Math.max(1, wells));
    C.push({ low: cash - Z * lo - (wells ? w : 0), mid: cash, high: cash + Z * hi + (wells ? w : 0) });
  }
  return { t: T, output: Q[good].map(o => band(o.mid, o.s * .6)), price: P[good].map(o => even(o.mid, o.s)), cash: C, per, fresh };
}
const even = (mid, s) => ({ low: mid * Math.exp(-Z * s), mid, high: mid * Math.exp(Z * s) });
// Output is lopsided: wells stop early more often than they surprise you.
const band = (mid, s) => ({ low: mid * Math.exp(-Z * 1.5 * s), mid, high: mid * Math.exp(Z * .75 * s) });
const avgSold = (g, k) => { const m = g.stats.m.slice(-3); return m.length ? m.reduce((a, o) => a + (o.q[k] || 0), 0) / m.length / 30.4 : 0; };
