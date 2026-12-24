/* Holes: laying one out from a tee to a green, checking that it can be played, and judging how good it is
 * by sending golfers round it on paper. */
(function () {
  'use strict';
  const GT = globalThis.GT, N = GT.N, V = N + 1, { SURF, OBJ } = GT;

  // Points along the middle of a hole, about one square apart, bending smoothly through any bends.
  GT.holeLine = function (h) {
    const P = [h.tee, ...(h.bends || []), h.pin], out = [];
    if (P.length === 2) { const n = Math.max(1, Math.round(GT.dist(P[0].x, P[0].y, P[1].x, P[1].y))); for (let k = 0; k <= n; k++) out.push({ x: GT.lerp(P[0].x, P[1].x, k / n), y: GT.lerp(P[0].y, P[1].y, k / n) }); return out; }
    const at = i => P[GT.clamp(i, 0, P.length - 1)], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < P.length - 1; i++) { const n = Math.max(1, Math.round(GT.dist(P[i].x, P[i].y, P[i + 1].x, P[i + 1].y))); for (let k = i ? 1 : 0; k <= n; k++) out.push({ x: cr(at(i - 1).x, at(i).x, at(i + 1).x, at(i + 2).x, k / n), y: cr(at(i - 1).y, at(i).y, at(i + 1).y, at(i + 2).y, k / n) }); }
    return out;
  };
  GT.lineLength = L => { let s = 0; for (let i = 1; i < L.length; i++) s += GT.dist(L[i].x, L[i].y, L[i - 1].x, L[i - 1].y); return s; };
  GT.parFor = len => len <= 23 ? 3 : len <= 46 ? 4 : 5;             // squares; about 230 and 460 yards
  GT.MIN_LEN = 7; GT.MAX_LEN = 62; GT.MAX_HOLES = 18;

  // Ready-made holes to drop on the land and pull about, grouped by par. len: squares from tee to flag in a straight line.
  // bends: how far along (0 to 1) and how far to the side. water: ponds, the same way, with a radius.
  // bridge: a walkway off an island green, as an angle from the line of play in half turns.
  GT.SHAPES = [
    { key: 'short', par: 3, name: 'Short and sweet', line: 'A gentle one. Everyone gets there in the end.', len: 14, bends: [], bunkers: 1 },
    { key: 'pond', par: 3, name: 'Over the pond', line: 'Nothing but water between you and the flag.', len: 16, bends: [], bunkers: 1, water: [{ t: 0.5, off: 0, r: 3 }] },
    { key: 'island', par: 3, name: 'Island green', line: 'Hit the green or get wet. Golfers will talk about it for weeks.', len: 14, bends: [], bunkers: 0, water: [{ t: 1, off: 0, r: 5 }], bridge: 0.7 },
    { key: 'beach', par: 3, name: 'Beach party', line: 'Sand on every side. Bring a bucket.', len: 15, bends: [], bunkers: 5 },
    { key: 'cannon', par: 3, name: 'The cannon', line: 'A par 3 so long that some will need a driver, and a lie down.', len: 21.5, bends: [], bunkers: 1 },
    { key: 'straight', par: 4, name: 'Straight four', line: 'An honest hole. What you see is what you get.', len: 36, bends: [], bunkers: 2 },
    { key: 'left', par: 4, name: 'Dogleg left', line: 'Bends left halfway. Brave players cut the corner.', len: 34, bends: [[0.56, -7.5]], bunkers: 2 },
    { key: 'right', par: 4, name: 'Dogleg right', line: 'Bends right halfway, which suits a slice.', len: 34, bends: [[0.56, 7.5]], bunkers: 2 },
    { key: 'lake', par: 4, name: 'Round the lake', line: 'The more water you dare to carry, the shorter it gets.', len: 33, bends: [[0.5, 8.5]], bunkers: 1, water: [{ t: 0.52, off: 0.8, r: 4.4 }] },
    { key: 'stream', par: 4, name: 'The stream', line: 'Water runs right across. Lay up short of it, or carry it and look clever.', len: 35, bends: [], bunkers: 1, water: [-6.5, -4, -1.5, 1.5, 4, 6.5].map((off, k) => ({ t: 0.7 + Math.sin(k * 1.3) * 0.012, off, r: 1.7 })), over: 0.7 },
    { key: 'temptation', par: 4, name: 'Temptation', line: 'Short enough to drive. Most who try will regret it.', len: 25, bends: [[0.5, -3.5]], bunkers: 3 },
    { key: 'long', par: 5, name: 'The long one', line: 'Room to open your shoulders.', len: 50, bends: [], bunkers: 4, wide: 1.35 },
    { key: 'snake', par: 5, name: 'The snake', line: 'It bends twice. Nobody plays it the same way.', len: 46, bends: [[0.34, -6], [0.68, 6]], bunkers: 3 },
    { key: 'horseshoe', par: 5, name: 'The horseshoe', line: 'All the way round a lake. Fits on a small plot.', len: 32, bends: [[0.08, 11], [0.5, 17], [0.92, 11]], bunkers: 2, water: [{ t: 0.36, off: 4.6, r: 4.6 }, { t: 0.62, off: 4.2, r: 4.8 }] },
    { key: 'elbow', par: 5, name: 'The big elbow', line: 'One huge bend, with sand and temptation on the inside.', len: 41, bends: [[0.52, 14.5]], bunkers: 5 },
    { key: 'shore', par: 5, name: 'Along the shore', line: 'Water beside you the whole way. Aim at the other side.', len: 47, bends: [[0.5, 4]], bunkers: 1, water: [0.3, 0.4, 0.5, 0.6, 0.7].map(t => ({ t, off: -3.4, r: 3.3 })) },
  ];
  // Where a shape would lie with its middle at (x, y), pointing along ang. flip mirrors it.
  GT.shapeHole = function (S, x, y, ang, flip) {
    const c = Math.cos(ang), s = Math.sin(ang), m = flip ? -1 : 1, L = S.len, far = S.bends.length ? (Math.max(0, ...S.bends.map(b => b[1])) + Math.min(0, ...S.bends.map(b => b[1]))) / 2 : 0;
    const at = (t, off) => ({ x: x + c * (t - 0.5) * L - s * (off - far) * m, y: y + s * (t - 0.5) * L + c * (off - far) * m });
    return { tee: at(0, 0), pin: at(1, 0), bends: S.bends.map(b => at(b[0], b[1])), bunkers: S.bunkers, wide: S.wide || 1, water: (S.water || []).map(w => ({ t: w.t, off: w.off * m, r: w.r })), bridge: S.bridge === undefined ? undefined : S.bridge * m, over: S.over };
  };

  // Work out what a new hole would change, without changing anything. o: {tee, pin, bends, bunkers (0 to 5), wide (1 normal), water, bridge, over}.
  GT.HOLE_DEAL = 0.55;    // a whole hole at once is cheaper than painting it square by square
  GT.planHole = function (W, o) {
    const tee = { x: Math.floor(o.tee.x) + 0.5, y: Math.floor(o.tee.y) + 0.5 }, pin = { x: Math.floor(o.pin.x) + 0.5, y: Math.floor(o.pin.y) + 0.5 }, h = { tee, pin, bends: (o.bends || []).map(b => ({ x: b.x, y: b.y })) };
    const line = GT.holeLine(h), len = GT.lineLength(line), par = GT.parFor(len), r = GT.rng(GT.hash([tee.x, tee.y, pin.x, pin.y].join())), lay = new Map(), clear = new Set(), wrong = [], dug = [], wide = o.wide || 1, w0 = r() * 9, w1 = r() * 9;
    let off = 0; const put = (x, y, s) => { if (!GT.inside(x, y)) { if (s === SURF.GREEN || s === SURF.TEE || s === SURF.FAIRWAY) off++; return; } const i = y * N + x, was = lay.get(i); if (was === SURF.GREEN || was === SURF.TEE || (was === SURF.SAND && s !== SURF.GREEN) || (was === SURF.WATER && s !== SURF.PATH) || (was === SURF.PATH && s !== SURF.PATH)) return; lay.set(i, s); };
    const blob = (cx, cy, R, s, wob, stretch, turn) => { const c = Math.cos(turn || 0), q = Math.sin(turn || 0); for (let y = Math.floor(cy - R * 1.6); y <= cy + R * 1.6; y++) for (let x = Math.floor(cx - R * 1.6); x <= cx + R * 1.6; x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = (dx * c + dy * q) / (stretch || 1), v = (-dx * q + dy * c) * (stretch || 1), a = Math.atan2(v, u); if (Math.hypot(u, v) < R * (1 + (wob || 0) * Math.sin(a * 2 + w0) * 0.6 + (wob || 0) * Math.sin(a * 3 + w1) * 0.4)) put(x, y, s); } };
    const end = line[line.length - 1], pre = line[Math.max(0, line.length - 4)], dir = Math.atan2(end.y - pre.y, end.x - pre.x), a0 = Math.atan2(line[Math.min(3, line.length - 1)].y - tee.y, line[Math.min(3, line.length - 1)].x - tee.x);
    blob(pin.x, pin.y, par === 3 ? 2.25 : 2.5, SURF.GREEN, 0.16, 1.1, dir + r.range(-0.6, 0.6));
    { const bx = Math.abs(Math.cos(a0)) > Math.abs(Math.sin(a0)); for (let k = 0; k < 2; k++) put(Math.floor(tee.x) - (bx ? k * Math.sign(Math.cos(a0)) : 0), Math.floor(tee.y) - (bx ? 0 : k * Math.sign(Math.sin(a0))), SURF.TEE); }
    // The ponds of a ready-made hole keep their place beside the line from tee to flag, however that is pulled about.
    if (o.water && o.water.length) {
      const dx = pin.x - tee.x, dy = pin.y - tee.y, D = Math.hypot(dx, dy) || 1; for (const w of o.water) blob(tee.x + dx * w.t - dy / D * w.off, tee.y + dy * w.t + dx / D * w.off, w.r, SURF.WATER, 0.14, 1, w0);
      // A bridge runs from bank to bank, wherever the banks are: the new pond may have joined a lake. The shortest of a few ways is best.
      const wet = (x, y) => { if (!GT.inside(x, y)) return false; const i = y * N + x, q = lay.get(i); return q === SURF.WATER || q === SURF.PATH || (W.s[i] === SURF.WATER && q !== SURF.GREEN && q !== SURF.TEE); }, dry = (x, y) => { const q = GT.inside(x, y) ? lay.get(y * N + x) : SURF.TEE; return q === SURF.GREEN ? 'home' : q !== SURF.TEE && !wet(x, y) && GT.owned(W, x, y) && !W.b[y * N + x]; };
      const pave = q => { for (const i of q.cells) { if (lay.get(i) === SURF.WATER) dug.push(i); put(i % N, i / N | 0, SURF.PATH); } }, a = Math.atan2(dy, dx), mine = q => q && q.cells.every(i => GT.owned(W, i % N, i / N | 0)), best = L => L.filter(Boolean).sort((p, q) => p.v - q.v)[0];
      // Can you simply walk round the water to the green? Then a very long bridge is not wanted.
      const round = () => { const to = Math.floor(pin.y) * N + Math.floor(pin.x), Q = [Math.floor(tee.y) * N + Math.floor(tee.x)], seen = new Uint8Array(N * N); seen[Q[0]] = 1; for (let k = 0; k < Q.length; k++) { const x = Q[k] % N, y = Q[k] / N | 0; if (Q[k] === to) return true; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = (y + v) * N + x + u; if (GT.inside(x + u, y + v) && !seen[i] && !W.b[i] && !wet(x + u, y + v)) { seen[i] = 1; Q.push(i); } } } return false; };
      if (o.bridge !== undefined) {
        const q = best([0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8].map(t => { const b = (o.bridge + t) * Math.PI, q = Math.cos(b) < -0.86 ? null : GT.span(pin.x, pin.y, a + b, wet, dry); return mine(q) ? { v: q.len + Math.abs(t) * 3, q } : null; })); if (q) pave(q.q);
      }
      if (o.over !== undefined) {
        const q = best([2.4, -2.4, 3.6, -3.6, 4.8, -4.8, 6, -6, 1.2, -1.2].flatMap(w => [0, 0.35, -0.35].map(t => {
          const x = tee.x + dx * o.over + dy / D * w, y = tee.y + dy * o.over - dx / D * w; if (!wet(Math.floor(x), Math.floor(y))) return null; const f = GT.span(x, y, a + t, wet, dry), b = GT.span(x, y, a + t + Math.PI, wet, dry);
          return mine(f) && mine(b) ? { v: f.len + b.len + Math.abs(w - 2.4) * 0.12 + Math.abs(t), q: { cells: [...new Set([...b.cells, ...f.cells])] } } : null;
        }))); if (q && (q.q.cells.length < 11 || !round())) pave(q.q);
      }
    }
    const from = par === 3 ? len - 4.6 : Math.min(8.5, len * 0.3); let run = 0;
    for (let k = 1; k < line.length; k++) { run += GT.dist(line[k].x, line[k].y, line[k - 1].x, line[k - 1].y); if (run < from) { if (run < 7) blob(line[k].x, line[k].y, 1.1, -1); continue; } const near = len - run < 4, R = ((near ? 1.7 : 2.05) + Math.sin(run * 0.32 + w0) * 0.32) * wide; blob(line[k].x, line[k].y, R, SURF.FAIRWAY); }
    // A bunker or two that a poor approach will find.
    const n = o.bunkers === undefined ? (par === 3 ? 1 : 1 + (r() < 0.5 ? 1 : 0)) : o.bunkers; const side = r.chance(0.5) ? 1 : -1;
    // The fourth and fifth wait where drives come down on longer holes, and at the back corners of a short one.
    for (let k = 3; k < Math.min(n, 5) && par > 3; k++) { const run2 = k === 3 ? Math.min(len * 0.6, 21.5) : par === 5 ? Math.min(len * 0.78, 38) : Math.min(len * 0.68, 25), i = GT.clamp(Math.round(run2 / len * (line.length - 1)), 1, line.length - 2), p = line[i], t = Math.atan2(line[i + 1].y - line[i - 1].y, line[i + 1].x - line[i - 1].x), sd = k === 3 ? side : -side; blob(p.x - Math.sin(t) * 2.7 * wide * sd, p.y + Math.cos(t) * 2.7 * wide * sd, r.range(1.1, 1.35), SURF.SAND, 0.2, 1.35, t); }
    for (let k = 0; k < Math.min(n, par > 3 ? 3 : 5); k++) { if (k > 2) { const a = dir + (k === 3 ? side : -side) * 0.62; blob(pin.x + Math.cos(a) * 3.6, pin.y + Math.sin(a) * 3.6, r.range(0.95, 1.15), SURF.SAND, 0.2, 1.2, a + Math.PI / 2); continue; } const a = dir + (k === 2 ? Math.PI : (k ? -side : side) * r.range(1.1, 1.9)) , R = k === 2 ? 3.6 : 3.5; const bx = pin.x + Math.cos(a) * R, by = pin.y + Math.sin(a) * R; blob(bx, by, r.range(1, 1.25), SURF.SAND, 0.2, 1.2, a + Math.PI / 2); }
    // Its ponds stop short of the holes that are there, or nobody could get round those any more.
    if ([...lay.values()].includes(SURF.WATER)) for (const q of W.holes) for (const p of q.line || []) for (let y = Math.floor(p.y) - 3; y <= p.y + 3; y++) for (let x = Math.floor(p.x) - 3; x <= p.x + 3; x++) if (GT.inside(x, y) && lay.get(y * N + x) === SURF.WATER) lay.delete(y * N + x);
    const tiles = []; let cost = 0, greenWet = 0, unowned = 0, built = 0, green = 0; const native = GT.BIOMES[W.biome].native;
    for (const [i, s] of lay) { const x = i % N, y = i / N | 0; if (!GT.owned(W, x, y)) { unowned++; if (s !== -1) tiles.push({ i, s, bad: true }); continue; } if (W.b[i]) { built++; tiles.push({ i, s, bad: true }); continue; } if (s === -1) { if (W.o[i]) clear.add(i); continue; } if (s === SURF.GREEN) green++; if (W.s[i] === SURF.WATER) { if (s === SURF.GREEN || s === SURF.TEE) greenWet++; if (s !== SURF.PATH) continue; } const was = W.s[i]; if (s === SURF.FAIRWAY && (was === SURF.GREEN || was === SURF.TEE || was === SURF.PATH || was === SURF.SAND)) continue; if (was === SURF.TEE && s !== SURF.TEE || was === SURF.GREEN && (s === SURF.WATER || s === SURF.SAND)) continue; tiles.push({ i, s }); cost += GT.paintCost(W, i, s); }
    // On the links the long grass is cut back beside the fairway, or no ball would ever be seen again.
    if (native === SURF.DEEP) for (const [i, s] of [...lay]) if (s === SURF.FAIRWAY || s === SURF.GREEN) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = i % N + dx, y = (i / N | 0) + dy, j = y * N + x; if (GT.inside(x, y) && !lay.has(j) && (W.s[j] === SURF.DEEP || W.s[j] === SURF.BARE) && !GT.whyNot(W, x, y)) { lay.set(j, SURF.ROUGH); tiles.push({ i: j, s: SURF.ROUGH }); cost += GT.paintCost(W, j, SURF.ROUGH); } }
    for (const i of lay.keys()) if (W.o[i] && !clear.has(i) && !GT.SURFACES[lay.get(i)]?.turf && lay.get(i) !== SURF.SAND && lay.get(i) !== SURF.ROUGH) clear.add(i);
    if (len < GT.MIN_LEN) wrong.push(`Too short: a hole needs at least ${GT.far(GT.MIN_LEN)}.`); if (len > GT.MAX_LEN) wrong.push(`Too long: ${GT.far(GT.MAX_LEN)} is the most.`);
    if (off) wrong.push('Part of it hangs off the edge of the map.'); else if (unowned) wrong.push('Part of it is on land you do not own.'); if (built) wrong.push('A building is in the way.'); if (greenWet) wrong.push('The tee or the green would be under water.'); if (W.holes.length >= GT.MAX_HOLES) wrong.push('Eighteen holes is a full course.');
    for (const q of W.holes) if (tiles.some(t => !t.bad && t.s !== SURF.GREEN && t.i === GT.at(q.pin.x, q.pin.y))) { wrong.push(`It would cover the flag of hole ${W.holes.indexOf(q) + 1}.`); break; }
    if (tiles.some(t => !t.bad && t.s === SURF.GREEN && W.holes.some(q => GT.dist(q.tee.x, q.tee.y, pin.x, pin.y) < 3))) wrong.push('Too close to the tee of another hole.');
    for (const q of W.holes) { if (GT.dist(q.pin.x, q.pin.y, pin.x, pin.y) < 5.5) { wrong.push(`Too close to the green of hole ${W.holes.indexOf(q) + 1}.`); break; } if (GT.dist(q.tee.x, q.tee.y, tee.x, tee.y) < 2.5) { wrong.push(`Too close to the tee of hole ${W.holes.indexOf(q) + 1}.`); break; } }
    return { tee, pin, bends: h.bends, wet: tiles.filter(t => t.s === SURF.WATER && !t.bad).map(t => t.i), dug: tiles.filter(t => t.s === SURF.PATH && !t.bad && dug.includes(t.i) && W.s[t.i] !== SURF.WATER).map(t => t.i), line, len, par, tiles, clear: [...clear], cost: Math.round((cost + clear.size * GT.costOf(15)) * GT.HOLE_DEAL + GT.costOf(400)), wrong };
  };

  const NAMES = { start: ['Gentle', 'Crooked', 'Old', 'Lost', 'Hungry', 'Lazy', 'Windy', 'Sneaky', 'Quiet', 'Greedy', 'Wobbly', 'Long', 'Little', 'Cheeky', 'Sleepy', 'Grumpy', 'Lucky', 'Muddy'], end: ['Badger', 'Elbow', 'Kettle', 'Postman', 'Pancake', 'Vicar', 'Trombone', 'Sixpence', 'Dogleg', 'Goose', 'Teapot', 'Umbrella', 'Handkerchief', 'Wellington', 'Biscuit', 'Bishop', 'Marrow', 'Hat'] };
  GT.holeName = W => { for (let k = 0; k < 40; k++) { const n = `The ${GT.R.pick(NAMES.start)} ${GT.R.pick(NAMES.end)}`; if (!W.holes.some(h => h.name === n || h.name.split(' ')[2] === n.split(' ')[2])) return n; } return 'The Next One'; };

  // Make the greens and tees gentle enough to stand and putt on.
  function gentle(e, W, tiles, kind, keep) {
    const vs = new Set(); for (const t of tiles) if (t.s === kind && !t.bad) { const x = t.i % N, y = t.i / N | 0; vs.add(y * V + x).add(y * V + x + 1).add((y + 1) * V + x).add((y + 1) * V + x + 1); }
    const ok = [...vs].filter(k => { const x = k % V, y = k / V | 0; for (const [a, b] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) if (GT.inside(a, b) && (W.s[b * N + a] === SURF.WATER || W.b[b * N + a])) return false; return true; }); if (!ok.length) return;
    let m = 0, mx = 0, my = 0; for (const k of ok) { m += W.h[k]; mx += k % V; my += k / V | 0; } m /= ok.length; mx /= ok.length; my /= ok.length; let sx = 0, sy = 0, xx = 0, yy = 0; for (const k of ok) { const dx = k % V - mx, dy = (k / V | 0) - my; sx += dx * (W.h[k] - m); sy += dy * (W.h[k] - m); xx += dx * dx; yy += dy * dy; }
    const lim = kind === SURF.GREEN ? 0.09 : 0, gx = GT.clamp(xx ? sx / xx : 0, -lim, lim), gy = GT.clamp(yy ? sy / yy : 0, -lim, lim); for (const k of ok) e.high(k, m + gx * (k % V - mx) + gy * ((k / V | 0) - my) + (W.h[k] - m) * keep);
  }

  // Dig out the ponds of a ready-made hole, and lift a green that stands in one just clear of the water. The water runs on under a bridge.
  function flood(e, W, plan) {
    const lvl = GT.waterLevel(W, plan.wet), corners = i => { const x = i % N, y = i / N | 0; return [y * V + x, y * V + x + 1, (y + 1) * V + x, (y + 1) * V + x + 1]; }, low = new Set([...plan.wet, ...plan.dug].flatMap(corners)), isle = plan.tiles.filter(t => !t.bad && t.s === SURF.GREEN).flatMap(t => corners(t.i));
    if (isle.some(k => low.has(k))) for (const k of isle) if (!low.has(k)) e.high(k, lvl + 0.1875); for (const k of low) e.high(k, lvl);
    const own = new Set(plan.tiles.map(t => t.i)); GT.gradeBanks(e, W, low, lvl, i => !own.has(i) && (W.s[i] === SURF.GREEN || W.s[i] === SURF.TEE)); // its own green goes down with the bank, other people’s stay as they are
  }

  // How much a bank just in front of a tee stands in the way of a drive, 0 if the ball gets over it. L: the line of the hole.
  GT.bankAhead = function (W, tee, L) {
    let need = 0; const z = GT.heightAt(W, tee.x, tee.y), q = L.find(p => GT.dist(p.x, p.y, tee.x, tee.y) > 5) || L[L.length - 1], D = GT.dist(q.x, q.y, tee.x, tee.y) || 1, ux = (q.x - tee.x) / D, uy = (q.y - tee.y) / D;
    for (let d = 0.75; d < Math.min(7, D + 2); d += 0.5) for (const s of [-0.1, 0, 0.1]) { const x = tee.x + ux * d - uy * s * d, y = tee.y + uy * d + ux * s * d; if (GT.inside(x, y)) need = Math.max(need, GT.heightAt(W, x, y) - z - d * 0.13); }
    return need > 0.02 ? need : 0;
  };
  // A tee levelled into a slope would look straight at a bank, so it is built up until a drive clears it.
  function liftTee(e, W, plan) {
    const up = GT.bankAhead(W, plan.tee, plan.line); if (!up) return; const vs = new Set(); for (const t of plan.tiles) if (t.s === SURF.TEE && !t.bad) { const x = t.i % N, y = t.i / N | 0; for (const k of [y * V + x, y * V + x + 1, (y + 1) * V + x, (y + 1) * V + x + 1]) vs.add(k); }
    for (const k of vs) { const x = k % V, y = k / V | 0; if ([[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]].every(([a, b]) => !GT.inside(a, b) || (W.s[b * N + a] !== SURF.WATER && !W.b[b * N + a]))) e.high(k, Math.min(12, W.h[k] + Math.min(up, 2.5))); }
  }

  // Lay a planned hole on the land, inside an edit. It costs nothing by itself, so it can also be tried out on a copy (plans.js).
  GT.layHole = function (e, W, plan) {
    for (const i of plan.clear) e.obj(i, 0); gentle(e, W, plan.tiles, SURF.GREEN, 0.1); gentle(e, W, plan.tiles, SURF.TEE, 0); liftTee(e, W, plan); for (const t of plan.tiles) if (!t.bad) { e.surf(t.i, t.s); if (W.o[t.i] && t.s !== SURF.ROUGH) e.obj(t.i, 0); }
    if (plan.wet.length) flood(e, W, plan);
  };
  GT.addHole = function (plan, name) {
    if (plan.wrong.length) return { ok: false, why: plan.wrong[0], cost: plan.cost }; let h;
    const r = GT.edit('New hole', (e, W) => {
      e.pay(plan.cost); if (!GT.can(plan.cost)) return; GT.layHole(e, W, plan);
      h = { id: plan.id || W.nextId++, name: name || GT.holeName(W), tee: plan.tee, pin: plan.pin, bends: plan.bends, open: true, made: GT.S ? GT.S.day : 0, play: { n: 0, strokes: 0, aces: 0, best: 0, bestBy: '', water: 0 }, rate: null }; W.holes.push(h); GT.freshen(W, h); if (GT.shapeGreen) GT.shapeGreen(W, h, e, 1); if (GT.setTees) GT.setTees(W, h, e); e.also(() => { W.holes = W.holes.filter(q => q !== h); GT.emit('holes', W); });
    });
    if (r.ok) { r.hole = h; GT.emit('holes', GT.W); GT.emit('newHole', h); } return r;
  };
  // Move a tee or a pin by hand. The pin must stay on a green and the tee on a tee.
  GT.movePin = function (h, x, y) { const W = GT.W, p = { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 }; if (GT.surfAt(W, x, y) !== SURF.GREEN) return { ok: false, why: 'The flag has to stand on a green.' }; const old = h.pin; const r = GT.edit('Move flag', e => { h.pin = p; GT.freshen(W, h); e.also(() => { h.pin = old; GT.freshen(W, h); }); }); GT.emit('holes', W); return r; };
  GT.moveTee = function (h, x, y) { const W = GT.W, p = { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 }; if (GT.surfAt(W, x, y) !== SURF.TEE) return { ok: false, why: 'Paint a tee there first.' }; const old = h.tee; const r = GT.edit('Move tee', e => { const side = h.tees; h.tee = p; GT.freshen(W, h); if (GT.setTees) GT.setTees(W, h, e); e.also(() => { h.tee = old; h.tees = side; GT.freshen(W, h); }); }); GT.emit('holes', W); return r; };
  GT.moveBends = function (h, bends) { const old = h.bends; h.bends = bends; GT.freshen(GT.W, h); GT.emit('holes', GT.W); return old; };
  // Take a hole out of play. The grass stays, so it can be used again.
  GT.dropHole = function (h) { const W = GT.W; W.holes = W.holes.filter(q => q !== h); GT.undoClear(); GT.emit('holes', W); GT.emit('dropHole', h); };
  GT.reorder = function (h, to) { const W = GT.W, L = W.holes.filter(q => q !== h); L.splice(GT.clamp(to, 0, L.length), 0, h); W.holes = L; GT.emit('holes', W); };
  GT.openHoles = W => W.holes.filter(h => h.open && !h.wrong);
  GT.coursePar = W => GT.openHoles(W).reduce((a, h) => a + h.par, 0);

  // Work out length, par and whether the hole can be played at all.
  GT.freshen = function (W, h) {
    h.line = GT.holeLine(h); h.len = GT.lineLength(h.line); h.par = GT.parFor(h.len); h.wrong = null;
    if (GT.surfAt(W, h.tee.x, h.tee.y) !== SURF.TEE) h.wrong = 'The tee has been painted over.'; else if (GT.surfAt(W, h.pin.x, h.pin.y) !== SURF.GREEN) h.wrong = 'The flag is not on a green.'; else if (h.len < GT.MIN_LEN) h.wrong = 'It is too short.'; else if (!GT.route(W, h.tee.x, h.tee.y, h.pin.x, h.pin.y)) h.wrong = 'There is no dry way to walk to the green. Lay a path across the water.';
    h.stale = true;
  };

  const SORTS = [0.15, 0.6, 0.98].map(skill => ({ skill, reach: GT.reachOf(skill) }));      // about a 30 handicap, an 11 and a professional
  // Judge a hole. All marks are out of 10. notes say in plain words what is good and what to change.
  GT.rateHole = function (W, h) {
    const rnd = GT.rng(h.id * 31 + 7), wind = { x: 0, y: 0 }, avg = [], ROUNDS = 14; let water = 0, sand = 0, out = 0, shots = 0, lo = 99, hi = 0;
    SORTS.forEach((g, k) => { let s = 0; for (let i = 0; i < ROUNDS; i++) { const q = GT.playOut(W, g, h, wind, rnd, 12); s += q.n; if (k < 2) { water += q.water; sand += q.sand; out += q.out; shots += q.n - q.putts; } if (k === 1) { lo = Math.min(lo, q.n); hi = Math.max(hi, q.n); } } avg.push(s / ROUNDS); });
    const L = h.line, pts = [0, 0.3, 0.6, 1].map(t => L[Math.round((L.length - 1) * t)]), beauty = pts.reduce((a, p) => a + GT.viewAt(W, p.x, p.y), 0) / pts.length;
    const seen = { water: 0, sand: 0, trees: 0 }, high = new Set(); let greenN = 0, fairN = 0; for (const p of L) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = Math.floor(p.x) + dx, y = Math.floor(p.y) + dy; if (!GT.inside(x, y)) continue; const i = y * N + x; if (W.s[i] === SURF.WATER) seen.water++; else if (W.s[i] === SURF.SAND) seen.sand++; else if (W.s[i] === SURF.FAIRWAY) fairN++; else if (W.s[i] === SURF.GREEN) greenN++; if (W.o[i]) seen.trees++; if (W.o[i] > OBJ.REEDS) high.add(i); }
    const f = n => 1 - Math.exp(-n / 22); let bend = 0; if (h.bends.length) { const a = Math.atan2(h.pin.y - h.tee.y, h.pin.x - h.tee.x); for (const b of h.bends) bend = Math.max(bend, Math.abs(Math.sin(Math.atan2(b.y - h.tee.y, b.x - h.tee.x) - a)) * GT.dist(b.x, b.y, h.tee.x, h.tee.y)); }
    const climb = Math.abs(GT.heightAt(W, h.pin.x, h.pin.y) - GT.heightAt(W, h.tee.x, h.tee.y));
    const over = avg[1] - h.par, tough = GT.clamp(1.2 + over * 3.4 + (avg[2] - h.par + 0.5) * 1.5, 1, 10);
    const interest = GT.clamp(1.5 + f(seen.water) * 2.4 + f(seen.sand * 1.6) * 2.2 + f(seen.trees * 0.8) * 1.3 + Math.min(1.5, bend * 0.22) + Math.min(1.1, climb * 0.7) + Math.min(1, (hi - lo) * 0.2) + Math.min(0.9, high.size * 0.18) + (GT.SLOPES ? GT.SLOPES[GT.slopeOf(h)].fun : 0) + (GT.turfFun ? GT.turfFun(W) : 0), 0, 10);
    const pain = Math.max(0, avg[0] - h.par - 3.4) * 1.3 + Math.max(0, over - 1.9) * 1.2, fun = GT.clamp(interest * 0.55 + beauty * 0.45 + 0.6 - pain, 0, 10), notes = [], per = n => n / (ROUNDS * 2);
    if (water && per(water) > 0.9) notes.push(['bad', 'Water swallows about a ball a round. Give weaker golfers a dry way past it.']); else if (seen.water > 6 && water) notes.push(['good', 'The water makes people think twice.']);
    if (GT.bankAhead(W, h.tee, L) > 0.35) notes.push(['bad', 'The bank in front of the tee stops the ball. Lower it, or raise the tee, under Hills.']);
    if (per(out) > 0.35) notes.push(['bad', 'Too many shots fly off your land. Move it in, or buy the plot next door.']);
    if (seen.sand === 0) notes.push(['tip', 'No bunkers anywhere. One by the green would make the approach matter.']); else if (per(sand) > 1.6) notes.push(['bad', 'It is more beach than golf hole. Take out a bunker or two.']);
    if (high.size) notes.push(L.length > 1 && GT.tallWay(W, h.tee.x, h.tee.y, L[Math.min(L.length - 1, Math.round(L.length * 0.2))].x, L[Math.min(L.length - 1, Math.round(L.length * 0.2))].y, 0) ? ['bad', 'A tall tree stands right in front of the tee. Nobody can hit over it.'] : ['good', 'The tall trees make people choose a side.']);
    if (seen.trees < 8 && seen.water < 6) notes.push(['tip', 'It is a bit bare. Trees, water or flowers would lift the view.']); if (beauty > 6.8) notes.push(['good', 'A lovely place to stand, whatever the score.']);
    if (!bend && h.par > 3 && interest < 5) notes.push(['tip', 'It is dead straight. A bend would give people a choice.']); if (greenN && greenN / Math.max(1, new Set(L.map(p => p.x)).size) < 0.1) notes.push(['tip', 'The green is tiny.']);
    if (GT.slopeOf && GT.slopeOf(h) === 3) notes.push(avg[0] - h.par > 3.2 ? ['bad', 'The green is wild and beginners are lost on it. Make it gentler.'] : ['good', 'The green is wild. People talk about it afterwards.']);
    if (tough > 8) notes.push(['bad', 'Beginners will be here until dark.']); else if (tough < 2.2) notes.push(['tip', 'Good players will find it too easy.']); if (h.par > 3 && fairN < h.len) notes.push(['tip', 'There is hardly any fairway to hit.']);
    h.rate = { avg, tough, beauty, interest, fun, water: per(water), sand: per(sand), notes }; h.stale = false; return h.rate;
  };
  // Marks for the whole course: the average hole, with something extra for variety and for having a full round.
  GT.rateCourse = function (W) {
    const L = GT.openHoles(W); if (!L.length) return { fun: 0, beauty: 0, tough: 0, variety: 0, all: 0 }; for (const h of L) if (!h.rate || h.stale) GT.rateHole(W, h); const m = k => L.reduce((a, h) => a + h.rate[k], 0) / L.length, pars = new Set(L.map(h => h.par)).size, sd = Math.sqrt(L.reduce((a, h) => a + (h.rate.tough - m('tough')) ** 2, 0) / L.length);
    const variety = GT.clamp((pars - 1) * 2.4 + sd * 1.3 + Math.min(3, L.length / 6), 0, 10); return { fun: m('fun'), beauty: m('beauty'), tough: m('tough'), variety, all: GT.clamp(m('fun') * 0.8 + variety * 0.2, 0, 10) };
  };

  // When the land changes, look again at the holes it touches. Marks are worked out a little later, one hole at a time.
  GT.on('land', b => { const W = GT.W; if (!W) return; for (const h of W.holes) if (!h.line || h.line.some(p => p.x > b.x0 - 7 && p.x < b.x1 + 8 && p.y > b.y0 - 7 && p.y < b.y1 + 8)) GT.freshen(W, h); });
  GT.on('build', () => { const W = GT.W; if (W) for (const h of W.holes) GT.freshen(W, h); });
  GT.on('enter', W => { for (const h of W.holes) if (!h.line) GT.freshen(W, h); });
  let wait = 0; GT.judge = function (dt) { wait -= dt; if (wait > 0 || !GT.W) return; const h = GT.W.holes.find(q => q.stale && !q.wrong); if (h) { GT.rateHole(GT.W, h); GT.emit('rated', h); wait = 0.15; } else wait = 0.5; };     // the page calls this in real time, so it works while paused
})();
