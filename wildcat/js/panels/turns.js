// The question before a shock, and the news when it strikes.
import { TURNS, PLANS, choose, seen } from '../turns.js';
import { big } from '../kit.js';

const HOW = { cover: 'You insured your price, so most of what you lose on each barrel is paid back.', bet: 'You had filled tanks with oil.', save: 'You had already cut back, so work costs less.', wait: 'You met it as you were.' };
export default {
  dialog(g) {
    const T = g.turn; if (!T || g.over) return ''; const E = TURNS[T.key];
    if (T.ask) return `<h2>Something is coming</h2><p>${E.sign}</p><p class="note">If it comes true, oil will ${E.price.oil > 0 ? 'jump' : 'fall'}. Signs like this are right about three times in four. What will you do?</p><div class="cards">${Object.entries(PLANS).map(([k, P]) => { const c = P.cost(g); return `<button data-do="turnPlan" data-v="${k}" ${c > g.cash ? 'disabled' : ''}><span>${P.name}</span><span>${c ? big(c) : 'Free'}</span><small>${P.text}</small></button>`; }).join('')}</div>`;
    if (T.show) return `<h2>${E.name}</h2><p>${E.what}</p><p class="note">${E.why}</p><p>${HOW[T.choice] || HOW.wait}${T.choice === 'bet' ? T.won > 0 ? ` You sold it for ${big(T.won)} more than you paid.` : ` You lost ${big(-T.won)} on it.` : ''}</p><p>It should last about ${Math.max(1, Math.round((T.ends - g.day) / 365 * 2) / 2)} ${T.ends - g.day > 450 ? 'years' : 'year'}.${E.price.oil < 0 ? ' This is a bad time to borrow, and a good time to buy land.' : ' This is a good time to sell, and to pay off debt.'}</p><div class="row"><button class="main" data-do="turnSeen">Carry on</button></div>`;
    return '';
  },
  DO: { turnPlan: choose, turnSeen: seen },
};
