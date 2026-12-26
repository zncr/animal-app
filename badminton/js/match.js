/* One match: running, jumping, hitting, serving and the score. Knows nothing about screens. */
{
  const BM = globalThis.BM, C = BM.COURT;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const SHOULDER = 1.1, SWEET = 0.88, JUMP_G = 9.81, RUN_UP = 24;
  BM.SHOULDER = SHOULDER;

  BM.Match = class {
    constructor({ you = 'fox', foe = 'panda', level = 0, seed = Date.now(), score = [0, 0], server = 0, stats } = {}) {
      this.setup = { you, foe, level };
      this.level = BM.level(level); this.random = BM.random(seed | 0);
      this.score = [...score]; this.server = server;
      this.time = 0; this.rest = 0; this.events = []; this.shot = 0; this.hits = 0;
      this.stats = stats || { longest: 0, smashes: [0, 0], fastest: [0, 0] };
      this.players = [this.player(0, you), this.player(1, foe)];
      this.brain = new BM.Brain(this, this.players[1], this.level);
      this.shuttle = { x: 0, y: 1, z: 0, path: null, i: 0, last: null };
      this.mark = null;
      this.toServe(true);
    }

    player(id, animal) {
      const a = BM.ANIMALS[animal], side = id ? -1 : 1, slow = id ? this.level.speed : 1;
      return { id, side, animal, a, x: 0, y: 0, z: side * 3.4, vx: 0, vy: 0, vz: 0, tx: 0, tz: side * 3.4,
        speed: (3.7 + 2 * a.speed) * slow, leap: Math.sqrt(2 * JUMP_G * (0.38 + 0.5 * a.jump)), reach: a.reach, tired: 0, swing: null, wait: null, idle: 0 };
    }

    emit(type, data = {}) { this.events.push({ type, ...data }); }
    normal() { return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random()); }

    /* --- before the rally --- */
    toServe(now) {
      this.state = 'serve'; this.since = this.time; this.hits = 0; this.mark = null;
      const s = this.players[this.server], r = this.players[1 - this.server], x = BM.serveX(s.side, this.score[this.server]);
      this.box = -x; // the receiver's half: the sign of x that a serve must land on
      s.tx = x * 0.75; s.tz = s.side * 2.5; r.tx = -x * 1.15; r.tz = r.side * 3.7;
      for (const p of this.players) { p.wait = null; if (now) { p.x = p.tx; p.z = p.tz; } }
      this.shuttle.path = null; this.shuttle.last = null;
      this.emit('serve', { who: this.server });
    }
    get ready() { const s = this.players[this.server]; return this.state === 'serve' && Math.hypot(s.x - s.tx, s.z - s.tz) < 0.2; }

    serve(p, aim) {
      const from = this.held(p), deep = Math.abs(aim.z) > 4.3, fine = 0.12 * (1.5 - p.a.control);
      const to = { x: this.box * clamp(Math.abs(aim.x * this.box > 0 ? aim.x : 0.4), 0.3, C.halfWidth - 0.3) + this.normal() * fine,
        z: -p.side * (clamp(Math.abs(aim.z), C.shortLine + 0.32, C.halfLength - 0.45) + this.normal() * fine) };
      this.state = 'rally';
      this.launch(p, from, deep ? BM.loft(from, to, 62) : BM.attack(from, to, 18, 0.1), 'serve', 1, '');
    }
    held(p) { return { x: p.x + p.side * 0.32, y: 1.05 + p.y, z: p.z - p.side * 0.42 }; }

    /* --- what a player can do --- */
    move(p, x, z) {
      p.idle = 0;
      p.tx = clamp(x, -C.halfWidth - 0.7, C.halfWidth + 0.7); p.tz = p.side * clamp(p.side * z, 0.45, C.halfLength + 0.8);
      if (this.state === 'serve') {
        if (p.id === this.server) { p.tx = BM.serveX(p.side, this.score[p.id]) * 0.75; p.tz = p.side * 2.5; return false; }
        p.tx = this.box * clamp(p.tx * this.box, 0.2, C.halfWidth); p.tz = p.side * clamp(p.side * p.tz, C.shortLine + 0.1, C.halfLength);
      }
      return true;
    }

    jump(p) {
      if (p.y > 0 || p.vy > 0 || this.state !== 'rally') return false;
      p.vy = p.leap; this.emit('jump', { who: p.id }); return true;
    }

    /* How stretched the player is: under 1 is within reach of arm and racket. */
    stretch(p, s = this.shuttle) {
      if (p.side * s.z < 0.02) return 9;
      return Math.hypot(s.x - p.x, s.y - SHOULDER - p.y, s.z - p.z) / p.reach;
    }

    /* A swing aimed at a spot. A little early is fine: the racket waits for the shuttle. */
    hit(p, x, z) {
      const aim = { x: clamp(x, -C.halfWidth, C.halfWidth), z: -p.side * clamp(-p.side * z, 0.7, C.halfLength) };
      if (this.state === 'serve') { if (this.server === p.id && this.ready) { this.serve(p, aim); return true; } return false; }
      if (this.state !== 'rally' || this.shuttle.last === p.id || p.tired > 0) return false;
      p.wait = { aim, from: this.time, until: this.time + this.level.early };
      this.trySwing(p); return true;
    }

    trySwing(p) {
      const s = this.shuttle, far = this.stretch(p), early = this.time - p.wait.from, lunge = this.level.lunge;
      if (far > 1 + lunge) {
        if (this.time > p.wait.until) { p.wait = null; p.tired = 0.28; p.swing = { at: this.time, miss: true, x: p.x + p.side * 0.3, y: p.y + 1.9, z: p.z - p.side * 0.5 }; this.emit('miss', { who: p.id }); }
        return;
      }
      // Within a lunge: wait for a cleaner contact while the shuttle is still coming closer.
      if (far > 1 && this.closing(p, far)) return;
      let q = far <= SWEET ? 1 : far <= 1 ? 1 - 0.25 * (far - SWEET) / (1 - SWEET) : 0.68 - 0.22 * (far - 1) / lunge;
      let word = far <= SWEET ? 'Perfect' : far <= 1 ? 'Good' : 'Stretch';
      if (early > 0.1) { q -= Math.min(0.35, early * 0.8); word = q > 0.8 ? 'Good' : far > 1 ? 'Stretch' : 'Early'; }
      if (s.y < 0.4) { q -= 0.15; word = 'Late'; }
      this.strike(p, p.wait.aim, clamp(q, 0.3, 1), word);
    }

    closing(p, far) {
      const { path, i } = this.shuttle, next = path.pts[i + 3];
      if (!next) return false;
      const d = Math.hypot(next.x - p.x - p.vx * 0.025, next.y - SHOULDER - p.y, next.z - p.z - p.vz * 0.025) / p.reach;
      return d < far - 0.002;
    }

    /* The spot picks the shot: near the net is a drop, the middle is a flat drive, the back is a high
     * clear. In the air, anything past the front is a smash. */
    strike(p, aim, q, word = '', power = 1) {
      const s = this.shuttle, a = p.a, deep = Math.abs(aim.z), up = p.y > 0.06 && s.y > 1.95;
      const from = { x: s.x, y: Math.max(0.12, s.y), z: p.side * Math.max(0.1, p.side * s.z) };
      const spread = (0.1 + 0.62 * (1 - q)) * (1.55 - a.control), slip = Math.abs(this.normal()) * (1 - q) * 0.34 * (1.5 - a.control);
      const to = { x: aim.x + this.normal() * spread * 0.8, z: -p.side * Math.max(0.35, deep + this.normal() * spread) };
      let kind, v;
      if (up && deep > 2.7) { kind = 'smash'; v = BM.attack(from, to, (40 + 30 * a.power) * power * (0.72 + 0.28 * q), 0.07 - slip * 0.5); }
      else if (deep < 2.9) { kind = from.y < 1.4 && Math.abs(from.z) < 3 ? 'net' : 'drop'; v = BM.attack(from, to, 22, 0.13 - slip); }
      else if (deep < 4.9) { kind = 'drive'; v = BM.attack(from, to, (20 + 9 * a.power) * power, 0.12 - slip); }
      else { kind = from.y < 1.4 ? 'lift' : 'clear'; v = BM.loft(from, to, from.y < 1.4 ? 58 : 47); }
      this.launch(p, from, v, kind, q, word);
    }

    launch(p, from, v, kind, q, word) {
      const s = this.shuttle, foe = this.players[1 - p.id], kmh = Math.round(Math.hypot(v.x, v.y, v.z) * 3.6);
      s.path = BM.fly(from, v); s.i = 0; s.last = p.id; s.kind = kind; Object.assign(s, from);
      this.shot++; this.hits++; this.shotAt = this.time;
      p.wait = null; foe.wait = null; p.tired = 0.2; p.idle = 0;
      p.swing = { at: this.time, kind, ...from };
      if (kind === 'smash') this.stats.fastest[p.id] = Math.max(this.stats.fastest[p.id], kmh);
      this.mark = p.id ? this.meet(foe, 0.38 * this.level.pace + 0.05) : null;
      this.emit('hit', { who: p.id, kind, q, word, kmh, x: from.x, y: from.y, z: from.z });
    }

    /* Where and when a player should meet the shuttle: as high as they can comfortably reach and still
     * get there, or failing that wherever they come closest. */
    meet(p, delay = 0, top = SHOULDER + p.reach * 0.84) {
      const { path, i } = this.shuttle; let best = null, least = null;
      for (let n = i + 2; n < path.pts.length; n += 2) {
        const s = path.pts[n], t = (n - i) * BM.STEP;
        if (p.side * s.z < 0.3 || s.y > top || s.y < 0.2) continue;
        const need = Math.max(0, Math.hypot(s.x - p.x, s.z - p.z) - 0.5) / p.speed + 0.12, spare = t - delay - need;
        if (spare > 0 && (!best || s.y > best.y + 0.01)) best = { x: s.x, y: s.y, z: s.z, n, t };
        if (!least || spare > least.spare) least = { x: s.x, y: s.y, z: s.z, n, t, spare };
      }
      const m = best || least, end = path.end;
      if (!m) return null;
      return { x: m.x, y: m.y, z: p.side * Math.max(0.5, p.side * m.z), n: m.n, t: m.t, at: this.time + m.t, late: !best,
        out: !path.net && !BM.isIn(end.x, end.z, -p.side, this.hits === 1 ? this.box : 0) };
    }

    /* --- time --- */
    advance(dt) {
      this.rest = Math.min(this.rest + dt, 0.25);
      while (this.rest >= BM.STEP) { this.rest -= BM.STEP; this.tick(BM.STEP); }
    }

    tick(dt) {
      this.time += dt;
      if (this.state === 'over') { for (const p of this.players) this.run(p, dt); return; }
      this.brain.tick(dt);
      const you = this.players[0];
      if (this.level.recentre && this.state === 'rally' && this.shuttle.last === 0) { you.idle += dt; if (you.idle > 0.35) { you.tx = 0; you.tz = 3.5; } }
      for (const p of this.players) { this.run(p, dt); if (p.wait && this.state === 'rally') this.trySwing(p); }
      const s = this.shuttle;
      if (this.state === 'serve') Object.assign(s, this.held(this.players[this.server]));
      else if (s.path && s.i < s.path.pts.length - 1) {
        Object.assign(s, s.path.pts[++s.i]);
        if (s.i === s.path.netAt) this.emit('net', { soft: s.path.net === 'cord' });
        if (s.i === s.path.pts.length - 1 && this.state === 'rally') this.land();
      }
      if (this.state === 'point' && this.time - this.since > 1.25) this.toServe();
    }

    run(p, dt) {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), air = p.y > 0;
      p.tired = Math.max(0, p.tired - dt);
      const top = p.speed * (this.state === 'point' || this.state === 'serve' ? 0.7 : p.tired > 0 ? 0.5 : 1), v = Math.min(top, Math.sqrt(2 * 15 * d));
      const wx = d > 0.02 ? dx / d * v : 0, wz = d > 0.02 ? dz / d * v : 0, ex = wx - p.vx, ez = wz - p.vz, e = Math.hypot(ex, ez), most = RUN_UP * (air ? 0.18 : 1) * dt, k = e > most ? most / e : 1;
      p.vx += ex * k; p.vz += ez * k; p.x += p.vx * dt; p.z += p.vz * dt;
      if (p.side * p.z < 0.42) { p.z = p.side * 0.42; p.vz = 0; }
      if (p.vy || air) { p.vy -= JUMP_G * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
    }

    land() {
      const s = this.shuttle, by = s.last, side = this.players[by].side, service = this.hits === 1 ? this.box : 0;
      const good = !(s.path.net === 'net') && BM.isIn(s.x, s.z, side, service), winner = good ? by : 1 - by;
      const why = good ? (service ? 'ace' : s.kind === 'smash' ? 'smash' : 'winner') : s.path.net === 'net' ? 'net' : service ? 'fault' : 'out';
      if (why === 'smash') this.stats.smashes[by]++;
      this.stats.longest = Math.max(this.stats.longest, this.hits);
      this.score[winner]++; this.server = winner; this.since = this.time; this.mark = null; this.state = 'point';
      this.players.forEach(p => { p.wait = null; });
      const over = BM.hasWon(this.score[winner], this.score[1 - winner]);
      this.emit('point', { who: winner, why, by, x: s.x, z: s.z, hits: this.hits, over });
      if (over) { this.state = 'over'; this.winner = winner; this.emit('over', { who: winner }); }
    }

    /* Enough to pick the match up again at the next serve. */
    save() { return { ...this.setup, score: this.score, server: this.server, stats: this.stats }; }
  };
}
