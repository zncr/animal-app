// Below ground: seismic curtains, pools of oil and gas, wells with their cracks, and marks that show how deep things are.
// It draws only what scans and wells have shown. Nothing here looks at the hidden parts of the world by itself.
import * as THREE from '../../vendor/three.module.min.js';
import { N, LINE, CELL, MAXDEPTH, LAYERS } from '../data.js';
import { X, Y, at, payAt } from '../geology.js';
import { lineSpan, covers, seenTop, bright, SURVEY_SIGMA } from '../survey.js';
import { hash } from '../rng.js';
import { seismic } from '../section.js';
import { U, up, down, col, rod, set, mat } from './kit.js';
import { melt, scrap } from './fleet.js';

const steelMat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, vertexShader: 'attribute vec3 color,fx; varying vec3 vC,vF; varying float vR; void main(){ vC=color; vF=fx; vec4 p=modelViewMatrix*vec4(position,1.); vR=abs(normalize(normalMatrix*normal).z); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 vC,vF; varying float vR; void main(){ gl_FragColor=vec4(vF.x>.5?vC:vC*(.45+.65*vR),1.); }' });
const crackMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), haloMat = new THREE.MeshBasicMaterial({ color: '#7fd4e6', transparent: true, opacity: .13, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending });
const sheetMat = (opacity, shine) => new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uNow: U.time, uGrain: U.grain, uA: { value: opacity }, uShine: { value: shine } },
  vertexShader: 'attribute vec3 color; attribute float rim; varying vec3 vC,vP,vN; varying float vRim; void main(){ vC=color; vRim=rim; vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 vC,vP,vN; varying float vRim; uniform float uNow,uA,uShine; uniform sampler2D uGrain; void main(){ vec3 V=normalize(cameraPosition-vP), n0=normalize(vN); float f=1.-abs(dot(V,n0)), n=texture2D(uGrain,vP.xz*.06+uNow*.006).r, edge=smoothstep(0.,1.,vRim), lit=.55+.45*abs(dot(n0,normalize(vec3(-.5,.7,-.3))));
    float depth=vP.y*4., line=1.-smoothstep(.0,1.4,abs(fract(depth)-.5)/max(fwidth(depth),1e-4)); vec3 c=vC*(.62+.5*n+.4*f)*lit; c+=vC*uShine*(.3+.9*smoothstep(.55,.8,n)+(1.-edge)*.9)+vec3(.9,1.,1.)*line*(.12+uShine*.12); gl_FragColor=vec4(c,uA*mix(.35+uShine*.6,1.,edge)*(.8+.35*f)); }` });
const poolMat = sheetMat(.92, .5), layerMat = sheetMat(.5, 0), KEEP = [steelMat, crackMat, haloMat, poolMat, layerMat];   // shared, so never thrown away with a shape

export function makeUnder(g, group) {
  const w = g.world, ground = i => up(w.height[i]);
  function sheet(on, y, c, skin) {
    const pos = [], cl = [], ix = [], rim = [], id = new Map(), t = new THREE.Color(), cells = []; for (let i = 0; i < N * N; i++) if (on(i)) { id.set(i, cells.length); cells.push(i); }
    for (const i of cells) { pos.push(X(i), y(i), Y(i)); t.set(c(i)).convertLinearToSRGB(); cl.push(t.r, t.g, t.b); rim.push([i + 1, i - 1, i + N, i - N].every(j => id.has(j)) ? 1 : 0); if (X(i) < N - 1 && [i + 1, i + N, i + N + 1].every(j => id.has(j))) ix.push(id.get(i), id.get(i + N), id.get(i + 1), id.get(i + 1), id.get(i + N), id.get(i + N + 1)); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); geo.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1)); geo.setIndex(ix); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, skin); m.renderOrder = 1; return m;
  }
  // The part of a field a well has proved, drawn as a sheet at the top of the oil or gas.
  const pool = (f, i0) => sheet(i => Math.hypot(X(i) - X(i0), Y(i) - Y(i0)) < 9 && payAt(w, f.k, i) > 0 && w.trapAt[f.k][i] === f.trap, i => -down(w.tops[f.k][i]) + .05, () => f.fluid === 'gas' ? '#ffc23d' : '#35b063', poolMat);
  const horizon = (s, k) => sheet(i => covers(s, i), i => -down(seenTop(w, k, i, SURVEY_SIGMA)), i => bright(w, k, i) > .42 ? '#fff0a8' : LAYERS[k].rock === 'limestone' ? '#5b9bd0' : '#e8c468', layerMat);

  function bore(o) {
    const x = X(o.i), z = Y(o.i), y1 = ground(o.i), y = y1 - down(o.depth), a = o.dir * Math.PI / 2, side = o.run / CELL, all = new THREE.Group(), pipe = [], ends = [[x, y1, z], [x, y, z]]; if (o.run > 0) ends.push([x + Math.cos(a) * side, y, z + Math.sin(a) * side]);
    const steel = (p, q, r, c) => { const m = rod(p, q, r, c); m.geometry.dispose(); m.geometry = new THREE.CylinderGeometry(r, r, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), 8, 1, true); m.castShadow = false; return m; };
    for (let k = 1; k < ends.length; k++) { pipe.push(steel(ends[k - 1], ends[k], .085, '#e9eeec')); const m = steel(ends[k - 1], ends[k], .26, '#fff'); m.material = haloMat; m.renderOrder = 2; all.add(m); }
    pipe.push(steel([x, y1, z], [x, y1 - down(Math.min(o.depth, 260)), z], .15, '#93a5a8')); for (let d = 500; d < o.depth; d += 500) { const km = d % 1000 === 0, m = new THREE.Mesh(new THREE.TorusGeometry(km ? .24 : .15, km ? .04 : .025, 5, 16).rotateX(Math.PI / 2), mat(km ? '#ffd23d' : '#9fd3dc')); m.position.set(x, y1 - down(d), z); pipe.push(m); }
    if (o.state === 'drilling') { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.24), mat('#ff7a3a', { fx: 3 })); m.position.set(...ends[ends.length - 1]); pipe.push(m); }
    const s = set(pipe), body = new THREE.Mesh(melt(s, () => false, true), steelMat); body.renderOrder = 2; scrap(s); all.add(body);
    // Fracked cracks: a jagged star across the well at each stage
    if (o.comp?.how === 'frac') {
      const p = [], c = [], hot = col('#ffe08a'), cool = col('#e0701a'), t = new THREE.Color();
      for (let k = 0; k < o.comp.stages; k++) { const d = (k + .5) / o.comp.stages * side, x0 = x + Math.cos(a) * d, z0 = z + Math.sin(a) * d, P = (e, f) => p.push(x0 - Math.sin(a) * e, y + f, z0 + Math.cos(a) * e); for (let q = 0; q < 11; q++) { const A = q * .571 + hash(k, q, 5) * .5; let u = 0, v = 0, wide = .05; for (let s = 0; s < 3; s++) { const l = .22 + hash(k * 9 + s, q, 6) * .2, B = A + (hash(k * 7 + s, q, 7) - .5) * 1.1, u2 = u + Math.cos(B) * l, v2 = v + Math.sin(B) * l * .85, nx = -Math.sin(B) * wide, ny = Math.cos(B) * wide; P(u + nx, v + ny); P(u - nx, v - ny); P(u2, v2); for (const m of [s, s, s + 1]) { t.copy(hot).lerp(cool, m / 3); c.push(t.r, t.g, t.b); } u = u2; v = v2; wide *= .7; } } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Mesh(geo, crackMat); m.renderOrder = 3; all.add(m);
    }
    for (const f of o.found) if (f.pay > 0 && f.fluid !== 'tight') all.add(pool(f, o.i)); return all;
  }
  // A seismic line stood on edge under the land it was shot across. Strong echoes are solid, quiet rock is see-through.
  function curtain(s) {
    const tex = new THREE.CanvasTexture(seismic(g, s)), pos = [], uv = [], ix = [], [from] = lineSpan(s); for (let n = 0; n < LINE; n++) { const i = s.dir === 'x' ? at(from + n, Y(s.i)) : at(X(s.i), from + n); pos.push(X(i), ground(i), Y(i), X(i), -down(MAXDEPTH - 300), Y(i)); uv.push((n + .5) / LINE, 1, (n + .5) / LINE, 0); if (n) ix.push(2 * n - 2, 2 * n - 1, 2 * n, 2 * n, 2 * n - 1, 2 * n + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { map: { value: tex } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D map; varying vec2 vU; void main(){ vec3 c=texture2D(map,vU).rgb; float v=clamp((c.r-c.b)*1.6+.02,-1.,1.), s=abs(v); vec3 k=mix(vec3(.60,.71,.74),v>0.?vec3(.86,.20,.13):vec3(.10,.30,.72),smoothstep(.04,.62,s)); vec2 e=min(vU,1.-vU)*vec2(${LINE}.,28.); float b=1.-smoothstep(.10,.22,min(e.x,e.y)); gl_FragColor=vec4(mix(k,vec3(.62,.93,.97),b*.9),mix(.42,.97,max(smoothstep(.03,.4,s),b))); }` })); m.userData.own = [tex, m.material]; return m;
  }
  // Square frames one, two and three kilometres down, round the place you look at.
  const HALF = 13, fp = [], corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let d = 0; d <= 3; d++) { const y = -down(d * 1000); if (d) corner.forEach(([a, b], k) => { const [e, f] = corner[(k + 1) % 4]; fp.push(a * HALF, y, b * HALF, e * HALF, y, f * HALF); }); if (d < 3) for (const [a, b] of corner) { fp.push(a * HALF, y, b * HALF, a * HALF, y - down(1000), b * HALF); for (const q of [250, 500, 750]) fp.push(a * HALF, y - down(q), b * HALF, a * (HALF - (q === 500 ? .8 : .4)), y - down(q), b * HALF); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); const frame = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: '#8fc9d4', transparent: true, opacity: .5 })); group.add(frame); let spot = null;
  // Puts the frames under the place looked at. Returns the words to go with them when that has changed.
  function marks(target, cam) {
    const mid = v => Math.max(HALF, Math.min(N - 1 - HALF, Math.round(v / 6) * 6)), x = mid(target.x), z = mid(target.z), i = at(x, z), dx = cam.position.x - x, dz = cam.position.z - z, sx = dx < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1, wide = Math.abs(dx) > Math.abs(dz), key = `${i},${sx},${sz},${wide}`; if (key === spot) return null; spot = key;
    const y = Math.max(0, ground(i)), c = at(x + (wide ? sx : -sx) * HALF, z + (wide ? -sz : sz) * HALF); frame.position.set(x, y, z); return [1, 2, 3].map(d => ({ key: 'km' + d, i: c, y: y - Math.max(0, ground(c)) - down(d * 1000) + .1, text: `${d} km down`, cls: 'seep', deep: true }));
  }
  const drop = o => o.traverse(m => { m.geometry?.dispose(); if (m.userData.own) m.userData.own.forEach(t => t.dispose()); else if (m.material && !KEEP.includes(m.material)) m.material.dispose(); });
  return { bore, curtain, horizon, marks, drop };
}
