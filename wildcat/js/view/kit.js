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
// fx says how a surface behaves: 1 has windows, 2 is a lamp lit after dark, 3 always glows, 4 is a footing in the ground.
const mats = {}; export const mat = (c, o = {}) => mats[c + JSON.stringify(o)] ||= (() => { const { fx = 0, ...rest } = o, m = new THREE.MeshStandardMaterial({ color: c, roughness: .8, metalness: .05, ...rest }); m.userData.fx = fx; return m; })();
export const box = (w, t, d, c, x = 0, y = 0, z = 0, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), mat(c, o)); m.position.set(x, y + t / 2, z); m.castShadow = true; return m; };
export const can = (r, t, c, x = 0, y = 0, z = 0, r2 = r, n = 14, open = false) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, t, n, 1, open), mat(c, { roughness: .5, metalness: .25 })); m.position.set(x, y + t / 2, z); m.castShadow = true; return m; };
export const rod = (a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), r < .03 ? 3 : 5, 1, true), mat(c)); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); m.castShadow = true; return m; };
export const set = (...m) => { const o = new THREE.Group(); o.add(...m.flat()); return o; };
export const pad = (s = 1.5) => set(box(s, .9, s, '#a59a86', 0, -.84, 0, { fx: 4 }), box(s + .12, .8, s + .12, '#85796a', 0, -.82, 0, { fx: 4 }));   // goes well into the ground, so that no corner hangs over a slope. fx 4: that part is left out when you look below ground
export const ball = (r, c, x = 0, y = 0, z = 0, o = { roughness: .4 }, a = 14, b = 9) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, a, b), mat(c, o)); m.position.set(x, y, z); return m; };
export const lamp = (x, y, z, c = '#ffe2a0', s = .06, fx = 2) => box(s, s, s, c, x, y - s / 2, z, { fx });
export const roof = (w, t, d, c, x = 0, y = 0, z = 0) => {   // a gable, with its ridge along x
  const a = w / 2, b = d / 2, p = [-a, 0, b, a, 0, b, a, t, 0, -a, 0, b, a, t, 0, -a, t, 0, a, 0, -b, -a, 0, -b, -a, t, 0, a, 0, -b, -a, t, 0, a, t, 0, a, 0, b, a, 0, -b, a, t, 0, -a, 0, -b, -a, 0, b, -a, t, 0];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat(c)); m.position.set(x, y, z); return m;
};
export const lying = (m, x, y, z, axis = 'z') => { m.rotation[axis] = Math.PI / 2; m.position.set(x, y, z); return m; };
export const turn = (m, a) => { m.rotation.y = a; return m; };
// Marks a piece as moving. view/fleet.js draws those apart from the rest, and knows how each kind moves.
export const part = (name, m) => { m.userData.part = name; return m; };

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
