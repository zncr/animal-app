// Research. In early years it brings a tool forward by up to ten years (g.early). Once nothing is left to bring
// forward it gives small lasting improvements instead (g.perks), which other files multiply by.
import { SURVEYS, RIGS, COMPLETE, BUILDINGS, PIPES, RESEARCH, PERKS } from './data.js';
import { STEPS as GEAR } from './gear.js';
import { pay, tell, lv, arrives } from './money.js';

const TABLES = { SURVEYS, RIGS, COMPLETE, BUILDINGS, PIPES, GEAR };
export function start(g) { g.perks = {}; g.research = { now: null, done: [], lvl: {} }; }
const quote = (money, days) => ({ money, days, perDay: money / days });
export function price(g, id) {   // today's money for the whole job, and how long it takes
  if (PERKS[id]) { const P = PERKS[id], n = g.research.lvl[id] || 0; return quote(P.cost * (1 + .5 * n), P.days + 60 * n); }
  const [t, T] = find(id), early = Math.max(0, Math.min(RESEARCH.ahead, T.from - g.year)); return quote(RESEARCH.base[t] * (1 + RESEARCH.perYear * early), Math.round(RESEARCH.days + RESEARCH.daysPerYear * early));
}
function find(id) { for (const t in TABLES) if (TABLES[t][id]) return [t, TABLES[t][id]]; return []; }
// Tools close enough to be worth bringing forward, and further ones to look forward to.
export const ahead = g => Object.entries(TABLES).flatMap(([t, T]) => Object.entries(T).filter(([k, o]) => o.from && g.year < arrives(g, k, o)).map(([k, o]) => ({ id: k, table: t, name: o.name, from: o.from, open: o.from - g.year <= RESEARCH.ahead + 1 }))).sort((a, b) => a.from - b.from);
export const perks = g => ahead(g).length ? [] : Object.entries(PERKS).map(([id, P]) => ({ id, ...P, lvl: g.research.lvl[id] || 0 }));
const title = id => PERKS[id]?.name || find(id)[1]?.name;
export function begin(g, id) {
  const R = g.research; if (R.now) return 'One project at a time. Stop the other one first';
  if (PERKS[id]) { if (ahead(g).length) return 'Bring the missing tools forward first'; if ((R.lvl[id] || 0) >= PERKS[id].max) return 'There is nothing more to learn here'; }
  else { const T = find(id)[1], a = ahead(g).find(o => o.id === id); if (!T) return 'Unknown project'; if (!a) return 'You already have this'; if (!a.open) return `Too far ahead. You can start on this in ${T.from - RESEARCH.ahead - 1}`; }
  const q = price(g, id); if (q.perDay * lv(g) * 30 > g.cash) return 'You need at least a month of its cost in hand'; R.now = { id, name: title(id), days: q.days, left: q.days, perDay: q.perDay, paused: false, spent: 0 }; return null;
}
export function pause(g) { const n = g.research.now; if (!n) return 'Nothing is being worked on'; n.paused = !n.paused; return null; }
export function stop(g) { if (!g.research.now) return 'Nothing is being worked on'; g.research.now = null; return null; }
export function day(g) {
  if (!g.research) start(g); const R = g.research, n = R.now; if (!n || n.paused) return;
  if (g.cash <= 0) { n.paused = true; tell(g, 'bad', 'Research has stopped', `There is no money to pay for the work on ${n.name.toLowerCase()}. It keeps its progress. Start it again when you can.`); return; }
  const c = n.perDay * lv(g); pay(g, c, 'Research'); n.spent += c; if (--n.left > 0) return;
  R.now = null; R.done.push({ id: n.id, name: n.name, day: g.day, spent: Math.round(n.spent) });
  if (PERKS[n.id]) { R.lvl[n.id] = (R.lvl[n.id] || 0) + 1; g.perks[n.id] = +Math.pow(PERKS[n.id].step, R.lvl[n.id]).toFixed(4); tell(g, 'good', `Research done: ${n.name}`, PERKS[n.id].text); return; }
  const T = find(n.id)[1], by = Math.min(RESEARCH.ahead, Math.max(0, T.from - g.year)); if (g.year < T.from) g.early[n.id] = by;
  const w = arrives(g, n.id, T); tell(g, 'good', `Research done: ${n.name}`, w <= g.year ? `You can use it now, ${by} ${by === 1 ? 'year' : 'years'} before anyone else.${GEAR[n.id] ? ' Open Scan to buy it.' : ''}` : `It will be ready to use in ${w}.`);
}
