import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import * as O from '../js/opening.js';
import * as S from '../js/spills.js';
import * as A from '../js/auctions.js';
import { oldKit } from '../js/helper.js';
import { next } from '../js/path.js';

const make = (seed = 3) => { const g = G.newGame({ seed }); O.begin(g, oldKit); while (g.day < 80) { if (g.auction.phase) A.skip(g); G.tick(g); } g.cash = 1e8; S.begin(g, g.r, 'n' + g.nodes.find(n => n.key === 'tank').id); return g; };
const days = (g, n) => { for (let k = 0; k < n; k++) { if (g.auction.phase) A.skip(g); G.tick(g); } };
test('a leak is noticed, found, mended and cleaned', () => {
  const g = make(); days(g, 5); assert.ok(g.spill.ask && g.spill.state === 'lost' && g.spill.bbl > 10); assert.equal(S.look(g, 'plane'), null); days(g, 2); assert.equal(g.spill.state, 'found'); const was = g.spill.bbl; assert.ok(S.crewCost(g, 'big') > S.crewCost(g, 'small') && S.crewDays(g, 'big') <= S.crewDays(g, 'small'));
  assert.equal(S.clean(g, 'big'), null); days(g, 2); assert.ok(g.spill.bbl < was || g.spill.days < 4); days(g, 30); assert.equal(g.spill, null); assert.ok(!g.effects.some(e => e.name === 'Leak being mended'));
});
test('left alone it is found by others, fined, and grows', () => { const g = make(4), t = g.trust; days(g, 32); assert.ok(g.spill.told && g.spill.state === 'found' && g.trust < t); const b = g.spill.bbl; days(g, 31); assert.ok(g.spill.bbl > b && g.trust < t - 1); days(g, 70); assert.equal(g.spill, null); assert.ok(g.news.some(n => /state cleaned/.test(n.title))); });
test('alarms find it at once, and the one button deals with it', () => { const g = make(5); assert.equal(S.alarms(g), null); assert.equal(g.spill.state, 'found'); const s = next(g); assert.match(s.act.text, /^Send/); assert.equal(s.act.run(), null); assert.equal(g.spill.state, 'clean'); });
test('pulling down a leaking tank does not hide the oil, and a save keeps the spill', () => { const g = make(6); days(g, 6); S.look(g, 'plane'); days(g, 2); G.remove?.(g, g.spill.src); const h = G.load(G.save(g)); days(h, 3); assert.equal(h.spill.state, 'found'); assert.equal(S.clean(h, 'small'), null); });
