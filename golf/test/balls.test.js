// Where balls land: the marks kept for each hole, and what Morag says about them.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
// A club with a few holes, all the land and some money.
function club(n, seed) {
  GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: seed || 7 }); const W = GT.W, r = GT.rng(4); W.own.fill(1); GT.S.money = 9e4;
  for (let k = 0; k < 900 && W.holes.length < n; k++) { const q = GT.planHole(W, GT.shapeHole(r.pick(GT.SHAPES), r.int(14, 82), r.int(14, 82), r() * 6.283, false)); if (!q.wrong.length) GT.addHole(q); }
  assert.equal(W.holes.length, n); W.stars = 3; W.rep = 55; W.fee = Math.round(GT.feeFair(W)); return W;
}
const run = day => { while (GT.S.day < day) GT.step(); };
// One ball that comes to rest at x, y, without playing it.
const drop = (h, x, y, n, o) => { o = o || {}; GT.emit('rest', { g: { kind: o.kind || 'visitor' }, hole: h, q: { end: { x, y }, res: o.res || 'rest', hit: o.hit || [] }, n: n || 1, putt: !!o.putt }); };
const count = (W, h, f) => GT.ballsOn(W, h).filter(m => !m.old).filter(f).length;

test('real play leaves marks where the balls are, and never more than two hundred on a hole', () => {
  const W = club(3); let seen = 0; const last = new Map(), note = d => { if (d.g.kind === 'visitor' || d.g.kind === 'member') { seen++; if (!(d.putt && d.q.res !== 'water' && GT.surfAt(W, d.q.end.x, d.q.end.y) === SURF.GREEN) && d.q.res !== 'holed') last.set(d.hole.id, d); } }; GT.on('rest', note); run(5);
  assert.ok(seen > 200, `only ${seen} shots`); for (const h of W.holes) { const L = GT.ballsOn(W, h); assert.ok(L.length > 20 && L.length <= GT.MOST_BALLS, `${L.length} marks`); assert.ok(L.some(m => m.n === 1)); assert.ok(L.every(m => m.x >= 0 && m.x < N && m.y >= 0 && m.y < N && m.n >= 1)); }
  for (const [id, d] of last) { const h = W.holes.find(q => q.id === id); assert.ok(GT.ballsOn(W, h).some(m => GT.dist(m.x, m.y, d.q.end.x, d.q.end.y) < 0.05), 'the last ball is not among the marks'); }
});

test('only visitors and members leave marks, and putts that stay on the green do not', () => {
  const W = club(1), h = W.holes[0], n = () => GT.ballsOn(W, h).length; for (const kind of ['me', 'pro', 'staff']) drop(h, h.pin.x, h.pin.y, 1, { kind }); assert.equal(n(), 0);
  drop(h, h.pin.x, h.pin.y, 3, { putt: true }); assert.equal(n(), 0); drop(h, h.pin.x, h.pin.y, 1); drop(h, h.pin.x, h.pin.y, 1, { kind: 'member' }); assert.equal(n(), 2);
});

test('what became of a ball is kept with it, and the oldest marks make room', () => {
  const W = club(1), h = W.holes[0], p = h.line[h.line.length >> 1]; drop(h, p.x, p.y, 2, { res: 'water' }); drop(h, p.x, p.y, 1, { res: 'out' }); drop(h, p.x, p.y, 4, { hit: ['tree'] }); const L = GT.ballsOn(W, h);
  assert.deepEqual(L.map(m => [m.s === SURF.WATER, m.s === GT.BALL_OUT, m.tree, m.n]), [[true, false, L[0].tree, 2], [false, true, L[1].tree, 1], [false, false, true, 4]]); assert.ok(Math.abs(L[0].x - p.x) < 0.03 && Math.abs(L[0].y - p.y) < 0.03);
  for (let i = 0; i < 300; i++) drop(h, p.x, p.y, 5); const M = GT.ballsOn(W, h); assert.equal(GT.MOST_BALLS, 200); assert.equal(M.length, 200); assert.ok(M.every(m => m.n === 5));
});

test('a hole that is moved or reshaped starts again, but the flag may wander about its green', () => {
  const W = club(1), h = W.holes[0], fill = () => { for (let i = 0; i < 12; i++) drop(h, h.pin.x, h.pin.y, 1); }; fill(); const tee = h.tee, pin = h.pin;
  h.pin = { x: pin.x + 1, y: pin.y + 1 }; assert.equal(GT.ballsOn(W, h).length, 12); h.pin = { x: pin.x + (pin.x > 48 ? -12 : 12), y: pin.y }; assert.equal(GT.ballsOn(W, h).length, 0); h.pin = pin;
  h.tee = { x: tee.x + 2, y: tee.y }; assert.equal(GT.ballsOn(W, h).length, 0); drop(h, pin.x, pin.y, 1); assert.equal(GT.ballsOn(W, h).length, 1);
});

test('a new bunker makes the marks old until it is undone, and Morag waits for new ones', () => {
  const W = club(1), h = W.holes[0], p = h.line[h.line.length >> 1]; for (let i = 0; i < 15; i++) drop(h, p.x, p.y, 1); assert.ok(GT.ballsOn(W, h).every(m => !m.old)); assert.equal(GT.ballTalk(W, h).first, 15);
  assert.ok(GT.paint(GT.brush(p.x | 0, p.y | 0, 2), SURF.SAND).ok); assert.ok(GT.ballsOn(W, h).every(m => m.old)); const T = GT.ballTalk(W, h); assert.equal(T.first, 0); assert.match(T.lines[0], /land has changed/); assert.equal(T.ring, null);
  GT.undo(); assert.ok(GT.ballsOn(W, h).every(m => !m.old)); GT.paint(GT.brush(p.x | 0, p.y | 0, 2), SURF.SAND); drop(h, p.x, p.y, 1); assert.deepEqual(GT.ballsOn(W, h).map(m => m.old), [...Array(15).fill(true), false]);
});

test('she says so when too few have played', () => {
  const W = club(1), h = W.holes[0]; assert.match(GT.ballTalk(W, h).lines.join(), /Nobody has played it yet/); for (let i = 0; i < 9; i++) drop(h, h.pin.x, h.pin.y, 1); const T = GT.ballTalk(W, h); assert.equal(T.lines.length, 1); assert.match(T.lines[0], /Only 9 tee shots so far/); assert.equal(T.ring, null);
});

test('every number she gives is a true count', () => {
  const W = club(6); run(6); let checked = 0; for (const h of W.holes) {
    const T = GT.ballTalk(W, h), first = count(W, h, m => m.n === 1); assert.equal(T.first, first); assert.ok(T.lines.length >= 1 && T.lines.length <= 3); assert.ok(!/[!—]|undefined|NaN/.test(T.lines.join()), T.lines.join());
    for (const t of T.lines) for (const [re, f] of [[/^(\d+|None) of (\d+) tee shots end up in the water/, m => m.s === SURF.WATER], [/^(\d+|None) of (\d+) tee shots leave our land/, m => m.s === GT.BALL_OUT], [/^(?:Only )?(\d+|None) of (\d+) tee shots (?:find|finds) the fairway/, m => m.s === SURF.FAIRWAY || m.s === SURF.GREEN], [/^(?:Only )?(\d+|None) of (\d+) tee shots (?:stay|stays) on the green/, m => m.s === SURF.GREEN]]) { const q = re.exec(t); if (!q) continue; checked++; assert.equal(+q[2], first, t); assert.equal(q[1] === 'None' ? 0 : +q[1], count(W, h, m => m.n === 1 && f(m)), t); }
    for (const t of T.lines) { const q = /and (?:only (\d+)|none) of the last (\d+) shots ended in it/.exec(t); if (q) { checked++; assert.equal(+(q[1] || 0), count(W, h, m => m.s === SURF.SAND), t); assert.equal(+q[2], count(W, h, () => true)); } }
    if (T.ring) { const back = GT.ballsOn(W, h).filter(m => !m.old && m.n === 1 && m.s !== SURF.WATER && m.s !== GT.BALL_OUT), inside = back.filter(m => GT.dist(m.x, m.y, T.ring.x, T.ring.y) <= T.ring.r + 1e-9).length; assert.ok(inside >= back.length / 2, `${inside} of ${back.length} in the ring`); }
  } assert.ok(checked > 3, `only ${checked} sentences checked`);
});

test('the marks are saved, stay small, and nonsense in a save is dropped', () => {
  const W = club(2); run(4); const h = W.holes[0], was = GT.ballsOn(W, h).map(m => ({ x: m.x, y: m.y, s: m.s, n: m.n, tree: m.tree, old: m.old })), text = JSON.stringify(GT.pack()); assert.ok(JSON.stringify(h.balls).length < 1500);
  const S = GT.unpack(JSON.parse(text)), V = S.sites[S.at || 0] || S.sites[0]; assert.deepEqual(GT.ballsOn(V, V.holes[0]).map(m => ({ x: m.x, y: m.y, s: m.s, n: m.n, tree: m.tree, old: m.old })), was);
  const good = h.balls; for (const bad of [null, 5, 'x', [], {}, { list: 7 }, { list: 'AAAAAA' }, { list: '!!!!!!', from: 'a', pin: { x: 1, y: 1 } }, { list: '', from: good.from, pin: good.pin }]) assert.equal(GT.goodBalls(bad), null);
  const L = GT.goodBalls({ ...good, list: '!!!!!!' + good.list.repeat(5), old: 1e9 }); assert.ok(L.list.length <= GT.MOST_BALLS * 6 && L.old <= L.list.length / 6);
});

test('a course that is shared takes no marks with it', () => {
  const W = club(2); run(3); assert.ok(W.holes[0].balls); const C = GT.readCode(GT.shareCode(W)); assert.ok(!JSON.stringify(C.holes || C).includes(W.holes[0].balls.list.slice(0, 30)));
});
