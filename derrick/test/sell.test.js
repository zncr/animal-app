import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/company.js';
import * as B from '../js/bit.js';
import { ground, reading } from '../js/ground.js';
import { N } from '../land/data.js';

const days = (g, n, pick = () => 'ok') => { for (let k = 0; k < n; k++) for (let go = 0; !C.tick(g); go++) { assert.ok(go < 50, 'the clock is stuck'); if (!g.inbox.length && !g.sale && g.round?.phase) { C.leaveRound(g); C.endRound(g); } else if (g.sale) { C.pass(g); C.closeSale(g); } else C.reply(g, g.inbox[0].kind === 'sale' ? 'skip' : pick(g.inbox[0])); } };
const own = (seed = 5, size = 'small', cash = 5e7) => { const g = C.newGame({ seed }), p = g.plots.find(p => p.oil && p.size === size); p.owner = 1; p.scan = 3; p.left = ground(p).cells.map(() => 1); g.cash = cash; g.rig = 4; return { g, p }; };
const hole = (g, p, slot) => { const d = B.start(p, C.slotX(slot), g.rig); B.crew(p, d, reading(p, 3), () => true); return C.finishHole(g, p.id, d, slot); };
const field = (o = {}) => { const { g, p } = own(o.seed, o.size); const w = hole(g, p, o.slot ?? 2); assert.ok(w.hit); C.buildSite(g, p.id); days(g, 45); C.addPump(g, p.id, w.id, o.pump || 2); days(g, 25); return { g, p, w }; };

test('oil that has been sold has left the ground', () => { const { g, p } = field(); days(g, 100); const G = ground(p), gone = (1 - C.full(p)) * G.bbl, made = p.wells.reduce((a, w) => a + w.made, 0); assert.ok(Math.abs(gone - made) < made * .03 + 5, `${gone} ${made}`); assert.ok(Math.abs(made - g.sold - p.stock) < 1); });
test('full tanks stop the wells, and holding back sells nothing', () => { const { g, p } = field(); const s = g.sold; C.holdOil(g, true); days(g, 60); assert.equal(g.sold, s); assert.ok(p.stock >= 599 && p.rate < 1); C.holdOil(g, false); days(g, 3); assert.ok(g.sold > s); });
test('a pipe is laid over the land to its buyer and makes each barrel cheaper', () => { const { g, p } = field(), a = C.fee(g, p); C.upgrade(g, p.id, 'out'); days(g, 12); C.upgrade(g, p.id, 'out'); days(g, 25); assert.equal(p.parts.out, 3); assert.equal(p.pipe.path.at(-1), C.buyer(g, p.buyer).i); for (let k = 1; k < p.pipe.path.length; k++) { const [i, j] = [p.pipe.path[k], p.pipe.path[k - 1]]; assert.ok(Math.abs(i % N - j % N) <= 1 && Math.abs((i / N | 0) - (j / N | 0)) <= 1); } assert.ok(C.fee(g, p) < a * .5); const other = C.buyers(g).find(b => b.k !== p.buyer).k; assert.ok(C.sendTo(g, p.id, other)); });
test('different towns pay different prices, and too much oil brings one down', () => { const g = C.newGame({ seed: 5 }), l = C.buyers(g); assert.ok(new Set(l.map(b => C.priceAt(g, b.k).toFixed(2))).size > 2); const k = l[0].k, a = C.priceAt(g, k); g.glut[k] = 1; assert.ok(C.priceAt(g, k) < a * .6); });
test('more wells need better roads', () => { const { g, p } = own(5, 'medium'); hole(g, p, 0); hole(g, p, 3); assert.ok(C.canDrill(g, p)); p.parts.camp = 3; assert.equal(C.canDrill(g, p), null); });
test('a field climbs from lone well to giant field', () => { const { p } = field(); assert.equal(C.FIELD[C.fieldRank(p)], 'Lone well'); p.rate = 600; assert.equal(C.FIELD[C.fieldRank(p)], 'Oil field'); p.rate = 6000; assert.equal(C.FIELD[C.fieldRank(p)], 'Giant field'); });
