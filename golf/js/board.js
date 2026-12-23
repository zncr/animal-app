/* The leaderboards. GT.players(W): everybody who plays at the club, the player, members and golf pros, with a handicap, a best round,
 * wins and holes in one. GT.country(W): a hundred clubs in order, with this one among them if it is good enough. A club gets points
 * out of 100 for its holes, grass, name, tournaments and comfort. The other clubs are drawn from the game's own number, so that they
 * keep their names, and they have good weeks and bad ones. W.ranks = { pos: place last Monday (0: not in it), was: the Monday before,
 * best: how many of the PRIZES have been given }. The honours board is every club champion in GT.S.book.champs. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);

  /* ---------- the people ---------- */
  const least = W => Math.max(3, Math.min(6, GT.openHoles(W).length)); // a round this short says nothing
  const round = (W, L) =>
    L.filter(r => r && r.holes >= Math.min(3, least(W)))
      .sort((a, b) => (b.holes >= least(W)) - (a.holes >= least(W)) || a.to / a.holes - b.to / b.holes)[0] || null;
  GT.SORTS = {
    hcp: { name: 'Handicap', by: q => q.hcp },
    best: { name: 'Best round', by: q => (q.best ? q.best.to / q.best.holes : 99) },
    wins: { name: 'Wins', by: q => -q.wins },
    aces: { name: 'Aces', by: q => -q.aces },
  };
  // Everybody, best first by one of the SORTS: {id, name, look, kind: 'you' | 'member' | 'pro', hcp, best: {to, holes}, wins, aces, pos}.
  GT.players = function (W, sort) {
    const S = GT.S,
      B = S.book,
      mine = B.rounds.concat(S.me.rounds || []).map(r => ({ to: num(r.to), holes: num(r.n) === num(r.holes) || !r.holes ? num(r.n) : num(r.holes) })),
      duels = Object.values(B.duels || {}).reduce((a, d) => a + num(d.w), 0),
      L = [{ id: 'you', name: S.me.name, look: S.me, kind: 'you', hcp: GT.handicap ? GT.handicap() : 28, best: round(W, mine), wins: B.wins.length + duels, aces: B.aces.filter(a => a.name === S.me.name).length }];
    for (const q of W.members) L.push({ id: q.id, name: q.name, look: q.look, kind: 'member', hcp: GT.hcpOf(q.skill), best: round(W, [q.best]), wins: num(q.wins), aces: num(q.aces) });
    for (const s of GT.pros ? GT.pros(W) : []) L.push({ id: 's' + s.id, name: s.name, look: s.look, kind: 'pro', hcp: GT.hcpOf(GT.proPlays ? GT.proPlays(s) : s.skill), best: null, wins: num(s.wins), aces: num(s.aces) });
    const by = (GT.SORTS[sort] || GT.SORTS.hcp).by;
    L.sort((a, b) => by(a) - by(b) || a.hcp - b.hcp || (a.name < b.name ? -1 : 1));
    L.forEach((q, i) => (q.pos = i && by(L[i - 1]) === by(q) ? L[i - 1].pos : i + 1));
    return L;
  };
  GT.on('ace', d => {
    const g = d && d.g,
      W = GT.W;
    if (!g || !W || GT.S.demo) return;
    const q = W.members.find(x => (g.memberId ? x.id === g.memberId : x.name === g.name));
    if (q) q.aces = num(q.aces) + 1;
  });
  // Practice helps a little. Lessons help more.
  GT.on('leave', d => {
    const g = d && d.g,
      q = g && g.memberId && GT.W.members.find(x => x.id === g.memberId);
    if (q && (g.card || []).length >= 3) q.skill = Math.min(0.94, q.skill + 0.004 * Math.max(0, 0.9 - q.skill));
  });
  GT.on('match', d => {
    if (!d || GT.S.demo) return;
    if (d.how === 'lost' && d.foe) {
      const q = GT.W.members.find(x => x.id === d.foe.id || x.name === d.foe.name);
      if (q) q.wins = num(q.wins) + 1;
    }
    if (d.state === 'done' && d.past)
      for (const p of d.past.pairs) {
        const q = p.v > 0 && d.W.members.find(x => x.id === p.id);
        if (q) q.wins = num(q.wins) + 1;
      }
  });
  GT.on('event', d => {
    const W = GT.W,
      e = d && d.e;
    if (!e || d.state !== 'done') return;
    const q = W.members.find(x => x.id === e.champ);
    if (q) q.wins = num(q.wins) + 1;
    if (e.key !== 'champs') return;
    for (const p of e.field) {
      const w = W.members.find(x => x.id === p.id);
      if (w) w.mood = Math.min(100, w.mood + 6); // everybody likes to be asked
    }
  });
  // The champions of this club, latest first: [{year, name, to, you}].
  GT.honours = W => GT.S.book.champs.filter(c => c && c.key === 'champs' && (c.site ? c.site === W.id : c.at === W.name)).map(c => ({ year: GT.year(c.day), name: c.name, to: c.to, you: !!c.you }));

  /* ---------- the country ---------- */
  const COUNT = 100,
    FRONT = ['Royal', 'Old', 'Upper', 'Nether', 'Great', 'Little', 'West', 'North', 'Saint', 'Lower', 'Much', 'Long'],
    PLACE = ['Mumbling', 'Dunkirkle', 'Wetherby Edge', 'Crumpet', 'Bramblewick', 'Drizzle', 'Porthwobble', 'Snoring', 'Thistle', 'Gullane Moor', 'Pudding', 'Heatherby', 'Kettering Sands', 'Larkmoor', 'Biggleston', 'Foxholes', 'Marmalade', 'Whinny', 'Tumbledown', 'Ambling', 'Sandwick', 'Puddlecombe', 'Fernyhough', 'Grumbling'],
    KIND = ['Links', 'Park', 'Heath', 'Downs', 'Hall', 'Bay', 'Moor', 'Common'];
  // What place r of the hundred is worth: the last of them 40 points, the first 93.
  const worth = r => 40 + 53 * Math.pow(clamp(1 - (r - 1) / (COUNT - 1), 0, 1), 1.4);
  let made = { id: null, L: [] };
  function others(W) {
    const id = `${GT.S.id}.${W.id}`;
    if (made.id === id) return made.L;
    const r = GT.rng(GT.hash(`${GT.S.id}.country`)),
      names = new Set(GT.rivals ? GT.rivals(W).clubs.map(c => c.name) : []),
      L = [];
    while (L.length < COUNT - 4) {
      const p = r.pick(PLACE),
        n = r() < 0.45 ? `${r.pick(FRONT)} ${p}` : `${p} ${r.pick(KIND)}`;
      if (names.has(n)) continue;
      names.add(n);
      L.push({ name: n, base: worth(1 + ((L.length + 0.5) * COUNT) / (COUNT - 4)), key: L.length });
    }
    made = { id, L };
    return L;
  }
  const kinds = W => new Set(W.builds.filter(b => !GT.BUILDS[b.type].mark && !(b.type === 'club' && !b.lvl)).map(b => b.type)).size;
  const TROPHY = { club: 1, champs: 1, cup: 2, county: 3, national: 5, major: 8, world: 12 };
  // Where the points come from: [{key, name, have, of, text}], out of 100 together.
  GT.clubPoints = function (W) {
    const n = GT.openHoles(W).length,
      C = GT.courseMarks(W),
      g = n ? GT.courseCondition(W) : 0,
      held = W.held || {},
      won = Object.keys(TROPHY).reduce((a, k) => a + (held[k] ? TROPHY[k] : 0), 0);
    return [
      { key: 'holes', name: 'Holes', of: 40, have: n ? 40 * clamp((C.all - 2.5) / 5, 0, 1) * Math.sqrt(Math.min(1, n / 18)) : 0, text: n < 18 ? 'More holes, and better ones.' : 'Better holes.' },
      { key: 'grass', name: 'Grass', of: 15, have: 15 * clamp((g - 0.5) / 0.42, 0, 1), text: 'Greenkeepers, sprinklers and a bigger shed.' },
      { key: 'name', name: 'Reputation', of: 20, have: 20 * clamp(W.rep / 95, 0, 1), text: 'Happy golfers and good tournaments.' },
      { key: 'events', name: 'Tournaments held', of: 15, have: Math.min(15, won), text: 'Hold each of the tournaments once. The big ones count most.' },
      { key: 'comfort', name: 'Places to go', of: 10, have: 10 * Math.min(1, kinds(W) / 12), text: 'Twelve different kinds of building.' },
    ];
  };
  const total = W => Math.round(GT.clubPoints(W).reduce((a, q) => a + q.have, 0) * 10) / 10;
  // All of them in order, the first hundred counting: [{name, pts, pos, you, near}]. near: one of the four clubs down the road.
  GT.country = function (W) {
    const week = Math.floor(GT.S.day / GT.WEEK),
      wob = k => (GT.rng(GT.hash(`${GT.S.id}.${k}.${week}`))() - 0.5) * 3,
      L = others(W).map(c => ({ name: c.name, pts: c.base + wob(c.key) }));
    if (GT.rivals) for (const c of GT.rivals(W).clubs) L.push({ name: c.name, pts: 34 + c.lvl * 52 + wob(c.key), near: true });
    for (const c of L) c.pts = Math.round(clamp(c.pts, 1, 97) * 10) / 10;
    L.push({ name: W.name, pts: total(W), you: true });
    L.sort((a, b) => b.pts - a.pts || (b.you ? 1 : 0) - (a.you ? 1 : 0) || (a.name < b.name ? -1 : 1));
    L.forEach((c, i) => (c.pos = i + 1));
    return L;
  };
  GT.rankOf = W => {
    const q = GT.country(W).find(c => c.you);
    return q.pos <= COUNT ? q.pos : 0;
  };
  // What a new best place is worth, once each.
  const PRIZES = [
    { at: 100, gift: 2000, text: 'The golf almanac has put you in its hundred best clubs, on the last page.' },
    { at: 75, gift: 4000, text: 'You are among the 75 best clubs in the country. The almanac spelt the name right this time.' },
    { at: 50, gift: 8000, text: 'You are in the top 50. A coach party has rung to ask where to park.' },
    { at: 25, gift: 15000, text: 'You are in the top 25. Other clubs have started to copy your flags.' },
    { at: 10, gift: 30000, text: 'You are one of the ten best clubs in the country. Bankers hold the door for you.' },
    { at: 1, gift: 80000, text: 'You are the best golf club in the country. There was a shed here once.' },
  ];
  GT.nextRank = W => PRIZES[ranks(W).best] || null;
  const ranks = W => (W.ranks = W.ranks || { pos: 0, was: 0, best: 0 });
  GT.goodRanks = o => {
    const w = (v, hi) => clamp(Math.round(num(v)), 0, hi);
    return o && typeof o === 'object' ? { pos: w(o.pos, COUNT), was: w(o.was, COUNT), best: w(o.best, PRIZES.length) } : { pos: 0, was: 0, best: 0 };
  };
  GT.on('dayStart', day => {
    const S = GT.S,
      W = GT.W;
    if (S.demo || !W || GT.weekday(day) || !GT.isOpen('ranks')) return;
    const K = ranks(W),
      pos = GT.rankOf(W);
    K.was = K.pos;
    K.pos = pos;
    let last = null,
      sum = 0;
    while (pos && PRIZES[K.best] && pos <= PRIZES[K.best].at) {
      last = PRIZES[K.best++];
      sum += last.gift;
    }
    if (last) {
      if (!GT.free()) GT.earn(sum, 'prize');
      GT.tell(`${last.text}${GT.free() ? '' : ` It sends ${m(sum)}.`}`, 'good');
      GT.emit('rank', { W, pos });
    }
  });
})();
