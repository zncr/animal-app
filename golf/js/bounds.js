/* Whose ground is whose. Golfers keep to their own hole, and do not cut a corner over the next one. A hole can also have out of bounds:
 * white stakes along the holes beside it, and a shot added for a ball that ends up past them (hole.ob). */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { N } = GT,
    OWN = 3.6, // squares each side of its own line that always belong to a hole
    REACH = 4.2; // how far from its line a hole's ground goes when another hole is near
  let kept = null;

  // How far every square near a hole is from its line, and how much of the hole is left from there.
  function field(h) {
    const d = new Float32Array(N * N).fill(99),
      L = h.line,
      R = 14;
    for (const p of L)
      for (let j = Math.max(0, Math.floor(p.y - R)); j <= Math.min(N - 1, p.y + R); j++)
        for (let i = Math.max(0, Math.floor(p.x - R)); i <= Math.min(N - 1, p.x + R); i++) {
          const v = Math.hypot(i + 0.5 - p.x, j + 0.5 - p.y);
          if (v < d[j * N + i]) d[j * N + i] = v;
        }
    return d;
  }
  /* The ground of other holes, as this one sees it: Uint8Array of N by N, 1 where it is theirs, or null when no other hole is close.
   * h can be a copy of a hole, as used for playing on from where a ball lies. */
  GT.theirs = function (W, h) {
    if (!h || !h.line || !W.holes) return null;
    const L = W.holes.filter(q => q.line && q.line.length && !q.wrong);
    if (!kept || kept.L.length !== L.length || kept.L.some((q, i) => q.line !== L[i].line || q.id !== L[i].id)) kept = { L: L.map(q => ({ id: q.id, line: q.line })), fields: new Map(), maps: new WeakMap() };
    if (kept.maps.has(h.line)) return kept.maps.get(h.line).out;
    // A hole that is only being planned has no place in the list yet, but it has neighbours all the same.
    const me = L.find(q => q.line === h.line),
      f = q => kept.fields.get(q.id) || (kept.fields.set(q.id, field(q)), kept.fields.get(q.id)),
      mine = me ? f(me) : field(h);
    let out = null;
    for (const q of L) {
      if (q === me) continue;
      const d = f(q);
      for (let i = 0; i < N * N; i++) if (d[i] < REACH && mine[i] > OWN && d[i] < mine[i]) (out = out || new Uint8Array(N * N))[i] = 1;
    }
    kept.maps.set(h.line, { out, mine });
    return out;
  };
  // A new hole changes how those beside it are played, and so does one that goes.
  const near = h => {
    if (GT.W && h.line) for (const q of GT.W.holes) if (q !== h && q.line && q.line.some(a => h.line.some(b => GT.dist(a.x, a.y, b.x, b.y) < 10))) q.stale = true;
  };
  GT.on('newHole', near);
  GT.on('dropHole', near);
  // The same, when a ball that lies there costs a shot.
  GT.hasBounds = h => h.ob === true;
  GT.outOf = (W, h) => (h && GT.hasBounds(h) ? GT.theirs(W, h) : null);
  GT.isOut = (W, h, x, y) => {
    const m = GT.outOf(W, h);
    return !!m && GT.inside(x, y) && !!m[GT.at(x, y)];
  };
  // How much of the hole is left from a point, going along its line.
  GT.lineLeft = function (h, x, y) {
    const L = h.line;
    let k = 0,
      bd = 1e9;
    for (let i = 0; i < L.length; i++) {
      const d = GT.dist(x, y, L[i].x, L[i].y);
      if (d < bd) {
        bd = d;
        k = i;
      }
    }
    let s = bd;
    for (let i = k; i < L.length - 1; i++) s += GT.dist(L[i].x, L[i].y, L[i + 1].x, L[i + 1].y);
    return s;
  };
  // Is there a pond on the hole's own way, within a shot from here? Then going round it over the next hole is only sensible.
  GT.wetAhead = function (W, h, x, y, far) {
    const left = GT.lineLeft(h, x, y),
      L = h.line;
    let n = 0;
    for (const p of L) if (W.s[GT.at(p.x, p.y)] === GT.SURF.WATER && GT.dist(p.x, p.y, x, y) < far + 2 && GT.lineLeft(h, p.x, p.y) < left) n++;
    return n > 1;
  };
  // How many squares of a straight line go over somebody else's hole.
  GT.crosses = function (map, ax, ay, bx, by) {
    const d = GT.dist(ax, ay, bx, by),
      n = Math.ceil(d);
    let c = 0;
    for (let k = 1; k <= n; k++) {
      const x = GT.lerp(ax, bx, k / n),
        y = GT.lerp(ay, by, k / n);
      if (GT.inside(x, y) && map[GT.at(x, y)]) c++;
    }
    return c;
  };
  // Where the white stakes stand: along the edge of what is theirs, on the side towards this hole, about four squares apart.
  GT.stakes = function (W, h) {
    const m = GT.outOf(W, h);
    if (!m) return [];
    const mine = kept.maps.get(h.line).mine,
      out = [];
    for (let i = 0; i < N * N; i++) {
      if (!m[i] || mine[i] > 13) continue;
      const x = i % N,
        y = (i / N) | 0;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => GT.inside(x + a, y + b) && !m[(y + b) * N + x + a] && mine[(y + b) * N + x + a] < mine[i])) continue;
      if (W.b[i] || W.s[i] === GT.SURF.WATER || W.s[i] === GT.SURF.GREEN || W.s[i] === GT.SURF.TEE || W.o[i] || out.some(p => GT.dist(p.x, p.y, x + 0.5, y + 0.5) < 3.6)) continue;
      out.push({ x: x + 0.5, y: y + 0.5 });
    }
    return out;
  };
})();
