// What is under a piece of land. Everything is worked out from its seed, so a save only has to keep what changed.
// The rock is a lattice of points, half a tile apart: point (c, r) lies at x = c / 2, depth = r / 2.
export function rng(seed) { let s = (seed * 2654435761 ^ 0x9e3779b9) >>> 0; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; r.in = (a, b) => a + r() * (b - a); r.int = (a, b) => Math.floor(r.in(a, b + 1)); r.pick = l => l[Math.floor(r() * l.length)]; r.norm = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()); return r; }
export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const KINDS = ['prairie', 'desert', 'snow', 'forest'];
// How long a step takes in each kind of rock. The last one is granite, which only a better bit goes through.
export const ROCK = [{ name: 'Soil', hard: 1 }, { name: 'Clay', hard: 1.3 }, { name: 'Sandstone', hard: 1.9 }, { name: 'Limestone', hard: 2.8 }, { name: 'Granite', hard: 6 }];
export const GRANITE = 4, PER = 5200;   // barrels at each point full of oil, on the first lands

// good: 0 dry, 1 some oil, 2 plenty. A shape in the rock can hold oil, gas, or nothing but water. Oil and water look the same until a drill gets there.
export function makeLand({ seed, level = 1, good = 1, kind = 'prairie', sea = false }) {
  const r = rng(seed), L = Math.min(level, 6), W = 10 + L * 2, D = L > 3 ? 9 : 8, H = 11 + L * 2, C = W * 2 + 1, R = H * 2 + 1, N = C * R, at = (c, y) => y * C + c;
  const pockets = [], v = r(), want = good === 0 ? 0 : good === 1 ? (v < .2 ? 1 : 2) + (L > 2) : 3 + (L > 1) + (L > 3), wet = good === 0 ? (v < .15 ? 1 : v < .55 ? 2 : v < .93 ? 3 : 4) + (L > 2) : r() < .6 ? 1 : 0, far = (p, q) => Math.hypot((p.x - q.x) / 1.25, p.y - q.y);
  const put = (kind, a, b, lo, hi) => { for (let go = 0; go < 240; go++) { const p = { kind, a, b, x: r.in(a + 2, C - 3 - a), y: r.in(R * lo, R * hi), tilt: r.in(-.35, .35), w: r.in(0, 6) }; if (p.y + b > R - 3 || p.y - b < 7 || pockets.some(q => far(p, q) < ((p.a + q.a) * .56 + 2) * (1 - go / 700))) continue; pockets.push(p); return; } };
  for (let k = 0; k < want; k++) { const big = (want === 1 ? 1.35 : good === 2 && k === 0 ? 1.25 : r.in(.8, 1.08)) * (1 + L * .07); put('oil', r.in(3.3, 4.5) * big, r.in(1.8, 2.4) * big, k === 0 ? .3 : .4, k === 0 ? .5 : .92); }
  for (let k = 0; k < wet; k++) { const big = r.in(.8, k ? 1.1 : 1.35) * (1 + L * .07); put('water', r.in(3.3, 4.5) * big, r.in(1.8, 2.4) * big, k === 0 && !good ? .3 : .4, k === 0 && !good ? .5 : .92); }
  const gas = L > 1 ? r.int(1, L > 3 ? 3 : 2) : 0; for (let k = 0; k < gas; k++) put('gas', r.in(2, 2.9), r.in(1.4, 1.9), .25, .8);
  const field = new Float32Array(N).fill(-1), pid = new Int8Array(N).fill(-1), rock = new Uint8Array(N), layer = new Float32Array(N), near = new Int8Array(N).fill(-1);
  const wave = [r.in(0, 6), r.in(0, 6), r.in(0, 6)], cut = [.13, .36, .68].map(v => v + r.in(-.03, .03)), edge = (c, k) => (cut[k] + .022 * Math.sin(c * .28 + wave[k]) + .012 * Math.sin(c * .71 + wave[2 - k])) * R;
  const lumps = Array.from({ length: 2 + L * 2 }, () => ({ x: r.in(1, C - 2), y: r.in(R * .2, R * .92), s: r.in(1.2, 2.5), w: r.in(.8, 1.7) }));
  const E = [0, 1, 2].map(k => Float64Array.from({ length: C }, (_, c) => edge(c, k))), part = v => v < 0 ? 0 : v > 1 ? 1 : v;
  for (let y = 0; y < R; y++) for (let c = 0; c < C; c++) {
    const i = at(c, y), e0 = E[0][c], e1 = E[1][c], e2 = E[2][c]; rock[i] = y < e0 ? 0 : y < e1 ? 1 : y < e2 ? 2 : 3; layer[i] = part((y - e0) * .5 + .5) + part((y - e1) * .5 + .5) + part((y - e2) * .5 + .5); let best = -9;
    // The wavy edge adds .17 at most, so a shape too far off to be the nearest needs no more sums.
    for (let k = 0; k < pockets.length; k++) { const p = pockets[k], dx = c - p.x, dy = y - p.y - dx * p.tilt * .3, flat = 1 - Math.hypot(dx / p.a, dy / p.b); if (flat + .171 <= best) continue; const a = Math.atan2(dy, dx), f = flat + .11 * Math.sin(a * 3 + p.w) + .06 * Math.sin(a * 5 + p.w * 2); if (f > best) { best = f; near[i] = k; } }
    field[i] = Math.max(-1, best); if (best > 0) pid[i] = near[i]; else if (y > 5 && best < -.25) for (const l of lumps) { const dy = y - l.y; if (dy < l.s && -dy < l.s && Math.hypot((c - l.x) / l.w, dy) < l.s) { rock[i] = GRANITE; break; } }
  }
  // Oil floats on water, so a pocket has its water at the bottom.
  const count = pockets.map(() => new Array(R).fill(0)); for (let i = 0; i < N; i++) if (pid[i] >= 0) count[pid[i]][i / C | 0]++;
  pockets.forEach((p, k) => { const rows = count[k]; let top = R, low = 0; for (let y = 0; y < R; y++) { const n = rows[y]; if (n) { top = Math.min(top, y); low = y; } } const deep = p.kind === 'oil' && L + k > 1 && r() < .6 ? Math.max(1, Math.round((low - top) * .28)) : 0; Object.assign(p, { rows, top, low, water: low + 1 - deep }); let n = 0; for (let y = top; y < p.water; y++) n += rows[y]; p.n = n; const each = PER * (1 + .5 * (level - 1)); p.push = p.kind === 'water' ? .05 : Math.max(.1, Math.min(1, .08 + .5 * p.y / R + .42 * hash(seed, k, 77) + (p.kind === 'gas' ? .12 : 0))); p.size = Math.round(rows.reduce((a, v) => a + v, 0) * each); p.bbl = p.kind === 'water' ? 0 : Math.round(n * each * (p.kind === 'gas' ? .6 : 1)); });
  // The top: trees and boulders in the way.
  const tiles = new Uint8Array(W * D), T = (x, z) => z * W + x;
  for (let z = 1; z < D; z++) for (let x = 0; x < W; x++) if (!sea && !tiles[T(x, z)]) { const v = r(); if (v < (kind === 'forest' ? .3 : kind === 'desert' ? .07 : .15)) tiles[T(x, z)] = 1; else if (v > .955) tiles[T(x, z)] = 2; }
  return { seed, level, good, kind, sea, W, D, H, C, R, N, at, pockets, field, pid, near, rock, layer, tiles, bbl: pockets.reduce((a, p) => a + (p.kind === 'oil' ? p.bbl : 0), 0) };
}
// Which row the oil has sunk to, as a pocket empties from the top down.
export function levelOf(p, left) { if (p.kind === 'water') return p.top - 1; let out = p.n * (1 - Math.max(0, Math.min(1, left / Math.max(1, p.bbl)))); if (p.kind !== 'oil') return left > 0 ? p.top - 1 : p.low + 1; for (let y = p.top; y < p.water; y++) { if (out < p.rows[y]) return y - .5 + out / p.rows[y]; out -= p.rows[y]; } return p.water; }
