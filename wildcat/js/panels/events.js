// Panel for events, upkeep and what is moving prices. See panels/index.js for what a panel may export.
import { EVENTS, UPKEEP, GOODS } from '../data.js';
import { movers, worldDemand, stopped } from '../money.js';
import { setUpkeep, prepare, prepCost, rush, rushCost, answer, askCost, nameOf } from '../events.js';
import { esc, big, day, dl, press, pct } from '../kit.js';

const left = (g, e) => { const d = e.ends - g.day; return d > 120 ? `${Math.round(d / 30)} months` : `${d} ${d === 1 ? 'day' : 'days'}`; };
const shut = (g, e) => `<div class="row"><button data-do="rush" data-v="${e.id}" ${e.rushed ? 'disabled' : ''}>${e.rushed ? 'Working day and night' : `Halve the wait, ${big(rushCost(g, e))}`}</button></div>`;
const says = e => e.kind === 'price' ? `${GOODS[e.good].name} price ${e.by > 0 ? 'up' : 'down'} ${pct(Math.abs(Math.exp(e.by) - 1))}` : e.kind === 'demand' ? `Cities use ${pct(Math.abs(e.by - 1))} ${e.by > 1 ? 'more' : 'less'} ${GOODS[e.good].name.toLowerCase()}` : e.kind === 'tax' ? `You pay ${pct(e.by)} of your sales` : e.kind === 'cost' ? `All work costs ${pct(Math.abs(e.by - 1))} ${e.by > 1 ? 'more' : 'less'}` : `The world wants ${e.by > 0 ? 'more' : 'less'} of most things`;
const halted = (g, id) => { const e = stopped(g, id); return e?.kind === 'build' ? `<p class="note">Still being built. Ready in ${left(g, e)}.</p>` : e ? `<p class="warn">Shut: ${e.name.toLowerCase()}. ${left(g, e)} left.</p>${shut(g, e)}` : ''; };
export default {
  tab: 'Events',
  html(g) {
    if (!g.effects) return '<h2>Events</h2>'; const warn = g.effects.filter(e => e.kind === 'warn'), off = g.effects.filter(e => e.kind === 'shut'), rest = g.effects.filter(e => !['warn', 'shut'].includes(e.kind)), moved = ['oil', 'gas'].map(k => [k, movers(g, k)]).filter(([, m]) => m.length);
    return `<h2>Events</h2>${warn.map(e => { const E = EVENTS[e.ev]; return `<h3>${e.name}</h3><p class="${e.ready ? 'ok' : 'warn'}">${e.ready ? 'You are ready for it.' : `${left(g, e)} to act.`}</p><p class="note">${E.warn.text} ${E.how}</p>${e.ready ? '' : `<div class="row"><button class="main" data-do="prepare" data-v="${e.id}">${E.prep.text}, ${big(prepCost(g, e))}</button></div>`}`; }).join('')}
    ${off.map(e => `<h3>${e.name}</h3><p class="warn">${e.ids.length === 1 ? esc(nameOf(g, e.ids[0]) || 'One site') : e.ids.length + ' sites'} shut, ${left(g, e)} left.</p>${shut(g, e)}`).join('')}
    <h3>Upkeep</h3><div class="cards">${Object.entries(UPKEEP).map(([k, u]) => `<button data-do="upkeep" data-v="${k}" ${press(g.upkeep === k)}><span>${u.name}</span><span></span><small>${u.text}</small></button>`).join('')}</div><p class="note">Your kit is ${g.wear < .2 ? 'in very good order' : g.wear < .5 ? 'in fair order' : g.wear < .72 ? 'getting worn' : 'badly worn'}. A change takes about half a year to show.</p>
    ${rest.length ? `<h3>Going on now</h3>${dl(rest.map(e => [`${e.name}<br><small>${says(e)}</small>`, left(g, e)]))}` : ''}
    <h3>What moves prices</h3><p class="note">The world burns about ${worldDemand(g).toFixed(1)} million barrels of oil a day.</p>${moved.map(([k, m]) => `<h3>${GOODS[k].name}</h3>${dl(m.map(o => [o.name, `${o.by > 0 ? '+' : '-'}${pct(Math.abs(Math.exp(o.by) - 1))}`]))}`).join('') || '<p class="note">Nothing unusual at the moment.</p>'}
    ${g.past.length ? `<h3>What has happened</h3><ul class="news">${g.past.map(p => `<li><time>${day(g, p.day)}</time><b>${EVENTS[p.ev].name}</b><span>${esc(p.text)}</span>${EVENTS[p.ev].how ? `<details><summary>How it works</summary><p>${EVENTS[p.ev].how}</p></details>` : ''}</li>`).join('')}</ul>` : ''}`;
  },
  dialog(g) {
    if (!g.ask) return null; const E = EVENTS[g.ask.ev], t = g.ask.target;
    return `<h2>${E.name}</h2><p>${t.city != null ? `This is ${esc(t.name)}. ` : ''}${E.what}</p><div class="cards">${E.ask.map((a, k) => { const c = askCost(g, a); return `<button data-do="answer" data-v="${k}" ${c && c > g.cash ? 'disabled' : ''}><span>${a.label}</span><span>${c ? big(c) : ''}</span><small>${a.text}${a.chance != null ? ` About ${Math.round(a.chance * 10)} in 10 that it goes well.` : ''}</small></button>`; }).join('')}</div><p class="note" style="margin-top:12px">You have ${big(g.cash)}.</p>`;
  },
  well: (g, w) => halted(g, 'w' + w.id), node: (g, n) => n.key === 'refine' ? halted(g, 'n' + n.id).replace(/<p class="warn">.*?<\/p>/, '') : halted(g, 'n' + n.id),
  DO: { upkeep: (g, v) => setUpkeep(g, v), prepare: (g, v) => prepare(g, +v), rush: (g, v) => rush(g, +v), answer: (g, v) => answer(g, +v) },
};
