/* The picture of the country round the player's land (region.js): grass and fields, the coast, roads with cars, towns whose houses
 * are really counted, and the rivals' courses hole by hole. It is painted once into square tiles, for a few sizes, and a tile is
 * painted again only when something on it has grown. render.js calls GT.outland.draw before the player's own land and .top after it. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    art = GT.art;
  if (!art) return;
  const N = GT.N,
    MID = N / 2,
    HX = 32,
    HY = 16,
    HZ = 40,
    TAU = Math.PI * 2,
    { css, mix, tone, oval, poly } = art,
    { OBJ } = GT,
    clamp = GT.clamp;
  const SCALES = [0.045, 0.09, 0.18, 0.35, 0.7, 1.4],
    SIZE = 512, // canvas pixels to a side
    MOST = 52; // tiles kept
  const h2 = (x, y, k) => {
    let h = Math.imul((x * 374761393 + y * 668265263 + (k || 0) * 69069) | 0, 1274126177);
    h ^= h >>> 15;
    return (Math.imul(h, 2246822519) >>> 8) / 16777216;
  };
  const turnU = (x, y, r) => (r === 0 ? x : r === 1 ? N - y : r === 2 ? N - x : y),
    turnV = (x, y, r) => (r === 0 ? y : r === 1 ? x : r === 2 ? N - y : N - x),
    backX = (u, v, r) => (r === 0 ? u : r === 1 ? v : r === 2 ? N - u : N - v),
    backY = (u, v, r) => (r === 0 ? v : r === 1 ? N - u : r === 2 ? N - v : u);

  let V = null, // what render.js knows about this frame
    W = null,
    G = null,
    rivals = null,
    plots = [], // land for sale, and the player's other courses here
    drives = [], // the ways to those
    look = {}; // how each place looks now
  const X = (x, y) => (turnU(x, y, V.r) - turnV(x, y, V.r)) * HX,
    Y = (x, y, h) => (turnU(x, y, V.r) + turnV(x, y, V.r)) * HY - h * HZ,
    P = (x, y, h) => [X(x, y), Y(x, y, h === undefined ? G.base : h)];

  /* ---------- colours ---------- */
  const CROPS = {
    park: ['#ecd77a', '#dcdc84', '#a4dc6c', '#f6e25c', '#c79a68', '#86c859', '#b9e07c'],
    links: ['#d9d58a', '#b8cf74', '#a9c868', '#e6dba0'],
    desert: ['#c9b867', '#d99e62', '#a8b45a'],
    mountain: ['#b9d987', '#9bcf74', '#e2d68a', '#8cc46c'],
  };
  // Crops follow the seasons, and snow lies on everything.
  function weathered(c, k) {
    const q = V.pal;
    let a = art.rgb(c);
    if (q.season === 2) a = mix(a, '#c9964a', 0.22 * k);
    if (q.season === 3 && q.biome !== 'desert') a = mix(a, '#b7b08c', 0.42 * k);
    return q.settled ? mix(a, '#f4f9ff', (q.settled === 2 ? 0.86 : 0.45) * k) : a;
  }

  // The bare ground of the country.
  const land = () => (V.pal.biome === 'desert' ? V.pal.bare : V.pal.rough);

  /* ---------- fields ---------- */
  const FIELD = 27,
    SHARE = { park: 0.62, links: 0.3, desert: 0.12, mountain: 0.34 };
  const corner = (i, j) => [i * FIELD + (h2(i, j, 5) - 0.5) * 13, j * FIELD + (h2(i, j, 6) - 0.5) * 13];
  const nowR = t => Math.sqrt((GT.townHouses(t.town.people) * 11) / Math.PI) + 3;
  // Is a point on a plot of land that is for sale, or on another course of the player's own (lands.js)?
  const onPlot = (x, y, m) => plots.some(p => x > p.x - m && y > p.y - m && x < p.x + N + m && y < p.y + N + m);
  const inPlace = (x, y, m) => onPlot(x, y, m) || G.towns.some(t => Math.hypot(t.x - x, t.y - y) < t.R + m) || G.clubs.some(c => Math.hypot(c.x - x, c.y - y) < c.R + m);
  const lakeAt = (x, y, m) => G.lakes.some(q => ((q.x - x) / (q.a + m)) ** 2 + ((q.y - y) / (q.b + m)) ** 2 < 1);
  let fields = new Map();
  function fieldAt(i, j) {
    const id = i + ':' + j;
    let f = fields.get(id);
    if (f !== undefined) return f;
    f = null;
    if (h2(i, j, 7) < SHARE[W.biome]) {
      const Q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)],
        mx = (Q[0][0] + Q[2][0]) / 2,
        my = (Q[0][1] + Q[2][1]) / 2;
      const free = (x, y) => GT.outsideBy(x, y) > GT.BLEND && !inPlace(x, y, 1) && GT.atSea(G.sea, x, y) < -8 && !lakeAt(x, y, 3);
      if (Q.every(p => free(p[0], p[1])) && free(mx, my)) f = { Q, col: CROPS[W.biome][(h2(i, j, 8) * CROPS[W.biome].length) | 0], along: h2(i, j, 9) < 0.5, rows: h2(i, j, 10) < 0.6 };
    }
    fields.set(id, f);
    return f;
  }
  const inQuad = (Q, x, y) => {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const a = Q[k],
        b = Q[(k + 1) & 3];
      s += (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) > 0 ? 1 : -1;
    }
    return s === 4 || s === -4;
  };
  function inField(x, y) {
    const i = Math.floor(x / FIELD),
      j = Math.floor(y / FIELD);
    for (let b = -1; b < 2; b++)
      for (let a = -1; a < 2; a++) {
        const f = fieldAt(i + a, j + b);
        if (f && inQuad(f.Q, x, y)) return true;
      }
    return false;
  }

  /* ---------- trees and mountains, from dice that depend only on where they stand ---------- */
  const KINDS = {
    park: [OBJ.OAK, OBJ.BIRCH, OBJ.OAK, OBJ.PINE, OBJ.CHERRY, OBJ.BUSH],
    links: [OBJ.SCRUB, OBJ.SCRUB, OBJ.BUSH, OBJ.PINE],
    desert: [OBJ.CACTUS, OBJ.SCRUB, OBJ.ROCK, OBJ.PALM, OBJ.CACTUS],
    mountain: [OBJ.PINE, OBJ.PINE, OBJ.BIRCH, OBJ.PINE, OBJ.ROCK],
  };
  const smooth = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      s = t => t * t * (3 - 2 * t),
      L = (p, q, t) => p + (q - p) * t;
    return L(L(h2(i, j, 21), h2(i + 1, j, 21), s(a)), L(h2(i, j + 1, 21), h2(i + 1, j + 1, 21), s(a)), s(b));
  };
  let ways = null; // squares near a road, two by two
  const WAY = 560;
  function markWays() {
    ways = new Uint8Array(WAY * WAY);
    for (const L of [...G.roads, ...drives])
      for (let k = 1; k < L.length; k++) {
        const a = L[k - 1],
          b = L[k],
          n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y));
        for (let t = 0; t <= n; t++) {
          const i = Math.round((a.x + ((b.x - a.x) * t) / n + WAY - MID) / 2),
            j = Math.round((a.y + ((b.y - a.y) * t) / n + WAY - MID) / 2);
          for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) if (i + x >= 0 && j + y >= 0 && i + x < WAY && j + y < WAY) ways[(j + y) * WAY + i + x] = 1;
        }
      }
  }
  const onWay = (x, y) => {
    const i = Math.round((x + WAY - MID) / 2),
      j = Math.round((y + WAY - MID) / 2);
    return i >= 0 && j >= 0 && i < WAY && j < WAY && ways[j * WAY + i] === 1;
  };
  const PATCH = 5;
  let copses = new Map();
  // The trees that stand in one patch: [x, y, kind, variant, size].
  function copse(i, j) {
    const id = i * 4096 + j;
    let L = copses.get(id);
    if (L) return L;
    L = [];
    const wood = smooth(i * 0.13 + 40, j * 0.13 + 90),
      dry = W.biome === 'desert' || W.biome === 'links',
      n = wood > 0.62 && !dry ? 3 : h2(i, j, 30) < (dry ? 0.3 : 0.2) ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const x = (i + h2(i, j, 31 + k)) * PATCH,
        y = (j + h2(i, j, 41 + k)) * PATCH;
      if (GT.outsideBy(x, y) < 3 || onWay(x, y) || GT.atSea(G.sea, x, y) > -5 || lakeAt(x, y, 2) || onPlot(x, y, 1)) continue;
      if (G.clubs.some(c => Math.hypot(c.x - x, c.y - y) < c.R + 1) || G.towns.some(t => Math.hypot(t.x - x, t.y - y) < nowR(t)) || inField(x, y)) continue;
      const K = KINDS[W.biome];
      L.push([x, y, K[(h2(i, j, 51 + k) * K.length) | 0], (h2(i, j, 61 + k) * art.VARIANTS) | 0, 0.9 + h2(i, j, 71 + k) * 0.35]);
    }
    copses.set(id, L);
    if (copses.size > 40000) copses.clear();
    return L;
  }
  const RANGE = 58;
  let peaks = new Map();
  function peak(i, j) {
    const id = i + ':' + j;
    let q = peaks.get(id);
    if (q !== undefined) return q;
    q = null;
    const share = { mountain: 0.75, desert: 0.35 }[W.biome] || 0;
    if (h2(i, j, 81) < share) {
      const x = (i + 0.2 + h2(i, j, 82) * 0.6) * RANGE,
        y = (j + 0.2 + h2(i, j, 83) * 0.6) * RANGE,
        a = 11 + h2(i, j, 84) * 9;
      let ok = GT.outsideBy(x, y) > GT.BLEND + a && !inPlace(x, y, a) && !lakeAt(x, y, a);
      for (let k = 0; k < 12 && ok; k++) ok = !onWay(x + Math.cos(k) * a * (k % 3 ? 1 : 0.5), y + Math.sin(k) * a * (k % 3 ? 1 : 0.5));
      if (ok) q = { x, y, a, h: (W.biome === 'desert' ? 6 : 13) + h2(i, j, 85) * 6, s: h2(i, j, 86) };
    }
    peaks.set(id, q);
    return q;
  }

  /* ---------- a club's trees ---------- */
  const groves = new WeakMap();
  // [x, y, kind, variant, size, hole]: a tree with a hole stands where that hole will be, and is felled for it.
  function grove(c) {
    let L = groves.get(c);
    if (L) return L;
    L = [];
    const K = KINDS[W.biome];
    for (let k = 0; k < 520 && L.length < 190; k++) {
      const a = h2(c.i, k, 91) * TAU,
        d = Math.sqrt(h2(c.i, k, 92)) * (c.R - 1),
        x = c.x + Math.cos(a) * d,
        y = c.y + Math.sin(a) * d;
      if (Math.hypot(x - c.door.x, y - c.door.y) < 6 || onWay(x, y)) continue;
      let near = 99,
        who = -1;
      c.holes.forEach((h, i) => {
        for (const p of h.line) {
          const e = Math.hypot(p.x - x, p.y - y);
          if (e < near) {
            near = e;
            who = i;
          }
        }
      });
      if (near > 3.6 && near < 5 && h2(c.i, k, 96) < 0.4) continue;
      L.push([x, y, K[(h2(c.i, k, 93) * K.length) | 0], (h2(c.i, k, 94) * art.VARIANTS) | 0, 0.85 + h2(c.i, k, 95) * 0.3, near < 4.4 ? who : 99]);
    }
    groves.set(c, L);
    return L;
  }

  /* ---------- building blocks ---------- */
  // A box on the ground between two corners. Its two sides that can be seen are the left one, in the light, and the right one.
  function box(c, x0, y0, x1, y1, lo, hi, left, right, top) {
    const u0 = Math.min(turnU(x0, y0, V.r), turnU(x1, y1, V.r)),
      u1 = Math.max(turnU(x0, y0, V.r), turnU(x1, y1, V.r)),
      v0 = Math.min(turnV(x0, y0, V.r), turnV(x1, y1, V.r)),
      v1 = Math.max(turnV(x0, y0, V.r), turnV(x1, y1, V.r)),
      p = (u, v, h) => [(u - v) * HX, (u + v) * HY - (G.base + h) * HZ],
      f = (L, col) => poly(c, L.flat(), col);
    f([p(u0, v1, lo), p(u1, v1, lo), p(u1, v1, hi), p(u0, v1, hi)], left);
    f([p(u1, v0, lo), p(u1, v1, lo), p(u1, v1, hi), p(u1, v0, hi)], right);
    if (top) f([p(u0, v0, hi), p(u1, v0, hi), p(u1, v1, hi), p(u0, v1, hi)], top);
    return { u0, u1, v0, v1, p, f };
  }
  function roof(q, hi, up, col, wall) {
    const { u0, u1, v0, v1, p, f } = q,
      e = 0.12,
      um = (u0 + u1) / 2,
      vm = (v0 + v1) / 2,
      dark = css(tone(col, -0.28)),
      lit = css(col);
    if (u1 - u0 >= v1 - v0) {
      f([p(u0 - e, v0 - e, hi), p(u1 + e, v0 - e, hi), p(u1 + e, vm, hi + up), p(u0 - e, vm, hi + up)], dark);
      f([p(u1, v0, hi), p(u1, v1, hi), p(u1, vm, hi + up)], wall);
      f([p(u0 - e, v1 + e, hi - 0.06), p(u1 + e, v1 + e, hi - 0.06), p(u1 + e, vm, hi + up), p(u0 - e, vm, hi + up)], lit);
    } else {
      f([p(u0 - e, v0 - e, hi), p(u0 - e, v1 + e, hi), p(um, v1 + e, hi + up), p(um, v0 - e, hi + up)], lit);
      f([p(u0, v1, hi), p(u1, v1, hi), p(um, v1, hi + up)], wall);
      f([p(u1 + e, v0 - e, hi - 0.06), p(u1 + e, v1 + e, hi - 0.06), p(um, v1 + e, hi + up), p(um, v0 - e, hi + up)], dark);
    }
  }
  const ROOFS = ['#d8654a', '#c4553c', '#e08a4f', '#8a6a9a', '#5f87a8', '#b5603f', '#d97a5a', '#7d8a94', '#cc5a48', '#a8583c', '#dd9a58', '#6f93a0'],
    WALLS = ['#fff6e0', '#f7e3c0', '#ffffff', '#f3d9c4', '#fdeccb', '#e9efe8'],
    GLASS = ['#b9d3e2', '#d9e0e8', '#9fbfd4', '#e6d6c0', '#c6d6d0'];
  const snowy = c => (V.pal.settled ? css(mix(c, '#f4f9ff', V.pal.settled === 2 ? 0.88 : 0.4)) : c);
  // How high the towers in the middle are. Only big towns have them.
  const towers = t => (t.town.size === 3 ? 0.24 : t.town.size === 2 ? 0.07 : 0);
  function house(c, t, q, k, n, s) {
    const a = [q.x - q.w / 2, q.y - q.l / 2, q.x + q.w / 2, q.y + q.l / 2],
      wall = WALLS[q.c % WALLS.length];
    if (k === 0) {
      // The church, or the town hall of a city.
      const b = box(c, q.x - 0.9, q.y - 0.9, q.x + 0.9, q.y + 0.9, 0, 1.1, '#efe7d6', '#cfc3ab', null);
      roof(b, 1.1, 0.7, snowy('#7d8a94'), '#d8ccb5');
      const T = box(c, q.x - 0.35, q.y - 0.35, q.x + 0.35, q.y + 0.35, 1.2, 2.7, '#f5eedf', '#d3c7af', '#8b97a1'),
        tip = T.p((T.u0 + T.u1) / 2, (T.v0 + T.v1) / 2, 4.1);
      T.f([T.p(T.u0, T.v1, 2.7), T.p(T.u1, T.v1, 2.7), tip], '#6e7d89');
      T.f([T.p(T.u1, T.v0, 2.7), T.p(T.u1, T.v1, 2.7), tip], '#55636f');
      return;
    }
    if (k < n * towers(t)) {
      const high = (t.town.size === 3 ? 2.2 + (1 - k / (n * 0.24)) * 4.5 : 1.7) + q.z * 1.9,
        col = GLASS[q.c % GLASS.length],
        b = box(c, ...a, 0, high, col, css(tone(col, -0.24)), snowy(css(tone(col, 0.25))));
      if (s < 0.17) return;
      c.strokeStyle = 'rgba(38,60,84,.42)';
      c.lineWidth = 3.2;
      c.setLineDash([4.4, 3.4]);
      c.beginPath();
      for (let h = 0.4; h < high - 0.15; h += 0.36) {
        let p = b.p(b.u0 + 0.12, b.v1, h);
        c.moveTo(p[0], p[1]);
        p = b.p(b.u1 - 0.1, b.v1, h);
        c.lineTo(p[0], p[1]);
        p = b.p(b.u1, b.v1 - 0.1, h);
        c.moveTo(p[0], p[1]);
        p = b.p(b.u1, b.v0 + 0.12, h);
        c.lineTo(p[0], p[1]);
      }
      c.stroke();
      c.setLineDash([]);
      return;
    }
    const hi = 0.62 + q.z * 0.25 + (t.town.size > 1 && q.z > 0.6 ? 0.5 : 0),
      side = css(tone(wall, -0.17)),
      b = box(c, ...a, 0, hi, wall, side, null);
    roof(b, hi, 0.62, snowy(ROOFS[q.c]), side);
    if (s < 0.5) return;
    c.fillStyle = '#5d7486';
    for (const u of [0.28, 0.68]) {
      const p = b.p(b.u0 + (b.u1 - b.u0) * u, b.v1, hi * 0.68),
        z = b.p(b.u1, b.v0 + (b.v1 - b.v0) * u, hi * 0.68);
      c.fillRect(p[0] - 4, p[1] - 5, 8, 10);
      c.fillRect(z[0] - 4, z[1] - 5, 8, 10);
    }
  }
  // The next house, half built, under a crane.
  function site(c, q, tall) {
    const b = box(c, q.x - 0.8, q.y - 0.8, q.x + 0.8, q.y + 0.8, 0, tall ? 1.8 : 0.5, '#d9c7a2', '#b7a27a', '#8d7a5a'),
      m = b.p(b.u0, b.v0, 0),
      H = tall ? 5.4 : 3,
      top = b.p(b.u0, b.v0, H);
    c.strokeStyle = '#f2b705';
    c.lineCap = 'round';
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(m[0], m[1]);
    c.lineTo(top[0], top[1]);
    c.moveTo(top[0] - 34, top[1] + 9);
    c.lineTo(top[0] + 92, top[1] - 22);
    c.stroke();
    c.lineWidth = 1.6;
    c.strokeStyle = '#4b4b55';
    c.beginPath();
    c.moveTo(top[0] + 72, top[1] - 17);
    c.lineTo(top[0] + 72, top[1] + 34);
    c.stroke();
  }
  function clubhouse(c, q, who) {
    const n = who.stars,
      { x, y } = q,
      w = 1.7 + n * 0.45,
      wall = '#fff6e0',
      side = '#dccdae',
      col = snowy(who.a);
    if (n > 2) roof(box(c, x - w - 1.6, y - 0.9, x - w + 0.2, y + 0.9, 0, 0.9, wall, side, null), 0.9, 0.7, col, side);
    const b = box(c, x - w, y - 1.3, x + w, y + 1.3, 0, n > 1 ? 1.5 : 0.9, wall, side, null),
      hi = n > 1 ? 1.5 : 0.9;
    roof(b, hi, 1, col, side);
    c.fillStyle = '#5d7486';
    for (let k = 0; k < 3 + n; k++) {
      const a = b.p(b.u0 + ((b.u1 - b.u0) * (k + 0.6)) / (3 + n), b.v1, hi * 0.6);
      c.fillRect(a[0] - 4, a[1] - 7, 8, 13);
    }
    if (n > 3) roof(box(c, x + w - 0.2, y - 1, x + w + 1.8, y + 1, 0, 1, wall, side, null), 1, 0.7, col, side);
    if (n > 4) {
      const T = box(c, x - 0.6, y - 0.6, x + 0.6, y + 0.6, 2, 3.7, wall, side, '#c7b896');
      T.f([T.p(T.u0, T.v1, 3.7), T.p(T.u1, T.v1, 3.7), T.p((T.u0 + T.u1) / 2, (T.v0 + T.v1) / 2, 4.9)], col);
      T.f([T.p(T.u1, T.v0, 3.7), T.p(T.u1, T.v1, 3.7), T.p((T.u0 + T.u1) / 2, (T.v0 + T.v1) / 2, 4.9)], css(tone(col, -0.3)));
    }
    const f = P(x + w + 0.5, y + 2, G.base);
    flag(c, f[0], f[1], 92, who.a, who.b, 1.5);
  }
  function flag(c, x, y, tall, a, b, k) {
    c.fillStyle = '#8d99a3';
    c.fillRect(x - 1.1 * k, y - tall, 2.2 * k, tall);
    c.fillStyle = '#ffffff';
    c.fillRect(x - 1.1 * k, y - tall, 1.1 * k, tall);
    poly(c, [x, y - tall, x + 24 * k, y - tall + 7 * k, x, y - tall + 14 * k], a);
    if (b) poly(c, [x, y - tall + 4 * k, x + 10 * k, y - tall + 7 * k, x, y - tall + 10 * k], b);
  }
  function mountain(c, q) {
    const f = (a, h) => P(q.x + Math.cos(a) * q.a, q.y + Math.sin(a) * q.a, G.base + h),
      L = [],
      top = P(q.x + (q.s - 0.5) * 3, q.y, G.base + q.h),
      red = W.biome === 'desert',
      lit = red ? '#d98a55' : '#a9b2ac',
      dark = red ? '#a85c3a' : '#6f7d80';
    for (let k = 0; k < 18; k++) L.push(f((k / 18) * TAU, 0));
    const left = L.reduce((a, p) => (p[0] < a[0] ? p : a)),
      right = L.reduce((a, p) => (p[0] > a[0] ? p : a)),
      low = L.reduce((a, p) => (p[1] > a[1] ? p : a)),
      sub = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      rough = (a, b, z) => [(a[0] + b[0]) / 2 + z, (a[1] + b[1]) / 2 - Math.abs(z) * 0.6];
    oval(c, (left[0] + right[0]) / 2, low[1] - q.a * 15.4, q.a * 47, q.a * 23, 'rgba(30,50,40,.16)');
    if (red) {
      const a = sub(left, top, 0.72),
        b = sub(right, top, 0.72),
        m = sub(low, top, 0.72);
      poly(c, [...left, ...a, ...m, ...low], lit);
      poly(c, [...right, ...b, ...m, ...low], dark);
      poly(c, [...a, ...sub(top, a, 0.3), ...sub(top, b, 0.3), ...b, ...m], '#eba468');
      return;
    }
    poly(c, [...left, ...rough(left, top, -16), ...top, ...rough(top, low, -14), ...low], lit);
    poly(c, [...right, ...rough(right, top, 18), ...top, ...rough(top, low, -14), ...low], dark);
    const a = sub(top, left, 0.33),
      b = sub(top, right, 0.36),
      m = sub(top, low, 0.3);
    poly(c, [...top, ...a, ...sub(a, m, 0.4), a[0] + (m[0] - a[0]) * 0.6, m[1] - 14, ...m], '#ffffff');
    poly(c, [...top, ...m, m[0] + (b[0] - m[0]) * 0.4, m[1] - 18, ...sub(m, b, 0.7), ...b], '#d3e1ea');
  }

  /* ---------- the ground ---------- */
  // A band along a line on the map, as wide as it says on both sides, that follows the height of the ground.
  function ribbon(c, L, half, col) {
    const A = [],
      B = [];
    for (let k = 0; k < L.length; k++) {
      const p = L[k],
        a = L[Math.max(0, k - 1)],
        b = L[Math.min(L.length - 1, k + 1)],
        d = Math.hypot(b.x - a.x, b.y - a.y) || 1,
        nx = (-(b.y - a.y) / d) * half,
        ny = ((b.x - a.x) / d) * half,
        h = p.h;
      A.push(P(p.x + nx, p.y + ny, h));
      B.push(P(p.x - nx, p.y - ny, h));
    }
    poly(c, A.concat(B.reverse()).flat(), col);
    for (const p of [L[0], L[L.length - 1]]) {
      const q = P(p.x, p.y, p.h);
      oval(c, q[0], q[1], half * 45, half * 22.6, col);
    }
  }
  const fine = new WeakMap();
  // The same road with a point at every square and a half, each with its height.
  function stepped(L) {
    let F = fine.get(L);
    if (F) return F;
    F = [];
    for (let k = 1; k < L.length; k++) {
      const a = L[k - 1],
        b = L[k],
        n = Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 1.5));
      for (let t = k === 1 ? 0 : 1; t <= n; t++) {
        const x = a.x + ((b.x - a.x) * t) / n,
          y = a.y + ((b.y - a.y) * t) / n;
        F.push({ x, y, h: GT.outHeight(W, x, y + (y === N ? 0.01 : 0)) });
      }
    }
    fine.set(L, F);
    return F;
  }
  // From here on c draws in squares of the map, lying flat at the height of the country.
  function flat(c, T) {
    const s = T.s,
      o = [X(0, 0), Y(0, 0, G.base)],
      a = [X(1, 0) - o[0], Y(1, 0, G.base) - o[1]],
      b = [X(0, 1) - o[0], Y(0, 1, G.base) - o[1]];
    c.setTransform(a[0] * s, a[1] * s, b[0] * s, b[1] * s, (o[0] - T.x) * s, (o[1] - T.y) * s);
  }
  const upright = (c, T) => c.setTransform(T.s, 0, 0, T.s, -T.x * T.s, -T.y * T.s);
  const disc = (c, x, y, a, b, t, col) => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, a, b, t || 0, 0, TAU);
    c.fill();
  };
  const trace = (c, L, wide, col) => {
    c.strokeStyle = col;
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(L[0].x, L[0].y);
    for (let k = 1; k < L.length - 1; k++) c.quadraticCurveTo(L[k].x, L[k].y, (L[k].x + L[k + 1].x) / 2, (L[k].y + L[k + 1].y) / 2);
    c.lineTo(L[L.length - 1].x, L[L.length - 1].y);
    c.stroke();
  };
  function links(c, q, who) {
    const p = V.pal,
      open = q.holes.slice(0, who.holes),
      rough = css(p.biome === 'desert' ? p.rough : mix(p.deep, p.rough, 0.25));
    c.lineCap = c.lineJoin = 'round';
    for (const h of open) trace(c, h.line, h.wide + 4.6, rough);
    disc(c, q.door.x, q.door.y, 5.5, 4.6, 0, rough);
    disc(c, q.door.x, q.door.y, 4.2, 3.4, 0, css(p.path));
    const next = who.work && q.holes[who.holes];
    if (next) {
      trace(c, next.line, next.wide + 2, css(tone(p.earth, -0.12)));
      trace(c, next.line, next.wide, css(p.earth));
      disc(c, next.pin.x, next.pin.y, 2.6, 2.6, 0, css(tone(p.earth, 0.2)));
    }
    for (const h of open) {
      if (h.pond) {
        disc(c, h.pond.x, h.pond.y, h.pond.a + 0.5, h.pond.b + 0.5, 0, css(p.shore));
        disc(c, h.pond.x, h.pond.y, h.pond.a, h.pond.b, 0, css(p.water[1]));
        disc(c, h.pond.x, h.pond.y, h.pond.a * 0.6, h.pond.b * 0.6, 0, css(p.water[2]));
      }
      trace(c, h.line, h.wide, css(p.fair[0]));
      // Stripes across, as the mower leaves them.
      c.setLineDash([1.7, 1.7]);
      c.lineCap = 'butt';
      trace(c, h.line, h.wide - 0.25, css(p.fair[1]));
      c.setLineDash([]);
      c.lineCap = 'round';
    }
    for (const h of open) {
      for (const b of h.sand) {
        disc(c, b.x, b.y, b.a + 0.28, b.b + 0.28, b.t, css(tone(p.sand, -0.22)));
        disc(c, b.x, b.y, b.a, b.b, b.t, css(p.sand));
      }
      disc(c, h.pin.x, h.pin.y, h.green + 0.7, h.green + 0.5, 0, css(p.collar));
      disc(c, h.pin.x, h.pin.y, h.green, h.green - 0.2, 0, css(p.green[0]));
      disc(c, h.pin.x + 0.4, h.pin.y + 0.2, h.green * 0.55, h.green * 0.5, 0, css(p.green[1]));
      disc(c, h.tee.x, h.tee.y, 1.3, 1.3, 0, css(tone(p.tee, -0.12)));
      disc(c, h.tee.x, h.tee.y, 1.05, 1.05, 0, css(p.tee));
    }
  }
  /* ---------- the player's other courses, and land for sale ---------- */
  const middle = { x: MID, y: MID };
  const about = new WeakMap(); // site -> {rev, layers, holes}
  // The outline of all squares that `is` picks, with the corners cut off, as one shape in the squares of that course.
  function outline(is) {
    const S = new Path2D(),
      on = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : is[j * N + i]);
    for (let j = -1; j < N; j++) {
      let from = null; // whole squares in a row are drawn as one
      for (let i = -1; i <= N; i++) {
        const a = on(i, j),
          b = on(i + 1, j),
          d = on(i + 1, j + 1),
          e = on(i, j + 1),
          x = i + 0.5,
          y = j + 0.5,
          full = a && b && d && e;
        if (full && from === null) from = x;
        if (!full && from !== null) {
          S.rect(from, y - 0.01, x - from + 0.01, 1.02);
          from = null;
        }
        if (full || !(a || b || d || e)) continue;
        const L = [];
        if (a) L.push([x, y]);
        if (a !== b) L.push([x + 0.5, y]);
        if (b) L.push([x + 1, y]);
        if (b !== d) L.push([x + 1, y + 0.5]);
        if (d) L.push([x + 1, y + 1]);
        if (d !== e) L.push([x + 0.5, y + 1]);
        if (e) L.push([x, y + 1]);
        if (e !== a) L.push([x, y + 0.5]);
        L.forEach((p, k) => S[k ? 'lineTo' : 'moveTo'](p[0], p[1]));
        S.closePath();
      }
    }
    return S;
  }
  function survey(s) {
    let A = about.get(s);
    if (A && A.rev === s.rev) return A;
    const F = GT.SURF,
      any = (...L) => outline(Uint8Array.from(s.s, v => (L.includes(v) ? 1 : 0))),
      grown = (...L) => {
        // One square wider all round, for collars and beaches.
        const M = new Uint8Array(N * N);
        for (let i = 0; i < N * N; i++) if (L.includes(s.s[i])) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (GT.inside((i % N) + a, ((i / N) | 0) + b)) M[i + b * N + a] = 1; // prettier-ignore
        return outline(M);
      };
    A = {
      rev: s.rev,
      layers: [
        [any(F.DEEP), p => p.deep],
        [any(F.BARE), p => p.bare],
        [any(F.FLOWERS), () => '#e58fb0'],
        [any(F.FAIRWAY, F.TEE, F.GREEN), p => p.fair[0]],
        [any(F.PATH, F.FLOOR), p => p.path],
        [grown(F.WATER), p => p.shore],
        [any(F.WATER), p => p.water[1]],
        [any(F.SAND), p => p.sand],
        [grown(F.GREEN), p => p.collar],
        [any(F.GREEN), p => p.green[0]],
        [any(F.TEE), p => p.tee],
      ],
      // Seven points along each hole, for the people who walk round it.
      holes: s.holes
        .filter(h => h.open && !h.wrong && h.line && h.line.length > 1)
        .map(h => {
          const len = h.line.reduce((a, p, k) => (k ? a + Math.hypot(p.x - h.line[k - 1].x, p.y - h.line[k - 1].y) : 0), 0),
            L = [];
          for (let k = 0; k < 7; k++) {
            let d = (len * k) / 6,
              i = 1;
            for (; i < h.line.length - 1; i++) {
              const e = Math.hypot(h.line[i].x - h.line[i - 1].x, h.line[i].y - h.line[i - 1].y);
              if (d <= e) break;
              d -= e;
            }
            const a = h.line[i - 1],
              b = h.line[i],
              t = Math.min(1, d / (Math.hypot(b.x - a.x, b.y - a.y) || 1));
            L.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
          }
          return { line: L, pin: h.pin };
        }),
    };
    about.set(s, A);
    return A;
  }
  const move = (q, p) => ({ x: q.x + p.x, y: q.y + p.y });
  function plotGround(c, q) {
    const p = V.pal;
    c.save();
    c.translate(q.x, q.y);
    if (q.site) {
      c.fillStyle = css(land());
      c.fillRect(0, 0, N, N);
      for (const [S, col] of survey(q.site).layers) {
        c.fillStyle = css(col(p));
        c.fill(S);
      }
    } else {
      // Mown once for the visitors, in broad stripes, with a rope round it.
      c.fillStyle = css(mix(land(), p.fair[1], 0.55));
      c.fillRect(0, 0, N, N);
      c.fillStyle = css(mix(land(), p.fair[0], 0.7));
      for (let k = 0; k < N; k += 12) c.fillRect(k, 0, 6, N);
      c.strokeStyle = '#fffaf0';
      c.lineWidth = 0.9;
      c.setLineDash([3, 2]);
      c.strokeRect(0.5, 0.5, N - 1, N - 1);
      c.setLineDash([]);
    }
    c.restore();
  }
  const HOUSES = { club: ['#fff6e0', 1.6], shed: ['#c9d3c0', 1.1], range: ['#e9e2d2', 0.7], snack: ['#ffe9b8', 0.9], toilet: ['#e6eef2', 0.9], shop: ['#fdeccb', 1], cafe: ['#f7e3c0', 1.1], buggy: ['#dfe6ea', 1], school: ['#fff6e0', 1.1], academy: ['#fff6e0', 1.1], sims: ['#dfe6ea', 1.3], villa: ['#fff3dc', 1.5], cabin: ['#c79a68', 0.8], trolley: ['#dfe6ea', 0.8], tribune: ['#cfd6dc', 1.5], crazy: ['#ffd9a8', 0.8] };
  // Everything that stands on a plot, handed to thing(x, y, draw).
  function plotThings(c, q, s, thing, tree) {
    if (!q.site) {
      const m = move(middle, q),
        k = s < 0.08 ? 2.6 : s < 0.2 ? 1.8 : 1.2;
      thing(m.x, m.y, () => {
        const [x, y] = P(m.x, m.y),
          w = 74 * k,
          h = 44 * k,
          up = 44 * k;
        oval(c, x + 8 * k, y + 2, w * 0.9, 9 * k, 'rgba(24,40,50,.22)');
        c.fillStyle = '#7d5a3c';
        c.fillRect(x - w * 0.72, y - up - h, 7 * k, up + h);
        c.fillRect(x + w * 0.72 - 7 * k, y - up - h, 7 * k, up + h);
        c.fillStyle = '#26222f';
        c.fillRect(x - w - 3 * k, y - up - h - 3 * k, w * 2 + 6 * k, h + 6 * k);
        c.fillStyle = '#ff5a4f';
        c.fillRect(x - w, y - up - h, w * 2, h);
        c.fillStyle = '#fffaf0';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `800 ${29 * k}px Grandstander, "Trebuchet MS", sans-serif`;
        c.fillText('FOR SALE', x, y - up - h / 2 + 2 * k, w * 1.86);
      });
      return;
    }
    const me = GT.clubLook(),
      A = survey(q.site);
    for (const b of q.site.builds) {
      const [w, d] = GT.footprint(b),
        x = q.x + b.x,
        y = q.y + b.y;
      if (b.type === 'club') {
        thing(x + w / 2, y + d / 2, () => clubhouse(c, { x: x + w / 2, y: y + d / 2 }, { stars: Math.max(1, q.site.stars), a: me.a, b: me.b }));
        continue;
      }
      const H = HOUSES[b.type];
      if (!H) continue;
      // The range is mostly grass: only its bays have a roof.
      const D = b.type === 'range' ? 3 : d;
      thing(x + w / 2, y + D / 2, () => roof(box(c, x + 0.12, y + 0.12, x + w - 0.12, y + D - 0.12, 0, H[1], H[0], css(tone(H[0], -0.16)), null), H[1], 0.55, snowy(b.type === 'shed' ? '#6f93a0' : me.a), css(tone(H[0], -0.1))));
    }
    for (const h of A.holes) {
      const p = move(h.pin, q);
      thing(p.x, p.y, () => {
        const a = P(p.x, p.y);
        flag(c, a[0], a[1], s < 0.2 ? 74 : 56, me.a, '', s < 0.1 ? 2.6 : s < 0.2 ? 1.7 : 1);
      });
    }
    const o = q.site.o;
    for (let i = 0; i < N * N; i++) if (o[i]) tree([q.x + (i % N) + 0.5, q.y + ((i / N) | 0) + 0.5, o[i], (h2(i, 3, 97) * art.VARIANTS) | 0, o[i] === OBJ.BUSH || o[i] === OBJ.REEDS || o[i] === OBJ.ROCK || o[i] === OBJ.SCRUB ? 0.7 : 1]);
  }
  function seaside(c) {
    if (!G.sea) return;
    const S = G.sea,
      p = V.pal,
      tx = -S.y,
      ty = S.x,
      L = [];
    for (let k = -110; k <= 110; k++) {
      const t = k * 6,
        near = clamp(Math.abs(t) / 90 - 0.75, 0, 1), // no bays where the player's own coast is
        o = S.d + near * (Math.sin(t * 0.045) * 5 + Math.sin(t * 0.13 + 2) * 2);
      L.push([MID + S.x * o + tx * t, MID + S.y * o + ty * t]);
    }
    const deep = (by, col) => {
      c.fillStyle = col;
      c.beginPath();
      L.forEach((q, k) => c[k ? 'lineTo' : 'moveTo'](q[0] + S.x * by, q[1] + S.y * by));
      const e = L[L.length - 1];
      c.lineTo(e[0] + S.x * 900, e[1] + S.y * 900);
      c.lineTo(L[0][0] + S.x * 900, L[0][1] + S.y * 900);
      c.closePath();
      c.fill();
    };
    const dull = q => css(mix(q, p.haze, 0.3));
    deep(-4.5, css(p.shore));
    deep(-1.5, css(tone(p.shore, 0.2)));
    deep(0, dull(p.water[0]));
    deep(2, dull(mix(p.water[0], p.water[1], 0.6)));
    deep(5, dull(p.water[1]));
    deep(10, dull(mix(p.water[1], p.water[2], 0.5)));
    deep(17, dull(p.water[2]));
    // The player's own coast drops off quickly, so the sea beside it is deep as well.
    const D = mix(p.water[2], p.haze, 0.3),
      B = 26;
    c.save();
    c.beginPath();
    L.forEach((q, k) => c[k ? 'lineTo' : 'moveTo'](q[0], q[1]));
    c.lineTo(L[L.length - 1][0] + S.x * 900, L[L.length - 1][1] + S.y * 900);
    c.lineTo(L[0][0] + S.x * 900, L[0][1] + S.y * 900);
    c.closePath();
    c.clip();
    for (let k = 1; k < N; k += 5)
      for (const [x, y] of [[k, 0], [k, N - 1], [0, k], [N - 1, k]]) { // prettier-ignore
        if (W.s[y * N + x] !== GT.SURF.WATER) continue;
        const g = c.createRadialGradient(x, y, 3, x, y, B);
        g.addColorStop(0, css(D, 0.6));
        g.addColorStop(1, css(D, 0));
        c.fillStyle = g;
        c.fillRect(x - B, y - B, B * 2, B * 2);
      }
    c.restore();
  }
  // Round the player's land the ground slopes down or up to the height of the country.
  function skirt(c, T, seen) {
    const st = T.s < 0.3 ? 4 : 2,
      B = GT.BLEND,
      H = (x, y) => GT.outHeight(W, x, y);
    c.lineWidth = 1.2 / T.s;
    for (let y = -28; y < N + 28; y += st)
      for (let x = -28; x < N + 28; x += st) {
        const mx = x + st / 2,
          my = y + st / 2;
        if (GT.inside(mx, my) || !seen(mx, my, 90, 330)) continue;
        if (GT.atSea(G.sea, mx, my) > -1.5) continue;
        const a = H(x, y),
          b = H(x + st, y),
          d = H(x + st, y + st),
          e = H(x, y + st),
          hx = (b + d - a - e) / 2 / st,
          hy = (d + e - a - b) / 2 / st,
          r = V.r,
          gu = r === 0 ? hx : r === 1 ? -hy : r === 2 ? -hx : hy,
          gv = r === 0 ? hy : r === 1 ? hx : r === 2 ? -hy : -hx,
          s = (gu * 0.78 - gv * 0.42) * 1.1,
          off = GT.outsideBy(mx, my),
          t = clamp(off / B, 0, 1),
          mine = W.own[GT.plotAt(clamp(mx, 0, N - 1), clamp(my, 0, N - 1))],
          L = 1 + (s / (1 + Math.abs(s) * 1.1)) * (V.pal.settled === 2 ? 0.45 : 1),
          high = clamp(((a + b + d + e) / 4 + (h2(x, y, 11) - 0.5) * 0.5 - V.pal.line) * 2.2 + 0.5, 0, 1), // snow on the high ground
          of = mix(land(), V.pal.snow, high),
          col = css(mix(V.ink(of, L, !mine), V.ink(of, L, false), t));
        const q = [P(x, y, a), P(x + st, y, b), P(x + st, y + st, d), P(x, y + st, e)].flat();
        poly(c, q, col);
        c.strokeStyle = col;
        c.stroke();
      }
  }
  /* ---------- painting one tile ---------- */
  const tiles = new Map();
  let tick = 0;
  // A generator, so that the work can be spread over several frames.
  function* paint(T) {
    const { s } = T,
      side = SIZE / s,
      img = art.canvas(SIZE, SIZE),
      c = img.getContext('2d'),
      p = V.pal,
      r = V.r;
    T.style = V.key;
    T.on = [];
    // Is a point of the map on this tile, or within m pixels of it? up: how far something standing there reaches.
    const seen = (x, y, m, up) => {
      const a = X(x, y),
        b = Y(x, y, G.base);
      return a > T.x - m && a < T.x + side + m && b > T.y - m && b < T.y + side + m + (up || 0);
    };
    // The part of the map this tile may show, as a box.
    const box4 = m => {
      const L = [];
      for (const a of [T.x - m, T.x + side + m])
        for (const b of [T.y - m, T.y + side + m]) {
          const d = (b + G.base * HZ) / HY,
            e = a / HX,
            u = (d + e) / 2,
            v = (d - e) / 2;
          L.push([backX(u, v, r), backY(u, v, r)]);
        }
      return { x0: Math.min(...L.map(q => q[0])), x1: Math.max(...L.map(q => q[0])), y0: Math.min(...L.map(q => q[1])), y1: Math.max(...L.map(q => q[1])) };
    };
    const grass = V.ink(land(), 1, false);
    c.fillStyle = css(grass);
    c.fillRect(0, 0, SIZE, SIZE);
    flat(c, T);
    const M = box4(40);
    // Lighter and darker grass.
    const BL = 34;
    for (let j = Math.floor(M.y0 / BL) - 1; j <= M.y1 / BL + 1; j++)
      for (let i = Math.floor(M.x0 / BL) - 1; i <= M.x1 / BL + 1; i++) {
        const x = (i + h2(i, j, 1)) * BL,
          y = (j + h2(i, j, 2)) * BL;
        if (!seen(x, y, 1300)) continue;
        c.globalAlpha = 0.34;
        disc(c, x, y, 10 + h2(i, j, 3) * 16, 7 + h2(i, j, 4) * 10, h2(i, j, 5) * 3, css(h2(i, j, 6) < 0.5 ? (p.biome === 'desert' ? mix(p.bare, p.rough, 0.45) : p.deep) : tone(land(), 0.14)));
      }
    c.globalAlpha = 1;
    yield;
    for (let j = Math.floor(M.y0 / FIELD) - 1; j <= M.y1 / FIELD + 1; j++)
      for (let i = Math.floor(M.x0 / FIELD) - 1; i <= M.x1 / FIELD + 1; i++) {
        const f = fieldAt(i, j);
        if (!f || !seen((f.Q[0][0] + f.Q[2][0]) / 2, (f.Q[0][1] + f.Q[2][1]) / 2, 1400)) continue;
        c.beginPath();
        f.Q.forEach((q, k) => c[k ? 'lineTo' : 'moveTo'](q[0], q[1]));
        c.closePath();
        c.fillStyle = css(weathered(f.col, 1));
        c.fill();
        if (f.rows && s > 0.08) {
          c.save();
          c.clip();
          c.strokeStyle = 'rgba(70,60,20,.13)';
          c.lineWidth = 0.5;
          c.beginPath();
          const [a, b] = [f.Q[0], f.Q[2]];
          for (let k = -14; k < FIELD + 14; k += 1.7) {
            if (f.along) {
              c.moveTo(a[0] - 14, a[1] + k);
              c.lineTo(b[0] + 14, a[1] + k);
            } else {
              c.moveTo(a[0] + k, a[1] - 14);
              c.lineTo(a[0] + k, b[1] + 14);
            }
          }
          c.stroke();
          c.restore();
          c.beginPath();
          f.Q.forEach((q, k) => c[k ? 'lineTo' : 'moveTo'](q[0], q[1]));
          c.closePath();
        }
        c.strokeStyle = css(weathered('#5b8f43', 0.8));
        c.lineWidth = 0.9;
        c.stroke();
      }
    yield;
    upright(c, T);
    skirt(c, T, seen);
    yield;
    flat(c, T);
    for (const q of G.lakes) {
      if (!seen(q.x, q.y, q.a * 50)) continue;
      disc(c, q.x, q.y, q.a + 1.2, q.b + 1.2, 0, css(p.shore));
      disc(c, q.x, q.y, q.a, q.b, 0, css(p.water[0]));
      disc(c, q.x, q.y, q.a - 1.4, q.b - 1.4, 0, css(p.water[1]));
      disc(c, q.x, q.y, q.a * 0.6, q.b * 0.55, 0, css(p.water[2]));
    }
    seaside(c);
    // The ground of the towns: pavement under everything, and a garden for each house, which leaves the streets.
    const street = css(weathered('#b3b1ae', 0.4));
    const things = [];
    const thing = (x, y, f) => things.push({ d: turnU(x, y, r) + turnV(x, y, r), f });
    for (const t of G.towns) {
      if (!seen(t.x, t.y, t.R * 46, 330)) continue;
      const key = 't' + t.i,
        n = GT.townHouses(t.town.people),
        L = GT.townPlots(t);
      T.on.push([key, look[key]]);
      c.fillStyle = street;
      c.beginPath();
      for (let k = 0; k < n; k++) {
        // A strip of pavement round each garden, and the street beside it where there is one.
        const q = L[k],
          i = ((q.i % 4) + 4) % 4,
          j = ((q.j % 4) + 4) % 4;
        c.rect(q.x - 1.42, q.y - 1.42, 2.84, 2.84);
        if (i === 1) c.rect(q.x + 1.1, q.y - 1.5, 2.8, 3);
        if (i === 3) c.rect(q.x - 3.9, q.y - 1.5, 2.8, 3);
        if (j === 1) c.rect(q.x - 1.5, q.y + 1.1, 3, 2.8);
        if (j === 3) c.rect(q.x - 1.5, q.y - 3.9, 3, 2.8);
      }
      c.fill();
      for (const [m, col] of [[0, css(mix(p.rough, '#d8d2c0', 0.35))], [1, css(mix(p.fair[1], '#cfd0b8', 0.2))]]) { // prettier-ignore
        c.fillStyle = col;
        c.beginPath();
        for (let k = 0; k < n; k++) if (L[k].c % 2 === m) c.rect(L[k].x - 1.12, L[k].y - 1.12, 2.24, 2.24);
        c.fill();
      }
      for (let k = 0; k <= n && k < L.length; k++) {
        const q = L[k];
        if (seen(q.x, q.y, 90, 330)) thing(q.x, q.y, k === n ? () => site(c, q, t.town.size > 1) : () => house(c, t, q, k, n, s));
      }
    }
    yield;
    upright(c, T);
    const road = css(weathered('#8f949d', 0.35)),
      kerb = css(weathered('#efe6cf', 0.3));
    const near = [...G.roads, ...drives].map(stepped).filter(L => L.some((q, k) => k % 6 === 0 && seen(q.x, q.y, 420)));
    for (const L of near) ribbon(c, L, 1.35, kerb);
    for (const L of near) ribbon(c, L, 1.05, road);
    if (s > 0.15) {
      c.strokeStyle = 'rgba(255,255,255,.8)';
      c.lineWidth = 2.2;
      c.setLineDash([14, 16]);
      c.beginPath();
      for (const L of near)
        L.forEach((q, k) => {
          const a = P(q.x, q.y, q.h);
          c[k ? 'lineTo' : 'moveTo'](a[0], a[1]);
        });
      c.stroke();
      c.setLineDash([]);
    }
    yield;
    flat(c, T);
    for (const q of G.clubs) {
      if (!seen(q.x, q.y, q.R * 46, 160)) continue;
      const key = 'c' + q.i,
        who = rivals.clubs[q.i];
      T.on.push([key, look[key]]);
      links(c, q, who);
    }
    const shown = plots.filter(q => seen(q.x + MID, q.y + MID, N * 34, 200));
    for (const q of shown) {
      T.on.push([q.key, look[q.key]]);
      plotGround(c, q);
    }
    upright(c, T);
    yield;
    // Everything that stands up, from the back to the front.
    for (const q of shown) plotThings(c, q, s, thing, tree);
    for (const q of G.clubs) {
      if (!T.on.some(o => o[0] === 'c' + q.i)) continue;
      const who = rivals.clubs[q.i];
      thing(q.door.x, q.door.y, () => clubhouse(c, q.door, who));
      q.holes.slice(0, who.holes).forEach(h =>
        thing(h.pin.x, h.pin.y, () => {
          const a = P(h.pin.x, h.pin.y);
          flag(c, a[0], a[1], s < 0.2 ? 74 : 56, who.a, '', s < 0.1 ? 2.6 : s < 0.2 ? 1.7 : 1);
        }),
      );
      const next = who.work && q.holes[who.holes];
      if (next) thing(next.line[3].x, next.line[3].y, () => digger(c, next.line[3]));
      for (const g of grove(q)) if (g[5] >= who.holes) tree(g);
    }
    function tree(g) {
      if (!seen(g[0], g[1], 60, 90)) return;
      thing(g[0], g[1], () => {
        const h = GT.outHeight(W, g[0], g[1]),
          a = X(g[0], g[1]),
          b = Y(g[0], g[1], h);
        if (s < 0.08) {
          const e = g[2] === OBJ.ROCK ? '#b8b3a8' : V.leaf(g[2]);
          oval(c, a + 6, b, 17, 7, 'rgba(24,40,50,.2)');
          oval(c, a, b - 19, 17 * g[4], 21 * g[4], e);
          return;
        }
        oval(c, a + 9, b + 1, 24 * g[4], 9 * g[4], 'rgba(24,40,50,.2)');
        const e = V.tree(g[2], g[3], art.stepFor(s));
        c.drawImage(e.img, a + e.x * g[4], b + e.y * g[4], e.w * g[4], e.h * g[4]);
      });
    }
    const R4 = box4(110);
    let work = 0;
    for (let j = Math.floor(R4.y0 / PATCH) - 1; j <= R4.y1 / PATCH + 1; j++) {
      for (let i = Math.floor(R4.x0 / PATCH) - 1; i <= R4.x1 / PATCH + 1; i++) {
        if (!seen((i + 0.5) * PATCH, (j + 0.5) * PATCH, 330, 90)) continue;
        for (const g of copse(i, j)) tree(g);
        if (++work % 160 === 0) yield;
      }
    }
    if (W.biome === 'mountain' || W.biome === 'desert') {
      const R5 = box4(900);
      for (let j = Math.floor(R5.y0 / RANGE) - 1; j <= R5.y1 / RANGE + 1; j++)
        for (let i = Math.floor(R5.x0 / RANGE) - 1; i <= R5.x1 / RANGE + 1; i++) {
          const q = peak(i, j);
          if (q && seen(q.x, q.y, q.a * 50, q.h * HZ)) thing(q.x, q.y, () => mountain(c, q));
        }
    }
    things.sort((a, b) => a.d - b.d);
    for (let k = 0; k < things.length; k++) {
      things[k].f();
      if (k % 50 === 49) yield;
    }
    T.img = img;
    T.stale = false;
  }
  function digger(c, q) {
    const a = q.x,
      b = q.y;
    box(c, a - 0.8, b - 0.5, a + 0.8, b + 0.5, 0, 0.35, '#4b4b55', '#35353d', '#5a5a64');
    box(c, a - 0.6, b - 0.42, a + 0.3, b + 0.42, 0.35, 1, '#ffc61a', '#d99a00', '#ffe07a');
    const p = P(a + 0.4, b, G.base + 0.7),
      e = P(a + 1.7, b, G.base + 1.5),
      f = P(a + 2.3, b, G.base + 0.3);
    c.strokeStyle = '#e0a200';
    c.lineWidth = 5;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(p[0], p[1]);
    c.lineTo(e[0], e[1]);
    c.lineTo(f[0], f[1]);
    c.stroke();
  }

  /* ---------- which tiles are needed ---------- */
  let job = null,
    seenKey = '';
  function newWorld() {
    tiles.clear();
    job = null;
    fields = new Map();
    copses = new Map();
    peaks = new Map();
    markWays();
  }
  function fresh() {
    look = {};
    for (const t of G.towns) look['t' + t.i] = GT.placeLook(W, 't' + t.i);
    for (const c of G.clubs) look['c' + c.i] = GT.placeLook(W, 'c' + c.i);
    for (const p of plots) look[p.key] = GT.placeLook(W, p.key);
  }
  const old = T => T.stale || T.style !== V.key || T.on.some(([k, v]) => look[k] !== v);
  const idOf = (lv, i, j) => `${V.r}|${lv}|${i}|${j}`;
  let lastLook = 0;
  function start(v, w) {
    V = v;
    const G2 = GT.region(w);
    // A plot that has been bought gets a drive, and the trees along it go.
    if (w !== W || G2 !== G || GT.S.sites.length !== owned) {
      W = w;
      G = G2;
      owned = GT.S.sites.length;
      plots = GT.plots ? GT.plots(W) : [];
      drives = GT.drives ? GT.drives(W) : [];
      rivals = GT.rivals(W);
      newWorld();
      fresh();
      heights = W.rev;
    }
    if (V.clock - lastLook > 1 || V.clock < lastLook) {
      lastLook = V.clock;
      const was = look;
      fresh();
      if (Object.keys(look).some(k => k[0] === 't' && look[k] !== was[k])) copses.clear(); // a town has spread, so trees go
      // The player has dug at the edge of the land, or bought some: the slope outside follows.
      if (heights !== W.rev) {
        heights = W.rev;
        const k = edgeKey();
        if (k !== seenKey) {
          seenKey = k;
          for (const L of [...G.roads, ...drives]) fine.delete(L);
          for (const T of tiles.values()) if (T.rim) T.stale = true;
        }
      }
    }
  }
  let heights = -1,
    owned = 0;
  function edgeKey() {
    let a = 0;
    for (let k = 0; k <= N; k += 3) for (const [x, y] of [[k, 0], [k, N], [0, k], [N, k]]) a = (a * 31 + Math.round(GT.heightAt(W, x, y) * 8)) | 0; // prettier-ignore
    return a + '|' + [...W.own].join('');
  }
  const rim = T => {
    const side = SIZE / T.s;
    for (let y = -26; y <= N + 26; y += 8) for (let x = -26; x <= N + 26; x += 8) if (!GT.inside(x, y) && X(x, y) > T.x - 300 && X(x, y) < T.x + side + 300 && Y(x, y, 2) > T.y - 300 && Y(x, y, 2) < T.y + side + 300) return true;
    return false;
  };
  // hidden: only the player's own land is on the screen, so there is nothing to paint.
  function draw(c, v, w, hidden) {
    start(v, w);
    tick++;
    if (hidden) return;
    const want = V.z * V.dpr;
    let lv = SCALES.findIndex(s => s >= want * 0.72);
    if (lv < 0) lv = SCALES.length - 1;
    const x0 = V.camX - V.w / 2 / V.z,
      x1 = V.camX + V.w / 2 / V.z,
      y0 = V.camY - V.h / 2 / V.z,
      y1 = V.camY + V.h / 2 / V.z;
    c.fillStyle = css(V.ink(land(), 1, false));
    c.fillRect(x0, y0, x1 - x0, y1 - y0);
    const list = (l, m) => {
      const S = SIZE / SCALES[l],
        out = [];
      for (let j = Math.floor(y0 / S - m); j <= y1 / S + m; j++) for (let i = Math.floor(x0 / S - m); i <= x1 / S + m; i++) out.push([i, j, Math.hypot((i + 0.5) * S - V.camX, (j + 0.5) * S - V.camY)]);
      return out;
    };
    const need = [],
      ask = (l, i, j, d, first) => {
        const T = tiles.get(idOf(l, i, j));
        if (T) T.used = tick;
        if (!T || old(T)) need.push({ l, i, j, d: d + (first ? -1e7 : 0) + (T ? 1e6 : 0) });
        return T && T.img ? T : null;
      };
    const put = (T, x, y, S) => c.drawImage(T.img, x, y, S, S);
    const S = SIZE / SCALES[lv];
    // A rough picture of everything first, two sizes down, then the sharp one over it.
    const under = Math.max(0, lv - 2),
      U = SIZE / SCALES[under];
    const sharp = list(lv, 0).map(([i, j, d]) => [i, j, ask(lv, i, j, d, false)]);
    if (under !== lv && sharp.some(q => !q[2]))
      for (const [i, j, d] of list(under, 0)) {
        const T = ask(under, i, j, d, true);
        if (T) put(T, i * U, j * U, U);
      }
    c.imageSmoothingEnabled = true;
    for (const [i, j, T] of sharp) if (T) put(T, i * S, j * S, S);
    // Work: a little each frame, more when there is nothing to look at yet.
    const t0 = performance.now(),
      empty = sharp.filter(q => !q[2]).length,
      most = V.hurry ? 400 : empty > sharp.length / 2 ? 14 : 5;
    need.sort((a, b) => a.d - b.d);
    let turns = 0;
    while (performance.now() - t0 < most) {
      if (job && (job.T.r !== V.r || job.key !== V.key || job.W !== W)) job = null;
      if (!job) {
        const q = need.shift();
        if (!q) break;
        const T = { r: V.r, s: SCALES[q.l], x: (q.i * SIZE) / SCALES[q.l], y: (q.j * SIZE) / SCALES[q.l], used: tick, on: [], id: idOf(q.l, q.i, q.j) };
        T.rim = rim(T);
        job = { T, it: paint(T), key: V.key, W };
      }
      if (job.it.next().done) {
        tiles.set(job.T.id, job.T);
        job = null;
      }
      if (++turns > 4000) break;
    }
    waiting = need.length + (job ? 1 : 0);
    if (tiles.size > MOST) for (const [k, T] of [...tiles].sort((a, b) => a[1].used - b[1].used).slice(0, tiles.size - MOST)) if (T.used < tick - 30) tiles.delete(k);
    alive(c, [x0, y0, x1, y1]);
  }
  let waiting = 0;

  /* ---------- what moves: cars on the roads, golfers on the rivals' courses ---------- */
  const PAINTS = ['#e8503f', '#3a7ca5', '#ffd23f', '#ffffff', '#2f8f5b', '#8a6a9a', '#f28c38', '#37474f'];
  let crowd = new Map();
  function alive(c, [x0, y0, x1, y1]) {
    const k = V.z * V.dpr,
      inn = q => q[0] > x0 - 40 && q[0] < x1 + 40 && q[1] > y0 - 40 && q[1] < y1 + 60;
    if (k < 0.1) return;
    const late = GT.S.tod < 6.5 || GT.S.tod > 21,
      L = [];
    [...G.roads, ...drives].forEach((road, i) => {
      const F = stepped(road);
      if (F.length < 12) return;
      const n = late ? 1 : Math.max(1, Math.round(F.length / 34));
      for (let a = 0; a < n; a++) {
        const speed = 2.6 + h2(i, a, 3) * 1.6, // points of the road a second
          at = (V.clock * speed + h2(i, a, 4) * F.length * 2) % (F.length * 2 - 2),
          back = at > F.length - 1,
          t = back ? F.length * 2 - 2 - at : at,
          j = Math.min(F.length - 2, Math.floor(t)),
          p = F[j],
          q = F[j + 1],
          e = t - j,
          d = Math.hypot(q.x - p.x, q.y - p.y) || 1,
          sx = (((q.y - p.y) / d) * -0.45) * (back ? -1 : 1),
          sy = (((q.x - p.x) / d) * 0.45) * (back ? -1 : 1),
          x = p.x + (q.x - p.x) * e + sx,
          y = p.y + (q.y - p.y) * e + sy,
          h = p.h + (q.h - p.h) * e,
          o = P(x, y, h);
        if (inn(o)) L.push({ d: o[1], o, x, y, h, dx: (q.x - p.x) / d, dy: (q.y - p.y) / d, col: PAINTS[(h2(i, a, 5) * 8) | 0] });
      }
    });
    L.sort((a, b) => a.d - b.d);
    for (const q of L) car(c, q, k);
    if (late || k < 0.16) return;
    const mine = plots.filter(p => p.site).map((p, i) => {
      const L = survey(p.site).holes;
      return { i: 20 + i, x: p.x + MID, y: p.y + MID, R: 60, n: L.length, holes: L.map(h => ({ line: h.line.map(q => move(q, p)) })) };
    });
    for (const g of [...G.clubs, ...mine]) {
      const who = g.n === undefined ? rivals.clubs[g.i] : { holes: g.n },
        m = P(g.x, g.y);
      if (m[0] < x0 - g.R * 46 || m[0] > x1 + g.R * 46 || m[1] < y0 - g.R * 24 || m[1] > y1 + g.R * 24) continue;
      g.holes.slice(0, who.holes).forEach((h, i) => {
        // Two people going round, a little apart. They stop to hit, and stop longer on the green.
        const lap = 60 + h2(g.i, i, 8) * 30,
          t = (V.clock / lap + h2(g.i, i, 9)) % 1,
          leg = Math.min(1, t * 1.15) * 3,
          on = Math.min(1, (Math.floor(leg) + clamp((leg % 1) * 1.6 - 0.6, 0, 1)) / 3),
          walk = leg % 1 > 0.38 && leg < 3,
          f = Math.min(5, Math.floor(on * 6)),
          e = on * 6 - f,
          a = h.line[f],
          b = h.line[f + 1],
          yaw = Math.atan2(b.y - a.y, b.x - a.x);
        for (const z of [-0.5, 0.6]) {
          const x = a.x + (b.x - a.x) * e + Math.cos(yaw + 1.57) * z,
            y = a.y + (b.y - a.y) * e + Math.sin(yaw + 1.57) * z,
            o = P(x, y);
          if (!inn(o)) continue;
          const id = g.i * 100 + i * 2 + (z > 0 ? 1 : 0);
          let l = crowd.get(id);
          if (!l) crowd.set(id, (l = GT.randomLook(GT.rng(id + 5))));
          oval(c, o[0] + 3, o[1], 9, 4, 'rgba(18,34,78,.24)');
          if (k < 0.34) {
            oval(c, o[0], o[1] - 13, 7, 12, l.top || l.shirt || PAINTS[id % 8]);
            oval(c, o[0], o[1] - 30, 6, 6, '#f1c9a5');
          } else V.person(c, l, yaw, walk ? 'walk' : z > 0 ? 'stand' : 'swing', V.clock + id, o);
        }
      });
    }
  }
  function car(c, q, k) {
    if (k < 0.2) {
      oval(c, q.o[0], q.o[1] - 6, 17, 11, q.col);
      return;
    }
    const nx = -q.dy,
      ny = q.dx,
      B = (a, b, h) => P(q.x + q.dx * a + nx * b, q.y + q.dy * a + ny * b, q.h + h),
      block = (a0, a1, b, lo, hi, col, top) => {
        const F = [[a0, -b], [a1, -b], [a1, b], [a0, b]], // prettier-ignore
          D = F.map(e => B(e[0], e[1], lo)),
          U = F.map(e => B(e[0], e[1], hi));
        // The sides whose lower edge faces the viewer.
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) & 3,
            cx = (D[0][0] + D[2][0]) / 2,
            cy = (D[0][1] + D[2][1]) / 2;
          if ((D[i][1] + D[j][1]) / 2 > cy) poly(c, [...D[i], ...D[j], ...U[j], ...U[i]], css(tone(col, (D[i][0] + D[j][0]) / 2 < cx ? -0.06 : -0.26)));
        }
        poly(c, U.flat(), top || css(tone(col, 0.12)));
      };
    oval(c, q.o[0] + 3, q.o[1] + 1, 24, 12, 'rgba(18,34,78,.28)');
    block(-0.55, 0.55, 0.26, 0.05, 0.28, q.col);
    block(-0.34, 0.2, 0.22, 0.28, 0.5, '#48606f', css(tone(q.col, 0.2)));
  }

  /* ---------- names, and lights in the dark ---------- */
  let hits = [];
  function top(c, v, w, home) {
    hits = [];
    if (V.dark > 0.1) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const spot = (x, y, R, a) => {
        const q = GT.toScreen(x, y),
          z = R * 45 * V.z;
        if (q.x < -z || q.x > V.w + z || q.y < -z || q.y > V.h + z) return;
        c.save();
        c.translate(q.x, q.y - 12 * V.z);
        c.scale(1, 0.55);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, z);
        g.addColorStop(0, `rgba(255,196,92,${(a * V.dark).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(255,170,70,${(a * V.dark * 0.45).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,160,60,0)');
        c.fillStyle = g;
        c.fillRect(-z, -z, z * 2, z * 2);
        c.restore();
      };
      for (const t of G.towns) spot(t.x, t.y, nowR(t) + 3, 0.55);
      for (const g of G.clubs) spot(g.door.x, g.door.y, 9, 0.5);
      for (const p of plots) if (p.site) spot(p.x + p.site.gate.x, p.y + p.site.gate.y - 6, 11, 0.5);
      c.restore();
    }
    if (V.z > 0.7) return;
    const taken = [];
    const name = (x, y, up, text, small, badge, key, weigh) => {
      const q = GT.toScreen(x, y);
      if (q.x < -60 || q.x > V.w + 60 || q.y < 40 || q.y > V.h + 40) return;
      c.font = `800 ${weigh ? 14 : 12.5}px Grandstander, "Trebuchet MS", sans-serif`;
      const a = c.measureText(text).width;
      c.font = '700 11px Nunito, "Segoe UI", sans-serif';
      const b = small ? c.measureText(small).width : 0,
        left = badge ? 24 : 0,
        wide = Math.max(a, b) + 16 + left,
        tall = small ? 35 : 22,
        X0 = q.x - wide / 2,
        Y0 = q.y - up * V.z - tall - 4;
      if (taken.some(t => X0 < t[0] + t[2] && X0 + wide > t[0] && Y0 < t[1] + t[3] && Y0 + tall > t[1])) return;
      taken.push([X0, Y0, wide, tall]);
      hits.push({ x: X0, y: Y0, w: wide, h: tall, key });
      art.round(c, X0, Y0 + 2, wide, tall, 9);
      c.fillStyle = 'rgba(28,32,56,.4)';
      c.fill();
      art.round(c, X0, Y0, wide, tall, 9);
      c.fillStyle = weigh ? '#ffd23f' : '#fffaf0';
      c.fill();
      c.strokeStyle = 'rgba(38,34,48,.85)';
      c.lineWidth = 1.5;
      c.stroke();
      poly(c, [q.x - 5, Y0 + tall, q.x + 5, Y0 + tall, q.x, Y0 + tall + 6], 'rgba(38,34,48,.85)');
      if (badge && GT.drawBadge) {
        c.save();
        c.translate(X0 + 16, Y0 + tall / 2);
        art.round(c, -10, -10, 20, 20, 5);
        c.fillStyle = badge.a;
        c.fill();
        GT.drawBadge(c, badge, 14);
        c.restore();
      }
      c.fillStyle = '#1c2b33';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.font = `800 ${weigh ? 14 : 12.5}px Grandstander, "Trebuchet MS", sans-serif`;
      c.fillText(text, X0 + 8 + left, Y0 + (small ? 11.5 : 12));
      if (small) {
        c.font = '700 11px Nunito, "Segoe UI", sans-serif';
        c.fillStyle = '#4a5c62';
        c.fillText(small, X0 + 8 + left, Y0 + 25.5);
      }
    };
    if (home) name(MID, MID, 420, W.name, `${GT.plural(W.stars, 'star')}, ${GT.plural(GT.openHoles(W).length, 'hole')}`, null, 'me', true);
    for (const p of plots) if (p.site) name(p.x + MID, p.y + MID, 300, p.site.name, `Yours, ${GT.plural(p.site.stars, 'star')}, ${GT.plural(p.site.holes.length, 'hole')}`, null, p.key, true);
    const sale = () => {
      for (const p of plots) if (!p.site) name(p.x + MID, p.y + MID, V.z < 0.08 ? 240 : 170, p.lot.name, GT.free() || GT.S.sites.some(s => s.stars > 2) ? `For sale, ${GT.money(GT.lotPrice(W, p.lot))}` : 'For sale', null, p.key);
    };
    if (GT.S.sites.some(s => s.stars > 2)) sale();
    for (const g of G.clubs) {
      const who = rivals.clubs[g.i];
      name(g.door.x, g.door.y, 130, who.name, `${GT.plural(who.stars, 'star')}, ${GT.plural(who.holes, 'hole')}${who.work ? ', building' : ''}`, who, 'c' + g.i);
    }
    for (const t of G.towns.slice().sort((a, b) => b.town.people - a.town.people)) name(t.x, t.y, t.town.size === 3 ? 330 : 150, t.town.name, V.z > 0.05 ? `${GT.commas(t.town.people)} people` : '', null, 't' + t.i);
    if (!GT.S.sites.some(s => s.stars > 2)) sale();
  }
  // The place under a finger: 't0' to 't5', 'c0' to 'c3', 'p0' to 'p2' or 'pr' (lands.js), 'me' or null.
  function at(sx, sy) {
    if (!G || !V) return null;
    for (const q of hits) if (sx > q.x - 4 && sx < q.x + q.w + 4 && sy > q.y - 4 && sy < q.y + q.h + 8) return q.key;
    const p = GT.outAt(sx, sy);
    if (!p || GT.inside(p.x, p.y)) return null;
    for (const g of G.clubs) if (Math.hypot(g.x - p.x, g.y - p.y) < g.R) return 'c' + g.i;
    for (const t of G.towns) if (Math.hypot(t.x - p.x, t.y - p.y) < nowR(t) + 2) return 't' + t.i;
    const q = plots.find(q => p.x > q.x && p.y > q.y && p.x < q.x + N && p.y < q.y + N);
    return q ? q.key : null;
  }
  GT.outland = { draw, top, at, stats: () => ({ tiles: tiles.size, waiting }) };
  // Fly to a town or a club.
  GT.lookAtPlace = function (key) {
    const p = key[0] === 'p' && GT.plotFor(GT.W, key),
      Q = p ? { x: p.x + MID, y: p.y + MID, R: 56 } : GT.region(GT.W)[key[0] === 't' ? 'towns' : 'clubs'][+key.slice(1)];
    if (!Q) return;
    GT.follow = null;
    GT.look(Q.x, Q.y, clamp(GT.view.w / (Math.max(18, Q.R) * 2 * 50), 0.1, 0.42), 1400);
  };
})();
