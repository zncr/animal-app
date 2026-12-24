/* Matches: hole by hole against a member, a visitor, one of the golf pros or a rival owner, with strokes given by handicap.
 * The first half is the match itself (GT.match) and needs no page. The second half is what you see: choosing somebody, their turns and the cards.
 *
 * Others can offer opponents: GT.rivalsToPlay.push(() => [{ name, look, skill, hcp, line, done(result) }]). hcp, line and done may be left out;
 * result is { how: 'won' | 'lost' | 'half', words: '3 and 2', foe }, seen from the player's side. GT.emit('match', result) tells everyone else.
 *
 * GT.S.book.duels = { name: { w, h, l, day } }: matches the player has won, halved and lost against somebody, and the day of the last one. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { SURF, clamp } = GT,
    M = (GT.match = {});
  GT.rivalsToPlay = GT.rivalsToPlay || [];
  const GIVEN = (M.GIVEN = 2 / 30), // squares: a putt of two feet is knocked back without being hit
    MOST = 60; // how many people are remembered

  /* ---------- the match ---------- */
  const other = who => (who === 'me' ? 'foe' : 'me');
  // Shots given: the difference in handicap for the number of holes played, on the hardest holes first and round again if there are many.
  M.shots = function (W, holes, mine, theirs) {
    const n = GT.shotsFor(Math.abs(mine - theirs), holes.length),
      to = n ? (mine > theirs ? 'me' : 'foe') : null,
      at = {};
    for (const h of holes) if (!h.rate || h.stale) GT.rateHole(W, h);
    const hard = holes.slice().sort((a, b) => b.rate.tough - a.rate.tough || b.par - a.par || a.id - b.id);
    for (let k = 0; k < n; k++) at[hard[k % hard.length].id] = (at[hard[k % hard.length].id] || 0) + 1;
    return { n, to, at };
  };
  // T is a match in progress. P and Q are the hole as the player and the opponent are playing it (see GT.swinging.begin).
  M.begin = (W, holes, mine, foe) => ({ W, holes, foe, shots: M.shots(W, holes, mine, foe.hcp), done: [], P: null, Q: null, hole: null, honour: 'me', gaveUp: null, over: null });
  M.hole = function (T, h, P) {
    T.hole = h;
    T.P = P;
    T.Q = GT.swinging.begin(T.W, h);
    T.gaveUp = null;
  };
  M.gets = (T, who, h) => (T.shots.to === who ? T.shots.at[(h || T.hole).id] || 0 : 0);
  const side = (T, who) => (who === 'me' ? T.P : T.Q);
  // Strokes less the shots given. Somebody who has picked up has no score at all.
  const net = (T, who) => (side(T, who).up ? Infinity : side(T, who).n - M.gets(T, who));
  const left = p => GT.dist(p.x, p.y, p.hole.pin.x, p.hole.pin.y);
  // Whose turn it is: 'me', 'foe', or 'end' when the hole is settled, which can be before both have holed out.
  M.next = function (T) {
    const { P, Q } = T;
    if (T.gaveUp || P.up || Q.up || (P.done && Q.done)) return 'end';
    for (const who of ['me', 'foe']) if (side(T, who).done) return net(T, other(who)) + 1 > net(T, who) ? 'end' : other(who);
    if (!P.n && !Q.n) return T.honour;
    if (!P.n || !Q.n) return P.n ? 'foe' : 'me';
    return left(P) >= left(Q) ? 'me' : 'foe';
  };
  // How the hole came out for the player: 'won', 'lost' or 'half'.
  M.result = function (T) {
    if (T.gaveUp) return T.gaveUp === 'me' ? 'lost' : 'won';
    const { P, Q } = T;
    if (P.done !== Q.done) return (P.done ? !P.up : Q.up) ? 'won' : 'lost'; // the other one can no longer halve it, or has picked up
    const a = net(T, 'me'),
      b = net(T, 'foe');
    return a < b ? 'won' : a > b ? 'lost' : 'half';
  };
  // Close enough that nobody makes you putt it.
  M.given = p => !p.done && p.n > 0 && left(p) <= GIVEN && GT.surfAt(p.W, p.x, p.y) === SURF.GREEN;
  M.give = function (p) {
    p.n++;
    p.putts++;
    p.done = true;
    p.given = true;
  };
  // Roughly how many more strokes somebody needs from where the ball lies.
  const need = p => {
    if (p.done) return 0;
    const d = left(p);
    return GT.surfAt(p.W, p.x, p.y) === SURF.GREEN ? (d < 0.12 ? 1 : 1.6 + Math.min(0.7, d * 0.12)) : d < 3 ? 2.6 : 2.8 + d / 19;
  };
  // An opponent who is three shots worse off, or two with the player's ball beside the flag, has the sense to stop.
  M.hopeless = function (T) {
    if (T.Q.done || T.Q.n < 2 || T.P.up) return false;
    const gap = net(T, 'foe') + need(T.Q) - net(T, 'me') - need(T.P);
    return gap >= 3 || (gap >= 1.9 && (T.P.done || (left(T.P) < 0.35 && GT.surfAt(T.W, T.P.x, T.P.y) === SURF.GREEN)));
  };
  // Write the hole down and see whether the match is over.
  M.settle = function (T) {
    const how = M.result(T);
    T.done.push({ id: T.hole.id, par: T.hole.par, how, me: T.P.done && !T.P.up ? T.P.n : null, foe: T.Q.done && !T.Q.up ? T.Q.n : null, mine: M.gets(T, 'me'), theirs: M.gets(T, 'foe') });
    if (how !== 'half') T.honour = how === 'won' ? 'me' : 'foe';
    const s = M.score(T);
    if (!T.over && (Math.abs(s.up) > s.left || !s.left)) T.over = { how: s.up > 0 ? 'won' : s.up < 0 ? 'lost' : 'half', words: M.words(s.up, s.left), at: T.done.length };
    return how;
  };
  // Holes up for the player, and holes still to come.
  M.score = T => ({ up: T.done.reduce((a, r) => a + (r.how === 'won') - (r.how === 'lost'), 0), left: T.holes.length - T.done.length });
  const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const spell = n => NUMBER[n] || String(n);
  // The old way of saying it: three holes ahead with two to play is '3 and 2'. Decided on the last hole it is 'one up'.
  M.words = (up, left) => (!up ? 'halved' : left ? `${Math.abs(up)} and ${left}` : `${spell(Math.abs(up))} up`);
  M.standing = T => {
    const { up } = M.score(T);
    return up ? `${Math.abs(up)} ${up > 0 ? 'up' : 'down'}` : 'All square';
  };
  // What goes on the card for a hole that was given up: the strokes played, and as many more as somebody of this standard usually takes from there.
  M.likely = function (T, skill, reach) {
    const P = T.P,
      cap = P.par + 2 + M.gets(T, 'me');
    if (P.done) return P.n;
    let sum = 0;
    for (let k = 0; k < 12; k++) sum += GT.playOut(P.W, { skill, reach }, Object.assign({}, P.hole, { tee: { x: P.x, y: P.y }, tees: null }), GT.wind || { x: 0, y: 0 }, GT.R, 8).n;
    return clamp(P.n + Math.round(sum / 12), 1, Math.max(cap, 1));
  };

  /* ---------- how the opponent hits it ---------- */
  M.swing = function (T, wind, rnd) {
    const Q = T.Q,
      foe = T.foe,
      from = { x: Q.x, y: Q.y },
      plan = GT.plan(T.W, foe, Q.hole.pin, Q.x, Q.y, wind, Q.hole),
      o = GT.swing(T.W, foe, plan, Q.x, Q.y, rnd || GT.R);
    o.pin = Q.hole.pin;
    if (GT.outOf) o.out = GT.outOf(T.W, Q.hole);
    o.wind = wind;
    return { from, plan, o, q: GT.shoot(T.W, o), club: o.club };
  };

  /* ---------- who remembers what ---------- */
  const duels = () => {
    const B = GT.S.book;
    return (B.duels = B.duels && typeof B.duels === 'object' ? B.duels : {});
  };
  M.record = name => (Object.prototype.hasOwnProperty.call(duels(), name) ? duels()[name] : null);
  // For the save: numbers that are numbers, and no more names than anybody could remember.
  GT.goodDuels = function (o) {
    const out = {},
      num = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    if (!o || typeof o !== 'object') return out;
    const L = Object.entries(o).filter(([name, r]) => name && r && typeof r === 'object' && name !== '__proto__');
    for (const [name, r] of L.sort((a, b) => num(b[1].day) - num(a[1].day)).slice(0, MOST)) out[name.slice(0, 60)] = { w: num(r.w), h: num(r.h), l: num(r.l), day: num(r.day) };
    return out;
  };
  const pies = n => (n === 1 ? 'a pie' : `${spell(n)} pies`);
  // 'Won 2, lost 1. They owe you a pie.'
  M.tale = function (name) {
    const r = M.record(name);
    if (!r || !(r.w + r.h + r.l)) return '';
    const parts = [r.w && `won ${r.w}`, r.l && `lost ${r.l}`, r.h && `halved ${r.h}`].filter(Boolean).join(', '),
      d = r.w - r.l;
    return `You have ${parts}. ${d > 0 ? `They owe you ${pies(d)}.` : d < 0 ? `You owe them ${pies(-d)}.` : 'Nobody owes anybody a pie.'}`;
  };
  // A match is over: it is written down, talked about, and felt a little. The mood changes only once a day for each person.
  M.finish = function (T) {
    const foe = T.foe,
      { how, words } = T.over,
      D = duels(),
      first = !(M.record(foe.name) && M.record(foe.name).day === GT.S.day),
      r = (D[foe.name] = Object.assign({ w: 0, h: 0, l: 0 }, M.record(foe.name), { day: GT.S.day }));
    r[how === 'won' ? 'w' : how === 'lost' ? 'l' : 'h']++;
    if (Object.keys(D).length > MOST) GT.S.book.duels = GT.goodDuels(D);
    const thrashed = how === 'won' && M.score(T).up >= Math.max(3, T.holes.length / 2);
    if (first) {
      const by = how === 'lost' ? 4 : how === 'half' ? 3 : thrashed ? -2 : 1,
        g = GT.golfers.find(q => (foe.member ? q.memberId === foe.member.id : q === foe.golfer));
      if (g) GT.feel(g, how === 'lost' ? 'beatOwner' : how === 'half' ? 'halvedOwner' : 'lostOwner', by);
      if (foe.member) foe.member.mood = clamp(foe.member.mood + by, 0, 100);
    }
    const me = GT.S.me.name || 'You',
      text = how === 'half' ? `${me} and ${foe.name} halved their match.` : how === 'won' ? `${me} beat ${foe.name}, ${words}.` : `${foe.name} beat ${me}, ${words}.`;
    GT.tell(T.conceded ? `${me} conceded a match to ${foe.name}.` : text, how === 'won' ? 'good' : 'info');
    const out = { how, words, foe };
    if (foe.done) foe.done(out);
    GT.emit('match', out);
    return out;
  };
  const think = (key, d, ...lines) => {
    if (GT.THOUGHTS) GT.THOUGHTS[key] = { key, kind: 'happy', d, rest: 0, lines, last: -1 };
  };
  think('beatOwner', 4, 'I beat the owner. I shall be mentioning it.', 'Took a match off the owner. My round is on the house, surely.');
  think('halvedOwner', 3, 'Halved with the owner. We both claimed it.', 'All square with the owner. Very civil.');
  think('lostOwner', 1, 'Lost to the owner. They know where all the bumps are.', 'The owner beat me. Good match, though.');

  /* ---------- who there is to play ---------- */
  const about = [
    [0.15, 'New to this, and delighted by it.'],
    [0.35, 'Good in patches. The patches move about.'],
    [0.55, 'A proper club golfer.'],
    [0.75, 'Very tidy. Gives little away.'],
    [2, 'Extremely good. Bring a sandwich.'],
  ];
  M.about = skill => about.find(a => skill < a[0])[1];
  const person = (key, kind, who, more) => {
    const skill = clamp(Number.isFinite(who.skill) ? who.skill : GT.skillOf(Number.isFinite(who.hcp) ? who.hcp : 18), 0, 1);
    return Object.assign({ tees: 'mid', key, kind, name: String(who.name || 'Somebody'), look: who.look || {}, skill, reach: who.reach || GT.reachOf(skill), hcp: Number.isFinite(who.hcp) ? who.hcp : GT.hcpOf(skill), line: who.line || M.about(skill) }, more);
  };
  const MORAG = { name: 'Morag Peat', skill: 0.42, line: 'Head greenkeeper. Knows where every worm lives.', look: { skin: 1, hair: 4, style: 3, shirt: '#2f7d3a', legs: '#5b4a3a', hat: 4, hatCol: '#7d6a4f', pattern: 2 } };
  let picked = []; // visitors offered last time, who stay on the list for as long as they are here
  // page 0 has the members you know, the closest in handicap and the best. Further pages go through all the others.
  const PAGE = (M.PAGE = 4);
  M.members = function (page) {
    const W = GT.W,
      mine = GT.handicap(),
      near = W.members.slice().sort((a, b) => Math.abs(GT.hcpOf(a.skill) - mine) - Math.abs(GT.hcpOf(b.skill) - mine) || a.id - b.id),
      known = near.filter(m => M.record(m.name)).sort((a, b) => M.record(b.name).day - M.record(a.name).day || a.id - b.id),
      best = near.slice().sort((a, b) => b.skill - a.skill || a.id - b.id),
      L = new Set(known.slice(0, 2));
    for (const m of [near.find(q => !L.has(q)), best.find(q => !L.has(q)), ...near]) if (m && L.size < PAGE) L.add(m);
    if (!page) return [...L].sort((a, b) => near.indexOf(a) - near.indexOf(b));
    const rest = near.filter(m => !L.has(m)).sort((a, b) => (a.name < b.name ? -1 : 1));
    return rest.slice((page - 1) * PAGE, page * PAGE);
  };
  M.pages = () => Math.max(1, Math.ceil(GT.W.members.length / PAGE));
  M.people = function (page) {
    const W = GT.W,
      out = M.members(page).map(m => person('m' + m.id, 'Member', m, { member: m }));
    const here = GT.golfers.filter(g => g.kind === 'visitor' && g.group && g.group.state !== 'home');
    picked = here.filter(g => picked.includes(g.id)).concat(here.filter(g => !picked.includes(g.id))).slice(0, 2).map(g => g.id);
    if (!page) {
      for (const g of here) if (picked.includes(g.id)) out.push(person('g' + g.id, 'Visitor', g, { golfer: g }));
      for (const s of GT.prosIn(W).slice(0, 2)) out.push(person('p' + s.id, 'Golf pro', { name: s.name, look: s.look, skill: GT.proPlays(s), line: GT.PRO_TRAITS[s.trait].line }));
      GT.rivalsToPlay.forEach((f, i) => {
        let L = [];
        try {
          L = f() || [];
        } catch (e) {
          console.error(e);
        }
        L.forEach((r, k) => r && out.push(person(`r${i}.${k}`, r.kind || 'Rival owner', r, { done: r.done, rival: r })));
      });
      if (out.length < 3) out.push(person('morag', 'Greenkeeper', MORAG));
    }
    return out;
  };
  // How many holes a match may have on this course.
  M.lengths = n => [1, 3, 6, 9].filter(k => k <= n).concat(n < 9 && ![1, 3, 6].includes(n) && n ? [n] : []);

  /* ==================== what you see and touch ==================== */
  if (typeof document === 'undefined') return;
  const safe = GT.safe,
    say = L => L[Math.floor(Math.random() * L.length)];
  // Lines for each moment. Small talk only: nothing here says anything about the course or the score that might not be so.
  const LINES = {
    hello: ['I should warn you, I have been practising. Not well, but a lot.', 'Loser buys the pie. I have brought my own fork.', 'After you. I like to see what not to do.', 'I said I would be home in an hour. They know me.', 'Be gentle. My clubs are nervous.'],
    pro: ['I will be kind. The scorecard will not.', 'Pretend I am not here. That is what I do with bunkers.', 'Loser buys the pie. I like mine warm.'],
    rival: ['Lovely place you have. I counted the weeds.', 'I came to look at the greens. Beating you is extra.', 'No hard feelings, whoever loses. It will be you.'],
    won: ['I would apologise, but I enjoyed it too much.', 'That one went in by itself. I was only standing near it.', 'I have about three more of those in me. A year.', 'Please say something nice to your putter from me.', 'Do not clap. All right, a little.'],
    lost: ['Well played. I shall be telling people it was the wind.', 'Enjoy it. I am resting for the next one.', 'I had a plan there. The ball had another.', 'Very good. I will be quiet about it for as long as I can.', 'Yours, and well earned. I hate it.'],
    half: ['Honours even. Nobody has to be polite.', 'A half. We can both sulk a little.', 'Shared. Like a good pudding.'],
    gaveUp: ['Take it. I have seen enough of this hole.', 'Your hole. Mine is a deeper one.', 'I will pick up before somebody writes it down.'],
    wet: ['We will not speak of that one.', 'I never liked that ball.', 'It will be happier down there.'],
    great: ['Did you see that? Please say you saw that.', 'I meant that. Most of it.', 'Somebody should frame that.'],
    foul: ['That was a different sport.', 'Look away, please.', 'I was testing the ground.'],
    yours: ['Oh, that is just rude.', 'Lovely. I hated it.', 'You might have warned me.'],
    win: ['A good match. I will have the steak pie, thank you.', 'You made me work for that. Pie, please.', 'I shall try not to mention it more than twice a day.'],
    lose: ['Too good for me today. I will fetch your pie.', 'Well played. I shall pretend to be pleased.', 'Beaten fairly. I checked twice.'],
    halved: ['All square. We split the pie, then argue over the halves.', 'A fair result, if you ask somebody else.'],
    quit: ['Another time, then. I will keep the pie warm.'],
  };
  const TITLES = /^(lady|lord|sir|dame|dr|mr|mrs|ms|major|colonel|captain)\.?$/i;
  const first = name => (TITLES.test(name.split(' ')[0]) ? name : name.split(' ')[0]);
  const LIE = { ROUGH: 'rough', DEEP: 'long grass', FAIRWAY: 'fairway', GREEN: 'green', TEE: 'tee', SAND: 'bunker', PATH: 'path' };
  const quote = (o, key) => (o.lines && o.lines[key] ? say([].concat(o.lines[key])) : say(LINES[key]));
  const count = n => (n === 1 ? 'a shot' : `${spell(n)} shots`);
  const list = L => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}`);
  const face = (k, size) => `<canvas class="mug" data-mug="${k}" width="${size * 2}" height="${size * 2}" style="width:${size}px;height:${size}px"></canvas>`;
  const holeNo = h => GT.W.holes.indexOf(h) + 1;
  // Who gets shots, and where, in words.
  function terms(T) {
    const { n, to, at } = T.shots;
    if (!n) return 'No shots either way.';
    const every = Math.floor(n / T.holes.length),
      L = T.holes.filter(h => (at[h.id] || 0) > every).map(holeNo),
      where = `on ${L.length === 1 ? 'hole' : 'holes'} ${list(L)}`,
      who = to === 'me' ? 'You get' : `${first(T.foe.name)} gets`;
    if (T.holes.length === 1) return `${who} ${count(n)}.`;
    if (!every) return `${who} ${count(n)}, ${where}.`;
    return `${who} ${count(every)} on every hole${L.length ? `, and one more ${where}` : ''}.`;
  }

  /* ---------- choosing somebody ---------- */
  let page = 0;
  // The part of the Play panel. H has the panel's own helpers for faces and buttons.
  M.panel = function (H) {
    if (page >= M.pages()) page = 0;
    const L = M.people(page);
    return `<section><h3>Play a match</h3><p>Hole by hole against somebody, with shots given by handicap. The loser owes a pie.</p><div class="list">${L.map(o => {
      const r = M.record(o.name);
      return `<button data-act="match" data-v="${safe(o.key)}">${H.mug(o.look)}<span class="grow"><b>${safe(o.name)}</b><small>${o.kind}, handicap ${GT.hcpText(o.hcp)}${r ? `. ${[r.w && `Won ${r.w}`, r.l && `lost ${r.l}`, r.h && `halved ${r.h}`].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase())}` : ''}</small></span>${GT.icon('play')}</button>`;
    }).join('')}</div>${M.pages() > 1 ? `<div class="wrap">${H.btn('matchmore', '', 'Other members', '')}</div>` : ''}</section>`;
  };
  M.more = () => {
    page = (page + 1) % M.pages();
  };
  let many = 3; // holes in the last match
  // One person, up close, and how long the match should be.
  M.ask = function (key) {
    const foe = M.people(page).find(o => o.key === key);
    if (!foe) return GT.note('They have just gone home.', 'info');
    const L = GT.openHoles(GT.W),
      sizes = M.lengths(L.length);
    if (!sizes.length) return GT.note('There is no hole to play yet.', 'bad');
    let n = sizes.filter(k => k <= many).pop() || sizes[0];
    const m = foe.member,
      fav = m && GT.W.holes.find(h => h.id === m.fav),
      hello = quote(foe, foe.kind === 'Golf pro' ? 'pro' : foe.kind === 'Rival owner' ? 'rival' : 'hello');
    const facts = [`Hits a drive about ${GT.far(GT.CLUBS[0].carry * foe.reach, 5)} through the air.`, fav && `Favourite hole: ${safe(fav.name)}.`].filter(Boolean).join(' ');
    const T = () => M.begin(GT.W, L.slice(0, n), GT.handicap(), foe);
    GT.modalMugs = [foe.look];
    GT.modal(
      `<header><h2>${safe(foe.name)}</h2><button data-x aria-label="Close">${GT.icon('close')}</button></header><div class="body mt-ask"><div class="mt-who">${face(0, 72)}<div><p><b>${foe.kind}, handicap ${GT.hcpText(foe.hcp)}</b></p><p>${safe(foe.line)}</p></div></div><blockquote>${safe(hello)}</blockquote><p>${facts}</p>${M.tale(foe.name) ? `<p><b>${M.tale(foe.name)}</b></p>` : ''}
      <div class="split"><b>Holes</b><span class="seg">${sizes.map(k => `<button data-n="${k}">${k}</button>`).join('')}</span></div><p class="mt-terms"></p></div><div class="foot"><button data-x>Never mind</button><button class="main" data-yes>Tee off</button></div>`,
      box => {
        const draw = () => {
          for (const b of box.querySelectorAll('[data-n]')) b.setAttribute('aria-pressed', String(+b.dataset.n === n));
          box.querySelector('.mt-terms').textContent = `Your handicap is ${GT.hcpText()}. ${terms(T())}`;
        };
        draw();
        box.addEventListener('click', e => {
          const b = e.target.closest('[data-n]');
          if (!b) return;
          n = many = +b.dataset.n;
          draw();
          if (GT.sound && GT.sound.ui) GT.sound.ui('tap');
        });
        box.querySelector('[data-yes]').onclick = () => {
          const match = T();
          GT.shut();
          M.start(match);
        };
      },
    );
    GT.modalMugs = [];
  };

  /* ---------- the round ---------- */
  M.start = function (T) {
    GT.panels.close();
    GT.tools.close();
    return GT.play.start({ holes: T.holes, rules: rules(T) });
  };
  const watching = () => !(GT.settings && (GT.settings.foe === false || GT.settings.motion === false));

  function rules(T) {
    const foe = T.foe,
      name = first(foe.name),
      ball = { x: 0, y: 0, h: 0, trail: [], tint: '#ffd23f' };
    let G = null, // the round, and the tools of play.js
      X = null,
      shot = null, // the opponent's shot that is being shown
      bye = false, // playing on after the match is decided
      counted = false,
      away = []; // the opponent, if they are out on the course already: they leave their place there for as long as the match lasts
    const man = { id: 'foe', kind: 'foe', name: foe.name, skill: foe.skill, reach: foe.reach, look: foe.look, x: 0, y: 0, face: 0, pose: 'stand', t: 0, say: null, ball: null, strokes: 0, card: [], mood: 70 };
    const wind = () => GT.wind || { x: 0, y: 0 };
    const pin = () => T.hole.pin;

    // Stand beside a ball, ready to hit it towards dir. Between turns the opponent keeps well out of the line.
    function stand(dir, pose, far) {
      const Q = T.Q;
      man.x = Q.x + Math.sin(dir) * far;
      man.y = Q.y - Math.cos(dir) * far;
      man.face = dir;
      man.pose = pose;
      man.t = 0;
    }
    function aside() {
      const { P, Q } = T,
        dir = Math.atan2(pin().y - Q.y, pin().x - Q.x);
      stand(dir, 'look', 1);
      // not on top of the player, nor of the way to the flag
      for (let k = 0; k < 8; k++) {
        const u = GT.clamp(((man.x - P.x) * (pin().x - P.x) + (man.y - P.y) * (pin().y - P.y)) / (left(P) ** 2 || 1), 0, 1),
          near = GT.dist(man.x, man.y, P.x + (pin().x - P.x) * u, P.y + (pin().y - P.y) * u);
        if (near > 0.9) break;
        man.x += Math.sin(dir) * 0.4;
        man.y -= Math.cos(dir) * 0.4;
      }
      man.face = Math.atan2(P.y - man.y, P.x - man.x);
    }
    const lay = () => Object.assign(ball, { x: T.Q.x, y: T.Q.y, h: GT.heightAt(T.W, T.Q.x, T.Q.y), trail: [] });
    const showBall = on => {
      GT.extraBalls = GT.extraBalls.filter(b => b !== ball);
      if (on) GT.extraBalls.push(ball);
    };
    // The strip with the opponent's face, how they are doing on this hole, and the match.
    function strip() {
      const Q = T.Q,
        mine = M.gets(T, 'me'),
        theirs = M.gets(T, 'foe'),
        s = M.score(T);
      const where = !Q.n ? 'Yet to tee off' : Q.up ? 'Picked up' : Q.done ? `In for ${Q.n}` : `${GT.plural(Q.n, 'shot')}, ${LIE[GT.SURFACES[GT.surfAt(T.W, Q.x, Q.y)].key] || 'off the grass'}`;
      const gets = mine ? `You get ${count(mine)} here` : theirs ? `${name} gets ${count(theirs)} here` : '';
      X.strip(`${face(0, 36)}<span><b>${safe(name)}</b><small>${where}</small></span><strong class="${s.up > 0 ? 'up' : s.up < 0 ? 'down' : ''}">${T.over ? 'Match over' : M.standing(T)}<small>${T.over ? T.over.words : s.left ? `${s.left} to play` : ''}</small></strong>${gets ? `<em class="${mine ? 'mine' : ''}">${safe(gets)}</em>` : ''}`);
    }

    /* ---------- the opponent's turn ---------- */
    function turn() {
      const Q = T.Q;
      G.hurry = false;
      G.then = null;
      shot = Object.assign(M.swing(T, wind()), { stage: 'aim', t: 0, f: 0 });
      stand(shot.o.dir, 'aim', shot.club === GT.PUTTER ? 0.3 : 0.42);
      lay();
      showBall(true);
      X.phase('foe');
      strip();
      if (!watching()) return land();
      X.show(shot.club === GT.PUTTER ? [Q, pin()] : [Q, shot.plan.aim, shot.q.end], shot.club === GT.PUTTER ? 2.3 : 1.3, 420);
      if (!Q.n) X.say(`${name} to play`, '');
    }
    // Every frame while the opponent plays: a moment over the ball, the swing, and the flight, which never takes more than a couple of seconds.
    function frame(dt) {
      if (!shot) return;
      if (G.hurry) return land();
      const putt = shot.club === GT.PUTTER;
      shot.t += dt;
      man.t += dt;
      if (shot.stage === 'aim' && shot.t > (putt ? 0.5 : 0.6)) {
        shot.stage = 'swing';
        shot.t = man.t = 0;
        man.pose = putt ? 'putt' : 'swing';
      } else if (shot.stage === 'swing' && shot.t > 0.4) {
        shot.stage = 'fly';
        GT.emit('shot', { g: man, x: shot.from.x, y: shot.from.y, club: shot.club, q: shot.q });
        shot.pace = Math.max(30, shot.q.pts.length / 3 / (putt ? 1.5 : 2.1));
        shot.touch = putt ? -1 : GT.swinging.landing(T.W, shot.q, shot.from);
      } else if (shot.stage === 'fly') {
        const p = shot.q.pts,
          n = p.length / 3,
          was = shot.f,
          f = (shot.f = Math.min(n - 1, shot.f + dt * shot.pace)),
          a = Math.floor(f) * 3,
          b = Math.min(n - 1, Math.floor(f) + 1) * 3,
          u = f - Math.floor(f);
        ball.x = GT.lerp(p[a], p[b], u);
        ball.y = GT.lerp(p[a + 1], p[b + 1], u);
        ball.h = GT.lerp(p[a + 2], p[b + 2], u);
        ball.trail.push({ x: ball.x, y: ball.y, h: ball.h });
        if (ball.trail.length > 14) ball.trail.shift();
        if (was < shot.touch && f >= shot.touch && shot.q.res !== 'water') GT.emit('thud', { x: ball.x, y: ball.y, surf: GT.surfAt(T.W, ball.x, ball.y), g: man });
        if (man.pose === 'swing' && man.t > 0.9) man.pose = 'look';
        if (f >= n - 1) land();
      }
    }
    // The ball is still: count it, say what happened, and see who plays next.
    function land() {
      const { q, club, from, o } = shot,
        Q = T.Q,
        putt = club === GT.PUTTER,
        was = GT.dist(from.x, from.y, pin().x, pin().y),
        res = GT.swinging.take(Q, q, club),
        far = GT.dist(q.end.x, q.end.y, pin().x, pin().y),
        surf = GT.SURFACES[GT.surfAt(T.W, q.end.x, q.end.y)].key,
        went = GT.dist(q.end.x, q.end.y, from.x, from.y);
      shot = null;
      man.strokes = Q.n;
      if (q.res === 'water') GT.emit('splash', { x: q.end.x, y: q.end.y, g: man });
      if (M.given(Q)) M.give(Q);
      let big = name,
        small;
      if (res === 'holed') {
        GT.emit('holed', { g: man, hole: T.hole, n: Q.n });
        if (Q.n === 1) ace();
        big = Q.n === 1 ? 'Hole in one' : `${name} holes it`;
        small = `${GT.swinging.scoreName(Q.n, Q.par)}.${was > 0.6 && Math.random() < 0.5 ? ` “${quote(foe, 'great')}”` : ''}`;
        man.pose = Q.n <= Q.par ? 'cheer' : 'stand';
        man.t = 0;
      } else if (q.res !== 'ok') {
        big = q.res === 'water' ? `${name} is wet` : `${name} is out of bounds`;
        small = Math.random() < 0.6 ? `“${quote(foe, 'wet')}”` : 'One shot added.';
      } else if (res === 'up') small = 'They have picked up.';
      else if (Q.given) small = `Close enough. You give them the putt for ${Q.n}.`;
      else if (putt) small = `${X.short(far)} left.`;
      else if (o.duff && Math.random() < 0.6) small = `${X.length(went)}. “${quote(foe, 'foul')}”`;
      else small = `${X.length(went)}, ${X.place(surf)}${surf === 'GREEN' ? `, ${X.short(far)} from the flag` : ''}.`;
      Object.assign(ball, { x: Q.x, y: Q.y, h: GT.heightAt(T.W, Q.x, Q.y), trail: [] });
      showBall(!Q.done && q.res === 'ok');
      X.say(big, small);
      strip();
      G.hurry = false;
      G.wait = small.includes('“') ? 1900 : Q.done || q.res !== 'ok' ? 1500 : 1150;
      G.then = onward;
    }
    function ace() {
      const h = T.hole;
      GT.S.book.aces.push({ day: GT.S.day, name: foe.name, hole: h.name, id: h.id });
      h.play.aces++;
      GT.emit('ace', { g: man, hole: h });
      GT.tell(`${foe.name} had a hole in one on ${h.name}, in a match against ${GT.S.me.name}.`, 'good', { x: h.pin.x, y: h.pin.y });
    }
    // Whoever is next plays. This runs after every shot of either player.
    function onward() {
      if (!T.gaveUp && M.next(T) !== 'end' && M.hopeless(T)) {
        T.gaveUp = 'foe';
        X.say('Conceded', `“${quote(foe, 'gaveUp')}”`);
        G.wait = 1900;
        G.then = () => X.over();
        return;
      }
      const who = M.next(T);
      if (who === 'end') return X.over();
      if (who === 'foe') return turn();
      aside();
      lay();
      showBall(T.Q.n > 0 && !T.Q.done);
      strip();
      X.lineUp(!T.P.n);
    }

    /* ---------- the cards ---------- */
    const talk = text => `<div class="mt-talk">${face(0, 48)}<blockquote>${safe(text)}</blockquote></div>`;
    const cell = (n, gets, took) => (n === null ? (took ? '<small>won</small>' : '–') : `${n}${gets ? `<sup>${'•'.repeat(gets)}</sup>` : ''}`);
    // The holes so far, with a dot for every shot given and a mark for who won.
    function table() {
      const rows = [];
      for (let i = 0; i < T.done.length; i += 9) {
        const L = T.done.slice(i, i + 9),
          no = r => holeNo(T.holes.find(h => h.id === r.id));
        rows.push(`<table><tr><th>Hole</th>${L.map(r => `<th>${no(r)}</th>`).join('')}</tr><tr class="me"><td>You</td>${L.map(r => `<td class="${r.how === 'won' ? 'took' : ''}">${cell(r.me, r.mine, r.how === 'won')}</td>`).join('')}</tr><tr><td>${safe(name)}</td>${L.map(r => `<td class="${r.how === 'lost' ? 'took' : ''}">${cell(r.foe, r.theirs, r.how === 'lost')}</td>`).join('')}</tr></table>`);
      }
      return `<div class="pl-sheet mt-sheet">${rows.join('')}</div>${T.shots.n ? '<p class="dim">A dot is a shot received.</p>' : ''}`;
    }
    const taken = (who, p, gets) => `<div><b>${p.took === undefined ? p.n : p.took}</b><small>${safe(who)}${p.up ? ', picked up' : !p.done ? ', so far' : gets ? `, net ${p.n - gets}` : ''}</small></div>`;
    function holeCard() {
      const r = T.done[T.done.length - 1],
        s = M.score(T),
        nextUp = T.holes[T.done.length],
        mine = nextUp && M.gets(T, 'me', nextUp),
        theirs = nextUp && M.gets(T, 'foe', nextUp);
      if (T.over && !bye) return finalCard();
      const head = r.how === 'won' ? 'You win the hole' : r.how === 'lost' ? `${safe(name)} wins the hole` : 'A half',
        why = T.gaveUp === 'foe' ? `${safe(name)} gave you the hole.` : T.gaveUp === 'me' ? 'You gave up the hole.' : T.P.done && !T.Q.done ? `${safe(name)} could no longer catch you.` : T.Q.done && !T.P.done ? 'You could no longer catch them.' : '';
      strip();
      X.card(`<header class="${r.how === 'won' ? 'good' : ''}"><h2>${head}</h2></header><div class="pl-body">${talk(quote(foe, r.how === 'won' ? 'lost' : r.how === 'lost' ? 'won' : 'half'))}
        <div class="pl-nums">${taken('You', T.P, r.mine)}${taken(name, T.Q, r.theirs)}<div><b>${bye ? r.par : M.standing(T).replace('All square', 'Level')}</b><small>${bye ? 'par' : `${s.left} to play`}</small></div></div>
        ${why ? `<p>${why}</p>` : ''}${G.record ? '<p class="pl-rec">A new record for this hole.</p>' : ''}${nextUp ? `<p><b>Next: ${safe(nextUp.name)}, par ${nextUp.par}.</b> ${mine ? `You get ${count(mine)} there.` : theirs ? `${safe(name)} gets ${count(theirs)} there.` : 'No shots given there.'}</p>` : ''}</div>
        <footer>${nextUp ? '<button data-go="next" class="main">Next hole</button>' : '<button data-go="sheet" class="main">See the card</button>'}</footer>`);
      G.record = false;
    }
    function finalCard() {
      const { how, words } = T.over,
        s = M.score(T),
        head = T.conceded ? `${safe(name)} wins` : how === 'half' ? 'The match is halved' : how === 'won' ? `You win, ${words}` : `${safe(name)} wins, ${words}`;
      if (!counted) {
        counted = true;
        M.finish(T);
      }
      if (how === 'won' && GT.sound && GT.sound.ui) GT.sound.ui('star');
      X.phase('sheet');
      X.card(`<header class="${how === 'won' ? 'good' : ''}"><h2>${head}</h2></header><div class="pl-body">${talk(quote(foe, T.conceded ? 'quit' : how === 'won' ? 'lose' : how === 'lost' ? 'win' : 'halved'))}
        ${T.done.length ? table() : ''}<p>${M.tale(foe.name)}</p>${X.handicap()}</div>
        <footer>${s.left && !T.conceded ? '<button data-go="playon">Play on</button>' : '<button data-go="rematch">Again</button>'}<button data-go="end" class="main">Back to the club</button></footer>`);
    }

    return {
      faces: [foe.look],
      join(g, x) {
        G = g;
        X = x;
        away = GT.golfers.filter(p => !p.hidden && (p === foe.golfer || (foe.member && p.memberId === foe.member.id)));
        for (const p of away) p.hidden = true;
        GT.extras.push(man);
      },
      hole(P) {
        M.hole(T, P.hole, P);
        const mine = M.gets(T, 'me'),
          theirs = M.gets(T, 'foe'),
          dir = Math.atan2(pin().y - T.Q.y, pin().x - T.Q.x);
        showBall(false);
        stand(dir, 'stand', 1.1);
        man.face = Math.atan2(P.y - man.y, P.x - man.x) + 0.6;
        shot = null;
        strip();
        return [`Hole ${holeNo(P.hole)}`, bye ? 'The match is over. This one is for fun.' : mine ? `You get ${count(mine)} here.` : theirs ? `${name} gets ${count(theirs)} here.` : 'No shots given here.'];
      },
      onward,
      shot(res, q) {
        const P = T.P;
        if (res === 'holed' || !M.given(P)) return false;
        M.give(P);
        X.tally();
        X.holed(['Given', `${name} knocks it back to you. That is ${P.n}.`]);
        return true;
      },
      frame,
      settle(P) {
        shot = null;
        showBall(false);
        M.settle(T);
        if (!P.done) {
          const kit = GT.meKit();
          G.loose = true;
          P.took = P.n; // what was really played, for the card of the hole; the handicap needs a whole hole
          P.n = M.likely(T, kit.skill, G.set.reach);
        }
      },
      tally: P => [P.done || G.phase === 'card' ? GT.plural(P.took === undefined ? P.n : P.took, 'stroke') : `Shot ${P.n + 1}`, ''],
      over: holeCard,
      menu: () => `<div class="pl-level"><b>${safe(name)}’s shots</b><span class="seg"><button data-go="foe" data-v="1" aria-pressed="${!(GT.settings && GT.settings.foe === false)}">Watch</button><button data-go="foe" data-v="" aria-pressed="${!!(GT.settings && GT.settings.foe === false)}">Skip</button></span></div>
        <button data-go="givehole">Give up this hole</button><button data-go="leavematch">${bye || !(T.done.length || T.P.n) ? 'Back to the club' : 'Give up the match'}</button>`,
      go(what, v) {
        if (what === 'foe') {
          GT.settings = GT.settings || {};
          GT.settings.foe = !!v;
          if (GT.saveSettings) GT.saveSettings();
          X.menu();
        } else if (what === 'givehole') {
          X.hideCard();
          T.gaveUp = 'me';
          X.over();
        } else if (what === 'leavematch') {
          if (bye || !(T.done.length || T.P.n)) return X.finish(true), true;
          X.card(`<header><h2>Give up the match?</h2></header><div class="pl-body"><p class="pl-line">It will count as a win for ${safe(foe.name)}, and as a pie.</p></div><footer><button data-go="back">Keep playing</button><button data-go="quitmatch" class="main">Give it up</button></footer>`, true);
        } else if (what === 'quitmatch') {
          X.hideCard();
          G.then = null;
          shot = null;
          T.conceded = true;
          T.over = { how: 'lost', words: 'conceded', at: T.done.length };
          G.loose = true;
          finalCard();
        } else if (what === 'playon') {
          // the card so far has been counted; what follows is a card of its own
          bye = G.loose = true;
          G.card.length = 0;
          G.counted = false;
          X.nextHole();
        } else if (what === 'rematch') {
          const foes = M.begin(T.W, T.holes, GT.handicap(), foe);
          Object.assign(T, foes, { conceded: false });
          bye = counted = G.loose = G.counted = G.auto = false;
          G.card.length = 0;
          G.at = -1;
          X.nextHole();
        } else return false;
        return true;
      },
      leave() {
        shot = null;
        GT.extras = GT.extras.filter(p => p !== man);
        showBall(false);
        for (const g of away) g.hidden = false;
      },
    };
  }
})();
