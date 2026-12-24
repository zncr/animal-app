/* Famous visitors. Now and then somebody everybody has heard of sends word that they are coming, and what they care about. Whoever is
 * looked after pays well, gets the club talked about, and may ask to buy a spot beside a fairway and build a house on it. The money for the
 * land comes at once and the ground rent every day, and the owner plays now and then. But every house spoils the view a little.
 *
 * W.famous = { of: {key: {visits, best: 0 to 2, last: day, out: day they next play from their house}}, next: day the next word may come,
 *              due: {key, day, at} or null, ask: {key, by: last day, sum} or null, log: [[day, key, how it went 0 to 2]] }
 * A house is an ordinary building of the type 'villa', with who: key and paid: what they gave for the land. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { SURF } = GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  // Dice of its own, so that the rest of the game goes on as it would have.
  let rolls = 0;
  const dice = Object.assign(() => GT.rng(GT.hash(`${GT.S.id}.star.${GT.S.day}.${GT.S.tod.toFixed(3)}.${rolls++}`))(), { range: (a, b) => a + (b - a) * dice(), int: (a, b) => Math.floor(dice.range(a, b + 1)), pick: L => L[Math.floor(dice() * L.length)] });

  GT.BUILDS.villa = { name: 'House', w: 3, d: 2, cost: [0, 0, 0], keep: [0, 0, 0], star: [1, 9, 9], look: -0.8, most: 8, line: 'Somebody famous lives here.' };
  GT.CATS.rent = 'Houses by the course';
  const HOLES = 6, // before anybody famous has heard of the place
    NOTICE = 3, // days between the word and the visit
    NEAR = 8, // squares from the middle of a hole within which they want to live
    GAP = 3.4; // and how far from it they have to stay

  /* ---------- what they care about ---------- */
  const open = W => GT.openHoles(W),
    n = W => Math.max(1, open(W).length),
    type = (W, t) => W.builds.filter(b => b.type === t),
    squares = (W, s) => W.s.reduce((a, v) => a + (v === s), 0),
    usualWait = W => {
      const L = (W.daily || []).filter(q => q.holes).slice(-2);
      return L.length ? L.reduce((a, q) => a + q.wait / q.holes, 0) / L.length : 0;
    };
  // want: in a few words. now: {ok, says: how it stands}. how: what to do about it, for next.js.
  const WISHES = {
    lunch: { want: 'A proper lunch', now: W => { const ok = GT.clubLvl(W) >= 1 || type(W, 'cafe').length > 0; return { ok, says: ok ? 'You serve one.' : 'The shed only does crisps. A real clubhouse or a halfway house would do it.' }; }, how: W => (W.stars >= 3 && GT.clubLvl(W) < 1 && GT.can(GT.buildCost('cafe')) && !GT.can(GT.buildCost('club', 1)) ? ['place', 'cafe'] : ['better', 'club']) },
    grass: { want: 'Grass at 75% or better', now: W => { const g = Math.round(GT.courseCondition(W) * 100); return { ok: g >= 75, says: `Yours is at ${g}%.` }; }, how: () => ['grass'] },
    flowers: { want: 'Thirty squares of flowers', now: W => { const v = squares(W, SURF.FLOWERS); return { ok: v >= 30, says: `You have ${v}.` }; }, how: () => ['paint', SURF.FLOWERS] },
    view: { want: 'Views of 5.5 or better', now: W => { const v = GT.courseMarks(W).beauty; return { ok: v >= 5.45, says: `Yours come to ${v.toFixed(1)} out of 10.` }; }, how: () => ['plants'] },
    fun: { want: 'A hole with 7 marks', now: W => { const v = open(W).reduce((a, h) => Math.max(a, h.rate ? h.rate.fun : 0), 0); return { ok: v >= 6.95, says: `Your best has ${v.toFixed(1)}.` }; }, how: () => ['plants'] },
    bench: { want: 'A bench for every three holes', now: W => { const v = type(W, 'bench').length, k = Math.ceil(n(W) / 3); return { ok: v >= k, says: `You have ${v} of ${k}.` }; }, how: () => ['place', 'bench'] },
    photo: { want: 'Something grand to be photographed with', now: W => { const ok = W.builds.some(b => GT.BUILDS[b.type].mark || b.type === 'fount' || b.type === 'statue'); return { ok, says: ok ? 'You have just the thing.' : 'A fountain, a statue or a landmark would do.' }; }, how: () => ['place', 'fount'] },
    price: { want: 'A fair price or less', now: W => { const f = GT.feeFair(W); return { ok: W.fee <= f * 1.02 + 0.5, says: `You charge ${m(W.fee)} a hole, and people think ${m(Math.round(f))} is fair.` }; }, how: () => ['tab', 'prices'] },
    wait: { want: 'Under four minutes of waiting a hole', now: W => { const v = usualWait(W); return { ok: v < 4, says: `It has been about ${v.toFixed(1)} lately.` }; }, after: (W, g) => g.waited < 4 * Math.max(1, g.card.length) + 2, how: () => ['tab', 'tees'] },
  };

  /* ---------- who they are ---------- */
  const WHO = {
    cruet: { name: 'Dame Vera Cruet', of: 'Television cook. Has shouted at four prime ministers', wish: 'lunch', skill: 0.3, rich: 1, look: { skin: 0, hair: 5, style: 3, shirt: '#ffffff', legs: '#24356b', hat: 0, hatCol: '#ffffff', pattern: 0 }, hello: 'I can smell pastry. Take me to it.', glad: 'The lunch was superb. I sent it back once, out of habit.', sad: 'They gave me crisps. In a bag. I was not asked what flavour.' },
    twill: { name: 'Ottoline Twill', of: 'Designs hats that cost more than a car', wish: 'grass', skill: 0.36, rich: 1.2, look: { skin: 2, hair: 0, style: 4, shirt: '#7a2f8f', legs: '#1c2b33', hat: 3, hatCol: '#ff8fab', pattern: 2 }, hello: 'Green is the colour this year. Let us see yours.', glad: 'That grass is pure velvet. I have asked for the pattern.', sad: 'Brown patches, darling. In this decade.' },
    mossop: { name: 'Professor Fern Mossop', of: 'Whispers at beetles on television', wish: 'flowers', skill: 0.22, rich: 0.8, look: { skin: 1, hair: 4, style: 3, shirt: '#5b8c5a', legs: '#7d6a4f', hat: 4, hatCol: '#b98a4b', pattern: 0 }, hello: 'Hush. There is a bee on the first tee.', glad: 'Eleven kinds of bee in one bunker. I cried a bit.', sad: 'I found one daisy. It looked lonely.' },
    nimbus: { name: 'Skip Nimbus', of: 'Astronaut. Hit a golf ball on the moon, and it is still going', wish: 'view', skill: 0.55, rich: 1, look: { skin: 3, hair: 1, style: 0, shirt: '#ff9d2e', legs: '#f4f1e8', hat: 1, hatCol: '#1f5fa8', pattern: 0 }, hello: 'I have seen the whole Earth. Impress me.', glad: 'Best view I have had with my feet on the ground.', sad: 'I have seen craters with more to look at.' },
    blazer: { name: 'Rex Blazer', of: 'Film star. Does his own stunts, and most of his own hair', wish: 'fun', skill: 0.48, rich: 1.4, look: { skin: 1, hair: 3, style: 1, shirt: '#1c2b33', legs: '#c4334a', hat: 0, hatCol: '#1c2b33', pattern: 0 }, hello: 'Which hole is the dangerous one? I shall do it twice.', glad: 'What a hole! I want it in my next film. I want to drive a car off it.', sad: 'Nice, flat and safe. My agent loved it.' },
    quill: { name: 'Iris Quill', of: 'Writes murder stories. Looks at everybody a little too long', wish: 'bench', skill: 0.27, rich: 0.9, look: { skin: 4, hair: 5, style: 5, shirt: '#24356b', legs: '#6b705c', hat: 2, hatCol: '#f4f1e8', pattern: 1 }, hello: 'I shall just sit somewhere and watch people. For work.', glad: 'I sat on every bench and wrote a chapter. The gardener did it.', sad: 'Nowhere to sit. I had to plot standing up.' },
    fandango: { name: 'The Great Fandango', of: 'Magician. Once made a bus vanish, and has not found it', wish: 'photo', skill: 0.33, rich: 1.1, look: { skin: 2, hair: 2, style: 2, shirt: '#7a2f8f', legs: '#1c2b33', hat: 3, hatCol: '#1c2b33', pattern: 3 }, hello: 'Is this your ball? And this? And this?', glad: 'Four hundred photographs! In most of them I am visible.', sad: 'Nothing to stand in front of. I had to pose with a bin.' },
    groat: { name: 'Sir Desmond Groat', of: 'The richest man in the county. Still has the first penny', wish: 'price', skill: 0.4, rich: 1.6, look: { skin: 0, hair: 5, style: 1, shirt: '#c9a227', legs: '#7a6a3a', hat: 4, hatCol: '#6b705c', pattern: 1 }, hello: 'How much? And is there a discount for owning a bank?', glad: 'An honest price. I nearly left a tip.', sad: 'At that price I expected to keep the course.' },
    clef: { name: 'Barnaby Clef', of: 'Conducts orchestras, and traffic when it is slow', wish: 'wait', skill: 0.42, rich: 1.1, look: { skin: 5, hair: 0, style: 2, shirt: '#f4f1e8', legs: '#1c2b33', hat: 0, hatCol: '#1c2b33', pattern: 0 }, hello: 'From the top, everyone. And in time, please.', glad: 'Perfect tempo. Eighteen of us, and nobody came in late.', sad: 'We waited on every tee. I have conducted glaciers with more pace.' },
  };
  const KEYS = Object.keys(WHO);
  GT.FAMOUS = WHO;

  const fresh = () => ({ of: {}, next: 0, due: null, ask: null, log: [] });
  const NONE = Object.freeze(fresh());
  const look = (GT.famous = W => (W && W.famous) || NONE);
  const box = W => W.famous || (W.famous = fresh());
  GT.famousOpen = W => GT.isOpen('famous') && W.stars >= 2 && open(W).length >= HOLES;
  const villas = (GT.villas = W => W.builds.filter(b => b.type === 'villa'));
  const homeOf = (W, key) => villas(W).find(b => b.who === key) || null;
  const round = (v, to) => Math.round(v / to) * to;
  const pay = v => (GT.free() ? 0 : round(v * GT.DIFFS[GT.S.diff].pay, 10));
  // What they leave after a visit that went as they hoped, and what a house by the course is worth to them.
  GT.famousPay = (W, key) => pay(200 * n(W) * WHO[key].rich);
  GT.famousPrice = (W, key) => pay(950 * n(W) * WHO[key].rich * (0.85 + W.stars * 0.08));
  GT.villaRent = W => (GT.free() ? 0 : 60 + n(W) * 8);

  /* ---------- the word, and the visit ---------- */
  function invite(W, key, day) {
    const B = box(W),
      w = WHO[key];
    B.due = { key, day, at: dice.range(9, 11.5) };
    const st = WISHES[w.wish].now(W);
    GT.tell(`${w.name} is coming on ${GT.DAYS[GT.weekday(day)]}. ${w.of}. What they want: ${WISHES[w.wish].want.toLowerCase()}. ${st.says}`, 'ask', null, 'club:famous');
    GT.emit('famous', { W, key, what: 'word' });
  }
  GT.inviteFamous = invite;
  const shut = (W, day) => !open(W).length || (GT.closedOn && GT.closedOn(W, day));
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo) return;
    if (W.famous) {
      for (const b of villas(W)) if (GT.villaRent(W)) {
        GT.earn(GT.villaRent(W), 'rent');
        b.cash = (b.cash || 0) + GT.villaRent(W);
      }
      const B = W.famous;
      if (B.ask && B.ask.by < S.day) {
        GT.tell(`${WHO[B.ask.key].name} has bought a boat instead of a house.`, 'info');
        B.ask = null;
      }
      if (B.due && B.due.day < S.day) B.due = null;
      while (B.due && shut(W, B.due.day) && B.due.day < S.day + 9) B.due.day++; // a tournament or a wedding has the course
      if (B.due && B.due.day === S.day && !B.due.here && GT.bookTee) B.due.t = GT.bookTee(W, S.day, { n: 2, name: WHO[B.due.key].name }, dice.int(18, 30)) ? 1 : 0; // nobody keeps them waiting at the gate
    }
    if (!GT.famousOpen(W)) return;
    const B = box(W);
    if (B.due || B.ask || S.day < B.next) return;
    // Those who have not been, then those who were let down, then anybody who does not live here already.
    const L = KEYS.filter(k => !homeOf(W, k)).map(k => ({ k, v: (B.of[k] ? 2 + B.of[k].visits + B.of[k].best : 0) + dice() * 1.5 + (WISHES[WHO[k].wish].now(W).ok ? 0.3 : 0) })).sort((a, b) => a.v - b.v);
    if (!L.length) return;
    let day = S.day + (GT.quickFame && GT.quickFame() ? 2 : NOTICE);
    while (shut(W, day) && day < S.day + 12) day++;
    invite(W, L[0].k, day);
  });
  // golfers.js asks whether somebody well known is at the gate: {players, from}, or null.
  GT.famousDue = function (W) {
    const B = W.famous,
      S = GT.S;
    if (!B || shut(W, S.day)) return null;
    const q = B.due && B.due.day === S.day && S.tod >= B.due.at + (B.due.t ? 2.5 : 0) && !B.due.here ? B.due : null,
      wet = GT.skyNow && GT.skyNow() < 0.4;
    if (q) {
      if (wet || S.tod > 16) {
        if (S.tod < 13) return null; // it may clear up
        q.day++;
        GT.tell(`${WHO[q.key].name} looked at the sky and will come tomorrow instead.`, 'info');
        return null;
      }
      q.here = true;
      return group(W, q.key, null);
    }
    if (wet) return null;
    for (const b of villas(W)) {
      const p = B.of[b.who];
      if (!p || S.day < p.out || S.tod < 8.5 || S.tod > 14 || (B.due && B.due.key === b.who)) continue;
      p.out = S.day + dice.int(3, 5);
      return group(W, b.who, GT.door(b));
    }
    return null;
  };
  // The same for a line of the tee sheet that was kept for them.
  GT.famousRow = function (W, row) {
    const q = W.famous && W.famous.due;
    if (!q || !q.t || q.here || q.day !== GT.S.day || row.w !== WHO[q.key].name) return null;
    q.here = true;
    return group(W, q.key, null).players;
  };
  function group(W, key, from) {
    const w = WHO[key];
    const L = [{ name: w.name, skill: w.skill, reach: 0.98, look: Object.assign({}, w.look), star: key, mood: 60 }];
    L.push(GT.newPerson());
    return { players: L, from };
  }
  const say = (g, line, good) => {
    if (GT.feel(g, good ? 'pal' : 'palSad', undefined, { line, moan: line })) GT.say(g, good ? 'heart' : 'cross', 4);
  };
  GT.on('arrive', ({ g }) => {
    if (!g.star || !WHO[g.star]) return;
    const w = WHO[g.star],
      W = GT.W;
    if (homeOf(W, g.star)) return say(g, 'Out of my own front door and on to the first tee. This is living.', true);
    say(g, w.hello, true);
    GT.tell(`${w.name} has arrived. Tap to see them.`, 'good', g);
    GT.emit('famous', { W, key: g.star, what: 'here' });
  });
  // Everybody near them is pleased to have been there.
  let beat = 0;
  GT.systems.push({
    name: 'famous',
    reset() {
      beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 1.5) return;
      beat = 0;
      if (!W.famous) return;
      for (const g of GT.golfers || []) {
        if (!g.star) continue;
        for (const q of GT.golfers) if (q !== g && !q.star && !q.sawStar && q.thoughts && GT.dist(q.x, q.y, g.x, g.y) < 6) {
          q.sawStar = true;
          GT.feel(q, 'sawStar', undefined, { who: WHO[g.star].name });
        }
      }
    },
  });
  // How it went: 2 delighted, 1 all right, 0 let down.
  function judge(W, g) {
    const Q = WISHES[WHO[g.star].wish],
      ok = Q.after ? Q.after(W, g) : Q.now(W).ok;
    return ok && g.mood >= 52 ? 2 : ok || g.mood >= 62 ? 1 : 0;
  }
  GT.on('leave', ({ g }) => {
    const W = GT.W,
      key = g.star,
      B = W && W.famous;
    if (!key || !WHO[key] || !B || !B.due || B.due.key !== key) return;
    const w = WHO[key],
      S = GT.S;
    if (!(g.card || []).length) {
      B.due.day = S.day + 2;
      B.due.here = false;
      GT.tell(`${w.name} did not get to play, and will try again in two days.`, 'bad');
      return;
    }
    const how = judge(W, g),
      p = B.of[key] || (B.of[key] = { visits: 0, best: 0, last: 0, out: 0 }),
      sum = Math.round(GT.famousPay(W, key) * [0, 0.35, 1][how]);
    p.visits++;
    p.last = S.day;
    p.best = Math.max(p.best, how);
    B.due = null;
    B.next = S.day + (GT.quickFame && GT.quickFame() ? 1 : how ? dice.int(2, 4) : dice.int(4, 6));
    B.log.unshift([S.day, key, how]);
    B.log.length = Math.min(12, B.log.length);
    W.rep = clamp(W.rep + [-0.8, 0.5, 1.6][how], 0, 100);
    if (how) W.hype = Math.min(0.5, (W.hype || 0) + [0, 0.06, 0.18][how]);
    if (sum) GT.earn(sum, 'perks');
    const paid = sum ? ` They left ${m(sum)}, and more people will come.` : '';
    GT.tell(how === 2 ? `${w.name}: “${w.glad}”${paid}` : how === 1 ? `${w.name} had a nice enough day.${sum ? ` They left ${m(sum)}.` : ''}` : `${w.name}: “${w.sad}” It was in the papers.`, how ? 'good' : 'bad', null, 'club:famous');
    GT.emit('famous', { W, key, what: 'gone', how });
    if (how === 2 && !homeOf(W, key) && villas(W).length < GT.BUILDS.villa.most && plots(W)) {
      B.ask = { key, by: S.day + 5, sum: GT.famousPrice(W, key) };
      GT.tell(`${w.name} wants to live here${B.ask.sum ? `, and offers ${m(B.ask.sum)} for a spot by a fairway` : ''}. You choose where.`, 'ask', null, 'club:famous');
    }
  });

  /* ---------- a house ---------- */
  const middle = (b, w, d) => ({ x: b.x + w / 2, y: b.y + d / 2 });
  const fromHoles = (W, p) => W.holes.reduce((a, h) => h.line.reduce((c, q) => Math.min(c, GT.dist(q.x, q.y, p.x, p.y)), a), 1e9);
  const canBuild = GT.canBuild;
  GT.canBuild = function (W, t, x, y, rot) {
    if (t !== 'villa') return canBuild(W, t, x, y, rot);
    if (!look(W).ask) return 'Nobody is waiting for a house.';
    const [w, d] = GT.footprint({ type: t, rot }),
      far = fromHoles(W, middle({ x, y }, w, d));
    if (far > NEAR) return 'They want to live beside a fairway.';
    if (far < GAP) return 'Too close. Every ball would come in through the window.';
    return canBuild(W, t, x, y, rot);
  };
  // Is there room for one more? Looks along the holes, a few squares to each side.
  function plots(W) {
    const was = W.famous.ask;
    W.famous.ask = was || { key: '', by: 0, sum: 0 };
    let spot = null;
    for (const h of W.holes) {
      for (let k = 2; k < h.line.length - 2 && !spot; k += 3)
        for (const off of [5, -5, 6, -6]) {
          const p = h.line[k], q = h.line[k + 1], L = GT.dist(p.x, p.y, q.x, q.y) || 1, x = Math.round(p.x - ((q.y - p.y) / L) * off - 1.5), y = Math.round(p.y + ((q.x - p.x) / L) * off - 1); // prettier-ignore
          if (!GT.canBuild(W, 'villa', x, y, 0)) {
            spot = { x, y };
            break;
          }
        }
      if (spot) break;
    }
    W.famous.ask = was;
    return spot;
  }
  GT.villaSpot = plots;
  // How much the views along the course would lose, in words, for the tool that places it.
  GT.villaHere = function (W, b) {
    const [w, d] = GT.footprint({ type: 'villa', rot: b.rot }),
      c = middle(b, w, d),
      near = villas(W).filter(q => GT.dist(q.x, q.y, b.x, b.y) < 11).length,
      h = W.holes.reduce((a, q) => { const v = q.line.reduce((e, z) => Math.min(e, GT.dist(z.x, z.y, c.x, c.y)), 1e9); return v < a.v ? { v, k: W.holes.indexOf(q) + 1 } : a; }, { v: 1e9, k: 0 }); // prettier-ignore
    return `Beside hole ${h.k}. ${near ? `There ${near === 1 ? 'is a house' : `are ${near} houses`} here already, and another will spoil the view more.` : 'One house takes a little off the view here.'}${h.v < 4.6 ? ' Expect a broken window now and then.' : ''}`;
  };
  GT.on('build', e => {
    const W = GT.W,
      b = e.made;
    if (!b || b.type !== 'villa' || b.who || !W.famous || !W.famous.ask) return;
    const q = W.famous.ask;
    W.famous.ask = null;
    b.who = q.key;
    b.paid = q.sum;
    b.lvl = KEYS.indexOf(q.key) % 3;
    b.since = GT.S.day;
    const p = W.famous.of[q.key] || (W.famous.of[q.key] = { visits: 0, best: 2, last: GT.S.day, out: 0 });
    p.out = GT.S.day + 1;
    if (q.sum) GT.earn(q.sum, 'perks');
    GT.undoClear(); // the money has changed hands
    GT.tell(`${WHO[q.key].name} is your neighbour now.${q.sum ? ` That is ${m(q.sum)} for the land, and ${m(GT.villaRent(W))} a day in ground rent.` : ''}`, 'good', b);
    GT.emit('money');
    GT.emit('famous', { W, key: q.key, what: 'home', b });
  });
  GT.refuseVilla = function (W) {
    const q = look(W).ask;
    if (!q) return { ok: false, why: 'Nobody is asking.' };
    W.famous.ask = null;
    return { ok: true, name: WHO[q.key].name };
  };
  GT.villaBack = b => Math.round((b.paid || 0) * 1.3);
  const demolish = GT.demolish;
  GT.demolish = function (b) {
    if (b.type !== 'villa') return demolish(b);
    const cost = GT.villaBack(b);
    if (!GT.can(cost)) return { ok: false, why: `They want ${m(cost)} for it, and you do not have that.` };
    GT.spend(cost, 'perks');
    const r = demolish(b);
    if (r.ok && WHO[b.who]) GT.tell(`${WHO[b.who].name} has moved out, with ${m(cost)} and no hard feelings.`, 'info');
    return Object.assign(r, { back: 0, cost });
  };
  // A ball that comes down in the garden may go through a window.
  GT.on('shot', e => {
    const W = GT.W,
      q = e.q && e.q.end;
    if (!q || !W || GT.S.demo || !W.famous) return;
    for (const b of villas(W)) {
      if (GT.S.day - (b.pane === undefined ? -9 : b.pane) < 4 || !WHO[b.who]) continue;
      const [w, d] = GT.footprint(b);
      if (q.x < b.x - 0.6 || q.y < b.y - 0.6 || q.x > b.x + w + 0.6 || q.y > b.y + d + 0.6 || dice() > 0.35) continue;
      b.pane = GT.S.day;
      const sum = pay(90);
      if (sum) GT.spend(sum, 'other');
      GT.tell(`${e.g && e.g.name ? e.g.name : 'Somebody'} put a ball through a window of ${WHO[b.who].name}.${sum ? ` New glass: ${m(sum)}.` : ''}`, 'bad', b);
      GT.emit('famous', { W, key: b.who, what: 'window', b });
    }
  });

  /* ---------- on the page ---------- */
  const card = (W, key) => {
    const w = WHO[key],
      Q = WISHES[w.wish],
      p = look(W).of[key];
    return { key, name: w.name, of: w.of, look: w.look, want: Q.want, now: Q.now(W), how: Q.how(W), pay: GT.famousPay(W, key), visits: p ? p.visits : 0, best: p ? p.best : 0, home: homeOf(W, key), here: (GT.golfers || []).find(g => g.star === key) || null };
  };
  // {due: card with day, ask: card with sum and by, homes: [card], met: [card], left: how many have never been}
  GT.famousList = function (W) {
    const B = look(W);
    return {
      due: B.due ? Object.assign(card(W, B.due.key), { day: B.due.day, on: !!B.due.here }) : null,
      ask: B.ask ? Object.assign(card(W, B.ask.key), { sum: B.ask.sum, by: B.ask.by }) : null,
      homes: villas(W).filter(b => WHO[b.who]).map(b => Object.assign(card(W, b.who), { b })),
      met: KEYS.filter(k => B.of[k] && !homeOf(W, k)).map(k => card(W, k)),
      left: KEYS.filter(k => !B.of[k]).length,
      glad: B.log.filter(q => q[2] === 2).length,
    };
  };

  /* ---------- from a save ---------- */
  GT.goodFamous = function (o) {
    if (!o || typeof o !== 'object') return undefined;
    const out = fresh(),
      int = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.round(clamp(v, lo, hi)) : d),
      known = k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(WHO, k),
      of = o.of && typeof o.of === 'object' ? o.of : {};
    out.next = int(o.next, 0, 1e7, 0);
    for (const k of KEYS) if (of[k] && typeof of[k] === 'object') out.of[k] = { visits: int(of[k].visits, 0, 1e6, 0), best: int(of[k].best, 0, 2, 0), last: int(of[k].last, 0, 1e7, 0), out: int(of[k].out, 0, 1e7, 0) };
    if (o.due && known(o.due.key)) out.due = { key: o.due.key, day: int(o.due.day, 0, 1e7, 0), at: typeof o.due.at === 'number' && isFinite(o.due.at) ? clamp(o.due.at, 6, 16) : 10 };
    if (o.ask && known(o.ask.key)) out.ask = { key: o.ask.key, by: int(o.ask.by, 0, 1e7, 0), sum: int(o.ask.sum, 0, 1e6, 0) };
    out.log = (Array.isArray(o.log) ? o.log : []).filter(q => Array.isArray(q) && Number.isInteger(q[0]) && known(q[1]) && [0, 1, 2].includes(q[2])).slice(0, 12).map(q => q.slice(0, 3));
    return out;
  };
  // A house whose owner cannot be read stands empty and is taken away.
  GT.goodVilla = b => b.type !== 'villa' || (typeof b.who === 'string' && Object.prototype.hasOwnProperty.call(WHO, b.who));
})();
