// What is laid on the land: roads, streets, streams, farmland and worn ground. All of it goes into one picture that the
// land's shader reads. red: near a road, green: near a stream, blue: farmland, alpha: bare earth, and past .8 a hole for a pit.
// Red and green hold distances, not colours, so the edges stay sharp however close you look. A second picture says how a road is
// marked. red: how far from its middle, and on which side, green: tarred or only a track, blue: how far along, alpha: room for a painted line.
import * as THREE from '../../vendor/three.module.min.js';
import { N } from '../data.js';
import { X, Y, at, slopeAt, BIOMES } from '../geology.js';
import { hash, noise, clamp } from '../rng.js';
import { relief, col } from './kit.js';

const T = 1024, F = T / N, SOFT = .42, C = N / 2, G = N * 2;   // texels in a cell; how far a distance is kept; cells of the coarse map that routes are found on
// A queue that always hands back the smallest first.
function queue() {
  const h = []; return { get size() { return h.length; }, push(d, i) { let c = h.push([d, i]) - 1; while (c) { const p = (c - 1) >> 1; if (h[p][0] <= h[c][0]) break; [h[p], h[c]] = [h[c], h[p]]; c = p; } }, pop() { const o = h[0], l = h.pop(); if (h.length) { h[0] = l; let c = 0; for (;;) { let m = c; for (const q of [2 * c + 1, 2 * c + 2]) if (q < h.length && h[q][0] < h[m][0]) m = q; if (m === c) break; [h[m], h[c]] = [h[c], h[m]]; c = m; } } return o; } };
}
const soften = (p, times = 2) => { for (let k = 0; k < times; k++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = p[i], [c, d] = p[i + 1]; q.push([a * .75 + c * .25, b * .75 + d * .25], [a * .25 + c * .75, b * .25 + d * .75]); } q.push(p[p.length - 1]); p = q; } return p; };

export function makeWays(world) {
  const picture = px => { const t = new THREE.DataTexture(px, T, T); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; };
  const px = new Uint8Array(T * T * 4), tex = picture(px), px2 = new Uint8Array(T * T * 4), marks = picture(px2); for (let k = 0; k < px2.length; k += 4) px2[k] = 255;
  const taken = new Uint8Array(G * G);   // where nothing may grow, two to a cell
  const H = world.height, land = new Float32Array(C * C), wet = new Uint8Array(C * C), road = new Uint8Array(C * C), cc = (x, y) => clamp(Math.floor(y / 2), 0, C - 1) * C + clamp(Math.floor(x / 2), 0, C - 1), sites = new Map();
  for (let k = 0; k < C * C; k++) { const i = at((k % C) * 2 + 1, (k / C | 0) * 2 + 1); wet[k] = H[i] < 1 ? 1 : 0; land[k] = 1 + slopeAt(world, i) * 26 + (H[i] < 1 ? 60 : 0); }

  // The cheapest way from one place to where good() is true. By sea it keeps to water, on land it likes roads that are there already.
  function route(x, y, good, sea, old = .3) {
    const from = cc(x, y), cost = new Float64Array(C * C).fill(1e9), back = new Int32Array(C * C).fill(-1), q = queue(); cost[from] = 0; q.push(0, from);
    while (q.size) { const [d, k] = q.pop(); if (d > cost[k]) continue; if (good(k)) { const p = []; for (let c = k; c >= 0; c = back[c]) p.push([(c % C) * 2 + 1, (c / C | 0) * 2 + 1]); return p.reverse(); }
      const kx = k % C, ky = k / C | 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const u = kx + a, v = ky + b; if ((!a && !b) || u < 0 || v < 0 || u >= C || v >= C) continue; const j = v * C + u, e = d + Math.hypot(a, b) * (sea ? wet[j] ? 1 : 80 : road[j] ? old : land[j]) + hash(j, 0, 9) * .1; if (e < cost[j]) { cost[j] = e; back[j] = k; q.push(e, j); } } }
    return null;
  }
  // Goes through every texel near a line. put gets the texel and its distance from the line.
  function near([ax, ay], [bx, by], r, put) {
    const x0 = Math.max(0, (Math.min(ax, bx) - r + .5) * F | 0), x1 = Math.min(T - 1, (Math.max(ax, bx) + r + .5) * F | 0), y0 = Math.max(0, (Math.min(ay, by) - r + .5) * F | 0), y1 = Math.min(T - 1, (Math.max(ay, by) + r + .5) * F | 0), dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const x = (i + .5) / F - .5, y = (j + .5) / F - .5, t = clamp(((x - ax) * dx + (y - ay) * dy) / l, 0, 1), d = Math.hypot(x - ax - dx * t, y - ay - dy * t); if (d < r) put((j * T + i) * 4, d); }
  }
  const line = (a, b, half, ch, seed) => near(a, b, half + SOFT, (k, d) => { const v = clamp((half + SOFT - d) / (2 * SOFT), 0, 1) * 255; if (v > px[k + ch]) px[k + ch] = v; });
  function clear(x, y, r) { for (let v = Math.max(0, Math.floor((y - r) * 2)); v <= Math.min(G - 1, (y + r) * 2); v++) for (let u = Math.max(0, Math.floor((x - r) * 2)); u <= Math.min(G - 1, (x + r) * 2); u++) if (Math.hypot((u + .5) / 2 - x, (v + .5) / 2 - y) <= r + .3) taken[v * G + u] = 1; }
  const texel = (x, y) => (clamp((y + .5) * F | 0, 0, T - 1) * T + clamp((x + .5) * F | 0, 0, T - 1)) * 4;
  function pave(p, half) {
    p = soften(p); const free = p.map(q => px[texel(...q)] ? 0 : 1), room = free.map((v, k) => Math.min(v, free[k - 1] ?? 0, free[k + 1] ?? 0)); let far = 0;
    for (let k = 1; k < p.length; k++) { line(p[k - 1], p[k], half, 0); clear(...p[k], .55); stripe(p[k - 1], p[k], half, far, room[k - 1], room[k]); far += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); } span(p, half); return p;
  }
  // How one stretch of road is marked. Where roads meet, the nearer one counts.
  function stripe(a, b, half, far, m0 = 0, m1 = 0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, tar = half > .11 || half < .09 ? 255 : 0;
    near(a, b, half + SOFT, (k, d) => { const v = Math.max(0, 127 - d * 180); if (127 - Math.abs(px2[k] - 128) > v) return; const x = (k / 4 % T + .5) / F - .5 - a[0], y = ((k / 4 / T | 0) + .5) / F - .5 - a[1], t = clamp((x * dx + y * dy) / l / l, 0, 1), s = (far + t * l) % 1; px2[k] = x * dy > y * dx ? 128 + d * 180 : 128 - d * 180; px2[k + 1] = tar; px2[k + 2] = Math.abs(s - .5) * 510; px2[k + 3] = (m0 + (m1 - m0) * t) * 255; });
  }
  // Bridges, wherever a road goes over a stream.
  const rel = relief(world), spans = [], bridges = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); bridges.castShadow = bridges.receiveShadow = true; bridges.visible = false;
  function span(p, half) {
    let run = null; const end = q => { if (run && run.length > 1 && run.length < 26) spans.push([run[0], q, half]); run = null; }; let was = p[0];
    for (let k = 1; k < p.length; k++) { const l = Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]), n = Math.max(1, Math.ceil(l / .06)); for (let j = 1; j <= n; j++) { const q = [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * j / n, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * j / n]; if (px[texel(...q) + 1] > 118 && H[at(clamp(Math.round(q[0]), 0, N - 1), clamp(Math.round(q[1]), 0, N - 1))] > 1) (run ||= [was]).push(q); else end(q); was = q; } } end(was);
  }
  function build() {
    if (bridges.userData.n === spans.length) return; bridges.userData.n = spans.length; const p = [], c = [], stone = col('#b9b2a2'), tar = col('#5d5a55'), rail = col('#d9d3c4');
    const quad = (a, b, d, e, t) => { for (const v of [a, b, d, a, d, e]) { p.push(...v); c.push(t.r, t.g, t.b); } };
    for (const [a, b, half] of spans) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, w = half + .015, L = l + .34, S = Math.max(3, Math.ceil(L / .22)), pt = (k, o, h) => { const d = k / S * L - .17, x = a[0] + ux * d, y = a[1] + uy * d; return [x - uy * o, rel.lift(x, y) + h, y + ux * o]; };
      for (let k = 0; k < S; k++) { const j = k + 1; quad(pt(k, -w, .03), pt(k, w, .03), pt(j, w, .03), pt(j, -w, .03), half > .11 ? tar : stone); for (const s of [-1, 1]) { const u = s * w, v = s * (w + .035); quad(pt(k, v, -.12), pt(j, v, -.12), pt(j, v, .1), pt(k, v, .1), stone); quad(pt(k, u, .03), pt(j, u, .03), pt(j, u, .1), pt(k, u, .1), stone); quad(pt(k, u, .1), pt(j, u, .1), pt(j, v, .1), pt(k, v, .1), rail); } }
      for (const s of [-1, 1]) for (const k of [0, S]) { const m = pt(k, s * (w + .0175), 0), e = .034; for (const [x0, z0, x1, z1] of [[-e, -e, e, -e], [e, -e, e, e], [e, e, -e, e], [-e, e, -e, -e]]) quad([m[0] + x0, m[1] - .1, m[2] + z0], [m[0] + x1, m[1] - .1, m[2] + z1], [m[0] + x1, m[1] + .15, m[2] + z1], [m[0] + x0, m[1] + .15, m[2] + z0], rail); quad([m[0] - e, m[1] + .15, m[2] - e], [m[0] + e, m[1] + .15, m[2] - e], [m[0] + e, m[1] + .15, m[2] + e], [m[0] - e, m[1] + .15, m[2] + e], rail); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); bridges.geometry.dispose(); bridges.geometry = g; bridges.visible = p.length > 0;
  }
  const bare = (x, y, r, v = .5) => near([x, y], [x, y], r + .5, (k, d) => { const q = clamp((r + .5 - d + noise(k % (T * 4) / 9, k / T / 40, 7) * .2) / .5, 0, 1) * v * 255; if (q > px[k + 3]) px[k + 3] = q; });

  // ---- Streams. Water runs downhill, and over the lowest lip of any hollow. ----
  (function streams() {
    const to = new Int32Array(N * N).fill(-1), seen = new Uint8Array(N * N), list = [], q = queue(), rain = new Float32Array(N * N), dry = BIOMES.indexOf('desert');
    for (let i = 0; i < N * N; i++) { rain[i] = 1 - world.share[dry][i] * .7; if (H[i] < 1 || !X(i) || !Y(i) || X(i) === N - 1 || Y(i) === N - 1) { seen[i] = 1; q.push(H[i], i); } }
    while (q.size) { const [d, i] = q.pop(); list.push(i); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const x = X(i) + a, y = Y(i) + b, j = y * N + x; if (x < 0 || y < 0 || x >= N || y >= N || seen[j]) continue; seen[j] = 1; to[j] = i; q.push(Math.max(d, H[j]), j); } }
    const pt = i => [X(i) + (hash(i, 1, 21) - .5) * .7, Y(i) + (hash(i, 2, 21) - .5) * .7], half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (let k = list.length - 1; k >= 0; k--) { const i = list[k], j = to[i]; if (j < 0) continue; rain[j] += rain[i]; if (rain[i] < 150 || H[i] < 1) continue;
      const n = to[j], a = half(pt(i), pt(j)), b = pt(j), c = n < 0 ? b : half(b, pt(n)), w = clamp(Math.sqrt(rain[i]) / 170, .08, .26); let o = a; for (let s = 1; s <= 4; s++) { const t = s / 4, u = 1 - t, e = [a[0] * u * u + 2 * b[0] * u * t + c[0] * t * t, a[1] * u * u + 2 * b[1] * u * t + c[1] * t * t]; line(o, e, w, 1); clear(...e, .25); o = e; } }
  })();

  // ---- Cities, their streets and fields, then roads that join every place to the nearest one already joined ----
  const size = b => clamp(1.7 + Math.sqrt(b.people || 0) / 115, 2, 5.4), places = [];
  for (const b of world.buyers) {
    const x = X(b.i), y = Y(b.i); places.push([x, y]);
    if (b.key !== 'city') { bare(x, y, 2.1); clear(x, y, 2.4); continue; }
    const R = size(b); clear(x, y, R + .5); near([x, y], [x, y], R + .8, (k, d) => { px[k + 3] = Math.max(px[k + 3], clamp((R + .6 - d) / 1.2, 0, 1) * 90); });
    for (let s = -Math.floor(R / 1.24); s <= R / 1.24; s++) { const o = s * 1.24, l = Math.sqrt(Math.max(0, R * R - o * o)); if (l < .8) continue; for (const [a, c] of [[[x + o, y - l], [x + o, y + l]], [[x - l, y + o], [x + l, y + o]]]) for (let t = 0; t < l * 2; t += .5) { const f = t / (l * 2), g = Math.min(1, (t + .5) / (l * 2)), P = f => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f], p = P(f); if (H[at(clamp(Math.round(p[0]), 0, N - 1), clamp(Math.round(p[1]), 0, N - 1))] > 1) { line(p, P(g), s ? .085 : .12, 0); stripe(p, P(g), s ? .085 : .12, 0); } } }
    const farm = world.share[BIOMES.indexOf(b.region)]; if (b.region !== 'plains' && b.region !== 'coast') continue; const W = b.region === 'plains' ? 21 : 9;   // fields round the towns of the prairie and the coast
    near([x, y], [x, y], W, (k, d) => { const i = at(clamp(Math.round((k / 4 % T + .5) / F - .5), 0, N - 1), clamp(Math.round(((k / 4 / T | 0) + .5) / F - .5), 0, N - 1)); const v = H[i] < 9 ? 0 : clamp((1 - d / W) * 1.7 + noise(k / 4 % T / 34, (k / 4 / T | 0) / 34, 41) * .7, 0, 1) * clamp((.2 - slopeAt(world, i)) * 9, 0, 1) * clamp((farm[i] - .4) * 4, 0, 1) * 255; if (v > px[k + 2]) px[k + 2] = v; });
  }
  // The roads as they are drawn: points, and which points each one leads to. Everything that drives keeps to these.
  const knots = [], next = [], grid = new Map();
  function knot(x, y) { const k = knots.push([x, y]) - 1, b = Math.floor(y / 4) * 64 + Math.floor(x / 4); next.push([]); if (!grid.has(b)) grid.set(b, []); grid.get(b).push(k); return k; }
  function closest(x, y, far = 1e9) { let best = -1, d = far; for (let r = 0; r < 64 && r * 4 - 4 < d; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const bx = Math.floor(x / 4) + u, by = Math.floor(y / 4) + v; if (bx < 0 || by < 0 || bx > 63) continue; for (const k of grid.get(by * 64 + bx) || []) { const e = Math.hypot(knots[k][0] - x, knots[k][1] - y); if (e < d) { d = e; best = k; } } } return best; }
  const join = (a, b) => { if (a === b || next[a].some(o => o[0] === b)) return; const d = Math.hypot(knots[a][0] - knots[b][0], knots[a][1] - knots[b][1]); next[a].push([b, d]); next[b].push([a, d]); };
  knot(...places[0]); { const left = places.slice(1); road[cc(...places[0])] = 1; left.sort((a, b) => Math.hypot(a[0] - places[0][0], a[1] - places[0][1]) - Math.hypot(b[0] - places[0][0], b[1] - places[0][1])); for (const p of left) { const r = route(...p, k => road[k]); if (r) lay(r, p, .15); road[cc(...p)] = 1; } }
  // Lays a new road and ties its far end to the road it meets.
  function lay(r, from, half) {
    const meet = closest(...r[r.length - 1]); for (const [x, y] of r) road[cc(x, y)] = 1; if (r.length > 1) r.pop(); r[0] = from; r.push(knots[meet]); const p = pave(r, half);
    let was = knot(...p[0]); for (let k = 1; k < p.length - 1; k++) { const now = knot(...p[k]); join(was, now); was = now; } join(was, meet);
  }
  // Link roads, where two places are close but the way round is long.
  function link(a, b, half) {
    const g = cc(...b), r = route(...a, k => k === g, false, .85); if (!r) return; const on = r.map(([x, y]) => road[cc(x, y)]);
    for (let k = 1; k < r.length; k++) if (!on[k]) { let e = k; while (e < r.length - 1 && !on[e]) e++; const p = r.slice(k - 1, e + 1); lay(p, knots[closest(...p[0])], half); k = e; }
  }
  const miles = p => { let l = 0; for (let k = 1; k < p.length; k++) l += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); return l; };
  { const pairs = []; world.buyers.forEach((a, k) => world.buyers.slice(k + 1).forEach(b => pairs.push([Math.hypot(X(a.i) - X(b.i), Y(a.i) - Y(b.i)), a.i, b.i]))); let left = 10;
    for (const [d, a, b] of pairs.sort((p, q) => p[0] - q[0])) { if (!left || d > 90) break; const p = drive(a, b); if (p && miles(p) > d * 1.55) { link([X(a), Y(a)], [X(b), Y(b)], .13); left--; } } }
  tex.needsUpdate = marks.needsUpdate = true; build();

  // A track to a new site, and the bare ground it stands on. r: how wide the ground is. pit: cut a hole that wide.
  function site(key, i, r, track = true, pit = 0) {
    if (sites.has(key)) return false; sites.set(key, i); const x = X(i), y = Y(i); clear(x, y, r + .35); if (H[i] < 1) return true; bare(x, y, r);
    if (pit) near([x, y], [x, y], pit, k => { px[k + 3] = 255; }); if (track) { const p = route(x, y, k => road[k]); if (p) { lay(p, [x, y], .1); marks.needsUpdate = true; build(); } } tex.needsUpdate = true; return true;
  }
  // Lets a pit close up when the mine has gone.
  function fill(key, r) { const i = sites.get(key); if (i == null) return; sites.delete(key); near([X(i), Y(i)], [X(i), Y(i)], r + .3, k => { if (px[k + 3] > 140) px[k + 3] = 128; }); tex.needsUpdate = true; }
  // From one place to another by road, never over the grass. null if no road joins them.
  function drive(a, b) {
    const from = closest(X(a), Y(a), 1.6), goal = closest(X(b), Y(b), 1.6); if (from < 0 || goal < 0) return null; const cost = new Float64Array(knots.length).fill(1e9), back = new Int32Array(knots.length).fill(-1), q = queue(); cost[from] = 0; q.push(0, from);
    while (q.size) { const [d, k] = q.pop(); if (k === goal) { const p = []; for (let c = k; c >= 0; c = back[c]) p.push(knots[c]); return p.length > 1 ? p.reverse() : null; } if (d > cost[k]) continue; for (const [j, l] of next[k]) if (d + l < cost[j]) { cost[j] = d + l; back[j] = k; q.push(d + l, j); } }
    return null;
  }
  const sail = (x, y, side) => { const p = route(x, y, k => wet[k] && (k % C === (side > 0 ? C - 1 : 0)), true); return p && soften(p, 3); };
  return { tex, marks, bridges, spans, px, taken, clear, site, fill, drive, sail, size, sites, isRoad: (x, y) => px[(clamp((y + .5) * F | 0, 0, T - 1) * T + clamp((x + .5) * F | 0, 0, T - 1)) * 4] > 100, field: (x, y) => px[(clamp((y + .5) * F | 0, 0, T - 1) * T + clamp((x + .5) * F | 0, 0, T - 1)) * 4 + 2], dispose: () => { tex.dispose(); marks.dispose(); bridges.geometry.dispose(); bridges.material.dispose(); } };
}
