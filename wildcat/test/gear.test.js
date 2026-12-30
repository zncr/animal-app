import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { GEAR, buy, level, nextGear, kitFor, howOf } from '../js/gear.js';
import { prospect, sight } from '../js/survey.js';
import { payAt } from '../js/geology.js';
import * as R from '../js/research.js';

test('each step is later than the last, and says what it is for', () => { for (const L of Object.values(GEAR)) L.forEach((s, k) => { assert.ok(s.text && s.name); if (k) assert.ok(s.from > L[k - 1].from && s.price > 0 && s.gain && s.cost <= L[k - 1].cost && s.days <= L[k - 1].days, s.id); }); });
test('gear is bought in order, once its year has come', () => {
  const g = G.newGame({ seed: 2 }); g.cash = 1e9; const s = nextGear(g, 's2d'), was = G.surveyCost(g, 's2d', g.world.start); assert.equal(s.id, 'nodes'); assert.match(buy(g, 'ai'), /cannot/); assert.equal(buy(g, s.id), null); assert.equal(nextGear(g, 's2d'), null); assert.ok(G.surveyCost(g, 's2d', g.world.start) < was * .8);
  assert.equal(G.survey(g, 's2d', g.world.start), null); assert.equal(g.surveys.at(-1).ends - g.day, 9);
  const o = G.newGame({ seed: 2, era: 'wild' }); o.cash = 1e9; assert.equal(level(o, 'walk'), 0); assert.match(buy(o, 'airphoto'), /1925/); assert.match(howOf(o, 's2d'), /charge/); o.day = 365 * 18; G.wake(o); assert.equal(R.begin(o, 'airphoto'), null);
});
test('a save from before gear existed still scans, as well as it used to', () => { const g = G.newGame({ seed: 2 }); g.cash = 1e9; G.survey(g, 's2d', g.world.start); delete g.gear; delete g.surveys[0].gear; g.day = 60; assert.equal(sight(g, g.world.start).sigma, 26); assert.equal(kitFor(g, 's2d').days, 14); assert.equal(buy(g, 'nodes'), null); assert.equal(level(g, 's2d'), 3); });
test('the odds are honest with every kind of gear, and better gear tells more', () => {
  const told = {}; for (const key of ['s2d', 's3d']) GEAR[key].forEach((s, lvl) => {
    const rows = {}; let good = 0, ng = 0, bad = 0, nb = 0; for (const seed of [11, 12, 13, 14]) { const g = G.newGame({ seed }); g.cash = 1e12; g.gear[key] = lvl; for (let k = 0; k < 14; k++) { const i = (20 + (k * 53) % 150) * 192 + 20 + (k * 37) % 150; if (g.world.height[i] > 0) G.survey(g, key, i); } for (const s of g.surveys) s.ends = 0;
      for (let i = 0; i < 36864; i += 11) if (g.world.height[i] > 0 && sight(g, i).by === key) for (const o of prospect(g, i)) if (!o.tight) { const hit = payAt(g.world, o.k, i) > 4, r = rows[Math.min(3, Math.floor(o.chance * 4))] ||= [0, 0, 0]; r[0]++; r[1] += o.chance; r[2] += hit; hit ? (good += o.chance, ng++) : (bad += o.chance, nb++); } }
    for (const [b, [n, c, h]] of Object.entries(rows)) if (n > 200) assert.ok(Math.abs(c / n - h / n) < .14, `${s.id} ${b}: ${(c / n).toFixed(2)} shown, ${(h / n).toFixed(2)} real, of ${n}`); told[s.id] = good / ng - bad / nb;
  });
  console.log(told); assert.ok(told.nodes > told.digital && told.digital > told.dynamite && told.ai > told.cube, JSON.stringify(told));
});
