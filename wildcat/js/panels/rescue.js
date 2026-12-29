// The offer of a second chance. See ../rescue.js.
import { accept, refuse, rules } from '../rescue.js';
import { credit } from '../money.js';
import { big, dl } from '../kit.js';
export default {
  dialog(g) {
    const o = g.rescue?.offer; if (!o) return null; const left = rules(g).saves - g.rescue.used - 1;
    return `<h2>A backer will save the company</h2><p>${g.cash < 0 ? 'You are overdrawn' : 'You are nearly out of money'}, but someone who knows the trade still believes in you.</p>${dl([['They pay', big(o.cash)], ['They get', `${o.p}% of the company`], ['You keep', `${Math.round(g.you.own - o.p)}%`], ['The bank would lend', big(credit(g))]])}
    <div class="row"><button class="main" data-do="saveYes">Take the money</button><button data-do="saveNo">No, I will manage</button></div><p class="note" style="margin-top:8px">That pays for about one more hole. A 3D scan first makes a dry one much less likely. ${left > 0 ? 'This will not happen often.' : 'Nobody will do this again.'}</p>`;
  },
  DO: { saveYes: g => accept(g), saveNo: g => refuse(g) },
};
