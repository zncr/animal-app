// The first lesson. It is a real game on a map where an old field is known, with the accidents left out.
// Each step says one thing, points at one thing, and moves on by itself when it has been done.
import { newGame } from './game.js';
import { N } from './data.js';
import { RES, X, Y, blockOf, biome, slopeAt } from './geology.js';
import { pipeLimit } from './flow.js';
import { call, stored, tanks } from './selling.js';

const dist = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b));
export function begin() {
  const g = newGame({ seed: 5, era: 'modern', harsh: 'gentle', name: 'Old Mill Oil', quick: true }), w = g.world; g.traits = g.more = g.rand = false;
  const t = w.traps.filter(t => t.fill && t.type === 'oil' && t.layer === RES[0] && w.height[t.crestAt] > 5 && biome(w, t.crestAt) === 'plains' && dist(t.crestAt, w.start) < 55).sort((a, b) => b.inPlace - a.inPlace)[0], well = t.crestAt;
  const free = [...Array(N * N).keys()].filter(i => blockOf(i) === blockOf(well) && dist(i, well) >= 2.4 && slopeAt(w, i) < .3 && w.height[i] > 5).sort((a, b) => dist(a, well) - dist(b, well)), sep = free[0], tank = free.find(i => dist(i, sep) >= 2.4 && pipeLimit(w, [sep, i], 'oil', 'p3', 6, .2).cap > 500);
  g.lesson = { n: 0, well, sep, tank }; return g;
}
const well = g => g.wells.find(w => w.owner === 1), node = (g, key) => g.nodes.find(n => n.key === key), id = o => 'n' + o?.id;
const place = (key, where, name, what) => ({ say: ui => ui.tool !== 'build' ? `${what} Tap Build.` : ui.build !== key ? `Choose ${name}.` : 'Tap the yellow label on the map to choose the place, then press the red button.', at: L => L[where], el: ui => ui.tool !== 'build' ? '[data-tool=build]' : ui.build !== key ? `[data-do=kind][data-v=${key}]` : '[data-do=build]:not([disabled])', done: g => !!node(g, key) });
const join = (a, b, first, last, what) => ({ say: ui => ui.tool !== 'pipe' ? `${what} Tap Pipes.` : !ui.from ? `Tap the ${first}. That is where the pipe starts.` : !ui.to ? `Now tap the yellow label at the ${last}.` : 'The game picks the size, and adds a pump if the ground needs one. Press the red button.', at: (L, ui) => !ui.from ? L[a] : L[b], el: ui => ui.tool !== 'pipe' ? '[data-tool=pipe]' : ui.to ? '[data-do=joinUp]' : null });
const fast = '[data-speed="14"]';
export const STEPS = [
  { say: 'Welcome. An old company found oil near here, at the yellow label, and never drilled it properly. Let us check, drill, and sell the oil. Tap Scan.', at: L => L.well, el: () => '[data-tool=scan]', done: (g, ui) => ui.tool === 'scan' },
  { say: '2D seismic shakes the ground along a grid of lines and listens for echoes. It shows slices of the rock. Tap the yellow label on the map to put it there.', at: L => L.well, done: (g, ui) => ui.tool === 'scan' && ui.at === g.lesson.well, enter: (g, ui) => { ui.scan = 's2d'; ui.at = null; } },
  { say: 'Good. Press the red button to send the crew.', at: L => L.well, el: () => '[data-do=survey]', done: g => g.surveys.length > 0 },
  { say: 'The crew needs two weeks. Tap 14x to make time run faster.', wait: true, el: () => fast, done: g => g.surveys.some(s => s.ends <= g.day) },
  { say: 'The scan is in. The picture shows layers of rock bent into a dome. Oil floats up and gets caught under a dome like this. The card gives your odds. Lease the land so you may drill.', at: L => L.well, el: () => '[data-do=lease]', done: g => g.owner[blockOf(g.lesson.well)] === 1, enter: (g, ui) => { ui.tool = 'spot'; ui.sel = null; ui.at = g.lesson.well; } },
  { say: 'The land is yours. The page shows what the hole should cost and how long it takes. Press Drill here.', at: L => L.well, el: () => '[data-do=drill]', done: g => !!well(g) },
  { say: 'First a road and a level pad. Then a bit grinds down through each layer, and steel pipe lines the hole. Open "How the days went" to follow it. Tap 14x.', wait: true, el: () => fast, done: g => well(g)?.state === 'decide' || well(g)?.state === 'flowing' },
  { say: 'You found oil. Perforate shoots small holes through the steel so the oil can get in. Press it for the Red Fork sandstone.', el: g => `[data-do=open][data-v="${RES[0]}"][data-how=natural]`, done: g => well(g)?.state === 'flowing', enter: (g, ui) => { ui.tool = 'spot'; ui.sel = 'w' + well(g).id; ui.at = g.lesson.well; } },
  place('sep', 'sep', 'Separator', 'What comes up is oil, gas and salty water all mixed. A separator sorts them.'),
  place('tank', 'tank', 'Tank battery', 'Oil needs somewhere to wait for a buyer. That is what tanks are for.'),
  { ...join('well', 'sep', 'well', 'separator', 'Now join them up.'), done: g => g.pipes.some(p => p.to === id(node(g, 'sep'))), enter: (g, ui) => { ui.from = ui.to = null; } },
  { ...join('sep', 'tank', 'separator', 'tank', 'One more pipe, from the separator to the tank.'), done: g => g.pipes.some(p => p.from === id(node(g, 'sep')) && p.to === id(node(g, 'tank'))) },
  { say: 'All joined up. Let time run and watch your cash. Trucks come to the tank by themselves, so you do not have to send them.', wait: true, el: () => fast, done: g => (g.flow?.sold.oil || 0) > 50 && g.day > (g.lesson.since ?? g.day) + 6, enter: g => { g.lesson.since = g.day; } },
  { say: ui => ui.tool === 'company' ? 'Tap Selling.' : 'You are selling oil. Now see who decides when. Tap Company.', el: ui => ui.tool === 'company' ? '[data-do=tab][data-v=Selling]' : '[data-tool=company]', done: (g, ui) => ui.tool === 'company' && ui.tab === 'Selling', enter: (g, ui) => { ui.tab = null; } },
  { say: 'The price of oil moves every day. If it is low you can wait: your oil stays in the tank. Tap Stop selling.', el: () => '[data-do=sellOn][data-v=""]', done: g => !g.sell.on },
  { say: 'A tank holds 9,000 barrels, and when it is full the well has to wait. You can also set a lowest price, and it stops and starts by itself. Tap Sell now.', el: () => '[data-do=sellOn][data-v="1"]', done: g => g.sell.on },
  { say: 'Someone is at your gate and wants to buy straight from the tank, with their own trucks. Take the offer, or ask for more first.', el: () => '[data-do=gateYes]', done: g => g.sell.dealt > 0, enter: g => { const n = tanks(g)[0]; if (n) n.stock = Math.max(n.stock || 0, 800); call(g, Math.min(700, stored(g)), 1.06); }, again: g => !g.sell.caller },
  { say: 'That is the whole business: scan, lease, drill, join up, sell. Next time one button can build the kit for you. Buildings will take real time from now on, and accidents can happen.', last: true, done: () => false },
];
export const now = g => g.lesson && STEPS[g.lesson.n];
export function check(g, ui) {
  const L = g.lesson; if (!L) return false; let moved = false; for (let k = 0; k < 4; k++) { const s = STEPS[L.n]; if (L.at !== L.n) { L.at = L.n; s.enter?.(g, ui); } else if (s.again?.(g) && !s.done(g, ui)) s.enter(g, ui); if (!s.done(g, ui)) break; L.n++; moved = true; } return moved;
}
export function finish(g) { delete g.lesson; g.quick = false; g.harsh = 'fair'; }
