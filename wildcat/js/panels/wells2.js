// Emergencies, partners and revived fields.
import { esc, big, pct, dl, fmt } from '../kit.js';
import { RIVALS, BUILDINGS } from '../data.js';
import { STEPS, acts, act, price, odds } from '../blowout.js';
import { buyOut, end, buyIn, DEAL } from '../partners.js';
import { prospect } from '../survey.js';
import { nameOf } from '../rivals.js';
import { blockName, blockOf } from '../geology.js';
import { fieldAt } from '../revive.js';

const good = p => p >= 1 ? 'Certain to work' : p < .15 ? 'Works about once in 10' : `Works about ${Math.round(p * 10)} times in 10`;
export default {
  dialog(g) {
    if (g.blow) {
      const B = g.blow, S = STEPS[B.step], w = g.wells.find(w => w.id === B.w), last = B.said.at(-1);
      return `<h2>${S.title}</h2><p class="note">${esc(w.name)}, choice ${B.step + 1} of 3</p>${last ? `<p class="warn">${last.name}: it did not hold.</p>` : ''}<p>${S.now}</p><div class="cards">${acts(g).map(a => `<button data-do="blowAct" data-v="${a.key}"><span>${a.name}</span><span>${big(price(g, a))}</span><small>${a.text} ${good(odds(g, a))}. Takes ${a.days} ${a.days === 1 ? 'day' : 'days'}.</small></button>`).join('')}</div>${B.safe ? '<p class="note">The crew is safely away.</p>' : ''}`;
    }
    if (g.blew) return `<h2>${esc(g.blew.name)} is under control</h2><p>${esc(g.blew.text)}</p>${g.blew.said.map(s => `<h3>${s.name}: ${s.won ? 'it worked' : 'it failed'}</h3><p>${s.how}</p>`).join('')}<div class="row"><button class="main" data-do="blowDone">Carry on</button></div>`;
    if (g.deal) { const D = g.deal, top = prospect(g, D.i).filter(o => !o.tight).sort((a, b) => b.chance - a.chance)[0]; return `<h2>A share in a rival's well</h2><p>${nameOf(g, D.who)} is drilling in block ${blockName(blockOf(D.i))} and offers you ${pct(DEAL.part)} of the well.</p>${dl([['You pay now', big(D.price)], ['You get', `${pct(DEAL.part)} of what it earns`], ['Best odds you can see there', pct(top.chance)]])}<p class="note">If the hole is dry the money is gone. They may know more than you, or they may just be short of cash.</p><div class="row"><button class="main" data-do="dealTake" ${D.price > g.cash ? 'disabled' : ''}>Buy in</button><button data-do="dealLeave">No thanks</button></div>`; }
    return null;
  },
  well(g, w) { const s = g.stakes?.find(s => s.w === w.id); if (s) return `<h3>Your share</h3>${dl([['You hold', pct(s.part)], ['You paid', big(s.paid)], ['Received so far', big(s.got)]])}`; return w.owner === 1 && w.partner ? `<h3>Partner</h3>${dl([['Who', RIVALS[w.partner.who - 2].name], ['Their share', pct(w.partner.part)], ['They paid', big(w.partner.paid)], ['They have received', big(w.partner.got)]])}${w.state === 'flowing' ? `<div class="row"><button data-do="partnerEnd" data-v="${w.id}">Buy them out, ${big(buyOut(g, w))}</button></div>` : ''}` : ''; },
  spot(g, i) { return fieldAt(g, i) != null && g.year >= BUILDINGS.flood.from ? '<p class="note">This spot is above one of your oil fields, so you can build a water flood here to push out more of its oil.</p>' : ''; },
  node(g, n) { if (!BUILDINGS[n.key].lifts) return ''; const f = g.flow?.nodes['n' + n.id]; return `${dl([['Extra oil so far', `${pct(f?.extra || 0)} more than the field would give`], ['Limit with what you have built', `${pct(f?.top || 0)} more`], f?.paid && ['Paid for stored carbon', `${big(f.paid)} a day`]])}<p class="note">It takes about a year to feel most of the effect. Wells in the field gain pressure and give less water.</p>`; },
  DO: { dealTake: g => buyIn(g, true), dealLeave: g => buyIn(g, false), blowAct: (g, v) => act(g, v), blowDone(g) { g.blew = null; }, partnerEnd: (g, v) => end(g, g.wells.find(w => w.id === +v)) },
};
