// Big projects: what can be begun, how the one under way is going, and the choices along the road.
import { BIG, START_CASH, priceOf, open, daily, begin, now, rate, decide, stop } from '../projects.js';
import { big, dl, pct } from '../kit.js';

const yrs = d => { const n = Math.round(d / 36.5) / 10; return `${n} ${n === 1 ? 'year' : 'years'}`; };
let sure = false;
export default {
  tab: 'Big projects',
  html(g) {
    const [key, P] = now(g) || [], L = Object.entries(BIG).filter(([k]) => open(g, k) && (!g.big?.[k] || g.big[k].state === 'dead')), later = Object.values(BIG).filter(B => B.from > g.year).sort((a, b) => a.from - b.from)[0], done = Object.entries(g.big || {}).filter(([, p]) => p.state === 'open');
    return `<h2>Big projects</h2><p class="note">Each takes years, eats cash every day until it opens, and can go wrong on the way. Then it earns for as long as you own it.</p>
    ${P ? `<h3>${BIG[key].name}</h3><div class="bar" role="img" aria-label="${pct(P.done / P.need)} finished"><i style="width:${P.done / P.need * 100}%"></i></div>${dl([['Finished', pct(P.done / P.need)], ['Time left', yrs(P.need - P.done)], ['Costs each day', big(rate(g, key))], ['Spent so far', big(P.spent)], ['Would earn today', `${big(daily(g, key))} a day`]])}${P.dry ? '<p class="warn">Work has stopped. There is no money to pay the crews.</p>' : ''}<div class="row"><button data-do="goto" data-v="${P.i}">Show me</button>${sure ? `<button data-do="bigStop" data-v="${key}">Yes, lose ${big(P.spent)}</button><button data-do="bigSure">Keep building</button>` : '<button data-do="bigSure">Give up on it</button>'}</div>` : ''}
    ${done.map(([k, p]) => `<h3>${BIG[k].name}</h3>${dl([['Earns today', `${big(daily(g, k))} a day`], ['Earned so far', big(p.made || 0)], ['It cost', big(p.spent)]])}<div class="row"><button data-do="goto" data-v="${p.i}">Show me</button></div>`).join('')}
    ${L.map(([k, B]) => { const c = priceOf(g, k), v = daily(g, k), no = x => P || g.cash < c * x * START_CASH; return `<h3>${B.name}</h3><p>${B.text}</p>${dl([['Cost, if all goes well', big(c)], ['Time to build', yrs(B.days)], ['Would earn today', `${big(v)} a day`], ['Pays for itself in about', yrs(c / v)]])}<div class="row"><button class="main" data-do="bigGo" data-v="${k}" ${no(1) ? 'disabled' : ''}>Build it alone</button><button data-do="bigGo" data-v="${k}" data-half="1" ${no(.5) ? 'disabled' : ''}>Share it half and half</button></div>${P ? '<p class="note">Finish the other one first.</p>' : no(.5) ? `<p class="note">You need ${big(c * .5 * START_CASH)} in hand to begin with a partner, or ${big(c * START_CASH)} alone.</p>` : ''}`; }).join('')}
    ${later ? `<p class="note">Next: ${later.name.toLowerCase()}, from ${later.from}.</p>` : ''}`;
  },
  dialog(g) {
    const [key, P] = now(g) || []; if (!P?.ask || g.over) return ''; const A = BIG[key].asks[P.asked], c = priceOf(g, key) * A.more * (P.half ? .5 : 1);
    return `<h2>${A.title}</h2><p>${A.text}</p><div class="cards"><button data-do="bigPick" data-v="0"><span>${A.safe}</span><span>${big(c)}</span><small>${A.late ? `Adds about ${A.late} days. ` : ''}Nothing can go wrong.</small></button><button data-do="bigPick" data-v="1"><span>${A.bold}</span><span>Free</span><small>It goes wrong about ${Math.round(Math.min(.9, A.odds * (g.harsh === 'brutal' ? 1.3 : g.harsh === 'gentle' ? .6 : 1)) * 10)} times in 10, and then costs ${big(c * 2.2)} and ${Math.round(A.late * 1.5 + 60)} days.</small></button></div>`;
  },
  scene: g => Object.entries(g.big || {}).filter(([, p]) => p.state !== 'dead').map(([k, p]) => ({ i: p.i, text: p.state === 'work' ? `${BIG[k].tag}: ${pct(p.done / p.need)}` : BIG[k].tag, cls: 'spotTag' })),
  DO: { bigGo: (g, v, d) => begin(g, v, !!d.half), bigPick: decide, bigSure() { sure = !sure; return null; }, bigStop(g, v) { sure = false; return stop(g, v); } },
};
