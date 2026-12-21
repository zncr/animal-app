/* Pit strategy: a small dynamic programme over stints.
 * Each stint costs its lap times (tyre wear + fuel weight), each stop costs pit lane time plus
 * the longer of the tyre change and the refuelling. Used for AI teams and for the player's engineer. */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const MARGIN = 0.35;                     // spare laps of fuel carried at each stop
  RM.TYRE_CHANGE = 2.7;
  RM.serviceTime = kg => Math.max(RM.TYRE_CHANGE, kg > 0 ? 1.5 + kg / RM.PH.rig : 0);
  RM.maxFuelLaps = t => Math.floor(RM.PH.tank / t.burnLap * 10) / 10;

  const compoundsFor = wet => wet > 0.12 ? ['S', 'M', 'H', 'I', 'W'] : ['S', 'M', 'H'];

  // Time for `len` laps starting at tyre wear w0, finishing with `endFuel` kg aboard.
  function stint(t, key, len, w0, endFuel, wet, wearMul) {
    const T = RM.TYRES[key]; let w = w0, s = 0;
    for (let i = 0; i < len; i++) {
      const dw = t.abrasion * wearMul * RM.tyreWearMul(key, wet) / T.life;
      const g = RM.tyreGrip(key, w + dw / 2, wet), fuel = endFuel + (len - i - 0.5) * t.burnLap;
      s += t.lapTime * Math.pow(g, -t.kGrip) + t.kFuel * (fuel - 30);
      if (w + dw > 1.02) s += 6 * (w + dw - 1.02) * 10;
      w += dw;
    }
    return s;
  }
  const best = (t, wet, wearMul) => {      // B(stops, laps) -> cheapest way to finish from a pit stop
    const max = Math.floor(RM.PH.tank / t.burnLap - MARGIN), keys = compoundsFor(wet), memo = {}, one = {};
    const st = (k, l) => one[k + l] ?? (one[k + l] = stint(t, k, l, 0, MARGIN * t.burnLap, wet, wearMul) + RM.serviceTime((l + MARGIN) * t.burnLap));
    return function B(stops, laps, exact) {       // exact: use all the stops, not just up to that many
      const id = stops + '|' + laps + (exact ? 'x' : ''); if (memo[id] !== undefined) return memo[id];
      let r = null;
      for (const k of keys) for (let l = 1; l <= Math.min(max, laps); l++) {
        if (l < laps ? stops === 0 || l < 2 : exact && stops > 0) continue;
        const rest = l < laps ? B(stops - 1, laps - l, exact) : { cost: 0, stints: [] };
        if (!rest) continue;
        const c = st(k, l) + rest.cost + (l < laps ? t.pit.loss : 0);
        if (!r || c < r.cost) r = { cost: c, stints: [{ tyre: k, laps: l }].concat(rest.stints) };
      }
      return (memo[id] = r);
    };
  };

  // Full-race plans for one, two and three stops, cheapest first.
  RM.planRace = function (t, laps, wet, wearMul) {
    const B = best(t, wet || 0, wearMul || 1), out = [];
    for (let n = 0; n <= 3; n++) {
      // B counts a service for the first stint too; remove it since cars start fuelled.
      let r = null;
      const max = Math.floor(RM.PH.tank / t.burnLap - MARGIN);
      for (const k of compoundsFor(wet || 0)) for (let l = 2; l <= Math.min(max, laps); l++) {
        if ((l === laps) !== (n === 0)) continue;
        const rest = l < laps ? B(n - 1, laps - l, true) : { cost: 0, stints: [] };
        if (!rest) continue;
        const c = stint(t, k, l, 0, MARGIN * t.burnLap, wet || 0, wearMul || 1) + rest.cost + (l < laps ? t.pit.loss : 0);
        if (!r || c < r.cost) r = { cost: c, stints: [{ tyre: k, laps: l }].concat(rest.stints), stops: n };
      }
      if (r && r.stints.length === n + 1) out.push(r);
    }
    return out.sort((a, b) => a.cost - b.cost);
  };

  /* Mid-race call. `left` = laps still to run after the current one; wear and fuel are
   * the values expected at the end of the current lap. Returns the best "stop in k laps" option. */
  RM.advise = function (t, q) {
    if (q.left <= 0) return null;
    const wearMul = q.wearMul || 1, B = best(t, q.wet, wearMul), carry = Math.floor(q.fuel / t.burnLap - 0.12);
    const cost = k => {
      const own = k ? stint(t, q.tyre, k, q.wear, Math.max(0, q.fuel - k * t.burnLap), q.wet, wearMul) : 0;
      if (k >= q.left) return { cost: own, stopIn: null, next: null, rest: [] };
      const r = B(Math.min(2, q.left - k - 1), q.left - k); if (!r) return null;
      return { cost: own + r.cost + t.pit.loss * (k === 0 ? q.lossMul || 1 : 1) + (k === 0 ? q.extra || 0 : 0), stopIn: k, next: r.stints[0], rest: r.stints };
    };
    let r = null, now = null;
    for (let k = 0; k <= Math.min(q.left, Math.max(0, carry)); k++) {
      const c = cost(k); if (!c) continue;
      if (k === 0) now = c;
      if (!r || c.cost < r.cost) r = c;
    }
    if (r && now) r.nowCost = now.cost - r.cost;
    return r;
  };
})(typeof window !== 'undefined' ? window : globalThis);
