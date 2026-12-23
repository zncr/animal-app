/* The regulars: five people who turn up again and again, ask for small things, and remember whether they got them.
 *
 * W.pals = { of: {key: pal}, met: day the last of them first turned up, today: [{key, at: hour}], open: keys with a favour being asked }
 * pal = { from: day we met, ch: which favour they are on, kept, visits, last: day of the last visit, next: day of the next,
 *         ask: {at: day, by: day, base: number, n: how far they are} or null, log: [[day, favour, what]], end: day their story ended or 0 }
 * what in the log is 'met', 'ask', 'kept', 'late', 'no' or 'end'; the words belong to the favour, not to the save. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { SURF, OBJ } = GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  const count = (W, type) => W.builds.filter(b => b.type === type).length,
    level = (W, type) => W.builds.reduce((a, b) => (b.type === type ? Math.max(a, b.lvl || 0) : a), -1),
    squares = (W, surf) => W.s.reduce((a, v) => a + (v === surf), 0),
    things = (W, obj) => W.o.reduce((a, v) => a + (v === obj), 0),
    trees = W => W.o.reduce((a, v) => a + ((v >= OBJ.OAK && v <= OBJ.CACTUS) || v === OBJ.CHERRY || v > OBJ.REEDS), 0),
    held = W => Object.values(W.held || {}).reduce((a, q) => a + (q.n || 0), 0);
  // Something more than there was on the day they asked: n more of whatever is counted.
  const more = (count1, n) => ({ base: count1, n, now: count1 });
  const build = (type, extra) => Object.assign(more(W => count(W, type), 1), { star: GT.BUILDS[type].star[0], place: type }, extra);

  /* want: what it is, for the list of things to do. ask: how they put it. noted: what they think when they see it on the next visit.
   * kept: how the news tells it. sad: what they think if nothing came of it. gift: money, before the difficulty.
   * star: stars needed before they ask. exact: a state of things and not a number more; nobody asks for what is so already. */
  const WHO = {
    oakes: {
      name: 'Blossom Oakes', of: 'Has walked a dog here since it was a field', skill: 0.24, every: 4, open: W => GT.S.day >= 1, with: 1,
      look: { skin: 0, hair: 6, style: 4, shirt: '#8e6bbf', legs: '#6b705c', hat: 3, hatCol: '#e9c46a', pattern: 0 },
      hello: ['I have walked here for sixty years. It was mostly thistles.', 'The dog is at home. The dog is not pleased.'],
      favours: [
        Object.assign(more(W => squares(W, SURF.FLOWERS), 6), { want: 'Six squares of flowers', ask: 'There used to be flowers here, before the diggers. Would six squares be too much to ask?', noted: 'My flowers! I counted them, and then I counted them again.', sad: 'I had hoped there might be flowers by now.', kept: 'saw the flowers, and had something in one eye', gift: 120, paint: SURF.FLOWERS }),
        build('bench', { want: 'One more bench', ask: 'Sixty years of walking, and never once a sit down. One more bench would do it.', noted: 'I sat on the new bench until somebody asked if I was all right.', sad: 'I stood. It was fine. I stood.', kept: 'has sat on the new bench for most of an afternoon', gift: 150 }),
        Object.assign(more(trees, 8), { want: 'Plant eight trees', ask: 'You had to cut a few trees down, I expect. Would you put eight back for me?', noted: 'Eight new trees. I have named them all Kevin.', sad: 'Not one tree more. I did look.', kept: 'has named all eight new trees Kevin', gift: 250, plant: OBJ.CHERRY }),
        build('fount', { want: 'A fountain', ask: 'I was married by a fountain. It was in Swindon, but even so. Would you ever build one?', noted: 'It is just like the one in Swindon, only clean.', sad: 'No fountain yet, then.', kept: 'threw a coin in the fountain, and then went in after it', gift: 1200 }),
      ],
      end: { line: 'left you the old gate sign from when it was a field. It says Beware of the Thistles', gift: 900, rep: 3, thought: 'It is a better field than it ever was. Do not tell the thistles.' },
    },
    pip: {
      name: 'Pip Marlow', of: 'Nine years old, with one club', skill: 0.05, every: 4, open: W => GT.S.day >= 4 && GT.openHoles(W).length >= 2, with: 1, grows: true,
      look: { skin: 3, hair: 1, style: 3, shirt: '#ff8a2b', legs: '#2b3a55', hat: 1, hatCol: '#0f7c78', pattern: 0 },
      hello: ['I hit it and it went up!', 'I have one club. It is the best one.', 'My mum says I can stay until I lose three balls.'],
      favours: [
        { want: 'A par 3 to play', ask: 'All your holes are longer than my legs. Can there be a little one?', base: () => 0, now: W => (W.holes.some(h => h.open && h.par === 3) ? 1 : 0), n: 1, exact: true, noted: 'I played the little hole and I only lost one ball!', sad: 'They are all still very long.', kept: 'played the par 3 eleven times', gift: 60, hole: true },
        build('putt', { want: 'A practice green', ask: 'I have to practise on the carpet, and the cat eats the ball. Could there be a putting green?', noted: 'No cat! I holed nine in a row!', sad: 'The cat ate another one.', kept: 'holed nine putts in a row, with no cat', gift: 150 }),
        { want: 'Somebody to give lessons', ask: 'If someone showed me how, I think I could be really good. Is there anybody?', star: 2, base: () => 0, now: W => (count(W, 'school') || (W.staff || []).some(q => q.kind === 'pro') ? 1 : 0), n: 1, exact: true, noted: 'I had a lesson! I was doing everything wrong! It is brilliant!', sad: 'I watched a video. The person was left-handed.', kept: 'has had a proper lesson, and has told everybody', gift: 200, tab: 'pros' },
        { want: 'Hold a tournament', ask: 'Can there be a tournament, so I can see how the good ones do it? I will be very quiet.', star: 2, base: held, now: held, n: 1, days: 24, noted: 'I got an autograph! It is on my arm! I am never washing!', sad: 'No tournament. I practised being quiet and everything.', kept: 'watched every shot of the tournament and has a signed arm', gift: 300, events: true },
      ],
      end: { line: 'has beaten everybody at the club, and wants you to be the first to know: “I am going to do this for ever.”', gift: 1500, rep: 5, thought: 'I learnt it all here. I tell everyone. Even people on the bus.' },
    },
    gus: {
      name: 'Gus Haddock', of: 'Drives a lorry. Plays between deliveries. Eats during both', skill: 0.34, every: 5, open: W => GT.S.day >= 7 && GT.openHoles(W).length >= 3, with: 0,
      look: { skin: 1, hair: 2, style: 0, shirt: '#d9482b', legs: '#4a6fa5', hat: 1, hatCol: '#ffd23f', pattern: 1 },
      hello: ['I have forty minutes and eleven tonnes of yoghurt outside.', 'Do not worry about the lorry. Worry about the yoghurt.'],
      favours: [
        build('snack', { want: 'One more snack bar', ask: 'Lovely course. I have walked all of it looking for a pie. Could you manage one more snack bar?', noted: 'A pie. In a field. I have seen heaven, and it has gravy.', sad: 'Still no pie where I need a pie.', kept: 'ate four pies at the new snack bar and called it breakfast', gift: 200 }),
        { want: 'Food at the usual price or less', ask: 'I am a simple soul. Keep the food at the usual price or less, and we shall get along.', base: () => 0, now: W => ((W.food || 1) <= 1 ? 1 : 0), n: 1, exact: true, noted: 'A fair pie at a fair price.', sad: 'I had to choose between a pie and the motorway toll.', kept: 'has worked out how many pies a day your prices allow. It is seven', gift: 120, tab: 'prices' },
        build('park', { want: 'A car park', ask: 'I have been leaving the lorry in the lane. The lane has complained. Any chance of a car park?', noted: 'I took up nine spaces. Nobody said a word.', sad: 'The lane has started a petition.', kept: 'has parked the lorry across nine spaces and is very happy', gift: 500 }),
        build('cafe', { want: 'A halfway house', ask: 'Picture this: lunch, but in the middle. A halfway house. I will say no more, because I will cry.', noted: 'Lunch in the middle. I did cry.', sad: 'My stomach and I had a meeting. It is disappointed.', kept: 'wept at the halfway house, and then ordered', gift: 2200 }),
      ],
      end: { line: 'has had your club painted down the side of the lorry, forty feet long', gift: 600, rep: 2, hype: 0.2, thought: 'Best pies on the A-roads, and there is golf too.' },
    },
    quince: {
      name: 'Major Quince', of: 'Retired. From what, nobody dares to ask', skill: 0.47, every: 5, open: W => GT.S.day >= 10 && W.rep >= 26 && GT.openHoles(W).length >= 3, with: 1,
      look: { skin: 0, hair: 5, style: 1, shirt: '#7a6a3a', legs: '#d9c7a3', hat: 4, hatCol: '#6b705c', pattern: 1 },
      hello: ['Morning. Stand up straight.', 'I have played in three deserts and a swamp. This is better than the swamp.'],
      favours: [
        Object.assign(more(W => squares(W, SURF.PATH), 20), { want: 'Twenty squares of path', ask: 'A chap needs something firm to march on. Twenty squares of path, if you would.', noted: 'Capital path. I marched up it twice.', sad: 'Mud. I have been promoted to mud.', kept: 'has marched up and down the new path, saluting the tees', gift: 250, paint: SURF.PATH }),
        { want: 'Hold a tournament', ask: 'What this place wants is a competition. Raise a flag, and hold one.', star: 2, base: held, now: held, n: 1, days: 24, noted: 'Good show, that competition. I only shouted twice.', sad: 'No competition. In my day there was always a competition.', kept: 'enjoyed the tournament and only shouted twice', gift: 500, events: true },
        build('club', { want: 'A bigger clubhouse', ask: 'The clubhouse is a touch snug. I have slept in bigger tents. See what you can do.', star: 2, base: () => 0, now: W => (level(W, 'club') >= 2 ? 1 : 0), exact: true, noted: 'Now that is a clubhouse. I have taken the chair by the window. For good.', sad: 'Still snug.', kept: 'has claimed the chair by the window of the bigger clubhouse', gift: 1500, upgrade: 'club' }),
        build('statue', { want: 'A statue', ask: 'One does not like to ask for a statue. So I shall just mention it, twice. Statue. Statue.', noted: 'Handsome fellow, that statue. Familiar jaw.', sad: 'I see there is no statue. I mentioned it twice.', kept: 'thinks the statue has a familiar jaw', gift: 700 }),
      ],
      end: { line: 'has agreed to be club president. There was no vote', gift: 2000, rep: 4, thought: 'As president, I declare this a good morning.' },
    },
    vane: {
      name: 'Dolores Vane', of: 'Sings. You have heard the one about the lighthouse', skill: 0.4, every: 6, open: W => W.stars >= 2 && W.rep >= 38 && GT.openHoles(W).length >= 5, with: 2,
      look: { skin: 4, hair: 3, style: 5, shirt: '#ff6f91', legs: '#3a3a3c', hat: 2, hatCol: '#ffffff', pattern: 0 },
      hello: ['I am not here. If anyone asks, I am a plumber.', 'It is so quiet. Nobody has asked me to do the high bit.'],
      favours: [
        Object.assign(more(trees, 15), { want: 'Plant fifteen trees', ask: 'There is a person with a camera behind the hedge. I need fifteen more trees between me and the world.', noted: 'All those trees. I sang to myself, and nobody clapped. Bliss.', sad: 'My swing is in three newspapers.', kept: 'was not photographed once, thanks to the new trees', gift: 500, plant: OBJ.OAK }),
        build('shop', { want: 'A pro shop', ask: 'I need a hat, a bigger hat and a third hat. Is there to be a shop?', noted: 'I bought every hat. I have only the one head.', sad: 'No shop, so no hat, so everybody knows me.', kept: 'bought every hat in the shop', gift: 900 }),
        { want: 'A hole with 7.5 marks', ask: 'I am writing a song about a golf hole. It has to be a beautiful one, say seven and a half out of ten.', base: () => 0, now: W => W.holes.reduce((a, h) => Math.max(a, h.rate ? h.rate.fun : 0), 0), n: 7.5, exact: true, days: 16, noted: 'I have the chorus. It rhymes “bunker” with “hunker”.', sad: 'The song has stalled at the second verse. Nothing rhymes with “fine”.', kept: 'has written a song about your best hole. It rhymes “bunker” with “hunker”', gift: 1200, tab: 'main' },
        { want: 'Four stars', ask: 'I sing only in places with four stars. It is in the contract. When you have them, I shall sing here for nothing.', star: 3, base: () => 0, now: W => W.stars, n: 4, exact: true, days: 40, noted: 'Four stars! Clear the first tee. I need room for the high bit.', sad: 'The contract still says four.', kept: 'has seen the fourth star, and is warming up', gift: 0, tab: 'main' },
      ],
      end: { line: 'sang from the first tee. Four hundred people came, and a few of them played golf', gift: 3000, rep: 5, hype: 0.35, thought: 'I have sung in palaces. The palaces had no pies.' },
    },
  };
  const KEYS = Object.keys(WHO),
    OPEN = 2; // favours that are asked at the same time, at most
  GT.REGULARS = WHO;

  const box = W => W.pals || (W.pals = { of: {}, met: -9, today: [] });
  const now = (W, f) => f.now(W);
  const starred = (W, f) => GT.free() || W.stars >= (f.star || 1);
  // How far a favour has come: {have, need, done}.
  function sofar(W, p, f) {
    if (f.exact) return { have: Math.min(f.n, now(W, f)), need: f.n, done: now(W, f) >= f.n };
    const have = clamp(now(W, f) - p.ask.base, 0, f.n);
    return { have, need: f.n, done: have >= f.n };
  }
  const asking = W => KEYS.filter(k => box(W).of[k] && box(W).of[k].ask);
  const note = (p, f, what) => {
    p.log.unshift([GT.S.day, f, what]);
    if (p.log.length > 14) p.log.length = 14;
  };
  // Pip was nine on the first day, and a year is twenty-eight days.
  GT.pipAge = W => 9 + (box(W).of.pip ? Math.floor((GT.S.day - box(W).of.pip.from) / 28) : 0);
  GT.regularSkill = function (W, key) {
    const w = WHO[key],
      p = box(W).of[key];
    return w.grows && p ? clamp(w.skill + (GT.S.day - p.from) * 0.0042 + p.visits * 0.006 + p.kept * 0.035, 0.05, 0.93) : w.skill;
  };

  /* ---------- a visit ---------- */
  // Who is due now: {key, players}, or null. golfers.js sends them through the gate, with a friend or two.
  GT.regularDue = function (W) {
    const B = box(W),
      q = B.today[0];
    if (!q || GT.S.tod < q.at) return null;
    B.today.shift();
    if (GT.S.tod > q.at + 3 || !GT.openHoles(W).length || GT.skyNow() < 0.4) return null;
    const w = WHO[q.key],
      p = B.of[q.key],
      me = { name: w.name, skill: GT.regularSkill(W, q.key), reach: 0.95, look: Object.assign({}, w.look), pal: q.key, mood: p ? 58 + p.kept * 5 : 56 };
    if (w.grows) {
      me.reach = clamp(0.62 + me.skill * 0.55, 0.6, 1.08);
      me.look.kid = GT.pipAge(W) < 14;
    }
    const L = [me];
    for (let k = 0; k < w.with; k++) L.push(GT.newPerson());
    return { key: q.key, players: L };
  };
  const thought = (g, line, good) => {
    const th = GT.feel(g, good ? 'pal' : 'palSad', undefined, { line, moan: line });
    if (th) GT.say(g, good ? 'heart' : 'cross', 4);
  };
  GT.on('arrive', e => {
    const g = e.g,
      W = GT.W;
    if (!g.pal || !WHO[g.pal]) return;
    const B = box(W),
      w = WHO[g.pal],
      first = !B.of[g.pal],
      p = B.of[g.pal] || (B.of[g.pal] = { from: GT.S.day, ch: 0, kept: 0, visits: 0, last: 0, next: 0, ask: null, log: [], end: 0 });
    p.visits++;
    p.last = GT.S.day;
    p.next = GT.S.day + w.every + GT.R.int(-1, 1);
    if (first) {
      B.met = GT.S.day;
      note(p, 0, 'met');
    }
    // What they noticed since the last time comes first.
    const seen = p.log.find(q => q[2] !== 'ask' && q[2] !== 'met'),
      f = seen && w.favours[seen[1]];
    if (p.end) thought(g, w.end.thought, true);
    else if (seen && seen[0] > (p.told || -1) && f && seen[2] !== 'no') {
      thought(g, seen[2] === 'kept' ? f.noted : f.sad, seen[2] === 'kept');
      p.told = GT.S.day;
    } else thought(g, GT.R.pick(w.hello), true);
    if (!p.ask && !p.end) ask(W, g, p, first);
    else if (first) GT.tell(`${w.name} has come for a game. ${w.of}.`, 'info', g);
  });
  // The next favour, if this is a good moment for it.
  function ask(W, g, p, first) {
    const w = WHO[g.pal];
    if (asking(W).length >= OPEN) return;
    let f = w.favours[p.ch];
    while (f && f.exact && now(W, f) >= f.n) {
      p.kept++; // it is so already, and nobody asks for what they have
      f = w.favours[++p.ch];
    }
    if (!f || asking(W).some(k => WHO[k].favours[W.pals.of[k].ch].want === f.want)) return;
    if (!starred(W, f)) return;
    p.ask = { at: GT.S.day, by: GT.S.day + (f.days || 10), base: f.exact ? 0 : now(W, f) };
    note(p, p.ch, 'ask');
    GT.tell(`${w.name}${first ? ` (${w.of.charAt(0).toLowerCase() + w.of.slice(1)})` : ''}: “${f.ask}”`, 'info', g);
    GT.emit('regular', { key: g.pal, what: 'ask' });
  }
  function kept(W, key) {
    const w = WHO[key],
      p = box(W).of[key],
      f = w.favours[p.ch],
      sum = GT.free() ? 0 : Math.round((f.gift * GT.DIFFS[GT.S.diff].pay) / 10) * 10;
    note(p, p.ch, 'kept');
    p.ask = null;
    p.kept++;
    p.ch++;
    W.rep = clamp(W.rep + 0.8, 0, 100);
    if (sum) GT.earn(sum, 'other');
    GT.tell(`${w.name} ${f.kept}.${sum ? ` An envelope arrived with ${m(sum)} in it.` : ''}`, 'good');
    if (p.next - GT.S.day > 2) p.next = GT.S.day + 2; // they come to see it
    GT.emit('regular', { key, what: 'kept' });
  }
  // All their favours done: the end of the story, on the visit after the last of them.
  function finale(W, key) {
    const w = WHO[key],
      p = box(W).of[key],
      sum = GT.free() ? 0 : Math.round((w.end.gift * GT.DIFFS[GT.S.diff].pay) / 10) * 10;
    p.end = GT.S.day;
    note(p, 0, 'end');
    W.rep = clamp(W.rep + w.end.rep, 0, 100);
    if (w.end.hype) W.hype = Math.min(0.5, (W.hype || 0) + w.end.hype);
    if (sum) GT.earn(sum, 'other');
    GT.tell(`${w.name} ${w.end.line}${/[”.]$/.test(w.end.line) ? '' : '.'}${sum ? ` That is worth ${m(sum)} to the club.` : ''}`, 'good');
    GT.emit('regular', { key, what: 'end' });
  }
  GT.on('leave', e => {
    const key = e.g.pal,
      W = GT.W;
    if (!key || !WHO[key] || !W.pals || !W.pals.of[key]) return;
    const p = W.pals.of[key];
    // A grown-up Pip is good enough to beat the professional only after some practice.
    if (!p.end && p.ch >= WHO[key].favours.length && !p.ask && p.visits >= 6 && (key !== 'pip' || GT.regularSkill(W, key) >= 0.5)) finale(W, key);
  });
  // The player says that it will not happen. They take it well.
  GT.declineRegular = function (W, key) {
    const p = box(W).of[key];
    if (!p || !p.ask) return { ok: false, why: 'Nothing is being asked.' };
    note(p, p.ch, 'no');
    p.ask = null;
    p.next = GT.S.day + 7;
    GT.emit('regular', { key, what: 'no' });
    return { ok: true };
  };

  /* ---------- day by day ---------- */
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo) return;
    const B = box(W);
    for (const key of asking(W)) {
      const p = B.of[key];
      if (p.ask.by >= S.day) continue;
      note(p, p.ch, 'late');
      p.ask = null; // they will bring it up again another time
      GT.tell(`${WHO[key].name} has stopped asking about ${WHO[key].favours[p.ch].want.charAt(0).toLowerCase() + WHO[key].favours[p.ch].want.slice(1)}. For now.`, 'info');
    }
    B.today = [];
    for (const key of KEYS) {
      const p = B.of[key];
      if (p ? S.day >= p.next : GT.isOpen('pals') && S.day - B.met >= 3 && !B.today.some(q => !B.of[q.key]) && WHO[key].open(W)) B.today.push({ key, at: GT.R.range(7.6, 13) });
    }
    B.today.sort((a, b) => a.at - b.at);
    for (const q of B.today.slice(2)) if (B.of[q.key]) B.of[q.key].next = S.day + 1;
    B.today.length = Math.min(2, B.today.length);
  });
  let beat = 0;
  GT.systems.push({
    name: 'regulars',
    reset() {
      beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 1.5) return;
      beat = 0;
      if (!W.pals) return;
      for (const key of asking(W)) if (sofar(W, W.pals.of[key], WHO[key].favours[W.pals.of[key].ch]).done) kept(W, key);
    },
  });

  /* ---------- on the page ---------- */
  const SAY = {
    met: () => 'Came for the first time.',
    ask: f => `Asked for ${f.want.charAt(0).toLowerCase() + f.want.slice(1)}.`,
    kept: f => `${f.want}: done.`,
    late: f => `${f.want}: nothing came of it.`,
    no: f => `${f.want}: you said no, kindly.`,
    end: (f, w) => `${w.end.line.charAt(0).toUpperCase()}${w.end.line.slice(1)}${/[”.]$/.test(w.end.line) ? '' : '.'}`,
  };
  // Everybody met so far, those with something to ask first: [{key, name, of, look, kept, all, ask: {text, want, have, need, by, favour}, story: [{day, text}], skill, age, here}].
  GT.regulars = function (W) {
    const B = box(W);
    return KEYS.filter(k => B.of[k]).map(key => {
      const w = WHO[key],
        p = B.of[key],
        f = p.ask && w.favours[p.ch],
        look = Object.assign({}, w.look, w.grows ? { kid: GT.pipAge(W) < 14 } : {}),
        age = w.grows ? GT.pipAge(W) : 0;
      return {
        key, name: w.name, look, age, skill: GT.regularSkill(W, key),
        of: age ? `${age === 9 ? 'Nine' : age} years old, handicap ${GT.hcpText(GT.hcpOf(GT.regularSkill(W, key)))}` : w.of,
        kept: p.kept, all: w.favours.length, end: p.end, next: p.next,
        ask: f ? Object.assign({ text: f.ask, want: f.want, by: p.ask.by, favour: f, gift: GT.free() ? 0 : Math.round((f.gift * GT.DIFFS[GT.S.diff].pay) / 10) * 10 }, sofar(W, p, f)) : null,
        story: p.log.map(q => ({ day: q[0], text: SAY[q[2]](w.favours[q[1]] || w.favours[0], w) })),
        here: (GT.golfers || []).find(g => g.pal === key) || null,
      };
    }).sort((a, b) => !!b.ask - !!a.ask);
  };
  GT.regularsLeft = W => KEYS.length - Object.keys(box(W).of).length;

  /* ---------- from a save ---------- */
  GT.goodRegulars = function (o) {
    const out = { of: {}, met: -9, today: [] },
      int = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.round(clamp(v, lo, hi)) : d);
    if (!o || typeof o !== 'object') return out;
    out.met = int(o.met, -9, 1e7, -9);
    const of = o.of && typeof o.of === 'object' ? o.of : {};
    for (const key of KEYS) {
      const p = of[key];
      if (!p || typeof p !== 'object') continue;
      const n = WHO[key].favours.length,
        q = { from: int(p.from, 0, 1e7, 0), ch: int(p.ch, 0, n, 0), kept: int(p.kept, 0, n, 0), visits: int(p.visits, 0, 1e6, 0), last: int(p.last, 0, 1e7, 0), next: int(p.next, 0, 1e7, 0), ask: null, log: [], end: int(p.end, 0, 1e7, 0) };
      if (typeof p.told === 'number' && isFinite(p.told)) q.told = Math.round(p.told);
      if (p.ask && typeof p.ask === 'object' && q.ch < n) q.ask = { at: int(p.ask.at, 0, 1e7, 0), by: int(p.ask.by, 0, 1e7, 0), base: int(p.ask.base, 0, 1e7, 0) };
      q.log = (Array.isArray(p.log) ? p.log : []).filter(l => Array.isArray(l) && Number.isInteger(l[0]) && Number.isInteger(l[1]) && l[1] >= 0 && l[1] < n && Object.prototype.hasOwnProperty.call(SAY, l[2])).slice(0, 14).map(l => [l[0], l[1], l[2]]);
      out.of[key] = q;
    }
    out.today = (Array.isArray(o.today) ? o.today : []).filter(q => q && WHO[q.key] && typeof q.at === 'number' && isFinite(q.at)).slice(0, 2).map(q => ({ key: q.key, at: q.at }));
    return out;
  };
})();
