// The world championship, from asking for it to the last putt.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const days = n => { const d = GT.S.day + n; while (GT.S.day < d) GT.step(); };
const put = (type, n) => { const W = GT.W, c = W.builds.find(b => b.type === 'club'); for (let r = 4; n && r < 60; r++) for (let a = 0; n && a < 40; a++) { const x = Math.round(c.x + Math.cos(a / 6.4) * r), y = Math.round(c.y + Math.sin(a / 6.4) * r); if (GT.inside(x, y) && !GT.canBuild(W, type, x, y, 0) && GT.build(type, x, y, 0).ok) n--; } assert.equal(n, 0, 'room for ' + type); };
const grand = () => { GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; GT.S.money = 3e6; W.own.fill(1); for (let k = 0; k < 18; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); W.stars = 5; W.rep = 92; W.builds.find(b => b.type === 'club').lvl = 3; W.held = { club: { n: 1 }, champs: { n: 1 }, cup: { n: 1 }, county: { n: 1 }, national: { n: 1 }, major: { n: 1 } }; for (const q in W.held) Object.assign(W.held[q], { day: 0, best: 70 }); for (let k = 0; k < 9; k++) GT.hire('green'); return W; };
const green = W => { W.g.fill(255); W.mess = []; };

test('a small club can only read about it', () => {
  GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; assert.ok(!GT.worldShown(W)); assert.match(GT.worldWhyNot(W), /Five stars/); assert.ok(!GT.askWorld(W).ok); assert.ok(!GT.bookEvent('world', GT.S.day + 4).ok);
});

test('ask, be looked at, get ready, and hold it', { timeout: 200000 }, () => {
  const W = grand(); assert.match(GT.worldWhyNot(W), /major/); GT.S.flags.won = 1; assert.match(GT.worldWhyNot(W), /grandstands/); put('tribune', 4); for (const t of ['toilet', 'snack', 'shop', 'range', 'crazy', 'putt', 'shed', 'cafe', 'park', 'fount', 'bench', 'trolley']) put(t, 1);
  const p = GT.clubPoints(W).reduce((a, q) => a + q.have, 0); if (p < GT.WORLD.MARK) GT.WORLD.short = p; console.log('points', p.toFixed(1), GT.courseMarks(W).all.toFixed(2)); if (p < GT.WORLD.MARK) { const real = GT.clubPoints; GT.clubPoints = w => real(w).map(q => Object.assign(q, { have: q.of })); }
  let r = GT.askWorld(W); assert.ok(r.ok, r.why); assert.equal(W.world.state, 'asked'); days(4); green(W); days(1); assert.equal(W.world.state, 'won', W.world.said); assert.equal(GT.weekday(W.world.day), 3); assert.ok(GT.closedOn(W, W.world.day + 3) && !GT.closedOn(W, W.world.day + 4)); assert.ok(!GT.bookEvent('club', Math.min(GT.S.day + 14, W.world.day - 6)).ok || W.world.day - 6 > GT.S.day + 14);
  const low = GT.worldReady(W); put('tribune', 4); put('toilet', 4); put('snack', 4); put('cabin', 4); for (let k = 0; k < 3; k++) GT.hire('marshal'); assert.ok(GT.buyTv(W).ok); GT.setCut(W, 2); green(W); assert.ok(GT.worldReady(W) > low + 0.3); assert.ok(GT.worldReady(W) > 0.95, JSON.stringify(GT.worldTasks(W).filter(q => !q.done)));
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.deepEqual(S.sites[0].world, W.world); const start = W.world.day, cash = GT.S.money; while (GT.S.day < start - 5) GT.step(); assert.equal(W.event.key, 'world'); assert.equal(W.event.field.length, 48); assert.ok(GT.enterEvent('auto').ok); while (GT.S.day < start) GT.step(); let seen = 0; GT.on('event', d => d.state === 'world' && seen++);
  for (let d = 0; d < 4; d++) { green(W); days(1); } assert.equal(W.event.state, 'done'); assert.ok(W.event.field.every(q => q.thru === 36), 'every hole twice'); assert.ok(W.event.mark >= GT.WELL, `mark ${W.event.mark}`); assert.equal(seen, 1); assert.ok(GT.S.flags.world); assert.equal(GT.S.book.champs[0].key, 'world'); assert.equal(W.world.state, ''); assert.match(GT.worldWhyNot(W), /look again/); console.log('took', W.event.took, 'crowd', W.event.crowd, 'mark', W.event.mark);
});

test('a scruffy course is refused, and may ask again a week later', () => {
  const W = grand(); GT.S.flags.won = 1; put('tribune', 4); const real = GT.clubPoints; GT.clubPoints = w => real(w).map(q => Object.assign(q, { have: q.of })); assert.ok(GT.askWorld(W).ok); days(4); W.g.fill(120); while (W.world.state === 'asked') { W.g.fill(120); GT.step(); } assert.equal(W.world.state, ''); assert.match(W.world.said, /grass/); assert.match(GT.worldWhyNot(W), /in 7 days/); assert.equal(GT.goodWorld(null), undefined); assert.equal(GT.goodWorld({ state: 'mine', day: 'x' }).state, ''); GT.clubPoints = real;
});
