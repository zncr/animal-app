// What the other companies think of you. They remember being outbid, follow you about, offer deals, and take revenge.
// f.feel runs from -100 (hates you) to 100. f.mem holds the last few reasons. g.offer is a deal waiting for an answer.
import { NB, RIVALS } from './data.js';
import { blockOf, blockName } from './geology.js';
import { clamp, own } from './rng.js';
import { cost, pay, earn, tell, lv } from './money.js';
import { firm, nameOf, blocksOf, landPrice, centre, dayRate, proven, START } from './rivals.js';
import { inSale } from './auctions.js';
import { whole } from './shares.js';

const money = c => '$' + Math.round(c).toLocaleString('en-GB'), up = g => (g.firms || []).filter(f => f.state === 'up');
export function feel(g, who, by, why) { const f = g.firms && firm(g, who); if (!f) return; f.feel = clamp((f.feel || 0) + by, -100, 100); if (why) { (f.mem ||= []).unshift({ day: g.day, why, by }); if (f.mem.length > 5) f.mem.pop(); } }
export const word = v => v < -55 ? 'Hates you' : v < -25 ? 'Holds a grudge' : v < -8 ? 'Annoyed' : v < 12 ? 'Neutral' : v < 40 ? 'Friendly' : 'A good friend';
// An angry rival overpays to spite you. Used for blocks you are near or have asked for.
export const spite = (g, who) => 1 + clamp(-(firm(g, who).feel || 0) - 20, 0, 80) / 220;
// After a block is sold: whoever fought you for it remembers.
export function afterLot(g, l) {
  const you = l.log?.some(([w]) => w === 1), by = new Set((l.log || []).map(([w]) => w).filter(w => w > 1)); if (!you) return;
  if (l.who === 1) { let last = null; for (const [w] of l.log) if (w > 1) last = w; if (last) feel(g, last, -14, `You outbid it for block ${blockName(l.b)}`); for (const w of by) if (w !== last) feel(g, w, -4); } else if (l.who > 1) feel(g, l.who, 4, `It beat you to block ${blockName(l.b)}`);
}

// ---- Deals ----
const free = (g, b) => !g.wells.some(w => w.owner === 1 && w.state !== 'plugged' && blockOf(w.i) === b) && !g.nodes.some(n => blockOf(n.i) === b);
function makeOffer(g, r) {
  const L = up(g), f = r.pick(L); if (!f) return null; const v = f.feel || 0, who = f.who, kinds = [];
  if (v < -30) kinds.push(['truce', { price: Math.round(cost(g, 2500 * -v + 60e3)) }]);
  const well = g.wells.filter(w => w.owner === 1 && w.state === 'flowing' && !w.gift && !w.old && w.comp?.trap != null && w.comp.fluid !== 'brine' && g.owner[blockOf(w.i)] === 1 && !g.wells.some(o => o !== w && o.owner === 1 && blockOf(o.i) === blockOf(w.i) && o.state !== 'plugged') && !g.nodes.some(n => !n.on && blockOf(n.i) === blockOf(w.i))).map(w => ({ w, d: dayRate(g, w) * g.price[w.comp.fluid] })).filter(o => o.d > 900 * lv(g)).sort((a, b) => a.d - b.d)[0];
  if (well && v > -30) { const p = Math.min(f.cash * .5, well.d * 520); if (p > well.d * 300) kinds.push(['well', { w: well.w.id, price: Math.round(p) }]); }
  const mine = blocksOf(g, 1).filter(b => free(g, b) && !inSale(g, b)); if (mine.length > 1 && v > -45) { const b = r.pick(mine), p = landPrice(g, b) * r.in(1.6, 2.6); if (p < f.cash * .4) kinds.push(['land', { b, price: Math.round(p) }]); }
  const show = g.owner.map((o, b) => o === 0 ? b : -1).filter(b => b >= 0 && !g.surveys.some(s => s.key === 's3d' && blockOf(s.i) === b) && g.wells.some(w => w.state === 'flowing' && Math.abs(blockOf(w.i) % NB - b % NB) < 4 && Math.abs((blockOf(w.i) / NB | 0) - (b / NB | 0)) < 4) && g.world.height[centre(b)] > 0);
  if (g.year >= 1985 && v > -10 && show.length) kinds.push(['scan', { b: r.pick(show), price: Math.round(cost(g, 620e3)) }]);
  if (g.day > 1500 && g.you && g.you.own > 60 && f.cash > whole(g, 1) * .7 && whole(g, 1) > 6e6 * lv(g) && r() < .25) kinds.push(['whole', { price: Math.round(whole(g, 1) * 1.3 * g.you.own / 100) }]);
  if (!kinds.length) return null; const [kind, o] = kinds.find(k => k[0] === 'truce' && r() < .6) || r.pick(kinds); return { who, kind, ...o, ends: g.day + 5 };
}
export function answer(g, yes) {
  const o = g.offer; if (!o) return 'The offer has gone'; const f = firm(g, o.who), n = nameOf(g, o.who); if (!yes) { g.offer = null; if (o.kind === 'truce') feel(g, o.who, -8, 'You turned down its peace offer'); return null; } if (f.state !== 'up') { g.offer = null; return 'It is no longer in business'; }
  if (o.kind === 'truce') { if (o.price > g.cash) return 'Not enough cash'; pay(g, o.price, 'Deals'); f.cash += o.price; f.feel = 10; (f.mem ||= []).unshift({ day: g.day, why: 'You made peace', by: 30 }); f.calm = g.day + 730; }
  if (o.kind === 'scan') { if (o.price > g.cash) return 'Not enough cash'; pay(g, o.price, 'Deals'); f.cash += o.price; g.surveys.push({ id: g.next++, key: 's3d', i: centre(o.b), dir: 'x', starts: g.day, ends: g.day }); tell(g, 'good', `${n} sent its scan of block ${blockName(o.b)}`, 'The picture is on your map now.', centre(o.b)); feel(g, o.who, 6, 'You bought its scan'); }
  if (o.kind === 'land') { if (g.owner[o.b] !== 1 || !free(g, o.b)) { g.offer = null; return 'You are using that block now'; } earn(g, o.price, 'Deals'); f.cash -= o.price; g.owner[o.b] = o.who; g.deeds[o.b] = [g.day, o.price]; feel(g, o.who, 8, `You sold it block ${blockName(o.b)}`); }
  if (o.kind === 'well') {
    const w = g.wells.find(w => w.id === o.w); if (!w || w.owner !== 1 || w.state !== 'flowing') { g.offer = null; return 'That well is no longer working'; } const b = blockOf(w.i); earn(g, o.price, 'Deals'); f.cash -= o.price;
    g.pipes = g.pipes.filter(p => p.from !== 'w' + w.id); g.nodes = g.nodes.filter(n => n.on !== w.id); const was = w.name; w.owner = o.who; w.name = n; w.partner = null; w.rate = dayRate(g, w); w.ready = g.day; g.owner[b] = o.who; g.deeds[b] = [g.day, o.price]; tell(g, 'info', `${n} bought ${was}`, `It paid ${money(o.price)} and works the well from today.`, w.i); feel(g, o.who, 10, `You sold it ${was}`);
  }
  if (o.kind === 'whole') { g.over = true; g.sold = o.price; tell(g, 'good', `You sold the company to ${n}`, `You walk away with ${money(o.price)}, well over what it was worth, after ${Math.round(g.day / 36.5) / 10} years.`); }
  g.offer = null; return null;
}

export function day(g) {
  const r = own(g, 302);
  if (!g.firms || !g.more || g.over) return; const L = up(g);
  for (const f of L) if (f.feel) f.feel *= .9985;
  if (g.day < START) return;
  // Copying: somebody watches where your trucks go.
  for (const s of g.surveys) if (s.ends === g.day && ['s2d', 's3d'].includes(s.key) && !g.eyes) { const f = r.pick(L), b = blockOf(s.i); if (f && r() < (RIVALS[f.who - 2].name.startsWith('Caddo') ? .7 : .25 - (f.feel || 0) / 300) && !g.owner[b] && !inSale(g, b) && !proven(g).has(b) && f.cash > landPrice(g, b) * 3) { g.eyes = { who: f.who, b, day: g.day + r.int(18, 30) }; tell(g, 'rival', `${nameOf(g, f.who)} is following your scan crews`, `It has asked who owns block ${blockName(b)}. If you like that block, lease it in the next two weeks or so.`, s.i); } }
  if (g.eyes && g.day >= g.eyes.day) { const { who, b } = g.eyes, f = firm(g, who); g.eyes = null; if (!g.owner[b] && !inSale(g, b) && f.state === 'up' && f.cash > landPrice(g, b)) { f.cash -= landPrice(g, b); g.owner[b] = who; g.deeds[b] = [g.day, Math.round(landPrice(g, b))]; tell(g, 'rival', `${nameOf(g, who)} leased block ${blockName(b)}`, 'It is the block you scanned. They copied you.', centre(b)); } }
  // Revenge, never without a reason that you can read.
  const foe = L.filter(f => (f.feel || 0) < -40 && !(f.calm > g.day)).sort((a, b) => a.feel - b.feel)[0];
  if (foe && g.day - (g.spat ?? 0) > 200 && r() < 1 / 90) {
    g.spat = g.day; const n = nameOf(g, foe.who), why = foe.mem?.find(m => m.by < 0)?.why || 'It has had enough of you', wells = g.wells.filter(w => w.owner === 1 && w.state === 'flowing' && !(g.effects || []).some(e => e.kind === 'shut' && e.ids.includes('w' + w.id)));
    if (wells.length && r() < .6) { const w = r.pick(wells), d = r.int(4, 9); g.effects.push({ id: g.next++, kind: 'shut', ids: ['w' + w.id], from: g.day, ends: g.day + d, name: 'Inspection', i: w.i }); tell(g, 'bad', `${n} called the inspectors on you`, `${why}. ${w.name} stands still for ${d} days while they look for faults. They found none.`, w.i); }
    else { g.trust = Math.max(-5, (g.trust || 0) - 1); tell(g, 'bad', `${n} is talking you down`, `${why}. It has told the cities that you cannot be relied on, and they trust you a little less.`); } feel(g, foe.who, 12);
  }
  if (g.offer && g.day > g.offer.ends) g.offer = null;
  g.dealAt ??= g.day + r.int(90, 200); if (!g.offer && g.day >= g.dealAt && !g.deal && !g.raid && !g.auction?.phase) { g.dealAt = g.day + r.int(150, 320); g.offer = makeOffer(g, r); if (g.offer) tell(g, 'info', `${nameOf(g, g.offer.who)} has an offer for you`, 'Its people are waiting in your office.'); }
}
