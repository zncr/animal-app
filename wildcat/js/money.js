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
// How far the oil price really stood above or below its usual level, as a power of e. Used in the game that starts in 1900.
// From yearly prices for American crude, and for Arab crude in the 1970s, set against LEVEL.
export const HISTORY = [[1900, 0], [1910, -.45], [1915, -.5], [1920, .7], [1923, -.15], [1926, .1], [1929, -.25], [1931, -.93], [1934, -.5], [1940, -.55], [1946, -.35], [1949, .05], [1960, -.2], [1972, -.75], [1973.8, -.5], [1974.2, .2], [1978.8, .05], [1980.2, .75], [1984, .2], [1985.9, .05], [1986.4, -.6], [1990.5, -.3], [1990.8, .1], [1991.3, -.35], [1997, -.6], [1998.9, -1.15], [2000.5, -.4], [2004, -.15], [2008.4, .85], [2009.1, -.2], [2011, .6], [2014.5, .55], [2016.1, -.5], [2018.7, 0], [2020, -.05], [2020.3, -1.1], [2021, -.1], [2022.4, .5], [2025, 0]];
export const TIMES = [
  [1901, 'A gusher in Texas', 'A single well is throwing out more oil than all the others in the country. Oil will be cheap for years.'],
  [1914, 'War in Europe', 'Ships, trucks and aeroplanes all need oil now. Buyers expect prices to climb before it ends.'],
  [1920, 'Everyone is afraid of running out', 'Cars are selling fast and experts say the wells are nearly empty. The price of oil has shot up.'],
  [1930, 'Hard times, and too much oil', 'Factories are closing while a giant new field pours out oil. Expect very low prices for a few years. Keep some cash back.'],
  [1950, 'The age of the car', 'Highways and suburbs are spreading. Demand grows each year and prices are steady.'],
  [1973.8, 'The great oil embargo', 'Big producers have stopped selling to some countries. The price is jumping within weeks.'],
  [1979, 'A revolution shuts the taps', 'One of the largest producers has almost stopped. Prices are climbing to heights nobody has seen.'],
  [1986, 'The price has crashed', 'The largest producers got tired of holding back and opened the taps. Many companies will not live through this.'],
  [1998, 'Far too much oil', 'Asia is buying less just as producers pump more. Oil has not been this cheap in decades.'],
  [2007, 'Oil heads for a record', 'Fast-growing countries want more than the world can easily pump.'],
  [2008.7, 'The banks are falling', 'Factories slow down everywhere, and the oil price is dropping fast.'],
  [2014.7, 'Shale oil floods the market', 'Fracked wells have added millions of barrels a day. The price is sliding.'],
  [2020.2, 'The world stays at home', 'A sickness has stopped cars and planes almost everywhere. Oil has never lost its buyers this quickly. It should come back.'],
  [2022.1, 'War and sanctions', 'A large producer is being cut off by its buyers. Prices are high and nervous.'],
];
const clock = g => 1900 + g.day / 365.25, REAL = .8;   // a little softer than it was
export function movers(g, k) {
  const m = g.market, out = []; if (!m) return out; const add = (name, by) => { if (Math.abs(by) > .004) out.push({ name, by }); };
  if (m.finds[k]) add('Recent finds', m.finds[k]);
  if (m.out[k] > 0) add('Wells on this map', -.07 * small(g) * Math.log2(1 + m.out[k] / (k === 'oil' ? 4000 : 40000)));
  if (g.era === 'wild' && !g.rand) { const h = curve(HISTORY, clock(g)) * REAL; if (k === 'oil') add('The times we live in', h); else if (k === 'gas') add('The times we live in', h * .35); }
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
  if (g.era === 'wild' && !g.rand) { const t = clock(g), now = TIMES.find(o => o[0] <= t && o[0] > t - 1 / 365.25); if (now) tell(g, 'info', now[1], now[2]); }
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
