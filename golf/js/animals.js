/* The animals: grazing, swimming, hopping about, and running from golf balls. They never take a ball. Now and then a gopher digs
 * up a fairway or a goose spoils a green by the water, and that mess stays (in W.mess, which is saved) until somebody clears it. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF } = GT, N = GT.N, TAU = Math.PI * 2;
  const beasts = GT.beasts = []; let now = 0, lastId = 0;

  // walk and run: squares a second. shy: how near a golfer may come. herd: how many keep together. rest: seconds between moves.
  // wings: flees by flying. water: lives on water. trees: stays near them. bold: how much of the time it is on the move.
  const KINDS = {
    rabbit: { walk: 1.6, run: 6.5, shy: 2.6, herd: [1, 3], rest: [1, 4], roam: 2 },
    hare: { walk: 1.8, run: 9, shy: 3.2, herd: [1, 2], rest: [1.5, 5], roam: 3 },
    deer: { walk: 1, run: 7.5, shy: 4, herd: [2, 4], rest: [2, 6], roam: 3 },
    squirrel: { walk: 2.4, run: 6, shy: 2, herd: [1, 1], rest: [0.6, 2.5], roam: 2.5, trees: true },
    duck: { walk: 0.5, run: 5.5, shy: 1.6, herd: [2, 4], rest: [1, 5], roam: 2.5, water: true, wings: true },
    gull: { walk: 1, run: 6, shy: 2.4, herd: [1, 3], rest: [1, 5], roam: 8, wings: true, soars: true },
    sheep: { walk: 0.6, run: 3.6, shy: 1.5, herd: [3, 5], rest: [2, 7], roam: 2 },
    goat: { walk: 0.9, run: 5, shy: 1.8, herd: [2, 3], rest: [1.5, 5], roam: 3 },
    lizard: { walk: 1.5, run: 7, shy: 1.8, herd: [1, 1], rest: [2, 8], roam: 2 },
    roadrunner: { walk: 4, run: 9.5, shy: 2.4, herd: [1, 1], rest: [0.5, 2], roam: 7 },
    marmot: { walk: 0.9, run: 4.5, shy: 2.6, herd: [1, 3], rest: [2, 6], roam: 1.5 },
    gopher: { walk: 1, run: 4, shy: 1.4, rest: [2, 3], roam: 1 },
    goose: { walk: 0.8, run: 6, shy: 0.8, rest: [1, 3], roam: 1.4, wings: true },
  };
  GT.BEASTS = KINDS;

  /* ---------- where they can be ---------- */
  function fits(W, kind, x, y) {
    if (!GT.inside(x, y) || x < 0.6 || y < 0.6 || x > N - 0.6 || y > N - 0.6) return false; const i = GT.at(x, y), s = W.s[i]; if (W.b[i]) return false;
    if (KINDS[kind].water) return s === SURF.WATER;
    return s !== SURF.WATER && s !== SURF.SAND && (kind === 'goose' || (s !== SURF.GREEN && s !== SURF.PATH));
  }
  function woods(W, x, y) {
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (GT.inside(x + i, y + j)) {
      const o = W.o[GT.at(x + i, y + j)]; if (o && GT.OBJECTS[o].tall > 1) return { x: Math.floor(x + i) + 0.5, y: Math.floor(y + j) + 0.5 };
    }
    return null;
  }
  // A home for a herd: mostly on the player's own land, where it will be seen.
  function findHome(W, kind) {
    const r = GT.R;
    for (let k = 0; k < 90; k++) {
      const x = r.range(2, N - 2), y = r.range(2, N - 2); if (k < 60 && r() < 0.75 && !GT.owned(W, x, y)) continue;
      if (!fits(W, kind, x, y) || GT.dist(x, y, W.gate.x, W.gate.y) < 9) continue; if (KINDS[kind].trees && !woods(W, x, y)) continue; return { x, y };
    }
    return null;
  }
  const pose = (b, p) => { if (b.pose !== p) { b.pose = p; b.t = 0; } };
  function add(kind, x, y, home) {
    const b = { id: 'b' + ++lastId, kind, x, y, face: GT.R() * TAU, t: GT.R() * 2, pose: KINDS[kind].water ? 'swim' : 'idle', up: 0,
      home: home || { x, y }, state: 'rest', until: now + GT.R() * 3, goal: null, speed: 0, look: now + GT.R() * 0.3, calm: 0 };
    beasts.push(b); return b;
  }
  function populate(W) {
    const B = GT.BIOMES[W.biome], want = 14 + Math.round(W.own.reduce((a, v) => a + v, 0) * 0.35); let guard = 0;
    while (beasts.length < want && guard++ < 40) {
      const kind = B.beasts[guard % B.beasts.length], home = findHome(W, kind); if (!home) continue; const herd = GT.R.int(...KINDS[kind].herd);
      for (let k = 0; k < herd; k++) { const p = near(W, kind, home, 1.6) || home; add(kind, p.x, p.y, home); }
    }
  }
  function near(W, kind, p, R) {
    for (let k = 0; k < 8; k++) {
      const a = GT.R() * TAU, d = Math.sqrt(GT.R()) * R, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (fits(W, kind, x, y)) return { x, y };
    }
    return null;
  }

  /* ---------- running away ---------- */
  // Frighten an animal away from a point. Marshals do this to geese.
  GT.scare = function (b, x, y) {
    const W = GT.W, K = KINDS[b.kind]; if (!W || !beasts.includes(b) || b.state === 'flee' || b.state === 'gone') return false;
    const away = Math.atan2(b.y - y, b.x - x), r = GT.R;
    if (b.kind === 'gopher') { b.state = 'gone'; b.until = now + 0.8; pose(b, 'dig'); GT.emit('flee', { beast: b }); return true; }
    if (b.kind === 'goose') { flyOff(b, away); GT.emit('flee', { beast: b }); return true; }
    let best = null, top = -1e9; const far = K.wings ? r.range(8, 15) : r.range(4, 8);
    for (let k = 0; k < 11; k++) {
      const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.32 + r.range(-0.12, 0.12), d = far * (1 - k * 0.03),
        u = GT.clamp(b.x + Math.cos(a) * d, 0.8, N - 0.8), v = GT.clamp(b.y + Math.sin(a) * d, 0.8, N - 0.8);
      if (!fits(W, b.kind, u, v)) continue;
      const s = GT.dist(u, v, x, y) - k * 0.35 - (K.wings || dryLine(W, b, u, v) ? 0 : 6); if (s > top) { top = s; best = { x: u, y: v }; }
    }
    if (K.trees) { const t = woods(W, b.x, b.y); if (t && GT.dist(t.x, t.y, x, y) > 1) best = { x: t.x, y: t.y + 0.05, climb: true }; }
    if (!best) best = near(W, b.kind, b, 5) || b.home; b.goal = best; b.state = 'flee'; b.speed = K.run * r.range(0.9, 1.1); b.until = now + 6;
    pose(b, K.wings ? 'fly' : 'run'); if (!K.water) b.home = { x: best.x, y: best.y }; GT.emit('flee', { beast: b }); return true;
  };
  function dryLine(W, b, u, v) { for (let k = 1; k < 7; k++) if (!fits(W, b.kind, GT.lerp(b.x, u, k / 7), GT.lerp(b.y, v, k / 7))) return false; return true; }
  function flyOff(b, a) { b.goal = { x: b.x + Math.cos(a) * 26, y: b.y + Math.sin(a) * 26 }; b.state = 'gone'; b.speed = 7; b.until = now + 4; pose(b, 'fly'); }
  function bang(x, y, R) {
    for (const b of beasts.slice()) if (b.state !== 'gone' && b.up < 1.5 && Math.abs(b.x - x) < R && Math.abs(b.y - y) < R
      && GT.dist(b.x, b.y, x, y) < R) GT.scare(b, x, y);
  }
  GT.on('thud', e => bang(e.x, e.y, 3.2)); GT.on('splash', e => bang(e.x, e.y, 4));

  /* ---------- an ordinary day ---------- */
  function rest(b) {
    const K = KINDS[b.kind]; b.state = 'rest'; b.goal = null; b.until = now + GT.R.range(...K.rest);
    pose(b, K.water ? 'swim' : GT.R() < 0.55 && b.kind !== 'lizard' ? 'eat' : 'idle');
  }
  function stroll(b, W) {
    const K = KINDS[b.kind], r = GT.R; if (r() < 0.12 && b.home) { const h = near(W, b.kind, b.home, 6); if (h) { b.home.x = h.x; b.home.y = h.y; } }
    if (K.soars && r() < 0.55) {
      const a = r() * TAU, d = r.range(6, 16);
      b.goal = { x: GT.clamp(b.home.x + Math.cos(a) * d, 2, N - 2), y: GT.clamp(b.home.y + Math.sin(a) * d, 2, N - 2), soar: r.int(1, 3) }; b.state = 'go';
      b.speed = 4.2; b.until = now + 9; pose(b, 'fly'); return;
    }
    const p = near(W, b.kind, GT.dist(b.x, b.y, b.home.x, b.home.y) > K.roam * 2 ? b.home : b, K.roam); if (!p) return rest(b); b.goal = p; b.state = 'go';
    b.speed = K.walk * r.range(0.8, 1.2); b.until = now + 5; pose(b, K.water ? 'swim' : 'run');
  }
  const flying = b => b.pose === 'fly';
  function move(b, dt, W) {
    const g = b.goal, dx = g.x - b.x, dy = g.y - b.y, d = Math.hypot(dx, dy), s = b.speed * dt; b.face = turnTo(b.face, Math.atan2(dy, dx), dt * 9);
    if (flying(b)) b.up = GT.lerp(b.up, d < 3 && !g.soar && b.state !== 'gone' ? 0.15 + d * 0.5 : 2.4, Math.min(1, dt * 3.2));
    if (d <= s + 0.02) { b.x = g.x; b.y = g.y; return true; } const x = b.x + dx / d * s, y = b.y + dy / d * s;
    if (!flying(b) && !g.climb && !fits(W, b.kind, x, y) && fits(W, b.kind, b.x, b.y)) return true; b.x = x; b.y = y; return false;
  }
  const turnTo = (a, b, most) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + GT.clamp(d, -most, most); };
  function live(b, dt, W) {
    b.t += dt; if (now >= b.look) { b.look = now + 0.25; eyes(b, W); }
    if (b.state === 'gone') { if (b.goal) move(b, dt, W); if (now >= b.until) { const i = beasts.indexOf(b); if (i >= 0) beasts.splice(i, 1); } return; }
    if (b.state === 'visit') return visit(b, dt, W);
    if (b.state === 'climb') {
      b.up = GT.lerp(b.up, now > b.until - 0.6 ? 0 : 1, Math.min(1, dt * 6)); if (now < b.until) return;
      b.up = 0; const p = near(W, b.kind, b, 1.5); if (!p) return rest(b);        // down the trunk again, and off
      b.goal = p; b.state = 'go'; b.speed = KINDS[b.kind].run; b.until = now + 2; pose(b, 'run'); return;
    }
    if (b.goal) {
      const there = move(b, dt, W); if (!there && now < b.until) return;
      if (there && b.goal.climb) { b.state = 'climb'; b.goal = null; b.until = now + GT.R.range(3, 7); pose(b, 'idle'); return; }
      if (flying(b)) {
        if (b.goal.soar > 1) {
          const a = GT.R() * TAU, k = b.goal.soar - 1;
          b.goal = { x: GT.clamp(b.x + Math.cos(a) * 9, 2, N - 2), y: GT.clamp(b.y + Math.sin(a) * 9, 2, N - 2), soar: k }; b.until = now + 6; return;
        }
        if (!fits(W, b.kind, b.x, b.y) && !b.down) {
          const p = near(W, b.kind, b.home, 5) || near(W, b.kind, b, 9); if (p) { b.goal = p; b.down = true; b.until = now + 9; return; }
        }
      }
      b.down = false; b.calm = now + 2; rest(b);
    }
    if (b.up > 0 && !flying(b)) b.up = Math.max(0, b.up - dt * 3); if (now >= b.until) { if (!fits(W, b.kind, b.x, b.y)) return lost(b, W); stroll(b, W); }
  }
  // The land has changed under an animal: it finds somewhere else to live.
  function lost(b, W) {
    const p = near(W, b.kind, b, 3) || near(W, b.kind, b, 8) || near(W, b.kind, b, 16) || findHome(W, b.kind);
    if (!p) { b.state = 'gone'; b.until = now; return; } b.home = { x: p.x, y: p.y }; b.goal = p; b.state = 'flee'; b.speed = KINDS[b.kind].run;
    b.until = now + 1 + GT.dist(p.x, p.y, b.x, b.y) / b.speed; pose(b, KINDS[b.kind].wings ? 'fly' : 'run');
  }
  // Golfers who come close frighten it, and golfers a little further off enjoy it.
  function eyes(b, W) {
    if (b.state === 'flee' || b.state === 'gone' || b.up > 1.2) return; const shy = KINDS[b.kind].shy; let close = null, cd = shy;
    for (const g of GT.golfers || []) {
      const dx = g.x - b.x, dy = g.y - b.y; if (dx > 6 || dx < -6 || dy > 6 || dy < -6) continue;
      const far = Math.hypot(dx, dy), d = far * (g.pose === 'walk' || g.pose === 'drive' ? 1 : 1.6);        // somebody standing still is less of a fright
      if (d < cd) { cd = d; close = g; } else if (far < 6 && b.kind !== 'gopher' && b.kind !== 'goose' && GT.feel && GT.R() < 0.035) {
        GT.feel(g, 'beast', undefined, { beast: b.kind });
      }
    }
    if (close && now >= b.calm) GT.scare(b, close.x, close.y);
  }

  /* ---------- gophers, geese and the mess they make ---------- */
  const MOST = 20;
  const staffOf = (W, kind) => (W.staff || []).filter(s => s.kind === kind).length;
  const clearOf = (W, x, y, R) => !(W.mess || []).some(m => GT.dist(m.x, m.y, x, y) < R);
  // Greens with water nearby, which is what geese look for.
  function wetGreens(W) {
    return W.holes.filter(h => {
      if (GT.surfAt(W, h.pin.x, h.pin.y) !== SURF.GREEN) return false;
      for (let j = -7; j <= 7; j += 1) for (let i = -7; i <= 7; i += 1) if (GT.surfAt(W, h.pin.x + i, h.pin.y + j) === SURF.WATER
        && GT.inside(h.pin.x + i, h.pin.y + j)) return true;
      return false;
    });
  }
  // How many of each to expect in a day: a few a week, more when nobody is looking after the place.
  GT.pests = function (W) {
    const size = Math.sqrt(Math.max(1, W.holes.length) / 6), green = staffOf(W, 'green'), marshal = staffOf(W, 'marshal'),
      wild = GT.season() === 3 ? 0.4 : 1, digs = W.biome === 'park' || W.biome === 'mountain';
    return { gopher: !W.holes.length || !digs ? 0 : 0.6 * size * wild * (green ? 0.75 : 1) * (marshal ? 0.75 : 1), goose: !wetGreens(W).length
      ? 0 : 0.55 * size * wild * (marshal ? 0.5 : 1) * (green ? 0.85 : 1) };
  };
  function sendGopher(W) {
    const r = GT.R;
    for (let k = 0; k < 30; k++) {
      const h = r.pick(W.holes), L = h.line; if (!L || L.length < 6) continue;
      const p = L[r.int(3, L.length - 3)], x = p.x + r.range(-1.6, 1.6), y = p.y + r.range(-1.6, 1.6);
      if (GT.surfAt(W, x, y) !== SURF.FAIRWAY || !clearOf(W, x, y, 2.5) || GT.at(x, y) < 0 || W.b[GT.at(x, y)]) continue; const b = add('gopher', x, y);
      b.state = 'visit'; b.job = 'hole'; b.until = now + r.range(5, 9); pose(b, 'dig'); return b;
    }
    return null;
  }
  function sendGeese(W) {
    const r = GT.R, L = wetGreens(W); if (!L.length) return null; const h = r.pick(L), n = r.int(1, 3), a = r() * TAU; let first = null;
    for (let k = 0; k < n; k++) {
      let p = null;
      for (let q = 0; q < 12 && !p; q++) {
        const c = r() * TAU, d = r.range(0.6, 2.2), x = h.pin.x + Math.cos(c) * d, y = h.pin.y + Math.sin(c) * d;
        if (GT.surfAt(W, x, y) === SURF.GREEN) p = { x, y };
      }
      if (!p) continue;
      const b = add('goose', GT.clamp(p.x + Math.cos(a) * 17 + k, 1, N - 1), GT.clamp(p.y + Math.sin(a) * 17 + k * 0.7, 1, N - 1), { x: p.x, y: p.y });
      b.state = 'visit'; b.goal = p; b.speed = 6; b.up = 2.4; b.job = k === 0 ? 'poo' : null; b.until = now + 30; pose(b, 'fly'); first = first || b;
    }
    return first;
  }
  GT.sendPest = kind => kind === 'goose' ? sendGeese(GT.W) : sendGopher(GT.W);
  // A gopher digging, or a goose landing, strolling about and leaving something behind.
  function visit(b, dt, W) {
    if (b.kind === 'gopher') {
      if (now < b.until) return; if (b.job) { mess(W, b.job, b.x, b.y); b.job = null; b.until = now + 2.5; pose(b, 'idle'); return; } b.state = 'gone';
      b.until = now + 0.8; pose(b, 'dig'); return;
    }
    if (b.goal) {
      if (!move(b, dt, W) && now < b.until) return; b.goal = null; if (flying(b)) { b.until = now + GT.R.range(9, 16); b.walk = now + 1.5; } b.up = 0;
      pose(b, 'eat'); return;
    }
    if (now >= b.until) { if (b.job && GT.surfAt(W, b.x, b.y) !== SURF.WATER) mess(W, b.job, b.x, b.y); return flyOff(b, GT.R() * TAU); }
    if (now >= b.walk) {
      b.walk = now + GT.R.range(1.5, 3.5); const p = near(W, 'goose', b.home, 1.6);
      if (p) { b.goal = p; b.speed = KINDS.goose.walk; const end = b.until; pose(b, 'run'); b.until = end; }
    }
  }
  function mess(W, kind, x, y) {
    const L = W.mess || (W.mess = []); if (L.length >= MOST || !GT.inside(x, y)) return null; const m = { id: W.nextId++, kind, x, y, day: GT.S.day };
    L.push(m); harm(W, m, kind === 'hole' ? 40 : 28); GT.emit('mess', { m }); return m;
  }
  // The grass round a mess suffers a little, and goes on suffering until it is cleared.
  function harm(W, m, by) {
    const x0 = Math.max(0, Math.floor(m.x - 1)), y0 = Math.max(0, Math.floor(m.y - 1)), x1 = Math.min(N - 1, Math.floor(m.x + 1)),
      y1 = Math.min(N - 1, Math.floor(m.y + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * N + x, d = GT.dist(x + 0.5, y + 0.5, m.x, m.y); if (GT.SURFACES[W.s[i]].turf && d < 1.5) W.g[i] = Math.max(0, W.g[i] - by * (1 - d / 2));
    }
    GT.emit('turf', { x0, y0, x1, y1 });
  }
  GT.on('hour', h => {
    const W = GT.W; if (!W) return; for (const m of W.mess || []) harm(W, m, 5);
    if (h < 7 || h > 19 || (W.mess || []).length >= MOST || (W.event && W.event.state === 'live')) return;
    const p = GT.pests(W); if (GT.R() < p.gopher / 13) sendGopher(W); if (GT.R() < p.goose / 13) sendGeese(W); if (beasts.length < 8) populate(W);
  });
  GT.on('plot', () => { if (GT.W) populate(GT.W); });             // more land, more animals
  // Golfers do notice.
  function tread(W) {
    const L = W.mess; if (!L || !L.length || !GT.feel) return;
    for (const m of L) for (const g of GT.golfers || []) if (Math.abs(g.x - m.x) < 0.8 && Math.abs(g.y - m.y) < 0.8
      && g.pose !== 'drive') GT.feel(g, m.kind === 'poo' ? 'poo' : 'gopher', undefined, { hole: g.group && g.group.h ? g.group.h.name : 'this hole' });
  }

  let slow = 0;
  GT.systems.push({
    name: 'animals', step(dt, W) {
      now = GT.S.played; for (let i = beasts.length - 1; i >= 0; i--) if (beasts[i]) live(beasts[i], dt, W); if (now >= slow) { slow = now + 0.4; tread(W); }
    },
    reset(W) { beasts.length = 0; now = GT.S ? GT.S.played : 0; slow = 0; if (!W.mess) W.mess = []; populate(W); },
  });
})();
