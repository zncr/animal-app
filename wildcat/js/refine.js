// Your refinery: what it makes from a barrel, the mix you choose, and the units you add.
import { REFINE, UNITS, BUILDINGS } from './data.js';
import { cost, pay, can, arrives, lv } from './money.js';
import { offer, left } from './trade.js';
import { truckTo } from './flow.js';

export const PRODUCTS = ['petrol', 'diesel', 'heating', 'plastics'];
const units = n => (n.units || []).map(k => UNITS[k]);
export const capOf = n => BUILDINGS.refine.cap + units(n).reduce((a, u) => a + (u.cap || 0), 0);
export const runOf = n => BUILDINGS.refine.run + units(n).reduce((a, u) => a + u.run, 0);
export const most = (n, k) => REFINE.most[k] + units(n).reduce((a, u) => a + (u.most?.[k] || 0), 0);
export const all = n => REFINE.all + units(n).reduce((a, u) => a + (u.all || 0), 0);
// Shares of a barrel. Until you choose, it follows what people of the time wanted.
export const mixOf = (g, n) => n.mix || (g.year < 1920 ? { petrol: .1, diesel: 0, heating: .45, plastics: 0 } : { petrol: .3, diesel: .3, heating: .1, plastics: 0 });
// What a day's crude turns into. Barrels, except plastics in tonnes. Everything adds up to the crude that went in.
export function made(g, n, oil) {
  const m = mixOf(g, n), o = { lost: oil * REFINE.lost, plasticBbl: oil * m.plastics }; let used = 0;
  for (const k of PRODUCTS) { used += m[k]; o[k] = oil * m[k] * (k === 'plastics' ? REFINE.tonne : 1); }
  o.heavy = oil * (1 - REFINE.lost - used); return o;
}
// Moves one slider. If the barrel is full, the others give way evenly.
export function setMix(g, id, good, share) {
  const n = g.nodes.find(n => n.id === id); if (!n) return 'That refinery is gone'; const m = { ...mixOf(g, n) }; m[good] = Math.max(0, Math.min(most(n, good), all(n), share || 0));
  const rest = PRODUCTS.filter(k => k !== good), sum = rest.reduce((a, k) => a + m[k], 0), fit = all(n) - m[good]; if (sum > fit) for (const k of rest) m[k] *= fit / sum;
  n.mix = m; return null;
}
// Fills the barrel in small steps with whatever sells best now, counting how much each buyer still has room for.
export function bestMix(g, id) {
  const n = g.nodes.find(n => n.id === id); if (!n) return 'That refinery is gone'; const oil = Math.max(200, g.flow?.nodes['n' + id]?.in?.oil || 0), m = {}, shops = {}, step = .025;
  for (const k of PRODUCTS) { m[k] = 0; shops[k] = outlets(g, n, k); for (const s of shops[k]) s.all = s.left; }
  for (let used = 0; used < all(n) - 1e-6; used += step) {
    let top = null; for (const k of PRODUCTS) { if (m[k] + step > most(n, k) + 1e-6) continue; const s = shops[k].find(s => s.left > 0), t = k === 'plastics' ? REFINE.tonne : 1; if (!s) continue; const v = s.net * t * (1 - .3 * (1 - s.left / s.all)); if (!top || v > top.v) top = { k, s, v, q: oil * step * t }; }   // each load sent makes the next worth a little less
    if (!top || top.v < g.price.oil * REFINE.left) break; m[top.k] += step; top.s.left -= top.q;
  }
  for (const k in m) m[k] = +m[k].toFixed(3); n.mix = m; return null;
}
// What a barrel of crude would sell for with a given set of units and its best mix.
export function worthOf(g, n, units) {
  const o = { ...n, units, mix: undefined }, h = Object.create(g); h.nodes = g.nodes.map(q => q === n ? o : q); bestMix(h, n.id); const m = o.mix; let sum = 0, used = 0;
  for (const k of PRODUCTS) { used += m[k]; if (m[k]) sum += m[k] * (k === 'plastics' ? REFINE.tonne : 1) * (outlets(h, o, k)[0]?.net || 0); }
  return sum + Math.max(0, 1 - REFINE.lost - used) * g.price.oil * REFINE.left;
}
// Who would buy a product, best first, after the cost of getting it there.
export function outlets(g, n, good) {
  const out = []; g.world.buyers.forEach((b, k) => {
    if (!b.takes[good]) return; const piped = g.flow?.nodes['n' + n.id]?.piped?.[good] === k, t = truckTo(g, n.i, good, {}, k); if (!t && !piped) return;
    const o = offer(g, k, good); out.push({ b: k, net: o.price - (piped ? 0 : t.fee * lv(g)), left: left(g, k, good), piped });
  }); return out.filter(o => o.left > .01).sort((a, b) => b.net - a.net);
}
export const unitCost = (g, n, key) => cost(g, UNITS[key].cost, n.i);
export function addUnit(g, id, key, help) {   // help: takes care of part of the bill, and says no if it cannot
  const n = g.nodes.find(n => n.id === id), U = UNITS[key]; if (!n || !U) return 'That refinery is gone'; if (n.units?.includes(key)) return 'You already have this unit';
  if (!can(g, key, U)) return `This arrives in ${arrives(g, key, U)}`; const half = n.mate?.kind === 'half', c = unitCost(g, n, key) * (half ? .5 : 1), no = help?.(n); if (no) return no; if (c > g.cash) return 'Not enough cash';
  if (half) { n.mate.put += c; const f = g.firms?.[n.mate.who - 2]; if (f) f.cash -= c; }
  const m = mixOf(g, n); pay(g, c, 'Building'); (n.units ||= []).push(key); n.mix = { ...m }; return bestMix(g, id);
}
