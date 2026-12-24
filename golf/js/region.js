/* The country round the player's land: where the towns and the rival clubs of the county lie, the roads between them, the sea, and
 * every hole a rival has built or will build. Worked out from the county (county.js) and never saved. Nothing here needs a page.
 *
 * It uses the same squares as the player's land, which runs from 0 to 96. GT.region(W) gives
 * { towns: [{i, x, y, R}], clubs: [{i, x, y, R, door, holes: 18 of them}], roads: [[{x, y}]], sea: {x, y, d} or null, lakes: [{x, y, a, b}], base } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    N = GT.N,
    clamp = GT.clamp,
    MID = N / 2,
    TAU = Math.PI * 2;
  const CLUB_R = 40, // squares from the middle of a rival's course to its edge
    FAR = 236; // places lie within this distance of the player's middle, across and down
  GT.FAR = FAR + 34; // and the camera stops here

  // Houses in a town of so many people, and how far from its middle they reach.
  GT.townHouses = people => Math.round(clamp(8 * (people / 900) ** 0.62, 5, 380));
  const PITCH = 2.5;
  const townR = people => Math.sqrt((GT.townHouses(people) * PITCH * PITCH * 1.75) / Math.PI) + 2;
  // How far a point is outside the player's land, and 0 inside it.
  const outside = (GT.outsideBy = (x, y) => Math.hypot(Math.max(0, -x, x - N), Math.max(0, -y, y - N)));

  /* ---------- the coast ---------- */
  // If the land has the sea along whole sides, the coast goes on in a line from there. x, y: the way to the open sea. d: how far off it starts.
  function coast(W) {
    const side = f => {
        let n = 0;
        for (let k = 0; k < N; k++) {
          const [x, y] = f(k);
          n += W.s[y * N + x] === GT.SURF.WATER;
        }
        return n > N * 0.8;
      },
      s = { x: 0, y: 0 };
    if (side(k => [0, k])) s.x--;
    if (side(k => [N - 1, k])) s.x++;
    if (side(k => [k, 0])) s.y--;
    if (side(k => [k, N - 1])) s.y++;
    const len = Math.hypot(s.x, s.y);
    return len ? { x: s.x / len, y: s.y / len, d: s.x && s.y ? 0 : MID } : null;
  }
  // Squares from the coast: above 0 at sea, below 0 on land.
  const atSea = (GT.atSea = (sea, x, y) => (sea ? (x - MID) * sea.x + (y - MID) * sea.y - sea.d : -999));

  /* ---------- a rival's eighteen holes ---------- */
  function course(r, door) {
    const L = [],
      flip = r() < 0.5 ? 1 : -1;
    let house;
    const add = pts => {
      const pin = pts[pts.length - 1],
        before = pts[pts.length - 2],
        a = Math.atan2(pin.y - before.y, pin.x - before.x),
        sand = [];
      for (let k = r.int(1, 3); k > 0; k--) {
        const b = a + r.pick([-1, 1]) * r.range(0.9, 2.2);
        sand.push({ x: pin.x + Math.cos(b) * 3.2, y: pin.y + Math.sin(b) * 3.2, a: r.range(0.9, 1.5), b: r.range(0.7, 1), t: b });
      }
      L.push({ line: pts, pin, tee: pts[0], sand, wide: r.range(3.4, 4.6), green: r.range(1.9, 2.4), pond: r() < 0.22 ? { x: pts[2].x + Math.sin(a) * 4.6 * flip, y: pts[2].y - Math.cos(a) * 4.6 * flip, a: r.range(2, 3.2), b: r.range(1.3, 1.9) } : null });
    };
    if (r() < 0.5) {
      // Two loops, the short one first. The house stands between them, where the drive comes in.
      house = { x: Math.cos(door) * 23.5, y: Math.sin(door) * 23.5 };
      for (const [n, R0] of [[6, 14.5], [12, 32]]) // prettier-ignore
        for (let k = 0; k < n; k++) {
          const span = (TAU - 9 / R0) / n,
            from = door + flip * (4.5 / R0 + k * span + 1.7 / R0),
            to = from + flip * (span - 3.6 / R0),
            wave = r.range(-3, 3),
            pts = [];
          for (let j = 0; j <= 6; j++) {
            const a = from + ((to - from) * j) / 6,
              R = R0 + Math.sin((j / 6) * Math.PI) * wave;
            pts.push({ x: Math.cos(a) * R, y: Math.sin(a) * R });
          }
          add(pts);
        }
    } else {
      // Six lanes there and back, the nearest to the house first.
      house = { x: Math.cos(door) * 36, y: Math.sin(door) * 36 };
      const ax = -Math.sin(door),
        ay = Math.cos(door);
      for (let l = 0; l < 6; l++) {
        const out = 25 - l * 11.6,
          half = Math.sqrt(38 * 38 - out * out) - 1.5,
          dir = l % 2 ? -1 : 1;
        for (let k = 0; k < 3; k++) {
          const s = -half + ((2 * half) / 3) * k + 1.8,
            e = -half + ((2 * half) / 3) * (k + 1) - 1.8,
            wave = r.range(-2.4, 2.4),
            pts = [];
          for (let j = 0; j <= 6; j++) {
            const t = (s + ((e - s) * j) / 6) * dir * flip,
              o = out + Math.sin((j / 6) * Math.PI) * wave;
            pts.push({ x: ax * t + Math.cos(door) * o, y: ay * t + Math.sin(door) * o });
          }
          add(pts);
        }
      }
    }
    return { house, holes: L };
  }

  /* ---------- where everything lies ---------- */
  function spread(L, sea) {
    const push = (p, x, y) => {
      p.x += x;
      p.y += y;
    };
    for (let k = 0; k < 400; k++) {
      let moved = 0;
      for (let i = 0; i < L.length; i++) {
        const a = L[i];
        for (let j = 0; j < i; j++) {
          const b = L[j],
            d = Math.hypot(a.x - b.x, a.y - b.y) || 1,
            gap = a.R + b.R + 9 - d;
          if (gap <= 0) continue;
          moved = Math.max(moved, gap);
          const x = (((a.x - b.x) / d) * gap) / 2,
            y = (((a.y - b.y) / d) * gap) / 2;
          push(a, x, y);
          push(b, -x, -y);
        }
        const near = a.R + 12 - outside(a.x, a.y);
        if (near > 0) {
          const d = Math.hypot(a.x - MID, a.y - MID) || 1;
          push(a, ((a.x - MID) / d) * near, ((a.y - MID) / d) * near);
          moved = Math.max(moved, near);
        }
        const wet = atSea(sea, a.x, a.y) + a.R + 14;
        if (sea && wet > 0) {
          push(a, -sea.x * wet, -sea.y * wet);
          moved = Math.max(moved, wet);
        }
        a.x = clamp(a.x, MID - FAR + a.R * 0.4, MID + FAR - a.R * 0.4);
        a.y = clamp(a.y, MID - FAR + a.R * 0.4, MID + FAR - a.R * 0.4);
      }
      if (moved < 0.05) break;
    }
  }
  const crosses = (a, b, box) => {
    // Does the way from a to b come within `box` squares of the player's land?
    const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 3);
    for (let k = 0; k <= n; k++) if (outside(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n) < box) return true;
    return false;
  };
  const passes = (a, b, q, R) => {
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1,
      t = clamp(((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / L2, 0, 1);
    return Math.hypot(a.x + (b.x - a.x) * t - q.x, a.y + (b.y - a.y) * t - q.y) < R;
  };
  // As few miles of road as will reach everybody, starting at the player's gate and going round the land and the courses.
  function network(W, towns, clubs, sea, r) {
    const gate = { x: W.gate.x + 0.5, y: N },
      hub = { x: gate.x, y: N + 13 },
      far = 13,
      nodes = [hub, ...[[-far, -far], [N + far, -far], [N + far, N + far], [-far, N + far]].map(([x, y]) => ({ x, y, spare: true })), ...towns.map(t => ({ x: t.x, y: t.y, t })), ...clubs.map(c => ({ x: c.door.x, y: c.door.y, c }))].filter(q => atSea(sea, q.x, q.y) < -4), // prettier-ignore
      inn = new Set([nodes[0]]),
      links = [];
    while (inn.size < nodes.length) {
      let best = null;
      for (const a of inn)
        for (const b of nodes) {
          if (inn.has(b)) continue;
          let d = Math.hypot(a.x - b.x, a.y - b.y);
          if (crosses(a, b, 9)) d += 900;
          for (const c of clubs) if (passes(a, b, c, a.c === c || b.c === c ? CLUB_R - 6 : CLUB_R + 1)) d += 300;
          if (!best || d < best.d) best = { a, b, d };
        }
      inn.add(best.b);
      links.push(best);
    }
    // Corners that lead nowhere are dropped.
    for (let again = true; again; ) {
      again = false;
      for (const q of nodes) {
        if (!q.spare) continue;
        const L = links.filter(l => l.a === q || l.b === q);
        if (L.length === 1) {
          links.splice(links.indexOf(L[0]), 1);
          again = true;
        }
      }
    }
    const roads = [[gate, { x: gate.x, y: N + 7 }, hub]];
    for (const { a, b, d } of links) {
      const len = Math.hypot(a.x - b.x, a.y - b.y),
        bend = d > 300 ? 0 : clamp(len * 0.09, 0, 9) * r.pick([-1, 1]),
        n = Math.max(2, Math.ceil(len / 6)),
        L = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n,
          o = Math.sin(t * Math.PI) * bend;
        L.push({ x: a.x + (b.x - a.x) * t - ((b.y - a.y) / len) * o, y: a.y + (b.y - a.y) * t + ((b.x - a.x) / len) * o });
      }
      roads.push(L);
    }
    // Two roads that meet at a corner of the player's land become one, with a bend instead of a corner.
    for (const q of nodes.filter(q => q.spare)) {
      const L = roads.filter(R => [R[0], R[R.length - 1]].some(p => Math.hypot(p.x - q.x, p.y - q.y) < 0.1));
      if (L.length !== 2) continue;
      const near = p => Math.hypot(p.x - q.x, p.y - q.y) < 0.1,
        a = near(L[0][0]) ? L[0].slice().reverse() : L[0],
        b = near(L[1][0]) ? L[1] : L[1].slice().reverse(),
        M = a.concat(b.slice(1)),
        at = a.length - 1;
      for (let k = 0; k < 14; k++) {
        const O = M.map(p => ({ ...p }));
        for (let i = Math.max(1, at - 4); i <= Math.min(M.length - 2, at + 4); i++) M[i] = { x: (O[i - 1].x + O[i].x + O[i + 1].x) / 3, y: (O[i - 1].y + O[i].y + O[i + 1].y) / 3 };
      }
      roads.splice(roads.indexOf(L[0]), 1);
      roads.splice(roads.indexOf(L[1]), 1, M);
    }
    return roads;
  }
  const kept = new WeakMap();
  // Only for a game of one's own: the course on the title page and the hole of the day float by themselves.
  GT.hasRegion = W => !!W && !!GT.S && !GT.S.demo && !!GT.county;
  GT.region = function (W) {
    const old = kept.get(W);
    if (old) return old;
    const kin = GT.kinRegion && GT.kinRegion(W); // a second course sees the country of the first (lands.js)
    if (kin) {
      kept.set(W, kin);
      return kin;
    }
    const C = GT.county(W),
      r = GT.rng(GT.hash(`${W.seed}.${W.id}.region`)),
      sea = coast(W),
      way = miles => 120 + 100 * clamp(Math.log(miles / 3.5) / Math.log(12), 0, 1),
      at = q => {
        const p = { x: MID + Math.cos(q.turn) * way(q.miles), y: MID + Math.sin(q.turn) * way(q.miles) },
          wet = atSea(sea, p.x, p.y);
        return sea && wet > 0 ? { x: p.x - 2 * wet * sea.x, y: p.y - 2 * wet * sea.y } : p;
      },
      towns = C.towns.map((t, i) => Object.assign({ i, town: t, R: Math.min(38, townR(Math.min(600000, t.from * 4))) }, at(t))),
      clubs = C.clubs.map((c, i) => Object.assign({ i, R: CLUB_R }, at(c)));
    spread([...towns, ...clubs], sea);
    for (const c of clubs) {
      const door = Math.atan2(MID - c.y, MID - c.x) + r.range(-0.4, 0.4),
        q = course(GT.rng(GT.hash(`${W.seed}.${W.id}.course${c.i}`)), door),
        move = p => ({ ...p, x: p.x + c.x, y: p.y + c.y });
      c.turn = door;
      c.door = move(q.house);
      c.holes = q.holes.map(h => ({ ...h, line: h.line.map(move), pin: move(h.pin), tee: move(h.tee), sand: h.sand.map(move), pond: h.pond && move(h.pond) }));
    }
    const lakes = [];
    if (W.biome !== 'desert')
      for (let k = 0; k < 60 && lakes.length < 4; k++) {
        const q = { x: MID + r.range(-FAR, FAR), y: MID + r.range(-FAR, FAR), a: r.range(9, 19), b: r.range(6, 11) };
        if (outside(q.x, q.y) < q.a + 14 || atSea(sea, q.x, q.y) > -q.a - 10) continue;
        if ([...towns, ...clubs].some(p => Math.hypot(p.x - q.x, p.y - q.y) < p.R + q.a + 5)) continue;
        if (lakes.some(p => Math.hypot(p.x - q.x, p.y - q.y) < p.a + q.a + 20)) continue;
        lakes.push(q);
      }
    const roads = network(W, towns, clubs, sea, r).filter(L => L.length > 1),
      dry = lakes.filter(q => !roads.some(L => L.some(p => Math.hypot(p.x - q.x, p.y - q.y) < q.a + 4))),
      G = { towns, clubs, roads, sea, lakes: dry, base: W.biome === 'links' ? 0 : W.biome === 'mountain' ? 2.4 : 1.6 };
    kept.set(W, G);
    return G;
  };

  /* ---------- the houses of a town ---------- */
  const plots = new WeakMap();
  // The plots of a town, the middle ones first. A town of more people has filled more of them.
  GT.townPlots = function (t) {
    let L = plots.get(t);
    if (L) return L;
    const r = GT.rng(GT.hash(t.town.name + t.i)),
      n = Math.ceil(t.R / PITCH) + 6;
    L = [];
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        if (((i % 4) + 4) % 4 === 2 || ((j % 4) + 4) % 4 === 2) continue; // streets
        const x = i * PITCH + r.range(-0.2, 0.2),
          y = j * PITCH + r.range(-0.2, 0.2);
        L.push({ x: t.x + x, y: t.y + y, d: Math.hypot(x, y) + r.range(0, 2.6), i, j, w: r.range(1.3, 1.85), l: r.range(1.3, 1.85), z: r(), c: r.int(0, 11) });
      }
    L.sort((a, b) => a.d - b.d);
    L.length = Math.min(L.length, 400);
    plots.set(t, L);
    return L;
  };
  // What a passer-by would notice has changed: houses in a town; holes, stars and work at a club.
  GT.placeLook = function (W, key) {
    if (key[0] === 'p') {
      const p = GT.plotFor(W, key);
      return p && p.site ? `${p.site.rev}|${p.site.holes.length}|${p.site.stars}` : 'sale';
    }
    const G = GT.region(W),
      i = +key.slice(1);
    if (key[0] === 't') return `${GT.townHouses(G.towns[i].town.people)}|${G.towns[i].town.size}`;
    const c = GT.rivals(W).clubs[i];
    return `${c.holes}|${c.stars}|${c.work ? 1 : 0}|${c.a}${c.b}`;
  };

  /* ---------- the height of the ground out there ---------- */
  // Next to the player's land it is as high as the land is there, and it evens out within a few steps.
  const BLEND = (GT.BLEND = 26);
  GT.outHeight = function (W, x, y) {
    const d = outside(x, y);
    if (!d) return GT.heightAt(W, x, y);
    const base = GT.region(W).base;
    if (d >= BLEND) return base;
    const t = 1 - d / BLEND;
    // Further out it follows a longer stretch of the edge, so that a bump there does not run on as a ridge.
    let h = 0;
    for (let k = -2; k < 3; k++) {
      const m = k * d * 0.4;
      h += GT.heightAt(W, clamp(clamp(x, 0, N) + (y < 0 || y > N ? m : 0), 0, N), clamp(clamp(y, 0, N) + (x < 0 || x > N ? m : 0), 0, N));
    }
    return base + (h / 5 - base) * t * t * (3 - 2 * t);
  };
})();
