// Choosing how to pay for something big, and living with whoever helped. See ../backing.js.
import { BUILDINGS, RIVALS } from '../data.js';
import { ways, BACK, room, owed, payOff, buyOut, outPrice, mateName } from '../backing.js';
import { big, dl, press, pct } from '../kit.js';

const TEXT = {
  own: () => 'All your own cash. No payments, and all the profit is yours.',
  loan: w => `The bank pays ${pct(BACK.loan)}. You pay back ${big(w.month)} a month for ${BACK.years} years, starting a month after it opens. Interest is ${pct(BACK.rate)} a year. The profit is all yours, but miss three payments in a row and the bank takes the building.`,
  half: w => `${w.who ? RIVALS[w.who - 2].name : 'Another company'} pays half of it, and half the running costs. It takes half the profit for as long as it stays. You can buy it out later.`,
  fund: w => `They pay ${pct(BACK.fund)} and take ${pct(BACK.cut)} of the profit until they have had ${big(w.goal)} back. Then it is all yours. If it earns nothing they lose their money, and will not trust you again for years.`,
};
export const pick = (g, key, c, way) => { const W = ways(g, key, c), had = W.find(o => o.id === way); return had && !had.no ? had : W[0]; };
export function fundCard(g, key, c, way) {
  const W = ways(g, key, c); if (W.length < 2) return ''; const now = pick(g, key, c, way);
  return `<h3>How to pay</h3><div class="cards">${W.map(w => `<button data-do="fund" data-v="${w.id}" ${press(now.id === w.id)} ${w.no ? 'disabled' : ''}><span>${w.name}</span><span>You pay ${big(w.you)}</span><small>${w.no ? `${w.no}.` : TEXT[w.id](w)}</small></button>`).join('')}</div>`;
}
const loanRows = l => [['Still to pay back', big(l.left)], ['Each month', big(Math.min(l.month, l.left * (1 + l.rate / 12)))], l.missed > 0 && ['Payments missed', `${l.missed} of 3`]];
const mateRows = m => [['Paid towards it', big(m.put)], [m.got < 0 ? 'They have covered losses of' : 'Paid out to them so far', big(Math.abs(m.got))], [m.avg < 0 ? 'Losing lately' : 'Made lately', `${big(Math.abs(m.avg))} a day`], m.goal && ['They leave after', big(m.goal)]];
export default {
  node(g, n) {
    const l = n.loan, m = n.mate; return `${l ? `<h3>Bank loan</h3>${dl(loanRows(l))}<div class="row"><button data-do="loanOff" data-v="${n.id}" ${l.left > g.cash ? 'disabled' : ''}>Pay it all off</button></div>` : ''}${m ? `<h3>${mateName(m)}</h3><p class="note">${m.kind === 'half' ? 'Owns half of this. Costs and profit are split evenly.' : `Takes ${pct(m.part)} of the profit until ${big(m.goal)} has been paid.`}${n.key === 'refine' ? ' Profit is what the fuel sells for, less crude at today\'s price and the running costs.' : n.key === 'port' ? ` Profit is counted as ${pct(BACK.toll)} of the value of what you ship, less the running costs.` : ''}</p>${dl(mateRows(m))}<div class="row"><button data-do="mateOut" data-v="${n.id}" ${outPrice(m) > g.cash ? 'disabled' : ''}>${m.kind === 'half' ? 'Buy them out' : 'Pay them off'} for ${big(outPrice(m))}</button></div>` : ''}`;
  },
  DO: { loanOff: (g, v) => payOff(g, v), mateOut: (g, v) => buyOut(g, v) },
};
// For the money page.
export const backers = g => { const L = g.nodes.filter(n => n.loan || n.mate); return `<h3>Loans and partners on buildings</h3>${dl([['Bank would lend for big buildings', big(room(g))], owed(g) > 0 && ['Owed on buildings', big(owed(g))]])}${L.length ? `<div class="cards">${L.map(n => `<button data-do="goto" data-v="${n.i}"><span>${BUILDINGS[n.key].name}</span><span>${n.loan ? `${big(n.loan.left)} owed` : n.mate.kind === 'half' ? '50/50' : 'Investors'}</span><small>${n.loan ? `Bank loan, ${big(n.loan.month)} a month.` : ''} ${n.mate ? `${mateName(n.mate)}: ${n.mate.got < 0 ? 'covered losses of' : 'paid'} ${big(Math.abs(n.mate.got))} so far${n.mate.goal ? ` of ${big(n.mate.goal)}` : ''}.` : ''}</small></button>`).join('')}</div>` : '<p class="note">None yet. When you build something that costs over about $2m, such as a refinery, port or mine, you can pay with a bank loan, go halves with another company, or bring in investors.</p>'}`; };
