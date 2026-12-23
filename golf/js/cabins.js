/* Cabins to stay in. Guests book up to three weeks ahead, play in the afternoon, eat at the club, sleep, and play again in the morning.
 *
 * W.lodge = { price: a night, no: last number used, stays: [stay] }
 * stay = { id: 'z12', b: number of the cabin, w: who booked, n: people, day: day they come, f: price they were told,
 *          a and b2: 1 once each round is on the tee sheet, who: the people once they have come, in: true once they have paid, moods: [mood] } */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v);
  const AHEAD = 21, // days
    SHEET = 6, // days that the tee sheet runs ahead
    BED = 19; // the hour at which they pay and sit down to dinner
  const box = W => W.lodge || (W.lodge = { price: 0, no: 0, stays: [] });
  const cabins = W => W.builds.filter(b => b.type === 'cabin');
  const kitchen = W => W.builds.find(b => b.type === 'club' && b.lvl > 0) || null;
  GT.cabins = cabins;

  // What a night is worth to people: more for a well-known club with good holes.
  GT.cabinFair = function (W) {
    const L = GT.openHoles(W).filter(h => h.rate),
      fun = L.length ? L.reduce((a, h) => a + h.rate.fun, 0) / L.length : 0;
    return Math.max(10, Math.round(((22 + W.rep * 0.4 + fun * 4.5 + W.stars * 4) * GT.DIFFS[GT.S.diff].pay) / 5) * 5);
  };
  GT.cabinPrice = W => box(W).price || GT.cabinFair(W);
  // How likely it is that a free night is taken on one day of asking. 0 to about 0.12.
  function keen(W, day) {
    const n = GT.openHoles(W).length;
    if (n < 3 || GT.closedOn(W, day) || GT.closedOn(W, day + 1)) return 0;
    const r = GT.cabinPrice(W) / GT.cabinFair(W),
      price = r <= 1 ? 1 + (1 - r) * 0.7 : 1 / (1 + ((r - 1) / 0.2) ** 2),
      end = [5, 6].includes(GT.weekday(day)) ? 1.6 : 1,
      cold = GT.season(day) === 3 ? 0.55 : 1;
    return clamp((0.022 + W.rep / 1500 + Math.min(n, 12) * 0.0018) * price * end * cold, 0, 0.16);
  }
  const free = (W, b, day) => !box(W).stays.some(s => s.b === b.id && s.day === day);
  function book(W, b, day) {
    const B = box(W),
      s = { id: 'z' + ++B.no, b: b.id, w: GT.personName(), n: GT.R.pick([2, 2, 2, 3, 4, 4]), day, f: GT.cabinPrice(W), a: 0, b2: 0, who: null, in: false, moods: [] };
    B.stays.push(s);
    GT.emit('stay', { s, what: 'booked' });
    return s;
  }
  GT.bookCabin = book;
  // Their two rounds go on the tee sheet as soon as it runs that far: one after lunch, one after breakfast.
  function tees(W) {
    for (const s of box(W).stays)
      for (const [k, day, want] of [['a', s.day, 52], ['b2', s.day + 1, 18]]) {
        if (s[k] || day < GT.S.day || day > GT.S.day + SHEET - 1) continue;
        const row = GT.bookTee(W, day, { n: s.n, name: s.w }, want);
        s[k] = 1;
        if (row) row.z = s.id;
      }
  }
  // golfers.js asks who comes for a line of the sheet, and where they set out from: {players, from, bed}.
  GT.cabinGuests = function (W, row) {
    const s = box(W).stays.find(q => q.id === row.z);
    if (!s) return null;
    if (!s.who) {
      s.who = Array.from({ length: s.n }, () => {
        const p = GT.newPerson();
        return { name: p.name, skill: p.skill, reach: p.reach, look: p.look };
      });
      s.who[0].name = s.w;
    }
    const b = cabins(W).find(q => q.id === s.b),
      second = GT.S.day > s.day,
      door = b ? GT.door(b) : null;
    return { players: s.who.map(p => Object.assign({}, p, { stay: s.id, slept: second })), from: second ? door : null, bed: second ? null : door };
  };
  GT.on('arrive', e => {
    if (e.g.slept) GT.feel(e.g, 'slept');
  });
  GT.on('leave', e => {
    const s = e.g.stay && GT.W && GT.W.lodge && GT.W.lodge.stays.find(q => q.id === e.g.stay);
    if (s && (e.g.card || []).length) s.moods.push(Math.round(e.g.mood));
  });

  function drop(W, s) {
    const B = box(W);
    B.stays = B.stays.filter(q => q !== s);
    if (W.sheet) for (const d in W.sheet.days) for (const r of W.sheet.days[d]) if (r.z === s.id && !r.s) r.s = 2;
  }
  // Pulled down, or a tournament has taken the course: those who have not come yet are told.
  function check(W) {
    const here = new Set(cabins(W).map(b => b.id)),
      off = box(W).stays.filter(s => !here.has(s.b) || (!s.in && (GT.closedOn(W, s.day) || GT.closedOn(W, s.day + 1))));
    if (!off.length) return;
    off.forEach(s => drop(W, s));
    W.rep = Math.max(0, W.rep - Math.min(2, off.length * 0.3));
    GT.tell(`${GT.plural(off.length, 'cabin booking')} had to be called off. ${off.length === 1 ? 'They were' : 'They were all'} looking forward to it.`, 'bad');
  }
  GT.on('event', d => {
    if (d && d.state === 'booked' && GT.W && GT.W.lodge) check(GT.W);
  });
  GT.on('dayStart', () => {
    const W = GT.W,
      S = GT.S;
    if (!W || S.demo || (!W.lodge && !cabins(W).length)) return;
    const B = box(W);
    check(W);
    for (const s of B.stays.filter(q => q.day < S.day - 1)) {
      B.stays = B.stays.filter(q => q !== s);
      if (!s.moods.length) continue;
      const mood = s.moods.reduce((a, v) => a + v, 0) / s.moods.length;
      W.rep = clamp(W.rep + (mood >= 68 ? 0.25 : mood < 42 ? -0.3 : 0.05), 0, 100);
      if (mood >= 68 && GT.R() < 0.3) GT.tell(`${s.w} left a note in the cabin: ${GT.R.pick(['“We only came for one night. We have measured for curtains.”', '“Two rounds, one pie, no children. Perfect.”', '“Slept like a log, in a log.”'])}`, 'good');
      if (mood < 42 && GT.R() < 0.5) GT.tell(`${s.w} left a note in the cabin: ${GT.R.pick(['“The bed was the best hole.”', '“We would rather not say.”'])}`, 'bad');
    }
    if (GT.openHoles(W).length >= 3) for (const b of cabins(W)) for (let k = 1; k <= AHEAD; k++) if (free(W, b, S.day + k) && GT.R() < keen(W, S.day + k)) book(W, b, S.day + k);
    tees(W);
  });
  let beat = 0;
  GT.systems.push({
    name: 'cabins',
    reset() {
      beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 1) return;
      beat = 0;
      if (!W.lodge || !W.lodge.stays.length) return;
      if (W.lodge.stays.some(s => !W.builds.some(b => b.id === s.b))) check(W);
      if (GT.S.tod < BED) return;
      const club = kitchen(W);
      for (const s of W.lodge.stays) {
        if (s.in || s.day !== GT.S.day) continue;
        s.in = true;
        GT.earn(s.f, 'stay');
        const b = W.builds.find(q => q.id === s.b);
        if (b) {
          b.cash = (b.cash || 0) + s.f;
          b.day = (b.day || 0) + s.f;
        }
        if (club) GT.earn(Math.round(s.n * GT.stat(club, 'take') * 1.8 * (W.food || 1)), 'food'); // dinner and breakfast
        GT.emit('stay', { s, what: 'in' });
      }
    },
  });

  /* ---------- on the page ---------- */
  // The next two weeks for one cabin: [{day, s}].
  GT.cabinDays = (W, b, n) => Array.from({ length: n || 14 }, (_, k) => ({ day: GT.S.day + k, s: box(W).stays.find(s => s.b === b.id && s.day === GT.S.day + k) || null }));
  GT.cabinWords = function (W) {
    const r = GT.cabinPrice(W) / GT.cabinFair(W);
    return r > 1.5 ? 'Hardly anybody will pay that.' : r > 1.15 ? 'Dear. Fewer people will book.' : r >= 0.85 ? 'About right.' : 'Cheap. They will fill up quickly.';
  };
  GT.setCabinPrice = (W, v) => (box(W).price = clamp(Math.round(v / 5) * 5, 5, 1000));
  // Money for nights in the coming week, and for all that is booked.
  GT.cabinsAhead = (W, days) => (W.lodge ? W.lodge.stays.filter(s => !s.in && s.day < GT.S.day + (days || 99)).reduce((a, s) => a + s.f, 0) : 0);

  /* ---------- from a save ---------- */
  GT.goodLodge = function (o) {
    const out = { price: 0, no: 0, stays: [] },
      num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d);
    if (!o || typeof o !== 'object') return out;
    out.price = num(o.price, 0, 1000, 0);
    out.no = Math.round(num(o.no, 0, 1e7, 0));
    for (const s of (Array.isArray(o.stays) ? o.stays : []).slice(0, 300)) {
      if (!s || typeof s !== 'object' || !/^z\d{1,8}$/.test(s.id) || !Number.isInteger(s.b) || !Number.isInteger(s.day)) continue;
      const n = Math.round(num(s.n, 1, 4, 2));
      out.no = Math.max(out.no, +s.id.slice(1));
      const who = Array.isArray(s.who) && s.who.length === n && s.who.every(p => p && typeof p === 'object' && p.look && typeof p.look === 'object');
      out.stays.push({ id: s.id, b: s.b, w: GT.cleanName(s.w, 40) || 'Somebody', n, day: s.day, f: num(s.f, 0, 1000, 0), a: s.a ? 1 : 0, b2: s.b2 ? 1 : 0, in: s.in === true,
        who: who ? s.who.map(p => ({ name: GT.cleanName(p.name, 40) || 'Somebody', skill: num(p.skill, 0, 1, 0.4), reach: num(p.reach, 0.5, 1.3, 0.9), look: Object.assign({}, p.look) })) : null,
        moods: (Array.isArray(s.moods) ? s.moods : []).filter(v => typeof v === 'number' && isFinite(v)).slice(0, 8) });
    }
    return out;
  };
})();
