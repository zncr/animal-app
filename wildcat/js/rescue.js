// A second chance. Two dry holes in a row happen to good companies, so luck alone should not end the game.
// Neighbours pay for what a dry hole told them, and once or twice a backer will save the company for a share of it.
// g.rescue = { used, offer: { p: share in percent, cash }, next }
import { cost, earn, tell, credit } from './money.js';
import { big } from './kit.js';

export const HELP = { gentle: { dry: .3, saves: 3, days: 90 }, fair: { dry: .2, saves: 2, days: 60 }, brutal: { dry: 0, saves: 0, days: 30 } };
export const rules = g => HELP[g.harsh] || HELP.fair;
export function start(g) { g.rescue = { used: 0, offer: null, next: 0 }; }
// Paid once, when a hole that found nothing is closed.
export function dryMoney(g, w) {
  if (g.lesson || w.comp || !w.reached || !(w.spent > 0) || w.found?.some(f => f.pay > 4 && f.fluid !== 'water')) return 0; if (g.backers > 0) { g.backers--; const v = w.spent * .75; earn(g, v, 'Backers'); tell(g, 'info', `Your backers paid ${big(v)}`, `They promised to stand by you at the start, and covered three quarters of ${w.name}. ${g.backers ? 'They will do it once more.' : 'From now on dry holes are yours to pay.'}`, w.i); return v; }
  const v = w.spent * rules(g).dry; if (v < 1) return 0;
  earn(g, v, 'Dry hole money'); tell(g, 'info', `${big(v)} for what ${w.name} told us`, 'The hole was dry, but the companies next door paid part of its cost to see the rock samples. It saves them drilling here too.', w.i); return v;
}
const hole = g => cost(g, 2.4e6), mine = g => g.wells.filter(w => w.owner === 1);
// Stuck: no money for another hole, nothing coming in, and nothing under way that could change that.
const working = g => mine(g).some(w => !w.gift && ['drilling', 'decide', 'flowing'].includes(w.state)) || g.nodes.some(n => ['mine', 'wind', 'solar', 'refine'].includes(n.key));
export const stuck = g => g.cash + credit(g) < hole(g) * .55 && !working(g);
export function day(g) {
  if (!g.lesson && g.day > 20 && g.day % 10 === 0 && g.cash < hole(g) * .55 && !working(g) && credit(g) > hole(g) * .3 && g.day - (g.rescue?.told ?? -999) > 365) { (g.rescue ||= { used: 0, offer: null, next: 0 }).told = g.day; tell(g, 'info', 'The bank would lend you more', `You can borrow up to ${big(credit(g))} today, enough to try again. Open Company and tap Money. You could also sell part of your company, or share the cost of the next well with a partner.`); }
  const R = g.rescue ||= { used: 0, offer: null, next: 0 }, H = rules(g); if (R.offer || g.lesson || g.raid || R.used >= H.saves || g.day < R.next || g.you.own < 55) return;
  if (g.low === 5 || g.day > 20 && g.day % 10 === 0 && stuck(g)) R.offer = { p: R.used ? 25 : 20, cash: Math.round(Math.max(0, -g.cash) + hole(g) * 1.15) };
}
export function accept(g) { const o = g.rescue?.offer, y = g.you; if (!o) return 'The offer has gone'; g.cash += o.cash; g.month.in['Shares sold'] = (g.month.in['Shares sold'] || 0) + o.cash; y.own -= o.p; y.out += o.p; g.rescue.used++; g.rescue.offer = null; g.rescue.next = g.day + 50; tell(g, 'good', 'A backer has saved the company', `They paid ${big(o.cash)} for ${o.p}% of it. You can buy the shares back later on the Companies page.`); return null; }
export function refuse(g) { if (!g.rescue?.offer) return null; g.rescue.offer = null; g.rescue.next = g.day + 20; return null; }
