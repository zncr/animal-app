// Opens the game up a page at a time, so that a new player meets one idea after another. Can be switched off.
import { tell, lv } from './money.js';

const flowing = g => g.wells.filter(w => w.owner === 1 && w.state === 'flowing' && !w.gift).length, earned = g => g.brought / lv(g);
// page: its name in the Company menu. when: what has to have happened. builds: what appears in the Build list with it.
export const STAGES = [
  { page: 'Events', when: g => flowing(g) > 0, say: 'Choose how well your kit is looked after. More upkeep means fewer accidents.' },
  { page: 'Cities', when: g => flowing(g) > 0, say: 'See what each city is short of, and sign contracts to supply it at a fixed price.' },
  { page: 'Land sales', when: g => g.auction?.lots || g.day > 160, say: 'Good land next to known finds is sold by auction. See what is coming up and scan it first.' },
  { page: 'People', when: g => earned(g) > .4e6, say: 'Hire a geologist, a drilling boss, an engineer and a dealmaker.' },
  { page: 'Research', when: g => earned(g) > .8e6, say: 'Pay to get new tools before your rivals do.' },
  { page: 'Refinery', build: true, when: g => earned(g) > .7e6, builds: ['refine', 'flood', 'gasflood'], say: 'Look in Build. A refinery turns crude into petrol, diesel and heating oil. A bank, a partner or investors can pay for part of it. And a water flood brings tired fields back.' },
  { page: 'Companies', when: g => earned(g) > 1.5e6 || g.raid, say: 'Buy shares in your rivals. Over half of them makes the company yours, and the same is true of you.' },
  { page: 'Locked prices', when: g => earned(g) > 2.5e6, say: 'Agree a price now for what you sell later, in case the market falls.' },
  { page: 'World', when: g => earned(g) > 4e6, builds: ['port'], say: 'Build a port by the sea and send tankers to other countries.' },
  { page: 'Influence', when: g => earned(g) > 4e6, say: 'Lobby the government, or try things that are not quite allowed.' },
  { page: 'Last month', when: g => g.months.length > 0 || earned(g) > .5e6, say: 'It gives the three biggest reasons why your money changed, and one thing to fix. Tapping your cash opens it too.' },
  { page: 'Our story', when: g => (g.story?.list.length || 0) > 2 || earned(g) > 1e6, say: 'The days worth remembering, and your score so far.' },
  { page: 'Big projects', when: g => g.year >= 1905 && earned(g) > 9e6, say: 'Years of work and a great deal of money, for an income that does not run dry with your wells.' },
  { page: 'Clean energy', when: g => g.year >= 1985 && (earned(g) > 5e6 || g.year >= 2030), builds: ['wind', 'seawind', 'solar', 'battery', 'ccs'], say: 'Wind and sun earn steadily and never run dry.' },
];
export function start(g) { g.brought = 0; g.steps = true; g.opened = []; }
export const isOpen = (g, page) => !g.steps || !STAGES.some(s => s.page === page) || g.opened.includes(page);
export const canSee = (g, key) => { const s = STAGES.find(s => s.builds?.includes(key)); return !s || isOpen(g, s.page) || g.nodes.some(n => n.key === key); };
export function day(g) {
  if (!g.opened) return; g.brought += g.earned.at(-1) || 0;
  for (const s of STAGES) if (!g.opened.includes(s.page) && s.when(g)) { g.opened.push(s.page); if (g.steps) tell(g, 'good', `New: ${s.page.toLowerCase()}`, s.build ? s.say : `${s.say} Open Company and tap ${s.page}.`); break; }   // one a day at most
}
export const waiting = g => g.steps ? STAGES.filter(s => !g.opened.includes(s.page)).length : 0;
