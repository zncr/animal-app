// Cabins: booked ahead, two days of golf, one bill for the night.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
function club(n) {
  GT.R = GT.rng(5); GT.newGame({ biome: 'park', seed: 7 }); const W = GT.W; W.own.fill(1); GT.S.money = 1e6; for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(W).plan).ok);
  W.stars = 3; W.rep = 55; W.builds.find(b => b.type === 'club').lvl = 1; GT.hire('green'); return W;
}
const cabin = W => { for (let k = 0; k < 3000; k++) { const x = Math.round(W.gate.x + Math.cos(k) * k / 60), y = Math.round(W.gate.y - Math.abs(Math.sin(k)) * k / 60 - 3); if (!GT.canBuild(W, 'cabin', x, y, 0)) { const r = GT.build('cabin', x, y, 0); if (r.ok) return W.builds[W.builds.length - 1]; } } assert.fail('no room'); };
const day = f => { const d = GT.S.day; while (GT.S.day === d) { GT.step(); if (GT.sky.kind !== 'sun') GT.sky = Object.assign({}, GT.sky, { kind: 'sun', rain: 0, wind: 4 }); if (f) f(); } };

test('people book ahead, one party a night in each cabin', () => {
  const W = club(5), b = cabin(W); for (let k = 0; k < 12; k++) day(); const L = W.lodge.stays.filter(s => s.day > GT.S.day); assert.ok(L.length > 2, `${L.length} booked`); assert.ok(L.some(s => s.day > GT.S.day + 6), 'weeks ahead'); assert.strictEqual(new Set(L.map(s => s.day)).size, L.length); assert.ok(L.every(s => s.b === b.id)); assert.ok(GT.cabinsAhead(W) > 0);
});

test('the same people play on both days, sleep in between and pay once', () => {
  const W = club(5), b = cabin(W), s = GT.bookCabin(W, b, GT.S.day + 2), seen = { 0: new Set(), 1: new Set() }; let paid = 0; GT.on('stay', e => { if (e.s === s && e.what === 'in') paid++; }); let door = false;
  for (let k = 0; k < 4; k++) day(() => { for (const g of GT.golfers) if (g.stay === s.id && GT.S.day >= s.day) { seen[GT.S.day - s.day].add(g.name); if (g.slept && GT.dist(g.x, g.y, GT.door(b).x, GT.door(b).y) < 1.5) door = true; } });
  assert.strictEqual(seen[0].size, s.n); assert.deepStrictEqual([...seen[0]].sort(), [...seen[1]].sort()); assert.ok(door, 'they set out from the cabin'); assert.strictEqual(paid, 1); assert.ok(b.cash >= s.f); assert.ok(s.moods.length >= s.n);
});

test('a dear cabin stands empty more often', () => {
  const run = x => { const W = club(4); GT.rateCourse(W); cabin(W); GT.setCabinPrice(W, GT.cabinFair(W) * x); for (let k = 0; k < 14; k++) day(); return W.lodge.no; }; const a = run(1), b = run(2); assert.ok(a > b * 1.5, `${a} and ${b}`);
});

test('pulling it down or holding a tournament calls bookings off, and no guest is left on the sheet', () => {
  let W = club(5), b = cabin(W); GT.bookCabin(W, b, GT.S.day + 3); day(); GT.knock ? GT.knock(b) : W.builds.splice(W.builds.indexOf(b), 1); for (let k = 0; k < 40; k++) GT.step(); assert.strictEqual(W.lodge.stays.length, 0); for (const d in W.sheet.days) assert.ok(!W.sheet.days[d].some(r => r.z && !r.s));
  W = club(9); b = cabin(W); const s = GT.bookCabin(W, b, GT.S.day + 4); assert.ok(GT.bookEvent('club', s.day).ok); assert.ok(!W.lodge.stays.includes(s));
});

test('there is a limit, and saves are kept and cleaned', () => {
  const W = club(4); for (let k = 0; k < 8; k++) cabin(W); let why; for (let x = 0; x < 90 && !why; x++) why = GT.canBuild(W, 'cabin', x, 40, 0); assert.ok(why); for (let k = 0; k < 4; k++) day();
  const c = JSON.parse(JSON.stringify(W.lodge)), key = o => o.stays.map(s => [s.id, s.b, s.day, s.n, s.f, s.in]); assert.deepStrictEqual(key(GT.goodLodge(c)), key(c)); const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); assert.strictEqual(S.sites[0].lodge.stays.length, c.stays.length);
  for (const bad of [undefined, 1, [], { stays: 5 }, { price: 'x', stays: [null, { id: 'z1' }, { id: 'z2', b: 1, day: 2, n: 99, who: [1] }] }]) { const o = GT.goodLodge(bad); assert.ok(Array.isArray(o.stays) && isFinite(o.price)); }
});
