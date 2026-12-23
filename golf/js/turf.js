/* The grass plan. Morag picks the height of the greens, fairways and rough and what kind of grass grows, for the land, the weather and the people
 * who come, and says now and then what she did and why. Whatever the player sets by hand is left alone until they hand it back.
 * Greenkeepers get better at the work they do most, and are sent on courses when they can be spared.
 * W.turf = { cut: {fairway, rough}, grass: {green, fairway}, mine: {what the player decides}, why: {reasons}, last: {day of each change}, said, sent, told }.
 * The height of the greens stays in W.cut, as it always was. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { SURF, LIES } = GT,
    clamp = GT.clamp;

  // wear: how fast it wears out. thirst: how much a dry spell hurts. cold: wear in winter. sick: how often fungus comes. drag: how much it slows a putt.
  const GRASS = (GT.GRASS = {
    rye: { name: 'Ryegrass', line: 'Hard-wearing, a little slow, and thirsty in a dry spell.', wear: 0.92, thirst: 1.15, cold: 1, sick: 1, drag: 1.03 },
    bent: { name: 'Bentgrass', line: 'The finest and smoothest to putt on. It needs more care and catches fungus.', wear: 1.12, thirst: 1.1, cold: 0.95, sick: 1.35, drag: 0.92, fun: 0.15 },
    fescue: { name: 'Fescue', line: 'Wiry seaside grass. It hardly minds dry weather and seldom gets fungus.', wear: 1.02, thirst: 0.7, cold: 1, sick: 0.6, drag: 1 },
    sun: { name: 'Bermuda grass', line: 'Made for heat and drought. It sulks all winter.', wear: 0.95, thirst: 0.5, cold: 1.35, sick: 0.9, drag: 1.03 },
  });
  const LAND = { park: 'rye', links: 'fescue', desert: 'sun', mountain: 'fescue' };
  const WORDS = { park: 'takes a lot of feet', links: 'likes sand and salt wind', desert: 'does not mind the heat', mountain: 'lives on thin soil' };
  // From the longest to the shortest for greens and fairways, and from the shortest to the longest for the rough.
  const H = (GT.HEIGHTS = {
    green: GT.CUTS,
    fairway: [
      { name: 'Long', drag: 1.2, miss: 1.05, wear: 0.82, line: 'Wears well, and the ball stops sooner.' },
      { name: 'Normal', drag: 1, miss: 1, wear: 1, line: 'Suits most people.' },
      { name: 'Short', drag: 0.84, miss: 0.97, wear: 1.22, line: 'The ball rolls further and sits up nicely. It wears out sooner.' },
    ],
    rough: [
      { name: 'Short', pow: 1.05, miss: 0.9, work: 0.95, fun: -0.1, line: 'Kind to beginners and quicker to play. More to mow.' },
      { name: 'Normal', pow: 1, miss: 1, work: 1, fun: 0, line: 'Costs you about half a shot.' },
      { name: 'Long', pow: 0.92, miss: 1.15, work: 1.04, fun: 0.15, line: 'Makes the fairway matter. Good players like it, beginners lose heart.' },
    ],
  });
  const NAMES = (GT.TURF_NAMES = { green: 'Greens', fairway: 'Fairways', rough: 'Rough' });

  /* ---------- what it does to the ball and to the grass ---------- */
  const BASE = LIES.map(q => q && Object.assign({}, q));
  GT.turf = function (W) {
    if (!W.turf) W.turf = { cut: { fairway: 1, rough: 1 }, grass: { green: LAND[W.biome] || 'rye', fairway: LAND[W.biome] || 'rye' }, mine: {}, why: {}, last: {}, said: -9, sent: -9, told: false };
    return W.turf;
  };
  GT.byHand = (W, k) => !!GT.turf(W).mine[k];
  GT.heightOf = (W, k) => (k === 'green' ? (W.cut === undefined ? 1 : W.cut) : GT.turf(W).cut[k]);
  const kindOf = (W, k) => GRASS[GT.turf(W).grass[k]];
  // The ground every ball lies on and rolls over, for the course on screen.
  GT.applyTurf = function (W) {
    const f = H.fairway[GT.heightOf(W, 'fairway')],
      r = H.rough[GT.heightOf(W, 'rough')];
    LIES[SURF.GREEN].drag = BASE[SURF.GREEN].drag * kindOf(W, 'green').drag;
    LIES[SURF.FAIRWAY].drag = BASE[SURF.FAIRWAY].drag * f.drag;
    LIES[SURF.FAIRWAY].miss = BASE[SURF.FAIRWAY].miss * f.miss;
    LIES[SURF.ROUGH].pow = BASE[SURF.ROUGH].pow * r.pow;
    LIES[SURF.ROUGH].miss = BASE[SURF.ROUGH].miss * r.miss;
  };
  GT.on('enter', W => GT.applyTurf(W));
  const plot = s => (s === SURF.GREEN || s === SURF.TEE ? 'green' : 'fairway');
  GT.turfWear = function (W, s) {
    if (s === SURF.SAND) return 1;
    const q = kindOf(W, plot(s));
    return q.wear * (GT.season() === 3 ? q.cold : 1) * (s === SURF.FAIRWAY ? H.fairway[GT.heightOf(W, 'fairway')].wear : 1);
  };
  GT.turfThirst = (W, s) => (s === SURF.SAND ? 1 : kindOf(W, plot(s)).thirst);
  GT.turfSick = W => kindOf(W, 'green').sick;
  GT.turfWork = W => H.rough[GT.heightOf(W, 'rough')].work;
  GT.turfFun = W => (kindOf(W, 'green').fun || 0) + H.rough[GT.heightOf(W, 'rough')].fun;

  /* ---------- changing it ---------- */
  function put(W, k, v) {
    if (k === 'green') W.cut = v;
    else GT.turf(W).cut[k] = v;
    changed(W);
  }
  function changed(W) {
    if (W === GT.W) GT.applyTurf(W);
    for (const h of W.holes) h.stale = true;
    GT.emit('holes', W);
  }
  // v: a height, or 'auto' to leave it to Morag.
  GT.setHeight = function (W, k, v) {
    const T = GT.turf(W);
    if (!H[k]) return { ok: false, why: 'Nobody mows that.' };
    if (v === 'auto') {
      delete T.mine[k];
      const d = choose(W, k);
      T.why[k] = d.why;
      T.last[k] = GT.S.day;
      if (d.v !== GT.heightOf(W, k)) put(W, k, d.v);
      return { ok: true };
    }
    T.mine[k] = true;
    put(W, k, clamp(Math.round(v) || 0, 0, 2));
    return { ok: true };
  };
  GT.setCut = (W, v) => GT.setHeight(W, 'green', v);
  GT.sowCost = (W, k) => GT.costOf((k === 'green' ? 70 : 110) * Math.max(1, W.holes.length));
  GT.sowWhyNot = function (W, k) {
    if (W.event && W.event.state !== 'done' && W.event.day - GT.S.day <= 3) return 'There is a tournament too soon.';
    return GT.can(GT.sowCost(W, k)) ? null : 'You cannot afford that yet.';
  };
  // k: 'green' or 'fairway'. v: a kind of grass, or 'auto'.
  GT.sow = function (W, k, v) {
    const T = GT.turf(W);
    if (v === 'auto') {
      delete T.mine[k + 'Grass'];
      return { ok: true };
    }
    if (!Object.prototype.hasOwnProperty.call(GRASS, v)) return { ok: false, why: 'Nobody sells that seed.' };
    if (v !== T.grass[k]) {
      const why = GT.sowWhyNot(W, k);
      if (why) return { ok: false, why };
      GT.spend(GT.sowCost(W, k), 'keep');
      T.grass[k] = v;
      changed(W);
    }
    T.mine[k + 'Grass'] = true;
    T.why[k + 'Grass'] = '';
    return { ok: true };
  };

  /* ---------- how Morag decides ---------- */
  const soon = W => {
    const e = W.event;
    if (!e || e.state === 'done' || !GT.EVENTS || e.day - GT.S.day > 3) return null;
    const q = GT.EVENTS.find(o => o.key === e.key);
    return q && q.star >= 3 ? q : null;
  };
  const world = W => W.world && W.world.day && W.world.day - GT.S.day <= 3 && W.world.day - GT.S.day > -4 && W.world.state !== 'done';
  function choose(W, k) {
    const now = GT.heightOf(W, k),
      c = GT.openHoles(W).length ? GT.courseCondition(W) : 1,
      big = soon(W),
      dry = GT.dryness ? GT.dryness(W) : 0;
    const tired = c < (now === 0 ? 0.74 : 0.62);
    if (k === 'rough') {
      if (big && big.star >= 4) return { v: 2, why: 'long, to make the tournament a test', big };
      if (W.stars < 2) return { v: 0, why: 'short, so that beginners find their golf balls' };
      return W.stars >= 4 && c > 0.7 ? { v: 2, why: 'long, as good players like a course that bites' } : { v: 1, why: 'at the usual height, which suits most people' };
    }
    if (big || world(W)) return { v: 2, why: 'short and fast for the tournament', big: big || true };
    if (tired) return { v: 0, why: 'longer until the grass has recovered' };
    if (k === 'fairway') {
      if (dry > (now === 0 ? 0.35 : 0.55) && GT.turfThirst(W, SURF.FAIRWAY) > 0.6) return { v: 0, why: 'longer while the weather is so dry' };
      return W.stars >= 4 && c > (now === 2 ? 0.78 : 0.84) ? { v: 2, why: 'short, as the grass is good enough for it' } : { v: 1, why: 'at the usual height, which suits most people' };
    }
    const by = GT.cutTaste ? GT.cutTaste(W) : 0;
    if (by > 0.025 && c > (now === 2 ? 0.74 : 0.82)) return { v: 2, why: 'short and fast, as many good players come here' };
    if (by < -0.03) return { v: 0, why: 'longer, so that beginners can stop the ball' };
    return { v: 1, why: 'at the usual height, which suits most people' };
  }
  const power = W => GT.greenPower(W) / Math.max(1, GT.openHoles(W).length);
  function morning() {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo) return;
    back(W);
    const T = GT.turf(W);
    if (!GT.openHoles(W).length) return;
    const news = new Map(); // reason: what was changed because of it
    for (const k in NAMES) {
      if (T.mine[k]) continue;
      const d = choose(W, k),
        was = GT.heightOf(W, k);
      T.why[k] = d.why;
      if (d.v === was || (!d.big && T.last[k] !== undefined && S.day - T.last[k] < 4)) continue;
      T.last[k] = S.day;
      put(W, k, d.v);
      news.set(d.why, (news.get(d.why) || []).concat(NAMES[k].toLowerCase()));
    }
    // Finer greens once the club is good enough to keep them.
    if (!T.mine.greenGrass && T.grass.green !== 'bent' && W.biome !== 'desert' && W.stars >= 4 && GT.courseCondition(W) > 0.8 && power(W) > 1.05 && !GT.sowWhyNot(W, 'green') && (GT.free() || S.money > GT.sowCost(W, 'green') * 15)) {
      const cost = GT.sowCost(W, 'green');
      GT.spend(cost, 'keep');
      T.grass.green = 'bent';
      T.why.greenGrass = 'the finest there is, now that good players come';
      changed(W);
      GT.tell(`Morag has sown the greens with bentgrass for ${GT.money(cost)}. It is the finest there is, and good players will notice.`, 'good');
      T.said = S.day;
    } else if (!T.told && GT.openHoles(W).length >= 2) {
      T.told = true;
      T.said = S.day;
      GT.tell(`Morag looks after the grass by herself. She chose ${GRASS[T.grass.fairway].name.toLowerCase()}, as it ${WORDS[W.biome] || WORDS.park}. To change anything, open Club, then Staff.`, 'info');
    } else if (news.size && (S.day - T.said >= 2 || soon(W))) {
      T.said = S.day;
      const L = [...news].slice(0, 2).map(([why, what]) => `${what.join(' and ')} ${why}`);
      GT.tell(`Morag is keeping the ${L.join(', and the ')}.`, 'info');
    }
    if (!T.mine.school) spare(W);
  }
  GT.on('dayStart', morning);

  /* ---------- greenkeepers who learn ---------- */
  const SLOW = 500, // seconds of one kind of work before somebody is most of the way to knowing it well
    MOST = 0.3;
  GT.WORKS = { green: 'greens', fairway: 'fairways', sand: 'bunkers' };
  GT.knack = (s, k) => 1 + MOST * (1 - Math.exp(-((s.did && s.did[k]) || 0) / SLOW));
  GT.practise = function (s, k, dt) {
    if (!s.did) s.did = { green: 0, fairway: 0, sand: 0 };
    s.did[k] = Math.round((s.did[k] + dt) * 100) / 100;
  };
  // What they are best at, once they have done enough of it to be known for it.
  GT.bestAt = function (s) {
    const L = Object.keys(GT.WORKS).sort((a, b) => ((s.did && s.did[b]) || 0) - ((s.did && s.did[a]) || 0)),
      n = (s.did && s.did[L[0]]) || 0;
    return n < 140 ? null : { key: L[0], text: n > 900 ? `A master of ${GT.WORKS[L[0]]}` : n > 400 ? `Very good with ${GT.WORKS[L[0]]}` : `Getting good with ${GT.WORKS[L[0]]}` };
  };
  const AWAY = 2, // days a course takes
    COURSES = 3; // how many there are to go on
  GT.schoolCost = () => GT.costOf(350);
  GT.schoolWhyNot = function (W, s) {
    if (s.kind !== 'green') return 'That course is for greenkeepers.';
    if (s.away) return 'Already away.';
    if ((s.courses || 0) >= COURSES) return 'Has done every course there is.';
    if (W.staff.some(q => q.kind === 'green' && q.away)) return 'Somebody else is away already.';
    if (soon(W) || world(W)) return 'Everybody is needed for the tournament.';
    return GT.can(GT.schoolCost()) ? null : 'You cannot afford that yet.';
  };
  GT.school = function (W, s) {
    const why = GT.schoolWhyNot(W, s);
    if (why) return { ok: false, why };
    GT.spend(GT.schoolCost(), 'wages');
    s.away = { back: GT.S.day + AWAY };
    GT.crew = GT.crew.filter(c => c.staff !== s);
    GT.turf(W).sent = GT.S.day;
    return { ok: true };
  };
  function back(W) {
    for (const s of W.staff) {
      if (s.kind !== 'green' || !s.away || s.away.back > GT.S.day) continue;
      s.away = null;
      s.courses = (s.courses || 0) + 1;
      s.skill = Math.min(0.98, Math.round((s.skill + 0.22 * (1.1 - s.skill)) * 1000) / 1000);
      GT.tell(`${s.name} is back from a greenkeeping course, and works faster and better for it.`, 'good');
    }
  }
  // Send the least skilled one when the grass is good, there is money, and the others can manage.
  function spare(W) {
    const L = W.staff.filter(s => s.kind === 'green' && !s.away),
      n = GT.openHoles(W).length;
    if (L.length < 2 || GT.S.day - GT.turf(W).sent < 7 || GT.courseCondition(W) < 0.78) return;
    if (!GT.free() && GT.S.money < GT.schoolCost() * 20) return;
    const s = L.filter(q => !GT.schoolWhyNot(W, q)).sort((a, b) => a.skill - b.skill)[0];
    if (!s || (GT.greenPower(W) * (L.length - 1)) / L.length < n * 0.8) return;
    if (GT.school(W, s).ok) GT.tell(`Morag has sent ${s.name} on a greenkeeping course for ${GT.money(GT.schoolCost())}. Back in two days.`, 'info');
  }

  /* ---------- saves ---------- */
  GT.goodTurf = function (o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return undefined;
    const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}),
      level = v => (v === 0 || v === 2 ? v : 1),
      kind = v => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(GRASS, v) ? v : 'rye'),
      day = v => (Number.isFinite(v) ? v : -9),
      T = { cut: { fairway: level(obj(o.cut).fairway), rough: level(obj(o.cut).rough) }, grass: { green: kind(obj(o.grass).green), fairway: kind(obj(o.grass).fairway) }, mine: {}, why: {}, last: {}, said: day(o.said), sent: day(o.sent), told: !!o.told };
    for (const k of ['green', 'fairway', 'rough', 'greenGrass', 'fairwayGrass', 'school']) {
      if (obj(o.mine)[k] === true) T.mine[k] = true;
      if (typeof obj(o.why)[k] === 'string') T.why[k] = o.why[k].slice(0, 90);
      if (Number.isFinite(obj(o.last)[k])) T.last[k] = o.last[k];
    }
    return T;
  };
  GT.goodKeeper = function (s) {
    const n = v => (Number.isFinite(v) && v > 0 ? Math.min(v, 1e6) : 0),
      d = s.did && typeof s.did === 'object' ? s.did : null;
    const o = {};
    if (s.away !== undefined) o.away = s.away && Number.isFinite(s.away.back) ? { back: s.away.back } : null;
    if (s.courses !== undefined) o.courses = Math.min(COURSES, Math.floor(n(s.courses)));
    if (s.did !== undefined) o.did = { green: n(d && d.green), fairway: n(d && d.fairway), sand: n(d && d.sand) };
    return o;
  };
})();
