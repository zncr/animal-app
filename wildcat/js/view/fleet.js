// Draws every building, rig, truck and ship. Each kind of model is melted into one shape once, then drawn as many
// times as it is needed in a single call. Parts that move are drawn the same way, one call for each kind of part.
import * as THREE from '../../vendor/three.module.min.js';
import { U, HASH, extend, step } from './kit.js';
import { clamp } from '../rng.js';

// Melts a group of meshes into one shape. Colours and what the surface does go into the corners of its triangles.
// even: leave out the darkening near the ground, for things that are not standing on it.
export function melt(group, skip = () => false, even = false) {
  const P = [], M = [], C = [], F = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  (function walk(o) {
    if (o !== group && skip(o)) return;
    if (o.isMesh) {
      const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, vc = g.attributes.color, ix = g.index, c = o.material.color, fx = o.material.userData.fx || 0; m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
      for (let k = 0; k < (ix ? ix.count : p.count); k++) {
        const i = ix ? ix.getX(k) : k; v.fromBufferAttribute(p, i).applyMatrix4(m4); n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); P.push(v.x, v.y, v.z); M.push(n.x, n.y, n.z);
        const a = fx > 1 && fx < 4 || even ? 1 : .74 + .26 * step(-.02, .4, v.y); C.push(c.r * a * (vc ? vc.getX(i) : 1), c.g * a * (vc ? vc.getY(i) : 1), c.b * a * (vc ? vc.getZ(i) : 1));   // darker near the ground, as if other things kept the light out
        F.push(fx === 1 && Math.abs(n.y) > .5 ? 0 : fx, Math.abs(n.x) > .5 ? v.z : v.x, v.y);
      }
    }
    for (const c of o.children) walk(c);
  })(group);
  const g = new THREE.BufferGeometry(); for (const [k, d] of [['position', P], ['normal', M], ['color', C], ['fx', F]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, 3)); g.computeBoundingSphere(); return g;
}
export const scrap = group => group.traverse(o => o.geometry?.dispose());

const VERT = { common: 'attribute vec3 fx; varying vec3 vFx; varying float vPlace;', begin_vertex: 'vFx=fx; vPlace=modelMatrix[3].x*.37+modelMatrix[3].z*.71;\n#ifdef USE_INSTANCING\n vPlace+=instanceMatrix[3].x*.37+instanceMatrix[3].z*.71;\n#endif' };
const FRAG = { common: 'uniform float uNight; uniform float uXray; varying vec3 vFx; varying float vPlace;\n' + HASH,
  emissivemap_fragment: `if(uXray>.3&&vFx.x>3.5&&vFx.z<-.05) discard;
  if(vFx.x>.5&&vFx.x<1.5){ vec2 c=vFx.yz*vec2(8.,6.5), f=fract(c), id=floor(c); float pane=step(.24,f.x)*step(f.x,.8)*step(.3,f.y)*step(f.y,.82), near=clamp(1.7-fwidth(c.y)*2.,0.,1.), on=step(.42,hsh(id+floor(vPlace*9.)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.24,.32),pane*.8*near+.10*(1.-near)); totalEmissiveRadiance+=vec3(1.,.72,.36)*uNight*on*mix(.22,pane*1.5,near); }
  else if(vFx.x>1.5&&vFx.x<2.5) totalEmissiveRadiance+=diffuseColor.rgb*uNight*2.4; else if(vFx.x>2.5&&vFx.x<3.5) totalEmissiveRadiance+=diffuseColor.rgb*1.6;` };
export const paintwork = (o = {}) => extend(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 28, specular: '#2b2b2b', ...o }), { uNight: U.night, uXray: U.xray }, VERT, FRAG);

export function makeFleet(scene) {
  const skin = paintwork(), shapes = new Map(), kinds = new Map(), M = new THREE.Matrix4(), A = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(); let sign = '';
  // Pieces of a model with the same part name must be the same shape, like the blades of five turbines.
  // The melted shapes are kept for good: there are only as many as there are models and company colours.
  function shape(key, make) { let s = shapes.get(key); if (s) return s; const o = make(), parts = []; o.updateMatrixWorld(true); o.traverse(c => { const name = c.userData.part; if (!name) return; const same = parts.find(p => p.name === name); if (same) same.at.push(c.matrixWorld.clone()); else parts.push({ name, geo: melt(c, () => false, true), at: [c.matrixWorld.clone()] }); }); s = { geo: melt(o, c => c.userData.part), parts, puffs: o.userData.puffs || [] }; scrap(o); shapes.set(key, s); return s; }
  const room = (d, geo, n, cast) => { if (!d || d.instanceMatrix.count < n) { if (d) { scene.remove(d); d.dispose(); } d = new THREE.InstancedMesh(geo, skin, Math.ceil(n * 1.5) + 2); d.castShadow = cast; d.receiveShadow = true; d.frustumCulled = false; scene.add(d); } d.count = n; return d; };
  const put = (o, e = 0) => M.compose(P.set(o.x, o.y + e, o.z), Q.setFromEuler(E.set(0, o.r || 0, 0)), S.setScalar(o.s || 1));
  // list: what stands on the map. { key, make, x, y, z, r: turned by, s: size, legs: length of legs under a platform,
  // reach: how far a jetty goes out, on: is it working, speed: of its blades }
  function show(list) {
    const now = list.map(o => `${o.key},${o.x},${o.y},${o.z},${o.r || 0},${o.s || 1}`).join(';'), fresh = now !== sign, by = new Map(); sign = now;
    for (const o of list) { if (!by.has(o.key)) by.set(o.key, []); by.get(o.key).push(o); }
    for (const [key, k] of kinds) if (!by.has(key)) { k.mesh.count = 0; k.mesh.visible = false; for (const d of k.parts) d.visible = false; k.list = []; }
    for (const [key, l] of by) {
      const s = shape(key, l[0].make); let k = kinds.get(key); if (!k) kinds.set(key, k = { mesh: null, parts: [], list: [], shape: s }); k.list = l; if (!fresh) continue;
      if (s.geo.attributes.position.count) { k.mesh = room(k.mesh, s.geo, l.length, true); l.forEach((o, n) => k.mesh.setMatrixAt(n, put(o))); k.mesh.instanceMatrix.needsUpdate = true; k.mesh.visible = true; } s.parts.forEach((p, n) => { k.parts[n] = room(k.parts[n], p.geo, l.length * p.at.length, true); k.parts[n].visible = true; });
    }
    if (fresh) move(0, true); return fresh;
  }
  const still = ['legs', 'reach', 'head'], spin = new Map(); let was = 0;   // how far the blades of each farm have turned, so that a change of wind does not make them jump
  function move(t, all) {
    const dt = clamp(t - was, 0, .2); was = Math.max(t, was);
    for (const [key, k] of kinds) if (k.list.length) k.shape.parts.forEach((p, n) => {
      if (still.includes(p.name) && !all) return; const d = k.parts[n]; if (!d) return;
      k.list.forEach((o, j) => p.at.forEach((at, m) => {
        A.identity(); const w = o.on === false ? 0 : t, f = (o.x * 7.3 + o.z * 3.1) % 6.28;
        if (p.name === 'beam') A.makeRotationZ(Math.sin(w * 2.2 + f) * .3); else if (p.name === 'crank') A.makeRotationZ(-w * 2.2 - f); else if (p.name === 'string') A.makeRotationY(w * 5); else if (p.name === 'block') A.makeTranslation(0, Math.sin(w * .35 + f) * .55, 0); else if (p.name === 'fan') A.makeRotationY(w * 7);
        else if (p.name === 'blade') { const id = key + o.x + ',' + o.z, a = (spin.get(id) || 0) + (m ? 0 : dt * (o.speed ?? .8)); spin.set(id, a % 628.3185); A.makeRotationZ(-a * (1 + m * .06) - m * 1.3 - f); }
        else if (p.name === 'legs') A.makeScale(1, o.legs || 1, 1); else if (p.name === 'reach') A.makeScale(o.reach || 1, 1, 1); else if (p.name === 'head') A.makeTranslation(o.reach || 1, 0, 0);
        d.setMatrixAt(j * p.at.length + m, M.multiplyMatrices(put(o), at).multiply(A));
      })); d.instanceMatrix.needsUpdate = true;
    });
  }
  const forget = () => { spin.clear(); show([]); };
  // One see-through copy, for showing where something would stand.
  const glass = paintwork({ transparent: true, opacity: .62 });
  function ghost(key, make) { const s = shape(key, make), o = new THREE.Group(); o.add(new THREE.Mesh(s.geo, glass)); for (const p of s.parts) for (const at of p.at) { const m = new THREE.Mesh(p.geo, glass); m.applyMatrix4(at); if (p.name !== 'legs') o.add(m); } return o; }
  return { show, move, ghost, shape, forget, skin };
}
