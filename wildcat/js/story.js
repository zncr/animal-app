// The story of your company: the days worth remembering, kept as they happen, and a score.
import { LAYERS } from './data.js';
import { lv, date } from './money.js';
import { blockName, blockOf } from './geology.js';
import { worth } from './shares.js';
import { BIG } from './projects.js';
import { TURNS } from './turns.js';

const money = c => c >= 9.995e8 ? `$${(c / 1e9).toFixed(1)}bn` : c >= 1e6 ? `$${(c / 1e6).toFixed(c < 1e7 ? 1 : 0)}m` : `$${Math.round(c).toLocaleString('en-GB')}`, num = n => Math.round(n).toLocaleString('en-GB');
export function start(g) { g.story = { list: [], once: {}, best: 0, spill: 0, deal: 0, dry: 0, hits: 0, base: null }; }
const put = (g, title, text, i = null, key = null) => { const S = g.story; if (key) { const old = S.list.findIndex(o => o.key === key); if (old >= 0) S.list.splice(old, 1); } S.list.push({ day: g.day, title, text, i, key }); if (S.list.length > 60) S.list.splice(S.list.findIndex(o => !o.key) || 0, 1); };
const once = (g, id, title, text, i) => { if (g.story.once[id]) return; g.story.once[id] = g.day; put(g, title, text, i); };
const STEPS = [2, 5, 10, 25, 50, 100, 250];
export function day(g) {
  if (!g.story) start(g); const S = g.story, my = g.wells.filter(w => w.owner === 1); S.base ??= Math.max(1, (g.cash - g.debt) / lv(g)); if (g.lesson) return;
  if (g.day <= 1) once(g, 'open', `${g.name} opens its doors`, `${money(g.cash)} in the bank and an office with one desk.`, g.world.start);
  for (const w of my) {
    if (w.gift || w.old || w.told || w.blown) continue; const hit = w.found?.filter(f => f.pay > 0 && f.fluid !== 'tight').sort((a, b) => b.pay - a.pay)[0];
    if (w.state === 'plugged' && !w.comp) { w.told = true; S.dry++; if (S.dry === 1) once(g, 'dry', 'The first dry hole', `${w.name} found nothing but salty water. Every oil company has one of these.`, w.i); if (S.dry === 10) once(g, 'dry10', 'Ten dry holes', 'Most people would have stopped by now.', w.i); }
    if (hit && w.state !== 'drilling') { w.told = true; S.hits++; if (S.hits === 1) once(g, 'hit', `First ${hit.fluid}`, `${w.name} struck ${hit.fluid} in the ${LAYERS[hit.k].name}, ${Math.round(hit.pay)} m thick.`, w.i); if (S.hits === 10) once(g, 'hit10', 'The tenth find', `${w.name} makes ten.`, w.i); if (S.hits === 50) once(g, 'hit50', 'Fifty finds', 'They name streets after people like you.', w.i); }
  }
  for (const w of my) { const f = g.flow?.nodes['w' + w.id], v = f ? (f.oil || 0) + (f.gas || 0) / 6 : 0; if (!w.gift && v > S.best * 1.3 && v > 60) { S.best = v; put(g, 'The best well so far', `${w.name} gave ${f.oil > (f.gas || 0) / 6 ? `${num(f.oil)} barrels` : `${num(f.gas)} thousand cubic feet of gas`} in one day.`, w.i, 'best'); } if (w.comp?.fluid === 'brine' && w.state === 'flowing') once(g, 'brine', 'Hot water pays', `${w.name} brings up hot, salty water.`, w.i); }
  const s = g.spill; if (s && s.bbl > S.spill && s.bbl > 80 && s.state !== 'clean') { S.spill = s.bbl; if (g.day % 5 === 0) put(g, 'The worst spill', `${num(s.bbl)} barrels on the ground.`, s.i, 'spill'); }
  const l = g.auction?.last; if (l && l.day !== S.sale) { S.sale = l.day; for (const o of l.lots) if (o.who === 1) { once(g, 'land', 'Won at auction', `Block ${blockName(o.b)}, for ${money(o.price)}.`); (S.bought ||= {})[o.b] = o.price; } }
  if (g.day % 30 === 0) { for (const b in S.bought || {}) { const made = my.filter(w => w.comp && blockOf(w.i) === +b).reduce((a, w) => a + (w.comp.cum || 0) * g.price[w.comp.fluid === 'gas' ? 'gas' : 'oil'] * (w.comp.fluid === 'brine' ? 0 : 1), 0), x = made / Math.max(1, S.bought[b]); if (x > S.deal * 1.5 && x > 3) { S.deal = x; put(g, 'The best deal', `Block ${blockName(+b)} cost ${money(S.bought[b])} and has given ${money(made)} of oil and gas.`, null, 'deal'); } }
    const n = (g.cash - g.debt) / lv(g) / S.base; for (const k of STEPS) if (n >= k) once(g, 'x' + k, `Worth ${k} times the start`, `${money(g.cash - g.debt)} in the bank after ${years(g)} years.`); }
  if (g.nodes.some(n => n.key === 'refine')) once(g, 'refine', 'Your own refinery', 'From now on you sell petrol, not just oil.', g.nodes.find(n => n.key === 'refine').i); if (g.blew && S.blew !== g.blew.name) { S.blew = g.blew.name; put(g, `The blowout at ${g.blew.name}`, g.blew.text); }
  if (g.turn?.phase === 'hit' && S.turn !== g.turn.day) { S.turn = g.turn.day; put(g, TURNS[g.turn.key].name, `${{ cover: 'You had insured your price.', bet: g.turn.won > 0 ? `Your full tanks made ${money(g.turn.won)}.` : 'Your tanks were full of oil that nobody wanted.', save: 'You had already cut back.' }[g.turn.choice] || 'You met it as you were.'}`); }
  for (const k in g.big || {}) if (g.big[k].state === 'open') once(g, 'big' + k, `${BIG[k].name.replace(/^A /, 'The ')} opens`, `${money(g.big[k].spent)} and ${Math.round((g.big[k].opened - g.big[k].day) / 36.5) / 10} years.`, g.big[k].i);
  for (const f of g.firms || []) if (f.state === 'gone') once(g, 'took' + f.who, 'You took over a rival', 'Its people work for you now.', f.i); if (g.raid) once(g, 'raid' + g.raid.from, 'Somebody tried to buy you', 'You found out who your friends were.');
}
export const years = g => Math.round(g.day / 36.5) / 10;
// Seven parts, each with its own most, that add up to a score out of 1,000.
export function score(g) {
  const S = g.story || {}, L = lv(g), real = Math.max(0, g.sold || worth(g, 1)) / L, barrels = (g.total.oil || 0) + (g.total.gas || 0) / 6, kinds = ['oil', 'gas', 'lithium', 'helium', 'copper', 'gold', 'coal', 'uranium', 'power', 'petrol'].filter(k => g.total[k] > 0).length, cap = (v, m) => Math.round(Math.max(0, Math.min(1, v)) * m);
  return [['Money made', cap(Math.log10(1 + real / (S.base || 1)) / 2.4, 300)], ['Oil and gas pumped', cap(Math.log10(1 + barrels / 1e5) / 2.6, 200)], ['Finds, set against dry holes', cap((S.hits || 0) / 25 * (.4 + .6 * (S.hits || 0) / Math.max(1, (S.hits || 0) + (S.dry || 0))), 150)], ['Kinds of goods sold', cap(kinds / 7, 100)], ['Trust, and clean land', cap(((g.trust || 0) + 5) / 12 - (S.spill || 0) / 9000, 100)], ['Shocks and big projects', cap(((g.turned2 || 0) + Object.values(g.big || {}).filter(p => p.state === 'open').length * 2) / 9, 100)], ['Years in business', cap(g.day / 365 / 25, 50)]];
}
export const total = g => score(g).reduce((a, [, v]) => a + v, 0);
export const rank = n => n >= 850 ? 'A legend of the oil fields' : n >= 700 ? 'Oil baron' : n >= 540 ? 'Captain of industry' : n >= 390 ? 'Solid oil company' : n >= 240 ? 'Working driller' : n >= 110 ? 'Hopeful wildcatter' : 'Dust and debts';
export function retire(g) { if (g.over) return 'The company is already closed'; g.over = true; g.retired = true; put(g, 'You retire', `After ${years(g)} years you hand over the keys.`); return null; }
export const when = (g, d) => date({ ...g, day: d }).getUTCFullYear();
