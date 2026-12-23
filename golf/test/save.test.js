// Saving: squeezing and unsqueezing, broken and old saves, codes from strangers, and joining saves from two devices.
const test = require('node:test'), assert = require('node:assert');

// A drawer that can be full, and a database that can be slow, silent, stale or cross.
const drawer = { data: new Map(), full: false, broken: false, get length() { return this.data.size; }, key(i) { return [...this.data.keys()][i]; },
  getItem(k) { if (this.broken) throw new Error('forbidden'); return this.data.has(k) ? this.data.get(k) : null; },
  setItem(k, v) { if (this.broken || this.full) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); this.data.set(k, String(v)); }, removeItem(k) { this.data.delete(k); } };
Object.defineProperty(globalThis, 'localStorage', { value: drawer, configurable: true, writable: true });

const GT = require('./load.js'), N = GT.N;
const sleep = ms => new Promise(r => setTimeout(r, ms)), freeze = o => JSON.parse(JSON.stringify(o), (k, v) => v && typeof v === 'object' ? Object.freeze(v) : v);
function fakeDb(docs) {
  const db = { docs: docs || new Map(), sets: [], open: 0, most: 0, cached: false, delay: 0, fail: null, silent: false, path: null };
  const snap = id => ({ id, exists: db.docs.has(id), data: () => db.docs.has(id) ? freeze(db.docs.get(id)) : undefined, metadata: { fromCache: db.cached, hasPendingWrites: false } });
  const act = async fn => { if (db.silent) return new Promise(() => {}); if (db.delay) await sleep(db.delay); if (db.fail) throw db.fail; return fn(); };
  db.collection = path => { db.path = path; return {
    get: () => act(() => ({ docs: db.cached === 'empty' ? [] : [...db.docs.keys()].map(snap), metadata: { fromCache: !!db.cached } })),
    doc: id => ({ get: () => act(() => snap(id)), delete: () => act(() => { db.docs.delete(id); }),
      set: async o => { db.open++; db.most = Math.max(db.most, db.open); try { return await act(() => { assert.ok(JSON.stringify(o).length < 262144); db.docs.set(id, JSON.parse(JSON.stringify(o))); db.sets.push(id); }); } finally { db.open--; } } }) }; };
  return db;
}
const connect = async (db, id) => { globalThis.claude = { use: async n => n === 'db' ? db : { id: async () => id || 'me' } }; await GT.saves.connect(); };
const clean = () => { drawer.data.clear(); drawer.full = drawer.broken = false; delete globalThis.claude; GT.saves.GAP = 0; GT.saves.RETRY = 5; GT.saves.WAIT = 40; };
const start = (name, seed) => { GT.R = GT.rng(seed || 3); const S = GT.newGame({ name, seed: seed || 3, biome: 'park' }); S.id = 'game' + (seed || 3) + name.replace(/\W/g, ''); return S; };

function fullSite(biome) {
  GT.R = GT.rng(11); GT.newGame({ biome, seed: 77, mode: 'sandbox', name: 'Full House' }); const W = GT.W, r = GT.rng(5); W.own.fill(1); W.stars = 5;
  for (let k = 0; k < 4000 && W.holes.length < 18; k++) { const x = r.range(4, 92), y = r.range(4, 92), a = r() * 6.28, L = r.range(12, 46), p = { x: x + Math.cos(a) * L, y: y + Math.sin(a) * L }; if (p.x > 4 && p.y > 4 && p.x < 92 && p.y < 92) GT.addHole(GT.planHole(W, { tee: { x, y }, pin: p, bends: r() < 0.4 ? [{ x: x + Math.cos(a + 0.3) * L / 2, y: y + Math.sin(a + 0.3) * L / 2 }] : [] })); }
  for (let k = 0; k < 150; k++) GT.build(r.pick(['bench', 'statue', 'toilet', 'snack', 'sprink', 'fount', 'cafe']), r.int(2, 90), r.int(2, 90), r.int(0, 3));
  for (let i = 0; i < N * N; i++) if (GT.SURFACES[W.s[i]].turf) W.g[i] = r.int(140, 255);
  W.holes.forEach(h => GT.rateHole(W, h));
  for (let k = 0; k < 30; k++) W.members.push({ id: k, name: GT.personName(r), look: { skin: 1, hair: 2, style: 3, shirt: '#ff5a5f', legs: '#f4f1e8', hat: 1, hatCol: '#ffd23f', pattern: 2 }, skill: r(), reach: 0.9, since: 12, mood: 71.23456789, fav: 3, grudge: null, why: 'It is a good walk.', visits: 9, best: 41, paidTo: 90 });
  return W;
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

test('a full course survives the trip and stays small', () => {
  for (const biome of ['park', 'links']) {
    const W = fullSite(biome); assert.equal(W.holes.length, 18); const S = GT.S, text = JSON.stringify(GT.pack(S)); assert.ok(text.length < 40000, `${text.length} characters`);
    const T = GT.unpack(text), V = T.sites[0]; assert.equal(GT.S, S); assert.equal(GT.W, W);
    for (const k of ['h', 's', 'o', 'own']) assert.ok(same(V[k], W[k]), k); for (let i = 0; i < N * N; i++) if (GT.SURFACES[W.s[i]].turf) assert.equal(V.g[i], W.g[i]);
    assert.ok(same(V.b, W.b) && same(V.wet, W.wet)); assert.equal(V.members.length, 30); assert.equal(V.nextId, W.nextId);
    W.holes.forEach((h, i) => { const q = V.holes[i]; for (const k of ['id', 'name', 'par', 'open', 'wrong']) assert.equal(q[k], h[k]); assert.deepEqual(q.tee, h.tee); assert.ok(Math.abs(q.len - h.len) < 0.01); assert.ok(Math.abs(q.rate.fun - h.rate.fun) < 0.001); });
    assert.deepEqual(V.builds.map(b => [b.type, b.x, b.y, b.rot]), W.builds.map(b => [b.type, b.x, b.y, b.rot]));
  }
});

test('things that point at themselves, odd numbers and demo flags do not get into a save', () => {
  const S = start('Loop'); S.flags.me = S.flags; S.flags.bad = NaN; S.flags.fn = () => 1; S.demo = true; S.extra = { kept: [1, 2] };
  const o = JSON.parse(JSON.stringify(GT.pack(S))); assert.equal(o.demo, undefined); assert.equal(o.flags.bad, 0); assert.ok(!('me' in o.flags)); const T = GT.unpack(Object.assign(o, { demo: true })); assert.ok(!('demo' in T)); assert.deepEqual(T.extra, { kept: [1, 2] });
});

test('old saves with missing parts open with sensible values', () => {
  const S = start('Old'), o = JSON.parse(JSON.stringify(GT.pack(S)));
  const bare = { sites: [{ land: o.sites[0].land, biome: 'park' }] }, T = GT.unpack(bare), W = T.sites[0];
  assert.equal(T.me.clubs, 0); assert.equal(T.money, 0); assert.equal(T.tod, 7); assert.ok(Array.isArray(T.news) && Array.isArray(T.book.aces)); assert.equal(W.stars, 1); assert.equal(W.builds[0].type, 'club'); assert.ok(W.gate);
  delete o.me; delete o.book; delete o.sites[0].staff; o.sites[0].builds.push({ type: 'moonbase', x: 4, y: 4 }, { type: 'constructor', x: 4, y: 4 }); o.money = 'lots'; o.cur = 9; o.tod = 99;
  const U = GT.unpack(o); assert.equal(U.sites[0].builds.length, 1); assert.equal(U.cur, 0); assert.ok(U.tod < 21); assert.deepEqual(U.sites[0].staff, []); assert.equal(U.money, 0);
});

test('broken saves are turned away kindly and change nothing', () => {
  const S = start('Fine'), text = JSON.stringify(GT.pack(S)), W = GT.W, o = () => JSON.parse(text);
  const bad = ['', 'null', '[]', '{}', text.slice(0, -40), { sites: [] }, { sites: [null] }, { sites: [{}] }, Object.assign(o(), { sites: [{ land: 'AAAA' }] }), 7, null, undefined];
  const cut = o(); cut.sites[0].land = cut.sites[0].land.slice(0, 900); const flip = o(), L = flip.sites[0].land; flip.sites[0].land = L.slice(0, 500) + (L[500] === 'A' ? 'B' : 'A') + L.slice(501); bad.push(cut, flip);
  for (const b of bad) assert.throws(() => GT.unpack(b), e => /damaged/.test(e.message)); assert.throws(() => GT.unpack(Object.assign(o(), { v: 99 })), /newer version/); assert.equal(GT.S, S); assert.equal(GT.W, W);
});

test('a course code carries the course and nothing else', () => {
  const W = fullSite('desert'); W.name = 'Ünder Par & Sons'; W.staff.push({ id: 1, name: 'Bob' }); const code = GT.shareCode(W); assert.match(code, /^FORE1-[0-9A-Za-z]+$/); assert.ok(code.length < 12000, `${code.length} letters`);
  const V = GT.readCode('  Look at my course: ' + code.replace(/(.{70})/g, '$1\n') + '\n'); assert.equal(V.name, 'Ünder Par & Sons'); assert.equal(V.biome, 'desert'); assert.equal(V.staff.length, 0); assert.equal(V.members.length, 0); assert.equal(V.stars, 1);
  for (const k of ['h', 's', 'own']) assert.ok(same(V[k], W[k]), k); assert.deepEqual(V.holes.map(h => [h.name, h.par, h.tee, h.pin]), W.holes.map(h => [h.name, h.par, h.tee, h.pin])); assert.equal(V.builds.length, W.builds.length); assert.ok(V.nextId > Math.max(...V.builds.map(b => b.id)));
});

test('hostile codes do no harm', () => {
  const W = fullSite('park'), code = GT.shareCode(W), r = GT.rng(9);
  for (const t of ['', '   ', 'hello', 'FORE1-', 'FORE1-???', 'FORE1-' + 'z'.repeat(50), 'FORE1-' + 'a'.repeat(300000), code.slice(0, -5), code.slice(0, 900), code.replace(/[ab]/, 'c'), null, undefined, 42, {}]) assert.throws(() => GT.readCode(t), e => e.message.length > 20 && !/undefined|NaN/.test(e.message));
  // Codes with a right checksum but rubbish inside: made by writing a course full of nonsense with the real encoder.
  const nasty = { biome: 'park', seed: 5, name: '<img src=x onerror=alert(1)>', gate: { x: 500, y: 0 }, own: new Uint8Array(144), h: new Float32Array(97 * 97).map(() => r() * 40 - 9), s: new Uint8Array(N * N).map(() => r.int(0, 15)), o: new Uint8Array(N * N).map(() => r.int(0, 15)), g: new Uint8Array(N * N).map(() => r.int(0, 255)),
    holes: Array.from({ length: 31 }, () => ({ name: '"><script>' + '𝔛'.repeat(60), tee: { x: r.int(0, 127), y: r.int(0, 127) }, pin: { x: r.int(0, 127), y: r.int(0, 127) }, open: true, bends: Array.from({ length: 7 }, () => ({ x: r() * 120, y: r() * 120 })) })),
    builds: Array.from({ length: 250 }, () => ({ type: r.pick(Object.keys(GT.BUILDS).concat('nope')), x: r.int(0, 127), y: r.int(0, 127), rot: r.int(0, 3), lvl: 3 })) };
  const V = GT.readCode(GT.shareCode(nasty)); assert.ok(!/[<>"=()]/.test(V.name + V.holes.map(h => h.name).join('')) && V.name); assert.ok(V.holes.length <= 18); assert.equal(V.h.length, 97 * 97); assert.ok(V.h.every(h => h >= 0 && h <= 12)); assert.ok(V.s.every(s => s <= 10) && V.o.every(o => o < GT.OBJECTS.length)); assert.ok(V.gate.x < N);
  assert.equal(V.builds.filter(b => b.type === 'club').length, 1); for (const b of V.builds) { const [w, d] = GT.footprint(b); assert.ok(b.x >= 0 && b.y >= 0 && b.x + w <= N && b.y + d <= N && b.lvl < GT.BUILDS[b.type].cost.length); } for (const h of V.holes) for (const p of [h.tee, h.pin, ...h.bends]) assert.ok(GT.inside(p.x, p.y));
  // And pure noise with a right checksum, spelled out by hand: either a playable site or a kind refusal, never a crash.
  const D = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', spell = body => { let h = 2166136261; for (const b of body) h = Math.imul(h ^ b, 16777619); h >>>= 0; const all = [h >>> 24, h >>> 16 & 255, h >>> 8 & 255, h & 255, ...body]; let t = 'FORE1-'; for (let i = 0; i < all.length; i += 8) { let v = 0n, w = ''; for (const b of all.slice(i, i + 8)) v = v * 256n + BigInt(b); for (let k = 0; k < 11; k++) { w = D[Number(v % 62n)] + w; v /= 62n; } t += w; } return t; };
  let opened = 0; for (let k = 0; k < 25; k++) { const body = Array.from({ length: 8 * r.int(1, 300) + 4 }, () => r.int(0, 255)); try { const Q = GT.readCode(spell(body)); opened++; assert.ok(Q.name && Q.builds.some(b => b.type === 'club') && Q.holes.length <= 18); GT.unpack(JSON.parse(JSON.stringify(GT.pack(Object.assign({}, GT.S, { sites: [Q], cur: 0 }))))); } catch (e) { assert.match(e.message, /fresh one/); } } assert.ok(opened > 3);
  GT.S.sites.push(V); GT.enter(GT.S.sites.length - 1); assert.equal(GT.W, V);                                          // and it can be walked on
});

test('saving, listing, loading and deleting in this browser', async () => {
  clean(); const a = start('First', 1); assert.deepEqual(await GT.saves.put(), { ok: true, why: null }); await sleep(2); const b = start('Second', 2); GT.S.money = 1234; await GT.saves.put();
  let L = await GT.saves.list(); assert.deepEqual(L.map(m => m.name), ['Second', 'First']); assert.deepEqual(Object.keys(L[0]).sort(), ['biome', 'day', 'diff', 'holes', 'id', 'mode', 'money', 'name', 'saved', 'stars']);
  await GT.saves.load(a.id); assert.equal(GT.S.name, 'First'); assert.equal(GT.W, GT.S.sites[0]); await GT.saves.drop(b.id); L = await GT.saves.list(); assert.equal(L.length, 1); await assert.rejects(GT.saves.load(b.id), /no longer here/); assert.equal(GT.S.name, 'First');
  GT.S.demo = true; assert.equal((await GT.saves.put()).ok, false); assert.equal((await GT.saves.list()).length, 1);
  for (let k = 10; k < 17; k++) { start('Club ' + k, k); await GT.saves.put(); } start('One too many', 18); assert.equal((await GT.saves.list()).length, 8); await assert.rejects(GT.saves.put(), /8 saves/);
});

test('a full or forbidden drawer is reported, and the game is kept while the page is open', async () => {
  clean(); const S = start('Tight', 4); drawer.full = true; await assert.rejects(GT.saves.put(), /run out of room/);
  GT.S.played++; GT.emit('dayStart', 1); GT.emit('dayStart', 2); await sleep(20); assert.equal(S.news.filter(n => /run out of room/.test(n.text)).length, 1); assert.equal((await GT.saves.list()).length, 1); assert.ok(await GT.saves.get(S.id));
  drawer.full = false; const r = await GT.saves.put(); assert.equal(r.ok, true); drawer.broken = true; assert.ok(Array.isArray(await GT.saves.list())); assert.doesNotThrow(() => GT.saveSettings()); clean();
});

test('a silent, missing or cross database never gets in the way', async () => {
  clean(); start('Alone', 5); globalThis.claude = { use: () => new Promise(() => {}) }; GT.saves.connect(); assert.equal((await GT.saves.put()).ok, true); assert.equal((await GT.saves.list()).length, 1);
  globalThis.claude = { use: async () => null }; await GT.saves.connect(); globalThis.claude = { use: async () => { throw new Error('no'); } }; await GT.saves.connect(); await connect(fakeDb(), null); assert.equal((await GT.saves.list()).length, 1);
});

test('saves from two devices are joined and the newer one wins', async () => {
  clean(); const db = fakeDb(), S = start('Phone', 6); await GT.saves.put(); await connect(db); await sleep(30); assert.equal(db.path, 'data/users/me'); assert.ok(db.docs.has(S.id)); const phone = new Map(drawer.data);
  // The computer has nothing, and gets it all from the database.
  drawer.data.clear(); let heard = 0; const off = GT.on('saves', () => heard++); await connect(db); assert.deepEqual((await GT.saves.list()).map(m => m.name), ['Phone']); assert.ok(heard); off();
  // It plays on, and the older copy on the phone does not overwrite that.
  await GT.saves.load(S.id); GT.S.money = 999; GT.S.played += 5; await sleep(3); await GT.saves.put(); await sleep(30); const newest = db.docs.get(S.id).saved; drawer.data = phone; await connect(db); await sleep(30);
  assert.equal(db.docs.get(S.id).saved, newest); assert.equal((await GT.saves.get(S.id)).money, 999); assert.ok(db.most <= 1);
});

test('a save deleted on one device does not come back from another', async () => {
  clean(); const db = fakeDb(), S = start('Doomed', 7); await GT.saves.put(); await connect(db); await sleep(20); const other = new Map(drawer.data); await GT.saves.drop(S.id); await sleep(30); assert.ok(db.docs.get(S.id).gone);
  drawer.data = other; start('Another', 8); await connect(db); await sleep(30); assert.ok(!(await GT.saves.list()).some(m => m.id === S.id)); assert.ok(db.docs.get(S.id).gone);
});

test('a cached or missing answer is not taken for an empty database', async () => {
  clean(); const S = start('Careful', 9), id = S.id; const db = fakeDb(); await GT.saves.put(); await connect(db); await sleep(20); const far = Object.assign({}, db.docs.get(id), { saved: Date.now() + 9e6 }); const T = GT.unpack(far.body); T.saved = far.saved; T.money = 77; far.body = JSON.stringify(GT.pack(T)); db.docs.set(id, far); db.sets.length = 0;
  db.cached = 'empty'; await connect(db); GT.S.played++; await sleep(20); assert.equal(db.sets.length, 0, 'nothing is written on the strength of a cached answer'); db.cached = false; await sleep(60); assert.equal(db.docs.get(id).saved, far.saved); assert.equal((await GT.saves.get(id)).money, 77); // by its first number: an autosave in the meantime rightly makes ours a new club
});

test('the same club played on two devices at once ends up as two clubs', async () => {
  clean(); const db = fakeDb(), S = start('Twin', 10), id = S.id; await GT.saves.put(); await connect(db); await sleep(20); const T = GT.unpack(db.docs.get(id).body); await sleep(3); T.saved = Date.now(); T.money = 5; db.docs.set(id, { id, saved: T.saved, meta: Object.assign({}, db.docs.get(id).meta, { saved: T.saved }), body: JSON.stringify(GT.pack(T)) });
  await sleep(3); GT.S.money = 6; GT.S.played += 9; await GT.saves.put(); await sleep(60); const L = await GT.saves.list(); assert.equal(L.length, 2); assert.deepEqual(L.map(m => m.name).sort(), ['Twin', 'Twin II']); assert.equal((await GT.saves.get(id)).money, 5); assert.equal(GT.S.money, 6); assert.notEqual(GT.S.id, id);
});

test('a database that fails is tried again, and writes are spaced out', async () => {
  clean(); const db = fakeDb(), S = start('Stubborn', 12); await GT.saves.put(); db.fail = Object.assign(new Error('busy'), { code: 'unavailable' }); await connect(db); await sleep(15); assert.equal(db.docs.size, 0); db.fail = null; await sleep(80); assert.ok(db.docs.has(S.id));
  GT.saves.GAP = 60000; db.sets.length = 0; for (let k = 0; k < 5; k++) { GT.S.played++; await GT.saves.put(); } await sleep(30); assert.ok(db.sets.length <= 1); GT.S.played++; await GT.saves.put({ now: true }); await sleep(30); assert.equal(db.docs.get(S.id).saved, GT.S.saved); assert.equal(db.most, 1);
});

test('a very large game is squeezed to fit one document', async () => {
  clean(); const db = fakeDb(), S = start('Huge', 13); S.ledger = Array.from({ length: 4000 }, (_, i) => ({ day: i, net: i * 7, line: 'A day much like any other, with sandwiches and rain ' + i })); await GT.saves.put(); assert.ok(JSON.stringify(GT.pack(S)).length > 262144); await connect(db); await sleep(300); assert.ok(db.docs.get(S.id).z);
  drawer.data.clear(); await connect(db); assert.equal((await GT.saves.get(S.id)).ledger[3999].net, 27993);
});

test('your own golfer, the pros and the shop survive the trip, and older saves get sensible ones', () => {
  start('Lessons', 21); const S = GT.S, W = GT.W; S.me.ab = { power: 3.25, accuracy: 0, short: 10, putt: 4 }; S.me.rounds = Array.from({ length: 20 }, (_, i) => ({ day: i, name: 'Round ' + i, n: 9, to: 12 - i, d: 20.5 - i })); S.me.lessonDay = 14;
  const pro = { id: 4, kind: 'pro', name: 'Fairway Fay', skill: 0.82, wage: 90, best: 'short', trait: GT.PRO_TRAITS ? Object.keys(GT.PRO_TRAITS)[1] : 'patient', fame: 41.5, reach: 1.04, lessons: 12, earned: 840, wins: 2, plays: false, away: { key: 'coast', back: 19 }, look: { skin: 2 } };
  W.staff = [pro, { id: 5, kind: 'green', name: 'Moss', skill: 0.5, wage: 60, first: 'any' }]; W.shop = { auto: false, goods: ['balls', 'glove'], up: { balls: 1.4 }, sold: { balls: { n: 6, take: 54 } }, last: 3 };
  const known = GT.GOODS; GT.GOODS = [{ key: 'balls' }, { key: 'glove' }]; const T = GT.unpack(JSON.stringify(GT.pack(S))), V = T.sites[0];
  assert.deepEqual(T.me.ab, S.me.ab); assert.deepEqual(T.me.rounds, S.me.rounds); assert.equal(T.me.lessonDay, 14); assert.deepEqual(V.staff, W.staff); assert.deepEqual(V.shop, W.shop);
  // Nonsense is put right, goods that no longer exist are dropped, and nothing of the kind is needed in the first place.
  const o = GT.pack(S); o.me.ab = { power: 400, accuracy: 'x', short: -3 }; o.me.rounds = [null, 7, ...Array.from({ length: 50 }, (_, i) => ({ day: i }))]; o.sites[0].shop.goods.push('anvil', 'balls', 9); o.sites[0].staff[0].away = 'gone'; o.sites[0].staff[0].skill = 7; o.sites[0].staff[0].trait = 'constructor';
  const B = GT.unpack(o); assert.deepEqual(B.me.ab, { power: 10, accuracy: 1, short: 0, putt: 1 }); assert.equal(B.me.rounds.length, 20); assert.equal(B.me.rounds[0].day, 0); assert.deepEqual(B.sites[0].shop.goods, ['balls', 'glove']); assert.equal(B.sites[0].staff[0].away, null); assert.equal(B.sites[0].staff[0].skill, 1); if (GT.PRO_TRAITS) assert.ok(Object.keys(GT.PRO_TRAITS).includes(B.sites[0].staff[0].trait));
  const auto = GT.autoStock; GT.autoStock = null; const old = GT.pack(S); delete old.me.ab; delete old.me.rounds; delete old.me.lessonDay; delete old.sites[0].shop; const C = GT.unpack(old); GT.autoStock = auto; if (known) GT.GOODS = known; else delete GT.GOODS;
  assert.deepEqual(C.me.ab, { power: 1, accuracy: 1, short: 1, putt: 1 }); assert.deepEqual(C.me.rounds, []); assert.deepEqual(C.sites[0].shop, { auto: true, goods: [], up: {}, sold: {}, last: null });
});

test('a shared course brings neither the staff nor what was on the shelves', () => {
  start('Shared', 22); GT.W.staff = [{ id: 4, kind: 'pro', name: 'Secret Sam' }]; GT.W.shop = { auto: false, goods: ['balls'], up: { balls: 3 }, sold: { balls: { n: 5, take: 9 } }, last: 1 }; const auto = GT.autoStock; GT.autoStock = null;
  const code = GT.shareCode(), W = GT.readCode(code); GT.autoStock = auto; assert.deepEqual(W.staff, []); assert.deepEqual(W.members, []); assert.deepEqual(W.shop.goods, []); assert.deepEqual(W.shop.up, {}); GT.W.staff = []; GT.W.shop = undefined; assert.equal(GT.shareCode(), code, 'they are not in the code at all');
});

test('prices, greenkeeping and the look of the club are kept, and put right when they are nonsense', () => {
  start('Weekend', 23); const S = GT.S, W = GT.W, h = GT.addHole(GT.planHole(W, { tee: { x: W.gate.x - 6, y: 84 }, pin: { x: W.gate.x - 20, y: 78 } })).hole; assert.ok(h); Object.assign(W, { fee: 8, feeEnd: 11, offCut: 0.25, lesson: 1.3, cut: 2, tined: 12, healed: 14.25, sick: [{ hole: h.id, v: 0.4 }] }); h.setup = 15;
  W.staff = [{ id: 9, kind: 'green', name: 'Moss', first: 'sand' }]; S.club = { a: '#123abc', b: '#ffffff', badge: 5 }; const spot = GT.BUILDS.trolley && [...Array(9000).keys()].map(i => [i % N, Math.floor(i / N)]).find(([x, y]) => GT.build('trolley', x, y, 0).ok);
  const T = GT.unpack(JSON.stringify(GT.pack(S))), V = T.sites[0]; for (const k of ['fee', 'feeEnd', 'offCut', 'lesson', 'cut', 'tined', 'healed', 'sick', 'staff']) assert.deepEqual(V[k], W[k], k); assert.equal(V.holes[0].setup, 15); assert.deepEqual(T.club, S.club); if (spot) assert.ok(V.builds.some(b => b.type === 'trolley'));
  const o = GT.pack(S); S.club = undefined; Object.assign(o.sites[0], { feeEnd: 'lots', offCut: 4, lesson: -1, cut: 9, tined: null, healed: {}, sick: [{ hole: 999, v: 1 }, 4, { hole: h.id, v: 30 }] }); o.sites[0].holes[0].setup = 'today'; o.sites[0].staff[0].first = 'tea'; o.club = { a: 'url(evil)', b: '#fff', badge: 70 };
  const B = GT.unpack(o), X = B.sites[0]; assert.equal(X.feeEnd, undefined); assert.equal(X.offCut, 0.6); assert.equal(X.lesson, 0.5); assert.equal(X.cut, 2); assert.equal(X.tined, undefined); assert.equal(X.healed, undefined); assert.deepEqual(X.sick, [{ hole: h.id, v: 1 }]); assert.equal(X.holes[0].setup, undefined); assert.equal(X.staff[0].first, 'any'); assert.deepEqual(B.club, { a: '#0f7c78', b: '#ffd23f', badge: 7 });
});

test('a shared course carries the club colours, the trolleys and the holes, but no prices or people', () => {
  const W = fullSite('links'); GT.S.club = { a: '#00a1ff', b: '#0b0c0d', badge: 6 }; Object.assign(W, { fee: 44, feeEnd: 60, offCut: 0.5, lesson: 2, tined: 5, sick: [{ hole: W.holes[0].id, v: 1 }] }); W.staff = [{ id: 1, kind: 'green', name: 'Moss' }];
  if (GT.BUILDS.trolley) { const b = W.builds.find(q => q.type === 'snack'); if (b) b.type = 'trolley'; } const V = GT.readCode(GT.shareCode(W)); GT.S.club = undefined;
  assert.deepEqual(V.club, { a: '#00a1ff', b: '#0b0c0d', badge: 6 }); assert.equal(V.holes.length, 18); assert.deepEqual(V.holes.map(h => h.name), W.holes.map(h => h.name)); if (GT.BUILDS.trolley) assert.equal(V.builds.filter(b => b.type === 'trolley').length, W.builds.filter(b => b.type === 'trolley').length);
  assert.equal(V.fee, 7); assert.equal(V.feeEnd, undefined); assert.equal(V.offCut, 0); assert.equal(V.lesson, 1); assert.equal(V.tined, undefined); assert.deepEqual(V.sick, []); assert.deepEqual(V.staff, []); assert.deepEqual(V.members, []); assert.ok(!('club' in JSON.parse(JSON.stringify(V))), 'the look belongs to the club, not to the course');
});
