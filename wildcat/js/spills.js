// Oil spills. A pipe or a tank starts to leak and nobody sees it, only that less oil arrives than leaves. Find it, stop it,
// clean it up. The longer it runs the more land is spoiled, and towns remember.
// g.spill = { src, i, km, rate: bbl a day, bbl on the ground, day it began, state: 'lost' | 'found' | 'clean', ask, look: { how, ends }, crew, ends, near }
import { X, Y, blockOf, blockName } from './geology.js';
import { BUILDINGS, HARSH_RULES } from './data.js';
import { cost, pay, tell } from './money.js';
import { clamp } from './rng.js';

const money = c => '$' + Math.round(c).toLocaleString('en-GB'), num = n => Math.round(n).toLocaleString('en-GB'), far = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b)) / 8;
export const SEEN = 30;      // days until somebody else finds it
// Ways to look for it, and crews to clean it.
export const LOOKS = {
  walk: { name: 'Walk the pipe', cost: 6e3, days: 6, from: 1900, text: 'Two people follow it on foot and look for dead grass and a smell of oil.' },
  plane: { name: 'Fly over it', cost: 35e3, days: 1, from: 1930, text: 'From the air a black patch shows at once.' },
};
export const CREWS = {
  small: { name: 'A local crew', rate: 45, cost: 230, text: 'Shovels, straw and a pump truck. Cheaper, but the oil sits there longer.' },
  big: { name: 'A spill team', rate: 220, cost: 420, text: 'Floating barriers, skimmers and thirty people. Quick, and it shows you care.' },
};
export const alarmCost = g => cost(g, 380e3), ALARMS = 1970;
const flowOf = (g, src) => { const id = +src.slice(1), F = g.flow?.nodes || {}; if (src[0] === 'p') { const p = g.pipes.find(p => p.id === id); return p && p.kind === 'oil' ? { i: p.path[Math.floor(p.path.length * .62)], q: F[p.from]?.oil || F[p.from]?.in?.oil || 0, km: p.km } : null; } const n = g.nodes.find(n => n.id === id); return n ? { i: n.i, q: F[src]?.in?.oil || 0, km: .3 } : null; };
export const nameOf = (g, src) => src[0] === 'p' ? 'An oil pipe' : `The ${BUILDINGS[g.nodes.find(n => n.id === +src.slice(1))?.key]?.name.toLowerCase() || 'tank'}`;
export const place = (g, s) => { const t = g.world.buyers.filter(b => b.key === 'city').sort((a, b) => far(a.i, s.i) - far(b.i, s.i))[0]; return t && far(t.i, s.i) < 5 ? { name: t.name, near: true } : { name: `block ${blockName(blockOf(s.i))}`, near: false }; };
export const lookCost = (g, how) => cost(g, LOOKS[how].cost), crewCost = (g, how) => { const s = g.spill; return cost(g, (15e3 + s.bbl * CREWS[how].cost) * (place(g, s).near ? 1.35 : 1), s.i); }, crewDays = (g, how) => 2 + Math.ceil(g.spill.bbl / CREWS[how].rate);

export function look(g, how) { const s = g.spill, L = LOOKS[how]; if (s?.state !== 'lost') return 'There is nothing to look for'; if (s.look) return 'Somebody is already looking'; if (g.year < L.from) return `That is possible from ${L.from}`; const c = lookCost(g, how); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Clean-up'); s.look = { how, ends: g.day + L.days }; s.ask = false; return null; }
export function clean(g, how) { const s = g.spill; if (s?.state !== 'found') return 'There is nothing to clean up'; const c = crewCost(g, how), d = crewDays(g, how); if (c > g.cash && how !== 'small') return 'Not enough cash'; pay(g, c, 'Clean-up'); Object.assign(s, { state: 'clean', crew: how, ends: g.day + d, full: s.bbl, days: d, ask: false }); (g.effects ||= []).push({ id: g.next++, kind: 'shut', ids: [s.src], from: g.day, ends: g.day + 3, name: 'Leak being mended', i: s.i }); return null; }
export function alarms(g) { if (g.alarms) return 'You already have them'; if (g.year < ALARMS) return `These arrive in ${ALARMS}`; const c = alarmCost(g); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Building'); g.alarms = true; const s = g.spill; if (s?.state === 'lost') find(g, 'The new alarms found it'); return null; }
export const later = g => { if (g.spill) g.spill.ask = false; return null; };

function find(g, how) { const s = g.spill, p = place(g, s); s.state = 'found'; s.look = null; s.ask = true; s.seen = g.day; tell(g, 'bad', `Oil spill ${p.near ? 'near' : 'in'} ${p.name}`, `${how}. ${nameOf(g, s.src)} has leaked about ${num(s.bbl)} barrels, and ${num(s.rate)} more run out each day until you stop it.`, s.i); }
export function begin(g, r, src) { const f = flowOf(g, src), rate = Math.round(clamp(f.q * r.in(.03, .09), 4, 260) * 10) / 10; g.spill = { src, i: f.i, km: +f.km.toFixed(1), rate, bbl: 0, day: g.day, state: 'lost', ask: false }; g.spilt = g.day; }

export function day(g, r) {
  const s = g.spill;
  if (!s) {
    if (g.day < 240 || g.day - (g.spilt ?? -999) < 260 || g.blow) return; const L = [...g.pipes.filter(p => p.kind === 'oil').map(p => ['p' + p.id, .05 + .012 * p.km]), ...g.nodes.filter(n => n.key === 'tank').map(n => ['n' + n.id, .035])].filter(([id]) => flowOf(g, id)?.q > 15); if (!L.length) return;
    const rules = HARSH_RULES[g.harsh] || HARSH_RULES.fair, all = L.reduce((a, [, w]) => a + w, 0), odds = Math.min(.7, all) * (.4 + 1.5 * (g.wear ?? .4)) * (g.harsh === 'gentle' ? .5 : g.harsh === 'brutal' ? 1.5 : 1) * (g.year < 1950 ? 1.3 : 1); if (!rules || r() > odds / 365) return;
    let x = r() * all; begin(g, r, (L.find(([, w]) => (x -= w) <= 0) || L[0])[0]); return;
  }
  if (!flowOf(g, s.src) && s.state !== 'clean') { if (s.state === 'lost' && s.bbl < 1) { g.spill = null; return; } s.rate = 0; }   // the pipe has gone, but the oil has not
  if (s.state !== 'clean') { s.bbl += s.rate; if (s.rate) pay(g, s.rate * g.price.oil, 'Oil lost'); }
  if (s.state === 'lost') {
    if (g.alarms && g.day - s.day >= 1) return find(g, 'The alarms on your pipes went off'); if (s.look && g.day >= s.look.ends) return find(g, s.look.how === 'plane' ? 'The pilot saw a black patch' : 'Your people smelled it before they saw it');
    if (g.day - s.day === 4) { s.ask = true; tell(g, 'bad', 'Oil is going missing', `About ${num(s.rate)} barrels a day leave your wells and never arrive. Something is leaking.`); }
    if (g.day - s.day >= SEEN) { const p = place(g, s), c = cost(g, 60e3 + s.bbl * 120, s.i); s.told = true; pay(g, c, 'Fines'); g.trust = Math.max(-5, (g.trust || 0) - 1); find(g, `${p.near ? `People in ${p.name}` : 'A farmer'} found it before you did, and you were fined ${money(c)}`); }
    return;
  }
  // Nobody may leave it for ever. After three months the state sends its own crew and the bill.
  if (s.state === 'found' && g.day - s.seen >= 90) { const c = crewCost(g, 'big') * 1.4; pay(g, c, 'Clean-up'); g.trust = Math.max(-5, (g.trust || 0) - 1); tell(g, 'bad', 'The state cleaned up your spill', `You left it for three months, so the state sent its own crew and a bill for ${money(c)}. Your own crew would have cost less.`, s.i); g.spilt = g.day; g.spill = null; return; }
  if (s.state === 'found') { if ((g.day - s.seen) % 30 === 0 && g.day > s.seen) { const c = cost(g, 40e3 + s.bbl * 60, s.i); pay(g, c, 'Fines'); g.trust = Math.max(-5, (g.trust || 0) - 1); tell(g, 'bad', 'Still not cleaned up', `The spill has grown to ${num(s.bbl)} barrels. You were fined ${money(c)}, and people nearby trust you less.`, s.i); } return; }
  s.bbl = Math.max(0, s.full * (1 - (g.day - (s.ends - s.days)) / s.days)); if (g.day < s.ends) return;
  const p = place(g, s), quick = s.ends - s.day < 25 && !s.told, bad = s.full > 1500 || (p.near && s.full > 600); if (quick && s.crew === 'big' && !bad) g.trust = Math.min(10, (g.trust || 0) + 1); else if (bad) g.trust = Math.max(-5, (g.trust || 0) - 1);
  tell(g, 'good', 'The spill is cleaned up', `${num(s.full)} barrels are off the ground after ${s.ends - s.day} days. ${quick && s.crew === 'big' && !bad ? `People in ${p.near ? p.name : 'the area'} say you did it right.` : bad ? 'It was a large one, and people will remember it.' : 'The grass will be back next year.'}`, s.i); g.spilt = g.day; g.spill = null;
}
