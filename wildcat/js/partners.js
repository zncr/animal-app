// Sharing a well. A rival pays more than its share of the drilling, and then takes its share of what the well earns.
import { RIVALS } from './data.js';
import { prospect } from './survey.js';
import { hash } from './rng.js';
import { pay, earn, tell } from './money.js';

export const PARTS = [0, .25, .5];
export const theirs = part => part * 1.33;    // the usual bargain: a third of the cost for a quarter of the well
// Who would join, going by the odds everyone can see and how keen each rival is. null if nobody will.
export function taker(g, i, k) {
  const o = prospect(g, i).find(o => o.k === k); if (!o || (!o.tight && o.chance < .1)) return null;
  const n = Math.floor(hash(i, k, g.seed + Math.floor(g.day / 60)) * RIVALS.length), keen = hash(i + 7, k, g.seed) * .16; return o.tight || o.chance > .08 + keen ? n + 2 : null;
}
export const share = (w, c) => w.partner ? c * theirs(w.partner.part) : 0;
export function split(g, w, c) { const s = share(w, c); if (s) { earn(g, s, 'Partners'); w.partner.paid += s; w.spent -= s; } }
export function join(g, w, part) { const who = part ? taker(g, w.i, w.k) : null; if (who) { w.partner = { who, part, paid: 0, got: 0 }; } return who; }
export function day(g) {
  for (const w of g.wells) if (w.owner === 1 && w.partner && w.state === 'flowing') { const f = g.flow?.nodes['w' + w.id]; if (!f) continue; const linked = g.pipes.some(p => p.from === 'w' + w.id), c = linked ? ((f.oil || 0) * g.price.oil * .82 + (f.gas || 0) * g.price.gas * .5) * w.partner.part : 0; if (c > 0) { pay(g, c, "Partners' share"); w.partner.got += c; } }
}
// Ending the deal costs what the partner could expect from the well over the next two years.
export const buyOut = (g, w) => { const f = g.flow?.nodes['w' + w.id] || {}; return Math.max(5e3, ((f.oil || 0) * g.price.oil * .82 + (f.gas || 0) * g.price.gas * .5) * w.partner.part * 600); };
export function end(g, w) { if (!w?.partner) return 'This well has no partner'; const c = buyOut(g, w); if (c > g.cash) return 'Not enough cash'; pay(g, c, "Partners' share"); tell(g, 'info', `${w.name} is all yours`, `${RIVALS[w.partner.who - 2].name} has sold its share back to you.`, w.i); w.partner = null; return null; }
