// Its own file so that the four regions are checked side by side.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, RES, payAt, X, Y } from '../js/geology.js';
import { REGIONS, LAYERS, N } from '../js/data.js';
import * as G from '../js/game.js';
import { prospect, field } from '../js/survey.js';

test('plains gives a fair start on many seeds', () => {
  const r = 'plains'; for (let s = 1; s <= 12; s++) {
    const w = makeWorld(s * 991, r), oil = w.traps.filter(t => t.fill && t.type === 'oil' && w.height[t.crestAt] > 0);
    assert.ok(oil.length >= 3, `${r} ${s}: ${oil.length} oil fields on land`); assert.ok(w.seeps.length >= 1); assert.ok(w.ores.length >= 6);
    for (const b of w.buyers) assert.ok(w.height[b.i] > 0, `${r} ${s}: ${b.name} is under water`);
  }
});
