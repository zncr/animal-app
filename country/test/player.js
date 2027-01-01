// A sensible player who only uses what the buttons use, and only knows what the screens show (signs). Acts every few seconds, saves up for the goal, and looks before buying.
import * as R from '../js/rules.js';
const { N } = R;

export function player(seed, o = {}) { return { g: R.newGame(seed, o.hard ?? 1), careless: false, s: 0, think: 0, every: 6, share: .9, low: 1e18, loans: 0, at: [], seen: [], claims: true, ...o }; }
const place = (g, key) => R.places(g).find(o => o.key === key), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const outgo = g => Object.values(g.cost || {}).reduce((a, v) => a + v, 0);   // what a day costs, sales or not
const running = g => g.yards.reduce((a, y) => a + y.units.reduce((b, u) => b + R.UNITS[u.t].run[u.k - 1], 0), 0);
const value = (g, p) => { const s = R.signs(g, p); return s.worth ?? (s.odds == null ? 0 : s.odds * 6e5 * 1.8 ** (p.level - 1)); };   // what a look says it is worth

// ---- The land sale ----
function go(g, l, max) { if (max < l.ask || R.goLot(g, l.id)) return; const s = g.sale.live; if (s.sealed) R.tender(g, Math.max(l.ask, max * .85)); else while (!s.done) if (s.lead === 0) R.answer(g); else if (R.nextBid(s) <= max) R.bid(g); else R.letGo(g); R.doneLot(g); }
function sale(P) {
  const g = P.g; if (R.goSale(g)) return; const saving = R.GOALS[g.goal]?.tool === 'refinery', dry = !g.yards.some(y => R.wells(y).some(w => w.hit)), keep = P.careless ? 1e5 : saving ? Math.min(1.8e6, g.cash * .6) : dry ? Math.min(7.5e5, g.cash * .5) : 1.5e5 + Math.min(1.5e6, outgo(g) * 25);
  const L = g.sale.lots.map(l => ({ l, p: R.plot(g, l.id) })).filter(({ p }) => (R.signs(g, p).odds ?? 0) > .5).sort((a, b) => value(g, b.p) - value(g, a.p)); for (const { l, p } of L) if (!(dry && g.sale.lots.filter(l => l.who === 0).length > 1)) go(g, l, Math.min(g.cash - keep, value(g, p) * (g.cash > 6e6 ? 2.5 : P.share)));
  if (dry && !g.sale.lots.some(l => l.who === 0)) for (const l of g.sale.lots) if (!g.sale.lots.some(l => l.who === 0) && !l.done && (R.signs(g, R.plot(g, l.id)).odds ?? (P.careless ? .5 : 0)) > .4) go(g, l, Math.min(g.cash - keep, 5e5)); R.endSale(g);
}

// ---- Drilling: round granite, gas and other holes, down to the bottom of the shape, then along ----
export function way(g, y, w, k) {
  const G = y.G, p = G.pockets[k], back = new Map(), Q = []; w.hole.forEach(([c, r], i) => { back.set(G.at(c, r), -1 - i); Q.push([c, r]); }); let best = null;
  while (Q.length) { const [c, r] = Q.shift(), i = G.at(c, r); if (G.pid[i] === k && r < p.water && back.get(i) >= 0 && (!best || r > best[1])) best = [c, r]; for (const [a, b] of [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]]) { const x = c + a, z = r + b, j = G.at(x, z), o = G.pid[j]; if (x < 1 || x > G.C - 2 || z > G.R - 2 || z < 2 && x !== R.mouth(w) || back.has(j) || G.rock[j] === R.GRANITE && g.tools.bit < 3 || R.pipeAt(y, x, z) || o === k && z >= p.water || o >= 0 && G.pockets[o].kind === 'gas' && y.left[o] > 0 && g.tools.gas < 2) continue; back.set(j, i); Q.push([x, z]); } }
  if (!best) return null; const L = []; let i = G.at(...best); while (i >= 0) { L.unshift(i); i = back.get(i); } return { from: -1 - i, steps: L.slice(1) };
}
// Mud that holds what is known of the pocket, or the middle one when nobody has measured it.
const mix = (g, y, k) => { const o = R.signs(g, { ...R.plot(g, y.id), owner: 0 }).list.find(o => o.k === k), push = o?.push; g.mud = push == null ? 2 : push - .14 * R.skill(g, 'drill') < R.MUD[1].holds ? 1 : push - .14 * R.skill(g, 'drill') < R.MUD[2].holds ? 2 : 3; };
export function drill(g, y, w, k, careless = g.careless) {
  if (careless) g.mud = 1; else { mix(g, y, k); }
  const G = y.G, p = G.pockets[k], T = way(g, y, w, k); if (!T) return w.bad = true, 0; let from = T.from, n = 0; const wet = () => y.wet?.includes(k), dig = (c, r) => { if (g.cash < R.holeCost(y, c, r, g) + 3e4) return false; if (!careless && (y.bit ?? 1) < .12) R.newBit(g, y); if (R.dig(g, y, w, from, c, r)) return false; from = w.hole.length - 1; n++; return !(w.fire > 0) && !wet(); };
  for (const i of T.steps) if (!dig(i % G.C, i / G.C | 0)) { if (wet() || g.cash > 2e5 && !(w.fire > 0)) w.bad = true; return n; } const end = from; for (const d of [1, -1]) { from = end; for (let m = 0; m < 8; m++) { const [c, r] = w.hole[from]; if (c + d < 1 || c + d > G.C - 2 || G.pid[G.at(c + d, r)] !== k || g.cash < 1.5e5 || !dig(c + d, r)) break; } } return n;
}
export function pump(g, y, k) { g.cur = y.id; const p = y.G.pockets[k], X = [...Array(y.G.W).keys()].sort((a, b) => Math.abs(a * 2 + 1 - p.x) - Math.abs(b * 2 + 1 - p.x)); for (const x of X.slice(0, 5)) if (!R.noPut(g, y, 'well', x, 0)) { if (R.put(g, 'well', x)) return null; const w = y.units.at(-1); w.aim = k; drill(g, y, w, k); return w; } return null; }
const known = (y, k) => { for (let i = 0; i < y.G.N; i++) if (y.G.pid[i] === k && R.seenAt(y, i) > 0) return true; return false; };

// ---- Pipelines ----
export function join(g, a, b, size = 1) { const path = R.autoRoute(g, a, b); if (!path?.length) return false; const q = R.quote(g, path, size), B = R.boosts(g, path); if (!q.cost || q.cost + (size > 1 ? B.cost : 0) > g.cash - 1.5e5 || R.build(g, path, size)) return false; for (const i of B.at) if (g.cash > 3.5e5) R.putBig(g, 'boost', i % N, i / N | 0); return true; }
function refinery(P) { const g = P.g, y = [...g.yards].sort((a, b) => b.rate - a.rate)[0], J = R.joined(g, y)[0]; if (!J) return false; const e = J.path.at(-1), X = e % N, Z = e / N | 0; let best = null; for (let x = X - 9; x <= X + 9; x++) for (let z = Z - 9; z <= Z + 9; z++) { if (R.noBig(g, 'refinery', x, z)) continue; const c = R.bigCost(g, 'refinery', x, z), d = Math.hypot(x + 1 - X, z + 1 - Z) + (c - R.BIG.refinery.cost) / 5e4; if ((!best || d < best.d) && c < g.cash - 3e5) best = { x, z, d }; } if (!best || R.putBig(g, 'refinery', best.x, best.z)) return false; const o = R.places(g).filter(o => o.kind === 'refinery').at(-1); join(g, place(g, 'y' + y.id), o); join(g, o, place(g, J.to.key)); return true; }

// ---- Nothing talked of is left to look at: peg out a spot of your own, close to oil you have already struck ----
function explore(P) {
  const g = P.g; if (!P.claims || g.cash < 1.6e6 || !g.yards.length) return false; const next = g.plots.find(p => p.state === 'spot' && p.owner == null && p.known === 1 && R.signs(g, p).odds > .4 && !g.crews.some(c => c.plot === p.id)); if (next) return R.scanCost(g, next, 2) < g.cash * .1 && !R.scan(g, next.id, 2);
  const Y = g.yards.filter(y => y.rate > 0); if (!Y.length) return false; P.pegs = (P.pegs || 0) + 1; const s = R.site(g, R.plot(g, Y[P.pegs % Y.length].id)), a = P.pegs * 2.4, d = 7 + P.pegs * 1.7 % 9, f = R.fitSpot(g, Math.round(s.x + 3 + Math.cos(a) * d), Math.round(s.z + 2 + Math.sin(a) * d)); return !!f && !R.scan(g, R.stake(g, ...f), 1);
}
// ---- One thing at a time. Gives back how many extra seconds it took. ----
function act(P) {
  const g = P.g; if (g.cash < 0 || g.yards.length && g.cash < 4e5 && (g.rate || 0) < 350 && g.debt < 2e6 && R.credit(g) > 4e5) { if (!R.borrow(g)) P.loans++; } if (R.canSale(g)) { if (g.yards.length && !(g.rate > 1) && g.cash < 9e5 && !R.borrow(g)) P.loans++; return sale(P), 0; }
  for (const y of g.yards) for (const w of R.wells(y)) { g.cur = y.id; if (w.gush > 0) R.cap(g, w.id); while (w.fire > 0) R.douse(g, w.id); if (w.broken) R.mend(g, y, w.id); }
  const near = p => g.t + R.scanDays(g, p.known + 1) + 5 < g.saleAt, want = p => !g.crews.some(c => c.plot === p.id) && !R.noScan(g, p, p.known + 1);
  while (R.crewsFree(g) > 0) {
    const own = g.yards.map(y => R.plot(g, y.id)).find(p => p.known < 2 && want(p)); if (own && R.scanCost(g, own, 2) < g.cash * .5 && !R.scan(g, own.id, 2)) continue;
    const L = g.lots.map(id => R.plot(g, id)).filter(p => p.owner == null && p.works == null && want(p) && near(p)), look = P.careless ? L.filter(p => p.known < 1) : L.filter(p => p.known === 0 || p.known === 1 && R.signs(g, p).odds > .42 || p.known === 2 && R.signs(g, p).odds > .45 && R.signs(g, p).odds < .93 && g.cash > 1.4e6 * 1.35 ** (p.level - 1)); // Nothing found yet: everything hangs on the first land, so look properly at once, and prove the best shape with a test hole if there is time.
    if (!running(g) && !P.careless) { const best = L.concat(g.lots.map(id => R.plot(g, id)).filter(p => p.known === 2 && p.owner == null && want(p))).filter((p, i, A) => A.indexOf(p) === i && R.signs(g, p).list.length).sort((a, b) => R.signs(g, b).odds - R.signs(g, a).odds)[0], o = best && [...R.signs(g, best).list].sort((a, b) => b.odds - a.odds)[0]; const raw = L.filter(p => p.known < 2 && g.t + R.scanDays(g, 2) + 6 < g.saleAt).sort((a, b) => a.level - b.level || a.k - b.k)[0]; if (raw && R.scanCost(g, raw, 2) < g.cash * .12 && !R.scan(g, raw.id, 2)) continue; if (o && !o.sure && o.odds > .35 && !best.cored && R.scanCost(g, best, 4) < g.cash * .12 && !R.scan(g, best.id, 4, o.k)) continue; }
    if (running(g) && g.yards.length && g.saleAt - g.t > 30 && g.cash < 9e5) break; const p = look.sort((a, b) => a.known - b.known || (R.signs(g, b).odds || 0) - (R.signs(g, a).odds || 0) || a.level - b.level).find(p => R.scanCost(g, p, p.known + 1) < (g.cash - (running(g) ? 2.5e5 : 4.5e5)) * .25 || !running(g) && !p.known && g.cash > 3e5);
    if (p ? R.scan(g, p.id, p.known + 1) : !(P.careless || (g.day || 0) > 2e3 && g.cash > 8e5) || !explore(P)) break;
  }
  // In trouble: borrow, sell the worst land, let people go.
  if (g.cash < 1.2e5 + outgo(g) * 15) { if (R.credit(g) > 5e4 && !R.borrow(g)) P.loans++; else if (g.yards.length > 1) { const y = [...g.yards].sort((a, b) => a.rate - b.rate)[0]; if (y.rate < 60) { R.sellLand(g, y.id); return 2; } } for (const j in g.staff) if (g.cash < 0) R.letOff(g, j); }
  if (!P.careless && g.open.people) for (const j of ['geo', 'drill', 'eng', 'deal']) if (!g.staff[j]) { const p = g.people.filter(p => p.job === j && p.wage < (g.day || 0) * .15 && R.sign(p) < g.cash * .1).sort((a, b) => b.skill - a.skill)[0]; if (p && !R.hire(g, p.id)) return 1; }
  if (!P.careless && g.open.deal && !g.deal && g.price > 54) R.signDeal(g);
  if (g.leak) R.mendLeak(g);
  // Land that looks empty: look once more with the best scan, then sell.
  if (!P.careless) for (const y of g.yards) { const p = R.plot(g, y.id), o = R.signs(g, p); if (p.known > 1 && !R.wells(y).some(w => w.hit) && o.list.every(q => q.sure || q.odds < .22)) { if (p.known < 3 && g.cash > 7e5 && !R.noScan(g, p, 3) && !R.scan(g, y.id, 3)) return 1; if (!g.crews.some(c => c.plot === y.id) && g.t - y.since > 10) { R.sellLand(g, y.id); P.dry = (P.dry || 0) + 1; return 1; } } }
  // Land proven dry costs rent for nothing.
  for (const y of g.yards) if (y.G.pockets.every((p, k) => p.kind === 'gas' || y.wet?.includes(k)) && g.t - y.since > 30) { R.sellLand(g, y.id); P.dry = (P.dry || 0) + 1; return 1; }
  if (g.tools.crew > 1) for (const y of g.yards) for (const w of R.wells(y)) { g.cur = y.id; if (!R.noFrack(g, y, w) && w.rate > 20 && w.can < R.UNITS.well.rate[w.k - 1] * .8 && R.frackCost(y) < g.cash * .12) return R.frack(g, w.id), 2; if (!R.noFlood(g, y, w) && R.floodCost(y) < g.cash * .12) return R.flood(g, w.id), 2; }
  // A find of your own that looks good is bought at once.
  if (P.claims) for (const p of g.plots.filter(p => p.state === 'spot' && p.known > 1 && p.owner == null)) { const c = R.spotCost(g, p); if (R.signs(g, p).odds > .6 && c < R.signs(g, p).worth && c + 8e5 < g.cash && !R.buy(g, p.id)) { P.bought = (P.bought || 0) + 1; return 0; } }
  const G = R.GOALS[g.goal], big = G?.tool === 'refinery' ? R.BIG.refinery.cost + 6e5 : G?.tool === 'port' ? 3.3e6 : 0, spare = (hold = 0) => g.cash - 1.5e5 - Math.min(5e5, running(g) * 10) - hold, links = y => R.joined(g, y), towns = (y, all) => { const J = links(y), o = place(g, 'y' + y.id); return all.filter(t => !J.some(j => j.to.key === t.key)).sort((a, b) => far(a, o) - far(b, o)); };
  // The goal comes first when it is something to buy.
  if (G?.tool === 'tools') for (const t of ['hole', 'scan', 'crews', 'bit', 'fix']) if (R.TOOLS[t].cost[g.tools[t]] < g.cash - 3e5) return R.buyTool(g, t), 0;
  if (G?.tool === 'refinery' && g.cash > R.BIG.refinery.cost + 6e5 && !g.big.some(b => b.t === 'refinery') && refinery(P)) return 15;
  if (G?.tool === 'port' && !g.port && g.cash > R.PORT[0] + 8e5 && !R.buyPort(g)) return 5;
  if (G?.tool === 'refinery' && (g.day || 0) > 12e3) {   // saves up, and joins it to a land and a town
    const r = R.places(g).find(o => o.kind === 'refinery'); if (!r) return 0; const near = (L, o) => L.sort((a, b) => far(a, o) - far(b, o)), Y = near(g.yards.filter(y => y.rate > 50).map(y => place(g, 'y' + y.id)), r); if (!Y.some(o => R.joined(g, o.y).some(j => j.to.key === r.key))) return Y[0] && join(g, Y[0], r) ? 10 : 0; if (!g.flows.some(f => f.what === 'fuel') && g.cash > 6e5) for (const t of near(R.buyers(g).filter(t => t.kind === 'town'), r)) if (join(g, r, t)) return 10;
  }
  if (G?.tool === 'clean') { const y = [...g.yards].sort((a, b) => b.rate - a.rate)[0]; if (y && g.cash > R.unitCost(y, 'clean') + 3e5) return R.addClean(g, y), 0; }
  for (const y of g.yards) for (const w of R.wells(y)) if (!w.hit && !w.bad && !(w.fire > 0) && g.cash > 1.5e5) { g.cur = y.id; return drill(g, y, w, w.aim ?? 0) * .2; }
  // Shapes nobody has drilled into yet. They may hold oil or water: there is only one way to find out. With a plain scanner gas looks the same too.
  for (const y of g.yards) { g.cur = y.id; const p0 = R.plot(g, y.id); if (p0.known < 2 && !/[1-3]/.test(y.seen)) { if (g.cash > 3e5 && !g.crews.some(c => c.plot === y.id) && !R.crewsFree(g)) continue; if (g.crews.some(c => c.plot === y.id)) continue; }
    const W = R.wells(y), O = R.signs(g, p0).list, L = y.G.pockets.map((p, k) => ({ p, k, o: O.find(o => o.k === k) })).filter(({ p, k, o }) => o && (o.sure !== 'gas' && o.gas < .5) && (!P.careless ? o.odds > (W.some(w => w.hit) ? .4 : .22) : true) && !y.wet?.includes(k) && !W.some(w => w.hit?.includes(k) || w.aim === k)).sort((a, b) => b.o.odds * b.o.size - a.o.odds * a.o.size); const idle = W.find(w => w.bad && !w.hit && !(w.fire > 0));
    if (L.length && idle && g.cash > 1.5e5) { const next = L.find(o => !idle.tried?.includes(o.k) && way(g, y, idle, o.k)); if (next) { idle.bad = false; idle.aim = next.k; idle.tried = [...(idle.tried || []), next.k]; return drill(g, y, idle, next.k) * .2; } } if (L.length && y.units.length < 12 && (!W.some(w => w.hit) || links(y).length) && g.cash > R.unitCost(y, 'well') + (W.some(w => w.hit) ? 3e5 + outgo(g) * 20 : 1e5)) { const w = pump(g, y, L[0].k); if (w) return 4 + w.hole.length * .2; } }
  for (const y of g.yards) if (y.rate > 5) {
    const J = links(y), o = place(g, 'y' + y.id); if (!J.length) { const t = towns(y, R.places(g).filter(o => o.kind !== 'land'))[0]; if (join(g, o, t, y.rate > 200 && g.cash > 2.5e6 ? 2 : 1)) return 10; if (y.rate > 40 && g.cash < 1.5e6) { if (R.credit(g) > 4e5 && !R.borrow(g)) P.loans++; return 0; } }
    else if (y.tight && spare() > 4e5) { const w = J.sort((a, b) => a.path.length - b.path.length).find(w => w.path.some(i => g.lines[i] < 3)), s = w ? Math.min(...w.path.map(i => g.lines[i])) : 3; if (s < 3) { const q = R.quote(g, w.path, s + 1); if (q.cost > 0 && q.cost < spare() * .9) return R.build(g, w.path, s + 1), 0; } else if (spare() > 1e7) { const t = towns(y, R.places(g).filter(o => o.kind !== 'land'))[0]; if (t && join(g, o, t, 3)) return 10; } }
    else if (y.stock > 1500 && y.truck > 25 && spare() > 1.5e6) { const t = towns(y, R.buyers(g))[0]; if (t && join(g, o, t, 2)) return 10; } }
  if (G?.say.includes('second town') && g.cash > 6e5) { const y = g.yards.find(y => links(y).length); if (y) for (const t of towns(y, R.buyers(g).filter(t => t.kind === 'town'))) if (join(g, place(g, 'y' + y.id), t)) return 10; }
  if (G?.say.includes('fuel') && g.cash > 1e6) { const r = R.places(g).find(o => o.kind === 'refinery'); if (r) for (const y of [...g.yards].sort((a, b) => b.rate - a.rate)) if (!links(y).some(j => j.to.key === r.key) && join(g, place(g, 'y' + y.id), r)) return 10; }
  if (g.open.clean) for (const y of g.yards) if (!y.units.some(u => u.t === 'clean') && y.rate > 0 && g.cash > R.unitCost(y, 'clean') + 2e5) return R.addClean(g, y), 0;
  if (g.saleAt - g.t < 50 && g.yards.length < 3 && g.cash < 2.5e6 && g.lots.some(id => R.signs(g, R.plot(g, id)).odds > .6)) return 0;
  for (const y of g.yards) { g.cur = y.id; const top = R.maxRank(g); for (const w of R.wells(y)) if (w.can > R.UNITS.well.rate[w.k - 1] * 1.05 && w.k < top && R.rankCost('well', w.k + 1) < spare(big * .5) * .5) return R.raise(g, w.id), 0; const c = y.units.find(u => u.t === 'clean'); if (c && c.rate > R.UNITS.clean.rate[c.k - 1] * .97 && c.k < top && R.rankCost('clean', c.k + 1) < spare(big * .5) * .4) return R.raise(g, c.id), 0; }
  const B = g.big.filter(b => b.t === 'refinery'); if (g.open.refinery && (!B.length || B.length < 4 && spare() > 1.5e7 && B.every(b => b.k > 2 && b.rate > R.BIG.refinery.cap[2] * .8)) && spare() > R.BIG.refinery.cost + 6e5 && refinery(P)) return 15; for (const b of B) if (b.k < 3 && b.rate > R.BIG.refinery.cap[b.k - 1] * .9 && spare() > R.BIG.refinery.up[b.k] * 1.3) return R.raiseBig(g, b.id), 0;
  const best = [...g.yards].sort((a, b) => b.rate - a.rate)[0]; if (g.open.port && g.port < 3 && spare() > R.PORT[g.port] * 1.3 && (!g.port || (g.use.portoil || 0) > 3000 * g.port) && !R.buyPort(g)) return 5; if (g.port && !g.flows.some(f => f.to.key === 'port') && spare() > 1e6 && best && join(g, place(g, 'y' + best.id), place(g, 'port'))) return 10;
  if (g.open.tools) for (const [t, k] of [['hole', 1], ['crew', .8], ['bit', .5], ['fix', .6], ['scan', .5], ['crews', .5], ['gas', .5]]) { const c = R.TOOLS[t].cost[g.tools[t]]; if (c == null || t === 'gas' && !g.open.gas || t === 'bit' && g.tools.bit > 2) continue; if (c < spare(big) * .5 * k || G?.tool === 'tools' && c < g.cash - 1.5e5) return R.buyTool(g, t), 0; } if (g.debt && spare(big) > 3e6) R.repay(g); return 0;
}
// Plays until a time in seconds, or until stop(P) says so.
export function play(P, until, { dt = .05, stop = null } = {}) { const g = P.g; g.careless = P.careless; while (P.s < until && !stop?.(P) && !g.over) { R.tick(g, dt); P.s += dt; P.think += dt; if (P.think > P.every && P.s > 15) P.think = -act(P); while (P.at.length < g.goal) P.at.push(+(P.s / 60).toFixed(1)); P.low = Math.min(P.low, g.cash); for (const e of g.ev.splice(0)) { if (e.k === 'poor' && R.credit(g) > 5e4 && !R.borrow(g)) P.loans++; if (e.k !== 'go') P.seen.push([+(P.s / 60).toFixed(1), e]); } } return P; }
