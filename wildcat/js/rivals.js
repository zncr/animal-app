// Other companies. They see the ground about as badly as you do, take leases, drill, and drain shared fields.
import { NB, BLOCK, RIVALS, LAYERS } from './data.js';
import { at, RES, payAt, blockOf, blockName } from './geology.js';
import { hash } from './rng.js';
import { tell } from './money.js';
import { fmt } from './drill.js';
import { drained } from './flow.js';

const cells = b => { const a = []; for (let y = 1; y < BLOCK; y += 2) for (let x = 1; x < BLOCK; x += 2) a.push(at((b % NB) * BLOCK + x, ((b / NB) | 0) * BLOCK + y)); return a; };
// How good a block looks to a rival: the truth with a lot of fog, better next to a proven well.
function look(g, b, who) {
  const w = g.world; if (w.height[cells(b)[5]] < (g.year < 1955 ? 0 : -150)) return -1;
  let s = 0; for (const k of RES) { if (g.year < 1925 && k !== RES[0]) continue; s += cells(b).reduce((a, i) => a + Math.min(20, payAt(w, k, i)), 0) / 40; }
  s = s * .32 + hash(b, who, g.seed) * 6;
  for (const o of g.wells) if (o.state === 'flowing' && Math.abs(b % NB - blockOf(o.i) % NB) < 2 && Math.abs((b / NB | 0) - (blockOf(o.i) / NB | 0)) < 2) s += 2.5;
  return s;
}
export function rivalsDay(g, r) {
  if (g.day < 150) return;   // time for a new company to find its feet
  RIVALS.forEach((R, n) => {
    const who = n + 2;
    if (r() < R.nerve / 55 && g.owner.filter(o => o === who).length < 12) {
      const open = g.owner.map((o, b) => o ? -1 : b).filter(b => b >= 0), best = open.map(b => [look(g, b, who), b]).sort((a, b) => b[0] - a[0])[0];
      if (best && best[0] > 1) { g.owner[best[1]] = who; tell(g, 'rival', `${R.name} leased block ${blockName(best[1])}`, 'They may know something, or they may be guessing.', cells(best[1])[5]); }
    }
    if (r() < R.nerve / 70) {
      const mine = g.owner.map((o, b) => o === who ? b : -1).filter(b => b >= 0 && !g.wells.some(w => w.owner === who && blockOf(w.i) === b));
      if (mine.length) {
        const b = r.pick(mine), w = g.world, i = cells(b).filter(i => !g.wells.some(o => o.i === i)).map(i => [RES.reduce((a, k) => a + payAt(w, k, i), 0) * .4 + r() * 14, i]).sort((a, b) => b[0] - a[0])[0][1];
        g.wells.push({ id: g.next++, owner: who, i, state: 'drilling', days: 0, need: Math.round(r.in(25, 70)), reached: 0, name: R.name, comp: null, open: true, side: 0 });
      }
    }
  });
  for (const w of g.wells) if (w.owner > 1) {
    if (w.state === 'drilling' && ++w.days >= w.need) {
      const W = g.world, k = RES.filter(k => g.year > 1925 || k === RES[0]).find(k => payAt(W, k, w.i) > 3), h = W.height[w.i]; w.reached = (k ?? RES[RES.length - 1]) + 1;
      if (k === undefined) { w.state = 'dry'; tell(g, 'rival', `${w.name} drilled a dry hole in ${blockName(blockOf(w.i))}`, 'Nothing but salty water. That tells you about the ground next to it too.', w.i); }
      else { const t = W.traps[W.trapAt[k][w.i]]; w.state = 'flowing'; w.comp = { k, trap: t.id, fluid: t.type, cum: 0 }; tell(g, 'rival', `${w.name} struck ${t.type} in ${blockName(blockOf(w.i))}`, `They hit it in the ${LAYERS[k].name} at ${fmt(W.tops[k][w.i] + h)} m. If the same fold runs under your land, they are now draining it too.`, w.i); }
    } else if (w.state === 'flowing') { const t = g.world.traps[w.comp.trap], q = (t.type === 'oil' ? 380 : 2600) * (1 - drained(g, w)); g.traps[t.id] = (g.traps[t.id] || 0) + q; w.comp.cum += q; w.rate = q; }
  }
}
