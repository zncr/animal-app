// Finding out what is below. Nothing here is ever certain until a drill or a test hole has been there.
// A scan measures how strongly each shape sends sound back. Water is dull, oil is brighter, gas is brightest, but every reading has an error in it,
// and the chances are worked out from the reading the way a geologist would (Bayes), so they are honest: of all shapes given 60%, about 60% hold oil.
import { rng, hash } from './ground.js';
import { N } from './world.js';
import { rock, plot, site, say, tell, pay, nice, likely, LIKE, crewsFree, skill } from './rules.js';

export const SCANS = [null,
  { name: 'Walk the land', cost: 12e3, days: 5, say: 'Looks for oil seeping out. A first idea, no more' },
  { name: '2D scan', cost: 55e3, days: 11, say: 'Trucks shake the ground. Shows the shapes below, and a rough chance for each' },
  { name: '3D scan', cost: 190e3, days: 20, say: 'A whole grid of recorders. Much better chances, true sizes, and the pressure' },
  { name: 'Test hole', cost: 90e3, days: 9, say: 'A thin hole into one shape. Proves what is in it' }];
export const PLANE = { name: 'Survey plane', cost: 60e3, days: 10, n: 20, say: 'Flies over a big square and colours in where oil is likely' };
export const OILY = .62, HOME = 4 / 6, EACH = 2.1;
const MU = { water: .3, oil: .6, gas: .92 }, WIDE = [0, 0, .24, .13];
export const sized = p => rock(p).pockets.reduce((a, q) => a + (q.kind === 'gas' ? 0 : q.size), 0);   // how big all the shapes are together
export const scanDays = (g, n) => Math.ceil(SCANS[n].days / (g.tools.scan > 2 ? 1.7 : 1)), scanCost = (g, p, n) => nice(SCANS[n].cost * 1.35 ** (p.level - 1));
export const mine = p => p.owner === 0;
export function noScan(g, p, n, k = null) {
  if (!p || p.state === 'quiet' || p.owner > 0) return 'Nothing to look at'; if (n < 4 && p.known >= n) return 'You know this already'; if (n === 4 && (p.known < 2 || !rock(p).pockets[k])) return 'Scan it first, to see where to drill'; if (n === 4 && sure(p)[k]) return 'You know what is in it';
  if (g.crews.some(c => c.plot === p.id)) return 'Your crew is there already'; if (crewsFree(g) <= 0) return 'Your crew is busy'; return null;
}
export function scan(g, id, n, k = null) {
  const p = plot(g, id), no = noScan(g, p, n, k); if (no) return no; if (!pay(g, scanCost(g, p, n), 'scans')) return 'Not enough money'; const h = g.W.towns[0], s = site(g, p), trip = Math.max(1, Math.round(Math.hypot(s.x - h.x, s.z - h.z) / 9));
  g.crews.push({ plot: id, n, ...(n === 4 ? { k } : {}), from: g.t, there: g.t + trip, end: g.t + trip + scanDays(g, n) }); say(g, 'go'); return null;
}
// What is proven on a land: shape number to kind. From test holes and from your own drilling.
export const sure = p => p.sure || {};

// ---- The chance of a land, before anybody has seen the shapes ----
// A chance is drawn from the ways a look can turn out, and then kept with that same chance if there is oil (or the chance of none if there is not), which is what makes it honest.
const drawn = (r, oil, L) => { for (; ;) { let u = r(), k = 0; while (k < L.length - 1 && u >= L[k][0]) u -= L[k++][0]; const x = r.in(L[k][1], L[k][2]); if (r() < (oil ? x : 1 - x)) return x; } };
const before = p => p.site ? p.odds : p.k < 6 ? HOME : OILY;
function walked(p, who = 0) {
  const oil = p.good > 0; if (p.site) { const up = Math.max(0, Math.min(1, (p.odds - .1) / .46)); return drawn(rng(p.seed + 11), oil, [[1 - up, .06, .14], [up, .42, .7]]); }
  const low = Math.max(0, Math.min(1, (.74 - before(p)) / .29)); return drawn(rng(p.seed + who * 7919 + 11), oil, [[low, .3, .6], [1 - low, .62, .86]]);
}
// Every way a land of this depth can be filled: how many shapes of oil, water and gas, and how often. The same numbers ground.js builds with.
const ways = new Map(); function fills(level, first) {
  const L = Math.min(level, 6), key = L + (first ? 'f' : ''); if (ways.has(key)) return ways.get(key); const some = first ? .75 : .6, more = L > 2 ? 1 : 0, gas = L > 1 ? L > 3 ? [[1, 1 / 3], [2, 1 / 3], [3, 1 / 3]] : [[1, .5], [2, .5]] : [[0, 1]], good = new Map(), dry = new Map();
  // Now and then there is no room for a shape, so one less than planned happens too.
  const add = (M, o, w, g, p) => { for (const [a, b, c, q] of [[0, 0, 0, .94], [1, 0, 0, .02], [0, 1, 0, .02], [0, 0, 1, .02]]) if (o >= a && w >= b && g >= c && !(M === good && o - a < 1)) { const k = `${o - a},${w - b},${g - c}`; M.set(k, (M.get(k) || 0) + p * q); } };
  for (const [g, pg] of gas) { for (const [o, po] of [[1 + more, some * .2], [2 + more, some * .8], [3 + (L > 1) + (L > 3), 1 - some]]) { add(good, o, 1, g, pg * po * .6); add(good, o, 0, g, pg * po * .4); } [.15, .4, .38, .07].forEach((p, k) => add(dry, 0, k + 1 + more, g, pg * p)); }
  const list = M => [...M].map(([k, p]) => [...k.split(',').map(Number), p]), r = { good: list(good), dry: list(dry) }; ways.set(key, r); return r;
}
// How well these readings fit, over every way to share out the kinds among the shapes. F: one {oil, water, gas} for each shape.
const fact = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800];
function fit(F, Ls, lead = null) {
  const n = F.length + (lead ? 1 : 0); let T = new Map([[0, 1]]); for (const f of F) { const U = new Map(); for (const [k, v] of T) for (const [d, x] of [[1, f.oil], [16, f.water], [256, f.gas]]) if (x > 0) U.set(k + d, (U.get(k + d) || 0) + v * x); T = U; }
  let s = 0; for (const [o, w, g, p] of Ls) if (o + w + g === n) { const k = o + 16 * w + 256 * g - (lead ? { oil: 1, water: 16, gas: 256 }[lead] : 0); if (k >= 0) s += p * (T.get(k) || 0) * fact[o] * fact[w] * fact[g] / fact[n]; } return s;
}
const bell = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s));
// Every shape one by one: the chance of oil, of gas, how big, how deep, and how hard it pushes. The letters go by depth and say nothing about what is inside.
const unsure = v => Math.max(.005, Math.min(.995, v));   // only a hole in the ground is certain
const seen = new WeakMap(); function read(p, step, who, wide) {
  const known = who ? {} : sure(p), key = [step, who, wide, p.walked, JSON.stringify(known)].join(), old = seen.get(p); if (old?.key === key) return old.v;
  const P0 = p.walked || who ? walked(p, who) : before(p), M = fills(p.level, p.k < 6), L = rock(p).pockets.map((q, k) => {
    const r = rng(p.seed + who * 7919 + k * 131 + step * 17), x = MU[q.kind] + r.norm() * wide, f = {}; for (const t in MU) f[t] = known[k] ? +(known[k] === t) : 1e-6 + bell(x, MU[t], wide); const off = Math.exp(r.norm() * (step > 2 ? .08 : .28)); return { k, f, size: q.size * off, sure: known[k] || null, q };
  });
  const F = L.map(o => o.f), A = P0 * fit(F, M.good), Z = (1 - P0) * fit(F, M.dry), all = A + Z, v = { odds: Object.values(known).includes('oil') ? 1 : L.every(o => o.sure) ? 0 : unsure(all > 0 ? A / all : .5), list: L.map((o, i) => {
    const rest = F.filter((_, j) => j !== i), w = step > 2 ? .15 : .4, oil = o.sure ? +(o.sure === 'oil') : all > 0 ? P0 * o.f.oil * fit(rest, M.good, 'oil') / all : 0, gas = o.sure ? +(o.sure === 'gas') : all > 0 ? o.f.gas * (P0 * fit(rest, M.good, 'gas') + (1 - P0) * fit(rest, M.dry, 'gas')) / all : 0;
    return { k: o.k, odds: o.sure ? oil : unsure(oil), gas: Math.min(1, gas), sure: o.sure, size: o.size, lo: nice(o.size * (1 - w)), hi: nice(o.size * (1 + w)), deep: Math.round(o.q.y * 55 / 10) * 10, push: step > 2 || o.sure ? o.q.push : null }; }).sort((a, b) => a.deep - b.deep || a.size - b.size).map((o, i) => ({ ...o, abc: 'ABCDEFGHJKLM'[i] })) };
  seen.set(p, { key, v }); return v;
}
const wideOf = (g, step) => WIDE[step] * [0, 1, .84, .7][g.tools.scan] * (1 - .25 * skill(g, 'geo'));
// What a rival thinks after looking.
export const theirOdds = (p, step, who) => step > 1 ? read(p, 2, who, .2).odds : walked(p, who);
// The only thing the screens may show. step: how far your crew has looked. drilled: null, or 1 (it gives oil) or 0 (dry) once a rival has drilled there. list: one entry for each shape.
export function signs(g, p) {
  const step = p.known; if (p.works != null && p.owner !== 0) { const b = p.works ? rock(p).bbl * (1 - (p.out || 0)) : 0; return { step, drilled: p.works, odds: p.works, shapes: null, list: [], lo: nice(b * .85), hi: nice(b * 1.15), worth: nice(b * EACH) }; }
  const s = { step, drilled: null, odds: null, shapes: null, list: [], lo: null, hi: null, worth: null }; if (step < 1) return s; if (step < 2) { s.odds = walked(p); return s; }
  const R = read(p, step, 0, wideOf(g, step)); s.odds = R.odds; s.list = R.list; s.shapes = R.list.length; s.lo = nice(R.list.reduce((a, o) => a + (o.sure === 'oil' ? o.lo : 0), 0)); if (!Object.values(sure(p)).includes('oil')) s.lo = 0; s.hi = nice(R.list.reduce((a, o) => a + (o.odds > .12 ? o.hi : 0), 0)); s.worth = nice(R.list.reduce((a, o) => a + o.odds * o.size, 0) * .85 * EACH); return s;
}

// ---- The survey plane: a big square at a time ----
export const noPlane = (g, x, z) => (g.planes || []).length ? 'Your plane is flying already' : x < 0 || z < 0 || x + PLANE.n > N || z + PLANE.n > N ? 'Off the map' : null;
export const planeAt = (x, z) => [Math.max(0, Math.min(N - PLANE.n, Math.round(x - PLANE.n / 2))), Math.max(0, Math.min(N - PLANE.n, Math.round(z - PLANE.n / 2)))];
export function fly(g, x, z) { const no = noPlane(g, x, z); if (no) return no; if (!pay(g, PLANE.cost, 'scans')) return 'Not enough money'; g.planes = [{ x, z, n: PLANE.n, from: g.t, end: g.t + PLANE.days }]; say(g, 'go'); return null; }
// What the plane sees: the belts that oil lies in, blurred and with noise. 0 to 1.
export function glow(g, x, z) { const v = likely(g, x - 2, z - 1, .4), a = hash(x >> 1, z >> 1, g.seed + 31) - .5, b = hash(x >> 2, z >> 2, g.seed + 57) - .5; return Math.max(0, Math.min(1, (v - LIKE[0]) / (LIKE[1] - LIKE[0]) + a * .2 + b * .28)); }
export const airList = g => { const A = g.air || []; if (airs.get(A)?.length !== A.length) airs.set(A, A.map(o => ({ ...o, v: Array.from({ length: o.n * o.n }, (_, i) => +glow(g, o.x + i % o.n, o.z + (i / o.n | 0)).toFixed(3)) }))); return airs.get(A); }, airs = new WeakMap();
export const airAt = (g, x, z) => (g.air || []).some(o => x >= o.x && z >= o.z && x < o.x + o.n && z < o.z + o.n) ? glow(g, x, z) : null;
export function planes(g) { for (const o of [...(g.planes || [])]) if (g.t >= o.end) { g.planes = g.planes.filter(q => q !== o); g.air = [...(g.air || []).filter(q => q.x !== o.x || q.z !== o.z), { x: o.x, z: o.z, n: o.n }]; g.mark++; tell(g, 'The plane is back', 'Red and yellow ground is where oil is most likely.'); say(g, 'plane', { x: o.x, z: o.z }); } }
// A crew comes home with what it found.
export function home(g, c) { const p = plot(g, c.plot); if (!p) return; if (c.n === 1) p.walked = 1; if (c.n === 4) { const q = rock(p).pockets[c.k]; p.sure = { ...sure(p), [c.k]: q.kind }; p.cored = true; } else p.known = Math.max(p.known, c.n); }
