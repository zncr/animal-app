// A rival's offer, waiting for an answer.
import { RIVALS } from '../data.js';
import { answer, word } from '../grudges.js';
import { firm, nameOf } from '../rivals.js';
import { blockName } from '../geology.js';
import { whole } from '../shares.js';
import { esc, big } from '../kit.js';

const ASK = {
  truce: (g, o) => [`It is tired of fighting. For ${big(o.price)} it will forget the past and leave you alone for two years.`, 'Make peace', 'Let it stay angry'],
  scan: (g, o) => [`It has a 3D picture of block ${blockName(o.b)}, where nobody holds the land, and will sell you a copy for ${big(o.price)}.`, 'Buy the picture', 'No, thank you'],
  land: (g, o) => [`It offers ${big(o.price)} for block ${blockName(o.b)}, where you have built nothing. It may know something, or only be guessing.`, 'Sell the land', 'Keep it'],
  well: (g, o) => { const w = g.wells.find(w => w.id === o.w), f = g.flow?.nodes['w' + o.w] || {}, d = (f.oil || 0) * g.price.oil + (f.gas || 0) * g.price.gas; return [`It offers ${big(o.price)} for ${esc(w?.name || 'a well')} and its land. ${d > 0 ? `At today's prices the well brings in ${big(d)} a day before costs, and it slows down every year.` : ''}`, 'Sell the well', 'Keep it']; },
  whole: (g, o) => [`It wants to buy everything you have for ${big(o.price)}. Your company is worth about ${big(whole(g, 1))} today. If you say yes, the game ends here with your score.`, 'Sell and retire', 'It is not for sale'],
};
export default {
  dialog(g) { const o = g.offer; if (!o || g.over) return ''; const f = firm(g, o.who), [text, yes, no] = ASK[o.kind](g, o), pays = ['truce', 'scan'].includes(o.kind); return `<h2><i class="dot" style="background:${RIVALS[o.who - 2].colour}"></i>${esc(nameOf(g, o.who))} has an offer</h2><p>${text}</p><p class="note">${word(f.feel || 0)}${f.mem?.length ? `. ${esc(f.mem[0].why)}` : ''}.</p><div class="row"><button class="main" data-do="dealYes" ${pays && o.price > g.cash ? 'disabled' : ''}>${yes}</button><button data-do="dealNo">${no}</button></div>`; },
  DO: { dealYes: g => answer(g, true), dealNo: g => answer(g, false) },
};
