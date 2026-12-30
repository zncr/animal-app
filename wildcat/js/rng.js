// Repeatable random numbers: the same seed always gives the same world.
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.in = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(f.in(lo, hi + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  f.norm = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(2 * Math.PI * f());
  f.state = () => a; f.set = s => { a = s; };
  return f;
}
export function hash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Smooth noise from -1 to 1.
export function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash(xi, yi, s), q = hash(xi + 1, yi, s), r = hash(xi, yi + 1, s), t = hash(xi + 1, yi + 1, s);
  return ((p + (q - p) * a) * (1 - b) + (r + (t - r) * a) * b) * 2 - 1;
}
export function fbm(x, y, s, oct = 4) { let v = 0, a = .5, f = 1; for (let k = 0; k < oct; k++) { v += a * noise(x * f, y * f, s + k * 17); a *= .5; f *= 2.03; } return v; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// A stream of its own for one part of the game on one day, so that adding a part never changes the luck of the others.
export const own = (g, k) => rng(1 + Math.floor(hash(g.day, k, g.seed) * 2147483000));
