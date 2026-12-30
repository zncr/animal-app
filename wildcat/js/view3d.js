// The 3D picture: land, water, buildings, pipes, and what is known of the ground below. It only reads the game.
// This file keeps the scene in step with the game, answers the page, and holds the models of buildings. The rest is in view/:
//   kit.js      scale, shared colours and clocks, and the simple shapes models are made of
//   land.js     ground and water          ways.js     roads, streams, fields, worn earth, and routes along them
//   plants.js   trees and grass           sky.js      sky, sun, moon, time of day
//   air.js      haze, shadows of clouds, dark under trees and round buildings, tone of the whole picture
//   town.js     cities and buyers         fleet.js    melts models into single shapes and draws them all
//   pipes.js    pipelines                 traffic.js  trucks, cars, ships, gulls
//   effects.js  smoke, fire, weather      under.js    everything below ground
//   bloom.js    halos round lamps at night
import * as THREE from '../vendor/three.module.min.js';
import { MapControls } from '../vendor/MapControls.js';
import { N, RIVALS, BUILDINGS } from './data.js';
import { X, Y, at, inside, RES } from './geology.js';
import { done, covers } from './survey.js';
import { hash, noise, clamp } from './rng.js';
import { down, U, up, calm, grainTile, relief, mat, box, can, rod, set, pad, ball, lamp, roof, lying, turn, part } from './view/kit.js';
import { makeLand } from './view/land.js';
import { makeWays } from './view/ways.js';
import { makePlants } from './view/plants.js';
import { makeSky } from './view/sky.js';
import { makeAir, ground as asGround, shadeSites, shadeLamps } from './view/air.js';
import { makeBloom } from './view/bloom.js';
import { makeFleet, melt, scrap } from './view/fleet.js';
import { makePipes } from './view/pipes.js';
import { makeTraffic, MOVERS } from './view/traffic.js';
import { makeEffects } from './view/effects.js';
import { makeUnder } from './view/under.js';
import { taken } from './flow.js';
import { city, PLACES } from './view/town.js';

// ---- Models, all from simple shapes ----
// Each gives a group made with box, can, rod and the others in view/kit.js, about 1.5 to 3.5 cells wide, standing on y = 0.
// Pieces wrapped in part() move; see view/fleet.js for the names. userData.puffs says where smoke, steam, flames or
// lights come from: [{ at: [x, y, z], what }]. when: 'burned' shows it only while gas is being burned.
const WIN = { fx: 1 }, puffs = (o, ...p) => { o.userData.puffs = p.map(([what, at, when]) => ({ what, at, when })); return o; };
const blades = (r, c = '#f4f6f6') => part('blade', set(...[0, 1, 2].map(k => { const m = box(r * .11, r, .02, c, 0, .04); const o = set(m); o.rotation.z = k * 2.0944; return o; }), lying(can(.05, .12, '#d5dadb', 0, 0, 0, .05, 6), 0, 0, 0, 'x')));
const turbine = (x, z, t, foot) => { const o = set(can(.055, t + foot, '#eef1f1', 0, -foot, 0, .035, 7), box(.11, .11, .26, '#e4e8e8', 0, t - .03, -.03), lamp(0, t + .12, -.08, '#ff5a40', .04)), b = blades(.92); b.position.set(0, t + .03, .15); o.add(b); o.position.set(x, 0, z); return o; };
const FARM = [[-1.7, -.9], [0, -1.5], [1.75, -.8], [-.95, 1.1], [1, 1.25]];
const MODELS = {
  derrick(c = '#c8391f') {
    const L = [], w = .42, t = 2.5; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.push(rod([a * w, .16, b * w], [a * .1, t, b * .1], .035, c));
    for (let k = 0; k < 5; k++) { const f = k / 5, g = (k + 1) / 5, s = w - (w - .1) * f, q = w - (w - .1) * g, y = .16 + (t - .16) * f, z = .16 + (t - .16) * g; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const P = (u, v, y) => a ? [a * u, y, v] : [v, y, b * u]; L.push(rod(P(s, -s, y), P(s, s, y), .018, c), rod(P(s, k % 2 ? s : -s, y), P(q, k % 2 ? -q : q, z), .015, c)); } }
    const block = part('block', set(box(.13, .16, .13, '#e0a82e', 0, -.08), can(.012, .5, '#2f3a3c', 0, .08))); block.position.y = 1.45; const drill = part('string', set(box(.055, 1.5, .055, '#aab4b5', 0, 0), box(.02, 1.5, .06, '#c8391f', .02, 0), can(.12, .05, '#59666a', 0, .02, 0, .12, 8))); drill.position.y = .2;
    return puffs(set(pad(1.7), box(1, .16, 1, '#59666a', 0, .02), L, box(.26, .1, .26, '#2f3a3c', 0, t), block, drill, box(.5, .3, .4, '#e6e2d6', .62, .05, .58, WIN), box(.54, .04, .44, c, .62, .35, .58), lying(can(.1, .5, '#3f7f94', 0, 0, 0, .1, 8), -.62, .18, .5), lying(can(.1, .5, '#3f7f94', 0, 0, 0, .1, 8), -.62, .18, .25), box(.5, .16, .34, '#7a5a3a', -.6, .05, -.55), box(.44, .02, .28, '#4a3728', -.6, .21, -.55, { fx: 0 }), ...[0, 1, 2, 3].map(k => lying(can(.025, .9, '#9aa5a6', 0, 0, 0, .025, 5), .15, .09, .66 + k * .055)), rod([.1, .2, .05], [.62, .1, -.62], .018, '#59666a'), lamp(.3, 1.1, .3), lamp(-.3, 1.1, -.3), lamp(.2, 1.8, -.2)), ['beacon', [0, t + .16, 0]], ['glow', [0, 1, 0]]);
  },
  // The first rigs were timber, with a walking beam that lifted the chisel and a shed for the steam engine.
  cable() { const w = '#9b7448', L = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.push(rod([a * .4, .05, b * .4], [a * .1, 2.4, b * .1], .04, w)); for (let k = 0; k < 5; k++) { const s = .4 - .3 * k / 5, q = .4 - .3 * (k + 1) / 5, y = .1 + k * .46; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const P = (u, v, y) => a ? [a * u, y, v] : [v, y, b * u]; L.push(rod(P(s, -s, y), P(s, s, y), .025, w), rod(P(s, -s, y), P(q, q, y + .46), .018, w)); } } const beam = part('beam', set(box(1.2, .07, .08, '#7b5836', 0, -.03))); beam.position.set(-.55, .72, 0); return puffs(set(pad(1.7), L, box(.24, .1, .24, '#7b5836', 0, 2.4), beam, box(.09, .7, .09, w, -.55), box(.5, .34, .5, '#8a6a48', -.95 + .4, .05, .55, WIN), roof(.58, .16, .58, '#5d4a3a', -.55, .39, .55), can(.035, .4, '#2f3a3c', -.42, .45, .55), can(.01, 1.9, '#2f3a3c', 0, .1), can(.17, .28, '#7b5836', .55, .05, -.45, .17, 9), can(.17, .28, '#7b5836', .55, .05, -.05, .17, 9)), ['smoke', [-.42, .85, .55]], ['glow', [0, .8, 0]]); },
  head(c = '#3b4a4c') { return set(pad(1), can(.13, .08, '#7c8688', 0, .05), can(.075, .42, c, 0, .1), box(.36, .07, .07, c, 0, .24), box(.07, .07, .36, c, 0, .36), can(.06, .03, '#c8391f', .2, .26, 0, .06, 8), can(.06, .03, '#c8391f', -.2, .26, 0, .06, 8), can(.045, .1, '#e0a82e', 0, .52, 0, .045, 8), ...[[-.42, -.42], [.42, -.42], [.42, .42], [-.42, .42]].map(([x, z]) => box(.03, .2, .03, '#e6e2d6', x, .05, z))); },
  jack(c = '#c8391f') {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .1, 10, 1, false, -.75, 1.5), mat(c)); head.rotation.x = Math.PI / 2; head.position.set(.5, -.02, 0); head.rotation.y = 0; const beam = part('beam', set(box(1.25, .1, .1, c, -.02, -.05), box(.13, .4, .11, c, .68, -.26), box(.16, .22, .2, '#2f3a3c', -.6, -.15))); beam.position.y = .92;
    const crank = part('crank', set(box(.42, .08, .05, '#2f3a3c', .1, -.04, .13), box(.42, .08, .05, '#2f3a3c', .1, -.04, -.13), box(.18, .22, .06, '#e0a82e', .28, -.11, .13), box(.18, .22, .06, '#e0a82e', .28, -.11, -.13))); crank.position.set(-.5, .34, 0);
    return set(pad(1.7), box(1.5, .06, .36, '#59666a', -.08, .05), rod([.18, .1, -.18], [0, .9, 0], .035, '#2f3a3c'), rod([.18, .1, .18], [0, .9, 0], .035, '#2f3a3c'), rod([-.2, .1, -.18], [0, .9, 0], .035, '#2f3a3c'), rod([-.2, .1, .18], [0, .9, 0], .035, '#2f3a3c'), box(.24, .26, .2, '#59666a', -.5, .1), box(.22, .18, .24, c, -.78, .1), beam, crank, can(.05, .3, '#59666a', .69, .05), can(.012, .5, '#cfd6d6', .69, .3), box(.24, .06, .06, '#59666a', .69, .22));
  },
  esp() { return set(pad(1), can(.1, .5, '#2d6f7d', -.1, .05), box(.3, .06, .06, '#2d6f7d', -.1, .3), box(.4, .44, .26, '#dfe4e2', .36, .05, .1), box(.03, .34, .2, '#2d6f7d', .15, .1, .1), rod([.2, .12, 0], [-.1, .5, 0], .015, '#22292b'), rod([.36, .5, .1], [.36, .85, .1], .015, '#7c8688'), lamp(.36, .88, .1)); },
  sep() {
    const v = (z, r) => [lying(can(r, 1.05, '#dfe4e2'), 0, .44, z), ball(r, '#dfe4e2', -.52, .44, z, undefined, 10, 7), ball(r, '#dfe4e2', .52, .44, z, undefined, 10, 7), box(.09, .32, r * 1.7, '#7c8688', -.34, .05, z), box(.09, .32, r * 1.7, '#7c8688', .34, .05, z), can(.04, .16, '#c8391f', 0, .44 + r, z, .04, 6)];
    return puffs(set(pad(1.9), v(.12, .22), v(.62, .13), rod([.75, 0, -.62], [.75, 1.5, -.62], .03, '#7c8688'), can(.05, .1, '#4a5254', .75, 1.5, -.62, .07, 8), rod([.5, .3, -.1], [.75, .2, -.62], .022, '#e0a82e'), can(.09, .7, '#dfe4e2', -.6, .05, -.55), box(.32, .3, .26, '#e6e2d6', -.1, .05, -.62, WIN), rod([-.6, .6, -.55], [-.3, .5, .1], .02, '#7c8688')), ['flame', [.75, 1.62, -.62], 'burned']);
  },
  office() { return set(pad(1.9), box(1.15, .5, .6, '#f0ede4', -.05, .05, -.35, WIN), box(1.25, .07, .7, '#c8391f', -.05, .55, -.35), box(.4, .24, .4, '#dcd6c6', -.3, .62, -.35, WIN), box(.16, .26, .02, '#7a4a3a', .1, .05, -.04), rod([.72, 0, .55], [.72, 1.5, .55], .025, '#7c8688'), box(.42, .26, .03, '#c8391f', .5, 1.2, .55), box(.42, .08, .035, '#f4f4f0', .5, 1.28, .55), can(.02, .7, '#7c8688', -.45, .85, -.4), box(.3, .1, .16, '#3f7f94', -.5, .05, .5), box(.15, .08, .14, '#22313a', -.52, .15, .5), box(.3, .1, .16, '#e6e2d6', -.02, .05, .5), box(.15, .08, .14, '#22313a', -.04, .15, .5), lamp(.25, .42, -.02), rod([-.55, .62, -.6], [-.55, 1.15, -.6], .015, '#7c8688')); },
  tank() { const o = [pad(1.9)]; for (const [x, z] of [[-.44, -.44], [.44, -.44], [-.44, .44]]) o.push(can(.36, .68, '#f0ede4', x, .05, z, .36, 18), can(.375, .04, '#c8391f', x, .62, z, .375, 18), can(.36, .07, '#d5d1c5', x, .73, z, .05, 18), rod([x + .37, .05, z + .06], [x + .37, .74, z + .06], .012, '#59666a')); return set(o, box(.5, .2, .18, '#2c3436', .5, .05, .5), lying(can(.09, .36, '#e9ecea', 0, 0, 0, .09, 8), .44, .26, .5), box(.13, .18, .17, '#c8391f', .72, .1, .5), rod([-.44, .1, 0], [.44, .1, -.44], .03, '#59666a'), lamp(0, .98, 0), rod([0, 0, 0], [0, .95, 0], .018, '#59666a')); },
  pump() { return puffs(set(pad(1.7), box(.95, .44, .55, '#2d6f7d', -.15, .05, -.3, WIN), roof(1.05, .2, .65, '#dcd6c6', -.15, .49, -.3), lying(can(.15, .3, '#7c8688'), .42, .24, .38), lying(can(.1, .3, '#c8391f'), .12, .24, .38), lying(can(.15, .3, '#7c8688'), -.32, .24, .38), lying(can(.1, .3, '#c8391f'), -.62, .24, .38), box(1.35, .06, .3, '#59666a', -.1, .05, .38), can(.05, .5, '#4a5254', .5, .4, -.3), lamp(.2, .4, .02)), ['smoke', [.5, .95, -.3]]); },
  comp() { return puffs(set(pad(1.7), box(1.1, .5, .55, '#e0a82e', -.1, .05, -.3, WIN), box(1.2, .06, .65, '#59666a', -.1, .55, -.3), can(.055, .75, '#7c8688', -.4, .6, -.3), can(.055, .75, '#7c8688', .05, .6, -.3), can(.16, .1, '#4a5254', .28, .6, -.3), part('fan', set(box(.28, .015, .05, '#dfe4e2', 0, 0), box(.05, .015, .28, '#dfe4e2', 0, 0))).translateX(.28).translateY(.71).translateZ(-.3), lying(can(.12, .8, '#dfe4e2'), 0, .24, .4), ball(.12, '#dfe4e2', -.4, .24, .4, undefined, 8, 6), ball(.12, '#dfe4e2', .4, .24, .4, undefined, 8, 6), can(.05, .3, '#e0a82e', .62, .05, .4), lamp(.35, .4, 0)), ['smoke', [-.4, 1.4, -.3]], ['smoke', [.05, 1.4, -.3]]); },
  inject() { return set(pad(1.3), can(.2, .5, '#3f8fc4', -.3, .05, -.2), can(.21, .03, '#e6e2d6', -.3, .52, -.2), can(.08, .4, '#3b4a4c', .3, .05, .1), can(.09, .03, '#3f8fc4', .3, .45, .1, .09, 8), rod([-.2, .15, -.1], [.3, .25, .1], .035, '#3f8fc4'), box(.3, .22, .22, '#dfe4e2', -.25, .05, .35)); },
  helium() { return puffs(set(pad(2.2), can(.22, 1.95, '#dfe4e2', -.6, .05, -.3), ball(.22, '#dfe4e2', -.6, 2, -.3, undefined, 12, 7), can(.24, .04, '#a072d6', -.6, 1.2, -.3), can(.16, 1.45, '#dfe4e2', -.12, .05, -.3), ball(.16, '#dfe4e2', -.12, 1.5, -.3, undefined, 10, 6), rod([-.6, 1.6, -.3], [-.12, 1.2, -.3], .03, '#7c8688'), box(.7, .46, .6, '#a072d6', .6, .05, -.4, WIN), box(.76, .05, .66, '#e6e2d6', .6, .51, -.4), ...[0, 1, 2].map(k => lying(can(.13, .8, '#f0ede4', 0, 0, 0, .13, 10), .15, .2, .3 + k * .3)), lamp(-.6, 2.27, -.3, '#ff6a50')), ['steam', [-.12, 1.75, -.3]]); },
  lith() { return puffs(set(pad(2.6), ...[[-.65, .2, '#3fae9f'], [.35, .2, '#7fdccf'], [-.65, .85, '#5fc9bb'], [.35, .85, '#c4efe6']].flatMap(([x, z, c]) => [box(.92, .08, .58, '#e9e4d4', x, .05, z), box(.82, .02, .48, c, x, .125, z)]), box(.8, .56, .5, '#e6e2d6', -.4, .05, -.85, WIN), box(.86, .05, .56, '#46b4a6', -.4, .61, -.85), can(.16, .8, '#dfe4e2', .35, .05, -.85), can(.16, .6, '#dfe4e2', .75, .05, -.85), can(.2, .2, '#f7f7f2', 1.05, .05, .5, .01)), ['steam', [.35, .95, -.85]]); },
  geo() { const tower = x => { const o = new THREE.Mesh(new THREE.LatheGeometry([[.46, 0], [.38, .3], [.31, .6], [.3, .78], [.34, 1], [.3, 1], [.25, .75]].map(p => new THREE.Vector2(...p)), 16), mat('#e6e2d6')); o.position.set(x, .05, -.3); return o; }; return puffs(set(pad(2.4), tower(-.6), tower(.45), box(1.5, .36, .46, '#46b4a6', 0, .05, .75, WIN), box(1.56, .05, .52, '#e6e2d6', 0, .41, .75), rod([-.6, .15, .2], [-.6, .15, .6], .05, '#c8703a'), rod([.45, .15, .2], [.45, .15, .6], .05, '#c8703a'), can(.03, .7, '#7c8688', 1, .05, .3), box(.3, .02, .02, '#7c8688', 1, .7, .3)), ['steam', [-.6, 1, -.3]], ['steam', [.45, 1, -.3]]); },
  // The land has a round hole here (see view/ways.js), and this lines it: benches going down, with a haul road.
  mine() {
    const ring = (r1, y1, r2, y2, c) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, Math.abs(y1 - y2) || .001, 26, 1, true), mat(c, { side: THREE.DoubleSide })); m.geometry.scale(-1, 1, 1); m.geometry.computeVertexNormals(); m.position.y = (y1 + y2) / 2; return m; }, flat = (r, q, y, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(q, r, 26).rotateX(-Math.PI / 2), mat(c)); m.position.y = y; return m; }, o = [], C = ['#c2a57c', '#ab8d65', '#937653', '#775e45'];
    for (let k = 0; k < 4; k++) { const r = 1.3 - k * .27, y = .1 - k * .3; o.push(ring(r, y, r - .07, y - .3, C[k]), flat(r - .07, r - .27, y - .3, C[k])); } o.push(flat(.24, 0, -1.1, '#4d3d2d'), new THREE.Mesh(new THREE.TorusGeometry(1.4, .16, 5, 26).rotateX(Math.PI / 2).translate(0, .02, 0), mat('#b99b70')), can(2.05, .6, '#a08a68', 0, -.5, 0, 1.45, 26, true));   // the last is a bank outside the rim, for land that slopes away
    for (let k = 0; k < 20; k++) { const a = k * .33, y = .06 - k * .045, r = 1.2 - k * .036, m = box(.42, .05, .15, '#d3bb93', Math.cos(a) * r, y - .09, -Math.sin(a) * r); m.rotation.y = a + Math.PI / 2; o.push(m); }
    const digger = set(box(.2, .1, .16, '#e0a82e', 0, .06), box(.26, .06, .2, '#22292b'), rod([.08, .14, 0], [.28, .34, 0], .02, '#e0a82e'), rod([.28, .34, 0], [.42, .1, 0], .02, '#e0a82e')); digger.position.set(-.1, -.78, .42);
    return puffs(set(o, digger, box(.55, .62, .46, '#c8391f', 1.55, -.1, -1.05, WIN), roof(.62, .16, .54, '#59666a', 1.55, .52, -1.05), rod([1.5, .55, -1], [.85, .1, -1.55], .045, '#3b4a4c'), can(.36, .34, '#6d573f', .75, -.05, -1.6, .02, 9), can(.02, .8, '#7c8688', 1.75, .5, -1.05), lamp(1.75, 1.35, -1.05)), ['dirt', [0, -.4, 0]]);
  },
  platform() { const o = [box(2.2, .16, 2.2, '#6d7a7c', 0, .9), box(2.26, .05, 2.26, '#e0a82e', 0, .86), box(1.9, .7, 1.9, '#8b979a', 0, .2)]; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { o.push(rod([a * .95, 1.06, b * .95], [a * .95, 1.26, b * .95], .012, '#e6e2d6')); const q = part('legs', set(can(.085, 1, '#e0a82e', 0, -1, 0, .085, 8))); q.position.set(a * .85, .9, b * .85); o.push(q, rod([a * .85, .05, b * .85], [b * .85, .5, -a * .85], .035, '#e0a82e')); } return set(o, box(.5, .34, .5, '#f0ede4', -.75, 1.06, -.75, WIN), can(.22, .02, '#3f7f94', -.75, 1.4, -.75), lamp(1, 1.3, 1), lamp(-1, 1.3, 1)); },
  // Stands on the shore facing the sea along x. The jetty is drawn out to where the water is deep enough.
  port() { const o = [pad(3)]; for (const [x, z] of [[-1, -.85], [-1, .1], [-.05, -.85]]) o.push(can(.42, .6, '#f0ede4', x, .05, z, .42, 18), can(.435, .05, '#2d6f7d', x, .56, z, .435, 18), can(.42, .06, '#d5d1c5', x, .65, z, .05, 18)); const deck = part('reach', set(box(1, .08, .34, '#a9aeac', .5, .04), box(1, .06, .06, '#7a5a3a', .5, .12, .1), box(1, .06, .06, '#e0a82e', .5, .12, 0))); deck.position.x = .5; const head = part('head', set(box(.34, .1, 2.1, '#a9aeac', .1, .03), ...[-.8, 0, .8].map(z => can(.06, 3.2, '#7c8688', .1, -3.1, z, .06, 6)), ...[-.35, .15].flatMap(z => [box(.1, .55, .1, '#e0a82e', .1, .13, z), rod([.1, .66, z], [.5, .8, z], .03, '#e0a82e'), rod([.5, .8, z], [.62, .42, z], .025, '#e0a82e')]), box(.18, .2, .2, '#e6e2d6', .06, .13, .8, WIN), lamp(.1, .42, -.9, '#ff6a50'), lamp(.1, .42, .95, '#7fffb0'))); return set(o, box(.75, .36, .5, '#dfe4e2', -.1, .05, .95, WIN), box(.82, .05, .56, '#c8391f', -.1, .41, .95), box(.3, .2, .3, '#2d6f7d', .75, .05, .35), rod([.9, .05, -.9], [.9, 1.1, -.9], .03, '#e0a82e'), lamp(.9, 1.15, -.9), deck, head); },
  wind() { return set(...FARM.map(([x, z]) => set(can(.16, 1.2, '#b9b4a6', x, -1.12, z, .14, 8), turbine(x, z, 1.95, .9))), box(.34, .26, .24, '#dfe4e2', .1, -.02, .1), box(.36, .7, .26, '#a9aeac', .1, -.72, .1)); },
  seawind() { return set(...FARM.map(([x, z]) => { const l = part('legs', set(can(.09, 1, '#e0a82e', 0, -1, 0, .09, 8))); l.position.set(x, .42, z); return set(l, can(.15, .05, '#59666a', x, .42, z, .15, 8), turbine(x, z, 2.2, -.4)); })); },
  solar() { const o = [pad(3.4)]; for (let k = 0; k < 5; k++) { const z = -1.25 + k * .62; for (let j = 0; j < 4; j++) { const p = set(box(.72, .025, .42, '#1c3a66', 0, 0, 0), box(.74, .012, .02, '#9db4d0', 0, .022, 0), box(.012, .012, .42, '#9db4d0', 0, .022, 0), box(.75, .02, .45, '#cfd6d6', 0, -.012, 0)); p.rotation.x = .5; p.position.set(-1.18 + j * .79, .26, z); o.push(p); } o.push(box(3.1, .16, .03, '#8b9292', 0, .05, z)); } return set(o, box(.26, .26, .2, '#dfe4e2', 1.45, .05, 1.5)); },
  battery() { const o = [pad(2.2)]; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const x = -.66 + j * .66, z = -.6 + k * .48; o.push(box(.56, .3, .26, '#f2f4f3', x, .05, z), box(.5, .05, .27, '#3fae6a', x, .24, z), box(.12, .04, .16, '#8b9292', x - .14, .35, z)); } return set(o, box(.4, .34, .3, '#c9d2d2', .6, .05, .82, WIN), box(.3, .3, .24, '#7c8688', 0, .05, .85), rod([-.6, .05, .85], [-.6, .9, .85], .025, '#7c8688'), box(.4, .03, .03, '#7c8688', -.6, .8, .85), lamp(.6, .45, .82, '#8fffb8')); },
  ccs() { return set(pad(1.7), can(.13, .08, '#7c8688', -.45, .05, .3), can(.075, .46, '#2f7fc4', -.45, .1, .3), box(.34, .07, .07, '#2f7fc4', -.45, .26, .3), box(.07, .07, .34, '#2f7fc4', -.45, .38, .3), box(.7, .4, .44, '#e9edec', .3, .05, -.35, WIN), box(.76, .05, .5, '#2f7fc4', .3, .45, -.35), can(.05, .45, '#7c8688', .55, .5, -.35), lying(can(.16, .7, '#dfe4e2'), .25, .28, .4), ball(.16, '#dfe4e2', -.1, .28, .4, undefined, 9, 6), ball(.16, '#dfe4e2', .6, .28, .4, undefined, 9, 6), rod([-.1, .28, .4], [-.45, .3, .3], .03, '#2f7fc4'), rod([.3, .3, -.1], [.3, .3, .3], .03, '#2f7fc4')); },
  refine() { const o = PLACES.refinery(), g = set(...o.children.slice()); g.scale.setScalar(.92); const w = set(g); w.userData.puffs = o.userData.puffs.map(p => ({ ...p, at: p.at.map(v => v * .92), when: 'busy' })); return w; },
};
const EXTRA = {
  // A building going up: a frame of steel, a crane and what is still to be used
  works: () => set(pad(1.7), ...[-.45, .15].flatMap(x => [-.4, .3].map(z => box(.05, .62, .05, '#c9862b', x, .05, z))), ...[.3, .62].flatMap(y => [box(.65, .04, .04, '#c9862b', -.15, y, -.4), box(.65, .04, .04, '#c9862b', -.15, y, .3), box(.04, .04, .7, '#c9862b', -.45, y, -.05), box(.04, .04, .7, '#c9862b', .15, y, -.05)]), box(.34, .16, .22, '#e8b92e', .55, .06, .35), rod([.55, .2, .35], [.05, 1.35, 0], .025, '#d8391f'), rod([.05, 1.35, 0], [.05, .75, 0], .008, '#222'), box(.12, .1, .12, '#8f9a9c', .05, .66, 0), box(.3, .12, .2, '#a8703c', .5, .05, -.5)), stop: () => set(new THREE.Mesh(new THREE.OctahedronGeometry(.45), mat('#ff2d1a', { fx: 3 }))), cap: () => set(box(.7, .5, .7, '#8f8674', 0, -.44), box(.3, .16, .3, '#6d6557', 0, .04), box(.05, .34, .05, '#c8391f', .22, .04, .22)) };
const model = key => MODELS[key] || (/flood/.test(key) ? MODELS.inject : MODELS.sep), TURBINES = ['wind', 'seawind'];

export function createView(canvas, labels, onPick) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), small = matchMedia('(pointer: coarse)').matches, sharp = () => Math.min(small ? 1.75 : 2, devicePixelRatio || 1);
  gl.setPixelRatio(sharp()); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.toneMapping = THREE.CustomToneMapping; gl.toneMappingExposure = .68;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .5, 1000), ctl = new MapControls(cam, canvas);
  ctl.enableDamping = true; ctl.dampingFactor = .09; ctl.minDistance = 7; ctl.maxDistance = 330; ctl.maxPolarAngle = 1.48; ctl.zoomToCursor = true;
  const hemi = new THREE.HemisphereLight('#dfeefa', '#7d6a50', 1.5), sun = new THREE.DirectionalLight('#fff0d4', 2.7), still = calm();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 1; sun.shadow.camera.far = 420; sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; scene.add(hemi, sun, sun.target); makeAir(U.grain.value = grainTile());
  const stuff = new THREE.Group(), below = new THREE.Group(), ghost = new THREE.Group(), sky = makeSky(scene, sun, hemi), effects = makeEffects(scene), fleet = makeFleet(stuff), pipes = makePipes(stuff), traffic = makeTraffic(scene, fleet, effects); scene.add(stuff, below, ghost); below.visible = false;
  // One picture for the whole time the page is open, never put into the page itself: leases, scan results and the chosen spot are painted on it and laid over the land.
  const paint = document.createElement('canvas'); paint.width = paint.height = 2048; const drape = new THREE.CanvasTexture(paint); drape.flipY = false; drape.premultiplyAlpha = true; drape.anisotropy = 4;
  let mode = 'oil', g = null, land = null, ways = null, plants = null, under3 = null, rel = null, low = false, lit = '', litAt = 0, made = new Map(), moving = [], tags = [], deepTags = [], xray = 0, dirty = true, thinned = false, ghosted = '', seen = new Set(), cycle = true;
  const h = (x, y) => rel.h(x, y), ground = i => up(g.world.height[i]), deck = i => Math.max(ground(i), 0);

  // ---- A new game ----
  function setGame(game) {
    for (const m of made.values()) remove(m); made.clear(); fleet.forget(); effects.clear(); pipes.reset(); ghost.clear(); ghosted = ''; seen.clear(); moving = []; deepTags = []; if (land) { scene.remove(land.group); land.dispose(); plants.dispose(); ways.dispose(); below.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); below.clear(); }
    g = game; const w = g.world; rel = relief(w); ways = makeWays(w); land = makeLand(w, rel, ways, drape); land.ranges(low); asGround(land.group); plants = makePlants(stuff, w, rel, ways, w.seed ?? g.seed, gl); plants.quality(low); under3 = makeUnder(g, below); traffic.setGame(g, ways, rel); scene.add(land.group); land.under(xray); plants.show(!xray);
    const mid = at(N / 2, N / 2); ctl.target.set(N / 2, ground(mid), N / 2); cam.position.set(N / 2 + 30, 62, N / 2 + 92); ctl.update(); dirty = arrive = true; flight = null; lit = ''; sky.snap();
  }
  function quality(v) { low = v; gl.setPixelRatio(low ? 1 : sharp()); sun.castShadow = !low; W = 0; land?.ranges(low); if (land) asGround(land.group); plants?.quality(low); sky.set(cycle && !low && !still); lit = ''; dirty = true; }
  // The sun follows the view, so that shadows stay sharp near you and cost nothing far away. It moves by whole dots of
  // its picture, so that the edges of shadows do not crawl when you do.
  const aside = new THREE.Vector3(), upward = new THREE.Vector3(), mid = new THREE.Vector3();
  function light(t) {
    const dist = cam.position.distanceTo(ctl.target), size = 2 ** (Math.round(Math.log2(clamp(dist * .86, 13, 105)) * 3) / 3), d = U.sun.value, dot = size / 1024, aim = `${Math.round(d.x * 90)},${Math.round(d.z * 90)}`; mid.copy(ctl.target).sub(cam.position).setY(0).setLength(size * .3).add(ctl.target); mid.x = Math.round(mid.x / 5) * 5; mid.z = Math.round(mid.z / 5) * 5; mid.y = 0;
    const key = `${mid.x},${mid.z},${size}`; if (key === lit && (aim === light.aim || t - litAt < 1.5)) return; lit = key; light.aim = aim; litAt = t;
    aside.set(0, 1, 0).cross(d).normalize(); upward.copy(d).cross(aside); const a = mid.dot(aside), b = mid.dot(upward); mid.addScaledVector(aside, Math.round(a / dot) * dot - a).addScaledVector(upward, Math.round(b / dot) * dot - b);
    sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(d, 190); sun.shadow.radius = clamp(.045 / dot, 1.1, 3.2); const c = sun.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.updateProjectionMatrix(); dirty = true;
  }

  // ---- Keeps the scene in step with the game. Only what changed is rebuilt. ----
  const remove = m => { m.parent?.remove(m); if (m.userData.under) under3.drop(m); else m.traverse(o => { if (!o.userData.shared) o.geometry?.dispose(); }); };
  const keep = (key, group, make) => { let m = made.get(key); if (!m) { m = make(); m.userData.key = key; m.userData.under = group === below; group.add(m); made.set(key, m); dirty = true; } m.userData.live = true; return m; };
  const whole = o => { const m = new THREE.Mesh(melt(o), fleet.skin); m.castShadow = m.receiveShadow = true; m.userData.puffs = o.userData.puffs || []; scrap(o); return m; };
  // Puffs of a model, set out where it stands.
  const smoke = (name, list, o, f = {}, busy = true) => effects.puffs(name, still && !f.burned ? null : (list || []).filter(p => p.when === 'burned' ? f.burned > 1 : busy).filter(p => !still || p.what === 'flame').map(p => { const [x, y, z] = p.at, c = Math.cos(o.r || 0), s = Math.sin(o.r || 0), k = o.s || 1; return { what: p.what, x: o.x + (x * c + z * s) * k, y: o.y + y * k, z: o.z + (z * c - x * s) * k }; }));
  let smoking = new Set();
  function sync(extra = tagsNow.extra || []) {
    tagsNow.extra = extra; const list = [], F = g.flow?.nodes || {}, puffing = new Set(); let laid = false;
    for (const m of made.values()) m.userData.live = false; moving = [];
    const spot = (key, i, o = {}) => { const e = { key, x: X(i), y: deck(i), z: Y(i), ...o }; e.make ||= () => model(key)(); list.push(e); return e; };
    // A track to each new site and cleared ground under it
    const settle = (key, i, r, track, pit) => { if (seen.has(key)) return; seen.add(key); if (ways.site(key, i, r, track, pit)) laid = true; };
    for (const w of g.wells) {
      const own = w.owner === 1, jack = g.nodes.find(n => n.on === w.id), sea = g.world.height[w.i] < 0, rig = w.state === 'drilling' || w.state === 'decide', look = rig ? w.rig === 'cable' ? 'cable' : 'derrick' : w.state === 'plugged' || w.state === 'dry' ? 'cap' : jack ? jack.key : 'head', c = own ? undefined : RIVALS[w.owner - 2].colour, up1 = sea && look !== 'cap' ? 1.06 : 0;
      settle('w' + w.id, w.i, 1.05, !sea); if (up1) spot('platform', w.i, { legs: 1.2 - ground(w.i) });
      const o = spot(look, w.i, { key: look + (c && look !== 'cap' ? c : ''), make: look === 'cap' ? EXTRA.cap : () => (MODELS[look] || MODELS.head)(c), y: deck(w.i) + up1, on: rig ? w.state === 'drilling' : F['w' + w.id]?.oil > 1, r: look === 'jack' ? Math.floor(hash(w.id, 3, 8) * 8) * Math.PI / 4 : 0 });
      if (rig) { puffing.add('w' + w.id); smoke('w' + w.id, fleet.shape(o.key, o.make).puffs, o, {}, w.state === 'drilling'); }
      if (own && w.depth > 5) keep(`b${w.id}-${Math.round(w.depth / 40)}-${Math.round(w.run / 60)}-${w.found.length}-${w.comp?.how || ''}${w.comp?.stages || ''}${w.state === 'drilling' ? 'd' : ''}`, below, () => under3.bore(w));
    }
    for (const n of g.nodes) if (!n.on) {
      const id = 'n' + n.id, f = F[id] || {}, B = BUILDINGS[n.key] || {}, sea = g.world.height[n.i] < 0, e = {}; settle(id, n.i, { mine: 2, port: 1.9, wind: .6, solar: 2.1, office: 1.2 }[n.key] || 1.25, !sea, n.key === 'mine' ? 1.24 : 0);
      if (n.key === 'port') { const b = traffic.berth(n.i); e.r = b.a; e.reach = b.reach; } if (sea) e.legs = 2.2 - ground(n.i); if (n.key === 'wind') e.y = ground(n.i); if (TURBINES.includes(n.key)) e.speed = still ? 0 : f.made != null && B.mw ? .25 + 3.2 * clamp(f.made / (B.mw * 24), 0, 1) : .9;
      const busy = f.made > 0 || Object.values(f.in || {}).some(v => v > 1) || n.key === 'mine', building = n.ready > g.day, o = building ? spot('works', n.i, { make: EXTRA.works, legs: e.legs }) : spot(MODELS[n.key] ? n.key : 'sep', n.i, { ...e, on: busy && !still }); if (building) continue; puffing.add(id); smoke(id, fleet.shape(o.key, o.make).puffs, o, f, busy);
    }
    for (const p of g.pipes) { const f = g.flow?.pipes[p.id]; if (f && f.stop >= 0 && f.cap === 0) spot('stop', p.path[f.stop], { make: EXTRA.stop, y: deck(p.path[f.stop]) + 1.3 }); if (!seen.has('p' + p.id)) { seen.add('p' + p.id); for (const i of p.path) ways.clear(X(i), Y(i), .3); laid = true; } }
    for (const k of [...ways.sites.keys()]) if (k[0] === 'n' && !g.nodes.some(n => 'n' + n.id === k)) { ways.fill(k, 1.33); seen.delete(k); }
    if (laid) { plants.prune(); dirty = true; } if (fleet.show(list)) dirty = true; if (pipes.sync(g, rel.top)) dirty = true; for (const k of smoking) if (!puffing.has(k)) effects.puffs(k, null); smoking = puffing; traffic.sync(g);
    shadeSites([...list.filter(o => !o.legs && o.key !== 'stop').map(o => { const q = fleet.shape(o.key, o.make).geo; if (!q.boundingBox) q.computeBoundingBox(); return [o.x, o.z, clamp((q.boundingBox.max.x - q.boundingBox.min.x) / 2, .3, 1.6)]; }), ...g.world.buyers.map(b => b.key === 'city' ? [X(b.i), Y(b.i), ways.size(b) * .62, .4] : [X(b.i), Y(b.i), 1])]);
    g.world.buyers.forEach((b, k) => { const m = keep(`town${k}-${b.key === 'city' ? Math.round(Math.log(Math.max(1, b.people)) * 6) : 0}`, stuff, () => { const m = whole(b.key === 'city' ? city(b, rel, ways.size(b)) : (PLACES[b.key] || PLACES.rail)()); m.position.set(X(b.i), deck(b.i), Y(b.i)); return m; }); smoke('town' + k, m.userData.puffs, m.position); });
    // One cut-open picture for each field, round the well with the most rock to show, and more for wells too far off to be in it
    const proved = {}; for (const w of g.wells) if (w.owner === 1 && w.state !== 'drilling') for (const f of w.found) if (f.pay > 0 && f.trap != null && f.fluid !== 'tight') (proved[f.trap] ||= []).push({ w, f });
    if (mode !== 'rock') for (const l of Object.values(proved)) { const shown = [], open = g.wells.filter(w => w.comp?.trap === l[0].f.trap && w.owner === 1); for (const o of l.sort((a, b) => b.f.pay - a.f.pay || a.w.id - b.w.id)) { if (shown.some(w => Math.hypot(X(w.i) - X(o.w.i), Y(w.i) - Y(o.w.i)) < 12)) continue; shown.push(o.w); const t = g.world.traps[o.f.trap]; keep(`f${o.w.id}-${o.f.k}-${mode}-${Math.round(taken(g, t) * 120)}-${open.filter(w => w.state === 'flowing' && w.open).map(w => w.id)}`, below, () => under3.field({ ...o, all: open, mode })); } }
    else for (const w of g.wells) if (w.owner === 1 && w.depth > 5) keep(`r${w.id}-${w.reached}-${g.surveys.filter(s => s.ends <= g.day).length}`, below, () => under3.wall(w.i));
    if (mode !== 'rock') for (const s of done(g, 's2d')) keep('s' + s.id, below, () => under3.curtain(s)); for (const s of done(g, 's3d')) for (const k of RES) keep(`h${s.id}-${k}`, below, () => under3.horizon(s, k));
    for (const s of done(g, 'walk')) for (const e of g.world.seeps) if (covers(s, e.i)) keep('seep' + e.i, stuff, () => seep(e.i));
    for (const s of g.surveys) if (s.ends > g.day) { const kind = { s2d: 'vibro', s3d: 'vibro', mag: 'plane', rad: 'plane', core: 'coring' }[s.key] || 'jeep', fly = kind === 'plane', m = keep('v' + s.id, stuff, () => { const o = new THREE.Group(), geo = fleet.shape(kind, MOVERS[kind]).geo; for (let k = 0; k < (kind === 'vibro' ? 3 : 1); k++) { const c = new THREE.Mesh(geo, fleet.skin); c.userData.shared = true; c.scale.setScalar(1.5); o.add(c); } if (kind === 'coring') o.position.set(X(s.i), deck(s.i), Y(s.i)); return o; });
      if (kind !== 'coring') moving.push(t => m.children.forEach((c, k) => { const v = fly ? .32 : .16, a = (still ? 0 : t * v) + s.id - k * .16, R = fly ? 13 : 7, x = clamp(X(s.i) + Math.cos(a) * R, 1, N - 2), y = clamp(Y(s.i) + Math.sin(a) * R, 1, N - 2); c.position.set(x, rel.top(x, y) + (fly ? 5 : .02), y); c.rotation.set(fly ? .35 : 0, -a - Math.PI / 2, 0, 'YXZ'); })); }
    for (const [k, m] of made) if (!m.userData.live) { remove(m); made.delete(k); dirty = true; }
    shadeLamps([...g.world.buyers.map(b => [X(b.i), Y(b.i), b.key === 'city' ? ways.size(b) * 1.5 : 2.6, b.key === 'city' ? .85 : .6]), ...list.filter(o => !o.legs && !['cap', 'stop', 'wind', 'solar', 'works'].includes(o.key)).map(o => [o.x, o.z, 1.9, .4]), ...effects.flames()]); tagsNow();
  }
  // Oil that has found its own way up: a black pool that lies on the ground.
  function seep(i) { const p = [0, 0, 0], ix = [], x0 = X(i), y0 = Y(i); for (let r = 1; r <= 3; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832, d = r / 3 * (.62 + noise(k / 2.7, i, 8) * .3); p.push(Math.cos(a) * d, 0, Math.sin(a) * d); const n = (k + 1) % 16, q = 1 + (r - 1) * 16; if (r === 1) ix.push(0, 1 + n, 1 + k); else ix.push(q - 16 + k, q - 16 + n, q + k, q - 16 + n, q + n, q + k); } for (let k = 0; k < p.length; k += 3) p[k + 1] = up(h(x0 + p[k], y0 + p[k + 2])) + .12 - .1 * Math.hypot(p[k], p[k + 2]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat('#120d0a', { roughness: .12, metalness: .5 })); m.position.set(x0, 0, y0); m.receiveShadow = true; return m; }

  // ---- What the page can ask for ----
  function repaint(draw) { const x = paint.getContext('2d'), s = 2048 / N; x.clearRect(0, 0, 2048, 2048); draw(x, s); drape.needsUpdate = true; }
  const pole = new THREE.CylinderGeometry(.05, .05, 6, 6), hoop = new THREE.TorusGeometry(.8, .07, 6, 26).rotateX(Math.PI / 2), white = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), red = new THREE.MeshBasicMaterial({ color: '#ff2d1a', toneMapped: false });
  function showGhost(o) {
    const key = JSON.stringify(o); if (key === ghosted) return; ghosted = key; for (const c of ghost.children) if (c.userData.own) c.geometry.dispose(); ghost.clear(); if (!o) return;
    if (o.model) { const m = fleet.ghost(MODELS[o.model] ? o.model : 'sep', () => model(o.model)()); m.position.set(X(o.i), deck(o.i), Y(o.i)); if (o.model === 'port') { const b = traffic.berth(o.i); m.rotation.y = b.a; } ghost.add(m); }
    if (o.i != null) { const c = o.bad ? red : white, p = new THREE.Mesh(pole, c), r = new THREE.Mesh(hoop, c); p.position.set(X(o.i), deck(o.i) + 3, Y(o.i)); p.visible = !o.flat; r.position.set(X(o.i), deck(o.i) + .3, Y(o.i)); ghost.add(p, r); }
    if (o.path) { const m = pipes.ghost(o.path, o.kind, o.size, rel.top); m.userData.own = true; ghost.add(m); if (o.stop >= 0) { const s = fleet.ghost('stop', EXTRA.stop), i = o.path[o.stop]; s.position.set(X(i), deck(i) + 1.3, Y(i)); ghost.add(s); } }
  }
  function showing(v) { mode = v; if (g) sync(); }
  function under(v) {
    xray = v; const on = v > 0; if (still || !U.now.value) U.xray.value = v; below.visible = on; land.under(on ? v : U.xray.value > .01 ? U.xray.value : 0); plants.show(!on); dirty = true; if (!on) deepTags = []; else marksNow(); tagsNow();
    if (flight) { ctl.target.copy(flight.b); cam.position.copy(flight.d); flight = null; } if (on && cam.position.y > 30) ctl.target.y = -8; else if (!on && ctl.target.y < 0) ctl.target.y = 0;
  }
  const marksNow = () => { const m = under3.marks(ctl.target, cam); if (m) { deepTags = m; tagsNow(); } };
  // The camera glides to where it is sent. A touch, a wheel or less motion ends that.
  let flight = null, arrive = false; ctl.addEventListener('start', () => { flight = null; });
  function go(to, pos) { if (still || arrive || to.distanceTo(ctl.target) > 80) { ctl.target.copy(to); cam.position.copy(pos); flight = null; } else flight = { a: ctl.target.clone(), b: to, c: cam.position.clone(), d: pos, t: 0 }; arrive = false; }
  function fly(t) { if (!flight) return; const o = flight; o.t ||= t; const k = clamp((t - o.t) / 650, 0, 1), e = k * k * (3 - 2 * k); ctl.target.lerpVectors(o.a, o.b, e); cam.position.lerpVectors(o.c, o.d, e); if (k === 1) flight = null; }
  // Keeps the camera out of the hills, and turning round the ground rather than a point deep inside it or high above.
  function clearHills(dt) { if (xray || flight) return; const e = (Math.max(0, up(h(ctl.target.x, ctl.target.z))) - ctl.target.y) * (1 - Math.exp(-dt * 4)); if (Math.abs(e) > 1e-4) { ctl.target.y += e; cam.position.y += e; } const p = cam.position; let top = 0; for (const [x, z] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) top = Math.max(top, up(h(p.x + x, p.z + z))); if (p.y < top + .9) p.y = top + .9; }
  // Down to the rock that holds the oil, looking into the cut. The rest of the view follows from there.
  const dive = (_, w) => { const f = w.found.filter(f => f.pay > 0).sort((a, b) => b.pay - a.pay)[0]; if (!f) return; const y = -down(g.world.tops[f.k][w.i]); go(new THREE.Vector3(X(w.i), y, Y(w.i)), new THREE.Vector3(X(w.i) + 6.5, y + 4.6, Y(w.i) + 9)); };
  const look = (i, near = 26) => { const d = cam.position.clone().sub(ctl.target).setLength(near), t = new THREE.Vector3(X(i), ground(i), Y(i)); d.y = Math.max(d.y, near * .52); d.setLength(near); go(t, d.add(t)); };
  // Starts something that lasts for some seconds. i: the cell where it happens, which weather and tremors do not need.
  // kind: blowout, fire, spill, storm, snow, dust or tremor. No seconds, or 0, ends what is going on of that kind.
  function effect(kind, i, seconds = 0) { if (!(seconds > 0)) return effects.stop(kind); const y = i == null ? 0 : deck(i) + (g.world.height[i] < 0 && g.wells.some(w => w.i === i) ? 1.06 : 0); effects.start(kind, i == null ? 0 : X(i), y, i == null ? 0 : Y(i), seconds); }
  // true: days pass slowly. false: always midday. A number from 0 to 1 holds one hour: 0 sunrise, .3 midday, .74 sunset, .88 night.
  function daylight(v) { cycle = v === true; sky.set(v === true ? !low && !still : v); }

  // Names float over places as ordinary page text.
  function tagsNow() {
    const want = [...g.world.buyers.map((b, k) => ({ key: 'b' + k, i: b.i, y: 2.6, text: b.name, cls: 'buyer' })), ...g.wells.filter(w => w.owner === 1 && w.state !== 'plugged').map(w => ({ key: 'w' + w.id, i: w.i, y: 3, text: w.state === 'drilling' ? `${w.name}: ${Math.round(w.depth).toLocaleString('en-GB')} m` : w.state === 'decide' ? `${w.name}: decide` : w.name, cls: w.state === 'decide' ? 'ask' : 'well' })), ...g.wells.filter(w => w.owner > 1).map(w => ({ key: 'w' + w.id, i: w.i, y: 2.8, text: RIVALS[w.owner - 2].name.split(' ')[0] + (w.state === 'dry' ? ': dry' : ''), cls: 'rival' })), ...[...made.keys()].filter(k => k.startsWith('seep')).map(k => ({ key: k, i: +k.slice(4), y: 1, text: 'Oil seep', cls: 'seep' })), ...deepTags, ...(tagsNow.extra || []).map(t => ({ key: 'x' + t.i + t.text, y: 2, cls: 'well', ...t }))];
    const old = new Map(tags.map(t => [t.key, t])); tags = want.map(t => { const e = old.get(t.key) || { el: labels.appendChild(document.createElement('span')) }; old.delete(t.key); if (e.text !== t.text) e.el.textContent = t.text; if (e.cls !== t.cls) e.el.className = t.cls; return Object.assign(e, t); }); for (const t of old.values()) t.el.remove();
  }
  const v3 = new THREE.Vector3(); function moveTags(w, hgt) { for (const t of tags) { v3.set(X(t.i), deck(t.i) + t.y, Y(t.i)); const far = cam.position.distanceTo(v3); v3.project(cam); const hide = v3.z > 1 || (t.cls === 'rival' && far > 75) || (t.cls === 'seep' && far > 110) || (t.deep && !xray); t.el.hidden = hide; if (!hide) t.el.style.transform = `translate(-50%,-100%) translate(${((v3.x + 1) / 2 * w).toFixed(1)}px,${((1 - v3.y) / 2 * hgt).toFixed(1)}px)`; } }

  // A tap, not a drag, picks the cell under the finger by stepping along the line of sight.
  let press = null; canvas.addEventListener('pointerdown', e => { press = press ? 'many' : { x: e.clientX, y: e.clientY, t: performance.now() }; });
  const release = e => { const p = press; press = null; if (!p || p === 'many' || e.type !== 'pointerup' || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8 || performance.now() - p.t > 600) return; const i = pick(e.clientX, e.clientY); if (i != null) onPick(i); };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  function pick(cx, cy) {
    const b = canvas.getBoundingClientRect(), d = new THREE.Vector3((cx - b.left) / b.width * 2 - 1, 1 - (cy - b.top) / b.height * 2, .5).unproject(cam).sub(cam.position).normalize(), p = cam.position.clone();
    for (let k = 0; k < 4000; k++) { p.addScaledVector(d, .12); const x = Math.round(p.x), y = Math.round(p.z); if (inside(x, y) && p.y <= Math.max(0, up(h(p.x, p.z)))) return at(x, y); if (p.y < -40) return null; } return null;
  }
  const wild = new THREE.Vector3(); let W = 0, H = 0, inset = [0, 0], goal = [0, 0], last = 0, grown = 0, bloom = null; function frame(t) {
    const w = canvas.clientWidth, hgt = canvas.clientHeight; if (w !== W || hgt !== H) { W = w; H = hgt; gl.setSize(w, hgt, false); cam.aspect = w / Math.max(1, hgt); cam.updateProjectionMatrix(); }
    if (!g || !w) return; const dt = clamp((t - last) / 1000, 0, .1); last = t; U.now.value = t / 1000; if (!still) U.time.value = t / 1000;
    inset = inset.map((v, k) => v + (goal[k] - v) * .2); cam.setViewOffset(w, hgt, inset[0] / 2, inset[1] / 2, w, hgt); ctl.target.x = clamp(ctl.target.x, 0, N); ctl.target.z = clamp(ctl.target.z, 0, N); fly(t); clearHills(dt); ctl.update(); const dist = cam.position.distanceTo(ctl.target);
    // The land fades to glass and back rather than snapping
    if (U.xray.value !== xray) { const d = xray - U.xray.value; U.xray.value = Math.abs(d) < .02 ? xray : U.xray.value + d * Math.min(1, dt * 7); land.under(U.xray.value); if (U.xray.value === xray) dirty = true; } if (xray) marksNow();
    const e = effects.tick(cam, ctl.target, dist, low, still); if (e.weather === 'storm' && !still && hash(t / 90 | 0, 1, 4) > .985) sky.strike(); U.white.value = clamp(U.white.value + (e.weather === 'snow' ? dt * .12 : -dt * .05), 0, 1);
    sky.update(dt, g.world, ctl.target, dist, e.weather, low); light(t / 1000); if (plants.look(cam, ctl.target)) thinned = true; if (thinned && t - grown > 300) { grown = t; thinned = false; dirty = true; } fleet.move(t / 1000); pipes.move(dt, still); traffic.frame(t / 1000, dt, cam, ctl.target, low, still); for (const f of moving) f(t / 1000);
    if (dirty && !low) gl.shadowMap.needsUpdate = true; dirty = false; if (e.shake) { wild.copy(cam.position); const a = e.shake * dist * .006; cam.position.x += Math.sin(t * .061) * a; cam.position.y += Math.sin(t * .083 + 1) * a; cam.position.z += Math.sin(t * .071 + 2) * a; }
    gl.render(scene, cam); const glow = low ? 0 : clamp(U.night.value * 2 - 1, 0, 1) * (1 - U.xray.value); if (glow > .02) (bloom ||= makeBloom(gl))(glow); moveTags(w, hgt); if (e.shake) cam.position.copy(wild);
  }
  // How much of the screen the panel covers, right and bottom, so the view can centre on what is left.
  const cover = (r, b) => { goal = [r, b]; };
  return { dive, showing, cover, quality, setGame, sync, repaint, showGhost, under, look, frame, cam, ctl, pick, effect, daylight, get xray() { return xray; } };
}
