// Locked prices, the yearly newspaper, and wells that have run dry.
import { esc, big, dl, press, day, fmt } from '../kit.js';
import { GOODS } from '../data.js';
import { LOCKABLE, TERMS, usual, spare, strike, lock } from '../hedges.js';
import { DEAD, leakCost } from '../oldwells.js';

const me = { good: 'oil', share: .5, term: 12 };
const front = (g, I) => `<article class="paper"><header><h2>The Basin Herald</h2><p>${I.year} in review</p></header><h3>${esc(I.lead.title)}</h3><p>${esc(I.lead.text)}</p>${I.side.length ? `<ul>${I.side.map(n => `<li><b>${esc(n.title)}</b>${esc(n.text)}</li>`).join('')}</ul>` : ''}
  <h3>${esc(g.name)} in ${I.year}</h3>${dl([[I.made >= 0 ? 'Better off by' : 'Worse off by', big(Math.abs(I.made))], ['Oil price', `${big(I.oil[0])} to ${big(I.oil[1])}`], ['Oil sold', `${fmt(I.barrels)} barrels`], I.gas > 1 && ['Gas sold', `${fmt(I.gas)} thousand cubic feet`], ['New wells', fmt(I.wells)], I.best && ['Best well', `${esc(I.best.name)}, ${fmt(I.best.q)} barrels a day`]])}</article>`;
export default {
  tab: 'Locked prices',
  html(g) {
    if (!g.hedges) return ''; const u = usual(g, me.good), G0 = GOODS[me.good], q = Math.min(spare(g, me.good), u * me.share), at = strike(g, me.good, me.term);
    return `<h2>Locked prices</h2><p>Agree a price now for what you sell later. If the market falls, the bank pays you the difference. If it rises, you pay the bank.</p>
    ${g.year < 1930 ? '<p class="warn">No bank offers this before 1930.</p>' : `<div class="choice">${LOCKABLE.map(k => `<button data-do="lockGood" data-v="${k}" ${press(k === me.good)}>${GOODS[k].name}</button>`).join('')}</div>
    <h3>How much of your output</h3><div class="choice">${[.25, .5, .8].map(v => `<button data-do="lockShare" data-v="${v}" ${press(v === me.share)}>${v * 100}%</button>`).join('')}</div>
    <h3>For how long</h3><div class="choice">${TERMS.map(v => `<button data-do="lockTerm" data-v="${v}" ${press(v === me.term)}>${v} months</button>`).join('')}</div>
    ${dl([['You usually sell', `${fmt(u)} ${G0.unit} a day`], ['This would lock in', `${fmt(q)} ${G0.unit} a day`], ['Price today', big(g.price[me.good])], ['Locked price', big(at)]], 'sum')}
    <div class="row"><button class="main" data-do="lockNow" ${q < 1 ? 'disabled' : ''}>Lock it in</button></div>${u ? '' : '<p class="note">Sell for at least 20 days first, so the bank can see what you produce.</p>'}<p class="note">If your wells slow down you still owe the difference on the full amount, so leave some room.</p>`}
    ${g.hedges.length ? `<h3>Running now</h3>${g.hedges.map(h => dl([[`${GOODS[h.good].name}, ${fmt(h.q)} ${GOODS[h.good].unit} a day`, big(h.at)], ['Until', day(g, h.ends)], [h.sum >= 0 ? 'Earned so far' : 'Cost so far', big(Math.abs(h.sum))]])).join('')}` : ''}
    <h3>Newspaper</h3><p>A front page about the year, every New Year.</p><div class="choice"><button data-do="paperOn" data-v="1" ${press(!g.paper.off)}>Deliver it</button><button data-do="paperOn" data-v="" ${press(g.paper.off)}>Stop it</button></div>${g.paper.issue ? '<div class="row"><button data-do="paperShow">Read the last one</button></div>' : ''}`;
  },
  dialog: g => g.paper?.show && g.paper.issue ? `${front(g, g.paper.issue)}<div class="row"><button class="main" data-do="paperRead">Carry on</button></div>` : null,
  well: (g, w) => w.owner === 1 && w.idle >= DEAD && w.state !== 'plugged' ? `<p class="warn">Idle for ${fmt(w.idle)} days. Old open wells leak in the end, and each leak costs about ${big(leakCost(g))} to clean up. Plugging it stops that for good.</p>` : '',
  DO: { lockGood(g, v) { me.good = v; }, lockShare(g, v) { me.share = +v; }, lockTerm(g, v) { me.term = +v; }, lockNow: g => lock(g, me.good, me.share, me.term), paperOn(g, v) { g.paper.off = !v; }, paperShow(g) { g.paper.show = true; }, paperRead(g) { g.paper.show = false; } },
};
