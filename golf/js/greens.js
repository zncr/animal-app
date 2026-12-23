/* Greens with slopes. Every hole has a shape of its own (a tilt, two steps, a bowl, a dome), and hole.slope says how strong it is: 0 flat, 1 gentle,
 * 2 sloping, 3 wild. New holes are gentle. Heights go in sixteenths of a square, as everywhere. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    N = GT.N,
    V = N + 1,
    { SURF } = GT,
    clamp = GT.clamp;
  // rise: from the lowest to the highest part of the green, in squares of ten yards. fun: what it adds to the interest of a hole.
  const LEVELS = (GT.SLOPES = [
    { name: 'Flat', rise: 0, fun: -0.2, line: 'Easy to putt on, and soon forgotten.' },
    { name: 'Gentle', rise: 0.14, fun: 0, line: 'Putts bend a little. Suits everyone.' },
    { name: 'Sloping', rise: 0.27, fun: 0.45, line: 'You have to think about where to miss. Good players like it.' },
    { name: 'Wild', rise: 0.46, fun: 0.9, line: 'A ball in the wrong place rolls all the way back. More interesting, harder, and beginners will be cross.' },
  ]);
  const step = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }; // prettier-ignore
  // f(u, v): u runs from the front to the back of the green and v across it, both about -1 to 1. Gives -0.5 to 0.5.
  const SHAPES = (GT.GREENS = [
    { key: 'tilt', name: 'It tilts towards the front.', f: u => u / 2 },
    { key: 'side', name: 'It tilts to one side.', f: (u, v) => (u * 0.45 + v * 0.9) / 2 },
    { key: 'steps', name: 'It has two steps, the higher one at the back.', f: u => step((u + 0.45) / 0.8) - 0.5 },
    { key: 'bowl', name: 'It is a bowl, and gathers balls to the middle.', f: (u, v) => Math.min(1, u * u + v * v) - 0.5 },
    { key: 'dome', name: 'It is a dome, and balls roll off its sides.', f: (u, v) => 0.5 - Math.min(1, u * u + v * v) },
    { key: 'ridge', name: 'A ridge runs through the middle.', f: (u, v) => 0.5 - Math.min(1, Math.abs(v * 0.9 + u * 0.3)) },
  ]);
  const shapeOf = h => SHAPES[(h.id * 5 + 2) % SHAPES.length];
  GT.greenShape = shapeOf;
  GT.slopeOf = h => (h.slope === undefined ? 1 : h.slope);

  // The squares of the green the flag is on.
  GT.greenOf = function (W, h) {
    const start = GT.at(h.pin.x, h.pin.y),
      seen = new Set(W.s[start] === SURF.GREEN ? [start] : []);
    for (const i of seen) for (const j of [i - 1, i + 1, i - N, i + N]) if (seen.size < 150 && j >= 0 && j < N * N && W.s[j] === SURF.GREEN) seen.add(j);
    return seen;
  };
  // Give the green of a hole its shape, inside an edit.
  GT.shapeGreen = function (W, h, e, level) {
    const on = GT.greenOf(W, h),
      pts = new Map();
    let wet = false;
    for (const i of on) {
      const x = i % N,
        y = (i / N) | 0;
      for (const k of [y * V + x, y * V + x + 1, (y + 1) * V + x, (y + 1) * V + x + 1]) pts.set(k, true);
    }
    for (const k of pts.keys()) {
      const x = k % V,
        y = (k / V) | 0;
      for (const [a, b] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) if (GT.inside(a, b)) { const i = b * N + a; if (W.s[i] === SURF.WATER) wet = true; if (W.s[i] === SURF.WATER || W.b[i]) pts.delete(k); } // prettier-ignore
    }
    if (!pts.size) return;
    let m = 0,
      cx = 0,
      cy = 0,
      R = 0;
    for (const k of pts.keys()) {
      m += W.h[k];
      cx += k % V;
      cy += (k / V) | 0;
    }
    m /= pts.size;
    cx /= pts.size;
    cy /= pts.size;
    for (const k of pts.keys()) R = Math.max(R, GT.dist(k % V, (k / V) | 0, cx, cy));
    R = Math.max(1.5, R * 0.88);
    const L = h.line || GT.holeLine(h),
      q = L[Math.max(0, L.length - 6)],
      a = Math.atan2(cy - q.y, cx - q.x),
      c = Math.cos(a),
      s = Math.sin(a),
      flip = h.id % 2 ? 1 : -1,
      f = shapeOf(h).f,
      rise = LEVELS[level].rise;
    for (const k of pts.keys()) {
      const dx = (k % V) - cx,
        dy = ((k / V) | 0) - cy,
        up = f((dx * c + dy * s) / R, ((-dx * s + dy * c) / R) * flip) * rise;
      e.high(k, m + (wet ? Math.max(-0.1, up) : up));
    }
    h.slope = level;
  };
  const price = () => GT.costOf(350);
  GT.slopeCost = price;
  GT.setSlope = function (h, level) {
    const W = GT.W,
      was = h.slope;
    if (level === GT.slopeOf(h) && was !== undefined) return { ok: true, cost: 0 };
    const r = GT.edit('Shape green', e => {
      e.pay(price());
      GT.shapeGreen(W, h, e, level);
      h.stale = true;
      e.also(() => {
        h.slope = was;
        h.stale = true;
      });
    });
    if (!r.ok) h.slope = was;
    GT.emit('holes', W);
    return r;
  };
})();
