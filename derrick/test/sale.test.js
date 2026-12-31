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

test('a sale goes bid by bid, with no clock, and the highest bid pays', () => {
  let won = 0, lost = 0; for (let s = 1; s <= 25; s++) { const g = C.newGame({ seed: s }), p = C.forSale(g).filter(p => !p.sealed)[s % 4]; g.cash = 4e6; C.openSale(g, p.id); const S = g.sale; let last = 0; for (let k = 0; k < 60 && !S.done; k++) { const n = C.nextBid(S); assert.ok(n >= last); last = n; if (n > 2.5 * p.ask) C.pass(g); else { assert.equal(C.bid(g, n), null); if (!S.done) assert.notEqual(S.lead, 1); } } assert.ok(S.done); if (S.lead === 1) { won++; assert.equal(p.owner, 1); assert.equal(g.cash, 4e6 - S.price); assert.equal(p.left.length, ground(p).cells.length); } else { lost++; assert.equal(g.cash, 4e6); } C.closeSale(g); assert.equal(g.sale, null); }
  assert.ok(won > 3 && lost > 1, `${won} ${lost}`);
});
test('no rival bids past its limit, and you cannot bid money you lack', () => { for (let s = 1; s <= 20; s++) { const g = C.newGame({ seed: s }), p = C.forSale(g).filter(p => !p.sealed)[1]; g.cash = 9e6; C.openSale(g, p.id); while (!g.sale.done) C.bid(g, C.nextBid(g.sale)); for (const l of g.sale.log) if (l.who > 1 && l.price) assert.ok(l.price <= g.sale.lim[l.who]); } const g = C.newGame({ seed: 1 }); g.cash = 10; C.openSale(g, C.forSale(g).find(p => !p.sealed).id); assert.ok(C.bid(g, 1e5)); assert.equal(g.cash, 10); });
test('land you are not interested in is sold without asking you', () => { const g = C.newGame({ seed: 3 }); days(g, 75); const p = C.forSale(g)[0]; assert.ok(!p.lot); p.skip = true; while (g.day < p.sale + 1) { C.tick(g) || C.reply(g, 'skip'); assert.ok(!g.inbox.some(o => o.kind === 'sale' && o.plot === p.id)); } assert.ok(p.owner !== 0 || !g.plots.includes(p)); });
test('better places cost more', () => { const g = C.newGame({ seed: 3 }), p = { ...g.plots[0] }; assert.ok(C.nice(1234567) === 1200000); const a = { ...p, site: 1.3 }, b = { ...p, site: .8 }; assert.notEqual(C.placeWord(a), C.placeWord(b)); });

