for (const f of ['rules', 'flight', 'brain', 'match', 'drill', 'cup', 'prizes']) require(`../js/${f}.js`);
const BM = module.exports = globalThis.BM;

/* A stand-in for a person with a phone: sees the ring, taps near it after a delay, then swipes roughly when
 * the ring closes. `slow` is reaction time in real seconds, `sloppy` is timing error, `smash` is how often
 * they swipe up at a high shuttle. `power` is whether they use their special move, and
 * `sprint` whether they double tap when the ring is far away. */
BM.thumb = (m, { slow = 0.45, sloppy = 0.09, smash = 0.4, power = true, sprint = false } = {}) => {
  const you = m.players[0], r = m.random; let shot = null, plan = null, wait = 0;
  return () => {
    const pace = m.level.pace * m.tempo; if (power && you.meter >= 1 && m.state === 'rally' && m.shuttle.last === 1) m.special(you);
    if (m.state === 'serve') { plan = null; if (m.server === 0 && m.ready && (wait += BM.STEP) > 0.4) { wait = 0; m.swing(you, 'side'); } return; }
    if (m.state !== 'rally' || m.shuttle.last !== 1) return; // the game runs back to the middle for them
    if (m.mark && m.mark !== shot) { shot = m.mark; // a new shot, or a trick shot that has just swerved
       const up = r() < smash && m.mark.y > 1.9; plan = { mark: m.mark, go: m.time + slow * pace * (0.8 + r() * 0.5), swipe: m.mark.at - (up ? 0.25 : 0) + m.normal() * sloppy * pace, up }; }
    if (!plan || !plan.mark || plan.mark.out) return;
    if (!plan.went && m.time > plan.go) { plan.went = true; m.move(you, plan.mark.x, plan.mark.z, sprint && you.energy > 0.3 && (plan.mark.late || Math.hypot(plan.mark.x - you.x, plan.mark.z - you.z) > (sprint === 'always' ? 0 : 2.2))); }
    if (plan.went && !plan.done && m.time > plan.swipe) { plan.done = true; m.swing(you, plan.up ? 'up' : r() < 0.3 ? 'down' : 'side', r() < 0.5 ? 0 : r() < 0.5 ? -1 : 1); }
  };
};
BM.play = (opts, person, limit = 4000) => {
  const m = new BM.Match(opts), bot = BM.thumb(m, person); m.log = [];
  while (m.state !== 'over' && m.time < limit) { bot(); m.tick(BM.STEP); m.log.push(...m.events.splice(0)); }
  return m;
};
