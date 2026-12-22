/* The factory. A team is a number of people, shared out over six areas: five on this year's car and one on
 * next year's. Every race the people in an area bring its next upgrade closer. When it is ready it goes
 * straight on the car. Some work, some do not. More people make upgrades come sooner and likelier to work,
 * but each person costs money every race, parts included, and that money counts towards a cost cap.
 * A team that is behind in an area finds more there, because the best cars show what is possible.
 *
 * Now and then a team spots something the rules forgot to forbid: a special part. It puts them a step ahead
 * until the others have copied it. Rival teams play by exactly the same rules.
 *
 * All state is plain data, one record per team:
 *   fix    what the car is born with, on top of RM.TEAMS     add    what upgrades have added
 *   people on the payroll                                    on     how many of them work in each area
 *   work   progress towards each area's next upgrade         crew   people times work, for the average number on it
 *   n      upgrades that worked, which leave less to find    learn  failures in a row, which teach something
 *   next   work done on next year's car                      spent  money that counts towards the cap
 *   has    special parts on the car                          copy   the one being copied, got: work done on each
 *   sites  buildings and when each will be ready             cut    people lost next season for breaking the cap */
(function (root) {
  'use strict';
  const RM = root.RM, clamp = (v, a, b) => v < a ? a : v > b ? b : v, half = v => Math.round(v * 2) / 2;
  /* fx: what one upgrade that works does to the car. work: people times races for one. odds: chance that it works.
   * parts: what the upgrades are called, in turn. */
  RM.AREAS = [
    { key: 'aero', name: 'Aerodynamics', text: 'Faster corners and less drag', fx: { aero: 0.0050, drag: -0.006 }, work: 26, odds: 0.60, parts: ['floor', 'front wing', 'rear wing', 'sidepods', 'diffuser', 'engine cover'] },
    { key: 'engine', name: 'Engine', text: 'More power, worth most on long straights', fx: { power: 0.017 }, work: 27, odds: 0.60, parts: ['turbo', 'cylinder head', 'exhaust', 'air intake', 'fuel system', 'pistons'] },
    { key: 'grip', name: 'Grip and brakes', text: 'Later braking and quicker out of slow corners', fx: { grip: 0.0010, brake: 0.012, trac: 0.007 }, work: 26, odds: 0.62, parts: ['suspension', 'brakes', 'differential', 'dampers', 'steering', 'brake ducts'] },
    { key: 'care', name: 'Reliability and tyres', text: 'Tyres that last longer, and fewer breakdowns', fx: { care: -0.025, fail: -0.15 }, work: 22, odds: 0.68, parts: ['cooling', 'wheel hubs', 'gearbox', 'hydraulics', 'wiring', 'wheel rims'] },
    { key: 'pit', name: 'Pit crew', text: 'Quicker stops with fewer mistakes', fx: { crew: 0.050, sure: 0.060 }, work: 10, odds: 0.72, parts: ['wheel guns', 'jacks', 'stop routine', 'wheel nuts', 'fuel rig', 'signal lights'] }
  ];
  RM.WORK = RM.AREAS.map(q => q.key).concat('next', 'copy');  // everywhere a person can be put
  RM.CREW = 3;                               // seconds a stop between a perfect crew and a hopeless one
  RM.PEOPLE = 36; RM.FEWEST = 20; RM.MOST = 110;             // a new team's staff, and the limits
  RM.PAY = 0.06;                             // m each person costs a race, with the parts they make
  RM.SIGNING = 0.25;                         // m to take somebody on, outside the cap
  RM.CAP = 36; RM.START_BUDGET = 24;                         // the cap pays for 60 people all season
  const FIELDS = ['power', 'aero', 'grip', 'drag', 'brake', 'trac', 'care', 'fail', 'crew', 'sure'], zero = () => Object.fromEntries(FIELDS.map(k => [k, 0])), none = L => Object.fromEntries(L.map(k => [k, 0])), KEYS = RM.AREAS.map(q => q.key);
  const NEXT = { aero: 0.014, grip: 0.0020, power: 0.010, drag: -0.010, trac: 0.012, brake: 0.012 };      // a whole new car, per unit of RM.nextGain
  const CARRY = 0.88, CARRY_RULES = 0.1, KEEP_RULES = 0.08, FADE = 0.90;
  // Seconds a lap for one unit of each, averaged over twelve circuits. Tyres, failures and stops are put in the same money,
  // from what they gain over whole weekends: kinder tyres also mean softer ones and a better place on the grid.
  const SEC = RM.SEC = { aero: 19.4, drag: -5.4, power: 8.1, grip: 52, brake: 2.8, trac: 5.9, care: -3.1, fail: -0.17, crew: 0.28, sure: 0.18 };

  /* ---------- special parts ---------- */
  /* All of them were real, and each once put a team a step ahead: `year` says when. `hard` is the work it takes
   * to copy: people times races. */
  RM.SPECIALS = [
    { key: 'diffuser', name: 'double diffuser', text: 'A second channel under the back of the car, through a gap in the wording of the rules. More downforce everywhere', year: 2009, fx: { aero: 0.024 }, hard: 50 },
    { key: 'duct', name: 'air duct', text: 'The driver covers a hole in the cockpit and the rear wing stops dragging. Much faster on the straights', year: 2010, fx: { drag: -0.055, power: 0.022 }, hard: 45 },
    { key: 'blown', name: 'blown diffuser', text: 'Exhaust gas fed under the car, even with the driver off the throttle. More downforce in every corner', year: 2011, fx: { aero: 0.021, trac: 0.012 }, hard: 65 },
    { key: 'turbo', name: 'split turbo', text: 'The two halves of the turbo at opposite ends of the engine. More power, and a neater car around it', year: 2014, fx: { power: 0.045, drag: -0.020 }, hard: 75 },
    { key: 'damper', name: 'mass damper', text: 'A weight on springs in the nose that keeps the car steady over bumps. More grip', year: 2006, fx: { grip: 0.0065, care: -0.05 }, hard: 45 },
    { key: 'pedal', name: 'second brake pedal', text: 'Brakes one rear wheel to help the car turn. Quicker through slow corners', year: 1997, fx: { trac: 0.040, grip: 0.0035 }, hard: 40 },
    { key: 'active', name: 'active suspension', text: 'Computers keep the car level at every speed. More grip and more downforce', year: 1992, fx: { grip: 0.0050, aero: 0.012 }, hard: 75 },
    { key: 'fan', name: 'cooling fan', text: 'It is there to cool the engine, they say. It also sucks the car to the road', year: 1978, fx: { aero: 0.018, grip: 0.0030 }, hard: 60 },
    { key: 'skirts', name: 'side skirts', text: 'Strips that seal the gap between the car and the road. More downforce', year: 1978, fx: { aero: 0.022 }, hard: 45 },
    { key: 'steer', name: 'pull-back steering wheel', text: 'The driver pulls the wheel to straighten the front tyres on the straights. Less drag, and tyres that last', year: 2020, fx: { drag: -0.035, care: -0.05, grip: 0.0025 }, hard: 55 },
    { key: 'gearbox', name: 'seamless gearbox', text: 'Engages the next gear before letting go of the last. No pause between gears', year: 2005, fx: { trac: 0.045, power: 0.012 }, hard: 50 },
    { key: 'wheels', name: 'cooled wheel rims', text: 'Small holes that carry heat away from the rear tyres. Tyres last much longer', year: 2018, fx: { care: -0.09, grip: 0.0035 }, hard: 45 }
  ];
  RM.special = k => RM.SPECIALS.find(q => q.key === k);
  // The gaps in a new set of rules: three special parts that somebody might think of.
  RM.newHoles = (r, was) => { const L = RM.SPECIALS.map(q => q.key).filter(k => !(was || []).includes(k)), out = []; while (out.length < 3) out.push(L.splice(Math.floor(r() * L.length), 1)[0]); return out; };
  // Chance that a winter's work turns one up. New rules leave the most to find.
  RM.specialOdds = (work, rules) => rules ? 0.46 * (1 - Math.exp(-work * work / 170000)) : 0.18 * (1 - Math.exp(-work * work / 105000));
  RM.specialWorth = k => worth(RM.special(k).fx);              // seconds a lap on an average circuit
  // Special parts that rivals have on their cars and this team does not, the most useful first.
  RM.toCopy = (dev, i) => [...new Set(dev.flatMap((F, j) => j === i ? [] : Object.keys(F.has)))].filter(k => !dev[i].has[k]).sort((a, b) => RM.specialWorth(b) - RM.specialWorth(a));
  RM.haveSpecial = (dev, k) => dev.map((F, i) => F.has[k] ? i : -1).filter(i => i >= 0);

  RM.freshFactory = people => { const F = { fix: zero(), add: zero(), has: {}, got: {}, copy: null, people: people || RM.PEOPLE, on: none(RM.WORK), work: none(KEYS), crew: none(KEYS), n: none(KEYS), learn: none(KEYS), next: 0, spent: 0, seq: 0, sites: {}, cut: 0 }; RM.shareOut(F, MIX); return F; };
  RM.freshDev = () => RM.TEAMS.map((_, i) => RM.freshFactory(i < 9 ? 59 - 2 * i : 0));      // the best teams are also the biggest
  // Rebuild every car: as born, plus its upgrades and special parts.
  RM.fitParts = function (dev) {
    RM.CARS = RM.TEAMS.map((t, i) => { const c = Object.assign({}, t); if (dev) { for (const k of FIELDS) c[k] += dev[i].fix[k] + dev[i].add[k]; for (const s in dev[i].has) { const f = RM.special(s).fx; for (const k in f) c[k] += f[k] * dev[i].has[s]; } } c.crew = clamp(c.crew, 0, 1.2); c.sure = clamp(c.sure, 0, 1); c.fail = Math.max(0.1, c.fail); c.care = Math.max(0.5, c.care); return c; });
  };
  RM.carLap = (track, spec) => RM.lapSim(track, track.line, RM.carSpec(spec, 30, 0.985)).time;
  const plus = (spec, fx, k) => { const c = Object.assign({}, spec); for (const f in fx) c[f] += fx[f] * k; return c; }, worth = fx => Object.keys(fx).reduce((a, k) => a + SEC[k] * fx[k], 0);
  // Seconds a lap that a change to the car is worth on a circuit.
  RM.fxWorth = (track, spec, fx, gain) => RM.carLap(track, spec) - RM.carLap(track, plus(spec, fx, gain));
  // The part of it a stopwatch does not show, in words.
  RM.fxText = (f, gain) => { const s = [], put = (v, a, b) => { if (Math.abs(v) >= 0.5) s.push(`${Math.abs(Math.round(v))}% ${v > 0 ? a : b}`); }; if (f.fail) put(-f.fail * gain * 100, 'fewer failures', 'more failures'); if (f.care) put(-f.care * gain * 100, 'less tyre wear', 'more tyre wear'); if (f.crew && Math.abs(f.crew * gain * RM.CREW) >= 0.05) s.push(`stops ${Math.abs(f.crew * gain * RM.CREW).toFixed(1)} s ${gain > 0 ? 'quicker' : 'slower'}`); if (f.sure) put(f.sure * gain * 45, 'fewer slips', 'more slips'); return s.join(', '); };
  // How far each team is behind the best one in an area, in seconds a lap.
  RM.areaGaps = k => { const f = Object.keys(RM.AREAS[k].fx), v = RM.CARS.map(c => f.reduce((a, q) => a + SEC[q] * c[q], 0)), top = Math.max(...v); return v.map(q => top - q); };

  /* ---------- people ---------- */
  RM.busy = F => RM.WORK.reduce((a, k) => a + F.on[k], 0);
  RM.idle = F => F.people - RM.busy(F);
  // Put everybody to work in given proportions, to the nearest whole person.
  RM.shareOut = function (F, mix) {
    const sum = RM.WORK.reduce((a, k) => a + (mix[k] || 0), 0) || 1, L = RM.WORK.map(k => { const v = F.people * (mix[k] || 0) / sum; F.on[k] = Math.floor(v); return [v - F.on[k], k]; }).sort((a, b) => b[0] - a[0]); for (let i = 0; RM.idle(F) > 0; i++) F.on[L[i % L.length][1]]++;
  };
  // Put n people in one area. If too few are free, the rest come from whichever other areas are biggest.
  RM.move = function (F, k, n) { F.on[k] = clamp(Math.round(n), 0, F.people); while (RM.idle(F) < 0) { const q = RM.WORK.filter(x => x !== k).sort((a, b) => F.on[b] - F.on[a])[0]; F.on[q]--; } };
  // People join or leave. Whoever joins is spread the way the rest are; whoever has nothing to do leaves first.
  RM.hire = function (F, by) {
    const was = F.people, now = clamp(was + by, RM.FEWEST, RM.MOST), idle = RM.idle(F), mix = Object.assign({}, F.on); F.people = now; if (now > was) { const free = idle; if (was > idle) { RM.shareOut(F, mix); if (free) unshare(F, free); } } else if (was - now > idle) RM.shareOut(F, mix); return now - was;
  };
  const unshare = (F, n) => { for (; n > 0; n--) { const k = RM.WORK.slice().sort((a, b) => F.on[b] - F.on[a])[0]; F.on[k]--; } };
  const MIX = { aero: 0.26, engine: 0.17, grip: 0.20, care: 0.11, pit: 0.08, next: 0.18 };
  /* A sensible way to share people out: more where the car is behind, more on next year's car as the season runs
   * out or when new rules are coming, and a group on copying when a rival has something special.
   * at: { round: races done, rounds, rules: new rules next season }. lean: 'now', 'next' or nothing. */
  RM.mixFor = function (dev, i, at, lean, taste) {
    const F = dev[i], left = at.rounds - at.round, p = at.round / Math.max(1, at.rounds - 1), mix = {}, todo = RM.toCopy(dev, i), want = todo.find(k => RM.special(k).hard - (F.got[k] || 0) <= F.people * 0.3 * (left - 1)); let car = 0;
    RM.AREAS.forEach((q, k) => { car += mix[q.key] = MIX[q.key] * (0.7 + 0.8 * clamp(RM.areaGaps(k)[i] / 0.5, 0, 1)) * (taste ? taste[k] : 1); });
    const next = lean === 'now' ? 0.06 : lean === 'next' ? 0.6 : left <= 1 ? 0.8 : at.rules ? 0.22 + 0.48 * p : 0.10 + 0.25 * p, copy = want && lean !== 'next' ? 0.24 : 0; for (const q of RM.AREAS) mix[q.key] *= (1 - next - copy) / car; mix.next = next; mix.copy = copy; if (copy) F.copy = want; return mix;
  };

  /* ---------- upgrades ---------- */
  const speed = F => 1 + 0.12 * RM.level(F, 'sim');
  // Behind the best in an area? Then there is more to find: up to three and a half times as much.
  RM.catchUp = gap => 1 + 1.9 * clamp(gap / 0.45, 0, 1.4);
  RM.upGain = (F, k, gap) => Math.pow(FADE, F.n[RM.AREAS[k].key]) * RM.catchUp(gap);
  // Races until the next upgrade, if nobody moves.
  RM.racesTo = (F, k) => { const q = RM.AREAS[k], n = F.on[q.key] * speed(F); return n ? Math.max(1, Math.ceil((q.work - F.work[q.key]) / n - 1e-9)) : Infinity; };
  RM.copyLeft = (F, key) => F.on.copy ? Math.max(1, Math.ceil((RM.special(key).hard - (F.got[key] || 0)) / (F.on.copy * speed(F)) - 1e-9)) : Infinity;
  // Its chance to work, from the average number of people on it. Failing teaches something.
  const chance = (F, k, people) => clamp(RM.AREAS[k].odds + 0.07 * RM.level(F, 'tunnel') + 0.013 * (people - 7) + 0.09 * F.learn[RM.AREAS[k].key] - 0.02 * F.n[RM.AREAS[k].key], 0.25, 0.95);
  RM.oddsNow = (F, k) => { const q = RM.AREAS[k], got = F.work[q.key]; return chance(F, k, (F.crew[q.key] + Math.max(0, q.work - got) * F.on[q.key]) / Math.max(q.work, got)); };
  /* A race goes by at the factory of team i. Returns { up: [{ area, name, gain, ok }], copied, cost }.
   * gain is a share of a full upgrade: about 1 when it works, less when it is weaker than hoped, 0 when it had to come off. */
  RM.workRace = function (F, i, r) {
    const out = { up: [], copied: null, cost: F.people * RM.PAY }, v = speed(F); F.spent += out.cost;
    RM.AREAS.forEach((q, k) => {
      const n = F.on[q.key], gap = RM.areaGaps(k)[i]; let w = n * v;
      while (w > 0) {
        const use = Math.min(w, q.work - F.work[q.key]); F.work[q.key] += use; F.crew[q.key] += use * n; w -= use; if (F.work[q.key] < q.work - 1e-9) break;
        const odds = chance(F, k, F.crew[q.key] / q.work), u = r(), g = r(), hit = r(), ok = u < odds, gain = (ok ? 0.85 + 0.35 * g : hit < 0.45 ? 0.15 + 0.35 * g : 0) * RM.upGain(F, k, gap), top = q.key === 'pit' ? RM.crewTop(F) : 0, m = q.key === 'pit' ? 1 + 0.5 * RM.level(F, 'pit') : 1;
        for (const f in q.fx) { let d = q.fx[f] * gain * m; if (top) d = Math.min(d, Math.max(0, (top - RM.CARS[i][f]) * 0.6)); F.add[f] += d; }
        out.up.push({ area: k, name: q.parts[F.seq++ % q.parts.length], gain, ok }); if (ok) { F.n[q.key]++; F.learn[q.key] = 0; } else F.learn[q.key] = Math.min(3, F.learn[q.key] + 1); F.work[q.key] = F.crew[q.key] = 0;
      }
    });
    if (!F.on.pit) for (const f of ['crew', 'sure']) if (RM.CARS[i][f] > 0.62) F.add[f] -= 0.006;      // a crew nobody works with gets rusty
    F.next += F.on.next;
    if (F.on.copy && F.copy) { const need = RM.special(F.copy).hard; F.got[F.copy] = (F.got[F.copy] || 0) + F.on.copy * v; if (F.got[F.copy] >= need - 1e-9) { out.copied = F.copy; F.has[F.copy] = Math.round((0.85 + 0.15 * r()) * 100) / 100; F.copy = null; } }
    return out;
  };
  // Nobody left to copy from, or the copy is finished: those people go back to the car.
  RM.endCopy = function (dev, i) { const F = dev[i], L = RM.toCopy(dev, i); if (L.includes(F.copy)) return false; if (L.length) { F.copy = L[0]; return false; } const n = F.on.copy; F.copy = null; F.on.copy = 0; for (let q = 0; q < n; q++) F.on[KEYS.concat('next').sort((a, b) => F.on[a] / MIX[a] - F.on[b] / MIX[b])[0]]++; return n > 0; };

  /* ---------- the pit crew ---------- */
  RM.crewTop = F => 0.94 + 0.08 * RM.level(F, 'pit');
  RM.crewTime = tm => (1 - tm.crew) * RM.CREW;                                         // s a stop takes longer than with a perfect crew. The very best, trained in their own centre, beat that
  RM.stopMean = tm => RM.TYRE_CHANGE + RM.crewTime(tm) + 0.18;      // s for a stop with little fuel
  RM.stopSlips = tm => 0.024 + 0.455 * Math.max(0, 1 - tm.sure);                         // share of stops where something goes wrong

  /* ---------- buildings ---------- */
  /* Paid for in cash, outside the cap. They take a few races to build and then work for good. */
  RM.SITES = [
    { key: 'tunnel', name: 'Wind tunnel', cost: [9, 14, 20], text: '7% better chance that any upgrade works, and 20% more from work on next year\'s car, for each level' },
    { key: 'sim', name: 'Simulator', cost: [9, 14, 20], text: 'Upgrades arrive 12% sooner, and your drivers and juniors improve faster, for each level' },
    { key: 'pit', name: 'Pit crew centre', cost: [4, 6, 9], text: 'Pit crew upgrades do 50% more, and the crew can get 0.24 s a stop quicker than it could without, for each level' }
  ];
  RM.siteCost = (k, lv) => RM.SITES.find(q => q.key === k).cost[lv]; RM.SITE_TIME = 4; RM.SITE_RUN = 0.10;      // races a level takes to build, m a race to run each one
  const site = (F, k) => (F.sites || (F.sites = {}))[k] || (F.sites[k] = { lv: 0, wait: 0 });
  RM.level = (F, k) => F.sites && F.sites[k] ? F.sites[k].lv : 0;
  RM.building = (F, k) => F.sites && F.sites[k] ? F.sites[k].wait : 0;
  RM.build = function (F, k) { const q = site(F, k), c = RM.siteCost(k, q.lv); q.wait = RM.SITE_TIME; return c; };
  RM.upkeep = F => RM.SITES.reduce((a, q) => a + RM.level(F, q.key), 0) * RM.SITE_RUN;
  // Builders at work. Returns the names of anything that opened.
  RM.raiseSites = F => RM.SITES.filter(q => { const s = F.sites && F.sites[q.key]; if (!s || !s.wait || --s.wait) return false; s.lv++; return true; }).map(q => q.name);

  /* ---------- money ---------- */
  RM.WIN = 3;                                                  // what the player's sponsors add when one of their cars wins a race
  RM.income = (points, rank) => Math.round((2.7 + points * 0.11 + (rank - 1) * 0.1) * 10) / 10;               // smaller teams get a little more
  // Nobody works for nothing. Out of money, a team loses people until it can pay the rest. Returns how many left.
  RM.unpaid = (F, money) => { if (money >= 0) return 0; const n = Math.min(F.people - RM.FEWEST, Math.max(2, Math.ceil(-money / RM.PAY / 4))); return n > 0 ? -RM.hire(F, -n) : 0; };
  // What breaking the cap leads to. `odds` is the chance the auditors find it.
  RM.capPenalty = over => { if (over < 0.05) return null; const p = over / RM.CAP, step = p <= 0.05 ? 0 : p <= 0.12 ? 1 : 2; return { fine: Math.max(0.5, half(over * 2)), points: [0, 20, 50][step], staff: [4, 8, 14][step], odds: Math.min(1, 0.5 + p * 6) }; };
  // After the last race. Returns the teams that were caught.
  RM.audit = function (dev, r) { return dev.map((F, i) => { const q = RM.capPenalty(F.spent - RM.CAP); return r() < (q ? q.odds : 0) ? Object.assign({ team: i, over: F.spent - RM.CAP }, q) : null; }).filter(Boolean).map(q => { dev[q.team].cut = q.staff; return q; }); };

  /* ---------- next year's car ---------- */
  RM.nextWork = (F, more) => (F.next + (more || 0)) * (1 + 0.20 * RM.level(F, 'tunnel'));
  RM.nextGain = (work, rules) => rules ? 6.6 * (1 - Math.exp(-work / 480)) : 1.9 * (1 - Math.exp(-work / 160));
  RM.nextWorth = (track, spec, work, rules) => RM.fxWorth(track, spec, NEXT, RM.nextGain(work, rules));
  /* Winter. In a normal year most of what a team has found carries over. When the rules change nearly all of it is
   * lost, special parts are forbidden, under a tenth of the old gaps is left, and the work done early on the new car decides.
   * Returns { found: [{ team, key }], holes }: who turned up something special, and the gaps in the rules now. */
  RM.newCars = function (dev, rules, r, holes) {
    const born = rules && RM.TEAMS.map((t, i) => Object.fromEntries(FIELDS.map(k => [k, t[k] + dev[i].fix[k] + (k === 'crew' || k === 'sure' ? dev[i].add[k] : 0)]))), mean = {}; if (rules) for (const k of FIELDS) mean[k] = born.reduce((a, c) => a + c[k], 0) / born.length;
    if (rules || !holes) holes = RM.newHoles(r, holes); const found = [];
    dev.forEach((F, i) => {
      const work = RM.nextWork(F) + KEYS.reduce((a, k) => a + F.work[k] * 0.5, 0);      // half-finished work is not wasted
      for (const k of FIELDS) {
        const men = k === 'crew' || k === 'sure'; if (rules) F.fix[k] = mean[k] + (born[i][k] - mean[k]) * (men ? 1 : KEEP_RULES) + (NEXT[k] || 0) * r.gauss() * 0.85 - RM.TEAMS[i][k];
        F.add[k] = F.add[k] * (men ? rules ? 0 : 1 : rules ? CARRY_RULES : CARRY) + (NEXT[k] || 0) * RM.nextGain(work, rules);
      }
      if (rules) F.has = {}; const L = holes.filter(k => !F.has[k]); if (r() < (L.length ? RM.specialOdds(work, rules) : 0)) { const key = L[Math.floor(r() * L.length)]; F.has[key] = 1; found.push({ team: i, key }); }
      F.got = {}; F.copy = null; for (const k of KEYS) { F.n[k] = rules ? 0 : F.n[k] >> 1; F.learn[k] = F.work[k] = F.crew[k] = 0; } F.next = F.spent = 0; if (F.cut) RM.hire(F, -F.cut); F.cut = 0; delete F.nerve; delete F.taste;
    });
    return { found, holes };
  };
  // Big rule changes come in season 3 and every third season after it.
  RM.nextRules = year => year + 3;

  /* ---------- rival teams ---------- */
  // Hire, let go and share people out before a race. at: { round: races done, rounds, rules: new rules next season }
  RM.rivalsPlan = function (dev, bank, own, r, at) {
    const left = at.rounds - at.round; dev.forEach((F, i) => {
      if (i === own) return; if (F.nerve === undefined) { F.nerve = r(); F.taste = RM.AREAS.map(() => Math.round(r.range(0.65, 1.35) * 100) / 100); } const bold = F.nerve > 0.92, limit = RM.CAP * (bold ? 1.02 + (F.nerve - 0.92) * 1.2 : 0.94 + F.nerve * 0.06);      // now and then somebody chances it
      const most = Math.floor((limit - F.spent) / RM.PAY / left), room = bank[i] - F.people * RM.PAY * 3; const came = RM.hire(F, F.people > most ? most - F.people : room > (bold ? -13 : 4) && F.people < most ? Math.min(bold ? 8 : 3, most - F.people) : room < (bold ? -15 : -4) ? -2 : 0); if (came > 0) bank[i] -= came * RM.SIGNING;
      if (at.round === 0 && r() < 0.35) { const k = r.pick(RM.SITES).key, lv = RM.level(F, k); if (lv < 3 && !RM.building(F, k) && bank[i] > RM.siteCost(k, lv) + 6) bank[i] -= RM.build(F, k); }
      RM.shareOut(F, RM.mixFor(dev, i, at, null, F.taste));
    });
  };
  // A race later. Returns news: what each rival fitted, gave up on or copied.
  RM.rivalsWork = function (dev, bank, own, r) {
    const news = []; dev.forEach((F, i) => {
      if (i === own) return; const w = RM.workRace(F, i, r); bank[i] = Math.max(0, bank[i] - w.cost - RM.upkeep(F)); RM.raiseSites(F);
      for (const q of w.up) news.push({ team: i, area: q.area, name: q.name, ok: q.gain > 0 }); if (w.copied) news.push({ team: i, special: w.copied, ok: true });
    }); return news;
  };

  // Seasons saved with earlier factories: engineers become people, half-built parts become work towards the next upgrade.
  RM.upgradeDev = dev => dev.map((d, i) => {
    if (d.on) return d; const F = RM.freshFactory(i < 9 ? 66 - 3 * i : 0);
    if (!d.jobs) { ['power', 'aero', 'grip', 'care', 'fail', 'crew'].forEach((k, q) => { F.fix[k] = (d.add && d.add[q]) || 0; }); return F; }
    for (const k of FIELDS) { F.fix[k] = d.fix[k] || 0; F.add[k] = d.add[k] || 0; } F.next = Math.round((d.next || 0) * 3.4); F.spent = d.spent || 0; F.sites = d.sites || {}; if (d.cut) F.cut = d.cut * 4;
    const area = ['aero', 'aero', 'aero', 'aero', 'grip', 'grip', 'engine', 'engine', 'care']; for (const j of [...(d.jobs || []), ...(d.shelf || [])]) { const k = area[j.part], q = RM.AREAS.find(a => a.key === k); F.work[k] = Math.min(q.work - 1, F.work[k] + (j.got === undefined ? 0.7 : j.got / j.need * 0.7) * q.work); F.crew[k] = F.work[k] * 7; } return F;
  });
  RM.fitParts(null);
})(typeof window !== 'undefined' ? window : globalThis);
