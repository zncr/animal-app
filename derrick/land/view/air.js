// What lies between the eye and things: haze that takes the colour of the sky, the shadows of clouds, darker ground
// under trees and round buildings, sky mirrored in paintwork, and the film-like curve that turns light into colour.
// All of it goes into the library's own pieces of shader, so every material that knows fog and light takes part.
import * as THREE from '../../vendor/three.module.min.js';
import { U } from './kit.js';
import { N } from '../data.js';
import { clamp } from '../rng.js';

const S = 768, F = S / N, px = new Uint8Array(S * S * 4), trees = new Uint8Array(S * S), sites = new Uint8Array(S * S), lamps = new Uint8Array(S * S);   // how dark it is under trees and beside buildings, and how far lamps and fires light the ground
const shade = new THREE.DataTexture(px, S, S); shade.magFilter = THREE.LinearFilter; shade.minFilter = THREE.LinearMipmapLinearFilter; shade.generateMipmaps = true; shade.clone = () => shade; shade.needsUpdate = true;
// Plain arrays are handed over by the library as they are, so one write here reaches every material.
export const air = { sun: new Float32Array(4), glow: new Float32Array(3), top: new Float32Array(3), haze: new Float32Array(3), drift: new Float32Array(4) };   // sun: where it stands, and darkness. drift: how far the clouds have moved, how dark their shadows are, how thick the haze is

const PARS = 'uniform vec4 uAirSun,uAirDrift; uniform vec3 uAirGlow,uAirTop,uAirHaze; uniform sampler2D uAirCloud,uAirShade; varying vec3 vAir; varying float vOpen;';
const swap = (k, from, to) => { const c = THREE.ShaderChunk[k]; if (!c.includes(from)) throw new Error('No shader part ' + k); THREE.ShaderChunk[k] = c.replaceAll(from, to); };
let ready = false;
export function makeAir(grain) {
  grain.clone = () => grain; const lib = { uAirSun: { value: air.sun }, uAirGlow: { value: air.glow }, uAirTop: { value: air.top }, uAirHaze: { value: air.haze }, uAirDrift: { value: air.drift }, uAirCloud: { value: grain }, uAirShade: { value: shade } };
  Object.assign(THREE.UniformsLib.fog, lib); for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms.fogColor) Object.assign(s.uniforms, lib);
  if (ready) return; ready = true; const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth; ${PARS}\n#endif`;
  C.fog_vertex = `#ifdef USE_FOG\n vFogDepth=length(mvPosition.xyz); vAir=(mvPosition.xyz-viewMatrix[3].xyz)*mat3(viewMatrix); vOpen=1.-uAirDrift.z*smoothstep(.50,.68,texture2D(uAirCloud,vAir.xz*.0062+uAirDrift.xy).r);\n#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear,fogFar; varying float vFogDepth; ${PARS}\n#endif`;
  // Thin at first, thicker with distance, thinner on high ground, and bright towards the sun
  C.fog_fragment = `#ifdef USE_FOG
    { vec3 airD=(vAir-cameraPosition)/max(vFogDepth,.01); float x=max(vFogDepth-fogNear,0.)/(fogFar-fogNear), airF=(1.-exp(-x*(1.1+2.6*x)))*mix(1.,exp(-max(vAir.y,0.)*.05),.6), airS=max(dot(airD,uAirSun.xyz),0.);
      if(airF>.004){ float a2=airS*airS, a4=a2*a2, a8=a4*a4; gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor+uAirGlow*(.30*a4*airS+.25*a8*a8*a8),airF); } }
  #endif`;
  swap('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#ifdef USE_FOG\n directLight.color*=vOpen;\n#endif');
  swap('shadowmap_pars_fragment', 'return mix( 1.0, shadow, shadowIntensity );', 'vec2 airE=abs(shadowCoord.xy*2.-1.); return mix(shadow,1.,smoothstep(.86,.98,max(airE.x,airE.y)));');
  // One look at the shadows is enough for leaves, which are small and busy, and where a dot of the shadow is smaller than a dot of the screen
  swap('shadowmap_pars_fragment', 'shadowCoord.z += shadowBias;', 'shadowCoord.z += shadowBias; vec2 airW=fwidth(shadowCoord.xy);');
  swap('shadowmap_pars_fragment', 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * 6.28318530718;\n\t\t\t\tshadow = (', 'float phi=interleavedGradientNoise(gl_FragCoord.xy)*6.28318530718;\n#ifdef LEAFY\n shadow=texture(shadowMap,shadowCoord.xyz);\n#else\n if((airW.x+airW.y)*shadowMapSize.x>1.7) shadow=texture(shadowMap,shadowCoord.xyz); else shadow = (');
  swap('shadowmap_pars_fragment', '\t\t\t\t) * 0.2;', ') * 0.2;\n#endif');
  C.aomap_fragment += `
  #ifdef USE_FOG
    #if defined(GROUND)||defined(PHONG)
      vec3 airS=texture2D(uAirShade,(vAir.xz+.5)/${N}.).rgb;
    #endif
    #ifdef GROUND
      { vec3 s=airS; reflectedLight.indirectDiffuse*=(1.-.62*s.g)*(1.-s.r*vec3(.66,.56,.68)); reflectedLight.directDiffuse*=(1.-.34*s.g)*(1.-s.r*vec3(.52,.40,.56)); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.56,.24)*(airS.b*airS.b*uAirSun.w*.9); }
    #endif
    #ifdef PHONG
      { vec3 r=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix); float f=pow(1.-saturate(dot(normal,geometryViewDir)),4.); vec3 sky=mix(uAirHaze*vec3(.42,.38,.32),mix(uAirHaze,uAirTop,smoothstep(.05,.7,r.y)),smoothstep(-.12,.08,r.y)); reflectedLight.indirectSpecular+=sky*sky*(.045+.42*f)*specularStrength*(.4+.6*vOpen); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.58,.27)*(airS.b*uAirSun.w*.36); }
    #endif
  #endif`;
  // Deep shadows, a long shoulder so that white walls and snow keep their shape, and slightly richer colour
  swap('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 color ) { color*=toneMappingExposure; float l=dot(color,vec3(.2126,.7152,.0722)); color=max(mix(vec3(l),color,.94),0.); float gx=max(0.,color.g-max(color.r,color.b)); color+=gx*vec3(.42,-.16,.05); color=pow(color/.34,vec3(1.13))*.34; color=(color*(2.51*color+.03))/(color*(2.43*color+.59)+.14); return saturate(mix(color,color*vec3(1.04,.995,.93)+vec3(0.,.004,.012),.8)); }');
}
// Marks the ground, so that it alone is darkened under trees and round buildings.
export const ground = group => group.traverse(o => { const m = o.material; if (m?.isMeshLambertMaterial || m?.isMeshPhongMaterial || m?.isMeshStandardMaterial) if (!m.defines?.GROUND) { m.defines = { ...m.defines, GROUND: 1 }; m.needsUpdate = true; } });

const flush = () => { for (let k = 0; k < S * S; k++) { px[k * 4] = trees[k]; px[k * 4 + 1] = sites[k]; px[k * 4 + 2] = lamps[k]; } shade.needsUpdate = true; };
// list: x, y and how wide, one after another
export function shadeTrees(list) {
  trees.fill(0); for (let n = 0; n < list.length; n += 3) { const cx = (list[n] + .5) * F - .5, cy = (list[n + 1] + .5) * F - .5, r = list[n + 2] * F + .8; for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(S - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(S - 1, cx + r); x++) { const d = 1 - Math.hypot(x - cx, y - cy) / r; if (d > 0) { const k = y * S + x; trees[k] += (255 - trees[k]) * Math.min(.8, d * 1.1); } } } flush();
}
// list: [x, y, half its width]. The dark lies just outside the walls.
let was = ''; export function shadeSites(list) {
  const key = list.join(); if (key === was) return; was = key; sites.fill(0);
  for (const [X, Y, w, a = 1] of list) { const cx = (X + .5) * F - .5, cy = (Y + .5) * F - .5, r = (w + .55) * F; for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(S - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(S - 1, cx + r); x++) { const u = Math.max(0, Math.abs(x - cx) / F - w), v = Math.max(0, Math.abs(y - cy) / F - w), d = clamp(1 - Math.hypot(u, v) / .55, 0, 1), k = y * S + x; sites[k] = Math.max(sites[k], d * d * 255 * a); } } flush();
}
// list: [x, y, how far, how bright]
let lit = ''; export function shadeLamps(list) {
  const key = list.map(o => o.map(v => Math.round(v * 4))).join(); if (key === lit) return; lit = key; lamps.fill(0);
  for (const [X, Y, r0, a] of list) { const cx = (X + .5) * F - .5, cy = (Y + .5) * F - .5, r = r0 * F; for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(S - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(S - 1, cx + r); x++) { const d = 1 - Math.hypot(x - cx, y - cy) / r, k = y * S + x; if (d > 0) lamps[k] = Math.min(255, lamps[k] + d * (.4 + .6 * d) * 255 * a); } } flush();
}
