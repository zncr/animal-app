// The best way over the land for a pipe: short, and not up and down more hills than it must.
import { N, CELL } from './data.js';
import { X, Y, at, inside } from './geology.js';
export function pathLength(w, path) { let l = 0; for (let k = 1; k < path.length; k++) l += Math.hypot((X(path[k]) - X(path[k - 1])) * CELL, (Y(path[k]) - Y(path[k - 1])) * CELL, w.height[path[k]] - w.height[path[k - 1]]); return l; }
export function route(w, a, b, careful = 0) {
  const n = N * N, g = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), heap = [[0, a]], est = i => Math.hypot(X(i) - X(b), Y(i) - Y(b)) * CELL;
  g[a] = 0; const top = Math.max(w.height[a], w.height[b]);
  while (heap.length) {
    let m = 0; const o = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (;;) { let c = m; for (const q of [2 * m + 1, 2 * m + 2]) if (q < heap.length && heap[q][0] < heap[c][0]) c = q; if (c === m) break; [heap[c], heap[m]] = [heap[m], heap[c]]; m = c; } }
    const i = o[1]; if (i === b) break; if (o[0] > g[i] + est(i) + 1) continue;
    for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) {
      if (!dx && !dy) continue; const x = X(i) + dx, y = Y(i) + dy; if (!inside(x, y)) continue;
      const j = at(x, y), dz = w.height[j] - w.height[i], step = Math.hypot(dx, dy) * CELL, c = g[i] + step * (1 + Math.abs(dz) / CELL * 2) + careful * (Math.max(0, w.height[j] - top) * 9 + Math.max(0, dz) * 14);
      if (c < g[j] - .01) { g[j] = c; from[j] = i; let q = heap.push([c + est(j), j]) - 1; while (q) { const p = (q - 1) >> 1; if (heap[p][0] <= heap[q][0]) break; [heap[p], heap[q]] = [heap[q], heap[p]]; q = p; } }
    }
  }
  const path = [b]; while (path[0] !== a) { const p = from[path[0]]; if (p < 0) return null; path.unshift(p); } return path;
}
