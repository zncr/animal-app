// Panel for cities and contracts, and the controls of your refinery. See panels/index.js for what a panel may export.
import { unitGain } from './explain.js';
import { ways, unitPart, lendUnit } from '../backing.js';
import { GOODS, REGIONS, UNITS, REFINE } from '../data.js';
import { cost, can, arrives, stopped } from '../money.js';
import { bid, wants, room, contractFor } from '../trade.js';
import { CITY_GOODS, OPEN, offers, open, accept, refuse, qty, supply } from '../cities.js';
import { PRODUCTS, capOf, runOf, most, mixOf, setMix, bestMix, addUnit } from '../refine.js';
import { esc, big, day, dl, pct, fmt } from '../kit.js';

const few = n => n < 10 ? +n.toFixed(1) : fmt(n), name = k => GOODS[k].name.toLowerCase();
const terms = (g, c) => dl([['Each day', qty(c)], ['Fixed price', `${big(c.price)} a ${GOODS[c.good].unit}`], ['Price there now', `${big(bid(g, g.world.buyers[c.b], c.good))}`], ['Fine if short', `${big(c.fine)} a ${GOODS[c.good].unit}`]]);
const offerCard = (g, c, full) => `<h3>${GOODS[c.good].name} for ${esc(g.world.buyers[c.b].name)}</h3>${terms(g, c)}<p class="note">For ${c.months} months. You have ${c.wait} days to get ready. The offer ends on ${day(g, c.until)}.</p><div class="row"><button data-do="deal" data-v="${c.id}" ${full ? 'disabled' : ''}>Accept</button><button data-do="noDeal" data-v="${c.id}">Turn down</button></div>`;
function openCard(g, c) {
  const now = g.flow?.bought[c.b]?.[c.good] || 0, ok = now >= c.amount * .98, wait = g.day <= c.starts;
  return `<h3>${GOODS[c.good].name} for ${esc(g.world.buyers[c.b].name)}</h3>${terms(g, c)}<p class="${ok ? 'ok' : wait ? 'note' : 'warn'}">${ok ? 'You are sending enough.' : `You send ${few(now)} of ${qty(c)} a day.`} ${wait ? `Fines start after ${day(g, c.starts)}.` : ''}</p><p class="note">Ends on ${day(g, c.ends)}. ${c.misses ? `Short months in a row: ${c.misses}. They leave after 3.` : ''}</p>`;
}
function deals(g, k = null) {
  const mine = open(g).filter(c => k == null || c.b === k), new_ = offers(g).filter(c => k == null || c.b === k), full = open(g).length >= OPEN; if (k != null && !mine.length && !new_.length) return '';
  return `${mine.length || k == null ? `<h2 style="margin-top:18px">Contracts</h2>` : ''}${mine.map(c => openCard(g, c)).join('') || (k == null ? '<p class="note">None yet. A contract fixes the price of what you sell, up to an agreed amount a day. If you fall short you pay a fine.</p>' : '')}${new_.length ? `<h2 style="margin-top:18px">Offers</h2>${full ? `<p class="note">You already run ${OPEN} contracts, which is the most you can have.</p>` : ''}${new_.map(c => offerCard(g, c, full)).join('')}` : ''}`;
}
function city(g, k) {
  const b = g.world.buyers[k], c = g.cities[k], start = Math.round((c.people / c.start - 1) * 100);
  const rows = CITY_GOODS.filter(good => wants(g, b, good) >= .05).map(good => { const D = wants(g, b, good), s = supply(g, k, good, D), p = bid(g, b, good) / (g.price[good] * b.takes[good]); return [`${GOODS[good].name}<br><small>uses ${few(D)} ${GOODS[good].unit} a day, ${s < .7 ? 'very short' : s < .95 ? 'short' : s < 1.05 ? 'well supplied' : 'flooded'}${c.got[good] > .05 ? `, ${few(c.got[good])} from you` : ''}</small>`, `${big(bid(g, b, good))}<br><small>${p > 1.02 ? pct(p - 1) + ' over' : p < .98 ? pct(1 - p) + ' under' : 'as market'}</small>`]; });
  return `<p class="note">${fmt(Math.round(c.people / 100) * 100)} people, ${c.grow > .012 ? 'growing fast' : c.grow > .003 ? 'growing slowly' : 'not growing'}${start > 1 ? `, up ${start}% since you came` : ''}. ${REGIONS[b.region].name}.</p>${dl(rows)}`;
}
const loanLine = (g, n, k) => { const w = ways(g, k, unitPart(g, n, k)).find(o => o.id === 'loan'); return w && !w.no ? `<button data-do="unitLoan" data-v="${k}" data-id="${n.id}" ${w.you > g.cash ? 'disabled' : ''}><span>${UNITS[k].name}, with a bank loan</span><span>${big(w.you)}</span><small>Then ${big(w.month)} a month for five years.</small></button>` : ''; };
export default {
  tab: 'Cities',
  html(g) {
    if (!g.cities) return '<h2>Cities</h2>'; const ks = Object.keys(g.cities).map(Number).sort((a, b) => g.cities[b].people - g.cities[a].people);
    return `<h2>Cities</h2><p class="note">A city that is short of something pays more for it. Send too much and the price drops. Well supplied cities grow, and then need more.</p>${ks.map(k => { const c = g.cities[k], b = g.world.buyers[k], top = CITY_GOODS.filter(x => x !== 'oil' && wants(g, b, x) >= .5).sort((a, d) => c.local[d] - c.local[a])[0]; return `<details><summary>${esc(b.name)}, ${fmt(c.people / 1000)}k people${top && c.local[top] > 1.05 ? `, short of ${name(top)}` : ''}</summary>${city(g, k)}<div class="row"><button data-do="goto" data-v="${b.i}">Show me</button></div></details>`; }).join('')}${deals(g)}`;
  },
  buyer(g, b) { const k = g.world.buyers.indexOf(b); return `${g.cities?.[k] ? `<h3>The city</h3>${city(g, k)}` : ''}${deals(g, k)}`; },
  node(g, n) {
    if (n.key !== 'refine') return ''; const f = g.flow?.nodes['n' + n.id] || {}, m = mixOf(g, n), off = stopped(g, 'n' + n.id), oil = f.in?.oil || 0, sum = PRODUCTS.reduce((a, k) => a + m[k], 0), shown = PRODUCTS.filter(k => most(n, k) > 0);
    const where = k => { const a = []; if (f.piped?.[k] != null && f.sent?.[k]) a.push(`${few(f.sent[k])} by pipe`); if (f.trucked?.[k]) a.push(`${few(f.trucked[k].q)} by truck to ${esc(f.trucked[k].to)}, ${big(f.trucked[k].fee)} each`); if (f.spare?.[k]) a.push(`${few(f.spare[k])} with no buyer worth the drive, sold cheaply as boiler fuel`); return a.join('. '); };
    return `${off ? `<p class="warn">Shut: ${off.name.toLowerCase()}. ${off.ends - g.day} days left.</p>` : ''}${oil < 1 && !off ? '<p class="warn">No crude is arriving. Lay an oil pipe to it from a separator, a tank or a pump station.</p>' : ''}
    <h3>What to make</h3><p class="note">${pct(sum)} of each barrel is in use, and ${pct(+(1 - REFINE.lost - sum).toFixed(3))} is left as heavy oil for road tar and boilers. ${pct(REFINE.lost)} is burned to heat the still.</p>${shown.map(k => `<label for="mix${k}" style="margin-top:10px">${GOODS[k].name}: ${pct(m[k])}</label><input type="range" id="mix${k}" data-change="mix" data-k="${k}" data-id="${n.id}" min="0" max="${Math.round(most(n, k) * 100)}" value="${Math.round(m[k] * 100)}">`).join('')}<div class="row"><button data-do="bestMix" data-v="${n.id}">Set what sells best now</button></div>
    ${oil >= 1 ? `<h3>Today</h3>${dl(shown.filter(k => f.out?.[k] > .01).map(k => [`${GOODS[k].name}<br><small>${where(k)}</small>`, `${few(f.out[k])} ${GOODS[k].unit}`]))}${dl([['Heavy leftovers', `${few(f.heavy || 0)} bbl`], ['Work and heat', big(oil * cost(g, REFINE.perBbl)) + ' a day']])}` : ''}<p class="note">Takes up to ${fmt(capOf(n))} barrels a day. With its units it costs ${big(cost(g, runOf(n), n.i))} a day to run.</p>
    <h3>Units</h3><div class="cards">${Object.entries(UNITS).map(([k, u]) => n.units?.includes(k) ? `<button disabled><span>${u.name}</span><span>Built</span><small>${u.text}</small></button>` : can(g, k, u) ? `<button data-do="unit" data-v="${k}" data-id="${n.id}"><span>${u.name}</span><span>${big(unitPart(g, n, k))}</span><small>${u.text} ${unitGain(g, n, k)}</small></button>${loanLine(g, n, k)}` : `<button disabled><span>${u.name}</span><span>${arrives(g, k, u)}</span></button>`).join('')}</div><p class="note">A new unit also resets the mix to what sells best.</p><details><summary>How a refinery works</summary>${Object.values(UNITS).map(u => `<p><b>${u.name}.</b> ${u.how}</p>`).join('')}</details>`;
  },
  DO: { deal: (g, v) => accept(g, +v), noDeal: (g, v) => refuse(g, +v), mix: (g, v, d) => setMix(g, +d.id, d.k, v / 100), bestMix: (g, v) => bestMix(g, +v), unit: (g, v, d) => addUnit(g, +d.id, v), unitLoan: (g, v, d) => addUnit(g, +d.id, v, n => lendUnit(g, n, v)) },
};
