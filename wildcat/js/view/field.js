// A field cut open round a well: grains of rock with oil or gas in the gaps between them, salty water underneath, and the way
// all of it moves when a well pulls. Drawn only within reach of a well that has found it. Heights are stretched so thin rock can be seen.
import * as THREE from '../../vendor/three.module.min.js';
import { N, LAYERS, ROCKS, MAXDEPTH, CELL } from '../data.js';
import { X, Y, at } from '../geology.js';
import { sight, seenTop } from '../survey.js';
import { clamp } from '../rng.js';
import { taken, pressure } from '../flow.js';
import { dropAt } from '../engineer.js';
import { extra } from '../revive.js';
import { U, up, down, col } from './kit.js';

export const STRETCH = 2.5; const FAR = 9, LEG = .85, RINGS = [.04, .1, .2, .35, .55, .8, 1.1, 1.5, 2, 2.6, 3.2, 3.9, 4.6, 5.4, 6.2, 7.1, 8, FAR], TURNS = 44, GAP = [.12, 1.45];   // the missing slice, in radians
const mixed = (w, k, x, z, get) => { x = clamp(x, 0, N - 1.001); z = clamp(z, 0, N - 1.001); const a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b; return (get(at(a, b)) * (1 - u) + get(at(a + 1, b)) * u) * (1 - v) + (get(at(a, b + 1)) * (1 - u) + get(at(a + 1, b + 1)) * u) * v; };
const VERT = 'attribute float lvl,pr,wall,rim; attribute vec2 face; varying vec3 vP; varying vec2 vF; varying float vL,vR,vW,vE; void main(){ vP=position; vF=face; vL=lvl; vR=pr; vW=wall; vE=rim; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// Grains: each point belongs to its nearest grain, and the gap between two grains is where the fluid is.
const FRAG = `varying vec3 vP; varying vec2 vF; varying float vL,vR,vW,vE; uniform vec3 uOil,uGrain; uniform float uMode,uNow;
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float gaps(vec2 p){ vec2 n=floor(p),f=fract(p); float a=8.,b=8.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 r=g+.15+.7*h2(n+g)-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(b)-sqrt(a); }
vec3 ramp(float v){ return v<.5?mix(vec3(.16,.09,.34),vec3(.80,.27,.22),v*2.):mix(vec3(.80,.27,.22),vec3(1.,.88,.50),v*2.-1.); }
void main(){ float wet=smoothstep(.03,-.03,vP.y-vL); vec3 water=vec3(.13,.45,.72), c; float a=1.;
  if(uMode>.5&&uMode<1.5){ c=ramp(vR); float l=vR*12.; c=mix(c,vec3(1.),.55*(1.-smoothstep(0.,1.3,abs(fract(l)-.5)/max(fwidth(l),1e-4)))); a=vW>.5?.96:.9; }
  else if(vW>.5){ vec2 q=vF*4.6; float px=length(fwidth(q)), g=gaps(q), pore=1.-smoothstep(.10,.10+px+.05,g); vec3 grain=uGrain*(.72+.4*h2(floor(q*.9)).x), film=mix(uOil,water,wet); float shine=.25+.25*sin(uNow*1.6+vF.x*5.+vF.y*3.);
    vec3 near=mix(grain,film*(1.+shine*.5),pore); c=mix(near,mix(uGrain*.8,film,.5),smoothstep(.35,1.1,px)); c=mix(c,vec3(1.),.75*(1.-smoothstep(0.,1.5,abs(vP.y-vL)/max(fwidth(vP.y),1e-4)))); }
  else { c=mix(uOil,water,wet)*(.8+.25*sin(vP.x*2.1+vP.z*1.7)*.4+.25); float d=(vP.y)*6.; c+=vec3(.8,1.,.9)*.22*(1.-smoothstep(0.,1.2,abs(fract(d)-.5)/max(fwidth(d),1e-4))); a=mix(.82,.38,wet); }
  gl_FragColor=vec4(c,a*(1.-smoothstep(.93,1.,vE)*.6)); }`;
const OIL = { oil: '#2f9a55', gas: '#f2b632' };

// o: { w: the well at the middle, f: what it found, all: every well open to this field, mode }
export function reservoir(g, o) {
  const W = g.world, k = o.f.k, t = W.traps[o.f.trap], cx = X(o.w.i), cz = Y(o.w.i), top = i => W.trapAt[k][i] === t.id || W.tops[k][i] > t.contact ? W.tops[k][i] : t.contact + 5, floor = -down(t.contact), used = clamp(taken(g, t) / (t.type === 'gas' ? .75 : .28 * extra(g, t.id)), 0, 1);
  const hAt = (x, z) => Math.max(0, down(t.contact - mixed(W, k, x, z, top)) * STRETCH), high = Math.max(.1, hAt(cx, cz)), pull = o.all.filter(w => w.state === 'flowing' && w.open), P = pressure(g, t) / t.p0;
  // Water comes in from below as the field empties, and climbs in a cone under each working well.
  const cone = (x, z) => { let s = 0; for (const w of pull) s += dropAt(Math.max(.1, Math.hypot(x - X(w.i), z - Y(w.i)) * CELL)) ** 1 * (.12 + .5 * used); return Math.min(.8, s); }, level = (x, z) => floor + high * (.55 * used + (t.type === 'gas' ? .5 : 1) * cone(x, z) * .8);
  const force = (x, z) => clamp(P * (1 - .75 * Math.min(1, pull.reduce((s, w) => s + dropAt(Math.max(.1, Math.hypot(x - X(w.i), z - Y(w.i)) * CELL)), 0))), 0, 1);
  const pos = [], lvl = [], pr = [], wall = [], rim = [], face = [], ix = []; const put = (x, y, z, r, w, u) => { pos.push(x, y, z); lvl.push(level(x, z)); pr.push(force(x, z)); wall.push(w); rim.push(r / FAR); face.push(u, y); return pos.length / 3 - 1; };
  const from = GAP[1], span = Math.PI * 2 - (GAP[1] - GAP[0]), at2 = (r, a) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  const grid = RINGS.map(r => Array.from({ length: TURNS + 1 }, (_, n) => { const [x, z] = at2(r, from + span * n / TURNS); return put(x, floor + hAt(x, z), z, r, 0, 0); }));
  for (let r = 1; r < RINGS.length; r++) for (let n = 0; n < TURNS; n++) { const a = grid[r - 1][n], b = grid[r - 1][n + 1], c = grid[r][n], d = grid[r][n + 1]; ix.push(a, b, c, b, d, c); }
  for (const [e, s] of [[from, 1], [GAP[0], -1]]) for (let r = 1; r < RINGS.length; r++) { const q = [RINGS[r - 1], RINGS[r]].map(v => { const [x, z] = at2(v, e); return [put(x, floor + hAt(x, z), z, v * .92, 1, v * s), put(x, floor - LEG, z, v * .92, 1, v * s)]; }); ix.push(q[0][0], q[0][1], q[1][0], q[1][0], q[0][1], q[1][1]); }
  const geo = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', pos, 3], ['lvl', lvl, 1], ['pr', pr, 1], ['wall', wall, 1], ['rim', rim, 1], ['face', face, 2]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); geo.setIndex(ix);
  const all = new THREE.Group(), body = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG, uniforms: { uNow: U.time, uMode: { value: o.mode === 'push' ? 1 : 0 }, uOil: { value: col(OIL[t.type]).convertLinearToSRGB() }, uGrain: { value: col(ROCKS[LAYERS[k].rock].colour).convertLinearToSRGB() } } })); body.renderOrder = 1; all.add(body);
  // Specks creeping in. The nearer the well, the smaller the ring they must all pass through, so the faster they go.
  for (const w of pull) {
    if (Math.hypot(X(w.i) - cx, Y(w.i) - cz) > 6) continue; const n = 260, p = [], s = [], wx = X(w.i), wz = Y(w.i), R = 3.6, y0 = floor + hAt(wx, wz);
    for (let q = 0; q < n; q++) { const a = q * 2.39996, x = wx + Math.cos(a) * R, z = wz + Math.sin(a) * R; p.push(wx, y0, wz); s.push(a, (q * .618) % 1, floor + hAt(x, z), .25 + .75 * ((q * .377) % 1)); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute('s', new THREE.Float32BufferAttribute(s, 4));
    const m = new THREE.Points(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.time, uC: { value: col(t.type === 'gas' ? '#fff0b0' : '#c9ffd9').convertLinearToSRGB() } }, vertexShader: `attribute vec4 s; uniform float uTime; varying float vA; void main(){ float t=fract(s.y+uTime*.05), r=${R.toFixed(2)}*sqrt(1.-t); vec3 p=position+vec3(cos(s.x)*r,0.,sin(s.x)*r); p.y=mix(position.y,s.z,r/${R.toFixed(2)})+.03-(1.-s.w)*.12; vA=smoothstep(0.,.12,t); vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(70./-q.z,1.5,6.); }`, fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(uC,vA*(1.-d*1.6)); }' })); m.frustumCulled = false; m.renderOrder = 4; all.add(m);
  }
  return all;
}
// The layers of rock stood up behind the well, west to east, as well as the scans and holes can tell.
export function rockWall(g, i0) {
  const W = g.world, half = 16, z = Y(i0), pos = [], c = [], ix = [], t = new THREE.Color(), own = g.wells.filter(o => o.owner === 1 && Math.abs(Y(o.i) - z) < 3); let last = null;
  for (let q = -half; q <= half; q++) {
    const x = X(i0) + q; if (x < 0 || x >= N) { last = null; continue; } const i = at(x, z), s = sight(g, i), near = own.find(o => Math.abs(X(o.i) - x) < 3), row = [];
    for (let n = 0; n < LAYERS.length; n++) { const sure = near && near.reached >= n, y = n ? -down(seenTop(W, n, i, sure ? 3 : s.sigma)) : up(W.height[i]) - .05, y2 = n + 1 < LAYERS.length ? -down(seenTop(W, n + 1, i, near && near.reached >= n + 1 ? 3 : s.sigma)) : -down(MAXDEPTH - 300); t.set(ROCKS[LAYERS[n].rock].colour).convertLinearToSRGB(); const a = sure ? 1 : .45 + .45 * s.trust; for (const v of [y, y2]) { pos.push(x, v, z - .35); c.push(t.r, t.g, t.b, a); } row.push(pos.length / 3 - 2); }
    if (last) row.forEach((b, n) => { const a = last[n]; ix.push(a, a + 1, b, b, a + 1, b + 1); }); last = row;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('tint', new THREE.Float32BufferAttribute(c, 4)); geo.setIndex(ix);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, vertexShader: 'attribute vec4 tint; varying vec4 vT; varying vec3 vP; void main(){ vT=tint; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec4 vT; varying vec3 vP; void main(){ float b=.92+.08*sin(vP.y*26.+sin(vP.x*1.3)*1.2); gl_FragColor=vec4(vT.rgb*b*.85,vT.a); }' })); m.renderOrder = 0; const o = new THREE.Group(); o.add(m); return o;
}
