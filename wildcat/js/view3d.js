// The 3D picture: land, water, buildings, pipes, and what is known of the ground below.
// It only reads the game. One unit is one cell (125 m). Hills are drawn 2.2 times too tall, depths to scale.
import * as THREE from '../vendor/three.module.min.js';
import { MapControls } from '../vendor/MapControls.js';
import { N, LINE, CELL, REGIONS, FLUIDS, RIVALS, MAXDEPTH, LAYERS } from './data.js';
import { X, Y, at, inside, RES, BIOMES, payAt, slopeAt } from './geology.js';
import { lineSpan, done, covers, seenTop, bright, SURVEY_SIGMA } from './survey.js';
import { hash, noise, clamp } from './rng.js';
import { seismic, SKY } from './section.js';

const TALL = 2.2, up = m => m / CELL * TALL, down = m => m / CELL;
const col = c => new THREE.Color(c);
const mats = {}; const mat = (c, o = {}) => mats[c + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ color: c, roughness: .8, metalness: .05, ...o });

export function createView(canvas, labels, onPick) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(Math.min(2, devicePixelRatio || 1)); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .5, 1000), ctl = new MapControls(cam, canvas);
  ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.minDistance = 7; ctl.maxDistance = 330; ctl.maxPolarAngle = 1.5; ctl.zoomToCursor = true;
  const hemi = new THREE.HemisphereLight('#dfeefa', '#7d6a50', 1.5), sun = new THREE.DirectionalLight('#fff0d4', 2.7); 
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 1; sun.shadow.camera.far = 420; sun.shadow.bias = -.0012; sun.shadow.normalBias = .05; scene.add(hemi, sun, sun.target);
  const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), drapeMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  let low = false, lit = '', groves = [];
  let g = null, land, paint, water, sides, stuff = new THREE.Group(), below = new THREE.Group(), fixed = new THREE.Group(), ghost = new THREE.Group(), made = new Map(), moving = [], tags = [], xray = 0, dirty = true;
  scene.add(stuff, below, fixed, ghost);

  const h = (x, y) => { x = clamp(x, 0, N - 1.001); y = clamp(y, 0, N - 1.001); const a = x | 0, b = y | 0, u = x - a, v = y - b, H = g.world.height; return (H[at(a, b)] * (1 - u) + H[at(a + 1, b)] * u) * (1 - v) + (H[at(a, b + 1)] * (1 - u) + H[at(a + 1, b + 1)] * u) * v; };
  const ground = i => up(g.world.height[i]), deck = i => Math.max(ground(i), 0);

  // ---- Land ----
  function setGame(game) {
    g = game; for (const o of [stuff, below, fixed, ghost]) o.clear(); made.clear(); moving = []; if (land) { scene.remove(land, water, sides); land.traverse(o => o.geometry?.dispose()); }
    const R = REGIONS[g.region], S = SKY[g.region]; scene.background = col(S[0]); scene.fog = new THREE.Fog(S[0], 230, 640); hemi.color.set(S[1]);
    land = new THREE.Group(); paint = document.createElement('canvas'); paint.width = paint.height = 2048; drapeMat.map?.dispose(); const tex = drapeMat.map = new THREE.CanvasTexture(paint); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; drapeMat.needsUpdate = true;
    // The land is cut into squares. Each is drawn finely when near, and with far fewer triangles when distant.
    for (let y = 0; y < N; y += PIECE) for (let x = 0; x < N; x += PIECE) {
      const L = new THREE.LOD(); [.5, 1, 4].forEach((step, k) => { const geo = piece(x, y, step), m = new THREE.Mesh(geo, landMat), d = new THREE.Mesh(geo, drapeMat); m.receiveShadow = true; m.castShadow = !k; d.renderOrder = 2; m.add(d); L.addLevel(m, 0); }); L.position.set(x + PIECE / 2, 0, y + PIECE / 2); land.add(L);
    }
    ranges();
    water = new THREE.Mesh(new THREE.PlaneGeometry(N - 1, N - 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2d7f97', transparent: true, opacity: .72, roughness: .15, metalness: .2 })); water.position.set((N - 1) / 2, 0, (N - 1) / 2); 
    sides = walls(); scene.add(land, water, sides); plants(); g.world.buyers.forEach((b, k) => fixed.add(town(b, k)));
    const mid = at(N / 2, N / 2); ctl.target.set(N / 2, ground(mid), N / 2); cam.position.set(N / 2 + 30, 62, N / 2 + 92); ctl.update(); dirty = true; lit = '';
  }
  const PIECE = 32, TINT = BIOMES.map(b => [REGIONS[b].low, REGIONS[b].high, REGIONS[b].rock].map(col)), bed = col('#c9b98d'), deep = col('#2f5f6e');
  const lift = (x, y) => { const z = h(x, y); return up(z) + (z > 4 ? noise(x * 1.1, y * 1.1, 13) * .07 : 0); };
  function shade(x, y, out) {
    const z = h(x, y), i = at(Math.min(N - 1, Math.round(x)), Math.min(N - 1, Math.round(y))), n = noise(x / 3, y / 3, 11) * .5 + noise(x / 11, y / 11, 12) * .5; if (z < 2) return out.copy(bed).lerp(deep, clamp(-z / 90, 0, 1));
    const steep = clamp((slopeAt(g.world, i) - .13) * 4.5, 0, .85), S = g.world.share, t = new THREE.Color(); out.setRGB(0, 0, 0); TINT.forEach(([a, b, rock], k) => { const q = S[k][i]; if (q < .01) return; t.copy(a).lerp(b, clamp(z / REGIONS[BIOMES[k]].relief * .8 + n * .35, 0, 1)).lerp(rock, steep); out.r += t.r * q; out.g += t.g * q; out.b += t.b * q; }); if (z < 7 && S[BIOMES.indexOf('coast')][i] > .5) out.lerp(bed, .7); return out;
  }
  // One square of land, with its edges turned down so that no gap shows between fine and coarse neighbours.
  function piece(x0, y0, step) {
    const n = PIECE / step, pos = [], nor = [], cl = [], uv = [], ix = [], t = new THREE.Color(), v = new THREE.Vector3(), W = n + 3;
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) {
      const x = Math.min(N - 1, x0 + clamp(a, 0, n) * step), y = Math.min(N - 1, y0 + clamp(b, 0, n) * step), skirt = a < 0 || b < 0 || a > n || b > n;
      pos.push(x - x0 - PIECE / 2, lift(x, y) - (skirt ? step * .5 + .1 : 0), y - y0 - PIECE / 2); v.set(lift(x - .7, y) - lift(x + .7, y), 1.4, lift(x, y - .7) - lift(x, y + .7)).normalize(); nor.push(v.x, v.y, v.z);
      shade(x, y, t).offsetHSL(0, 0, step > 1 ? 0 : (hash(x * 2, y * 2, 14) - .5) * .035); cl.push(t.r, t.g, t.b); uv.push((x + .5) / N, 1 - (y + .5) / N);
      if (a <= n && b <= n) { const q = (b + 1) * W + a + 1; ix.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); }
    }
    const geo = new THREE.BufferGeometry(); for (const [k, d, c] of [['position', pos, 3], ['normal', nor, 3], ['color', cl, 3], ['uv', uv, 2]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(d, c)); geo.setIndex(ix); return geo;
  }
  const ranges = () => land?.children.forEach(L => [0, low ? 26 : 58, low ? 70 : 125].forEach((d, k) => L.levels[k].distance = d));
  function quality(v) { low = v; gl.setPixelRatio(low ? 1 : Math.min(2, devicePixelRatio || 1)); sun.castShadow = !low; W = 0; ranges(); lit = ''; dirty = true; }
  // The sun follows the view, so that shadows stay sharp near you and cost nothing far away.
  function light() {
    const size = clamp(cam.position.distanceTo(ctl.target) * .75, 24, 90), x = Math.round(ctl.target.x / 6) * 6, z = Math.round(ctl.target.z / 6) * 6, key = `${x},${z},${Math.round(Math.log(size) * 4)}`; if (key === lit) return; lit = key;
    sun.target.position.set(x, 0, z); sun.position.set(x - 100, 124, z - 68); const c = sun.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.updateProjectionMatrix(); dirty = true;
  }
  // The cut faces round the edge of the map. They show earth, not answers.
  function walls() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const x = cv.getContext('2d'); let y = 0, k = 0;
    while (y < 512) { const t = 5 + hash(k, 0, 5) * 22, v = 58 - y / 13 + hash(k, 1, 5) * 13; x.fillStyle = `hsl(${24 + hash(k, 2, 5) * 14} ${22 + hash(k, 3, 5) * 12}% ${v}%)`; x.fillRect(0, y, 64, t + 1); y += t; k++; }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const pos = [], uv = [], ix = [], D = -down(MAXDEPTH) * .62;
    const edge = [...Array(N).keys()], runs = [edge.map(x => [x, 0]).reverse(), edge.map(y => [N - 1, y]).reverse(), edge.map(x => [x, N - 1]), edge.map(y => [0, y])];
    for (const r of runs) r.forEach(([a, b], n) => { const t = up(g.world.height[at(a, b)]), q = pos.length / 3; pos.push(a, t, b, a, D, b); uv.push(n / 95, 1 - (up(400) - t) / 60, n / 95, 0); if (n) ix.push(q - 2, q - 1, q, q, q - 1, q + 1); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 1, side: THREE.DoubleSide }));
  }
  // Trees and rocks, in groves that thin out with distance.
  function plants() {
    groves = []; const cone = new THREE.ConeGeometry(.24, .85, 6).translate(0, .5, 0), stone = new THREE.DodecahedronGeometry(.22), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let y0 = 0; y0 < N; y0 += PIECE) for (let x0 = 0; x0 < N; x0 += PIECE) {
      const T = [], S = [], b = REGIONS[BIOMES[g.world.biome[at(x0 + 16, y0 + 16)]]];
      for (let k = 0; k < 620; k++) {
        const s0 = g.seed + x0 * 7 + y0 * 131, x = x0 + hash(k, 1, s0) * (PIECE - 1.2), y = y0 + hash(k, 2, s0) * (PIECE - 1.2), z = h(x, y), i = at(Math.round(x), Math.round(y)), s = slopeAt(g.world, i), R = REGIONS[BIOMES[g.world.biome[i]]]; if (z < 6) continue;
        const f = hash(k, 3, 1); if (s < .3 && hash(k, 5, 2) < R.trees * 1.5 && noise(x / 8, y / 8, 31) > (R.trees < .1 ? -.2 : -.05)) { const v = .6 + f * .8; T.push(m.compose(new THREE.Vector3(x, up(z), y), q.identity(), new THREE.Vector3(v, v * (.8 + hash(k, 4, 1) * .5), v)).clone()); }
        else if (s > .07 && f < .05) { const v = .5 + f * 24; S.push(m.compose(new THREE.Vector3(x, up(z), y), q.setFromEuler(e.set(k, k * 2, k * 3)), new THREE.Vector3(v, v * .7, v)).clone()); }
      }
      for (const [geo, c, L] of [[cone, b.treeCol, T], [stone, b.rock, S]]) if (L.length) { const o = new THREE.InstancedMesh(geo, mat(c), L.length); L.forEach((v, k) => o.setMatrixAt(k, v)); o.castShadow = true; o.computeBoundingSphere(); fixed.add(o); groves.push({ o, x: x0 + 16, z: y0 + 16, n: L.length }); }
    }
  }
  const thin = () => { for (const v of groves) { const d = Math.hypot(cam.position.x - v.x, cam.position.y, cam.position.z - v.z); v.o.count = Math.ceil(v.n * (d < (low ? 40 : 75) ? 1 : d < 140 ? .5 : low ? 0 : .2)); } };

  // ---- Models, all from simple shapes ----
  const box = (w, t, d, c, x = 0, y = 0, z = 0, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), mat(c, o)); m.position.set(x, y + t / 2, z); m.castShadow = true; return m; };
  const can = (r, t, c, x = 0, y = 0, z = 0, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, t, 14), mat(c, { roughness: .5, metalness: .25 })); m.position.set(x, y + t / 2, z); m.castShadow = true; return m; };
  const rod = (a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 5), mat(c)); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); m.castShadow = true; return m; };
  const set = (...m) => { const o = new THREE.Group(); o.add(...m.flat()); return o; };
  const pad = (s = 1.5) => box(s, .12, s, '#a59a86', 0, -.06, 0);
  const MODELS = {
    derrick(c = '#c8391f') { const L = [], w = .42, t = 2.5; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.push(rod([a * w, 0, b * w], [a * .1, t, b * .1], .035, c)); for (let k = 0; k < 4; k++) { const f = k / 4, s = w - (w - .1) * f, y = t * f + .1, s2 = w - (w - .1) * (f + .25), y2 = t * (f + .25); L.push(rod([-s, y, -s], [s, y, -s], .02, c), rod([-s, y, s], [s, y, s], .02, c), rod([-s, y, -s], [-s, y, s], .02, c), rod([s, y, -s], [s, y, s], .02, c), rod([-s, y, s], [s2, y2, s2], .018, c), rod([s, y, -s], [-s2, y2, -s2], .018, c)); } return set(pad(1.7), L, box(.5, .28, .4, '#e6e2d6', .75, 0, .2), can(.03, 2.2, '#555', 0, .1)); },
    head(c = '#3b4a4c') { return set(pad(1), can(.09, .4, c), box(.34, .07, .07, c, 0, .24), box(.07, .07, .34, c, 0, .34)); },
    jack() { const beam = set(box(1.35, .1, .12, '#c8391f', .05, -.05), box(.16, .42, .16, '#c8391f', .72, -.24)), o = set(pad(1.5), rod([-.05, 0, -.2], [0, .85, 0], .04, '#2f3a3c'), rod([-.05, 0, .2], [0, .85, 0], .04, '#2f3a3c'), box(.4, .3, .3, '#2f3a3c', -.6, 0, 0)); beam.position.y = .88; o.add(beam); o.userData.beam = beam; return o; },
    esp() { return set(pad(1), can(.1, .5, '#2d6f7d'), box(.45, .5, .3, '#dfe4e2', .4)); },
    sep() { const t = can(.24, 1.15, '#dfe4e2'); t.rotation.z = Math.PI / 2; t.position.set(0, .42, 0); const f = new THREE.Mesh(new THREE.ConeGeometry(.12, .4, 7), new THREE.MeshBasicMaterial({ color: '#ff9a2e' })); f.position.set(.75, 1.55, -.55); const o = set(pad(1.9), t, box(.1, .3, .4, '#7c8688', -.4), box(.1, .3, .4, '#7c8688', .4), rod([.75, 0, -.55], [.75, 1.35, -.55], .03, '#7c8688'), f); o.userData.flare = f; return o; },
    office() { return set(pad(1.8), box(1.1, .5, .6, '#f0ede4', 0, 0, -.2), box(1.2, .1, .7, '#c8391f', 0, .5, -.2), rod([.7, 0, .55], [.7, 1.5, .55], .03, '#7c8688'), box(.42, .26, .03, '#c8391f', .5, 1.2, .55)); },
    tank() { return set(pad(1.9), can(.36, .72, '#f0ede4', -.42, 0, -.42), can(.36, .72, '#f0ede4', .42, 0, -.42), can(.36, .72, '#f0ede4', -.42, 0, .42), box(.5, .22, .2, '#c8391f', .45, .05, .45)); },
    pump() { return set(pad(1.7), box(.9, .5, .6, '#2d6f7d'), box(1, .08, .7, '#e6e2d6', 0, .5), can(.16, .5, '#7c8688', .62, 0, .4)); },
    comp() { return set(pad(1.7), box(1.1, .55, .6, '#e0a82e'), can(.07, 1, '#7c8688', -.3, .5), can(.07, 1, '#7c8688', .1, .5)); },
    inject() { return set(pad(1.3), can(.2, .55, '#3f8fc4', -.3), can(.09, .45, '#3b4a4c', .3)); },
    helium() { return set(pad(2.2), can(.22, 2, '#dfe4e2', -.5), can(.18, 1.5, '#dfe4e2', -.05), box(.8, .5, .7, '#a072d6', .55)); },
    lith() { return set(pad(2.6), box(.9, .06, 1.1, '#5fc9bb', -.6, .05), box(.9, .06, 1.1, '#8fe0d4', .45, .05), box(.7, .6, .5, '#e6e2d6', 0, 0, -.95)); },
    geo() { return set(pad(2.4), can(.45, .95, '#e6e2d6', -.55, 0, 0, .3), can(.45, .95, '#e6e2d6', .45, 0, 0, .3), box(1.4, .4, .5, '#46b4a6', 0, 0, .85)); },
    refine() { return set(pad(3), can(.16, 2.3, '#dfe4e2', -.95, 0, -.6), can(.13, 1.7, '#dfe4e2', -.5, 0, -.6), can(.2, 1.3, '#c8391f', 0, 0, -.65), can(.05, 2.7, '#7c8688', .55, 0, -.7), can(.36, .5, '#f0ede4', -.8, 0, .65), can(.36, .5, '#f0ede4', .05, 0, .65), box(.75, .42, .5, '#2d6f7d', .95, 0, .1), rod([-.95, 1.5, -.6], [0, 1.1, -.65], .035, '#7c8688'), rod([0, .8, -.65], [.95, .35, .1], .035, '#7c8688')); },
    mine() { const o = []; for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.25 - k * .27, .15, 5, 22), mat(['#b79a72', '#a3865f', '#8b7050', '#6d573f'][k])); r.rotation.x = Math.PI / 2; r.position.y = .16 - k * .07; o.push(r); } const f = new THREE.Mesh(new THREE.CircleGeometry(.45, 18), mat('#4d3d2d')); f.rotation.x = -Math.PI / 2; f.position.y = .03; return set(o, f, box(.6, .7, .5, '#c8391f', 1.5, 0, -.9), rod([1.4, .7, -.9], [.7, .15, -.3], .05, '#3b4a4c')); },
    platform() { const L = [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8]].map(([a, b]) => rod([a * 1.25, -3, b * 1.25], [a, .9, b], .09, '#e0a82e')); return set(L, box(2.1, .16, 2.1, '#6d7a7c', 0, .9)); },
  };
  function town(b) {
    const o = set(pad(3.4)), add = (...m) => o.add(...m);
    if (b.key === 'rail') { add(box(3, .05, .5, '#6b5a48', 0, .06, .8), box(.7, .4, .36, '#c8391f', -.9, .12, .8), box(.7, .4, .36, '#3b4a4c', 0, .12, .8), box(.7, .4, .36, '#3b4a4c', .9, .12, .8), box(1.8, .7, .8, '#b9a27c', 0, 0, -.6)); }
    else if (b.key === 'refinery') { for (let k = 0; k < 5; k++) add(can(.13 + (k % 2) * .06, 1.1 + (k * 7 % 4) * .4, '#dfe4e2', -1.2 + k * .5, 0, -.7)); add(can(.5, .6, '#f0ede4', -.9, 0, .7), can(.5, .6, '#f0ede4', .4, 0, .7), box(.6, .4, .6, '#c8391f', 1.3, 0, .8)); }
    else if (b.key === 'gasline') { const s = new THREE.Mesh(new THREE.SphereGeometry(.55, 18, 12), mat('#f0ede4', { roughness: .4 })); s.position.set(-.7, .8, 0); s.castShadow = true; add(s, can(.05, .5, '#7c8688', -.7), box(1, .5, .7, '#e0a82e', .8), rod([-.2, .3, .9], [1.5, .3, .9], .1, '#e0a82e')); }
    else if (b.key === 'city') { const n = clamp(Math.round(Math.sqrt(b.people) / 22), 4, 20), H = ['#e6e2d6', '#c98f6a', '#a9b7ba', '#d9c08c']; o.clear(); for (let k = 0; k < n * 2; k++) { const a = k * 2.4, d = .42 * Math.sqrt(k), t = (.3 + hash(k, 1, 3) * .7) * (1 + b.people / 6e4 * Math.max(0, 1 - d / 2)), x = Math.cos(a) * d * 1.5, z = Math.sin(a) * d * 1.5; add(box(.5, t + .4, .5, H[k % 4], x, up(h(X(b.i) + x, Y(b.i) + z)) - deck(b.i) - .4, z)); } }
    else for (let k = 0; k < 9; k++) { const t = .35 + hash(k, 1, 3) * .9; add(box(.5, t, .5, ['#e6e2d6', '#c98f6a', '#a9b7ba', '#d9c08c'][k % 4], (k % 3 - 1) * .95, 0, ((k / 3 | 0) - 1) * .95)); }
    o.position.set(X(b.i), deck(b.i), Y(b.i)); return o;
  }

  // ---- Keeps the scene in step with the game. Only what changed is rebuilt. ----
  const keep = (key, group, make) => { let m = made.get(key); if (!m) { m = make(); m.userData.key = key; group.add(m); made.set(key, m); dirty = true; } m.userData.live = true; return m; };
  function sync(extra = tagsNow.extra || []) {
    tagsNow.extra = extra;
    for (const m of made.values()) m.userData.live = false; moving = [];
    const place = (o, i, s = 1) => { o.position.set(X(i), deck(i), Y(i)); o.scale.setScalar(s); return o; };
    for (const w of g.wells) {
      const own = w.owner === 1, jack = g.nodes.find(n => n.on === w.id), look = w.state === 'drilling' || w.state === 'decide' ? 'derrick' : w.state === 'plugged' || w.state === 'dry' ? 'cap' : jack ? jack.key : 'head', tint = own ? undefined : RIVALS[w.owner - 2].colour;
      const m = keep(`w${w.id}${look}`, stuff, () => { const o = place(look === 'cap' ? set(box(.3, .15, .3, '#6d6557')) : MODELS[look](tint), w.i); if (g.world.height[w.i] < 0) { const p = MODELS.platform(); o.children.forEach(c => c.position.y += 1); o.add(p); } return o; });
      if (m.userData.beam && g.flow?.nodes['w' + w.id]?.oil > 1) moving.push(t => m.userData.beam.rotation.z = Math.sin(t * 2.4 + w.id) * .3);
      if (own && w.depth > 5) keep(`b${w.id}-${Math.round(w.depth / 40)}-${Math.round(w.run / 60)}-${w.found.length}`, below, () => bore(w));
    }
    for (const n of g.nodes) if (!n.on) { const m = keep('n' + n.id, stuff, () => place((MODELS[n.key] || MODELS.sep)(), n.i)); if (m.userData.flare) { const on = g.flow?.nodes['n' + n.id]?.burned > 1; m.userData.flare.visible = on; if (on) moving.push(t => m.userData.flare.scale.set(1 + Math.sin(t * 13) * .12, 1 + Math.sin(t * 9) * .22, 1)); } }
    for (const p of g.pipes) { const f = g.flow?.pipes[p.id], bad = f && f.stop >= 0 && f.cap === 0; keep(`p${p.id}${bad ? 'x' : ''}`, stuff, () => tube(p.path, p.kind, p.size, bad ? f.stop : -1)); }
    for (const s of done(g, 's2d')) keep('s' + s.id, below, () => curtain(s)); for (const s of done(g, 's3d')) for (const k of RES) keep(`h${s.id}-${k}`, below, () => horizon(s, k));
    for (const s of done(g, 'walk')) for (const e of g.world.seeps) if (covers(s, e.i)) keep('seep' + e.i, stuff, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(.75, 20).rotateX(-Math.PI / 2), mat('#17120f', { roughness: .15, metalness: .4 })); m.position.set(X(e.i), ground(e.i) + .22, Y(e.i)); return m; });
    for (const s of g.surveys) if (s.ends > g.day) { const m = keep('v' + s.id, stuff, () => { const o = set(box(.7, .35, .32, '#f0ede4', 0, .1), box(.25, .28, .3, '#c8391f', .42, .1)); return place(o, s.i, 1.6); }); moving.push(t => { const a = t * .5 + s.id, x = clamp(X(s.i) + Math.cos(a) * 7, 1, N - 2), y = clamp(Y(s.i) + Math.sin(a) * 7, 1, N - 2); m.position.set(x, Math.max(0, up(h(x, y))), y); m.rotation.y = -a - Math.PI / 2; }); }
    for (const [k, m] of made) if (!m.userData.live) { m.parent.remove(m); m.traverse(o => o.geometry?.dispose()); made.delete(k); dirty = true; }
    tagsNow();
  }
  function tube(path, kind, size, stop) {
    const pts = path.filter((_, k) => k % 2 === 0 || k === path.length - 1).map(i => new THREE.Vector3(X(i), deck(i) + .16, Y(i))); if (pts.length < 2) pts.push(pts[0].clone().add(new THREE.Vector3(.1, 0, 0)));
    const r = { p3: .06, p6: .085, p12: .12, p24: .17 }[size], m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(4, pts.length * 3), r, 6), mat(FLUIDS[kind].colour, { roughness: .45 })); m.castShadow = true; const o = set(m);
    if (stop >= 0) { const i = path[stop], s = new THREE.Mesh(new THREE.OctahedronGeometry(.45), new THREE.MeshBasicMaterial({ color: '#ff2d1a' })); s.position.set(X(i), deck(i) + 1.3, Y(i)); o.add(s); } return o;
  }
  function bore(w) {
    const x = X(w.i), z = Y(w.i), y0 = ground(w.i), o = new THREE.Group(), line = (a, b, c, r) => { const m = rod(a, b, r, c); m.material = new THREE.MeshBasicMaterial({ color: c }); m.castShadow = false; return m; };
    o.add(line([x, y0, z], [x, y0 - down(w.depth), z], '#f4f4f0', .09)); const a = w.dir * Math.PI / 2, y = y0 - down(w.depth);
    if (w.run > 0) o.add(line([x, y, z], [x + Math.cos(a) * w.run / CELL, y, z + Math.sin(a) * w.run / CELL], '#f4f4f0', .09));
    if (w.comp?.how === 'frac') for (let k = 0; k < w.comp.stages; k++) { const d = (k + .5) / w.comp.stages * w.run / CELL, c = new THREE.Mesh(new THREE.CircleGeometry(.8, 10), new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: .5, side: THREE.DoubleSide })); c.position.set(x + Math.cos(a) * d, y, z + Math.sin(a) * d); c.rotation.y = -a + Math.PI / 2; o.add(c); }
    for (const f of w.found) if (f.pay > 0 && f.fluid !== 'tight') o.add(pool(f, w.i)); return o;
  }
  // The part of a field a well has proved, drawn as a sheet at the top of the oil or gas.
  function pool(f, i0) { return sheet(i => Math.hypot(X(i) - X(i0), Y(i) - Y(i0)) < 9 && payAt(g.world, f.k, i) > 0 && g.world.trapAt[f.k][i] === f.trap, i => -down(g.world.tops[f.k][i]) + .05, () => f.fluid === 'gas' ? '#ffc23d' : '#3fae5a', .8); }
  function horizon(s, k) { return sheet(i => covers(s, i), i => -down(seenTop(g.world, k, i, SURVEY_SIGMA)), i => bright(g.world, k, i) > .42 ? '#fff0a8' : LAYERS[k].rock === 'limestone' ? '#5b9bd0' : '#e8c468', .55); }
  function sheet(on, y, c, opacity) {
    const pos = [], cl = [], ix = [], id = new Map(), t = new THREE.Color(); for (let i = 0; i < N * N; i++) if (on(i)) { id.set(i, pos.length / 3); pos.push(X(i), y(i) + up(0), Y(i)); t.set(c(i)); cl.push(t.r, t.g, t.b); }
    for (const i of id.keys()) if (X(i) < N - 1 && [i + 1, i + N, i + N + 1].every(j => id.has(j))) ix.push(id.get(i), id.get(i + N), id.get(i + 1), id.get(i + 1), id.get(i + N), id.get(i + N + 1));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); geo.setIndex(ix); geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity, side: THREE.DoubleSide, roughness: .6, depthWrite: opacity > .7 }));
  }
  // A seismic line stood on edge under the land it was shot across.
  function curtain(s) {
    const tex = new THREE.CanvasTexture(seismic(g, s)); tex.colorSpace = THREE.SRGBColorSpace; const pos = [], uv = [], ix = [];
    const [from] = lineSpan(s); for (let n = 0; n < LINE; n++) { const i = s.dir === 'x' ? at(from + n, Y(s.i)) : at(X(s.i), from + n), z = g.world.height[i]; pos.push(X(i), up(z), Y(i), X(i), -down(MAXDEPTH - 300), Y(i)); uv.push((n + .5) / LINE, 1, (n + .5) / LINE, 0); if (n) ix.push(2 * n - 2, 2 * n - 1, 2 * n, 2 * n, 2 * n - 1, 2 * n + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  }

  // ---- What the page can ask for ----
  // Leases, scan results and the chosen spot are painted on one image that lies over the land.
  function repaint(draw) { const x = paint.getContext('2d'), s = 2048 / N; x.clearRect(0, 0, 2048, 2048); draw(x, s); drapeMat.map.needsUpdate = true; }
  function showGhost(o) {
    ghost.clear(); if (!o) return;
    if (o.model) { const m = (MODELS[o.model] || MODELS.sep)(); m.position.set(X(o.i), deck(o.i), Y(o.i)); m.traverse(c => { if (c.material) { c.material = c.material.clone(); c.material.transparent = true; c.material.opacity = .65; } }); ghost.add(m); }
    if (o.i != null) { const c = o.bad ? '#ff2d1a' : '#ffffff', p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 6, 6), new THREE.MeshBasicMaterial({ color: c })), r = new THREE.Mesh(new THREE.TorusGeometry(.8, .07, 6, 26).rotateX(Math.PI / 2), p.material); p.position.set(X(o.i), deck(o.i) + 3, Y(o.i)); p.visible = !o.flat; r.position.set(X(o.i), deck(o.i) + .3, Y(o.i)); ghost.add(p, r); }
    if (o.path) ghost.add(tube(o.path, o.kind, o.size, o.stop));
  }
  function under(v) {
    xray = v; const on = v > 0; landMat.transparent = on; landMat.opacity = 1 - .84 * v; landMat.depthWrite = !on; land.traverse(o => { if (o.material === landMat) o.castShadow = !on && o === o.parent.levels?.[0].object; }); sides.visible = !on; below.visible = on; drapeMat.opacity = 1 - .5 * v; water.material.opacity = .72 - .5 * v; landMat.needsUpdate = true; dirty = true;
    if (on && cam.position.y > 30) ctl.target.y = -8; else if (!on && ctl.target.y < 0) ctl.target.y = 0;
  }
  const look = (i, near = 26) => { const d = cam.position.clone().sub(ctl.target).setLength(near), t = new THREE.Vector3(X(i), ground(i), Y(i)); d.y = Math.max(d.y, near * .55); d.setLength(near); ctl.target.copy(t); cam.position.copy(t).add(d); };

  // Names float over places as ordinary page text.
  function tagsNow() {
    const want = [...g.world.buyers.map((b, k) => ({ key: 'b' + k, i: b.i, y: 2.6, text: b.name, cls: 'buyer' })), ...g.wells.filter(w => w.owner === 1 && w.state !== 'plugged').map(w => ({ key: 'w' + w.id, i: w.i, y: 3, text: w.state === 'drilling' ? `${w.name}: ${Math.round(w.depth).toLocaleString('en-GB')} m` : w.state === 'decide' ? `${w.name}: decide` : w.name, cls: w.state === 'decide' ? 'ask' : 'well' })), ...g.wells.filter(w => w.owner > 1).map(w => ({ key: 'w' + w.id, i: w.i, y: 2.8, text: RIVALS[w.owner - 2].name.split(' ')[0] + (w.state === 'dry' ? ': dry' : ''), cls: 'rival' })), ...[...made.keys()].filter(k => k.startsWith('seep')).map(k => ({ key: k, i: +k.slice(4), y: 1, text: 'Oil seep', cls: 'seep' })), ...(tagsNow.extra || []).map(t => ({ key: 'x' + t.i + t.text, y: 2, cls: 'well', ...t }))];
    const old = new Map(tags.map(t => [t.key, t])); tags = want.map(t => { const e = old.get(t.key) || { el: labels.appendChild(document.createElement('span')) }; old.delete(t.key); if (e.text !== t.text) e.el.textContent = t.text; if (e.cls !== t.cls) e.el.className = t.cls; return Object.assign(e, t); }); for (const t of old.values()) t.el.remove();
  }
  const v3 = new THREE.Vector3(); function moveTags(w, hgt) { for (const t of tags) { v3.set(X(t.i), deck(t.i) + t.y, Y(t.i)).project(cam); const far = cam.position.distanceTo(v3.clone().unproject(cam)), hide = v3.z > 1 || (t.cls === 'rival' && far > 75) || (t.cls === 'seep' && far > 110); t.el.hidden = hide; if (!hide) t.el.style.transform = `translate(-50%,-100%) translate(${((v3.x + 1) / 2 * w).toFixed(1)}px,${((1 - v3.y) / 2 * hgt).toFixed(1)}px)`; } }

  // A tap, not a drag, picks the cell under the finger by stepping along the line of sight.
  let press = null; canvas.addEventListener('pointerdown', e => { press = press ? 'many' : { x: e.clientX, y: e.clientY, t: performance.now() }; });
  const release = e => { const p = press; press = null; if (!p || p === 'many' || e.type !== 'pointerup' || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8 || performance.now() - p.t > 600) return; const i = pick(e.clientX, e.clientY); if (i != null) onPick(i); };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  function pick(cx, cy) {
    const b = canvas.getBoundingClientRect(), d = new THREE.Vector3((cx - b.left) / b.width * 2 - 1, 1 - (cy - b.top) / b.height * 2, .5).unproject(cam).sub(cam.position).normalize(), p = cam.position.clone();
    for (let k = 0; k < 4000; k++) { p.addScaledVector(d, .12); const x = Math.round(p.x), y = Math.round(p.z); if (inside(x, y) && p.y <= Math.max(0, up(h(p.x, p.z)))) return at(x, y); if (p.y < -40) return null; } return null;
  }
  let W = 0, H = 0, inset = [0, 0], goal = [0, 0]; function frame(t) {
    const w = canvas.clientWidth, hgt = canvas.clientHeight; if (w !== W || hgt !== H) { W = w; H = hgt; gl.setSize(w, hgt, false); cam.aspect = w / Math.max(1, hgt); cam.updateProjectionMatrix(); }
    if (!g || !w) return; inset = inset.map((v, k) => v + (goal[k] - v) * .2); cam.setViewOffset(w, hgt, inset[0] / 2, inset[1] / 2, w, hgt); ctl.target.x = clamp(ctl.target.x, 0, N); ctl.target.z = clamp(ctl.target.z, 0, N); ctl.update(); light(); thin(); for (const f of moving) f(t / 1000); if (dirty) { gl.shadowMap.needsUpdate = true; dirty = false; }
    gl.render(scene, cam); moveTags(w, hgt);
  }
  // How much of the screen the panel covers, right and bottom, so the view can centre on what is left.
  const cover = (r, b) => { goal = [r, b]; };
  return { cover, quality, setGame, sync, repaint, showGhost, under, look, frame, cam, ctl, pick, get xray() { return xray; } };
}
