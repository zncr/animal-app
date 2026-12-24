/* Every building at every level, seen from any of four sides. Each is put together from boxes, roofs and tubes in its own
 * space: a runs across (0 to w), b runs deep (the front door looks to larger b), c is up. One light, from the upper left.
 * A plan is {ground(pen), parts}, and a part is {box: [a0, b0, a1, b1], tall, draw(K), live?, over?, need?}: draw is kept as a
 * bitmap, live(c, K, t, env) is drawn afresh every frame, over(K) is a second bitmap that goes on top of what is live. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    art = GT.art,
    { css, tone, oval, line, poly, round } = art,
    TAU = Math.PI * 2,
    U = 40;
  const T = (c, k) => css(tone(c, k)),
    A = () => art.club().a,
    B2 = () => art.club().b; // the club's colours

  /* ---------- the kit: a building being put together ---------- */
  // e says which way it is turned on the screen: 0 the front looks down to the left, 1 down to the right, 2 up to the right, 3 up to the left.
  // A roof with snow on it when it lies: a thick white blanket that stops just short of the eaves.
  const snowed = tiles => (c, L, H) => {
    tiles(c, L, H);
    if (!art.snowy || c.glow) return;
    const n = Math.max(3, Math.round(L / 13)),
      low = x => -H * 0.13 - 2.4 - Math.sin(x * 2.4 + 1) * 1.6;
    for (const [dy, col] of [
      [1.8, '#9fb6d3'],
      [0, '#f4f9ff'],
    ]) {
      c.beginPath();
      c.moveTo(-2, -H - 2);
      c.lineTo(L + 2, -H - 2);
      c.lineTo(L + 2, low(n) + dy);
      for (let i = n; i > 0; i--) c.quadraticCurveTo(((i - 0.5) * L) / n, low(i - 0.5) + 3.4 + dy, ((i - 1) * L) / n, low(i - 1) + dy);
      c.lineTo(-2, low(0) + dy);
      c.closePath();
      c.fillStyle = col;
      c.fill();
    }
  };
  function Kit(e, w, d) {
    const items = [],
      K = { e, w, d, warp: null };
    const view = (K.view = (a, b) => (e === 0 ? [a, b] : e === 1 ? [b, w - a] : e === 2 ? [w - a, d - b] : [d - b, a]));
    const at = (K.at = (a, b, c) => {
      if (K.warp) [a, b, c] = K.warp(a, b, c);
      const [p, q] = view(a, b);
      return [(p - q) * 32, (p + q) * 16 - c * U];
    });
    // Which way on the screen something looks if it looks along (da, db) here. For art.Toy.
    K.yaw = (da, db) => {
      const o = view(0, 0),
        v = view(da, db);
      return Math.atan2(v[1] - o[1], v[0] - o[0]) + Math.PI / 4;
    };
    const add = (K.add = (box, draw) => {
      const p = view(box[0], box[1]),
        q = view(box[3], box[4]);
      items.push({
        u0: Math.min(p[0], q[0]),
        u1: Math.max(p[0], q[0]),
        v0: Math.min(p[1], q[1]),
        v1: Math.max(p[1], q[1]),
        c0: box[2],
        c1: box[5],
        draw,
      });
      return K;
    });
    const light = (S, Up) => {
      const n = [Up[1] * S[2] - Up[2] * S[1], Up[2] * S[0] - Up[0] * S[2], Up[0] * S[1] - Up[1] * S[0]],
        L = Math.hypot(...n) || 1;
      const o = view(0, 0),
        v = view(n[0] / L, n[1] / L),
        p = v[0] - o[0],
        q = v[1] - o[1];
      return (-p * 0.55 + q * 0.3 + Math.abs(n[2] / L) * 0.7) * 0.42 - 0.12;
    };
    // One flat face. O is its lower left corner seen from outside, S runs along it to the right, Up runs up it.
    // decor(c, length, height) draws on it as on paper. pts replaces the four corners. Faces that look away are left out.
    K.face = function (c, O, S, Up, col, decor, pts) {
      const plus = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]],
        up = plus(O, Up);
      const P = (pts || [O, up, plus(up, S), plus(O, S)]).map(p => at(p[0], p[1], p[2]));
      let area = 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i],
          q = P[(i + 1) % P.length];
        area += p[0] * q[1] - q[0] * p[1];
      }
      if (area <= 0.5) return false;
      const path = () => {
        c.beginPath();
        P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
        c.closePath();
      };
      if (col) {
        path();
        c.fillStyle = css(col);
        c.fill();
        c.strokeStyle = css(col);
        c.lineWidth = 0.7;
        c.lineJoin = 'round';
        c.stroke();
      }
      if (decor) {
        const L = Math.hypot(...S) * U,
          H = Math.hypot(...Up) * U,
          o = at(...O),
          s = at(...plus(O, S)),
          u = at(...up);
        c.save();
        if (col) {
          path();
          c.clip();
        }
        c.transform((s[0] - o[0]) / L, (s[1] - o[1]) / L, -(u[0] - o[0]) / H, -(u[1] - o[1]) / H, o[0], o[1]);
        decor(c, L, H);
        c.restore();
      }
      const k = light(S, Up);
      if (col && !c.glow && Math.abs(k) > 0.01) {
        path();
        c.fillStyle = k < 0 ? `rgba(26,20,72,${Math.min(0.5, -k).toFixed(3)})` : `rgba(255,250,214,${Math.min(0.6, k).toFixed(3)})`;
        c.fill();
      }
      return true;
    };
    // The four walls round a box, and its lid unless it is open. o: {front, back, left, right, side, all} decor, top colour, lid decor.
    K.box = function (p, q, col, o) {
      o = o || {};
      const [a0, b0, c0] = p,
        [a1, b1, c1] = q,
        h = [0, 0, c1 - c0],
        w1 = a1 - a0,
        d1 = b1 - b0,
        wall = o.wall || col;
      return add([...p, ...q], c => {
        K.face(c, [a0, b1, c0], [w1, 0, 0], h, wall, o.front || o.all);
        K.face(c, [a1, b0, c0], [-w1, 0, 0], h, wall, o.back || o.all);
        K.face(c, [a1, b1, c0], [0, -d1, 0], h, wall, o.right || o.side || o.all);
        K.face(c, [a0, b0, c0], [0, d1, 0], h, wall, o.left || o.side || o.all);
        if (!o.open) K.face(c, [a0, b1, c1], [w1, 0, 0], [0, -d1, 0], o.top || col, o.lid);
      });
    };
    // A roof with two slopes. axis 'a': the ridge runs across the front; 'b': it runs front to back.
    K.gable = function (a0, b0, a1, b1, c0, h, axis, g, col, o) {
      o = o || {};
      const wall = o.wall || '#fff',
        edge = o.edge || '#fffaf0',
        across = axis === 'a',
        half = (across ? b1 - b0 : a1 - a0) / 2,
        dz = (h / half) * g,
        tiles = snowed(o.tiles || shingle(col));
      const m = across ? (b0 + b1) / 2 : (a0 + a1) / 2,
        y = c0 - dz,
        W = half + g,
        top = c0 + h,
        th = 0.08;
      // The same roof whichever way it runs: l is along the ridge, x across it.
      const pt = across ? (l, x, z) => [l, x, z] : (l, x, z) => [x, l, z],
        l0 = across ? a0 : b0,
        l1 = across ? a1 : b1,
        L = l1 - l0 + g * 2,
        dl = v => (across ? [v, 0, 0] : [0, v, 0]),
        up = v => (across ? [0, v, h + dz] : [v, 0, h + dz]);
      const slope = (c, s) => {
        const f = across ? s : -s;
        K.face(c, pt(f > 0 ? l0 - g : l1 + g, m + s * W, y), dl(f * L), up(-s * W), col, tiles);
        K.face(c, pt(f > 0 ? l0 - g : l1 + g, m + s * W, y - th), dl(f * L), [0, 0, th], edge);
      };
      const end = (c, s) => {
        const l = s > 0 ? l1 : l0,
          f = across ? -s : s,
          dec = across ? (s > 0 ? o.right : o.left) || o.end : (s > 0 ? o.front : o.back) || o.end,
          x0 = m - f * half,
          S = across ? [0, f * half * 2, 0] : [f * half * 2, 0, 0];
        K.face(c, pt(l, x0, c0), S, [0, 0, h], wall, dec, [pt(l, x0, c0), pt(l, m, top), pt(l, m + f * half, c0)]);
        const q = l + s * g,
          A = pt(q, m - f * W, y - th),
          M = pt(q, m, top - th),
          B = pt(q, m + f * W, y - th),
          run = (P, Q) => K.face(c, P, [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], [0, 0, th], edge);
        run(A, M);
        run(M, B);
      };
      return add([a0 - g, b0 - g, c0, a1 + g, b1 + g, top], c => {
        slope(c, -1);
        end(c, -1);
        end(c, 1);
        slope(c, 1);
      });
    };
    // A roof that slopes on all four sides. flat above 0 leaves a level part in the middle.
    K.hip = function (a0, b0, a1, b1, c0, h, g, col, o) {
      o = o || {};
      a0 -= g;
      b0 -= g;
      a1 += g;
      b1 += g;
      const r = Math.min(a1 - a0, b1 - b0) / 2,
        t = c0 + h,
        tiles = snowed(o.tiles || shingle(col)),
        k = r * (1 - (o.flat || 0)),
        th = 0.08,
        edge = o.edge || '#fffaf0';
      const A = [a0 + k, b0 + k, t],
        B = [a1 - k, b0 + k, t],
        C = [a1 - k, b1 - k, t],
        D = [a0 + k, b1 - k, t],
        w1 = a1 - a0,
        d1 = b1 - b0;
      return add([a0, b0, c0 - 0.02, a1, b1, t], c => {
        const rim = (O, S) => K.face(c, [O[0], O[1], c0 - th], S, [0, 0, th], edge),
          sides = [
            [
              [a1, b0, c0],
              [-w1, 0, 0],
              [0, k, h],
              [[a1, b0, c0], B, A, [a0, b0, c0]],
            ],
            [
              [a0, b0, c0],
              [0, d1, 0],
              [k, 0, h],
              [[a0, b0, c0], A, D, [a0, b1, c0]],
            ],
            [
              [a1, b1, c0],
              [0, -d1, 0],
              [-k, 0, h],
              [[a1, b1, c0], C, B, [a1, b0, c0]],
            ],
            [
              [a0, b1, c0],
              [w1, 0, 0],
              [0, -k, h],
              [[a0, b1, c0], D, C, [a1, b1, c0]],
            ],
          ];
        for (const s of sides) {
          K.face(c, s[0], s[1], s[2], col, tiles, s[3]);
          rim(s[0], s[1]);
        }
        if (o.flat) K.face(c, D, [C[0] - D[0], 0, 0], [0, A[1] - D[1], 0], art.snowy ? '#f4f9ff' : o.top || col);
      });
    };
    // Tubes, cones and domes stand upright. r0 at the bottom, r1 at the top.
    K.tube = function (a, b, r0, r1, c0, c1, col, o) {
      o = o || {};
      return add([a - r0, b - r0, c0, a + r0, b + r0, c1], c => {
        const [x, y] = at(a, b, c0),
          [x1, y1] = at(a, b, c1),
          R = r0 * 45.2,
          Q = r1 * 45.2,
          g = c.createLinearGradient(x - R, 0, x + R, 0);
        const side = () => {
          c.beginPath();
          c.moveTo(x - R, y);
          c.lineTo(x1 - Q, y1);
          c.ellipse(x1, y1, Q, Q / 2, 0, Math.PI, 0, true);
          c.lineTo(x + R, y);
          c.ellipse(x, y, R, R / 2, 0, 0, Math.PI);
          c.closePath();
        };
        for (const [p, k] of [
          [0, 0.02],
          [0.25, 0.18],
          [0.55, -0.06],
          [1, -0.36],
        ])
          g.addColorStop(p, T(col, k));
        side();
        c.fillStyle = g;
        c.fill();
        if (o.decor) {
          c.save();
          side();
          c.clip();
          o.decor(c, x, y, R, Q, y1);
          c.restore();
        }
        if (r1 > 0.01) {
          oval(c, x1, y1, Q, Q / 2, o.top ? css(o.top) : T(col, 0.2));
          if (o.lid) o.lid(c, x1, y1, Q);
        }
      });
    };
    K.dome = function (a, b, r, c0, h, col, ribs) {
      return add([a - r, b - r, c0, a + r, b + r, c0 + h], c => {
        const [x, y] = at(a, b, c0),
          R = r * 45.2,
          H = h * U;
        c.save();
        c.beginPath();
        c.moveTo(x - R, y);
        c.bezierCurveTo(x - R, y - H * 1.33, x + R, y - H * 1.33, x + R, y);
        c.ellipse(x, y, R, R / 2, 0, 0, Math.PI);
        c.closePath();
        c.fillStyle = T(col, -0.3);
        c.fill();
        c.clip();
        oval(c, x - R * 0.2, y - H * 0.3, R * 0.98, H * 0.95, css(col));
        oval(c, x - R * 0.4, y - H * 0.55, R * 0.4, H * 0.36, T(col, 0.35));
        c.strokeStyle = 'rgba(255,255,255,.3)';
        c.lineWidth = 1.2;
        for (const k of ribs || []) {
          c.beginPath();
          c.moveTo(x, y - H);
          c.quadraticCurveTo(x + R * k * 1.4, y - H * 0.6, x + R * k, y + R * 0.4);
          c.stroke();
        }
        c.restore();
      });
    };
    // Anything else: draw(c, x, y) gets the screen place of (a, b, c0). r is half its width, h its height.
    K.thing = (a, b, c0, r, h, draw) =>
      add([a - r, b - r, c0, a + r, b + r, c0 + h], c => {
        const [x, y] = at(a, b, c0);
        draw(c, x, y);
      });
    K.toy = (a, b, c0, r, h, da, db, build, px) =>
      K.thing(a, b, c0, r, h, (c, x, y) => {
        const t = art.Toy(px || U, K.yaw(da, db));
        build(t);
        c.save();
        c.translate(x, y);
        if (c.glow) t.ink = '#000';
        t.paint(c, 0.8);
        c.restore();
      });
    // Striped cloth over the front from height c1 down to c0, reaching out from the wall at b, with a scalloped edge.
    K.awning = function (a0, a1, b, c1, c0, out, col, col2) {
      const n = Math.max(3, Math.round((a1 - a0) * 6) | 1),
        L0 = [a1 - a0, 0, 0],
        side = (a, s) =>
          s > 0
            ? [
                [a, b, c0],
                [a, b, c1],
                [a, b + out, c0],
              ]
            : [
                [a, b + out, c0],
                [a, b, c1],
                [a, b, c0],
              ];
      const stripes = (c, L, H) => {
        for (let i = 0; i < n; i += 2) {
          c.fillStyle = css(col);
          c.fillRect((L * i) / n, -H - 1, L / n + 0.2, H + 2);
        }
      };
      const hang = (c, L, H) => {
        for (let i = 0; i < n; i++) {
          c.fillStyle = css(tone(i % 2 ? col2 : col, -0.06));
          c.beginPath();
          c.rect((L * i) / n, -H, L / n, H * 0.5);
          c.arc((L * (i + 0.5)) / n, -H * 0.52, L / n / 2, 0, Math.PI);
          c.fill();
        }
      };
      return add([a0, b, c0 - 0.1, a1, b + out, c1], c => {
        for (const [a, s] of [
          [a0, 1],
          [a1, -1],
        ])
          K.face(c, side(a, s)[0], [0, s * out, 0], [0, 0, c1 - c0], tone(col2, -0.12), null, side(a, s));
        K.face(c, [a0, b + out, c0], L0, [0, -out, c1 - c0], col2, stripes);
        K.face(c, [a0, b + out, c0 - 0.14], L0, [0, 0, 0.14], null, hang);
      });
    };
    K.post = (a, b, c0, c1, r, col) => K.tube(a, b, r, r, c0, c1, col);
    // Paint everything from the back to the front. With glow, only what shines in the dark is left: all else rubs out what is behind it.
    K.paint = function (c, glow) {
      c.glow = !!glow;
      if (glow) c.globalCompositeOperation = 'destination-out';
      const n = items.length,
        seen = new Uint8Array(n),
        out = [],
        E = 0.011;
      for (const i of items) i.k = (i.u0 + i.u1 + i.v0 + i.v1) / 2 + i.c1 * 0.8;
      items.sort((i, j) => i.k - j.k);
      const meet = (i, j) => i.u0 - i.v1 < j.u1 - j.v0 && j.u0 - j.v1 < i.u1 - i.v0; // side by side on the screen, order is of no matter
      const behind = (i, j) => i.u1 <= j.u0 + E || i.v1 <= j.v0 + E || i.c1 <= j.c0 + E;
      const go = k => {
        if (seen[k]) return;
        seen[k] = 1;
        for (let m = 0; m < n; m++)
          if (m !== k && !seen[m] && meet(items[m], items[k]) && behind(items[m], items[k]) && !behind(items[k], items[m])) go(m);
        out.push(items[k]);
      };
      for (let k = 0; k < n; k++) go(k);
      for (const i of out) i.draw(c);
      c.glow = false;
      c.globalCompositeOperation = 'source-over';
    };
    return K;
  }
  art.Kit = Kit;

  /* ---------- things to draw on walls and roofs, as on paper: x to the right, y up is negative ---------- */
  const rect = (c, x, y, w, h, col) => {
    c.fillStyle = typeof col === 'string' ? col : css(col);
    c.fillRect(x, y - h, w, h);
  };
  const lit = (c, draw) => {
    c.globalCompositeOperation = 'source-over';
    draw();
    c.globalCompositeOperation = 'destination-out';
  };
  const shine = (c, draw) => (c.glow ? lit(c, draw) : draw());
  // An opening w wide and h high standing on y, with a round top if arch is set; m makes it larger all round.
  const hole = (c, x, y, w, h, arch, m) => {
    const r = arch ? w / 2 : 0;
    c.beginPath();
    c.moveTo(x - m, y + (y ? m : 0));
    if (r) {
      c.lineTo(x - m, y - h + r);
      c.ellipse(x + w / 2, y - h + r, w / 2 + m, r + m, 0, Math.PI, 0);
    } else {
      c.lineTo(x - m, y - h - m);
      c.lineTo(x + w + m, y - h - m);
    }
    c.lineTo(x + w + m, y + (y ? m : 0));
    c.closePath();
  };
  function win(c, x, y, w, h, o) {
    o = o || {};
    const fr = o.frame || '#fffaf0',
      A = o.arch;
    if (c.glow)
      lit(c, () => {
        hole(c, x, y, w, h, A, 0);
        c.fillStyle = '#ffdf8a';
        c.fill();
      });
    else {
      hole(c, x, y, w, h, A, 1.7);
      c.fillStyle = css(fr);
      c.fill();
      hole(c, x, y, w, h, A, 0);
      c.fillStyle = '#4f9fc9';
      c.fill();
      c.save();
      hole(c, x, y, w, h, A, 0);
      c.clip();
      poly(c, [x, y - h, x + w * 0.8, y - h, x, y - h * 0.2], '#9bd8f0');
      poly(c, [x + w * 0.95, y - h, x + w * 1.15, y - h, x + w * 0.1, y, x - w * 0.1, y], 'rgba(255,255,255,.5)');
      rect(c, x, y - h + 1.6, w, 1.6, 'rgba(20,30,70,.3)');
      c.restore();
      if (o.blind) rect(c, x, y - h * 0.68, w, h * 0.32, o.blind);
    }
    c.fillStyle = css(fr);
    if (o.bars !== 0) {
      c.fillRect(x + w / 2 - 0.6, y - h, 1.2, h);
      c.fillRect(x, y - h * 0.52, w, 1.2);
    }
    if (!c.glow && o.sill !== 0) {
      rect(c, x - 2.8, y + 3.4, w + 5.6, 2.2, fr);
      rect(c, x - 2.8, y + 4.6, w + 5.6, 1.2, 'rgba(26,20,72,.25)');
    }
    if (o.box) blooms(c, x - 2, y + 4, w + 4);
  }
  const blooms = (c, x, y, w) => {
    rect(c, x, y + 2, w, 4.4, '#a5623a');
    const cols = ['#ff5f7f', '#ffd23f', '#ffffff', '#ff8fbb'];
    for (let i = 0; i * 3 < w; i++) oval(c, x + 1.5 + i * 3, y - 2, 2.4, 2.2, '#4fa845');
    for (let i = 0; i * 3 < w; i++) oval(c, x + 1.5 + i * 3, y - 3.2 - (i % 2) * 1.3, 1.6, 1.6, cols[i % 4]);
  };
  function door(c, x, w, h, col, o) {
    o = o || {};
    hole(c, x, 0, w, h, o.arch, 2);
    c.fillStyle = css(o.frame || '#fffaf0');
    c.fill();
    hole(c, x, 0, w, h, o.arch, 0);
    c.fillStyle = css(col);
    c.fill();
    const n = o.two ? 2 : 1,
      b = w / n;
    for (let i = 0; i < n; i++) {
      const a = x + b * i;
      if (o.glass) win(c, a + b * 0.2, -h * 0.4, b * 0.6, h * 0.4, { frame: tone(col, 0.25), bars: 0, sill: 0 });
      else {
        rect(c, a + b * 0.2, -h * 0.5, b * 0.6, h * 0.32, T(col, -0.24));
        rect(c, a + b * 0.2, -h * 0.5, b * 0.6 - 1, h * 0.32 - 1, T(col, -0.08));
      }
      rect(c, a + b * 0.2, -h * 0.08, b * 0.6, h * 0.25, T(col, -0.24));
      rect(c, a + b * 0.2, -h * 0.08, b * 0.6 - 1, h * 0.25 - 1, T(col, -0.08));
      oval(c, o.two ? x + w / 2 + (i ? 2 : -2) : x + w * 0.84, -h * 0.42, 1.2, 1.2, '#ffd23f');
      if (i) rect(c, x + w / 2 - 0.4, 0, 0.8, h, T(col, -0.4));
    }
    if (!c.glow && !o.arch) rect(c, x, -h + 1.8, w, 1.8, 'rgba(20,16,50,.28)');
  }
  function sign(c, text, x, y, w, h, bg, fg, o) {
    o = o || {};
    const r = o.r === undefined ? 2 : o.r;
    c.save();
    c.translate(x + w / 2, y - h / 2);
    if (o.tilt) c.rotate(o.tilt);
    round(c, -w / 2 - 1.2, -h / 2 - 1, w + 2.4, h + 2.8, r);
    c.fillStyle = T(bg, -0.4);
    c.fill();
    round(c, -w / 2, -h / 2, w, h, r);
    c.fillStyle = css(bg);
    c.fill();
    let s = h * 0.82;
    const f = () => {
      c.font = `800 ${s}px Grandstander, "Trebuchet MS", sans-serif`;
    };
    f();
    const m = c.measureText(text).width;
    if (m > w * 0.9) {
      s *= (w * 0.9) / m;
      f();
    }
    c.fillStyle = css(fg || '#fff');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 0, h * 0.07);
    c.restore();
  }
  const boards = (col, step) => (c, L, H) => {
    for (let y = step; y < H; y += step) {
      rect(c, 0, -y + 0.5, L, 0.9, css(tone(col, -0.34), 0.55));
      rect(c, 0, -y + 1.5, L, 0.8, css(tone(col, 0.5), 0.45));
    }
  };
  const bricks = (col, k) => (c, L, H) => {
    const r = GT.rng((L * 7 + H * 13) | 0);
    for (let y = 0, j = 0; y < H; y += 3.6, j++) {
      rect(c, 0, -y, L, 0.6, css(tone(col, -0.28), 0.4));
      for (let x = (j % 2) * 4; x < L; x += 8) if (r() < (k || 0.16)) rect(c, x, -y - 0.5, 7.4, 3.1, css(tone(col, r() < 0.5 ? 0.24 : -0.2), 0.7));
    }
  };
  const shingle = col => (c, L, H) => {
    const r = GT.rng((L * 11 + H * 3) | 0);
    for (let y = 0, j = 0; y < H + 4; y += 5, j++) {
      for (let x = -(j % 2) * 3.4; x < L; x += 6.8) {
        const q = r();
        if (q < 0.34) rect(c, x, -y, 6.8, 5, css(tone(col, q < 0.17 ? 0.2 : -0.16), 0.75));
      }
      c.strokeStyle = css(tone(col, -0.42), 0.6);
      c.lineWidth = 1;
      c.beginPath();
      for (let x = -(j % 2) * 3.4; x < L; x += 6.8) {
        c.moveTo(x, -y - 1.6);
        c.quadraticCurveTo(x + 3.4, -y + 1.6, x + 6.8, -y - 1.6);
      }
      c.stroke();
    }
    rect(c, 0, -H + 3, L, 3.4, T(col, 0.26));
    rect(c, 0, -H + 4, L, 1, css(tone(col, -0.4), 0.5));
  };
  const sheets = (col, patch) => (c, L, H) => {
    for (let x = 0; x < L; x += 3.6) {
      rect(c, x, 0, 1.2, H, css(tone(col, -0.3), 0.55));
      rect(c, x + 1.6, 0, 0.8, H, css(tone(col, 0.3), 0.4));
    }
    for (const [x, y, w, h, k] of patch || []) {
      rect(c, L * x, -H * y, w, h, k);
      for (const u of [1, w - 2]) for (const v of [2, h - 2]) rect(c, L * x + u, -H * y - v, 1, 1, 'rgba(0,0,0,.3)');
    }
  };
  const thatch = col => (c, L, H) => {
    const r = GT.rng((L * 5) | 0);
    for (let i = 0; i < (L * H) / 12; i++) {
      const x = r() * L,
        y = -r() * H;
      line(c, [x, y, x + r.range(-1, 1), y + 5], 0.9, css(tone(col, r() < 0.5 ? 0.35 : -0.35), 0.6));
    }
    rect(c, 0, -H + 6, L, 7, T(col, -0.18));
    for (let x = 0; x < L; x += 6) line(c, [x, -H + 1, x + 3, -H + 5, x + 6, -H + 1], 1, T(col, 0.35));
  };
  const both =
    (...f) =>
    (c, L, H) => {
      for (const g of f) g(c, L, H);
    };
  const row = (n, w, h, y, o) => (c, L) => {
    for (let i = 0; i < n; i++) win(c, (L * (i + 0.5)) / n - w / 2, y, w, h, o);
  };
  const eaves = (c, L, H) => rect(c, 0, -H + 5, L, 5, 'rgba(26,20,72,.2)'); // shade under a roof
  // The club's badge, about h high.
  const badge = (c, x, y, h) => {
    if (c.glow) return;
    if (!GT.drawBadge) {
      oval(c, x, y, h * 0.4, h * 0.45, css(A()));
      oval(c, x, y, h * 0.26, h * 0.3, css(B2()));
      return;
    }
    c.save();
    c.translate(x, y);
    GT.drawBadge(c, art.club(), h * 0.9);
    c.restore();
  };
  const clock = (c, x, y, r) => {
    oval(c, x, y, r + 1.6, r + 1.6, '#c99a2e');
    shine(c, () => oval(c, x, y, r, r, c.glow ? '#fff1c4' : '#fffdf4'));
    line(c, [x, y, x, y - r * 0.7], 1.2, '#2a2430');
    line(c, [x, y, x + r * 0.5, y + r * 0.25], 1.2, '#2a2430');
  };

  /* ---------- small furniture shared by several buildings ---------- */
  const topiary = (K, a, b, k) => {
    k = k || 1;
    K.tube(a, b, 0.1 * k, 0.14 * k, 0, 0.22 * k, '#c96f45', { top: '#5a3a28' });
    K.thing(a, b, 0.22 * k, 0.12, 0.6, (c, x, y) => {
      line(c, [x, y, x, y - 8 * k], 2 * k, '#7a5236');
      for (const [dy, r] of [
        [-11, 7.5],
        [-21, 5.2],
      ]) {
        oval(c, x, y + dy * k, r * k, r * k, T('#4c9f48', -0.3));
        oval(c, x - 0.8 * k, y + (dy - 1) * k, r * k * 0.86, r * k * 0.86, '#4c9f48');
        oval(c, x - r * 0.3 * k, y + (dy - r * 0.35) * k, r * k * 0.45, r * k * 0.4, T('#4c9f48', 0.28));
      }
    });
  };
  const lamp = (K, a, b, h) => {
    const H = (h || 1.15) * U;
    K.lamps = (K.lamps || 0) + 1;
    K.thing(a, b, 0, 0.06, h || 1.15, (c, x, y) => {
      oval(c, x, y, 3.4, 1.7, '#2f3742');
      line(c, [x, y, x, y - H], 2, '#3b4450');
      shine(c, () => oval(c, x, y - H - 2.6, 3.8, 4.4, '#fff1bd'));
      poly(c, [x - 4.4, y - H - 5.6, x + 4.4, y - H - 5.6, x, y - H - 9.4], '#3b4450');
    });
  };
  const barrel = (K, a, b) =>
    K.tube(a, b, 0.13, 0.13, 0, 0.36, '#9a6a3f', {
      decor: (c, x, y, R) => {
        c.strokeStyle = '#5a6570';
        c.lineWidth = 1.4;
        for (const k of [4, 10]) {
          c.beginPath();
          c.ellipse(x, y - k, R, R / 2, 0, 0, Math.PI);
          c.stroke();
        }
      },
      top: '#4a7fa5',
    });
  const bin = (K, a, b) =>
    K.tube(a, b, 0.09, 0.11, 0, 0.34, '#3d8b4f', { top: '#1f3a28', decor: (c, x, y, R) => rect(c, x - R * 0.8, y - 4, R * 0.9, 4, '#fffaf0') });
  const clubsIn = (K, a, b, da, db, col) =>
    K.toy(a, b, 0, 0.12, 0.7, da, db, t => {
      t.rod([0, 0, 0.05], [-0.1, 0, 0.5], 0.17, col);
      for (const s of [-0.04, 0.03, 0.07]) {
        t.rod([-0.1, s, 0.5], [-0.13, s * 1.6, 0.68], 0.022, '#59616b', { thin: true });
        t.ball([-0.11, s * 1.6, 0.69], 0.035, '#c9d1d8');
      }
    });
  const parasol = (K, a, b, c1, c2) => {
    for (const s of [-1, 1])
      K.toy(a + s * 0.24, b + 0.02, 0, 0.07, 0.4, -s, 0, t => {
        t.box([-0.07, -0.08, 0.16], [0.07, 0.08, 0.2], '#fffaf0');
        t.box([-0.09, -0.08, 0.2], [-0.06, 0.08, 0.38], '#fffaf0', { bias: -0.03 });
        t.rod([0, 0, 0], [0, 0, 0.16], 0.03, '#8c9aa5');
      });
    K.thing(a, b, 0, 0.16, 1.1, (c, x, y) => {
      line(c, [x, y, x, y - 42], 2, '#e6d6b2');
      oval(c, x, y - 11, 8.6, 4.3, T('#f3ead8', -0.3));
      oval(c, x, y - 12.4, 8.6, 4.3, '#fffaf0');
      oval(c, x - 3, y - 14, 1.6, 1.9, '#ff8f5a');
      oval(c, x + 3, y - 12.6, 2, 1.1, '#8fd6f5');
      const n = 8,
        P = i => [x + Math.cos((i / n) * TAU) * 17, y - 35 + Math.sin((i / n) * TAU) * 8];
      oval(c, x, y - 34, 16.5, 7.6, T(c1, -0.5));
      for (let k = 0; k < n; k++) {
        const i = (k + 5) % n;
        poly(c, [x, y - 46, ...P(i), ...P(i + 1)], T(i % 2 ? c1 : c2, Math.cos(((i + 0.5) / n) * TAU) < 0 ? 0.06 : -0.16));
      }
      oval(c, x, y - 46.4, 1.4, 1.4, '#e6d6b2');
    });
  };
  function bench(t) {
    t.box([-0.1, -0.38, 0.16], [0.14, 0.38, 0.22], '#c98a52');
    t.box([-0.16, -0.38, 0.26], [-0.11, 0.38, 0.36], '#c98a52', { bias: -0.05 });
    t.box([-0.17, -0.38, 0.4], [-0.12, 0.38, 0.5], '#d79a60', { bias: -0.05 });
    for (const s of [-0.3, 0.3]) {
      t.rod([0.08, s, 0], [0.08, s, 0.16], 0.05, '#4a525c');
      t.rod([-0.14, s, 0], [-0.15, s, 0.46], 0.05, '#4a525c', { bias: -0.06 });
    }
  }
  function rail(K, c, p, q, h, col) {
    const P = (t, z) => K.at(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + z),
      n = Math.round(GT.dist(p[0], p[1], q[0], q[1]) * 5);
    for (let i = 0; i <= n; i++) line(c, [...P(i / n, 0), ...P(i / n, h)], 1, T(col, -0.12));
    line(c, [...P(0, h), ...P(1, h)], 2.2, css(col));
  }

  /* ---------- things that move ---------- */
  // env: {side: 1 or -1 (which way the wind blows on the screen), wx (-1 to 1), blow (0 to 1), still (no movement wanted), dark (0 to 1), open}.
  function waving(c, x, y, w, h, col, t, env) {
    const s = env.side,
      k = env.blow,
      n = 6,
      P = i => {
        const q = i / n;
        return [x + s * w * q * (0.35 + 0.65 * k), y + (1 - k) * h * 0.9 * q + (env.still ? 0 : Math.sin(t * (3 + k * 5) - q * 5) * 1.6 * q)];
      };
    c.beginPath();
    c.moveTo(x, y);
    for (let i = 0; i <= n; i++) c.lineTo(...P(i));
    for (let i = n; i >= 0; i--) {
      const p = P(i);
      c.lineTo(p[0], p[1] + h);
    }
    c.closePath();
    c.fillStyle = css(col);
    c.fill();
    c.strokeStyle = T(col, -0.35);
    c.lineWidth = 0.8;
    c.stroke();
    const m = P(3);
    poly(c, [m[0], m[1], ...P(4), P(4)[0], P(4)[1] + h, m[0], m[1] + h], 'rgba(255,255,255,.22)');
    return P;
  }
  art.waving = waving;
  const flagLive = (a, b, c0, col, w, h) => (c, K, t, env) => {
    const [x, y] = K.at(a, b, c0);
    waving(c, x, y, w || 19, h || 12, typeof col === 'function' ? col() : col, t, env);
  };
  const smoke = (a, b, c0) => (c, K, t, env) => {
    if (env.still || env.plain) return;
    const [x, y] = K.at(a, b, c0);
    for (let i = 0; i < 5; i++) {
      const q = (t * 0.16 + i / 5) % 1;
      oval(c, x + q * 20 * env.wx + Math.sin(q * 7 + i) * 2, y - q * 28, 2 + q * 6, 1.8 + q * 5, `rgba(255,255,255,${((1 - q) * 0.55).toFixed(2)})`);
    }
  };
  const all =
    (...f) =>
    (c, K, t, env) => {
      for (const g of f) g(c, K, t, env);
    };

  // Lent to other files that draw buildings, such as markart.js.
  art.kit = { rect, lit, shine, hole, win, door, sign, boards, bricks, shingle, both, row, eaves, lamp, badge, smoke, flagLive, all };

  /* ---------- the clubhouse, from an old shed to something with a dome ---------- */
  const B = (art.BUILDINGS = {});
  const whole = (w, d, tall, draw, live, ground) => ({ ground, parts: [{ box: [0, 0, w, d], tall, draw, live }] });
  /* ---------- the clubhouse as its owner likes it (house.js) ---------- */
  let H = null; // the style being drawn
  const PLAIN = { food: 0, seat: 0, wall: 0, roof: 0, decor: [], stars: 0 };
  const styleNow = () => (GT.W && GT.house ? Object.assign({}, GT.house(GT.W), { stars: GT.W.stars, club: A() + B2() }) : PLAIN);
  // Everything about the style that can be seen, in a few letters. The pictures are kept under this name.
  GT.houseLook = W => {
    const q = GT.house(W);
    return `${q.wall}${q.roof}${q.food}${q.seat}${W.stars}${Object.keys(GT.DECOR).map(k => (q.decor.includes(k) ? 1 : 0)).join('')}`;
  };
  const wallCol = (col, k) => (H && H.wall ? tone(GT.WALLS[H.wall][1], k || 0) : col);
  const roofCol = (col, k) => (H && H.roof ? tone(GT.ROOFS[H.roof][1], k || 0) : col);
  const BLOOM = ['#ff6f91', '#ffd23f', '#ffffff', '#c78bff', '#ff8f5a'];
  const tub = (K, a, b, n) =>
    K.tube(a, b, 0.13, 0.16, 0, 0.2, '#c96f45', {
      top: '#4c9f48',
      lid: (c, x, y, r) => {
        oval(c, x, y - 3, r * 1.15, r * 0.8, T('#4c9f48', -0.15));
        for (let i = 0; i < 11; i++) oval(c, x + Math.cos(i * 2.4 + n) * r * 0.85, y - 4 + Math.sin(i * 2.4 + n) * r * 0.5 - (i % 3) * 1.4, 2.5, 2.4, BLOOM[(i + n) % 5]);
      },
    });
  // The board by the door: a star of gold for each star of the club.
  const starBoard = (K, a, b, n) =>
    K.thing(a, b, 0, 0.12, 0.8, (c, x, y) => {
      for (const s of [-13, 13]) line(c, [x + s, y, x + s, y - 24], 2.4, '#7a5236');
      poly(c, [x - 20, y - 32, x + 20, y - 32, x + 20, y - 16, x - 20, y - 16], '#c99a2e');
      poly(c, [x - 18.4, y - 30.4, x + 18.4, y - 30.4, x + 18.4, y - 17.6, x - 18.4, y - 17.6], '#1f4d3a');
      for (let i = 0; i < 5; i++) {
        const p = [];
        for (let k = 0; k < 10; k++) {
          const r = k % 2 ? 1.5 : 3.3,
            t = (k / 10) * TAU - Math.PI / 2;
          p.push(x - 14 + i * 7 + Math.cos(t) * r, y - 23.8 + Math.sin(t) * r);
        }
        poly(c, p, i < n ? '#ffd23f' : '#3b6b57');
      }
    });
  const menuBoard = (K, a, b, n) =>
    K.thing(a, b, 0, 0.1, 0.6, (c, x, y) => {
      poly(c, [x - 8, y, x + 8, y, x + 6, y - 22, x - 6, y - 22], '#8a5f42');
      poly(c, [x - 6, y - 3, x + 6, y - 3, x + 4.6, y - 20, x - 4.6, y - 20], '#2a3338');
      for (let i = 0; i < 2 + n; i++) line(c, [x - 3.6, y - 17 + i * 3.4, x + 1.5 + (i % 2) * 2, y - 17 + i * 3.4], 1, i ? '#f4f1e8' : '#ffd23f');
    });
  const goose = (K, a, b) => {
    K.box([a - 0.16, b - 0.16, 0], [a + 0.16, b + 0.16, 0.42], '#e9e2d2', { all: (c, L, H2) => rect(c, 2, -H2 + 5, L - 4, 5, '#c99a2e') });
    K.thing(a, b, 0.42, 0.14, 0.9, (c, x, y) => {
      const gold = '#f2b632',
        dark = T(gold, -0.25);
      line(c, [x - 2, y, x - 2, y - 5], 1.6, dark);
      line(c, [x + 2, y, x + 2, y - 5], 1.6, dark);
      poly(c, [x - 13, y - 13, x - 6, y - 12, x - 6, y - 7], dark);
      oval(c, x, y - 9, 9, 6, gold);
      oval(c, x - 1, y - 9.6, 5.6, 3.4, dark);
      line(c, [x + 6, y - 11, x + 8, y - 17, x + 6.5, y - 23], 3.6, gold);
      oval(c, x + 7.4, y - 24, 3.6, 3, gold);
      poly(c, [x + 10, y - 25, x + 15, y - 23.4, x + 10, y - 22.4], '#e07a2a');
      oval(c, x + 8.4, y - 24.8, 0.8, 0.8, '#2a2430');
      oval(c, x - 2, y - 12, 2.4, 1, '#fff3b8');
    });
  };
  // A line of little flags or lights between two poles along the front.
  const string = (K, b, z, flags, lights) => {
    const X = [0.12, 1.72, 3.28, 4.88];
    for (const a of X) K.post(a, b, 0, z, 0.024, '#fffaf0');
    for (let s = 0; s < 3; s++)
      K.add([X[s], b - 0.01, z - 0.4, X[s + 1], b + 0.01, z], c => {
        const at = t => K.at(X[s] + (X[s + 1] - X[s]) * t, b, z - Math.sin(t * Math.PI) * 0.2),
          P = [];
        for (let i = 0; i <= 10; i++) P.push(...at(i / 10));
        line(c, P, 1, '#5a4632');
        if (flags)
          for (let i = 0; i < 9; i++) {
            const p = at((i + 0.55) / 9.6),
              q = at((i + 1.35) / 9.6);
            poly(c, [p[0], p[1], q[0], q[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 9], [A(), '#ffffff', B2()][i % 3]);
          }
        if (lights)
          for (let i = 0; i < 6; i++) {
            const p = at((i + 0.5) / 6);
            shine(c, () => oval(c, p[0], p[1] + 3, 2.6, 3, '#fff1bd'));
          }
      });
  };
  // Tables fill the front as the rooms get better: [a, b] for each clubhouse, clear of the door.
  const TABLES = [[], [[0.5, 3.72], [2.05, 3.8], [4.72, 3.35]], [[1.55, 3.3], [3.45, 3.3], [2.5, 3.86]], [[0.3, 3.8], [4.7, 3.8], [1.5, 3.86]]]; // prettier-ignore
  function dress(K, lvl) {
    if (!H) return;
    const has = k => H.decor.includes(k),
      front = 3.93;
    if (H.stars) starBoard(K, 1.42, front, H.stars);
    if (H.food) menuBoard(K, 3.62, front, H.food);
    for (const [i, [a, b]] of TABLES[lvl].slice(0, lvl === 2 ? 0 : H.seat).entries()) parasol(K, a, b, i % 2 ? B2() : A(), '#ffffff');
    if (lvl === 2) for (let i = 0; i < H.seat; i++) parasol(K, [1.75, 3.25, 0.45][i], [3.72, 3.72, 3.86][i], i % 2 ? B2() : A(), '#ffffff');
    if (has('flowers')) for (const [i, a] of [0.2, 0.75, 1.02, 4.0, 4.28, 4.8].entries()) tub(K, a, front, i);
    if (has('hedges'))
      for (const [p, q] of [
        [[0.04, 0.2, 0], [0.2, 3.1, 0.3]],
        [[4.8, 0.2, 0], [4.96, 3.1, 0.3]],
        [[0.04, 0.04, 0], [4.96, 0.2, 0.3]],
      ]) K.box(p, q, '#4c9f48', { all: (c, L, H2) => { for (let x = 3; x < L; x += 6) oval(c, x, -H2 * 0.5 + (x % 4) - 2, 2.2, 1.8, T('#4c9f48', (x % 5) / 12 - 0.12)); } }); // prettier-ignore
    if (has('goose')) goose(K, 2.02, 3.86);
    if (has('bunting') || has('lanterns')) string(K, 3.97, 1.5 + lvl * 0.12, has('bunting'), has('lanterns'));
  }
  const CLUB = [
    () =>
      whole(
        5,
        4,
        3,
        K => {
          const wood = '#b98d60';
          K.warp = (a, b, c) => [a + c * 0.13, b, c * (1 + Math.sin(a * 2.2) * 0.05)];
          const plank = (c, L, H) => {
            boards(wood, 5.6)(c, L, H);
            for (const [x, y, w, k] of [
              [0.1, 0.2, 14, 0.2],
              [0.55, 0.62, 20, -0.16],
              [0.3, 0.84, 12, 0.24],
              [0.7, 0.06, 16, -0.12],
            ])
              rect(c, L * x, -H * y, w, 5, T(wood, k));
            eaves(c, L, H);
          };
          K.box([1, 0.9, 0], [3.9, 2.8, 1.3], wood, {
            front: (c, L, H) => {
              plank(c, L, H);
              c.save();
              c.translate(L * 0.42, 0);
              c.rotate(-0.03);
              door(c, 0, 21, 41, '#4b8f8c', { frame: '#8c6440' });
              c.restore();
              win(c, L * 0.12, -16, 18, 17, { frame: '#efe3c6' });
              line(c, [L * 0.12 + 2, -31, L * 0.12 + 9, -23, L * 0.12 + 7, -18], 0.9, '#fff');
              win(c, L * 0.74, -15, 17, 18, { frame: '#efe3c6' });
              rect(c, L * 0.74 - 3, -19, 24, 4, T(wood, 0.28));
            },
            side: (c, L, H) => {
              plank(c, L, H);
              win(c, L * 0.38, -16, 16, 16, { frame: '#efe3c6' });
            },
            back: (c, L, H) => {
              plank(c, L, H);
              sign(c, 'NOT THE DOOR', L * 0.3, -18, 44, 9, '#efe3c6', '#7a4b30', { tilt: 0.05 });
            },
          });
          K.gable(1, 0.9, 3.9, 2.8, 1.3, 0.8, 'a', 0.17, '#c4694a', {
            wall: wood,
            end: boards(wood, 5.6),
            edge: '#8c6440',
            tiles: sheets('#c4694a', [
              [0.12, 0.25, 16, 13, '#8fa3ad'],
              [0.62, 0.45, 13, 15, '#d9a052'],
              [0.42, 0.06, 12, 10, '#7f9aa5'],
            ]),
          });
          K.add([1.6, 2.97, 1, 3.3, 3, 1.3], c =>
            K.face(c, [1.62, 3, 1.02], [1.6, 0, -0.1], [0, 0, 0.3], null, (g, L) => {
              for (const x of [5, L - 5]) line(g, [x, -11, x, -19], 0.9, '#5a4632');
              sign(g, 'CLUB HOWSE', 0, 0, L, 12, '#fff3d0', '#b3412f', { r: 1 });
              badge(g, L + 9, -5, 15);
            }),
          );
          K.warp = null;
          K.thing(3.4, 1.5, 1.62, 0.1, 1.1, (c, x, y) => {
            line(c, [x, y, x, y - 14, x + 3, y - 21, x, y - 30], 5, '#59656f');
            line(c, [x - 1, y, x - 1, y - 14, x + 2, y - 21, x - 1, y - 30], 1.6, '#9aa9b3');
            poly(c, [x - 7, y - 31, x + 7, y - 31, x, y - 37], '#6d7a85');
          });
          barrel(K, 4.25, 2.55);
          clubsIn(K, 0.78, 3.1, 0, 1, '#c8503f');
          K.toy(4.1, 3.3, 0, 0.35, 0.5, -0.5, 1, t => {
            t.box([-0.24, -0.2, 0.14], [0.2, 0.2, 0.2], '#e0605a');
            t.box([-0.3, -0.2, 0.18], [-0.22, 0.2, 0.52], '#e0605a');
            for (const s of [-0.18, 0.18]) for (const f of [-0.22, 0.16]) t.rod([f, s, 0], [f, s, 0.15], 0.04, '#e9e2d2');
          });
          K.tube(0.6, 1.6, 0.2, 0.27, 0, 0.22, '#e8edf0', {
            top: '#6b4a34',
            lid: (c, x, y, r) => {
              for (let i = 0; i < 9; i++)
                oval(
                  c,
                  x + Math.cos(i * 2.4) * r * 0.6,
                  y - 3 + Math.sin(i * 2.4) * r * 0.3 - (i % 3),
                  2.4,
                  2.4,
                  ['#ff6f91', '#ffd23f', '#ffffff'][i % 3],
                );
            },
          });
        },
        smoke(3.4, 1.5, 2.5),
        G => {
          G.dots(0.4, 3.2, 4, 0.7, 34, '#b99a6b', 1.6);
        },
      ),
    () =>
      whole(
        5,
        4,
        3.4,
        K => {
          const wall = wallCol('#fff4dc'),
            roof = roofCol('#e8604c'),
            clap = both(boards(wall, 5), eaves);
          K.box([0.5, 0.6, 0], [4.5, 2.7, 1.5], wall, {
            front: both(clap, (c, L) => {
              for (const x of [0.06, 0.21, 0.69, 0.84]) win(c, L * x, -19, 16, 23, { box: 1 });
            }),
            side: both(clap, row(2, 17, 23, -19, { box: 1 })),
            back: both(clap, row(4, 16, 20, -20)),
          });
          K.box([0.42, 0.52, 0], [4.58, 2.78, 0.14], '#c9b9a0', { open: 1, all: bricks('#c9b9a0', 0.3) });
          K.gable(0.5, 0.6, 4.5, 2.7, 1.5, 1, 'a', 0.17, roof, { wall, end: both(clap, (c, L) => win(c, L / 2 - 6, -11, 12, 15, { arch: 1 })) });
          K.box([1.85, 2.7, 0.08], [3.15, 3.25, 1.52], wall, {
            front: both(clap, (c, L, H) => {
              door(c, L / 2 - 13, 26, 42, A(), { two: 1, glass: 1 });
              sign(c, 'CLUBHOUSE', 3, -H + 11, L - 6, 9.6, A(), '#ffffff');
            }),
            side: clap,
          });
          K.gable(1.85, 2.5, 3.15, 3.25, 1.52, 0.74, 'b', 0.15, roof, { wall, front: both(boards(wall, 5), (c, L) => badge(c, L / 2, -11, 17)) });
          for (const x of [0.55, 1.72, 3.28, 4.45]) K.post(x, 3.35, 0, 1.18, 0.04, '#ffffff');
          for (const [x0, x1] of [
            [0.4, 1.85],
            [3.15, 4.6],
          ])
            K.add([x0, 2.7, 1.1, x1, 3.45, 1.46], c => {
              for (const [x, s] of [
                [x0, 1],
                [x1, -1],
              ])
                K.face(
                  c,
                  [x, s > 0 ? 2.7 : 3.45, 1.18],
                  [0, s * 0.75, 0],
                  [0, 0, 0.26],
                  '#fffaf0',
                  null,
                  s > 0
                    ? [
                        [x, 2.7, 1.18],
                        [x, 2.7, 1.44],
                        [x, 3.45, 1.18],
                      ]
                    : [
                        [x, 3.45, 1.18],
                        [x, 2.7, 1.44],
                        [x, 2.7, 1.18],
                      ],
                );
              K.face(c, [x0, 3.45, 1.18], [x1 - x0, 0, 0], [0, -0.75, 0.26], tone(roof, 0.1), shingle(roof));
              K.face(c, [x0, 3.45, 1.1], [x1 - x0, 0, 0], [0, 0, 0.08], '#fffaf0');
            });
          K.box([3.75, 1.1, 1.8], [4.05, 1.4, 2.8], '#c9694f', { all: bricks('#c9694f', 0.3), top: '#5a4038' });
          K.box([1.95, 3.25, 0], [3.05, 3.5, 0.08], '#d8cbb4');
          topiary(K, 1.6, 3.62, 0.9);
          topiary(K, 3.4, 3.62, 0.9);
          K.toy(0.95, 3.1, 0, 0.3, 0.4, 0, 1, bench);
          parasol(K, 4.05, 3.7, '#0f7c78', '#ffffff');
          bin(K, 0.35, 3.6);
          lamp(K, 2.9, 3.75, 1);
        },
        smoke(3.9, 1.25, 2.84),
      ),
    () =>
      whole(
        5,
        4,
        5.1,
        K => {
          const wall = wallCol('#fdeccb'),
            trim = '#ffffff',
            roof = roofCol('#1f8c86'),
            c2 = 2.7,
            band = (c, L, H) => {
              rect(c, 0, -52, L, 3.6, '#fff');
              eaves(c, L, H);
            };
          K.box([0.4, 0.5, 0], [4.6, 2.7, c2], wall, {
            front: (c, L, H) => {
              band(c, L, H);
              row(6, 14, 24, -64, { arch: 1, box: 1 })(c, L);
              for (const x of [0.05, 0.2, 0.69, 0.84]) win(c, L * x, -13, 19, 27);
            },
            side: (c, L, H) => {
              band(c, L, H);
              row(3, 14, 24, -64, { arch: 1 })(c, L);
              row(3, 15, 25, -15)(c, L);
            },
            back: (c, L, H) => {
              band(c, L, H);
              row(6, 13, 23, -64)(c, L);
              row(5, 14, 23, -16)(c, L);
            },
          });
          K.box([0.32, 0.42, 0], [4.68, 2.78, 0.18], '#cbbba2', { open: 1, all: bricks('#cbbba2', 0.3) });
          K.hip(0.4, 0.5, 4.6, 2.7, c2, 0.85, 0.19, roof, { flat: 0.3, top: roofCol('#2aa39b', 0.12) });
          for (const a of [0.95, 4.05]) {
            K.box([a - 0.14, 1.45, c2 + 0.5], [a + 0.14, 1.73, 3.95], '#d98a5f', { all: bricks('#d98a5f', 0.3), top: '#5a4038' });
          }
          K.box([2, 1.1, c2 + 0.5], [3, 2.1, 4.1], wall, {
            all: (c, L, H) => {
              clock(c, L / 2, -H + 14, 8.5);
              win(c, L / 2 - 5, -H + 36, 10, 10, { arch: 1 });
              eaves(c, L, H);
            },
          });
          K.hip(2, 1.1, 3, 2.1, 4.1, 0.62, 0.15, roof);
          K.post(2.5, 1.6, 4.7, 5.1, 0.018, '#e9eef0');
          // The veranda, with a balcony on top.
          K.box([0.45, 2.7, 0], [4.55, 3.4, 0.1], '#d8b98a', { lid: boards('#d8b98a', 4.4), front: boards('#d8b98a', 4) });
          for (const x of [0.52, 1.35, 2.05, 2.95, 3.65, 4.48]) K.post(x, 3.32, 0.1, 1.3, 0.042, trim);
          K.box([0.42, 2.7, 1.3], [4.58, 3.44, 1.42], trim, { lid: boards('#efe0c0', 4) });
          for (const [p, q] of [
            [
              [0.45, 3.41, 1.42],
              [4.55, 3.41, 1.42],
            ],
            [
              [0.45, 2.72, 1.42],
              [0.45, 3.36, 1.42],
            ],
            [
              [4.55, 2.72, 1.42],
              [4.55, 3.36, 1.42],
            ],
          ])
            K.add([p[0] - 0.02, p[1] - 0.02, 1.42, q[0] + 0.02, q[1] + 0.02, 1.7], c => rail(K, c, p, q, 0.28, trim));
          K.add([2.05, 2.7, 0.1, 2.95, 2.72, 1.25], c =>
            K.face(c, [2.08, 2.71, 0.1], [0.84, 0, 0], [0, 0, 1.15], wall, (g, L) => door(g, 4, L - 8, 42, A(), { two: 1, glass: 1 })),
          );
          K.box([2, 3.4, 0], [3, 3.66, 0.06], '#cbbba2');
          K.awning(2, 3, 3.44, 1.4, 1.16, 0.36, A(), B2());
          parasol(K, 0.85, 3.72, A(), '#ffffff');
          parasol(K, 4.2, 3.72, B2(), '#ffffff');
          topiary(K, 1.8, 3.68, 0.95);
          topiary(K, 3.2, 3.68, 0.95);
          lamp(K, 1.45, 3.75);
          lamp(K, 3.55, 3.75);
        },
        all(flagLive(2.5, 1.6, 5.08, A), smoke(0.95, 1.59, 4)),
        G => {
          G.bed(0.45, 3.86, 0.9, 0.12);
          G.bed(3.7, 3.86, 0.9, 0.12);
        },
      ),
    () =>
      whole(
        5,
        4,
        6.4,
        K => {
          const stone = wallCol('#f6e7c6'),
            roof = roofCol('#3f5f96'),
            gold = '#f2b632',
            c2 = 3,
            block = bricks(wallCol('#e9d6ae', -0.07), 0.12),
            wallS = n => (c, L, H) => {
              block(c, L, H);
              row(n, 13, 28, -70, { arch: 1 })(c, L);
              row(n, 14, 31, -17, { arch: 1 })(c, L);
              rect(c, 0, -57, L, 4, '#fff8e6');
              rect(c, 0, -54, L, 1.4, 'rgba(26,20,72,.2)');
              rect(c, 0, -H + 6, L, 6, '#fff8e6');
            };
          K.box([0.75, 0.45, 0], [4.25, 2.5, c2], stone, { front: wallS(6), side: wallS(3), back: wallS(6) });
          K.box([0.68, 0.38, 0], [4.32, 2.56, 0.2], '#d9c69c', { open: 1, all: bricks('#d9c69c', 0.3) });
          K.hip(0.75, 0.45, 4.25, 2.5, c2, 0.95, 0.17, roof, { flat: 0.34, top: roofCol('#5b7fb8', 0.14), edge: '#fff8e6' });
          for (const a of [1.25, 3.75])
            K.box([a - 0.13, 0.75, c2 + 0.4], [a + 0.13, 1.01, c2 + 1.35], '#d98a5f', { all: bricks('#d98a5f', 0.3), top: '#5a4038' });
          // Corner towers with domes.
          for (const a of [0.62, 4.38]) {
            K.tube(a, 2.5, 0.43, 0.43, 0, 3.4, stone, {
              decor: (c, x, y) => {
                for (const h of [18, 74]) for (const dx of [-13, 3]) win(c, x + dx, y - h, 9, 26, { arch: 1, bars: 0, sill: 0 });
                c.strokeStyle = '#fff8e6';
                for (const [h, w] of [
                  [56, 3.6],
                  [120, 3.6],
                  [132, 6],
                ]) {
                  c.lineWidth = w;
                  c.beginPath();
                  c.ellipse(x, y - h, 19.5, 9.7, 0, 0, Math.PI);
                  c.stroke();
                }
              },
            });
            K.dome(a, 2.5, 0.49, 3.4, 0.75, roof, [-0.6, 0, 0.6]);
            K.thing(a, 2.5, 4.13, 0.05, 0.4, (c, x, y) => {
              line(c, [x, y + 2, x, y - 12], 2, T(gold, -0.2));
              oval(c, x, y - 2, 3.6, 3.6, gold);
              oval(c, x - 1, y - 3, 1.3, 1.3, '#fff3b8');
            });
          }
          // The dome in the middle.
          K.tube(2.5, 1.45, 0.54, 0.54, c2 + 0.7, 4.6, stone, {
            decor: (c, x, y, R) => {
              for (const k of [-0.68, -0.2, 0.28]) win(c, x + R * k, y - 6, 8, 22, { arch: 1, bars: 0, sill: 0 });
            },
          });
          K.dome(2.5, 1.45, 0.6, 4.6, 0.85, gold, [-0.6, 0, 0.6]);
          K.tube(2.5, 1.45, 0.1, 0.08, 5.4, 5.62, stone);
          K.post(2.5, 1.45, 5.6, 6.2, 0.02, '#e9eef0');
          // The portico: steps, columns and a pediment.
          for (let i = 0; i < 3; i++) K.box([1.45, 2.56, i * 0.07], [3.55, 3.6 - i * 0.14, 0.07 + i * 0.07], '#fff3da');
          K.add([1.6, 2.5, 0.21, 3.4, 2.52, 2.3], c =>
            K.face(c, [1.6, 2.51, 0.21], [1.8, 0, 0], [0, 0, 2.1], stone, (g, L) => {
              door(g, L / 2 - 15, 30, 48, '#8c2f35', { two: 1, arch: 1, glass: 1, frame: gold });
              win(g, 6, -14, 11, 32, { arch: 1 });
              win(g, L - 17, -14, 11, 32, { arch: 1 });
            }),
          );
          for (const a of [1.62, 2.12, 2.88, 3.38]) {
            K.box([a - 0.09, 3.07, 0.21], [a + 0.09, 3.25, 0.3], '#fffaf0');
            K.post(a, 3.16, 0.3, 2.16, 0.065, '#fffaf0');
            K.box([a - 0.09, 3.07, 2.16], [a + 0.09, 3.25, 2.25], '#fffaf0');
          }
          K.box([1.48, 2.5, 2.25], [3.52, 3.3, 2.5], '#fff8e6', {
            front: (c, L, H) => {
              c.fillStyle = '#a5762a';
              c.font = '800 7px Grandstander, serif';
              c.textAlign = 'center';
              c.textBaseline = 'middle';
              c.fillText('FORE AND ABOVE', L / 2, -H / 2 + 0.6);
            },
          });
          K.gable(1.48, 2.78, 3.52, 3.3, 2.5, 0.6, 'b', 0.06, roof, { wall: '#fff8e6', front: (c, L) => badge(c, L / 2, -9.4, 17), edge: '#fffaf0' });
          K.add([2.25, 3.2, 0.2, 2.75, 3.95, 0.22], c => {
            for (const [b0, b1, z0, z1] of [
              [2.6, 3.3, 0.215, 0.215],
              [3.3, 3.6, 0.215, 0.01],
              [3.6, 3.98, 0.012, 0.012],
            ])
              poly(c, [...K.at(2.28, b0, z0), ...K.at(2.72, b0, z0), ...K.at(2.72, b1, z1), ...K.at(2.28, b1, z1)], '#d43c3c');
          });
          for (const a of [1.15, 3.85]) topiary(K, a, 3.5, 1.2);
          for (const a of [2.02, 2.98]) lamp(K, a, 3.85);
          for (const a of [0.4, 4.6]) topiary(K, a, 3.4, 0.95);
          parasol(K, 0.75, 3.72, '#3f5f96', '#ffffff');
          parasol(K, 4.25, 3.72, '#3f5f96', '#ffffff');
        },
        all(flagLive(2.5, 1.45, 6.18, A, 24, 14), smoke(1.25, 0.88, 4.4)),
        G => {
          G.poly([0.1, 3.3, 4.9, 3.3, 4.9, 3.98, 0.1, 3.98], '#eadfc6');
          G.bed(1.2, 3.72, 0.6, 0.22);
          G.bed(3.2, 3.72, 0.6, 0.22);
          G.bed(0.05, 0.1, 0.3, 2.6);
          G.bed(4.65, 0.1, 0.3, 2.6);
        },
      ),
  ];
  B.club = lvl => {
    lvl = GT.clamp(lvl, 0, 3);
    if (!lvl) return CLUB[0]();
    const style = styleNow(),
      p = CLUB[lvl]();
    // Parts are drawn when they are first seen, so each remembers the style it was made in.
    for (const q of p.parts)
      for (const k of ['draw', 'over']) {
        const paint = q[k];
        if (!paint) continue;
        q[k] = K => {
          H = style;
          try {
            paint(K);
            if (k === 'draw' && q === p.parts[0]) dress(K, lvl);
          } finally {
            H = null;
          }
        };
      }
    return p;
  };

  /* ---------- small places ---------- */
  B.snack = lvl =>
    whole(2, 1, 2.4, K => {
      const skirt = (c, L) => {
        for (let i = 0; i < L; i += 9) rect(c, i, 0, 4.5, 13, '#ff6f61');
      };
      K.box([0.18, 0.12, 0], [1.82, 0.72, 1.16], '#ffcf4a', {
        side: (c, L, H) => {
          skirt(c, L);
          eaves(c, L, H);
          sign(c, 'PIES', L / 2 - 9, -21, 18, 10, '#ff5a4f');
        },
        back: (c, L, H) => {
          skirt(c, L);
          door(c, L * 0.6, 16, 40, '#ff6f61');
          eaves(c, L, H);
        },
        top: '#fff3d0',
        front: (c, L, H) => {
          shine(c, () => rect(c, 6, -19, L - 12, 22, c.glow ? '#ffdf8a' : '#5a3a34'));
          rect(c, 6, -34, L - 12, 1.4, '#8a5a48');
          for (let i = 0; i < 9; i++) rect(c, 9 + i * 5.4, -35, 3, 4.6, ['#e8503f', '#5fbf4f', '#ffd23f', '#3aa7e0'][i % 4]);
          for (let i = 0; i < 4; i++) oval(c, 14 + i * 11, -22, 4, 2.4, '#d98a3d');
          rect(c, 3, -16, L - 6, 3.6, '#fffaf0');
          skirt(c, L);
        },
      });
      K.awning(0.14, 1.86, 0.72, 1.14, 0.94, 0.27, A(), B2());
      // The double one has a counter at each end and two sausage rolls on the roof.
      if (lvl) for (const a of [0.02, 1.68]) K.box([a, 0.3, 0], [a + 0.3, 0.98, 0.62], '#ff6f61', { top: '#fffaf0', front: (c, L, H) => rect(c, 0, -H + 3, L, 3, '#fffaf0') });
      for (const roll of lvl ? [0.52, 1.48] : [1]) K.toy(roll, 0.42, 1.16, 0.5, 0.75, 1, 0, t => {
        t.rod([-0.42, 0, 0.2], [0.42, 0, 0.2], 0.4, '#e2a04f');
        t.rod([-0.56, 0, 0.36], [0.56, 0, 0.36], 0.24, '#d2472f', { bias: 0.2 });
        for (let i = 0; i < 7; i++)
          t.rod([-0.42 + i * 0.12, i % 2 ? 0.06 : -0.06, 0.49], [-0.3 + i * 0.12, i % 2 ? -0.06 : 0.06, 0.49], 0.045, '#ffe06b', {
            bias: 0.4,
            thin: true,
            matt: true,
          });
        for (const f of [-0.3, 0.3]) t.rod([f, 0, 0], [f, 0, 0.1], 0.07, '#59616b', { bias: -0.2 });
      });
      K.box([0.2, 0.88, 0], [0.44, 0.94, 0.5], '#7a5236', {
        front: (c, L, H) => {
          rect(c, 1.4, -1.4, L - 2.8, H - 2.8, '#2f4a42');
          for (let i = 0; i < 4; i++) rect(c, 2.6, -5 - i * 3, L - 5.6 - (i % 2) * 2, 1, '#eafff4');
        },
      });
      bin(K, 1.85, 0.9);
    });
  B.toilet = () =>
    whole(1, 1, 2, K => {
      const tile = (c, L, H) => {
        rect(c, 0, 0, L, H * 0.42, '#ffffff');
        for (let x = 0; x < L; x += 5) rect(c, x, 0, 0.7, H * 0.42, 'rgba(80,140,170,.35)');
        for (let y = 0; y < H * 0.42; y += 5) rect(c, 0, -y, L, 0.7, 'rgba(80,140,170,.35)');
        eaves(c, L, H);
      };
      K.box([0.14, 0.16, 0], [0.86, 0.82, 1.24], '#8fd0e8', {
        front: (c, L, H) => {
          tile(c, L, H);
          door(c, L / 2 - 8.5, 17, 40, '#2f7fb0');
          c.fillStyle = '#ffe9a0';
          shine(c, () => {
            c.beginPath();
            c.arc(L / 2, -32, 3.6, 0.6, 5.2);
            c.arc(L / 2 + 2.3, -32.4, 3, 4.7, 1.1, true);
            c.fill();
          });
        },
        side: (c, L, H) => {
          tile(c, L, H);
          sign(c, 'WC', L / 2 - 8, -H + 20, 16, 11, '#2f7fb0');
        },
        back: (c, L, H) => {
          tile(c, L, H);
          win(c, L / 2 - 5, -31, 10, 7, { bars: 0 });
        },
      });
      K.hip(0.14, 0.16, 0.86, 0.82, 1.24, 0.42, 0.13, '#5f9fc4', { edge: '#ffffff' });
      K.post(0.68, 0.3, 1.45, 1.85, 0.035, '#8c9aa5');
    });
  B.bench = () =>
    whole(1, 1, 0.7, K => {
      K.toy(0.48, 0.45, 0, 0.42, 0.55, 0, 1, bench, 44);
      bin(K, 0.93, 0.35);
    });
  const SHED = [
    () =>
      whole(2, 2, 2.3, K => {
        const wall = '#6fa068',
          sh = both(sheets(wall), eaves);
        K.box([0.15, 0.15, 0], [1.75, 1.35, 1.3], wall, {
          side: (c, L, H) => {
            sh(c, L, H);
            win(c, L / 2 - 9, -17, 18, 15, { frame: '#efe3c6' });
          },
          back: sh,
          front: (c, L, H) => {
            sh(c, L, H);
            shine(c, () => rect(c, 13, 0, 34, 40, c.glow ? '#e8b45a' : '#2c3230'));
            rect(c, 13, 0, 34, 3, '#5a4a3a');
            oval(c, 30, -9, 9, 6, '#d43c2f');
            rect(c, 22, -4, 16, 7, '#e8503f');
            oval(c, 24, -3, 3, 3, '#1f2326');
            oval(c, 37, -3, 3, 3, '#1f2326');
            poly(c, [47, 0, 58, 3, 58, -38, 47, -40], T('#8c6440', 0.05));
            line(c, [48, -3, 57, -35], 1.4, '#5a4030');
            rect(c, 9, -40, 42, 2.4, '#5a4030');
            sign(c, 'GREENKEEPERS', 9, -43, 44, 7, '#fff3d0', '#3f5f3a');
          },
        });
        K.gable(0.15, 0.15, 1.75, 1.35, 1.3, 0.52, 'a', 0.13, '#9aa7ad', {
          wall,
          end: sheets(wall),
          edge: '#5f6b72',
          tiles: sheets('#9aa7ad', [[0.2, 0.3, 13, 10, '#c4694a']]),
        });
        K.toy(0.4, 1.72, 0, 0.22, 0.4, 1, 0.3, t => {
          t.box([-0.2, -0.14, 0.12], [0.16, 0.14, 0.26], '#3f8f6a', { top: '#5a3c28' });
          for (const s of [-0.12, 0.12]) t.rod([-0.18, s, 0.2], [-0.42, s, 0.26], 0.035, '#b07a45');
          t.rod([0.2, -0.03, 0.07], [0.2, 0.03, 0.07], 0.14, '#2f333b');
        });
        K.thing(1.84, 1.1, 0, 0.05, 1, (c, x, y) => {
          line(c, [x + 3, y, x - 4, y - 36], 1.6, '#b07a45');
          line(c, [x - 8, y - 36, x, y - 37], 2, '#5c6670');
        });
        K.box([1.32, 1.55, 0], [1.62, 1.8, 0.2], '#b98a58', { all: boards('#b98a58', 3) });
        K.thing(1.47, 1.67, 0.2, 0.08, 0.2, (c, x, y) => {
          oval(c, x, y - 4, 4.6, 4, '#c8443a');
          oval(c, x - 1.4, y - 5.4, 1.4, 1.2, '#ff9d8f');
          line(c, [x + 4, y - 4, x + 7, y - 7], 1.6, '#c8443a');
          oval(c, x, y - 8, 1.2, 1, '#8c2a24');
        });
      }),
    // A garage with two roller doors and a ride-on outside.
    () =>
      whole(2, 2, 2.6, K => {
        const brick = '#d08a66',
          wall = both(bricks(brick, 0.22), eaves),
          roll = (c, x, w, open) => {
            rect(c, x - 2, 0, w + 4, 41, '#fff4e2');
            shine(c, () => rect(c, x, 0, w, 39, c.glow ? '#ffd98a' : '#2c3230'));
            if (open) {
              rect(c, x, 0, w, 2.4, '#8c8378');
              rect(c, x + 3, -3, w - 6, 9, '#4a525c');
              oval(c, x + 7, -3, 3.4, 3.4, '#1f2326');
              oval(c, x + w - 7, -3, 3.4, 3.4, '#1f2326');
              rect(c, x + 5, -8, w - 10, 6, '#e8443a');
            }
            const h = open ? 13 : 39;
            rect(c, x, h - 39, w, h, '#7fa7a8');
            for (let y = 0; y < h; y += 3.6) rect(c, x, h - 39 - y, w, 0.9, 'rgba(20,40,50,.3)');
            if (!open) rect(c, x + w / 2 - 4, -5, 8, 1.6, '#3d454e');
          };
        K.box([0.12, 0.14, 0], [1.88, 1.3, 1.46], brick, {
          side: (c, L, H) => {
            wall(c, L, H);
            win(c, L / 2 - 10, -18, 20, 14, { frame: '#fff4e2' });
          },
          back: (c, L, H) => {
            wall(c, L, H);
            win(c, L * 0.2, -20, 15, 13, { frame: '#fff4e2' });
            win(c, L * 0.58, -20, 15, 13, { frame: '#fff4e2' });
          },
          front: (c, L, H) => {
            wall(c, L, H);
            roll(c, 6, 26, true);
            roll(c, L - 32, 26, false);
            sign(c, 'MOWER GARAGE', 9, -H + 14, L - 18, 8, A(), '#ffffff');
          },
        });
        K.gable(0.12, 0.14, 1.88, 1.3, 1.46, 0.55, 'a', 0.13, '#5f7f8c', {
          wall: brick,
          end: bricks(brick, 0.22),
          edge: '#fff4e2',
          tiles: sheets('#5f7f8c'),
        });
        K.tube(1.45, 0.6, 0.07, 0.07, 1.75, 2.2, '#8c9aa5', { top: '#3d454e' });
        K.toy(0.62, 1.68, 0, 0.3, 0.6, 1, 0.25, t => art.mowerParts(t, 1), 42);
        barrel(K, 1.74, 1.5);
        K.thing(1.42, 1.72, 0, 0.1, 0.4, (c, x, y) => {
          round(c, x - 6, y - 14, 12, 15, 2);
          c.fillStyle = '#e8443a';
          c.fill();
          rect(c, x - 3.4, y - 14, 6.8, 3, '#3d454e');
          rect(c, x - 4, y - 4.6, 8, 3.4, '#ffd23f');
        });
      }),
    // A red barn with a fleet in front.
    () =>
      whole(
        2,
        2,
        3.3,
        K => {
          const red = '#c9473c',
            white = '#fff6e6',
            wall = (c, L, H) => {
              for (let x = 0; x < L; x += 5) rect(c, x, 0, 0.9, H, css(tone(red, -0.35), 0.5));
              eaves(c, L, H);
            };
          K.box([0.1, 0.1, 0], [1.9, 1.34, 1.72], red, {
            side: (c, L, H) => {
              wall(c, L, H);
              win(c, L * 0.16, -24, 13, 14, { frame: white });
              win(c, L * 0.6, -24, 13, 14, { frame: white });
            },
            back: (c, L, H) => {
              wall(c, L, H);
              door(c, L * 0.38, 18, 40, '#8c2f2a', { frame: white });
            },
            front: (c, L, H) => {
              wall(c, L, H);
              rect(c, L / 2 - 25, 0, 50, 49, white);
              shine(c, () => rect(c, L / 2 - 22, 0, 44, 46, c.glow ? '#ffd98a' : '#33292a'));
              rect(c, L / 2 - 22, 0, 44, 3, '#8a6a4a');
              for (const x of [L / 2 - 12, L / 2 + 10]) {
                rect(c, x - 6, -4, 13, 10, '#f2a02c');
                oval(c, x - 4, -4, 3.6, 3.6, '#1f2326');
                oval(c, x + 5, -4, 3.6, 3.6, '#1f2326');
                rect(c, x - 1, -13, 5, 9, '#3d454e');
              }
              for (const [x, s] of [
                [L / 2 - 36, 1],
                [L / 2 + 23, -1],
              ]) {
                rect(c, x, 0, 13, 46, T(red, 0.1));
                c.strokeStyle = white;
                c.lineWidth = 1.8;
                c.strokeRect(x + 1, -45, 11, 44);
                line(c, s > 0 ? [x + 1, -45, x + 12, -1] : [x + 12, -45, x + 1, -1], 1.6, white);
              }
              sign(c, 'MACHINERY', L / 2 - 23, -H + 13.4, 46, 8.6, A(), '#ffffff');
            },
          });
          K.gable(0.1, 0.1, 1.9, 1.34, 1.72, 0.86, 'a', 0.14, '#6b7680', {
            wall: red,
            end: (c, L) => {
              for (let x = 0; x < L; x += 5) rect(c, x, 0, 0.9, 60, css(tone(red, -0.35), 0.5));
              win(c, L / 2 - 6, -6, 12, 13, { frame: white, arch: 1 });
            },
            edge: white,
            tiles: sheets('#6b7680', [[0.14, 0.3, 15, 11, '#8fa3ad']]),
          });
          K.box([0.86, 0.56, 2.42], [1.14, 0.88, 2.78], white, {
            all: (c, L, H) => {
              for (let y = 3; y < H; y += 3) rect(c, 1.6, -y, L - 3.2, 1.2, '#b9ab94');
            },
          });
          K.hip(0.86, 0.56, 1.14, 0.88, 2.78, 0.26, 0.06, '#6b7680');
          K.thing(1, 0.72, 3.04, 0.05, 0.4, (c, x, y) => {
            line(c, [x, y, x, y - 13], 1.4, '#3d454e');
            line(c, [x - 6, y - 9, x + 6, y - 9], 1.4, '#3d454e');
            poly(c, [x + 6, y - 12, x + 11, y - 9, x + 6, y - 6], '#f2b632');
          });
          K.toy(0.46, 1.7, 0, 0.3, 0.6, 0.3, 1, t => art.mowerParts(t, 1), 40);
          K.toy(1.24, 1.68, 0, 0.32, 0.9, 0.3, 1, t => art.mowerParts(t, 2), 40);
          K.tube(1.78, 1.58, 0.13, 0.13, 0, 0.26, '#e6c04a', {
            top: '#f5da7a',
            lid: (c, x, y, r) => {
              c.strokeStyle = '#c99a2e';
              c.lineWidth = 0.8;
              for (const k of [0.4, 0.75]) {
                c.beginPath();
                c.ellipse(x, y, r * k, (r * k) / 2, 0, 0, TAU);
                c.stroke();
              }
            },
          });
        },
        null,
        G => G.poly([0.05, 1.3, 1.95, 1.3, 1.95, 1.98, 0.05, 1.98], '#d9cbb0'),
      ),
  ];
  B.shed = lvl => SHED[GT.clamp(lvl, 0, 2)]();
  // Trolley hire: a small hut, and a row of trolleys beside it.
  B.trolley = () =>
    whole(2, 1, 2, K => {
      const wall = '#f6e3bd',
        pl = both(boards(wall, 4.6), eaves);
      K.box([0.12, 0.14, 0], [0.98, 0.66, 1.18], wall, {
        side: (c, L, H) => {
          pl(c, L, H);
          win(c, L / 2 - 5, -20, 10, 11, { bars: 0 });
        },
        back: (c, L, H) => {
          pl(c, L, H);
          door(c, L / 2 - 8, 16, 38, A());
        },
        front: (c, L, H) => {
          pl(c, L, H);
          shine(c, () => rect(c, 5, -17, L - 10, 19, c.glow ? '#ffdf8a' : '#5a4634'));
          for (const x of [9, 17, 25]) {
            line(c, [x, -18, x + 1.4, -31], 1, '#c9d1d8');
          }
          rect(c, 3, -14, L - 6, 3.6, '#fffaf0');
          rect(c, 0, 0, L, 5, T(A(), 0));
        },
      });
      K.gable(0.12, 0.14, 0.98, 0.66, 1.18, 0.4, 'a', 0.12, A(), { wall, end: boards(wall, 4.6) });
      K.awning(0.12, 0.98, 0.66, 1.12, 0.94, 0.22, A(), B2());
      K.add([0.98, 0.3, 0.9, 1.86, 0.34, 1.5], c =>
        K.face(c, [1.04, 0.34, 0.95], [0.84, 0, 0], [0, 0, 0.36], null, (g, L, H) => sign(g, 'TROLLEYS', 0, -1, L, H * 0.8, A(), '#ffffff')),
      ).add([0.98, 0.26, 0.9, 1.86, 0.29, 1.5], c => K.face(c, [1.88, 0.27, 0.98], [-0.84, 0, 0], [0, 0, 0.28], T(A(), -0.2)));
      for (const a of [1.08, 1.84]) K.post(a, 0.3, 0, 1.24, 0.03, '#8c6440');
      ['#ff5a4f', '#ffd23f', '#3aa7e0'].forEach((col, i) => K.toy(1.2 + i * 0.29, 0.66, 0, 0.14, 0.7, 0.15, 1, t => art.trolleyParts(t, col), 38));
    });
  // A log cabin with a porch, a stone chimney and lamplight in the windows.
  B.cabin = () =>
    whole(2, 2, 2.3, K => {
      const wood = '#b07a48',
        logs = (c, L, H) => {
          boards(wood, 5.2)(c, L, H);
          eaves(c, L, H);
        };
      K.box([0.2, 0.2, 0], [1.8, 1.3, 1.1], wood, {
        front: (c, L, H) => {
          logs(c, L, H);
          door(c, L / 2 - 8, 16, 32, A());
          win(c, 6, -26, 11, 12);
          win(c, L - 17, -26, 11, 12);
        },
        side: (c, L, H) => {
          logs(c, L, H);
          win(c, L / 2 - 6, -26, 12, 12);
        },
        back: (c, L, H) => {
          logs(c, L, H);
          win(c, L / 2 - 6, -26, 12, 12);
        },
      });
      K.gable(0.2, 0.2, 1.8, 1.3, 1.1, 0.62, 'a', 0.14, '#4f7a52', { wall: wood, end: boards(wood, 5.2) });
      K.box([1.36, 0.42, 1.2], [1.6, 0.66, 2.05], '#b9b2a6', {});
      K.box([0.2, 1.3, 0], [1.8, 1.72, 0.08], '#d3a06c', {});
      K.box([0.34, 1.36, 0.08], [0.72, 1.5, 0.3], '#fff6e4', {});
    });
  // A house by the course for somebody well known: two storeys, a terrace, a hedge, and a different front for each neighbour.
  B.villa = lvl => {
    const [wall, roof, trim] = [
      ['#fff3dc', '#b9503f', '#0f7c78'],
      ['#dcebf2', '#46607a', '#ff8f5a'],
      ['#f6d9cf', '#5a7a52', '#7a2f8f'],
    ][GT.clamp(lvl, 0, 2)];
    return whole(3, 2, 3, K => {
      const pair = both(eaves, row(2, 11, 15, -21), row(2, 11, 14, -50));
      K.box([1.86, 0.34, 0], [2.86, 1.36, 0.92], wall, {
        front: both(eaves, (c, L, H) => { rect(c, 5, -23, L - 10, 23, '#8a5f3a'); for (let k = 1; k < 4; k++) rect(c, 5, -23 + k * 6, L - 10, 1.2, '#6e4a2c'); }),
        side: both(eaves, row(1, 11, 13, -22)),
        back: both(eaves, row(1, 12, 13, -22)),
      });
      K.gable(1.86, 0.34, 2.86, 1.36, 0.92, 0.42, 'a', 0.1, roof, { wall });
      K.box([0.24, 0.22, 0], [1.88, 1.42, 1.86], wall, {
        front: both(eaves, (c, L, H) => {
          door(c, L / 2 - 8, 16, 33, trim, { arch: 1 });
          for (const x of [0.08, 0.72]) win(c, L * x, -25, 11, 16);
          for (const x of [0.08, 0.4, 0.72]) win(c, L * x, -54, 11, 15);
        }),
        side: pair,
        back: pair,
      });
      K.hip(0.24, 0.22, 1.88, 1.42, 1.86, 0.62, 0.16, roof);
      K.box([1.4, 0.5, 2.1], [1.62, 0.72, 2.74], '#c98a6a', {});
      K.box([0.24, 1.42, 0], [1.88, 1.74, 0.07], '#e4d6bb', {});
      for (const a of [0.12, 2.0]) K.box([a, 1.78, 0], [a + 0.8, 1.92, 0.24], '#4f9a46', {});
    });
  };
  B.sprink = () =>
    whole(
      1,
      1,
      0.5,
      K => {
        K.tube(0.5, 0.5, 0.1, 0.09, 0, 0.06, '#59616b');
        K.tube(0.5, 0.5, 0.045, 0.035, 0.06, 0.24, '#d9a441');
        K.thing(0.5, 0.5, 0.24, 0.04, 0.1, (c, x, y) => line(c, [x - 3, y, x + 5, y - 3], 2.6, '#b98324'));
      },
      (c, K, t, env) => {
        if (env.wet || env.cold || env.icon || (!env.still && Math.sin(t * 0.13) < -0.2)) return;
        const [x, y] = K.at(0.5, 0.5, 0.26),
          turn = env.still ? 0.4 : t * 0.9;
        c.setLineDash([3.4, 3.2]);
        c.lineDashOffset = -t * 40;
        for (let k = 0; k < 4; k++) {
          const a = turn - k * 0.12,
            L = 62 - k * 7,
            dx = Math.cos(a) * L,
            dy = Math.sin(a) * L * 0.5;
          c.strokeStyle = `rgba(214,240,255,${0.75 - k * 0.16})`;
          c.lineWidth = 1.7 - k * 0.25;
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + dx * 0.55, y + dy * 0.55 - 28, x + dx, y + dy + 10);
          c.stroke();
        }
        c.setLineDash([]);
      },
    );
  // The big golf ball that says what is sold here. spin turns the dimples.
  function bigBall(c, x, y, R, spin) {
    oval(c, x, y, R, R, T('#eef3f6', -0.26));
    oval(c, x - R * 0.09, y - R * 0.12, R * 0.9, R * 0.9, '#ffffff');
    for (let j = -4; j <= 4; j++)
      for (let i = 0; i < 14; i++) {
        const lat = j * 0.33,
          a = (i / 14) * TAU + (j % 2) * 0.22 + (spin || 0),
          z = Math.cos(a) * Math.cos(lat);
        if (z < 0.12) continue;
        oval(c, x + Math.sin(a) * Math.cos(lat) * R * 0.93, y + Math.sin(lat) * R * 0.93, R * 0.075 * (0.35 + z * 0.65), R * 0.07, '#c9d4dc');
      }
  }
  const tee = (c, x, y, h, col) => {
    poly(c, [x - h * 0.6, y - h, x + h * 0.6, y - h, x + h * 0.15, y + 1, x - h * 0.15, y + 1], css(col));
    oval(c, x, y - h, h * 0.6, h * 0.22, T(col, 0.3));
  };
  // Goods in a window: clubs, shirts, bags and balls, each in a slot 9 wide.
  const goods = (c, x, y, w, k) => {
    for (let i = 0; i * 9 + 8 <= w; i++) {
      const X = x + i * 9 + 1,
        col = ['#ff5a4f', '#ffd23f', '#3aa7e0', '#5fbf4f', '#ff8fbb'][(i + k) % 5];
      if ((i + k) % 3 === 0) {
        for (const d of [0, 2.4, 4.8]) {
          line(c, [X + d, y - 1, X + d + 1.4, y - 15], 1, '#59616b');
          rect(c, X + d - 1.2, y, 2.6, 2, '#8b97a1');
        }
      } else if ((i + k) % 3 === 1) {
        rect(c, X + 1, y - 4, 5, 8, col);
        rect(c, X - 0.6, y - 8.6, 8.2, 3.4, col);
        rect(c, X + 2.8, y - 11, 1.6, 1.6, 'rgba(255,255,255,.8)');
      } else {
        rect(c, X + 1.4, y, 4.6, 11, col);
        rect(c, X + 1.4, y - 7, 4.6, 1.4, 'rgba(255,255,255,.75)');
        for (const d of [2.2, 4.4]) line(c, [X + d, y - 11, X + d + 0.6, y - 15], 1, '#59616b');
      }
    }
  };
  const pane = (c, x, y, w, h, fr, k) => {
    win(c, x, y, w, h, { bars: 0, frame: fr, sill: 0 });
    c.save();
    c.beginPath();
    c.rect(x, y - h, w, h);
    c.clip();
    shine(c, () => goods(c, x + 1, y, w, k));
    if (!c.glow) poly(c, [x + w * 0.7, y - h, x + w * 0.9, y - h, x + w * 0.4, y, x + w * 0.2, y], 'rgba(255,255,255,.28)');
    c.restore();
  };
  const banner = (K, a, b, h, col, word) =>
    K.thing(a, b, 0, 0.12, h, (c, x, y) => {
      const H = h * U;
      line(c, [x, y, x, y - H], 2, '#59616b');
      oval(c, x, y, 4, 2, '#3b4450');
      c.beginPath();
      c.moveTo(x + 1, y - H + 1);
      c.quadraticCurveTo(x + 13, y - H + 5, x + 11, y - H * 0.55);
      c.quadraticCurveTo(x + 10, y - 12, x + 1, y - 6);
      c.closePath();
      c.fillStyle = css(col);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,.2)';
      c.fillRect(x + 1, y - H + 3, 3, H - 10);
      c.save();
      c.translate(x + 6.4, y - H * 0.5);
      c.rotate(-Math.PI / 2);
      c.fillStyle = '#fff';
      c.font = '800 8px Grandstander, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(word, 0, 0);
      c.restore();
    });
  const SHOP = [
    // A wooden stall with a striped awning and a basket of balls.
    () =>
      whole(2, 2, 2.4, K => {
        const wood = '#c8915a',
          pl = boards(wood, 4.6);
        K.box([0.3, 0.45, 0], [1.7, 0.6, 1.24], wood, {
          back: (c, L, H) => {
            pl(c, L, H);
            sign(c, 'SHOP ROUND FRONT', 6, -22, L - 12, 8, '#fff3d0', '#7a4b30', { tilt: -0.03 });
          },
          front: (c, L, H) => {
            rect(c, 0, 0, L, H, '#8f6238');
            for (const y of [22, 34]) rect(c, 2, -y, L - 4, 1.8, T(wood, 0.2));
            shine(c, () => {
              goods(c, 5, -24, 48, 1);
              for (let i = 0; i < 8; i++) oval(c, 8 + i * 5.6, -38, 2, 2, i % 3 ? '#ffffff' : '#ffd23f');
            });
            eaves(c, L, H);
          },
          side: pl,
        });
        for (const a of [0.34, 1.66]) K.post(a, 1.3, 0, 1.2, 0.04, T(wood, 0.1));
        K.box([0.3, 1.02, 0], [1.7, 1.34, 0.5], wood, {
          all: (c, L, H) => {
            pl(c, L, H);
            rect(c, 0, -H + 3, L, 3, T(wood, 0.3));
          },
          top: '#e2b47c',
          lid: boards('#e2b47c', 3.4),
          front: (c, L, H) => {
            pl(c, L, H);
            sign(c, 'PRO SHOP', 8, -4, L - 16, 11, '#5b5fc7', '#ffffff');
          },
        });
        K.thing(0.72, 1.18, 0.5, 0.12, 0.2, (c, x, y) => {
          rect(c, x - 6, y, 12, 5, '#fffaf0');
          for (let i = 0; i < 3; i++) oval(c, x - 4 + i * 4, y - 6, 2, 2, '#ffffff');
        });
        K.thing(1.3, 1.18, 0.5, 0.12, 0.2, (c, x, y) => {
          rect(c, x - 5, y, 10, 7, '#59616b');
          rect(c, x - 4, y - 5, 8, 2, '#bfe8c0');
        });
        K.awning(0.2, 1.8, 0.42, 1.62, 1.26, 1.06, A(), B2());
        // The basket of balls, and a bucket of old clubs.
        K.tube(0.42, 1.72, 0.2, 0.26, 0, 0.26, '#d9a35c', {
          top: '#8a5f38',
          decor: (c, x, y, R) => {
            c.strokeStyle = '#a87436';
            c.lineWidth = 1;
            for (const h of [3, 6.5]) {
              c.beginPath();
              c.ellipse(x, y - h, R * 1.12, R * 0.56, 0, 0, Math.PI);
              c.stroke();
            }
          },
          lid: (c, x, y, r) => {
            for (let i = 0; i < 12; i++)
              oval(
                c,
                x + Math.cos(i * 2.4) * r * 0.62,
                y - 2 + Math.sin(i * 2.4) * r * 0.3 - (i % 3),
                2.6,
                2.6,
                ['#ffffff', '#ffffff', '#ffd23f', '#ffb3c7'][i % 4],
              );
          },
        });
        clubsIn(K, 1.66, 1.66, 0, 1, '#59616b');
        K.thing(1.12, 1.72, 0, 0.12, 0.4, (c, x, y) => {
          poly(c, [x - 8, y, x - 6, y - 15, x + 6, y - 15, x + 8, y], '#7a5236');
          poly(c, [x - 6, y - 1.6, x - 4.8, y - 13.4, x + 4.8, y - 13.4, x + 6, y - 1.6], '#2f4a42');
          for (const [q, w] of [
            [10.6, 6],
            [7.6, 7],
            [4.6, 5],
          ])
            rect(c, x - w / 2, y - q, w, 1.2, '#eafff4');
        });
      }),
    // A small brick shop with a window display.
    () =>
      whole(2, 2, 3.2, K => {
        const main = '#5b5fc7',
          brick = '#d9775a',
          wall = both(bricks(brick, 0.22), eaves);
        K.box([0.2, 0.2, 0], [1.8, 1.5, 1.5], brick, {
          side: (c, L, H) => {
            wall(c, L, H);
            win(c, L / 2 - 14, -15, 28, 22, { frame: '#fffaf0', box: 1 });
          },
          back: (c, L, H) => {
            wall(c, L, H);
            door(c, L * 0.2, 17, 40, main);
            win(c, L * 0.62, -19, 13, 13);
          },
          top: '#d9d3c6',
          front: (c, L, H) => {
            wall(c, L, H);
            rect(c, 0, 0, L, 7, '#b9b2a6');
            pane(c, 4, -9, 27, 27, '#fffaf0', 0);
            door(c, 36, 17, 41, main, { glass: 1 });
            sign(c, 'PRO SHOP', 4, -H + 13, L - 8, 11, main, '#ffffff');
          },
        });
        for (const [p, q] of [
          [
            [0.14, 1.44, 1.5],
            [1.86, 1.56, 1.62],
          ],
          [
            [1.74, 0.14, 1.5],
            [1.86, 1.44, 1.62],
          ],
          [
            [0.14, 0.14, 1.5],
            [0.26, 1.44, 1.62],
          ],
          [
            [0.26, 0.14, 1.5],
            [1.74, 0.26, 1.62],
          ],
        ])
          K.box(p, q, '#fff4e2');
        K.awning(0.24, 1.02, 1.5, 1.12, 0.95, 0.25, A(), B2());
        K.thing(1, 0.85, 1.5, 0.3, 1.1, (c, x, y) => {
          tee(c, x, y, 11, '#ff5a4f');
          bigBall(c, x, y - 24, 14);
        });
        clubsIn(K, 1.66, 1.74, 0, 1, '#ff5a4f');
        topiary(K, 0.3, 1.75, 0.8);
      }),
    // Two storeys, with clubs and bags in lit windows.
    () =>
      whole(2, 2, 4.4, K => {
        const main = '#3f4fa8',
          wallC = '#fff1d8',
          cl = both(boards(wallC, 5), eaves),
          stone = bricks('#c9bda6', 0.3);
        K.box([0.16, 0.16, 0], [1.84, 1.5, 1.34], '#d9775a', {
          front: (c, L, H) => {
            bricks('#d9775a', 0.22)(c, L, H);
            rect(c, 0, 0, L, 6, '#b9b2a6');
            pane(c, 3, -8, 20, 29, '#fffaf0', 0);
            door(c, L / 2 - 9, 18, 41, main, { glass: 1, two: 1 });
            pane(c, L - 23, -8, 20, 29, '#fffaf0', 1);
            rect(c, 0, -H + 11, L, 11, main);
            sign(c, 'GOLF SHOP', 8, -H + 10.4, L - 16, 10, main, '#ffe08a');
          },
          side: (c, L, H) => {
            bricks('#d9775a', 0.22)(c, L, H);
            pane(c, L / 2 - 19, -10, 38, 27, '#fffaf0', 2);
            eaves(c, L, H);
          },
          back: (c, L, H) => {
            bricks('#d9775a', 0.22)(c, L, H);
            door(c, L * 0.2, 17, 40, main);
            win(c, L * 0.6, -18, 16, 16);
            eaves(c, L, H);
          },
        });
        K.box([0.12, 0.12, 1.34], [1.88, 1.54, 1.42], '#fffaf0');
        K.box([0.2, 0.2, 1.42], [1.8, 1.46, 2.5], wallC, {
          front: (c, L, H) => {
            cl(c, L, H);
            for (const x of [0.1, 0.4, 0.7]) win(c, L * x, -10, 13, 21, { box: 1, frame: '#ffffff' });
          },
          side: (c, L, H) => {
            cl(c, L, H);
            row(2, 13, 21, -10, { box: 1 })(c, L);
          },
          back: (c, L, H) => {
            cl(c, L, H);
            row(3, 12, 19, -11)(c, L);
          },
        });
        K.hip(0.2, 0.2, 1.8, 1.46, 2.5, 0.5, 0.14, main, { flat: 0.45, top: '#6a7bd0' });
        K.awning(0.2, 0.78, 1.52, 1.0, 0.84, 0.24, A(), B2());
        K.awning(1.24, 1.82, 1.52, 1.0, 0.84, 0.24, A(), B2());
        // The sign: a big golf ball on a tee, on the roof.
        K.thing(1, 0.83, 3, 0.3, 1.3, (c, x, y) => {
          tee(c, x, y, 13, '#ffd23f');
          bigBall(c, x, y - 30, 18);
        });
        topiary(K, 0.62, 1.76, 0.8);
        topiary(K, 1.4, 1.76, 0.8);
        clubsIn(K, 0.28, 1.78, 0, 1, '#3aa7e0');
        clubsIn(K, 1.76, 1.78, 0, 1, '#ff5a4f');
      }),
    // Glass from top to bottom, a giant ball that turns, banners, and racks outside.
    () =>
      whole(
        2,
        2,
        5.4,
        K => {
          const main = '#27356f',
            gold = '#f2b632',
            white = '#f7f4ec';
          const glass = (n, up) => (c, L, H) => {
            const w = (L - 6) / n;
            for (let f = 0; f < 2; f++) {
              const y = f ? -H * 0.52 : -4,
                h = H * 0.4;
              for (let i = 0; i < n; i++) pane(c, 3 + w * i + 1.2, y, w - 2.4, h, '#e9eef2', i + f * 2 + up);
            }
            rect(c, 0, -H * 0.465, L, 4.6, main);
            rect(c, 0, -H + 5, L, 5, white);
          };
          K.box([0.14, 0.14, 0], [1.86, 1.5, 2.36], white, {
            side: glass(3, 1),
            back: (c, L, H) => {
              row(3, 14, 22, -56)(c, L);
              door(c, L * 0.12, 18, 40, main);
              win(c, L * 0.5, -16, 26, 20);
              rect(c, 0, -H * 0.465, L, 4.6, main);
              rect(c, 0, -H + 5, L, 5, '#ffffff');
            },
            front: (c, L, H) => {
              glass(4, 0)(c, L, H);
              shine(c, () => rect(c, L / 2 - 12, 0, 24, 41, c.glow ? '#ffe9a8' : '#bfe9f7'));
              if (!c.glow) {
                poly(c, [L / 2 - 11, 0, L / 2 - 11, -20, L / 2 - 2, -40, L / 2 - 1, -40, L / 2 - 1, 0], 'rgba(255,255,255,.4)');
              }
              for (const x of [L / 2 - 13, L / 2 - 0.8, L / 2 + 11.4]) rect(c, x, 0, 1.7, 42, gold);
              rect(c, L / 2 - 14, -41, 28, 2.4, gold);
            },
          });
          K.box([0.06, 0.06, 2.36], [1.94, 1.6, 2.72], main, {
            front: (c, L, H) => {
              sign(c, 'GOLF EMPORIUM', 4, -1.6, L - 8, H - 3.2, main, '#ffe08a');
              rect(c, 0, 0, L, 1.4, gold);
              rect(c, 0, -H + 1.4, L, 1.4, gold);
            },
            all: (c, L, H) => {
              rect(c, 0, 0, L, 1.4, gold);
              rect(c, 0, -H + 1.4, L, 1.4, gold);
            },
            top: '#d9dfe8',
          });
          K.box([0.62, 1.5, 1.08], [1.38, 1.84, 1.16], main, { all: (c, L, H) => rect(c, 0, 0, L, H, gold) });
          K.tube(1, 0.8, 0.36, 0.3, 2.72, 2.86, white);
          K.thing(1, 0.8, 2.86, 0.3, 0.4, (c, x, y) => tee(c, x, y, 14, gold));
          banner(K, 0.2, 1.8, 1.6, '#ff5a4f', 'SALE');
          banner(K, 1.8, 1.8, 1.6, '#3aa7e0', 'FORE');
          for (const a of [0.52, 1.48]) {
            K.box([a - 0.14, 1.66, 0], [a + 0.14, 1.8, 0.1], '#59616b');
            K.thing(a, 1.73, 0.1, 0.12, 0.6, (c, x, y) => {
              line(c, [x - 8, y - 18, x + 8, y - 16], 2, '#8b97a1');
              line(c, [x - 7, y, x - 7, y - 18], 1.6, '#8b97a1');
              line(c, [x + 7, y + 1, x + 7, y - 16], 1.6, '#8b97a1');
              ['#ff5a4f', '#ffd23f', '#5fbf4f'].forEach((col, i) => {
                rect(c, x - 6.4 + i * 4.4, y - 4 + i * 0.4, 3.8, 12, col);
                rect(c, x - 6 + i * 4.4, y - 16, 3, 1.6, T(col, 0.4));
              });
            });
          }
        },
        (c, K, t, env) => {
          const [x, y] = K.at(1, 0.8, 2.86);
          bigBall(c, x, y - 42, 28, env.still || env.icon ? 0.3 : t * 0.5);
        },
      ),
  ];
  B.shop = lvl => SHOP[GT.clamp(lvl, 0, 3)]();
  B.putt = () => {
    const pins = [
        [1.0, 1.1, '#ff5a4f'],
        [2.9, 0.95, '#ffd23f'],
        [2.95, 2.75, '#3aa7e0'],
        [1.3, 2.7, '#ff8fbb'],
      ],
      word = s => (c, L, H) => sign(c, s, 0, 0, L, H, A());
    return {
      ground: G => {
        G.blob(2, 2, 1.92, '#74b545', 1);
        G.blob(2, 2, 1.76, '#a4e066', 1, 9);
        for (const [a, b] of pins) G.oval(a, b, 0.07, '#2c4a2a');
        G.bed(3.3, 3.45, 0.55, 0.4);
        G.bed(0.12, 0.12, 0.5, 0.5);
        for (const [a, b] of [
          [1.5, 1.6],
          [2.2, 1.3],
          [1.9, 2.3],
          [2.6, 2.1],
          [1.1, 1.8],
        ])
          G.oval(a, b, 0.045, '#ffffff');
      },
      parts: [
        ...pins.map(([a, b, col]) => ({
          box: [a - 0.1, b - 0.1, a + 0.1, b + 0.1],
          tall: 0.9,
          draw: K => K.thing(a, b, 0, 0.05, 0.6, (c, x, y) => line(c, [x, y, x, y - 24], 1.5, '#fffaf0')),
          live: flagLive(a, b, 0.6, col, 9, 6),
        })),
        {
          box: [0.3, 3.5, 1.3, 3.8],
          tall: 0.9,
          draw: K => {
            for (const a of [0.36, 1.24]) K.post(a, 3.65, 0, 0.4, 0.03, '#8c6440');
            K.box([0.3, 3.62, 0.24], [1.3, 3.68, 0.56], A(), { front: word('WARM UP'), back: word('COOL DOWN') });
          },
        },
      ],
    };
  };

  /* ---------- the driving range ---------- */
  // Hitting bays at the front, a long strip of grass with targets, distance boards, and a net all round.
  const POPS = ['#ff5a4f', '#ffd23f', '#3aa7e0', '#ff8fbb', '#5fbf4f'];
  const net = (a0, y0, a1, y1, h) => ({
    box: [a0 - 0.03, y0 - 0.03, a1 + 0.03, y1 + 0.03],
    tall: h + 0.2,
    draw: K =>
      K.add([a0, y0, 0, a1, y1, h], c => {
        if (c.glow) return;
        const P = (t, z) => K.at(a0 + (a1 - a0) * t, y0 + (y1 - y0) * t, z),
          n = Math.round(Math.max(a1 - a0, y1 - y0) * 4);
        poly(c, [...P(0, 0), ...P(1, 0), ...P(1, h), ...P(0, h)], 'rgba(235,245,250,.12)');
        c.strokeStyle = 'rgba(240,248,250,.4)';
        c.lineWidth = 0.6;
        c.beginPath();
        for (let i = 0; i <= n; i++) {
          c.moveTo(...P(i / n, 0));
          c.lineTo(...P(i / n, h));
        }
        for (let z = 0; z <= h; z += 0.25) {
          c.moveTo(...P(0, z));
          c.lineTo(...P(1, z));
        }
        c.stroke();
        for (const t of [0, 1]) {
          const p = P(t, 0),
            q = P(t, h + 0.08);
          line(c, [...p, ...q], 2.4, '#4d6a5c');
          line(c, [p[0] - 0.6, p[1], q[0] - 0.6, q[1]], 0.8, '#87a898');
        }
        line(c, [...P(0, h), ...P(1, h)], 1.3, '#4d6a5c');
      }),
  });
  const board = (a, b, text, col) => ({
    box: [a - 0.35, b - 0.1, a + 0.35, b + 0.1],
    tall: 1.2,
    draw: K => {
      for (const s of [-0.24, 0.24]) K.post(a + s, b, 0, 0.4, 0.03, '#59616b');
      K.box([a - 0.36, b - 0.03, 0.32], [a + 0.36, b + 0.03, 0.84], '#ffffff', {
        front: (c, L, h) => sign(c, text, 0.5, -0.5, L - 1, h - 1, col, col === '#ffd23f' ? '#3a2a2a' : '#fff', { r: 0.5 }),
        back: (c, L, h) => rect(c, 1, -1, L - 2, h - 2, '#c9d3d8'),
      });
    },
  });
  const mast = (a, b) => ({
    box: [a - 0.1, b - 0.1, a + 0.1, b + 0.1],
    tall: 3.6,
    draw: K =>
      K.thing(a, b, 0, 0.08, 3.4, (c, x, y) => {
        line(c, [x, y, x, y - 118], 3.2, '#7f8f99');
        line(c, [x - 0.8, y, x - 0.8, y - 118], 1, '#d5e0e6');
        round(c, x - 12, y - 135, 24, 17, 2);
        c.fillStyle = '#4f5d68';
        c.fill();
        shine(c, () => {
          for (let i = 0; i < 6; i++) oval(c, x - 7 + (i % 3) * 7, y - 130.6 + ((i / 3) | 0) * 8, 3, 3, '#fff6cf');
        });
      }),
  });
  B.range = (lvl, w, d) => {
    const parts = [],
      b0 = d - 2,
      long = d > 12,
      n = Math.max(1, Math.round(b0 / 4)),
      marks = long
        ? [
            [50, 15],
            [100, 10],
            [150, 5.4],
            [200, 1.4],
          ]
        : [[50, 2.6]],
      y0 = 0.15,
      dy = (b0 - y0) / n;
    for (let i = 0; i < n; i++) for (const a of [0.12, w - 0.12]) parts.push(net(a, y0 + dy * i, a, y0 + dy * (i + 1), 1.5));
    parts.push(net(0.12, y0, w / 2, y0, 1.5), net(w / 2, y0, w - 0.12, y0, 1.5));
    marks.forEach(([y, b], i) => parts.push(board(i % 2 ? w * 0.72 : w * 0.28, b, String(y), POPS[i % 4])));
    for (let k = 0; k < 3; k++) parts.push(bayPart(k, lvl, w, b0, d));
    if (lvl >= 2) for (const a of [0.25, w - 0.25]) for (const b of long ? [b0 - 0.4, b0 * 0.45] : [b0 - 0.4]) parts.push(mast(a, b));
    if (long) parts.push({ box: [w * 0.35, 7.4, w * 0.65, 8.6], tall: 1, live: (c, K, t, env) => tractor(c, K, w, b0, env.still ? 3 : t) });
    return {
      parts,
      ground: G => {
        G.poly([0, 0, w, 0, w, d, 0, d], '#74b545');
        const N = 7;
        for (let i = 0; i < N; i++) {
          const a = 0.15 + ((w - 0.3) * i) / N;
          G.poly([a, 0.15, a + (w - 0.3) / N, 0.15, a + (w - 0.3) / N, b0, a, b0], i % 2 ? '#93d055' : '#85c44b');
        }
        marks.forEach(([, b], i) => {
          const a = i % 2 ? w * 0.36 : w * 0.66;
          if (lvl === 3)
            for (const [r, col] of [
              [1.1, POPS[i]],
              [0.85, '#ffffff'],
              [0.56, POPS[i]],
              [0.25, '#ffffff'],
            ])
              G.oval(a, b + 0.3, r, col);
          else {
            G.oval(a, b + 0.3, 1.08, '#6fb544');
            G.oval(a, b + 0.26, 0.92, '#b0e673');
          }
        });
        const r = GT.rng(77);
        for (let i = 0; i < d * 6; i++) G.oval(r.range(0.4, w - 0.4), b0 - 0.6 - Math.pow(r(), 0.8) * (b0 - 1.4), 0.045, '#ffffff');
        G.poly([0, b0, w, b0, w, d, 0, d], '#d9cdb8');
        G.poly([0, b0 - 0.12, w, b0 - 0.12, w, b0, 0, b0], '#a99c84');
      },
    };
  };
  // A third of the bays: two mats each, with somebody hitting. The roof goes on top of the golfers.
  const HITTERS = [
    { skin: 1, hair: 3, style: 0, shirt: '#ff9f40', legs: '#2f4858', hat: 1, hatCol: '#ffffff' },
    { skin: 4, hair: 0, style: 4, shirt: '#8fd6f5', legs: '#fffaf0', hat: 0 },
    { skin: 0, hair: 4, style: 3, shirt: '#ffffff', legs: '#e0457b', hat: 2, hatCol: '#e0457b' },
    { skin: 2, hair: 5, style: 1, shirt: '#5fae4f', legs: '#8a5a3c', hat: 4, hatCol: '#6b7f8c', pattern: 2 },
    { skin: 5, hair: 0, style: 2, shirt: '#ffd23f', legs: '#5b3fa0', hat: 0, pattern: 1 },
    { skin: 3, hair: 0, style: 0, shirt: '#ff5a5f', legs: '#f4f1e8', hat: 3, hatCol: '#fff3dc' },
  ];
  function bayPart(k, lvl, w, b0, d) {
    const step = (w - 0.4) / 6,
      a0 = 0.2 + k * 2 * step,
      a1 = a0 + 2 * step,
      mid = k === 1,
      back = d - 0.5,
      h1 = 1.32,
      two = lvl >= 2,
      L0 = k === 0 ? 0.04 : a0,
      L1 = k === 2 ? w - 0.04 : a1,
      roof = ['#59616b', '#2aa198', '#ff6f61', '#ffd23f'][lvl],
      wall = lvl === 3 ? '#2f3a56' : '#fff4e2',
      ink = lvl === 3 ? '#2f3a56' : '#fff';
    const mat = (K, a, z) =>
      K.add([a, b0 + 0.1, z, a + step, b0 + 0.8, z + 0.02], c => {
        const P = (x, y) => K.at(x, y, z + 0.01);
        poly(
          c,
          [...P(a + 0.14, b0 + 0.14), ...P(a + step - 0.14, b0 + 0.14), ...P(a + step - 0.14, b0 + 0.74), ...P(a + 0.14, b0 + 0.74)],
          '#2f8547',
        );
        poly(c, [...P(a + 0.18, b0 + 0.16), ...P(a + step - 0.18, b0 + 0.16), ...P(a + step - 0.18, b0 + 0.7), ...P(a + 0.18, b0 + 0.7)], '#46a85e');
      });
    const front = (c, L, H) => {
      rect(c, 0, 0, L, 5, T(wall, -0.3));
      eaves(c, L, H);
      if (mid) {
        door(c, L / 2 - 14, 28, 42, roof, { two: 1, glass: 1 });
        if (!two) sign(c, 'RANGE', L / 2 - 26, -H + 13, 52, 9, roof, ink);
      } else for (const x of [0.14, 0.56]) win(c, L * x, -17, 26, 19, { bars: 0, frame: roof });
    };
    return {
      box: [a0, b0, a1, d],
      tall: [2, 1.6, 3, 3][lvl],
      draw: K => {
        for (let i = 0; i < 2; i++) {
          const a = a0 + i * step;
          mat(K, a, 0);
          K.toy(a + step * 0.84, b0 + 0.66, 0, 0.1, 0.2, 0, 1, t => {
            t.rod([0, 0, 0.05], [0, 0, 0.13], 0.2, '#e8503f');
            t.ball([0, 0.03, 0.2], 0.05, '#ffffff');
            t.ball([0.03, -0.04, 0.2], 0.05, '#ffffff');
          });
        }
        for (let i = k ? 1 : 0; i <= 2; i++) {
          const a = a0 + i * step;
          K.box([a - 0.025, b0 + 0.05, 0], [a + 0.025, b0 + 0.95, 0.42], lvl ? '#0f7c78' : '#c08a56', { all: lvl ? null : boards('#c08a56', 4) });
          if (lvl) K.post(a, b0 + 0.1, 0, h1, 0.035, '#ffffff');
        }
        if (lvl) {
          K.box([L0 + 0.02, back, 0], [L1 - (k === 2 ? 0.02 : 0), back + 0.3, h1], wall, { front, back: (c, L) => rect(c, 0, -24, L, 3, roof) });
          return;
        }
        if (mid) {
          K.box([w / 2 - 0.75, d - 0.85, 0], [w / 2 + 0.75, d - 0.2, 1.2], '#ff8a5c', {
            front: (c, L, H) => {
              door(c, 5, 17, 40, '#fff3d0', { frame: '#8c4a30' });
              win(c, 28, -16, 26, 15, { bars: 0 });
              eaves(c, L, H);
              sign(c, 'RANGE', L - 33, -H + 8, 30, 8.6, '#fff3d0', '#b3412f');
            },
            side: boards('#ff8a5c', 5),
            back: boards('#ff8a5c', 5),
          });
          K.hip(w / 2 - 0.75, d - 0.85, w / 2 + 0.75, d - 0.2, 1.2, 0.38, 0.13, roof);
        } else K.toy((a0 + a1) / 2, d - 0.5, 0, 0.4, 0.5, 0, 1, bench);
      },
      live: (c, K, t, env) => {
        if (!env.icon)
          for (let i = 0; i < 2; i++)
            if (!(((env.taken || 0) >> (k * 2 + i)) & 1)) hitter(c, K, a0 + (i + 0.5) * step, b0, 0, k * 2 + i, t, env, lvl > 0 && K.e < 2);
      },
      over: lvl
        ? K => {
            const slab = z =>
              K.box([L0, b0 - 0.05, z], [L1, d - 0.1, z + 0.12], roof, {
                top: tone(roof, 0.12),
                lid: (c, L, H) => {
                  for (let x = 0; x < L; x += 12) rect(c, x, 0, 1.2, H, T(roof, -0.2));
                },
              });
            slab(h1);
            if (!two) return;
            const h2 = h1 + 0.12;
            for (let i = 0; i < 2; i++) mat(K, a0 + i * step, h2);
            for (const a of k === 2 ? [a0, a1] : [a0]) K.post(a, b0 + 0.1, h2, h2 + 1.1, 0.035, '#ffffff');
            K.add([a0, b0, h2, a1, b0 + 0.04, h2 + 0.3], c => rail(K, c, [a0, b0 + 0.02, h2], [a1, b0 + 0.02, h2], 0.3, '#fffaf0'));
            K.box([L0 + 0.02, back, h2], [L1 - 0.02, back + 0.3, h2 + 1.1], wall, {
              front: (c, L, H) => {
                if (lvl === 3) for (let i = 0; i < 9; i++) shine(c, () => oval(c, 5 + (i * (L - 10)) / 8, -4.4, 1.7, 1.7, POPS[i % 5]));
                if (mid) sign(c, lvl === 3 ? 'TARGET GOLF' : 'DRIVING RANGE', 3, -H / 2 + 11, L - 6, 21, roof, ink);
                else for (const x of [0.12, 0.55]) win(c, L * x, -13, 29, 19, { bars: 0, frame: roof });
              },
            });
            slab(h2 + 1.1);
          }
        : null,
    };
  }
  // Somebody practising, and the ball sailing out over the grass.
  // walled: the wall behind the mats stands between them and us, so only the ball shows, once it has cleared the roof.
  function hitter(c, K, a, b0, z, i, t, env, walled) {
    if (!env.open || (i * 7 + env.day) % 5 === 0) return;
    const T0 = 4.2 + i * 0.37,
      q = env.still ? 2 : (t + i * 1.7) % T0,
      pose = q < 0.7 ? 'swing' : 'aim',
      [x, y] = K.at(a, b0 + 0.36, z),
      sp = art.personSprite(HITTERS[(i + env.day) % 6], 38, K.yaw(0, -1), pose, q, {}, env.step);
    if (!walled) c.drawImage(sp.img, x + sp.x, y + sp.y, sp.w, sp.h);
    const f = (q - 0.4) / 2.2;
    if (f <= (walled ? 0.16 : 0) || f >= 1) return;
    const far = 7 + ((i * 5 + Math.floor((t + i * 1.7) / T0) * 3) % 9),
      p = K.at(a + (((i * 3 + Math.floor(t / T0)) % 5) - 2) * 0.4 * f, b0 - Math.min(far, b0 - 1) * f, z + 0.1 + Math.sin(f * Math.PI) * 2.6);
    oval(c, p[0], p[1], 2, 2, '#ffffff');
  }
  // The ball collector: a small tractor in a cage, driving round and round and being aimed at.
  function tractor(c, K, w, b0, t) {
    const a = t * 0.18,
      da = -Math.sin(a) * w * 0.27,
      db = Math.cos(a) * b0 * 0.3,
      [x, y] = K.at(w / 2 + Math.cos(a) * w * 0.27, b0 * 0.45 + Math.sin(a) * b0 * 0.3, 0),
      k = art.Toy(U, K.yaw(da, db));
    oval(c, x + 4, y + 2, 20, 8, 'rgba(20,45,50,.2)');
    k.box([-0.3, -0.17, 0.12], [0.36, 0.17, 0.3], '#ffb52e');
    k.box([-0.28, -0.17, 0.66], [0.08, 0.17, 0.7], '#e8443a', { bias: 0.3 });
    k.ball([-0.1, 0, 0.42], 0.1, '#f6c199');
    k.ball([-0.1, 0, 0.5], 0.09, '#3aa7e0');
    for (const s of [-0.18, 0.18]) {
      k.rod([-0.18, s - 0.02, 0.14], [-0.18, s + 0.02, 0.14], 0.28, '#2f333b');
      k.rod([0.26, s - 0.02, 0.09], [0.26, s + 0.02, 0.09], 0.18, '#2f333b');
    }
    for (const f of [-0.27, 0.06]) for (const s of [-0.16, 0.16]) k.rod([f, s, 0.3], [f, s, 0.66], 0.025, '#d9e2e7', { thin: true });
    k.rod([0.5, -0.32, 0.07], [0.5, 0.32, 0.07], 0.13, '#8c9aa5');
    c.save();
    c.translate(x, y);
    k.paint(c, 0.8);
    c.restore();
  }

  /* ---------- crazy golf ---------- */
  const sails = (c, K, t, env) => {
    const [x, y] = K.at(1.1, 1.99, 1.62),
      s = env.still ? 0.4 : t * (0.5 + env.blow * 1.4),
      front = K.e < 2;
    c.save();
    c.translate(x, y);
    if (!front) {
      c.beginPath();
      c.rect(-60, -60, 120, 46);
      c.rect(-60, -14, 46, 70);
      c.rect(14, -14, 60, 70);
      c.clip();
    }
    c.transform(0.86, K.e % 2 ? -0.42 : 0.42, 0, 1, 0, 0);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate(s + (i * Math.PI) / 2);
      poly(c, [-1.3, 0, 1.3, 0, 1.3, -34, -1.3, -34], '#8a5a3a');
      c.fillStyle = 'rgba(38,34,48,.6)';
      c.fillRect(0.4, -33.8, 10, 26);
      c.fillStyle = '#fffaf0';
      c.fillRect(1, -33, 8.6, 24.6);
      c.fillStyle = 'rgba(214,110,80,.55)';
      for (let k = 0; k < 5; k++) c.fillRect(1, -33 + k * 5.8, 8.6, 1);
      c.fillRect(4.8, -33, 0.9, 24.6);
      c.restore();
    }
    oval(c, 0, 0, 3.4, 3.4, '#c99a2e');
    oval(c, -0.5, -0.5, 2.6, 2.6, '#ffd23f');
    c.restore();
  };
  function windmill(K) {
    const a = 1.1,
      b = 1.6;
    K.tube(a, b, 0.44, 0.29, 0, 1.65, '#fff6e4', {
      decor: (c, x, y) => {
        rect(c, x - 30, y + 14, 60, 24, '#ff6f61');
        for (let i = 0; i < 4; i++) rect(c, x - 30, y - 6 - i * 14, 60, 1, 'rgba(160,110,70,.35)');
        win(c, x - 12, y - 36, 8, 11, { arch: 1, bars: 0, sill: 0 });
      },
    });
    K.add([a - 0.2, 2.04, 0, a + 0.2, 2.06, 0.5], c =>
      K.face(c, [a - 0.19, 2.03, 0], [0.38, 0, 0], [0, 0, 0.5], null, (g, L) => {
        hole(g, 0, 0, L, 17, 1, 0);
        g.fillStyle = '#3a2a2a';
        g.fill();
      }),
    );
    K.tube(a, b, 0.38, 0.02, 1.65, 2.2, '#e8503f');
  }
  function dino(t) {
    const g = '#4fbf5b',
      d = tone(g, -0.12),
      b = '#ffe9a8';
    for (const s of [-1, 1]) {
      t.rod([-0.05, s * 0.2, 0.62], [0.05, s * 0.23, 0.34], 0.3, g);
      t.rod([0.05, s * 0.23, 0.34], [-0.02, s * 0.23, 0.1], 0.17, g);
      t.rod([-0.02, s * 0.23, 0.06], [0.16, s * 0.24, 0.05], 0.12, d);
    }
    t.rod([-0.16, 0, 0.72], [0.1, 0, 0.98], 0.5, g);
    t.rod([0.02, 0, 0.7], [0.2, 0, 0.95], 0.34, b, { bias: 0.04 });
    t.rod([-0.3, 0, 0.66], [-0.62, 0, 0.42], 0.3, g);
    t.rod([-0.62, 0, 0.42], [-0.92, 0.1, 0.3], 0.16, g);
    t.rod([0.12, 0, 1.05], [0.2, 0, 1.38], 0.3, g);
    t.rod([0.16, 0, 1.5], [0.44, 0, 1.44], 0.36, g, { bias: 0.05 });
    t.rod([0.3, 0, 1.3], [0.5, 0, 1.28], 0.16, tone(g, -0.05), { bias: 0.06 });
    for (const s of [-1, 1]) {
      t.ball([0.26, s * 0.15, 1.62], 0.085, '#ffffff', { bias: 0.1, matt: true });
      t.ball([0.31, s * 0.17, 1.63], 0.045, '#241f2b', { bias: 0.13, matt: true });
      t.rod([0.2, s * 0.2, 1.02], [0.36, s * 0.16, 0.92], 0.09, d);
      for (const f of [0.38, 0.48, 0.57]) t.ball([f, s * 0.12, 1.33], 0.03, '#ffffff', { bias: 0.1, matt: true });
    }
    for (let i = 0; i < 6; i++) t.ball([0.02 - i * 0.14, 0, 1.6 - i * 0.17 - (i > 2 ? 0.05 : 0)], 0.075, '#ff8a3d', { bias: 0.02 });
    t.rod([0.36, 0.17, 0.9], [0.5, 0.3, 0.1], 0.035, '#59616b', { thin: true, bias: 0.05 });
    t.ball([0.53, 0.3, 0.07], 0.06, '#c9d1d8', { bias: 0.05 });
  }
  function loop(K, c) {
    const n = 28,
      P = (i, off) => {
        const a = (i / n) * TAU;
        return K.at(1.25 + Math.sin(a) * 0.42, 3.3 + (a / TAU - 0.5) * 0.5 + off, 0.5 - Math.cos(a) * 0.46);
      },
      strip = (i, col, w) => {
        poly(c, [...P(i, -w), ...P(i + 1, -w), ...P(i + 1, w), ...P(i, w)], col);
        c.strokeStyle = col;
        c.lineWidth = 0.8;
        c.stroke();
      };
    for (const i of [...Array(n).keys()].sort((p, q) => P(p, 0)[1] - P(q, 0)[1])) {
      const k = Math.sin((i / n) * TAU);
      strip(i, T('#3aa7e0', k * -0.25), 0.2);
      strip(i, T('#ffd23f', k * -0.2), 0.12);
    }
  }
  function castle(K) {
    const col = '#b79be8';
    K.box([3.55, 3.3, 0], [4.15, 3.75, 0.7], col, {
      all: (c, L, H) => {
        bricks(col, 0.2)(c, L, H);
        hole(c, L / 2 - 6, 0, 12, 14, 1, 0);
        c.fillStyle = '#3a2a4a';
        c.fill();
        for (let i = 0; i < 4; i++) rect(c, (i * L) / 3.5, -H + 4, L / 8, 4, '#fff');
      },
    });
    for (const [a, b] of [
      [3.55, 3.3],
      [4.15, 3.3],
      [3.55, 3.75],
      [4.15, 3.75],
    ]) {
      K.tube(a, b, 0.13, 0.13, 0, 0.95, tone(col, 0.1));
      K.tube(a, b, 0.17, 0.01, 0.95, 1.4, '#ff6f91');
    }
  }
  function gate(K) {
    for (const a of [1.8, 3.2]) K.post(a, 4.72, 0, 1.3, 0.05, '#ff6f61');
    const word = s => (c, L, H) => sign(c, s, 1, -1, L - 2, H - 2, '#ffd23f', '#c2334a');
    K.box([1.72, 4.68, 1.1], [3.28, 4.76, 1.58], '#ffd23f', { front: word('CRAZY GOLF'), back: word('SANE AGAIN') });
    for (const [a, col] of [
      [1.9, '#ff6f61'],
      [2.5, '#3aa7e0'],
      [3.1, '#5fbf4f'],
    ])
      K.thing(a, 4.72, 1.58, 0.06, 0.3, (c, x, y) => {
        oval(c, x, y - 4, 5, 5, T(col, -0.2));
        oval(c, x - 0.7, y - 4.8, 4.2, 4.2, col);
        oval(c, x - 1.8, y - 6, 1.4, 1.2, '#fff');
      });
  }
  const mushroom = t => {
    t.rod([0, 0, 0.05], [0, 0, 0.32], 0.16, '#fff3dc');
    t.ball([0, 0, 0.42], 0.26, '#ff5a4f', { flat: 0.7 });
    for (const [f, s] of [
      [0.12, 0.1],
      [0.12, -0.12],
      [-0.08, 0],
      [0.2, 0],
    ])
      t.ball([f, s, 0.53], 0.05, '#ffffff', { bias: 0.3, flat: 0.7 });
  };
  /* ---------- the junior academy and the simulators ---------- */
  // A bright little schoolroom with a flag, and a small lawn in front where the children stand.
  B.academy = () =>
    whole(
      4,
      3,
      2.5,
      K => {
        const wall = '#ffd95e',
          roof = '#3aa7e0',
          band = (c, L, H) => rect(c, 0, 0, L, 8, '#ff8a4f');
        K.box([0.3, 0.2, 0], [2.9, 1.3, 1.1], wall, {
          front: (c, L, H) => {
            band(c, L, H);
            eaves(c, L, H);
            win(c, 9, -13, 15, 15);
            win(c, L - 25, -13, 15, 15);
            door(c, L / 2 - 8, 16, 29, '#e0457b', { arch: 1 });
          },
          side: (c, L, H) => {
            band(c, L, H);
            win(c, L / 2 - 7, -13, 14, 15);
          },
          back: (c, L, H) => {
            band(c, L, H);
            win(c, 10, -13, 15, 15);
            win(c, L - 26, -13, 15, 15);
          },
        });
        K.gable(0.3, 0.2, 2.9, 1.3, 1.1, 0.66, 'a', 0.16, roof, { wall, end: null });
        for (const a of [3.12, 3.78]) K.post(a, 1.12, 0, 0.75, 0.035, '#8c6440');
        K.box([3.05, 1.16, 0.34], [3.85, 1.22, 0.76], '#e0457b', { front: (c, L, H) => sign(c, 'JUNIORS', 1.5, -1.5, L - 3, H - 3, '#ffffff', '#e0457b') });
        [
          [0.5, 1.75, '#ff5a4f'],
          [3.5, 1.7, '#ffd23f'],
        ].forEach(([a, b, col]) =>
          K.thing(a, b, 0, 0.05, 0.7, (c, x, y) => {
            line(c, [x, y, x, y - 26], 1.6, '#fffaf0');
            c.fillStyle = col;
            c.beginPath();
            c.moveTo(x, y - 26);
            c.lineTo(x + 11, y - 22);
            c.lineTo(x, y - 17);
            c.fill();
          }),
        );
      },
      null,
      G => {
        G.poly([0, 0, 4, 0, 4, 3, 0, 3], '#8ccc52');
        G.blob(2, 2.2, 1.7, '#a4e066', 0.42);
        for (const [a, b] of [[0.5, 1.75], [3.5, 1.7]]) G.oval(a, b, 0.09, '#2c4a2a');
        G.line([1.6, 1.3, 1.6, 3], 0.4, '#e9d3a2');
        for (const [a, b] of [[0.9, 2.5], [2.3, 2.7], [2.9, 2.1], [3.3, 2.6], [1.1, 2.1]]) G.oval(a, b, 0.05, '#ffffff');
      },
    );
  // A long low hall with three big screens under a canopy, and a mat in front of each.
  B.sims = () =>
    whole(
      4,
      3,
      2.2,
      K => {
        const wall = '#3c4c66',
          view = ['#7fd0f5', '#ffc987', '#a9b8ff'];
        K.box([0.15, 0.2, 0], [3.85, 1.7, 1.5], wall, {
          front: (c, L, H) => {
            for (let k = 0; k < 3; k++) {
              const x = 5 + (k * (L - 10)) / 3,
                w = (L - 10) / 3 - 4,
                h = H - 17;
              rect(c, x + 1, -5, w, h, '#10161f');
              shine(c, () => {
                rect(c, x + 3, -7, w - 4, h - 4, view[k]);
                rect(c, x + 3, -7, w - 4, 8, '#62b14a');
                oval(c, x + w * 0.62, -13, w * 0.2, 2.2, '#a4e066');
                line(c, [x + w * 0.62, -13, x + w * 0.62, -22], 1.1, '#ffffff');
                oval(c, x + w * 0.28, -h + 5, 3, 3, '#fff6c9');
              });
            }
          },
          side: (c, L, H) => {
            rect(c, 0, 0, L, 6, T(wall, -0.25));
            win(c, L / 2 - 6, -20, 12, 12);
          },
          back: (c, L, H) => {
            rect(c, 0, 0, L, 6, T(wall, -0.25));
            door(c, L / 2 - 8, 16, 30, '#ffd23f');
          },
        });
        K.box([0.05, 0.1, 1.5], [3.95, 1.82, 1.62], '#e9eef2', {});
        K.box([0.5, 0.4, 1.62], [1.1, 0.8, 1.84], '#aab6c0', {});
        K.box([0.95, 1.5, 1.62], [3.05, 1.62, 2.08], '#ffd23f', { front: (c, L, H) => sign(c, 'INDOOR GOLF', 2, -2, L - 4, H - 4, '#ffd23f', '#1c2b33') });
      },
      null,
      G => {
        G.poly([0, 0, 4, 0, 4, 3, 0, 3], '#cfc6b6');
        for (const a of [0.78, 2, 3.22]) {
          G.poly([a - 0.42, 1.95, a + 0.42, 1.95, a + 0.42, 2.7, a - 0.42, 2.7], '#3f8f4a');
          G.oval(a + 0.18, 2.1, 0.05, '#ffffff');
        }
      },
    );
  /* ---------- the adventure playground and the private lounge ---------- */
  B.play = () => {
    const part = (a0, b0, a1, b1, tall, draw) => ({ box: [a0, b0, a1, b1], tall, draw });
    const wood = '#b9834f',
      dark = '#8c6440';
    return {
      ground: G => {
        G.poly([0, 0, 4, 0, 4, 4, 0, 4], '#c99a63');
        G.dots(0.1, 0.1, 3.8, 3.8, 150, '#a97844', 1.8);
        G.oval(3.05, 3.05, 0.72, '#e8c98a');
        G.oval(3.05, 3.05, 0.62, '#fbe6b4');
        G.line([0.4, 3.6, 1.7, 3.6], 0.2, '#6ecb63');
      },
      parts: [
        // A tower with a pointed roof.
        part(0.3, 0.3, 1.5, 1.5, 3, K => {
          for (const [a, b2] of [[0.36, 0.36], [1.44, 0.36], [0.36, 1.44], [1.44, 1.44]]) K.post(a, b2, 0, 1.75, 0.07, dark); // prettier-ignore
          K.box([0.32, 0.32, 0.78], [1.48, 1.48, 0.9], wood, {});
          K.box([0.32, 1.42, 0.9], [1.48, 1.48, 1.22], '#ffd23f', { front: boards('#ffd23f', 7) });
          K.box([1.42, 0.32, 0.9], [1.48, 0.9, 1.22], '#ff6f61', { side: boards('#ff6f61', 7) });
          K.tube(0.9, 0.9, 0.86, 0.03, 1.72, 2.55, '#3aa7e0');
        }),
        // The slide.
        part(1.5, 0.9, 3.1, 1.45, 1.3, K =>
          K.toy(1.5, 1.18, 0, 0.6, 1.4, 0, 1, t => {
            t.rod([0, 0, 0.92], [0.85, 0, 0.42], 0.34, '#ff5a4f');
            t.rod([0.85, 0, 0.42], [1.45, 0, 0.14], 0.34, '#ff5a4f');
            for (const s of [-1, 1]) {
              t.rod([0, s * 0.19, 1.02], [0.85, s * 0.19, 0.52], 0.08, '#ffd23f', { bias: 0.05 });
              t.rod([0.85, s * 0.19, 0.52], [1.45, s * 0.19, 0.24], 0.08, '#ffd23f', { bias: 0.05 });
            }
          }),
        ),
        // Two swings under a beam.
        part(0.35, 2.1, 2.2, 2.9, 1.7, K => {
          for (const a of [0.4, 2.1]) for (const b2 of [2.2, 2.8]) K.post(a, b2, 0, 1.3, 0.05, dark);
          K.box([0.36, 2.46, 1.28], [2.16, 2.56, 1.38], wood, {});
          for (const [a, col] of [[0.85, '#ff5a4f'], [1.6, '#3aa7e0']]) // prettier-ignore
            K.thing(a, 2.5, 0.3, 0.2, 1, (c, x, y) => {
              line(c, [x - 5, y - 42, x - 5, y], 1.2, '#59616b');
              line(c, [x + 5, y - 42, x + 5, y], 1.2, '#59616b');
              rect(c, x - 7, y - 1, 14, 4, col);
            });
        }),
        // Something to rock on in the sand.
        part(2.7, 2.6, 3.5, 3.5, 1, K =>
          K.toy(3.05, 3.05, 0, 0.4, 0.9, 0, 1, t => {
            t.rod([0, 0, 0.05], [0, 0, 0.32], 0.1, '#59616b');
            t.rod([-0.3, 0, 0.45], [0.3, 0, 0.45], 0.32, '#6ecb63');
            t.ball([0.38, 0, 0.68], 0.17, '#6ecb63', { bias: 0.05 });
            t.ball([0.5, 0.09, 0.74], 0.05, '#241f2b', { bias: 0.12, matt: true });
          }),
        ),
      ],
    };
  };
  B.lounge = () =>
    whole(
      4,
      3,
      2.4,
      K => {
        const wall = '#f3ead8',
          panes = n => (c, L) => {
            for (let i = 0; i < n; i++) win(c, (L * (i + 0.5)) / n - 9, -6, 18, 34, { arch: 1 });
          };
        K.box([0.25, 0.25, 0], [3.75, 2, 1.3], wall, {
          front: (c, L, H) => {
            rect(c, 0, 0, L, 7, '#8a6f57');
            eaves(c, L, H);
            for (const x of [0.13, 0.31, 0.69, 0.87]) win(c, L * x - 9, -6, 18, 32, { arch: 1 });
            door(c, L / 2 - 10, 20, 38, '#24356b', { arch: 1 });
          },
          side: both((c, L) => rect(c, 0, 0, L, 7, '#8a6f57'), eaves, panes(2)),
          back: both((c, L) => rect(c, 0, 0, L, 7, '#8a6f57'), eaves, panes(4)),
        });
        K.gable(0.25, 0.25, 3.75, 2, 1.3, 0.62, 'a', 0.2, '#3f4f63', { wall, end: null });
        K.box([1.35, 1.95, 1.1], [2.65, 2.5, 1.2], '#24356b', {});
        for (const a of [1.42, 2.58]) K.post(a, 2.44, 0, 1.12, 0.055, '#ffffff');
        for (const a of [0.7, 3.3]) topiary(K, a, 2.4, 1);
      },
      null,
      G => {
        G.poly([0, 0, 4, 0, 4, 3, 0, 3], '#d9cfbd');
        G.poly([1.6, 2, 2.4, 2, 2.4, 3, 1.6, 3], '#b8324a');
        G.bed(0.25, 2.65, 1, 0.25);
        G.bed(2.75, 2.65, 1, 0.25);
      },
    );
  B.crazy = () => {
    const part = (a0, b0, a1, b1, tall, draw, live) => ({ box: [a0, b0, a1, b1], tall, draw, live });
    return {
      ground: G => {
        G.poly([0, 0, 5, 0, 5, 5, 0, 5], '#f2ddb0');
        G.dots(0.1, 0.1, 4.8, 4.8, 130, '#e2c78f', 1.6);
        const lane = p => {
          G.line(p, 0.72, '#b9523a');
          G.line(p, 0.64, '#e07a58');
          G.line(p, 0.52, '#35b56a');
          G.line(p, 0.12, '#4fcb80');
        };
        lane([1.1, 2.6, 1.1, 0.9]);
        lane([1.1, 0.9, 2.3, 0.6]);
        lane([3.6, 2.7, 3.6, 1.1]);
        lane([0.8, 4.3, 0.8, 3.3]);
        lane([0.8, 3.3, 2.2, 3.3]);
        lane([4.3, 4.2, 3.2, 3.5]);
        G.oval(2.4, 1.75, 0.42, '#d9b98a');
        G.oval(2.4, 1.75, 0.36, '#4fb7e6');
        G.oval(2.34, 1.7, 0.2, '#8fdcf5');
        for (const [a, b] of [
          [2.2, 0.62],
          [3.6, 1.15],
          [2.1, 3.3],
          [3.25, 3.55],
        ])
          G.oval(a, b, 0.07, '#1f5c38');
        G.bed(4.5, 0.1, 0.4, 1.2);
        G.bed(0.1, 0.1, 0.35, 1.4);
      },
      parts: [
        part(0.6, 1.1, 1.6, 2.1, 3.2, windmill, sails),
        part(2.95, 0.5, 4.25, 1.8, 3, K => K.toy(3.6, 1.1, 0, 0.5, 2, 0, 1, dino, 44)),
        part(0.75, 2.85, 1.75, 3.75, 1.8, K => K.add([0.8, 3, 0, 1.7, 3.6, 1.3], c => loop(K, c))),
        part(3.4, 3.05, 4.4, 4.1, 2.2, castle),
        part(1.7, 4.55, 3.3, 4.9, 2.1, gate),
        part(4.35, 1.6, 4.85, 2.1, 1.3, K => K.toy(4.6, 1.85, 0, 0.2, 0.9, 0, 1, mushroom)),
      ],
    };
  };

  /* ---------- places to learn, eat, park and look ---------- */
  B.school = () =>
    whole(
      3,
      2,
      3.5,
      K => {
        const wall = '#cf6a52',
          br = bricks(wall, 0.24),
          roof = '#4a6a7c',
          w4 = (c, L) => {
            for (const x of [0.06, 0.23, 0.64, 0.81]) win(c, L * x, -17, 14, 25, { arch: 1 });
          };
        K.box([0.2, 0.2, 0], [2.8, 1.4, 1.46], wall, {
          front: both(br, eaves, w4),
          side: both(br, eaves, row(2, 14, 25, -17, { arch: 1 })),
          back: both(br, eaves, row(4, 14, 23, -18)),
        });
        K.gable(0.2, 0.2, 2.8, 1.4, 1.46, 0.74, 'a', 0.15, roof, { wall, end: br });
        K.box([1.1, 1.35, 0], [1.9, 1.62, 1.72], wall, {
          front: both(br, (c, L, H) => {
            door(c, L / 2 - 9, 18, 42, '#0f7c78', { arch: 1 });
            sign(c, 'GOLF SCHOOL', 1, -H + 12, L - 2, 9, '#fff3d0', '#8c3a2a');
          }),
          side: br,
        });
        K.gable(1.1, 1.3, 1.9, 1.62, 1.72, 0.42, 'b', 0.1, roof, { wall, front: br });
        for (const a of [1.32, 1.68]) for (const b of [0.65, 0.97]) K.post(a, b, 1.95, 2.6, 0.03, '#fffaf0');
        K.thing(1.5, 0.81, 2.18, 0.1, 0.35, (c, x, y) => {
          c.fillStyle = '#d99a1c';
          c.beginPath();
          c.moveTo(x - 7, y + 1);
          c.quadraticCurveTo(x - 4, y - 4, x - 3.4, y - 9);
          c.arc(x, y - 9, 3.4, Math.PI, 0);
          c.quadraticCurveTo(x + 4, y - 4, x + 7, y + 1);
          c.fill();
          oval(c, x, y + 2, 1.8, 1.8, '#a56a0c');
          oval(c, x - 2, y - 7, 1.2, 3, '#ffe680');
        });
        K.hip(1.28, 0.61, 1.72, 1.01, 2.6, 0.44, 0.1, '#ff6f61');
        K.toy(2.45, 1.72, 0, 0.3, 0.7, 0, 1, t => {
          for (const s of [-0.2, 0.2]) t.rod([-0.06, s, 0], [0, s * 0.85, 0.7], 0.04, '#b07a45');
          t.box([-0.02, -0.27, 0.24], [0.02, 0.27, 0.7], '#2f4a42', { bias: 0.05 });
        });
        K.thing(0.55, 1.72, 0, 0.1, 0.8, (c, x, y) => {
          if (c.glow) return;
          c.save();
          c.translate(x, y);
          art.person(c, { skin: 1, hair: 5, style: 1, shirt: '#3f5f96', legs: '#4a4048', hat: 4, hatCol: '#8c6440' }, 38, K.yaw(0.3, 1), {
            pose: 'wave',
            t: 0.1,
          });
          c.restore();
        });
      },
      null,
      G => {
        G.bed(0.2, 1.46, 0.7, 0.12);
        G.bed(2.05, 1.46, 0.7, 0.12);
      },
    );
  B.buggy = () =>
    whole(3, 2, 2, K => {
      const wall = '#f3b63f',
        bay = (c, x, w, full) => {
          shine(c, () => rect(c, x, 0, w, 40, c.glow ? '#e8b45a' : '#3a3f4a'));
          rect(c, x, -35, w, 5, '#6f7a86');
          if (!full) return;
          rect(c, x + 5, -3, 20, 10, '#d8d2c2');
          rect(c, x + 5, -29, 20, 2.6, '#2aa198');
          for (const u of [7, 23]) line(c, [x + u, -13, x + u, -29], 1.2, '#c9d3d8');
        };
      K.box([0.15, 0.12, 0], [2.85, 1.2, 1.4], wall, {
        side: (c, L, H) => {
          eaves(c, L, H);
          win(c, L / 2 - 10, -19, 20, 17);
        },
        back: boards(wall, 6),
        top: '#e6e0d2',
        front: (c, L, H) => {
          for (let i = 0; i < 3; i++) bay(c, 4 + (i * (L - 4)) / 3, (L - 16) / 3, i !== 1);
          sign(c, 'BUGGIES', L / 2 - 26, -H + 11, 52, 10, '#ffffff', '#b8641a');
        },
        lid: c => {
          for (let i = 0; i < 4; i++)
            for (let j = 0; j < 2; j++) {
              rect(c, 8 + i * 23, -6 - j * 17, 20, 14, '#28548c');
              rect(c, 9 + i * 23, -13 - j * 17, 18, 0.8, '#6f9ad0');
              rect(c, 17.5 + i * 23, -7 - j * 17, 0.8, 12, '#6f9ad0');
            }
        },
      });
      for (const [a, k] of [
        [0.65, 0.05],
        [2.25, -0.1],
      ])
        K.thing(a, 1.62, 0, 0.35, 1.2, (c, x, y) => {
          if (c.glow) return;
          const yaw = K.yaw(k, 1);
          c.save();
          c.translate(x, y);
          c.scale(0.86, 0.86);
          oval(c, 3, 2, 26, 11, 'rgba(20,45,50,.2)');
          art.buggy(c, yaw, 'buggy', null, 0);
          art.buggy(c, yaw, 'buggy', null, 1);
          c.restore();
        });
    });
  B.cafe = () =>
    whole(
      3,
      2,
      3,
      K => {
        const th = '#d9a94e',
          beam = (c, L, H) => {
            for (const x of [0, 0.33, 0.66, 0.97]) rect(c, L * x, 0, 2.4, H, '#8a5a3a');
            rect(c, 0, -H + 2.4, L, 2.4, '#8a5a3a');
            eaves(c, L, H);
          };
        K.box([0.2, 0.2, 0], [2.0, 1.4, 1.26], '#fffaf0', {
          front: (c, L, H) => {
            beam(c, L, H);
            door(c, L / 2 - 9, 18, 40, '#5fae6a', { glass: 1 });
            win(c, 6, -17, 14, 18, { box: 1 });
            win(c, L - 20, -17, 14, 18, { box: 1 });
          },
          side: (c, L, H) => {
            beam(c, L, H);
            win(c, L / 2 - 8, -17, 16, 18, { box: 1 });
          },
          back: beam,
        });
        K.hip(0.2, 0.2, 2.0, 1.4, 1.26, 0.88, 0.22, th, { tiles: thatch(th), edge: T(th, -0.3) });
        K.box([1.5, 0.45, 1.6], [1.74, 0.69, 2.36], '#c9694f', { all: bricks('#c9694f', 0.3), top: '#5a4038' });
        K.thing(2.5, 0.35, 0, 0.2, 1.3, (c, x, y) => {
          line(c, [x, y, x, y - 28], 2.4, '#8a5a3a');
          const Y = y - 38;
          oval(c, x + 9, Y, 4.6, 4.6, '#e8503f');
          oval(c, x + 9, Y, 2.4, 2.4, '#fff3dc');
          c.fillStyle = '#ff6f61';
          c.beginPath();
          c.moveTo(x - 10, Y - 7);
          c.lineTo(x + 9, Y - 7);
          c.quadraticCurveTo(x + 9, Y + 8, x + 3, Y + 9);
          c.lineTo(x - 4, Y + 9);
          c.quadraticCurveTo(x - 10, Y + 8, x - 10, Y - 7);
          c.fill();
          oval(c, x - 0.5, Y - 7, 9.6, 3, '#ffb0a0');
          oval(c, x - 0.5, Y - 6.8, 7.6, 2.1, '#6b3f28');
          oval(c, x - 5.5, Y - 1, 1.6, 4, 'rgba(255,255,255,.5)');
        });
        parasol(K, 2.5, 1.02, '#5fae6a', '#ffffff');
        parasol(K, 2.28, 1.7, '#ff6f61', '#ffffff');
        topiary(K, 0.6, 1.62, 0.8);
        topiary(K, 1.6, 1.62, 0.8);
        bin(K, 0.22, 1.7);
      },
      all(smoke(1.62, 0.57, 2.4), (c, K, t, env) => {
        if (env.still || env.plain) return;
        const [x, y] = K.at(2.5, 0.35, 1.2);
        for (let i = 0; i < 2; i++) {
          const q = (t * 0.35 + i / 2) % 1;
          c.strokeStyle = `rgba(255,255,255,${(0.7 * Math.sin(q * Math.PI)).toFixed(2)})`;
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(x - 3 + i * 6, y - q * 9);
          c.quadraticCurveTo(x + i * 6, y - 4 - q * 9, x - 3 + i * 6, y - 8 - q * 9);
          c.stroke();
        }
      }),
      G => {
        G.poly([2.05, 0.1, 2.95, 0.1, 2.95, 1.95, 2.05, 1.95], '#dcb98a');
        for (let i = 0; i < 9; i++) G.line([2.05, 0.2 + i * 0.2, 2.95, 0.2 + i * 0.2], 0.02, '#b98f60');
      },
    );

  const CARS = ['#ff5a4f', '#3aa7e0', '#ffd23f', '#5fbf6a', '#fffaf0', '#b07fe0', '#ff9f40', '#2f4858', '#ff8fbb', '#7fd0c8'];
  function car(t, col, k) {
    const van = k % 4 === 3;
    t.box([-0.5, -0.24, 0.1], [0.5, 0.24, 0.31], col);
    t.box(van ? [-0.48, -0.22, 0.31] : [-0.36, -0.21, 0.31], van ? [0.26, 0.22, 0.66] : [0.2, 0.21, 0.55], '#6fb9db', { top: col, bias: 0.05 });
    for (const f of [-0.3, 0.3])
      for (const s of [-0.24, 0.24])
        t.rod([f, s, 0.09], [f, s + Math.sign(s) * 0.02, 0.09], 0.18, '#2f333b', {
          bias: -0.02,
          over: (c, x0, y0, x1, y1, r) => oval(c, x1, y1, r * 0.45, r * 0.45, '#d5dbe0'),
        });
    for (const s of [-0.16, 0.16]) {
      t.ball([0.5, s, 0.23], 0.045, '#fff3b0', { bias: 0.05 });
      t.ball([-0.5, s, 0.23], 0.035, '#e8443a', { bias: 0.05 });
    }
    if (k % 3 === 0 && !van) t.rod([-0.3, 0.05, 0.6], [0.1, 0.05, 0.6], 0.1, '#e8503f', { bias: 0.1 });
  }
  B.park = () => {
    const parts = [];
    for (let i = 0; i < 10; i++) {
      const top = i < 5,
        a = 0.42 + (i % 5) * 0.79,
        b = top ? 0.7 : 2.3;
      parts.push({
        box: [a - 0.3, b - 0.5, a + 0.3, b + 0.5],
        tall: 0.8,
        need: [0, 3, 7, 12, 2, 5, 9, 14, 18, 22][i],
        draw: K => K.toy(a, b, 0, 0.3, 0.6, 0, top ? 1 : -1, t => car(t, CARS[(i * 7 + 3) % 10], i), 40),
      });
    }
    parts.push({
      box: [3.75, 2.75, 3.95, 2.95],
      tall: 1.4,
      draw: K =>
        K.thing(3.86, 2.88, 0, 0.06, 1.2, (c, x, y) => {
          line(c, [x, y, x, y - 34], 2.4, '#59616b');
          round(c, x - 9, y - 50, 18, 18, 3.4);
          c.fillStyle = '#fff';
          c.fill();
          round(c, x - 7.8, y - 48.8, 15.6, 15.6, 2.6);
          c.fillStyle = '#2f7fd0';
          c.fill();
          c.fillStyle = '#fff';
          c.font = '800 13px Grandstander, Arial, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('P', x, y - 40.4);
        }),
    });
    parts.push({ box: [0.02, 1.4, 0.18, 1.6], tall: 1.6, draw: K => lamp(K, 0.1, 1.5, 1.3) });
    return {
      parts,
      ground: G => {
        G.poly([0.05, 0.05, 3.95, 0.05, 3.95, 2.95, 0.05, 2.95], '#e9e2d2');
        G.poly([0.12, 0.12, 3.88, 0.12, 3.88, 2.88, 0.12, 2.88], '#707983');
        G.dots(0.2, 0.2, 3.6, 2.6, 60, '#7d8690', 1.8);
        for (let i = 0; i <= 5; i++) for (const b of [0.16, 1.74]) G.line([0.03 + i * 0.79, b, 0.03 + i * 0.79, b + 1.08], 0.035, '#f4f6f7');
        for (const [a, b] of [
          [1.6, 1.5],
          [3, 1.45],
          [0.6, 1.52],
        ])
          G.oval(a, b, 0.12, '#666f79');
      },
    };
  };
  B.fount = () =>
    whole(
      2,
      2,
      2,
      K => {
        const st = '#f1e6d2',
          pool = (c, x, y, r) => {
            oval(c, x, y, r * 0.88, r * 0.44, '#2f95cc');
            oval(c, x, y + r * 0.05, r * 0.82, r * 0.38, '#4fb7e6');
            oval(c, x - r * 0.1, y - r * 0.03, r * 0.5, r * 0.22, '#9fe2f7');
          },
          rim = (c, x, y, R) => {
            c.strokeStyle = 'rgba(140,110,70,.4)';
            c.lineWidth = 1;
            for (let i = 1; i < 8; i++) {
              const a = (i / 8) * Math.PI;
              c.beginPath();
              c.moveTo(x + Math.cos(a) * R, y + (Math.sin(a) * R) / 2);
              c.lineTo(x + Math.cos(a) * R, y + (Math.sin(a) * R) / 2 - 12);
              c.stroke();
            }
          };
        K.tube(1, 1, 0.92, 0.92, 0, 0.1, T(st, -0.08));
        K.tube(1, 1, 0.78, 0.8, 0.1, 0.38, st, { lid: pool, decor: rim });
        K.tube(1, 1, 0.13, 0.1, 0.3, 0.8, st);
        K.tube(1, 1, 0.2, 0.44, 0.74, 0.92, st, { lid: pool });
        K.tube(1, 1, 0.08, 0.06, 0.9, 1.26, st);
        K.tube(1, 1, 0.1, 0.23, 1.22, 1.34, st, { lid: pool });
      },
      (c, K, t, env) => {
        if (env.cold) return;
        const [x, y] = K.at(1, 1, 0),
          arc = (z0, r0, r1, z1, n, off) => {
            for (let i = 0; i < n; i++) {
              const a = (i / n) * TAU + off,
                u = Math.cos(a) * 45,
                v = Math.sin(a) * 22.6;
              c.beginPath();
              c.moveTo(x + u * r0, y - z0 * U + v * r0);
              c.quadraticCurveTo(x + u * (r0 + r1) * 0.55, y - z0 * U - 5 + v * (r0 + r1) * 0.55, x + u * r1, y - z1 * U + v * r1);
              c.stroke();
            }
          };
        c.strokeStyle = 'rgba(235,250,255,.88)';
        c.lineCap = 'round';
        c.lineWidth = 1.7;
        c.setLineDash([4, 3]);
        c.lineDashOffset = env.still ? 0 : -t * 26;
        arc(1.34, 0.21, 0.33, 0.94, 7, 0.2);
        arc(0.92, 0.42, 0.62, 0.4, 10, 0);
        c.setLineDash([]);
        const h = 12 + (env.still ? 0 : Math.sin(t * 5) * 1.6),
          Y = y - 1.36 * U;
        line(c, [x, Y, x, Y - h], 3, 'rgba(235,250,255,.9)');
        oval(c, x, Y - h, 3.4, 2.6, 'rgba(255,255,255,.95)');
        if (!env.plain) {
          c.strokeStyle = 'rgba(255,255,255,.6)';
          c.lineWidth = 1;
          for (let i = 0; i < 5; i++) {
            const q = (t * 0.7 + i / 5) % 1,
              a = i * 2.5;
            c.beginPath();
            c.ellipse(x + Math.cos(a) * 27, y - 0.39 * U + Math.sin(a) * 13.5, q * 5, q * 2.5, 0, 0, TAU);
            c.globalAlpha = 1 - q;
            c.stroke();
          }
          c.globalAlpha = 1;
        }
      },
      G => {
        G.oval(1, 1, 0.99, '#e4d8c0');
      },
    );
  B.statue = () =>
    whole(1, 1, 2.3, K => {
      K.box([0.14, 0.14, 0], [0.86, 0.86, 0.12], '#d8cdb8');
      K.box([0.24, 0.24, 0.12], [0.76, 0.76, 0.66], '#efe5d2', {
        front: (c, L) => {
          rect(c, 3, -5, L - 6, 9, '#b98324');
          rect(c, 5, -8, L - 10, 1, '#fff0c0');
          rect(c, 6, -11, L - 12, 1, '#fff0c0');
        },
      });
      K.box([0.18, 0.18, 0.66], [0.82, 0.82, 0.74], '#fff6e4');
      K.thing(0.5, 0.5, 0.74, 0.2, 1.3, (c, x, y) => {
        c.save();
        c.translate(x, y + 2);
        const keep = [art.SKIN[1], art.HAIR[1]];
        art.SKIN[1] = '#e8b04c';
        art.HAIR[1] = '#b07a2a';
        art.person(
          c,
          { skin: 1, hair: 1, style: 0, shirt: '#d99a38', legs: '#c4862f', hat: 4, hatCol: '#c08a34', shoes: '#b07a2a', glove: '#e8b04c' },
          47,
          K.yaw(1, 0.15),
          { pose: 'swing', t: 0.68, ink: 'rgba(92,56,14,.85)' },
        );
        art.SKIN[1] = keep[0];
        art.HAIR[1] = keep[1];
        c.restore();
      });
    });

  /* ---------- using them ---------- */
  /* ---------- what a tournament brings along ---------- */
  const FONT = px => `800 ${px}px Grandstander, "Trebuchet MS", sans-serif`;
  const CROWD = ['#ff6f61', '#ffd23f', '#3aa7e0', '#7bc86c', '#ffffff', '#b48ae8', '#ff9fc0', '#2f6fbf'],
    SKIN = ['#ffd9b8', '#e8b088', '#b97a50', '#8a5535'];
  // Somebody on a bench, seen from the front or the back.
  const fan = (c, x, y, i, back) => {
    const col = CROWD[(i * 5) % 8],
      skin = SKIN[(i * 3) % 4],
      up = i % 7 === 3;
    oval(c, x, y - 6, 6, 6.6, '#3a3340');
    oval(c, x, y - 6, 5.2, 5.8, col);
    if (up) for (const s of [-1, 1]) line(c, [x + s * 4, y - 8, x + s * 6.4, y - 17], 2.6, skin);
    oval(c, x, y - 15, 6, 5.8, '#3a3340');
    oval(c, x, y - 15, 5.2, 5, back ? ['#5a3c28', '#2a2430', '#c98f3f', '#8a4a2a'][i % 4] : skin);
    if (!back) {
      oval(c, x - 1.8, y - 14.4, 0.8, 1, '#2a2430');
      oval(c, x + 1.8, y - 14.4, 0.8, 1, '#2a2430');
    }
    if (i % 3) {
      c.beginPath();
      c.ellipse(x, y - 16.4, 5.6, 4.6, 0, Math.PI, TAU);
      c.closePath();
      c.fillStyle = CROWD[(i * 3) % 8];
      c.fill();
    }
  };
  const EVENT = {
    // A small grandstand under a striped roof.
    stand: {
      size: [4, 2],
      plan: () =>
        whole(4, 2, 2.6, K => {
          const wood = '#c79a68',
            back = K.at(0, 0, 0)[1] > K.at(0, 1, 0)[1],
            rows = [
              [1.42, 0.24],
              [1.02, 0.56],
              [0.62, 0.88],
            ];
          for (const [b, h] of rows)
            K.box([0.2, b, 0], [3.8, b + 0.42, h], wood, {
              front: (c, L, H) => {
                rect(c, 0, 0, L, H, T(A(), 0));
                rect(c, 0, -H + 3, L, 3, '#fff6e2');
              },
              side: boards(wood, 5),
              back: boards(wood, 5),
            });
          rows.forEach(([b, h], r) => {
            for (let i = 0; i < 9; i++)
              if ((i * 7 + r * 3) % 11) K.thing(0.42 + i * 0.395, b + 0.2, h, 0.05, 0.5, (c, x, y) => fan(c, x, y, i * 3 + r * 5, back));
          });
          K.box([0.14, 0.42, 0], [3.86, 0.56, 1.5], '#fff6e2', {
            back: (c, L, H) => {
              rect(c, 0, 0, L, 9, T(A(), 0));
              rect(c, 0, -H + 5, L, 5, T(A(), 0));
              sign(c, 'GRANDSTAND', L / 2 - 38, -H + 28, 76, 13, B2(), css(tone(A(), -0.35)));
            },
            front: (c, L, H) => sign(c, 'FORE!', L / 2 - 26, -H + 14, 52, 12, B2(), css(tone(A(), -0.35))),
          });
          for (const a of [0.2, 3.8]) for (const b of [0.5, 1.72]) K.post(a, b, 0, 2.24, 0.035, '#fff6e2');
          K.awning(0.1, 3.9, 0.4, 2.62, 2.2, 1.42, A(), B2());
        }),
    },
    // The leaderboard: who leads, and by how much.
    board: {
      size: [2, 1],
      plan: () => ({
        parts: [
          {
            box: [0, 0.3, 2, 0.7],
            tall: 2.2,
            draw: K => {
              for (const a of [0.2, 1.8]) K.post(a, 0.5, 0, 0.72, 0.06, '#8c6440');
              K.box([0.06, 0.42, 0.62], [1.94, 0.58, 2.02], A(), { all: null, back: boards('#8c6440', 5) });
            },
            live: (c, K) =>
              K.face(c, [0.06, 0.585, 0.62], [1.88, 0, 0], [0, 0, 1.4], null, (g, L, H) => {
                round(g, 2, -H + 2, L - 4, H - 4, 3);
                g.fillStyle = '#fffaf0';
                g.fill();
                rect(g, 2, -H + 14, L - 4, 13, css(A()));
                g.textBaseline = 'middle';
                g.font = FONT(8.4);
                g.textAlign = 'center';
                g.fillStyle = '#ffffff';
                g.fillText('LEADERS', L / 2, -H + 8.4);
                const E = GT.W && GT.W.event,
                  rowsNow = E && GT.board ? GT.board(GT.W).slice(0, 4) : [];
                rowsNow.forEach((q, i) => {
                  const y = -H + 20.4 + i * 9.4,
                    name = String(q.name || '')
                      .split(' ')
                      .pop();
                  if (i % 2) rect(g, 2, y + 4.7, L - 4, 9.4, css(B2(), 0.28));
                  g.textAlign = 'left';
                  g.font = FONT(7);
                  g.fillStyle = q.you || q.ours ? css(tone(A(), -0.1)) : '#2a2430';
                  g.fillText(name.length > 9 ? name.slice(0, 8) + '.' : name, 5, y);
                  g.textAlign = 'right';
                  const to = Math.round(q.to || 0);
                  g.fillStyle = to < 0 ? '#d43c2f' : '#2a2430';
                  g.fillText(to < 0 ? `−${-to}` : to ? `+${to}` : 'E', L - 5, y);
                });
              }),
          },
        ],
      }),
    },
  };
  // One that stays. The seats fill when there is something to watch, and the roof goes over the people.
  const ROWS = [
    [1.42, 0.24],
    [1.02, 0.56],
    [0.62, 0.88],
  ];
  B.tribune = () => ({
    ground: G => G.poly([0.1, 0.3, 3.9, 0.3, 3.9, 1.95, 0.1, 1.95], '#cfc6b6'),
    parts: [
      {
        box: [0, 0, 4, 2],
        tall: 2.6,
        draw: K => {
          for (const [b, h] of ROWS)
            K.box([0.2, b, 0], [3.8, b + 0.42, h], '#aab6c0', {
              front: (c, L, H) => {
                rect(c, 0, 0, L, H, T(A(), 0));
                rect(c, 0, -H + 3, L, 3, '#fff6e2');
              },
            });
          K.box([0.14, 0.42, 0], [3.86, 0.56, 1.5], '#fff6e2', {
            back: (c, L, H) => {
              rect(c, 0, 0, L, 9, T(A(), 0));
              sign(c, 'GRANDSTAND', L / 2 - 38, -H + 28, 76, 13, B2(), css(tone(A(), -0.35)));
            },
            front: (c, L, H) => sign(c, 'FORE!', L / 2 - 26, -H + 14, 52, 12, B2(), css(tone(A(), -0.35))),
          });
          for (const a of [0.2, 3.8]) for (const b of [0.5, 1.72]) K.post(a, b, 0, 2.24, 0.035, '#fff6e2');
        },
        live: (c, K) => {
          const e = GT.W && GT.W.event;
          if (!e || e.state !== 'live' || c.glow) return;
          const back = K.at(0, 0, 0)[1] > K.at(0, 1, 0)[1];
          for (const [r, [b, h]] of (back ? ROWS : ROWS.slice().reverse()).entries())
            for (let i = 0; i < 9; i++)
              if ((i * 7 + r * 3) % 11) {
                const [x, y] = K.at(0.42 + i * 0.395, b + 0.2, h);
                fan(c, x, y, i * 3 + r * 5, back);
              }
        },
        over: K => K.awning(0.1, 3.9, 0.4, 2.62, 2.2, 1.42, A(), B2()),
      },
    ],
  });
  art.eventSize = type => EVENT[type].size;

  const made = new Map();
  art.plan = function (type, lvl, d) {
    const key = `${type}:${lvl || 0}:${d || ''}${type === 'club' && lvl && GT.W && GT.house ? ':' + GT.houseLook(GT.W) : ''}`;
    let p = made.get(key);
    if (p) return p;
    if (EVENT[type]) {
      p = EVENT[type].plan();
      [p.w, p.d] = EVENT[type].size;
      p.key = key;
      made.set(key, p);
      return p;
    }
    const T0 = GT.BUILDS[type];
    p = (B[type] || B.toilet)(lvl || 0, T0.w, d || T0.d);
    p.w = T0.w;
    p.d = d || T0.d;
    p.key = key;
    made.set(key, p);
    return p;
  };
  // The space a part needs around the corner of the building that is furthest from us, seen with turn e.
  function partBox(plan, i, e) {
    const P = plan.parts[i],
      K = Kit(e, plan.w, plan.d),
      b = P.box,
      xs = [],
      ys = [];
    for (const a of [b[0], b[2]])
      for (const q of [b[1], b[3]])
        for (const z of [0, P.tall]) {
          const p = K.at(a, q, z);
          xs.push(p[0]);
          ys.push(p[1]);
        }
    const m = P.pad || 0; // room for what sticks out, such as the crown of a tree
    return [Math.min(...xs) - 12 - m, Math.min(...ys) - 6 - m, Math.max(...xs) + 12 + m, Math.max(...ys) + 9];
  }
  // One part as a bitmap. which: '' the part itself, 'o' what goes over it, 'g' and 'q' the same with only the lights.
  art.partSprite = function (plan, i, e, step, which) {
    const time = `${art.snowy ? 's' : ''}${plan.parts[i].season ? art.season : ''}`;
    return art.sprite(`h${plan.key}.${i}|${e}${which}${time}`, partBox(plan, i, e), step, c => {
      const K = Kit(e, plan.w, plan.d),
        P = plan.parts[i],
        over = which === 'o' || which === 'q';
      (over ? P.over : P.draw)(K);
      K.paint(c, which === 'g' || which === 'q');
    });
  };
  // Draws on the ground in the building's own space. put(a, b) gives the screen place.
  art.groundPen = function (c, put) {
    const path = p => {
        c.beginPath();
        for (let i = 0; i < p.length; i += 2) {
          const q = put(p[i], p[i + 1]);
          if (i) c.lineTo(q[0], q[1]);
          else c.moveTo(q[0], q[1]);
        }
      },
      G = {
        poly: (p, col) => {
          path(p);
          c.closePath();
          c.fillStyle = css(col);
          c.fill();
        },
        line: (p, w, col) => {
          path(p);
          c.strokeStyle = css(col);
          c.lineWidth = w * 40;
          c.lineCap = c.lineJoin = 'round';
          c.stroke();
        },
        oval: (a, b, r, col) => {
          const q = put(a, b);
          oval(c, q[0], q[1], r * 45.2, r * 22.6, css(col));
        },
        dots: (a, b, w, d, n, col, r) => {
          const R = GT.rng(n * 7);
          for (let i = 0; i < n; i++) {
            const q = put(a + R() * w, b + R() * d);
            oval(c, q[0], q[1], r, r * 0.6, css(col));
          }
        },
        blob: (a, b, r, col, wob, n) => {
          const p = [],
            at = k => r * (1 + 0.1 * Math.sin(k * 2 + 0.6) * wob + 0.07 * Math.sin(k * 3 + 1) * wob);
          for (let i = 0; i < 48; i++) {
            const k = (i / 48) * TAU;
            p.push(a + Math.cos(k) * at(k), b + Math.sin(k) * at(k));
          }
          G.poly(p, col);
          if (!n) return;
          c.save();
          path(p);
          c.clip();
          for (let i = 1; i < n; i += 2) {
            const y = b - 2 + (i * 4) / n;
            G.poly([a - 2, y, a + 2, y, a + 2, y + 4 / n, a - 2, y + 4 / n], tone(col, 0.16));
          }
          c.restore();
        },
        bed: (a, b, w, d) => {
          G.poly([a, b, a + w, b, a + w, b + d, a, b + d], '#8a5f42');
          const R = GT.rng((a * 91 + b * 17) | 0),
            cols = ['#ff5f7f', '#ffd23f', '#ffffff', '#ff8fbb', '#b07fe0'];
          for (let i = 0; i < w * d * 60 + 4; i++) {
            const q = put(a + 0.04 + R() * (w - 0.08), b + 0.04 + R() * (d - 0.08));
            oval(c, q[0], q[1] - 1, 2.6, 2, '#4fa845');
            if (i % 2) oval(c, q[0], q[1] - 3, 1.7, 1.6, cols[i % 5]);
          }
        },
      };
    return G;
  };
  // Draw a whole building at once, for buttons and for the see-through one under the pointer.
  art.wholeBuilding = function (c, type, lvl, e, d, t) {
    const plan = art.plan(type, lvl, d),
      K = Kit(e, plan.w, plan.d),
      env = { still: true, icon: true, wx: 0.5, side: 1, blow: 0.7, day: 1, step: 5 };
    if (plan.ground) plan.ground(art.groundPen(c, (a, b) => K.at(a, b, 0)));
    const L = plan.parts
      .map(p => {
        const u = K.view(p.box[0], p.box[1]),
          v = K.view(p.box[2], p.box[3]);
        return { p, k: u[0] + u[1] + v[0] + v[1] };
      })
      .sort((a, b) => a.k - b.k);
    for (const { p } of L) {
      const k = Kit(e, plan.w, plan.d),
        o = Kit(e, plan.w, plan.d);
      k.icon = true;
      if (p.draw) {
        p.draw(k);
        k.paint(c);
      }
      if (p.live) p.live(c, k, t || 0, env);
      if (p.over) {
        p.over(o);
        o.paint(c);
      }
    }
  };
  const TALL = {
    club: [2.6, 2.8, 4.9, 6],
    snack: [1.9, 1.9],
    toilet: [1.75],
    bench: [0.6],
    shed: [1.9, 2.3, 3.3],
    trolley: [1.7],
    cabin: [2.3],
    villa: [3],
    academy: [2.2],
    play: [2.6],
    lounge: [2.1],
    tribune: [2.6],
    sims: [2.1],
    sprink: [0.5],
    shop: [1.8, 2.9, 4.1, 4.8],
    putt: [0.7],
    range: [1.7, 1.6, 2.9, 2.9],
    crazy: [2.3],
    school: [3.1],
    buggy: [1.5],
    cafe: [2.5],
    park: [0.9],
    fount: [1.7],
    statue: [2],
  };
  art.tall = (type, lvl) => {
    const t = TALL[type] || art.plan(type, 0).tallest || [1];
    return t[Math.min(lvl || 0, t.length - 1)];
  };
  art.buildIcon = function (ctx, type, lvl, w, h, fit) {
    if (!GT.BUILDS[type]) return;
    const d = type === 'range' ? 7 : undefined,
      p = art.plan(type, lvl, d),
      H = art.tall(type, lvl),
      pad = type === 'bench' || type === 'sprink' ? 0.3 : 0;
    fit(ctx, [-p.d * 32 * (1 - pad), -H * U + (p.w + p.d) * 5 + pad * 10, p.w * 32 * (1 - pad), (p.w + p.d) * 16 * (1 - pad * 0.6)], w, h, c =>
      art.wholeBuilding(c, type, lvl, 0, d, 0.3),
    );
  };
})();
