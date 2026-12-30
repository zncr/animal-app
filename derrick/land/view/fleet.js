// Draws every building, rig, truck and ship. Each kind of model is melted into one shape once, then drawn as many
// times as it is needed in a single call. Parts that move are drawn the same way, one call for each kind of part.
import * as THREE from '../../vendor/three.module.min.js';
import { U, HASH, extend, step } from './kit.js';
import { clamp, hash } from '../rng.js';

// Small pieces go to the end of a shape, so that from far off the drawing can stop before them. STEPS: how thick a piece has to be.
const STEPS = [.07, .05, .036, .026, .018, .011, 0], rung = t => STEPS.findIndex(s => t >= s);
// parts: for each piece, its corners from..to and its rung. Puts the pieces in order and notes where each rung ends.
function build(P, M, C, F, parts) {
  const g = new THREE.BufferGeometry(), n = P.length / 3, ends = STEPS.map((_, r) => parts.reduce((a, p) => a + (p[2] <= r ? p[1] - p[0] : 0), 0)), at = [0, ...ends];
  const order = new Uint32Array(n); for (const [a, b, r] of parts) for (let k = a; k < b; k++) order[at[r]++] = k;
  for (const [name, d, l] of [['position', P, 3], ['normal', M, 3], ['color', C, 3], ['fx', F, 4]]) { const o = new Float32Array(n * l); for (let k = 0; k < n; k++) for (let j = 0, a = order[k] * l; j < l; j++) o[k * l + j] = d[a + j]; g.setAttribute(name, new THREE.BufferAttribute(o, l)); }
  g.userData.ends = ends; g.computeBoundingSphere(); return g;
}
const eye = new THREE.Vector3();
function trim(gl, scene, cam, geo, mesh) {
  const ends = geo.userData.ends; if (!ends) return; let d = 1e9; eye.setFromMatrixPosition(cam.matrixWorld); const near = (e, k) => { d = Math.min(d, Math.hypot(e[k + 12] - eye.x, e[k + 13] - eye.y, e[k + 14] - eye.z)); };
  if (mesh.isInstancedMesh) for (let k = 0; k < mesh.count; k++) near(mesh.instanceMatrix.array, k * 16); else near(mesh.matrixWorld.elements, 0); const thin = Math.max(0, d - geo.boundingSphere.radius) * .0009, r = STEPS.findIndex(s => s <= thin); geo.setDrawRange(0, ends[r < 0 ? ends.length - 1 : r]);
}

// Melts a group of meshes into one shape. Colours and what the surface does go into the corners of its triangles.
// fx holds the kind of surface (see kit.js), a place on it to paint by, and a number that is different for every piece.
// even: leave out the darkening near the ground, for things that are not standing on it.
export function melt(group, skip = () => false, even = false) {
  if (group.children[0]?.userData.melted) return group.children[0].geometry;
  const P = [], M = [], C = [], F = [], v = [0, 1, 2].map(() => new THREE.Vector3()), n = [0, 1, 2].map(() => new THREE.Vector3()), nm = new THREE.Matrix3(), size = new THREE.Vector3(); group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), m4 = new THREE.Matrix4(), parts = []; let piece = 0;
  (function walk(o) {
    if (o !== group && skip(o)) return;
    if (o.isMesh) {
      const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, uv = g.attributes.uv, vc = g.attributes.color, ix = g.index, c = o.material.color, fx = o.material.userData.fx || 0, luck = hash(piece++, 3, 17), seed = fx === 1 ? (Math.floor(luck * 7) + luck * 13 % 1 * .49) / 7.31 : luck, pane = (fx === 1 || fx === 10) && g.parameters?.width && size.set(g.parameters.width, g.parameters.height, g.parameters.depth); m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4); const from = P.length / 3; if (!g.boundingBox) g.computeBoundingBox(); g.boundingBox.getSize(v[0]); const thick = [v[0].x, v[0].y, v[0].z].sort((a, b) => a - b)[1] * m4.getMaxScaleOnAxis();
      for (let k = 0, l = ix ? ix.count : p.count; k < l; k += 3) {
        const id = [0, 1, 2].map(j => ix ? ix.getX(k + j) : k + j); id.forEach((i, j) => { v[j].fromBufferAttribute(p, i).applyMatrix4(m4); n[j].fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); });
        const nx = Math.abs(n[0].x + n[1].x + n[2].x), ny = Math.abs(n[0].y + n[1].y + n[2].y), nz = Math.abs(n[0].z + n[1].z + n[2].z), flat = ny > nx && ny > nz, side = nx > nz, wide = pane && Math.max(1, Math.round((Math.abs(q.getX(id[0])) > .5 ? size.z : size.x) * 8)), high = pane && Math.max(1, Math.round(size.y * 6.5));
        for (let j = 0; j < 3; j++) {
          const i = id[j], w = v[j]; P.push(w.x, w.y, w.z); M.push(n[j].x, n[j].y, n[j].z);
          const a = fx > 1 && fx < 5 || even ? 1 : .7 + .3 * step(-.02, .4, w.y); C.push(c.r * a * (vc ? vc.getX(i) : 1), c.g * a * (vc ? vc.getY(i) : 1), c.b * a * (vc ? vc.getZ(i) : 1));   // darker near the ground, as if other things kept the light out
          if (fx === 4) F.push(4, w.x, w.y, w.z); else if (pane && !flat) F.push(fx, uv.getX(i) * wide, uv.getY(i) * high, seed); else F.push(pane ? 6 : fx, flat || !side ? w.x : w.z, flat ? w.z : w.y, seed);
        }
      }
      parts.push([from, P.length / 3, rung(thick)]);
    }
    for (const c of o.children) walk(c);
  })(group);
  return build(P, M, C, F, parts);
}
export const scrap = group => group.traverse(o => o.geometry?.dispose());

// A quick way to make one big shape out of thousands of faces, already melted. For towns.
export function pile() {
  const P = [], M = [], C = [], F = [], parts = [], paint = new Map(), rgb = c => { let v = paint.get(c); if (!v) { const k = new THREE.Color(c); paint.set(c, v = [k.r, k.g, k.b]); } return v; };
  // a, b, c, d: corners the way round that faces you. at: a place on the surface for each corner, or nothing to take it from the ground plan. dark: how much darker the first two corners are.
  function quad(a, b, c, d, colour, fx = 0, at, seed = .5, dark = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; let x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; const l = Math.hypot(x, y, z) || 1, k = rgb(colour); x /= l; y /= l; z /= l;
    const put = (p, j) => { const s = j < 2 ? dark : 1; P.push(p[0], p[1], p[2]); M.push(x, y, z); C.push(k[0] * s, k[1] * s, k[2] * s); F.push(fx, at ? at[j][0] : p[0], at ? at[j][1] : p[2], seed); }; const from = P.length / 3; put(a, 0); put(b, 1); put(c, 2); if (d) { put(a, 0); put(c, 2); put(d, 3); } parts.push([from, P.length / 3, rung(me.mass || Math.sqrt(l * (d ? 1 : .5)))]);
  }
  const mesh = () => { const m = new THREE.Mesh(build(P, M, C, F, parts)); m.userData.melted = true; return m; }, me = { quad, mesh, mass: 0 };   // mass: how big the thing is that the next faces belong to
  return me;
}

const VERT = { common: 'attribute vec4 fx; varying vec4 vFx; varying float vPlace; varying float vUp;', begin_vertex: 'vFx=fx; vUp=normal.y; vPlace=modelMatrix[3].x*.37+modelMatrix[3].z*.71;\n#ifdef USE_INSTANCING\n vPlace+=instanceMatrix[3].x*.37+instanceMatrix[3].z*.71;\n#endif' };
const FRAG = { common: `uniform float uNight; uniform float uXray; uniform sampler2D uGrain; uniform vec3 uHaze; varying vec4 vFx; varying float vPlace; varying float vUp;
  float span(float a,float b,float x,float w){ return clamp((x-a)/w+.5,0.,1.)*clamp((b-x)/w+.5,0.,1.); }
  vec3 mirrored(vec3 r){ return mix(uHaze*vec3(.42,.38,.30),mix(uHaze*1.1,vec3(.20,.42,.72)*(1.-uNight*.93),smoothstep(.08,.75,r.y)),smoothstep(-.12,.1,r.y)); }\n` + HASH,
  // Everything here is worked out from where a point is on its surface: weather, rust, boards, tiles, windows.
  emissivemap_fragment: `{ float kd=floor(vFx.x+.5), sd=kd==4.?.3:vFx.w, up=smoothstep(.55,.9,vUp); if(uXray>.3&&kd==4.&&vFx.z<-.05) discard;
  vec2 q=kd==4.?vFx.yw:vFx.yz, fw=max(fwidth(q),1e-4); float px=max(fw.x,fw.y), hs=floor(vPlace*9.)+floor(sd*97.);
  vec4 g1=texture2D(uGrain,q*.83+sd*7.+vPlace), g2=texture2D(uGrain,vec2(q.x*1.9,q.y*.13)+sd*3.+vPlace); float shine=0., clear=0.;
  vec3 V=normalize(vViewPosition), R=inverseTransformDirection(reflect(-V,normal),viewMatrix); float rim=pow(1.-clamp(dot(V,normal),0.,1.),4.); vec3 c=diffuseColor.rgb;
  if(kd==0.){ float rust=smoothstep(.60,.80,g2.r)*(1.-up)*.5+smoothstep(.72,.9,g1.r)*.35; c*=.86+.26*g1.r; c=mix(c,vec3(.24,.095,.04),rust*.62); c=mix(c,vec3(.36,.29,.20),(1.-up)*smoothstep(.17,.0,q.y)*.4*g1.r); shine=.10+.4*rim; specularStrength=1.-rust; }
  else if(kd==14.){ shine=.14+.5*rim; specularStrength=1.6; }
  else if(kd==1.||kd==10.){
    vec2 id=floor(q), f=q-id; float near=clamp(1.7-px*2.2,0.,1.), st=floor(fract(sd*7.31)*4.), h=hsh(id+hs), h2=hsh(id.yx+hs*1.7); vec2 lo=vec2(.25,.27), hi=vec2(.75,.80); if(kd==10.){ lo=vec2(.03,.05); hi=vec2(.97,.95); } else if(st==1.){ lo=vec2(.14,.25); hi=vec2(.86,.74); } else if(st==2.){ lo=vec2(.02,.34); hi=vec2(.98,.80); } else if(st==3.){ lo=vec2(.27,.10); hi=vec2(.73,.90); }
    float glass=span(lo.x,hi.x,f.x,fw.x)*span(lo.y,hi.y,f.y,fw.y), frame=span(lo.x-.07,hi.x+.07,f.x,fw.x)*span(lo.y-.09,hi.y+.06,f.y,fw.y)-glass, all=(hi.x-lo.x)*(hi.y-lo.y); if(st==1.&&kd==1.) { float bar=span(.46,.54,f.x,fw.x)*glass; glass-=bar; frame+=bar; }
    float on=step(kd==10.?.62:.55,h*.8+.2*hsh(vec2(id.y,hs))); glass=mix(all,glass,near); frame*=near; c*=(.88+.24*g1.r)*(1.-.22*smoothstep(.55,.8,g2.r)); c=mix(c,kd==10.?c*.7:min(c*1.5+.06,vec3(.86)),frame*.8);
    vec3 pane=kd==10.?c*(.55+.3*h2):mix(vec3(.045,.065,.085),vec3(.42,.38,.31),step(.72,h2)*step(f.y,lo.y+(hi.y-lo.y)*(h*.8))*near); pane*=1.-.45*smoothstep(hi.y-.14,hi.y,f.y)*near; c=mix(c,pane,glass); clear=glass; shine=glass*(kd==10.?.62:.30+.6*rim); specularStrength=glass*2.; vec3 warm=mix(vec3(1.,.66,.30),vec3(.80,.90,1.),step(.86,h2)*step(.3,sd)); totalEmissiveRadiance+=warm*uNight*mix(.42*all*(kd==10.?.7:1.),glass*on*(.5+.9*h2),near); }
  else if(kd==2.) totalEmissiveRadiance+=c*uNight*2.6; else if(kd==3.) totalEmissiveRadiance+=c*1.6;
  else if(kd==4.){ float peb=clamp(1.4-px*18.,0.,1.); c*=.80+.34*g1.r+.22*(texture2D(uGrain,q*2.7).g-.5)*peb; c=mix(c,c*vec3(.80,.74,.66),smoothstep(.55,.75,texture2D(uGrain,q*.31+.3).r)*.7); specularStrength=0.; }
  else if(kd==5.){ c*=.72+.42*g1.r; c=mix(c,vec3(.22,.10,.05),smoothstep(.66,.84,g2.r)*(1.-up)*.5); shine=.42+.4*rim; specularStrength=2.4; }
  else if(kd==6.){ c*=.84+.30*g1.r; c*=1.-.24*smoothstep(.52,.8,g2.r)*(1.-up); vec2 j=abs(fract(q*2.4)-.5); c*=1.-.2*up*step(.485,max(j.x,j.y))*clamp(1.4-px*60.,0.,1.); specularStrength=.15; }
  else if(kd==7.){ float n=q.x*30.; c*=(.74+.42*hsh(vec2(floor(n),hs)))*(.9+.2*g2.r); c*=1.-.45*step(.88,fract(n))*clamp(1.5-px*45.,0.,1.); specularStrength=.1; }
  else if(kd==8.){ vec2 t=q*vec2(26.,34.); float r=floor(t.y); t.x+=mod(r,2.)*.5; float nr=clamp(1.5-px*30.,0.,1.); c*=.84+.26*g1.r+(.30*(hsh(vec2(floor(t.x),r)+hs)-.5)-.22*smoothstep(.65,1.,fract(t.y)))*nr; specularStrength=.3; }
  else if(kd==9.){ c=mix(c,vec3(.03),span(.0,.5,fract((q.x+q.y)*7.),px*7.)); }
  else if(kd==11.){ c*=.78+.5*g1.r; c=mix(c,c*vec3(1.25,1.02,.7),smoothstep(.45,.75,texture2D(uGrain,q*.37).r)*.6); specularStrength=0.; }
  else if(kd==12.){ vec2 t=q*vec2(34.,70.); float r=floor(t.y); t.x+=mod(r,2.)*.5; c*=.82+.30*g1.r+(.34*(hsh(floor(vec2(t.x,r))+hs)-.5)-.12*step(.8,fract(t.y)))*clamp(1.5-px*45.,0.,1.); specularStrength=.1; }
  else if(kd==13.){ float nr=clamp(1.5-px*30.,0.,1.); c*=.88+.2*g1.r+.13*sin(q.x*150.)*nr; c=mix(c,vec3(.26,.11,.05),smoothstep(.60,.82,g2.r)*.5*(1.-up)); shine=.12+.3*rim; }
  else if(kd==15.){ vec2 t=fract(q*vec2(8.,8.)); float nr=clamp(1.5-px*14.,0.,1.); c=mix(c,vec3(.20,.29,.43),(1.-span(.04,.96,t.x,px*8.)*span(.04,.96,t.y,px*8.))*nr*.5); shine=.15+.6*rim; specularStrength=3.; }
  diffuseColor.rgb=c*(1.-shine*.55); totalEmissiveRadiance+=mirrored(R)*shine*(kd==5.||kd==10.?c*1.5+.05:vec3(.8)); }` };
export const paintwork = (o = {}) => { const m = extend(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 34, specular: '#333330', ...o }), { uNight: U.night, uXray: U.xray, uGrain: U.grain, uHaze: U.haze }, VERT, FRAG); m.onBeforeRender = trim; return m; };

// The linkage of a pump jack: a crank turns, two arms carry its motion to the tail of the beam, and the nose lifts the rods.
export const JACK = { post: [0, .98], shaft: [-.56, .40], crank: .17, tail: .6, arm: .55, nose: .66 };
function rock(a) {
  const { post, shaft, crank, tail, arm } = JACK, x = shaft[0] + Math.cos(a) * crank, y = shaft[1] + Math.sin(a) * crank, dx = x - post[0], dy = y - post[1], d = Math.hypot(dx, dy), t = Math.atan2(dy, dx) - Math.acos(clamp((tail * tail + d * d - arm * arm) / (2 * tail * d), -1, 1)), ex = post[0] + Math.cos(t) * tail, ey = post[1] + Math.sin(t) * tail;
  return { tilt: Math.atan2(Math.sin(t - Math.PI), Math.cos(t - Math.PI)), lean: Math.atan2(ey - y, ex - x) - Math.PI / 2 };
}
// Drilling: the block sinks slowly as the bit goes down, then runs back up for the next length of pipe.
const hoist = (w, f) => { const t = (w * .045 + f) % 1; return t < .86 ? t / .86 * 1.05 : 1.05 * (1 - step(.86, 1, t)); };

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
      if (s.geo.attributes.position.count) { k.mesh = room(k.mesh, s.geo, l.length, true); l.forEach((o, n) => k.mesh.setMatrixAt(n, put(o))); k.mesh.instanceMatrix.needsUpdate = true; k.mesh.visible = true; k.mesh.computeBoundingSphere(); k.mesh.frustumCulled = true; } s.parts.forEach((p, n) => { k.parts[n] = room(k.parts[n], p.geo, l.length * p.at.length, true); k.parts[n].visible = true; });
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
        const n = p.name, k = JACK; if (n === 'beam') A.makeRotationZ(rock(-w * 1.9 - f).tilt); else if (n === 'crank') A.makeRotationZ(-w * 1.9 - f); else if (n === 'pitman') { const a = -w * 1.9 - f, r = rock(a); A.makeRotationZ(r.lean).setPosition(Math.cos(a) * k.crank, Math.sin(a) * k.crank, 0); } else if (n === 'sucker') A.makeTranslation(0, rock(-w * 1.9 - f).tilt * k.nose, 0);
        else if (n === 'string') A.makeRotationY(w * 5); else if (n === 'block') A.makeTranslation(0, -hoist(w, f), 0); else if (n === 'lines') A.makeScale(1, 1 + hoist(w, f) / .25, 1); else if (n === 'fan') A.makeRotationY(w * 7);
        else if (n === 'blade') { const id = key + o.x + ',' + o.z, a = (spin.get(id) || 0) + (m ? 0 : dt * (o.speed ?? .8)); spin.set(id, a % 628.3185); A.makeRotationZ(-a * (1 + m * .06) - m * 1.3 - f); }
        else if (n === 'legs') A.makeScale(1, o.legs || 1, 1); else if (n === 'reach') A.makeScale(o.reach || 1, 1, 1); else if (n === 'head') A.makeTranslation(o.reach || 1, 0, 0);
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
