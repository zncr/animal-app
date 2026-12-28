/* One match: running, jumping, hitting, serving and the score. Knows nothing about screens. */
{
  const BM = globalThis.BM, C = BM.COURT;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const SHOULDER = 1.1, SWEET = 0.88, SMASH = 1.85, JUMP_G = 9.81, RUN_UP = 24, BRAKE = 15, MOON = 7, METEOR = { wind: 0, drag: 0.72 };
  BM.SHOULDER = SHOULDER;
  // Stamina: a rally costs nothing at first and more the longer it goes on. Most of what is missing comes back after the point.
  const FRESH = 1.5, WEARY = 3.5, DRAIN = 0.125, REST = 0.65, SLOWEST = 0.48, FINE = 0.9;
  // A sprint: how much faster it is, what each second of it costs, the least stamina it can start with, and how much harder they push off and stop.
  const SPRINT = 1.35, COST = 0.4, PUFFED = 0.12, BURST = 1.8;
  // Barriers: how far a player's middle can go, and the speed at which a bump becomes a crash.
  const EDGE = { x: C.halfWidth + C.barrier - 0.3, z: C.halfLength + C.barrier - 0.3 }, CRASH = 2.6; BM.EDGE = EDGE;

  BM.Match = class {
    constructor({ you = 'fox', foe = 'panda', level = 0, seed = Date.now(), score = [0, 0], server = 0, stats, venue = 'hall', meters = [0.3, level > 0 ? 0.3 : 0], energy = [1, 1], duo = false } = {}) {
      this.duo = duo; // two people, with no computer player
      this.setup = { you, foe, level, venue }; this.venue = BM.VENUES[venue]; this.air = { wind: 0, drag: this.venue.drag };
      this.level = BM.level(level); this.random = BM.random(seed | 0);
      this.score = [...score]; this.server = server;
      this.time = 0; this.rest = 0; this.events = []; this.shot = 0; this.hits = 0;
      this.stats = stats || { longest: 0, smashes: [0, 0], fastest: [0, 0] };
      this.players = [this.player(0, you), this.player(1, foe)]; this.players.forEach((p, i) => { p.meter = meters[i]; p.energy = p.goal = energy[i]; }); this.began = 0;
      this.brain = duo ? { tick() {} } : new BM.Brain(this, this.players[1], this.level);
      this.shuttle = { x: 0, y: 1, z: 0, path: null, i: 0, last: null };
      this.mark = null;
      this.toServe(true);
    }

    player(id, animal) {
      const a = BM.ANIMALS[animal], side = id ? -1 : 1, human = !id || this.duo, slow = human ? 1 : this.level.speed;
      return { id, side, animal, a, human, mark: null, x: 0, y: 0, z: side * 3.4, vx: 0, vy: 0, vz: 0, tx: 0, tz: side * 3.4,
        speed: (3.7 + 2 * a.speed) * slow, leap: Math.sqrt(2 * JUMP_G * (0.38 + 0.5 * a.jump)), reach: a.reach, tired: 0, swing: null, wait: null, chose: false, dash: false,
        meter: 0, armed: '', timed: '', left: 0, stun: 0, sky: null, energy: 1, goal: 1 };
    }
    /* How fast a player can run now. Tired legs are slower, except in a sprint. */
    quick(p) { return p.dash ? p.speed * (p.timed === 'cheetah' ? 1 : SPRINT) : p.speed * (SLOWEST + (1 - SLOWEST) * Math.min(1, p.energy / FINE)); }

    // `mark` is where a person should meet the shuttle: this.mark is yours, and in a two-player match each player has one.
    get mark() { return this.players[0].mark; }
    set mark(v) { this.players.forEach(p => { p.mark = v; }); }
    emit(type, data = {}) { this.events.push({ type, ...data }); }
    normal() { return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random()); }

    /* --- before the rally --- */
    toServe(now) {
      this.state = 'serve'; this.since = this.time; this.hits = 0; this.mark = null; this.blow();
      const s = this.players[this.server], r = this.players[1 - this.server], x = BM.serveX(s.side, this.score[this.server]);
      this.box = -x; // the receiver's half: the sign of x that a serve must land on
      s.tx = x * 0.75; s.tz = s.side * 2.5; r.tx = -x * 1.15; r.tz = r.side * 3.7;
      for (const p of this.players) { p.wait = p.sky = null; p.stun = 0; if (now) { p.x = p.tx; p.z = p.tz; } }
      this.shuttle.path = null; this.shuttle.last = null;
      this.emit('serve', { who: this.server });
    }
    get ready() { const s = this.players[this.server]; return this.state === 'serve' && Math.hypot(s.x - s.tx, s.z - s.tz) < 0.2; }

    serve(p, aim) {
      const from = this.held(p), deep = Math.abs(aim.z) > 4.3, fine = 0.12 * (1.5 - p.a.control);
      const to = { x: this.box * clamp(Math.abs(aim.x * this.box > 0 ? aim.x : 0.4), 0.3, C.halfWidth - 0.3) + this.normal() * fine,
        z: -p.side * (clamp(Math.abs(aim.z), C.shortLine + 0.32, C.halfLength - 0.45) + this.normal() * fine) };
      this.state = 'rally'; this.began = this.time; this.players.forEach(o => { o.energy = o.goal; });
      const clear = p.human ? 0.12 : 0.4 - 0.28 * this.level.d; // low and flat; early opponents give it a little more air
      this.launch(p, from, this.solve(from, to, t => BM.flat(from, t, clear, this.air), 1), 'serve', 1, '', to);
    }

    /* A new breeze for every rally: a side and a strength. */
    blow() { const w = this.venue.wind; this.air.wind = w ? (this.random() < 0.5 ? -1 : 1) * w * (0.45 + 0.45 * this.random()) * (0.8 + 0.4 * this.level.d) : 0; }
    /* Finds a shot, aiming off to `allow` for all (1) or part of the wind. */
    solve(from, to, shot, allow, air = this.air) {
      const v = shot(to); if (!air.wind) return v;
      const path = BM.fly(from, v, air); return path.net ? v : shot({ x: to.x - (path.end.x - to.x) * allow, z: to.z });
    }
    held(p) { return { x: p.x + p.side * 0.32, y: 1.05 + p.y, z: p.z - p.side * 0.42 }; }

    /* --- what a player can do --- */
    move(p, x, z, sprint = false) {
      const wasX = p.tx, wasZ = p.tz; p.chose = true;
      p.tx = clamp(x, -EDGE.x - 0.9, EDGE.x + 0.9); p.tz = p.side * clamp(p.side * z, 0.45, EDGE.z + 0.9); // past the barrier means running into it
      if (this.state === 'serve') {
        if (p.id === this.server) { p.tx = BM.serveX(p.side, this.score[p.id]) * 0.75; p.tz = p.side * 2.5; return false; }
        p.tx = this.box * clamp(p.tx * this.box, 0.2, C.halfWidth); p.tz = p.side * clamp(p.side * p.tz, C.shortLine + 0.1, C.halfLength);
      }
      // A sprint lasts until they get there, and tapping about the same place again does not stop it.
      const on = this.state === 'rally' && p.energy > PUFFED && (sprint || (p.dash && Math.hypot(p.tx - wasX, p.tz - wasZ) < 0.7));
      const starts = on && !p.dash; p.dash = on;
      if (starts) {
        // Running faster, they can meet the shuttle sooner and higher, so the ring moves there and they run to it.
        const k = p.mark, near = k && this.shuttle.last !== p.id && Math.hypot(p.tx - k.x, p.tz - k.z) < 0.7, best = near && this.meet(p);
        if (best && best.y > k.y) { p.mark = best; p.tx = best.x; p.tz = best.z; }
        this.emit('sprint', { who: p.id });
      }
      return true;
    }

    jump(p, up = p.leap) {
      if (p.y > 0 || p.vy > 0 || this.state !== 'rally') return false;
      p.vy = up; this.emit('jump', { who: p.id }); return true;
    }

    /* How stretched the player is: under 1 is within reach of arm and racket. */
    stretch(p, s = this.shuttle) {
      if (p.side * s.z < 0.02) return 9;
      return Math.hypot(s.x - p.x, s.y - SHOULDER - p.y, s.z - p.z) / p.reach;
    }

    /* A swipe: 'up', 'down' or 'side', leaning left (-1), right (1) or neither (0). Nobody has to aim: the
     * spot is picked at the moment of contact. A little early is fine, as the racket waits for the shuttle. */
    swing(p, way, lean = 0) {
      if (this.state === 'serve') {
        if (this.server !== p.id || !this.ready) return false;
        const deep = way !== 'down', out = lean * this.box; // up is long and down is short; leaning picks the wide or the middle part of the box
        this.serve(p, { x: this.box * (out > 0 ? 1.8 + this.random() * 0.4 : out < 0 ? 0.4 + this.random() * 0.4 : 0.6 + this.random() * 1.5), z: -p.side * (deep ? 5.9 : 2.5) }); return true;
      }
      if (this.state !== 'rally' || this.shuttle.last === p.id || p.tired > 0 || p.sky) return false;
      p.wait = { way, lean, from: this.time, until: this.time + this.level.early };
      if (way === 'up') this.planLeap(p);
      this.trySwing(p); return true;
    }

    /* Swiping up jumps to meet the shuttle as high as possible, if it will be high enough to smash. */
    planLeap(p) {
      const { path, i } = this.shuttle, w = p.wait, rise = 0.85 * p.leap / JUMP_G, d = Math.hypot(p.tx - p.x, p.tz - p.z) || 1; let best = null;
      for (let n = i + 6; n < path.pts.length && (n - i) * BM.STEP < this.level.early + 0.1; n++) {
        const s = path.pts[n], t = (n - i) * BM.STEP, go = Math.min(1, this.quick(p) * 0.8 * t / d), up = Math.min(t, rise), y = p.leap * up - JUMP_G * up * up / 2;
        if (p.side * s.z < 0.1 || s.y < SMASH || s.y > SHOULDER + y + p.reach * 0.9) continue;
        if (Math.hypot(s.x - p.x - (p.tx - p.x) * go, s.z - p.z - (p.tz - p.z) * go) < 0.75 && (!best || s.y > best.y)) best = { y: s.y, n, t };
      }
      if (best) { w.n = best.n; w.leapAt = this.time + Math.max(0, best.t - rise); w.until = this.time + best.t + 0.15; }
      else if (this.stretch(p) <= 1 && this.shuttle.y > SMASH) this.jump(p);
    }

    /* Into the open court, or to the side the swipe leaned. Better control finds the lines. */
    place(p, way, lean) {
      const foe = this.players[1 - p.id], r = this.random, high = this.shuttle.y;
      const side = lean || (Math.abs(foe.x) > 0.35 ? -Math.sign(foe.x) : r() < 0.5 ? -1 : 1), x = side * (1.2 + 0.7 * p.a.control + (r() - 0.5) * 0.5);
      const depth = way === 'down' ? 1.25 + r() * 0.3 : way === 'up' && high > SMASH ? 4 + r() * 1.1 : Math.abs(foe.z) > 4.2 && high > 1.2 ? 3.6 : 5.8;
      return { x, z: -p.side * depth };
    }

    trySwing(p) {
      const s = this.shuttle, w = p.wait, lunge = this.level.lunge;
      if (w.leapAt && this.time >= w.leapAt) { w.leapAt = 0; this.jump(p); }
      if (w.n && s.i < w.n) return;
      const far = this.stretch(p), early = this.time - w.from - (w.n ? 0.25 : 0.05);
      if (far > 1 + lunge) {
        if (this.time > w.until) { p.wait = null; p.tired = 0.28; p.swing = { at: this.time, miss: true, x: p.x + p.side * 0.3, y: p.y + 1.9, z: p.z - p.side * 0.5 }; this.emit('miss', { who: p.id }); }
        return;
      }
      // Within a lunge: wait for a cleaner contact while the shuttle is still coming closer.
      if (far > 1 && this.closing(p, far)) return;
      let q = far <= SWEET ? 1 : far <= 1 ? 1 - 0.25 * (far - SWEET) / (1 - SWEET) : 0.68 - 0.22 * (far - 1) / lunge;
      let word = far <= SWEET ? 'Perfect' : far <= 1 ? 'Good' : 'Stretch';
      if (early > 0.1) { q -= Math.min(0.35, early * 0.8); word = q > 0.8 ? 'Good' : far > 1 ? 'Stretch' : 'Early'; }
      if (s.y < 0.4) { q -= 0.15; word = 'Late'; }
      this.strike(p, this.place(p, w.way, w.lean), clamp(q, 0.3, 1), word, 1, w.way === 'up' && s.y > SMASH);
    }

    closing(p, far) {
      const { path, i } = this.shuttle, next = path.pts[i + 3];
      if (!next) return false;
      const d = Math.hypot(next.x - p.x - p.vx * 0.025, next.y - SHOULDER - p.y, next.z - p.z - p.vz * 0.025) / p.reach;
      return d < far - 0.002;
    }

    /* The spot picks the shot: near the net is a drop, the middle is a flat drive, the back is a high
     * clear. A smash goes anywhere past the front. */
    strike(p, aim, q, word = '', power = 1, smash = p.y > 0.06 && this.shuttle.y > 1.95) {
      const s = this.shuttle, a = p.a, deep = Math.abs(aim.z);
      const from = { x: s.x, y: Math.max(0.12, s.y), z: p.side * Math.max(0.1, p.side * s.z) };
      // Picked up off the floor: 0 from waist height, 1 just above the ground. A soft shot gives the racket nothing to work with, so it matters most then.
      const low = clamp((1.05 - from.y) / 0.7, 0, 1) * (s.kind === 'drop' || s.kind === 'net' ? 1 : 0.3); if (word && low > 0.5) word = 'Too low';
      const spread = (0.1 + 0.62 * (1 - q) + 0.25 * low) * (1.55 - a.control) * (smash ? 1.7 : 1); // a smash is the riskier shot
      const slip = Math.abs(this.normal()) * (1 - q + 0.35 * low) * 0.34 * (1.5 - a.control);
      const to = { x: aim.x + this.normal() * spread * 0.8, z: -p.side * Math.max(0.35, deep + this.normal() * spread) }, air = p.sky ? METEOR : this.air; // a Moon jump smash cuts straight through the air
      const swerve = p.armed === 'fox' ? clamp(to.x, -2.2, 2.2) : null; // a trick shot starts out towards the other side
      if (swerve !== null) to.x = -(Math.abs(swerve) < 1 ? Math.sign(swerve || 1) * 1.2 : swerve);
      let kind, shot;
      if (s.heavy) { kind = 'lift'; word = word && 'Heavy!'; to.x = (this.random() - 0.5) * 1.6; to.z = -p.side * (2.9 + this.random() * 0.6); shot = t => BM.loft(from, t, 66, 0.3, air); }
      else if (smash && deep > 2.7) { kind = 'smash'; shot = t => BM.attack(from, t, (40 + 30 * a.power) * power * (0.72 + 0.28 * q), 0.07 - slip * 0.5, air); }
      else if (deep < 2.9) { kind = from.y < 1.4 && Math.abs(from.z) < 3 ? 'net' : 'drop'; shot = t => BM.attack(from, t, 22, 0.13 + 0.55 * low - slip, air); }
      else if (low > 0.2) { kind = 'lift'; to.z = -p.side * Math.min(Math.abs(to.z), 6 - 2.9 * low); shot = t => BM.loft(from, t, 58 + 9 * low, 0.3 - slip, air); } // short and high: easy to smash
      else if (deep < 4.9) { kind = 'drive'; shot = t => BM.attack(from, t, (20 + 9 * a.power) * power, 0.12 - slip, air); }
      else { kind = from.y < 1.4 ? 'lift' : 'clear'; shot = t => BM.loft(from, t, from.y < 1.4 ? 58 : 47, 0.3, air); }
      let v = this.solve(from, to, shot, 0.74, air);
      if (!s.heavy && this.random() < 0.6 * low * low * (1.4 - a.control)) v = { x: v.x * 0.2, y: 1.8 + this.random() * 1.4, z: -p.side * 1.6 }; // scooped off the floor, and it does not get over
      this.charge(p, word === 'Perfect' ? 0.1 : q > 0.7 ? 0.085 : 0.065);
      this.launch(p, from, v, kind, q, word, swerve === null ? to : { x: swerve, z: to.z }, swerve, air);
      p.swing.low = clamp((1 - from.y) / 0.6, 0, 1); p.tired += 0.3 * low; // getting back up from a lunge takes a moment
    }

    launch(p, from, v, kind, q, word, to = null, swerve = null, air = this.air) {
      const s = this.shuttle, foe = this.players[1 - p.id], kmh = Math.round(Math.hypot(v.x, v.y, v.z) * 3.6);
      s.path = BM.fly(from, v, air); s.i = 0; s.last = p.id; s.kind = kind; s.heavy = false; Object.assign(s, from);
      if (swerve !== null) this.bend(s.path, swerve);
      this.shot++; this.hits++; this.shotAt = this.time;
      p.wait = null; foe.wait = null; p.dash = false; p.tired = kind === 'smash' ? 0.42 : 0.2; p.chose = false; // a smash takes a moment to recover from
      p.swing = { at: this.time, kind, ...from };
      if (kind === 'smash') this.stats.fastest[p.id] = Math.max(this.stats.fastest[p.id], kmh);
      if (kind !== 'serve') this.release(p, foe);
      this.plan(foe);
      this.emit('hit', { who: p.id, kind, q, word, kmh, x: from.x, y: from.y, z: from.z, to });
    }

    /* Where and when a player should meet the shuttle: as high as they can comfortably reach and still
     * get there, or failing that wherever they come closest. */
    meet(p, delay = 0, top = SHOULDER + p.reach * 0.84) {
      const { path, i } = this.shuttle, pts = i < path.reveal ? path.decoy : path.pts; let best = null, least = null;
      for (let n = i + 2; n < pts.length; n += 2) {
        const s = pts[n], t = (n - i) * BM.STEP;
        if (p.side * s.z < 0.3 || s.y > top || s.y < 0.2) continue;
        const need = Math.max(0, Math.hypot(s.x - p.x, s.z - p.z) - 0.5) / this.quick(p) + 0.12, spare = t - delay - need;
        if (spare > 0 && (!best || s.y > best.y + 0.01)) best = { x: s.x, y: s.y, z: s.z, n, t };
        if (!least || spare > least.spare) least = { x: s.x, y: s.y, z: s.z, n, t, spare };
      }
      const m = best || least, end = pts[pts.length - 1];
      if (!m) return null;
      return { x: clamp(m.x, 0.15 - EDGE.x, EDGE.x - 0.15), y: m.y, z: p.side * clamp(p.side * m.z, 0.5, EDGE.z - 0.15), n: m.n, t: m.t, at: this.time + m.t, late: !best,
        out: !path.net && !BM.isIn(end.x, end.z, -p.side, this.hits === 1 ? this.box : 0) };
    }

    /* --- special moves (see BM.SPECIALS) --- */
    charge(p, by) { if (!p.armed && !p.timed) p.meter = Math.min(1, p.meter + by * (p.human ? 1 : this.level.special)); }
    special(p) {
      if (p.meter < 1 || (this.state !== 'rally' && this.state !== 'serve')) return false;
      const { lasts } = BM.SPECIALS[p.animal]; p.meter = 0;
      if (lasts) { p.timed = p.animal; p.left = lasts; } else p.armed = p.animal;
      if (p.timed === 'cheetah') p.speed *= p.human ? 2.4 : 1.6;
      if (p.timed === 'flamingo') p.reach *= 1.8;
      this.emit('special', { who: p.id, animal: p.animal });
      if (this.state === 'rally' && this.shuttle.last !== p.id) this.plan(p);
      return true;
    }
    // While your Cheetah time lasts the whole match runs at half speed, and you run more than twice as fast.
    get tempo() { return this.state === 'rally' && this.players.some(p => p.human && p.timed === 'cheetah') ? 0.5 : 1; }

    /* What an armed move does as its shot leaves the racket. */
    release(p, foe) {
      const move = p.armed; if (!move || (move === 'frog' && !p.snap) || (move === 'kangaroo' && !p.sky)) return;
      p.armed = ''; p.sky = null;
      if (move === 'panda') this.shuttle.heavy = true;
      if (move === 'elephant') foe.stun = foe.human ? 0.5 : 1;
      this.emit('move', { who: p.id, animal: move });
    }

    /* A shuttle is on its way to `p`: where to stand, and whether to go up to the moon for it. */
    plan(p) {
      this.mark = null; if (p.human) p.mark = this.meet(p, 0.38 * this.level.pace + 0.05);
      if (p.armed !== 'kangaroo') return;
      const { path, i } = this.shuttle, rise = 0.8 * MOON / JUMP_G, top = SHOULDER + p.reach * 0.8 + MOON * rise - JUMP_G * rise * rise / 2; let best = null;
      for (let n = i; n < path.pts.length; n++) {
        const s = path.pts[n], t = (n - i) * BM.STEP;
        if (p.side * s.z < 0.6 || p.side * s.z > C.halfLength || Math.abs(s.x) > C.halfWidth || s.y > top || s.y < 2.9 || t < rise + 0.05) continue;
        if (Math.hypot(s.x - p.x, s.z - p.z) / this.quick(p) + 0.15 < t && (!best || s.y > best.y)) best = { n, x: s.x, y: s.y, z: s.z, leapAt: this.time + t - rise };
      }
      p.sky = best; if (best) p.wait = null;
    }

    power(p, dt) {
      p.stun = Math.max(0, p.stun - dt);
      if (this.state !== 'rally') return;
      if (p.timed && (p.left -= dt) <= 0) { if (p.timed === 'cheetah') p.speed /= p.human ? 2.4 : 1.6; if (p.timed === 'flamingo') p.reach = p.a.reach; p.timed = ''; p.left = 0; }
      const s = this.shuttle; if (!s.path || s.last === p.id) return;
      if (p.sky) { // on the way up, and then the smash
        p.tx = p.sky.x; p.tz = p.side * Math.max(0.5, p.side * p.sky.z);
        if (p.sky.leapAt && this.time >= p.sky.leapAt) { p.sky.leapAt = 0; this.jump(p, MOON); }
        if (s.i >= p.sky.n) this.strike(p, this.place(p, 'up', 0), 1, p.human ? 'Moon jump!' : '', 1.25, true);
      } else if (p.armed === 'frog' && p.side * s.z > 0.6 && s.y < 2.4 && (s.y < 1.9 || p.side * s.z > 1.5)) {
        const end = s.path.end; if (!BM.isIn(end.x, end.z, -p.side, this.hits === 1 ? this.box : 0) || s.path.net === 'net') return; // lets a bad shot go
        p.snap = true; this.strike(p, this.place(p, s.y > SMASH ? 'up' : 'side', 0), 1, p.human ? 'Snap!' : '', 1, s.y > SMASH); p.snap = false; p.swing = { at: this.time, tongue: true, x: s.x, y: s.y, z: s.z };
      }
    }

    /* A trick shot looks as if it is going one way until `reveal`, then slides across to `x`. */
    bend(path, x) {
      const n = path.pts.length - 1, across = x - path.end.x, ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      if (path.net === 'net') return;
      path.decoy = path.pts; path.reveal = Math.round(n * 0.32); path.pts = path.pts.map((s, i) => ({ ...s, x: s.x + across * ease((i / n - 0.28) / 0.36) })); path.end = path.pts[n];
    }

    /* --- time --- */
    advance(dt) {
      this.rest = Math.min(this.rest + dt * this.tempo, 0.25);
      while (this.rest >= BM.STEP) { this.rest -= BM.STEP; this.tick(BM.STEP); }
    }

    tick(dt) {
      this.time += dt;
      if (this.state === 'over') { for (const p of this.players) this.run(p, dt); return; }
      this.brain.tick(dt);
      // After your shot you run back to the middle by yourself, unless you have tapped somewhere else since.
      const hitter = this.players[this.shuttle.last ?? 0];
      if (this.state === 'rally' && this.shuttle.last !== null && hitter.human && !hitter.chose && this.time - this.shotAt > 0.15) { hitter.tx = 0; hitter.tz = hitter.side * 3.5; }
      for (const p of this.players) { this.power(p, dt); this.tire(p, dt); this.run(p, dt); if (p.wait && this.state === 'rally') this.trySwing(p); }
      const s = this.shuttle;
      if (this.state === 'serve') Object.assign(s, this.held(this.players[this.server]));
      else if (s.path && s.i < s.path.pts.length - 1) {
        Object.assign(s, s.path.pts[++s.i]);
        if (s.i === s.path.reveal) { this.shownAt = this.time; const p = this.players[1 - s.last]; if (p.human) this.plan(p); }
        if (s.i === s.path.netAt) this.emit('net', { soft: s.path.net === 'cord' });
        if (s.i === s.path.pts.length - 1 && this.state === 'rally') this.land();
      }
      if (this.state === 'point' && this.time - this.since > 1.25) this.toServe();
    }

    tire(p, dt) {
      if (this.state === 'rally') p.energy = Math.max(0, p.energy - DRAIN * (1.45 - p.a.stamina) * clamp((this.time - this.began - FRESH) / WEARY, 0, 1) * dt);
      else p.energy = Math.min(p.goal, p.energy + dt); // getting their breath back
      if (p.dash) p.energy = Math.max(0, p.energy - COST * (1.45 - p.a.stamina) * dt);
    }
    /* Into the barrier at speed `v`: a nudge costs a little stamina, a crash costs more and leaves them dazed. */
    bump(p, v, sx, sz) {
      if (sx) p.tx = p.x - sx * 0.35; if (sz) p.tz = p.z - sz * 0.35;
      if (this.state === 'serve' || v < 0.5) return;
      const hard = v > CRASH, cost = hard ? 0.22 : 0.06; p.energy = Math.max(0, p.energy - cost); if (this.state !== 'rally') p.goal = Math.max(p.energy, p.goal - cost);
      if (hard) { p.stun = Math.max(p.stun, 0.75); p.wait = null; p.tx = p.x - sx * 0.35; p.tz = p.z - sz * 0.35; }
      this.emit('bump', { who: p.id, hard, x: p.x + sx * 0.3, z: p.z + sz * 0.3 });
    }

    run(p, dt) {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), air = p.y > 0;
      p.tired = Math.max(0, p.tired - dt); if (p.dash && (d < 0.2 || p.energy <= 0 || p.stun > 0 || this.state !== 'rally')) p.dash = false;
      const iced = this.players[1 - p.id].timed === 'penguin' && this.state === 'rally', grip = this.venue.grip * (iced ? p.human ? 0.3 : 0.17 : 1) * (p.timed === 'cheetah' ? 3 : 1);
      const top = p.stun > 0 ? 0 : this.quick(p) * (this.state === 'point' || this.state === 'serve' ? 0.7 : p.tired > 0 ? 0.5 : 1), v = Math.min(top, Math.sqrt(2 * BRAKE * (p.dash ? BURST : 1) * Math.sqrt(grip) * d));
      const wx = d > 0.02 ? dx / d * v : 0, wz = d > 0.02 ? dz / d * v : 0, ex = wx - p.vx, ez = wz - p.vz, e = Math.hypot(ex, ez), most = RUN_UP * (p.dash ? BURST : 1) * grip * (air ? 0.18 : 1) * dt, k = e > most ? most / e : 1;
      p.vx += ex * k; p.vz += ez * k; p.x += p.vx * dt; p.z += p.vz * dt;
      if (Math.abs(p.x) > EDGE.x) { const s = Math.sign(p.x), v = Math.abs(p.vx); p.x = s * EDGE.x; p.vx *= -0.3; this.bump(p, v, s, 0); }
      if (p.side * p.z > EDGE.z) { const v = Math.abs(p.vz); p.z = p.side * EDGE.z; p.vz *= -0.3; this.bump(p, v, 0, p.side); }
      if (p.side * p.z < 0.42) { p.z = p.side * 0.42; p.vz = 0; }
      if (p.vy || air) { p.vy -= JUMP_G * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
    }

    land() {
      const s = this.shuttle, by = s.last, side = this.players[by].side, service = this.hits === 1 ? this.box : 0;
      const good = !(s.path.net === 'net') && BM.isIn(s.x, s.z, side, service), winner = good ? by : 1 - by;
      const why = good ? (service ? 'ace' : s.kind === 'smash' ? 'smash' : 'winner') : s.path.net === 'net' ? 'net' : service ? 'fault' : s.z * side > 0 ? 'short' : 'out';
      if (why === 'smash') this.stats.smashes[by]++;
      this.stats.longest = Math.max(this.stats.longest, this.hits);
      this.score[winner]++; this.server = winner; this.since = this.time; this.mark = null; this.state = 'point';
      this.players.forEach(p => { p.wait = p.sky = null; p.goal = p.energy + (1 - p.energy) * REST; }); this.charge(this.players[1 - winner], 0.1); // a little help after losing a point
      const over = BM.hasWon(this.score[winner], this.score[1 - winner]);
      this.emit('point', { who: winner, why, by, x: s.x, z: s.z, hits: this.hits, over });
      if (over) { this.state = 'over'; this.winner = winner; this.emit('over', { who: winner }); }
    }

    /* Enough to pick the match up again at the next serve. */
    save() { return { ...this.setup, score: this.score, server: this.server, stats: this.stats, meters: this.players.map(p => p.armed || p.timed ? 1 : p.meter), energy: this.players.map(p => p.goal) }; }
  };
}
