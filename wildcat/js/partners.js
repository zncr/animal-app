// Sharing a well. A rival pays more than its share of the drilling, and then takes its share of what the well earns.
import { RIVALS } from './data.js';
import { prospect } from './survey.js';
import { hash } from './rng.js';
import { pay, earn, tell, lv } from './money.js';
import { wellBill, nameOf } from './rivals.js';

export const PARTS = [0, .25, .5];
export const theirs = part => part * 1.33;    // the usual bargain: a third of the cost for a quarter of the well
// Who would join, going by the odds everyone can see and how keen each rival is. null if nobody will.
export function taker(g, i, k) {
  const o = prospect(g, i).find(o => o.k === k); if (!o || (!o.tight && o.chance < .1)) return null;
  const up = RIVALS.map((_, n) => n + 2).filter(n => !g.firms || g.firms[n - 2].state === 'up' && g.firms[n - 2].cash > 2e6 * lv(g)), n = up[Math.floor(hash(i, k, g.seed + Math.floor(g.day / 60)) * up.length)], keen = hash(i + 7, k, g.seed) * .16; return n && (o.tight || o.chance > .08 + keen) ? n : null;
}
export const share = (w, c) => w.partner ? c * theirs(w.partner.part) : 0;
export function split(g, w, c) { const s = share(w, c); if (s) { earn(g, s, 'Partners'); const f = g.firms?.[w.partner.who - 2]; if (f) f.cash -= s; w.partner.paid += s; w.spent -= s; } }
export function join(g, w, part) { const who = part ? taker(g, w.i, w.k) : null; if (who) { w.partner = { who, part, paid: 0, got: 0 }; } return who; }
// ---- Buying into theirs ----
export const DEAL = { part: .3, wait: 15, gap: 150 };
export function start(g) { g.stakes = []; g.deal = null; g.dealt = 0; }
const firm = (g, who) => g.firms?.[who - 2];
export function buyIn(g, yes) {
  const D = g.deal; if (!D) return 'The offer has gone'; if (yes) { if (D.price > g.cash) return 'Not enough cash'; pay(g, D.price, 'Partners'); firm(g, D.who).cash += D.price; g.stakes.push({ w: D.w, who: D.who, part: DEAL.part, paid: D.price, got: 0 }); } g.deal = null; return null;
}
export function day(g, r) {
  for (const w of g.wells) if (w.owner === 1 && w.partner && w.state === 'flowing') {
    const f = g.flow?.nodes['w' + w.id], F = firm(g, w.partner.who); if (F && F.state !== 'up') { if (F.state === 'gone') tell(g, 'info', `${w.name} is all yours`, 'You own the company that held the other share.', w.i); w.partner = null; continue; } if (!f) continue;
    const linked = g.pipes.some(p => p.from === 'w' + w.id), c = linked ? ((f.oil || 0) * g.price.oil * .82 + (f.gas || 0) * g.price.gas * .5) * w.partner.part : 0; if (c > 0) { pay(g, c, "Partners' share"); if (F) F.cash += c; w.partner.got += c; }
  }
  if (!g.stakes || !g.firms) return;
  for (const s of g.stakes) { const w = g.wells.find(w => w.id === s.w); if (!w || w.owner !== s.who || w.state === 'dry' || w.state === 'plugged') { s.over = true; continue; } if (w.state === 'flowing') { const c = (w.rate || 0) * g.price[w.comp.fluid] * .5 * s.part; earn(g, c, 'Partners'); firm(g, s.who).cash -= c; s.got += c; } }
  g.stakes = g.stakes.filter(s => !s.over);
  if (g.deal && g.day > g.deal.day + 2) g.deal = null;   // nobody answered
  if (!g.deal && g.day - g.dealt > DEAL.gap && g.wells.some(w => w.owner === 1 && w.state === 'flowing')) { const w = g.wells.find(w => w.owner > 1 && w.state === 'drilling' && w.days < 3 && firm(g, w.owner).state === 'up'); if (w && r() < .5) { g.dealt = g.day; g.deal = { w: w.id, i: w.i, who: w.owner, price: Math.round(wellBill(g, w.i) * theirs(DEAL.part)), day: g.day }; tell(g, 'info', `${nameOf(g, w.owner)} is looking for a partner`, 'It has started a well and wants to share the cost.', w.i); } }
}
// Ending the deal costs what the partner could expect from the well over the next two years.
export const buyOut = (g, w) => { const f = g.flow?.nodes['w' + w.id] || {}; return Math.max(5e3, ((f.oil || 0) * g.price.oil * .82 + (f.gas || 0) * g.price.gas * .5) * w.partner.part * 600); };
export function end(g, w) { if (!w?.partner) return 'This well has no partner'; const c = buyOut(g, w); if (c > g.cash) return 'Not enough cash'; pay(g, c, "Partners' share"); tell(g, 'info', `${w.name} is all yours`, `${RIVALS[w.partner.who - 2].name} has sold its share back to you.`, w.i); w.partner = null; return null; }
