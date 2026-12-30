// What scans show. A scan never tells the truth: it gives the truth blurred, with noise,
// and always the same noise in the same place, so paying twice does not help.
import { N, BLOCK, LAYERS, SURVEYS, ORES, LINE } from './data.js';
import { at, X, Y, inside, payAt, RES, TIGHT, SALT } from './geology.js';
import { noise, fbm, hash, clamp } from './rng.js';
import { skill, quirk } from './people.js';
import { curve } from './money.js';
import { known } from './opening.js';
import { drained } from './flow.js';
import { shotWith } from './gear.js';

// The first and last cell of a seismic line, counted along its own direction.
export const lineSpan = s => { const c = s.dir === 'x' ? X(s.i) : Y(s.i); if (s.half) return [Math.max(0, c - s.half), Math.min(N - 1, c + s.half)]; const a = clamp(c - LINE / 2, 0, N - LINE); return [a, a + LINE - 1]; };
// A crew shoots a grid: three lines each way over a square of four kilometres. Saves from before that hold single long lines.
export const HALF = 16; const GAPS = [-11, 0, 11], grids = new WeakMap();
export function linesOf(s) {
  if (!s.grid) return [s]; let L = grids.get(s); if (L) return L; L = []; const x = X(s.i), y = Y(s.i);
  for (const o of GAPS) { if (y + o >= 0 && y + o < N) L.push({ id: `${s.id}x${o}`, key: 's2d', dir: 'x', half: HALF, i: at(x, y + o), ends: s.ends, gear: s.gear }); if (x + o >= 0 && x + o < N) L.push({ id: `${s.id}y${o}`, key: 's2d', dir: 'y', half: HALF, i: at(x + o, y), ends: s.ends, gear: s.gear }); }
  grids.set(s, L); return L;
}
export const lines = g => done(g, 's2d').flatMap(linesOf);
const onLine = (s, i) => { const [a, b] = lineSpan(s), c = s.dir === 'x' ? X(i) : Y(i); return c >= a && c <= b; };
// The cells a scan covers, given where it was centred.
export function covers(s, i) {
  const a = SURVEYS[s.key].area;
  if (a === 'point') return i === s.i;
  if (a === 'line' && s.grid) return Math.abs(X(i) - X(s.i)) <= HALF && Math.abs(Y(i) - Y(s.i)) <= HALF;
  if (a === 'line') return (s.dir === 'x' ? Y(i) === Y(s.i) : X(i) === X(s.i)) && onLine(s, i);
  const nb = N / BLOCK, lo = v => clamp(((v / BLOCK) | 0) - ((a - 1) >> 1), 0, nb - a) * BLOCK, x0 = lo(X(s.i)), y0 = lo(Y(s.i));
  return X(i) >= x0 && X(i) < x0 + a * BLOCK && Y(i) >= y0 && Y(i) < y0 + a * BLOCK;
}
export const done = (g, key) => g.surveys.filter(s => s.key === key && s.ends <= g.day);
export const seen = (g, key, i) => done(g, key).some(s => covers(s, i));

const cache = new WeakMap();
function blur(a, r) {
  for (let pass = 0; pass < 2; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const b = new Float32Array(a.length), R = Math.round(r);
    for (let i = 0; i < a.length; i++) { let s = 0, n = 0; for (let k = -R; k <= R; k++) { const x = X(i) + k * dx, y = Y(i) + k * dy; if (inside(x, y)) { s += a[at(x, y)]; n++; } } b[i] = s / n; }
    a = b;
  }
  return a;
}
// The whole picture a scan type would give, 0 to 1. Callers must only show the cells that have been scanned.
export function field(w, key) {
  let c = cache.get(w); if (!c) cache.set(w, c = {});
  if (c[key]) return c[key];
  const S = SURVEYS[key], a = new Float32Array(N * N), seed = 500 + Object.keys(SURVEYS).indexOf(key) * 31;
  for (let i = 0; i < a.length; i++) {
    if (key === 'grav') a[i] = .5 + (3150 - w.tops[LAYERS.length - 1][i]) / 900 - ((w.tops[SALT + 1][i] - w.tops[SALT][i]) - 610) / 700;
    else if (key === 'mt') a[i] = .15 + .45 * (w.warm[i] - 24) / 34 + .4 * w.li[i] / 420;
    else if (key === 'chem') { const t = w.trapAt[RES[0]][i]; a[i] = .1 + (t >= 0 && w.traps[t].fill ? .22 : 0); }
    else a[i] = .12 + .12 * fbm(X(i) / 14, Y(i) / 14, seed, 3);
    if (w.oreAt[i] >= 0) a[i] += (ORES[w.ores[w.oreAt[i]].kind].sign[key] || 0) * .95 * (key === 'rad' ? clamp(1.3 - w.ores[w.oreAt[i]].depth / 260, .15, 1) : 1);
  }
  const b = blur(a, S.blur || 1);
  for (let i = 0; i < b.length; i++) b[i] = clamp(b[i] + S.noise * (noise(X(i) / 2.5, Y(i) / 2.5, seed) + noise(X(i) / 7, Y(i) / 7, seed + 1)) * .7, 0, 1);
  return c[key] = b;
}

// The best look anyone has had at the layers under a cell: how far to trust it, and the likely error in metres.
export function sight(g, i) {
  let trust = 0, sigma = 90, by = null;
  const take = (t, s, k) => { if (t > trust) { trust = t; by = k; } sigma = Math.min(sigma, s); };
  if (seen(g, 'walk', i)) take(SURVEYS.walk.trust, 80, 'walk');
  if (seen(g, 'grav', i)) take(SURVEYS.grav.trust, 70, 'grav');
  for (const s of lines(g)) { const d = Math.abs(s.dir === 'x' ? Y(i) - Y(s.i) : X(i) - X(s.i)); if (d <= 5 && onLine(s, i)) { const S = shotWith(g, s); take(SURVEYS.s2d.trust * Math.max(.05, 1 - d * S.fall), S.sigma + d * 14, 's2d'); } }
  if (seen(g, 's3d', i)) take(SURVEYS.s3d.trust, shotWith(g, { key: 's3d' }).sigma, 's3d');
  return { trust, sigma, by };
}
export const wobble = (i, k) => (noise(X(i) / 6, Y(i) / 6, 900 + k) + noise(X(i) / 2.3, Y(i) / 2.3, 950 + k) * .5) * 1.3;
export const seenTop = (w, k, i, sigma) => w.tops[k][i] + wobble(i, k) * sigma;
// Strength of the echo from a reservoir, 0 to 1. Gas is bright, oil less so, and some bright spots mean nothing.
export function bright(w, k, i) {
  const pay = payAt(w, k, i), t = w.traps[w.trapAt[k][i]], fake = noise(X(i) / 5, Y(i) / 5, 700 + k) > .5 ? .6 : 0;
  return clamp((pay > 3 ? (t.type === 'gas' ? .85 : .5) : fake) + .12 + .22 * (hash(X(i), Y(i), 800 + k) - .5), 0, 1);
}

// Whether anyone could tell where the faults run here: 3D or a seismic line close by, or a tremor that gave one away.
export const knowsFault = (g, i) => seen(g, 's3d', i) || lines(g).some(s => Math.abs(s.dir === 'x' ? Y(i) - Y(s.i) : X(i) - X(s.i)) <= 4 && onLine(s, i)) || !!g.waste?.felt?.some(j => Math.hypot(X(i) - X(j), Y(i) - Y(j)) < 14);

// The geologist's odds for each target under a cell, from what has been seen so far and nothing else.
// How often each reading turned out to hide oil or gas, counted over many worlds: [metres of closure read from the scan, chance].
// The odds a player sees come from here, so that 4 in 10 means 4 in 10. test/ground.test.js counts them again.
const LINES = [[-25, .01], [-5, .025], [7, .05], [22, .14], [37, .25], [60, .35], [85, .42], [110, .53], [150, .62], [210, .82]], CUBE = [[-8, .02], [7, .26], [22, .56], [37, .74], [60, .85], [150, .9]], SHARP = [[-8, .03], [9, .33], [23, .66], [37, .82], [60, .9], [150, .95]], BLIND = [.07, .055, .06], HAZY = [[-60, .02], [0, .06], [60, .16], [140, .28], [220, .4]];
function chanceOf(by, trust, guess, k, sharp) { const none = BLIND[RES.indexOf(k)]; if (!by) return none; if (by === 's3d') return curve(sharp ? SHARP : CUBE, guess); if (by === 's2d') { const f = clamp(trust / .62, 0, 1); return none * (1 - f) + curve(LINES, guess) * f; } const f = clamp(trust / .3, 0, 1); return none * (1 - f) + curve(HAZY, guess) * f; }
export function prospect(g, i) {
  const w = g.world, raw = sight(g, i), by = raw.by, h = w.height[i], out = [], geo = skill(g, 'geo'), err = 1 - .5 * geo, sigma = raw.sigma * (by ? err : 1);
  const trust = by ? raw.trust : 0;
  const sharp = by === 's3d' && !!shotWith(g, { key: 's3d' }).sharp;
  const near = seen(g, 'walk', i) || trust > .3 ? w.seeps.filter(s => seen(g, 'walk', s.i) && Math.hypot(X(s.i) - X(i), Y(s.i) - Y(i)) < 7).length : 0;
  for (const k of RES) {
    const id = w.trapAt[k][i], t = w.traps[id], room = t ? t.crest + t.closure - w.tops[k][i] : -35, guess = room + wobble(i, k + 40) * sigma * 1.1;
    // A good geologist knows that a trap is seldom full to its edge, and marks down spots low on its side.
    let p = chanceOf(by, trust, guess, k, sharp) * (by ? 1 - .75 * geo * (1 - clamp(guess / 60, 0, 1)) * (.3 + .7 * trust) : 1), why = by ? null : 'No scan here yet';
    if (by === 's3d') {
      const lit = bright(w, k, i) > .42 && !(sharp && payAt(w, k, i) <= 3 && hash(X(i) >> 2, Y(i) >> 2, 900 + k) < .5), doubt = lit && payAt(w, k, i) <= 3 && .5 + .8 * noise(X(i) / 9, Y(i) / 9, 1200 + k) < geo;   // the better the geologist, the more false spots are caught
      p = lit ? p * (doubt ? .45 : 1) : .015; if (doubt) why = 'Your geologist doubts the bright spot here';
    }
    p += by ? quirk(g, 'geo', 'bias') : 0;
    // A dry hole beside the leak says more than the leak does.
    for (const s of known(g, i)) if (s.k === k && !g.wells.some(o => o.reached > k && (o.owner === 1 || o.state === 'dry') && Math.hypot(X(o.i) - X(s.i), Y(o.i) - Y(s.i)) < 6 && payAt(w, k, o.i) <= 0)) { const v = .6 - .04 * Math.max(0, Math.hypot(X(s.i) - X(i), Y(s.i) - Y(i)) - 1); if (v > p) { p = v; why = `Real ${s.fluid} leaks out here`; } }
    if (k === RES[0] && near) { p += .13; why = 'Oil seep close by'; }
    // Wells already drilled into the same fold count for more than any scan.
    const holes = t ? g.wells.filter(o => o.reached > k && w.trapAt[k][o.i] === id && (o.owner === 1 || o.state !== 'drilling')) : [];
    const hit = holes.find(o => payAt(w, k, o.i) > 0), dry = holes.filter(o => payAt(w, k, o.i) <= 0);
    if (hit) { const up = w.tops[k][hit.i] - w.tops[k][i]; const spent = hit.owner === 1 && hit.comp?.trap === id ? drained(g, hit) : 0; // Oil floats on water with a flat surface between them. As deep as a dry hole in the same fold means water; as high as a find means oil.
      const D = w.tops[k][i], find = Math.max(...holes.filter(o => payAt(w, k, o.i) > 0).map(o => w.tops[k][o.i])), wet = Math.min(...dry.map(o => w.tops[k][o.i]).filter(d => d > find), 1e9), mid = D <= find ? 1 : D >= wet ? 0 : wet < 1e9 ? 1 - (D - find) / (wet - find) : 1;
      p = clamp(.88 + up / 250, .1, .95) * (.05 + .95 * mid) * (spent > .5 ? .25 : 1); why = spent > .5 ? `${hit.name} has already emptied most of this fold` : 'Same fold as a well that found it'; }
    else if (dry.length && trust > .3) { const up = Math.max(...dry.map(o => w.tops[k][o.i])) - w.tops[k][i]; p *= up > 40 ? .6 : .12; why = 'A dry hole was drilled in this fold'; }
    out.push({ k, name: LAYERS[k].name, depth: Math.max(50, seenTop(w, k, i, sigma) + h), sigma, chance: clamp(p, .02, .95), why, by });
  }
  const s = clamp(w.sweet[i] + wobble(i, 77) * (.5 - trust * .45) * err * (1 - quirk(g, 'geo', 'rock')), 0, 1);
  out.push({ k: TIGHT, name: LAYERS[TIGHT].name, depth: seenTop(w, TIGHT, i, sigma) + h, sigma, tight: true, sweet: s, chance: null, by });
  return out;
}
// What the core holes have proved: ore id to the cells drilled.
export function proved(g) {
  const w = g.world, m = {};
  for (const s of done(g, 'core')) if (w.oreAt[s.i] >= 0) (m[w.oreAt[s.i]] ||= []).push(s.i);
  return m;
}
export const cubeSigma = g => shotWith(g, { key: 's3d' }).sigma;
