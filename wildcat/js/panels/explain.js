// Plain answers to "how much is there", "what do the colours mean" and "what does this building do for me".
import { STEPS } from '../gear.js';
import { ROCKS, BUILDINGS, UNITS, SURVEYS, TRUCK, N } from '../data.js';
import { big, dl, fmt, pct } from '../kit.js';
import { cost, can, stopped } from '../money.js';
import { amount, range, short, size, place } from '../amount.js';
import { bestSpots, topOf, lifted } from '../helper.js';
import { buildCost } from '../game.js';
import { isBig } from '../backing.js';
import { worthOf, capOf } from '../refine.js';

// ---- How much ----
export function amountCard(g, i) {
  const a = amount(g, i); if (!a) { const seen = topOf(g, i); return seen.by || g.surveys.some(s => s.ends <= g.day) ? `<h3>How much is down there?</h3><p class="note">Not known yet. A 2D seismic line across this spot gives a first guess, and 3D seismic a better one.</p>` : ''; }
  if (!a.found && a.chance < .1) return '<h3>How much is down there?</h3><p class="note">Probably nothing. The rock here is not folded into a trap that could hold oil.</p>';
  const e = a.type === 'gas' ? 6 : 1, lo = place(a.low / e), hi = place(a.high / e), n = Math.max(1, Math.round(a.chance * 10));
  return `<h3>How much is down there?</h3><p class="amount"><b>${range(a)}</b><span>${a.found ? 'Left to pump out.' : `That is what you could pump out, if it is there. The chance is about ${n} in 10.`}</span></p>
  <div class="scale" role="img" aria-label="${size(a)} field"><i><b style="left:${pct(lo)};width:${pct(Math.max(.04, hi - lo))}"></b></i><div><span>Tiny</span><span>Small</span><span>Medium</span><span>Large</span><span>Giant</span></div></div>
  ${dl([['Worth at today\'s price', `${big(a.low * g.price[a.type])} to ${big(a.high * g.price[a.type])}`], ['It lies under', `${a.km < 1 ? a.km.toFixed(1) : Math.round(a.km)} km², in ${a.blocks} ${a.blocks === 1 ? 'block' : 'blocks'}`], ['How sure', a.found ? 'A well has proved it' : a.by === 's3d' ? 'Fairly sure of the size, from 3D' : 'Rough, from a 2D line']])}
  <p class="note">${a.found ? '' : a.seenGas ? 'The bright echo shows roughly how full it is. ' : `A scan shows how big the fold is, not how full. ${a.by === 's2d' ? '3D seismic would narrow this down. ' : ''}`}${!a.found && !a.seenGas && a.type === 'oil' && a.maybeGas > .2 ? 'It could also be gas. ' : ''}${a.blocks > 2 ? 'One well reaches only the rock near it, so a field this wide needs several.' : ''}</p>`;
}
export const amountShort = (g, i) => { const a = amount(g, i); return a ? short(a) : ''; };

// ---- What the colours mean ----
const chip = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`, R = k => chip(ROCKS[k].colour, ROCKS[k].name);
export const rockKey = `<details open><summary>What the colours mean</summary><div class="chips"><b>Can hold oil or gas</b>${R('sandstone')}${R('limestone')}<b>Seals it in</b>${R('shale')}${R('salt')}<b>Where oil is made</b>${R('source')}<b>Other rock</b>${R('soil')}${R('coal')}${R('granite')}<b>Proved by a well</b>${chip('#1d7a3b', 'Oil')}${chip('#ffc23d', 'Gas')}</div><p class="note">Look for a hump. Oil floats up and is caught at the top of it, under a seal. The dotted red line is the path a well would take from the top, and the red dot is the rock it aims for. A thick black and white line is a well already drilled. Pale colours are guesses; strong colours are sure.</p></details>`;
const MAP = {
  ease: 'Pale green is easy ground to drill. Dark red is steep, wet or very hard ground, where a well takes longer and costs more.',
  grav: 'Pink is light rock: often a dome of salt pushing up, and oil likes to gather round those. Blue is heavy rock close to the surface. Grey is nothing special. This does not show oil itself.',
  mag: 'Dark patches are magnetic rock, which often comes with copper and some gold. Pale means nothing found.',
  rad: 'Dark patches give off radiation, so there may be uranium near the surface.',
  chem: 'Dark patches have traces of copper, gold or leaking gas in the soil. The source is close by, not always right below.',
  mt: 'Dark patches are hot, salty water deep down. It can hold lithium, or make power.',
};
export const mapKey = (g, layer) => `<p class="note">${layer ? MAP[layer] || '' : 'Pick one to paint its results on the map. The colours are explained here.'}</p><details><summary>Lines and squares on the map</summary><div class="chips"><span><i style="background:#fff;box-shadow:inset 0 0 0 1px #13262b"></i>White square: your land</span><span><i style="background:#7d4bb3"></i>Coloured square: a rival's land</span><span><i style="background:#ffd23d"></i>Yellow: what you picked</span><span><i style="background:repeating-linear-gradient(90deg,#13262b 0 5px,#fff 5px 8px)"></i>Dashes: where a 2D line was shot</span></div></details>`;
export const underKey = g => { const lines = g.surveys.some(s => s.key === 's2d' && s.ends <= g.day); return `Below ground<div class="chips">${lines ? `${chip('linear-gradient(90deg,#c8391f 50%,#2f62b5 50%)', 'Red and blue: echoes where rock changes')}<span>A strong bright band may be oil or gas</span>` : ''}${chip('#1d7a3b', 'Oil')}${chip('#ffc23d', 'Gas')}${chip('#3f8fc4', 'Salty water')}</div>`; };

// ---- What a building does for you ----
// need: when you want one. gain: what you get from it.
const WHAT = {
  sep: ['Your first well starts to flow. Every oil or gas well needs one nearby.', 'Clean oil and gas you can sell. One can serve several wells.'],
  tank: ['You have a separator and need somewhere for the oil to wait.', 'Trucks can load, and you can hold oil back until the price is better.'],
  jack: ['The well has slowed down, because the pressure below can no longer push oil to the top. It is the nodding machine you see in oil fields.', 'Brings a tired well back to life. Cheap to buy and to run, but lifts no more than 700 barrels a day.'],
  esp: ['The well is a strong one that could give more than a pump jack can lift.', 'An electric motor at the bottom of the well pushes far more, up to 6,000 barrels a day. It costs more to buy and to run, so it is wasted on a weak well.'],
  pump: ['A pipe has to climb a hill or go a long way, and the flow stops.', 'Gives oil or water the push to get over hills of up to 500 m.'],
  comp: ['You want to sell gas through a pipe instead of burning it.', 'Turns gas you now pay to burn into money.'],
  inject: ['Your wells bring up a lot of salty water. Old wells bring up more every year.', 'You stop paying for water trucks.'],
  helium: ['A gas well shows more than about 0.5% helium.', 'Helium sells for over a hundred times the price of gas.'],
  lith: ['A deep well gives brine and the resistivity scan was dark there.', 'Sells lithium for batteries, a price that does not follow oil.'],
  geo: ['A deep well gives very hot water.', 'Steady electricity day and night, for decades.'],
  port: ['You have more oil or fuel than the towns here will buy.', 'Ships take it to other countries, where prices are often 10 to 20% higher.'],
  wind: ['You want income that does not run out, on a windy hill or coast.', 'Power to sell with no fuel to pay for.'],
  seawind: ['You have lots of cash and shallow sea.', 'More power and steadier than wind on land.'],
  solar: ['You have flat, sunny land, best in the desert.', 'The cheapest clean power to run.'],
  battery: ['You already have wind or solar.', 'Sells the same power in the evening for 35% more.'],
  ccs: ['Carbon has a price and you have an old plugged well.', 'You are paid for every tonne you bury.'],
  refine: ['You sell a few hundred barrels a day or more and have cash to spare.', 'Petrol and diesel sell for about half as much again as crude, and towns sign contracts for them.'],
  flood: ['A field of yours is running down.', 'Pushes out up to half as much oil again, over some years. It also uses up your salty water.'],
  gasflood: ['You already flood a field with water and it is slowing again.', 'Gets out oil that water leaves behind.'],
  mine: ['A core hole has proved an ore body.', 'Coal, copper, gold or uranium to sell for years, whatever oil does.'],
  office: ['You work far from your first office.', 'Everything within 6 km costs the normal price again, up to 40% less than before.'],
};
const sum = (g, k) => Object.values(g.flow?.nodes || {}).reduce((a, n) => a + (n[k] || 0), 0);
// What it would mean for this company today, when that can be worked out.
function today(g, key) {
  if (key === 'inject') { const q = sum(g, 'carted'); return q > 5 ? `Today ${fmt(q)} barrels of water go away by truck. This would end that.` : 'You have almost no water to get rid of today, so it can wait.'; }
  if (key === 'comp') { const q = sum(g, 'burned'); return q > 20 ? `Today you burn ${fmt(q)} thousand cubic feet of gas, worth ${big(q * g.price.gas)} a day.${q * g.price.gas < cost(g, BUILDINGS.comp.run) * 1.5 ? ' That is too little to pay for one yet.' : ''}` : 'You burn almost no gas today, so it can wait.'; }
  if (key === 'jack' || key === 'esp') { const L = g.wells.filter(w => w.owner === 1 && w.state === 'flowing' && gain(g, w, key)?.more > 5); return L.length ? `It would help ${L.slice(0, 3).map(w => w.name).join(', ')} today. Tap the well to see by how much.` : 'None of your wells needs one today.'; }
  return '';
}
export const whatFor = (g, key) => { const W = WHAT[key]; if (!W) return ''; const t = today(g, key); return `<div class="what"><p><b>When you need it</b> ${W[0]}</p><p><b>What you gain</b> ${W[1]}</p>${t ? `<p><b>For you now</b> ${t}</p>` : ''}<p><b>To run</b> ${big(cost(g, BUILDINGS[key].run))} a day</p>${isBig(key) ? '<p><b>Too dear?</b> Tap the map to pick a place, and you can pay with a bank loan, a partner or investors.</p>' : ''}</div>`; };
export const toolText = id => WHAT[id] ? WHAT[id][1] : SURVEYS[id]?.shows || (STEPS[id] ? `${STEPS[id].text} ${STEPS[id].gain || ''}` : '');

// ---- Pumps, with the sums for this very well ----
const NET = .77;   // share of the price left after trucks and the landowner
// Most oil a day that can get away from a well as things stand: trucks can only carry so much from one tank.
function canLeave(g, w) {
  let id = 'w' + w.id; for (let go = 0; go < 30; go++) { const p = g.pipes.find(p => p.from === id && (p.kind === 'raw' || p.kind === 'oil')); if (!p) break; id = p.to; }
  const n = id[0] === 'n' && g.nodes.find(n => 'n' + n.id === id); if (n?.key !== 'tank') return Infinity; const own = g.flow?.nodes['w' + w.id]?.oil || 0; return Math.max(0, TRUCK.cap - Math.max(0, (g.flow?.nodes[id]?.in?.oil || 0) - own));
}
export function gain(g, w, key) { if (w.comp?.fluid !== 'oil' || !w.open || stopped(g, 'w' + w.id)) return null; const now = lifted(g, w), then = lifted(g, w, key), old = g.nodes.find(n => n.on === w.id), full = canLeave(g, w), more = Math.min(then.oil, full) - Math.min(now.oil, full), run = cost(g, BUILDINGS[key].run - (old ? BUILDINGS[old.key].run : 0), w.i), day = more * g.price.oil * NET - run, c = buildCost(g, key, w.i); return { now: now.oil, then: then.oil, more, full, day, cost: c, back: day > 0 ? c / day : Infinity }; }
export function pumpCard(g, w) {
  const have = g.nodes.find(n => n.on === w.id && BUILDINGS[n.key].lift), keys = ['jack', 'esp'].filter(k => can(g, k, BUILDINGS[k]) && k !== have?.key && !(have?.key === 'esp')); if (!keys.length || w.comp?.fluid !== 'oil') return '';
  const G = keys.map(k => [k, gain(g, w, k)]).filter(([, o]) => o), top = G.filter(([, o]) => o.more > 5 && o.day > 0).sort((a, b) => b[1].day - a[1].day)[0]?.[0]; if (!G.length) return '';
  return `<h3>${have ? 'A stronger pump' : 'Get more oil up'}</h3><p class="note">${have ? `This well has a ${BUILDINGS[have.key].name.toLowerCase()}, which lifts up to ${fmt(BUILDINGS[have.key].lift)} barrels a day.` : 'Pressure pushes oil up at first. As it drops, the well slows, and a pump does the lifting instead.'}</p><div class="cards">${G.map(([k, o]) => `<button data-do="lift" data-v="${k}"><span>${BUILDINGS[k].name}${k === top ? ' <em>Best here</em>' : ''}</span><span>${big(o.cost)}</span><small>${k === 'jack' ? 'The nodding machine beside the well.' : 'A motor and pump at the bottom of the well.'} ${o.more > 5 ? `Oil goes from ${fmt(o.now)} to ${fmt(o.then)} barrels a day.${o.then > o.full + 1 ? ` Trucks can take only ${fmt(o.full)} of that, so lay a pipe to a buyer to sell the rest.` : ''} ${o.day > 0 ? `About ${big(o.day)} a day more for you, so it pays for itself in ${o.back < 1.5 ? 'a day' : o.back < 90 ? `${Math.ceil(o.back)} days` : o.back < 720 ? `${Math.round(o.back / 30.4)} months` : 'years'}.` : 'That does not cover what it costs to run.'}` : o.then > o.full && o.then > o.now + 5 ? 'No gain now: your trucks already carry all they can. Lay a pipe to a buyer first.' : 'No gain yet: this well still flows well by itself. Come back when it slows down.'}</small></button>`).join('')}</div>`;
}
// A refinery unit: what a day's crude would sell for with it, against without.
export function unitGain(g, n, key) {
  const oil = g.flow?.nodes['n' + n.id]?.in?.oil || 0, U = UNITS[key]; if (U.cap) return `Only helps once more than ${fmt(capOf(n))} barrels a day arrive. You bring ${fmt(oil)}.`; if (oil < 5) return 'Bring crude here first to see what it would add.';
  const more = (worthOf(g, n, [...(n.units || []), key]) - worthOf(g, n, n.units || [])) * oil - cost(g, U.run, n.i); return more > 0 ? `Would add about ${big(more)} a day with the crude you bring now.` : 'Would not pay for itself with the crude and prices of today.';
}
// Tags on the map at the best places a scan has found: the chance, and how much there may be.
export default { scene: g => g.lesson ? [] : bestSpots(g).filter(o => !g.wells.some(w => w.owner === 1 && Math.abs(w.i % N - o.i % N) < 5 && Math.abs((w.i / N | 0) - (o.i / N | 0)) < 5)).map(o => { const a = amountShort(g, o.i); return { i: o.i, text: `${Math.max(1, Math.round(o.chance * 10))} in 10${a ? `: ${a}` : ''}`, cls: 'spotTag' }; }) };
