// Scanning gear, in the order it came in real life. Each scan has a ladder of steps. A step arrives by its date, or
// earlier through research, and then the company buys it once. Costs and days are multiples of the figures in SURVEYS.
import { SURVEYS } from './data.js';
import { cost, can, arrives, pay, tell } from './money.js';

// sigma: error in depth, metres. fall: how fast the picture fades to the side of a line. noise: speckle in the picture.
// past: it is done on a computer to echoes already recorded, so old scans gain too.
export const GEAR = {
  walk: [
    { id: 'feet', name: 'On foot', from: 1900, cost: 1, days: 14, text: 'A geologist walks the ground with a hammer and a map.', how: 'Some traps leak. Oil that reaches the surface leaves a black stain or a film on a creek, and says there is oil somewhere below, though not always straight below.' },
    { id: 'airphoto', name: 'Air photos', from: 1925, price: 40e3, cost: 1, days: 12, text: 'Folds stand out from a plane, so the crew walks straight to them.', gain: 'Two days quicker.' },
    { id: 'satellite', name: 'Sharp satellite pictures', from: 1999, price: 120e3, cost: .7, days: 8, text: 'Pictures from orbit show stained soil and long folds before anyone leaves the office.', gain: 'Eight days in place of twelve, and 30% cheaper.' },
  ],
  grav: [
    { id: 'torsion', name: 'Torsion balance', from: 1922, cost: 1.3, days: 26, text: 'Two weights on a thin wire twist towards heavy rock. Each reading takes hours.', how: 'Dense rock underneath pulls a tiny bit harder than light rock. The picture is blurry because everything below adds together.' },
    { id: 'spring', name: 'Spring gravity meter', from: 1935, price: 60e3, cost: 1, days: 15, text: 'A weight on a very fine spring gives a reading in minutes.', gain: 'About ten days quicker, and cheaper.' },
    { id: 'airgrav', name: 'Gravity from a plane', from: 1999, price: 250e3, cost: .6, days: 6, text: 'A plane flies low lines with meters that ignore its own bumps.', gain: 'Six days in place of fifteen, and 40% cheaper.' },
  ],
  s2d: [
    { id: 'dynamite', name: 'Dynamite', from: 1927, cost: 1.25, days: 22, sigma: 44, fall: .26, noise: .55, text: 'Small charges in shallow holes, and echoes drawn by a pen on paper.', how: 'A small charge in a shallow hole sends sound down, and each change of rock sends some back. The time it takes gives the depth.' },
    { id: 'shaker', name: 'Shaker trucks', from: 1961, price: 300e3, cost: 1, days: 15, sigma: 44, fall: .26, noise: .48, text: 'Heavy trucks press a plate on the ground and shake it. No holes and no blasting.', gain: 'A week quicker, and a fifth cheaper.', how: 'Heavy trucks shake the ground and thousands of microphones record the echoes. Each change of rock sends some sound back. The time it takes gives the depth.' },
    { id: 'digital', name: 'Added-up echoes', from: 1967, price: 500e3, cost: 1, days: 14, sigma: 26, fall: .17, noise: .3, text: 'Each spot is heard from many places, and a computer adds the echoes up. Noise cancels out.', gain: 'A clearer picture that can be trusted further to each side of a line.' },
    { id: 'nodes', name: 'Wireless recorders', from: 2010, price: 900e3, cost: .75, days: 9, sigma: 20, fall: .1, noise: .16, text: 'Thousands of small boxes with no cables, so far more of them can be laid out.', gain: 'Five days quicker, a quarter cheaper, and good odds much further from each line.' },
  ],
  s3d: [
    { id: 'cube', name: 'First 3D', from: 1985, cost: 1, days: 35, sigma: 11, text: 'A tight grid of lines, joined by a computer into one solid picture.' },
    { id: 'repeat', name: 'Repeat scans', from: 1995, price: 800e3, cost: 1, days: 35, sigma: 11, past: true, again: true, text: 'The same field is scanned again after some years of pumping. What changed is where the oil has moved.', gain: 'You know much better how much is left in fields you pump and have scanned in 3D.' },
    { id: 'wave', name: 'Full echo matching', from: 2010, price: 1.2e6, cost: 1, days: 28, sigma: 7, past: true, again: true, text: 'A computer guesses the rock, works out the echoes it would give, and corrects the guess until they match.', gain: 'Depths within about 7 m in place of 11 m, in old scans too, and a week quicker.' },
    { id: 'ai', name: 'Trained computer pictures', from: 2019, price: 2e6, cost: .9, days: 18, sigma: 7, past: true, again: true, sharp: true, text: 'A computer that has seen thousands of fields checks every bright spot.', gain: 'It throws out about half of the false bright spots, in old scans too.' },
  ],
};
export const STEPS = Object.fromEntries(Object.values(GEAR).flatMap(L => L.map(s => [s.id, s])));
const had = { walk: 1, grav: 1, s2d: 2, s3d: 0 };   // what a scan was shot with before there was any of this
export const level = (g, key) => g.gear?.[key] ?? had[key];
// What the company scans with today, and what one scan is as good as.
export const kitFor = (g, key) => GEAR[key]?.[level(g, key)] || { cost: 1, days: SURVEYS[key].days, how: SURVEYS[key].how };
export const howOf = (g, key) => { const L = GEAR[key]; if (!L) return SURVEYS[key].how; for (let k = level(g, key); k >= 0; k--) if (L[k].how) return L[k].how; return SURVEYS[key].how; };
export const shotWith = (g, s) => { const L = GEAR[s.key], now = L[level(g, s.key)]; return now.past ? now : L[s.gear ?? had[s.key]]; };
export const nextGear = (g, key) => GEAR[key][level(g, key) + 1] || null;
export const gearCost = (g, s) => cost(g, s.price);

// A new company hires what was normal some years back. The latest gear is for it to buy.
export function start(g) { g.gear = {}; for (const key in GEAR) { let n = 0; GEAR[key].forEach((s, k) => { if (k && s.from <= g.year - 31) n = k; }); g.gear[key] = n; } }
export function buy(g, id) {
  const key = Object.keys(GEAR).find(k => nextGear(g, k)?.id === id), s = key && STEPS[id]; if (!s) return 'You cannot buy that yet';
  if (!can(g, key, SURVEYS[key])) return `${SURVEYS[key].name} has not arrived yet`; if (!can(g, id, s)) return `This arrives in ${arrives(g, id, s)}`; const c = gearCost(g, s); if (c > g.cash) return 'Not enough cash';
  pay(g, c, 'Scans'); (g.gear ||= { ...had })[key] = level(g, key) + 1; return null;
}
export function day(g) {
  if (g.day % 365 !== 1 || g.day < 300) return;
  for (const key in GEAR) { const s = nextGear(g, key); if (s && arrives(g, s.id, s) === g.year) tell(g, 'good', `New for scanning: ${s.name.toLowerCase()}`, `${s.text} ${s.gain} It costs ${Math.round(gearCost(g, s)).toLocaleString('en-GB')} dollars, once. Open Scan to buy it.`); }
}
