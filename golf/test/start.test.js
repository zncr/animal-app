// Choosing where on the land a club starts: anywhere sensible works, people can get in, and nothing else about the land changes.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N, P = GT.BLOCK;
const plots = W => [...Array(36).keys()].filter(i => { const p = (i / 6 | 0) * 24 + i % 6 * 2, L = [p, p + 1, p + 12, p + 13].map(q => W.own[q]); assert.ok(L.every(v => v === L[0]), 'a club starts on whole blocks'); return L[0]; }), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const make = (biome, seed, at) => { GT.S = null; return GT.makeSite(biome, seed, 'Test', at); };

test('left alone, a club starts by the front edge just as it always did', () => {
  for (const biome of ['park', 'links', 'desert', 'mountain']) {
    const W = make(biome, 77); assert.equal(W.gate.y, N - 1); const L = plots(W); assert.equal(L.length, 6); assert.ok(L.every(p => p >= 24)); assert.equal(W.builds[0].y, N - 9);
    assert.ok(GT.starts(W).some(s => s.y * 6 + s.x === L[0]), 'the usual place is one of the choices');
  }
});

test('a club can start in any place offered: six plots, a level shed on dry land, and a way in', () => {
  for (const biome of ['park', 'links', 'desert', 'mountain']) for (const seed of [3, 210]) {
    const base = make(biome, seed), L = GT.starts(base); assert.ok(L.length >= 10, `${biome} offers ${L.length}`);
    for (const s of L) {
      const W = make(biome, seed, s), tag = `${biome} ${seed} at ${s.x},${s.y}`, c = W.builds[0], d = GT.door(c);
      assert.deepEqual(plots(W), [0, 1, 2, 6, 7, 8].map(k => s.y * 6 + s.x + k), tag); assert.equal(W.builds.length, 1); assert.deepEqual(W.gate, { x: s.x * P + 24, y: (s.y + 2) * P - 1 }, tag);
      assert.ok(GT.route(W, W.gate.x + 1, W.gate.y + 0.7, d.x, d.y), 'no way to the door ' + tag);
      for (let y = c.y; y < c.y + 4; y++) for (let x = c.x; x < c.x + 5; x++) { assert.notEqual(W.s[y * N + x], SURF.WATER, tag); assert.ok(GT.owned(W, x, y)); }
      const hs = []; for (let y = c.y; y <= c.y + 4; y++) for (let x = c.x; x <= c.x + 5; x++) hs.push(W.h[y * (N + 1) + x]); assert.ok(Math.max(...hs) - Math.min(...hs) < 0.01, 'the shed leans ' + tag);
      let far = 0; for (let i = 0; i < N * N; i++) { const x = i % N, y = i / N | 0; if (Math.hypot(x - W.gate.x, y - W.gate.y) < 34 || [W.s[i], base.s[i]].some(v => v === SURF.PATH || v === SURF.FLOOR)) continue; if (W.s[i] !== base.s[i]) far++; } assert.equal(far, 0, 'land a long way off changed ' + tag);
    }
  }
});

test('the same choice always makes the same land, and a silly one is put right', () => {
  const a = make('links', 9, { x: 2, y: 1 }), b = make('links', 9, { x: 2, y: 1 }); for (const k of ['h', 's', 'o', 'own']) assert.ok(same(a[k], b[k]), k);
  for (const at of [{ x: -5, y: 99 }, { x: 50, y: -2 }, { x: NaN, y: NaN }]) { const W = make('park', 9, at); assert.equal(plots(W).length, 6); assert.ok(GT.inside(W.gate.x, W.gate.y)); }
  const near = GT.startNear(make('park', 9), 5, 5); assert.ok(near.x >= 0 && near.x <= 3 && near.y >= 0 && near.y <= 4);
});

test('golfers come in at a gate in the middle of the land, play and go home', () => {
  for (const biome of ['park', 'mountain']) {
    GT.R = GT.rng(4); GT.newGame({ biome, seed: 21, start: { x: 1, y: 1 } }); const W = GT.W; assert.equal(W.gate.y, 47); GT.S.money = 1e6; W.fee = 5;
    // One short hole on whatever ground will take it.
    const r = GT.rng(2); let ok = false; for (let k = 0; k < 900 && !ok; k++) { const x = r.int(18, 62), y = r.int(18, 38), q = GT.planHole(W, { tee: { x, y }, pin: { x: x + r.int(-14, 14), y: y + r.int(-14, 14) } }); if (q && !q.wrong.length && q.len > 9) ok = GT.addHole(q).ok; } assert.ok(ok, 'no room for a hole');
    GT.demand = () => ({ golf: 0, member: 0, range: 0, family: 0 }); GT.spawnGroup({ kind: 'visitor', players: [GT.newPerson(), GT.newPerson()], holes: W.holes.map(h => h.id) }); assert.equal(GT.golfers.length, 2);
    assert.ok(GT.golfers.every(g => Math.abs(g.y - W.gate.y) < 2 && Math.abs(g.x - W.gate.x) < 4), 'they start at the gate'); let holed = 0; const off = GT.on('holed', () => holed++);
    for (let k = 0; k < 9000 && GT.golfers.length; k++) GT.step(); if (typeof off === 'function') off(); assert.equal(GT.golfers.length, 0, 'they all went home'); assert.equal(holed, 2, 'both of them finished the hole');
  }
});

test('the gate survives a save and a shared code, and old ones still open', () => {
  for (const at of [undefined, { x: 0, y: 0 }, { x: 3, y: 2 }]) {
    GT.R = GT.rng(4); GT.newGame({ biome: 'desert', seed: 33, start: at }); const W = GT.W, gate = Object.assign({}, W.gate);
    const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack(GT.S)))); assert.deepEqual(Object.assign({}, S.sites[0].gate), gate); assert.ok(same(S.sites[0].s, W.s));
    const V = GT.readCode(GT.shareCode(W)); assert.deepEqual(Object.assign({}, V.gate), gate); assert.equal(V.builds[0].y, W.builds[0].y);
  }
  const old = JSON.parse(JSON.stringify(GT.pack(GT.newGame({ biome: 'park', seed: 8 }) || GT.S))); delete old.sites[0].gate.y; assert.equal(GT.unpack(old).sites[0].gate.y, N - 1);
});

test('water and trees make land prettier, and the colours run from plain to lovely', () => {
  const W = make('park', 5), all = [...Array(144).keys()], v = all.map(p => GT.viewOver(W, [p])); assert.ok(v.every(x => x >= 0 && x <= 10)); assert.ok(Math.max(...v) - Math.min(...v) > 0.8, 'plots differ enough to be worth choosing between');
  const p = v.indexOf(Math.min(...v)), before = v[p]; for (let j = 2; j < 6; j++) for (let i = 2; i < 6; i++) W.s[((p / 12 | 0) * 8 + j) * N + p % 12 * 8 + i] = SURF.WATER; W.rev++; GT.reindex(W); assert.ok(GT.viewOver(W, [p]) > before, 'a pond helps');
  assert.ok(GT.viewPart(0) === 0 && GT.viewPart(10) < 1 && GT.viewPart(5) > GT.viewPart(3)); assert.equal(GT.viewOver(W, []), 0);
});
