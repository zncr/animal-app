/* Landmarks: one of each at most on a course. They lift the view all round them, make the nearest hole famous, and bring people
 * who come to see them. Here is what they are and what they do; markart.js draws them. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { SURF, N, clamp } = GT;

  /* ---------- what there is to build ---------- */
  // suits: the kinds of land it looks best on, or none if it is as much at home anywhere. sea: water this close by will do as well.
  // draw: extra people on a fair day while a hole is famous for it and the club has a good name. look: how much it lifts a view close by.
  const MARKS = {
    phone: { name: 'Telephone box', w: 1, d: 1, cost: [2400], keep: [2], star: [1], draw: 1, look: 1, line: 'Nobody has made a call from it in years. Everybody has had a photograph taken with it. It fits in nowhere, so it can go anywhere.' },
    oak: { name: 'Ancient oak', w: 2, d: 2, cost: [3500], keep: [6], star: [1], draw: 2, look: 1.6, suits: ['park'], line: 'Older than golf, and not impressed by it. Best in parkland.' },
    arch: { name: 'Rock arch', w: 3, d: 2, cost: [6500], keep: [5], star: [2], draw: 4, look: 1.9, suits: ['desert'], line: 'Two million years in the making, and up by Thursday. Best in the desert.' },
    mill: { name: 'Windmill', w: 2, d: 2, cost: [8000], keep: [20], star: [2], draw: 5, look: 2, suits: ['park', 'links'], line: 'Its sails turn with the wind, so you know what to blame. Best in parkland and by the sea.' },
    balloon: { name: 'Hot-air balloon', w: 2, d: 2, cost: [15000], keep: [45], star: [3], draw: 6, look: 2.2, suits: ['desert', 'mountain'], line: 'Tied to the ground, for the insurance. Best in the desert and the mountains.' },
    light: { name: 'Lighthouse', w: 2, d: 2, cost: [18000], keep: [30], star: [3], draw: 7, look: 2.4, suits: ['links'], sea: 7, line: 'No ship has ever run into the ninth green. Best at the seaside, or beside a lake.' },
    castle: { name: 'Ruined castle', w: 3, d: 3, cost: [45000], keep: [25], star: [4], draw: 9, look: 2.6, suits: ['mountain', 'park'], line: 'Sacked twice, once by a wedding party. Best in the mountains and in parkland.' },
    falls: { name: 'Waterfall', w: 3, d: 3, cost: [55000], keep: [60], star: [4], draw: 11, look: 3, suits: ['mountain'], line: 'It has been pouring all day and nobody minds. Best in the mountains.' },
  };
  for (const key in MARKS) GT.BUILDS[key] = Object.assign(MARKS[key], { mark: true, only: 1 });
  GT.MARKS = Object.keys(MARKS);

  const FAR = 10, // a hole is famous for a landmark no more than this many squares from its line
    REACH = 16, // and the view of it is better than nothing up to here
    STRANGE = 0.55; // what is left of it all where it does not suit the land
  const safe = s => (GT.safe ? GT.safe(s) : s), // players name their own holes
    T = b => GT.BUILDS[b.type],
    small = b => T(b).name.toLowerCase(),
    all = W => W.builds.filter(b => T(b).mark),
    middle = b => {
      const [w, d] = GT.footprint(b);
      return { x: b.x + w / 2, y: b.y + d / 2 };
    };
  GT.marksOf = all;

  /* ---------- does it suit the land ---------- */
  // Asked for every point of the map of views, so the answer is kept until the land changes.
  const fits = new WeakMap();
  function wetNear(W, b, far) {
    const m = middle(b);
    let n = 0;
    for (let y = Math.max(0, Math.floor(m.y - far)); y < Math.min(N, m.y + far); y++)
      for (let x = Math.max(0, Math.floor(m.x - far)); x < Math.min(N, m.x + far); x++)
        if (W.s[y * N + x] === SURF.WATER && GT.dist(x + 0.5, y + 0.5, m.x, m.y) < far && ++n > 7) return true;
    return false;
  }
  GT.markSuits = function (W, b) {
    const q = fits.get(b);
    if (q && q.rev === W.rev && q.x === b.x && q.y === b.y) return q.v;
    const { suits, sea } = T(b),
      v = !suits || suits.includes(W.biome) || !!(sea && wetNear(W, b, sea));
    fits.set(b, { rev: W.rev, x: b.x, y: b.y, v });
    return v;
  };
  const fit = (W, b) => (GT.markSuits(W, b) ? 1 : STRANGE);

  /* ---------- the view ---------- */
  // What the landmarks add to the view from a point. The best one counts in full and each of the others half: two is a view, five is a car boot sale.
  GT.markView = function (W, x, y) {
    let best = 0,
      sum = 0;
    for (const b of W.builds) {
      const t = T(b);
      if (!t.mark) continue;
      const d = GT.dist(b.x + t.w / 2, b.y + t.d / 2, x, y);
      if (d >= REACH) continue;
      const v = t.look * (1 - d / REACH) * fit(W, b);
      sum += v;
      if (v > best) best = v;
    }
    return (best + sum) / 2;
  };
  // Digging a lake beside a lighthouse, or filling one in, changes what every hole that can see it is worth.
  const was = new WeakMap();
  GT.on('land', () => {
    const W = GT.W;
    if (!W || !W.builds) return;
    let other = false;
    for (const b of all(W)) {
      if (!T(b).sea) continue;
      const v = GT.markSuits(W, b);
      if (was.get(b) !== v) other = true;
      was.set(b, v);
    }
    if (other) for (const h of W.holes) GT.freshen(W, h);
  });

  /* ---------- fame ---------- */
  const near = (h, m) => (h.line || [h.tee, h.pin]).reduce((a, p) => Math.min(a, GT.dist(p.x, p.y, m.x, m.y)), 99);
  // The hole that is famous for a landmark: the nearest one that is open, if it is not too far away.
  GT.fameOf = function (W, b) {
    const m = middle(b);
    let hole = null,
      d = FAR;
    for (const h of GT.openHoles(W)) {
      const k = near(h, m);
      if (k < d) {
        d = k;
        hole = h;
      }
    }
    return hole;
  };
  GT.famousFor = (W, h) => all(W).filter(b => GT.fameOf(W, b) === h);
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  GT.knownFor = function (W, h) {
    const L = GT.famousFor(W, h);
    return L.length ? `Famous for its ${list(L.map(small))}.` : '';
  };

  /* ---------- the people it brings ---------- */
  // Nobody makes a day of it at a club with a bad name, however good the lighthouse is.
  const goodName = W => clamp((W.rep - 10) / 40, 0, 1);
  const pull = (W, b) => (GT.fameOf(W, b) ? T(b).draw * fit(W, b) : 0);
  // The best of them counts in full and each one after that a little less, as people only come once however much there is to see.
  const together = L => L.sort((a, b) => b - a).reduce((a, v, i) => a + v * 0.78 ** i, 0);
  // On a fair day. club.js takes off what the weather, the time of year and the price take off everybody.
  GT.markDraw = W => together(all(W).map(b => pull(W, b))) * goodName(W);
  const people = n => (Math.round(n) < 1 ? 'hardly anybody' : `about ${GT.plural(Math.round(n), 'person', 'people')} a day`);
  // Why people come because of them, or do not, for the Club page. n: how many they bring in today, as things stand.
  GT.markWhy = function (W, n) {
    const L = all(W),
      far = L.filter(b => !GT.fameOf(W, b)),
      seen = L.filter(b => !far.includes(b)),
      out = [];
    if (seen.length) {
      const many = seen.length > 1,
        who = many ? 'landmarks' : small(seen[0]),
        poor = goodName(W) < 0.5;
      if (Math.round(n) < 1) out.push({ text: poor ? `People would come to see the ${who}, but the club has a poor name.` : `Hardly anybody is coming to see the ${who} today.`, up: false });
      else out.push({ text: `The ${who} ${many ? 'bring' : 'brings'} in ${people(n)}.${poor ? ' A better name would bring more.' : ''}`, up: true });
    }
    for (const b of far) out.push({ text: `Nobody comes to see the ${small(b)}. It is too far from any open hole.`, up: false });
    return out;
  };
  // Rows for the panel of a landmark: [what, how much].
  GT.markRows = function (W, b) {
    const h = GT.fameOf(W, b),
      whole = all(W).reduce((a, q) => a + pull(W, q), 0),
      now = GT.crowdToday ? GT.crowdToday(W).marks : 0;
    return [
      ['Suits the land', GT.markSuits(W, b) ? 'Yes' : 'Not really'],
      ['Famous hole', h ? safe(h.name) : 'None is near enough'],
      ['Brings in', h ? people(whole ? (now * pull(W, b)) / whole : 0) : 'nobody'],
    ];
  };
  // Before it is built: what it would do on this spot.
  GT.markHere = function (W, b) {
    const h = GT.fameOf(W, b),
      suits = GT.markSuits(W, b);
    if (!h) return 'Too far from any open hole. It would be pretty, and nobody would come to see it.';
    const have = all(W).map(q => pull(W, q)),
      n = together([...have, pull(W, b)]) - together(have);
    return `It would make ${safe(h.name)} famous and bring in ${people(n)} once the club has a good name.${suits ? '' : T(b).sea ? ' It would do better beside water.' : ' It would do better on other land.'}`;
  };
  GT.on('build', q => {
    const b = q && q.made;
    if (!b || !GT.W || !T(b).mark) return;
    const h = GT.fameOf(GT.W, b);
    GT.tell(h ? `${h.name} is now famous for its ${small(b)}.` : `The ${small(b)} is up, but it is too far from any open hole for people to come and see it.`, h ? 'good' : 'info', middle(b));
  });

  /* ---------- what golfers make of it ---------- */
  const SEEN = {
    phone: ['star', 'It rang as I walked past. I let it ring. It is never good news on a golf course.', 'A red telephone box. I had to explain it to my son.', 'I picked up the telephone. Somebody asked for my handicap, so I hung up.'],
    oak: ['tree', 'That oak was here before golf. It has the look of somebody who preferred it.', 'There is an owl in the old oak. It watched me swing and shut its eyes.', 'I counted four golf balls stuck in the old oak. It is not giving them back.'],
    arch: ['star', 'Two million years of wind made that arch. One hour of it made my score.', 'A hole in a rock, and people drive for miles to see it. That is golf explained.', 'The rock arch was not built, it was left over. I feel the same by the last hole.'],
    mill: ['happy', 'The sails were turning, so that shot was the wind. It is official.', 'I had only met windmills on crazy golf courses. This one is bigger, and so are my problems.', 'The windmill goes round and round and never gets anywhere. I felt understood.'],
    balloon: ['wow', 'I waved at the people in the balloon. They can see every ball I have lost.', 'The balloon goes up and down all day and calls it work. So do my scores.', 'That balloon is tied down with four ropes. My tee shots could use two.'],
    light: ['star', 'A lighthouse. At last, something on this course that wants to help me.', 'That lighthouse has seen wrecks before. It did not blink at my tee shot.', 'I took my line from the lighthouse. Sailors do the opposite, and now I see why.'],
    castle: ['star', 'A ruined castle. It lost to an army. I lost to a six iron.', 'That castle stood for eight hundred years. My lead stood for one hole.', 'There is a candle in the castle window. I decided not to ask.'],
    falls: ['water', 'I could listen to that waterfall all day. It never once mentioned my score.', 'There was a rainbow by the waterfall. I looked for the gold. It had gone on green fees.', 'The waterfall made me want a toilet and a better swing, in that order.'],
  };
  const see = type => 'see' + type[0].toUpperCase() + type.slice(1);
  if (GT.THOUGHTS) {
    for (const type in SEEN) GT.THOUGHTS[see(type)] = { key: see(type), kind: SEEN[type][0], d: 4, rest: 9999, lines: SEEN[type].slice(1), last: -1 };
    GT.THOUGHTS.markHole = {
      key: 'markHole',
      kind: 'wow',
      d: 3,
      rest: 300,
      lines: [
        'So this is {hole}, the one with the {thing}. It was worth the drive.',
        'My brother told me about {hole} and its {thing}. For once he was not making it up.',
        'I have a photograph of {hole} with the {thing} in it. My thumb is in it as well.',
      ],
      last: -1,
    };
  }
  // A group has come to a tee. Whoever has not seen a landmark close by before has something to say about it, and one of them may take a picture.
  GT.seeMarks = function (W, L, h) {
    for (const b of all(W)) {
      const famous = GT.fameOf(W, b) === h,
        m = middle(b);
      if (!famous && GT.dist(m.x, m.y, h.tee.x, h.tee.y) > 9) continue;
      const fresh = L.filter(g => !(g.marks || (g.marks = [])).includes(b.type));
      for (const g of fresh) {
        g.marks.push(b.type);
        if (GT.R() < 0.7) GT.feel(g, see(b.type), GT.markSuits(W, b) ? 4 : 2);
      }
      if (!fresh.length) continue;
      if (famous && GT.R() < 0.6) GT.feel(GT.R.pick(fresh), 'markHole', undefined, { hole: h.name, thing: small(b) });
      if (GT.R() < 0.75) GT.R.pick(fresh).snap = { x: m.x, y: m.y, wait: GT.R.range(0.3, 1.2), left: GT.R.range(1.8, 2.8), until: GT.S.played + 8 };
    }
  };
  // Is this golfer, who has nothing else to do, taking a picture just now? It never keeps anyone waiting: when it is their turn they play.
  GT.snapping = function (g, dt) {
    const q = g.snap;
    if (q.left <= 0 || GT.S.played > q.until) return (g.snap = null), false;
    if (q.wait > 0) return (q.wait -= dt), false;
    q.left -= dt;
    return true;
  };
})();
