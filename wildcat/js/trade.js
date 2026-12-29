// What buyers pay and how much they will take. Everything that sells goes through here, so cities, seasons and contracts
// live here too. The parts that change (local prices, people, contracts) are kept in g.cities and g.contracts.
import { WANT, SEASON, TASTE } from './data.js';
import { terms } from './people.js';
import { curve, date, active } from './money.js';

export const buyerIndex = (g, b) => g.world.buyers.indexOf(b);
const cityOf = (g, b) => b.key === 'city' ? g.cities?.[buyerIndex(g, b)] : null;
const now = g => g.year + (date(g).getUTCMonth() + date(g).getUTCDate() / 31) / 12;
const peak = {}; for (const k in WANT) peak[k] = Math.max(...WANT[k].map(p => p[1]));
// 1 in the middle of January, -1 in the middle of July.
export const winter = g => Math.cos((date(g).getUTCMonth() + date(g).getUTCDate() / 31 - .5) / 6 * Math.PI);
// Units a whole city uses today, whoever supplies them.
export function wants(g, b, good) {
  const T = WANT[good]; if (!T || !b.takes[good]) return 0; let d = (cityOf(g, b)?.people ?? b.people) * curve(T, now(g)) * (1 + (SEASON[good] || 0) * winter(g)) * (TASTE[b.region]?.[good] ?? 1) * (g.market?.demand ?? 1);
  for (const e of active(g, 'demand')) if (e.good === good) d *= e.by; return d;
}
// A refinery without a sulphur remover sells for less once clean air rules arrive.
const dirty = (g, good) => g.year >= 1995 && (good === 'petrol' || good === 'diesel') && !g.nodes.some(n => n.key === 'refine' && n.units?.includes('sulphur'));
// Dollars for one unit today, outside any contract.
export function bid(g, b, good) {
  if (!b.takes[good]) return 0; const c = cityOf(g, b); if (c && wants(g, b, good) < .005) return 0;
  return g.price[good] * b.takes[good] * terms(g).sale * (c?.local[good] ?? 1) * (b.key === 'city' && dirty(g, good) ? .94 : 1);
}
// The most you can sell there in a day. A city can be oversupplied by about 15%, and others already fill part of it.
export function room(g, b, good) {
  const c = cityOf(g, b); if (c) return Math.max(0, wants(g, b, good) * (1.15 - (c.others[good] ?? 0)));
  const cap = b.cap[good] ?? Infinity; return good !== 'oil' && good !== 'gas' && WANT[good] && b.key === 'rail' ? cap * Math.min(1, curve(WANT[good], now(g)) / peak[good]) : cap;
}
// ---- Contracts that are running: { b: buyer index, good, amount a day, price, fine a unit, ... } ----
export const contractFor = (g, b, good) => (g.contracts || []).find(c => c.state === 'open' && c.b === b && c.good === good);
// Room left at a buyer after what it has bought from you today. A contract is always honoured.
export const left = (g, b, good, had = 0) => Math.max(room(g, g.world.buyers[b], good), contractFor(g, b, good)?.amount || 0) - had;
// What q more units earn, when had units came earlier today. The contract is filled first.
export function worth(g, b, good, q, had = 0) { const c = contractFor(g, b, good), p = bid(g, g.world.buyers[b], good), k = c ? Math.min(q, Math.max(0, c.amount - had)) : 0; return k * (c ? c.price : 0) + (q - k) * p; }
// How keen you should be to send the next unit there, and how many units that holds for. Missing a contract costs a fine, so it counts.
export function offer(g, b, good, had = 0) { const c = contractFor(g, b, good); return c && c.amount - had > .01 ? { price: c.price + c.fine, q: c.amount - had, contract: true } : { price: bid(g, g.world.buyers[b], good), q: left(g, b, good, had) }; }
