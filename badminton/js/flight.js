/* How a shuttle flies, and how to hit one so that it lands on a chosen spot.
 * A shuttle has so much drag that it leaves the racket at over 200 km/h and floats down at about 24. */
{
  const BM = globalThis.BM;
  const G = 9.81, TERMINAL = 6.7, DRAG = G / TERMINAL ** 2, STEP = 1 / 120, FLOOR = 0.03;
  BM.STEP = STEP;

  const STILL = { wind: 0, drag: 1 }; // wind blows across the court, along x
  const netHeight = () => BM.COURT.net;

  /* The whole flight from the racket to the floor, one point every STEP seconds. Nothing random
   * happens in the air, so the match simply plays this back. */
  BM.fly = (from, v, air = STILL) => {
    const pts = [{ ...from }], p = { ...from }, w = { ...v };
    let net = '', netAt = -1, top = p.y;
    for (let n = 0; n < 1200 && p.y > FLOOR; n++) {
      const past = w.x - air.wind, drag = 1 - DRAG * air.drag * Math.hypot(past, w.y, w.z) * STEP;
      w.x = air.wind + past * drag; w.y = w.y * drag - G * STEP; w.z *= drag;
      const old = p.z;
      p.x += w.x * STEP; p.y += w.y * STEP; p.z += w.z * STEP;
      if (!net && old * p.z <= 0 && old !== 0 && Math.abs(p.x) < BM.COURT.posts) {
        const over = p.y - netHeight();
        if (over < -0.02) { net = 'net'; p.z = Math.sign(old) * 0.06; w.x *= 0.1; w.y = Math.min(0, w.y) * 0.2; w.z = Math.sign(old) * 0.35; }
        else if (over < 0.03) { net = 'cord'; w.x *= 0.4; w.z *= 0.35; w.y = 0.9; }
        if (net) netAt = pts.length;
      }
      top = Math.max(top, p.y);
      pts.push({ x: p.x, y: Math.max(FLOOR, p.y), z: p.z });
    }
    return { pts, net, netAt, top, speed: Math.hypot(v.x, v.y, v.z), end: pts[pts.length - 1] };
  };

  /* Seen from the side: how far a shot carries, and its height as it passes the net. */
  const carry = (h, angle, speed, toNet, air) => {
    let x = 0, y = h, vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed, atNet = -1;
    for (let n = 0; n < 1200 && y > FLOOR; n++) {
      const drag = 1 - DRAG * air.drag * Math.hypot(vx, vy) * STEP;
      vx *= drag; vy = vy * drag - G * STEP;
      x += vx * STEP; y += vy * STEP;
      if (atNet < 0 && x >= toNet) atNet = y;
    }
    return { x, atNet };
  };

  const aimed = (from, to, angle, speed) => {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, flat = Math.cos(angle) * speed;
    return { x: dx / d * flat, y: Math.sin(angle) * speed, z: dz / d * flat };
  };

  const measure = (from, to) => {
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    return { d, toNet: d * Math.abs(from.z) / (Math.abs(from.z) + Math.abs(to.z)) };
  };

  /* A high shot: fix the angle and find the speed. Drag puts a limit on how far a steep shot can go at
   * any speed, so a long one is hit flatter, and one with the net in the way steeper. */
  const HARDEST = 110;
  BM.loft = (from, to, degrees, clear = 0.3, air = STILL, step = 4) => {
    const { d, toNet } = measure(from, to), rad = a => a * Math.PI / 180; let a = degrees;
    while (a > 34 && carry(from.y, rad(a), HARDEST, toNet, air).x < d) a -= 3;
    for (; ; a += step) {
      const angle = rad(Math.min(a, 82)); let lo = 1, hi = HARDEST;
      for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (carry(from.y, angle, mid, toNet, air).x < d) lo = mid; else hi = mid; }
      if (a >= 82 || carry(from.y, angle, hi, toNet, air).atNet >= netHeight() + clear) return aimed(from, to, angle, hi);
    }
  };

  /* The flattest shot that clears the net and still lands on the spot. */
  BM.flat = (from, to, clear, air) => BM.loft(from, to, 4, clear, air, 1);

  /* An attacking shot: the fastest one, up to `limit`, that still clears the net and lands on the spot.
   * A higher racket means a straighter line down, so jumping makes a smash faster by itself. */
  BM.attack = (from, to, limit, clear = 0.08, air = STILL) => {
    const { d, toNet } = measure(from, to);
    for (let speed = limit; speed > 3; speed *= 0.93) {
      let lo = -1.4, hi = 0.65;
      if (carry(from.y, hi, speed, toNet, air).x < d) break;
      for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (carry(from.y, mid, speed, toNet, air).x < d) lo = mid; else hi = mid; }
      if (carry(from.y, hi, speed, toNet, air).atNet >= netHeight() + clear) return aimed(from, to, hi, speed);
    }
    return BM.loft(from, to, 40, clear, air);
  };
}
