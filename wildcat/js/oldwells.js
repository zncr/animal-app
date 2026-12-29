// Wells that have run dry. Steel rusts and cement cracks, so a well left open starts to leak in the end.
import { cost, pay, tell } from './money.js';

export const DEAD = 400, RISK = 720;   // days idle before the warning, and before leaks begin
export const idle = (g, w) => w.idle || 0;
export const oldWells = g => g.wells.filter(w => w.owner === 1 && idle(g, w) >= DEAD && w.state !== 'plugged');
export const leakCost = g => cost(g, 260e3);
export function day(g, r) {
  for (const w of g.wells) {
    if (w.owner !== 1 || !['flowing', 'decide'].includes(w.state)) continue; if (w.old && w.rate > 0) { w.idle = 0; continue; } const f = g.flow?.nodes['w' + w.id], q = f ? (f.oil || 0) + (f.gas || 0) / 6 + (f.brine || 0) / 50 : 0;
    if (q >= 3) { w.idle = 0; continue; } w.idle = (w.idle || 0) + 1;
    if (w.idle === DEAD) tell(g, 'info', `${w.name} has been idle for over a year`, 'It still costs you nothing much, but an old open well rusts and will leak one day. Plug it with cement if you have no more use for it.', w.i);
    if (w.idle > (g.harsh === 'brutal' ? DEAD : RISK) && r() < ({ gentle: .4, brutal: 2.2 }[g.harsh] || 1) / 420) {
      const c = leakCost(g) * r.in(.6, 1.6); pay(g, c, 'Clean-up'); w.leaks = (w.leaks || 0) + 1;
      tell(g, 'bad', `${w.name} is leaking`, `Salty water and oil have come up beside the old pipe and into a stream. Clean-up cost $${Math.round(c).toLocaleString('en-GB')}. It will happen again until the well is plugged.`, w.i);
    }
  }
}
