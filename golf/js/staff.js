/* The staff and the grass. Grass wears with play, dry weather and time. Greenkeepers set up every hole in the morning (tees, bunkers,
 * a new hole, a mown green), treat fungus, clear up after animals, and then see to the worst grass they can find.
 * Marshals hurry slow groups and chase geese. Drinks carts sell to thirsty golfers. Golf pros stand where pros.js wants them.
 * W.staff is the saved list; GT.crew holds the same people walking about, made afresh when a course is entered. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    N = GT.N,
    { SURF } = GT,
    clamp = GT.clamp;
  const CELL = 4,
    CELLS = N / CELL; // greenkeepers think in patches of 4 by 4 squares
  const FULL = 245,
    WORN = 50; // health of perfect grass, and of grass that counts for nothing

  /* ---------- which grass belongs to which hole ---------- */
  // Health lost in a day on a hole that is played a lot, and how much each kind of ground matters to golfers.
  const LOSS = [],
    SHARE = [];
  LOSS[SURF.GREEN] = 25;
  LOSS[SURF.TEE] = 22;
  LOSS[SURF.FAIRWAY] = 19;
  LOSS[SURF.SAND] = 22;
  SHARE[SURF.GREEN] = 0.48;
  SHARE[SURF.TEE] = 0.12;
  SHARE[SURF.FAIRWAY] = 0.32;
  SHARE[SURF.SAND] = 0.08;
  const KINDS = [SURF.GREEN, SURF.TEE, SURF.FAIRWAY, SURF.SAND];
  // The three sorts of work, and how much more urgent a bad square is on each kind of ground.
  const WORK = [],
    URGENT = [];
  WORK[SURF.GREEN] = WORK[SURF.TEE] = 'green';
  WORK[SURF.FAIRWAY] = 'fairway';
  WORK[SURF.SAND] = 'sand';
  URGENT[SURF.GREEN] = 2.2;
  URGENT[SURF.TEE] = 1.6;
  URGENT[SURF.FAIRWAY] = URGENT[SURF.SAND] = 1;
  const GOOD = FULL - 8; // grass this healthy needs nobody

  // For each sort of work, one number for every patch.
  const sorts = () => ({ green: new Float32Array(CELLS * CELLS), fairway: new Float32Array(CELLS * CELLS), sand: new Float32Array(CELLS * CELLS) });
  let T = null; // the index of the course on screen, rebuilt when the land changes
  function index(W) {
    const near = new Int16Array(N * N).fill(-1),
      far = new Float32Array(N * N).fill(99),
      R = 7;
    W.holes.forEach((h, k) => {
      if (!h.line) return;
      for (const p of h.line)
        for (let y = Math.max(0, Math.floor(p.y - R)); y <= Math.min(N - 1, p.y + R); y++)
          for (let x = Math.max(0, Math.floor(p.x - R)); x <= Math.min(N - 1, p.x + R); x++) {
            const i = y * N + x,
              d = GT.dist(x + 0.5, y + 0.5, p.x, p.y);
            if (LOSS[W.s[i]] && d < (W.s[i] === SURF.GREEN ? R : 5) && d < far[i]) {
              far[i] = d;
              near[i] = k;
            }
          }
    });
    const list = [];
    for (let i = 0; i < N * N; i++) if (near[i] >= 0) list.push(i);
    const old = T && T.W === W ? T : null;
    T = {
      W,
      rev: W.rev,
      holes: W.holes,
      near,
      list,
      at: 0,
      need: sorts(),
      size: sorts(),
      sand: [],
      cond: old ? old.cond : new Map(),
      all: 1,
      plays: old ? old.plays : new Map(),
      busy: old ? old.busy : new Map(),
    };
    survey();
  }
  const cellOf = i => Math.floor(i / N / CELL) * CELLS + Math.floor((i % N) / CELL);
  const grade = g => clamp((g - WORN) / (FULL - WORN), 0, 1);

  // Look at every square at once: how each hole stands, and which patches need work most.
  function survey() {
    const { W, near, list, need, size } = T,
      sum = W.holes.map(() => new Float32Array(22));
    for (const k in need) {
      need[k].fill(0);
      size[k].fill(0);
    }
    for (const i of list) {
      const s = W.s[i],
        g = W.g[i];
      if (!LOSS[s]) continue;
      const a = sum[near[i]];
      a[s * 2] += grade(g);
      a[s * 2 + 1]++;
      need[WORK[s]][cellOf(i)] += Math.max(0, GOOD - g) * URGENT[s];
      size[WORK[s]][cellOf(i)] += URGENT[s];
    }
    W.holes.forEach((h, k) => {
      let v = 0,
        w = 0;
      for (const s of KINDS)
        if (sum[k][s * 2 + 1]) {
          v += (sum[k][s * 2] / sum[k][s * 2 + 1]) * SHARE[s];
          w += SHARE[s];
        }
      T.cond.set(h.id, w ? v / w : 0);
    });
    const L = GT.openHoles(W);
    T.all = L.length ? L.reduce((a, h) => a + (T.cond.get(h.id) || 0), 0) / L.length : 1;
  }
  const ready = W => {
    if (!T || T.W !== W || T.holes !== W.holes || T.rev !== W.rev) index(W);
    return T;
  };
  // How good the grass is, 0 to 1, on one hole and over the whole course.
  GT.condition = (W, hole) => {
    ready(W);
    const v = T.cond.get(hole.id);
    return v === undefined ? 1 : v;
  };
  GT.courseCondition = W => ready(W).all;

  /* ---------- wear ---------- */
  const chunks = new Map();
  let nextNews = 0;
  // Tell the picture about changed grass, but only where the colour is different enough to see, and one block at a time.
  function changed(i, was, now) {
    if (was >> 4 === now >> 4) return;
    const x = i % N,
      y = (i / N) | 0,
      k = (y >> 4) * 6 + (x >> 4);
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { x0: x, y0: y, x1: x, y1: y, n: 0 }));
    c.x0 = Math.min(c.x0, x);
    c.y0 = Math.min(c.y0, y);
    c.x1 = Math.max(c.x1, x);
    c.y1 = Math.max(c.y1, y);
    c.n++;
  }
  function tellPicture() {
    let top = null,
      key;
    for (const [k, c] of chunks)
      if (!top || c.n > top.n) {
        top = c;
        key = k;
      }
    if (!top) return;
    chunks.delete(key);
    GT.emit('turf', { x0: top.x0, y0: top.y0, x1: top.x1, y1: top.y1 });
  }
  const set = (W, i, v) => {
    const was = W.g[i];
    W.g[i] = v;
    changed(i, was, v);
  };

  const SWEEP = 9; // seconds to look at every square once
  const GROW = [0.9, 1.1, 1, 0.7],
    HARD = { park: 1, links: 0.95, desert: 1.1, mountain: 1.05 },
    UNSET = 1.4, // greens and tees where the hole and the markers are still in yesterday's place
    CLOSE = [0.75, 1, 1.45]; // how hard on the greens it is to cut them long, as usual, or short and fast
  function wear(dt, W) {
    const L = T.list,
      n = Math.min(400, Math.ceil((L.length * dt) / SWEEP));
    if (!L.length) return;
    const day = SWEEP / GT.DAY,
      dry = GT.dryness ? GT.dryness(W) : 0,
      wet = GT.sky && GT.sky.rain > 0.1;
    const all = GROW[GT.season()] * HARD[W.biome] * day * (wet ? 0.7 : 1),
      frost = GT.sky && GT.sky.kind === 'frost' ? 1.3 : 1,
      cut = (CLOSE[cutOf(W)] || 1) * airWear(W),
      sick = new Map((W.sick || []).map(q => [q.hole, q.v])),
      tough = [],
      parched = [];
    for (const s of KINDS) {
      tough[s] = GT.turfWear ? GT.turfWear(W, s) : 1;
      parched[s] = GT.turfThirst ? GT.turfThirst(W, s) : 1;
    }
    for (let k = 0; k < n; k++) {
      const i = L[T.at++];
      if (T.at >= L.length) {
        T.at = 0;
        traffic(W);
        survey();
      }
      const s = W.s[i],
        loss = LOSS[s];
      if (!loss) continue;
      const g = W.g[i],
        h = W.holes[T.near[i]],
        busy = h ? T.busy.get(h.id) || 0 : 0;
      // Weeds are tougher than grass, so the worse it gets the slower it goes. Sand does not care how dry it is.
      const thirst = s === SURF.SAND ? 1 : 1 + dry * (W.wet[i] ? 0 : 1.1 * parched[s]),
        rot = s === SURF.GREEN && h ? sick.get(h.id) || 0 : 0,
        close = s === SURF.GREEN ? cut : 1,
        still = h && h.setup !== GT.S.day && (s === SURF.GREEN || s === SURF.TEE) ? UNSET : 1,
        v = loss * all * tough[s] * close * still * (0.45 + 0.55 * Math.min(1.8, busy / 24)) * thirst * frost * (0.2 + (0.8 * g) / 230),
        less = Math.floor(v + rot * 40 * day + GT.R());
      if (less) set(W, i, Math.max(20, g - less));
    }
  }
  // How many people a day play each hole lately.
  function traffic(W) {
    for (const h of W.holes) {
      const n = h.play.n,
        was = T.plays.get(h.id),
        now = was === undefined ? 0 : ((n - was) / SWEEP) * GT.DAY;
      T.plays.set(h.id, n);
      T.busy.set(h.id, was === undefined ? 14 : GT.lerp(T.busy.get(h.id) || 0, now, 0.06));
    }
  }
  GT.on('thud', d => {
    const W = GT.W;
    if (!W || !GT.inside(d.x, d.y)) return;
    const i = GT.at(d.x, d.y);
    if (GT.SURFACES[W.s[i]].turf) set(W, i, Math.max(20, W.g[i] - 2));
  });

  /* ---------- hiring ---------- */
  const MOST = { green: 12, marshal: 6, cart: 6 };
  GT.hireWhyNot = function (kind) {
    const W = GT.W,
      K = GT.STAFF[kind];
    if (!K) return 'Nobody does that job.';
    if (kind === 'pro') return 'Golf pros are picked from the list of candidates.';
    if (K.star && W.stars < K.star && !GT.free()) return `Needs ${GT.plural(K.star, 'star')}.`;
    if (W.staff.filter(s => s.kind === kind).length >= MOST[kind]) return 'The tea hut is full. That is as many as you can have.';
    if (!GT.can(K.wage)) return 'You cannot pay another wage.';
    return null;
  };
  // who: one of GT.applicants. Without it somebody nobody knows anything about turns up.
  GT.hire = function (kind, who) {
    const why = GT.hireWhyNot(kind) || (who && !GT.can(who.wage) ? 'You cannot pay another wage.' : null);
    if (why) return { ok: false, why };
    const W = GT.W,
      p = GT.newPerson ? GT.newPerson(GT.R) : {},
      r = GT.R;
    const s = {
      id: W.nextId++,
      kind,
      name: p.name || GT.personName(r),
      look: uniform(kind, p.look),
      skill: Math.round(r.range(0.35, 0.6) * 100) / 100,
      wage: GT.STAFF[kind].wage,
      zone: 'all',
      first: 'any',
      since: GT.S.day,
    };
    if (who) {
      Object.assign(s, { name: who.name, look: uniform(kind, who.look), skill: who.skill, wage: who.wage, good: who.good, bad: who.bad });
      GT.applicantTaken(W, who.key);
    }
    W.staff.push(s);
    GT.crew.push(walkOn(W, s));
    GT.emit('hired', s);
    return { ok: true, staff: s };
  };
  const COAT = {
    green: { shirt: '#2f7d4f', legs: '#5b4a36', hat: 3, hatCol: '#d9c48a', pattern: 0 },
    marshal: { shirt: '#ffb52e', legs: '#33434d', hat: 1, hatCol: '#d43c2f', pattern: 0 },
    cart: { shirt: '#ff8fab', legs: '#f4f1e8', hat: 2, hatCol: '#ffffff', pattern: 1 },
  };
  const uniform = (kind, look) => Object.assign({ skin: GT.R.int(0, 5), hair: GT.R.int(0, 6), style: GT.R.int(0, 5) }, look, COAT[kind]);
  // Whoever goes is paid for the day they have worked.
  GT.fire = function (s) {
    const W = GT.W;
    if (!W.staff.includes(s)) return { ok: false, why: 'They have already gone.' };
    W.staff = W.staff.filter(q => q !== s);
    GT.crew = GT.crew.filter(c => c.staff !== s);
    if (s.since < GT.S.day || GT.S.tod > 9) GT.spend(s.wage, 'wages');
    GT.emit('fired', s);
    return { ok: true };
  };
  GT.zone = function (s, zone) {
    s.zone = zone === 'all' || !zone || !zone.length ? 'all' : zone.slice();
    const c = GT.crew.find(q => q.staff === s);
    if (c) {
      c.job = c.round = null;
      c.path = [];
    }
    return { ok: true };
  };
  GT.on('dropHole', h => {
    const W = GT.W;
    if (!W) return;
    for (const s of W.staff)
      if (s.zone !== 'all') {
        s.zone = s.zone.filter(id => id !== h.id);
        if (!s.zone.length) s.zone = 'all';
      }
  });
  // Practice makes better staff, and better staff ask for more, a little every week.
  GT.on('weekEnd', () => {
    for (const W of GT.S.sites)
      for (const s of W.staff) {
        if (s.kind === 'pro') continue;
        s.skill = Math.min(0.98, Math.round((s.skill + 0.025 * GT.trait(s, 'learn') * (1.1 - s.skill)) * 1000) / 1000);
        const fair = GT.STAFF[s.kind].wage * (0.9 + Math.max(0, s.skill - 0.45) * 0.8) * (0.9 + W.stars * 0.1) * GT.trait(s, 'wage');
        if (fair > s.wage) s.wage = Math.min(Math.round(fair), s.wage + 4);
      }
  });

  /* ---------- walking about ---------- */
  GT.crew = [];
  const home = W => {
    const b = W.builds.find(q => q.type === 'shed') || W.builds.find(q => q.type === 'club');
    return b ? GT.door(b) : { x: W.gate.x, y: W.gate.y - 1 };
  };
  const walkOn = (W, s) => {
    const p = home(W);
    return {
      staff: s,
      kind: s.kind,
      look: s.look,
      x: p.x + GT.R.range(-0.8, 0.8),
      y: Math.min(N - 0.6, p.y + GT.R.range(0, 0.8)),
      face: Math.PI / 2,
      pose: 'stand',
      t: 0,
      path: [],
      job: null,
      round: null,
      ride: 0,
      rest: GT.R.range(0, 2),
    };
  };
  let routes = 0; // finding a way is dear, so only one search a step
  const pose = (c, p) => {
    if (c.pose !== p) {
      c.pose = p;
      c.t = 0;
    }
  };
  // Set off for a place. False when there is no way there, and undefined when it is somebody else's turn to look for a way.
  function send(W, c, x, y) {
    if (GT.clearWay(W, c.x, c.y, x, y)) {
      c.path = [{ x, y }];
      return true;
    }
    if (routes > 0) return undefined;
    routes++;
    const p = GT.route(W, c.x, c.y, x, y);
    c.path = p || [];
    return !!p;
  }
  // One step along the path. True when there.
  function walk(W, c, dt, speed) {
    const p = c.path[0];
    if (!p) return true;
    const d = GT.dist(c.x, c.y, p.x, p.y),
      v = speed * GT.trait(c.staff, 'walk') * GT.walkSpeed(GT.surfAt(W, c.x, c.y)) * dt;
    if (d > 0.01) c.face = Math.atan2(p.y - c.y, p.x - c.x);
    if (d <= v) {
      c.x = p.x;
      c.y = p.y;
      c.path.shift();
    } else {
      c.x += ((p.x - c.x) / d) * v;
      c.y += ((p.y - c.y) / d) * v;
    }
    return !c.path.length;
  }
  const inZone = (s, id) => s.zone === 'all' || s.zone.includes(id);

  /* ---------- machines ---------- */
  // The best shed on the course sets what everyone mows with: 0 hand mowers, 1 a ride-on mower, 2 a full fleet.
  GT.mowers = W => W.builds.reduce((a, b) => (b.type === 'shed' ? Math.max(a, Math.min(2, b.lvl || 0)) : a), 0);
  const FASTER = [1, 1.4, 1.8], // how much quicker they mow, and how much quicker they get about
    SWIFTER = [1, 1.35, 1.6];

  /* ---------- greenkeepers ---------- */
  const REACH = 2.7, // squares worked around where they stand
    JOB = 2, // seconds each spot takes
    LEAST = 60, // a patch that needs less than this can wait
    TIRED = 26; // what a greenkeeper does first is done once the grass there is within this much of their best
  const FIRST = ['any', 'green', 'fairway', 'sand'];
  // What this greenkeeper sees to before anything else: 'any', 'green' (greens and tees), 'fairway', or 'sand' (bunkers and messes).
  GT.setFirst = function (s, v) {
    if (!FIRST.includes(v)) return { ok: false, why: 'Nobody knows that job.' };
    s.first = v;
    const c = GT.crew.find(q => q.staff === s);
    if (c && c.kind === 'green') {
      c.job = c.round = null;
      c.path = [];
    }
    return { ok: true };
  };
  const shedNear = (W, x, y) => W.builds.some(b => b.type === 'shed' && GT.dist(b.x + 1, b.y + 1, x, y) < 24);
  const best = s => Math.round(212 + 34 * s.skill); // the best grass this greenkeeper can grow
  const unreachable = new WeakSet(); // messes nobody can walk to

  // What to do next. The morning round comes before worn grass, unless this person has been told to see to something else first.
  function findWork(W, c) {
    const first = c.staff.first || 'any';
    if (first === 'fairway') return worstPatch(W, c, first) || morningRound(W, c) || fungus(W, c) || nearestMess(W, c) || worstPatch(W, c);
    if (first === 'sand') return nearestMess(W, c) || worstPatch(W, c, first) || morningRound(W, c) || fungus(W, c) || worstPatch(W, c);
    return morningRound(W, c) || fungus(W, c) || (first === 'green' && worstPatch(W, c, first)) || nearestMess(W, c) || worstPatch(W, c);
  }
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const holeNo = (W, h) => nth(W.holes.indexOf(h) + 1);
  const holeAt = (W, x, y) => (GT.inside(x, y) ? W.holes[T.near[GT.at(x, y)]] : undefined);

  function nearestMess(W, c) {
    if (GT.isScared(c.staff)) return null;
    let q = null,
      near = 1e9;
    for (const m of W.mess || []) {
      const d = GT.dist(c.x, c.y, m.x, m.y);
      if (d >= near || unreachable.has(m) || !messIn(W, c, m)) continue;
      if (GT.crew.some(o => o !== c && o.job && o.job.mess === m)) continue;
      near = d;
      q = m;
    }
    return (
      q && { kind: 'clean', text: q.kind === 'poo' ? 'Clearing up after the geese' : 'Filling in a gopher hole', mess: q, x: q.x, y: q.y, secs: JOB }
    );
  }
  // The patch that needs work most, with nearer ones counting for more. sort: only look at this sort of work.
  function worstPatch(W, c, sort) {
    const taken = new Set(GT.crew.map(q => q !== c && q.job && q.job.cell)),
      short = Math.max(0, GOOD - best(c.staff));
    let cell = -1,
      top = 0;
    for (let k = 0; k < CELLS * CELLS; k++) {
      const v = needAt(k, sort, short);
      if (v < LEAST || (sort && v < T.size[sort][k] * TIRED) || taken.has(k)) continue;
      const x = ((k % CELLS) + 0.5) * CELL,
        y = (Math.floor(k / CELLS) + 0.5) * CELL,
        near = v / (3 + GT.dist(c.x, c.y, x, y) * 0.35);
      if (near <= top || (c.staff.zone !== 'all' && !cellZone(W, c, k))) continue;
      top = near;
      cell = k;
    }
    if (cell < 0) return null;
    const p = spotIn(W, cell, sort);
    if (p) return { ...nameWork(W, p), cell, x: p.x, y: p.y, secs: JOB };
    forget(cell, 0);
    return null;
  }
  // What real greenkeepers would call the work at this spot.
  function nameWork(W, p) {
    const i = GT.at(p.x, p.y),
      s = W.s[i],
      no = holeNo(W, W.holes[T.near[i]]),
      worn = W.g[i] < 150;
    if (s === SURF.SAND) return { kind: 'rake', text: `Raking a bunker on the ${no}` };
    if (s === SURF.TEE) return worn ? { kind: 'mend', text: `Filling divots on the ${no} tee` } : { kind: 'mow', text: `Mowing the ${no} tee` };
    if (s === SURF.GREEN) {
      if (!W.wet[i] && GT.dryness && GT.dryness(W) > 0.45) return { kind: 'water', text: `Watering the ${no} green by hand` };
      return worn ? { kind: 'mend', text: `Mending pitch marks on the ${no}` } : { kind: 'mow', text: `Mowing the ${no} green` };
    }
    if (GT.season() === 2 && treesBy(W, p)) return { kind: 'leaves', text: `Clearing leaves on the ${no}` };
    return worn ? { kind: 'mend', text: `Filling divots on the ${no} fairway` } : { kind: 'mow', text: `Mowing the ${no} fairway` };
  }
  function treesBy(W, p) {
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (GT.inside(p.x + x, p.y + y) && W.o[GT.at(p.x + x, p.y + y)]) return true;
    return false;
  }
  // How much there is to do in a patch for somebody whose best is a little short of perfect.
  function needAt(k, sort, short) {
    if (sort) return Math.max(0, T.need[sort][k] - T.size[sort][k] * short);
    return needAt(k, 'green', short) + needAt(k, 'fairway', short) + needAt(k, 'sand', short);
  }
  function forget(cell, left) {
    for (const sort in T.need) T.need[sort][cell] *= left;
  }
  const messIn = (W, c, q) => {
    if (c.staff.zone === 'all') return true;
    const h = holeAt(W, q.x, q.y);
    return !!h && inZone(c.staff, h.id);
  };
  function cellZone(W, c, k) {
    return !!squareIn(k, i => {
      const h = W.holes[T.near[i]];
      return h && inZone(c.staff, h.id) ? 1 : 0;
    });
  }
  // The square of a patch with the highest value, or null when none is above zero.
  function squareIn(k, value) {
    const x0 = (k % CELLS) * CELL,
      y0 = Math.floor(k / CELLS) * CELL;
    let found = null,
      top = 0;
    for (let y = y0; y < y0 + CELL; y++)
      for (let x = x0; x < x0 + CELL; x++) {
        const v = value(y * N + x);
        if (v > top) {
          top = v;
          found = { x: x + 0.5, y: y + 0.5 };
        }
      }
    return found;
  }
  // Stand on the worst dry square of the patch, not in the pond beside it.
  const spotIn = (W, cell, sort) => squareIn(cell, i => (T.near[i] < 0 || (sort && WORK[W.s[i]] !== sort) ? 0 : 256 - W.g[i]));

  /* ---------- the morning round ---------- */
  // Every open hole is set up once a day: tee mown and its markers moved, bunkers raked, a new hole cut, the green mown.
  // A hole that has not been set up wears faster, because everyone walks on the same few squares as yesterday.
  const LATE = 13; // too late in the day to start setting up another hole
  const isSetUp = h => h.setup === GT.S.day;
  const busyHole = h => (GT.groups || []).some(q => q.h === h);
  function morningRound(W, c) {
    if (c.round) return nextStop(W, c);
    if (GT.S.tod > LATE || (W.event && W.event.state === 'live')) return null;
    let h = null,
      near = 1e9;
    for (const q of GT.openHoles(W)) {
      if (isSetUp(q) || !inZone(c.staff, q.id) || GT.crew.some(o => o !== c && o.round && o.round.hole === q)) continue;
      const d = GT.dist(c.x, c.y, q.tee.x, q.tee.y) + (busyHole(q) ? 40 : 0); // empty holes first
      if (d < near) {
        near = d;
        h = q;
      }
    }
    if (!h) return null;
    c.round = { hole: h, stops: stopsOn(W, h) };
    return nextStop(W, c);
  }
  function stopsOn(W, h) {
    const no = holeNo(W, h),
      cup = newSpot(W, h);
    return [
      { kind: 'mow', text: `Mowing the ${no} tee and moving the markers`, x: h.tee.x, y: h.tee.y, secs: 0.8 },
      ...bunkersOf(W, h).map(p => ({ kind: 'rake', text: `Raking a bunker on the ${no}`, x: p.x, y: p.y, secs: 0.6 })),
      { kind: 'hole', text: `Cutting a new hole on the ${no}`, x: cup.x, y: cup.y, secs: 1.2, hole: h, cup },
      { kind: 'mow', text: `Mowing the ${no} green`, x: h.pin.x, y: h.pin.y, secs: 1.2 },
    ];
  }
  function nextStop(W, c) {
    const { hole, stops } = c.round,
      stop = W.holes.includes(hole) && stops.shift();
    if (stop) return stop;
    if (stop === undefined) hole.setup = GT.S.day;
    c.round = null;
    return stop === undefined ? morningRound(W, c) : null;
  }
  // Another place for the hole on the same green, with grass all round it, not too near the old one. The hole keeps its par.
  function newSpot(W, h) {
    const L = greenOf(W, h).filter(p => {
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (GT.surfAt(W, p.x + x, p.y + y) !== SURF.GREEN) return false; // prettier-ignore
      const len = GT.lineLength(GT.holeLine({ ...h, pin: p }));
      return len >= GT.MIN_LEN && GT.parFor(len) === h.par;
    });
    return GT.pickFlag(W, h, L) || h.pin;
  }
  // Every square of the green the flag stands on.
  function greenOf(W, h) {
    const start = GT.at(h.pin.x, h.pin.y),
      seen = new Set([start]),
      out = [];
    if (W.s[start] !== SURF.GREEN) return out;
    for (const i of seen) {
      out.push({ x: (i % N) + 0.5, y: Math.floor(i / N) + 0.5 });
      for (const j of [i - 1, i + 1, i - N, i + N]) if (seen.size < 150 && j >= 0 && j < N * N && W.s[j] === SURF.GREEN) seen.add(j);
    }
    return out;
  }
  // One standing place for each bunker of a hole.
  function bunkersOf(W, h) {
    const k = W.holes.indexOf(h);
    if (T.sand[k]) return T.sand[k];
    const out = (T.sand[k] = []);
    for (const i of T.list) {
      if (T.near[i] !== k || W.s[i] !== SURF.SAND) continue;
      const p = { x: (i % N) + 0.5, y: Math.floor(i / N) + 0.5 };
      if (out.length < 6 && !out.some(q => GT.dist(p.x, p.y, q.x, q.y) < 3.2)) out.push(p);
    }
    return out;
  }
  // The flag goes in its new place, unless somebody is playing the hole. The marks for the hole stay as they are.
  function cutHole(W, h, p) {
    if (busyHole(h) || GT.surfAt(W, p.x, p.y) !== SURF.GREEN) return;
    h.pin = { x: p.x, y: p.y };
    h.risk = p.risk || 0;
    h.line = GT.holeLine(h);
    h.len = GT.lineLength(h.line);
    GT.emit('pin', h);
  }
  // Before a tournament the greenkeepers have everything ready by dawn.
  GT.setUpAll = function (W) {
    if (!W.staff.some(s => s.kind === 'green')) return;
    ready(W);
    for (const h of GT.openHoles(W)) {
      if (isSetUp(h)) continue;
      cutHole(W, h, newSpot(W, h));
      h.setup = GT.S.day;
    }
    for (const c of GT.crew) c.round = null;
  };
  // How far today's work has got: [{key, name, done, of}].
  GT.careToday = function (W) {
    ready(W);
    const L = GT.openHoles(W),
      set = L.filter(isSetUp),
      sand = list => list.reduce((a, h) => a + bunkersOf(W, h).length, 0),
      out = [
        { key: 'hole', name: 'New holes cut', done: set.length, of: L.length },
        { key: 'green', name: 'Greens mown', done: set.length, of: L.length },
      ];
    if (sand(L)) out.push({ key: 'sand', name: 'Bunkers raked', done: sand(set), of: sand(L) });
    out.push({ key: 'fairway', name: 'Fairways mown this week', done: L.filter(h => mownLately(W, h)).length, of: L.length });
    return out;
  };
  // What is still to do, by name: [{key, name, n: how many, holes: their numbers}]. By the evening it is what was left undone.
  GT.careLeft = function (W) {
    ready(W);
    const L = GT.openHoles(W),
      no = list => list.map(h => W.holes.indexOf(h) + 1),
      late = L.filter(h => !isSetUp(h)),
      long = L.filter(h => !mownLately(W, h)),
      sand = late.filter(h => bunkersOf(W, h).length),
      sick = (W.sick || []).map(q => W.holes.find(h => h.id === q.hole)).filter(Boolean),
      worn = L.filter(h => GT.condition(W, h) < 0.5),
      mess = (W.mess || []).length,
      out = [];
    if (late.length) out.push({ key: 'hole', name: 'Greens not mown, and no new hole cut', n: late.length, holes: no(late) });
    if (sand.length) out.push({ key: 'sand', name: 'Bunkers not raked', n: sand.reduce((a, h) => a + bunkersOf(W, h).length, 0), holes: no(sand) });
    if (long.length) out.push({ key: 'fairway', name: 'Fairways not mown for a week', n: long.length, holes: no(long) });
    if (worn.length) out.push({ key: 'worn', name: 'Holes where the grass is worn thin', n: worn.length, holes: no(worn) });
    if (sick.length) out.push({ key: 'sick', name: 'Fungus not treated', n: sick.length, holes: no(sick) });
    if (mess) out.push({ key: 'mess', name: 'Gopher holes and goose mess', n: mess, holes: [] });
    return out;
  };
  // How many more greenkeepers it would take to keep up, going by those who are here.
  GT.keepersShort = function (W) {
    const n = GT.openHoles(W).length,
      crew = W.staff.filter(s => s.kind === 'green').length,
      can = crew ? GT.greenPower(W) : 0,
      each = crew ? can / crew : 3.9 / HARD[W.biome];
    return { holes: n, crew, can, more: can >= n ? 0 : Math.max(1, Math.ceil((n - can) / each)) };
  };
  // W.mown holds the day each patch of grass was last worked on. A fairway counts as mown when most of its patches have been.
  function mownLately(W, h) {
    const cells = new Set(),
      k = W.holes.indexOf(h);
    for (const i of T.list) if (T.near[i] === k && W.s[i] === SURF.FAIRWAY) cells.add(cellOf(i));
    const done = [...cells].filter(q => W.mown && W.mown[q] > GT.S.day - 7).length;
    return done >= cells.size * 0.6;
  }
  function noteMown(W, c) {
    W.mown = W.mown || {};
    for (const x of [-REACH, 0, REACH])
      for (const y of [-REACH, 0, REACH]) if (GT.inside(c.x + x, c.y + y)) W.mown[cellOf(GT.at(c.x + x, c.y + y))] = GT.S.day;
  }

  /* ---------- doing the job ---------- */
  // Machines help with grass. Bunkers are raked by hand.
  function mend(W, c, dt) {
    const s = c.staff,
      here = WORK[GT.surfAt(W, c.x, c.y)] || 'fairway',
      power = ((17 + 18 * s.skill) * (shedNear(W, c.x, c.y) ? 1.3 : 1) * GT.turfWork(W) * GT.knack(s, here) * GT.trait(s, 'work') * GT.trait(s, here === 'sand' ? 'sand' : 'grass') * dt) / JOB,
      mown = power * FASTER[GT.mowers(W)],
      top = best(s);
    GT.practise(s, here, dt);
    for (let y = Math.max(0, Math.floor(c.y - REACH)); y <= Math.min(N - 1, c.y + REACH); y++)
      for (let x = Math.max(0, Math.floor(c.x - REACH)); x <= Math.min(N - 1, c.x + REACH); x++) {
        const i = y * N + x;
        if (T.near[i] < 0 || W.g[i] >= top || GT.dist(x + 0.5, y + 0.5, c.x, c.y) > REACH) continue;
        set(W, i, Math.min(top, W.g[i] + Math.floor((W.s[i] === SURF.SAND ? power : mown) + GT.R())));
      }
  }
  // Pick the next job and set off, on the mower if it is mowing or clearing leaves, and otherwise on foot.
  function takeJob(W, c) {
    const job = findWork(W, c);
    if (!job) {
      pose(c, 'stand');
      c.ride = 0;
      c.rest = 1.5;
      return;
    }
    const way = send(W, c, job.x, job.y);
    if (!way) {
      if (way === false) giveUp(job);
      else if (c.round) c.round.stops.unshift(job);
      c.rest = 0.2;
      return;
    }
    c.job = job;
    c.left = job.secs;
    c.ride = job.kind === 'mow' || job.kind === 'leaves' ? GT.mowers(W) : 0;
    pose(c, c.ride ? 'drive' : 'walk');
  }
  // There is no way to get there.
  function giveUp(job) {
    if (job.mess) unreachable.add(job.mess);
    else if (job.sick) job.sick.lost = true;
    else if (job.cell !== undefined) forget(job.cell, 0);
  }
  function green(dt, W, c) {
    if (c.rest > 0) {
      c.rest -= dt;
      return;
    }
    if (!c.job) return takeJob(W, c);
    if (c.path.length) {
      pose(c, c.ride ? 'drive' : 'walk');
      if (!walk(W, c, dt, 4.4 * SWIFTER[c.ride])) return;
    }
    if (c.ride && GT.surfAt(W, c.x, c.y) === SURF.SAND) c.ride = 0;
    pose(c, 'work');
    c.left -= dt * GT.trait(c.staff, 'work') * (c.job.kind === 'rake' ? GT.trait(c.staff, 'sand') : 1);
    mend(W, c, dt);
    if (c.left <= 0) finish(W, c);
  }
  function finish(W, c) {
    const job = c.job;
    c.job = null;
    noteMown(W, c);
    if (job.cup) cutHole(W, job.hole, job.cup);
    else if (job.sick) treat(W, c, job.sick);
    else if (job.cell !== undefined) forget(job.cell, 0.35);
    else if (job.mess) {
      W.mess = W.mess.filter(q => q !== job.mess);
      GT.emit('mess', { m: job.mess, gone: true });
    }
  }

  /* ---------- fungus ---------- */
  // Warm wet weather brings it, and short grass invites it. W.sick: [{hole, v}], v from 0 to 1. It gets worse until somebody treats it.
  function fungus(W, c) {
    for (const q of W.sick || []) {
      const h = W.holes.find(o => o.id === q.hole);
      if (!h || q.lost || !inZone(c.staff, h.id) || GT.crew.some(o => o !== c && o.job && o.job.sick === q)) continue;
      return { kind: 'treat', text: `Treating fungus on the ${holeNo(W, h)}`, sick: q, x: h.pin.x, y: h.pin.y, secs: 4 };
    }
    return null;
  }
  function treat(W, c, q) {
    q.v -= 0.12 + 0.2 * c.staff.skill;
    if (q.v <= 0) W.sick = W.sick.filter(o => o !== q);
  }
  function fungusOvernight(W) {
    const L = GT.openHoles(W),
      sky = GT.todaysWeather ? GT.todaysWeather(W) : { kind: 'sun', temp: 15 };
    W.sick = (W.sick || []).filter(q => W.holes.some(h => h.id === q.hole));
    for (const q of W.sick) {
      q.v = Math.min(1, q.v + 0.14);
      q.lost = false;
    }
    const wet = ['rain', 'storm', 'fog'].includes(sky.kind) || (GT.dryness && GT.dryness(W) < 0.02),
      spread = W.sick.some(q => q.v > 0.8) ? 0.25 : 0;
    if (L.length < 2 || W.sick.length >= L.length) return;
    if (!GT.R.chance(spread + (wet && sky.temp >= 13 ? 0.055 * [0.6, 1, 1.9][cutOf(W)] * (GT.turfSick ? GT.turfSick(W) : 1) : 0))) return;
    const h = GT.R.pick(L.filter(q => !W.sick.some(o => o.hole === q.id))),
      none = !W.staff.some(s => s.kind === 'green');
    W.sick.push({ hole: h.id, v: 0.3 });
    GT.tell(
      `Fungus has appeared on the ${holeNo(W, h)} green.${none ? ' There is nobody here to treat it.' : ' It needs a greenkeeper with a spray.'}`,
      'bad',
      h.pin,
    );
  }
  const cutOf = W => (W.cut === undefined ? 1 : W.cut);

  /* ---------- aeration ---------- */
  // Holes are punched in every green and filled with sand. Bumpy for two days, and the grass is tougher for two seasons.
  const HEAL = 2,
    LASTS = 14; // days
  const hoursNow = () => GT.S.day + GT.S.tod / 24;
  const airAge = W => (W.tined === undefined ? W.stats.days : GT.S.day - W.tined); // how long the greens have gone without
  GT.aerateCost = W => GT.costOf(120 * Math.max(1, W.holes.length));
  GT.healing = W => clamp(((W.healed === undefined ? -9 : W.healed) - hoursNow()) / HEAL, 0, 1);
  GT.aerateWhyNot = function (W) {
    const e = W.event,
      age = airAge(W);
    if (!W.holes.length) return 'There are no greens yet.';
    if (!W.staff.some(s => s.kind === 'green')) return 'You need a greenkeeper for that.';
    if (GT.healing(W) > 0) return 'The greens are still healing from the last time.';
    if (W.tined !== undefined && age < 7) return `It was done only ${GT.plural(age, 'day')} ago.`;
    if (e && (e.state === 'live' || (e.state !== 'done' && e.day - GT.S.day <= HEAL)))
      return 'There is a tournament too soon. The greens need two days to heal.';
    return GT.can(GT.aerateCost(W)) ? null : 'You cannot afford that yet.';
  };
  GT.aerate = function (W) {
    const why = GT.aerateWhyNot(W),
      cost = GT.aerateCost(W);
    if (why) return { ok: false, why, cost };
    GT.spend(cost, 'keep');
    W.tined = GT.S.day;
    W.healed = Math.round((hoursNow() + HEAL) * 100) / 100;
    GT.tell('The greens are full of small holes and sand. They will be bumpy for two days, and tougher for months.', 'info');
    GT.emit('aerate', W);
    return { ok: true, cost };
  };
  GT.airState = function (W) {
    const age = airAge(W),
      never = W.tined === undefined,
      ago = `${GT.plural(age, 'day')} ago`;
    if (GT.healing(W) > 0)
      return { key: 'healing', text: `The greens are healing. They should be smooth again by ${GT.DAYS[GT.weekday(Math.ceil(W.healed))]}.` };
    if (!never && age < LASTS) return { key: 'fine', text: `The greens were aerated ${ago}, and they wear more slowly for it.` };
    if (age < LASTS) return { key: 'fine', text: 'The greens are young and can breathe. They need nothing yet.' };
    const last = never ? 'The greens have never been aerated.' : `The greens were aerated ${ago}.`;
    if (age < GT.YEAR) return { key: 'soon', text: `${last} It should be done within ${GT.plural(GT.YEAR - age, 'day')}.` };
    return { key: 'due', text: `${last} They are packed hard and wear faster every week.` };
  };
  // How fast greens wear because of it, against 1.
  function airWear(W) {
    const age = airAge(W);
    if (age > GT.YEAR) return 1 + Math.min(0.35, (0.35 * (age - GT.YEAR)) / GT.YEAR);
    return W.tined === undefined || age >= LASTS ? 1 : 0.75 + (0.25 * age) / LASTS;
  }
  GT.on('dayStart', () => {
    const W = GT.W;
    if (!W) return;
    for (const c of GT.crew) c.round = null;
    for (const k in W.mown || {}) if (W.mown[k] < GT.S.day - 7) delete W.mown[k];
    fungusOvernight(W);
  });

  // What somebody is doing, for anyone who asks.
  GT.jobText = function (c) {
    if (c.pose === 'sit') return 'Finished for the day';
    if (c.kind === 'green') return c.job ? c.job.text : 'Looking for something to mow';
    if (c.kind === 'marshal') return c.job ? 'Seeing off a goose' : c.pose === 'wave' ? 'Hurrying a slow group along' : 'Keeping an eye on things';
    if (c.kind === 'cart') return c.job ? 'Taking a drink to somebody thirsty' : 'Driving round with cold drinks';
    return GT.lessonOf && GT.lessonOf(c.staff) ? 'Giving a lesson' : 'Waiting for a pupil';
  };

  /* ---------- marshals ---------- */
  // Stands by the slowest group until it moves. golfers.js asks GT.hurry(group) how much faster a group plays.
  const SEEN = 9;
  GT.hurry = function (group) {
    const p = group.players && group.players[0];
    if (!p) return 1;
    for (const c of GT.crew) if (c.kind === 'marshal' && c.pose !== 'sit' && GT.dist(c.x, c.y, p.x, p.y) < SEEN) return 1 + (0.2 + c.staff.skill * 0.25) * GT.trait(c.staff, 'hurry');
    return 1;
  };
  function marshal(dt, W, c) {
    if (c.path.length) {
      pose(c, 'walk');
      if (!walk(W, c, dt, 5)) return;
    }
    const j = c.job;
    if (j && j.goose) {
      if (GT.dist(c.x, c.y, j.goose.x, j.goose.y) < 3 && GT.scare) GT.scare(j.goose, c.x, c.y);
      c.job = null;
      pose(c, 'wave');
      c.rest = 1;
    }
    if (c.rest > 0) {
      c.rest -= dt;
      return;
    }
    const goose = (GT.isScared(c.staff) ? [] : GT.beasts || [])
      .filter(b => b.kind === 'goose' && b.pose !== 'fly' && zoneAt(W, c, b.x, b.y))
      .sort((a, b) => GT.dist(a.x, a.y, c.x, c.y) - GT.dist(b.x, b.y, c.x, c.y))[0];
    if (goose && GT.scare && send(W, c, goose.x, goose.y)) {
      c.job = { goose };
      return;
    }
    let slow = null,
      top = 3;
    for (const g of GT.groups || []) {
      const p = g.players && g.players[0];
      if (!p || g.kind === 'pro' || !(g.waited > 0)) continue;
      if (!zoneAt(W, c, p.x, p.y)) continue;
      const s = (g.wait || g.waited) - GT.dist(p.x, p.y, c.x, c.y) * 0.1;
      if (s > top) {
        top = s;
        slow = p;
      }
    }
    if (slow) {
      if (GT.dist(slow.x, slow.y, c.x, c.y) > 4) send(W, c, slow.x + 1, slow.y + 1);
      else {
        pose(c, 'wave');
        c.face = Math.atan2(slow.y - c.y, slow.x - c.x);
      }
      c.rest = 1.5;
      return;
    }
    stroll(W, c);
    c.rest = GT.R.range(2, 5);
  }
  const zoneAt = (W, c, x, y) => {
    if (c.staff.zone === 'all') return true;
    const h = GT.inside(x, y) && W.holes[T.near[GT.at(x, y)]];
    return !!h && inZone(c.staff, h.id);
  };
  // Off to somewhere on one of their holes, to be seen.
  function stroll(W, c) {
    const L = W.holes.filter(h => !h.wrong && inZone(c.staff, h.id));
    pose(c, c.kind === 'cart' ? 'drive' : 'look');
    if (!L.length) return;
    const h = GT.R.pick(L),
      p = GT.R.chance(0.6) ? h.tee : h.line[h.line.length >> 1];
    send(W, c, clamp(p.x + GT.R.range(-2, 2), 1, N - 1), clamp(p.y + GT.R.range(-2, 2), 1, N - 1));
  }

  /* ---------- drinks carts ---------- */
  const DRINK = 5;
  function cart(dt, W, c) {
    pose(c, 'drive');
    if (c.path.length && !walk(W, c, dt, 6.5)) return;
    if (c.rest > 0) {
      c.rest -= dt;
      return;
    }
    const g = c.job && c.job.golfer;
    c.job = null;
    if (g && (GT.golfers || []).includes(g) && GT.dist(g.x, g.y, c.x, c.y) < 4) {
      sell(W, c, g);
      c.rest = 0.8;
      return;
    }
    let best = null,
      top = 0;
    for (const p of GT.golfers || []) {
      const q = p.need;
      if (!q || p.kind === 'pro' || ['range', 'family', 'junior', 'sim', 'guest'].includes(p.kind) || !zoneAt(W, c, p.x, p.y)) continue;
      const s = Math.max(q.drink || 0, (q.food || 0) * 0.7) - 30 - GT.dist(p.x, p.y, c.x, c.y) * 0.7;
      if (s > top) {
        top = s;
        best = p;
      }
    }
    if (best && send(W, c, best.x, best.y)) {
      c.job = { golfer: best };
      return;
    }
    stroll(W, c);
    c.rest = GT.R.range(1.5, 4);
  }
  function sell(W, c, g) {
    const sum = DRINK * W.food * (0.8 + c.staff.skill * 0.6) * GT.trait(c.staff, 'sale');
    if (GT.R() < clamp((W.food - 1.3) * 0.7, 0, 0.8)) return;
    GT.earn(sum, 'food');
    g.spent = (g.spent || 0) + sum;
    g.need.drink = Math.max(0, (g.need.drink || 0) - 70);
    g.need.food = Math.max(0, (g.need.food || 0) - 25);
    g.need.rest = Math.max(0, (g.need.rest || 0) - 10);
    if (GT.feel && GT.THOUGHTS && GT.THOUGHTS.cart) GT.feel(g, 'cart');
    else {
      g.mood = Math.min(100, (g.mood || 0) + 2);
      g.say = { kind: 'drink', until: GT.S.played + 2 };
    }
  }

  /* ---------- golf pros ---------- */
  // The building that covers a point, if there is one. Bays and lesson rooms are inside, and the only way in is by the door.
  const under = (W, x, y) =>
    GT.surfAt(W, x, y) !== SURF.FLOOR
      ? undefined
      : W.builds.find(b => {
          const [w, d] = GT.footprint(b);
          return x >= b.x && x < b.x + w && y >= b.y && y < b.y + d;
        });
  // Set off for a place that may be indoors, from a place that may be indoors.
  function sendInside(W, c, p) {
    const here = under(W, c.x, c.y),
      there = under(W, p.x, p.y);
    if (here && here === there) c.path = [{ x: p.x, y: p.y }];
    else {
      const a = here ? GT.door(here) : c,
        b = there ? GT.door(there) : p,
        way = GT.clearWay(W, a.x, a.y, b.x, b.y) ? [{ x: b.x, y: b.y }] : GT.route(W, a.x, a.y, b.x, b.y);
      if (!way) return false;
      c.path = [...(here ? [a] : []), ...way, ...(there ? [{ x: p.x, y: p.y }] : [])];
    }
    return true;
  }
  // pros.js says where each one should be: beside a pupil, or outside the shop. They look about, and wave now and then.
  function pro(dt, W, c) {
    if (c.path.length) {
      pose(c, 'walk');
      if (!walk(W, c, dt, 4.6)) return;
    }
    if (c.rest > 0) {
      c.rest -= dt;
      if (c.at && c.at.face !== undefined && c.pose !== 'walk') c.face = c.at.face;
      return;
    }
    const p = GT.proPost && GT.proPost(W, c.staff);
    c.rest = 0.5;
    if (!p) return pose(c, 'look');
    c.at = p;
    if (GT.dist(c.x, c.y, p.x, p.y) > 0.4 && sendInside(W, c, p)) {
      c.rest = 0;
      return;
    }
    pose(c, c.pose === 'wave' && c.t < 1.5 ? 'wave' : GT.R() < 0.05 ? 'wave' : 'look');
  }
  // A pro who is away on a course is not here to be seen. Pros are hired elsewhere, so new ones are noticed here.
  function musterPros(W) {
    GT.crew = GT.crew.filter(c => W.staff.includes(c.staff) && !c.staff.away);
    for (const s of W.staff) if ((s.kind === 'pro' || s.kind === 'green') && !s.away && !GT.crew.some(c => c.staff === s)) GT.crew.push(walkOn(W, s));
  }

  /* ---------- everything, each step ---------- */
  const DO = { green, marshal, cart, pro },
    UP = 6,
    DOWN = 19.6;
  function crewStep(dt, W) {
    routes = 0;
    const off = GT.S.tod < UP || GT.S.tod > DOWN;
    for (const c of GT.crew) {
      c.t += dt;
      if (!off && !(GT.startsAt(c.staff) > GT.S.tod)) {
        (DO[c.kind] || pro)(dt, W, c);
        continue;
      }
      if (c.path.length && !c.job) {
        pose(c, c.kind === 'cart' || c.ride ? 'drive' : 'walk');
        walk(W, c, dt, 5);
        continue;
      }
      c.job = null;
      const p = home(W);
      if (GT.dist(c.x, c.y, p.x, p.y) > 3) send(W, c, p.x + ((c.staff.id % 3) - 1) * 0.8, p.y + 0.2);
      else {
        pose(c, c.kind === 'cart' ? 'drive' : 'sit');
        c.ride = 0;
      }
    }
  }
  // How many holes the greenkeepers can keep in good order, for anyone who wants to know before the grass tells them.
  GT.greenPower = W =>
    (W.staff.filter(s => s.kind === 'green').reduce((a, s) => a + (2.6 + s.skill * 3) * GT.traitPower(s), 0) * GT.turfWork(W) * [1, 1.25, 1.5][GT.mowers(W)]) / HARD[W.biome];

  let fresh = 0;
  GT.systems.push({
    name: 'staff',
    step(dt, W) {
      if (!T || T.W !== W || T.rev !== W.rev || T.holes !== W.holes) {
        fresh -= dt;
        if (!T || T.W !== W || T.holes !== W.holes || fresh <= 0) {
          index(W);
          fresh = 0.6;
        }
      }
      wear(dt, W);
      crewStep(dt, W);
      nextNews -= dt;
      if (nextNews <= 0) {
        nextNews = 1;
        tellPicture();
        musterPros(W);
      }
    },
    reset(W) {
      T = null;
      chunks.clear();
      index(W);
      GT.crew = W.staff.filter(s => !s.away).map(s => walkOn(W, s));
    },
  });
})();
