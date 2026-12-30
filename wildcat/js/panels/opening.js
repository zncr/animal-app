// Rumours: the tags on the map, what people say, who else is looking, and the man with the old map.
import { RIVALS } from '../data.js';
import { blockOf, blockName, X, Y } from '../geology.js';
import { early, tale, checked, visited, verdictOf, crewsAt, beenAt, live, OPENS, buyMap, sendAway } from '../opening.js';
import { surveyCost } from '../game.js';
import { can } from '../money.js';
import { SURVEYS } from '../data.js';
import { bestIn } from './auctions.js';
import { esc, big, pct } from '../kit.js';

const firm = who => RIVALS[who - 2].name, names = L => L.map(o => firm(o.who)).join(' and ');
const others = (g, t) => { const now = crewsAt(g, t), was = beenAt(g, t); return `${now.length ? `<p><b>${names(now)}</b> ${now.length > 1 ? 'have crews' : 'has a crew'} here now.</p>` : ''}${was.length ? `<p>${names(was)} ${was.length > 1 ? 'have' : 'has'} looked here. If they bid high, they may have liked it, or they may be bluffing.</p>` : ''}`; };
const odds = (g, t) => { const o = checked(g, t) && bestIn(g, blockOf(t.i)); return o?.by ? pct(o.chance) : ''; };
export const rumours = g => { const L = (g.tips || []).filter(t => live(g, t)); return L.length ? `<h3>Rumours</h3><div class="cards">${L.map(t => `<button data-do="goto" data-v="${t.i}"><span>${t.n}. Block ${blockName(blockOf(t.i))}</span><span>${visited(g, t) && !t.real ? 'False' : odds(g, t) || 'Not checked'}</span><small>${tale(t)}${crewsAt(g, t).length ? ` ${names(crewsAt(g, t))} ${crewsAt(g, t).length > 1 ? 'are' : 'is'} looking there now.` : ''}</small></button>`).join('')}</div>` : ''; };
export default {
  spot(g, i) {
    const t = g.tips?.find(t => live(g, t) && blockOf(t.i) === blockOf(i)); if (!t) return ''; const crew = g.surveys.some(s => s.ends > g.day);
    const keys = ['walk', 's2d'].filter(k => can(g, k, SURVEYS[k]) && !g.surveys.some(s => s.key === k && Math.hypot(X(s.i) - X(t.i), Y(s.i) - Y(t.i)) < 9));
    return `<div class="verdict fair"><b>Rumour ${t.n}</b><p>${tale(t)}</p>${verdictOf(g, t) ? `<p><b>${verdictOf(g, t)}</b></p>` : ''}${others(g, t)}${early(g) ? `<p>This block goes up for bidding on 1 March, in ${OPENS - g.day} days.</p>` : ''}${crew && early(g) ? '<p>Your scan crew is out. You only have one until the bidding.</p>' : keys.length ? `<div class="row">${keys.map(k => `<button data-do="tipScan" data-v="${t.id}" data-k="${k}">${k === 'walk' ? 'Send a geologist' : '2D seismic'}, ${big(surveyCost(g, k, t.i))}, ${SURVEYS[k].days} days</button>`).join('')}</div>` : ''}</div>`;
  },
  scene: g => (g.tips || []).filter(t => live(g, t)).flatMap(t => [{ i: t.i, text: `Rumour ${t.n}${visited(g, t) && !t.real ? ': false' : odds(g, t) ? `: ${odds(g, t)}` : ''}`, cls: 'tipTag' }, ...crewsAt(g, t).map((o, k) => ({ i: Math.max(0, t.i - (k + 2) * 192 * (t.i > 192 * 8 ? 1 : -1)), text: `${firm(o.who).split(' ')[0]} crew`, cls: 'crewTag' }))]),
  dialog: g => g.seller && !g.over ? `<h2>A man with an old map</h2><p>He says his father drilled for a company that went broke, and that the cross on the map is where they struck ${g.seller.fluid} and told nobody. He wants ${big(g.seller.price)}.</p><p class="note">Some of these maps are real. Some were drawn last week.</p><div class="row"><button class="main" data-do="mapBuy" ${g.seller.price > g.cash ? 'disabled' : ''}>Buy it for ${big(g.seller.price)}</button><button data-do="mapNo">Send him away</button></div>` : null,
  DO: { mapBuy: buyMap, mapNo: sendAway },
};
