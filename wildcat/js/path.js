// What to do next, for whatever the player wants to get: one short list of steps, and one button that does the next one.
// Works only from what the player could know. A step is { at, say, act: { text, cost, i, run }, wait, sel }.
import { kitFor } from './gear.js';
import { traitOf, trapOf, knownTrait, openCures, cureCost, cure, burden, CURES, KINDS } from './character.js';
import { profit } from './stats.js';
import { LOOKS, CREWS, look, clean, lookCost, crewCost } from './spills.js';
import { SURVEYS, BUILDINGS, RIGS, LAYERS, BLOCK, COMPLETE, N, ORES } from './data.js';
import { X, Y, blockOf, slopeAt, TIGHT } from './geology.js';
import { seen, prospect, sight, covers, field, done, proved } from './survey.js';
import { can, arrives, credit, cost } from './money.js';
import { potential } from './flow.js';
import { canDrill, guess, completeCost } from './drill.js';
import { bestSpots, nextScan, setUp, doAll, sellTo, doLink } from './helper.js';
import { gain } from './panels/explain.js';
import { whyNotLease } from './auctions.js';
import { build, buildCost, lease, leaseCost, survey, surveyCost, drill, complete, plug, plugCost, busy, borrow, repay } from './game.js';
import { early, checked, tale, live, OPENS } from './opening.js';
import { big } from './kit.js';

const dist = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b)), low = s => s.toLowerCase();
// from: the scan that finds it. how: the whole thing in a few plain lines. pump: does it need one?
export const AIMS = {
  oil: { name: 'Oil', steps: ['Scan', 'Lease', 'Drill', 'Open the well', 'Build the kit', 'Sell'], pump: 'Later on.', how: 'Oil sits under domes of rock. Drill into one and the pressure pushes it up by itself. When the push fades, a pump jack lifts it. Trucks collect it from a tank.' },
  gas: { name: 'Gas', steps: ['Scan', 'Lease', 'Drill', 'Open the well', 'Build the kit', 'Pipe it to a buyer'], pump: 'No.', how: 'Gas is found like oil, mostly in the deepest sandstone. It is light and squeezed tight, so it rushes up by itself. It cannot wait in a tank, so it needs a pipe to a city or a gas main. A compressor pushes it if the way is long.' },
  lithium: { name: 'Lithium', steps: ['Scan for hot water', 'Lease', 'Drill', 'Open the well', 'Pump and plant', 'Trucks sell it'], pump: 'Yes, an electric one.', scan: 'mt', tool: 'lith', layer: 0, how: 'Lithium is dissolved in salty water deep underground. An electric pump brings the water up, a lithium plant takes the lithium out, and a second well puts the water back.' },
  heat: { name: 'Heat', steps: ['Scan for hot water', 'Lease', 'Drill', 'Open the well', 'Pump and plant', 'Sell power'], pump: 'Yes, an electric one.', scan: 'mt', tool: 'geo', layer: 2, how: 'Water deep down is hotter than boiling. A pump brings it up, a plant turns the heat into electricity, and the water goes back down to warm up again.' },
  metal: { name: 'Coal and metals', steps: ['Scan the soil', 'Lease', 'Drill a core', 'Build a mine', 'Trucks sell it'], pump: 'No, and no well either.', scan: 'chem', how: 'Coal, copper, gold and uranium are solid, so you dig them. A scan shows where to look, a thin core hole proves it is there, and a mine digs it out.' },
  shale: { name: 'Shale oil', steps: ['Scan', 'Lease', 'Drill sideways', 'Frack it', 'Build the kit', 'Sell'], pump: 'Later on.', how: 'Black shale holds oil almost everywhere, but it is too tight to flow. Drill down, turn sideways along it, then crack it open with water and sand. That is fracking.' },
};
export const ready = (g, aim) => { const A = AIMS[aim]; if (aim === 'shale') return can(g, 'frac', COMPLETE.frac) ? 0 : arrives(g, 'frac', COMPLETE.frac); const y = [A.scan && !can(g, A.scan, SURVEYS[A.scan]) && arrives(g, A.scan, SURVEYS[A.scan]), A.tool && !can(g, A.tool, BUILDINGS[A.tool]) && arrives(g, A.tool, BUILDINGS[A.tool])].filter(Boolean); return y.length ? Math.max(...y) : 0; };

// About what it takes, from the first scan to the first sale, in today's money.
const NEED = { oil: 2.6e6, gas: 5e6, lithium: 13e6, heat: 12.5e6, metal: 6.6e6, shale: 7e6 };
export const needs = (g, aim) => cost(g, NEED[aim]);

// ---- Where to look ----
let seenAt = { key: '' };
const once = (g, name, make) => { const key = [g.seed, g.region, g.next, g.surveys.filter(s => s.ends <= g.day).length, g.wells.filter(w => w.state !== 'drilling').length, g.owner.reduce((a, o, k) => a + o * (k + 1), 0), g.year].join(); if (seenAt.key !== key) seenAt = { key, got: {} }; return name in seenAt.got ? seenAt.got[name] : seenAt.got[name] = make(); };
const home = g => { const own = [...g.nodes.filter(n => n.key === 'office').map(n => n.i)]; return own.length ? own : [g.world.start]; }, away = (g, i, H) => Math.min(...H.map(h => dist(h, i)));
const free = (g, i) => g.world.height[i] > 3 && g.owner[blockOf(i)] < 2 && !busy(g, i) && (g.owner[blockOf(i)] === 1 || !whyNotLease(g, blockOf(i)));
// A fresh piece of ground for a scan: near an office, not looked at yet, on the best hints so far.
function fresh(g, key) {
  const S = SURVEYS[key], H = home(g), span = S.area === 'line' ? 16 : S.area * BLOCK / 2, old = g.surveys.filter(s => s.key === key); let best = null;
  for (let y = 6; y < N; y += 7) for (let x = 6; x < N; x += 7) {
    const i = y * N + x, d = away(g, i, H); if (d > 90 || g.world.height[i] < 3) continue;
    { const dir = 'x';
      let sum = 0, n = 0; for (let a = -span; a <= span; a += 8) for (const b of [-span * .6, 0, span * .6]) { const u = x + (dir === 'x' ? a : b) | 0, v = y + (dir === 'x' ? b : a) | 0; n++; if (u < 0 || v < 0 || u >= N || v >= N) continue; const j = v * N + u; if (g.world.height[j] < 0 || g.owner[blockOf(j)] > 1) continue; if (S.trust > .1 ? sight(g, j).trust >= S.trust * .5 : old.some(s => covers(s, j))) continue; sum += S.trust > .1 ? .05 + Math.max(...prospect(g, j).filter(o => !o.tight).map(o => o.chance)) : .1; }
      const score = sum / n - d * .0006; if (sum > 0 && (!best || score > best.score) && !old.some(s => (key === 's2d' ? dist(s.i, i) < 9 : covers(s, i)))) best = { i, dir, score };
    }
  }
  return best;
}
// The best cell for this aim in what has been scanned: { i, k, chance }.
function target(g, aim) {
  const A = AIMS[aim], H = home(g); if (aim === 'oil' || aim === 'gas') {
    // Of the best few, the one that gives most chance for the money.
    const L = bestSpots(g, 5, aim).map(o => { const p = planFor(g, o.i, o.k); return { ...o, v: p ? o.s / (p.cost + (o.mine ? 0 : leaseCost(g, blockOf(o.i)))) ** .6 : 0 }; }); return L.sort((a, b) => b.v - a.v)[0] || null;
  }
  let best = null; const L = A.scan ? ['chem', 'mag', 'rad', 'mt'].filter(k => aim === 'metal' ? k !== 'mt' : k === 'mt').flatMap(k => done(g, k).map(s => ({ s, f: field(g.world, k) }))) : null, cores = g.surveys.filter(s => s.key === 'core');
  if (L && !L.length) return null;
  for (let y = 1; y < N; y += 2) for (let x = 1; x < N; x += 2) {
    const i = y * N + x; if (!free(g, i)) continue; let v = 0;
    if (aim === 'shale') { const s = sight(g, i); if (s.trust < .3) continue; v = prospect(g, i).find(o => o.tight).sweet; if (g.wells.some(w => dist(w.i, i) < 14)) continue; }
    else { for (const { s, f } of L) if (covers(s, i)) v = Math.max(v, f[i]); if (aim === 'metal' && cores.some(c => dist(c.i, i) < 5) || aim !== 'metal' && g.wells.some(w => w.comp?.fluid === 'brine' && dist(w.i, i) < 12)) continue; }
    const score = v - away(g, i, H) * .0008 - slopeAt(g.world, i) * .3 + (g.owner[blockOf(i)] === 1 ? .05 : 0); if (v > 0 && (!best || score > best.score)) best = { i, v, score };
  }
  return best && best.v >= { lithium: .56, heat: .56, metal: .5, shale: .45 }[aim] ? { ...best, k: aim === 'shale' ? TIGHT : aim === 'metal' ? null : LAYERS.map((l, k) => l.reservoir ? k : -1).filter(k => k >= 0)[A.layer] } : null;
}
// The plan a careful driller would make: the cheapest rig that reaches, or one that can turn for shale.
function planFor(g, i, k) {
  const side = k === TIGHT ? 1500 : 0, L = Object.keys(RIGS).filter(r => can(g, r, RIGS[r])).map(rig => ({ i, k, rig, mud: 'mid', casing: 'basic', side: RIGS[rig].side ? side : 0, dir: 0, part: 0 })).filter(p => !canDrill(g, p) && (!side || p.side)).map(p => ({ p, cost: guess(g, p).cost }));
  const best = L.sort((a, b) => a.cost - b.cost)[0] || null, t = g.world.traps[g.world.trapAt[k]?.[i]]; if (!best || knownTrait(g, t, seen(g, 's3d', i)) !== 'tense') return best;
  const p = { ...best.p, mud: 'heavy', casing: 'full' }; return { p, cost: guess(g, p).cost };   // very high pressure is known here, so go in ready for it
}

// ---- The next step ----
const worth = (g, w, f) => { if (!(f.pay > 0) || f.fluid === 'tight') return 0; const q = potential(g, { ...w, open: true, comp: { k: f.k, how: 'natural', stages: 0, fluid: f.fluid, trap: f.trap, day: g.day, age: 0, cum: 0 } }, 6); return (q.oil || 0) * g.price.oil + (q.gas || 0) * g.price.gas; };
function openUp(g, w, aim) {
  const wet = w.found.filter(f => f.fluid === 'water'), dry = w.found.find(f => f.fluid === 'tight'), good = w.found.map(f => ({ f, v: worth(g, w, f) * (f.fluid === aim ? 3 : 1) })).filter(o => o.v > 0).sort((a, b) => b.v - a.v)[0]?.f, go = (f, how, text, say) => ({ at: 3, sel: 'w' + w.id, say, act: { text, cost: completeCost(g, w, f.k, how), i: w.i, run: () => complete(g, w.id, f.k, how) } });
  if (AIMS[aim].scan === 'mt' && wet.length) return go(wet.at(-1), 'natural', 'Open the hot water', `${w.name} reached hot, salty water. Open it up.`);
  if (aim === 'shale' && dry && can(g, 'frac', COMPLETE.frac)) return go(dry, 'frac', 'Frack it', `${w.name} runs along the black shale. Crack it open.`);
  if (good) return go(good, 'natural', `Open the ${good.fluid}`, `${w.name} found ${good.fluid}, ${Math.round(good.pay)} m thick. Open it up and it can flow.`);
  return { at: 3, sel: 'w' + w.id, say: `${w.name} found only salty water. It happens. Close it and try the next spot.`, act: { text: 'Close this hole', cost: plugCost(g), i: w.i, run: () => plug(g, w.id) } };
}
// Worked out once for each state of the company, because the page asks for it many times a second.
let had = { key: '' };
export function next(g, aim = AIMS[g.aim] ? g.aim : 'oil') {
  const key = [g.seed, g.region, g.day, g.next, aim, Math.round(g.cash), Math.round(g.debt), g.pipes.length, g.nodes.length, g.blow?.step, g.spill?.state, !!g.spill?.look, g.wells.map(w => w.state[0] + (w.fix || '') + (w.open ? 1 : 0)).join(''), g.owner.reduce((a, o, k) => o === 1 ? a + k + 1 : a, 0)].join(); if (had.key !== key || had.g !== g) had = { key, g, s: decide(g, aim) }; return had.s;
}
// A leak comes before anything else.
function spillStep(g) {
  const s = g.spill; if (!s || (s.state === 'lost' && (g.day - s.day < 4 || s.look)) || s.state === 'clean') return null; const fly = g.year >= LOOKS.plane.from ? 'plane' : 'walk';
  if (s.state === 'lost') return { at: 0, say: `About ${Math.round(s.rate)} barrels a day are leaking away somewhere. Find it before somebody else does.`, act: { text: LOOKS[fly].name, cost: lookCost(g, fly), i: null, run: () => look(g, fly) } };
  const how = crewCost(g, 'big') < g.cash * .25 ? 'big' : 'small'; return { at: 0, say: `There are ${Math.round(s.bbl).toLocaleString('en-GB')} barrels of oil on the ground, and more each day. Stop it and clean it up.`, act: { text: `Send ${CREWS[how].name.toLowerCase()}`, cost: crewCost(g, how), i: s.i, run: () => clean(g, how) } };
}
// A field with a nature of its own needs its cure before its wells pay as they should.
function cureStep(g) {
  for (const w of g.wells) { if (w.owner !== 1 || w.fix || w.state !== 'flowing' || w.rest) continue; const c = traitOf(g, trapOf(g, w)), key = c && openCures(g, c)[0], b = key && burden(g, w); if (!b || b * 500 < cureCost(g, key)) continue; return { at: 4, sel: 'w' + w.id, say: `${w.name} has ${KINDS[c].name.toLowerCase()}. ${CURES[key].text}`, act: { text: `Add ${CURES[key].name.replace(/^A /, 'a ').replace(/^T/, 't')}`, cost: cureCost(g, key), i: w.i, run: () => cure(g, w.id, key) } }; }
  return null;
}
function decide(g, aim) {
  if (g.over) return { at: 0, say: 'The company is closed. Start again from the menu.' };
  const s = spillStep(g) || cureStep(g) || work(g, aim); if (!s.act) return s;
  // Looking for something new must leave enough to finish the job: opening a well and building its kit. Money is borrowed to finish things, not to gamble, unless nothing is coming in at all.
  const spare = s.look ? cost(g, s.look) : cost(g, 6e4), income = g.earned.slice(-30).reduce((a, b) => a + b, 0) / 30, short = s.act.cost + spare > g.cash, left = g.months.length ? profit(g, 2) / 30 : income;
  if (s.look && g.debt > Math.max(cost(g, 3e6), income * 250)) return { ...s, act: null, wait: true, say: `You owe the bank ${big(g.debt)}. Let your wells pay some of it back before you look for more. After costs they bring in about ${big(Math.max(0, left))} a day.` };
  if (!short) return g.debt > cost(g, 5e4) && s.look && g.cash > g.debt + s.act.cost + spare * 2 ? { ...s, say: 'You have more than enough to clear your debt. That saves 9% a year.', act: { text: `Pay back ${big(g.debt)}`, cost: 0, i: null, run: () => repay(g, g.debt) } } : s;
  const need = s.act.cost * 1.02 + spare - g.cash, can = s.look && income > cost(g, 1500) && !(s.odds >= .65 && need < credit(g) * .6) ? 0 : credit(g);
  // Gas in a proved well is as good as money, so whoever buys it will lend what the pipe needs.
  if (s.lend && can <= need) return { ...s, say: `${s.say} You are ${big(need)} short, so the buyer lends it. You pay it back like any loan.`, act: { ...s.act, run: () => { g.debt += need; g.cash += need; const no = s.act.run(); if (no) { g.debt -= need; g.cash -= need; } return no; } } };
  if (can > need) return { ...s, say: `${s.say} You are ${big(need)} short, and the bank will lend it.`, act: { text: `Borrow ${big(need)}`, cost: 0, i: null, run: () => borrow(g, Math.ceil(need)) } };
  return { ...s, short: true, wait: true, say: `Next: ${low(s.act.text)}, ${big(s.act.cost)}. ${income > cost(g, 1500) ? `Save ${big(need)} more first. ${left > 0 ? `After all costs your wells leave about ${big(left)} a day.` : 'Your wells do not cover their costs at the moment. Tap your cash to see why.'}` : `You are ${big(need)} short and the bank will not lend it. Sell something, or try something cheaper.`}`, act: null };
}
function work(g, aim) {
  const A = AIMS[aim], my = g.wells.filter(w => w.owner === 1), last = A.steps.length - 1;
  if (g.blow) return { at: 2, say: 'A well is out of control. Deal with it first.', wait: true };
  const hole = my.find(w => w.state === 'decide'); if (hole) return openUp(g, hole, aim);
  for (const w of my) if (w.state === 'flowing' && !g.pipes.some(p => p.from === 'w' + w.id)) { const p = setUp(g, w); if (!p || p.no) { if (p) return { at: 4, sel: 'w' + w.id, say: `${w.name}: ${low(p.no[0])}${p.no.slice(1)}.`, wait: true }; continue; } return { at: 4, sel: 'w' + w.id, say: p.brine ? `${w.name} is open. Build the pump, the plant and the pipes in one go.` : p.gas ? `${w.name} is open. Gas needs no pump, only a separator to dry it.` : `${w.name} is open. Build what it needs in one go.`, act: { text: 'Build it all', cost: p.cost, i: w.i, run: () => doAll(g, setUp(g, w)) } }; }
  const slow = [...g.nodes, ...g.pipes].filter(o => o.ready > g.day); if (slow.length) return { at: Math.min(4, last), say: `The builders need ${Math.max(...slow.map(o => o.ready)) - g.day} more days.`, wait: true };
  const deals = g.nodes.flatMap(n => sellTo(g, 'n' + n.id).map(o => ({ n, o }))).filter(({ n, o }) => o.kind === 'gas' && g.wells.some(w => w.comp?.fluid === 'gas' && g.pipes.some(p => p.from === 'w' + w.id && p.to === 'n' + n.id)) ? o.back < 1500 : !early(g) && o.back < 450 && o.cost < g.cash * .5).sort((a, b) => (b.o.kind === aim) - (a.o.kind === aim) || a.o.back - b.o.back)[0];
  if (deals) { const { n, o } = deals; return { at: last, lend: o.kind === 'gas' && o.back < 700, sel: 'n' + n.id, say: o.kind === 'gas' ? `Your gas needs a way out. A ${o.km.toFixed(1)} km pipe to ${o.name} earns about ${big(o.day)} a day.` : `Trucks are dear. A ${o.km.toFixed(1)} km pipe to ${o.name} saves about ${big(o.gain)} a day.`, act: { text: o.kind === 'gas' ? 'Build the gas pipe' : 'Build the pipe', cost: o.cost, i: n.i, run: () => doLink(g, o) } }; }
  // A pump is the cheapest oil there is, so it goes on as soon as it pays for itself within half a year, not when the well is dying.
  const weak = my.filter(w => w.comp?.fluid === 'oil' && w.state === 'flowing' && w.open && !g.nodes.some(n => n.on === w.id)).flatMap(w => ['jack', 'esp'].filter(k => can(g, k, BUILDINGS[k])).map(k => ({ w, k, o: gain(g, w, k) }))).filter(({ o }) => o && o.more > 20 && o.back < 180).sort((a, b) => (b.o.day - b.o.cost / 400) - (a.o.day - a.o.cost / 400))[0];
  if (weak) { const { w, k, o } = weak, name = k === 'jack' ? 'pump jack' : 'electric pump'; return { at: 4, sel: 'w' + w.id, say: `${w.name} ${o.now < 5 ? 'has lost its push' : `gives ${Math.round(o.now)} barrels a day by itself`}. ${name === 'pump jack' ? 'A' : 'An'} ${name} would lift about ${Math.round(o.more)} more.`, act: { text: `Add ${name === 'pump jack' ? 'a' : 'an'} ${name}`, cost: o.cost, i: w.i, run: () => build(g, k, w.i) } }; }
  const rig = my.find(w => w.state === 'drilling'); if (rig) return { at: 2, sel: 'w' + rig.id, say: rig.site > 0 ? `${rig.name}: the crew is making a road and a level pad.` : rig.wait ? `${rig.name}: fixing a problem, ${rig.wait} more ${rig.wait === 1 ? 'day' : 'days'}.` : `${rig.name} is drilling. It is ${Math.round(rig.depth).toLocaleString('en-GB')} m down.`, wait: true };
  const out = !early(g) && g.surveys.find(s => s.ends > g.day); if (out) return { at: out.key === 'core' ? 2 : 0, say: `The ${out.key === 'core' ? 'core crew' : 'scan crew'} is out for ${out.ends - g.day} more ${out.ends - g.day === 1 ? 'day' : 'days'}.`, wait: true };
  const y = ready(g, aim), told = aim !== 'metal' && !AIMS[aim].scan && rumour(g); if (told) return told; if (y) return { at: 0, say: `Nobody knows how to do this until about ${y}. Research can bring it sooner. Pick something else for now.` };
  if (g.cash + credit(g) < needs(g, aim) * .9 && aim !== 'oil' && !(aim === 'metal' && Object.keys(proved(g)).length)) return { at: 0, say: `${AIMS[aim].name} takes about ${big(needs(g, aim))} from start to finish. Earn it with ${aim === 'gas' ? 'oil' : 'oil or gas'} first.`, act: { text: 'Look for oil instead', cost: 0, i: null, run: () => { g.aim = 'oil'; } } };
  return find(g, aim);
}
const scan = (g, key, why) => { const f = once(g, 'fresh' + key, () => fresh(g, key)); if (!f) return null; const S = SURVEYS[key]; return { at: 0, look: 1.4e6, say: why, act: { text: S.name, cost: surveyCost(g, key, f.i), i: f.i, run: () => survey(g, key, f.i, f.dir) } }; };
const get = (g, i, why) => ({ at: 1, look: 1.8e6, say: why, act: { text: 'Lease the land', cost: leaseCost(g, blockOf(i)), i, run: () => lease(g, blockOf(i)) } });
// Before the bidding: check the rumours, one after another, with the one crew there is.
function rumour(g) {
  if (!early(g)) return null; const left = OPENS - g.day, key = 'walk', L = g.tips.filter(t => live(g, t) && !checked(g, t)), out = g.surveys.find(s => s.ends > g.day);
  if (out) return { at: 0, say: `The crew is checking a rumour, ${out.ends - g.day} more ${out.ends - g.day === 1 ? 'day' : 'days'}. Bidding opens in ${left} days.`, wait: true };
  if (!L.length || left < kitFor(g, key).days) return { at: 1, say: `Bidding opens on 1 March, in ${left} ${left === 1 ? 'day' : 'days'}. Tap the rumours to compare them, then let time run.`, wait: true };
  const t = L.sort((a, b) => a.by.length - b.by.length || dist(a.i, g.world.start) - dist(b.i, g.world.start))[0];
  const time = Math.floor(left / kitFor(g, key).days); return { at: 0, pick: [...L].sort((a, b) => a.n - b.n).map(t => t.id), ask: `Which rumour will you check? Bidding opens in ${left} days, so you have time for ${time >= L.length ? 'all of them' : time === 1 ? 'one' : time}.`, say: `Bidding opens in ${left} days. Check the rumours before you bid. ${tale(t)}`, act: { text: `Check rumour ${t.n}`, cost: surveyCost(g, key, t.i), i: t.i, run: () => survey(g, key, t.i) } };
}
function find(g, aim) {
  const A = AIMS[aim], spot = once(g, 'spot' + aim, () => target(g, aim)), own = spot && g.owner[blockOf(spot.i)] === 1, odds = spot?.chance != null && `about ${Math.max(1, Math.round(spot.chance * 10))} in 10`, none = { at: 0, say: 'Everything near your office has been scanned. Build another office further out, or pick something else to look for.' };
  if (aim === 'metal') {
    const P = proved(g), w = g.world, ore = Object.keys(P).find(o => !g.nodes.some(n => n.ore === +o)); if (ore != null) { const i = g.surveys.filter(s => s.key === 'core' && w.oreAt[s.i] === +ore).map(s => s.i).find(i => !busy(g, i) && g.owner[blockOf(i)] === 1); if (i != null) return { at: 3, say: `The core hole proved ${low(ORES[w.ores[ore].kind].name)}. Dig it out.`, act: { text: 'Build a mine', cost: buildCost(g, 'mine', i), i, run: () => build(g, 'mine', i) } }; }
    if (!spot) return scan(g, 'chem', 'Bags of soil are tested for traces of metal.') || scan(g, 'mag', 'A plane looks for magnetic rock, which often holds copper.') || none;
    return own ? { at: 2, say: 'A core hole shows what the rock really holds.', act: { text: 'Drill a core', cost: surveyCost(g, 'core', spot.i), i: spot.i, run: () => survey(g, 'core', spot.i) } } : get(g, spot.i, 'This patch has the strongest traces. Lease it first.');
  }
  if (A.scan) { if (!spot) return scan(g, A.scan, 'Look for hot, salty water deep down.') || none; }
  else {
    const heard = (g.tips || []).find(t => live(g, t) && !checked(g, t) && free(g, t.i) && dist(t.i, g.world.start) < 95); if (heard && aim !== 'shale' && !(spot?.chance >= .45)) return { at: 0, look: 5e5, say: `Someone has a story. ${tale(heard)} Send a geologist to see.`, act: { text: `Check rumour ${heard.n}`, cost: surveyCost(g, 'walk', heard.i), i: heard.i, run: () => survey(g, 'walk', heard.i) } };
    const tools = ['s2d', 'grav', 'walk'].filter(k => can(g, k, SURVEYS[k])), enough = tools[0] === 's2d' ? .33 : .16;
    if (aim !== 'shale' && spot && spot.chance < .5 && nextScan(g, spot.i) === 's3d') { const c = surveyCost(g, 's3d', spot.i); if (c < g.cash * .2) return { at: 0, look: 2e6, say: `The best spot so far has ${odds}. Look closer before you spend more.`, act: { text: SURVEYS.s3d.name, cost: c, i: spot.i, run: () => survey(g, 's3d', spot.i) } }; }
    if (!spot || aim !== 'shale' && spot.chance < enough) { for (const k of tools) { const s = scan(g, k, spot ? `The best spot so far has only ${odds}. Look somewhere new.` : g.surveys.length ? 'Nothing good there. Look somewhere new.' : 'First find out what is under the ground.'); if (s) return s; } if (!spot) return none; }
  }
  const p = once(g, 'plan' + aim, () => planFor(g, spot.i, spot.k)), say = aim === 'shale' ? 'The shale looks rich here.' : A.scan ? 'The water here looks hot and salty.' : `Good spot: ${odds} for ${spot.name ? `the ${spot.name}` : aim}.`;
  if (!p) return { at: 2, say: `No rig of today reaches the ${LAYERS[spot.k].name}. Pick something else for now.` };
  return own ? { at: 2, odds: spot.chance, look: aim === 'shale' ? 3e6 : A.scan ? 9e6 : 7e5, say, act: { text: aim === 'shale' ? 'Drill sideways' : 'Drill here', cost: p.cost, i: spot.i, run: () => drill(g, p.p) } } : get(g, spot.i, `${say} Lease the land to drill it.`);
}
