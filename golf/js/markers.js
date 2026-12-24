/* Three tees on a hole. The one it was laid out with is the middle tee. A front tee for beginners and a back tee for very good players are put
 * down by themselves wherever there is room, and can be moved by hand.
 *
 * hole.tees = { front: spot or null, back: spot or null }, where a spot is { x, y, was: the ground that was there before }.
 * GT.teeFor says where a golfer starts. A golfer may carry tees: 'front', 'mid' or 'back' to overrule their handicap. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    N = GT.N,
    { SURF } = GT,
    clamp = GT.clamp;
  const FITS = [SURF.ROUGH, SURF.DEEP, SURF.FAIRWAY, SURF.BARE, SURF.TEE];
  const FRONT = 22,
    BACK = 3; // handicaps: from here up they start in front, and from here down at the back

  // How far along the line of play the nearest point to p is, and how far off to the side.
  function along(h, p) {
    let best = { run: 0, off: 1e9, k: 0 },
      run = 0;
    const L = h.line;
    for (let k = 0; k < L.length; k++) {
      if (k) run += GT.dist(L[k].x, L[k].y, L[k - 1].x, L[k - 1].y);
      const off = GT.dist(L[k].x, L[k].y, p.x, p.y);
      if (off < best.off) best = { run, off, k };
    }
    return best;
  }
  // Why a tee cannot stand there, or null.
  function whyNot(W, h, p, key) {
    if (!GT.inside(p.x, p.y) || !GT.owned(W, p.x, p.y)) return 'You do not own that land.';
    const i = GT.at(p.x, p.y);
    if (W.b[i]) return 'There is something built there.';
    if (!FITS.includes(W.s[i])) return 'A tee needs grass or bare ground.';
    if (Math.hypot(...GT.slopeAt(W, p.x, p.y)) > 0.4) return 'That is too steep to stand on.';
    if (GT.dist(p.x, p.y, h.tee.x, h.tee.y) < 1.5) return 'That is too close to the middle tee.';
    const own = along(h, p),
      left = h.len - own.run + (key === 'back' ? own.off : 0);
    if (key === 'front' ? own.run < 1.2 || own.off > 6 : left < h.len + 0.9) return key === 'front' ? 'The front tee has to be nearer to the green than the middle one.' : 'The back tee has to be further from the green than the middle one.';
    if (left < 5) return 'That is too close to the green.';
    for (const q of W.holes) {
      if (q === h) continue;
      const spots = [q.tee, q.tees && q.tees.front, q.tees && q.tees.back].filter(Boolean);
      if (GT.dist(q.pin.x, q.pin.y, p.x, p.y) < 4 || spots.some(t => GT.dist(t.x, t.y, p.x, p.y) < 1.9)) return 'That is too close to another hole.';
      if (q.line && along(q, p).off < Math.min(2.2, own.off + 0.1)) return 'That is in the way of another hole.';
    }
    if (!GT.clearWay(W, h.tee.x, h.tee.y, p.x, p.y)) return 'Nobody could walk there from the middle tee.';
    return null;
  }
  const mid = (x, y) => ({ x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 });
  function findFront(W, h) {
    const want = clamp(h.len * 0.17, 2, 5);
    for (let r = want; r > 1.4; r -= 0.5) {
      let run = 0;
      for (let k = 1; k < h.line.length; k++) {
        const a = h.line[k - 1],
          b = h.line[k],
          d = GT.dist(a.x, a.y, b.x, b.y);
        if (run + d >= r) {
          const p = mid(GT.lerp(a.x, b.x, (r - run) / d), GT.lerp(a.y, b.y, (r - run) / d));
          if (!whyNot(W, h, p, 'front')) return p;
          break;
        }
        run += d;
      }
    }
    return null;
  }
  function findBack(W, h) {
    const q = h.line[Math.min(3, h.line.length - 1)],
      a = Math.atan2(h.tee.y - q.y, h.tee.x - q.x),
      want = h.far ? clamp(h.len * 0.24, 4.5, 9) : clamp(h.len * 0.1, 2, 3.6);
    for (let r = want; r > 1.4; r -= 0.5)
      for (const t of [0, 0.3, -0.3, 0.6, -0.6]) {
        const p = mid(h.tee.x + Math.cos(a + t) * r, h.tee.y + Math.sin(a + t) * r);
        if (!whyNot(W, h, p, 'back')) return p;
      }
    return null;
  }
  // Without an edit the land is changed at once, and nothing is paid. Nobody pays for these tees anyway.
  const bare = W => ({ surf: (i, v) => { W.s[i] = v; W.g[i] = 230; }, obj: (i, v) => { W.o[i] = v; } }); // prettier-ignore
  function put(e, W, p) {
    if (!p) return null;
    const i = GT.at(p.x, p.y),
      was = W.s[i];
    if (W.o[i]) e.obj(i, 0);
    if (was !== SURF.TEE) e.surf(i, SURF.TEE);
    return { x: p.x, y: p.y, was: was === SURF.TEE ? SURF.ROUGH : was };
  }
  const take = (e, W, t) => { if (t && GT.surfAt(W, t.x, t.y) === SURF.TEE) e.surf(GT.at(t.x, t.y), t.was); }; // prettier-ignore
  // Put both tees down for a hole that is new, or whose middle tee has moved.
  GT.setTees = function (W, h, e) {
    e = e || bare(W);
    if (h.tees) for (const k of ['front', 'back']) take(e, W, h.tees[k]);
    h.tees = null;
    const t = { front: null, back: null };
    if (!h.wrong) {
      t.front = put(e, W, findFront(W, h));
      t.back = put(e, W, findBack(W, h));
      // No trees between the back tee and the others.
      if (t.back)
        for (let k = 0.5; k < GT.dist(t.back.x, t.back.y, h.tee.x, h.tee.y) + 2; k += 0.5)
          for (const w of [-0.9, 0, 0.9]) {
            const g = GT.teeAim(h, t.back),
              x = t.back.x + Math.cos(g) * k - Math.sin(g) * w,
              y = t.back.y + Math.sin(g) * k + Math.cos(g) * w;
            if (GT.owned(W, x, y) && W.o[GT.at(x, y)]) e.obj(GT.at(x, y), 0);
          }
    }
    h.tees = t;
    return t;
  };
  GT.moveSideTee = function (h, key, x, y) {
    const W = GT.W,
      p = mid(x, y),
      why = whyNot(W, h, p, key);
    if (why) return { ok: false, why };
    const old = h.tees || { front: null, back: null },
      r = GT.edit('Move tee', e => {
        take(e, W, old[key]);
        h.tees = Object.assign({}, old, { [key]: null });
        h.tees[key] = put(e, W, p);
        h.stale = true;
        e.also(() => {
          h.tees = old;
          h.stale = true;
        });
      });
    GT.emit('holes', W);
    return r;
  };

  /* ---------- who starts where ---------- */
  const spot = (W, h, key) => {
    const t = h.tees && h.tees[key];
    return t && W && GT.surfAt(W, t.x, t.y) === SURF.TEE ? t : null;
  };
  GT.teeKey = g => g.tees || (g.hcp === undefined || g.hcp === null ? (GT.hcpOf(g.skill) >= FRONT ? 'front' : GT.hcpOf(g.skill) <= BACK ? 'back' : 'mid') : g.hcp >= FRONT ? 'front' : g.hcp <= BACK ? 'back' : 'mid');
  GT.teeAt = (W, h, key) => (key === 'mid' ? null : spot(W, h, key)) || h.tee;
  GT.teeFor = (W, h, g) => GT.teeAt(W, h, GT.teeKey(g));
  // The way to face on a tee: towards the line of play a little further on.
  GT.teeAim = function (h, t) {
    const L = h.line,
      p = L && L.length > 3 ? L[Math.min(L.length - 1, (t === h.tee ? 0 : along(h, t).k) + 3)] : h.pin;
    return Math.atan2(p.y - t.y, p.x - t.x);
  };
  // How long the hole is from a tee.
  GT.teeLen = function (W, h, key) {
    const t = GT.teeAt(W, h, key);
    if (t === h.tee) return h.len;
    const q = along(h, t);
    return h.len - q.run + (key === 'back' ? q.off : 0);
  };
  // In a big tournament everybody starts at the back. In the club's own ones they share the middle tee, since handicaps make it fair.
  GT.eventTees = key => { const T = GT.EVENTS && GT.EVENTS.find(q => q.key === key); return T && T.star > 2 && !T.own ? 'back' : 'mid'; }; // prettier-ignore

  /* ---------- where the flag goes ---------- */
  GT.FLAGS = ['easy', 'medium', 'hard'];
  // How hard it is to get near a flag at p: close to the edge, with sand or water beside it, or on a slope.
  GT.flagRisk = function (W, p) {
    let edge = 3.5,
      bad = 0;
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) {
        const s = GT.surfAt(W, p.x + x, p.y + y),
          d = Math.hypot(x, y);
        if (s !== SURF.GREEN) edge = Math.min(edge, d);
        if ((s === SURF.SAND || s === SURF.WATER) && d < 3.2) bad += 1 / d;
      }
    return 3.5 - edge + bad * 0.5 + Math.hypot(...GT.slopeAt(W, p.x, p.y)) * 8;
  };
  // Some holes are easy and some hard on any day, and they take turns. At weekends, when the beginners come, none is hard. For a big tournament none is easy.
  GT.flagToday = function (W, h) {
    const e = W.event,
      k = W.holes.indexOf(h) + GT.S.day;
    if (e && e.state !== 'done' && GT.S.day >= e.day && GT.eventTees(e.key) === 'back') return k % 3 ? 2 : 1;
    return W.stars < 2 ? 0 : GT.isWeekend() ? k % 2 : k % 3;
  };
  // L: the places on the green with grass all round.
  GT.pickFlag = function (W, h, L) {
    if (!L.length) return null;
    // Not where a ball could never stop.
    const level = L.filter(p => Math.hypot(...GT.slopeAt(W, p.x, p.y)) < 0.1);
    if (level.length) L = level;
    const m = GT.flagToday(W, h),
      n = L.length,
      R = L.map(p => ({ p, v: GT.flagRisk(W, p) })).sort((a, b) => a.v - b.v),
      some = R.slice(Math.floor((m * n) / 3), Math.max(1, Math.ceil(((m + 1) * n) / 3))),
      fresh = some.filter(q => GT.dist(q.p.x, q.p.y, h.pin.x, h.pin.y) > 1.1);
    return Object.assign({ risk: m }, GT.R.pick(fresh.length ? fresh : some).p);
  };

  // Courses from before there were three tees get them when the player arrives.
  GT.on('enter', W => {
    let n = 0;
    for (const h of W.holes)
      if (!h.tees && h.line) {
        const t = GT.setTees(W, h);
        h.stale = true;
        if (t.front || t.back) n++;
      }
    if (!n) return;
    W.rev++;
    if (!GT.S.demo && GT.S.day > 0) setTimeout(() => GT.S && GT.W === W && GT.tell('Every hole now has a front tee for beginners and a back tee for very good players, wherever there was room.', 'good'), 1500);
  });
  GT.goodTees = function (o, W) {
    if (!o || typeof o !== 'object') return undefined;
    const good = t => (t && typeof t === 'object' && GT.inside(t.x, t.y) ? { ...mid(t.x, t.y), was: FITS.includes(t.was) && t.was !== SURF.TEE ? t.was : SURF.ROUGH } : null);
    return { front: good(o.front), back: good(o.back) };
  };
})();
