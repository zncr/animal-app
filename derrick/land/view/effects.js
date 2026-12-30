// Smoke, flames, lights, weather and spills. Every puff works out its own place from the clock inside the shader, so
// that hundreds of them cost no work here. Two calls draw them all: one for smoke, one for light.
import * as THREE from '../../vendor/three.module.min.js';
import { U } from './kit.js';
import { hash, clamp } from '../rng.js';
import { spills } from './land.js';

const MOST = 900, quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
// n: puffs, rise: units a second, wide: how far they drift apart, life: seconds, c: colour, a: strength,
// how: 0 smoke, 1 a ball of fire, 2 a still light, 3 thrown up and falling, 4 one tall flame. wind: how much it carries
const WHAT = {
  smoke: { n: 10, rise: .36, wide: .2, life: 7.5, size: .34, c: [.40, .385, .37], a: .36, how: 0, wind: .36 },
  steam: { n: 10, rise: .42, wide: .22, life: 6, size: .36, c: [.97, .98, 1], a: .42, how: 0, wind: .3 },
  flame: { n: 2, rise: 0, wide: 0, life: 1, size: .42, c: [1, .55, .16], a: .95, how: 4, wind: 0, glow: 1 },
  fire: { n: 40, rise: 1.9, wide: .75, life: 1.1, size: .5, c: [1, .42, .09], a: .75, how: 1, wind: .3, glow: 1 },
  black: { n: 44, rise: 1.35, wide: 1.1, life: 8, size: 1.15, c: [.085, .08, .075], a: .6, how: 0, wind: .8 },
  gusher: { n: 130, rise: 7.4, wide: 1.4, life: 1.9, size: .2, c: [.045, .03, .022], a: .95, how: 3, wind: .5 },
  mist: { n: 24, rise: 2, wide: 1, life: 3.2, size: .8, c: [.24, .19, .15], a: .4, how: 0, wind: .8 },
  glow: { n: 1, rise: 0, wide: 0, life: 1, size: .55, c: [1, .72, .36], a: .5, how: 2, wind: 0 },
  beacon: { n: 1, rise: 0, wide: 0, life: 1, size: .28, c: [1, .16, .1], a: .9, how: 2, wind: 0 },
  dirt: { n: 6, rise: .25, wide: .5, life: 3, size: .35, c: [.72, .60, .44], a: .32, how: 0, wind: .4 },
};
export function makeEffects(scene) {
  const VERT = `attribute vec4 a0,a1,a2,a3; uniform float uNow,uNight; varying vec2 vU; varying vec4 vC; varying float vSeed; varying float vKind; varying vec2 vTurn;
    #include <common>
    #include <fog_pars_vertex>
    void main(){ float life=a1.z, how=a3.z, ph=fract(uNow/life+a0.w), born=uNow-ph*life; float on=step(a3.x,born)*step(born,a3.y); if(how>1.5&&how<2.5){ ph=.5; on=step(a3.x,uNow)*step(uNow,a3.y); }
      float s2=fract(a0.w*37.7+floor(uNow/life+a0.w)*.618), ang=s2*6.283, r=sqrt(fract(s2*91.3)); vec3 p=a0.xyz; float t=ph*life; vec3 off=vec3(cos(ang),0.,sin(ang))*r*a1.y; float size=a1.w, al=a2.w;
      if(how<.5){ p+=off*(.25+ph)+vec3(0.,a1.x*t*(1.-.28*ph),0.); size*=.45+1.5*ph; al*=smoothstep(0.,.12,ph)*(1.-ph)*(1.-ph)*1.7; }
      else if(how<1.5){ p+=off*(1.-ph*.8)+vec3(0.,a1.x*t,0.); size*=(1.15-ph)*(.8+.5*s2); al*=smoothstep(0.,.1,ph)*(1.-ph); }
      else if(how<2.5){ size*=1.+.06*sin(uNow*9.+a0.w*40.); al*=a3.w<-.5?step(.5,fract(uNow*.6+a0.w))*(.35+.65*uNight):a3.w>.5?.45+.55*uNight:uNight; }
      else if(how<3.5){ p+=off*t*.6+vec3(0.,a1.x*(.75+.4*s2)*t-4.1*t*t,0.); size*=.5+.9*ph; al*=smoothstep(0.,.05,ph)*smoothstep(1.,.8,ph); }
      if(how<1.5||how>2.5&&how<3.5) p+=vec3(.9,0.,.35)*a3.w*t*(.3+.7*ph); vec4 mvPosition=viewMatrix*vec4(p,1.); vU=position.xy; vC=vec4(a2.rgb,al*on); vSeed=a0.w; vKind=how; if(how<.5||how>2.5&&how<3.5) vC.rgb*=1.-uNight*.72;
      float c=cos(ang+t*.25), s=sin(ang+t*.25); vTurn=vec2(c,s); vec2 q=how<.5?mat2(c,-s,s,c)*position.xy:how>3.5?vec2(position.x*.72+position.y*position.y*.12*sin(uNow*2.3+a0.x),position.y*1.25+1.05):position.xy; mvPosition.xy+=q*size*step(.002,al*on); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`;
  const FRAG = glow => `uniform sampler2D uGrain; uniform float uNow; varying vec2 vU; varying vec4 vC; varying float vSeed; varying float vKind; varying vec2 vTurn;
    #include <common>
    #include <fog_pars_fragment>
    ${glow ? `vec4 tongue(){ float y=vU.y*.5+.5, n=texture2D(uGrain,vec2(vU.x*.10+vSeed*3.,y*.16-uNow*.34)).r, m=texture2D(uGrain,vec2(vU.x*.26-vSeed,y*.30-uNow*.72)).r, x=vU.x+(n-.5)*1.5*y+(m-.5)*.7*y; float w=.50*sqrt(clamp(y*5.,0.,1.))*pow(1.-y,.55), f=smoothstep(w,w*.25,abs(x))*smoothstep(1.,.55,y+(m-.45)*1.1*y); float core=smoothstep(w*.62,0.,abs(x))*(1.-y); return vec4(mix(mix(vec3(1.,.26,.04),vec3(1.,.66,.18),clamp(f*1.3-y*.4,0.,1.)),vec3(1.,.95,.72),core),f); }` : ''}
    void main(){ float d=length(vU); ${glow ? 'if(vKind>3.5){ vec4 t=tongue(); gl_FragColor=vec4(t.rgb*1.15,t.a*vC.a); if(t.a<.01) discard; return; } ' : ''}if(d>1.) discard; float n=texture2D(uGrain,vU*.13+vSeed*7.).r; ${glow ? 'float a=vKind>1.5?pow(1.-d,2.6):smoothstep(1.,.1,d+(n-.5)*.7); vec3 c=mix(vC.rgb,vec3(1.,.86,.5),a*a*.6);' : `float m=texture2D(uGrain,vU*.31-vSeed*5.).r, a=smoothstep(1.,.3,d+(n-.5)*1.05+(m-.5)*.5);
      vec2 e=mat2(vTurn.x,-vTurn.y,vTurn.y,vTurn.x)*vU; vec3 L=(viewMatrix*vec4(uAirSun.xyz,0.)).xyz; float l=dot(normalize(vec3(e+(n-.5)*.8,.65)),L); vec3 c=vC.rgb*mix(vec3(.60,.66,.76),mix(vec3(1.18,1.12,1.02),vec3(.8,.9,1.1),uAirSun.w),smoothstep(-.55,.85,l+(m-.5)*.6))*(.86+.28*n);`} gl_FragColor=vec4(c,a*vC.a); if(gl_FragColor.a<.004) discard;
      ${glow ? '\n#ifdef USE_FOG\n gl_FragColor.a*=1.-smoothstep(fogNear,fogFar,vFogDepth);\n#endif\n' : '\n#include <fog_fragment>\n'}
    }`;
  const sets = [0, 1].map(glow => { const g = quad(); for (const k of ['a0', 'a1', 'a2', 'a3']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uNow: U.now, uNight: U.night, uGrain: U.grain }, vertexShader: VERT, fragmentShader: FRAG(glow) })); m.frustumCulled = false; m.renderOrder = 8 + glow; m.visible = false; scene.add(m); return m; });
  const sources = new Map(); let stale = false;
  // A named group of puffs: [{ x, y, z, what, size, from, to }]. Giving nothing takes it away.
  function puffs(name, list) { const s = list?.map(p => `${p.what}${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)},${p.size || 1},${p.from || 0},${p.to || 0}`).join(';') || ''; if ((sources.get(name)?.s || '') === s) return; if (s) sources.set(name, { s, list }); else sources.delete(name); stale = true; }
  function fill() {
    stale = false; const n = [0, 0]; for (const { list } of sources.values()) for (const p of list) { const w = WHAT[p.what], z = p.size || 1, g = w.how === 1 || w.how === 2 || w.how === 4 ? 1 : 0;
      const put = (g, k, o, a, size, how, wind) => { if (n[g] >= MOST) return; const A = sets[g].geometry.attributes, j = n[g]++; A.a0.setXYZW(j, p.x, p.y, p.z, hash(k, p.x * 8, p.z * 8)); A.a1.setXYZW(j, o.rise * Math.sqrt(z), o.wide * z, o.life, size); A.a2.setXYZW(j, ...o.c, a); A.a3.setXYZW(j, p.from ?? -1e6, p.to ?? 1e9, how, wind); };
      for (let k = 0; k < w.n; k++) put(g, k, w, w.a, w.size * z * (w.how === 4 && k ? .7 : 1), w.how, p.what === 'beacon' ? -1 : w.wind); if (w.glow) put(1, 99, { ...WHAT.glow, c: [1, .5, .16] }, .5, w.size * z * (w.how === 4 ? 3 : 5), 2, 1); }
    sets.forEach((m, g) => { m.geometry.instanceCount = n[g]; m.visible = n[g] > 0; for (const a of Object.values(m.geometry.attributes)) if (a.isInstancedBufferAttribute) a.needsUpdate = true; });
  }

  // ---- Weather: one cloud of drops, flakes or dust that goes with the camera ----
  const FALL = 1500, rg = quad(); { const r = new Float32Array(FALL * 3); for (let k = 0; k < r.length; k++) r[k] = hash(k, 3, 77); rg.setAttribute('r', new THREE.InstancedBufferAttribute(r, 3)); rg.instanceCount = FALL; }
  const wu = { uNow: U.now, uMid: { value: new THREE.Vector3() }, uSize: { value: 40 }, uVel: { value: new THREE.Vector3() }, uSpan: { value: new THREE.Vector2(.02, .4) }, uC: { value: new THREE.Vector4(1, 1, 1, .4) } };
  const fall = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: wu, vertexShader: `attribute vec3 r; uniform float uNow,uSize; uniform vec3 uMid,uVel; uniform vec2 uSpan; varying vec2 vU; varying float vA;
    void main(){ vec3 box=vec3(uSize,uSize*.7,uSize), p=(fract(r+(uVel*uNow*(.8+.4*r.y)-uMid)/box)-.5)*box+uMid; vec4 v=viewMatrix*vec4(p,1.); vec2 d=(viewMatrix*vec4(uVel,0.)).xy; d=length(d)>.001?normalize(d):vec2(0.,1.); float k=uSize*.02; v.xy+=d*position.y*uSpan.y*k+vec2(-d.y,d.x)*position.x*uSpan.x*k; vU=position.xy; vA=smoothstep(.5,.35,max(abs(p.x-uMid.x),abs(p.z-uMid.z))/uSize); vA*=smoothstep(uSize*.05,uSize*.16,-v.z); gl_Position=projectionMatrix*v; }`, fragmentShader: 'uniform vec4 uC; varying vec2 vU; varying float vA; void main(){ float d=length(vU); if(d>1.) discard; gl_FragColor=vec4(uC.rgb,uC.a*vA*(1.-d*d)); }' })); fall.frustumCulled = false; fall.renderOrder = 12; fall.visible = false; scene.add(fall);
  const LOOKS = { storm: [[6, -34, 3], [.035, 1.1], [.78, .86, .95, .42]], snow: [[1.6, -2.6, .7], [.17, .17], [1, 1, 1, .85]], dust: [[13, -.4, 4], [1.6, 3.2], [.80, .60, .36, .10]] };

  // ---- Things that happen for a while ----
  let live = [], made = 0; const now = () => U.now.value;
  function start(kind, x, y, z, seconds) {
    const t = now(), to = t + seconds, id = `do${made++}`, same = e => e.kind === kind && e.x === x && e.z === z; for (const e of live) if (same(e)) puffs(e.id, null); live = live.filter(e => !same(e)); live.push({ kind, x, y, z, t, to, end: to + (kind === 'blowout' || kind === 'spill' ? 9 : kind === 'tremor' ? 0 : 7), id });
    const P = (what, dy) => ({ x, y: y + dy, z, what, from: t, to }); if (kind === 'blowout') puffs(id, [P('gusher', .3), P('mist', 2.4)]); if (kind === 'fire') puffs(id, [P('fire', .15), P('black', 1)]);
  }
  // Moves everything on. Tells the view what weather it is and how hard the ground shakes.
  function tick(cam, target, dist, low, still) {
    const t = now(); if (live.some(e => t > e.end)) { for (const e of live) if (t > e.end) puffs(e.id, null); live = live.filter(e => t <= e.end); }
    let n = 0; for (const e of live) if ((e.kind === 'blowout' || e.kind === 'spill') && n < spills.length) { const g = 1 - Math.exp(-(t - e.t) / 7); spills[n++].set(e.x, e.z, (e.kind === 'spill' ? 3.4 : 2.3) * g, clamp((e.end - t) / 9, 0, 1)); } while (n < spills.length) spills[n++].set(0, 0, 0, 0);
    const w = live.filter(e => LOOKS[e.kind] && t < e.to).pop(); fall.visible = !!w && !still; if (w) { const [v, s, c] = LOOKS[w.kind], z = clamp(2 ** Math.round(Math.log2(dist * 1.1)), 16, 128); wu.uSize.value = z; wu.uVel.value.set(...v).multiplyScalar(z / 60); wu.uSpan.value.set(...s); wu.uC.value.set(...c); wu.uC.value.w = c[3] * clamp((t - w.t) / 1.5, 0, 1) * clamp((w.to - t) / 1.5, 0, 1); wu.uMid.value.copy(cam.position).lerp(target, clamp(z * .42 / dist, 0, .6)); rg.instanceCount = low ? FALL / 3 : FALL; }
    const q = live.filter(e => e.kind === 'tremor' && t < e.to).pop(); if (stale) fill(); return { weather: w?.kind || null, shake: q && !still ? clamp((q.to - t) / Math.min(2, q.to - q.t), 0, 1) * Math.min(1, (t - q.t) * 4) : 0 };
  }
  const stop = kind => { for (const e of live) if (!kind || e.kind === kind) puffs(e.id, null); live = kind ? live.filter(e => e.kind !== kind) : []; };
  // Where fires burn, so that the ground round them can be lit after dark.
  const flames = () => [...sources.values()].flatMap(o => o.list.filter(p => p.what === 'flame' || p.what === 'fire').map(p => [p.x, p.z, p.what === 'fire' ? 9 : 4.5, 1]));
  return { flames, puffs, start, tick, stop, clear() { stop(); sources.clear(); stale = true; } };
}
