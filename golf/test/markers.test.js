// Three tees on every hole, who starts from which, and where the flag goes in the morning.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT;
const club = n => { GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; GT.S.money = 3e6; W.own.fill(1); for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok); return W; };

test('new holes get a front and a back tee, and undoing takes them away', () => {
  const W = club(9); let n = 0;
  for (const h of W.holes) for (const k of ['front', 'back']) { const t = h.tees[k]; if (!t) continue; n++; assert.equal(GT.surfAt(W, t.x, t.y), SURF.TEE); assert.equal(GT.teeLen(W, h, k) > h.len, k === 'back'); assert.ok(Math.abs(GT.teeLen(W, h, k) - h.len) > 0.8 && Math.abs(GT.teeLen(W, h, k) - h.len) < 7); }
  assert.ok(n >= 14, `${n} of 18 tees`); const was = W.s.slice(), r = GT.addHole(GT.goodSpot(W).plan); assert.ok(r.ok); GT.undo(); assert.deepEqual(W.s, was);
});

test('beginners start in front, very good players at the back, and a big tournament all at the back', () => {
  const W = club(4), h = W.holes.find(q => q.tees.front && q.tees.back), at = skill => GT.teeFor(W, h, { skill }); assert.equal(at(0.1), h.tees.front); assert.equal(at(0.55), h.tee); assert.equal(at(0.97), h.tees.back);
  assert.equal(GT.teeFor(W, h, { skill: 0.1, tees: 'back' }), h.tees.back); assert.equal(GT.eventTees('major'), 'back'); assert.equal(GT.eventTees('club'), 'mid'); assert.equal(GT.eventTees('champs'), 'mid');
  W.s[GT.at(h.tees.front.x, h.tees.front.y)] = SURF.ROUGH; assert.equal(at(0.1), h.tee, 'painted over: back to the middle');
});

test('side tees can be moved, not anywhere, and it can be undone', () => {
  const W = club(6), can = q => q.line.slice(3, 9).find(p => GT.dist(p.x, p.y, q.tees.front.x, q.tees.front.y) > 1.5 && GT.moveSideTee(q, 'front', p.x, p.y).ok && GT.undo() !== 0), h = W.holes.find(q => q.tees.front && q.len > 25 && can(q)), t = h.tees.front, p = h.line[5]; assert.ok(!GT.moveSideTee(h, 'back', p.x, p.y).ok); assert.ok(!GT.moveSideTee(h, 'front', h.pin.x, h.pin.y).ok);
  const spot = can(h), r = GT.moveSideTee(h, 'front', spot.x, spot.y); assert.ok(r.ok, r.why); assert.notEqual(h.tees.front.x + h.tees.front.y * 99, t.x + t.y * 99); assert.equal(GT.surfAt(W, t.x, t.y), t.was); GT.undo(); assert.equal(h.tees.front, t); assert.equal(GT.surfAt(W, t.x, t.y), SURF.TEE);
});

test('old saves get tees when they are opened, and new ones keep theirs', () => {
  const W = club(5), old = JSON.parse(JSON.stringify(GT.pack())); const S = GT.unpack(JSON.parse(JSON.stringify(old))); assert.deepEqual(S.sites[0].holes.map(h => h.tees), W.holes.map(h => h.tees));
  for (const h of old.sites[0].holes) delete h.tees; const T = GT.unpack(old); GT.S = T; GT.enter(0); assert.ok(GT.W.holes.filter(h => h.tees && (h.tees.front || h.tees.back)).length >= 4); assert.equal(GT.goodTees('x'), undefined); assert.equal(GT.goodTees({ front: { x: 'a' } }).front, null);
});

test('the flag is easy at weekends and hard for a big tournament', () => {
  const W = club(9); W.stars = 3; const set = d => { GT.S.day = d; return W.holes.map(h => GT.flagToday(W, h)); }; assert.ok(!set(5).includes(2)); assert.ok(set(2).includes(2) && set(2).includes(0)); W.event = { key: 'major', day: 2, days: 2, state: 'live' }; assert.ok(!set(2).includes(0)); W.event = null;
  const h = W.holes[0], L = []; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const p = { x: h.pin.x + x, y: h.pin.y + y }; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => GT.surfAt(W, p.x + a, p.y + b) === SURF.GREEN)) L.push(p); }
  const mean = d => { GT.S.day = d; let s = 0; for (let k = 0; k < 60; k++) s += GT.flagRisk(W, GT.pickFlag(W, h, L)); return s / 60; }; const easy = [1, 2, 3].find(d => { GT.S.day = d; return GT.flagToday(W, h) === 0; }), hard = [1, 2, 3].find(d => { GT.S.day = d; return GT.flagToday(W, h) === 2; }); assert.ok(L.length > 2 && mean(hard) > mean(easy) + 0.2);
});

test('people walk to their own tee and the day still runs', { timeout: 120000 }, () => {
  const W = club(6); let front = 0, mid = 0, wrong = 0; GT.on('shot', d => { if (d.g.strokes !== 1 || !d.g.holeId) return; const h = W.holes.find(q => q.id === d.g.holeId), t = GT.teeFor(W, h, d.g); if (GT.dist(t.x, t.y, d.x, d.y) > 0.6) wrong++; if (t === h.tee) mid++; else front++; }); W.stars = 2; for (let k = 0; k < 3600; k++) GT.step(); assert.ok(front > 20 && mid > 20, `${front} ${mid}`); assert.equal(wrong, 0); 
});
