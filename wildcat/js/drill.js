// Drilling: the plan and its price, the hole going down day by day, and the trouble it meets.
import { LAYERS, RIGS, MUD, CASING, TROUBLE, COMPLETE } from './data.js';
import { column, TIGHT } from './geology.js';
import { prospect } from './survey.js';
import { cost, pay, tell, can, arrives } from './money.js';

export const fmt = n => Math.round(n).toLocaleString('en-GB');
// A plan is { i, k: target layer, rig, mud, casing, side: metres to run sideways, dir }.
export function canDrill(g, p) {
  const R = RIGS[p.rig], h = g.world.height[p.i], sea = Math.max(0, -h);
  if (g.year < arrives(g, p.rig, R)) return `This rig arrives in ${arrives(g, p.rig, R)}`;
  if (!can(g, p.rig, R)) return `Nobody hires these out after ${R.to}`;
  if (sea > 0 && !R.sea) return 'This rig cannot work at sea';
  if (sea > R.sea && R.sea) return `The sea is ${fmt(sea)} m deep here. This rig manages ${R.sea} m`;
  if (!sea && R.sea) return 'This rig only works at sea';
  if (p.side && !R.side) return 'This rig cannot turn sideways';
  if (guess(g, p).deep > R.max) return `Too deep for this rig, which reaches ${fmt(R.max)} m`;
  return null;
}
// The price and time a sensible crew would quote, before any trouble.
export function guess(g, p) {
  const R = RIGS[p.rig], M = MUD[p.mud], C = CASING[p.casing], see = prospect(g, p.i).find(o => o.k === p.k), deep = see.depth + 60;
  const metres = deep + (p.side || 0), days = deep / (R.rop * M.drill) * 1.02 + (p.side || 0) / (R.rop * M.drill * .8) + 3;
  return { deep, days, cost: cost(g, R.move + days * R.day + metres * C.perM, p.i) };
}
export function startWell(g, p) {
  const id = g.next++;
  const w = { id, owner: 1, i: p.i, k: p.k, rig: p.rig, mud: p.mud, casing: p.casing, side: p.side || 0, dir: p.dir || 0, state: 'drilling', depth: 0, run: 0, wait: 0, reached: 0, days: 0, spent: 0, log: [], found: [], open: true, comp: null, name: `Well ${g.wells.filter(o => o.owner === 1).length + 1}` };
  g.wells.push(w); spend(g, w, cost(g, RIGS[p.rig].move, p.i)); return w;
}
const spend = (g, w, c) => { w.spent += c; pay(g, c, 'Drilling'); };

export function drillDay(g, w, r) {
  const R = RIGS[w.rig], M = MUD[w.mud], C = CASING[w.casing], col = column(g.world, w.i);
  w.days++; spend(g, w, cost(g, R.day, w.i));
  if (w.wait > 0) { w.wait--; return; }
  let left = 1;
  while (left > 0) {
    const c = col[w.reached], hard = c.rock.hard;
    if (w.reached === w.k + 1 || (w.side && w.reached === w.k && w.depth >= c.top + 25)) {   // at the target
      if (w.run < w.side) { const m = Math.min(w.side - w.run, left * R.rop * M.drill * .8 / hard); w.run += m; spend(g, w, cost(g, m * C.perM, w.i)); if (w.run >= w.side) finish(g, w); return trouble(g, w, c, r); }
      return finish(g, w);
    }
    if (!w.log.length || w.log[w.log.length - 1].k !== c.k) enter(g, w, c);
    const end = w.side && c.k === w.k ? c.top + 26 : c.bottom, speed = R.rop * M.drill / hard, m = Math.min(end - w.depth, left * speed);
    w.depth += m; left -= m / speed; spend(g, w, cost(g, m * C.perM, w.i));
    if (w.depth >= end - .01 && !(w.side && c.k === w.k)) w.reached++;
    if (m <= 0 && left > 0 && w.reached > col.length - 1) return finish(g, w);
  }
  trouble(g, w, col[Math.min(w.reached, col.length - 1)], r);
}
function enter(g, w, c) {
  const e = { k: c.k, depth: Math.round(c.top), rock: c.rockKey, name: c.name, pay: Math.round(c.pay), fluid: c.fluid };
  w.log.push(e);
  if (c.pay > 0) { w.found.push({ k: c.k, pay: c.pay, fluid: c.fluid, trap: c.trap.id }); tell(g, 'good', `${w.name}: ${c.fluid === 'gas' ? 'gas' : 'oil'} show at ${fmt(c.top)} m`, `${c.fluid === 'gas' ? 'The gas detector on the mud jumped' : 'Chips coming up glow gold under the lamp'} in the ${c.name}. The tools read about ${Math.round(c.pay)} m of rock holding ${c.fluid}.`, w.i); }
  else if (LAYERS[c.k].reservoir) { w.found.push({ k: c.k, pay: 0, fluid: 'water' }); if (c.k === w.k) tell(g, 'bad', `${w.name}: ${c.name} is wet`, `The rock is good but its pores hold only salty water. Either the trap was never filled, or it leaked, or this spot is too far down its side.`, w.i); }
  else if (c.k === TIGHT) w.found.push({ k: c.k, pay: 30, fluid: 'tight', sweet: g.world.sweet[w.i] });
}
function trouble(g, w, c, r) {
  if (w.state !== 'drilling') return;
  const R = RIGS[w.rig], M = MUD[w.mud], C = CASING[w.casing];
  for (const [key, T] of Object.entries(TROUBLE)) {
    if (T.where.pay ? !(c.pay > 0) : !T.where.rock.includes(c.rockKey)) continue;
    const over = c.trap ? c.trap.over ** 4 : 1, odds = T.odds * R.risk * (T.by === 'kick' ? M.kick * over : T.by === 'loss' ? M.loss : 1) * (T.bad ? C.bad * C.bad : 1);
    if (r() > odds) continue;
    const k = r() ** 1.5, days = Math.round(T.days[0] + k * (T.days[1] - T.days[0])), bill = cost(g, (T.cost[0] + k * (T.cost[1] - T.cost[0])) * C.bad, w.i);
    w.wait += days; spend(g, w, bill);
    w.log.push({ k: c.k, trouble: key, depth: Math.round(w.depth), days, bill });
    tell(g, 'trouble', `${w.name}: ${T.name.toLowerCase()} at ${fmt(w.depth)} m`, T.what, w.i, { key, days, bill, rig: cost(g, R.day, w.i) * days });
    return;
  }
}
function finish(g, w) {
  if (w.state !== 'drilling') return;
  w.state = 'decide'; w.reached = Math.max(w.reached, w.side ? w.k + 1 : w.reached);
  const hit = w.found.filter(f => f.pay > 0 && f.fluid !== 'tight');
  tell(g, hit.length ? 'good' : 'info', `${w.name} is finished`, hit.length ? `It found ${hit.map(f => `${f.fluid} in the ${LAYERS[f.k].name}`).join(' and ')}. Decide how to open it up.` : 'No oil or gas in ordinary rock. You can plug it, use its hot water, or frack it if it reached the black shale.', w.i, { ask: true });
}

// Opens a finished hole to one layer. how is natural or frac.
export function completeCost(g, w, k, how, stages = 0) { const c = COMPLETE[how]; return cost(g, c.cost + (how === 'frac' ? stages * c.stage : 0) + (g.world.height[w.i] < 0 ? 9e6 : 0), w.i); }
export function maxStages(w, k) { return w.side ? Math.round(w.side / 75) : k === TIGHT ? 3 : 2; }
export function complete(g, w, k, how, stages = 0) {
  if (w.state !== 'decide' && w.state !== 'flowing') return 'This well is not ready';
  const f = w.found.find(o => o.k === k); if (!f) return 'The hole does not reach that layer';
  if (!can(g, how, COMPLETE[how])) return `Fracking arrives in ${arrives(g, how, COMPLETE[how])}`;
  const bill = completeCost(g, w, k, how, stages); if (bill > g.cash) return 'Not enough cash';
  pay(g, bill, 'Drilling'); w.spent += bill;
  w.comp = { k, how, stages, fluid: f.fluid === 'water' ? 'brine' : f.fluid, trap: f.trap ?? null, day: g.day, age: 0, cum: 0 }; w.state = 'flowing';
  return null;
}
