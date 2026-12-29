// Clean energy, and the price of carbon that makes it worth building. Power from wind and sun never runs out,
// but it comes and goes with the weather and loses a little on the way to town. State is in g.clean.
import { X, Y, BIOMES } from './geology.js';
import { BUILDINGS, CELL } from './data.js';
import { clamp } from './rng.js';
import { pay, earn, tell, date } from './money.js';
import { has } from './influence.js';
import { left, worth } from './trade.js';

const SUN = { plains: .21, desert: .3, arctic: .12, coast: .19 }, GUST = { plains: .03, desert: 0, arctic: .06, coast: .07 };
const mix = (w, i, T) => BIOMES.reduce((a, b, k) => a + T[b] * w.share[k][i], 0);
// The share of its full power a farm makes over a year in this spot.
export const windAt = (w, i) => w.height[i] < 0 ? .5 : clamp(.24 + mix(w, i, GUST) + clamp(w.height[i] / 400, 0, 1) * .16, .2, .46);
export const sunAt = (w, i) => mix(w, i, SUN);
const season = g => Math.cos((date(g).getUTCMonth() + .5) / 12 * 2 * Math.PI);   // 1 in midwinter, -1 in midsummer
export const LOSS = .008;   // share of the power lost for each kilometre of line

// Tonnes of carbon dioxide: burning a thousand cubic feet of gas, producing a barrel, and what a clean MWh saves.
const BURN = .054, LIFT = .03, SAVES = .4;
// Dollars a tonne. Nobody charges before 2005. It then climbs, and by 2050 it is a serious cost.
export const carbonPrice = g => g.year < 2005 ? 0 : 8 + (g.year - 2005) * 1.5;

export function start(g) { g.clean = { gust: 0, cloud: 0, made: 0, sold: 0, sent: 0, owed: 0, saved: 0, buried: {}, total: 0, told: false }; }
const FARM = ['wind', 'seawind', 'solar'];
// Sells power to the nearest city that still needs it, then the next.
function sellPower(g, i, q) {
  const F = g.flow, W = g.world, by = W.buyers.map((b, id) => ({ b, id, km: Math.hypot(X(b.i) - X(i), Y(b.i) - Y(i)) * CELL / 1000 })).filter(o => o.b.takes.power).sort((a, b) => a.km - b.km); let sum = 0, sold = 0, first = null;
  for (const { b, id, km } of by) { if (q < .01) break; const got = F.bought[id] ||= {}, keep = 1 - Math.min(.5, km * LOSS), s = Math.min(q * keep, Math.max(0, left(g, id, 'power', got.power || 0))); if (s <= 0) continue; sum += worth(g, id, 'power', s, got.power || 0); got.power = (got.power || 0) + s; q -= s / keep; sold += s; first ||= b.name; }
  F.sold.power = (F.sold.power || 0) + sold; return { sum, sold, to: first, spare: q };
}
export function day(g, r) {
  const C = g.clean; if (!C || !g.flow) return; const W = g.world, price = carbonPrice(g);
  C.gust = C.gust * .7 + r.norm() * .22; C.cloud = C.cloud * .6 + r.norm() * .12; C.made = C.sold = 0;
  // A battery keeps the midday glut for the evening, when power is dearer. Each covers so much a day.
  let cover = g.nodes.filter(n => n.key === 'battery' && !(n.ready > g.day)).length * BUILDINGS.battery.keep;
  for (const n of g.nodes) if (!(n.ready > g.day) && (FARM.includes(n.key) || n.key === 'ccs')) {
    const B = BUILDINGS[n.key];
    if (n.key === 'ccs') { const left = burySpace(g, n), q = Math.min(B.buries, left); C.buried[n.id] = (C.buried[n.id] || 0) + q; const sum = q * price; if (sum) earn(g, sum, 'Carbon storage'); g.flow.nodes['n' + n.id] = { buried: q, left: left - q, sum }; if (q > 0 && left - q <= 0) tell(g, 'info', 'A carbon store is full', 'The old field has taken back as much as it can safely hold.'); continue; }
    const share = n.key === 'solar' ? sunAt(W, n.i) * (1 - .45 * season(g)) * clamp(1 + C.cloud, .3, 1.3) : windAt(W, n.i) * (1 + .18 * season(g)) * clamp(1 + C.gust, .05, 1.9), q = B.mw * 24 * Math.min(.95, share);
    const s = sellPower(g, n.i, q), late = Math.min(cover, s.sold); cover -= late; const extra = s.sold ? s.sum * late / s.sold * .35 : 0; earn(g, s.sum + extra, 'Electricity'); C.made += q; C.sold += s.sold; C.total += s.sold;
    g.flow.nodes['n' + n.id] = { made: q, sold: s.sold, to: s.to, spare: s.spare, sum: s.sum + extra };
  }
  // Clean power is counted against what you give off, but can never bring the charge below nothing.
  let burned = 0, oil = 0; for (const k in g.flow.nodes) { burned += g.flow.nodes[k].burned || 0; if (k[0] === 'w') oil += g.flow.nodes[k].oil || 0; }
  C.sent = burned * BURN + oil * LIFT; C.saved = C.sold * SAVES; C.owed = Math.max(0, C.sent - C.saved) * price * (has(g, 'carbon') ? .7 : 1); if (C.owed) pay(g, C.owed, 'Carbon charge');
  if (price && !C.told) { C.told = true; if (g.day > 1) tell(g, 'world', 'Carbon now has a price', 'Every tonne of carbon dioxide you give off is charged for, and the price will climb each year. Burning less gas and selling clean power both cut the bill.'); }
}
// An emptied field can take back carbon dioxide where the oil and gas used to be. In tonnes.
export function burySpace(g, n) { const w = g.wells.find(w => w.i === n.i && w.comp), t = w?.comp.trap, out = t != null && t >= 0 ? g.traps[t] || 0 : (w?.comp.cum || 0), gas = t != null && t >= 0 && g.world.traps[t]?.type === 'gas'; return Math.max(0, out * (gas ? .05 : .4) - (g.clean.buried[n.id] || 0)); }
// Solar and batteries were dear at first and have become cheaper every year since.
export const cheaper = (g, key) => key === 'solar' ? clamp(4 * .9 ** (g.year - 1995), .75, 4) : key === 'battery' ? clamp(2.5 * .9 ** (g.year - 2012), .6, 2.5) : key === 'wind' || key === 'seawind' ? clamp(1.8 * .965 ** (g.year - 1988), .8, 1.8) : 1;
