// The company: land, sales, building, pumping and selling. One plain object, g, holds everything that is saved.
// Time only moves in tick(). Whatever needs an answer goes into g.inbox, and the page stops the clock until it is empty.
import { makeWorld, slopeAt, X, Y, at } from '../land/geology.js';
import { route } from '../land/path.js';
import { N, CELL } from '../land/data.js';
import { rng, clamp, hash } from '../land/rng.js';
import { ground, SCANS, reading, SIZES, WIDE, sizeOf, before } from './ground.js';
import { RIGS, start, crew } from './bit.js';

export const YEAR = 1985, RIVAL = [{ name: 'Halloran Oil', colour: '#c0392b', nerve: 1.2, say: ['Mine.', 'I can smell it.', 'Too rich for you?'] }, { name: 'Meridian Energy', colour: '#7d4bb3', nerve: 1, say: ['We will go on.', 'Our people like it.', 'One more.'] }, { name: 'Bluestem', colour: '#1f7fa8', nerve: .75, say: ['Well, perhaps.', 'A little more.', 'If we must.'] }];
export const who = (g, k) => k === 1 ? g.name : RIVAL[k - 2]?.name;
// Pumps, each on one well. lift: most barrels a day. run: dollars a day.
export const PUMPS = [{ name: 'No pump', lift: 0, run: 0 },
  { name: 'Small pump jack', lift: 60, cost: 24e3, days: 5, run: 90, text: 'Nods all day and lifts 60 barrels.' }, { name: 'Pump jack', lift: 160, cost: 65e3, days: 7, run: 190, text: 'The usual one. Lifts 160 barrels a day.' },
  { name: 'Large pump jack', lift: 420, cost: 190e3, days: 11, run: 420, text: 'A long stroke for a strong well.' }, { name: 'Electric pump', lift: 1100, cost: 640e3, days: 14, run: 1000, text: 'Works at the bottom of the hole.' }, { name: 'Twin electric pump', lift: 2800, cost: 2.4e6, days: 20, run: 2300, text: 'For the best wells in the country.' }];
// The parts of a site, each with five ranks.
export const PARTS = {
  tank: { name: 'Tanks', unit: 'barrels of room', ranks: [null, ['One tank', 600], ['Two tanks', 2000, 48e3, 8], ['Tank yard', 8000, 170e3, 14], ['Large tank yard', 30000, 620e3, 22], ['Tank farm', 110000, 4.5e6, 32]], text: 'Room to wait for a better price. When the tanks are full, the wells stop.' },
  clean: { name: 'Cleaning', unit: 'barrels a day', ranks: [null, ['Separator', 260], ['Two separators', 800, 80e3, 9], ['Treating plant', 2600, 320e3, 18], ['Processing plant', 8000, 2e6, 30], ['Refining plant', 24000, 11e6, 50]], bonus: [0, 0, 1, 2.5, 4.5, 8], text: 'Takes out gas and water. A better plant also makes the oil worth more.' },
  out: { name: 'Way out', unit: 'barrels a day', ranks: [null, ['Two trucks', 130], ['Truck fleet', 380, 55e3, 5], ['Pipe', 1400, 60e3, 12, 75e3], ['Large pipe', 6000, 600e3, 20, 260e3], ['Main line', 24000, 4e6, 35, 1.1e6]], text: 'Gets the oil to the buyer. A pipe costs more to lay and far less for each barrel.' },
  camp: { name: 'Roads and camp', unit: 'wells', ranks: [null, ['Dirt track', 2], ['Gravel road', 3, 55e3, 8], ['Crew camp', 4, 210e3, 14], ['Oil town', 6, 1.5e6, 24], ['Oil city', 8, 7e6, 36]], text: 'Room for more wells on the same land, and faster building.' },
};
export const CREWS = [null, { name: 'One crew', n: 1 }, { name: 'Two crews', n: 2, cost: 90e3 }, { name: 'Three crews', n: 3, cost: 330e3 }, { name: 'Four crews', n: 4, cost: 1.1e6 }, { name: 'Six crews', n: 6, cost: 3.5e6 }];
export const FIELD = [null, 'Lone well', 'Small field', 'Oil field', 'Big field', 'Giant field'], STAGES = ['Clearing the ground', 'Laying foundations', 'Putting up the frame', 'Finishing'];
// How hard the game is. cash to start with, fight: how high rivals go, run: daily costs, swing: how wild the price is, truth: how often
// scans mislead, saves: how many times the bank will rescue you, rate: interest, breaks: how often pumps fail.
export const HARD = [null, { name: 'Fair', cash: 9e5, fight: 1, run: 1, swing: 1, saves: 99, rate: .1, breaks: 1, land: 0, text: 'No faults in the ground, kind rivals, and a bank that always helps.' },
  { name: 'Hard', cash: 85e4, fight: 1.2, run: 1.3, swing: 1.4, saves: 1, rate: .13, breaks: 1.7, land: 40, text: 'Broken ground, rivals who know their land, and one rescue from the bank.' },
  { name: 'Brutal', cash: 7e5, fight: 1.45, run: 1.7, swing: 1.8, saves: 0, rate: .17, breaks: 2.5, land: 80, text: 'Everything goes wrong more often. Run out of money and it is over.' }];
export const rules = g => HARD[g.hard || 1];
export const SITE = 46e3, SLOTS = 8, slotX = k => 120 + k * (WIDE - 240) / (SLOTS - 1);
// Where to stand: off to one side, so that the hole can bend and run along the pocket.
export function standAt(seen, rig, scanned = true, used = new Set()) { const side = RIGS[rig].turn + seen.half * .6, want = scanned ? [seen.x - side, seen.x + side] : [WIDE / 2]; let best = 1e9, slot = null; for (let k = 0; k < SLOTS; k++) if (!used.has(k)) { const v = Math.min(...want.map(q => Math.abs(q - slotX(k)))); if (v < best) { best = v; slot = k; } } return slot; }
const LAY = { wells: [[-5, -5], [-2, -5], [1, -5], [4, -5], [-5, -1], [-2, -1], [1, -1], [4, -1]], tank: [-5, 3], clean: [-1, 3], out: [3, 3] };
export const cellOf = (p, what) => { const [x, y] = typeof what === 'number' ? LAY.wells[what] : LAY[what]; return at(clamp(X(p.i) + x, 1, N - 2), clamp(Y(p.i) + y, 1, N - 2)); };
const big = c => c >= 1e6 ? `$${(c / 1e6).toFixed(c < 1e7 ? 2 : 1)}m` : c >= 1e4 ? `$${Math.round(c / 1e3)}k` : `$${Math.round(c).toLocaleString('en-GB')}`, dist = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b));

// ---- A new company ----
const hide = (g, k, v) => Object.defineProperty(g, k, { value: v, writable: true, configurable: true, enumerable: false });
export function newGame({ seed = 1, name = 'Derrick Oil', hard = 1 } = {}) {
  const g = { v: 1, seed, name, hard, day: 0, next: 1, cash: HARD[hard].cash, debt: 0, price: 62, drift: 0, wave: seed % 7, prices: [], rig: 1, crews: 1, plots: [], rivals: RIVAL.map(() => ({ found: 0 })), inbox: [], news: [], day30: [], sold: 0, best: 0, dry: 0, hits: 0, lastAsk: 0, deals: [], hold: false, rnd: seed * 9 + 1, saved: 0 };
  wake(g); g.glut = Object.fromEntries(buyers(g).map(b => [b.k, 0])); for (let k = 0; k < 60; k++) priceDay(g);
  opening(g); return g;
}
// ---- The opening ----
// People talk of oil in six places. All six are sold on the first of March, some by open bidding and some by sealed tender. Until then
// there is one scan crew, so you choose which rumours to check. Rivals look too: where they go is no secret, what they find is.
export const OPENS = 59, TALES = ['A farmer says the water from a new well tastes of oil.', 'Ducks leave this pond with black, sticky feathers.', 'Road diggers here cut into sand that was black and smelled of tar.', 'A rainbow film floats on the creek after dry weeks.', 'A goat keeper greases cart wheels with something that oozes from the bank.', 'An old driller swears the crew here was told to stop just as the mud turned black.', 'Children light the bubbles in this creek, and they burn.', 'A man with a forked stick walked this field, and says it pulled down hard.'];
const TRUE = 'It is true. Oil is leaking out of the ground here.', FALSE = ['The film was rust from iron in the soil.', 'It was old engine grease that someone had dumped.', 'Nothing here but peat, which looks black too.'];
// What the geologist made of the rumour, in one line, once somebody has walked the land.
export const verdict = p => !p.tale || !p.scan ? '' : reading(p, 1).says[1] ? TRUE : FALSE[p.id % 3];
function opening(g) {
  const { seed } = g, r = g.r, want = [{ size: 'small', oil: true, near: 34 }, { size: 'medium', oil: true, near: 52, deepest: 1000 }, { size: 'small', oil: true, near: 46 }, { size: 'small', oil: false, near: 42 }, { size: 'medium', oil: false, near: 58 }, { size: 'medium', near: 62 }];
  for (const o of want) addPlot(g, { ...o, sale: OPENS }); g.plots.sort((a, b) => hash(a.id, 4, seed) - hash(b.id, 4, seed)); const tales = [...TALES].sort((a, b) => hash(a.length, 8, seed) - hash(b.length, 8, seed));
  g.plots.forEach((p, k) => { Object.assign(p, { sale: OPENS, lot: true, sealed: k % 3 === 1, tale: tales[k], by: [] }); });
  RIVAL.forEach((R, k) => { let from = r.int(4, 14); for (let n = r() < .6 ? 2 : 1; n > 0; n--) { const p = r.pick(g.plots.filter(p => !p.by.some(b => b.who === k + 2))); p.by.push({ who: k + 2, from, to: from + 11 }); from += r.int(16, 24); } });
  g.round = { day: OPENS, phase: null, over: false, purse: Object.fromEntries(RIVAL.map((R, k) => [k + 2, nice(260e3 * R.nerve * rules(g).fight ** 2)])), out: [] };
  g.sel = null; tell(g, 'good', `${g.name} opens its doors`, `People talk of oil in ${g.plots.length} places. All of them are sold on 1 March.`);
}
export const early = g => !!g.round && !g.round.over, lots = g => g.plots.filter(p => p.lot && p.owner === 0);
// Who has been to look at a piece of land, and who is there now.
export const visits = (g, p) => (p.by || []).filter(b => g.day >= b.from).map(b => ({ who: b.who, now: g.day <= b.to }));
export function startRound(g) { if (!early(g) || g.round.phase) return 'There is no land sale to open'; if (lots(g).some(p => p.scanning)) return 'Wait for the scan first'; g.round.phase = 'list'; return null; }
export function enterLot(g, id) { const p = plot(g, id); if (g.round?.phase !== 'list' || g.sale || !p?.lot) return 'It is not for sale'; return openSale(g, id); }
// The rest is sold without you.
export function leaveRound(g) { if (g.round?.phase !== 'list' || g.sale) return 'The sale is still going'; for (const p of lots(g)) { openSale(g, p.id); pass(g); closeSale(g); } g.round.phase = 'done'; return null; }
export function endRound(g) { if (g.round?.phase !== 'done') return 'The sale is still going'; g.round.phase = null; g.round.over = true; if (!mine(g).length) addPlot(g, { size: 'small', near: 55, sale: 26 }); while (forSale(g).length < 3 && addPlot(g)); return null; }
// A sealed tender: everyone writes one price, and the highest gets the land and pays it. 0 means you did not write one.
export function tender(g, amount) {
  const s = g.sale; if (!s?.sealed || s.done) return 'No tender is open'; const p = plot(g, s.plot); amount = Math.round(amount); if (amount && amount < p.ask) return `The lowest price they take is ${big(p.ask)}`; if (amount > g.cash) return 'Not enough cash for that bid';
  const all = Object.entries(s.lim).map(([k, v]) => ({ who: +k, price: Math.max(p.ask, nice(v * (.6 + .36 * hash(p.seed % 9973, +k, 31)))) })); if (amount) all.push({ who: 1, price: amount }); all.sort((a, b) => b.price - a.price || a.who - b.who); s.log = all; if (all.length) { s.lead = all[0].who; s.price = all[0].price; } sold(g, s); return null;
}
const worlds = new Map(), worldOf = s => { if (!worlds.has(s)) { if (worlds.size > 3) worlds.delete(worlds.keys().next().value); worlds.set(s, makeWorld(s, 'plains')); } return worlds.get(s); };   // slow to make, never changed
export function wake(g) { hide(g, 'world', worldOf(g.seed % 9973 + 1)); hide(g, 'r', rng(0)); g.r.set(g.rnd); return g; }
export const save = g => { g.rnd = g.r.state(); return JSON.stringify(g); };
export const load = t => { const g = JSON.parse(t); if (g.v !== 1) throw new Error('Unknown save'); return wake(g); };
export const buyers = g => g.world.buyers.map((b, k) => ({ b, k })).filter(({ b }) => b.takes.oil).map(({ b, k }) => ({ k, i: b.i, name: b.name, kind: b.key, pays: b.key === 'refinery' ? 1.02 : b.key === 'rail' ? .95 : 1 + hash(k, 2, g.seed) * .1, wants: b.key === 'refinery' ? 40000 : b.key === 'rail' ? 5000 : Math.round((200 + b.people / 90) / 50) * 50 }));
export function tell(g, tone, title, text, plot = null) { g.news.unshift({ id: g.next++, day: g.day, tone, title, text, plot }); if (g.news.length > 40) g.news.pop(); }
const NAMES = ['Miller', 'Cross Creek', 'Hawk Ridge', 'Old Mill', 'Sutter', 'Twin Oaks', 'Red Barn', 'Coyote', 'Blackwater', 'Pine Hollow', 'Stony Ford', 'Larkin', 'Dry Gulch', 'Eagle Bend', 'Whitman', 'Copper Hill', 'Lonesome', 'Fox Run', 'Harlan', 'Silver Creek', 'Bell Farm', 'Long Meadow', 'Quarry', 'Windmill', 'Crow Hill', 'Sandy Fork', 'Mercer', 'Buck Hollow', 'Three Pines', 'Dutton'];

function addPlot(g, o = {}) {
  const r = g.r, w = g.world, tell1 = o.sale == null, top = Math.max(g.rig, 1), pull = r(), size = o.size || (top >= 4 ? pull < .1 ? 'medium' : pull < .55 ? 'large' : 'giant' : top === 3 ? pull < .25 ? 'medium' : pull < .85 ? 'large' : 'giant' : top === 2 ? pull < .2 ? 'small' : pull < .75 ? 'medium' : 'large' : pull < .5 ? 'small' : pull < .95 ? 'medium' : 'large');
  const reach = o.near || 50 + g.day / 25 + top * 12; let spot = null; for (let go = 0; go < 900 && spot == null; go++) { const x = r.int(9, N - 10), y = r.int(9, N - 10), i = at(x, y); if (dist(i, w.start) > reach + go / 12 || dist(i, w.start) < 9 || g.plots.some(p => dist(p.i, i) < 17) || w.buyers.some(b => dist(b.i, i) < 14)) continue; let low = 1e9, tilt = 0; for (const [a, b] of [[-6, -6], [6, -6], [-6, 5], [6, 5], [0, 0], [-6, 0], [6, 0]]) { const j = at(x + a, y + b); low = Math.min(low, w.height[j]); tilt = Math.max(tilt, slopeAt(w, j)); } if (low < 5 || tilt > .2 + go / 3000) continue; spot = i; }
  if (spot == null) return null; let seed = r.int(1, 1e9); for (let k = 0; k < 40; k++) { const G = ground({ seed, size, oil: true, hard: g.hard }); if (!o.near || !o.oil || G.main.y < (o.deepest || 760) && easy({ seed, size, oil: true, hard: g.hard, like: G.bbl, scan: 2, fair: true })) break; seed = r.int(1, 1e9); }
  const oil = o.oil ?? r() < .56, G = ground({ seed, size, oil, hard: g.hard }), like = oil ? G.bbl : r.in(...SIZES[size].bbl), roads = buyers(g).map(b => [b.k, +(dist(b.i, spot) * CELL / 1000 * 1.25).toFixed(1)]).sort((a, b) => a[1] - b[1]), flat = slopeAt(w, spot), site = clamp(1.35 - roads[0][1] * .035 - flat, .75, 1.35);
  const used = new Set(g.plots.map(p => p.name)), free = NAMES.filter(n => !used.has(n)), p = { id: g.next++, name: free.length ? r.pick(free) : `Block ${g.next}`, hard: g.hard, seed, size, oil, like, i: spot, km: roads, site: +site.toFixed(2), owner: 0, scan: 0, seen: false, fair: !!o.near, wells: [], parts: { tank: 0, clean: 0, out: 0, camp: 0 }, jobs: [], stock: 0, buyer: roads[0][0], sale: g.day + (o.sale || r.int(38, 64)), born: g.day };
  const gap = g.plots.filter(q => q.owner === 0).map(q => q.sale); while (gap.some(d => Math.abs(d - p.sale) < 18)) p.sale += 4; p.ask = nice(worthLand(like * Math.exp(r.in(-.5, .5)), p) * .3); g.plots.push(p); if (tell1) tell(g, 'info', `${p.name} is coming up for sale`, `${p.km[0][1]} km from ${buyer(g, p.km[0][0]).name}. The sale is in ${p.sale - g.day} days.`, p.id); return p;
}
// The first oil on offer can be reached with the first rig, by somebody who follows the scan.
function easy(p) { const s = reading(p, 2), d = start(p, slotX(standAt(s, 1)), 1); return crew(p, d, s, () => true).contact > (p.hard > 1 ? 35 : 60); }
export const nice = v => { const m = 10 ** Math.max(2, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.max(5000, Math.round(v / m) * m); };
const worthLand = (bbl, p) => Math.pow(bbl, .95) * 3.4 * p.site;
export const buyer = (g, k) => buyers(g).find(b => b.k === k), plot = (g, id) => g.plots.find(p => p.id === +id), mine = g => g.plots.filter(p => p.owner === 1), forSale = g => g.plots.filter(p => p.owner === 0).sort((a, b) => a.sale - b.sale);
export const placeWord = p => p.site > 1.15 ? 'Very good place' : p.site > 1 ? 'Good place' : p.site > .86 ? 'Out of the way' : 'Hard to reach';

// ---- Money ----
export const credit = g => Math.max(0, 260e3 + Math.max(0, profit(g)) * 150 - g.debt), profit = g => g.day30.length ? g.day30.reduce((a, b) => a + b, 0) / g.day30.length : 0;
export const pay = (g, c) => { if (c > g.cash) return false; g.cash -= c; return true; };
export function borrow(g, c) { c = Math.min(c, credit(g)); if (c < 1) return 'The bank will not lend more until you earn more'; g.cash += c; g.debt += c; return null; }
export function repay(g, c) { c = Math.min(c, g.debt, g.cash); if (c <= 0) return 'Nothing to pay back'; g.cash -= c; g.debt -= c; return null; }

// ---- Search ----
export const see = (g, p) => reading(p, p.scan);
export function scan(g, id, level) { const p = plot(g, id), S = SCANS[level]; if (!p || !S?.cost) return 'Nothing to scan'; if (p.scanning) return 'The crew is already there'; if (level <= p.scan) return 'You have already done this'; if (p.owner > 1) return 'This land belongs to somebody else'; if (g.plots.some(q => q.scanning)) return 'Your scan crew is busy somewhere else'; if (!pay(g, S.cost)) return 'Not enough cash'; p.scanning = { level, start: g.day, end: g.day + S.days }; return null; }

// ---- The sale ----
// Rivals have done their own homework, so what they will pay says a little about the land, and is sometimes wrong.
export const step = v => nice(v * .12);
export function openSale(g, id) {
  const p = plot(g, id); if (!p || p.owner !== 0) return 'It is not for sale'; const r = rng(p.seed + 99), lim = {}; RIVAL.forEach((R, k) => { const look = p.lot ? (p.by.some(b => b.who === k + 2) ? p.oil ? 1.6 : r() < .28 ? 1.1 : 0 : .95) : 1, v = look * worthLand(p.like, p) * (p.oil ? 1 : .62) * R.nerve * Math.exp(r.norm() * .42) * (r() < .22 / rules(g).fight ? .3 : 1) * .8 * rules(g).fight * Math.min(1, .56 + g.day / 800); const most = p.lot ? Math.min(v, g.round.purse[k + 2]) : v; if (most > p.ask) lim[k + 2] = nice(most); });
  g.sale = { ...(p.sealed && { sealed: true }), plot: p.id, price: p.ask, lead: 0, lim, out: [], log: [], turn: 0, done: false }; return null;
}
export const nextBid = s => s.lead ? s.price + step(s.price) : s.price;
export function bid(g, amount) {
  const s = g.sale; if (!s || s.done) return 'No sale is open'; if (s.sealed) return 'This one goes by sealed tender'; if (s.lead === 1) return 'You already lead'; amount = Math.max(nextBid(s), Math.round(amount)); if (amount > g.cash) return 'Not enough cash for that bid';
  const jump = amount > s.price * 1.3 && s.log.length; s.price = amount; s.lead = 1; s.log.push({ who: 1, price: amount }); if (jump) for (const k in s.lim) if (!s.out.includes(+k) && s.lim[k] < amount * 1.2 && hash(s.turn, +k, g.seed + s.plot) < .5) s.out.push(+k); rival(g, s); return null;
}
function rival(g, s) { const next = nextBid(s), L = Object.keys(s.lim).map(Number).filter(k => !s.out.includes(k) && k !== s.lead); for (const k of L) if (s.lim[k] < next) { s.out.push(k); s.log.push({ who: k, out: true }); } const on = L.filter(k => s.lim[k] >= next); if (!on.length) { if (s.lead === 1) sold(g, s); return; } const k = on[Math.floor(hash(s.turn++, 7, g.seed + s.plot) * on.length)]; s.price = next; s.lead = k; s.log.push({ who: k, price: next, say: RIVAL[k - 2].say[s.turn % 3] }); }
// You stop. The others finish it among themselves.
export function pass(g) { const s = g.sale; if (!s || s.done) return 'No sale is open'; if (s.sealed) return tender(g, 0); const L = Object.keys(s.lim).map(Number).filter(k => !s.out.includes(k)).sort((a, b) => s.lim[b] - s.lim[a]); if (L.length && (s.lead !== L[0] || L[1])) { s.price = Math.max(s.price, Math.min(s.lim[L[0]], L[1] ? nice(s.lim[L[1]] * 1.05) : s.price)); s.lead = L[0]; } sold(g, s); return null; }
function sold(g, s) {
  s.done = true; const p = plot(g, s.plot); if (p.lot && g.round) { g.round.out.push({ id: p.id, name: p.name, who: s.lead, price: s.price }); if (s.lead > 1) { g.round.purse[s.lead] -= s.price; p.scanning = null; } } if (s.lead === 1) { g.cash -= s.price; p.paid = s.price; own(g, p); tell(g, 'good', `${p.name} is yours`, `You paid ${big(s.price)}. Now find the oil.`, p.id); }
  else if (s.lead) { p.owner = s.lead; p.paid = s.price; p.theirs = g.day + g.r.int(40, 80); tell(g, 'info', `${who(g, s.lead)} bought ${p.name}`, `It paid ${big(s.price)}.`, p.id); } else { p.gone = true; tell(g, 'info', `Nobody wanted ${p.name}`, 'It has gone back to its farmer.'); }
}
export function closeSale(g) { if (!g.sale?.done) return 'The sale is still going'; g.plots = g.plots.filter(p => !p.gone); g.inbox = g.inbox.filter(o => !(o.kind === 'sale' && o.plot === g.sale.plot)); g.sale = null; if (g.round?.phase === 'list' && !lots(g).length) g.round.phase = 'done'; return null; }
function own(g, p) { p.owner = 1; p.left = ground(p).cells.map(() => 1); }

// ---- Drilling, once the hole is done ----
export const room = (g, p) => PARTS.camp.ranks[Math.max(1, p.parts.camp)][1], live = p => p.wells.filter(w => w.state !== 'dry');
export const canDrill = (g, p) => live(p).length >= room(g, p) ? `Better roads are needed before a ${['', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][live(p).length + 1]} well` : null;
// Which cells of the pocket a hole can empty, and how well. Oil further than 95 m from the hole does not move.
// A fault seals: oil on one side of it never reaches a hole on the other.
const across = (G, x, y) => before(G, x, y) !== y;
export function reachOf(p, path) { const G = ground(p), out = []; if (!G.bbl) return out; const pts = path.filter(([x, y], k) => (k % 2 === 0 || k === path.length - 1) && Math.abs(x - G.main.x) < G.main.half + 120 && Math.abs(y - G.main.y) < 420); if (!pts.length) return out; G.cells.forEach(([x, y], k) => { let d = 1e9; const s = across(G, x, y); for (const [a, b] of pts) if (across(G, a, b) === s) d = Math.min(d, Math.hypot(a - x, (b - y) * 1.3)); if (d < 95) out.push([k, +(1 - d / 105).toFixed(2)]); }); return out; }
const force = p => { const G = ground(p); return G.perm * (.7 + G.main.y / 2600); };
// Barrels a day a hole could give with a strong enough pump. contact: metres of hole inside the oil.
export const flowOf = (p, contact, bad = 0) => contact < 4 ? 0 : (6 + contact * force(p) * (p.hard ? 1.25 : .8)) * (p.hard ? purity(contact, bad) : 1);
// Metres of hole in the water under the oil let water into the well, and it takes the place of oil.
export const purity = (contact, bad) => contact / (contact + bad * 1.1);
export const leftNear = (p, w) => { let a = 0, b = 0; for (const [k, v] of w.reach) { a += v * p.left[k]; b += v; } return b ? a / b : 0; };
export const potential = (p, w) => w.flow * Math.pow(leftNear(p, w), .8);
export const gives = (p, w) => { if (w.state !== 'on' || w.broken) return 0; const q = potential(p, w); return Math.min(q, Math.max(PUMPS[w.pump].lift, q * .5 * Math.max(0, (leftNear(p, w) - .5) * 2))); };   // a fresh well pushes some oil up by itself
// A hole in the oil shows the shape of the pocket as well as the best scan would, so later wells are easier to aim.
export function finishHole(g, id, d, slot) {
  const p = plot(g, id), n = p.wells.length + 1, days = Math.round(d.days + d.cut / 90), hit = d.contact >= 8, w = { id: g.next++, n, slot, path: d.path, contact: Math.round(d.contact), wet: p.hard ? +(1 - purity(d.contact, d.bad || 0)).toFixed(2) : 0, flow: 0, reach: [], pump: 0, made: 0, state: 'drilling', since: g.day, ready: g.day + days, spent: Math.round(d.cost) };
  if (hit) { w.flow = +flowOf(p, d.contact, d.bad).toFixed(1); w.reach = reachOf(p, d.path); } w.hit = hit; p.wells = p.wells.filter(o => !(o.slot === slot && o.state === 'dry')); p.wells.push(w); if (hit) { g.hits++; p.struck = true; p.scan = 3; } else { g.dry++; p.missed = (p.missed || 0) + 1; } delete p.hole; return w;
}
export const grade = c => c < 8 ? 'Dry hole' : c < 40 ? 'Just touched it' : c < 110 ? 'Good well' : c < 260 ? 'Great well' : 'Gusher';

// ---- Building ----
export const fast = p => [1, 1, .9, .8, .7, .6][p.parts.camp || 1], kmTo = (p, k) => p.km.find(o => o[0] === k)[1];
export const partCost = (g, p, key, to, k = p.buyer) => { const R = PARTS[key].ranks[to]; return Math.round(R[2] + (R[4] || 0) * kmTo(p, k)); };
export const pumpCost = (w, to) => PUMPS[to].cost - Math.round((PUMPS[w.pump].cost || 0) * .35);
const busyWith = (p, what, w) => p.jobs.find(j => j.what === what && (w == null || j.well === w));
function job(g, p, o) { p.jobs.push({ ...o, id: g.next++, days: Math.max(3, Math.round(o.days * fast(p))), start: null, done: 0 }); hire(g); return null; }
export const working = g => mine(g).flatMap(p => p.jobs.map(j => ({ p, j }))), stageOf = j => Math.min(3, Math.floor(j.done / j.days * 4));
function hire(g) { let n = working(g).filter(({ j }) => j.start != null).length; for (const { j } of working(g).sort((a, b) => a.j.id - b.j.id)) if (j.start == null && n < CREWS[g.crews].n) { j.start = g.day; n++; } }
export function buildSite(g, id) { const p = plot(g, id); if (p.parts.tank || busyWith(p, 'site')) return 'It is already there'; if (!pay(g, SITE)) return 'Not enough cash'; return job(g, p, { what: 'site', name: 'The site', days: 12 }); }
export function addPump(g, id, well, to) { const p = plot(g, id), w = p.wells.find(w => w.id === +well); if (!w || w.state !== 'on') return 'This well is not ready'; if (to <= w.pump || to >= PUMPS.length) return 'It already has a better one'; if (busyWith(p, 'pump', w.id)) return 'The crew is already on it'; const c = pumpCost(w, to); if (!pay(g, c)) return 'Not enough cash'; return job(g, p, { what: 'pump', well: w.id, to, name: PUMPS[to].name, days: PUMPS[to].days }); }
export function upgrade(g, id, key, k = null) {
  const p = plot(g, id), to = p.parts[key] + 1, R = PARTS[key]?.ranks[to]; if (!p.parts.tank) return 'Build the site first'; if (!R) return 'This is the best there is'; if (busyWith(p, key)) return 'The crew is already on it'; const goal = k ?? p.buyer, c = partCost(g, p, key, to, goal); if (c > g.cash) return 'Not enough cash'; let path = null;
  if (key === 'out' && to >= 3) { path = route(g.world, cellOf(p, 'out'), buyer(g, goal).i, .2); if (!path) return 'No way through to that buyer'; } pay(g, c); return job(g, p, { what: key, to, name: R[0], days: R[3], ...(path ? { path, buyer: goal } : {}) });
}
export function sendTo(g, id, k) { const p = plot(g, id); if (p.parts.out >= 3 && p.pipe?.buyer !== +k) return 'The pipe only goes to one buyer. A bigger pipe can be laid somewhere else'; p.buyer = +k; return null; }
function finish(g, p, j) {
  if (j.what === 'site') { p.parts = { tank: 1, clean: 1, out: 1, camp: 1 }; tell(g, 'good', `The site at ${p.name} is ready`, 'It has a tank, a separator and two trucks. Oil can be sold now.', p.id); return; }
  if (j.what === 'pump') { const w = p.wells.find(w => w.id === j.well); if (w) w.pump = j.to; tell(g, 'good', `${j.name} at ${p.name}`, `Well ${w?.n} is pumping.`, p.id); return; }
  p.parts[j.what] = j.to; if (j.path) { p.pipe = { path: j.path, buyer: j.buyer }; p.buyer = j.buyer; } tell(g, 'good', `${j.name} at ${p.name} is ready`, '', p.id);
}
export const fieldRank = p => { const q = (p.rate || 0), n = p.wells.filter(w => w.state === 'on').length; return n === 0 ? 0 : q > 5000 ? 5 : q > 1500 || n >= 6 ? 4 : q > 450 || n >= 4 ? 3 : n >= 2 || q > 170 ? 2 : 1; };

// ---- Selling ----
export const fee = (g, p, k = p.buyer, out = p.parts.out) => out >= 3 ? [0, 0, 0, 1.6, 1.1, .7][out] + kmTo(p, k) * .05 : 4.5 + kmTo(p, k) * .75;
export const priceAt = (g, k) => { const b = buyer(g, k); return g.price * b.pays * (1 - .45 * clamp(g.glut[k] || 0, 0, 1)); };
export const netAt = (g, p, k = p.buyer) => priceAt(g, k) + (PARTS.clean.bonus[p.parts.clean] || 0) - fee(g, p, k);
// How the oil gets from the rock to the buyer, and which step holds the rest back.
export function chain(g, p) {
  const on = p.wells.filter(w => w.state === 'on'), rock = on.reduce((a, w) => a + potential(p, w), 0), lift = on.reduce((a, w) => a + gives(p, w), 0), L = [['rock', 'Wells could give', rock], ['pump', 'Pumps lift', lift], ['clean', 'Cleaning handles', PARTS.clean.ranks[p.parts.clean]?.[1] || 0], ['out', p.parts.out >= 3 ? 'Pipe carries' : 'Trucks carry', PARTS.out.ranks[p.parts.out]?.[1] || 0]];
  const now = Math.min(...L.map(o => o[2])), weak = !on.length || !p.parts.tank ? null : L.find(o => o[2] <= now + .5)[0]; return { L, now, weak };
}
export function holdOil(g, on) { g.hold = !!on; return null; }
// Empties the tanks at once. The buyer gives a little less for a large load.
export function sellAll(g, id) { let got = 0, q = 0; for (const p of id ? [plot(g, id)] : mine(g)) { if (!(p.stock > 1)) continue; const most = Math.min(p.stock, (PARTS.out.ranks[p.parts.out]?.[1] || 0) * 12); got += sellTo(g, p, most); q += most; p.stock -= most; } return q ? null : 'There is nothing in the tanks'; }
function sellTo(g, p, q) { const b = buyer(g, p.buyer), v = q * netAt(g, p); g.glut[b.k] = Math.max(0, (g.glut[b.k] || 0) + Math.max(0, q / b.wants - .7) * .05); g.cash += v; g.today = (g.today || 0) + v; g.sold += q; g.soldTo ||= {}; g.soldTo[b.k] = (g.soldTo[b.k] || 0) + q; p.soldToday = (p.soldToday || 0) + q; return v; }

// ---- A day ----
function priceDay(g) { const r = g.r; g.drift = clamp(g.drift * .994 + r.norm() * .016 * rules(g).swing, -.55 * rules(g).swing ** .7, .5); g.price = 62 * Math.exp(g.drift + .16 * Math.sin(g.wave + g.day / 95)); if (g.day % 5 === 0 || g.prices.length < 60) { g.prices.push(+g.price.toFixed(1)); if (g.prices.length > 100) g.prices.shift(); } }
export function tick(g) {
  if (g.bust || g.inbox.length || g.sale || g.round?.phase || g.plots.some(p => p.hole)) return false; const r = g.r; g.day++; g.today = 0; g.soldTo = {}; priceDay(g);
  for (const p of mine(g)) {
    let run = p.parts.tank ? [0, 60, 130, 300, 700, 1600][p.parts.camp] : 0; run += rules(g).land * p.site; p.soldToday = 0;
    for (const w of p.wells) { if (w.state === 'drilling' && g.day >= w.ready) { w.state = w.hit ? 'on' : 'dry'; tell(g, w.hit ? 'good' : 'bad', w.hit ? `Well ${w.n} at ${p.name} is ready` : `Well ${w.n} at ${p.name} is closed`, w.hit ? 'Give it a pump, and somewhere for the oil to go.' : 'There was no oil in it.', p.id); } if (w.state === 'on' && w.pump) run += PUMPS[w.pump].run; }
    for (const j of p.jobs) if (j.start != null) j.done++; for (const j of p.jobs.filter(j => j.done >= j.days)) { p.jobs = p.jobs.filter(o => o !== j); finish(g, p, j); }
    run *= rules(g).run; g.cash -= run; g.today -= run; const on = p.wells.filter(w => w.state === 'on'); p.rate = 0; if (!on.length) continue; if (!p.parts.tank) { for (const w of on) w.rate = 0; continue; }
    const want = on.map(w => gives(p, w)), all = want.reduce((a, b) => a + b, 0), cap = PARTS.tank.ranks[p.parts.tank][1], out = PARTS.out.ranks[p.parts.out][1], leaves = g.hold ? 0 : out, take = Math.min(all, PARTS.clean.ranks[p.parts.clean][1], Math.max(0, cap - p.stock + leaves)), f = all > 0 ? take / all : 0, G = ground(p), per = G.bbl / G.cells.length;
    on.forEach((w, k) => { const q = want[k] * f; w.rate = q; w.made += q; if (q <= 0) return; let s = 0; for (const [c, v] of w.reach) s += v * p.left[c]; if (s > 0) for (const [c, v] of w.reach) p.left[c] = Math.max(0, p.left[c] - q * v * p.left[c] / s / per); }); p.rate = take; if (g.day % 3 === 0) seep(p, G); p.stock += take;
    if (!g.hold) { const q = Math.min(p.stock, out); if (q > 0) { sellTo(g, p, q); p.stock -= q; } } p.full = p.stock >= cap - 1;
    if (g.day - g.lastAsk > 24 && r() < .0016 * rules(g).breaks * on.filter(w => w.pump).length) { const w = r.pick(on.filter(w => w.pump)); if (w && !w.broken) { w.broken = true; g.lastAsk = g.day; g.inbox.push({ kind: 'broken', plot: p.id, well: w.id }); } }
  }
  hire(g); for (const k in g.glut) { const b = buyer(g, +k); g.glut[k] = clamp(g.glut[k] - .02 + 0 * b.wants, 0, 1); }
  for (const p of g.plots) if (p.scanning && g.day >= p.scanning.end) { p.scan = p.scanning.level; p.scanning = null; g.inbox.push({ kind: 'scan', plot: p.id }); }
  for (const p of g.plots) if (p.owner > 1 && p.theirs && g.day >= p.theirs) { p.theirs = null; p.result = p.oil ? 'oil' : 'dry'; if (p.oil) g.rivals[p.owner - 2].found++; tell(g, 'rival', p.oil ? `${who(g, p.owner)} struck oil at ${p.name}` : `${who(g, p.owner)} drilled a dry hole at ${p.name}`, p.oil ? `A ${SIZES[p.size].name.toLowerCase()} find.` : 'You were right to leave it, or lucky.', p.id); }
  deals(g, r); const rent = g.debt * rules(g).rate / 365; g.cash -= rent; g.today -= rent; g.day30.push(g.today); if (g.day30.length > 30) g.day30.shift(); g.best = Math.max(g.best, mine(g).reduce((a, p) => a + (p.rate || 0), 0));
  if (early(g)) { for (const p of lots(g)) for (const b of p.by) if (b.from === g.day) tell(g, 'rival', `${who(g, b.who)} is looking at ${p.name}`, 'Its crew has been seen on the land.', p.id); if (g.day >= g.round.day) g.round.phase = 'list'; }
  const due = g.plots.find(p => p.owner === 0 && !p.lot && g.day >= p.sale); if (due && !due.scanning) { if (!due.skip && (due.scan || due.star || !mine(g).length)) g.inbox.push({ kind: 'sale', plot: due.id }); else { openSale(g, due.id); pass(g); closeSale(g); } } if (forSale(g).length < 4 && g.day % 9 === 0) addPlot(g);
  const stuck = mine(g).reduce((a, p) => a + (p.rate || 0), 0) < 45 && !mine(g).some(p => p.hole || p.jobs.length || p.wells.some(w => w.state === 'drilling')) && g.cash + credit(g) < 300e3; if (g.cash < 0 && credit(g) > 1) borrow(g, Math.max(2e4, -g.cash * 1.2)); if (stuck && !g.inbox.some(o => o.kind === 'bank') && (g.saved < rules(g).saves || !g.warned)) g.inbox.push({ kind: g.saved < rules(g).saves ? 'bank' : 'warn' }); if (g.cash < 0 && credit(g) < 1e4) { g.red = (g.red || 0) + 1; if (g.red >= 30) { g.bust = true; g.inbox = [{ kind: 'bust' }]; } } else g.red = 0; return true;
}
// Oil creeps from full rock into emptied rock next to it.
const nextTo = new Map(); function seep(p, G) { let J = nextTo.get(G); if (!J) { const at = new Map(G.cells.map(([x, y], k) => [x + ',' + y, k])); J = G.cells.map(([x, y]) => [[20, 0], [0, 10]].map(([a, b]) => { for (const e of [0, 5, -5]) for (const f of [0]) { const k = at.get((x + a) + ',' + (y + b + e * f)); if (k != null && across(G, x, y) === across(G, ...G.cells[k])) return k; } return -1; }).filter(k => k >= 0)); nextTo.set(G, J); } J.forEach((l, k) => { for (const j of l) { const d = (p.left[k] - p.left[j]) * .02; p.left[k] -= d; p.left[j] += d; } }); }
// Buyers who want a steady supply.
function deals(g, r) {
  const rate = mine(g).reduce((a, p) => a + (p.rate || 0), 0);
  for (const d of g.deals) { const q = Math.min(d.q, g.soldTo[d.k] || 0), v = q * g.price * d.more; g.cash += v; g.today += v; d.got += v; if (q < d.q * .98) { const fine = (d.q - q) * 6; g.cash -= fine; g.today -= fine; d.missed++; } } for (const d of g.deals.filter(d => g.day >= d.ends)) tell(g, d.missed > 9 ? 'info' : 'good', `The deal with ${buyer(g, d.k).name} is over`, `It paid ${big(d.got)} on top of the usual price${d.missed ? `, and you fell short on ${d.missed} days` : ''}.`); g.deals = g.deals.filter(d => g.day < d.ends);
  if (rate > 60 && g.day - g.lastAsk > 40 && g.deals.length < 2 && r() < .02 && !g.hold) { const by = {}; for (const p of mine(g)) by[p.buyer] = (by[p.buyer] || 0) + (p.rate || 0); const [k, q] = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; if (g.deals.some(d => d.k === +k)) return; g.lastAsk = g.day; g.inbox.push({ kind: 'deal', k: +k, q: Math.max(20, Math.round(q * r.in(.6, 1.15) / 10) * 10), more: +r.in(.08, .18).toFixed(2), days: r.int(6, 12) * 10, now: Math.round(q) }); }
}
// ---- Answers ----
export function reply(g, pick) {
  const o = g.inbox[0]; if (!o) return null; const p = o.plot && plot(g, o.plot);
  if (o.kind === 'broken') { const w = p.wells.find(w => w.id === o.well), c = mendCost(w); if (pick === 'good') { if (!pay(g, c)) return 'Not enough cash'; w.broken = false; } else { if (!pay(g, Math.min(g.cash, c * .3))) return 'Not enough cash'; w.broken = false; w.pump = Math.max(1, w.pump - (hash(g.day, w.id, g.seed) < .45 && w.pump > 1 ? 1 : 0)); if (w.pump < PUMPS.length && hash(g.day, w.id, g.seed) < .45 && PUMPS[w.pump + 1]) o.worse = true; } }
  if (o.kind === 'deal' && pick === 'yes') g.deals.push({ k: o.k, q: o.q, more: o.more, ends: g.day + o.days, got: 0, missed: 0 });
  if (o.kind === 'bust') return null; if (o.kind === 'warn') g.warned = true; if (o.kind === 'bank') { g.cash += 450e3; g.debt += 450e3; g.saved++; } if (o.kind === 'sale') { if (pick === 'skip') { openSale(g, p.id); pass(g); return closeSale(g); } return openSale(g, p.id); } g.inbox.shift(); return null;
}
export const mendCost = w => Math.round(PUMPS[w.pump].cost * .22);
export function saleNow(g, id) { const p = plot(g, id); if (!p || p.owner) return 'It is not for sale'; if (p.lot) return 'It is sold with the others on 1 March'; if (p.scanning) return 'Wait for the scan first'; g.inbox.push({ kind: 'sale', plot: p.id }); return null; }
export function buyRig(g) { const R = RIGS[g.rig + 1]; if (!R) return 'This is the best there is'; if (!pay(g, R.cost)) return 'Not enough cash'; g.rig++; return null; }
export function buyCrew(g) { const C = CREWS[g.crews + 1]; if (!C) return 'This is the best there is'; if (!pay(g, C.cost)) return 'Not enough cash'; g.crews++; hire(g); return null; }
export const TITLES = [[0, 'Dreamer'], [1, 'Wildcatter'], [150, 'Oil producer'], [600, 'Oil company'], [2500, 'Major company'], [9000, 'Oil baron']], title = g => TITLES.filter(([q]) => g.best >= q).at(-1)[1];
export const GOALS = [['Buy your first land', g => mine(g).length > 0], ['Strike oil', g => g.hits > 0], ['Sell your first barrel', g => g.sold > 0], ['Pump 100 barrels a day', g => g.best >= 100], ['Put two wells on one piece of land', g => mine(g).some(p => live(p).length > 1)], ['Lay a pipe to a buyer', g => mine(g).some(p => p.parts.out >= 3)], ['Pump 500 barrels a day', g => g.best >= 500], ['Buy a power rig', g => g.rig >= 3], ['Run a big field', g => mine(g).some(p => fieldRank(p) >= 4)], ['Pump 2,500 barrels a day', g => g.best >= 2500], ['Strike a giant', g => g.plots.some(p => p.struck && p.size === 'giant')], ['Pump 9,000 barrels a day', g => g.best >= 9000]];
export const goal = g => GOALS.find(([, f]) => !f(g))?.[0] || 'You have done it all. Keep growing';
// The one thing most worth doing now, so that nobody has to hunt through pages for it. act: what the button does.
export function nextStep(g) {
  const M = mine(g), at = (p, text, btn, act) => ({ plot: p.id, text, btn, act }), idle = p => !p.wells.some(w => w.state !== 'dry');
  for (const p of M) if (p.hole) return at(p, `The rig is standing at ${p.name}`, 'Carry on drilling', ['drill']);
  if (g.cash < 240e3 && credit(g) > 5e4 && !g.debt && M.reduce((a, p) => a + (p.rate || 0), 0) < 45) return { plot: null, text: 'You are short of cash. The bank will lend you enough to carry on.', btn: `Borrow ${big(Math.min(250e3, credit(g)))}`, act: ['borrow', Math.min(250e3, credit(g))] };
  for (const p of M) if (idle(p) && !(p.missed > 1) && !p.dead) return at(p, `${p.name} is yours. Find the oil.`, 'Drill', ['drill']);
  for (const p of M) if (!p.parts.tank && !busyWith(p, 'site') && p.wells.some(w => w.hit)) return at(p, `The oil at ${p.name} has nowhere to go yet`, `Build a site, ${big(SITE)}`, ['site']);
  for (const p of M) for (const w of p.wells) if (w.state === 'on' && !w.pump && !busyWith(p, 'pump', w.id)) { const to = suits(p, w); return at(p, `Well ${w.n} at ${p.name} has no pump`, `${PUMPS[to].name}, ${big(pumpCost(w, to))}`, ['pump', w.id, to]); }
  for (const p of M) { const c = chain(g, p), key = c.weak, lost = key && key !== 'rock' ? c.L.slice(0, c.L.findIndex(o => o[0] === key)).at(-1)[2] - c.now : 0; if (lost < Math.max(20, c.now * .15)) continue; if (key === 'pump') { const w = p.wells.filter(w => w.state === 'on' && !w.broken && !busyWith(p, 'pump', w.id) && PUMPS[w.pump + 1] && potential(p, w) > PUMPS[w.pump].lift * 1.4).sort((a, b) => potential(p, b) - potential(p, a))[0]; if (w) { const to = Math.max(w.pump + 1, suits(p, w)); return at(p, `Well ${w.n} at ${p.name} could give more than its pump can lift`, `${PUMPS[to].name}, ${big(pumpCost(w, to))}`, ['pump', w.id, to]); } } else if (!busyWith(p, key) && PARTS[key].ranks[p.parts[key] + 1]) return at(p, key === 'clean' ? `Cleaning is holding back ${p.name}` : `${p.parts.out < 3 ? 'The trucks' : 'The pipe'} cannot keep up at ${p.name}`, `${PARTS[key].ranks[p.parts[key] + 1][0]}, ${big(partCost(g, p, key, p.parts[key] + 1))}`, ['part', key]); }
  for (const p of M) if (p.struck && !canDrill(g, p) && !p.wells.some(w => w.state === 'drilling') && full(p) > .62 && p.size !== 'small') return at(p, `There is plenty of oil left at ${p.name}`, 'Drill another well', ['drill']);
  if (early(g)) { if (g.round.phase) return { plot: null, text: 'The land sale is on', btn: 'See the land', act: ['land'] }; const L = lots(g), n = g.round.day - g.day, a = L.find(p => p.scanning), left = L.filter(p => !p.skip && p.scan < 2); if (a) return at(a, `Your crew is at ${a.name}. The land sale is in ${n} days`, 'Look', ['look']); return { plot: null, text: left.length && n > 3 ? `Land sale in ${n} days. Which rumour will your crew check${L.some(p => p.scan) ? ' next' : ' first'}?` : `Land sale in ${n} days`, btn: 'See the land', act: ['land'] }; }
  const l = forSale(g).filter(p => !p.skip), a = l.find(p => p.scanning), b = l.find(p => p.scan < 2 && p.sale - g.day > 9); if (a) return at(a, `Your crew is scanning ${a.name}`, 'Look', ['look']); if (b) return at(b, `${b.name} is for sale in ${b.sale - g.day} days. Find out what is under it.`, 'Look', ['look']); return l[0] ? at(l[0], `Next sale: ${l[0].name}, in ${Math.max(0, l[0].sale - g.day)} days`, 'Look', ['look']) : null;
}
// The smallest pump that can lift most of what a well could give.
export const suits = (p, w) => { const q = potential(p, w), k = PUMPS.findIndex((o, n) => n && o.lift >= q * .85); return k < 0 ? PUMPS.length - 1 : k; };
export const full = p => p.left.reduce((a, b) => a + b, 0) / Math.max(1, p.left.length);
export { big, sizeOf };
