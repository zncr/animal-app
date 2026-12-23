// Bridges: found whole, from bank to bank, easy to walk along, and put right in old saves.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N, V = N + 1;

// A level field with a river of the given width across it, running along x at y = 40.
function river(width, biome) {
  GT.R = GT.rng(3); GT.newGame({ biome: biome || 'park', seed: 5, mode: 'sandbox' }); const W = GT.W; W.own.fill(1); W.h.fill(1); W.o.fill(0); for (let i = 0; i < N * N; i++) if (W.s[i] !== SURF.FLOOR) W.s[i] = SURF.ROUGH;
  for (let y = 40; y < 40 + width; y++) for (let x = 0; x < N; x++) { W.s[y * N + x] = SURF.WATER; for (const k of [0, 1, V, V + 1]) W.h[y * V + x + k] = 0.6; } W.rev++; GT.reindex(W); return W;
}
const pave = (W, L) => { for (const [x, y] of L) W.s[y * N + x] = SURF.PATH; W.rev++; }, col = (x, a, b) => Array.from({ length: b - a }, (_, k) => [x, a + k]);
const line = (x0, y0, x1, y1) => { const out = [], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 5); let l = null; for (let k = 0; k <= n; k++) { const x = Math.floor(x0 + (x1 - x0) * k / n), y = Math.floor(y0 + (y1 - y0) * k / n); if (l && l[0] === x && l[1] === y) continue; if (l && l[0] !== x && l[1] !== y) out.push([l[0], y]); out.push([x, y]); l = [x, y]; } return out; };
const straight = D => D.pts.every(p => Math.abs(p.nx - D.pts[0].nx) < 1e-6 && Math.abs(p.ny - D.pts[0].ny) < 1e-6);

test('a path across a river is one straight deck that stands on both banks and clears the water', () => {
  const W = river(6); pave(W, col(30, 37, 49)); const G = GT.bridges(W); assert.equal(G.decks.length, 1); const D = G.decks[0]; assert.ok(D.dryA && D.dryB && straight(D)); assert.ok(D.half > 0.4 && D.half < 0.55);
  const ys = D.pts.map(p => p.y); assert.ok(Math.min(...ys) < 40 && Math.max(...ys) > 46, 'it reaches past the water'); assert.ok(D.pts.every(p => Math.abs(p.x - 30.5) < 0.01));
  for (const p of D.pts) assert.ok(p.h > GT.heightAt(W, p.x, p.y), 'above the ground and the water'); assert.ok(Math.max(...D.pts.map(p => p.h)) > D.pts[0].h, 'it rises in the middle');
});

test('a slanting path is one straight deck too, not a staircase', () => {
  for (const [a, b] of [[24, 34], [20, 40], [36, 28], [24, 27]]) { const W = river(7); pave(W, line(a + 0.5, 38, b + 0.5, 49)); const G = GT.bridges(W); assert.equal(G.decks.length, 1, `${a} to ${b} makes ${G.decks.length}`); const D = G.decks[0]; assert.ok(D.dryA && D.dryB && straight(D), `${a} to ${b}`); assert.ok(D.half < 0.62); }
});

test('wide ones are wide, corners bend, side ways join, and a jetty just stops', () => {
  let W = river(6); pave(W, col(30, 38, 48).concat(col(31, 38, 48))); let D = GT.bridges(W).decks; assert.equal(D.length, 1); assert.ok(D[0].half > 0.85 && D[0].half < 1.05); assert.ok(Math.abs(D[0].pts[0].x - 31) < 0.05, 'down the middle of both');
  W = river(9); pave(W, col(30, 38, 45).concat([[31, 44], [32, 44], [33, 44], [34, 44], [35, 44]], col(35, 45, 51))); D = GT.bridges(W).decks; assert.equal(D.length, 1); assert.ok(D[0].dryA && D[0].dryB && !straight(D[0]));
  W = river(9); pave(W, line(20.5, 38, 20.5, 51).concat([[21, 44], [22, 44], [23, 44], [24, 44]])); D = GT.bridges(W).decks; assert.equal(D.length, 2); assert.ok(D[1].join && !D[1].dryB);
  W = river(9); pave(W, col(30, 38, 45)); D = GT.bridges(W).decks; assert.equal(D.length, 1); assert.ok(D[0].dryA && !D[0].dryB); assert.ok(Math.abs(D[0].pts[D[0].pts.length - 1].y - 45) < 0.1);
  W = river(6); D = GT.bridges(W).decks; assert.equal(D.length, 0); pave(W, col(30, 30, 40)); assert.equal(GT.bridges(W).decks.length, 0, 'a path to the water is not a bridge');
});

test('people are kept between the rails, and nobody jumps as they step on or off', () => {
  const W = river(7); pave(W, line(24.5, 37, 33.5, 50)); const D = GT.bridges(W).decks[0], R = GT.route(W, 24.5, 35.5, 33.5, 52.5); assert.ok(R, 'there is a way over'); let a = { x: 24.5, y: 35.5 }, was = null, over = 0;
  for (const b of R) { const n = Math.ceil(GT.dist(a.x, a.y, b.x, b.y) / 0.02); for (let k = 0; k <= n; k++) { const x = GT.lerp(a.x, b.x, k / n), y = GT.lerp(a.y, b.y, k / n), q = GT.onDeck(W, x, y), p = q || { x, y, h: GT.heightAt(W, x, y) };
    if (GT.bridges(W).on[GT.at(x, y)]) { over++; const gap = Math.min(...D.pts.map(d => GT.dist(d.x, d.y, p.x, p.y))); assert.ok(gap < D.half, 'off the side'); assert.ok(p.h > D.water + 0.05, 'in the water'); }
    if (was) { assert.ok(GT.dist(p.x, p.y, was.x, was.y) < 0.16, `a jump of ${GT.dist(p.x, p.y, was.x, was.y)}`); assert.ok(Math.abs(p.h - was.h) < 0.09, `a step of ${p.h - was.h}`); } was = p; } a = b; }
  assert.ok(over > 100); assert.equal(GT.onDeck(W, 60, 20), null);
});

test('the ready-made holes with bridges always get one that goes right across, even where the pond joins a lake', () => {
  for (const key of ['island', 'stream']) for (let seed = 1; seed <= 14; seed++) {
    GT.R = GT.rng(seed); GT.newGame({ biome: ['park', 'mountain'][seed % 2], seed, mode: 'sandbox' }); const W = GT.W; W.own.fill(1); const r = GT.rng(seed * 7), S = GT.SHAPES.find(s => s.key === key); let p = null;
    if (seed > 7) { for (let y = 20; y < 30; y++) for (let x = 20; x < 75; x++) if (W.s[y * N + x] !== SURF.FLOOR) { W.s[y * N + x] = SURF.WATER; for (const k of [0, 1, V, V + 1]) W.h[y * V + x + k] = 0.6; } W.rev++; GT.reindex(W); }
    for (let k = 0; k < 400 && !p; k++) { const q = GT.planHole(W, GT.shapeHole(S, r.int(18, 78), seed > 7 ? r.int(28, 40) : r.int(18, 78), r() * 6.283, r.chance(0.5))); if (!q.wrong.length && q.tiles.some(t => t.s === SURF.PATH)) p = q; } assert.ok(p, 'nowhere for ' + key);
    const n = GT.bridges(W).decks.length, a = GT.addHole(p); assert.ok(a.ok); assert.equal(a.hole.wrong, null, `${key} ${seed}: ${a.hole.wrong}`); const D = GT.bridges(W).decks; assert.ok(D.length > n, `${key} ${seed} has no bridge`); for (const d of D) assert.ok(d.dryA && d.dryB, `${key} ${seed} has a dead end`);
  }
});

test('a bridge left short of the bank in an old save is finished once, and new saves are left alone', () => {
  const W = river(9); pave(W, col(30, 38, 47)); assert.ok(!GT.bridges(W).decks[0].dryB); assert.equal(GT.route(W, 30.5, 36, 30.5, 53) === null, true, 'no way over yet');
  const now = GT.pack(GT.S), old = JSON.parse(JSON.stringify(now)); delete old.sites[0].spans; const A = GT.unpack(old).sites[0], B = GT.unpack(JSON.parse(JSON.stringify(now))).sites[0];
  assert.ok(GT.bridges(A).decks[0].dryB, 'finished'); assert.ok(GT.route(A, 30.5, 36, 30.5, 53)); assert.equal(GT.bridges(B).decks[0].dryB, false, 'a jetty built since is meant'); assert.equal(A.mend, undefined);
  let changed = 0; for (let i = 0; i < N * N; i++) if (A.s[i] !== B.s[i]) changed++; assert.ok(changed > 0 && changed < 8, `${changed} squares`);
});
