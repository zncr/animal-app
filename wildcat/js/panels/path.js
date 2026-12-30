// The page you see when nothing is picked: what do you want to get, how that works, and how far along you are.
import { AIMS, next, needs, ready } from '../path.js';
import { rumours } from './opening.js';
import { early } from '../opening.js';
import { big, press } from '../kit.js';

export function pathPage(g) {
  const aim = AIMS[g.aim] ? g.aim : 'oil', A = AIMS[aim], s = next(g, aim), y = ready(g, aim);
  return `<h2>What do you want to get?</h2><div class="choice">${Object.entries(AIMS).map(([k, o]) => `<button data-do="aim" data-v="${k}" ${press(k === aim)}>${o.name}</button>`).join('')}</div>
  ${early(g) ? rumours(g) : ''}<p>${A.how}</p><p class="note"><b>Needs a pump?</b> ${A.pump} <b>Costs about</b> ${big(needs(g, aim))} from the first scan to the first sale.${y ? ` <b>Not before</b> about ${y}.` : ''}</p>
  <ol class="steps">${A.steps.map((t, k) => `<li class="${k < s.at ? 'done' : k === s.at ? 'now' : ''}"><i>${k < s.at ? '✓' : k + 1}</i>${t}</li>`).join('')}</ol>${early(g) ? '' : rumours(g)}
  <p class="note">The yellow bar does the next step for you. Or tap the land to choose a place yourself. Drag to move, pinch to zoom.</p>`;
}
export default {};
