// Trouble and business: fixed-price deals, price wars, leaks, storms, spying, selling land, and the books.
import { rng, hash } from './ground.js';
import { N } from './world.js';
import { RIVALS, rock, plot, site, say, tell, pay, spend, take, nice, hardOf, skill, wells, wants, ceilings, redo, sure, worthOf, table } from './rules.js';

// ---- A fixed price for some months: safe when oil gets cheap, a pity when it gets dear, and a fine when you cannot deliver ----
export function offer(g) { const r = rng(g.seed + Math.floor(g.t / 30) * 17), q = nice(Math.max(40, (g.rate || 0) * r.in(.35, .65))); return { q: q >= 1000 ? Math.round(q / 50) * 50 : Math.max(40, Math.round((g.rate || 0) * r.in(.35, .65) / 10) * 10), price: Math.round(g.price * r.in(.9, .99) * (1 + .07 * skill(g, 'deal')) + 2), days: r.pick([150, 200, 250]) }; }
export function signDeal(g) { if (!g.open.deal) return 'Not yet'; if (g.deal) return 'One deal at a time'; if (!((g.rate || 0) > 60)) return 'Bring up more oil first'; const o = offer(g); g.deal = { ...o, end: g.t + o.days, short: 0 }; say(g, 'up', {}); return null; }
// Gives back what the deal adds to a day's sales. Oil you did not have has to be bought from others.
export function dealDay(g, sold) { const D = g.deal; if (!D) return 0; if (g.t >= D.end) { g.deal = null; tell(g, 'Your fixed-price deal has ended', ''); return 0; } const some = Math.min(D.q, sold), miss = D.q - some; D.lack = miss; return some * (D.price - g.price) - miss * g.price * .3; }

// ---- A price war: a rival floods your best town for a while ----
export function rivalWar(g, d, r) {
  const W = g.war; if (W) { if (g.t > W.end || g.rivals[W.who - 1].state !== 'up') { g.war = null; g.peace = g.t; return; } g.theirs[W.town + 'oil'] = (g.theirs[W.town + 'oil'] || 0) + W.q; return; }
  if (g.goal < 9 || g.t - (g.peace ?? 200) < 260 || r() > d * .012) return; const best = {}; for (const f of g.flows) if (f.what === 'oil' && f.to.kind === 'town') best[f.to.key] = (best[f.to.key] || 0) + f.q; const town = Object.keys(best).sort((a, b) => best[b] - best[a])[0], R = g.rivals.map((R, k) => ({ R, k: k + 1 })).filter(o => o.R.state === 'up' && o.R.cash > 1e6).sort((a, b) => b.R.cash - a.R.cash)[0]; if (!town || !R) return;
  const t = g.W.towns[+town.slice(1)], q = wants(g, { ...t, kind: 'town' }).oil * .5; g.war = { who: R.k, town, name: t.name, q, end: g.t + 85 }; tell(g, `${RIVALS[R.k - 1].name} starts a price war in ${t.name}`, 'It sells cheap there to push you out. Send your oil to another town, or wait.'); say(g, 'war');
}

// ---- A pipe leaks: it costs more each day until somebody mends it ----
export const leakCost = g => nice(4e4 * hardOf(g).cost * (1 + (g.t - g.leak.from) / 12));
export function leaks(g, d, r) {
  if (g.leak) { spend(g, 2200 * hardOf(g).cost * (1 + (g.t - g.leak.from) / 14) * d, 'repairs'); if (!g.lines[g.leak.i]) g.leak = null; else if (g.tools.fix > 2) mendLeak(g); return; }
  const L = Object.keys(g.lines); if (L.length < 12 || !g.flows.length || g.t - (g.leaked ?? 0) < 120 || r() > d * .00022 * Math.min(60, L.length) * [0, 1, .6, .25][g.tools.fix]) return; const live = [...new Set(g.flows.flatMap(f => f.path))]; if (!live.length) return; const i = live[Math.floor(r() * live.length)]; g.leak = { i, x: i % N, z: i / N | 0, from: g.t }; tell(g, 'A pipe is leaking', 'Mend it fast. Cleaning up costs more every day.'); say(g, 'leak');
}
export function mendLeak(g) { if (!g.leak) return 'Nothing leaks'; const c = leakCost(g); spend(g, c, 'repairs'); g.leak = null; g.leaked = g.t; say(g, 'mended', {}); return null; }

// ---- Storms: wells at sea stop while one is over them ----
export function storms(g, d, r) {
  const S = g.storm; if (S) { if (g.t > S.end) { g.storm = null; g.calm = g.t; for (const p of g.plots) if (p.stormy) { p.stormy = false; g.mark++; } } return; }
  if (g.t - (g.calm ?? 60) < 170 || r() > d * .012) return; const sea = g.plots.filter(p => p.owner === 0 && p.sea).map(p => site(g, p)), at = sea.length && r() < .8 ? sea[Math.floor(r() * sea.length)] : { x: N - 8, z: r() * N }; g.storm = { x: at.x + 3, z: at.z + 2, r: 13, from: g.t, end: g.t + 12 + r() * 10 }; let n = 0;
  for (const p of g.plots) { const s = site(g, p); if (p.sea && p.owner != null && Math.hypot(s.x + 3 - g.storm.x, s.z + 2 - g.storm.z) < 13) { p.stormy = true; if (p.owner === 0) { n++; const y = g.yards.find(y => y.id === p.id), w = wells(y).find(w => w.rate > 0); if (w && r() < .4) w.broken = 30; } } } g.mark++; if (n) { tell(g, 'A storm at sea', 'Your platforms stand still until it has passed.'); say(g, 'low'); }
}

// ---- Spying: find out how far the others will go for a land. Sometimes you are caught ----
export const spyCost = p => nice(4.5e4 * 1.35 ** (p.level - 1)), fineOf = g => nice(2.2e5 * (1 + (g.caught || 0) * .6) * hardOf(g).cost);
export function spy(g, id) { const p = plot(g, id); if (!p || p.owner != null || !g.lots.includes(id)) return 'Nothing to find out'; if (p.spied) return 'You know this already'; if (!pay(g, spyCost(p), 'other')) return 'Not enough money'; p.spied = ceilings(g, p).filter(([, v]) => v >= p.ask).map(([k, v]) => [k, nice(v * (.94 + .12 * hash(p.id, k, g.seed)))]); if (hash(p.id, g.round, g.seed + 3) < .22 + .1 * (g.caught || 0)) { const c = fineOf(g); spend(g, c, 'other'); g.caught = (g.caught || 0) + 1; tell(g, 'You were caught spying', `The fine is $${c.toLocaleString('en-US')}. People watch you more closely now.`); say(g, 'bad'); } else say(g, 'up', {}); return null; }

// ---- Selling a land you no longer want ----
export function landPrice(g, y) { const proven = y.left.reduce((a, v, k) => a + (y.G.pockets[k].kind === 'oil' && sure(plot(g, y.id))[k] === 'oil' ? v : 0), 0), works = y.units.reduce((a, u) => a + (u.t === 'well' ? 6e4 * u.k : 2e4 * u.k), 0); return nice(proven * 1.15 + works + 4e4 * y.level); }
export function sellLand(g, id) {
  const y = g.yards.find(y => y.id === id), p = plot(g, id), up = g.rivals.map((R, k) => ({ R, k: k + 1 })).filter(o => o.R.state === 'up').sort((a, b) => b.R.cash - a.R.cash)[0]; if (!y) return 'Not yours'; const v = landPrice(g, y); take(g, v, 'land');
  const all = rock(p).bbl; g.yards = g.yards.filter(o => o !== y); p.owner = up ? up.k : null; p.state = up ? 'sold' : 'rumour'; p.works = y.left.some((v, k) => rock(p).pockets[k].kind === 'oil' && v > 1e3) ? 1 : 0; p.out = all ? Math.max(0, Math.min(.69, 1 - y.left.reduce((a, v, k) => a + (rock(p).pockets[k].kind === 'oil' ? v : 0), 0) / all)) : 0; p.by = []; if (up) up.R.cash -= v * .6; if (g.cur === id) g.cur = g.yards[0]?.id ?? null; redo(g); tell(g, `You sold ${y.name}`, up ? `${RIVALS[up.k - 1].name} bought it.` : '', id); say(g, 'prize', { v }); return null;
}

// ---- The books: what came in and went out, month by month ----
export const KINDS = { sales: 'Oil sold', deal: 'Fixed-price deal', royalty: 'Landowners and tax', share: 'Investors', running: 'Running the pumps', wages: 'Office and wages', rent: 'Land rent', pipes: 'Looking after pipes', interest: 'Interest', scans: 'Scanning', land: 'Land', drilling: 'Drilling', building: 'Building', repairs: 'Repairs and clean-up', other: 'Other' };
export function booksDay(g, d) { if (Math.floor(g.t / 30) !== Math.floor((g.t - d) / 30)) { g.log.push({ t: Math.round(g.t), cash: Math.round(g.cash - g.debt), ...g.books }); g.books = {}; if (g.log.length > 26) g.log.shift(); } }
// Where the money goes if nothing changes: wells slowly give less, and everything else costs the same.
export function forecast(g, days = 120) { const now = g.day || 0, gross = (g.flowIn || 0), out = []; let c = g.cash, k = 1; for (let t = 10; t <= days; t += 10) { k *= .985; c += (now - gross * (1 - k)) * 10; out.push(Math.round(c)); } return out; }
export const lasts = g => { const F = forecast(g, 360), i = F.findIndex(v => v < 0); return i < 0 ? null : (i + 1) * 10; };
export function ending(g) { const T = table(g), me = T.findIndex(o => o.k === 0); return { t: Math.round(g.t), best: Math.round(g.best), place: me + 1, lands: g.yards.length, sold: Math.round(g.sold), worth: Math.round(worthOf(g)) }; }
