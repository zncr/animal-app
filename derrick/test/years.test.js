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

test('the next step always points at something that can be pressed', () => { const kinds = new Set(); for (const s of [2, 5, 9]) { const { g, p } = own(s, 'small', 9e7); g.crews = 5; for (let d = 0; d < 260; d++) { const n = C.nextStep(g); if (n) { kinds.add(n.act[0]); assert.ok(n.text.length < 95 && !/undefined|NaN/.test(n.text + n.btn), n.text + n.btn); if (n.act[0] === 'borrow') { assert.equal(C.borrow(g, n.act[1]), null); continue; } if (n.act[0] === 'land') { assert.ok(C.early(g) && C.lots(g).length); days(g, 1); continue; } const q = C.plot(g, n.plot), [k, v, to] = n.act; if (k === 'drill') hole(g, q, [2, 5, 0, 7, 3, 6, 1, 4][q.wells.length % 8]); else if (k !== 'look') assert.equal(k === 'site' ? C.buildSite(g, q.id) : k === 'pump' ? C.addPump(g, q.id, v, to) : C.upgrade(g, q.id, v), null, n.text); } days(g, 1); } assert.ok(p.rate > 0 || C.full(p) < .5); } for (const k of ['drill', 'site', 'pump', 'part', 'look']) assert.ok(kinds.has(k), k); });
test('years go by without a wrong number', () => { const { g } = field(); for (let k = 0; k < 12; k++) { days(g, 60, o => o.kind === 'deal' ? 'yes' : 'good'); const bad = (o, w) => { for (const [k, v] of Object.entries(o)) { if (typeof v === 'number') assert.ok(Number.isFinite(v), `${w}.${k}`); else if (v && typeof v === 'object') bad(v, `${w}.${k}`); } }; bad(JSON.parse(C.save(g)), 'g'); assert.ok(C.forSale(g).length >= 1); } });
test('short of cash with no oil, the next step is a loan from the bank', () => { const g = C.newGame({ seed: 5 }); g.cash = 1.7e5; const n = C.nextStep(g); assert.equal(n.act[0], 'borrow'); assert.equal(C.borrow(g, n.act[1]), null); assert.notEqual(C.nextStep(g).act[0], 'borrow'); });
