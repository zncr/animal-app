// Bringing tired oil fields back. Water pushes oil towards the wells, and carbon dioxide thins the oil that water leaves behind.
// g.flood[trap] is the extra share that can be got out, on top of what the field's own pressure would drive. It grows slowly.
import { BUILDINGS } from './data.js';
import { earn } from './money.js';
import { carbonPrice } from './clean.js';

export function start(g) { g.flood = {}; }
export const extra = (g, id) => 1 + (g.flood?.[id] || 0);
// The oil field under a cell, if one of your wells has opened it.
export function fieldAt(g, i) { for (const w of g.wells) if (w.owner === 1 && w.comp?.trap != null && g.world.traps[w.comp.trap].type === 'oil' && g.world.trapAt[w.comp.k][i] === w.comp.trap) return w.comp.trap; return null; }
export const kits = (g, trap) => g.nodes.filter(n => BUILDINGS[n.key].lifts && n.trap === trap);
export const most = (g, trap) => { let water = 0, gas = 0; for (const n of kits(g, trap)) if (!(n.ready > g.day)) n.key === 'flood' ? water += .45 : gas += .35; return Math.min(.7, water) + Math.min(.55, gas); };
export function day(g) {
  if (!g.flood) return; const price = carbonPrice(g);
  for (const n of g.nodes) if (BUILDINGS[n.key].lifts) {
    const now = g.flood[n.trap] || 0, top = most(g, n.trap), k = kits(g, n.trap).length; if (now < top) g.flood[n.trap] = now + (top - now) / 150 / k;
    const f = g.flow.nodes['n' + n.id] ||= {}; f.extra = g.flood[n.trap] || 0; f.top = Math.max(top, f.extra); if (n.key === 'gasflood' && price) { f.paid = BUILDINGS.gasflood.buries * price; earn(g, f.paid, 'Carbon storage'); }
  }
}
