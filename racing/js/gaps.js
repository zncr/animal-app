/* Where the time went. Every step of a race is compared with a clean lap of the same piece of road in a
 * middling car, and the seconds lost or won are put down to whatever cost them. Because it is all
 * measured against the same lap, the differences between two cars add up to the gap between them. */
(function (root) {
  'use strict';
  const RM = root.RM, PH = RM.PH, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  // The order is also the order they are stored in, so new ones go at the end.
  const WHY = RM.GAPS = ['start', 'car', 'driver', 'tyres', 'fuel', 'orders', 'traffic', 'trouble', 'pits', 'caution', 'penalty', 'rest'], K = {}; WHY.forEach((k, i) => { K[k] = i; }); const OWN = ['car', 'driver', 'tyres', 'fuel', 'orders', 'trouble'].map(k => K[k]);
  const two = v => Math.round(v * 100) / 100;

  Object.defineProperties(RM.Race.prototype, Object.getOwnPropertyDescriptors({
    // Seconds a metre of road takes on the reference lap, and what each team's car is worth here.
    measure() {
      const t = this.track, V = t.ref.v, n = V.length, slow = new Float64Array(n); for (let i = 0; i < n; i++) slow[i] = 2 * t.line.ds[i] / (V[i] + V[(i + 1) % n]) / t.ds; let s = 0; for (const v of slow) s += v * t.ds;
      const m = this.clean = { slow, lap: s, car: RM.CARS.map(c => RM.lapSim(t, t.line, RM.carSpec(c, 30, 0.985)).time - t.lapTime) }; return m;
    },
    // What this car, as it is now, should lose on every clean lap: seconds, by cause. The reference car carries 30 kg of fuel.
    own(c) {
      const t = this.track, y = c.tyre, h = y.h, g = x => t.lapTime * (Math.pow(Math.max(0.3, x), -t.kGrip) - 1), o = c.own || (c.own = new Float64Array(OWN.length));
      const feel = 1 - 0.055 * clamp(1 - y.heat, 0, 1) - 0.12 * Math.max(0, Math.max(h[0], h[1], h[2], h[3]) - 1.06) - 0.018 * Math.max(...y.flat) - 0.02 * y.grain - 0.012 * y.pick, E = RM.ERS[c.ers].kw;
      o[0] = this.clean.car[c.team]; o[1] = g(RM.driverGrip(c.skill, this.wet) * c.form); o[2] = g(RM.tyreGrip(y.c, y.wear, this.wet) * feel); o[3] = t.kFuel * (c.fuel - 30);
      o[4] = g(RM.PACE[c.pace].grip / 0.985) - (RM.ENGINE[c.engine].power - 1 + (E < 0 ? E * 1e3 / PH.power : 0)) * 18; o[5] = 3 * c.dmg; return o;
    },
    account(run, dt) {
      if (this.quali || !this.cars[0].lost) return; const m = this.clean || this.measure(), t = this.track, P = t.pit;
      for (const c of this.cars) if (c.player && c.state === 'out' && !c.outAt) { const o = this.order.filter(q => q !== c && q.state !== 'out'), up = o.filter(q => q.D > c.D).pop(); c.outAt = [o[0], up, this.cars[c.id ^ 1]].map(q => q && q.state !== 'out' ? { id: q.id, v: q.lost.map(two) } : null); }
      for (const c of run) {
        if (c.state !== 'race') continue; const A = c.lost, road = (c.D - c.pD) * m.slow[this.node(c.pD)], gone = dt - road, u = road / m.lap;
        if (c.pit || (c.order && this.pitThisLap(c) && this.x(c) > P.a - 240 && this.x(c) < P.a + 60)) { const pen = c.pit && c.pit.phase === 'stop' && c.pit.t <= c.pit.pen; A[pen ? K.penalty : K.pits] += gone; continue; }
        if (this.slow || (this.sc && this.sc.phase === 'leave')) { A[K.caution] += gone; continue; }
        if (c.D < t.L) { A[K.start] += gone; continue; }
        if (!(c.ownT > this.time)) { this.own(c); c.ownT = this.time + 0.4; }
        const o = c.own; let left = gone; for (let i = 0; i < 6; i++) { const s = o[i] * u; A[OWN[i]] += s; left -= s; }
        const err = this.time - (c.erred || -99) < 6 || c.slipT > 0 || c.wide || c.flat || c.cruise, near = c.near.length || c.held || c.waving || (c.ahead && c.aGap < c.v * 1.1);
        A[err ? K.trouble : near ? K.traffic : K.rest] += left;
      }
    }
  }));

  /* One car against another: { total, rows: [{ why, s }] }, with + for time lost to them. The two cars
   * may be laps apart, and then the laps count at the pace of the reference lap. */
  RM.gapTo = function (R, c, o) {
    if (!c || !o || !c.lost || !o.lost || !R.clean) return null; let a, b, total;
    if (c.state === 'out') { const q = (c.outAt || []).find(w => w && w.id === o.id); if (!q) return null; a = c.lost.slice(); b = q.v.slice(); total = a.reduce((x, y) => x + y, 0) - b.reduce((x, y) => x + y, 0); }
    else {
      if (o.state !== 'done' || c.state !== 'done') return null;
      const full = q => { const v = q.lost.slice(), all = q.finish - R.green - q.laps * R.clean.lap; v[K.penalty] += q.finish - q.lapT0; v[K.rest] += all - v.reduce((x, y) => x + y, 0); return v; }; a = full(c); b = full(o); total = c.finish - o.finish + (o.laps - c.laps) * R.clean.lap;
    }
    return { total, rows: WHY.map((why, i) => ({ why, s: a[i] - b[i] })) };
  };

  /* ---------- in words ---------- */
  const NAME = { start: 'Grid place and first lap', car: 'Car speed', driver: 'Driver speed', tyres: 'Tyres', fuel: 'Fuel weight', orders: 'Pace and engine orders', traffic: 'Other cars', trouble: 'Mistakes and damage', pits: 'Pit stops', caution: 'Safety car', penalty: 'Penalties', rest: 'Everything else' };
  const TIP = {
    start: 'Less fuel in qualifying puts you further up the grid, at the price of an earlier stop.', driver: 'Their driver was quicker. A faster driver, or one in better form, wins this back.',
    tyres: 'Stop a little sooner, or drive steadily in the middle of a stint so the tyres last.', fuel: 'Your car was heavier for longer. Shorter stints make it lighter.', orders: 'They drove harder than you. The laps just before a stop are the cheapest ones to push on.',
    traffic: 'You lost time behind and beside other cars. Fill the battery and attack on a long straight. Stopping laps early just to get past rarely pays.', trouble: 'Slips come more often on worn tyres and when driving flat out.',
    pits: 'One stop fewer saves time if the tyres can take it.', caution: 'The safety car came at a bad moment for you. A stop while it is out costs about half.', penalty: 'Your driver broke the rules, and that time is simply gone.'
  };
  const family = c => c.name.split(' ').pop(), last = (R, c) => (R.cars.some(o => o !== c && family(o) === family(c)) ? c.name[0] + '. ' : '') + family(c), sec = v => Math.abs(v).toFixed(1) + ' s', stood = (c, whose) => c.stops ? `${whose} ${c.stops === 1 ? '1 stop' : c.stops + ' stops'} stood ${sec(c.stood)}` : `${whose} car never stopped`;
  // Who a car can be compared with. A car that retired is compared with where the others were at that moment.
  RM.gapRivals = function (R, c) {
    const out = [], put = (o, role) => { if (o && o !== c && !out.some(q => q.o === o) && RM.gapTo(R, c, o)) out.push({ o, role }); }, mate = R.cars[c.id ^ 1];
    if (c.state === 'out') { const q = c.outAt || [], car = w => w && R.cars[w.id]; put(car(q[0]), 'Leader'); put(car(q[1]), 'Car ahead'); } else { put(R.order[0], 'Winner'); put(R.order[c.pos - 2], 'Car ahead'); if (c.pos === 1) put(R.order[1], 'Second'); }
    put(mate, 'Your other car'); return out;
  };
  RM.gapStory = function (R, c, o) {
    const g = RM.gapTo(R, c, o); if (!g) return null; const small = g.rows.filter(q => q.why !== 'rest' && Math.abs(q.s) < 0.5), rows = g.rows.filter(q => q.why !== 'rest' && Math.abs(q.s) >= 0.5).sort((a, b) => b.s - a.s), rest = g.rows[K.rest].s + small.reduce((a, q) => a + q.s, 0);
    const lap = R.clean.car[c.team] - R.clean.car[o.team], note = { start: `You started P${c.grid}, they started P${o.grid}`, car: `${Math.abs(lap).toFixed(2)} s a lap ${lap > 0 ? 'slower' : 'faster'} here`, driver: 'Skill and form', tyres: 'Type, wear and heat', traffic: 'Held up, side by side, slipstream and DRS', pits: `${stood(c, 'Your')}, ${stood(o, 'their')}${c.queued > 1 ? `. You waited ${sec(c.queued)} for your other car` : o.queued > 1 ? `. They waited ${sec(o.queued)} for their other car` : ''}`, penalty: c.pens.concat(o.pens).length ? `Yours ${c.pens.reduce((a, p) => a + p.sec, 0)} s, theirs ${o.pens.reduce((a, p) => a + p.sec, 0)} s` : '' };
    const main = rows[0], best = rows[rows.length - 1], race = rows.find(q => q.why !== 'car' && q.why !== 'driver'), who = last(R, o), down = c.state === 'done' ? o.laps - c.laps : 0;
    let head = c.state === 'out' ? `Out on lap ${c.outLap + 1}, ${sec(g.total)} ${g.total > 0 ? 'behind' : 'ahead of'} ${who} at that moment.` : down > 0 ? `P${c.pos}, ${down === 1 ? 'a lap' : down + ' laps'} down on ${who}, or about ${sec(g.total)}.` : down < 0 ? `P${c.pos}, ${down === -1 ? 'a lap' : -down + ' laps'} up on ${who}, or about ${sec(g.total)}.` : `P${c.pos}, ${sec(g.total)} ${g.total > 0 ? 'behind' : 'ahead of'} ${who}.`;
    if (g.total > 0 && main && main.s > 0) head += ` ${NAME[main.why]} cost the most.`; else if (best && best.s < 0) head += ` ${NAME[best.why]} won the most.`;
    let tip = ''; const say = k => k !== 'pits' ? TIP[k] : c.queued > 3 ? 'Both your cars came in together and the second had to wait. Stop them a lap apart.' : c.stops > o.stops ? TIP.pits : c.stood > o.stood + 2 ? 'You stood still for longer. Take less fuel at a stop, and give the pit crew more people.' : 'You were held up in the pit lane. Stop on a lap when fewer cars come in.'; if (main && main.s >= 2) { if (main.why === 'car') { const w = [0, 1, 2].map(k => [k, RM.areaGaps(k)[c.team] - RM.areaGaps(k)[o.team]]).sort((a, b) => b[1] - a[1])[0]; tip = w[1] > 0.02 ? `The car is work for the factory, and you are furthest behind them in ${RM.AREAS[w[0]].name.toLowerCase()}.` : 'The car is work for the factory.'; } else tip = say(main.why); if (race && race !== main && race.s >= 3) tip += ` On the day itself, ${NAME[race.why].toLowerCase()} cost the most. ${say(race.why)}`; }
    return { total: g.total, head, tip, rows: rows.map(q => ({ why: q.why, name: NAME[q.why], note: note[q.why] || '', s: q.s })).concat(Math.abs(rest) >= 0.05 ? [{ why: 'rest', name: NAME.rest, note: '', s: rest }] : []) };
  };

  /* ---------- on the result page ---------- */
  RM.gapView = function (el, R) {
    const L = R.order.filter(c => c.player).map(c => ({ c, foes: RM.gapRivals(R, c), i: 0 })).filter(q => q.foes.length); el.hidden = !L.length; if (el.hidden) return void (el.innerHTML = '');
    const card = (q, k) => {
      const s = RM.gapStory(R, q.c, q.foes[q.i].o), won = Math.max(0, ...s.rows.map(r => -r.s)), lost = Math.max(0, ...s.rows.map(r => r.s)), all = won + lost || 1, z = won / all * 100;
      return `<article><h3>${q.c.name}</h3><div class="seg" role="group" aria-label="Compare ${q.c.name} with">${q.foes.map((f, i) => `<button data-k="${k}" data-i="${i}" aria-pressed="${i === q.i}">${f.role}<small>${last(R, f.o)}</small></button>`).join('')}</div><p>${s.head}</p>
        <ul>${s.rows.map(r => { const w = Math.abs(r.s) / all * 100; return `<li><div>${r.name}${r.note ? `<small>${r.note}</small>` : ''}</div><u aria-hidden="true"><i class="${r.s > 0 ? 'l' : 'w'}" style="left:${(r.s > 0 ? z : z - w).toFixed(2)}%;width:${w.toFixed(2)}%"></i><s style="left:${z.toFixed(2)}%"></s></u><b>${sec(r.s)} ${r.s > 0 ? 'lost' : 'won'}</b></li>`; }).join('')}</ul>${s.tip ? `<p class="note">${s.tip}</p>` : ''}</article>`;
    };
    el.innerHTML = `<h2>Where you won and lost time</h2><div class="gaps">${L.map(card).join('')}</div>`;
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = +b.dataset.k; L[k].i = +b.dataset.i; const A = el.querySelectorAll('article')[k]; A.outerHTML = card(L[k], k); el.querySelectorAll('article')[k].querySelector(`[data-i="${b.dataset.i}"]`).focus({ preventScroll: true }); };
  };
})(typeof window !== 'undefined' ? window : globalThis);
