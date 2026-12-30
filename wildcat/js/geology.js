// Makes the land and everything under it. Nothing here is ever changed by play: the same seed
// and region give the same world, so a saved game only stores the seed.
import { N, CELL, BLOCK, LAYERS, REGIONS, ORES, BUYERS, ROCKS, CITIES } from './data.js';
import { rng, noise, fbm, clamp } from './rng.js';

const NN = N * N;
export const at = (x, y) => y * N + x, X = i => i % N, Y = i => (i / N) | 0;
export const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
export const blockOf = i => ((Y(i) / BLOCK) | 0) * (N / BLOCK) + ((X(i) / BLOCK) | 0);
export const blockName = b => String.fromCharCode(65 + (b / (N / BLOCK) | 0)) + (b % (N / BLOCK) + 1);
export const RES = LAYERS.map((l, k) => l.reservoir ? k : -1).filter(k => k >= 0);
export const TIGHT = LAYERS.findIndex(l => l.tight), SALT = LAYERS.findIndex(l => l.key === 'salt');

// Tries seeds in turn until the land near the first office gives a new company a fair chance.
export const BIOMES = Object.keys(REGIONS);
export function makeWorld(seed, region = 'plains') {
  for (let k = 0; k < 40; k++) { const w = build(seed + k * 7919); w.seed = seed; w.start = w.starts[BIOMES.indexOf(region)]; if (fair(w) || k === 39) return w; }
}
export const biome = (w, i) => BIOMES[w.biome[i]];
function fair(w) {
  if (w.start == null || w.starts.some(s => s == null)) return false;
  const land = w.traps.filter(t => t.fill && w.height[t.crestAt] > 0 && Math.hypot(X(t.crestAt) - X(w.start), Y(t.crestAt) - Y(w.start)) < 55), shallow = land.filter(t => t.layer === RES[0] && t.type === 'oil' && t.inPlace > 8e6);
  return shallow.length >= 2 && land.filter(t => t.type === 'oil').length >= 3 && w.seeps.some(s => Math.hypot(X(s.i) - X(w.start), Y(s.i) - Y(w.start)) < 60) && w.ores.length >= 18;
}

function build(seed) {
  const r = rng(seed), w = { N };
  // Which kind of country each cell is, as four shares that add to one, so that borders blend.
  const mirror = r() < .5 ? 1 : -1, bs = r.int(1, 1e6), share = BIOMES.map(() => new Float32Array(NN)); w.biome = new Uint8Array(NN);
  for (let i = 0; i < NN; i++) {
    const u = X(i) / N - .5 + .11 * fbm(X(i) / 40, Y(i) / 40, bs, 3), v = Y(i) / N - .5 + .11 * fbm(X(i) / 40, Y(i) / 40, bs + 50, 3); let sum = 0, top = 0;
    BIOMES.forEach((b, k) => { const [a, c] = REGIONS[b].toward, q = Math.exp((u * a * mirror + v * c) / .045); share[k][i] = q; sum += q; }); for (let k = 0; k < 4; k++) { share[k][i] /= sum; if (share[k][i] > share[top][i]) top = k; } w.biome[i] = top;
  }
  w.share = share;
  // Folds: long domes, plus salt that has squeezed upwards and lifted only what lies above it.
  const domes = [], blob = (n, amp, rad, salt, k) => { for (let c = 0; c < n; c++) { let x, y, go = 0; do { x = r.in(6, N - 6); y = r.in(6, N - 6); } while (w.biome[at(x | 0, y | 0)] !== k && go++ < 60); domes.push({ x, y, a: r.in(...amp), r: r.in(...rad), e: r.in(1, 2.1), t: r.in(0, Math.PI), salt }); } };
  BIOMES.forEach((b, k) => { blob(REGIONS[b].domes, [70, 230], [6, 11], false, k); blob(REGIONS[b].salt, [200, 420], [5, 8], true, k); });
  const faults = Array.from({ length: r.int(4, 6) }, () => { const t = r.in(0, Math.PI); return { x: r.in(20, N - 20), y: r.in(20, N - 20), nx: Math.cos(t), ny: Math.sin(t), throw: r.in(35, 130), bend: r.int(1, 9999) }; });
  const dip = [r.in(-.7, .7), r.in(-.7, .7)];   // metres of fall for each cell
  const fold = new Float32Array(NN), bulge = new Float32Array(NN);
  for (let i = 0; i < NN; i++) {
    const x = X(i), y = Y(i); let s = (x - N / 2) * dip[0] + (y - N / 2) * dip[1], b = 0;
    for (const d of domes) {
      const dx = x - d.x, dy = y - d.y, c = Math.cos(d.t), q = Math.sin(d.t), u = (dx * c + dy * q) / (d.r * d.e), v = (dy * c - dx * q) / d.r, g = d.a * Math.exp(-(u * u + v * v));
      if (d.salt) b += g; else s += g;
    }
    for (const f of faults) { const side = (x - f.x) * f.nx + (y - f.y) * f.ny + 5 * noise(x / 26, y / 26, f.bend); s += f.throw * (1 / (1 + Math.exp(-side * 1.6)) - .5); }
    fold[i] = s; bulge[i] = b;
  }
  w.faults = faults; w.bulge = bulge;

  // The land surface. Folds show a little in the hills, as they do in real country.
  const hs = r.int(1, 1e6), h = w.height = new Float32Array(NN), ci = BIOMES.indexOf('coast'), ai = BIOMES.indexOf('arctic');
  for (let i = 0; i < NN; i++) {
    const x = X(i), y = Y(i), f = fbm(x / 34, y / 34, hs, 5), ridge = 1 - Math.abs(noise(x / 22, y / 22, hs + 99)), relief = BIOMES.reduce((a, b, k) => a + REGIONS[b].relief * share[k][i], 0);
    h[i] = 30 + relief * (.45 + f * .95 + (ridge * ridge - .4) * .4) + fold[i] * .1 + bulge[i] * .08;
    h[i] -= share[ci][i] * Math.max(0, (x / N - .5) * mirror - .2 + .05 * f) * 2600;             // the sea bed falls away to the side
    if (h[i] >= 0 && share[ai][i] > .5) h[i] -= Math.max(0, .1 - f - .28) * 420 * share[ai][i];  // arctic lakes
    h[i] = Math.max(-420, h[i]); if (h[i] >= 0) h[i] += Math.min(3, h[i]); else if (share[ci][i] < .3) h[i] = Math.max(-45, h[i] * .35);
  }

  // Tops of the layers, in metres below sea level.
  w.tops = LAYERS.map((L, k) => {
    const t = new Float32Array(NN), s = r.int(1, 1e6), above = k <= SALT;
    for (let i = 0; i < NN; i++) t[i] = k === 0 ? -h[i] : L.base + L.vary * noise(X(i) / 21, Y(i) / 21, s) - fold[i] * L.grow - (above ? bulge[i] * Math.min(1, L.grow * 1.1) : 0);
    return t;
  });
  for (let k = 1; k < LAYERS.length; k++) for (let i = 0; i < NN; i++) w.tops[k][i] = Math.max(w.tops[k][i], w.tops[k - 1][i] + 25);

  // Traps. Oil floats up under the seal until it can go no higher, and collects down to the point where it would spill.
  w.traps = []; w.trapAt = LAYERS.map(() => null);
  for (const k of RES) traps(w, k, r);
  w.seeps = [];
  for (const t of w.traps) if (t.fill && t.layer === RES[0] && r() < .6) {
    const a = r.in(0, 6.283), d = r.in(1, 6), x = clamp(Math.round(X(t.crestAt) + Math.cos(a) * d), 2, N - 3), y = clamp(Math.round(Y(t.crestAt) + Math.sin(a) * d), 2, N - 3);
    if (h[at(x, y)] > 0) w.seeps.push({ i: at(x, y), trap: t.id });
  }

  // How good the black shale is, how hot the deep rock is, and how much lithium its water holds.
  const f = (lo, hi, scale) => { const s = r.int(1, 1e6), a = new Float32Array(NN); for (let i = 0; i < NN; i++) a[i] = lo + (hi - lo) * clamp(.5 + 1.1 * fbm(X(i) / scale, Y(i) / scale, s, 3), 0, 1); return a; };
  w.sweet = f(0, 1, 24); w.warm = f(24, 58, 30); w.li = f(15, 420, 26);

  // Ore bodies, on land only.
  w.ores = []; w.oreAt = new Int8Array(NN).fill(-1);
  for (const [kind, O] of Object.entries(ORES)) for (let n = 0; n < O.n; n++) for (let go = 0; go < 60; go++) {
    const x = r.int(8, N - 9), y = r.int(8, N - 9), rad = r.in(...O.r);
    if (h[at(x, y)] < 8 || w.ores.some(o => Math.hypot(X(o.i) - x, Y(o.i) - y) < o.r + rad + 3)) continue;
    const id = w.ores.length; w.ores.push({ id, kind, i: at(x, y), r: rad, depth: Math.round(r.in(...O.depth)), tonnes: r.in(...O.tonnes), grade: r.in(...O.grade) });
    for (let i = 0; i < NN; i++) if (Math.hypot(X(i) - x, Y(i) - y) + noise(X(i) / 3, Y(i) / 3, id + 5) < rad) w.oreAt[i] = id;
    break;
  }

  // Buyers round the edge, then cities inland, all on dry level ground. Each region's first office stands by its larger city.
  const flat = c => h[c] < 4 ? 1e6 : slopeAt(w, c) * 100, spot = (tries, make) => { let best = null, score = 1e6; for (let k = 0; k < tries; k++) { const c = make(); if (c == null) continue; const s = flat(c) + r() * 4; if (s < score) { score = s; best = c; } } return best; }, clear = (c, d) => w.buyers.every(b => Math.hypot(X(b.i) - X(c), Y(b.i) - Y(c)) > d);
  w.buyers = []; for (const B of BUYERS) { const p2 = B.side === 1 && mirror > 0 ? 3 : B.side, make = () => { const p = r.int(14, N - 15), e = 2, c = [at(p, e), at(N - 1 - e, p), at(p, N - 1 - e), at(e, p)][p2]; return clear(c, 22) ? c : null; }; w.buyers.push({ ...B, i: spot(160, make) ?? spot(4000, () => at(r.int(3, N - 4), r.int(3, N - 4))) }); }
  const names = [...CITIES.names]; w.starts = [];
  BIOMES.forEach((b, k) => { for (let n = 0; n < CITIES.each; n++) {
    const i = spot(700, () => { const c = at(r.int(12, N - 13), r.int(12, N - 13)); return w.biome[c] === k && clear(c, 24) ? c : null; }); if (i == null) { if (!n) w.starts[k] = null; continue; }
    const name = names.splice(r.int(0, names.length - 1), 1)[0]; w.buyers.push({ key: 'city', name, people: Math.round(r.in(...CITIES.people[n]) / 100) * 100, region: b, takes: { ...CITIES.takes }, cap: { ...CITIES.cap }, tie: CITIES.tie, from: 1900, need: 4, i });
    if (!n) w.starts[k] = spot(60, () => { const c = at(X(i) + r.int(-7, 7), Y(i) + r.int(-7, 7)); return clear(c, 4) ? c : null; });
  } });
  return w;
}

export function slopeAt(w, i) {
  const x = clamp(X(i), 1, N - 2), y = clamp(Y(i), 1, N - 2), h = w.height;
  return Math.hypot(h[at(x + 1, y)] - h[at(x - 1, y)], h[at(x, y + 1)] - h[at(x, y - 1)]) / (2 * CELL);
}

// Floods the layer from the edges of the map to find, for each cell, how deep oil must reach before it spills away.
function traps(w, k, r) {
  const top = w.tops[k], spill = new Float32Array(NN).fill(Infinity), done = new Uint8Array(NN), heap = [];
  const push = (d, i) => { let c = heap.push([d, i]) - 1; while (c) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const o = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let c = 0; for (;;) { let m = c; for (const q of [2 * c + 1, 2 * c + 2]) if (q < heap.length && heap[q][0] < heap[m][0]) m = q; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return o; };
  for (let i = 0; i < NN; i++) if (!X(i) || !Y(i) || X(i) === N - 1 || Y(i) === N - 1) { spill[i] = top[i]; push(top[i], i); }
  while (heap.length) {
    const [d, i] = pop(); if (done[i]) continue; done[i] = 1;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = X(i) + a, y = Y(i) + b; if (!inside(x, y)) continue; const j = at(x, y), v = Math.max(d, top[j]); if (v < spill[j]) { spill[j] = v; push(v, j); } }
  }
  const map = w.trapAt[k] = new Int16Array(NN).fill(-1), res = LAYERS[k].reservoir, seen = new Uint8Array(NN);
  for (let i0 = 0; i0 < NN; i0++) {
    if (seen[i0] || spill[i0] - top[i0] < 2) continue;
    const cells = [], st = [i0]; seen[i0] = 1; let crest = Infinity, crestAt = i0;
    while (st.length) { const i = st.pop(); cells.push(i); if (top[i] < crest) { crest = top[i]; crestAt = i; } for (const j of [i + 1, i - 1, i + N, i - N]) if (!seen[j] && spill[j] - top[j] >= 2) { seen[j] = 1; st.push(j); } }
    const closure = spill[crestAt] - crest; if (closure < 14 || cells.length < 9) continue;
    const id = w.traps.length, fill = r() < .32 ? 0 : r.in(.4, 1), type = r() < res.gas ? 'gas' : 'oil', contact = crest + closure * fill;
    const t = { id, layer: k, crestAt, crest, closure, fill, type, contact, perm: res.perm * Math.exp(r.in(-.8, .7)), poro: res.poro * r.in(.85, 1.15), he: type === 'gas' && r() < .4 ? r.in(.8, 4.2) : r.in(.02, .2), gor: r.in(.25, 1.1), over: r() < .25 ? r.in(1.12, 1.4) : 1, visc: k === RES[0] ? r.in(2, 7) : r.in(.6, 2), cells: 0, inPlace: 0 };
    t.p0 = (crest + Math.max(0, w.height[crestAt])) * .1 * t.over;   // bar: the weight of water down to that depth, counted from the sea's surface when the field is under it, sometimes more
    for (const i of cells) { map[i] = id; const m = payAt(w, k, i, t); if (m > 0) { t.cells++; t.inPlace += CELL * CELL * m * t.poro * .7 * (type === 'oil' ? 6.29 / 1.25 : 35.3 / 1000 * t.p0 * .95); } }
    w.traps.push(t);
  }
}
const NET = .4;   // share of a reservoir layer that is good rock
// Metres of good rock holding oil or gas at a cell.
export function payAt(w, k, i, t = w.traps[w.trapAt[k][i]]) {
  if (!t || !t.fill) return 0;
  return clamp(t.contact - w.tops[k][i], 0, w.tops[k + 1][i] - w.tops[k][i]) * NET;
}

// Everything under one cell, as depths below the ground (or below the sea bed).
export function column(w, i) {
  const h = w.height[i];
  return LAYERS.map((L, k) => {
    const t = w.trapAt[k] && w.traps[w.trapAt[k][i]], pay = L.reservoir ? payAt(w, k, i) : 0;
    return { k, key: L.key, name: L.name, rock: ROCKS[L.rock], rockKey: L.rock, top: Math.max(0, w.tops[k][i] + h), bottom: k + 1 < LAYERS.length ? w.tops[k + 1][i] + h : 9999, pay, trap: pay > 0 ? t : null, fluid: pay > 0 ? t.type : L.reservoir ? 'water' : L.tight ? 'tight' : null };
  });
}
export const heat = (w, i, depth) => 11 + w.warm[i] * depth / 1000;   // degrees C
// Metres to the nearest fault, near enough. The player must not be told unless survey.js knowsFault says so.
export const faultAt = (w, i) => { let d = 1e9; for (const f of w.faults) d = Math.min(d, Math.abs((X(i) - f.x) * f.nx + (Y(i) - f.y) * f.ny + 5 * noise(X(i) / 26, Y(i) / 26, f.bend))); return d * CELL; };
