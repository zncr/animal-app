// Every machine is put together here from soft-edged blocks and tubes. Colour sits in the corners of the shapes, so a machine is one or two draws.
import * as T from '../vendor/three.module.min.js';
import { rng } from './ground.js';

const C = new T.Color(), V = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();
export const PAINT = new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .02 }), STEEL = new T.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .75 }), GLOW = new T.MeshBasicMaterial({ vertexColors: true });
// A box with round edges.
export function rbox(w, h, d, r = .06) {
  r = Math.min(r, w / 2, h / 2, d / 2); const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, S = [w, h, d];
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], q = [], e = []; for (let k = 0; k < 3; k++) { const s = Math.sign(v[k]), inner = S[k] / 2 - r, out = Math.abs(v[k]) > .4; q[k] = s * inner; e[k] = out ? s : 0; } const l = Math.hypot(...e) || 1; p.setXYZ(i, q[0] + e[0] / l * r, q[1] + e[1] / l * r, q[2] + e[2] / l * r); n.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); } return g;
}
export const cyl = (a, b, h, n = 18, open = false) => new T.CylinderGeometry(a, b, h, n, 1, open), ball = (r, n = 14) => new T.SphereGeometry(r, n, Math.ceil(n * .7));
// A drum with a soft rim.
export const drum = (r, h, b = .05, n = 26) => new T.LatheGeometry([[0, 0], [r - b, 0], [r - b * .3, b * .3], [r, b], [r, h - b], [r - b * .3, h - b * .3], [r - b, h], [0, h]].map(([x, y]) => new T.Vector2(x, y)), n);
export class Kit {
  constructor() { this.L = new Map(); }
  add(g, color, { at = [0, 0, 0], rot = [0, 0, 0], size = 1, mat = PAINT, fade = 0 } = {}) {
    g = g.index ? g.toNonIndexed() : g; if (g.type === 'LatheGeometry') g.computeVertexNormals; Q.setFromEuler(E.set(...rot)); M.compose(new T.Vector3(...at), Q, Array.isArray(size) ? new T.Vector3(...size) : new T.Vector3(size, size, size)); g.applyMatrix4(M); const p = g.attributes.position, col = new Float32Array(p.count * 3); C.set(color); g.computeBoundingBox(); const lo = g.boundingBox.min.y, hi = g.boundingBox.max.y;
    for (let i = 0; i < p.count; i++) { const f = 1 - fade * (1 - (p.getY(i) - lo) / Math.max(1e-3, hi - lo)); col[i * 3] = C.r * f; col[i * 3 + 1] = C.g * f; col[i * 3 + 2] = C.b * f; } if (!this.L.has(mat)) this.L.set(mat, []); this.L.get(mat).push([p.array, g.attributes.normal.array, col]); return this;
  }
  // A bar from one place to another.
  bar(a, b, r, color, mat = STEEL, n = 8) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), l = d.length(), g = cyl(r, r, l, n); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return this.add(g, color, { mat }); }
  done(shadow = true) { const G = new T.Group(); for (const [mat, L] of this.L) { const g = new T.BufferGeometry(); ['position', 'normal', 'color'].forEach((k, i) => { const n = L.reduce((a, o) => a + o[i].length, 0), A = new Float32Array(n); let at = 0; for (const o of L) { A.set(o[i], at); at += o[i].length; } g.setAttribute(k, new T.BufferAttribute(A, 3)); }); const m = new T.Mesh(g, mat); m.castShadow = shadow && mat !== GLOW; m.receiveShadow = mat !== GLOW; G.add(m); } return G; }
}
// Each rank has its own paint, so a glance tells how good a machine is.
export const TRIM = ['#d9482b', '#2f9e62', '#2b78d0', '#f09a1a', '#2a2a33'], GOLD = '#ffcf4a', DARK = '#33343c', GREY = '#a9b0b8', PALE = '#efe9dc', WOOD = '#a8713f', CONC = '#c9c4b8';

const pad = (k, w, d, c = CONC) => k.add(rbox(w, .12, d, .04), c, { at: [0, .04, 0] });
// ---- Pump: a beam that nods. Taller and heavier with each rank. ----
export function pump(rank = 1, c = TRIM[rank - 1]) {
  const s = .8 + rank * .055, still = new Kit(), G = new T.Group(); pad(still, .86, 1.8); still.add(rbox(.5, .1, 1.3, .03), DARK, { at: [0, .14, -.12] });
  for (const x of [-.2, .2]) { still.bar([x, .15, -.32], [x * .45, 1.02 * s, -.05], .042, c, PAINT); still.bar([x, .15, .22], [x * .45, 1.02 * s, -.05], .042, c, PAINT); } still.bar([-.15, .55 * s, -.18], [.15, .55 * s, -.18], .025, c, PAINT);
  still.add(rbox(.42, .32, .34, .05), rank > 2 ? c : '#5a5f68', { at: [0, .32, -.72] }).add(cyl(.09, .09, .3, 14), GREY, { at: [.12, .5, -.72], rot: [0, 0, 1.57], mat: STEEL }); if (rank > 3) still.add(rbox(.3, .26, .22, .04), GOLD, { at: [0, .6, -.74] });
  still.add(cyl(.09, .11, .28, 16), DARK, { at: [0, .2, .68], mat: STEEL }).add(cyl(.05, .05, .5, 12), GREY, { at: [0, .4, .68], mat: STEEL }).add(cyl(.12, .12, .05, 16), c, { at: [0, .34, .68] }).add(rbox(.34, .1, .1, .04), c, { at: [0, .28, .68] });
  G.add(still.done()); const beam = new Kit(); beam.add(rbox(.13, .17, 1.42, .05), c, { at: [0, 0, 0] }).add(rbox(.16, .2, .3, .04), DARK, { at: [0, -.02, -.66] }); beam.add(new T.CylinderGeometry(.3, .3, .15, 20, 1, false, -.75, 1.5), c, { at: [0, -.02, .42], rot: [0, 0, 1.57] }).add(rbox(.15, .5, .14, .05), c, { at: [0, -.05, .67] }).add(cyl(.07, .07, .22, 14), GREY, { rot: [0, 0, 1.57], mat: STEEL }); if (rank > 4) beam.add(rbox(.14, .05, 1.2, .02), GOLD, { at: [0, .1, 0] });
  const B = beam.done(); B.position.set(0, 1.06 * s, -.05); G.add(B); const crank = new Kit(); crank.add(cyl(.17, .17, .08, 20), DARK, { at: [.21, 0, 0], rot: [0, 0, 1.57] }).add(rbox(.07, .42, .16, .03), c, { at: [.25, -.12, 0] }).add(cyl(.17, .17, .08, 20), DARK, { at: [-.21, 0, 0], rot: [0, 0, 1.57] }).add(rbox(.07, .42, .16, .03), c, { at: [-.25, -.12, 0] }); const K = crank.done(); K.position.set(0, .56, -.7); G.add(K); const rod = new Kit(); rod.add(cyl(.018, .018, .7, 8), PALE, { mat: STEEL }); const R = rod.done(); R.position.set(0, .8, .68); G.add(R);
  G.userData.move = t => { const a = Math.sin(t * 2.1) * .2; B.rotation.x = a; K.rotation.x = -t * 2.1; R.position.y = .74 - a * .55; }; G.userData.top = 1.45 * s; return G;
}
// ---- The tower that stands over a hole while it is drilled ----
export function tower() {
  const k = new Kit(), h = 3, w = .42, t = .12; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.bar([x * w, 0, z * w], [x * t, h, z * t], .035, '#e0522e', PAINT); for (let n = 0; n < 5; n++) { const f = n / 5, g = (n + 1) / 5, a = w + (t - w) * f, b = w + (t - w) * g; for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { k.bar([p[0] * a, f * h, p[1] * a], [q[0] * b, g * h, q[1] * b], .017, PALE, PAINT, 6); k.bar([p[0] * b, g * h, p[1] * b], [q[0] * b, g * h, q[1] * b], .022, '#e0522e', PAINT, 6); } }
  k.add(rbox(.42, .12, .42, .03), DARK, { at: [0, h, 0] }).add(rbox(1.05, .1, 1.05, .03), WOOD, { at: [0, .06, 0] }); const G = k.done(), m = new Kit(); m.add(rbox(.2, .3, .16, .05), GOLD, { at: [0, 0, 0] }).add(cyl(.03, .03, 1.2, 8), GREY, { at: [0, -.7, 0], mat: STEEL }); const B = m.done(); B.position.y = 2; G.add(B); G.userData.move = (t, on) => { B.position.y = on ? 1.75 + .45 * Math.cos(t * 3) : 1.9; B.rotation.y = on ? t * 9 : 0; }; return G;
}
// ---- Tank ----
export function tank(rank = 1) {
  const c = TRIM[rank - 1], k = new Kit(), h = [.72, .92, 1.12, 1.35, 1.6][rank - 1], r = [.7, .76, .82, .86, .9][rank - 1]; pad(k, 1.9, 1.9); k.add(drum(r, h, .06, 34), rank === 5 ? '#3a3c46' : PALE, { at: [0, .1, 0] }); for (const f of [.12, .88]) k.add(cyl(r + .018, r + .018, .07, 34), c, { at: [0, .1 + h * f, 0] }); if (rank > 2) k.add(cyl(r + .012, r + .012, .12, 34), c, { at: [0, .1 + h * .5, 0] });
  k.add(new T.ConeGeometry(r * .98, .2, 34), c, { at: [0, h + .19, 0] }).add(cyl(.1, .1, .1, 14), DARK, { at: [0, h + .3, 0] }); if (rank === 5) k.add(cyl(r + .03, r + .03, .05, 34), GOLD, { at: [0, .1 + h * .7, 0] }); for (const x of [-.09, .09]) k.bar([r * .72 + x * .7, .1, -r * .72 + x * -.7 - .06], [r * .72 + x * .7, h + .2, -r * .72 + x * -.7 - .06], .016, DARK); for (let y = .2; y < h; y += .13) k.bar([r * .72 - .063, y, -r * .72 + .0], [r * .72 + .063, y, -r * .72 - .12], .012, DARK);
  k.add(rbox(.2, h * .74, .05, .02), DARK, { at: [0, .1 + h * .5, r + .0] }); const G = k.done(), f = new Kit(); f.add(rbox(.13, h * .66, .05, .015), '#ffffff', { at: [0, h * .33, 0], mat: PAINT }); const bar = f.done(false); bar.children[0].material = new T.MeshBasicMaterial({ color: '#1a1412' }); bar.position.set(0, .1 + h * .17, r + .02); G.add(bar); G.userData.fill = (v, clean) => { bar.scale.y = Math.max(.02, v); bar.children[0].material.color.set(v > .97 ? '#e33b22' : clean > .5 ? '#f0a51e' : '#7a4a24'); }; G.userData.top = h + .6; return G;
}
// ---- Cleaner: oil goes in dirty and comes out golden ----
export function cleaner(rank = 1) {
  const c = TRIM[rank - 1], k = new Kit(), n = rank > 3 ? 2 : 1; pad(k, 1.9, 1.9); for (let i = 0; i < n; i++) { const z = n > 1 ? -.02 + i * .56 : .3, r = n > 1 ? .25 : .31; k.add(new T.CapsuleGeometry(r, 1.05, 8, 22), PALE, { at: [0, .55, z], rot: [0, 0, 1.57] }); for (const x of [-.42, .42]) k.add(cyl(r + .02, r + .02, .08, 24), c, { at: [x, .55, z], rot: [0, 0, 1.57] }).add(rbox(.1, .4, r * 1.5, .03), DARK, { at: [x, .28, z] }); }
  const H = .95 + rank * .14; for (const [x, s] of rank > 1 ? [[-.52, 1], [-.12, .78]] : [[-.45, 1]]) { k.add(drum(.17, H * s, .06, 20), rank === 5 ? '#3a3c46' : GREY, { at: [x, .1, -.6], mat: STEEL }); for (const f of [.3, .62, .92]) k.add(cyl(.185, .185, .045, 20), c, { at: [x, .1 + H * s * f, -.6] }); } k.bar([-.45, .1 + H * .8, -.6], [.35, .1 + H * .8, -.6], .035, c, PAINT).bar([.35, .1 + H * .8, -.6], [.35, .7, .2], .035, c, PAINT);
  k.add(rbox(.42, .5, .36, .05), c, { at: [.58, .35, -.6] }).add(rbox(.26, .16, .02, .01), '#ffe9a8', { at: [.58, .42, -.41], mat: GLOW }); const G = k.done(), w = new Kit(); w.add(new T.TorusGeometry(.13, .025, 8, 20), '#e33b22').add(rbox(.24, .03, .03, .01), '#e33b22').add(rbox(.03, .24, .03, .01), '#e33b22'); const wheel = w.done(); wheel.position.set(0, .55, n > 1 ? .85 : .66); G.add(wheel); G.userData.move = (t, on) => { wheel.rotation.z = on ? t * 1.6 : 0; }; G.userData.top = 1.6; return G;
}
// ---- Truck stop ----
export function bay(rank = 1) {
  const c = TRIM[rank - 1], k = new Kit(); k.add(rbox(1.92, .1, 1.92, .03), '#6d6f76', { at: [0, .03, 0] }); for (let i = 0; i < 6; i++) k.add(rbox(.16, .012, .1, .005), i % 2 ? DARK : GOLD, { at: [-.75 + i * .3, .085, -.92] }); for (const x of [-.82, .82]) k.add(cyl(.05, .06, 1.25, 12), PALE, { at: [x, .68, .55] }).add(cyl(.09, .1, .2, 12), c, { at: [x, .16, .55] });
  k.add(rbox(1.94, .12, 1.15, .05), c, { at: [0, 1.34, .2] }).add(rbox(1.98, .05, 1.19, .02), PALE, { at: [0, 1.27, .2] }); if (rank > 2) k.add(rbox(1.3, .08, .5, .03), GREY, { at: [0, 1.43, .2], mat: STEEL }); if (rank > 4) k.add(rbox(1.98, .04, 1.21, .015), GOLD, { at: [0, 1.41, .2] });
  k.add(rbox(.34, .62, .26, .05), c, { at: [.5, .4, .62] }).add(rbox(.24, .16, .02, .01), '#fff3c4', { at: [.5, .55, .76], mat: GLOW }).add(cyl(.05, .05, .9, 12), GREY, { at: [-.05, .55, .6], mat: STEEL }).bar([-.05, .98, .6], [-.05, 1.0, -.1], .045, GREY).bar([-.05, 1, -.1], [-.05, .84, -.1], .055, DARK); const G = k.done(); G.userData.top = 1.75; return G;
}
// ---- Truck. Drives along +x. ----
export function truck(rank = 1, c = TRIM[rank - 1]) {
  const k = new Kit(), L = [1, 1.15, 1.3, 1.5, 1.7][rank - 1], y = .3; k.add(rbox(L + .75, .1, .3, .03), DARK, { at: [0, y, 0] }); const x = L / 2 + .12; k.add(rbox(.42, .5, .54, .09), c, { at: [x + .02, y + .3, 0] }).add(rbox(.24, .24, .5, .07), c, { at: [x + .28, y + .15, 0] }).add(rbox(.03, .2, .42, .02), '#bfe6f2', { at: [x + .225, y + .4, 0], mat: GLOW }).add(rbox(.2, .17, .56, .02), '#8fc4d6', { at: [x + .03, y + .4, 0], mat: GLOW }).add(rbox(.05, .07, .5, .02), GREY, { at: [x + .41, y + .03, 0], mat: STEEL }); for (const z of [-.17, .17]) k.add(ball(.045, 10), '#fff3c4', { at: [x + .4, y + .16, z], mat: GLOW });
  k.add(cyl(.03, .03, .5, 10), GREY, { at: [x - .23, y + .5, .2], mat: STEEL }).add(new T.CapsuleGeometry(.26, L - .42, 8, 22), rank === 5 ? '#3a3c46' : PALE, { at: [-.22, y + .32, 0], rot: [0, 0, 1.57] }); for (const f of [-.32, 0, .32]) k.add(cyl(.27, .27, .05, 22), c, { at: [-.22 + f * L * .8, y + .32, 0], rot: [0, 0, 1.57] }); k.add(cyl(.08, .08, .07, 14), DARK, { at: [-.22, y + .6, 0] }); const G = k.done(), W = []; for (const wx of [x + .15, -L / 2 + .02, -L / 2 - .26, ...(rank > 2 ? [x - .42] : [])]) for (const z of [-.22, .22]) { const w = new Kit(); w.add(cyl(.15, .15, .11, 18), '#24242a', { rot: [1.57, 0, 0] }).add(cyl(.075, .075, .125, 12), GREY, { rot: [1.57, 0, 0], mat: STEEL }).add(rbox(.02, .13, .13, .005), DARK, {}); const m = w.done(); m.position.set(wx, .16, z); G.add(m); W.push(m); } G.userData.roll = d => W.forEach(w => w.rotation.z -= d / .15); G.userData.len = L; return G;
}
// ---- Yard pipe: arms go to each neighbour it joins. mask: 1 east, 2 west, 4 back, 8 front. ----
export const PIPE_Y = .24, pipeColor = ['#b9622f', '#7f93a3', '#3f86c9', '#e2a52b'];
export function pipeTile(mask, rank) { const k = new Kit(), c = pipeColor[rank - 1], r = .095 + rank * .017, y = PIPE_Y; k.add(ball(r * 1.25, 14), c, { at: [0, y, 0] }).add(rbox(.2, .2, .2, .04), CONC, { at: [0, .08, 0] }); for (const [b, x, z] of [[1, 1, 0], [2, -1, 0], [4, 0, -1], [8, 0, 1]]) if (mask & b) k.add(cyl(r, r, .5, 16, true), c, { at: [x * .25, y, z * .25], rot: x ? [0, 0, 1.57] : [1.57, 0, 0] }).add(cyl(r * 1.35, r * 1.35, .06, 16), c, { at: [x * .47, y, z * .47], rot: x ? [0, 0, 1.57] : [1.57, 0, 0], fade: .25 }); return k.done(); }

// ---- Nature ----
export function tree(kind, r) {
  const k = new Kit(), s = r.in(.8, 1.15); if (kind === 'desert') { const c = r.pick(['#5d9a4c', '#4f8b48']); k.add(new T.CapsuleGeometry(.11, .55, 6, 12), c, { at: [0, .38, 0], fade: .3 }); if (r() < .75) k.add(new T.CapsuleGeometry(.07, .2, 6, 10), c, { at: [.22, .5, 0] }).add(new T.CapsuleGeometry(.065, .12, 6, 10), c, { at: [.13, .4, 0], rot: [0, 0, 1.3] }); if (r() < .5) k.add(ball(.05), '#ea5f7d', { at: [0, .78, 0] }); }
  else if (kind === 'snow' || kind === 'forest' || r() < .3) { const c = kind === 'snow' ? '#3f7f6a' : r.pick(['#2f7d46', '#3a8a48', '#296f49']); k.add(cyl(.06, .085, .3, 10), '#7a5233', { at: [0, .12, 0] }); for (let n = 0; n < 3; n++) { k.add(new T.ConeGeometry(.4 - n * .1, .5, 12), c, { at: [0, .45 + n * .27, 0], fade: .4 }); if (kind === 'snow') k.add(new T.ConeGeometry(.27 - n * .075, .3, 12), '#f6fbff', { at: [0, .565 + n * .27, 0] }); } }
  else { const c = r.pick(['#69a93c', '#7db843', '#5a9b3c', '#d9a531']); k.add(cyl(.055, .085, .45, 10), '#7a5233', { at: [0, .2, 0] }); for (const [x, y, z, q] of [[0, .66, 0, .34], [.2, .55, .08, .23], [-.19, .57, .06, .24], [.02, .58, -.2, .24], [.03, .88, .02, .22]]) k.add(new T.IcosahedronGeometry(q, 2), c, { at: [x, y, z], fade: .35 }); }
  const G = k.done(); G.scale.setScalar(s); G.rotation.y = r.in(0, 6); return G;
}
export function boulder(r, c = '#9b9489') { const k = new Kit(); for (const [x, z, s] of [[0, 0, .36], [.27, .13, .2], [-.2, .2, .15]]) { const g = new T.IcosahedronGeometry(s, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const f = 1 + .22 * Math.sin(V.x * 13 + V.y * 9 + V.z * 17); p.setXYZ(i, V.x * f, V.y * f * .8, V.z * f); } g.computeVertexNormals(); k.add(g, c, { at: [x, s * .4, z], fade: .3 }); } const G = k.done(); G.rotation.y = r.in(0, 6); return G; }
// A small tank boat, for lands out at sea. Moves along +x like the truck.
export function boat(c = TRIM[0]) {
  const k = new Kit(); k.add(rbox(2.1, .34, .74, .12), c, { at: [-.1, .08, 0] }).add(rbox(.62, .3, .5, .12), c, { at: [1.02, .11, 0], rot: [0, Math.PI / 4, 0] }).add(rbox(2, .05, .66, .02), '#e8dcc4', { at: [-.1, .27, 0] });
  k.add(rbox(.5, .46, .5, .06), PALE, { at: [-.82, .52, 0] }).add(rbox(.02, .16, .4, .01), '#8fc4d6', { at: [-.56, .6, 0], mat: GLOW }).add(rbox(.58, .06, .58, .02), c, { at: [-.82, .78, 0] }).bar([-.95, .78, 0], [-.95, 1.2, 0], .025, DARK);
  k.add(cyl(.22, .22, 1.05, 18), PALE, { at: [.2, .5, 0], rot: [0, 0, Math.PI / 2] }); for (const x of [-.2, .6]) k.add(cyl(.235, .235, .07, 18), GREY, { at: [x, .5, 0], rot: [0, 0, Math.PI / 2], mat: STEEL }); const G = k.done(); G.userData.roll = () => {}; return G;
}
export function fence(len) { const k = new Kit(); for (let x = 0; x <= len + .01; x += 1) k.add(rbox(.07, .42, .07, .02), WOOD, { at: [x, .2, 0] }); for (const y of [.18, .32]) k.add(rbox(len, .05, .035, .015), '#bb8450', { at: [len / 2, y, 0] }); return k.done(); }
export function sign() { const k = new Kit(); for (const x of [-.4, .4]) k.add(rbox(.07, .9, .07, .02), WOOD, { at: [x, .42, 0] }); k.add(rbox(1.15, .5, .07, .03), PALE, { at: [0, .78, .03] }).add(rbox(1.2, .07, .08, .02), '#d9482b', { at: [0, 1.04, .03] }); return k.done(); }
export function bit() { const k = new Kit(); k.add(new T.ConeGeometry(.17, .28, 14), '#d5dae0', { at: [0, -.12, 0], rot: [Math.PI, 0, 0], mat: STEEL }).add(cyl(.17, .15, .12, 14), GOLD, { at: [0, .08, 0] }); for (let n = 0; n < 3; n++) { const a = n * 2.094; k.add(ball(.07, 10), '#e9edf0', { at: [Math.cos(a) * .1, -.06, Math.sin(a) * .1], mat: STEEL }); } return k.done(); }
export { rng };
