// How wells flow and how pipes carry it. Pressure is in bar, lengths in metres, liquid in barrels a day,
// gas in thousand cubic feet a day. One bar lifts oil about 12 m, and that is what makes hills matter.
import { BUILDINGS, PIPES, FLUIDS, CELL, N, TRUCK, CART, FLARE, GOODS } from './data.js';
import { X, Y, at, inside, heat, column, slopeAt, payAt } from './geology.js';
import { clamp } from './rng.js';
import { cost, pay, earn, lv } from './money.js';
import { bid, room } from './trade.js';
import { skill, quirk } from './people.js';

const G = 9.81, BBL = .159, DAY = 86400;
const head = (density, dz) => density * G * dz / 1e5;           // bar needed to climb dz metres

// ---- Pipes ----
export function pathLength(w, path) { let l = 0; for (let k = 1; k < path.length; k++) l += Math.hypot((X(path[k]) - X(path[k - 1])) * CELL, (Y(path[k]) - Y(path[k - 1])) * CELL, w.height[path[k]] - w.height[path[k - 1]]); return l; }
// The most a pipe can carry when fed at pIn and needing pOut at the far end. Every point on the way must keep
// some pressure, so a hill in the middle can stop the flow even when the end is lower than the start.
export function pipeLimit(w, path, kind, size, pIn, pOut) {
  const d = PIPES[size].d, z0 = w.height[path[0]]; let l = 0, best = Infinity, stop = -1;
  if (kind === 'gas') {
    const miles = Math.max(.05, pathLength(w, path) / 1609), a = (pIn + 1) * 14.5, b = (pOut + 1) * 14.5;
    return a <= b ? { cap: 0, stop: path.length - 1 } : { cap: .877 * Math.sqrt((a * a - b * b) / miles) * Math.pow(d * 39.37, 2.667), stop: -1 };
  }
  const rho = FLUIDS[kind].density, area = Math.PI * d * d / 4;
  for (let k = 1; k < path.length; k++) {
    l += Math.hypot((X(path[k]) - X(path[k - 1])) * CELL, (Y(path[k]) - Y(path[k - 1])) * CELL);
    const spare = pIn - head(rho, w.height[path[k]] - z0) - (k === path.length - 1 ? pOut : 0);
    if (spare <= 0) return { cap: 0, stop: k };
    const v = Math.sqrt(spare * 1e5 / (.028 * l / d * rho / 2)), q = v * area * DAY / BBL;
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
export const pressure = (g, t) => t.p0 * (1 - .82 * Math.min(1, taken(g, t) / ULT[t.type]));
// A well mostly drains the rock within about 300 m. Wells close together, rivals' too, share that rock.
// Returns how far the easy oil round the well is used up, from 0 to 1.
export function drained(g, w) {
  const W = g.world, { k, trap } = w.comp, t = W.traps[trap]; let vol = 0, out = w.comp.cum || 0;
  for (let dx = -2; dx < 3; dx++) for (let dy = -2; dy < 3; dy++) { const x = X(w.i) + dx, y = Y(w.i) + dy; if (dx * dx + dy * dy > 5 || !inside(x, y) || W.trapAt[k][at(x, y)] !== trap) continue; vol += payAt(W, k, at(x, y), t); }
  vol *= CELL * CELL * t.poro * .7 * (t.type === 'oil' ? 6.29 / 1.25 : 35.3 / 1000 * t.p0 * .95) * (1 + w.side / 700);
  for (const o of g.wells) if (o !== w && o.comp?.trap === trap && Math.hypot(X(o.i) - X(w.i), Y(o.i) - Y(w.i)) < 4) out += (o.comp.cum || 0) * .5;
  return Math.min(1, .8 * Math.min(1, out / Math.max(1, vol * ULT[t.type])) + .2 * Math.min(1, taken(g, t) / ULT[t.type]) + Math.max(0, taken(g, t) / ULT[t.type] - .8));
}
export const liftOf = (g, w) => { const n = g.nodes.find(n => n.on === w.id && BUILDINGS[n.key].lift); return n ? BUILDINGS[n.key].lift : 0; };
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
    const q = (c.q ?? c.stages * (15 + 34 * W.sweet[w.i])) * Math.pow(.72, near) * eng * (c.hurt ?? 1) / (1 + (c.fall ?? .0095) * c.age) + (c.prev || 0) / (1 + .003 * c.age);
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
  const J = .1027 * t.perm * pay * boost / (t.visc * 12), cut = clamp(.03 + .9 * Math.pow(x, 1.4) + .25 * (1 - Math.min(1, col.pay / 16)), 0, .96), own = P - head(860 + 190 * cut, deep);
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
const PARTS = { raw: ['oil', 'gas', 'water', 'he'], oil: ['oil'], gas: ['gas', 'he'], water: ['water'], brine: ['brine', 'li', 'heat'] };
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
    for (const id of [...ord].reverse()) { const down = g.pipes.filter(p => p.from === id && p.kind !== 'gas' && p.kind !== 'water'); res.take[id] = Math.min(res.take[id] ?? 1, ...down.map(p => res.take[p.to] ?? 1)); if (id[0] === 'w' && res.take[id] < .995) { hold[id] = (hold[id] ?? 1) * res.take[id]; ok = false; } }
    if (ok) break;
  }
  return real ? pass(g, ord, hold, true) : pass(g, ord, hold, false);
}
function pass(g, ord, hold, real) {
  const W = g.world, came = {}, take = {}, pipes = {}, nodes = {}, sold = {}, L = lv(g), bought = {};
  const sell = (good, q, buyer) => { if (q <= 0) return; sold[good] = (sold[good] || 0) + q; const id = g.world.buyers.indexOf(buyer), b = bought[id] ||= {}; b[good] = (b[good] || 0) + q; if (real) earn(g, q * bid(g, buyer, good), GOODS[good].name); };   // bought: goods taken today by each buyer
  const out = {}; for (const p of g.pipes) out[p.from + p.kind] = p;
  // Sends a flow down the pipe of its kind. Returns the share that got away.
  const send = (id, kind, s) => {
    const p = out[id + kind], want = size(kind, s); if (!p) return want > .01 ? 0 : 1;
    const { pIn, pOut } = pressures(g, p.from, p.to, kind), lim = pipeLimit(W, p.path, kind, p.size, pIn, pOut), k = want > 0 ? Math.min(1, lim.cap / want) : 1, got = times(s, k, PARTS[kind]);
    pipes[p.id] = { flow: want * k, cap: lim.cap, stop: lim.stop, fluid: got }; add(came[p.to] ||= {}, got, PARTS[kind]); return k;
  };
  for (const id of ord) {
    const e = end(g, id), s = { oil: 0, gas: 0, water: 0, ...came[id] };
    if (id[0] === 'w') {
      const p = out[id + 'raw'] || out[id + 'brine'], back = p ? needs(W, p.path, p.kind, p.kind === 'raw' ? BUILDINGS.sep.out : .2) : 6, q = potential(g, e, back), k = p ? (hold[id] ?? 1) : 0, f = times(q, k, ['oil', 'gas', 'water', 'he', 'brine', 'li', 'heat']);
      const got = p ? send(id, p.kind, f) : 0; take[id] = p ? got : 1;
      nodes[id] = { ...f, note: p ? k < .97 ? 'Held back: something further on is full or blocked' : q.note : 'Not connected to anything', potential: q };
      if (real && p) { const c = e.comp; c.age++; c.cum += f.oil || f.gas; if (c.trap != null) { const t = W.traps[c.trap]; g.traps[t.id] = (g.traps[t.id] || 0) + f[t.type] * got; } }
    } else if (id[0] === 'n') {
      const B = BUILDINGS[e.key], n = nodes[id] = { in: s }; if (real) pay(g, cost(g, B.run, e.i), 'Running costs'); if (B.onWell || B.onOre || B.still) continue;
      const total = e.key === 'sep' ? s.oil + s.water : (B.takes || []).reduce((a, k) => a + (s[k] || 0), 0), fit = B.cap && total > B.cap ? B.cap / total : 1; take[id] = fit;
      if (e.key === 'tank') {
        let have = (e.stock || 0) + s.oil; const p = out[id + 'oil']; let gone = 0;
        if (p) gone = have * send(id, 'oil', { oil: have });
        else if (e.trucks !== false) { const b = truckTo(g, e.i); if (b) { gone = Math.min(have, TRUCK.cap); sell('oil', gone, b.buyer); if (real) pay(g, gone * b.fee * L, 'Trucks'); n.truck = gone; n.fee = b.fee * L; n.to = b.buyer.name; } }
        have -= gone; const over = Math.max(0, have - B.keep); if (over) take[id] = s.oil ? Math.max(0, 1 - over / s.oil) : 1; n.stock = Math.min(have, B.keep); n.full = n.stock / B.keep; if (real) e.stock = n.stock;
        continue;
      }
      const f = times(s, fit, ['oil', 'gas', 'water', 'he', 'brine', 'li', 'heat']);
      if (e.key === 'inject') { n.put = f.water; continue; }
      if (B.makes === 'helium') { const q = (f.he || 0) * .9; f.he = 0; n.made = q; ship(g, 'helium', q, sell, e.i, real); }
      if (B.makes === 'lithium') { const q = (f.li || 0) * 5.32 / 1000 * .8; n.made = q; ship(g, 'lithium', q, sell, e.i, real); f.water += f.brine || 0; }
      if (B.makes === 'power') { const q = (f.heat || 0) * .45; n.made = q; sell('power', q, nearest(g, e.i, 'power')); f.water += f.brine || 0; }
      if (f.oil > 0) { const k = send(id, 'oil', f); take[id] = Math.min(take[id], k); }
      if (B.takes.includes('brine') && !B.makes && f.brine > 0) take[id] = Math.min(take[id], send(id, 'brine', f));
      if (f.gas > 0) { const left = f.gas * (1 - send(id, 'gas', f)); n.burned = left; if (real && left > 0) pay(g, left * FLARE * L, 'Burning gas'); }
      if (f.water > 0) { const left = f.water * (1 - send(id, 'water', f)); n.carted = left; if (real && left > 0) pay(g, left * CART * L, 'Water'); }
    } else {
      const n = nodes[id] = { in: s }; let k = 1;
      for (const good of ['oil', 'gas']) if (s[good] > 0) { const q = Math.min(s[good], room(g, e, good)); sell(good, q, e); if (good === 'oil') k = Math.min(k, q / s[good]); }
      take[id] = k;
    }
  }
  return { take, pipes, nodes, sold, bought };
}
// Trucks go to whichever buyer leaves the most money after the drive.
export function truckTo(g, i, good = 'oil') {
  if (g.world.height[i] < 0) return null; let best = null;
  g.world.buyers.forEach(b => { if (!b.takes[good]) return; const km = Math.hypot(X(b.i) - X(i), Y(b.i) - Y(i)) * CELL / 1000 * 1.35, fee = TRUCK.base + TRUCK.perKm * km * (1 + slopeAt(g.world, i)), net = bid(g, b, good) - fee * lv(g); if (!best || net > best.net) best = { buyer: b, fee, net, km }; });
  return best;
}
// The closest buyer of a good, by straight line.
export const nearest = (g, i, good) => g.world.buyers.filter(b => b.takes[good]).sort((a, b) => Math.hypot(X(a.i) - X(i), Y(a.i) - Y(i)) - Math.hypot(X(b.i) - X(i), Y(b.i) - Y(i)))[0];
export function ship(g, good, q, sell, i, real) { sell(good, q, nearest(g, i, good)); if (real) pay(g, q * g.price[good] * .03, 'Trucks'); }
