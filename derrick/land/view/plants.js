// Trees, bushes, stones and grass, by the kind of country. Trees stand in woods with clearings, thin out at the edges
// and follow the streams. Those right by you are real shapes made of leafy cards. All the others are small pictures of
// those same shapes, taken once from three heights when the page opens, so a distant wood still looks like a wood.
import * as THREE from '../../vendor/three.module.min.js';
import { N, REGIONS } from '../data.js';
import { at, slopeAt, BIOMES } from '../geology.js';
import { hash, noise, clamp } from '../rng.js';
import { up, col, extend, U, step } from './kit.js';
import { shadeTrees } from './air.js';

const PLOT = 32, G = N * 2, TAU = 6.2832, V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---- One picture of leaves for all: a leafy twig, a needle branch, a tuft of grass, a palm leaf, and a plain corner for bark ----
function leaves() {
  const S = 512, H = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), R = (k, s) => hash(k, s, 91), tone = v => { const n = clamp(v, 0, 1) * 255 | 0; return `rgb(${n},${n},${n})`; };
  for (let k = 0; k < 210; k++) { const a = R(k, 1) * TAU, r = Math.sqrt(R(k, 2)) * 92 * (.8 + .2 * Math.sin(a * 5 + 1)), l = 9 + R(k, 3) * 9; x.save(); x.translate(H / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); x.rotate(a + (R(k, 4) - .5) * 2.2); x.fillStyle = tone(.42 + k / 210 * .42 + R(k, 5) * .2 - Math.sin(a) * .07); x.beginPath(); x.ellipse(0, 0, l, l * .5, 0, 0, TAU); x.fill(); x.restore(); }
  x.lineCap = 'round'; for (let k = 0; k < 170; k++) { const f = k / 170, y = 10 + f * 226, w = (12 + 96 * Math.sin(Math.min(1, f * 1.25) * 1.6) * (1 - .55 * f)) * (.7 + .4 * R(k, 6)), side = k % 2 ? 1 : -1; x.strokeStyle = tone(.58 + R(k, 7) * .42); x.lineWidth = 6 + R(k, 8) * 5; x.beginPath(); x.moveTo(H + H / 2, y); x.quadraticCurveTo(H + H / 2 + side * w * .6, y + 10, H + H / 2 + side * w, y + 26 + R(k, 9) * 8); x.stroke(); }
  for (let k = 0; k < 30; k++) { const b = 88 + R(k, 10) * 80, t = b + (b - H / 2) * 1.6 + (R(k, 11) - .5) * 90, h = 70 + R(k, 12) * 165 * (1 - Math.abs(t - H / 2) / 260), w = 3.4 + R(k, 13) * 3.6, g = x.createLinearGradient(0, S - 2, 0, S - h); g.addColorStop(0, tone(.72)); g.addColorStop(1, tone(.88 + R(k, 14) * .12)); x.fillStyle = g; x.beginPath(); x.moveTo(b - w, S - 2); x.quadraticCurveTo(b - w * .6, S - h * .6, clamp(t, 6, H - 6), S - h); x.quadraticCurveTo(b + w * 1.4, S - h * .55, b + w, S - 2); x.fill(); }
  for (let k = 0; k < 74; k++) { const f = (k >> 1) / 37, y = H + 12 + f * 226, w = 88 * Math.sin(.35 + f * 2.5), side = k % 2 ? 1 : -1; x.strokeStyle = tone(.55 + R(k, 15) * .45); x.lineWidth = 5.5; x.beginPath(); x.moveTo(H * 1.5, y); x.lineTo(H * 1.5 + side * w, Math.min(S - 6, y + 34)); x.stroke(); } x.strokeStyle = tone(.8); x.lineWidth = 6; x.beginPath(); x.moveTo(H * 1.5, H + 4); x.lineTo(H * 1.5, S - 8); x.stroke();
  x.fillStyle = '#fff'; x.fillRect(0, 0, 26, 26); const d = x.getImageData(0, 0, S, S).data, t = new THREE.DataTexture(new Uint8Array(d.buffer), S, S); for (let k = 0; k < d.length; k += 4) if (d[k + 3] < 40) d[k] = d[k + 1] = d[k + 2] = 150;
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const LEAF = [0, 0], NEEDLE = [.5, 0], BLADE = [0, .5], FROND = [.5, .5], PLAIN = .022;

// ---- Shapes. Colours are the true ones; each plant then differs a little. ----
function shape() {
  const p = [], n = [], u = [], c = [], put = (v, m, s, t, k, a) => { p.push(v.x, v.y, v.z); n.push(m.x, m.y, m.z); u.push(s, t); c.push(k.r * a, k.g * a, k.b * a); };
  const o = {
    // A card in the middle of o, spread by the two half sides s and t. Light falls on it as on the round crown it belongs to.
    card(m, s, t, cell, k, nm, a0 = 1, a1 = a0) { const e = cell === LEAF ? .058 : .008, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [m.clone().addScaledVector(s, i).addScaledVector(t, j), cell[0] + e + (i + 1) * (.25 - e), cell[1] + e + (1 - j) * (.25 - e), j > 0 ? a1 : a0]); for (const i of [0, 1, 2, 0, 2, 3]) put(q[i][0], nm, q[i][1], q[i][2], k, q[i][3]); return o; },
    solid(g, k, a = () => 1, flat) { if (flat) g = g.toNonIndexed(), g.computeVertexNormals(); const P = g.attributes.position, M = g.attributes.normal, ix = g.index; for (let q = 0; q < (ix ? ix.count : P.count); q++) { const i = ix ? ix.getX(q) : q, v = V(P.getX(i), P.getY(i), P.getZ(i)); put(v, V(M.getX(i), M.getY(i), M.getZ(i)), PLAIN, PLAIN, k, a(v)); } g.dispose(); return o; },
    stem(a, b, r0, r1, k, sides = 5) { a = V(...a); b = V(...b); const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())); const m = a.add(b).multiplyScalar(.5); g.translate(m.x, m.y, m.z); return o.solid(g, k); },
    // A lump of leaves: many cards round a dark middle, light on top and dark below
    crown(cx, cy, cz, rx, ry, cards, size, k, seed, dark = .5) {
      const mid = V(cx, cy, cz); o.solid(new THREE.IcosahedronGeometry(1).scale(rx * .72, ry * .72, rx * .72).translate(cx, cy, cz), k, v => dark * (.55 + .5 * clamp((v.y - cy) / ry + .5, 0, 1)));
      for (let q = 0; q < cards; q++) { const y = 1 - (q + .5) / cards * 1.9, a = q * 2.39996 + seed, r = Math.sqrt(Math.max(0, 1 - y * y)), d = V(Math.cos(a) * r, y, Math.sin(a) * r), f = (.74 + hash(q, seed, 5) * .24) * (y > .55 ? .84 : 1), m = V(cx + d.x * rx * f, cy + d.y * ry * f, cz + d.z * rx * f), face = d.clone().add(V(hash(q, seed, 6) - .5, hash(q, seed, 7) - .1, hash(q, seed, 8) - .5)).normalize(), s = V(-face.z, 0, face.x).normalize(), t = V(0, 0, 0).crossVectors(face, s).normalize(), z = size * (.8 + hash(q, seed, 9) * .45), roll = hash(q, seed, 10) * TAU, s2 = s.clone().multiplyScalar(Math.cos(roll) * z).addScaledVector(t, Math.sin(roll) * z), t2 = t.clone().multiplyScalar(Math.cos(roll) * z).addScaledVector(s, -Math.sin(roll) * z); o.card(m, s2, t2, LEAF, k, m.clone().sub(mid).normalize().add(V(0, .25, 0)).normalize(), dark + (1.18 - dark) * step(-1, .75, d.y) + (hash(q, seed, 11) - .5) * .16); }
      return o;
    },
    // Branches in rings round a trunk, like the skirts of a fir. snow: how much of each lies white
    skirts(y0, y1, r0, r1, rings, per, k, droop, snow) {
      o.solid(new THREE.ConeGeometry(r0 * .62, (y1 - y0) * .96, 7, 1, true).translate(0, (y0 + y1) / 2, 0), k, v => .3 + .2 * (v.y - y0) / (y1 - y0));
      for (let q = 0; q < rings; q++) { const f = q / (rings - 1 || 1), y = y0 + (y1 - y0) * (f * .93 + .05), r = (r0 + (r1 - r0) * Math.pow(f, .85)) * (.9 + hash(q, 1, 71) * .2), n1 = Math.max(4, Math.round(per * (1 - f * .4))); for (let j = 0; j < n1; j++) { const a = (j + (q % 2) * .5 + hash(q, j, 72) * .4) / n1 * TAU, d = V(Math.cos(a), 0, Math.sin(a)), l = r * (.88 + hash(q, j, 73) * .26), t = V(d.x * l * .5, l * droop * (.5 + f * .55), d.z * l * .5), s = V(-d.z, 0, d.x).multiplyScalar(l * .62), m = V(d.x * l * .5, y - l * droop * (.5 + f * .55) + (y1 - y0) / rings * .5, d.z * l * .5), nm = V(d.x, .75, d.z).normalize(); o.card(m, s, t.multiplyScalar(-1).setY(l * droop * (.5 + f * .55)), NEEDLE, snow && hash(q, j, 74) < snow ? WHITE : k, nm, .98 + f * .22, .5 + f * .3); } } o.solid(new THREE.ConeGeometry(r1 * .62, (y1 - y0) * .2, 5, 1, true).translate(0, y1 + (y1 - y0) * .01, 0), snow ? WHITE : k, () => .95); return o;
    },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; },
  }; return o;
}
const C = Object.fromEntries(Object.entries({ bark: '#6d5440', red: '#a5663f', grey: '#8a7c6c', white: '#ddd8cc', oak: '#6d9140', oak2: '#86a24b', poplar: '#789e47', birch: '#94a24c', fir: '#43734b', spruce: '#4e7862', pine: '#5e864f', palm: '#6f8f3e', cactus: '#6b7f56', bush: '#6f8a42', sage: '#a9a67a', heath: '#8a6a4c', dead: '#9a866e', stone: '#a79f94' }).map(([k, v]) => [k, col(v)])), WHITE = col('#eef4fb');
const rock = (r, x, y, z, sy, seed) => { const g = new THREE.IcosahedronGeometry(r, 1), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const v = V(P.getX(k), P.getY(k), P.getZ(k)), f = .72 + .42 * hash(Math.round(v.x / r * 9), Math.round(v.y / r * 9) * 31 + Math.round(v.z / r * 9), seed); P.setXYZ(k, v.x * f + x, v.y * f * sy + y, v.z * f + z); } return g; };
// size: half the height and width of the picture taken of it. mid: how high its middle is
const KINDS = {
  oak: [.62, .52, () => shape().stem([0, 0, 0], [.02, .42, 0], .06, .04, C.bark).stem([.02, .3, 0], [.2, .55, .05], .03, .015, C.bark).crown(0, .66, 0, .36, .3, 26, .17, C.oak, 1).crown(.27, .55, .1, .23, .2, 13, .15, C.oak, 2).crown(-.25, .57, -.08, .25, .21, 13, .15, C.oak2, 3).crown(.02, .52, -.27, .22, .19, 10, .15, C.oak, 4)],
  ash: [.62, .57, () => shape().stem([0, 0, 0], [0, .5, 0], .05, .03, C.grey).crown(-.03, .78, 0, .28, .28, 20, .15, C.oak2, 5).crown(.13, .56, .12, .24, .21, 13, .14, C.oak2, 6).crown(-.15, .53, -.08, .22, .2, 13, .14, C.oak, 7)],
  poplar: [.68, .64, () => shape().stem([0, 0, 0], [0, .4, 0], .04, .03, C.grey).crown(0, .42, 0, .16, .28, 14, .13, C.poplar, 8).crown(0, .82, 0, .15, .4, 20, .12, C.poplar, 9)],
  birch: [.58, .54, () => shape().stem([0, 0, 0], [.03, .72, 0], .03, .016, C.white).stem([.02, .4, 0], [-.12, .66, .05], .012, .008, C.white).crown(.02, .76, 0, .2, .25, 17, .12, C.birch, 10, .5).crown(-.1, .54, .06, .16, .16, 10, .11, C.birch, 11, .5).crown(.12, .5, -.07, .14, .14, 9, .11, C.birch, 12, .5)],
  fir: [.62, .57, () => shape().stem([0, 0, 0], [0, .25, 0], .035, .03, C.bark).skirts(.1, 1.12, .33, .06, 8, 9, C.fir, .6)],
  spruce: [.72, .68, () => shape().stem([0, 0, 0], [0, .25, 0], .035, .03, C.bark).skirts(.1, 1.34, .27, .04, 10, 8, C.spruce, .8)],
  snowfir: [.62, .57, () => shape().stem([0, 0, 0], [0, .25, 0], .035, .03, C.bark).skirts(.1, 1.1, .29, .05, 8, 8, C.spruce, .6, .52)],
  pine: [.68, .62, () => shape().stem([0, 0, 0], [.05, .8, 0], .045, .026, C.red).stem([.03, .55, 0], [.24, .72, .04], .02, .01, C.red).stem([.03, .62, 0], [-.18, .8, -.05], .02, .01, C.red).crown(.03, 1, 0, .26, .15, 18, .14, C.pine, 13).crown(.27, .78, .05, .19, .1, 11, .12, C.pine, 14).crown(-.21, .86, -.06, .19, .1, 11, .12, C.pine, 15)],
  palm: [.62, .58, () => { const s = shape(), top = V(.13, .84, 0); s.stem([0, 0, 0], [.03, .42, 0], .04, .03, C.grey).stem([.03, .42, 0], [.13, .84, 0], .03, .024, C.grey); for (let k = 0; k < 13; k++) { const a = k * 2.39996, lift = k < 5 ? .55 : k < 9 ? .18 : -.2, d = V(Math.cos(a), 0, Math.sin(a)), s0 = V(-d.z, 0, d.x).multiplyScalar(.15), l = .22, h1 = lift * l, t1 = V(d.x * l, h1, d.z * l), t2 = V(d.x * l * .8, h1 - l * .75, d.z * l * .8), m1 = top.clone().addScaledVector(t1, .5), m2 = top.clone().add(t1).addScaledVector(t2, .5), n = V(d.x * .6, .8, d.z * .6).normalize(); s.card(m1, s0, t1.multiplyScalar(-.5), FROND, C.palm, n, .95, .55).card(m2, s0.clone().multiplyScalar(.8), t2.multiplyScalar(-.5), FROND, C.palm, n, 1.1, .9); } return s; }],
  cactus: [.42, .36, () => shape().stem([0, 0, 0], [0, .66, 0], .055, .05, C.cactus, 9).solid(new THREE.SphereGeometry(.05, 8, 4).translate(0, .66, 0), C.cactus).stem([0, .26, 0], [.17, .3, 0], .032, .034, C.cactus, 7).stem([.17, .28, 0], [.17, .52, 0], .036, .03, C.cactus, 7).stem([0, .36, 0], [-.15, .4, .03], .03, .032, C.cactus, 7).stem([-.15, .38, .03], [-.15, .58, .03], .033, .026, C.cactus, 7)],
  bush: [.3, .13, () => shape().crown(0, .12, 0, .2, .14, 13, .1, C.bush, 16).crown(.16, .08, .06, .12, .1, 7, .08, C.bush, 17)],
  sage: [.28, .1, () => shape().crown(0, .08, 0, .17, .09, 11, .085, C.sage, 18, .55).crown(-.15, .05, .05, .1, .06, 6, .07, C.sage, 19, .55)],
  heath: [.28, .08, () => shape().crown(0, .05, 0, .2, .06, 11, .08, C.heath, 20, .6).crown(.16, .04, -.08, .11, .05, 6, .07, C.heath, 21, .6)],
  dead: [.42, .34, () => shape().stem([0, 0, 0], [.02, .6, 0], .035, .012, C.dead).stem([0, .3, 0], [.2, .56, .04], .014, .005, C.dead, 4).stem([0, .38, 0], [-.16, .64, -.05], .013, .005, C.dead, 4).stem([0, .22, 0], [-.05, .44, .17], .011, .004, C.dead, 4).stem([.1, .43, .02], [.12, .6, .1], .008, .003, C.dead, 3)],
  stone: [.32, .09, () => shape().solid(rock(.2, 0, .04, 0, .75, 3), C.stone, v => clamp(.55 + v.y * 2.4, .4, 1.1), true).solid(rock(.1, .19, .02, .1, .8, 4), C.stone, v => clamp(.55 + v.y * 3, .4, 1), true)],
  slab: [.34, .1, () => shape().solid(rock(.22, 0, .02, 0, .5, 5).scale(1.2, 1, .8), C.stone, v => clamp(.55 + v.y * 3, .4, 1.1), true).solid(rock(.12, -.17, .02, .13, .9, 6), C.stone, v => clamp(.55 + v.y * 3, .4, 1), true).solid(rock(.07, .2, .01, .14, .8, 7), C.stone, () => .85, true)],
}, NAMES = Object.keys(KINDS), CELL = 128, COLS = NAMES.length, ROWS = [10, 38, 72], pick = Object.fromEntries(NAMES.map((k, n) => [k, n]));

// Smooth edges for leaves, without touching how solid the finished picture is
const smooth = { side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const SOFT = 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;';
let kit = null;   // the leaves, the shapes and the pictures of them: made once, used by every game
function makeKit(gl) {
  if (kit) return kit; const map = leaves(), shapes = NAMES.map(k => KINDS[k][2]().done()), target = new THREE.WebGLRenderTarget(COLS * CELL, ROWS.length * CELL, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 }); target.texture.clone = () => target.texture;
  const skin = extend(new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, fog: false, toneMapped: false }), {}, {}, { 'only:colorspace_fragment': 'gl_FragColor=vec4(sqrt(clamp(gl_FragColor.rgb,0.,1.)),1.);' });
  const back = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color() } }, depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position=vec4(position.xy*2.,.5,1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor=vec4(sqrt(c),0.); }', blending: THREE.NoBlending }), plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), back); plane.frustumCulled = false; plane.renderOrder = -1;
  function bake() {
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20), auto = [gl.autoClear, gl.shadowMap.enabled]; gl.autoClear = true; gl.shadowMap.enabled = false; gl.setRenderTarget(target); const m = new THREE.Mesh(shapes[0], skin); scene.add(plane, m); target.scissorTest = true;
    NAMES.forEach((k, n) => { const [half, mid] = KINDS[k], q = shapes[n].attributes.color; back.uniforms.c.value.setRGB(q.getX(q.count - 1) * .7, q.getY(q.count - 1) * .7, q.getZ(q.count - 1) * .7); m.geometry = shapes[n]; cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.updateProjectionMatrix(); ROWS.forEach((e, r) => { const a = e * Math.PI / 180; target.viewport.set(n * CELL, r * CELL, CELL, CELL); target.scissor.set(n * CELL, r * CELL, CELL, CELL); cam.position.set(0, mid + Math.sin(a) * 6, Math.cos(a) * 6); cam.lookAt(0, mid, 0); gl.setRenderTarget(target); gl.render(scene, cam); }); });
    gl.setRenderTarget(null); [gl.autoClear, gl.shadowMap.enabled] = auto; scene.remove(plane, m);
  }
  // How much of each picture the plant fills, across and up, so that no time goes into the empty rest
  const fill = new Float32Array(COLS * 6); shapes.forEach((g, n) => { const P = g.attributes.position, [half, mid] = KINDS[NAMES[n]]; ROWS.forEach((e, r) => { const a = e * Math.PI / 180; let w = 0, h = 0; for (let k = 0; k < P.count; k++) { w = Math.max(w, Math.abs(P.getX(k))); h = Math.max(h, Math.abs((P.getY(k) - mid) * Math.cos(a) - P.getZ(k) * Math.sin(a))); } fill[(n * 3 + r) * 2] = Math.min(1, w / half + .02); fill[(n * 3 + r) * 2 + 1] = Math.min(1, h / half + .02); }); });
  bake(); gl.domElement.addEventListener('webglcontextrestored', () => setTimeout(bake, 50)); return kit = { map, shapes, fill, pictures: target.texture };
}

export function makePlants(scene, world, rel, ways, seed, gl) {
  const { map, shapes, fill, pictures } = makeKit(gl), t = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(0, 0, 0), S = V(0, 0, 0), sh = BIOMES.map((_, k) => world.share[k]), [pl, de, ar, co] = ['plains', 'desert', 'arctic', 'coast'].map(k => BIOMES.indexOf(k)), stone = BIOMES.map(b => col(REGIONS[b].rock));
  const plots = [], plotOf = (x, y) => plots[(y / PLOT | 0) * (N / PLOT) + (x / PLOT | 0)]; for (let y = 0; y < N; y += PLOT) for (let x = 0; x < N; x += PLOT) plots.push({ x, y, l: [] });
  const cellOf = (x, y) => clamp((y + .5) * 2 | 0, 0, G - 1) * G + clamp((x + .5) * 2 | 0, 0, G - 1), T = Math.round(Math.sqrt(ways.px.length / 4)), stream = (x, y) => ways.px[(clamp((y + .5) * T / N | 0, 0, T - 1) * T + clamp((x + .5) * T / N | 0, 0, T - 1)) * 4 + 1] > 90;
  // What grows in one spot. w: how deep in a wood, s: which sort of wood it is, g: a die
  const TREES = [];
  TREES[pl] = (w, s, g) => s > .12 ? g < .62 ? 'poplar' : 'ash' : s < -.2 ? g < .55 ? 'birch' : 'ash' : w < .25 && g > .72 ? 'bush' : g < .6 ? 'oak' : g < .88 ? 'ash' : g < .95 ? 'birch' : 'fir';
  TREES[co] = (w, s, g, z) => z < 12 ? g < .7 ? 'palm' : 'bush' : s > .02 ? g < .55 ? 'fir' : g < .86 ? 'spruce' : 'pine' : s < -.18 ? g < .75 ? 'pine' : 'bush' : g < .5 ? 'oak' : g < .75 ? 'ash' : g < .9 ? 'pine' : 'birch';
  TREES[ar] = (w, s, g) => w < .3 && g > .6 ? 'heath' : s < -.25 ? g < .6 ? 'birch' : 'heath' : g < .68 ? 'snowfir' : g < .93 ? 'spruce' : 'dead';
  TREES[de] = (w, s, g) => s > .22 ? g < .55 ? 'cactus' : 'sage' : g < .84 ? 'sage' : g < .87 ? 'cactus' : g < .92 ? 'dead' : 'slab';
  for (let cy = 1; cy < N - 2; cy++) for (let cx = 1; cx < N - 2; cx++) {
    const i = at(cx, cy), z = world.height[i]; if (z < 3) continue; const slope = slopeAt(world, i), field = ways.field(cx, cy) > 90, r = hash(cx, cy, seed + 5), b = r < sh[pl][i] ? pl : r < sh[pl][i] + sh[de][i] ? de : r < sh[pl][i] + sh[de][i] + sh[ar][i] ? ar : co;   // borders between countries mix
    const wide = noise(cx / 13, cy / 13, 31), fine = noise(cx / 4.2, cy / 4.2, 32), wood = b === de ? 0 : step(.0, .26, wide * .72 + fine * .34 + (b === co ? .1 : b === ar ? .06 : 0)) * step(.42, .2, slope), wetter = !field && (stream(cx + .9, cy) || stream(cx - .9, cy) || stream(cx, cy + .9) || stream(cx, cy - .9)), s = noise(cx / 17, cy / 17, 37), some = b === de ? .1 + step(.0, .6, fine + wide * .5) * 1.7 : b === ar ? .16 : .07 + Math.max(0, fine) * .16;
    let n = field ? 0 : Math.floor(wood * wood * 4.4 + some + (wetter ? 1.1 : 0) + hash(cx, cy, seed + 6)); const rocks = slope > .07 && !field ? Math.floor(hash(cx, cy, seed + 7) + (slope - .07) * 3.2) : hash(cx, cy, seed + 8) < (b === de ? .05 : .012) && !field ? 1 : 0;
    for (let k = 0; k < n + rocks; k++) {
      const R = m => hash(cx * 7 + k, cy * 5 + m, seed + 11), x = cx + ((k % 2 + R(1)) / 2 - .5) * .98, y = cy + (((k >> 1) % 2 + R(2)) / 2 - .5) * .98; if (ways.field(x, y) > 90 || ways.taken[cellOf(x, y)]) continue; const zz = rel.h(x, y); if (zz < 2.5) continue; let kind, g = R(3), v = .5 + R(4) * .32;
      if (k >= n) { kind = g < .5 ? 'stone' : 'slab'; v = .35 + R(4) * R(9) * 1.25; t.copy(stone[b]).multiplyScalar(1.55); const l = (t.r + t.g + t.b) / 3; t.setRGB((t.r * .6 + l * .4) / .38, (t.g * .6 + l * .4) / .35, (t.b * .6 + l * .4) / .3); }
      else {
        kind = wetter && b !== ar ? b === de ? g < .4 ? 'palm' : 'bush' : g < .3 ? 'poplar' : g < .65 ? 'bush' : 'ash' : TREES[b](wood, s, g, zz); const old = noise(x / 6, y / 6, 38), low = kind === 'bush' || kind === 'sage' || kind === 'heath'; v *= low ? 1.05 : wood < .15 ? 1.12 : 1 + old * .25; if (kind === 'slab') v *= 1.2;
        const l = .84 + R(5) * .34 + old * .1, h1 = (R(6) - .5) * .3 + old * .2, fall = b === pl && R(7) < .05 ? .5 : 0; t.setRGB(l * (1 + h1 + fall), l * (1 + h1 * .25), l * (1 - h1 * .8 - fall * .4)); if (b === co) t.g *= 1.05; if (b === ar && kind === 'birch') { t.setRGB(l * 1.45, l * 1.02, l * .6); v *= .75; } if (kind === 'heath' && s > 0) t.setRGB(l * .85, l * 1.1, l * .8); if (kind === 'slab') t.set('#ffc79c');
      }
      plotOf(x, y).l.push({ x, z: y, y: Math.max(up(zz), 0) + .01, v, k: pick[kind], c: [t.r, t.g, t.b], a: R(8) * TAU, tall: .88 + R(10) * .3, at: cellOf(x, y), o: hash(cx * 3 + k, cy, 77) });
    }
  }

  let spot = '-', way = 3; const ahead = V(0, 0, 0);

  // ---- The pictures: one flat card for each plant, always turned to face you, and to face the sun when shadows are drawn ----
  const eye = { value: V(0, -99, 0) }, near = { value: 0 }, half = Float32Array.from(NAMES.flatMap(k => KINDS[k].slice(0, 2))), pic = { uPic: { value: pictures }, uHalf: { value: half }, uFill: { value: fill }, uEye: eye, uNear: near, uTime: U.time };
  const VERT = shadow => ({ common: `attribute vec4 a0,a1; uniform vec2 uHalf[${COLS}],uFill[${COLS * 3}]; uniform vec3 uEye; uniform float uNear,uTime; varying vec3 vPic; varying vec3 vTint; vec3 cR,cU,cF; float cId;`,
    ...(shadow ? {} : { 'only:beginnormal_vertex': `cR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); cU=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); cF=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); vec3 objectNormal=normalize(cR*position.x*.95+cU*position.y*.55+cF*.42+vec3(0.,.42,0.));` }),
    'only:begin_vertex': `${shadow ? 'cR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); cU=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); cF=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);' : ''}
      cId=floor(a1.w); vec2 h=uHalf[int(cId)]; float s=a0.w, flip=fract(a1.w)>.4?-1.:1., close=step(distance(a0.xyz,uEye),uNear); vec3 mid=a0.xyz+vec3(0.,h.y*s,0.); ${shadow ? 'float row=cF.y>.82?2.:cF.y>.4?1.:0.;' : 'vec3 to=normalize(cameraPosition-mid); float row=to.y>.82?2.:to.y>.4?1.:0.;'}
      vec2 at=position.xy*uFill[int(cId*3.+row+.5)]; vPic=vec3((cId+.5+at.x*flip*.5)/${COLS}.,(row+.5+at.y*.5)/3.,s); vTint=a1.rgb; s*=(1.-close)${shadow ? '' : '*step(fract(a0.x*13.7+a0.z*7.3),clamp(1.3-distance(cameraPosition,mid)/230.,.55,1.))'}; vec3 transformed=mid+(cR*(at.x+sin(uTime*1.3+a0.x*1.7+a0.z)*.03*(at.y+1.))+cU*at.y)*h.x*s${shadow ? '-cF*h.x*s*.45' : ''};` });
  const face = new THREE.InstancedBufferGeometry(); face.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); face.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); face.setIndex([0, 1, 2, 0, 2, 3]);
  const skin = extend(new THREE.MeshLambertMaterial(smooth), pic, VERT(false), { common: 'uniform sampler2D uPic; varying vec3 vPic; varying vec3 vTint;', map_fragment: 'vec4 pic=texture2D(uPic,vPic.xy); vec2 pw=fwidth(vPic.xy)*vec2(2048.,384.); float pa=pic.a*(1.+.22*max(0.,log2(max(pw.x,pw.y)))); pa=clamp((pa-.42)/max(fwidth(pa),.12)+.5,0.,1.); if(pa<.12) discard; diffuseColor=vec4(pic.rgb*pic.rgb*vTint,pa);', 'only:normal_fragment_begin': SOFT, 'only:opaque_fragment': 'gl_FragColor=vec4(outgoingLight,diffuseColor.a);' });
  skin.defines = { LEAFY: 1 }; const cast = extend(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), pic, VERT(true), { common: 'uniform sampler2D uPic; varying vec3 vPic; varying vec3 vTint;', map_fragment: 'if(texture2D(uPic,vPic.xy).a<.4) discard;' });
  for (const p of plots) {
    p.l.sort((a, b) => a.o - b.o); let y0 = 1e9, y1 = -1e9; for (const o of p.l) { y0 = Math.min(y0, o.y); y1 = Math.max(y1, o.y); } if (!p.l.length) y0 = y1 = 0; const ball = new THREE.Sphere(V(p.x + PLOT / 2, (y0 + y1) / 2 + .5, p.y + PLOT / 2), Math.hypot(PLOT * .72, (y1 - y0) / 2 + 1));
    // The same plants in five orders: any order, for drawing only some of them, and nearest first for each way you can look, which saves much painting over
    p.geo = []; p.order = way => p.geo[way] ||= (() => { const l = way === 4 ? p.l : [...p.l].sort([(a, b) => a.x - b.x, (a, b) => b.x - a.x, (a, b) => a.z - b.z, (a, b) => b.z - a.z][way]), g = new THREE.InstancedBufferGeometry(), A = new Float32Array(l.length * 4), B = new Float32Array(l.length * 4); g.index = face.index; g.attributes.position = face.attributes.position; g.attributes.normal = face.attributes.normal;
      l.forEach((o, n) => { A.set([o.x, o.y, o.z, o.v], n * 4); B.set([...o.c, o.k + (o.a > 3.14 ? .5 : 0)], n * 4); }); g.setAttribute('a0', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('a1', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = way === 4 ? Math.ceil(l.length * .6) : l.length; g.boundingSphere = ball; return g; })();
    const m = p.mesh = new THREE.Mesh(p.order(3), skin); m.customDepthMaterial = cast; m.castShadow = m.receiveShadow = true; m.visible = p.l.length > 0; m.renderOrder = 1; scene.add(m);
  }
  const TREEISH = k => k < pick.cactus, dim = () => shadeTrees(plots.flatMap(p => p.l.flatMap(o => o.v ? [o.x, o.z, TREEISH(o.k) ? o.v * .42 : o.v * .2] : []))); dim();
  // Leaves out what stands where something has been built since.
  function prune() { let any = false; for (const p of plots) { let hit = false; p.l.forEach(o => { if (o.v && ways.taken[o.at]) { o.v = 0; hit = true; } }); if (hit) { any = true; for (const g of p.geo) g?.dispose(); p.geo = []; p.mesh.geometry = p.order(way); } } if (any) dim(); last = null; spot = '-'; }

  // ---- Those close by, as real shapes, with grass and flowers between them ----
  const sway = { common: 'uniform float uTime;', begin_vertex: 'float bend=max(0.,transformed.y); transformed.xz+=vec2(sin(uTime*1.3+instanceMatrix[3].x*1.7+instanceMatrix[3].z),cos(uTime*1.1+instanceMatrix[3].z*1.3))*.035*bend*bend+vec2(sin(uTime*4.+position.x*19.+instanceMatrix[3].z*3.),0.)*.004*step(.05,uv.x);' };
  const real = extend(new THREE.MeshLambertMaterial({ ...smooth, map, vertexColors: true, alphaTest: .36 }), { uTime: U.time }, sway, { 'only:normal_fragment_begin': SOFT }), dark = extend(new THREE.MeshDepthMaterial({ map, alphaTest: .42, side: THREE.DoubleSide }), { uTime: U.time }, sway, {});
  real.defines = { LEAFY: 1 }; const CAP = 420, TUFTS = 4200, tuft = shape(), bloom = shape(), white = col('#fff'); for (let k = 0; k < 6; k++) { const a = k * 1.05 + .3, d = V(Math.cos(k * 2.4), 0, Math.sin(k * 2.4)).multiplyScalar(.085 * Math.sqrt(k)), z = .8 + hash(k, 2, 3) * .5, s = V(Math.cos(a) * .062 * z, 0, Math.sin(a) * .062 * z); tuft.card(V(d.x, .046 * z, d.z), s, V(d.x * .15, .05 * z, d.z * .15), BLADE, white, V(0, 1, 0), .72, 1.2); } for (let k = 0; k < 9; k++) { const a = k * 2.4, r = .05 + .03 * k * .5, m = V(Math.cos(a) * r, .05 + hash(k, 1, 3) * .035, Math.sin(a) * r); bloom.card(m, V(.012, 0, 0), V(0, .002, .012), [-.0, -.0], white, V(0, 1, 0)); } const flat = bloom.done(); { const u = flat.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, PLAIN, PLAIN); }
  const make = (g, n, casts) => { const m = new THREE.InstancedMesh(g, real, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.frustumCulled = false; m.castShadow = casts; m.customDepthMaterial = dark; m.receiveShadow = true; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  const meshes = shapes.map(g => make(g, CAP, true)), grass = make(tuft.done(), TUFTS, false), flowers = make(flat, 700, false);
  const send = m => { m.visible = m.count > 0; for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); if (m.count) { a.addUpdateRange(0, m.count * w); a.needsUpdate = true; } } };
  let last = null, low = false; const tufts = BIOMES.map(b => ({ plains: ['#8ba048', '#b9ae5c'], desert: ['#d9bd78', '#c2a865'], arctic: ['#b3ad84', '#d0c9a4'], coast: ['#76a04e', '#9ab05c'] })[b].map(col)), petals = ['#f2d24a', '#e9edf4', '#d9684a', '#a98ad0'].map(col);
  function sward(target, dist) {
    const key = dist > 34 || low ? '' : `${Math.round(target.x / 3)},${Math.round(target.z / 3)}`; if (key === spot) return; spot = key; let n = 0, f = 0; const cx = Math.round(target.x / 3) * 3, cz = Math.round(target.z / 3) * 3, R = 13;
    if (key) for (let v = -R * 3.2; v <= R * 3.2; v++) for (let u = -R * 3.2; u <= R * 3.2 && n < TUFTS; u++) {
      const gx = cx * 3.2 + u | 0, gz = cz * 3.2 + v | 0, d = Math.hypot(u, v) / 3.2 / R; if (d > 1 || hash(gx, gz, 51) < d * d) continue; const x = (gx + hash(gx, gz, 52)) / 3.2, y = (gz + hash(gx, gz, 53)) / 3.2; if (x < 1 || y < 1 || x > N - 2 || y > N - 2) continue; const i = at(Math.round(x), Math.round(y)), b = world.biome[i], z = rel.h(x, y), thick = noise(x / 3.5, y / 3.5, 54);
      if (thick < (b === de ? .32 : b === ar ? .3 : -.15) || z < 5 || ways.field(x, y) > 80 || ways.taken[cellOf(x, y)] || slopeAt(world, i) > .3) continue; const s = (.5 + hash(gx, gz, 55) * .55) * (b === de ? .8 : 1);
      M.compose(P.set(x, rel.lift(x, y) - .012, y), Q.setFromEuler(E.set(0, hash(gx, gz, 56) * TAU, 0)), S.set(s, s * (.8 + thick * .5), s)); t.copy(tufts[b][0]).lerp(tufts[b][1], hash(gx, gz, 57)).multiplyScalar(1.5); if (b !== de && b !== ar && f < 700 && hash(gx, gz, 58) < .13 * step(.1, .4, noise(x / 5, y / 5, 59))) { flowers.setMatrixAt(f, M); flowers.setColorAt(f++, petals[Math.floor(clamp(noise(x / 9, y / 9, 60) * 2 + 1 + hash(gx, gz, 61) * 1.6, 0, 3.9))]); } grass.setMatrixAt(n, M); grass.setColorAt(n++, t);
    }
    grass.count = n; flowers.count = f; send(grass); send(flowers);
  }
  // Chooses which plants are near enough to draw in full. Called every frame, but works only when the camera has moved.
  function look(cam, target) {
    cam.getWorldDirection(ahead); const w = low ? 4 : Math.abs(ahead.x) > Math.abs(ahead.z) ? ahead.x > 0 ? 0 : 1 : ahead.z > 0 ? 2 : 3; if (w !== way) { way = w; for (const p of plots) p.mesh.geometry = p.order(w); }
    sward(target, cam.position.distanceTo(target)); const R = low ? 0 : 8.5 * Math.min(2, gl.getPixelRatio()) ** .6; if (last && last.R === R && (!R || last.p.distanceTo(cam.position) < .7)) return false; const had = last?.n || 0; last = { p: cam.position.clone(), R, n: 0 }; const n = meshes.map(() => 0);
    if (R) for (const p of plots) { if (last.p.x < p.x - R || last.p.x > p.x + PLOT + R || last.p.z < p.y - R || last.p.z > p.y + PLOT + R) continue; for (const o of p.l) { if (!o.v || (last.p.x - o.x) ** 2 + (last.p.y - o.y) ** 2 + (last.p.z - o.z) ** 2 > R * R || n[o.k] >= CAP) continue; const m = meshes[o.k]; m.setMatrixAt(n[o.k], M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(0, o.a, 0)), S.set(o.v, o.v * o.tall, o.v))); m.instanceColor.setXYZ(n[o.k]++, ...o.c); last.n++; } }
    eye.value.copy(last.p); near.value = R; meshes.forEach((m, k) => { m.count = n[k]; send(m); }); return last.n + had > 0;
  }
  const quality = v => { low = v; last = null; spot = '-'; way = -1; }, all = [...meshes, grass, flowers, ...plots.map(p => p.mesh)], show = v => { for (const m of all) m.layers.set(v ? 0 : 1); };
  function dispose() { for (const p of plots) for (const g of p.geo) g?.dispose(); for (const m of all) { scene.remove(m); if (!shapes.includes(m.geometry)) m.geometry.dispose(); m.dispose?.(); } for (const m of [skin, cast, real, dark]) m.dispose(); }
  return { look, prune, quality, show, dispose, get count() { return plots.reduce((s, p) => s + p.l.length, 0); } };
}
