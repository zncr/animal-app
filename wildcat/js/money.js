// Money, dates, prices and the news feed. Everything that costs or earns goes through pay and earn.
import { GOODS, REGIONS, ERAS, CELL, RIVALS, CYCLE, WORLD_OIL, level } from './data.js';
import { X, Y, biome } from './geology.js';
import { terms } from './people.js';
import { clamp } from './rng.js';

export const date = g => new Date(Date.UTC(ERAS[g.era].year, 0, 1 + g.day));
export const year = g => date(g).getUTCFullYear();
export const lv = g => level(g.year + date(g).getUTCMonth() / 12);
// How dear it is to work at a cell: the kind of country, and how far it is from your nearest field office.
export function dear(g, i) { let d = 1e9; for (const n of g.nodes) if (n.key === 'office') d = Math.min(d, Math.hypot(X(n.i) - X(i), Y(n.i) - Y(i)) * CELL / 1000); return REGIONS[biome(g.world, i)].cost * (1 + .4 * clamp((d - 6) / 8, 0, 1)); }
// Things that last a while: events, warnings, shut sites. All live in g.effects = [{ id, kind, ends, ... }].
export const active = (g, kind) => (g.effects || []).filter(e => e.kind === kind);
// Why a well (w3), building (n5) or pipe (p7) is standing still today, or undefined if it is not.
export const stopped = (g, id) => (g.effects || []).find(e => e.kind === 'shut' && e.ids.includes(id)) || unbuilt(g, id);
// Things ordered but not finished. ready is the day the builders leave.
export const unbuilt = (g, id) => { const o = id[0] === 'n' ? g.nodes.find(n => 'n' + n.id === id) : id[0] === 'p' ? g.pipes.find(p => 'p' + p.id === id) : null; return o?.ready > g.day ? { kind: 'build', name: 'Still being built', ends: o.ready, ids: [id] } : undefined; };
export const up = (g, n) => !(n.ready > g.day);
const costNow = g => { let k = 1; for (const e of g.effects || []) if (e.kind === 'cost') k *= e.by; return k; };
// Turns a price in today's money into what it costs this year, at a cell if one is given.
export const cost = (g, base, i = null) => base * lv(g) * costNow(g) * (i == null ? 1 : dear(g, i));
// The year a tool arrives for you. Research (g.early) brings it forward. key is its name in its table.
export const arrives = (g, key, T) => T.from - (g.early?.[key] || 0);
export const can = (g, key, T) => g.year >= arrives(g, key, T) && g.year <= (T.to || 9999);
export function pay(g, c, kind) { g.cash -= c; g.month.out[kind] = (g.month.out[kind] || 0) + c; }
export function earn(g, c, kind) { g.cash += c; g.month.in[kind] = (g.month.in[kind] || 0) + c; }
export function tell(g, tone, title, text, i = null, more = null) { g.news.unshift({ id: g.next++, day: g.day, tone, title, text, i, more }); if (g.news.length > 60) g.news.pop(); }


// ---- The market ----
// A price is the good's own value, times the price level, times e to the power of what is pushing it. g.drift is the
// market's own wandering. movers() lists the rest: finds, what this map pumps, world demand and events.
export function newMarket(g) { g.market = { finds: { oil: 0, gas: 0 }, out: { oil: 0, gas: 0 }, demand: 1 }; g.drift = {}; g.price = {}; g.prices = {}; for (const k in GOODS) { g.drift[k] = 0; g.prices[k] = []; } setPrices(g); }
// Reads a table of [year, value], changing evenly in between.
export function curve(T, y) { if (y <= T[0][0]) return T[0][1]; for (let k = 1; k < T.length; k++) if (y < T[k][0]) { const [a, p] = T[k - 1], [b, q] = T[k]; return p + (q - p) * (y - a) / (b - a); } return T[T.length - 1][1]; }
// Oil the world burns, in millions of barrels a day. Hard times pull it under its usual growth.
export const worldDemand = g => curve(WORLD_OIL, g.year + g.day % 365 / 365) * (g.market?.demand ?? 1);
const small = g => Math.pow(103 / curve(WORLD_OIL, g.year), .12);   // the same oil counts for more in a smaller world
export function movers(g, k) {
  const m = g.market, out = []; if (!m) return out; const add = (name, by) => { if (Math.abs(by) > .004) out.push({ name, by }); };
  if (m.finds[k]) add('Recent finds', m.finds[k]);
  if (m.out[k] > 0) add('Wells on this map', -.07 * small(g) * Math.log2(1 + m.out[k] / (k === 'oil' ? 4000 : 40000)));
  add('World demand', (CYCLE[k] || 0) * Math.log(m.demand));
  // An event's push fades over its last third.
  for (const e of g.effects || []) if (e.kind === 'price' && e.good === k) add(e.name, e.by * clamp((e.ends - g.day) / Math.max(1, (e.ends - e.from) / 3), 0, 1));
  return out;
}
export function setPrices(g) {
  const l = lv(g), push = {}; for (const k in GOODS) push[k] = g.drift[k] + movers(g, k).reduce((a, o) => a + o.by, 0);
  for (const k in GOODS) { const F = GOODS[k].follow; g.price[k] = GOODS[k].price * l * Math.exp(clamp(push[k] + (F ? push[F[0]] * F[1] : 0), -1.4, 1.4)); }
}
// A discovery by anyone. barrels is what can probably be pumped, or thousand cubic feet for gas. who is 1 for you, 2 and up for a rival, or a name.
// Buyers expect more to come, so the price slips at once and recovers over about two years.
export function foundOil(g, { barrels, type = 'oil', who = 1, i = null }) {
  if (!(barrels > 0) || !g.market?.finds || !(type in g.market.finds)) return 0;
  const m = g.market.finds, by = Math.min(.3, .055 * small(g) * Math.sqrt(barrels / (type === 'oil' ? 1e7 : 3e7)), .5 + m[type]); if (by <= .002) return 0;
  m[type] -= by; setPrices(g); const name = typeof who === 'string' ? who : who === 1 ? g.name : RIVALS[who - 2]?.name || 'A rival', word = GOODS[type].name.toLowerCase();
  if (by >= .035) tell(g, 'info', `${by > .1 ? 'Huge' : 'Big'} ${word} find moves the price`, `${name} may have found ${type === 'oil' ? `${big(barrels)} barrels` : `${big(barrels * 1000)} cubic feet`}. Buyers expect more ${word} to come, so the price slips ${Math.round((1 - Math.exp(-by)) * 100)}%. It should recover over the next two years.`, i);
  return by;
}
const big = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' million' : Math.round(n / 1e3) + ' thousand';
export function marketDay(g, r) {
  for (const k in GOODS) { const s = GOODS[k].swing; g.drift[k] = clamp(g.drift[k] * (1 - .0035) + r.norm() * s / 19, -1.1, 1.1); }
  const m = g.market; for (const k in m.finds) m.finds[k] *= .9972;
  m.demand += (1 + active(g, 'slump').reduce((a, e) => a + e.by, 0) - m.demand) / 60;
  setPrices(g);
  if (g.day % 7 === 0) for (const k in GOODS) { (g.prices[k] ||= []).push(+g.price[k].toPrecision(4)); if (g.prices[k].length > 156) g.prices[k].shift(); }
}
// What the whole map pumped today, yours and theirs. Called once the day's flow is known.
export function outputDay(g) {
  const out = { oil: 0, gas: 0 }; for (const w of g.wells) if (w.owner > 1 && w.state === 'flowing') { const t = g.world.traps[w.comp.trap].type; out[t] += w.rate || 0; }
  for (const [id, n] of Object.entries(g.flow?.nodes || {})) if (id[0] === 'w') { out.oil += n.oil || 0; out.gas += n.gas || 0; }
  for (const k in out) g.market.out[k] += (out[k] - g.market.out[k]) / 45;
}
// The bank lends against income, plus a little on trust.
export const credit = g => Math.max(0, (cost(g, 2.5e6) + g.earned.reduce((a, b) => a + b, 0) * 4) * terms(g).loan - g.debt);
