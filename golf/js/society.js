/* Society days. Clubs of friends, colleagues and people with nothing in common but golf ask for a morning on the tee sheet: twelve to
 * twenty of them, playing together, with lunch afterwards. They pay one bill at the end of the day for the holes they played and the lunches
 * they ate, and what they think of the day decides whether they pay it gladly.
 *
 * W.soc = { ask: society or null, days: [society], last: day of the last request, done: [{who, day, n, paid, mood, line}] }
 * society = { id, who: number in WHO, n: people, day, f: price a hole, lunch: price a head (0 for none), k: holes each, sum: the whole bill,
 *             by: day they need an answer, more: true once a better price has been asked for, moods: [mood of each who has gone home], holes: holes played, ate } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  // skill: how well they play. keen: how much of the usual price they expect to pay. eat: how good a lunch they want. sizes: groups of four.
  const WHO = [
    { name: 'the Retired Postmen', skill: 0.42, keen: 0.84, eat: 0.9, sizes: [3, 4], shirt: '#c8402f', line: 'They walk everywhere and are afraid of dogs.', happy: 'They delivered a thank-you letter by hand.', sad: 'They have marked the bill Return to Sender.' },
    { name: 'the Left-Handed League', skill: 0.46, keen: 0.92, eat: 1, sizes: [3, 4], shirt: '#5b7fd1', line: 'They ask that nobody stands on the wrong side of the tee.', happy: 'They say it was all right, which for them is a joke.', sad: 'They felt left out.' },
    { name: 'the Dentists’ Institute', skill: 0.5, keen: 1.02, eat: 1.3, sizes: [3, 4], shirt: '#eef4f6', line: 'Good payers. Smile with your mouth closed.', happy: 'They have left toothbrushes for everyone.', sad: 'They say it was like pulling teeth.' },
    { name: 'the Village Choir', skill: 0.2, keen: 0.82, eat: 1.1, sizes: [3, 4, 5], shirt: '#7a4ea3', line: 'Not much of a swing, but they shout “Fore” in four parts.', happy: 'They sang in the car park. People stayed to listen.', sad: 'They left in silence, which is not like them.' },
    { name: 'the Chartered Accountants', skill: 0.36, keen: 0.88, eat: 0.95, sizes: [3, 4, 5], shirt: '#2f4858', line: 'They will read the bill twice.', happy: 'They found no mistakes, and said so with some regret.', sad: 'They have questioned several items.' },
    { name: 'the Old Boys of St Dunstan’s', skill: 0.38, keen: 0.95, eat: 1.5, sizes: [4, 5], shirt: '#8a2f3f', line: 'Here for lunch. The golf is how they get hungry.', happy: 'Three of them are still at the table.', sad: 'They say it was better at school, and school was awful.' },
    { name: 'the Beekeepers’ Guild', skill: 0.3, keen: 0.88, eat: 1, sizes: [3, 4], shirt: '#e8b62c', line: 'Calm people. They bring their own honey.', happy: 'Every member of staff has been given a jar.', sad: 'They went off in a swarm.' },
    { name: 'the Ambulance Drivers', skill: 0.44, keen: 0.9, eat: 1, sizes: [3, 4], shirt: '#2f9e6b', line: 'The quickest walkers you will ever see.', happy: 'They put the lights on as they left.', sad: 'They pronounced the day dead at half past two.' },
    { name: 'the Mystery Writers’ Circle', skill: 0.26, keen: 0.9, eat: 1.1, sizes: [3, 4], shirt: '#3b3b4f', line: 'They look at bunkers and ask how deep they go.', happy: 'The next book is set here. You survive until chapter nine.', sad: 'The next book is set here. You are the body.' },
    { name: 'the Scratch Society', skill: 0.8, keen: 1.05, eat: 1.1, sizes: [3, 4], shirt: '#1f6f8b', line: 'Very good players, and they know it. They expect good grass.', happy: 'They nodded. It is the highest praise they have.', sad: 'They have played better courses, and named them.' },
    // Companies. They choose between the clubs of the county (house.js), and pay for a room as well.
    { name: 'Bland and Partners', corp: true, skill: 0.34, keen: 1.55, eat: 1.8, sizes: [4, 5], shirt: '#5a6b7a', line: 'They make forms for people who make forms.', happy: 'They have asked for a form to say thank you.', sad: 'They have filled in a form about it.' },
    { name: 'Umbrella Holdings', corp: true, skill: 0.4, keen: 1.6, eat: 1.9, sizes: [4, 5], shirt: '#2f3a6b', line: 'They cheer up when it rains.', happy: 'Everyone who works here has an umbrella now.', sad: 'They have folded.' },
    { name: 'the Biscuit Company', corp: true, skill: 0.28, keen: 1.5, eat: 2.4, sizes: [4, 5], shirt: '#c98a3f', line: 'They will have opinions about the biscuits.', happy: 'They left a van full of custard creams.', sad: 'They called the shortbread a disgrace.' },
    { name: 'Synergy Solutions', corp: true, skill: 0.36, keen: 1.75, eat: 2, sizes: [4, 5], shirt: '#1f9ea8', line: 'Nobody there can say what they do. It pays very well.', happy: 'They have circled back to say thank you.', sad: 'They will not be going forward with us.' },
    { name: 'the Lift Makers', corp: true, skill: 0.42, keen: 1.6, eat: 1.8, sizes: [3, 4, 5], shirt: '#8a8f98', line: 'Their conversation has its ups and downs.', happy: 'They say it was a day on the top floor.', sad: 'They say it went down from there.' },
    { name: 'Grumbold’s Bank', corp: true, skill: 0.5, keen: 1.8, eat: 2.2, sizes: [4, 5], shirt: '#7a2f3f', line: 'They will arrive ten minutes early and charge you for it.', happy: 'They gave you a pen, and the pen works.', sad: 'They have charged you for the pen.' },
    { name: 'the Sock Factory', corp: true, skill: 0.3, keen: 1.5, eat: 1.7, sizes: [3, 4, 5], shirt: '#d4577a', line: 'They always turn up in pairs.', happy: 'Warm feet and warm words. One sock was left behind.', sad: 'They were not knocked off their feet.' },
    { name: 'Pigeon Express', corp: true, skill: 0.38, keen: 1.65, eat: 1.8, sizes: [4, 5], shirt: '#6b6fa8', line: 'Parcels by tomorrow, or by a week on Tuesday.', happy: 'They signed for the day with a smile.', sad: 'They left a card to say we were not in.' },
  ];
  const MORNING = [7.2, 11.5], // the hours in which they would like to tee off
    NEAR = 24; // tee times either side of the one they would like best

  const box = W => W.soc || (W.soc = { ask: null, days: [], last: -9, done: [] });
  const whoOf = q => WHO[q.who];
  const big = s => s.charAt(0).toUpperCase() + s.slice(1);
  GT.societyName = q => whoOf(q).name;
  const dayName = d => (d === GT.S.day ? 'today' : d === GT.S.day + 1 ? 'tomorrow' : GT.DAYS[GT.weekday(d)]);
  // Somewhere to give twelve people lunch: a clubhouse better than a shed, or a halfway house.
  const kitchen = W => W.builds.find(b => b.type === 'club' && b.lvl > 0) || W.builds.find(b => b.type === 'cafe') || null;
  GT.societyLunch = kitchen;
  const sumOf = q => Math.round(q.n * (q.f * q.k + q.lunch)) + (q.hire || 0);
  GT.COMPANIES = WHO.filter(q => q.corp);
  GT.isCompany = q => !!WHO[q.who].corp;
  // A company that has not been lately. One that was happy may well come back.
  GT.pickCompany = W => {
    const B = box(W),
      r = GT.R,
      all = WHO.map((_, i) => i).filter(i => WHO[i].corp),
      lately = B.done.slice(0, 5).map(q => q.who),
      happy = B.done.filter(q => WHO[q.who].corp && q.mood >= 66 && GT.S.day - q.day > 14).map(q => q.who);
    return happy.length && r() < 0.4 ? r.pick(happy) : r.pick(all.filter(i => !lately.includes(i)));
  };

  /* ---------- asking ---------- */
  // Is there room for this many groups on a morning? Gives the tee times they would have, without booking any.
  function room(W, day, groups, holes) {
    const rows = GT.teeRows(W, day).filter(r => r.s !== 2),
      out = [],
      best = Math.round(((8.6 - GT.OPEN) * 60) / GT.TEE_EVERY);
    for (let g = 0; g < groups; g++) {
      const got = GT.offerTee(W, rows, best + g, 4, holes, NEAR);
      if (!got || GT.teeTod(got.t) > MORNING[1] || GT.teeTod(got.t) < MORNING[0] - 0.7) return null;
      const row = { t: got.t, n: 4, k: got.holes, s: 0 };
      rows.push(row);
      out.push(row);
    }
    return out;
  }
  // Somebody rings up about a society day. Nothing happens if there is no morning with room for them.
  GT.askSociety = function (W, o) {
    o = o || {};
    const S = GT.S,
      r = GT.R,
      n = GT.openHoles(W).length,
      B = box(W),
      lately = B.done.slice(0, 4).map(q => q.who),
      happy = B.done.filter(q => !WHO[q.who].corp && q.mood >= 66 && S.day - q.day > 12).map(q => q.who);
    if (B.ask || n < 3) return null;
    // Those who enjoyed themselves like to come back.
    let who = o.who;
    if (who === undefined) who = happy.length && r() < 0.5 ? r.pick(happy) : r.pick(WHO.map((_, i) => i).filter(i => !WHO[i].corp && !lately.includes(i)));
    const Q = WHO[who],
      groups = clamp(r.pick(Q.sizes), 3, n < 6 ? 3 : n < 9 ? 4 : 5),
      days = o.day ? [o.day] : [3, 4, 5, 6].map(k => S.day + k).sort(() => r() - 0.5);
    for (const day of days) {
      if (GT.closedOn(W, day) || B.days.some(q => q.day === day)) continue;
      const wish = Math.min(n, n >= 9 ? 9 : 6);
      for (const k of [...new Set([wish, Math.min(wish, 6), 3])]) {
        if (!room(W, day, groups, k)) continue;
        const kit = kitchen(W),
          f = Math.max(1, Math.round(GT.feeNow(W, 9, day) * Q.keen * r.range(0.92, 1.06)));
        B.ask = { id: `q${S.day}.${W.nextId++}`, who, n: groups * 4, day, f, lunch: kit ? Math.max(4, Math.round((6 + 3 * (kit.lvl || 1) + 3 * GT.house(W).food) * Q.eat * GT.DIFFS[S.diff].pay)) : 0, k, sum: 0, by: S.day + 1, more: false, moods: [], holes: 0, ate: 0 };
        if (Q.corp) B.ask.hire = GT.roomHire(W);
        B.ask.sum = sumOf(B.ask);
        B.last = S.day;
        GT.tell(`${big(Q.name)} would like to bring ${B.ask.n} people on ${GT.DAYS[GT.weekday(day)]}${Q.corp ? ` for a company day worth ${m(B.ask.sum)}` : ''}. They need an answer by tomorrow evening.`, 'ask', null, 'club:tees');
        GT.emit('society', B.ask);
        return B.ask;
      }
    }
    return null;
  };
  // What the green fees of that day would come to without them.
  GT.societyInstead = (W, q) => Math.round(GT.teeDay(W, q.day).likely);
  // yes: they are put on the sheet. Gives {ok, why}.
  GT.answerSociety = function (W, yes) {
    const B = box(W),
      q = B.ask;
    if (!q) return { ok: false, why: 'They have already gone elsewhere.' };
    B.ask = null;
    if (!yes) {
      GT.emit('society', null);
      return { ok: true };
    }
    let rows = null;
    for (const k of [q.k, 6, 3]) if (k <= q.k && !rows && GT.openHoles(W).length >= Math.min(3, k) && !GT.closedOn(W, q.day) && (rows = room(W, q.day, q.n / 4, k))) q.k = k;
    if (!rows) return { ok: false, why: `${GT.DAYS[GT.weekday(q.day)]} morning has filled up since they asked. They will try somewhere else.` };
    q.sum = sumOf(q);
    rows.forEach((row, i) => GT.addTee(W, q.day, Object.assign(row, { w: `${big(whoOf(q).name)}${rows.length > 1 ? `, ${i + 1} of ${rows.length}` : ''}`, f: q.f, o: 1, q: q.id })));
    B.days.push(q);
    GT.emit('society', q);
    return { ok: true };
  };
  // Ask them for a sixth more. The better the club's name, the likelier they are to agree. Gives {ok, why} and what they said.
  GT.haggleSociety = function (W) {
    const B = box(W),
      q = B.ask;
    if (!q) return { ok: false, why: 'They have already gone elsewhere.' };
    if (q.more) return { ok: false, why: 'You have asked them once already.' };
    q.more = true;
    const luck = GT.R(),
      yes = clamp(0.28 + W.rep / 160 + (q.f < GT.feeFair(W) ? 0.12 : -0.1), 0.15, 0.85);
    if (luck < yes) {
      q.f = Math.max(q.f + 1, Math.round(q.f * 1.16));
      if (q.lunch) q.lunch = Math.round(q.lunch * 1.16);
      q.sum = sumOf(q);
      return { ok: true, said: `${big(whoOf(q).name)} grumbled and agreed. That makes ${m(q.sum)}.`, good: true };
    }
    if (luck < yes + (1 - yes) * 0.65) return { ok: true, said: `${big(whoOf(q).name)} will not pay more, but the first offer still stands.` };
    B.ask = null;
    return { ok: true, said: `${big(whoOf(q).name)} have found somewhere cheaper. Good day to you.`, gone: true };
  };

  /* ---------- the day ---------- */
  // The people of one line of the tee sheet, in the colours of their society.
  GT.societyPeople = function (W, row) {
    const q = box(W).days.find(s => s.id === row.q),
      Q = q ? whoOf(q) : WHO[0];
    return Array.from({ length: row.n }, () => {
      const p = GT.newPerson();
      p.skill = clamp(Q.skill + GT.R.range(-0.14, 0.14), 0.05, 0.95);
      p.look = Object.assign({}, p.look, { shirt: Q.shirt, pattern: 0 });
      return p;
    });
  };
  GT.on('leave', e => {
    const g = e.g,
      row = g.group && g.group.row,
      B = GT.W && GT.W.soc;
    if (!row || !row.q || !B) return;
    const q = B.days.find(s => s.id === row.q),
      played = (g.card || []).length;
    if (!q) return;
    if (played) {
      q.moods.push(Math.round(g.mood));
      q.holes += played;
      if (q.lunch && g.ate) q.ate++;
    }
  });
  const rowsOf = (W, q) => GT.teeRows(W, q.day).filter(r => r.q === q.id);
  // The bill, once the last of them has gone home, or the day is over.
  function settle(W, q) {
    const B = box(W),
      Q = whoOf(q),
      n = q.moods.length;
    B.days = B.days.filter(s => s !== q);
    if (!n) {
      GT.tell(`${big(Q.name)} went home without playing. There is nothing to put on the bill.`, 'bad');
      W.rep = Math.max(0, W.rep - 1);
      B.done.unshift({ who: q.who, day: q.day, n: 0, paid: 0, mood: 0 });
      B.done.length = Math.min(B.done.length, 12);
      return;
    }
    const mood = q.moods.reduce((a, v) => a + v, 0) / n,
      golf = q.holes * q.f,
      food = q.ate * q.lunch,
      by = mood < 45 ? 0.85 : mood >= 72 ? 1.06 : 1;
    GT.earn(Math.round(golf * by), 'fees');
    if (food) GT.earn(Math.round(food * by), 'food');
    const hire = q.hire || 0;
    if (hire) GT.earn(hire, 'party');
    const paid = Math.round(golf * by) + Math.round(food * by) + hire;
    W.rep = clamp(W.rep + (mood >= 72 ? 0.6 : mood < 45 ? -0.5 : 0.1), 0, 100);
    GT.tell(`${big(Q.name)} paid ${m(paid)} ${by > 1 ? 'with a tip. ' + Q.happy : by < 1 ? 'and not a penny more. ' + Q.sad : 'and went home content.'}`, by < 1 ? 'bad' : 'good');
    B.done.unshift({ who: q.who, day: q.day, n, paid, mood: Math.round(mood) });
    B.done.length = Math.min(B.done.length, 12);
    GT.emit('society', q);
  }
  // Bad weather first thing: they put it off for a few days, if there is a morning with room.
  function putOff(W, q) {
    for (const r of rowsOf(W, q)) if (!r.s) r.s = 2;
    const was = q.day,
      B = box(W);
    for (const day of [was + 2, was + 3, was + 1, was + 4]) {
      if (GT.closedOn(W, day) || B.days.some(s => s !== q && s.day === day)) continue;
      const rows = room(W, day, q.n / 4, q.k);
      if (!rows) continue;
      GT.dropTees(W, was, q.id);
      q.day = day;
      rows.forEach((row, i) => GT.addTee(W, day, Object.assign(row, { w: `${big(whoOf(q).name)}, ${i + 1} of ${rows.length}`, f: q.f, o: 1, q: q.id })));
      return GT.tell(`${big(whoOf(q).name)} looked out of the window and will come on ${GT.DAYS[GT.weekday(day)]} instead.`, 'info');
    }
    B.days = B.days.filter(s => s !== q);
    GT.tell(`${big(whoOf(q).name)} looked out of the window and called it off.`, 'bad');
  }
  // How often somebody asks: about once in five days at a small club, and once in three at a famous one.
  const chance = W => (!GT.isOpen('society') || GT.S.day < 4 || W.rep < 22 ? 0 : 0.2 + W.stars * 0.04 + W.rep / 500);
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo) return;
    const B = box(W);
    if (B.ask && (B.ask.by < S.day || GT.closedOn(W, B.ask.day))) {
      GT.tell(`${big(whoOf(B.ask).name)} heard nothing and booked somewhere else.`, 'info');
      B.ask = null;
    }
    for (const q of B.days.filter(s => s.day < S.day)) settle(W, q);
    if (!B.ask && S.day - B.last >= 3 && GT.R() < chance(W)) GT.askSociety(W);
  });
  // A tournament on the same day turns them away, and they do not take it well. tees.js has already cleared the sheet.
  GT.on('event', d => {
    const W = GT.W,
      e = d && d.e;
    if (!e || d.state !== 'booked' || !W.soc) return;
    for (const q of W.soc.days.filter(s => s.day >= e.day && s.day < e.day + (e.days || 1))) {
      W.soc.days = W.soc.days.filter(s => s !== q);
      W.rep = Math.max(0, W.rep - 1.5);
      GT.tell(`${big(whoOf(q).name)} had the course that day, and now they do not. They are telling people.`, 'bad');
    }
    if (W.soc.ask && GT.closedOn(W, W.soc.ask.day)) W.soc.ask = null;
  });
  let beat = 0;
  GT.systems.push({
    name: 'societies',
    reset() {
      beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 1) return;
      beat = 0;
      const B = W.soc;
      if (!B || !B.days.length) return;
      const q = B.days.find(s => s.day === GT.S.day);
      if (!q) return;
      const rows = rowsOf(W, q),
        still = rows.some(r => !r.s);
      if (still && rows.every(r => !r.s) && GT.S.tod < 7.4 && GT.skyNow() < 0.35) return putOff(W, q);
      if (!still && !GT.golfers.some(g => g.group && g.group.row && g.group.row.q === q.id)) settle(W, q);
    },
  });

  /* ---------- on the page ---------- */
  // What they would do for us and what the day is worth without them, in words. {title, text, sum}
  GT.societyOffer = function (W, q) {
    const Q = whoOf(q),
      day = GT.DAYS[GT.weekday(q.day)],
      had = GT.teeRows(W, q.day).filter(r => r.s !== 2 && GT.teeTod(r.t) < 12).length,
      gone = B => B.done.find(d => d.who === q.who && d.n);
    const been = gone(box(W));
    return {
      title: `${big(Q.name)}`,
      line: Q.line + (been ? ` They have been before, and ${been.mood >= 60 ? 'liked it' : 'were not sure about it'}.` : ''),
      text: `${q.n} people on ${day} morning, ${q.k === 1 ? 'one hole' : GT.plural(q.k, 'hole')} each at ${m(q.f)} a hole${q.lunch ? `, and lunch at ${m(q.lunch)} a head` : '. With a proper clubhouse they would stay for lunch'}${q.hire ? `. They will also hire a room for ${m(q.hire)}` : ''}.`,
      sum: q.sum,
      instead: `Without them, green fees on ${day} are likely to come to about ${m(GT.societyInstead(W, q))} in all. ${had ? `${GT.plural(had, 'group')} already booked for that morning ${had === 1 ? 'keeps its time' : 'keep their times'}. ` : ''}There will be less room for anyone else.`,
    };
  };
  GT.societyDays = W => box(W).days.slice().sort((a, b) => a.day - b.day).map(q => ({ q, name: big(whoOf(q).name), when: dayName(q.day) }));
  GT.societyPast = W => box(W).done.filter(q => q.n).map(q => Object.assign({ name: big(WHO[q.who].name) }, q));
  // Lunches that are ordered for the coming week, for the plan of the week.
  GT.societyLunches = W => box(W).days.reduce((a, q) => a + q.n * q.lunch + (q.hire || 0), 0);
  GT.companyDays = W => box(W).days.filter(GT.isCompany);

  /* ---------- from a save ---------- */
  GT.goodSociety = function (o) {
    const out = { ask: null, days: [], last: -9, done: [] },
      num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d),
      whole = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
    if (!o || typeof o !== 'object') return out;
    const one = q => {
      if (!q || typeof q !== 'object' || !Number.isInteger(q.who) || !WHO[q.who] || typeof q.id !== 'string' || !Number.isInteger(q.day)) return null;
      const s = { id: q.id.slice(0, 24), who: q.who, n: whole(q.n / 4, 1, 5, 3) * 4, day: q.day, f: num(q.f, 0, 1e4, 5), lunch: num(q.lunch, 0, 1e3, 0), k: whole(q.k, 1, 18, 3), sum: 0, by: whole(q.by, 0, 1e7, 0), more: !!q.more, moods: (Array.isArray(q.moods) ? q.moods : []).filter(v => typeof v === 'number' && isFinite(v)).slice(0, 20), holes: whole(q.holes, 0, 400, 0), ate: whole(q.ate, 0, 20, 0) };
      if (WHO[q.who].corp) s.hire = num(q.hire, 0, 1e4, 0);
      s.sum = sumOf(s);
      return s;
    };
    out.ask = one(o.ask);
    out.days = (Array.isArray(o.days) ? o.days : []).map(one).filter(Boolean).slice(0, 8);
    out.last = whole(o.last, -9, 1e7, -9);
    out.done = (Array.isArray(o.done) ? o.done : []).filter(q => q && typeof q === 'object' && WHO[q.who]).slice(0, 12).map(q => ({ who: q.who, day: whole(q.day, 0, 1e7, 0), n: whole(q.n, 0, 20, 0), paid: num(q.paid, 0, 1e7, 0), mood: num(q.mood, 0, 100, 50) }));
    return out;
  };
})();
