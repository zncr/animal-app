// The animals: the right ones in the right places, running from balls, and the mess that gophers and geese leave behind.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js'), { SURF } = GT, N = GT.N;
const animals = GT.systems.find(s => s.name === 'animals');
const fresh = (biome, seed) => {
  GT.R = GT.rng(9); GT.newGame({ biome, seed: seed || 5, mode: 'sandbox' }); GT.demand = () => ({ golf: 0, member: 0, range: 0, family: 0 }); return GT.W;
};
const run = (secs, each) => { for (let k = 0; k < secs * 20; k++) { GT.step(); if (each) each(); } };
const heard = (name, f) => { const L = [], off = GT.on(name, e => L.push(e)); f(); off(); return L; };
const mean = (W, x, y) => { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += W.g[GT.at(x + i, y + j)]; return s / 9; };

// A flat park with one hole across it, and a pond by the green if asked for.
function hole(pond) {
  const W = fresh('park'); W.own.fill(1); W.h.fill(1); W.o.fill(0); for (let i = 0; i < N * N; i++) if (W.s[i] !== SURF.FLOOR) W.s[i] = SURF.ROUGH;
  const r = GT.addHole(GT.planHole(W, { tee: { x: 20, y: 50 }, pin: { x: 46, y: 50 } })); assert.ok(r.ok, r.why); W.g.fill(230);
  if (pond) GT.paint(GT.brush(52, 50, 3), SURF.WATER); return { W, h: r.hole };
}

test('every landscape has its own animals, standing where they could stand', () => {
  for (const b of Object.keys(GT.BIOMES)) {
    const W = fresh(b); assert.ok(GT.beasts.length >= 8, `${b}: ${GT.beasts.length}`);
    for (const q of GT.beasts) assert.ok(GT.BIOMES[b].beasts.includes(q.kind), `a ${q.kind} in ${b}`);
    run(30, () => {
      for (const q of GT.beasts) {
        assert.ok(Number.isFinite(q.x + q.y + q.face + q.up + q.t), q.kind); assert.ok(['idle', 'run', 'fly', 'eat', 'dig', 'swim'].includes(q.pose));
        if (q.up < 0.3 && q.pose !== 'fly' && GT.inside(q.x, q.y)) assert.equal(GT.surfAt(W, q.x, q.y) === SURF.WATER, q.kind === 'duck',
          `a ${q.kind} on ${GT.surfAt(W, q.x, q.y)}`);
      }
    });
  }
});

test('no water, no ducks', () => {
  const W = fresh('park'); for (let i = 0; i < N * N; i++) if (W.s[i] === SURF.WATER) W.s[i] = SURF.ROUGH; animals.reset(W); assert.ok(GT.beasts.length > 0);
  assert.ok(!GT.beasts.some(q => q.kind === 'duck'));
});

test('a ball landing close sends an animal running, and one far away does not', () => {
  fresh('park');
  const b = GT.beasts.find(q => q.kind === 'rabbit' || q.kind === 'deer'), x = b.x + 1, y = b.y, far = GT.beasts.filter(q => GT.dist(q.x, q.y, x, y) > 6),
    was = far.map(q => q.state);
  let fled = heard('flee', () => GT.emit('thud', { x, y, surf: 0 }));
  assert.ok(fled.some(e => e.beast === b)); assert.deepEqual(far.map(q => q.state), was); const d = GT.dist(b.x, b.y, x, y); run(1.5);
  assert.ok(GT.dist(b.x, b.y, x, y) > d + 1.5, 'it should be further off'); run(12); assert.notEqual(b.state, 'flee', 'and calm down in the end');
});

test('a golfer who walks up to an animal frightens it, and one a little way off enjoys it', () => {
  const W = fresh('park'); W.holes.length = 0;
  const b = GT.beasts.find(q => q.kind === 'deer' || q.kind === 'rabbit'), g = GT.spawnGroup({ kind: 'visitor', players: [GT.newPerson()] }).players[0];
  const near = heard('flee', () => { for (let k = 0; k < 40; k++) { g.x = b.x + 1; g.y = b.y; g.pose = 'walk'; GT.S.played += 0.05; animals.step(0.05, W); } });
  assert.ok(near.some(e => e.beast === b)); g.mood = 50; const q = GT.beasts.find(q => q !== b && q.up < 0.5);
  for (let k = 0; k < 3000 && g.felt.beast === undefined; k++) { g.x = q.x + 5; g.y = q.y; g.pose = 'stand'; GT.S.played += 0.05; animals.step(0.05, W); }
  assert.ok(g.felt.beast !== undefined); assert.ok(g.mood > 50);
});

test('a gopher digs up the fairway, and the grass round the hole suffers', () => {
  const { W } = hole(); const b = GT.sendPest('gopher'); assert.equal(b.kind, 'gopher'); assert.equal(GT.surfAt(W, b.x, b.y), SURF.FAIRWAY);
  const was = mean(W, b.x, b.y); let turf = []; const made = heard('mess', () => { turf = heard('turf', () => run(12)); });
  assert.equal(made.length, 1); const m = made[0].m; assert.equal(m.kind, 'hole'); assert.deepEqual(W.mess, [m]);
  for (const k of ['id', 'x', 'y', 'day']) assert.ok(Number.isFinite(m[k]), k); assert.ok(mean(W, m.x, m.y) < was); assert.ok(turf.length > 0); run(6);
  assert.ok(!GT.beasts.includes(b), 'and it goes back down');
});

test('geese only come to a green by the water, and leave something on it', () => {
  hole(false); assert.equal(GT.sendPest('goose'), null); assert.equal(GT.pests(GT.W).goose, 0); const { W } = hole(true); assert.ok(GT.pests(W).goose > 0);
  const b = GT.sendPest('goose'); assert.equal(b.kind, 'goose'); run(40);
  assert.ok(W.mess.length >= 1); assert.ok(W.mess.every(m => m.kind === 'poo' && GT.surfAt(W, m.x, m.y) === SURF.GREEN)); run(20);
  assert.ok(!GT.beasts.some(q => q.kind === 'goose'), 'and they fly off');
});

test('a goose chased off in time leaves nothing', () => {
  const { W } = hole(true), first = GT.sendPest('goose'); run(6);
  for (const q of GT.beasts.filter(q => q.kind === 'goose')) if (q.pose !== 'fly') assert.ok(GT.scare(q, q.x + 1, q.y)); else q.job = null;
  assert.equal(first.pose, 'fly'); run(20); assert.equal(W.mess.length, 0);
});

test('mess annoys the golfers who walk into it, and never piles up past twenty', () => {
  const { W, h } = hole(); for (let k = 0; k < 40; k++) { const b = GT.sendPest('gopher'); if (b) { b.x = 22 + (k % 24); b.y = 49 + (k % 3); } run(12); }
  assert.ok(W.mess.length > 10 && W.mess.length <= 20, `${W.mess.length} holes`); assert.ok(W.g.every(v => v >= 0));
  W.fee = 1; const g = GT.spawnGroup({ kind: 'visitor', players: [GT.newPerson()], holes: [h.id] }).players[0], m = W.mess[0]; g.x = m.x; g.y = m.y;
  run(0.5, () => { g.x = m.x; g.y = m.y; }); assert.ok(g.felt.gopher !== undefined);
});

test('a few messes a week, fewer with staff, and no gophers in sand', () => {
  const { W } = hole(true), wild = GT.pests(W); assert.ok(wild.gopher > 0 && wild.gopher + wild.goose < 1.2, 'more than one a day is a plague');
  W.staff.push({ id: 1, kind: 'green' }, { id: 2, kind: 'marshal' }); const kept = GT.pests(W); assert.ok(kept.gopher < wild.gopher && kept.goose < wild.goose);
  W.staff.length = 0;
  for (const b of ['desert', 'links']) { W.biome = b; assert.equal(GT.pests(W).gopher, 0); }
});

test('animals whose home is built over or flooded find another, without jumping there', () => {
  const W = fresh('park'); W.own.fill(1); const at = new Map(); let jump = 0;
  for (const q of GT.beasts) GT.paint(GT.brush(q.x, q.y, 3), q.kind === 'duck' ? SURF.ROUGH : SURF.WATER);
  run(40, () => {
    for (const q of GT.beasts) { const p = at.get(q); if (p) jump = Math.max(jump, GT.dist(p.x, p.y, q.x, q.y)); at.set(q, { x: q.x, y: q.y }); }
  });
  assert.ok(jump < 2, `jumped ${jump.toFixed(1)} squares`);
  for (const q of GT.beasts) if (q.up < 0.3 && q.state === 'rest') assert.equal(GT.surfAt(W, q.x, q.y) === SURF.WATER, q.kind === 'duck', q.kind);
});

test('an old save without any mess still works, and animals cost next to nothing', () => {
  const W = fresh('park'); delete W.mess; animals.reset(W); assert.deepEqual(W.mess, []); let ms = 0;
  for (let k = 0; k < 4000; k++) {
    GT.S.played += 0.05; const a = process.hrtime.bigint(); animals.step(0.05, W); ms += Number(process.hrtime.bigint() - a) / 1e6;
  }
  assert.ok(ms / 4000 < 0.3, `${(ms / 4000).toFixed(3)} ms a step`);
});
