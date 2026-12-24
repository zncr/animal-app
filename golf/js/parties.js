/* Weddings and charity days, and the children of the junior academy.
 *
 * Somebody rings and asks for a day. A small wedding leaves the course open, though fewer people play. A grand one wants the whole place
 * to itself. On a charity day everything the visitors pay to play is given away; more people come and the club's name grows.
 * W.fete = { ask: party or null, days: [party], last: day of the last request, done: [{day, title, sum, mark, line}] }
 * party = { id, kind: 'wedding' | 'grand' | 'charity', who, day, n: guests, sum, by: day they need an answer, came: guests who have arrived }
 *
 * W.pupils = [{ id, name, look, skill, visits, last }]: who learns at the academy. After enough lessons a child joins the club. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  const CAUSES = [
    { name: 'the Donkey Retirement Home', thanks: 'A donkey has been named after the club.' },
    { name: 'the village hall roof', thanks: 'It now leaks in only one place.' },
    { name: 'the Hedgehog Hospital', thanks: 'Eleven hedgehogs walked out, slowly.' },
    { name: 'the lifeboat', thanks: 'The crew waved. It may have been a signal.' },
    { name: 'the school orchestra', thanks: 'They have bought a second triangle.' },
    { name: 'the mobile library', thanks: 'It has a new engine, and a new book.' },
  ];
  const GLAD = ['The cake was cut with a sand wedge.', 'The best man lost the ring in a bunker and played out beautifully.', 'The grandmothers danced on the practice green.', 'Everybody cried at the right moments.'];
  const box = W => W.fete || (W.fete = { ask: null, days: [], last: -9, done: [] });
  const dayName = d => (d === GT.S.day ? 'today' : d === GT.S.day + 1 ? 'tomorrow' : GT.DAYS[GT.weekday(d)]);
  const hall = W => W.builds.reduce((a, b) => (b.type === 'club' ? Math.max(a, b.lvl || 0) : a), 0);
  const title = q => (q.kind === 'charity' ? `A day for ${CAUSES[q.who].name}` : q.kind === 'private' ? `A private day for ${q.who}` : `The ${q.who} wedding`);
  GT.partyTitle = title;
  GT.partyOn = (W, day) => (W.fete && W.fete.days.find(q => q.day === day)) || null;
  // Closed for a tournament, or because somebody has the whole place to themselves.
  const closed = GT.closedOn;
  GT.closedOn = (W, day) => closed(W, day) || ['grand', 'private'].includes((GT.partyOn(W, day) || {}).kind);
  // How many times as many golfers come on the day of a party.
  GT.partyCrowd = (W, day) => {
    const q = GT.partyOn(W, day);
    return q ? { wedding: 0.7, grand: 0, private: 0, charity: 1.3 }[q.kind] : 1;
  };

  /* ---------- asking ---------- */
  const free = (W, d) => {
    const M = W.rivals && W.rivals.match;
    return !GT.closedOn(W, d) && !(GT.worldClash && GT.worldClash(W, d, 1)) && !GT.partyOn(W, d) && !(W.soc && W.soc.days.some(q => q.day === d)) && !(M && M.day === d) && !(W.biome === 'mountain' && GT.season(d) === 3);
  };
  const whole = kind => kind === 'grand' || kind === 'private'; // they have the place to themselves
  const quiet = (W, d) => [d - 1, d].every(k => !(W.lodge && W.lodge.stays && W.lodge.stays.some(s => s.day === k)));
  const lovely = W => (GT.openHoles(W).length ? GT.courseMarks(W).beauty : 4);
  GT.askParty = function (W, o) {
    o = o || {};
    const S = GT.S,
      r = GT.R,
      B = box(W),
      lvl = hall(W),
      pay = GT.DIFFS[S.diff].pay || 1;
    if (B.ask) return null;
    const kind = o.kind || (!lvl || r() < 0.38 ? 'charity' : lvl > 1 && r() < 0.45 ? 'grand' : 'wedding'),
      days = [5, 6, 7, 8, 9, 10].map(k => S.day + k).filter(d => free(W, d) && (!whole(kind) || quiet(W, d)));
    // People marry at the end of the week.
    const best = kind === 'charity' ? days : kind === 'private' ? days.filter(d => GT.weekday(d) < 5) : days.filter(d => GT.weekday(d) > 3);
    if (!best.length || (kind !== 'charity' && !lvl)) return null;
    const day = o.day && free(W, o.day) ? o.day : r.pick(best),
      nice = 0.65 + lovely(W) / 14,
      late = B.done.slice(0, 3).map(q => q.title),
      q = { id: `w${S.day}.${W.nextId++}`, kind, who: 0, day, n: 0, sum: 0, by: S.day + 1, came: 0 };
    if (kind === 'charity') q.who = r.pick(CAUSES.map((_, i) => i).filter(i => !late.includes(`A day for ${CAUSES[i].name}`)));
    else if (kind === 'private') {
      const c = r.pick(GT.COMPANIES);
      q.who = c.name;
      q.n = 40 + r.int(0, 5) * 8;
      q.sum = Math.round(((1500 + q.n * (30 + 14 * lvl)) * nice * pay * (c.keen / 1.6) * r.range(0.95, 1.15) + GT.teeDay(W, day).likely * 1.6) / 50) * 50;
    } else {
      q.who = `${r.pick(GT.LAST)} and ${r.pick(GT.LAST)}`;
      q.n = (kind === 'grand' ? 90 : 40) + r.int(0, 5) * 6;
      const lost = kind === 'grand' ? GT.teeDay(W, day).likely * 1.35 : 0;
      q.sum = Math.round(((500 + q.n * (14 + 10 * lvl)) * nice * pay * r.range(0.9, 1.12) + lost) / 50) * 50;
    }
    B.ask = q;
    B.last = S.day;
    GT.tell(kind === 'charity' ? `${CAUSES[q.who].name.replace(/^t/, 'T')} asks for a charity day on ${dayName(day)}. Answer under Events.` : kind === 'private' ? `${q.who.charAt(0).toUpperCase()}${q.who.slice(1)} would like the whole course to themselves on ${dayName(day)}, for ${m(q.sum)}. Answer under Events.` : `${q.who} would like to be married here on ${dayName(day)}. Answer under Events.`, 'ask', null, 'events:fetes');
    GT.emit('party', q);
    return q;
  };
  // What the player is being asked, in words: {title, text, but}.
  GT.partyOffer = function (W, q) {
    const like = m(Math.round(GT.teeDay(W, q.day).likely / 10) * 10);
    if (q.kind === 'charity')
      return { title: title(q), text: 'Everything visitors pay to play that day goes to them, not to you. More people come, food and shops still earn, and people think better of the club.', but: `A day like that usually brings about ${like} in green fees.` };
    if (whole(q.kind))
      return { title: title(q), text: `${q.n} guests, and they want the whole place to themselves. They pay ${m(q.sum)}.`, but: `The course is closed all day. It would bring about ${like} in green fees. Tee times already booked move to another day.` };
    return { title: title(q), text: `${q.n} guests and a photographer. They pay ${m(q.sum)}.`, but: 'The course stays open, but about a third fewer people come to play.' };
  };
  GT.answerParty = function (W, yes) {
    const B = box(W),
      q = B.ask;
    if (!q) return { ok: false, why: 'They have already gone elsewhere.' };
    B.ask = null;
    if (!yes) {
      GT.emit('party', null);
      return { ok: true };
    }
    if (!free(W, q.day)) return { ok: false, why: 'That day has been taken since they asked.' };
    B.days.push(q);
    if (whole(q.kind)) GT.emit('closing', { e: { day: q.day, days: 1 } });
    GT.emit('party', q);
    return { ok: true };
  };
  GT.dropParty = function (W, id) {
    const B = box(W),
      q = B.days.find(p => p.id === id);
    if (!q || q.day <= GT.S.day) return { ok: false, why: 'It is too late to call that off.' };
    B.days = B.days.filter(p => p !== q);
    W.rep = Math.max(0, W.rep - (q.kind === 'charity' ? 2 : 1.5));
    GT.tell(`${title(q)} is off. They will be telling this story for years.`, 'bad');
    return { ok: true };
  };

  /* ---------- the day ---------- */
  // How the day went, out of 100: weather, looks, toilets, the clubhouse and the grass.
  GT.partyMark = function (W, q) {
    const sky = { sun: 1, cloud: 0.85, fog: 0.5, rain: 0.25, storm: 0, frost: 0.6, snow: 0.7 }[GT.todaysWeather ? GT.todaysWeather(W).kind : 'sun'],
      loos = clamp(W.builds.filter(b => b.type === 'toilet' || b.type === 'cafe' || (b.type === 'club' && b.lvl)).length / 3, 0, 1),
      g = GT.openHoles(W).length ? GT.courseCondition(W) : 0.5,
      extra = W.builds.some(b => b.type === 'fount') ? 6 : 0;
    return Math.round(clamp(26 * (sky === undefined ? 1 : sky) + 28 * clamp(lovely(W) / 8, 0, 1) + 16 * loos + 14 * Math.min(1, hall(W) / 2) + 16 * clamp((g - 0.4) / 0.45, 0, 1) + extra, 0, 100));
  };
  function settle(W, q) {
    const B = box(W),
      S = GT.S;
    B.days = B.days.filter(p => p !== q);
    const mark = GT.partyMark(W, q),
      out = { day: q.day, title: title(q), kind: q.kind, sum: 0, mark, line: '' };
    if (q.kind === 'charity') {
      const given = Math.max(0, Math.round((q.day === S.day && W === GT.W && S.today.fees) || 0));
      if (given) GT.spend(given, 'party');
      out.sum = -given;
      const up = 1.2 + 2.4 * clamp((90 - W.rep) / 60, 0, 1);
      W.rep = clamp(W.rep + up, 0, 100);
      W.hype = Math.min(0.4, (W.hype || 0) + 0.12);
      for (const p of W.members) p.mood = Math.min(100, p.mood + 2);
      out.line = CAUSES[q.who].thanks;
      GT.tell(`You raised ${m(given)} for ${CAUSES[q.who].name}. ${out.line}`, 'good');
    } else {
      const by = mark >= 66 ? 1.15 : mark >= 42 ? 1 : 0.75;
      out.sum = Math.round(q.sum * by);
      GT.earn(out.sum, 'party');
      W.rep = clamp(W.rep + (by > 1 ? 1.1 : by < 1 ? -1.4 : 0.3) * (whole(q.kind) ? 1.3 : 1), 0, 100);
      const wet = GT.todaysWeather && ['rain', 'storm'].includes(GT.todaysWeather(W).kind);
      out.line = q.kind === 'private' ? (by > 1 ? 'The chairman has framed the menu.' : by < 1 ? 'There were notes. The notes had headings.' : 'Everybody shook hands with everybody, twice.') : by > 1 ? GT.R.pick(GLAD) : by < 1 ? (wet ? 'It rained on the photographs, and there was nowhere to hide.' : 'The guests queued for everything, including the queue.') : 'It went as weddings go.';
      GT.tell(`${title(q)} paid ${m(out.sum)}${by > 1 ? ', with something extra' : by < 1 ? ', less than agreed' : ''}. ${out.line}`, by < 1 ? 'bad' : 'good');
    }
    B.done.unshift(out);
    if (B.done.length > 8) B.done.length = 8;
    GT.emit('party', null);
  }
  const SUITS = ['#2b2f3a', '#3b4a6b', '#5a4a42'],
    FROCKS = ['#f6b8cf', '#bfe3f7', '#ffe08a', '#cdb5ec', '#b9e6b4', '#ff9d7a'];
  function guests(q) {
    const r = GT.R,
      L = [];
    for (let k = 0; k < 4; k++) {
      const p = GT.newPerson(r),
        suit = r() < (q.kind === 'private' ? 0.9 : 0.5),
        pair = !q.came && k < 2 && q.kind !== 'private';
      p.look = Object.assign({}, p.look, pair ? { shirt: k ? '#20242e' : '#ffffff', legs: k ? '#20242e' : '#ffffff', hat: 0, pattern: 0 } : { shirt: suit ? r.pick(SUITS) : r.pick(FROCKS), hat: suit ? 0 : p.look.hat, pattern: 0 });
      if (!pair) p.look.legs = p.look.shirt;
      L.push(p);
    }
    return L;
  }
  let beat = 0;
  GT.systems.push({
    name: 'parties',
    reset() {
      beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 1.3) return;
      beat = 0;
      const q = W.fete && !GT.S.demo && GT.partyOn(W, GT.S.day),
        tod = GT.S.tod;
      if (!q) return;
      if (tod > 19.5) return settle(W, q);
      const club = W.builds.find(b => b.type === 'club');
      if (q.kind !== 'charity' && club && tod > 11.5 && tod < 15 && q.came < (whole(q.kind) ? 40 : 20) && GT.golfers.length < 150) {
        const grp = GT.spawnGroup({ kind: 'guest', players: guests(q), stop: { b: club, use: 'club', long: true, party: true, secs: Math.max(8, (18 - tod) * 9), then: 'home' } });
        if (grp && !q.came) GT.tell(q.kind === 'private' ? `${title(q)} has begun. Everybody has a name badge.` : `The happy couple are here. ${title(q)} has begun.`, 'good');
        q.came += 4;
      }
    },
  });
  // About once a week somebody asks, once the club is ready for it.
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo) return;
    const B = box(W);
    for (const q of B.days.filter(p => p.day < S.day)) settle(W, q); // the player was at another course
    if (B.ask && (B.ask.by < S.day || !free(W, B.ask.day))) {
      GT.tell(`${title(B.ask)} will be held somewhere else.`, 'info');
      B.ask = null;
    }
    if (GT.isOpen('parties') && !B.ask && B.days.length < 2 && W.stars >= 2 && GT.openHoles(W).length >= 5 && S.day - B.last >= 4 && GT.R() < 0.14 + W.stars * 0.04) GT.askParty(W);
  });
  GT.goodFete = function (o) {
    const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : lo),
      ok = q => q && typeof q === 'object' && ['wedding', 'grand', 'private', 'charity'].includes(q.kind),
      fix = q => ({ id: String(q.id || 'w').slice(0, 24), kind: q.kind, who: q.kind === 'charity' ? Math.round(num(q.who, 0, CAUSES.length - 1)) : GT.cleanName(q.who, 60) || 'Smith and Smith', day: Math.round(num(q.day, 0, 1e7)), n: Math.round(num(q.n, 0, 400)), sum: num(q.sum, 0, 1e6), by: Math.round(num(q.by, 0, 1e7)), came: Math.round(num(q.came, 0, 400)) });
    if (!o || typeof o !== 'object') return null;
    return {
      ask: ok(o.ask) ? fix(o.ask) : null,
      days: (Array.isArray(o.days) ? o.days : []).filter(ok).slice(0, 6).map(fix),
      last: typeof o.last === 'number' && isFinite(o.last) ? o.last : -9,
      done: (Array.isArray(o.done) ? o.done : []).filter(q => q && typeof q === 'object').slice(0, 8).map(q => ({ day: Math.round(num(q.day, 0, 1e7)), title: GT.cleanName(q.title, 80) || 'A party', kind: String(q.kind || ''), sum: typeof q.sum === 'number' && isFinite(q.sum) ? q.sum : 0, mark: num(q.mark, 0, 100), line: GT.cleanName(q.line, 160) || '' })),
    };
  };

  /* ---------- the junior academy ---------- */
  const CLASS = 16, // children on the books at most
    LESSONS = 9; // after this many a child is good enough to join
  GT.academy = W => ({ L: W.pupils || [], most: CLASS, lessons: LESSONS });
  // Who comes for a lesson now: n children, those who have not been today first, and new ones while there is room.
  GT.pupilsDue = function (W, n) {
    const P = (W.pupils = W.pupils || []),
      S = GT.S,
      out = P.filter(p => p.last !== S.day).sort((a, b) => a.last - b.last).slice(0, GT.R() < 0.75 ? n : Math.max(0, n - 1));
    while (out.length < n && P.length < CLASS) {
      const g = GT.newPerson(),
        p = { id: GT.uid(), name: g.name, look: Object.assign({}, g.look, { kid: true }), skill: 0.08 + GT.R() * 0.12, visits: 0, last: -1 };
      P.push(p);
      out.push(p);
    }
    for (const p of out) p.last = S.day;
    return out.map(p => ({ name: p.name, look: p.look, skill: p.skill, pupilId: p.id }));
  };
  GT.on('leave', d => {
    const g = d && d.g,
      W = GT.W;
    if (!g || g.kind !== 'junior' || !(g.spent > 0)) return;
    const p = (W.pupils || []).find(q => q.name === g.name);
    if (!p) return;
    p.visits++;
    p.skill = Math.min(0.75, p.skill + 0.02 + GT.R() * 0.035);
    if (p.visits < LESSONS || W.members.length >= GT.memberRoom(W)) return;
    W.pupils = W.pupils.filter(q => q !== p);
    GT.joinClub(W, { name: p.name, look: Object.assign({}, p.look, { kid: false }), skill: p.skill, reach: GT.reachOf(p.skill), mood: 84, card: [] });
    GT.tell(`${p.name} learned to play at your academy, and has joined the club.`, 'good');
  });
  GT.goodPupils = o =>
    (Array.isArray(o) ? o : [])
      .filter(p => p && typeof p === 'object' && p.look && typeof p.look === 'object')
      .slice(0, CLASS)
      .map(p => ({ id: String(p.id || GT.uid()).slice(0, 24), name: GT.cleanName(p.name, 40) || 'Somebody small', look: Object.assign({}, p.look, { kid: true }), skill: clamp(+p.skill || 0.1, 0, 0.75), visits: clamp(Math.round(+p.visits || 0), 0, 999), last: Math.round(+p.last || -1) }));
})();
