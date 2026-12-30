// Company values, share prices, takeovers both ways. Holdings are in per cent. What outsiders hold of your own
// company is g.you.out, what a rival holds is g.you.held[who]. g.raid is an attempt to buy you, or null.
import { SHARES, RAID, RIVALS, BUILDINGS, GOODS } from './data.js';
import { clamp } from './rng.js';
import { pay, earn, tell, lv, cost } from './money.js';
import { nameOf, firm, blocksOf, handOver, landPrice, dayRate } from './rivals.js';
import { claims, rebook } from './reserves.js';
import { profit } from './stats.js';
import { big } from './kit.js';

export function start(g) { g.you = { own: 100, out: 0, held: {}, mood: 1, price: 0, hist: [], quiet: 0 }; g.raid = null; for (const f of g.firms) f.price = priceNow(g, f.who); g.you.price = priceNow(g, 1); }

// ---- What a company is worth ----
const ground = (g, r) => r.oil * g.price.oil * .045 + r.gas * g.price.gas * .06;
export function parts(g, who) {   // the pieces, so the page can show where the value comes from
  const land = blocksOf(g, who).reduce((a, b) => a + landPrice(g, b), 0);
  if (who > 1) { const f = firm(g, who); return { cash: f.cash, debt: -f.debt, ground: ground(g, claims(g, who)), land, income: Math.max(0, f.inc * 365 * 2), sites: 0 }; }
  const b = g.book[1]; return { cash: g.cash, debt: -g.debt - g.nodes.reduce((a, n) => a + (n.loan?.left || 0), 0), ground: ground(g, { oil: b.oil.prov + b.oil.prob * .4, gas: b.gas.prov + b.gas.prob * .4 }), land, income: Math.max(0, profit(g) * 12 * 2), sites: g.nodes.reduce((a, n) => a + cost(g, BUILDINGS[n.key].cost) * .35 * (1 - (n.mate?.part || 0)), 0) };
}
export const worth = (g, who) => Math.max(6e4 * lv(g), Object.values(parts(g, who)).reduce((a, b) => a + b, 0));
const mood = (g, who) => who === 1 ? g.you : firm(g, who);
const priceNow = (g, who) => who > 1 && firm(g, who).state !== 'up' ? 0 : worth(g, who) * mood(g, who).mood / SHARES.count;
export const whole = (g, who) => priceNow(g, who) * SHARES.count;   // all the shares at today's price

// ---- Buying into rivals ----
// The more you hold, the more the next owner asks; selling a lot at once pushes the price down.
export const buyCost = (g, who, p) => { const f = firm(g, who); return whole(g, who) * p / 100 * (1 + .6 * (f.yours + p / 2) / 100) * (1 + SHARES.fee); };
export const sellValue = (g, who, p) => whole(g, who) * p / 100 * (1 - .4 * p / 100) * (1 - SHARES.fee);
export function buyShares(g, who, p) {
  const f = firm(g, who); if (!f || f.state !== 'up') return 'Its shares are not on sale'; if (!(p > 0)) return 'Choose how much to buy'; p = Math.min(p, 100 - f.yours); const c = buyCost(g, who, p); if (c > g.cash) return 'Not enough cash';
  pay(g, c, 'Shares'); f.yours += p; f.mood = Math.min(2, f.mood * (1 + .3 * p / 100)); f.price = priceNow(g, who); if (f.yours > 50) takeOver(g, who); return null;
}
export function sellShares(g, who, p) {
  const f = firm(g, who); if (!f || !(f.yours > 0)) return 'You hold none of its shares'; if (!(p > 0)) return 'Choose how much to sell'; p = Math.min(p, f.yours); earn(g, sellValue(g, who, p), 'Shares'); f.yours = f.yours - p < .01 ? 0 : f.yours - p; f.mood *= 1 - .3 * p / 100; f.price = priceNow(g, who); return null;
}
// More than half: its land, wells, office and debts become yours. Its cash goes to buy out the other owners first.
export function takeOver(g, who) {
  const f = firm(g, who), n = nameOf(g, who), rest = whole(g, who) * (100 - f.yours) / 100, left = Math.max(0, f.cash - rest), wells = g.wells.filter(w => w.owner === who), flowing = wells.filter(w => w.state === 'flowing').length, land = blocksOf(g, who);
  for (const w of wells) handOver(g, w, 1); for (const b of land) g.owner[b] = 1; if (left > 0) earn(g, left, 'Takeovers'); g.debt += f.debt;
  if (!g.wells.some(w => w.i === f.i) && !g.nodes.some(o => o.i === f.i)) g.nodes.push({ id: g.next++, key: 'office', i: f.i });
  const debt = f.debt; Object.assign(f, { state: 'gone', cash: 0, debt: 0, inc: 0, yours: 0, price: 0, day: g.day }); rebook(g);
  if (g.raid?.who === who) g.raid = null; if (g.you.held[who]) { g.you.out += g.you.held[who]; delete g.you.held[who]; }
  tell(g, 'good', `You have taken over ${n}`, `${land.length} ${land.length === 1 ? 'block' : 'blocks'}, ${flowing} working ${flowing === 1 ? 'well' : 'wells'} and its office are yours${debt > 1 ? `, and so is its debt of ${big(debt)}` : ''}. Its wells have no pipes. They go on selling to the old buyer for ${Math.round(SHARES.cut * 100)}% of the market price until you lay a pipe from them.`, f.i);
}
// Taken-over wells with no pipe yet. The old buyer sends its own trucks and keeps a share of the price.
function oldWells(g) {
  let sum = 0; for (const w of g.wells) if (w.old) {
    if (w.owner !== 1 || w.state !== 'flowing') { delete w.old; continue; } if (g.pipes.some(p => p.from === 'w' + w.id)) { delete w.old; continue; } if (!w.open) continue;
    const t = g.world.traps[w.comp.trap]; if ((g.day + w.id) % 10 === 0) w.rate = dayRate(g, w); const q = w.rate, v = q * g.price[t.type] * SHARES.cut;
    g.traps[t.id] = (g.traps[t.id] || 0) + q; w.comp.cum += q; w.comp.age++; earn(g, v, GOODS[t.type].name); sum += v;
    if (g.flow) { g.flow.sold[t.type] = (g.flow.sold[t.type] || 0) + q; g.flow.nodes['w' + w.id] = { oil: t.type === 'oil' ? q : 0, gas: t.type === 'gas' ? q : 0, water: 0, note: `Selling through its old buyer at ${Math.round(SHARES.cut * 100)}% of the market price until you lay a pipe`, potential: null }; }
  }
  if (sum && g.earned.length) g.earned[g.earned.length - 1] += sum;
}

// ---- Your own shares ----
// Investors pay well under the full price for a young company, and trust it a little more each year.
export const trust = g => clamp(.4 + .11 * g.day / 365, .4, .92);
export const floatValue = (g, p) => whole(g, 1) * p / 100 * trust(g);
export function float(g, p) {
  const y = g.you; if (!(p > 0)) return 'Choose how much to sell'; if (y.own - p < 20) return 'You must keep at least 20% yourself'; if (g.raid) return 'Nobody will buy new shares while a takeover is under way';
  const v = floatValue(g, p); g.cash += v; y.own -= p; y.out += p; y.mood *= 1 - .2 * p / 100; y.price = priceNow(g, 1); g.month.in['Shares sold'] = (g.month.in['Shares sold'] || 0) + v; return null;
}
const heldBy = g => Object.values(g.you.held).reduce((a, b) => a + b, 0);
// From the public first, then from rivals, who ask 30% more.
export const backCost = (g, p) => { const a = Math.min(p, g.you.out), b = Math.min(p - a, heldBy(g)); return whole(g, 1) / 100 * (a * 1.05 + b * 1.3); };
export function buyBack(g, p) {
  const y = g.you; if (y.own > 99.99) return 'You already hold every share'; if (!(p > 0)) return 'Choose how much to buy'; p = Math.min(p, y.out + heldBy(g)); const c = backCost(g, p); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Shares');
  let left = p; const a = Math.min(left, y.out); y.out -= a; left -= a; for (const w of Object.keys(y.held).sort((a, b) => (+b === g.raid?.who) - (+a === g.raid?.who))) { const b = Math.min(left, y.held[w]); y.held[w] -= b; left -= b; if (y.held[w] < .01) delete y.held[w]; }
  y.own += p; if (y.own > 99.99) { y.own = 100; y.out = 0; y.held = {}; } if (y.out < .01) y.out = 0; y.price = priceNow(g, 1); check(g); return null;
}

// ---- A rival tries to buy you ----
// By shares: outsiders hold over half, and it buys them up. By debt: you are worth little beside what you owe, and it buys your loan from the bank.
const byShares = (g, who) => g.you.out + (g.you.held[who] || 0) > 50;
const byDebt = (g, k = 1) => g.debt > 1e4 * lv(g) && worth(g, 1) < g.debt * RAID[g.harsh || 'fair'].debt * k;
const temper = f => Math.max(.1, RIVALS[f.who - 2].hostile - (f.feel || 0) / 120);   // a grudge makes any of them likelier to try
function raidDay(g, r) {
  const R = RAID[g.harsh] || RAID.fair, y = g.you, q = g.raid;
  if (!q) {
    if (g.day % 7 || g.day < 365 || g.day < y.quiet) return; const up = g.firms.filter(f => f.state === 'up' && f.cash + Math.max(0, f.inc) * 730 > worth(g, 1) * .3)   // it needs the means: cash, or income a bank would lend against
     .filter(f => !(f.calm > g.day)).sort((a, b) => temper(b) * b.cash - temper(a) * a.cash), who = up[0]?.who; if (!who) return;
    const how = byShares(g, who) ? 'shares' : byDebt(g) ? 'debt' : null; if (!how || r() > R.chance * (.5 + temper(up[0]))) return;
    g.raid = { who, how, from: g.day, ends: g.day + R.notice, got: how === 'shares' ? y.held[who] || 0 : 0, ask: 'first' };
    tell(g, 'bad', `${nameOf(g, who)} wants to take over your company`, how === 'shares' ? `More than half of your shares are in other hands, and it has begun to buy them. If it gets over 50% before you stop it, the company is lost. You have about ${R.notice} days.` : `Your company is worth little beside what it owes, so it is buying your loan from the bank. When it holds all of it, it can take the company. You have about ${R.notice} days.`); return;
  }
  if (firm(g, q.who).state !== 'up' || !(q.how === 'shares' ? byShares(g, q.who) : byDebt(g, 1.4))) return end(g);
  const left = Math.max(1, q.ends - g.day);
  if (q.how === 'shares') { const b = Math.min(y.out, Math.max(0, 50.5 - (y.held[q.who] || 0)) / left); y.out -= b; q.got = y.held[q.who] = (y.held[q.who] || 0) + b; }
  else q.got = Math.min(100, q.got + (100 - q.got) / left);
  if (g.day === q.ends - 20) { q.ask = 'last'; tell(g, 'bad', `${nameOf(g, q.who)} is 20 days from taking your company`, 'Buy back shares, pay off debt or take its offer now.'); }
  if (g.day >= q.ends && q.got > 50) { g.over = true; tell(g, 'bad', `${nameOf(g, q.who)} has taken over your company`, `${g.name} lasted ${Math.round(g.day / 365 * 10) / 10} years. ${q.how === 'shares' ? 'It held more than half of the shares.' : 'It held all of your debt.'}`); }
}
function end(g) { const q = g.raid; g.raid = null; g.you.quiet = g.day + 365; tell(g, 'good', `${nameOf(g, q.who)} has given up on buying you`, 'You are out of its reach for now. It will not try again for at least a year.'); }
// After the player has acted: stop the raid at once if its reason is gone.
export function check(g) { const q = g.raid; if (q && !(q.how === 'shares' ? byShares(g, q.who) : byDebt(g, 1.4))) end(g); return null; }
// Two ways to settle: let the raider have a stake for cash, or sell it everything and retire.
export const stakeOffer = g => ({ p: Math.min(25, g.you.own - 20), cash: Math.max(whole(g, 1) * .85 * Math.min(25, g.you.own - 20) / 100, lv(g) * 2e5) });
export const sellOffer = g => whole(g, 1) * 1.1 * g.you.own / 100;
export function takeStake(g) {
  const q = g.raid; if (!q) return 'There is no offer'; const o = stakeOffer(g); if (o.p < 1) return 'You hold too little to sell any more'; const f = firm(g, q.who); g.cash += o.cash; f.cash -= o.cash; g.month.in['Shares sold'] = (g.month.in['Shares sold'] || 0) + o.cash;
  g.you.own -= o.p; g.you.held[q.who] = (g.you.held[q.who] || 0) + o.p; g.raid = null; g.you.quiet = g.day + 730; tell(g, 'info', `${nameOf(g, q.who)} takes a stake in your company`, `It paid ${big(o.cash)} for ${Math.round(o.p)}% and promises to leave you alone for two years. It shares in your profits from now on.`); return null;
}
export function sellUp(g) { const q = g.raid; if (!q) return 'There is no offer'; const v = sellOffer(g); g.over = true; g.sold = v; tell(g, 'info', `You sold the company to ${nameOf(g, q.who)}`, `You walk away with ${big(v)} for your share after ${Math.round(g.day / 365 * 10) / 10} years.`); return null; }
export function seen(g) { if (g.raid) g.raid.ask = null; return null; }

export function day(g, r) {
  if (!g.you) start(g); oldWells(g); if (g.over) return;
  for (const w in g.you.held) if (firm(g, +w).state !== 'up') { g.you.out += g.you.held[w]; g.you.held = Object.fromEntries(Object.entries(g.you.held).filter(e => e[0] !== w)); }
  if (g.day % 7 === 0) for (const who of [1, ...g.firms.map(f => f.who)]) {
    const f = mood(g, who); if (who > 1 && f.state !== 'up') continue; f.mood = clamp(1 + (f.mood - 1) * .985 + r.norm() * .018, .4, 2); f.price = priceNow(g, who); f.hist.push(+f.price.toPrecision(4)); if (f.hist.length > 156) f.hist.shift();
  }
  // Outside owners get their part of three tenths of last month's profit.
  if (g.day % 30 === 15 && g.you.own < 99.99) { const p = Math.max(0, profit(g, 1)) * .3 * (100 - g.you.own) / 100; if (p > 0) { pay(g, p, 'Dividends paid'); for (const w in g.you.held) { const f = firm(g, +w); if (f?.state === 'up') f.cash += p * g.you.held[w] / (100 - g.you.own); } } }
  raidDay(g, r);
}
