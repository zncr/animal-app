// The rules of the game. Nothing here draws anything. A game is plain data; the country and the rock are made again from their seeds.
import { makeLand, levelOf, rng, hash, ROCK, GRANITE } from './ground.js';
import { makeWorld, route, at, inside, N, TALES } from './world.js';
export { levelOf, GRANITE, ROCK } from './ground.js';
export { N, at } from './world.js';

export const DAY = 1.2, YEAR = 365;   // seconds to a day
// Rates are barrels a day.
export const UNITS = {
  well: { name: 'Pump', w: 1, d: 2, cost: 240e3, rate: [100, 170, 290, 500, 850], run: [300, 500, 900, 1500, 2400] },
  clean: { name: 'Cleaner', w: 2, d: 2, cost: 320e3, rate: [200, 360, 640, 1150, 2100], run: [250, 400, 700, 1200, 2000] },
  tank: { name: 'Tank', w: 2, d: 2, cost: 110e3, hold: [2500, 6000, 14000, 32000, 75000], run: [50, 80, 120, 200, 300] },
  bay: { name: 'Truck stop', w: 2, d: 2, cost: 130e3, rate: [60, 110, 200, 350, 600], run: [150, 250, 400, 700, 1100] },
};
export const LINE = { cost: [16e3, 30e3, 62e3], cap: [220, 600, 1800], name: ['Small pipe', 'Medium pipe', 'Big pipe'] };
export const BIG = {
  boost: { name: 'Booster', w: 1, d: 1, cost: 180e3, run: 200, say: 'Pushes oil over hills' },
  refinery: { name: 'Refinery', w: 3, d: 3, cost: 3.2e6, run: 4e3, cap: [600, 1300, 2800], up: [0, 4.5e6, 9e6], say: 'Turns oil into fuel, which sells for about twice as much' },
};
export const TOOLS = {
  bit: { name: 'Drill bit', cost: [0, 500e3, 1.5e6, 5e6], say: ['', 'Drills faster', 'Goes through granite', 'Fastest there is'] },
  hole: { name: 'Well pipe', cost: [0, 600e3, 2e6, 6e6], say: ['', 'More oil from every hole', 'Even more oil from every hole', 'The widest there is'] },
  scan: { name: 'Scanner', cost: [0, 400e3, 1.2e6], say: ['', 'Tells oil from gas', 'Twice as fast'] },
  crews: { name: 'Scan crews', cost: [0, 350e3, 900e3], say: ['', 'A second crew', 'A third crew'] },
  fix: { name: 'Repair crew', cost: [0, 700e3, 2.2e6], say: ['', 'Mends breaks for you', 'Things hardly ever break'] },
  gas: { name: 'Gas gear', cost: [0, 1.5e6], say: ['', 'Gas is caught and sold through your pipes'] },
};
export const SCANS = [null, { name: 'Walk the land', cost: 15e3, days: 5, say: 'Is the rumour true?' }, { name: 'Thump the ground', cost: 90e3, days: 13, say: 'Shows the shapes below' }];
export const RIVALS = [{ name: 'Halloran', nerve: 1.12, color: '#d8432f' }, { name: 'Meridian', nerve: 1, color: '#3f6fd8' }, { name: 'Bluestem', nerve: .88, color: '#8a4fc4' }], MINE = '#ffb71e';
export const nice = v => { const m = 10 ** Math.max(3, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.max(1000, Math.round(v / m) * m); };
export const rankCost = (t, k) => nice(UNITS[t].cost * 1.4 * 2.1 ** (k - 1)), maxRank = g => Math.min(5, 2 + (g.yards.length > 1) + (g.yards.length > 3) + (g.goal >= 12));
export const has1 = (g, k) => !!g.open[k];   // what has been unlocked

// ---- Starting and saving ----
const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true, enumerable: false });
const worlds = new Map(), worldOf = s => { if (!worlds.has(s)) { if (worlds.size > 2) worlds.delete(worlds.keys().next().value); worlds.set(s, makeWorld(s)); } return worlds.get(s); };
export function newGame(seed = 1) {
  const g = { v: 1, seed: seed % 99991 + 1, next: 1, t: 0, cash: 2.4e6, debt: 0, share: 0, price: 50, wob: 0, trend: null, prices: [], plots: [], yards: [], cur: null, tools: { bit: 1, hole: 1, scan: 1, crews: 1, fix: 1, gas: 1 }, open: {}, lines: {}, big: [], crews: [], rivals: RIVALS.map(R => ({ cash: nice(2.9e6 * R.nerve), rate: 0, state: 'up', low: 0 })), use: {}, sold: 0, goal: 0, got: {}, round: 0, sale: null, saleAt: 59, order: null, quiet: 0, news: [], hold: false, out: 0, best: 0, port: 0, won: false };
  wake(g); const r = rng(g.seed + 5), W = g.W, goods = [2, 1, 1, 0, 0, 1]; for (let k = 5; k > 0; k--) { const j = r.int(0, k); [goods[k], goods[j]] = [goods[j], goods[k]]; }
  W.sites.forEach((s, k) => { const level = k < 6 ? 1 : Math.min(5, 1 + Math.floor((s.far - 8) / 11 + r.in(0, 1))); g.plots.push({ id: g.next++, k, seed: s.seed, level, good: k < 6 ? goods[k] : r() < .38 ? 0 : r() < .6 ? 1 : 2, kind: s.kind, name: s.name, tale: s.tale, state: k < 6 ? 'rumour' : 'quiet', known: 0, owner: null, by: [], ask: 0 }); }); g.plots.forEach(p => { p.ask = nice(worth(p) * r.in(.16, .32) + 1.1e5 * 1.5 ** (p.level - 1)); });
  g.lots = g.plots.slice(0, 6).map(p => p.id); g.round = 1; planVisits(g, r); tell(g, 'Welcome to oil country', 'People talk of oil in six places. All six are sold on 1 March.'); g.ev.length = 0; return g;
}
export const save = g => JSON.stringify(g);
export function load(s) { const g = JSON.parse(s); if (g.v !== 1) throw Error('old save'); wake(g); g.yards.forEach(y => { hide(y, 'G', rock(plot(g, y.id))); hide(y, 'net', null); hide(y, 'mark', 1); }); return g; }
function wake(g) { hide(g, 'ev', []); hide(g, 'W', worldOf(g.seed)); hide(g, 'grid', null); hide(g, 'flows', []); hide(g, 'mark', 1); return g; }
export const rock = p => { if (!p.G) hide(p, 'G', makeLand(p)); return p.G; };
export const say = (g, k, o = {}) => { g.ev.push({ k, ...o }); }, tell = (g, title, text = '', plot = null) => { g.news.unshift({ day: Math.floor(g.t), title, text }); if (g.news.length > 30) g.news.pop(); say(g, 'news', { title, text, plot }); };
export const plot = (g, id) => g.plots.find(p => p.id === id), site = (g, p) => g.W.sites[p.k], yard = g => g.yards.find(y => y.id === g.cur), who = k => k ? RIVALS[k - 1].name : 'You';
export const pay = (g, c) => { if (c > g.cash) return false; g.cash -= c; return true; };
const got = (g, k) => { g.got[k] = (g.got[k] || 0) + 1; };
export const daily = g => g.day || 0;   // money made a day, lately

// ---- Finding out ----
export const drive = (g, s) => route(g.W, g.W.towns[0], s, { road: true });
export const crewsFree = g => g.tools.crews - g.crews.length;
export const scanDays = (g, n) => Math.ceil(SCANS[n].days / (g.tools.scan > 2 ? 2 : 1)), scanCost = (g, p, n) => nice(SCANS[n].cost * 1.35 ** (p.level - 1));
export function scan(g, id, n) { const p = plot(g, id); if (!p || p.state === 'quiet' || p.owner) return 'Nothing to look at'; if (p.known >= n) return 'You know this already'; if (g.crews.some(c => c.plot === id)) return 'Your crew is there already'; if (crewsFree(g) <= 0) return 'Your crew is busy'; if (!pay(g, scanCost(g, p, n))) return 'Not enough money'; const h = g.W.towns[0], s = site(g, p), trip = Math.max(1, Math.round(Math.hypot(s.x - h.x, s.z - h.z) / 9)); g.crews.push({ plot: id, n, from: g.t, there: g.t + trip, end: g.t + trip + scanDays(g, n) }); say(g, 'go'); return null; }
export const verdict = p => p.known < 1 ? null : p.good > 0;
const planVisits = (g, r) => { const days = g.saleAt - g.t; RIVALS.forEach((R, k) => { if (g.rivals[k].state !== 'up') return; let t = g.t + r.in(3, 10); for (let n = r() < .65 ? 2 : 1; n > 0; n--) { const L = g.lots.map(id => plot(g, id)).filter(p => !p.by.some(b => b.who === k + 1)); if (!L.length) return; const p = r.pick(L); p.by.push({ who: k + 1, from: t, to: t + 12 }); t += r.in(.25, .4) * days; } }); };
export const visits = (g, p) => p.by.filter(b => g.t >= b.from).map(b => ({ who: b.who, now: g.t <= b.to }));

// ---- The land sale ----
export const worth = p => (p.good ? rock(p).bbl : 9e4 * p.level) * 4.2;
export function openSale(g) { const r = rng(g.seed + g.round * 71), cap = 1.45 ** (g.round - 1); const lots = g.lots.map(id => plot(g, id)).filter(p => p.owner == null || p.fire); if (!lots.length) return 'Nothing is for sale'; g.sale = { round: g.round, lots: lots.map((p, k) => ({ id: p.id, sealed: !p.fire && k % 3 === 1, ask: p.ask, done: false, who: null, price: 0, fire: p.fire || 0 })), live: null, purse: RIVALS.map((R, k) => g.rivals[k].state === 'up' ? Math.max(3e5, Math.min(g.rivals[k].cash * .8, 2.6e6 * cap * R.nerve)) : 0) }; say(g, 'sale'); void r; return null; }
export const lot = (g, id) => g.sale?.lots.find(l => l.id === id);
export function goLot(g, id) {
  const S = g.sale, l = lot(g, id), p = plot(g, id); if (!S || S.live || !l || l.done) return 'Not for sale'; const r = rng(p.seed + 5), lim = {};
  RIVALS.forEach((R, k) => { if (l.fire === k + 1) return; const been = p.by.some(b => b.who === k + 1 && b.to <= g.t + 6), v = Math.min(S.purse[k], (worth(p) + (l.fire ? l.ask : 0)) * (been ? p.good ? 1.15 : r() < .35 ? .8 : .1 : .6) * R.nerve * Math.exp(r.norm() * .3) * .62); if (v >= l.ask) lim[k + 1] = nice(v); });
  S.live = { id, price: l.ask, lead: null, lim, log: [], sealed: l.sealed, done: false, n: 0 }; return null;
}
export const step = v => nice(v * .12), nextBid = s => s.lead == null ? s.price : s.price + step(s.price);
export function bid(g, amount) { const s = g.sale?.live; if (!s || s.done || s.sealed) return 'Nothing to bid on'; if (s.lead === 0) return 'You lead'; amount ??= nextBid(s); if (amount < nextBid(s)) return 'Bid more'; if (amount > g.cash) return 'Not enough money'; s.price = amount; s.lead = 0; s.log.push([0, amount]); return null; }
export function answer(g) { const s = g.sale?.live; if (!s || s.done || s.sealed) return null; const p = nextBid(s), c = Object.keys(s.lim).map(Number).filter(k => k !== s.lead && s.lim[k] >= p); if (!c.length) { if (s.lead != null) sold(g); return null; } const k = c[Math.floor(hash(s.id, s.n++, g.seed) * c.length)]; s.price = p; s.lead = k; s.log.push([k, p]); return k; }
export function letGo(g) { const s = g.sale?.live; if (!s || s.done) return 'Nothing to leave'; if (s.sealed) return tender(g, 0); if (s.lead === 0) return 'You lead'; const c = Object.entries(s.lim).sort((a, b) => b[1] - a[1]); if (c.length) { s.lead = +c[0][0]; s.price = Math.min(c[0][1], Math.max(s.price, nice((c[1]?.[1] || 0) * 1.05))); } else s.lead = null; sold(g); return null; }
export function tender(g, amount) { const s = g.sale?.live; if (!s?.sealed || s.done) return 'No tender'; const l = lot(g, s.id), p = plot(g, s.id); if (amount && (amount < l.ask || amount > g.cash)) return amount > g.cash ? 'Not enough money' : 'Too low'; const all = Object.entries(s.lim).map(([k, v]) => [+k, Math.max(l.ask, nice(v * (.62 + .36 * hash(p.seed % 99991, +k, 3))))]); if (amount) all.push([0, amount]); all.sort((a, b) => b[1] - a[1] || a[0] - b[0]); s.log = all; s.lead = all.length ? all[0][0] : null; s.price = all.length ? all[0][1] : 0; sold(g); return null; }
function sold(g) {
  const s = g.sale.live, l = lot(g, s.id), p = plot(g, s.id); s.done = l.done = true; l.who = s.lead; l.price = s.price; if (s.lead == null) return; if (l.fire) { g.rivals[l.fire - 1].cash += s.price; g.rivals[l.fire - 1].low = 0; p.fire = 0; }
  if (s.lead === 0) { g.cash -= s.price; own(g, p); } else { const R = g.rivals[s.lead - 1]; R.cash -= s.price; g.sale.purse[s.lead - 1] -= s.price; p.owner = s.lead; p.state = 'sold'; if (p.works == null) p.starts = g.t + 45 + 40 * hash(p.id, 2, g.seed); }
  g.mark++; g.grid = null;
}
// The land is yours. Trucks, a tank and a yard pipe come with it; pumps are up to you.
function own(g, p) {
  const G = rock(p); p.owner = 0; p.state = 'sold'; const y = { id: p.id, name: p.name, level: p.level, kind: p.kind, since: g.t, left: G.pockets.map(q => q.bbl), seen: '0'.repeat(G.N), units: [], pipes: {}, gone: {}, sold: 0, rival: null, beat: 0, stock: 0, grade: .7 }; hide(y, 'G', G); hide(y, 'net', null); hide(y, 'mark', 1); if (p.works) y.left = y.left.map(v => v * (1 - (p.out || 0)));
  if (p.known > 1) reveal(y, G.C / 2, 99, g.tools.scan > 1 ? 2 : 1); g.yards.push(y); g.cur = y.id; const D = G.D, W = G.W; for (const [t, x, z] of [['tank', W - 3, 3], ['bay', W - 3, D - 2]]) { for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) y.gone[key(x + a, z + b)] = 1; y.units.push({ id: g.next++, t, x, z, k: 1 }); } for (let x = 0; x < W - 2; x++) lay(y, x, 2); for (let z = 5; z < D - 2; z++) lay(y, W - 3, z);
  const s = site(g, p), t = g.W.towns.map(t => ({ t, d: Math.hypot(t.x - s.x, t.z - s.z) })).sort((a, b) => a.d - b.d)[0].t; p.road = route(g.W, s, t, { road: true, free: () => false }) || []; p.town = t.k; if (p.works) { const k = G.pockets.findIndex(q => q.kind === 'oil'); if (k >= 0) { const q = G.pockets[k], x = Math.max(0, Math.min(W - 1, Math.round(q.x / 2 - .5))); const u = place(g, y, 'well', x, 0); u.k = 2; for (let r = 1; r < q.water; r++) { u.hole.push([mouth(u), r, r - 1]); clearRound(y, mouth(u), r, 2); } u.hit = [k]; seePocket(y, k); } } got(g, 'land'); say(g, 'won', { plot: p.id });
}
const lay = (y, x, z) => { y.gone[key(x, z)] = 1; y.pipes[key(x, z)] = 1; };
export function doneLot(g) { if (!g.sale?.live?.done) return 'Still going'; g.sale.live = null; return null; }
export function endSale(g) {
  if (!g.sale || g.sale.live) return 'Still going'; for (const l of g.sale.lots) if (!l.done) { goLot(g, l.id); letGo(g); g.sale.live = null; } g.sale = null; g.round++; for (const p of g.plots) if (p.fire) { const R = g.rivals[p.fire - 1]; R.cash += p.ask * .5; p.fire = 0; }
  // The next one: what was left over, and places people have begun to talk about since.
  g.saleAt = Math.ceil(g.t + (g.yards.length ? 135 : 40)); const r = rng(g.seed + g.round * 13); let L = g.plots.filter(p => p.state === 'rumour' && p.owner == null).slice(-2); const quiet = g.plots.filter(p => p.state === 'quiet'); for (const p of quiet.slice(0, Math.max(0, 5 - L.length))) { p.state = 'rumour'; L.push(p); } if (!g.yards.length && !L.some(p => p.good && p.level < 3)) { const p = quiet.find(p => p.good); if (p) { p.state = 'rumour'; L.push(p); } } for (const [k, R] of g.rivals.entries()) if (R.state === 'up') R.cash += 4e5 * RIVALS[k].nerve; g.lots = L.map(p => p.id); g.plots.forEach(p => { if (g.lots.includes(p.id)) p.by = []; }); planVisits(g, r); g.mark++; if (L.length) tell(g, 'New rumours', `The next land sale is on ${date(g.saleAt)}.`); return null;
}
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const date = (t, year = false) => { let d = Math.floor(t) % YEAR, m = 0; while (d >= LEN[m]) d -= LEN[m++]; return `${d + 1} ${MON[m]}${year ? ' ' + (1985 + Math.floor(t / YEAR)) : ''}`; };

// ---- Below ground ----
export const seenAt = (y, i) => +y.seen[i];
function reveal(y, c0, half, how) { const G = y.G, s = y.seen.split(''); for (let r = 0; r < G.R; r++) for (let c = 0; c < G.C; c++) if (Math.abs(c - c0) <= half + r * .1) { const i = G.at(c, r); if (+s[i] < how) s[i] = how; } y.seen = s.join(''); y.mark++; }
export const thumpCost = y => nice(60e3 * 1.35 ** (y.level - 1));
export function thump(g, x) { const y = yard(g), k = g.tools.scan; if (!pay(g, thumpCost(y))) return 'Not enough money'; reveal(y, x * 2, [0, 6, 7, 14][k], k > 1 ? 2 : 1); say(g, 'thump', { x }); return null; }
const seePocket = (y, k) => { const G = y.G, s = y.seen.split(''); for (let i = 0; i < G.N; i++) if (G.near[i] === k && G.field[i] > -.4) s[i] = 3; y.seen = s.join(''); y.mark++; };
export function tapped(y, w) { const G = y.G, hot = w.hole.map(() => false); w.hole.forEach(([c, r], i) => { const k = G.pid[G.at(c, r)], p = G.pockets[k]; if (p?.kind !== 'oil' || y.left[k] <= 0 || r >= p.water || r < levelOf(p, y.left[k]) - .5) return; for (let n = i; n >= 0 && !hot[n]; n = w.hole[n][2]) hot[n] = true; }); return hot; }
const clearRound = (y, c0, r0, n) => { const G = y.G, s = y.seen.split(''); for (let r = r0 - n; r <= r0 + n; r++) for (let c = c0 - n; c <= c0 + n; c++) if (c >= 0 && r >= 0 && c < G.C && r < G.R && Math.hypot(c - c0, r - r0) <= n + .3) s[G.at(c, r)] = 3; y.seen = s.join(''); y.mark++; };
export const mouth = w => w.x * 2 + 1, wells = y => y.units.filter(u => u.t === 'well'), unit = (y, t) => y.units.find(u => u.t === t);
export const pipeAt = (y, c, r) => { for (const w of wells(y)) for (const n of w.hole) if (n[0] === c && n[1] === r) return w; return null; };
export const holeCost = (y, c, r) => Math.round(3.4 * 1.35 ** (y.level - 1) * ROCK[y.G.rock[y.G.at(c, r)]].hard) * 1000;
export const stepTime = (g, y, c, r) => .085 * ROCK[y.G.rock[y.G.at(c, r)]].hard / [0, 1, 1.5, 2.2, 3.4][g.tools.bit];
export function noDig(g, y, w, from, c, r) {
  const G = y.G, f = w.hole[from]; if (!f) return 'There'; if (c < 1 || c > G.C - 2 || r > G.R - 2) return 'edge'; if (Math.abs(c - f[0]) > 1 || r - f[1] > 1 || (c === f[0] && r === f[1])) return 'far'; if (r < f[1]) return 'up'; if (r < 2 && c !== mouth(w)) return 'shallow'; if (pipeAt(y, c, r)) return 'pipe';
  if (c !== f[0] && r !== f[1] && pipeAt(y, c, f[1]) && pipeAt(y, f[0], r)) return 'pipe'; if (G.rock[G.at(c, r)] === GRANITE && g.tools.bit < 3) return 'granite'; if (g.cash < holeCost(y, c, r)) return 'money'; return null;
}
export function dig(g, y, w, from, c, r) {
  const no = noDig(g, y, w, from, c, r); if (no) return no; const G = y.G, i = G.at(c, r); g.cash -= holeCost(y, c, r); w.hole.push([c, r, from]); clearRound(y, c, r, 2); const k = G.pid[i]; if (k < 0) return null; const p = G.pockets[k];
  if (p.kind === 'gas') { if (y.left[k] > 0) { if (g.tools.gas > 1) { if (!w.gas?.includes(k)) { w.gas = [...(w.gas || []), k]; seePocket(y, k); got(g, 'gas'); say(g, 'up', { w: w.id }); } } else { y.left[k] = 0; w.fire = 6; say(g, 'fire', { w: w.id }); } } }
  else if (!w.hit?.includes(k) && y.left[k] > 0 && r >= levelOf(p, y.left[k]) && r < p.water) { w.hit = [...(w.hit || []), k]; if (y.left[k] > p.bbl * .7) w.gush = 5; seePocket(y, k); got(g, 'strike'); if (y.left[k] === p.bbl && p.bbl > 1.2e5) tell(g, `You struck oil at ${y.name}`, `About ${Math.round(p.bbl / 1e4) * 10}k barrels.`); say(g, 'strike', { w: w.id, k }); } return null;
}
export function flowOf(g, y, w) { const G = y.G, by = {}; let oil = 0, water = 0, gas = 0; const V = 21 * [0, 1, 1.35, 1.8, 2.5][g.tools.hole] * (1 + (y.level - 1) * .3); for (const [c, r] of w.hole) { const k = G.pid[G.at(c, r)]; if (k < 0) continue; const p = G.pockets[k]; if (p.kind === 'gas') { if (g.tools.gas > 1 && y.left[k] > 0) gas += V * (.4 + .6 * y.left[k] / p.bbl); continue; } if (r >= p.water) { if (y.left[k] > 0) water += V * .5; } else if (y.left[k] > 0 && r >= levelOf(p, y.left[k]) - .5) { const q = V * (.5 + .5 * y.left[k] / p.bbl); by[k] = (by[k] || 0) + q; oil += q; } } return { oil, water, gas, by }; }

// ---- On top of a land ----
export const has = (y, x, z) => y.units.find(u => x >= u.x && x < u.x + UNITS[u.t].w && z >= u.z && z < u.z + UNITS[u.t].d), key = (x, z) => x + ',' + z, tileAt = (y, x, z) => y.gone[key(x, z)] ? 0 : y.G.tiles[z * y.G.W + x];
export const unitCost = (y, t) => nice(UNITS[t].cost * 1.2 ** (y.level - 1));
export function noPut(g, y, t, x, z) { if (t !== 'well') return 'Not here'; if (x < 0 || x >= y.G.W) return 'Off your land'; if (has(y, x, 0)) return 'There is a pump here'; return null; }
const place = (g, y, t, x, z) => { const U = UNITS[t], u = { id: g.next++, t, x, z, k: 1 }; for (let a = 0; a < U.w; a++) for (let b = 0; b < U.d; b++) y.gone[key(x + a, z + b)] = 1; if (t === 'well') { u.hole = [[mouth(u), 0, -1]]; clearRound(y, mouth(u), 0, 2); } y.units.push(u); y.net = null; y.mark++; return u; };
export function put(g, t, x) { const y = yard(g), no = noPut(g, y, t, x, 0); if (no) return no; if (!pay(g, unitCost(y, t))) return 'Not enough money'; const u = place(g, y, t, x, 0); got(g, 'put_well'); say(g, 'put', { u: u.id }); return null; }
export function addClean(g, y = yard(g)) { if (!has1(g, 'clean')) return 'Not yet'; if (unit(y, 'clean')) return 'You have one here'; if (!pay(g, unitCost(y, 'clean'))) return 'Not enough money'; const u = place(g, y, 'clean', y.G.W - 7, 3); got(g, 'put_clean'); say(g, 'put', { u: u.id }); return null; }
export function remove(g, id) { const y = yard(g), u = y.units.find(u => u.id === id); if (u?.t !== 'well') return 'That stays'; y.units = y.units.filter(o => o !== u); g.cash += Math.round(unitCost(y, 'well') * .4); y.net = null; y.mark++; say(g, 'gone'); return null; }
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
export const wants = (g, b) => b.kind === 'port' ? { oil: 4000 * g.port, fuel: 4000 * g.port, gas: 0 } : (q => ({ oil: q * 9, fuel: has1(g, 'refinery') ? q * 16 : 0, gas: q * 12 }))(b.pop * (1 + Math.floor(g.t) / YEAR * .09));
export const base = (g, b, what) => { const P = g.price; if (b.kind === 'port') return g.shut ? 0 : (what === 'fuel' ? P * 1.95 : P * .98) * (g.world || 1); const far = 1 + .07 * b.k; return what === 'oil' ? P * far : what === 'fuel' ? P * 2.05 * far : P * .42 * far * (Math.cos(g.t / YEAR * 6.283) > .3 ? 1.5 : 1); };
// Flooding a town with oil brings its price down.
export const priceAt = (g, b, what) => { const w = wants(g, b)[what] || 1, u = g.use[b.key + what] || 0; return base(g, b, what) * (1 - .45 * Math.min(1, Math.max(0, u / w - .35) / .65)); };
export const tileCost = (g, i, size) => { const x = i % N, z = i / N | 0, h = g.W.high(x + .5, z + .5); let s = 0; for (const [a, b] of [[1, 0], [0, 1]]) s = Math.max(s, Math.abs(g.W.high(x + .5 + a, z + .5 + b) - h)); const c = LINE.cost[size - 1] * (1 + s * 1.2) * (g.W.wet(x, z) ? 3 : 1) * (g.W.treeAt.has(i) ? 1.15 : 1), was = g.lines[i]; return was ? was >= size ? 0 : c - LINE.cost[was - 1] * .5 : c; };
const boosters = g => new Set(g.big.filter(b => b.t === 'boost').map(b => at(b.x, b.z)));
// How much of its size a pipe can carry after a climb. Each booster starts the count again.
export function climb(g, path, B = boosters(g)) { let low = null, was = null, up = 0, most = 0; for (const i of path) { const h = Math.max(0, g.W.high(i % N + .5, (i / N | 0) + .5)); if (B.has(i) || low == null) { up = 0; low = h; } else if (h > was) up += h - was; else up = Math.max(0, up - (was - h) * .5); most = Math.max(most, up); was = h; } return { up: most, f: Math.max(.2, 1 - Math.max(0, most - 1) * .13) }; }
// A plan for a pipeline that has not been built. path: tiles in order.
export function quote(g, path, size) { const cost = Math.round(path.reduce((a, i) => a + tileCost(g, i, size), 0)), c = climb(g, path), new0 = path.filter(i => !g.lines[i]).length, wet = path.filter(i => g.W.wet(i % N, i / N | 0)).length; return { cost, len: path.length, km: +(path.length * .4).toFixed(1), up: c.up, cap: Math.round(LINE.cap[size - 1] * c.f), f: c.f, fresh: new0, wet }; }
export const autoRoute = (g, a, b) => route(g.W, a, b, { free: s => false, cheap: i => g.lines[i] });
// Where boosters would have to stand for a line to carry nearly all it can.
export function boosts(g, path) { const B = boosters(g), out = []; for (let n = 0; n < 8; n++) { const c = climb(g, path, B); if (c.f > .86) break; let low = null, was = null, up = 0, put = null; for (const i of path) { const h = Math.max(0, g.W.high(i % N + .5, (i / N | 0) + .5)); if (B.has(i) || low == null) { up = 0; low = h; } else up = h > was ? up + h - was : Math.max(0, up - (was - h) * .5); was = h; if (up > 1.7) { put = i; break; } } if (put == null || B.has(put)) break; B.add(put); out.push(put); } return { at: out, cap: size => Math.round(LINE.cap[size - 1] * climb(g, path, B).f), cost: out.length * BIG.boost.cost }; }
export const canLay = (g, x, z) => inside(x, z) && !(g.W.solid.get(at(x, z)) && !g.lines[at(x, z)]) && !g.big.some(b => b.t === 'refinery' && x >= b.x && x < b.x + 3 && z >= b.z && z < b.z + 3);
export function build(g, path, size) { path = path.filter(i => canLay(g, i % N, i / N | 0)); if (!path.length) return 'Plan a line first'; const q = quote(g, path, size); if (!pay(g, q.cost)) return 'Not enough money'; for (const i of path) g.lines[i] = Math.max(g.lines[i] || 0, size); g.grid = null; g.mark++; got(g, 'line'); say(g, 'built', { path }); return null; }
export function unlay(g, i) { const b = g.big.find(b => i % N >= b.x && i % N < b.x + BIG[b.t].w && (i / N | 0) >= b.z && (i / N | 0) < b.z + BIG[b.t].d); if (b) { g.big = g.big.filter(o => o !== b); g.cash += BIG[b.t].cost * .5; } else if (g.lines[i]) { g.cash += LINE.cost[g.lines[i] - 1] * .4; delete g.lines[i]; } else return 'Nothing here'; g.grid = null; g.mark++; say(g, 'gone'); return null; }
export function noBig(g, t, x, z) { const B = BIG[t]; if (t !== 'boost' && !has1(g, t)) return 'Not yet'; if (!inside(x, z) || !inside(x + B.w - 1, z + B.d - 1)) return 'Off the map'; if (t === 'boost') return !g.lines[at(x, z)] ? 'Boosters go on a pipe' : g.big.some(b => b.x === x && b.z === z) ? 'There is one here' : null; let lo = 99, hi = -99; for (let a = 0; a < B.w; a++) for (let b = 0; b < B.d; b++) { const i = at(x + a, z + b), h = g.W.high(x + a + .5, z + b + .5); if (g.W.solid.get(i) || g.lines[i] || g.W.roads.has(i) || g.big.some(o => o.t === 'refinery' && x + a >= o.x && x + a < o.x + 3 && z + b >= o.z && z + b < o.z + 3)) return 'Something is in the way'; if (g.W.wet(x + a, z + b)) return 'That is water'; lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo > 1.3 ? 'Too steep here' : null; }
export function putBig(g, t, x, z) { const no = noBig(g, t, x, z); if (no) return no; if (!pay(g, BIG[t].cost)) return 'Not enough money'; g.big.push({ id: g.next++, t, x, z, k: 1 }); g.grid = null; g.mark++; got(g, 'put_' + t); say(g, 'big', { x, z, t }); return null; }
export function raiseBig(g, id) { const b = g.big.find(b => b.id === id); if (!b || b.t !== 'refinery' || b.k >= 3) return 'This is the best there is'; if (!pay(g, BIG.refinery.up[b.k])) return 'Not enough money'; b.k++; g.mark++; say(g, 'up', {}); return null; }
export const PORT = [2.5e6, 5e6, 9e6];
export function buyPort(g) { if (!has1(g, 'port')) return 'Not yet'; if (g.port >= 3) return 'This is the best there is'; if (!pay(g, PORT[g.port])) return 'Not enough money'; g.port++; g.grid = null; g.mark++; got(g, 'port'); say(g, 'up', {}); return null; }

function grid(g) { if (g.grid) return g.grid; const L = places(g), by = new Map(), touch = new Map(); for (const o of L) { by.set(o.key, o); o.edge = []; for (let x = o.x - 1; x <= o.x + o.w; x++) for (let z = o.z - 1; z <= o.z + o.d; z++) if ((x < o.x || x >= o.x + o.w) !== (z < o.z || z >= o.z + o.d) && inside(x, z) && g.lines[at(x, z)]) { o.edge.push(at(x, z)); const t = touch.get(at(x, z)) || []; t.push(o.key); touch.set(at(x, z), t); } } return g.grid = { L, by, touch, ways: new Map(), B: boosters(g), size: g.lines }; }
// Shortest way from one place to every other along the pipes. A line may run through another land or refinery.
function ways(g, from) { const G = grid(g); if (G.ways.has(from.key)) return G.ways.get(from.key); const back = new Map(), Q = [], out = new Map(), start = o => { for (const i of o.edge) if (!back.has(i)) { back.set(i, -1); Q.push(i); } }; start(from); for (let q = 0; q < Q.length; q++) { const i = Q[q], x = i % N, z = i / N | 0; for (const k of G.touch.get(i) || []) if (k !== from.key && !out.has(k)) { const p = [i]; let b = back.get(i); while (b !== -1) { p.unshift(b); b = back.get(b); } out.set(k, { to: G.by.get(k), path: p, f: climb(g, p, G.B).f }); } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + a, z + b)) { const j = at(x + a, z + b); if (g.lines[j] && !back.has(j)) { back.set(j, i); Q.push(j); } } } G.ways.set(from.key, out); return out; }
export const joined = (g, y) => [...ways(g, grid(g).by.get('y' + y.id)).values()].filter(w => w.to.kind !== 'land');
// Shares the oil out along the pipes, best price first. Everything is a day's worth.
function assign(g) {
  const G = grid(g), load = new Map(), spare = {}, F = [], used = {}; for (const b of G.L) if (b.kind === 'town' || b.kind === 'port') { const w = wants(g, b); for (const k in w) spare[b.key + k] = Math.max(0, w[k] * 1.15 - (g.theirs?.[b.key + k] || 0)); } const RF = G.L.filter(o => o.kind === 'refinery').map(o => ({ o, left: BIG.refinery.cap[o.b.k - 1], in: 0, grade: 0 }));
  const room = w => { let m = 1e9; for (const i of w.path) m = Math.min(m, LINE.cap[g.lines[i] - 1] * w.f - (load.get(i) || 0)); return m; }, send = (from, w, q, what, y) => { for (const i of w.path) load.set(i, (load.get(i) || 0) + q); F.push({ from, to: w.to, path: w.path, q, what, y, size: w.path.length ? g.lines[w.path[0]] : 1 }); };
  for (const y of g.yards) { y.pipe = 0; y.gasOut = 0; y.tight = false; let left = g.hold ? 0 : y.stock / 8 + (y.rate || 0); const o = G.by.get('y' + y.id), W = [...ways(g, o).values()]; if (y.gas > 0) { let gl = y.gas; for (const w of W.filter(w => w.to.kind === 'town').sort((a, b) => base(g, b.to, 'gas') - base(g, a.to, 'gas'))) { const q = Math.min(gl, spare[w.to.key + 'gas']); if (q > 0) { spare[w.to.key + 'gas'] -= q; gl -= q; y.gasOut += q; F.push({ from: o, to: w.to, path: w.path, q, what: 'gas', y, ghost: true }); } } }
    for (let n = 0; n < 5 && left > .5; n++) { let best = null; for (const w of W) { const k = w.to.kind; if (k === 'land') continue; const r = room(w), R = k === 'refinery' && RF.find(R => R.o === w.to); if (R && ![...ways(g, w.to).values()].some(v => v.to.kind === 'town' || v.to.kind === 'port')) continue; const v = R ? g.price * 1.7 : priceAt(g, w.to, 'oil'), s = R ? R.left : spare[w.to.key + 'oil'], q = Math.min(left, s, r); if (r < left * .97 && s > r) y.tight = true; if (q > .5 && (!best || v > best.v)) best = { v, q, w, R }; } if (!best) break; if (best.R) { best.R.left -= best.q; best.R.grade += best.q * y.grade; best.R.in += best.q; } else spare[best.w.to.key + 'oil'] -= best.q; send(o, best.w, best.q, 'oil', y); y.pipe += best.q; left -= best.q; } }
  for (const R of RF) { let left = R.in; R.o.b.rate = R.in; R.o.b.stuck = 0; const gr = R.in ? R.grade / R.in : 1, W = [...ways(g, R.o).values()].filter(w => w.to.kind === 'town' || w.to.kind === 'port'); for (let n = 0; n < 5 && left > .5; n++) { let best = null; for (const w of W) { const q = Math.min(left, spare[w.to.key + 'fuel'], LINE.cap[g.lines[w.path[0]] - 1] * 2), v = priceAt(g, w.to, 'fuel'); if (q > .5 && (!best || v > best.v)) best = { q, v, w }; } if (!best) break; spare[best.w.to.key + 'fuel'] -= best.q; F.push({ from: R.o, to: best.w.to, path: best.w.path, q: best.q, what: 'fuel', grade: gr }); left -= best.q; } R.o.b.stuck = left; }
  g.flows = F; hide(g, 'load', load); void used;
}

// ---- Time ----
export const priceNow = g => g.price;
const EVENTS = [
  { t: 'Trouble at sea far away', s: 'Oil is dear everywhere', by: 1.45, days: 70 }, { t: 'A cold winter', s: 'Everybody burns more oil', by: 1.25, days: 60 }, { t: 'Huge new field found abroad', s: 'There is oil to spare', by: .72, days: 80 }, { t: 'Factories slow down', s: 'Oil sells for less', by: .8, days: 70 }, { t: 'New car plant opens', s: 'People drive more', by: 1.3, days: 75 }, { t: 'Storm on the coast', s: 'No ships can leave the dock', by: 1.08, days: 25, shut: true },
];
export function tick(g, dt) {
  if (g.sale || dt <= 0) return; const d = dt / DAY; g.t += d; const r = () => hash(Math.floor(g.t * 40), g.seed, ++g.out); let made = 0;
  g.wob += (r() - .5) * d * 1.6 - g.wob * d * .03; g.wob = Math.max(-10, Math.min(12, g.wob)); g.lean = (g.lean || 1) + ((g.trend?.by || 1) - (g.lean || 1)) * Math.min(1, d * .09); g.price = (50 + g.wob + 5 * Math.sin(g.t / 160 + g.seed)) * g.lean; if (g.trend && (g.trend.days -= d) <= 0) { g.trend = null; g.shut = false; }
  if (Math.floor(g.t / 5) !== Math.floor((g.t - d) / 5)) { g.prices.push(Math.round(g.price * 10) / 10); if (g.prices.length > 146) g.prices.shift(); }
  for (const c of [...g.crews]) { if (g.t >= c.end) { const p = plot(g, c.plot); g.crews = g.crews.filter(o => o !== c); p.known = Math.max(p.known, c.n); got(g, 'scan'); g.mark++; say(g, 'back', { plot: p.id, n: c.n }); } }
  for (const y of g.yards) produce(g, y, d);
  g.tock = (g.tock || 0) + d; if (g.tock > .6) { g.tock = 0; assign(g); } const now = {}, add = (b, what, q, grade, less = 0) => { const k = b.key + what, v = q * d * Math.max(0, priceAt(g, b, what) * grade - less); now[k] = (now[k] || 0) + q; made += v; g.sold += q * d; if (g.order && g.order.town === b.key && what === 'oil') { g.order.got += q * d; } return v; };
  for (const f of g.flows) { if (f.y) { if (f.what === 'gas') { add(f.to, 'gas', f.q, 1); continue; } const q = Math.min(f.q, f.y.stock / d); f.y.stock -= q * d; f.y.sold += q * d; f.live = q; if (f.to.kind !== 'refinery') add(f.to, 'oil', q, f.y.grade); } else add(f.to, 'fuel', f.q, f.grade * .3 + .7); }
  // Trucks take what the pipes do not.
  for (const y of g.yards) { const b = unit(y, 'bay'), p = plot(g, y.id), t = g.W.towns[p.town], spare = Math.max(0, y.stock / 6 + (y.rate || 0) - y.pipe), q = g.hold || !b ? 0 : Math.min(UNITS.bay.rate[b.k - 1], spare, y.stock / d); if (b) { b.rate = q; } y.truck = q; if (q > 0) { y.stock -= q * d; y.sold += q * d; add({ ...t, key: 't' + t.k, kind: 'town' }, 'oil', q, y.grade, 5 + p.road.length * .22); } }
  let run = 0; for (const y of g.yards) for (const u of y.units) run += UNITS[u.t].run[u.k - 1]; for (const b of g.big) run += BIG[b.t].run * (b.k || 1); run += g.debt * .09 / YEAR + g.port * 2500; const cut = made * g.share, net = made - cut - run * d; g.cash += net; g.day = (g.day || 0) + (net / d - (g.day || 0)) * Math.min(1, d * .12);
  for (const [k, R] of g.rivals.entries()) theirs(g, k + 1, R, d, now); for (const k in g.use) if (!now[k]) now[k] = 0; for (const k in now) g.use[k] = (g.use[k] || 0) + (now[k] + (g.theirs?.[k] || 0) - (g.use[k] || 0)) * Math.min(1, d * .08);
  g.rate = g.yards.reduce((a, y) => a + (y.rate || 0), 0); g.best = Math.max(g.best, g.rate);
  const o = g.order; if (o) { if (o.got >= o.need) { g.cash += o.pay; g.order = null; g.quiet = g.t; got(g, 'order'); say(g, 'prize', { v: o.pay }); } else if ((o.days -= d) <= 0) { g.order = null; g.quiet = g.t; say(g, 'late'); } }
  if (g.sold > 3000 && !g.order && g.t - g.quiet > 34 && !g.yards.some(y => wells(y).some(w => w.broken)) && r() < d * .045) { const v = r(); g.quiet = g.t; if (v < .3 && g.rate > 40 && !g.trend) { const t = g.W.towns[Math.floor(r() * g.W.towns.length)], reach = g.flows.some(f => f.to.key === 't' + t.k) || g.yards.some(y => plot(g, y.id).town === t.k); if (reach) { const need = nice(g.rate * 22); g.order = { town: 't' + t.k, name: t.name, need, got: 0, days: 75, pay: nice(need * g.price * .5) }; say(g, 'order'); } } else if (v < .72 && !g.trend) { const L = EVENTS.filter(e => !e.shut || g.port), e = L[Math.floor(r() * L.length)]; g.trend = { by: e.by, days: e.days, title: e.t }; g.shut = !!e.shut; tell(g, e.t, e.s); say(g, e.by > 1 ? 'bell' : 'low'); } else if (r() < [0, 1, .6, .12][g.tools.fix]) { const L = g.yards.flatMap(y => wells(y).filter(w => w.rate > 0).map(w => [y, w])); if (L.length) { const [y, w] = L[Math.floor(r() * L.length)]; w.broken = 30; say(g, 'broke', { w: w.id, plot: y.id, name: y.name }); } } }
  if (!g.yards.length && !g.sale) { /* the next sale comes soon */ } if (g.t >= g.saleAt) { if (g.t > g.saleAt + 45) { openSale(g); endSale(g); g.called = false; tell(g, 'The land sale went on without you'); } else if (!g.called) { g.called = true; say(g, 'called'); } }
  goals(g); if (g.cash < 0) { g.red = (g.red || 0) + d; if (!g.asked || g.t - g.asked > 25) { g.asked = g.t; say(g, 'poor'); } } else g.red = 0;
}
export const canSale = g => !g.sale && g.t >= g.saleAt && g.lots.length > 0, early = g => g.round === 1 && !g.sale && !g.crews.length;
export function goSale(g) { if (g.sale) return null; if (!canSale(g) && !early(g)) return 'Not yet'; g.called = false; const no = openSale(g); if (no) { g.round++; endLess(g); } return no; }
const endLess = g => { g.sale = { lots: [], live: null, purse: [0, 0, 0] }; g.round--; endSale(g); };
function produce(g, y, d) {
  const tank = unit(y, 'tank'), hold = UNITS.tank.hold[tank.k - 1], C = unit(y, 'clean'), room = Math.max(0, hold - y.stock) / d; let all = 0, wet = 0, gas = 0; const L = []; for (const w of wells(y)) { if (w.gush > 0) w.gush -= d * DAY; if (w.fire > 0 && (w.fire -= d * DAY) <= 0) say(g, 'out', { w: w.id, plot: y.id }); if (w.broken && g.tools.fix > 1 && (w.broken -= d * 8) <= 1) { w.broken = 0; say(g, 'mended', { w: w.id, plot: y.id }); } const F = flowOf(g, y, w), s = F.oil + F.water, q = Math.min(s, UNITS.well.rate[w.k - 1]); w.can = s; w.rate = 0; w.gasRate = 0; w.why = w.broken ? 'broken' : w.fire > 0 ? 'fire' : !s && !F.gas ? w.hit ? 'dry' : 'drill' : null; if (w.why) continue; w.gasRate = F.gas; if (F.gas) { gas += F.gas; for (const k of w.gas || []) y.left[k] = Math.max(0, y.left[k] - (y.gasOut || 0) * d / (w.gas.length)); } if (s) L.push({ w, F, q, s }); all += q; }
  const f = all > room ? room / all : 1; let oil = 0; for (const { w, F, q, s } of L) { w.rate = q * f; if (f < .9) w.why = 'full'; const o = q * f * F.oil / s; oil += o; wet += q * f - o; for (const k in F.by) y.left[k] = Math.max(0, y.left[k] - o * d * F.by[k] / F.oil); }
  const cl = C ? Math.min(oil + wet, UNITS.clean.rate[C.k - 1]) : 0, sh = oil + wet ? cl / (oil + wet) : 0; if (C) { C.rate = cl; g.got.cleaned = (g.got.cleaned || 0) + cl * d; } const inn = oil * sh + (oil + wet) * (1 - sh), val = oil * sh + .7 * oil * (1 - sh); if (inn > 0) { y.grade = (y.stock * y.grade + val * d) / (y.stock + inn * d); y.stock += inn * d; } y.gas = gas; y.rate = oil; tank.in = [y.grade < .9 ? y.stock : 0, 0, y.grade >= .9 ? y.stock : 0]; rival(g, y, d);
}
export function mend(g, y, id) { const w = y.units.find(u => u.id === id); if (!w?.broken) return 'It works'; w.broken = 0; g.quiet = g.t; say(g, 'mended', { w: id, plot: y.id }); return null; }
export function cap(g, id) { const y = yard(g), w = y.units.find(u => u.id === id); if (!(w?.gush > 0)) return 'Nothing to cap'; w.gush = 0; const v = nice(5e4 * y.level); g.cash += v; got(g, 'cap'); say(g, 'prize', { v, w: id }); return null; }
export function douse(g, id) { const w = yard(g).units.find(u => u.id === id); if (!(w?.fire > 0)) return 'No fire'; w.fire -= 1.5; if (w.fire <= 0) say(g, 'out', { w: id }); return null; }

// ---- Rivals ----
// They drill what they win, sell to the same towns, and go under when they pay too much for dry land.
function theirs(g, k, R, d, now) {
  if (R.state !== 'up') { R.rate = 0; return; } R.rate = 0; const T = g.theirs ||= {}; if (k === 1) for (const q in T) T[q] = 0; for (const p of g.plots) if (p.owner === k) { if (p.works == null && g.t >= p.starts) { p.works = p.good ? 1 : 0; R.cash -= 5e5; g.mark++; tell(g, p.good ? `${who(k)} struck oil at ${p.name}` : `${who(k)} drilled a dry hole at ${p.name}`, '', p.id); } if (p.works) { const all = rock(p).bbl; p.out = Math.min(1, (p.out || 0) + d * .00055); const q = Math.min(all * .0009, 90 * 1.7 ** (p.level - 1) * (1 + p.good * .4)) * (1 - p.out) ** .5; R.rate += q; const s = site(g, p), t = p.town ??= g.W.towns.map(t => ({ k: t.k, d: Math.hypot(t.x - s.x, t.z - s.z) })).sort((a, b) => a.d - b.d)[0].k; T['t' + t + 'oil'] = (T['t' + t + 'oil'] || 0) + q; } }
  R.cash += d * (R.rate * g.price * .55 - 1800 - 900 * g.plots.filter(p => p.owner === k).length); if (R.cash < 0) R.low += d; else R.low = Math.max(0, R.low - d);
  if (R.low > 60 && !g.plots.some(p => p.fire === k)) { const p = g.plots.filter(p => p.owner === k).sort((a, b) => (b.works || 0) - (a.works || 0))[0]; if (p) { p.fire = k; p.ask = nice(worth(p) * .22 * (1 - (p.out || 0)) + 1e5); p.owner = k; if (!g.lots.includes(p.id)) g.lots.push(p.id); R.low = 0; g.mark++; tell(g, `${who(k)} is short of money`, `${p.name} goes into the next land sale${p.works ? ', pumps and all' : ''}.`, p.id); } }
  if (R.cash < -4e6 || R.low > 150) { R.state = 'gone'; for (const p of g.plots) if (p.owner === k) { p.owner = null; p.state = 'rumour'; p.ask = nice(worth(p) * .2 + 1e5); if (g.lots.length < 6 && !g.lots.includes(p.id)) g.lots.push(p.id); } g.mark++; tell(g, `${who(k)} has gone under`, 'Its lands are for sale.'); } void now;
}
export const table = g => [{ k: 0, name: 'You', rate: g.rate || 0, lands: g.yards.length, color: MINE }, ...RIVALS.map((R, k) => ({ k: k + 1, name: R.name, color: R.color, rate: g.rivals[k].rate, lands: g.plots.filter(p => p.owner === k + 1).length, gone: g.rivals[k].state !== 'up' }))].sort((a, b) => b.rate - a.rate);
// A rival with land close by drills sideways into your oil. Your own hole in its way stops it.
function rival(g, y, d) {
  const G = y.G, V = y.rival; if (!V) { if (g.t - y.since < 90 || y.beat > 1 || g.goal < 6 || y.look && g.t < y.look) return; y.look = g.t + 20; const s = site(g, plot(g, y.id)), n = g.plots.filter(p => p.owner > 0 && g.rivals[p.owner - 1].state === 'up').map(p => ({ p, o: site(g, p) })).map(o => ({ ...o, d: Math.hypot(o.o.x - s.x, o.o.z - s.z) })).sort((a, b) => a.d - b.d)[0]; if (!n || n.d > 15 || hash(y.id, Math.floor(g.t / 20), g.seed) > .4) return; const side = n.o.x < s.x ? 0 : 1, L = G.pockets.map((p, k) => ({ p, k })).filter(({ p, k }) => p.kind === 'oil' && y.left[k] > p.bbl * .5).sort((a, b) => side ? b.p.x - a.p.x : a.p.x - b.p.x)[0]; if (!L) { y.beat = 9; return; } y.rival = { who: n.p.owner, side, r: Math.min(L.p.water - 1, Math.round(L.p.y)), k: L.k, len: 1, t: 0, state: 'dig', took: 0 }; say(g, 'rival', { who: n.p.owner, plot: y.id, name: y.name }); return; }
  const c = V.side ? G.C - 1 - V.len : V.len; if (V.state === 'dig') { V.t += d; if (V.t < 3.6) return; V.t = 0; if (pipeAt(y, c, V.r) || pipeAt(y, c, V.r - 1) && pipeAt(y, c, V.r + 1)) { V.state = 'stopped'; V.t = 0; g.cash += V.prize = nice(1.5e5 * 1.5 ** (y.level - 1)); got(g, 'block'); say(g, 'blocked', { v: V.prize }); return; } V.len++; if (G.pid[G.at(c, V.r)] === V.k && (V.in = (V.in || 0) + 1) > 1) { V.state = 'take'; say(g, 'stolen', { who: V.who, plot: y.id, name: y.name }); } }
  else if (V.state === 'take') { const q = Math.min(y.left[V.k], d * 70 * 1.5 ** (y.level - 1)); y.left[V.k] -= q; V.took += q; g.rivals[V.who - 1].cash += q * 25; if (y.left[V.k] <= 0) { V.state = 'stopped'; V.t = 0; } } else if ((V.t += d) > 12) { y.beat++; y.rival = null; y.since = g.t; }
}
export const rivalCells = (y, V = y.rival) => V ? Array.from({ length: V.len }, (_, k) => [V.side ? y.G.C - 1 - k : k, V.r]) : [];

// ---- Money from others ----
export const worthOf = g => Math.max(0, g.cash - g.debt + g.yards.reduce((a, y) => a + y.left.reduce((b, v, k) => b + (y.G.pockets[k].kind === 'oil' && wells(y).some(w => w.hit?.includes(k)) ? v * 9 : 0), 0) + y.units.reduce((b, u) => b + UNITS[u.t].cost * u.k * .5, 0), 0) + g.big.reduce((a, b) => a + BIG[b.t].cost * .5, 0));
export const credit = g => Math.max(0, nice(1.2e6 + worthOf(g) * .35) - g.debt), LOAN = g => nice(Math.max(5e5, Math.min(credit(g), 5e5 * 1.5 ** Math.max(0, g.round - 1))));
export function borrow(g) { let c = Math.min(LOAN(g), credit(g)); if (c < 1e5 && g.cash < 1e5) c = 5e5; if (c < 1e5) return 'The bank will not lend more yet'; g.cash += c; g.debt += c; say(g, 'prize', { v: c }); return null; }
export function repay(g) { const c = Math.min(g.debt, Math.max(0, g.cash), Math.max(LOAN(g), 5e5)); if (c <= 0) return 'Nothing to pay back'; g.cash -= c; g.debt -= c; if (g.debt < 1) g.debt = 0; return null; }
export const stake = g => nice(4e5 + worthOf(g) * .24);
export function investor(g) { if (!has1(g, 'invest')) return 'Not yet'; if (g.share >= .6) return 'Nobody will buy more'; const v = stake(g); g.cash += v; g.share = +(g.share + .2).toFixed(2); g.mark++; got(g, 'invest'); say(g, 'prize', { v }); return null; }
export function buyBack(g) { if (!g.share) return 'It is all yours'; const v = nice(stake(g) * 1.5); if (!pay(g, v)) return 'Not enough money'; g.share = +(g.share - .2).toFixed(2); say(g, 'up', {}); return null; }

// ---- Goals: one at a time, each one opens something or pays ----
const count = k => (g => [g.got[k] || 0, 1]), beat = k => (g => [Math.min(k, table(g).findIndex(o => o.k === 0) < 0 ? 0 : table(g).slice(table(g).findIndex(o => o.k === 0) + 1).length * ((g.rate || 0) > 0)), k]), rate = q => (g => [Math.min(q, g.rate || 0), q]);
export const GOALS = [
  { say: 'Send your crew to check a rumour', of: count('scan'), pay: 5e4, tool: 'pin' }, { say: 'Win land at the sale', of: count('land'), pay: 1e5, tool: 'sale' }, { say: 'Put a pump on your land', of: count('put_well'), pay: 5e4, tool: 'well' }, { say: 'Drag the drill down to the oil', of: count('strike'), pay: 1e5 }, { say: 'Lay a pipeline to a town', of: g => [g.flows.some(f => f.what === 'oil' && f.q > 1) ? 1 : 0, 1], pay: 2e5, tool: 'line', gives: 'clean' },
  { say: 'Add a cleaner, clean oil sells for more', of: count('put_clean'), pay: 1e5, tool: 'clean' }, { say: 'Bring up 200 barrels a day', of: rate(200), pay: 2e5, gives: 'tools' }, { say: 'Buy a better tool', of: count('tool'), pay: 1.5e5, tool: 'tools' }, { say: 'Win a second land', of: g => [Math.min(2, g.yards.length), 2], pay: 3e5 }, { say: 'Bring up 500 barrels a day', of: rate(500), pay: 5e5, gives: 'refinery' },
  { say: 'Overtake a rival', of: beat(1), pay: 5e5, tool: 'co' }, { say: 'Build a refinery on your pipeline', of: g => [g.flows.some(f => f.what === 'fuel') ? 1 : 0, 1], pay: 8e5, tool: 'refinery', gives: 'gas' }, { say: 'Fill a big order', of: count('order'), pay: 5e5, gives: 'invest' }, { say: 'Overtake two rivals', of: beat(2), pay: 1e6, gives: 'port' }, { say: 'Build the dock and sell abroad', of: count('port'), pay: 1.5e6, tool: 'port' }, { say: 'Bring up 2,000 barrels a day', of: rate(2000), pay: 2e6 },
  { say: 'Overtake them all', of: beat(3), pay: 5e6, gives: 'won' }, { say: 'Bring up 5,000 barrels a day', of: rate(5000), pay: 5e6 }, { say: 'Bring up 12,000 barrels a day', of: rate(12000), pay: 2e7 },
];
export function goals(g) { const G = GOALS[g.goal]; if (!G) return; const [a, b] = G.of(g); if (a >= b) { g.cash += G.pay; g.goal++; if (G.gives) g.open[G.gives] = 1; if (G.gives === 'won') g.won = true; say(g, 'goal', { v: G.pay, say: G.say, gives: G.gives }); } }
