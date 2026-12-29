// The Basin Herald: one front page each New Year about the year that has gone.
import { date, year } from './money.js';

export function start(g) { g.paper = { off: false, seen: g.news[0]?.id || 0, keep: [], was: mark(g), issue: null }; }
const mark = g => ({ cash: g.cash - g.debt, oil: g.price.oil, sold: { ...g.total }, wells: g.wells.filter(w => w.owner === 1).length });
const worth = n => (n.more?.cost || 0) / 1e5 + ({ bad: 3, good: 2.5, world: 1, info: .5, rival: .8 }[n.tone] || 0);
export function day(g) {
  const P = g.paper; if (!P) return;
  for (const n of g.news) { if (n.id <= P.seen) break; P.keep.push({ title: n.title, text: n.text, tone: n.tone, day: n.day, w: worth(n) }); }
  P.seen = g.news[0]?.id || 0; if (P.keep.length > 24) P.keep = P.keep.sort((a, b) => b.w - a.w).slice(0, 8);
  const d = date(g); if (d.getUTCMonth() || d.getUTCDate() !== 1 || g.day < 300) return;
  const now = mark(g), gone = k => (now.sold[k] || 0) - (P.was.sold[k] || 0), best = g.wells.filter(w => w.owner === 1 && w.state === 'flowing').map(w => ({ name: w.name, q: g.flow?.nodes['w' + w.id]?.oil || 0 })).sort((a, b) => b.q - a.q)[0];
  const top = P.keep.sort((a, b) => b.w - a.w), lead = top.find(n => n.tone !== 'world' && n.tone !== 'rival') || top[0];
  P.issue = { year: Math.floor(year(g)) - 1, lead: lead || { title: `Quiet year for ${g.name}`, text: 'Nothing much to report from the oil fields.' }, side: top.filter(n => n !== lead && n.title !== lead?.title).filter((n, k, a) => a.findIndex(o => o.title === n.title) === k).slice(0, 3), made: now.cash - P.was.cash, oil: [P.was.oil, now.oil], barrels: gone('oil'), gas: gone('gas'), wells: now.wells - P.was.wells, best: best?.q > 1 ? best : null };
  P.show = !P.off; P.was = now; P.keep = [];
}
