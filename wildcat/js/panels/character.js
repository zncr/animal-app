// The nature of a field, on the page of its wells and on any spot above it once it is known.
import { KINDS, CURES, SALTY, traitOf, knownTrait, trapOf, openCures, cureCost, cure, burden, saltCost, useSalt } from '../character.js';
import { seen } from '../survey.js';
import { can } from '../money.js';
import { big, fmt, dl } from '../kit.js';

const box = (c, body = '') => `<div class="nature"><h3>${KINDS[c].name}</h3><p>${KINDS[c].what}</p>${body}</div>`;
function salt(g, t) {
  const S = g.salt?.[t.id]; if (S) { const L = SALTY[S.key], soon = 120 - (g.day - S.day); return S.done ? '<p class="note">The sulphur here has run out.</p>' : soon > 0 ? `<p class="note">${L.name}: ready in ${soon} days.</p>` : dl([S.key === 'store' && ['Gas in the cave', `${fmt(S.stock)} mcf`], [S.key === 'store' ? 'Earned by waiting' : 'Sulphur sold', big(S.made)]]); }
  const L = Object.entries(SALTY).filter(([k, o]) => can(g, k, o)), next = Object.values(SALTY).filter(o => g.year < o.from).sort((a, b) => a.from - b.from)[0];
  return `<p class="note">You can use the dome in one way.</p><div class="cards">${L.map(([k, o]) => `<button data-do="saltUse" data-v="${k}" data-trap="${t.id}" ${saltCost(g, k) > g.cash ? 'disabled' : ''}><span>${o.name}</span><span>${big(saltCost(g, k))}</span><small>${o.text}</small></button>`).join('')}</div>${next ? `<p class="note">${next.name} arrives in ${next.from}.</p>` : ''}`;
}
export default {
  well(g, w) {
    if (w.owner !== 1 || w.state === 'plugged') return ''; const t = trapOf(g, w), c = t && traitOf(g, t); if (!c) return ''; if (c === 'salt') return box(c, salt(g, t)); if (c === 'tense') return box(c, `<p class="note">${KINDS.tense.plan}</p>`);
    if (w.fix) return box(c, `<p class="ok">${CURES[w.fix].name} is at work.</p>${w.fix === 'thin' && openCures(g, c).includes('steam') ? cards(g, w, ['steam']) : ''}`); const b = burden(g, w); return box(c, `${b > 1 ? `<p class="warn">It costs you about ${big(b)} a day.</p>` : ''}${w.state === 'flowing' ? cards(g, w, openCures(g, c)) : `<p class="note">${KINDS[c].plan} You can add that once the well is open.</p>`}`);
  },
  spot(g, i) { for (const m of g.world.trapAt) { const t = m && g.world.traps[m[i]], c = t && knownTrait(g, t, seen(g, 's3d', i)); if (c) return box(c, `<p class="note">${KINDS[c].plan}</p>`); } return ''; },
  DO: { cureWell: (g, v, d) => cure(g, d.well, v), saltUse: (g, v, d) => useSalt(g, d.trap, v) },
};
const cards = (g, w, L) => `<div class="cards">${L.map(k => `<button data-do="cureWell" data-v="${k}" data-well="${w.id}" ${cureCost(g, k) > g.cash ? 'disabled' : ''}><span>${CURES[k].name}</span><span>${big(cureCost(g, k))}</span><small>${CURES[k].text}</small></button>`).join('')}</div>`;
