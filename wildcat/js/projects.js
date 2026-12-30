// Big projects: years of work and a great deal of money, with choices on the way, and then a new kind of income.
// g.big = { key: { i, day, done: days of work, need, spent, half, ask, asked: [], extra, state: 'work' | 'open' | 'dead' } }
import { X, Y, biome, slopeAt } from './geology.js';
import { hash } from './rng.js';
import { cost, pay, earn, tell, lv } from './money.js';
import { GOODS, N } from './data.js';

export const BIG = {
  longline: { tag: 'Long pipeline', name: 'A pipeline across the country', from: 1905, to: 1959, cost: 26e6, days: 620, pays: 24e3, good: 'oil', pull: .4, where: 'inland', text: 'Pumping stations every few miles, all the way to the refineries on the coast. Every oil company will pay you to use it.',
    asks: [{ at: .3, title: 'A swamp lies in the way', text: 'Going round adds weeks. Going through is shorter, if the ground holds.', safe: 'Go round it', bold: 'Go straight through', more: .12, late: 45, odds: .4, bad: 'The pipe sank, and a long piece had to be laid again.' }, { at: .7, title: 'The railway fights back', text: 'It will not let you dig under its tracks. A judge could take months.', safe: 'Pay what it asks', bold: 'Dig at night', more: .1, late: 10, odds: .45, bad: 'They were waiting with a train and a crowd. It ended in court.' }] },
  arctic: { tag: 'Northern pipeline', name: 'A pipeline to the far north', from: 1968, cost: 95e6, days: 900, pays: 92e3, good: 'oil', pull: .6, where: 'arctic', text: 'Oil fields on the frozen coast have no way to sell. You build the only road out, and take a fee on every barrel.',
    asks: [{ at: .25, title: 'The frozen ground is melting', text: 'Warm oil in a buried pipe thaws the ice around it. On legs the pipe stays clear of the ground.', safe: 'Lift it onto legs', bold: 'Bury it anyway', more: .16, late: 70, odds: .5, bad: 'The ground turned to mud and the pipe bent. Whole miles were lifted after all.' }, { at: .65, title: 'Caribou cross the line', text: 'The herds have used the same path for thousands of years.', safe: 'Build crossings', bold: 'Carry on', more: .05, late: 20, odds: .45, bad: 'A court stopped the work until crossings were built, at twice the price.' }] },
  lng: { tag: 'Gas port', name: 'A frozen gas port', from: 1964, cost: 120e6, days: 1000, pays: 118e3, good: 'gas', pull: .75, where: 'coast', text: 'Gas cooled to minus 162 degrees turns liquid and shrinks six hundred times, so ships can carry it to countries that pay far more.',
    asks: [{ at: .3, title: 'Which cooling machines?', text: 'A proven design costs more. A new one uses less gas, if it works.', safe: 'Take the proven one', bold: 'Try the new one', more: .14, late: 0, odds: .4, bad: 'The new machines cracked in testing and had to be replaced.' }, { at: .75, title: 'A buyer wants you to sign', text: 'It will take the gas for years at a steady price, but wants a discount to build its own port.', safe: 'Give the discount', bold: 'Hold out for more', more: .07, late: 0, odds: .5, bad: 'It signed with somebody else, and finding another buyer took months.' }] },
  deep: { tag: 'Deep platform', name: 'A platform in deep water', from: 1978, cost: 150e6, days: 1100, pays: 215e3, good: 'oil', pull: .9, fade: 3400, where: 'sea', text: 'A steel town as tall as a skyscraper, tied to the sea bed over a giant field. Huge at first, and smaller each year.',
    asks: [{ at: .3, title: 'Storm season is close', text: 'The legs can be towed out now, or wait for calm water in spring.', safe: 'Wait for spring', bold: 'Tow it now', more: .05, late: 120, odds: .45, bad: 'A storm caught the tow. One leg went to the bottom.' }, { at: .7, title: 'The last safety valve', text: 'Engineers want a second valve on the sea bed, in case the first one fails.', safe: 'Fit the second valve', bold: 'One is enough', more: .1, late: 25, odds: .3, bad: 'The first valve failed in testing, with the whole crew waiting. It took months to put right.' }] },
};
export const START_CASH = .12;   // of the price, in hand before anyone will begin
export const priceOf = (g, key) => cost(g, BIG[key].cost), open = (g, key) => g.year >= BIG[key].from && g.year <= (BIG[key].to || 9999);
export const daily = (g, key) => { const B = BIG[key], P = g.big?.[key], ratio = g.price[B.good] / (GOODS[B.good].price * lv(g)); return B.pays * lv(g) * Math.pow(ratio, B.pull) * (B.fade && P?.opened ? Math.exp(-(g.day - P.opened) / B.fade) : 1) * (P?.half ? .5 : 1); };
function place(g, key) {
  const w = g.world, kind = BIG[key].where; let best = null, top = -1e9;
  for (let k = 0; k < 1400; k++) { const x = 8 + Math.floor(hash(k, 1, w.seed + key.length) * (N - 16)), y = 8 + Math.floor(hash(k, 2, w.seed + key.length) * (N - 16)), i = y * N + x, h = w.height[i]; if (w.buyers.some(b => Math.hypot(X(b.i) - x, Y(b.i) - y) < 9) || g.nodes.some(n => Math.hypot(X(n.i) - x, Y(n.i) - y) < 5) || g.wells.some(o => Math.hypot(X(o.i) - x, Y(o.i) - y) < 5)) continue;
    const near = -Math.hypot(X(w.start) - x, Y(w.start) - y) * .12, v = kind === 'sea' ? h < -60 ? near : -1e8 : h < 6 ? -1e8 : (kind === 'arctic' ? biome(w, i) === 'arctic' ? 0 : -60 : kind === 'coast' ? biome(w, i) === 'coast' ? [[7, 0], [-7, 0], [0, 7], [0, -7]].some(([a, b]) => w.height[(y + b) * N + x + a] < 0) ? 10 : 0 : -60 : 0) + near - slopeAt(w, i) * 90; if (v > top) { top = v; best = i; } }
  return best;
}
export function begin(g, key, half) {
  const B = BIG[key]; if (!B || !open(g, key)) return 'Nobody can build this yet'; if (Object.values(g.big || {}).some(p => p.state === 'work')) return 'One big project at a time'; if (g.big?.[key] && g.big[key].state !== 'dead') return 'You already have this'; const c = priceOf(g, key) * (half ? .5 : 1); if (g.cash < c * START_CASH) return 'You need an eighth of its price in hand to begin';
  const i = place(g, key); if (i == null) return 'There is no good place for it on this map'; (g.big ||= {})[key] = { i, day: g.day, done: 0, need: B.days, spent: 0, half: !!half, ask: null, asked: 0, extra: 0, state: 'work' }; tell(g, 'good', `Work begins on ${B.name.toLowerCase().replace(/^a /, 'the ')}`, `It should take about ${Math.round(B.days / 36.5) / 10} years. Money goes out each day until it opens.`, i); return null;
}
export const now = g => Object.entries(g.big || {}).find(([, p]) => p.state === 'work');
export const rate = (g, key) => { const B = BIG[key], P = g.big[key]; return priceOf(g, key) * (1 + P.extra) * (P.half ? .5 : 1) / P.need; };
export function decide(g, bold) {
  const [key, P] = now(g) || []; if (!P?.ask) return 'There is nothing to decide'; const A = BIG[key].asks[P.asked], n = P.asked; P.ask = null; P.asked++;
  if (!+bold) { P.extra += A.more; P.need += A.late; return null; } P.gamble = { n, day: g.day + 25 }; return null;
}
export function stop(g, key) { const P = g.big?.[key]; if (P?.state !== 'work') return 'Nothing is being built'; P.state = 'dead'; P.ask = null; tell(g, 'bad', `You gave up ${BIG[key].name.toLowerCase().replace(/^a /, 'the ')}`, `$${Math.round(P.spent).toLocaleString('en-GB')} is gone, and rust will have the rest.`, P.i); return null; }
export function day(g) {
  if (!g.big || g.over) return;
  for (const [key, P] of Object.entries(g.big)) {
    const B = BIG[key]; if (P.state === 'open') { const v = daily(g, key); earn(g, v, 'Big projects'); P.made = (P.made || 0) + v; continue; } if (P.state !== 'work' || P.ask) continue;
    if (P.gamble && g.day >= P.gamble.day) { const A = B.asks[P.gamble.n], lost = hash(P.day, P.gamble.n + 11, g.seed) < A.odds * (g.harsh === 'brutal' ? 1.3 : g.harsh === 'gentle' ? .6 : 1); P.gamble = null; if (lost) { P.extra += A.more * 2.2; P.need += A.late * 1.5 + 60; tell(g, 'bad', `${A.title}: it went wrong`, `${A.bad} The project costs more now and will open later.`, P.i); } else tell(g, 'good', `${A.title}: it worked`, 'The risk paid off, and you saved time and money.', P.i); }
    const c = rate(g, key); if (g.cash < c * 5) { if (!P.dry) { P.dry = true; tell(g, 'bad', 'The big project has stopped', 'There is no money to pay the crews. Work goes on as soon as there is.', P.i); } continue; } P.dry = false;
    pay(g, c, 'Big projects'); P.spent += c; P.done++; const A = B.asks[P.asked]; if (A && P.done / P.need >= A.at) { P.ask = true; tell(g, 'info', A.title, A.text, P.i); }
    if (P.done >= P.need) { P.state = 'open'; P.opened = g.day; g.trust = Math.min(10, (g.trust || 0) + 2); tell(g, 'good', `${B.name.replace(/^A /, 'The ')} is open`, `It cost $${Math.round(P.spent).toLocaleString('en-GB')} and earns about $${Math.round(daily(g, key)).toLocaleString('en-GB')} a day at today's prices.`, P.i); }
  }
}
