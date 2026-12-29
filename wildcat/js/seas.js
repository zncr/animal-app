// The world beyond the map: countries that buy fuel, the ships that take it there, the giants who sell there too,
// and the politics in between. State is in g.seas. An export port (a building) holds what waits to be shipped.
import { GOODS, WORLD_OIL } from './data.js';
import { clamp } from './rng.js';
import { pay, earn, tell, cost, curve } from './money.js';

// km: sailing distance. want: price against the world price. spot: barrels a day the open market there can take.
// via: narrow passages on the way. x, y: place on the small world map.
export const COUNTRIES = {
  vesland:  { name: 'Vesland', km: 2600, want: { oil: 1.1, petrol: 1.06, diesel: 1.08 }, spot: 26e3, via: [], x: 128, y: 62, like: 78, text: 'An old industrial neighbour. Close, steady and never generous.' },
  halvern:  { name: 'Halvern League', km: 4300, want: { oil: 1.13, petrol: 1.14, diesel: 1.12 }, spot: 34e3, via: [], x: 172, y: 40, like: 66, text: 'Rich and strict. Pays well for petrol and changes its rules often.' },
  karsk:    { name: 'Karsk Union', km: 6200, want: { oil: 1.0, petrol: 1.12, diesel: 1.1 }, spot: 22e3, via: ['narrows'], x: 236, y: 34, like: 38, text: 'Pumps plenty of its own oil but is short of refineries. Quarrels with everyone.' },
  tamaro:   { name: 'Tamaro Isles', km: 9400, want: { oil: 1.2, petrol: 1.17, diesel: 1.18 }, spot: 30e3, via: ['canal'], x: 300, y: 92, like: 62, text: 'Islands with no oil at all. Pays the most, a long way off.' },
  ondara:   { name: 'Ondara', km: 11800, want: { oil: 1.15, petrol: 1.07, diesel: 1.14 }, spot: 70e3, via: ['canal'], grow: 1.6, x: 270, y: 74, like: 52, text: 'A fast-growing giant that can take almost any cargo.' },
  qasira:   { name: 'Qasira', km: 8100, want: { oil: .8, petrol: 1.16, diesel: 1.1 }, spot: 14e3, via: ['canal'], x: 208, y: 86, like: 44, text: 'Leads the group of big oil producers. No use for your crude, but buys petrol.' },
  bravanna: { name: 'Bravanna', km: 5400, want: { oil: 1.12, petrol: 1.15, diesel: 1.2 }, spot: 16e3, via: [], x: 104, y: 122, like: 58, text: 'Mines and farms that run on diesel. Slow roads, fair prices.' },
};
export const HOME = { name: 'Home', x: 62, y: 66 };
export const PASSES = { canal: { name: 'the Meridian Canal', km: 6800, fee: 190e3 }, narrows: { name: 'the Karsk Narrows', km: 3100, fee: 0 } };   // km: the way round when closed
// Ships are hired for one trip, there and back. hold in barrels, day: hire. burn: tonnes of fuel a day at 14.9 knots, loaded.
// fill: days to pump a full cargo aboard, and again to pump it ashore.
export const SHIPS = {
  coaster: { name: 'Coastal tanker', from: 1900, hold: 30e3, day: 7e3, burn: 10, fill: .5, crew: 'Small and quick to fill. Dear for each barrel on a long trip.' },
  medium:  { name: 'Ocean tanker', from: 1925, hold: 120e3, day: 11e3, burn: 33, fill: .9, crew: 'Four times the load for about twice the price.' },
  large:   { name: 'Supertanker', from: 1966, hold: 480e3, day: 34e3, burn: 46, fill: 1.5, crew: 'By far the cheapest for each barrel, if you can fill it.' },
};
// The giants. size: world output in thousand barrels a day. fight: how readily they cut prices to push you out.
export const GIANTS = [
  { name: 'Continental Petroleum', size: 3000, fight: .8, home: 'halvern', text: 'The largest with private owners. Answers newcomers with price wars.' },
  { name: 'Qasira National', size: 9600, fight: .5, home: 'qasira', text: 'The largest of all, and owned by the state. Its taps move the world price.' },
  { name: 'Karskneft', size: 3900, fight: .6, home: 'karsk', text: 'State owned, and as moody as its government.' },
  { name: 'Royal Vesland Oil', size: 1800, fight: .35, home: 'vesland', text: 'Careful and well connected.' },
  { name: 'Ondara Star', size: 2600, fight: .55, home: 'ondara', text: 'Young, and growing faster than the rest.' },
];
export const CARGO = ['oil', 'petrol', 'diesel'].filter(k => GOODS[k]);
export const STORE = 500e3;   // barrels of each fuel a port can hold

export function start(g) {
  g.seas = { ships: [], land: {}, shut: {}, giants: GIANTS.map(o => ({ size: o.size })), sent: 0, sold: 0, year: 0, last: 0, orders: [], safe: true, log: [] };
  for (const [k, c] of Object.entries(COUNTRIES)) g.seas.land[k] = { like: c.like, duty: .03, move: Object.fromEntries(CARGO.map(q => [q, 0])), ban: 0, war: 0, yours: 0 };
}
export const ports = g => g.nodes.filter(n => n.key === 'port' && !(n.ready > g.day));
export const stock = (g, good) => ports(g).reduce((a, n) => a + (n.store?.[good] || 0), 0);
export const KNOT = 44.45;   // km a day
export const PACES = { slow: { name: 'Slow', by: .8 }, normal: { name: 'Normal', by: 1 }, fast: { name: 'Fast', by: 1.15 } };
// Pushing a hull through water takes power that grows with the cube of its speed. Old engines wasted far more of their fuel.
const age = g => clamp((g.year - 1900) / 80, 0, 1), knots = (g, pace) => (7.4 + 7.5 * age(g)) * PACES[pace].by, burning = (g, S, kn) => S.burn * (kn / 14.9) ** 3 * (1 + 4 * (1 - age(g)));
export const fuelPrice = g => g.price.oil * 5.3;   // a tonne of ship's fuel
const grown = (g, c) => clamp(.25 + (g.year - 1900) / 100, .25, 1.4) * (c.grow ? .4 + c.grow * clamp((g.year - 1950) / 75, 0, 1) : 1);

// What a barrel fetches on arrival, after duty. A big cargo pushes the price down as it is sold.
export function offer(g, k, good, q = 0) { const c = COUNTRIES[k], s = g.seas.land[k], press = q / (c.spot * grown(g, c) * 60) * .2; return g.price[good] * c.want[good] * Math.max(.3, 1 + s.move[good] - press) * (1 - s.duty); }
export function trip(g, k, ship, good, q, pace = 'normal') {
  const c = COUNTRIES[k], S = SHIPS[ship], round = c.via.filter(v => g.seas.shut[v] > g.day), km = c.km + round.reduce((a, v) => a + PASSES[v].km, 0), kn = knots(g, pace), sail = km / (kn * KNOT), port = .5 + S.fill * Math.min(1, q / S.hold), days = Math.ceil(sail + 2 * port), burn = burning(g, S, kn), tonnes = burn * sail * 1.75, open = c.via.filter(v => !round.includes(v));
  const rent = cost(g, S.day * 2 * (sail + port)), fees = cost(g, open.reduce((a, v) => a + PASSES[v].fee * S.hold / 120e3, 0)), fuel = tonnes * fuelPrice(g), hire = rent + fees + fuel, risk = .004 + (g.seas.land[k].war > g.day ? .05 : 0) + (g.seas.land[k].like < 25 ? .02 : 0), cover = g.seas.safe ? q * g.price[good] * risk * 1.5 : 0;
  const each = offer(g, k, good, q), here = g.price[good]; return { km, days, sail, port, kn, burn, tonnes, rent, fees, fuel, hire, cover, risk, each, round, income: each * q, profit: each * q - hire - cover, gain: each - (hire + cover) / Math.max(1, q) - here };
}
export function send(g, k, ship, good, amount = Infinity, pace = 'normal') {
  const S = SHIPS[ship], c = COUNTRIES[k], s = g.seas.land[k]; if (!ports(g).length) return 'Build an export port by the sea first'; if (g.year < S.from) return `These ships arrive in ${S.from}`;
  if (s.ban > g.day) return `Trade with ${c.name} is banned for now`; const q = Math.min(S.hold, stock(g, good), amount); if (q < S.hold * .25) return `Too little ${GOODS[good].name.toLowerCase()} in port. A ship sails at least a quarter full`;
  const t = trip(g, k, ship, good, q, pace); if (t.hire + t.cover > g.cash) return 'Not enough cash to hire the ship'; let left = q; for (const n of ports(g)) { const a = Math.min(left, n.store?.[good] || 0); if (a) { n.store[good] -= a; left -= a; } }
  pay(g, t.hire, 'Shipping'); if (t.cover) pay(g, t.cover, 'Insurance'); g.seas.ships.push({ id: g.next++, to: k, ship, good, q, left: g.day, lands: g.day + t.days, port: t.port, sail: t.sail, km: t.km, kn: t.kn, late: 0, safe: g.seas.safe, value: q * g.price[good], round: t.round.length > 0 }); g.seas.sent += q; return null;
}
// A standing order fills and sends a ship whenever there is enough in port.
export function order(g, k, ship, good, pace = 'normal') { if (g.seas.orders.some(o => o.good === good)) return `There is already an order for ${GOODS[good].name.toLowerCase()}`; if (g.year < SHIPS[ship].from) return `These ships arrive in ${SHIPS[ship].from}`; g.seas.orders.push({ id: g.next++, to: k, ship, good, pace }); return null; }
export function cancel(g, id) { g.seas.orders = g.seas.orders.filter(o => o.id !== id); return null; }
export const favourCost = g => cost(g, 650e3);
export function befriend(g, k) { const s = g.seas.land[k], c = favourCost(g); if (c > g.cash) return 'Not enough cash'; if (s.asked && g.day - s.asked < 180) return 'They have heard enough from you for now. Try again in a few months'; pay(g, c, 'Trade talks'); s.asked = g.day; s.like = Math.min(100, s.like + 9); s.duty = Math.max(0, s.duty - .02); return null; }

// Things that happen between countries. need: when it can happen. Each does something real, and says what.
const TALK = [
  { p: 1.1, run(g, r, k, s, c) { if (s.like > 60 || s.ban > g.day || k === 'vesland') return; const m = r.int(5, 14); s.ban = g.day + m * 30; s.like -= 6; return ['bad', `Trade ban on ${c.name}`, `The two governments have fallen out. No cargo can be sent there for about ${m} months. Ships already on the way will be let in at a lower price.`]; } },
  { p: 1.2, run(g, r, k, s, c) { const d = r.in(.04, .12); s.duty = Math.min(.35, s.duty + d); return ['bad', `${c.name} raises import duty`, `It now keeps ${Math.round(s.duty * 100)}% of the price of every cargo, to protect its own refineries.`]; } },
  { p: 1.3, run(g, r, k, s, c) { if (s.duty < .02) return; s.duty = Math.max(0, s.duty - r.in(.03, .1)); s.like = Math.min(100, s.like + 8); return ['good', `Trade deal with ${c.name}`, `Import duty there falls to ${Math.round(s.duty * 100)}%.`]; } },
  { p: .8, run(g, r, k, s, c) { const v = c.via[0]; if (!v || g.seas.shut[v] > g.day) return; const d = r.int(40, 200); g.seas.shut[v] = g.day + d; g.drift.oil = Math.min(1.1, g.drift.oil + .1); return ['bad', `${PASSES[v].name[0].toUpperCase() + PASSES[v].name.slice(1)} is closed`, `Fighting on the shore has stopped all shipping. Vessels must go the long way round, ${PASSES[v].km.toLocaleString('en-GB')} km further, and oil is dearer everywhere.`]; } },
  { p: .5, run(g, r, k, s, c) { if (s.war > g.day || k === 'vesland') return; s.war = g.day + r.int(200, 600); g.drift.oil = Math.min(1.1, g.drift.oil + .16); for (const q of CARGO) s.move[q] += .12; return ['bad', `War in ${c.name}`, 'Fuel fetches more there, but about one ship in twenty is lost and insurance is dear.']; } },
  { p: .9, run(g, r, k, s, c) { const q = r.pick(CARGO), d = r.in(.12, .3); s.move[q] += d; return ['good', `${GOODS[q].name} runs short in ${c.name}`, `A refinery there has shut without warning, and buyers offer about ${Math.round(d * 100)}% more. It will not last.`]; } },
  { p: .7, run(g, r) { const cut = r() < .55; g.drift.oil = clamp(g.drift.oil + (cut ? .2 : -.22), -1.1, 1.1); g.seas.giants[1].size *= cut ? .9 : 1.12; if (g.year < 1960) return; return [cut ? 'good' : 'bad', cut ? 'Qasira turns down the taps' : 'Qasira opens the taps', cut ? 'The big producers have agreed to pump less, and oil is dearer around the world.' : 'It wants its share of the market back, and the world price sinks.']; } },
];
export function day(g, r) {
  const S = g.seas; if (!S) return;
  for (const [k, s] of Object.entries(S.land)) { for (const q of CARGO) s.move[q] = clamp(s.move[q] * .993 + r.norm() * .0045, -.45, .6); s.like += (COUNTRIES[k].like - s.like) * .0006; s.yours *= .99; if (s.ban === g.day) tell(g, 'good', `Trade with ${COUNTRIES[k].name} is open again`, 'The ban has been lifted.'); }
  for (const v in S.shut) if (S.shut[v] === g.day) tell(g, 'good', `${PASSES[v].name[0].toUpperCase() + PASSES[v].name.slice(1)} is open again`, 'Ships can take the short way once more.');
  if (g.day > 60 && r() < 1 / 130) { const T = r.pick(TALK); if (r() < T.p) { const k = r.pick(Object.keys(COUNTRIES)), n = T.run(g, r, k, S.land[k], COUNTRIES[k]); if (n) tell(g, ports(g).length || S.ships.length ? n[0] : 'world', n[1], n[2]); } }
  // Rough seas cost a ship a day now and then, more often in winter. Once unloaded it sails home empty.
  const winter = Math.cos((g.day % 365) / 365 * 6.283); for (const v of S.ships) if (v.sail && place(g, v).at === 'sea' && r() < .035 + .025 * winter) { v.lands++; v.late++; }
  S.back = (S.back || []).filter(v => v.home > g.day); for (const v of S.ships) if (v.lands <= g.day && v.sail) S.back.push({ id: v.id, to: v.to, ship: v.ship, left: g.day, home: g.day + Math.ceil(v.sail) });
  for (const v of S.ships) if (v.lands <= g.day) arrive(g, r, v); S.ships = S.ships.filter(v => v.lands > g.day);
  for (const o of S.orders) if (g.day % 3 === 0 && stock(g, o.good) >= SHIPS[o.ship].hold && S.land[o.to].ban <= g.day && trip(g, o.to, o.ship, o.good, SHIPS[o.ship].hold, o.pace).profit > 0) send(g, o.to, o.ship, o.good, Infinity, o.pace);
  // A giant that sees you take a real share of a market cuts its price there until you ease off.
  if (g.day % 30 === 0) for (const [k, s] of Object.entries(S.land)) { const part = s.yours / (COUNTRIES[k].spot * grown(g, COUNTRIES[k]) * 100); s.part = part; if (part > .12 && !(s.fight > g.day)) { const n = GIANTS.findIndex(o => r() < o.fight * part * 2 * ({ gentle: .4, brutal: 1.8 }[g.harsh] || 1)); if (n >= 0) { s.fight = g.day + 300; for (const q of CARGO) s.move[q] -= .16; tell(g, 'bad', `${GIANTS[n].name} starts a price war in ${COUNTRIES[k].name}`, `You had taken about ${Math.round(part * 100)}% of the open market there. It is selling at a loss to drive you out. Sell elsewhere for a while and prices will recover.`); } } }
  if (g.day % 365 === 0) S.giants.forEach((o, n) => { o.size *= clamp(1 + (n === 4 ? .012 : 0) + r.norm() * .04, .8, 1.25); });
}
function arrive(g, r, v) {
  const c = COUNTRIES[v.to], s = g.seas.land[v.to], name = GOODS[v.good].name.toLowerCase(), amount = `${Math.round(v.q).toLocaleString('en-GB')} barrels of ${name}`;
  if (r() < trip(g, v.to, v.ship, v.good, v.q).risk) { if (v.safe) earn(g, v.value, 'Insurance paid out'); tell(g, 'bad', 'Tanker lost at sea', `It was carrying ${amount} to ${c.name}. ${v.safe ? 'The cargo was insured, so you have been paid its value.' : 'It was not insured, so the cargo is gone.'}`); return; }
  const each = offer(g, v.to, v.good, v.q) * (s.ban > g.day ? .8 : 1), sum = each * v.q; earn(g, sum, 'Exports'); s.move[v.good] -= v.q / (c.spot * grown(g, c) * 60) * .2; s.yours += v.q; g.seas.sold += v.q; s.like = Math.min(100, s.like + .4);
  g.seas.log.unshift({ day: g.day, to: v.to, good: v.good, q: v.q, sum }); if (g.seas.log.length > 12) g.seas.log.pop(); if (!g.seas.orders.length) tell(g, 'good', `Cargo landed in ${c.name}`, `${amount[0].toUpperCase() + amount.slice(1)} sold.`, null);
}
// Where a ship is today. f: how far along its route, 0 at home and 1 at the far end.
export function place(g, v) {
  if (v.home) return { at: 'back', f: clamp((v.home - g.day) / Math.max(1, v.home - v.left), 0, 1), text: 'Sailing home empty', days: v.home - g.day };
  const p = v.port ?? 1, out = g.day - v.left, togo = v.lands - g.day, f = clamp((out - p) / Math.max(1, v.lands - v.left - 2 * p), 0, 1), km = Math.round(f * (v.km || 0));
  return { at: out < p ? 'load' : togo <= p ? 'unload' : 'sea', f, km, days: togo, text: out < p ? 'Loading in port' : togo <= p ? 'Pumping its cargo ashore' : 'At sea' };
}
// World output of everyone, largest first. Yours is what you have sold in the last 90 days.
export function league(g) { const mine = Object.entries(g.flow?.sold || {}).filter(([k]) => ['oil', 'petrol', 'diesel'].includes(k)).reduce((a, [, v]) => a + v, 0) / 1000; return [...GIANTS.map((o, n) => ({ name: o.name, size: g.seas.giants[n].size * curve(WORLD_OIL, g.year) / 103, text: o.text })), { name: g.name, size: mine, you: true }].sort((a, b) => b.size - a.size); }
