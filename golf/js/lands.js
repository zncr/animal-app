/* More courses in the same country. Three plots near the towns are for sale, each as big as the land the player starts on. Once
 * bought, a plot is a course of its own (club.js runs the one you are not at) with the same towns, neighbours and roads round it,
 * so either course can be seen from the other. Nothing here needs a page.
 *
 * A course on a plot remembers W.near = {of: the id of the course whose country it is, k: which plot, x, y: how far off, by: how busy it is there}. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    N = GT.N,
    MID = N / 2,
    clamp = GT.clamp;
  const REACH = 262, // how far off the middle of a plot may lie
    STEP = 4,
    STARS = 3; // nobody sells a second course to a club with fewer
  const NAMES = {
    park: ['Long Acre', 'Kettle Farm', 'Magpie Meadow', 'Turnip End', 'Old Orchard', 'Hare Hill', 'Nine Elms', 'Puddle Farm'],
    links: ['Marram Farm', 'Curlew Common', 'Shrimper’s Field', 'Thistle Bank', 'Sandpiper Farm', 'Breezy Acre'],
    desert: ['Dusty Acre', 'Coyote Flat', 'Red Rock Farm', 'Tumbleweed End', 'Date Palm Farm', 'Scorpion Field'],
    mountain: ['Larch Farm', 'Marmot Meadow', 'Cowbell Common', 'Gentian Field', 'Eagle Croft', 'Hayloft Farm'],
  };
  const LINES = ['The farmer is retiring to somewhere without mud.', 'Good grass, a gate that squeaks and no golf at all.', 'It was going to be a car park. You could save it.', 'Two scarecrows are included in the price.', 'The cows are sorry to go, but not very.', 'The neighbours have asked for something quiet. Golf is nearly quiet.'];
  const DEAR = { park: 1, links: 1.15, desert: 0.85, mountain: 0.95 };

  // The course whose country this is: the course itself, unless it stands on a plot of another.
  const root = (GT.rootOf = W => (W && W.near && GT.S && GT.S.sites.find(s => s.id === W.near.of && s !== W && !s.near)) || W);
  const family = W => {
    const R = root(W);
    return GT.S.sites.filter(s => s === R || root(s) === R);
  };
  GT.nearOf = W => (W && W.near && root(W) !== W ? W.near : null);

  /* ---------- where the plots are ---------- */
  // Miles by road for so many squares on the map, the other way round from region.js.
  const milesFor = d => Math.round(clamp(3.5 * 12 ** ((d - 120) / 100), 1, 60) * 10) / 10;
  const rectBy = (x, y, p) => Math.hypot(Math.max(0, x - p.x, p.x - x - N), Math.max(0, y - p.y, p.y - y - N)); // from a point to a plot at x, y
  // How many golfers live within reach of a place, against the first course.
  function busy(R, mx, my) {
    const G = GT.region(R),
      sum = f => G.towns.reduce((a, t) => a + t.town.from ** 0.8 * Math.exp(-f(t) / 11), 0);
    return clamp((sum(t => milesFor(Math.hypot(t.x - mx, t.y - my))) / sum(t => t.town.miles)) ** 0.2, 0.9, 1.25);
  }
  const made = new WeakMap();
  // The three plots of a course's own country: [{k, x, y (its back left corner), town, by, name, line, seed}].
  GT.lots = function (W) {
    const R = root(W);
    let L = made.get(R);
    if (L) return L;
    const G = GT.region(R),
      r = GT.rng(GT.hash(`${R.seed}.${R.id}.lots`)),
      free = [];
    for (let y = -REACH; y <= REACH; y += STEP)
      for (let x = -REACH; x <= REACH; x += STEP) {
        if (Math.max(x - N, -x - N, y - N, -y - N) < 10) continue;
        if (G.sea && [[x, y], [x + N, y], [x, y + N], [x + N, y + N]].some(p => GT.atSea(G.sea, p[0], p[1]) > -7)) continue; // prettier-ignore
        if (G.towns.some(t => rectBy(x, y, t) < t.R + 1) || G.clubs.some(c => rectBy(x, y, c) < c.R - 1)) continue;
        free.push({ x, y });
      }
    const open = q => !G.roads.some(L => L.some(p => rectBy(q.x, q.y, p) < 4)) && !G.lakes.some(p => rectBy(q.x, q.y, p) < p.a + 2);
    L = [];
    const names = NAMES[R.biome].slice(),
      lines = LINES.slice();
    // One by the city, one by a middling town and one by a village, as near as there is room.
    for (const set of [[5, 4], [3, 2], [1, 0]]) { // prettier-ignore
      const order = free
        .filter(q => L.every(p => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) >= N + 8))
        .map(q => ({ q, v: Math.min(...set.map(i => rectBy(q.x, q.y, G.towns[i]) - G.towns[i].R)) + Math.hypot(q.x, q.y) * 0.25 }))
        .sort((a, b) => a.v - b.v);
      const at = order.find(o => open(o.q));
      if (!at) continue;
      const { x, y } = at.q,
        mx = x + MID,
        my = y + MID,
        near = G.towns.reduce((a, t) => (Math.hypot(t.x - mx, t.y - my) - t.R < Math.hypot(a.x - mx, a.y - my) - a.R ? t : a));
      L.push({ k: L.length, x, y, town: near.i, by: Math.round(busy(R, mx, my) * 1000) / 1000, name: names.splice(r.int(0, names.length - 1), 1)[0], line: lines.splice(r.int(0, lines.length - 1), 1)[0], seed: 1 + (GT.hash(`${R.seed}.${R.id}.lot${L.length}`) >>> 0) % 999998 });
    }
    made.set(R, L);
    return L;
  };
  const siteOn = (R, k) => GT.S.sites.find(s => s.near && s.near.k === k && root(s) === R) || null;

  /* ---------- the drive to it ---------- */
  const drives = new WeakMap();
  // From the gate of a course on a plot to the nearest road, round whatever is in the way. In the squares of the first course.
  function drive(R, site) {
    let D = drives.get(site);
    if (D) return D;
    const G = GT.region(R),
      { x, y } = site.near,
      gate = { x: x + site.gate.x + 0.5, y: y + N },
      hub = { x: gate.x, y: y + N + 9 },
      far = 9,
      blocks = [{ x: 0, y: 0 }, ...GT.lots(R)],
      wet = p => GT.atSea(G.sea, p.x, p.y) > -3 || G.lakes.some(q => Math.hypot(q.x - p.x, q.y - p.y) < q.a + 2);
    const cost = (a, b) => {
      const len = Math.hypot(a.x - b.x, a.y - b.y),
        n = Math.max(1, Math.ceil(len / 3));
      let v = len;
      for (let k = 0; k <= n; k++) {
        const p = { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n };
        if (blocks.some(q => rectBy(q.x, q.y, p) < 3)) v += 200;
        else if (wet(p)) v += 90;
        else if (G.clubs.some(c => Math.hypot(c.x - p.x, c.y - p.y) < c.R)) v += 60;
        else if (G.towns.some(c => Math.hypot(c.x - p.x, c.y - p.y) < c.R * 0.6)) v += 6;
      }
      return v;
    };
    const fl = { x: x - far, y: y + N + 9 },
      fr = { x: x + N + far, y: y + N + 9 },
      bl = { x: x - far, y: y - far },
      br = { x: x + N + far, y: y - far },
      ends = [];
    for (const L of G.roads) for (let k = 0; k < L.length; k += 2) ends.push(L[k]);
    let best = null;
    for (const way of [[hub], [hub, fl], [hub, fr], [hub, fl, bl], [hub, fr, br]]) {
      let v = 0;
      for (let k = 1; k < way.length; k++) v += cost(way[k - 1], way[k]);
      const from = way[way.length - 1];
      for (const e of ends) {
        const d = Math.hypot(e.x - from.x, e.y - from.y);
        if (best && v + d >= best.v) continue;
        const all = v + cost(from, e);
        if (!best || all < best.v) best = { v: all, way: way.concat(e) };
      }
    }
    // A point every few squares, with the corners rounded off.
    D = [gate];
    for (const b of best.way) {
      const a = D[D.length - 1],
        n = Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 3));
      for (let k = 1; k <= n; k++) D.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    }
    for (let t = 0; t < 5; t++) {
      const O = D;
      D = O.map((p, i) => (i < 2 || i > O.length - 2 ? p : { x: (O[i - 1].x + O[i].x * 2 + O[i + 1].x) / 4, y: (O[i - 1].y + O[i].y * 2 + O[i + 1].y) / 4 }));
    }
    drives.set(site, D);
    return D;
  }
  // What lies on plots, as seen from a course: [{key, lot, site or null, x, y (from this course)}]. 'pr' is the first course.
  GT.plots = function (W) {
    if (!GT.hasRegion(W)) return [];
    const R = root(W),
      o = GT.nearOf(W) || { x: 0, y: 0, k: -1 },
      out = GT.lots(R)
        .filter(q => q.k !== o.k)
        .map(q => ({ key: 'p' + q.k, lot: q, site: siteOn(R, q.k), x: q.x - o.x, y: q.y - o.y }));
    if (R !== W) out.unshift({ key: 'pr', lot: null, site: R, x: -o.x, y: -o.y });
    return out;
  };
  GT.plotFor = (W, key) => GT.plots(W).find(p => p.key === key) || null;
  // The drives of all plots that have been bought, this one's too, in the squares of the course one is at.
  const moved = new WeakMap();
  GT.drives = function (W) {
    if (!GT.hasRegion(W)) return [];
    const R = root(W),
      o = GT.nearOf(W) || { x: 0, y: 0 };
    let kept = moved.get(W);
    if (!kept) moved.set(W, (kept = new Map()));
    return family(W)
      .filter(s => s !== R)
      .map(s => {
        if (!kept.has(s)) kept.set(s, drive(R, s).map(p => ({ x: p.x - o.x, y: p.y - o.y })));
        return kept.get(s);
      });
  };
  // How far off a plot is and which way, for the county map.
  GT.plotWay = p => ({ miles: milesFor(Math.hypot(p.x, p.y)), turn: Math.atan2(p.y, p.x) });

  /* ---------- the same country, seen from there ---------- */
  GT.kinRegion = function (W) {
    const o = GT.nearOf(W);
    if (!o) return null;
    const G = GT.region(root(W)),
      C = GT.county(W),
      go = p => ({ ...p, x: p.x - o.x, y: p.y - o.y });
    return {
      towns: G.towns.map(t => ({ ...go(t), town: C.towns[t.i] })),
      clubs: G.clubs.map(c => ({ ...go(c), door: go(c.door), holes: c.holes.map(h => ({ ...h, line: h.line.map(go), pin: go(h.pin), tee: go(h.tee), sand: h.sand.map(go), pond: h.pond && go(h.pond) })) })),
      roads: G.roads.map(L => L.map(go)),
      sea: G.sea && { ...G.sea, d: G.sea.d - o.x * G.sea.x - o.y * G.sea.y },
      lakes: G.lakes.map(go),
      base: G.base,
    };
  };
  GT.kinCounty = function (W) {
    const o = GT.nearOf(W);
    if (!o) return null;
    const R = root(W),
      C = GT.county(R),
      G = GT.region(R),
      way = p => ({ miles: milesFor(Math.hypot(p.x - o.x - MID, p.y - o.y - MID)), turn: Math.round(Math.atan2(p.y - o.y - MID, p.x - o.x - MID) * 1000) / 1000 }),
      blank = () => ({ n: C.towns.map(() => 0), far: 0, abroad: 0 });
    return { towns: C.towns.map((t, i) => Object.assign({}, t, way(G.towns[i]))), clubs: C.clubs.map((c, i) => way(G.clubs[i])), ads: {}, week: blank(), last: null, best: null };
  };
  // The neighbours are the same people, but they have not met this course yet.
  GT.kinRivals = function (W) {
    if (!GT.nearOf(W)) return null;
    return GT.rivals(root(W)).clubs.map(c => Object.assign(structuredClone(c), { happy: 0, today: 0, pts: 0, mp: null, score: [0, 0, 0], ours: false }));
  };
  // What is a course's own about a neighbour. Everything else about them is the same wherever one looks from.
  const OWN = new Set(['happy', 'today', 'pts', 'mp', 'score', 'ours']);
  function same() {
    const W = GT.W;
    if (!W || GT.S.demo) return;
    for (const s of family(W)) {
      if (s === W) continue;
      if (W.county && s.county)
        W.county.towns.forEach((t, i) => {
          for (const k of ['people', 'from', 'size', 'road']) s.county.towns[i][k] = t[k];
        });
      if (W.rivals && s.rivals)
        W.rivals.clubs.forEach((c, i) => {
          const q = s.rivals.clubs[i];
          for (const k in c) if (!OWN.has(k)) q[k] = c[k] && typeof c[k] === 'object' ? structuredClone(c[k]) : c[k];
        });
    }
  }
  GT.on('dayStart', same);

  // How the place itself changes the number of visitors: {by, near: the town it lies by}.
  GT.placePull = function (W) {
    const o = GT.nearOf(W);
    if (!o) return { by: 1, near: '' };
    const q = GT.lots(W)[o.k];
    return { by: o.by, near: q ? GT.county(W).towns[q.town].name : '' };
  };

  /* ---------- buying one ---------- */
  const best = () => GT.S.sites.reduce((a, s) => Math.max(a, s.stars), 1);
  GT.lotPrice = (W, q) => Math.round(GT.costOf(40000 * DEAR[root(W).biome] * q.by ** 1.8 * (1 + 0.3 * (family(W).length - 1))) / 500) * 500;
  GT.lotWhyNot = function (W, q) {
    if (!q || siteOn(root(W), q.k)) return 'That land is yours already.';
    if (!GT.free() && best() < STARS) return 'You need a club with three stars first.';
    return GT.can(GT.lotPrice(W, q)) ? null : 'You cannot afford that yet.';
  };
  GT.buyLot = function (W, k) {
    const S = GT.S,
      R = root(W),
      q = GT.lots(R)[k],
      why = GT.lotWhyNot(R, q);
    if (why) return { ok: false, why };
    GT.spend(GT.lotPrice(R, q), 'land');
    // The gate is at the front, where it is dry.
    let site = null;
    for (let t = 0; t < 12 && !site; t++) {
      const seed = q.seed + t,
        may = GT.starts(GT.makeSite(R.biome, seed, q.name, undefined, true)).filter(p => p.y === GT.BLOCKS - 2);
      may.sort((a, b) => Math.abs(a.x - 1.5) - Math.abs(b.x - 1.5));
      if (may.length || t === 11) site = GT.makeSite(R.biome, seed, q.name, may[0] || { x: 1, y: GT.BLOCKS - 2 }, true);
    }
    while (S.sites.some(s => s.id === site.id)) site.id += 'b';
    site.near = { of: R.id, k: q.k, x: q.x, y: q.y, by: q.by };
    site.rep = Math.min(40, 20 + (best() - 1) * 5);
    site.away = { net: 0, visitors: 0 };
    S.sites.push(site);
    GT.county(site);
    GT.rivals(site);
    GT.tell(`${q.name} is yours. People round ${GT.county(R).towns[q.town].name} have already heard of you.`, 'good', { place: GT.plots(W).some(p => p.key === 'p' + q.k) ? 'p' + q.k : 'pr' });
    GT.emit('site', site);
    return { ok: true, site, i: S.sites.length - 1 };
  };
  // The plot to think of first: one that can be had now, else the cheapest.
  GT.nextLot = function (W) {
    if (!GT.hasRegion(W)) return null;
    const L = GT.lots(W).filter(q => !siteOn(root(W), q.k));
    return L.sort((a, b) => GT.lotPrice(W, a) - GT.lotPrice(W, b))[0] || null;
  };
  GT.on('star', e => {
    if (e.stars !== STARS || GT.S.sites.length > 1 || GT.free() || !GT.hasRegion(e.W)) return;
    const q = GT.nextLot(e.W);
    if (q) GT.tell(`You can now open a second course. There is land for sale near ${GT.county(e.W).towns[q.town].name}: tap to see it.`, 'good', { place: 'p' + q.k });
  });

  GT.goodNear = function (o) {
    if (!o || typeof o !== 'object' || typeof o.of !== 'string' || ![o.k, o.x, o.y].every(Number.isFinite)) return undefined;
    return { of: o.of, k: clamp(Math.floor(o.k), 0, 2), x: clamp(o.x, -400, 400), y: clamp(o.y, -400, 400), by: Number.isFinite(o.by) ? clamp(o.by, 0.9, 1.25) : 1 };
  };
})();
