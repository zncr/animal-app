// Why the money changed: at the end of each month the books are set beside the month before and split into plain reasons
// that add up exactly to the change in cash. Then the one thing most worth fixing.
import { GOODS, BUILDINGS } from './data.js';
import { ONCE } from './stats.js';
import { can, stopped } from './money.js';
import { gain } from './panels/explain.js';
import { burden, traitOf, CURES, openCures } from './character.js';

const sum = o => { let s = 0; for (const k in o) s += o[k]; return s; }, num = n => Math.round(n).toLocaleString('en-GB'), NAMES = Object.fromEntries(Object.entries(GOODS).map(([k, G]) => [G.name, k]));
const cums = g => Object.fromEntries(g.wells.filter(w => w.owner === 1 && w.comp).map(w => [w.id, w.comp.cum || 0]));
const mark = g => ({ cash: g.cash + sum(g.month.out) - sum(g.month.in), tot: { ...g.total }, w: cums(g), last: null, was: null });
export function start(g) { g.why = mark(g); }
// Oil that a buyer collects is oil sold, whatever the books call it.
const tidy = b => { const o = { in: { ...b.in }, out: b.out }; for (const k of ['Collected oil', 'Sold at the gate']) if (o.in[k]) { o.in.Oil = (o.in.Oil || 0) + o.in[k]; delete o.in[k]; } return o; };
export function day(g) {
  if (!g.why) { start(g); return; } if (g.turned !== g.day) return; const W = g.why, book = tidy(g.months.at(-1));
  const at = g.cash + sum(g.month.out) - sum(g.month.in), q = {}, rate = {}; for (const n in book.in) if (NAMES[n]) { const k = NAMES[n]; q[k] = (g.total[k] || 0) - (W.tot[k] || 0); rate[k] = q[k] > 0 ? book.in[n] / q[k] : 0; }
  const w = cums(g), made = {}; for (const id in w) made[id] = w[id] - (W.w[id] || 0);
  const prev = W.was; W.last = build(g, W, prev, book, at, q, rate, made); W.was = { book: { in: { ...book.in }, out: { ...book.out } }, q, rate, made }; Object.assign(W, { cash: at, tot: { ...g.total }, w });
}
const UP = { Trucks: 'Trucks cost more', Water: 'Getting rid of salty water cost more', 'Burning gas': 'Burning gas cost more', 'Running costs': 'Your sites cost more to run', Wages: 'Wages went up', Taxes: 'You paid more tax', Landowners: 'The landowners took more', Interest: 'The bank charged more interest', 'Land rent': 'Rent for your land went up', 'Oil lost': 'A leak cost you oil' };
const ONE = { Drilling: 'You paid for drilling', Scans: 'You paid for scans', Building: 'You built new kit', Pipelines: 'You laid pipes', Land: 'You bought land', Research: 'You paid for research', Backers: 'Your backers put money in', 'Clean-up': 'You paid for a clean-up', 'Big projects': 'Your big project took money', Partners: 'Money went to or came from partners', 'Dividends paid': 'You paid your shareholders', Shares: 'You bought shares', 'Shares sold': 'You sold shares', Fines: 'You were fined', 'Company tax': 'You paid the year\'s company tax', Damages: 'A court made you pay damages', 'Price cover': 'Insurance or oil bets', 'Accidents and events': 'An accident or event cost you', Deals: 'A deal with a rival', Emergencies: 'A blowout cost you' };
const less = n => UP[n] ? UP[n].replace('cost more', 'cost less').replace('went up', 'went down').replace('more tax', 'less tax').replace('took more', 'took less').replace('charged more', 'charged less').replace('cost you oil', 'has stopped') : `${n} cost less`;
function build(g, W, prev, book, at, q, rate, made) {
  const lines = [], add = (text, by) => { if (Math.abs(by) >= 1) lines.push({ text, by: Math.round(by) }); }; let usual = 0;
  const kinds = new Set([...Object.keys(book.in), ...Object.keys(book.out), ...Object.keys(prev?.book.in || {}), ...Object.keys(prev?.book.out || {})]);
  for (const n of kinds) {
    const a = (book.in[n] || 0) - (book.out[n] || 0), b = prev ? (prev.book.in[n] || 0) - (prev.book.out[n] || 0) : 0, k = NAMES[n];
    if (ONCE.has(n) || ['Fines', 'Accidents and events', 'Company tax', 'Damages', 'Politics', 'Dry hole money', 'Backers', 'Other income'].includes(n)) { add(n === 'Clean-up' && a > 0 ? 'Clean-up money came back' : n === 'Partners' ? a > 0 ? 'Partners paid you' : 'You paid partners' : n === 'Deals' ? a > 0 ? 'A rival paid you for a deal' : 'You paid a rival for a deal' : ONE[n] || `${n}${a < 0 ? ' cost you' : ' paid you'}`, a); continue; }
    if (!prev) { add(k ? `You sold ${n.toLowerCase()}` : a > 0 ? n : `${n}`, a); continue; }
    usual += b; if (!k || !prev.q[k] || !q[k]) { add(k ? a > b ? `You began to sell ${n.toLowerCase()}` : `You sold no ${n.toLowerCase()}` : book.in[n] || prev.book.in[n] ? `${n} brought in ${a > b ? 'more' : 'less'}` : a < b ? UP[n] || `${n} cost more` : less(n), a - b); continue; }
    const price = (rate[k] - prev.rate[k]) * q[k]; add(`${n} fetched ${rate[k] > prev.rate[k] ? 'a better' : 'a lower'} price, ${Math.abs(Math.round((rate[k] / prev.rate[k] - 1) * 100))}% ${rate[k] > prev.rate[k] ? 'up' : 'down'}`, price); const vol = a - b - price; add(cause(g, k, vol, made, prev.made, q[k], prev.q[k], n), vol);
  }
  const booked = sum(book.in) - sum(book.out), loan = at - W.cash - booked; add(loan > 0 ? 'You borrowed or raised money' : 'You paid money back', loan);
  lines.sort((a, b) => Math.abs(b.by) - Math.abs(a.by)); const top = lines.slice(0, 3), rest = lines.slice(3);
  return { day: g.day, from: Math.round(W.cash), to: Math.round(at), usual: Math.round(usual), first: !prev, top, rest: rest.reduce((a, l) => a + l.by, 0), more: rest.slice(0, 8) };
}
// Which well did it.
function cause(g, k, by, now, was, q1, q0, n) {
  const share = Math.abs(Math.round((q1 / q0 - 1) * 100)), word = n.toLowerCase(), base = `You sold ${share}% ${by > 0 ? 'more' : 'less'} ${word}`; if (k !== 'oil' && k !== 'gas') return base;
  const list = g.wells.filter(w => w.owner === 1 && w.comp?.fluid === k).map(w => ({ w, by: (now[w.id] || 0) - (was[w.id] || 0) })).sort((a, b) => by > 0 ? b.by - a.by : a.by - b.by)[0]; if (!list || !(list.by * by > 0)) return base;
  const w = list.w, shut = stopped(g, 'w' + w.id); return `${base}. ${by > 0 ? !was[w.id] ? `${w.name} started to flow` : `${w.name} gave the most extra` : shut ? `${w.name} was shut` : !w.open ? `You shut ${w.name}` : `${w.name} is slowing down`}`;
}

// ---- What to fix first ----
export function advice(g) {
  const L = [], F = g.flow?.nodes || {}, add = (gain, text, i = null, page = null, label = 'Show me') => { if (gain > 0) L.push({ gain, text, i, page, label }); }, my = g.wells.filter(w => w.owner === 1 && w.comp);
  if (g.spill && g.spill.state !== 'lost') add(1e12, 'Stop the oil spill. It costs you oil, fines and goodwill every day.', g.spill.i);
  for (const n of g.nodes) { const f = F['n' + n.id]; if (f?.burned > 5) add(f.burned * g.price.gas * 30, `The ${BUILDINGS[n.key].name.toLowerCase()} burns ${num(f.burned)} thousand cubic feet of gas a day. A gas pipe would sell it.`, n.i); if (f?.truck > 40) add(f.truck * (f.fee || 0) * 30 * .75, 'Trucks carry your oil. A pipe to a buyer costs much less for each barrel.', n.i); if (f?.carted > 200 && can(g, 'inject', BUILDINGS.inject)) add((g.months.at(-1)?.out.Water || 0) * .7, 'You pay trucks to cart salty water away. A disposal well puts it back underground for less.', n.i); }
  for (const w of my) {
    if (w.state !== 'flowing') continue; if (!g.pipes.some(p => p.from === 'w' + w.id) && !w.old) add(3e4, `${w.name} is open but has nowhere to send what it finds.`, w.i);
    const t = g.world.traps[w.comp.trap], c = t && traitOf(g, t), b = burden(g, w); if (c && b > 0 && !w.fix && openCures(g, c).length) add(b * 30, `${w.name} has ${c === 'sour' ? 'poison gas' : 'thick oil'}. ${CURES[openCures(g, c)[0]].name} would pay for itself.`, w.i);
    if (!g.nodes.some(n => n.on === w.id)) for (const k of ['jack', 'esp']) { const o = can(g, k, BUILDINGS[k]) && gain(g, w, k); if (o && o.more > 15 && o.back < 500) add(o.day * 30, `${w.name} gives ${num(o.now)} barrels a day. ${k === 'jack' ? 'A pump jack' : 'An electric pump'} would add about ${num(o.more)}.`, w.i); }
  }
  if (g.debt > 0 && g.cash > g.debt * .4) add(Math.min(g.debt, g.cash * .6) * .09 / 12, 'You have cash lying idle while you pay 9% on your loan. Pay some of it back.', null, 'money', 'Open Money');
  const best = L.sort((a, b) => b.gain - a.gain)[0]; return best || { gain: 0, text: my.some(w => w.state === 'flowing') ? 'Nothing is being wasted. To earn more you need another well, or a better price.' : 'You have no working well yet. That is the thing to fix.', i: null, page: null };
}
