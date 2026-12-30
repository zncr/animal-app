// The other companies, shares both ways, and what to do when one tries to buy you. See panels/index.js.
import { RIVALS, REGIONS, SHARES } from '../data.js';
import * as S from '../shares.js';
import { nameOf, firm, blocksOf } from '../rivals.js';
import { word } from '../grudges.js';
import { when } from '../story.js';
import { claims } from '../reserves.js';
import { esc, big, dl, spark, press } from '../kit.js';

let open = 0;   // the company looked at now
const part = p => `${p < 10 && p % 1 ? p.toFixed(1) : Math.round(p)}%`, mb = v => `${(v / 1e6).toFixed(1)}m bbl`;
const price = (g, who) => big(S.whole(g, who) / SHARES.count);
const why = (g, who) => { const p = S.parts(g, who); return dl([['Cash', big(p.cash)], p.debt && ['Debt', big(p.debt)], ['Oil and gas in the ground', big(p.ground)], ['Two years of income', big(p.income)], ['Land', big(p.land)], p.sites && ['Buildings', big(p.sites)], ['Investors\' mood', `times ${(who === 1 ? g.you : firm(g, who)).mood.toFixed(2)}`], ['All the shares together', big(S.whole(g, who))]].filter(Boolean), 'sum'); };
function rival(g, f) {
  const R = RIVALS[f.who - 2], n = esc(R.name); if (f.state !== 'up') return `<h3>${n}</h3><p class="note">${f.state === 'gone' ? 'You own this company now.' : 'Broke. The bank is selling its land and wells by auction.'}</p>`;
  const my = g.wells.filter(w => w.owner === f.who), b = g.book[f.who], need = 50.1 - f.yours, sizes = [1, 5, 10].filter(p => f.yours + p < 50);
  return `<h3>${n}</h3><p class="note">${R.about} Works mostly in the ${REGIONS[f.home].name.toLowerCase()}.</p>
  ${dl([['Share price', price(g, f.who)], ['You own', part(f.yours)], ['Income a year', big(f.inc * 365)], ['How it feels about you', word(f.feel || 0)], ['Working wells', my.filter(w => w.state === 'flowing').length], ['Blocks of land', blocksOf(g, f.who).length], ['Oil it says it has', mb(claims(g, f.who).oil)], ['Our own guess', mb(b.oil.prov + b.oil.prob)], f.div > 0 && f.yours > 0 && ['Paid to you last month', big(f.div * f.yours / 100)]])}
  ${f.mem?.length ? `<ul class="mem">${f.mem.map(m => `<li class="${m.by < 0 ? 'down' : 'up'}">${esc(m.why)}, ${when(g, m.day)}</li>`).join('')}</ul>${(f.feel || 0) < -25 ? '<p class="note">While it is angry it bids more than land is worth to keep it from you, and may send inspectors or spread stories.</p>' : ''}` : ''}
  <details><summary>Why the shares cost that</summary>${why(g, f.who)}<p class="note" style="margin-top:8px">The market believes what a company says about its reserves. If our own guess is far lower, the price may fall one day.</p></details>
  <h3>Buy shares</h3><div class="row">${sizes.map(p => `<button data-do="shBuy" data-v="${p}" data-who="${f.who}" ${S.buyCost(g, f.who, p) > g.cash ? 'disabled' : ''}>${p}% for ${big(S.buyCost(g, f.who, p))}</button>`).join('')}<button data-do="shBuy" data-v="${need}" data-who="${f.who}" ${S.buyCost(g, f.who, need) > g.cash ? 'disabled' : ''}>Take it over for ${big(S.buyCost(g, f.who, need))}</button></div>
  <p class="note" style="margin-top:8px">With more than half you own the company: its land, wells, office and debts. Its cash pays off the other owners. Its wells have no pipes, so they go on selling to the old buyer for ${Math.round(SHARES.cut * 100)}% of the market price until you lay a pipe.</p>
  ${f.yours > 0 ? `<h3>Sell shares</h3><div class="row">${[5, f.yours].filter((p, k, a) => p <= f.yours && a.indexOf(p) === k).map(p => `<button data-do="shSell" data-v="${p}" data-who="${f.who}">${p === f.yours ? 'All' : p + '%'} for ${big(S.sellValue(g, f.who, p))}</button>`).join('')}</div>` : ''}`;
}
const raidText = g => { const q = g.raid, n = esc(nameOf(g, q.who)), left = Math.max(0, q.ends - g.day); return q.how === 'shares' ? `${n} holds ${part(q.got)} of your shares and is buying more. Over 50% and it owns the company. That could be in about ${left} days.` : `${n} has bought ${part(q.got)} of your loan from the bank. When it holds all of it, it takes the company. That is about ${left} days away.`; };
const fight = g => g.raid.how === 'shares' ? 'Buy back shares until you hold at least half.' : `Pay off debt, or make the company worth more. You owe ${big(g.debt)}, and the company is worth ${big(S.worth(g, 1))}.`;
function offers(g) { const o = S.stakeOffer(g); return `${o.p >= 1 ? `<button data-do="raidStake">Sell it ${part(o.p)} for ${big(o.cash)} and be left alone for two years</button>` : ''}<button data-do="raidSell">Sell the whole company for ${big(S.sellOffer(g))} and retire</button>`; }
function back(g) { const y = g.you, all = 100 - y.own; return all > .01 ? `<div class="row">${[5, all].filter((p, k, a) => p <= all && a.indexOf(p) === k).map(p => `<button data-do="shBack" data-v="${p}" ${S.backCost(g, p) > g.cash ? 'disabled' : ''}>Buy back ${p === all ? 'all ' : ''}${part(p)} for ${big(S.backCost(g, p))}</button>`).join('')}</div>` : ''; }
let sure = false;
export default {
  tab: 'Companies',
  html(g) {
    const y = g.you, held = Object.entries(y.held);
    return `<h2>Companies</h2>${g.raid ? `<p class="warn">${raidText(g)}</p><p class="note">${fight(g)}</p>${g.raid.how === 'shares' ? back(g) : `<div class="row"><button data-do="repay" ${g.cash < 1 ? 'disabled' : ''}>Pay back some debt</button></div>`}<div class="row">${offers(g)}</div>` : ''}
    <div class="cards">${g.firms.map(f => `<button data-do="firm" data-v="${f.who}" ${press(open === f.who)}><span><i class="dot" style="background:${RIVALS[f.who - 2].colour}"></i>${esc(nameOf(g, f.who))}</span><span>${f.state === 'up' ? big(S.whole(g, f.who)) : f.state === 'gone' ? 'Yours' : 'Broke'}</span>${f.state === 'up' ? `<small>${price(g, f.who)} a share${f.yours ? `. You own ${part(f.yours)}` : ''}</small>` : ''}</button>`).join('')}</div>
    ${open ? rival(g, firm(g, open)) : '<p class="note" style="margin-top:8px">Tap a company to see its books and buy its shares.</p>'}
    <h3>${esc(g.name)}</h3><div class="price"><span>Your share price<small>last three years</small></span>${spark(y.hist)}<b>${price(g, 1)}</b></div>${dl([['You own', part(y.own)], y.out > 0 && ['The public owns', part(y.out)], ...held.map(([w, p]) => [`${esc(nameOf(g, +w))} owns`, part(p)])])}
    <details><summary>What your company is worth</summary>${why(g, 1)}</details>
    <h3>Sell shares to the public</h3><p class="note">Quick cash that you never have to pay back. In return, outside owners get their part of three tenths of your profit each month. If they hold more than half, a rival can buy you up. A young company gets less than the full price: ${Math.round(S.trust(g) * 100)}% today.</p>
    <div class="row">${[5, 10, 25].filter(p => y.own - p >= 20).map(p => `<button data-do="shFloat" data-v="${p}" ${g.raid ? 'disabled' : ''}>Sell ${p}% for ${big(S.floatValue(g, p))}</button>`).join('')}</div>${g.raid ? '' : back(g)}`;
  },
  dialog(g) {
    if (!g.raid?.ask || g.over) return null; const last = g.raid.ask === 'last';
    if (sure) return `<h2>Sell the company?</h2><p>You get ${big(S.sellOffer(g))} and the game ends here.</p><div class="row"><button data-do="raidNo">No, keep it</button><button class="main" data-do="raidYes">Sell and retire</button></div>`;
    return `<h2>${last ? 'Last warning' : `${esc(nameOf(g, g.raid.who))} wants your company`}</h2><p>${raidText(g)}</p><h3>How to stop it</h3><p>${fight(g)}</p><h3>Or take its offer</h3><div class="row"><button class="main" data-do="raidOk">Fight it</button>${offers(g)}</div><p class="note" style="margin-top:8px">You will find these choices under Company, then Companies.</p>`;
  },
  well(g, w) { return w.old && w.owner === 1 ? `<p class="note" style="margin-top:10px">This well came with a company you took over. Its old buyer collects the ${w.comp.fluid} and pays ${Math.round(SHARES.cut * 100)}% of the market price. Lay a pipe from it to earn the full price.</p>` : ''; },
  scene: g => (g.firms || []).filter(f => f.state === 'up').map(f => ({ i: f.i, text: `${nameOf(g, f.who).split(' ')[0]} office`, cls: 'rival' })),
  DO: {
    firm(g, v) { open = open === +v ? 0 : +v; return null; }, shBuy: (g, v, d) => S.buyShares(g, +d.who, +v), shSell: (g, v, d) => S.sellShares(g, +d.who, +v), shFloat: (g, v) => S.float(g, +v), shBack: (g, v) => S.buyBack(g, +v),
    raidOk: S.seen, raidStake: S.takeStake, raidSell(g) { sure = true; g.raid.ask ||= 'first'; return null; }, raidNo(g) { sure = false; return null; }, raidYes(g) { sure = false; return S.sellUp(g); },
  },
};
