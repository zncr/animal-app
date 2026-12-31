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

test('a new company has one sale day ahead with six rumours, at least three with oil it can reach', () => { for (let s = 1; s <= 12; s++) { const g = C.newGame({ seed: s * 37 }), l = C.forSale(g); assert.equal(l.length, 6); assert.ok(l.filter(p => p.oil && !B.tooDeep(1, ground(p).main.y, 1)).length >= 3); assert.ok(l.filter(p => !p.oil).length >= 2); assert.ok(l.every(p => p.sale === C.OPENS && p.tale)); assert.equal(new Set(l.map(p => p.tale)).size, 6); assert.equal(l.filter(p => p.sealed).length, 2); assert.ok(l.every(p => p.ask < g.cash)); } });
test('time stops for every decision and for a hole being drilled', () => { const g = C.newGame({ seed: 3 }), p = C.forSale(g)[0]; g.inbox.push({ kind: 'sale', plot: p.id }); assert.equal(C.tick(g), false); assert.equal(g.day, 0); g.inbox = []; C.openSale(g, p.id); assert.equal(C.tick(g), false); C.pass(g); C.closeSale(g); assert.equal(C.tick(g), true); const { g: h, p: q } = own(); q.hole = { d: B.start(q, 500, 1), slot: 2 }; assert.equal(C.tick(h), false); });
test('one scan crew: a scan costs money, takes days and comes back as a card', () => { const g = C.newGame({ seed: 3 }), [p, q] = C.forSale(g), c = g.cash; assert.equal(C.scan(g, p.id, 2), null); assert.ok(g.cash < c); assert.ok(C.scan(g, q.id, 1)); while (!g.inbox.length) C.tick(g); assert.equal(g.inbox[0].kind, 'scan'); assert.equal(p.scan, 2); assert.equal(g.day, 8); C.reply(g, 'ok'); assert.ok(C.scan(g, p.id, 1), 'no going back to a worse scan'); assert.equal(C.scan(g, p.id, 3), null); });
test('scans of the first land by machine never lie', () => { for (let s = 1; s <= 12; s++) for (const p of C.newGame({ seed: s * 11 }).plots) { const c = reading(p, 3).chance; assert.ok(p.oil ? c > .8 : c < .3); } });

test('the first oil can be reached with the first rig by following the scan', () => { for (let s = 1; s <= 8; s++) { const g = C.newGame({ seed: s * 23 }); for (const p of g.plots.filter(p => p.oil && !B.tooDeep(1, ground(p).main.y, 1))) { const e = reading(p, 2), d = B.start(p, C.slotX(C.standAt(e, 1)), 1); B.crew(p, d, e, () => true); if (['small', 'medium'].includes(p.size)) assert.ok(d.contact > 60, `${s} ${p.name} ${d.contact}`); } } });
