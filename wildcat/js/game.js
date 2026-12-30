// The company: everything the player can do, and what happens each day. No drawing and no page code here,
// so it can all be tested in Node. Every action returns null when it worked, or a sentence saying why not.
import { raise, tied } from './backing.js';
import { ERAS, SURVEYS, BUILDINGS, PIPES, ORES, GOODS, LEASE, NB, BLOCK, CELL } from './data.js';
import { makeWorld, blockOf, X, Y, at, inside, slopeAt } from './geology.js';
import { rng } from './rng.js';
import { covers, proved } from './survey.js';
import { startWell, drillDay, canDrill, guess, complete as completeWell, fmt } from './drill.js';
import { flowDay, accepts, gives, end, order, route, pipeCost, pipeLimit, pressures, endName, nearest } from './flow.js';
import { newMarket, marketDay, pay, earn, cost, tell, year, credit, date, can, arrives, stopped } from './money.js';
import { bid } from './trade.js';
import { terms } from './people.js';
import { fieldAt, kits } from './revive.js';
import { has } from './influence.js';
import { cheaper } from './clean.js';
import { buildDays, pipeDays } from './engineer.js';
import { meaning } from './helper.js';
import { dryMoney, rules } from './rescue.js';
import { SYSTEMS, CALM } from './systems.js';
import { whyNotLease } from './auctions.js';

const hide = (g, k, v) => Object.defineProperty(g, k, { value: v, enumerable: false, writable: true, configurable: true });
export function newGame({ seed = 1, region = 'plains', era = 'modern', name = 'Wildcat Resources', harsh = 'fair', quick = false } = {}) {
  const E = ERAS[era], g = { v: 2, harsh, quick, early: {}, seed, region, era, name, day: 0, next: 1, cash: E.cash, debt: 0, owner: Array(NB * NB).fill(0), surveys: [], wells: [], nodes: [], pipes: [], traps: {}, mined: {}, news: [], month: { in: {}, out: {} }, months: [], earned: [], total: {}, low: 0, over: false, rnd: seed * 7 + 3 };
  wake(g); newMarket(g); g.nodes.push({ id: g.next++, key: 'office', i: g.world.start }); for (const s of SYSTEMS) s.start?.(g);
  tell(g, 'info', `${name} is open for business`, era === 'wild' ? 'Send a geologist out to look for oil seeps, then lease the land around one.' : 'Scan first, or lease on a hunch. Most holes find nothing, so make each one count.');
  return g;
}
// Puts back what is not saved: the world, and today's year.
export function wake(g) { hide(g, 'world', makeWorld(g.seed, g.region)); hide(g, 'year', year(g)); hide(g, 'flow', null); hide(g, 'r', rng(0)); g.r.set(g.rnd); return g; }
export const save = g => JSON.stringify(g);
export const load = text => { const g = JSON.parse(text); if (g.v !== 2) throw new Error('Unknown save'); return wake(g); };

// ---- Land ----
export const leaseCost = (g, b) => { const c = blockCell(b), W = g.world, near = g.wells.filter(w => w.state === 'flowing' && Math.abs(b % NB - blockOf(w.i) % NB) < 2 && Math.abs((b / NB | 0) - (blockOf(w.i) / NB | 0)) < 2).length; return cost(g, LEASE.cost * terms(g).lease * (has(g, 'land') ? .8 : 1) * (1 + .6 * Math.min(4, near)) * (W.height[c] < 0 ? LEASE.sea : 1), c); };
export const blockCell = b => at((b % NB) * BLOCK + 4, ((b / NB) | 0) * BLOCK + 4);
export function lease(g, b) {
  if (g.owner[b] === 1) return 'You already hold this block'; if (g.owner[b]) return 'Another company holds this block';
  const no = whyNotLease(g, b); if (no) return no;
  const c = leaseCost(g, b); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Land'); g.owner[b] = 1; (g.deeds ||= {})[b] = [g.day, Math.round(c)]; return null;
}
export function dropLease(g, b) { if (g.owner[b] !== 1) return 'Not yours'; if ([...g.wells.filter(w => w.owner === 1 && w.state !== 'plugged'), ...g.nodes].some(o => blockOf(o.i) === b)) return 'Plug the wells and clear the site first'; g.owner[b] = 0; return null; }
export const mine = (g, i) => g.owner[blockOf(i)] === 1;

// ---- Scans ----
export function survey(g, key, i, dir = 'x') {
  const S = SURVEYS[key]; if (!can(g, key, S)) return `This arrives in ${arrives(g, key, S)}`;
  if (key === 'core' && !mine(g, i)) return 'You need the lease to drill a core hole'; if (key === 'core' && g.world.height[i] < 0) return 'Core holes are for dry land';
  const s = { id: g.next, key, i, dir, starts: g.day, ends: g.day + S.days }; if (key === 's2d') s.grid = 1;
  if (g.surveys.some(o => o.key === key && (key === 's2d' ? Math.hypot(X(o.i) - X(i), Y(o.i) - Y(i)) < 9 && (o.grid || o.dir === dir) : covers(o, i)))) return 'You have already scanned here';
  const c = surveyCost(g, key, i); if (c > g.cash) return 'Not enough cash';
  pay(g, c, 'Scans'); g.surveys.push(s); g.next++; return null;
}
export const surveyCost = (g, key, i) => cost(g, SURVEYS[key].cost * (g.perks?.scan || 1) * (g.world.height[i] < 0 ? 1.6 : 1), i);
function surveysDay(g) {
  for (const s of g.surveys) if (s.ends === g.day) {
    const S = SURVEYS[s.key], w = g.world; let text = 'The results are on the map.';
    if (s.key === 'walk') { const n = w.seeps.filter(o => covers(s, o.i)).length; text = n ? `They found ${n === 1 ? 'an oil seep' : n + ' oil seeps'}. Oil is leaking from something underneath.` : 'No seeps here. That does not rule oil out: a good trap does not leak.'; }
    if (s.key === 'core') { const o = w.ores[w.oreAt[s.i]]; text = o ? `The core cut ${ORES[o.kind].name.toLowerCase()} at ${o.depth} m. This ore body is proved and can be mined.` : 'Nothing worth mining in the core.'; }
    const best = meaning(g, s); if (best) text = s.key === 'walk' ? `${text} ${best}` : best; tell(g, 'info', `${S.name} finished`, text, s.i, { survey: s.id });
  }
}

// ---- Wells ----
export function drill(g, plan) {
  if (!mine(g, plan.i)) return 'You need the lease first'; if (busy(g, plan.i)) return 'Something is already built here';
  const no = canDrill(g, plan); if (no) return no; if (guess(g, plan).cost > g.cash) return 'Not enough cash for this hole';
  startWell(g, plan); return null;
}
export const complete = (g, id, k, how, stages) => completeWell(g, g.wells.find(w => w.id === id), k, how, stages);
export const plugCost = g => cost(g, 85e3);
export function plug(g, id) { const w = g.wells.find(w => w.id === id); if (plugCost(g) > g.cash) return 'Not enough cash'; pay(g, plugCost(g), 'Drilling'); dryMoney(g, w); w.state = 'plugged'; w.open = false; g.nodes = g.nodes.filter(n => n.on !== id); g.pipes = g.pipes.filter(p => p.from !== 'w' + id); return null; }
export const busy = (g, i) => g.wells.some(w => w.i === i) || g.nodes.some(n => n.i === i) || g.world.buyers.some(b => b.i === i);

// ---- Building ----
export const buildCost = (g, key, i) => cost(g, BUILDINGS[key].cost * cheaper(g, key) * (has(g, 'green') && ['wind', 'seawind', 'solar', 'battery'].includes(key) ? .85 : 1) * (1 + (i == null ? 0 : slopeAt(g.world, i) * 3)), i);
// Close enough to deep water for ships. Lakes do not count.
const shore = (w, i) => { for (let dx = -9; dx < 10; dx++) for (let dy = -9; dy < 10; dy++) { const x = X(i) + dx, y = Y(i) + dy; if (inside(x, y) && w.height[at(x, y)] < -50) return Math.min(...[-3, 0, 3].flatMap(a => [-3, 0, 3].map(b => inside(X(i) + a, Y(i) + b) ? w.height[at(X(i) + a, Y(i) + b)] : 99))) < 0; } return false; };
export function canBuild(g, key, i) {
  const B = BUILDINGS[key]; if (!can(g, key, B)) return `This arrives in ${arrives(g, key, B)}`;
  if (B.onWell) { const w = g.wells.find(w => w.i === i && w.owner === 1 && w.state === 'flowing'); if (!w) return 'Choose one of your open wells'; const old = g.nodes.find(n => n.on === w.id); if (old && !(key === 'esp' && old.key === 'jack')) return 'This well already has a pump'; return null; }
  if (B.lifts) { if (fieldAt(g, i) == null) return 'Build this above an oil field that one of your wells has opened'; if (kits(g, fieldAt(g, i)).filter(n => n.key === key).length > 1) return 'Two of these are all this field can use'; }
  if (B.onOld) { const w = g.wells.find(w => w.i === i && w.owner === 1); if (!w || w.state !== 'plugged' || !w.comp) return 'Choose one of your old wells that has produced and been plugged'; if (g.nodes.some(n => n.i === i && n.key === key)) return 'This well already stores carbon'; return null; }
  if (B.apart && g.nodes.some(n => n.key === key && Math.hypot(X(n.i) - X(i), Y(n.i) - Y(i)) < B.apart)) return 'Too close to your other farm. They need room between them';
  if (B.atSea) { const z = g.world.height[i]; return z >= 0 ? 'This has to stand in the sea' : z < -B.atSea ? `Too deep here. The limit is ${B.atSea} m` : !mine(g, i) ? 'You need the lease here' : busy(g, i) ? 'Something is already built here' : null; }
  if (B.upto && g.nodes.filter(n => n.key === key).length >= B.upto) return `You already have ${B.upto}. Tap one to add units`; if (busy(g, i)) return 'Something is already built here'; if (!mine(g, i) && !['pump', 'comp'].includes(key) && !B.anywhere) return 'You need the lease here';
  if (g.world.height[i] < 0 && key !== 'sep' && key !== 'pump' && key !== 'comp') return 'This has to be on land';
  if (B.onOre) { const o = g.world.oreAt[i]; if (o < 0 || !proved(g)[o]) return 'Prove an ore body with a core hole first'; if (g.nodes.some(n => n.ore === o)) return 'This ore body already has a mine'; }
  if (B.shore && !shore(g.world, i)) return 'This has to stand by the sea, on the side where the water is deep';
  if (slopeAt(g.world, i) > .45) return 'The ground is too steep'; return null;
}
export function build(g, key, i, way = 'own') {
  const no = canBuild(g, key, i); if (no) return no; const c = buildCost(g, key, i); const extra = raise(g, key, c, way); if (typeof extra === 'string') return extra;
  const n = { id: g.next++, key, i, ...extra }; if (BUILDINGS[key].onWell) n.on = g.wells.find(w => w.i === i).id; if (BUILDINGS[key].onOre) n.ore = g.world.oreAt[i]; if (key === 'tank') n.stock = 0; if (BUILDINGS[key].lifts) n.trap = fieldAt(g, i);
  const d = buildDays(g, key, i); if (d) n.ready = g.day + d; g.nodes.push(n); return null;
}
export function remove(g, id) { if (id[0] === 'p') g.pipes = g.pipes.filter(p => 'p' + p.id !== id); else { const no = tied(g.nodes.find(n => 'n' + n.id === id)); if (no) return no; g.nodes = g.nodes.filter(n => 'n' + n.id !== id); g.pipes = g.pipes.filter(p => p.from !== id && p.to !== id); } return null; }

// What could be piped between two ends, and how well it would work. Used by the planner before anything is paid.
export const kindsBetween = (g, a, b) => gives(g, a).filter(k => accepts(g, b, k));
export function planPipe(g, from, to, kind, size, careful) {
  const w = g.world, path = route(w, end(g, from).i, end(g, to).i, careful); if (!path) return null;
  const { pIn, pOut } = pressures(g, from, to, kind), lim = pipeLimit(w, path, kind, size, pIn, pOut);
  let km = 0; for (let k = 1; k < path.length; k++) km += Math.hypot(X(path[k]) - X(path[k - 1]), Y(path[k]) - Y(path[k - 1])) * CELL / 1000;
  return { from, to, kind, size, path, pIn, pOut, km, ...lim, days: pipeDays(g, path, size), cost: pipeCost(g, path, size) + (to[0] === 'b' ? cost(g, end(g, to).tie) : 0) };
}
export function pipe(g, from, to, kind, size, careful) {
  if (from === to) return 'Choose two different places'; if (!kindsBetween(g, from, to).includes(kind)) return `${endName(g, to)} cannot take that`;
  if (!can(g, size, PIPES[size])) return `This size arrives in ${arrives(g, size, PIPES[size])}`; if (g.pipes.some(p => p.from === from && p.kind === kind)) return 'There is already a pipe for that from here';
  const p = planPipe(g, from, to, kind, size, careful); if (!p) return 'No route'; if (p.cost > g.cash) return 'Not enough cash';
  const o = { id: g.next++, from, to, kind, size, path: p.path, km: p.km }; if (p.days) o.ready = g.day + p.days; g.pipes.push(o); if (!order(g)) { g.pipes.pop(); return 'That would send the flow round in a circle'; }
  pay(g, p.cost, 'Pipelines'); return null;
}

// ---- Money ----
export function borrow(g, amount) { if (amount > credit(g) + 1) return 'The bank will not lend that much'; g.debt += amount; g.cash += amount; return null; }
export function repay(g, amount) { const a = Math.min(amount, g.debt, Math.max(0, g.cash)); g.debt -= a; g.cash -= a; return null; }

// ---- A day ----
export function tick(g) {
  if (g.over) return; const r = g.r, before = date(g).getUTCMonth(); g.day++; hide(g, 'year', year(g));
  if (date(g).getUTCMonth() !== before) { g.months.push(g.month); if (g.months.length > 36) g.months.shift(); g.month = { in: {}, out: {} }; }
  marketDay(g, r); surveysDay(g);
  for (const w of g.wells) if (w.owner === 1 && w.state === 'drilling') drillDay(g, w, r);
  const cashIn = Object.values(g.month.in).reduce((a, b) => a + b, 0); hide(g, 'flow', flowDay(g, true)); minesDay(g);
  g.earned.push(Object.values(g.month.in).reduce((a, b) => a + b, 0) - cashIn); if (g.earned.length > 90) g.earned.shift();
  for (const s of g.lesson ? CALM : SYSTEMS) s.day?.(g, r);
  for (const k in g.flow?.sold) g.total[k] = (g.total[k] || 0) + g.flow.sold[k];
  const held = g.owner.filter(o => o === 1).length; if (held) pay(g, held * cost(g, LEASE.rent), 'Land');
  if (g.debt > 0) pay(g, g.debt * .09 / 365, 'Interest'); let km = 0; for (const p of g.pipes) km += p.km; if (km) pay(g, km * cost(g, 6), 'Running costs');
  g.low = g.cash < 0 ? g.low + 1 : 0;
  if (g.low === 1) tell(g, 'bad', 'You are overdrawn', `Get back above zero within ${rules(g).days} days, by borrowing or selling, or the bank closes the company.`);
  if (g.low > rules(g).days) { g.over = true; tell(g, 'bad', 'The bank has closed the company', `${g.name} lasted ${fmt(g.day)} days.`); }
  g.rnd = r.state();
}
function minesDay(g) {
  for (const n of g.nodes) if (n.key === 'mine' && !stopped(g, 'n' + n.id)) {
    const o = g.world.ores[n.ore], O = ORES[o.kind], left = o.tonnes - (g.mined[o.id] || 0), t = Math.min(O.rate, left); if (t <= 0) continue;
    g.mined[o.id] = (g.mined[o.id] || 0) + t; const q = t * o.grade; pay(g, cost(g, t * O.cost, n.i), 'Mining');
    g.flow.sold[o.kind] = (g.flow.sold[o.kind] || 0) + q; g.flow.nodes['n' + n.id] = { dug: t, made: q, good: o.kind, left }; const b = nearest(g, n.i, o.kind); earn(g, q * bid(g, b, o.kind), GOODS[o.kind].name); pay(g, q * g.price[o.kind] * .04, 'Trucks');
  }
}
// The next sensible step for a new player, in one line.
export function nextStep(g) {
  const my = g.wells.filter(w => w.owner === 1), flow = my.filter(w => w.state === 'flowing'), has = k => g.nodes.some(n => n.key === k), linked = id => g.pipes.some(p => p.from === id);
  if (g.over) return 'The company is closed. Start again from the menu.';
  if (my.some(w => w.state === 'decide')) return 'A hole is finished. Tap it and decide what to do with it.';
  if (!g.surveys.length && !my.length) return g.year < 1927 ? 'Open Scan and send a geologist to look for oil seeps.' : 'Open Scan and shoot a 2D seismic line to see a slice of the ground.';
  if (g.surveys.some(s => s.ends > g.day) && !my.length) return 'The scan crew is out. Let time run until they report.';
  if (!g.owner.includes(1)) return 'Open Scan to see the best spots so far. Go to one and lease its block.';
  if (!my.length) return 'Tap a spot on your land and plan a well.';
  if (my.some(w => w.state === 'drilling')) return 'The rig is turning. Trouble shows up here with what it costs and why.';
  const loose = flow.find(w => !linked('w' + w.id)); if (loose) return `${loose.name} is open but has nothing to carry its oil away. Tap it, and build everything in one go.`;
  if (g.nodes.some(n => n.ready > g.day)) return 'The builders are at work. Let time run until they finish.';
  if (flow.length && !has('tank') && !has('refine')) return 'Build a tank battery near the separator. Trucks can sell from it.';
  const sep = g.nodes.find(n => n.key === 'sep' && !g.pipes.some(p => p.from === 'n' + n.id && p.kind === 'oil')); if (flow.length && sep) return `Pipe the oil from the separator to ${has('tank') ? 'the tank' : 'your refinery'}.`;
  const weak = flow.find(w => g.flow?.nodes['w' + w.id]?.note?.includes('pump jack')); if (weak) return `${weak.name} has lost its push. Put a pump jack on it.`;
  if (flow.length && g.nodes.some(n => n.key === 'tank' && g.flow?.nodes['n' + n.id]?.truck >= 890)) return 'Your trucks are full. A pipeline to a buyer would carry more and cost less.';
  return flow.length ? 'Scan for the next field, or try the other resources.' : 'That hole was dry. Scan more before you spend again.';
}
