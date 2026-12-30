// The page that says why your money changed last month: three reasons, everything else in one line, and one thing to fix.
import { advice } from '../reasons.js';
import { date } from '../money.js';
import { big, dl } from '../kit.js';

const signed = v => `${v >= 0 ? '+' : ''}${big(v)}`, MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = (g, d) => MON[date({ ...g, day: d - 1 }).getUTCMonth()];
export const change = g => g.why?.last ? g.why.last.to - g.why.last.from : null;
export default {
  tab: 'Last month',
  html(g) {
    const L = g.why?.last; if (!L) return '<h2>Last month</h2><p class="note">Your first month is not over yet. On the first of each month this page says why your money changed.</p>';
    const by = L.to - L.from, most = Math.max(...L.top.map(o => Math.abs(o.by)), 1), A = advice(g), row = o => `<li class="${o.by < 0 ? 'down' : 'up'}"><span>${o.text}</span><b>${signed(o.by)}</b><i><b style="width:${Math.max(3, Math.abs(o.by) / most * 100)}%"></b></i></li>`;
    return `<h2>${monthOf(g, L.day)}</h2><p class="verdictLine ${by < 0 ? 'down' : 'up'}">Your cash went ${by < 0 ? 'down' : 'up'} by <b>${big(Math.abs(by))}</b>, from ${big(L.from)} to ${big(L.to)}.</p>
    ${L.first ? '' : `<p class="note">A month like the one before would have ${L.usual < 0 ? 'cost' : 'brought in'} ${big(Math.abs(L.usual))}. This is what was different.</p>`}
    <h3>${L.top.length > 1 ? 'The biggest reasons' : 'The reason'}</h3><ol class="why">${L.top.map(row).join('')}</ol>
    ${L.more.length ? `<details><summary>Everything else, ${signed(L.rest)}</summary>${dl(L.more.map(o => [o.text, signed(o.by)]))}</details>` : ''}
    <h3>One thing to fix</h3><p>${A.text}</p>${A.i != null ? `<div class="row"><button class="main" data-do="goto" data-v="${A.i}">Show me</button></div>` : A.page ? `<div class="row"><button class="main" data-do="tab" data-v="${A.page}">${A.label}</button></div>` : ''}`;
  },
};
