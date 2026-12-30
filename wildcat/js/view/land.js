// The ground, the country beyond the map, and the water. The land is cut into squares, each drawn finely when near and with far
// fewer triangles when distant. Colour and light come from pictures of the whole map, so nothing jumps when the detail changes.
import * as THREE from '../../vendor/three.module.min.js';
import { N, REGIONS } from '../data.js';
import { at, slopeAt, BIOMES } from '../geology.js';
import { hash, noise, fbm, clamp } from '../rng.js';
import { U, HASH, extend, up, step as smooth, col } from './kit.js';

const PIECE = 32, STEPS = [.5, 1, 2];
// Colours of the ground in each country: low, on the slopes, high, in patches, bare rock.
const TINT = [['#5d8c3f', '#7f9f4a', '#b5b068', '#97925a', '#8f8a72'], ['#dfbd88', '#cf9d68', '#b67850', '#a37a58', '#9b5a3c'], ['#75855a', '#9a9a6c', '#a59d8b', '#8a7a5c', '#7e868c'], ['#5a9348', '#7fa552', '#b0aa6a', '#6d8a42', '#87857c']].map(a => a.map(col)), bed = col('#dcc99a'), deep = col('#5d7f7c');
const OUT = 1000;   // how far the country beyond the map is drawn
// Beyond the map: a fine line where it ends, then a haze that thickens until land and sky are one.
const MIST = `{ vec2 o=max(-vP.xz,vP.xz-${N - 1}.); float d=max(o.x,o.y), run=o.x>o.y?vP.z:vP.x, px1=fwidth(d); gl_FragColor.rgb=mix(gl_FragColor.rgb,uHaze,max(.62*smoothstep(-10.,260.,d),max(smoothstep(150.,620.,d),smoothstep(480.,900.,length(cameraPosition-vP))))); gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.),(1.-smoothstep(.07,.07+px1,abs(d-.35)))*step(.45,fract(run*.5))*.34*min(1.,.12/px1)*(1.-uNight*.6)); }`;
export const spills = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));   // x, z, radius, strength

function picture(d, w, o = {}) { const t = new THREE.DataTexture(d, w, w, THREE.RGBAFormat, o.type || THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }

// A tile of close-up detail. r: blades of grass, g: soil and stones, b: cracked rock, a: crusted snow.
let tile = null; function detail() {
  if (tile) return tile; const S = 512, a = [0, 1, 2, 3].map(() => new Float32Array(S * S)), w = v => ((v % S) + S) % S, d = new Uint8Array(S * S * 4);
  const wave = (x, y, n, s, m = n) => { const u = x * n / S, v = y * m / S, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), i1 = (i + 1) % n, j1 = (j + 1) % m; return (hash(i, j, s) * (1 - p) + hash(i1, j, s) * p) * (1 - q) + (hash(i, j1, s) * (1 - p) + hash(i1, j1, s) * p) * q; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, n = wave(x, y, 9, 1), m = wave(x, y, 23, 2), f = hash(x, y, 3); a[0][k] = .22 + n * .2; a[1][k] = .34 + m * .22 + n * .12 + f * .1; const r = Math.abs(wave(x, y, 7, 4) + m * .35 - .67), q = Math.abs(wave(x, y, 17, 5) + f * .06 - .5); a[2][k] = .3 + Math.min(1, r * 5) * .4 + Math.min(1, q * 5) * .25; a[3][k] = .42 + wave(x, y, 7, 6, 31) * .3 + wave(x, y, 40, 7) * .14 + f * .12; }
  for (let k = 0; k < 15000; k++) { let x = hash(k, 1, 8) * S, y = hash(k, 2, 8) * S, t = (hash(k, 3, 8) - .5) * 2 - 1.57, b = .4 + .6 * hash(k, 4, 8); const n = 4 + hash(k, 5, 8) * 8 | 0, c = (hash(k, 6, 8) - .5) * .14; for (let j = 0; j < n; j++) { const q = w(y | 0) * S + w(x | 0); a[0][q] = Math.max(a[0][q] * .6, b * (.45 + .55 * j / n)); x += Math.cos(t); y += Math.sin(t); t += c; } }
  for (let k = 0; k < 900; k++) { const x = hash(k, 1, 9) * S | 0, y = hash(k, 2, 9) * S | 0, r = .8 + hash(k, 3, 9) ** 5 * 5, b = .5 + hash(k, 4, 9) * .35, e = Math.ceil(r); for (let v = -e; v <= e; v++) for (let u = -e; u <= e; u++) { const l = Math.hypot(u, v * 1.25) / r; if (l < 1) a[1][w(y + v) * S + w(x + u)] = b + (1 - l) * .2; else if (l < 1.35) a[1][w(y + v) * S + w(x + u)] *= .9; } }
  for (let k = 0; k < S * S; k++) for (let c = 0; c < 4; c++) d[k * 4 + c] = clamp(a[c][k], 0, 1) * 255;
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return tile = t;
}

export function makeLand(world, rel, ways, drape) {
  const R = 2, W = N * R, Z = new Float32Array(W * W), { h, lift } = rel, half = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) Z[y * W + x] = lift((x + .5) / R - .5, (y + .5) / R - .5);
  const nd = new Uint16Array(W * W * 4); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const k = y * W + x, a = x ? k - 1 : k, b = x < W - 1 ? k + 1 : k, c = y ? k - W : k, d = y < W - 1 ? k + W : k, u = Z[a] - Z[b], v = Z[c] - Z[d], l = 1 / Math.hypot(u, 1, v); nd[k * 4] = half(u * l); nd[k * 4 + 1] = half(l); nd[k * 4 + 2] = half(v * l); nd[k * 4 + 3] = half(h((x + .5) / R - .5, (y + .5) / R - .5)); }
  // Hollows get less of the sky than ridges do. The difference from the average height nearby stands in for that.
  let blur = Float32Array.from(world.height); for (const s of [1, N]) { const o = new Float32Array(N * N); for (let i = 0; i < N * N; i++) { let v = 0, n = 0; const p = s === 1 ? i % N : i / N | 0; for (let k = -4; k <= 4; k++) if (p + k >= 0 && p + k < N) { v += blur[i + k * s]; n++; } o[i] = v / n; } blur = o; }
  // The colour of open ground at a place, before any detail. q: how much of each country is there.
  const base = new Uint8Array(N * N * 4), kind = new Uint8Array(N * N * 4), t = new THREE.Color(), out = new THREE.Color(), coast = BIOMES.indexOf('coast'), S = world.share;
  function tint(x, y, z, steep, q) {
    if (z < 2) return out.copy(bed).lerp(deep, clamp(-z / 90, 0, 1));
    const n = noise(x / 3, y / 3, 11) * .35 + noise(x / 11, y / 11, 12) * .65, m = smooth(.05, .5, noise(x / 6.3, y / 6.3, 14) * .7 + noise(x / 2.1, y / 2.1, 15) * .3); out.setRGB(0, 0, 0);
    TINT.forEach(([low, mid, high, patch, rock], k) => { const s = q(k); if (s < .01) return; const f = clamp(z / REGIONS[BIOMES[k]].relief * .75 + n * .62, 0, 1) * 2; t.copy(f < 1 ? low : mid).lerp(f < 1 ? mid : high, f < 1 ? f : f - 1).lerp(patch, m * .5).lerp(rock, steep); out.r += t.r * s; out.g += t.g * s; out.b += t.b * s; });
    if (z < 8) out.lerp(bed, .8 * q(coast)); return out;
  }
  for (let i = 0; i < N * N; i++) {
    const z = world.height[i]; tint(i % N, i / N | 0, z, clamp((slopeAt(world, i) - .15) * 4, 0, .8), k => S[k][i]).multiplyScalar(z < 2 ? 1 : clamp(1 + (z - blur[i]) * .011, .7, 1.16)).convertLinearToSRGB();
    base.set([clamp(out.r, 0, 1) * 255, clamp(out.g, 0, 1) * 255, clamp(out.b, 0, 1) * 255, 255], i * 4); for (let k = 0; k < 4; k++) kind[i * 4 + k] = S[k][i] * 255;
  }
  const maps = { uBase: { value: picture(base, N, { srgb: true }) }, uForm: { value: picture(nd, W, { type: THREE.HalfFloatType }) }, uKind: { value: picture(kind, N) }, uWays: { value: ways.tex }, uMarks: { value: ways.marks }, uTile: { value: detail() }, uDrape: { value: drape }, uDrapeA: { value: 1 }, uSpill: { value: spills }, uPaved: { value: 1 } };

  // One shader for the land on the map and, with OUT set, for the country beyond it, which has its colours in its corners instead of in pictures.
  const skin = defines => { const m = new THREE.MeshLambertMaterial(); m.defines = defines; return extend(m, { ...maps, uGrain: U.grain, uTime: U.time, uNight: U.night, uXray: U.xray, uWhite: U.white, uSun: U.sun, uSunCol: U.sunCol, uHaze: U.haze }, {
    common: 'varying vec3 vP;\n#ifdef OUT\nattribute vec4 tone,land; attribute vec3 kin; varying vec4 vTone,vLand; varying vec3 vKin;\n#endif', 'only:beginnormal_vertex': 'vec3 objectNormal=vec3(0.,1.,0.);', begin_vertex: 'vP=(modelMatrix*vec4(position,1.)).xyz;\n#ifdef OUT\nvTone=tone; vLand=land; vKin=kin;\n#endif',
  }, {
    common: `varying vec3 vP; uniform sampler2D uBase,uForm,uKind,uWays,uMarks,uDrape,uGrain,uTile; uniform float uTime,uNight,uXray,uWhite,uDrapeA,uPaved; uniform vec3 uSun,uSunCol,uHaze; uniform vec4 uSpill[4]; vec3 gN,gW; float gWet=0.;\n${HASH}
      #ifdef OUT
        varying vec4 vTone,vLand; varying vec3 vKin;
      #endif
      vec3 strata(float y, vec2 p){ float w=texture2D(uGrain,p*.011).r*1.1, a=texture2D(uGrain,vec2(.21,(y+w)*.043)).r, b=texture2D(uGrain,vec2(.63,(y+w)*.21)).g; return vec3(a,b,w); }`,
    color_fragment: `
      vec2 q=vP.xz, uvw=(q+.5)/${N}.; float dist=length(vViewPosition);
      #ifdef OUT
        if(hsh(gl_FragCoord.xy)<uXray) discard; float past=max(max(-q.x,q.x-191.),max(-q.y,q.y-191.)), thin=1.-smoothstep(55.,100.,past); vec4 form=vLand, kind=vec4(1.-vKin.x-vKin.y-vKin.z,vKin), way=vec4(0.); vec3 c=vTone.rgb; if(kind.r>.3&&dist<420.) way.b=kind.r*smoothstep(.50,.66,texture2D(uGrain,q*.0071+.15).r)*(1.-smoothstep(.10,.3,vTone.a))*smoothstep(.96,.99,vLand.y)*(1.-smoothstep(300.,420.,dist)); if(past<60.) way.g=texture2D(uWays,uvw).g*(1.-smoothstep(12.,60.,past));   // streams run on for a while
      #else
        const float thin=1.; vec4 form=texture2D(uForm,uvw), kind=texture2D(uKind,uvw), way=texture2D(uWays,uvw); vec3 c=texture2D(uBase,uvw).rgb;
      #endif
      gN=normalize(form.xyz); gW=vec3(0.,1.,0.); float high=form.w;
      #ifndef OUT
        if(way.a>.8&&high>1.) discard;
      #endif
      if(high<-45.) c*=exp(high*vec3(.045,.018,.014)*(1.-uXray)); else {
        vec4 g1=texture2D(uGrain,q*.031), g2=vec4(.5); if(dist<220.) g2=texture2D(uGrain,q*.23); float n0=texture2D(uGrain,q*.0093+.4).r, n1=mix(g1.r,n0,.6*smoothstep(110.,260.,dist)), n2=mix(g2.r,.5,smoothstep(90.,220.,dist)), close=1.-smoothstep(16.,60.,dist), mid=1.-smoothstep(60.,210.,dist), flat1=smoothstep(.86,.985,gN.y), dry=smoothstep(1.,4.,high), sand=kind.g;
        // Broad drifts of colour, warm where it is dry and deep green or red where it is not
        c*=mix(vec3(.76,.88,.80),vec3(1.12,1.10,1.06),smoothstep(.25,.75,n0*.55+n1*.45)); float soil=smoothstep(.56,.74,n2*.62+n1*.42)*dry*(1.-.6*sand); 
        vec2 q2=mat2(.8,.6,-.6,.8)*q; vec4 t2=vec4(.46); if(thin>0.) t2=mix(t2,texture2D(uTile,q2*.047),thin); vec4 t1=t2, tb=t2;
        #ifdef FINE
          if(dist<62.){ t1=texture2D(uTile,q*.29); tb=texture2D(uTile,q*.29+uSun.xz*.0045); }
        #endif
        float beach=kind.a*(1.-smoothstep(3.,9.,high+n2*3.)), bare=(1.-smoothstep(.80,.935,gN.y+(n2-.5)*.10))*dry;
        float lie=smoothstep(.44,.58,kind.b*(.32+.92*mix(n1,n0,.45))+high*.0012-.10+(n2-.5)*.14)*smoothstep(.78,.91,gN.y+(n2-.5)*.09)*dry; lie=max(lie,uWhite*smoothstep(.7,.95,gN.y)*dry*smoothstep(1.-uWhite,1.3-uWhite,n2+.35));
        c=mix(c,c*mix(vec3(.86,.74,.60),vec3(.92,.80,.72),sand),soil*.75);
        // What the ground is made of here decides which close-up it gets: grass, soil, rock or snow
        float rough=max(max(soil,sand),max(beach,1.-dry)); vec4 mixt=vec4(1.-rough,rough,0.,0.); mixt=mix(mixt,vec4(0.,0.,1.,0.),bare); mixt=mix(mixt,vec4(0.,0.,0.,1.),lie);
        if(bare>.01&&lie<.98){ vec3 s=strata(vP.y*1.6,q); vec3 rock=mix(vec3(.27,.245,.21),vec3(.56,.51,.43),s.x); rock=mix(rock,mix(vec3(.33,.13,.07),vec3(.72,.43,.25),smoothstep(.2,.75,s.x)),sand); rock=mix(rock,vec3(.27,.30,.33)*(.7+s.x),kind.b); float crag=thin>0.?texture2D(uTile,vec2(q.x+q.y,vP.y*1.7+q.x*.3)*.12).b:.6; rock*=smoothstep(.30,.95,crag)*.66+.14; bare*=smoothstep(.13,.24,bare+crag*.5-.42); c=mix(c,rock*mix(.85+.3*s.y,.45+1.05*s.y,sand),bare*.95); }
        // Sand blown into dunes on the flatter desert, with ripples close by
        float erg=sand*flat1*dry; if(erg>.02) erg*=smoothstep(.42,.62,texture2D(uGrain,q*.0085+.3).r); if(erg>.02){ vec2 g=texture2D(uGrain,q*.055).ba-.5; float a=dot(q,vec2(1.6,.9))+n1*7., r=sin(a*2.1), rp=dot(q,vec2(9.5,6.))*2.4+n1*26.+n2*9.; float near=erg*(1.-smoothstep(10.,34.,dist)); gN=normalize(gN+erg*vec3(cos(a*2.1)*.17+g.x*.5,0.,cos(a*2.1)*.09+g.y*.5)+near*cos(rp)*vec3(.20,0.,.12)); c=mix(c,vec3(.86,.63,.35)*(.93+.10*r+.05*near*sin(rp)),erg*.8); mixt=mix(mixt,vec4(0.,.35,0.,.0),erg); }
        // Snow lies on level ground in the north, and everywhere for a while when it falls. Wind combs it, and shade turns it blue
        if(lie>.01){ float comb=.5; if(thin>0.) comb=texture2D(uTile,vec2(dot(q,vec2(.94,.34))*.05,dot(q,vec2(-.34,.94))*.16)).a; gN=normalize(gN+lie*vec3(g1.b-.5,0.,g1.a-.5)*.55*mid+lie*(comb-.6)*vec3(.0,0.,.7)*mid); c=mix(c,mix(vec3(.46,.57,.70),vec3(.76,.79,.82),smoothstep(.22,.74,n1*.62+comb*.42)),lie*.96); }
        // Beaches, wet and dark along the water
        if(beach>.01&&dry+high>.0){ c=mix(c,vec3(.80,.68,.46)*(.9+.2*n2),beach*.85); c*=1.-.42*beach*(1.-smoothstep(.2,1.9,high+(n2-.5)*1.2-.35*sin(uTime*.7+n1*20.))); }
        float farmed=0.;
        float fm=way.b*(1.-lie); if(fm>.2){ vec2 r=mat2(.94,.34,-.34,.94)*q, size=vec2(2.5,1.75), id=floor(r/size), f=fract(r/size)*size; float k=hsh(id+7.), on=smoothstep(.28,.42,fm+hsh(id+31.)*.5-.32), m=hsh(id+3.);
          vec3 crop=m<.26?vec3(.80,.60,.20):m<.5?vec3(.25,.42,.11):m<.68?vec3(.35,.23,.14):m<.86?vec3(.47,.57,.19):vec3(.76,.68,.37); vec2 e=min(f,size-f); float edge=min(e.x,e.y), row=sin((k>.5?f.x:f.y)*42.); crop*=.9+.2*hsh(id+77.);
          float ring=length(f-size*.5); if(k>.82){ crop=mix(vec3(.62,.52,.30),crop,smoothstep(.80,.76,ring)); row=sin(ring*42.); } crop*=(.90+.20*n2)*(1.+row*.14*(1.-smoothstep(14.,42.,dist))); c=mix(c,mix(vec3(.15,.23,.08),crop,smoothstep(.03,.075,edge+(t1.r-.5)*.03)),on*.94); farmed=on; }
        // The close-up itself: two sizes laid across each other so that neither is seen to repeat, and lit from the sun's side
        float k2=dot(t2,mixt), am=mix(1.,.45,max(lie,erg))*(1.-.45*farmed), k1=dot(t1,mixt), kb=dot(tb,mixt); c*=1.+(k2-.46)*.62*am*mix(.35,1.,mid);
        #ifdef FINE
          c*=1.+close*am*((k1-.46)*mix(.9,.62,mixt.x)+(k1-kb)*mix(1.1,.5,mixt.x)); c=mix(c,c*vec3(1.10,1.05,.80),close*mixt.x*(1.-farmed)*smoothstep(.5,.85,k1)*.5);
        #endif
        #ifdef OUT
          // Woods beyond the map, as treetops seen from afar
          if(vTone.a>.02&&past<100.){ vec2 tc=q*1.05, ti=floor(tc), to=vec2(hsh(ti+3.),hsh(ti+9.))-.5, tf=fract(tc)-.5-to*.62; float tr=.16+.15*hsh(ti+4.), dens=smoothstep(.20,.62,vTone.a+(n2-.5)*.25)*(1.-bare)*smoothstep(16.,44.,past), has=step(hsh(ti+17.),dens*.62), near1=1.-smoothstep(35.,95.,dist); vec3 leaf=mix(vec3(.13,.24,.06),vec3(.045,.13,.085),clamp(kind.b+kind.a*.5+to.x*.5*near1,0.,1.));
          c*=1.-.38*has*(1.-smoothstep(tr*.7,tr*1.1,length(tf+uSun.xz*.22)))*near1; c=mix(c,leaf*(1.+(dot(tf,uSun.xz)/tr*.6+to.y*.5)*near1),mix(dens*.42*thin,has*(1.-smoothstep(tr*.8,tr*.95,length(tf))),near1)); }
        #endif
        // Streams: water, dry washes in the desert, ice in the north
        float edge1=way.g+(n2-.5)*.10+(t2.g-.5)*.12*mid, aw=fwidth(way.g)+.012, st=smoothstep(.5-aw,.5+aw,edge1), bank=smoothstep(.10,.46,edge1), core=smoothstep(.5,.74,way.g), cold=smoothstep(.4,.7,kind.b);
        if(bank>.0){ float bar=smoothstep(.45,.6,n1+(n2-.5)*.5); c=mix(c,mix(c*vec3(.62,.80,.52),vec3(.80,.63,.41),sand),bank*.65*dry*(1.-lie*.8)); c=mix(c,mix(vec3(.56,.50,.38),vec3(.72,.79,.86),cold)*(.65+.7*t1.g),smoothstep(.30,.44,edge1)*mix(.35,.9,bar)*dry*(1.-sand)); c*=1.-.45*smoothstep(.40,.5,edge1)*(1.-st)*dry*(1.-lie);
          vec2 fl=texture2D(uGrain,q*.55+vec2(uTime*.035,-uTime*.022)).ba+texture2D(uGrain,q*.9-vec2(uTime*.03,uTime*.045)).ba-1.; float white=smoothstep(.62,.9,g2.g*.5+.5*texture2D(uGrain,q*1.7+uTime*.05).r+abs(fl.x)*.25)*(1.-core*.7);
          vec3 run=mix(vec3(.19,.31,.25),vec3(.02,.15,.22),core); run*=1.+fl.x*.45; run=mix(run,vec3(.60,.72,.74),white*.16*mid); run=mix(run,vec3(.72,.55,.35)*(.8+.4*t2.g),smoothstep(.3,.7,sand)); run=mix(run,mix(vec3(.55,.70,.78),vec3(.80,.88,.92),smoothstep(.4,.7,n2)),cold*.85); c=mix(c,run,st*dry); gWet=st*dry*(1.-smoothstep(.3,.6,sand)); gW=normalize(vec3(fl.x*.35*mid,1.,fl.y*.35*mid)*vec3(1.-cold*.9,1.,1.-cold*.9)); }
        #ifndef OUT
        // Bare earth round the sites, then roads over everything
        float worn=smoothstep(.12,.42,way.a+(n2-.5)*.22+(t2.g-.5)*.25)*dry; c=mix(c,mix(vec3(.42,.34,.24),vec3(.66,.47,.28),sand)*(.62+.55*t1.g+.3*n2),worn*.85*(1.-.5*lie));
        if(way.r>.12&&high>.5){ vec4 mk=texture2D(uMarks,uvw); float ar=min(fwidth(way.r),.2)+.012, off=abs(mk.r*255.-128.)/180., tar=smoothstep(.35,.65,mk.g), ed=way.r+(t2.g-.5)*.10*(1.-tar)+(n2-.5)*.06*(1.-tar), rd=smoothstep(.5-ar,.5+ar,ed), pix=fwidth(off)+.002; vec3 dirt=mix(mix(vec3(.47,.37,.25),vec3(.70,.50,.30),sand),vec3(.55,.52,.49),cold);
          c=mix(c,dirt*(.75+.5*t1.g),smoothstep(.20,.46,ed)*mix(.5,.7,tar)*(1.-.4*lie));
          vec3 tr=dirt*(.80+.42*t1.g); float rut=1.-smoothstep(.014,.030+pix,abs(off-.052)); tr=mix(tr,tr*.62,rut*mid); tr=mix(tr,mix(c,vec3(.30,.36,.14)*(.6+.8*t1.r),.7*(1.-max(sand,lie))),(1.-smoothstep(.012,.026+pix,off))*mid*.75);
          vec3 ta=mix(vec3(.175,.172,.17),vec3(.30,.265,.22),sand*.7)*(.86+.18*n2+.20*(t1.g-.4)); ta=mix(ta,ta*1.22,(1.-smoothstep(.0,.035,abs(off-.075)))*.6); ta=mix(dirt*(.72+.40*t1.g+.12*n2)*(1.-.35*rut*mid),ta,uPaved); float full=smoothstep(.80,.97,mk.a)*step(.95,uPaved);
          float dash=smoothstep(.56,.62,mk.b)*(1.-smoothstep(.009,.011+pix*1.2,off))*full; ta=mix(ta,vec3(.93,.78,.36),dash*.95*(1.-smoothstep(26.,80.,dist)));
          c=mix(c,mix(tr,ta,tar),rd); }
        #endif
        for(int k=0;k<4;k++){ vec4 p=uSpill[k]; if(p.w>0.){ float d=length(q-p.xy)-p.z+(n2-.5)*2.2; float o=smoothstep(.25,-.15,d)*p.w; c=mix(c,vec3(.022,.017,.015),o*.96); gWet=max(gWet,o); } }
        if(thin>0.) c*=1.-.20*thin*smoothstep(.52,.70,texture2D(uGrain,q*.0062+uTime*vec2(.0011,.0005)).r)*(1.-uNight);   // the shadows of clouds
        // Under water the light fades with depth, sooner at the red end
        float wd=max(0.,-high); if(high<1.){ c*=exp(-wd*vec3(.045,.018,.014)*(1.-uXray)); c*=1.+.35*smoothstep(.55,.75,texture2D(uGrain,q*.33+uTime*.01).r*.5+texture2D(uGrain,q*.29-uTime*.012).r*.5)*(1.-smoothstep(4.,40.,wd)); }
      }
      diffuseColor.rgb=c;`,
    'only:normal_fragment_begin': 'float faceDirection=1.; vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;',
    // Leases and scans go on last, so that their colours are the same in any light. Below ground the land thins to glass with contour lines.
    colorspace_fragment: `
      { vec3 V=normalize(cameraPosition-vP); if(gWet>.01){ gl_FragColor.rgb+=gWet*(uHaze*vec3(.62,.80,.98)*(.05+.42*pow(1.-max(0.,dot(V,gW)),3.))*(1.-uNight*.8)+uSunCol*pow(max(dot(gW,normalize(V+uSun)),0.),120.)*.45); }
        #ifndef OUT
        if(uXray>.001){ float m=high/25., e=abs(fract(m-.5)-.5)/max(fwidth(m),1e-4), ln=1.-smoothstep(.6,1.5,e), big=step(.5,1.-abs(fract(m/4.+.5)*2.-1.)*2.5+.0); float shore=1.-smoothstep(.0,1.6,abs(high)/max(fwidth(high),1e-4));
          float road2=smoothstep(.45,.55,way.r); vec3 ink=mix(vec3(.25,.55,.60),vec3(.75,.92,.92),big); float rim=pow(1.-abs(dot(V,gN)),2.5);
          float a=.10+.22*rim+ln*(.10+.22*big)*(1.-smoothstep(90.,260.,dist))+shore*.5+road2*.16; vec3 thin=mix(gl_FragColor.rgb*.8,ink,clamp(ln*.8+shore,0.,1.)); gl_FragColor=mix(gl_FragColor,vec4(thin,min(a,.8)),uXray); }
        vec4 d=texture2D(uDrape,uvw)*uDrapeA; float la=gl_FragColor.a*(1.-d.a), al=la+d.a; gl_FragColor=vec4((gl_FragColor.rgb*la+d.rgb)/max(al,.001),al);
        #endif
      }`,
    fog_fragment: `\n#ifdef OUT\n${MIST}\n#endif`,
  }); };
  const mat = skin({ FINE: 1 }), wide = skin({ OUT: 1 });

  const group = new THREE.Group(), far = new THREE.Group(); let outer, sparse = false; group.add(ways.bridges); const index = STEPS.map(s => { const n = PIECE / s, w = n + 3, ix = []; for (let b = 0; b <= n + 1; b++) for (let a = 0; a <= n + 1; a++) { const q = b * w + a; ix.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } return new THREE.BufferAttribute(new Uint16Array(ix), 1); });
  // One square of land. Its edges are turned down so that no gap shows between fine and coarse neighbours.
  function piece(x0, y0, k) {
    const step = STEPS[k], n = PIECE / step, pos = [];
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) { const x = Math.min(N - 1, x0 + clamp(a, 0, n) * step), y = Math.min(N - 1, y0 + clamp(b, 0, n) * step), off = a < 0 || b < 0 || a > n || b > n; pos.push(x - x0 - PIECE / 2, lift(x, y) - (off ? step * .5 + .1 : 0), y - y0 - PIECE / 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index[k]); return g;
  }
  for (let y = 0; y < N; y += PIECE) for (let x = 0; x < N; x += PIECE) { const L = new THREE.LOD(); STEPS.forEach((_, k) => { const m = new THREE.Mesh(piece(x, y, k), mat); m.receiveShadow = true; m.renderOrder = 3; L.addLevel(m, 0); }); L.position.set(x + PIECE / 2, 0, y + PIECE / 2); group.add(L); }

  // ---- The country beyond the map. Near by it mirrors what lies inside, bent out of shape; farther off it is made up. ----
  const east = S[coast][at(N - 1, N / 2)] > S[coast][at(0, N / 2)] ? 1 : -1, fold = v => { v = ((v % (2 * N)) + 2 * N) % (2 * N); return v < N ? v : 2 * N - 1 - v; }, share = [0, 0, 0, 0];
  function beyond(x, y) {
    const cx = clamp(x, 0, N - 1), cy = clamp(y, 0, N - 1), d = Math.max(Math.abs(x - cx), Math.abs(y - cy)), w = Math.min(1, d / 16) * 9, mx = clamp(fold(x + noise(x / 17, y / 17, 71) * w), 0, N - 1), my = clamp(fold(y + noise(x / 17, y / 17, 72) * w), 0, N - 1), i = at(Math.round(mx), Math.round(my)), f = smooth(0, 45, d); let sum = 0;
    const u = x / N - .5 + .05 * noise(x / 40, y / 40, 73), v = y / N - .5 + .05 * noise(x / 40, y / 40, 74), own = BIOMES.map(b => { const [a, c] = REGIONS[b].toward, q = Math.exp((u * a * east + v * c) / .045); sum += q; return q; }); own.forEach((q, k) => { share[k] = S[k][i] * (1 - f) + q / sum * f; });
    const n = fbm(x / 34, y / 34, 75, 4), r = 1 - Math.abs(noise(x / 22, y / 22, 76)), hill = BIOMES.reduce((s, b, k) => s + REGIONS[b].relief * share[k], 0); let z = h(mx, my); if (share[coast] > .01) z += (Math.min(z, h(cx, cy)) - z) * share[coast];
    z += (32 + hill * (.45 + n * .95 + (r * r - .4) * .4) - share[coast] * Math.max(0, (x / N - .5) * east - .2 + .05 * n) * 2600 - z) * f; if (z > 6) z = 6 + (z - 6) * (1 - .45 * smooth(15, 150, d)); return Math.max(-420, z);
  }
  { const steps = [0]; for (let s = 2, v = 0; v < OUT; s *= 1.125) steps.push(v = Math.min(OUT, v + s)); const mid = []; for (let v = 2; v < N - 1; v += 2) mid.push(v); const line = [...steps.slice().reverse().map(v => -v), ...mid, ...steps.map(v => N - 1 + v)], L = line.length, a = steps.length - 1, b = a + mid.length + 1, inner = (i, j) => i > a && i < b && j > a && j < b, zs = new Float32Array(L * L), sh = new Float32Array(L * L * 4);
    for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const k = j * L + i, x = line[i], y = line[j]; if (i >= a && i <= b && j >= a && j <= b) { zs[k] = h(x, y); const c = at(Math.round(clamp(x, 0, N - 1)), Math.round(clamp(y, 0, N - 1))); for (let s = 0; s < 4; s++) sh[k * 4 + s] = S[s][c]; } else { zs[k] = beyond(x, y); sh.set(share, k * 4); } }
    const tall = (i, j) => up(zs[j * L + i]) + (zs[j * L + i] > 4 ? noise(line[i] * 1.1, line[j] * 1.1, 13) * .07 : 0), pos = [], tone = [], land = [], kin = [], num = new Int32Array(L * L).fill(-1), wet = [];
    for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) if (!inner(i, j)) { const k = j * L + i, x = line[i], y = line[j], z = zs[k], i0 = Math.max(0, i - 1), i1 = Math.min(L - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(L - 1, j + 1), u = (tall(i0, j) - tall(i1, j)) / (line[i1] - line[i0]), v = (tall(i, j0) - tall(i, j1)) / (line[j1] - line[j0]), l = 1 / Math.hypot(u, 1, v); num[k] = pos.length / 3; pos.push(x, tall(i, j), y);
      tint(x, y, z, clamp((Math.hypot(u, v) / 2.2 - .15) * 4, 0, .8), s => sh[k * 4 + s]); const wood = noise(x / 9, y / 9, 31) * .7 + noise(x / 3.4, y / 3.4, 32) * .3; tone.push(out.r, out.g, out.b, z < 6 ? 0 : clamp(.36 + wood * .5, 0, .75) * clamp(sh[k * 4] * .92 + sh[k * 4 + 2] * .95 + sh[k * 4 + 3] * 1.1, 0, 1)); land.push(u * l, l, v * l, z); kin.push(sh[k * 4 + 1], sh[k * 4 + 2], sh[k * 4 + 3]); }
    const at3 = (d, n) => new THREE.Float32BufferAttribute(d, n), P = at3(pos, 3), T = at3(tone, 4), F = at3(land, 4), K = at3(kin, 3), cuts = [0, a, a + (b - a >> 1), b, L - 1];
    for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) { const ix = []; for (let j = cuts[v]; j < cuts[v + 1]; j++) for (let i = cuts[u]; i < cuts[u + 1]; i++) { const p = num[j * L + i], q = num[j * L + i + 1], r = num[j * L + L + i], s = num[j * L + L + i + 1]; if (p < 0 || q < 0 || r < 0 || s < 0 || (i >= a && i < b && j >= a && j < b)) continue; ix.push(p, r, q, q, r, s); if (Math.min(land[p * 4 + 3], land[q * 4 + 3], land[r * 4 + 3], land[s * 4 + 3]) < 0) wet.push(p, r, q, q, r, s); }
      if (!ix.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('tone', T); g.setAttribute('land', F); g.setAttribute('kin', K); g.setIndex(ix); const x0 = line[cuts[u]], x1 = line[cuts[u + 1]], y0 = line[cuts[v]], y1 = line[cuts[v + 1]]; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 0, (y0 + y1) / 2), Math.hypot(x1 - x0, y1 - y0) / 2 + 8); const m = new THREE.Mesh(g, wide); m.renderOrder = 3; far.add(m); }
    group.add(far); outer = { pos, land, wet }; }
  // The woods go on past the edge as simple trees, thinning out into the flat treetops that the shader draws
  const woods = [new THREE.ConeGeometry(.21, .78, 5, 1, true).translate(0, .42, 0), new THREE.IcosahedronGeometry(.27).scale(1, .95, 1).translate(0, .42, 0)], bark = new THREE.MeshLambertMaterial({ flatShading: true });
  for (let e = 0; e < 4; e++) { const list = [[], []], M = new THREE.Matrix4(), W1 = 46; for (let k = 0; k < 13000; k++) {
      const r = hash(k, 3, 90 + e); if (r > .86) continue; const a = hash(k, 1, 90 + e) * (N + W1) - (e % 2 ? 0 : W1), d = .8 + hash(k, 2, 90 + e) ** 1.35 * W1, [x, y] = e === 0 ? [a, -d] : e === 1 ? [a, N - 1 + d] : e === 2 ? [-d, N - 1 - a] : [N - 1 + d, a], w = noise(x / 9, y / 9, 31) * .7 + noise(x / 3.4, y / 3.4, 32) * .3, thick = smooth(-.08, .3, w); if (r > .06 + thick * .8) continue;
      const z = beyond(x, y); if (z < 6) continue; const [pl, , ar, co] = share, b = hash(k, 4, 90 + e), g = hash(k, 5, 90 + e), kind = b < pl ? g < .8 ? 1 : 0 : b < pl + ar ? 0 : b < pl + ar + co ? g < .5 ? 0 : 1 : -1; if (kind < 0 || (b < pl && thick < .1 && r > .03)) continue; const v = .7 + hash(k, 6, 90 + e) * .75;
      list[kind].push([M.makeScale(v, v * (.9 + g * .3), v).setPosition(x, up(z), y).clone(), t.set(b < pl ? ['#5d8a3a', '#4b7a35', '#6f8f3c', '#7d903e'][k % 4] : b < pl + ar ? '#3a5f4f' : kind ? '#4f8040' : '#2f6240').clone()]); }
    list.forEach((l, n) => { if (!l.length) return; const m = new THREE.InstancedMesh(woods[n], bark, l.length); l.forEach(([q, c], k) => { m.setMatrixAt(k, q); m.setColorAt(k, c); }); m.renderOrder = 3; far.add(m);
      const [cx, cy] = [[N / 2, 0], [N / 2, N], [0, N / 2], [N, N / 2]][e]; m.onBeforeRender = (_, __, cam) => { m.count = l.length * (sparse ? .45 : 1) * clamp(1.25 - Math.hypot(cam.position.x - cx, cam.position.y, cam.position.z - cy) / 250, .28, 1) | 0; }; }); }
  const ranges = low => { sparse = low; group.children.forEach(L => L.isLOD && [0, low ? 0 : 44, low ? 60 : 105].forEach((d, k) => { L.levels[k].distance = d; })); const f = low ? {} : { FINE: 1 }; if (!!mat.defines.FINE === low) { mat.defines = f; sea.defines = f; mat.needsUpdate = sea.needsUpdate = true; } };

  // ---- Water ----
  const sea = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, defines: { FINE: 1 }, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...maps, uGrain: U.grain, uTime: U.time, uNight: U.night, uXray: U.xray, uSun: U.sun, uSunCol: U.sunCol, uHaze: U.haze },
    vertexShader: 'varying vec3 vP; varying vec2 vEdge; attribute vec2 edge;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vP=position; vEdge=edge; vec4 mvPosition=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `varying vec3 vP; varying vec2 vEdge; uniform sampler2D uForm,uKind,uGrain,uDrape; uniform float uTime,uNight,uXray,uDrapeA; uniform vec3 uSun,uSunCol,uHaze; uniform vec4 uSpill[4];
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec2 q=vP.xz, uvw=(q+.5)/${N}.; bool off=vEdge.x>4.5; float d=off?-vEdge.y:-texture2D(uForm,uvw).w, light=1.-uNight*.72; vec4 kind=texture2D(uKind,uvw); float cold=kind.b; if(d<-2.5&&(off||vEdge.x<.5)) discard;
        if(vEdge.x>.5&&!off){ vec3 C=cameraPosition; if(uXray<.02||(vEdge.x<1.5?C.z>0.:vEdge.x<2.5?C.z<${N - 1}.:vEdge.x<3.5?C.x>0.:C.x<${N - 1}.)) discard; float f=smoothstep(0.,-3.,vP.y); gl_FragColor=vec4(mix(vec3(.13,.45,.52),vec3(.03,.20,.29),f)*light,.18*uXray); }
        else { if(off&&uXray>.02) discard; vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP), calm1=1./(1.+dist*.022), calm2=1./(1.+dist*.006); vec2 q2=mat2(.8,.6,-.6,.8)*q;
          vec4 swell=texture2D(uGrain,q2*.021+uTime*vec2(.004,.002)); vec2 g=(swell.ba-.5)*.7+(texture2D(uGrain,q*.057+uTime*vec2(.006,.004)).ba-.5)+(texture2D(uGrain,q2*.141+uTime*vec2(-.009,.007)).ba-.5)*calm2; vec4 fine=vec4(.5); float w=.5, w2=.5;
          #ifdef FINE
            if(dist<150.){ float k=1.-smoothstep(90.,150.,dist); fine=mix(vec4(.5),texture2D(uGrain,q*.61+uTime*vec2(.02,-.013)),k); g+=(fine.ba-.5)*.8*calm1*k; }
          #endif
          float ice=smoothstep(.45,.6,cold+(swell.r-.5)*.12)*smoothstep(-1.,1.,d); vec3 n=normalize(vec3(g*.36*mix(.55,1.,calm2)*(1.-ice*.95),1.).xzy);
          // Clear over sand, turquoise, then blue: broad bands of current keep the open sea from looking like one sheet
          float big=texture2D(uGrain,q*.0061+.2).r*.6+texture2D(uGrain,q2*.017).r*.4, t=1.-exp(-max(d,0.)*.042), t2=smoothstep(45.,330.,d+(big-.5)*150.); vec3 c=mix(vec3(.40,.80,.72),vec3(.07,.54,.63),t); c=mix(c,vec3(.045,.35,.54),t2); c*=.86+.30*big+.55*n.x+.35*n.z;
          // The sky in the water, paler toward the horizon, and the sun
          vec3 R=reflect(-V,n); float fr=.02+.98*pow(1.-max(dot(n,V),0.),5.); vec3 skyc=mix(uHaze,uHaze*vec3(.50,.74,.96),smoothstep(.0,.45,abs(R.y))); c=mix(c,skyc,min(fr,.8)*.85);
          float ndh=max(dot(n,normalize(V+uSun)),0.); c+=uSunCol*(pow(ndh,420.)*1.1*calm2+pow(ndh,70.)*.10+pow(ndh,24.)*.05*smoothstep(.5,.75,fine.g))*(1.-ice*.7); c*=light;
          if(d<42.||dist<200.){ w=texture2D(uGrain,q*.21+uTime*.01).r; w2=texture2D(uGrain,q*.83-uTime*.012).g; } float open=.25+.75*kind.a, wave=sin(d*.55-uTime*.8+w*8.), foam=open*(smoothstep(.70,.98,wave)*smoothstep(15.,2.,d)*(.25+.75*smoothstep(.35,.6,w2+w*.3))*.8+smoothstep(2.4,.3,d+w*2.4-.5*sin(uTime*.7+w*20.))*.9);
          foam+=smoothstep(.70,.82,w2*.5+fine.r*.3+swell.r*.25)*smoothstep(12.,40.,d)*open*.4*calm1*(1.-smoothstep(120.,200.,dist)); c=mix(c,vec3(.95,.98,.97)*light,clamp(foam,0.,1.)*(1.-ice));
          float a=clamp(.30+t*.68+foam*.6+fr*.4,0.,.97)*smoothstep(-1.4,.5,d); if(ice>.01){ float crack=smoothstep(.035,.0,abs(texture2D(uGrain,q*.045).r-.5))+smoothstep(.02,.0,abs(texture2D(uGrain,q2*.11).r-.47))*.6; c=mix(c,(mix(vec3(.62,.79,.88),vec3(.88,.93,.96),smoothstep(.35,.65,w*.5+swell.r*.5))-crack*vec3(.30,.20,.13))*light,ice*.94); a=mix(a,.97*smoothstep(-1.,.5,d),ice); }
          for(int k=0;k<4;k++){ vec4 p=uSpill[k]; if(p.w>0.){ float e=length(vP.xz-p.xy)-p.z*1.5+(w-.5)*4.; float o=smoothstep(.5,-.4,e)*p.w; vec3 oil=mix(vec3(.03,.025,.03),.5+.5*cos(6.28*(vec3(0.,.33,.67)+w*2.5+dot(n.xz,vec2(1.))*2.)),.22); c=mix(c,oil,o*.9); a=max(a,o); } }
          gl_FragColor=vec4(c,a*mix(1.,.25,uXray)); if(!off){ vec4 dr=texture2D(uDrape,uvw)*uDrapeA; float la=gl_FragColor.a*(1.-dr.a), al=la+dr.a; gl_FragColor=vec4((gl_FragColor.rgb*la+dr.rgb)/max(al,.001),al); } }
        #include <fog_fragment>
        if(off) ${MIST}
      }` });   // colours here are already as the screen shows them
  // A flat sheet over the map, the sea beyond it, and an upright one wherever the edge of the map cuts through water. That one shows only from outside, below ground.
  const E = N - 1, wp = [0, 0, 0, 0, 0, E, E, 0, 0, E, 0, 0, 0, 0, E, E, 0, E], we = Array(12).fill(0); for (const [f, side] of [[k => [k, 0], 1], [k => [k, E], 2], [k => [0, k], 3], [k => [E, k], 4]]) for (let k = 0; k < E; k++) { const [a, b] = f(k), [c, d] = f(k + 1), p = world.height[at(a, b)], q = world.height[at(c, d)]; if (p >= 0 && q >= 0) continue; const y0 = Math.min(0, up(p)), y1 = Math.min(0, up(q)); wp.push(a, 0, b, a, y0, b, c, 0, d, c, 0, d, a, y0, b, c, y1, d); for (let n = 0; n < 6; n++) we.push(side, 0); }
  for (const k of outer.wet) { wp.push(outer.pos[k * 3], 0, outer.pos[k * 3 + 2]); we.push(5, outer.land[k * 4 + 3]); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('edge', new THREE.Float32BufferAttribute(we, 2)); const water = new THREE.Mesh(wg, sea); water.renderOrder = 4; water.frustumCulled = false; group.add(water);

  function under(v) { const on = v > 0; if (mat.transparent !== on) { mat.transparent = on; mat.depthWrite = !on; mat.needsUpdate = true; } maps.uDrapeA.value = 1 - .5 * v; far.visible = v < .99; far.children.forEach(m => { if (m.isInstancedMesh) m.visible = !on; }); ways.bridges.visible = !on && ways.spans.length > 0; }
  function dispose() { group.traverse(o => o.geometry?.dispose()); mat.dispose(); wide.dispose(); bark.dispose(); far.children.forEach(m => m.isInstancedMesh && m.dispose()); sea.dispose(); for (const k of ['uBase', 'uForm', 'uKind']) maps[k].value.dispose(); }
  // Main roads were packed earth until cars came. Tarmac spreads between the wars, and painted lines follow it.
  const era = y => { maps.uPaved.value = Math.min(1, Math.max(0, (y - 1912) / 16)); };
  return { group, ranges, under, era, dispose };
}
