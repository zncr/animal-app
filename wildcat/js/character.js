// What makes one field different from the next. Each kind wants its own plan, and pays badly without one.
// sour: poison gas in it. heavy: oil as thick as syrup. tense: far more pressure than its depth explains. salt: over a salt dome.
import { RES, SALT, blockOf, blockName } from './geology.js';
import { hash, own } from './rng.js';
import { cost, pay, earn, tell, can, stopped } from './money.js';

export const KINDS = {
  sour: { name: 'Poison gas', what: 'The oil and gas here carry a gas that smells of rotten eggs, kills in small amounts and eats steel.', plan: 'Take it out at the well. Until then buyers pay about a third less, and one leak can empty the site.' },
  heavy: { name: 'Thick oil', what: 'The oil here is as thick as cold syrup and hardly moves through the rock.', plan: 'Heat it with steam, or thin it with light oil. Buyers always pay a little less for it.' },
  tense: { name: 'Very high pressure', what: 'The fluids here are trapped under far more pressure than usual. Wells flow hard, and can blow out.', plan: 'Drill with heavy mud and full casing. Then enjoy a strong well.' },
  salt: { name: 'Salt dome', what: 'A pillar of salt has pushed up from below and lifted the rock over it.', plan: 'The salt is worth money too. Melt out the sulphur on top of it, or wash out a cave and store gas in it.' },
};
export const CURES = {
  sweet: { for: 'sour', name: 'A gas cleaning unit', from: 1900, cost: 360e3, text: 'Iron filings, and later chemicals, soak up the poison. What is left sells as sulphur.' },
  steam: { for: 'heavy', name: 'A steam boiler', from: 1960, cost: 620e3, text: 'Steam goes down the well for some weeks. Hot oil runs like water, but the boiler burns fuel for every barrel.' },
  thin: { for: 'heavy', name: 'Thinning with light oil', from: 1900, cost: 85e3, text: 'Light oil is pumped down and mixed in. Cheap to start, and about half as good as steam.' },
};
export const SALTY = {
  sulphur: { name: 'Melt out the sulphur', from: 1903, cost: 1.1e6, text: 'Very hot water goes down, melted sulphur comes up. Steady money for about ten years.' },
  store: { name: 'Wash out a gas store', from: 1961, cost: 2.4e6, text: 'Fresh water dissolves a cave in the salt. It buys gas when it is cheap and sells when it is dear.' },
};
export const traitOf = (g, t) => {
  if (!g.traits || !t) return null; const w = g.world, i = t.crestAt; if (t.layer < SALT && w.bulge[i] > 110) return 'salt';
  if (t.over > 1) return 'tense'; if (g.plain?.includes(t.id)) return null; const h = hash(t.id, 9, w.seed); if (t.type === 'oil' && t.layer === RES[0]) return h < .24 ? 'heavy' : null; return h < .3 ? 'sour' : null;
};
export const trapOf = (g, w) => g.world.traps[w.comp?.trap ?? w.found?.find(f => f.pay > 0 && f.trap != null)?.trap];
// A well of your own shows everything. 3D shows pressure and salt from outside.
export const knownTrait = (g, t, by3d = false) => { const c = traitOf(g, t); return c && (g.met?.includes(t.id) || (by3d && (c === 'tense' || c === 'salt'))) ? c : null; };
export const cureCost = (g, key) => cost(g, CURES[key].cost), saltCost = (g, key) => cost(g, SALTY[key].cost);
export const openCures = (g, c) => Object.keys(CURES).filter(k => CURES[k].for === c && can(g, k, CURES[k]));
export function cure(g, id, key) { const w = g.wells.find(w => w.id === +id), C = CURES[key]; if (!w || !C || traitOf(g, trapOf(g, w)) !== C.for) return 'This well does not need that'; if (!can(g, key, C)) return `This arrives in ${C.from}`; if (w.fix === key) return 'You already have it'; const c = cureCost(g, key); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Building'); w.fix = key; return null; }
export function useSalt(g, id, key) { const S = SALTY[key], t = g.world.traps[+id]; if (!S || traitOf(g, t) !== 'salt') return 'There is no salt dome here'; if (g.salt?.[t.id]) return 'This dome is already in use'; if (!can(g, key, S)) return `Nobody can do this before ${S.from}`; if (!g.wells.some(w => w.owner === 1 && trapOf(g, w) === t)) return 'You need a well here first'; const c = saltCost(g, key); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Building'); (g.salt ||= {})[t.id] = { key, day: g.day, stock: 0, paid: 0, made: 0 }; return null; }

// How freely the oil moves, as a share of ordinary oil.
export const ease = (g, w, t) => traitOf(g, t) !== 'heavy' ? 1 : w.fix === 'steam' ? 1.1 : w.fix === 'thin' ? .6 : .28;
const value = (g, w) => { const f = g.flow?.nodes['w' + w.id]; return f && (w.old || g.pipes.some(p => p.from === 'w' + w.id)) ? (f.oil || 0) * g.price.oil + (f.gas || 0) * g.price.gas : 0; };
// What its nature costs a well each day, that a cure would save.
export const burden = (g, w) => { const c = traitOf(g, trapOf(g, w)), v = value(g, w); return c === 'sour' && !w.fix ? v * .35 : c === 'heavy' && !w.fix ? v * 1.1 : 0; };
export function day(g) {
  const r = own(g, 301);
  if (!g.traits) return;
  for (const w of g.wells) {
    if (w.owner !== 1) continue; const t = trapOf(g, w), c = traitOf(g, t); if (!c) continue;
    if (!(g.met ||= []).includes(t.id)) { g.met.push(t.id); const K = KINDS[c]; tell(g, c === 'salt' || c === 'tense' ? 'info' : 'bad', `${w.name} met ${K.name.toLowerCase()}`, `${K.what} ${K.plan}`, w.i); }
    if (w.state !== 'flowing' || !w.comp || w.comp.fluid === 'brine') continue; const v = value(g, w), oil = g.flow?.nodes['w' + w.id]?.oil || 0; if (!(v > 0)) continue;
    if (c === 'heavy') { pay(g, v * .12, 'Thick oil'); if (w.fix) pay(g, oil * (w.fix === 'steam' ? .1 : .09) * g.price.oil, 'Thick oil'); }
    if (c === 'sour') {
      if (w.fix) { pay(g, cost(g, 260), 'Running costs'); earn(g, v * .015, 'Sulphur'); }
      else { pay(g, v * .33, 'Poison gas'); if (!stopped(g, 'w' + w.id) && r() < (g.harsh === 'gentle' ? .3 : g.harsh === 'brutal' ? 2 : 1) / 420) { const days = r.int(7, 15), bill = cost(g, r.in(60e3, 220e3), w.i); g.effects.push({ id: g.next++, kind: 'shut', ids: ['w' + w.id], from: g.day, ends: g.day + days, name: 'Poison gas alarm', i: w.i }); pay(g, bill, 'Accidents and events'); g.trust = Math.max(-5, (g.trust || 0) - 1); tell(g, 'bad', `Poison gas alarm at ${w.name}`, `The gas had eaten through a joint. Everyone got out, the well is shut for ${days} days, and it cost $${Math.round(bill).toLocaleString('en-GB')}. A cleaning unit would have stopped it.`, w.i); } }
    }
  }
  for (const id in g.salt || {}) {
    const S = g.salt[id]; if (g.day - S.day < 120 || S.done) continue;   // four months to get going
    if (S.key === 'sulphur') { const v = cost(g, 1150); earn(g, v, 'Sulphur'); S.made += v; if (g.day - S.day > 3800) { S.done = true; tell(g, 'info', 'The sulphur has run out', `The salt dome in ${blockName(blockOf(g.world.traps[id].crestAt))} gave you $${Math.round(S.made).toLocaleString('en-GB')} of sulphur.`, g.world.traps[id].crestAt); } continue; }
    const P = g.prices.gas || [], avg = P.slice(-40).reduce((a, b) => a + b, 0) / Math.max(1, P.slice(-40).length), p = g.price.gas, ROOM = 2e6, step = 45e3;
    if (p < avg * .96 && S.stock < ROOM && g.cash > p * step * 12) { pay(g, p * step, 'Gas store'); S.stock += step; S.paid += p * step; }
    else if (S.stock > 0 && p * .97 > S.paid / S.stock * 1.05) { const q = Math.min(step, S.stock), base = S.paid / S.stock * q, v = q * p * .97; earn(g, v, 'Gas store'); S.stock -= q; S.paid -= base; S.made += v - base; }
  }
}
