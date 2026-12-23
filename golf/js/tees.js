/* The tee sheet. Tee times go out every eight, ten or twelve minutes. People ring up as much as six days ahead and are given the nearest time to the
 * one they wanted at which the holes will be clear for them. They pay the price they were told when they booked. Those who
 * have not booked can still turn up, and the starter fits them in between the booked times.
 *
 * W.sheet = { days: { day: [row] }, no: { day: people who found no time }, per: what an expected golfer has been worth, in green fees }
 * row = { t: number of the tee time, n: people, w: name, k: [ids of the holes, in order], f: price a hole, m: [ids] when they are members,
 *         o: the share of people the weather was expected to let come, s: 0 still to come, 1 here or been, 2 called off,
 *         q: the society they belong to, which pays one bill for all of them at the end of the day (society.js) } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp;
  const EVERY = (GT.TEE_EVERY = 8), // minutes
    AHEAD = (GT.TEE_AHEAD = 6), // days
    FIRST = 4, // 6:32, when the first group can have walked from the gate to the tee
    LAST = 90, // 18:00
    WAIT = 3, // how many seconds a hole they may be expected to wait, or hold others up, for a time to be offered
    LOOK = 20; // how many times of eight minutes earlier or later than they wanted people will accept
  // How many of the people who will book in the end have done so: six days before, five days before, and so on to the day itself.
  const RAMP = [0.08, 0.18, 0.3, 0.45, 0.64, 1];
  const share = W => 0.5 + W.stars * 0.05,
    MEMBERS = 0.7;

  // How closely the day is filled. gap: minutes between tee times. wait: seconds a hole they may hold others up. spare: how long a queue
  // those who turn up without a time will be let into. A time is still counted in eights of minutes, so 1.25 is ten minutes past.
  GT.GAPS = [
    { gap: 8, name: '8', wait: 3, spare: 12, line: 'As many golfers as will fit. They queue at the slow holes.' },
    { gap: 10, name: '10', wait: 1.6, spare: 6, line: 'Room to breathe. A few fewer golfers, and shorter queues.' },
    { gap: 12, name: '12', wait: 0.7, spare: 2.5, line: 'A calm, unhurried day. Fewer golfers, so charge them for it.' },
    { gap: 14, name: '14', wait: 0.3, spare: 1.2, line: 'The whole hole to themselves. The fewest golfers and hardly any queues.' },
  ];
  GT.gapOf = W => GT.GAPS[W.gap || 0] || GT.GAPS[0];
  const stepOf = W => GT.gapOf(W).gap / EVERY,
    free1 = (taken, t, step) => !taken.some(q => Math.abs(q - t) < step - 0.01);
  GT.setGap = (W, k) => { W.gap = clamp(Math.round(+k) || 0, 0, GT.GAPS.length - 1); };
  GT.teeTod = t => GT.OPEN + (t * EVERY) / 60;
  const secs = tod => ((tod - GT.S.tod) * GT.DAY) / (GT.SHUT - GT.OPEN); // from now until an hour of today
  const sheetOf = W => W.sheet || (W.sheet = { days: {}, no: {}, per: 0 });
  const rowsOn = (W, day) => (W.sheet && W.sheet.days[day]) || [];
  GT.teeRows = (W, day) => rowsOn(W, day).slice().sort((a, b) => a.t - b.t);

  // What to expect of the coming days. Worked out again every few seconds.
  let expects = new Map(),
    expectsAt = -9,
    expectsOf = '';
  function expect(W, day) {
    const S = GT.S,
      key = `${W.id}.${S.day}.${W.rev}.${W.fee}.${W.feeEnd}.${W.offCut}.${W.event ? W.event.day + W.event.state : ''}`;
    if (key !== expectsOf || S.played - expectsAt > 4 || S.played < expectsAt) {
      expects = new Map();
      expectsAt = S.played;
      expectsOf = key;
    }
    if (!expects.has(day)) expects.set(day, GT.golfOn(W, day));
    return expects.get(day);
  }

  /* ---------- ringing up ---------- */
  let plans = new Map(); // day to {key, T}: when each hole is wanted that day
  function timesOf(W, day) {
    const rows = rowsOn(W, day).filter(r => r.s !== 2),
      key = `${W.id}.${W.rev}.${rows.length}.${GT.openHoles(W).length}`,
      had = plans.get(day);
    if (had && had.key === key) return had.T;
    const T = GT.sheetTimes(W, rows);
    plans.set(day, { key, T });
    return T;
  }
  // The time somebody would like: more people want the middle of the morning than six o'clock.
  function wish(q, r) {
    for (let k = 0; k < 40; k++) {
      const t = r.int(FIRST, LAST);
      if (r() * 0.16 * Math.max(q.busy, q.quiet) < GT.golfAt(GT.teeTod(t), q)) return t;
    }
    return r.int(FIRST, LAST);
  }
  // The free time nearest to the one they want, with the holes they would play. If they cannot have as many holes as they would like,
  // they ask again for fewer. Null if there is nothing near enough.
  function offer(W, day, want, n) {
    const taken = rowsOn(W, day).filter(r => r.s !== 2).map(r => r.t),
      G = GT.gapOf(W),
      step = stepOf(W),
      at = Math.round(want / step) * step,
      T = timesOf(W, day);
    for (const many of GT.holesWanted(GT.openHoles(W).length))
      for (let k = 0; k <= (LOOK / step) * 2; k++) {
        const t = at + (k % 2 ? (k + 1) / 2 : -k / 2) * step;
        if (t < FIRST || t > LAST || !free1(taken, t, step)) continue;
        const run = GT.sheetRun(W, T, n, t * EVERY * (GT.DAY / ((GT.SHUT - GT.OPEN) * 60)), many);
        if (run && run.wait <= G.wait) return { t, holes: run.holes };
      }
    return null;
  }
  // The same for a society, which wants to know about several times in a row before it books any. rows: what is on the sheet so far.
  GT.offerTee = function (W, rows, want, n, holes, near) {
    const taken = rows.map(r => r.t),
      step = stepOf(W),
      at = Math.round(want / step) * step,
      T = GT.sheetTimes(W, rows);
    for (let k = 0; k <= near * 2; k++) {
      const t = at + (k % 2 ? (k + 1) / 2 : -k / 2) * step;
      if (t < FIRST || t > LAST || !free1(taken, t, step)) continue;
      const run = GT.sheetRun(W, T, n, t * EVERY * (GT.DAY / ((GT.SHUT - GT.OPEN) * 60)), holes);
      if (run && run.wait <= WAIT * 1.5) return { t, holes: run.holes };
    }
    return null;
  };
  GT.addTee = function (W, day, row) {
    const S = sheetOf(W);
    (S.days[day] = S.days[day] || []).push(row);
    plans.delete(day);
    GT.emit('booked', { day, row });
  };
  GT.dropTees = function (W, day, id) {
    if (W.sheet && W.sheet.days[day]) W.sheet.days[day] = W.sheet.days[day].filter(r => r.q !== id);
    plans.delete(day);
  };
  /* A group asks for a time. who: {n, name} or {members: [members]}. Gives the new row, or null if the sheet is too full. */
  GT.bookTee = function (W, day, who, want) {
    if (!GT.openHoles(W).length || GT.closedOn(W, day)) return null;
    const S = sheetOf(W),
      q = expect(W, day),
      n = who.members ? who.members.length : who.n,
      got = offer(W, day, want === undefined ? wish(q, GT.R) : want, n);
    if (!got) return null;
    const row = {
      t: got.t,
      n,
      w: who.members ? who.members[0].name : who.name,
      k: got.holes,
      f: who.members ? 0 : GT.feeNow(W, GT.teeTod(got.t), day),
      o: Math.round(q.sky * 100) / 100,
      s: 0,
    };
    if (who.members) row.m = who.members.map(m => m.id);
    (S.days[day] = S.days[day] || []).push(row);
    GT.emit('booked', { day, row });
    return row;
  };
  // How many days lie between a day and each member's nearest booking.
  function apart(W, day, only) {
    const near = new Map();
    for (const d in W.sheet ? W.sheet.days : {}) {
      if (only && +d !== day) continue;
      for (const r of W.sheet.days[d]) if (r.m && r.s !== 2) for (const id of r.m) near.set(id, Math.min(near.has(id) ? near.get(id) : 99, Math.abs(d - day)));
    }
    return id => (near.has(id) ? near.get(id) : 99);
  }
  GT.bookedToday = W => apart(W, GT.S.day, true);

  const calls = {}; // people who are about to ring up, by how many days ahead
  const party = () => {
    const r = GT.R();
    return r < 0.1 ? 1 : r < 0.44 ? 2 : r < 0.7 ? 3 : 4;
  };
  function ring(dt, W) {
    const part = dt / GT.DAY,
      S = GT.S;
    for (let k = 1; k <= AHEAD; k++) {
      const day = S.day + k,
        q = expect(W, day),
        c = calls[k] || (calls[k] = { golf: 0, member: 0, size: party() }),
        more = (RAMP[AHEAD - k] - (RAMP[AHEAD - k - 1] || 0)) * part * q.sky;
      c.golf += q.golf * share(W) * more;
      c.member += q.member * MEMBERS * more;
      if (c.golf >= c.size) {
        c.golf -= c.size;
        const n = c.size;
        c.size = party();
        // When a day is full, most people will take the day before or the day after.
        const who = { n, name: GT.personName(GT.R) },
          near = GT.R() < 0.7 ? [day - 1, day + 1].filter(d => d > S.day && d <= S.day + AHEAD) : [];
        if (![day, ...near].some(d => GT.bookTee(W, d, who))) sheetOf(W).no[day] = (sheetOf(W).no[day] || 0) + n / (q.sky || 1);
      }
      if (c.member >= 1) {
        const L = [],
          gap = apart(W, day);
        while (c.member >= 1 && L.length < 4) {
          c.member--;
          const m = GT.nextMember(W, day, id => (L.some(p => p.id === id) ? 0 : gap(id)));
          if (m) L.push(m);
          if (GT.R() < 0.3) break;
        }
        if (L.length) GT.bookTee(W, day, { members: L });
      }
    }
  }

  /* ---------- the day itself ---------- */
  GT.toCome = W => rowsOn(W, GT.S.day).filter(r => !r.s);
  // The next group whose turn it is to come through the gate. Bad weather makes some of them ring and call it off.
  GT.nextBooked = function (W) {
    if (GT.closedOn(W, GT.S.day)) return null;
    for (const r of rowsOn(W, GT.S.day)) {
      if (r.s || (GT.matchRow && GT.matchRow(W, r))) continue;
      const left = secs(GT.teeTod(r.t));
      if (left > 40 || left > GT.setOut(W, r)) continue;
      if (left < -8 || (!r.q && GT.R() > GT.skyNow() / (r.o || 1))) {
        r.s = 2;
        continue;
      }
      r.s = 1;
      return r;
    }
    return null;
  };
  // What share of today's people have not booked, and may still turn up at the gate.
  GT.walkIns = function (W) {
    const day = GT.S.day,
      q = expect(W, day);
    let golf = (W.sheet && W.sheet.no[day]) || 0,
      member = 0;
    for (const r of rowsOn(W, day))
      if (r.m) member += r.n / (r.o || 1);
      else golf += r.n / (r.o || 1);
    return { golf: q.golf > 0 ? clamp(1 - golf / q.golf, 0.1, 1) : 1, member: q.member > 0 ? clamp(1 - member / q.member, 0, 1) : 1 };
  };
  GT.turnedDown = W => (W.sheet && W.sheet.no[GT.S.day]) || 0;

  /* ---------- what is coming in ---------- */
  const worth = r => (r.m ? 0 : r.f * r.n * r.k.length),
    billed = (W, id) => !!W.soc && W.soc.days.some(q => q.id === id); // a society that has not paid yet
  /* One day of the sheet: {groups, people, members, booked: green fees booked, came: of those, already paid, off: groups called off, no: people who found
   * no time, likely: green fees to expect in all, closed}. */
  GT.teeDay = function (W, day) {
    const o = { day, groups: 0, people: 0, members: 0, booked: 0, came: 0, off: 0, no: Math.round((W.sheet && W.sheet.no[day]) || 0), likely: 0, closed: GT.closedOn(W, day) };
    for (const r of rowsOn(W, day)) {
      if (r.s === 2) {
        o.off++;
        continue;
      }
      o.groups++;
      o.people += r.n;
      if (r.m) o.members += r.n;
      o.booked += worth(r);
      if (r.q) o.society = r.q;
      if (r.s === 1 && !(r.q && billed(W, r.q))) o.came += worth(r);
    }
    const q = o.closed || !GT.openHoles(W).length ? null : expect(W, day),
      each = ((W.sheet && W.sheet.per) || 1.6) * GT.feeNow(W, 12, day);
    if (q && day > GT.S.day) o.likely = Math.max(o.booked, q.golf * q.sky * each);
    else if (q) {
      // Today: what has been paid, and for the hours that are left, what is booked or what such a day usually brings, whichever is more.
      const paid = GT.S.today.fees || 0;
      let left = 0;
      for (let t = GT.S.tod; t < 18; t += 0.25) left += GT.golfAt(t, q) / 4;
      o.likely = Math.max(o.booked, paid + Math.max(o.booked - o.came, q.golf * GT.skyNow() * Math.min(1, left) * each));
    } else o.likely = o.booked;
    return o;
  };
  // The week ahead, today first.
  GT.teeWeek = W => Array.from({ length: AHEAD + 1 }, (_, k) => GT.teeDay(W, GT.S.day + k));

  /* What the next seven days should bring, today included: green fees that are booked and those that are likely on top, memberships that
   * run out and will mostly be renewed, and what everything else has been earning and costing. {rows: [{name, v}], total, booked, groups} */
  const PLANNED = new Set(['fees', 'member', 'build', 'land', 'loan', 'event', 'prize', 'other', 'stay']); // counted above, or not to be counted on
  GT.weekPlan = function (W) {
    const S = GT.S,
      week = GT.teeWeek(W),
      booked = week.reduce((a, d) => a + d.booked, 0),
      likely = week.reduce((a, d) => a + d.likely, 0),
      groups = week.reduce((a, d) => a + d.groups, 0),
      ahead = booked - week[0].came,
      due = W.members.filter(q => q.paidTo >= S.day && q.paidTo <= S.day + AHEAD).length,
      L = S.ledger.slice(-GT.WEEK),
      rows = [
        { name: 'Green fees booked', v: booked },
        { name: 'Green fees likely on top', v: likely - booked },
      ];
    const lunch = GT.societyLunches ? GT.societyLunches(W) : 0;
    if (lunch) rows.push({ name: GT.companyDays(W).length ? 'Lunches and rooms for groups' : 'Society lunches', v: lunch });
    const nights = GT.cabinsAhead ? GT.cabinsAhead(W, GT.WEEK) : 0;
    if (nights) rows.push({ name: 'Nights booked in the cabins', v: nights });
    if (due) rows.push({ name: `${GT.plural(due, 'membership')} up for renewal`, v: due * W.dues });
    let more = 0,
      cost = 0;
    for (const d of L)
      for (const k in d.cats) {
        if (PLANNED.has(k)) continue;
        if (d.cats[k] > 0) more += d.cats[k];
        else cost += d.cats[k];
      }
    if (L.length) {
      rows.push({ name: 'Food, shop and the rest', v: (more / L.length) * GT.WEEK });
      rows.push({ name: 'Wages, upkeep and other bills', v: (cost / L.length) * GT.WEEK });
    }
    return { rows, total: L.length ? rows.reduce((a, r) => a + r.v, 0) : null, booked, ahead, likely, groups };
  };

  let fees = 0, // paid today
    wanted = 0; // what everybody who meant to come today would have paid for one hole each
  // Once a day is over: what a golfer turned out to be worth, and yesterday's page is torn off.
  function tidy(today) {
    const W = GT.W,
      S = sheetOf(W);
    if (wanted > 20) S.per = Math.round((S.per ? GT.lerp(S.per, fees / wanted, 0.35) : fees / wanted) * 1000) / 1000;
    fees = wanted = 0;
    for (const d in S.days) if (+d < today) delete S.days[d];
    for (const d in S.no) if (+d < today) delete S.no[d];
  }
  GT.on('dayStart', tidy);

  // A tournament takes the course for a day or more. Those who had booked are rung up, and most can come on another day.
  GT.on('closing', d => clear(d.e));
  GT.on('event', d => {
    if (d && d.state === 'booked') clear(d.e);
  });
  function clear(e) {
    const W = GT.W;
    if (!e || !W.sheet) return;
    let moved = 0,
      lost = 0;
    for (let day = e.day; day < e.day + (e.days || 1); day++) {
      for (const r of rowsOn(W, day)) {
        if (r.q || r.z) continue; // societies and the cabins look after their own
        const who = r.m ? { members: W.members.filter(m => r.m.includes(m.id)) } : { n: r.n, name: r.w };
        let ok = false;
        for (const to of [day - 1, e.day + (e.days || 1), day - 2]) if (!ok && to > GT.S.day && (!r.m || who.members.length)) ok = !!GT.bookTee(W, to, who, r.t);
        if (ok) moved++;
        else lost++;
      }
      delete W.sheet.days[day];
      delete W.sheet.no[day];
    }
    if (moved + lost) {
      const all = GT.plural(moved + lost, 'group');
      GT.tell(`${all} had booked for then. ${!lost ? (moved === 1 ? 'They have' : 'They have all') + ' moved to another day.' : !moved ? 'They will not be coming.' : `${moved} moved to another day and ${lost} will not be coming.`}`, 'info');
    }
  }

  // From a save: only what makes sense. Days gone by are dropped when the day ends.
  GT.goodSheet = function (o) {
    const S = { days: {}, no: {}, per: 0 },
      num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : null),
      whole = (v, lo, hi) => (num(v, lo, hi) === null ? null : Math.round(num(v, lo, hi)));
    if (!o || typeof o !== 'object') return S;
    S.per = num(o.per, 0, 20) || 0;
    for (const d of Object.keys(o.no && typeof o.no === 'object' ? o.no : {})) if (/^\d{1,7}$/.test(d) && num(o.no[d], 0, 999)) S.no[d] = num(o.no[d], 0, 999);
    for (const d of Object.keys(o.days && typeof o.days === 'object' ? o.days : {})) {
      if (!/^\d{1,7}$/.test(d) || !Array.isArray(o.days[d])) continue;
      const seen = new Set(),
        L = (S.days[d] = []);
      for (const r of o.days[d].slice(0, 120)) {
        if (!r || typeof r !== 'object' || !Array.isArray(r.k)) continue;
        const t = num(r.t, FIRST, LAST),
          n = whole(r.n, 1, 4),
          k = r.k.filter(id => Number.isInteger(id)).slice(0, 18);
        if (t === null || n === null || !k.length) continue;
        const q = { t, n, w: GT.cleanName(r.w, 40) || 'Somebody', k, f: num(r.f, 0, 1e5) || 0, o: num(r.o, 0.1, 1) || 1, s: whole(r.s, 0, 2) || 0 };
        if (typeof r.q === 'string') q.q = r.q.slice(0, 24);
        if (typeof r.z === 'string') q.z = r.z.slice(0, 12);
        if (Array.isArray(r.m)) q.m = r.m.filter(id => typeof id === 'string' || typeof id === 'number').slice(0, 4);
        if (q.s !== 2 && seen.has(t)) continue;
        if (q.s !== 2) seen.add(t);
        L.push(q);
      }
    }
    return S;
  };

  GT.on('leave', e => {
    const row = e.g.group && e.g.group.row;
    if (e.g.kind === 'visitor') fees += row && row.q ? row.f * (e.g.card || []).length : e.g.paid || 0;
  });
  let beat = 0;
  GT.systems.push({
    name: 'tee sheet',
    reset() {
      for (const k in calls) delete calls[k];
      plans.clear();
      expects.clear();
      expectsAt = -9;
      expectsOf = '';
      fees = wanted = beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 0.25) return;
      const gone = beat;
      beat = 0;
      if (!GT.openHoles(W).length) return;
      wanted += (GT.demand(W).golf * gone * (GT.SHUT - GT.OPEN) * (GT.pace || 1)) / GT.DAY * GT.feeNow(W, 12);
      if (!(W.event && W.event.state === 'live')) ring(gone, W);
    },
  });
})();
