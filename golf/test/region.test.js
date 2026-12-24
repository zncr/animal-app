// The country round the player's land: towns, rival courses, roads and the coast.
const test = require('node:test'), assert = require('node:assert/strict'), GT = require('./load.js'), N = GT.N;
const EACH = [];
for (const biome of ['park', 'links', 'desert', 'mountain']) for (const seed of [1, 7, 40, 93, 512]) EACH.push([biome, seed]);
const start = (biome, seed) => { GT.newGame({ biome, seed }); return GT.W; };

test('towns and courses keep clear of each other, of the player and of the sea', () => {
  for (const [biome, seed] of EACH) {
    const W = start(biome, seed), G = GT.region(W), L = [...G.towns, ...G.clubs], id = biome + seed;
    assert.equal(L.length, 10); assert.equal(!!G.sea, biome === 'links', id); assert.equal(GT.region(W), G);
    L.forEach((a, i) => {
      assert.ok(GT.outsideBy(a.x, a.y) > a.R + 8, `${id} place ${i} is ${GT.outsideBy(a.x, a.y).toFixed(0)} off with ${a.R.toFixed(0)}`);
      assert.ok(Math.abs(a.x - 48) < GT.FAR && Math.abs(a.y - 48) < GT.FAR);
      if (G.sea) assert.ok(GT.atSea(G.sea, a.x, a.y) < -a.R - 8, id + ' in the sea');
      for (const b of L.slice(0, i)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.R + b.R + 3, `${id} ${i} too close`);
    });
  }
});

test('a rival has eighteen holes to open, all inside its own land, none across another', () => {
  for (const [biome, seed] of EACH.slice(0, 12)) for (const c of GT.region(start(biome, seed)).clubs) {
    assert.equal(c.holes.length, 18);
    for (const h of c.holes) {
      for (const p of h.line) assert.ok(Math.hypot(p.x - c.x, p.y - c.y) <= c.R + 0.5, 'over the edge');
      const len = Math.hypot(h.pin.x - h.tee.x, h.pin.y - h.tee.y); assert.ok(len > 6 && len < 32, 'length ' + len);
      for (const k of c.holes) if (k !== h) for (const p of h.line) for (const q of k.line) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 2.6, 'holes touch');
    }
  }
});

test('roads reach every town and club from the gate, and none crosses the player’s land', () => {
  for (const [biome, seed] of EACH) {
    const W = start(biome, seed), G = GT.region(W), near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.6, got = [G.roads[0][0]], left = G.roads.slice();
    for (let again = true; again;) { again = false; for (const L of left.slice()) if (got.some(p => near(p, L[0]) || near(p, L[L.length - 1]))) { got.push(L[0], L[L.length - 1]); left.splice(left.indexOf(L), 1); again = true; } }
    assert.equal(left.length, 0); for (const q of [...G.towns, ...G.clubs.map(c => c.door)]) assert.ok(got.some(p => near(p, q)), biome + seed + ' nobody can get there');
    for (const L of G.roads.slice(1)) for (const p of L) assert.ok(GT.outsideBy(p.x, p.y) > 3, `${biome}${seed} road at ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
  }
});

test('towns fill up as people move in, and the look changes when a rival builds', () => {
  const W = start('park', 7), G = GT.region(W), t = G.towns[2], a = GT.townHouses(t.town.people), look = GT.placeLook(W, 't2'); assert.ok(GT.townPlots(t).length >= 200);
  t.town.people *= 2; assert.ok(GT.townHouses(t.town.people) > a * 1.3); assert.notEqual(GT.placeLook(W, 't2'), look); assert.ok(GT.townHouses(6e5) <= 400);
  const was = GT.placeLook(W, 'c1'); GT.rivals(W).clubs[1].holes++; assert.notEqual(GT.placeLook(W, 'c1'), was);
});

test('the ground meets the player’s land without a step', () => {
  for (const [biome, seed] of EACH) { const W = start(biome, seed); for (let k = 2; k < N; k += 5) for (const [x, y, dx, dy] of [[k, 0, 0, -1], [k, N, 0, 1], [0, k, -1, 0], [N, k, 1, 0]]) { const h = GT.heightAt(W, x, y); assert.ok(Math.abs(GT.outHeight(W, x + dx * 0.01, y + dy * 0.01) - h) < 0.02); assert.equal(GT.outHeight(W, x + dx * 40, y + dy * 40), GT.region(W).base); } }
});
