/* The land: making a site from a seed, reading its height and surface, changing it with undo, owning plots,
 * placing buildings, and finding a way across it on foot. */
(function () {
  'use strict';
  const GT = globalThis.GT, N = GT.N, V = N + 1, { SURF, OBJ, PLOT, PLOTS, BLOCK, BLOCKS } = GT;
  const Q = 16, q16 = v => Math.round(v * Q) / Q;                // heights are kept in sixteenths of a square, which is what a save holds

  GT.at = (x, y) => (y | 0) * N + (x | 0);                        // index of the square holding a point
  GT.inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  GT.vert = (x, y) => y * V + x;                                  // index of a corner
  GT.plotAt = (x, y) => Math.floor(y / PLOT) * PLOTS + Math.floor(x / PLOT);
  // The three by two blocks a club starts with, from the block at px, py.
  const claim = (W, px, py) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) W.own[(py * 2 + y) * PLOTS + px * 2 + x] = 1; };
  GT.owned = (W, x, y) => GT.inside(x, y) && W.own[GT.plotAt(x, y)] === 1;
  GT.surfAt = (W, x, y) => GT.inside(x, y) ? W.s[GT.at(x, y)] : SURF.DEEP;

  // Height of the ground at any point, smooth between the four corners of its square.
  GT.heightAt = function (W, x, y) {
    x = GT.clamp(x, 0, N - 1e-6); y = GT.clamp(y, 0, N - 1e-6);
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * V + i, h = W.h;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + V] * (1 - u) + h[k + V + 1] * u) * v;
  };
  // How steeply the ground rises towards larger x and larger y.
  GT.slopeAt = function (W, x, y) {
    x = GT.clamp(x, 0, N - 1e-6); y = GT.clamp(y, 0, N - 1e-6);
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * V + i, h = W.h;
    return [(h[k + 1] - h[k]) * (1 - v) + (h[k + V + 1] - h[k + V]) * v, (h[k + V] - h[k]) * (1 - u) + (h[k + V + 1] - h[k + 1]) * u];
  };

  /* ---------- making a site ---------- */
  // Smooth random hills: value noise, added up at a few sizes.
  function noise(seed) {
    const g = new Float32Array(65536), r = GT.rng(seed); for (let i = 0; i < 65536; i++) g[i] = r();
    const at = (x, y) => g[((y & 255) << 8) | (x & 255)], ease = t => t * t * (3 - 2 * t);
    const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return GT.lerp(GT.lerp(at(i, j), at(i + 1, j), u), GT.lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
    return (x, y, size, n) => { let s = 0, a = 1, t = 0; for (let k = 0; k < (n || 3); k++) { s += one(x / size + k * 37, y / size + k * 91) * a; t += a; a *= 0.5; size *= 0.5; } return s / t; };
  }

  // start: which plots the club begins with, as {x, y} of the back left one of the six. Left out, it is by the front edge.
  // inland: links with dunes but without the sea.
  // The land itself is the same wherever the club starts, apart from a clearing round the shed.
  GT.makeSite = function (biome, seed, name, start, inland) {
    const B = GT.BIOMES[biome], r = GT.rng(seed * 7919 + GT.hash(biome)), nz = noise(r.int(1, 1e9)), nz2 = noise(r.int(1, 1e9)), nz3 = noise(r.int(1, 1e9));
    const W = {
      id: Math.floor(r() * 1e9).toString(36), name: name || B.name, biome, seed, made: GT.S ? GT.S.day : 0,
      own: new Uint8Array(PLOTS * PLOTS), h: new Float32Array(V * V), s: new Uint8Array(N * N).fill(B.native), o: new Uint8Array(N * N),
      g: new Uint8Array(N * N).fill(230),       // health of the grass, 0 dead to 255 perfect; only means something where the surface is turf
      holes: [], builds: [], staff: [], members: [], rep: 20, stars: 1,
      fee: 8, food: 1, dues: 600, ads: 0,       // green fee per hole, food price against normal, yearly membership, advertising level
      gate: null, stats: { visitors: 0, rounds: 0, days: 0 }, log: [], nextId: 1,
    };
    // Start plots: three across and two deep, in the middle of the front edge.
    const px = r.int(1, 2); claim(W, px, BLOCKS - 2);
    W.gate = { x: px * BLOCK + 24, y: N - 1 };
    const gx = W.gate.x, home = (x, y) => GT.clamp(1 - Math.hypot((x - gx) / 13, (y - N) / 12), 0, 1);         // 1 by the gate, 0 away from it
    const side = r.chance(0.5) ? 1 : -1;                                                                    // which side the sea or the big slope is on

    for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
      const k = y * V + x, e = side > 0 ? N - x : x; let h;
      if (biome === 'park') h = 0.6 + nz(x, y, 34, 3) * 3.2;
      else if (biome === 'links') { const dune = Math.abs(nz(x, y, 15, 3) - 0.5) * 2; h = 0.9 + nz(x, y, 40, 2) * 1.1 + (1 - dune) ** 2 * 1.3; const sea = Math.min(y - 4 - nz2(x, 0, 18, 2) * 12, e - 2 - nz2(0, y, 20, 2) * 9); if (!inland) h = sea < 0 ? 0 : Math.min(h, sea < 2 ? 0.5 + sea * 0.6 : 9); }
      else if (biome === 'desert') { const m = nz(x, y, 30, 3); h = 0.8 + nz(x, y, 22, 3) * 1.4 + GT.clamp((m - 0.58) * 14, 0, 1) * 1.5; }
      else h = 0.8 + nz(x, y, 28, 4) * 4.4 + GT.clamp(1 - y / 70, 0, 1) * 3.4;
      const c = home(x, y); h = GT.lerp(h, 1.4, Math.min(1, c * 1.7));
      if (biome === 'mountain') { const own = GT.clamp(1 - Math.max(Math.abs(x - (px * PLOT + 24)) - 18, 64 - y, 0) / 14, 0, 1); h = GT.lerp(h, GT.lerp(h, 1.8, 0.45), own); }
      W.h[k] = q16(Math.max(0, h));
    }
    // Ponds and lakes settle in the low places.
    const lake = (cx, cy, size, wob) => {
      const set = []; let low = 99;
      for (let y = Math.max(0, cy - size * 2 | 0); y < Math.min(N, cy + size * 2); y++) for (let x = Math.max(0, cx - size * 2 | 0); x < Math.min(N, cx + size * 2); x++) if (Math.hypot(x - cx, y - cy) < size * (0.6 + nz2(x + wob, y, 8, 2) * 0.9) && home(x, y) < 0.05) { set.push(y * N + x); low = Math.min(low, W.h[y * V + x], W.h[y * V + x + 1], W.h[(y + 1) * V + x], W.h[(y + 1) * V + x + 1]); }
      low = q16(Math.max(0.25, low - 0.15)); for (const i of set) { const x = i % N, y = i / N | 0; W.s[i] = SURF.WATER; for (const k of [y * V + x, y * V + x + 1, (y + 1) * V + x, (y + 1) * V + x + 1]) W.h[k] = low; }
    };
    const lowest = (tries, x0, y0, x1, y1) => { let best = null; for (let i = 0; i < tries; i++) { const x = r.int(x0, x1), y = r.int(y0, y1), h = W.h[y * V + x]; if (home(x, y) < 0.05 && (!best || h < best[2])) best = [x, y, h]; } return best; };
    const ponds = { park: 5, links: 1, desert: 1, mountain: 2 }[biome];
    for (let i = 0; i < ponds; i++) { const p = lowest(9, 8, 6, N - 9, N - 26); if (p) lake(p[0], p[1], biome === 'mountain' && i === 0 ? r.range(9, 12) : r.range(2.6, 5.6), i * 40); }
    if (biome === 'park' || biome === 'mountain') { const p = lowest(8, px * PLOT + 5, N - 30, px * PLOT + 43, N - 14); if (p) lake(p[0], p[1], r.range(2, 2.8), 300); }        // one small pond on the first land
    if (biome === 'links') for (let i = 0; i < N * N; i++) { const x = i % N, y = i / N | 0; if (W.h[y * V + x] + W.h[y * V + x + 1] + W.h[(y + 1) * V + x] + W.h[(y + 1) * V + x + 1] === 0) W.s[i] = SURF.WATER; }
    smooth(W, biome === 'links' ? 1.3 : 0.7);

    // Grass, bare ground, and things that grow.
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; if (W.s[i] === SURF.WATER) continue;
      const a = nz2(x, y, 13, 3), b = nz3(x, y, 17, 3), h = GT.heightAt(W, x + 0.5, y + 0.5), sl = Math.hypot(...GT.slopeAt(W, x + 0.5, y + 0.5)), c = home(x, y);
      let near = false; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) if (GT.inside(x + dx, y + dy) && W.s[(y + dy) * N + x + dx] === SURF.WATER) near = true;
      let grow = 0;
      if (biome === 'park') { if (a > 0.58) W.s[i] = SURF.DEEP; grow = b > 0.56 ? 0.34 : b > 0.48 ? 0.08 : 0.012; }
      else if (biome === 'links') { W.s[i] = near || h < 0.75 ? SURF.BARE : a > 0.5 ? SURF.DEEP : a < 0.36 ? SURF.BARE : SURF.ROUGH; grow = W.s[i] === SURF.BARE ? 0.02 : b > 0.57 ? 0.2 : 0.02; }
      else if (biome === 'desert') { W.s[i] = near ? SURF.ROUGH : a > 0.66 ? SURF.ROUGH : SURF.BARE; grow = near ? 0.5 : b > 0.55 ? 0.13 : 0.035; }
      else { W.s[i] = sl > 0.5 || h > 6 ? SURF.BARE : a > 0.55 ? SURF.DEEP : SURF.ROUGH; grow = h > 6.2 ? 0.02 : b > 0.5 ? 0.42 : 0.07; }
      if (c > 0.12) grow *= 0.12;
      if (r.chance(grow)) W.o[i] = biome === 'desert' && near ? (r.chance(0.6) ? OBJ.PALM : OBJ.REEDS) : near && biome !== 'links' && r.chance(0.5) ? OBJ.REEDS : r.pick(B.trees);
    }
    if (start) moveIn(W, start);
    GT.drawLots(W);
    // The way in: a short path from the gate to an old shed that calls itself a clubhouse.
    const cx = W.gate.x - 2, cy = W.gate.y - 8; for (let y = cy - 1; y < cy + 5; y++) for (let x = cx - 1; x < cx + 6; x++) { const i = y * N + x; W.o[i] = 0; if (W.s[i] === SURF.WATER) W.s[i] = B.native; }
    level(W, cx, cy, 5, 4);
    for (let y = cy + 4; y <= W.gate.y; y++) for (let x = W.gate.x; x < W.gate.x + 2; x++) { W.s[y * N + x] = SURF.PATH; W.o[y * N + x] = 0; }
    GT.reindex(W);
    const b = GT.addBuild(W, 'club', cx, cy, 0); b.free = true; if (W.gate.y < N - 1) lane(W);
    return W;
  };
  // Take up a different six plots: three across and two deep, with the gate in the middle of the near side.
  function moveIn(W, at) {
    const px = GT.clamp(at.x | 0, 0, BLOCKS - 3), py = GT.clamp(at.y | 0, 0, BLOCKS - 2), r = GT.rng(W.seed * 31 + px * 7 + py);
    W.own.fill(0); claim(W, px, py);
    const gx = px * BLOCK + 24, gy = (py + 2) * BLOCK, home = (x, y) => GT.clamp(1 - Math.hypot((x - gx) / 13, (y - gy) / 12), 0, 1); W.gate = { x: gx, y: gy - 1 };
    // Dry out any pond where the shed will stand, then ease the ground there towards its own level.
    for (let i = 0; i < N * N; i++) { const x = i % N, y = i / N | 0; if (W.s[i] === SURF.WATER && home(x + 0.5, y + 0.5) > 0.02) W.s[i] = GT.BIOMES[W.biome].native; }
    const wet = new Uint8Array(V * V); for (let i = 0; i < N * N; i++) if (W.s[i] === SURF.WATER) { const k = (i / N | 0) * V + i % N; wet[k] = wet[k + 1] = wet[k + V] = wet[k + V + 1] = 1; }
    let sum = 0, n = 0; for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) if (home(x, y) > 0.4) { sum += W.h[y * V + x]; n++; } const base = Math.max(0.8, sum / n);
    for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
      const k = y * V + x; if (wet[k]) continue; let h = W.h[k];
      if (W.biome === 'mountain') h = GT.lerp(h, GT.lerp(h, base, 0.4), GT.clamp(1 - Math.max(Math.abs(x - gx) - 18, gy - 32 - y, y - gy, 0) / 14, 0, 1));
      W.h[k] = q16(Math.max(0, GT.lerp(h, base, Math.min(1, home(x, y) * 1.7))));
    }
    smooth(W, W.biome === 'links' ? 1.3 : 0.7);
    for (let i = 0; i < N * N; i++) if (W.o[i] && home(i % N + 0.5, (i / N | 0) + 0.5) > 0.12 && r.chance(0.88)) W.o[i] = 0;
  }
  // A lane from the front of the valley up to a gate that is not on the edge of it.
  function lane(W) {
    const from = { x: W.gate.x + 1, y: W.gate.y + 1.5 }; let R = null; for (const to of [W.gate.x + 1, N / 2, 12, N - 12]) if (!R) R = GT.route(W, from.x, from.y, to, N - 0.5); if (!R) return;
    let a = { x: from.x, y: W.gate.y }; for (const b of R) { const d = Math.max(1, Math.ceil(GT.dist(a.x, a.y, b.x, b.y) * 2)); for (let k = 0; k <= d; k++) for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const x = GT.lerp(a.x, b.x, k / d) + u, y = GT.lerp(a.y, b.y, k / d) + v; if (!GT.inside(x, y)) continue; const i = GT.at(x, y); if (W.s[i] !== SURF.WATER && !W.b[i]) { W.s[i] = SURF.PATH; W.o[i] = 0; } } a = b; }
    W.rev++;
  }
  // Every place on this land where a club could start: mostly dry, and dry where the shed goes.
  GT.starts = function (W) {
    const out = []; for (let py = 0; py <= BLOCKS - 2; py++) for (let px = 0; px <= BLOCKS - 3; px++) {
      let wet = 0, near = 0; for (let y = py * BLOCK; y < (py + 2) * BLOCK; y++) for (let x = px * BLOCK; x < (px + 3) * BLOCK; x++) if (W.s[y * N + x] === SURF.WATER) { wet++; if (Math.abs(x - px * BLOCK - 24) < 9 && y > (py + 2) * BLOCK - 13) near++; }
      if (wet < 6 * BLOCK * BLOCK * 0.3 && near < 40) out.push({ x: px, y: py });
    } return out;
  };
  // The start whose middle is nearest to a point on the land.
  GT.startNear = (W, x, y) => GT.starts(W).reduce((b, s) => { const d = GT.dist((s.x + 1.5) * BLOCK, (s.y + 1) * BLOCK, x, y); return !b || d < b.d ? { x: s.x, y: s.y, d } : b; }, null);

  // Ease any step between neighbouring corners that is steeper than most.
  function smooth(W, most) {
    const lake = new Uint8Array(V * V); for (let i = 0; i < N * N; i++) if (W.s[i] === SURF.WATER) { const k = (i / N | 0) * V + i % N; lake[k] = lake[k + 1] = lake[k + V] = lake[k + V + 1] = 1; }
    for (let pass = 0; pass < 24; pass++) { let moved = false;
      for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) { const k = y * V + x; if (lake[k]) continue; let hi = -99, lo = 99; if (x) { hi = Math.max(hi, W.h[k - 1]); lo = Math.min(lo, W.h[k - 1]); } if (x < N) { hi = Math.max(hi, W.h[k + 1]); lo = Math.min(lo, W.h[k + 1]); } if (y) { hi = Math.max(hi, W.h[k - V]); lo = Math.min(lo, W.h[k - V]); } if (y < N) { hi = Math.max(hi, W.h[k + V]); lo = Math.min(lo, W.h[k + V]); } const h = W.h[k]; if (h > lo + most) { W.h[k] = q16(lo + most); moved = true; } else if (h < hi - most) { W.h[k] = q16(hi - most); moved = true; } }
      if (!moved) break; }
  }
  // Flatten the ground under a building to the average of its corners.
  function level(W, x, y, w, d, set) {
    let s = 0, n = 0; for (let j = y; j <= y + d; j++) for (let i = x; i <= x + w; i++) { s += W.h[j * V + i]; n++; }
    const h = q16(s / n); for (let j = y; j <= y + d; j++) for (let i = x; i <= x + w; i++) if (set) set(j * V + i, h); else W.h[j * V + i] = h;
  }

  // Rebuild what can be worked out from the rest: which building stands on each square, and which squares are watered.
  GT.reindex = function (W) {
    W.b = new Int16Array(N * N); W.wet = new Uint8Array(N * N);
    W.builds.forEach((b, k) => { const [w, d] = GT.footprint(b); for (let y = b.y; y < b.y + d; y++) for (let x = b.x; x < b.x + w; x++) W.b[y * N + x] = k + 1; if (b.type === 'sprink') { const R = GT.BUILDS.sprink.reach; for (let y = Math.max(0, b.y - R); y <= Math.min(N - 1, b.y + R); y++) for (let x = Math.max(0, b.x - R); x <= Math.min(N - 1, b.x + R); x++) if (Math.hypot(x - b.x, y - b.y) <= R) W.wet[y * N + x] = 1; } });
    W.rev = (W.rev || 0) + 1;
  };

  /* ---------- changing the land, with undo ---------- */
  // GT.edit(label, fn) runs fn(e), where e.surf, e.obj and e.high change single squares and corners and e.pay adds to the bill.
  // If the money is not there nothing changes. It returns {ok, cost, why}. Everything done can be undone with GT.undo.
  const stack = [];
  GT.undoClear = () => { stack.length = 0; GT.emit('undo', 0); };
  GT.undoCount = () => stack.length;
  GT.edit = function (label, fn, opt) {
    const W = GT.W, old = { s: new Map(), o: new Map(), h: new Map(), g: new Map() }, more = []; let cost = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, dry = opt && opt.dry, why = null;
    const box = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    const put = (key, i, v) => { if (W[key][i] === v) return false; if (!old[key].has(i)) old[key].set(i, W[key][i]); W[key][i] = v; if (key === 'h') { box(i % V - 1, (i / V | 0) - 1); box(i % V, i / V | 0); } else box(i % N, i / N | 0); return true; };
    const e = {
      surf: (i, v) => { const did = put('s', i, v); if (did && GT.SURFACES[v].turf) put('g', i, 215); return did; },
      obj: (i, v) => put('o', i, v), high: (k, v) => put('h', k, q16(GT.clamp(v, 0, 12))),
      pay: v => { cost += v; }, stop: t => { why = t; }, also: undo => more.push(undo),
    };
    fn(e, W); cost = Math.round(cost);
    const back = () => { for (const u of more.slice().reverse()) u(); for (const key of ['s', 'o', 'h', 'g']) for (const [i, v] of old[key]) W[key][i] = v; };
    const touch = () => { if (x1 >= 0) GT.emit('land', { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(N - 1, x1), y1: Math.min(N - 1, y1) }); };
    if (!why && !GT.can(cost) && cost > 0) why = 'You cannot afford that yet.';
    if (why || dry) { back(); return { ok: !why, cost, why }; }
    if (x1 < 0 && !more.length) return { ok: false, cost: 0, why: null };
    if (cost) GT.spend(cost, (opt && opt.cat) || 'build');
    if (!GT.S.demo) stack.push({ label, day: GT.S.day, cost, cat: (opt && opt.cat) || 'build', back, touch }); if (stack.length > 160) stack.shift();
    W.rev++; touch(); GT.emit('undo', stack.length); GT.emit('edit', { label, cost }); return { ok: true, cost, why: null };
  };
  GT.undo = function () {
    const u = stack.pop(); if (!u) return null; u.back(); if (u.cost) GT.earn(u.cost, u.cat); GT.W.rev++; u.touch(); GT.emit('undo', stack.length); GT.emit('edit', { label: 'undo', cost: -u.cost }); return u.label;
  };

  // Turn everything done since the count was `from` into one step, so a long brush stroke is undone in one go.
  GT.undoJoin = function (from, label) {
    if (stack.length - from < 2) return; const part = stack.splice(from); stack.push({ label: label || part[0].label, day: part[0].day, cost: part.reduce((a, u) => a + u.cost, 0), cat: part[0].cat, back: () => { for (const u of part.slice().reverse()) u.back(); }, touch: () => { for (const u of part) u.touch(); } }); GT.emit('undo', stack.length);
  };

  // Whether a square can be worked on, and if not, why.
  GT.whyNot = function (W, x, y) {
    if (!GT.inside(x, y)) return 'That is off the map.'; if (!GT.owned(W, x, y)) return 'You do not own that land yet.'; if (W.b[GT.at(x, y)]) return 'There is a building there.'; return null;
  };
  const grass = v => v === SURF.FAIRWAY || v === SURF.GREEN || v === SURF.TEE || v === SURF.ROUGH || v === SURF.DEEP;
  GT.paintCost = (W, i, surf) => W.s[i] === surf ? 0 : GT.costOf(GT.SURFACES[surf].cost * (grass(surf) ? GT.BIOMES[W.biome].turf : 1) + (W.s[i] === SURF.WATER ? 40 : 0) + (W.o[i] && surf !== SURF.ROUGH && surf !== SURF.DEEP && surf !== SURF.BARE ? 15 : 0));
  const keeps = v => v === SURF.ROUGH || v === SURF.DEEP || v === SURF.BARE;       // surfaces that trees may stand on

  // Squares under a round brush. size 1 is a single square, 2 is 2 by 2, larger ones are round.
  GT.brush = function (x, y, size) {
    const out = [], cx = Math.floor(x), cy = Math.floor(y); if (size <= 1) return GT.inside(cx, cy) ? [cy * N + cx] : []; if (size === 2) { const ax = Math.round(x) - 1, ay = Math.round(y) - 1; for (let j = ay; j < ay + 2; j++) for (let i = ax; i < ax + 2; i++) if (GT.inside(i, j)) out.push(j * N + i); return out; }
    const R = size / 2; for (let j = cy - size; j <= cy + size; j++) for (let i = cx - size; i <= cx + size; i++) if (GT.inside(i, j) && Math.hypot(i - cx, j - cy) < R) out.push(j * N + i); return out;
  };
  // The height a new square of water should sit at: level with water beside it, else just below the lowest corner of the patch.
  function waterLevel(W, list) {
    let low = 99; const mine = new Set(list);
    for (const i of list) { const x = i % N, y = i / N | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (GT.inside(x + dx, y + dy)) { const j = (y + dy) * N + x + dx; if (!mine.has(j) && W.s[j] === SURF.WATER) return W.h[(y + dy) * V + x + dx]; } low = Math.min(low, W.h[y * V + x], W.h[y * V + x + 1], W.h[(y + 1) * V + x], W.h[(y + 1) * V + x + 1]); }
    return Math.max(0, q16(low - 0.12));
  }
  GT.waterLevel = waterLevel;
  // Lay a surface on squares, inside an edit. Skips squares that cannot be changed and returns why the last one was skipped.
  GT.lay = function (e, W, list, surf) {
    let why = null; const held = new Map(); (W.holes || []).forEach((h, k) => { if (surf !== SURF.TEE) held.set(GT.at(h.tee.x, h.tee.y), `That is the tee of hole ${k + 1}. Move it first.`); if (surf !== SURF.GREEN) held.set(GT.at(h.pin.x, h.pin.y), `That is where the flag of hole ${k + 1} stands. Move it first.`); });
    const ok = list.filter(i => { const t = GT.whyNot(W, i % N, i / N | 0) || (W.s[i] !== surf && held.get(i)); if (t) why = t; return !t; });
    const lvl = surf === SURF.WATER ? waterLevel(W, ok) : 0;
    for (const i of ok) { if (W.s[i] === surf) continue; e.pay(GT.paintCost(W, i, surf)); e.surf(i, surf); if (W.o[i] && !keeps(surf)) e.obj(i, 0); }
    if (surf === SURF.WATER) for (const i of ok) { const x = i % N, y = i / N | 0; for (const k of [y * V + x, y * V + x + 1, (y + 1) * V + x, (y + 1) * V + x + 1]) e.high(k, lvl); }
    return why;
  };
  GT.paint = (list, surf, opt) => { let skipped = null; const r = GT.edit('Paint ' + GT.SURFACES[surf].name.toLowerCase(), (e, W) => { skipped = GT.lay(e, W, list, surf); }, opt); if (!r.ok && !r.why) r.why = skipped; return r; };
  // Plant one kind of thing (0 clears) on squares. thick is the share of squares that get one.
  GT.plant = function (list, obj, thick, opt) {
    let skipped = null; const r = GT.edit(obj ? 'Plant ' + GT.OBJECTS[obj].name.toLowerCase() : 'Clear trees', (e, W) => {
      for (const i of list) { const t = GT.whyNot(W, i % N, i / N | 0); if (t) { skipped = t; continue; } if (!obj) { if (W.o[i]) { e.pay(GT.costOf(15)); e.obj(i, 0); } continue; } if (!keeps(W.s[i]) && !(obj === OBJ.REEDS && W.s[i] === SURF.WATER)) { skipped = 'Trees need rough, long grass or bare ground.'; continue; } if (W.o[i] === obj || (thick < 1 && GT.R() > thick)) continue; e.pay(GT.costOf(GT.OBJECTS[obj].cost)); e.obj(i, obj); }
    }, opt); if (!r.ok && !r.why) r.why = skipped; return r;
  };
  // Ready-made landforms. at(u, v) gives the lift from 0 to 1 (or below 0 for a dip) at a place inside the form, where u runs along it
  // and v across it, both from -1 to 1. long and wide are half its size in squares, high its height in squares of ten yards.
  const bump = d => d >= 1 ? 0 : 0.5 + 0.5 * Math.cos(d * Math.PI), rim = (u, v) => Math.hypot(u, v);
  GT.FORMS = [
    { key: 'mound', name: 'Mound', long: 3, wide: 3, high: 0.55, line: 'A small bump. Two or three beside a green make a chip interesting.', at: (u, v) => bump(rim(u, v)) },
    { key: 'hill', name: 'Big hill', long: 8, wide: 7, high: 1.9, line: 'Something to climb, and something to hit over.', at: (u, v) => bump(rim(u, v)) },
    { key: 'ridge', name: 'Ridge', long: 11, wide: 4, high: 1.2, line: 'A long back of land. Put a tee on top for a grand view.', at: (u, v) => bump(Math.abs(v)) * bump(Math.max(0, Math.abs(u) - 0.45) / 0.55) },
    { key: 'valley', name: 'Valley', long: 11, wide: 5, high: 1.1, line: 'Balls roll into it, and so do golfers.', at: (u, v) => -bump(Math.abs(v)) * bump(Math.max(0, Math.abs(u) - 0.45) / 0.55) },
    { key: 'bowl', name: 'Bowl', long: 5.5, wide: 5.5, high: 0.7, line: 'A hollow with a raised edge. A green in the bottom gathers every ball.', at: (u, v) => { const d = rim(u, v); return d < 0.62 ? 0.35 - 1.1 * bump(d / 0.62) : 0.35 * bump((d - 0.62) / 0.38); } },
    { key: 'plateau', name: 'Plateau', long: 6.5, wide: 5.5, high: 1.1, line: 'A flat top with sloping sides. Good for a green or a clubhouse with airs.', at: (u, v) => bump(Math.max(0, rim(u, v) - 0.55) / 0.45) },
    { key: 'waves', name: 'Rolling bumps', long: 9, wide: 9, high: 0.5, line: 'Restless ground, like the seaside. No two bounces the same.', at: (u, v) => { const d = rim(u, v); return (Math.sin(u * 8.5 + v * 2.2) * Math.cos(v * 7.4 - u * 1.7)) * bump(Math.max(0, d - 0.5) / 0.5); } },
    { key: 'pond', name: 'Pond', long: 3.2, wide: 2.7, high: 0, line: 'Pretty, and always hungry for golf balls.', wet: (u, v) => rim(u, v) < 0.98 + 0.1 * Math.sin(Math.atan2(v, u) * 3) },
    { key: 'lake', name: 'Lake', long: 7, wide: 5.2, high: 0, line: 'Big enough for ducks, geese and regret.', wet: (u, v) => rim(u, v) < 0.9 + 0.12 * Math.sin(Math.atan2(v, u) * 3 + 1) + 0.05 * Math.sin(Math.atan2(v, u) * 5) },
    { key: 'stream', name: 'Stream', long: 10, wide: 3, high: 0, line: 'Runs across a hole. Lay a path over it, or people will have to walk round.', wet: (u, v) => Math.abs(v * 3 - Math.sin(u * 4.2) * 1.5) < 0.95 && Math.abs(u) < 1 },
  ];
  // Drop a landform. size makes it bigger, steep makes it higher, ang turns it. Water, buildings and land you do not own stay as they are.
  GT.formCells = function (F, x, y, size, ang) {
    const out = [], L = F.long * size, B = F.wide * size, R = Math.hypot(L, B), c = Math.cos(ang), q = Math.sin(ang); for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) { if (!GT.inside(i, j)) continue; const dx = i + 0.5 - x, dy = j + 0.5 - y, u = (dx * c + dy * q) / L, v = (-dx * q + dy * c) / B; if (F.wet ? F.wet(u, v) : Math.abs(F.at(u, v)) > 0.06) out.push(j * N + i); } return out;
  };
  // Pull the ground beside new water down or up to meet it, so that a pond on a hillside does not end in a cliff.
  // keep(square): ground that must stay as level as it is. Greens and tees, unless something else is given.
  const flatGround = W => i => W.s[i] === SURF.GREEN || W.s[i] === SURF.TEE;
  GT.gradeBanks = function (e, W, low, lvl, keep = flatGround(W)) {
    let ring = [...low]; const seen = new Set(low); for (let d = 1; d <= 5 && ring.length; d++) { const next = []; for (const k of ring) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = k % V + dx, y = (k / V | 0) + dy, j = y * V + x; if (x < 0 || y < 0 || x > N || y > N || seen.has(j)) continue; seen.add(j); next.push(j); let free = true; for (const [a, b] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) if (GT.inside(a, b) && (GT.whyNot(W, a, b) || W.s[b * N + a] === SURF.WATER || W.b[b * N + a] || (keep && keep(b * N + a)))) free = false; if (free) e.high(j, GT.clamp(W.h[j], lvl - 0.3 * d, lvl + 0.32 * d)); } ring = next; }
  };
  // How high a landform ends up. Never so high for its width that the sides turn into cliffs.
  GT.formHigh = (F, size, steep) => Math.min(F.high * steep * Math.sqrt(size), Math.min(F.long, F.wide) * size * (F.key === 'plateau' ? 0.17 : F.key === 'waves' ? 0.09 : 0.36));
  GT.stamp = function (key, x, y, size, steep, ang, opt) {
    const F = GT.FORMS.find(f => f.key === key); let skipped = null;
    const r = GT.edit(F.name, (e, W) => {
      if (F.wet) { const list = GT.formCells(F, x, y, size, ang), low = new Set(); skipped = GT.lay(e, W, list, SURF.WATER); for (const i of list) if (W.s[i] === SURF.WATER) { const a = i % N, b = i / N | 0; for (const k of [b * V + a, b * V + a + 1, (b + 1) * V + a, (b + 1) * V + a + 1]) low.add(k); } if (low.size) GT.gradeBanks(e, W, low, W.h[low.values().next().value]); return; }
      const L = F.long * size, B = F.wide * size, R = Math.hypot(L, B), c = Math.cos(ang), q = Math.sin(ang), H = GT.formHigh(F, size, steep);
      const x0 = Math.max(0, Math.floor(x - R)), x1 = Math.min(N, Math.ceil(x + R)), y0 = Math.max(0, Math.floor(y - R)), y1 = Math.min(N, Math.ceil(y + R)), wide = x1 - x0 + 1, far = new Float32Array(wide * (y1 - y0 + 1)).fill(99); let ring = [];
      // Ground that cannot move: how far every corner is from it, so that the form slopes down to meet it.
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) for (const [a, b] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) { if (!GT.inside(a, b)) continue; const t = GT.whyNot(W, a, b) || (W.s[b * N + a] === SURF.WATER ? 'Fill the water in first.' : null); if (t) { skipped = t; const q = (j - y0) * wide + i - x0; if (far[q]) { far[q] = 0; ring.push([i, j]); } } }
      for (let d = 1; ring.length && d < 14; d++) { const next = []; for (const [i, j] of ring) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + u, b = j + v; if (a < x0 || a > x1 || b < y0 || b > y1) continue; const q = (b - y0) * wide + a - x0; if (far[q] > d) { far[q] = d; next.push([a, b]); } } ring = next; }
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const dx = i - x, dy = j - y, room = far[(j - y0) * wide + i - x0] * 0.32, lift = GT.clamp(F.at((dx * c + dy * q) / L, (-dx * q + dy * c) / B) * H, -room, room); if (Math.abs(lift) < 0.03) continue;
        const k = j * V + i, h = W.h[k]; if (e.high(k, h + lift)) e.pay(GT.costOf(Math.abs(W.h[k] - h) * 40));
      }
    }, opt); if (!r.ok && !r.why) r.why = skipped; r.skipped = skipped; return r;
  };
  // Raise (by above 0), lower (below 0), level (mode 'flat') or smooth (mode 'smooth') the ground in a circle around a point. Water and buildings stay as they are.
  GT.shape = function (x, y, size, by, mode, opt) {
    let skipped = null; const r = GT.edit(mode === 'flat' ? 'Level ground' : mode === 'smooth' ? 'Smooth ground' : by > 0 ? 'Raise ground' : 'Lower ground', (e, W) => {
      const R = Math.max(0.9, size / 2 + 0.6), cx = Math.round(x), cy = Math.round(y), mid = W.h[GT.clamp(cy, 0, N) * V + GT.clamp(cx, 0, N)];
      for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(N, cy + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(N, cx + R); i++) {
        const d = Math.hypot(i - cx, j - cy); if (d > R) continue; let bad = null;
        for (const [a, b] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) { if (!GT.inside(a, b)) continue; const t = GT.whyNot(W, a, b); if (t) bad = t; else if (W.s[b * N + a] === SURF.WATER) bad = 'Fill the water in first.'; }
        if (bad) { skipped = bad; continue; } const k = j * V + i, soft = Math.cos(d / R * Math.PI / 2), h = W.h[k], mean = () => { let a = 0, n = 0; for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (i + c >= 0 && j + b >= 0 && i + c <= N && j + b <= N) { a += W.h[k + b * V + c]; n++; } return a / n; }, to = mode === 'flat' ? GT.lerp(h, mid, 0.5 + soft * 0.5) : mode === 'smooth' ? GT.lerp(h, mean(), 0.4 + soft * 0.6) : h + by * soft; if (e.high(k, to)) e.pay(GT.costOf(Math.abs(W.h[k] - h) * 55));
      }
    }, opt); if (!r.ok && !r.why) r.why = skipped; return r;
  };

  /* ---------- plots ---------- */
  // The land that is not yours is cut into fields of all sizes. W.lot says which field each piece belongs to, and 0 means none:
  // land the club had when the fields were drawn up. The same land is always cut up the same way.
  const SIZES = [[3, 3], [3, 3], [4, 2], [2, 4], [4, 3], [3, 4], [4, 3], [3, 4], [3, 2], [2, 3], [4, 4], [5, 3], [3, 5]];
  const LEAST = 7, MOST = 20; // pieces in a field: smaller ones join a neighbour, unless that makes one too big
  GT.drawLots = function (W) {
    const r = GT.rng((W.seed || 1) * 977 + 5), M = PLOTS * PLOTS, lot = new Array(M).fill(0), order = [...Array(M).keys()], free = (x, y) => x >= 0 && y >= 0 && x < PLOTS && y < PLOTS && !W.own[y * PLOTS + x] && !lot[y * PLOTS + x]; let n = 0;
    for (let i = M - 1; i > 0; i--) { const j = r.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
    for (const pass of [12, 8, 1]) for (const p of order) { // the big ones first, and what fits between them after
      const x = p % PLOTS, y = p / PLOTS | 0; if (!free(x, y)) continue;
      const fits = SIZES.filter(([w, d]) => { for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) if (!free(x + a, y + b)) return false; return true; }), top = fits.reduce((a, [w, d]) => Math.max(a, w * d), 0), big = fits.filter(([w, d]) => w * d >= top * 0.6), [w, d] = big.length ? big[r.int(0, big.length - 1)] : [1, 1]; if (w * d < pass) continue;
      n++; for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) lot[(y + b) * PLOTS + x + a] = n;
    }
    // Scraps left over join the smallest field beside them, which is how some fields get a corner.
    const size = k => lot.reduce((a, v) => a + (v === k ? 1 : 0), 0);
    for (let p = 0; p < M; p++) {
      const k = lot[p], n = k ? size(k) : LEAST; if (n >= LEAST) continue; const mine = [...lot.keys()].filter(q => lot[q] === k), L = [...new Set(mine.flatMap(beside).map(q => lot[q]))].filter(v => v && v !== k && size(v) + n <= MOST).sort((a, b) => size(a) - size(b));
      if (L.length) for (const q of mine) lot[q] = L[0];
    }
    W.lot = lot; W.lots = 2; return lot;
  };
  const beside = p => { const x = p % PLOTS, y = p / PLOTS | 0, L = []; if (x > 0) L.push(p - 1); if (x < PLOTS - 1) L.push(p + 1); if (y > 0) L.push(p - PLOTS); if (y < PLOTS - 1) L.push(p + PLOTS); return L; };
  // All the pieces that are sold together with piece p.
  GT.field = function (W, p) { if (W.own[p]) return []; const lot = W.lot || GT.drawLots(W), k = lot[p]; if (!k) return [p]; const L = []; for (let q = 0; q < lot.length; q++) if (lot[q] === k && !W.own[q]) L.push(q); return L; };
  // Every field that is still the farmer's, as lists of pieces.
  GT.fields = W => { const seen = new Set(), out = []; for (let p = 0; p < W.own.length; p++) if (!W.own[p] && !seen.has(p)) { const L = GT.field(W, p); L.forEach(q => seen.add(q)); out.push(L); } return out; };
  GT.landHave = W => W.own.reduce((a, v) => a + v, 0);
  GT.START_LAND = 24;
  GT.acres = n => Math.max(1, Math.round(n * PLOT * PLOT * 100 / 4840));                                      // a square is ten yards by ten
  // The first fields are cheap. The more land you have, the more the farmer asks, and big fields cost a little less an acre.
  GT.plotPrice = function (W, p) {
    if (W.own[p]) return 0; const L = GT.field(W, p); let sea = 0; for (const q of L) for (let j = 0; j < PLOT; j++) for (let i = 0; i < PLOT; i++) if (W.s[((q / PLOTS | 0) * PLOT + j) * N + q % PLOTS * PLOT + i] === SURF.WATER) sea++;
    const more = Math.max(0, GT.landHave(W) - GT.START_LAND) / 4, each = 600 + more * 35 + more * more * 0.6, bulk = Math.max(0.5, 1.02 - L.length * 0.035);
    return GT.costOf(Math.max(100, Math.round(L.length * each * bulk * GT.BIOMES[W.biome].land * (1 - sea / (L.length * PLOT * PLOT) * 0.6) / 100) * 100));
  };
  GT.plotFree = (W, p) => !W.own[p] && GT.field(W, p).some(q => beside(q).some(b => W.own[b]));
  // The field to buy next, as a list of pieces: one that opens up clear ground for a hole, pretty if there is a choice, and one there is money for.
  GT.bestField = function (W) {
    const busy = new Set(); for (const h of W.holes) for (const q of h.line || []) if (GT.inside(q.x, q.y)) busy.add(GT.plotAt(q.x, q.y));
    const clear = p => { if (busy.has(p)) return false; let wet = 0; for (let j = 1; j < PLOT; j += 2) for (let i = 1; i < PLOT; i += 2) if (W.s[((p / PLOTS | 0) * PLOT + j) * N + p % PLOTS * PLOT + i] === SURF.WATER) wet++; return wet < 8; };
    let best = null, v = -Infinity;
    for (const L of GT.fields(W)) {
      if (!GT.plotFree(W, L[0])) continue; const mine = new Set(L.filter(clear)), room = mine.size; let edge = [...mine];
      for (let k = 0; k < 2; k++) { edge = edge.flatMap(beside).filter(q => W.own[q] && !mine.has(q) && clear(q)); edge.forEach(q => mine.add(q)); }     // and the clear land of ours that it joins on to
      const u = Math.min(room, 8) * 0.5 + Math.min(mine.size, 16) * 0.35 + GT.viewOver(W, L) * 0.4 - GT.plotPrice(W, L[0]) / 2500 - (GT.can(GT.plotPrice(W, L[0])) ? 0 : 20); if (u > v) { v = u; best = L; }
    }
    return best;
  };
  GT.buyPlot = function (p) {
    const W = GT.W, cost = GT.plotPrice(W, p); if (W.own[p]) return { ok: false, why: 'You already own that.' }; if (!GT.plotFree(W, p)) return { ok: false, why: 'Only land next to yours is for sale.' }; if (!GT.can(cost)) return { ok: false, cost, why: 'You cannot afford that yet.' };
    const L = GT.field(W, p), X = L.map(q => q % PLOTS), Y = L.map(q => q / PLOTS | 0); GT.spend(cost, 'land'); for (const q of L) W.own[q] = 1; W.rev++; GT.emit('land', { x0: Math.max(0, Math.min(...X) * PLOT - 1), y0: Math.max(0, Math.min(...Y) * PLOT - 1), x1: Math.min(N - 1, Math.max(...X) * PLOT + PLOT), y1: Math.min(N - 1, Math.max(...Y) * PLOT + PLOT) }); GT.emit('plot', p); return { ok: true, cost };
  };

  /* ---------- buildings ---------- */
  // rot counts quarter turns: 0 the front looks to larger y, 1 to larger x, 2 to smaller y, 3 to smaller x.
  GT.footprint = b => { const T = GT.BUILDS[b.type]; return b.rot % 2 ? [T.d, T.w] : [T.w, T.d]; };
  GT.level = b => b.lvl || 0;
  GT.stat = (b, key) => { const v = GT.BUILDS[b.type][key]; return Array.isArray(v) ? v[Math.min(b.lvl || 0, v.length - 1)] : v || 0; };
  GT.buildName = b => { const T = GT.BUILDS[b.type]; return T.names ? T.names[b.lvl || 0] : T.name; };
  // The square just outside the front door, where people queue.
  GT.door = function (b) { const [w, d] = GT.footprint(b); return [{ x: b.x + w / 2, y: b.y + d + 0.4 }, { x: b.x + w + 0.4, y: b.y + d / 2 }, { x: b.x + w / 2, y: b.y - 0.4 }, { x: b.x - 0.4, y: b.y + d / 2 }][b.rot % 4]; };
  GT.canBuild = function (W, type, x, y, rot) {
    const T = GT.BUILDS[type], [w, d] = GT.footprint({ type, rot }); if (!GT.free() && W.stars < T.star[0]) return `Needs ${T.star[0]} stars.`; if (T.only && W.builds.some(b => b.type === type)) return 'You already have one.'; if (T.most && W.builds.filter(b => b.type === type).length >= T.most) return `${T.most} is as many as there is room for.`;
    let lo = 99, hi = -99; for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) { const t = GT.whyNot(W, i, j); if (t) return t; const s = W.s[j * N + i]; if (s === SURF.WATER) return 'You cannot build on water.'; if (s === SURF.TEE || s === SURF.GREEN) return 'That is part of a hole.'; for (const h of [W.h[j * V + i], W.h[j * V + i + 1], W.h[(j + 1) * V + i], W.h[(j + 1) * V + i + 1]]) { lo = Math.min(lo, h); hi = Math.max(hi, h); } }
    if (hi - lo > (w * d > 60 ? 3 : 1.6)) return 'The ground is too steep there.'; return null;
  };
  GT.buildCost = (type, lvl) => GT.costOf(GT.BUILDS[type].cost[lvl || 0]);
  GT.addBuild = function (W, type, x, y, rot) { const b = { id: W.nextId++, type, x, y, rot: rot || 0, lvl: 0, cash: 0, day: 0 }; W.builds.push(b); const [w, d] = GT.footprint(b); for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) { W.s[j * N + i] = SURF.FLOOR; W.o[j * N + i] = 0; } GT.reindex(W); return b; };
  GT.build = function (type, x, y, rot) {
    const why = GT.canBuild(GT.W, type, x, y, rot || 0); if (why) return { ok: false, why, cost: GT.buildCost(type) }; let b;
    const r = GT.edit('Build ' + GT.BUILDS[type].name.toLowerCase(), (e, W) => { const [w, d] = GT.footprint({ type, rot: rot || 0 }); e.pay(GT.buildCost(type)); for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) { e.surf(j * N + i, SURF.FLOOR); e.obj(j * N + i, 0); } level(W, x, y, w, d, (k, h) => e.high(k, h)); if (!GT.can(GT.buildCost(type))) return; b = GT.addBuild(W, type, x, y, rot || 0); e.also(() => { W.builds = W.builds.filter(q => q !== b); GT.reindex(W); GT.emit('build', { gone: b }); }); });
    if (r.ok) { r.build = b; GT.emit('build', { made: b }); } return r;
  };
  GT.canUpgrade = function (W, b) { const T = GT.BUILDS[b.type], n = (b.lvl || 0) + 1; if (n >= T.cost.length) return 'It is as good as it gets.'; if (!GT.free() && W.stars < T.star[n]) return `Needs ${T.star[n]} stars.`; if (!GT.can(GT.buildCost(b.type, n))) return 'You cannot afford that yet.'; return null; };
  GT.upgrade = function (b) { const why = GT.canUpgrade(GT.W, b); if (why) return { ok: false, why }; GT.spend(GT.buildCost(b.type, b.lvl + 1), 'build'); b.lvl++; GT.W.rev++; GT.emit('build', { better: b }); const [w, d] = GT.footprint(b); GT.emit('land', { x0: b.x, y0: b.y, x1: b.x + w, y1: b.y + d }); return { ok: true }; };
  // Pulling a building down gives back a quarter of what it cost.
  GT.demolish = function (b) {
    if (b.type === 'club') return { ok: false, why: 'The clubhouse has to stay. Where would everyone go?' }; const W = GT.W; let sum = 0; for (let i = 0; i <= b.lvl; i++) sum += GT.buildCost(b.type, i) / 4;
    const [w, d] = GT.footprint(b); W.builds = W.builds.filter(q => q !== b); for (let j = b.y; j < b.y + d; j++) for (let i = b.x; i < b.x + w; i++) W.s[j * N + i] = GT.BIOMES[W.biome].native; GT.reindex(W); GT.undoClear(); GT.earn(Math.round(sum), 'build'); GT.emit('build', { gone: b }); GT.emit('land', { x0: b.x, y0: b.y, x1: b.x + w - 1, y1: b.y + d - 1 }); return { ok: true, back: Math.round(sum) };
  };

  /* ---------- finding a way on foot ---------- */
  // Speed of walking on a surface, against 1 on short grass.
  GT.walkSpeed = s => s === SURF.PATH ? 1.45 : s === SURF.SAND || s === SURF.DEEP ? 0.75 : 1;
  const blocked = (W, i) => W.s[i] === SURF.WATER || W.b[i] > 0;
  // Can someone walk straight from one point to another without getting wet or walking through a wall?
  GT.clearWay = function (W, ax, ay, bx, by) { const n = Math.ceil(GT.dist(ax, ay, bx, by) * 3); for (let k = 1; k < n; k++) { const x = GT.lerp(ax, bx, k / n), y = GT.lerp(ay, by, k / n); if (!GT.inside(x, y) || blocked(W, GT.at(x, y))) return false; } return true; };
  const G = new Float32Array(N * N), From = new Int32Array(N * N), Seen = new Int32Array(N * N); let turn = 0; const heap = [];
  const push = (f, i) => { let k = heap.length; heap.push([f, i]); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let m = k; const l = 2 * k + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  // A list of points from a to b, keeping to paths where that is quicker. null if there is no dry way round.
  GT.route = function (W, ax, ay, bx, by) {
    const free = (x, y) => { if (GT.inside(x, y) && !blocked(W, GT.at(x, y))) return GT.at(x, y); for (let R = 1; R < 6; R++) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.max(Math.abs(i), Math.abs(j)) === R && GT.inside(x + i, y + j) && !blocked(W, GT.at(x + i, y + j))) return GT.at(x + i, y + j); return -1; };
    const a = free(ax, ay), b = free(bx, by); if (a < 0 || b < 0) return null; if (a === b) return [{ x: bx, y: by }]; turn++; heap.length = 0; const tx = b % N, ty = b / N | 0; G[a] = 0; From[a] = -1; Seen[a] = turn; push(0, a); const done = new Uint8Array(N * N);
    while (heap.length) {
      const i = pop()[1]; if (done[i]) continue; done[i] = 1; if (i === b) break; const x = i % N, y = i / N | 0;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { if (!dx && !dy) continue; const u = x + dx, v = y + dy; if (!GT.inside(u, v)) continue; const j = v * N + u; if (done[j] || blocked(W, j)) continue; if (dx && dy && (blocked(W, y * N + u) || blocked(W, v * N + x))) continue; const g = G[i] + (dx && dy ? 1.414 : 1) * (GT.SURFACES[W.s[j]].walk + (W.o[j] ? 1.2 : 0)); if (Seen[j] !== turn || g < G[j]) { G[j] = g; From[j] = i; Seen[j] = turn; push(g + Math.hypot(u - tx, v - ty) * 0.7, j); } }
    }
    if (Seen[b] !== turn) return null; const pts = []; for (let i = b; i !== a && i >= 0; i = From[i]) pts.push({ x: i % N + 0.5, y: (i / N | 0) + 0.5 }); pts.reverse(); const out = []; let last = { x: ax, y: ay };
    for (let k = 0; k < pts.length; k++) { const s = W.s[GT.at(pts[k].x, pts[k].y)], nx = pts[k + 1]; if (!nx) break; const turnHere = Math.abs((pts[k].x - last.x) * (nx.y - pts[k].y) - (pts[k].y - last.y) * (nx.x - pts[k].x)) > 0.01, sNext = W.s[GT.at(nx.x, nx.y)]; if (turnHere || s !== sNext) out.push(pts[k]); last = pts[k]; }
    out.push(blocked(W, GT.at(bx, by)) ? { x: tx + 0.5, y: ty + 0.5 } : { x: bx, y: by }); return out;
  };

  /* ---------- what a place looks like ---------- */
  // The colours that show it on a map, from plain to lovely. They get lighter as well as pinker, so they can be told apart in grey.
  GT.VIEWS = ['#3f4a6b', '#5a5590', '#8061ad', '#ad6fbd', '#d584bd', '#f3a2ae', '#ffc79c', '#ffef9f'];
  GT.viewPart = v => GT.clamp((v - 1.4) / 5.6, 0, 0.999);
  // How pretty the land is on average over some of the plots.
  GT.viewOver = function (W, plots) {
    let s = 0, n = 0; for (const p of plots) for (let j = 2; j < PLOT; j += 4) for (let i = 2; i < PLOT; i += 4) { s += GT.viewAt(W, p % PLOTS * PLOT + i, (p / PLOTS | 0) * PLOT + j); n++; } return n ? s / n : 0;
  };
  // How pretty the view is around a point: trees, water, flowers and fountains help, ugly buildings do not. About 0 to 10.
  GT.viewAt = function (W, x, y) {
    const R = 6; let trees = 0, water = 0, bloom = 0, hill = 0, kinds = 0; const cx = x | 0, cy = y | 0, h0 = GT.heightAt(W, x, y);
    for (let j = Math.max(0, cy - R); j <= Math.min(N - 1, cy + R); j++) for (let i = Math.max(0, cx - R); i <= Math.min(N - 1, cx + R); i++) { const k = j * N + i, o = W.o[k], s = W.s[k]; if (o) { trees += GT.OBJECTS[o].look; kinds |= 1 << (GT.OBJECTS[o].of || o); } if (s === SURF.WATER) water++; else if (s === SURF.FLOWERS) bloom++; hill = Math.max(hill, Math.abs(W.h[j * V + i] - h0)); }
    let extra = GT.markView ? GT.markView(W, x, y) : 0; for (const b of W.builds) { if (GT.BUILDS[b.type].mark) continue; const L = GT.BUILDS[b.type].look, d = GT.dist(b.x, b.y, x, y); if (d < 9) extra += b.type === 'club' ? b.lvl * 0.5 : L * (1 - d / 12); }
    let variety = 0; for (let k = kinds; k; k &= k - 1) variety++;
    return GT.clamp(1.6 + 3 * (1 - Math.exp(-trees / 14)) + 1.9 * (1 - Math.exp(-water / 14)) + 2.2 * (1 - Math.exp(-bloom / 7)) + Math.min(1.1, hill * 0.5) + variety * 0.22 + extra, 0, 10);
  };
})();
