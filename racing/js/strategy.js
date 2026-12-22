/* Pit strategy: a small dynamic programme over stints.
 * Each stint costs its lap times (tyre wear + fuel weight), each stop costs pit lane time plus
 * the longer of the tyre change and the refuelling. Used for AI teams and for the player's engineer. */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {};
  const MARGIN = 0.35;                     // spare laps of fuel carried at each stop
  const QUEUE = 7;                         // s lost in traffic after each stop, on top of the pit lane: measured over many races
  RM.TYRE_CHANGE = 2.7;
  RM.serviceTime = kg => Math.max(RM.TYRE_CHANGE, kg > 0 ? 1.5 + kg / RM.PH.rig : 0);
  /* How the tyres compare on this circuit right now: for each one, seconds a lap lost to the quickest new
   * tyre after 0, 1, 2... laps on it. `per` is how much of a set's life one lap uses. */
  RM.tyreCompare = function (t, wet, care, laps) {
    const L = compoundsFor(wet > 0.05 ? 1 : 0).map(key => { const per = t.abrasion * care * RM.tyreWearMul(key, wet) / RM.TYRES[key].life; return { key, per, at: w => t.lapTime * Math.pow(RM.tyreGrip(key, w, wet), -t.kGrip) }; });
    const best = Math.min(...L.map(q => q.at(0))); for (const q of L) { q.loss = w => q.at(w) - best; q.line = Array.from({ length: laps + 1 }, (_, k) => q.loss(k * q.per)); } return L;
  };
  /* Race length. Everything is tuned for 15 laps. In a shorter or longer race a lap uses up more or less
   * tyre and fuel, so that a set of tyres and a full tank last the same share of the distance and the
   * same number of stops makes sense. `span` is the length against 15 laps. The circuit itself is shared. */
  RM.LAPS = 15;
  RM.forRace = function (t, laps) {
    const span = laps / RM.LAPS, all = t.lengths || (t.lengths = {}); if (span === 1) return t;
    return all[laps] || (all[laps] = Object.assign({}, t, { span, abrasion: t.abrasion / span, burnLap: t.burnLap / span, fuelScale: t.fuelScale / span }));
  };
  // The same circuit for qualifying: the fuel is for the race, but a lap wears a tyre as it always does.
  RM.forQuali = t => (t.span || 1) === 1 ? t : t.saturday || (t.saturday = Object.assign({}, t, { span: 1, abrasion: t.abrasion * t.span }));
  RM.maxFuelLaps = t => Math.floor(RM.PH.tank / t.burnLap * 10) / 10;

  const compoundsFor = wet => wet > 0.12 ? ['S', 'M', 'H', 'I', 'W'] : ['S', 'M', 'H'];

  // Time for `len` laps starting at tyre wear w0, finishing with `endFuel` kg aboard.
  function stint(t, key, len, w0, endFuel, wet, wearMul) {
    const T = RM.TYRES[key]; let w = w0, s = 0;
    for (let i = 0; i < len; i++) {
      const save = w > 0.85, dw = t.abrasion * wearMul * RM.tyreWearMul(key, wet) / T.life * (save ? 0.65 : 1);      // on worn tyres drivers slow down to save them
      const g = RM.tyreGrip(key, w + dw / 2, wet) * (save ? 0.985 : 1), fuel = endFuel + (len - i - 0.5) * t.burnLap;
      s += t.lapTime * Math.pow(g, -t.kGrip) + t.kFuel * (fuel - 30);
      if (w + dw > 1.02) s += 30 * (w + dw - 1.02);
      w += dw;
    }
    return s;
  }
  /* In the dry every car has to race on two different dry compounds. `need` follows that through a plan:
   * '*' nothing used yet, 'S', 'M' or 'H' the only one so far, '' done with, which wet-weather tyres also do. */
  RM.ONE_TYRE = 30;                        // s added at the flag to a car that used only one
  const after = (need, k) => !need || RM.TYRES[k].wet || (need !== '*' && need !== k) ? '' : k;
  const best = (t, wet, wearMul) => {      // B(stops, laps, exact, need) -> cheapest way to finish from a pit stop
    const max = Math.floor(RM.PH.tank / t.burnLap - MARGIN), keys = compoundsFor(wet), memo = {}, one = {};
    const st = (k, l) => one[k + l] ?? (one[k + l] = stint(t, k, l, 0, MARGIN * t.burnLap, wet, wearMul) + RM.serviceTime((l + MARGIN) * t.burnLap));
    return function B(stops, laps, exact, need) {       // exact: use all the stops, not just up to that many
      const id = stops + '|' + laps + (exact ? 'x' : '') + (need || ''); if (memo[id] !== undefined) return memo[id];
      let r = null;
      for (const k of keys) for (let l = 1; l <= Math.min(max, laps); l++) {
        if (l < laps ? stops === 0 || l < 2 : exact && stops > 0) continue;
        const due = after(need, k), rest = l < laps ? B(stops - 1, laps - l, exact, due) : { cost: due ? RM.ONE_TYRE : 0, one: !!due, stints: [] };
        if (!rest) continue;
        const c = st(k, l) + rest.cost + (l < laps ? t.pit.loss + QUEUE : 0);
        if (!r || c < r.cost) r = { cost: c, one: rest.one, stints: [{ tyre: k, laps: l }].concat(rest.stints) };
      }
      return (memo[id] = r);
    };
  };

  /* The race starts on the tyres and with the fuel of the best qualifying lap. A run is an out lap, a
   * flying lap and a lap back in, which together wear a set about as much as two racing laps. */
  RM.QUALI_WEAR = 2;
  const usedBy = (t, key, wet, wearMul) => RM.QUALI_WEAR * t.abrasion * (t.span || 1) * wearMul * RM.tyreWearMul(key, wet) / RM.TYRES[key].life;
  // How much slower a qualifying lap is on this tyre with this much fuel than on new softs and fumes.
  RM.qualiCost = (t, key, fuelLaps) => t.kFuel * fuelLaps * t.burnLap + t.lapTime * (Math.pow(RM.TYRES[key].grip, -t.kGrip) - 1);
  const PLACES = 3;                        // race seconds that starting one second further back in qualifying time costs: about four places, each worth 0.7 to 0.9 s

  /* Full-race plans for one, two and three stops, cheapest first. `o` says how the race begins:
   * { carry: true } before qualifying, weighing a light car and soft tyres on Saturday against a longer first stint;
   * { tyre, wear, fuelLaps } once the start tyres and fuel are settled; nothing for new tyres and any fuel. */
  RM.planRace = function (t, laps, wet, wearMul, o) {
    o = o || {}; const B = best(t, wet || 0, wearMul || 1), out = [];
    for (let n = 0; n <= 3; n++) {
      // B counts a service for the first stint too; remove it since cars start fuelled.
      let r = null;
      const max = Math.floor(RM.PH.tank / t.burnLap - MARGIN);
      for (const k of o.tyre ? [o.tyre] : compoundsFor(wet || 0)) for (let l = o.fuelLaps ? 1 : 2; l <= Math.min(o.fuelLaps ? Math.max(1, Math.floor(o.fuelLaps - 0.12)) : max, laps); l++) {
        if ((l === laps) !== (n === 0)) continue;
        const due = after('*', k), rest = l < laps ? B(n - 1, laps - l, true, due) : { cost: due ? RM.ONE_TYRE : 0, one: !!due, stints: [] };
        if (!rest) continue;
        const w0 = o.tyre ? o.wear || 0 : o.carry && !RM.TYRES[k].wet ? usedBy(t, k, wet || 0, wearMul || 1) : 0, spare = o.fuelLaps ? o.fuelLaps - l : MARGIN;
        const c = stint(t, k, l, w0, spare * t.burnLap, wet || 0, wearMul || 1) + rest.cost + (l < laps ? t.pit.loss + QUEUE : 0) + (o.carry ? PLACES * RM.qualiCost(t, RM.TYRES[k].wet ? 'S' : k, l + MARGIN) : 0);
        if (!r || c < r.cost) r = { cost: c, one: rest.one, stints: [{ tyre: k, laps: l }].concat(rest.stints), stops: n };
      }
      if (r && r.stints.length === n + 1) out.push(r);
    }
    const fair = out.filter(p => !p.one); return (fair.length ? fair : out).sort((a, b) => a.cost - b.cost);      // `one`: breaks the two-compound rule
  };

  /* What a car starts the race with, from its line on the grid: its best-lap tyres and its qualifying fuel.
   * In the wet, or without a set to start on, any tyre is allowed. Grids saved before this rule have no fuel. */
  RM.startFree = (q, wet) => !q.set || wet > 0.12;
  RM.startOn = function (t, laps, q, wet, care) {
    if (!RM.startFree(q, wet)) return { tyre: q.set.c, set: q.set, fuelLaps: q.fuel };
    const s = RM.planRace(t, laps, wet, care || 1, q.fuel ? { fuelLaps: q.fuel } : null)[0].stints[0]; return { tyre: s.tyre, fuelLaps: q.fuel || Math.min(RM.maxFuelLaps(t), s.laps + 0.4) };
  };

  // The only dry compound a car has raced on so far, or '' once it has used a second one or a wet-weather tyre.
  RM.onlyTyre = c => c.stints.some(k => RM.TYRES[k].wet || k !== c.stints[0]) ? '' : c.stints[0];
  // Is this car still due a second dry compound?
  RM.needsOther = (R, c) => !R.quali && c.state === 'race' && !!RM.onlyTyre(c);
  /* What is wrong with stopping for `tyre` and fuel for `laps`: a sentence, or '' if nothing is. */
  RM.orderNote = function (R, c, tyre, laps) {
    if (!RM.needsOther(R, c) || tyre !== RM.onlyTyre(c)) return ''; const left = R.laps - c.laps - 1, name = RM.TYRES[tyre].name.toLowerCase();
    return laps >= left ? `Only ${name} tyres so far, so finishing on them adds ${RM.ONE_TYRE} s. Every car must use two types of dry tyre.` : `Those are ${name} tyres again. You still need a second type of dry tyre before the end.`;
  };

  /* Mid-race call. `left` = laps still to run after the current one; wear and fuel are
   * the values expected at the end of the current lap. Returns the best "stop in k laps" option. */
  RM.advise = function (t, q) {
    if (q.left <= 0) return null;
    const wearMul = q.wearMul || 1, B = best(t, q.wet, wearMul), carry = Math.floor(q.fuel / t.burnLap - 0.12);
    const cost = k => {
      const own = k ? stint(t, q.tyre, k, q.wear, Math.max(0, q.fuel - k * t.burnLap), q.wet, wearMul) : 0;
      if (k >= q.left) return { cost: own + (q.need ? RM.ONE_TYRE : 0), stopIn: null, next: null, rest: [] };
      const r = B(Math.min(2, q.left - k - 1), q.left - k, false, q.need); if (!r) return null;
      return { cost: own + r.cost + QUEUE * (k === 0 && q.lossMul < 1 ? 0.5 : 1) + t.pit.loss * (k === 0 ? q.lossMul || 1 : 1) + (k === 0 ? q.extra || 0 : 0), stopIn: k, next: r.stints[0], rest: r.stints };
    };
    let r = null, now = null;
    for (let k = 0; k <= Math.min(q.left, Math.max(0, carry)); k++) {
      const c = cost(k); if (!c) continue;
      if (k === 0) now = c;
      if (!r || c.cost < r.cost) r = c;
    }
    if (r && now) { r.nowCost = now.cost - r.cost; r.nowNext = now.next; }      // what stopping at the end of this lap would cost, and what to fit
    return r;
  };
})(typeof window !== 'undefined' ? window : globalThis);
