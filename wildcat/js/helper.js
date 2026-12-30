// Advice in plain words, worked out only from what the player could know: how good a spot looks, which scan to run next,
// the best places found so far, and the whole set of kit a well or building needs, priced and built in one go.
import { amount, range } from './amount.js';
import { SURVEYS, BUILDINGS, PIPES, BLOCK, N, LAYERS } from './data.js';
import { whyNotLease } from './auctions.js';
import { X, Y, blockOf, slopeAt } from './geology.js';
import { prospect, sight, covers } from './survey.js';
import { cost, can, stopped, arrives } from './money.js';
import { gives, accepts, end, potential, drained, pipeLimit, pipeCost, route, pathLength, endName, pressures } from './flow.js';
import { bid, room } from './trade.js';
import { pipeDays } from './engineer.js';
import { build, buildCost, canBuild, pipe, busy, surveyCost } from './game.js';

const dist = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b));
export const topOf = (g, i) => prospect(g, i).filter(o => !o.tight).sort((a, b) => b.chance - a.chance)[0];
// The scan that would teach most here for its price, or null when it is time to drill or leave.
export function nextScan(g, i) {
  const s = sight(g, i), top = topOf(g, i), ready = k => can(g, k, SURVEYS[k]) && !g.surveys.some(o => o.key === k && covers(o, i)), pay = k => surveyCost(g, k, i) < g.cash * .6;
  if (g.surveys.some(o => o.ends > g.day && covers(o, i))) return null;
  if (s.trust < .5 && ready('s2d') && pay('s2d')) return 's2d'; if (s.trust < .25 && ready('grav')) return 'grav'; if (!s.by && ready('walk')) return 'walk';
  if (s.trust >= .3 && s.trust < .8 && top.chance >= .24 && ready('s3d') && pay('s3d')) return 's3d'; return null;
}
// tone: good, fair, poor or none
export function verdict(g, i) {
  const s = sight(g, i), top = topOf(g, i), next = nextScan(g, i), p = top.chance, hit = top.why?.startsWith('Same fold'), out = (tone, word, why) => ({ tone, word, why, chance: p, top, next, by: s.by });
  if (g.surveys.some(o => o.ends > g.day && covers(o, i))) return out('none', 'A crew is scanning here', 'Let time run until they report.');
  if (hit && p > .5) return Object.assign(out('good', 'Very good spot', 'A well nearby has already found oil or gas in this fold.'), { next: null });
  if (!s.by) return out('none', 'Nobody knows yet', p > .1 ? 'Seeps are close by, but nothing has been scanned.' : 'No scan has covered this spot. Drilling now would be a blind guess.');
  const n = `about ${Math.max(1, Math.round(p * 10))} in 10`; if (p >= .48) return out('good', 'Good spot to drill', `The chance of a find is ${n}. That is as good as it gets before drilling.`);
  if (p >= .28) return out('fair', 'A fair gamble', `The chance of a find is ${n}. Most companies would drill this if they can afford a dry hole.`);
  if (p >= .15) return out('fair', next ? 'Look closer first' : 'A long shot', `The chance of a find is ${n}.`); return out('poor', 'Not worth drilling', 'The rock here is not folded into a trap, so oil would have slipped away.');
}
// The best places in everything scanned so far, a kilometre or more apart.
// aim leans it towards layers that more often hold oil, or gas.
let memos = {};
// A fold that has wells of yours already needs no more, unless it is still nearly full.
const crowded = (g, i, k) => { const t = g.world.trapAt[k][i], L = g.wells.filter(w => w.owner === 1 && w.comp?.trap === t && t >= 0); return L.length > 1 || L.length === 1 && (drained(g, L[0]) > .3 || dist(L[0].i, i) < 6); };
const lean = (g, i, aim) => !aim ? topOf(g, i) : prospect(g, i).filter(o => !o.tight && !crowded(g, i, o.k)).map(o => { const s = LAYERS[o.k].reservoir.gas; return { ...o, s: o.chance * (aim === 'gas' ? s : 1 - s) }; }).sort((a, b) => b.s - a.s)[0];
export function bestSpots(g, want = 3, aim = '') {
  const memo = memos[aim] || { key: '' };
  const S = g.surveys.filter(s => s.ends <= g.day && s.key !== 'core'), key = [want, g.seed, g.region, S.length, g.wells.filter(w => w.state !== 'drilling').length, g.wells.length, g.nodes.length, g.owner.join('').length, g.owner.reduce((a, o, k) => a + o * k, 0), g.people?.geo?.id].join(); if (memo.key === key) return memo.spots; const all = [];
  if (S.length) for (let y = 1; y < N; y += 2) for (let x = 1; x < N; x += 2) { const i = y * N + x, o = g.owner[blockOf(i)]; if (o > 1 || !S.some(s => s.key === 's2d' && !s.grid ? Math.abs(s.dir === 'x' ? y - Y(s.i) : x - X(s.i)) < 3 && Math.abs(s.dir === 'x' ? x - X(s.i) : y - Y(s.i)) < 50 : covers(s, i)) || busy(g, i)) continue; const t = lean(g, i, aim); if (t?.by && t.chance >= (aim ? .15 : .2) && (!aim || g.world.height[i] > 3 && (o === 1 || !whyNotLease(g, blockOf(i))))) all.push({ i, chance: t.chance, s: t.s ?? t.chance, name: t.name, mine: o === 1, k: t.k }); }
  all.sort((a, b) => b.s + (aim && b.mine ? .12 : 0) - a.s - (aim && a.mine ? .12 : 0)); const spots = []; for (const o of all) { if (spots.length >= want) break; if (!spots.some(p => dist(p.i, o.i) < BLOCK)) spots.push(o); } memos[aim] = { key, spots }; return spots;
}

// What a well would give with another pump on it, or none, whatever it has now if key is left out.
export function lifted(g, w, key) { if (key === undefined) return potential(g, w, 6); const h = Object.create(g); h.nodes = [...g.nodes.filter(n => n.on !== w.id), ...(key ? [{ id: -1, key, on: w.id, i: w.i }] : [])]; return potential(h, w, 6); }

// ---- Kit ----
const small = (g, path, kind, need, pIn, pOut) => { let best = null; for (const k of Object.keys(PIPES)) { if (!can(g, k, PIPES[k])) continue; const c = pipeLimit(g.world, path, kind, k, pIn, pOut).cap; if (c > 1) best = { size: k, cap: c }; if (c >= need) break; } return best; };
// Everything an open well still needs before its oil or gas can be sold. steps: [{ text, cost, run(ids) }]
export function setUp(g, w) {
  if (!w.comp || w.owner !== 1 || w.state !== 'flowing' || g.pipes.some(p => p.from === 'w' + w.id)) return null; if (w.comp.fluid === 'brine') return brineKit(g, w); const steps = [], q = potential(g, w, 6), weak = q.note?.includes('pump jack') && can(g, 'jack', BUILDINGS.jack) && !g.nodes.some(n => n.on === w.id), flow = Math.max(300, q.oil + q.water + q.gas * .02);
  const gassy = n => g.wells.some(o => o.comp?.fluid === 'gas' && g.pipes.some(p => p.from === 'w' + o.id && p.to === 'n' + n.id)), near = g.nodes.filter(n => n.key === 'sep' && dist(n.i, w.i) < 20 && gassy(n) === (w.comp.fluid === 'gas')).sort((a, b) => dist(a.i, w.i) - dist(b.i, w.i))[0], land = []; if (!near || !g.pipes.some(p => p.from === 'n' + near.id && p.kind === 'oil')) for (let i = 0; i < N * N; i++) if (dist(i, w.i) < 11 && dist(i, w.i) >= 1.9 && !canBuild(g, 'sep', i) && !canBuild(g, 'tank', i)) land.push(i); land.sort((a, b) => dist(a, w.i) + slopeAt(g.world, a) * 25 - dist(b, w.i) - slopeAt(g.world, b) * 25);
  const add = (text, c, run) => steps.push({ text, cost: c, run }), line = (a, b, kind, from, to, name) => { const path = route(g.world, a, b, 0); if (!path) return false; const s = small(g, path, kind, flow * 1.2, kind === 'raw' ? Math.max(30, q.p || 0) : BUILDINGS.sep.out, kind === 'raw' ? BUILDINGS.sep.out : .2); if (!s) return false; add(name, pipeCost(g, path, s.size), ids => pipe(g, from(ids), to(ids), kind, s.size, 0)); return true; }, make = (key, i) => add(BUILDINGS[key].name, buildCost(g, key, i), ids => { const no = build(g, key, i); if (!no) ids[key] = 'n' + g.nodes.at(-1).id; return no; });
  if (weak) make('jack', w.i); let sep = near?.i; if (!near) { if (!land.length) return { steps, cost: 0, no: 'There is no level ground on your lease near this well' }; sep = land[0]; make('sep', sep); }
  const raw = near ? 'n' + near.id : null; if (!line(w.i, sep, 'raw', () => 'w' + w.id, ids => raw || ids.sep, 'Pipe from the well to the separator')) return { steps, cost: 0, no: 'No pipe can reach the separator from here' };
  if (w.comp.fluid !== 'gas' && !(near && g.pipes.some(p => p.from === raw && p.kind === 'oil'))) {
    const old = g.nodes.filter(n => n.key === 'tank' && dist(n.i, sep) < 14).find(n => { const path = route(g.world, sep, n.i, 0); return path && pipeLimit(g.world, path, 'oil', 'p6', BUILDINGS.sep.out, .2).cap > flow; });
    const spot = old ? old.i : land.find(i => dist(i, sep) >= 2 && pipeLimit(g.world, route(g.world, sep, i, 0) || [sep, i], 'oil', 'p3', BUILDINGS.sep.out, .2).cap > 1); if (spot == null) return { steps, cost: 0, no: 'There is no good place for a tank. Move one by hand from Build' };
    if (!old) make('tank', spot); if (!line(sep, spot, 'oil', ids => raw || ids.sep, ids => old ? 'n' + old.id : ids.tank, 'Pipe from the separator to the tank')) return { steps, cost: 0, no: 'The tank would stand too high for the oil to reach' };
  }
  return { steps, cost: steps.reduce((a, s) => a + s.cost, 0), gas: w.comp.fluid === 'gas' };
}
// Hot salty water: a pump down the well, a plant that takes the lithium or the heat out, and a well that puts the water back.
export function brineKit(g, w, want = g.aim === 'heat' ? 'geo' : 'lith') {
  const steps = [], add = (text, c, run) => steps.push({ text, cost: c, run }), fail = no => ({ steps, cost: 0, brine: true, no }), key = [want, want === 'geo' ? 'lith' : 'geo'].find(k => can(g, k, BUILDINGS[k])); if (!key) return fail(`A ${BUILDINGS[want].name.toLowerCase()} arrives in ${arrives(g, want, BUILDINGS[want])}`);
  const make = (k, i) => add(BUILDINGS[k].name, buildCost(g, k, i), ids => { const no = build(g, k, i); if (!no) ids[k] = 'n' + g.nodes.at(-1).id; return no; }), lift = !g.nodes.some(n => n.on === w.id) && can(g, 'esp', BUILDINGS.esp); if (lift) make('esp', w.i);
  const q = lift ? lifted(g, w, 'esp') : potential(g, w, 6), flow = Math.max(500, q.brine || 0), land = []; for (let i = 0; i < N * N; i++) { const d = dist(i, w.i); if (d < 11 && d >= 2 && !canBuild(g, key, i)) land.push(i); } land.sort((a, b) => dist(a, w.i) + slopeAt(g.world, a) * 25 - dist(b, w.i) - slopeAt(g.world, b) * 25);
  const line = (a, b, kind, pIn, from, to, name) => { const path = route(g.world, a, b, 0), s = path && small(g, path, kind, flow * 1.05, pIn, .2); if (!s) return false; add(name, pipeCost(g, path, s.size), ids => pipe(g, from(ids), to(ids), kind, s.size, 0)); return true; };
  const at = land.slice(0, 40).find(i => { const path = route(g.world, w.i, i, 0); return path && small(g, path, 'brine', flow, q.p || 8, .2); }); if (at == null) return fail('There is no good level ground for the plant on your lease near this well'); make(key, at); line(w.i, at, 'brine', q.p || 8, () => 'w' + w.id, ids => ids[key], 'Pipe from the well to the plant');
  const down = can(g, 'inject', BUILDINGS.inject) && land.slice(0, 60).find(i => { if (dist(i, at) < 2) return false; const path = route(g.world, at, i, 0); return path && small(g, path, 'water', flow, BUILDINGS[key].out, .2)?.cap >= flow; }); if (down != null && down !== false) { make('inject', down); line(at, down, 'water', BUILDINGS[key].out, ids => ids[key], ids => ids.inject, 'Pipe to put the water back'); }
  return { steps, cost: steps.reduce((a, s) => a + s.cost, 0), brine: true };
}
// What comes with a new company's old well: a pump jack, a separator and a tank.
export const oldKit = (g, w) => build(g, 'jack', w.i) || doAll(g, setUp(g, w));
export function doAll(g, plan) { if (!plan) return 'Nothing to do'; if (plan.no) return plan.no; if (plan.cost * 1.01 > g.cash) return 'Not enough cash for all of it'; const ids = {}; for (const s of plan.steps) { const no = s.run(ids); if (no) return no; } return null; }

// One pipe from here to there with the right size, and a pump station or compressor on the way if the ground needs it. null if even that fails.
function reach(g, id, to, kind, need) {
  const a = end(g, id), b = end(g, to), { pIn, pOut } = pressures(g, id, to, kind), path = route(g.world, a.i, b.i, 1); if (!path) return null;
  let s = small(g, path, kind, need, pIn, pOut), extra = null; const boost = kind === 'gas' ? 'comp' : 'pump', tie = to[0] === 'b' ? cost(g, b.tie) : 0;
  if ((!s || s.cap < need * .5) && kind !== 'raw' && can(g, boost, BUILDINGS[boost]) && a.key !== boost) {
    const spots = [...Array(81).keys()].map(q => a.i + (q % 9 - 4) + ((q / 9 | 0) - 4) * N).filter(i => i > 0 && i < N * N && dist(i, a.i) >= 2 && dist(i, a.i) < 6 && !canBuild(g, boost, i)).sort((p, q) => dist(p, a.i) - dist(q, a.i) || g.world.height[p] - g.world.height[q]);
    // The nearest ground may be uphill, which oil from a tank cannot climb, so a few spots are tried.
    for (const at of [...spots.slice(0, 2), ...spots.sort((p, q) => g.world.height[p] - g.world.height[q]).slice(0, 2)]) {
      const p1 = route(g.world, a.i, at, 0), s1 = p1 && small(g, p1, kind, need, pIn, kind === 'gas' ? 1 : .2); if (!s1) continue;
      const p2 = route(g.world, at, b.i, 1), s2 = p2 && small(g, p2, kind, need, BUILDINGS[boost].out, pOut); if (!s2 || s && s2.cap < s.cap * 1.5) continue; extra = { at, p1, p2, s1, s2 }; break;
    }
  }
  if (!s && !extra) return null; const c = tie + (extra ? buildCost(g, boost, extra.at) + pipeCost(g, extra.p1, extra.s1.size) + pipeCost(g, extra.p2, extra.s2.size) : pipeCost(g, path, s.size));
  return { id, to, kind, km: pathLength(g.world, path) / 1000, cost: c, cap: extra ? Math.min(extra.s1.cap, extra.s2.cap) : s.cap, boost: extra && BUILDINGS[boost].name, extra, size: extra ? extra.s2.size : s.size, path: extra ? [...extra.p1, ...extra.p2.slice(1)] : path };
}
// The best place to send each thing a building gives.
let links = new Map();
export function sellTo(g, id) {
  const e = end(g, id), f = g.flow?.nodes[id]?.in || {}, key = [g.seed, id, g.day / 15 | 0, g.next, g.pipes.length, g.nodes.length, !!g.flow].join(); if (links.get(id)?.key === key) return links.get(id).list; const list = []; if (links.size > 200) links = new Map();
  if (e && id[0] === 'n' && !stopped(g, id)) for (const kind of gives(g, id).filter(k => k !== 'water' && k !== 'brine' && real(g, id, k) && !g.pipes.some(p => p.from === id && p.kind === k))) {
    const wells = kind === 'gas' ? g.wells.filter(w => w.comp?.fluid === 'gas' && w.open && g.pipes.some(p => p.from === 'w' + w.id && p.to === id)).reduce((a, w) => a + potential(g, w, 12).gas, 0) : 0, need = Math.max(f[kind] || g.flow?.nodes[id]?.out?.[kind] || 0, wells, kind === 'gas' ? 200 : 100); let best = null; if (kind === 'gas' && !(Math.max(f.gas || 0, wells) > 100) || kind === 'oil' && !(f.oil > 50)) continue;
    for (const { b, k } of g.world.buyers.map((b, k) => ({ b, k })).filter(o => buys(g, 'b' + o.k, kind)).sort((a, c) => dist(a.b.i, e.i) - dist(c.b.i, e.i)).filter((o, n, L) => n < 3 || kind === 'gas' && o.b.key === 'gasline' && L.findIndex(q => q.b.key === 'gasline') === n)) {
      const want = Math.min(need, Math.max(1, room(g, b, kind))), r = reach(g, id, 'b' + k, kind, want); if (!r) continue; const day = Math.min(want, r.cap) * bid(g, b, kind), gain = day * (kind === 'oil' ? .12 : .85), o = { ...r, name: b.name, day, gain, back: r.cost / Math.max(1, gain), left: gain * 700 - r.cost };
      if (!best || o.left > best.left) best = o;   // what is left after two years, so a dearer pipe that sells far more wins
    } if (best) list.push(best);
  }
  links.set(id, { key, list }); return list;
}
export function doLink(g, o) {
  if (!o) return 'Look again'; if (o.no) return o.no; if (o.cost * 1.01 > g.cash) return 'Not enough cash for all of it';
  const was = [...g.pipes]; if (o.swap) g.pipes = g.pipes.filter(p => p.id !== o.swap.id); const back = no => { if (no && o.swap) g.pipes = was; return no; };
  if (!o.extra) return back(pipe(g, o.id, o.to, o.kind, o.size, 1)); const no = build(g, o.kind === 'gas' ? 'comp' : 'pump', o.extra.at); if (no) return back(no);
  const mid = 'n' + g.nodes.at(-1).id; return back(pipe(g, o.id, mid, o.kind, o.extra.s1.size, 0) || pipe(g, mid, o.to, o.kind, o.extra.s2.size, 1));
}
// ---- Joining any two places ----
// You say from where and to where. This works out what can flow, which building it really leaves from (oil that already
// goes on to a tank leaves from the tank), the size, and any pump. Or it says plainly why not, in no.
const THING = { raw: 'what comes out of the well', oil: 'crude oil', gas: 'gas', water: 'salty water', brine: 'hot brine', petrol: 'petrol', diesel: 'diesel', heating: 'heating oil' };
export const thing = k => THING[k];
const list = L => L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L.at(-1)}`, wantsOf = (g, id) => Object.keys(THING).filter(k => buys(g, id, k));
// Towns once took crude for their boilers and lamps. When nobody there wants any, a pipe would be money wasted.
export const buys = (g, id, kind) => accepts(g, id, kind) && (id[0] !== 'b' || room(g, end(g, id), kind) >= 1);
let joined = new Map(), stamp = '';
export function join(g, from, to, only) {
  const now = [g.seed, g.day / 10 | 0, g.next, g.pipes.length, g.nodes.length].join(), key = from + to + (only || ''); if (stamp !== now) { joined = new Map(); stamp = now; } if (joined.has(key)) return joined.get(key); const r = work(g, from, to, only); joined.set(key, r); return r;
}
function work(g, from, to, only) {
  if (!end(g, from) || !end(g, to) || from === to) return { no: 'Choose two different places' }; if (from[0] === 'b') return { no: `${endName(g, from)} only buys. Start from one of your wells or buildings` };
  const seen = new Set([from]), line = [from], opts = [], wants = wantsOf(g, to); if (to[0] === 'w') return { no: 'Pipes lead away from wells, not into them' };
  while (line.length) {
    const id = line.shift(); for (const kind of gives(g, id)) {
      const used = g.pipes.find(p => p.from === id && p.kind === kind); if (used?.to === to) return { no: `There is already a pipe carrying ${THING[kind]} there` };
      if (buys(g, to, kind) && (!only || only === kind) && real(g, id, kind)) opts.push({ id, kind, used }); if (used && used.to[0] === 'n' && !seen.has(used.to) && used.to !== to) { seen.add(used.to); line.push(used.to); }
    }
  }
  if (!opts.length) {
    const has = [...new Set([...seen].flatMap(id => gives(g, id)))], what = endName(g, to), raw = has.includes('raw') && !has.includes('oil'), out = { no: '', sep: raw };
    out.no = raw ? `A well gives oil, gas and water mixed together. It has to go through a separator before ${what} can take it` : !wants.length ? `${what} does not take anything by pipe` : `${what} takes ${list(wants.map(k => THING[k]))}. From here you have ${list(has.map(k => THING[k])) || 'nothing yet'}${to[0] === 'b' && has.includes('oil') && wants.includes('petrol') ? '. Send crude to a refinery first, and the fuel it makes can go there' : ''}`; return out;
  }
  // A place that is still free comes first, then whatever is worth most. A pipe already in use can be moved instead.
  const value = o => { const f = g.flow?.nodes[o.id]; return (f?.in?.[o.kind] || f?.out?.[o.kind] || .1) * (g.price[o.kind] || 1); }; opts.sort((a, b) => !!a.used - !!b.used || value(b) - value(a)); let bad = null;
  for (const o of opts.slice(0, 4)) {
    const f = g.flow?.nodes[o.id], q = f?.in?.[o.kind] || f?.out?.[o.kind] || (o.kind === 'raw' ? (f?.oil || 0) + (f?.water || 0) : 0), need = Math.max(q * 1.15, o.kind === 'gas' ? 200 : 300), r = reach(g, o.id, to, o.kind, need); if (!r) { bad = o; continue; }
    return { ...r, now: q, swap: o.used, moved: o.id !== from, all: [...new Set(opts.map(q => q.kind))], days: pipeDays(g, r.path, r.size) };
  }
  return { no: bad.kind === 'gas' ? 'The gas arrives too weak, even with one compressor. Build a compressor part of the way and go in two steps' : bad.kind === 'raw' ? 'The well does not push hard enough to get there. Put the separator closer or lower' : 'The ground rises too much, even with one pump station. Build a pump station part of the way and go in two steps' };
}
// A pump station could carry anything in theory. What matters is what reaches it.
const real = (g, id, kind) => id[0] === 'w' || BUILDINGS[end(g, id).key].gives !== 'same' || g.pipes.some(p => p.to === id && p.kind === kind);
export const places = g => ({ from: [...g.wells.filter(w => w.owner === 1 && w.state === 'flowing' && w.comp).map(w => 'w' + w.id), ...g.nodes.filter(n => gives(g, 'n' + n.id).some(k => real(g, 'n' + n.id, k))).map(n => 'n' + n.id)], to: [...g.nodes.filter(n => (BUILDINGS[n.key].takes || []).length).map(n => 'n' + n.id), ...g.world.buyers.map((b, k) => 'b' + k)] });

// What a finished scan means, in one sentence.
export function meaning(g, s) {
  if (['mag', 'rad', 'chem', 'mt'].includes(s.key)) return 'Its colours are on the map now. Tap the strongest patch and drill a core hole there.'; if (s.key === 'core') return '';
  let top = null; for (let i = 0; i < N * N; i += 3) if (covers(s, i) && g.owner[blockOf(i)] < 2) { const t = topOf(g, i); if (!top || t.chance > top.chance) top = { ...t, i }; }
  if (!top) return ''; const n = Math.max(1, Math.round(top.chance * 10)); const a = amount(g, top.i, top), much = a ? ` It could hold ${range(a)}.` : ''; return top.chance >= .45 ? `It found a good spot: about ${n} chances in 10 in the ${top.name}.${much} It is marked on the map.` : top.chance >= .2 ? `The best spot has about ${n} chances in 10.${much} ${s.key === 's3d' ? 'It is a gamble.' : 'A closer scan there would help.'}` : 'Nothing here looks worth drilling. Try another area.';
}

