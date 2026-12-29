// The Influence page: asking the government for favours, and tricks that can end in court.
import { big, pct, press, dl, day } from '../kit.js';
import { MOVES, price, risk, make, has } from '../influence.js';
import { nameOf } from '../rivals.js';

const me = { who: 2 };
const card = (g, k, M) => `<button data-do="influence" data-v="${k}" ${price(g, k) > g.cash || has(g, k) ? 'disabled' : ''}><span>${M.name}</span><span>${has(g, k) ? 'Agreed' : big(price(g, k))}</span><small>${M.text} ${M.kind === 'lobby' ? `Works about ${Math.round(M.odds * 10)} times in 10.` : `${pct(risk(g, k))} chance of being caught.`}</small></button>`;
export default {
  tab: 'Influence',
  html(g) {
    if (!g.sly || !g.firms) return ''; const all = Object.entries(MOVES).filter(([, M]) => g.year >= (M.from || 0)), on = all.filter(([k]) => has(g, k)), up = g.firms.filter(f => f.state === 'up'); if (!up.some(f => f.who === me.who)) me.who = up[0]?.who;
    return `<h2>Influence</h2><h3>Lobbying</h3><p class="note">Legal, and never certain.</p><div class="cards">${all.filter(([, M]) => M.kind === 'lobby').map(([k, M]) => card(g, k, M)).join('')}</div>${on.length ? dl(on.map(([k, M]) => [M.name, `until ${day(g, g.favours[k])}`])) : ''}
    <h3>Dirty tricks</h3><p class="note">Against the law. If you are caught you pay a fine, cities trust you less and your shares drop. Each time makes the next one riskier.</p>${up.length ? `<div class="choice">${up.map(f => `<button data-do="slyWho" data-v="${f.who}" ${press(f.who === me.who)}>${nameOf(g, f.who).split(' ')[0]}</button>`).join('')}</div><div class="cards" style="margin-top:8px">${all.filter(([, M]) => M.kind === 'dirty').map(([k, M]) => card(g, k, M)).join('')}</div>` : '<p>There is nobody left to trick.</p>'}${g.sly.caught ? `<p class="warn">Caught so far: ${g.sly.caught}.</p>` : ''}`;
  },
  DO: { influence: (g, v) => make(g, v, me.who), slyWho(g, v) { me.who = +v; } },
};
