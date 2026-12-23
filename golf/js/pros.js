/* Golf pros: people you hire to teach. Each has a strength and a manner, draws customers by name, gets better with practice,
 * can be sent away on courses, and plays for the club when it holds a tournament. Pros live in W.staff with kind 'pro'. */
(function () {
  'use strict';
  const GT = globalThis.GT, clamp = GT.clamp;

  GT.PRO_BEST = {
    drive: { name: 'Long game', line: 'Drives and long irons', helps: ['power', 'accuracy'] },
    short: { name: 'Short game', line: 'Chips, pitches and bunkers', helps: ['short'] },
    putt: { name: 'Putting', line: 'Everything on the green', helps: ['putt'] },
  };
  // teach, play and fame are how quickly each grows, against 1. mood: what a lesson does for the pupil. price: what people will pay.
  GT.PRO_TRAITS = {
    patient: { name: 'Patient', line: 'Has never once sighed at a pupil.', teach: 1.15, play: 0.95, fame: 0.9, mood: 1.3, price: 1 },
    loud: { name: 'Loud', line: 'Can be heard from the fourteenth.', teach: 1, play: 1, fame: 1.35, mood: 0.8, price: 1 },
    charming: { name: 'Charming', line: 'Pupils come back even when they get worse.', teach: 0.85, play: 0.9, fame: 1.2, mood: 1.5, price: 1.15 },
    stern: { name: 'Stern', line: 'Believes a pupil should suffer a little first.', teach: 1.3, play: 1.05, fame: 0.85, mood: 0.5, price: 1 },
    showoff: { name: 'Show-off', line: 'Demonstrates everything twice, the second time blindfolded.', teach: 0.85, play: 1.2, fame: 1.25, mood: 1, price: 1.1 },
    gadgets: { name: 'Gadget lover', line: 'Films your swing from nine angles and a drone.', teach: 1.2, play: 0.95, fame: 1, mood: 0.95, price: 1.1 },
    zen: { name: 'Calm', line: 'Tells pupils to become the ball.', teach: 1, play: 1.1, fame: 1, mood: 1.2, price: 1 },
    veteran: { name: 'Old hand', line: 'Nearly won something once and will tell you about it.', teach: 1.1, play: 0.85, fame: 1.05, mood: 1.1, price: 1 },
  };
  GT.PRO_COURSES = [
    { key: 'workshop', name: 'Weekend workshop', days: 1, cost: 500, star: 1, skill: 0.035, fame: 1, line: 'Biscuits, a flipchart and one good idea.' },
    { key: 'swing', name: 'Swing science week', days: 3, cost: 1900, star: 2, skill: 0.09, fame: 3, line: 'Comes home with charts and a new way to stand.' },
    { key: 'tour', name: 'A spell on tour', days: 4, cost: 3200, star: 3, skill: 0.05, fame: 13, line: 'Plays with the big names, and gets seen doing it.' },
    { key: 'master', name: 'Master teacher diploma', days: 5, cost: 7000, star: 4, skill: 0.16, fame: 8, line: 'The best training there is. The certificate is enormous.' },
  ];
  const isPro = s => s.kind === 'pro', busy = new Map();            // pro id -> the booking they are giving
  GT.pros = W => W.staff.filter(isPro);
  GT.prosIn = W => GT.pros(W).filter(s => !s.away);
  GT.proRoom = W => GT.free() ? 6 : [0, 1, 2, 3, 5][W.stars - 1];
  GT.proMarks = s => s.skill > 0.85 ? 'one of the best teachers around' : s.skill > 0.68 ? 'a very good teacher' : s.skill > 0.5 ? 'a good teacher' : s.skill > 0.35 ? 'a decent teacher' : 'still learning to teach';
  GT.fameWords = f => f > 80 ? 'Famous' : f > 55 ? 'Well known' : f > 30 ? 'Known locally' : f > 12 ? 'Known to a few' : 'Unknown';
  GT.proPlays = s => clamp(0.6 + s.skill * 0.27 + s.fame * 0.0008 + (GT.PRO_TRAITS[s.trait].play - 1) * 0.12, 0.55, 0.99);
  const payFor = s => Math.round((85 + s.skill * 150 + s.fame * 2.6) / 5) * 5;

  // This week's three candidates. They are worked out from the week, so looking twice never changes them.
  GT.proOffers = function () {
    const W = GT.W, week = Math.floor(GT.S.day / GT.WEEK), r = GT.rng(GT.hash(`${W.id}.pros.${week}`)), out = [], turn = r.int(0, 2), bests = [0, 1, 2].map(k => ['drive', 'short', 'putt'][(k + turn) % 3]), gone = GT.S.flags['pros.' + W.id + '.' + week] || 0;
    for (let i = 0; i < 3; i++) {
      const trait = r.pick(Object.keys(GT.PRO_TRAITS)), skill = clamp(0.24 + W.stars * 0.055 + r.range(-0.1, 0.16), 0.2, 0.8), fame = clamp((W.stars - 2) * 9 + r.range(0, 16) * (r() < 0.25 ? 2.2 : 1), 0, 75), look = GT.randomLook ? GT.randomLook(r) : null;
      const s = { key: i, name: GT.personName(r), look, best: bests[i], trait, skill: Math.round(skill * 100) / 100, fame: Math.round(fame), reach: Math.round(r.range(0.97, 1.08) * 100) / 100 }; s.wage = payFor(s); s.sign = Math.round(s.wage * 6 / 50) * 50; if (!(gone >> i & 1)) out.push(s);
    }
    return out;
  };
  GT.whyNoPro = function (W) { if (!GT.free() && W.stars < GT.STAFF.pro.star) return `Pros will only work for a club with ${GT.plural(GT.STAFF.pro.star, 'star')}.`; if (GT.pros(W).length >= GT.proRoom(W)) return `${GT.plural(GT.proRoom(W), 'pro')} is as many as your club can keep busy. More stars would help.`; return null; };
  GT.hirePro = function (o) {
    const W = GT.W, why = GT.whyNoPro(W), fee = GT.costOf(o.sign); if (why) return { ok: false, why }; if (!GT.can(fee)) return { ok: false, why: `Signing costs ${GT.money(fee)}, and you do not have it.` };
    GT.spend(fee, 'wages'); const week = Math.floor(GT.S.day / GT.WEEK), k = 'pros.' + W.id + '.' + week; GT.S.flags[k] = (GT.S.flags[k] || 0) | 1 << o.key; for (const f in GT.S.flags) if (f.startsWith('pros.' + W.id + '.') && f !== k) delete GT.S.flags[f];
    const s = { id: W.nextId++, kind: 'pro', name: o.name, look: o.look, skill: o.skill, wage: o.wage, zone: 'all', since: GT.S.day, best: o.best, trait: o.trait, fame: o.fame, reach: o.reach, lessons: 0, earned: 0, wins: 0, plays: true, away: null };
    W.staff.push(s); GT.tell(`${s.name} has joined as a golf pro. ${GT.teachPlaces(W).length ? 'Lessons start straight away.' : 'There is nowhere to teach yet: build a practice green, a driving range or a golf school.'}`, 'good'); GT.emit('staff', W); return { ok: true, staff: s };
  };
  GT.courseWhyNot = function (W, s, C) { if (s.away) return 'Already away.'; if (!GT.free() && W.stars < C.star) return `Needs ${GT.plural(C.star, 'star')}.`; if (s.skill > 0.97 && C.fame < 5) return 'Has nothing left to learn there.'; if (W.event && W.event.state === 'live') return 'There is a tournament on.'; if (!GT.can(GT.costOf(C.cost))) return 'You cannot afford it.'; return null; };
  GT.sendPro = function (s, key) {
    const W = GT.W, C = GT.PRO_COURSES.find(c => c.key === key), why = C ? GT.courseWhyNot(W, s, C) : 'No such course.'; if (why) return { ok: false, why };
    GT.spend(GT.costOf(C.cost), 'wages'); const b = busy.get(s.id); if (b) GT.dropLesson(b); s.away = { key, back: GT.S.day + C.days }; GT.tell(`${s.name} is off to the ${C.name.toLowerCase()} and back in ${GT.plural(C.days, 'day')}.`, 'info'); GT.emit('staff', W); return { ok: true };
  };
  GT.on('dayStart', day => {
    busy.clear(); for (const W of GT.S.sites) for (const s of GT.pros(W)) { if (!s.away || s.away.back > day) continue; const C = GT.PRO_COURSES.find(c => c.key === s.away.key), T = GT.PRO_TRAITS[s.trait]; s.away = null; if (!C) continue;
      s.skill = Math.min(1, Math.round((s.skill + C.skill * (1.25 - s.skill)) * 1000) / 1000); s.fame = Math.min(100, s.fame + C.fame * T.fame); const pay = payFor(s), up = pay - s.wage; if (up > 0) s.wage = pay; if (W === GT.W) GT.tell(`${s.name} is back from the ${C.name.toLowerCase()}, now ${GT.proMarks(s)}${up > 0 ? `, and costs ${GT.money(up)} a day more` : ''}.`, 'good'); GT.emit('staff', W); }
  });
  // Practice makes teachers better too, and good word gets round.
  GT.on('weekEnd', () => { for (const W of GT.S.sites) for (const s of GT.pros(W)) { const n = s.lessons - (s.last || 0), T = GT.PRO_TRAITS[s.trait]; s.last = s.lessons; s.skill = Math.min(1, Math.round((s.skill + Math.min(n, 30) * 0.0009 * (1.2 - s.skill)) * 1000) / 1000); s.fame = clamp(Math.round((s.fame + Math.min(n, 40) * 0.045 * s.skill * T.fame - 0.25) * 10) / 10, 0, 100); const pay = payFor(s); if (pay > s.wage) s.wage = Math.min(pay, s.wage + 10); } });

  /* ---------- customers they bring ---------- */
  GT.proDraw = W => GT.pros(W).reduce((a, s) => a + (3 + s.fame * 0.2) * (s.away ? 0.3 : 1), 0);

  /* ---------- lessons ---------- */
  const TEACH = { school: 3, range: 2, putt: 1 };
  GT.teachPlaces = W => W.builds.filter(b => TEACH[b.type]);
  const placeFor = (W, s) => { const L = GT.teachPlaces(W), used = [...busy.values()].map(q => q.b); if (!L.length) return null; const good = b => TEACH[b.type] + (s.best === 'putt' && b.type === 'putt' ? 3 : 0) + (s.best === 'drive' && b.type === 'range' ? 2 : 0) - used.filter(q => q === b).length * 2; return L.slice().sort((a, b) => good(b) - good(a))[0]; };
  GT.lessonFair = (s, b) => (16 + s.skill * 34 + s.fame * 0.35) * GT.PRO_TRAITS[s.trait].price * (b && b.type === 'school' ? 1.25 : 1);
  GT.lessonPrice = (W, s, b) => Math.max(1, Math.round(GT.lessonFair(s, b) * (W.lesson || 1)));
  // Would this golfer like a lesson, and is somebody free to give one? Holds the pro until the lesson ends or is dropped.
  GT.findLesson = function (g, W) {
    if (g.kind === 'pro' || g.kind === 'you' || g.lesson || (W.event && W.event.state === 'live')) return null; const free = GT.prosIn(W).filter(s => !busy.has(s.id)); if (!free.length || !GT.teachPlaces(W).length) return null;
    const s = GT.R.pick(free), b = placeFor(W, s), dear = W.lesson || 1, keen = (g.kind === 'member' ? 0.34 : g.kind === 'range' ? 0.42 : g.kind === 'family' ? 0.1 : 0.2) * (1.25 - (g.skill || 0.4) * 0.8) * (0.85 + s.fame * 0.006) * (dear < 1 ? 1 + (1 - dear) * 0.7 : 1 / (1 + ((dear - 1) / 0.4) ** 2)); if (GT.R() > keen) return null;
    const q = { pro: s, b, price: GT.lessonPrice(W, s, b), g, at: GT.S.played, W: W.id }; busy.set(s.id, q); g.lesson = q; return q;
  };
  GT.dropLesson = function (q) { if (!q) return; if (busy.get(q.pro.id) === q) busy.delete(q.pro.id); if (q.g && q.g.lesson === q) q.g.lesson = null; };
  GT.endLesson = function (g, q) {
    if (!q) return 0; GT.dropLesson(q); const W = GT.W, s = q.pro, T = GT.PRO_TRAITS[s.trait]; if (!W.staff.includes(s)) return 0; GT.earn(q.price, 'practice'); if (q.b) q.b.cash = (q.b.cash || 0) + q.price; s.lessons++; s.earned += q.price; g.spent = (g.spent || 0) + q.price; g.warm = true; g.taught = s.name;
    const gain = (0.035 + s.skill * 0.075) * T.teach * (1.05 - (g.skill || 0.4)); g.skill = Math.min(0.94, (g.skill || 0.4) + gain); if (g.mood !== undefined) g.mood = clamp(g.mood + 5 * T.mood + s.skill * 4, 0, 100);
    if (g.memberId) { const q2 = W.members.find(x => x.id === g.memberId); if (q2) { q2.skill = Math.min(0.94, (q2.skill || 0.4) + gain * 0.3); q2.mood = clamp((q2.mood || 60) + 2 * T.mood, 0, 100); q2.lessons = (q2.lessons || 0) + 1; } } GT.emit('lesson', { s, g, price: q.price }); return q.price;
  };
  // A booking nobody turned up for does not hold the pro all day.
  GT.systems.push({ name: 'pros', step() { for (const q of busy.values()) if (GT.S.played - q.at > 45) GT.dropLesson(q); }, reset() { busy.clear(); } });
  GT.lessonOf = s => busy.get(s.id) || null;
  // Where a pro on duty stands: beside a pupil who has arrived, else at the place they teach, else by the clubhouse.
  GT.proPost = function (W, s) {
    const q = busy.get(s.id);
    if (q && q.b) { const e = GT.door(q.b); return q.g && q.g.x !== undefined && GT.dist(q.g.x, q.g.y, e.x, e.y) < 7 ? { x: q.g.x + 0.55, y: q.g.y + 0.35, face: Math.PI, b: q.b } : { x: e.x + 0.45, y: e.y + 0.3, face: 0, b: q.b }; }
    const b = placeFor(W, s) || W.builds.find(x => x.type === 'shop') || W.builds.find(x => x.type === 'club'); if (!b) return { x: W.gate.x, y: W.gate.y - 2, face: 0, b: null }; const d = GT.door(b), k = GT.pros(W).indexOf(s); return { x: d.x + 0.45 + k * 0.7, y: d.y + 0.3, face: 0, b };
  };

  /* ---------- tournaments ---------- */
  GT.proField = W => GT.prosIn(W).filter(s => s.plays).map(s => ({ id: 's' + s.id, name: s.name, look: s.look, skill: GT.proPlays(s), reach: s.reach || 1, ours: true }));
  GT.on('event', d => {
    if (!d || d.state !== 'done' || !GT.W || !GT.board) return; const W = GT.W, rows = GT.board(W) || [], E = d.e || W.event, big = (GT.EVENTS || []).find(q => E && q.key === E.key), star = big ? big.star : 1;
    for (const s of GT.pros(W)) { const i = rows.findIndex(q => q.ours && q.name === s.name); if (i < 0) continue; const T = GT.PRO_TRAITS[s.trait], top = i === 0 ? 7 : i < 3 ? 3.5 : i < 10 ? 1.2 : 0; s.fame = Math.min(100, Math.round((s.fame + top * (0.6 + star * 0.5) * T.fame) * 10) / 10); if (i === 0) { s.wins++; W.rep = Math.min(100, W.rep + star * 0.8); GT.tell(`${s.name}, your own pro, has won ${E.name.replace(/^The /, 'the ').replace(/^([A-Z])(?!he )/, (a, c) => 'the ' + c.toLowerCase())}. Expect a queue for lessons.`, 'good'); } else if (i < 3) GT.tell(`${s.name}, your own pro, came ${i === 1 ? 'second' : 'third'}. People have noticed.`, 'good'); }
  });
})();
