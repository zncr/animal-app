// The first weeks, and the rumours that go on after them. A new company starts with a tired well that still earns a little,
// people talking of oil in six places, one scan crew, and a land sale on the first of March where rivals bid too.
// g.tips = [{ id, n, i, real, fluid, k, trap, key, day, by: [{ who, from, to }] }]   real is never shown until someone looks
import { N, NB, BUILDINGS } from './data.js';
import { at, X, Y, RES, payAt, column, blockOf, slopeAt } from './geology.js';
import { hash, rng } from './rng.js';
import { tell, cost, can, pay } from './money.js';
import { potential } from './flow.js';
import { seen, sight } from './survey.js';
import { START, centre, landPrice } from './rivals.js';
import { big } from './kit.js';

export const OPENS = 59;   // the first of March
const dist = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b));
// What people say. The first group is told of oil, the second of gas. Any of them can be wrong, and a few are told only when they are.
export const TALES = {
  farmer: ['A farmer says the water from a new well tastes of oil.', 'oil'], ducks: ['Ducks leave this pond with black, sticky feathers.', 'oil'], road: ['Road diggers here cut into sand that was black and smelled of tar.', 'oil'], creek: ['A rainbow film floats on the creek after dry weeks.', 'oil'],
  goat: ['A goat keeper greases cart wheels with something that oozes from the bank.', 'oil'], old: ['An old driller swears the crew here was told to stop just as the mud turned black.', 'oil'],
  flame: ['Children light the bubbles in this creek, and they burn.', 'gas'], well: ['A water well here hisses, and the lamp beside it flared up.', 'gas'],
  stick: ['A man with a forked stick walked this field, and says it pulled down hard.', 'oil'],
};
const WRONG = { oil: ['The film was rust from iron in the soil. There is no oil here.', 'It was old engine grease someone had dumped.', 'Nothing here but peat, which looks black too.'], gas: ['It was marsh gas from rotting leaves. It says nothing about the rock below.'] };
export const tale = t => TALES[t.key][0], live = (g, t) => g.owner[blockOf(t.i)] === 0;
export const checked = (g, t) => ['walk', 's2d', 's3d'].some(k => seen(g, k, t.i));
export const visited = (g, t) => seen(g, 'walk', t.i);
// What a visit on foot found, in one line.
export const verdictOf = (g, t) => !visited(g, t) ? '' : t.real ? `It is true. Real ${t.fluid} is leaking out here, so there is, or was, some below.` : WRONG[t.fluid][Math.floor(hash(t.i, 3, g.seed) * WRONG[t.fluid].length)];
export const known = (g, i) => (g.tips || []).filter(t => t.real && visited(g, t) && dist(t.i, i) <= 5);
export const crewsAt = (g, t) => t.by.filter(o => g.day >= o.from && g.day <= o.to), beenAt = (g, t) => t.by.filter(o => g.day > o.to);
export const early = g => !!g.tips && g.day < OPENS && !!g.auction?.lots;

// A good place that leaks, or a place that only looks like one.
const roomy = (g, i, near, gap) => g.world.height[i] > 6 && slopeAt(g.world, i) < .3 && !g.owner[blockOf(i)] && near.every(o => dist(o, i) >= gap && blockOf(o) !== blockOf(i)) && !g.world.buyers.some(b => dist(b.i, i) < 7) && !g.wells.some(w => dist(w.i, i) < 7);
function realSpot(g, r, near, reach, want) {
  const w = g.world, deep = g.year < 1915 ? 1250 : 3600, L = w.traps.filter(t => t.fill && t.type === want && dist(t.crestAt, w.start) < reach && w.tops[t.layer][t.crestAt] + w.height[t.crestAt] < deep && (g.traps[t.id] || 0) < 1e4).sort((a, b) => dist(a.crestAt, w.start) - dist(b.crestAt, w.start));
  for (const t of L) for (let go = 0; go < 30; go++) { const a = r() * 6.28, d = 1 + r() * 3, x = Math.round(X(t.crestAt) + Math.cos(a) * d), y = Math.round(Y(t.crestAt) + Math.sin(a) * d); if (x < 2 || y < 2 || x > N - 3 || y > N - 3) continue; const i = at(x, y); if (roomy(g, i, near, 9) && w.trapAt[t.layer][i] === t.id && payAt(w, t.layer, i) > 5) return { i, k: t.layer, trap: t.id }; }
  return null;
}
function falseSpot(g, r, near, reach) { const w = g.world; for (let go = 0; go < 500; go++) { const x = r.int(4, N - 5), y = r.int(4, N - 5), i = at(x, y); if (dist(i, w.start) < reach && roomy(g, i, near, 9) && RES.every(k => payAt(w, k, i) <= 0)) return { i }; } return null; }
// empty: oil really leaks out here, but so much has leaked that nothing worth having is left. Only a drill finds that out.
function add(g, r, real, fluid, reach, empty = false) {
  const near = [g.world.start, ...g.tips.map(t => t.i)], s = real && empty ? leaky(g, r, near, reach) : real ? realSpot(g, r, near, reach, fluid) || realSpot(g, r, near, reach * 1.7, fluid) : falseSpot(g, r, near, reach); if (!s) return null;
  const used = new Set(g.tips.map(t => t.key)), keys = Object.keys(TALES).filter(k => TALES[k][1] === fluid && (k !== 'stick' || !real && g.year < 1950) && (k !== 'old' || g.day > 0 || g.year > 1920)), key = keys.filter(k => !used.has(k)).length ? r.pick(keys.filter(k => !used.has(k))) : r.pick(keys);
  const t = { id: g.next++, n: g.tipN = (g.tipN || 0) + 1, real, fluid, key, day: g.day, by: [], ...(empty ? { empty } : {}), ...s }; g.tips.push(t); return t;
}

const leaky = (g, r, near, reach) => { const s = falseSpot(g, r, near, reach); return s && { ...s, k: RES[0], trap: null }; };

// The tired well that comes with the company: pump jack, separator and tank, all working.
function oldWell(g, kit) {
  const w = g.world, L = w.traps.filter(t => t.fill && t.type === 'oil' && t.layer === RES[0] && w.height[t.crestAt] > 6 && dist(t.crestAt, w.start) < 70 && !w.buyers.some(b => dist(b.i, t.crestAt) < 6)).sort((a, b) => a.inPlace - b.inPlace);
  for (const t of L) {
    const i = t.crestAt, k = t.layer, col = column(w, i), o = { id: g.next++, owner: 1, i, k, rig: g.year < 1916 ? 'cable' : 'rotary', mud: 'mid', casing: 'basic', side: 0, dir: 0, state: 'flowing', depth: Math.round(col[k].top), run: 0, wait: 0, reached: k + 1, days: 0, spent: 0, gift: true, open: true, partner: null, name: 'Old Hollis', log: [{ k, depth: Math.round(col[k].top), rock: col[k].rockKey, name: col[k].name, pay: Math.round(col[k].pay), fluid: 'oil' }], found: [{ k, pay: col[k].pay, fluid: 'oil', trap: t.id }] };
    o.comp = { k, how: 'natural', stages: 0, fluid: 'oil', trap: t.id, day: 0, age: 3000, cum: 0 };
    const b = blockOf(i), cash = g.cash, quick = g.quick; g.owner[b] = 1; g.wells.push(o); g.cash = 1e12; g.quick = true;
    const no = kit(g, o); g.cash = cash; g.quick = quick; g.month = { in: {}, out: {} };
    if (no) { g.owner[b] = 0; g.wells.pop(); g.nodes = g.nodes.filter(n => n.key === 'office'); g.pipes = []; continue; }
    // As empty as it takes to give about 130 barrels a day.
    let lo = 0, hi = t.inPlace; for (let n = 0; n < 30; n++) { const m = (lo + hi) / 2; o.comp.cum = m; g.traps[t.id] = m; if (potential(g, o, 6).oil > 130) lo = m; else hi = m; } o.comp.cum = g.traps[t.id] = lo; return o;
  }
  return null;
}
// kit(g, well) builds what a well needs. It is handed in so that this file does not have to know how.
export function begin(g, kit) {
  const r = rng(g.seed * 97 + 11); g.tips = []; g.backers = g.harsh === 'brutal' ? 1 : 2; const w = oldWell(g, kit);
  for (const [real, fluid, empty] of [[true, 'oil'], [false, 'oil'], [true, 'oil'], [true, g.year < 1915 ? 'oil' : 'gas'], [false, g.year < 1915 ? 'oil' : 'gas'], [true, 'oil', true]]) add(g, r, real, fluid, 58, empty);
  // Each rival can only be in so many places. Where they look is no secret, what they find is.
  for (const f of g.firms) { const n = 1 + (r() < .55 ? 1 : 0); let from = r.int(5, 16); for (let k = 0; k < n; k++) { const t = r.pick(g.tips.filter(t => !t.by.some(o => o.who === f.who))); if (t) t.by.push({ who: f.who, from, to: from + 12 }); from += r.int(15, 22); } }
  g.tips.sort((a, b) => hash(a.i, 1, g.seed) - hash(b.i, 1, g.seed)); g.tips.forEach((t, k) => t.n = k + 1); g.tipN = g.tips.length;
  Object.assign(g.auction, { lots: g.tips.map(t => ({ b: blockOf(t.i), floor: Math.round(landPrice(g, blockOf(t.i)) * .8 / (g.year < 1950 ? 100 : 1000)) * (g.year < 1950 ? 100 : 1000), wells: 0, asked: false, tip: t.id })), opens: OPENS, phase: null, at: 0 });
  g.plain = [...new Set([...g.tips.map(t => t.trap), ...g.wells.map(w => w.comp?.trap)].filter(t => t != null))];   // the first finds are ordinary ones
  g.news = []; tell(g, 'info', `${g.name} is open for business`, `People talk of oil in ${g.tips.length} places. They are marked on the map. You have one scan crew, and the land goes up for bidding on 1 March, so choose which rumours to check first.${w ? ' Your old well, Old Hollis, still earns a little.' : ''}`, g.world.start);
}
// What a rival who has been there makes of it: true ones pull them on, false ones put most of them off. Now and then one bluffs.
export function pull(g, who, b) { const t = g.tips?.find(t => blockOf(t.i) === b); if (!t) return 0; const o = t.by.find(o => o.who === who && o.to < g.day); return !o ? .6 : t.real ? 3.2 : hash(who, b, g.seed) < .25 ? 2.4 : -9; }
// One crew until the bidding, or money would settle everything.
export const crewBusy = g => early(g) && g.surveys.find(s => s.ends > g.day && s.key !== 'core');

// ---- Later on ----
const REST = [55, 110];
export function day(g, r) {
  if (!g.tips || g.day < OPENS + 30) return; g.tipAt ??= g.day + r.int(...REST);
  g.tips = g.tips.filter(t => t.real && visited(g, t) || live(g, t) && g.day - t.day < 420);
  if (g.day < g.tipAt) return; g.tipAt = g.day + r.int(...REST); if (g.tips.filter(t => live(g, t) && !checked(g, t)).length > 3) return;
  const real = r() < .5, fluid = r() < .3 && g.year >= 1915 ? 'gas' : 'oil';
  if (r() < .3 && !g.seller) { g.seller = { real: r() < .6, fluid, price: Math.round(cost(g, r.in(45e3, 110e3)) / 100) * 100, day: g.day }; return; }
  const t = add(g, r, real, fluid, 90, real && r() < .25); if (t) tell(g, 'info', `Rumour ${t.n}`, `${tale(t)} It is marked on the map.`, t.i);
}
// Someone at the gate with a map. The map is a rumour like any other, only a little better than most.
export function buyMap(g) { const S = g.seller; if (!S) return 'They have gone'; if (S.price > g.cash) return 'Not enough cash'; pay(g, S.price, 'Scans'); g.seller = null; const r = rng(g.seed + g.day * 13), t = add(g, r, S.real, S.fluid, 95) || add(g, r, false, S.fluid, 95); if (t) { t.key = 'old'; tell(g, 'info', `Rumour ${t.n}`, 'The cross on the old map is on yours now. Send someone to look before you spend more.', t.i); } return null; }
export function sendAway(g) { g.seller = null; return null; }
