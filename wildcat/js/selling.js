// Selling crude: when to sell and when to wait, who carries it, and people who turn up at the tanks with cash.
// g.sell = { on, floor: lowest price in dollars, by: 'auto' | 'trucks' | 'collect', yes: take good offers by itself, caller, dealt, quiet }
import { earn, tell } from './money.js';
import { contractFor } from './trade.js';
import { hash, clamp } from './rng.js';

export const COLLECT = { part: .88, cap: 500 };   // buyers who fetch it themselves pay this share of the market price, for up to so many barrels a day from each tank
export const BY = { auto: { name: 'Best price', text: 'Each day the oil goes whichever way leaves you more.' }, trucks: { name: 'My trucks', text: 'You pay for the drive and get the full price at the far end.' }, collect: { name: 'They collect', text: 'Buyers fetch it from your tank. They pay less, and you pay no trucks.' } };
export function start(g) { g.sell = { on: true, floor: 0, by: 'auto', yes: false, caller: null, dealt: 0, last: 0, waiting: false }; }
export const holding = g => !!g.sell && (!g.sell.on || g.price.oil < g.sell.floor);
// A pipeline with a contract at the far end keeps flowing, so that a pause never breaks a promise.
export const shutPipe = (g, p) => p.kind === 'oil' && p.to[0] === 'b' && holding(g) && !contractFor(g, +p.to.slice(1), 'oil');
export const tanks = g => g.nodes.filter(n => n.key === 'tank' && !(n.ready > g.day));
export const stored = g => tanks(g).reduce((a, n) => a + (n.stock || 0), 0);

const WHO = ['a road builder who needs tar', 'a farm co-op', 'a small refinery', 'a power station', 'a shipping line', 'an army quartermaster', 'a paint factory', 'a trader with ten empty trucks'];
export function call(g, q, part) { g.sell.caller = { id: g.next++, who: WHO[Math.floor(hash(g.day, 7, g.seed) * WHO.length)], q: Math.round(q / 10) * 10, price: g.price.oil * part, till: g.day + 10, asked: false }; }
export function accept(g) { const c = g.sell.caller; if (!c) return 'They have gone'; let need = Math.min(c.q, stored(g)); if (need < 1) return 'Your tanks are empty'; const got = need; for (const n of tanks(g)) { const t = Math.min(need, n.stock || 0); n.stock -= t; need -= t; } earn(g, got * c.price, 'Sold at the gate'); g.sell.dealt++; g.sell.caller = null; return null; }
export function haggle(g) { const c = g.sell.caller; if (!c) return 'They have gone'; if (c.asked) return 'They will not go any higher'; c.asked = true; if (hash(c.id, g.day, g.seed + 3) < .55) { c.price *= 1.07; return null; } g.sell.caller = null; return 'They shook their head and drove off'; }
export function refuse(g) { g.sell.caller = null; return null; }
export function day(g) {
  const S = g.sell; if (!S) return; const wait = holding(g), full = tanks(g).length && stored(g) > tanks(g).length * 9000 * .97;
  if (wait !== S.waiting) { S.waiting = wait; if (S.on && S.floor) tell(g, 'info', wait ? 'Selling has paused' : 'Selling again', wait ? `Oil has dropped under your lowest price of $${S.floor}. Your oil goes into the tanks and waits.` : `Oil is back above $${S.floor}, so your oil is on the move.`); }
  if (wait && full && !S.said) { S.said = true; tell(g, 'bad', 'Your tanks are full', 'You are not selling, so the wells must hold back. Sell, or build another tank.'); } if (!full) S.said = false;
  if (S.caller && (S.caller.till <= g.day || stored(g) < 50)) S.caller = null;
  if (!S.caller && !g.lesson && g.day - S.last > 12 && stored(g) > 500 && hash(g.day, 21, g.seed) < .06) {
    S.last = g.day; call(g, clamp(stored(g) * (.4 + hash(g.day, 22, g.seed) * .6), 300, 6000), .9 + hash(g.day, 23, g.seed) * .28); const c = S.caller;
    if (S.yes && c.price >= g.price.oil && c.price >= S.floor) { const t = `${c.who[0].toUpperCase() + c.who.slice(1)} took ${c.q.toLocaleString('en-GB')} barrels at $${c.price.toFixed(2)}.`; accept(g); tell(g, 'good', 'Sold at the gate', t); }
    else tell(g, 'good', 'Someone wants to buy your oil', `At your gate: ${c.who}. They offer $${c.price.toFixed(2)} a barrel for ${c.q.toLocaleString('en-GB')} barrels, and will carry it away themselves. Open Company and tap Selling.`, tanks(g)[0]?.i);
  }
}
export const collectPrice = g => g.price.oil * COLLECT.part;
