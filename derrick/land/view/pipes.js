// All pipelines as one shape, so that they take one call to draw. Bands of light run along them as fast as the flow.
import * as THREE from '../../vendor/three.module.min.js';
import { N, FLUIDS } from '../data.js';
import { X, Y } from '../geology.js';
import { clamp } from '../rng.js';
import { U, col, extend } from './kit.js';

const SLOTS = 256, WIDE = { p3: .06, p6: .085, p12: .12, p24: .17 }, SIDES = 8, UP = .15;
export function makePipes(scene) {
  const beat = new Float32Array(SLOTS * 4), tex = new THREE.DataTexture(beat, SLOTS, 1, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const skin = o => extend(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: '#8d8f92', ...o }), { uBeat: { value: tex }, uHaze: U.haze, uNight: U.night }, { common: 'attribute vec2 run; varying float vRun; varying vec2 vBeat; uniform sampler2D uBeat;', begin_vertex: 'vRun=run.x; vBeat=run.y<0.?vec2(0.):texelFetch(uBeat,ivec2(int(run.y),0),0).xy;' }, { common: 'varying float vRun; varying vec2 vBeat; uniform vec3 uHaze; uniform float uNight;',
    emissivemap_fragment: '{ vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), v=normalize(vViewPosition), m=reflect(-v,normal); float y=dot(m,up), rim=pow(1.-max(dot(v,normal),0.),3.); totalEmissiveRadiance+=uHaze*uHaze*(.10*smoothstep(-.05,.5,y)+.16*smoothstep(.55,.9,y)+.22*rim*step(0.,y))*(1.-uNight*.85); }',   // the sky, mirrored in the steel
    color_fragment: 'float u=fract(vRun*.45-vBeat.x), near=1.-smoothstep(.12,.5,fwidth(vRun)*.45); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45+vec3(.52,.50,.45),smoothstep(.0,.42,u)*smoothstep(.55,.44,u)*vBeat.y*near);' });
  const solid = skin({}), glass = skin({ transparent: true, opacity: .75 }); let mesh = null, sign = '', slots = [];
  // Adds one pipe to the lists. top: height of the ground or the sea at a point.
  function add(o, path, kind, size, top, slot) {
    let p = path.filter((_, k) => k % 2 === 0 || k === path.length - 1).map(i => [X(i), Y(i)]); if (p.length < 2) p.push([p[0][0] + .1, p[0][1]]); for (let go = 0; go < 2 && p.length > 2; go++) { const q = [p[0]]; for (let k = 0; k < p.length - 1; k++) { const [a, b] = p[k], [c, d] = p[k + 1]; if (k) q.push([a * .75 + c * .25, b * .75 + d * .25]); if (k < p.length - 2) q.push([a * .25 + c * .75, b * .25 + d * .75]); } q.push(p[p.length - 1]); p = q; }
    const r = WIDE[size] || .1, own = col(FLUIDS[kind]?.colour || '#7c8688'), c = col('#aeb4b8').lerp(own, .42), ring = own.clone().lerp(col('#ffffff'), kind === 'oil' ? .22 : .08), leg = col('#7b8084'), foot = col('#b5aea0'), y = p.map(q => top(...q) + UP + r); let far = 0, since = 1, last = 0; const vert = (x, y, z, nx, ny, nz, c, d, s) => { o.p.push(x, y, z); o.n.push(nx, ny, nz); o.c.push(c.r, c.g, c.b); o.r.push(d, s); };
    // An upright block, turned to lie across the pipe: middle, half sizes across, up and along
    const block = (x, y, z, sx, sz, a, h, b, c) => { for (const [nu, nv, nw] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) { const q = o.p.length / 3; for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const u = (nu || (nv ? e : nw * e)) * a, v = nv ? h : f * h, w = (nw || (nv ? -f : -nu * e)) * b; vert(x + sx * u - sz * w, y + v, z + sz * u + sx * w, sx * nu - sz * nw, nv, sz * nu + sx * nw, c, 0, -1); } o.i.push(q, q + 1, q + 2, q, q + 2, q + 3); } };
    // A collar where two lengths are bolted together
    const collar = (x, y, z, sx, sz) => { const R = r * 1.3, b = .022 + r * .16, q = o.p.length / 3; for (let s = 0; s <= SIDES; s++) { const t = s / SIDES * 6.2832, u = Math.cos(t), v = Math.sin(t); for (const [g, w, nu, nw] of [[r, -b, 0, -1], [R, -b, 0, -1], [R, -b, 1, 0], [R, b, 1, 0], [R, b, 0, 1], [r, b, 0, 1]]) vert(x + sx * u * g - sz * w, y + v * g, z + sz * u * g + sx * w, sx * u * nu - sz * nw, v * nu, sz * u * nu + sx * nw, ring, 0, -1); if (s < SIDES) for (const k of [0, 2, 4]) { const a = q + s * 6 + k; o.i.push(a, a + 6, a + 1, a + 1, a + 6, a + 7); } } };
    for (let k = 0; k < p.length; k++) {
      const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = -(b[1] - a[1]) / l, sz = (b[0] - a[0]) / l, d = k ? Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]) : 0, base = o.p.length / 3; far += d; since += d;
      for (let s = 0; s <= SIDES; s++) { const t = s / SIDES * 6.2832, u = Math.cos(t), v = Math.sin(t); vert(p[k][0] + sx * u * r, y[k] + v * r, p[k][1] + sz * u * r, sx * u, v, sz * u, c, far, slot); if (k && s < SIDES) { const q = base + s, w = last + s; o.i.push(w, q, w + 1, q, q + 1, w + 1); } }
      last = base; if (since > 1.35 && k && k < p.length - 1) { since = 0; const [x, z] = p[k], w = r + .035; collar(x, y[k], z, sx, sz); block(x, y[k] - r - .018, z, sx, sz, w + .03, .018, .03, leg); for (const e of [-1, 1]) { const X = x + sx * e * w, Z = z + sz * e * w; block(X, y[k] - r - .18, Z, sx, sz, .016, .17, .016, leg); block(X, y[k] - r - UP - .06, Z, sx, sz, .04, .08, .04, foot); } }
    }
  }
  const shape = o => { const g = new THREE.BufferGeometry(); for (const [k, d, n] of [['position', o.p, 3], ['normal', o.n, 3], ['color', o.c, 3], ['run', o.r, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(d, n)); g.setIndex(o.i); return g; }, blank = () => ({ p: [], n: [], c: [], r: [], i: [] });
  function sync(g, top) {
    const now = g.pipes.map(p => `${p.id}${p.size}${p.kind}${p.path.length}`).join(); slots = g.pipes.map(p => { const f = g.flow?.pipes[p.id]; return f && f.flow > 1 ? clamp(Math.log10(f.flow) / 4, .15, 1.2) : 0; }); if (now === sign) return false; sign = now; if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    if (g.pipes.length) { const o = blank(); g.pipes.forEach((p, k) => add(o, p.path, p.kind, p.size, top, k % SLOTS)); mesh = new THREE.Mesh(shape(o), solid); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); } return true;
  }
  function move(dt, still) { if (!slots.length) return; slots.slice(0, SLOTS).forEach((v, k) => { if (!still) beat[k * 4] = (beat[k * 4] + v * dt * .9) % 1; beat[k * 4 + 1] = v ? .75 : 0; }); tex.needsUpdate = true; }
  const ghost = (path, kind, size, top) => { const o = blank(); add(o, path, kind, size, top, -1); return new THREE.Mesh(shape(o), glass); };
  return { sync, move, ghost, reset() { sign = '-'; } };
}
