// Research: tools brought forward in early years, small lasting gains later. See panels/index.js.
import * as R from '../research.js';
import { lv } from '../money.js';
import { big, dl, day, pct } from '../kit.js';
import { toolText } from './explain.js';

const time = d => d < 60 ? `${Math.round(d)} days` : `${Math.round(d / 30.4)} months`;
export default {
  tab: 'Research',
  html(g) {
    const n = g.research.now, L = lv(g), a = R.ahead(g), near = a.filter(o => o.open), later = a.filter(o => !o.open), card = (id, name, text) => { const q = R.price(g, id); return `<button data-do="resGo" data-v="${id}" ${n ? 'disabled' : ''}><span>${name}</span><span>${big(q.money * L)}</span><small>${text} Takes ${time(q.days)}, ${big(q.perDay * L)} a day.</small></button>`; };
    return `<h2>Research</h2><p class="note">${a.length ? 'Pay your own engineers to have a tool up to ten years before everyone else. The earlier it is, the more it costs.' : 'Every tool is already here. Research now makes your own work a little better, for good.'} One project at a time.</p>
    ${n ? `<h3>${n.name}</h3><div class="bar" role="img" aria-label="${pct(1 - n.left / n.days)} done"><b style="width:${pct(1 - n.left / n.days)}"></b></div>${dl([['Done', pct(1 - n.left / n.days)], ['Still to go', time(n.left)], ['Cost a day', big(n.perDay * L)], ['Spent so far', big(n.spent)]])}${n.paused ? '<p class="warn">Paused. It costs nothing until you go on.</p>' : ''}<div class="row"><button data-do="resPause">${n.paused ? 'Go on' : 'Pause'}</button><button data-do="resStop">Give it up</button></div>` : ''}
    ${near.length ? `<h3>Can be brought forward</h3><div class="cards">${near.map(o => card(o.id, o.name, `${toolText(o.id)} Arrives in ${o.from} by itself.`)).join('')}</div>` : a.length ? '<p class="note" style="margin-top:12px">Nothing new is close enough to work on yet.</p>' : ''}
    ${a.length ? '' : `<h3>Improvements</h3><div class="cards">${R.perks(g).map(p => p.lvl >= p.max ? `<button disabled><span>${p.name}</span><span>Finished</span><small>${p.text}</small></button>` : card(p.id, `${p.name}, level ${p.lvl + 1} of ${p.max}`, p.text)).join('')}</div>`}
    ${later.length ? `<details><summary>Too far ahead for now</summary>${dl(later.map(o => [o.name, o.from]))}</details>` : ''}
    ${g.research.done.length ? `<h3>Finished</h3>${dl(g.research.done.slice().reverse().map(o => [o.name, day(g, o.day)]))}` : ''}`;
  },
  DO: { resGo: R.begin, resPause: R.pause, resStop: R.stop },
};
