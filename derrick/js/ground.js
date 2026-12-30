// What lies under one piece of land, as a flat cut 1,600 m wide. Made from a seed and never changed by play.
// x runs across in metres, y runs down in metres. One main pocket holds oil, or only salty water. Around it lie gas
// pockets, water sands and lumps of granite that are best avoided.
import { rng, noise, clamp } from '../land/rng.js';

export const WIDE = 1600;
export const ROCK = {
  soil:  { name: 'Loose soil',  hard: .5,  colour: '#8a6b45' },
  clay:  { name: 'Clay',        hard: .75, colour: '#a07a55' },
  sand:  { name: 'Sandstone',   hard: 1,   colour: '#c9a56b' },
  shale: { name: 'Shale',       hard: 1.2, colour: '#6d6a68' },
  lime:  { name: 'Limestone',   hard: 1.8, colour: '#b9b4a2' },
  salt:  { name: 'Salt',        hard: .9,  colour: '#ded5d0' },
  dolo:  { name: 'Hard dolomite', hard: 2.4, colour: '#8f8575' },
  granite: { name: 'Granite',   hard: 4.5, colour: '#7b4a44' },
};
// How big a find is. bbl: barrels that can be brought up. deep: metres to the pocket. half: half its width. thick: metres.
export const SIZES = {
  small:  { name: 'Small',  bbl: [30e3, 80e3],   deep: [420, 760],   half: [110, 170], thick: [46, 64] },
  medium: { name: 'Medium', bbl: [130e3, 380e3], deep: [760, 1250],  half: [190, 280], thick: [56, 80] },
  large:  { name: 'Large',  bbl: [.7e6, 1.8e6],  deep: [1300, 1950], half: [300, 420], thick: [76, 108] },
  giant:  { name: 'Giant',  bbl: [3.5e6, 9e6],   deep: [2050, 2700], half: [450, 620], thick: [100, 145] },
};
export const sizeOf = bbl => bbl >= 2.6e6 ? 'giant' : bbl >= 5.2e5 ? 'large' : bbl >= 1.05e5 ? 'medium' : 'small';

const made = new Map();
// spec: { seed, size, oil, hard }. hard is missing on land from before there was a choice, 1 fair, 2 hard, 3 brutal. From 1 up, water
// lies under the oil and, in big finds, gas above it, both with a level top. From 2 up, faults may break the ground in two.
export function ground(spec) {
  const key = `${spec.seed}${spec.size}${spec.oil}${spec.hard || 0}`; if (made.has(key)) return made.get(key);
  const r = rng(spec.seed * 31 + 5), S = SIZES[spec.size], main = pocket(r, S, spec.oil ? 'oil' : 'water', r.in(S.half[1] + 90, WIDE - S.half[1] - 90)), hard = spec.hard || 0, deep = Math.round(main.y + 380), layers = [];
  // Layers get harder on the way down. Their edges roll a little, and rise over the pocket, because a fold is what traps oil.
  const order = ['soil', 'clay', ...Array.from({ length: 12 }, (_, k) => r.pick(k < 3 ? ['clay', 'sand', 'shale'] : k < 7 ? ['sand', 'shale', 'lime', 'salt'] : ['shale', 'lime', 'dolo', 'sand']))]; let y = 0;
  for (let k = 0; k < order.length && y < deep; k++) { const kind = order[k] === layers.at(-1)?.kind ? (order[k] === 'shale' ? 'lime' : 'shale') : order[k]; layers.push({ kind, top: y, roll: Math.min(45, 6 + y * .05) * r.in(.5, 1), wave: r.in(260, 520), s: r.int(1, 9e5) }); y += k === 0 ? r.in(40, 80) : r.in(90, 190) * (1 + y / 2600); }
  const G = { ...spec, deep, layers, main, pockets: [main], lumps: [], cells: [], bbl: 0, perm: r.in(.8, 1.3) };
  const clearOf = (x, y, d) => G.pockets.every(p => Math.hypot((x - p.x) / 1, (y - p.y) * 1.6) > d + p.half) && G.lumps.every(l => Math.hypot(l.x - x, l.y - y) > d + l.a);
  const strew = (n, make, d) => { for (let k = 0, go = 0; k < n && go < 160; go++) { const o = make(); if (clearOf(o.x, o.y, d)) { k++; (o.fluid ? G.pockets : G.lumps).push(o); } } }, down = () => r.in(200, main.y - 90);
  const many = main.y / 1000; strew(Math.round(1 + many * 1.6), () => ({ ...pocket(r, { deep: [200, main.y - 90], half: [32, 62], thick: [20, 34] }, 'gas', r.in(80, WIDE - 80)) }), 45);
  strew(Math.round(1 + many), () => ({ ...pocket(r, { deep: [180, main.y - 90], half: [60, 130], thick: [18, 30] }, 'water', r.in(120, WIDE - 120)) }), 30);
  strew(Math.round(2 + many * 3.2), () => ({ x: r.in(40, WIDE - 40), y: down(), a: r.in(28, 80), b: r.in(18, 42), t: r.in(-.5, .5) }), 30);
  if (hard) level(G, r, hard);
  // The oil in the main pocket is kept in small cells, so that every well empties the part it can reach.
  for (let x = main.x - main.half; x < main.x + main.half; x += 20) for (let y = main.y - main.thick - 120; y < main.y + main.sag + main.thick + 120; y += 10) if (hard ? bandAt(G, main, Math.round(x + 10), Math.round(y + 5)) === (spec.oil ? 'oil' : 'water') : inPocket(main, x + 10, y + 5)) G.cells.push([Math.round(x + 10), Math.round(y + 5)]);
  if (spec.oil) G.bbl = r.in(...S.bbl); made.set(key, G); return G;
}
// Splits the main pocket into gas, oil and water, and breaks the ground along a fault that runs through or beside it.
function level(G, r, hard) {
  const m = G.main; m.sag = m.half * r.in(.07, .15); if (m.fluid === 'oil') { m.water = m.y + m.sag * .35 + m.thick * r.in(.3, .5); if (m.thick > 36) m.gas = m.y - m.thick * r.in(.42, .58); }
  if (r() < [0, 0, .62, .9][hard]) G.fault = { x: m.x + m.half * r.in(-.45, .45), lean: r.in(-.35, .35), throw: Math.round(r.in(.75, 1.5) * m.thick + r.in(14, 34)) * (r() < .5 ? -1 : 1), y: m.y };
}
// Everything right of a fault has slid up or down. This says where a point was before that.
export const before = (G, x, y) => G.fault && x > G.fault.x + (y - G.fault.y) * G.fault.lean ? y - G.fault.throw : y;
// Gas, oil or water at a point of a pocket, or null outside it.
export function bandAt(G, p, x, y) { const v = before(G, x, y); if (!inPocket(p, x, v)) return null; return p.gas != null && v < p.gas ? 'gas' : p.water != null && v > p.water ? 'water' : p.fluid; }
// A pocket is an arch: thickest in the middle, bending down towards its ends.
function pocket(r, S, fluid, x) { const half = r.in(...S.half); return { fluid, x, y: r.in(...S.deep), half, thick: r.in(...S.thick) / 2, sag: half * r.in(.12, .3) }; }
export function inPocket(p, x, y, more = 0) { const u = (x - p.x) / (p.half + more); if (u <= -1 || u >= 1) return false; return Math.abs(y - (p.y + p.sag * u * u)) < (p.thick + more) * Math.sqrt(1 - u * u); }
// Metres to the edge of a pocket, near enough. 0 inside.
export function toPocket(p, x, y) { if (inPocket(p, x, y)) return 0; let d = 1e9; for (let u = -1; u <= 1.001; u += .1) { const h = p.thick * Math.sqrt(Math.max(0, 1 - u * u)), cx = p.x + u * p.half, cy = p.y + p.sag * u * u; d = Math.min(d, Math.hypot(x - cx, Math.max(0, Math.abs(y - cy) - h))); } return d; }
export const inLump = (l, x, y, more = 0) => { const c = Math.cos(l.t), s = Math.sin(l.t), dx = x - l.x, dy = y - l.y; return ((dx * c + dy * s) / (l.a + more)) ** 2 + ((dy * c - dx * s) / (l.b + more)) ** 2 < 1; };
export function topOf(G, k, x) { const L = G.layers[k]; if (!L) return 1e9; if (k === 0) return 0; const m = G.main, u = (x - m.x) / (m.half * 1.7), rise = Math.exp(-u * u) * m.sag * Math.min(1, L.top / m.y); return L.top + L.roll * noise(x / L.wave, k * 3.1, L.s) - rise; }
export function rockAt(G, x, y) { y = before(G, x, y); for (const l of G.lumps) if (inLump(l, x, y)) return 'granite'; for (let k = G.layers.length - 1; k > 0; k--) if (y >= topOf(G, k, x)) return G.layers[k].kind; return G.layers[0].kind; }
export const fluidAt = (G, x, y) => { y = before(G, x, y); return pocketAt(G, x, y); };
const pocketAt = (G, x, y) => G.pockets.find(p => inPocket(p, x, y)) || null;

// ---- What a scan shows ----
// Level 0: nothing but talk. 1: a walk, which finds oil leaking out. 2: a line of sound. 3: a full picture. Better scans are
// surer, sit nearer the truth and are sharper. off: metres the picture is wrong by. blur: how soft its edges are.
export const SCANS = [
  { name: 'Only talk', off: 420, blur: 260, err: .95 },
  { name: 'Walk the land', cost: 6e3, days: 3, off: 300, blur: 190, err: .7, yes: .72, no: .22, text: 'A geologist looks for oil leaking out of the ground. Cheap, and often enough to say no.' },
  { name: 'Sound line', cost: 45e3, days: 8, off: 120, blur: 80, err: .38, yes: .86, no: .17, text: 'Trucks shake the ground and listen to the echo. Shows the layers and roughly where a pocket is.' },
  { name: '3D scan', cost: 170e3, days: 14, off: 30, blur: 24, err: .14, yes: .97, no: .05, text: 'Thousands of microphones. Shows the pocket, the gas and the hard lumps almost exactly.' },
];
// Whether each scan points to oil is settled by the seed, so scanning twice tells you nothing new.
// On the first four pieces of land the machines are never wrong, so nobody loses their company to one bad reading.
export function reading(plot, level) {
  const G = ground(plot), r = rng(plot.seed * 7 + level * 101), S = SCANS[level]; let p = .55; const says = [];
  for (let k = 1; k <= level; k++) { const q = rng(plot.seed * 13 + k * 977), T = SCANS[k], good = plot.fair && k > (plot.hard > 1 ? 2 : 1) ? plot.oil : q() < (plot.oil ? T.yes : T.no); says[k] = good; p = p * (good ? T.yes : 1 - T.yes) / (p * (good ? T.yes : 1 - T.yes) + (1 - p) * (good ? T.no : 1 - T.no)); }
  const slip = rng(plot.seed * 17 + 3), a = slip.in(-1, 1), b = slip.in(-1, 1), like = plot.like * Math.exp(S.err * r.in(-.8, .8));
  return { level, chance: p, says, x: clamp(G.main.x + a * S.off, 60, WIDE - 60), y: Math.max(150, G.main.y + b * S.off * .6), off: S.off, blur: S.blur, half: G.main.half * (1 + a * S.err * .3), bbl: like, lo: like * Math.exp(-S.err), hi: like * Math.exp(S.err) };
}
// How hard the rock is on the way down: 1 is ordinary sandstone.
export function hardTo(plot, deep) { const G = ground(plot); let a = 0, n = 0; for (let y = 30; y < deep; y += 40) { a += ROCK[rockAt(G, G.main.x, y)].hard; n++; } return n ? a / n : 1; }
export const hardWord = h => h < 1.1 ? 'Soft' : h < 1.5 ? 'Medium' : h < 1.9 ? 'Hard' : 'Very hard';
// Metres from a point to the nearest oil. 0 in it.
export function toOil(G, x, y) { const m = G.main; if (bandAt(G, m, x, y) === 'oil') return 0; if (!G.cells.length) return 1e9; let d = 1e9; for (const [a, b] of G.cells) d = Math.min(d, Math.hypot(a - x, b - y)); return Math.max(1, d - 8); }
