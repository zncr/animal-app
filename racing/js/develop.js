/* Car development between races. Every team earns a budget from its results and spends it on parts,
 * so the pecking order shifts through the season. New parts rarely deliver exactly what was promised. */
(function (root) {
  'use strict';
  const RM = root.RM;
  RM.PARTS = [
    { key: 'power', name: 'Engine', step: 0.0160, text: 'More power down the straights' },
    { key: 'aero', name: 'Aerodynamics', step: 0.0065, text: 'More downforce for fast corners and braking' },
    { key: 'grip', name: 'Chassis', step: 0.0022, text: 'More grip, felt most in slow corners' },
    { key: 'care', name: 'Suspension', step: -0.045, text: 'Kinder to its tyres, so stints last longer' },
    { key: 'fail', name: 'Reliability', step: -0.18, text: 'Fewer mechanical failures' },
    { key: 'crew', name: 'Pit crew', step: 0.07, text: 'Quicker stops and fewer mistakes' }
  ];
  RM.MAX_LEVEL = 5; RM.START_BUDGET = 10;
  RM.CREW = 3;                               // seconds a stop between a perfect crew and a hopeless one
  RM.partCost = (k, level) => k > 3 ? 2 + level : 4 + 2 * level;
  RM.freshDev = () => RM.TEAMS.map(() => ({ level: RM.PARTS.map(() => 0), add: RM.PARTS.map(() => 0) }));

  // Rebuild every car from its launch specification plus the parts fitted so far.
  RM.fitParts = function (dev) {
    RM.CARS = RM.TEAMS.map((t, i) => { const c = Object.assign({}, t); if (dev) RM.PARTS.forEach((p, k) => { c[p.key] += dev[i].add[k]; }); c.crew = Math.min(1.1, c.crew); c.fail = Math.max(0.1, c.fail); return c; });
  };
  RM.carLap = (track, spec) => RM.lapSim(track, track.line, { mass: RM.PH.dry + 30, grip: 0.985 * spec.grip, power: spec.power, aero: spec.aero, drag: 1 }).time;
  // What the next step of a part should be worth, in words, at a given circuit.
  RM.partWorth = function (track, spec, k, amount) {
    const p = RM.PARTS[k], d = amount === undefined ? p.step : amount;
    if (k > 2) return p.key === 'care' ? `${Math.round(-d / spec.care * 100)}% less tyre wear` : p.key === 'fail' ? `${Math.round(-d / spec.fail * 100)}% fewer failures` : `${(d * RM.CREW).toFixed(1)} s off each stop`;
    return `${(RM.carLap(track, spec) - RM.carLap(track, Object.assign({}, spec, { [p.key]: spec[p.key] + d }))).toFixed(2)} s a lap`;
  };
  RM.fitPart = function (dev, team, k, r) { const got = RM.PARTS[k].step * r.range(0.7, 1.3); dev[team].level[k]++; dev[team].add[k] += got; return got; };

  RM.income = (points, rank) => Math.round((8 + points * 0.15 + (rank - 1) * 0.4) * 2) / 2;       // smaller teams get a little more, as with real wind-tunnel limits
  // Rival teams spend what they have. Returns what they fitted, for the news.
  RM.rivalsDevelop = function (dev, bank, own, r) {
    const news = [];
    RM.TEAMS.forEach((t, i) => {
      if (i === own) return;
      for (let g = 0; g < 8; g++) {
        const k = r.pick([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 5]), cost = RM.partCost(k, dev[i].level[k]);
        if (dev[i].level[k] >= RM.MAX_LEVEL || cost > bank[i]) continue;
        bank[i] -= cost; RM.fitPart(dev, i, k, r); news.push({ team: i, part: k });
      }
    });
    return news;
  };
  RM.fitParts(null);
})(typeof window !== 'undefined' ? window : globalThis);
