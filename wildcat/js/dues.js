// What everyone in the business has to pay. The landowner gets a share of every barrel sold, and the state a share of the profit.
// g.dues = { seen: [month number, dues base so far, profit so far], profit: this tax year, owed: last bill }
import { cost, pay, tell, date, curve } from './money.js';
import { big } from './kit.js';

export const ROYALTY = .125;   // one eighth, the oldest and still the lowest usual share
// How much of each kind of income came out of the ground. Fuel from the refinery is part oil, part work.
const GROUND = { Oil: 1, Gas: 1, 'Collected oil': 1, 'Sold at the gate': 1, Exports: .8, Petrol: .6, Diesel: .6, 'Heating oil': .6 };
// Company tax in the United States, roughly, year by year.
const RATE = [[1909, 0], [1913, .01], [1918, .12], [1938, .19], [1952, .5], [1964, .48], [1979, .46], [1987, .35], [2017, .35], [2018, .21]];
export const taxRate = g => curve(RATE, g.year);
export const free = g => cost(g, 1e6);   // the first part of each year's profit is not taxed
const ASIDE = new Set(['Shares sold', 'Shares', 'Company tax', 'Dividends']);
const sums = m => [Object.entries(GROUND).reduce((a, [k, s]) => a + (m.in[k] || 0) * s, 0), Object.entries(m.in).reduce((a, [k, v]) => a + (ASIDE.has(k) ? 0 : v), 0) - Object.entries(m.out).reduce((a, [k, v]) => a + (ASIDE.has(k) ? 0 : v), 0)];
const month = g => date(g).getUTCFullYear() * 12 + date(g).getUTCMonth();
export function start(g) { g.dues = { seen: [month(g), 0, 0], profit: 0 }; }
export const taxSoFar = g => Math.max(0, (g.dues?.profit || 0) - free(g)) * taxRate(g);
export function day(g) {
  if (!g.dues) { const [a, b] = sums(g.month); g.dues = { seen: [month(g), a, b], profit: 0 }; return; }
  const D = g.dues, now = month(g); let ground = 0;
  const take = m => { const [a, b] = sums(m); ground += a - D.seen[1]; D.profit += b - D.seen[2]; };
  if (D.seen[0] !== now) { if (g.months.length) take(g.months.at(-1)); D.seen = [now, 0, 0]; }
  take(g.month); if (ground > 0) { const c = ground * ROYALTY; pay(g, c, 'Landowners'); D.profit -= c; }
  const [a, b] = sums(g.month); D.seen = [now, a, b];
  if (g.day % 365 === 0) {
    const tax = taxSoFar(g); if (tax > 1) { pay(g, tax, 'Company tax'); tell(g, 'info', `Tax for the year: ${big(tax)}`, `You made ${big(D.profit)} and the state takes ${Math.round(taxRate(g) * 100)}% of what is above ${big(free(g))}. Money spent on wells and kit is taken off first, so a company that keeps building pays less.`); }
    D.profit = Math.min(0, D.profit);   // a loss counts against next year
  }
}
