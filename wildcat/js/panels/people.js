// The People page: who works for you, who can be hired, and the question when a rival tempts someone away.
import { ROLES, QUIRKS } from '../data.js';
import { hire, fire, answer, signing, leaving, crew, terms, skill } from '../people.js';
import { cost } from '../money.js';
import { big, dl, esc, pct } from '../kit.js';

const level = s => s < .3 ? 'Learning' : s < .5 ? 'Able' : s < .7 ? 'Skilled' : s < .85 ? 'Expert' : 'Outstanding', pay = (g, w) => `${big(cost(g, w))} a year`, turn = (v, up, down) => v >= 0 ? `${pct(v)} ${up}` : `${pct(-v)} ${down}`;
const list = p => p.quirks.map(q => `${QUIRKS[q].name}: ${QUIRKS[q].text}`).join(' ');
// What someone in a role does for you now, from the same numbers the game uses.
const doing = (g, role) => {
  const s = skill(g, role), B = crew(g), T = terms(g);
  return role === 'boss' ? `Drilling is ${turn(B.speed - 1, 'faster', 'slower')}, with ${turn(1 - B.trouble, 'less', 'more')} trouble that costs ${turn(1 - B.bill, 'less', 'more')} to put right.` : role === 'geo' ? `The likely error on every depth and guess is ${pct(.5 * s)} smaller, and about ${pct(Math.min(.95, s))} of false bright spots are caught.`
    : role === 'eng' ? `Wells give ${pct(.08 * s)} more, pumps lift ${pct(.1 * s + (g.people.staff.eng.quirks.includes('tinker') ? .08 : 0))} more, and fracks open ${pct(.1 * s)} more rock.` : `Land costs ${pct(1 - T.lease)} less, you sell for ${((T.sale - 1) * 100).toFixed(1)}% more, and the bank lends ${pct(T.loan - 1)} more.`;
};
let sure = null;   // the role you have asked to let go, waiting for a second press
export default {
  tab: 'People',
  html(g) {
    const P = g.people; if (!P) return '<h2>People</h2><p class="note">Nobody is looking for work yet. Let a day pass.</p>'; const staff = Object.entries(P.staff), all = staff.reduce((a, [, p]) => a + (p?.wage || 0), 0);
    return `<h2>People</h2><p class="note">One expert for each job. They cost a lot, so they pay off once you have a few wells.${all ? ` You pay ${pay(g, all)} in all.` : ''}</p>${staff.map(([role, p]) => `<h3>${ROLES[role].name}</h3>${!p ? `<p class="note">Nobody yet. ${ROLES[role].text}</p>` : `${dl([[esc(p.name), `${p.age} years old`], ['Skill', `${level(p.skill)}, ${Math.round(p.skill * 100)} of 100`], ['In the business', `${p.years} years`], ['Pay', pay(g, p.wage)]])}<p class="ok" style="margin-top:6px">${doing(g, role)}</p><p class="note">${list(p)}${p.quit ? ' Retires within a year.' : ''}</p><div class="row"><button data-do="pFire" data-v="${role}">${sure === role ? `Yes, let ${esc(p.name.split(' ')[0])} go for ${big(leaving(g, p))}` : 'Let them go'}</button>${sure === role ? `<button data-do="pKeep">Keep them</button>` : ''}</div>`}`).join('')}
    <h3>Looking for work</h3><p class="note">This list changes every few weeks. Signing someone costs two months' pay.</p>${P.market.length ? `<ul class="news">${P.market.slice().sort((a, b) => Object.keys(ROLES).indexOf(a.role) - Object.keys(ROLES).indexOf(b.role)).map(p => `<li><b>${esc(p.name)}, ${ROLES[p.role].name.toLowerCase()}</b><span>${level(p.skill)}, ${Math.round(p.skill * 100)} of 100. Aged ${p.age}, ${p.years} years in the business. ${pay(g, p.wage)}.</span><p class="note">${list(p)}</p><div class="row"><button data-do="pHire" data-v="${p.id}" ${P.staff[p.role] ? 'disabled' : ''}>${P.staff[p.role] ? 'That job is filled' : `Hire for ${big(signing(g, p))}`}</button></div></li>`).join('')}</ul>` : '<p class="note">Nobody just now.</p>'}`;
  },
  dialog(g) {
    const o = g.people?.offer, p = o && g.people.staff[o.role]; if (!p) return null;
    return `<h2>${esc(p.name)} has an offer</h2><p class="lead">${esc(o.from)} wants to hire your ${ROLES[o.role].name.toLowerCase()}, and is offering more than you pay.</p>${dl([['You pay', pay(g, p.wage)], ['They offer', pay(g, o.wage)], ['Skill', `${level(p.skill)}, ${Math.round(p.skill * 100)} of 100`]])}<p class="note" style="margin-top:8px">${doing(g, o.role)}</p><div class="row"><button class="main" data-do="pStay" data-v="1">Match it: ${big(cost(g, o.wage - p.wage))} a year more</button><button data-do="pStay" data-v="">Say goodbye</button></div>`;
  },
  DO: {
    pHire(g, v) { sure = null; return hire(g, +v); }, pKeep() { sure = null; }, pStay: (g, v) => answer(g, !!v),
    pFire(g, v) { if (sure !== v) { sure = v; return null; } sure = null; return fire(g, v); },
  },
};
