// The plain-words side of scanning and building: verdicts, the best spots, scans and buildings sorted by what they are for,
// and buttons that build a whole set of kit.
import { esc, big, pct, press, dl, fmt } from '../kit.js';
import { SURVEYS, BUILDINGS, FLUIDS, BLOCK } from '../data.js';
import { blockName, blockOf } from '../geology.js';
import { cost, can, arrives } from '../money.js';
import { canSee } from '../unlock.js';
import { surveyCost } from '../game.js';
import { whatFor, amountShort } from './explain.js';
import { verdict, bestSpots, setUp, doAll, sellTo, doLink } from '../helper.js';

export const verdictCard = (g, i) => { const v = verdict(g, i), S = v.next && SURVEYS[v.next]; return `<div class="verdict ${v.tone}"><b>${v.word}</b><p>${v.why}</p>${S ? `<div class="row"><button data-do="scanHere" data-v="${v.next}">Next: ${S.name}, ${big(surveyCost(g, v.next, i))}</button></div>` : ''}</div>`; };
export const spotList = g => { const L = bestSpots(g); return !g.surveys.some(s => s.ends <= g.day && s.key !== 'core') ? '' : L.length ? `<h3>Best spots so far</h3><div class="cards">${L.map(o => `<button data-do="goto" data-v="${o.i}"><span>Block ${blockName(blockOf(o.i))}${o.mine ? ', yours' : ''}</span><span>${pct(o.chance)}</span><small>${o.name}.${amountShort(g, o.i) ? ` Perhaps ${amountShort(g, o.i)}.` : ''} Tap to go there.</small></button>`).join('')}</div>` : '<p class="note">Nothing scanned so far looks worth drilling. Try another area.</p>'; };

const SCANS = [['1. Find a likely area', 'Cheap and wide. They only say where to look closer.', ['walk', 'grav']], ['2. Look closer', 'Echoes show the shape of the rock. This is where good odds come from.', ['s2d', 's3d']], ['Metals and hot water', 'Not for oil. A core hole proves what the others hint at.', ['mag', 'chem', 'rad', 'mt', 'core']]];
const wide = S => S.area === 'line' ? '4 by 4 km grid' : S.area === 'point' ? 'one point' : `${S.area * BLOCK / 8} by ${S.area * BLOCK / 8} km`;
export const scanCards = (g, picked, tip) => SCANS.map(([t, why, keys], n) => { const body = `<p class="note">${why}</p><div class="cards">${keys.filter(k => SURVEYS[k]).map(k => { const S = SURVEYS[k]; return !can(g, k, S) ? `<button disabled><span>${S.name}</span><span>${arrives(g, k, S)}</span></button>` : `<button data-do="scan" data-v="${k}" ${press(picked === k)}><span>${S.name}${tip === k ? ' <em>Try this</em>' : ''}</span><span>${big(cost(g, S.cost))}</span><small>${wide(S)}, ${S.days} days. ${S.shows}</small></button>`; }).join('')}</div>`; return n < 2 ? `<h3>${t}</h3>${body}` : `<details><summary>${t}</summary>${body}</details>`; }).join('');

const KINDS = [['To sell oil from a well', ['sep', 'tank', 'jack', 'esp']], ['To send it further', ['pump', 'comp']], ['To sell it for more', ['refine', 'port', 'helium']], ['Water, and tired fields', ['inject', 'flood', 'gasflood']], ['Metals and hot water', ['mine', 'lith', 'geo']], ['Clean energy', ['wind', 'seawind', 'solar', 'battery', 'ccs']], ['Work further out', ['office']]];
export const buildCards = (g, picked) => KINDS.map(([t, keys], n) => { const L = keys.filter(k => canSee(g, k)); if (!L.length) return ''; const body = `<div class="cards">${L.map(k => { const B = BUILDINGS[k]; return !can(g, k, B) ? `<button disabled><span>${B.name}</span><span>${arrives(g, k, B)}</span></button>` : `<button data-do="kind" data-v="${k}" ${press(picked === k)}><span>${B.name}</span><span>${big(cost(g, B.cost))}</span><small>${B.text}</small></button>${picked === k ? whatFor(g, k) : ''}`; }).join('')}</div>`; return n ? `<details ${L.includes(picked) ? 'open' : ''}><summary>${t}</summary>${body}</details>` : `<h3>${t}</h3>${body}`; }).join('');

const plans = new Map(), planFor = (g, w) => { const key = [g.seed, g.day / 10 | 0, g.nodes.length, g.pipes.length, w.id].join(), had = plans.get(w.id); if (had?.key === key) return had.p; const p = setUp(g, w); plans.set(w.id, { key, p }); return p; };
export const setUpCard = (g, w) => { if (g.lesson) return ''; const p = planFor(g, w); if (!p) return ''; return `<div class="verdict fair"><b>Not selling yet</b>${p.no ? `<p>${p.no}.</p>` : `<p>${esc(w.name)} is open, but its ${p.brine ? 'hot water' : p.gas ? 'gas' : 'oil'} has nowhere to go. It needs:</p>${dl(p.steps.map(s => [s.text, big(s.cost)]))}<div class="row"><button class="main" data-do="setUp" data-v="${w.id}">Build it all for ${big(p.cost)}</button></div>`}</div>`; };
// Shown on Build: every open well with nothing to carry its oil away.
export const todo = g => g.wells.filter(w => w.owner === 1 && w.state === 'flowing' && !g.pipes.some(p => p.from === 'w' + w.id)).slice(0, 2).map(w => setUpCard(g, w)).join('');
export default {
  node(g, n) { const L = sellTo(g, 'n' + n.id); return L.length ? `<h3>Sell it for more</h3>${L.map((o, k) => `<div class="verdict fair"><b>${FLUIDS[o.kind].name} to ${esc(o.name)}</b><p>${o.km.toFixed(1)} km of pipe${o.boost ? ` and a ${o.boost.toLowerCase()}` : ''}. ${o.kind === 'gas' ? `Brings in about ${big(o.day)} a day. A gas well has to wait until its pipe is there.` : 'A pipe costs less than trucks for every barrel, and carries more.'}</p><div class="row"><button data-do="linkUp" data-v="${n.id}" data-n="${k}">Build it for ${big(o.cost)}</button></div></div>`).join('')}` : ''; },
  DO: {
    setUp(g, v) { const w = g.wells.find(w => w.id === +v), no = doAll(g, setUp(g, w)); plans.clear(); return no; },
    linkUp(g, v, d) { return doLink(g, sellTo(g, 'n' + v)[+d.n]); },
  },
};
