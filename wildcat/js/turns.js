// Turning points: the large shocks that make and break oil companies. They come at random, years apart, after a sign that
// is right about three times in four. You choose how to get ready. g.turn = { next, key, phase, ask, ends, hit, choice }.
import { own } from './rng.js';
import { cost, pay, earn, tell, lv } from './money.js';

// price: how far each good moves, as a power of e. days: how long it lasts. The best answer depends on which way it goes.
export const TURNS = {
  glut: { name: 'The great glut', sign: 'A giant field has been found far away, and its owners want to pump as fast as they can.', what: 'Oil is pouring onto the market and nobody needs it all. Tanks are full from coast to coast.', why: 'When everyone pumps to pay their debts, each new barrel makes all the others worth less.', price: { oil: -.75, gas: -.2 }, days: [420, 700] },
  embargo: { name: 'The taps are closed', sign: 'Large producers are arguing with their buyers, and some talk of selling nothing at all.', what: 'Several of the largest producers have stopped selling. Drivers queue for petrol and buyers pay whatever is asked.', why: 'People cannot stop driving overnight, so even a small shortage makes the price jump.', price: { oil: .75, gas: .35, coal: .25 }, days: [350, 600] },
  crash: { name: 'The banks are falling', sign: 'A large bank has stopped paying out, and others will not lend to each other.', what: 'Banks are closing, factories stand still, and the world burns less of everything.', why: 'Factories and trucks burn most of the oil. When they stop, so does demand.', price: { oil: -.55, gas: -.35, copper: -.4, coal: -.25, gold: .25 }, slump: -.1, days: [380, 620] },
  shale: { name: 'Everyone learns a new trick', from: 1930, sign: 'Small companies have found a way to get oil out of rock that was thought useless.', what: 'Thousands of new wells are pumping where nobody thought there was oil. The price is sliding month after month.', why: 'New ways of drilling turn poor rock into good rock all at once, and a flood of small wells is hard to stop.', price: { oil: -.5, gas: -.6 }, days: [450, 750] },
  war: { name: 'War among the producers', sign: 'Soldiers are gathering on the border between two large oil countries.', what: 'Fighting has shut fields and pipelines, and ships will not sail near them.', why: 'Much of the world\'s oil passes through a few narrow places. A war near one of them is felt everywhere.', price: { oil: .55, gas: .3, gold: .2, uranium: .15 }, days: [280, 520] },
  boom: { name: 'The world wants everything', sign: 'Factories in fast-growing countries are ordering more steel and fuel than ever before.', what: 'Demand has run ahead of what anybody can pump or dig.', why: 'A new field takes five to ten years to build, so a sudden wish for more can only push the price up.', price: { oil: .5, gas: .35, copper: .45, coal: .35, lithium: .35 }, slump: .06, days: [420, 700] },
  still: { name: 'The world stays at home', from: 1915, sign: 'A new sickness is closing towns in one country after another.', what: 'The roads are empty. Oil has lost a fifth of its buyers within weeks.', why: 'Most oil is burned to move people about. When they stop, there is nowhere to put it.', price: { oil: -.85, gas: -.25, gold: .2 }, slump: -.12, days: [220, 380] },
};
const earning = g => Math.max(cost(g, 1500), g.earned.slice(-60).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(60, g.earned.length)));
// The ways to get ready. Each has a price and a time when it is wrong.
export const PLANS = {
  cover: { name: 'Insure the price', cost: g => earning(g) * 28, text: 'If oil falls, you are paid most of what you lose on each barrel. If it rises, the money is gone.' },
  bet: { name: 'Buy tanks full of oil', cost: g => earning(g) * 45, text: 'You sell it when the shock has come. If the price jumps you gain a lot. If it falls you lose a lot.' },
  save: { name: 'Cut back now', cost: () => 0, text: 'Smaller crews and less paint: work costs 15% less for a year and a half, but accidents grow more likely.' },
  wait: { name: 'Change nothing', cost: () => 0, text: 'It costs nothing. Signs like this are wrong about one time in four.' },
};
export function start(g) { g.turn = null; g.cover = null; }
export function choose(g, key) {
  const T = g.turn, P = PLANS[key]; if (!T?.ask || !P) return 'There is nothing to decide'; const c = P.cost(g); if (c > g.cash) return 'Not enough cash'; if (c) pay(g, c, 'Price cover'); T.ask = false; T.choice = key; T.paid = c; T.at = g.price.oil / lv(g);
  if (key === 'cover') g.cover = { ref: g.price.oil / lv(g), ends: g.day + 700 }; if (key === 'save') { g.effects.push({ id: g.next++, kind: 'cost', by: .85, from: g.day, ends: g.day + 540, name: 'Smaller crews' }); g.wear = Math.min(1, (g.wear ?? .4) + .18); } return null;
}
export const seen = g => { if (g.turn) g.turn.show = false; return null; };
export function day(g) {
  const r = own(g, 303);
  if (!g.rand || g.over) return;
  if (g.cover) { const lost = g.cover.ref * lv(g) - g.price.oil; if (lost > 0) earn(g, lost * .7 * (g.flow?.sold?.oil || 0), 'Price cover'); if (g.day >= g.cover.ends) { g.cover = null; tell(g, 'info', 'Your price insurance has ended', 'You are open to the market again.'); } }
  const T = g.turn ||= { next: g.day + r.int(450, 1000), key: null }; if (T.key == null) {
    if (g.day < T.next) return; const L = Object.keys(TURNS).filter(k => k !== T.last && g.year >= (TURNS[k].from || 0)), key = r.pick(L); Object.assign(T, { key, phase: 'sign', ask: true, day: g.day, hits: g.day + r.int(50, 110), real: r() < .75, choice: null, paid: 0, show: false }); tell(g, 'info', 'Something is coming', TURNS[key].sign); return;
  }
  const E = TURNS[T.key];
  if (T.phase === 'sign') {
    if (g.day < T.hits) return; T.ask = false;
    if (!T.real) { if (T.choice === 'bet') earn(g, T.paid * .92, 'Price cover'); tell(g, 'info', 'It blew over', `${E.sign} In the end, nothing came of it.${T.choice === 'bet' ? ' You sold the oil in your tanks again and lost a little.' : ''}`); return done(g, r); }
    const size = r.in(.8, 1.15), ends = g.day + r.int(...E.days); for (const k in E.price) g.effects.push({ id: g.next++, kind: 'price', good: k, by: E.price[k] * size, from: g.day, ends, name: E.name }); if (E.slump) g.effects.push({ id: g.next++, kind: 'slump', by: E.slump * size, from: g.day, ends, name: E.name });
    if (T.choice === 'bet') { const v = T.paid * Math.exp(E.price.oil * size * 1.35); earn(g, v, 'Price cover'); T.won = v - T.paid; } g.turned2 = (g.turned2 || 0) + 1;
    Object.assign(T, { phase: 'hit', ends, show: true }); tell(g, E.price.oil > 0 ? 'good' : 'bad', E.name, E.what); return;
  }
  if (g.day >= T.ends) { tell(g, 'info', 'Things are settling down', `${E.name} is over, and prices are on their way back to normal.`); done(g, r); }
}
function done(g, r) { g.turn = { next: g.day + r.int(600, 1700), key: null, last: g.turn.key }; }
