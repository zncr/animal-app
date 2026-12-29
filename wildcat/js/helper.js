// Advice in plain words, worked out only from what the player could know: how good a spot looks, which scan to run next,
// the best places found so far, and the whole set of kit a well or building needs, priced and built in one go.
import { SURVEYS, BUILDINGS, PIPES, BLOCK, N } from './data.js';
import { X, Y, blockOf, slopeAt } from './geology.js';
import { prospect, sight, covers } from './survey.js';
import { cost, can, stopped } from './money.js';
import { gives, accepts, end, potential, pipeLimit, pipeCost, route, pathLength } from './flow.js';
import { bid } from './trade.js';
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
let memo = { key: '' };
export function bestSpots(g, want = 3) {
  const S = g.surveys.filter(s => s.ends <= g.day && s.key !== 'core'), key = [g.seed, g.region, S.length, g.wells.filter(w => w.state !== 'drilling').length, g.wells.length, g.nodes.length, g.owner.join('').length, g.owner.reduce((a, o, k) => a + o * k, 0), g.people?.geo?.id].join(); if (memo.key === key) return memo.spots; const all = [];
  if (S.length) for (let y = 1; y < N; y += 2) for (let x = 1; x < N; x += 2) { const i = y * N + x, o = g.owner[blockOf(i)]; if (o > 1 || !S.some(s => s.key === 's2d' ? Math.abs((s.dir === 'x' ? y - Y(s.i) : x - X(s.i))) < 3 && Math.abs(s.dir === 'x' ? x - X(s.i) : y - Y(s.i)) < 50 : covers(s, i)) || busy(g, i)) continue; const t = topOf(g, i); if (t.by && t.chance >= .2) all.push({ i, chance: t.chance, name: t.name, mine: o === 1 }); }
  all.sort((a, b) => b.chance - a.chance); const spots = []; for (const o of all) { if (spots.length >= want) break; if (!spots.some(p => dist(p.i, o.i) < BLOCK)) spots.push(o); } memo = { key, spots }; return spots;
}

// ---- Kit ----
const small = (g, path, kind, need, pIn, pOut) => { let best = null; for (const k of Object.keys(PIPES)) { if (!can(g, k, PIPES[k])) continue; const c = pipeLimit(g.world, path, kind, k, pIn, pOut).cap; if (c > 1) best = { size: k, cap: c }; if (c >= need) break; } return best; };
// Everything an open well still needs before its oil or gas can be sold. steps: [{ text, cost, run(ids) }]
export function setUp(g, w) {
  if (!w.comp || w.owner !== 1 || w.state !== 'flowing' || w.comp.fluid === 'brine' || g.pipes.some(p => p.from === 'w' + w.id)) return null; const steps = [], q = potential(g, w, 6), weak = q.note?.includes('pump jack') && can(g, 'jack', BUILDINGS.jack) && !g.nodes.some(n => n.on === w.id), flow = Math.max(300, q.oil + q.water);
  const near = g.nodes.filter(n => n.key === 'sep' && dist(n.i, w.i) < 20).sort((a, b) => dist(a.i, w.i) - dist(b.i, w.i))[0], land = []; if (!near || !g.pipes.some(p => p.from === 'n' + near.id && p.kind === 'oil')) for (let i = 0; i < N * N; i++) if (dist(i, w.i) < 11 && dist(i, w.i) >= 1.9 && !canBuild(g, 'sep', i) && !canBuild(g, 'tank', i)) land.push(i); land.sort((a, b) => dist(a, w.i) + slopeAt(g.world, a) * 25 - dist(b, w.i) - slopeAt(g.world, b) * 25);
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
export function doAll(g, plan) { if (!plan) return 'Nothing to do'; if (plan.no) return plan.no; if (plan.cost * 1.01 > g.cash) return 'Not enough cash for all of it'; const ids = {}; for (const s of plan.steps) { const no = s.run(ids); if (no) return no; } return null; }

// The best place to send each thing a building or well gives, with a pump station or compressor if the way needs one.
let links = { key: '' };
export function sellTo(g, id) {
  const e = end(g, id), f = g.flow?.nodes[id]?.in || {}, key = [g.seed, id, g.day / 15 | 0, g.pipes.length, g.nodes.length, !!g.flow].join(); if (links.key === key) return links.list; const list = [];
  if (e && id[0] === 'n' && !stopped(g, id)) for (const kind of gives(g, id).filter(k => k !== 'water' && k !== 'brine' && !g.pipes.some(p => p.from === id && p.kind === k))) {
    const need = Math.max(f[kind] || g.flow?.nodes[id]?.out?.[kind] || 0, kind === 'gas' ? 200 : 100), boost = kind === 'gas' ? 'comp' : 'pump', out = BUILDINGS[e.key].out || 1; let best = null; if (kind === 'gas' && !(f.gas > 100) || kind === 'oil' && !(f.oil > 50)) continue;
    for (const { b, k } of g.world.buyers.map((b, k) => ({ b, k })).filter(o => o.b.takes[kind] && accepts(g, 'b' + o.k, kind)).sort((a, c) => dist(a.b.i, e.i) - dist(c.b.i, e.i)).slice(0, 3)) {
      const path = route(g.world, e.i, b.i, 1); if (!path) continue; const pOut = b.need || 2, price = bid(g, b, kind), tie = cost(g, b.tie); let s = small(g, path, kind, need, out, pOut), extra = null;
      if (!s || s.cap < need * .5) { const at = !can(g, boost, BUILDINGS[boost]) ? null : [...Array(81).keys()].map(q => e.i + (q % 9 - 4) + ((q / 9 | 0) - 4) * N).filter(i => i > 0 && i < N * N && dist(i, e.i) >= 2 && dist(i, e.i) < 6 && !canBuild(g, boost, i)).sort((a, c) => dist(a, e.i) - dist(c, e.i))[0]; if (at == null) continue; const p2 = route(g.world, at, b.i, 1), p1 = route(g.world, e.i, at, 0), s2 = p2 && small(g, p2, kind, need, BUILDINGS[boost].out, pOut), s1 = p1 && small(g, p1, kind, need, out, kind === 'gas' ? 1 : .2); if (!s1 || !s2) continue; extra = { at, p1, p2, s1, s2 }; s = s2; }
      const c = extra ? buildCost(g, boost, extra.at) + pipeCost(g, extra.p1, extra.s1.size) + pipeCost(g, extra.p2, extra.s2.size) + tie : pipeCost(g, path, s.size) + tie, earns = Math.min(need, s.cap) * price * (kind === 'oil' ? .12 : 1), o = { id, kind, to: 'b' + k, name: b.name, km: pathLength(g.world, path) / 1000, cost: c, day: Math.min(need, s.cap) * price, gain: earns, boost: extra && BUILDINGS[boost].name, back: c / Math.max(1, earns), extra, size: s.size };
      if (!best || o.back < best.back) best = o;
    } if (best) list.push(best);
  }
  links = { key, list }; return list;
}
export function doLink(g, o) {
  if (!o) return 'Look again'; if (o.cost * 1.01 > g.cash) return 'Not enough cash for all of it'; if (!o.extra) return pipe(g, o.id, o.to, o.kind, o.size, 1);
  const no = build(g, o.kind === 'gas' ? 'comp' : 'pump', o.extra.at); if (no) return no; const mid = 'n' + g.nodes.at(-1).id; return pipe(g, o.id, mid, o.kind, o.extra.s1.size, 0) || pipe(g, mid, o.to, o.kind, o.extra.s2.size, 1);
}
// What a finished scan means, in one sentence.
export function meaning(g, s) {
  if (['mag', 'rad', 'chem', 'mt'].includes(s.key)) return 'Its colours are on the map now. Tap the strongest patch and drill a core hole there.'; if (s.key === 'core') return '';
  let top = null; for (let i = 0; i < N * N; i += 3) if (covers(s, i) && g.owner[blockOf(i)] < 2) { const t = topOf(g, i); if (!top || t.chance > top.chance) top = { ...t, i }; }
  if (!top) return ''; const n = Math.max(1, Math.round(top.chance * 10)); return top.chance >= .45 ? `It found a good spot: about ${n} chances in 10 in the ${top.name}.` : top.chance >= .2 ? `The best spot has about ${n} chances in 10. ${s.key === 's3d' ? 'It is a gamble.' : 'A closer scan there would help.'}` : 'Nothing here looks worth drilling. Try another area.';
}

