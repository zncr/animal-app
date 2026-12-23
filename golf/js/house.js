/* The clubhouse: how good the kitchen is, how comfortable the rooms are, how it looks, and the companies who come because of all that.
 * Companies look at your club and at the four rival clubs before they ring anybody. They compare the food, the rooms and the course, and
 * the better yours are the more of them choose you. They pay well over the usual green fee, a better lunch, and the hire of a room.
 *
 * W.house = { food: 0 to 3, seat: 0 to 3, wall: number in GT.WALLS, roof: number in GT.ROOFS, decor: [keys of GT.DECOR],
 *             last: day a company last looked for somewhere, picks: [{day, who: name, club: '' for us or the name of a rival, why: 'food', 'seat' or 'golf'}] } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  // keep: what it costs a day. Each level needs a clubhouse of at least that level.
  GT.KITCHEN = [
    { name: 'A tea urn', line: 'And a plate of biscuits, counted.', cost: 0, keep: 0 },
    { name: 'A proper kitchen', line: 'Hot pies, fresh sandwiches and somebody who can cook.', cost: 3500, keep: 25 },
    { name: 'A good chef', line: 'The menu has a second page, and the soup has a name.', cost: 12000, keep: 70 },
    { name: 'A famous restaurant', line: 'People book a table first and a tee time second.', cost: 34000, keep: 160 },
  ];
  GT.SEATING = [
    { name: 'A few old chairs', line: 'No two of them match.', cost: 0, keep: 0 },
    { name: 'A dining room', line: 'Tables for forty, and one that does not wobble.', cost: 3000, keep: 20 },
    { name: 'A lounge and terrace', line: 'Deep armchairs, a fire, and tables in the sun.', cost: 11000, keep: 60 },
    { name: 'A function suite', line: 'Room for two hundred, with a stage nobody should use.', cost: 32000, keep: 140 },
  ];
  // The first colour of each is the one the clubhouse was built in.
  GT.WALLS = [
    ['As built', ''],
    ['White', '#fbfaf5'],
    ['Butter', '#fde7a8'],
    ['Rose', '#f7cfc6'],
    ['Sky', '#cfe4f2'],
    ['Sage', '#cfdcbf'],
    ['Brick', '#d08a6a'],
  ];
  GT.ROOFS = [
    ['As built', ''],
    ['Red', '#d94f3d'],
    ['Teal', '#1f8c86'],
    ['Navy', '#3f5f96'],
    ['Slate', '#5d6b78'],
    ['Green', '#4c8a4a'],
    ['Plum', '#7a4a78'],
  ];
  GT.DECOR = {
    flowers: { name: 'Flower tubs', line: 'Every colour, all the way along the front.', cost: 600 },
    hedges: { name: 'Clipped hedges', line: 'Very straight. Do not touch them.', cost: 1100 },
    bunting: { name: 'Bunting', line: 'Little flags in the club’s colours.', cost: 400 },
    lanterns: { name: 'Strings of lights', line: 'They come on when the sun goes down.', cost: 1500 },
    goose: { name: 'The golden goose', line: 'A statue. The real ones are furious.', cost: 5000 },
  };

  const fresh = () => ({ food: 0, seat: 0, wall: 0, roof: 0, decor: [], last: -9, picks: [] });
  const NONE = Object.freeze(fresh());
  // Reading must not change a course that has never had anything done to it.
  const look = (GT.house = W => (W && W.house) || NONE);
  const box = W => W.house || (W.house = fresh());
  const level = (GT.clubLvl = W => {
    const b = W.builds.find(q => q.type === 'club');
    return b ? b.lvl || 0 : 0;
  });
  const LIST = { food: GT.KITCHEN, seat: GT.SEATING };

  /* ---------- better food and better rooms ---------- */
  GT.houseWhyNot = function (W, what) {
    const n = look(W)[what] + 1,
      T = LIST[what][n];
    if (!T) return 'There is nothing better.';
    if (level(W) < n) return `Needs the ${GT.BUILDS.club.names[n].toLowerCase()}.`;
    return GT.can(GT.costOf(T.cost)) ? null : 'You cannot afford that yet.';
  };
  GT.improveHouse = function (W, what) {
    const why = GT.houseWhyNot(W, what);
    if (why) return { ok: false, why };
    const T = LIST[what][look(W)[what] + 1];
    GT.spend(GT.costOf(T.cost), 'build');
    box(W)[what]++;
    GT.emit('money');
    GT.emit('house', { W, what });
    return { ok: true, name: T.name };
  };
  GT.houseKeep = W => GT.KITCHEN[look(W).food].keep + GT.SEATING[look(W).seat].keep;
  // Better food sells for more, and better rooms hold more members.
  GT.kitchenSells = W => 1 + 0.2 * look(W).food;
  GT.roomForMore = W => 1 + 0.1 * look(W).seat;

  /* ---------- how it looks ---------- */
  GT.paintHouse = function (W, what, k) {
    const L = what === 'wall' ? GT.WALLS : GT.ROOFS;
    box(W)[what] = clamp(Math.round(+k) || 0, 0, L.length - 1);
    GT.emit('house', { W, what });
  };
  GT.buyDecor = function (W, key) {
    const T = GT.DECOR[key];
    if (!T || look(W).decor.includes(key)) return { ok: false, why: 'You have that already.' };
    if (level(W) < 1) return { ok: false, why: 'Build a real clubhouse first.' };
    if (!GT.can(GT.costOf(T.cost))) return { ok: false, why: 'You cannot afford that yet.' };
    GT.spend(GT.costOf(T.cost), 'build');
    box(W).decor.push(key);
    GT.emit('money');
    GT.emit('house', { W, what: 'decor' });
    return { ok: true, name: T.name };
  };

  /* ---------- companies ---------- */
  const SHARE = { food: 0.36, seat: 0.3, golf: 0.34 };
  // Something about a rival club that stays the same: a number from 0 to 1.
  const trait = (c, k) => {
    let h = 7 + k * 131;
    for (const ch of c.name) h = (h * 33 + ch.charCodeAt(0)) % 9973;
    return h / 9973;
  };
  const total = q => q.food * SHARE.food + q.seat * SHARE.seat + q.golf * SHARE.golf;
  // What a company thinks of each club, out of 10: [{name, us, food, seat, golf, all, share: how many in a hundred would choose it}]
  GT.venues = function (W) {
    const H = look(W),
      me = { name: GT.S.name, us: true, food: [1, 4.5, 7.2, 9.6][H.food], seat: [1, 4.5, 7.2, 9.6][H.seat], golf: clamp(GT.rateCourse(W).fun * 0.6 + W.rep * 0.04, 0, 10) };
    const L = [me].concat(
      (GT.rivals ? GT.rivals(W).clubs : []).map(c => ({
        name: c.name,
        us: false,
        food: clamp(0.6 + c.stars * 1.15 + trait(c, 1) * 3.2, 0, 10),
        seat: clamp(0.6 + c.stars * 1.15 + trait(c, 2) * 3.2, 0, 10),
        golf: clamp(c.stars * 0.9 + c.rep * 0.045, 0, 10),
      })),
    );
    let sum = 0;
    for (const q of L) sum += q.w = Math.exp((q.all = total(q)) * 0.55);
    for (const q of L) q.share = Math.round((q.w / sum) * 100);
    return L;
  };
  GT.companyShare = W => GT.venues(W)[0].share;
  // What would win over the most companies: 'food', 'seat' or 'golf'.
  const weakest = (a, b) => ['food', 'seat', 'golf'].sort((p, q) => (b[q] - a[q]) * SHARE[q] - (b[p] - a[p]) * SHARE[p])[0];
  GT.venueNeeds = W => weakest(GT.venues(W)[0], { food: 10, seat: 10, golf: 10 });
  // Why no company will come yet, or null.
  GT.companiesWhyNot = function (W) {
    if (W.stars < 2) return 'Companies start to ring at two stars.';
    if (GT.openHoles(W).length < 6) return 'Companies want at least 6 holes.';
    if (level(W) < 1) return 'Companies will not hold a meeting in a shed.';
    if (!look(W).food) return 'Companies want a proper lunch. Put in a kitchen.';
    if (!look(W).seat) return 'Companies want somewhere to sit. Put in a dining room.';
    return null;
  };
  const WHY = { food: 'the food is better there', seat: 'the rooms are better there', golf: 'they like the course better' };
  // One company looks for somewhere to go. Gives {club: '' for us, why}, or null if there was nobody to ask.
  GT.companyLooks = function (W, o) {
    if (GT.companiesWhyNot(W) || (W.soc && W.soc.ask)) return null;
    const H = box(W),
      L = GT.venues(W),
      r = GT.R,
      who = o && o.who !== undefined ? o.who : GT.pickCompany(W);
    H.last = GT.S.day;
    let at = r() * L.reduce((a, q) => a + q.w, 0),
      win = L[0];
    for (const q of L) {
      win = q;
      if ((at -= q.w) < 0) break;
    }
    const pick = { day: GT.S.day, who: GT.societyName({ who }), club: win.us ? '' : win.name, why: win.us ? 'golf' : weakest(L[0], win) };
    if (win.us) {
      if (!GT.askSociety(W, { who })) return null;
    } else GT.tell(`${pick.who.charAt(0).toUpperCase()}${pick.who.slice(1)} chose ${win.name} for their company day: ${WHY[pick.why]}.`, 'info');
    H.picks.unshift(pick);
    H.picks.length = Math.min(H.picks.length, 6);
    return pick;
  };
  GT.whyPick = q => (q.club ? `Chose ${q.club}. ${WHY[q.why].charAt(0).toUpperCase()}${WHY[q.why].slice(1)}.` : 'Asked you.');
  // The room, on top of the golf and the lunch.
  GT.roomHire = W => Math.round((140 + 170 * look(W).seat) * GT.DIFFS[GT.S.diff].pay);
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo || GT.companiesWhyNot(W) || S.day - look(W).last < 4) return;
    if (GT.R() < 0.45) GT.companyLooks(W);
  });

  /* ---------- from a save ---------- */
  GT.goodHouse = function (o) {
    if (!o || typeof o !== 'object') return undefined;
    const whole = (v, hi) => (Number.isInteger(v) ? clamp(v, 0, hi) : 0),
      list = v => (Array.isArray(v) ? v : []),
      text = v => String(v).slice(0, 60);
    return {
      food: whole(o.food, 3),
      seat: whole(o.seat, 3),
      wall: whole(o.wall, GT.WALLS.length - 1),
      roof: whole(o.roof, GT.ROOFS.length - 1),
      decor: [...new Set(list(o.decor))].filter(k => typeof k === 'string' && Object.prototype.hasOwnProperty.call(GT.DECOR, k)),
      last: Number.isInteger(o.last) ? o.last : -9,
      picks: list(o.picks)
        .filter(q => q && typeof q === 'object' && Number.isInteger(q.day) && typeof q.who === 'string' && typeof q.club === 'string')
        .slice(0, 6)
        .map(q => ({ day: q.day, who: text(q.who), club: text(q.club), why: WHY[q.why] ? q.why : 'golf' })),
    };
  };
})();
