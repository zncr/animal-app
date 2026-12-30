// Salty water put underground, and the tremors it can cause. Pressure builds round a disposal well and leaks away over
// about four months. Close to a fault, or with a lot of water, the ground starts to slip: first small shakes, then larger ones.
import { WASTE, CART, CELL, BUILDINGS } from './data.js';
import { X, Y, faultAt } from './geology.js';
import { clamp } from './rng.js';
import { cost, pay, tell } from './money.js';

const far = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b)) * CELL, num = n => Math.round(n).toLocaleString('en-GB');
export const wasteWells = g => g.nodes.filter(n => n.key === 'inject');
export function start(g) { g.shakes = []; g.waste = { at: {}, felt: [], frack: { n: 0, first: null, top: 0, said: -99 }, bans: [], pond: false, keep: false, stock: 0 }; }
const fresh = () => ({ p: 0, put: 0, n: 0, first: null, top: 0, said: -99, max: null, limit: null, until: 0 });
export const record = (g, id) => g.waste?.at[id] || fresh();

// ---- What the player can do ----
export function setMax(g, id, v) { const n = wasteWells(g).find(n => n.id === id); if (!n) return 'That well is gone'; const a = g.waste.at[id] ||= fresh(); a.max = v >= BUILDINGS.inject.cap ? null : Math.max(0, v); return null; }
export const pondCost = g => cost(g, WASTE.pond);
export function buyPond(g) { if (g.waste.pond) return 'You already have a pond'; const c = pondCost(g); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Building'); g.waste.pond = g.waste.keep = true; return null; }
export function keepWater(g, on) { if (!g.waste.pond) return 'Dig a pond first'; g.waste.keep = !!on; return null; }

// ---- Tremors ----
// Shakes the ground at a cell. rec remembers what has happened here before, because on the fair setting small shakes always come first.
export function shake(g, i, size, rec, cause) {
  const early = rec.first == null, hard = g.harsh === 'brutal';
  size = Math.min(size, g.harsh === 'gentle' ? 2.8 : hard ? 5 : early ? 2.2 : rec.n < 4 || g.day - rec.first < 60 ? 2.9 : 4.6); size = Math.round(Math.max(.8, size) * 10) / 10;
  if (early) rec.first = g.day; rec.n++; const grew = size > rec.top + .25; rec.top = Math.max(rec.top, size);
  g.shakes.push({ i, size, day: g.day }); if (g.shakes.length > 20) g.shakes.shift();
  if (!g.waste.felt.some(j => far(i, j) < 1500)) { g.waste.felt.push(i); if (g.waste.felt.length > 30) g.waste.felt.shift(); }
  if (size >= 3.4) {
    const c = g.world.buyers.filter(b => b.people).sort((a, b) => far(a.i, i) - far(b.i, i))[0], km = c ? far(c.i, i) / 1000 : 9, bill = cost(g, 160e3 * 10 ** ((size - 3.4) * .9) * Math.sqrt((c?.people || 5e4) / 5e4) * Math.max(.15, Math.exp(-km / 9)) * (hard ? 2 : 1));
    pay(g, bill, 'Damages'); rec.said = g.day; tell(g, 'trouble', `Tremor of size ${size.toFixed(1)} from ${cause}`, `${c ? `It was felt in ${c.name}, ${Math.round(km)} km away. ` : ''}Walls have cracked, and people want to be paid.`, i, { key: 'quake', days: 0, bill, rig: 0 });
  } else if (early || grew || (size >= 2.5 && g.day - rec.said > 25)) {
    rec.said = g.day; tell(g, early ? 'info' : 'bad', early ? `Small tremor near ${cause}` : `Tremor of size ${size.toFixed(1)} near ${cause}`, `${size < 2.5 ? 'Nobody felt it, but the instruments did.' : 'Windows rattled. Nothing broke.'} Water pumped in raises the pressure in the rock and lets an old crack slip. ${early ? 'Take it as a warning.' : 'They are getting stronger.'}`, i);
  }
  return size;
}
export const banned = (g, i) => g.waste?.bans.find(b => b.until > g.day && far(b.i, i) < 2000);

// How close the ground is to slipping at a disposal well. Neighbouring wells push on the same rock.
export const strain = (g, n) => wasteWells(g).reduce((a, o) => a + (g.waste.at[o.id]?.p || 0) * Math.exp(-far(o.i, n.i) / 2000), 0) * (.12 + Math.exp(-faultAt(g.world, n.i) / 1200));

export function day(g, r) {
  if (!g.waste) start(g); const W = g.waste, wells = wasteWells(g), flow = g.flow?.nodes || {};
  for (const id in W.at) if (!wells.some(n => n.id === +id)) delete W.at[id];
  g.shakes = g.shakes.filter(s => g.day - s.day < 120); W.bans = W.bans.filter(b => b.until > g.day);
  // Some of the water is cleaned and kept for the next frack.
  let room = W.pond && W.keep ? Math.min(WASTE.cleanDay, WASTE.hold - W.stock) : 0;
  const keep = q => { const k = Math.min(q, Math.max(0, room)); room -= k; W.stock += k; if (k) pay(g, cost(g, k * WASTE.clean), 'Water'); return k; };
  for (const n of g.nodes) if (n.key !== 'inject' && flow['n' + n.id]?.carted > 0) { const k = keep(flow['n' + n.id].carted); if (k) pay(g, -cost(g, k * CART), 'Water'); }   // already charged as carted
  // Each well takes up to its limit. What is over goes to your other wells by truck, and after that is carted off.
  const cap = {}; let over = 0;
  for (const n of wells) { const a = W.at[n.id] ||= fresh(), put = flow['n' + n.id]?.put || 0, q = put - keep(put); cap[n.id] = Math.min(BUILDINGS.inject.cap, a.max ?? 1e9, a.until > g.day ? a.limit : 1e9); a.put = Math.min(q, cap[n.id]); over += q - a.put; }
  for (const n of wells) if (over > 0) { const a = W.at[n.id], k = Math.min(over, cap[n.id] - a.put); if (k > 0) { a.put += k; over -= k; pay(g, cost(g, k * WASTE.haul), 'Water'); } }
  if (over > 0) pay(g, cost(g, over * CART), 'Water');
  // Water from a lithium or hot water plant goes back to the layer it came from. It fills the room it left, so the pressure hardly rises.
  const back = n => { const from = g.pipes.filter(p => p.to === 'n' + n.id).map(p => g.nodes.find(o => 'n' + o.id === p.from)?.key); return from.length > 0 && from.every(k => k === 'lith' || k === 'geo'); };
  for (const n of wells) { const a = W.at[n.id]; a.p = a.p * (1 - 1 / 120) + a.put / 1000 * (back(n) ? .12 : 1); }
  for (const n of wells) {
    const a = W.at[n.id], s = strain(g, n);
    if (a.limit != null && a.until <= g.day) { a.limit = null; tell(g, 'info', 'The limit on your disposal well has ended', 'The ground has been quiet enough. Too much water would start it again.', n.i); }
    if (s < 70 || r() > .06 * clamp(((s - 70) / 130) ** 1.2, .05, 1.6)) continue;
    const size = shake(g, n.i, .2 + 1.15 * Math.log10(s / 8) - .5 * Math.log10(1 - r()), a, 'your disposal well');
    // From the 1970s there is a regulator, who steps in once it is clearly not a one-off.
    if (g.year < WASTE.rules || a.limit === 0) continue;
    const stop = a.limit != null ? size >= 3.2 : g.harsh === 'brutal' && size >= 3;
    if (stop && g.harsh !== 'gentle') { a.limit = 0; a.until = g.day + 180; tell(g, 'bad', 'Disposal well shut by the regulator', 'No water may go down it for 180 days. What arrives goes to your other disposal wells, or is carted away at full price.', n.i); }
    else if (a.limit == null && a.n >= 3 && (size >= 2.5 || a.n >= 8)) { a.limit = Math.max(200, Math.round(a.put / 200) * 100); a.until = g.day + 180; tell(g, 'bad', 'The regulator limits your disposal well', `It may take ${num(a.limit)} barrels a day for the next 180 days, about half of what it has been getting. The rest goes to your other disposal wells, or is carted away.`, n.i); }
  }
}
