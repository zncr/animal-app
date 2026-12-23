/* Your own golfer: what they can do, lessons, their handicap, and playing a round without you.
 * S.me.ab: power, accuracy, short and putt, 0 to 10. S.me.rounds: the last twenty rounds. */
(function () {
  'use strict';
  const GT = globalThis.GT, clamp = GT.clamp, NEW = 24;
  GT.ABILITY = {
    power: { name: 'Power', line: 'Hits the ball further.' }, accuracy: { name: 'Accuracy', line: 'A wider mark to hit on full shots.' },
    short: { name: 'Short game', line: 'Easier chips and bunker shots.' }, putt: { name: 'Putting', line: 'A wider mark to hit on the green.' },
  };
  const ab = () => { const me = GT.S.me, a = me.ab = me.ab || {}; for (const k in GT.ABILITY) a[k] = clamp(Number.isFinite(a[k]) ? a[k] : 1, 0, 10); me.rounds = Array.isArray(me.rounds) ? me.rounds : []; return a; };
  GT.myAbility = ab;
  GT.meKit = function () { const a = ab(), wide = v => 0.8 + v * 0.07; return { reach: 0.93 + a.power * 0.017, band: wide(a.accuracy), putt: wide(a.putt), short: wide(a.short), skill: clamp(0.14 + (a.accuracy * 0.4 + a.short * 0.27 + a.putt * 0.33) * 0.079, 0.1, 0.94) }; };
  GT.learnMe = function (key, n) { const a = ab(); if (!(key in GT.ABILITY)) return; a[key] = Math.min(10, a[key] + n * (1.15 - a[key] / 10)); };

  /* ---------- lessons ---------- */
  GT.myLessonCost = (s, key) => GT.costOf(Math.round((70 + ab()[key] * 45 + s.skill * 60) / 10) * 10);
  GT.myLessonGain = (s, key) => (0.3 + s.skill * 0.55) * (GT.PRO_BEST[s.best].helps.includes(key) ? 1.45 : 0.85) * GT.PRO_TRAITS[s.trait].teach * (1.12 - ab()[key] / 10);
  GT.myLessonWhy = function (s, key) { const W = GT.W; if (!s) return 'You need a golf pro.'; if (s.away) return `${s.name} is away.`; if (!GT.teachPlaces(W).length) return 'There is nowhere to teach. Build a practice green, a driving range or a golf school.'; if (GT.S.me.lessonDay === GT.S.day) return 'One lesson a day is all your arms can take.'; if (ab()[key] >= 9.95) return 'There is nothing left to teach you.'; if (!GT.can(GT.myLessonCost(s, key))) return 'You cannot afford it.'; return null; };
  GT.trainMe = function (s, key) { const why = GT.myLessonWhy(s, key); if (why) return { ok: false, why }; const a = ab(), was = a[key], cost = GT.myLessonCost(s, key); GT.spend(cost, 'other'); a[key] = Math.min(10, was + GT.myLessonGain(s, key)); GT.S.me.lessonDay = GT.S.day; s.lessons++; GT.emit('me', GT.S.me); return { ok: true, was, now: a[key], cost }; };

  /* ---------- the handicap ---------- */
  // Each round of three holes or more becomes shots over par for eighteen holes, with disasters capped and hard holes allowed for.
  // A short round says less about somebody than a full one, so it moves the handicap less.
  // The handicap is the average of the best two in every five of the last twenty. Until six rounds are in, the missing ones count as 24.
  GT.handicap = function () { ab(); const L = GT.S.me.rounds.slice(0, 20).map(q => q.d).sort((a, b) => a - b), n = L.length; if (!n) return NEW; const k = Math.max(1, Math.round(n * 0.4)), h = L.slice(0, k).reduce((a, v) => a + v, 0) / k; return Math.round(clamp(n < 6 ? (h * n + NEW * (6 - n)) / 6 : h, -5, 54) * 10) / 10; };
  GT.hcpText = v => { v = v === undefined ? GT.handicap() : v; return v < 0 ? `+${(-v).toFixed(1)}` : v.toFixed(1); };         // golfers write a handicap better than par with a plus
  GT.shotsFor = (hcp, holes) => Math.round(hcp * holes / 18);
  GT.addRound = function (o) {
    const me = GT.S.me; ab(); let card = (o.card || []).filter(c => c && c.par && c.n); if (!card.length) return null; const was = GT.handicap();
    if (card.length < 3) { me.loose = (Array.isArray(me.loose) ? me.loose : []).concat(card.map(c => ({ id: c.id, par: c.par, n: c.n }))); if (me.loose.length < 3) return { was, now: was, short: 3 - me.loose.length }; card = me.loose; me.loose = []; }
    const hard = card.reduce((a, c) => { const h = GT.W.holes.find(q => q.id === c.id); return a + (h && h.rate ? clamp((h.rate.tough - 4) * 0.06, -0.15, 0.3) : 0); }, 0), over = card.reduce((a, c) => a + Math.min(4, c.n - c.par), 0);
    me.rounds.unshift({ day: GT.S.day, name: o.name || GT.W.name, n: card.length, to: card.reduce((a, c) => a + c.n - c.par, 0), d: Math.round((was + ((over - hard) / card.length * 18 - was) * Math.min(1, Math.sqrt(card.length / 18))) * 10) / 10, event: !!o.event, auto: !!o.auto }); if (me.rounds.length > 20) me.rounds.length = 20;
    const now = GT.handicap(); if (now !== was) GT.emit('handicap', { was, now }); return { was, now };
  };

  /* ---------- playing without you ---------- */
  GT.auto = null;                                                  // the round your golfer is playing alone: {group, card}
  GT.autoRound = function (holes, o) {
    o = o || {}; const W = GT.W, me = GT.S.me, k = GT.meKit(), set = (GT.CLUBSETS || [])[me.clubs] || { reach: 1 }; holes = (holes || []).filter(h => h.open && !h.wrong); if (!holes.length) return { ok: false, why: 'There is no hole to play.' }; if (GT.auto) return { ok: false, why: `${me.name} is already out there.` }; if (!GT.spawnGroup) return { ok: false, why: 'Nobody can play just now.' };
    const run = GT.auto = { card: [], holes: holes.length, event: !!o.event, W: W.id }; const end = () => { if (GT.auto !== run) return; GT.auto = null; let r = null; if (run.card.length) { for (const key in GT.ABILITY) GT.learnMe(key, 0.012 * run.card.length); r = GT.addRound({ name: W.name, card: run.card, event: run.event, auto: true }); const to = run.card.reduce((a, c) => a + c.n - c.par, 0); if (!run.event) GT.tell(`${me.name} finished ${GT.plural(run.card.length, 'hole')} ${to === 0 ? 'level with par' : `${Math.abs(to)} ${to > 0 ? 'over' : 'under'} par`}.${r && r.now !== r.was ? ` Handicap ${GT.hcpText(r.now)}.` : ''}`, to <= 0 ? 'good' : 'info'); } if (o.done) o.done(run.card, r); GT.emit('autoDone', { card: run.card, r }); };
    run.group = GT.spawnGroup({ kind: 'you', players: [{ name: me.name, look: Object.assign({}, me), skill: k.skill, reach: k.reach * (set.reach || 1) }], holes: holes.map(h => h.id), onHole(g, hole, n) { const h = hole && hole.par ? hole : W.holes.find(q => q.id === hole); if (h) run.card.push({ id: h.id, par: h.par, n }); }, onDone: end });
    if (!run.group) { GT.auto = null; return { ok: false, why: 'The first tee is full. Try again in a moment.' }; } return { ok: true, run };
  };
  GT.on('dayEnd', () => { if (GT.auto) { const a = GT.auto; if (a.card.length) GT.addRound({ card: a.card, event: a.event, auto: true }); GT.auto = null; } }); GT.on('enter', () => { GT.auto = null; });
})();
