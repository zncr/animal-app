// Drilling, done by hand. You hold a finger on the rock and the bit cuts its way there, turning slowly. Let go and it stops.
// Everything here is plain sums on one object, d, so it can be tested and saved. step() is called many times a second.
import { ground, rockAt, fluidAt, toPocket, toOil, bandAt, before, ROCK, WIDE } from './ground.js';
import { clamp, rng, hash } from '../land/rng.js';

// Rigs. max: metres of pipe. turn: metres it needs to bend through a full circle's sixth. speed: metres a second in soft rock.
// tough: how slowly the bit heats. see: metres of rock you can make out round the bit.
export const RIGS = [null,
  { name: 'Old cable rig',  max: 1100, turn: 185, speed: 34, tough: 1,   see: 55,  metre: 95,  cost: 0,     text: 'Reaches shallow oil and turns slowly.' },
  { name: 'Rotary rig',     max: 1800, turn: 155, speed: 46, tough: 1.3, see: 70,  metre: 105, cost: 260e3, text: 'Deeper, faster, and the bit stays cooler.' },
  { name: 'Power rig',      max: 2700, turn: 125, speed: 60, tough: 1.7, see: 90,  metre: 120, cost: 950e3, text: 'Reaches large pockets and can run flat along them.' },
  { name: 'Steering rig',   max: 3900, turn: 98, speed: 78, tough: 2.2, see: 120, metre: 140, cost: 5e6, text: 'A motor behind the bit turns it sharply. Reaches giants.' },
  { name: 'Diamond rig',    max: 5600, turn: 75,  speed: 98, tough: 3.2, see: 160, metre: 160, cost: 18e6,   text: 'Diamond teeth, sensors at the bit, and miles of pipe.' },
];
// Oil lights up more of the rock round it, so once you are in you can see which way it goes.
export const sight = (plot, d) => RIGS[d.rig].see * (d.hit && trace(plot, d) > .8 ? 1.9 : 1);
export const SETUP = 22e3, STEP = 6;   // to move the rig in; metres between points of the hole
// Mud is pumped down the pipe all the time. Heavy mud holds gas back, but is slow to drill with and leaks away into soft rock.
export const MUD = [null, { name: 'Light', speed: 1, leak: 1 }, { name: 'Medium', speed: .8, leak: 1.35 }, { name: 'Heavy', speed: .6, leak: 1.9 }];
export const mudFor = y => y < 1000 ? 2 : 3;   // what it takes to hold gas at that depth
export const DRAG = 55;   // metres of reach lost for every radian the hole bends, because bent pipe rubs
// Whether oil at this depth is likely out of reach: a hole that bends needs pipe to spare.
export const tooDeep = (rig, y, hard) => y + (hard ? 140 : 60) > RIGS[rig].max;
export const reach = d => rigOf(d).max - (d.drag || 0);
export const start = (plot, x, rig) => ({ mud: 1, drag: 0, bad: 0, kicks: 0, seed: plot.seed, x0: x, rig, x, y: 0, a: Math.PI / 2, path: [[Math.round(x), 0]], len: 0, cut: 0, heat: 0, cost: SETUP, contact: 0, gasOk: [], ask: null, burnt: 0, days: 2, drops: 0, wet: 0, best: 0, over: false });
const rigOf = d => RIGS[d.rig];
// 0 to 1: how much oil shows in the mud that comes back up. Warmer means nearer.
export function trace(plot, d) { const G = ground(plot); if (!plot.oil) return 0; const m = plot.hard ? toOil(G, d.x, d.y) : toPocket(G.main, d.x, d.y); return m === 0 ? 1 : clamp(Math.exp(-m / (plot.hard ? 170 : 230)) * .95, 0, .95); }
export const gasNear = (plot, d) => { let n = 0; const G = ground(plot), y = before(G, d.x, d.y); G.pockets.forEach((p, k) => { if (p.fluid === 'gas' && !d.gasOk.includes(k)) n = Math.max(n, clamp(1 - toPocket(p, d.x, y) / 110, 0, 1)); }); const m = G.main; if (m.gas != null && !d.gasOk.includes(0) && Math.abs(d.x - m.x) < m.half) n = Math.max(n, clamp(1 - Math.max(0, m.y - m.thick - y) / 110, 0, 1)); return n; };

// aim: [x, y] to turn towards. on: is the drill being pushed. dt in seconds. pays(c): takes money, false if there is none.
export function step(plot, d, aim, on, dt, pays = () => true) {
  const R = rigOf(d), G = ground(plot); if (d.over || d.ask) return d;
  if (!on) { d.heat = Math.max(0, d.heat - dt * .42); d.now = null; return d; }
  if (d.len >= reach(d)) { d.full = true; return d; } if (d.stuck && (d.stuck = false)) return d;
  const rock = rockAt(G, d.x, d.y), hard = ROCK[rock].hard, tough = plot.hard || 0, mud = MUD[d.mud || 1], v = R.speed / Math.pow(hard, .85) * (tough ? mud.speed : 1), go = Math.min(v * dt, reach(d) - d.len); d.now = rock;
  const aimed = d.a;
  // The bit bends towards the finger, never tighter than the rig allows, and cannot climb back up.
  if (aim) { let want = Math.atan2(aim[1] - d.y, aim[0] - d.x) - d.a; want = Math.atan2(Math.sin(want), Math.cos(want)); const near = Math.hypot(aim[0] - d.x, aim[1] - d.y) < 14 ? 0 : 1; d.a = clamp(d.a + clamp(want, -go / R.turn, go / R.turn) * near, -.16, Math.PI + .16); }
  if (tough) {
    d.drag += Math.abs(d.a - aimed) * DRAG;
    // Rock pushes back. A bit walks slowly to one side, and skids when it meets a new layer at a slant.
    d.a += go * [0, .00025, .0006, .0009][tough] * Math.min(2.4, hard) * (hash(plot.seed, Math.floor(d.y / 160), 5) < .5 ? -1 : 1);
    if (d.last && d.last !== rock) { const k = Math.min(.3, Math.abs(hard - ROCK[d.last].hard) * [0, .03, .075, .11][tough]) * (hash(plot.seed, Math.round(d.y / 12), 9) < .5 ? -1 : 1); d.a += k; if (Math.abs(k) > .045) { d.kicks++; d.skid = 1; } } d.last = rock; d.a = clamp(d.a, -.16, Math.PI + .16);
  }
  const c = go * R.metre * Math.pow(hard, .4) * (tough && hard < 1.6 ? mud.leak : 1); if (!pays(c)) { d.broke = true; return d; } d.broke = false; d.cost += c;
  const x = d.x + Math.cos(d.a) * go, y = d.y + Math.sin(d.a) * go; if (x < 8 || x > WIDE - 8 || y > G.deep - 5 || y < 25 && d.len > 60) { d.edge = true; return d; } d.edge = false;
  d.x = x; d.y = y; d.len += go; d.cut += go; const [px, py] = d.path.at(-1); if (Math.hypot(x - px, y - py) >= STEP) d.path.push([+x.toFixed(1), +y.toFixed(1)]);
  d.heat += dt * (hard < 1.1 ? -.12 : (hard - 1) * [.17, .19, .25, .3][tough] / R.tough); d.heat = Math.max(0, d.heat);
  if (d.heat >= 1) { d.burnt++; d.heat = 0; d.ask = 'burnt'; return d; }
  const p = fluidAt(G, x, y); if (p) {
    const k = G.pockets.indexOf(p), band = tough ? bandAt(G, p, x, y) : p.fluid; if (k === 0 && plot.oil && band === 'water') { d.bad += go; return d; }
    if (band === 'gas' && !d.gasOk.includes(k)) { if (tough && d.mud >= mudFor(y)) { d.gasOk.push(k); d.held = true; return d; } d.gas = k; d.ask = 'gas'; return d; } if (band === 'gas') return d;
    if (band === 'oil') { d.contact += go; d.best = Math.max(d.best, d.contact); if (!d.hit) { d.hit = true; d.struck = true; } }
    else if (band === 'water' && !d.gasOk.includes(k)) { d.gas = k; d.ask = p === G.main ? 'dry' : 'water'; }
  }
  return d;
}
// The choices when something goes wrong. price(d) in dollars. Each says plainly what it does.
export const TROUBLE = {
  gas: { title: 'Gas is pushing up the hole', text: 'You have cut into a gas pocket. The mud in the hole is being lifted out.', picks: {
    mud: { name: 'Pump in heavy mud', cost: 38e3, days: 3, text: 'Heavy enough to hold the gas down. Then you can drill straight on.' },
    back: { name: 'Pull back and go round', cost: 9e3, days: 2, text: 'Plug the last 100 m and steer another way.' },
    risk: { name: 'Keep drilling', cost: 0, days: 0, text: 'Free if it holds. About half the time it blows, which costs a lot and loses the last 200 m.' } } },
  water: { title: 'Water is pouring in', text: 'This sand is full of salty water, and it is washing out the hole.', picks: {
    seal: { name: 'Seal it with cement', cost: 24e3, days: 3, text: 'A steel pipe and cement, then drill on through.' }, back: { name: 'Pull back and go round', cost: 9e3, days: 2, text: 'Plug the last 100 m and steer another way.' } } },
  dry: { title: 'Only salty water', text: 'This is the pocket the scan showed, but there is no oil in it. The oil leaked away long ago, or never came.', picks: {
    stop: { name: 'Give up this hole', cost: 0, days: 0, text: 'You lose what you spent, and nothing more.' }, on: { name: 'Drill on', cost: 0, days: 0, text: 'Nothing on the scan says there is anything further down.' } } },
  burnt: { title: 'The bit has burnt out', text: 'It got too hot in hard rock. Let go for a moment now and then to let it cool, or steer round the hard parts.', picks: {
    swap: { name: 'Pull it up and fit a new one', cost: 21e3, days: 3, text: 'All the pipe comes out, and goes back in.' } } },
};
export function answer(plot, d, pick, r = rng(d.seed + Math.round(d.len) * 7)) {
  const T = TROUBLE[d.ask], P = T?.picks[pick]; if (!P) return { cost: 0 }; const was = d.ask; d.ask = null; d.cost += P.cost; d.days += P.days; let extra = 0, blew = false;
  if (['mud', 'seal', 'on'].includes(pick)) d.gasOk.push(d.gas); if (pick === 'back') back(d, 100); if (pick === 'stop') d.over = true;
  if (pick === 'risk') { if (r() < (plot.hard > 1 ? .6 : .4)) { extra = 160e3; blew = true; d.cost += extra; d.days += 12; back(d, 200); } else d.gasOk.push(d.gas); }
  return { cost: P.cost + extra, blew, was };
}
// Goes back up the hole, so that the bit can set off another way. The metres already paid for are gone.
export function back(d, far) {
  let left = far; while (d.path.length > 1 && left > 0) { const [x, y] = d.path.pop(), [a, b] = d.path.at(-1); const l = Math.hypot(x - a, y - b); left -= l; d.len = Math.max(0, d.len - l); }
  const [x, y] = d.path.at(-1), [a, b] = d.path.at(-4) || [x, y - 1]; d.x = x; d.y = y; d.last = null; d.a = d.path.length > 3 ? Math.atan2(y - b, x - a) : Math.PI / 2; d.full = d.edge = false; d.heat = 0; return d;
}
export const BACK = 9e3, CREW_FEE = .33;   // the crew steers for a third more
// After pulling back, the oil already cut has to be counted again along what is left of the hole.
export function recount(plot, d) { const G = ground(plot); let c = 0, bad = 0; for (let k = 1; k < d.path.length; k++) { const [x, y] = d.path[k], [a, b] = d.path[k - 1]; if (G.main.fluid !== 'oil') continue; const u = (x + a) / 2, v = (y + b) / 2, l = Math.hypot(x - a, y - b), band = plot.hard ? bandAt(G, G.main, u, v) : fluidAt(G, u, v) === G.main ? 'oil' : null; if (band === 'oil') c += l; else if (band === 'water') bad += l; } d.contact = c; d.bad = bad; return d; }

// ---- The crew ----
// They go for the middle of what the scan shows, follow the oil in the mud, run about halfway along the pocket once they are in, and stop. That leaves
// room for another well from the other side, and more to be won by steering yourself.
// Where the middle of the oil lies just ahead: what a good hand reads from the mud.
const bandMid = (G, d) => { const m = G.main, s = d.y - before(G, d.x, d.y), u = clamp((d.x - m.x) / m.half, -1, 1), top = Math.max(m.gas ?? -1e9, m.y + m.sag * u * u - m.thick * Math.sqrt(1 - u * u)), low = Math.min(m.water ?? 1e9, m.y + m.sag * u * u + m.thick * Math.sqrt(1 - u * u)); return s + (top + low) / 2; };
export const CREW_PICK = { gas: 'mud', water: 'seal', dry: 'stop', burnt: 'swap' };
export function helm(plot, d, seen, c) {
  const G = ground(plot), R = RIGS[d.rig], warm = trace(plot, d), side = c.side ||= seen.x >= d.x0 ? 1 : -1; c.x ??= seen.x; c.y ??= seen.y;
  if (plot.hard && d.mud < 3 && gasNear(plot, d) > .25) d.mud = 3; else if (plot.hard && d.mud > 1 && gasNear(plot, d) < .1) d.mud = 1;
  if (d.hit && (plot.hard ? trace(plot, d) < .9 : fluidAt(G, d.x, d.y) !== G.main)) { if ((c.out = (c.out || 0) + 1) > (plot.hard ? 40 : 6)) return null; } else c.out = 0;
  if (!d.hit && d.y > seen.y + 260 && warm < .3 || d.contact > G.main.half * (plot.hard ? .8 : 1.05) || d.full || d.edge || d.broke) return null;
  if (warm > .3 && !d.hit) { c.x += (G.main.x - c.x) * .01; c.y += ((plot.hard ? bandMid(G, { x: c.x, y: before(G, c.x, G.main.y) === G.main.y ? G.main.y : G.main.y + G.fault.throw }) : G.main.y) - c.y) * .01; }
  c.rest = d.heat >= .8 || c.rest && d.heat > .3; const u = clamp((d.x - c.x) / seen.half, -1, 1), bed = plot.hard && d.hit ? bandMid(G, d) : c.y + G.main.sag * u * u;
  let aim = d.hit ? [d.x + side * 200, d.y + clamp((bed - d.y) * 3, -90, 90)] : d.y < c.y - R.turn * 1.02 ? [c.x - side * (seen.half * .75 + R.turn), Math.max(d.y + 60, c.y - R.turn)] : [c.x - side * seen.half * .5, c.y + 4];
  if (Math.hypot(aim[0] - d.x, aim[1] - d.y) < 20) aim = [d.x, d.y + 200]; return { aim, on: !c.rest };
}
export function crew(plot, d, seen, pays, answerPays = () => {}) {
  const c = {}; for (let k = 0; k < 60000 && !d.over; k++) { if (d.ask) { answerPays(answer(plot, d, CREW_PICK[d.ask]).cost); recount(plot, d); continue; } const h = helm(plot, d, seen, c); if (!h) break; step(plot, d, h.aim, h.on, .05, pays); }
  return d;
}
// Where the hole would go from here if you kept steering at the same spot: a few points ahead, for the dotted line.
export function ahead(plot, d, aim, far = 240) { const R = rigOf(d), out = []; let { x, y, a } = d; for (let k = 0; k < far; k += 10) { let w = Math.atan2(aim[1] - y, aim[0] - x) - a; w = Math.atan2(Math.sin(w), Math.cos(w)); if (Math.hypot(aim[0] - x, aim[1] - y) < 14) break; a = clamp(a + clamp(w, -10 / R.turn, 10 / R.turn), -.16, Math.PI + .16); x += Math.cos(a) * 10; y += Math.sin(a) * 10; out.push([x, y]); } return out; }
