// Laying pipes: what still needs one, then from where, to where, and one button. The working out is in join() in ../helper.js.
import { BUILDINGS, PIPES } from '../data.js';
import { X, Y, blockName, blockOf } from '../geology.js';
import { end, endName } from '../flow.js';
import { bid, room } from '../trade.js';
import { buys, join, thing, places, sellTo, setUp } from '../helper.js';
import { setUpCard, todo } from './guide.js';
import { esc, big, fmt, press } from '../kit.js';

export const label = (g, id) => id[0] === 'n' ? `${BUILDINGS[end(g, id).key].name}, ${blockName(blockOf(end(g, id).i))}` : endName(g, id);
const far = (g, a, b) => Math.hypot(X(end(g, a).i) - X(end(g, b).i), Y(end(g, a).i) - Y(end(g, b).i)), cap1 = s => s[0].toUpperCase() + s.slice(1), unit = k => k === 'gas' ? 'thousand cubic feet' : 'barrels';
const pays = (g, L) => L.to[0] === 'b' ? `Pays ${big(bid(g, end(g, L.to), L.kind))} ${L.kind === 'gas' ? 'per thousand cubic feet' : 'a barrel'}.` : end(g, L.to).key === 'refine' ? 'Turned into petrol, diesel and heating oil.' : '';
const row = (g, id, L, act) => L.no ? `<button disabled><span>${esc(label(g, id))}</span><small>${esc(L.no)}.</small></button>` : `<button data-do="${act}" data-v="${id}"><span>${esc(label(g, id))}</span><span>${big(L.cost)}</span><small>${L.km.toFixed(1)} km${L.boost ? `, with a ${L.boost.toLowerCase()}` : ''}. ${pays(g, L)}${L.swap ? ' Replaces the pipe you have.' : ''}</small></button>`;
const near = (g, me, L, n) => L.filter(id => id !== me).sort((a, b) => far(g, me, a) - far(g, me, b)).slice(0, n);
// Places worth offering: your own close by, then the nearest buyers. Working out every place on the map would be slow.
export function goals(g, from) { const T = places(g).to, yes = [], no = []; for (const [is, most] of [[id => id[0] === 'n', 5], [id => id[0] === 'b' && buys(g, id, 'oil'), 3], [id => id[0] === 'b' && !buys(g, id, 'oil'), 4]]) { let n = 0; for (const id of near(g, from, T.filter(is), 40)) { const L = join(g, from, id); if (L.no) { if (no.length < 6) no.push([id, L]); } else { yes.push([id, L]); if (++n >= most) break; } } } return [...yes, ...no]; }
const split = (g, L, act) => { const yes = L.filter(([, l]) => !l.no), no = L.filter(([, l]) => l.no); return `${yes.length ? [...new Set(yes.map(([, l]) => l.kind))].sort((a, b) => (b === 'oil') - (a === 'oil')).map(k => `<h3>${cap1(thing(k))}</h3><div class="cards">${yes.filter(([, l]) => l.kind === k).map(([id, l]) => row(g, id, l, act)).join('')}</div>`).join('') : '<p class="warn">Nothing here can be joined up yet. The reasons are below.</p>'}${no.length ? `<details ${yes.length ? '' : 'open'}><summary>Not possible, and why</summary><div class="cards">${no.map(([id, l]) => row(g, id, l, act)).join('')}</div></details>` : ''}`; };
const way = (name, ...L) => `<p class="chain"><em>${name}</em>${L.map(t => `<b>${t}</b>`).join('<i></i>')}</p>`, chain = way('Oil', 'Well', 'Separator', 'Tank', 'Refinery or rail yard') + way('Gas', 'Separator', 'City or gas main') + way('Fuel', 'Your refinery', 'City'), again = '<button data-do="pipeOff">Start again</button>';
const offers = g => g.nodes.flatMap(n => sellTo(g, 'n' + n.id).slice(0, 2).map((o, k) => ({ n, o, k }))).sort((a, b) => a.o.back - b.o.back).slice(0, 3);
// by: what the panel for doing it by hand looks like, drawn by ui.js
export function pipePage(g, ui, by, list) {
  const a = ui.from, b = ui.to;
  if (!a && !b) {
    const from = places(g).from, P = todo(g), O = g.lesson ? [] : offers(g); return `<h2>Pipes</h2>${chain}${P}${O.length ? `<h3>Worth building</h3>${O.map(({ n, o, k }) => `<div class="verdict fair"><b>${cap1(thing(o.kind))} to ${esc(o.name)}</b><p>From the ${BUILDINGS[n.key].name.toLowerCase()} in ${blockName(blockOf(n.i))}, ${o.km.toFixed(1)} km${o.boost ? ` with a ${o.boost.toLowerCase()}` : ''}. ${o.kind === 'gas' ? `Brings in about ${big(o.day)} a day. Now it is burned.` : `Saves about ${big(o.gain)} a day on trucks.`}</p><div class="row"><button data-do="linkUp" data-v="${n.id}" data-n="${k}">Build it for ${big(o.cost)}</button></div></div>`).join('')}` : ''}
    <h3>Join any two places</h3>${from.length ? `<p class="note">Where does it start? Pick here or tap it on the map. Size and pumps are worked out for you.</p><div class="cards">${from.slice(0, 12).map(id => `<button data-do="pipeFrom" data-v="${id}"><span>${esc(label(g, id))}</span></button>`).join('')}</div>` : '<p class="note">You need a working well first. Then its oil can be piped to a separator, a tank and a buyer.</p>'}${list}`;
  }
  if (!b) return `<h2>Pipe from ${esc(label(g, a))}</h2><p class="note">Where should it go? Pick here or tap a place on the map.</p>${split(g, goals(g, a), 'pipeInto')}<div class="row">${again}</div>`;
  if (!a) { const L = places(g).from.filter(id => id !== b).sort((p, q) => far(g, b, p) - far(g, b, q)).slice(0, 8).map(id => [id, join(g, id, b)]), seen = new Set(), only = L.filter(([, l]) => { const k = l.no ? '' : l.id + l.kind; return !k || !seen.has(k) && seen.add(k); }); return `<h2>Pipe to ${esc(label(g, b))}</h2>${L.length ? `<p class="note">Where should it come from? Pick here or tap the map.</p>${split(g, only, 'pipeOut')}` : '<p class="note">You have nothing to send yet. Open a well first.</p>'}<div class="row">${again}</div>`; }
  const L = join(g, a, b, ui.only), w = a[0] === 'w' && end(g, a), title = `<h2>${esc(label(g, a))} to ${esc(label(g, b))}</h2>`;
  if (L.no) return `${title}<p class="warn">${esc(L.no)}.</p>${L.sep && setUp(g, w) ? setUpCard(g, w) : ''}<div class="row">${again}</div>${by}`;
  const all = join(g, a, b).all || [], B = b[0] === 'b' && end(g, b), most = B ? room(g, B, L.kind) : Infinity;
  return `${title}${all.length > 1 ? `<h3>What to send</h3><div class="choice">${all.map(k => `<button data-do="only" data-v="${k}" ${press(L.kind === k)}>${cap1(thing(k))}</button>`).join('')}</div>` : ''}<div class="verdict good"><b>${cap1(thing(L.kind))}, ${L.km.toFixed(1)} km</b><p>${PIPES[L.size].name} pipe${L.boost ? ` and a ${L.boost.toLowerCase()} to push it` : ''}. It can carry ${fmt(Math.min(L.cap, 1e6))} ${unit(L.kind)} a day${L.now > 1 ? `, and you have ${fmt(L.now)} now` : ''}. ${pays(g, L)}</p>${L.now > most ? `<p>But ${esc(B.name)} buys no more than ${fmt(most)} a day.</p>` : ''}${L.moved ? `<p>It starts at the ${endName(g, L.id).toLowerCase()}, because that is where the ${thing(L.kind)} is.</p>` : ''}${L.swap ? `<p>Each place can send ${thing(L.kind)} one way only, so this replaces the pipe to the ${esc(endName(g, L.swap.to))}.</p>` : ''}<div class="row"><button class="main" data-do="joinUp">${L.swap ? 'Switch it over' : 'Build it'} for ${big(L.cost)}</button>${again}</div></div>${by}`;
}
export default {
  buyer(g, b) { const id = 'b' + g.world.buyers.indexOf(b); return ['oil', 'gas', 'petrol', 'diesel', 'heating'].some(k => buys(g, id, k)) ? `<div class="row"><button data-do="pipeInto" data-v="${id}">Bring a pipe here</button></div>` : ''; },
  node: (g, n) => (BUILDINGS[n.key].takes || []).length ? `<div class="row"><button data-do="pipeInto" data-v="n${n.id}">Bring a pipe here</button></div>` : '',
};
