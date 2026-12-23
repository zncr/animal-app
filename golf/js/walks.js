/* Getting round: how long people wait at each hole, and paths from each green to the next tee. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { N, SURF } = GT;

  /* ---------- waiting ---------- */
  // hole.waits = {n: groups, s: seconds they stood about}. Each morning older days count for less, so the average follows what is happening now.
  const FADE = 0.6;
  const page = h => h.waits || (h.waits = { n: 0, s: 0 });
  const counts = grp => grp.kind === 'visitor' || grp.kind === 'member';
  GT.heldUp = function (grp, secs) {
    if (grp.h && counts(grp)) page(grp.h).s += secs;
  };
  // A group has teed off, or has given up on the hole.
  GT.waitOver = function (grp, h) {
    if (counts(grp)) page(h).n++;
  };
  GT.on('dayStart', () => {
    if (GT.W)
      for (const h of GT.W.holes)
        if (h.waits) {
          h.waits.n *= FADE;
          h.waits.s *= FADE;
        }
  });
  // Minutes on the clubhouse clock, the one the tee times go by.
  const MINUTES = ((GT.SHUT - GT.OPEN) * 60) / GT.DAY;
  GT.waitAt = h => (h.waits && h.waits.n >= 2 ? (h.waits.s / h.waits.n) * MINUTES : null);
  GT.waitText = v => (v === null ? 'Not known yet' : v < 1 ? 'No wait' : GT.plural(Math.max(1, Math.round(v)), 'minute'));
  GT.waitLevel = v => (v === null || v < 10 ? 0 : v < 30 ? 1 : 2); // hardly any, some, and long enough to grumble about
  GT.worstWait = function (W) {
    const L = GT.openHoles(W).filter(h => GT.waitAt(h) !== null).sort((a, b) => GT.waitAt(b) - GT.waitAt(a));
    return L[0] || null;
  };
  GT.goodWaits = o => {
    const ok = v => typeof v === 'number' && isFinite(v) && v >= 0;
    return o && typeof o === 'object' && ok(o.n) && ok(o.s) ? { n: Math.min(o.n, 1e5), s: Math.min(o.s, 1e7) } : null;
  };

  /* ---------- paths ---------- */
  // The cheapest way for a path. new: what a square that is not paved yet costs; wet: whether it may cross water, as a bridge.
  // It walks over greens, tees and fairways where it has to, but those are never paved.
  const GAP = { [SURF.GREEN]: 3, [SURF.TEE]: 2, [SURF.FAIRWAY]: 4, [SURF.SAND]: 12 };
  // Squares where balls are played: a path there would make them bounce, and people would be walking in the way.
  function played(W, L) {
    const near = new Uint8Array(N * N);
    for (const h of L)
      for (const p of h.line || [])
        for (let j = -4; j <= 4; j++)
          for (let i = -4; i <= 4; i++) if (i * i + j * j <= 18 && GT.inside(p.x + i, p.y + j)) near[GT.at(p.x + i, p.y + j)] = 1;
    return near;
  }
  function search(W, paved, near, from, to, fresh, wet) {
    const cost = i => {
      if (W.b[i] || !GT.owned(W, i % N, (i / N) | 0)) return 0;
      if (W.s[i] === SURF.PATH || paved.has(i)) return 0.4;
      if (W.s[i] === SURF.WATER) return wet ? fresh * 5 : 0;
      return GAP[W.s[i]] || fresh * (1 + (W.o[i] ? 1.5 : 0) + (W.s[i] === SURF.FLOWERS ? 2 : 0) + (near[i] ? 2.5 : 0));
    };
    const G = new Float64Array(N * N).fill(Infinity),
      F = new Int32Array(N * N).fill(-1),
      done = new Uint8Array(N * N),
      heap = [],
      b = GT.at(to.x, to.y),
      a = GT.at(from.x, from.y),
      tx = b % N,
      ty = (b / N) | 0;
    const push = (f, i) => {
      let k = heap.length;
      heap.push([f, i]);
      while (k && heap[(k - 1) >> 1][0] > f) {
        heap[k] = heap[(k - 1) >> 1];
        k = (k - 1) >> 1;
      }
      heap[k] = [f, i];
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop();
      if (heap.length) {
        let k = 0;
        for (;;) {
          let c = 2 * k + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= last[0]) break;
          heap[k] = heap[c];
          k = c;
        }
        heap[k] = last;
      }
      return top[1];
    };
    G[a] = 0;
    push(0, a);
    while (heap.length) {
      const i = pop();
      if (done[i]) continue;
      done[i] = 1;
      if (i === b) break;
      const x = i % N,
        y = (i / N) | 0;
      for (let dy = -1; dy < 2; dy++)
        for (let dx = -1; dx < 2; dx++) {
          const u = x + dx,
            v = y + dy;
          if ((!dx && !dy) || !GT.inside(u, v)) continue;
          const j = v * N + u,
            c = cost(j);
          if (done[j] || !c) continue;
          // round the corners of buildings and water, not across them, and straight over water
          if (dx && dy && (!cost(y * N + u) || !cost(v * N + x) || W.s[j] === SURF.WATER || W.s[i] === SURF.WATER)) continue;
          const g = G[i] + c * (dx && dy ? 1.414 : 1);
          if (g < G[j]) {
            G[j] = g;
            F[j] = i;
            push(g + 0.4 * Math.hypot(u - tx, v - ty), j);
          }
        }
    }
    if (!done[b]) return null;
    const way = [];
    for (let i = b; i >= 0; i = F[i]) way.push(i);
    way.reverse();
    const unpaved = way.filter(i => !paved.has(i) && W.s[i] !== SURF.PATH && !(W.s[i] in GAP));
    return { way, cells: unpaved };
  }
  const front = (W, b) => {
    const p = GT.door(b);
    return GT.inside(p.x, p.y) && !GT.whyNot(W, p.x | 0, p.y | 0) && W.s[GT.at(p.x, p.y)] !== SURF.WATER ? p : null;
  };

  /* Every walk between holes, in playing order, with the clubhouse at both ends: [{key, from, to, a, b, joined, cells, cost, none}].
   * from and to are numbers of holes, 0 for the clubhouse. none is true when no path would fit on the land that is owned. */
  let kept = null;
  GT.walks = function (W) {
    const L = GT.openHoles(W),
      club = W.builds.find(b => b.type === 'club'),
      at = club && front(W, club),
      mark = `${W.rev}|${W.builds.length}|${L.map(h => `${h.id}:${h.tee.x},${h.tee.y},${h.pin.x},${h.pin.y}`).join()}|${at ? at.x + ',' + at.y : ''}|${W.own.reduce((a, v) => a + v, 0)}`;
    if (kept && kept.W === W && kept.mark === mark) return kept.out;
    const no = h => W.holes.indexOf(h) + 1,
      paved = new Set(),
      near = played(W, W.holes),
      out = [];
    const legs = L.slice(1).map((h, k) => ({ key: L[k].id, from: no(L[k]), to: no(h), a: L[k].pin, b: h.tee }));
    if (at && L.length) {
      legs.unshift({ key: 'out', from: 0, to: no(L[0]), a: at, b: L[0].tee });
      legs.push({ key: L[L.length - 1].id, from: no(L[L.length - 1]), to: 0, a: L[L.length - 1].pin, b: at });
    }
    for (const q of legs) {
      const best = search(W, paved, near, q.a, q.b, 1, false) || search(W, paved, near, q.a, q.b, 1, true);
      q.cells = [];
      q.none = !best;
      q.joined = false;
      if (best) {
        const now = best.cells.length > 1 ? search(W, paved, near, q.a, q.b, 60, false) : best;
        q.joined = best.cells.length < 2 || (!!now && now.cells.length < 2 && now.way.length <= best.way.length * 1.7 + 4);
        if (!q.joined) q.cells = best.cells;
      }
      q.cost = Math.round(q.cells.reduce((a, i) => a + GT.paintCost(W, i, SURF.PATH), 0));
      q.cells.forEach(i => paved.add(i));
      out.push(q);
    }
    kept = { W, mark, out };
    return out;
  };
  GT.walkFrom = (W, h) => GT.walks(W).find(q => q.key === h.id) || null;
  GT.walkName = q => `${q.from ? 'hole ' + q.from : 'the clubhouse'} to ${q.to ? 'hole ' + q.to : 'the clubhouse'}`;
  // What it would take to join everything up: {n: walks without a path, cost, none: walks where nothing fits}.
  GT.pathsLeft = function (W) {
    const L = GT.walks(W),
      need = L.filter(q => q.cells.length);
    return { n: need.length, cost: need.reduce((a, q) => a + q.cost, 0), none: L.filter(q => q.none) };
  };
  // Lay the path from one hole, or every path that is missing. It is one step for Undo.
  GT.layPaths = function (key) {
    const L = GT.walks(GT.W).filter(q => q.cells.length && (key === undefined || q.key === key));
    if (!L.length) return { ok: false, cost: 0, why: 'There is a path already.' };
    const cells = [...new Set([].concat(...L.map(q => q.cells)))];
    const r = GT.edit(L.length > 1 ? 'Paths between holes' : 'Path between holes', (e, W) => GT.lay(e, W, cells, SURF.PATH));
    return Object.assign(r, { n: L.length });
  };
})();
