// Named experts and what they are good at: a small changing market to hire from, skills that grow, and rivals who tempt them away.
// Wages are kept in today's money and turned into this year's when paid.
import { ROLES, QUIRKS, NAMES, RIVALS } from './data.js';
import { rng, clamp } from './rng.js';
import { cost, pay, tell } from './money.js';

const at = (g, role) => g.people?.staff[role];
// Sum of one quirk number for whoever holds a role, 0 if nobody does.
export const quirk = (g, role, key) => { const p = at(g, role); return p ? p.quirks.reduce((a, q) => a + (QUIRKS[q][key] || 0), 0) : 0; };
// How good your person in a role is: 0 for nobody, up to 1.
export const skill = (g, role) => at(g, role)?.skill || 0;
// What each role does for the company, in one place so that the panel can quote the same numbers.
export const crew = g => { const s = skill(g, 'boss'); return { speed: 1 + .18 * s + quirk(g, 'boss', 'speed'), trouble: (1 - .35 * s) * (1 + quirk(g, 'boss', 'trouble')), bill: (1 - .3 * s) * (1 + quirk(g, 'boss', 'bill')) }; };
export const terms = g => { const s = skill(g, 'deal'); return { lease: 1 - .15 * s - quirk(g, 'deal', 'lease'), sale: 1 + .035 * s, loan: 1 + .3 * s + quirk(g, 'deal', 'loan') }; };

const mix = (p, key) => p.quirks.reduce((a, q) => a * (QUIRKS[q][key] ?? 1), 1);
const worth = p => Math.round(ROLES[p.role].wage * (.42 + 1.15 * p.skill) * mix(p, 'wage') * p.ask / 1e3) * 1e3;
function person(g, r, role) {
  const age = r.int(24, 62), years = Math.max(0, age - r.int(21, 27)), fit = Object.keys(QUIRKS).filter(k => QUIRKS[k].for.includes(role)), quirks = [r.pick(fit)];
  if (r() < .3) { const q = r.pick(fit), both = [q, quirks[0]].sort().join(); if (q !== quirks[0] && !['careful,hasty', 'gloomy,hopeful', 'charming,hard', 'loyal,restless'].includes(both)) quirks.push(q); }
  const skill = clamp(.14 + .5 * (1 - Math.exp(-years / 13)) + r.in(-.12, .24) + quirks.reduce((a, q) => a + (QUIRKS[q].skill || 0), 0), .08, .95), taken = [...Object.values(g.people.staff), ...g.people.market].filter(Boolean).map(p => p.name);
  let name; do name = `${r.pick(NAMES.first)} ${r.pick(NAMES.last)}`; while (taken.includes(name));
  const p = { id: g.people.next++, role, name, age, years, quirks, skill, top: clamp(skill + r.in(.08, .35), 0, .98), ask: r.in(.9, 1.12), until: g.day + r.int(50, 170), since: null, wage: 0 };
  p.wage = worth(p); return p;
}
const SIZE = 6;
export function start(g) {
  g.people = { next: 1, staff: { geo: null, boss: null, eng: null, deal: null }, market: [], offer: null, last: -999 };
  const r = rng(g.seed * 131 + 17), roles = Object.keys(ROLES); while (g.people.market.length < SIZE) g.people.market.push(person(g, r, roles[g.people.market.length % 4]));
}

// ---- What the player can do ----
export const signing = (g, p) => cost(g, p.wage / 6);     // two months' pay to sign
export const leaving = (g, p) => cost(g, p.wage / 12);    // one month's pay when you let someone go
export function hire(g, id) {
  const P = g.people, p = P.market.find(p => p.id === id); if (!p) return 'They have taken another job'; if (P.staff[p.role]) return `You already have a ${ROLES[p.role].name.toLowerCase()}`;
  const c = signing(g, p); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Wages');
  P.market = P.market.filter(o => o !== p); P.staff[p.role] = p; p.since = g.day; delete p.until; return null;
}
export function fire(g, role) { const p = at(g, role); if (!p) return 'Nobody holds that job'; pay(g, leaving(g, p), 'Wages'); g.people.staff[role] = null; if (g.people.offer?.role === role) g.people.offer = null; return null; }
// A rival's offer: match it, or say goodbye.
export function answer(g, stay) {
  const P = g.people, o = P.offer, p = o && P.staff[o.role]; if (!p) { P.offer = null; return null; } P.offer = null;
  if (stay) { p.wage = o.wage; tell(g, 'info', `${p.name} is staying`, `You matched the offer from ${o.from}. The pay is now ${Math.round(cost(g, o.wage)).toLocaleString('en-GB')} dollars a year.`); return null; }
  P.staff[o.role] = null; tell(g, 'bad', `${p.name} has left for ${o.from}`, `You have no ${ROLES[o.role].name.toLowerCase()} now. Look in People for someone new.`); return null;
}

// How much there was to learn from today.
function lessons(g, role) {
  const my = g.wells.filter(w => w.owner === 1), rigs = my.filter(w => w.state === 'drilling').length, open = my.filter(w => w.state === 'flowing').length;
  return role === 'boss' ? Math.min(2, rigs) : role === 'geo' ? Math.min(2, rigs * .7 + g.surveys.filter(s => s.ends > g.day).length * .7) : role === 'eng' ? Math.min(1.6, open * .3) : Math.min(1.5, .25 + g.owner.filter(o => o === 1).length * .06);
}
export function day(g, r) {
  if (!g.people) start(g); const P = g.people, staff = Object.values(P.staff).filter(Boolean), teach = role => staff.some(p => p.role !== role && p.quirks.includes('teacher')) ? 1 + QUIRKS.teacher.teach : 1;
  for (const p of staff) {
    pay(g, cost(g, p.wage) / 365, 'Wages');
    p.skill = Math.max(p.skill, p.skill + (p.top - p.skill) * (.0003 + .0011 * lessons(g, p.role)) * mix(p, 'learn') * teach(p.role));
    const here = g.day - p.since; if (here && here % 365 === 0) {
      p.age++; p.years++; const w = worth(p);
      if (w > p.wage * 1.03) { p.wage = w; tell(g, 'info', `${p.name} has earned a rise`, `A year of work has made your ${ROLES[p.role].name.toLowerCase()} better, and the pay goes up to match.`); }
      if (p.quit) { P.staff[p.role] = null; tell(g, 'info', `${p.name} has retired`, `After ${p.years} years in the business. You have no ${ROLES[p.role].name.toLowerCase()} now.`); if (P.offer?.role === p.role) P.offer = null; }
      else if (p.age >= 62 && r() < (p.age - 60) * .14) { p.quit = true; tell(g, 'info', `${p.name} plans to retire`, 'They will stay one more year. That is time to look for someone new.'); }
    }
  }
  // The market: people come, and take other jobs if you wait too long.
  P.market = P.market.filter(p => p.until > g.day);
  if (P.market.length < SIZE && r() < .06) { const n = role => P.market.filter(p => p.role === role).length, roles = Object.keys(ROLES).sort((a, b) => n(a) - n(b) || (a < b ? -1 : 1)); P.market.push(person(g, r, roles[r() < .75 ? 0 : r.int(0, 3)])); }
  // Rivals ask at most about twice a year. Someone who never gets an answer goes.
  if (P.offer) { if (g.day - P.offer.day > 9) answer(g, false); }
  else if (g.day > 150 && g.day - P.last > (g.harsh === 'gentle' ? 380 : 175)) for (const p of staff) if (P.staff[p.role] === p && !p.quit && g.day - p.since > 120 && r() < .0022 * (.5 + p.skill) * mix(p, 'leave') * (g.harsh === 'brutal' ? 1.5 : 1)) {
    P.offer = { role: p.role, from: r.pick(RIVALS).name, wage: Math.round(p.wage * r.in(1.12, 1.4) / 1e3) * 1e3, day: g.day }; P.last = g.day; break;
  }
}
