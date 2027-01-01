// What the tests share: a land of your own, a well that flows, and whole games played by player.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
import { makeWorld } from '../js/world.js';
import { makeLand } from '../js/ground.js';
import { player, play, way, pump, join } from './player.js';
const { N } = R, xy = i => [i % N, i / N | 0], place = (g, k) => R.places(g).find(o => o.key === k), near = (a, b, e, say) => assert.ok(Math.abs(a - b) <= e, `${say || ''} ${a} ${b}`);
const run = (g, s, dt = .05) => { for (let k = 0; k < s / dt; k++) { R.tick(g, dt); for (const y of g.yards) for (const w of R.wells(y)) if (w.broken) R.mend(g, y, w.id); } };
// One particular land, bought at a sale of its own. Money is no object while buying.
function win(g, p) { const c = g.cash; g.cash = 1e12; p.state = 'rumour'; g.lots = [p.id]; g.saleAt = g.t; assert.equal(R.goSale(g), null); assert.equal(R.goLot(g, p.id), null); const s = g.sale.live; if (s.sealed) R.tender(g, 1e11); else while (!s.done) { R.bid(g); R.answer(g); } assert.equal(s.lead, 0); R.doneLot(g); R.endSale(g); g.cash = c; return g.yards.at(-1); }
// A game with one land of yours and plenty of money. fit(plot, rock) picks the land.
function own(seed = 1, fit = (p, G) => p.good === 2) { for (let s = seed; ; s++) { const g = R.newGame(s), p = g.plots.find(p => fit(p, R.rock(p))); if (!p) continue; g.cash = 1e9; const y = win(g, p); g.saleAt = 1e9; g.goal = 99; return { g, y, p }; } }
const oilAt = y => y.G.pockets.map((p, k) => k).filter(k => y.G.pockets[k].kind === 'oil'), of = (y, kind) => y.G.pockets.findIndex(p => p.kind === kind);
function flowing(seed, fit) { const o = own(seed, fit); for (const k of oilAt(o.y)) { const w = pump(o.g, o.y, k); if (w?.hit) return { ...o, w }; } return flowing(o.g.seed + 1, fit); }
const oilIn = y => y.left.reduce((a, v, k) => a + (y.G.pockets[k].kind === 'oil' ? v : 0), 0), towns = (g, y) => { const o = R.site(g, R.plot(g, y.id)); return R.buyers(g).filter(t => t.kind === 'town').sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z)); };
function refinery(g, from, t) { const J = R.autoRoute(g, place(g, from), t), m = J[J.length >> 1], [X, Z] = xy(m); let best = null; for (let x = X - 14; x < X + 14; x++) for (let z = Z - 14; z < Z + 14; z++) if (!R.noBig(g, 'refinery', x, z)) { const d = Math.hypot(x - X, z - Z); if (!best || d < best.d) best = { x, z, d }; } assert.equal(R.putBig(g, 'refinery', best.x, best.z), null); return R.places(g).find(o => o.kind === 'refinery'); }
const { floor } = Math, every = (g, f, n = 3) => { for (let z = 0; z < N; z += n) for (let x = 0; x < N; x += n) f(x, z); }, inBox = (o, x, z) => x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d;
// What is really taken, worked out here on its own. Lands nobody talks of yet must not show.
const takenBy = (g, x, z, pegs = true) => [...g.W.towns, g.W.port, ...g.plots.filter(p => p.state !== 'quiet' && (pegs || p.owner != null || p.state !== 'spot')).map(p => R.site(g, p)), ...g.big.filter(b => b.t === 'refinery').map(b => ({ x: b.x, z: b.z, w: 3, d: 3 }))].some(o => inBox(o, x, z)) || g.W.roads.has(R.at(x, z)) || !!g.lines[R.at(x, z)], block = (g, x, z, w, d, pegs) => { for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) if (x + a >= N || z + b >= N || takenBy(g, x + a, z + b, pegs)) return true; return false; };
const spots = (g, r, n) => { const L = []; for (let k = 0; k < 4000 && L.length < n; k++) { const x = floor(r() * (N - 5)), z = floor(r() * (N - 3)); if (!R.noSpot(g, x, z)) L.push([x, z]); } return L; }, seq = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// Two lands with oil that both have a rival next door.
function neighbours(seed = 1) { const o = flowing(seed); const { g, y } = o; g.t = 200; y.since = 0; const s = R.site(g, R.plot(g, y.id)), n = g.plots.filter(p => p.owner == null).sort((a, b) => Math.hypot(R.site(g, a).x - s.x, R.site(g, a).z - s.z) - Math.hypot(R.site(g, b).x - s.x, R.site(g, b).z - s.z)); if (Math.hypot(R.site(g, n[0]).x - s.x, R.site(g, n[0]).z - s.z) > 14) return neighbours(g.seed + 1); n[0].owner = 1; n[0].state = 'sold'; n[0].works = 0; for (const p of n.slice(1, 9)) if (p.good) { const z = win(g, p); g.saleAt = 1e9; for (const k of oilAt(z)) if (pump(g, z, k)?.hit) break; z.since = 0; } g.rivals.forEach(r => { r.cash = 1e9; }); for (const p of g.plots) if (p.owner == null) { p.owner = 1; p.works = 0; } return o; }
const raided = (s = 1) => { for (; ; s++) { const { g } = neighbours(s); for (let k = 0; k < 12000; k++) { R.tick(g, .05); const y = g.yards.find(y => y.rival?.state === 'take'); if (y) return { g, y, V: y.rival }; } } };
// Many whole games, played by the player in player.js.
const games = (from, n, careless) => { const r = { bust: 0, won: 0 }; for (let s = from; s < from + n; s++) { const P = player(s * 101, { careless, every: 8 }); play(P, 2400, { dt: .1 }, P => P.g.won); if (P.g.over) r.bust++; if (P.g.won) r.won++; } return r; };
export { test, assert, R, makeWorld, makeLand, player, play, way, pump, join, N, xy, place, near, run, win, own, oilAt, of, flowing, oilIn, towns, refinery, floor, every, inBox, takenBy, block, spots, seq, neighbours, raided, games };
