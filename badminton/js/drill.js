/* Practice: the coach sends the same kind of shuttle again and again, or you serve, and there is a target to
 * hit. Nobody scores, nobody tires, and there are no special moves. */
{
  const BM = globalThis.BM, C = BM.COURT;

  BM.DRILLS = {
    serve: { name: 'Serves', line: 'Tap the target to serve onto it' },
    drop: { name: 'Drop shots', line: 'Swipe down, leaning towards the target' },
    save: { name: 'Saving drops', line: 'Double tap to sprint in, and hit it before it gets low' },
    smash: { name: 'Smashes', line: 'Swipe up, leaning towards the target' },
  };

  BM.Drill = class extends BM.Match {
    constructor({ you, kind, seed = Date.now() }) {
      super({ you, foe: you === 'penguin' ? 'panda' : 'penguin', level: 0.25, seed });
      this.kind = kind; this.tries = 0; this.got = 0; this.streak = 0; this.brain = { tick: () => { if (this.state === 'feed' && this.time - this.since > 0.7) this.feed(); } };
      this.events.length = 0; this.toServe(true);
    }

    toServe(now) {
      if (!this.kind) return super.toServe(now); // called once before the drill is set up
      const r = this.random, [you, coach] = this.players, side = r() < 0.5 ? -1 : 1;
      this.target = null; you.energy = you.goal = 1;
      if (this.kind === 'serve') {
        this.score = [r() < 0.5 ? 0 : 1, 0]; this.server = 0; super.toServe(now); coach.tx = -this.box * 1.9; coach.tz = -5.6; if (now) { coach.x = coach.tx; coach.z = coach.tz; } // out of the way of the target
        this.target = { x: this.box * (0.55 + r() * 1.5), z: -(2.6 + r() * 3.2), r: 0.6 }; return;
      }
      if (this.kind === 'smash') this.target = { x: side * 1.6, z: -4.55, r: 1.1 };
      if (this.kind === 'drop') this.target = { x: side * 1.6, z: -1.4, r: 0.9 };
      this.state = 'feed'; this.since = this.time; this.hits = 0; this.server = 1; this.mark = null; this.box = 0;
      Object.assign(this.shuttle, { path: null, last: null });
      for (const p of this.players) { p.wait = p.sky = null; p.stun = 0; p.chose = false; }
      you.tx = 0; you.tz = 3.5; coach.tx = 0; coach.tz = this.kind === 'save' ? -3 : -3.8;
      if (now) for (const p of this.players) { p.x = p.tx; p.z = p.tz; }
      this.emit('serve', { who: 1 });
    }

    feed() {
      const r = this.random, coach = this.players[1], x = (r() < 0.5 ? -1 : 1) * r(), from = { x: coach.x, y: this.kind === 'save' ? 1.9 : 1.2, z: coach.z + 0.4 };
      this.state = 'rally'; this.began = this.time; this.hits = 3; // never a serve, so any landing spot in court counts
      if (this.kind === 'save') this.launch(coach, from, BM.attack(from, { x: x * 1.7, z: 1.15 + r() * 0.35 }, 22, 0.13), 'drop', 1, '');
      else this.launch(coach, from, BM.loft(from, { x: x * 1.1, z: (this.kind === 'smash' ? 3.7 : 4.5) + r() * 0.9 }, 64), 'lift', 1, '');
    }

    tire() {}
    charge() {}

    /* Where the shuttle came down decides whether it was on target. */
    land() {
      const s = this.shuttle, t = this.target, mine = s.last === 0, net = s.path.net === 'net';
      const low = mine && this.players[0].swing ? this.players[0].swing.low || 0 : 0, good = mine && !net && BM.isIn(s.x, s.z, 1, this.kind === 'serve' ? this.box : 0), right = this.kind === 'smash' ? s.kind === 'smash' : this.kind === 'drop' ? s.kind === 'drop' || s.kind === 'net' : this.kind === 'save' ? low < 0.6 : true;
      const on = good && right && (!t || Math.hypot(s.x - t.x, s.z - t.z) < t.r + 0.05);
      this.tries++; if (on) this.got++; this.streak = on ? this.streak + 1 : 0;
      this.state = 'point'; this.since = this.time; this.server = on ? 0 : 1; this.mark = null; this.players.forEach(p => { p.wait = null; });
      this.emit('drill', { on, why: on ? 'on' : !mine ? 'missed' : net ? 'net' : !good ? (s.z > 0 ? 'short' : 'out') : !right ? 'other' : 'wide', x: s.x, z: s.z });
    }
  };
}
