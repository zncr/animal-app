// The places that buy: cities, the refinery, rail yards and the gas mains. Each is melted into one shape.
import * as THREE from '../../vendor/three.module.min.js';
import { X, Y } from '../geology.js';
import { hash } from '../rng.js';
import { box, can, rod, set, pad, ball, lamp, roof, lying, turn, up } from './kit.js';

const WALLS = { plains: ['#efe6d4', '#d8b48c', '#c9d2d2', '#b9674a'], desert: ['#e2c08e', '#d6a878', '#f0dfc0', '#c98a5c'], arctic: ['#b5483a', '#d9a63c', '#4d7d95', '#e9ecec'], coast: ['#f4f1e8', '#cfe0e0', '#e4c79a', '#9fb9c4'] }, ROOFS = { plains: ['#7a4a3a', '#5c5f63', '#8b6a4c'], desert: ['#c89664'], arctic: ['#eef3f6', '#dfe8ee'], coast: ['#b5573c', '#8f4634', '#5f7480'] }, STONE = ['#d9d3c4', '#b7a48c', '#9fb0b6', '#c9b697', '#8c9aa1', '#b98468'];
const W = { fx: 1 };

// Streets run on a grid 1.24 apart (see ways.js). Houses stand round the edge, and blocks rise towards the middle.
export function city(b, rel, R) {
  const o = [], cx = X(b.i), cy = Y(b.i), y0 = Math.max(0, up(rel.h(cx, cy))), id = b.i, S = 1.24, n = Math.ceil(R / S), rich = b.people / 6e4, wall = WALLS[b.region] || WALLS.plains, tile = ROOFS[b.region] || ROOFS.plains, puffs = [];
  for (let u = -n; u < n; u++) for (let v = -n; v < n; v++) for (let q = 0; q < 4; q++) {
    const x = (u + .5) * S + (q % 2 - .5) * .52, z = (v + .5) * S + ((q >> 1) - .5) * .52, d = Math.hypot(x, z) / R, k = (u + 50) * 400 + (v + 50) * 4 + q, h = s => hash(k, s, id); if (d > 1 || h(1) < d * d * .45) continue; const g = rel.h(cx + x, cy + z); if (g < 2.5) continue; const y = up(g) - y0, c = wall[k % wall.length];
    const tall = (.24 + h(2) * .6) * (1 + rich * 1.55 * Math.max(0, 1 - d * 1.55)); if (h(3) < .07 && d > .25) { o.push(tree(x, y, z, h(4))); continue; }
    if (d < .62 && (tall > .52 || d < .3)) { const w = .36 + h(5) * .1, t = STONE[(h(6) * STONE.length) | 0]; o.push(box(w, tall + .3, w, t, x, y - .3, z, W)); if (tall > 1.1) o.push(box(w * .7, tall * .22, w * .7, t, x, y + tall, z, W), box(.02, .26, .02, '#68757a', x, y + tall * 1.22, z)); else o.push(box(w * .5, .06, w * .4, '#7d878a', x + .04, y + tall, z)); }
    else if (b.region === 'desert') { const w = .26 + h(5) * .14, t = .16 + h(6) * .12; o.push(box(w, t + .3, .3, c, x, y - .3, z, W)); if (h(7) < .4) o.push(box(w * .5, .1, .18, c, x, y + t, z)); }
    else { const w = .27 + h(5) * .1, l = .24 + h(6) * .06, t = .15 + h(7) * .09, s = turn(set(box(w, t + .3, l, c, 0, -.3, 0, W), roof(w + .04, .12, l + .06, tile[(h(8) * tile.length) | 0], 0, t, 0)), h(9) < .5 ? 0 : Math.PI / 2); s.position.set(x, y, z); o.push(s); }
  }
  if (b.people > 25e3) { const x = R * .72, z = R * .5, y = up(rel.h(cx + x, cy + z)) - y0; if (rel.h(cx + x, cy + z) > 3) { o.push(box(.5, .4, .34, '#a9b0ae', x, y - .1, z, W), can(.045, .95, '#b9674a', x + .16, y, z)); puffs.push({ at: [x + .16, y + .95, z], what: 'smoke' }); } }
  const g = set(o); g.userData.puffs = puffs; return g;
}
const tree = (x, y, z, h) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.13 + h * .06), box(0, 0, 0, h < .5 ? '#4f7f3c' : '#638c40').material); m.position.set(x, y + .17, z); return m; };

export const PLACES = {
  rail() {
    const o = [pad(3.4)]; for (const z of [.55, 1.05]) { o.push(box(3.5, .03, .3, '#7a6a58', 0, .05, z), box(3.5, .03, .03, '#9aa2a4', 0, .08, z - .08), box(3.5, .03, .03, '#9aa2a4', 0, .08, z + .08)); }
    for (let k = 0; k < 4; k++) o.push(k ? box(.62, .26, .28, ['#8c4a34', '#3f5a63', '#8c4a34'][k - 1], -1.35 + k * .72, .15, .55) : set(box(.6, .24, .26, '#c8391f', -1.35, .15, .55), box(.24, .2, .28, '#c8391f', -1.5, .32, .55), can(.045, .16, '#2f3a3c', -1.16, .38, .55, .06), lamp(-1.03, .3, .55)));
    for (let k = 0; k < 3; k++) o.push(lying(can(.13, .56, '#22292b'), -.4 + k * .72, .3, 1.05), box(.5, .05, .2, '#4a5254', -.4 + k * .72, .13, 1.05));
    o.push(box(2, .42, .7, '#b9a27c', -.3, .05, -.7, W), roof(2.15, .3, .9, '#6d4a38', -.3, .47, -.7), box(2, .08, .24, '#c9c2b2', -.3, .05, -.1), can(.24, .7, '#a89a80', 1.25, .05, -.85), can(.26, .16, '#6d4a38', 1.25, .75, -.85, .02), rod([1.3, .05, .2], [1.3, .9, .2], .025, '#68757a'), lamp(1.3, .95, .2)); return set(o);
  },
  refinery() {
    const o = [pad(3.4)], s = '#dde3e1'; for (let k = 0; k < 5; k++) { const x = -1.35 + k * .5, t = 1.1 + (k * 7 % 4) * .4, r = .12 + (k % 2) * .06; o.push(can(r, t, s, x, .05, -.95), can(r + .05, .04, '#7c8688', x, t * .55, -.95), can(r + .05, .04, '#7c8688', x, t * .85, -.95), ball(r, s, x, t + .05, -.95, undefined, 10, 6), lamp(x, t + .22, -.95)); if (k) o.push(rod([x - .5, .5 + k * .1, -.95], [x, .5 + k * .1, -.95], .03, '#a9b2b2')); }
    o.push(can(.46, .55, '#f0ede4', -1, .05, 1), can(.47, .05, '#c8391f', -1, .56, 1), can(.46, .55, '#f0ede4', .05, .05, 1), can(.47, .05, '#c8391f', .05, .56, 1), box(.62, .4, .5, '#c9d2d2', 1.2, .05, .95, W), box(2.9, .06, .1, '#7c8688', 0, .32, 0), box(2.9, .05, .06, '#c8703a', 0, .42, .05)); for (const x of [-1.3, -.4, .5, 1.3]) o.push(box(.05, .3, .1, '#7c8688', x, .05, 0));
    o.push(box(.5, .46, .4, '#9b6a50', 1.25, .05, -.1), can(.07, 1.3, '#b9674a', 1.35, .5, -.15), rod([1.55, .05, -1.45], [1.55, 1.9, -1.45], .035, '#7c8688')); const g = set(o); g.userData.puffs = [{ at: [1.35, 1.8, -.15], what: 'steam' }, { at: [1.55, 1.95, -1.45], what: 'flame' }]; return g;
  },
  gasline() {
    const o = [pad(3.4)]; for (const [x, r] of [[-.95, .52], [.2, .4]]) { o.push(ball(r, '#f0ede4', x, r + .28, -.35), can(r + .02, .05, '#c8a13a', x, r + .26, -.35)); for (let k = 0; k < 6; k++) { const a = k * 1.047, c = Math.cos(a) * r * .85, q = Math.sin(a) * r * .85; o.push(rod([x + c, 0, -.35 + q], [x + c, r + .28, -.35 + q], .025, '#7c8688')); } }
    for (const z of [.75, 1.05]) o.push(lying(can(.09, 3.3, '#e0a82e'), 0, .24, z)); for (const x of [-1.2, -.3, .6]) o.push(box(.1, .3, .5, '#7c8688', x, .05, .9), can(.09, .05, '#c8391f', x, .48, .75)); o.push(box(.85, .42, .6, '#dfe4e2', 1.15, .05, -.6, W), box(.95, .07, .7, '#3f5a63', 1.15, .47, -.6), rod([1.4, .05, .3], [1.4, 1.1, .3], .025, '#7c8688'), lamp(1.4, 1.15, .3, '#ff6a50')); return set(o);
  },
};
