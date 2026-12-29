// The ground, its cut sides, and the water. The land is cut into squares, each drawn finely when near and with far fewer
// triangles when distant. Colour and light come from pictures of the whole map, so nothing jumps when the detail changes.
import * as THREE from '../../vendor/three.module.min.js';
import { N, REGIONS, MAXDEPTH } from '../data.js';
import { at, slopeAt, BIOMES } from '../geology.js';
import { hash, noise, clamp } from '../rng.js';
import { U, HASH, extend, up, down, col } from './kit.js';

const PIECE = 32, STEPS = [.5, 1, 2], FLOOR = -down(MAXDEPTH) * .62;
const TINT = BIOMES.map(b => [REGIONS[b].low, REGIONS[b].high, REGIONS[b].rock].map(col)), bed = col('#d8c594'), deep = col('#5d7f7c');
export const spills = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));   // x, z, radius, strength

function picture(d, w, o = {}) { const t = new THREE.DataTexture(d, w, w, THREE.RGBAFormat, o.type || THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }

export function makeLand(world, rel, ways, drape) {
  const R = 2, W = N * R, Z = new Float32Array(W * W), { h, lift } = rel, half = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) Z[y * W + x] = lift((x + .5) / R - .5, (y + .5) / R - .5);
  const nd = new Uint16Array(W * W * 4); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const k = y * W + x, a = x ? k - 1 : k, b = x < W - 1 ? k + 1 : k, c = y ? k - W : k, d = y < W - 1 ? k + W : k, u = Z[a] - Z[b], v = Z[c] - Z[d], l = 1 / Math.hypot(u, 1, v); nd[k * 4] = half(u * l); nd[k * 4 + 1] = half(l); nd[k * 4 + 2] = half(v * l); nd[k * 4 + 3] = half(h((x + .5) / R - .5, (y + .5) / R - .5)); }
  // Hollows get less of the sky than ridges do. The difference from the average height nearby stands in for that.
  let blur = Float32Array.from(world.height); for (const s of [1, N]) { const o = new Float32Array(N * N); for (let i = 0; i < N * N; i++) { let v = 0, n = 0; const p = s === 1 ? i % N : i / N | 0; for (let k = -4; k <= 4; k++) if (p + k >= 0 && p + k < N) { v += blur[i + k * s]; n++; } o[i] = v / n; } blur = o; }
  const base = new Uint8Array(N * N * 4), kind = new Uint8Array(N * N * 4), t = new THREE.Color(), out = new THREE.Color(), coast = BIOMES.indexOf('coast');
  for (let i = 0; i < N * N; i++) {
    const z = world.height[i], x = i % N, y = i / N | 0, S = world.share, n = noise(x / 3, y / 3, 11) * .4 + noise(x / 11, y / 11, 12) * .6, steep = clamp((slopeAt(world, i) - .15) * 4, 0, .8);
    if (z < 2) out.copy(bed).lerp(deep, clamp(-z / 90, 0, 1)); else { out.setRGB(0, 0, 0); TINT.forEach(([a, b, rock], k) => { const q = S[k][i]; if (q < .01) return; t.copy(a).lerp(b, clamp(z / REGIONS[BIOMES[k]].relief * .8 + n * .4, 0, 1)).lerp(rock, steep); out.r += t.r * q; out.g += t.g * q; out.b += t.b * q; }); if (z < 8) out.lerp(bed, .75 * S[coast][i]); }
    out.multiplyScalar(z < 2 ? 1 : clamp(1 + (z - blur[i]) * .011, .7, 1.16)).convertLinearToSRGB(); base.set([clamp(out.r, 0, 1) * 255, clamp(out.g, 0, 1) * 255, clamp(out.b, 0, 1) * 255, 255], i * 4); for (let k = 0; k < 4; k++) kind[i * 4 + k] = S[k][i] * 255;
  }
  const maps = { uBase: { value: picture(base, N, { srgb: true }) }, uForm: { value: picture(nd, W, { type: THREE.HalfFloatType }) }, uKind: { value: picture(kind, N) }, uWays: { value: ways.tex }, uDrape: { value: drape }, uDrapeA: { value: 1 }, uSpill: { value: spills } };

  const mat = new THREE.MeshLambertMaterial({ transparent: false }); mat.defines = { FINE: 1 };
  extend(mat, { ...maps, uGrain: U.grain, uTime: U.time, uNight: U.night, uXray: U.xray, uWhite: U.white }, {
    common: 'attribute float cut; varying float vCut; varying vec3 vP;', 'only:beginnormal_vertex': 'vec3 objectNormal=vec3(0.,1.,0.);', begin_vertex: 'vCut=cut; vP=(modelMatrix*vec4(position,1.)).xyz;',
  }, {
    common: `varying float vCut; varying vec3 vP; uniform sampler2D uBase,uForm,uKind,uWays,uDrape,uGrain; uniform float uTime,uNight,uXray,uWhite,uDrapeA; uniform vec4 uSpill[4]; vec3 gN; float gWet=0.;\n${HASH}
      vec3 strata(float y, vec2 p){ float w=texture2D(uGrain,p*.011).r*1.1, a=texture2D(uGrain,vec2(.21,(y+w)*.043)).r, b=texture2D(uGrain,vec2(.63,(y+w)*.21)).g; return vec3(a,b,w); }`,
    color_fragment: `
      vec2 q=vP.xz, uvw=(q+.5)/${N}.; vec4 form=texture2D(uForm,uvw), kind=texture2D(uKind,uvw), way=texture2D(uWays,uvw); gN=normalize(form.xyz); float dist=length(vViewPosition), high=form.w;
      bool side=vCut>.0001; if(way.a>.8&&high>1.&&!side) discard;
      if(side){ if(uXray>.02) discard; vec3 s=strata(vP.y,vec2(q.x+q.y)); float f=smoothstep(.6,-14.,vP.y); vec3 c=mix(vec3(.30,.19,.115),vec3(.62,.46,.29),s.x*1.25-.1); c=mix(c,vec3(.42,.40,.38),smoothstep(.35,.7,f)*.75); c*=.72+.5*s.y; diffuseColor.rgb=c*(1.-.62*f)*(1.-.35*step(vCut,.012)); gN=normalize(cross(dFdx(vP),dFdy(vP))); }
      else {
        vec3 c=texture2D(uBase,uvw).rgb; float n1=texture2D(uGrain,q*.031).r, n2=texture2D(uGrain,q*.23).r, close=1.-smoothstep(25.,95.,dist), flat1=smoothstep(.86,.985,gN.y), dry=smoothstep(1.,4.,high);
        c*=.86+.28*n1; 
        #ifdef FINE
          float n3=texture2D(uGrain,q*1.3).g; c*=1.+(n2-.5)*.34*mix(.45,1.,close)+(n3-.5)*.3*close;
        #endif
        float bare=(1.-smoothstep(.83,.955,gN.y))*dry; vec3 s=strata(vP.y*2.3,q); 
        vec3 rock=mix(vec3(.30,.27,.24),vec3(.55,.50,.43),s.x); rock=mix(rock,mix(vec3(.47,.17,.075),vec3(.86,.55,.31),smoothstep(.2,.75,s.x)),kind.g); rock=mix(rock,vec3(.27,.30,.33)*(.7+s.x),kind.b); c=mix(c,rock*(.7+.55*s.y),bare*.82);
        // Sand blown into dunes, only on the flatter desert
        float erg=kind.g*flat1*dry*smoothstep(.42,.62,texture2D(uGrain,q*.0085+.3).r); if(erg>.02){ vec2 g=texture2D(uGrain,q*.055).ba-.5; float a=dot(q,vec2(1.6,.9))+n1*7., r=sin(a*2.1); gN=normalize(gN+erg*vec3(cos(a*2.1)*.15+g.x*.5,0.,cos(a*2.1)*.08+g.y*.5)); c=mix(c,vec3(.83,.60,.33)*(.95+.08*r),erg*.75); }
        // Snow lies on level ground in the north, and everywhere for a while when it falls
        float lie=smoothstep(.35,.62,kind.b*(.55+.75*n1)+high*.0012-.12)*smoothstep(.8,.93,gN.y+n2*.05)*dry; lie=max(lie,uWhite*smoothstep(.7,.95,gN.y)*dry*smoothstep(1.-uWhite,1.3-uWhite,n2+.35)); c=mix(c,vec3(.86,.90,.95)*(.93+.1*n2),lie*.95);
        // Fields
        float fm=way.b*(1.-lie); if(fm>.2){ vec2 r=mat2(.94,.34,-.34,.94)*q, size=vec2(2.5,1.75), id=floor(r/size), f=fract(r/size)*size; float k=hsh(id+7.), on=smoothstep(.28,.42,fm+hsh(id+31.)*.5-.32), m=hsh(id+3.);
          vec3 crop=m<.26?vec3(.80,.62,.22):m<.5?vec3(.27,.42,.12):m<.68?vec3(.36,.24,.14):m<.86?vec3(.49,.57,.20):vec3(.76,.69,.38); vec2 e=min(f,size-f); float edge=min(e.x,e.y), row=sin((k>.5?f.x:f.y)*42.);
          float ring=length(f-size*.5); if(k>.82){ crop=mix(vec3(.62,.52,.30),crop,smoothstep(.80,.76,ring)); row=sin(ring*42.); } crop*=(.92+.16*n2)*(1.+row*.1*(1.-smoothstep(14.,42.,dist))); c=mix(c,mix(vec3(.17,.25,.09),crop,smoothstep(.03,.09,edge)),on*.92); }
        // Streams: water, dry washes in the desert, ice in the north
        float aw=fwidth(way.g)+.02, st=smoothstep(.5-aw,.5+aw,way.g), bank=smoothstep(.12,.5,way.g); c=mix(c,mix(c*vec3(.72,.86,.60),vec3(.80,.63,.41),kind.g),bank*.6*dry); vec3 run=mix(vec3(.10,.27,.31),vec3(.72,.55,.35),smoothstep(.3,.7,kind.g)); run=mix(run,vec3(.62,.76,.82),smoothstep(.4,.7,kind.b)*.8); c=mix(c,run,st*dry); gWet=st*dry*(1.-smoothstep(.3,.6,kind.g));
        // Bare earth round the sites, then roads over everything
        float worn=smoothstep(.12,.42,way.a+(n2-.5)*.16)*dry; c=mix(c,mix(vec3(.40,.33,.235),vec3(.66,.47,.28),kind.g)*(.85+.3*n2),worn*.8);
        float ar=fwidth(way.r)+.015, rd=smoothstep(.5-ar,.5+ar,way.r)*step(.5,high); c=mix(c,mix(c*.8,vec3(.64,.57,.44),.35),smoothstep(.25,.5,way.r)*.6*step(.5,high)); c=mix(c,mix(vec3(.43,.365,.285),vec3(.60,.46,.31),kind.g*.6)*(.92+.16*n2),rd);
        for(int k=0;k<4;k++){ vec4 p=uSpill[k]; if(p.w>0.){ float d=length(q-p.xy)-p.z+(n2-.5)*2.2; float o=smoothstep(.25,-.15,d)*p.w; c=mix(c,vec3(.022,.017,.015),o*.96); gWet=max(gWet,o); } }
        c*=1.-.24*smoothstep(.52,.70,texture2D(uGrain,q*.0062+uTime*vec2(.0011,.0005)).r)*(1.-uNight);   // the shadows of clouds
        // Under water the light fades with depth, sooner at the red end
        float wd=max(0.,-high); c*=exp(-wd*vec3(.045,.018,.014)*(1.-uXray)); if(high<1.&&high>-40.) c*=1.+.35*smoothstep(.55,.75,texture2D(uGrain,q*.33+uTime*.01).r*.5+texture2D(uGrain,q*.29-uTime*.012).r*.5)*(1.-smoothstep(4.,40.,wd));
        diffuseColor.rgb=c;
      }`,
    'only:normal_fragment_begin': 'float faceDirection=1.; vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;',
    // Leases and scans go on last, so that their colours are the same in any light. Below ground the land thins to glass with contour lines.
    colorspace_fragment: `
      { vec3 V=normalize(cameraPosition-vP); if(gWet>.01) gl_FragColor.rgb+=gWet*vec3(.55,.68,.74)*pow(1.-max(0.,V.y),3.)*.6*(1.-uNight*.8);
        if(uXray>.001){ float m=high/25., e=abs(fract(m-.5)-.5)/max(fwidth(m),1e-4), ln=1.-smoothstep(.6,1.5,e), big=step(.5,1.-abs(fract(m/4.+.5)*2.-1.)*2.5+.0); float shore=1.-smoothstep(.0,1.6,abs(high)/max(fwidth(high),1e-4));
          float road2=smoothstep(.45,.55,way.r); vec3 ink=mix(vec3(.25,.55,.60),vec3(.75,.92,.92),big); float rim=pow(1.-abs(dot(V,gN)),2.5);
          float a=.10+.22*rim+ln*(.10+.22*big)*(1.-smoothstep(90.,260.,dist))+shore*.5+road2*.16; vec3 thin=mix(gl_FragColor.rgb*.8,ink,clamp(ln*.8+shore,0.,1.)); gl_FragColor=mix(gl_FragColor,vec4(thin,min(a,.8)),uXray); }
        if(vCut<.0001){ vec4 d=texture2D(uDrape,uvw)*uDrapeA; float la=gl_FragColor.a*(1.-d.a), al=la+d.a; gl_FragColor=vec4((gl_FragColor.rgb*la+d.rgb)/max(al,.001),al); } }`,
  });

  const group = new THREE.Group(), index = STEPS.map(s => { const n = PIECE / s, w = n + 3, ix = []; for (let b = 0; b <= n + 1; b++) for (let a = 0; a <= n + 1; a++) { const q = b * w + a; ix.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } return new THREE.BufferAttribute(new Uint16Array(ix), 1); });
  // One square of land. Its edges are turned down so that no gap shows between fine and coarse neighbours, and at the edge
  // of the map they run right down to become the cut face, which therefore always meets the ground exactly.
  function piece(x0, y0, k) {
    const step = STEPS[k], n = PIECE / step, pos = [], cut = [];
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) {
      const x = Math.min(N - 1, x0 + clamp(a, 0, n) * step), y = Math.min(N - 1, y0 + clamp(b, 0, n) * step), off = a < 0 || b < 0 || a > n || b > n, rim = off && ((a < 0 && x0 === 0) || (b < 0 && y0 === 0) || (a > n && x0 + PIECE >= N) || (b > n && y0 + PIECE >= N));
      pos.push(x - x0 - PIECE / 2, rim ? FLOOR : lift(x, y) - (off ? step * .5 + .1 : 0), y - y0 - PIECE / 2); cut.push(rim ? 1 : 0);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('cut', new THREE.Float32BufferAttribute(cut, 1)); g.setIndex(index[k]); return g;
  }
  for (let y = 0; y < N; y += PIECE) for (let x = 0; x < N; x += PIECE) { const L = new THREE.LOD(); STEPS.forEach((_, k) => { const m = new THREE.Mesh(piece(x, y, k), mat); m.receiveShadow = true; m.renderOrder = 3; L.addLevel(m, 0); }); L.position.set(x + PIECE / 2, 0, y + PIECE / 2); group.add(L); }
  const ranges = low => { group.children.forEach(L => L.levels && [0, low ? 0 : 44, low ? 60 : 105].forEach((d, k) => { L.levels[k].distance = d; })); const f = low ? {} : { FINE: 1 }; if (!!mat.defines.FINE === low) { mat.defines = f; mat.needsUpdate = true; } };

  // ---- Water ----
  const sea = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...maps, uGrain: U.grain, uTime: U.time, uNight: U.night, uXray: U.xray, uSun: U.sun, uSunCol: U.sunCol, uHaze: U.haze },
    vertexShader: 'varying vec3 vP; varying float vEdge; attribute float edge;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vP=position; vEdge=edge; vec4 mvPosition=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `varying vec3 vP; varying float vEdge; uniform sampler2D uForm,uKind,uGrain,uDrape; uniform float uTime,uNight,uXray,uDrapeA; uniform vec3 uSun,uSunCol,uHaze; uniform vec4 uSpill[4];
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec2 uvw=(vP.xz+.5)/${N}.; float d=-texture2D(uForm,uvw).w, cold=texture2D(uKind,uvw).b, light=1.-uNight*.72; if(vEdge<.5&&d<-2.5) discard;
        if(vEdge>.5){ vec3 C=cameraPosition; if(vEdge<1.5?C.z>0.:vEdge<2.5?C.z<${N - 1}.:vEdge<3.5?C.x>0.:C.x<${N - 1}.) discard; float f=smoothstep(0.,-3.,vP.y); gl_FragColor=vec4(mix(vec3(.13,.45,.52),vec3(.03,.20,.29),f)*light,mix(.72,.18,uXray)); }
        else { vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP), calm1=1./(1.+dist*.022);
          vec2 g=texture2D(uGrain,vP.xz*.052+uTime*vec2(.006,.004)).ba+texture2D(uGrain,vP.xz*.13+uTime*vec2(-.009,.007)).ba-1.; vec2 g2=texture2D(uGrain,vP.xz*.6+uTime*vec2(.02,-.013)).ba-.5; 
          float ice=smoothstep(.45,.6,cold)*smoothstep(-1.,1.,d); vec3 n=normalize(vec3((g*.34+g2*.3*calm1)*(1.-ice*.95),1.).xzy);
          float t=1.-exp(-max(d,0.)*.035); vec3 c=mix(vec3(.27,.68,.67),vec3(.055,.33,.45),t); c*=.9+.35*n.x+.1*smoothstep(.5,.8,texture2D(uGrain,vP.xz*.012).r); float fr=.03+.97*pow(1.-max(dot(n,V),0.),5.); c=mix(c,uHaze,min(fr,.75)*.8);
          float sp=pow(max(dot(n,normalize(V+uSun)),0.),240.); c+=uSunCol*sp*.55; c*=light;
          float w=texture2D(uGrain,vP.xz*.21+uTime*.01).r, open=.25+.75*texture2D(uKind,uvw).a, foam=open*(smoothstep(.62,.8,sin(d*.62-uTime*.9+w*7.)*.5+.5+.35*(w-.5))*smoothstep(13.,1.5,d)*.55+smoothstep(2.6,.2,d+w*2.)*.8); c=mix(c,vec3(.93,.97,.97)*light,clamp(foam,0.,1.)*(1.-ice));
          float a=clamp(.38+t*.6+foam*.5,0.,.96)*smoothstep(-1.6,.4,d); float crack=smoothstep(.03,.0,abs(texture2D(uGrain,vP.xz*.045).r-.5)); c=mix(c,(vec3(.72,.85,.90)-crack*.22)*light,ice*.92); a=mix(a,.96*smoothstep(-1.,.5,d),ice);
          for(int k=0;k<4;k++){ vec4 p=uSpill[k]; if(p.w>0.){ float e=length(vP.xz-p.xy)-p.z*1.5+(w-.5)*4.; float o=smoothstep(.5,-.4,e)*p.w; vec3 oil=mix(vec3(.03,.025,.03),.5+.5*cos(6.28*(vec3(0.,.33,.67)+w*2.5+dot(n.xz,vec2(1.))*2.)),.22); c=mix(c,oil,o*.9); a=max(a,o); } }
          gl_FragColor=vec4(c,a*mix(1.,.25,uXray)); vec4 dr=texture2D(uDrape,uvw)*uDrapeA; float la=gl_FragColor.a*(1.-dr.a), al=la+dr.a; gl_FragColor=vec4((gl_FragColor.rgb*la+dr.rgb)/max(al,.001),al); }
        #include <fog_fragment>
      }` });   // colours here are already as the screen shows them
  // A flat sheet, and an upright one wherever the edge of the map cuts through water. That one shows only from outside.
  const E = N - 1, wp = [0, 0, 0, 0, 0, E, E, 0, 0, E, 0, 0, 0, 0, E, E, 0, E], we = [0, 0, 0, 0, 0, 0]; for (const [f, side] of [[k => [k, 0], 1], [k => [k, E], 2], [k => [0, k], 3], [k => [E, k], 4]]) for (let k = 0; k < E; k++) { const [a, b] = f(k), [c, d] = f(k + 1), p = world.height[at(a, b)], q = world.height[at(c, d)]; if (p >= 0 && q >= 0) continue; const y0 = Math.min(0, up(p)), y1 = Math.min(0, up(q)); wp.push(a, 0, b, a, y0, b, c, 0, d, c, 0, d, a, y0, b, c, y1, d); we.push(side, side, side, side, side, side); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('edge', new THREE.Float32BufferAttribute(we, 1)); const water = new THREE.Mesh(wg, sea); water.renderOrder = 4; water.frustumCulled = false; group.add(water);

  function under(v) { const on = v > 0; if (mat.transparent !== on) { mat.transparent = on; mat.depthWrite = !on; mat.needsUpdate = true; } maps.uDrapeA.value = 1 - .5 * v; }
  function dispose() { group.traverse(o => o.geometry?.dispose()); mat.dispose(); sea.dispose(); for (const k of ['uBase', 'uForm', 'uKind']) maps[k].value.dispose(); }
  return { group, ranges, under, dispose };
}
