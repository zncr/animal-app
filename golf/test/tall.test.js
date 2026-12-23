// Trees too high to hit over: nobody clears them, golfers go round them, and they are kept in saves and links.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF, OBJ } = GT;
const field = () => { GT.R = GT.rng(3); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; GT.S.money = 1e6; W.own.fill(1); W.h.fill(1); W.s.fill(SURF.FAIRWAY); W.o.fill(0); W.b.fill(0); W.rev++; return W; };

test('nobody can hit over a tall tree, with any club, and an ordinary one can be cleared', () => {
  const W = field(), over = o => { let n = 0; W.o.fill(0); for (let y = 30; y < 60; y++) W.o[GT.at(46, y)] = o; W.rev++; for (let club = 0; club < 11; club++) for (const dist of [3, 5, 7, 9, 12]) for (const reach of [0.7, 1, 1.25]) { const q = GT.shoot(W, { x: 46.5 - dist, y: 45.5, club, dir: 0, power: 1.1, reach, rnd: () => 0 }); if (q.end.x > 47.2) n++; } return n; };
  assert.equal(over(OBJ.TALLPINE), 0); assert.equal(over(OBJ.TALLOAK), 0); assert.ok(over(OBJ.OAK) > 40);
});

test('golfers go round it', () => {
  const W = field(), pin = { x: 64.5, y: 45.5 }; W.o[GT.at(52, 45)] = OBJ.TALLOAK; W.rev++; let hit = 0, n = 0;
  for (let k = 0; k < 40; k++) for (const x of [36.5, 44.5, 50.5]) { const g = { skill: k / 40, reach: GT.reachOf(k / 40) }, p = GT.plan(W, g, pin, x, 45.5, null, null); n++; if (GT.tallWay(W, x, 45.5, p.aim.x, p.aim.y, 0)) hit++; }
  assert.ok(hit <= n * 0.05, `${hit} of ${n} aimed at the tree`); W.o.fill(0); W.rev++; assert.equal(GT.tallWay(W, 36, 45, 64, 45, 0.1), 0);
  // From right behind it they still get to the hole.
  W.o[GT.at(52, 45)] = OBJ.TALLPINE; W.rev++; const h = { id: 1, tee: { x: 36.5, y: 45.5 }, pin, bends: [], line: [] }; let s = 0; for (let k = 0; k < 60; k++) s += GT.playOut(W, { skill: 0.5, reach: 0.94 }, h, { x: 0, y: 0 }, GT.rng(k), 15).n; assert.ok(s / 60 < 9, `took ${s / 60}`);
});

test('they are planted, paid for, undone and kept', () => {
  const W = field(); W.s.fill(SURF.ROUGH); const i = GT.at(50, 50), cash = GT.S.money; assert.ok(GT.plant([i], OBJ.TALLBIRCH, 1).ok); assert.equal(W.o[i], OBJ.TALLBIRCH); assert.ok(cash - GT.S.money >= 300);
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.equal(S.sites[0].o[i], OBJ.TALLBIRCH); GT.undo(); assert.equal(W.o[i], 0);
  assert.equal(GT.kindOf(OBJ.TALLPALM), OBJ.PALM); assert.equal(GT.tallOf(OBJ.PINE), OBJ.TALLPINE); assert.equal(GT.tallOf(OBJ.BUSH), -1);
});
