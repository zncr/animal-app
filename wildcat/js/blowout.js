// A well out of control. A gas kick that is not held, or a full blowout, becomes three quick choices.
// State is g.blow while it lasts: { w, step, hurt: people at risk, spill, bill, days, said: what happened so far }.
import { CASING } from './data.js';
import { rng, hash, clamp } from './rng.js';
import { cost, pay, tell } from './money.js';
import { skill } from './people.js';

// ends: the chance this stops it there and then. from: the year it was invented. lose: the hole is lost for good.
export const STEPS = [
  { title: 'Mud is overflowing', now: 'More mud is coming out of the hole than you pump in. Gas is on its way up, and you have minutes.', acts: [
    { key: 'shut', name: 'Shut the valves', from: 1922, ends: .55, cost: 25e3, days: 1, text: 'Heavy rams close round the pipe at the top.', how: 'The stack of valves on a well is called a blowout preventer. It holds the pressure in, but only if the steel casing below is strong enough.' },
    { key: 'mud', name: 'Pump heavier mud', ends: .4, cost: 70e3, days: 2, text: 'Its weight pushes the gas back, if it gets there in time.', how: 'A column of heavy mud weighs more than the gas can lift. Mixing it takes time, and the gas speeds up as it rises.' },
    { key: 'clear', name: 'Get the crew out first', ends: .12, cost: 15e3, days: 1, safe: true, text: 'Nobody gets hurt, but the gas keeps coming.', how: 'Gas spreads fast and one spark lights it. An empty rig can be replaced and people cannot.' } ] },
  { title: 'Gas is roaring out of the hole', now: 'The rig is shaking and oil is raining down. One spark would set it alight.', acts: [
    { key: 'cut', name: 'Cut the pipe and seal it', from: 1960, ends: .8, cost: 550e3, days: 6, lose: true, text: 'Steel blades slice through everything. You lose the hole.', how: 'Shear rams are two hardened blades that cut the drill pipe and close over it. The hole below is full of broken pipe afterwards, so it can never be used.' },
    { key: 'flare', name: 'Send the gas to a flare', ends: .3, cost: 60e3, days: 3, calm: true, text: 'Burn it safely to one side and buy some time.', how: 'A side pipe leads the gas away and burns it at a distance. The pressure drops a little and the fire is where you want it.' },
    { key: 'clear', name: 'Clear everyone away', ends: .1, cost: 20e3, days: 2, safe: true, text: 'Nobody gets hurt, but the spill grows.', how: 'With the crew gone nobody is fighting the well, so more oil reaches the ground and the water.' } ] },
  { title: 'The well is on fire', now: 'A pillar of flame stands over the site and can be seen from town. You have to choose how to end it.', acts: [
    { key: 'team', name: 'Call the fire specialists', ends: 1, cost: 1.9e6, days: 14, safe: true, text: 'They blow the flame out and cap the well. Dear, and it works.', how: 'A charge of explosives uses up the air around the flame for a moment. Before it can light again, the crew lowers a new valve onto the well.' },
    { key: 'relief', name: 'Drill a relief well', from: 1934, ends: 1, cost: 1.1e6, days: 45, lose: true, slow: true, safe: true, text: 'Cheaper and slower, and you lose this hole.', how: 'A second well meets the first one deep down, and cement is pumped in from below until the flow stops.' },
    { key: 'wait', name: 'Let it burn itself out', ends: 1, cost: 150e3, days: 25, lose: true, slow: true, spill: 2, text: 'Costs little today. The spill, the fine and the anger come later.', how: 'Wells sometimes choke themselves as the walls cave in. Until then everything around it is covered in oil and soot.' } ] },
];
const well = g => g.wells.find(w => w.id === g.blow.w);
export const acts = g => STEPS[g.blow.step].acts.filter(a => g.year >= (a.from || 0));
export const price = (g, a) => cost(g, a.cost, well(g).i);
export function odds(g, a) { if (a.ends === 1) return 1; const w = well(g); return clamp(a.ends * (a.key === 'shut' ? CASING[w.casing].bad < 1 ? 1.25 : .7 : a.key === 'mud' ? w.mud === 'heavy' ? 1.35 : w.mud === 'light' ? .75 : 1 : 1) + .15 * skill(g, 'boss') + (g.blow.calm ? .1 : 0), .05, .95); }

export function startBlow(g, w, step) {
  if (g.blow) return; g.blow = { w: w.id, step, day: g.day, calm: false, safe: false, spill: 0, bill: 0, days: 0, hurt: 0, said: [] };
  tell(g, 'bad', step ? `${w.name} has blown out` : `${w.name}: gas is rising fast`, STEPS[step].now, w.i);
}
// Chance that a gas kick gets away from the crew: basic casing and light mud make it likelier.
export const slips = (g, w) => .16 * CASING[w.casing].bad * (w.mud === 'light' ? 1.5 : w.mud === 'heavy' ? .5 : 1) * (1 - .6 * skill(g, 'boss')) * ({ gentle: .4, brutal: 1.8 }[g.harsh] || 1);
export function act(g, key) {
  const B = g.blow; if (!B) return 'Nothing is wrong at the moment'; const w = well(g), a = acts(g).find(a => a.key === key); if (!a) return 'That cannot be done yet'; const r = rng(Math.floor(hash(w.id * 31 + B.step, g.day, g.seed) * 1e9)), c = price(g, a), rough = { gentle: .5, brutal: 1.6 }[g.harsh] || 1;
  pay(g, c, 'Emergencies'); w.spent += c; B.bill += c; B.days += a.days; if (a.safe) B.safe = true; if (a.calm) B.calm = true; if (a.lose) B.lost = true;
  if (!B.safe && r() < .28 * rough * B.step) { B.hurt += r.int(1, 3); B.safe = true; }
  B.spill += (B.step * B.step * 350 + (a.slow ? a.days * 45 : 0)) * (a.spill || 1) * r.in(.6, 1.4) * (B.calm ? .6 : 1);
  const won = r() < odds(g, a); B.said.push({ name: a.name, won, how: a.how }); if (won) return end(g, w, rough); B.step++; return null;
}
function end(g, w, rough) {
  const B = g.blow, clean = cost(g, B.spill * 420 * rough, w.i), care = cost(g, B.hurt * 380e3 * rough); if (clean + care) { pay(g, clean + care, 'Emergencies'); w.spent += clean + care; } B.bill += clean + care;
  w.wait = (w.wait || 0) + B.days; if (B.lost) { w.blown = true; w.state = 'plugged'; w.open = false; w.wait = 0; } if (B.spill > 500) g.trust = Math.max(-5, (g.trust || 0) - (B.spill > 2500 ? 3 : 1));
  const bits = [`It cost $${Math.round(B.bill).toLocaleString('en-GB')} in all`, B.lost ? 'the hole is lost' : `drilling starts again in ${B.days} ${B.days === 1 ? 'day' : 'days'}`]; if (B.spill > 50) bits.push(`about ${Math.round(B.spill).toLocaleString('en-GB')} barrels were spilled`); if (B.hurt) bits.push(`${B.hurt} of the crew ${B.hurt > 1 ? 'were' : 'was'} hurt`);
  const text = bits.join(', ') + '.'; g.blew = { name: w.name, text, said: B.said, good: !B.hurt && B.spill < 500 }; tell(g, B.step ? 'bad' : 'good', `${w.name} is under control`, text, w.i); g.blow = null; return null;
}
// With nobody at the desk the crew does the first thing in the book.
export function day(g) { if (g.blow && g.day > g.blow.day + 1) act(g, acts(g)[0].key); }
