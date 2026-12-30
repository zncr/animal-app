// Estimates of what is in the ground, by field, region and company. An estimate is the truth times an error, and the
// error shrinks as scans, wells and production add up. A field nobody has drilled into is never listed, whatever
// its shape on a scan, because no scan can say whether it holds anything.
import { shotWith } from './gear.js';
import { N, NB, BLOCK, LAYERS, EXPECT, REGIONS } from './data.js';
import { X, Y, blockOf, blockName, biome, at } from './geology.js';
import { hash, clamp } from './rng.js';
import { lines, done, covers } from './survey.js';
import * as money from './money.js';
import * as stats from './stats.js';

const GET = { oil: .28, gas: .75 };   // share of a field that can be got out, as in flow.js
export const Z80 = 1.2816;            // eight outcomes in ten fall within this many standard errors
export function start(g) { g.reserves = { known: {} }; g.book = book(g); stats.start(g); }

// Which blocks a trap lies under, weighted by how high the rock stands there. Shape only: it does not say how full it is.
const cache = new WeakMap();
function spread(w, id) {
  let c = cache.get(w); if (!c) { c = new Map(); cache.set(w, c); for (const t of w.traps) c.set(t.id, {}); for (const t of w.traps) { const map = w.trapAt[t.layer], seen = c.get(t.id); for (const i of cellsOf(map, t)) { const b = blockOf(i); seen[b] = (seen[b] || 0) + Math.max(0, t.crest + t.closure - w.tops[t.layer][i]); } } for (const o of c.values()) { const s = Object.values(o).reduce((a, b) => a + b, 0) || 1; for (const b in o) o[b] /= s; } }
  return c.get(id);
}
function cellsOf(map, t) { const out = [], st = [t.crestAt], seen = new Set(st); while (st.length) { const i = st.pop(); out.push(i); for (const j of [i + 1, i - 1, i + N, i - N]) if (j >= 0 && j < N * N && map[j] === t.id && !seen.has(j)) { seen.add(j); st.push(j); } } return out; }
const norm = (a, b, s) => clamp(Math.sqrt(-2 * Math.log(1 - hash(a, b, s) * .9999)) * Math.cos(6.2832 * hash(a, b, s + 1)), -2.2, 2.2);

// How far off the figure may be, as a share of itself (a standard error on a log scale).
function doubt(g, t, sp) {
  const w = g.world; let info = 1.5; const s3 = done(g, 's3d'), s2 = lines(g), mid = b => at((b % NB) * BLOCK + 4, (b / NB | 0) * BLOCK + 4); let a = 0, line = 0;
  if (s3.length || s2.length) for (const b in sp) { const m = mid(+b), x = b % NB, y = b / NB | 0; if (s3.some(s => covers(s, m))) a += sp[b]; line += sp[b] * Math.min(2, s2.filter(s => s.dir === 'x' ? (Y(s.i) / BLOCK | 0) === y && covers(s, at(X(m), Y(s.i))) : (X(s.i) / BLOCK | 0) === x && covers(s, at(X(s.i), Y(m)))).length); }
  info += 9 * a + 3 * line; if (a && shotWith(g, { key: 's3d' }).again && g.wells.some(o => o.owner === 1 && o.comp?.trap === t.id)) info += 45 * a;   // scanned again, so what has moved can be seen
  for (const o of g.wells) if (o.state !== 'drilling' && o.reached > t.layer && w.trapAt[t.layer][o.i] === t.id) info += o.owner === 1 ? 2.5 : 1;
  const gone = (g.traps[t.id] || 0) / (t.inPlace * GET[t.type]); info += 260 * Math.min(1, gone) ** 1.3;   // how pressure falls as oil comes out is the best evidence of all
  return (g.perks?.ground || 1) / Math.sqrt(info);
}
// Every field somebody has found: { id, name, type, region, who found it, day, made so far, low, mid, high left in the ground,
// prov, prob, poss (the same, as parts that add up), sigma, share: { owner: part of the field under its land } }.
export function fields(g) {
  const w = g.world;
  return Object.entries(g.reserves.known).map(([id, k]) => {
    const t = w.traps[id], sp = spread(w, t.id), sigma = doubt(g, t, sp), all = t.inPlace * GET[t.type], guess = all * Math.exp(norm(t.id, 41, g.seed) * sigma), made = g.traps[id] || 0;
    const low = Math.max(0, guess * Math.exp(-Z80 * sigma) - made), mid = Math.max(low, guess - made), high = Math.max(mid, guess * Math.exp(Z80 * sigma) - made), share = {}; for (const b in sp) share[g.owner[b]] = (share[g.owner[b]] || 0) + sp[b];
    return { id: +id, name: `${blockName(blockOf(k.i))} ${LAYERS[t.layer].name.split(' ')[0]}`, layer: t.layer, type: t.type, region: biome(w, k.i), who: k.who, day: k.day, i: k.i, made, low, mid, high, prov: low, prob: mid - low, poss: high - mid, sigma, share };
  });
}
const none = () => ({ prov: 0, prob: 0, poss: 0, made: 0 }), empty = () => ({ oil: none(), gas: none() });
const put = (o, f, k) => { const p = o[f.type]; p.prov += f.prov * k; p.prob += f.prob * k; p.poss += f.poss * k; p.made += f.made * k; };
export const byRegion = (g, list = fields(g)) => { const o = {}; for (const r in REGIONS) o[r] = empty(); for (const f of list) put(o[f.region], f, 1); return o; };
// Split by whose land lies over each field. Owner 0 is land nobody has leased.
export const byCompany = (g, list = fields(g)) => { const o = { 0: empty(), 1: empty() }; for (const f of g.firms || []) o[f.who] = empty(); for (const f of list) for (const who in f.share) put(o[who] ||= empty(), f, f.share[who]); return o; };
// The month's figures by company, kept so that share prices do not need the whole sum every day.
const book = g => { const o = byCompany(g); for (const w in o) for (const t of ['oil', 'gas']) for (const k in o[w][t]) o[w][t][k] = Math.round(o[w][t][k]); return o; };
export function rebook(g) { g.book = book(g); }

// What a rival says it has. It knows its own land a little differently from you, and some of them boast.
export function claims(g, who) { const f = g.firms[who - 2], b = g.book[who] || empty(), k = f.puff * (1 + .24 * (hash(who, g.year, g.seed) - .5)); return { oil: (b.oil.prov + b.oil.prob * .6) * k, gas: (b.gas.prov + b.gas.prob * .6) * k }; }

// What may still be waiting to be found in a region: the usual total for such country, less what has turned up.
export function unfound(g, list = fields(g)) {
  const o = {}; for (const r in REGIONS) { o[r] = {}; for (const t of ['oil', 'gas']) { const got = list.filter(f => f.region === r && f.type === t).reduce((a, f) => a + f.mid + f.made, 0), [lo, mid, hi] = EXPECT[r][t].map(v => v * 1e6); o[r][t] = [Math.max(0, lo - got), Math.max(hi * .04, mid - got), Math.max(hi * .12, hi - got)]; } } return o;
}
// The geologist's one line on how sure a figure is.
export const sure = s => s < .12 ? 'Very sure' : s < .25 ? 'Fairly sure' : s < .45 ? 'Rough' : 'Little more than a guess';

function find(g, id, who, i) {
  if (g.reserves.known[id]) return; g.reserves.known[id] = { day: g.day, who, i }; const f = fields(g).find(f => f.id === +id);
  money.foundOil?.(g, { barrels: f.mid, type: f.type, who, i });
  if (who === 1) tell(g, f);
}
const say = (v, t) => t === 'oil' ? `${(v / 1e6).toFixed(1)} million barrels` : `${(v / 1e6).toFixed(1)} billion cubic feet`;
const tell = (g, f) => money.tell(g, 'good', `New field: ${f.name}`, `Our first guess is ${say(f.low, f.type)} to ${say(f.high, f.type)} that could be got out. More wells, 3D seismic and time will narrow it.`, f.i);
export function day(g, r) {
  if (!g.reserves) start(g);
  for (const w of g.wells) {
    if (w.state === 'drilling' || w.told) continue;
    if (w.owner === 1) { for (const f of w.found || []) if (f.pay > 0 && f.trap != null) find(g, f.trap, 1, w.i); if (w.state !== 'decide') w.told = 1; }
    else { if (w.comp) find(g, w.comp.trap, w.owner, w.i); w.told = 1; }
  }
  if (g.day % 30 === 0) rebook(g); stats.day(g, r);
}
