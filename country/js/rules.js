// The rules of the game. Nothing here draws anything. A game is plain data; the country and the rock are made again from their seeds.
import { makeLand, levelOf, rng, hash, ROCK, GRANITE } from './ground.js';
import { makeWorld, ownWorld, levelled, route, at, inside, N, PW, PD, SPARE } from './world.js';
import { SCANS, PLANE, OILY, HOME, EACH, sized, signs, theirOdds, planes, home, sure, scanDays } from './scan.js';
import { JOBS, startPeople, peopleDay, skill, wages } from './people.js';
export * from './scan.js'; export * from './people.js'; export * from './deals.js';
import { dealDay, rivalWar, leaks, storms, booksDay, ending } from './deals.js';
export { levelOf, GRANITE, ROCK } from './ground.js';
export { N, at } from './world.js';

export const DAY = 1.2, YEAR = 365;   // seconds to a day
// Rates are barrels a day.
export const UNITS = {
  well: { name: 'Pump', w: 1, d: 2, cost: 160e3, rate: [240, 400, 660, 1080, 1800], run: [300, 500, 900, 1500, 2400] },
  clean: { name: 'Cleaner', w: 2, d: 2, cost: 240e3, rate: [400, 720, 1280, 2250, 4000], run: [250, 400, 700, 1200, 2000] },
  tank: { name: 'Tank', w: 2, d: 2, cost: 110e3, hold: [2500, 6000, 14000, 32000, 75000], run: [50, 80, 120, 200, 300] },
  bay: { name: 'Truck stop', w: 2, d: 2, cost: 130e3, rate: [130, 230, 400, 690, 1180], run: [150, 250, 400, 700, 1100] },
};
export const LINE = { cost: [16e3, 30e3, 62e3], cap: [480, 1250, 3600], name: ['Small pipe', 'Medium pipe', 'Big pipe'] };
export const BIG = {
  boost: { name: 'Booster', w: 1, d: 1, cost: 180e3, run: 200, say: 'Pushes oil over hills' },
  refinery: { name: 'Refinery', w: 3, d: 3, cost: 2.3e6, run: 4e3, cap: [600, 1300, 2800], up: [0, 4.5e6, 9e6], say: 'Turns oil into fuel, which sells for about twice as much' },
};
export const TOOLS = {
  bit: { name: 'Drill bit', cost: [0, 300e3, 1.5e6, 5e6], say: ['', 'Faster, and wears down slower', 'Goes through granite', 'Fastest there is'] },
  hole: { name: 'Well pipe', cost: [0, 400e3, 2e6, 6e6], say: ['', 'More oil from every hole', 'Even more oil from every hole', 'The widest there is'] },
  scan: { name: 'Scanner', cost: [0, 250e3, 1.2e6], say: ['', 'Smaller errors in every scan', 'Even smaller errors, and faster'] },
  crews: { name: 'Scan crews', cost: [0, 250e3, 900e3], say: ['', 'A second crew', 'A third crew'] },
  fix: { name: 'Repair crew', cost: [0, 450e3, 2.2e6], say: ['', 'Mends breaks for you', 'Things hardly ever break'] },
  crew: { name: 'Well crew', cost: [0, 900e3], say: ['', 'Cracks tight rock and pumps in water, for more oil from old wells'] },
  gas: { name: 'Gas gear', cost: [0, 1.5e6], say: ['', 'Gas is caught and sold through your pipes'] },
};
export const RIVALS = [{ name: 'Halloran', nerve: 1.12, size: 1.25, color: '#d8432f' }, { name: 'Meridian', nerve: 1, size: 1, color: '#3f6fd8' }, { name: 'Bluestem', nerve: .88, size: .9, color: '#8a4fc4' }, { name: 'Kestrel', nerve: 1.05, size: 1.1, color: '#1f9e8f' }, { name: 'Northgate', nerve: 1.2, size: 1.5, color: '#4a4f5c' }], MINE = '#ffb71e';
// How hard a game is: what running the company costs, what you start with, and how many days the bank waits when you are in the red.
export const HARD = [{ name: 'Steady', cost: .7, cash: 2.5e6, wait: 60, say: 'Room for a few mistakes' }, { name: 'Tough', cost: 1, cash: 1.9e6, wait: 45, say: 'Most companies go under. Plan ahead' }, { name: 'Brutal', cost: 1.35, cash: 1.6e6, wait: 30, say: 'One bad well can finish you' }], hardOf = g => HARD[g.hard ?? 1];
export const MUD = [null, { name: 'Light mud', holds: .42, cost: 1, slow: 1, say: 'Cheap and fast. Strong pockets blow out' }, { name: 'Medium mud', holds: .68, cost: 1.5, slow: 1.25, say: 'Holds most pockets' }, { name: 'Heavy mud', holds: 1.1, cost: 2.3, slow: 1.6, say: 'Holds everything, slow and dear' }];
export const nice = v => { const m = 10 ** Math.max(3, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.max(1000, Math.round(v / m) * m); };
export const rankCost = (t, k) => nice(UNITS[t].cost * 1.4 * 2.1 ** (k - 1)), maxRank = g => Math.min(5, 2 + (g.yards.length > 1) + (g.yards.length > 2) + (g.yards.length > 4));
export const has1 = (g, k) => !!g.open[k];   // what has been unlocked

// ---- Starting and saving ----
const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: false });
const worlds = new Map(), worldOf = s => { if (!worlds.has(s)) { if (worlds.size > 2) worlds.delete(worlds.keys().next().value); worlds.set(s, makeWorld(s)); } return worlds.get(s); };
// The thirty lands people will come to talk about, and what is below them.
function lands(W, r) {
  const goods = [2, 1, 1, 0, 0, 1]; for (let k = 5; k > 0; k--) { const j = r.int(0, k); [goods[k], goods[j]] = [goods[j], goods[k]]; }
  const L = W.sites.map((s, k) => { const level = k < 6 ? 1 : Math.max(1, Math.min(5, 1 + Math.floor((s.far - 9) / 14 + r.in(0, 1)))); return { k, seed: s.seed, level, good: k < 6 ? goods[k] : r() >= OILY ? 0 : r() < .6 ? 1 : 2, kind: s.kind, name: s.name, tale: s.tale, state: k < 6 ? 'rumour' : 'quiet', known: 0, owner: null, by: [], ask: 0 }; }); L.forEach(p => { p.ask = nice(asks(p) * r.in(.78, 1.25)); }); return L;
}
export function newGame(seed = 1, hard = 1) {
  const g = { v: 2, seed: seed % 99991 + 1, hard, next: 1, t: 0, cash: HARD[hard].cash, debt: 0, share: 0, price: 50, wob: 0, trend: null, prices: [], plots: [], yards: [], cur: null, tools: { bit: 1, hole: 1, scan: 1, crews: 1, fix: 1, crew: 1, gas: 1 }, mud: 1, air: [], planes: [], red: 0, over: null, leak: null, storm: null, deal: null, war: null, books: {}, log: [], worths: [], open: {}, lines: {}, big: [], crews: [], rivals: RIVALS.map(R => ({ cash: nice(2.9e6 * R.nerve), rate: 0, state: 'up', low: 0 })), use: {}, sold: 0, goal: 0, got: {}, dug: {}, built: [], round: 0, sale: null, saleAt: 90, order: null, quiet: 0, news: [], hold: false, out: 0, best: 0, port: 0, won: false };
  wake(g); startPeople(g); const r = rng(g.seed + 5); g.plots = lands(g.W, r).map(p => ({ id: g.next++, ...p }));
  g.round = 1; g.lots = g.plots.slice(0, 6).map(p => { p.last = 1; return p.id; }); planVisits(g, r); tell(g, 'Welcome to oil country', 'People talk of oil in six places. All six are sold on 1 April.'); g.ev.length = 0; return g;
}
// What flows where is kept too, so that a loaded game goes on exactly as it was.
export const save = g => JSON.stringify({ ...g, flows: g.flows.map(f => ({ a: f.from.key, b: f.to.key, p: f.path, q: f.q, w: f.what, y: f.y?.id, g: f.grade, s: f.size })) });
export function load(s) {
  const g = JSON.parse(s), F = g.flows || []; if (g.v !== 2) throw Error('old save'); wake(g); g.yards.forEach(y => { hide(y, 'G', rock(plot(g, y.id))); hide(y, 'net', null); hide(y, 'mark', 1); });
  const by = grid(g).by; for (const f of F) { const from = by.get(f.a), to = by.get(f.b), y = f.y && g.yards.find(y => y.id === f.y); if (from && to) g.flows.push({ from, to, path: f.p, q: f.q, what: f.w, y, grade: f.g, size: f.s, ghost: f.w === 'gas' }); else g.redo = 1; } return g;
}
function wake(g) { hide(g, 'ev', []); hide(g, 'W', ownWorld(worldOf(g.seed))); reshape(g); hide(g, 'grid', null); hide(g, 'flows', []); hide(g, 'mark', 1); return g; }
// What this game has built on the ground, put back after loading.
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d, eachTile = (o, f) => { for (let z = o.z; z < o.z + o.d; z++) for (let x = o.x; x < o.x + o.w; x++) f(at(x, z)); };
const unsite = (W, s) => { eachTile(s, i => W.solid.delete(i)); W.box = W.box.filter(b => b !== s); };
function reshape(g) {
  const W = g.W; g.dug ||= {}; g.built ||= []; for (const i in g.dug) W.H[i] = g.dug[i]; if (g.plots.length) W.sites.forEach((s, k) => { if (!g.plots.some(p => p.k === k)) unsite(W, s); });
  for (const p of g.plots) if (p.site && p.owner != null) eachTile(p.site, i => W.solid.set(i, p.site)); const cut = new Set(); for (const [x, z, w, d] of g.built) eachTile({ x, z, w, d }, i => cut.add(i)); if (cut.size) { W.trees = W.trees.filter(t => !cut.has(t.i)); for (const i of cut) W.treeAt.delete(i); }
}
// Levels the ground for something new, clears the trees, and forgets the places nobody knew of that lay there.
function ground(g, o) {
  const W = g.W, B = [...W.towns, W.port, ...g.plots.filter(p => p.owner != null || p.state === 'rumour').map(p => site(g, p)), ...g.big.filter(b => b.t === 'refinery').map(b => ({ ...b, w: 3, d: 3 }))].filter(Boolean), next = B.find(b => (b.x !== o.x || b.z !== o.z) && b.x <= o.x + o.w && o.x <= b.x + b.w && b.z <= o.z + o.d && o.z <= b.z + b.d); for (const [i, h] of levelled(W, o.x, o.z, o.w, o.d, (x, z) => B.some(b => x >= b.x && x <= b.x + b.w && z >= b.z && z <= b.z + b.d), next ? W.H[(next.z + (next.d >> 1)) * W.M + next.x + (next.w >> 1)] : null)) W.H[i] = g.dug[i] = h;
  g.built.push([o.x, o.z, o.w, o.d]); const cut = new Set(); eachTile(o, i => { cut.add(i); W.treeAt.delete(i); }); W.trees = W.trees.filter(t => !cut.has(t.i)); W.rev++;
}
function forget(g, L) { if (!L.length) return; g.plots = g.plots.filter(p => !L.includes(p)); g.crews = g.crews.filter(c => !L.some(p => p.id === c.plot)); for (const p of L) if (p.k != null) { unsite(g.W, g.W.sites[p.k]); g.W.rev++; } g.mark++; }
// Roads to your lands go round whatever is new.
const reroad = (g, o) => { for (const y of g.yards) { const p = plot(g, y.id); if (p.road?.some(i => { const x = i % N, z = i / N | 0; return x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d; })) p.road = route(g.W, site(g, p), g.W.towns[p.town], { road: true, block: inRef(g) }) || p.road; } };
export const redo = g => { g.grid = null; g.redo = 1; g.mark++; };   // the pipes or what they join have changed
export const rock = p => { if (!p.G) hide(p, 'G', makeLand(p)); return p.G; };
export const say = (g, k, o = {}) => { g.ev.push({ ...o, k }); }, tell = (g, title, text = '', plot = null) => { g.news.unshift({ day: Math.floor(g.t), title, text }); if (g.news.length > 30) g.news.pop(); say(g, 'news', { title, text, plot }); };
export const plot = (g, id) => g.plots.find(p => p.id === id), site = (g, p) => p.site || g.W.sites[p.k], yard = g => g.yards.find(y => y.id === g.cur), who = k => k ? RIVALS[k - 1].name : 'You';
export const pay = (g, c, what = 'building') => { if (c > g.cash) return false; spend(g, c, what); return true; };
// Money out, written in the books. Goes through even when there is none left.
export const spend = (g, c, what) => { g.cash -= c; g.books[what] = (g.books[what] || 0) - c; }, take = (g, c, what = 'other') => { g.cash += c; g.books[what] = (g.books[what] || 0) + c; };
const got = (g, k) => { g.got[k] = (g.got[k] || 0) + 1; };
export const daily = g => g.day || 0;   // money made a day, lately

// ---- Finding out ----
export const drive = (g, s) => route(g.W, g.W.towns[0], s, { road: true });
export const crewsFree = g => g.tools.crews - g.crews.length;
// ---- Your own finds: any free spot on the map ----
const boxAt = (o, x, z) => x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d, idle = (g, p) => p.state === 'spot' && !p.known && !p.cored && !g.crews.some(c => c.plot === p.id);   // staked, but never looked at
function taken(g, x, z, not = null) {
  if (!inside(x, z)) return 'Off the map'; const W = g.W, i = at(x, z); if (W.towns.some(t => boxAt(t, x, z))) return 'That is a town'; if (W.port && boxAt(W.port, x, z)) return 'That is the dock'; if (W.roads.has(i)) return 'A road runs here'; if (g.big.some(b => b.t === 'refinery' && boxAt({ ...b, w: 3, d: 3 }, x, z))) return 'A refinery is here'; if (g.lines[i]) return 'A pipe runs here';
  return g.plots.some(p => p !== not && p.state !== 'quiet' && !idle(g, p) && boxAt(site(g, p), x, z)) ? 'That land is taken' : null;
}
export function noSpot(g, x, z, not = null) { for (let b = 0; b < PD; b++) for (let a = 0; a < PW; a++) { const no = taken(g, x + a, z + b, not); if (no) return no; } return null; }
const NEAR = []; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) if (Math.hypot(a, b) < 5.2) NEAR.push([a, b]); NEAR.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
export function fitSpot(g, px, pz) { for (const [a, b] of NEAR) { const x = px - 2 + a, z = pz - 1 + b; if (!noSpot(g, x, z)) return [x, z]; } return null; }
export const plotAt = (g, x, z) => g.plots.find(p => p.state !== 'quiet' && boxAt(site(g, p), x, z));   // a quiet land says nothing, or it would give itself away
// Oil lies in belts, and near other oil. How likely it is at a place is fixed by the country, and so is what is there.
export const LIKE = [.08, .3]; export function likely(g, x, z, near = 1) { const W = g.W; if (!W.oils) W.oils = lands(W, rng(g.seed + 5)).map((p, k) => ({ x: W.sites[k].x, z: W.sites[k].z, v: p.good ? .3 : -.12 })); let more = 0; for (const o of W.oils) more += o.v * Math.exp(-((o.x - x) ** 2 + (o.z - z) ** 2) / 50); if (near < 1) return .07 + .2 * W.belt(x + 3, z + 2) + more * near; return Math.max(.1, Math.min(.5, .05 + .2 * W.belt(x + 3, z + 2) + more)); }
const wetTiles = (g, o) => { let n = 0; eachTile(o, i => { n += g.W.wet(i % N, i / N | 0); }); return n; };
function spotAt(g, x, z) {
  const W = g.W, h = W.towns[0], i = at(x, z), far = Math.hypot(x + PW / 2 - h.x - 2.5, z + PD / 2 - h.z - 2.5), o = { x, z, w: PW, d: PD }, sea = wetTiles(g, o) > PW * PD / 2, odds = likely(g, x, z), oil = hash(i, 92, g.seed) < odds, L = [...SPARE], used = new Set(g.plots.map(p => p.name)); let n = Math.floor(hash(i, 94, g.seed) * L.length), name = null; for (let k = 0; k < L.length && !name; k++) if (!used.has(L[(n + k) % L.length])) name = L[(n + k) % L.length]; for (let k = 2; !name; k++) if (!used.has(`${L[n]} ${k}`)) name = `${L[n]} ${k}`;
  const kind = W.kindAt(x + 3, z + 2), level = Math.max(1, Math.min(5, 1 + Math.floor((far - 9) / 14 + hash(i, 95, g.seed)) + (sea ? 1 : 0)));
  return { seed: 1 + Math.floor(hash(i, 91, g.seed) * 1e9), level, good: !oil ? 0 : hash(i, 93, g.seed) < .6 ? 1 : 2, kind, name, tale: 'Nobody has ever looked here', state: 'spot', odds, sea, known: 0, owner: null, by: [], ask: 0, site: { ...o, far, kind, name } };
}
// Levelling a slope costs money, and a platform over water costs more.
function groundCost(g, x, z, w, d) { const M = g.W.M; let lo = 99, hi = -99; for (let b = z; b <= z + d; b++) for (let a = x; a <= x + w; a++) { const h = Math.max(0, g.W.H[b * M + a]); lo = Math.min(lo, h); hi = Math.max(hi, h); } return Math.max(0, hi - lo - .6) * 3.2e3 * w * d + wetTiles(g, { x, z, w, d }) * 28e3; }
export const spotCost = (g, p) => nice(asks(p) * 1.8 + groundCost(g, p.site.x, p.site.z, PW, PD));
function stakeSpot(g, x, z) { if (noSpot(g, x, z)) return null; const old = g.plots.filter(p => idle(g, p)), same = old.find(p => p.site.x === x && p.site.z === z); if (same) return same.id; forget(g, old); const p = { id: g.next++, ...spotAt(g, x, z) }; p.ask = spotCost(g, p); g.plots.push(p); g.mark++; return p.id; }
export function buy(g, id) {
  const p = plot(g, id); if (p?.state !== 'spot' || p.owner != null) return 'Not for sale'; if (g.sale?.live) return 'Finish the bidding first'; const s = p.site, no = noSpot(g, s.x, s.z, p); if (no) return no; if (!pay(g, spotCost(g, p), 'land')) return 'Not enough money';
  forget(g, g.plots.filter(q => q !== p && (q.state === 'quiet' || idle(g, q)) && over(site(g, q), s))); ground(g, s); eachTile(s, i => g.W.solid.set(i, s)); own(g, p); reroad(g, s); redo(g); return null;
}

const planVisits = (g, r) => { const days = g.saleAt - g.t; RIVALS.forEach((R, k) => { if (g.rivals[k].state !== 'up') return; let t = g.t + r.in(3, 10); for (let n = r() < .65 ? 2 : 1; n > 0; n--) { const L = g.lots.map(id => plot(g, id)).filter(p => !p.by.some(b => b.who === k + 1)); if (!L.length) return; const p = r.pick(L); p.by.push({ who: k + 1, from: t, to: t + 12 }); t += r.in(.25, .4) * days; } }); };
export const visits = (g, p) => p.by.filter(b => g.t >= b.from).map(b => ({ who: b.who, now: g.t <= b.to }));

// ---- The land sale ----
const asks = p => 2e5 * 1.65 ** (p.level - 1);   // the lowest price says nothing about what is below
export const worth = p => rock(p).bbl * EACH;
export function openSale(g) { const lots = g.lots.map(id => plot(g, id)).filter(p => p.owner == null || p.fire); if (!lots.length) return 'Nothing is for sale'; g.sale = { round: g.round, lots: lots.map((p, k) => ({ id: p.id, sealed: !p.fire && k % 3 === 1, ask: p.ask, done: false, who: null, price: 0, fire: p.fire || 0 })), live: null, purse: purseOf(g) }; say(g, 'sale'); return null; }
// Rivals grow one land at a time, and only so far.
const held = (g, k) => g.plots.filter(p => p.owner === k && p.works !== 0).length, greed = (g, k) => Math.min(9 - k, 2 + g.t / 300 * RIVALS[k - 1].nerve);
export const lot = (g, id) => g.sale?.lots.find(l => l.id === id);
export function goLot(g, id) {
  const S = g.sale, l = lot(g, id), p = plot(g, id); if (!S || S.live || !l || l.done) return 'Not for sale'; const lim = {};
  for (const [k, v] of ceilings(g, p, S.purse, l.fire)) if (v >= l.ask) lim[k] = nice(v);
  S.live = { id, price: l.ask, lead: null, lim, log: [], sealed: l.sealed, done: false, n: 0 }; return null;
}
// How far each rival would go for a land. Each goes by what its own crews think, and a test rig on the land makes them all keener.
const purseOf = g => RIVALS.map((R, k) => g.rivals[k].state === 'up' ? Math.max(0, Math.min(g.rivals[k].cash * .8, 2.4e6 * 1.45 ** (g.round - 1) * R.nerve)) : 0);
export function ceilings(g, p, purse = purseOf(g), fire = p.fire) {
  const r = rng(p.seed + 5), out = []; RIVALS.forEach((R, k) => { const e = Math.exp(r.norm() * .3); if (fire === k + 1 || g.rivals[k].state !== 'up' || held(g, k + 1) >= greed(g, k + 1)) return; const been = p.by.some(b => b.who === k + 1 && b.to <= g.t + 6), think = p.works != null ? worth(p) * (1 - (p.out || 0)) * 1.1 + 2e5 * p.works : sized(p) * .8 * EACH * theirOdds(p, been ? 2 : 1, k + 1) * (been ? 1.15 : .8) * (p.cored ? 1.25 : 1); out.push([k + 1, Math.min(purse[k], think * R.nerve * e * .75 * (g.round > 1 && held(g, k + 1) < 2 ? 1.4 : 1))]); }); return out;
}
export const step = v => nice(v * .12), nextBid = s => s.lead == null ? s.price : s.price + step(s.price);
export function bid(g, amount) { const s = g.sale?.live; if (!s || s.done || s.sealed) return 'Nothing to bid on'; if (s.lead === 0) return 'You lead'; amount ??= nextBid(s); if (amount < nextBid(s)) return 'Bid more'; if (amount > g.cash) return 'Not enough money'; s.price = amount; s.lead = 0; s.log.push([0, amount]); return null; }
export function answer(g) { const s = g.sale?.live; if (!s || s.done || s.sealed) return null; const p = nextBid(s), c = Object.keys(s.lim).map(Number).filter(k => k !== s.lead && s.lim[k] >= p); if (!c.length) { if (s.lead != null) sold(g); return null; } const k = c[Math.floor(hash(s.id, s.n++, g.seed) * c.length)]; s.price = p; s.lead = k; s.log.push([k, p]); return k; }
export function letGo(g) { const s = g.sale?.live; if (!s || s.done) return 'Nothing to leave'; if (s.sealed) return tender(g, 0); if (s.lead === 0) return 'You lead'; const c = Object.entries(s.lim).sort((a, b) => b[1] - a[1]); if (c.length) { s.lead = +c[0][0]; s.price = Math.min(c[0][1], Math.max(s.price, nice((c[1]?.[1] || 0) * 1.05))); } else s.lead = null; sold(g); return null; }
export function tender(g, amount) { const s = g.sale?.live; if (!s?.sealed || s.done) return 'No tender'; const l = lot(g, s.id), p = plot(g, s.id); if (amount && (amount < l.ask || amount > g.cash)) return amount > g.cash ? 'Not enough money' : 'Too low'; const all = Object.entries(s.lim).map(([k, v]) => [+k, Math.max(l.ask, nice(v * (.62 + .36 * hash(p.seed % 99991, +k, 3))))]); if (amount) all.push([0, amount]); all.sort((a, b) => b[1] - a[1] || a[0] - b[0]); s.log = all; s.lead = all.length ? all[0][0] : null; s.price = all.length ? all[0][1] : 0; sold(g); return null; }
function sold(g) {
  const s = g.sale.live, l = lot(g, s.id), p = plot(g, s.id); s.done = l.done = true; l.who = s.lead; l.price = s.price; if (s.lead == null) return; if (l.fire) { g.rivals[l.fire - 1].cash += s.price; g.rivals[l.fire - 1].low = 0; p.fire = 0; }
  if (s.lead === 0) { spend(g, s.price, 'land'); own(g, p, s.price); } else { const R = g.rivals[s.lead - 1]; R.cash -= s.price; g.sale.purse[s.lead - 1] -= s.price; p.owner = s.lead; p.state = 'sold'; if (p.works == null) p.starts = g.t + 45 + 40 * hash(p.id, 2, g.seed); }
  redo(g);
}
// The land is yours. Trucks, a tank and a yard pipe come with it; pumps are up to you.
function own(g, p, paid = 0) {
  const G = rock(p); p.owner = 0; p.state = 'sold'; const y = { id: p.id, name: p.name, level: p.level, kind: p.kind, since: g.t, paid, left: G.pockets.map(q => q.bbl), seen: '0'.repeat(G.N), units: [], pipes: {}, gone: {}, sold: 0, rival: null, beat: 0, stock: 0, grade: .7 }; hide(y, 'G', G); hide(y, 'net', null); hide(y, 'mark', 1); if (p.works) y.left = y.left.map(v => v * (1 - (p.out || 0)));
  if (p.known > 1) reveal(y, G.C / 2, 99, 1); y.bit = 1; for (const k in sure(p)) if (p.sure[k] !== 'water') seePocket(y, +k); else { y.wet = [...(y.wet || []), +k]; seePocket(y, +k); } g.yards.push(y); g.cur = y.id; const D = G.D, W = G.W; for (const [t, x, z] of [['tank', W - 3, 3], ['bay', W - 3, D - 2]]) { for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) y.gone[key(x + a, z + b)] = 1; y.units.push({ id: g.next++, t, x, z, k: 1 }); } for (let x = 0; x < W - 2; x++) lay(y, x, 2); for (let z = 5; z < D - 2; z++) lay(y, W - 3, z);
  const s = site(g, p), t = g.W.towns.map(t => ({ t, d: Math.hypot(t.x - s.x, t.z - s.z) })).sort((a, b) => a.d - b.d)[0].t; p.road = p.sea ? [] : route(g.W, s, t, { road: true, block: inRef(g) }) || []; p.town = t.k; if (p.works) { const k = G.pockets.findIndex(q => q.kind === 'oil'); if (k >= 0) { const q = G.pockets[k], x = Math.max(0, Math.min(W - 1, Math.round(q.x / 2 - .5))); const u = place(g, y, 'well', x, 0); u.k = 2; for (let r = 1; r < q.water; r++) { u.hole.push([mouth(u), r, r - 1]); clearRound(y, mouth(u), r, 2); } u.hit = [k]; G.pockets.forEach((o, n) => { if (o.kind === 'gas' && u.hole.some(([c, r]) => G.pid[G.at(c, r)] === n)) y.left[n] = 0; }); seePocket(y, k); } } got(g, 'land'); say(g, 'won', { plot: p.id });
}
const lay = (y, x, z) => { y.gone[key(x, z)] = 1; y.pipes[key(x, z)] = 1; };
export function doneLot(g) { if (!g.sale?.live?.done) return 'Still going'; g.sale.live = null; return null; }
export function endSale(g) {
  if (!g.sale || g.sale.live) return 'Still going'; for (const l of g.sale.lots) if (!l.done) { goLot(g, l.id); letGo(g); g.sale.live = null; } g.sale = null; g.round++; for (const p of g.plots) if (p.fire) { const R = g.rivals[p.fire - 1]; R.cash += p.ask * .5; p.fire = 0; }
  // The next one: what was left over, and places people have begun to talk about since.
  const poor = !struck(g), r = rng(g.seed + g.round * 13), free = g.plots.filter(p => p.state === 'rumour' && p.owner == null), hid = p => p.state === 'quiet' && p.owner == null && !g.plots.some(q => q.state === 'spot' && !idle(g, q) && over(site(g, p), q.site)), quiet = g.plots.filter(hid); g.saleAt = Math.ceil(g.t + (poor ? 40 : 135));
  const L = free.sort((a, b) => (a.last || 0) - (b.last || 0) || b.id - a.id).slice(0, Math.max(2, 5 - quiet.length)), come = p => { forget(g, g.plots.filter(q => idle(g, q) && over(site(g, p), q.site))); p.state = 'rumour'; L.push(p); }; quiet.slice(0, 5 - L.length).forEach(come);
  if (poor && !L.some(p => p.good && p.level < 3)) { const p = g.plots.filter(p => p.good && p.owner == null && !L.includes(p) && (p.state === 'rumour' || hid(p))).sort((a, b) => a.level - b.level)[0]; if (p) come(p); } for (const [k, R] of g.rivals.entries()) if (R.state === 'up') R.cash += 4e5 * RIVALS[k].nerve;
  const T = g.rivals.map((R, k) => k + 1).filter(k => g.rivals[k - 1].state === 'up' && g.plots.filter(p => p.owner === k && p.works).length > 1); if (g.round > 5 && T.length && r() < (L.length > 2 ? .22 : .5) && !g.plots.some(p => p.fire)) { const k = r.pick(T); const R = g.rivals[k - 1]; if ((R.sales || 0) > 1 && held(g, k) < 5 && !g.rivals.some(R => R.state !== 'up')) R.cash = -5e6; else { R.cash = Math.min(R.cash * .3, 5e5); sellUp(g, k, L); } }
  // Once you are the biggest, the others start to sell what they have, so there is always land to win.
  if (g.won) for (const k of [5, 4, 3, 2, 1]) if (L.length < 3 && g.rivals[k - 1].state === 'up' && !g.plots.some(p => p.fire === k)) sellUp(g, k, L, 'is selling up');
  g.lots = L.map(p => p.id); L.forEach(p => { p.by = []; p.last = g.round; }); planVisits(g, r); g.mark++; if (L.length) tell(g, 'New rumours', `The next land sale is on ${date(g.saleAt)}.`); return null;
}
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const date = (t, year = false) => { let d = Math.floor(t) % YEAR, m = 0; while (d >= LEN[m]) d -= LEN[m++]; return `${d + 1} ${MON[m]}${year ? ' ' + (1985 + Math.floor(t / YEAR)) : ''}`; };

// ---- Below ground ----
export const seenAt = (y, i) => +y.seen[i];
function reveal(y, c0, half, how) { const G = y.G, s = y.seen.split(''); for (let r = 0; r < G.R; r++) for (let c = 0; c < G.C; c++) if (Math.abs(c - c0) <= half + r * .1) { const i = G.at(c, r); if (+s[i] < how) s[i] = how; } y.seen = s.join(''); y.mark++; }
export const thumpCost = y => nice(60e3 * 1.35 ** (y.level - 1));
export function thump(g, x) { const y = yard(g), p = plot(g, y.id), k = g.tools.scan; if (!pay(g, thumpCost(y), 'scans')) return 'Not enough money'; reveal(y, x * 2, [0, 6, 7, 14][k], 1); if (!/0/.test(y.seen)) p.known = Math.max(2, p.known); say(g, 'thump', { x }); return null; }
const seePocket = (y, k) => { const G = y.G, s = y.seen.split(''); for (let i = 0; i < G.N; i++) if (G.near[i] === k && G.field[i] > -.4) s[i] = 3; y.seen = s.join(''); y.mark++; };
export function tapped(y, w) { const G = y.G, hot = w.hole.map(() => false); w.hole.forEach(([c, r], i) => { const k = G.pid[G.at(c, r)], p = G.pockets[k]; if (p?.kind !== 'oil' || y.left[k] <= 0 || r >= p.water || r < levelOf(p, y.left[k]) - .5) return; for (let n = i; n >= 0 && !hot[n]; n = w.hole[n][2]) hot[n] = true; }); return hot; }
const clearRound = (y, c0, r0, n) => { const G = y.G, s = y.seen.split(''); for (let r = r0 - n; r <= r0 + n; r++) for (let c = c0 - n; c <= c0 + n; c++) if (c >= 0 && r >= 0 && c < G.C && r < G.R && Math.hypot(c - c0, r - r0) <= n + .3) s[G.at(c, r)] = 3; y.seen = s.join(''); y.mark++; };
export const mouth = w => w.x * 2 + 1, wells = y => y.units.filter(u => u.t === 'well'), unit = (y, t) => y.units.find(u => u.t === t);
export const pipeAt = (y, c, r) => { for (const w of wells(y)) for (const n of w.hole) if (n[0] === c && n[1] === r) return w; return null; };
export const holeCost = (y, c, r, g = null) => Math.round(3 * 1.35 ** (y.level - 1) * ROCK[y.G.rock[y.G.at(c, r)]].hard * (g ? MUD[g.mud].cost : 1)) * 1000;
// A bit wears down on hard rock. Change it in time, or it snaps, and the end of the hole is lost with it.
const wear = (g, y, c, r) => .021 * ROCK[y.G.rock[y.G.at(c, r)]].hard / [0, 1, 1.35, 1.9, 2.6][g.tools.bit] / (1 + .6 * skill(g, 'drill'));
export const bitCost = y => nice(38e3 * 1.3 ** (y.level - 1)), snapCost = y => bitCost(y) * 3;
export function newBit(g, y = yard(g)) { if ((y.bit ?? 1) > .97) return 'The bit is still sharp'; if (!pay(g, bitCost(y), 'drilling')) return 'Not enough money'; y.bit = 1; say(g, 'bit'); return null; }
export const stepTime = (g, y, c, r) => .085 * ROCK[y.G.rock[y.G.at(c, r)]].hard * MUD[g.mud].slow * ((y.bit ?? 1) < .25 ? 1.6 : 1) / [0, 1, 1.5, 2.2, 3.4][g.tools.bit];
export function noDig(g, y, w, from, c, r) {
  const G = y.G, f = w.hole[from]; if (!f) return 'There'; if (c < 1 || c > G.C - 2 || r > G.R - 2) return 'edge'; if (Math.abs(c - f[0]) > 1 || r - f[1] > 1 || (c === f[0] && r === f[1])) return 'far'; if (r < f[1]) return 'up'; if (r < 2 && c !== mouth(w)) return 'shallow'; if (pipeAt(y, c, r)) return 'pipe';
  if (c !== f[0] && r !== f[1] && pipeAt(y, c, f[1]) && pipeAt(y, f[0], r)) return 'pipe'; if (G.rock[G.at(c, r)] === GRANITE && g.tools.bit < 3) return 'granite'; if (g.cash < holeCost(y, c, r, g)) return 'money'; return null;
}
const p0 = (g, y) => tell(g, `No oil at ${y.name}`, 'Only water below. You can sell the land for a little.', y.id);
const struck = g => g.yards.some(y => wells(y).some(w => w.hit));
export function dig(g, y, w, from, c, r) {
  const no = noDig(g, y, w, from, c, r); if (no) return no; const G = y.G, i = G.at(c, r), P = plot(g, y.id); spend(g, holeCost(y, c, r, g), 'drilling'); y.bit = (y.bit ?? 1) - wear(g, y, c, r);
  if (y.bit <= 0) { y.bit = 1; spend(g, snapCost(y), 'drilling'); let n = 0, at0 = from; while (n++ < 3 && at0 > 0 && at0 === w.hole.length - 1 && !(G.pid[G.at(w.hole[at0][0], w.hole[at0][1])] >= 0)) { w.hole.pop(); at0 = w.hole.length - 1; } y.mark++; tell(g, `The bit snapped at ${y.name}`, `Getting it out cost $${snapCost(y).toLocaleString('en-US')}.`, y.id); say(g, 'snap', { w: w.id, v: snapCost(y) }); return 'snap'; }
  w.hole.push([c, r, from]); clearRound(y, c, r, 2); if (crosses(y, c, r)) stopRival(g, y); const k = G.pid[i]; if (k < 0) return null; const p = G.pockets[k];
  if (p.kind === 'water') { if (!y.wet?.includes(k)) { y.wet = [...(y.wet || []), k]; seePocket(y, k); P.sure = { ...sure(P), [k]: 'water' }; say(g, 'wet', { w: w.id, pocket: k }); if (G.pockets.every((q, n) => q.kind === 'gas' || y.wet.includes(n))) { p0(g, y); if (!struck(g)) g.saleAt = Math.min(g.saleAt, Math.ceil(g.t + 30)); } } }
  else if (blow(g, y, w, k, p, P)) return null; else if (p.kind === 'gas') { if (y.left[k] > 0) { if (g.tools.gas > 1) { if (!w.gas?.includes(k)) { w.gas = [...(w.gas || []), k]; seePocket(y, k); got(g, 'gas'); say(g, 'up', { w: w.id }); } } else { y.left[k] = 0; w.fire = 6; say(g, 'fire', { w: w.id }); } } }
  else if (!w.hit?.includes(k) && y.left[k] > 0 && r >= levelOf(p, y.left[k]) && r < p.water) { w.hit = [...(w.hit || []), k]; if (y.left[k] > p.bbl * .7) w.gush = 5; seePocket(y, k); P.sure = { ...sure(P), [k]: 'oil' }; got(g, 'strike'); if (y.left[k] === p.bbl && p.bbl > 1.2e5) tell(g, `You struck oil at ${y.name}`, `About ${Math.round(p.bbl / 1e4) * 10}k barrels.`); say(g, 'strike', { w: w.id, pocket: k }); } return null;
}
// A pocket that pushes harder than the mud can hold comes up by itself. The well burns, oil is lost, and the clean-up is dear.
export const pushOf = (g, p) => p.push - .14 * skill(g, 'drill');
function blow(g, y, w, k, p, P) {
  if (y.left[k] <= 0 || w.hit?.includes(k) || y.blown?.includes(k)) return false; const over = pushOf(g, p) - MUD[g.mud].holds; y.blown = [...(y.blown || []), k]; if (over <= 0 || hash(y.id * 31 + k, Math.floor(g.t), g.seed) > .35 + over * 2.2) return false;
  P.sure = { ...sure(P), [k]: p.kind }; seePocket(y, k); w.fire = p.kind === 'gas' ? 10 : 8; w.hit = p.kind === 'oil' ? [...(w.hit || []), k] : w.hit; if (p.kind === 'oil') got(g, 'strike'); y.left[k] *= p.kind === 'gas' ? 0 : .88; const c = nice(1.5e5 * 1.45 ** (y.level - 1) * hardOf(g).cost); spend(g, c, 'repairs'); got(g, 'blowout'); tell(g, `Blowout at ${y.name}`, `The mud was too light to hold it. The clean-up cost $${c.toLocaleString('en-US')}.`, y.id); say(g, 'blow', { w: w.id, v: c }); return true;
}
// Later in a well's life: crack the rock round it, or push the last oil out with water.
export const frackCost = y => nice(1.7e5 * 1.4 ** (y.level - 1)), floodCost = y => nice(2.4e5 * 1.4 ** (y.level - 1));
export const noFrack = (g, y, w) => g.tools.crew < 2 ? 'Get a well crew first' : !w.hit ? 'Strike oil first' : w.frack ? 'Cracked already' : w.fire > 0 || w.broken ? 'Mend it first' : null;
export function frack(g, id) { const y = yard(g), w = y.units.find(u => u.id === id), no = noFrack(g, y, w); if (no) return no; if (!pay(g, frackCost(y), 'drilling')) return 'Not enough money'; w.frack = 1; const bad = hash(id, y.id, g.seed) < .24 - .14 * skill(g, 'eng'); if (bad) { w.leaky = 1; tell(g, `The cracks at ${y.name} reached water`, 'More oil comes up, and a lot of water with it.', y.id); } say(g, 'thump', { x: w.x + .5 }); y.mark++; return null; }
const low = (y, w) => (w.hit || []).filter(k => y.left[k] < y.G.pockets[k].bbl * .6 && !y.flood?.includes(k));
export const noFlood = (g, y, w) => g.tools.crew < 2 ? 'Get a well crew first' : !w.hit ? 'Strike oil first' : w.hit.every(k => y.flood?.includes(k)) ? 'Done already' : !low(y, w).length ? 'Too early. Wait until the pocket is less than 60% full' : null;
export function flood(g, id) { const y = yard(g), w = y.units.find(u => u.id === id), no = noFlood(g, y, w); if (no) return no; if (!pay(g, floodCost(y), 'drilling')) return 'Not enough money'; for (const k of low(y, w)) { y.flood = [...(y.flood || []), k]; y.left[k] = Math.min(y.G.pockets[k].bbl, y.left[k] + y.G.pockets[k].bbl * .28); } say(g, 'up', { u: id }); y.mark++; return null; }
export function flowOf(g, y, w) { const G = y.G, by = {}, top = {}; let oil = 0, water = 0, gas = 0; const V = 50 * [0, 1, 1.35, 1.8, 2.5][g.tools.hole] * (1 + (y.level - 1) * .3) * (w.frack ? 1.7 : 1) * (1 + .18 * skill(g, 'eng')); for (const [c, r] of w.hole) { const k = G.pid[G.at(c, r)]; if (k < 0) continue; const p = G.pockets[k]; if (p.kind === 'water') continue; if (p.kind === 'gas') { if (g.tools.gas > 1 && y.left[k] > 0) gas += V * (.4 + .6 * y.left[k] / p.bbl); continue; } if (r >= p.water) { if (y.left[k] > 0) water += V * .5; } else if (y.left[k] > 0 && r >= (top[k] ??= levelOf(p, y.left[k]) - .5)) { const q = V * (.35 + .65 * y.left[k] / p.bbl); by[k] = (by[k] || 0) + q; oil += q; } } if (w.leaky) water += oil * .8; return { oil, water, gas, by }; }

// ---- On top of a land ----
export const has = (y, x, z) => y.units.find(u => x >= u.x && x < u.x + UNITS[u.t].w && z >= u.z && z < u.z + UNITS[u.t].d), key = (x, z) => x + ',' + z, tileAt = (y, x, z) => y.gone[key(x, z)] ? 0 : y.G.tiles[z * y.G.W + x];
export const unitCost = (y, t) => nice(UNITS[t].cost * 1.2 ** (y.level - 1));
export function noPut(g, y, t, x, z) { if (t !== 'well') return 'Not here'; if (x < 0 || x >= y.G.W) return 'Off your land'; if (has(y, x, 0)) return 'There is a pump here'; return null; }
const place = (g, y, t, x, z) => { const U = UNITS[t], u = { id: g.next++, t, x, z, k: 1 }; for (let a = 0; a < U.w; a++) for (let b = 0; b < U.d; b++) y.gone[key(x + a, z + b)] = 1; if (t === 'well') { u.hole = [[mouth(u), 0, -1]]; clearRound(y, mouth(u), 0, 2); } y.units.push(u); y.net = null; y.mark++; return u; };
export function put(g, t, x) { const y = yard(g), no = noPut(g, y, t, x, 0); if (no) return no; if (!pay(g, unitCost(y, t))) return 'Not enough money'; const u = place(g, y, t, x, 0); got(g, 'put_well'); say(g, 'put', { u: u.id }); return null; }
export function addClean(g, y = yard(g)) { if (!has1(g, 'clean')) return 'Not yet'; if (unit(y, 'clean')) return 'You have one here'; if (!pay(g, unitCost(y, 'clean'))) return 'Not enough money'; const u = place(g, y, 'clean', y.G.W - 7, 3); got(g, 'put_clean'); say(g, 'put', { u: u.id }); return null; }
export function remove(g, id) { const y = yard(g), u = y.units.find(u => u.id === id); if (u?.t !== 'well') return 'That stays'; y.units = y.units.filter(o => o !== u); take(g, Math.round(unitCost(y, 'well') * .25), 'building'); y.net = null; y.mark++; say(g, 'gone'); return null; }
export function raise(g, id) { const y = yard(g), u = y.units.find(u => u.id === id); if (!u || u.k >= 5) return 'This is the best there is'; if (u.k >= maxRank(g)) return 'Win more land first'; if (!pay(g, rankCost(u.t, u.k + 1))) return 'Not enough money'; u.k++; y.mark++; got(g, 'raise'); say(g, 'up', { u: u.id }); return null; }
export function buyTool(g, t) { const T = TOOLS[t], k = g.tools[t] + 1; if (T.cost[k - 1] == null) return 'This is the best there is'; if (t === 'gas' && !has1(g, 'gas')) return 'Not yet'; if (!pay(g, T.cost[k - 1])) return 'Not enough money'; g.tools[t] = k; got(g, 'tool'); say(g, 'up', {}); return null; }
// The way oil takes over the yard, for the picture: pump, cleaner, tank, truck stop.
export function plan(y) {
  if (y.net) return y.net; const node = new Map(), W = y.G.W, D = y.G.D, tank = unit(y, 'tank'), bay = unit(y, 'bay'), clean = unit(y, 'clean'), P = (x, z) => ({ tiles: [[x, z]], u: null }), legs = []; for (const k in y.pipes) { const [x, z] = k.split(',').map(Number); node.set(k, { tiles: [[x, z]] }); } for (const u of y.units) for (let a = 0; a < UNITS[u.t].w; a++) for (let b = 0; b < UNITS[u.t].d; b++) node.set(key(u.x + a, u.z + b), { tiles: [[u.x + a, u.z + b]], u });
  for (const w of wells(y)) { const to = clean || tank, path = [{ u: w, tiles: [[w.x, 1]] }], e = to.x; for (let x = w.x; x !== e; x += Math.sign(e - x)) path.push(P(x, 2)); path.push(P(e, 2), { u: to, tiles: [[to.x, to.z]] }); legs.push({ kind: 'raw', from: path[0], to: path.at(-1), path }); } if (clean) legs.push({ kind: 'clean', from: { u: clean }, to: { u: tank }, path: [{ u: clean, tiles: [[clean.x + 1, clean.z]] }, P(clean.x + 1, 2), P(tank.x, 2), { u: tank, tiles: [[tank.x, tank.z]] }] }); legs.push({ kind: 'out', from: { u: tank }, to: { u: bay }, path: [{ u: tank, tiles: [[tank.x, tank.z + 1]] }, ...Array.from({ length: Math.max(0, D - 7) }, (_, k) => P(tank.x, 5 + k)), { u: bay, tiles: [[bay.x, bay.z]] }] }); void D; void W;
  return y.net = { node, parts: [{ legs }] };
}

// ---- Pipelines over the country ----
// g.lines[tile] = size. Lands, towns, the port and refineries join a pipe that runs up to their edge.
export const buyers = g => [...g.W.towns.map(t => ({ ...t, key: 't' + t.k, kind: 'town' })), ...(g.port ? [{ ...g.W.port, key: 'port', kind: 'port' }] : [])], places = g => [...g.yards.map(y => ({ ...site(g, plot(g, y.id)), key: 'y' + y.id, kind: 'land', y })), ...buyers(g), ...g.big.filter(b => b.t === 'refinery').map(b => ({ x: b.x, z: b.z, w: 3, d: 3, key: 'r' + b.id, kind: 'refinery', b }))];
export const placeAt = (g, x, z) => places(g).find(o => x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d);
const MOST = .5, grown = g => 1 + Math.floor(g.t) / YEAR * .15, EAT = 18;   // rivals never fill more than half a town
export const wants = (g, b) => b.kind === 'port' ? { oil: 4000 * g.port, fuel: 4000 * g.port, gas: 0 } : (q => ({ oil: q * EAT, fuel: has1(g, 'refinery') ? q * 24 : 0, gas: q * 12 }))(b.pop * grown(g));
export const base = (g, b, what) => { const P = g.price; if (b.kind === 'port') return g.shut ? 0 : (what === 'fuel' ? P * 1.95 : P * .98) * (g.world || 1); const far = 1 + .07 * b.k; return what === 'oil' ? P * far : what === 'fuel' ? P * 2.05 * far : P * .42 * far * (Math.cos(g.t / YEAR * 6.283) > .3 ? 1.5 : 1); };
// Flooding a town with oil brings its price down.
const glut = u => 1 - .4 * Math.min(1, Math.max(0, u - .5) / .65);
export const priceAt = (g, b, what) => base(g, b, what) * glut((g.use[b.key + what] || 0) / (wants(g, b)[what] || 1));
export const tileCost = (g, i, size) => { const x = i % N, z = i / N | 0, h = g.W.high(x + .5, z + .5); let s = 0; for (const [a, b] of [[1, 0], [0, 1]]) s = Math.max(s, Math.abs(g.W.high(x + .5 + a, z + .5 + b) - h)); const c = LINE.cost[size - 1] * (1 + s * 1.2) * (g.W.wet(x, z) ? 3 : 1) * (g.W.treeAt.has(i) ? 1.15 : 1), was = g.lines[i]; return was ? was >= size ? 0 : c - LINE.cost[was - 1] * .5 : c; };
const boosters = g => new Set(g.big.filter(b => b.t === 'boost').map(b => at(b.x, b.z)));
// How much of its size a pipe can carry after a climb. Each booster starts the count again.
export function climb(g, path, B = boosters(g)) { let low = null, was = null, up = 0, most = 0; for (const i of path) { const h = Math.max(0, g.W.high(i % N + .5, (i / N | 0) + .5)); if (B.has(i) || low == null) { up = 0; low = h; } else if (h > was) up += h - was; else up = Math.max(0, up - (was - h) * .5); most = Math.max(most, up); was = h; } return { up: most, f: Math.max(.2, 1 - Math.max(0, most - 1) * .13) }; }
// A plan for a pipeline that has not been built. path: tiles in order.
const tidy = (g, path) => [...new Set(path)].filter(i => canLay(g, i % N, i / N | 0));
export function quote(g, path, size) { path = tidy(g, path); const cost = Math.round(path.reduce((a, i) => a + tileCost(g, i, size), 0)), c = climb(g, path), new0 = path.filter(i => !g.lines[i]).length, wet = path.filter(i => g.W.wet(i % N, i / N | 0)).length; return { cost, len: path.length, km: +(path.length * .4).toFixed(1), up: c.up, cap: Math.round(LINE.cap[size - 1] * c.f), f: c.f, fresh: new0, wet }; }
const hidden = g => { const S = new Set(g.plots.filter(p => p.state === 'quiet').map(p => g.W.sites[p.k])); return s => S.has(s); };   // lands nobody talks of yet are in nobody's way
export const autoRoute = (g, a, b) => route(g.W, a, b, { cheap: i => g.lines[i], free: hidden(g), block: inRef(g) });
const inRef = g => { const S = new Set(); for (const b of g.big) if (b.t === 'refinery') for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) S.add(at(b.x + a, b.z + c)); return i => S.has(i); };
// Where boosters would have to stand for a line to carry nearly all it can.
export function boosts(g, path) { const B = boosters(g), out = []; for (let n = 0; n < 8; n++) { const c = climb(g, path, B); if (c.f > .86) break; let low = null, was = null, up = 0, put = null; for (const i of path) { const h = Math.max(0, g.W.high(i % N + .5, (i / N | 0) + .5)); if (B.has(i) || low == null) { up = 0; low = h; } else up = h > was ? up + h - was : Math.max(0, up - (was - h) * .5); was = h; if (up > 1.7) { put = i; break; } } if (put == null || B.has(put)) break; B.add(put); out.push(put); } return { at: out, cap: size => Math.round(LINE.cap[size - 1] * climb(g, path, B).f), cost: out.length * BIG.boost.cost }; }
export const canLay = (g, x, z) => inside(x, z) && !(g.W.solid.has(at(x, z)) && !g.lines[at(x, z)] && !hidden(g)(g.W.solid.get(at(x, z)))) && !g.big.some(b => b.t === 'refinery' && x >= b.x && x < b.x + 3 && z >= b.z && z < b.z + 3);
export function build(g, path, size) { path = tidy(g, path); if (!path.length) return 'Plan a line first'; const q = quote(g, path, size); if (!pay(g, q.cost)) return 'Not enough money'; for (const i of path) g.lines[i] = Math.max(g.lines[i] || 0, size); forget(g, g.plots.filter(p => p.state === 'quiet' && path.some(i => boxAt(site(g, p), i % N, i / N | 0)))); redo(g); got(g, 'line'); say(g, 'built', { path }); return null; }
export function unlay(g, i) { const b = g.big.find(b => i % N >= b.x && i % N < b.x + BIG[b.t].w && (i / N | 0) >= b.z && (i / N | 0) < b.z + BIG[b.t].d); if (b) { g.big = g.big.filter(o => o !== b); take(g, BIG[b.t].cost * .4, 'building'); } else if (g.lines[i]) { take(g, LINE.cost[g.lines[i] - 1] * .3, 'building'); delete g.lines[i]; } else return 'Nothing here'; redo(g); say(g, 'gone'); return null; }
export function noBig(g, t, x, z) {
  const B = BIG[t]; if (t !== 'boost' && !has1(g, t)) return 'Not yet'; if (!inside(x, z) || !inside(x + B.w - 1, z + B.d - 1)) return 'Off the map'; if (t === 'boost') return !g.lines[at(x, z)] ? 'Boosters go on a pipe' : g.big.some(b => b.x === x && b.z === z) ? 'There is one here' : null;
  for (let a = 0; a < B.w; a++) for (let b = 0; b < B.d; b++) { const no = taken(g, x + a, z + b), p = no === 'That land is taken' && plotAt(g, x + a, z + b); if (no && !(p && p.state === 'spot')) return no; } return null;
}
export const bigCost = (g, t, x, z) => t === 'boost' ? BIG.boost.cost : nice(BIG[t].cost + groundCost(g, x, z, BIG[t].w, BIG[t].d));
export function putBig(g, t, x, z) {
  const no = noBig(g, t, x, z); if (no) return no; if (!pay(g, bigCost(g, t, x, z))) return 'Not enough money'; if (t !== 'boost') { const o = { x, z, w: BIG[t].w, d: BIG[t].d }; forget(g, g.plots.filter(p => p.owner == null && (p.state === 'quiet' || p.state === 'spot') && over(site(g, p), o))); ground(g, o); }
  g.big.push({ id: g.next++, t, x, z, k: 1 }); if (t !== 'boost') reroad(g, { x, z, w: 3, d: 3 }); redo(g); got(g, 'put_' + t); say(g, 'big', { x, z, t }); return null;
}
export function raiseBig(g, id) { const b = g.big.find(b => b.id === id); if (!b || b.t !== 'refinery' || b.k >= 3) return 'This is the best there is'; if (!pay(g, BIG.refinery.up[b.k])) return 'Not enough money'; b.k++; g.mark++; say(g, 'up', {}); return null; }
export const PORT = [2.5e6, 5e6, 9e6];
export function buyPort(g) { if (!has1(g, 'port')) return 'Not yet'; if (g.port >= 3) return 'This is the best there is'; if (!pay(g, PORT[g.port])) return 'Not enough money'; g.port++; redo(g); got(g, 'port'); say(g, 'up', {}); return null; }

function grid(g) { if (g.grid) return g.grid; const L = places(g), by = new Map(), touch = new Map(); for (const o of L) { by.set(o.key, o); o.edge = []; for (let x = o.x - 1; x <= o.x + o.w; x++) for (let z = o.z - 1; z <= o.z + o.d; z++) if ((x < o.x || x >= o.x + o.w) !== (z < o.z || z >= o.z + o.d) && inside(x, z) && g.lines[at(x, z)]) { o.edge.push(at(x, z)); const t = touch.get(at(x, z)) || []; t.push(o.key); touch.set(at(x, z), t); } } return g.grid = { L, by, touch, ways: new Map(), B: boosters(g), size: g.lines }; }
// Shortest way from one place to every other along the pipes. A line may run on through another land of yours. ok(tile): leaves some pipes out.
function search(g, from, ok = null) {
  const G = grid(g), back = new Map(), Q = [], out = new Map(), go = (i, was) => { if (g.lines[i] && !back.has(i) && (!ok || ok(i))) { back.set(i, was); Q.push(i); } }; for (const i of from.edge) go(i, -1);
  for (let q = 0; q < Q.length; q++) { const i = Q[q], x = i % N, z = i / N | 0; for (const k of G.touch.get(i) || []) if (k !== from.key && !out.has(k)) { const p = [i], to = G.by.get(k); let b = back.get(i); while (b !== -1) { p.push(b); b = back.get(b); } p.reverse(); out.set(k, { to, path: p, f: climb(g, p, G.B).f }); if (to.kind === 'land') for (const j of to.edge) go(j, i); } if (x + 1 < N) go(i + 1, i); if (x) go(i - 1, i); if (z + 1 < N) go(i + N, i); if (z) go(i - N, i); } return out;
}
const ways = (g, from) => { const G = grid(g); if (!G.ways.has(from.key)) G.ways.set(from.key, search(g, from)); return G.ways.get(from.key); };
export const joined = (g, y) => [...ways(g, grid(g).by.get('y' + y.id)).values()].filter(w => w.to.kind !== 'land');
// Shares the oil out along the pipes a little at a time, always to the best price left. Everything is a day's worth.
const PART = 8;
function assign(g) {
  const G = grid(g), oils = new Float32Array(N * N), fuels = new Float32Array(N * N), spare = {}, sent = {}, full = {}, F = [], O = g.order, market = w => w.to.kind === 'town' || w.to.kind === 'port';
  for (const b of G.L) if (market({ to: b })) { const w = wants(g, b); for (const k in w) { const id = b.key + k; sent[id] = g.theirs?.[id] || 0; full[id] = w[k] || 1; spare[id] = Math.max(0, w[k] * 1.15 - sent[id]); } } if (O && O.town + 'oil' in spare) spare[O.town + 'oil'] += Math.max(0, O.need - O.got) / Math.max(5, O.days * .6);
  const price = (b, k) => base(g, b, k) * glut(sent[b.key + k] / full[b.key + k]) * (O && k === 'oil' && O.town === b.key ? 1.5 : 1), room = (w, load, wide) => { let m = 1e9; for (const i of w.path) m = Math.min(m, LINE.cap[g.lines[i] - 1] * w.f * wide - load[i]); return m; };
  const RF = new Map(G.L.filter(o => o.kind === 'refinery').map(o => [o, { o, in: 0, grade: 0, short: 0, W: [...ways(g, o).values()].filter(market), left: BIG.refinery.cap[o.b.k - 1] }])), ship = (from, w, q, what, y, load) => { for (const i of w.path) load[i] += q; let f = F.find(f => f.from === from && f.path === w.path && f.what === what); if (!f) F.push(f = { from, to: w.to, path: w.path, q: 0, what, y, size: g.lines[w.path[0]] || 1 }); f.q += q; return f; };
  const outlet = R => { let best = null; for (const w of R.W) { const q = Math.min(spare[w.to.key + 'fuel'], room(w, fuels, 2)), v = price(w.to, 'fuel'); if (q > .5 && (!best || v > best.v)) best = { w, q, v }; } return best; };
  for (const y of g.yards) {
    y.pipe = 0; y.gasOut = 0; y.tight = false; if (g.hold) continue; const o = G.by.get('y' + y.id); let left = y.stock / 8 + (y.rate || 0), W = [...ways(g, o).values()], tight = false; const all = left, part = Math.max(1, left / PART);
    if (y.gas > 0) { let gl = y.gas; for (const w of W.filter(w => w.to.kind === 'town').sort((a, b) => base(g, b.to, 'gas') - base(g, a.to, 'gas'))) { const id = w.to.key + 'gas', q = Math.min(gl, spare[id]); if (q > 0) { spare[id] -= q; gl -= q; y.gasOut += q; F.push({ from: o, to: w.to, path: w.path, q, what: 'gas', y, ghost: true }); } } }
    for (let turn = 0; turn < 3 && left > .5; turn++) {
      for (let n = 0; n < 40 && left > .5; n++) { let best = null; for (const w of W) { if (w.to.kind === 'land') continue; const R = RF.get(w.to), out = R && outlet(R); if (R && !out) { if (R.left > .5 && R.W.length) R.short = Math.max(R.short, Math.min(left, R.left)); continue; } const s = R ? Math.min(R.left, out.q) : spare[w.to.key + 'oil']; if (s <= .5) continue; const r = room(w, oils, 1); if (r <= .5) { tight = true; continue; } const v = R ? out.v * (y.grade * .3 + .7) : price(w.to, 'oil') * y.grade; if (!best || v > best.v) best = { v, w, R, out, q: Math.min(left, part, s, r) }; }
        if (!best) break; const { w, R, out, q } = best; ship(o, w, q, 'oil', y, oils); y.pipe += q; left -= q; if (R) { R.left -= q; R.in += q; sent[out.w.to.key + 'fuel'] += q; spare[out.w.to.key + 'fuel'] -= q; const f = ship(R.o, out.w, q, 'fuel', undefined, fuels); f.sum = (f.sum || 0) + q * y.grade; } else { sent[w.to.key + 'oil'] += q; spare[w.to.key + 'oil'] -= q; } }
      // The short way is full: is there another line that goes round it?
      if (!tight || left < all * .03) break; const shut = new Set(); for (const w of W) for (const i of w.path) if (LINE.cap[g.lines[i] - 1] * w.f - oils[i] <= .5) shut.add(i); const more = shut.size ? [...search(g, o, i => !shut.has(i)).values()] : []; if (!more.length) break; W = more;
    } y.tight = tight && left > all * .03;
  }
  for (const f of F) if (f.what === 'fuel') { f.grade = f.sum / f.q; delete f.sum; } for (const R of RF.values()) { R.o.b.rate = R.in; R.o.b.stuck = R.short; } g.flows = F.sort((a, b) => (a.what === 'fuel') - (b.what === 'fuel'));
}

// ---- Time ----
export const priceNow = g => g.price;
const EVENTS = [
  { t: 'Trouble at sea far away', s: 'Oil is dear everywhere', by: 1.45, days: 70 }, { t: 'A cold winter', s: 'Everybody burns more oil', by: 1.25, days: 60 }, { t: 'Huge new field found abroad', s: 'There is oil to spare', by: .72, days: 80 }, { t: 'Factories slow down', s: 'Oil sells for less', by: .8, days: 70 }, { t: 'New car plant opens', s: 'People drive more', by: 1.3, days: 75 }, { t: 'Storm on the coast', s: 'No ships can leave the dock', by: 1.08, days: 25, shut: true },
  { t: 'Oil prices collapse', s: 'Everybody is selling and nobody is buying. Hold on to your money', by: .52, days: 120 }, { t: 'War abroad', s: 'Oil is scarce and very dear', by: 1.65, days: 80 }, { t: 'Oil countries pump more', s: 'The world is full of oil', by: .64, days: 110 }, { t: 'A warm winter', s: 'Nobody heats much', by: .8, days: 60 }, { t: 'A long strike at sea', s: 'Ships wait in the harbours, oil at home is cheaper', by: .74, days: 60 }, { t: 'Oil countries pump less', s: 'They agreed to push the price up', by: 1.4, days: 100 }, { t: 'Cars use less fuel', s: 'People need less oil than last year', by: .84, days: 90 },
];
const ROYALTY = .125;   // what the landowner and the state take of everything sold
export function tick(g, dt) {
  if (g.sale || g.over || dt <= 0) return; const d = dt / DAY; g.t += d; const r = () => hash(Math.floor(g.t * 40), g.seed, ++g.out); let made = 0;
  g.wob += (r() - .5) * d * 2.4 - g.wob * d * .025; g.wob = Math.max(-13, Math.min(14, g.wob)); g.lean = (g.lean || 1) + ((g.trend?.by || 1) - (g.lean || 1)) * Math.min(1, d * .09); g.price = Math.max(14, (47 + g.wob + 9 * Math.sin(g.t / 190 + g.seed)) * g.lean); if (g.trend && (g.trend.days -= d) <= 0) { g.trend = null; g.shut = false; }
  if (Math.floor(g.t / 5) !== Math.floor((g.t - d) / 5)) { g.prices.push(Math.round(g.price * 10) / 10); if (g.prices.length > 146) g.prices.shift(); }
  for (const c of [...g.crews]) { if (g.t >= c.end) { const p = plot(g, c.plot); g.crews = g.crews.filter(o => o !== c); if (!p) continue; home(g, c); const y = p.owner === 0 && g.yards.find(y => y.id === p.id); if (y && c.n > 1 && c.n < 4) reveal(y, y.G.C / 2, 99, 1); if (y && c.n === 4) { if (p.sure[c.k] === 'water') y.wet = [...new Set([...(y.wet || []), c.k])]; seePocket(y, c.k); } got(g, 'scan'); g.mark++; say(g, 'back', { plot: p.id, n: c.n, shape: c.k }); } } planes(g);
  for (const y of g.yards) produce(g, y, d);
  g.tock = (g.tock || 0) + d; if (g.tock > 1 || g.redo) { g.tock = 0; g.redo = 0; assign(g); } let sold = 0; const now = {}, came = {}, add = (b, what, q, grade, less = 0) => { const k = b.key + what, v = q * d * Math.max(0, priceAt(g, b, what) * grade * (1 + .07 * skill(g, 'deal')) - less); if (what !== 'gas') sold += q; now[k] = (now[k] || 0) + q; made += v; g.sold += q * d; if (g.order && g.order.town === b.key && what === 'oil') { g.order.got += q * d; } return v; };
  if (!g.hold) for (const f of g.flows) { if (f.what === 'gas') add(f.to, 'gas', f.q, 1); else if (f.y) { const q = Math.min(f.q, f.y.stock / d); f.y.stock = Math.max(0, f.y.stock - q * d); f.y.sold += q * d; f.live = q; if (f.to.kind === 'refinery') came[f.to.key] = (came[f.to.key] || 0) + q; else add(f.to, 'oil', q, f.y.grade); } else { const all = f.from.b.rate; if (all > 0) add(f.to, 'fuel', f.q * Math.min(1, (came[f.from.key] || 0) / all), f.grade * .3 + .7); } }
  // Trucks take what the pipes do not.
  for (const y of g.yards) { const b = unit(y, 'bay'), p = plot(g, y.id), t = g.W.towns[p.town], spare = Math.max(0, y.stock / 6 + (y.rate || 0) - y.pipe), q = g.hold || !b ? 0 : Math.min(UNITS.bay.rate[b.k - 1] * (p.stormy ? 0 : p.sea ? .6 : 1), spare, y.stock / d); if (b) { b.rate = q; } y.truck = q; if (q > 0) { y.stock = Math.max(0, y.stock - q * d); y.sold += q * d; add({ ...t, key: 't' + t.k, kind: 'town' }, 'oil', q, y.grade, p.sea ? 14 : 5 + (p.road.length || 30) * .22); } }
  const H = hardOf(g).cost, cost = { running: 0, wages: (650 + 380 * g.yards.length ** 1.25 + 250 * g.tools.crews + wages(g)) * H, rent: 0, pipes: 0, interest: g.debt * (.15 - .05 * skill(g, 'deal')) / YEAR }; for (const y of g.yards) { cost.rent += 240 * 1.45 ** (y.level - 1) * H; for (const u of y.units) cost.running += UNITS[u.t].run[u.k - 1] * 1.1 * H * (y.rate > 0 || y.stock > 1 ? 1 : .25) + (u.frack || 0) * 120; cost.running += (y.flood?.length || 0) * 700 * H; }
  for (const b of g.big) cost.running += BIG[b.t].run * (b.k || 1) * 1.1 * H; cost.running += g.port * 4000 * H; for (const i in g.lines) cost.pipes += [0, 9, 15, 26][g.lines[i]] * H; const deal = dealDay(g, sold) * d, cut = Math.max(0, made) * g.share, tax = made * ROYALTY; let out = 0; for (const k in cost) { out += cost[k] * d; if (cost[k]) spend(g, cost[k] * d, k); } if (made) take(g, made, 'sales'); if (tax) spend(g, tax, 'royalty'); if (cut) spend(g, cut, 'share'); if (deal) take(g, deal, 'deal');
  const net = made + deal - tax - cut - out; g.cost = cost; g.day = (g.day || 0) + (net / d - (g.day || 0)) * Math.min(1, d * .12); g.flowIn = (g.flowIn || 0) + ((made - tax - cut) / d - (g.flowIn || 0)) * Math.min(1, d * .12); booksDay(g, d); leaks(g, d, r); storms(g, d, r); peopleDay(g, d, r);
  g.theirs = {}; for (const [k, R] of g.rivals.entries()) theirs(g, k + 1, R, d); rivalWar(g, d, r); for (const t of g.W.towns) { const k = 't' + t.k + 'oil'; if (g.theirs[k]) g.theirs[k] = Math.min(g.theirs[k], t.pop * EAT * grown(g) * (g.war?.town === 't' + t.k ? .9 : MOST)); } for (const k in { ...g.use, ...g.theirs }) if (!now[k]) now[k] = 0; for (const k in now) g.use[k] = (g.use[k] || 0) + (now[k] + (g.theirs?.[k] || 0) - (g.use[k] || 0)) * Math.min(1, d * .08);
  g.rate = g.yards.reduce((a, y) => a + (y.rate || 0), 0); g.best = Math.max(g.best, g.rate);
  const o = g.order; if (o) { if (o.got >= o.need) { take(g, o.pay, 'sales'); g.order = null; g.quiet = g.t; got(g, 'order'); say(g, 'prize', { v: o.pay }); } else if ((o.days -= d) <= 0) { g.order = null; g.quiet = g.t; say(g, 'late'); } }
  if (g.sold > 3000 && !g.order && g.t - g.quiet > 34 && !g.yards.some(y => wells(y).some(w => w.broken)) && r() < d * .045) { const v = r(); g.quiet = g.t; if (v < (GOALS[g.goal]?.order ? .9 : .3) && g.rate > 40 && !g.trend) { const L = g.W.towns.filter(t => g.flows.some(f => f.to.key === 't' + t.k) || g.yards.some(y => y.truck > 0 && plot(g, y.id).town === t.k)), t = L[Math.floor(r() * L.length)]; if (t) { const need = nice(g.rate * 22); g.order = { town: 't' + t.k, name: t.name, need, got: 0, days: 75, pay: nice(need * g.price * .22) }; say(g, 'order'); } } else if (v < .72 && !g.trend) { const L = EVENTS.filter(e => (!e.shut || g.port) && !g.past?.includes(e.t)), e = L[Math.floor(r() * L.length)]; g.past = [e.t, ...(g.past || [])].slice(0, 3); g.trend = { by: e.by, days: e.days, title: e.t }; g.shut = !!e.shut; tell(g, e.t, e.s); say(g, e.by > 1 ? 'bell' : 'low'); } else if (r() < [0, 1, .6, .15][g.tools.fix] * (1 - .5 * skill(g, 'eng'))) { const L = g.yards.flatMap(y => wells(y).filter(w => w.rate > 0).map(w => [y, w])); if (L.length) { const [y, w] = L[Math.floor(r() * L.length)]; w.broken = 30; say(g, 'broke', { w: w.id, plot: y.id, name: y.name }); } } }
  if (g.t >= g.saleAt) { if (!g.lots.some(id => plot(g, id).owner == null || plot(g, id).fire)) endLess(g); else if (g.t > g.saleAt + 45 && g.yards.length) { openSale(g); endSale(g); g.called = false; tell(g, 'The land sale went on without you'); } else if (!g.called) { g.called = true; say(g, 'called'); } }
  goals(g);
  // In the red the bank waits a while. Then it closes the company, and the game is over.
  if (g.cash < 0) { if (!g.red) say(g, 'poor'); g.red = (g.red || 0) + d; if (g.red > hardOf(g).wait) { g.over = ending(g); tell(g, 'The bank has closed your company'); say(g, 'over'); } } else g.red = Math.max(0, (g.red || 0) - d * 3);
}
export const canSale = g => !g.sale && g.t >= g.saleAt && g.lots.length > 0, early = g => g.round === 1 && !g.sale && !g.crews.length;
export function goSale(g) { if (g.sale) return null; if (!canSale(g) && !early(g)) return 'Not yet'; g.called = false; const no = openSale(g); if (no) { g.round++; endLess(g); } return no; }
const endLess = g => { g.sale = { lots: [], live: null, purse: [0, 0, 0] }; g.round--; endSale(g); };
// Oil slowly seeps back into a pocket that is less than half full, so an old land never quite stops giving.
const SEEP = .0005;
function produce(g, y, d) {
  const G = y.G, back = {}, tank = unit(y, 'tank'), hold = UNITS.tank.hold[tank.k - 1], C = unit(y, 'clean'), room = Math.max(0, hold - y.stock) / d; let all = 0, wet = 0, gas = 0; const L = []; for (const w of wells(y)) { if (w.gush > 0) w.gush -= d * DAY; if (w.fire > 0 && (w.fire -= d * DAY) <= 0) say(g, 'out', { w: w.id, plot: y.id }); if (w.broken && g.tools.fix > 1 && (w.broken -= d * 8) <= 1) { w.broken = 0; spend(g, mendCost(y, w), 'repairs'); say(g, 'mended', { w: w.id, plot: y.id }); } const F = flowOf(g, y, w), s = F.oil + F.water, q = Math.min(s, UNITS.well.rate[w.k - 1]); w.can = s; w.rate = 0; w.gasRate = 0; w.why = plot(g, y.id).stormy ? 'storm' : w.broken ? 'broken' : w.fire > 0 ? 'fire' : !s && !F.gas ? w.hit ? 'dry' : 'drill' : null; if (w.why) continue; w.gasRate = F.gas; if (F.gas) { gas += F.gas; const L = (w.gas || []).filter(k => y.left[k] > 0); for (const k of L) y.left[k] = Math.max(0, y.left[k] - Math.min(1, (y.gasOut || 0) / Math.max(1, y.gas || 0)) * F.gas * d / L.length); } if (s) L.push({ w, F, q, s }); all += q; }
  const f = all > room ? room / all : 1; let oil = 0; for (const { w, F, q, s } of L) { w.rate = q * f; if (f < .9) w.why = 'full'; const o = q * f * F.oil / s; oil += o; wet += q * f - o; for (const k in F.by) y.left[k] = Math.max(0, y.left[k] - o * d * F.by[k] / F.oil); }
  const cl = C ? Math.min(oil + wet, UNITS.clean.rate[C.k - 1]) : 0, sh = oil + wet ? cl / (oil + wet) : 0; if (C) { C.rate = cl; g.got.cleaned = (g.got.cleaned || 0) + cl * d; } const inn = oil * sh + (oil + wet) * (1 - sh), val = oil * sh + .7 * oil * (1 - sh); if (inn > 0) { y.grade = (y.stock * y.grade + val * d) / (y.stock + inn * d); y.stock += inn * d; } y.gas = gas; y.rate = oil; for (const w of wells(y)) for (const k of w.hit || []) back[k] = 1; for (const k in back) { const all = G.pockets[k].bbl * .5; if (y.left[k] < all) y.left[k] += d * all * SEEP * (1 - y.left[k] / all); }
  tank.in = [y.grade < .9 ? y.stock : 0, 0, y.grade >= .9 ? y.stock : 0]; rival(g, y, d);
}
export const mendCost = (y, w) => nice(1.4e4 * w.k * 1.25 ** (y.level - 1));
export function mend(g, y, id) { const w = y.units.find(u => u.id === id); if (!w?.broken) return 'It works'; if (!pay(g, mendCost(y, w), 'repairs')) return 'Not enough money'; w.broken = 0; g.quiet = g.t; say(g, 'mended', { w: id, plot: y.id }); return null; }
export function cap(g, id) { const y = yard(g), w = y.units.find(u => u.id === id); if (!(w?.gush > 0)) return 'Nothing to cap'; w.gush = 0; const v = nice(1.5e4 * y.level); take(g, v); got(g, 'cap'); say(g, 'prize', { v, w: id }); return null; }
export function douse(g, id) { const w = yard(g).units.find(u => u.id === id); if (!(w?.fire > 0)) return 'No fire'; w.fire -= 1.5; if (w.fire <= 0) say(g, 'out', { w: id }); return null; }

// ---- Rivals ----
// They drill what they win, sell to the same towns, and go under when they pay too much for dry land.
function sellUp(g, k, L, why = 'is short of money') { const p = g.plots.filter(p => p.owner === k).sort((a, b) => (b.works || 0) - (a.works || 0) || a.level - b.level)[0]; if (!p) return; p.fire = k; p.ask = nice(p.works == null ? asks(p) : worth(p) * .3 * (1 - (p.out || 0)) + 1e5); if (!L.includes(p)) L.push(p); g.rivals[k - 1].low = 0; g.rivals[k - 1].sales = (g.rivals[k - 1].sales || 0) + 1; tell(g, `${who(k)} ${why}`, `${p.name} goes into the next land sale${p.works ? ', pumps and all' : ''}.`, p.id); }
function theirs(g, k, R, d) {
  if (R.state !== 'up') { R.rate = 0; return; } R.rate = 0; const T = g.theirs; for (const p of g.plots) if (p.owner === k) { if (p.works == null && g.t >= p.starts) { p.works = p.good ? 1 : 0; R.cash -= 5e5; g.mark++; tell(g, p.good ? `${who(k)} struck oil at ${p.name}` : `${who(k)} drilled a dry hole at ${p.name}`, '', p.id); } if (p.works) { const all = rock(p).bbl; p.out = (p.out || 0) + d * .0006 * (1 - (p.out || 0) / .7); const q = Math.min(all * .0009, 130 * 1.32 ** (p.level - 1) * (1 + p.good * .4)) * (1 - p.out) ** .5 * (1 + g.t / 2600) * RIVALS[k - 1].size; R.rate += q; const s = site(g, p), t = p.town ??= g.W.towns.map(t => ({ k: t.k, d: Math.hypot(t.x - s.x, t.z - s.z) })).sort((a, b) => a.d - b.d)[0].k; T['t' + t + 'oil'] = (T['t' + t + 'oil'] || 0) + q; } }
  const top = (500 + g.t * .95) * RIVALS[k - 1].size; if (R.rate > top) R.rate = top * (R.rate / top) ** .4;   // big companies get slow
  R.cash += d * (R.rate * g.price * .35 - 1500 - 900 * g.plots.filter(p => p.owner === k).length - Math.max(0, R.cash - 4e6) * .002); if (R.cash < 0) R.low += d; else R.low = Math.max(0, R.low - d);
  if (R.low > 60 && !g.plots.some(p => p.owner === k && p.works)) { R.cash = 1.2e6 * RIVALS[k - 1].nerve; R.low = 0; }   // only dry holes so far: its bank gives it another go
  else if (R.low > 60 && !g.plots.some(p => p.fire === k)) { const L = []; sellUp(g, k, L); for (const p of L) if (!g.lots.includes(p.id)) g.lots.push(p.id); g.mark++; }
  if (R.cash < -4e6 || R.low > 150) { R.state = 'gone'; for (const p of g.plots) if (p.owner === k) { p.owner = null; p.fire = 0; p.by = []; p.state = 'rumour'; p.ask = nice(p.works == null ? asks(p) : worth(p) * .2 * (1 - (p.out || 0)) + 1e5); if (g.lots.length < 6 && !g.lots.includes(p.id)) g.lots.push(p.id); } g.mark++; tell(g, `${who(k)} has gone under`, 'Its lands are for sale.'); }
}
export const table = g => [{ k: 0, name: 'You', rate: g.rate || 0, lands: g.yards.length, color: MINE }, ...RIVALS.map((R, k) => ({ k: k + 1, name: R.name, color: R.color, rate: g.rivals[k].rate, lands: g.plots.filter(p => p.owner === k + 1).length, gone: g.rivals[k].state !== 'up' }))].sort((a, b) => b.rate - a.rate);
// A rival with land close by drills sideways into your oil. Only one at a time, with a long rest after it, and never while something else goes on.
const REST = 150, STAY = 40, FREE = 90, stopRival = (g, y) => { const V = y.rival; V.state = 'stopped'; V.t = 0; take(g, V.prize = nice(9e4 * 1.5 ** (y.level - 1))); got(g, 'block'); say(g, 'blocked', { v: V.prize, plot: y.id }); };
function rival(g, y, d) {
  const G = y.G, V = y.rival; if (!V) {
    if (g.goal < 6 || g.t - y.since < FREE || y.beat > 1 || y.look && g.t < y.look || g.raid != null && g.t - g.raid < REST || g.order || g.yards.some(o => o.rival || wells(o).some(w => w.broken || w.fire > 0))) return; y.look = g.t + 20;
    const s = site(g, plot(g, y.id)), n = g.plots.filter(p => p.owner > 0 && g.rivals[p.owner - 1].state === 'up').map(p => ({ p, o: site(g, p) })).map(o => ({ ...o, d: Math.hypot(o.o.x - s.x, o.o.z - s.z) })).sort((a, b) => a.d - b.d)[0]; if (!n || n.d > 15 || hash(y.id, Math.floor(g.t / 20), g.seed) > .4) return;
    const side = n.o.x < s.x ? 0 : 1, L = G.pockets.map((p, k) => ({ p, k })).filter(({ p, k }) => p.kind === 'oil' && y.left[k] > p.bbl * .4 && wells(y).some(w => w.hit?.includes(k))).sort((a, b) => side ? b.p.x - a.p.x : a.p.x - b.p.x)[0]; if (!L) return; y.rival = { who: n.p.owner, side, r: Math.min(L.p.water - 1, Math.round(L.p.y)), k: L.k, len: 1, t: 0, state: 'dig', took: 0 }; say(g, 'rival', { who: n.p.owner, plot: y.id, name: y.name }); return;
  }
  const c = V.side ? G.C - 1 - V.len : V.len; V.t += d; if (g.rivals[V.who - 1].state !== 'up' && V.state !== 'stopped') { V.state = 'stopped'; V.t = 0; }
  if (V.state === 'dig') { if (V.t < 3.6) return; V.t = 0; if (pipeAt(y, c, V.r) || pipeAt(y, c, V.r - 1) && pipeAt(y, c, V.r + 1)) return stopRival(g, y); if (++V.len > G.C - 2) { V.state = 'stopped'; return; } if (G.pid[G.at(c, V.r)] === V.k && (V.in = (V.in || 0) + 1) > 1) { V.state = 'take'; say(g, 'stolen', { who: V.who, plot: y.id, name: y.name }); } }
  else if (V.state === 'take') { const q = Math.min(y.left[V.k], d * 70 * 1.5 ** (y.level - 1)); y.left[V.k] -= q; V.took += q; g.rivals[V.who - 1].cash += q * 25; if (y.left[V.k] <= 0 || V.t > STAY) { V.state = 'stopped'; V.t = 0; tell(g, `${who(V.who)} has left ${y.name}`, `It took ${Math.round(V.took / 100) * 100} barrels.`, y.id); } }
  else if (V.t > 12) { y.beat++; y.rival = null; y.since = g.raid = g.t; }
}
// A new piece of hole that touches the rival's pipe, or gets into the row in front of a rival who is taking oil, ends it at once.
const crosses = (y, c, r) => { const V = y.rival, n = V && (V.side ? y.G.C - 1 - c : c); return V && V.state !== 'stopped' && (Math.abs(r - V.r) < 2 && n <= V.len || V.state === 'take' && r === V.r); };
export const rivalCells = (y, V = y.rival) => V ? Array.from({ length: V.len }, (_, k) => [V.side ? y.G.C - 1 - k : k, V.r]) : [];

// ---- Money from others ----
export const worthOf = g => Math.max(0, g.cash - g.debt + g.yards.reduce((a, y) => a + y.left.reduce((b, v, k) => b + (y.G.pockets[k].kind === 'oil' && wells(y).some(w => w.hit?.includes(k)) ? v * 4 : 0), 0) + y.units.reduce((b, u) => b + UNITS[u.t].cost * u.k * .5, 0), 0) + g.big.reduce((a, b) => a + BIG[b.t].cost * .5, 0));
export const credit = g => Math.max(0, nice(5e5 + worthOf(g) * .3) - g.debt), LOAN = g => nice(Math.max(2.5e5, Math.min(credit(g), 3e5 * 1.5 ** Math.max(0, g.round - 1))));
export function borrow(g) { const c = Math.min(LOAN(g), credit(g)); if (c < 5e4) return 'The bank will not lend you more'; g.cash += c; g.debt += c; say(g, 'prize', { v: c }); return null; }
export function repay(g) { const c = Math.min(g.debt, Math.max(0, g.cash), Math.max(LOAN(g), 2.5e5)); if (c <= 0) return 'Nothing to pay back'; g.cash -= c; g.debt -= c; if (g.debt < 1) g.debt = 0; return null; }
const partOf = g => nice(2e5 + Math.max(0, worthOf(g)) * .2);
export const stake = (g, x, z) => x == null ? partOf(g) : stakeSpot(g, x, z);   // stake(g): what an investor pays for a part. stake(g, x, z): put your pegs in the ground there
export function investor(g) { if (!has1(g, 'invest')) return 'Not yet'; if (g.share >= .6) return 'Nobody will buy more'; const v = stake(g); g.cash += v; g.share = +(g.share + .2).toFixed(2); g.mark++; got(g, 'invest'); say(g, 'prize', { v }); return null; }
export function buyBack(g) { if (!g.share) return 'It is all yours'; const v = nice(stake(g) * 1.5); if (!pay(g, v)) return 'Not enough money'; g.share = +(g.share - .2).toFixed(2); say(g, 'up', {}); return null; }

// ---- Goals: one at a time, each one opens something or pays ----
const count = k => (g => [g.got[k] || 0, 1]), beat = k => (g => [Math.min(k, table(g).findIndex(o => o.k === 0) < 0 ? 0 : table(g).slice(table(g).findIndex(o => o.k === 0) + 1).length * ((g.rate || 0) > 0)), k]), rate = q => (g => [Math.min(q, g.rate || 0), q]);
const flowing = (g, what) => g.flows.reduce((a, f) => a + (f.what === what ? f.q : 0), 0), townsJoined = g => { const S = new Set(); for (const y of g.yards) for (const w of joined(g, y)) if (w.to.kind === 'town') S.add(w.to.key); return S.size; };
export const GOALS = [
  { say: 'Send your crew to check a rumour', of: count('scan'), pay: 25000, tool: 'pin' }, { say: 'Win land at the sale', of: count('land'), pay: 50000, tool: 'sale' }, { say: 'Put a pump on your land', of: count('put_well'), pay: 25000, tool: 'well' }, { say: 'Drill down and strike oil', of: count('strike'), pay: 50000 }, { say: 'Lay a pipeline to a town', of: g => [flowing(g, 'oil') > 1 ? 1 : 0, 1], pay: 100000, tool: 'line', gives: 'clean' },
  { say: 'Add a cleaner, clean oil sells for more', of: count('put_clean'), pay: 40000, tool: 'clean' }, { say: 'Bring up 200 barrels a day', of: rate(200), pay: 80000, gives: 'tools' }, { say: 'Win a second land', of: g => [Math.min(2, g.yards.length), 2], pay: 80000, gives: 'people' }, { say: 'Buy a better tool', of: count('tool'), pay: 60000, tool: 'tools' }, { say: 'Bring up 500 barrels a day', of: rate(500), pay: 120000, gives: 'deal' },
  { say: 'Fill a big order', order: true, of: count('order'), pay: 120000, gives: 'invest' }, { say: 'Join your pipes to a second town', of: g => [Math.min(2, townsJoined(g)), 2], pay: 120000, tool: 'line' }, { say: 'Overtake a rival', of: beat(1), pay: 200000, tool: 'co', gives: 'refinery' }, { say: 'Bring up 1,000 barrels a day', of: rate(1000), pay: 200000 }, { say: 'Build a refinery on your pipeline', of: g => [flowing(g, 'fuel') > 0 ? 1 : 0, 1], pay: 200000, tool: 'refinery', gives: 'gas' },
  { say: 'Make 150 barrels of fuel a day', of: g => [Math.min(150, flowing(g, 'fuel')), 150], pay: 150000 }, { say: 'Overtake two rivals', of: beat(2), pay: 250000, gives: 'port' }, { say: 'Build the dock and sell abroad', of: count('port'), pay: 250000, tool: 'port' }, { say: 'Bring up 2,000 barrels a day', of: rate(2000), pay: 500000 },
  { say: 'Overtake four rivals', of: beat(4), pay: 750000 }, { say: 'Overtake them all', of: beat(5), pay: 1250000, gives: 'won' }, { say: 'Bring up 5,000 barrels a day', of: rate(5000), pay: 1250000 }, { say: 'Own ten lands', of: g => [Math.min(10, g.yards.length), 10], pay: 1250000 }, { say: 'Bring up 8,000 barrels a day', of: rate(8000), pay: 2500000 }, { say: 'Bring up 10,000 barrels a day', of: rate(10000), pay: 5000000 },
];
export function goals(g) { const G = GOALS[g.goal]; if (!G) return; const [a, b] = G.of(g); if (a >= b) { take(g, G.pay); g.goal++; if (G.gives) g.open[G.gives] = 1; if (G.gives === 'won') g.won = true; say(g, 'goal', { v: G.pay, say: G.say, gives: G.gives }); } }
