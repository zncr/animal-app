// Playing a hole yourself: what a pair of clicks turns into, the levels, keeping score and handing over to your golfer.
const test = require('node:test'), assert = require('node:assert');
const GT = require('./load.js'); if (!GT.swinging) require('../js/play.js');
const R = GT.swinging, S = GT.SURF, still = { x: 0, y: 0 }, plain = lv => R.kit(GT.CLUBSETS[0], lv || 'normal');

// A flat course with one straight hole on it.
function flat(len) {
  GT.settings = {}; GT.R = GT.rng(8); GT.newGame({ biome: 'park', seed: 8, mode: 'sandbox', name: 'Flat Out' }); const W = GT.W; W.own.fill(1); W.h.fill(2); W.o.fill(0);
  for (let i = 0; i < W.s.length; i++) if (W.s[i] === S.WATER || W.s[i] === S.DEEP) W.s[i] = S.ROUGH; GT.reindex(W); const h = GT.addHole(GT.planHole(W, { tee: { x: 40, y: 70 }, pin: { x: 40 + len, y: 70 } })).hole; W.h.fill(2); GT.reindex(W); return { W, h };
}
// A person: every click is off by about this many milliseconds.
function round(W, h, ms, set, rnd, wind) {
  const P = R.begin(W, h); while (!P.done) {
    const from = { x: P.x, y: P.y }, c = R.caddie(W, from, h.pin, set.reach), L = R.lineUp(W, from, c, c.putt ? GT.PUTTER : null, set), o = R.hit(L, L.mark + rnd.normal() * ms / set.pace / R.RISE, rnd.normal() * ms / set.pace / R.FALL, set, rnd);
    R.take(P, GT.shoot(W, Object.assign(o, { x: from.x, y: from.y, reach: set.reach, wind: wind || still, cup: 0.045, pin: h.pin, rnd })), L.club);
  } return P.n;
}
const average = (n, fn) => { let s = 0; for (let i = 0; i < n; i++) s += fn(i); return s / n; };

test('the marker goes up, turns, and comes back through the line', () => {
  assert.equal(R.rising(0), 0); assert.ok(Math.abs(R.rising(R.RISE) - 1) < 1e-9); const top = R.RISE * R.TOP; assert.ok(Math.abs(R.rising(top) - R.TOP) < 1e-9); assert.ok(R.rising(top + 100) < R.TOP); assert.ok(R.rising(top + R.FALL * 1.2) < 0);
  assert.equal(R.falling(0.8, 0), 0.8); assert.ok(Math.abs(R.falling(1, R.FALL)) < 1e-9); assert.ok(R.rising(400, 1.3) < R.rising(400));
});

test('the two clicks decide where the ball goes', () => {
  const { W, h } = flat(20), set = plain(), L = R.lineUp(W, h.tee, h.pin, null, set), quiet = Object.assign(() => 0.5, { normal: () => 0 }), at = (p, c) => { const o = R.hit(L, p, c, set, quiet); return GT.shoot(W, Object.assign(o, { x: h.tee.x, y: h.tee.y, reach: set.reach, wind: still, rnd: () => 0 })).end; };
  const good = at(L.mark, 0), short = at(L.mark * 0.7, 0), early = at(L.mark, 0.06), late = at(L.mark, -0.06), a = p => Math.atan2(p.y - h.tee.y, p.x - h.tee.x) - L.dir;
  assert.ok(GT.dist(good.x, good.y, L.to.x, L.to.y) < 0.8, 'a perfect swing stops at the target'); assert.ok(GT.dist(short.x, short.y, h.tee.x, h.tee.y) < L.dist * 0.85); assert.ok(a(early) < -0.02, 'early goes left'); assert.ok(a(late) > 0.02, 'late goes right');
  assert.equal(R.verdict(L, L.mark, 0, set), 'Perfect'); assert.match(R.verdict(L, L.mark, 0.12, set), /early/i); assert.match(R.verdict(L, L.mark, -0.12, set), /late/i);
});

test('the club fits the distance and the lie', () => {
  const { W, h } = flat(34); assert.ok(R.club(W, h.tee, 0, 30, 1) <= 1); assert.ok(R.club(W, h.tee, 0, 10, 1) >= 7); const i = GT.at(50, 72); W.s[i] = S.SAND; const long = R.club(W, { x: 50.5, y: 72.5 }, 0, 20, 1); assert.ok(long >= 4 && long <= 6, 'an iron from a fairway bunker'); assert.equal(R.club(W, { x: 50.5, y: 72.5 }, 0, 3, 1), 10);
  assert.ok(!R.allowed(0, S.FAIRWAY)); assert.ok(R.allowed(0, S.TEE)); assert.ok(!R.allowed(GT.PUTTER, S.SAND)); const L = R.lineUp(W, h.tee, { x: h.tee.x + 60, y: h.tee.y }, null, plain()); assert.ok(L.short); assert.equal(L.mark, 1);
});

test('the mark is never past a full swing when a full swing would do', () => {
  GT.R = GT.rng(4); GT.newGame({ biome: 'mountain', seed: 9, mode: 'sandbox' }); const W = GT.W, r = GT.rng(6), set = plain(); W.own.fill(1); let n = 0;
  for (let k = 0; k < 120; k++) { const from = { x: r.range(20, 76), y: r.range(20, 76) }, a = r() * 6.28, d = r.range(2, 26); if (W.s[GT.at(from.x, from.y)] === S.WATER) continue; const L = R.lineUp(W, from, { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d }, null, set); n++; assert.ok(L.mark <= 1.0001 && L.mark > 0, `${L.mark}`); } assert.ok(n > 80);
});

test('three levels, read from the settings, and an unknown one means normal', () => {
  const { W, h } = flat(20), L = R.lineUp(W, h.tee, h.pin, null, plain()); GT.settings.swing = 'easy'; const e = R.kit(GT.CLUBSETS[0]); GT.settings.swing = 'tough'; const t = R.kit(GT.CLUBSETS[0]); GT.settings.swing = 'toString'; const n = R.kit(GT.CLUBSETS[0]); GT.settings.swing = undefined; assert.deepEqual(R.kit(GT.CLUBSETS[0]), n);
  assert.ok(e.pace > n.pace && n.pace > t.pace); assert.ok(R.band(L, e) > R.band(L, n) && R.band(L, n) > R.band(L, t));
});

test('timing decides the score, and an easier level or better clubs help', () => {
  const { W, h } = flat(33), wind = { x: 3, y: 4 }, play = (ms, set) => { const rnd = GT.rng(5); return average(60, () => round(W, h, ms, set, rnd, wind)) - h.par; };
  const new_ = play(60, plain()), used = play(35, plain()), sharp = play(15, plain()); assert.ok(new_ > 0.7 && new_ < 3, `a beginner is ${new_.toFixed(2)} over`); assert.ok(used < new_ - 0.4 && sharp < used - 0.3, `${used.toFixed(2)}, ${sharp.toFixed(2)}`); assert.ok(sharp < 0.4);
  assert.ok(play(60, plain('easy')) < new_ - 0.3); assert.ok(play(60, plain('tough')) > new_ + 0.3); assert.ok(play(60, R.kit(GT.CLUBSETS[3], 'normal')) < new_);
});

test('lessons widen the band of the shots they are for, and only those', () => {
  const { W, h } = flat(33), set = GT.CLUBSETS[0], who = { reach: 1.1, band: 1.2, putt: 1.4, short: 1.3, skill: 0.6 }, a = R.kit(set, 'normal'), b = R.kit(set, 'normal', who), full = R.lineUp(W, h.tee, h.pin, null, a), near = { x: h.pin.x - 4, y: h.pin.y }, chip = R.lineUp(W, near, h.pin, 10, a), putt = R.lineUp(W, { x: h.pin.x - 0.5, y: h.pin.y }, h.pin, GT.PUTTER, a);
  const more = L => R.band(L, b) / R.band(L, a); assert.ok(Math.abs(more(full) - 1.2) < 1e-9); assert.ok(Math.abs(more(chip) - 1.3) < 1e-9); assert.ok(Math.abs(more(putt) - 1.4) < 1e-9); assert.ok(Math.abs(b.reach / a.reach - 1.1) < 1e-9);
});

test('good shots teach your golfer something', () => {
  const { W, h } = flat(33), set = plain(), drive = R.lineUp(W, h.tee, h.pin, null, set), end = (p, res) => ({ res: res || 'ok', end: p }), pure = { perfect: true };
  assert.deepEqual(R.lesson(drive, pure, 1, end(drive.to), 33, h.pin), ['power', 'accuracy']); assert.deepEqual(R.lesson(drive, { perfect: false }, 1, end({ x: drive.to.x, y: drive.to.y + 5 }), 33, h.pin), []); assert.deepEqual(R.lesson(drive, pure, 1, end(drive.to, 'water'), 33, h.pin), []);
  const chip = R.lineUp(W, { x: h.pin.x - 4, y: h.pin.y }, h.pin, 10, set); assert.deepEqual(R.lesson(chip, pure, 1, end({ x: h.pin.x + 0.2, y: h.pin.y }), 4, h.pin), ['short']); assert.deepEqual(R.lesson(chip, pure, 1, end({ x: h.pin.x + 2, y: h.pin.y }), 4, h.pin), []);
  const putt = R.lineUp(W, { x: h.pin.x - 0.4, y: h.pin.y }, h.pin, GT.PUTTER, set); assert.deepEqual(R.lesson(putt, pure, 1, end(h.pin, 'holed'), 0.4, h.pin), ['putt']); assert.deepEqual(R.lesson(putt, pure, 1, end(h.pin, 'holed'), 0.1, h.pin), []); assert.deepEqual(R.lesson(putt, pure, 1, end(h.pin), 0.4, h.pin), []);
});

test('water costs a shot, the ball comes back dry, and at six over you pick up', () => {
  const { W, h } = flat(20), P = R.begin(W, h); assert.equal(R.take(P, { res: 'water', end: { x: 50, y: 60 }, drop: { x: 48, y: 70 } }, 3), 'water'); assert.equal(P.n, 2); assert.equal(P.lost, 1); assert.equal(P.x, 48);
  const i = GT.at(52, 70); W.o[i] = Object.keys(GT.OBJECTS).map(Number).find(k => GT.OBJECTS[k] && GT.OBJECTS[k].wide > 0.1); const p = R.relief(W, { x: 52.5, y: 70.5 }); assert.ok(GT.dist(p.x, p.y, 52.5, 70.5) > 0.1); W.o[i] = 0;
  let res; for (let k = 0; k < 40 && !P.done; k++) res = R.take(P, { res: 'ok', end: { x: 48, y: 70 }, drop: { x: 48, y: 70 } }, 5); assert.equal(res, 'up'); assert.ok(P.up); assert.equal(P.n, h.par + 6);
  const Q = R.begin(W, h); assert.equal(R.take(Q, { res: 'holed', end: h.pin, drop: h.pin }, 7), 'holed'); assert.equal(R.scoreName(Q.n, h.par), 'Hole in one'); assert.equal(Q.up, false);
});

test('your golfer can finish the hole from where the ball lies', () => {
  const { W, h } = flat(33), rnd = GT.rng(2), who = { skill: 0.5, reach: 0.95 }; const all = average(40, () => { const P = R.begin(W, h); R.handOver(P, who, still, rnd); assert.ok(P.done && P.auto && P.n <= h.par + 6); return P.n; });
  const rest = average(40, () => { const P = R.begin(W, h); P.n = 1; P.x = h.pin.x - 1; P.y = h.pin.y; R.handOver(P, who, still, rnd); assert.ok(P.n > 1 && P.putts > 0); return P.n; }); assert.ok(rest < all, `${rest} against ${all}`);
  const P = R.begin(W, h); P.n = h.par + 5; R.handOver(P, who, still, rnd); assert.equal(P.n, h.par + 6); assert.ok(P.up); const n = P.n; R.handOver(P, who, still, rnd); assert.equal(P.n, n, 'a finished hole stays finished');
});

test('names and sums', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map(n => R.scoreName(n, 4)), ['Hole in one', 'Eagle', 'Birdie', 'Par', 'Bogey', 'Double bogey', '5 over']); assert.deepEqual(R.total([{ par: 4, n: 5 }, { par: 3, n: 2 }, { par: 5, n: 7 }]), { n: 14, par: 12, to: 2 });
  assert.equal(R.toPar(0), 'level'); assert.equal(R.toPar(3), '+3'); assert.equal(R.toPar(-2), '−2'); for (const n of [1, 2, 3, 4, 5, 6, 9]) assert.ok(R.scoreLine(n, 4, false).length > 5);
});
