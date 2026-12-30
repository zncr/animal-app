// What moves about by itself: tank trucks from the batteries to their buyers, some cars between the cities, tankers at sea and gulls.
import * as THREE from '../../vendor/three.module.min.js';
import { N } from '../data.js';
import { X, Y, BIOMES } from '../geology.js';
import { hash, clamp } from '../rng.js';
import { U, box, can, set, lying, lamp, ball, rod } from './kit.js';

export const MOVERS = {
  truck: () => set(box(.5, .05, .17, '#2c3436', 0, .05), lying(can(.085, .36, '#e9ecea'), -.06, .18, 0), box(.13, .17, .17, '#c8391f', .2, .07), box(.03, .07, .15, '#23323a', .262, .15), ...[-.17, -.08, .18].map(x => box(.07, .07, .19, '#15191a', x, 0)), lamp(.27, .1, .055, '#fff0c0', .035), lamp(.27, .1, -.055, '#fff0c0', .035)),
  car: () => set(box(.2, .06, .1, '#4d7d95', 0, .03), box(.1, .05, .09, '#22313a', -.01, .09), lamp(.1, .06, .03, '#fff0c0', .03), lamp(.1, .06, -.03, '#fff0c0', .03)),
  vibro: () => set(box(.62, .1, .26, '#d9a63c', 0, .1), box(.17, .22, .26, '#d9a63c', .25, .2), box(.03, .1, .22, '#22313a', .34, .27), box(.2, .16, .22, '#7c8688', -.2, .2), can(.12, .05, '#2f3a3c', -.02, .02), can(.03, .24, '#a9b2b2', -.02, .07), ...[-.22, .22].map(x => box(.16, .16, .32, '#15191a', x, 0))),
  jeep: () => set(box(.4, .1, .2, '#6d7f52', 0, .08), box(.2, .11, .19, '#e9e4d4', -.05, .18), ...[-.12, .12].map(x => box(.1, .1, .23, '#15191a', x, 0)), box(.04, .16, .04, '#c8391f', .28, 0, .2), ball(.03, '#e2b98f', .28, .19, .2, {}, 6, 4)),
  plane: () => set(lying(can(.07, .8, '#f0ede4', 0, 0, 0, .04), 0, 0, 0), box(.2, .02, 1.3, '#c8391f', .1, .04), box(.12, .02, .42, '#c8391f', -.38, .04), box(.13, .2, .02, '#c8391f', -.38, .03), rod([-.4, 0, 0], [-1.1, -.04, 0], .012, '#2f3a3c'), ball(.05, '#e0a82e', -1.1, -.04, 0, {}, 8, 6)),
  coring: () => set(box(.5, .09, .24, '#d9a63c', -.1, .08), ...[-.24, .06].map(x => box(.1, .11, .27, '#15191a', x, 0)), rod([.16, .1, -.06], [.2, 1, 0], .02, '#c8391f'), rod([.16, .1, .06], [.2, 1, 0], .02, '#c8391f'), can(.02, .95, '#a9b2b2', .2), box(.3, .04, .12, '#b98f5a', -.1, .18, .3)),
  ship: () => { const hull = new THREE.Shape([[-1.1, -.2], [.75, -.2], [1.2, 0], [.75, .2], [-1.1, .2]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(hull, { depth: .26, bevelEnabled: false }).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, box(0, 0, 0, '#a8382a').material), k = new THREE.Mesh(g.clone(), box(0, 0, 0, '#22323a').material); m.position.y = -.16; k.scale.set(1.01, .55, 1.01); k.position.y = .05; const o = set(m, k, box(1.5, .02, .3, '#7b5a48', .1, .19), box(.3, .34, .34, '#f0ede4', -.86, .19, 0, { fx: 1 }), box(.2, .1, .42, '#f0ede4', -.84, .5), can(.05, .22, '#e0a82e', -1.02, .5), lamp(-.7, .64, 0), lamp(1.02, .3, 0, '#ff6a50')); for (let x = -.45; x < .85; x += .26) o.add(box(.17, .035, .28, '#96705a', x, .2)); o.add(box(1.4, .03, .03, '#d9cfc0', .1, .24)); return o; },
};
const SHIPS = { coaster: .62, medium: 1, large: 1.55 }, SAIL = 4;   // days a tanker takes to pass out of sight

export function makeTraffic(scene, fleet, effects) {
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), paths = new Map(), lanes = new Map(); let ways = null, rel = null, runs = [], ships = [], shown = '', shore = [];
  const fresh = (key, n) => { const m = new THREE.InstancedMesh(fleet.shape(key, MOVERS[key]).geo, fleet.skin, n); m.count = 0; m.visible = false; m.frustumCulled = false; scene.add(m); return m; }, meshes = { truck: fresh('truck', 48), car: fresh('car', 32), ship: fresh('ship', 12) };
  // Gulls flap in the shader. They keep over the shore, wherever that is nearest.
  const gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.05, .28, 0, .02, 0, 0, .07, 0, 0, -.05, 0, 0, .07, -.28, 0, .02], 3)); gg.setAttribute('r', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: 42 }, (_, k) => hash(k, 9, 5))), 3)); gg.instanceCount = 14;
  const gu = { uTime: U.time, uAt: { value: new THREE.Vector3() }, uNight: U.night }, gulls = new THREE.Mesh(gg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: gu, vertexShader: 'attribute vec3 r; uniform float uTime; uniform vec3 uAt; varying float vS; void main(){ float a=uTime*(.22+r.x*.2)+r.y*6.283, R=2.+r.z*5.; vec3 p=position; float flap=sin(uTime*(5.+r.x*3.)+r.y*30.)*step(.1,sin(uTime*.5+r.z*20.)+.5); p.y+=abs(p.x)*flap*.7; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz; p+=uAt+vec3(cos(a)*R,2.2+r.x*2.5+sin(a*2.)*.4,sin(a)*R); vS=.8+.2*flap; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'varying float vS; uniform float uNight; void main(){ gl_FragColor=vec4(vec3(.96,.97,.98)*vS*(1.-uNight*.6),1.); }' })); gulls.frustumCulled = false; gulls.visible = false; scene.add(gulls);

  const measure = p => { const l = [0]; for (let k = 1; k < p.length; k++) l.push(l[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])); return { p, l, end: l[l.length - 1] }; };
  function lane(a, b) { const key = `${a}-${b}`; if (paths.has(key)) return paths.get(key); if (paths.size > 90) paths.delete(paths.keys().next().value); const p = ways.drive(a, b), r = p && measure(p); if (r) paths.set(key, r); return r; }
  const along = (r, d) => { let a = 0, b = r.l.length - 1; while (b - a > 1) { const m = (a + b) >> 1; r.l[m] <= d ? a = m : b = m; } const f = clamp((d - r.l[a]) / Math.max(1e-6, r.l[b] - r.l[a]), 0, 1), p = r.p[a], q = r.p[b]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, Math.atan2(-(q[1] - p[1]), q[0] - p[0])]; };
  function setGame(g, w, r) {
    ways = w; rel = r; paths.clear(); lanes.clear(); runs = []; ships = []; shown = ''; shore = []; const H = g.world.height, C = g.world.share[BIOMES.indexOf('coast')]; for (let y = 3; y < N - 3; y += 3) for (let x = 3; x < N - 3; x += 3) { const i = y * N + x; if (H[i] > 0 && H[i] < 14 && C[i] > .5 && (H[i + 3] < -8 || H[i - 3] < -8)) shore.push([x, y]); }
    const c = g.world.buyers.filter(b => b.key === 'city'), far = (p, q) => Math.hypot(X(p.i) - X(q.i), Y(p.i) - Y(q.i)); c.forEach((b, k) => { const o = c.filter(q => q !== b).sort((p, q) => far(p, b) - far(q, b))[k % 2], r = o && lane(b.i, o.i); if (r) for (let n = 0; n < 3; n++) runs.push({ kind: 'car', r, off: hash(k, n, 71) * r.end * 2, v: 1.5 + hash(k, n, 72) }); }); runs.base = runs.length;
  }
  // Buyers who fetch the oil themselves come from the nearest city.
  const fetcher = (g, i) => g.world.buyers.filter(b => b.key === 'city').sort((p, q) => Math.hypot(X(p.i) - X(i), Y(p.i) - Y(i)) - Math.hypot(X(q.i) - X(i), Y(q.i) - Y(i)))[0]?.name;
  function sync(g) {
    // Trucks: more of them the more oil goes by road
    const want = g.nodes.flatMap(n => { const f = g.flow?.nodes['n' + n.id] || {}; return [[f.truck, f.to], [f.collect, fetcher(g, n.i)], ...Object.values(f.trucked || {}).map(o => [o.q, o.to])].map(([q, to]) => { const b = q > 1 && g.world.buyers.find(b => b.name === to); return b && [n.i, b.i, clamp(Math.ceil(q / 300), 1, 3), n.id]; }).filter(Boolean); }), key = JSON.stringify(want);
    if (key !== shown) { shown = key; runs.length = runs.base; for (const [a, b, n, id] of want) { const r = lane(a, b); if (r) for (let k = 0; k < n * 2; k++) runs.push({ kind: 'truck', r, off: (k / (n * 2) + hash(id, 1, 3) * .1) * r.end * 2, v: 1.15 }); } }
    // Tankers: g.seas may not be there. One waits at the quay unless one is just leaving.
    const ports = g.nodes.filter(n => n.key === 'port'), old = new Map(ships.map(s => [s.id, s])); ships = []; if (!ports.length) return effects.puffs('ships', null);
    for (const s of g.seas?.ships || []) { const age = g.day - s.left - Math.ceil(s.port ?? 1); if (age > SAIL) continue; const port = ports[0]; ships.push({ id: s.id, port: port.i, size: SHIPS[s.ship] || 1, to: Math.max(0, age) / SAIL, at: old.get(s.id)?.at ?? Math.max(0, age - 1) / SAIL }); }
    for (const s of g.seas?.back || []) { const togo = s.home - g.day; if (togo > SAIL) continue; ships.push({ id: 'h' + s.id, port: ports[0].i, size: SHIPS[s.ship] || 1, to: Math.max(0, togo - 1) / SAIL, at: old.get('h' + s.id)?.at ?? togo / SAIL, home: true }); }
    for (const p of ports) if (!ships.some(s => s.port === p.i && s.at < .4)) ships.push({ id: 'q' + p.id, port: p.i, size: 1, to: 0, at: 0 });
  }
  // From each port: which way the sea lies, and the way out to the edge of the map.
  function berth(i) {
    if (lanes.has(i)) return lanes.get(i); const x = X(i), y = Y(i); let best = 0, low = 1e9; for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283; let v = 0; for (const d of [2, 3, 4.5, 7]) v += Math.max(-60, rel.h(x + Math.cos(a) * d, y - Math.sin(a) * d)); if (v < low) { low = v; best = a; } }
    let d = 1.6; while (d < 9 && rel.h(x + Math.cos(best) * d, y - Math.sin(best) * d) > -5) d += .2; const at = [x + Math.cos(best) * (d + .75), y - Math.sin(best) * (d + .75)], p = ways.sail(x + Math.cos(best) * (d + 3), y - Math.sin(best) * (d + 3), x > N / 2 ? 1 : -1), o = { a: best, at, reach: d - .5, r: p && measure([at, ...p.slice(1)]) }; lanes.set(i, o); return o;
  }
  const bend = (a, b, f) => { const q = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + q * clamp(f, 0, 1); };
  function frame(now, dt, cam, target, low, still) {
    const n = { truck: 0, car: 0, ship: 0 }, dist = cam.position.distanceTo(target), put = (k, x, y, z, a, s, pitch = 0) => { const m = meshes[k]; if (n[k] >= m.instanceMatrix.count) return; m.setMatrixAt(n[k]++, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, a, pitch, 'YZX')), S.setScalar(s))); };
    if (dist < 150) for (const c of runs) {
      if (low && c.kind === 'car') continue; const all = c.r.end * 2; let d = (c.off + (still ? 0 : now * c.v)) % all; const back = d > c.r.end; if (back) d = all - d; let [x, z, a] = along(c.r, d); if (Math.hypot(x - target.x, z - target.z) > dist * 1.7 + 12) continue; if (back) a += Math.PI;
      const e = .13; x += Math.sin(a) * .06; z += Math.cos(a) * .06; const y = rel.lift(x, z), p = Math.atan2(rel.lift(x + Math.cos(a) * e, z - Math.sin(a) * e) - rel.lift(x - Math.cos(a) * e, z + Math.sin(a) * e), 2 * e); put(c.kind, x, Math.max(.02, y) + .015, z, a, dist > 60 ? 1.5 : 1, p);
    }
    const smoke = []; for (const s of ships) { s.at += s.home ? -clamp(s.at - s.to, 0, dt * .06) : clamp(s.to - s.at, 0, dt * .06); const b = berth(s.port), f = s.at, lie = b.a + Math.PI / 2; if (f >= .995) continue; let [x, z] = b.at, a = lie; if (b.r && f > 0) { const d = b.r.end * f * f * (2 - f); [x, z, a] = along(b.r, d); a = bend(lie, along(b.r, Math.min(b.r.end, d + 1.5))[2], d / 3); if (s.home) a += Math.PI * clamp(d / 3, 0, 1); } put('ship', x, (still ? 0 : Math.sin(now * .8 + s.port) * .015) - .02, z, a, s.size); if (f > 0 && !still) smoke.push({ x: Math.round(x), y: .8 * s.size, z: Math.round(z), what: 'smoke', size: s.size }); }
    if (ships.length) effects.puffs('ships', smoke);
    for (const k in meshes) { const m = meshes[k]; m.count = n[k]; m.visible = n[k] > 0; if (n[k]) m.instanceMatrix.needsUpdate = true; }
    let near = null, d = 32; if (!still && !low && dist < 55 && U.night.value < .5) for (const [x, y] of shore) { const q = Math.hypot(x - target.x, y - target.z); if (q < d) { d = q; near = [x, y]; } } gulls.visible = !!near && U.xray.value < .5; if (near) gu.uAt.value.set(near[0], .5, near[1]);
  }
  return { setGame, sync, frame, berth };
}
