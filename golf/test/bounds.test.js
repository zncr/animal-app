// Whose ground is whose: keeping to one's own hole, white stakes and the shot they cost. And how much buildings are used.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF, N } = GT;
// Hole 1 bends round a corner, and hole 2 lies across it.
function bent() {
  GT.R = GT.rng(7); GT.newGame({ biome: 'park', seed: 5, mode: 'sandbox' }); const W = GT.W; W.own.fill(1); W.h.fill(1); W.o.fill(0); for (let i = 0; i < N * N; i++) if (W.s[i] !== SURF.FLOOR && W.s[i] !== SURF.PATH) W.s[i] = SURF.ROUGH; GT.reindex(W);
  const add = (tee, pin, bends) => { const r = GT.addHole(GT.planHole(W, { tee, pin, bends: bends || [] })); assert.ok(r.ok, r.why); return r.hole; }; return { W, a: add({ x: 20, y: 66 }, { x: 44, y: 42 }, [{ x: 21, y: 43 }]), b: add({ x: 33, y: 68 }, { x: 33, y: 50 }) };
}
const rounds = (W, h, n) => { const map = GT.theirs(W, h), rnd = GT.rng(3); let over = 0, out = 0, s = 0; for (const skill of [0.1, 0.4, 0.8]) for (let r = 0; r < n; r++) { let x = h.tee.x, y = h.tee.y; for (let k = 0; k < 14; k++) { const g = { skill, reach: GT.reachOf(skill) }, p = GT.plan(W, g, h.pin, x, y, null, h), o = GT.swing(W, g, p, x, y, rnd); o.pin = h.pin; o.out = GT.outOf(W, h); const q = GT.shoot(W, o); s++; if (p.club !== GT.PUTTER && GT.crosses(map, x, y, q.end.x, q.end.y) > 1) over++; if (q.res === 'holed') break; if (q.res === 'out') { out++; s++; } x = q.drop.x; y = q.drop.y; if (o.out) assert.ok(!GT.isOut(W, h, x, y), 'dropped out of bounds'); } } return { over: over / n / 3, out, s: s / n / 3 }; };

test('golfers go round a bend instead of cutting it over the next hole', () => {
  const { W, a } = bent(), T = GT.theirs, now = rounds(W, a, 40), plan = GT.plan; GT.plan = (w, g, pin, x, y, wind) => plan(w, g, pin, x, y, wind); const was = rounds(W, a, 40); GT.plan = plan; GT.theirs = T; assert.ok(now.over < was.over * 0.6, `${now.over.toFixed(2)} a round, and ${was.over.toFixed(2)} without`);
});

test('a hole owns its own line, and nobody owns the same square twice', () => {
  const { W, a, b } = bent(), A = GT.theirs(W, a), B = GT.theirs(W, b); for (const p of a.line) assert.ok(!A[GT.at(p.x, p.y)]); for (const p of b.line) { assert.ok(!B[GT.at(p.x, p.y)]); } for (let i = 0; i < N * N; i++) assert.ok(!(A[i] && B[i])); assert.ok(A[GT.at(b.pin.x, b.pin.y)]); W.holes = [a]; assert.strictEqual(GT.theirs(W, a), null, 'a hole on its own has no neighbours');
});

test('stakes cost a shot when they are out, and nothing when they are not', () => {
  const { W, a, b } = bent(), at = { x: 27, y: b.line[8].y }, dir = 0, hit = () => GT.shoot(W, { x: at.x, y: at.y, club: 10, dir, power: 0.55, out: GT.outOf(W, a) }); assert.strictEqual(GT.stakes(W, a).length, 0); assert.strictEqual(hit().res, 'ok'); a.ob = true; const q = hit(); assert.strictEqual(q.res, 'out', JSON.stringify(q.end)); assert.ok(!GT.isOut(W, a, q.drop.x, q.drop.y));
  const L = GT.stakes(W, a); assert.ok(L.length > 2 && L.length < 40); const r = rounds(W, a, 30); assert.ok(r.out > 0 && r.s < 12, JSON.stringify(r)); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.strictEqual(S.sites[0].holes[0].ob, true); assert.strictEqual(S.sites[0].holes[1].ob, false);
});

test('buildings count who uses them, by the day and in all, and a save keeps it', () => {
  GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; W.own.fill(1); GT.S.money = 1e6; for (let k = 0; k < 6; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); W.stars = 3; W.rep = 60;
  const p = W.holes[1].pin; let s = null, bd = 99; for (let y = 0; y < 94; y++) for (let x = 0; x < 94; x++) { const d = GT.dist(x, y, p.x, p.y); if (d > 3 && d < bd && !GT.canBuild(W, 'toilet', x, y, 0)) { bd = d; s = [x, y]; } } assert.ok(GT.build('toilet', s[0], s[1], 0).ok); const b = W.builds.find(q => q.type === 'toilet');
  assert.strictEqual(GT.usage(W, b).usual, null); const d = GT.S.day; while (GT.S.day < d + 4) GT.step(); const u = GT.usage(W, b); assert.ok(u.all > 15 && u.usual > 3 && u.share > 0.05 && u.share <= 1, JSON.stringify(u)); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.strictEqual(S.sites[0].builds.find(q => q.type === 'toilet').used.all, u.all); for (const bad of [null, 4, {}, { n: -1, all: 2 }]) assert.strictEqual(GT.goodUse(bad), null);
});
