/* The picture: where things are on the screen, the camera, the land (kept in pieces as bitmaps and redrawn only where it changed),
 * everything that stands or moves on it sorted from back to front, light, shadows and weather, and finding what is under a finger.
 * The first part, down to "drawing starts here", needs no page, so tests can use it. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    N = GT.N,
    VN = N + 1,
    { SURF, OBJ, PLOT, PLOTS } = GT,
    TAU = Math.PI * 2,
    clamp = GT.clamp,
    lerp = GT.lerp;
  const HX = 32,
    HY = 16,
    HZ = 40,
    TOP = 12.5; // half a square across and down, one unit of height, and the highest land there is

  /* ---------- from the map to the screen and back ---------- */
  // x, y: the point of the map in the middle of the screen. up: the height of that point. r: quarter turns. dpr: canvas pixels to a CSS pixel.
  const vw = (GT.view = { x: N / 2, y: N / 2, z: 1, r: 0, w: 1280, h: 800, dpr: 1, up: 0 });
  // The map turned r quarter turns: u runs to the lower right of the screen and v to the lower left.
  const turnU = (x, y, r) => (r === 0 ? x : r === 1 ? N - y : r === 2 ? N - x : y);
  const turnV = (x, y, r) => (r === 0 ? y : r === 1 ? x : r === 2 ? N - y : N - x);
  const backX = (u, v, r) => (r === 0 ? u : r === 1 ? v : r === 2 ? N - u : N - v);
  const backY = (u, v, r) => (r === 0 ? v : r === 1 ? N - u : r === 2 ? N - v : u);
  // Is there country round the land (region.js), or does it float by itself, as on the title page?
  const wideOpen = () => !!GT.hasRegion && GT.hasRegion(GT.W);
  const ground = (x, y) => (!GT.W ? 0 : (x < 0 || y < 0 || x > N || y > N) && wideOpen() ? GT.outHeight(GT.W, x, y) : GT.heightAt(GT.W, x, y));
  // How far the camera may go, and how far out it may zoom.
  const LOW = N / 2 - (GT.FAR || N / 2),
    HIGH = N / 2 + (GT.FAR || N / 2);
  // From a second course (lands.js) the same country lies further to one side.
  const aside = key => (GT.nearOf && GT.nearOf(GT.W) ? GT.nearOf(GT.W)[key] : 0);
  const keep = (v, key) => (wideOpen() ? clamp(v, LOW - aside(key), HIGH - aside(key)) : clamp(v, 0, N));
  const leastZoom = () => (wideOpen() ? GT.FAR_ZOOM : GT.MIN_ZOOM);
  let seenX = NaN,
    seenY = NaN,
    seenW = null,
    camX = 0,
    camY = 0;
  const noted = () => {
    seenX = vw.x;
    seenY = vw.y;
    seenW = GT.W;
  };
  // World pixels (zoom 1) of the middle of the screen. If somebody set the view by hand, its height is looked up again.
  function aimCamera() {
    if (vw.x !== seenX || vw.y !== seenY || GT.W !== seenW) {
      vw.up = ground(vw.x, vw.y);
      noted();
    }
    const u = turnU(vw.x, vw.y, vw.r),
      v = turnV(vw.x, vw.y, vw.r);
    camX = (u - v) * HX;
    camY = (u + v) * HY - vw.up * HZ;
  }
  const worldX = (x, y) => (turnU(x, y, vw.r) - turnV(x, y, vw.r)) * HX;
  const worldY = (x, y, h) => (turnU(x, y, vw.r) + turnV(x, y, vw.r)) * HY - h * HZ;
  GT.toScreen = function (x, y, h) {
    aimCamera();
    if (h === undefined) h = ground(x, y);
    return { x: (worldX(x, y) - camX) * vw.z + vw.w / 2, y: (worldY(x, y, h) - camY) * vw.z + vw.h / 2 };
  };
  // Look along the line of sight from the nearest point it could touch to the furthest, and stop at the first ground.
  function groundUnder(wx, wy) {
    const open = wideOpen(),
      diff = wx / HX,
      high = d => (d * HY - wy) / HZ;
    const at = d => {
      const u = (d + diff) / 2,
        v = (d - diff) / 2,
        x = backX(u, v, vw.r),
        y = backY(u, v, vw.r);
      return !open && (x < 0 || y < 0 || x > N || y > N) ? null : { x, y, gap: ground(x, y) - high(d) };
    };
    let last = null,
      dLast = 0;
    const most = (wy + TOP * HZ) / HY,
      least = wy / HY - 0.5;
    for (let d = open ? most : Math.min(2 * N, most); d >= (open ? least : Math.max(0, least)); d -= 0.4) {
      const p = at(d);
      if (!p) {
        last = null;
        continue;
      }
      if (p.gap >= 0) {
        if (!last) return p.gap < 0.25 ? p : null; // the cut side of the map
        let a = dLast,
          b = d;
        for (let k = 0; k < 18; k++) {
          const m = (a + b) / 2,
            q = at(m);
          if (q && q.gap >= 0) b = m;
          else a = m;
        }
        return at(b);
      }
      last = p;
      dLast = d;
    }
    return last && last.gap > -0.25 ? last : null;
  }
  // The point of the map under a point of the screen, on the player's land or outside it.
  GT.outAt = function (sx, sy) {
    aimCamera();
    return groundUnder((sx - vw.w / 2) / vw.z + camX, (sy - vw.h / 2) / vw.z + camY);
  };
  GT.fromScreen = function (sx, sy) {
    const p = GT.outAt(sx, sy);
    return p && p.x >= 0 && p.y >= 0 && p.x <= N && p.y <= N ? { x: clamp(p.x, 0, N - 1e-4), y: clamp(p.y, 0, N - 1e-4) } : null;
  };
  // Put the camera on world pixels (wx, wy), and name the place in the middle by the ground that is seen there.
  function centreOn(wx, wy) {
    const p = groundUnder(wx, wy);
    if (p) {
      vw.x = keep(p.x, 'x');
      vw.y = keep(p.y, 'y');
      vw.up = ((turnU(vw.x, vw.y, vw.r) + turnV(vw.x, vw.y, vw.r)) * HY - wy) / HZ;
      noted();
      return;
    }
    const s = (wy + vw.up * HZ) / HY,
      d = wx / HX;
    vw.x = keep(backX((s + d) / 2, (s - d) / 2, vw.r), 'x');
    vw.y = keep(backY((s + d) / 2, (s - d) / 2, vw.r), 'y');
    vw.up = ground(vw.x, vw.y);
    noted();
  }

  /* ---------- the camera ---------- */
  let glide = null;
  const moving = () => !(GT.settings && GT.settings.motion === false);
  GT.follow = null;
  GT.ghost = null;
  GT.heat = null;
  GT.hooks = { ground: [], top: [] };
  GT.extras = [];
  GT.extraBalls = [];
  GT.MIN_ZOOM = 0.35;
  GT.FAR_ZOOM = 0.035; // with the country round the land
  GT.MAX_ZOOM = 2.5;
  GT.panBy = function (dx, dy) {
    glide = null;
    aimCamera();
    centreOn(camX - dx / vw.z, camY - dy / vw.z);
  };
  GT.zoomBy = function (factor, sx, sy) {
    aimCamera();
    const z = clamp(vw.z * factor, leastZoom(), GT.MAX_ZOOM);
    if (z === vw.z) return;
    if (glide) glide.z = null;
    const ox = sx === undefined ? 0 : sx - vw.w / 2,
      oy = sy === undefined ? 0 : sy - vw.h / 2,
      wx = camX + ox / vw.z,
      wy = camY + oy / vw.z;
    vw.z = z;
    if (ox || oy) centreOn(wx - ox / z, wy - oy / z);
  };
  GT.turn = function (d) {
    aimCamera();
    vw.r = (vw.r + (d < 0 ? 3 : 1)) % 4;
    vw.up = ground(vw.x, vw.y);
  };
  GT.look = function (x, y, z, ms) {
    x = keep(x, 'x');
    y = keep(y, 'y');
    z = z ? clamp(z, leastZoom(), GT.MAX_ZOOM) : vw.z;
    if (!ms || !moving()) {
      vw.x = x;
      vw.y = y;
      vw.z = z;
      glide = null;
      seenX = NaN;
      return;
    }
    aimCamera();
    glide = { x0: vw.x, y0: vw.y, up0: vw.up, z0: vw.z, x, y, z, t: 0, ms };
  };
  function moveCamera(dt) {
    const f = GT.follow;
    if (f && f.x !== undefined) {
      aimCamera();
      const k = moving() ? 1 - Math.exp(-dt * 3.4) : 1;
      vw.x = lerp(vw.x, clamp(f.x, 0, N), k);
      vw.y = lerp(vw.y, clamp(f.y, 0, N), k);
      vw.up = lerp(vw.up, ground(vw.x, vw.y), k);
      noted();
      if (glide && glide.z) {
        vw.z = lerp(vw.z, glide.z, k);
        if (Math.abs(vw.z - glide.z) < 0.004) glide = null;
      }
      return;
    }
    if (!glide) return;
    glide.t = Math.min(1, glide.t + (dt * 1000) / glide.ms);
    const g = glide,
      e = g.t < 0.5 ? 4 * g.t ** 3 : 1 - (-2 * g.t + 2) ** 3 / 2;
    aimCamera();
    vw.x = lerp(g.x0, g.x, e);
    vw.y = lerp(g.y0, g.y, e);
    noted();
    vw.up = lerp(g.up0, ground(g.x, g.y), e);
    if (g.z) vw.z = lerp(g.z0, g.z, e);
    if (g.t >= 1) glide = null;
  }
  // How many world pixels of something standing at (u, v) are hidden from below by higher ground in front of it.
  function hiddenBy(u, v, h, r) {
    const W = GT.W,
      base = (u + v) * HY - h * HZ,
      far = Math.min(((TOP - h) * HZ) / (2 * HY), 16);
    let cut = 0;
    for (let k = 0.5; k < far; k += k < 3 ? 0.5 : 1) {
      const a = u + k,
        b = v + k;
      if (a >= N || b >= N) break;
      const top = (a + b) * HY - GT.heightAt(W, backX(a, b, r), backY(a, b, r)) * HZ;
      if (base - top > cut) cut = base - top;
    }
    return cut;
  }
  GT.hiddenAt = (x, y) => hiddenBy(turnU(x, y, vw.r), turnV(x, y, vw.r), ground(x, y), vw.r);

  GT.awayFromHome = () => wideOpen() && (vw.z < 0.28 || GT.outsideBy(vw.x, vw.y) > 10);
  // Back to the player's own land, if the camera has left it.
  GT.comeHome = function (ms) {
    if (!GT.awayFromHome()) return false;
    const h = GT.W.holes[0],
      p = h ? h.line[h.line.length >> 1] : { x: GT.W.gate.x, y: N - 14 };
    GT.follow = null;
    GT.look(p.x, p.y, vw.w < 700 ? 0.5 : 0.7, ms);
    return true;
  };

  /* ==================== drawing starts here ==================== */
  const art = GT.art;
  if (!art) return;
  const { css, mix, tone, oval, line, poly } = art;
  let cv = null,
    ctx = null,
    asked = { w: 1280, h: 800, dpr: 1 },
    clock = 0,
    frame = 0;

  /* ---------- how much detail this device can take ---------- */
  // 3 everything; 2 no reflections, glints or cloud shadows; 1 no small animated extras either; 0 also fewer canvas pixels.
  GT.detail = 3;
  const pace = { sum: 0, n: 0, good: 0, wait: 8, since: 99 };
  function setDetail(n) {
    if (GT.detail === n) return;
    GT.detail = n;
    pace.since = 0;
    fitCanvas();
  }
  function watchPace(dt, busy) {
    const want = GT.settings && GT.settings.detail;
    if (want === 'high') return setDetail(3);
    if (want === 'low') return setDetail(0);
    if (dt > 0.25 || busy) return;
    pace.since += dt;
    pace.sum += dt;
    pace.n++;
    if (pace.sum < 2) return;
    const avg = pace.sum / pace.n;
    pace.sum = pace.n = 0;
    if (avg > 0.024 && GT.detail > 0) {
      if (pace.since < pace.wait + 10) pace.wait = Math.min(120, pace.wait * 2);
      pace.good = 0;
      setDetail(GT.detail - 1);
    } // too much again so soon: wait longer before trying once more
    else if (avg < 0.0185 && GT.detail < 3) {
      pace.good += 2;
      if (pace.good >= pace.wait) {
        pace.good = 0;
        setDetail(GT.detail + 1);
      }
    } else pace.good = 0;
  }
  function fitCanvas() {
    vw.w = asked.w;
    vw.h = asked.h;
    vw.dpr = Math.min(asked.dpr, GT.detail > 0 ? 2 : 1.5);
    if (!cv) return;
    const w = Math.round(vw.w * vw.dpr),
      h = Math.round(vw.h * vw.dpr);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
  }
  GT.setCanvas = function (canvas) {
    cv = canvas;
    ctx = cv.getContext('2d', { alpha: false });
    fitCanvas();
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) document.fonts.ready.then(() => art.forget());
  };
  GT.resize = function (w, h, dpr) {
    asked = { w: Math.max(1, w), h: Math.max(1, h), dpr: dpr || 1 };
    fitCanvas();
  };

  /* ---------- colours of the land ---------- */
  // Kinds of ground from the lowest layer to the highest: where two meet, the higher one is drawn on top with a rounded edge.
  const BARE = 0,
    DEEP = 1,
    ROUGH = 2,
    FAIR = 3,
    TEE = 4,
    GREEN = 5,
    BED = 6,
    PATH = 7,
    SAND = 8,
    WATER = 9;
  const KIND = [];
  for (const [s, k] of [
    ['BARE', BARE],
    ['DEEP', DEEP],
    ['ROUGH', ROUGH],
    ['FAIRWAY', FAIR],
    ['TEE', TEE],
    ['GREEN', GREEN],
    ['FLOWERS', BED],
    ['PATH', PATH],
    ['SAND', SAND],
    ['WATER', WATER],
  ])
    KIND[SURF[s]] = k;
  const UNDER = { bench: -1, sprink: -1, shed: BARE, range: FAIR, putt: -1, phone: -1, oak: -1, arch: -1, falls: -1, castle: -1, balloon: FAIR }; // what the ground is like round a building; -1 is what grows there anyway
  const LOOKS = {
    park: {
      bare: '#cda873',
      deep: '#62a743',
      rough: '#7fc14d',
      fair: ['#97d555', '#83c747'],
      tee: '#9cda5c',
      green: ['#b9ec78', '#a5e066'],
      sand: '#f7e4ae',
      path: '#ecdcb6',
      water: ['#8fdcee', '#4fb9e4', '#2a86c8'],
      shore: '#d9c48e',
      soil: ['#a87446', '#c1905c', '#8a5c38'],
      stone: '#d8c4a0',
      haze: '#c4d2bd',
    },
    links: {
      bare: '#f0dda9',
      deep: '#bdb35c',
      rough: '#a3bd58',
      fair: ['#97cf5a', '#85c04e'],
      tee: '#9fd45e',
      green: ['#b3e673', '#a1da64'],
      sand: '#fbedc4',
      path: '#e2cf9f',
      water: ['#9fe6e4', '#46b6cf', '#1b78ab'],
      shore: '#f3e2b2',
      soil: ['#d9bd84', '#e6cf9c', '#b99a62'],
      stone: '#fff0c8',
      haze: '#d2d6c0',
    },
    desert: {
      bare: '#e59a5c',
      deep: '#a9a552',
      rough: '#bdb65a',
      fair: ['#8fd04c', '#7cc142'],
      tee: '#98d653',
      green: ['#aee566', '#9cd957'],
      sand: '#ffe9b8',
      path: '#f6dcb0',
      water: ['#93e6de', '#3cbfd2', '#1f8db6'],
      shore: '#f2cf94',
      soil: ['#c96a3e', '#e08a52', '#a34e30'],
      stone: '#f2b27a',
      haze: '#dfc7ae',
    },
    mountain: {
      bare: '#a9aaa4',
      deep: '#549a58',
      rough: '#74b85f',
      fair: ['#92d263', '#7fc356'],
      tee: '#9bd867',
      green: ['#b4e882', '#a2dd72'],
      sand: '#f4ead0',
      path: '#dbd0ba',
      water: ['#a4e2ee', '#4aa9de', '#2766b0'],
      shore: '#c9c5b4',
      soil: ['#8d8579', '#a59d90', '#6d665d'],
      stone: '#c9cbc8',
      haze: '#c3cfd0',
    },
  };
  const WHITE = '#f4f9ff';
  let pal = null,
    palKey = '',
    style = 1,
    settled = 0,
    settleWait = 1.5,
    settledOn = null,
    snowUntil = -1;
  // Snow on the ground: 0 none, 1 frost or a dusting, 2 deep. It settles and melts a step at a time.
  function settle(dt) {
    const s = GT.sky && GT.sky.kind,
      now = GT.S.day + GT.S.tod / 24,
      base = GT.seasonSnow(GT.W, GT.S.day, GT.S.tod);
    if (settledOn !== GT.W) snowUntil = -1;
    // Snow lies for most of a day after the last flake, thins to a white dusting, and is gone the day after.
    if (s === 'snow') snowUntil = now + 0.8;
    else if (snowUntil > now + 1) snowUntil = -1;
    const left = snowUntil - now,
      want = Math.max(base, left > 0 ? 2 : left > -0.6 && snowUntil > 0 ? 1 : 0, s === 'frost' ? 1 : 0);
    if (settledOn !== GT.W) {
      settledOn = GT.W;
      settled = want;
    }
    if (settled === want) {
      settleWait = 1.5;
      return;
    }
    settleWait -= dt;
    if (settleWait <= 0) {
      settled += Math.sign(want - settled);
      settleWait = want > settled ? 2.5 : 5;
    }
  }
  function palette() {
    const biome = GT.W.biome,
      season = GT.season(),
      key = `${biome}${season}${settled}`;
    if (key === palKey) return;
    palKey = key;
    art.snowy = settled === 2;
    art.season = season;
    const B = LOOKS[biome] || LOOKS.park,
      dry = biome === 'desert',
      deepSnow = settled === 2;
    const wild = c => {
      let q = art.rgb(c);
      if (season === 0) q = mix(q, '#a6dd55', dry ? 0.06 : 0.2);
      if (season === 1 && !dry) q = mix(q, '#e0cf55', biome === 'park' ? 0.22 : 0.1);
      if (season === 2 && !dry) q = mix(q, '#d3a53f', biome === 'links' ? 0.2 : 0.3);
      if (season === 3 && !dry) q = mix(q, '#b9c4a0', 0.38);
      return settled ? mix(q, WHITE, deepSnow ? 0.95 : 0.56) : q;
    };
    const mown = c => {
        let q = art.rgb(c);
        if (season === 1 && !dry) q = mix(q, '#d8d860', 0.08);
        if (season === 2) q = mix(q, '#cdb24a', 0.09);
        if (season === 3 && !dry) q = mix(q, '#c4d0a6', 0.2);
        return settled ? mix(q, WHITE, deepSnow ? 0.66 : 0.38) : q;
      },
      dust = c => (settled ? mix(c, WHITE, deepSnow ? 0.55 : 0.2) : art.rgb(c));
    const p = (pal = {
      biome,
      season,
      settled,
      deep: wild(B.deep),
      rough: wild(B.rough),
      fair: B.fair.map(mown),
      tee: mown(B.tee),
      green: B.green.map(mown),
      sand: dust(B.sand),
      path: dust(B.path),
      shore: dust(B.shore),
      bed: dust('#8b5e3f'),
      soil: B.soil,
      stone: B.stone,
      haze: art.rgb(B.haze),
      straw: art.rgb('#d8bd62'),
      earth: art.rgb('#b98a55'),
      snow: art.rgb(WHITE),
    });
    p.bare = deepSnow ? wild(B.bare) : dry || biome === 'mountain' ? (settled ? mix(B.bare, WHITE, 0.35) : art.rgb(B.bare)) : wild(B.bare);
    p.water = B.water.map(c => (deepSnow ? mix(c, '#dcecf8', 0.3) : art.rgb(c)));
    p.cut = mix(p.fair[1], p.rough, 0.55);
    p.collar = mix(p.green[1], tone(p.fair[1], -0.2), 0.7);
    p.line = biome === 'mountain' && !deepSnow ? (season === 1 ? 6.2 : 5.3) : 99;
    p.dim = DIM[biome] || DIM.park; // how high the snow lies
    slots.clear();
    slotCols.length = 0;
    inks.length = 0;
    seaInks.length = 0;
    treeTab.length = 0;
    style++;
  }
  // Shaded colours are worked out once and kept: a slot is a colour, and each has 128 steps of light.
  const slots = new Map(),
    slotCols = [],
    inks = [],
    seaInks = [],
    treeTab = [];
  function slot(c, dull) {
    const id = (dull ? 'd' : '') + css(c);
    let s = slots.get(id);
    if (s === undefined) {
      s = slotCols.length;
      slotCols.push(dull ? mix(mix(c, pal.haze, 0.46), '#7b8f86', 0.1) : c);
      slots.set(id, s);
    }
    return s;
  }
  // What a colour turns into on ground that faces away from the sun.
  const DIM = {
    park: c => [c[0] * 0.24, c[1] * 0.42 + 6, c[2] * 0.5 + 40],
    links: c => [c[0] * 0.42, c[1] * 0.44 + 2, c[2] * 0.5 + 24],
    desert: c => [c[0] * 0.56, c[1] * 0.36, c[2] * 0.34 + 14],
    mountain: c => [c[0] * 0.26, c[1] * 0.42 + 6, c[2] * 0.52 + 42],
  };
  function ink(s, L) {
    const q = clamp(Math.round((L - 0.35) * 98), 0, 127),
      id = s * 128 + q;
    if (inks[id]) return inks[id];
    const l = 0.35 + q / 98,
      c = slotCols[s];
    return (inks[id] = css(l < 1 ? mix(c, pal.dim(c), (1 - l) * 1.05) : mix(c, [255, 250, 178], (l - 1) * 0.95)));
  }
  // The same as numbers, for the country outside.
  function shadeOf(c, L, dull) {
    c = art.rgb(c);
    if (dull) c = mix(mix(c, pal.haze, 0.46), '#7b8f86', 0.1);
    L = clamp(L, 0.35, 1.65);
    return L < 1 ? mix(c, pal.dim(c), (1 - L) * 1.05) : mix(c, [255, 250, 178], (L - 1) * 0.95);
  }
  // Water by its distance from the shore.
  function sea(dull, D) {
    const q = clamp(Math.round(D * 6), 0, 30),
      id = q + (dull ? 40 : 0);
    if (seaInks[id]) return seaInks[id];
    const d = q / 6,
      w = pal.water,
      c = d < 1 ? mix(w[0], w[1], 0.35 + d * 0.65) : mix(w[1], w[2], Math.min(1, (d - 1) / 3.2));
    return (seaInks[id] = css(dull ? mix(c, pal.haze, 0.3) : c));
  }

  /* ---------- facts about the whole site, looked up while drawing ---------- */
  const deepV = new Float32Array(VN * VN);
  let bridge = new Uint8Array(N * N); // the path squares that stand over water
  let factsRev = -1,
    factsW = null;
  const isWater = (W, x, y) => GT.inside(x, y) && W.s[y * N + x] === SURF.WATER,
    isPath = (W, x, y) => GT.inside(x, y) && W.s[y * N + x] === SURF.PATH;
  const hash = (x, y, k) => {
    let h = Math.imul((x * 374761393 + y * 668265263 + (k || 0) * 69069) | 0, 1274126177);
    h ^= h >>> 15;
    return (Math.imul(h, 2246822519) >>> 8) / 16777216;
  };
  function facts(W) {
    if (factsRev === W.rev && factsW === W) return;
    factsRev = W.rev;
    factsW = W;
    // How far each corner in the water is from the shore: once down the map and once up it.
    const off = (a, b) => !GT.inside(a, b) || W.s[b * N + a] === SURF.WATER,
      near = (k, j, c) => {
        if (deepV[j] + c < deepV[k]) deepV[k] = deepV[j] + c;
      };
    for (let y = 0; y <= N; y++)
      for (let x = 0; x <= N; x++) deepV[y * VN + x] = off(x, y) && off(x - 1, y) && off(x, y - 1) && off(x - 1, y - 1) ? 9 : 0;
    for (let y = 0; y <= N; y++)
      for (let x = 0; x <= N; x++) {
        const k = y * VN + x;
        if (!deepV[k]) continue;
        if (x) near(k, k - 1, 1);
        if (y) {
          near(k, k - VN, 1);
          if (x) near(k, k - VN - 1, 1.4);
          if (x < N) near(k, k - VN + 1, 1.4);
        }
      }
    for (let y = N; y >= 0; y--)
      for (let x = N; x >= 0; x--) {
        const k = y * VN + x;
        if (!deepV[k]) continue;
        if (x < N) near(k, k + 1, 1);
        if (y < N) {
          near(k, k + VN, 1);
          if (x < N) near(k, k + VN + 1, 1.4);
          if (x) near(k, k + VN - 1, 1.4);
        }
      }
    bridge = GT.bridges(W).on;
  }
  function kindAt(W, x, y) {
    x = clamp(x, 0, N - 1);
    y = clamp(y, 0, N - 1);
    const i = y * N + x,
      s = W.s[i];
    if (bridge[i]) return WATER;
    if (s !== SURF.FLOOR) return KIND[s] === undefined ? ROUGH : KIND[s];
    const b = W.b && W.builds[W.b[i] - 1],
      k = b ? UNDER[b.type] : PATH;
    return k === undefined ? PATH : k < 0 ? KIND[GT.BIOMES[W.biome].native] : k;
  }
  // Light on a corner of the land, seen from side r: 1 is level ground, more faces the sun in the upper left. A little mottling keeps it alive.
  function lightAt(W, x, y, r) {
    const h = W.h,
      k = y * VN + x,
      hx = (h[k + (x < N ? 1 : 0)] - h[k - (x ? 1 : 0)]) / 2,
      hy = (h[k + (y < N ? VN : 0)] - h[k - (y ? VN : 0)]) / 2;
    const gu = r === 0 ? hx : r === 1 ? -hy : r === 2 ? -hx : hy,
      gv = r === 0 ? hy : r === 1 ? hx : r === 2 ? -hy : -hx,
      s = (gu * 0.78 - gv * 0.42) * 1.6;
    return (
      1 + s / (1 + Math.abs(s) * 1.1) + (h[k] - 1.8) * 0.012 + (hash(x, y, 3) - 0.5) * 0.035 + Math.sin(x * 0.55 + Math.sin(y * 0.4) * 2) * 0.018
    );
  }

  /* ---------- shapes on a piece of land ---------- */
  const CH = 8,
    NC = N / CH,
    C1 = CH + 1,
    CM = CH + 4;
  let K = 4; // a piece is 8 by 8 squares; K points to a square decide how round edges are
  const wob = (x, y) => Math.sin(x * 2.3 + Math.sin(y * 1.7) * 1.4) * 0.55 + Math.sin(y * 2.9 + x * 0.8 + 1) * 0.45;
  // How much one square counts at a distance d from its middle. Added up over squares this makes smooth, rounded shapes with the edge at 0.5.
  const weight = d => {
    d = Math.abs(d);
    const tent = d < 1 ? 1 - d : 0,
      soft = d < 0.5 ? 0.75 - d * d : d < 1.5 ? 0.5 * (1.5 - d) ** 2 : 0;
    return tent * 0.25 + soft * 0.75;
  };
  const PX = new Float64Array(C1 * C1),
    PY = new Float64Array(C1 * C1),
    Lt = new Float64Array(C1 * C1),
    Hv = new Float64Array(C1 * C1),
    Dv = new Float64Array(C1 * C1),
    kinds = new Uint8Array(CM * CM);
  let cx0 = 0,
    cy0 = 0,
    fields = {};
  // The share of ground of this layer or higher, on a fine grid over the piece. sx, sy shift it, for shaded edges. only: this layer alone.
  function field(layer, sx, sy, only) {
    const id = `${layer}|${sx || 0}|${sy || 0}|${only ? 1 : 0}`;
    if (fields[id]) return fields[id];
    const n = CH * K + 1,
      f = new Float32Array(n * n),
      tmp = new Float32Array(CM * n);
    const share = (g, s) => {
        const p = g / K + (s || 0),
          t = Math.floor(p);
        return [t + 1, weight(p - t + 0.5), weight(p - t - 0.5), weight(p - t - 1.5)];
      },
      row = i => clamp(i, 0, CM - 1);
    for (let gx = 0; gx < n; gx++) {
      const w = share(gx, sx);
      for (let j = 0; j < CM; j++) {
        let v = 0;
        for (let q = 0; q < 3; q++) {
          const k = kinds[j * CM + row(w[0] + q)];
          if (only ? k === layer : k >= layer) v += w[q + 1];
        }
        tmp[j * n + gx] = v;
      }
    }
    for (let gy = 0; gy < n; gy++) {
      const w = share(gy, sy),
        a = row(w[0]) * n,
        b = row(w[0] + 1) * n,
        c = row(w[0] + 2) * n;
      for (let gx = 0; gx < n; gx++)
        f[gy * n + gx] =
          tmp[a + gx] * w[1] +
          tmp[b + gx] * w[2] +
          tmp[c + gx] * w[3] +
          (wob(cx0 + gx / K, cy0 + gy / K) * 0.04 +
            wob((cx0 + gx / K) * 0.37 + 5, (cy0 + gy / K) * 0.41) * (layer >= WATER ? 0.09 : layer <= ROUGH ? 0.12 : 0.035));
    }
    return (fields[id] = f);
  }
  const both = (a, b, id) => {
    if (fields[id]) return fields[id];
    const f = new Float32Array(a.length);
    for (let i = 0; i < f.length; i++) f[i] = a[i] < b[i] ? a[i] : b[i];
    return (fields[id] = f);
  };
  // A field worked out from a rule about places in the piece, on the same grid.
  function made(id, rule) {
    if (fields[id]) return fields[id];
    const n = CH * K + 1,
      f = new Float32Array(n * n);
    for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) f[gy * n + gx] = rule(gx / K, gy / K);
    return (fields[id] = f);
  }
  const overV = (A, x, y) => {
    const i = Math.min(CH - 1, x | 0),
      j = Math.min(CH - 1, y | 0),
      u = x - i,
      v = y - j,
      k = j * C1 + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + C1] * (1 - u) + A[k + C1 + 1] * u) * v;
  };
  // The square in hand: its corners on the canvas, and a tiny overlap e so that no seams show.
  const Q = { ax: 0, ay: 0, bx: 0, by: 0, cx: 0, cy: 0, dx: 0, dy: 0, e: 0.02, e0: 0.02, more: 0.01, fine: 1, k: 0 };
  function pickSquare(i, j) {
    const k = j * C1 + i,
      m = k + C1;
    Q.k = k;
    Q.ax = PX[k];
    Q.ay = PY[k];
    Q.bx = PX[k + 1];
    Q.by = PY[k + 1];
    Q.cx = PX[m + 1];
    Q.cy = PY[m + 1];
    Q.dx = PX[m];
    Q.dy = PY[m];
  }
  function dot(c, s, t, first) {
    s = s <= 0 ? -Q.e : s >= 1 ? 1 + Q.e : s;
    t = t <= 0 ? -Q.e : t >= 1 ? 1 + Q.e : t;
    const x = (Q.ax * (1 - s) + Q.bx * s) * (1 - t) + (Q.dx * (1 - s) + Q.cx * s) * t,
      y = (Q.ay * (1 - s) + Q.by * s) * (1 - t) + (Q.dy * (1 - s) + Q.cy * s) * t;
    if (first) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  const quad = (c, s0, t0, s1, t1) => {
    dot(c, s0, t0, true);
    dot(c, s1, t0);
    dot(c, s1, t1);
    dot(c, s0, t1);
    c.closePath();
  };
  // Walk round one cell of the grid and mark where field value v changes side. whole: the part above, else only the line.
  function cell(c, v, a, b, whole) {
    const S = [a, a + 1, a + 1, a],
      T = [b, b, b + 1, b + 1];
    let first = true;
    for (let e = 0; e < 4; e++) {
      const g = (e + 1) % 4;
      if (whole && v[e] > 0) {
        dot(c, S[e] / K, T[e] / K, first);
        first = false;
      }
      if (v[e] > 0 !== v[g] > 0) {
        const m = v[e] / (v[e] - v[g]);
        dot(c, lerp(S[e], S[g], m) / K, lerp(T[e], T[g], m) / K, first);
        first = whole ? false : !first;
      }
    }
    if (whole) c.closePath();
  }
  // Add to the path the part of square (i, j) where field f is above thr. Returns whether there was any.
  function region(c, f, i, j, thr) {
    const n = CH * K + 1,
      o = j * K * n + i * K;
    let any = false,
      all = true;
    for (let b = 0; b <= K && (all || !any); b++)
      for (let a = 0; a <= K; a++)
        if (f[o + b * n + a] > thr) any = true;
        else all = false;
    if (!any) return false;
    if (all) {
      quad(c, 0, 0, 1, 1);
      return true;
    }
    for (let b = 0; b < K; b++) {
      let run = -1;
      for (let a = 0; a <= K; a++) {
        let q = 0,
          p = 0;
        if (a < K) {
          p = o + b * n + a;
          q = (f[p] > thr ? 1 : 0) + (f[p + 1] > thr ? 1 : 0) + (f[p + n] > thr ? 1 : 0) + (f[p + n + 1] > thr ? 1 : 0);
        }
        if (q === 4) {
          if (run < 0) run = a;
          continue;
        }
        if (run >= 0) {
          quad(c, run / K, b / K, a / K, (b + 1) / K);
          run = -1;
        }
        if (q) cell(c, [f[p] - thr, f[p + 1] - thr, f[p + n + 1] - thr, f[p + n] - thr], a, b, true);
      }
    }
    return true;
  }
  // Is field f above thr in all of the square?
  function covers(f, i, j, thr) {
    const n = CH * K + 1,
      o = j * K * n + i * K;
    for (let b = 0; b <= K; b++) for (let a = 0; a <= K; a++) if (f[o + b * n + a] <= thr) return false;
    return true;
  }
  // Add the line where field f crosses thr inside square (i, j).
  function contour(c, f, i, j, thr) {
    const n = CH * K + 1,
      o = j * K * n + i * K;
    for (let b = 0; b < K; b++)
      for (let a = 0; a < K; a++) {
        const p = o + b * n + a,
          q = (f[p] > thr ? 1 : 0) + (f[p + 1] > thr ? 1 : 0) + (f[p + n] > thr ? 1 : 0) + (f[p + n + 1] > thr ? 1 : 0);
        if (q && q < 4) cell(c, [f[p] - thr, f[p + 1] - thr, f[p + n + 1] - thr, f[p + n] - thr], a, b, false);
      }
  }
  // Fill colour for the square in hand: level, or running from one shade to another the way its four corners do.
  function wash(c, A, shade, s) {
    const k = Q.k,
      a = A[k],
      b = A[k + 1],
      d = A[k + C1],
      e = A[k + C1 + 1],
      lo = Math.min(a, b, d, e),
      hi = Math.max(a, b, d, e),
      mean = (a + b + d + e) / 4;
    c.fillStyle = shade(s, mean);
    if (hi - lo < 0.012) return;
    const ux = (Q.bx - Q.ax + Q.cx - Q.dx) / 2,
      uy = (Q.by - Q.ay + Q.cy - Q.dy) / 2,
      vx = (Q.dx - Q.ax + Q.cx - Q.bx) / 2,
      vy = (Q.dy - Q.ay + Q.cy - Q.by) / 2,
      mu = (b - a + e - d) / 2,
      mv = (d - a + e - b) / 2,
      det = ux * vy - uy * vx;
    if (Math.abs(det) < 60) return;
    const gx = (mu * vy - mv * uy) / det,
      gy = (ux * mv - vx * mu) / det,
      g2 = gx * gx + gy * gy;
    if (g2 < 1e-9) return;
    const mx = (Q.ax + Q.bx + Q.cx + Q.dx) / 4,
      my = (Q.ay + Q.by + Q.cy + Q.dy) / 4,
      p = (lo - mean) / g2,
      q = (hi - mean) / g2,
      G = c.createLinearGradient(mx + gx * p, my + gy * p, mx + gx * q, my + gy * q);
    G.addColorStop(0, shade(s, lo));
    G.addColorStop(1, shade(s, hi));
    c.fillStyle = G;
  }
  const paint = (c, s) => {
    wash(c, Lt, ink, s);
    c.fill();
  };

  /* ---------- painting the ground, one square at a time ---------- */
  // Where the mower goes: the distance sideways from the nearest hole's line, so that stripes run along the hole and bend with it.
  let mower = null;
  function mowing(W) {
    const lines = [];
    let wx = 0;
    for (const h of W.holes)
      if (h.line && h.line.length > 1) {
        let x0 = 99,
          y0 = 99,
          x1 = 0,
          y1 = 0;
        for (const p of h.line) {
          x0 = Math.min(x0, p.x);
          y0 = Math.min(y0, p.y);
          x1 = Math.max(x1, p.x);
          y1 = Math.max(y1, p.y);
        }
        if (x0 < cx0 + CH + 6 && x1 > cx0 - 6 && y0 < cy0 + CH + 6 && y1 > cy0 - 6) lines.push(h.line);
        wx += Math.abs(h.pin.x - h.tee.x) - Math.abs(h.pin.y - h.tee.y);
      }
    return (x, y) => {
      let best = 110,
        off = wx > 0 ? y : x;
      for (const L of lines)
        for (let i = 1; i < L.length; i++) {
          const ax = L[i - 1].x,
            ay = L[i - 1].y,
            dx = L[i].x - ax,
            dy = L[i].y - ay,
            len = Math.hypot(dx, dy) || 1,
            t = clamp(((x - ax) * dx + (y - ay) * dy) / len / len, i === 1 ? -2.5 / len : 0, i === L.length - 1 ? 1 + 2.5 / len : 1),
            ex = x - ax - dx * t,
            ey = y - ay - dy * t,
            d = ex * ex + ey * ey;
          if (d < best) {
            best = d;
            off = (dx * ey - dy * ex > 0 ? 1 : -1) * Math.sqrt(d);
          }
        }
      return off;
    };
  }
  function greenLine(W, x, y) {
    let best = 12,
      out = { x: 0, y: 0, c: 0.7, s: 0.7 };
    for (const h of W.holes) {
      const d = GT.dist(h.pin.x, h.pin.y, x, y);
      if (d >= best || !h.line || !h.line.length) continue;
      best = d;
      const q = h.line[Math.max(0, h.line.length - 4)],
        a = Math.atan2(h.pin.y - q.y, h.pin.x - q.x) + 0.7;
      out = { x: h.pin.x, y: h.pin.y, c: Math.cos(a), s: Math.sin(a) };
    }
    return out;
  }
  const highest = (mask, top) => {
    for (let k = top; k >= 0; k--) if ((mask >> k) & 1) return k;
    return 0;
  };
  // Tired grass goes to straw, and then to bare earth.
  function worn(W, x, y, col) {
    const g = W.g[y * N + x];
    if (g > 205) return col;
    const t = Math.round(((205 - g) / 205) * 8) / 8;
    return mix(col, t > 0.55 ? mix(pal.straw, pal.earth, (t - 0.55) * 2) : pal.straw, Math.min(0.85, t * 1.15));
  }
  // All layers of one square. dirs: shifts on the map towards the light (l) and up the screen (u). live collects lines for the moving water.
  function drawSquare(c, W, i, j, live, dirs) {
    const x = cx0 + i,
      y = cy0 + j,
      dull = !W.own[GT.plotAt(x, y)],
      k0 = (j + 2) * CM + i + 2;
    let mask = 0;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) mask |= 1 << kinds[k0 + b * CM + a];
    pickSquare(i, j);
    // Each layer reaches a hair further than the one below, so that nothing shines through where two squares meet.
    const own = (r, col) => {
      c.beginPath();
      if (r === null) quad(c, 0, 0, 1, 1);
      else if (!region(c, r[0], i, j, r[1])) return;
      paint(c, slot(col, dull));
      Q.e += Q.more;
    };
    Q.e = Q.e0;
    let base = 0;
    while (!((mask >> base) & 1)) base++;
    for (let k = WATER; k > base; k--)
      if ((mask >> k) & 1 && covers(field(k), i, j, k === SAND ? 0.62 : k === WATER ? 0.66 : 0.52)) {
        base = k;
        break;
      }
    const top = highest(mask, ROUGH),
      nat = [pal.bare, pal.deep, pal.rough];
    // Bands and stripes: a wave made once for the piece, and cut to the shape it lies in.
    const stripes = (id, F, wave, col) => {
      const S = made(id, wave);
      own([F ? both(F, S, id + '+') : S, 0.5], col);
    };
    for (let k = base; k <= WATER; k++) {
      if (!((mask >> k) & 1)) continue;
      const F = k === base ? null : field(k),
        at = F ? [F, 0.5] : null,
        w = col => worn(W, x, y, col);
      if (k <= ROUGH) {
        own(at, nat[k]);
        if (k === top) wild(i, j, own);
      } else if (k === FAIR) {
        if (F) own([F, 0.34], pal.cut);
        own(at, w(pal.fair[0]));
        stripes('mow', F, (a, b) => Math.sin(mower(cx0 + a, cy0 + b) * Math.PI) * 0.5 + 0.5, w(pal.fair[1]));
      } else if (k === TEE) {
        if (F) own([F, 0.38], tone(pal.fair[1], -0.12));
        own(at, w(pal.tee));
        stripes('tee', F, (a, b) => Math.sin(mower(cx0 + a, cy0 + b) * Math.PI * 3) * 0.5 + 0.5, tone(w(pal.tee), 0.12));
      } else if (k === GREEN) {
        if (F) {
          own([F, 0.24], pal.cut);
          own([F, 0.35], pal.collar);
        }
        own(at, w(pal.green[0]));
        const m = greenLine(W, cx0 + 4, cy0 + 4);
        stripes('green', F, (a, b) => Math.sin((((cx0 + a - m.x) * m.s - (cy0 + b - m.y) * m.c) * Math.PI) / 0.62) * 0.5 + 0.5, w(pal.green[1]));
      } else if (k === BED) {
        if (F) own([F, 0.42], mix(pal.rough, pal.bed, 0.5));
        own(at, pal.bed);
      } else if (k === PATH) {
        if (F) {
          own([F, 0.4], mix(pal.path, tone(pal.rough, -0.3), 0.45));
          own([F, 0.47], tone(pal.path, -0.16));
          own([both(F, field(PATH, dirs.lx * 0.09, dirs.ly * 0.09), 'path+'), 0.5], pal.path);
        } else own(null, pal.path);
      } else if (k === SAND) bunker(c, i, j, F, own, dirs);
      else water(c, i, j, F, dull, own, live, dirs);
    }
  }
  // Rock bands in the desert, snow on high ground.
  function wild(i, j, own) {
    const k = Q.k,
      hi = Math.max(Hv[k], Hv[k + 1], Hv[k + C1], Hv[k + C1 + 1]);
    if (pal.biome === 'desert' && hi > 3.45) {
      const S = made('high', (a, b) => overV(Hv, a, b) + wob(cx0 + a, cy0 + b) * 0.06);
      for (const [h, t] of [
        [3.5, -0.12],
        [3.75, 0.1],
        [4.2, -0.09],
        [4.6, 0.15],
        [5.2, -0.09],
        [5.6, 0.08],
        [6.3, -0.1],
      ])
        if (hi > h) own([S, h], tone(pal.bare, t));
    }
    if (hi > pal.line - 0.5) {
      const S = made('snow', (a, b) => overV(Hv, a, b) + wob((cx0 + a) * 0.8, (cy0 + b) * 0.8) * 0.45 + wob(cx0 + a * 1.9, cy0 + b * 2.1) * 0.12);
      own([S, pal.line - 0.12], mix(pal.snow, '#9db4cf', 0.35));
      own([S, pal.line], pal.snow);
    }
  }
  // A bunker: a cut lip in shadow on the side of the light, a bright far edge, and lines from the rake.
  function bunker(c, i, j, F, own, d) {
    if (!F) return own(null, pal.sand);
    const pot = !!GT.W && !!GT.potAt && GT.inside(cx0 + i, cy0 + j) && GT.potAt(GT.W, cx0 + i, cy0 + j), // deep ones show more of their wall (hard.js)
      deep = pot ? 0.34 : 0.17;
    const a = both(F, field(SAND, d.lx * deep, d.ly * deep), pot ? 'pot1' : 'sand1'),
      b = both(a, field(SAND, -d.lx * 0.13, -d.ly * 0.13), pot ? 'pot2' : 'sand2');
    own([F, 0.33], tone(pal.cut, 0.14));
    own([F, 0.43], tone(pal.rough, -0.34));
    own([F, 0.5], pot ? tone(pal.soil[0], -0.18) : tone(pal.sand, -0.36));
    if (pot) for (const t of [0.6, 0.72, 0.84]) own([F, t], tone(pal.soil[0], t === 0.72 ? -0.3 : -0.1));
    own([a, 0.5], tone(pal.sand, 0.55));
    own([b, 0.5], pal.sand);
    if (Q.fine < 0.6) return;
    const rake = both(b, field(SAND, 0, 0, true), pot ? 'pot3' : 'sand3');
    c.beginPath();
    for (const t of Q.fine < 0.9 ? [0.62, 0.86] : [0.6, 0.7, 0.8, 0.9, 0.98]) contour(c, rake, i, j, t);
    c.strokeStyle = css(tone(pal.sand, -0.24), 0.6);
    c.lineWidth = 0.9;
    c.stroke();
    c.save();
    c.translate(0.6, 1.2);
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 0.8;
    c.stroke();
    c.restore();
  }
  // Water: a bank, pale shallows, the dark mirror of the far bank, and deeper blue further out.
  function water(c, i, j, F, dull, own, live, d) {
    const fill = (f, t, col) => {
      c.beginPath();
      if (f) {
        if (!region(c, f, i, j, t)) return;
      } else quad(c, 0, 0, 1, 1);
      if (col) c.fillStyle = col;
      else wash(c, Dv, sea, dull);
      c.fill();
      Q.e += Q.more;
    };
    if (!F) {
      fill(null, 0, null);
      if (live) quad(live.wet, 0, 0, 1, 1);
    } else {
      own([F, 0.3], mix(pal.rough, pal.shore, 0.55));
      own([F, 0.4], pal.shore);
      own([F, 0.47], tone(pal.shore, -0.24));
      const mirror = both(F, field(WATER, d.ux * 0.34, d.uy * 0.34), 'mirror'),
        foam = both(F, field(WATER, d.ux * -0.05, d.uy * -0.05), 'foam');
      fill(F, 0.5, css(mix(mix(pal.water[1], tone(pal.rough, -0.35), 0.45), pal.haze, dull ? 0.3 : 0)));
      fill(mirror, 0.5, css(mix(pal.water[0], '#ffffff', 0.5)));
      fill(both(mirror, foam, 'mirror2'), 0.57, null);
      if (live) {
        [0.54, 0.64, 0.76].forEach((t, q) => contour(live.foam[q], F, i, j, t));
        region(live.wet, F, i, j, 0.52);
      }
    }
    if (!live || pal.biome !== 'links') return;
    const k = Q.k,
      D = made('depth', (a, b) => overV(Dv, a, b) + wob((cx0 + a) * 0.6, (cy0 + b) * 0.6) * 0.07);
    if (Dv[k] + Dv[k + 1] + Dv[k + C1] + Dv[k + C1 + 1] > 0.4) [0.7, 1.3, 1.95, 2.6].forEach((t, q) => contour(live.waves[q], D, i, j, t));
  }

  /* ---------- small things that lie or grow on the ground ---------- */
  const tufts = (c, x, y, n, h, col, r, w) => {
    c.strokeStyle = col;
    c.lineWidth = w || 1.1;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n - 1) - 0.5) * 1.5;
      c.moveTo(x + a * 2, y);
      c.quadraticCurveTo(x + a * 2.4, y - h * 0.6, x + a * h * 0.75 + (r() - 0.5) * 2, y - h * (0.75 + r() * 0.4));
    }
    c.stroke();
  };
  const BLOOMS = {
    park: ['#ffffff', '#ffd84a', '#ff9fc0', '#b48ae8'],
    links: ['#ffd23f', '#e78fc0', '#ffffff'],
    desert: ['#ff6f91', '#ffd23f', '#ffffff'],
    mountain: ['#7fa8ff', '#ffffff', '#ffd84a', '#e78fc0'],
  };
  function strew(c, W, i, j, k) {
    const x = cx0 + i,
      y = cy0 + j,
      r = GT.rng((x * 97 + y * 7919) | 0),
      b = pal.biome,
      s = pal.season,
      mine = W.own[GT.plotAt(x, y)],
      at = (u, v) => {
        const X = (Q.ax * (1 - u) + Q.bx * u) * (1 - v) + (Q.dx * (1 - u) + Q.cx * u) * v,
          Y = (Q.ay * (1 - u) + Q.by * u) * (1 - v) + (Q.dy * (1 - u) + Q.cy * u) * v;
        return [X, Y];
      },
      spot = () => at(0.1 + r() * 0.8, 0.1 + r() * 0.8),
      L = Lt[Q.k],
      deepSnow = pal.settled === 2,
      high = Hv[Q.k] > pal.line - 0.2;
    // Fallen leaves lie thickest under the trees.
    if (s === 2 && (b === 'park' || b === 'mountain') && k !== WATER && !pal.settled) {
      let near = 0;
      for (let v = -1; v < 2; v++)
        for (let u = -1; u < 2; u++)
          if (GT.inside(x + u, y + v)) {
            const o = W.o && GT.kindOf(W.o[(y + v) * N + x + u]);
            if (o === OBJ.OAK || o === OBJ.BIRCH || o === OBJ.CHERRY) near += u || v ? 1 : 3;
          }
      for (let q = 0; q < Math.min(12, near * 2.2); q++) {
        const p = spot();
        oval(
          c,
          p[0],
          p[1],
          2.5,
          1.4,
          css(mine ? art.rgb(['#e8842c', '#d9a52f', '#c5532d', '#f0c04a'][(r() * 4) | 0]) : mix('#d9952f', pal.haze, 0.4)),
          r() * 3,
        );
      }
    }
    if (k === DEEP || k === ROUGH) {
      if (deepSnow || high) {
        if (r() < 0.35) {
          const p = spot();
          tufts(c, p[0], p[1], 3, 5, css(tone(pal.rough, -0.4), 0.55), r);
        }
        return;
      }
      const base = k === DEEP ? pal.deep : pal.rough,
        n = k === DEEP ? 5 : 2,
        h = k === DEEP ? (b === 'links' ? 11 : 8) : 4.5,
        dull = c0 => (mine ? c0 : mix(c0, pal.haze, 0.4));
      for (let q = 0; q < n; q++) {
        const p = spot();
        tufts(c, p[0] + 0.7, p[1] + 0.5, k === DEEP ? 5 : 3, h, css(dull(tone(base, -0.3)), 0.7), r);
        tufts(c, p[0], p[1], k === DEEP ? 4 : 3, h, css(dull(tone(base, L > 0.95 ? 0.3 : 0.12)), 0.9), r);
      }
      if (b === 'links' && k === DEEP && r() < 0.5) {
        const p = spot();
        c.strokeStyle = css(dull(art.rgb('#e9d89a')));
        c.lineWidth = 1;
        for (let q = -1; q < 2; q++) {
          line(c, [p[0] + q * 2, p[1], p[0] + q * 5 + 2, p[1] - 13], 0.9, c.strokeStyle);
          oval(c, p[0] + q * 5 + 2.4, p[1] - 14, 1.2, 2.4, css(dull(art.rgb('#fff1bd'))), 0.4);
        }
      }
      if (s < 2 && !pal.settled && r() < (k === DEEP ? 0.42 : 0.16) * (s === 0 ? 1.9 : 0.8) * (b === 'desert' ? 0.3 : 1)) {
        const B = BLOOMS[b],
          col = css(dull(art.rgb(B[(hash(x >> 2, y >> 2, 5) * B.length) | 0]))),
          m = 2 + ((r() * 4) | 0),
          p = spot();
        for (let q = 0; q < m; q++) {
          const X = p[0] + (r() - 0.5) * 20,
            Y = p[1] + (r() - 0.5) * 10;
          line(c, [X, Y, X, Y - 4], 0.9, css(tone(base, -0.3)));
          oval(c, X, Y - 5, 1.9, 1.7, col);
          oval(c, X, Y - 5, 0.7, 0.7, '#ffb52e');
        }
      }
      if (s === 2 && b !== 'desert' && r() < 0.6)
        for (let q = 0; q < 3; q++) {
          const p = spot();
          oval(c, p[0], p[1], 1.7, 1, css(dull(art.rgb(['#e8842c', '#d9a52f', '#c5532d'][(r() * 3) | 0]))), r() * 3);
        }
    } else if (k === BARE) {
      const soil = deepSnow || high ? pal.snow : pal.bare,
        dull = c0 => (mine ? c0 : mix(c0, pal.haze, 0.4));
      if (b === 'desert' && r() < 0.55) {
        c.strokeStyle = css(dull(tone(soil, 0.32)), 0.55);
        c.lineWidth = 1.1;
        for (let q = 0; q < 3; q++) {
          const p = at(0.1, 0.25 + q * 0.25),
            m = at(0.5, 0.17 + q * 0.25),
            e = at(0.92, 0.27 + q * 0.25);
          c.beginPath();
          c.moveTo(...p);
          c.quadraticCurveTo(m[0], m[1], e[0], e[1]);
          c.stroke();
        }
      }
      const n = b === 'mountain' ? 5 : b === 'desert' ? 2 : 3;
      for (let q = 0; q < n; q++) {
        const p = spot(),
          R = 0.8 + r() * (b === 'mountain' ? 3.4 : 1.7);
        oval(c, p[0] + 0.8, p[1] + 0.7, R * 1.15, R * 0.7, css(dull(tone(soil, -0.36)), 0.7));
        oval(c, p[0], p[1], R, R * 0.66, css(dull(tone(soil, -0.06))));
        oval(c, p[0] - R * 0.25, p[1] - R * 0.2, R * 0.55, R * 0.3, css(dull(tone(soil, 0.35))));
      }
      if (b === 'links' && r() < 0.35) {
        const p = spot();
        tufts(c, p[0], p[1], 5, 12, css(dull(art.rgb('#a9b35e'))), r);
      }
    } else if (k === FAIR && r() < 0.35 && !pal.settled) {
      const p = spot();
      tufts(c, p[0], p[1], 2, 2.4, css(tone(pal.fair[1], -0.16), 0.6), r, 0.9);
    } else if (k === PATH)
      for (let q = 0; q < 4; q++) {
        const p = spot();
        oval(c, p[0], p[1], 1.1, 0.7, css(tone(pal.path, r() < 0.5 ? -0.2 : 0.45)));
      }
    else if (k === BED) {
      const cols = ['#ff5f7f', '#ffd23f', '#ffffff', '#ff8fbb', '#9a7be8', '#ff9340'],
        a = (hash(x, y, 9) * 6) | 0;
      for (let v = 0; v < 5; v++)
        for (let u = 0; u < 5; u++) {
          const p = at((u + 0.5 + (r() - 0.5) * 0.4) / 5, (v + 0.5 + (r() - 0.5) * 0.4) / 5),
            col = s === 3 ? '#8fae6b' : cols[(a + v) % 6];
          oval(c, p[0] + 0.6, p[1] - 0.6, 4, 2.8, css(tone('#4fa845', -0.25)));
          oval(c, p[0], p[1] - 1.8, 3.6, 2.7, s === 3 ? '#6d8f55' : '#55b04b');
          oval(c, p[0], p[1] - 5, 2.4, 2, css(tone(col, -0.12)));
          oval(c, p[0] - 0.4, p[1] - 5.6, 1.7, 1.3, css(tone(col, 0.2)));
          if (pal.settled) oval(c, p[0], p[1] - 6.4, 2, 1, 'rgba(255,255,255,.9)');
        }
    } else if (k === WATER && b !== 'links' && b !== 'desert' && !bridge[y * N + x] && s < 3) {
      const D = (Dv[Q.k] + Dv[Q.k + C1 + 1]) / 2;
      if (D > 0.5 && D < 2.4 && hash(x >> 1, y >> 1, 11) < 0.3 && b === 'park')
        for (let q = 0; q < 3; q++) {
          const p = spot(),
            R = 3.6 + r() * 2.6;
          oval(c, p[0] + 0.5, p[1] + 1, R, R * 0.5, 'rgba(20,60,90,.35)');
          oval(c, p[0], p[1], R, R * 0.5, '#5fb04c');
          oval(c, p[0] - 0.6, p[1] - 0.4, R * 0.7, R * 0.3, '#86cf62');
          poly(c, [p[0], p[1], p[0] + R, p[1] - 1, p[0] + R * 0.9, p[1] + 1.2], css(pal.water[1]));
          if (r() < 0.45) {
            oval(c, p[0], p[1] - 1.6, 2.6, 1.6, '#ff9fc0');
            oval(c, p[0], p[1] - 2.4, 1.6, 1.3, '#ffe1ec');
          }
        }
    }
  }
  /* ---------- bridges ---------- */
  // Each land builds its own way. rail: how the sides are guarded.
  const SPANS = {
    park: { deck: '#c9945c', post: '#a8703e', rail: 'wood' },
    mountain: { deck: '#b07c4c', post: '#80552f', rail: 'logs' },
    desert: { deck: '#d9b27c', post: '#a9793f', rail: 'rope' },
    links: { deck: '#c3bba6', post: '#a9a294', rail: 'stone' },
  };
  const spanInk = c => (pal.settled === 2 ? mix(c, WHITE, 0.5) : art.rgb(c));
  // The points of a deck as seen from side r. side: -1 one edge, 1 the other, 0 the middle.
  const spanAt = (p, side, half, up, r) => {
    const x = p.x + p.nx * side * half,
      y = p.y + p.ny * side * half,
      u = turnU(x, y, r),
      v = turnV(x, y, r);
    return [(u - v) * HX, (u + v) * HY - (p.h + up) * HZ, u + v];
  };
  // Where the posts go: evenly along the deck, but none where another deck joins it.
  function postsOf(D, all) {
    if (D.posts) return D.posts;
    const taken = (m, e) =>
      all.some(o => o !== D && o.pts.some(z => Math.hypot(z.x - m.x - m.nx * e * D.half, z.y - m.y - m.ny * e * D.half) < o.half + (o.join || D.join ? 0.05 : -0.1)));
    const a = D.dryA ? 0.2 : D.join ? D.half + 0.35 : 0.06,
      b = D.len - (D.dryB ? 0.2 : 0.06),
      n = Math.max(1, Math.round((b - a) / 1.05)),
      out = [];
    if (b - a > 0.3)
      for (let k = 0; k <= n; k++) {
        const s = a + ((b - a) * k) / n;
        let i = 0;
        while (i < D.pts.length - 1 && D.pts[i + 1].s < s) i++;
        const p = D.pts[i],
          q = D.pts[Math.min(D.pts.length - 1, i + 1)],
          t = q.s > p.s ? (s - p.s) / (q.s - p.s) : 0,
          m = { s };
        for (const f of ['x', 'y', 'h', 'nx', 'ny']) m[f] = lerp(p[f], q[f], t);
        out.push(m);
      }
    // shut[side]: no rail between this post and the one before, because another deck comes in there.
    out.forEach((m, k) => {
      const w = out[k - 1];
      m.shut = [-1, 1].map(e => !!w && [0, 0.25, 0.5, 0.75, 1].some(t => taken({ x: lerp(w.x, m.x, t), y: lerp(w.y, m.y, t), nx: lerp(w.nx, m.nx, t), ny: lerp(w.ny, m.ny, t) }, e)));
    });
    return (D.posts = out);
  }
  // Everything but the rails: the shadow on the water, piles or stone arches, the footings on the banks, and the planks.
  function drawSpan(c, D, r, look) {
    const pts = D.pts,
      stone = look.rail === 'stone',
      wood = spanInk(look.deck),
      post = spanInk(look.post),
      dark = css(tone(post, -0.45)),
      at = (p, side, up) => spanAt(p, side, D.half, up || 0, r),
      wet = (p, side) => spanAt({ x: p.x, y: p.y, nx: p.nx, ny: p.ny, h: D.water }, side, D.half, 0, r),
      flat = L => L.flatMap(p => [p[0], p[1]]),
      over = p => p.s > (D.dryA ? 0.5 : 0) && p.s < D.len - (D.dryB ? 0.5 : 0),
      W = GT.W;
    // Which edge is nearer to us.
    const m = pts[pts.length >> 1],
      near = at(m, 1)[2] > at(m, -1)[2] ? 1 : -1;
    const wetPts = pts.filter(over);
    if (wetPts.length > 1) {
      const up = p => 4 + (p.h - D.water) * 14,
        sh = [...wetPts.map(p => { const q = wet(p, -1); return [q[0] + up(p), q[1] + up(p) * 0.6]; }), ...wetPts.slice().reverse().map(p => { const q = wet(p, 1); return [q[0] + up(p), q[1] + up(p) * 0.6]; })];
      poly(c, flat(sh), 'rgba(14,44,76,.34)');
    }
    // Footings of cut stone where it meets the bank.
    for (const [dry, p, q] of [
      [D.dryA, pts[0], pts[Math.min(pts.length - 1, 3)]],
      [D.dryB, pts[pts.length - 1], pts[Math.max(0, pts.length - 4)]],
    ]) {
      if (!dry || GT.surfAt(W, p.x, p.y) === SURF.GREEN) continue;
      const e = 1 + 0.14 / D.half,
        a = [spanAt(p, -e, D.half, -0.02, r), spanAt(p, e, D.half, -0.02, r), spanAt(q, e, D.half, -0.03, r), spanAt(q, -e, D.half, -0.03, r)],
        grey = spanInk('#b4b0a2'),
        k = a.map((_, i) => i).sort((i, j) => a[j][1] - a[i][1])[0];
      for (const i of [k, (k + 3) % 4]) {
        const A = a[i],
          B = a[(i + 1) % 4];
        poly(c, [A[0], A[1], B[0], B[1], B[0], B[1] + 7, A[0], A[1] + 7], css(tone(grey, i === k ? -0.34 : -0.2)));
      }
      poly(c, flat(a), css(grey));
      line(c, [...a[0].slice(0, 2), ...a[1].slice(0, 2)], 1, css(tone(grey, 0.3)));
    }
    // The side towards us: a beam on piles, or a wall with arches in it.
    const side = pts.map(p => at(p, near)),
      foot = pts.map(p => wet(p, near));
    if (stone) {
      const n = Math.max(1, Math.round(D.len / 3.4)),
        span = D.len / n,
        body = new Path2D(),
        deep = i => Math.max(side[i][1] + 6, foot[i][1] + 1);
      side.forEach((p, i) => (i ? body.lineTo(p[0], p[1]) : body.moveTo(p[0], p[1])));
      for (let i = side.length - 1; i >= 0; i--) body.lineTo(foot[i][0], over(pts[i]) ? deep(i) : side[i][1] + 7);
      body.closePath();
      const eye = new Path2D();
      for (let k = 0; k < n; k++) {
        const L = pts.map((p, i) => [p, i]).filter(([p]) => p.s > (k + 0.17) * span && p.s < (k + 0.83) * span && over(p));
        if (L.length < 4) continue;
        const s0 = L[0][0].s,
          s1 = L[L.length - 1][0].s;
        L.forEach(([p, i], j) => {
          const t = (p.s - s0) / (s1 - s0),
            y = lerp(deep(i), side[i][1] + 6.5, Math.sin(Math.PI * clamp(t, 0, 1)) ** 0.6);
          j ? eye.lineTo(foot[i][0], y) : eye.moveTo(foot[i][0], deep(i));
          if (j === L.length - 1) eye.lineTo(foot[i][0], deep(i));
        });
        eye.closePath();
      }
      c.fillStyle = css(tone(post, -0.2));
      c.fill(body);
      c.save();
      c.clip(body);
      for (let i = 2; i < side.length; i += 2)
        for (let k = 0; k < 4; k++) {
          const o = (k % 2) * 3;
          line(c, [side[i][0] + o, side[i][1] + 4 + k * 5, side[i][0] + o, side[i][1] + 8 + k * 5], 0.8, css(tone(post, -0.42), 0.55));
        }
      c.fillStyle = 'rgb(18,62,96)';
      c.globalAlpha = 0.86;
      c.fill(eye);
      c.globalAlpha = 1;
      c.strokeStyle = css(tone(post, 0.22));
      c.lineWidth = 2;
      c.stroke(eye);
      c.restore();
    } else {
      const posts = postsOf(D, GT.bridges(W).decks);
      for (const e of [-near, near])
        for (const p of posts) {
          if (!over(p)) continue;
          const a = at(p, e * 0.94),
            b = spanAt({ x: p.x, y: p.y, nx: p.nx, ny: p.ny, h: D.water }, e * 0.94, D.half, 0, r);
          line(c, [a[0], a[1] + 2, b[0], b[1] + 3], look.rail === 'logs' ? 5 : 4, dark);
          line(c, [a[0] - 0.7, a[1] + 2, b[0] - 0.7, b[1] + 2], 1.6, css(tone(post, 0.05)));
          c.strokeStyle = 'rgba(255,255,255,.55)';
          c.lineWidth = 1;
          c.beginPath();
          c.ellipse(b[0], b[1] + 3, 5, 2.2, 0, 0, TAU);
          c.stroke();
        }
      const beam = [...side.map(p => [p[0], p[1]]), ...side.slice().reverse().map(p => [p[0], p[1] + 6.5])];
      poly(c, flat(beam), css(tone(post, -0.3)));
      line(c, flat(side.map(p => [p[0], p[1] + 6])), 1, css(tone(post, -0.6), 0.8));
    }
    // An end that stops over the water shows its edge.
    for (const [dry, p, o] of [
      [D.dryA || D.join, pts[0], pts[1]],
      [D.dryB, pts[pts.length - 1], pts[pts.length - 2]],
    ]) {
      const a = at(p, -1),
        b = at(p, 1);
      if (!dry && a[2] + b[2] > at(o, -1)[2] + at(o, 1)[2]) poly(c, [a[0], a[1], b[0], b[1], b[0], b[1] + 6.5, a[0], a[1] + 6.5], css(tone(post, -0.42)));
    }
    // The way across: planks, or worn flags of stone.
    poly(c, flat([...pts.map(p => at(p, -1)), ...pts.slice().reverse().map(p => at(p, 1))]), css(wood));
    const n = Math.max(3, Math.round(D.len / (stone ? 0.3 : 0.165))),
      along = s => {
        let i = 0;
        while (i < pts.length - 2 && pts[i + 1].s < s) i++;
        const p = pts[i],
          q = pts[i + 1],
          t = (s - p.s) / (q.s - p.s || 1);
        return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), h: lerp(p.h, q.h, t), nx: lerp(p.nx, q.nx, t), ny: lerp(p.ny, q.ny, t) };
      },
      key = Math.round(pts[0].x * 4 + pts[0].y * 28);
    let was = along(0);
    for (let k = 0; k < n; k++) {
      const p = was,
        q = along(((k + 1) / n) * D.len),
        z = hash(key, k, 21),
        rows = stone ? 2 : 1;
      for (let j = 0; j < rows; j++) {
        const e0 = -1 + ((2 * j) / rows) + (j ? (z - 0.5) * 0.5 : 0),
          e1 = j + 1 < rows ? (z - 0.5) * 0.5 : 1;
        poly(c, flat([at(p, e0), at(p, e1), at(q, e1), at(q, e0)]), css(tone(wood, (hash(key + j * 9, k, 22) - 0.42) * (stone ? 0.24 : 0.32))));
        if (j) line(c, flat([at(p, e0), at(q, e0)]), 0.8, css(tone(wood, -0.4), 0.55));
      }
      line(c, flat([at(p, -1), at(p, 1)]), stone ? 0.8 : 0.9, css(tone(wood, -0.45), stone ? 0.5 : 0.7));
      was = q;
    }
    for (const e of [-1, 1]) line(c, flat(pts.map(p => at(p, e * 0.965))), stone ? 1 : 2, css(tone(wood, e === near ? 0.16 : -0.2)));
    if (pal.settled) {
      c.globalAlpha = pal.settled === 2 ? 0.55 : 0.25;
      poly(c, flat([...pts.map(p => at(p, -0.9)), ...pts.slice().reverse().map(p => at(p, 0.9))]), WHITE);
      c.globalAlpha = 1;
    }
  }
  const spanKeys = new WeakMap();
  function drawSpans(W) {
    const G = GT.bridges(W);
    if (!G.decks.length) return;
    const look = SPANS[W.biome] || SPANS.park;
    // The furthest first, and a branch before the deck it joins.
    const L = G.decks.map(D => { const m = D.pts[D.pts.length >> 1]; return { D, d: turnU(m.x, m.y, vw.r) + turnV(m.x, m.y, vw.r) - (D.join ? 500 : 0) }; }).sort((a, b) => a.d - b.d);
    for (const { D } of L) {
      let box = D['box' + vw.r];
      if (!box) {
        box = [1e9, 1e9, -1e9, -1e9];
        for (const p of D.pts)
          for (const e of [-1, 1])
            for (const h of [p.h, D.water]) {
              const q = spanAt({ x: p.x, y: p.y, nx: p.nx, ny: p.ny, h }, e, D.half, 0, vw.r);
              box = [Math.min(box[0], q[0] - 16), Math.min(box[1], q[1] - 12), Math.max(box[2], q[0] + 34), Math.max(box[3], q[1] + 30)];
            }
        D['box' + vw.r] = box;
      }
      if (box[2] < camX - vw.w / 2 / vw.z || box[0] > camX + vw.w / 2 / vw.z || box[3] < camY - vw.h / 2 / vw.z || box[1] > camY + vw.h / 2 / vw.z) continue;
      let key = spanKeys.get(D);
      if (!key) spanKeys.set(D, (key = D.pts.filter((p, i) => i % 3 === 0 || i === D.pts.length - 1).map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.h.toFixed(2)}`).join(' ') + D.half.toFixed(2) + D.water.toFixed(2)));
      let st = step;
      while (st > 0 && (box[2] - box[0]) * (box[3] - box[1]) * art.STEPS[st] ** 2 > 3e6) st--;
      const e = art.sprite(`span${W.biome}${vw.r}|${key}|${palKey}`, box, st, c => drawSpan(c, D, vw.r, look));
      ctx.drawImage(e.img, e.x, e.y, e.w, e.h);
    }
  }
  // One length of rail between two posts, drawn among the people so that they pass behind the near side and in front of the far one.
  function drawRail(q) {
    const c = ctx,
      { a, b, look, first } = q,
      post = spanInk(look.post),
      dark = css(tone(post, -0.5)),
      lite = css(tone(post, 0.18)),
      stake = p => {
        const R = look.rail === 'logs' ? 15 : 14;
        line(c, [p[0], p[1] + 2, p[0], p[1] - R], look.rail === 'logs' ? 4.6 : 3.6, dark);
        line(c, [p[0] - 0.6, p[1] + 1, p[0] - 0.6, p[1] - R + 0.4], look.rail === 'logs' ? 2.6 : 2, lite);
        oval(c, p[0] - 0.2, p[1] - R - 0.4, look.rail === 'logs' ? 2.6 : 2.1, 1.4, pal.settled ? '#ffffff' : css(tone(post, 0.4)));
      };
    if (look.rail === 'stone') {
      const H = 9,
        T = 3.2;
      poly(c, [a[0], a[1], b[0], b[1], b[0], b[1] - H, a[0], a[1] - H], css(tone(post, a[0] < b[0] === a[1] < b[1] ? -0.12 : -0.26)));
      const n = 3;
      for (let k = 1; k < n; k++) line(c, [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n) - 1.5, lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n) - H / 2], 0.8, css(tone(post, -0.42), 0.6));
      line(c, [a[0], a[1] - H / 2, b[0], b[1] - H / 2], 0.8, css(tone(post, -0.42), 0.6));
      line(c, [a[0], a[1] - H, b[0], b[1] - H], T, pal.settled ? '#ffffff' : css(tone(post, 0.24)));
      return;
    }
    const back = a[2] < b[2] ? a : b,
      fore = back === a ? b : a;
    if (first || q.solo) stake(back);
    if (look.rail === 'rope') {
      c.lineCap = 'round';
      for (const [dy, w] of [[-12, 1.7], [-6, 1.3]]) {
        c.strokeStyle = css(tone('#f0dfb4', -0.12));
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(a[0], a[1] + dy);
        c.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + dy + 5, b[0], b[1] + dy);
        c.stroke();
      }
    } else {
      const fat = look.rail === 'logs' ? 3.6 : 2.6;
      line(c, [a[0], a[1] - 6.4, b[0], b[1] - 6.4], fat - 0.8, dark);
      line(c, [a[0], a[1] - 6.9, b[0], b[1] - 6.9], fat - 1.8, lite);
      line(c, [a[0], a[1] - 12.6, b[0], b[1] - 12.6], fat + 0.6, dark);
      line(c, [a[0], a[1] - 13.3, b[0], b[1] - 13.3], fat - 0.9, pal.settled ? '#ffffff' : css(tone(post, 0.34)));
    }
    stake(fore);
  }
  function addRails(W) {
    const G = GT.bridges(W),
      look = SPANS[W.biome] || SPANS.park;
    for (const D of G.decks) {
      const P = postsOf(D, G.decks);
      for (const [i, e] of [-1, 1].entries())
        for (let k = 1; k < P.length; k++) {
          if (P[k].shut[i]) continue;
          const a = spanAt(P[k - 1], e * 0.94, D.half, 0, vw.r),
            b = spanAt(P[k], e * 0.94, D.half, 0, vw.r),
            x = (a[0] + b[0]) / 2,
            y = (a[1] + b[1]) / 2;
          if (!inSight(x, y, 60)) continue;
          // The post at the back of this length was drawn with the length behind it, unless there is none.
          const up = a[2] < b[2],
            prev = up ? k < 2 || P[k - 1].shut[i] : k > P.length - 2 || P[k + 1].shut[i];
          live.push({ x, y, d: (a[2] + b[2]) / 2 + (look.rail === 'stone' ? 0.03 : 0.05), a, b, look, first: prev, draw: drawRail });
        }
      // Across the end of one that goes nowhere.
      if (!D.dryB && P.length > 1 && !P[P.length - 1].shut[0] && !P[P.length - 1].shut[1]) {
        const p = P[P.length - 1],
          a = spanAt(p, -0.94, D.half, 0, vw.r),
          b = spanAt(p, 0.94, D.half, 0, vw.r);
        if (inSight(a[0], a[1], 60)) live.push({ x: a[0], y: a[1], d: (a[2] + b[2]) / 2 + 0.04, a, b, look, first: true, draw: drawRail });
      }
    }
  }

  /* ---------- pieces of land, kept as bitmaps ---------- */
  const PAD = 30,
    BASE = -2.3; // room round a piece for grass and stakes; how deep the cut side of the map goes
  const pieces = new Map();
  let landPx = 0,
    landClock = 0; // key: turn * 144 + piece. A piece is {img, ox, oy, s, step, style, stale, foam, wet, waves, clip, shade}
  const inView = (cu, cv, r) => {
    const u = cu * CH + CH / 2,
      v = cv * CH + CH / 2,
      x = backX(u, v, r),
      y = backY(u, v, r);
    return ((y / CH) | 0) * NC + ((x / CH) | 0);
  }; // which piece lies there
  // Mark pieces whose ground changed. soon: the change was made by hand and should show at once.
  function spoil(b, soon) {
    const x0 = Math.max(0, Math.floor((b.x0 - 2) / CH)),
      y0 = Math.max(0, Math.floor((b.y0 - 2) / CH)),
      x1 = Math.min(NC - 1, Math.floor((b.x1 + 2) / CH)),
      y1 = Math.min(NC - 1, Math.floor((b.y1 + 2) / CH));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        for (let r = 0; r < 4; r++) {
          const p = pieces.get(r * 1000 + y * NC + x);
          if (p) p.stale = Math.max(p.stale, soon ? 2 : 1);
        }
    if (job && job.x >= x0 && job.x <= x1 && job.y >= y0 && job.y <= y1) job = null;
  }
  const spoilAll = () => {
    for (const p of pieces.values()) p.stale = Math.max(p.stale, 1);
    job = null;
  };
  function forgetLand() {
    pieces.clear();
    landPx = 0;
    job = null;
  }
  function trim() {
    const most = 40e6;
    if (landPx < most) return;
    for (const [k, p] of [...pieces].sort((a, b) => a[1].used - b[1].used)) {
      if (landPx < most * 0.75 || landClock - p.used < 40) break;
      pieces.delete(k);
      landPx -= p.px;
    }
  }
  // All painting of ground shares the arrays above (kinds, PX, fields and so on), so only one piece can be under way. This is the one.
  // A piece that finds another here when its turn comes again has lost its place: it gives up, returns nothing and has to be begun again.
  let onEasel = null;
  // Paint a piece. A generator, so that the work can be spread over several frames: it stops after every few squares.
  function* build(W, r, id, step, quick) {
    const s = art.STEPS[step],
      px = id % NC,
      py = (id / NC) | 0,
      X0 = px * CH,
      Y0 = py * CH,
      us = [turnU(X0, Y0, r), turnU(X0 + CH, Y0 + CH, r)],
      vs = [turnV(X0, Y0, r), turnV(X0 + CH, Y0 + CH, r)],
      u0 = Math.min(...us),
      v0 = Math.min(...vs),
      u1 = u0 + CH,
      v1 = v0 + CH;
    const mine = (onEasel = {}); // a new one each time
    const load = () => {
      cx0 = X0;
      cy0 = Y0;
      K = quick ? 2 : s < 0.45 ? 2 : s < 1.2 ? 3 : s < 2.2 ? 4 : 5;
      fields = {};
      for (let j = 0; j < CM; j++) for (let i = 0; i < CM; i++) kinds[j * CM + i] = kindAt(W, X0 + i - 2, Y0 + j - 2);
    };
    load();
    facts(W);
    mower = mowing(W);
    let lo = 99,
      hi = -99;
    for (let j = 0; j <= CH; j++)
      for (let i = 0; i <= CH; i++) {
        const k = j * C1 + i,
          x = X0 + i,
          y = Y0 + j,
          h = W.h[y * VN + x];
        Hv[k] = h;
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        Lt[k] = lightAt(W, x, y, r);
        Dv[k] = deepV[y * VN + x];
      }
    const edgeU = u1 === N,
      edgeV = v1 === N,
      ox = (u0 - v1) * HX - PAD,
      oy = (u0 + v0) * HY - hi * HZ - PAD,
      w = CH * 2 * HX + PAD * 2,
      h = (u1 + v1) * HY - (edgeU || edgeV ? BASE : lo) * HZ + PAD - oy;
    const img = art.canvas(w * s, h * s),
      c = img.getContext('2d'),
      M = () => c.setTransform(s, 0, 0, s, -ox * s, -oy * s);
    M();
    Q.e0 = clamp(0.65 / (34 * s), 0.01, 0.05);
    Q.more = clamp(0.8 / (34 * s), 0.008, 0.04);
    Q.fine = s;
    for (let j = 0; j <= CH; j++)
      for (let i = 0; i <= CH; i++) {
        const k = j * C1 + i,
          x = X0 + i,
          y = Y0 + j,
          u = turnU(x, y, r),
          v = turnV(x, y, r);
        PX[k] = (u - v) * HX;
        PY[k] = (u + v) * HY - Hv[k] * HZ;
      }
    const P2 = () => new Path2D(),
      live = { foam: [P2(), P2(), P2()], wet: P2(), waves: [P2(), P2(), P2(), P2()], glints: [P2(), P2(), P2()], any: false },
      clip = P2(),
      area = P2();
    // Which way on the map is towards the light (left on the screen), and which is up the screen.
    const D = (a, b) => ({ x: backX(a, b, r) - backX(0, 0, r), y: backY(a, b, r) - backY(0, 0, r) }),
      L = D(-0.92, 0.4),
      U = D(-0.7071, -0.7071),
      dirs = { lx: L.x, ly: L.y, ux: U.x, uy: U.y };
    // From the back to the front, one row of squares across the screen at a time. What grows on a row is drawn two rows later, so that its roots are not painted over.
    const cellAt = (a, b) => {
        const x = Math.floor(backX(u0 + a + 0.5, v0 + b + 0.5, r)),
          y = Math.floor(backY(u0 + a + 0.5, v0 + b + 0.5, r));
        return [x - X0, y - Y0];
      },
      row = d => {
        const out = [];
        for (let a = Math.max(0, d - CH + 1); a <= Math.min(CH - 1, d); a++) out.push(cellAt(a, d - a));
        return out;
      };
    const extras = d => {
      if (d < 0 || d > CH * 2 - 2) return;
      for (const [i, j] of row(d)) {
        pickSquare(i, j);
        const x = X0 + i,
          y = Y0 + j,
          k = y * N + x;
        if (!quick) {
          const kind = W.s[k] === SURF.FLOOR ? -1 : kinds[(j + 2) * CM + i + 2];
          if (kind >= 0) strew(c, W, i, j, kind);
        }
        fence(c, W, x, y, r);
      }
    };
    // Foam and waves are drawn later, over everything, so there are none where a bank in front hides the water.
    const covered = (i, j) => {
      let near = false;
      for (let b = 1; b < 4; b++) for (let a = 1; a < 4; a++) if (kinds[(j + b) * CM + i + a] === WATER) near = true;
      if (!near) return false;
      const x = X0 + i + 0.5,
        y = Y0 + j + 0.5;
      return hiddenBy(turnU(x, y, r), turnV(x, y, r), GT.heightAt(W, x, y), r) > 1;
    };
    const floors = [];
    for (const b of W.builds) {
      const [bw, bd] = GT.footprint(b);
      if (b.x < X0 + CH && b.x + bw > X0 && b.y < Y0 + CH && b.y + bd > Y0) floors.push(b);
    }
    let work = 0;
    for (let d = 0; d < CH * 2 - 1; d++) {
      for (const [i, j] of row(d)) {
        drawSquare(c, W, i, j, covered(i, j) ? null : live, dirs);
        Q.e = Q.e0;
        quad(area, 0, 0, 1, 1);
        Q.e = 0;
        quad(clip, 0, 0, 1, 1);
        if (kinds[(j + 2) * CM + i + 2] === WATER) live.any = true;
        if (++work % 6 === 0 && !quick) {
          yield;
          if (onEasel !== mine) return null;
        }
      }
      if (d === CH * 2 - 2) for (const b of floors) decal(c, W, b, r, area);
      extras(d - 2);
    }
    if (!quick) reflect(c, W, X0, Y0, r, live, s);
    extras(CH * 2 - 3);
    extras(CH * 2 - 2);
    if (edgeV && !wideOpen()) cliff(c, W, u0, u1, r, true);
    if (edgeU && !wideOpen()) cliff(c, W, v0, v1, r, false);
    const key = r * 1000 + id,
      old = pieces.get(key);
    if (old) landPx -= old.px;
    for (let j = 0; j < CH && !live.any; j++) for (let i = 0; i < CH; i++) if (kinds[(j + 2) * CM + i + 2] === WATER) live.any = true;
    const p = {
      img,
      ox,
      oy,
      w,
      h,
      s,
      step,
      style,
      stale: quick ? 1 : 0,
      used: landClock,
      px: img.width * img.height,
      live: live.any || Object.keys(fields).some(f => f.startsWith('9|')) ? live : null,
      clip,
      id,
      wear: wearOf(W, id),
      born: landClock,
    };
    pieces.set(key, p);
    landPx += p.px;
    fields = {};
    return p;
  }
  // Trees upside down in the water in front of them, and small bright strokes that will glint.
  function reflect(c, W, X0, Y0, r, live, s) {
    if (!live.any) return;
    const at = art.stepFor(Math.min(s, 2)),
      list = [];
    for (let y = Math.max(0, Y0 - 4); y < Math.min(N, Y0 + CH + 4); y++)
      for (let x = Math.max(0, X0 - 4); x < Math.min(N, X0 + CH + 4); x++) {
        const o = W.o[y * N + x];
        if (!o) continue;
        const u = turnU(x + 0.5, y + 0.5, r),
          v = turnV(x + 0.5, y + 0.5, r);
        let wetNear = false;
        for (const k of [1, 2, 3])
          if (
            isWater(W, Math.floor(backX(u + k, v + k, r)), Math.floor(backY(u + k, v + k, r))) ||
            isWater(W, Math.floor(backX(u + k, v, r)), Math.floor(backY(u + k, v, r))) ||
            isWater(W, Math.floor(backX(u, v + k, r)), Math.floor(backY(u, v + k, r)))
          )
            wetNear = true;
        if (wetNear)
          list.push([
            o,
            (hash(x, y, 6) * art.VARIANTS) | 0,
            (u - v) * HX,
            (u + v) * HY - GT.heightAt(W, x + 0.5, y + 0.5) * HZ,
            u + v,
            0.86 + hash(x, y, 4) * 0.3,
          ]);
      }
    list.sort((a, b) => a[4] - b[4]);
    if (list.length) {
      c.save();
      c.clip(live.wet);
      c.globalAlpha = 0.3;
      for (const [o, v, x, y, , k] of list) {
        const e = art.sprite(`t${o}.${v}.00|${palKey}`, art.TREE_BOX[o], at, g =>
          art.tree(g, o, v, { biome: pal.biome, season: pal.season, dull: false, snow: pal.settled > 0, haze: pal.haze }),
        );
        c.save();
        c.translate(x, y + 5);
        c.scale(k, -k * 0.8);
        c.drawImage(e.img, e.x, e.y, e.w, e.h);
        c.restore();
      }
      c.restore();
    }
    for (let j = 0; j < CH; j++)
      for (let i = 0; i < CH; i++) {
        if (kinds[(j + 2) * CM + i + 2] !== WATER) continue;
        const x = X0 + i,
          y = Y0 + j;
        if (hash(x, y, 61) > 0.55) continue;
        const u = turnU(x + 0.5, y + 0.5, r),
          v = turnV(x + 0.5, y + 0.5, r),
          X = (u - v) * HX + (hash(x, y, 62) - 0.5) * 30,
          Y = (u + v) * HY - W.h[y * VN + x] * HZ + (hash(x, y, 63) - 0.5) * 12,
          w = 4 + hash(x, y, 64) * 7,
          P = live.glints[(hash(x, y, 65) * 3) | 0];
        P.moveTo(X - w, Y);
        P.quadraticCurveTo(X - w / 2, Y - 2.4, X, Y);
        P.quadraticCurveTo(X + w / 2, Y + 2.4, X + w, Y);
      }
  }
  // Paving, beds and painted lines that belong to a building.
  const sizeOf = b => {
    const s = b.type === 'stand' || b.type === 'board' ? art.eventSize(b.type) : null;
    return !s ? GT.footprint(b) : b.rot % 2 ? [s[1], s[0]] : s;
  };
  const seat = (b, r) => {
    const [w, d] = sizeOf(b),
      e = ((b.rot || 0) - r + 4) % 4,
      u = [turnU(b.x, b.y, r), turnU(b.x + w, b.y + d, r)],
      v = [turnV(b.x, b.y, r), turnV(b.x + w, b.y + d, r)];
    return { e, u0: Math.min(...u), v0: Math.min(...v), u1: Math.max(...u), v1: Math.max(...v), h: GT.heightAt(GT.W, b.x + w / 2, b.y + d / 2) };
  };
  const planOf = b => art.plan(b.type, b.lvl || 0, b.type === 'range' ? GT.BUILDS.range.d : undefined);
  function decal(c, W, b, r, clip) {
    if (!art.plan) return;
    const plan = planOf(b);
    if (!plan.ground) return;
    const q = seat(b, r),
      K0 = art.Kit(q.e, plan.w, plan.d),
      X = (q.u0 - q.v0) * HX,
      Y = (q.u0 + q.v0) * HY - q.h * HZ;
    c.save();
    c.clip(clip, 'nonzero');
    plan.ground(
      art.groundPen(c, (a, d) => {
        const p = K0.at(a, d, 0);
        return [p[0] + X, p[1] + Y];
      }),
    );
    if (pal.settled) {
      c.globalAlpha = pal.settled === 2 ? 0.6 : 0.25;
      const p = [K0.at(-0.4, -0.4, 0), K0.at(plan.w + 0.4, -0.4, 0), K0.at(plan.w + 0.4, plan.d + 0.4, 0), K0.at(-0.4, plan.d + 0.4, 0)];
      poly(
        c,
        p.flatMap(t => [t[0] + X, t[1] + Y]),
        WHITE,
      );
    }
    c.restore();
  }
  // White stakes with a line between them where your land ends.
  function fence(c, W, x, y, r) {
    const mine = W.own[GT.plotAt(x, y)],
      sides = [];
    if (x % PLOT === 0 && x > 0 && W.own[GT.plotAt(x - 1, y)] !== mine) sides.push([x, y, x, y + 1]);
    if (y % PLOT === 0 && y > 0 && W.own[GT.plotAt(x, y - 1)] !== mine) sides.push([x, y, x + 1, y]);
    const X1 = x + 1,
      Y1 = y + 1;
    if (X1 % PLOT === 0 && X1 < N && W.own[GT.plotAt(X1, y)] !== mine && turnU(1, 0, r) + turnV(1, 0, r) < turnU(0, 0, r) + turnV(0, 0, r))
      sides.push([X1, y, X1, Y1]);
    if (Y1 % PLOT === 0 && Y1 < N && W.own[GT.plotAt(x, Y1)] !== mine && turnU(0, 1, r) + turnV(0, 1, r) < turnU(0, 0, r) + turnV(0, 0, r))
      sides.push([x, Y1, X1, Y1]);
    for (const [ax, ay, bx, by] of sides) {
      const P = (px, py) => {
          const u = turnU(px, py, r),
            v = turnV(px, py, r);
          return [(u - v) * HX, (u + v) * HY - W.h[py * VN + px] * HZ];
        },
        a = P(ax, ay),
        b = P(bx, by);
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(a[0], a[1] - 9);
      c.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 6.4, b[0], b[1] - 9);
      c.stroke();
      for (const p of [a, b]) {
        oval(c, p[0] + 2.4, p[1] + 0.6, 3.4, 1.5, 'rgba(24,40,60,.22)');
        line(c, [p[0], p[1], p[0], p[1] - 11], 3.6, '#98a7ad');
        line(c, [p[0] - 0.4, p[1], p[0] - 0.4, p[1] - 11], 2.4, '#ffffff');
        oval(c, p[0] - 0.2, p[1] - 11.4, 1.8, 1.4, '#ff6a5c');
      }
    }
  }
  // The cut side of the land: layers of earth, stones, and the water seen from the side.
  function cliff(c, W, a0, a1, r, left) {
    const at = (a, h) => (left ? [(a - N) * HX, (a + N) * HY - h * HZ] : [(N - a) * HX, (N + a) * HY - h * HZ]),
      high = a => {
        const u = left ? a : N,
          v = left ? N : a;
        return GT.heightAt(W, clamp(backX(u, v, r), 0, N), clamp(backY(u, v, r), 0, N));
      },
      S = pal.soil,
      k = left ? 0.05 : -0.26,
      st = 0.25;
    // Each piece reaches a hair past its end, so that no gap shows between two of them.
    const reach = a => (a < a0 + 1e-6 ? a - 0.03 : a > a1 - 1e-6 ? a + 0.03 : a);
    const band = (from, to, col) => {
      c.beginPath();
      for (let a = a0; a <= a1 + 1e-6; a += st) {
        const p = at(reach(a), from(a));
        if (a === a0) c.moveTo(p[0], p[1]);
        else c.lineTo(p[0], p[1]);
      }
      for (let a = a1; a >= a0 - 1e-6; a -= st) {
        const p = at(reach(a), Math.min(from(a), to(a)));
        c.lineTo(p[0], p[1]);
      }
      c.closePath();
      c.fillStyle = css(col);
      c.fill();
      c.strokeStyle = css(col);
      c.lineWidth = 0.6;
      c.stroke();
    };
    const wave = (a, q) => Math.sin(a * 0.9 + q * 2.1) * 0.09 + Math.sin(a * 2.3 + q) * 0.05,
      base = a => BASE + wave(a, 9) * 0.6,
      layers = [
        [7.2, 1],
        [6.1, 0],
        [5.3, 2],
        [4.3, 1],
        [3.5, 0],
        [2.7, 2],
        [1.7, 1],
        [0.7, 0],
        [-0.2, 2],
        [-1.2, 1],
      ];
    band(high, base, tone(S[0], k));
    for (let q = 0; q < layers.length; q++) {
      const [h, i] = layers[q],
        next = layers[q + 1] ? layers[q + 1][0] : BASE;
      const f = a => Math.min(high(a) - 0.04, h + wave(a, q));
      band(f, a => Math.max(base(a), next + wave(a, q + 1)), tone(S[i], k));
    }
    // Stones and roots.
    const R = GT.rng(a0 * 13 + (left ? 1 : 2));
    for (let q = 0; q < 26; q++) {
      const a = lerp(a0 + 0.3, a1 - 0.3, R()),
        top = high(a) - 0.35;
      if (top < BASE + 0.5) continue;
      const p = at(a, lerp(BASE + 0.3, top, R())),
        z = 1.6 + R() * 3.4;
      oval(c, p[0] + 0.6, p[1] + 0.8, z * 1.1, z * 0.75, css(tone(S[2], k - 0.25)));
      oval(c, p[0], p[1], z, z * 0.68, css(tone(pal.stone, k - 0.05)));
      oval(c, p[0] - z * 0.25, p[1] - z * 0.2, z * 0.5, z * 0.28, css(tone(pal.stone, k + 0.35)));
    }
    c.fillStyle = 'rgba(20,16,50,.16)';
    const e = at(a0, BASE),
      f = at(a1, BASE);
    poly(c, [e[0], e[1] - 40, f[0], f[1] - 40, f[0], f[1] + 8, e[0], e[1] + 8], 'rgba(20,16,50,.1)');
    // A lip of turf that hangs over, or water with a sandy bed.
    for (let a = Math.floor(a0); a < a1; a++) {
      const u = left ? a + 0.5 : N - 0.5,
        v = left ? N - 0.5 : a + 0.5,
        x = Math.floor(backX(u, v, r)),
        y = Math.floor(backY(u, v, r)),
        kind = kindAt(W, x, y),
        mine = W.own[GT.plotAt(x, y)],
        H = q => high(q),
        part = (f0, f1, col) => {
          c.beginPath();
          for (let q = 0; q <= 4; q++) {
            const p = at(a + q / 4, f0(a + q / 4));
            if (q) c.lineTo(p[0], p[1]);
            else c.moveTo(p[0], p[1]);
          }
          for (let q = 4; q >= 0; q--) {
            const p = at(a + q / 4, f1(a + q / 4));
            c.lineTo(p[0], p[1]);
          }
          c.closePath();
          c.fillStyle = col;
          c.fill();
        };
      if (kind === WATER) {
        part(H, q => H(q) - 0.95 - wave(q, 3), css(tone(pal.shore, k - 0.05)));
        part(H, q => H(q) - 0.78 - wave(q, 3), css(tone(pal.water[2], k)));
        part(H, q => H(q) - 0.34, css(tone(pal.water[1], k)));
        part(H, q => H(q) - 0.07, css(mix(pal.water[0], '#ffffff', 0.4)));
        continue;
      }
      let col = [pal.bare, pal.deep, pal.rough, pal.fair[1], pal.tee, pal.green[1], pal.bed, pal.path, pal.sand][kind];
      if (!mine) col = mix(col, pal.haze, 0.46);
      if (H(a + 0.5) > pal.line) col = pal.snow;
      const drip = q => H(q) - 0.13 - Math.abs(Math.sin(q * 9.4)) * 0.07 - Math.abs(Math.sin(q * 5.1 + 1)) * 0.05;
      part(H, q => drip(q) - 0.05, css(tone(S[2], k - 0.2), 0.6));
      part(H, drip, css(tone(col, k - 0.16)));
      part(H, q => H(q) - 0.05, css(tone(col, k + 0.12)));
    }
  }

  /* ---------- keeping the pieces fresh ---------- */
  let job = null,
    seen = [],
    hurry = 0; // job: the piece being painted. seen: pieces on the screen now, back to front. hurry: frames in which waiting is worse than a slow frame
  const EDGE = 96; // screen pixels kept ready beyond the edge of the screen
  function onScreen(W) {
    seen = [];
    const z = vw.z,
      hw = (vw.w / 2 + EDGE) / z,
      hh = (vw.h / 2 + EDGE) / z;
    for (let d = 0; d <= NC * 2 - 2; d++)
      for (let cu = Math.max(0, d - NC + 1); cu <= Math.min(NC - 1, d); cu++) {
        const cv = d - cu,
          x = (cu - cv) * CH * HX,
          y = (cu + cv) * CH * HY;
        if (!wide && (x + CH * HX + PAD < camX - hw || x - CH * HX - PAD > camX + hw || y - TOP * HZ > camY + hh || y + CH * 2 * HY + 110 < camY - hh)) continue;
        const id = inView(cu, cv, vw.r),
          p = pieces.get(vw.r * 1000 + id);
        if (p && !wide) {
          if (p.oy > camY + hh || p.oy + p.h < camY - hh) {
            p.used = landClock;
            continue;
          }
        }
        seen.push({ id, cu, cv, d: GT.dist(x, y + CH * HY - 60, camX, camY) });
      }
  }
  function tendLand(W) {
    landClock++;
    onScreen(W);
    const want = wide ? art.stepFor(FAR_SCALE()) : art.stepFor(Math.min(vw.z * vw.dpr, 4)),
      t0 = performance.now(),
      most = hurry > 0 ? 160 : 6;
    if (hurry > 0) hurry--;
    const missing = seen.filter(q => !pieces.get(vw.r * 1000 + q.id));
    if (missing.length) job = null;
    missing.sort((a, b) => a.d - b.d);
    // Nothing there yet: a quick rough version first, however long it takes for the nearest ones.
    const small = Math.max(0, Math.min(want, 1));
    for (const q of missing) {
      if (performance.now() - t0 > (hurry > 0 ? 220 : 22)) break;
      const g = build(W, vw.r, q.id, small, true);
      let n = g.next();
      while (!n.done) n = g.next();
    }
    for (;;) {
      if (!job) {
        let best = null,
          score = 1e9;
        for (const q of seen) {
          const p = pieces.get(vw.r * 1000 + q.id);
          if (!p) continue;
          const need =
            p.stale === 2 ? 0 : p.style !== style ? 1 : p.stale ? 2 : p.step < want ? 1 : p.step > want + 1 ? 3 : p.step !== want ? 2.5 : 9;
          if (need === 9) continue;
          const s = need * 4000 + q.d;
          if (s < score) {
            score = s;
            best = q;
          }
        }
        if (!best) {
          hurry = Math.min(hurry, 1); // all done, so back to a little work a frame
          break;
        }
        job = { it: build(W, vw.r, best.id, want, false), r: vw.r, W, style, x: best.id % NC, y: (best.id / NC) | 0 };
      }
      if (job.r !== vw.r || job.W !== W || job.style !== style) {
        job = null;
        continue;
      }
      const n = job.it.next();
      if (n.done) job = null;
      if (performance.now() - t0 > most) break;
    }
    landWaits = !!job || seen.some(q => {
      const p = pieces.get(vw.r * 1000 + q.id);
      return !p || p.stale || p.style !== style || p.step < want;
    });
    trim();
  }
  let wide = false, // the player's land is small on the screen, so all of it is wanted
    landWaits = true;
  const FAR_SCALE = () => (vw.dpr > 1.4 ? 0.5 : 0.35); // of the one picture of it
  GT.landStats = () => ({
    pieces: pieces.size,
    mpx: landPx / 1e6,
    waiting: wide ? +(!far.img || far.W !== GT.W || far.r !== vw.r || far.rough) :
      seen.filter(q => {
        const p = pieces.get(vw.r * 1000 + q.id);
        return !p || p.stale || p.step < art.stepFor(Math.min(vw.z * vw.dpr, 4));
      }).length + (job ? 1 : 0),
  });
  // Finish all waiting work now. For pictures and tests.
  GT.settleLand = () => {
    hurry = 1e6;
  };
  // A small tile of one kind of ground, for buttons: a cut block seen from the side.
  art.swatch = function (c, surf) {
    if (!GT.W) return;
    palette();
    const kind = KIND[surf] === undefined ? PATH : KIND[surf],
      line0 = pal.line,
      W1 = { own: new Uint8Array(PLOTS * PLOTS).fill(1), g: new Uint8Array(N * N).fill(230), holes: [], s: GT.W.s };
    job = onEasel = null;
    K = 6;
    cx0 = 40;
    cy0 = 40;
    fields = {};
    mower = x => x * 2.99;
    pal.line = 99;
    Q.e0 = 0.01;
    Q.more = 0;
    Q.fine = 1;
    kinds.fill(kind);
    for (let j = 0; j <= CH; j++)
      for (let i = 0; i <= CH; i++) {
        const k = j * C1 + i;
        Hv[k] = 0;
        Lt[k] = 1;
        Dv[k] = kind === WATER ? 1.2 : 0;
        PX[k] = (i - j) * HX;
        PY[k] = (i + j) * HY;
      }
    const side = kind === WATER ? pal.water[2] : art.rgb(pal.soil[0]);
    poly(c, [-32, 0, 0, 16, 0, 28, -32, 12], css(tone(side, 0.05)));
    poly(c, [32, 0, 0, 16, 0, 28, 32, 12], css(tone(side, -0.24)));
    c.save();
    c.translate(0, -16);
    drawSquare(c, W1, 0, 0, null, { lx: -0.92, ly: 0.4, ux: -0.7, uy: -0.7 });
    if (kind === SAND) {
      c.strokeStyle = css(tone(pal.sand, -0.24), 0.8);
      c.lineWidth = 1.1;
      for (const q of [0.45, 0.68]) {
        c.beginPath();
        c.ellipse(0, 16, 32 * q, 16 * q, 0, 0, TAU);
        c.stroke();
      }
    }
    if (kind !== WATER) strew(c, W1, 0, 0, kind);
    else {
      c.strokeStyle = 'rgba(255,255,255,.7)';
      c.lineWidth = 1.4;
      for (const [x, y, w] of [
        [-6, 10, 9],
        [4, 18, 8],
        [-2, 24, 5],
      ]) {
        c.beginPath();
        c.moveTo(x - w, y);
        c.quadraticCurveTo(x - w / 2, y - 3, x, y);
        c.quadraticCurveTo(x + w / 2, y + 3, x + w, y);
        c.stroke();
      }
    }
    c.restore();
    pal.line = line0;
    fields = {};
  };
  art.redrawLand = () => {
    forgetLand();
    hurry = 3;
  };

  /* ---------- time of day, wind and weather as the picture needs them ---------- */
  const sky = {
    dark: 0,
    tint: null,
    fog: 0,
    rain: 0,
    snow: 0,
    cloud: 0,
    wet: 0,
    sx: 1,
    sy: 0,
    len: 1,
    shade: 0.3,
    wx: 0.5,
    wy: 0.2,
    blow: 0.3,
    side: 1,
    flash: 0,
  };
  // Hour, colour and strength of the light that lies over everything.
  // Each row: the hour, the light on the side of the sun, and the light on the far side.
  const HOURS = [
    [5, 40, 52, 130, 0.42, 24, 32, 100, 0.46],
    [6, 150, 96, 150, 0.26, 40, 44, 130, 0.34],
    [6.7, 255, 168, 96, 0.24, 96, 70, 160, 0.2],
    [7.8, 255, 214, 120, 0.15, 120, 120, 200, 0.05],
    [9.4, 255, 244, 205, 0.03, 255, 244, 205, 0],
    [15.5, 255, 236, 170, 0.03, 255, 236, 170, 0],
    [17.3, 255, 204, 90, 0.17, 210, 120, 110, 0.06],
    [18.6, 255, 160, 60, 0.28, 130, 58, 130, 0.17],
    [19.4, 255, 104, 84, 0.27, 52, 34, 122, 0.31],
    [20.1, 74, 48, 130, 0.35, 24, 28, 110, 0.4],
    [21, 18, 26, 94, 0.5, 10, 16, 76, 0.52],
    [24, 12, 18, 80, 0.54, 12, 18, 80, 0.54],
  ];
  function lookAtSky(dt) {
    const S = GT.S,
      W = GT.W,
      late = GT.lateLight ? GT.lateLight() : 0,
      tod = S.tod - late * clamp((S.tod - 16) / 3, 0, 1),
      k = GT.sky || {},
      near = 1 - Math.exp(-dt * 0.7),
      go = (key, v) => {
        sky[key] += (v - sky[key]) * (frame < 3 ? 1 : near);
      };
    let i = 0;
    while (i < HOURS.length - 2 && HOURS[i + 1][0] < tod) i++;
    const A = HOURS[i],
      B = HOURS[i + 1],
      q = clamp((tod - A[0]) / (B[0] - A[0]), 0, 1);
    sky.tint = [1, 2, 3, 4, 5, 6, 7, 8].map(n => lerp(A[n], B[n], q));
    const kind = k.kind || 'sun';
    go('cloud', k.cloud === undefined ? (kind === 'sun' ? 0.15 : 0.6) : k.cloud);
    go('rain', kind === 'rain' || kind === 'storm' ? Math.max(0.25, k.rain === undefined ? 0.6 : k.rain) : 0);
    go('snow', kind === 'snow' ? 1 : 0);
    go('fog', kind === 'fog' ? (k.fog === undefined ? 1 : k.fog) : 0);
    sky.wet = clamp(sky.wet + (sky.rain > 0.1 ? dt * 0.08 : -dt * 0.025), 0, 1);
    if (frame < 3) sky.wet = sky.rain > 0.1 ? 1 : 0;
    sky.dark = clamp(Math.max((tod - 18.5) / 1.5, (6.6 - tod) / 0.8, sky.rain * (kind === 'storm' ? 0.45 : 0)), 0, 1);
    // Shadows swing round from the right in the morning to the foreground in the evening, and are long at both ends of the day.
    const t = clamp((tod - 6) / 14, 0, 1),
      a = lerp(-0.4, 1.0, t);
    sky.len = 0.42 + 1.5 * Math.abs(2 * t - 1) ** 2.2;
    sky.sx = Math.cos(a) * sky.len;
    sky.sy = Math.sin(a) * 0.5 * sky.len;
    sky.shade = 0.32 * (1 - sky.cloud * 0.55) * (1 - sky.rain * 0.3) * (1 - sky.fog * 0.8) * (1 - clamp((tod - 19) / 1.4, 0, 0.75)) + 0.04;
    const w = GT.wind || { x: 4, y: 2 },
      mph = Math.hypot(w.x, w.y),
      o = [turnU(0, 0, vw.r), turnV(0, 0, vw.r)],
      du = turnU(w.x, w.y, vw.r) - o[0],
      dv = turnV(w.x, w.y, vw.r) - o[1],
      X = (du - dv) * 32,
      Y = (du + dv) * 16,
      L = Math.hypot(X, Y) || 1;
    go('wx', X / L);
    go('wy', Y / L);
    go('blow', clamp(mph / 22, 0.1, 1));
    sky.side = Math.abs(sky.wx) < 0.12 ? sky.side : Math.sign(sky.wx);
    if (kind === 'storm' && moving() && sky.flash <= 0 && Math.random() < dt * 0.05) sky.flash = 1;
    sky.flash = Math.max(0, sky.flash - dt * 3.2);
  }

  /* ---------- what stands on the land and does not move ---------- */
  // Kept in a list from the back to the front, made again when something is built, planted or shaped, or the view is turned.
  let things = [],
    thingsKey = '',
    sceneRev = 0,
    casters = null;
  const bump = () => {
    sceneRev++;
  };
  const SOLID = {
    club: [
      [1, 0.9, 3.9, 2.8, 1.8],
      [0.5, 0.6, 4.5, 2.7, 2.2],
      [0.4, 0.5, 4.6, 2.7, 3.3],
      [0.3, 0.45, 4.7, 2.7, 3.7],
    ],
    snack: [[0.18, 0.12, 1.82, 0.9, 1.4]],
    toilet: [[0.14, 0.16, 0.86, 0.82, 1.5]],
    bench: [[0.3, 0.1, 0.65, 0.85, 0.45]],
    shop: [
      [0.3, 0.45, 1.7, 1.4, 1.45],
      [0.2, 0.2, 1.8, 1.5, 1.6],
      [0.16, 0.16, 1.84, 1.5, 2.9],
      [0.14, 0.14, 1.86, 1.55, 2.75],
    ],
    statue: [[0.3, 0.3, 0.7, 0.7, 1.7]],
    fount: [[0.6, 0.6, 1.4, 1.4, 0.8]],
    sprink: [[0.4, 0.4, 0.6, 0.6, 0.2]],
  };
  // A tournament has a grandstand and a leaderboard by its last green, on open ground and out of the line of play.
  const FRONT = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  const eventOn = W => {
    const E = W.event;
    return !!E && E.holes && (E.state === 'live' || E.state === 'night' || (E.state === 'booked' && E.day - GT.S.day <= 1));
  };
  function dressing(W) {
    if (!art.eventSize || !eventOn(W)) return [];
    const h = W.holes.find(q => q.id === W.event.holes[W.event.holes.length - 1]);
    if (!h) return [];
    const taken = new Set(),
      out = [];
    const free = (x, y) => {
      if (!GT.inside(x, y) || taken.has(y * N + x)) return false;
      const i = y * N + x;
      return W.own[GT.plotAt(x, y)] && !W.o[i] && !(W.b && W.b[i]) && (W.s[i] === SURF.ROUGH || W.s[i] === SURF.BARE || W.s[i] === SURF.DEEP);
    };
    for (const type of ['stand', 'board']) {
      const size = art.eventSize(type);
      let best = null,
        score = 1e9;
      for (let rot = 0; rot < 4; rot++)
        for (let y = Math.floor(h.pin.y) - 9; y < h.pin.y + 9; y++)
          for (let x = Math.floor(h.pin.x) - 9; x < h.pin.x + 9; x++) {
            const [w, d] = rot % 2 ? [size[1], size[0]] : size,
              mx = x + w / 2,
              my = y + d / 2,
              dx = h.pin.x - mx,
              dy = h.pin.y - my,
              D = Math.hypot(dx, dy);
            if (D < 3) continue;
            const facing = (dx * FRONT[rot][0] + dy * FRONT[rot][1]) / D;
            if (facing < 0.7) continue;
            let bad = D + (1 - facing) * 6;
            for (const q of W.holes) {
              if (GT.dist(q.tee.x, q.tee.y, mx, my) < 4) bad += 8;
              for (const p of q.line || [])
                if (GT.dist(p.x, p.y, mx, my) < 2.6) {
                  bad += 4;
                  break;
                }
            }
            if (bad >= score) continue;
            let ok = true;
            for (let b = 0; b < d && ok; b++) for (let a = 0; a < w && ok; a++) ok = free(x + a, y + b);
            if (ok) {
              score = bad;
              best = { id: -1 - out.length, type, x, y, rot, lvl: 0 };
            }
          }
      if (best) {
        out.push(best);
        const [w, d] = sizeOf(best);
        for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) taken.add((best.y + b) * N + best.x + a);
      }
    }
    return out;
  }
  function arrange(W) {
    const r = vw.r,
      key = `${sceneRev}|${r}|${W.rev}|${style}|${eventOn(W)}`;
    if (key === thingsKey) return;
    thingsKey = key;
    things = [];
    casters = [];
    facts(W);
    for (let i = 0; i < N * N; i++) {
      const o = W.o[i];
      if (!o) continue;
      const x = i % N,
        y = (i / N) | 0,
        mx = x + 0.5 + (hash(x, y, 1) - 0.5) * 0.34,
        my = y + 0.5 + (hash(x, y, 2) - 0.5) * 0.34,
        u = turnU(mx, my, r),
        v = turnV(mx, my, r),
        h = GT.heightAt(W, mx, my),
        dull = W.own[GT.plotAt(x, y)] ? 0 : 1,
        k = 0.86 + hash(x, y, 4) * 0.3;
      things.push({
        d: u + v,
        x: (u - v) * HX,
        y: (u + v) * HY - h * HZ,
        type: 0,
        o,
        v: (hash(x, y, 6) * art.VARIANTS) | 0,
        dull,
        k,
        cut: hiddenBy(u, v, h, r),
        sway: o === OBJ.ROCK ? 0 : 1,
        high: h > pal.line - 0.4 ? 1 : 0,
        i,
      });
      const T = GT.OBJECTS[o];
      casters.push({
        u,
        v,
        x: (u - v) * HX,
        y: (u + v) * HY - h * HZ,
        tree: o,
        H: T.tall * 40 * k * (o === OBJ.ROCK ? 0.8 : 1.05),
        R: T.wide * 46 * k * (GT.kindOf(o) === OBJ.PINE || GT.kindOf(o) === OBJ.PALM ? 1.25 : 1.1),
      });
    }
    if (art.plan) for (const b of W.builds.concat(dressing(W))) standBuilding(b, r);
    W.holes.forEach((h, n) => {
      const mark = (p, type, dx, dy, tall) => {
        const x = p.x + dx,
          y = p.y + dy,
          u = turnU(x, y, r),
          v = turnV(x, y, r),
          H = GT.heightAt(W, x, y);
        things.push({
          d: u + v + (type === 2 ? 0.02 : 0),
          x: (u - v) * HX,
          y: (u + v) * HY - H * HZ,
          type,
          hole: h,
          n: n + 1,
          cut: hiddenBy(u, v, H, r),
        });
        casters.push({ u, v, x: (u - v) * HX, y: (u + v) * HY - H * HZ, tree: 0, H: tall, R: type === 2 ? 1 : 5 });
      };
      mark(h.pin, 2, 0, 0, 40);
      const q = (h.line && h.line[Math.min(3, h.line.length - 1)]) || h.pin,
        a = Math.atan2(q.y - h.tee.y, q.x - h.tee.x),
        s = Math.sin(a),
        c = Math.cos(a);
      mark(h.tee, 3, s * 1.05 - c * 0.35, -c * 1.05 - s * 0.35, 20);
      // White balls on the middle tee, red on the front one and blue on the back one.
      for (const [key, col] of [
        ['mid', '#ffffff'],
        ['front', '#ff5a4f'],
        ['back', '#3f8fe0'],
      ]) {
        const t = GT.teeAt(W, h, key);
        if (key !== 'mid' && t === h.tee) continue;
        const g = GT.teeAim(h, t),
          si = Math.sin(g),
          co = Math.cos(g);
        for (const k of [-1, 1]) {
          mark(t, 4, si * 0.42 * k + co * 0.3, -co * 0.42 * k + si * 0.3, 3);
          things[things.length - 1].tint = col;
        }
      }
    });
    // White stakes where the ground of the next hole begins.
    const put = [];
    if (GT.stakes)
      for (const h of W.holes)
        for (const p of GT.stakes(W, h)) {
          if (put.some(q => GT.dist(p.x, p.y, q.x, q.y) < 2)) continue;
          put.push(p);
          const u = turnU(p.x, p.y, r),
            v = turnV(p.x, p.y, r),
            H = GT.heightAt(W, p.x, p.y);
          things.push({ d: u + v, x: (u - v) * HX, y: (u + v) * HY - H * HZ, type: 5, hole: h, cut: hiddenBy(u, v, H, r) });
        }
    things.sort((a, b) => a.d - b.d);
    shades.clear();
  }
  // A building's parts. One that is much longer than it is wide is cut into upright strips, each with its own depth, so that people can stand on either side of it.
  function standBuilding(b, r) {
    const plan = planOf(b),
      q = seat(b, r),
      K0 = art.Kit(q.e, plan.w, plan.d),
      X = (q.u0 - q.v0) * HX,
      Y = (q.u0 + q.v0) * HY - q.h * HZ,
      cut = hiddenBy(q.u1, q.v1, q.h, r),
      solids = plan.casts || SOLID[b.type];
    plan.parts.forEach((P, i) => {
      const a = K0.view(P.box[0], P.box[1]),
        c = K0.view(P.box[2], P.box[3]),
        u0 = q.u0 + Math.min(a[0], c[0]),
        u1 = q.u0 + Math.max(a[0], c[0]),
        v0 = q.v0 + Math.min(a[1], c[1]),
        v1 = q.v0 + Math.max(a[1], c[1]),
        mid = (u0 + u1 + v0 + v1) / 2,
        base = { x: X, y: Y, type: 1, b, plan, i, e: q.e, P, K: K0, cut, pic: {}, su: q.u1 - q.u0, sv: q.v1 - q.v0 };
      if (Math.abs(u1 - u0 - v1 + v0) < 0.6 || !P.draw || P.over) things.push({ ...base, d: mid, s0: null, last: true });
      else {
        let far = 0;
        const n = Math.ceil(u1 - v0 - (u0 - v1));
        for (let s = 0; s < n; s++) {
          const m = u0 - v1 + s + 0.5,
            front = m > u1 - v1 ? 2 * u1 - m : 2 * v1 + m,
            back = m > u0 - v0 ? 2 * v0 + m : 2 * u0 - m,
            d = (front + back) / 2;
          far = Math.max(far, d);
          things.push({ ...base, d, s0: s === 0 ? -1e4 : (u0 - v1 + s) * HX - X, s1: s === n - 1 ? 1e4 : (u0 - v1 + s + 1) * HX - X, last: false });
        }
        if (P.live) things.push({ ...base, d: far + 0.01, s0: null, last: true, only: true });
      }
      if (!solids && P.draw && P.tall > 0.55 && Math.min(u1 - u0, v1 - v0) > 0.24) {
        const m = Math.min(0.14, (u1 - u0) / 5);
        casters.push({ u: (u0 + u1) / 2, v: (v0 + v1) / 2, box: [u0 + m, v0 + m, u1 - m, v1 - m], h: q.h, H: P.tall * 40 * 0.72, need: P.need, b });
      }
    });
    // Some give their own shadows: {box: [a0, b0, a1, b1], z (how far off the ground it starts), H} or, for something round, {at: [a, b], R, H}.
    if (plan.casts) {
      for (const s of plan.casts) {
        const g = s.at ? [...s.at, ...s.at] : s.box,
          a = K0.view(g[0], g[1]),
          c = K0.view(g[2], g[3]),
          B = [q.u0 + Math.min(a[0], c[0]), q.v0 + Math.min(a[1], c[1]), q.u0 + Math.max(a[0], c[0]), q.v0 + Math.max(a[1], c[1])],
          u = (B[0] + B[2]) / 2,
          v = (B[1] + B[3]) / 2;
        casters.push(s.at ? { u, v, x: (u - v) * HX, y: (u + v) * HY - q.h * HZ, tree: OBJ.OAK, H: s.H, R: s.R } : { u, v, box: B, h: q.h, H: s.H, z: s.z || 0 });
      }
    } else if (solids) {
      const s = solids[Math.min(b.lvl || 0, solids.length - 1)],
        a = K0.view(s[0], s[1]),
        c = K0.view(s[2], s[3]),
        B = [q.u0 + Math.min(a[0], c[0]), q.v0 + Math.min(a[1], c[1]), q.u0 + Math.max(a[0], c[0]), q.v0 + Math.max(a[1], c[1])];
      casters.push({ u: (B[0] + B[2]) / 2, v: (B[1] + B[3]) / 2, box: B, h: q.h, H: s[4] * 40 });
    }
  }

  /* ---------- shadows on the ground ---------- */
  // Every piece of land has a small bitmap with the shadows of all that stands, drawn again when the sun has moved on a bit.
  const shades = new Map();
  function castOne(c, q, sx, sy) {
    if (q.box) {
      const [u0, v0, u1, v1] = q.box,
        dx = sx * q.H,
        dy = sy * q.H,
        P = [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ].map(p => [(p[0] - p[1]) * HX, (p[0] + p[1]) * HY - q.h * HZ]),
        z = (q.z || 0) / q.H,
        all = P.map(p => [p[0] + dx * z, p[1] + dy * z])
          .concat(P.map(p => [p[0] + dx, p[1] + dy]))
          .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
        half = L => {
          const H = [];
          for (const p of L) {
            while (
              H.length > 1 &&
              (H[H.length - 1][0] - H[H.length - 2][0]) * (p[1] - H[H.length - 2][1]) -
                (H[H.length - 1][1] - H[H.length - 2][1]) * (p[0] - H[H.length - 2][0]) <=
                0
            )
              H.pop();
            H.push(p);
          }
          H.pop();
          return H;
        };
      const hull = half(all).concat(half(all.slice().reverse()));
      hull.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
      c.closePath();
      return;
    }
    const ex = q.x + sx * q.H,
      ey = q.y + sy * q.H,
      a = Math.atan2(sy, sx),
      L = Math.hypot(sx, sy) || 1,
      nx = -sy / L,
      ny = sx / L;
    if (q.R < 6) {
      const w = Math.max(1, q.R);
      c.moveTo(q.x - nx * w, q.y - ny * w);
      c.lineTo(ex - nx * w, ey - ny * w);
      c.lineTo(ex + nx * w, ey + ny * w);
      c.lineTo(q.x + nx * w, q.y + ny * w);
      c.closePath();
      return;
    }
    const low = q.tree === OBJ.BUSH || q.tree === OBJ.ROCK || q.tree === OBJ.REEDS || q.tree === OBJ.SCRUB || q.tree === OBJ.CACTUS;
    if (low) {
      c.moveTo(q.x + q.R, q.y);
      c.ellipse(q.x + sx * q.H * 0.35, q.y + sy * q.H * 0.35, q.R * 0.95 + L * q.H * 0.3, q.R * 0.5, a, 0, TAU);
      return;
    }
    if (GT.kindOf(q.tree) === OBJ.PINE) {
      const w = q.R * 0.95;
      c.moveTo(q.x + w, q.y);
      c.ellipse(q.x + sx * q.H * 0.12, q.y + sy * q.H * 0.12, w, w * 0.5, 0, 0, TAU);
      c.closePath();
      c.moveTo(q.x - nx * w * 0.8, q.y - ny * w * 0.8);
      c.lineTo(ex, ey);
      c.lineTo(q.x + nx * w * 0.8, q.y + ny * w * 0.8);
      c.closePath();
      return;
    }
    const m = 0.62,
      cx = q.x + sx * q.H * m,
      cy = q.y + sy * q.H * m,
      w = 2.6;
    c.moveTo(q.x - nx * w, q.y - ny * w);
    c.lineTo(cx - nx * w, cy - ny * w);
    c.lineTo(cx + nx * w, cy + ny * w);
    c.lineTo(q.x + nx * w, q.y + ny * w);
    c.closePath();
    c.moveTo(cx + Math.cos(a) * (q.R * 0.8 + L * q.H * 0.26), cy + Math.sin(a) * (q.R * 0.8 + L * q.H * 0.26));
    c.ellipse(cx, cy, q.R * 0.8 + L * q.H * 0.26, q.R * 0.56, a, 0, TAU);
  }
  let bins = null,
    binsKey = '';
  function binCasters() {
    if (binsKey === thingsKey) return;
    binsKey = thingsKey;
    bins = new Map();
    for (const q of casters) {
      const k = Math.floor(q.v / CH) * NC + Math.floor(q.u / CH);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(q);
    }
  }
  function tendShade() {
    binCasters();
    const slotNow = Math.round(GT.S.tod * 4),
      key = `${thingsKey}|${slotNow}`;
    let spent = 0;
    for (const q of seen) {
      const id = vw.r * 1000 + q.id,
        p = pieces.get(id);
      if (!p) continue;
      const s = shades.get(id);
      if (s && s.key === key && s.p === p) continue;
      if (s && spent > (hurry > 0 ? 80 : 2.2)) continue;
      const t = performance.now(),
        res = Math.min(p.s, 0.7);
      let list = null;
      for (let b = -1; b < 2; b++)
        for (let a = -1; a < 2; a++) {
          if (q.cu + a < 0 || q.cv + b < 0 || q.cu + a >= NC || q.cv + b >= NC) continue;
          const L = bins.get((q.cv + b) * NC + q.cu + a);
          if (L) list = list ? list.concat(L) : L;
        }
      if (!list) {
        shades.set(id, { key, p, img: null });
        continue;
      }
      const w = Math.ceil(p.w * res),
        h = Math.ceil(p.h * res),
        img = s && s.img && s.img.width === w && s.img.height === h ? s.img : art.canvas(w, h),
        c = img.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      c.setTransform(res, 0, 0, res, -p.ox * res, -p.oy * res);
      c.save();
      c.clip(p.clip);
      c.beginPath();
      for (const g of list) castOne(c, g, sky.sx, sky.sy);
      c.fillStyle = 'rgb(18,34,78)';
      c.fill();
      c.restore();
      shades.set(id, { key, p, img, res });
      spent += performance.now() - t;
    }
    if (shades.size > 220) for (const [k, s] of shades) if (pieces.get(k) !== s.p) shades.delete(k);
  }

  /* ---------- drawing one standing thing ---------- */
  let step = 3,
    env = null,
    night = [];
  function treePic(q) {
    const id = ((q.o * 6 + q.v) * 2 + q.dull) * 2 + q.high,
      row = treeTab[step] || (treeTab[step] = []);
    let e = row[id];
    if (e && !e.gone) {
      e.used = art.now();
      return e;
    }
    const haze = css(pal.haze);
    e = art.sprite(`t${q.o}.${q.v}.${q.dull}${q.high}|${palKey}`, art.TREE_BOX[q.o], step, c =>
      art.tree(c, q.o, q.v, {
        biome: pal.biome,
        season: pal.season,
        dull: !!q.dull,
        snow: pal.settled > 0 || q.high,
        haze: art.rgb(haze) || pal.haze,
      }),
    );
    return (row[id] = e);
  }
  // Put a bitmap down with its feet at x, y. cut: how much of the bottom is behind a hill.
  /* ---------- seeing through what stands in the way ---------- */
  // While the player lines up a shot, GT.clearView holds the places on the map that must stay in sight: the ball, the hole and the way between them.
  // Whatever is drawn over one of them turns see-through, gently, and comes back when it is out of the way.
  GT.clearView = null;
  let needs = null, // the same places, on the picture
    needsBox = null,
    fadeBy = 0;
  const veils = new WeakMap(), // how solid each person and building is just now
    hiders = new Map();
  function keepClear(dt) {
    const L = GT.clearView;
    needs = L && L.length ? L.map(p => onLand(clamp(p.x, 0, N), clamp(p.y, 0, N))) : null;
    if (needs) needsBox = [Math.min(...needs.map(p => p[0])), Math.min(...needs.map(p => p[1])), Math.max(...needs.map(p => p[0])), Math.max(...needs.map(p => p[1]))];
    fadeBy = moving() ? 1 - Math.exp(-dt * 9) : 1;
    hiders.clear();
  }
  // Does something drawn from (x0, y0) to (x1, y1) cover one of those places?
  function covers(x0, y0, x1, y1) {
    if (!needs || x1 < needsBox[0] - 5 || x0 > needsBox[2] + 5 || y1 < needsBox[1] || y0 > needsBox[3] + 3) return false;
    return needs.some(p => p[0] > x0 - 5 && p[0] < x1 + 5 && p[1] > y0 - 3 && p[1] < y1);
  }
  const soften = (was, to) => (Math.abs(to - was) < 0.02 ? to : was + (to - was) * fadeBy);
  // How solid to draw a tree, part of a building or sign.
  function solidity(q) {
    if (!needs && q.veil === undefined) return 1;
    let over = false;
    if (needs && q.type === 0) {
      const e = treePic(q),
        in_ = e.w * q.k * 0.1;
      over = covers(q.x + e.x * q.k + in_, q.y + e.y * q.k + in_, q.x + (e.x + e.w) * q.k - in_, q.y);
    } else if (needs && q.type === 1) {
      over = hiders.get(q.b);
      if (over === undefined) {
        over = covers(q.x - q.sv * HX, q.y - art.tall(q.b.type, q.b.lvl) * HZ, q.x + q.su * HX, q.y + (q.su + q.sv) * HY * 0.8);
        hiders.set(q.b, over);
      }
    } else if (needs && q.type !== 2 && q.type !== 4) over = covers(q.x - 9, q.y - 30, q.x + 9, q.y);
    const v = soften(q.veil === undefined ? 1 : q.veil, over ? 0.16 : 1);
    q.veil = v === 1 ? undefined : v;
    return v;
  }
  // And a person, animal or cart. sheer: always as see-through as that, as the player is over a putt.
  function presence(q) {
    const g = q.g;
    if (!g || q.draw === drawBallItem) return 1;
    const was = veils.get(g);
    if (!needs && was === undefined && !g.sheer) return 1;
    const wide = q.car || q.ride ? 17 : 10,
      to = Math.min(g.sheer || 1, !g.solid && covers(q.x - wide * big, q.y - (q.car ? 38 : 44) * big, q.x + wide * big, q.y + 1) ? 0.24 : 1),
      v = soften(was === undefined ? 1 : was, to);
    if (v === 1) veils.delete(g);
    else veils.set(g, v);
    return v;
  }
  function drawLive(q) {
    const v = presence(q);
    if (v < 1) ctx.globalAlpha = v;
    q.draw(q);
    if (v < 1) ctx.globalAlpha = 1;
  }
  function put(e, x, y, k, cut) {
    if (cut > 0) {
      const all = -e.y * k - cut;
      if (all <= 0) return;
      const part = Math.min(e.h, all / k),
        sh = part * e.s;
      ctx.drawImage(e.img, 0, 0, e.img.width, sh, x + e.x * k, y + e.y * k, e.w * k, part * k);
      return;
    }
    ctx.drawImage(e.img, x + e.x * k, y + e.y * k, e.w * k, e.h * k);
  }
  function drawThing(q, sway) {
    if (q.type === 0) {
      const e = treePic(q);
      if (sway && q.sway && !q.cut) {
        const a = Math.sin(clock * (1.1 + sky.blow) + q.x * 0.013 + q.y * 0.007) * 0.022 * sky.blow + 0.02 * sky.blow * sky.wx;
        ctx.transform(1, 0, -a, 1, a * q.y, 0);
        put(e, q.x, q.y, q.k, 0);
        ctx.transform(1, 0, a, 1, -a * q.y, 0);
      } else put(e, q.x, q.y, q.k, q.cut);
      return;
    }
    if (q.type === 1) return drawPart(q);
    if (q.type === 2) return drawFlag(q);
    if (q.type === 3) return drawTeeSign(q);
    if (q.type === 5) {
      if (q.cut > 8) return;
      ctx.fillStyle = 'rgba(24,30,56,.25)';
      ctx.fillRect(q.x - 1, q.y - 1.5, 11, 3);
      ctx.fillStyle = '#6b7685';
      ctx.fillRect(q.x - 3.4, q.y - 24.8, 6.8, 25);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(q.x - 2.6, q.y - 24, 5.2, 24);
      ctx.fillStyle = '#ff5a4f';
      ctx.fillRect(q.x - 2.6, q.y - 21, 5.2, 4);
      return;
    }
    if (q.cut < 3) {
      oval(ctx, q.x, q.y - 1.8, 3.5, 3, '#3a3a48');
      oval(ctx, q.x - 0.4, q.y - 2.3, 2.7, 2.2, q.hole.open ? q.tint : '#c9d1d6');
    }
  }
  function partPic(q, which) {
    const k = which + step;
    let e = q.pic[k];
    if (e && !e.gone) {
      e.used = art.now();
      return e;
    }
    e = art.partSprite(q.plan, q.i, q.e, step, which);
    return (q.pic[k] = e);
  }
  // One building part, or the slice of it that belongs at this depth.
  function slice(e, q) {
    if (q.s0 === null) {
      put(e, q.x, q.y, 1, Math.max(0, q.cut - 30));
      return;
    }
    const a = clamp(Math.round((q.s0 - e.x) * e.s), 0, e.img.width),
      b = clamp(Math.round((q.s1 - e.x) * e.s), 0, e.img.width);
    if (b > a) ctx.drawImage(e.img, a, 0, b - a, e.img.height, q.x + e.x + a / e.s, q.y + e.y, (b - a) / e.s, e.img.height / e.s);
  }
  // Which mats at each driving range have a real customer on them, as bits, so that nobody else is drawn there.
  function matsInUse() {
    const all = new Map();
    for (const g of GT.golfers || []) {
      const b = g.state === 'use' && g.spot && g.spot.b;
      if (!b || b.type !== 'range' || g.spot.slot >= 6) continue;
      const w = GT.BUILDS.range.w,
        x = g.spot.x - b.x,
        y = g.spot.y - b.y;
      const along = [x, w - y, w - x, y][(b.rot || 0) % 4],
        mat = Math.floor((along - 0.2) / ((w - 0.4) / 6));
      if (mat >= 0 && mat < 6) all.set(b, (all.get(b) || 0) | (1 << mat));
    }
    return all;
  }
  function drawPart(q) {
    const P = q.P;
    if (P.need && (GT.golfers || []).length < P.need) return;
    if (P.draw && !q.only) {
      const solid = ctx.globalAlpha;
      slice(partPic(q, ''), q);
      if (sky.dark > 0.04) {
        ctx.globalAlpha = Math.min(1, sky.dark * 1.3) * solid;
        slice(partPic(q, 'g'), q);
        ctx.globalAlpha = solid;
      }
    }
    if (q.last && P.live) {
      env.taken = env.mats.get(q.b) || 0;
      ctx.save();
      ctx.translate(q.x, q.y);
      P.live(ctx, q.K, clock + q.b.id * 1.7, env);
      ctx.restore();
    }
    if (q.last && P.over) put(partPic(q, 'o'), q.x, q.y, 1, 0);
    if (sky.dark > 0.04 && (q.last || q.s0 === -1e4) && !q.lit) {
      night.push(q);
    }
  }
  const colours = () => (GT.clubLook && GT.clubLook()) || { a: '#ff5a4f', b: '#ffffff', badge: 0 };
  function drawFlag(q) {
    if (q.cut > 46) return;
    const h = q.hole,
      c = ctx,
      big = clamp(0.8 / vw.z, 1, 1.5),
      top = q.y - 52 * big,
      L = env.club;
    if (q.cut < 4) {
      oval(c, q.x, q.y, 3.4, 1.8, '#23402a');
      oval(c, q.x + 0.4, q.y + 0.4, 2.6, 1.2, '#10231a');
    }
    line(c, [q.x, q.y - q.cut, q.x, top], 2.2 * big, '#8d99a3');
    line(c, [q.x - 0.4 * big, q.y - q.cut, q.x - 0.4 * big, top], 1.2 * big, '#ffffff');
    const col = h.wrong || !h.open ? '#b9c3c9' : L.a;
    c.save();
    c.translate(q.x, top);
    c.scale(big, big);
    art.waving(c, 0, 0, 25, 16, col, clock + q.n, env);
    const s = env.side,
      k = env.blow;
    c.translate(s * 25 * 0.47 * (0.35 + 0.65 * k), 8.4 + (1 - k) * 7 + (env.still ? 0 : Math.sin((clock + q.n) * (3 + k * 5) - 2.4) * 0.8));
    c.fillStyle = art.rgb(col)[0] * 0.3 + art.rgb(col)[1] * 0.59 + art.rgb(col)[2] * 0.11 > 170 ? '#2a2430' : '#ffffff';
    c.font = '800 11px Grandstander, "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(q.n, 0, 0.6);
    c.restore();
    oval(c, q.x, top - 1, 2.2 * big, 2.2 * big, '#ffd23f');
  }
  function drawTeeSign(q) {
    if (q.cut > 18) return;
    const firm = GT.sponsorOf(GT.W, q.hole);
    const e = art.sprite(
      `s${q.n}|${firm ? firm.col : ''}|${env.club.a}${env.club.b}${env.club.badge}${q.hole.open && !q.hole.wrong ? 1 : 0}|${pal.settled ? 1 : 0}`,
      [-16, -34, 18, 5],
      step,
      c => {
        const col = q.hole.open && !q.hole.wrong ? env.club.a : '#9aa6ad';
        for (const x of [-8, 8]) {
          line(c, [x + 0.6, 0.6, x + 0.6, -14], 2.6, '#5d432c');
          line(c, [x, 0, x, -14], 1.5, '#a9794c');
        }
        art.round(c, -12.4, -28.6, 25.6, 17, 3);
        c.fillStyle = css(tone(col, -0.45));
        c.fill();
        art.round(c, -12.6, -29.6, 24.8, 16, 3);
        c.fillStyle = css(col);
        c.fill();
        c.strokeStyle = css(env.club.b);
        c.lineWidth = 1.2;
        art.round(c, -11, -28, 21.6, 12.8, 2);
        c.stroke();
        c.fillStyle = '#ffffff';
        c.strokeStyle = 'rgba(20,24,50,.55)';
        c.lineWidth = 2;
        c.font = '800 12px Grandstander, "Trebuchet MS", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        const X = GT.drawBadge ? 4.4 : 0;
        c.strokeText(q.n, X, -21);
        c.fillText(q.n, X, -21);
        if (GT.drawBadge) {
          c.save();
          c.translate(-5.6, -21.8);
          GT.drawBadge(c, env.club, 10);
          c.restore();
        }
        // A sponsor's board hangs under the number.
        if (firm) {
          art.round(c, -11.4, -12.6, 23, 9, 2);
          c.fillStyle = '#1c2b33';
          c.fill();
          art.round(c, -10.8, -12.4, 21.6, 8, 1.6);
          c.fillStyle = css(firm.col);
          c.fill();
          line(c, [-7.4, -9.6, 7.4, -9.6], 1.8, '#ffffff');
          line(c, [-5, -7, 5, -7], 1.1, 'rgba(255,255,255,.8)');
        }
        if (pal.settled) oval(c, 0, -29.6, 12, 2, '#ffffff');
      },
    );
    put(e, q.x, q.y, 1, q.cut);
  }

  /* ---------- people, animals and balls ---------- */
  const PX_TALL = 40;
  let big = 1;
  const spin = f => (f || 0) + (vw.r * Math.PI) / 2 + Math.PI / 4;
  const inSight = (x, y, m) =>
    x > camX - vw.w / 2 / vw.z - m && x < camX + vw.w / 2 / vw.z + m && y > camY - vw.h / 2 / vw.z - m && y < camY + vw.h / 2 / vw.z + m + 60;
  function place(p) {
    const deck = p.fly ? null : GT.onDeck(GT.W, clamp(p.x, 0, N), clamp(p.y, 0, N)), // on a bridge, they keep to it
      x = deck ? deck.x : clamp(p.x, 0, N),
      y = deck ? deck.y : clamp(p.y, 0, N),
      u = turnU(x, y, vw.r),
      v = turnV(x, y, vw.r),
      h = (deck ? deck.h : ground(x, y)) + (p.up || 0);
    return { u, v, h, x: (u - v) * HX, y: (u + v) * HY - h * HZ, d: u + v + 0.02 };
  }
  function drawPersonItem(q) {
    const g = q.g,
      yaw = spin(g.face),
      pose = q.ride && g.pose !== 'work' ? 'drive' : g.pose || 'stand',
      look = q.look,
      o = q.o;
    if (q.car) {
      const e0 = art.buggySprite(yaw, q.car, 0, step),
        e1 = art.buggySprite(yaw, q.car, 1, step),
        k = big;
      put(e0, q.x, q.y, k, q.cut);
      if (q.cut < 24)
        put(
          art.personSprite(look, PX_TALL, yaw, 'drive', g.t || 0, o, step),
          q.x - Math.cos(yaw) * 5 * k,
          q.y - 8 * k - Math.sin(yaw) * 2.5 * k,
          k,
          0,
        );
      put(e1, q.x, q.y, k, q.cut);
      return;
    }
    if (art.riderSprite && q.ride) {
      put(art.riderSprite(look, yaw, q.ride, g.t || 0, step), q.x, q.y, big, q.cut);
      return;
    }
    put(art.personSprite(look, PX_TALL, yaw, pose, g.t || 0, o, step), q.x, q.y, big, q.cut);
  }
  const drawTrolleyItem = q => put(art.trolleySprite(spin(q.g.face), (q.g.look && q.g.look.hatCol) || '#e8503f', step), q.x, q.y, big, q.cut);
  const drawBeastItem = q => {
    const b = q.g;
    put(art.beastSprite(b.kind, spin(b.face), b.pose || 'idle', b.t || 0, step), q.x, q.y, big, q.cut);
  };
  const drawMessItem = q => {
    if (q.cut > 4) return;
    const c = ctx,
      x = q.x,
      y = q.y;
    if (q.g.kind === 'hole') {
      for (const [a, b, r] of [
        [-7, -1, 4.6],
        [5, -3, 5.4],
        [8, 2, 4],
        [-3, 3.4, 4.4],
      ]) {
        oval(c, x + a, y + b, r, r * 0.62, '#7a4f2f');
        oval(c, x + a - 0.6, y + b - 0.8, r * 0.8, r * 0.45, '#a8713f');
      }
      oval(c, x, y, 7.4, 3.9, '#5a3820');
      oval(c, x + 0.4, y + 0.6, 5.8, 2.8, '#27160e');
    } else
      for (const [a, b, r] of [
        [-5, 0, 2.6],
        [2, -2.4, 2.2],
        [5, 1.6, 2.8],
        [-1, 3, 2],
      ]) {
        oval(c, x + a + 0.5, y + b + 0.6, r, r * 0.6, 'rgba(30,40,20,.35)');
        oval(c, x + a, y + b, r, r * 0.62, '#6d7a3a');
        oval(c, x + a - 0.5, y + b - 0.6, r * 0.55, r * 0.3, '#eef0d2');
      }
  };
  const ballSize = () => Math.max(2.1, 1.7 / vw.z);
  const drawBallItem = q => {
    const c = ctx,
      r = ballSize();
    oval(c, q.x + r * 0.2, q.y - r * 0.7 + r * 0.25, r * 1.14, r * 1.14, 'rgba(30,40,60,.55)');
    oval(c, q.x, q.y - r * 0.7, r, r, (q.g && q.g.tint) || '#ffffff');
    oval(c, q.x + r * 0.25, q.y - r * 0.45, r * 0.55, r * 0.5, q.g && q.g.tint ? 'rgba(28,43,51,.16)' : '#d5dde3');
    oval(c, q.x - r * 0.1, q.y - r * 0.85, r * 0.6, r * 0.55, '#ffffff');
  };
  // Everything alive, with its place on the screen. Also gathers shadows (into one path) and thoughts.
  let bubbles = [],
    live = [],
    trails = [];
  function gather(W) {
    live = [];
    bubbles = [];
    trails = [];
    big = clamp(0.62 / vw.z, 1, 1.35);
    const shade = new Path2D(),
      sx = sky.sx,
      sy = sky.sy,
      ang = Math.atan2(sy, sx),
      len = Math.hypot(sx, sy);
    const cast = (x, y, w, h) => {
      const a = w + len * h * 0.42;
      shade.moveTo(x + sx * h * 0.42 + Math.cos(ang) * a, y + sy * h * 0.42 + Math.sin(ang) * a);
      shade.ellipse(x + sx * h * 0.42, y + sy * h * 0.42, a, w * 0.5, ang, 0, TAU);
      shade.closePath();
    };
    const add = (g, draw, extra, w, h, m) => {
      const q = place(g);
      if (!inSight(q.x, q.y, m || 60)) return null;
      q.g = g;
      q.draw = draw;
      q.cut = hiddenBy(q.u, q.v, q.h, vw.r);
      Object.assign(q, extra);
      if (q.cut < h * big) live.push(q);
      if (q.cut < 3) {
        const y = g.up ? q.y + g.up * HZ : q.y;
        cast(q.x, y, w * big, h * big);
      }
      return q;
    };
    const talk = (g, q, h) => {
      if (g.say && q && q.cut < 30) bubbles.push({ x: q.x, y: q.y - h * big, kind: g.say.kind, g });
      else if (g.star && q && q.cut < 30) bubbles.push({ x: q.x, y: q.y - h * big, kind: 'star', g }); // and the famous even more so
      else if (g.pal && q && q.cut < 30 && vw.z > 0.4) bubbles.push({ x: q.x, y: q.y - h * big, kind: 'pal', g }); // the regulars are easy to find
    };
    const person = g => {
      if (!g || g.hidden || g.x === undefined) return;
      const car = g.buggy && g.pose === 'drive' ? 'buggy' : null,
        q = add(
          g,
          drawPersonItem,
          { look: g.look, o: { bag: !g.buggy && !g.trolley && g.kind !== 'range' && g.kind !== 'family' && g.kind !== 'junior' && g.kind !== 'sim' && g.kind !== 'guest' }, car },
          car ? 17 : 8.5,
          car ? 34 : 38,
        );
      talk(g, q, car ? 54 : 46);
      if (g.trolley && !g.buggy && q) pull(g);
      if (g.ball) ball(g.ball);
    };
    // The trolley follows on the way, and waits behind the golfer's back while they play.
    const pull = g => {
      const swing = g.pose === 'aim' || g.pose === 'swing' || g.pose === 'putt',
        a = (g.face || 0) + (swing ? Math.PI * 1.5 : Math.PI),
        d = swing ? 0.72 : 0.5,
        q = add(
          { x: g.x + Math.cos(a) * d, y: g.y + Math.sin(a) * d, face: swing ? g.face + 0.6 : g.face, look: g.look },
          drawTrolleyItem,
          null,
          6,
          22,
        );
      if (q) q.d -= 0.02;
    };
    const ball = b => {
      const fly = b.h !== undefined && b.h - ground(b.x, b.y) > 0.25,
        q = place({ x: b.x, y: b.y, fly }),
        h = b.h === undefined ? q.h : fly ? b.h : Math.max(b.h, q.h),
        y = q.y - (h - q.h) * HZ,
        r = ballSize();
      if (!inSight(q.x, y, 80) && !inSight(q.x, q.y, 80)) return;
      q.g = b;
      q.draw = drawBallItem;
      if (h - q.h > 0.03 || !q.cut) {
        shade.moveTo(q.x + r * 1.2 + sx * 2, q.y);
        shade.ellipse(q.x + sx * 2, q.y + sy * 2, r * 1.2, r * 0.7, 0, 0, TAU);
        shade.closePath();
      }
      q.cut = 0;
      q.y = y;
      if (h - q.h > 0.3) q.d += 3;
      live.push(q);
      if (b.trail && b.trail.length > 1) trails.push(b);
    };
    for (const g of GT.golfers || []) person(g);
    for (const g of GT.extras || []) person(g);
    for (const b of GT.extraBalls || []) if (b) ball(b);
    for (const k of GT.crew || []) {
      const car = k.kind === 'cart' ? 'cart' : null,
        tool = k.pose !== 'work' ? '' : (k.job && k.job.kind) || (GT.surfAt(W, k.x, k.y) === SURF.SAND ? 'rake' : 'mow');
      const q = add(
        k,
        drawPersonItem,
        {
          look: crewLook(k),
          o: { crew: k.kind, tool: k.kind === 'green' ? tool : '' },
          car,
          ride: k.ride && k.kind === 'green' && (k.pose === 'drive' || k.pose === 'work') ? k.ride : 0,
        },
        car || k.ride ? 17 : 8.5,
        car ? 34 : 38,
      );
      talk(k, q, car ? 54 : 46);
    }
    for (const b of GT.beasts || []) add(b, drawBeastItem, null, b.kind === 'deer' ? 11 : 7, b.kind === 'deer' ? 34 : 14);
    for (const m of W.mess || []) add(m, drawMessItem, null, 0.01, 0.01);
    addRails(W);
    live.sort((a, b) => a.d - b.d);
    return shade;
  }
  const looks = new Map();
  const crewLook = k => {
    const s = k.staff || {},
      key = `${k.kind}${s.id}${env.club.a}${env.club.b}`;
    let l = looks.get(key);
    if (!l) {
      l = art.crewLook(k.kind, s.look);
      looks.set(key, l);
      if (looks.size > 200) looks.clear();
    }
    return l;
  };

  /* ---------- the moving parts of the land: foam, waves, glints, puddles ---------- */
  function drawWater(p, i) {
    const L = p.live,
      c = ctx,
      t = clock;
    c.lineCap = 'round';
    for (let q = 0; q < 3; q++) {
      const a = 0.3 + 0.34 * Math.sin(t * 1.15 - q * 1.7 + i);
      if (a <= 0.02) continue;
      c.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      c.lineWidth = 2 - q * 0.4;
      c.stroke(L.foam[q]);
    }
    if (pal.biome === 'links')
      for (let q = 0; q < 4; q++) {
        const a = Math.sin(t * 0.8 + q * 1.35);
        if (a <= 0.05) continue;
        c.strokeStyle = `rgba(255,255,255,${(a * a * (0.85 - q * 0.13)).toFixed(2)})`;
        c.lineWidth = 3 - q * 0.45;
        c.stroke(L.waves[q]);
      }
    if (GT.detail >= 3 && sky.dark < 0.9)
      for (let q = 0; q < 3; q++) {
        const a = Math.sin(t * 1.5 + q * 2.1) * (1 - sky.cloud * 0.5);
        if (a <= 0.05) continue;
        c.strokeStyle = `rgba(255,255,255,${(a * 0.62).toFixed(2)})`;
        c.lineWidth = 1.5;
        c.stroke(L.glints[q]);
      }
  }
  let pools = [],
    poolsKey = '';
  function drawPuddles(W) {
    if (sky.wet < 0.08 || pal.settled) return;
    if (poolsKey !== thingsKey) {
      poolsKey = thingsKey;
      pools = [];
      for (let i = 0; i < N * N; i++) {
        const x = i % N,
          y = (i / N) | 0,
          k = W.s[i];
        if (
          (k === SURF.PATH && hash(x, y, 31) < 0.3 && !bridge[i]) ||
          ((k === SURF.ROUGH || k === SURF.FAIRWAY || k === SURF.BARE) && !W.o[i] && hash(x, y, 31) < 0.035)
        ) {
          const mx = x + 0.5,
            my = y + 0.5,
            u = turnU(mx, my, vw.r),
            v = turnV(mx, my, vw.r),
            h = GT.heightAt(W, mx, my);
          if (GT.slopeAt && Math.abs(GT.heightAt(W, mx + 0.4, my) - h) + Math.abs(GT.heightAt(W, mx, my + 0.4) - h) > 0.09) continue;
          if (hiddenBy(u, v, h, vw.r) > 2) continue;
          pools.push([(u - v) * HX, (u + v) * HY - h * HZ, 9 + hash(x, y, 32) * 9]);
        }
      }
    }
    const c = ctx,
      a = sky.wet;
    c.beginPath();
    for (const [x, y, r] of pools)
      if (inSight(x, y, 30)) {
        c.moveTo(x + r * a, y);
        c.ellipse(x, y, r * a, r * 0.42 * a, 0, 0, TAU);
        c.moveTo(x + r * 1.2 * a, y + 3);
        c.ellipse(x + r * 0.7 * a, y + 3, r * 0.5 * a, r * 0.24 * a, 0, 0, TAU);
      }
    c.fillStyle = 'rgba(96,142,176,.55)';
    c.fill();
    c.beginPath();
    for (const [x, y, r] of pools)
      if (inSight(x, y, 30)) {
        c.moveTo(x + r * 0.5 * a, y - 1);
        c.ellipse(x - r * 0.15 * a, y - 1, r * 0.6 * a, r * 0.22 * a, 0, 0, TAU);
      }
    c.fillStyle = 'rgba(225,240,250,.6)';
    c.fill();
  }

  // Mown a moment ago: a pale stripe behind everyone who cuts grass.
  const mown = new Map();
  function drawMown(W, dt) {
    for (const k of GT.crew || []) {
      if (k.kind !== 'green') continue;
      const cuts =
          GT.inside(k.x, k.y) &&
          GT.SURFACES[W.s[GT.at(k.x, k.y)]].turf &&
          (k.ride || (k.pose === 'work' && (!k.job || !k.job.kind || k.job.kind === 'mow'))),
        L = mown.get(k) || (cuts ? [] : null);
      if (!L) continue;
      mown.set(k, L);
      const e = L[L.length - 1];
      if (cuts && (!e || e.cut || GT.dist(e.x, e.y, k.x, k.y) > 0.22)) {
        if (e && GT.dist(e.x, e.y, k.x, k.y) > 1.5) e.cut = true;
        L.push({ x: k.x, y: k.y, t: 0, w: k.ride === 2 ? 0.52 : k.ride ? 0.36 : 0.22 });
      }
      if (L.length > 90) L.shift();
    }
    ctx.lineCap = 'butt';
    for (const [k, L] of mown) {
      for (const p of L) p.t += dt * (GT.speed || 0);
      while (L.length && L[0].t > 16) L.shift();
      if (!L.length) {
        mown.delete(k);
        continue;
      }
      for (let i = 1; i < L.length; i++) {
        const a = L[i - 1],
          b = L[i];
        if (a.cut) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          m = Math.hypot(dx, dy) || 1,
          nx = (-dy / m) * b.w,
          ny = (dx / m) * b.w;
        if (!inSight(worldX(a.x, a.y), worldY(a.x, a.y, 2), 90)) continue;
        const P = [onLand(a.x + nx, a.y + ny), onLand(b.x + nx, b.y + ny), onLand(b.x - nx, b.y - ny), onLand(a.x - nx, a.y - ny)];
        poly(ctx, P.flat(), `rgba(236,255,170,${(0.34 * (1 - b.t / 16)).toFixed(3)})`);
      }
    }
  }
  // Greens that have been tined show rows of sandy dots until they heal, and a green with fungus has brown patches.
  let dots = null;
  function drawGreens(W) {
    const heal = GT.healing ? GT.healing(W) : 0,
      sick = W.sick || [];
    if (heal > 0.02) {
      if (!dots || dots.key !== thingsKey) {
        const p = new Path2D();
        for (let i = 0; i < N * N; i++)
          if (W.s[i] === SURF.GREEN) {
            const x = i % N,
              y = (i / N) | 0;
            for (let a = 0; a < 5; a++)
              for (let b = 0; b < 5; b++) {
                const q = onLand(x + (a + 0.5) / 5, y + (b + 0.5) / 5);
                p.moveTo(q[0] + 1.5, q[1]);
                p.ellipse(q[0], q[1], 1.5, 0.9, 0, 0, TAU);
              }
          }
        dots = { key: thingsKey, p };
      }
      ctx.fillStyle = `rgba(196,160,98,${(0.85 * Math.min(1, heal * 1.3)).toFixed(2)})`;
      ctx.fill(dots.p);
    }
    for (const s of sick) {
      const h = W.holes.find(q => q.id === s.hole || q === s.hole);
      if (!h) continue;
      const n = Math.round(4 + clamp(s.v || 0.3, 0, 1) * 14);
      for (let i = 0; i < n; i++) {
        const a = hash(i, h.id, 71) * TAU,
          d = Math.sqrt(hash(i, h.id, 72)) * 2.6,
          x = h.pin.x + Math.cos(a) * d,
          y = h.pin.y + Math.sin(a) * d;
        if (GT.surfAt(W, x, y) !== SURF.GREEN) continue;
        const q = onLand(x, y),
          r = 5 + hash(i, h.id, 73) * 7;
        oval(ctx, q[0], q[1], r, r * 0.5, 'rgba(158,112,48,.3)');
        oval(ctx, q[0], q[1], r * 0.66, r * 0.33, 'rgba(136,92,40,.38)');
      }
    }
  }

  /* ---------- colours over the ground: grass health, views, height, crowds ---------- */
  const trod = new Float32Array(N * N);
  let heat = null,
    trodAt = 0;
  function tread(dt) {
    trodAt += dt * (GT.speed || 0);
    if (trodAt < 0.25) return;
    const k = Math.min(1, trodAt);
    trodAt = 0;
    for (const g of GT.golfers || []) if (GT.inside(g.x, g.y)) trod[GT.at(g.x, g.y)] += k;
    if (frame % 240 === 0) for (let i = 0; i < trod.length; i++) trod[i] *= 0.97;
  }
  const RAMP = ['#d43c3c', '#e8643c', '#f2933e', '#f7c04a', '#e8dc57', '#b8d957', '#7fca55', '#48b557'],
    LAND = ['#3f5bd6', '#3a86e0', '#38b0dc', '#3fc9b0', '#8ed957', '#f4e04d', '#ffb53a', '#fb8038', '#e5503f', '#c23a66', '#fff4ee'],
    CROWD = ['#4a5fd0', '#7a55cc', '#b04fc0', '#df4f9a', '#f5665f', '#ffa24a', '#ffe066'];
  // What each colouring is called, its two ends, and its colours, for the key on the screen.
  GT.HEATS = {
    view: ['How pretty it is', 'Plain', 'Lovely', GT.VIEWS],
    turf: ['Grass health', 'Worn out', 'Perfect', RAMP],
    height: ['Height of the land', 'Low', 'High', LAND],
    busy: ['Where people walk', 'Quiet', 'Busy', CROWD],
  };
  function heatValue(W, i, x, y) {
    if (GT.heat === 'turf') {
      const s = GT.SURFACES[W.s[i]];
      return s && s.turf ? [RAMP, clamp(W.g[i] / 235, 0, 0.999)] : null;
    }
    if (GT.heat === 'height') return [LAND, clamp((GT.heightAt(W, x + 0.5, y + 0.5) - heat.low) / heat.span, 0, 0.999)];
    if (GT.heat === 'view') {
      if (!GT.viewAt || W.s[i] === SURF.WATER || bridge[i]) return null; // water is left to be seen: it is what makes the rest pretty
      const v = GT.viewAt(W, x + 0.5, y + 0.5);
      return [GT.VIEWS, GT.viewPart(v)];
    }
    if (GT.heat === 'busy') {
      let s = 0;
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (GT.inside(x + a, y + b)) s += trod[(y + b) * N + x + a] * (a || b ? 0.5 : 1);
      return s > 0.15 ? [CROWD, clamp(Math.log2(1 + s) / 6, 0, 0.999)] : null;
    }
    return null;
  }
  function drawHeat(W) {
    const key = `${GT.heat}|${vw.r}|${W.rev}|${sceneRev}`;
    if (!heat || heat.key !== key || clock - heat.at > 2) {
      if (!heat || heat.key !== key) {
        heat = { key, row: 0, done: null, at: clock };
        let lo = 99,
          hi = 0;
        for (const h of W.h) {
          if (h < lo) lo = h;
          if (h > hi) hi = h;
        }
        heat.low = lo;
        heat.span = Math.max(2, hi - lo) * 1.02;
      }
      heat.row = heat.row || 0;
      if (!heat.next) heat.next = new Map();
    }
    if (heat.next) {
      const t0 = performance.now(),
        shown = Array.from(W.own, (v, p) => v || ((GT.heat === 'view' || GT.heat === 'height') && GT.plotFree(W, p))); // land for sale is worth a look too
      for (; heat.row < N; heat.row++) {
        if (performance.now() - t0 > 5) break;
        const y = heat.row;
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          if (!shown[GT.plotAt(x, y)]) continue;
          const q = heatValue(W, i, x, y);
          if (!q || q[1] !== q[1]) continue;
          const col = q[0][(q[1] * q[0].length) | 0];
          let p = heat.next.get(col);
          if (!p) heat.next.set(col, (p = new Path2D()));
          tilePath(W, p, x, y, 0);
        }
      }
      if (heat.row >= N) {
        heat.done = heat.next;
        heat.next = null;
        heat.row = 0;
        heat.at = clock;
      }
    }
    for (const [col, p] of heat.done || heat.next || []) {
      ctx.fillStyle = css(col, GT.heat === 'view' ? 0.84 : GT.heat === 'height' ? 0.66 : 0.55);
      ctx.fill(p);
    }
  }
  const cornerXY = (W, x, y, out) => {
      const u = turnU(x, y, vw.r),
        v = turnV(x, y, vw.r);
      out[0] = (u - v) * HX;
      out[1] = (u + v) * HY - W.h[y * VN + x] * HZ;
      return out;
    },
    tp = [0, 0];
  function tilePath(W, p, x, y, lifted) {
    let first = true;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      cornerXY(W, x + a, y + b, tp);
      if (first) p.moveTo(tp[0], tp[1] - lifted);
      else p.lineTo(tp[0], tp[1] - lifted);
      first = false;
    }
    p.closePath();
  }
  const onLand = (x, y, up) => {
    const u = turnU(x, y, vw.r),
      v = turnV(x, y, vw.r);
    return [(u - v) * HX, (u + v) * HY - (ground(clamp(x, 0, N), clamp(y, 0, N)) + (up || 0)) * HZ];
  };

  /* ---------- what the tools show ---------- */
  function pill(x, y, text, o) {
    const c = ctx;
    o = o || {};
    c.font = `800 ${o.size || 13}px Grandstander, "Trebuchet MS", sans-serif`;
    const lead = o.grab ? 26 : 0, // room for the arrows that say it can be dragged
      w = c.measureText(text).width + 16 + lead,
      h = (o.size || 13) + (o.grab ? 17 : 11);
    x = clamp(x, w / 2 + 4, Math.max(w / 2 + 4, vw.w - w / 2 - (o.grab ? 60 : 4))); // clear of the buttons down the side
    art.round(c, x - w / 2, y - h / 2 + 2, w, h, h / 2);
    c.fillStyle = 'rgba(28,32,56,.45)';
    c.fill();
    art.round(c, x - w / 2, y - h / 2, w, h, h / 2);
    c.fillStyle = o.bg || '#fffaf0';
    c.fill();
    c.strokeStyle = 'rgba(38,34,48,.8)';
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = o.fg || '#2a2430';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x + lead / 2, y + 1);
    if (lead) {
      const X = x - w / 2 + 19;
      line(c, [X - 7, y, X + 7, y], 2, '#2a2430');
      line(c, [X, y - 7, X, y + 7], 2, '#2a2430');
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        poly(c, [X + a * 10, y + b * 10, X + a * 6 + b * 3.6, y + b * 6 + a * 3.6, X + a * 6 - b * 3.6, y + b * 6 - a * 3.6], '#2a2430');
    }
    return [x - w / 2, y - h / 2, w, h];
  }
  const plotRing = p => {
    const X = (p % PLOTS) * PLOT,
      Y = ((p / PLOTS) | 0) * PLOT,
      out = [];
    for (let k = 0; k < PLOT; k += 2) out.push(onLand(X + k, Y));
    for (let k = 0; k < PLOT; k += 2) out.push(onLand(X + PLOT, Y + k));
    for (let k = PLOT; k > 0; k -= 2) out.push(onLand(X + k, Y + PLOT));
    for (let k = PLOT; k > 0; k -= 2) out.push(onLand(X, Y + k));
    return out;
  };
  // The outside edge of a field, drawn piece by piece where the next piece is not in it.
  const fieldEdge = (c, L) => {
    c.beginPath();
    for (const p of L) {
      const x = p % PLOTS,
        y = (p / PLOTS) | 0,
        X = x * PLOT,
        Y = y * PLOT,
        side = (ax, ay, bx, by) => {
          for (let k = 0; k <= 4; k++) {
            const q = onLand(ax + ((bx - ax) * k) / 4, ay + ((by - ay) * k) / 4);
            k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]);
          }
        };
      if (y === 0 || !L.includes(p - PLOTS)) side(X, Y, X + PLOT, Y);
      if (y === PLOTS - 1 || !L.includes(p + PLOTS)) side(X, Y + PLOT, X + PLOT, Y + PLOT);
      if (x === 0 || !L.includes(p - 1)) side(X, Y, X, Y + PLOT);
      if (x === PLOTS - 1 || !L.includes(p + 1)) side(X + PLOT, Y, X + PLOT, Y + PLOT);
    }
  };
  // Where the price sign of a field stands: on the piece nearest its middle.
  const fieldMid = L => {
    const at = p => ({ x: ((p % PLOTS) + 0.5) * PLOT, y: (((p / PLOTS) | 0) + 0.5) * PLOT }),
      A = L.map(at),
      m = { x: A.reduce((a, q) => a + q.x, 0) / A.length, y: A.reduce((a, q) => a + q.y, 0) / A.length };
    return GT.field(GT.W, GT.plotAt(m.x, m.y)).includes(L[0]) ? m : A.sort((a, b) => GT.dist(a.x, a.y, m.x, m.y) - GT.dist(b.x, b.y, m.x, m.y))[0];
  };
  const trace = (c, P) => {
    c.beginPath();
    P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
  };
  let sheet = null; // paths for ghost tiles, kept while the list stays the same
  function drawGhost(W) {
    const G = GT.ghost,
      c = ctx;
    if (!G) return;
    const w1 = 1 / vw.z;
    if (G.plots)
      for (const L of GT.fields(W).sort((a, b) => a.includes(G.plot) - b.includes(G.plot))) {
        const free = GT.plotFree(W, L[0]),
          on = L.includes(G.plot);
        c.fillStyle = on ? 'rgba(255,221,96,.42)' : free ? 'rgba(255,255,255,.16)' : 'rgba(24,34,70,.34)';
        for (const p of L) {
          trace(c, plotRing(p));
          c.fill();
        }
        if (free) {
          fieldEdge(c, L);
          c.strokeStyle = on ? '#ffd23f' : 'rgba(255,255,255,.85)';
          c.lineWidth = (on ? 3.5 : 2) * w1;
          c.setLineDash([9 * w1, 6 * w1]);
          c.stroke();
          c.setLineDash([]);
        }
      }
    if (G.tiles && G.tiles.length) {
      if (!sheet || sheet.of !== G.tiles || sheet.r !== vw.r || sheet.rev !== W.rev) {
        const set = new Set(G.tiles.map(t => t.i)),
          by = new Map(),
          edge = new Path2D(),
          bad = new Path2D();
        for (const t of G.tiles) {
          const x = t.i % N,
            y = (t.i / N) | 0,
            k = t.s === undefined || t.s === null || t.s < 0 ? 'none' : KIND[t.s];
          if (!by.has(k)) by.set(k, new Path2D());
          tilePath(W, by.get(k), x, y, 0);
          if (t.bad) tilePath(W, bad, x, y, 0);
          for (const [dx, dy, a, b, e, f] of [
            [-1, 0, 0, 0, 0, 1],
            [1, 0, 1, 0, 1, 1],
            [0, -1, 0, 0, 1, 0],
            [0, 1, 0, 1, 1, 1],
          ])
            if (!GT.inside(x + dx, y + dy) || !set.has((y + dy) * N + x + dx)) {
              cornerXY(W, x + a, y + b, tp);
              edge.moveTo(tp[0], tp[1]);
              cornerXY(W, x + e, y + f, tp);
              edge.lineTo(tp[0], tp[1]);
            }
        }
        sheet = { of: G.tiles, r: vw.r, rev: W.rev, by, edge, bad };
      }
      const cols = [pal.bare, pal.deep, pal.rough, pal.fair[0], pal.tee, pal.green[0], art.rgb('#ff9fc0'), pal.path, pal.sand, pal.water[1]];
      for (const [k, p] of sheet.by) {
        c.fillStyle = k === 'none' ? 'rgba(255,255,255,.34)' : css(cols[k], 0.82);
        c.fill(p);
      }
      c.fillStyle = 'rgba(226,52,52,.5)';
      c.fill(sheet.bad);
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(30,34,60,.5)';
      c.lineWidth = 3.4 * w1;
      c.stroke(sheet.edge);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.7 * w1;
      c.stroke(sheet.edge);
    }
    if (G.line && G.line.length > 1) {
      c.beginPath();
      G.line.forEach((p, i) => {
        const q = onLand(p.x, p.y);
        if (i) c.lineTo(q[0], q[1]);
        else c.moveTo(q[0], q[1]);
      });
      c.lineCap = c.lineJoin = 'round';
      c.setLineDash([0.1, 9 * w1]);
      c.strokeStyle = 'rgba(30,34,60,.6)';
      c.lineWidth = 6 * w1;
      c.stroke();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 3.6 * w1;
      c.stroke();
      c.setLineDash([]);
    }
    if (G.box) ghostBox(W, G.box);
    for (const m of G.marks || []) {
      const q = onLand(m.x, m.y),
        col = m.ok === false ? '#ff5a4f' : '#ffd23f';
      if (m.kind === 'cursor') {
        const R = m.r || 1;
        c.beginPath();
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * TAU,
            e = onLand(clamp(m.x + Math.cos(a) * R, 0, N), clamp(m.y + Math.sin(a) * R, 0, N));
          if (i) c.lineTo(e[0], e[1]);
          else c.moveTo(e[0], e[1]);
        }
        c.fillStyle = m.ok === false ? 'rgba(255,90,79,.18)' : 'rgba(255,255,255,.14)';
        c.fill();
        c.strokeStyle = 'rgba(30,34,60,.5)';
        c.lineWidth = 4.4 * w1;
        c.stroke();
        c.strokeStyle = m.ok === false ? '#ff5a4f' : '#ffffff';
        c.lineWidth = 2.2 * w1;
        c.stroke();
        continue;
      }
      handle(c, q[0], q[1], w1, m.kind, col);
    }
  }
  function handle(c, x, y, s, kind, col) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    oval(c, 0, 1.5, 12, 6.4, 'rgba(24,30,56,.35)');
    if (kind === 'pin') {
      line(c, [0, 0, 0, -34], 4.4, 'rgba(30,34,60,.8)');
      line(c, [0, 0, 0, -34], 2.2, '#ffffff');
      poly(c, [0, -36, 21, -29, 0, -21], 'rgba(30,34,60,.8)');
      poly(c, [1, -33.6, 17, -29, 1, -23.6], col === '#ffd23f' ? '#ff5a4f' : col);
      oval(c, 0, 0, 4, 2.2, '#22372a');
    } else if (kind === 'tee') {
      for (const X of [-8, 8]) {
        oval(c, X, -2, 5.6, 5, 'rgba(30,34,60,.8)');
        oval(c, X, -2.6, 4.2, 3.8, col);
        oval(c, X - 1.2, -3.9, 1.4, 1, 'rgba(255,255,255,.8)');
      }
    } else {
      oval(c, 0, -2, 11, 9.4, 'rgba(30,34,60,.8)');
      oval(c, 0, -2.6, 9.2, 7.8, col);
      oval(c, 0, -3, 5.8, 4.8, '#ffffff');
      poly(c, [-3.6, -3, 0, -6.4, 3.6, -3, 0, 0.4], col);
    }
    c.restore();
  }
  function ghostBox(W, b) {
    const T = GT.BUILDS[b.type];
    if (!T || !art.plan) return;
    const [w, d] = GT.footprint(b),
      q = seat(b, vw.r),
      P = [
        [b.x, b.y],
        [b.x + w, b.y],
        [b.x + w, b.y + d],
        [b.x, b.y + d],
      ].map(p => onLand(clamp(p[0], 0, N), clamp(p[1], 0, N))),
      c = ctx,
      ok = b.ok !== false;
    let top = 0;
    for (const [i, j] of [
      [0, 0],
      [w, 0],
      [w, d],
      [0, d],
    ])
      top = Math.max(top, ground(clamp(b.x + i, 0, N), clamp(b.y + j, 0, N)));
    trace(c, P);
    c.fillStyle = ok ? 'rgba(255,255,255,.4)' : 'rgba(226,52,52,.5)';
    c.fill();
    c.strokeStyle = ok ? '#ffffff' : '#ff5a4f';
    c.lineWidth = 2.4 / vw.z;
    c.stroke();
    const plan = planOf(b),
      box = [-plan.d * 32 - 32, -art.tall(b.type, b.lvl) * 40 - 60, plan.w * 32 + 32, (plan.w + plan.d) * 16 + 20],
      turned = q.e % 2 ? [-plan.w * 32 - 32, box[1], plan.d * 32 + 32, box[3]] : box;
    const e = art.sprite(`G${plan.key}|${q.e}`, turned, Math.min(step, 5), k =>
      art.wholeBuilding(k, b.type, b.lvl || 0, q.e, plan.d === T.d ? undefined : plan.d, 0.3),
    );
    c.globalAlpha = ok ? 0.82 : 0.5;
    put(e, (q.u0 - q.v0) * HX, (q.u0 + q.v0) * HY - top * HZ, 1, 0);
    c.globalAlpha = 1;
    // An arrow from the front door.
    const D = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ][b.rot || 0],
      mx = b.x + w / 2 + D[0] * (w / 2 + 0.55),
      my = b.y + d / 2 + D[1] * (d / 2 + 0.55);
    if (!GT.inside(mx, my)) return;
    const A = onLand(mx + D[0] * 0.42, my + D[1] * 0.42),
      L = onLand(mx - D[1] * 0.34, my + D[0] * 0.34),
      R = onLand(mx + D[1] * 0.34, my - D[0] * 0.34);
    poly(c, [...A, ...L, ...R], '#ffd23f');
    c.strokeStyle = 'rgba(30,34,60,.7)';
    c.lineWidth = 1.4 / vw.z;
    c.stroke();
  }
  function ghostLabels(W) {
    const G = GT.ghost;
    if (!G) return;
    if (G.plots)
      for (const L of GT.fields(W))
        if (GT.plotFree(W, L[0])) {
          const m = fieldMid(L),
            q = GT.toScreen(m.x, m.y);
          if (q.x > -60 && q.x < vw.w + 60 && q.y > -40 && q.y < vw.h + 40) plotSign(q.x, q.y, GT.money(GT.plotPrice(W, L[0]), true), L.includes(G.plot));
        }
    if (G.text) {
      const q = GT.toScreen(G.text.x, G.text.y);
      G.text.box = pill(q.x, clamp(q.y - 36, G.text.grab ? Math.min(128, vw.h * 0.3) : 16, vw.h - 16), G.text.t, G.text.grab ? { grab: true, size: 15, bg: '#ffd23f' } : null);
    }
  }
  function plotSign(x, y, text, on) {
    const c = ctx;
    oval(c, x + 6, y + 1, 20, 6, 'rgba(24,30,56,.3)');
    for (const X of [-16, 16]) {
      line(c, [x + X, y, x + X, y - 30], 5, '#5d432c');
      line(c, [x + X - 0.8, y, x + X - 0.8, y - 30], 2.4, '#b98452');
    }
    art.round(c, x - 32, y - 52, 64, 32, 5);
    c.fillStyle = '#6b4a2c';
    c.fill();
    art.round(c, x - 32, y - 54, 64, 32, 5);
    c.fillStyle = on ? '#ffd23f' : '#fff3d0';
    c.fill();
    c.strokeStyle = '#8c6440';
    c.lineWidth = 2;
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#b3412f';
    c.font = '800 10px Grandstander, "Trebuchet MS", sans-serif';
    c.fillText('FOR SALE', x, y - 45);
    c.fillStyle = '#2a2430';
    c.font = '800 14px Grandstander, "Trebuchet MS", sans-serif';
    c.fillText(text, x, y - 31);
  }

  /* ---------- short effects: splashes, puffs of sand, leaves, confetti ---------- */
  let fx = [];
  const burst = (kind, x, y, o) => {
    if (fx.length > 60) fx.shift();
    fx.push(Object.assign({ kind, x, y, t: 0, seed: (Math.random() * 1000) | 0 }, o));
  };
  const LIFE = { splash: 1.5, puff: 0.75, leaves: 1.1, party: 2.6, ring: 0.9 };
  function drawEffects(dt) {
    const c = ctx;
    fx = fx.filter(f => (f.t += dt) < LIFE[f.kind]);
    for (const f of fx) {
      const [x, y] = onLand(f.x, f.y, f.up),
        q = f.t / LIFE[f.kind],
        R = GT.rng(f.seed);
      if (!inSight(x, y, 80)) continue;
      if (f.kind === 'splash') {
        for (let i = 0; i < 3; i++) {
          const k = q * 1.6 - i * 0.22;
          if (k <= 0 || k >= 1) continue;
          c.strokeStyle = `rgba(255,255,255,${(0.85 * (1 - k)).toFixed(2)})`;
          c.lineWidth = 2;
          c.beginPath();
          c.ellipse(x, y, 5 + k * 26, 2.5 + k * 13, 0, 0, TAU);
          c.stroke();
        }
        if (f.t < 0.7) {
          const k = f.t / 0.7;
          oval(c, x, y - 8 * Math.sin(k * Math.PI), 5 * (1 - k), 12 * Math.sin(k * Math.PI), 'rgba(235,250,255,.85)');
          for (let i = 0; i < 9; i++) {
            const a = R() * TAU,
              s = 8 + R() * 14;
            oval(
              c,
              x + Math.cos(a) * s * k * 1.5,
              y + Math.sin(a) * s * k * 0.6 - Math.sin(k * Math.PI) * (16 + R() * 16),
              2.2 * (1 - k * 0.6),
              2.6 * (1 - k * 0.6),
              '#eafaff',
            );
          }
        }
      } else if (f.kind === 'puff') {
        for (let i = 0; i < 8; i++) {
          const a = R() * TAU,
            s = 5 + R() * 9;
          oval(
            c,
            x + Math.cos(a) * s * q * 1.6 + q * 8 * sky.wx,
            y + Math.sin(a) * s * q * 0.6 - Math.sin(q * 2.4) * (5 + R() * 9),
            (2 + R() * 2.4) * (1 + q * 0.8),
            (1.6 + R() * 2) * (1 + q * 0.7),
            css(f.col || '#f3dfa6', (0.8 * (1 - q)).toFixed(2)),
          );
        }
      } else if (f.kind === 'leaves') {
        for (let i = 0; i < 9; i++) {
          const a = R() * TAU,
            s = 6 + R() * 16;
          oval(
            c,
            x + Math.cos(a) * s * (0.4 + q),
            y - 34 + Math.sin(a) * s * 0.6 + q * q * 34,
            2.4,
            1.3,
            css(f.col || '#6fbf45', (1 - q * q).toFixed(2)),
            q * 9 + i,
          );
        }
      } else if (f.kind === 'party') {
        for (let i = 0; i < 40; i++) {
          const a = R() * TAU,
            s = 14 + R() * 60,
            X = x + Math.cos(a) * s * (1 - (1 - q) ** 3) + Math.sin(f.t * 5 + i) * 3,
            Y = y - 46 * Math.sin((Math.min(1, q * 1.8) * Math.PI) / 2) + Math.sin(a) * s * 0.7 * (1 - (1 - q) ** 3) + q * q * 60;
          c.save();
          c.translate(X, Y);
          c.rotate(f.t * (3 + R() * 6));
          c.fillStyle = css(['#ff5a4f', '#ffd23f', '#3aa7e0', '#5fbf4f', '#ff8fbb'][i % 5], Math.min(1, (1 - q) * 2.5).toFixed(2));
          c.fillRect(-2.4, -1.4, 4.8, 2.8 * Math.abs(Math.cos(f.t * 7 + i)));
          c.restore();
        }
      } else {
        c.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - q)).toFixed(2)})`;
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(x, y, 4 + q * 14, 2 + q * 7, 0, 0, TAU);
        c.stroke();
      }
    }
  }
  function drawTrails() {
    const c = ctx;
    c.lineCap = 'round';
    for (const b of trails) {
      const T = b.trail,
        n = T.length;
      for (let i = 1; i < n; i++) {
        const p = T[i - 1],
          q = T[i],
          a = i / n;
        c.strokeStyle = `rgba(255,255,255,${(a * 0.75).toFixed(2)})`;
        c.lineWidth = (0.8 + a * 2) / Math.max(0.6, vw.z);
        c.beginPath();
        c.moveTo(worldX(p.x, p.y), worldY(p.x, p.y, p.h));
        c.lineTo(worldX(q.x, q.y), worldY(q.x, q.y, q.h));
        c.stroke();
      }
    }
  }

  /* ---------- weather and light over everything ---------- */
  const soft = {};
  const blob = (id, w, h, draw) =>
    soft[id] ||
    (soft[id] = (() => {
      const cv2 = art.canvas(w, h),
        c = cv2.getContext('2d');
      draw(c, w, h);
      return cv2;
    })());
  const fuzzy = (c, x, y, r, col, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(col, a));
    g.addColorStop(0.55, css(col, a * 0.7));
    g.addColorStop(1, css(col, 0));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const CLOUD = [
    [0.3, 0.55, 0.26],
    [0.5, 0.42, 0.32],
    [0.7, 0.55, 0.26],
    [0.42, 0.66, 0.24],
    [0.6, 0.66, 0.24],
    [0.2, 0.62, 0.17],
    [0.82, 0.62, 0.16],
  ];
  const shadowPic = () =>
      blob('shadow', 320, 200, (c, w, h) => {
        c.setTransform(1, 0, 0, 0.7, 0, h * 0.12);
        for (const [x, y, r] of CLOUD) fuzzy(c, x * w, y * h * 1.1, r * w, '#16305a', 0.55);
      }),
    fogPic = () =>
      blob('fog', 320, 160, (c, w, h) => {
        c.setTransform(1, 0, 0, 0.55, 0, h * 0.12);
        for (const [x, y, r] of CLOUD) fuzzy(c, x * w, y * h * 1.3, r * w, '#f3f7fa', 0.5);
      }),
    puffPic = () =>
      blob('puff', 300, 120, c => {
        for (const [dy, a] of [
          [6, 0.35],
          [0, 0.8],
        ]) {
          c.beginPath();
          for (const [x, y, r] of [
            [70, 78, 30],
            [112, 58, 42],
            [160, 50, 46],
            [206, 64, 36],
            [238, 80, 26],
          ]) {
            c.moveTo(x + r, y + dy);
            c.arc(x, y + dy, r, 0, TAU);
          }
          c.rect(70, 78 + dy, 168, 28);
          c.fillStyle = `rgba(255,255,255,${a})`;
          c.fill();
        }
      }),
    glowPic = () =>
      blob('glow', 128, 128, (c, w) => {
        const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        g.addColorStop(0, 'rgba(255,226,150,.85)');
        g.addColorStop(0.35, 'rgba(255,212,120,.4)');
        g.addColorStop(1, 'rgba(255,200,100,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, w);
      });
  function cloudShadows() {
    if (GT.detail < 3 || sky.dark > 0.7 || sky.fog > 0.5) return;
    const W3 = 3400,
      H3 = 1900,
      a = 0.2 * (0.35 + Math.min(1, sky.cloud * 1.3)) * (1 - sky.dark) * (pal.settled === 2 ? 0.45 : 1);
    drift.x += drift.step * sky.wx * (14 + 40 * sky.blow);
    drift.y += drift.step * sky.wy * (14 + 40 * sky.blow);
    ctx.globalAlpha = a;
    for (let i = 0; i < 7; i++) {
      const s = 2 + hash(i, 3, 41) * 2.2,
        w = 320 * s,
        h = 200 * s,
        x0 = hash(i, 1, 41) * W3 + drift.x,
        y0 = ((i + hash(i, 2, 41) * 0.6) / 7) * H3 + drift.y,
        x = ((((x0 - camX + W3 / 2) % W3) + W3) % W3) - W3 / 2 + camX,
        y = ((((y0 - camY + H3 / 2) % H3) + H3) % H3) - H3 / 2 + camY;
      if (inSight(x, y, w)) ctx.drawImage(shadowPic(), x - w / 2, y - h / 2, w, h);
    }
    ctx.globalAlpha = 1;
  }
  const drift = { x: 0, y: 0, step: 0 };
  function overlay() {
    const c = ctx,
      w = vw.w,
      h = vw.h,
      fill = (r, g, b, a) => {
        if (a > 0.008) {
          c.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;
          c.fillRect(0, 0, w, h);
        }
      },
      T = sky.tint,
      hue = i => `rgba(${T[i] | 0},${T[i + 1] | 0},${T[i + 2] | 0},${T[i + 3].toFixed(3)})`;
    // Morning and evening light runs across the picture from the upper left, where the sun always stands.
    if (T[3] > 0.008) {
      const g = c.createLinearGradient(w * 0.1, 0, w * 0.75, h);
      g.addColorStop(0, hue(0));
      g.addColorStop(1, hue(4));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    fill(104, 120, 142, sky.cloud > 0.45 ? ((sky.cloud - 0.45) * 0.22 + sky.rain * 0.15) * (1 - sky.snow * 0.8) : 0);
    fill(226, 236, 248, sky.snow * 0.1);
    if (sky.fog > 0.02) fill(226, 234, 238, sky.fog * 0.26);
  }
  function glows(W) {
    if (sky.dark < 0.05) return;
    const c = ctx;
    for (const q of night) {
      if (q.veil < 0.5) continue; // seen through at the moment, so its lights stay out of the way too
      c.globalAlpha = sky.dark * 0.7;
      if (q.P.draw) put(partPic(q, 'g'), q.x, q.y, 1, 0);
      if (q.P.over) put(partPic(q, 'q'), q.x, q.y, 1, 0);
      if (!q.P.night) continue;
      c.save();
      c.translate(q.x, q.y);
      c.globalAlpha = 1;
      q.P.night(c, q.K, clock + q.b.id * 1.7, env);
      c.restore();
    }
    // Pools of warm light by the doors.
    for (const b of W.builds) {
      if (b.type === 'bench' || b.type === 'sprink' || b.type === 'park' || b.type === 'putt' || UNDER[b.type] === -1) continue;
      const p = GT.door ? GT.door(b) : { x: b.x, y: b.y },
        q = onLand(clamp(p.x, 0, N), clamp(p.y, 0, N)),
        s = b.type === 'club' ? 300 + (b.lvl || 0) * 50 : b.type === 'range' ? 380 : 170;
      if (!inSight(q[0], q[1], s)) continue;
      c.globalAlpha = sky.dark * 0.5;
      c.drawImage(glowPic(), q[0] - s / 2, q[1] - s / 4, s, s / 2);
    }
    c.globalAlpha = 1;
  }
  function weather() {
    const c = ctx,
      w = vw.w,
      h = vw.h,
      t = clock,
      calmly = !moving(),
      slant = sky.wx * (0.12 + sky.blow * 0.45);
    if (sky.fog > 0.05) {
      c.globalAlpha = Math.min(1, sky.fog) * 0.42;
      for (let i = 0; i < 6; i++) {
        const s = 2.6 + hash(i, 7, 43) * 1.8,
          W2 = 320 * s,
          x = ((((hash(i, 8, 43) * (w + W2) + (calmly ? 0 : t * (9 + i * 3) * (sky.wx < 0 ? -1 : 1))) % (w + W2)) + w + W2) % (w + W2)) - W2 / 2;
        c.drawImage(fogPic(), x - W2 / 2, (h * (i + 0.5)) / 6 - 80 * s, W2, 160 * s);
      }
      c.globalAlpha = 1;
    }
    if (sky.rain > 0.03) {
      const n = (Math.min(320, (w * h) / 4200) * (0.35 + sky.rain * 0.65) * (GT.detail < 1 ? 0.5 : 1)) | 0;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const z = 0.6 + hash(i, 1, 44) * 0.7,
          L = 15 * z,
          v = 860 * z,
          y = ((hash(i, 2, 44) * (h + 60) + (calmly ? 0 : t * v)) % (h + 60)) - 30,
          x = ((((hash(i, 3, 44) * (w + 80) + (y + 30) * slant) % (w + 80)) + w + 80) % (w + 80)) - 40;
        c.moveTo(x, y);
        c.lineTo(x + L * slant, y + L);
      }
      c.strokeStyle = 'rgba(226,240,255,.5)';
      c.lineWidth = 1.2;
      c.lineCap = 'butt';
      c.stroke();
      if (GT.detail > 0) {
        c.beginPath();
        const m = n * 0.3;
        for (let i = 0; i < m; i++) {
          const q = t * 2.4 + i * 0.37,
            k = q % 1,
            s = Math.floor(q),
            x = hash(i, s, 45) * w,
            y = hash(i, s, 46) * h,
            r = 1 + k * 5 * clamp(vw.z, 0.6, 1.5);
          if (k > 0.75) continue;
          c.moveTo(x + r, y);
          c.ellipse(x, y, r, r * 0.5, 0, 0, TAU);
        }
        c.strokeStyle = 'rgba(235,246,255,.55)';
        c.lineWidth = 1;
        c.stroke();
      }
    }
    if (sky.snow > 0.03) {
      c.fillStyle = 'rgba(255,255,255,.92)';
      c.beginPath();
      const n = (Math.min(240, (w * h) / 5200) * sky.snow) | 0;
      for (let i = 0; i < n; i++) {
        const z = 0.5 + hash(i, 1, 47) * 0.8,
          y = ((hash(i, 2, 47) * (h + 20) + (calmly ? 0 : t * 62 * z)) % (h + 20)) - 10,
          x = ((((hash(i, 3, 47) * (w + 20) + y * slant * 1.2 + Math.sin(t * 1.3 + i) * 9) % (w + 20)) + w + 20) % (w + 20)) - 10,
          r = 1.1 + z * 1.6;
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, TAU);
      }
      c.fill();
    }
    if (GT.detail >= 2 && !calmly) airborne(c, w, h, t);
    if (sky.flash > 0.02 && !calmly) {
      c.fillStyle = `rgba(240,244,255,${(sky.flash * sky.flash * 0.5).toFixed(3)})`;
      c.fillRect(0, 0, w, h);
    }
  }
  // Leaves in autumn, petals in spring, and curls of wind.
  function airborne(c, w, h, t) {
    const s = pal.season,
      b = pal.biome,
      n = b === 'desert' || pal.settled ? 0 : s === 2 ? 22 : s === 0 ? (b === 'park' ? 18 : 8) : 0,
      cols = s === 2 ? ['#e8842c', '#d9a52f', '#c5532d', '#f0c04a'] : ['#ffb3d1', '#ffd6e6', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const v = 22 + hash(i, 1, 51) * 26,
        y = ((hash(i, 2, 51) * (h + 40) + t * v) % (h + 40)) - 20,
        x = ((((hash(i, 3, 51) * (w + 40) + t * sky.wx * (20 + 90 * sky.blow) + Math.sin(t * 1.4 + i) * 22) % (w + 40)) + w + 40) % (w + 40)) - 20,
        k = Math.cos(t * 3 + i * 2);
      oval(c, x, y, 3.4, 1 + 1.5 * Math.abs(k), cols[i % cols.length], t * 1.3 + i);
    }
    const m = sky.blow < 0.2 ? 0 : (2 + sky.blow * 6) | 0;
    c.lineCap = 'round';
    for (let i = 0; i < m; i++) {
      const q = t * (0.28 + sky.blow * 0.22) + i * 0.41,
        k = q % 1,
        e = Math.floor(q),
        x = hash(i, e, 52) * w,
        y = hash(i, e, 53) * h * 0.92,
        L = 110 + sky.blow * 130,
        D = sky.side,
        a = Math.sin(k * Math.PI) * 0.62;
      c.save();
      c.translate(x + D * k * L * 1.5, y);
      c.scale(D, 1);
      c.rotate(clamp(sky.wy, -0.6, 0.6) * 0.6);
      c.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-L * 0.5, 3);
      c.quadraticCurveTo(-L * 0.2, -5, L * 0.12, 0);
      if (i % 2) {
        c.bezierCurveTo(L * 0.3, 3, L * 0.34, -17, L * 0.2, -15);
        c.quadraticCurveTo(L * 0.13, -13, L * 0.19, -8);
      } else c.quadraticCurveTo(L * 0.3, 3, L * 0.42, -2);
      c.stroke();
      c.restore();
    }
  }

  /* ---------- small signs on top ---------- */
  function drawBubbles() {
    const k = clamp(vw.z * 0.95, 0.78, 1.25),
      st = art.stepFor(k * vw.dpr);
    bubbles.sort((a, b) => a.y - b.y);
    if (vw.z < 0.45 && bubbles.length > 24) bubbles.length = 24;
    for (const b of bubbles) {
      if (covers(b.x - 16, b.y - 34, b.x + 16, b.y + 4)) continue;
      const e = art.bubbleSprite(b.kind, st),
        x = (b.x - camX) * vw.z + vw.w / 2,
        y = (b.y - camY) * vw.z + vw.h / 2,
        bob = moving() ? Math.sin(clock * 3 + b.x) * 1.4 : 0;
      ctx.drawImage(e.img, x + e.x * k, y + e.y * k + bob, e.w * k, e.h * k);
    }
  }
  function drawBadges(W) {
    if (vw.z > 0.57 || vw.z < 0.2) return;
    const c = ctx,
      L = env.club,
      a = clamp((0.57 - vw.z) * 12, 0, 1);
    c.globalAlpha = a;
    W.holes.forEach((h, i) => {
      const q = GT.toScreen(h.pin.x, h.pin.y),
        x = q.x,
        y = q.y - 74 * vw.z * 1.2 - 12;
      if (x < -20 || x > vw.w + 20 || y < -20 || y > vw.h + 20) return;
      const col = h.open && !h.wrong ? L.a : '#9aa6ad';
      oval(c, x, y + 1.6, 11.6, 11.6, 'rgba(24,30,56,.4)');
      oval(c, x, y, 11.6, 11.6, '#ffffff');
      oval(c, x, y, 9.6, 9.6, css(col));
      c.fillStyle = '#ffffff';
      c.strokeStyle = 'rgba(20,24,50,.45)';
      c.lineWidth = 2.4;
      c.lineJoin = 'round';
      c.font = '800 12px Grandstander, "Trebuchet MS", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.strokeText(i + 1, x, y + 1);
      c.fillText(i + 1, x, y + 1);
    });
    c.globalAlpha = 1;
  }
  function backdrop() {
    const B = { park: ['#bfe3ee', '#8fc6dd'], links: ['#bfe6ec', '#6fb8d2'], desert: ['#fbe6c8', '#efbf96'], mountain: ['#c9dcec', '#93b3d2'] }[
        pal.biome
      ] || ['#bfe3ee', '#8fc6dd'],
      g = ctx.createLinearGradient(0, 0, 0, vw.h);
    g.addColorStop(0, B[0]);
    g.addColorStop(1, B[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw.w, vw.h);
    // A few clouds far below, so that the land seems to float.
    if (GT.detail < 1) return;
    ctx.globalAlpha = 0.75;
    const W2 = vw.w + 700;
    for (let i = 0; i < 6; i++) {
      const s = 0.9 + hash(i, 1, 81) * 1.1,
        x = ((((hash(i, 2, 81) * W2 - camX * vw.z * 0.25 + clock * (moving() ? 3 : 0)) % W2) + W2) % W2) - 350,
        y = (((i + hash(i, 3, 81)) / 6) * (vw.h + 240) - camY * vw.z * 0.25) % (vw.h + 240);
      ctx.drawImage(puffPic(), x - 150 * s, ((y + vw.h + 240) % (vw.h + 240)) - 120 - 60 * s, 300 * s, 120 * s);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- the ground as one picture, a little larger than the screen ---------- */
  // While the zoom rests, only what has changed or slid into view is drawn again. tx, ty: where the middle of the world lies in it.
  const bed = { cv: null, c: null, key: '', k: 0, tx: 0, ty: 0, has: new Map() };
  function drawPiece(c, q) {
    const id = vw.r * 1000 + q.id,
      p = pieces.get(id);
    if (!p) return;
    p.used = landClock;
    c.drawImage(p.img, p.ox, p.oy, p.img.width / p.s, p.img.height / p.s);
    const s = shades.get(id);
    if (s && s.img && s.p.ox === p.ox) {
      c.globalAlpha = bed.shade;
      c.drawImage(s.img, p.ox, p.oy, s.img.width / s.res, s.img.height / s.res);
      c.globalAlpha = 1;
    }
  }
  function patch(k, x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(bed.cv.width, Math.ceil(x1));
    y1 = Math.min(bed.cv.height, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return;
    const c = bed.c;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.beginPath();
    c.rect(x0, y0, x1 - x0, y1 - y0);
    c.clip();
    c.clearRect(x0, y0, x1 - x0, y1 - y0);
    c.setTransform(k, 0, 0, k, bed.tx, bed.ty);
    for (const q of seen) {
      const p = pieces.get(vw.r * 1000 + q.id);
      if (p && p.ox * k + bed.tx < x1 && (p.ox + p.w) * k + bed.tx > x0 && p.oy * k + bed.ty < y1 && (p.oy + p.h) * k + bed.ty > y0) drawPiece(c, q);
    }
    c.restore();
  }
  function drawGround(k, tx, ty) {
    const rest = bed.k === k,
      m = Math.round(EDGE * vw.dpr),
      w = cv.width + m * 2,
      h = cv.height + m * 2,
      key = `${vw.r}|${k}|${w}|${h}|${GT.W.id}|${(bed.shade = Math.round(sky.shade * 40) / 40)}`;
    bed.k = k;
    if (!rest) {
      bed.key = '';
      for (const q of seen) drawPiece(ctx, q);
      return;
    }
    if (!bed.cv) {
      bed.cv = art.canvas(w, h);
      bed.c = bed.cv.getContext('2d');
    }
    if (bed.cv.width !== w || bed.cv.height !== h) {
      bed.cv.width = w;
      bed.cv.height = h;
      bed.key = '';
    }
    let all = bed.key !== key;
    const odd = [];
    for (const q of seen) {
      const id = vw.r * 1000 + q.id,
        p = pieces.get(id),
        s = shades.get(id),
        o = bed.has.get(id);
      if (!p) continue;
      if (!o || o.p !== p || o.s !== s) {
        odd.push([p, o && o.p]);
        bed.has.set(id, { p, s });
      }
    }
    if (odd.length > 6) all = true;
    const dx = tx - bed.tx,
      dy = ty - bed.ty;
    if (!all && (dx > 0 || dy > 0 || dx < -2 * m || dy < -2 * m)) {
      const sx = tx + m - bed.tx,
        sy = ty + m - bed.ty;
      if (Math.abs(sx) >= w || Math.abs(sy) >= h) all = true;
      else {
        const c = bed.c;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'copy';
        c.drawImage(bed.cv, sx, sy);
        c.globalCompositeOperation = 'source-over';
        bed.tx += sx;
        bed.ty += sy;
        if (sx) patch(k, sx > 0 ? 0 : w + sx, 0, sx > 0 ? sx : w, h);
        if (sy) patch(k, 0, sy > 0 ? 0 : h + sy, w, sy > 0 ? sy : h);
      }
    }
    if (all) {
      bed.key = key;
      bed.tx = tx + m;
      bed.ty = ty + m;
      if (bed.has.size > 400) bed.has.clear();
      patch(k, 0, 0, w, h);
    } else
      for (const pair of odd)
        for (const p of pair)
          if (p) patch(k, p.ox * k + bed.tx - 1, p.oy * k + bed.ty - 1, (p.ox + p.w) * k + bed.tx + 1, (p.oy + p.h) * k + bed.ty + 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bed.cv, tx - bed.tx, ty - bed.ty);
  }
  // Squares that are not painted yet stand in as plain colours for the moment, so that water is blue from the start.
  function roughOut(W) {
    let tone = null;
    const c = ctx,
      r = vw.r;
    for (const q of seen) {
      if (pieces.get(r * 1000 + q.id)) continue;
      if (!tone) {
        tone = [];
        for (const [k, col] of [[BARE, pal.bare], [DEEP, pal.deep], [ROUGH, pal.rough], [FAIR, pal.fair[0]], [TEE, pal.tee], [GREEN, pal.green[0]], [BED, pal.bed], [PATH, pal.path], [SAND, pal.sand], [WATER, pal.water[1]]]) tone[k] = css(Array.isArray(col[0]) ? col[0] : col);
      }
      const X = (q.id % NC) * CH,
        Y = ((q.id / NC) | 0) * CH;
      for (let y = Y; y < Y + CH; y++)
        for (let x = X; x < X + CH; x++) {
          c.fillStyle = tone[kindAt(W, x, y)] || tone[ROUGH];
          c.beginPath();
          for (const [a, b] of [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]) {
            const u = turnU(a, b, r),
              v = turnV(a, b, r);
            c.lineTo((u - v) * HX, (u + v) * HY - W.h[b * VN + a] * HZ);
          }
          c.closePath();
          c.fill();
        }
    }
  }
  // Is there nothing but land on the screen, however high it is?
  function allLand() {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (const h of [0, 8]) {
          const X = camX + (a * vw.w) / 2 / vw.z,
            Y = camY + (b * vw.h) / 2 / vw.z + h * HZ,
            u = X / 64 + Y / 32,
            v = Y / 32 - X / 64;
          if (u < 0 || v < 0 || u > N || v > N) return false;
        }
    return true;
  }

  /* ---------- the player's land as one picture, for when it is small ---------- */
  const far = { img: null, key: '', r: 0, W: null, at: 0, s: 1, x: -N * HX, y: -(TOP * HZ + 130) };
  const LEAF = { park: ['#79b84a', '#5fa23f', '#d9822f', '#8a8f78'], links: ['#8fa650', '#83994a', '#b89a4c', '#8b8f70'], desert: ['#7a9a56', '#7a9a56', '#8a9450', '#7a9a56'], mountain: ['#4d8f54', '#43824c', '#5b8a4e', '#4c7a58'] };
  // The land that is painted at the moment, a little each frame. The old picture is shown until the new one is done.
  let farJob = null;
  function* makeFar(J) {
    const { W, r, s, first } = J,
      c = J.img.getContext('2d'),
      want = art.stepFor(s),
      L = things;
    c.setTransform(s, 0, 0, s, -far.x * s, -far.y * s);
    // The drawing functions below draw on ctx, so it is lent to them for as long as f runs.
    const lend = f => {
      const was = [ctx, step, night];
      ctx = c;
      step = env.step = want;
      bed.shade = Math.round(sky.shade * 40) / 40;
      try {
        f();
      } finally {
        [ctx, step, night] = was;
        env.step = step;
      }
    };
    for (let d = 0; d <= NC * 2 - 2; d++)
      for (let cu = Math.max(0, d - NC + 1); cu <= Math.min(NC - 1, d); cu++) {
        const id = inView(cu, d - cu, r),
          p = pieces.get(r * 1000 + id);
        // The first time a rough piece will do. It is made well for the next picture.
        if (!p || (!first && (p.stale || p.style !== style))) {
          if (first) J.rough = true;
          while (!(yield* build(W, r, id, want, first)));
        } else if (p.stale || p.style !== style) J.rough = true;
        lend(() => drawPiece(c, { id }));
        yield;
      }
    lend(() => {
      drawSpans(W);
      drawGreens(W);
    });
    for (let k = 0; k < L.length; k += 40) {
      yield;
      lend(() => {
        for (const q of L.slice(k, k + 40)) drawThing(q, false);
      });
    }
  }
  function tendFar(W) {
    if (job && !wide) return; // what is on the screen comes first
    const mine = far.img && far.W === W && far.r === vw.r;
    if (farJob && (farJob.W !== W || farJob.r !== vw.r || farJob.style !== style)) farJob = null;
    if (!farJob) {
      const old = clock - far.at;
      if (wide ? mine && far.style === style && old < (far.rough ? 0.5 : far.key !== thingsKey ? 5 : 30) : mine || landWaits || vw.z > 0.9) return;
      const s = FAR_SCALE();
      farJob = { W, r: vw.r, s, style, key: thingsKey, first: !mine, rough: false, img: art.canvas(N * 2 * HX * s, (N * 2 * HY + 90 - far.y) * s) };
      farJob.it = makeFar(farJob);
    }
    const t0 = performance.now(),
      most = hurry > 0 ? 160 : !wide ? 3 : mine ? 5 : 12;
    do {
      if (farJob.it.next().done) {
        const { img, r, s, key, rough } = farJob;
        Object.assign(far, { img, r, s, key, rough, W, at: clock, style });
        farJob = null;
        return;
      }
    } while (performance.now() - t0 < most);
  }
  // What the country outside needs to know about this frame.
  const outView = () => ({
    camX,
    camY,
    z: vw.z,
    dpr: vw.dpr,
    w: vw.w,
    h: vw.h,
    r: vw.r,
    pal,
    key: palKey,
    clock: moving() ? clock : 0,
    dark: sky.dark,
    hurry: hurry > 1,
    ink: shadeOf,
    leaf: k => (pal.settled === 2 ? '#dfe9ee' : LEAF[pal.biome][k === OBJ.PINE ? 1 : pal.season]),
    tree: (o, v, st) => art.sprite(`t${o}.${v}.0${0}|${palKey}`, art.TREE_BOX[o], st, c => art.tree(c, o, v, { biome: pal.biome, season: pal.season, dull: false, snow: pal.settled > 0, haze: pal.haze })),
    person: (c, look, yaw, pose, t, o) => put(art.personSprite(look, PX_TALL, spin(yaw), pose, t, { bag: true }, step), o[0], o[1], 1, 0),
  });
  // The town, club or land under a finger. 'me' is the player's own land while it is too small to touch anything on it.
  GT.placeUnder = function (sx, sy) {
    if (!wideOpen() || !GT.outland || vw.z > 1.2) return null;
    if (vw.z < 0.3 && GT.fromScreen(sx, sy)) return 'me';
    return GT.outland.at(sx, sy);
  };
  /* ---------- one frame ---------- */
  // Everything in the club's colours is drawn afresh when they change.
  let clubKey = '';
  function newColours() {
    const L = env.club,
      k = `${L.a}${L.b}${L.badge}`;
    if (k === clubKey) return;
    if (clubKey) {
      art.forget();
      looks.clear();
    }
    clubKey = k;
  }
  let lastNow = 0;
  GT.render = function (now, dt) {
    if (!ctx) return;
    const W = GT.W,
      real = lastNow ? Math.min(1, (now - lastNow) / 1000) : 0;
    lastNow = now;
    dt = dt === undefined ? real : dt;
    ctx.setTransform(vw.dpr, 0, 0, vw.dpr, 0, 0);
    if (!W || !GT.S) {
      ctx.fillStyle = '#bfe3ee';
      ctx.fillRect(0, 0, vw.w, vw.h);
      return;
    }
    frame++;
    clock += dt;
    art.tick();
    watchPace(real, hurry > 0);
    moveCamera(dt);
    aimCamera();
    settle(dt);
    palette();
    lookAtSky(dt);
    tread(dt);
    if (GT.heat === null) heat = null;
    const still = !moving();
    drift.step = still ? 0 : dt;
    step = Math.min(art.stepFor(vw.z * vw.dpr), 7);
    env = {
      side: sky.side,
      wx: sky.wx,
      blow: sky.blow,
      still,
      plain: GT.detail < 2,
      wet: sky.rain > 0.1,
      cold: GT.season() === 3 && pal.biome !== 'desert',
      open: GT.S.tod > 7 && GT.S.tod < 20.5,
      day: 1 - sky.dark,
      dark: sky.dark,
      step,
      club: colours(),
      mats: matsInUse(),
    };
    night = [];
    newColours();
    arrange(W);
    const country = wideOpen() && GT.outland;
    wide = !!country && vw.z < 0.3;
    const small = wide && !GT.heat;
    if (small) landClock++;
    else {
      tendLand(W);
      tendShade();
    }
    if (country && !GT.heat) tendFar(W);
    // Plain ground first, or a piece that is not painted yet would let the picture before it show through.
    ctx.setTransform(vw.dpr, 0, 0, vw.dpr, 0, 0);
    ctx.fillStyle = css({ [SURF.BARE]: pal.bare, [SURF.DEEP]: pal.deep }[GT.BIOMES[W.biome].native] || pal.rough);
    ctx.fillRect(0, 0, vw.w, vw.h);
    if (!country && !allLand()) backdrop();
    const k = vw.z * vw.dpr,
      c = ctx,
      tx = Math.round((vw.w * vw.dpr) / 2 - camX * k),
      ty = Math.round((vw.h * vw.dpr) / 2 - camY * k),
      world = () => c.setTransform(k, 0, 0, k, tx, ty),
      page = () => c.setTransform(vw.dpr, 0, 0, vw.dpr, 0, 0);
    world();
    c.imageSmoothingEnabled = true;
    const view = country && outView();
    if (country) GT.outland.draw(c, view, W, allLand());
    if (small) {
      // Far out: the land is one picture, with a dot for everybody on it.
      const q = far.img && far.W === W && far.r === vw.r ? far : farJob;
      if (q) c.drawImage(q.img, far.x, far.y, q.img.width / q.s, q.img.height / q.s);
      live = [];
      bubbles = [];
      if (vw.z > 0.1)
        for (const g of GT.golfers || []) {
          if (g.hidden || g.x === undefined) continue;
          const q = place(g);
          oval(c, q.x, q.y - 13, 8, 13, (g.look && g.look.shirt) || '#ffffff');
          oval(c, q.x, q.y - 31, 6, 6, '#f1c9a5');
        }
      drawGhost(W);
      page();
      overlay();
      weather();
      GT.outland.top(c, view, W, true);
      page();
      drawBadges(W);
      ghostLabels(W);
      for (const f of (GT.hooks && GT.hooks.top) || []) f(c, vw);
      page();
      return;
    }
    roughOut(W);
    drawGround(k, tx, ty);
    world();
    seen.forEach((q, i) => {
      const p = pieces.get(vw.r * 1000 + q.id);
      if (p) p.used = landClock;
      if (p && p.live) drawWater(p, i);
    });
    drawSpans(W);
    drawPuddles(W);
    drawGreens(W);
    drawMown(W, dt);
    if (GT.heat && !(GT.play && GT.play.on)) drawHeat(W);
    const hooks = GT.hooks || {};
    if (hooks.ground && hooks.ground.length) {
      page();
      for (const f of hooks.ground) f(c, vw);
      world();
    }
    drawGhost(W);
    keepClear(dt);
    const shade = gather(W);
    c.fillStyle = `rgba(18,34,78,${Math.min(0.34, sky.shade * 1.05).toFixed(3)})`;
    c.fill(shade);
    if (GT.follow && GT.follow.look) {
      const q = place(GT.follow);
      c.strokeStyle = '#ffd23f';
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(q.x, q.y, 15 * big, 7.5 * big, 0, 0, TAU);
      c.stroke();
    }
    // What stands and what moves, together, from the back to the front.
    const m = 110,
      x0 = camX - vw.w / 2 / vw.z - m,
      x1 = camX + vw.w / 2 / vw.z + m,
      y0 = camY - vw.h / 2 / vw.z - 24,
      y1 = camY + vw.h / 2 / vw.z + m,
      sway = GT.detail >= 2 && !still && vw.z > 0.55 && sky.blow > 0.12;
    let j = 0;
    for (const q of things) {
      if (q.type !== 1 && (q.x < x0 || q.x > x1 || q.y < y0 || q.y > (q.o > OBJ.REEDS ? y1 + 110 : y1))) continue;
      if (q.type === 1 && (q.x < x0 - 700 || q.x > x1 + 700 || q.y < y0 - 760 || q.y > y1 + 260)) continue;
      while (j < live.length && live[j].d < q.d) drawLive(live[j++]);
      const solid = solidity(q);
      if (solid < 1) ctx.globalAlpha = solid;
      drawThing(q, sway);
      if (solid < 1) ctx.globalAlpha = 1;
    }
    while (j < live.length) drawLive(live[j++]);
    drawTrails();
    drawEffects(dt);
    if (vw.z >= 0.3) cloudShadows();
    page();
    overlay();
    if (sky.dark >= 0.05) {
      world();
      glows(W);
      page();
    }
    weather();
    if (country) {
      GT.outland.top(c, view, W, vw.z < 0.3);
      page();
    }
    drawBadges(W);
    drawBubbles();
    ghostLabels(W);
    if (hooks.top) for (const f of hooks.top) f(c, vw);
    page();
  };

  /* ---------- finding what is under a finger ---------- */
  GT.pickAt = function (sx, sy) {
    const W = GT.W;
    if (!W) return null;
    aimCamera();
    const wx = (sx - vw.w / 2) / vw.z + camX,
      wy = (sy - vw.h / 2) / vw.z + camY,
      one = 1 / vw.z,
      B = clamp(0.62 / vw.z, 1, 1.35);
    let best = null,
      score = 1;
    // Distance from the middle of the body, against how big it is, or a finger if that is bigger.
    const near = (g, name, up, r, weigh) => {
      if (!g || g.hidden || g.x === undefined) return;
      const q = place(g);
      if (hiddenBy(q.u, q.v, q.h, vw.r) > up * 1.6) return;
      const R = Math.max(r * B, 19 * one),
        d = (Math.hypot(wx - q.x, (wy - q.y + up * B) * 0.8) / R) * (weigh || 1);
      if (d < score) {
        score = d;
        best = { [name]: g };
      }
    };
    for (const g of GT.golfers || []) near(g, 'golfer', 20, 17);
    for (const g of GT.crew || []) near(g, 'crew', 20, 17, 1.05);
    for (const g of GT.beasts || []) near(g, 'beast', 8, 12, 1.15);
    const flag = (x, y, up, w, h) => {
      const X = worldX(x, y),
        Y = worldY(x, y, ground(x, y));
      if (Math.abs(wx - X) < Math.max(w, 15 * one) && wy < Y + Math.max(8, 10 * one) && wy > Y - Math.max(up, 30 * one)) {
        const d = 0.62 + 0.3 * Math.hypot((wx - X) / w, 0);
        if (d < score) {
          score = d;
          best = { hole: h };
        }
      }
    };
    for (const h of W.holes) {
      flag(h.pin.x, h.pin.y, 60, 13, h);
      const q = (h.line && h.line[Math.min(3, h.line.length - 1)]) || h.pin,
        a = Math.atan2(q.y - h.tee.y, q.x - h.tee.x);
      flag(h.tee.x + Math.sin(a) * 1.05 - Math.cos(a) * 0.35, h.tee.y - Math.cos(a) * 1.05 - Math.sin(a) * 0.35, 30, 14, h);
    }
    if (best || !art.plan) return best;
    let deep = -1,
      m = 7 * one;
    for (const b of W.builds) {
      const q = seat(b, vw.r),
        plan = planOf(b),
        K0 = art.Kit(q.e, plan.w, plan.d);
      for (const P of plan.parts.concat([{ box: [0, 0, plan.w, plan.d], tall: 0 }])) {
        const a = K0.view(P.box[0], P.box[1]),
          c = K0.view(P.box[2], P.box[3]),
          u0 = q.u0 + Math.min(a[0], c[0]),
          u1 = q.u0 + Math.max(a[0], c[0]),
          v0 = q.v0 + Math.min(a[1], c[1]),
          v1 = q.v0 + Math.max(a[1], c[1]),
          x = wx / HX;
        if (x < u0 - v1 - m / HX || x > u1 - v0 + m / HX) continue;
        const front = x > u1 - v1 ? 2 * u1 - x : 2 * v1 + x,
          back = x > u0 - v0 ? 2 * v0 + x : 2 * u0 - x;
        if (wy < front * HY - q.h * HZ + m && wy > back * HY - (q.h + P.tall * 0.82) * HZ - m && u0 + v0 + u1 + v1 > deep) {
          deep = u0 + v0 + u1 + v1;
          best = { build: b };
        }
      }
    }
    return best;
  };

  /* ---------- news from the rest of the game ---------- */
  const fresh = () => {
    forgetLand();
    shades.clear();
    looks.clear();
    trod.fill(0);
    mown.clear();
    fx = [];
    thingsKey = '';
    factsRev = -1;
    hurry = 4;
    frame = 0;
    glide = null;
    heat = null;
    bump();
  };
  // Another piece of land is about to be drawn, or the old one is back (see daily.js). Gives back where people had walked, to be handed in again.
  GT.redraw = paths => {
    const was = trod.slice();
    fresh();
    if (paths) trod.set(paths);
    return was;
  };
  const grown = b => {
    const [w, d] = GT.footprint(b);
    return { x0: b.x, y0: b.y, x1: b.x + w, y1: b.y + d };
  };
  GT.on('new', fresh);
  GT.on('enter', fresh);
  GT.on('land', b => {
    factsRev = -1;
    if (b) spoil(b, true);
    else spoilAll();
    bump();
  });
  GT.on('plot', () => {
    spoilAll();
    bump();
  });
  GT.on('build', e => {
    factsRev = -1;
    const b = e && (e.made || e.gone || e.better);
    if (b) spoil(grown(b), true);
    bump();
  });
  GT.on('holes', () => {
    bump();
    stripesMoved();
  });
  GT.on('turf', b => {
    if (b) tired(b);
  });
  GT.on('settings', () => watchPace(0.001, false));
  // When a hole is made, moved or dropped the mower takes another way over the grass nearby.
  let linesWere = new Map();
  function stripesMoved() {
    const W = GT.W;
    if (!W) return;
    const now = new Map();
    for (const h of W.holes)
      if (h.line && h.line.length) {
        const L = h.line,
          xs = L.map(p => p.x),
          ys = L.map(p => p.y);
        now.set(h.id, {
          x0: Math.min(...xs) - 6,
          y0: Math.min(...ys) - 6,
          x1: Math.max(...xs) + 6,
          y1: Math.max(...ys) + 6,
          key: `${W.id}${xs[0]},${ys[0]},${xs[xs.length >> 1]},${ys[ys.length >> 1]},${xs[xs.length - 1]},${ys[ys.length - 1]}`,
        });
      }
    for (const [id, b] of now) {
      const a = linesWere.get(id);
      if (!a || a.key !== b.key) {
        spoil(b, false);
        if (a) spoil(a, false);
      }
    }
    for (const [id, a] of linesWere) if (!now.has(id)) spoil(a, false);
    linesWere = now;
  }
  // Grass wears all the time: a piece is only drawn again when enough of its squares look different.
  const wearOf = (W, id) => {
    const x0 = (id % NC) * CH,
      y0 = ((id / NC) | 0) * CH,
      a = new Uint8Array(CH * CH);
    for (let j = 0; j < CH; j++)
      for (let i = 0; i < CH; i++) {
        const g = W.g[(y0 + j) * N + x0 + i],
          k = W.s[(y0 + j) * N + x0 + i];
        a[j * CH + i] = GT.SURFACES[k] && GT.SURFACES[k].turf && g <= 205 ? 1 + Math.round(((205 - g) / 205) * 8) : 0;
      }
    return a;
  };
  function tired(b) {
    const W = GT.W,
      x0 = Math.max(0, (b.x0 / CH) | 0),
      y0 = Math.max(0, (b.y0 / CH) | 0),
      x1 = Math.min(NC - 1, (b.x1 / CH) | 0),
      y1 = Math.min(NC - 1, (b.y1 / CH) | 0);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const id = y * NC + x;
        let now = null;
        for (let r = 0; r < 4; r++) {
          const p = pieces.get(r * 1000 + id);
          if (!p || p.stale || !p.wear) continue;
          now = now || wearOf(W, id);
          let n = 0;
          for (let i = 0; i < now.length; i++) if (now[i] !== p.wear[i]) n++;
          if (n > 3 || (n && landClock - p.born > 900)) p.stale = 1;
        }
      }
  }
  GT.on('splash', e => burst('splash', e.x, e.y));
  GT.on('thud', e => {
    const s = e.surf;
    burst('puff', e.x, e.y, {
      col:
        s === SURF.SAND
          ? pal && css(pal.sand)
          : s === SURF.PATH
            ? '#e6d6b2'
            : s === SURF.GREEN || s === SURF.FAIRWAY || s === SURF.TEE
              ? '#d6efb0'
              : pal && css(pal.bare),
    });
  });
  GT.on('ouch', e => burst('leaves', e.x, e.y, { col: pal && pal.season === 2 ? '#e8842c' : '#5fae45', up: 0.4 }));
  GT.on('holed', e => {
    if (e.hole) burst('ring', e.hole.pin.x, e.hole.pin.y);
  });
  GT.on('ace', e => {
    if (e.hole) burst('party', e.hole.pin.x, e.hole.pin.y);
  });
  GT.on('shot', e => {
    if (GT.W && GT.surfAt(GT.W, e.x, e.y) !== SURF.GREEN)
      burst('puff', e.x, e.y, { col: GT.surfAt(GT.W, e.x, e.y) === SURF.SAND ? '#f3dfa6' : '#8fbf55' });
  });
})();
