// What every part of the 3D view shares: scale, colours, the simple shapes models are made of, and one tile of noise.
import * as THREE from '../../vendor/three.module.min.js';
import { N, CELL } from '../data.js';
import { at } from '../geology.js';
import { hash, noise, clamp } from '../rng.js';

// One unit is one cell (125 m). Hills are drawn 2.2 times too tall, depths to scale.
export const TALL = 2.2, up = m => m / CELL * TALL, down = m => m / CELL;
export const col = c => new THREE.Color(c), mixIn = (a, b, t) => a + (b - a) * clamp((t), 0, 1), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Values that many shaders read. time stands still for people who asked for less motion; now never does.
export const U = { time: { value: 0 }, now: { value: 0 }, night: { value: 0 }, xray: { value: 0 }, sun: { value: new THREE.Vector3(-.6, .7, -.4) }, sunCol: { value: col('#fff') }, haze: { value: col('#cde') }, white: { value: 0 }, grain: { value: null } };
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- Shapes ----
// fx says how a surface looks and behaves. fleet.js draws them: 0 paint, 1 has windows, 2 is a lamp lit after dark, 3 always glows,
// 4 is a footing of gravel in the ground, 5 bare metal, 6 concrete, 7 planks, 8 tiles, 9 warning stripes, 10 glass, 11 grass, 12 brick, 13 ribbed sheet,
// 14 clean gloss paint, 15 solar cells.
export const METAL = { fx: 5 }, STONE = { fx: 6 }, WOOD = { fx: 7 }, TILE = { fx: 8 }, STRIPE = { fx: 9 }, GLASS = { fx: 10 }, GRASS = { fx: 11 }, BRICK = { fx: 12 }, SHEET = { fx: 13 }, CLEAN = { fx: 14 };
const BARE = new Set(['#7c8688', '#59666a', '#9aa5a6', '#a9b2b2', '#aab4b5', '#cfd6d6', '#9aa2a4', '#8b9292', '#68757a', '#4a5254']);   // steel nobody has painted
const mats = {}; export const mat = (c, o = {}) => mats[c + JSON.stringify(o)] ||= (() => { const { fx = BARE.has(c) ? 5 : 0, ...rest } = o, m = new THREE.MeshStandardMaterial({ color: c, roughness: .8, metalness: .05, ...rest }); m.userData.fx = fx; return m; })();
// A box with its edges cut off a little, so that they catch the light.
function cut(w, t, d, e) {
  const a = [w / 2, t / 2, d / 2], p = [], V = (i, s, big) => { const v = [0, 0, 0]; for (let k = 0; k < 3; k++) v[k] = s[k] * (a[k] - (k === i ? 0 : e)); return v; }, tri = (x, y, z) => { const n = [0, 1, 2].map(k => { const u = (k + 1) % 3, v = (k + 2) % 3; return (y[u] - x[u]) * (z[v] - x[v]) - (y[v] - x[v]) * (z[u] - x[u]); }), m = [0, 1, 2].map(k => (x[k] + y[k] + z[k])); if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) p.push(...x, ...z, ...y); else p.push(...x, ...y, ...z); }, quad = (x, y, z, w) => { tri(x, y, z); tri(x, z, w); };
  for (let i = 0; i < 3; i++) { const u = (i + 1) % 3, v = (i + 2) % 3; for (const s of [-1, 1]) { const S = (b, c) => { const o = [0, 0, 0]; o[i] = s; o[u] = b; o[v] = c; return o; }; quad(V(i, S(-1, -1)), V(i, S(1, -1)), V(i, S(1, 1)), V(i, S(-1, 1))); for (const q of [-1, 1]) { const A = S(q, -1), B = S(q, 1); quad(V(i, A), V(i, B), V(u, B), V(u, A)); } } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; tri(V(0, s), V(1, s), V(2, s)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
export const box = (w, t, d, c, x = 0, y = 0, z = 0, o) => { const e = Math.min(w, t, d), m = new THREE.Mesh(e < .09 || o?.fx ? new THREE.BoxGeometry(w, t, d) : cut(w, t, d, Math.min(.014, e * .1)), mat(c, o)); m.position.set(x, y + t / 2, z); m.castShadow = true; return m; };
export const can = (r, t, c, x = 0, y = 0, z = 0, r2 = r, n = 14, open = false, o = { roughness: .5, metalness: .25 }) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, t, n, 1, open), mat(c, o)); m.position.set(x, y + t / 2, z); m.castShadow = true; return m; };
export const rod = (a, b, r, c, o) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), r < .012 ? 3 : r < .03 ? 4 : 7, 1, true), mat(c, o)); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); m.castShadow = true; return m; };
export const set = (...m) => { const o = new THREE.Group(); o.add(...m.flat(9)); return o; };
// Built-up ground with sloping banks. It goes well into the earth, so that no corner hangs over a slope. fx 4: that part is left out when you look below ground.
export const pad = (s = 1.5, t = s, c = '#ab9f8a') => {
  const ring = (g, y) => { const a = s / 2 + g, b = t / 2 + g, q = .16 + g * .5; return [[a - q, b], [a, b - q], [a, q - b], [a - q, -b], [q - a, -b], [-a, q - b], [-a, b - q], [q - a, b]].map(([x, z]) => [x, y, z]); }, R = [ring(0, .05), ring(.05, .03), ring(.42, -.3), ring(.5, -.95)], p = [];
  for (let k = 1; k < 7; k++) p.push(...R[0][0], ...R[0][k], ...R[0][k + 1]); for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) { const n = (k + 1) % 8, [a, b] = [R[r], R[r + 1]]; p.push(...a[k], ...b[k], ...b[n], ...a[k], ...b[n], ...a[n]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const o = set(new THREE.Mesh(g, mat(c, { fx: 4 }))); o.userData.pad = true; return o;
};
export const slab = (w, d, x = 0, z = 0, c = '#bdb8ab') => box(w, .1, d, c, x, -.03, z, STONE);   // a concrete floor, just above the gravel
export const ball = (r, c, x = 0, y = 0, z = 0, o = { roughness: .4 }, a = 14, b = 9) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, a, b), mat(c, o)); m.position.set(x, y, z); return m; };
export const lamp = (x, y, z, c = '#ffe2a0', s = .06, fx = 2) => box(s, s, s, c, x, y - s / 2, z, { fx });
export const roof = (w, t, d, c, x = 0, y = 0, z = 0, o = SHEET) => {   // a gable with its ridge along x, and eaves with some thickness
  const a = w / 2, b = d / 2, e = .018, p = [], q = (...v) => { for (const k of [0, 1, 2, 0, 2, 3]) p.push(...v[k]); };
  q([-a, e, b], [a, e, b], [a, t + e, 0], [-a, t + e, 0]); q([a, e, -b], [-a, e, -b], [-a, t + e, 0], [a, t + e, 0]); q([-a, 0, b], [a, 0, b], [a, e, b], [-a, e, b]); q([a, 0, -b], [-a, 0, -b], [-a, e, -b], [a, e, -b]);
  for (const s of [-1, 1]) { const v = [[s * a, 0, b * s], [s * a, 0, -b * s], [s * a, t, 0]]; p.push(...v[0], ...v[1], ...v[2]); q([s * a, 0, b * s], [s * a, t, 0], [s * a, t + e, 0], [s * a, e, b * s]); q([s * a, t, 0], [s * a, 0, -b * s], [s * a, e, -b * s], [s * a, t + e, 0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat(c, o)); m.position.set(x, y, z); m.castShadow = true; return m;
};
export const lying = (m, x, y, z, axis = 'z') => { m.rotation[axis] = Math.PI / 2; m.position.set(x, y, z); return m; };
export const turn = (m, a) => { m.rotation.y = a; return m; };
// Marks a piece as moving. view/fleet.js draws those apart from the rest, and knows how each kind moves.
export const part = (name, m) => { m.userData.part = name; return m; };
// ---- Fittings: what makes a bare cylinder look like plant ----
const STEEL = '#8b9292', near = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
// A pipe through some points, with rounded corners and a flange at each end.
export const pipe = (p, r, c, ends = true) => [...p.slice(1).map((b, k) => rod(p[k], b, r, c)), ...p.slice(1, -1).map(q => ball(r * 1.12, c, ...q, undefined, 7, 5)), ...(ends ? [[p[0], p[1]], [p.at(-1), p.at(-2)]].map(([a, b]) => { const l = Math.hypot(...a.map((v, k) => v - b[k])); return rod(a, near(a, b, Math.min(.5, .025 / l)), r * 1.55, STEEL); }) : [])];
// A valve with its wheel. up: which way the stem points.
export const valve = (x, y, z, s = .05, c = '#c8391f') => { const w = new THREE.Mesh(new THREE.TorusGeometry(s, s * .17, 4, 10), mat(c)); w.rotation.x = Math.PI / 2; w.position.set(x, y + s * 2.3, z); return [box(s * 1.3, s * 1.3, s * 1.3, '#59666a', x, y - s * .65, z), can(s * .2, s * 2.2, STEEL, x, y, z, s * .2, 5), w, rod([x - s, y + s * 2.3, z], [x + s, y + s * 2.3, z], s * .13, c)]; };
export const ladder = (x, y0, y1, z, a = 0, c = '#e0a82e') => { const o = []; for (const s of [-.032, .032]) o.push(rod([s, y0, 0], [s, y1, 0], .007, c)); for (let y = y0 + .05; y < y1; y += .06) o.push(rod([-.032, y, 0], [.032, y, 0], .005, c)); const g = set(o); g.position.set(x, 0, z); g.rotation.y = a; return g; };
// Posts and two rails along a path.
export const fence = (p, t = .11, c = '#e0a82e', gap = .2) => { const o = []; for (let k = 1; k < p.length; k++) { const a = p[k - 1], b = p[k], l = Math.hypot(...a.map((v, j) => v - b[j])), n = Math.max(1, Math.round(l / gap)); for (const f of [.55, 1]) o.push(rod([a[0], a[1] + t * f, a[2]], [b[0], b[1] + t * f, b[2]], .006, c)); for (let j = k > 1 ? 1 : 0; j <= n; j++) { const q = near(a, b, j / n); o.push(rod(q, [q[0], q[1] + t, q[2]], .007, c)); } } return o; };
export const round = (r, y, x = 0, z = 0, a0 = 0, a1 = 6.2832, n = 12) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
// Steps from a to b, w wide, with a rail on the open side.
export const stairs = (a, b, w = .13, c = '#8b9292', rail = '#e0a82e') => { const n = Math.max(2, Math.round((b[1] - a[1]) / .045)), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / l, sz = (b[0] - a[0]) / l, o = []; for (let k = 1; k <= n; k++) { const q = near(a, b, (k - .5) / n), m = box(l / n * 1.05, .012, w, c, q[0], a[1] + (b[1] - a[1]) * k / n - .012, q[2], METAL); m.rotation.y = -Math.atan2(b[2] - a[2], b[0] - a[0]); o.push(m); } for (const s of [-1, 1]) { const A = [a[0] + sx * s * w / 2, a[1], a[2] + sz * s * w / 2], B = [b[0] + sx * s * w / 2, b[1], b[2] + sz * s * w / 2]; o.push(rod(A, B, .011, c), ...(rail ? fence([A, B], .1, rail, .18) : [])); } return o; };
// A spiral stair round a tank.
export const spiral = (r, y0, y1, x, z, a0, turn, c = '#8b9292') => { const n = Math.round((y1 - y0) / .038), o = [], top = []; for (let k = 0; k <= n; k++) { const a = a0 + turn * k / n, y = y0 + (y1 - y0) * k / n, m = box(.085, .01, .05, c, x + Math.cos(a) * (r + .045), y, z + Math.sin(a) * (r + .045), METAL); m.rotation.y = -a; o.push(m); if (k % 2 === 0) top.push([x + Math.cos(a) * (r + .085), y, z + Math.sin(a) * (r + .085)]); } return [o, fence(top, .1, '#e0a82e', .3)]; };
// A square lattice mast from half-width a at y0 to b at y1.
export const lattice = (a, b, y0, y1, n, c, r = .02, o) => {
  const L = [], W = f => a + (b - a) * f, Y = f => y0 + (y1 - y0) * f; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.push(rod([u * a, y0, v * a], [u * b, y1, v * b], r, c, o));
  for (let k = 0; k < n; k++) { const f = k / n, g = (k + 1) / n, s = W(f), q = W(g), y = Y(f), z = Y(g); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const P = (h, i, y) => u ? [u * h, y, i] : [i, y, v * h]; L.push(rod(P(q, -q, z), P(q, q, z), r * .55, c, o), rod(P(s, -s, y), P(q, q, z), r * .42, c, o), rod(P(s, s, y), P(q, -q, z), r * .42, c, o)); } } return L;
};
// A tank lying on its side along x, with round ends, on two saddles.
export const vessel = (r, l, c, x, y, z, o = {}) => { const e = s => { const m = ball(r, c, x + s * l / 2, y, z, undefined, 14, 8); m.scale.x = .5; return m; }, hoop = u => lying(can(r * 1.025, .018, o.band || STEEL), x + u, y, z); return [lying(can(r, l, c, 0, 0, 0, r, 18, true), x, y, z), e(-1), e(1), hoop(-l / 2), hoop(l / 2), ...[-.3, .3].map(f => box(.06, y - .05, r * 1.7, o.foot || '#9d998d', x + f * l, .05, z, STONE)), can(r * .3, .05, STEEL, x + l * .18, y + r * .93, z, r * .3, 9), can(r * .38, .02, STEEL, x + l * .18, y + r * .93 + .05, z, r * .38, 9)]; };
// A tall column with a domed top, platforms with rails, and a ladder. band: a painted ring near the top.
export const column = (x, z, r, t, c, band = STEEL) => [can(r + .03, .06, '#9d998d', x, .03, z, r + .03, 14, false, STONE), can(r, t, c, x, .08, z, r, 18, true), ball(r, c, x, t + .08, z, undefined, 16, 7), can(r + .005, .05, band, x, t * .86, z, r + .005, 18, true), ...[.4, .72].map(f => [can(r + .09, .014, STEEL, x, t * f, z, r + .09, 16, false, METAL), fence(round(r + .085, t * f + .01, x, z, -.6, 4.4, 8), .09, '#e0a82e', 1)]), ladder(x + r + .02, .05, t + .1, z, Math.PI / 2)];

// Heights between the cells of the game's map, and the slightly rougher ones that are drawn.
export function relief(w) {
  const H = w.height, h = (x, y) => { x = clamp(x, 0, N - 1.001); y = clamp(y, 0, N - 1.001); const a = x | 0, b = y | 0, u = x - a, v = y - b; return (H[at(a, b)] * (1 - u) + H[at(a + 1, b)] * u) * (1 - v) + (H[at(a, b + 1)] * (1 - u) + H[at(a + 1, b + 1)] * u) * v; };
  return { h, lift: (x, y) => { const z = h(x, y); return up(z) + (z > 4 ? noise(x * 1.1, y * 1.1, 13) * .07 : 0); }, top: (x, y) => Math.max(0, up(h(x, y))) };
}

// A tile of noise for the shaders. r: broad and soft, g: fine, b and a: the slope of r, for waves and dunes.
export function grainTile() {
  const S = 256, d = new Uint8Array(S * S * 4), a = new Float32Array(S * S);
  const wrap = (x, y, n, s) => { const u = x * n / S, v = y * n / S, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), H = (m, k) => hash(m % n, k % n, s); return (H(i, j) * (1 - p) + H(i + 1, j) * p) * (1 - q) + (H(i, j + 1) * (1 - p) + H(i + 1, j + 1) * p) * q; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x; a[k] = wrap(x, y, 6, 1) * .5 + wrap(x, y, 13, 2) * .28 + wrap(x, y, 29, 3) * .15 + wrap(x, y, 61, 4) * .07; d[k * 4 + 1] = 255 * (wrap(x, y, 64, 5) * .6 + hash(x, y, 6) * .4); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, G = (p, q) => clamp(.5 + (a[p] - a[q]) * 5, 0, 1) * 255; d[k * 4] = clamp((a[k] - .2) / .6, 0, 1) * 255; d[k * 4 + 2] = G(y * S + (x + 1) % S, y * S + (x + S - 1) % S); d[k * 4 + 3] = G((y + 1) % S * S + x, (y + S - 1) % S * S + x); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
export const HASH = 'float hsh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }\n';
// Adds code to one of the library's own materials. at: which piece of its shader to put it after, or 'only:' to put it in place of.
export function extend(m, uniforms, vert, frag) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); for (const [k, list] of [['vertexShader', vert], ['fragmentShader', frag]]) for (const [where, code] of Object.entries(list)) { const only = where.startsWith('only:'), tag = `#include <${only ? where.slice(5) : where}>`; if (!s[k].includes(tag)) throw new Error('No shader part ' + tag); s[k] = s[k].replace(tag, only ? code : tag + '\n' + code); } };
  m.customProgramCacheKey = () => JSON.stringify([vert, frag]); return m;
}
