// How wells flow and how pipes carry it. Pressure is in bar, lengths in metres, liquid in barrels a day,
// gas in thousand cubic feet a day. One bar lifts oil about 12 m, and that is what makes hills matter.
import { ease } from './character.js';
import { BUILDINGS, PIPES, FLUIDS, CELL, N, TRUCK, CART, FLARE, GOODS, REFINE, UPKEEP } from './data.js';
import { X, Y, at, inside, heat, column, slopeAt, payAt } from './geology.js';
import { clamp } from './rng.js';
import { cost, pay, earn, lv, stopped } from './money.js';
import { left, worth, offer, contractFor } from './trade.js';
import { PRODUCTS, capOf, runOf, made } from './refine.js';
import { extra as extraOil } from './revive.js';
import { skill, quirk } from './people.js';

const G = 9.81, BBL = .159, DAY = 86400;
import { holding, shutPipe, collectPrice, COLLECT } from './selling.js';
export const head = (density, dz) => density * G * dz / 1e5;           // bar needed to climb dz metres

// ---- Pipes ----
export function pathLength(w, path) { let l = 0; for (let k = 1; k < path.length; k++) l += Math.hypot((X(path[k]) - X(path[k - 1])) * CELL, (Y(path[k]) - Y(path[k - 1])) * CELL, w.height[path[k]] - w.height[path[k - 1]]); return l; }
// The most a pipe can carry when fed at pIn and needing pOut at the far end. Every point on the way must keep
// some pressure, so a hill in the middle can stop the flow even when the end is lower than the start.
// Metres a second. Faster than this, pipes wear away and shake, so nobody runs them harder however strong the pump.
export const FAST = { liquid: 3, gas: 20 };
export function pipeLimit(w, path, kind, size, pIn, pOut) {
  const d = PIPES[size].d, z0 = w.height[path[0]]; let l = 0, best = Infinity, stop = -1;
  if (kind === 'gas') {
    const miles = Math.max(.05, pathLength(w, path) / 1609), a = (pIn + 1) * 14.5, b = (pOut + 1) * 14.5;
    return a <= b ? { cap: 0, stop: path.length - 1 } : { cap: Math.min(.877 * Math.sqrt((a * a - b * b) / miles) * Math.pow(d * 39.37, 2.667), FAST.gas * Math.PI * d * d / 4 * (pIn + pOut) / 2 * 86400 * 35.3 / 1000), stop: -1 };
  }
  const rho = FLUIDS[kind].density, area = Math.PI * d * d / 4;
  for (let k = 1; k < path.length; k++) {
    l += Math.hypot((X(path[k]) - X(path[k - 1])) * CELL, (Y(path[k]) - Y(path[k - 1])) * CELL);
    const spare = pIn - head(rho, w.height[path[k]] - z0) - (k === path.length - 1 ? pOut : 0);
    if (spare <= 0) return { cap: 0, stop: k };
    const v = Math.min(FAST.liquid, Math.sqrt(spare * 1e5 / (.028 * l / d * rho / 2))), q = v * area * DAY / BBL;
    if (q < best) { best = q; stop = k; }
  }
  return { cap: best, stop: -1, tight: stop };
}
// The pressure needed at the start just to get over everything on the way.
export function needs(w, path, kind, pOut) { let m = pOut; if (kind === 'gas') return pOut * 1.05; for (let k = 1; k < path.length; k++) m = Math.max(m, head(FLUIDS[kind].density, w.height[path[k]] - w.height[path[0]]) + (k === path.length - 1 ? pOut : 0)); return m; }
// Finds a route. careful 0 goes nearly straight; careful 1 pays distance to avoid climbing.
export function route(w, a, b, careful = 0) {
  const n = N * N, g = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), heap = [[0, a]], est = i => Math.hypot(X(i) - X(b), Y(i) - Y(b)) * CELL;
  g[a] = 0; const top = Math.max(w.height[a], w.height[b]);
  while (heap.length) {
    let m = 0; const o = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (;;) { let c = m; for (const q of [2 * m + 1, 2 * m + 2]) if (q < heap.length && heap[q][0] < heap[c][0]) c = q; if (c === m) break; [heap[c], heap[m]] = [heap[m], heap[c]]; m = c; } }
    const i = o[1]; if (i === b) break; if (o[0] > g[i] + est(i) + 1) continue;
    for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) {
      if (!dx && !dy) continue; const x = X(i) + dx, y = Y(i) + dy; if (!inside(x, y)) continue;
      const j = at(x, y), dz = w.height[j] - w.height[i], step = Math.hypot(dx, dy) * CELL, c = g[i] + step * (1 + Math.abs(dz) / CELL * 2) + careful * (Math.max(0, w.height[j] - top) * 9 + Math.max(0, dz) * 14);
      if (c < g[j] - .01) { g[j] = c; from[j] = i; let q = heap.push([c + est(j), j]) - 1; while (q) { const p = (q - 1) >> 1; if (heap[p][0] <= heap[q][0]) break; [heap[p], heap[q]] = [heap[q], heap[p]]; q = p; } }
    }
  }
  const path = [b]; while (path[0] !== a) { const p = from[path[0]]; if (p < 0) return null; path.unshift(p); } return path;
}
export function pipeCost(g, path, size) { const w = g.world; let c = 0; for (let k = 1; k < path.length; k++) { const l = Math.hypot(X(path[k]) - X(path[k - 1]), Y(path[k]) - Y(path[k - 1])) * CELL, s = Math.abs(w.height[path[k]] - w.height[path[k - 1]]) / l; c += l / 1000 * PIPES[size].perKm * (1 + s * 4) * (w.height[path[k]] < 0 ? 3.5 : 1); } return cost(g, c, path[path.length >> 1]); }

// ---- Wells ----
const ULT = { oil: .28, gas: .75 };       // share of a field that its own pressure can drive out
export const taken = (g, t) => (g.traps[t.id] || 0) / t.inPlace;
const ult = (g, t) => ULT[t.type] * extraOil(g, t.id);   // more if the field is being flooded
export const pressure = (g, t) => t.p0 * (1 - .82 * Math.min(1, taken(g, t) / ult(g, t)));
// A well mostly drains the rock within about 300 m. Wells close together, rivals' too, share that rock.
// Returns how far the easy oil round the well is used up, from 0 to 1.
export function drained(g, w) {
  const W = g.world, { k, trap } = w.comp, t = W.traps[trap]; let vol = 0, out = w.comp.cum || 0;
  for (let dx = -2; dx < 3; dx++) for (let dy = -2; dy < 3; dy++) { const x = X(w.i) + dx, y = Y(w.i) + dy; if (dx * dx + dy * dy > 5 || !inside(x, y) || W.trapAt[k][at(x, y)] !== trap) continue; vol += payAt(W, k, at(x, y), t); }
  vol *= CELL * CELL * t.poro * .7 * (t.type === 'oil' ? 6.29 / 1.25 : 35.3 / 1000 * t.p0 * .95) * (1 + w.side / 700);
  for (const o of g.wells) if (o !== w && o.comp?.trap === trap && Math.hypot(X(o.i) - X(w.i), Y(o.i) - Y(w.i)) < 4) out += (o.comp.cum || 0) * .5;
  return Math.min(1, .8 * Math.min(1, out / Math.max(1, vol * ult(g, t))) + .2 * Math.min(1, taken(g, t) / ult(g, t)) + Math.max(0, taken(g, t) / ult(g, t) - .8));
}
export const liftOf = (g, w) => { const n = g.nodes.find(n => n.on === w.id && BUILDINGS[n.key].lift && !(n.ready > g.day)); return n ? BUILDINGS[n.key].lift : 0; };
// A frack loses its grip as cracks close: hold is the share propped open by sand, the rest shuts within a year or so.
const grip = c => (c.eff ?? c.stages ?? 0) * (c.hold == null ? 1 : c.hold + (1 - c.hold) * Math.exp(-c.age / 200)) * (c.hurt ?? 1);
// Water that is not from the oil itself: the frack water coming back up in the first weeks, and water let in by cracks that ran too far.
const extra = c => (c.back || 0) / 25 * Math.exp(-(c.age || 0) / 25) + (c.leak || 0) / (1 + .002 * (c.age || 0));
// What a well would give today against a back pressure at the surface. note says why it gives little.
export function potential(g, w, back = 3) {
  const c = w.comp, none = note => ({ oil: 0, gas: 0, water: 0, note }); if (!c || !w.open) return none(w.open ? 'Not opened yet' : 'Shut by you');
  const W = g.world, col = column(W, w.i)[c.k], deep = col.top, my = w.owner === 1, eng = my ? 1 + .08 * skill(g, 'eng') : 1, lift = liftOf(g, w) * (my ? 1 + .1 * skill(g, 'eng') + quirk(g, 'eng', 'pump') : 1), boost = (1 + .16 * Math.min(12, grip(c)) + w.side / 900) * eng;
  if (c.fluid === 'tight') {
    if (c.how !== 'frac') return none('The black shale is too tight to flow without fracking');
    const near = g.wells.filter(o => o !== w && o.comp?.fluid === 'tight' && Math.hypot(X(o.i) - X(w.i), Y(o.i) - Y(w.i)) < 6).length;
    const q = (c.q ?? c.stages * (17 + 39 * W.sweet[w.i])) * Math.pow(.72, near) * eng * (c.hurt ?? 1) / (1 + (c.fall ?? .0095) * (my ? g.perks?.frac || 1 : 1) * c.age) + (c.prev || 0) / (1 + .003 * c.age);
    return { oil: q, gas: q * 1.4, water: q * .35 + extra(c), he: 0, p: 25, note: c.age > 200 ? 'Shale wells fall fast in their first year' : null };
  }
  if (c.fluid === 'brine') {
    const q = lift ? Math.min(18000, lift * 3) : 1500, T = heat(W, w.i, deep);
    return { oil: 0, gas: 0, water: 0, brine: q, li: q * BBL * W.li[w.i] / 1000, heat: q * BBL * 1.16 / 1000 * Math.max(0, T - 65), p: lift ? 20 : 8, T, note: lift ? null : 'An electric pump would bring up far more' };
  }
  const t = W.traps[c.trap], x = drained(g, w), P = t.p0 * (1 - .82 * x), pay = col.pay * 3.28;
  if (t.type === 'gas') {
    const a = P * 14.5, b = back * 1.15 * 14.5, q = a > b ? t.perm * pay * boost * (a * a - b * b) / 123000 * .16 : 0;
    return { oil: q * .004, gas: q, water: q * .004 * (1 + 8 * x) + (q ? extra(c) : 0), he: q * t.he / 100, p: Math.max(0, P * .8), note: q < 100 ? 'The field has lost its pressure' : null };
  }
  const J = .1027 * t.perm * pay * boost * ease(g, w, t) / (t.visc * 12), cut = clamp(.03 + .9 * Math.pow(x, 1.4) + .25 * (1 - Math.min(1, col.pay / 16)), 0, .96), own = P - head(860 + 190 * cut, deep + Math.max(0, -W.height[w.i]));
  const free = J * Math.max(0, own - back), q = lift ? Math.max(free, Math.min(lift, J * Math.max(0, P * .7 - back * .3))) : free;
  return { oil: q * (1 - cut), gas: q * (1 - cut) * t.gor, water: q * cut + (q > 0 ? extra(c) : 0), he: 0, p: lift ? Math.max(own, 30) : Math.max(0, own), note: q < 5 ? 'Not enough pressure to reach the surface. It needs a pump jack' : lift && q >= lift * .98 ? 'The pump is at its limit' : null };
}

// ---- The network ----
// Ends are named w3 for a well, n5 for a building and b0 for a buyer.
export function end(g, id) { const n = +id.slice(1); return id[0] === 'w' ? g.wells.find(o => o.id === n) : id[0] === 'n' ? g.nodes.find(o => o.id === n) : g.world.buyers[n]; }
export const endName = (g, id) => { const e = end(g, id); return id[0] === 'n' ? BUILDINGS[e.key].name : e.name; };
export function gives(g, id) {
  const e = end(g, id); if (!e || id[0] === 'b') return [];
  if (id[0] === 'w') return e.comp ? [e.comp.fluid === 'brine' ? 'brine' : 'raw'] : [];
  const B = BUILDINGS[e.key]; return B.gives === 'same' ? B.takes : B.gives || [];
}
export function accepts(g, id, kind) { const e = end(g, id); if (!e || id[0] === 'w') return false; return id[0] === 'b' ? !!e.takes[kind] : (BUILDINGS[e.key].takes || []).includes(kind); }
export function pressures(g, from, to, kind) {   // pushed out at, and wanted at the far end
  const a = end(g, from), b = end(g, to), pIn = from[0] === 'w' ? potential(g, a, 6).p || 0 : BUILDINGS[a.key].out || 0;
  const pOut = to[0] === 'b' ? b.need || 2 : kind === 'raw' ? BUILDINGS.sep.out : kind === 'gas' ? 1 : .2;
  return { pIn, pOut };
}
const PARTS = { raw: ['oil', 'gas', 'water', 'he'], oil: ['oil'], gas: ['gas', 'he'], water: ['water'], brine: ['brine', 'li', 'heat'], petrol: ['petrol'], diesel: ['diesel'], heating: ['heating'] };
const ALL = ['oil', 'gas', 'water', 'he', 'brine', 'li', 'heat', 'petrol', 'diesel', 'heating'], FUELS = ['petrol', 'diesel', 'heating'];
const size = (kind, s) => kind === 'raw' ? s.oil + s.water + s.gas * .02 : s[kind] || 0;
const add = (a, b, parts) => { for (const p of parts) a[p] = (a[p] || 0) + (b[p] || 0); };
const times = (s, k, parts) => Object.fromEntries(parts.map(p => [p, (s[p] || 0) * k]));

export function order(g) {   // ends sorted so that everything upstream comes first; null if pipes run in a loop
  const ids = [...g.wells.filter(w => w.owner === 1 && w.state === 'flowing').map(w => 'w' + w.id), ...g.nodes.map(n => 'n' + n.id), ...g.world.buyers.map((b, k) => 'b' + k)], into = Object.fromEntries(ids.map(i => [i, 0]));
  for (const p of g.pipes) into[p.to]++;
  const q = ids.filter(i => !into[i]), out = []; while (q.length) { const i = q.shift(); out.push(i); for (const p of g.pipes) if (p.from === i && !--into[p.to]) q.push(p.to); }
  return out.length === ids.length ? out : null;
}
// Works out one day of flow. Runs a few times so that a full tank or a blocked pipe holds back the wells behind it.
export function flowDay(g, real = true) {
  const ord = order(g), hold = {}; let res; if (!ord) return null;
  for (let go = 0; go < 4; go++) {
    res = pass(g, ord, hold, false); let ok = true;
    for (const id of [...ord].reverse()) { const down = g.pipes.filter(p => p.from === id && p.kind !== 'gas' && p.kind !== 'water' && !FUELS.includes(p.kind)); res.take[id] = Math.min(res.take[id] ?? 1, ...down.map(p => res.take[p.to] ?? 1)); if (id[0] === 'w' && res.take[id] < .995) { hold[id] = (hold[id] ?? 1) * res.take[id]; ok = false; }
      if (res.nodes[id]?.piped) for (const k of FUELS) { const to = lineEnd(g, id, k), t = res.take[to]; if (to?.[0] === 'n' && t < .995) { hold[id + k] = (hold[id + k] ?? 1) * t; ok = false; } } }   // a full port sends fuel elsewhere
    if (ok) break;
  }
  return real ? pass(g, ord, hold, true) : pass(g, ord, hold, false);
}
// Where a pipe of one kind ends up, past any pump stations.
function lineEnd(g, id, kind) { for (let go = 0; go < 40; go++) { const p = g.pipes.find(p => p.from === id && p.kind === kind); if (!p) return null; id = p.to; if (id[0] !== 'n' || end(g, id).key !== 'pump') return id; } return null; }
function pass(g, ord, hold, real) {
  const W = g.world, came = {}, take = {}, pipes = {}, nodes = {}, sold = {}, L = lv(g), bought = {};
  const sell = (good, q, buyer) => { if (q <= 0) return; sold[good] = (sold[good] || 0) + q; const id = g.world.buyers.indexOf(buyer), b = bought[id] ||= {}; b[good] = (b[good] || 0) + q; if (real) earn(g, worth(g, id, good, q, b[good] - q), GOODS[good].name); };   // bought: goods taken today by each buyer
  const out = {}; for (const p of g.pipes) out[p.from + p.kind] = p;
  const got = (k, good) => bought[k]?.[good] || 0;
  // How much the far end of a pipe can still take today. Looks past pump stations, so that nothing is sent that would be lost.
  const fits = (id, kind) => {
    if (id[0] === 'b') return Math.max(0, left(g, +id.slice(1), kind, got(+id.slice(1), kind))); if (id[0] === 'w' || stopped(g, id)) return 0;
    const e = end(g, id); if (e.key === 'refine') return Math.max(0, capOf(e) - (came[id]?.oil || 0)); if (e.key !== 'pump') return Infinity;
    const p = out[id + kind]; if (!p || stopped(g, 'p' + p.id)) return 0; const { pIn, pOut } = pressures(g, id, p.to, kind); return Math.max(0, Math.min(pipeLimit(W, p.path, kind, p.size, pIn, pOut).cap, fits(p.to, kind)) - (came[id]?.[kind] || 0));
  };
  // Sends a flow down the pipe of its kind. Returns the share that got away.
  const send = (id, kind, s) => {
    const p = out[id + kind], want = size(kind, s); if (!p) return want > .01 ? 0 : 1;
    const { pIn, pOut } = pressures(g, p.from, p.to, kind), lim = pipeLimit(W, p.path, kind, p.size, pIn, pOut), shut = shutPipe(g, p) || stopped(g, 'p' + p.id) || stopped(g, p.to), k = shut ? 0 : want > 0 ? Math.min(1, lim.cap / want, (kind === 'raw' ? Infinity : fits(p.to, kind)) / want) : 1, got = times(s, k, PARTS[kind]);
    pipes[p.id] = { flow: want * k, cap: lim.cap, stop: lim.stop, fluid: got }; add(came[p.to] ||= {}, got, PARTS[kind]); return k;
  };
  // Loads trucks for whoever pays best after the drive, then the next best, until q is gone. floor: do not go for less than this.
  const haul = (good, i, q, floor = -Infinity) => {
    const o = { q: 0, fee: 0, to: '', main: 0 }; for (let go = 0; go < 6 && q > .01; go++) {
      const b = truckTo(g, i, good, bought); if (!b || b.net < floor) break; const t = Math.min(q, b.most); sell(good, t, b.buyer); if (real) pay(g, t * b.fee * L, 'Trucks'); o.q += t; o.fee += t * b.fee * L; q -= t; if (t > o.main) { o.main = t; o.to = b.buyer.name; }
    } return o;
  };
  // Power goes to towns with a contract first, then to the nearest that still needs some. Returns what nobody needs.
  const grid = (q, i) => { const far = b => Math.hypot(X(b.i) - X(i), Y(b.i) - Y(i)); g.world.buyers.map((b, k) => ({ b, k })).filter(o => o.b.takes.power).sort((a, c) => !!contractFor(g, c.k, 'power') - !!contractFor(g, a.k, 'power') || far(a.b) - far(c.b)).forEach(o => { const t = Math.min(q, Math.max(0, left(g, o.k, 'power', got(o.k, 'power')))); sell('power', t, o.b); q -= t; }); return q; };
  // Fuel leaves by pipe where there is one, then by truck. What nobody wants goes cheap with the heavy leftovers.
  const refine = (id, e, n, oil) => {
    const m = n.out = made(g, e, oil), low = g.price.oil * REFINE.left; let cars = REFINE.trucks, heavy = m.heavy; n.piped = {}; n.trucked = {}; n.spare = {};
    if (real) pay(g, oil * cost(g, REFINE.perBbl), 'Refining');
    for (const k of PRODUCTS) {
      let q = m[k]; if (q <= 0) continue; const T = k === 'plastics' ? REFINE.tonne : 1;
      if (T === 1 && out[id + k]) { const to = lineEnd(g, id, k), s = q * (hold[id + k] ?? 1), t = s * send(id, k, { [k]: s }); if (t > .01) { q -= t; n.piped[k] = to[0] === 'b' ? +to.slice(1) : -1; (n.sent ||= {})[k] = t; } }
      const h = haul(k, e.i, T === 1 ? Math.min(q, cars) : q, low / T); if (h.q) n.trucked[k] = { q: h.q, to: h.to, fee: h.fee / h.q }; q -= h.q; if (T === 1) cars -= h.q;
      if (q > .01) { n.spare[k] = q; heavy += q / T; }
    }
    n.heavy = heavy; if (real) earn(g, heavy * low, 'Heavy leftovers');
  };
  for (const id of ord) {
    const e = end(g, id), s = { oil: 0, gas: 0, water: 0, ...came[id] };
    if (id[0] === 'w') {
      const p = out[id + 'raw'] || out[id + 'brine'], back = p ? needs(W, p.path, p.kind, p.kind === 'raw' ? BUILDINGS.sep.out : .2) : 6, q = potential(g, e, back), off = stopped(g, id), k = p && !off ? (hold[id] ?? 1) : 0, f = times(q, k, ALL);
      const got = p ? send(id, p.kind, f) : 0; take[id] = p ? got : 1;
      nodes[id] = { ...f, note: off ? `Stopped: ${off.name.toLowerCase()}` : p ? k < .97 ? 'Held back: something further on is full or blocked' : q.note : 'Not connected to anything', potential: q };
      if (real && p) { const c = e.comp; c.age++; c.cum += f.oil || f.gas; if (c.trap != null) { const t = W.traps[c.trap]; g.traps[t.id] = (g.traps[t.id] || 0) + f[t.type] * got; } }
    } else if (id[0] === 'n') {
      const B = BUILDINGS[e.key], n = nodes[id] = { in: s }; if (real) pay(g, cost(g, (e.key === 'refine' ? runOf(e) : B.run) * (g.perks?.run || 1), e.i) * (B.still ? 1 : UPKEEP[g.upkeep]?.cost ?? 1), 'Running costs'); if (B.onWell || B.onOre || B.still) continue;
      if (stopped(g, id)) { take[id] = 0; n.stock = e.stock; continue; }
      const total = e.key === 'sep' ? s.oil + s.water : (B.takes || []).reduce((a, k) => a + (s[k] || 0), 0), most = e.key === 'refine' ? capOf(e) : B.cap, fit = most && total > most ? most / total : 1; take[id] = fit;
      if (B.store) {   // a port fills up until ships come
        e.store ||= {}; let k = 1; for (const q of B.takes) if (s[q] > 0) { const got = Math.min(s[q], B.store - (e.store[q] || 0)); if (real) e.store[q] = (e.store[q] || 0) + got; k = Math.min(k, got / s[q]); } take[id] = k; continue;
      }
      if (e.key === 'tank') {
        let have = (e.stock || 0) + s.oil; const p = out[id + 'oil']; let gone = 0;
        if (p) gone = have * send(id, 'oil', { oil: have });
        else if (e.trucks !== false && !holding(g)) {
          // Buyers fetch it if that is what you asked for, or if it leaves more than the drive would
          const by = g.sell?.by || 'trucks', far = truckTo(g, e.i, 'oil', bought), fetch = by === 'collect' || by === 'auto' && (far?.net ?? 0) < collectPrice(g);
          if (fetch) { const q = Math.min(have, COLLECT.cap); gone = q; n.collect = q; sold.oil = (sold.oil || 0) + q; if (real && q) earn(g, q * collectPrice(g), 'Collected oil'); }
          if (by !== 'collect' && have - gone > .01) { const h = haul('oil', e.i, Math.min(have - gone, TRUCK.cap - gone)); gone += h.q; if (h.q) { n.truck = h.q; n.fee = h.fee / h.q; n.to = h.to; } }
        }
        have -= gone; const over = Math.max(0, have - B.keep); if (over) take[id] = s.oil ? Math.max(0, 1 - over / s.oil) : 1; n.stock = Math.min(have, B.keep); n.full = n.stock / B.keep; if (real) e.stock = n.stock;
        continue;
      }
      const f = times(s, fit, ALL);
      if (e.key === 'refine') { refine(id, e, n, f.oil); continue; }
      if (e.key === 'inject') { n.put = f.water; continue; }
      if (B.makes === 'helium') { const q = (f.he || 0) * .9; f.he = 0; n.made = q; ship(g, 'helium', q, sell, e.i, real); }
      if (B.makes === 'lithium') { const q = (f.li || 0) * 5.32 / 1000 * .8; n.made = q; ship(g, 'lithium', q, sell, e.i, real); f.water += f.brine || 0; }
      if (B.makes === 'power') { const q = (f.heat || 0) * .45; n.made = q; n.unsold = grid(q, e.i); f.water += f.brine || 0; }
      // Gas brings a trickle of light oil up with it. With no pipe for it, trucks take it from the separator itself, so that it never holds up the gas.
      if (e.key === 'sep' && f.oil > 0 && !out[id + 'oil'] && f.gas > f.oil * 50) { const h = haul('oil', e.i, Math.min(f.oil, TRUCK.cap)); if (h.q) { n.truck = h.q; n.fee = h.fee / h.q; n.to = h.to; } }
      else if (f.oil > 0) { const k = send(id, 'oil', f); take[id] = Math.min(take[id], k); }
      for (const k of FUELS) if (f[k] > 0) send(id, k, f);
      if (B.takes.includes('brine') && !B.makes && f.brine > 0) take[id] = Math.min(take[id], send(id, 'brine', f));
      // A gas well is turned down to what the pipe can sell. Only the gas that comes up with oil is ever burned.
      if (e.key === 'sep' && f.gas > f.oil * 50) { const k = send(id, 'gas', f); take[id] = Math.min(take[id], k); n.held = f.gas * (1 - k); }
      else if (f.gas > 0) { const left = f.gas * (1 - send(id, 'gas', f)); n.burned = left; if (real && left > 0) pay(g, left * FLARE * L, 'Burning gas'); }
      if (f.water > 0) { const left = f.water * (1 - send(id, 'water', f)); n.carted = left; if (real && left > 0) pay(g, left * CART * L, 'Water'); }
    } else {
      const n = nodes[id] = { in: s }; let k = 1;
      for (const good of ['oil', 'gas', ...FUELS]) if (s[good] > 0) { const q = Math.min(s[good], Math.max(0, left(g, +id.slice(1), good, got(+id.slice(1), good)))); sell(good, q, e); if (good === 'oil') k = Math.min(k, q / s[good]); }
      take[id] = k;
    }
  }
  return { take, pipes, nodes, sold, bought };
}
// Trucks go to whichever buyer leaves the most money after the drive. had: what each buyer took earlier today. only: look at just that one.
// most is how much that price holds for. Plastics weigh about seven times a barrel's worth of truck space for each tonne.
export function truckTo(g, i, good = 'oil', had = {}, only = null) {
  if (g.world.height[i] < 0) return null; let best = null;
  g.world.buyers.forEach((b, k) => { if (!b.takes[good] || (only != null && only !== k)) return; const o = offer(g, k, good, had[k]?.[good] || 0); if (o.q < .01) return; const km = Math.hypot(X(b.i) - X(i), Y(b.i) - Y(i)) * CELL / 1000 * 1.35, fee = (TRUCK.base + TRUCK.perKm * km * (1 + slopeAt(g.world, i))) * (good === 'plastics' ? 7 : 1), net = o.price - fee * lv(g); if (!best || net > best.net) best = { buyer: b, fee, net, km, most: o.q }; });
  return best;
}
// The closest buyer of a good, by straight line.
export const nearest = (g, i, good) => g.world.buyers.filter(b => b.takes[good]).sort((a, b) => Math.hypot(X(a.i) - X(i), Y(a.i) - Y(i)) - Math.hypot(X(b.i) - X(i), Y(b.i) - Y(i)))[0];
export function ship(g, good, q, sell, i, real) { sell(good, q, nearest(g, i, good)); if (real) pay(g, q * g.price[good] * .03, 'Trucks'); }
