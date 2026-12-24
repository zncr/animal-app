/* The people on the course: visitors, members, professionals, the player's own golfer when out alone, and those who only
 * come for the range or the crazy golf.
 * They arrive at the gate, pay at the clubhouse, play their holes shot by shot, eat, rest, moan, and go home.
 * What they think and feel about it all is in thoughts.js. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF } = GT, N = GT.N, feel = (...a) => GT.feel(...a), feels = GT.feels;
  const people = GT.golfers = [], groups = GT.groups = [];
  let now = 0, lastPerson = 0, lastGroup = 0, routes = 0;          // now: seconds of game time. routes: how many ways may still be looked up this step

  /* ---------- the rest of the game, with something sensible when a part is missing ---------- */
  const STILL = { x: 0, y: 0 };
  const wind = () => GT.wind || STILL, storm = () => !!GT.sky && GT.sky.kind === 'storm', warmth = () => GT.sky && Number.isFinite(GT.sky.temp)
    ? GT.sky.temp : 16;
  const fair = W => { const v = GT.feeFair ? GT.feeFair(W) : 7 + W.stars * 1.5; return v > 0 ? v : 7; };
  const has = (W, type) => W.builds.some(b => b.type === type);
  function demand(W) {
    if (W.event && W.event.state === 'live') return { golf: 0, member: 0, range: 0, family: 0 };
    if (GT.demand) return GT.demand(W);
    return { golf: Math.min(16, 1.2 + GT.openHoles(W).length * 1), member: 0, range: has(W, 'range') ? 1.6 : 0, family: has(W, 'crazy') || has(W, 'play') ? 1.6 : 0 };
  }
  const seconds = tod => (tod - GT.S.tod) * GT.DAY / (GT.SHUT - GT.OPEN) / (GT.pace || 1);        // from now until an hour of today
  const lastTeeTod = () => GT.lastTee ? GT.lastTee() : 19.25, FLOW = 1.4;                             // FLOW: how much faster than life a visitor's ball moves, so that a round fits in a day

  /* ---------- making people ---------- */
  const SHIRTS = ['#ff5a5f', '#ffd23f', '#2ec4b6', '#3d8bfd', '#ff8fab', '#8ac926', '#f77f00', '#9b5de5', '#ffffff', '#00a896',
    '#e63946', '#fcbf49', '#48cae4', '#f15bb5', '#dad7cd'];
  const LEGS = ['#f4f1e8', '#d9c7a3', '#2b3a55', '#6b705c', '#3a3a3c', '#a3b18a', '#b5838d', '#4a6fa5', '#e9c46a', '#7f5539'];
  GT.randomLook = function (r) {
    r = r || GT.R;
    return { skin: r.int(0, 5), hair: r.int(0, 6), style: r.int(0, 5), shirt: r.pick(SHIRTS), legs: r.pick(LEGS),
      hat: r.chance(0.35) ? 0 : r.int(1, 4), hatCol: r.pick(SHIRTS), pattern: r.chance(0.5) ? 0 : r.int(1, 3) };
  };
  GT.newPerson = function (r) {
    r = r || GT.R; const stars = GT.W ? GT.W.stars : 1, skill = GT.clamp(0.29 + stars * 0.03 + r.normal() * 0.19, 0.03, 0.88);
    return { name: GT.personName(r), skill, reach: GT.clamp((GT.reachOf ? GT.reachOf(skill) : 0.71 + skill * 0.26) + r.normal() * 0.04, 0.6, 1.25),
      look: GT.randomLook(r) };
  };
  const handicap = skill => GT.hcpOf ? GT.hcpOf(skill) : null;
  const LANES = [-0.24, 0.24, -0.08, 0.34];
  function person(kind, p, grp, k) {
    const r = GT.R, pro = player(kind), base = Number.isFinite(p.mood) ? (p.mood + 60) / 2 : 55 + r() * 12;
    return {
      id: 'g' + ++lastPerson, name: p.name, kind, skill: p.skill, reach: p.reach || 1, look: p.look || GT.randomLook(r),
      memberId: p.memberId || null, tees: p.tees, pal: p.pal || null, star: p.star || null, sort: p.sort || null, about: p.about || null, kidId: p.kidId || null, stay: p.stay || null, slept: !!p.slept, group: grp, slot: k,
      hole: 0, holeId: null, card: [], strokes: 0, mood: pro ? 65 : base, need: { food: r() * 45, drink: r() * 45, toilet: r() * 40, rest: r() * 25 },
        spent: 0, thoughts: [], felt: {},
      state: 'walk', since: now, next: 'wait', x: 0, y: 0, face: -Math.PI / 2, pose: 'walk', t: 0, say: null, buggy: false, trolley: false, ball: null,
      lane: LANES[k % 4], pace: 0.95 + r() * 0.1, tick: now + r(), goal: null, path: null, leg: 0, ox: 0, oy: 0, bumps: 0, wade: false,
        into: null, mark: null, tries: 0, trod: 0, paved: 0,
      at: null, fly: null, plan: null, until: 0, done: false, warm: false, lost: 0, lesson: null, pupil: null, learnt: false,
      hcp: handicap(p.skill), paid: 0, waited: 0, best: null, worst: null, treats: {}, saw: { n: 0, fun: 0, turf: 0, tees: 0, look: 0, ratio: null },
    };
  }
  const set = (g, state, secs) => { g.state = state; g.since = now; g.until = now + (secs || 0); };
  const pose = (g, p) => { if (g.pose !== p) { g.pose = p; g.t = 0; } };
  const turn = (g, a, dt) => { const d = Math.atan2(Math.sin(a - g.face), Math.cos(a - g.face)); g.face += GT.clamp(d, -12 * dt, 12 * dt); };
  const faceTo = (g, x, y, dt) => { if (Math.abs(x - g.x) + Math.abs(y - g.y) > 0.05) turn(g, Math.atan2(y - g.y, x - g.x), dt); };
  // Professionals, and the player's own golfer playing without them ('you'), are here to play: they do not pay, get hungry, wander off or give up.
  const player = kind => kind === 'pro' || kind === 'you', pro = grp => player(grp.kind);

  /* ---------- the ground underfoot ---------- */
  const dry = (W, x, y) => { if (!GT.inside(x, y)) return false; const i = GT.at(x, y); return W.s[i] !== SURF.WATER && !W.b[i]; };
  // The same, but somebody using a building (sitting on a bench, putting on the practice green) may stand on it.
  const okFor = (W, g, x, y) => dry(W, x, y) || (g.into && GT.inside(x, y) && W.b[GT.at(x, y)] > 0 && W.builds[W.b[GT.at(x, y)] - 1] === g.into);
  const nice = (W, x, y) => { if (!dry(W, x, y)) return false; const i = GT.at(x, y); return !W.o[i] && W.s[i] !== SURF.SAND && W.s[i] !== SURF.FLOWERS; };
  // Straight there without water, walls, trees or bunkers in between? The first and last steps only need to be dry.
  function openWay(W, ax, ay, bx, by) {
    const d = GT.dist(ax, ay, bx, by), n = Math.ceil(d * 2.5);
    for (let k = 1; k <= n; k++) {
      const x = GT.lerp(ax, bx, k / n), y = GT.lerp(ay, by, k / n), s = d * k / n; if (!(s < 0.7 || d - s < 0.7 ? dry(W, x, y) : nice(W, x, y))) return false;
    }
    return true;
  }
  // The nearest spot to a point where a person can stand.
  function free(W, x, y, most) {
    x = GT.clamp(x, 0.4, N - 0.4); y = GT.clamp(y, 0.4, N - 0.4); if (nice(W, x, y)) return { x, y }; let best = null, bd = dry(W, x, y) ? 1.1 : 1e9;
    if (bd < 9) best = { x, y };
    for (let R = 1; R <= (most || 6) && (!best || R === 1); R++) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== R) continue;
      const u = GT.clamp(x, (x | 0) + i + 0.2, (x | 0) + i + 0.8), v = GT.clamp(y, (y | 0) + j + 0.2, (y | 0) + j + 0.8),
        d = GT.dist(u, v, x, y) + (nice(W, u, v) ? 0 : 1);
      if (d < bd && dry(W, u, v)) { bd = d; best = { x: u, y: v }; }
    }
    return best;
  }

  /* ---------- walking ---------- */
  // Ways already found, by the square they lead to, so that a whole group uses one search. Forgotten whenever the land changes.
  const ways = new Map(); let waysRev = -1, waysOf = null;
  // Finding a way takes a moment, so only a couple are looked for in one step, and only one if it is a long one.
  function mayThink(ax, ay, bx, by) { if (routes <= 0) return false; routes -= GT.dist(ax, ay, bx, by) > 24 ? 2 : 1; return true; }
  // A list of points, null when there is no way, or undefined when it is somebody else's turn to think.
  function way(W, ax, ay, bx, by) {
    if (waysRev !== W.rev || waysOf !== W || ways.size > 300) { ways.clear(); waysRev = W.rev; waysOf = W; }
    const key = GT.at(bx, by); let L = ways.get(key); if (!L) ways.set(key, L = []);
    for (const c of L) if (GT.dist(c.x, c.y, ax, ay) < (c.pts ? 3 : 1) && (!c.pts || openWay(W, ax, ay, c.pts[0].x, c.pts[0].y))) return c.pts;
    if (!mayThink(ax, ay, bx, by)) return undefined;
    const R = GT.route(W, ax, ay, bx, by), pts = R && tidy(W, ax, ay, R); L.push({ x: ax, y: ay, pts }); if (L.length > 8) L.shift(); return pts;
  }
  // Straighten a way where it crosses open ground, and leave it alone where it follows a path.
  function tidy(W, ax, ay, pts) {
    const out = [], paved = p => GT.surfAt(W, p.x, p.y) === SURF.PATH; let x = ax, y = ay, i = 0;
    while (i < pts.length) {
      let j = i; if (!paved(pts[i])) while (j + 1 < pts.length && j < i + 9 && !paved(pts[j]) && openWay(W, x, y, pts[j + 1].x, pts[j + 1].y)) j++;
      out.push(pts[j]); x = pts[j].x; y = pts[j].y; i = j + 1;
    }
    return out;
  }
  // Send somebody to a point. next is the state they are in when they get there; into is a building they may step onto.
  function go(g, x, y, next, opt) {
    g.goal = { x, y, paths: !!(opt && opt.paths) }; g.path = null; g.leg = 0; g.bumps = 0; g.tries = 0; g.mark = null; if (opt && opt.into) g.into = opt.into;
    if (next) { set(g, 'walk'); g.next = next; }
  }
  const middle = p => ({ x: (p.x | 0) + 0.5, y: (p.y | 0) + 0.5 });
  function findPath(W, g) {
    const q = g.goal, d = GT.dist(g.x, g.y, q.x, q.y), into = !dry(W, q.x, q.y) && okFor(W, g, q.x, q.y); g.via = false; g.leg = 0; g.ox = g.oy = 0;
    // out of the door first
    if (!g.wade && !into && d > 0.6 && !dry(W, g.x, g.y)) {
      const p = (g.into && entry(W, g.into)) || free(W, g.x, g.y); if (p) { g.path = [p]; g.via = true; return g.path; }
    }
    if (g.wade || d < 0.6 || (!g.bumps && (!q.paths || d < 7) && openWay(W, g.x, g.y, q.x, q.y))) return g.path = [q];
    const e = into ? entry(W, g.into) : null, to = e || q;
    if (g.bumps) {                                      // bumped into something: this time by the book, from the middle of one square to the next
      if (!mayThink(g.x, g.y, to.x, to.y)) return undefined; const R = GT.route(W, g.x, g.y, to.x, to.y); if (!R) return null;
      g.path = [middle(g), ...R.slice(0, -1), middle(R[R.length - 1])]; if (dry(W, to.x, to.y)) g.path.push(to); if (e) g.path.push(q); return g.path;
    }
    const pts = way(W, g.x, g.y, to.x, to.y); if (!pts) return pts;
    if (e) g.path = pts.concat(q); else { g.path = pts.slice(0, -1); g.path.push(dry(W, q.x, q.y) ? q : pts[pts.length - 1]); } lane(W, g); return g.path;
  }
  // People in a group walk side by side, not in each other's shoes: each keeps a little to one side of the way.
  function lane(W, g) {
    g.ox = g.oy = 0; const p = g.path[g.leg]; if (g.leg === g.path.length - 1 || g.bumps) return;
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1, ox = -dy / d * g.lane, oy = dx / d * g.lane;
    if (dry(W, p.x + ox, p.y + oy)) { g.ox = ox; g.oy = oy; }
  }
  function speed(W, g, i) {
    const s = W.s[i]; let v = 4.4 * GT.walkSpeed(s) * g.pace * (g.group.hurry > now ? g.group.haste : 1); if (s === SURF.WATER) v = 1.7;
    else if (g.trolley && !g.buggy) v *= 1.12;
    if (!g.buggy) return v;
    const q = g.goal, d = Math.abs(q.x - g.x) + Math.abs(q.y - g.y); g.drive = d > (g.drive ? 1 : 3) && s !== SURF.GREEN && s !== SURF.TEE && s !== SURF.SAND;
    return g.drive && (s === SURF.PATH || s === SURF.FAIRWAY || s === SURF.ROUGH) ? Math.min(10, v * 1.8) : v;
  }
  // Something is in the way. Look for another way round, and in the end wade.
  function bump(g) { g.path = null; g.mark = null; if (++g.bumps > 5 && !g.wade) { g.wade = true; feel(g, 'wade'); } }
  // One step along the way. 1 when there, 0 when still going, -1 when there is no way.
  function walk(g, dt, W) {
    const q = g.goal; if (!q) return 1;
    if (!g.path) { const r = findPath(W, g); if (r === undefined) { pose(g, 'stand'); return 0; } if (r === null) return -1; }
    const last = g.leg === g.path.length - 1, p = g.path[g.leg], here = GT.at(g.x, g.y), step = speed(W, g, here) * dt, tx = p.x + g.ox,
      ty = p.y + g.oy, dx = tx - g.x, dy = ty - g.y, d = Math.hypot(dx, dy);
    if (d <= Math.max(step, last ? 0.03 : W.o[GT.at(p.x, p.y)] ? 0.5 : 0.22)) {
      if (!last) { g.leg++; lane(W, g); return 0; } g.x = tx; if (g.via) { g.y = ty; g.path = null; return 0; } g.y = ty; g.goal = g.path = null;
      g.drive = false; if (dry(W, g.x, g.y)) g.wade = false; return 1;
    }
    let nx = g.x + dx / d * step, ny = g.y + dy / d * step; const i = GT.at(nx, ny);
    if (!g.wade && !okFor(W, g, nx, ny) && okFor(W, g, g.x, g.y)) { bump(g); return 0; }
    if (W.o[i]) {                                     // round the trunk, not through it
      const cx = (nx | 0) + 0.5, cy = (ny | 0) + 0.5, R = 0.33;
      if (GT.dist(nx, ny, cx, cy) < R && (!last || GT.dist(tx, ty, cx, cy) > R + 0.1)) {
        const a = Math.atan2(g.y - cy, g.x - cx), b = Math.atan2(ty - cy, tx - cx), t = Math.atan2(Math.sin(b - a), Math.cos(b - a)),
          c = a + GT.clamp(t, -step / R, step / R);
        nx = cx + Math.cos(c) * R; ny = cy + Math.sin(c) * R; const m = GT.dist(nx, ny, g.x, g.y);
        if (m > step) { nx = g.x + (nx - g.x) / m * step; ny = g.y + (ny - g.y) / m * step; }
      }
    }
    g.x = GT.clamp(nx, 0.01, N - 0.01); g.y = GT.clamp(ny, 0.01, N - 0.01); g.trod += step; if (W.s[here] === SURF.PATH) g.paved += step;
    turn(g, Math.atan2(dy, dx), dt); pose(g, g.drive ? 'drive' : 'walk');
    if (!g.mark) g.mark = { x: g.x, y: g.y, t: now };
    else if (now - g.mark.t > 1.6) {
      if (GT.dist(g.x, g.y, g.mark.x, g.mark.y) < 0.5) {
        if (GT.dist(g.x, g.y, q.x, q.y) < 0.9 && dry(W, g.x, g.y)) { g.goal = g.path = null; g.drive = false; return 1; } bump(g);
      } else { g.mark.x = g.x; g.mark.y = g.y; g.mark.t = now; }
    }
    return 0;
  }
  // A few steps in a straight line, for stepping up to a ball or out of somebody's way.
  function shuffle(g, x, y, dt, W, v) {
    const dx = x - g.x, dy = y - g.y, d = Math.hypot(dx, dy), s = (v || 4.2) * dt; if (d <= s) { g.x = x; g.y = y; return true; }
    const nx = g.x + dx / d * s, ny = g.y + dy / d * s; if (!okFor(W, g, nx, ny) && okFor(W, g, g.x, g.y)) return true; g.x = nx; g.y = ny;
    turn(g, Math.atan2(dy, dx), dt); pose(g, 'walk'); return false;
  }
  // Water or a wall has appeared where somebody stands. Get out by the shortest way.
  function climbOut(g, dt, W) {
    const p = free(W, g.x, g.y, 14); if (!p) { g.wade = true; return false; } if (GT.surfAt(W, g.x, g.y) === SURF.WATER) feel(g, 'wade');
    g.path = null; g.into = null; const d = GT.dist(g.x, g.y, p.x, p.y), s = Math.min(d, 2.2 * dt);
    if (d > 0) { g.x += (p.x - g.x) / d * s; g.y += (p.y - g.y) / d * s; turn(g, Math.atan2(p.y - g.y, p.x - g.x), dt); } pose(g, 'walk'); return true;
  }
  // Nobody stands in the same place as somebody else.
  const AT_BALL = new Set(['step', 'try', 'aim', 'swing']), still = g => AT_BALL.has(g.state) || g.state === 'sit' || (g.state === 'use' && !!g.into);
  function elbowRoom(W) {
    const n = people.length, R = 0.36;
    for (let i = 0; i < n; i++) { const a = people[i]; for (let j = i + 1; j < n; j++) {
      const b = people[j], dx = b.x - a.x; if (dx > R || dx < -R) continue; const dy = b.y - a.y; if (dy > R || dy < -R) continue; const d = Math.hypot(dx, dy);
      if (d >= R) continue;
      const sa = still(a), sb = still(b); if (sa && sb && d > 0.2) continue;
      const pass = sa !== sb ? 0.9 : 0;                 // somebody walking slides past somebody standing, always on the same side
      const t = d > 0.01 ? Math.atan2(dy, dx) + pass : i * 2.4 + j, ux = Math.cos(t), uy = Math.sin(t), by = Math.min(0.06, (R - d) * 0.5);
      if (!sa || sb) { const x = a.x - ux * by, y = a.y - uy * by; if (okFor(W, a, x, y)) { a.x = x; a.y = y; } }
      if (!sb || sa) { const x = b.x + ux * by, y = b.y + uy * by; if (okFor(W, b, x, y)) { b.x = x; b.y = y; } }
    } }
  }

  /* ---------- groups coming and going ---------- */
  const club = W => W.builds.find(b => b.type === 'club') || null;
  const OUT = [[0, 1], [1, 0], [0, -1], [-1, 0]];                 // which way the front of a building looks, by its turn
  // Somewhere to stand in front of a building, for the i-th person there.
  function doorstep(W, b, i) {
    const p = GT.door(b), [ox, oy] = OUT[b.rot % 4], c = i % 4 - 1.5, r = Math.floor(i / 4) % 4;
    return free(W, p.x + ox * r * 0.55 - oy * c * 0.55, p.y + oy * r * 0.55 + ox * c * 0.55) || p;
  }
  const gateSpot = (W, k) => ({ x: GT.clamp(W.gate.x + 1 + (k - 1.5) * 0.45, 0.5, N - 0.5), y: W.gate.y + 0.7 });
  const holeOf = (W, id) => W.holes.find(h => h.id === id) || null;
  const canPlay = h => !!h && h.open && !h.wrong;

  function newGroup(kind, o) {
    const grp = { id: ++lastGroup, kind, players: [], holes: [], at: 0, state: 'arrive', since: now, waited: 0, buggy: false, nerve: 1, onHole: null,
    onDone: null,
      h: null, hurry: 0, haste: 1.25, pressed: false, wait: 0, stop: null, turn: null, phase: null, over: false, paid: false };
    groups.push(Object.assign(grp, o)); return grp;
  }
  /* Put a group on the course. o: kind, players [{name, skill, reach, look, memberId}], holes [ids] (left out: the starter picks at the desk),
   * start (which of the holes they begin with, counted from 0; they come round to the earlier ones at the end), nerve (above 1 makes shots wilder),
   * onHole(g, hole, n) after each hole of each player, onDone(group) when their golf is over. Professionals and 'you' start from the clubhouse door. */
  GT.spawnGroup = function (o) {
    const W = GT.W, kind = o.kind || 'visitor', L = (o.holes || []).slice(), s = L.length ? (o.start || 0) % L.length : 0;
    if (!(o.players || []).length) return null; now = GT.S.played;
    const grp = newGroup(kind, { holes: L.slice(s).concat(L.slice(0, s)), nerve: o.nerve || 1, onHole: o.onHole || null, onDone: o.onDone || null, row: o.row || null });
    const c = club(W), inside = player(kind) && c; grp.bed = o.bed || null;
    o.players.slice(0, 4).forEach((p, k) => {
      const g = person(kind, p, grp, k), q = inside ? doorstep(W, c, k) : gateSpot(W, k); g.x = q.x; g.y = q.y; if (!inside) g.y += (k % 2) * 0.18; if (o.from) { g.x = o.from.x + (k - 1) * 0.2; g.y = o.from.y; }
      grp.players.push(g); people.push(g);
    });
    if (player(kind)) decide(grp, W); else if (o.stop) goStop(grp, W, (o.stop.use !== 'crazy' && bookLesson(grp, W, o.stop)) || o.stop);
    else grp.players.forEach((g, k) => { const q = c ? doorstep(W, c, k) : free(W, g.x, g.y - 3) || g; go(g, q.x, q.y, 'desk', { paths: true }); });
    for (const g of grp.players) {
      if (kind === 'member' && g.memberId) feel(g, 'homeClub'); else if (kind === 'visitor' && GT.R() < 0.4) feel(g, 'hello'); GT.emit('arrive', { g });
    }
    return grp;
  };
  function drop(g) {
    cancelLesson(g); const i = people.indexOf(g); if (i >= 0) people.splice(i, 1); const L = g.group.players, k = L.indexOf(g); if (k >= 0) L.splice(k, 1);
    if (!L.length) { const j = groups.indexOf(g.group); if (j >= 0) groups.splice(j, 1); }
  }
  function leave(g) {
    const guest = !player(g.kind); if (guest) feels.bye(g); g.group.gone = g.group.gone || []; g.group.gone.push(g); drop(g);
    if (guest) GT.emit('leave', { g });
  }
  function finish(grp) { if (grp.over) return; grp.over = true; if (grp.onDone) grp.onDone(grp); }
  // Off home by the gate. Professionals and the player's own golfer only go as far as the clubhouse bar.
  function goHome(grp, W) {
    finish(grp); grp.state = 'home'; grp.since = now; grp.stop = null; grp.turn = null; grp.h = null; const c = club(W);
    grp.players.forEach((g, k) => {
      cancelLesson(g); g.ball = null; g.fly = null; g.holeId = null; const q = pro(grp) && c ? doorstep(W, c, k) : grp.bed ? { x: grp.bed.x + (k - 1) * 0.2, y: grp.bed.y } : gateSpot(W, k);
      go(g, q.x, q.y, 'gone', { paths: true });
    });
  }
  GT.clearCourse = function (atOnce) {
    if (atOnce) { people.forEach(cancelLesson); people.length = 0; groups.length = 0; } else for (const grp of groups.slice()) if (grp.state !== 'home') {
      if (grp.kind !== 'you') grp.onDone = null; goHome(grp, GT.W); grp.hurry = now + 200; grp.haste = 1.4;
    }
  };

  /* ---------- who comes through the gate ---------- */
  const due = { golf: 0, member: 0, range: 0, family: 0, junior: 0, sim: 0 }; let want = { golf: 0, member: 0, range: 0, family: 0 }, askAt = 0, size = 2, gateFree = 0;
  // more fours at weekends
  const party = () => { const r = GT.R() * (GT.isWeekend && GT.isWeekend() ? 1.14 : 1); return r < 0.1 ? 1 : r < 0.46 ? 2 : r < 0.72 ? 3 : 4; };
  const asMember = m => ({ name: m.name, look: m.look, skill: m.skill, reach: m.reach, memberId: m.id, mood: m.mood });
  const fresh = n => { const L = []; for (let k = 0; k < n; k++) L.push(GT.newPerson()); return L; };
  const guests = (n, W) => GT.sortGroup ? GT.sortGroup(W, fresh(n)) : fresh(n);                          // visitors, some of whom are of a certain kind (clients.js)
  function arrivals(dt, W) {
    if (now >= askAt) {
      askAt = now + 1; want = demand(W) || want; const q = GT.walkIns && GT.walkIns(W);
      if (q) want = Object.assign({}, want, { golf: want.golf * q.golf, member: want.member * q.member });
    }
    const hours = dt * (GT.SHUT - GT.OPEN) / GT.DAY * (GT.pace || 1); for (const k in due) due[k] = Math.min(12, due[k] + Math.max(0, want[k] || 0) * hours);
    if (now < gateFree || people.length >= 170) return;
    const row = GT.nextBooked && GT.nextBooked(W); if (row) { booked(row, W); return; }
    const star = GT.famousDue && GT.famousDue(W); if (star) { gateFree = now + 0.9; GT.spawnGroup({ kind: 'visitor', players: star.players, from: star.from }); return; }
    const pal = GT.regularDue && !(GT.closedOn && GT.closedOn(W, GT.S.day)) && GT.regularDue(W); if (pal) { gateFree = now + 0.9; GT.spawnGroup({ kind: 'visitor', players: pal.players }); return; }
    if (due.golf >= size && seconds(lastTeeTod()) > 24) {
      due.golf -= size; const n = size; size = party();
      if (spare(W) || GT.R() < 0.2) { gateFree = now + 0.9; GT.spawnGroup({ kind: 'visitor', players: guests(n, W) }); } return;
    }
    if (due.member >= 1 && seconds(lastTeeTod()) > 24) {
      const L = [];
      while (due.member >= 1 && L.length < 4) {
        due.member--; const m = GT.nextMember && GT.nextMember(W, undefined, GT.bookedToday && GT.bookedToday(W));
        if (m && !L.some(q => q.memberId === m.id)
          && !people.some(q => q.memberId === m.id)) L.push(asMember(m));
        if (GT.R() < 0.3) break;
      }
      if (L.length) { gateFree = now + 0.9; GT.spawnGroup({ kind: 'member', players: L }); } return;
    }
    for (const kind of ['range', 'family', 'junior', 'sim']) if (due[kind] >= 1 && seconds(20) > 24) {
      const n = Math.min(Math.floor(due[kind]), kind === 'range' ? GT.R.int(1, 2) : kind === 'family' ? GT.R.int(2, 4) : GT.R.int(1, 3)); if (kind === 'family' && n < 2 && GT.R() < 0.98) continue;
      const b = playground(W, kind); due[kind] -= n; if (!b) continue;
      const L = kind === 'junior' ? GT.pupilsDue(W, n) : fresh(n); if (!L.length) continue; if (kind === 'family') L.forEach((p, k) => { if (k > 0 && n > 1 && (k > 1 || GT.R() < 0.6)) { p.skill = 0.05; p.look.kid = true; } });
      gateFree = now + 0.9; GT.spawnGroup({ kind, players: L, stop: { b, use: b.type, long: true, then: 'home' } }); return;
    }
  }
  // The people of one line of the tee sheet (tees.js) come through the gate, in good time for their tee.
  function booked(row, W) {
    let L; const S = row.z && GT.cabinGuests ? GT.cabinGuests(W, row) : null, F = !S && GT.famousRow && GT.famousRow(W, row); if (S) L = S.players; else if (F) L = F; else if (row.m) L = W.members.filter(m => row.m.includes(m.id)).map(asMember); else if (row.q && GT.societyPeople) L = GT.societyPeople(W, row); else { L = guests(row.n, W); L[0].name = row.w; }
    if (!L.length) return; if (row.m) for (const m of W.members) if (row.m.includes(m.id)) m.last = GT.S.day;
    gateFree = now + 0.6; GT.spawnGroup({ kind: row.m ? 'member' : 'visitor', players: L, row, from: S && S.from, bed: S && S.bed });
  }
  // How long before their time a group sets out from the gate: the walk to the desk and to the tee, and a while to look round.
  GT.setOut = function (W, row) {
    const c = club(W), d = c ? GT.door(c) : W.gate, h = holeOf(W, row.k[0]);
    return walkTime(W.gate, d) + (h ? walkTime(d, h.tee) : 5) + 1.4 + row.n * 0.3;
  };
  // Which attraction somebody who is not here for the course goes to.
  const FUN = { range: { range: 5, school: 2 }, family: { crazy: 5, play: 5, putt: 1.2, school: 0.8 }, junior: { academy: 1 }, sim: { sims: 1 } };
  function playground(W, kind) {
    const L = W.builds.filter(b => FUN[kind][b.type]); if (!L.length) return null; let s = L.reduce((a, b) => a + FUN[kind][b.type], 0) * GT.R();
    for (const b of L) if ((s -= FUN[kind][b.type]) <= 0) return b; return L[0];
  }

  /* ---------- the starter ---------- */
  // How good a group is on the whole, and how long somebody of that level takes over a shot: beginners dither and good players do not.
  const level = grp => grp.players.reduce((a, g) => a + g.skill, 0) / grp.players.length, tempo = skill => GT.clamp(1.24 - skill * 0.4, 0.9, 1.2);
  // About how many seconds a group needs for a hole, and for the walk to it. The starter learns which holes are slow by watching.
  const slowness = new Map();
  const strokes = (h, level) => !h.rate ? h.par + 0.8 : level === undefined ? Math.min(h.par + 4, (h.rate.avg[0] + h.rate.avg[1]) / 2)
    : Math.min(h.par + 4, GT.expects(h, level));
  const holeTime = (h, n, buggy, level) => (slowness.get(h.id) || 1)
    * (3.5 + h.len * (buggy ? 0.19 : 0.27) + n * (0.9 + 0.62 * strokes(h, level) * (level === undefined ? 1 : 0.7 + 0.3 * tempo(level))));
  const walkTime = (a, b, buggy) => GT.dist(a.x, a.y, b.x, b.y) * (buggy ? 0.17 : 0.26);
  const gapFor = h => holeTime(h, 2.7) * (h.par === 3 ? 0.9 : 0.66);                                     // seconds between one group teeing off and the next
  function learn(grp, h, secs) {
    const now1 = slowness.get(h.id) || 1, real = secs / (holeTime(h, grp.players.length, grp.buggy, level(grp)) / now1);
    slowness.set(h.id, GT.clamp(GT.lerp(now1, real, 0.12), 0.7, 2.5));
  }
  // When each hole will next be wanted, by the groups already out there: hole id to a sorted list of seconds from now.
  function timetable(W, skip) {
    const out = new Map(); for (const h of W.holes) out.set(h.id, []);
    for (const q of groups) {
      if (q !== skip && q.row && !q.holes.length && q.state !== 'home') onSheet(W, out, q.row, Math.max(0, seconds(GT.teeTod(q.row.t))));
      if (q === skip || q.state === 'home' || !q.holes.length || (q.stop && q.stop.long)) continue; let t = 0, from = null;
      for (let k = q.at; k < q.holes.length; k++) {
        const h = holeOf(W, q.holes[k]); if (!h) continue; if (from) t += walkTime(from.pin, h.tee, q.buggy);
        else t = q.state === 'play' ? q.teed - now : q.state === 'queue' ? 0 : walkTime(q.players[0], h.tee, q.buggy) + (q.state === 'stop' ? 4 : 0);
        if (!k && q.due) t = Math.max(t, q.due - now); out.get(h.id).push(t); t += holeTime(h, q.players.length, q.buggy, level(q)); from = h;
      }
    }
    // The booked times that are still to come are kept free for the people who have them.
    if (GT.toCome) for (const row of GT.toCome(W)) if (!skip || skip.row !== row) onSheet(W, out, row, seconds(GT.teeTod(row.t)));
    for (const L of out.values()) L.sort((a, b) => a - b); return out;
  }
  // Writes down when a booking that tees off after t seconds will reach each of its holes.
  function onSheet(W, T, row, t) {
    let from = null;
    for (const id of row.k) {
      const h = holeOf(W, id); if (!h) continue; if (from) t += walkTime(from.pin, h.tee) * 1.15; T.get(h.id).push(t); t += holeTime(h, row.n) * 1.05; from = h;
    }
  }
  /* For the tee sheet: the timetable of a whole day from its bookings, in seconds after opening, and the best round for n people who would like to
   * tee off after t seconds of that day. Gives {holes, wait: average seconds they and the others would lose} or null. */
  GT.sheetTimes = function (W, rows) {
    const T = new Map(); for (const h of W.holes) T.set(h.id, []); for (const row of rows) onSheet(W, T, row, (GT.teeTod(row.t) - GT.OPEN) * GT.DAY / (GT.SHUT - GT.OPEN));
    for (const L of T.values()) L.sort((a, b) => a - b); return T;
  };
  GT.sheetRun = function (W, T, n, t, only) {
    const c = club(W), at = c ? GT.door(c) : W.gate, day = GT.DAY / (GT.SHUT - GT.OPEN);
    return pickRun(W, { players: Array(n).fill(0) }, at, 9, { T, from: t, only, skill: 0.24 + W.stars * 0.03, left: GT.DAY - 10, lastTee: (lastTeeTod() - GT.OPEN) * day });
  };
  // How many holes a group would like to play on a course with this many, longest first: that, and what they would settle for.
  GT.holesWanted = n => { const r = GT.R(), L = lengthsFor(n, r); if (n < 3 && !L.includes(n)) L.unshift(n); return L; };
  // Seconds of waiting if one more group reaches a hole after t seconds: its own, and what it costs the next group.
  function clash(T, h, t) {
    const gap = gapFor(h); let free = -99, more = 0;
    for (const u of T.get(h.id) || []) { if (u <= t) free = Math.max(free, u) + gap; else { more = Math.max(0, gap - (u - t)); break; } }
    return Math.max(0, free - t) + more;
  }
  const lengthsFor = (n, r) => [9, 6, 3, 2, 1].filter(k => k <= n && !(k === 9 && r > 0.25) && !(k === 6 && r > 0.55));
  // Choose where a group starts and how many holes it plays, so that nobody has to queue. Gives {holes, wait: average seconds} or null if there is no time.
  // o: {T: a timetable to use, from: not before this many seconds, only: this many holes, first: the hole they were promised, left, lastTee}
  function pickRun(W, grp, at, most, o) {
    o = o || {}; const L = GT.openHoles(W), n = grp.players.length, skill = grp.players[0].id ? level(grp) : o.skill, T = o.T || timetable(W, grp),
      left = o.left || seconds(GT.SHUT) - 8, lastTee = o.lastTee || seconds(lastTeeTod());
    let best = null;
    if (!L.length) return null;
    const lengths = lengthsFor(L.length, GT.R()).filter(k => k <= (most || 9));
    if (L.length < 3 && !lengths.includes(L.length)) lengths.unshift(L.length); if (o.only) lengths.splice(0, 99, Math.min(o.only, L.length));
    for (const many of lengths) {
      for (let s = 0; s < L.length; s++) {
        let t = Math.max(walkTime(at, L[s].tee) + 3, o.from || 0), bad = 0, from = null, ok = true;
        for (let k = 0; k < many; k++) {
          const h = L[(s + k) % L.length]; if (from) t += walkTime(from.pin, h.tee) * 1.15; if (t > lastTee) { ok = false; break; } const w = clash(T, h, t);
          bad += w; t += w * 0.7 + holeTime(h, n, false, skill) * 1.05; from = h;
        }
        if (!ok || t + walkTime(from.pin, W.gate) > left) continue;
        const wait = bad / many, score = wait * 1.4 + (o.first ? (L[s].id === o.first ? 0 : 6) : s ? 1.5 : 0) + walkTime(at, L[s].tee) * 0.35 + walkTime(from.pin, at) * 0.2;
        if (!best || (best.many === many ? score < best.score : wait < best.wait - (best.many <= 3 ? 7 : 3))) best = { score, many, wait,
          holes: Array.from({ length: many }, (_, k) => L[(s + k) % L.length].id) };
      }
      if (best && best.wait < (many > 3 ? 8 : 12)) break;         // too busy for that many holes in a row? Then perhaps for fewer
    }
    return best;
  }
  // Is there room for another group at all? Asked at the gate, so that few people come only to be turned away.
  let roomAt = 0, room = true;
  function spare(W) {
    if (now < roomAt) return room; roomAt = now + 1.5; const c = club(W); let coming = 0; for (const q of groups) if (q.state === 'arrive') coming++;
    if (coming > 3) return room = false;
    const run = pickRun(W, { players: [0, 0, 0] }, c ? GT.door(c) : W.gate, 3); return room = !run || run.wait < (GT.gapOf ? GT.gapOf(W).spare : 12);
  }

  function desk(grp, W) {
    const open = GT.openHoles(W), all = f => { for (const g of grp.players) f(g); }; if (!open.length) { all(g => feel(g, 'noHoles')); return goHome(grp, W); }
    // Those who booked pay the price they were told, and have a time to keep.
    const row = grp.row, tod = row ? GT.teeTod(row.t) : undefined, tee = row ? now + seconds(tod) : 0;
    const visitor = grp.kind === 'visitor', fee = row ? row.f : GT.feeNow ? GT.feeNow(W) : W.fee, ratio = fee / (fair(W) * (GT.feeWhen ? GT.feeWhen(tod) : 1));
    if (visitor && !row && ratio > 1.3 && GT.R() < (ratio - 1.3) * 0.9) { all(g => { g.saw.ratio = ratio; feel(g, 'tooDear'); }); return goHome(grp, W); }
    const g0 = grp.players[0], plan = row && !grp.holes.length ? pickRun(W, grp, g0, 9, { from: tee - now, only: row.k.length, first: row.k[0], left: seconds(GT.SHUT) - 3 }) : null,
      run = grp.holes.length ? { holes: grp.holes, wait: 0 } : plan && plan.wait < 25 ? plan : pickRun(W, grp, g0, 9, { from: tee - now });
    if (!run) { all(g => feel(g, 'tooLate')); return goHome(grp, W); } if (run.wait > (row ? 25 : 17)) { all(g => feel(g, 'full')); return goHome(grp, W); }
    grp.holes = run.holes; grp.at = 0; grp.due = tee; if (row) row.k = run.holes.slice();
    if (visitor && row && row.q) all(g => { g.saw.ratio = ratio; }); else if (visitor) all(g => { g.paid = fee * run.holes.length; g.saw.ratio = ratio; pay(g, g.paid, 'fees'); feels.price(g, ratio); }); grp.paid = true;
    if (!extras(grp, W)) decide(grp, W);
  }
  function pay(g, sum, cat, b) {
    if (!(sum > 0)) return; GT.earn(sum, cat); g.spent += sum; if (b) { b.cash = (b.cash || 0) + sum; b.day = (b.day || 0) + sum; }
  }

  // Before the first tee: a buggy, a lesson, a warm-up or the shop, if they are there and not far away.
  function extras(grp, W) {
    if (grp.warmed || pro(grp)) return false;
    const p = grp.players[0], h0 = { tee: grp.players[0] }, r = GT.R, close = t => {
      let best = null, bd = 34;
      for (const b of W.builds) if (b.type === t) { const q = GT.door(b), d = GT.dist(q.x, q.y, p.x, p.y); if (d < bd) { bd = d; best = b; } } return best;
    };
    const time = seconds(GT.SHUT) - 8 - grp.holes.length * 24 > 14; let b;
    if (!grp.asked) {
      const buggy = close('buggy'); grp.asked = true;
      if (buggy && r() < 0.24 + grp.holes.length * 0.035) return goStop(grp, W, { b: buggy, use: 'buggy', then: 'tee' });
      if ((b = close('trolley')) && wheels(grp, W, !!buggy)) return goStop(grp, W, { b, use: 'trolley', then: 'tee' });
    }
    grp.warmed = true; if (!time) return false; if (grp.due && grp.due - now < walkTime(p, (holeOf(W, grp.holes[0]) || h0).tee, grp.buggy) + 5) return false; const weak = grp.players.some(g => g.skill < 0.35), taught = bookLesson(grp, W);
    if (taught) return goStop(grp, W, taught);
    if (weak && r() < 0.3 && (b = close('school'))) return goStop(grp, W, { b, use: 'school', then: 'tee' });
    if (browse(grp, false) && (b = close('shop'))) return goStop(grp, W, { b, use: 'shop', then: 'tee' });
    if (r() < 0.3 && (b = close('putt'))) return goStop(grp, W, { b, use: 'putt', then: 'tee' });
    if (r() < 0.2 && (b = close('range'))) return goStop(grp, W, { b, use: 'range', then: 'tee' }); return false;
  }
  // Who would like a trolley? Groups go together, but not everybody in them wants one. Hills, grey hair and a high handicap all help.
  function wheels(grp, W, buggies) {
    let up = 0, n = 0, any = false; for (const id of grp.holes) { const h = holeOf(W, id); if (h) { n++; up += climb(W, h); } }
    const keen = 0.4 + (buggies ? 0 : 0.1) + Math.min(0.25, up / Math.max(1, n) * 0.08); if (GT.R() > keen + grp.holes.length * 0.01) return false;
    for (const g of grp.players) {
      if (g.look.kid) continue; const old = g.look.hair >= 5 ? 0.2 : 0, weak = Math.max(0, 0.4 - g.skill) * 0.5;
      if (GT.R() < 0.5 + old + weak) any = g.fancies = true;
    }
    return any;
  }
  // How much a hole goes up and down, from its lowest spot to its highest.
  function climb(W, h) {
    let low = 99, high = 0; for (const p of h.line || [h.tee, h.pin]) { const z = GT.heightAt(W, p.x, p.y); low = Math.min(low, z); high = Math.max(high, z); }
    return Math.max(0, high - low);
  }
  // About one group in four looks in at the shop, before the round or after it. Rain helps, and so does having no golf balls left.
  function browse(grp, after) {
    if (grp.shopped) return false; let lost = 0; for (const g of grp.players) lost += g.lost; const wet = GT.sky && GT.sky.rain > 0.3 ? 0.15 : 0;
    return GT.R() < (after ? 0.28 + Math.min(0.36, lost * 0.09) : 0.2) + wet;
  }

  /* ---------- lessons from the club's own professionals (pros.js) ---------- */
  const LESSON = 6;                                     // seconds
  // The first of the group who wants a lesson, when a professional is free: a stop where that lesson happens. The others warm up in the same place.
  function bookLesson(grp, W, stop) {
    if (!GT.findLesson) return null;
    for (const g of grp.players) {
      const k = GT.findLesson(g, W); if (!k) continue; const d = k.b && W.builds.includes(k.b) ? GT.door(k.b) : null;
      if (!d || (!stop && GT.dist(d.x, d.y, g.x, g.y) > 45)) { if (GT.dropLesson) GT.dropLesson(k); return null; }
      g.lesson = k; g.pupil = { k, from: 0 }; return { b: k.b, use: k.b.type, long: !!stop, then: stop ? stop.then : 'tee' };
    }
    return null;
  }
  // They left, or the building did, before the lesson was over. Nobody pays.
  function cancelLesson(g) { const L = g.pupil; if (!L) return; g.pupil = null; if (GT.dropLesson) GT.dropLesson(L.k); }
  const dearLesson = k => k.price > (GT.lessonFair ? GT.lessonFair(k.pro, k.b) * 1.25 : 60);
  function teach(g) {
    const L = g.pupil, k = L.k; if (g.lesson !== k) { cancelLesson(g); return; }           // the pro has been called away
    if (!L.from) {                                      // a few swings alone while the pro walks over
      const c = (GT.crew || []).find(q => q.staff === k.pro); L.here = L.here || now; g.until = Math.max(g.until, now + LESSON + 0.6);
      if (c && now - L.here < 3 && GT.dist(c.x, c.y, g.x, g.y) > 1.5) return; L.from = now;
    }
    if (now - L.from < LESSON) return;
    const v = { pro: k.pro.name }, fame = k.pro.fame || 0; g.pupil = null; g.learnt = g.warm = true; GT.endLesson(g, k); g.hcp = handicap(g.skill);
    feel(g, GT.R() < fame / 110 - 0.2 ? 'legend' : 'taught', undefined, v); if (dearLesson(k)) feel(g, 'lessonDear', undefined, v);
  }

  /* ---------- what next? ---------- */
  // Called when a group has nothing to do: off to the next tee, for something to eat, or home.
  function decide(grp, W) {
    grp.turn = null; grp.h = null; grp.phase = null; const L = grp.players, say = (key, v) => { for (const g of L) feel(g, key, undefined, v); }; let h = null;
    while (grp.at < grp.holes.length) { h = holeOf(W, grp.holes[grp.at]); if (canPlay(h)) break; if (h) say('holeShut', { hole: h.name }); h = null; grp.at++; }
    if (!h) return after(grp, W); const lead = L[0];
    if (!pro(grp)) {
      const t = walkTime(lead, h.tee, grp.buggy);
      if (t > seconds(lastTeeTod())
        || t + holeTime(h, L.length, grp.buggy, level(grp)) * 1.1 + walkTime(h.pin, W.gate) + 3 > seconds(GT.SHUT)) { say('dusk'); return goHome(grp, W); }
      if (storm() && GT.R() < 0.35) { say('storm'); return goHome(grp, W); }
      if (grp.at && L.reduce((a, g) => a + g.mood, 0) / L.length < 13) { say('fedUp'); return goHome(grp, W); }
      const s = needStop(grp, W, h.tee); if (s) return goStop(grp, W, s);
    }
    toTee(grp, h, W);
  }
  // The golf is over. Perhaps a drink first.
  function after(grp, W) {
    finish(grp); if (pro(grp) || !grp.paid) return goHome(grp, W);
    if (grp.row && grp.row.q && !grp.lunched && GT.societyLunch) {      // lunch is on the society's bill
      const b = GT.societyLunch(W); if (b && seconds(GT.SHUT) > 14) { grp.lunched = grp.last = true; return goStop(grp, W, { b, use: b.type, bar: true, bill: true, then: 'home' }); }
    }
    const c = club(W), p = grp.players[0], mood = grp.players.reduce((a, g) => a + g.mood, 0) / grp.players.length;
    if (seconds(GT.SHUT) > 26 && !grp.last) {
      grp.last = true; const shop = W.builds.find(b => b.type === 'shop');
      if (shop && browse(grp, true)) return goStop(grp, W, { b: shop, use: 'shop', then: 'home' });
      if (c && GT.R() < 0.2 + mood / 200 + c.lvl * 0.06) return goStop(grp, W, { b: c, use: 'club', bar: true, then: 'home' });
      const s = needStop(grp, W, p.x > 0 ? W.gate : p); if (s) { s.then = 'home'; return goStop(grp, W, s); }
    }
    goHome(grp, W);
  }

  /* ---------- stopping at a building ---------- */
  const WANT = ['toilet', 'drink', 'food', 'rest'];
  // How many squares out of the way somebody goes for something they want this much, 0 to 100. A sausage roll on the way tempts anybody
  // who is a little hungry; for a long detour they have to be starving.
  GT.wouldGo = (k, v) => k === 'food' || k === 'drink' ? (v < 30 ? 0 : v < 52 ? GT.lerp(5, 18, (v - 30) / 22) : GT.lerp(18, 32, Math.min(1, (v - 52) / 28))) : v < 45 ? 0 : v > 78 ? 26 : GT.lerp(6, 18, (v - 45) / 33);
  // How far out of the way a place is for golfers, at the best point of the round: {off: squares, after: number of the hole before it, 0 for the start}.
  GT.handy = function (W, b) {
    const L = GT.openHoles(W), p = GT.door(b); if (!L.length) return null; let best = null;
    const spots = [{ after: 0, a: W.gate, b: L[0].tee }, ...L.map((h, i) => ({ after: W.holes.indexOf(h) + 1, a: h.pin, b: L[i + 1] ? L[i + 1].tee : W.gate }))];
    for (const q of spots) { const off = GT.dist(q.a.x, q.a.y, p.x, p.y) + GT.dist(p.x, p.y, q.b.x, q.b.y) - GT.dist(q.a.x, q.a.y, q.b.x, q.b.y); if (!best || off < best.off) best = { off, after: q.after }; }
    return best;
  };
  GT.handyText = function (W, b) {
    const q = GT.handy(W, b); if (!q) return ''; const L = GT.openHoles(W), last = q.after && L[L.length - 1] === W.holes[q.after - 1], where = !q.after ? 'on the way to the first tee' : last ? `after hole ${q.after}, on the way home` : `after hole ${q.after}`;
    return q.off < 6 ? `Handy: people pass it ${where}.` : q.off < 16 ? `It is ${GT.far(q.off, 10)} out of the way ${where}. ${GT.BUILDS[b.type].need.includes('food') ? 'Hungry people will come.' : 'People who need it will come.'}` : `It is ${GT.far(q.off, 10)} out of the way at best. Few people will walk that far.`;
  };
  /* ---------- lines at the counters ---------- */
  // How many people each counter looks after at once, for each level of the building.
  const HATCH = { snack: [1, 3], toilet: [2], cafe: [4], club: [2, 4, 7, 10] };
  GT.hatches = b => { const L = HATCH[b.type]; return L ? L[Math.min(b.lvl || 0, L.length - 1)] : 0; };
  // Weddings, lunches and a drink on the terrace are waited on at the table, so they take no place in the line.
  const counter = s => !!HATCH[s.use] && !s.bar && !s.party && !s.long && !s.bill;
  const inLine = b => people.filter(g => g.state === 'line' && g.counter === b).sort((p, q) => p.lineAt - q.lineAt || p.slot - q.slot);
  const atHatch = b => people.filter(g => g.state === 'use' && g.counter === b && g.spot && g.spot.b === b);
  const coming = b => people.filter(g => g.state === 'walk' && g.next === 'line' && g.counter === b).length;
  // Seconds a newcomer would stand in line, with n people arriving together.
  const lineTime = (b, n) => Math.max(0, inLine(b).length + coming(b) + atHatch(b).length + (n || 1) - GT.hatches(b)) / GT.hatches(b) * (TIME[b.type] || 2);
  // {n: people standing in line now, mins: the wait they face}, for the building's card.
  GT.lineAt = b => ({ n: inLine(b).length, mins: Math.round(lineTime(b) * MINS()) });
  const MINS = () => (GT.SHUT - GT.OPEN) * 60 / GT.DAY;
  // Today's waits in line at a building: {n: people served, secs: waited in all, gone: how many gave up}. Yesterday's are kept as well.
  const tally = b => b.line && b.line.day === GT.S.day ? b.line : (b.line = { day: GT.S.day, n: 0, secs: 0, gone: 0, was: b.line && b.line.n ? { n: b.line.n, secs: b.line.secs, gone: b.line.gone } : b.line && b.line.was || null });
  GT.goodLine = o => {
    const ok = v => typeof v === 'number' && isFinite(v) && v >= 0, one = q => q && ok(q.n) && ok(q.secs) && ok(q.gone) ? { n: q.n, secs: q.secs, gone: q.gone } : null, q = one(o);
    return q && ok(o.day) ? Object.assign({ day: o.day }, q, { was: one(o.was) }) : undefined;
  };
  GT.lineTold = b => { const q = b.line && b.line.day === GT.S.day && b.line.n > 5 ? b.line : b.line && (b.line.day === GT.S.day ? b.line.was : b.line); return q && q.n ? { mins: Math.round(q.secs / q.n * MINS()), gone: q.gone } : null; };
  // Would this person buy or use anything there? The others stand to one side and wait.
  const wants = (g, b) => { const N = GT.BUILDS[b.type].need, v = g.need; return (N.includes('food') && v.food > 28) || (N.includes('drink') && v.drink > 25) || (N.includes('toilet') && v.toilet > 25) || (N.includes('rest') && v.rest > 45); };
  const shuns = (g, b) => !!g.shun && g.shun.b === b && g.shun.till > now;
  // How long somebody puts up with a line, by how badly they want what is at the end of it.
  const bears = v => 5 + Math.max(0, v - 25) * 0.2;
  // The line runs straight out from the middle of the counter, and doubles back when it gets long.
  function linePos(W, b, i) {
    const p = GT.door(b), [ox, oy] = OUT[b.rot % 4], cap = GT.hatches(b), rows = Math.ceil(Math.min(cap, 16) / 4), k = i % 14, a = 0.55 + (rows - 1) * 0.5 + (k < 7 ? k : 13 - k) * 0.42, u = (k < 7 ? 0 : 0.5) + Math.floor(i / 14);
    return free(W, p.x + ox * a - oy * u, p.y + oy * a + ox * u, 3) || p;
  }
  function hatchPos(W, b, i) {
    const p = GT.door(b), [ox, oy] = OUT[b.rot % 4], wide = Math.min(4, GT.hatches(b)), u = (i % 4 - (wide - 1) / 2) * 0.46, r = Math.floor(i / 4) * 0.5, q = free(W, p.x + ox * r - oy * u, p.y + oy * r + ox * u, 3) || { x: p.x, y: p.y };
    q.face = Math.atan2(-oy, -ox); q.b = b; q.slot = i; return q;
  }
  function joinLine(g, b, W) { g.counter = b; g.spot = null; const p = linePos(W, b, inLine(b).length + coming(b)); go(g, p.x, p.y, 'line', { paths: true }); }
  // One step of somebody at a counter: walking up, standing in line, being served. True when they are done, 'lost' when there is no way there.
  function counterStep(g, s, dt, W) {
    const b = s.b;
    if (g.state === 'walk') { const r = walk(g, dt, W); if (r === 1) { set(g, 'line'); g.lineAt = now; g.lineNo = -1; } else if (r === -1 || now - g.since > 60) return 'lost'; return false; }
    if (g.state === 'use') { using(g, s, dt, W); if (now < g.until) return false; endUse(g, s, W); g.goal = g.path = null; return true; }
    if (g.state !== 'line') return true;
    const L = inLine(b), i = L.indexOf(g), busy = atHatch(b), t = now - g.lineAt, loo = b.type === 'toilet', v = Math.max(...(GT.BUILDS[b.type].need || []).map(k => g.need[k] || 0));
    if (!i && busy.length < GT.hatches(b)) {
      const used = new Set(busy.map(q => q.spot.slot)); let k = 0; while (used.has(k)) k++;
      const q = tally(b); q.n++; q.secs += t; g.spot = hatchPos(W, b, k); go(g, g.spot.x, g.spot.y, null); g.served = false; beginUse(g, s, W); return false;
    }
    if (g.lineNo !== i) { g.lineNo = i; g.lineSpot = linePos(W, b, i); }
    if (shuffle(g, g.lineSpot.x, g.lineSpot.y, dt, W, 3)) { pose(g, 'stand'); const p = i ? L[i - 1] : GT.door(b); faceTo(g, p.x, p.y, dt); }
    if (t > 5) feel(g, loo ? 'lineLoo' : 'lineFood', undefined, { b: 'the ' + GT.buildName(b).toLowerCase() });
    if (t > bears(v) + 6) { feel(g, loo ? 'leftLoo' : 'leftLine', undefined, { b: 'the ' + GT.buildName(b).toLowerCase() }); tally(b).gone++; g.shun = { b, till: now + 45 }; return true; }
    return false;
  }
  /* Somebody who wants something and passes a place that has it nips in, without the rest of the group: on the way to their ball,
   * or while they stand waiting at a tee. g.nip is the stop they are making. */
  function mayNip(g, grp, W) {
    if (g.nip || now < (g.nipAt || 0) || grp.hurried) return; const v = g.need, play = grp.state === 'play';
    if (play ? !(grp.phase === 'through' && g.state === 'walk' && !g.fly && grp.turn !== g) : !(grp.state === 'queue' && g.state === 'wait' && (grp.rank > 0 || grp.wait > 1))) return;
    if (v.food < 36 && v.drink < 36 && v.toilet < 50) return; const to = g.goal || g; let best = null, bd = play ? 6 : 14;
    for (const b of W.builds) {
      if (!HATCH[b.type] || shuns(g, b)) continue; const N = GT.BUILDS[b.type].need, hungry = !(g.refused > now) && ((N.includes('food') && v.food > 36) || (N.includes('drink') && v.drink > 36));
      if (!hungry && !(N.includes('toilet') && v.toilet > 50)) continue;
      const p = GT.door(b), a = GT.dist(g.x, g.y, p.x, p.y), d = a + GT.dist(p.x, p.y, to.x, to.y) - (g.goal ? GT.dist(g.x, g.y, to.x, to.y) : 0);
      if (a < 9 && d < bd && lineTime(b) < 3) { bd = d; best = b; }
    }
    if (best) { g.nip = { b: best, use: best.type, then: 'tee' }; g.nipAt = now + 18; joinLine(g, best, W); }
  }
  function nipStep(g, grp, dt, W) {
    if (!W.builds.includes(g.nip.b)) { feel(g, 'shopGone'); g.ball = null; } else if (!counterStep(g, g.nip, dt, W)) return;
    g.nip = null; g.goal = g.path = null; const h = grp.h;
    if (grp.state === 'play' && h) { if (g.done) aside(g, grp, h, W); else toBall(g, h, W); }
    else if (h) { const p = teeSpot(W, h, Math.max(0, grp.rank), g.slot); go(g, p.x, p.y, 'wait'); } else set(g, 'wait');
  }

  // The most pressing want in the group, and a place that meets it without much of a detour.
  function needStop(grp, W, to) {
    let best = null, most = 0;
    for (const k of WANT) {
      let who = null, v = 0; for (const g of grp.players) { const q = g.need[k] - (k === 'rest' ? 10 : 0); if (q > v && !((k === 'food' || k === 'drink') && g.refused > now)) { v = q; who = g; } }
      let put = null; const far = GT.wouldGo(k, v); if (!who || !far || (!grp.at && v < 38)) continue;       // nobody stops for a pie before they have hit a ball, unless they came hungry
      for (const b of W.builds) {
        const T = GT.BUILDS[b.type]; if (!T.need || !T.need.includes(k) || shuns(who, b)) continue;
        const p = GT.door(b), d = GT.dist(who.x, who.y, p.x, p.y) + GT.dist(p.x, p.y, to.x, to.y) - GT.dist(who.x, who.y, to.x, to.y), line = HATCH[b.type] ? lineTime(b, grp.players.filter(g => wants(g, b)).length || 1) : 0, score = v + (far - d) * 0.8 + (b.type === 'club' ? 0 : 14) - line * 3;
        if (d >= far) continue; if (line > bears(v)) { put = b; continue; }
        if (score > most) { most = score; best = b; }
      }
      if (put && !best && v > 45) feel(who, put.type === 'toilet' ? 'lineLoo' : 'lineFood', undefined, { b: 'the ' + GT.buildName(put).toLowerCase() });
    }
    return best && { b: best, use: best.type, then: 'tee' };
  }
  // stop: {b: building, use, then: 'tee' or 'home', long: they came for this and nothing else}.
  function goStop(grp, W, stop) {
    grp.stop = stop; grp.state = 'stop'; grp.since = now; const b = stop.b; if (stop.use === 'shop') grp.shopped = true;
    const line = counter(stop), some = line && grp.players.some(g => wants(g, b));
    grp.players.forEach((g, n) => {
      g.holeId = null; g.nip = null; g.counter = null;
      if (line && (!some || wants(g, b))) return joinLine(g, b, W);
      if (line) {                                       // not hungry: wait by the corner for the others
        const [ox, oy] = OUT[b.rot % 4], q = GT.door(b), u = (GT.BUILDS[b.type].w / 2 + 0.6 + n * 0.42) * (b.id % 2 ? 1 : -1), a = free(W, q.x + ox * 0.5 - oy * u, q.y + oy * 0.5 + ox * u, 3) || q; g.spot = null;
        return go(g, a.x, a.y, 'used', { paths: true });
      }
      const p = place(W, b, stop.use, freeSlot(b, g)); g.spot = p; go(g, p.x, p.y, 'use', { paths: true, into: p.into });
    });
    return true;
  }
  // Each customer of a building has a number, and with it a place to stand. This is the lowest one going spare.
  function freeSlot(b, me) {
    const used = new Set();
    for (const q of groups) if (q.stop && q.stop.b === b) for (const g of q.players) if (g !== me && g.spot && g.spot.b === b) used.add(g.spot.slot); let i = 0;
    while (used.has(i)) i++; return i;
  }
  function place(W, b, use, i) { const p = standing(W, b, use, i); p.b = b; p.slot = i; return p; }
  const BAYS = 6;                                       // mats at the driving range
  // Where the i-th customer stands. Benches, bays and practice greens are stood on; everything else is used from the front door.
  function standing(W, b, use, i) {
    const [w, d] = GT.footprint(b), [ox, oy] = OUT[b.rot % 4], cx = b.x + w / 2, cy = b.y + d / 2, wide = GT.BUILDS[b.type].w, deep = GT.BUILDS[b.type].d;
    // u along the front, v out towards it
    const local = (u, v) => ({ x: cx - oy * u + ox * v, y: cy + ox * u + oy * v, into: b, face: Math.atan2(oy, ox) });
    if (use === 'bench' && i < 2) return local(i ? 0.24 : -0.24, 0.05);
    if (use === 'range' && i < BAYS * 2) {              // one to a mat, facing the grass, and anybody else waits behind
      const step = (wide - 0.4) / BAYS, bay = i * 5 % BAYS,
        p = local(0.2 - wide / 2 + (bay + (i < BAYS ? 0.5 : 0.9)) * step, deep / 2 - (i < BAYS ? 1.64 : 0.95));
      p.face += Math.PI; return p;
    }
    if (use === 'putt') return local((i * 2 % 5 - 2) * 0.7, (Math.floor(i * 2 / 5) % 5 - 2) * 0.7);
    if (use === 'sims') { const p = local((i % 3 - 1) * 1.22, deep / 2 - (i < 3 ? 0.62 : 0.05)); p.face += Math.PI; return p; }
    if (use === 'academy') { const p = local((i % 4 - 1.5) * 0.85 + (i > 3 ? 0.4 : 0), deep / 2 - (i < 4 ? 0.95 : 0.4)); return p; }
    if (use === 'crazy' || use === 'play') { const L = around(W, b); if (L.length) { const p = L[i * 3 % L.length]; return { x: p.x, y: p.y, k: i * 3 % L.length }; } }
    const p = doorstep(W, b, i); p.face = Math.atan2(-oy, -ox); return p;
  }
  // The dry spot beside a building where people step onto it: as near the front door as can be.
  function entry(W, b) {
    const d = GT.door(b); if (dry(W, d.x, d.y)) return d; let best = null, bd = 1e9;
    for (const p of around(W, b)) { const e = GT.dist(p.x, p.y, d.x, d.y); if (e < bd) { bd = e; best = p; } } return best;
  }
  // Points all round the outside of a building.
  function around(W, b) {
    const [w, d] = GT.footprint(b), a = 0.42, L = [];
    for (const [u, v] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]]) {
      const x = b.x - a + u * (w + a * 2), y = b.y - a + v * (d + a * 2); if (dry(W, x, y)) L.push({ x, y });
    }
    return L;
  }

  const TIME = { snack: 2.2, toilet: 1.8, bench: 3, cafe: 3.6, club: 2.6, shop: 2.6, putt: 4.5, range: 6, school: 6, buggy: 1.2, trolley: 1 },
    CAT = { snack: 'food', club: 'food', cafe: 'food', shop: 'shop', putt: 'practice', range: 'practice', crazy: 'practice', play: 'practice', school: 'practice', academy: 'practice', sims: 'practice',
    buggy: 'buggy', trolley: 'buggy' };
  function beginUse(g, stop, W) {
    if (GT.usedBy) GT.usedBy(stop.b, g);
    const long = stop.long; if (long && !stop.secs) stop.secs = (stop.use === 'crazy' || stop.use === 'play' ? 20 : stop.b.lvl > 1 ? 9 : 14) + GT.R() * 6;
    const secs = long ? stop.secs + GT.R() * 2 : (stop.bar ? 4 : TIME[stop.use] || 2) * (0.85 + GT.R() * 0.3); set(g, 'use', secs);
    g.beat = now + 0.4 + GT.R() * 0.6; g.fake = null;
    const b = stop.b, sum = GT.stat(b, 'take'), T = GT.BUILDS[b.type];
    if ((T.need && T.need.includes('food')) || (g.pupil && !long) || (stop.use === 'shop' && GT.shopSale) || (stop.use === 'trolley' && !g.fancies)) return;
    if (CAT[stop.use]) pay(g, sum, CAT[stop.use], b);
  }
  // Food and drink: do they want any, and is it worth the price?
  function serve(g, stop, W) {
    if (stop.party) return;                             // the couple have paid for everything
    const b = stop.b, need = GT.BUILDS[b.type].need || [], v = g.need;
    let hungry = need.includes('food') && (v.food > 28 || stop.bar), dry1 = need.includes('drink') && (v.drink > 25 || stop.bar);
    if (stop.bill) { g.ate = true; hungry = true; feel(g, 'lunch'); } else if (hungry || dry1) { const price = W.food || 1, good = b.type === 'club' && GT.house ? GT.house(W).food : 0, sum = GT.stat(b, 'take') * price * (1 + 0.2 * good);
      if (price > 1.25 && GT.R() < (price - 1.25) * 0.8) { feel(g, 'noFood'); g.refused = now + 45; hungry = dry1 = false; }
      else { pay(g, sum, 'food', b); if (price > 1.45) feel(g, 'dearFood', -GT.clamp((price - 1.2) * 5, 2, 8)); else if (price < 0.75) feel(g, 'cheapFood'); else if (good && GT.R() < 0.4) feel(g, 'fineFood', 1 + good); } }
    if (stop.bar && dry1) feel(g, 'pint'); if (hungry) { if (v.food > 45) feels.eased(g, 'food', b, v.food); v.food = Math.min(v.food, 4); }
    if (dry1) { if (v.drink > 45) feels.eased(g, 'drink', b, v.drink); v.drink = Math.min(v.drink, 4); }
    if (need.includes('toilet') && v.toilet > 25) { if (v.toilet > 45) feels.eased(g, 'toilet', b, v.toilet); v.toilet = 2; }
    if (need.includes('rest') || stop.bar) { if (v.rest > 45) feels.eased(g, 'rest', b, v.rest); v.rest = Math.min(v.rest, 8); }
  }
  // At the counter of the shop. goods.js knows what they buy and moves the money.
  const NEW_CLUBS = ['wedges', 'clubs', 'fitted'];
  function sell(g, b) {
    const q = GT.shopSale(g, b); g.hcp = handicap(g.skill); if (!q) { if (GT.R() < 0.4) feel(g, 'shopNothing'); return; }
    feel(g, q.dear ? 'shopDear' : NEW_CLUBS.includes(q.key) ? 'newClubs' : 'found', undefined, { thing: q.name });
  }
  // They are done here.
  function endUse(g, stop, W) {
    const use = stop.use; g.ball = null; g.fake = null; cancelLesson(g); if (g.learnt) { g.learnt = false; g.need.rest = Math.min(g.need.rest, 40); return; }
    if (stop.long) {
      if (use === 'range') feel(g, g.spot && g.spot.slot >= BAYS ? 'noBay' : 'rangeFun'); else if (use === 'school') feel(g, 'schoolFun'); else if (use === 'academy') feel(g, 'juniorFun'); else if (use === 'sims') feel(g, 'simFun'); else if (use === 'club') feel(g, 'wedding');
      else feel(g, use === 'play' ? 'playFun' : 'crazy'); g.need.rest = Math.min(g.need.rest, 40); return;
    }
    if (use === 'putt') { g.warm = true; feel(g, 'warm'); }
    else if (use === 'range') { g.warm = !g.spot || g.spot.slot < BAYS; if (g.warm) feel(g, 'bays'); }
    else if (use === 'school') { g.warm = true; g.skill = Math.min(0.9, g.skill + 0.08); feel(g, 'lesson'); }
    else if (use === 'shop') { if (!GT.shopSale) feel(g, 'shop'); } else if (use === 'buggy') { g.buggy = true; g.group.buggy = true; feel(g, 'buggy'); }
    else if (use === 'trolley' && g.fancies) { g.trolley = true; feel(g, 'trolley'); }
  }
  // What people do while they are there.
  function using(g, stop, dt, W) {
    const b = stop.b, use = stop.use, p = g.spot || g, gone = now - g.since;
    if (use === 'crazy' || use === 'play') {
      if (g.goal) { walk(g, dt, W); } else if (now >= g.beat) {
        g.beat = now + 1.6 + GT.R() * 2; if (GT.R() < 0.45) pose(g, GT.R() < 0.7 ? 'putt' : 'cheer');
        else { const L = around(W, b); if (L.length) { p.k = ((p.k || 0) + 1) % L.length; go(g, L[p.k].x, L[p.k].y); } }
      } else if (g.pose !== 'putt' && g.pose !== 'cheer') { pose(g, 'stand'); faceTo(g, b.x + 2.5, b.y + 2.5, dt); } else if (g.t > 1) pose(g, 'stand');
      return;
    }
    if (p.face !== undefined) turn(g, p.face, dt);
    if (use === 'range' && p.slot >= BAYS) {            // no mat free yet
      pose(g, 'look'); if (now < g.beat) return; g.beat = now + 1; const i = freeSlot(b, g);
      if (i < BAYS) { g.spot = place(W, b, use, i); go(g, g.spot.x, g.spot.y, null, { into: b }); g.until = now + 12 + GT.R() * 5; } return;
    }
    if (g.goal) { walk(g, dt, W); return; } if (g.pupil) teach(g);
    if (use === 'range' || use === 'sims' || use === 'academy' || (use === 'school' && gone > 0.8)) {
      if (g.pose === 'swing') { if (g.t >= 0.4 && !g.struck) { g.struck = true; if (use === 'range') bucket(g, b, W); } if (g.t > 0.75) pose(g, 'look'); }
      else if (now >= g.beat) {
        if (g.pose !== 'aim') { pose(g, 'aim'); g.beat = now + 0.7; } else { pose(g, 'swing'); g.struck = false; g.beat = now + 2 + GT.R() * 1.4; }
      } else if (g.pose !== 'aim' && g.pose !== 'look') pose(g, 'stand');
      rangeBall(g, dt, W); return;
    }
    if (use === 'putt') {
      if (g.pose === 'putt') { if (g.t > 0.8) pose(g, 'look'); }
      else if (now >= g.beat) { pose(g, 'putt'); g.beat = now + 1.5 + GT.R(); }
      else if (g.pose !== 'look') pose(g, 'stand');
      return;
    }
    if (use === 'bench') {
      pose(g, p.into ? 'sit' : 'stand');
      if (gone > 1.2 && !g.served) { g.served = true; if (g.need.rest > 30) { feels.eased(g, 'rest', b, g.need.rest); g.need.rest = 5; } } return;
    }
    if (use === 'shop' || use === 'buggy' || use === 'trolley' || use === 'toilet') {
      pose(g, 'stand'); if (gone > 0.6 && !g.served) { g.served = true; if (use === 'shop' && GT.shopSale) sell(g, b); else serve(g, stop, W); } return;
    }
    if (gone > 0.7 && !g.served) { g.served = true; serve(g, stop, W); }
    pose(g, gone < 0.7 || g.refused > now ? 'stand' : GT.BUILDS[b.type].need ? 'eat' : 'stand');
  }
  // A ball hit into the range: only for show, so a simple curve will do.
  function bucket(g, b, W) {
    const a = g.spot.face + (GT.R() - 0.5) * 0.22, far = GT.clamp((0.35 + GT.R() * 0.6) * 20, 4, 19), T = 0.6 + far * 0.04,
      z = GT.heightAt(W, g.x, g.y), pts = [];
    for (let k = 0; k <= T * 30; k++) {
      const u = k / (T * 30), on = u * (1 - 0.3 * u) / 0.7; pts.push(g.x + Math.cos(a) * far * on, g.y + Math.sin(a) * far * on, z + u * (1 - u) * far * 0.5);
    }
    g.fake = { pts, t: 0, T }; const n = pts.length;
    GT.emit('shot', { g, x: g.x, y: g.y, club: GT.R.int(0, 9),
      q: { pts, time: T, end: { x: pts[n - 3], y: pts[n - 2] }, res: 'ok', carry: far, drop: { x: pts[n - 3], y: pts[n - 2] }, hit: [], range: true } });
  }
  function rangeBall(g, dt, W) {
    const f = g.fake; if (!f) return; f.t += dt; const k = Math.min(f.pts.length / 3 - 1, Math.floor(f.t * 30)) * 3;
    if (f.t > f.T + 0.5) { g.fake = null; g.ball = null; } else g.ball = { x: f.pts[k], y: f.pts[k + 1], h: f.pts[k + 2] };
  }

  function stopStep(grp, dt, W) {
    const s = grp.stop, L = grp.players; let busy = 0;
    if (!W.builds.includes(s.b)) { for (const g of L) { g.ball = null; g.into = null; feel(g, 'shopGone'); } return endStop(grp, W); }
    const line = counter(s);
    for (const g of L) {
      if (line && g.state !== 'used' && !(g.state === 'walk' && g.next === 'used')) {
        const r = counterStep(g, s, dt, W); if (!r) busy++; else if (r === 'lost') return endStop(grp, W); else set(g, 'used'); continue;
      }
      if (g.state === 'walk') {
        busy++; const r = walk(g, dt, W);
        if (r === 1 && line) set(g, 'used'); else if (r === 1) { g.served = false; beginUse(g, s, W); } else if (r === -1 || now - g.since > 60) {
          if (s.long) feel(g, 'noWay', undefined, { hole: 'the ' + GT.buildName(s.b).toLowerCase() }); return endStop(grp, W);
        }
      }
      else if (g.state === 'use') { busy++; using(g, s, dt, W); if (now >= g.until) { endUse(g, s, W); set(g, 'used'); g.goal = null; g.path = null; } }
      else { pose(g, 'stand'); }
    }
    if (!busy || now - grp.since > 110) endStop(grp, W);
  }
  function endStop(grp, W) {
    const s = grp.stop; grp.stop = null;
    for (const g of grp.players) { cancelLesson(g); g.learnt = false; g.goal = g.path = null; g.ball = null; g.fake = null; set(g, 'wait'); }
    // One in ten of the people at the range fancies the real thing.
    if (s.long && s.use === 'range' && GT.R() < 0.1 && seconds(lastTeeTod()) > 40 && GT.openHoles(W).length) {
      const c = club(W); grp.kind = 'visitor'; grp.warmed = true; grp.state = 'arrive'; grp.since = now;
      grp.players.forEach((g, k) => {
        g.kind = 'visitor'; g.warm = true; feel(g, 'tryCourse'); const q = c ? doorstep(W, c, k) : g; go(g, q.x, q.y, 'desk', { paths: true });
      });
      return;
    }
    if (s.then === 'home') return s.long || grp.last ? goHome(grp, W) : after(grp, W);
    if (s.use === 'buggy' || s.use === 'trolley') { if (!extras(grp, W)) decide(grp, W); } else decide(grp, W);
  }

  /* ---------- to the tee, and waiting there ---------- */
  // Groups wait behind the tee that is furthest back.
  const rear = (W, h) => GT.teeAt(W, h, 'back');
  // Where the k-th player of a group waits: behind the tee, further back for groups further down the queue.
  function teeSpot(W, h, rank, k) {
    const T = rear(W, h), a = GT.teeAim(h, T), c = Math.cos(a), s = Math.sin(a), back = 1.5 + rank * 1.35 + (k > 1 ? 0.3 : 0), side = [-0.45, 0.45, -1.15, 1.15][k % 4];
    return free(W, T.x - c * back - s * side, T.y - s * back + c * side, 3) || T;
  }
  // While a group tees off everybody stands by the tee they use themselves, those further on well out of the way.
  function ownSpot(W, h, g) {
    const t = GT.teeFor(W, h, g); if (t === rear(W, h)) return teeSpot(W, h, 0, g.slot);
    const a = GT.teeAim(h, t), c = Math.cos(a), s = Math.sin(a), side = [-1.2, 1.2, -1.7, 1.7][g.slot % 4]; return free(W, t.x - c * 0.5 - s * side, t.y - s * 0.5 + c * side, 3) || t;
  }
  function toTee(grp, h, W) {
    for (const g of grp.players) g.nip = null;
    grp.state = 'totee'; grp.since = now; grp.h = h; grp.rank = 0; grp.queued = 0;
    grp.players.forEach((g, k) => {
      g.hole = grp.at; g.holeId = h.id; g.ball = null; g.fly = null; g.trod = 0; g.paved = 0; g.strokes = 0; const p = teeSpot(W, h, 0, k);
      go(g, p.x, p.y, 'wait', { paths: true });
    });
  }
  function skip(grp, W) { grp.at++; decide(grp, W); }
  const rankOf = grp => {
    let n = 0;
    for (const q of groups) if (q !== grp && q.h === grp.h && q.state === 'queue' && (q.queued < grp.queued || (q.queued === grp.queued && q.id < grp.id))) n++;
    return n;
  };
  function teeStep(grp, dt, W) {
    const h = grp.h, L = grp.players;
    if (!W.holes.includes(h) || !canPlay(h)) {
      for (const g of L) feel(g, W.holes.includes(h) ? 'holeShut' : 'holeGone', undefined, { hole: h.name }); return skip(grp, W);
    }
    let here = 0;
    for (const g of L) {
      if (g.nip) { nipStep(g, grp, dt, W); here++; continue; }
      if (g.state === 'walk') {
        const r = walk(g, dt, W); if (r === 1) set(g, g.next);
        else if (r === -1) {
          if (g.tries) { for (const q of L) feel(q, 'noWay', undefined, { hole: h.name }); return skip(grp, W); } const k = g.slot;
          go(g, h.tee.x + (k % 2 ? 0.3 : -0.3), h.tee.y + (k > 1 ? 0.3 : -0.3), 'wait'); g.tries = 1;
        }
      }
      if (g.state === 'wait' || g.state === 'sit') here++; if (g.state === 'wait') idle(g, grp, dt, h);
      else if (g.state === 'sit') { pose(g, 'sit'); turn(g, g.spot.face, dt); g.need.rest = Math.max(0, g.need.rest - 7 * dt); }
    }
    if (grp.state === 'totee') {
      if (here && (here === L.length || L.every(g => g.state !== 'walk' || GT.dist(g.x, g.y, h.tee.x, h.tee.y) < 6))) {
        grp.state = 'queue'; grp.since = now; grp.queued = grp.at ? now : Math.max(now, grp.due || 0); grp.rank = 0; grp.moaned = 0; grp.tired = false; arrived(grp, h, W);
      }
      else if (now - grp.since > 75) skip(grp, W); return;
    }
    const rank = rankOf(grp);
    if (rank !== grp.rank) { grp.rank = rank; L.forEach((g, k) => { if (g.state !== 'sit' && !g.nip) { const p = teeSpot(W, h, rank, k); go(g, p.x, p.y, 'wait'); } }); }
    if (now < grp.queued - 1) return; if (!rank && clearTee(grp, h, W)) return startHole(grp, h, W); const w = Math.max(0, now - grp.queued); linger(grp, dt); grp.wait = w; if (w > 2) benches(grp, h, W);
    if (w > 6 && now - grp.moaned > 5 && !pro(grp)) {
      grp.moaned = now;
      for (const g of L) { if (g.state === 'sit') feel(g, 'benchWait'); else feel(g, w > 17 ? 'waitLong' : slowAhead(grp, h) ? 'slowAhead' : 'wait'); }
    }
    if (w > (pro(grp) ? 240 : 55)) { for (const g of L) feel(g, 'waitedOut', undefined, { hole: h.name }); if (GT.waitOver) GT.waitOver(grp, h); skip(grp, W); }
  }
  // Time spent waiting: seconds for the group, minutes on the clubhouse clock for each golfer.
  const linger = (grp, dt) => { grp.waited += dt; if (GT.heldUp) GT.heldUp(grp, dt); for (const g of grp.players) g.waited += dt * (GT.SHUT - GT.OPEN) * 60 / GT.DAY * (GT.pace || 1); };
  // Is it beginners who are holding better players up?
  const slowAhead = (grp, h) => groups.some(q => q !== grp && q.h === h && q.state === 'play' && level(q) < 0.4 && level(q) < level(grp) - 0.12);
  // Somebody with tired feet takes a seat while the group waits.
  function benches(grp, h, W) {
    if (grp.seated === h) return; grp.seated = h;
    const taken = (b, i) => people.some(q => q.seat === b && q.seatNo === i && (q.state === 'sit' || q.next === 'sit'));
    for (const b of W.builds) {
      if (b.type !== 'bench' || GT.dist(b.x + 0.5, b.y + 0.5, h.tee.x, h.tee.y) > 5) continue;
      for (let i = 0; i < 2; i++) {
        if (taken(b, i)) continue; const g = grp.players.filter(q => q.state === 'wait').sort((p, q) => q.need.rest - p.need.rest)[0]; if (!g) return;
        const p = place(W, b, 'bench', i); g.spot = p; g.seat = b; g.seatNo = i; go(g, p.x, p.y, 'sit', { into: b });
      }
    }
  }
  // On reaching a tee: the walk, the view, the weather.
  function arrived(grp, h, W) {
    const L = grp.players, g = GT.R.pick(L), v = { hole: h.name }; if (pro(grp)) return; const d = Math.max(...L.map(q => q.trod)), lim = grp.buggy ? 45 : 24;
    if (d > lim) for (const q of L) feel(q, 'longWalk', -GT.clamp((d - lim) * 0.28 + 2, 2, 8), v);
    else if (d > 9) {
      const share = g.paved / Math.max(1, g.trod); if (share < 0.2 && GT.R() < 0.35) feel(g, 'noPath', undefined, v);
      else if (share > 0.6 && GT.R() < 0.3) feel(g, 'nicePath');
    }
    if (d > 9 && !has(W, 'trolley') && !has(W, 'buggy') && g.need.rest > 28 && GT.R() < 0.5) feel(g, 'heavyBag', undefined, v);
    for (const q of L) { feels.tee(W, q, h); if (GT.R() < 0.7) feels.sky(q); }
    for (const b of W.builds) if ((b.type === 'statue' || b.type === 'fount') && GT.dist(b.x, b.y, h.tee.x, h.tee.y) < 7) feel(g, b.type);
    if (GT.seeMarks) GT.seeMarks(W, L, h);
  }
  // Standing about: watch whoever is playing, or look down the hole.
  function idle(g, grp, dt, h) {
    if (g.snap && GT.snapping(g, dt)) { pose(g, 'photo'); return faceTo(g, g.snap.x, g.snap.y, dt); }
    const p = grp.turn, b = p && p !== g ? p.ball || p : null; pose(g, b && p.fly ? 'look' : 'stand'); if (b) return faceTo(g, b.x, b.y, dt);
    if (h) { const q = grp.phase === 'through' || h.par === 3 ? h.pin : h.line && h.line[Math.min(8, h.line.length - 1)] || h.pin; faceTo(g, q.x, q.y, dt); }
  }

  /* ---------- playing a hole ---------- */
  // Is anybody from a group in front standing where a ball could land? Looks along a cone from x, y.
  function inFront(grp, h, x, y, dir, far) {
    const c = Math.cos(dir), s = Math.sin(dir);
    for (const q of groups) {
      if (q === grp || q.h !== h || q.state !== 'play' || q.teed >= grp.teed) continue; if (q.phase === 'tee') return true;
      for (const g of q.players) {
        if (g.done) continue; const dx = g.x - x, dy = g.y - y, a = dx * c + dy * s;
        if (a > 0.5 && a < far + 1.8 && Math.abs(-dx * s + dy * c) < 1.8 + a * 0.13) return true;
      }
    }
    return false;
  }
  function clearTee(grp, h, W) {
    if (grp.players.some(q => q.nip) || !grp.players.some(q => q.state === 'wait' || q.state === 'sit')) return false; grp.teed = now; let reach = 0;
    for (const q of grp.players) reach = Math.max(reach, q.reach);
    if (h.par === 3) {
      for (const q of groups) if (q !== grp && q.h === h && q.state === 'play' && q.players.some(p => !p.done && !p.tap)) return false; return true;
    }
    return !inFront(grp, h, h.tee.x, h.tee.y, GT.teeAim(h, h.tee), GT.CLUBS[0].carry * reach + (grp.players.some(g => GT.teeKey(g) === 'front') ? 2 : 0));
  }
  function startHole(grp, h, W) {
    if (GT.waitOver) GT.waitOver(grp, h);
    for (const g of grp.players) { g.saw.tees++; g.saw.look += h.rate ? h.rate.beauty : 5; }
    if (grp.row && !grp.at && now - grp.due < 2 && GT.R() < 0.5) feel(GT.R.pick(grp.players), 'onTime', undefined, { time: GT.clockText(GT.teeTod(grp.row.t)) });
    if (grp.first === undefined) grp.first = grp.players[0].waited; // minutes stood waiting for the first tee of the day
    grp.state = 'play'; grp.wait = 0; grp.since = grp.teed = now; grp.phase = 'tee'; grp.turn = null; grp.free = now; grp.limit = now + 50 + h.par * 13;
    const L = grp.players;
    const was = g => g.card.length ? g.card[g.card.length - 1].n - g.card[g.card.length - 1].par : 9;
    const from = { back: 0, mid: 1, front: 2 }; grp.order = L.slice().sort((a, b) => from[GT.teeKey(a)] - from[GT.teeKey(b)] || was(a) - was(b) || a.slot - b.slot);
    L.forEach((g, k) => {
      g.strokes = 0; g.ball = null; g.fly = null; g.done = false; g.at = teeUp(W, h, k, g); g.hole = grp.at; g.holeId = h.id;
      const p = ownSpot(W, h, g); if (g.state === 'sit' || g.next === 'sit' || (GT.teeFor(W, h, g) !== rear(W, h) && GT.dist(g.x, g.y, p.x, p.y) > 0.8)) go(g, p.x, p.y, 'wait');
    });
  }
  const grass = (W, h) => {
    const v = GT.condition ? GT.condition(W, h) : 0.75; return (Number.isFinite(v) ? v : 0.75) - (GT.healing ? GT.healing(W) * 0.2 : 0);
  };
  // Everyone tees up on a slightly different blade of grass.
  function teeUp(W, h, k, g) {
    const T = GT.teeFor(W, h, g), a = GT.teeAim(h, T), c = Math.cos(a), s = Math.sin(a), side = [-0.12, 0.2, 0.05, -0.28][k % 4], on = [0.1, -0.12, 0.28, -0.24][k % 4];
    return { x: T.x + c * on - s * side, y: T.y + s * on + c * side };
  }
  function playStep(grp, dt, W) {
    const h = grp.h, L = grp.players;
    if (!W.holes.includes(h) || GT.surfAt(W, h.pin.x, h.pin.y) !== SURF.GREEN || (grp.phase === 'tee' && h.wrong)) {
      for (const g of L) { g.ball = null; g.fly = null; g.nip = null; if (g.pose !== 'walk') pose(g, 'stand'); feel(g, 'holeGone'); set(g, 'wait'); } return skip(grp, W);
    }
    for (const g of L) act(g, grp, h, dt, W); if (now > grp.limit) for (const g of L) if (!g.done) holeOut(g, grp, h, W, true);
    if (grp.phase === 'tee') {
      if (!grp.turn && now >= grp.free) {
        const g = grp.order.find(q => !q.strokes && !q.done && q.state === 'wait'); if (g) takeTurn(g, grp, h, W);
        else if (grp.order.every(q => q.strokes || q.done) && !L.some(q => AT_BALL.has(q.state))) {
          grp.phase = 'through'; for (const q of L) if (!q.done && q.state === 'wait') toBall(q, h, W);
        }
      }
      return;
    }
    let left = 0, off = 0; for (const g of L) { if (!g.done) left++; else if (g.state === 'react') off++; } if (!left) { if (!off) endHole(grp, h, W); return; }
    for (const g of L) if (g.eager && g.state === 'wait' && !g.done && !g.fly) { g.eager = false; return takeTurn(g, grp, h, W); } if (grp.turn) return;
    // Furthest from the flag plays first, unless they are still a long way off.
    let far = null, fd = -1;
    for (const g of L) if (!g.done && g.state === 'wait' && !g.fly) { const d = GT.dist(g.at.x, g.at.y, h.pin.x, h.pin.y); if (d > fd) { fd = d; far = g; } }
    if (!far) return; const green = GT.surfAt(W, far.at.x, far.at.y) === SURF.GREEN, waited = now - far.since;
    if (waited < (green ? 2 : 0.8) * (grp.pressed ? 0.2 : 1)
      && L.some(g => !g.done && g !== far && g.state !== 'wait' && GT.dist(g.at.x, g.at.y, h.pin.x, h.pin.y) > fd + 0.4)) return;
    if (!green && waited < 15 && inFront(grp, h, far.at.x, far.at.y, Math.atan2(h.pin.y - far.at.y, h.pin.x - far.at.x), Math.min(fd, 23 * far.reach))) {
      linger(grp, dt); if (waited > 7 && !pro(grp)) feel(far, slowAhead(grp, h) ? 'slowAhead' : 'wait'); return;
    }
    takeTurn(far, grp, h, W);
  }

  // the drawing turns the body to face the ball; g.face is where the shot goes
  const besideBall = (at, dir, d) => ({ x: at.x - Math.cos(dir + Math.PI / 2) * d, y: at.y - Math.sin(dir + Math.PI / 2) * d });
  function toBall(g, h, W) {
    if (!dry(W, g.at.x, g.at.y)) g.at = free(W, g.at.x, g.at.y) || { x: g.x, y: g.y };
    const dir = Math.atan2(h.pin.y - g.at.y, h.pin.x - g.at.x), p = besideBall(g.at, dir, 0.42);
    go(g, dry(W, p.x, p.y) ? p.x : g.at.x, dry(W, p.x, p.y) ? p.y : g.at.y, 'wait');
  }
  function takeTurn(g, grp, h, W) {
    if (!grp.turn) grp.turn = g; g.plan = GT.plan(W, g, h.pin, g.at.x, g.at.y, wind(), h); g.ball = { x: g.at.x, y: g.at.y, h: GT.heightAt(W, g.at.x, g.at.y) };
    const putt = g.plan.club === GT.PUTTER, p = besideBall(g.at, g.plan.dir, putt ? 0.27 : 0.3); g.stand = p; set(g, 'step');
    // Anybody standing on the line gets out of the way.
    const c = Math.cos(g.plan.dir), s = Math.sin(g.plan.dir), far = Math.min(g.plan.dist + 1, 7);
    for (const q of grp.players) {
      if (q === g || (q.state !== 'wait' && q.state !== 'done')) continue;
      const dx = q.x - g.at.x, dy = q.y - g.at.y, a = dx * c + dy * s, b = -dx * s + dy * c;
      if (a > -0.6 && a < far && Math.abs(b) < 0.6) { const w = (b < 0 ? -0.85 : 0.85) - b; q.aside = { x: q.x - s * w, y: q.y + c * w }; }
    }
  }
  // The next player may step up as soon as this ball will be still, or well away, by the time they hit. With people waiting behind nobody stands on ceremony.
  function release(g, grp) {
    const f = g.fly; if (g.state === 'watch' ? !f : !AT_BALL.has(g.state)) grp.turn = null;
    else if (f && (grp.pressed || (f.putt ? (f.n / 30 - f.t) / FLOW < 0.8 : f.t > 0.15))) grp.turn = null;
  }
  function act(g, grp, h, dt, W) {
    if (g.fly) flight(g, grp, h, dt, W); if (grp.turn === g) release(g, grp); if (g.nip) return nipStep(g, grp, dt, W);
    switch (g.state) {
      case 'walk': { const r = walk(g, dt, W); if (r === 1) set(g, g.next); else if (r === -1 || now - g.since > 60) stranded(g, grp, h, W); break; }
      case 'wait': case 'done': if (g.aside) { if (shuffle(g, g.aside.x, g.aside.y, dt, W)) g.aside = null; } else idle(g, grp, dt, h); break;
      case 'step': if (shuffle(g, g.stand.x, g.stand.y, dt, W, 5) || now - g.since > 2.5) {
          if (rehearses(g, grp)) { set(g, 'try'); pose(g, 'swing'); } else { set(g, 'aim', aimTime(g, grp)); pose(g, 'aim'); }
        } break;
      case 'try': turn(g, g.plan.dir, dt); if (g.t >= 0.75) { set(g, 'aim', aimTime(g, grp)); pose(g, 'aim'); } break;
      case 'aim': turn(g, g.plan.dir, dt); if (now >= g.until) { set(g, 'swing'); g.hit = false; pose(g, g.plan.club === GT.PUTTER ? 'putt' : 'swing'); } break;
      case 'swing': turn(g, g.plan.dir, dt); if (!g.hit && g.t >= (g.tap ? 0.18 : 0.4)) hit(g, grp, h, W); if (g.t >= (g.tap ? 0.35 : 0.7)) set(g, 'watch');
        break;
      case 'watch': watch(g, grp, h, dt, W); break;
      case 'react': if (now >= g.until) { if (g.done) aside(g, grp, h, W); else if (grp.phase === 'tee') set(g, 'wait'); else toBall(g, h, W); } break;
      default: set(g, 'wait');
    }
  }
  // The weakest players take a practice swing now and then. It is usually their best of the day.
  const rehearses = (g, grp) => g.plan.club !== GT.PUTTER && !grp.pressed && GT.R() < GT.clamp(0.42 - g.skill, 0, 0.35);
  // How long somebody looks at it. Tap-ins are quick, long putts are studied, and a marshal's stare helps.
  function aimTime(g, grp) {
    const putt = g.plan.club === GT.PUTTER; g.tap = putt && g.plan.dist < 0.35 && g.strokes > 0; if (g.tap) return 0.05;
    return (grp.phase === 'tee' ? 0.5 : putt ? 0.36 + Math.min(0.35, g.plan.dist * 0.1) : 0.45) * tempo(g.skill) * (0.85 + GT.R() * 0.3) * (grp.hurry > now
      ? 1 / grp.haste ** 2 : grp.pressed ? 0.8 : 1);
  }
  function hit(g, grp, h, W) {
    g.hit = true;
    const first = !g.card.length && !g.strokes, nerve = grp.nerve * (first && !g.warm && !pro(grp) ? 1.25 : 1), was = GT.surfAt(W, g.at.x, g.at.y),
      o = GT.swing(W, g, g.plan, g.at.x, g.at.y, GT.R, nerve);
    o.pin = h.pin; o.wind = wind();
    if (GT.outOf) o.out = GT.outOf(W, h); const q = GT.shoot(W, o), P = q.pts, n = P.length / 3; g.strokes++; let land = n, tree = -1; const putt = o.club === GT.PUTTER;
    if (!putt) {
      land = n - 1; for (let k = 1; k < n; k++) if (GT.dist(P[k * 3], P[k * 3 + 1], P[0], P[1]) >= q.carry - 0.06) { land = k; break; }
      if (q.hit.includes('tree')) for (let k = 2; k < n; k++) if (GT.dist(P[k * 3], P[k * 3 + 1], P[k * 3 - 3], P[k * 3 - 2]) < 0.6 * GT.dist(P[k * 3 - 3],
        P[k * 3 - 2], P[k * 3 - 6], P[k * 3 - 5])) { tree = k; break; }
      if (tree > land) land = Math.min(n - 1, tree + 6);
    }
    g.fly = { q, P, n, t: 0, land, tree, landed: false, putt, was, duff: o.duff, from: { x: o.x, y: o.y }, d: GT.dist(o.x, o.y, h.pin.x, h.pin.y) };
    g.ball = { x: o.x, y: o.y, h: P[2], trail: [] }; if (q.res !== 'holed') g.at = { x: q.drop.x, y: q.drop.y };
    GT.emit('shot', { g, x: o.x, y: o.y, club: o.club, q });
  }
  // The ball on its way. It follows the points GT.shoot worked out, thirty a second.
  function flight(g, grp, h, dt, W) {
    const f = g.fly, P = f.P; f.t += dt * FLOW * (f.t > 3.5 ? 2.5 : 1);
    const u = f.t * 30, k = Math.min(f.n - 1, Math.floor(u)), j = Math.min(f.n - 1, k + 1), v = Math.min(1, u - k), b = g.ball
      || (g.ball = { x: 0, y: 0, h: 0, trail: [] });
    if (!f.putt && !f.landed) {
      const L = b.trail || (b.trail = []); if (L.length > 9) L.pop(); L.unshift({ x: b.x, y: b.y, h: b.h });
    } else if (b.trail && b.trail.length) b.trail.pop();
    b.x = GT.lerp(P[k * 3], P[j * 3], v); b.y = GT.lerp(P[k * 3 + 1], P[j * 3 + 1], v); b.h = GT.lerp(P[k * 3 + 2], P[j * 3 + 2], v);
    if (f.tree >= 0 && k >= f.tree) { GT.emit('ouch', { x: b.x, y: b.y, g }); f.tree = -1; feel(g, 'ouch'); }
    if (!f.landed && !f.putt && k >= f.land) {
      f.landed = true; f.landT = f.t; const x = P[f.land * 3], y = P[f.land * 3 + 1];
      if (!(f.q.res === 'water' && f.n - f.land < 3) && GT.inside(x, y)) { GT.emit('thud', { x, y, surf: GT.surfAt(W, x, y), g }); nearMiss(g, x, y); }
    }
    if (k >= f.n - 1) settle(g, grp, h, W);
  }
  function nearMiss(g, x, y) { for (const q of people) if (q.group !== g.group && Math.abs(q.x - x) < 0.9 && Math.abs(q.y - y) < 0.9) feel(q, 'fore'); }
  // The ball has stopped, sunk or gone.
  function settle(g, grp, h, W) {
    const f = g.fly, q = f.q, v = { hole: h.name }; g.fly = null; if (g.ball) g.ball.trail = null; if (g.done) { g.ball = null; return; }
    GT.emit('rest', { g, hole: h, q, n: g.strokes, putt: f.putt });
    if (q.res === 'holed') { g.ball = null; if (f.putt && f.d > 1.4) feel(g, 'longPutt'); f.long = f.d > 1.4; g.sunk = f; return holeOut(g, grp, h, W, false); }
    const left = GT.dist(q.end.x, q.end.y, h.pin.x, h.pin.y); g.mean = null;
    if (q.res === 'water') {
      g.strokes++; g.lost++; g.ball = null; h.play.water++; GT.emit('splash', { x: q.end.x, y: q.end.y, g }); feel(g, 'splash', undefined, v); g.mean = 'sulk';
    }
    else if (q.res === 'out') { g.strokes++; g.lost++; g.ball = null; feel(g, 'out', undefined, v); g.mean = 'sulk'; }
    else if (f.putt) { if (f.d < 0.45) feel(g, 'missed'); }
    else if (f.duff) feel(g, 'duff'); else if (f.d > 5 && left < 0.8) { feel(g, 'close', undefined, v); g.mean = 'cheer'; }
    else if (g.strokes === 1 && h.par > 3 && q.carry > 17 && GT.surfAt(W, q.end.x, q.end.y) === SURF.FAIRWAY) { if (GT.R() < 0.5) feel(g, 'drive'); }
    else if (f.was === SURF.SAND && GT.surfAt(W, q.end.x, q.end.y) === SURF.SAND) feel(g, 'sand');
    if (g.strokes >= h.par + 5) return holeOut(g, grp, h, W, true);
  }
  // After hitting: watch until it lands, then set off. Putts are watched to the end.
  function watch(g, grp, h, dt, W) {
    const f = g.fly; if (g.ball) faceTo(g, g.ball.x, g.ball.y, dt); if (g.pose !== 'look') pose(g, 'look');
    // make way for the next one
    if (grp.phase === 'tee' && now - g.since > 0.25 && !g.done) {
      const p = ownSpot(W, h, g); if (GT.dist(g.x, g.y, p.x, p.y) > 0.3 && (!grp.turn || grp.turn !== g)) shuffle(g, p.x, p.y, dt, W, 3);
    }
    if (f && f.putt) return; if (f && (f.q.res === 'ok' ? f.t < Math.min(0.9, f.n / 30) : !(f.landed && f.t > f.landT + 0.6) && f.t < 3.4)) return;
    if (g.done) return;
    if (g.mean) { pose(g, g.mean); g.mean = null; return set(g, 'react', 0.7); } if (grp.phase === 'tee') return set(g, 'wait');
    // close enough to finish off without waiting for a turn
    g.eager = GT.surfAt(W, g.at.x, g.at.y) === SURF.GREEN && GT.dist(g.at.x, g.at.y, h.pin.x, h.pin.y) < 0.5;
    if (GT.dist(g.at.x, g.at.y, g.x, g.y) < 0.7 && !f) { set(g, 'wait'); g.since = now - 9; } else toBall(g, h, W);
  }
  // There is no way to the ball: leave it to the fish and drop another here, or give the hole up.
  function stranded(g, grp, h, W) {
    if (!g.tries) { g.goal && go(g, g.at.x, g.at.y, 'wait'); g.tries = 1; if (g.goal) return; } feel(g, 'island'); g.strokes++; g.goal = g.path = null;
    if (g.strokes >= h.par + 5 || !GT.owned(W, g.x, g.y) || GT.dist(g.x, g.y, h.tee.x, h.tee.y) < 5) return holeOut(g, grp, h, W, true);
    g.at = { x: g.x, y: g.y }; g.ball = null; set(g, 'wait');
  }
  function holeOut(g, grp, h, W, up) {
    if (g.done) return; g.nip = null; if (up) g.strokes = Math.max(g.strokes, h.par + 3); const n = Math.min(g.strokes, h.par + 5), to = n - h.par; g.strokes = n;
    g.done = true; g.ball = null; g.fly = null; if (grp.turn === g) { grp.turn = null; } g.card.push({ id: h.id, par: h.par, n });
    const c = { id: h.id, name: h.name, par: h.par, n }; if (!g.best || to < g.best.n - g.best.par) g.best = c;
    if (!g.worst || to > g.worst.n - g.worst.par) g.worst = c;
    record(g, h, n, up); if (!up) GT.emit('holed', { g, hole: h, n }); feels.score(g, h, n, up);
    const wild = GT.slopeOf ? GT.slopeOf(h) : 1; if (wild > 2 && g.skill < 0.42 && GT.R() < 0.2) feel(g, 'wildGreen', undefined, { hole: h.name }); else if (wild > 1 && g.skill > 0.5 && GT.R() < 0.12) feel(g, 'fineGreen', undefined, { hole: h.name });
    if (!up && n === 1) { GT.emit('ace', { g, hole: h }); GT.tell(`${g.name} had a hole in one on ${h.name}.`, 'good', { x: h.pin.x, y: h.pin.y }); }
    const long = g.sunk && g.sunk.long; g.sunk = null; const joy = !up && (to < 0 || long); pose(g, joy ? 'cheer' : to >= 3 || up ? 'sulk' : 'stand');
    set(g, 'react', n === 1 && !up ? 2.2 : joy ? 0.9 : to >= 3 ? 0.6 : 0.15);
    if (joy) for (const q of grp.players) if (q !== g && (q.state === 'done' || (n === 1 && q.state === 'wait'))) { pose(q, 'cheer'); set(q, 'react', 0.7); }
    if (grp.onHole) grp.onHole(g, h, n);
  }
  function record(g, h, n, up) {
    const p = h.play, S = GT.S; p.n++; p.strokes += n; if (up) return;
    if (n === 1) {
      p.aces++; S.book.aces.push({ day: S.day, name: g.name, hole: h.name, id: h.id, kind: g.kind }); if (S.book.aces.length > 100) S.book.aces.shift();
    }
    if (!p.best || n < p.best) { if (p.best && p.n > 12) feel(g, 'record', undefined, { hole: h.name }); p.best = n; p.bestBy = g.name; }
    const key = GT.bookKey(h), b = S.book.holes[key]; if (!b || n < b.best) S.book.holes[key] = { best: n, by: g.name, day: S.day };
  }
  // Finished: stand clear of the flag, on the side where the next tee is.
  function aside(g, grp, h, W) {
    const nx = holeOf(W, grp.holes[grp.at + 1]), t = nx ? nx.tee : W.gate, a = Math.atan2(t.y - h.pin.y, t.x - h.pin.x) + [-0.35, 0.35, -0.9, 0.9][g.slot % 4],
      p = free(W, h.pin.x + Math.cos(a) * 2.3, h.pin.y + Math.sin(a) * 2.3) || g;
    go(g, p.x, p.y, 'done');
  }
  function endHole(grp, h, W) {
    for (const g of grp.players) { const s = g.saw; s.n++; s.fun += h.rate ? h.rate.fun : 5; s.turf += grass(W, h); }
    if (!pro(grp)) { const g = GT.R.pick(grp.players); for (const q of grp.players) if (q === g || GT.R() < 0.6) feels.after(W, q, h, q.strokes); }
    learn(grp, h, now - grp.teed); GT.emit('groupHole', { group: grp, hole: h, secs: now - grp.teed }); grp.at++; decide(grp, W);
  }

  /* ---------- the body ---------- */
  function body(g, W) {
    if (g.say && now > g.say.until) g.say = null; if (player(g.kind)) return;
    const v = g.need, hot = 1 + Math.max(0, warmth() - 21) * 0.06, tired = g.pose === 'walk' ? 1.5 : 0.7;
    v.food = Math.min(100, v.food + 0.29); v.drink = Math.min(100, v.drink + 0.36 * hot); v.toilet = Math.min(100, v.toilet + 0.31);
    v.rest = Math.min(100, v.rest + 0.24 * tired * (g.buggy ? 0.35 : g.trolley ? 0.6 : 1));
    if (g.group.state !== 'home' && g.group.state !== 'arrive') feels.needs(g, (g.nip || (g.group.state === 'stop' && (g.state === 'line' || g.state === 'use' || g.next === 'line'))) && g.counter ? GT.BUILDS[g.counter.type].need : null);
    if (g.group.state === 'play' || g.group.state === 'queue') mayNip(g, g.group, GT.W);
  }
  // Who has to get a move on: groups with a marshal beside them, and groups with another one waiting behind them, who do not stand about watching each other putt.
  function pace() {
    for (const q of groups) {
      const k = GT.hurry && !pro(q) ? GT.hurry(q) : 1; if (k > 1) { q.hurry = now + 4; q.haste = k; }
      q.pressed = q.state === 'play' && groups.some(o => o !== q && o.h === q.h && (o.state === 'queue' || (o.state === 'play' && o.teed > q.teed)));
    }
  }

  /* ---------- every step ---------- */
  let slow = 0;
  function step(dt, W) {
    now = GT.S.played; routes = 2; arrivals(dt, W); if (now > slow) { slow = now + 1; pace(); }
    for (let i = groups.length - 1; i >= 0; i--) {
      const grp = groups[i]; if (!grp) continue; let stuck = false;
      for (const g of grp.players) {
        g.t += dt; if (now >= g.tick) { g.tick = now + 0.5; body(g, W); } if (!g.wade && !okFor(W, g, g.x, g.y) && climbOut(g, dt, W)) stuck = true;
        else if (g.into && dry(W, g.x, g.y) && !g.goal) g.into = null;
      }
      if (stuck && grp.state !== 'play') continue;
      if (grp.state === 'arrive') arriveStep(grp, dt, W); else if (grp.state === 'stop') stopStep(grp, dt, W);
      else if (grp.state === 'totee' || grp.state === 'queue') teeStep(grp, dt, W); else if (grp.state === 'play') playStep(grp, dt, W);
      else homeStep(grp, dt, W);
    }
    elbowRoom(W);
  }
  function arriveStep(grp, dt, W) {
    let all = true;
    for (const g of grp.players) {
      if (g.state !== 'walk') { pose(g, 'stand'); continue; } const r = walk(g, dt, W); if (r === 1) set(g, 'desk');
      else if (r === -1) { for (const q of grp.players) feel(q, 'moat'); return goHome(grp, W); } else all = false;
    }
    if (all && !grp.sign) grp.sign = now + 0.5 + grp.players.length * 0.3; if ((all && now >= grp.sign) || now - grp.since > 60) { grp.sign = 0; desk(grp, W); }
  }
  function homeStep(grp, dt, W) {
    for (let k = grp.players.length - 1; k >= 0; k--) {
      const g = grp.players[k], r = walk(g, dt, W); if (r === 1) leave(g); else if (r === -1) { g.wade = true; feel(g, 'wade'); g.path = null; }
    }
    if (seconds(GT.SHUT) < 14 && !pro(grp)) { grp.hurry = now + 5; grp.haste = 1.35; }
  }
  // The gate is locked at nine. Anybody still about is shown out.
  GT.on('dayEnd', () => {
    for (const grp of groups.slice()) { finish(grp); for (const g of grp.players.slice()) leave(g); } people.length = 0; groups.length = 0;
    for (const k in due) due[k] = 0;
  });
  GT.systems.push({ name: 'golfers', step, reset() {
    people.length = 0; groups.length = 0; ways.clear(); waysOf = null; for (const k in due) due[k] = 0; now = GT.S ? GT.S.played : 0;
    askAt = slow = gateFree = roomAt = 0; size = 2; slowness.clear();
  } });

  /* ---------- the card of one golfer ---------- */
  // How well each want has been met so far: the last thing they felt about it. Nothing yet if it never came up.
  const COMFORT = [['thirsty', 'parched', 'watered', 'pint', 'cart'], ['peckish', 'starving', 'fed', 'noFood'], ['needLoo', 'desperate', 'relieved'],
    ['tired', 'worn', 'rested', 'benchWait']];
  const UNMET = { thirsty: 4, peckish: 4, needLoo: 4, tired: 4.5, parched: 1.5, starving: 1.5, desperate: 1, worn: 2, noFood: 2.5 };
  function comfort(g) {
    let sum = 0, n = 0;
    for (const L of COMFORT) {
      let last = null, bad = 10;
      for (const k of L) if (g.felt[k] !== undefined) { if (!last || g.felt[k] >= g.felt[last]) last = k; bad = Math.min(bad, UNMET[k] || 10); }
      if (last) { n++; sum += UNMET[last] || (bad < 3 ? 5.5 : bad < 10 ? 7.5 : 9); }
    }
    return n ? sum / n : null;
  }
  // What somebody thinks of the course from what they have met of it, each from 0 to 10, or null for what they cannot judge yet.
  GT.opinion = function (g) {
    const s = g.saw || {}, out = (key, name, v) => ({ key, name, v: v === null || !Number.isFinite(v) ? null : Math.round(GT.clamp(v, 0, 10) * 10) / 10 });
    const waits = (g.waited || 0) / 5 / Math.max(1, s.tees || 0);          // seconds of waiting for each tee they have reached; five minutes go by in a second
    return [
      out('holes', 'The holes', s.n ? (s.fun / s.n - 1.5) * 1.7 : null),
      out('views', 'The views', s.tees ? (s.look / s.tees - 0.9) * 1.3 : null),
      out('grass', 'The grass', s.n ? s.turf / s.n * 10.8 - 1.2 : null),
      out('price', 'The price', g.refunded ? 10 : s.ratio ? 7 - (s.ratio - 1) * 12 : null),
      out('pace', 'The pace of play', s.tees || waits > 1 ? 9.5 - waits * 0.55 : null),
      out('comforts', 'Food, drink and seats', g.felt ? comfort(g) : null),
    ];
  };
  // Something nice for one golfer, paid for by the club. Each kind works once.
  const TREATS = { drink: 5, balls: 15, refund: 0 };
  function whyNoTreat(g, kind) {
    if (!g || TREATS[kind] === undefined) return 'There is no such treat.'; if (g.kind === 'you') return 'You cannot bribe yourself.';
    if (!people.includes(g)) return 'They have gone home.'; if (g.kind === 'pro') return 'Tournament players may not accept presents.';
    if (g.treats[kind]) return kind === 'refund' ? 'They have had their money back.' : 'They have already had that today.';
    if (kind === 'refund' && !g.paid) return g.kind === 'member' ? 'Members do not pay at the gate.' : 'They have not paid a green fee.';
    return GT.can(kind === 'refund' ? g.paid : TREATS[kind]) ? null : 'You cannot afford it.';
  }
  GT.treat = function (g, kind) {
    const why = whyNoTreat(g, kind); if (why) return { ok: false, why, cost: 0 }; const cost = kind === 'refund' ? g.paid : TREATS[kind];
    GT.spend(cost, 'other'); g.treats[kind] = true;
    if (kind === 'drink') { g.need.drink = 0; feel(g, 'treatDrink'); } else if (kind === 'balls') feel(g, 'treatBalls', 3 + Math.min(8, g.lost * 3));
    else { g.refunded = g.paid; g.spent -= g.paid; g.paid = 0; feel(g, 'refund', 3 + Math.max(0, 62 - g.mood) * 0.6); }
    return { ok: true, why: '', cost };
  };
  // Off with one golfer, by the gate. The others play on.
  GT.sendHome = function (g) {
    const no = why => ({ ok: false, why }), W = GT.W, grp = g && g.group; if (g && g.kind === 'you') return no('You cannot throw yourself out.');
    if (!grp || !people.includes(g)) return no('They have gone home.'); if (g.kind === 'pro') return no('Tournament players stay until the end.');
    if (grp.state === 'home') return no('They are already on their way home.'); feel(g, 'sentHome');
    if (grp.players.length === 1) { goHome(grp, W); return { ok: true, why: '' }; }
    grp.players.splice(grp.players.indexOf(g), 1); if (grp.order) grp.order = grp.order.filter(q => q !== g);
    if (grp.turn === g) { grp.turn = null; grp.free = now; }
    g.group = newGroup(grp.kind, { players: [g], waited: grp.waited, buggy: grp.buggy, over: true, paid: grp.paid }); goHome(g.group, W);
    return { ok: true, why: '' };
  };

  /* ---------- for the rest of the game ---------- */
  GT.busy = hole => { let n = 0; for (const q of groups) if (q.h && q.h.id === hole.id && (q.state === 'queue' || q.state === 'play')) n++; return n; };
  GT.findGolfer = id => people.find(g => g.id === id) || null;
  // What somebody is doing, in plain words.
  GT.doing = function (g) {
    const q = g.group, h = q && q.h, n = h ? h.name : ''; if (!q) return 'Standing about'; if (q.state === 'arrive') return 'Arriving';
    if (q.state === 'home') return 'Going home';
    if (q.state === 'stop') return (g.state === 'walk' ? 'On the way to the ' : 'At the ') + GT.buildName(q.stop.b).toLowerCase();
    if (q.state === 'totee') return `Walking to ${n}`; if (q.state === 'queue' && q.row && !q.at && q.due > now) return `Ready for the ${GT.clockText(GT.teeTod(q.row.t))} at ${n}`; if (q.state === 'queue') return `Waiting to play ${n}`;
    return g.done ? `Finished ${n}` : `Playing ${n}${g.strokes ? `, ${GT.plural(g.strokes, 'shot')} so far` : ''}`;
  };
})();
