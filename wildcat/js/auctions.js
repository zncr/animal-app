// Land auctions. A sale is announced some weeks ahead, then sold block by block. g.auction holds the lot.
// Rivals bid up to a private limit set when each block comes up; the page never shows it.
import { AUCTION, NB } from './data.js';
import { blockName, blockOf, biome } from './geology.js';
import { hash } from './rng.js';
import { pay, tell } from './money.js';
import { nameOf, firm, limit, landPrice, proven, centre, blocksOf, handOver, revive, START } from './rivals.js';
import { big } from './kit.js';
import { afterLot, spite } from './grudges.js';

export function start(g) { g.deeds = {}; g.auction = { next: AUCTION.first, lots: null, phase: null, asked: [], free: [], mute: false }; }
const A = g => g.auction;
export const inSale = (g, b) => !!A(g)?.lots?.some(l => l.b === b && !l.done);
// Why a block cannot simply be leased today, or null.
export function whyNotLease(g, b) {
  if (!A(g)) return null; if (inSale(g, b)) return `This block is up for auction${A(g).opens > g.day ? ` in ${A(g).opens - g.day} days` : ' now'}`;
  if (g.day < START || A(g).free.includes(b) || !proven(g).has(b)) return null;
  return 'This block touches a proven find, so it is sold by auction. You can ask for it to be put in the next one';
}
// Puts a block into the next sale at the player's request.
export function ask(g, b) {
  if (g.owner[b]) return 'Someone already holds this block'; if (inSale(g, b)) return 'It is already in the coming auction'; if (A(g).asked.includes(b)) return 'You have already asked for this one';
  if (A(g).asked.length >= AUCTION.asks) return `You can ask for ${AUCTION.asks} blocks at a time`; A(g).asked.push(b); return null;
}

const nice = v => { const m = Math.pow(10, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.round(v / m) * m; };
const wellsOn = (g, b) => g.wells.filter(w => w.state === 'flowing' && w.owner === g.owner[b] && blockOf(w.i) === b);
const wellWorth = (g, b) => wellsOn(g, b).reduce((a, w) => a + (w.rate || 0) * g.price[w.comp.fluid] * 330, 0);
function announce(g, r) {
  const a = A(g), near = proven(g), lots = [], add = b => { if (b != null && !lots.some(l => l.b === b)) { const w = wellWorth(g, b); lots.push({ b, floor: nice(Math.max(landPrice(g, b) * AUCTION.floor, w * .35)), wells: wellsOn(g, b).length, asked: a.asked.includes(b) }); } };
  g.firms.filter(f => f.state === 'broke').flatMap(f => blocksOf(g, f.who)).slice(0, 3).forEach(add); a.asked.filter(b => !g.owner[b]).forEach(add);
  const open = []; for (let b = 0; b < NB * NB; b++) if (!g.owner[b] && g.world.height[centre(b)] > (g.year < 1955 ? 0 : -110)) open.push(b);
  const by = open.filter(b => near.has(b)), home = [g.world.start, ...g.firms.filter(f => f.state === 'up').map(f => f.i)].map(blockOf);
  for (let n = 0; n < 2 && by.length; n++) add(r.pick(by));
  // The rest is chosen by where companies work, never by what is below, so a listing gives nothing away.
  for (let go = 0; lots.length < AUCTION.lots && go < 60; go++) { const b = r.pick(open), h = go % 2 ? r.pick(home) : home[0]; if (b != null && Math.hypot(b % NB - h % NB, (b / NB | 0) - (h / NB | 0)) < 6) add(b); }
  a.asked = []; a.free = []; if (!lots.length) { a.next = g.day + 60; return; }
  Object.assign(a, { lots, opens: g.day + AUCTION.notice, phase: null, at: 0 });
  tell(g, 'info', `Land auction in ${AUCTION.notice} days`, `Up for sale: ${lots.map(l => blockName(l.b) + (l.wells ? ' with working wells' : '')).join(', ')}. Scan them first if you want to know what they are worth.`, centre(lots[0].b));
}
export function day(g, r) {
  if (!A(g)) start(g); const a = A(g); if (g.day % 30 === 0) revive(g);
  if (!a.lots) { if (g.day >= a.next) announce(g, r); return; }
  if (g.day < a.opens) return;
  if (a.phase === null) { a.lots = a.lots.filter(l => !g.owner[l.b] || firm(g, g.owner[l.b])?.state === 'broke'); a.phase = 'list'; a.at = 0; if (a.mute || !a.lots.length) finish(g); }
  else finish(g);   // the clock moved on without an answer, so the sale goes ahead without you
}

// ---- The sale ----
export const step = p => nice(p * .14);
export const nextBid = l => l.leader ? l.price + step(l.price) : l.price;
export const lot = g => A(g)?.lots?.[A(g).at];
function open(g) {
  const l = lot(g), near = proven(g), w = wellWorth(g, l.b); l.price = l.floor; l.leader = 0; l.lim = {}; l.out = {}; l.you = true; l.turn = 0; l.log = [];
  for (const f of g.firms) if (f.state === 'up') { const m = limit(g, f.who, l.b, near) * (l.asked || l.tip ? spite(g, f.who) : 1) + Math.min(w * (.4 + .4 * hash(l.b, f.who, g.day)), f.cash * .4); if (m >= l.price) l.lim[f.who] = m; }
  l.came = Object.keys(l.lim).length; const go = pick(g, l, l.price); if (go) lead(l, go, l.price);
}
const lead = (l, who, p) => { l.leader = who; l.price = p; l.log.push([who, p]); };
// Who speaks next at this price. Seeded from the sale, so that a saved game plays out the same.
const pick = (g, l, p) => { const c = Object.keys(l.lim).map(Number).filter(w => w !== l.leader && !l.out[w] && l.lim[w] >= p); for (const w in l.lim) if (+w !== l.leader && !l.out[w] && l.lim[w] < p) l.out[w] = l.price; return c.length ? c[Math.floor(hash(l.b + g.day, l.turn++, g.seed) * c.length)] : 0; };
export function join(g) { if (A(g)?.phase !== 'list') return 'No auction is open'; A(g).phase = 'lot'; open(g); return null; }
// Your bid. A big jump makes nervous rivals think again.
export function bid(g, amount) {
  const l = lot(g); if (A(g)?.phase !== 'lot' || l.done) return 'No block is being sold'; if (l.leader === 1) return 'You already lead'; amount = Math.round(amount);
  if (amount < nextBid(l)) return `The next bid is ${big(nextBid(l))}`; if (amount > g.cash) return 'Not enough cash for that bid';
  if (amount > l.price * 1.35) for (const w in l.lim) if (!l.out[w] && amount > l.lim[w] * .75 && hash(l.turn, +w, g.day + g.seed) > .5) l.out[w] = l.price;
  lead(l, 1, amount); const who = pick(g, l, nextBid(l)); if (who) lead(l, who, nextBid(l)); else sold(g, l); return null;
}
// Stop bidding on this block. The rivals finish it among themselves.
export function drop(g) { const l = lot(g); if (A(g)?.phase !== 'lot' || l.done) return 'No block is being sold'; settle(g, l); return null; }
function settle(g, l) {
  l.you = false; const c = Object.keys(l.lim).map(Number).filter(w => !l.out[w]).sort((a, b) => l.lim[b] - l.lim[a]);
  if (c.length) { const second = c[1] ? l.lim[c[1]] : 0, p = Math.max(l.price, Math.min(l.lim[c[0]], nice(second * 1.05))); if (l.leader !== c[0] || p > l.price) lead(l, c[0], p); }
  sold(g, l);
}
function sold(g, l) {
  l.done = true; const who = l.leader, was = g.owner[l.b]; l.who = who; delete l.lim; if (g.more) afterLot(g, l);
  if (who) {
    if (who === 1) pay(g, l.price, 'Land'); else firm(g, who).cash -= l.price;
    g.owner[l.b] = who; g.deeds[l.b] = [g.day, Math.round(l.price)]; if (was) for (const w of g.wells) if (w.owner === was && blockOf(w.i) === l.b) handOver(g, w, who);
  } else if (!was) A(g).free.push(l.b);
}
export function next(g) { const a = A(g); if (a?.phase !== 'lot' || !lot(g).done) return 'This block is still being sold'; if (a.at + 1 >= a.lots.length) { finish(g, true); return null; } a.at++; open(g); return null; }
// Leaves the sale. Anything not sold yet goes ahead without you.
export function skip(g) { if (!A(g)?.phase || A(g).phase === 'done') return 'No auction is open'; finish(g); return null; }
export function finish(g, show = false) {
  const a = A(g); if (a.phase === 'done') return close(g);
  for (; a.at < a.lots.length; a.at++) { const l = lot(g); if (l.done) continue; if (!l.lim) open(g); settle(g, l); }
  const text = a.lots.map(l => `${blockName(l.b)}: ${l.who ? `${nameOf(g, l.who)}, ${big(l.price)}` : 'no bids'}`).join('. ');
  if (a.lots.length) tell(g, 'info', 'Auction results', `${text}.${a.free.length ? ' Blocks with no bids can be leased at the normal price until the next auction is announced.' : ''}`, centre(a.lots[0].b));
  a.last = { day: g.day, lots: a.lots.map(l => ({ b: l.b, who: l.who, price: l.price, came: l.came })) }; if (show) a.phase = 'done'; else close(g);
}
export function close(g) { const a = A(g), [lo, hi] = AUCTION.every; a.lots = null; a.phase = null; a.next = g.day + Math.round(lo + hash(g.day, 7, g.seed) * (hi - lo)); return null; }
export const regionOf = (g, b) => biome(g.world, centre(b));
