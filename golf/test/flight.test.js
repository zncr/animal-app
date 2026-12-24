// The ball itself, held against what is measured for real golfers. One square is ten yards.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
GT.settings = {}; GT.R = GT.rng(1); GT.newGame({ biome: 'park', seed: 1 });
const flat = (s, high) => { const h = new Float32Array((N + 1) ** 2); if (high) for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) h[y * (N + 1) + x] = high(x, y); return { h, s: new Uint8Array(N * N).fill(s), o: new Uint8Array(N * N), b: new Int16Array(N * N), own: new Uint8Array(GT.PLOTS ** 2).fill(1), builds: [], holes: [], rev: 0 }; };
const hit = (W, o) => GT.shoot(W, Object.assign({ x: 20, y: 48, club: 0, dir: 0, power: 1, rnd: () => 0.5 }, o)), F = flat(SURF.FAIRWAY), G = flat(SURF.GREEN), between = (v, a, b, t) => assert.ok(v >= a && v <= b, `${t}: ${v.toFixed(2)} is not from ${a} to ${b}`);
const air = q => { const p = q.pts; let top = 0, at = 0, n = 0; for (let i = 0; i < p.length; i += 3) { if (p[i + 2] > top) { top = p[i + 2]; at = p[i] - 20; } if (!n && p[i] - 20 >= q.carry - 0.02) n = i; } return { top, at: at / q.carry, up: Math.atan2(p[5], p[3] - p[0]) * 57.3, down: Math.atan2(p[n - 7] - p[n - 4], p[n - 6] - p[n - 9]) * 57.3 }; };

test('every full shot goes 20 to 30 yards high, tops out past half way and falls more steeply than it rose', () => {
  let last = 0; GT.CLUBS.forEach((c, i) => { if (!c.loft) return; const a = air(hit(F, { club: i })); between(a.top, 2, 3, `${c.name} height`); between(a.at, 0.52, 0.66, `${c.name} top`); assert.ok(a.down > a.up + 3, `${c.name} ${a.up} ${a.down}`); assert.ok(a.down > last - 1.5); last = a.down; });
});
test('a drive runs about twenty yards, a wedge hardly at all on a green', () => {
  const run = (W, club) => { const q = hit(W, { club }); return q.end.x - 20 - q.carry; }; between(run(F, 0), 1.4, 2.6, 'driver'); between(run(F, 6), 0.6, 1.3, '7 iron'); between(run(G, 9), 0, 0.35, 'wedge'); assert.ok(run(G, 6) < run(F, 6));
});
test('wind against costs more than wind behind gives back', () => {
  for (const club of [0, 5, 7]) for (const [mph, a, b, c, d] of [[10, -1.4, -0.8, 0.5, 1], [20, -3.4, -2, 0.7, 2]]) { const v = x => hit(F, { club, wind: { x, y: 0 } }).carry - hit(F, { club }).carry; between(v(-mph), a, b, `${mph} against`); between(v(mph), c, d, `${mph} behind`); }
  const turned = hit(F, { dir: Math.PI / 2, y: 20, wind: { x: 0, y: -10 } }).carry, plain = hit(F, { wind: { x: -10, y: 0 } }).carry; assert.ok(Math.abs(turned - plain) < 0.02, 'the same whichever way the hole runs'); assert.ok(hit(F, { wind: { x: 0, y: 10 } }).end.y > 48.5); let was = 0; for (let w = 0; w <= 30; w += 5) { const q = hit(F, { wind: { x: w, y: 0 } }).carry; assert.ok(q >= was - 0.01); was = q; }
});
test('a green ten yards up plays about ten yards longer, and one below plays shorter', () => {
  const step = v => flat(SURF.FAIRWAY, x => x > 27 ? v : 0), base = hit(F, { club: 6 }).carry; between(hit(step(1), { club: 6 }).carry - base, -1.4, -0.7, 'up'); between(hit(step(-1), { club: 6 }).carry - base, 0.5, 1.2, 'down');
});
test('the hole takes a dying putt anywhere, a firm one in the middle, and none that would run far past', () => {
  const pin = off => ({ x: 21, y: 48 + off }), in_ = (past, off) => hit(G, { club: GT.PUTTER, power: (1 + past / 30) / 4, pin: pin(off) }).res === 'holed'; assert.ok(in_(1, 0.02)); assert.ok(in_(5, 0)); assert.ok(!in_(5, 0.02)); assert.ok(!in_(12, 0)); assert.ok(!in_(30, 0)); assert.ok(!in_(1, 0.035));
});
test('putts hole out as often as they do for real golfers', () => {
  const r = GT.rng(3); for (const [hcp, L] of [[-6, [[3, 96], [8, 50], [20, 15]]], [15, [[3, 84], [8, 36], [20, 10]]]]) for (const [ft, real] of L) { const g = { skill: GT.skillOf(hcp), reach: 1 }, pin = { x: 40 + ft / 30, y: 48 }; let n = 0; for (let k = 0; k < 600; k++) { const o = GT.swing(F, g, GT.plan(G, g, pin, 40, 48), 40, 48, r); o.pin = pin; n += GT.shoot(G, o).res === 'holed'; } between(n / 6, real - 9, real + 9, `${hcp} from ${ft} feet`); }
});
test('a ball cannot go through a tall building, and does not stay on the roof', () => {
  const W = flat(SURF.FAIRWAY), at = (x0, w, type) => { W.b.fill(0); W.builds = [{ id: 1, type, lvl: 0, x: x0, y: 46 }]; for (let y = 46; y < 50; y++) for (let x = x0; x < x0 + w; x++) W.b[y * N + x] = 1; };
  at(23, 3, 'club'); const q = hit(W, { club: 0 }); assert.ok(q.hit.includes('wall')); assert.ok(q.end.x < 23, 'it comes back'); at(23, 3, 'bench'); assert.ok(!hit(W, { club: 0 }).hit.length, 'over a bench');
  at(32, 4, 'club'); const top = hit(W, { club: 6 }); assert.ok(top.hit.includes('wall')); assert.ok(!W.b[GT.at(top.end.x, top.end.y)], 'off the roof'); for (let i = 2; i < top.pts.length; i += 3) assert.ok(top.pts[i] >= -0.001 && Number.isFinite(top.pts[i]));
});
test('the picture is true: the ball moves smoothly, never sinks into the ground, and ends where it says', () => {
  const W = GT.W, r = GT.rng(4); for (let k = 0; k < 400; k++) { const o = { x: 8 + r() * 80, y: 8 + r() * 80, club: r.int(0, 11), dir: r() * 6.283, power: 0.1 + r() * 0.95, side: r() * 2 - 1, wind: { x: r() * 40 - 20, y: r() * 40 - 20 }, rnd: r }; const q = GT.shoot(W, o), p = q.pts; assert.ok(q.time < 14.2); for (let i = 3; i < p.length; i += 3) { assert.ok(Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]) < 1.4, 'a jump'); if (GT.inside(p[i], p[i + 1])) assert.ok(p[i + 2] >= GT.heightAt(W, p[i], p[i + 1]) - 0.02, 'under the ground'); } assert.ok(Math.hypot(p[p.length - 3] - q.end.x, p[p.length - 2] - q.end.y) < 1e-6); }
});
