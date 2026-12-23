// Plan before you pay: marks for a hole that is not there yet, and plans that are kept until there is money.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
const fresh = (seed, own) => { GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: seed || 7 }); if (own !== false) GT.W.own.fill(1); GT.S.money = 9e4; return GT.W; };
// Holes that fit, one after the other, always the same ones.
const lay = (W, r, key) => { for (let k = 0; k < 2000; k++) { const S = key ? GT.SHAPES.find(q => q.key === key) : r.pick(GT.SHAPES), o = GT.shapeHole(S, r.int(14, 82), r.int(14, 82), r() * 6.283, false); if (!GT.planHole(W, o).wrong.length) return o; } throw new Error('no room'); };
const state = W => ({ h: [...W.h], s: [...W.s], o: [...W.o], g: [...W.g], money: GT.S.money, holes: W.holes.length, rev: W.rev, undo: GT.undoCount() });

test('the marks shown before a hole is paid for are the ones it gets', () => {
  const W = fresh(), r = GT.rng(4); for (let i = 0; i < 8; i++) {
    GT.S.money = 9e4; const o = lay(W, r), q = GT.lookAt(W, o), was = state(W), m = GT.judgeLook(q, W.nextId); assert.deepEqual(state(W), was, 'trying it out changed something');
    const paid = GT.S.money, a = GT.addHole(GT.planHole(W, o)); assert.ok(a.ok, a.why); assert.equal(paid - GT.S.money, q.cost); GT.judge(W, a.hole); const real = GT.rateHole(W, a.hole); for (const k of ['fun', 'beauty', 'tough']) assert.equal(m[k], real[k], `${k} of hole ${i + 1}`);
  }
});

test('a plan costs nothing until it is built, and undoing that brings it back', () => {
  const W = fresh(), was = state(W), o = lay(W, GT.rng(4)), r = GT.savePlan(W, o); assert.ok(r.ok); assert.deepEqual({ ...state(W) }, was); const p = r.plan; assert.equal(p.key, 'A'); assert.equal(p.poor, false);
  assert.ok(GT.judgePlans(W)); assert.ok(!GT.judgePlans(W)); const q = GT.planLook(W, p), fun = q.rate.fun, b = GT.buildPlan(p); assert.ok(b.ok); assert.equal(GT.S.money, was.money - q.cost); assert.equal(W.plans.length, 0); assert.equal(b.hole.id, p.id); assert.equal(GT.rateHole(W, b.hole).fun, fun);
  GT.undo(); assert.equal(W.holes.length, 0); assert.equal(GT.S.money, was.money); assert.deepEqual(W.plans.map(z => z.key), ['A']); assert.ok(GT.buildPlan(W.plans[0]).ok);
});

test('without the money it is kept, not built, and the news says when there is enough', () => {
  const W = fresh(), o = lay(W, GT.rng(4)); GT.S.money = 100; const p = GT.savePlan(W, o).plan; assert.equal(p.poor, true); const b = GT.buildPlan(p); assert.equal(b.ok, false); assert.equal(W.plans.length, 1); assert.equal(W.holes.length, 0); assert.equal(GT.S.money, 100);
  const said = [], note = GT.tell; GT.tell = t => said.push(t); try { GT.emit('hour'); assert.equal(said.length, 0); GT.S.money = 9e4; GT.emit('hour'); GT.emit('hour'); } finally { GT.tell = note; } assert.equal(said.length, 1); assert.match(said[0], /plan A now\. It costs \$/);
});

test('a plan can be changed, and leaving it alone changes nothing', () => {
  const W = fresh(), r = GT.rng(4), p = GT.savePlan(W, lay(W, r)).plan, was = JSON.stringify(p), edit = Object.assign({}, p, { from: p }); edit.bunkers = 4; edit.tee = { x: edit.tee.x + 1, y: edit.tee.y }; edit.bends = edit.bends.map(b => ({ x: b.x + 1, y: b.y })); assert.equal(JSON.stringify(p), was);
  const s = GT.savePlan(W, Object.assign({}, p, { bunkers: 4 }), p); assert.ok(s.ok); assert.equal(s.plan, p); assert.equal(p.bunkers, 4); assert.equal(W.plans.length, 1); assert.ok(!('from' in p)); GT.dropPlan(W, p); assert.equal(W.plans.length, 0);
});

test('a plan that no longer fits says why, and fits again when the building goes', () => {
  const W = fresh(), p = GT.savePlan(W, lay(W, GT.rng(4))).plan, b = GT.build('snack', p.pin.x | 0, p.pin.y | 0, 0); assert.ok(b.ok, b.why); const q = GT.planLook(W, p); assert.match(q.why, /building is in the way/); assert.equal(q.plots, 0); assert.equal(GT.judgeLook(q, p.id), null);
  const r = GT.buildPlan(p); assert.equal(r.ok, false); assert.match(r.why, /building/); assert.equal(W.plans.length, 1); GT.undo(); assert.equal(GT.planLook(W, p).why, null);
  const no = GT.savePlan(W, { tee: { x: 1, y: 1 }, pin: { x: -30, y: 1 } }); assert.equal(no.ok, false); assert.ok(no.why);
});

test('land that is missing is counted and can be bought', () => {
  const W = fresh(7, false), r = GT.rng(9); let o, q; for (let k = 0; k < 4000; k++) { o = GT.shapeHole(r.pick(GT.SHAPES), r.int(14, 82), r.int(14, 82), r() * 6.283, false); q = GT.lookAt(W, o); if (q.plots) break; } assert.ok(q.plots > 0); assert.match(q.why, /do not own/);
  const own = [...W.own], p = GT.savePlan(W, o); assert.ok(p.ok); assert.ok(GT.judgeLook(GT.planLook(W, p.plan), p.plan.id).fun > 0); assert.deepEqual([...W.own], own); assert.equal(GT.buildPlan(p.plan).ok, false);
  W.own.fill(1); W.rev++; const now = GT.planLook(W, p.plan); assert.equal(now.why, null); assert.equal(now.plots, 0); assert.ok(GT.buildPlan(p.plan).ok);
});

test('there is room for eight, and a letter is used again', () => {
  const W = fresh(), r = GT.rng(4); for (let i = 0; i < GT.MAX_PLANS; i++) assert.ok(GT.savePlan(W, lay(W, r)).ok); assert.equal(W.plans.map(p => p.key).join(''), 'ABCDEFGH'); assert.equal(new Set(W.plans.map(p => p.id)).size, 8); const no = GT.savePlan(W, lay(W, r)); assert.equal(no.ok, false); assert.match(no.why, /plenty/);
  GT.dropPlan(W, W.plans[2]); assert.equal(GT.savePlan(W, lay(W, r)).plan.key, 'C');
});

test('plans are saved, checked when loaded, and not shared with a course', () => {
  const W = fresh(), r = GT.rng(4); GT.savePlan(W, lay(W, r, 'left')); GT.savePlan(W, lay(W, r, 'pond')); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))), V = S.sites[S.at || 0] || S.sites[0]; assert.deepEqual(V.plans, W.plans); assert.ok(V.nextId > Math.max(...V.plans.map(p => p.id)));
  const p = W.plans[0], at = { x: 40, y: 40 }; for (const bad of [null, 5, 'x', {}, [null, 3, 'a', {}, { id: 4 }, { id: 4, tee: at }, { id: 'x', tee: at, pin: at }, { id: 4, tee: { x: NaN, y: 1 }, pin: at }, { id: 4, tee: { x: 500, y: 1 }, pin: at }]]) assert.deepEqual(GT.goodPlans(bad), []);
  const L = GT.goodPlans([p, p, { ...p, id: 77, key: 'Z', bunkers: 999, wide: -4, bends: [null, { x: 1e9, y: 2 }], water: 'wet', extra: 'x' }]); assert.equal(L.length, 2); assert.deepEqual([L[1].bunkers, L[1].wide, L[1].bends.length, L[1].water.length, L[1].extra], [1, 1, 0, 0, undefined]); assert.notEqual(L[0].key, L[1].key); assert.equal(GT.goodPlans(Array.from({ length: 50 }, (_, i) => ({ ...p, id: i + 1 }))).length, GT.MAX_PLANS);
  const C = GT.readCode(GT.shareCode(W)); assert.ok(!C.plans || !C.plans.length);
});
