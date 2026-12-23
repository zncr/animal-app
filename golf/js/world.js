/* The world championship: what is left to do when a club has everything. The club asks for it, a committee comes to look, and if it likes
 * what it sees there are three weeks or more to get everything ready. Then come four days with the best players in the world.
 *
 * W.world = { state: '' | 'asked' | 'won', look: day the committee comes, day: first day of it, tv: is the television village paid for,
 *             tries, again: first day the club may ask again, said: what the committee said last } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  const ASK = 40000, // asking costs this much, with lunch for the committee
    PURSE = 120000, // paid on the day it is won
    TV = 60000,
    MARK = 78, // points out of 100 the committee wants to see
    STANDS = 4, // grandstands to be asked at all, and to be ready
    ALL = 8,
    DAYS = 4;
  GT.WORLD = { ASK, PURSE, TV, MARK, STANDS, ALL, DAYS };
  const box = W => (W.world = W.world || { state: '', look: 0, day: 0, tv: false, tries: 0, again: 0, said: '' });
  const count = (W, type) => W.builds.filter(b => b.type === type).length;
  const serves = (W, need) => W.builds.filter(b => (GT.BUILDS[b.type].need || []).includes(need) && !(b.type === 'club' && !b.lvl)).length;
  const points = W => GT.clubPoints(W).reduce((a, q) => a + q.have, 0);
  const grass = W => Math.round((GT.openHoles(W).length ? GT.courseCondition(W) : 0) * 100);
  GT.worldShown = W => W.stars >= 4 || GT.free() || !!(W.world && (W.world.state || W.world.tries));

  /* ---------- asking for it ---------- */
  // What a club needs before it can ask: [{key, text, done}].
  GT.worldNeeds = function (W) {
    const n = GT.openHoles(W).length,
      p = points(W);
    return [
      { key: 'stars', text: `Five stars. You have ${W.stars}.`, done: W.stars >= 5 || GT.free() },
      { key: 'holes', text: `18 open holes. You have ${n}.`, done: n >= 18 },
      { key: 'major', text: 'A major that went well.', done: !!GT.S.flags.won || GT.free() },
      { key: 'stands', text: `${STANDS} grandstands. You have ${count(W, 'tribune')}.`, done: count(W, 'tribune') >= STANDS },
      { key: 'points', text: `${MARK} points among the clubs of the country. You have ${p.toFixed(1)}.`, done: p >= MARK },
    ];
  };
  GT.worldWhyNot = function (W) {
    const w = box(W);
    if (w.state) return w.state === 'asked' ? 'The committee is on its way.' : 'It is already yours.';
    if (GT.S.day < w.again) return `The committee will look again in ${GT.plural(w.again - GT.S.day, 'day')}.`;
    const no = GT.worldNeeds(W).find(q => !q.done);
    if (no) return `Needs: ${no.text}`;
    return GT.can(ASK) ? null : 'You cannot afford that yet.';
  };
  GT.askWorld = function (W) {
    const why = GT.worldWhyNot(W);
    if (why) return { ok: false, why };
    const w = box(W);
    GT.spend(ASK, 'event');
    Object.assign(w, { state: 'asked', look: GT.S.day + 5, tries: w.tries + 1 });
    GT.tell(`You have asked for the world championship. The committee comes to look on ${GT.DAYS[GT.weekday(w.look)]}. Have the grass at its best.`, 'good');
    GT.emit('world', w);
    return { ok: true };
  };
  // The committee walks round. It wants what it wanted when it was asked, good grass, and no rubbish.
  function visit(W, w) {
    const g = grass(W),
      p = points(W),
      no = GT.worldNeeds(W).find(q => !q.done && q.key !== 'points'),
      bad = no ? no.text : p < MARK - 2 ? `They gave the club ${p.toFixed(1)} points, and want ${MARK}.` : g < 82 ? `The grass was in ${g}% condition, and they hoped for 82%.` : (W.mess || []).length > 8 ? 'One of them stepped in something on the fourth, and then again on the ninth.' : '';
    if (bad) {
      Object.assign(w, { state: '', again: GT.S.day + 7, said: bad });
      GT.tell(`The committee has said no, this time. ${bad} You can ask again in a week.`, 'bad');
      GT.emit('world', w);
      return;
    }
    let day = GT.S.day + 21;
    while (GT.weekday(day) !== 3 || (W.biome === 'mountain' && GT.season(day) === 3) || (W.event && W.event.state !== 'done' && W.event.day + (W.event.days || 1) > day - 7)) day++;
    Object.assign(w, { state: 'won', day, tv: false, said: '' });
    GT.spend(PURSE, 'event');
    GT.tell(`The world championship is coming here, on ${GT.dateText(day)}. The prize money of ${m(PURSE)} has been paid in. Everything else is under Events.`, 'good');
    GT.emit('world', w);
  }

  /* ---------- getting ready ---------- */
  // [{key, text, done, share}] What has to be ready on the day. share: how much of the preparation it is.
  GT.worldTasks = function (W) {
    const w = box(W),
      s = count(W, 'tribune'),
      loos = serves(W, 'toilet'),
      food = serves(W, 'food'),
      beds = count(W, 'cabin'),
      men = W.staff.filter(q => q.kind === 'marshal').length,
      g = grass(W),
      part = (have, need) => clamp(have / need, 0, 1);
    return [
      { key: 'stands', text: `${ALL} grandstands. You have ${s}.`, done: s >= ALL, share: 3 * part(s, ALL) },
      { key: 'tv', text: w.tv ? 'The television village is up. They have brought their own kettle.' : `A television village, for ${m(TV)}.`, done: w.tv, share: w.tv ? 2 : 0 },
      { key: 'loos', text: `Six places with toilets. You have ${loos}.`, done: loos >= 6, share: part(loos, 6) },
      { key: 'food', text: `Six places to eat. You have ${food}.`, done: food >= 6, share: part(food, 6) },
      { key: 'beds', text: `Four cabins for the champions. You have ${beds}.`, done: beds >= 4, share: part(beds, 4) },
      { key: 'men', text: `Three marshals. You have ${men}.`, done: men >= 3, share: part(men, 3) },
      { key: 'grass', text: `Grass in 88% condition. Yours is ${g}%.`, done: g >= 88, share: 2 * clamp((g - 60) / 28, 0, 1) },
      { key: 'fast', text: W.cut === 2 ? 'Fast greens.' : 'Fast greens. Have them cut short in the last few days.', done: W.cut === 2, share: W.cut === 2 ? 1 : 0 },
    ];
  };
  GT.worldReady = W => GT.worldTasks(W).reduce((a, q) => a + q.share, 0) / 12;
  GT.buyTv = function (W) {
    const w = box(W);
    if (w.state !== 'won' || w.tv) return { ok: false, why: 'There is nothing to put up.' };
    if (!GT.can(TV)) return { ok: false, why: 'You cannot afford that yet.' };
    GT.spend(TV, 'event');
    w.tv = true;
    GT.emit('world', w);
    return { ok: true };
  };
  // The dates are taken from the moment it is won.
  const closed = GT.closedOn;
  const during = (W, d) => !!W.world && W.world.state === 'won' && d >= W.world.day && d < W.world.day + DAYS;
  GT.closedOn = (W, d) => closed(W, d) || during(W, d);
  // Another tournament has to be over in good time.
  GT.worldClash = (W, day, days) => !!W.world && W.world.state === 'won' && day + days > W.world.day - 7;
  // Extra spectators: each grandstand holds some, at any tournament.
  GT.seats = W => count(W, 'tribune');

  const WORD = { 14: 'Two weeks', 7: 'One week', 3: 'Three days', 1: 'One day' };
  GT.on('dayStart', day => {
    const S = GT.S;
    if (S.demo) return;
    for (const W of S.sites) {
      const w = W.world;
      if (!w || !w.state) continue;
      if (W !== GT.W) {
        // It waits until the player is back.
        if (w.state === 'asked' && day >= w.look) w.look = day + 1;
        if (w.state === 'won' && day >= w.day - 8) w.day += 7;
        continue;
      }
      if (w.state === 'asked' && day >= w.look) visit(W, w);
      else if (w.state === 'won') {
        const left = w.day - day;
        if (left <= 7 && left > 0 && (!W.event || W.event.state === 'done')) GT.putOn(W, 'world', w.day);
        if (WORD[left]) {
          const todo = GT.worldTasks(W).filter(q => !q.done);
          GT.tell(`${WORD[left]} until the world championship. ${todo.length ? `Still to do: ${GT.plural(todo.length, 'thing')}. ${todo[0].text}` : 'Everything is ready. Nobody touch anything.'}`, todo.length > 3 ? 'bad' : 'info');
        }
      }
    }
  });
  GT.on('event', d => {
    const W = GT.W,
      e = d && d.e,
      w = W && W.world;
    if (!e || e.key !== 'world' || !w) return;
    if (d.state === 'off') Object.assign(w, { state: '', again: GT.S.day + 14, said: 'It was called off, and they have long memories.' });
    if (d.state !== 'done') return;
    Object.assign(w, { state: '', again: GT.S.day + GT.YEAR, said: '' });
    if (e.mark >= GT.WELL) {
      W.rep = Math.min(100, W.rep + 6);
      const first = !GT.S.flags.world;
      GT.S.flags.world = GT.S.flags.world || GT.S.day + 1;
      GT.tell(`The world championship was a triumph: ${e.mark} out of 100. They would like to come back.`, 'good');
      if (first) GT.emit('event', { e, state: 'world' });
    } else {
      GT.tell(`The world has seen better: ${e.mark} out of 100. ${(GT.worldTasks(W).find(q => !q.done) || { text: 'The grass let us down.' }).text}`, 'bad');
    }
  });
  GT.goodWorld = function (o) {
    if (!o || typeof o !== 'object') return undefined;
    const n = v => (typeof v === 'number' && isFinite(v) ? clamp(Math.round(v), 0, 1e7) : 0);
    return { state: ['asked', 'won'].includes(o.state) ? o.state : '', look: n(o.look), day: n(o.day), tv: !!o.tv, tries: n(o.tries), again: n(o.again), said: GT.cleanName(o.said, 200) || '' };
  };
})();
