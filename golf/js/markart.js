/* Drawing the landmarks: see marks.js for what they are and do. They are put together with the same kit as the other buildings
 * (buildings.js), in the same space: a runs across, b runs deep with the front towards larger b, and c is up. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    art = GT.art,
    { css, tone, oval, line, poly, round } = art,
    { rect, lit, shine, hole, win, door, sign, boards, bricks, badge, all, smoke, waving } = Object.assign({ waving: art.waving }, art.kit),
    B = art.BUILDINGS,
    { OBJ } = GT,
    TAU = Math.PI * 2,
    HALF = Math.PI / 2,
    U = 40;
  const T = (c, k) => css(tone(c, k)),
    ink = c => (typeof c === 'string' ? c : css(c)),
    A = () => art.club().a,
    B2 = () => art.club().b,
    SNOW = '#f4f9ff',
    WHITE = '#fffaf0';

  /* ---------- round walls, rough rocks and other shapes that are not boxes ---------- */
  // How far a direction on the plan points towards us (1) or away (-1), and the angle that does so most.
  const towards = (K, da, db) => {
    const o = K.view(0, 0),
      v = K.view(da, db);
    return (v[0] - o[0] + v[1] - o[1]) / Math.SQRT2;
  };
  const eye = K => Math.atan2(towards(K, 0, 1), towards(K, 1, 0));
  // The light on a face that looks along (na, nb, nc): the same sum as for the flat walls of the kit.
  const light = (K, na, nb, nc) => {
    const o = K.view(0, 0),
      v = K.view(na, nb),
      L = Math.hypot(na, nb, nc) || 1;
    return ((-(v[0] - o[0]) * 0.55 + (v[1] - o[1]) * 0.3 + Math.abs(nc) * 0.7) / L) * 0.42 - 0.12;
  };
  const inView = (K, na, nb, nc) => towards(K, na, nb) * 0.866 + nc * 0.5 > 0.001;
  const face = (c, P, col) => {
    c.beginPath();
    P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
    c.fillStyle = c.strokeStyle = col;
    c.lineWidth = 0.6;
    c.lineJoin = 'round';
    c.fill();
    c.stroke();
  };

  // An upright round wall. paint(c, P) works on its skin with P.patch(f0, f1, z0, z1, colour, arch): angles run round it and heights are
  // from the ground. Only the half that faces us is painted.
  function cone(c, K, a, b, r0, r1, c0, c1, col, o) {
    o = o || {};
    const [x, y] = K.at(a, b, c0),
      [x1, y1] = K.at(a, b, c1),
      R = r0 * 45.2,
      Q = r1 * 45.2,
      f = eye(K),
      rAt = z => r0 + ((r1 - r0) * (z - c0)) / (c1 - c0);
    const side = () => {
      c.beginPath();
      c.moveTo(x - R, y);
      c.lineTo(x1 - Q, y1);
      c.ellipse(x1, y1, Q, Q / 2, 0, Math.PI, 0, true);
      c.lineTo(x + R, y);
      c.ellipse(x, y, R, R / 2, 0, 0, Math.PI);
      c.closePath();
    };
    const P = {
      eye: f,
      on: (g, z) => K.at(a + Math.cos(g) * rAt(z), b + Math.sin(g) * rAt(z), z),
      // The part of an angle range that can be seen, or null.
      seen: (f0, f1) => {
        if (f1 - f0 > 6.2) return [f - HALF, f + HALF];
        const w = (f1 - f0) / 2;
        let d = (((((f0 + f1) / 2 - f + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
        const lo = Math.max(d - w, -HALF),
          hi = Math.min(d + w, HALF);
        return hi - lo > 0.01 ? [f + lo, f + hi, d, w] : null;
      },
      patch: (f0, f1, z0, z1, k, arch) => {
        const q = P.seen(f0, f1);
        if (!q) return false;
        const n = Math.max(2, Math.ceil((q[1] - q[0]) * 14));
        c.beginPath();
        for (let i = 0; i <= n; i++) c.lineTo(...P.on(GT.lerp(q[0], q[1], i / n), z0));
        for (let i = n; i >= 0; i--) {
          const g = GT.lerp(q[0], q[1], i / n),
            u = arch ? GT.clamp((g - f - q[2]) / q[3], -1, 1) : 0;
          c.lineTo(...P.on(g, z1 - (arch ? arch * (1 - Math.sqrt(1 - u * u)) : 0)));
        }
        c.closePath();
        c.fillStyle = ink(k);
        c.fill();
        return true;
      },
      // A window with a round top, in a white frame, lit after dark.
      pane: (g, z, w, h, k) => {
        const u = w / rAt(z) / 2,
          m = 0.035,
          e = m / rAt(z);
        if (!c.glow) P.patch(g - u - e, g + u + e, z - m, z + h + m, k || WHITE, w / 2 + m);
        if (c.glow) lit(c, () => P.patch(g - u, g + u, z, z + h, '#ffdf8a', w / 2));
        else {
          P.patch(g - u, g + u, z, z + h, '#4f9fc9', w / 2);
          P.patch(g - u, g - u * 0.1, z + h * 0.35, z + h * 0.9, '#9bd8f0', w / 3);
          P.patch(g - u * 0.09, g + u * 0.09, z, z + h, k || WHITE);
          P.patch(g - u - e * 1.6, g + u + e * 1.6, z - 0.06, z - 0.015, T(k || WHITE, -0.12));
        }
      },
    };
    side();
    c.fillStyle = ink(col);
    c.fill();
    c.save();
    side();
    c.clip();
    if (o.paint) o.paint(c, P);
    if (!c.glow) {
      const w = Math.max(R, Q),
        g = c.createLinearGradient(x - w, 0, x + w, 0);
      for (const [p, k] of [
        [0, 'rgba(255,250,222,.04)'],
        [0.24, 'rgba(255,250,222,.24)'],
        [0.46, 'rgba(255,250,222,0)'],
        [0.5, 'rgba(26,20,72,0)'],
        [1, 'rgba(26,20,72,.42)'],
      ])
        g.addColorStop(p, k);
      c.fillStyle = g;
      c.fillRect(x - w, y1 - Q, w * 2, y - y1 + R + Q);
    }
    c.restore();
    if (r1 > 0.02 && o.top !== null) oval(c, x1, y1, Q, Q / 2, o.top ? css(o.top) : T(col, 0.2));
  }
  const roundWall = (K, a, b, r0, r1, c0, c1, col, o) => {
    const r = Math.max(r0, r1);
    return K.add([a - r, b - r, c0, a + r, b + r, c1], c => cone(c, K, a, b, r0, r1, c0, c1, col, o));
  };

  // A shape turned on a wheel. prof: [radius, height] from the bottom up. colour(angle, height) gives what each part is painted.
  function turned(c, K, a, b, c0, prof, colour, n) {
    n = n || 48;
    const f = eye(K);
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, z0] = prof[j],
        [r1, z1] = prof[j + 1],
        dr = r1 - r0,
        dz = z1 - z0,
        L = Math.hypot(dr, dz) || 1;
      for (let i = 0; i < n; i++) {
        // from the far side to the near one
        const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2),
          g = f + Math.PI + ((k + 0.5) / n) * TAU,
          na = (Math.cos(g) * dz) / L,
          nb = (Math.sin(g) * dz) / L,
          nc = -dr / L;
        if (!inView(K, na, nb, nc)) continue;
        const g0 = g - Math.PI / n,
          g1 = g + Math.PI / n,
          p = (q, r, z) => K.at(a + Math.cos(q) * r, b + Math.sin(q) * r, c0 + z);
        const col = colour(g, (z0 + z1) / 2);
        face(c, [p(g0, r0, z0), p(g0, r1, z1), p(g1, r1, z1), p(g1, r0, z0)], c.glow ? css(col) : T(col, light(K, na, nb, nc)));
      }
    }
  }
  // Points between the ones given, on a smooth curve through them.
  const smoothly = (P, n) => {
    const out = [],
      at = i => P[GT.clamp(i, 0, P.length - 1)];
    for (let i = 0; i + 1 < P.length; i++)
      for (let k = 0; k < n; k++) {
        const t = k / n;
        out.push(
          [0, 1].map(
            j =>
              0.5 *
              (2 * at(i)[j] +
                (at(i + 1)[j] - at(i - 1)[j]) * t +
                (2 * at(i - 1)[j] - 5 * at(i)[j] + 4 * at(i + 1)[j] - at(i + 2)[j]) * t * t +
                (3 * at(i)[j] - at(i - 1)[j] - 3 * at(i + 1)[j] + at(i + 2)[j]) * t * t * t),
          ),
        );
      }
    out.push(P[P.length - 1]);
    return out;
  };

  // A rough ring of points round a middle, for a layer of rock. The angles run the same way round as in K.at.
  const rough = (r, a, b, ra, rb, n, wob) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const g = ((i + r.range(-0.22, 0.22)) / n) * TAU,
        k = 1 + r.range(-wob, wob);
      out.push([a + Math.cos(g) * ra * k, b + Math.sin(g) * rb * k]);
    }
    return out;
  };
  // A flat slab of rock with upright, slightly leaning sides. o: {lean, top, cap (snow lies on it), decor}.
  function slab(K, pts, c0, c1, col, o) {
    o = o || {};
    const as = pts.map(p => p[0]),
      bs = pts.map(p => p[1]),
      n = pts.length,
      ma = as.reduce((s, v) => s + v, 0) / n,
      mb = bs.reduce((s, v) => s + v, 0) / n,
      lean = 1 - (o.lean === undefined ? 0.05 : o.lean),
      up = pts.map(p => [ma + (p[0] - ma) * lean, mb + (p[1] - mb) * lean]);
    return K.add([Math.min(...as), Math.min(...bs), c0, Math.max(...as), Math.max(...bs), c1], c => {
      const at = (p, z) => K.at(p[0], p[1], z),
        h = (c1 - c0) * U,
        near = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i],
          q = pts[(i + 1) % n],
          na = q[1] - p[1],
          nb = p[0] - q[0];
        if (towards(K, na, nb) <= 0) continue;
        near.push([p, q, up[i], up[(i + 1) % n], light(K, na, nb, 0.12 * Math.hypot(na, nb))]);
      }
      for (const [p, q, p1, q1, k] of near) {
        face(c, [at(p, c0), at(p1, c1), at(q1, c1), at(q, c0)], T(col, k));
        if (c.glow) continue;
        // a crack or two, a pale upper edge and a dark foot
        const x0 = at(p, c0),
          x1 = at(q, c0),
          y0 = at(p1, c1),
          y1 = at(q1, c1),
          w = Math.abs(x1[0] - x0[0]);
        if (w > 9 && h > 7) {
          const t = 0.3 + ((p[0] * 7.3 + p[1] * 3.1) % 0.4),
            m = [GT.lerp(y0[0], y1[0], t), GT.lerp(y0[1], y1[1], t)],
            d = [GT.lerp(x0[0], x1[0], t + 0.05), GT.lerp(x0[1], x1[1], t + 0.05)];
          line(c, [m[0], m[1] + 1.5, GT.lerp(m[0], d[0], 0.6) - 1, GT.lerp(m[1], d[1], 0.6)], 0.8, css(tone(col, -0.45), 0.55));
        }
        line(c, [...y0, ...y1], 1.1, css(tone(col, 0.5), 0.6));
        poly(c, [x0[0], x0[1], x1[0], x1[1], x1[0], x1[1] - 1.8, x0[0], x0[1] - 1.8], 'rgba(26,20,72,.16)');
      }
      const lid = up.map(p => at(p, c1)),
        white = art.snowy && o.cap !== false;
      face(c, lid, white ? SNOW : T(o.top || col, 0.2));
      if (o.lid && !c.glow) o.lid(c, lid, white);
      if (white) for (const [, , p1, q1] of near) line(c, [...at(p1, c1), ...at(q1, c1)], 2.4, SNOW);
    });
  }
  // A few loose stones, each like the rocks that lie about on the land.
  const stones = (K, L, col) => {
    for (const [a, b, s] of L) {
      const r = GT.rng(Math.round(a * 91 + b * 370 + s * 1000));
      slab(K, rough(r, a, b, s, s, 7, 0.12), 0, s * r.range(0.8, 1.15), col, { lean: 0.32 });
    }
  };
  // Something that grows, drawn like the trees on the land.
  const plant = (K, a, b, c0, kind, v, k) =>
    K.thing(a, b, c0, 0.1, 0.7, (c, x, y) => {
      if (c.glow) return;
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      art.tree(c, kind, v, { biome: GT.W ? GT.W.biome : 'park', season: K.icon ? 1 : art.season || 0, snow: art.snowy });
      c.restore();
    });
  const biome = () => (GT.W ? GT.W.biome : 'park');

  // Stone walls with a rough outline, as seen from the front: [along, up] from the lower left. along: 'a' or 'b'. The outline may go round a doorway.
  function ruinWall(K, along, from, s0, s1, outline, col, seed) {
    const as = outline.map(p => p[0]),
      zs = outline.map(p => p[1]),
      lo = from + Math.min(...as),
      hi = from + Math.max(...as),
      box = along === 'a' ? [lo, s0, 0, hi, s1, Math.max(...zs)] : [s0, lo, 0, s1, hi, Math.max(...zs)],
      at = (u, s, z) => (along === 'a' ? K.at(from + u, s, z) : K.at(s, from + u, z)),
      N = (u, s, z) => (along === 'a' ? [u, s, z] : [s, u, z]);
    return K.add(box, c => {
      const n = outline.length,
        quads = [];
      let area = 0;
      for (let i = 0; i < n; i++) {
        const p = outline[i],
          q = outline[(i + 1) % n];
        area += p[0] * q[1] - q[0] * p[1];
      }
      const s = Math.sign(area);
      for (let i = 0; i < n; i++) {
        const p = outline[i],
          q = outline[(i + 1) % n],
          m = N((q[1] - p[1]) * s, 0, (p[0] - q[0]) * s);
        if (!inView(K, ...m) || (p[1] <= 0 && q[1] <= 0)) continue;
        const P = [at(p[0], s0, p[1]), at(q[0], s0, q[1]), at(q[0], s1, q[1]), at(p[0], s1, p[1])],
          flat = Math.abs(q[1] - p[1]) < Math.abs(q[0] - p[0]);
        quads.push({ P, y: Math.min(...P.map(v => v[1])), col: flat && art.snowy ? SNOW : T(col, light(K, ...m) + (flat ? 0.12 : 0)) });
      }
      quads.sort((i, j) => i.y - j.y);
      for (const q of quads) face(c, q.P, q.col);
      // the side that faces us
      const near = towards(K, ...N(0, 1, 0)) > 0 ? s1 : s0,
        path = () => {
          c.beginPath();
          outline.forEach((p, i) => (i ? c.lineTo(...at(p[0], near, p[1])) : c.moveTo(...at(p[0], near, p[1]))));
          c.closePath();
        },
        k = light(K, ...N(0, near === s1 ? 1 : -1, 0));
      path();
      c.fillStyle = c.strokeStyle = T(col, k);
      c.lineWidth = 0.6;
      c.fill();
      c.stroke();
      if (c.glow) return;
      c.save();
      path();
      c.clip();
      const r = GT.rng(seed);
      for (let z = 0, j = 0; z < Math.max(...zs); z += 0.15, j++)
        for (let u = Math.min(...as) - (j % 2) * 0.13; u < Math.max(...as); u += 0.26) {
          const v = r();
          if (v < 0.42)
            face(c, [at(u + 0.015, near, z + 0.015), at(u + 0.015, near, z + 0.135), at(u + 0.245, near, z + 0.135), at(u + 0.245, near, z + 0.015)], T(col, k + (v < 0.2 ? 0.14 : -0.13)));
          line(c, [...at(u, near, z), ...at(u + 0.26, near, z)], 0.7, css(tone(col, -0.42), 0.45));
          line(c, [...at(u, near, z), ...at(u, near, z + 0.15)], 0.7, css(tone(col, -0.42), 0.45));
        }
      c.restore();
    });
  }
  // Ivy: little leaves in a patch. put(u, v) gives the place on the wall, for u and v from 0 to 1.
  const ivy = (c, seed, n, put) => {
    if (c.glow) return;
    const r = GT.rng(seed),
      cold = art.season === 3,
      cols = art.season === 2 ? ['#b5532f', '#8f7a35', '#c9743a'] : ['#3f8a45', '#4fa04e', '#357a3f'];
    for (let i = 0; i < n; i++) {
      const v = r() ** 1.25,
        u = 0.5 + (r() - 0.5) * (1 - v * 0.62) + Math.sin(v * 7) * 0.06,
        p = put(u, v);
      if (!p) continue;
      const k = r.pick(cols);
      oval(c, p[0] + 0.5, p[1] + 0.7, 2.5, 2, T(k, -0.42));
      oval(c, p[0], p[1], 2.1, 1.7, cold && i % 4 === 0 ? '#e9f2fa' : T(k, r.range(-0.12, 0.22)));
    }
  };

  /* ---------- the lighthouse ---------- */
  const TOWER = { a: 1.3, b: 0.78, deck: 4.3, lamp: 4.86 };
  B.light = () => {
    const red = '#e8503f',
      { a, b, deck } = TOWER,
      rock = '#a9a294';
    return {
      tallest: [5.9],
      casts: [
        { box: [a - 0.42, b - 0.42, a + 0.42, b + 0.42], H: 175 },
        { box: [0.12, 0.72, 0.8, 1.72], H: 34 },
      ],
      ground: G => {
        G.blob(1.02, 1.02, 0.98, '#d8ccb0', 0.7);
        G.dots(0.2, 0.2, 1.6, 1.6, 40, '#bfb196', 1.5);
        G.line([1.3, 1.3, 1.36, 1.98], 0.34, '#efe4cb');
      },
      parts: [
        {
          box: [0.05, 0.1, 1.95, 1.95],
          tall: 6.1,
          pad: 4,
          draw: K => {
            stones(
              K,
              [
                [1.86, 1.25, 0.15],
                [1.72, 1.42, 0.1],
                [1.8, 0.3, 0.17],
                [0.78, 0.2, 0.13],
                [0.55, 0.32, 0.17],
                [0.2, 1.88, 0.09],
              ],
              rock,
            );
            roundWall(K, a, b, 0.62, 0.58, 0, 0.2, rock, {
              paint: (c, P) => {
                for (let i = 0; i < 16; i++) P.patch(i * 0.393, i * 0.393 + 0.03, 0, 0.2, T(rock, -0.35));
              },
            });
            roundWall(K, a, b, 0.5, 0.32, 0.2, deck - 0.16, WHITE, {
              top: null,
              paint: (c, P) => {
                P.patch(0, TAU, 0.2, 1.02, red);
                P.patch(0, TAU, 1.78, 2.54, red);
                P.patch(0, TAU, 3.24, 3.86, red);
                P.patch(0, TAU, 0.2, 0.3, 'rgba(26,20,72,.2)');
                if (!c.glow) P.patch(HALF - 0.42, HALF + 0.42, 0.2, 1.1, '#d8ccb8', 0.24);
                P.patch(HALF - 0.31, HALF + 0.31, 0.2, 1, '#0f7c78', 0.18);
                P.patch(HALF - 0.03, HALF + 0.03, 0.2, 1, '#0a5a58');
                if (P.seen(HALF + 0.05, HALF + 0.12)) oval(c, ...P.on(HALF + 0.09, 0.55), 1.2, 1.2, '#ffd23f');
                [1.24, 1.98, 2.7, 3.4].forEach((z, i) => P.pane(HALF - i * 1.15 - (i ? 0.25 : 0), z, 0.17, 0.3));
                P.pane(HALF + 2.6, 1.98, 0.17, 0.3);
                P.pane(HALF + 3.6, 1.2, 0.17, 0.3);
              },
            });
            K.box([a - 0.2, b + 0.44, 0], [a + 0.2, b + 0.72, 0.1], '#d8ccb8');
            // the gallery, the lamp room and its roof
            K.add([a - 0.56, b - 0.56, deck - 0.16, a + 0.56, b + 0.56, 6], c => {
              const dark = '#39434f',
                ring = (r, z, near) => {
                  const f = eye(K) + (near ? 0 : Math.PI),
                    p = [];
                  for (let i = 0; i <= 18; i++) {
                    const g = f - HALF + (i / 18) * Math.PI;
                    p.push(...K.at(a + Math.cos(g) * r, b + Math.sin(g) * r, z));
                  }
                  line(c, p, 1.3, WHITE);
                },
                rail = near => {
                  for (let i = 0; i < 18; i++) {
                    const g = (i / 18) * TAU,
                      u = Math.cos(g) * 0.49,
                      v = Math.sin(g) * 0.49;
                    if (towards(K, u, v) > 0 === near) line(c, [...K.at(a + u, b + v, deck + 0.06), ...K.at(a + u, b + v, deck + 0.3)], 1, WHITE);
                  }
                  ring(0.49, deck + 0.3, near);
                  ring(0.49, deck + 0.18, near);
                };
              cone(c, K, a, b, 0.33, 0.52, deck - 0.16, deck, WHITE, { top: null });
              cone(c, K, a, b, 0.54, 0.54, deck, deck + 0.07, dark, { top: art.snowy ? SNOW : '#5a6673' });
              rail(false);
              cone(c, K, a, b, 0.25, 0.25, deck + 0.07, deck + 0.24, red);
              // glass, with the lamp inside
              cone(c, K, a, b, 0.24, 0.24, deck + 0.24, deck + 0.78, '#bfe6f2', {
                paint: (g, P) => {
                  shine(g, () => P.patch(0, TAU, deck + 0.24, deck + 0.78, g.glow ? '#fff3c0' : '#a9dcee'));
                  const [x, y] = K.at(a, b, deck + 0.5);
                  if (!g.glow) {
                    oval(g, x, y, 5.4, 8, '#ffe58a');
                    oval(g, x - 1, y - 1.4, 3, 4.6, '#fffbe0');
                  }
                  for (let i = 0; i < 10; i++) P.patch((i / 10) * TAU, (i / 10) * TAU + 0.07, deck + 0.24, deck + 0.78, dark);
                  P.patch(0, TAU, deck + 0.49, deck + 0.52, dark);
                },
              });
              cone(c, K, a, b, 0.34, 0.34, deck + 0.76, deck + 0.82, dark);
              turned(c, K, a, b, deck + 0.82, smoothly([[0.33, 0], [0.29, 0.12], [0.2, 0.26], [0.09, 0.36], [0.04, 0.42]], 4), () => (art.snowy ? '#eaf2fb' : red), 40);
              const [x, y] = K.at(a, b, deck + 1.24);
              oval(c, x, y - 1, 3, 3, '#c99a2e');
              oval(c, x - 0.6, y - 1.6, 2, 2, '#ffd23f');
              line(c, [x, y - 3, x, y - 15], 1.3, dark);
              line(c, [x - 6, y - 10, x + 6, y - 10], 1.2, dark);
              poly(c, [x + 9, y - 10, x + 4.6, y - 12.4, x + 4.6, y - 7.6], dark);
              rail(true);
            });
            // the keeper's cottage
            const wall = WHITE;
            K.box([0.14, 0.72, 0], [0.78, 1.68, 0.64], wall, {
              front: (c, L, H) => {
                rect(c, 0, 0, L, 3, '#8fa3ad');
                door(c, L / 2 - 5.4, 10.8, 20, red, { frame: '#8fa3ad' });
                rect(c, 0, -H + 3, L, 3, 'rgba(26,20,72,.18)');
              },
              side: (c, L, H) => {
                rect(c, 0, 0, L, 3, '#8fa3ad');
                win(c, L * 0.14, -8, 8, 10, { frame: '#8fa3ad' });
                win(c, L * 0.62, -8, 8, 10, { frame: '#8fa3ad' });
                rect(c, 0, -H + 3, L, 3, 'rgba(26,20,72,.18)');
              },
              back: (c, L, H) => {
                rect(c, 0, 0, L, 3, '#8fa3ad');
                win(c, L / 2 - 4, -8, 8, 10, { frame: '#8fa3ad' });
                rect(c, 0, -H + 3, L, 3, 'rgba(26,20,72,.18)');
              },
            });
            K.gable(0.14, 0.72, 0.78, 1.68, 0.64, 0.4, 'b', 0.08, '#5f7f95', { wall });
            K.box([0.38, 0.86, 0.86], [0.54, 1.02, 1.28], '#c9694f', { all: bricks('#c9694f', 0.3), top: '#5a4038' });
            // a lifebelt on the plinth and a barrel by the wall
            K.thing(1.02, 1.62, 0, 0.1, 0.4, (c, x, y) => {
              if (c.glow) return;
              line(c, [x, y, x, y - 15], 2.2, '#8a5a3a');
              c.lineWidth = 3.2;
              for (let i = 0; i < 8; i++) {
                c.strokeStyle = i % 2 ? '#e8503f' : '#ffffff';
                c.beginPath();
                c.ellipse(x, y - 15, 5.4, 6, 0, (i / 8) * TAU, ((i + 1) / 8) * TAU);
                c.stroke();
              }
            });
          },
          live: smoke(0.46, 0.94, 1.32),
          night: beam,
        },
      ],
    };
  };
  // The light of the lamp: two arms that sweep round, and a flash as one of them comes past us.
  function beam(c, K, t, env) {
    const [x, y] = K.at(TOWER.a, TOWER.b, TOWER.lamp),
      turn = env.still ? 0.62 : t * 0.62,
      far = 430,
      wide = 0.085;
    c.globalCompositeOperation = 'lighter';
    for (const g of [turn, turn + Math.PI]) {
      const dx = Math.cos(g) * far,
        dy = Math.sin(g) * far * 0.5,
        L = Math.hypot(dx, dy),
        nx = -dy / L,
        ny = dx / L,
        w = far * wide * Math.hypot(nx * -Math.sin(g) + ny * Math.cos(g) * 0.5, ny * 0.885);
      const s = c.createRadialGradient(x, y, 4, x, y, L);
      s.addColorStop(0, `rgba(255,232,170,${(0.24 * env.dark).toFixed(3)})`);
      s.addColorStop(0.25, `rgba(255,222,150,${(0.12 * env.dark).toFixed(3)})`);
      s.addColorStop(1, 'rgba(255,214,140,0)');
      for (const k of [1, 0.84, 0.66, 0.47, 0.26]) {
        c.fillStyle = s;
        c.beginPath();
        c.moveTo(x + nx * 5, y + ny * 5);
        c.lineTo(x + dx + nx * w * k, y + dy + ny * w * k);
        c.lineTo(x + dx - nx * w * k, y + dy - ny * w * k);
        c.lineTo(x - nx * 5, y - ny * 5);
        c.closePath();
        c.fill();
      }
    }
    // brighter when it looks our way
    const us = Math.abs(Math.sin(turn)) ** 14,
      R = 34 + us * 46,
      h = c.createRadialGradient(x, y, 1, x, y, R);
    h.addColorStop(0, `rgba(255,250,220,${((0.75 + us * 0.25) * env.dark).toFixed(3)})`);
    h.addColorStop(0.3, `rgba(255,236,170,${(0.38 * env.dark).toFixed(3)})`);
    h.addColorStop(1, 'rgba(255,226,150,0)');
    c.fillStyle = h;
    c.fillRect(x - R, y - R, R * 2, R * 2);
    c.globalCompositeOperation = 'source-over';
  }

  /* ---------- the windmill ---------- */
  const HUB = { a: 1, b: 1.62, z: 3.18, r: 1.62 };
  // The eight sides of a wall that narrows as it rises. paint(c, length, height, i) draws on side i: 0 is the front, 2 the left, 4 the back, 6 the right.
  const EIGHTH = Math.PI / 4;
  function eight(c, K, a, b, r0, r1, c0, c1, col, paint) {
    const at = (g, r, z) => [a + Math.cos(g) * r, b + Math.sin(g) * r, z],
      minus = (p, q) => p.map((v, i) => v - q[i]);
    for (let i = 0; i < 8; i++) {
      const g = HALF + i * EIGHTH,
        q = [at(g + EIGHTH / 2, r0, c0), at(g + EIGHTH / 2, r1, c1), at(g - EIGHTH / 2, r1, c1), at(g - EIGHTH / 2, r0, c0)],
        up = minus(q[1].map((v, k) => (v + q[2][k]) / 2), q[0].map((v, k) => (v + q[3][k]) / 2));
      K.face(c, q[0], minus(q[3], q[0]), up, col, paint && ((g2, L, H) => paint(g2, L, H, i)), q);
    }
  }
  const ringOf = (K, a, b, r, z) => {
    const p = [];
    for (let i = 0; i < 8; i++) p.push(...K.at(a + Math.cos(HALF + (i + 0.5) * EIGHTH) * r, b + Math.sin(HALF + (i + 0.5) * EIGHTH) * r, z));
    return p;
  };
  B.mill = () => {
    const brick = '#c46a4c',
      wood = '#fff3dc',
      cap = '#2f8f86';
    const tower = K => {
      const a = 1,
        b = 1;
      K.add([0.28, 0.28, 0, 1.72, 1.72, 1.02], c => {
        eight(c, K, a, b, 0.76, 0.7, 0, 1.02, brick, (g, L, H, i) => {
          bricks(brick, 0.26)(g, L, H);
          rect(g, 0, 0, L, 3.4, T(brick, -0.3));
          if (i === 0) door(g, L / 2 - 7, 14, 26, '#2f8f86', { arch: 1, two: 1 });
          else if (i % 2 === 0) win(g, L / 2 - 4.6, -12, 9.2, 13, { arch: 1 });
          rect(g, 0, -H + 4, L, 4, 'rgba(26,20,72,.24)');
        });
        poly(c, ringOf(K, a, b, 0.7, 1.02), T(brick, 0.1));
      });
      // the walkway, with its rail behind and in front of the wooden tower
      K.add([0.12, 0.12, 1.02, 1.88, 1.88, 3.1], c => {
        const R = 0.94,
          z = 1.06,
          post = i => [a + Math.cos(HALF + (i + 0.5) * EIGHTH) * R, b + Math.sin(HALF + (i + 0.5) * EIGHTH) * R],
          rail = near => {
            for (let i = 0; i < 8; i++) {
              const p = post(i),
                q = post(i + 1);
              if (towards(K, p[0] + q[0] - 2 * a, p[1] + q[1] - 2 * b) > 0 !== near) continue;
              for (const h of [0.14, 0.26]) line(c, [...K.at(...p, z + h), ...K.at(...q, z + h)], 1.4, h > 0.2 ? '#fff8ea' : '#e2d3b4');
              for (const t of [0, 0.5, 1]) {
                const u = GT.lerp(p[0], q[0], t),
                  v = GT.lerp(p[1], q[1], t);
                line(c, [...K.at(u, v, z), ...K.at(u, v, z + 0.28)], 1.6, '#fff8ea');
              }
            }
          };
        for (let i = 0; i < 8; i++) {
          const g = HALF + (i + 0.5) * EIGHTH;
          if (towards(K, Math.cos(g), Math.sin(g)) > -0.2) line(c, [...K.at(a + Math.cos(g) * 0.72, b + Math.sin(g) * 0.72, 0.8), ...K.at(a + Math.cos(g) * 0.9, b + Math.sin(g) * 0.9, 1)], 2, '#7a5236');
        }
        eight(c, K, a, b, R + 0.02, R + 0.02, z - 0.08, z, '#a9764a');
        poly(c, ringOf(K, a, b, R + 0.02, z), art.snowy ? SNOW : '#d9a870');
        if (!art.snowy && !c.glow)
          for (let i = 0; i < 8; i++) {
            const g = HALF + (i + 0.5) * EIGHTH;
            line(c, [...K.at(a, b, z), ...K.at(a + Math.cos(g) * R, b + Math.sin(g) * R, z)], 0.8, 'rgba(110,70,40,.5)');
          }
        rail(false);
        eight(c, K, a, b, 0.6, 0.36, z, 2.92, wood, (g, L, H, i) => {
          boards(wood, 4.6)(g, L, H);
          if (i === 0) door(g, L / 2 - 4.4, 8.8, 20, cap);
          if (i % 2 === 0) win(g, L / 2 - 3.6, -H * 0.55, 7.2, 9, { frame: '#d8c49c', sill: 0 });
          if (i === 2 || i === 6 || i === 4) win(g, L / 2 - 3.6, -H * 0.2, 7.2, 9, { frame: '#d8c49c', sill: 0 });
          rect(g, 0, -H + 5, L, 5, 'rgba(26,20,72,.2)');
        });
        rail(true);
      });
      // the cap, which would turn to face the wind if it had not rusted
      K.add([0.52, 0.5, 2.9, 1.48, 1.62, 3.9], c => {
        cone(c, K, a, b, 0.42, 0.44, 2.9, 3, '#fff3dc');
        const top = smoothly([[0.46, 0], [0.45, 0.16], [0.36, 0.42], [0.18, 0.6], [0.05, 0.66], [0.03, 0.74]], 5);
        turned(c, K, a, b, 3, top, (g, z) => (art.snowy && z > 0.2 ? '#f1f7ff' : Math.floor((g / TAU) * 16 + 64.5) % 2 ? cap : tone(cap, 0.12)), 48);
        const [x, y] = K.at(a, b, 3.76);
        oval(c, x, y, 2.6, 2.6, '#ffd23f');
        if (towards(K, 0, 1) > 0) {
          const p = K.at(a, b + 0.36, HUB.z),
            q = K.at(a, HUB.b - 0.06, HUB.z);
          line(c, [...p, ...q], 7, '#5a3f2c');
          line(c, [p[0] - 1, p[1] - 1, q[0] - 1, q[1] - 1], 4, '#8a6444');
        }
      });
      stones(
        K,
        [
          [1.72, 1.7, 0.09],
          [0.26, 0.3, 0.11],
        ],
        '#a9a294',
      );
      // sacks by the door
      for (const [u, v, k] of [
        [0.42, 1.66, 1],
        [0.56, 1.78, 0.9],
      ])
        K.thing(u, v, 0, 0.09, 0.3, (c, x, y) => {
          if (c.glow) return;
          oval(c, x, y - 5 * k, 5.4 * k, 6.4 * k, T('#e2cfa0', -0.3));
          oval(c, x - 0.6, y - 5.6 * k, 4.6 * k, 5.6 * k, '#e2cfa0');
          oval(c, x - 0.4, y - 11.4 * k, 2 * k, 1.6 * k, '#cdb682');
        });
    };
    return {
      tallest: [5],
      casts: [{ box: [0.45, 0.45, 1.55, 1.55], H: 118 }],
      ground: G => {
        G.blob(1, 1, 0.99, '#cdbf9c', 0.5);
        G.dots(0.15, 0.15, 1.7, 1.7, 36, '#b5a67f', 1.5);
        G.line([1, 1.5, 1, 1.98], 0.3, '#e9dcb8');
      },
      parts: [
        { box: [0.05, 0.05, 1.95, 1.6], tall: 4, pad: 4, draw: tower },
        { box: [-0.5, HUB.b, 2.5, HUB.b + 0.06], tall: 4.8, live: sails },
        { box: [0.8, 0.3, 1.2, 0.36], tall: 3.8, live: fantail },
      ],
    };
  };
  // A flat wheel that stands across the building, as a pen whose x runs to the right as seen from outside.
  function upright(c, K, a, b, z, draw) {
    const [x, y] = K.at(a, b, z),
      p = K.at(a + 1, b, z);
    c.save();
    c.transform((p[0] - x) / U, (p[1] - y) / U, 0, 1, x, y);
    draw();
    c.restore();
  }
  function sails(c, K, t, env) {
    const front = towards(K, 0, 1) > 0,
      R = HUB.r * U,
      a = env.still ? 0.42 : t * (0.35 + env.blow * 1.25);
    upright(c, K, HUB.a, HUB.b, HUB.z, () => {
      for (let i = 0; i < 4; i++) {
        c.save();
        c.rotate(a + i * HALF);
        // the stock, the lattice, and the cloth on one side of it
        const w = 13.5,
          y0 = -R,
          y1 = -R * 0.24;
        c.fillStyle = 'rgba(34,28,48,.55)';
        c.fillRect(-2.4, y0 - 0.8, w + 3.8, y1 - y0 + 1.6);
        c.fillStyle = front ? '#fffaf0' : '#e3d8c4';
        c.fillRect(1, y0 + 0.4, w - 1, y1 - y0 - 0.8);
        c.fillStyle = front ? 'rgba(120,150,190,.22)' : 'rgba(60,70,120,.25)';
        c.fillRect(w * 0.62, y0 + 0.4, w * 0.38, y1 - y0 - 0.8);
        c.strokeStyle = '#a5623c';
        c.lineWidth = 1.1;
        c.beginPath();
        for (let k = 0; k <= 8; k++) {
          const y = y0 + ((y1 - y0) * k) / 8;
          c.moveTo(-1, y);
          c.lineTo(w, y);
        }
        for (const x of [w * 0.5, w]) {
          c.moveTo(x, y0);
          c.lineTo(x, y1);
        }
        c.stroke();
        c.fillStyle = '#7a4a2e';
        c.fillRect(-1.7, y0 - 1, 3.4, R + 1);
        c.fillStyle = '#a5683f';
        c.fillRect(-1.7, y0 - 1, 1.5, R + 1);
        c.restore();
      }
      oval(c, 0, 0, 5.4, 5.4, '#6b3f28');
      oval(c, -0.6, -0.6, 4.2, 4.2, '#c99a2e');
      oval(c, -1.4, -1.4, 1.8, 1.8, '#ffe28a');
    });
  }
  // The small wheel at the back that is there to turn the cap.
  function fantail(c, K, t, env) {
    const front = towards(K, 0, -1) > 0,
      p = K.at(1, 0.62, 3.2),
      q = K.at(1, 0.34, 3.34);
    line(c, [...p, ...q], 2.4, '#8a6444');
    upright(c, K, 1, 0.33, 3.34, () => {
      c.rotate(env.still ? 0.2 : t * (1.2 + env.blow * 3.5));
      for (let i = 0; i < 6; i++) {
        c.rotate(TAU / 6);
        poly(c, [-0.8, 0, 0.8, 0, 3.4, -13, -2, -13], 'rgba(34,28,48,.5)');
        poly(c, [-0.4, -1, 0.5, -1, 2.8, -12.4, -1.5, -12.4], i % 2 ? '#e8503f' : front ? '#fffaf0' : '#e3d8c4');
      }
      oval(c, 0, 0, 2, 2, '#6b3f28');
    });
  }

  /* ---------- the ancient oak ---------- */
  // Where the crown sits above the foot of the trunk, in dots at zoom 1.
  const CROWN = { x: 0, y: -98, rx: 74, ry: 48 };
  B.oak = () => ({
    tallest: [3.75],
    casts: [{ at: [1, 1], R: 74, H: 104 }],
    ground: G => {
      G.blob(1, 1, 0.9, '#7f9a48', 0.9);
      G.blob(1, 1, 0.5, '#8d7a4c', 0.9);
      G.dots(0.3, 0.3, 1.4, 1.4, 46, '#a88f56', 1.6);
      for (const [a, b, k] of [
        [0.35, 1.3, '#ffffff'],
        [0.5, 1.6, '#ffe27a'],
        [1.62, 0.7, '#ffffff'],
        [1.5, 1.55, '#c9a4f0'],
        [0.45, 0.55, '#c9a4f0'],
      ])
        for (let i = 0; i < 5; i++) G.oval(a + Math.cos(i * 1.7) * 0.09, b + Math.sin(i * 1.7) * 0.09, 0.028, k);
    },
    parts: [{ box: [0.35, 0.35, 1.65, 1.65], tall: 3.7, pad: 50, season: true, draw: K => K.thing(1, 1, 0, 0.6, 3.6, (c, x, y) => oak(c, K, x, y)), live: swing }],
  });
  const MIRROR = [1, -1, -1, 1];
  function oak(c, K, x, y) {
    const desert = biome() === 'desert',
      s = K.icon ? 1 : art.season || 0,
      bare = s === 3 && !desert,
      m = MIRROR[K.e],
      r = GT.rng(61 + K.e * 7),
      { leaves, crown, boughs, LEAF } = art.leafy,
      bark = '#86603f';
    c.save();
    c.translate(x, y);
    c.scale(m, 1);
    const lightLeft = m > 0;
    // roots that hold on to half the county
    for (const [dx, dy, w] of [
      [-46, 3, 9],
      [-30, 11, 9],
      [-6, 15, 9],
      [22, 12, 9],
      [44, 2, 8],
      [30, -6, 7],
      [-34, -6, 7],
    ]) {
      const col = T(bark, dx * m < 0 ? 0.02 : -0.24);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-16 + dx * 0.1, -16);
      c.quadraticCurveTo(dx * 0.5 - 6, dy - 7, dx, dy);
      c.quadraticCurveTo(dx * 0.45 + w * 0.6, dy + 1, 12 + dx * 0.12, -4);
      c.closePath();
      c.fill();
    }
    // the trunk, leaning like somebody at a bar
    const trunk = k => {
      c.beginPath();
      c.moveTo(-26, 2);
      c.quadraticCurveTo(-17, -14, -19, -34);
      c.quadraticCurveTo(-21, -48, -30, -64);
      c.lineTo(26, -68);
      c.quadraticCurveTo(15, -46, 17, -30);
      c.quadraticCurveTo(18, -12, 28, 3);
      c.quadraticCurveTo(0, 11, -26, 2);
      c.closePath();
      if (k) {
        c.fillStyle = k;
        c.fill();
      }
    };
    const limb = (p, w0, w1, col) => {
      for (let i = 0; i + 1 < p.length / 2; i++) {
        const t = i / (p.length / 2 - 1);
        line(c, p.slice(i * 2, i * 2 + 4), GT.lerp(w0, w1, t), col);
      }
    };
    const LIMBS = [
      [-22, -52, -46, -66, -66, -70, -80, -82],
      [-16, -56, -34, -84, -44, -108, -50, -126],
      [0, -58, -4, -92, 4, -118, 0, -140],
      [14, -56, 30, -82, 42, -104, 52, -122],
      [18, -50, 44, -62, 64, -64, 82, -76],
    ];
    if (bare) {
      const under = T(bark, -0.2),
        over = T(bark, 0.1);
      LIMBS.forEach((p, i) => {
        limb(p, 15, 6, under);
        limb(p.map((v, k) => (k % 2 ? v - 1.6 : v - 1.6 * m)), 9, 3, over);
        for (const k of [2, 4, 6]) {
          const a = Math.atan2(p[k + 1] - p[k - 1], p[k] - p[k - 2]);
          for (const d of [-0.75, 0.7]) boughs(c, r, p[k], p[k + 1], 17 - k, a + d + r.range(-0.2, 0.2), 4.4 - k * 0.3, bark, 2);
          if (k === 6) boughs(c, r, p[k], p[k + 1], 16, a, 4.4, bark, 2);
        }
        if (art.snowy) limb(p.map((v, k) => (k % 2 ? v - 6 + i * 0 : v)), 4, 1.6, SNOW);
      });
    } else for (const p of LIMBS) limb(p, 14, 5, T(bark, -0.3));
    trunk(T(bark, -0.04));
    c.save();
    trunk();
    c.clip();
    // light on the left and shade on the right, whichever way round it is drawn
    poly(c, lightLeft ? [4, 14, 0, -30, 6, -80, 60, -80, 60, 14] : [-4, 14, -2, -30, -8, -80, -60, -80, -60, 14], T(bark, -0.26));
    poly(c, lightLeft ? [-40, 14, -40, -80, -22, -80, -13, -30, -18, 14] : [40, 14, 40, -80, 20, -80, 11, -30, 18, 14], T(bark, 0.16));
    for (let i = 0; i < 15; i++) {
      const u = r.range(-22, 22),
        v = r.range(-58, -6);
      c.strokeStyle = css(tone(bark, i % 3 ? -0.45 : 0.36), 0.6);
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(u, v);
      c.quadraticCurveTo(u + r.range(-3, 3), v + 7, u + r.range(-2, 2), v + r.range(10, 16));
      c.stroke();
    }
    c.restore();
    // a hollow, with somebody at home
    oval(c, -1, -34, 9, 12.5, T(bark, 0.2));
    oval(c, 0, -33.4, 7.4, 10.6, '#2f2130');
    owl(c, 0, -28, m);
    // a crutch under the lowest limb
    line(c, [59, -4, 58, -62], 4.6, T('#a9764a', -0.3));
    line(c, [58.4, -4, 57.4, -62], 2.8, '#b98452');
    line(c, [51, -66, 58, -58, 65, -67], 3.6, '#a9764a');
    if (!bare) {
      const { rx, ry } = CROWN,
        cx = CROWN.x,
        cy = CROWN.y,
        cols = LEAF[OBJ.OAK][Math.min(2, s)],
        col = cols[0],
        puffs = [];
      for (let i = 0; i < 17; i++) {
        const g = (i / 17) * TAU + r() * 0.2,
          d = i % 2 ? 0.8 : 0.62;
        puffs.push([cx + Math.cos(g) * rx * d, cy + Math.sin(g) * ry * d, r.range(18, 24), s === 2 ? r.pick(cols) : r.pick(cols)]);
      }
      for (let i = 0; i < 9; i++) {
        const g = (i / 9) * TAU + 0.3;
        puffs.push([cx + Math.cos(g) * rx * 0.36, cy + Math.sin(g) * ry * 0.4 - 4, r.range(20, 26), r.pick(cols)]);
      }
      for (const [u, v, w] of [
        [-80, -86, 21],
        [-68, -76, 18],
        [82, -82, 21],
        [69, -74, 17],
        [-84, -102, 15],
        [86, -98, 14],
      ])
        puffs.push([u, v, w, r.pick(cols)]);
      // Leave the front of the trunk open, so that its limbs can be seen going up into the leaves.
      const L = puffs.filter(p => !(Math.abs(p[0]) < 24 && p[1] > cy + 22)).sort((p, q) => p[1] - q[1]);
      c.save();
      c.scale(m, 1); // the light always comes from the upper left
      crown(
        c,
        L.map(p => [p[0] * m, p[1], p[2], p[3]]),
        col,
        rx,
        cx,
        cy,
      );
      leaves(c, r, 74, cx, cy, rx, ry, col);
      if (s === 2) for (let i = 0; i < 9; i++) oval(c, r.range(-60, 60), r.range(-4, 12), 2.2, 1.3, r.pick(['#d9622b', '#efb02f', '#c94f2e']), r() * 3);
      if (s === 3 || art.snowy)
        for (const p of L.filter(q => q[1] < cy - 6)) oval(c, p[0] * m - 3, p[1] - p[2] * 0.62, p[2] * 0.62, p[2] * 0.26, 'rgba(255,255,255,.92)');
      // balls that never came down
      for (const [u, v] of [
        [-38, -84],
        [21, -112],
        [48, -80],
        [-9, -72],
      ]) {
        oval(c, u + 0.7, v + 0.9, 2.9, 2.9, 'rgba(20,50,20,.45)');
        oval(c, u, v, 2.5, 2.5, '#dfe6ea');
        oval(c, u - 0.5, v - 0.5, 1.8, 1.8, '#ffffff');
      }
      c.restore();
    }
    // its name, on a small plate
    c.save();
    c.translate(-36, 13);
    c.scale(m, 1);
    line(c, [-4, 0, -4, -8], 1.6, '#5a4632');
    line(c, [4, 0, 4, -8], 1.6, '#5a4632');
    round(c, -8.4, -16.4, 16.8, 10, 1.6);
    c.fillStyle = '#5a4632';
    c.fill();
    round(c, -7.4, -15.4, 14.8, 8, 1);
    c.fillStyle = '#f3e3b4';
    c.fill();
    rect(c, -5, -12.6, 10, 0.9, '#8a6a3a');
    rect(c, -4, -10.2, 8, 0.9, '#8a6a3a');
    c.restore();
    c.restore();
  }
  function owl(c, x, y, m) {
    oval(c, x, y + 1, 5, 6.4, '#a5764a');
    oval(c, x, y + 3, 3.4, 4, '#dcb98a');
    poly(c, [x - 4.6, y - 3, x - 4.8, y - 8, x - 1.2, y - 4.6], '#a5764a');
    poly(c, [x + 4.6, y - 3, x + 4.8, y - 8, x + 1.2, y - 4.6], '#a5764a');
    for (const s of [-1, 1]) {
      const eyeball = () => oval(c, x + s * 2.2, y - 1.8, 2.1, 2.1, '#ffd84d');
      shine(c, eyeball);
      oval(c, x + s * 2.2 + 0.3 * m, y - 1.7, 0.95, 1.1, '#1f1a28');
    }
    poly(c, [x - 0.9, y, x + 0.9, y, x, y + 2], '#e8902e');
  }
  // A swing under the lowest limb.
  function swing(c, K, t, env) {
    const m = MIRROR[K.e],
      [x, y] = K.at(1, 1, 0),
      top = [x + 40 * m, y - 60],
      g = env.still ? 0 : Math.sin(t * 1.5) * (0.08 + env.blow * 0.22),
      L = 45,
      at = d => [top[0] + d + Math.sin(g) * L, top[1] + Math.cos(g) * L],
      p = at(-5),
      q = at(5);
    line(c, [top[0] - 4, top[1], ...p], 0.9, '#e9dcb8');
    line(c, [top[0] + 4, top[1], ...q], 0.9, '#e9dcb8');
    line(c, [p[0] - 1.6, p[1] + 1, q[0] + 1.6, q[1] + 1], 3.4, '#8a5a3a');
    line(c, [p[0] - 1.6, p[1], q[0] + 1.6, q[1]], 2.4, '#e8503f');
  }
  /* ---------- the telephone box ---------- */
  B.phone = () => ({
    tallest: [1.75],
    casts: [{ box: [0.25, 0.25, 0.75, 0.75], H: 60 }],
    ground: G => {
      G.oval(0.5, 0.5, 0.5, '#6f9a45');
      G.dots(0.15, 0.15, 0.7, 0.7, 14, '#8dbb58', 1.5);
    },
    parts: [
      {
        box: [0.1, 0.1, 0.9, 0.9],
        tall: 2,
        draw: K => {
          const red = '#e0352b',
            side = (c, L, H) => {
              rect(c, 0, 0, L, 5, T(red, -0.35));
              rect(c, 2.4, -7, L - 4.8, H - 19, T(red, -0.42));
              // glass: a wide pane between two narrow ones, eight high
              const n = 7,
                y0 = -8,
                h = (H - 22) / n,
                cols = [
                  [3.2, 3],
                  [7, L - 14],
                  [L - 6.2, 3],
                ];
              for (const [x, w] of cols)
                for (let i = 0; i < n; i++) {
                  const y = y0 - i * h;
                  // a slanting shine goes over all the panes together
                  const bright = Math.abs(x / L + (i / n) * 0.8 - 0.8) < 0.24;
                  shine(c, () => rect(c, x, y, w, h - 1, c.glow ? '#ffe9a8' : bright ? '#dff5fb' : '#a9dcee'));
                }
              // the telephone itself, on the inside
              if (!c.glow) {
                rect(c, L / 2 - 2.6, -20, 5.2, 9, 'rgba(38,34,48,.75)');
                rect(c, L / 2 - 3.6, -29, 7.2, 2.2, 'rgba(38,34,48,.75)');
              }
              rect(c, 1.4, -H + 9.6, L - 2.8, 6, c.glow ? '#000' : '#fffaf0');
              if (c.glow) lit(c, () => rect(c, 1.4, -H + 9.6, L - 2.8, 6, '#fff3c0'));
              c.fillStyle = '#2a2430';
              c.font = '800 3.9px Grandstander, "Trebuchet MS", sans-serif';
              c.textAlign = 'center';
              c.textBaseline = 'middle';
              c.fillText('TELEPHONE', L / 2, -H + 6.9, L - 4);
              rect(c, 0, -H + 2.6, L, 2.6, T(red, 0.16));
            };
          K.box([0.17, 0.17, 0], [0.83, 0.83, 0.07], '#d8ccb8', { top: art.snowy ? SNOW : '#e6dcc8' });
          K.box([0.23, 0.23, 0.07], [0.77, 0.77, 1.48], red, { all: side });
          K.box([0.19, 0.19, 1.48], [0.81, 0.81, 1.55], tone(red, 0.06));
          // a low dome with a curved face on each side
          K.add([0.22, 0.22, 1.55, 0.78, 0.78, 1.85], c => {
            const lid = [];
            for (const [na, nb] of [
              [0, -1],
              [-1, 0],
              [1, 0],
              [0, 1],
            ]) {
              const P = [];
              for (let i = 0; i <= 10; i++) {
                const u = (i / 10 - 0.5) * 0.52,
                  z = 1.55 + 0.13 * Math.sin((i / 10) * Math.PI) ** 0.7;
                P.push(K.at(0.5 + na * 0.26 + nb * u, 0.5 + nb * 0.26 + na * u, z));
              }
              lid.push({ P, near: towards(K, na, nb), k: light(K, na, nb, 0) });
            }
            const [x, y] = K.at(0.5, 0.5, 1.6);
            for (const q of lid) if (q.near <= 0) face(c, q.P, T(red, -0.2));
            oval(c, x, y - 2, 13.4, 8.4, T(red, art.snowy ? 0 : -0.06));
            oval(c, x - 2, y - 4, 10.4, 5.4, art.snowy ? SNOW : T(red, 0.18));
            for (const q of lid)
              if (q.near > 0) {
                face(c, q.P, T(red, q.k));
                const m = q.P[5],
                  b = q.P[0],
                  e = q.P[10];
                oval(c, (m[0] + (b[0] + e[0]) / 2) / 2, (m[1] + (b[1] + e[1]) / 2) / 2, 1.5, 1.7, '#ffd23f');
                if (art.snowy) for (let i = 0; i < 10; i++) line(c, [...q.P[i], ...q.P[i + 1]], 2, SNOW);
              }
          });
          // a few flowers that nobody has the heart to move
          K.tube(0.84, 0.9, 0.055, 0.075, 0, 0.13, '#c96f45', { top: '#5a3a28' });
          K.thing(0.84, 0.9, 0.13, 0.07, 0.2, (c, x, y) => {
            if (c.glow) return;
            for (const [dx, dy, k] of [
              [-3, -2, '#ffd23f'],
              [2.6, -2.6, '#ff8fbb'],
              [0, -5, '#ffffff'],
            ]) {
              oval(c, x + dx, y + dy + 1.6, 2.5, 2.1, '#4c9f48');
              oval(c, x + dx, y + dy, 1.9, 1.8, k);
            }
          });
        },
        live: (c, K, t, env) => {
          // Now and then it rings.
          const q = t % 17;
          if (env.still || env.plain || q > 2.2 || (q > 0.8 && q < 1.3)) return;
          const [x, y] = K.at(0.5, 0.5, 1.75),
            k = Math.abs(Math.sin(t * 24));
          c.strokeStyle = '#ffd23f';
          c.lineWidth = 2;
          c.lineCap = 'round';
          for (const s of [-1, 1])
            for (const r of [18, 24]) {
              c.beginPath();
              c.arc(x, y + 6, r + k * 1.6, s < 0 ? Math.PI * 1.08 : -Math.PI * 0.34, s < 0 ? Math.PI * 1.34 : -Math.PI * 0.08);
              c.stroke();
            }
        },
      },
    ],
  });

  /* ---------- the rock arch ---------- */
  B.arch = () => {
    const cols = ['#c25c38', '#d9774a', '#cc6840', '#e39a68', '#c9623c', '#dd8152', '#b9542f', '#e8a878'],
      H = 0.17,
      top = 15,
      open = 9.6; // layers up to the crown of the opening
    return {
      tallest: [2.85],
      casts: [
        { box: [0.2, 0.55, 1, 1.45], H: 88 },
        { box: [2, 0.55, 2.8, 1.45], H: 88 },
        { box: [0.35, 0.65, 2.65, 1.35], z: 58, H: 90 },
      ],
      ground: G => {
        G.blob(0.72, 1, 0.7, '#dd8f56', 0.9);
        G.blob(2.28, 1, 0.7, '#dd8f56', 0.9);
        G.blob(1.5, 1.05, 0.72, '#e8a468', 0.8);
        G.dots(0.2, 0.3, 2.6, 1.4, 60, '#c26d40', 1.6);
      },
      parts: [
        {
          box: [0.08, 0.25, 2.92, 1.75],
          tall: 3,
          pad: 6,
          draw: K => {
            const r = GT.rng(23),
              wave = GT.rng(7),
              wob = Array.from({ length: 40 }, () => wave.range(-0.05, 0.05));
            // Each layer is a rough oblong from one end to the other, or two of them with the opening in between.
            const oblong = (a0, a1, b0, b1, k) => {
              const n = 13,
                out = [],
                ma = (a0 + a1) / 2,
                mb = (b0 + b1) / 2,
                e = 0.62;
              for (let i = 0; i < n; i++) {
                const g = ((i + 0.35 * Math.sin(i * 5 + k)) / n) * TAU,
                  u = Math.cos(g),
                  v = Math.sin(g);
                out.push([ma + Math.sign(u) * Math.abs(u) ** e * ((a1 - a0) / 2) * r.range(0.95, 1.04), mb + Math.sign(v) * Math.abs(v) ** e * ((b1 - b0) / 2) * r.range(0.92, 1.05)]);
              }
              return out;
            };
            for (let j = 0; j < top; j++) {
              const z = j * H,
                q = j / top,
                col = cols[(j * 3 + (j >> 2)) % cols.length],
                waist = 0.13 * Math.sin(q * Math.PI * 1.25),
                b0 = 0.36 + waist * 1.3 + wob[j],
                b1 = 1.64 - waist * 1.3 + wob[j + 20],
                l = 0.14 + waist * 1.1 + wob[j + 9],
                e = 2.86 - waist * 0.9 + wob[j + 3],
                opts = { lean: 0.03, cap: true, top: j === top - 1 ? tone(col, 0.1) : col };
              if (j < open) {
                const gap = 0.72 * Math.sqrt(1 - ((j + 0.4) / open) ** 2);
                slab(K, oblong(l, 1.42 - gap, b0, b1, j), z, z + H, col, opts);
                slab(K, oblong(1.6 + gap, e, b0, b1, j + 30), z, z + H, col, opts);
              } else {
                const s = Math.max(0, j - top + 4) * 0.1;
                slab(K, oblong(l + s * 1.5, e - s * 2.6, b0 + s * 0.5, b1 - s * 0.5, j), z, z + H, col, opts);
              }
            }
            stones(
              K,
              [
                [1.3, 1.55, 0.15],
                [1.68, 1.72, 0.1],
                [2.86, 1.62, 0.12],
                [0.16, 0.4, 0.13],
                [1.6, 0.42, 0.11],
              ],
              '#d9774a',
            );
            plant(K, 0.3, 1.72, 0, OBJ.CACTUS, 1, 0.92);
            plant(K, 2.7, 0.3, 0, OBJ.CACTUS, 4, 0.7);
            plant(K, 1.98, 1.82, 0, OBJ.SCRUB, 1, 0.9);
          },
        },
      ],
    };
  };

  /* ---------- the balloon ---------- */
  const SKIN = smoothly(
    [
      [0.24, 0],
      [0.44, 0.3],
      [0.78, 0.78],
      [1.06, 1.24],
      [1.2, 1.72],
      [1.17, 2.2],
      [0.92, 2.62],
      [0.52, 2.86],
      [0.16, 2.93],
      [0, 2.94],
    ],
    4,
  );
  const GORES = 16;
  // Which cloth goes where: broad stripes in the club's colours with a zigzag band round the middle.
  const MOUTH = 1.24; // how far the cloth starts above the floor of the basket
  const cloth = (g, z) => (z > 2.78 ? B2() : [A(), B2(), A(), WHITE][Math.floor((g / TAU) * GORES + GORES * 4) % 4]);
  // The zigzag round the middle, over the stripes.
  function zigzag(c, K, paint) {
    const N = GORES * 6,
      rAt = z => {
        let i = 1;
        while (i < SKIN.length - 1 && SKIN[i][1] < z) i++;
        const [r0, z0] = SKIN[i - 1],
          [r1, z1] = SKIN[i];
        return GT.lerp(r0, r1, (z - z0) / (z1 - z0));
      },
      P = (g, z) => K.at(Math.cos(g) * rAt(z), Math.sin(g) * rAt(z), MOUTH + z),
      up = i => 1.36 + Math.abs(((i / 6) % 2) - 1) * 0.36;
    for (let i = 0; i < N; i++) {
      const g0 = (i / N) * TAU,
        g1 = ((i + 1) / N) * TAU,
        g = (g0 + g1) / 2;
      if (!inView(K, Math.cos(g), Math.sin(g), -0.12)) continue;
      const z0 = up(i),
        z1 = up(i + 1),
        col = Math.floor((g / TAU) * GORES) % 4 === 3 ? A() : WHITE;
      face(c, [P(g0, z0), P(g0, z0 + 0.22), P(g1, z1 + 0.22), P(g1, z1)], paint ? css(paint(col, z0)) : T(col, light(K, Math.cos(g), Math.sin(g), 0)));
    }
  }
  // The balloon and its basket, drawn round the floor of the basket. After dark the cloth is lit from inside.
  function balloonPic(e, step, night) {
    return art.sprite(`balloon${e}${night ? 'n' : ''}${art.snowy ? 's' : ''}|${A()}${B2()}`, [-66, -212, 66, 26], step, c => {
      const K = art.Kit(e, 0, 0),
        mouth = MOUTH;
      if (night) c.glow = true;
      if (!night) {
        // ropes at the back, the people, the basket, ropes at the front
        const ropes = near => {
          for (let i = 0; i < 8; i++) {
            const g = (i / 8) * TAU + 0.2,
              u = Math.cos(g),
              v = Math.sin(g);
            if (towards(K, u, v) > 0 !== near) continue;
            line(c, [...K.at(u * 0.24, v * 0.24, 0.34), ...K.at(u * 0.25, v * 0.25, mouth + 0.02)], 0.9, '#6b5a48');
          }
        };
        ropes(false);
        cone(c, K, 0, 0, 0.22, 0.27, 0.02, 0.1, '#6b4a30', { top: '#4a3424' });
        for (const [x, y, L, k, pose] of [
          [-6, -3, { skin: 1, hair: 2, style: 1, shirt: '#3aa7e0', legs: '#2f4858', hat: 0 }, 0.3, 'wave'],
          [7, -2, { skin: 4, hair: 0, style: 2, shirt: '#ffd23f', legs: '#5a4632', hat: 1, hatCol: '#ff5a4f' }, 1.1, 'look'],
        ]) {
          c.save();
          c.translate(x, y);
          art.person(c, L, 34, k, { pose, t: 0.1 });
          c.restore();
        }
        cone(c, K, 0, 0, 0.23, 0.29, 0, 0.36, '#c98f4f', {
          top: null,
          paint: (g, P) => {
            for (let j = 0; j < 6; j++) for (let i = 0; i < 20; i++) if ((i + j) % 2) P.patch((i / 20) * TAU, ((i + 1) / 20) * TAU, j * 0.06, j * 0.06 + 0.06, '#a96f38');
            P.patch(0, TAU, 0, 0.05, '#7a4a2e');
          },
        });
        const rim = [];
        for (let i = 0; i <= 40; i++) rim.push(...K.at(Math.cos((i / 40) * TAU) * 0.29, Math.sin((i / 40) * TAU) * 0.29, 0.36));
        line(c, rim.slice(0), 0.1, 'rgba(0,0,0,0)');
        const f = eye(K),
          near = [];
        for (let i = 0; i <= 16; i++) near.push(...K.at(Math.cos(f - HALF + (i / 16) * Math.PI) * 0.29, Math.sin(f - HALF + (i / 16) * Math.PI) * 0.29, 0.36));
        line(c, near, 3.4, '#7a4a2e');
        line(c, near, 1.8, '#a5683f');
        // sandbags
        for (const d of [-1.05, 0, 1.05]) {
          const [x, y] = K.at(Math.cos(f + d) * 0.3, Math.sin(f + d) * 0.3, 0.2);
          oval(c, x, y + 1, 3.1, 4.4, '#7d6a4a');
          oval(c, x - 0.5, y + 0.4, 2.4, 3.6, '#c9b487');
        }
        // the burner
        const [x, y] = K.at(0, 0, 1);
        round(c, x - 4.4, y - 5, 8.8, 6, 1.6);
        c.fillStyle = '#59616b';
        c.fill();
        round(c, x - 4.4, y - 5, 4.4, 5, 1.4);
        c.fillStyle = '#9aa7b2';
        c.fill();
        ropes(true);
        // inside of the mouth
        const [mx, my] = K.at(0, 0, mouth);
        oval(c, mx, my, 0.25 * 45.2, 0.25 * 22.6, T(A(), -0.55));
      }
      if (night) {
        const warm = (k, z) => art.mix(k, '#fff0a8', GT.clamp(0.72 - z * 0.2, 0.08, 0.7));
        turned(c, K, 0, 0, mouth, SKIN, (g, z) => warm(cloth(g, z), z), 64);
        zigzag(c, K, warm);
        c.glow = false;
        return;
      }
      turned(c, K, 0, 0, mouth, SKIN, cloth, 96);
      zigzag(c, K);
      // seams, a shine, and the club's badge
      for (let i = 0; i < GORES; i++) {
        const g = (i / GORES) * TAU,
          p = [];
        for (let j = 0; j + 1 < SKIN.length; j++) {
          const [r0, z0] = SKIN[j],
            [r1, z1] = SKIN[j + 1],
            dz = z1 - z0,
            dr = r1 - r0;
          if (inView(K, Math.cos(g) * dz, Math.sin(g) * dz, -dr)) p.push(...K.at(Math.cos(g) * r0, Math.sin(g) * r0, mouth + z0));
        }
        if (p.length > 3) line(c, p, 0.8, 'rgba(38,34,60,.28)');
      }
      const [sx, sy] = K.at(0, 0, mouth + 2.1);
      oval(c, sx - 25, sy - 12, 9, 17, 'rgba(255,255,255,.34)', 0.42);
      oval(c, sx - 30, sy + 12, 3, 6, 'rgba(255,255,255,.3)', 0.1);
      badge(c, sx + 3, sy + 18, 36);
      if (art.snowy) {
        const [tx, ty] = K.at(0, 0, mouth + 2.86);
        oval(c, tx, ty + 1, 24, 8.4, SNOW);
      }
    });
  }
  const LIFT = [1.3, 0.25]; // how high it floats in light air and in a gale
  const floating = (K, t, env) => {
    const wind = GT.clamp((env.blow - 0.42) / 0.45, 0, 1),
      z = env.icon ? 0.5 : GT.lerp(LIFT[0], LIFT[1], wind) + (env.still ? 0 : Math.sin(t * 0.7) * 0.05),
      [x, y] = K.at(1, 1, z);
    return [x + env.wx * env.blow * 15 + (env.still ? 0 : Math.sin(t * 0.43) * 2.4), y, wind];
  };
  const PEGS = [
    [0.2, 0.2],
    [1.8, 0.2],
    [0.2, 1.8],
    [1.8, 1.8],
  ];
  B.balloon = () => ({
    tallest: [4.85],
    casts: [{ at: [1, 1], R: 52, H: 150 }],
    ground: G => {
      G.oval(1, 1, 0.98, '#8fd05a');
      G.oval(1, 1, 0.8, WHITE);
      G.oval(1, 1, 0.72, '#7fc24c');
      G.oval(1, 1, 0.42, WHITE);
      G.oval(1, 1, 0.34, css(A()));
    },
    parts: [
      {
        box: [0.05, 0.05, 1.95, 1.95],
        tall: 5.8,
        // pegs, a winch, and steps for getting in
        draw: K => {
          for (const [a, b] of PEGS) {
            K.box([a - 0.09, b - 0.09, 0], [a + 0.09, b + 0.09, 0.1], '#cfc4ae');
            K.post(a, b, 0.1, 0.24, 0.025, '#59616b');
          }
          K.box([1.12, 1.52, 0], [1.44, 1.72, 0.16], '#c98a52', { all: boards('#c98a52', 3) });
          K.box([1.12, 1.4, 0], [1.44, 1.52, 0.3], '#c98a52', { all: boards('#c98a52', 3) });
          K.box([0.36, 1.6, 0], [0.62, 1.78, 0.3], '#4a7fa5', { top: '#6fa3c6' });
          K.toy(0.49, 1.69, 0.3, 0.12, 0.2, 1, 0, q => {
            q.rod([0, -0.07, 0.07], [0, 0.07, 0.07], 0.15, '#d9c08a');
          });
        },
        live: (c, K, t, env) => {
          const [x, y] = floating(K, t, env);
          for (const [a, b] of PEGS) line(c, [...K.at(a, b, 0.24), x + (a > 1 ? 1 : -1) * (K.e % 2 ? 0 : 4), y - 6], 1, '#e9dcb8');
          line(c, [...K.at(0.49, 1.69, 0.38), x, y], 1.2, '#7a6a52');
          const e = balloonPic(K.e, env.step);
          c.drawImage(e.img, x + e.x, y + e.y, e.w, e.h);
          if (env.dark > 0.05 || env.icon) return;
          const roar = env.still ? 0 : flame(t);
          if (roar) fire(c, x, y, roar);
        },
        night: (c, K, t, env) => {
          const [x, y] = floating(K, t, env),
            roar = env.still ? 0.5 : flame(t),
            e = balloonPic(K.e, env.step, true),
            R = 95;
          c.globalAlpha = env.dark * (0.5 + roar * 0.5);
          c.drawImage(e.img, x + e.x, y + e.y, e.w, e.h);
          c.globalCompositeOperation = 'lighter';
          const g = c.createRadialGradient(x, y - 70, 8, x, y - 70, R);
          g.addColorStop(0, `rgba(255,196,96,${0.2 + roar * 0.22})`);
          g.addColorStop(1, 'rgba(255,170,70,0)');
          c.fillStyle = g;
          c.fillRect(x - R, y - 70 - R, R * 2, R * 2);
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = env.dark;
          if (roar) fire(c, x, y, Math.max(0.5, roar));
        },
      },
    ],
  });
  // The burner roars for a moment every so often.
  const flame = t => {
    const q = t % 7.3;
    return q < 1.5 ? Math.min(1, q * 5, (1.5 - q) * 4) * (0.85 + Math.sin(t * 31) * 0.15) : 0;
  };
  const fire = (c, x, y, k) => {
    // The flame goes up into the cloth, so only its foot can be seen from outside.
    y -= 11;
    c.save();
    c.beginPath();
    c.rect(x - 9, y - 38.5, 18, 12);
    c.clip();
    for (const [w, h, col] of [
      [4.4, 16, 'rgba(255,150,40,.9)'],
      [2.8, 11, '#ffd84d'],
      [1.4, 6, '#fffbe0'],
    ]) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x - w, y - 33);
      c.quadraticCurveTo(x - w * 0.8, y - 33 - h * k * 0.6, x, y - 33 - h * k);
      c.quadraticCurveTo(x + w * 0.8, y - 33 - h * k * 0.6, x + w, y - 33);
      c.closePath();
      c.fill();
    }
    c.restore();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y - 58, 2, x, y - 58, 34);
    g.addColorStop(0, `rgba(255,190,70,${(0.42 * k).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,160,40,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y - 58, 20, 25, 0, 0, TAU);
    c.fill();
    c.globalCompositeOperation = 'source-over';
  };

  /* ---------- the ruined castle ---------- */
  const KEEP = { a: 1.08, b: 1.08, R: 0.8, r: 0.6, n: 48 };
  // How high the round tower still stands, by how far round it you are: battlements, and one large bite out of it.
  const HEIGHTS = (() => {
    const r = GT.rng(19),
      out = [];
    for (let i = 0; i < KEEP.n; i++) {
      const g = ((i + 0.5) / KEEP.n) * TAU,
        d = Math.abs((((g - 0.35 + Math.PI) % TAU) + TAU) % TAU - Math.PI), // round from the break
        tooth = Math.floor(i / 3) % 2 ? 0 : 0.27;
      let h = 3.2 + tooth;
      if (d < 0.95) h = 1.75 + Math.floor((d / 0.95) * 5) * 0.28 + r.range(-0.05, 0.05);
      else if (Math.floor(i / 3) === 9) h = 3.02;
      out.push(h);
    }
    // no battlement one stone wide left standing by the break
    return out.map((h, i) => Math.min(h, Math.max(out[(i + 1) % KEEP.n], out[(i + KEEP.n - 1) % KEEP.n]) + 0.06));
  })();
  B.castle = () => {
    const stone = '#b7b09f';
    const tower = K => {
      const { a, b, R, r, n } = KEEP;
      K.add([a - R - 0.06, b - R - 0.06, 0, a + R + 0.06, b + R + 0.06, 3.5], c => {
        cone(c, K, a, b, R + 0.08, R + 0.03, 0, 0.16, tone(stone, -0.12));
        const P = (g, q, z) => K.at(a + Math.cos(g) * q, b + Math.sin(g) * q, z),
          list = [];
        for (let i = 0; i < n; i++) {
          const g = ((i + 0.5) / n) * TAU;
          list.push({ i, g, near: towards(K, Math.cos(g), Math.sin(g)) });
        }
        list.sort((p, q) => p.near - q.near);
        const tint = GT.rng(5),
          shades2 = Array.from({ length: 900 }, () => tint());
        for (const { i, g, near } of list) {
          const g0 = g - Math.PI / n,
            g1 = g + Math.PI / n,
            h = HEIGHTS[i];
          if (near < 0) {
            const k = light(K, -Math.cos(g), -Math.sin(g), 0) - 0.16;
            face(c, [P(g0, r, 1), P(g0, r, h), P(g1, r, h), P(g1, r, 1)], T(stone, k));
            if (!c.glow) for (let z = 1.1; z < h; z += 0.16) line(c, [...P(g0, r, z), ...P(g1, r, z)], 0.7, css(tone(stone, -0.6), 0.5));
          }
          for (const s of [-1, 1]) {
            const l = HEIGHTS[(i + s + n) % n],
              e = s < 0 ? g0 : g1;
            if (l < h - 0.01 && towards(K, -Math.sin(e) * s, Math.cos(e) * s) > 0)
              face(c, [P(e, r, l), P(e, r, h), P(e, R, h), P(e, R, l)], T(stone, light(K, -Math.sin(e) * s, Math.cos(e) * s, 0)));
          }
          if (near >= 0) {
            const k = light(K, Math.cos(g), Math.sin(g), 0) + 0.06;
            face(c, [P(g0, R, 0.14), P(g0, R, h), P(g1, R, h), P(g1, R, 0.14)], T(stone, k));
            if (!c.glow)
              for (let z = 0.14, j = 0; z < h; z += 0.16, j++) {
                const u = shades2[(j * 31 + ((i + (j % 2)) >> 1) * 7) % 900],
                  z1 = Math.min(h, z + 0.16);
                if (u < 0.4) face(c, [P(g0, R, z + 0.01), P(g0, R, z1 - 0.01), P(g1, R, z1 - 0.01), P(g1, R, z + 0.01)], T(stone, k + (u < 0.2 ? 0.17 : -0.14)));
                line(c, [...P(g0, R, z), ...P(g1, R, z)], 0.75, css(tone(stone, -0.5), 0.5));
                if ((i + j) % 2) line(c, [...P(g0, R, z), ...P(g0, R, z1)], 0.75, css(tone(stone, -0.5), 0.5));
              }
          }
          face(c, [P(g0, r, h), P(g0, R, h), P(g1, R, h), P(g1, r, h)], art.snowy ? SNOW : T(stone, 0.3));
        }
        // doorway, slits, and one window where somebody has left a candle burning
        const w = { on: (g, z) => P(g, R, z) };
        const patch = (g, wide, z0, z1, col, arch) => {
          const d = ((((g - eye(K) + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
          if (Math.abs(d) > HALF - 0.12) return false;
          c.beginPath();
          const m = 10;
          c.moveTo(...w.on(g - wide, z0));
          for (let i = 0; i <= m; i++) {
            const u = (i / m) * 2 - 1;
            // two arcs that meet in a point
            c.lineTo(...w.on(g + u * wide, z1 - (arch || 0) * Math.abs(u) ** 1.9));
          }
          c.lineTo(...w.on(g + wide, z0));
          c.closePath();
          c.fillStyle = ink(col);
          c.fill();
          return true;
        };
        const slit = (g, z) => {
          patch(g, 0.055, z - 0.03, z + 0.42, T(stone, 0.3), 0.05);
          patch(g, 0.03, z, z + 0.38, '#2b2436', 0.04);
        };
        const pointed = (g, z, wide, h, on) => {
          patch(g, wide + 0.05, z - 0.04, z + h + 0.07, T(stone, 0.32), 0.22);
          if (on && c.glow) lit(c, () => patch(g, wide, z, z + h, '#ffc765', 0.19));
          else patch(g, wide, z, z + h, on ? '#4a3a44' : '#2b2436', 0.19);
          if (on && !c.glow) patch(g, wide * 0.5, z, z + h * 0.45, '#ffb84d', 0.12);
          patch(g, 0.012, z, z + h - 0.02, T(stone, -0.1));
        };
        patch(HALF, 0.34, 0.14, 0.98, T(stone, 0.32), 0.34);
        patch(HALF, 0.25, 0.14, 0.88, '#2b2436', 0.3);
        if (!c.glow) for (const u of [-0.12, 0, 0.12]) patch(HALF + u, 0.012, 0.14, 0.8 - Math.abs(u) * 0.8, '#6a6270');
        pointed(HALF, 1.85, 0.15, 0.55, true);
        pointed(HALF + 2.9, 1.5, 0.15, 0.55, false);
        pointed(HALF + 4.3, 1.1, 0.13, 0.45, true);
        for (const [g, z] of [
          [HALF + 0.85, 1.25],
          [HALF + 1.75, 2.1],
          [HALF + 3.6, 2.2],
          [HALF - 0.8, 0.85],
          [HALF + 2.2, 0.7],
        ])
          slit(g, z);
        const climb = (g, wide, top, seed, count) =>
          ivy(c, seed, count, (u, v) => {
            const q = g + (u - 0.5) * wide,
              d = ((((q - eye(K) + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
            return Math.abs(d) < HALF - 0.06 ? P(q, R + 0.01, 0.1 + v * top) : null;
          });
        climb(HALF - 0.95, 0.95, 2.3, 3, 210);
        climb(HALF + 2.1, 0.8, 1.7, 9, 130);
        climb(HALF + 3.55, 0.8, 2.5, 13, 190);
      });
    };
    // What is left of the walls: a doorway that leads nowhere, and a stub.
    const gate = [
      [0, 0],
      [0, 1.65],
      [0.16, 1.65],
      [0.16, 1.45],
      [0.34, 1.45],
      [0.34, 1.62],
      [0.52, 1.62],
      [0.52, 1.4],
      [0.72, 1.36],
      [0.72, 1.18],
      [0.86, 1.18],
      [0.86, 0.82],
      [0.96, 0.82],
      [0.96, 0.46],
      [1.06, 0.46],
      [1.06, 0],
      [0.74, 0],
      [0.74, 0.5],
      [0.7, 0.72],
      [0.6, 0.88],
      [0.5, 0.98],
      [0.4, 0.88],
      [0.3, 0.72],
      [0.26, 0.5],
      [0.26, 0],
    ];
    const stub = [
      [0, 0],
      [0, 1.1],
      [0.18, 1.1],
      [0.18, 0.9],
      [0.36, 0.9],
      [0.36, 1.02],
      [0.5, 1.02],
      [0.5, 0.66],
      [0.68, 0.66],
      [0.68, 0.36],
      [0.86, 0.36],
      [0.86, 0.16],
      [1, 0.16],
      [1, 0],
    ];
    return {
      tallest: [4.3],
      casts: [
        { box: [0.5, 0.5, 1.66, 1.66], H: 112 },
        { box: [1.7, 0.98, 2.7, 1.2], H: 42 },
        { box: [0.96, 1.8, 1.18, 2.6], H: 30 },
      ],
      ground: G => {
        G.blob(1.1, 1.1, 1.06, '#a9a184', 0.8);
        G.blob(1.75, 1.75, 0.9, '#9aa566', 0.9);
        G.dots(0.4, 0.4, 2.2, 2.2, 90, '#c3bb9e', 1.8);
        G.line([1.08, 1.86, 1.2, 2.4, 1.9, 2.85], 0.3, '#c9c0a4');
        G.dots(1.1, 1.9, 0.9, 0.9, 14, '#e4dcc4', 2);
      },
      parts: [
        {
          box: [0.1, 0.1, 2.9, 2.9],
          tall: 3.6,
          pad: 4,
          season: true,
          draw: K => {
            tower(K);
            ruinWall(K, 'a', 1.84, 0.98, 1.2, gate, stone, 11);
            ruinWall(K, 'b', 1.84, 0.98, 1.2, stub, stone, 12);
            const blocks = [
              [2.2, 2.05, 0.3, 0.2, 0.17],
              [2.42, 1.62, 0.2, 0.26, 0.14],
              [1.62, 2.34, 0.24, 0.18, 0.15],
              [0.42, 2.3, 0.22, 0.22, 0.13],
              [2.44, 0.5, 0.26, 0.2, 0.16],
            ];
            for (const [u, v, w, d, h] of blocks) K.box([u, v, 0], [u + w, v + d, h], tone(stone, 0.02), { top: art.snowy ? SNOW : tone(stone, 0.22) });
            K.box([2.26, 2.08, 0.17], [2.46, 2.22, 0.3], tone(stone, 0.05), { top: art.snowy ? SNOW : tone(stone, 0.26) });
            plant(K, 2.66, 2.5, 0, OBJ.BUSH, 2, 0.8);
            plant(K, 0.34, 2.62, 0, OBJ.BUSH, 1, 0.62);
          },
        },
        {
          box: [0.95, 0.4, 1.15, 0.6],
          tall: 4.6,
          pad: 30,
          live: (c, K, t, env) => {
            // the club's own flag still flies, and the crows have never left
            const [x, y] = K.at(1.02, 0.42, 3.2);
            line(c, [x, y, x, y - 44], 2.6, '#5a4632');
            line(c, [x - 0.6, y, x - 0.6, y - 44], 1, '#a5784c');
            waving(c, x, y - 43, 24, 15, A(), t, env);
            oval(c, x, y - 45, 2, 2, '#ffd23f');
            if (env.plain || env.icon) return;
            for (let i = 0; i < 3; i++) {
              const g = env.still ? i * 2.1 + 0.6 : t * (0.42 + i * 0.05) + i * 2.1,
                u = x + Math.cos(g) * (46 + i * 9),
                v = y - 34 - i * 9 + Math.sin(g) * 16,
                f = env.still ? 0.4 : Math.sin(t * 9 + i * 2);
              c.strokeStyle = '#2b2436';
              c.lineWidth = 1.7;
              c.lineCap = 'round';
              c.beginPath();
              c.moveTo(u - 5.4, v - f * 3.4);
              c.quadraticCurveTo(u - 2, v - 2.4, u, v);
              c.quadraticCurveTo(u + 2, v - 2.4, u + 5.4, v - f * 3.4);
              c.stroke();
            }
          },
        },
      ],
    };
  };

  /* ---------- the waterfall ---------- */
  // Each fall is a path from the top of the crag to the pool: [how far to the front, height, half its width].
  const FALLS = [
    { a: 1.5, side: 1, path: [[1.15, 2.66, 0.13], [1.6, 2.66, 0.2], [1.72, 2.56, 0.22], [1.8, 2.2, 0.24], [1.84, 1.3, 0.27], [1.96, 1.2, 0.31], [2.12, 1.12, 0.33], [2.2, 0.06, 0.42]] },
    { a: 1.5, side: -1, path: [[1.15, 2.66, 0.12], [0.66, 2.66, 0.16], [0.54, 2.54, 0.17], [0.47, 2.1, 0.18], [0.42, 0.06, 0.25]] },
  ];
  B.falls = () => {
    const grey = '#99a3a6',
      cols = ['#939da1', '#a6afb1', '#9ba5a8', '#b2b9b8'],
      moss = '#7fb356';
    // A pillar of rock: blocks that sit on one another and grow narrower, with grass wherever there is a ledge.
    const pillar = (K, r, a, b, ra, rb, h, blocks) => {
      const n = 7,
        base = rough(r, 0, 0, ra, rb, n, 0.09);
      let z = 0;
      for (let k = 0; k < blocks; k++) {
        const top = k === blocks - 1 ? h : z + (h / blocks) * r.range(0.7, 1.25),
          q = 1 - (k / blocks) * 0.4,
          dx = k ? r.range(-0.05, 0.05) : 0,
          dy = k ? r.range(-0.04, 0.04) : 0,
          pts = base.map(p => [a + dx + p[0] * q * r.range(0.9, 1.04), b + dy + p[1] * q * r.range(0.9, 1.04)]);
        slab(K, pts, z, top, r.pick(cols), { lean: 0.13, top: moss });
        z = top;
      }
    };
    return {
      tallest: [4],
      casts: [
        { box: [0.5, 0.6, 2.5, 1.3], H: 108 },
        { box: [0.6, 1.3, 2.4, 1.75], H: 58 },
      ],
      ground: G => {
        G.blob(1.5, 1.5, 1.42, '#b8b39c', 0.5);
        G.dots(0.2, 0.2, 2.6, 2.6, 80, '#a29d86', 1.8);
      },
      parts: [
        {
          box: [0.05, 0.05, 2.95, 2.95],
          tall: 4,
          pad: 14,
          season: true,
          draw: K => {
            // the pool goes all the way round, with the crag standing in it
            const ring = q => {
              const P = [];
              for (let i = 0; i < 40; i++) {
                const g = (i / 40) * TAU,
                  k = q * (1 + 0.05 * Math.sin(g * 3 + 1) + 0.03 * Math.sin(g * 5));
                P.push(K.at(1.5 + Math.cos(g) * k, 1.52 + Math.sin(g) * k, 0.02));
              }
              return P;
            };
            K.add([0.12, 0.12, 0, 2.88, 2.88, 0.03], c => {
              const ice = art.snowy;
              face(c, ring(1.34), ice ? '#f1f8ff' : '#cfe9ee');
              face(c, ring(1.27), ice ? '#cfe6f2' : '#74cbea');
              face(c, ring(1.13), ice ? '#bcdcec' : '#46aede');
              face(c, ring(0.98), ice ? '#aed2e6' : '#2f8fc9');
            });
            const r = GT.rng(47),
              rim = [];
            for (let i = 0; i < 19; i++) {
              const g = (i / 19) * TAU + r.range(-0.1, 0.1),
                q = 1.36 + r.range(-0.05, 0.03);
              rim.push([1.5 + Math.cos(g) * q, 1.5 + Math.sin(g) * q, r.range(0.07, 0.17)]);
            }
            stones(K, rim, grey);
            stones(
              K,
              [
                [0.98, 2.2, 0.14],
                [2.12, 2.3, 0.11],
                [2.3, 0.48, 0.13],
              ],
              grey,
            );
            // the crag: a cleft that the water comes out of, with taller rocks on both sides of it
            pillar(K, r, 0.75, 0.9, 0.41, 0.38, 3.2, 4);
            pillar(K, r, 2.25, 0.88, 0.41, 0.36, 2.72, 3);
            pillar(K, r, 0.7, 1.58, 0.33, 0.29, 1.85, 3);
            pillar(K, r, 2.32, 1.55, 0.34, 0.3, 1.32, 2);
            pillar(K, r, 0.62, 2.06, 0.2, 0.18, 0.66, 1);
            const block = (b0, b1, z0, z1, k) =>
              slab(
                K,
                [
                  [1.2, b0],
                  [1.5, b0 - 0.05],
                  [1.8, b0],
                  [1.82, (b0 + b1) / 2],
                  [1.8, b1],
                  [1.5, b1 + 0.05],
                  [1.2, b1],
                  [1.18, (b0 + b1) / 2],
                ],
                z0,
                z1,
                cols[k],
                { lean: 0.04, top: k ? undefined : moss },
              );
            block(0.6, 1.66, 0, 1.3, 2);
            block(0.64, 1.62, 1.3, 2.66, 0);
            block(1.74, 2.06, 0, 1.18, 1);
            plant(K, 0.72, 0.84, 3.2, OBJ.PINE, 1, 0.62);
            plant(K, 2.14, 0.8, 2.72, OBJ.PINE, 3, 0.52);
            plant(K, 2.36, 0.96, 2.72, OBJ.PINE, 2, 0.66);
            plant(K, 0.7, 1.58, 1.85, OBJ.PINE, 4, 0.5);
            plant(K, 2.34, 1.6, 1.32, OBJ.BUSH, 1, 0.5);
            plant(K, 0.62, 2.06, 0.66, OBJ.BUSH, 3, 0.34);
            plant(K, 2.62, 2.32, 0, OBJ.REEDS, 1, 0.7);
            plant(K, 0.36, 2.36, 0, OBJ.REEDS, 2, 0.7);
            plant(K, 0.5, 0.42, 0, OBJ.REEDS, 3, 0.6);
          },
          live: (c, K, t, env) => FALLS.forEach((f, i) => fall(c, K, f, i, t, env)),
        },
      ],
    };
  };
  // There is always one in the spray, faint enough to argue about.
  function rainbow(c, x, y) {
    c.lineWidth = 2.1;
    ['#ff6a5a', '#ffb23f', '#ffe95a', '#6fd672', '#58b6f0', '#a07be0'].forEach((k, i) => {
      const R = 47 - i * 2,
        g = c.createLinearGradient(x + 2, y - 46, x + 34, y + 2);
      g.addColorStop(0, css(k, 0));
      g.addColorStop(0.45, css(k, 0.42));
      g.addColorStop(1, css(k, 0));
      c.strokeStyle = g;
      c.beginPath();
      c.arc(x - 6, y + 2, R, -1.45, -0.05);
      c.stroke();
    });
  }
  function fall(c, K, f, n, t, env) {
    if (towards(K, 0, f.side) <= 0) return;
    const { path, a } = f,
      m = path.length,
      cold = env.cold && !env.icon && art.snowy,
      at = (i, u) => K.at(a + u * path[i][2], path[i][0], path[i][1]);
    // the sheet itself
    c.beginPath();
    for (let i = 0; i < m; i++) c.lineTo(...at(i, -1));
    for (let i = m - 1; i >= 0; i--) c.lineTo(...at(i, 1));
    c.closePath();
    const [x0, y0] = at(0, 0),
      [x1, y1] = at(m - 1, 0),
      g = c.createLinearGradient(x0, y0, x0, y1);
    g.addColorStop(0, cold ? '#cfe6f4' : '#6cc4ea');
    g.addColorStop(0.45, cold ? '#e6f3fb' : '#9fdcf4');
    g.addColorStop(1, cold ? '#ffffff' : '#dcf4fc');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    // Streaks run down it. A place along the path is found by its share of the way.
    const len = [0];
    for (let i = 1; i < m; i++) len.push(len[i - 1] + Math.hypot(at(i, 0)[0] - at(i - 1, 0)[0], at(i, 0)[1] - at(i - 1, 0)[1]));
    const spot = (s, u) => {
      const d = GT.clamp(s, 0, 1) * len[m - 1];
      let i = 1;
      while (i < m - 1 && len[i] < d) i++;
      const k = (d - len[i - 1]) / (len[i] - len[i - 1] || 1),
        p = at(i - 1, u),
        q = at(i, u);
      return [GT.lerp(p[0], q[0], k), GT.lerp(p[1], q[1], k)];
    };
    const lines = n ? 6 : 13;
    for (let i = 0; i < lines; i++) {
      const u = ((i * 0.618) % 1) * 1.9 - 0.95,
        speed = 0.3 + ((i * 0.37) % 1) * 0.2,
        s = env.still || cold ? (i * 0.29) % 1 : (t * speed + i * 0.29) % 1,
        long = 0.1 + ((i * 0.53) % 1) * 0.14,
        p = [];
      for (let k = 0; k <= 5; k++) p.push(...spot(s - long * (k / 5), u));
      line(c, p, i % 3 ? 1.6 : 2.6, i % 4 === 3 ? 'rgba(60,150,205,.45)' : 'rgba(255,255,255,.85)');
    }
    c.restore();
    if (cold) {
      for (let i = 0; i < 6; i++) {
        const p = spot(0.35 + (i % 3) * 0.2, (i / 5) * 1.8 - 0.9);
        poly(c, [p[0] - 2, p[1], p[0] + 2, p[1], p[0], p[1] + 13 + (i % 2) * 6], '#eef8ff');
      }
      return;
    }
    // foam where it lands, on the ledge and in the pool
    const foam = (p, w, h, k) => {
      for (let i = 0; i < k; i++) {
        const q = env.still ? 0.5 : (t * 0.9 + i / k) % 1,
          x = p[0] + ((i * 0.618) % 1 - 0.5) * w * 2,
          y = p[1] + (((i * 0.414) % 1) - 0.4) * h,
          r = 2.2 + Math.sin(q * Math.PI) * 2.6;
        oval(c, x, y - Math.sin(q * Math.PI) * 2.6, r, r * 0.8, i % 3 ? 'rgba(255,255,255,.92)' : 'rgba(214,240,250,.95)');
      }
    };
    if (!n) foam(K.at(a, path[5][0] - 0.02, path[5][1]), path[5][2] * 34, 4, 7);
    foam([x1, y1], path[m - 1][2] * 38, 8, n ? 7 : 13);
    if (env.plain) return;
    if (env.dark < 0.05 && !env.wet) rainbow(c, x1, y1);
    // rings that spread over the pool
    c.lineWidth = 1.1;
    for (let i = 0; i < 3; i++) {
      const q = env.still ? 0.2 + i * 0.3 : (t * 0.28 + i / 3) % 1;
      c.strokeStyle = `rgba(255,255,255,${((1 - q) * 0.6).toFixed(2)})`;
      c.beginPath();
      c.ellipse(x1, y1 + 3, (n ? 9 : 17) + q * 13, ((n ? 9 : 17) + q * 13) * 0.45, 0, 0.1, Math.PI - 0.1);
      c.stroke();
    }
  }
  void [hole, sign, all];
})();
