// Oil spills: the tag on the map, and the two questions, how to find it and who cleans it up.
import { LOOKS, CREWS, look, clean, later, alarms, alarmCost, ALARMS, lookCost, crewCost, crewDays, place, nameOf, SEEN } from '../spills.js';
import { big, fmt, dl } from '../kit.js';

const card = (act, id, name, c, text, off) => `<button data-do="${act}" data-v="${id}" ${off ? 'disabled' : ''}><span>${name}</span><span>${big(c)}</span><small>${text}</small></button>`;
const alarmCard = g => g.alarms || g.year < ALARMS ? '' : card('spillAlarm', '', 'Leak alarms on every pipe', alarmCost(g), 'Meters at both ends compare notes all day. This leak and every later one is found within a day.', alarmCost(g) > g.cash);
export default {
  scene: g => { const s = g.spill; return s && s.state !== 'lost' ? [{ i: s.i, text: s.state === 'clean' ? `Cleaning up: ${s.ends - g.day} days` : `Oil spill: ${fmt(s.bbl)} bbl`, cls: 'spillTag' }] : []; },
  dialog(g) {
    const s = g.spill; if (!s?.ask || g.over) return '';
    if (s.state === 'lost') return `<h2>Oil is going missing</h2><p>About ${fmt(s.rate)} barrels a day leave your wells and never arrive. That is ${big(s.rate * g.price.oil)} a day soaking into the ground somewhere.</p><p class="note">If somebody else finds it first, in about ${Math.max(1, SEEN - (g.day - s.day))} days, there is a fine.</p>
      <div class="cards">${Object.entries(LOOKS).filter(([, L]) => g.year >= L.from).map(([k, L]) => card('spillLook', k, `${L.name}, ${L.days} ${L.days === 1 ? 'day' : 'days'}`, lookCost(g, k), L.text, lookCost(g, k) > g.cash)).join('')}${alarmCard(g)}</div><div class="row"><button data-do="spillLater">Not now</button></div>`;
    const p = place(g, s); return `<h2>Oil spill ${p.near ? 'near' : 'in'} ${p.name}</h2><p>${nameOf(g, s.src)} has split. Any crew shuts it and mends it first, which takes 3 days, and then clears the ground.</p>${dl([['On the ground', `${fmt(s.bbl)} bbl`], s.rate > 0 && ['Still running out', `${fmt(s.rate)} bbl a day`]])}${p.near ? '<p class="note">People live close by, so it costs more and they are watching.</p>' : ''}
      <div class="cards">${Object.entries(CREWS).map(([k, C]) => card('spillClean', k, `${C.name}, ${crewDays(g, k)} days`, crewCost(g, k), C.text, crewCost(g, k) > g.cash && k !== 'small')).join('')}</div><div class="row"><button data-do="spillLater">Leave it for now</button></div>`;
  },
  DO: { spillLook: look, spillClean: clean, spillAlarm: alarms, spillLater: later },
};
