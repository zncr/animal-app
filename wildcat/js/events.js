// Events: the economy, nature, accidents and home politics. The table is EVENTS in data.js; this file decides when things
// happen, does them, and undoes them when their time is up.
// g.effects = [{ id, kind, name, from, ends, ... }] holds everything that lasts. Kinds: shut (ids), price (good, by),
// demand (good, by), tax (by), cost (by), slump (by), and warn (ev, target, ready) for trouble that has shown signs.
import { EVENTS, HARSH_RULES, UPKEEP, REGIONS, GOODS, FLUIDS, BUILDINGS } from './data.js';
import { biome } from './geology.js';
import { clamp } from './rng.js';
import { cost, pay, earn, tell, date, active, stopped } from './money.js';

export function start(g) { g.effects = []; g.upkeep = 'normal'; g.wear = .4; g.ask = null; g.asked = -60; g.lastBad = 0; g.last = {}; g.past = []; }
const rules = g => HARSH_RULES[g.harsh] || HARSH_RULES.fair;
const money = c => '$' + Math.round(c).toLocaleString('en-GB'), low = s => s[0].toLowerCase() + s.slice(1);

// ---- What can be hit ----
// Everything you own that fits a need, as { id, i }.
export function assets(g, need) {
  const W = g.world, wells = g.wells.filter(w => w.owner === 1 && w.state === 'flowing').map(w => ({ id: 'w' + w.id, i: w.i, w })), nodes = g.nodes.filter(n => !n.on && n.key !== 'office').map(n => ({ id: 'n' + n.id, i: n.i, n }));
  const sea = o => W.height[o.i] < 0, pipes = () => g.pipes.map(p => ({ id: 'p' + p.id, i: p.path[p.path.length >> 1], p }));
  return need === 'sea' ? [...wells, ...nodes].filter(sea) : need === 'well' ? wells : need === 'site' ? [...wells, ...nodes].filter(o => !sea(o)) : need === 'node' ? nodes
    : need === 'pipe' ? pipes().filter(o => o.p.km > 1) : need === 'liquid' ? pipes().filter(o => o.p.kind !== 'gas') : need === 'lift' ? wells.filter(o => g.nodes.some(n => n.on === o.w.id)) : nodes.filter(o => o.n.key === need);
}
export const nameOf = (g, id) => id[0] === 'w' ? g.wells.find(w => 'w' + w.id === id)?.name : id[0] === 'n' ? BUILDINGS[g.nodes.find(n => 'n' + n.id === id)?.key]?.name : (p => p && `${FLUIDS[p.kind].name} pipe`)(g.pipes.find(p => 'p' + p.id === id));
// Picks what an event strikes: one thing, or everything in one kind of country. Null if you have nothing that fits.
function aim(g, r, E) {
  if (!E.need) return {}; const all = assets(g, E.need).filter(o => !stopped(g, o.id) && (!E.where || E.where.includes(biome(g.world, o.i)))); if (!all.length) return null;
  const o = r.pick(all), place = biome(g.world, o.i); return { i: o.i, place, ids: E.wide ? all.filter(p => biome(g.world, p.i) === place).map(p => p.id) : [o.id], name: E.wide ? null : nameOf(g, o.id) };
}
const there = (g, t) => !t.ids || (t.ids = t.ids.filter(id => nameOf(g, id))).length > 0;

// ---- Doing it ----
const push = (g, e) => { g.effects.push({ id: g.next++, from: g.day, ...e }); };
// Carries out one do. size scales harm. Returns plain sentences on what it meant for you.
function carry(g, r, E, D, t, size, bad, cut = 1) {
  const out = [], ends = g.day + Math.round(r.in(...(D.days || E.days || [200, 300]))), soft = bad ? Math.min(1.5, size) : 1;
  for (const k in D.price || {}) { push(g, { kind: 'price', good: k, by: Math.log(1 + D.price[k]) * soft, ends, name: E.name }); out.push(`${GOODS[k].name} ${D.price[k] > 0 ? 'rises' : 'falls'} by about ${Math.round(Math.abs(D.price[k]) * soft * 100)}%.`); }
  for (const k in D.demand || {}) push(g, { kind: 'demand', good: k, by: D.demand[k], ends, name: E.name });
  if (D.slump) push(g, { kind: 'slump', by: D.slump * soft, ends, name: E.name });
  if (D.tax) push(g, { kind: 'tax', by: D.tax * soft, ends, name: E.name });
  if (D.cost) push(g, { kind: 'cost', by: 1 + (D.cost - 1) * soft, ends, name: E.name });
  if (D.wear) g.wear = clamp(g.wear + D.wear, 0, 1); if (D.trust) g.trust = clamp((g.trust || 0) + D.trust, -5, 10);
  if (D.grow && t.city != null) g.cities[t.city].people *= 1 + D.grow;
  if (D.gift) { const c = cost(g, r.in(...D.gift)); earn(g, c, 'Other income'); out.push(`You receive ${money(c)}.`); }
  if (D.shut && t.ids && cut > 0) {
    const days = Math.max(1, Math.round(r.in(...D.shut) * Math.min(1.8, size) * cut)); push(g, { kind: 'shut', ids: [...t.ids], ends: g.day + days, name: E.name, i: t.i }); const n = t.ids.length;
    out.push(`${n === 1 ? nameOf(g, t.ids[0]) + ' is' : n + ' sites are'} shut for ${days} ${days === 1 ? 'day' : 'days'}.`);
  }
  if (D.rigs) { const n = g.wells.filter(w => w.owner === 1 && w.state === 'drilling' && biome(g.world, w.i) === t.place), d = Math.max(1, Math.round(6 * size * cut)); for (const w of n) w.wait += d; if (n.length) out.push(`Your drilling there stops for ${d} days.`); }
  let bill = 0; if (D.bill && cut > 0) {
    const full = cost(g, r.in(...D.bill), t.i ?? null) * size * cut, most = Math.max(cost(g, 25e3), rules(g).insure * Math.max(0, g.cash)); bill = Math.min(full, most); pay(g, bill, 'Accidents and events');
    out.push(`It cost you ${money(bill)}.${full > most * 1.02 ? ` Your insurance paid the other ${money(full - most)}.` : ''}`);
  }
  return { out, bill };
}
export function strike(g, r, key, t = {}, ready = false) {
  const E = EVENTS[key], R = rules(g), size = E.good ? 1 : R.size, cut = ready ? E.prep.cut : 1, D = E.do || {}; g.last[key] = g.day; if (E.hard) g.lastBad = g.day;
  if (ready && cut === 0) { tell(g, 'good', `${E.name} avoided`, 'You acted in time, and nothing happened.', t.i ?? null); return; }
  const { out, bill } = carry(g, r, E, D, t, size, !E.good, cut); let gone = '';
  if (D.wreck && g.harsh === 'brutal' && !ready && r() < .4) { const id = t.ids[0]; gone = `Your ${low(nameOf(g, id))} is destroyed.`.replace('Your your', 'Your'); g.nodes = g.nodes.filter(n => 'n' + n.id !== id); g.pipes = g.pipes.filter(p => p.from !== id && p.to !== id); g.effects = g.effects.filter(e => !e.ids?.includes(id)); }
  const text = [ready ? 'You were ready, so the damage is small.' : '', E.what, gone, ...(gone ? out.filter(s => !s.includes('shut for')) : out)].filter(Boolean).join(' ');
  tell(g, E.good ? 'good' : E.group === 'world' ? 'info' : 'bad', E.name + (t.name && t.name !== 'Your refinery' ? `: ${/^Well \d/.test(t.name) ? t.name : t.name.toLowerCase()}` : t.place && E.wide ? ` in the ${low(REGIONS[t.place].name)}` : ''), text, t.i ?? null);
  g.past.unshift({ day: g.day, ev: key, text, bill, i: t.i ?? null }); if (g.past.length > 24) g.past.pop();
}

// ---- Things you can do ----
export const setUpkeep = (g, v) => { if (!UPKEEP[v]) return 'No such level'; g.upkeep = v; return null; };
export const prepCost = (g, e) => cost(g, EVENTS[e.ev].prep.bill * (e.target.ids?.length > 6 ? 1.5 : 1), e.target.i ?? null);
export function prepare(g, id) { const e = g.effects.find(e => e.id === id && e.kind === 'warn'); if (!e) return 'It is too late for that'; if (e.ready) return 'You have already done this'; const c = prepCost(g, e); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Upkeep'); e.ready = true; return null; }
// Pay a crew to work day and night. Halves the time that is left.
export const rushCost = (g, e) => cost(g, 6e3 * Math.max(1, e.ends - g.day) * Math.sqrt(e.ids.length), e.i ?? null);
export function rush(g, id) { const e = g.effects.find(e => e.id === id && e.kind === 'shut'); if (!e) return 'It is already running again'; if (e.rushed) return 'They are already working day and night'; const c = rushCost(g, e); if (c > g.cash) return 'Not enough cash'; pay(g, c, 'Upkeep'); e.rushed = true; e.ends = g.day + Math.max(1, Math.ceil((e.ends - g.day) / 2)); return null; }
export const askCost = (g, a) => a.bill ? cost(g, a.bill, g.ask?.target.i ?? null) : 0;
export function answer(g, k) {
  if (!g.ask) return 'That has been settled'; const E = EVENTS[g.ask.ev], a = E.ask[k], t = g.ask.target; if (!a) return 'Choose one of the answers'; const c = askCost(g, a); if (c && c > g.cash) return 'Not enough cash';
  if (c) pay(g, c, 'Politics'); const won = a.chance == null || g.r() < a.chance; g.rnd = g.r.state(); there(g, t);   // saved at once, so that loading does not change the luck
  if (!won && a.or.shut && t.ids?.length) { const place = t.place; t.ids = assets(g, 'site').filter(o => biome(g.world, o.i) === place).map(o => o.id); }
  const { out, bill } = carry(g, g.r, E, won ? a.do : a.or, t, 1, false); g.rnd = g.r.state(); const text = [won ? a.say : a.orSay, ...out].join(' ');
  tell(g, won ? 'info' : 'bad', E.name, text, t.i ?? null); g.past.unshift({ day: g.day, ev: g.ask.ev, text: `You chose: ${low(a.label)}. ${text}`, bill: bill + c, i: t.i ?? null }); if (g.past.length > 24) g.past.pop(); g.ask = null; return null;
}

// ---- Each day ----
// How likely an event is this year, before it is known whether there is anything to hit.
export function odds(g, key) {
  const E = EVENTS[key], R = rules(g); if ((E.from && g.year < E.from) || (E.to && g.year > E.to) || (E.months && !E.months.includes(date(g).getUTCMonth())) || (E.upkeep && E.upkeep !== g.upkeep)) return 0;
  return E.odds * (E.months ? 12 / E.months.length : 1) * (E.ask ? 1 : E.good ? R.good : R.odds) * (E.rate === 'wear' ? .25 + 1.9 * g.wear : 1);
}
export function day(g, r) {
  const over = g.effects.filter(e => e.ends <= g.day); g.effects = g.effects.filter(e => e.ends > g.day);
  for (const e of over) if (e.kind === 'warn') { if (there(g, e.target)) strike(g, r, e.ev, e.target, e.ready); }
    else if (e.kind === 'shut' && e.ids.some(id => nameOf(g, id))) tell(g, 'good', `${e.ids.length === 1 ? nameOf(g, e.ids[0]) + ' is' : 'Your sites are'} running again`, `${e.name}: repairs are done.`, e.i ?? null);
    else if (e.kind === 'tax' || e.kind === 'slump') tell(g, 'info', `${e.name}: over`, e.kind === 'tax' ? 'You no longer pay this share of your sales.' : 'Life is getting back to normal.');
  g.wear += ((UPKEEP[g.upkeep] || UPKEEP.normal).wear - g.wear) / 200;
  const tax = active(g, 'tax').reduce((a, e) => a + e.by, 0), sales = g.earned[g.earned.length - 1] || 0; if (tax && sales > 0) pay(g, sales * tax, 'Taxes');
  if (g.ask && g.day - g.asked > 30) answer(g, EVENTS[g.ask.ev].ask.findLastIndex(a => !a.bill));   // nobody answered, so the free answer stands
  if (g.day < 90) return;
  const R = rules(g); for (const key in EVENTS) {
    const E = EVENTS[key]; if (r() >= odds(g, key) / 365) continue;
    if (g.day - (g.last[key] ?? -9999) < (E.group === 'accident' ? 240 : 600) || (E.hard && g.day - g.lastBad < R.gap)) continue;
    if (E.do?.slump && active(g, 'slump').length) continue; if (E.do?.tax && active(g, 'tax').length > 1) continue;
    if (E.ask) { if (g.ask || g.day - g.asked < 125) continue; const t = aim(g, r, E); if (!t) continue; if (E.city) { const k = r.pick(Object.keys(g.cities)); t.city = +k; t.i = g.world.buyers[k].i; t.name = g.world.buyers[k].name; } g.ask = { ev: key, target: t }; g.asked = g.day; g.last[key] = g.day; continue; }
    const t = aim(g, r, E); if (!t) continue; if (E.warn && r() >= R.warn) { strike(g, r, key, t); continue; }
    if (E.warn) { g.last[key] = g.lastBad = g.day; push(g, { kind: 'warn', ev: key, target: t, ends: g.day + E.warn.days, name: E.warn.name, ready: false }); tell(g, 'bad', E.warn.name + (t.name && t.name !== 'Your refinery' ? `: ${/^Well \d/.test(t.name) ? t.name : t.name.toLowerCase()}` : ''), `${E.warn.text} You can act now, under Events in the Company tool.`, t.i ?? null); continue; }
    strike(g, r, key, t);
  }
}
