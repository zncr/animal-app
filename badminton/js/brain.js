/* The computer player. It sees a shot after a delay, misjudges it by a little, runs to meet it and
 * picks a reply. The level (see BM.level) sets how well it does each of those. */
{
  const BM = globalThis.BM, C = BM.COURT;

  BM.Brain = class {
    constructor(match, me, level) { this.m = match; this.me = me; this.level = level; this.seen = 0; this.plan = null; this.pause = 1; }

    tick() {
      const { m, me } = this, r = m.random;
      if (m.state === 'serve') {
        this.plan = null; this.seen = m.shot;
        if (m.server !== me.id) this.pause = 0.8 + r() * 0.5;
        else if (m.ready && m.time - m.since > this.pause) { this.pause = 0.8 + r() * 0.5; m.serve(me, { x: m.box * (0.5 + r() * 1.5), z: -me.side * (r() < 0.45 ? 2.5 : 5.9) }); }
        return;
      }
      if (m.state !== 'rally') return;
      if (m.shuttle.last === me.id) { if (m.time - m.shotAt > 0.12) m.move(me, m.shuttle.path.end.x * 0.15, me.side * 3.5); return; }
      if (me.sky) return; // a Moon jump looks after itself
      // A trick shot has to be read twice: once off the racket, and again when it swerves.
      const { path, i } = m.shuttle, swerved = i >= path.reveal, news = m.shot + (swerved ? 0.5 : 0), react = this.level.react * (me.timed === 'cheetah' ? 0.5 : 1) * (swerved ? 0.7 : 1);
      if (news !== this.seen && m.time - (swerved ? m.shownAt : m.shotAt) >= react) { this.seen = news; if (me.meter >= 1 && r() < 0.6) m.special(me); if (!me.sky) this.think(); }
      if (this.plan && Math.floor(this.seen) === m.shot) this.act();
    }

    think() {
      const { m, me, level } = this, r = m.random, L = level;
      const plain = m.meet(me);
      this.plan = null;
      if (!plain) return;
      // Leaves a shuttle that is clearly going out. Weaker players are less sure.
      const end = m.shuttle.path.end, wide = Math.max(Math.abs(end.x) - C.halfWidth, Math.abs(end.z) - C.halfLength, 0);
      const plan = { ...plain, leave: plain.out && (wide === 0 || wide > 0.05 + L.blur * 1.6 * r()), whiff: r() < L.miss };
      const high = m.meet(me, 0.1, BM.SHOULDER + me.reach * 0.9 + (me.leap ** 2) / 19.62 * 0.8);
      if (high && !high.late && high.y > BM.SHOULDER + me.reach * 0.86 && Math.abs(high.z) < 5.6 && r() < L.smash) {
        const up = me.leap / 9.81 * 0.85;
        if (high.t > up + 0.05) Object.assign(plan, high, { leave: plan.leave, leapAt: high.at - up });
      }
      plan.x += m.normal() * L.blur; plan.z += m.normal() * L.blur;
      // Beaten by a wide or deep shot: chases it flat out, too fast to stop before the barrier.
      const dx = plan.x - me.x, dz = plan.z - me.z, d = Math.hypot(dx, dz) || 1;
      if (plan.late && !plan.leave && (Math.abs(plan.x) > 1.5 || Math.abs(plan.z) > 5) && plan.x * dx + plan.z * dz > 0) { plan.x += dx / d * 1.8; plan.z += dz / d * 1.8; }
      // It sprints for one it would only just miss, more often the better it is.
      if (plan.late && !plan.leave && d > 1 && me.energy > 0.3 && r() < L.sprint) { m.move(me, plan.x, plan.z, true); const sooner = m.meet(me); if (sooner && sooner.y > plan.y) Object.assign(plan, sooner, { leave: false }); }
      this.plan = plan;
    }

    act() {
      const { m, me, plan, level } = this;
      if (me.stun > 0) return;
      if (plan.leave) { m.move(me, me.x, me.z); return; }
      m.move(me, plan.x, plan.z);
      if (plan.leapAt && m.time >= plan.leapAt) { plan.leapAt = 0; m.jump(me); }
      if (m.shuttle.i < plan.n) return;
      const far = m.stretch(me);
      if (far > 1.12) return;
      if (plan.whiff) { this.plan = null; me.swing = { at: m.time, miss: true, x: m.shuttle.x, y: m.shuttle.y, z: m.shuttle.z }; m.emit('miss', { who: me.id }); return; }
      // A smash is hard to control, less so for a better player, and now and then any shot gets away from it.
      const rushed = m.shuttle.kind === 'smash' ? 0.27 - 0.2 * level.d : 0, loose = m.random() < level.loose + rushed * 0.5;
      const q = Math.max(0.3, Math.min(1, level.touch - rushed + m.normal() * (1 - level.touch) * 0.5 - Math.max(0, far - 0.88) * 0.8));
      const aim = this.choose();
      if (loose) { aim.x *= 1.12; aim.z = -me.side * Math.min(C.halfLength + 0.15, Math.abs(aim.z) * 1.1); }
      this.plan = null; m.strike(me, aim, loose ? 0.3 : q, '', level.power);
    }

    /* Weighs nine spots. A better player looks for the one furthest from you. */
    choose() {
      const { m, me, level } = this, you = m.players[1 - me.id], s = m.shuttle, r = m.random, inside = 0.28 + (1 - level.touch) * 0.6 + Math.abs(m.air.wind) * 0.4; // further from the lines in a wind
      let best = null, top = -1e9;
      for (const x of [-1, 0, 1]) for (const depth of [1.25, 3.9, C.halfLength - inside - 0.1]) {
        const spot = { x: x * (C.halfWidth - inside), z: -me.side * depth };
        const run = Math.hypot(spot.x - you.x - you.vx * 0.15, spot.z - you.z - you.vz * 0.15);
        let v = run * level.seek + r() * 2.6;
        if (me.y > 0.06) v += depth === 3.9 ? 3 : 0;                 // jumped, so smash
        else if (depth === 3.9) v -= s.y < 1.6 ? 2.2 * level.seek + 0.4 : 0; // a flat shot from low down sits up
        if (depth < 2 && Math.abs(s.z) > 5 && s.y < 1.2) v -= 2;      // a long low drop rarely works
        if (level.seek < 0.2 && depth < 2) v -= 0.6;
        if (v > top) { top = v; best = spot; }
      }
      return best;
    }
  };
}
