// How much oil or gas a scanned place could hold. A scan shows the shape and size of a fold, never how full it is, so the
// answer is a range: eight times in ten the truth lies inside it, if there is anything there at all.
import { CELL, LAYERS, SURVEYS } from './data.js';
import { payAt, blockOf } from './geology.js';
import { hash, clamp } from './rng.js';
import { sight, bright } from './survey.js';
import { fields } from './reserves.js';
import { topOf } from './helper.js';

export const GET = { oil: .28, gas: .75 };   // share that comes out with ordinary wells
const USUAL = .42;                            // a fold holds rather less than half of what it could, in the middle case
const cache = new WeakMap();
// For every fold: cubic metres of space between its grains if it were full, and the land it lies under.
function shapes(w) {
  let c = cache.get(w); if (c) return c; c = w.traps.map(t => ({ space: 0, cells: 0, blocks: new Set(), full: { ...t, fill: 1, contact: t.crest + t.closure } }));
  w.trapAt.forEach((map, k) => { if (map) for (let i = 0; i < map.length; i++) if (map[i] >= 0) { const s = c[map[i]], m = payAt(w, k, i, s.full); if (m > 0) { s.space += m * CELL * CELL * s.full.poro; s.cells++; s.blocks.add(blockOf(i)); } } });
  cache.set(w, c); return c;
}
const spread = (id, seed) => clamp((hash(id, 61, seed) + hash(id, 62, seed) + hash(id, 63, seed) - 1.5) * 2, -2, 2);   // about one standard error
// low, mid, high: barrels, or thousand cubic feet for gas, that could be pumped out. null when nobody has seen the shape yet.
export function amount(g, i, top = topOf(g, i)) {
  const w = g.world, k = top.k, id = w.trapAt[k][i], t = w.traps[id], known = t && g.reserves?.known[id] && fields(g).find(f => f.id === id);
  if (known) return { low: known.low, mid: known.mid, high: known.high, type: known.type, found: true, km: shapes(w)[id].cells * CELL * CELL / 1e6, blocks: shapes(w)[id].blocks.size, by: 'well', chance: top.chance };
  const s = sight(g, i); if (!['s2d', 's3d'].includes(s.by)) return null; const cube = s.by === 's3d', S = t && shapes(w)[id], glow = cube && bright(w, k, i) > .42;
  // The extent of the bright echo shows about how full the fold is. A line shows its size only.
  const err = cube ? .3 : .35, wide = cube && glow ? .32 : cube ? .5 : .74, space = !S ? 2.5e6 * (1 + hash(i >> 4, 5, g.seed)) : glow && t.fill ? t.inPlace / (.7 * (t.type === 'oil' ? 6.29 / 1.25 : 35.3 / 1000 * t.p0 * .95)) : S.space * USUAL;
  const gas = glow ? bright(w, k, i) > .72 : LAYERS[k].reservoir.gas > .5, deep = Math.max(200, top.depth), room = space * .7 * Math.exp(spread(id < 0 ? i >> 4 : id, g.seed) * err), mid = room * (gas ? 35.3 / 1000 * deep * .1 * .95 * GET.gas : 6.29 / 1.25 * GET.oil);
  return { low: mid * Math.exp(-1.2816 * wide), mid, high: mid * Math.exp(1.2816 * wide), type: gas ? 'gas' : 'oil', maybeGas: LAYERS[k].reservoir.gas, seenGas: glow, km: S ? S.cells * CELL * CELL / 1e6 : 1, blocks: S ? S.blocks.size : 1, by: s.by, chance: top.chance };
}
const digits = v => v >= 1e10 ? `${Math.round(v / 1e9)} billion` : v >= 1e9 ? `${(v / 1e9).toFixed(1)} billion` : v >= 1e7 ? `${Math.round(v / 1e6)} million` : v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : v >= 1e5 ? `${Math.round(v / 1e4) * 10},000` : v >= 1e3 ? `${Math.round(v / 1e3)},000` : 'under 1,000';
// "2.1 to 8.4 million barrels". Gas is sold by the thousand cubic feet, but people talk of cubic feet.
export function range(a) { const f = a.type === 'gas' ? 1000 : 1, lo = digits(a.low * f), hi = digits(a.high * f), [n, u] = lo.split(' '); return `${hi.split(' ')[1] === u && u ? n : lo} to ${hi} ${a.type === 'gas' ? 'cubic feet of gas' : 'barrels of oil'}`; }
export const short = a => { const f = a.type === 'gas' ? 1e6 : 1e6, u = a.type === 'gas' ? 'bn cu ft' : 'm bbl', d = v => v / f >= 10 ? Math.round(v / f) : +(v / f).toFixed(1); return `${d(a.low)}–${d(a.high)} ${u}`; };
// Six thousand cubic feet of gas hold about as much energy as a barrel of oil.
export const size = a => { const b = a.mid / (a.type === 'gas' ? 6 : 1); return b < 3e5 ? 'Tiny' : b < 2e6 ? 'Small' : b < 1e7 ? 'Medium' : b < 4e7 ? 'Large' : 'Giant'; };
export const place = v => clamp((Math.log10(Math.max(1, v)) - 5) / 3, 0, 1);   // 0.1 million barrels at one end of the scale, 100 million at the other
