// Trees, bushes and stones, by the kind of country. All of one kind are drawn in one call. Those near you are drawn in
// full, those further off as simple shapes, and grass only grows round the spot you are looking at.
import * as THREE from '../../vendor/three.module.min.js';
import { N, REGIONS } from '../data.js';
import { at, slopeAt, BIOMES } from '../geology.js';
import { hash, noise, clamp } from '../rng.js';
import { up, col, extend, U, box, can, rod, set, step } from './kit.js';
import { melt, scrap } from './fleet.js';

const PLOT = 16, G = N * 2, wood = '#5b4632';
const lump = (d, r, x, y, z, sy = 1, c = '#fff') => { const m = new THREE.Mesh(d ? new THREE.IcosahedronGeometry(r) : new THREE.OctahedronGeometry(r), new THREE.MeshBasicMaterial({ color: c })); m.scale.y = sy; m.position.set(x, y, z); return m; };
const cone = (r, t, y, n = 6, c = '#fff') => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, t, n, 1, true), new THREE.MeshBasicMaterial({ color: c })); m.position.y = y + t / 2; return m; };
// White parts take the colour of the single plant. The rest are multiplied by it, so bark is lighter here than it looks.
const bark = '#d8a184', KINDS = {
  fir: () => set(can(.035, .2, bark, 0, 0, 0, .03, 4), cone(.27, .46, .14), cone(.21, .42, .38), cone(.14, .4, .62)),
  snowfir: () => set(can(.035, .2, bark, 0, 0, 0, .03, 4), cone(.24, .46, .12), cone(.2, .4, .34, 6, '#e8f2ff'), cone(.13, .38, .58, 6, '#f4faff')),
  leaf: () => set(can(.045, .34, bark, 0, 0, 0, .03, 4), lump(1, .27, 0, .52, 0, .9), lump(0, .2, .16, .42, .1), lump(0, .19, -.15, .46, -.09)),
  cactus: () => set(can(.05, .62, '#fff', 0, 0, 0, .045, 6), rod([0, .26, 0], [.17, .3, 0], .032, '#fff'), rod([.17, .28, 0], [.17, .5, 0], .032, '#fff'), rod([0, .34, 0], [-.14, .37, .03], .03, '#fff'), rod([-.14, .35, .03], [-.14, .52, .03], .03, '#fff')),
  scrub: () => set(lump(0, .15, 0, .07, 0, .7), lump(0, .1, .13, .05, .06, .7), lump(0, .09, -.1, .05, .09, .8)),
  dead: () => set(can(.035, .55, bark, 0, 0, 0, .015, 4), rod([0, .3, 0], [.18, .52, .04], .012, bark), rod([0, .38, 0], [-.15, .58, -.05], .012, bark), rod([0, .22, 0], [-.05, .42, .16], .01, bark)),
  stone: () => set(lump(1, .2, 0, .04, 0, .7), lump(0, .1, .2, .03, .08, .8)),
}, NAMES = Object.keys(KINDS), FAR = { pointed: () => set(cone(.25, .95, .03, 5)), round: () => set(lump(1, .28, 0, .34, 0, .95)) }, farOf = { fir: 0, snowfir: 0, leaf: 1, scrub: 1, dead: -1, cactus: -1, stone: 1 };

export function makePlants(scene, world, rel, ways, seed) {
  const skin = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), t = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), plots = [], shapes = [...NAMES.map(k => KINDS[k]), FAR.pointed, FAR.round].map(f => { const g = f(), s = melt(g); s.deleteAttribute('fx'); scrap(g); return s; }), pick = Object.fromEntries(NAMES.map((k, n) => [k, n]));
  const sh = BIOMES.map((_, k) => world.share[k]), [pl, de, ar, co] = ['plains', 'desert', 'arctic', 'coast'].map(k => BIOMES.indexOf(k));
  for (let y0 = 0; y0 < N; y0 += PLOT) for (let x0 = 0; x0 < N; x0 += PLOT) {
    const by = NAMES.map(() => ({ m: [], c: [], at: [] })), s0 = seed + x0 * 7 + y0 * 131;
    for (let k = 0; k < 400; k++) {
      const x = x0 + hash(k, 1, s0) * PLOT, y = y0 + hash(k, 2, s0) * PLOT; if (x > N - 1.3 || y > N - 1.3) continue; const z = rel.h(x, y); if (z < 4) continue;
      const i = at(Math.round(x), Math.round(y)), slope = slopeAt(world, i), f = hash(k, 3, s0), g = hash(k, 4, s0), wood1 = noise(x / 9, y / 9, 31) * .7 + noise(x / 3.4, y / 3.4, 32) * .3, r = hash(k, 5, s0), dense = step(-.08, .3, wood1); let kind = null, c, big = 1;
      const b = r < sh[pl][i] ? pl : r < sh[pl][i] + sh[de][i] ? de : r < sh[pl][i] + sh[de][i] + sh[ar][i] ? ar : co;   // borders between countries mix
      if (slope < .3) {
        if (b === pl && f < .1 + dense * .75 && (dense > .1 || f < .03)) { kind = g < .74 ? 'leaf' : g < .9 ? 'fir' : 'scrub'; c = g < .74 ? ['#5d8a3a', '#4b7a35', '#6f8f3c', '#87963e'][k % 4] : g < .9 ? '#33613a' : '#77893f'; }
        else if (b === co && f < .12 + dense * .86) { kind = g < .5 ? 'fir' : g < .9 ? 'leaf' : 'scrub'; c = g < .5 ? ['#2f6240', '#386d45', '#29583c'][k % 3] : ['#4a8040', '#5f8d42'][k % 2]; big = 1.1; }
        else if (b === ar && f < dense * .62) { kind = g < .62 ? 'snowfir' : g < .86 ? 'fir' : 'dead'; c = g < .86 ? ['#3f6353', '#35584b'][k % 2] : '#8b7a68'; big = .95; }
        else if (b === de && f < .1 + dense * .06) { kind = g < .5 ? 'scrub' : g < .8 ? 'cactus' : g < .88 ? 'dead' : 'stone'; c = g < .5 ? ['#8d8a4c', '#a3924f'][k % 2] : g < .8 ? '#5f8048' : g < .88 ? '#a48a6a' : '#c98a62'; }
      }
      if (!kind && slope > .075 && hash(k, 6, s0) < .1 + slope * .5) { kind = 'stone'; t.set(REGIONS[BIOMES[b]].rock).multiplyScalar(1.25); c = t.getStyle(); big = .5 + hash(k, 7, s0) * 1.5; }
      if (!kind || (ways.field(x, y) > 110 && kind !== 'scrub')) continue;
      const v = (.62 + hash(k, 8, s0) * .7) * big, o = by[pick[kind]]; M.compose(P.set(x, up(z) + .01, y), Q.setFromEuler(E.set((hash(k, 9, s0) - .5) * .12, hash(k, 10, s0) * 6.28, 0)), S.set(v, v * (.85 + hash(k, 11, s0) * .4), v)); o.m.push(...M.elements); t.set(c); const l = 1.25 + hash(k, 12, s0) * .5; o.c.push(t.r * l, t.g * l, t.b * l); o.at.push((clamp((y + .5) * 2 | 0, 0, G - 1)) * G + clamp((x + .5) * 2 | 0, 0, G - 1));
    }
    plots.push({ x: x0 + PLOT / 2, z: y0 + PLOT / 2, by: by.map(o => ({ m: new Float32Array(o.m), c: new Float32Array(o.c), at: new Uint32Array(o.at), n: o.at.length })) });
  }
  // Leaves out what stands where something has been built since.
  function prune() { for (const p of plots) for (const o of p.by) { let n = 0; for (let k = 0; k < o.n; k++) if (!ways.taken[o.at[k]]) { if (n !== k) { o.m.copyWithin(n * 16, k * 16, k * 16 + 16); o.c.copyWithin(n * 3, k * 3, k * 3 + 3); o.at[n] = o.at[k]; } n++; } o.n = n; } last = null; }

  const CAP = [1300, 900, 1500, 400, 900, 400, 900, 5000, 5000], meshes = shapes.map((g, k) => { const m = new THREE.InstancedMesh(g, skin, CAP[k]); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP[k] * 3), 3); m.frustumCulled = false; m.castShadow = k < NAMES.length; m.receiveShadow = k < NAMES.length; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; });
  // Grass: three crossed blades in one shape, scattered again whenever you look somewhere else.
  const blades = new THREE.BufferGeometry(); { const p = [], c = []; for (let k = 0; k < 5; k++) { const a = k * 2.5, x = Math.cos(a) * .05 * (k % 3), z = Math.sin(a) * .05 * (k % 3), u = Math.cos(a + 1) * .018, w = Math.sin(a + 1) * .018; p.push(x - u, 0, z - w, x + u, 0, z + w, x + Math.cos(a) * .05, .11 + (k % 2) * .05, z + Math.sin(a) * .05); c.push(.62, .62, .62, .62, .62, .62, 1.2, 1.2, 1.2); } blades.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); blades.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); blades.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => k % 3 === 1 ? 1 : 0), 3)); }
  const TUFTS = 2600, grass = new THREE.InstancedMesh(blades, extend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { uTime: U.time }, { common: 'uniform float uTime;', begin_vertex: 'transformed.x+=sin(uTime*1.7+instanceMatrix[3].x*2.+instanceMatrix[3].z)*.35*position.y;' }, { 'only:normal_fragment_begin': 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;' }), TUFTS); grass.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TUFTS * 3), 3); grass.frustumCulled = false; grass.receiveShadow = true; grass.count = 0; scene.add(grass);
  let spot = '', last = null, low = false; const tufts = [['#7f9a4a', '#a7a758'], ['#b99b57', '#a8894a'], ['#9aa68c', '#c0c4ae'], ['#6f9a52', '#8aa758']].map(l => l.map(col)), place = BIOMES.map(b => ['plains', 'desert', 'arctic', 'coast'].indexOf(b));
  function sward(target, dist) {
    const key = dist > 38 || low ? '' : `${Math.round(target.x / 3)},${Math.round(target.z / 3)}`; if (key === spot) return; spot = key; grass.count = 0; grass.visible = !!key; if (!key) return; let n = 0; const cx = Math.round(target.x / 3) * 3, cz = Math.round(target.z / 3) * 3, R = 17;
    for (let v = -R * 2; v <= R * 2 && n < TUFTS; v++) for (let u = -R * 2; u <= R * 2 && n < TUFTS; u++) { const gx = cx * 2 + u, gz = cz * 2 + v, d = Math.hypot(u, v) / 2 / R; if (d > 1 || hash(gx, gz, 51) < d * d) continue; const x = (gx + hash(gx, gz, 52)) / 2, y = (gz + hash(gx, gz, 53)) / 2; if (x < 1 || y < 1 || x > N - 2 || y > N - 2) continue; const i = at(Math.round(x), Math.round(y)), b = world.biome[i], z = rel.h(x, y); if (z < 6 || ways.field(x, y) > 100 || slopeAt(world, i) > .26 || ways.taken[(clamp((y + .5) * 2 | 0, 0, G - 1)) * G + clamp((x + .5) * 2 | 0, 0, G - 1)]) continue;
      if (noise(x / 4, y / 4, 54) < (b === de ? .25 : sh[ar][i] > .3 ? .3 : -.25)) continue; const s = .75 + hash(gx, gz, 55) * .9; grass.setMatrixAt(n, M.compose(P.set(x, rel.lift(x, y) - .01, y), Q.setFromEuler(E.set(0, hash(gx, gz, 56) * 6.28, 0)), S.set(s, s, s))); t.copy(tufts[place[b]][0]).lerp(tufts[place[b]][1], hash(gx, gz, 57)); grass.setColorAt(n++, t); }
    grass.count = n; grass.instanceMatrix.needsUpdate = grass.instanceColor.needsUpdate = true;
  }
  const fr = new THREE.Frustum(), ball = new THREE.Sphere(), dir = new THREE.Vector3();
  // Chooses what to draw. Called every frame, but works only when the camera has moved enough to matter.
  function look(cam, target, dirty) {
    const dist = cam.position.distanceTo(target); sward(target, dist); cam.getWorldDirection(dir);
    if (last && !dirty && last.p.distanceTo(cam.position) < 1.5 + dist * .02 && last.d.dot(dir) > .992 && last.a === cam.aspect) return false; last = { p: cam.position.clone(), d: dir.clone(), a: cam.aspect };
    cam.updateMatrixWorld(); fr.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const n = meshes.map(() => 0);
    const add = (k, o, count) => { const m = meshes[k], c = Math.min(count, CAP[k] - n[k]); if (c <= 0) return; m.instanceMatrix.array.set(c === o.n && c * 16 === o.m.length ? o.m : o.m.subarray(0, c * 16), n[k] * 16); m.instanceColor.array.set(o.c.subarray(0, c * 3), n[k] * 3); n[k] += c; };
    const seen = []; for (const p of plots) { ball.center.set(p.x, 1, p.z); ball.radius = 19; if (fr.intersectsSphere(ball)) seen.push([Math.hypot(cam.position.x - p.x, cam.position.y * .8, cam.position.z - p.z), p]); } seen.sort((a, b) => a[0] - b[0]);
    const near = low ? 0 : 44, share = d => (low ? .45 : 1) * clamp(1.15 - d / 250, .28, 1); for (const [d, p] of seen) { if (low && d > 170) break; p.by.forEach((o, k) => { if (!o.n) return; if (d < near) add(k, o, o.n); else { const f = farOf[NAMES[k]], c = Math.ceil(o.n * share(d)); if (f >= 0) { if (NAMES[k] === 'scrub' || NAMES[k] === 'stone' ? d < 70 : true) add(NAMES.length + f, o, c); } else if (d < 90) add(k, o, c); } }); }
    meshes.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); if (n[k]) { a.addUpdateRange(0, n[k] * w); a.needsUpdate = true; } } }); return true;
  }
  const quality = v => { low = v; last = null; spot = '-'; }, show = v => { for (const m of [...meshes, grass]) m.layers.set(v ? 0 : 1); };
  function dispose() { for (const m of [...meshes, grass]) { scene.remove(m); m.geometry.dispose(); m.dispose(); } skin.dispose(); grass.material.dispose(); }
  return { look, prune, quality, show, dispose };
}
