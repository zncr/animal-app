/* Saving. Squeezes a game into a small plain object and back (GT.pack, GT.unpack), keeps up to eight saves in the browser
 * and, when the page runs as an artifact, in the player's own corner of its database too (GT.saves), remembers the settings
 * (GT.settings), and turns one course into a text code that can be sent to a friend (GT.shareCode, GT.readCode). */
(function () {
  'use strict';
  const GT = globalThis.GT, N = GT.N, V = N + 1, { SURF, OBJ, PLOTS, BLOCKS } = GT;
  const VERSION = 1, MAX = 8, MINUTE = 60000;
  const page = typeof document !== 'undefined' ? document : null;
  const later = (fn, ms) => { const t = setTimeout(fn, ms || 0); if (t && t.unref) t.unref(); return t; };       // unref: a test run may end while one is waiting
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, or, lo, hi) => GT.clamp(typeof v === 'number' && isFinite(v) ? v : or, lo === undefined ? -1e15 : lo, hi === undefined ? 1e15 : hi);
  const whole = (v, or, lo, hi) => Math.round(num(v, or, lo, hi));
  const BROKEN = 'That save is damaged and cannot be opened. Your other saves are fine.';

  /* ---------- squeezing ---------- */
  // An arithmetic coder: it guesses every bit from what came before and stores only the surprises, which suits land very well.
  // The same code writes and reads. Without bytes it writes, and io.bit(c, b) hands b back; with bytes it reads, and b is ignored.
  function coder(bytes) {
    const P = new Uint16Array(1 << 17).fill(32768), seen = new Uint8Array(1 << 17), out = [], read = !!bytes;
    let lo = 0, hi = 0xffffffff, x = 0, pos = 0, used = 0;
    const next = () => pos < bytes.length ? bytes[pos++] : 0;
    if (read) for (let i = 0; i < 4; i++) x = (x << 8 | next()) >>> 0;
    const bit = (c, b) => {
      const p = P[c], mid = lo + Math.floor((hi - lo) * p / 65536), n = seen[c];
      if (read) b = x <= mid ? 1 : 0;
      if (b) { hi = mid; P[c] = Math.min(65400, p + (65536 - p) / (n + 1.6)); } else { lo = mid + 1; P[c] = Math.max(130, p - p / (n + 1.6)); }
      if (n < 30) seen[c]++;
      while (((lo ^ hi) & 0xff000000) === 0) {
        if (read) x = (x << 8 | next()) >>> 0; else out.push(hi >>> 24);
        lo = lo << 8 >>> 0; hi = (hi << 8 | 255) >>> 0;
      }
      return b;
    };
    return {
      read, bit,
      room: n => { used += n; return used - n; },                                              // a fresh set of n guesses
      num: (c, v, bits) => { let k = 1; for (let i = bits - 1; i >= 0; i--) k = k * 2 + bit(c + k, v >> i & 1); return k - (1 << bits); },   // needs 1 << bits guesses
      small: (c, v) => { let k = 0; while (k < 14 && bit(c + k, v > k ? 1 : 0)) k++; if (k < 14) return k; let r = 0; for (let i = 7; i >= 0; i--) r = r * 2 + bit(c + 14 + i, (v - 14) >> i & 1); return r + 14; },   // 22 guesses
      done: () => { for (let i = 0; i < 4; i++) { out.push(lo >>> 24); lo = lo << 8 >>> 0; } return Uint8Array.from(out); },
    };
  }

  // The land of one site: heights, surfaces, things that grow, turf health and plots. Writes from L, or fills L in.
  function codeLand(io, L) {
    const cH = io.room(22 * 6), cS = io.room(16 * 144), cO = io.room(16 * 16 * 4), cG = io.room(22 * 3 + 2), cP = io.room(2);
    const top = 192, H = L.h, flip = d => d < 0 ? -d * 2 - 1 : d * 2, back = z => z & 1 ? -(z + 1) / 2 : z / 2;
    let lively = 0;
    for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
      const k = y * V + x, a = x ? H[k - 1] : y ? H[k - V] : 1.4, b = y ? H[k - V] : a, c = x && y ? H[k - V - 1] : Math.min(a, b);
      const guess = Math.round((c >= Math.max(a, b) ? Math.min(a, b) : c <= Math.min(a, b) ? Math.max(a, b) : a + b - c) * 16);
      const d = io.small(cH + 22 * Math.min(5, lively), flip(GT.clamp(Math.round(H[k] * 16), 0, top) - guess));
      if (io.read) H[k] = GT.clamp(guess + back(d), 0, top) / 16;
      lively = Math.min(11, (lively + d + 1) >> 1);
    }
    for (let i = 0; i < N * N; i++) { const l = i % N ? L.s[i - 1] : 11, u = i >= N ? L.s[i - N] : 11, v = io.num(cS + 16 * (l * 12 + u), L.s[i], 4); if (io.read) L.s[i] = v > 10 ? 0 : v; }
    for (let i = 0; i < N * N; i++) { const l = i % N && L.o[i - 1] ? 1 : 0, u = i >= N && L.o[i - N] ? 2 : 0, v = io.num(cO + 16 * (Math.min(11, L.s[i]) * 4 + l + u), L.o[i], 4); if (io.read) L.o[i] = v >= GT.OBJECTS.length ? 0 : v; }
    let last = 230, calm = 1;                                                                                  // turf health means nothing where there is no turf
    for (let i = 0; i < N * N; i++) {
      if (!GT.SURFACES[L.s[i]]?.turf) { if (io.read) L.g[i] = 230; continue; }
      const d = io.small(cG + 22 * calm, Math.abs(L.g[i] - last)), minus = d ? io.bit(cG + 66 + calm % 2, L.g[i] < last ? 1 : 0) : 0;
      if (io.read) L.g[i] = GT.clamp(last + (minus ? -d : d), 0, 255);
      last = L.g[i]; calm = d === 0 ? 1 : d < 6 ? 2 : 0;
    }
    // Land by the block, as it was sold at first. A save says more exactly which pieces are owned; a shared code rounds up.
    for (let i = 0; i < BLOCKS * BLOCKS; i++) { const p = (i / BLOCKS | 0) * 2 * PLOTS + i % BLOCKS * 2, Q = [p, p + 1, p + PLOTS, p + PLOTS + 1], v = io.bit(cP, Q.some(q => L.own[q]) ? 1 : 0); if (io.read) for (const q of Q) L.own[q] = v; }
    return L;
  }
  const blank = () => ({ own: new Uint8Array(PLOTS * PLOTS), h: new Float32Array(V * V), s: new Uint8Array(N * N), o: new Uint8Array(N * N), g: new Uint8Array(N * N) });

  // A number that changes if any byte does, put in front so that damage is noticed.
  const sum = bytes => { let h = 2166136261; for (const b of bytes) h = Math.imul(h ^ b, 16777619); return h >>> 0; };
  const sealed = bytes => { const h = sum(bytes), out = new Uint8Array(bytes.length + 4); out.set([h >>> 24, h >>> 16 & 255, h >>> 8 & 255, h & 255]); out.set(bytes, 4); return out; };
  const opened = all => { const b = all.subarray(4), h = sum(b); return all.length > 8 && ((all[0] << 24 | all[1] << 16 | all[2] << 8 | all[3]) >>> 0) === h ? b : null; };
  const to64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096)); return btoa(s); };
  const from64 = text => { try { return Uint8Array.from(atob(text), c => c.charCodeAt(0)); } catch (e) { return new Uint8Array(0); } };

  // Long text, for saves that would otherwise be too big for one document of the database.
  function codeText(io, bytes, length) {
    const c = io.room(65536), out = io.read ? new Uint8Array(length) : bytes; let a = 0, b = 0;
    for (let i = 0; i < length; i++) { const at = (Math.imul(a * 256 + b, 40503) >>> 4 & 65535), v = out[i]; let k = 1; for (let j = 7; j >= 0; j--) k = k * 2 + io.bit(c + ((at + k * 157) & 65535), v >> j & 1); out[i] = k - 256; a = b; b = out[i]; }
    return out;
  }
  const squeeze = text => { const bytes = new TextEncoder().encode(text), io = coder(); codeText(io, bytes, bytes.length); return bytes.length + ':' + to64(sealed(io.done())); };
  const unsqueeze = z => { const cut = z.indexOf(':'), n = +z.slice(0, cut), b = opened(from64(z.slice(cut + 1))); if (!b || !(n > 0 && n < 4e6)) throw new Error(BROKEN); return new TextDecoder().decode(codeText(coder(b), null, n)); };

  /* ---------- one game to a plain object ---------- */
  // Left out because they can be worked out again, or belong to the moment.
  const LAND = new Set(['h', 's', 'o', 'g', 'own', 'b', 'wet', 'rev', 'demandCache']), HOLE = new Set(['line', 'len', 'par', 'wrong', 'stale', 'rate']);
  // A copy with nothing in it but plain data. Anything that points back at itself is dropped.
  function plain(v, skip, path) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isInteger(v) ? v : isFinite(v) ? Math.round(v * 1e4) / 1e4 : 0;
    if (typeof v !== 'object') return undefined;
    path = path || []; if (path.length > 14 || path.includes(v)) return undefined; path.push(v); let out;
    if (Array.isArray(v) || ArrayBuffer.isView(v) || v instanceof Set) out = Array.from(v, x => { const p = plain(x, null, path); return p === undefined ? null : p; });
    else { out = {}; for (const k of Object.keys(v)) { if (k[0] === '_' || (skip && skip.has(k))) continue; const p = plain(v[k], null, path); if (p !== undefined) out[k] = p; } }
    path.pop(); return out;
  }
  const kept = new WeakMap();                                          // the land of courses you are not at does not change, so it is squeezed once
  function packLand(W) {
    const old = kept.get(W); if (old && W !== GT.W && old.rev === W.rev) return old.text;
    const io = coder(); codeLand(io, W); const text = to64(sealed(io.done())); if (W !== GT.W) kept.set(W, { rev: W.rev, text }); else kept.delete(W); return text;
  }
  function packSite(W) {
    const o = plain(W, LAND); o.land = packLand(W);
    o.pieces = Array.from(W.own, v => v ? 1 : 0).join('');
    o.spans = 1;                                                       // its bridges all reach the bank
    o.holes = W.holes.map(h => { const q = plain(h, HOLE); if (h.rate && !h.stale) q.rate = plain(h.rate); return q; });     // marks are kept: judging 18 holes again takes a moment
    return o;
  }
  GT.pack = function (S) { S = S || GT.S; const o = plain(S, new Set(['sites', 'demo'])); o.v = VERSION; o.sites = S.sites.map(packSite); return o; };

  /* ---------- and back, whatever its age ---------- */
  const hex = (v, or) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or;
  const list = v => Array.isArray(v) ? v.filter(x => x !== null && x !== undefined) : [];
  const spot = p => isObj(p) ? { x: num(p.x, N / 2, 0, N - 0.01), y: num(p.y, N / 2, 0, N - 0.01) } : null;
  const ME = { name: 'Sam', skin: 1, hair: 1, style: 0, shirt: '#ff5a5f', legs: '#f4f1e8', hat: 1, hatCol: '#ffd23f', pattern: 0, clubs: 0 };
  function goodMe(m) {
    m = isObj(m) ? m : {};
    return Object.assign({}, m, { name: GT.cleanName(m.name, 20) || ME.name, skin: whole(m.skin, 1, 0, 5), hair: whole(m.hair, 1, 0, 6), style: whole(m.style, 0, 0, 5), shirt: hex(m.shirt, ME.shirt), legs: hex(m.legs, ME.legs),
      hat: whole(m.hat, 1, 0, 4), hatCol: hex(m.hatCol, ME.hatCol), pattern: whole(m.pattern, 0, 0, 3), clubs: whole(m.clubs, 0, 0, 3),
      ab: Object.fromEntries(['power', 'accuracy', 'short', 'putt'].map(k => [k, num(isObj(m.ab) ? m.ab[k] : 1, 1, 0, 10)])), lessonDay: whole(m.lessonDay, -1, -1),
      loose: list(m.loose).filter(c => isObj(c) && c.par > 0 && c.n > 0).slice(0, 2),
      rounds: list(m.rounds).filter(isObj).slice(0, 20).map(r => Object.assign({}, r, { day: whole(r.day, 0, 0), name: String(r.name || ''), n: whole(r.n, 1, 1), to: num(r.to, 0), d: num(r.d, 0) })) });
  }
  const maybe = (v, lo, hi) => typeof v === 'number' && isFinite(v) ? num(v, 0, lo, hi) : undefined;                                        // a number, or nothing at all
  const goodClub = c => { c = isObj(c) ? c : {}; return { a: hex(c.a, '#0f7c78'), b: hex(c.b, '#ffd23f'), badge: whole(c.badge, 0, 0, 7) }; };
  const known = (o, k) => !o || Object.prototype.hasOwnProperty.call(o, k) ? k : Object.keys(o)[0];
  // Golf pros carry more about them than the rest of the staff.
  function goodStaff(s) {
    if (s.kind !== 'pro' && GT.goodTraits) s = GT.goodTraits(s); if (s.kind !== 'pro') return s.kind === 'green' || s.first !== undefined ? Object.assign({}, s, { first: ['any', 'green', 'fairway', 'sand'].includes(s.first) ? s.first : 'any' }, s.kind === 'green' && GT.goodKeeper ? GT.goodKeeper(s) : {}) : s; const a = s.away;
    return Object.assign({}, s, { best: ['drive', 'short', 'putt'].includes(s.best) ? s.best : 'drive', trait: known(GT.PRO_TRAITS, s.trait), fame: num(s.fame, 10, 0, 100), skill: num(s.skill, 0.6, 0, 1), reach: num(s.reach, 1, 0.5, 1.6), lessons: whole(s.lessons, 0, 0), earned: num(s.earned, 0, 0), wins: whole(s.wins, 0, 0),
      plays: s.plays !== false, away: isObj(a) && typeof a.key === 'string' ? Object.assign({}, a, { back: whole(a.back, 0, 0) }) : null });
  }
  // What the pro shop sells. Goods the game no longer knows are dropped.
  function goodShop(q) {
    q = isObj(q) ? q : {}; const sold = k => typeof k === 'string' && (!GT.GOODS || !Array.isArray(GT.GOODS) || GT.GOODS.some(g => g.key === k)), pairs = (o, fn) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(e => sold(e[0])).map(([k, v]) => [k, fn(v)]));
    return Object.assign({}, q, { auto: q.auto !== false, goods: [...new Set(list(q.goods).filter(sold))], up: pairs(q.up, v => num(v, 1, 0.1, 10)), sold: pairs(q.sold, v => Object.assign({}, isObj(v) ? v : {}, { n: num(v && v.n, 0, 0), take: num(v && v.take, 0) })), last: q.last === undefined ? null : q.last });
  }
  function goodHole(h, W) {
    const tee = spot(h.tee), pin = spot(h.pin); if (!tee || !pin) return null; const p = isObj(h.play) ? h.play : {};
    return Object.assign({}, h, { id: whole(h.id, 0, 0) || W.nextId++, name: GT.cleanName(h.name, 32) || 'The Next One', tee, pin, bends: list(h.bends).map(spot).filter(Boolean).slice(0, 6), open: h.open !== false, made: whole(h.made, 0, 0), setup: maybe(h.setup, -1, 1e6), tees: GT.goodTees ? GT.goodTees(h.tees) : undefined, risk: whole(h.risk, 0, 0, 2), slope: h.slope === undefined ? undefined : whole(h.slope, 1, 0, 3), ob: h.ob === true,
      play: { n: num(p.n, 0, 0), strokes: num(p.strokes, 0, 0), aces: num(p.aces, 0, 0), best: num(p.best, 0, 0), bestBy: String(p.bestBy || ''), water: num(p.water, 0, 0) }, rate: null, said: GT.goodSaid ? GT.goodSaid(h.said) : undefined, waits: GT.goodWaits ? GT.goodWaits(h.waits) : null, balls: GT.goodBalls ? GT.goodBalls(h.balls) : null });
  }
  // Buildings that exist, stand on the map and do not overlap. Keeps the floor in step with them.
  function placeBuilds(W, builds) {
    const taken = new Uint8Array(N * N); W.builds = [];
    for (const q of builds) {
      if (!isObj(q) || !Object.prototype.hasOwnProperty.call(GT.BUILDS, q.type)) continue; const T = GT.BUILDS[q.type];
      const b = Object.assign({}, q, { id: whole(q.id, 0, 0) || W.nextId++, x: whole(q.x, -1), y: whole(q.y, -1), rot: whole(q.rot, 0, 0, 3), lvl: whole(q.lvl, 0, 0, T.cost.length - 1), cash: num(q.cash, 0), day: num(q.day, 0), used: GT.goodUse ? GT.goodUse(q.used) : null }); if (GT.goodVilla && !GT.goodVilla(b)) continue; if (b.line !== undefined) { b.line = GT.goodLine ? GT.goodLine(b.line) : undefined; if (!b.line) delete b.line; }
      const [w, d] = GT.footprint(b); if (b.x < 0 || b.y < 0 || b.x + w > N || b.y + d > N || (T.only && W.builds.some(o => o.type === b.type))) continue;
      const on = []; for (let y = b.y; y < b.y + d; y++) for (let x = b.x; x < b.x + w; x++) on.push(y * N + x); if (on.some(i => taken[i])) continue;
      for (const i of on) { taken[i] = 1; W.s[i] = SURF.FLOOR; W.o[i] = 0; } W.builds.push(b);
    }
    for (let i = 0; i < N * N; i++) if (W.s[i] === SURF.FLOOR && !taken[i]) W.s[i] = GT.BIOMES[W.biome].native;
    GT.reindex(W); if (W.builds.some(b => b.type === 'club')) return;
    const x = GT.clamp(Math.floor(W.gate.x) - 2, 0, N - 5), y = W.gate.y - 8; W.builds = W.builds.filter(b => { const [w, d] = GT.footprint(b); return b.x >= x + 5 || b.x + w <= x || b.y >= y + 4 || b.y + d <= y; });
    GT.reindex(W); GT.addBuild(W, 'club', x, y, 0).free = true;
  }
  const topId = L => list(L).reduce((a, b) => Math.max(a, whole(b.id, 0, 0)), 0);
  // Everything a site needs, with sensible values for whatever is missing. land: its arrays, already read.
  function goodSite(o, land) {
    const biome = Object.prototype.hasOwnProperty.call(GT.BIOMES, o.biome) ? o.biome : 'park', own = land.own.some(v => v) ? land.own : land.own.fill(1);
    const W = Object.assign({}, o, land, { own, biome, id: String(o.id || GT.uid()), name: GT.cleanName(o.name, 28) || GT.BIOMES[biome].name, seed: whole(o.seed, 1, 0), made: whole(o.made, 0, 0),
      sheet: GT.goodSheet ? GT.goodSheet(o.sheet) : o.sheet, soc: GT.goodSociety ? GT.goodSociety(o.soc) : null, rivals: GT.goodRivals ? GT.goodRivals(o.rivals) : o.rivals, near: GT.goodNear ? GT.goodNear(o.near) : undefined, famous: GT.goodFamous ? GT.goodFamous(o.famous) : undefined, plans: GT.goodPlans ? GT.goodPlans(o.plans) : [], lodge: GT.goodLodge ? GT.goodLodge(o.lodge) : null, pals: GT.goodRegulars ? GT.goodRegulars(o.pals) : null, staff: list(o.staff).filter(isObj).map(goodStaff), shop: goodShop(o.shop), members: list(o.members), rep: num(o.rep, 20, 0, 100), stars: whole(o.stars, 1, 1, 5), fee: num(o.fee, 7, 0, 1e5), feeEnd: maybe(o.feeEnd, 0, 1e5), offCut: num(o.offCut, 0, 0, 0.6), lesson: num(o.lesson, 1, 0.5, 2), cut: whole(o.cut, 1, 0, 2), perks: GT.goodPerks ? GT.goodPerks(o.perks) : undefined, house: GT.goodHouse ? GT.goodHouse(o.house) : undefined, daily: GT.goodDaily ? GT.goodDaily(o.daily) : undefined, tally: GT.goodTally ? GT.goodTally(o.tally) : undefined, county: GT.goodCounty ? GT.goodCounty(o.county) : undefined, summer: GT.goodSummer ? GT.goodSummer(o.summer) : undefined, turf: GT.goodTurf ? GT.goodTurf(o.turf) : undefined, tined: maybe(o.tined, -1e6, 1e6), healed: maybe(o.healed, -1e6, 1e6), food: num(o.food, 1, 0, 10), dues: num(o.dues, 600, 0, 1e7), ads: whole(o.ads, 0, 0, 20),
      stats: Object.assign({ visitors: 0, rounds: 0, days: 0 }, isObj(o.stats) ? o.stats : {}), log: list(o.log), nextId: whole(o.nextId, 1, 1) });
    if (typeof W.stats.happy !== 'number') W.stats.happy = Math.round(W.stats.visitors * 0.55); // from before they were counted
    delete W.land; const g = spot(o.gate); W.gate = g ? { x: g.x, y: typeof o.gate.y === 'number' ? GT.clamp(Math.floor(g.y), 12, N - 1) : N - 1 } : { x: 40, y: N - 1 };
    W.nextId = Math.max(W.nextId, topId(o.builds) + 1, topId(o.holes) + 1);
    W.holes = []; placeBuilds(W, list(o.builds)); if (o.mend) { try { GT.mendBridges(W); } catch (e) { /* they can be put right by hand */ } } delete W.mend; delete W.spans; W.gap = whole(o.gap, 0, 0, 3); if (GT.goodRanks) W.ranks = GT.goodRanks(o.ranks); if (GT.goodFete) { W.fete = GT.goodFete(o.fete); W.pupils = GT.goodPupils(o.pupils); } if (GT.goodWorld) W.world = GT.goodWorld(o.world);
    if (typeof o.pieces === 'string' && /^[01]{144}$/.test(o.pieces) && o.pieces.includes('1')) W.own = Uint8Array.from(o.pieces, c => +c); delete W.pieces;
    if (o.lots !== 2 || !Array.isArray(W.lot) || W.lot.length !== PLOTS * PLOTS || !W.lot.every(v => Number.isInteger(v) && v >= 0 && v <= PLOTS * PLOTS)) GT.drawLots(W);
    for (const h of list(o.holes).filter(isObj).slice(0, GT.MAX_HOLES)) {
      const q = goodHole(h, W); if (!q) continue; GT.freshen(W, q);
      const r = h.rate; if (isObj(r) && Array.isArray(r.avg) && Array.isArray(r.notes) && ['tough', 'beauty', 'interest', 'fun'].every(k => typeof r[k] === 'number')) { q.rate = r; q.stale = false; }
      W.holes.push(q);
    }
    W.sick = list(o.sick).filter(isObj).map(q => Object.assign({}, q, { hole: isObj(q.hole) ? q.hole.id : q.hole })).filter(q => W.holes.some(h => h.id === q.hole)).map(q => Object.assign(q, { v: num(q.v, 0, 0, 1) }));
    if (!isObj(o.shop) && GT.autoStock) { try { GT.autoStock(W); } catch (e) { /* the shopkeeper can fill the shelves later */ } }          // saves from before there were shelves to fill
    return W;
  }
  // Turn a packed game back into a live one. Throws an Error with a kind message if it is broken; the game in progress is not touched.
  GT.unpack = function (o) {
    if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { throw new Error(BROKEN); } }
    if (!isObj(o) || !Array.isArray(o.sites) || !o.sites.length || !o.sites.every(isObj)) throw new Error(BROKEN);
    if (num(o.v, 1) > VERSION) throw new Error('That save was made by a newer version of the game. Reload the page and try again.');
    let S;
    try {
      const book = isObj(o.book) ? o.book : {};
      S = Object.assign(plain(o, new Set(['sites', 'demo'])), {
        v: VERSION, id: /^[\w-]{4,40}$/.test(o.id) ? o.id : GT.uid(), name: GT.cleanName(o.name, 28) || 'Bogey Park', mode: o.mode === 'sandbox' ? 'sandbox' : 'career', diff: whole(o.diff, 1, 0, GT.DIFFS.length - 1),
        made: num(o.made, 0, 0), saved: num(o.saved, 0, 0), played: num(o.played, 0, 0), day: whole(o.day, 0, 0), tod: num(o.tod, 7, GT.OPEN, GT.SHUT - 0.01), money: num(o.money, 0), loan: num(o.loan, 0, 0),
        me: goodMe(o.me), club: goodClub(o.club), sites: [], cur: whole(o.cur, 0, 0, o.sites.length - 1), chal: GT.goodChal ? GT.goodChal(o.chal) : undefined, ...(o.old && GT.goodOld ? { old: GT.goodOld(o.old) } : {}), ...(o.kids && GT.goodKids ? { kids: GT.goodKids(o.kids) } : {}), flags: isObj(o.flags) ? plain(o.flags) : {},
        book: Object.assign({}, plain(book), { holes: isObj(book.holes) ? plain(book.holes) : {}, aces: list(book.aces), rounds: list(book.rounds), wins: list(book.wins), champs: list(book.champs), cups: GT.goodCups ? GT.goodCups(book.cups) : list(book.cups) }, book.duels && GT.goodDuels ? { duels: GT.goodDuels(book.duels) } : null),
        news: list(o.news).filter(n => isObj(n) && typeof n.text === 'string').slice(0, 60), ledger: list(o.ledger).filter(isObj), today: isObj(o.today) ? plain(o.today) : {},
      });
      for (const q of o.sites) {
        const bytes = typeof q.land === 'string' && opened(from64(q.land)); if (!bytes) throw new Error(BROKEN);
        S.sites.push(goodSite(Object.assign(plain(q), q.spans === 1 ? null : { mend: 1 }), codeLand(coder(bytes), blank())));
      }
    } catch (e) { throw e.message === BROKEN ? e : Object.assign(new Error(BROKEN), { cause: e }); }
    return S;
  };

  /* ---------- a course as a code to send to a friend ---------- */
  const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', PREFIX = 'FORE1-';
  // Eight bytes make eleven letters. The last few bytes make fewer.
  const lettersFor = n => [0, 2, 3, 5, 6, 7, 9, 10, 11][n];
  function toLetters(bytes) {
    let out = ''; for (let i = 0; i < bytes.length; i += 8) { const part = bytes.subarray(i, i + 8); let v = 0n, s = ''; for (const b of part) v = v * 256n + BigInt(b); for (let k = 0; k < lettersFor(part.length); k++) { s = DIGITS[Number(v % 62n)] + s; v /= 62n; } out += s; } return out;
  }
  function fromLetters(text) {
    const out = []; for (let i = 0; i < text.length; i += 11) { const part = text.slice(i, i + 11), n = [0, 2, 3, 5, 6, 7, 9, 10, 11].indexOf(part.length); if (n < 1) return new Uint8Array(0); let v = 0n; for (const c of part) v = v * 62n + BigInt(DIGITS.indexOf(c)); const b = []; for (let k = 0; k < n; k++) { b.unshift(Number(v & 255n)); v >>= 8n; } out.push(...b); } return Uint8Array.from(out);
  }
  // Codes name a building by its place in this list, so new kinds go at the end and old codes stay readable.
  const FIRST = ['club', 'snack', 'toilet', 'bench', 'shed', 'sprink', 'shop', 'putt', 'range', 'crazy', 'school', 'buggy', 'cafe', 'park', 'fount', 'statue', 'trolley'].concat(GT.MARKS || []);
  const TYPES = FIRST.concat(Object.keys(GT.BUILDS).filter(k => !FIRST.includes(k))), LANDS = Object.keys(GT.BIOMES);
  // One course in its smallest form. As with the land, the same code writes C or fills it in.
  function codeCourse(io, C) {
    const cT = io.room(32768), cL = io.room(256), cX = io.room(4096), n = (slot, v, bits) => io.num(cX + slot * 256, v, bits);
    const text = s => { const b = io.read ? [] : new TextEncoder().encode(s).subarray(0, 100), len = io.num(cL, b.length, 7); let was = 0; const out = []; for (let i = 0; i < len; i++) { was = io.num(cT + (was & 127) * 256, b[i], 8); out.push(was); } return io.read ? new TextDecoder().decode(Uint8Array.from(out)) : s; };
    const big = v => { const a = n(0, v >> 16 & 255, 8), b = n(0, v >> 8 & 255, 8), c = n(0, v & 255, 8); return a * 65536 + b * 256 + c; };
    const place = p => { const x = n(1, Math.floor(p.x), 7), y = n(2, Math.floor(p.y), 7); return { x: x + 0.5, y: y + 0.5 }; };
    const fine = p => { const x = n(3, Math.round(p.x * 2), 8), y = n(4, Math.round(p.y * 2), 8); return { x: x / 2, y: y / 2 }; };
    const each = (slot, L, bits, fn) => { const k = n(slot, L.length, bits); for (let i = 0; i < k; i++) L[i] = fn(L[i] || {}); return L; };
    // The kind of land. Four more than that means the colours of the club follow at the very end; codes from before had none.
    const kind = n(5, LANDS.indexOf(C.biome) + (C.club ? 4 : 0), 3), tint = v => '#' + big(parseInt((v || '#0').slice(1), 16)).toString(16).padStart(6, '0'); C.biome = LANDS[kind & 3]; C.seed = big(C.seed || 0); C.name = text(C.name); C.gate = n(6, C.gate, 7);
    each(7, C.holes, 5, h => ({ name: text(h.name), tee: place(h.tee || {}), pin: place(h.pin || {}), open: !!n(8, h.open ? 1 : 0, 1), bends: each(9, h.bends || [], 3, fine) }));
    each(10, C.builds, 8, b => ({ type: TYPES[n(11, TYPES.indexOf(b.type), 5)], x: n(12, b.x, 7), y: n(13, b.y, 7), rot: n(14, b.rot, 2), lvl: n(15, b.lvl || 0, 2) }));
    codeLand(io, C); if (kind > 3) { const c = C.club || {}; C.club = { a: tint(c.a), b: tint(c.b), badge: n(15, c.badge || 0, 3) }; } return C;
  }
  GT.shareCode = function (W) {
    W = W || GT.W; const io = coder();
    codeCourse(io, { biome: W.biome, seed: W.seed & 0xffffff, name: W.name, gate: Math.floor(W.gate.x), own: W.own, h: W.h, s: W.s, o: W.o, g: W.g, club: goodClub(GT.clubLook ? GT.clubLook() : null),
      holes: W.holes.map(h => ({ name: h.name, tee: h.tee, pin: h.pin, open: h.open, bends: h.bends.slice(0, 7) })), builds: W.builds.filter(b => b.type !== 'villa').slice(0, 255).map(b => ({ type: b.type, x: b.x, y: b.y, rot: b.rot, lvl: b.lvl })) });
    return PREFIX + toLetters(sealed(io.done()));
  };
  // Codes come from strangers, so nothing in one is believed: every value is checked, and anything unknown is dropped.
  GT.readCode = function (text) {
    const t = String(text === undefined || text === null ? '' : text).slice(0, 400000).replace(/[\s\u200b\u00ad]/g, ''), at = t.indexOf(PREFIX);
    if (!t) throw new Error('Paste a course code first.'); if (at < 0) throw new Error('That does not look like a course code. They start with FORE1.');
    const raw = (t.slice(at + PREFIX.length).match(/^[0-9A-Za-z]+/) || [''])[0]; if (raw.length > 60000) throw new Error('That code is far too long to be a golf course.');
    const bytes = opened(fromLetters(raw)); if (!bytes) throw new Error('Part of that code is missing or mistyped. Copy the whole of it and try again.');
    let C; try { C = codeCourse(coder(bytes), Object.assign(blank(), { holes: [], builds: [], name: '', gate: 0 })); } catch (e) { C = null; }
    if (!C || !C.biome) throw new Error('That code cannot be read. Ask for a fresh one.');
    const middle = p => ({ x: GT.clamp(p.x, 0.5, N - 0.5), y: GT.clamp(p.y, 0.5, N - 0.5) });
    const holes = C.holes.slice(0, GT.MAX_HOLES).map((h, i) => ({ id: i + 1, name: h.name, tee: middle(h.tee), pin: middle(h.pin), bends: h.bends, open: h.open }));
    const builds = C.builds.filter(b => b.type).map((b, i) => Object.assign(b, { id: i + 100 }));
    const hut = builds.find(b => b.type === 'club');           // the gate is always eight squares in front of the clubhouse
    const W = goodSite({ biome: C.biome, seed: C.seed, name: C.name, gate: { x: GT.clamp(C.gate, 3, N - 4), y: hut ? hut.y + 8 : N - 1 }, holes, builds, id: GT.uid(), made: GT.S ? GT.S.day : 0 }, { own: C.own, h: C.h, s: C.s, o: C.o, g: C.g });
    for (let i = 0; i < N * N; i++) if (W.s[i] === SURF.WATER && W.o[i] !== OBJ.REEDS) W.o[i] = 0;
    if (C.club) Object.defineProperty(W, 'club', { value: goodClub(C.club) });                                                                    // the look of the club it came from, for a new game to copy; not part of the course
    return W;
  };

  /* ---------- the drawer it all goes in ---------- */
  // Local storage may be missing, full or forbidden. Whatever will not fit is kept in memory for as long as the page is open.
  const mem = new Map();
  const box = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
  const disk = {
    get(k) { k = 'foresale.' + k; if (mem.has(k)) return mem.get(k); try { const b = box(); return b ? b.getItem(k) : null; } catch (e) { return null; } },
    set(k, v) { k = 'foresale.' + k; try { box().setItem(k, v); mem.delete(k); return true; } catch (e) { mem.set(k, v); return false; } },
    del(k) { k = 'foresale.' + k; mem.delete(k); try { box().removeItem(k); } catch (e) { /* nothing to remove */ } },
    keys(start) { const out = new Set([...mem.keys()]); try { const b = box(); for (let i = 0; i < b.length; i++) out.add(b.key(i)); } catch (e) { /* memory only */ } start = 'foresale.' + start; return [...out].filter(k => k.startsWith(start)).map(k => k.slice(9)); },
    json(k) { try { return JSON.parse(disk.get(k)); } catch (e) { return null; } },
  };

  /* ---------- settings ---------- */
  const calm = () => { try { return globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  GT.settings = Object.assign({ sound: true, volume: 0.7, motion: !calm(), autosave: true, swing: 'normal' }, isObj(disk.json('settings')) ? disk.json('settings') : {});
  const tidySettings = () => { const s = GT.settings; s.volume = num(s.volume, 0.7, 0, 1); if (typeof s.currency === 'string' && s.currency) GT.currency = s.currency = s.currency.slice(0, 3); else delete s.currency; };
  tidySettings();
  GT.saveSettings = () => { tidySettings(); return disk.set('settings', JSON.stringify(GT.settings)); };

  /* ---------- the list of saves ---------- */
  // foresale.meta.<id> is the line shown in the list, foresale.save.<id> the game, foresale.gone the ids that were deleted and when.
  const best = S => S.sites.reduce((a, w) => Math.max(a, w.stars), 1);
  const metaOf = S => ({ id: S.id, name: S.name, mode: S.mode, diff: S.diff, day: S.day, stars: best(S), money: Math.round(S.money), holes: S.sites.reduce((a, w) => a + w.holes.length, 0), biome: S.sites[S.cur].biome, saved: S.saved, ...(S.chal && !S.chal.over ? { chal: S.chal.key } : {}) });
  const getMeta = id => { const m = disk.json('meta.' + id); return isObj(m) && m.id === id && typeof m.saved === 'number' ? m : null; };
  const allMeta = () => disk.keys('meta.').map(k => getMeta(k.slice(5))).filter(Boolean).sort((a, b) => b.saved - a.saved);
  const gone = () => { const g = disk.json('gone'); return isObj(g) ? g : {}; };
  const bury = (id, when) => { const g = gone(); if (g[id]) return; g[id] = when; const old = Object.keys(g).sort((a, b) => g[b] - g[a]).slice(200); for (const k of old) delete g[k]; disk.set('gone', JSON.stringify(g)); };
  const keep = (meta, body) => { const a = disk.set('save.' + meta.id, body), b = disk.set('meta.' + meta.id, JSON.stringify(meta)); return a && b; };
  const forget = id => { disk.del('save.' + id); disk.del('meta.' + id); };
  const changed = () => GT.emit('saves');
  const SAID = {}; const sayOnce = (key, text) => { if (SAID[key]) return; SAID[key] = true; if (GT.S && !GT.S.demo) GT.tell(text, 'bad'); };

  let dirty = false, lastPlayed = -1, lastPut = 0;
  const live = () => GT.S && !GT.S.demo ? GT.S : null;
  const moved = S => dirty || S.played !== lastPlayed;                       // has anything happened since the last save?
  // The same club was played somewhere else in the meantime, or deleted there. This game goes on under a new number, so nothing is lost.
  function branch(S, text) {
    const last = GT.cleanName(S.name, 24); S.id = GT.uid(); S.saved = 0;
    if (text) { S.name = (/ [IV]+$/.test(last) ? last + 'I' : last + ' II').slice(0, 28); GT.tell(text.replace('*', last).replace('#', S.name), 'info'); }
  }

  // Gives {ok, why}; why is null when there was nothing to do.
  function store(now, room) {
    const S = live(); if (!S) return { ok: false, why: null };
    let was = getMeta(S.id), split = !!room;
    if (gone()[S.id]) { if (!moved(S)) return { ok: false, why: null }; branch(S, null); was = null; split = true; }
    else if (was && was.saved > S.saved) { if (!moved(S)) return { ok: true, why: null }; branch(S, '* was also played somewhere else. Both are kept: this one is now called #.'); was = null; split = true; }
    if (!was && !split && saves.full()) { const why = `You already have ${MAX} saves. Delete one to make room, or this club will not be kept.`; return { ok: false, why }; }
    let text; S.saved = Math.max(Date.now(), S.saved + 1); const meta = metaOf(S);
    try { text = JSON.stringify(GT.pack(S)); } catch (e) { return { ok: false, why: 'The game could not be saved this time. It will try again soon.' }; }
    dirty = false; lastPlayed = S.played; lastPut = Date.now();
    if (was && was.cloud) meta.cloud = was.cloud; const ok = keep(meta, text); changed(); cloud.want(S.id, now);
    if (!ok && !cloud.ready) { const why = box() ? 'This browser has run out of room for saves. Delete an old save, or this club will be lost when you close the page.' : 'This browser does not let the game save, so this club will be lost when you close the page.'; return { ok: false, why }; }
    return { ok: true, why: null };
  }

  const saves = GT.saves = {
    MAX,
    // Everything saved here, newest first. Saves from the player's other devices join when the database answers, with a 'saves' event.
    list: async () => allMeta(),
    full: () => allMeta().length >= MAX,
    where: () => cloud.ready ? 'both' : 'here',
    // Save the game in progress. If it cannot be kept, this throws an Error saying why in plain words. A demonstration course is never saved.
    async put(opt) { const r = store(opt && opt.now); if (!r.ok && r.why) throw new Error(r.why); return r; },
    // One save, ready to play but not started. null if there is no such save; an Error with a kind message if it is broken.
    async get(id) { const text = disk.get('save.' + id); return text ? GT.unpack(text) : null; },
    async load(id) {
      const S = await saves.get(id); if (!S) throw new Error('That save is no longer here.');
      if (GT.play && GT.play.on) GT.play.stop(); S.id = id; GT.S = S; dirty = false; lastPlayed = S.played; lastPut = Date.now(); GT.enter(S.cur); GT.emit('loaded', S); return S;
    },
    async drop(id) { bury(id, Date.now()); forget(id); changed(); cloud.want(id, true); },
  };

  /* ---------- saves that follow the player from phone to computer ---------- */
  // One document per save in data/users/<the player>. A deleted save leaves a small marker, so that it cannot come back from another device.
  const LIMIT = 200000, WAIT = 15000, refused = {};
  const cloud = {
    col: null, ready: false, busy: {}, last: {}, known: {}, due: new Set(), timer: null,
    want(id, now) { cloud.due.add(id); if (now) cloud.last[id] = 0; cloud.pump(); },
    // Write what is due: one write at a time for each save, and not more than about one a minute.
    pump() {
      if (!cloud.ready) return; let soon = Infinity;
      for (const id of [...cloud.due]) { if (cloud.busy[id]) continue; const wait = (cloud.last[id] || 0) + saves.GAP - Date.now(); if (wait > 0) { soon = Math.min(soon, wait); continue; } send(id); }
      if (soon < Infinity) { clearTimeout(cloud.timer); cloud.timer = later(cloud.pump, soon + 20); }
    },
  };
  saves.GAP = MINUTE; saves.RETRY = 30000; saves.WAIT = WAIT;
  const within = (promise, ms) => new Promise((yes, no) => { const t = later(() => no(new Error('no answer')), ms); promise.then(v => { clearTimeout(t); yes(v); }, e => { clearTimeout(t); no(e); }); });
  const sure = snap => !(snap.metadata && snap.metadata.fromCache);          // a cached answer is a guess, never proof that nothing is there
  const bodyOf = d => typeof d.z === 'string' ? unsqueeze(d.z) : typeof d.body === 'string' ? d.body : null;
  // Take in one document. The newer of the two wins, and a deleted save stays deleted.
  function take(id, d) {
    if (!isObj(d)) return false; if (isObj(d.note)) { const q = GT.notes && GT.notes[id]; return !!q && q.join(d.note); }
    if (typeof d.gone === 'number') { cloud.due.delete(id); const had = !!getMeta(id); bury(id, d.gone); forget(id); return had; }
    if (gone()[id]) { cloud.due.add(id); return false; }
    if (typeof d.saved !== 'number' || !isObj(d.meta)) return false;
    const here = getMeta(id); cloud.known[id] = Math.max(cloud.known[id] || 0, d.saved);
    if (here && here.saved > d.saved) { cloud.due.add(id); return false; } if (here && here.saved === d.saved) return false;
    let body; try { body = bodyOf(d); GT.unpack(body); } catch (e) { return false; }                   // never let a broken copy replace a good one
    const m = d.meta; keep({ id, name: GT.cleanName(m.name, 28), mode: m.mode === 'sandbox' ? 'sandbox' : 'career', diff: whole(m.diff, 1, 0, 2), day: whole(m.day, 0, 0), stars: whole(m.stars, 1, 1, 5), money: num(m.money, 0), holes: whole(m.holes, 0, 0),
      biome: String(m.biome), ...(GT.goodChal && GT.goodChal({ key: m.chal }) ? { chal: m.chal } : {}), saved: d.saved, cloud: d.saved }, body); return true;
  }
  async function send(id) {
    cloud.busy[id] = true; cloud.due.delete(id); cloud.last[id] = Date.now(); let ok = false;
    try {
      const ref = cloud.col.doc(id), when = gone()[id]; let meta = getMeta(id), text = disk.get('save.' + id);
      const snap = await within(ref.get(), saves.WAIT); if (!sure(snap)) throw new Error('cached'); const there = snap.exists ? snap.data() : null;
      if (when) { if (!there || !there.gone) await within(ref.set({ id, gone: when }), saves.WAIT * 4); ok = true; }
      else if (there && there.gone) { if (take(id, there)) changed(); ok = true; }
      else if (!meta || !text) ok = true;
      else if (there && typeof there.saved === 'number' && there.saved > meta.saved) { if (take(id, there)) changed(); ok = true; }
      else if (there && there.saved !== meta.saved && there.saved > (meta.cloud || cloud.known[id] || 0) && live() && GT.S.id === id && meta.cloud !== undefined) {
        // Both devices went on from the same save. Keep the other one under its own number and carry on here as a new club.
        forget(id); take(id, there); branch(GT.S, '* was also played on another device. Both are kept: this one is now called #.'); dirty = true; store(false, true); ok = true;
      } else if (there && there.saved === meta.saved) ok = true;
      else {
        meta = Object.assign({}, meta, { cloud: undefined }); delete meta.cloud; const doc = { id, saved: meta.saved, meta }; if (text.length > LIMIT) doc.z = squeeze(text); else doc.body = text;
        await within(ref.set(doc), saves.WAIT * 4); cloud.known[id] = meta.saved; const now = getMeta(id); if (now) { now.cloud = meta.saved; disk.set('meta.' + id, JSON.stringify(now)); } ok = true;
      }
      refused[id] = 0;
    } catch (e) {
      refused[id] = (refused[id] || 0) + 1; const hopeless = e && ['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted'].includes(e.code);
      if (!hopeless) cloud.due.add(id); if (e && e.code === 'quota_exceeded') sayOnce('quota', 'There is no room left online for this save. It is still kept in this browser.');
      cloud.last[id] = Date.now() - saves.GAP + saves.RETRY * Math.min(8, refused[id]);
    }
    cloud.busy[id] = false; cloud.pump(); return ok;
  }
  // Read everything the player has online and join it with what is here.
  let looking = false, looked = 0;
  async function look() {
    if (!cloud.col || looking) return; looking = true;
    try {
      const snap = await within(cloud.col.get(), saves.WAIT), there = new Set(); let news = false;
      for (const d of snap.docs) if (d.exists !== false) { there.add(d.id); try { if (take(d.id, d.data())) news = true; } catch (e) { /* one odd document must not stop the rest */ } }
      if (sure(snap)) { cloud.ready = true; looked = Date.now(); for (const m of allMeta()) if (!there.has(m.id)) cloud.due.add(m.id); for (const id in GT.notes) saves.note(id); }
      if (news) changed(); if (!sure(snap)) later(look, saves.RETRY);
    } catch (e) { if (!e || !['revoked', 'not_granted', 'capability_disabled', 'invalid_argument'].includes(e.code)) later(look, saves.RETRY); }
    looking = false; cloud.pump();
  }
  // Small things of the player's own that belong to no club, such as the days of the hole of the day (GT.notes: {id: {get(), join(theirs)}}).
  // Each is one more document beside the saves, {id, note}, and what is there is joined with what is here before it is written.
  saves.note = async function (id) {
    if (!cloud.ready || cloud.busy[id]) return; cloud.busy[id] = true;
    try {
      const ref = cloud.col.doc(id), snap = await within(ref.get(), saves.WAIT); if (!sure(snap)) throw new Error('cached'); const there = snap.exists ? snap.data() : null; if (there && take(id, there)) changed();
      const note = GT.notes[id].get(); if (note && !(there && JSON.stringify(there.note) === JSON.stringify(note))) await within(ref.set({ id, note }), saves.WAIT * 4);
    } catch (e) { /* it is kept in this browser, and goes out with the next one */ }
    cloud.busy[id] = false;
  };
  // Ask for the database. It may take a minute, or never answer, so nothing waits for it.
  saves.connect = async function () {
    try {
      const c = globalThis.claude; if (!c || typeof c.use !== 'function') return; const db = await c.use('db'); if (!db) return;
      const user = await c.use('user'), id = user && await user.id(); if (!id) return; cloud.col = db.collection('data/users/' + id); await look();
    } catch (e) { /* the saves in this browser still work */ }
  };

  /* ---------- saving by itself ---------- */
  const auto = now => { const S = live(); if (S && GT.settings.autosave !== false && moved(S)) { const r = store(now); if (r.ok) SAID.why = null; else if (r.why && SAID.why !== r.why) { SAID.why = r.why; GT.tell(r.why, 'bad'); } } };
  for (const e of ['edit', 'plot', 'build', 'played', 'holes', 'hired', 'fired', 'newHole', 'dropHole', 'plans', 'member', 'money']) GT.on(e, () => { dirty = true; });
  GT.on('dayStart', () => later(() => auto(false)));                         // just after the night, when the accounts are closed and everyone has gone home
  GT.on('new', () => { dirty = true; lastPlayed = -1; later(() => auto(false), 1500); });
  if (page) {
    setInterval(() => { if (Date.now() - lastPut >= MINUTE) auto(false); }, 5000);
    page.addEventListener('visibilitychange', () => { if (page.visibilityState === 'hidden') auto(true); else if (Date.now() - looked > 2 * MINUTE) look(); });
    globalThis.addEventListener('pagehide', () => auto(true));
    later(saves.connect, 50);
  }
})();
