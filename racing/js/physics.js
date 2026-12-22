/* Vehicle model: point mass with speed-dependent grip (downforce), tyre load sensitivity,
 * a friction ellipse, power-limited acceleration and aerodynamic drag. SI units. */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const G = 9.81, HALF_RHO = 0.6, VCAP = 105;
  const PH = RM.PH = {
    G, dry: 720,              // car and driver, kg
    power: 715e3,             // W at the wheels
    ClA: 4.0, CdA: 1.24,     // m^2
    mu: 1.68, loadSens: 0.045,
    brakeShare: 0.80,         // how much of the ellipse a driver can use on the brakes
    tractionShare: 0.64,      // rear-wheel drive
    roll: 0.013,
    burnPerJ: 1.62e-7,        // kg of fuel per joule: raised about 3x so a 15-lap race needs refuelling
    tank: 74, rig: 9.0        // kg, kg/s (12 L/s at 0.75 kg/L, the 1994-2009 FIA rig rate)
  };
  RM.refCar = () => ({ mass: PH.dry + 30, grip: 0.985, power: 1, aero: 1, drag: 1, brake: 1, trac: 1 });
  // A team's car as the model wants it: `mass` over the dry weight, `grip` from driver, tyres and road, `boost` on engine power.
  RM.carSpec = (tm, mass, grip, boost) => ({ mass: PH.dry + mass, grip: tm.grip * grip, power: tm.power * (boost || 1), aero: tm.aero, drag: tm.drag, brake: tm.brake, trac: tm.trac });

  /* `kv` is how sharply the road curves up (+, a dip) or down (-, a crest) in 1/m, and `sl` is the
   * gradient (+ uphill). A dip presses the car into the road, a crest unloads it. */
  // Peak tyre force at speed v, in m/s^2.
  function peak(c, v, kv) {
    const load = Math.max(0.35 * c.mass * G, c.mass * G + (HALF_RHO * PH.ClA * c.aero + c.mass * (kv || 0)) * v * v);
    const mu = PH.mu * c.grip * (1 - PH.loadSens * (load / 7350 - 1));
    return mu * load / c.mass;
  }
  // Speed at which v^2 k equals peak(v). peak is quadratic in v^2, so this has an exact root.
  function cornerSpeed(c, k, kv) {
    k = Math.abs(k); if (k < 1e-4) return VCAP;
    const A = c.mass * G, B = HALF_RHO * PH.ClA * c.aero + c.mass * (kv || 0), m0 = PH.mu * c.grip, s = PH.loadSens, L0 = 7350;
    const a0 = 1 + s - s * A / L0, b = s * B / L0;
    const qa = m0 * B * b, qb = c.mass * k - m0 * (B * a0 - A * b), qc = -m0 * A * a0;
    const x = Math.abs(qa) < 1e-12 ? -qc / qb : 2 * -qc / (qb + Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc)));   // the smaller root, in a form that is safe for tiny qa
    return !(x > 0) || x > VCAP * VCAP ? VCAP : Math.sqrt(x);
  }
  const brakeAcc = (c, v, k, kv, sl) => {
    const p = peak(c, v, kv), u = Math.min(1, v * v * Math.abs(k) / p);
    return PH.brakeShare * c.brake * p * Math.sqrt(1 - u * u) + HALF_RHO * PH.CdA * c.drag * v * v / c.mass + G * (sl || 0);
  };
  // Forward acceleration at full throttle; returns net a and the drive force used.
  const driveAcc = (c, v, k, out, kv, sl) => {
    const p = peak(c, v, kv), u = Math.min(1, v * v * Math.abs(k) / p);
    const grip = PH.tractionShare * c.trac * p * Math.sqrt(1 - u * u), eng = PH.power * c.power / Math.max(v, 8) / c.mass;
    const a = Math.min(grip, eng);
    if (out) out.drive = a;
    return a - HALF_RHO * PH.CdA * c.drag * v * v / c.mass - PH.roll * G - G * (sl || 0);
  };
  RM.peak = peak; RM.cornerSpeed = cornerSpeed; RM.brakeAcc = brakeAcc; RM.driveAcc = driveAcc; RM.HALF_RHO = HALF_RHO;

  /* Highest speed at each node from which the car can still make every corner ahead:
   * the corner limit followed by a backward braking pass. */
  RM.envelope = function (line, c, v) {
    const n = line.k.length, V = line.kv || [], Z = line.sl || []; v = v || new Float32Array(n);
    for (let i = 0; i < n; i++) v[i] = cornerSpeed(c, line.k[i], V[i]);
    for (let q = 2 * n - 1; q >= 0; q--) {
      const i = q % n, j = (i + 1) % n;
      if (v[i] <= v[j]) continue;
      const w = Math.sqrt(v[j] * v[j] + 2 * brakeAcc(c, v[j], line.k[j], V[j], Z[j]) * line.ds[i]);
      if (w < v[i]) v[i] = w;
    }
    return v;
  };
  /* Quasi-steady-state flying lap: envelope, then a forward acceleration pass. */
  RM.lapSim = function (t, line, c) {
    const n = line.k.length, v = Float64Array.from(RM.envelope(line, c)), o = { drive: 0 }, V = line.kv || [], Z = line.sl || [];
    for (let q = 0; q < 2 * n; q++) {
      const i = q % n, j = (i + 1) % n;
      const w = Math.sqrt(Math.max(9, v[i] * v[i] + 2 * driveAcc(c, v[i], line.k[i], null, V[i], Z[i]) * line.ds[i]));
      if (w < v[j]) v[j] = w;
    }
    let time = 0, joules = 0, wear = 0, top = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dt = line.ds[i] / ((v[i] + v[j]) / 2), ax = (v[j] * v[j] - v[i] * v[i]) / (2 * line.ds[i]);
      const need = ax + HALF_RHO * PH.CdA * c.drag * v[i] * v[i] / c.mass + PH.roll * G + G * (Z[i] || 0);
      if (need > 0) { driveAcc(c, v[i], line.k[i], o, V[i], Z[i]); joules += Math.min(need, o.drive) * c.mass * v[i] * dt; }
      wear += RM.wearRate(v[i], v[i] * v[i] * line.k[i], ax) * dt;
      time += dt; if (v[i] > top) top = v[i];
    }
    return { time, v, fuel: joules * PH.burnPerJ, wear, top };
  };
  // Tyre work: sliding energy grows with force squared times speed.
  RM.wearRate = (v, ay, ax) => (ay * ay + 0.6 * ax * ax) * v * 1e-4;

  /* ---------- tyres ---------- */
  RM.TYRES = {
    S: { name: 'Soft', grip: 1.0, life: 7, warm: 1.5, col: '#e0243a', wet: 0 },
    M: { name: 'Medium', grip: 0.985, life: 10, warm: 1.1, col: '#f2c200', wet: 0 },
    H: { name: 'Hard', grip: 0.971, life: 14, warm: 0.8, col: '#e9e9e4', wet: 0 },
    I: { name: 'Intermediate', grip: 0.90, life: 11, warm: 1.4, col: '#2fa84f', wet: 1 },
    W: { name: 'Wet', grip: 0.835, life: 13, warm: 1.4, col: '#2b78d6', wet: 2 }
  };
  RM.DEG = 0.16;                          // grip lost by the time a tyre is worn out, before the cliff
  /* The four tyres, in the order front left, front right, rear left, rear right. Each has its own wear,
   * temperature (1 is about 100 C) and flat spot. `wear` and `heat` on the set itself are what the whole
   * car feels. `grain` is rubber torn up by pushing on cold tyres and `pick` is loose rubber stuck to them. */
  RM.CORNERS = ['front left', 'front right', 'rear left', 'rear right'];
  RM.newTyre = (c, heat, used) => used && used.w ? { c, wear: used.wear, heat: heat, age: used.age, w: used.w.slice(), h: [heat, heat, heat, heat], flat: used.flat.slice(), grain: used.grain || 0, pick: 0 }
    : { c, wear: used ? used.wear || 0 : 0, heat, age: used ? used.age || 0 : 0, w: [0, 0, 0, 0].fill(used ? used.wear || 0 : 0), h: [heat, heat, heat, heat], flat: [0, 0, 0, 0], grain: 0, pick: 0 };
  const two = v => Math.round(v * 1e3) / 1e3;
  RM.packTyre = y => ({ c: y.c, age: y.age, wear: two(y.wear), w: y.w.map(two), flat: y.flat.map(two), grain: two(y.grain) });
  // How the work is shared between them: the outside pair in a corner, the fronts on the brakes, the rears on the throttle. Adds up to 4.
  RM.tyreShare = (ay, ax, out) => {
    const lat = ay * ay, lon = 0.6 * ax * ax + 1e-6, f = (lat * 0.52 + lon * (ax < 0 ? 0.62 : 0.06)) / (lat + lon), r = 0.5 + Math.max(-0.3, Math.min(0.3, ay / 110));
    out[0] = 4 * f * (1 - r); out[1] = 4 * f * r; out[2] = 4 * (1 - f) * (1 - r); out[3] = 4 * (1 - f) * r; return out;
  };
  // Grip multiplier for a compound at a wear level (0 new, 1 worn out) and track wetness (0..1).
  RM.tyreGrip = function (key, wear, wet) {
    const T = RM.TYRES[key], over = Math.max(0, wear - 0.65);
    const surf = T.wet === 0 ? 1 - 0.62 * wet : T.wet === 1 ? 1 - 0.27 * wet - 0.25 * Math.max(0, wet - 0.55) : 1 - 0.12 * wet;
    return Math.max(0.35, T.grip * surf * (1 - RM.DEG * wear - 0.55 * over * over));
  };
  RM.tyreWearMul = (key, wet) => {
    const w = RM.TYRES[key].wet;
    return w === 0 ? 1 - 0.5 * wet : 1 + (w === 1 ? 2.2 : 3.5) * Math.max(0, 0.3 - wet) / 0.3;
  };
})(typeof window !== 'undefined' ? window : globalThis);
