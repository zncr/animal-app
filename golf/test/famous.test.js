// Famous visitors: they send word, come, judge the place by the one thing they care about, and may buy a spot for a house.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
function club(n) {
  GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; W.own.fill(1); GT.S.money = 1e6; for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok);
  W.stars = 2; W.rep = 55; W.builds.find(b => b.type === 'club').lvl = 1; GT.hire('green'); GT.hire('green'); return W;
}
const step = () => { GT.step(); if (GT.sky.kind !== 'sun') GT.sky = Object.assign({}, GT.sky, { kind: 'sun', rain: 0, wind: 4 }); };
const day = f => { const d = GT.S.day; while (GT.S.day === d) { step(); if (f) f(); } };

test('nobody famous comes to a small club, and a bigger one hears three days ahead', () => {
  let W = club(3); for (let k = 0; k < 4; k++) day(); assert.ok(!W.famous || !W.famous.due);
  W = club(6); day(); const F = GT.famousList(W).due; assert.ok(F); assert.strictEqual(F.day, GT.S.day + 3); assert.ok(F.want && F.now.says && F.of);
});

test('what they came for decides how it goes, and the money follows', () => {
  const run = lvl => {
    const W = club(6); W.builds.find(b => b.type === 'club').lvl = lvl; GT.inviteFamous(W, 'cruet', GT.S.day); let seen = null, how; GT.on('famous', e => { if (e.W === W && e.what === 'gone') how = e.how; }); const rep = W.rep;
    let paid = 0, was = 0; day(() => { seen = GT.golfers.find(g => g.star === 'cruet') || seen; paid = Math.max(paid, GT.S.today.perks || 0); }); assert.ok(seen, 'came'); assert.ok(seen.card.length, 'played'); return { how, paid, W, rep: W.rep - rep };
  };
  const good = run(1), bad = run(0); assert.strictEqual(good.how, 2); assert.ok(good.paid > 300, `paid ${good.paid}`); assert.ok(good.W.famous.ask); assert.ok(bad.how < 2); assert.ok(!bad.W.famous.ask); assert.ok(bad.paid < good.paid);
});

test('the player sells a spot beside a fairway, and nowhere else', () => {
  const W = club(6); W.famous = GT.goodFamous({ ask: { key: 'blazer', by: 9, sum: 7000 } }); const s = GT.villaSpot(W); assert.ok(s); const h = W.holes[0], mid = h.line[h.line.length >> 1];
  assert.match(GT.canBuild(W, 'villa', Math.round(mid.x), Math.round(mid.y), 0), /window|hole/); let far = null; for (let y = 2; y < 90 && !far; y += 3) for (let x = 2; x < 90 && !far; x += 3) if (W.holes.every(q => q.line.every(p => GT.dist(p.x, p.y, x, y) > 14))) far = { x, y }; if (far) assert.match(GT.canBuild(W, 'villa', far.x, far.y, 0), /fairway/);
  const money = GT.S.money, view = GT.viewAt(W, s.x + 1.5, s.y + 4); const r = GT.build('villa', s.x, s.y, 0); assert.ok(r.ok, r.why); assert.strictEqual(GT.S.money, money + 7000); assert.strictEqual(r.build.who, 'blazer'); assert.ok(!W.famous.ask); assert.strictEqual(GT.undoCount(), 0); assert.ok(GT.viewAt(W, s.x + 1.5, s.y + 4) < view + 0.01); assert.ok(GT.canBuild(W, 'villa', s.x, s.y + 9, 0));
  let rent = 0, out = false; for (let k = 0; k < 6; k++) day(() => { rent = Math.max(rent, GT.S.today.rent || 0); const g = GT.golfers.find(q => q.star === 'blazer'), d = GT.door(r.build); if (g && GT.dist(g.x, g.y, d.x, d.y) < 1.5) out = true; }); assert.strictEqual(rent, GT.villaRent(W)); assert.ok(out, 'plays from the front door');
  const b = r.build, cost = GT.villaBack(b), had = GT.S.money; assert.strictEqual(cost, 9100); assert.ok(GT.demolish(b).ok); assert.strictEqual(GT.S.money, had - cost); assert.strictEqual(GT.villas(W).length, 0);
});

test('a ball in the garden can break a window, once a day at most', () => {
  const W = club(6); W.famous = GT.goodFamous({ ask: { key: 'quill', by: 9, sum: 100 } }); const s = GT.villaSpot(W), b = GT.build('villa', s.x, s.y, 0).build; let n = 0; GT.on('famous', e => { if (e.what === 'window' && e.W === W) n++; });
  for (let k = 0; k < 60; k++) { GT.S.tod += 0.001; GT.emit('shot', { g: { name: 'Bob' }, x: 0, y: 0, club: 1, q: { end: { x: b.x + 1, y: b.y + 1 } } }); } assert.strictEqual(n, 1);
});

test('it survives a save, a shared course has no neighbours, and nonsense is thrown away', () => {
  const W = club(6); W.famous = GT.goodFamous({ of: { clef: { visits: 1, best: 2, last: 1, out: 3 } }, ask: { key: 'clef', by: 9, sum: 100 } }); const s = GT.villaSpot(W); GT.build('villa', s.x, s.y, 0); GT.inviteFamous(W, 'groat', 5);
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))), V = S.sites[0]; assert.strictEqual(V.builds.find(b => b.type === 'villa').who, 'clef'); assert.strictEqual(V.famous.due.key, 'groat'); assert.ok(!GT.readCode(GT.shareCode(W)).builds.some(b => b.type === 'villa'));
  const o = GT.pack(); o.sites[0].builds.find(b => b.type === 'villa').who = 'constructor'; assert.ok(!GT.unpack(JSON.parse(JSON.stringify(o))).sites[0].builds.some(b => b.type === 'villa'));
  assert.strictEqual(GT.goodFamous(1), undefined); for (const bad of [[], { of: 5 }, { due: { key: 'toString' } }, { ask: { key: 'clef', sum: 'x' }, log: [1, [1, 'x', 2]] }]) { const f = GT.goodFamous(bad); assert.ok(f && !f.due && f.log.length === 0 && (!f.ask || isFinite(f.ask.sum))); }
});
