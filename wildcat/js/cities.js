// Cities: people, how well supplied they are, local prices, and contracts.
// g.cities[k] belongs to buyer k: { people, start, others: share of each good that other companies bring, local: price
// against the market, got: what you bring, smoothed over a month, grow: growth a year, reach }.
import { WANT, GOODS, HARSH_RULES } from './data.js';
import { hash, clamp } from './rng.js';
import { X, Y } from './geology.js';
import { earn, pay, tell, outputDay } from './money.js';
import { wants, bid, room, contractFor } from './trade.js';

export const CITY_GOODS = Object.keys(WANT), OPEN = 3;   // OPEN: most contracts you can have running
// The price a city settles at when this share of its need is met. Short means dear, flooded means cheap.
export const settle = s => clamp(s < 1 ? 1 + .75 * (1 - s) : 1 - 1.4 * (s - 1), .55, 1.6);
export function start(g) {
  g.cities = {}; g.contracts = []; g.trust = 0; const size = g.era === 'wild' ? .4 : 1;   // towns were smaller in 1900
  g.world.buyers.forEach((b, k) => { if (b.key !== 'city') return; const c = g.cities[k] = { people: b.people * size, start: b.people * size, others: {}, local: {}, got: {}, rival: 0, grow: 0, reach: +(.64 + .22 * hash(k, 99, g.seed)).toFixed(3) };   // reach: the most that others can bring to a place this far out
    CITY_GOODS.forEach((good, n) => { c.others[good] = +(c.reach - .12 * hash(k, n, g.seed)).toFixed(3); c.local[good] = settle(c.others[good]); c.got[good] = 0; }); });
}
export function day(g, r) {
  outputDay(g);
  for (const k in g.cities) {
    const c = g.cities[k], b = g.world.buyers[k], sent = g.flow?.bought[k] || {}; let met = 0, n = 0;
    if (g.day % 30 === 1) c.rival = g.wells.filter(w => w.owner > 1 && w.state === 'flowing' && g.world.traps[w.comp.trap].type === 'gas' && Math.hypot(X(w.i) - X(b.i), Y(w.i) - Y(b.i)) < 50).reduce((a, w) => a + (w.rate || 0) * .3, 0);   // rivals nearby pipe some gas in
    for (const good of CITY_GOODS) {
      c.got[good] += ((sent[good] || 0) - c.got[good]) / 30; const D = wants(g, b, good); if (D < .005) continue;
      const s = supply(g, k, good, D); if (good !== 'oil') { met += Math.min(1, s); n++; }
      c.local[good] += (settle(s) - c.local[good]) / 40;
      // Others come where prices are high and leave where they are low.
      const p = c.local[good]; c.others[good] = clamp(c.others[good] + (p > 1.14 ? .0004 : p < .92 ? -.0008 : 0), .35, c.reach);
    }
    c.met = n ? met / n : 1; c.grow = clamp((c.met - .72) * .1, 0, .025); c.people *= 1 + c.grow / 365;
  }
  contractsDay(g, r);
}
// Share of the need that is met, by you, by others and by rivals close by.
export function supply(g, k, good, D = wants(g, g.world.buyers[k], good)) { const c = g.cities[k]; return D < .005 ? 1 : c.others[good] + (c.got[good] + (good === 'gas' ? c.rival : 0)) / D; }

// ---- Contracts ----
const PLACES = { city: ['petrol', 'diesel', 'heating', 'gas', 'power', 'plastics', 'oil'], refinery: ['oil'], gasline: ['gas'] }, FIRST = { oil: 120, gas: 700, petrol: 90, diesel: 80, heating: 80, plastics: 3, power: 40 };
const neat = q => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(q)) - 1)); return Math.max(1, Math.round(q / p) * p); };
export const offers = g => (g.contracts || []).filter(c => c.state === 'offer'), open = g => (g.contracts || []).filter(c => c.state === 'open');
const made = (g, good) => Object.values(g.flow?.bought || {}).reduce((a, b) => a + (b[good] || 0), 0);
export function makeOffer(g, r, k, good) {
  const b = g.world.buyers[k], p = bid(g, b, good), space = room(g, b, good); if (!(p > 0) || space < 1 || contractFor(g, k, good) || offers(g).some(c => c.b === k && c.good === good)) return null;
  const now = made(g, good), amount = neat(Math.min(space * r.in(.4, .8), now > FIRST[good] * .5 ? now * r.in(.35, .9) : FIRST[good] * r.in(.7, 1.5))), months = r.pick([6, 9, 12, 18, 24]);
  const price = p * r.in(1.03, 1.14), c = { id: g.next++, state: 'offer', b: +k, good, amount, months, price, fine: price * .35 * HARSH_RULES[g.harsh].size ** .7, wait: now > amount ? 30 : good === 'oil' || good === 'gas' ? 150 : 240, until: g.day + 45, got: 0, due: 0, misses: 0, paid: 0 };
  g.contracts.push(c); return c;
}
function contractsDay(g, r) {
  g.contracts = g.contracts.filter(c => c.state === 'open' || c.until > g.day);
  if (g.day > 20 && offers(g).length < 4 && r() < (1 + .12 * g.trust) / 32) {
    const all = []; g.world.buyers.forEach((b, k) => { for (const good of PLACES[b.key] || []) if (b.takes[good]) for (let n = made(g, good) > 0 ? 5 : good === 'oil' ? 2 : 1; n > 0; n--) all.push([k, good]); });
    const [k, good] = r.pick(all), c = makeOffer(g, r, k, good);
    if (c && made(g, good) > 0) tell(g, 'info', `${g.world.buyers[k].name} offers a contract`, `${qty(c)} a day of ${GOODS[good].name.toLowerCase()} for ${c.months} months at a fixed price. See Cities in the Company tool.`, g.world.buyers[k].i);
  }
  for (const c of open(g)) {
    const got = Math.min(c.amount, g.flow?.bought[c.b]?.[c.good] || 0); c.paid += got * c.price; if (g.day <= c.starts) continue;
    c.got += got; c.due += c.amount; const place = g.world.buyers[c.b].name, last = g.day >= c.ends; if (c.due < c.amount * 30 - .01 && !last) continue;
    const short = c.due - c.got, ok = short <= c.due * .05; c.got = c.due = 0;
    if (ok) c.misses = 0; else { const bill = short * c.fine; c.misses++; g.trust = Math.max(-5, g.trust - 1); pay(g, bill, 'Contract fines'); tell(g, 'bad', `You fell short in ${place}`, `${Math.round(short).toLocaleString('en-GB')} ${GOODS[c.good].units} of ${GOODS[c.good].name.toLowerCase()} did not arrive this month. The fine is $${Math.round(bill).toLocaleString('en-GB')}.${c.misses === 2 ? ' One more bad month and they will end the contract.' : ''}`, g.world.buyers[c.b].i); }
    if (last || c.misses > 2) { c.state = 'done'; c.until = 0; if (c.misses < 3) { g.trust = Math.min(10, g.trust + (ok ? 1 : 0)); tell(g, 'good', `Contract with ${place} finished`, `You were paid $${Math.round(c.paid).toLocaleString('en-GB')} for ${GOODS[c.good].name.toLowerCase()}. Word gets round, and buyers will come to you a little more often.`); } else tell(g, 'bad', `${place} has ended your contract`, 'Three short months in a row. Other buyers have heard about it.'); }
  }
  g.contracts = g.contracts.filter(c => c.state !== 'done');
}
export const qty = c => `${c.amount.toLocaleString('en-GB')} ${GOODS[c.good].unit}`;
export function accept(g, id) {
  const c = offers(g).find(c => c.id === id); if (!c) return 'That offer has gone'; if (open(g).length >= OPEN) return `You can only run ${OPEN} contracts at once`;
  c.state = 'open'; c.starts = g.day + c.wait; c.ends = c.starts + c.months * 30; return null;
}
export function refuse(g, id) { g.contracts = g.contracts.filter(c => c.id !== id || c.state !== 'offer'); return null; }
