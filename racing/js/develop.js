/* The factory. A team has a fixed number of engineers and puts them on projects: new parts for this
 * year's car, or next year's car. A part costs money when it is started, takes one to three races, and
 * may not work. Its chance is known beforehand and paid tests raise it, but only running it in practice
 * tells. Spending counts towards a cost cap. Rival teams play by exactly the same rules.
 *
 * All state is plain data, one record per team:
 *   fix   what the car is born with, on top of RM.TEAMS     add   what this season's parts have added
 *   jobs  projects being worked on                          shelf finished parts nobody has tried yet
 *   next  work done on next year's car (engineer-races)     spent money that counts towards the cap
 *   drill what the pit crew practises between races         sites buildings and when each will be ready */
(function (root) {
  'use strict';
  const RM = root.RM, clamp = (v, a, b) => v < a ? a : v > b ? b : v, half = v => Math.round(v * 2) / 2;
  /* fx: what one full-sized success does to the car. work: engineers times races. cost: in millions.
   * val: seconds a lap that a lap time does not show, for the rivals' planning. */
  RM.PARTS = [
    { key: 'wing', name: 'Front wing', text: 'Downforce, and a sharper turn into slow corners', fx: { aero: 0.0050, grip: 0.0005 }, work: 6, cost: 4, odds: 0.70 },
    { key: 'floor', name: 'Floor', text: 'Most downforce of all, but hard to get right', fx: { aero: 0.0100 }, work: 9, cost: 6.5, odds: 0.60 },
    { key: 'rear', name: 'Rear wing', text: 'Less drag, so faster on long straights', fx: { drag: -0.015 }, work: 6, cost: 3.5, odds: 0.74 },
    { key: 'pods', name: 'Sidepods', text: 'Less drag and better cooling, so fewer failures', fx: { drag: -0.009, fail: -0.10 }, work: 7, cost: 4, odds: 0.68, val: 0.02 },
    { key: 'susp', name: 'Suspension', text: 'Grip in slow corners, and kinder to its tyres', fx: { grip: 0.0020, care: -0.02 }, work: 7, cost: 4, odds: 0.70, val: 0.02 },
    { key: 'brakes', name: 'Brakes', text: 'Later braking into every corner', fx: { brake: 0.035 }, work: 5, cost: 3, odds: 0.76 },
    { key: 'engine', name: 'Engine', text: 'More power, worth most on fast circuits', fx: { power: 0.014 }, work: 9, cost: 6, odds: 0.64 },
    { key: 'gearbox', name: 'Gearbox', text: 'Quicker out of slow corners, and fewer failures', fx: { trac: 0.022, fail: -0.10 }, work: 7, cost: 4.5, odds: 0.68, val: 0.02 },
    { key: 'wheels', name: 'Wheels and hubs', text: 'Quicker pit stops and longer tyre life', fx: { care: -0.045, crew: 0.05 }, work: 4, cost: 2.5, odds: 0.80, val: 0.07 }
  ];
  RM.SIZES = [{ name: 'Small step', gain: 0.7, work: 0.7, cost: 0.65, odds: 0.10 }, { name: 'Big step', gain: 1.8, work: 1.35, cost: 1.4, odds: -0.12 }];
  RM.CREW = 3;                               // seconds a stop between a perfect crew and a hopeless one
  RM.ENGINEERS = 12; RM.ON_JOB = 8;          // on the payroll, and at most on one part
  RM.CAP = 45; RM.START_BUDGET = 18; RM.NEXT_COST = 0.3; RM.TESTS = 2;
  const FIELDS = ['power', 'aero', 'grip', 'drag', 'brake', 'trac', 'care', 'fail', 'crew', 'sure'], zero = () => Object.fromEntries(FIELDS.map(k => [k, 0]));
  const NEXT = { aero: 0.014, grip: 0.0020, power: 0.010, drag: -0.010, trac: 0.012, brake: 0.012 };      // a whole new car, per unit of RM.nextGain
  const CARRY = 0.75, CARRY_RULES = 0.1;

  RM.freshFactory = () => ({ fix: zero(), add: zero(), done: RM.PARTS.map(() => 0), learn: RM.PARTS.map(() => 0), jobs: [], shelf: [], next: 0, nextEng: 0, staff: RM.ENGINEERS, spent: 0, seq: 0, drill: 0, chief: false, sites: {} });
  RM.freshDev = () => RM.TEAMS.map(RM.freshFactory);
  // Rebuild every car: as born, plus this season's parts.
  RM.fitParts = function (dev) {
    RM.CARS = RM.TEAMS.map((t, i) => { const c = Object.assign({}, t); if (dev) for (const k of FIELDS) c[k] += dev[i].fix[k] + dev[i].add[k]; c.crew = clamp(c.crew, 0, 1.1); c.sure = clamp(c.sure, 0, 1); c.fail = Math.max(0.1, c.fail); c.care = Math.max(0.5, c.care); return c; });
  };
  RM.carLap = (track, spec) => RM.lapSim(track, track.line, RM.carSpec(spec, 30, 0.985)).time;
  const plus = (spec, fx, k) => { const c = Object.assign({}, spec); for (const f in fx) c[f] += fx[f] * k; return c; };
  // Seconds a lap that `gain` full-sized steps of a part are worth on a circuit.
  RM.partWorth = (track, spec, part, gain) => RM.carLap(track, spec) - RM.carLap(track, plus(spec, RM.PARTS[part].fx, gain));
  // The part of it a stopwatch does not show, in words.
  RM.partExtra = (part, gain) => { const f = RM.PARTS[part].fx, s = [], put = (v, a, b) => { if (Math.abs(v) >= 0.5) s.push(`${Math.abs(Math.round(v))}% ${v > 0 ? a : b}`); }; if (f.fail) put(-f.fail * gain * 100, 'fewer failures', 'more failures'); if (f.care) put(-f.care * gain * 100, 'less tyre wear', 'more tyre wear'); if (f.crew && Math.abs(f.crew * gain * RM.CREW) >= 0.05) s.push(`stops ${Math.abs(f.crew * gain * RM.CREW).toFixed(1)} s ${gain > 0 ? 'quicker' : 'slower'}`); return s.join(', '); };

  /* ---------- projects ---------- */
  RM.jobGain = (F, part, size) => RM.SIZES[size].gain * Math.pow(0.86, F.done[part]);       // each success leaves less to find
  RM.jobCost = (part, size) => half(RM.PARTS[part].cost * RM.SIZES[size].cost);
  RM.jobWork = (part, size) => Math.max(2, Math.round(RM.PARTS[part].work * RM.SIZES[size].work));
  // Chance that it does what it should. More engineers on it help, and so does having failed at it before.
  RM.jobOdds = (F, part, size, eng) => clamp(RM.PARTS[part].odds + RM.SIZES[size].odds + 0.04 * RM.level(F, 'tunnel') + 0.025 * (eng - 4) + 0.08 * F.learn[part] - 0.03 * F.done[part], 0.2, 0.95);
  RM.testedOdds = odds => Math.min(0.97, odds + 0.4 * (1 - odds));
  RM.testCost = (q, F) => Math.max(0.5, half(RM.jobCost(q.part, q.size) * 0.25 * (F ? 1 - 0.25 * RM.level(F, 'sim') : 1)));
  RM.busy = F => F.jobs.reduce((a, j) => a + j.eng, F.nextEng);
  RM.idle = F => F.staff - RM.busy(F);
  RM.working = (F, part) => F.jobs.find(j => j.part === part) || F.shelf.find(j => j.part === part);
  RM.racesLeft = j => j.eng ? Math.ceil((j.need - j.got) / j.eng) : Infinity;              // races until it is finished
  // How a running project looks now: the average number of engineers over the whole of it decides.
  RM.oddsNow = (F, j) => RM.jobOdds(F, j.part, j.size, (j.sum + (j.need - j.got) * j.eng) / j.need);
  RM.startJob = function (F, part, size, eng) { const cost = RM.jobCost(part, size), j = { id: F.seq++, part, size, eng, need: RM.jobWork(part, size), got: 0, sum: 0 }; F.spent += cost; F.jobs.push(j); return cost; };
  RM.testPart = function (F, q) { const cost = RM.testCost(q, F); F.spent += cost; q.busy = true; return cost; };

  /* ---------- the pit crew ---------- */
  /* Two things make a crew: how fast it is (tm.crew) and how sure-handed (tm.sure). Both are practised, and
   * both slip a little without it. Practice counts towards the cap. */
  RM.DRILLS = [{ name: 'No practice', cost: 0 }, { name: 'Speed', cost: 0.3, crew: 0.022 }, { name: 'Clean stops', cost: 0.3, sure: 0.030 }, { name: 'Both', cost: 0.7, crew: 0.022, sure: 0.030 }];
  RM.CHIEF = { cost: 3, crew: 0.07, sure: 0.05 };              // a better crew chief, at most one a season
  RM.crewTop = F => 0.92 + 0.05 * RM.level(F, 'pit');
  RM.drillCrew = function (F, tm) {
    const q = RM.DRILLS[F.drill || 0], k = 1 + 0.35 * RM.level(F, 'pit'), top = RM.crewTop(F); for (const f of ['crew', 'sure']) { const now = tm[f] + F.fix[f]; F.fix[f] += q[f] ? Math.max(0, Math.min(q[f] * k, (top - now) * 0.35)) : now > 0.62 ? -0.006 : 0; } F.spent += q.cost; return q.cost;
  };
  RM.hireChief = function (F) { F.chief = true; F.fix.crew += RM.CHIEF.crew; F.fix.sure += RM.CHIEF.sure; F.spent += RM.CHIEF.cost; return RM.CHIEF.cost; };
  RM.stopMean = tm => RM.TYRE_CHANGE + Math.max(0, 1 - tm.crew) * RM.CREW + 0.18;      // s for a stop with little fuel
  RM.stopSlips = tm => 0.024 + 0.455 * Math.max(0, 1 - tm.sure);                         // share of stops where something goes wrong

  /* ---------- buildings ---------- */
  /* Paid for in cash, outside the cap. They take half a season to build and then work for good. */
  RM.SITES = [
    { key: 'tunnel', name: 'Wind tunnel', text: '4% better chance that any new part works, and 12% more from work on next year\'s car, for each level' },
    { key: 'sim', name: 'Simulator', text: 'Part tests cost 25% less, and your drivers and juniors improve faster, for each level' },
    { key: 'pit', name: 'Pit crew centre', text: 'Practice does 35% more, and the crew can become faster than any other, for each level' }
  ];
  RM.SITE_COST = [10, 16, 24]; RM.SITE_TIME = 4; RM.SITE_RUN = 0.15;      // m to build each level, races it takes, m a race to run each level
  const site = (F, k) => (F.sites || (F.sites = {}))[k] || (F.sites[k] = { lv: 0, wait: 0 });
  RM.level = (F, k) => F.sites && F.sites[k] ? F.sites[k].lv : 0;
  RM.building = (F, k) => F.sites && F.sites[k] ? F.sites[k].wait : 0;
  RM.build = function (F, k) { const q = site(F, k), c = RM.SITE_COST[q.lv]; q.wait = RM.SITE_TIME; return c; };
  RM.upkeep = F => RM.SITES.reduce((a, q) => a + RM.level(F, q.key), 0) * RM.SITE_RUN;
  // Builders at work. Returns the names of anything that opened.
  RM.raiseSites = F => RM.SITES.filter(q => { const s = F.sites && F.sites[q.key]; if (!s || !s.wait || --s.wait) return false; s.lv++; return true; }).map(q => q.name);

  // A race goes by at the factory. Returns what next year's car cost.
  RM.workRace = function (F) {
    for (const q of F.shelf) if (q.busy) { q.busy = false; q.tests++; q.odds = RM.testedOdds(q.odds); }
    for (const j of F.jobs) { const w = Math.min(j.eng, j.need - j.got); j.got += w; j.sum += w * j.eng; if (j.got >= j.need) F.shelf.push({ id: j.id, part: j.part, size: j.size, odds: RM.jobOdds(F, j.part, j.size, j.sum / j.need), tests: 0, busy: false }); }
    F.jobs = F.jobs.filter(j => j.got < j.need); F.next += F.nextEng; const cost = F.nextEng * RM.NEXT_COST; F.spent += cost; return cost;
  };
  // What a part turns out to do, as a share of a full-sized step. The same part always gives the same answer.
  RM.tryPart = function (F, q, seed) { const r = RM.rng((seed + q.id * 7717 + q.part * 131) >>> 0); for (let i = 0; i < 3; i++) r(); const u = r(), k = r(), hit = r(); return RM.jobGain(F, q.part, q.size) * (u < q.odds ? 0.85 + 0.4 * k : hit < 0.55 ? 0.1 + 0.4 * k : -0.15 - 0.45 * k); };
  RM.keepPart = function (F, q, gain) { const f = RM.PARTS[q.part].fx; for (const k in f) F.add[k] += f[k] * gain; F.shelf = F.shelf.filter(x => x !== q); if (gain > 0) F.done[q.part]++; F.learn[q.part] = 0; };
  RM.dropPart = function (F, q) { F.shelf = F.shelf.filter(x => x !== q); F.learn[q.part] = Math.min(2, F.learn[q.part] + 1); };      // the old part goes back on, and the next try starts wiser

  /* ---------- money ---------- */
  RM.income = (points, rank) => half(4 + points * 0.15 + (rank - 1) * 0.4);               // smaller teams get a little more
  // What breaking the cap leads to. `odds` is the chance the auditors find it.
  RM.capPenalty = over => { if (over < 0.05) return null; const p = over / RM.CAP, step = p <= 0.05 ? 0 : p <= 0.12 ? 1 : 2; return { fine: Math.max(0.5, half(over * 2)), points: [0, 20, 50][step], staff: [1, 2, 4][step], odds: Math.min(1, 0.5 + p * 6) }; };
  // After the last race. Returns the teams that were caught.
  RM.audit = function (dev, r) { return dev.map((F, i) => { const q = RM.capPenalty(F.spent - RM.CAP); return r() < (q ? q.odds : 0) ? Object.assign({ team: i, over: F.spent - RM.CAP }, q) : null; }).filter(Boolean).map(q => { dev[q.team].cut = q.staff; return q; }); };

  /* ---------- next year's car ---------- */
  RM.nextGain = (work, rules) => (rules ? 2.6 : 1) * (1 - Math.exp(-work / 38));
  RM.nextWorth = (track, spec, work, rules) => RM.carLap(track, spec) - RM.carLap(track, plus(spec, NEXT, RM.nextGain(work, rules)));
  /* Winter. In a normal year most of what a team has found carries over. When the rules change nearly
   * all of it is lost, old advantages shrink, and the work done early on the new car decides. */
  RM.newCars = function (dev, rules, r) {
    const born = rules && RM.TEAMS.map((t, i) => Object.fromEntries(FIELDS.map(k => [k, t[k] + dev[i].fix[k]]))), mean = {}; if (rules) for (const k of FIELDS) mean[k] = born.reduce((a, c) => a + c[k], 0) / born.length;
    dev.forEach((F, i) => {
      const work = F.next * (1 + 0.12 * RM.level(F, 'tunnel')) + [...F.jobs, ...F.shelf].reduce((a, j) => a + (j.got === undefined ? RM.jobWork(j.part, j.size) : j.got) * 0.5, 0);      // half-finished work is not wasted
      for (const k of FIELDS) {
        if (rules) F.fix[k] = mean[k] + (born[i][k] - mean[k]) * (k === 'crew' || k === 'sure' ? 1 : 0.55) + (NEXT[k] || 0) * r.gauss() * 0.22 - RM.TEAMS[i][k];
        F.add[k] = F.add[k] * (rules ? CARRY_RULES : CARRY) + (NEXT[k] || 0) * RM.nextGain(work, rules);
      }
      F.done = F.done.map(n => rules ? 0 : n >> 1); F.learn = F.learn.map(() => 0); F.jobs = []; F.shelf = []; F.next = F.nextEng = F.spent = 0; F.chief = false; F.staff = RM.ENGINEERS - (F.cut || 0); F.cut = 0; delete F.nerve;
    });
  };
  // Seasons between big rule changes. The first comes in season 3, so nobody meets one unprepared.
  RM.nextRules = (year, r) => year + 3 + (r() < 0.5 ? 1 : 0);

  /* ---------- rival teams ---------- */
  // Hand out engineers and start projects. at: { round: races done, rounds, rules: new rules next season, track }
  RM.rivalsPlan = function (dev, bank, own, r, at) {
    const left = at.rounds - at.round, p = at.round / Math.max(1, at.rounds - 1), base = RM.CARS[4], worth = at.track ? RM.PARTS.map((q, k) => RM.partWorth(at.track, base, k, 1) + (q.val || 0)) : RM.PARTS.map(() => 0.1);
    dev.forEach((F, i) => {
      if (i === own) return; if (F.nerve === undefined) F.nerve = r(); const limit = RM.CAP * (F.nerve > 0.86 ? 1.02 + (F.nerve - 0.86) * 0.7 : 0.94 + F.nerve * 0.06);      // now and then somebody chances it
      for (const j of F.jobs) if (j.got + j.eng * (left - 1) < j.need) j.eng = 0; F.nextEng = 0;
      F.drill = F.nerve > 0.7 ? 3 : F.nerve > 0.35 ? 1 + (at.round + i) % 2 : 0; const spare = limit - RM.DRILLS[F.drill].cost * left; if (!F.chief && RM.TEAMS[i].crew + F.fix.crew < 0.8 && at.round === 0 && bank[i] > 14 && r() < 0.3) bank[i] -= RM.hireChief(F);
      if (at.round === 0 && r() < 0.35) { const k = r.pick(RM.SITES).key, lv = RM.level(F, k); if (lv < 3 && !RM.building(F, k) && bank[i] > RM.SITE_COST[lv] + 6) bank[i] -= RM.build(F, k); }
      const want = left <= 1 ? F.staff : Math.round(F.staff * clamp((at.rules ? 0.2 + 0.65 * p : 0.6 * p * p) + r.range(-0.08, 0.08), 0, 1));
      for (let g = 0; g < 24 && RM.idle(F) - want >= 2 && left > 1; g++) {
        const k = Math.floor(r() * RM.PARTS.length), size = r() < 0.5 ? 1 : 0, eng = Math.min(RM.idle(F) - want, 3 + Math.floor(r() * 3)), cost = RM.jobCost(k, size);
        if (RM.working(F, k) || F.jobs.length > 3 || worth[k] * RM.jobGain(F, k, size) * RM.jobOdds(F, k, size, eng) / RM.jobWork(k, size) < r() * 0.022) continue;
        if (cost > bank[i] || F.spent + cost > spare || RM.jobWork(k, size) > eng * (left - 1)) continue; bank[i] -= RM.startJob(F, k, size, eng);
      }
      for (let n = Math.max(0, RM.idle(F) - want); n > 0; n--) { const j = F.jobs.filter(q => q.eng && q.eng < 6).sort((a, b) => RM.racesLeft(b) - RM.racesLeft(a))[0]; if (!j) break; j.eng++; }
      F.nextEng = clamp(Math.floor((spare - F.spent) / RM.NEXT_COST / left), 0, RM.idle(F));
    });
  };
  // A race later: rivals try what is finished. Returns news of what they fitted or gave up on.
  RM.rivalsWork = function (dev, bank, own, r, at) {
    const news = []; dev.forEach((F, i) => {
      if (i === own) return; bank[i] = Math.max(0, bank[i] - RM.workRace(F) - RM.drillCrew(F, RM.TEAMS[i]) - RM.upkeep(F)); RM.raiseSites(F); const left = at.rounds - at.round; if (left < 1) return;
      for (const q of F.shelf.slice()) {
        if (q.busy) continue; if (q.odds < 0.68 && !q.tests && left > 2 && RM.testCost(q, F) <= bank[i] && F.spent + RM.testCost(q, F) <= RM.CAP && r() < 0.6) { bank[i] -= RM.testPart(F, q); continue; }
        const g = RM.tryPart(F, q, Math.floor(r() * 1e9)); if (g > 0) RM.keepPart(F, q, g); else RM.dropPart(F, q); news.push({ team: i, part: q.part, ok: g > 0 });
      }
    }); return news;
  };

  // Seasons saved before the factory existed kept a level and a total for each of six parts.
  RM.upgradeDev = dev => dev.map(d => { if (d.jobs) { for (const k of FIELDS) { d.fix[k] = d.fix[k] || 0; d.add[k] = d.add[k] || 0; } const n = { drill: 0, chief: false, sites: {} }; for (const k in n) if (d[k] === undefined) d[k] = n[k]; return d; } const F = RM.freshFactory(); ['power', 'aero', 'grip', 'care', 'fail', 'crew'].forEach((k, q) => { F.fix[k] = (d.add && d.add[q]) || 0; }); return F; });
  RM.fitParts(null);
})(typeof window !== 'undefined' ? window : globalThis);
