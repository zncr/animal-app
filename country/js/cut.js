// The cut side of a piece of land: layers of rock, and the pockets in them that you have found. Drawn by one small program on the graphics card.
import * as T from '../vendor/three.module.min.js';
import { levelOf, GRANITE } from './ground.js';

const EARTH = { prairie: ['#8a5a34', '#b5713d', '#cf9a5a', '#8f7a68'], desert: ['#d79a55', '#c9743c', '#e0a869', '#a3654a'], snow: ['#6f5a4c', '#8d7a6d', '#a99a8c', '#6d7480'], forest: ['#5f4028', '#94603a', '#b88a58', '#75706c'] };
const VERT = 'varying vec2 p; void main(){ p = vec2(position.x, -position.y) * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = `precision highp float; varying vec2 p; uniform sampler2D A, B; uniform vec2 N; uniform float t, flash, wave; uniform vec3 e0, e1, e2, e3;
float h(vec2 a){ a = fract(a * vec2(123.34, 456.21)); a += dot(a, a + 45.32); return fract(a.x * a.y); }
float n2(vec2 a){ vec2 i = floor(a), f = fract(a); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fb(vec2 a){ return n2(a) * .55 + n2(a * 2.1 + 3.) * .3 + n2(a * 4.3 + 7.) * .15; }
// Pebbles: how far to the nearest one, and which one it is.
vec3 peb(vec2 a){ vec2 i = floor(a), f = fract(a); float d = 9., id = 0., s = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), c = i + g; vec2 o = vec2(h(c), h(c + 9.1)) * .7 + .15; vec2 q = g + o - f; float r = .16 + .2 * h(c + 4.7), e = length(q * vec2(1., 1.35)) - r; if (e < d) { d = e; id = h(c + 2.3); s = q.y / r; } } return vec3(d, id, s); }
void main(){
  vec2 q = p + (vec2(fb(p * .9), fb(p * .9 + 20.)) - .5) * .5, uv = (q + .5) / N, u0 = (p + .5) / N; vec4 a = texture2D(A, u0 + (vec2(fb(p * 1.7), fb(p * 1.7 + 9.)) - .5) * .35 / N), b = texture2D(B, uv); float lay = b.r, seen = texture2D(B, u0).b, y = p.y / N.y;
  vec3 c = mix(e0, e1, smoothstep(.44, .56, lay)); c = mix(c, e2, smoothstep(1.44, 1.56, lay)); c = mix(c, e3, smoothstep(2.44, 2.56, lay));
  float edge = min(min(abs(lay - .5), abs(lay - 1.5)), abs(lay - 2.5)); c *= mix(.72, 1., smoothstep(.0, .16, edge));
  float bed = sin(p.y * 3.1 + fb(p * .35) * 7.); c *= 1. + .05 * bed + .13 * (fb(p * 2.4) - .5);
  vec3 g = peb(p * (lay > 2.5 ? .62 : .95) + floor(lay + .5) * 3.7); float on = step(.52, g.y), m = smoothstep(.03, -.03, g.x) * on; vec3 stone = c * (lay > 2.5 ? .84 : 1.17) * (1. - .22 * g.z); c = mix(c * (1. - .2 * smoothstep(.16, .0, g.x) * on), stone, m);
  // Granite
  float gr = smoothstep(.42, .5, b.g + (fb(p * 2.) - .5) * .25), rim = smoothstep(.3, .46, b.g); float cr = n2(p * 3.3) ; vec3 G = mix(vec3(.60, .59, .57), vec3(.74, .73, .70), smoothstep(.35, .7, n2(p * 1.3 + 4.))) * (.88 + .3 * step(.72, h(floor(p * 9.)))) ; G *= .86 + .3 * smoothstep(.0, .5, b.g - .5); c = mix(c * (1. - .35 * rim), G, gr);
  // Not looked at yet: darker, and nothing of what is in it.
  float know = smoothstep(.12, .3, seen); c = mix(c * vec3(.60, .58, .66), c, know); 
  float f = a.r + (fb(p * 1.6 + 2.) - .5) * .1, in0 = smoothstep(-.02, .03, f); vec3 L = vec3(1.);
  if (seen > .04 && f > -.35) {
    float full = smoothstep(.8, .98, seen), some = smoothstep(.42, .6, seen), gas = step(.5, a.a); 
    // wet rock round the pocket, then a dark lip
    c = mix(c, c * .5, full * smoothstep(-.3, 0., f) * (1. - gas)); float wav = .09 * sin(p.x * 2.3 + t * 1.7) + .05 * sin(p.x * 5.1 - t * 2.3), lev = a.g + wav, oilIn = smoothstep(-.06, .06, p.y - lev), wat = smoothstep(-.05, .05, p.y - a.b - .06 * sin(p.x * 3. + t));
    vec2 e = vec2(.09, 0.); float fx = texture2D(A, (p + e.xy + .5) / N).r - a.r, fy = texture2D(A, (p + e.yx + .5) / N).r - a.r; vec3 nn = normalize(vec3(-fx * 9., fy * 9., .55)); float sh = pow(max(0., dot(nn, normalize(vec3(-.5, .75, .6)))), 5.) * smoothstep(.5, .0, f);
    vec3 oil = mix(vec3(.055, .035, .03), vec3(.17, .10, .06), fb(p * 1.2 + vec2(t * .08, sin(t * .2)))) + sh * vec3(.75, .6, .42); oil += vec3(.5, .33, .16) * smoothstep(.13, .0, abs(p.y - lev - .07)) * .8;
    vec2 bb = vec2(p.x * 1.6, p.y * 1.6 + t * .7); vec3 bu = peb(bb); oil += vec3(.22, .15, .1) * smoothstep(.05, .0, abs(bu.x + .12)) * step(.8, bu.y);
    vec3 water = mix(vec3(.08, .34, .52), vec3(.14, .5, .68), fb(p * 1.4 + t * .1)) + sh * .5; vec3 empty = c * .33 * (.75 + .5 * smoothstep(0., .5, f)); vec3 inside = mix(empty, mix(oil, water, wat), oilIn);
    vec3 puff = mix(vec3(.62, .72, .18), vec3(.93, .94, .42), fb(p * 1.5 + vec2(sin(t * .3), t * .5))); if (gas > .5) inside = mix(empty, puff + sh * .5, step(a.g, a.b)); c = mix(c, inside, in0 * full);
    // Only thumped: a shape that shimmers. Grey when you cannot tell what it is.
    float sha = in0 * (1. - full) * smoothstep(.1, .3, seen), ring = smoothstep(.16, .0, abs(f - .03)) * (1. - full) * smoothstep(.1, .3, seen); vec3 tint = mix(vec3(.93, .93, .88), gas > .5 ? vec3(.86, .92, .25) : vec3(.93, .93, .88), some); float st = .5 + .5 * sin((p.x + p.y) * 5. - t * 1.5); c = mix(c, tint, sha * (some * gas > .5 ? .62 : .26 + .12 * st)); c = mix(c, some > .5 ? tint * 1.2 + .12 : vec3(1., .98, .88), ring * (.62 + .3 * st)); c *= 1. - .3 * smoothstep(-.12, 0., f) * (1. - in0) * full;
  }
  if (wave > 0.) { float w = length((p - vec2(flash, 0.)) * vec2(1., 1.)) - wave; c += vec3(1., .93, .7) * .5 * exp(-w * w * .5) * (1. - wave / 60.); }
  c *= mix(.62, 1., smoothstep(.0, 1.5, p.y)) * mix(1.06, .74, y); float sx = min(p.x, N.x - 1. - p.x); c *= mix(.8, 1., smoothstep(0., .9, sx)); c = pow(c, vec3(2.2)) * 1.25; gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
const H = T.DataUtils.toHalfFloat;
export function makeCut(G, kind) {
  const tex = d => { const t = new T.DataTexture(d, G.C, G.R, T.RGBAFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; }, a = new Uint16Array(G.N * 4), b = new Uint16Array(G.N * 4), A = tex(a), B = tex(b), E = EARTH[kind].map(c => { const k = new T.Color(c); return new T.Vector3(...k.getHexString().match(/../g).map(h => parseInt(h, 16) / 255)); });
  const m = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { A: { value: A }, B: { value: B }, N: { value: new T.Vector2(G.C, G.R) }, t: { value: 0 }, flash: { value: 0 }, wave: { value: 0 }, e0: { value: E[0] }, e1: { value: E[1] }, e2: { value: E[2] }, e3: { value: E[3] } } }), g = new T.PlaneGeometry(G.W, G.H); g.translate(G.W / 2, -G.H / 2, 0); const mesh = new T.Mesh(g, m);
  for (let i = 0; i < G.N; i++) { b[i * 4] = H(G.layer[i]); b[i * 4 + 1] = H(G.rock[i] === GRANITE ? 1 : 0); }
  return { mesh, color: EARTH[kind], tick(t, dt) { m.uniforms.t.value = t; const u = m.uniforms.wave; if (u.value > 0) { u.value += dt * 26; if (u.value > 58) u.value = 0; } }, ping(x) { m.uniforms.flash.value = x * 2; m.uniforms.wave.value = .1; },
    set(left, seen) { const lev = G.pockets.map((p, k) => p.kind === 'water' ? 0 : p.kind === 'gas' ? (left[k] > 0 ? 0 : 99) : levelOf(p, left[k])); for (let i = 0; i < G.N; i++) { const k = G.near[i], p = G.pockets[k]; a[i * 4] = H(p ? G.field[i] : -1); a[i * 4 + 1] = H(p ? lev[k] : 99); a[i * 4 + 2] = H(p ? p.kind === 'water' ? 0 : p.kind === 'gas' ? 50 : p.water > p.low ? 200 : p.water - .5 : 200); a[i * 4 + 3] = H(p?.kind === 'gas' ? 1 : 0); b[i * 4 + 2] = H(+seen[i] / 3); } A.needsUpdate = B.needsUpdate = true; }, free() { A.dispose(); B.dispose(); m.dispose(); g.dispose(); } };
}
