// Money, dates, prices and the news feed. Everything that costs or earns goes through pay and earn.
import { GOODS, REGIONS, ERAS, CELL, level } from './data.js';
import { X, Y, biome } from './geology.js';
import { clamp } from './rng.js';

export const date = g => new Date(Date.UTC(ERAS[g.era].year, 0, 1 + g.day));
export const year = g => date(g).getUTCFullYear();
export const lv = g => level(g.year + date(g).getUTCMonth() / 12);
// How dear it is to work at a cell: the kind of country, and how far it is from your nearest field office.
export function dear(g, i) { let d = 1e9; for (const n of g.nodes) if (n.key === 'office') d = Math.min(d, Math.hypot(X(n.i) - X(i), Y(n.i) - Y(i)) * CELL / 1000); return REGIONS[biome(g.world, i)].cost * (1 + .4 * clamp((d - 6) / 8, 0, 1)); }
// Turns a price in today's money into what it costs this year, at a cell if one is given.
export const cost = (g, base, i = null) => base * lv(g) * (i == null ? 1 : dear(g, i));
// The year a tool arrives for you. Research (g.early) brings it forward. key is its name in its table.
export const arrives = (g, key, T) => T.from - (g.early?.[key] || 0);
export const can = (g, key, T) => g.year >= arrives(g, key, T) && g.year <= (T.to || 9999);
export function pay(g, c, kind) { g.cash -= c; g.month.out[kind] = (g.month.out[kind] || 0) + c; }
export function earn(g, c, kind) { g.cash += c; g.month.in[kind] = (g.month.in[kind] || 0) + c; }
export function tell(g, tone, title, text, i = null, more = null) { g.news.unshift({ id: g.next++, day: g.day, tone, title, text, i, more }); if (g.news.length > 60) g.news.pop(); }

export function newMarket(g) { g.drift = {}; g.price = {}; g.prices = {}; for (const k in GOODS) { g.drift[k] = 0; g.prices[k] = []; } setPrices(g); }
const setPrices = g => { const l = lv(g); for (const k in GOODS) g.price[k] = GOODS[k].price * l * Math.exp(g.drift[k]); };
const SHOCKS = [
  ['oil', .28, 'Producers agree to pump less', 'Oil jumps as several large countries cut output together.'],
  ['oil', -.3, 'Oil glut', 'Storage is filling up around the world and buyers are in no hurry.'],
  ['gas', .4, 'Bitter winter', 'Homes are burning far more gas than usual.'],
  ['gas', -.3, 'Mild winter', 'Gas stores are still nearly full, and the price sinks.'],
  ['copper', .22, 'Building boom', 'New wiring everywhere, and not enough copper.'],
  ['lithium', .4, 'Battery rush', 'Factories are signing for lithium years ahead.', 1995],
  ['uranium', .35, 'New reactors ordered', 'Power companies are stocking up on fuel.', 1955],
  ['gold', .18, 'Nervous investors', 'Shares fall and gold rises.'],
];
export function marketDay(g, r) {
  for (const k in GOODS) { const s = GOODS[k].swing; g.drift[k] = clamp(g.drift[k] * (1 - .0035) + r.norm() * s / 19, -1.1, 1.1); }
  if (r() < 1 / 210) { const s = r.pick(SHOCKS); if (!s[4] || g.year >= s[4]) { g.drift[s[0]] += s[1]; tell(g, s[1] > 0 ? 'good' : 'bad', s[2], s[3]); } }
  setPrices(g);
  if (g.day % 7 === 0) for (const k in GOODS) { g.prices[k].push(+g.price[k].toPrecision(4)); if (g.prices[k].length > 156) g.prices[k].shift(); }
}
// The bank lends against income, plus a little on trust.
export const credit = g => Math.max(0, cost(g, 2.5e6) + g.earned.reduce((a, b) => a + b, 0) * 4 - g.debt);
