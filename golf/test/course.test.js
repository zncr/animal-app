// The land, the ball and the holes.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
const fresh = (biome, seed) => { GT.R = GT.rng(5); GT.newGame({ biome: biome || 'park', seed: seed || 42 }); return GT.W; };
const flat = s => ({ biome: 'park', h: new Float32Array((N + 1) ** 2), s: new Uint8Array(N * N).fill(s), o: new Uint8Array(N * N), b: new Int16Array(N * N), own: new Uint8Array(144).fill(1), builds: [], holes: [] });
const firstHole = W => GT.planHole(W, { tee: { x: W.gate.x - 6, y: 84 }, pin: { x: W.gate.x - 20, y: 78 } });

test('the same number always makes the same field, and every landscape has room to start', () => {
  for (const b of Object.keys(GT.BIOMES)) for (const seed of [1, 42, 777]) {
    const a = GT.makeSite(b, seed), c = GT.makeSite(b, seed); assert.deepEqual([...a.s], [...c.s]); assert.deepEqual([...a.h], [...c.h]);
    assert.equal(GT.landHave(a), 24); assert.equal(a.builds.length, 1); let land = 0; for (let i = 0; i < N * N; i++) if (a.own[GT.plotAt(i % N, i / N | 0)] && a.s[i] !== SURF.WATER) land++; assert.ok(land > 1200, `${b} ${seed}: only ${land} dry squares`);
    assert.ok(GT.route(a, a.gate.x, a.gate.y, a.gate.x - 12, 80), 'no way in from the gate');
  }
});

test('undo puts back the land and the money', () => {
  const W = fresh(), s = [...W.s], o = [...W.o], h = [...W.h], money = GT.S.money;
  assert.ok(GT.paint(GT.brush(40, 75, 6), SURF.FAIRWAY).ok); assert.ok(GT.paint(GT.brush(36, 72, 4), SURF.WATER).ok); assert.ok(GT.shape(44, 74, 5, 0.5).ok); assert.ok(GT.plant(GT.brush(30, 72, 4), GT.OBJ.OAK, 1).ok); assert.ok(GT.build('snack', W.gate.x + 8, 84, 0).ok); assert.ok(GT.addHole(firstHole(W)).ok);
  assert.ok(GT.S.money < money); while (GT.undo()); assert.equal(GT.S.money, money); assert.deepEqual([...W.s], s); assert.deepEqual([...W.o], o); assert.deepEqual([...W.h], h); assert.equal(W.holes.length, 0); assert.equal(W.builds.length, 1);
});

test('a long stroke is undone in one go', () => {
  const W = fresh(), h = [...W.h], from = GT.undoCount(); for (let i = 0; i < 5; i++) GT.shape(44, 74, 5, 0.125); GT.undoJoin(from); assert.equal(GT.undoCount(), from + 1); GT.undo(); assert.deepEqual([...W.h], h);
});

test('nothing changes on land you do not own, under buildings, or without the money', () => {
  const W = fresh(), club = W.builds[0]; assert.equal(GT.paint([5 * N + 5], SURF.GREEN).ok, false); assert.equal(GT.paint([club.y * N + club.x], SURF.GREEN).ok, false); GT.S.money = 100; const before = [...W.s]; const r = GT.addHole(firstHole(W)); assert.equal(r.ok, false); assert.match(r.why, /afford/); assert.deepEqual([...W.s], before); assert.equal(GT.S.money, 100); assert.equal(W.holes.length, 0);
  const b = GT.build('snack', W.gate.x + 8, 84, 0); assert.equal(b.ok, false); assert.equal(W.builds.length, 1);
});

test('only land next door is for sale, and it gets dearer', () => {
  const W = fresh(); GT.S.money = 1e6; const all = GT.fields(W).map(L => L[0]), free = all.filter(p => GT.plotFree(W, p)); assert.ok(free.length >= 3); const far = all.find(p => !free.includes(p)); assert.equal(GT.buyPlot(far).ok, false); const was = GT.plotPrice(W, free[1]); assert.ok(GT.buyPlot(free[0]).ok); assert.ok(GT.plotPrice(W, free[1]) > was);
});

test('clubs go about as far as they say and in the right order', () => {
  const W = flat(SURF.FAIRWAY); let last = 99; GT.CLUBS.forEach((c, i) => { if (!c.loft) return; const q = GT.shoot(W, { x: 10, y: 48, club: i, dir: 0, power: 1 }); assert.ok(Math.abs(q.carry - c.carry) < 0.6, c.name); const all = q.end.x - 10; assert.ok(all < last && all < c.carry * 1.25, `${c.name} runs too far`); last = all; });
});

test('wind, bend and slopes move the ball the way they should', () => {
  const W = flat(SURF.FAIRWAY), hit = o => GT.shoot(W, Object.assign({ x: 10, y: 48, club: 0, dir: 0, power: 1 }, o)).end; const plain = hit({}); assert.ok(hit({ wind: { x: 15, y: 0 } }).x > plain.x + 0.5); assert.ok(hit({ wind: { x: -15, y: 0 } }).x < plain.x - 0.5); assert.ok(hit({ wind: { x: 0, y: 15 } }).y > 48.6); assert.ok(hit({ side: 1 }).y > 49); assert.ok(hit({ side: -1 }).y < 47);
  const G = flat(SURF.GREEN); for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) G.h[y * (N + 1) + x] = y / 16; assert.ok(GT.shoot(G, { x: 20, y: 48, club: GT.PUTTER, dir: 0, power: 0.5 }).end.y < 47.9, 'a putt across a slope should fall away downhill');
});

test('water and leaving your land cost a drop on dry land you own', () => {
  const W = flat(SURF.FAIRWAY); for (let y = 0; y < N; y++) for (let x = 26; x < 40; x++) W.s[y * N + x] = SURF.WATER; const q = GT.shoot(W, { x: 10, y: 48, club: 0, dir: 0, power: 1 }); assert.equal(q.res, 'water'); assert.notEqual(GT.surfAt(W, q.drop.x, q.drop.y), SURF.WATER);
  const O = flat(SURF.FAIRWAY); O.own.fill(0); for (let p = 0; p < 144; p++) if (p % 12 < 4) O.own[p] = 1; const r = GT.shoot(O, { x: 10, y: 48, club: 0, dir: 0, power: 1.05 }); assert.equal(r.res, 'out'); assert.ok(GT.owned(O, r.drop.x, r.drop.y));
});

test('better golfers score better, and nobody is ridiculous', () => {
  const W = flat(SURF.ROUGH), h = { tee: { x: 10.5, y: 48.5 }, pin: { x: 47, y: 48.5 } }; for (let y = 46; y < 51; y++) for (let x = 16; x < 45; x++) W.s[y * N + x] = SURF.FAIRWAY; for (let y = 46; y < 51; y++) for (let x = 45; x < 50; x++) W.s[y * N + x] = SURF.GREEN; W.s[48 * N + 10] = SURF.TEE;
  const r = GT.rng(3), avg = [0.1, 0.5, 1].map(s => { let n = 0; for (let i = 0; i < 200; i++) n += GT.playOut(W, { skill: s, reach: GT.reachOf(s) }, h, null, r, 12).n; return n / 200; }); assert.ok(avg[0] > avg[1] + 0.6 && avg[1] > avg[2] + 0.4, avg.join()); assert.ok(avg[0] < 8 && avg[2] > 3.1 && avg[2] < 4.3, avg.join());
});

test('people of each handicap hit, putt and score like real ones', () => {
  // Published averages by handicap: yards off the tee, share of putts holed from about 5 and 15 feet, and shots on a par four.
  const REAL = { 25: [198, 0.48, 0.16, 5.9], 15: [224, 0.59, 0.2, 5.3], 10: [240, 0.65, 0.22, 4.8], 0: [272, 0.76, 0.25, 4.2] }, r = GT.rng(11), W = flat(SURF.ROUGH), h = { tee: { x: 10.5, y: 48.5 }, pin: { x: 47, y: 48.5 } };
  for (let y = 46; y < 51; y++) for (let x = 20; x < 45; x++) W.s[y * N + x] = SURF.FAIRWAY; for (let y = 47; y < 50; y++) for (let x = 45; x < 49; x++) W.s[y * N + x] = SURF.GREEN; W.s[48 * N + 10] = SURF.TEE;
  const G = flat(SURF.GREEN), holed = (g, ft) => { let n = 0; for (let i = 0; i < 1200; i++) { const x = 40 - ft / 30, plan = GT.plan(G, g, { x: 40, y: 40 }, x, 40), o = GT.swing(G, g, plan, x, 40, r); o.pin = { x: 40, y: 40 }; if (GT.shoot(G, o).res === 'holed') n++; } return n / 1200; };
  for (const [hcp, [yards, five, fifteen, four]] of Object.entries(REAL)) {
    const skill = GT.skillOf(+hcp), g = { skill, reach: GT.reachOf(skill) }, D = []; let n = 0; for (let i = 0; i < 260; i++) { const plan = GT.plan(W, g, h.pin, h.tee.x, h.tee.y), q = GT.shoot(W, GT.swing(W, g, plan, h.tee.x, h.tee.y, r)); D.push(GT.dist(q.end.x, q.end.y, h.tee.x, h.tee.y) * 10); n += GT.playOut(W, g, h, null, r, 12).n; }
    const drive = D.sort((a, b) => a - b)[130], a = holed(g, 5), b = holed(g, 15), avg = n / 260, say = `${hcp}: ${drive.toFixed(0)} yards, ${a.toFixed(2)}, ${b.toFixed(2)}, ${avg.toFixed(2)}`;
    assert.ok(Math.abs(drive - yards) < 26, say); assert.ok(Math.abs(a - five) < 0.12, say); assert.ok(Math.abs(b - fifteen) < 0.1, say); assert.ok(avg < four + 0.3 && avg > four - 0.8, say);       // this hole is flat and has no trouble on it, so it plays easier than a real one
    assert.equal(GT.hcpOf(skill), +hcp);
  }
});

test('a new hole can be played, is marked, and notices being spoilt', () => {
  const W = fresh(), r = GT.addHole(firstHole(W)); assert.ok(r.ok, r.why); const h = r.hole; assert.equal(h.par, 3); assert.equal(h.wrong, null); assert.equal(GT.surfAt(W, h.tee.x, h.tee.y), SURF.TEE); assert.equal(GT.surfAt(W, h.pin.x, h.pin.y), SURF.GREEN); const q = GT.rateHole(W, h); for (const k of ['fun', 'beauty', 'interest', 'tough']) assert.ok(q[k] >= 0 && q[k] <= 10, k);
  GT.edit('Dig', e => e.surf(GT.at(h.tee.x, h.tee.y), SURF.ROUGH)); assert.match(h.wrong, /tee/i); assert.equal(GT.openHoles(W).length, 0); GT.undo(); assert.equal(h.wrong, null);
});

test('trees and water make a hole prettier and more interesting', () => {
  const W = fresh(), h = GT.addHole(firstHole(W)).hole, was = { ...GT.rateHole(W, h) }; GT.S.money = 1e6; const mid = h.line[h.line.length >> 1]; GT.paint(GT.brush(mid.x, mid.y - 4, 4), SURF.WATER); GT.plant(GT.brush(mid.x, mid.y + 5, 6), GT.OBJ.CHERRY, 0.6); GT.paint(GT.brush(h.tee.x + 3, h.tee.y, 2), SURF.FLOWERS); const now = GT.rateHole(W, h); assert.ok(now.beauty > was.beauty + 0.8); assert.ok(now.interest > was.interest);
});

test('the way on foot keeps dry and prefers paths', () => {
  const W = flat(SURF.ROUGH); for (let y = 0; y < N; y++) if (y !== 60) W.s[y * N + 30] = SURF.WATER; const p = GT.route(W, 20, 48, 40, 48); assert.ok(p && p.some(q => Math.floor(q.y) === 60)); W.s[60 * N + 30] = SURF.WATER; assert.equal(GT.route(W, 20, 48, 40, 48), null);
});

test('land is cut into fields of all sizes, each sold whole, and the farmer keeps to them', () => {
  for (const biome of ['park', 'links', 'desert', 'mountain']) for (const seed of [1, 7, 40]) {
    const W = fresh(biome, seed), L = GT.fields(W), size = L.map(f => f.length); assert.equal(size.reduce((a, v) => a + v, 0), 120); assert.ok(new Set(size).size >= 4, size.join()); assert.ok(Math.max(...size) <= 26 && size.filter(v => v < 7).length <= 1, size.join()); assert.ok(L.length <= 14, 'big fields, not scraps');
    for (const f of L) { const seen = new Set([f[0]]), q = [f[0]]; while (q.length) { const p = q.pop(); for (const b of [p % 12 ? p - 1 : -1, p % 12 < 11 ? p + 1 : -1, p - 12, p + 12]) if (f.includes(b) && !seen.has(b)) { seen.add(b); q.push(b); } } assert.equal(seen.size, f.length, 'a field in two halves'); }
    GT.drawLots(W); assert.deepEqual(GT.fields(W), L, 'the same land is always cut up the same way');
  }
  const W = fresh(); GT.S.money = 1e6; const f = GT.fields(W).find(L => L.length > 3 && GT.plotFree(W, L[0])), left = GT.fields(W).length, had = GT.landHave(W); assert.ok(GT.buyPlot(f[2]).ok); assert.ok(f.every(p => W.own[p])); assert.equal(GT.landHave(W), had + f.length); assert.equal(GT.fields(W).length, left - 1);
  const o = JSON.parse(JSON.stringify(GT.pack())), S = GT.unpack(o); assert.deepEqual([...S.sites[0].own], [...W.own]); assert.deepEqual(GT.fields(S.sites[0]), GT.fields(W));
  // A game from before there were fields: whole blocks are owned, and what is left is cut up.
  delete o.sites[0].pieces; delete o.sites[0].lot; const Z = GT.unpack(o).sites[0]; assert.ok(GT.landHave(Z) >= GT.landHave(W)); assert.equal(GT.fields(Z).reduce((a, q) => a + q.length, 0) + GT.landHave(Z), 144); o.sites[0].lot = [1, 'x']; assert.equal(GT.unpack(o).sites[0].lot.length, 144);
});

test('a game from before the fields were made bigger has them drawn again, and keeps its land', () => {
  const W = fresh(), own = [...W.own], o = JSON.parse(JSON.stringify(GT.pack())), k = o.sites[0]; delete k.lots; k.lot = own.map((v, p) => (v ? 0 : p + 1)); // every piece by itself
  const Z = GT.unpack(o).sites[0]; assert.deepEqual([...Z.own], own); assert.ok(GT.fields(Z).filter(f => f.length < 5).length <= 1); assert.equal(Z.lots, 2);
});

test('a new hole never digs up the tee or the green of another', () => {
  for (const biome of ['park', 'links']) {
    const W = fresh(biome, 27); W.own.fill(1); GT.S.money = 1e7; const r = GT.rng(4); let n = 0;
    for (let k = 0; k < 900 && W.holes.length < 18; k++) { const S = GT.SHAPES[r.int(0, GT.SHAPES.length - 1)], q = GT.planHole(W, GT.shapeHole(S, r.int(8, 88), r.int(8, 88), r.range(0, 6.2), false)); if (!q || q.wrong.length || !GT.addHole(q).ok) continue; n++; for (const h of W.holes) { GT.freshen(W, h); assert.ok(!h.wrong, `${h.wrong} Hole ${h.id} after ${n}, ${S.key}`); assert.equal(GT.surfAt(W, h.tee.x, h.tee.y), SURF.TEE, `the tee of ${h.id} after ${n}, ${S.key}`); assert.equal(GT.surfAt(W, h.pin.x, h.pin.y), SURF.GREEN, `the green of ${h.id} after ${n}, ${S.key}`); } } assert.ok(n > 8, `only ${n}`);
  }
});

test('a brush goes round the square a tee or a flag stands on', () => {
  const W = fresh(); W.own.fill(1); GT.S.money = 1e6; const h = GT.addHole(GT.goodSpot(W).plan).hole, t = GT.at(h.tee.x, h.tee.y), p = GT.at(h.pin.x, h.pin.y); const r = GT.paint([t], SURF.FLOWERS); assert.ok(!r.ok && /tee of hole 1/.test(r.why), r.why);
  assert.ok(GT.paint([t - 1, t, t + 1, p, p + 1], SURF.SAND).ok); assert.equal(W.s[t], SURF.TEE); assert.equal(W.s[p], SURF.GREEN); assert.equal(W.s[p + 1], SURF.SAND);
});
