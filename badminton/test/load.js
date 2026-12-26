for (const f of ['rules', 'flight', 'brain', 'match', 'cup']) require(`../js/${f}.js`);
const BM = module.exports = globalThis.BM;

/* A stand-in for a person with a phone: sees the ring, taps near it after a delay, then taps the far
 * side roughly when the ring closes. `slow` is reaction time in real seconds, `sloppy` is timing error. */
BM.thumb = (m, { slow = 0.45, sloppy = 0.09, smash = 0.3, seek = 0.5 } = {}) => {
  const you = m.players[0], r = m.random, pace = m.level.pace; let shot = -1, plan = null, wait = 0;
  return () => {
    if (m.state === 'serve') { plan = null; if (m.server === 0 && m.ready && (wait += BM.STEP) > 0.4) { wait = 0; m.hit(you, m.box * 1.2, r() < 0.5 ? -2.6 : -6); } return; }
    if (m.state !== 'rally' || m.shuttle.last !== 1) { if (m.shuttle.last === 0 && m.time - m.shotAt > 0.3 && !plan?.home) { plan = { home: true }; m.move(you, 0, 3.5); } return; }
    if (m.shot !== shot && m.mark) { shot = m.shot; plan = { mark: m.mark, go: m.time + slow * pace * (0.8 + r() * 0.5), swing: m.mark.at + m.normal() * sloppy * pace, up: r() < smash && m.mark.y > 1.9 && m.mark.t !== 0 }; }
    if (!plan || !plan.mark || plan.mark.out) return;
    if (!plan.went && m.time > plan.go) { plan.went = true; m.move(you, plan.mark.x, plan.mark.z); }
    const lead = you.leap / 9.81 * 0.9;
    if (plan.up && plan.went && !plan.jumped && m.time > plan.swing - 0.12 - lead * 0.5) { plan.jumped = true; m.jump(you); }
    if (plan.went && !plan.done && m.time > plan.swing + (plan.jumped ? -0.05 : 0)) {
      plan.done = true; const foe = m.players[1], x = r() < seek ? -Math.sign(foe.x || 1) * 2 : (r() - 0.5) * 4;
      m.hit(you, x, -(plan.jumped ? 4.2 : [1.4, 4, 6][Math.floor(r() * 3)]));
    }
  };
};
BM.play = (opts, person, limit = 4000) => {
  const m = new BM.Match(opts), bot = BM.thumb(m, person); m.log = [];
  while (m.state !== 'over' && m.time < limit) { bot(); m.tick(BM.STEP); m.log.push(...m.events.splice(0)); }
  return m;
};
