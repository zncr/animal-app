// Drilling: the plan and its price, the hole going down day by day, and the trouble it meets.
import { LAYERS, RIGS, MUD, CASING, TROUBLE, COMPLETE, FRACK, PRESETS, CELL, N, WASTE } from './data.js';
import { column, TIGHT, X, Y, at, faultAt } from './geology.js';
import { prospect, seen, knowsFault } from './survey.js';
import { cost, pay, tell, can, arrives } from './money.js';
import { rng, fbm, hash, clamp } from './rng.js';
import { potential } from './flow.js';
import { startBlow, slips } from './blowout.js';
import { join, split } from './partners.js';
import { skill, quirk, crew } from './people.js';
import { shake, banned } from './waste.js';
import { ON, stiff, siteAt, cutting, bitOf, tripHours, caseHours, logHours, shoeBetween, schedule, expected } from './engineer.js';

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
  const metres = deep + (p.side || 0), time = schedule(g, p, expected(g, p.i, p.k, see.depth), deep, p.side || 0, crew(g).speed), site = siteAt(g, p.i);
  return { deep, days: time.days, time, site, cost: cost(g, R.move * (1 + site.extra) + (time.days - site.days) * R.day + metres * C.perM, p.i) };
}
export function startWell(g, p) {
  const id = g.next++;
  const w = { id, owner: 1, i: p.i, k: p.k, rig: p.rig, mud: p.mud, casing: p.casing, side: p.side || 0, dir: p.dir || 0, state: 'drilling', depth: 0, run: 0, wait: 0, reached: 0, days: 0, spent: 0, log: [], found: [], open: true, comp: null, partner: null, name: `Well ${g.wells.filter(o => o.owner === 1).length + 1}` };
  g.wells.push(w); join(g, w, p.part || 0); const s = siteAt(g, p.i); w.site = s.days; w.clock = { site: 0 }; w.worn = 0; spend(g, w, cost(g, RIGS[p.rig].move * (1 + s.extra), p.i)); return w;
}
const spend = (g, w, c) => { w.spent += c; pay(g, c, 'Drilling'); split(g, w, c); };

// One day is 24 hours, shared between cutting rock and the jobs in between. w.job is the job in hand, { what, h: hours left }.
export function drillDay(g, w, r) {
  const R = RIGS[w.rig], C = CASING[w.casing], col = column(g.world, w.i), tough = stiff(g.world, w.i), v = cutting(g, w, crew(g).speed), life = bitOf(w.rig, g.year).life, T = w.clock ||= {}, note = (what, h) => T[what] = (T[what] || 0) + h;
  if (g.blow?.w === w.id) return; w.days++;
  if (w.site > 0) { w.site--; note('site', 24); return; }
  spend(g, w, cost(g, R.day, w.i)); if (w.wait > 0) { w.wait--; note('wait', 24); return; }
  let left = 24, dose = 0; w.worn ||= 0;
  while (left > 1e-6) {
    if (w.job) { const h = Math.min(left, w.job.h); w.job.h -= h; left -= h; note(w.job.what, h); if (w.job.h > 1e-6) break; const what = w.job.what; w.job = what === 'last' ? { what: 'log', h: logHours(w.depth) } : null; if (what === 'last') { T.case = (T.case || 0) + T.last; delete T.last; } if (what === 'log') { finish(g, w); return; } continue; }
    if (w.worn >= life) { w.worn = 0; w.job = { what: 'trip', h: tripHours(g, w, w.depth + w.run) }; continue; }
    const c = col[w.reached], hard = c.rock.hard * (c.k ? tough : 1), end = () => { w.job = { what: 'last', h: caseHours(w, w.depth + w.run) }; };
    const cut = (speed, far) => { const m = Math.min(far, left * speed, (life - w.worn) * speed + .01), h = m / speed; left -= h; w.worn += h; note('bit', h); dose += h / 24 * ON; spend(g, w, cost(g, m * C.perM, w.i)); return m; };
    if (w.reached === w.k + 1 || (w.side && w.reached === w.k && w.depth >= c.top + 25)) {   // at the target
      if (w.run < w.side) w.run += cut(v * .8 / hard, w.side - w.run); if (w.run >= (w.side || 0) - .01) end(); continue;
    }
    if (!w.log.length || w.log.filter(l => !l.trouble).at(-1)?.k !== c.k) enter(g, w, c);
    const stop = w.side && c.k === w.k ? c.top + 26 : c.bottom, was = w.depth; if (stop > was) w.depth += cut(v / hard, stop - was); const s = shoeBetween(was, w.depth); if (s) w.job = { what: 'case', h: caseHours(w, s) };
    if (w.depth >= stop - .01 && !(w.side && c.k === w.k)) { if (++w.reached > col.length - 1) end(); }
  }
  if (dose > 0) trouble(g, w, col[Math.min(w.reached, col.length - 1)], r, dose);
}
function enter(g, w, c) {
  const e = { k: c.k, depth: Math.round(c.top), rock: c.rockKey, name: c.name, pay: Math.round(c.pay), fluid: c.fluid };
  w.log.push(e);
  if (c.pay > 0) { w.found.push({ k: c.k, pay: c.pay, fluid: c.fluid, trap: c.trap.id }); tell(g, 'good', `${w.name}: ${c.fluid === 'gas' ? 'gas' : 'oil'} show at ${fmt(c.top)} m`, `${c.fluid === 'gas' ? 'The gas detector on the mud jumped' : 'Chips coming up glow gold under the lamp'} in the ${c.name}. The tools read about ${Math.round(c.pay)} m of rock holding ${c.fluid}.`, w.i); }
  else if (LAYERS[c.k].reservoir) { w.found.push({ k: c.k, pay: 0, fluid: 'water' }); if (c.k === w.k) tell(g, 'bad', `${w.name}: ${c.name} is wet`, `The rock is good but its pores hold only salty water. Either the trap was never filled, or it leaked, or this spot is too far down its side.`, w.i); }
  else if (c.k === TIGHT) w.found.push({ k: c.k, pay: 30, fluid: 'tight', sweet: g.world.sweet[w.i] });
}
function trouble(g, w, c, r, dose = 1) {
  if (g.lesson) return;
  if (w.state !== 'drilling') return;
  const R = RIGS[w.rig], M = MUD[w.mud], C = CASING[w.casing], B = crew(g);
  for (const [key, T] of Object.entries(TROUBLE)) {
    if (T.where.pay ? !(c.pay > 0) : !T.where.rock.includes(c.rockKey)) continue;
    const over = c.trap ? c.trap.over ** 4 : 1, odds = T.odds * R.risk * B.trouble * (g.perks?.calm || 1) * (T.by === 'kick' ? M.kick * over : T.by === 'loss' ? M.loss : 1) * (T.bad ? C.bad * C.bad : 1) * dose;
    if (r() > odds) continue; if (key === 'blow' || key === 'kick' && r() < slips(g, w)) return startBlow(g, w, key === 'blow' ? 1 : 0);
    const k = r() ** 1.5, days = Math.max(1, Math.round((T.days[0] + k * (T.days[1] - T.days[0])) * (1 - .25 * skill(g, 'boss')))), bill = cost(g, (T.cost[0] + k * (T.cost[1] - T.cost[0])) * C.bad * B.bill, w.i);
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

// ---- Opening a well ----
export function maxStages(w, k) { return w.side ? Math.round(w.side / 75) : k === TIGHT ? 3 : 2; }
// Opens a finished hole to one layer. how is natural or frac. For a frack, plan is { stages, water, sand, press, skip } with
// water in barrels and sand in tonnes for each stage and press in bar; a plain number means the balanced plan with that many stages.
export function completeCost(g, w, k, how, plan = 0) {
  const c = COMPLETE[how], sea = g.world.height[w.i] < 0 ? 9e6 : 0; if (how !== 'frac') return cost(g, c.cost + sea, w.i);
  const p = asPlan(g, w, k, plan), F = FRACK, n = pumped(g, w, k, p), all = n * p.water, own = Math.min(all, g.waste?.stock || 0), deep = column(g.world, w.i)[k].top;
  return cost(g, (c.cost + n * (F.set + F.pump * p.water / 8000 + p.sand * F.sandCost + F.push * (p.press / (.2 * deep)) ** 2) + (all - own) * F.fresh + own * F.used) * (1 + quirk(g, 'eng', 'frack')) + sea, w.i);
}
export function complete(g, w, k, how, plan = 0) {
  if (w.state !== 'decide' && w.state !== 'flowing') return 'This well is not ready';
  const f = w.found.find(o => o.k === k); if (!f) return 'The hole does not reach that layer';
  if (!can(g, how, COMPLETE[how])) return `Fracking arrives in ${arrives(g, how, COMPLETE[how])}`;
  if (how === 'frac') return frack(g, w, f, asPlan(g, w, k, plan));
  const bill = completeCost(g, w, k, how); if (bill > g.cash) return 'Not enough cash';
  pay(g, bill, 'Drilling'); w.spent += bill; delete w.plan;
  w.comp = { k, how, stages: 0, fluid: f.fluid === 'water' ? 'brine' : f.fluid, trap: f.trap ?? null, day: g.day, age: 0, cum: 0 }; w.state = 'flowing';
  return null;
}

// ---- Fracking ----
// How the rock really is. Only the job itself may use these; everything shown to the player goes through know().
const bend = (w, i) => clamp(.5 + 1.25 * fbm(X(i) / 22, Y(i) / 22, w.seed % 1e6 + 4100, 3), 0, 1);   // 1 is brittle, 0 is soft
const cracksAt = (w, i, k) => column(w, i)[k].top * (.158 + .045 * clamp(.5 + 1.2 * fbm(X(i) / 18, Y(i) / 18, w.seed % 1e6 + 4200 + k, 3), 0, 1));
// The cells the well runs through in its layer.
const lane = w => { const [a, b] = [[1, 0], [0, 1], [-1, 0], [0, -1]][w.dir || 0], out = []; for (let m = 0; m <= (w.side || 0) / CELL; m++) out.push(at(clamp(X(w.i) + a * m, 0, N - 1), clamp(Y(w.i) + b * m, 0, N - 1))); return out; };
const apart = (a, b) => { let d = 1e9; for (const i of a) for (const j of b) d = Math.min(d, Math.hypot(X(i) - X(j), Y(i) - Y(j))); return d * CELL; };
const share = z => 1 / (1 + Math.exp(-1.7 * z));   // part of the stages past a limit that is a little different at each
const NEAR = 420;                                  // metres from a fault within which stages can be left out
const byFault = (g, w, n, d) => { const l = lane(w); let c = 0; for (let s = 0; s < n; s++) if (faultAt(g.world, l[Math.floor((s + .5) / n * l.length)]) < d) c++; return c; };
const pumped = (g, w, k, p) => p.skip && knowsFault(g, w.i) ? Math.max(1, p.stages - byFault(g, w, p.stages, NEAR)) : p.stages;

// What you know of the rock: the pressure that cracks it and how brittle it is, each as a range that holds the truth.
export function know(g, w, k) {
  const W = g.world, i = w.i, deep = column(W, i)[k].top, tested = !!w.tested?.includes(k), next = g.wells.filter(o => o.owner === 1 && o !== w && o.comp?.job && o.comp.k === k).some(o => apart([o.i], [i]) < 1300), mine = w.comp?.job && w.comp.k === k, three = seen(g, 's3d', i), e = (1 - .4 * skill(g, 'eng')) * (1 - quirk(g, 'eng', 'rock'));
  const a = tested || mine ? .025 : (next ? .055 : three ? .08 : .1) * e, b = tested || mine ? .06 : (next ? .14 : three ? .2 : .3) * e, C = cracksAt(W, i, k), B = bend(W, i), u = s => (hash(i, k, W.seed % 1e6 + s) - .5) * 1.9;
  const mid = C * (1 + u(1) * a), m2 = clamp(B + u(2) * b, 0, 1), f5 = v => Math.floor(v / 5) * 5, lo = f5(mid * (1 - a)), hi = f5(mid * (1 + a)) + 5;
  return { crack: { mid, lo, hi }, brittle: { mid: m2, lo: clamp(m2 - b, 0, 1), hi: clamp(m2 + b, 0, 1) }, deep, tested: tested || !!mine, by: tested ? 'a pressure test in this well' : mine ? 'the last frack in this well' : next ? 'your frack close by' : three ? '3D seismic and the depth' : 'the depth alone', fault: knowsFault(g, i) ? Math.min(...lane(w).map(j => faultAt(W, j))) : null };
}
export const testCost = (g, w) => cost(g, FRACK.test, w.i);
// A small test: pump in a little water, see at what pressure the rock gives way, and look at a piece of it.
export function testRock(g, w, k) { if (w.tested?.includes(k)) return 'Already tested'; const c = testCost(g, w); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Drilling'); w.spent += c; (w.tested ||= []).push(k); return null; }

const step = (v, [lo, hi, s]) => clamp(Math.round(v / s) * s, lo, hi), ideal = b => 34 - 20 * b;   // tonnes of sand for each thousand barrels
export const pressRange = deep => [Math.round(deep * FRACK.press[0] / 5) * 5, Math.round(deep * FRACK.press[1] / 5) * 5, 5];
export function preset(g, w, k, key = 'mid') {
  const K = know(g, w, k), P = PRESETS[key], most = maxStages(w, k), base = w.side ? w.side / FRACK.apart : most, b = K.brittle.mid;
  return { k, stages: clamp(Math.round(base * P.stages), 1, most), water: P.water, sand: step(P.water / 1000 * Math.min(36, ideal(b) * 1.12), FRACK.sand), press: step(K.crack.mid * 1.12, pressRange(K.deep)), skip: K.fault != null };
}
function asPlan(g, w, k, p) {
  if (typeof p !== 'object' || !p) { const q = preset(g, w, k); return p ? { ...q, stages: clamp(Math.round(p), 1, Math.max(maxStages(w, k), 1)) } : q; }
  const d = column(g.world, w.i)[k].top; return { stages: clamp(Math.round(p.stages) || 1, 1, maxStages(w, k)), water: step(+p.water || 0, FRACK.water), sand: step(+p.sand || 0, FRACK.sand), press: step(+p.press || 0, pressRange(d)), skip: !!p.skip };
}
// The sums, for rock that cracks at C bar with brittleness b. Used with guesses for the forecast and with the truth for the job.
function sums(g, w, k, p, C, b, truth) {
  const n = pumped(g, w, k, p), x = p.press / C, thick = p.sand / (p.water / 1000), v = p.water / 8000;
  const open = share((x - 1) / .035), out = share((x - 1.24 + .04 * Math.log(v)) / .04), block = share((thick - 42) / 3), hold = clamp(thick / ideal(b), 0, 1) ** .8;
  const reach = 100 * Math.sqrt(v) * (1 + 2 * Math.max(0, x - 1.12)), near = truth || knowsFault(g, w.i) ? n * (p.skip && knowsFault(g, w.i) ? 0 : byFault(g, w, p.stages, reach * 1.3 + 60) / p.stages) : 0;
  const crowd = w.side ? 1 - .6 * Math.max(0, p.stages * FRACK.apart / w.side - 1) : 1, used = w.comp?.k === k ? w.comp.used || 0 : 0;
  const eff = (n - .5 * near) * open * (1 - .85 * block) * (1 - .55 * out) * v ** (.1 + .4 * b) * (.8 + .4 * b) * (.72 + .28 * hold) * crowd * (1 + .1 * skill(g, 'eng')) * (1 - used);
  return { n, x, open, out, block, hold, near, reach, eff, used, fall: .0095 * (1 + 1.7 * (1 - hold)), ideal: ideal(b) * p.water / 1000 };
}
function opened(g, w, f, p, s) {
  const c = { k: f.k, how: 'frac', stages: s.n, fluid: f.fluid, trap: f.trap ?? null, day: g.day, age: 0, cum: 0, eff: s.eff, hold: s.hold, back: s.n * p.water * .25, leak: s.n * s.out * 75 }, old = w.comp?.k === f.k ? w.comp : null;
  if (old) { c.cum = old.cum; c.hurt = old.hurt; if (old.hurt == null) delete c.hurt; }
  c.used = 1 - (1 - s.used) * (1 - .55 * clamp(s.eff / (w.side ? w.side / FRACK.apart : maxStages(w, f.k)), 0, 1));
  if (f.fluid === 'tight') { c.q = s.eff * (17 + 39 * g.world.sweet[w.i]) * YIELD; c.fall = s.fall; if (old?.q) c.prev = without(g, w, () => potential(g, w).oil) * .75; }
  return c;
}
const YIELD = 1.18;
// Runs a sum as if the well held something else, then puts it back.
const without = (g, w, f, c = w.comp) => { const keep = w.comp, was = w.open; w.comp = c; w.open = true; try { return f(); } finally { w.comp = keep; w.open = was; } };
const gives = (g, w, c, age = 15) => without(g, w, () => { const q = potential(g, w, 6); return c.fluid === 'gas' ? q.gas : q.oil; }, { ...c, age });
// Oil or gas in the first year. Shale is added up along its fall; an ordinary well is taken to lose about a quarter.
const yearOf = (g, w, c) => c.fluid === 'tight' ? [10, 45, 90, 150, 220, 310].reduce((a, d, j) => a + gives(g, w, c, d) * [25, 40, 50, 65, 85, 100][j], 0) : gives(g, w, c) * 365 * .75;

// What the player may expect from a plan: a likely range, what it costs, and the chance of each mistake.
export function forecast(g, w, k, plan) {
  const p = asPlan(g, w, k, plan), K = know(g, w, k), f = w.found.find(o => o.k === k), rows = [], risk = { low: 0, out: 0, close: 0, block: 0 }, sp = [-.8, -.4, 0, .4, .8];
  for (const a of sp) for (const b of sp) { const s = sums(g, w, k, p, K.crack.mid + a * (K.crack.hi - K.crack.lo) / 2, clamp(K.brittle.mid + b * (K.brittle.hi - K.brittle.lo) / 2, 0, 1)), c = opened(g, w, f, p, s); rows.push([gives(g, w, c), yearOf(g, w, c)]); risk.low += (1 - s.open) / 25; risk.out += s.out / 25; risk.close += (1 - s.hold) / 25; risk.block += s.block / 25; }
  const by = j => rows.map(q => q[j]).sort((a, b) => a - b), d = by(0), y = by(1), s = sums(g, w, k, p, K.crack.mid, K.brittle.mid), n = s.n, hit = neighbours(g, w, k, s.reach);
  return { plan: p, n, lo: d[3] * .92, hi: d[21] * 1.06, yearLo: y[3] * .92, yearHi: y[21] * 1.06, unit: f.fluid === 'gas' ? 'gas' : 'oil', cost: completeCost(g, w, k, 'frac', p), water: n * p.water, back: n * p.water * .25, sand: n * p.sand, risk, fault: K.fault, near: s.near, hit: hit.map(o => o.name), know: K };
}
const neighbours = (g, w, k, reach) => { const l = lane(w); return g.wells.filter(o => o !== w && o.comp?.k === k && o.state === 'flowing' && apart(l, lane(o)) < reach * 2); };
// The flow without this frack, for comparing: what an open well gives now, or what a new one would give. Shale gives none.
export const plain = (g, w, k) => { const f = w.found.find(o => o.k === k); return w.comp?.k === k ? gives(g, w, w.comp, w.comp.age) : f.fluid === 'tight' ? 0 : gives(g, w, { k, how: 'natural', stages: 0, fluid: f.fluid, trap: f.trap ?? null, age: 0, cum: 0 }); };

function frack(g, w, f, p) {
  if (f.fluid === 'water') return 'There is only salty water in this layer';
  const no = banned(g, w.i); if (no) return `The regulator allows no fracking here for another ${no.until - g.day} days`;
  const bill = completeCost(g, w, f.k, 'frac', p); if (bill > g.cash) return 'Not enough cash';
  const W = g.world, r = rng(g.seed * 31 + w.id * 977 + g.day * 13), see = forecast(g, w, f.k, p), C = cracksAt(W, w.i, f.k), b = bend(W, w.i), s = sums(g, w, f.k, p, C, b, true), hits = neighbours(g, w, f.k, s.reach);
  s.eff *= r.in(.95, 1.06);
  const own = Math.min(s.n * p.water, g.waste?.stock || 0); if (own) g.waste.stock -= own;
  pay(g, bill, 'Fracking'); w.spent += bill; const c = opened(g, w, f, p, s); if (hits.length) { c.q *= .94; c.eff *= .94; if (c.q !== c.q) delete c.q; }
  w.comp = c; w.state = 'flowing'; delete w.plan;
  const got = gives(g, w, c);
  c.job = { n: s.n, press: p.press, water: p.water, sand: p.sand, crack: Math.round(C), brittle: +b.toFixed(2), open: Math.round(s.n * s.open), out: Math.round(s.n * s.open * s.out), block: Math.round(s.n * s.block), hold: +s.hold.toFixed(2), need: Math.round(s.ideal / 10) * 10, near: Math.round(s.near), hit: hits.map(o => o.name), lo: see.lo, hi: see.hi, got, bill };
  for (const o of hits) { o.comp.hurt = (o.comp.hurt ?? 1) * .82; const fine = cost(g, o.owner === 1 ? 70e3 : 220e3, w.i); pay(g, fine, o.owner === 1 ? 'Fracking' : 'Damages'); tell(g, 'trouble', `${w.name}: cracks reached ${o.owner === 1 ? o.name : `a well of ${o.name}`}`, TROUBLE.hit.what, o.i, { key: 'hit', days: 0, bill: fine, rig: 0 }); }
  if (s.near >= .5 && g.waste) {
    const l = lane(w).sort((a, b) => faultAt(W, a) - faultAt(W, b))[0], size = shake(g, l, 1.5 + .55 * Math.log10(Math.max(1, s.near * p.water / 8000)) + 3.5 * Math.max(0, s.x - 1.1) + r.in(0, .7), g.waste.frack, w.name); c.job.shake = size;
    if (g.year >= WASTE.rules && g.waste.frack.n > 1 && size >= 2.4) { const days = size >= 3.2 ? 270 : 120; g.waste.bans.push({ i: w.i, until: g.day + days }); tell(g, 'bad', 'The regulator stops fracking here', `No fracking within 2 km of ${w.name} for ${days} days.`, w.i); }
  }
  const J = c.job, bad = lessons(J).filter(o => o.tone === 'warn').length; tell(g, bad ? 'bad' : 'good', `${w.name}: frack finished`, `${J.open} of ${J.n} stages cracked open. Expect about ${fmt(got)} ${c.fluid === 'gas' ? 'thousand cubic feet of gas' : 'barrels of oil'} a day in the first weeks. ${bad ? 'Tap the well to see what went wrong.' : 'About a quarter of the water will come back up in the first weeks.'}`, w.i);
  return null;
}
// What happened in a job and why, as { tone, text } lines, worst first.
export function lessons(J) {
  const out = [], warn = text => out.push({ tone: 'warn', text }), x = J.press / J.crack;
  if (J.open < J.n * .85) warn(`Only ${J.open} of ${J.n} stages opened. The rock here cracks at about ${J.crack} bar and you pumped at ${J.press}, so it held firm in the rest. Next time aim about a tenth above ${J.crack}.`);
  if (J.out > J.n * .1) warn(`In ${J.out} ${J.out === 1 ? 'stage' : 'stages'} the cracks ran out of the layer into rock full of salty water. ${J.press} bar was ${Math.round((x - 1) * 100)}% more than this rock needs. That water now comes up with oil or gas and must be dealt with.`);
  if (J.block >= Math.max(1, J.n * .1)) warn(`Sand jammed ${J.block} ${J.block === 1 ? 'stage' : 'stages'}. There was too much of it for so little water to carry. Use less sand, or more water.`);
  if (J.hold < .82) warn(`Too little sand. This rock is ${rockWord(J.brittle).toLowerCase()} and needed about ${J.need} tonnes a stage, and it got ${J.sand}. Cracks without sand squeeze shut, so output will fall faster than it should.`);
  if (J.near) warn(`${J.near} ${J.near === 1 ? 'stage was' : 'stages were'} close to a fault. Water escaped along it instead of cracking new rock${J.shake ? `, and it slipped with a tremor of size ${J.shake.toFixed(1)}` : ''}.`);
  if (J.hit.length) warn(`The cracks reached ${J.hit.join(' and ')}. Wells need more room between them, or less water.`);
  if (!out.length) out.push({ tone: 'ok', text: 'It went to plan. The pressure cracked the rock without breaking out of the layer, and there was enough sand to hold the cracks open.' });
  if (J.got < J.lo * .97 && out[0].tone === 'ok') out.push({ tone: 'note', text: 'It still gave a little less than expected. No two stages crack in quite the same way.' });
  return out;
}
export const rockWord = b => b < .33 ? 'Soft' : b < .67 ? 'Mixed' : 'Brittle';
