// The working sums: how hard the ground is, how the hours of a well are spent, how long things take to build,
// and what pushes oil to a well and up it. The pages show these same numbers, so what a player reads is what happens.
import { LAYERS, ROCKS, RIGS, MUD, CASING, BUILDINGS, PIPES, FLUIDS, CELL } from './data.js';
import { X, Y, biome, column, slopeAt } from './geology.js';
import { done, covers } from './survey.js';
import { noise, clamp } from './rng.js';
import { tell } from './money.js';

const BBL = .159, DAY = 86400;
// ---- The ground ----
// The same kind of rock is tougher in one place than another. REGION is what everyone knows about a region.
const REGION = { plains: .92, desert: 1.12, arctic: 1.08, coast: 1 };
export const stiff = (w, i) => REGION[biome(w, i)] * clamp(1 + .5 * noise(X(i) / 15, Y(i) / 15, 1311) + .2 * noise(X(i) / 6, Y(i) / 6, 1312), .55, 1.6);
export const knowsRock = (g, i) => ['s2d', 's3d', 'grav'].some(k => done(g, k).some(s => covers(s, i))) || g.wells.some(w => w.owner === 1 && w.reached > 3 && Math.hypot(X(w.i) - X(i), Y(w.i) - Y(i)) < 10);
export const thought = (g, i) => knowsRock(g, i) ? stiff(g.world, i) : REGION[biome(g.world, i)];
// The surface: a road, a level pad and the rig brought in. extra is a share of the usual price of moving a rig.
export function siteAt(g, i) {
  const w = g.world, h = w.height[i], b = biome(w, i), s = slopeAt(w, i), why = []; let days = 3, extra = 0;
  if (h < 0) { days += -h / 120; if (h < -300) why.push('very deep water'); else why.push('open sea'); }
  else {
    if (s > .06) { days += Math.min(16, s * 45); extra += Math.min(.7, s * 2); why.push(s > .2 ? 'a steep slope to cut a level pad into' : 'sloping ground to level'); }
    if (b === 'arctic') { days += 4; extra += .15; why.push('frozen ground that must not thaw'); }
    if (b === 'desert') { days += 2; extra += .06; why.push('soft sand under the road'); }
    if (h < 7) { days += 4; extra += .12; why.push('wet ground that needs piles'); }
  }
  days *= g.year < 1930 ? 1.5 : 1; return { days: Math.round(days), extra, why, score: clamp((days - 3) / 16 + extra * .3, 0, 1) };
}
const WORDS = ['Easy', 'Fair', 'Hard', 'Very hard'];
export function ease(g, i) { const s = siteAt(g, i), rock = thought(g, i), score = clamp(s.score * .5 + (rock - .55) / 1.05 * .6, 0, 1); return { score, word: WORDS[score < .26 ? 0 : score < .45 ? 1 : score < .65 ? 2 : 3], site: s, rock, rockWord: rock < .85 ? 'Softer than usual' : rock < 1.13 ? 'About usual' : rock < 1.35 ? 'Tougher than usual' : 'Very tough', sure: knowsRock(g, i) }; }

// ---- Hours on a rig ----
// bit: turning on the bottom. trip: pulling all the pipe out to change a worn bit, and running it back. case: steel and cement.
// log: lowering tools to measure the rock. site: before the rig starts. wait: putting trouble right.
export const JOBS = { site: 'Road, pad and moving in', bit: 'Bit cutting rock', trip: 'Pulling pipe to change the bit', case: 'Steel lining and cement', log: 'Measuring the rock', wait: 'Putting trouble right' };
const SHOES = [120, 980];   // metres at which a string of casing is set, before the last one at the bottom
// speed: metres an hour in ordinary sandstone. life: hours a bit lasts. pull: metres of pipe moved an hour.
export const bitOf = (rig, year) => rig === 'cable' ? { life: 30, pull: 1400, up: 1 } : { life: 34 + 46 * clamp((year - 1930) / 80, 0, 1), pull: 300 + 300 * clamp((year - 1940) / 60, 0, 1), up: 3 };
export const ON = 1.08;   // on the bottom, a rig that averages 24 m a day in all cuts at 1.08 m an hour
export const cutting = (g, p, team = 1) => RIGS[p.rig].rop * MUD[p.mud].drill * team * (g.perks?.drill || 1) / 24 * ON;
export const tripHours = (g, p, depth) => { const b = bitOf(p.rig, g.year); return b.up + 2 * depth / b.pull; };
export const caseHours = (p, depth) => (p.casing === 'full' ? 12 : 7) + depth / (p.casing === 'full' ? 85 : 130);
export const logHours = depth => 5 + depth / 260;
// Works through a hole on paper. layers: [{ bottom, hard }], down to deep and then side metres along the last one.
export function schedule(g, p, layers, deep, side = 0, team = 1) {
  const t = { site: siteAt(g, p.i).days * 24, bit: 0, trip: 0, case: 0, log: 0 }, v = cutting(g, p, team), life = bitOf(p.rig, g.year).life; let z = 0, worn = 0; const by = [];
  for (const L of layers) { const end = Math.min(deep, L.bottom); if (end <= z) continue; const h = (end - z) * L.hard / v; let left = h; while (worn + left > life) { left -= life - worn; worn = 0; t.trip += tripHours(g, p, z + (end - z) * (1 - left / h)); } worn += left; t.bit += h; for (const s of SHOES) if (s > z && s <= end) t.case += caseHours(p, s); by.push({ name: L.name, from: z, to: end, hours: h, rate: v / L.hard }); z = end; if (z >= deep) break; }
  if (side) { const L = layers.find(o => o.bottom >= deep) || layers.at(-1), h = side * L.hard / (v * .8); t.bit += h; t.trip += Math.floor((worn + h) / life) * tripHours(g, p, deep + side / 2); by.push({ name: 'Sideways', from: 0, to: side, hours: h, rate: v * .8 / L.hard }); }
  t.case += caseHours(p, deep + side); t.log = logHours(deep); const total = Object.values(t).reduce((a, b) => a + b, 0); return { ...t, by, total, days: total / 24 };
}
// What a crew expects at a place: the usual depth of each layer, moved so the target sits where the scans say.
export function expected(g, i, k, depth) {
  const f = thought(g, i), h = Math.max(0, g.world.height[i]), move = depth - (LAYERS[k].base + h);
  return LAYERS.map((L, n) => ({ name: L.name, hard: ROCKS[L.rock].hard * (n ? f : 1), bottom: n + 1 < LAYERS.length ? Math.max(20, LAYERS[n + 1].base + h + move * (n + 1 <= k ? LAYERS[n + 1].grow / (LAYERS[k].grow || 1) : 1)) : 9999 }));
}
export const shoeBetween = (a, b) => SHOES.find(s => s > a && s <= b);

// ---- Building time ----
const DAYS = { office: 30, jack: 4, esp: 6, sep: 12, tank: 10, pump: 24, comp: 30, inject: 40, helium: 170, lith: 260, geo: 220, port: 280, wind: 190, seawind: 420, solar: 120, battery: 80, ccs: 200, refine: 300, flood: 45, gasflood: 90, mine: 240 };
const LAY = { p3: 1.6, p6: 1.2, p12: .8, p24: .5 };   // km a day on easy ground
const slow = g => 1.6 - .6 * clamp((g.year - 1900) / 70, 0, 1);
export const buildDays = (g, key, i) => g.quick ? 0 : Math.max(1, Math.round((DAYS[key] || 20) * slow(g) * (1 + siteAt(g, i).score * .8)));
export function pipeDays(g, path, size) { if (g.quick) return 0; const w = g.world; let d = 1; for (let n = 1; n < path.length; n++) { const a = path[n - 1], b = path[n], l = Math.hypot(X(a) - X(b), Y(a) - Y(b)) * CELL, s = l ? Math.abs(w.height[a] - w.height[b]) / l : 0, z = w.height[b]; d += l / 1000 / LAY[size] * (1 + s * 5) * (z < 0 ? 2 : 1) * (biome(w, b) === 'arctic' ? 1.4 : 1); } return Math.round(d * slow(g)); }
export function day(g) {
  for (const n of g.nodes) if (n.ready === g.day) tell(g, 'good', `${BUILDINGS[n.key].name} is ready`, 'The builders have finished and it can start work.', n.i);
  for (const p of g.pipes) if (p.ready === g.day && p.km > 1) tell(g, 'good', 'Pipeline is ready', `The ${FLUIDS[p.kind].name.toLowerCase()} pipe has been welded, tested with water and buried.`, p.path[0]);
}

// ---- What moves the oil ----
export const REACH = 300, BORE = .1;   // metres: how far a well draws from, and the radius of the hole
// Pressure falls with the logarithm of distance, so most of the drop is right beside the well.
export const dropAt = r => clamp(Math.log(REACH / Math.max(BORE, r)) / Math.log(REACH / BORE), 0, 1);
// Days for oil r metres away to creep in. The same flow squeezes through an ever smaller ring, so it speeds up as it comes near.
export const creep = (r, pay, poro, q) => q > 0 ? Math.PI * r * r * pay * poro * .7 / (q * BBL) : Infinity;
export const pipeSums = (w, p, flow) => {
  const d = PIPES[p.size].d, F = FLUIDS[p.kind], L = Math.max(100, p.km * 1000), climb = w.height[p.path.at(-1)] - w.height[p.path[0]], top = Math.max(...p.path.map(i => w.height[i])) - w.height[p.path[0]];
  if (p.kind === 'gas' || !F.density) return { L, climb, top, gas: true }; const v = flow * BBL / DAY / (Math.PI * d * d / 4), rub = .028 * L / d * F.density * v * v / 2 / 1e5;
  return { L, climb, top, v, rub, lift: F.density * 9.81 * climb / 1e5, hours: v > 0 ? L / v / 3600 : Infinity, holds: Math.PI * d * d / 4 * L / BBL };
};
