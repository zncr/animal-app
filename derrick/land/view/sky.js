// Sky, haze and light. The colours follow the kind of country you look at, the time of day and the weather.
import * as THREE from '../../vendor/three.module.min.js';
import { U, HASH, col } from './kit.js';
import { clamp } from '../rng.js';
import { BIOMES } from '../geology.js';
import { N } from '../data.js';
const SKY = { plains: ['#cfe3ec', '#dcecfa', '#5f9fd0'], desert: ['#f0dcb8', '#fbeed6', '#6fa6c8'], arctic: ['#dbe7ee', '#e6f1fb', '#7faccb'], coast: ['#c5e2ea', '#dbeef8', '#4a96c6'] };   // near the ground, haze, high up
import { air } from './air.js';

// The day: when, where the light stands (degrees round and up), its colour and strength, light from the sky, darkness 0 to 1, tint of the sky.
// The sun goes round behind the land you look at, so that shadows fall towards you. The moon takes over while neither shines.
const DAY = [[0, 142, 13, '#ffb06a', 3, 1.05, .14, '#ffd9bd'], [.06, 148, 27, '#ffd6a0', 3.8, 1.3, 0, '#fff0e0'], [.16, 160, 40, '#ffe9c8', 3.9, 1.35, 0, '#ffffff'], [.34, 182, 46, '#fff0d8', 4, 1.4, 0, '#ffffff'], [.54, 226, 43, '#ffeac6', 3.9, 1.35, 0, '#ffffff'], [.67, 286, 26, '#ffd298', 3.8, 1.3, .04, '#fff0dc'], [.74, 316, 12, '#ff9c55', 3.4, 1.35, .28, '#ffc19a'], [.785, 326, 5, '#ff6e42', 1.3, .95, .74, '#b98586'], [.8, 328, 4, '#ff6e42', 0, .85, .88, '#5b5a92'], [.801, 150, 26, '#9dbcff', 0, .85, .88, '#5b5a92'], [.83, 158, 36, '#9dbcff', 1.9, 1.5, 1, '#17264a'], [.94, 190, 40, '#9dbcff', 1.9, 1.5, 1, '#17264a'], [.962, 200, 34, '#9dbcff', 0, .8, .85, '#4a5288'], [.963, 136, 4, '#ff8a5c', 0, .8, .85, '#4a5288'], [.98, 139, 7, '#ff935c', 1.4, .95, .55, '#c49a98'], [1, 142, 13, '#ffb06a', 3, 1.05, .14, '#ffd9bd']].map(r => r.map((v, k) => k === 3 || k === 7 ? col(v) : v));
export const NOON = .085, LENGTH = 420;   // the hour kept when days do not pass, and the seconds in one day
const WEATHER = { storm: ['#59656e', .32, .85, .5], snow: ['#c3ccd4', .6, 1, .75], dust: ['#c99e68', .6, .9, .35] };   // haze, sun, sky light, how far you can see

export function makeSky(scene, sun, hemi) {
  const u = { uTop: { value: col('#5b9ccb') }, uHaze: U.haze, uSun: U.sun, uGlow: { value: col('#fff') }, uTime: U.time, uGrain: U.grain, uNight: U.night, uXray: U.xray, uCloud: { value: .5 }, uVeil: { value: 0 } };
  // Drawn after everything solid and only where nothing hides it
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false, uniforms: u, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop,uHaze,uSun,uGlow; uniform float uTime,uNight,uXray,uCloud,uVeil; uniform sampler2D uGrain; ${HASH}
      vec4 big(vec2 p){ return texture2D(uGrain,p*.035+uTime*vec2(.0009,.0004)); }
      float puff(vec2 p){ return texture2D(uGrain,p*.11-uTime*vec2(.0006,.0002)).r*.27+texture2D(uGrain,p*.37+uTime*.0011).r*.15; }
      void main(){ vec3 d=normalize(vD); float y=d.y, s=max(dot(d,uSun),0.), day=1.-uNight; vec3 c=mix(uHaze,uTop,1.-exp(-max(y,0.)*4.2)); c=mix(c,mix(uHaze,uTop,.35),smoothstep(0.,-.9,y));
        vec3 warm=uGlow*(.30*pow(s,5.)+.25*pow(s,24.))*(1.-uVeil); c+=warm*(1.-.6*uNight);
        if(uNight>.62&&y>-.02){ vec2 g=vec2(atan(d.z,d.x)*64.,y*98.), id=floor(g), f=fract(g)-.5; float r=hsh(id+3.), big=hsh(id+11.); vec2 o=(vec2(hsh(id+5.),hsh(id+8.))-.5)*.6; float w=(.07+.16*big*big)*mix(1.,.6,y), lit=1.3*smoothstep(w,.0,length((f-o)*vec2(max(.25,sqrt(1.-y*y)),1.)))*step(.55,r)*(.12+.88*pow(big,4.))*(.75+.25*sin(uTime*(1.+big*3.)+r*40.));
          float band=exp(-pow(dot(d,vec3(.55,.42,-.72))*3.6,2.)); c+=(lit*1.3*mix(vec3(.75,.85,1.),vec3(1.,.88,.72),step(.6,hsh(id+21.)))+vec3(.07,.08,.13)*band*texture2D(uGrain,d.xz*.9).r)*smoothstep(.62,.97,uNight)*smoothstep(-.02,.25,y)*(1.-uVeil); }
        // The sun, or the moon with its darker seas
        float disc=smoothstep(.99935,.99955,s); if(uNight<.8) c+=uGlow*(smoothstep(.9992,.9998,s)*1.2+pow(s,900.)*.8)*(1.-uVeil)*(1.-.7*uNight); else { float sea=texture2D(uGrain,(d.xz-uSun.xz)*7.+.3).r; c=mix(c,vec3(.95,.96,.90)*(.70+.42*sea),disc*(1.-uVeil)); c+=vec3(.30,.38,.55)*pow(s,260.)*.5*(1.-uVeil); }
        // Clouds on a flat sheet overhead, lit on the side of the sun, and a softer sheet of mist below the edge of the map
        if(y>0.){ vec2 p=d.xz/(y+.20)*1.25, l=normalize(uSun.xz+.001); vec4 q=big(p); float k=q.r*.62+puff(p), cut=.515-uVeil*.30; float f=smoothstep(cut,cut+.17,k)*smoothstep(.01,.09,y)*mix(.95,1.,uVeil), lit=clamp(.62+dot(q.ba-.5,l)*2.2-smoothstep(cut+.05,cut+.4,k)*.34,0.,1.);
          vec3 lee=mix(uHaze,uTop,.35)*mix(.92,.62,uVeil), white=mix(vec3(1.),uGlow*.35+.72,.55)*mix(1.,.72,uVeil); lee*=mix(vec3(1.),vec3(.62,.78,1.05),uNight); vec3 cl=mix(lee,white*(1.-uNight*.80)+vec3(.10,.13,.20)*uNight,lit)+warm*.8*(1.-f*.5); c=mix(c,cl,f*.94); }
        else { vec2 p=d.xz/(.12-y); float f=smoothstep(.5,.9,big(p*1.4).r)*smoothstep(0.,.16,-y)*.35; c=mix(c,mix(uHaze,vec3(1.),.35)*(1.-uNight*.6),f); }
        vec3 dark=mix(vec3(.075,.165,.195),vec3(.025,.065,.085),smoothstep(.35,-.75,y)); c=mix(c,dark,uXray); c+=(hsh(gl_FragCoord.xy)-.5)/220.; gl_FragColor=vec4(c,1.); }` }));
  dome.frustumCulled = false; dome.renderOrder = 50; scene.add(dome); scene.fog = new THREE.Fog('#fff', 100, 600);
  const a = [new THREE.Color(), new THREE.Color(), new THREE.Color()], t = new THREE.Color(), haze = new THREE.Color(), top = new THREE.Color(), light = new THREE.Color(), dir = new THREE.Vector3(), now = { sun: 1, sky: 1, far: 1, veil: 0, haze: col('#59656e') }, screen = (c, hex) => c.set(hex).convertLinearToSRGB(); let hour = NOON, passing = false, was = null, flash = 0;
  // world and the spot looked at give the country; storm is the kind of weather, or nothing.
  function update(dt, world, target, dist, storm, low, snap) {
    if (passing && dt < 1) hour = (hour + dt / LENGTH) % 1; let k = 0; while (DAY[k + 1][0] <= hour && k < DAY.length - 2) k++; const p = DAY[k], q = DAY[k + 1], f = clamp((hour - p[0]) / (q[0] - p[0]), 0, 1), L = n => p[n] + (q[n] - p[n]) * f, x = clamp(Math.round(target.x), 0, N - 1), z = clamp(Math.round(target.z), 0, N - 1), ease = snap ? 1 : 1 - Math.exp(-dt * 1.4);
    a.forEach(c => c.setRGB(0, 0, 0)); BIOMES.forEach((b, n) => { const s = world.share[n][z * N + x]; SKY[b].forEach((c, m) => { screen(t, c); a[m].r += t.r * s; a[m].g += t.g * s; a[m].b += t.b * s; }); });
    const w = WEATHER[storm]; now.veil += ((w ? 1 : 0) - now.veil) * ease; if (w) { screen(t, w[0]); now.haze.lerp(t, now.veil < .05 ? 1 : ease); } now.sun += ((w ? w[1] : 1) - now.sun) * ease; now.sky += ((w ? w[2] : 1) - now.sky) * ease; now.far += ((w ? w[3] : 1) - now.far) * ease;
    screen(t, '#fff').copy(p[7]).lerp(q[7], f).convertLinearToSRGB(); const X = U.xray.value, night = U.night.value = Math.max(L(6), now.veil * (storm === 'storm' ? .45 : 0)); light.copy(p[3]).lerp(q[3], f);
    haze.lerp(a[0].multiply(t).lerp(now.haze, now.veil * .85), was ? ease : 1); const low1 = 4 * night * (1 - night) * (1 - now.veil); a[2].multiply(t); a[2].r *= 1 - .34 * low1; a[2].g *= 1 - .14 * low1; a[2].b *= 1 + .12 * low1; top.lerp(a[2].lerp(now.haze, now.veil * .7), was ? ease : 1); was = world; U.haze.value.copy(haze); u.uTop.value.copy(top); u.uVeil.value = now.veil; u.uGlow.value.copy(light).multiplyScalar(1 - night * .75);
    const az = L(1) * Math.PI / 180, el = L(2) * Math.PI / 180; dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); U.sun.value.copy(dir).normalize(); U.sunCol.value.copy(light);
    flash *= Math.exp(-dt * 7); sun.color.copy(light); sun.intensity = L(4) * now.sun * (1 - X * .25) + flash * 5; hemi.intensity = L(5) * now.sky * (1 - X * .3); hemi.color.set(a[1].r, a[1].g, a[1].b).convertSRGBToLinear().lerp(t.set('#8fb6ec'), .5 * (1 - now.veil)).lerp(t.set('#6a8ddb'), night * .8); hemi.groundColor.set('#a8916c').lerp(t.set('#2c3b60'), night * .85);
    const g = scene.fog, r = now.far; g.color.copy(haze).lerp(t.setRGB(.05, .115, .14), X).convertSRGBToLinear(); g.near = (6 + dist * .95) * r; g.far = (300 + dist * 1.5) * r * r;
    air.sun.set([U.sun.value.x, U.sun.value.y, U.sun.value.z, night]); u.uGlow.value.toArray(air.glow).forEach((v, n) => { air.glow[n] = v * (1 - X) * (1 - now.veil); }); haze.toArray(air.haze); top.toArray(air.top); const T = U.time.value; air.drift.set([T * .0011, T * .0005, (.5 - .25 * now.veil) * (1 - X), 1]);
  }
  return { update, strike: () => { flash = 1; }, get hour() { return hour; }, set(v) { passing = v === true; if (typeof v === 'number') hour = clamp(v, 0, .999); else if (!passing) hour = NOON; if (!passing) was = null; }, snap() { was = null; } };
}
