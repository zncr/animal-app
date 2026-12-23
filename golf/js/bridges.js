// Bridges. A path laid over water is a bridge, and it is worked out here as one whole thing rather than square by square:
// where its middle runs, how wide it is, which banks it stands on and how high it rises. The drawing and the walking both use this.
(() => {
  const { N, SURF, clamp, lerp } = GT, V = N + 1;
  const DECK = 0.14;                                                     // how far a deck stands clear of the water
  const isWater = (W, x, y) => GT.inside(x, y) && W.s[y * N + x] === SURF.WATER, isPath = (W, x, y) => GT.inside(x, y) && W.s[y * N + x] === SURF.PATH, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // Is there water on both sides of a square, going round it? That finds a slanting way, whose squares only meet the water at their corners.
  const ROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  function between(W, x, y) {
    const w = ROUND.map(([dx, dy]) => isWater(W, x + dx, y + dy)), arcs = []; for (let k = 0; k < 8; k++) if (w[k] && !w[(k + 7) % 8]) { let n = 1; while (n < 8 && w[(k + n) % 8]) n++; arcs.push(k + (n - 1) / 2); }
    return arcs.some((a, i) => arcs.some((b, j) => { if (j <= i) return false; const d = Math.abs(a - b) % 8; return Math.min(d, 8 - d) >= 2.75; }));
  }
  // Which path squares stand over water: those with water on two opposite sides, and the corners where a way turns.
  function squares(W) {
    const on = new Uint8Array(N * N), reach = (x, y, dx, dy) => { for (let k = 1; k < 5; k++) { if (isWater(W, x + dx * k, y + dy * k)) return true; if (!isPath(W, x + dx * k, y + dy * k)) return false; } return false; };
    for (let i = 0; i < N * N; i++) if (W.s[i] === SURF.PATH) { const x = i % N, y = i / N | 0; if ((reach(x, y, -1, 0) && reach(x, y, 1, 0)) || (reach(x, y, 0, -1) && reach(x, y, 0, 1)) || between(W, x, y)) on[i] = 1; }
    const more = []; for (let i = 0; i < N * N; i++) if (W.s[i] === SURF.PATH && !on[i]) {
      const x = i % N, y = i / N | 0; let w = 0, b = 0, dry = 0; for (const [dx, dy] of SIDES) { if (!GT.inside(x + dx, y + dy)) continue; if (isWater(W, x + dx, y + dy)) w++; else if (on[(y + dy) * N + x + dx]) b++; else if (!isPath(W, x + dx, y + dy)) dry++; }
      if (b && (w >= 2 || (w && !dry))) more.push(i);
    }
    for (const i of more) on[i] = 1; return on;
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // How far p is from the stretch between a and b, and how far along that is.
  const off = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1e-9, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L, 0, 1); return { t, d: Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) }; };
  // The squares to step on from one to another, going round corners rather than across them.
  function way(cells, a, b) {
    const by = new Map(cells.map(c => [c.i, c])), from = new Map([[a.i, null]]), Q = [a]; for (let k = 0; k < Q.length; k++) { const c = Q[k]; if (c === b) break; for (const [dx, dy] of SIDES) { const q = by.get(c.i + dy * N + dx); if (q && !from.has(q.i)) { from.set(q.i, c); Q.push(q); } } }
    const out = []; for (let c = b; c; c = from.get(c.i)) out.push(c); return from.has(b.i) ? out.reverse() : [a, b];
  }
  // Leave out the points that hardly matter, so that a staircase of squares becomes the straight line it was meant to be.
  function simple(P, tol) {
    if (P.length < 3) return P.slice(); let far = 0, k = 0; const a = P[0], b = P[P.length - 1]; for (let i = 1; i < P.length - 1; i++) { const d = off(P[i], a, b).d; if (d > far) { far = d; k = i; } }
    return far <= tol ? [a, b] : simple(P.slice(0, k + 1), tol).concat(simple(P.slice(k), tol).slice(1));
  }

  // One deck through some squares. join: a point on another deck to start from, for a branch.
  function deck(W, on, cells, join) {
    const land = []; for (const c of cells) for (const [dx, dy] of SIDES) { const x = c.x - 0.5 + dx, y = c.y - 0.5 + dy; if (GT.inside(x, y) && !isWater(W, x, y) && !on[y * N + x]) land.push({ x: x + 0.5, y: y + 0.5, c }); }
    // The two ends: the pieces of bank furthest apart, or a bank and the far tip when it goes nowhere.
    let A = null, B = null, best = -1;
    if (join) { A = join; for (const q of land) { const d = dist(q, join); if (d > best) { best = d; B = q; } } }
    else { for (const p of land) for (const q of land) { const d = dist(p, q); if (d > best) { best = d; A = p; B = q; } } if (land.length === 1) { A = land[0]; B = null; } }
    const start = A || cells[0], tip = cells.reduce((m, c) => dist(c, start) > dist(m, start) ? c : m, cells[0]); if (!B || (A && dist(tip, start) > dist(B, start) * 1.4 + 2)) B = null;
    if (!A) { A = cells.reduce((m, c) => dist(c, tip) > dist(m, tip) ? c : m, cells[0]); }
    const near = q => { const L = land.filter(p => dist(p, q) < 1.7); return { x: L.reduce((a, p) => a + p.x, 0) / L.length, y: L.reduce((a, p) => a + p.y, 0) / L.length }; };
    const a = land.includes(A) ? near(A) : { x: A.x, y: A.y }, b = B ? near(B) : { x: tip.x, y: tip.y }, dryA = land.includes(A), dryB = !!B;
    const cA = A.c || cells.reduce((m, c) => dist(c, A) < dist(m, A) ? c : m, cells[0]), cB = B ? B.c : tip; let P = simple([a, ...way(cells, cA, cB), b], clamp(dist(a, b) * 0.12, 1.05, 1.7)).map(p => ({ x: p.x, y: p.y }));
    if (P.length === 2 && dist(P[0], P[1]) < 0.3) { P[1] = { x: P[0].x + 1, y: P[0].y }; }
    // A long straight one lies along its own squares, whichever bits of bank it happens to touch.
    if (P.length === 2 && cells.length > 3 && !join) {
      const n = cells.length, mx = cells.reduce((s, c) => s + c.x, 0) / n, my = cells.reduce((s, c) => s + c.y, 0) / n; let xx = 0, yy = 0, xy = 0; for (const c of cells) { xx += (c.x - mx) ** 2; yy += (c.y - my) ** 2; xy += (c.x - mx) * (c.y - my); }
      const m = (xx + yy) / 2, r = Math.hypot((xx - yy) / 2, xy); if (m + r > (m - r) * 3.2) { let t = 0.5 * Math.atan2(2 * xy, xx - yy); if (Math.cos(t) * (P[1].x - P[0].x) + Math.sin(t) * (P[1].y - P[0].y) < 0) t += Math.PI; const L = Math.max(dist(P[0], P[1]), 1); P = [{ x: mx - Math.cos(t) * L / 2, y: my - Math.sin(t) * L / 2 }, { x: mx + Math.cos(t) * L / 2, y: my + Math.sin(t) * L / 2 }]; }
    }
    // Each stretch moves sideways to the middle of its squares, which also says how wide it is.
    const S = P.slice(1).map((q, k) => { const p = P[k], L = dist(p, q) || 1; return { a: p, b: q, L, ux: (q.x - p.x) / L, uy: (q.y - p.y) / L, n: 0, s: 0, lo: 99, hi: -99 }; });
    for (const c of cells) { const s = S.reduce((m, q) => off(c, q.a, q.b).d < off(c, m.a, m.b).d ? q : m, S[0]), d = -(c.x - s.a.x) * s.uy + (c.y - s.a.y) * s.ux, t = (c.x - s.a.x) * s.ux + (c.y - s.a.y) * s.uy; if (Math.abs(d) > 2.6) continue; s.n++; s.s += d; s.lo = Math.min(s.lo, t); s.hi = Math.max(s.hi, t); }
    let wide = 0, len = 0; for (const s of S) { const d = s.n ? s.s / s.n : 0; for (const p of ['a', 'b']) s[p] = { x: s[p].x - s.uy * d, y: s[p].y + s.ux * d }; if (s.n) { const c = Math.abs(s.ux) + Math.abs(s.uy), run = s.hi - s.lo + 1 / Math.max(Math.abs(s.ux), Math.abs(s.uy)); wide += s.n / c; len += Math.max(run, 1) / 1; } }
    const half = clamp(0.47 * wide / Math.max(len, 1), 0.43, 2.2);
    const C = [S[0].a]; for (let k = 1; k < S.length; k++) { const p = S[k - 1], q = S[k], z = p.ux * q.uy - p.uy * q.ux; if (Math.abs(z) < 0.2) C.push({ x: (p.b.x + q.a.x) / 2, y: (p.b.y + q.a.y) / 2 }); else { const t = ((q.a.x - p.a.x) * q.uy - (q.a.y - p.a.y) * q.ux) / z; C.push({ x: p.a.x + p.ux * t, y: p.a.y + p.uy * t }); } } C.push(S[S.length - 1].b);
    // Run each end on until the whole width of it is on dry land, or stop at the last square if there is no bank to reach.
    const dry = (x, y) => { x = Math.floor(x); y = Math.floor(y); return GT.inside(x, y) && !isWater(W, x, y) && !on[y * N + x]; };
    const finish = (s, dir, isDry, bank, at) => {
      const ux = s.ux * dir, uy = s.uy * dir, base = dir > 0 ? s.b : s.a, last = dir > 0 ? s.hi - s.L : -s.lo, mine = s.n ? last : 0; if (at) return at;
      if (!isDry) return { x: base.x + ux * (mine + 0.5), y: base.y + uy * (mine + 0.5) };
      for (let t = mine; t < mine + 5; t += 0.1) { let ok = true; for (const w of [-0.8, 0, 0.8]) if (!dry(base.x + ux * t - uy * half * w, base.y + uy * t + ux * half * w)) ok = false; if (ok) return { x: base.x + ux * (t + 0.3), y: base.y + uy * (t + 0.3) }; }
      C[dir > 0 ? 'push' : 'unshift']({ x: bank.x, y: bank.y }); return null;
    };
    const e0 = finish(S[0], -1, dryA, a, join ? join : null); if (e0) C[0] = e0; const e1 = finish(S[S.length - 1], 1, dryB, b, null); if (e1) C[C.length - 1] = e1;
    // Little steps all the way along, with the corners eased.
    let L = C; for (let k = 0; k < 2 && L.length > 2; k++) { const Q = [L[0]]; for (let i = 1; i < L.length - 1; i++) { const r = p => { const d = dist(p, L[i]) || 1, t = Math.min(0.4, 0.9 / d); return { x: lerp(L[i].x, p.x, t), y: lerp(L[i].y, p.y, t) }; }; Q.push(r(L[i - 1]), r(L[i + 1])); } Q.push(L[L.length - 1]); L = Q; }
    const pts = []; let run = 0; for (let i = 1; i < L.length; i++) { const d = dist(L[i - 1], L[i]), n = Math.max(1, Math.round(d / 0.2)); for (let k = i > 1 ? 1 : 0; k <= n; k++) pts.push({ x: lerp(L[i - 1].x, L[i].x, k / n), y: lerp(L[i - 1].y, L[i].y, k / n), s: run + d * k / n }); run += d; }
    pts.forEach((p, i) => { const u = pts[Math.max(0, i - 1)], v = pts[Math.min(pts.length - 1, i + 1)], d = dist(u, v) || 1; p.nx = -(v.y - u.y) / d; p.ny = (v.x - u.x) / d; });
    // Level with the bank at both ends, clear of the water between, and a little higher in the middle.
    let water = 99; for (const c of cells) { const k = (c.y - 0.5) * V + c.x - 0.5; water = Math.min(water, W.h[k], W.h[k + 1], W.h[k + V], W.h[k + V + 1]); }
    const low = water + DECK, hA = dryA ? GT.heightAt(W, pts[0].x, pts[0].y) + 0.02 : join ? join.h : low, hB = dryB ? GT.heightAt(W, pts[pts.length - 1].x, pts[pts.length - 1].y) + 0.02 : low;
    const bow = (dryA && dryB ? clamp(run * 0.045, 0.1, 0.4) : 0) * (half > 0.8 ? 0.6 : 1) * (C.length > 2 ? 0.6 : 1); let lack = 0;
    for (const p of pts) { const t = run ? p.s / run : 0, e = Math.min(1, Math.min(dryA || join ? t : 1, dryB ? 1 - t : 1) * run / 0.9); p.h = Math.max(lerp(hA, hB, t), lerp(t < 0.5 ? hA : hB, low, e)) + bow * 4 * t * (1 - t); lack = Math.max(lack, (GT.heightAt(W, p.x, p.y) + 0.02 - p.h) / Math.max(0.25, 4 * t * (1 - t))); }
    if (lack > 0) for (const p of pts) { const t = run ? p.s / run : 0; p.h += Math.min(lack, 1.2) * 4 * t * (1 - t); }
    return { pts, half, len: run, water, dryA, dryB, join: !!join, cells };
  }

  // Every bridge on a course. Worked out again only when the land has changed.
  let last = { W: null };
  GT.bridges = function (W) {
    if (last.W === W && last.rev === W.rev) return last; const on = squares(W), of = new Map(), decks = [], seen = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      if (!on[i] || seen[i]) continue; const cells = [], Q = [i]; seen[i] = 1; while (Q.length) { const k = Q.pop(), x = k % N, y = k / N | 0; cells.push({ i: k, x: x + 0.5, y: y + 0.5 }); for (const [dx, dy] of SIDES) { const j = (y + dy) * N + x + dx; if (GT.inside(x + dx, y + dy) && on[j] && !seen[j]) { seen[j] = 1; Q.push(j); } } }
      const mine = [deck(W, on, cells, null)], gap = c => { let b = null; for (const D of mine) for (const p of D.pts) { const d = dist(p, c) - D.half; if (!b || d < b.d) b = { d, p, D }; } return b; };
      // Whatever the first deck does not cover gets a branch of its own.
      for (let k = 0; k < 7; k++) {
        const left = cells.filter(c => gap(c).d > 0.78); if (!left.length) break; const g = [left[0]], rest = new Set(left.slice(1)); for (let n = 0; n < g.length; n++) for (const c of rest) if (Math.abs(c.x - g[n].x) + Math.abs(c.y - g[n].y) < 1.1) { rest.delete(c); g.push(c); }
        const c0 = g.reduce((m, c) => gap(c).d < gap(m).d ? c : m, g[0]), at = gap(c0); mine.push(deck(W, on, g, { x: at.p.x, y: at.p.y, h: at.p.h }));
      }
      for (const c of cells) of.set(c.i, mine); decks.push(...mine);
    }
    return last = { W, rev: W.rev, on, of, decks };
  };

  // Where somebody at (x, y) stands if a bridge is under them: a little nearer its middle, and up on the deck. Null anywhere else.
  // It comes on gently over the last half square of the bank, so that nobody jumps as they step on.
  GT.onDeck = function (W, x, y) {
    const G = GT.bridges(W); if (!G.decks.length) return null; const cx = Math.floor(x), cy = Math.floor(y); let D = null, near = 0.6;
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) { if (!GT.inside(i, j)) continue; const m = G.of.get(j * N + i); if (!m) continue; const d = Math.hypot(Math.max(i - x, 0, x - i - 1), Math.max(j - y, 0, y - j - 1)); if (d < near) { near = d; D = m; } }
    if (!D) return null; let best = null; for (const d of D) for (let k = 0; k < d.pts.length; k++) { const p = d.pts[k], q = Math.hypot(p.x - x, p.y - y) - d.half; if (!best || q < best.q) best = { q, p, d }; }
    const { p, d } = best, w = 1 - near / 0.6, side = (x - p.x) * p.nx + (y - p.y) * p.ny, room = Math.max(0.12, d.half - 0.2), to = clamp(side * room / (d.half + 0.3), -room, room), nx = x + p.nx * (to - side) * w, ny = y + p.ny * (to - side) * w, g = GT.heightAt(W, nx, ny);
    return { x: nx, y: ny, h: lerp(g, Math.max(g, p.h), near > 0 ? w : 1) };
  };

  /* ---------- laying them ---------- */
  // The squares to pave for a bridge from (x, y) going along ang: over the water that is there and on to the far bank.
  // wet and dry say what each square is, or would be; dry may say 'home' for the green it is leaving. Null if there is no bank to be had.
  GT.span = function (x, y, ang, wet, dry, most) {
    const out = [], c = Math.cos(ang), s = Math.sin(ang); let was = null, over = false; const add = (a, b) => { const i = b * N + a; if (wet(a, b) && !out.includes(i)) out.push(i); };
    for (let k = 0; k < (most || 18); k += 0.2) {
      const a = Math.floor(x + c * k), b = Math.floor(y + s * k); if (was && was.a === a && was.b === b) continue; if (!GT.inside(a, b)) return null;
      if (was && was.a !== a && was.b !== b) { if (wet(a, was.b)) add(a, was.b); else if (wet(was.a, b)) add(was.a, b); }
      if (wet(a, b)) { over = true; add(a, b); } else if (over) { const d = dry(a, b); if (d === 'home') { over = false; out.length = 0; } else return d ? { cells: out, len: k, to: { x: a, y: b } } : null; } was = { a, b };
    }
    return null;
  };
  // Bridges from before they knew where to stop: carry on to the bank any end that was left just short of one.
  GT.mendBridges = function (W) {
    let n = 0; const wet = (x, y) => isWater(W, x, y), dry = (x, y) => GT.inside(x, y) && !isWater(W, x, y) && GT.owned(W, x, y) && !W.b[y * N + x];
    for (const D of GT.bridges(W).decks.slice()) {
      if (!D.dryA || D.dryB || D.half > 0.8) continue; const p = D.pts, e = p[p.length - 1], q = p[Math.max(0, p.length - 6)], a0 = Math.atan2(e.y - q.y, e.x - q.x), from = { x: e.x - Math.cos(a0) * 0.6, y: e.y - Math.sin(a0) * 0.6 }; let best = null;
      for (const t of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) { const r = GT.span(from.x, from.y, a0 + t, wet, dry, 4.2); if (r && r.cells.every(i => GT.owned(W, i % N, i / N | 0)) && (!best || r.len + Math.abs(t) < best.v)) best = { v: r.len + Math.abs(t), r }; }
      if (best) { for (const i of best.r.cells) { W.s[i] = SURF.PATH; W.o[i] = 0; } n++; }
    }
    if (n) W.rev++; return n;
  };
})();
