// Bunkers, held against what is measured for real golfers.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
GT.settings = {}; GT.R = GT.rng(1); GT.newGame({ biome: 'park', seed: 1 });
const between = (v, a, b, t) => assert.ok(v >= a && v <= b, `${t}: ${v.toFixed(2)} is not from ${a} to ${b}`), PIN = { x: 70, y: 48 }, CALM = { x: 0, y: 0 };
// A round green, and a round bunker d squares short of the flag. care: how well it is raked.
const field = (d, care) => { const W = { h: new Float32Array((N + 1) ** 2), s: new Uint8Array(N * N), o: new Uint8Array(N * N), b: new Int16Array(N * N), g: new Uint8Array(N * N).fill(care === undefined ? 230 : care), own: new Uint8Array(GT.PLOTS ** 2).fill(1), builds: [], holes: [], rev: 0 }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (Math.hypot(x + 0.5 - PIN.x, y + 0.5 - PIN.y) < 1.6) W.s[y * N + x] = SURF.GREEN; if (Math.hypot(x + 0.5 - PIN.x + d, y + 0.5 - PIN.y) < 1.1) W.s[y * N + x] = SURF.SAND; } return W; };
const golfer = hcp => { const skill = GT.skillOf(hcp); return { skill, reach: GT.reachOf(skill) }; };
function rounds(W, d, hcp, n) {
  const r = GT.rng(4), g = golfer(hcp), S = { shots: 0, saved: 0, stuck: 0, missed: 0 };
  for (let k = 0; k < n; k++) { let x = PIN.x - d, y = PIN.y, c = 0; while (c < 12) { const o = GT.swing(W, g, GT.plan(W, g, PIN, x, y, CALM), x, y, r); o.pin = PIN; const q = GT.shoot(W, o); c++; const s = GT.surfAt(W, q.end.x, q.end.y); if (c === 1 && q.res !== 'holed') { S.stuck += s === SURF.SAND; S.missed += s !== SURF.GREEN; } if (q.res === 'holed') break; x = q.drop.x; y = q.drop.y; } S.shots += c / n; S.saved += (c <= 2) * 100 / n; } S.stuck *= 100 / n; S.missed *= 100 / n; return S;
}

test('up and down from beside the green about as often as real golfers', () => {
  const W = field(2.8); let miss = -1; for (const [hcp, a, b] of [[-6, 36, 54], [0, 24, 38], [10, 13, 25], [20, 5, 15], [26, 4, 13]]) { const S = rounds(W, 2.8, hcp, 700); between(S.saved, a, b, `saves at ${hcp}`); assert.ok(S.missed > miss, 'the worse the player, the more often it goes wrong'); miss = S.missed; }
  between(rounds(W, 2.8, 26, 700).missed, 14, 50, 'missed greens'); between(rounds(W, 2.8, 26, 700).stuck, 3, 20, 'left in the sand');
});
test('from a fairway bunker people take an iron, one club more, and the good ones reach the green', () => {
  const W = field(15), P = hcp => GT.plan(W, golfer(hcp), PIN, PIN.x - 15, PIN.y, CALM); assert.ok(P(-6).club >= 5 && P(-6).club <= 7); assert.ok(P(15).club >= 4 && P(15).club <= 6);
  between(rounds(W, 15, -6, 500).shots, 3.1, 3.5, 'a professional'); const F = field(15); for (let i = 0; i < N * N; i++) if (F.s[i] === SURF.SAND) F.s[i] = SURF.FAIRWAY; for (const [hcp, a, b] of [[0, 0.05, 0.5], [15, 0.15, 0.75]]) between(rounds(W, 15, hcp, 700).shots - rounds(F, 15, hcp, 700).shots, a, b, `what the sand costs at ${hcp}`);
});
test('the front edge stops a low shot from close behind it, and not a high one', () => {
  const W = field(15), hit = (x, club) => GT.shoot(W, { x, y: 48.5, club, dir: 0, power: 1, rnd: () => 0.5 }); let edge = 55; while (W.s[GT.at(edge, 48.5)] === SURF.SAND) edge += 0.01;
  const low = hit(edge - 0.12, 4); assert.ok(low.hit.includes('lip')); assert.ok(low.end.x - edge < 3); assert.notEqual(GT.surfAt(W, low.end.x, low.end.y), SURF.SAND, 'it drops outside'); assert.ok(!hit(edge - 0.12, 10).hit.length); assert.ok(!hit(edge - 0.6, 4).hit.length);
  assert.ok(!GT.clubFits(W, edge - 0.12, 48.5, 0, 4)); assert.ok(GT.clubFits(W, edge - 0.6, 48.5, 0, 4)); assert.ok(GT.clubFits(W, edge - 0.02, 48.5, 0, 10), 'there is always the sand wedge'); assert.ok(!GT.clubFits(W, edge - 0.6, 48.5, 0, 2), 'no woods');
});
test('a ball that lands in sand stays there, and an unraked bunker is worse to play from', () => {
  const W = field(12.8), q = GT.shoot(W, { x: 45, y: 48, club: 8, dir: 0, power: 1.2, rnd: () => 0.5 }); assert.equal(GT.surfAt(W, q.end.x, q.end.y), SURF.SAND); assert.ok(q.end.x - 45 - q.carry < 0.3, 'hardly any run');
  assert.ok(rounds(field(2.8, 20), 2.8, 15, 1500).missed > rounds(field(2.8), 2.8, 15, 1500).missed + 2);
});
