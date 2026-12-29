// Locking in a price. You agree today what a barrel will fetch for months ahead. Each day the two sides settle the
// difference in cash, so it works with any buyer: a fall in the market is made up to you, and a rise you pay away.
import { GOODS } from './data.js';
import { clamp } from './rng.js';
import { pay, earn, tell } from './money.js';

export const LOCKABLE = ['oil', 'gas'], TERMS = [6, 12, 24];
export function start(g) { g.hedges = []; g.made90 = { oil: [], gas: [] }; }
// Your usual output a day, over up to 90 days. The bank will only lock in what you really produce.
export const usual = (g, good) => { const a = g.made90?.[good] || []; return a.length < 20 ? 0 : a.reduce((x, y) => x + y, 0) / a.length; };
export const locked = (g, good) => g.hedges.filter(h => h.good === good).reduce((a, h) => a + h.q, 0);
export const spare = (g, good) => Math.max(0, usual(g, good) * .8 - locked(g, good));
// Prices drift back to normal, and the bank knows it: it offers less than today's price in a boom and more in a slump.
export const strike = (g, good, months) => g.price[good] * Math.exp(-clamp(g.drift[good] || 0, -.6, .6) * .5 * (1 - Math.exp(-months / 9))) * (.975 - months * .0015);
export function lock(g, good, share, months) {
  if (g.year < 1930) return 'No bank offers this before 1930'; const q = Math.min(spare(g, good), usual(g, good) * share); if (q < 1) return usual(g, good) ? 'You have already locked in as much as the bank allows' : 'Sell for at least 20 days first, so the bank can see what you produce';
  g.hedges.push({ id: g.next++, good, q: Math.round(q), at: strike(g, good, months), from: g.day, ends: g.day + months * 30, sum: 0 }); return null;
}
export function day(g) {
  if (!g.hedges) return; for (const k of LOCKABLE) { const a = g.made90[k]; a.push(g.flow?.sold[k] || 0); if (a.length > 90) a.shift(); }
  for (const h of g.hedges) { const d = (h.at - g.price[h.good]) * h.q; h.sum += d; if (d > 0) earn(g, d, 'Locked prices'); else pay(g, -d, 'Locked prices'); }
  for (const h of g.hedges) if (h.ends <= g.day) tell(g, h.sum >= 0 ? 'good' : 'info', `Your locked ${GOODS[h.good].name.toLowerCase()} price has ended`, h.sum >= 0 ? `The market was lower on the whole, so the deal brought in $${Math.round(h.sum).toLocaleString('en-GB')}.` : `The market was higher on the whole, so the deal cost you $${Math.round(-h.sum).toLocaleString('en-GB')}. You paid that for being safe.`);
  g.hedges = g.hedges.filter(h => h.ends > g.day);
}
