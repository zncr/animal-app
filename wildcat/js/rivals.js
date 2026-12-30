// Other companies. They see the ground about as badly as you do, take leases, drill, sell what they find at the
// market price, borrow, pay their owners, and can go broke. Each is a plain object in g.firms.
import { N, NB, BLOCK, CELL, RIVALS, LAYERS, REGIONS, LEASE } from './data.js';
import { at, X, Y, RES, payAt, blockOf, blockName, biome, slopeAt } from './geology.js';
import { hash } from './rng.js';
import { tell, lv, earn } from './money.js';
import { fmt } from './drill.js';
import { drained } from './flow.js';
import { pull } from './opening.js';
import { siteAt, schedule, expected } from './engineer.js';

export const START = 150;     // no rival does anything before this day, so a new company can find its feet
const LAND = 6, MOST = 13, HOLES = 8;    // blocks a rival leases quietly, the most it will hold with auctions, and its working wells
export const centre = b => at((b % NB) * BLOCK + 4, ((b / NB) | 0) * BLOCK + 4);
export const spots = b => { const a = []; for (let y = 1; y < BLOCK; y += 2) for (let x = 1; x < BLOCK; x += 2) a.push(at((b % NB) * BLOCK + x, ((b / NB) | 0) * BLOCK + y)); return a; };
export const nameOf = (g, who) => who === 1 ? g.name : who ? RIVALS[who - 2].name : 'Nobody';
export const firm = (g, who) => g.firms[who - 2];
export const blocksOf = (g, who) => { const a = []; g.owner.forEach((o, b) => { if (o === who) a.push(b); }); return a; };
export const touching = (a, b) => Math.abs(a % NB - b % NB) < 2 && Math.abs((a / NB | 0) - (b / NB | 0)) < 2;
// Blocks touching a working well, anyone's. These are the ones sold only at auction.
export const proven = g => { const s = new Set(); for (const w of g.wells) if (w.state === 'flowing' && w.comp?.trap != null) { const b = blockOf(w.i); for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { const x = b % NB + dx, y = (b / NB | 0) + dy; if (x >= 0 && y >= 0 && x < NB && y < NB) s.add(y * NB + x); } } return s; };
const say = (g, title, text, i) => tell(g, 'rival', title, text, i);

export function start(g) {
  const w = g.world, L = lv(g), regions = Object.keys(REGIONS), taken = new Set([w.start]);
  g.firms = RIVALS.map((R, n) => {
    const home = R.home || g.region, s = w.starts[regions.indexOf(home)]; let i = s, best = 1e9;
    for (let dx = -9; dx < 10; dx++) for (let dy = -9; dy < 10; dy++) { const x = X(s) + dx, y = Y(s) + dy, c = at(x, y), d = Math.hypot(dx, dy); if (x < 2 || y < 2 || x > N - 3 || y > N - 3 || d < 4 || w.height[c] < 4 || slopeAt(w, c) > .15 || taken.has(c) || w.buyers.some(b => Math.hypot(X(b.i) - x, Y(b.i) - y) < 3)) continue; const v = d + hash(x, y, g.seed + n) * 6; if (v < best) { best = v; i = c; } }
    taken.add(i); return { who: n + 2, home, i, state: 'up', cash: Math.round(R.cash * L), debt: 0, inc: 0, low: 0, puff: R.puff, mood: 1, price: 0, hist: [], yours: 0, div: 0 };
  });
}

// ---- What a rival thinks of a block ----
// Good rock under each block, once for each world. Rivals never see this bare, only through fog.
const cache = new WeakMap();
function rock(g) {
  let c = cache.get(g.world); if (c) return c; const w = g.world;
  c = { first: new Float32Array(NB * NB), all: new Float32Array(NB * NB) };
  for (let b = 0; b < NB * NB; b++) for (const k of RES) { const v = spots(b).reduce((a, i) => a + Math.min(20, payAt(w, k, i)), 0) / 40; if (k === RES[0]) c.first[b] = v; c.all[b] += v; }
  cache.set(w, c); return c;
}
const far = (f, i) => Math.hypot(X(f.i) - X(i), Y(f.i) - Y(i)) * CELL / 1000;
// How much a rival likes a block: the truth behind a lot of fog, better next to a well that works. About 0 to 10.
export function look(g, b, who, near = proven(g)) {
  const w = g.world, R = RIVALS[who - 2], f = firm(g, who), c = centre(b); if (w.height[c] < (g.year < 1955 ? 0 : -110)) return -1;
  const s = Math.min(6, (g.year < 1925 ? rock(g).first : rock(g).all)[b]) * R.skill + hash(b, who, g.seed) * 5 + (near.has(b) ? 2.5 : 0);
  return s - Math.min(5, far(f, c) / 3.5) - (w.height[c] < 0 ? 1.5 : 0);
}
export const landPrice = (g, b) => LEASE.cost * lv(g) * REGIONS[biome(g.world, centre(b))].cost * (g.world.height[centre(b)] < 0 ? LEASE.sea : 1);
// The most a rival would pay for a block at auction, from its own foggy guess and its cash.
export function limit(g, who, b, near = proven(g)) {
  const f = firm(g, who), R = RIVALS[who - 2]; if (f.state !== 'up' || blocksOf(g, who).length >= MOST) return 0;
  const s = look(g, b, who, near) + pull(g, who, b); if (s < 1.2) return 0;
  return Math.min(landPrice(g, b) * .42 * Math.pow(s, 1.55) * (.55 + R.nerve) * (1.15 - blocksOf(g, who).length / MOST) * Math.pow(g.price.oil / (70 * lv(g)), .7), f.cash * (.2 + .3 * R.nerve));
}
export const wellBill = (g, i) => (g.world.height[i] < 0 ? 9e6 : 2.1e6) * REGIONS[biome(g.world, i)].cost * lv(g);

// ---- Wells ----
const working = (g, who) => g.wells.filter(w => w.owner === who && (w.state === 'flowing' || w.state === 'drilling')).length;
// The rock decides what a rival's well gives, as it does for yours.
export const dayRate = (g, w) => { const t = g.world.traps[w.comp.trap], rock = Math.min(1.8, Math.max(.4, Math.sqrt(t.perm * payAt(g.world, w.comp.k, w.i) / (t.type === 'oil' ? 4000 : 1500)))); return (t.type === 'oil' ? 340 : 2600) * rock * (1 - drained(g, w)); };
// A rival hole reaches the bottom. It opens the first good layer it meets.
export function land(g, w) {
  const W = g.world, k = RES.filter(k => g.year > 1925 || k === RES[0]).find(k => payAt(W, k, w.i) > 3), h = W.height[w.i], b = blockName(blockOf(w.i)), f = firm(g, w.owner); w.reached = (k ?? RES[RES.length - 1]) + 1; w.end = g.day;
  if (k === undefined) { w.state = 'dry'; f.mood *= .96; say(g, `${w.name} drilled a dry hole in ${b}`, 'Nothing but salty water. That tells you about the ground next to it too.', w.i); }
  else { const t = W.traps[W.trapAt[k][w.i]]; w.state = 'flowing'; w.comp = { k, trap: t.id, fluid: t.type, cum: 0 }; w.rate = 0; w.ready = g.day + JOIN; f.mood *= 1.06; say(g, `${w.name} struck ${t.type} in ${b}`, `They hit it in the ${LAYERS[k].name} at ${fmt(W.tops[k][w.i] + h)} m. If the same fold runs under your land, they are now draining it too.`, w.i); }
}
const JOIN = 40;   // days to lay pipes and set up tanks before a rival can sell from a new well
// The same road, pad, rig and rock your own crews face.
export function rigDays(g, i, r) { const k = g.year > 1925 ? RES[r.int(0, RES.length - 1)] : RES[0], deep = Math.max(200, g.world.tops[k][i] + g.world.height[i]), p = { i, rig: g.year > 1916 ? 'rotary' : 'cable', mud: 'mid', casing: 'basic' }; return Math.round(schedule(g, p, expected(g, i, k, deep), deep).days * r.in(.9, 1.25)); }
function drillOne(g, f, r) {
  const free = blocksOf(g, f.who).filter(b => !g.wells.some(w => w.owner === f.who && blockOf(w.i) === b && (w.state !== 'flowing' || w.comp.cum < 6e4 || g.wells.filter(o => o.owner === f.who && blockOf(o.i) === b).length > 1))); if (!free.length) return;
  const W = g.world, b = r.pick(free), i = spots(b).filter(i => !g.wells.some(o => Math.hypot(X(o.i) - X(i), Y(o.i) - Y(i)) < 4)).map(i => [RES.reduce((a, k) => a + payAt(W, k, i), 0) * RIVALS[f.who - 2].skill + r() * 14, i]).sort((a, b) => b[0] - a[0])[0]?.[1]; if (i == null) return;
  const c = wellBill(g, i), can = Math.max(0, f.inc * 365 * 1.5 - f.debt) * RIVALS[f.who - 2].nerve; if (c > f.cash * .8 + can) return;
  if (c > f.cash * .8) { const need = Math.min(can, c - f.cash * .8); f.debt += need; f.cash += need; }
  f.cash -= c; g.wells.push({ id: g.next++, owner: f.who, i, state: 'drilling', days: 0, need: rigDays(g, i, r), reached: 0, name: nameOf(g, f.who), comp: null, open: true, side: 0 });
}
function lease(g, f, r) {   // now and then a quiet signing, away from proven land
  if (blocksOf(g, f.who).length >= LAND) return; const near = proven(g), held = new Set(g.auction.lots?.map(l => l.b)); let best = null, top = 2.2;
  for (let b = 0; b < NB * NB; b++) if (!g.owner[b] && !near.has(b) && !held.has(b)) { const s = look(g, b, f.who, near); if (s > top) { top = s; best = b; } }
  if (best == null || landPrice(g, best) > f.cash * .4) return; f.cash -= landPrice(g, best); g.owner[best] = f.who; g.deeds[best] = [g.day, Math.round(landPrice(g, best))];
  say(g, `${nameOf(g, f.who)} leased block ${blockName(best)}`, 'They may know something, or they may be guessing.', centre(best));
}
// Gives up land once it has been tried and has nothing working on it, or after three years untouched.
function letGo(g, who) { const sale = new Set(g.auction.lots?.map(l => l.b)); for (const b of blocksOf(g, who)) { const here = g.wells.filter(w => w.owner === who && blockOf(w.i) === b); if (!sale.has(b) && (here.length || g.day - (g.deeds[b]?.[0] ?? g.day) > 1100) && here.every(w => w.state === 'dry' || w.state === 'plugged')) { g.owner[b] = 0; delete g.deeds[b]; } } }

export function day(g, r) {
  if (!g.firms) start(g); if (g.day < START) return;
  const L = lv(g);
  for (const f of g.firms) {
    if (f.state === 'gone') continue; const R = RIVALS[f.who - 2]; let sold = 0, n = 0;
    for (const w of g.wells) if (w.owner === f.who) {
      if (w.state === 'drilling') { if (++w.days >= w.need) land(g, w); }
      else if (w.state === 'flowing') {
        const t = g.world.traps[w.comp.trap]; n++; if (w.ready > g.day) continue; if (w.ready === g.day || (g.day + w.id) % 10 === 0) w.rate = dayRate(g, w);
        g.traps[t.id] = (g.traps[t.id] || 0) + w.rate; w.comp.cum += w.rate; sold += w.rate * g.price[t.type];
        if (w.rate < (t.type === 'oil' ? 30 : 230)) { w.state = 'plugged'; w.end = g.day; w.rate = 0; }
      }
    }
    if (f.state === 'broke') continue;   // the bank keeps the wells running until they are sold
    const net = sold * .5 - (5200 + 900 * n) * L - f.debt * .09 / 365; f.cash += net; f.inc += (net - f.inc) / 60;
    if (r() < R.nerve / 130) lease(g, f, r);
    if (r() < R.nerve / 75 && working(g, f.who) < HOLES) drillOne(g, f, r);
    if (f.cash < 0) { const more = Math.min(-f.cash + 3e5 * L, 3e6 * L + Math.max(0, f.inc) * 500 - f.debt); if (more > 0) { f.debt += more; f.cash += more; } }
    else if (f.debt > 0 && f.cash > 4e6 * L) { const back = Math.min(f.debt, f.cash - 4e6 * L); f.debt -= back; f.cash -= back; }
    f.low = f.cash < 0 ? f.low + 1 : 0; if (f.low > 60) bust(g, f);
    if (g.day % 30 === f.who) { letGo(g, f.who); payOut(g, f); }
    if (g.day % 365 === f.who * 40) restate(g, f, r);
  }
  // Very old closed holes are cleared away so that a hundred years of play stays quick.
  if (g.day % 365 === 0) { const old = g.wells.filter(w => w.owner > 1 && (w.state === 'dry' || w.state === 'plugged')); if (old.length > 120) { const go = new Set(old.slice(0, old.length - 120)); g.wells = g.wells.filter(w => !go.has(w)); } }
}
// Cash they have no use for goes to the owners, and that includes you if you hold shares.
function payOut(g, f) { const spare = f.cash - RIVALS[f.who - 2].cash * lv(g); f.div = 0; if (spare <= 0 || f.debt > 0) return; f.div = spare * .3; f.cash -= f.div; if (f.yours > 0) earn(g, f.div * f.yours / 100, 'Dividends'); }
// Once a year they publish their reserves. Those who boast are sometimes made to correct the figure.
function restate(g, f, r) {
  const R = RIVALS[f.who - 2]; if (f.puff > 1.25 && r() < .22) { const cut = 1 - 1 / f.puff; f.puff = 1; f.mood *= .72; tell(g, 'info', `${R.name} cuts its reserves by ${Math.round(cut * 100)}%`, 'Its engineers checked the figures it had been publishing and could not support them. The share price falls.'); }
  else f.puff += (R.puff - f.puff) * .35;
}
function bust(g, f) {
  f.state = 'broke'; f.low = 0; f.back = g.day + 900; f.price = 0; const lost = f.yours; f.yours = 0;
  tell(g, 'info', `${nameOf(g, f.who)} has gone broke`, `The bank will sell its land and wells at the next auctions.${lost ? ` Your ${Math.round(lost)}% of its shares is worth nothing now.` : ''}`, f.i);
  for (const w of g.wells) if (w.owner === f.who && w.state === 'drilling') { w.state = 'dry'; w.reached = 0; w.end = g.day; }   // the rig left before the hole told anyone anything
  for (const b of blocksOf(g, f.who)) if (!g.wells.some(w => blockOf(w.i) === b && w.state === 'flowing')) { g.owner[b] = 0; delete g.deeds[b]; }
}
// A broke company comes back with new owners once its old land is sold.
export function revive(g) { for (const f of g.firms) if (f.state === 'broke' && g.day > f.back && !blocksOf(g, f.who).length) { const R = RIVALS[f.who - 2]; Object.assign(f, { state: 'up', cash: Math.round(R.cash * lv(g)), debt: 0, inc: 0, puff: R.puff, mood: 1, hist: [] }); delete f.back; tell(g, 'info', `${R.name} is back in business`, 'New owners have bought the name and filled its bank account.', f.i); } }

// Hands a rival well to a new owner. Yours get the papers your own wells have, and keep selling through the old buyer.
export function handOver(g, w, who) {
  const R = nameOf(g, w.owner).split(' ')[0]; if (w.state === 'drilling') land(g, w); w.owner = who;
  if (who > 1) { w.name = nameOf(g, who); return; }
  const n = g.wells.filter(o => o.owner === 1 && o.name.startsWith(R + ' ')).length + 1, W = g.world, c = w.comp, top = c ? Math.round(W.tops[c.k][w.i] + W.height[w.i]) : 0;
  Object.assign(w, { name: `${R} ${n}`, rig: 'rotary', mud: 'mid', casing: 'basic', k: c?.k ?? w.reached - 1, dir: 0, depth: top, run: 0, wait: 0, spent: 0, bought: g.day, log: [], found: [] });
  if (c) { const m = payAt(W, c.k, w.i); w.found.push({ k: c.k, pay: m, fluid: c.fluid, trap: c.trap }); w.log.push({ k: c.k, depth: top, rock: LAYERS[c.k].rock, name: LAYERS[c.k].name, pay: Math.round(m), fluid: c.fluid }); Object.assign(c, { how: 'natural', stages: 0, day: g.day, age: 0 }); }
  if (w.state === 'flowing') { w.old = true; if (w.ready > g.day) w.rate = dayRate(g, w); delete w.ready; } else { w.state = 'plugged'; w.open = false; }
}
