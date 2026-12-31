// The rules of the game. Nothing here draws anything. A game is plain data; what a yard's rock looks like is made again from its seed.
import { makeLand, levelOf, rng, hash, KINDS, ROCK, GRANITE } from './ground.js';
export { levelOf, GRANITE, ROCK } from './ground.js';

export const DAY = 10;   // seconds
export const UNITS = {
  well: { name: 'Pump', w: 1, d: 2, cost: 18e3, rate: [10, 17, 29, 50, 85], does: 'lifts' },
  clean: { name: 'Cleaner', w: 2, d: 2, cost: 26e3, rate: [14, 25, 44, 78, 140], does: 'cleans' },
  tank: { name: 'Tank', w: 2, d: 2, cost: 9e3, hold: [400, 900, 2000, 4400, 9500], does: 'holds' },
  bay: { name: 'Truck stop', w: 2, d: 2, cost: 12e3, rate: [16, 28, 50, 88, 155], load: [90, 170, 320, 600, 1100], does: 'loads' },
};
export const PIPE = { cost: 400, cap: [18, 40, 90, 200] };
// Bought once for the whole company.
export const TOOLS = {
  bit: { name: 'Drill bit', cost: [0, 40e3, 120e3, 380e3], say: ['', 'Drills faster', 'Goes through granite', 'Fastest there is'] },
  hole: { name: 'Well pipe', cost: [0, 45e3, 150e3, 480e3], say: ['', 'More oil from every hole', 'Even more oil from every hole', 'The widest there is'] },
  scan: { name: 'Thumper', cost: [0, 30e3, 90e3, 280e3], say: ['', 'Tells oil from gas', 'Wider and deeper', 'Sees everything below'] },
  pipe: { name: 'Yard pipe', cost: [0, 35e3, 140e3, 520e3], say: ['', 'Carries twice as much', 'Four times as much', 'Ten times as much'] },
  crew: { name: 'Repair crew', cost: [0, 50e3, 160e3], say: ['', 'Mends breaks for you', 'Things hardly ever break'] },
};
export const RIVALS = [{ name: 'Halloran', nerve: 1.12, color: '#d8432f' }, { name: 'Meridian', nerve: 1, color: '#3f6fd8' }, { name: 'Bluestem', nerve: .88, color: '#8a4fc4' }];
export const nice = v => { const m = 10 ** Math.max(3, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.max(1000, Math.round(v / m) * m); };
export const rankCost = (t, k) => nice(UNITS[t].cost * 1.5 * 2.15 ** (k - 1)), maxRank = g => Math.min(5, 1 + g.yards.length + (g.goal >= 8 ? 1 : 0));

// ---- Starting and saving ----
const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: false });
export function newGame(seed = 1) { const g = { v: 1, seed, next: 1, cash: 160e3, t: 0, price: 50, wob: 0, yards: [], cur: null, tools: { bit: 1, hole: 1, scan: 1, pipe: 1, crew: 1 }, sold: 0, goal: 0, got: {}, round: 0, sale: null, saleAt: 0, order: null, jump: null, quiet: 0, bank: 0, out: 0 }; hide(g, 'ev', []); openSale(g); return g; }
export const save = g => JSON.stringify(g);
export function load(s) { const g = JSON.parse(s); if (g.v !== 1) throw Error('old save'); hide(g, 'ev', []); g.yards.forEach(wake); g.sale?.lots.forEach(wakeLot); return g; }
const wakeLot = l => { hide(l, 'G', makeLand(l)); return l; };
function wake(y) { hide(y, 'G', makeLand(y)); hide(y, 'net', null); hide(y, 'mark', 1); return y; }
export const say = (g, k, o = {}) => { g.ev.push({ k, ...o }); };   // for the screen: sounds, coins, sparks
export const yard = g => g.yards.find(y => y.id === g.cur);
export const pay = (g, c) => { if (c > g.cash) return false; g.cash -= c; return true; };

// ---- The land sale ----
const NAMES = ['Miller', 'Hawk Ridge', 'Old Mill', 'Twin Oaks', 'Red Barn', 'Coyote', 'Pine Hollow', 'Larkin', 'Dry Gulch', 'Eagle Bend', 'Lonesome', 'Fox Run', 'Silver Creek', 'Long Meadow', 'Windmill', 'Crow Hill', 'Mercer', 'Three Pines', 'Dutton', 'Sutter'];
export const TALES = ['Ducks leave the pond with sticky feathers', 'The well water tastes of oil', 'A rainbow film floats on the creek', 'Something black oozes from the bank', 'An old driller winks and says nothing', 'The road crew dug up black sand', 'The cows will not drink here'];
export const LOOKS = 3;
export function openSale(g) {
  g.round++; const r = rng(g.seed * 131 + g.round * 17), lvl = g.round, used = new Set(g.yards.map(y => y.name)), names = NAMES.filter(n => !used.has(n)), tales = [...TALES]; const goods = g.round === 1 ? [2, 1, 1, 1, 0, 0] : [2, 2, 1, 1, 0, 0]; for (let k = 5; k > 0; k--) { const j = r.int(0, k); [goods[k], goods[j]] = [goods[j], goods[k]]; }
  const lots = goods.map((good, k) => { const l = wakeLot({ id: g.next++, seed: r.int(1, 1e9), level: lvl, good, kind: lvl === 1 && k < 2 ? 'prairie' : r.pick(KINDS), name: names.splice(r.int(0, names.length - 1), 1)[0], tale: tales.splice(r.int(0, tales.length - 1), 1)[0], sealed: k % 3 === 1, looked: false, done: false, who: 0, price: 0 }); l.ask = nice(worth(l) * r.in(.16, .34) + 8e3 * 1.9 ** (lvl - 1)); l.by = RIVALS.map((_, i) => i + 1).filter(() => r() < (good ? .5 : .25)); return l; });
  g.sale = { round: g.round, lots, looks: LOOKS, open: false, live: null, purse: RIVALS.map(R => nice(200e3 * R.nerve * 1.95 ** (lvl - 1))) }; say(g, 'sale'); return g.sale;
}
// What a land is worth to somebody who knows it. Dry land is worth a guess.
const worth = l => (l.good ? l.G.bbl : 12000 * l.level) * 3.3;
export const lot = (g, id) => g.sale?.lots.find(l => l.id === id);
export function look(g, id) { const l = lot(g, id); if (!l || l.looked || l.done) return 'Already looked'; if (g.sale.open) return 'The sale has started'; if (!g.sale.looks) return 'No looks left'; g.sale.looks--; l.looked = true; say(g, 'thump'); return null; }
export function goSale(g) { if (!g.sale || g.sale.open) return 'No sale'; g.sale.open = true; return null; }
export function goLot(g, id) {
  const S = g.sale, l = lot(g, id); if (!S?.open || S.live || !l || l.done) return 'Not for sale'; const r = rng(l.seed + 5), lim = {};
  RIVALS.forEach((R, k) => { const been = l.by.includes(k + 1), v = Math.min(S.purse[k], worth(l) * (been ? l.good ? 1.15 : r() < .35 ? .8 : .1 : .62) * R.nerve * Math.exp(r.norm() * .3) * .62); if (v >= l.ask) lim[k + 1] = nice(v); });
  S.live = { id, price: l.ask, lead: null, lim, log: [], sealed: l.sealed, done: false, n: 0 }; return null;
}
export const step = v => nice(v * .13), nextBid = s => s.lead == null ? s.price : s.price + step(s.price);
export function bid(g, amount) {
  const s = g.sale?.live; if (!s || s.done || s.sealed) return 'Nothing to bid on'; if (s.lead === 0) return 'You lead'; amount ??= nextBid(s); if (amount < nextBid(s)) return 'Bid more'; if (amount > g.cash) return 'Not enough money';
  s.price = amount; s.lead = 0; s.log.push([0, amount]); return null;
}
// One rival answers. The screen calls this after a short pause. Returns the rival, or null when nobody goes on.
export function answer(g) {
  const s = g.sale?.live; if (!s || s.done || s.sealed) return null; const p = nextBid(s), c = Object.keys(s.lim).map(Number).filter(k => k !== s.lead && s.lim[k] >= p); if (!c.length) { if (s.lead != null) sold(g); return null; }
  const k = c[Math.floor(hash(s.id, s.n++, g.seed) * c.length)]; s.price = p; s.lead = k; s.log.push([k, p]); return k;
}
export function letGo(g) { const s = g.sale?.live; if (!s || s.done) return 'Nothing to leave'; if (s.sealed) return tender(g, 0); if (s.lead === 0) return 'You lead'; const c = Object.entries(s.lim).sort((a, b) => b[1] - a[1]); if (c.length) { const second = c[1]?.[1] || 0; s.lead = +c[0][0]; s.price = Math.min(c[0][1], Math.max(s.price, nice(second * 1.05))); } else s.lead = null; sold(g); return null; }
// A sealed tender: one price each, the highest wins and pays it.
export function tender(g, amount) { const s = g.sale?.live; if (!s?.sealed || s.done) return 'No tender'; const l = lot(g, s.id); if (amount && (amount < l.ask || amount > g.cash)) return amount > g.cash ? 'Not enough money' : 'Too low'; const all = Object.entries(s.lim).map(([k, v]) => [+k, Math.max(l.ask, nice(v * (.62 + .36 * hash(l.seed % 99991, +k, 3))))]); if (amount) all.push([0, amount]); all.sort((a, b) => b[1] - a[1] || a[0] - b[0]); s.log = all; s.lead = all.length ? all[0][0] : null; s.price = all.length ? all[0][1] : 0; sold(g); return null; }
function sold(g) { const s = g.sale.live, l = lot(g, s.id); s.done = true; l.done = true; l.who = s.lead; l.price = s.price; if (s.lead === 0) { g.cash -= s.price; const y = wake({ id: l.id, name: l.name, seed: l.seed, level: l.level, good: l.good, kind: l.kind, since: g.t, left: l.G.pockets.map(p => p.bbl || 1), seen: '0'.repeat(l.G.N), units: [], pipes: {}, gone: {}, made: 0, sold: 0, earned: 0, rival: null, hold: false }); if (l.looked) reveal(y, y.G.C / 2, 99, 1); g.yards.push(y); g.cur = y.id; say(g, 'won'); } else if (s.lead) g.sale.purse[s.lead - 1] -= s.price; }
export function doneLot(g) { if (!g.sale?.live?.done) return 'Still going'; g.sale.live = null; if (g.sale.lots.every(l => l.done)) endSale(g); return null; }
export function endSale(g) { if (!g.sale || g.sale.live) return 'Still going'; g.sale = null; g.saleAt = g.t + 24 * DAY; if (!g.yards.length || !g.yards.some(y => y.since > g.t - 1) && g.yards.every(y => y.id !== g.cur)) { g.round--; g.seed++; openSale(g); } return null; }   // nobody starts without land
export const saleReady = g => !g.sale && (g.t >= g.saleAt || (g.rate || 0) < 1 && g.t > g.saleAt - 21 * DAY);   // sooner when nothing is flowing

// ---- Below ground ----
export const seenAt = (y, i) => +y.seen[i];
function reveal(y, c0, half, how, deep = 1) { const G = y.G, s = y.seen.split(''); for (let r = 0; r <= G.R * deep; r++) for (let c = 0; c < G.C; c++) if (r < G.R && Math.abs(c - c0) <= half + r * .1) { const i = G.at(c, r); if (+s[i] < how) s[i] = how; } y.seen = s.join(''); y.mark++; }
export const thumpCost = y => nice(2500 * 1.7 ** (y.level - 1));
// Thumps the ground: shapes show up below. 1 is a shadow, 2 tells what is in it, 3 is seen by the drill.
export function thump(g, x) { const y = yard(g), k = g.tools.scan; if (!pay(g, thumpCost(y))) return 'Not enough money'; reveal(y, x * 2, [0, 5, 7, 10, 14][k], k > 1 ? 2 : 1, [0, .72, .85, 1, 1][k]); say(g, 'thump', { x }); return null; }
const seePocket = (y, k) => { const G = y.G, s = y.seen.split(''); for (let i = 0; i < G.N; i++) if (G.near[i] === k && G.field[i] > -.4) s[i] = 3; y.seen = s.join(''); y.mark++; };
// Which bits of a hole have oil going up them.
export function tapped(y, w) { const G = y.G, hot = w.hole.map(() => false); w.hole.forEach(([c, r], i) => { const k = G.pid[G.at(c, r)], p = G.pockets[k]; if (p?.kind !== 'oil' || y.left[k] <= 0 || r >= p.water || r < levelOf(p, y.left[k]) - .5) return; for (let n = i; n >= 0 && !hot[n]; n = w.hole[n][2]) hot[n] = true; }); return hot; }
const clearRound = (y, c0, r0, n) => { const G = y.G, s = y.seen.split(''); for (let r = r0 - n; r <= r0 + n; r++) for (let c = c0 - n; c <= c0 + n; c++) if (c >= 0 && r >= 0 && c < G.C && r < G.R && Math.hypot(c - c0, r - r0) <= n + .3) s[G.at(c, r)] = 3; y.seen = s.join(''); y.mark++; };
export const mouth = w => w.x * 2 + 1, wells = y => y.units.filter(u => u.t === 'well');
export const pipeAt = (y, c, r) => { for (const w of wells(y)) for (const n of w.hole) if (n[0] === c && n[1] === r) return w; return null; };
export const holeCost = (y, c, r) => Math.round(260 * 1.5 ** (y.level - 1) * ROCK[y.G.rock[y.G.at(c, r)]].hard / 10) * 10;
export const stepTime = (g, y, c, r) => .085 * ROCK[y.G.rock[y.G.at(c, r)]].hard / [0, 1, 1.5, 2.2, 3.4][g.tools.bit];
// Why the drill cannot take this step, or null. Oil has to run to the pump, so a hole goes down or sideways, never up.
export function noDig(g, y, w, from, c, r) {
  const G = y.G, f = w.hole[from]; if (!f) return 'There'; if (c < 1 || c > G.C - 2 || r > G.R - 2) return 'edge'; if (Math.abs(c - f[0]) > 1 || r - f[1] > 1 || (c === f[0] && r === f[1])) return 'far'; if (r < f[1]) return 'up'; if (r < 2 && c !== mouth(w)) return 'shallow'; if (pipeAt(y, c, r)) return 'pipe';
  if (c !== f[0] && r !== f[1]) { const A = pipeAt(y, c, f[1]), B = pipeAt(y, f[0], r); if (A && B) return 'pipe'; } if (G.rock[G.at(c, r)] === GRANITE && g.tools.bit < 3) return 'granite'; if (g.cash < holeCost(y, c, r)) return 'money'; return null;
}
export function dig(g, y, w, from, c, r) {
  const no = noDig(g, y, w, from, c, r); if (no) return no; const G = y.G, i = G.at(c, r); g.cash -= holeCost(y, c, r); w.hole.push([c, r, from]); clearRound(y, c, r, 2); const k = G.pid[i]; if (k < 0) return null; const p = G.pockets[k];
  if (p.kind === 'gas') { if (y.left[k] > 0) { y.left[k] = 0; w.fire = 6; say(g, 'fire', { w: w.id }); } } else if (!w.hit?.includes(k) && y.left[k] > 0 && r >= levelOf(p, y.left[k]) && r < p.water) { w.hit = [...(w.hit || []), k]; if (y.left[k] > p.bbl * .7) w.gush = 5; seePocket(y, k); got(g, 'strike'); say(g, 'strike', { w: w.id, k }); } return null;
}
// What a well could bring up a second: every bit of hole that lies in oil lets some in. Hole in the water lets water in.
export function flowOf(g, y, w) { const G = y.G, by = {}; let oil = 0, water = 0; for (const [c, r] of w.hole) { const k = G.pid[G.at(c, r)]; if (k < 0 || G.pockets[k].kind !== 'oil') continue; const p = G.pockets[k], v = 2.1 * [0, 1, 1.35, 1.8, 2.5][g.tools.hole] * (1 + (y.level - 1) * .3); if (r >= p.water) { if (y.left[k] > 0) water += v * .5; } else if (y.left[k] > 0 && r >= levelOf(p, y.left[k]) - .5) { const q = v * (.5 + .5 * y.left[k] / p.bbl); by[k] = (by[k] || 0) + q; oil += q; } } return { oil, water, by }; }

// ---- The yard ----
export const has = (y, x, z) => y.units.find(u => x >= u.x && x < u.x + UNITS[u.t].w && z >= u.z && z < u.z + UNITS[u.t].d), key = (x, z) => x + ',' + z;
const tileAt = (y, x, z) => y.gone[key(x, z)] ? 0 : y.G.tiles[z * y.G.W + x], clearing = (y, x, z) => [0, 600, 2500, 0][tileAt(y, x, z)] || 0; export { tileAt };
export const unlocked = (g, t) => t !== 'clean' || g.goal >= 4;
export const unitCost = (y, t) => nice(UNITS[t].cost * 1.25 ** (y.level - 1));
// Can it stand here? Pumps stand along the cut, truck stops along the road at the back.
export function noPut(g, y, t, x, z) { const U = UNITS[t], { W, D } = y.G; if (!unlocked(g, t)) return 'Not yet'; if (x < 0 || z < 0 || x + U.w > W || z + U.d > D) return 'Off your land'; if (t === 'well' && z !== 0) return 'Pumps stand at the front edge'; if (t !== 'well' && z < 1) return 'Keep the front edge for pumps'; if (t === 'bay' && z + U.d !== D) return 'Truck stops go by the road'; for (let a = 0; a < U.w; a++) for (let b = 0; b < U.d; b++) { if (has(y, x + a, z + b)) return 'Something is in the way'; if (y.pipes[key(x + a, z + b)]) return 'A pipe is in the way'; if (tileAt(y, x + a, z + b) === 3) return 'That is water'; } return null; }
export function putCost(y, t, x, z) { let c = unitCost(y, t); const U = UNITS[t]; for (let a = 0; a < U.w; a++) for (let b = 0; b < U.d; b++) c += clearing(y, x + a, z + b); return c; }
export function put(g, t, x, z) { const y = yard(g), no = noPut(g, y, t, x, z); if (no) return no; if (!pay(g, putCost(y, t, x, z))) return 'Not enough money'; const u = { id: g.next++, t, x, z, k: 1 }, U = UNITS[t]; if (t === 'well') { u.hole = [[mouth(u), 0, -1]]; clearRound(y, mouth(u), 0, 2); } if (t === 'tank' || t === 'bay') u.in = [0, 0, 0]; if (t === 'bay') u.truck = { at: 'come', t: 2, in: [0, 0, 0] }; for (let a = 0; a < U.w; a++) for (let b = 0; b < U.d; b++) if (tileAt(y, x + a, z + b)) y.gone[key(x + a, z + b)] = 1; y.units.push(u); y.net = null; y.mark++; got(g, 'put_' + t); say(g, 'put', { u: u.id }); return null; }
export function noPipe(y, x, z) { const { W, D } = y.G; if (x < 0 || z < 0 || x >= W || z >= D) return 'Off your land'; if (has(y, x, z)) return 'here'; if (tileAt(y, x, z) === 3) return 'That is water'; if (y.pipes[key(x, z)]) return 'here'; return null; }
export function pipe(g, x, z) { const y = yard(g), no = noPipe(y, x, z); if (no) return no; if (!pay(g, PIPE.cost + clearing(y, x, z))) return 'Not enough money'; if (tileAt(y, x, z)) y.gone[key(x, z)] = 1; y.pipes[key(x, z)] = 1; y.net = null; y.mark++; say(g, 'tick'); return null; }
export function remove(g, x, z) { const y = yard(g), u = has(y, x, z); if (u) { y.units = y.units.filter(o => o !== u); let v = unitCost(y, u.t); for (let k = 2; k <= u.k; k++) v += rankCost(u.t, k); g.cash += Math.round(v * .5); } else if (y.pipes[key(x, z)]) { delete y.pipes[key(x, z)]; g.cash += PIPE.cost / 2; } else return 'Nothing here'; y.net = null; y.mark++; say(g, 'gone'); return null; }
export function raise(g, id) { const y = yard(g), u = y.units.find(u => u.id === id); if (!u || u.k >= 5) return 'This is the best there is'; if (u.k >= maxRank(g)) return 'Win more land first'; if (!pay(g, rankCost(u.t, u.k + 1))) return 'Not enough money'; u.k++; y.mark++; got(g, 'raise'); say(g, 'up', { u: u.id }); return null; }
export function buyTool(g, t) { const T = TOOLS[t], k = g.tools[t] + 1; if (T.cost[k - 1] == null) return 'This is the best there is'; if (!pay(g, T.cost[k - 1])) return 'Not enough money'; g.tools[t] = k; got(g, 'tool'); say(g, 'up', {}); return null; }

// Works out what is joined to what, and the way oil takes along the pipes: pump, cleaner, tank, truck stop.
export function plan(y) {
  if (y.net) return y.net; const { W, D } = y.G, node = new Map(), N = [], add = (id, tiles, u) => { const n = { id, tiles, u, next: new Set(), load: 0, net: -1 }; N.push(n); for (const [x, z] of tiles) node.set(key(x, z), n); return n; };
  for (const u of y.units) { const U = UNITS[u.t], T = []; for (let a = 0; a < U.w; a++) for (let b = 0; b < U.d; b++) T.push([u.x + a, u.z + b]); add('u' + u.id, T, u); } for (const k in y.pipes) { const [x, z] = k.split(',').map(Number); add('p' + k, [[x, z]], null); }
  for (const n of N) for (const [x, z] of n.tiles) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = node.get(key(x + a, z + b)); if (m && m !== n && x + a >= 0 && x + a < W && z + b >= 0 && z + b < D) n.next.add(m); }
  let c = 0; for (const n of N) if (n.net < 0) { const q = [n]; n.net = c; while (q.length) for (const m of q.pop().next) if (m.net < 0) { m.net = c; q.push(m); } c++; }
  const parts = Array.from({ length: c }, () => ({ well: [], clean: [], tank: [], bay: [], legs: [], pipes: 0 })); for (const n of N) if (n.u) parts[n.net][n.u.t].push(n); else parts[n.net].pipes++;
  const route = (from, to, busy) => { const D0 = new Map([[from, 0]]), back = new Map(), open = [from]; while (open.length) { open.sort((a, b) => D0.get(a) - D0.get(b)); const n = open.shift(); if (n === to) break; for (const m of n.next) { const d = D0.get(n) + 1 + (m.u && m !== to && m.u.t !== 'tank' ? 6 : 0) + (busy.get(m) || 0) * 3; if (d < (D0.get(m) ?? 1e9)) { D0.set(m, d); back.set(m, n); if (!open.includes(m)) open.push(m); } } } if (!back.has(to)) return null; const P = [to]; while (P[0] !== from) P.unshift(back.get(P[0])); return { from, to, path: P, d: D0.get(to), want: 0, f: 1 }; };
  for (const p of parts) { const busy = new Map(), join = (A, B, kind) => { for (const a of A) { const l = B.map(b => route(a, b, busy)).filter(Boolean).sort((a, b) => a.d - b.d || (a.to.n || 0) - (b.to.n || 0)).sort((a, b) => (a.to.n || 0) * 4 + a.d - (b.to.n || 0) * 4 - b.d)[0]; if (l) { l.kind = kind; l.to.n = (l.to.n || 0) + 1; for (const n of l.path) if (!n.u) busy.set(n, (busy.get(n) || 0) + 1); p.legs.push(l); } } }; const hold = p.tank.length ? p.tank : p.bay; join(p.well, p.clean.length ? p.clean : hold, 'raw'); join(p.clean, hold, 'clean'); if (p.tank.length) for (const b of p.bay) { const l = p.tank.map(t => route(t, b, busy)).filter(Boolean).sort((a, b) => a.d - b.d)[0]; if (l) { l.kind = 'out'; for (const n of l.path) if (!n.u) busy.set(n, (busy.get(n) || 0) + 1); p.legs.push(l); } } }
  return y.net = { N, node, parts };
}
const capOf = u => u.t === 'tank' ? UNITS.tank.hold[u.k - 1] : u.t === 'bay' ? 60 : 0;
const RAW = .6;   // what raw oil is worth beside clean oil
export const priceNow = g => g.price * (g.jump ? g.jump.by : 1);

function flow(g, y, dt) {
  const net = plan(y), cap = PIPE.cap[g.tools.pipe - 1]; let made = 0; for (const n of net.N) n.load = 0;
  for (const p of net.parts) {
    const hold = [...p.tank, ...p.bay], room = hold.reduce((a, n) => a + capOf(n.u), 0), S = [0, 0, 0]; for (const n of hold) for (let k = 0; k < 3; k++) S[k] += n.u.in[k];   // raw oil, water, clean oil
    let inn = 0; for (const n of p.well) { const w = n.u, L = p.legs.find(l => l.from === n), F = flowOf(g, y, w), all = F.oil + F.water, lift = UNITS.well.rate[w.k - 1]; w.can = all; w.rate = 0; w.why = w.broken ? 'broken' : w.fire > 0 ? 'fire' : !all ? w.hit ? 'dry' : 'drill' : !L ? 'pipe' : null; if (w.why) continue; const want = Math.min(all, lift); L.want = want; }
    const doing = Math.min(p.clean.reduce((a, n) => a + UNITS.clean.rate[n.u.k - 1], 0), (S[0] + S[1]) / dt + 1); for (const n of p.clean) { const L = p.legs.find(l => l.from === n); if (L) L.want = doing / p.clean.length; } for (const l of p.legs) if (l.kind === 'out') l.want = y.hold || l.to.u.truck.at !== 'load' ? 0 : UNITS.bay.rate[l.to.u.k - 1];
    for (const l of p.legs) for (const n of l.path) if (!n.u) n.load += l.want; for (const l of p.legs) l.f = Math.min(1, ...l.path.filter(n => !n.u).map(n => cap / Math.max(cap, n.load)));
    for (const n of p.well) { const w = n.u; if (w.why) continue; const L = p.legs.find(l => l.from === n), F = flowOf(g, y, w), q = Math.min(L.want * L.f * dt, room - S[0] - S[1] - S[2]); if (q <= 1e-6) { w.why = 'full'; L.want = 0; continue; } if (L.f < .98) w.why = 'thin'; const oil = q * F.oil / (F.oil + F.water); for (const k in F.by) y.left[k] = Math.max(0, y.left[k] - oil * F.by[k] / F.oil); S[0] += oil; S[1] += q - oil; w.rate = q / dt; inn += q; made += oil; L.now = q / dt; }
    if (p.clean.length && hold.length) { const f = Math.min(...p.clean.map(n => p.legs.find(l => l.from === n)?.f ?? 1)), q = Math.min(doing * f * dt, S[0] + S[1]), a = S[0] + S[1] > 0 ? S[0] / (S[0] + S[1]) : 0; S[0] -= q * a; S[1] -= q * (1 - a); S[2] += q * a; g.got.cleaned = (g.got.cleaned || 0) + q * a; for (const n of p.clean) n.u.rate = q / dt / p.clean.length; } else for (const n of p.clean) n.u.rate = 0;
    for (const n of p.bay) { const u = n.u, T = u.truck, L = UNITS.bay.load[u.k - 1], l = p.legs.find(l => l.kind === 'out' && l.to === n); u.rate = 0; if (T.at !== 'load') { T.t -= dt; if (T.t <= 0) { if (T.at === 'go') { T.at = 'come'; T.t = 3; } else { T.at = 'load'; say(g, 'truck', { u: u.id, y: y.id }); } } continue; } if (y.hold) continue; const has = T.in[0] + T.in[1] + T.in[2], all = S[0] + S[1] + S[2]; let q = Math.min(UNITS.bay.rate[u.k - 1] * (l ? l.f : 1) * dt, L - has, all); if (q > 0) { u.rate = q / dt; const c = Math.min(q, S[2]); S[2] -= c; T.in[2] += c; q -= c; const m = S[0] + S[1]; if (q > 0 && m > 0) { const a = S[0] / m; S[0] -= q * a; S[1] -= q * (1 - a); T.in[0] += q * a; T.in[1] += q * (1 - a); } } if (T.in[0] + T.in[1] + T.in[2] >= L - .5) sell(g, y, u); }
    const all = S[0] + S[1] + S[2]; for (const n of hold) { const s = room ? capOf(n.u) / room : 0; n.u.in = S.map(v => Math.max(0, v * s)); } p.full = room ? all / room : 0;
  }
  y.made += made; y.rate = (y.rate || 0) + (made / dt - (y.rate || 0)) * Math.min(1, dt * .5);
}
function sell(g, y, u) {
  const T = u.truck, oil = T.in[0] + T.in[2], v = Math.round((T.in[0] * RAW + T.in[2]) * priceNow(g)); T.at = 'go'; T.t = 4; T.last = v; T.in = [0, 0, 0]; let c = v; if (g.bank > 0) { const b = Math.min(g.bank, Math.round(v * .25)); g.bank -= b; c -= b; } g.cash += c; g.sold += oil; y.sold += oil; y.earned += v; got(g, 'truck'); say(g, 'cash', { u: u.id, y: y.id, v });
  const o = g.order; if (o) { o.got += oil; if (o.got >= o.need) { g.cash += o.pay; g.order = null; got(g, 'order'); say(g, 'prize', { v: o.pay }); g.quiet = g.t; } }
}

// ---- Time ----
const RISK = [0, 1, .5, .12];
export function tick(g, dt) {
  if (g.sale || dt <= 0) return; g.t += dt; const r = () => hash(Math.floor(g.t * 20), g.seed, ++g.out);
  g.wob += (r() - .5) * dt * .9 - g.wob * dt * .02; g.wob = Math.max(-9, Math.min(12, g.wob)); g.price = 50 + g.wob + 4 * Math.sin(g.t / 97 + g.seed); if (g.jump && (g.jump.t -= dt) <= 0) { g.jump = null; g.quiet = g.t; say(g, 'calm'); }
  const o = g.order; if (o && (o.t -= dt) <= 0) { g.order = null; g.quiet = g.t; say(g, 'late'); }
  for (const y of g.yards) { for (const w of wells(y)) { if (w.gush > 0) { w.gush -= dt; } if (w.fire > 0 && (w.fire -= dt) <= 0) say(g, 'out', { w: w.id }); if (w.broken && g.tools.crew > 1 && (w.broken -= dt) <= 1) { w.broken = 0; say(g, 'mended', { w: w.id }); } } flow(g, y, dt); rival(g, y, dt); }
  const y = yard(g); g.rate = g.yards.reduce((a, y) => a + (y.rate || 0), 0);
  // One thing at a time, with quiet in between.
  if (g.sold > 250 && !g.jump && !g.order && g.t - g.quiet > 38 && !wells(y).some(w => w.broken) && r() < dt * .05) { const v = r(), L = wells(y).filter(w => w.rate > 0); g.quiet = g.t; if (v < .42 && g.rate > 4) { const need = nice(Math.max(300, g.rate * 75) / 10) > 1000 ? Math.round(g.rate * 75 / 100) * 100 : Math.max(300, Math.round(g.rate * 75 / 50) * 50); g.order = { need, got: 0, t: 170, pay: nice(need * g.price * .45) }; say(g, 'order'); } else if (v < .72) { g.jump = { by: +(1.4 + r() * .6).toFixed(2), t: 45 }; say(g, 'jump'); } else if (L.length && r() < RISK[g.tools.crew]) { const w = L[Math.floor(r() * L.length)]; w.broken = 9; say(g, 'broke', { w: w.id }); } }
  goals(g); if (g.cash < loan(g) * .35 && g.rate < 1 && !g.bank && !g.sale) say(g, 'poor');
}
export function mend(g, id) { const w = yard(g).units.find(u => u.id === id); if (!w?.broken) return 'It works'; w.broken = 0; g.quiet = g.t; say(g, 'mended', { w: id }); return null; }
// Hitting oil that is still under pressure throws it up in the air. Capping it catches the rest.
export function cap(g, id) { const w = yard(g).units.find(u => u.id === id); if (!(w?.gush > 0)) return 'Nothing to cap'; w.gush = 0; const v = nice(4000 * w.k * yard(g).level); g.cash += v; got(g, 'cap'); say(g, 'prize', { v, w: id }); return null; }
export function douse(g, id) { const w = yard(g).units.find(u => u.id === id); if (!(w?.fire > 0)) return 'No fire'; w.fire -= 1.5; if (w.fire <= 0) say(g, 'out', { w: id }); return null; }
export const loan = g => nice(60e3 * 1.6 ** Math.max(0, g.round - 1));
export function lend(g) { if (g.bank) return 'You still owe the bank'; const c = loan(g); g.bank = Math.round(c * 1.15); g.cash += c; say(g, 'prize', { v: c }); return null; }

// A rival drills in from the side, straight for the nearest oil you have not emptied. Your own hole in its way stops it.
function rival(g, y, dt) {
  const G = y.G, V = y.rival; if (!V) { if (y.level < 2 && g.goal < 7 || g.t - y.since < 70 || y.id !== g.cur || y.beat > (y.level > 2 ? 1 : 0)) return; const L = G.pockets.map((p, k) => ({ p, k })).filter(({ p, k }) => p.kind === 'oil' && y.left[k] > p.bbl * .5).map(o => ({ ...o, side: o.p.x < G.C / 2 ? 0 : 1, d: Math.min(o.p.x, G.C - o.p.x) - o.p.a })).sort((a, b) => a.d - b.d)[0]; if (!L) { y.beat = 9; return; } y.rival = { who: 1 + Math.floor(hash(y.seed, 7) * 3), side: L.side, r: Math.min(L.p.water - 1, Math.round(L.p.y)), k: L.k, len: 1, t: 0, state: 'dig', took: 0 }; say(g, 'rival', { who: y.rival.who }); return; }
  const c = V.side ? G.C - 1 - V.len : V.len; if (V.state === 'dig') { V.t += dt; if (V.t < 4.2) return; V.t = 0; if (pipeAt(y, c, V.r) || pipeAt(y, c, V.r - 1) && pipeAt(y, c, V.r + 1)) { V.state = 'stopped'; V.t = 0; g.cash += V.prize = nice(9000 * 1.7 ** (y.level - 1)); got(g, 'block'); say(g, 'blocked', { v: V.prize }); return; } V.len++; if (G.pid[G.at(c, V.r)] === V.k && (V.in = (V.in || 0) + 1) > 1) { V.state = 'take'; say(g, 'stolen', { who: V.who }); } }
  else if (V.state === 'take') { const q = Math.min(y.left[V.k], dt * 7 * 1.6 ** (y.level - 1)); y.left[V.k] -= q; V.took += q; if (y.left[V.k] <= 0) { V.state = 'stopped'; V.t = 0; } } else if ((V.t += dt) > 14) { y.beat = (y.beat || 0) + 1; y.rival = null; y.since = g.t; }
}
export const rivalCells = (y, V = y.rival) => V ? Array.from({ length: V.len }, (_, k) => [V.side ? y.G.C - 1 - k : k, V.r]) : [];

// ---- Goals ----
const got = (g, k) => { g.got[k] = (g.got[k] || 0) + 1; };
const count = k => (g => [g.got[k] || 0, 1]);
export const GOALS = [
  { say: 'Put a pump at the front edge', of: count('put_well'), pay: 5e3, tool: 'well' }, { say: 'Drag the drill down to the oil', of: count('strike'), pay: 10e3, tool: 'dig' }, { say: 'Put a truck stop by the road and join it with pipe', of: g => [g.yards.some(y => plan(y).parts.some(p => p.well.length && p.bay.length)) ? 1 : 0, 1], pay: 10e3, tool: 'bay' },
  { say: 'Fill a truck', of: count('truck'), pay: 10e3, gives: 'clean' }, { say: 'Clean 200 barrels, they sell for more', of: g => [Math.min(200, g.got.cleaned || 0), 200], pay: 15e3, tool: 'clean' }, { say: 'Add a tank so nothing backs up', of: count('put_tank'), pay: 10e3, tool: 'tank' }, { say: 'Bring up 150 barrels a day', of: g => [Math.min(150, (g.rate || 0) * DAY), 150], pay: 20e3, gives: 'tools' }, { say: 'Upgrade a machine: tap it', of: count('raise'), pay: 15e3, gives: 'rank' },
  { say: 'Buy a better tool', of: count('tool'), pay: 20e3, tool: 'tools' }, { say: 'Sell 4,000 barrels', of: g => [Math.min(4000, g.sold), 4000], pay: 40e3 }, { say: 'Win a second land', of: g => [Math.min(2, g.yards.length), 2], pay: 50e3 }, { say: 'Fill a big order', of: count('order'), pay: 40e3 }, { say: 'Bring up 500 barrels a day', of: g => [Math.min(500, (g.rate || 0) * DAY), 500], pay: 80e3 }, { say: 'Stop a rival: put your drill in the way', of: count('block'), pay: 80e3 },
  { say: 'Sell 25,000 barrels', of: g => [Math.min(25e3, g.sold), 25e3], pay: 150e3 }, { say: 'Win a third land', of: g => [Math.min(3, g.yards.length), 3], pay: 200e3 }, { say: 'Bring up 1,500 barrels a day', of: g => [Math.min(1500, (g.rate || 0) * DAY), 1500], pay: 400e3 }, { say: 'Sell 100,000 barrels', of: g => [Math.min(1e5, g.sold), 1e5], pay: 800e3 }, { say: 'Win five lands', of: g => [Math.min(5, g.yards.length), 5], pay: 2e6 }, { say: 'Bring up 6,000 barrels a day', of: g => [Math.min(6000, (g.rate || 0) * DAY), 6000], pay: 5e6 },
];
export function goals(g) { const G = GOALS[g.goal]; if (!G) return; const [a, b] = G.of(g); if (a >= b) { g.cash += G.pay; g.goal++; say(g, 'goal', { v: G.pay, say: G.say, gives: G.gives }); } }
