// The ground: fair starts, traps that obey gravity, and scans that inform without telling the truth.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, RES, payAt, X, Y } from '../js/geology.js';
import { REGIONS, LAYERS, N } from '../js/data.js';
import * as G from '../js/game.js';
import { prospect, field } from '../js/survey.js';

test('every region gives a fair start on many seeds', () => {
  for (const r of Object.keys(REGIONS)) for (let s = 1; s <= 12; s++) {
    const w = makeWorld(s * 991, r), oil = w.traps.filter(t => t.fill && t.type === 'oil' && w.height[t.crestAt] > 0);
    assert.ok(oil.length >= 3, `${r} ${s}: ${oil.length} oil fields on land`); assert.ok(w.seeps.length >= 1); assert.ok(w.ores.length >= 6);
    for (const b of w.buyers) assert.ok(w.height[b.i] > 0, `${r} ${s}: ${b.name} is under water`);
  }
});
test('the same seed makes the same world', () => { const a = makeWorld(77, 'desert'), b = makeWorld(77, 'desert'); assert.deepEqual(a.height, b.height); assert.deepEqual(a.traps, b.traps); });
test('layers stay in order and oil never sits below its spill point', () => {
  const w = makeWorld(5, 'coast'); for (let k = 1; k < LAYERS.length; k++) for (let i = 0; i < N * N; i += 7) assert.ok(w.tops[k][i] > w.tops[k - 1][i]);
  for (const t of w.traps) { assert.ok(t.contact <= t.crest + t.closure + .01); if (!t.fill) assert.equal(t.inPlace, 0); }
});
test('better scans sort good ground from bad better', () => {
  // Average odds given to spots that hold oil or gas, less those that do not.
  const gap = key => { let good = 0, bad = 0, ng = 0, nb = 0; for (const seed of [3, 4, 5]) { const g = G.newGame({ seed }); g.cash = 1e12; if (key) for (let b = 0; b < 144; b++) G.survey(g, key, G.blockCell(b)); g.day = 200; const w = g.world; for (let i = 5; i < N * N; i += 53) for (const o of prospect(g, i)) if (!o.tight) payAt(w, o.k, i) > 4 ? (good += o.chance, ng++) : (bad += o.chance, nb++); } return good / ng - bad / nb; };
  const none = gap(null), grav = gap('grav'), three = gap('s3d'); assert.ok(Math.abs(none) < .02, `blind ${none}`); assert.ok(grav > .03, `gravity ${grav}`); assert.ok(three > grav + .15, `3D ${three}`);
});
test('ore scans light up over ore', () => { const w = makeWorld(9, 'plains'); for (const [key, kind] of [['mag', 'copper'], ['chem', 'gold'], ['rad', 'uranium']]) { const f = field(w, key), o = w.ores.find(o => o.kind === kind), mean = f.reduce((a, b) => a + b) / f.length; assert.ok(f[o.i] > mean + .15, `${key}: ${f[o.i]} against ${mean}`); } });
test('nearest cells wrap correctly', () => { assert.equal(X(N + 3), 3); assert.equal(Y(N + 3), 1); });
