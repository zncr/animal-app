// Experts: four jobs, a few people to choose from, and wages every day.
import { rng } from './ground.js';
import { say, tell, pay, nice, hardOf } from './rules.js';
export const JOBS = {
  geo: { name: 'Geologist', say: 'Scans give better chances', gain: s => `Scan errors ${Math.round(s * 25)}% smaller` },
  drill: { name: 'Driller', say: 'Fewer blowouts, and bits last longer', gain: s => `Bits last ${Math.round(s * 60)}% longer, fewer blowouts` },
  eng: { name: 'Engineer', say: 'More oil from every well, fewer breaks', gain: s => `${Math.round(s * 18)}% more oil, ${Math.round(s * 50)}% fewer breaks` },
  deal: { name: 'Trader', say: 'Better prices and cheaper loans', gain: s => `Sells for ${(s * 7).toFixed(0)}% more, loans cost less` },
};
const FIRST = ['Ada', 'Cole', 'June', 'Ray', 'Mabel', 'Hank', 'Rosa', 'Theo', 'Nell', 'Omar', 'Ines', 'Walt', 'Priya', 'Gus', 'Lena', 'Sam', 'Kofi', 'Dot', 'Amir', 'Faye'], LAST = ['Boone', 'Vance', 'Ortega', 'Pike', 'Lund', 'Marsh', 'Okoye', 'Reyes', 'Stone', 'Hale', 'Novak', 'Quinn', 'Birch', 'Sato', 'Dunn', 'Frost'];
export const skill = (g, job) => g.staff?.[job]?.skill || 0;
const wage = s => nice((260 + 1500 * s * s) * 10) / 10;
function person(g, r, job) { const s = Math.round(r.in(.25, .95) * 20) / 20; let name; do name = `${r.pick(FIRST)} ${r.pick(LAST)}`; while ([...Object.values(g.staff), ...g.people].some(p => p?.name === name)); return { id: g.next++, job, name, skill: s, wage: Math.round(wage(s) * r.in(.85, 1.2) / 10) * 10, until: g.t + r.in(80, 240) }; }
export function startPeople(g) { g.staff = {}; g.people = []; const r = rng(g.seed + 71); for (const j of [...Object.keys(JOBS), 'geo', 'drill']) g.people.push(person(g, r, j)); }
export const sign = p => nice(p.wage * 40);   // what somebody wants for signing
export function hire(g, id) { const p = g.people.find(p => p.id === id); if (!p) return 'They have taken another job'; if (!pay(g, sign(p), 'wages')) return 'Not enough money'; g.people = g.people.filter(o => o !== p); g.staff[p.job] = p; say(g, 'up', {}); return null; }
export function letOff(g, job) { const p = g.staff[job]; if (!p) return 'Nobody does that job'; delete g.staff[job]; say(g, 'gone'); return null; }
export const wages = g => Object.values(g.staff || {}).reduce((a, p) => a + p.wage, 0);
export function peopleDay(g, d, r) {
  if (!g.people) return; const gone = g.people.filter(p => p.until < g.t); if (gone.length) g.people = g.people.filter(p => !gone.includes(p)); if (g.people.length < 6 && r() < d * .05) { const J = Object.keys(JOBS), n = j => g.people.filter(p => p.job === j).length; J.sort((a, b) => n(a) - n(b)); g.people.push(person(g, rng(g.seed + Math.floor(g.t * 7)), J[0])); }
  // Now and then a rival offers one of yours more.
  for (const j in g.staff) { const p = g.staff[j]; if (r() < d * .0012 * hardOf(g).cost && p.skill > .4) { p.wage = Math.round(p.wage * 1.25 / 10) * 10; tell(g, `${p.name} got another offer`, `To stay, your ${JOBS[j].name.toLowerCase()} now costs $${p.wage.toLocaleString('en-US')} a day.`); } }
}
