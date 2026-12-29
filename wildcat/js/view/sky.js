// Sky, haze and light. The colours follow the kind of country you look at, the time of day and the weather.
import * as THREE from '../../vendor/three.module.min.js';
import { U, col } from './kit.js';
import { clamp } from '../rng.js';
import { BIOMES } from '../geology.js';
import { N } from '../data.js';
import { SKY } from '../section.js';

// The day: when, where the sun stands (degrees round and up), its colour and strength, light from the sky, darkness 0 to 1, tint of the sky.
const DAY = [[0, 192, 34, '#ffe0b0', 2.5, 1.25, .05, '#ffe9d2'], [.12, 172, 44, '#fff2d8', 3, 1.4, 0, '#ffffff'], [.45, 128, 56, '#fff8ea', 3.1, 1.45, 0, '#ffffff'], [.64, 60, 40, '#ffe4b4', 2.9, 1.3, 0, '#ffeeda'], [.74, 36, 21, '#ffab66', 2.3, 1.05, .35, '#ffb084'], [.79, 28, 11, '#ff8a5a', .8, .95, .8, '#a17fb4'], [.82, 160, 40, '#a9c4ff', .9, .95, 1, '#33486f'], [.95, 190, 48, '#a9c4ff', .95, .95, 1, '#33486f'], [.975, 194, 14, '#ffb98a', .8, 1, .7, '#8f93b8'], [1, 192, 34, '#ffe0b0', 2.5, 1.25, .05, '#ffe9d2']].map(r => r.map((v, k) => k === 3 || k === 7 ? col(v) : v));
export const NOON = .3, LENGTH = 420;   // the hour kept when days do not pass, and the seconds in one day
const WEATHER = { storm: ['#59656e', .32, .85, .5], snow: ['#c3ccd4', .6, 1, .75], dust: ['#c99e68', .6, .9, .35] };   // haze, sun, sky light, how far you can see

export function makeSky(scene, sun, hemi) {
  const u = { uTop: { value: col('#5b9ccb') }, uHaze: U.haze, uSun: U.sun, uGlow: { value: col('#fff') }, uTime: U.time, uGrain: U.grain, uNight: U.night, uXray: U.xray, uCloud: { value: .5 }, uVeil: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, fog: false, uniforms: u, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop,uHaze,uSun,uGlow; uniform float uTime,uNight,uXray,uCloud,uVeil; uniform sampler2D uGrain;
      void main(){ vec3 d=normalize(vD); float y=d.y; vec3 c=mix(uHaze,uTop,1.-exp(-max(y,0.)*3.6)); c=mix(c,mix(uHaze,uTop,.42),smoothstep(0.,-.9,y));
        float s=max(dot(d,uSun),0.); c+=uGlow*(pow(s,700.)*1.6+pow(s,24.)*.22+pow(s,5.)*.10)*(1.-uVeil);
        // Clouds on a flat sheet overhead, and a softer sheet of mist below the edge of the map
        vec2 p=d.xz/(abs(y)+.12); float a=texture2D(uGrain,p*.055+uTime*vec2(.0011,.0004)).r, b=texture2D(uGrain,p*.17-uTime*.0008).r, k=a*.72+b*.36, low=step(y,0.);
        float f=smoothstep(.60-uVeil*.25,.86,k)*smoothstep(.0,.16,abs(y))*mix(uCloud,.30,low); vec3 white=mix(vec3(1.),uHaze,.25+.3*uVeil)*(1.-uNight*.72); c=mix(c,white,f*(.9-.3*smoothstep(.7,1.,k)));
        if(uNight>.85&&y>0.){ vec2 g=floor(d.xz/(y+.35)*90.); float r=fract(sin(dot(g,vec2(12.9,78.2)))*43758.5); c+=step(.9965,r)*(uNight-.85)*(1.-f)*4.; }
        vec3 dark=mix(vec3(.075,.165,.195),vec3(.025,.065,.085),smoothstep(.35,-.75,y)); c=mix(c,dark,uXray); gl_FragColor=vec4(c,1.); }` }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome); scene.fog = new THREE.Fog('#fff', 100, 600);
  const a = [new THREE.Color(), new THREE.Color(), new THREE.Color()], t = new THREE.Color(), haze = new THREE.Color(), top = new THREE.Color(), light = new THREE.Color(), dir = new THREE.Vector3(), now = { sun: 1, sky: 1, far: 1, veil: 0, haze: col('#59656e') }, screen = (c, hex) => c.set(hex).convertLinearToSRGB(); let hour = NOON, passing = false, was = null, flash = 0;
  // world and the spot looked at give the country; storm is the kind of weather, or nothing.
  function update(dt, world, target, dist, storm, low, snap) {
    if (passing && dt < 1) hour = (hour + dt / LENGTH) % 1; let k = 0; while (DAY[k + 1][0] <= hour && k < DAY.length - 2) k++; const p = DAY[k], q = DAY[k + 1], f = clamp((hour - p[0]) / (q[0] - p[0]), 0, 1), L = n => p[n] + (q[n] - p[n]) * f, x = clamp(Math.round(target.x), 0, N - 1), z = clamp(Math.round(target.z), 0, N - 1), ease = snap ? 1 : 1 - Math.exp(-dt * 1.4);
    a.forEach(c => c.setRGB(0, 0, 0)); BIOMES.forEach((b, n) => { const s = world.share[n][z * N + x]; SKY[b].forEach((c, m) => { screen(t, c); a[m].r += t.r * s; a[m].g += t.g * s; a[m].b += t.b * s; }); });
    const w = WEATHER[storm]; now.veil += ((w ? 1 : 0) - now.veil) * ease; if (w) { screen(t, w[0]); now.haze.lerp(t, now.veil < .05 ? 1 : ease); } now.sun += ((w ? w[1] : 1) - now.sun) * ease; now.sky += ((w ? w[2] : 1) - now.sky) * ease; now.far += ((w ? w[3] : 1) - now.far) * ease;
    screen(t, '#fff').copy(p[7]).lerp(q[7], f).convertLinearToSRGB(); const X = U.xray.value, night = U.night.value = Math.max(L(6), now.veil * (storm === 'storm' ? .45 : 0)); light.copy(p[3]).lerp(q[3], f);
    haze.lerp(a[0].multiply(t).lerp(now.haze, now.veil * .85), was ? ease : 1); top.lerp(a[2].multiply(t).lerp(now.haze, now.veil * .7), was ? ease : 1); was = world; U.haze.value.copy(haze); u.uTop.value.copy(top); u.uVeil.value = now.veil; u.uGlow.value.copy(light).multiplyScalar(1 - night * .75);
    const az = L(1) * Math.PI / 180, el = L(2) * Math.PI / 180; dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); if (k === 5) dir.y = Math.max(dir.y, .3); U.sun.value.copy(dir).normalize(); U.sunCol.value.copy(light);
    flash *= Math.exp(-dt * 7); sun.color.copy(light); sun.intensity = L(4) * now.sun * (1 - X * .25) + flash * 5; hemi.intensity = L(5) * now.sky * (1 - X * .3); hemi.color.set(a[1].r, a[1].g, a[1].b).convertSRGBToLinear().lerp(t.set('#7f9ce0'), night * .6); hemi.groundColor.set('#8c7457').lerp(t.set('#2b3a5c'), night * .7);
    const g = scene.fog, r = now.far; g.color.copy(haze).lerp(t.setRGB(.05, .115, .14), X).convertSRGBToLinear(); g.near = (30 + dist * 1.02) * r; g.far = (330 + dist * 2.3) * r * r; if (low) g.near *= 1.1;
  }
  return { update, strike: () => { flash = 1; }, get hour() { return hour; }, set(v) { passing = v === true; if (typeof v === 'number') hour = clamp(v, 0, .999); else if (!passing) hour = NOON; }, snap() { was = null; } };
}
