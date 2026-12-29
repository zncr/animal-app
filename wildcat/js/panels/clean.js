// The Clean energy page: the carbon bill, what your farms make, and how good a spot is for wind and sun.
import { big, pct, dl, fmt } from '../kit.js';
import { BUILDINGS } from '../data.js';
import { carbonPrice, windAt, sunAt, burySpace } from '../clean.js';

const word = (v, a, b) => v > b ? 'Very good' : v > a ? 'Good' : v > a * .75 ? 'Fair' : 'Poor';
const places = g => dl([['Farms', g.nodes.filter(n => ['wind', 'seawind', 'solar'].includes(n.key)).length], ['Power made today', `${fmt(g.clean.made)} MWh`], ['Power sold today', `${fmt(g.clean.sold)} MWh`], ['Sold in all', `${fmt(g.clean.total)} MWh`]]);
export default {
  tab: 'Clean energy',
  html(g) {
    const C = g.clean; if (!C) return ''; const p = carbonPrice(g), then = carbonPrice({ year: Math.max(2005, g.year + 10) });
    return `<h2>Clean energy</h2><p>Wind and sun never run dry. They cost a lot at the start, then earn steadily for as long as you keep them.</p>${g.year < 1985 ? '<p class="note">Wind farms arrive in 1985, solar in 1995 and batteries in 2012.</p>' : ''}${places(g)}
    <h3>Carbon</h3>${p ? dl([['Price', `${big(p)} a tonne`], ['Likely price in 10 years', big(then)], ['You give off', `${fmt(C.sent)} tonnes a day`], ['Taken off for clean power', `${fmt(Math.min(C.sent, C.saved))} tonnes`], ['Charge', `${big(C.owed)} a day`]], 'sum') : '<p>Nobody charges for carbon dioxide yet.</p>'}
    <p class="note">Most of yours comes from burning gas at separators, so a pipe for the gas saves money twice. Fill an emptied field with carbon dioxide and you are paid for each tonne.</p>
    <h3>Where to build</h3><p>Tap any spot with Look to see its wind and sun. Hills, the coast and the sea are windy. The desert has the most sun. Every kilometre to the nearest city loses a little power.</p>`;
  },
  spot(g, i) { if (g.year < 1980) return ''; const w = g.world, a = windAt(w, i), b = sunAt(w, i), sea = w.height[i] < 0; return `<h3>Clean energy here</h3>${dl([['Wind', `${word(a, .32, .4)}, ${pct(a)}`], !sea && ['Sun', `${word(b, .2, .26)}, ${pct(b)}`]])}<p class="note">The share of its full power a farm here makes over a year.</p>`; },
  node(g, n) {
    const f = g.flow?.nodes['n' + n.id]; if (n.key === 'ccs') return dl([['Put away', `${fmt(f?.buried || 0)} tonnes a day`], ['Room left', `${fmt(burySpace(g, n))} tonnes`], ['Paid', `${big(f?.sum || 0)} a day`]]) + (carbonPrice(g) ? '' : '<p class="warn">Nobody pays for this until carbon has a price, in 2005.</p>');
    if (n.key === 'battery') return `<p>Holds up to ${fmt(BUILDINGS.battery.keep)} MWh a day for the evening, when it sells for 35% more.</p>`; if (!['wind', 'seawind', 'solar'].includes(n.key)) return '';
    return dl([['Full power', `${BUILDINGS[n.key].mw} MW`], ['Over a year', pct(n.key === 'solar' ? sunAt(g.world, n.i) : windAt(g.world, n.i))], f && ['Made today', `${fmt(f.made)} MWh`], f?.to && ['Sold to', f.to], f && ['Paid today', big(f.sum)]]) + (f?.spare > f?.made * .1 ? '<p class="warn">The cities cannot use all of it.</p>' : '');
  },
};
