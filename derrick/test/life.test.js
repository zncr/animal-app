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

test('a deal pays more for what is sent and fines what is missing', () => { const { g, p } = field(); g.deals = [{ k: p.buyer, q: 20, more: .1, ends: g.day + 5, got: 0, missed: 0 }]; days(g, 2); assert.ok(g.deals[0].got > 0 && !g.deals[0].missed); C.holdOil(g, true); const c = g.cash; days(g, 1); assert.equal(g.deals[0].missed, 1); assert.ok(g.cash < c); days(g, 6); assert.equal(g.deals.length, 0); });
test('a broken pump waits for you, and both answers get it going', () => { for (const pick of ['good', 'cheap']) { const { g, p, w } = field(); w.broken = true; assert.equal(C.gives(p, w), 0); g.inbox.push({ kind: 'broken', plot: p.id, well: w.id }); assert.equal(C.reply(g, pick), null); assert.equal(w.broken, false); assert.ok(w.pump >= 1); assert.equal(g.inbox.length, 0); } });
test('nobody is ever stuck: broke with nothing working, the bank steps in', () => { const g = C.newGame({ seed: 5 }); g.cash = 3e3; C.tick(g); assert.equal(g.inbox[0].kind, 'bank'); C.reply(g, 'ok'); assert.ok(g.cash > 4e5); assert.ok(C.tick(g)); });
test('the bank lends more to those who earn, and is paid back', () => { const g = C.newGame({ seed: 5 }), a = C.credit(g); g.day30 = Array(30).fill(5000); assert.ok(C.credit(g) > a); C.borrow(g, 1e5); assert.equal(g.debt, 1e5); C.repay(g, 1e5); assert.equal(g.debt, 0); assert.equal(g.cash, 9e5); });
test('a saved game goes on exactly as if it had never stopped', () => { const { g } = field(); days(g, 10); const h = C.load(C.save(g)); days(g, 60); days(h, 60); assert.equal(C.save(g), C.save(h)); assert.throws(() => C.load('{"v":99}')); });
