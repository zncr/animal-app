// Lobbying, which is legal, and spying and rumours, which are not. Being caught costs money and trust.
import { cost, pay, tell } from './money.js';
import { rng, hash, clamp } from './rng.js';
import { blockName, blockOf } from './geology.js';
import { nameOf, blocksOf, centre } from './rivals.js';

export const MOVES = {
  land:   { name: 'Cheaper leases', kind: 'lobby', price: 600e3, days: 540, odds: .65, text: 'Ask for lower lease prices in the oil fields. If it works, all your leases cost 20% less for 18 months.' },
  carbon: { name: 'A slower carbon price', kind: 'lobby', from: 2005, price: 900e3, days: 720, odds: .5, text: 'If it works, you pay 30% less for carbon for two years. Cities will like you a little less.', trust: -1 },
  green:  { name: 'Help for clean energy', kind: 'lobby', from: 1985, price: 700e3, days: 720, odds: .6, text: 'If it works, wind, solar and batteries cost you 15% less to build for two years.' },
  spy:    { name: 'Copy a scan', kind: 'dirty', price: 350e3, risk: .22, rival: true, text: 'Pay someone inside to copy a 3D scan of one of their blocks. You keep what it shows.' },
  rumour: { name: 'Spread a rumour', kind: 'dirty', price: 180e3, risk: .3, rival: true, text: 'Whisper that their reserves are poor. Their share price drops for some months.' },
};
export function start(g) { g.favours = {}; g.sly = { last: -999, caught: 0, n: 0 }; }
export const has = (g, key) => (g.favours?.[key] || 0) > g.day;
export const price = (g, key) => cost(g, MOVES[key].price) * (1 + .5 * (g.sly?.caught || 0) * (MOVES[key].kind === 'dirty' ? 1 : .3));
// Each time you are caught, people watch you more closely.
export const risk = (g, key) => clamp(MOVES[key].risk * (1 + .35 * g.sly.caught) * ({ gentle: .6, brutal: 1.4 }[g.harsh] || 1), 0, .85);
export function make(g, key, who) {
  const M = MOVES[key], c = price(g, key); if (c > g.cash) return 'Not enough cash'; if (g.year < (M.from || 0)) return `Nobody talks about this before ${M.from}`;
  if (M.kind === 'lobby' && has(g, key)) return 'You already have this'; if (g.day - g.sly.last < 60) return 'Lie low for a while. Try again in a couple of months';
  const f = M.rival ? g.firms[who - 2] : null; if (M.rival && f?.state !== 'up') return 'Choose a company that is still in business'; const land = key === 'spy' ? blocksOf(g, who).filter(b => !g.surveys.some(s => s.key === 's3d' && blockOf(s.i) === b)) : []; if (key === 'spy' && !land.length) return 'They have no land you could learn about';
  g.sly.last = g.day; const r = rng(Math.floor(hash(g.day, ++g.sly.n, g.seed) * 1e9)); pay(g, c, 'Influence');
  if (M.kind === 'lobby') {
    if (r() > M.odds) { tell(g, 'info', `${M.name}: turned down`, 'The minister listened politely and changed nothing. The money is spent.'); return null; }
    g.favours[key] = g.day + M.days; if (M.trust) g.trust = Math.max(-5, (g.trust || 0) + M.trust); tell(g, 'good', `${M.name}: agreed`, `It lasts for ${Math.round(M.days / 30)} months.`); return null;
  }
  const caught = r() < risk(g, key), n = nameOf(g, who);
  if (key === 'spy') { const b = r.pick(land); g.surveys.push({ id: g.next++, key: 's3d', i: centre(b), dir: 'x', starts: g.day, ends: g.day, stolen: true }); tell(g, 'good', `A scan of block ${blockName(b)} has arrived`, `It was made by ${n}. Look at the block to see what they know.`, centre(b)); }
  else { f.mood *= .78; tell(g, 'good', `People are talking about ${n}`, 'Investors are nervous and its shares are falling.', f.i); }
  if (caught) { const fine = cost(g, 1.1e6) * r.in(.6, 1.5) * (1 + g.sly.caught * .5); g.sly.caught++; pay(g, fine, 'Influence'); g.trust = Math.max(-5, (g.trust || 0) - 2); if (g.you) g.you.mood *= .85; f.mood = Math.min(1.15, f.mood * 1.15); tell(g, 'bad', `Caught ${key === 'spy' ? 'spying on' : 'lying about'} ${n}`, `The court fined you $${Math.round(fine).toLocaleString('en-GB')}. Cities trust you less, and your own shares have dropped.`); }
  return null;
}
