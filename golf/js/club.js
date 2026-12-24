/* Running the club: who comes and why, what a hole is worth, reputation and stars, the daily bills, the bank,
 * advertising, members, small rewards along the way, the weekly report, and buying more courses.
 * Everything the player is told here is worked out from the same numbers the game itself uses. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    clamp = GT.clamp,
    m = v => GT.money(v),
    count = n => (Math.round(n * 10) / 10).toLocaleString('en-US');
  GT.CATS.away = GT.CATS.away || 'Your other courses';
  const bestStars = () => GT.S.sites.reduce((a, s) => Math.max(a, s.stars), 1);
  const having = (W, type) => W.builds.filter(b => b.type === type);
  const clubLevel = W => (having(W, 'club')[0] || {}).lvl || 0;
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const upper = s => s[0].toUpperCase() + s.slice(1);
  const live = W => W.event && W.event.state === 'live';

  /* ---------- how good the course is ---------- */
  // Marks out of ten for the open holes. Judging a hole takes a while, so holes that have just changed keep their old marks until
  // the game has looked at them again; nothing here ever waits for that.
  const NONE = { fun: 0, beauty: 0, tough: 0, variety: 0, all: 0 };
  let kept = { key: '', marks: NONE };
  GT.courseMarks = function (W) {
    const L = GT.openHoles(W);
    if (!L.length) return NONE;
    if (L.some(h => !h.rate || h.stale)) {
      let done = L.filter(h => h.rate);
      if (!done.length) {
        GT.rateHole(W, L[0]);
        done = [L[0]];
      }
      return GT.rateCourse({ holes: done.map(h => ({ ...h, stale: false })) });
    }
    const key = `${W.id}.${W.rev}.${L.map(h => h.id + ':' + h.rate.fun.toFixed(3)).join()}`;
    if (key !== kept.key) kept = { key, marks: GT.rateCourse(W) };
    return kept.marks;
  };
  const grassOf = W => (GT.courseCondition ? GT.courseCondition(W) : 0.9);

  /* ---------- what it is worth ---------- */
  const STAR_WORTH = [1, 1.12, 1.32, 1.55, 1.75];
  // What golfers think one hole is worth: good holes, green grass, stars and a good name all add to it.
  GT.feeFair = function (W) {
    const all = GT.courseMarks(W).all,
      name = (0.9 + W.rep / 400) * (1 - 0.06 * (GT.healing ? GT.healing(W) : 0));
    return Math.max(1, (4 + 1.9 * all) * (0.62 + 0.42 * grassOf(W)) * STAR_WORTH[W.stars - 1] * name * GT.DIFFS[GT.S.diff].pay);
  };
  const chargeIn = (W, tod, day) => (GT.feeNow ? GT.feeNow(W, tod, day) : W.fee);
  const worthIn = (W, tod, day) => GT.feeFair(W) * (GT.feeWhen ? GT.feeWhen(tod, day) : 1);
  const verdict = r =>
    r < 0.6
      ? 'They think you have made a mistake, and are not telling you.'
      : r < 0.88
        ? 'Yours is a bargain, and they say so.'
        : r < 1.12
          ? 'Your price seems fair to them.'
          : r < 1.35
            ? 'Yours is dear. Some will stay away.'
            : r < 1.7
              ? 'Far fewer will come, and those who do will grumble.'
              : 'Almost nobody will pay that.';
  // What to say about a price. which: 'week' for weekdays, 'end' for weekends, 'off' for early and late, nothing for this minute.
  const NOON = 12,
    EVENING = 17,
    MONDAY = 0,
    SATURDAY = 5;
  GT.feeWords = function (W, which) {
    if (!GT.openHoles(W).length) return 'Build a hole first. Nobody pays to look at a field.';
    const [tod, day, when] = {
      week: [NOON, MONDAY, ' on a weekday'],
      end: [NOON, SATURDAY, ' at the weekend'],
      off: [EVENING, MONDAY, ' early or late on a weekday'],
    }[which] || [undefined, undefined, ' at the moment'];
    const worth = worthIn(W, tod, day),
      charge = chargeIn(W, tod, day);
    const mine = which === 'off' ? `You charge ${m(charge)} then. ` : '';
    return `Golfers think a hole here is worth about ${m(worth)}${when}. ${mine}${verdict(charge / worth)}`;
  };
  // How many still come at a price, against a fair one.
  const byPrice = r => (r < 1 ? 1 + (1 - r) * 0.6 : 1 / (1 + ((r - 1) / 0.45) ** 2));
  GT.duesFair = W => Math.round((GT.feeFair(W) * 60) / 10) * 10;
  GT.duesWords = function (W) {
    const fair = GT.duesFair(W),
      r = W.dues / fair;
    return (
      `Members think a year here is worth about ${m(fair)}. ` +
      (r < 0.8
        ? 'Yours is cheap.'
        : r < 1.15
          ? 'Yours seems fair.'
          : r < 1.5
            ? 'Yours is dear, so fewer join and some will not renew.'
            : 'Hardly anyone will join at that price.')
    );
  };

  /* ---------- who comes, and why ---------- */
  GT.ADS = [
    { name: 'None', cost: 0, add: 0, line: 'People hear of you from other people.' },
    { name: 'Leaflets', cost: 60, add: 0.12, line: 'Through every letterbox in the valley. Up to one person in eight more will want to come.' },
    { name: 'Local paper', cost: 190, add: 0.22, line: 'Half a page, next to the marrow competition. Up to a fifth more people will want to come.' },
    { name: 'Radio', cost: 480, add: 0.33, line: 'A jingle nobody can stop humming. Up to a third more people will want to come.' },
    {
      name: 'Television',
      cost: 1100,
      add: 0.45,
      line: 'You, in a nice jumper, pointing at a flag. Up to nearly half as many again will want to come.',
    },
  ];
  // How the seasons treat each kind of land: how many times as many people come, and why.
  const YEAR = {
    park: [
      [1, ''],
      [1.15, 'Summer is the best time of year here.'],
      [0.96, ''],
      [0.82, 'Winter is a little quieter, and the mornings are frosty.'],
    ],
    links: [
      [1.04, ''],
      [1.36, 'Everyone wants to be by the sea in summer.'],
      [1.04, ''],
      [0.82, 'Few people like the seaside in winter.'],
    ],
    desert: [
      [1.15, 'Spring is warm but not too hot.'],
      [0.62, 'The summer heat keeps most people away.'],
      [1.12, ''],
      [1.42, 'Winter is the best season in the desert. People come here to get warm.'],
    ],
    mountain: [
      [1.14, 'The snow has gone and people come up to see the flowers.'],
      [1.5, 'Everyone wants to be up a mountain in summer.'],
      [1.2, 'The autumn colours bring people up the mountain.'],
      [0.3, 'Winter snow shuts most of the mountain.'],
    ],
  };
  const yearly = W => YEAR[W.biome][GT.season()][0];
  const WEEK = [0.82, 0.82, 0.88, 0.9, 1.02, 1.4, 1.28];
  const SKY = { sun: 1.06, cloud: 1, rain: 0.6, storm: 0.15, fog: 0.75, frost: 0.45, snow: 0.2 };
  const SKYWORDS = {
    rain: 'The rain keeps people at home.',
    storm: 'Nobody sets out in a thunderstorm.',
    fog: 'It is too foggy to see the first green.',
    frost: 'The ground is frozen, so people wait until it thaws.',
    snow: 'The course is under snow.',
    sun: 'The sun is out.',
  };
  // How the people of a day are spread over its hours, for golf and for the driving range and crazy golf.
  const spread = L => {
    const sum = L.reduce((a, v) => a + v, 0);
    return tod => {
      const i = Math.floor(tod),
        a = L[i - 6] || 0,
        b = L[i - 5] || 0;
      return GT.lerp(a, b, tod - i) / sum;
    };
  };
  const golfHours = spread([0.35, 0.95, 1.35, 1.45, 1.35, 1.15, 1.05, 1.15, 1.2, 1.05, 0.85, 0.55, 0.2, 0, 0]);
  const funHours = spread([0, 0.2, 0.6, 0.9, 1, 1, 1, 1.1, 1.2, 1.2, 1.2, 1.1, 0.7, 0.2, 0]),
    lateHours = spread([0, 0.2, 0.6, 0.8, 0.9, 1, 1, 1, 1.1, 1.1, 1.2, 1.4, 1.5, 1.2, 0.3]),
    afterSchool = spread([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1.2, 1, 0.3, 0, 0]),
    saturday = spread([0, 0, 0.6, 1, 1, 0.8, 0.2, 0, 0, 0, 0, 0, 0, 0, 0]);

  const PEAK = GT.PEAK || [9, 15],
    isPeak = tod => tod >= PEAK[0] && tod < PEAK[1];
  let busyShare = 0; // how much of a day's golf falls in the busy hours
  for (let k = 0; k < 150; k++) if (isPeak(6 + k / 10)) busyShare += golfHours(6 + k / 10) / 10;
  // How many times as many people come today because of the price: in the busy hours, outside them, and over the whole day.
  // A cheaper price early and late brings new people then, and tempts some of the others away from the middle of the day.
  // day: which day, today if left out.
  function priceToday(W, day) {
    const r1 = chargeIn(W, NOON, day) / worthIn(W, NOON, day),
      r2 = chargeIn(W, EVENING, day) / worthIn(W, EVENING, day),
      flat = chargeIn({ ...W, offCut: 0 }, EVENING, day) / worthIn(W, EVENING, day),
      moved = W.offCut ? clamp((1.1 * r1 - r2) * 0.4, 0, 0.3) * byPrice(r1) : 0;
    const peak = byPrice(r1) - moved,
      off = byPrice(r2) + (moved * busyShare) / (1 - busyShare);
    return { peak, off, all: peak * busyShare + off * (1 - busyShare), helps: off / byPrice(flat), now: isPeak(GT.S.tod) ? r1 : r2 };
  }
  // How fast greens are cut suits some and not others, so it depends on how good the people who come here are.
  // Above zero: the people who come here would sooner have fast greens. Below: slow ones.
  GT.cutTaste = function (W) {
    const mean = 0.29 + W.stars * 0.03,
      good = clamp(0.5 - (0.6 - mean) * 1.55, 0.05, 0.5),
      weak = clamp(0.5 + (0.35 - mean) * 1.9, 0.2, 0.7),
      weight = good * 0.38 - weak * 0.13;
    return weight;
  };
  function byCut(W) {
    const v = W.cut === undefined ? 1 : W.cut;
    return v === 1 ? 1 : 1 + (v === 2 ? 1 : -1) * GT.cutTaste(W);
  }

  const CUTWORDS = {
    fast: ['Good players come for the fast greens.', 'The greens are too fast for beginners.'],
    slow: ['Beginners like slow greens.', 'Good players find the greens too slow.'],
  };
  const offPeakWords = busy =>
    busy
      ? 'The cheaper price early and late takes some people out of the busy middle of the day.'
      : GT.isWeekend()
        ? 'The cheaper price at this hour brings more people in.'
        : `The cheaper ${GT.S.tod < 12 ? 'morning' : 'evening'} price brings people in ${GT.S.tod < 12 ? 'before' : 'after'} work.`;

  // Straight holes with nothing on them. Each counts from 0 (plenty to think about) to 1 (a mown field with a flag in it).
  const DULL = 0.85,
    DULLEST = 0.4; // however dull the holes are, this share of the people still come
  const dullness = h => (h.rate && h.rate.interest !== undefined ? clamp((4.5 - h.rate.interest) / 1.5, 0, 1) : 0);
  GT.dullHoles = function (W) {
    const L = GT.openHoles(W).map(h => ({ h, v: dullness(h) })),
      dull = L.filter(q => q.v > 0.3).sort((x, y) => y.v - x.v);
    return { n: dull.length, worst: dull.length ? dull[0].h.name : '', share: L.length ? L.reduce((t, q) => t + q.v, 0) / L.length : 0 };
  };

  // Every reason that makes more or fewer golfers come today. by: how many times as many, 1 is no difference.
  function reasons(W) {
    const S = GT.S,
      n = GT.openHoles(W).length,
      marks = GT.courseMarks(W),
      dull = GT.dullHoles(W),
      price = priceToday(W),
      g = grassOf(W),
      sky = GT.sky,
      season = GT.season(),
      day = GT.weekday(),
      out = [];
    // least: how big a difference it has to make before it is worth saying.
    const add = (key, by, up, down, least = 0.05) => out.push({ key, by, up, down, least });
    add(
      'holes',
      (n / 9) ** 0.68,
      n === 18 ? 'A full eighteen holes is worth a long drive.' : `${upper(GT.plural(n, 'hole'))} makes a proper outing.`,
      n === 1 ? 'There is only one hole to play.' : `There are only ${n} holes to play.`,
    );
    add(
      'rep',
      0.65 + W.rep * 0.008,
      'People speak well of the club.',
      W.rep < 30 ? 'Few people have heard of the club, or anything good about it.' : 'The club is not well known yet.',
    );
    add('star', 1 + (W.stars - 1) * 0.04, `${GT.plural(W.stars, 'star')} look good on the sign.`, '');
    add(
      'marks',
      0.62 + marks.all * 0.075,
      'The holes are fun to play.',
      dull.n ? '' : marks.beauty < 4 ? 'The holes are plain to look at and to play.' : 'The holes are not much fun to play.',
    );
    add(
      'dull',
      Math.max(DULLEST, 1 - DULL * dull.share),
      '',
      `${dull.n === n ? (n === 1 ? 'The hole is' : 'All your holes are') : dull.n === 1 ? `${dull.worst} is` : `${dull.n} of your ${n} holes are`} dull, and people go elsewhere. Bends, bunkers, water or trees would help.${dull.n > 1 ? ` Start with ${dull.worst}.` : ''}`,
      dull.n ? 0.05 : 99,
    );
    // The arrow and the words are about the price being charged at this minute. crowd() counts the whole day.
    const busy = isPeak(S.tod),
      when = busy ? '' : S.tod < 12 ? ' this early in the day' : ' this late in the day',
      charge = m(chargeIn(W)),
      worth = `They think it is worth about ${m(worthIn(W))}.`;
    add('price', byPrice(price.now), `${charge} a hole is a bargain${when}. ${worth}`, `${charge} a hole is dear${when}. ${worth}`, 0.09);
    if (W.offCut && price.helps > 1.05) out.push({ key: 'offpeak', by: 1, up: offPeakWords(busy), weight: Math.log(price.helps) });
    add('cut', byCut(W), ...(W.cut === 2 ? CUTWORDS.fast : CUTWORDS.slow), 0.025);
    add('grass', 0.68 + g * 0.35, 'The grass is in lovely condition.', 'The grass is in a poor state.');
    const sore = GT.healing ? GT.healing(W) : 0;
    if (sore) add('tined', 1 - 0.09 * sore, '', 'The greens are bumpy from being aerated.', 0.03);
    const hot = sky.temp > 32 ? 0.85 : 1;
    add(
      'sky',
      (SKY[sky.kind] || 1) * hot,
      SKYWORDS.sun,
      hot < 1 && (SKY[sky.kind] || 1) >= 1 ? 'It is too hot for a long walk.' : SKYWORDS[sky.kind] || 'The weather is not helping.',
    );
    const today = GT.todaysWeather ? GT.todaysWeather(W) : {},
      thaw = today.kind === 'frost' && sky.kind !== 'frost' && S.tod < today.to + 3.5;
    add('thaw', thaw ? 1.3 : 1, 'The frost has gone and the late starters are arriving.', '');
    add(
      'wind',
      sky.wind > 20 ? 0.72 : sky.wind > 15 ? 0.92 : 1,
      '',
      sky.wind > 20 ? 'It is blowing a gale out there.' : 'The strong wind puts some people off.',
    );
    add('season', ...YEAR[W.biome][season].flatMap((v, i) => (i ? [v, v] : [v])));
    add('week', WEEK[day], `It is ${GT.DAYS[day]}, and people are off work.`, `It is ${GT.DAYS[day]}, and most people are at work.`);
    if (W.buzz) add('ads', 1 + W.buzz, 'The advertising is working.', '');
    if (W.hype) add('hype', 1 + W.hype, 'People are still talking about what went on here.', '');
    const towns = GT.townPull ? GT.townPull(W) : { by: 1 },
      posters = GT.posterPull ? GT.posterPull(W) : { by: 1, names: [] };
    add('towns', towns.by, `${towns.name} is growing, and so is the number of golfers.`, '', 0.03);
    const place = GT.placePull ? GT.placePull(W) : { by: 1 };
    add('place', place.by, `${place.near} is close by, so people find you easily.`, 'It is a long drive from most of the towns.', 0.02);
    if (posters.names.length) add('posters', posters.by, `Your posters in ${posters.names[0]}${posters.names.length > 1 ? ' and elsewhere' : ''} are working.`, '', 0.01);
    if (GT.kidReasons) for (const q of GT.kidReasons(W)) add(q.key, q.by, q.up, '', q.least);
    if (GT.clientReasons) for (const q of GT.clientReasons(W)) { add(q.key, q.by, q.up, '', q.least); if (q.none) out.push({ key: q.key + '0', by: 0.999, up: '', down: q.none, weight: 0.03 }); }
    const near = GT.rivalPull && GT.rivalPull(W); // people compare the club with its neighbours (rivals.js)
    if (near) add('rivals', near.by, near.up, near.down, 0.01);
    if (S.day < 3 && !W.made) add('new', 1.3, 'The neighbours are curious about the new place.', '');
    return out;
  }
  const EXTRA = {
    putt: 'The practice green brings a few more golfers.',
    school: 'The golf school turns beginners into golfers.',
    cafe: 'People come back for lunch at the halfway house.',
  };

  // The room for cars. Members have their own spaces.
  GT.carRoom = W => 60 + clubLevel(W) * 30 + having(W, 'park').length * 40;

  let was = { key: '', at: -9 },
    now = null;
  // The whole day's crowd as things stand, worked out again when something changes or a second has gone by.
  function crowd(W) {
    const S = GT.S,
      key = [W.id, chargeIn(W), W.fee, W.feeEnd, W.offCut, W.cut, W.ads, W.dues, W.stars, W.rev, GT.openHoles(W).length, live(W), W.fete ? W.fete.days.length : 0].join();
    if (now && was.key === key && S.played - was.at < 1 && S.played >= was.at) return now;
    was = { key, at: S.played };
    const none = { golf: 0, member: 0, range: 0, family: 0, junior: 0, sim: 0, lost: 0, marks: 0, why: [] };
    if (live(W)) return (now = { ...none, why: [{ text: `The course is closed to visitors for the ${W.event.name.toLowerCase()}.`, up: false }] });
    const shut = GT.closedOn(W, S.day), // a grand wedding has the course, but not the range
      party = GT.partyCrowd ? GT.partyCrowd(W, S.day) : 1,
      n = shut ? 0 : GT.openHoles(W).length,
      why = n ? reasons(W) : [],
      price = n ? priceToday(W) : { peak: 1, off: 1, all: 1 },
      by = why.reduce((a, q) => (q.key === 'price' ? a : a * q.by), price.all),
      of = key => (why.find(q => q.key === key) || { by: 1 }).by;
    const diff = GT.DIFFS[S.diff].crowd,
      extra = Object.keys(EXTRA).reduce(
        (a, t) =>
          a +
          having(W, t)
            .slice(0, 1)
            .reduce((x, b) => x + GT.stat(b, 'pull'), 0),
        0,
      );
    const mild = Math.min(1.2, of('sky') * of('wind') * of('season') * price.all),
      pros = n && GT.proDraw ? GT.proDraw(W) * mild * diff : 0,
      marks = n && GT.markDraw ? GT.markDraw(W) * mild * diff : 0; // people who come to see a landmark
    const golf = n ? ((82 * by + extra * mild) * diff + pros + marks) * party : 0;
    // The driving range and crazy golf live off the club's name, the weather and the weekend, but not off the holes.
    const sky = SKY[GT.sky.kind] || 1,
      fun = (0.7 + W.rep * 0.008) * WEEK[GT.weekday()] * (1 + (W.buzz || 0) + (W.hype || 0)) * diff;
    const pull = type => having(W, type).reduce((a, b, i) => a + GT.stat(b, 'pull') * 0.4 ** i, 0);
    const range = pull('range') * fun * Math.max(0.55, sky) * (0.5 + yearly(W) / 2),
      family = (pull('crazy') + pull('play')) * fun * sky * yearly(W),
      junior = pull('academy') * (0.8 + W.rep * 0.004) * Math.max(0.4, Math.min(1, sky)) * diff,
      // Rain and winter send people indoors.
      sim = pull('sims') * fun * clamp(1.7 - sky * 0.7, 0.9, 1.6) * clamp(1.6 - yearly(W) * 0.6, 0.85, 1.4);
    const room = GT.carRoom(W),
      all = golf + range + family + sim,
      fit = all > room ? room / all : 1;
    const member = n ? W.members.reduce((a, q) => a + 0.12 + q.mood * 0.0032, 0) * Math.sqrt(Math.min(1, sky)) : 0;
    return (now = {
      golf: golf * fit,
      range: range * fit,
      family: family * fit,
      sim: sim * fit,
      junior, // their parents drop them at the gate
      member,
      busy: price.peak / price.all,
      quiet: price.off / price.all,
      lost: all - all * fit,
      marks: marks * fit,
      why: (shut ? [{ text: 'The course is closed for a wedding.', up: false }] : tellWhy(W, why, all - all * fit, n, pros * fit, golf * fit)).concat(n && GT.markWhy ? GT.markWhy(W, marks * fit) : [], party < 1 && party > 0 ? [{ text: 'There is a wedding here today, so fewer people come to play.', up: false }] : party > 1 ? [{ text: 'It is a charity day, and people like to help.', up: true }] : []),
    });
  }
  function tellWhy(W, why, lost, n, pros, golf) {
    if (!n) return [{ text: W.holes.length ? 'No hole is open.' : 'There is no hole to play yet.', up: false }];
    const out = why
      .filter(q => q.key !== 'rivals')
      .map(q => ({ text: q.by >= 1 ? q.up : q.down, up: q.by >= 1, big: q.weight || Math.abs(Math.log(q.by)), least: q.least || 0 }))
      .filter(q => q.big > q.least && q.text)
      .sort((a, b) => b.big - a.big)
      .slice(0, 7)
      .map(q => ({ text: q.text, up: q.up }));
    const people = n => GT.plural(Math.round(n), 'person', 'people');
    if (Math.round(lost) > 0) {
      const go = Math.round(lost) === 1 ? 'turns round and goes' : 'turn round and go';
      out.unshift({ text: `The car park is full. About ${people(lost)} a day ${go} home.`, up: false });
    }
    const short = W.noTee || 0;
    if (short > 5 && short > golf * 0.12) {
      const ads = W.ads ? ' In the busy hours advertising cannot help.' : '';
      out.unshift({ text: `About ${people(short)} a day ring up and find no tee time left. More holes would fit them in.${ads}`, up: false });
    }
    if (Math.round(pros) > 0) {
      const one = W.staff.filter(s => s.kind === 'pro').length === 1;
      out.push({ text: `Your golf ${one ? 'pro brings' : 'pros bring'} in about ${people(pros)} a day.`, up: true });
    }
    for (const t in EXTRA) if (having(W, t).length) out.push({ text: EXTRA[t], up: true });
    const near = why.find(q => q.key === 'rivals'); // a small reason, so it would never be among the biggest
    if (near && Math.abs(Math.log(near.by)) > near.least && (near.by >= 1 ? near.up : near.down)) out.push({ text: near.by >= 1 ? near.up : near.down, up: near.by >= 1 });
    return out;
  }
  GT.demandWhy = W => crowd(W).why;
  /* A day that has not come yet, for the tee sheet (tees.js): how many golfers and members would like to play, what share of them the
   * forecast will keep at home, and how much busier or quieter the price makes the middle of the day. */
  const PASSING = new Set(['sky', 'wind', 'thaw', 'season', 'week', 'price', 'new', 'offpeak']); // these belong to one day only
  const GUESS = { rain: 0.8, storm: 0.55, fog: 0.9, frost: 0.9, snow: 0.3 };
  GT.closedOn = (W, day) => !!W.event && W.event.state !== 'done' && day >= W.event.day && day < W.event.day + (W.event.days || 1);
  GT.golfOn = function (W, day) {
    const n = GT.openHoles(W).length,
      none = { golf: 0, member: 0, sky: 1, busy: 1, quiet: 1 };
    if (!n || GT.closedOn(W, day)) return none;
    const price = priceToday(W, day),
      always = reasons(W).reduce((a, q) => (PASSING.has(q.key) ? a : a * q.by), 1),
      own = YEAR[W.biome][GT.season(day)][0] * WEEK[GT.weekday(day)] * price.all,
      diff = GT.DIFFS[GT.S.diff].crowd,
      extra = Object.keys(EXTRA).reduce((a, t) => a + (having(W, t).length ? GT.stat(having(W, t)[0], 'pull') : 0), 0),
      pros = (GT.proDraw ? GT.proDraw(W) : 0) + (GT.markDraw ? GT.markDraw(W) : 0),
      seen = GT.forecast && day > GT.S.day ? GT.forecast(day - GT.S.day).find(q => q.day === day) : null;
    const now = crowd(W),
      fit = now.golf + now.range + now.family > 0 ? 1 - now.lost / (now.golf + now.range + now.family + now.lost) : 1;
    return {
      golf: (82 * always * own + (extra + pros) * Math.min(1.2, own)) * diff * fit,
      member: W.members.reduce((a, q) => a + 0.12 + q.mood * 0.0032, 0),
      sky: seen ? GUESS[seen.kind] || 1 : 1,
      busy: price.peak / price.all,
      quiet: price.off / price.all,
    };
  };
  // How good a day it is for golf wherever you are: the time of year, the day of the week and the weather.
  GT.dayPull = (W, day) => YEAR[W.biome][GT.season(day)][0] * WEEK[GT.weekday(day)] * (GUESS[GT.todaysWeather ? GT.todaysWeather(W).kind : 'sun'] || 1);
  // What share of the people who mean to come are not put off by the weather at this minute.
  GT.skyNow = function () {
    const k = GT.sky;
    return Math.min(1, (SKY[k.kind] || 1) * (k.temp > 32 ? 0.85 : 1) * (k.wind > 20 ? 0.72 : k.wind > 15 ? 0.92 : 1));
  };
  // When in the day people like to play. Hours of the clock in, people for every hour out, for one person a day.
  GT.golfAt = (tod, q) => golfHours(tod) * (isPeak(tod) ? q.busy : q.quiet);
  // Who wanted a round today and who got one. The difference is people for whom there was no tee time.
  const LAST = 17; // after this hour few are let out anyway, so they are not counted
  let asked = 0,
    came = 0;
  function countCallers(W, secs) {
    if (GT.S.tod < LAST) asked += (GT.demand(W).golf * (GT.walkIns ? GT.walkIns(W).golf : 1) * secs * (GT.SHUT - GT.OPEN) * (GT.pace || 1)) / GT.DAY;
  }
  GT.on('arrive', e => {
    if (e.g.kind !== 'visitor') return;
    came++;
    if (e.g.group && e.g.group.row) asked++;
  });
  GT.on('dayEnd', () => {
    const W = GT.W;
    const short = Math.max(0, asked - came) + (GT.turnedDown ? GT.turnedDown(W) : 0);
    if (asked) W.noTee = Math.round(GT.lerp(W.noTee === undefined ? short : W.noTee, short, 0.5) * 10) / 10;
    asked = came = 0;
  });
  // People a day, as things stand now.
  GT.crowdToday = W => {
    const c = crowd(W);
    return { golf: c.golf, member: c.member, range: c.range, family: c.family, junior: c.junior, sim: c.sim, lost: c.lost, marks: c.marks };
  };
  // People an hour at this moment.
  GT.demand = function (W) {
    const c = crowd(W),
      t = GT.S.tod,
      late = having(W, 'range').some(b => b.lvl >= 2),
      g = golfHours(t);
    return {
      golf: c.golf * g * (isPeak(t) ? c.busy : c.quiet) || 0,
      member: c.member * g,
      range: c.range * (late ? lateHours : funHours)(t),
      family: c.family * funHours(t),
      junior: c.junior * (GT.weekday() < 5 ? afterSchool : saturday)(t),
      sim: c.sim * lateHours(t),
    };
  };

  /* ---------- what people take home ---------- */
  // thoughts.js counts why moods rose and fell each day, by reason. These are the same reasons in the words of the weekly report.
  const LOVED = {
    'The views': 'view treesNice waterNice',
    'The flower beds': 'bloom',
    'Holes that are fun to play': 'funGood',
    'The state of the grass': 'turfGood',
    'Greens mown that morning': 'freshCut',
    'A tee that suits them': 'frontTee backTee',
    'Greens with proper slopes': 'fineGreen',
    'The fast greens': 'fastUp',
    'The slow, forgiving greens': 'slowUp',
    'Getting a round so cheaply': 'bargain',
    'A fair price': 'fairPrice',
    'The food': 'fed cheapFood',
    'A drink when they wanted one': 'watered pint',
    'A toilet where they needed one': 'relieved',
    'Somewhere to sit down': 'rested benchWait',
    'The drinks cart': 'cart',
    'The sunshine': 'sunny',
    'Seeing animals': 'beast',
    'The buggies': 'buggy',
    'Trolleys to hire': 'trolley',
    'The pro shop': 'shop found newClubs',
    'The golf lessons': 'lesson schoolFun taught legend',
    'Treats from you': 'treatDrink treatBalls refund',
    'Being members here': 'homeClub',
    'Playing the owner': 'beatOwner halvedOwner lostOwner',
    'Being remembered as a regular': 'pal',
    'A night in a cabin': 'slept',
    'Lunch with their society': 'lunch',
    'Teeing off on time': 'onTime',
    'Friendly staff': 'staffNice',
    'The crazy golf': 'crazy',
    'The adventure playground': 'playFun',
    'A course that suits them': 'justRight realTest smooth',
    'The driving range': 'rangeFun bays',
    'The junior academy': 'juniorFun',
    'The golf simulators': 'simFun',
    'The practice green': 'warm',
    'The fountain': 'fount',
    'The statue': 'statue',
    'The landmarks': 'seePhone seeOak seeArch seeMill seeBalloon seeLight seeCastle seeFalls markHole',
    'The paths': 'nicePath',
    'Playing well': 'ace eagle birdie goodHole par record close longPutt drive',
  };
  const MOANED = {
    'Holes with nothing to look at': 'ugly',
    'Dull holes': 'dull',
    'Grumpy staff': 'staffRude',
    'Holes that are too hard for them': 'tooHard beyondUs',
    'Holes that are too easy': 'tooEasy tooSoft',
    'Bunkers they could not get out of': 'potted',
    'Worn out grass': 'turfBad turfAwful',
    'Greens full of little holes': 'tined',
    'Fungus on the greens': 'fungus',
    'Greens too fast for them': 'fastDown',
    'Greens too slow for them': 'slowDown',
    'The price of a lesson': 'lessonDear',
    'The prices in the shop': 'shopDear',
    'Nothing they wanted in the shop': 'shopNothing',
    'No free bay at the driving range': 'noBay',
    'Arriving too late to play': 'tooLate',
    'Being sent home': 'sentHome',
    'The green fee': 'dear robbery tooDear',
    'Greens that are too wild': 'wildGreen',
    'The price of the food': 'dearFood noFood',
    'Waiting for the group in front': 'wait waitLong waitedOut slowAhead',
    'Being turned away because the course was full': 'full',
    'Coming when no hole was open': 'noHoles',
    'Long lines for food and drink': 'lineFood leftLine',
    'Long lines for the toilets': 'lineLoo leftLoo',
    'Being hungry with nowhere to eat': 'peckish starving',
    'Being thirsty with nothing to drink': 'thirsty parched',
    'Needing a toilet and not finding one': 'needLoo desperate',
    'Tired legs and nowhere to sit': 'tired worn',
    'Carrying a heavy bag': 'heavyBag',
    'Long walks between holes': 'longWalk',
    'No paths between the holes': 'noPath',
    'Water with no dry way across': 'noWay island wade moat',
    'The weather': 'rain storm cold fog hot windy',
    'Goose mess and gopher holes': 'poo gopher',
    'Balls flying in from the next hole': 'fore',
    'Holes closed while they were playing': 'holeGone holeShut shopGone',
    'Playing badly': 'badHole awful pickUp missed duff splash out sand ouch',
  };
  const word = {};
  for (const [side, L] of [
    ['up', LOVED],
    ['down', MOANED],
  ])
    for (const t in L) for (const k of L[t].split(' ')) word[k] = [side, t];
  // Thoughts about how the greens are cut. Weak players fear fast greens and good players are bored by slow ones.
  const CUT = {
    fastUp: [4, 'Greens like glass. Somebody here takes this seriously.', 'Quick, true greens. I had to think, and I had brought a thought.'],
    fastDown: [-4, 'I tapped my putt on {hole} and it left the county.', 'These greens are so fast my ball had time to come back.'],
    slowUp: [3, 'You can hit a putt here and still catch up with it.', 'The greens on this course are very forgiving. They have met me.'],
    slowDown: [-3, 'I have putted on quicker carpets.', 'You need a full swing to reach the hole on these greens.'],
  };
  if (GT.THOUGHTS) {
    for (const key in CUT) GT.THOUGHTS[key] = { key, kind: 'grass', d: CUT[key][0], rest: 9999, lines: CUT[key].slice(1), last: -1 };
  }
  function feelCut(W) {
    if (!GT.feel || !(W.cut === 0 || W.cut === 2)) return;
    for (const g of GT.golfers || []) {
      if (!g.card || !g.card.length || (g.skill >= 0.35 && g.skill <= 0.6)) continue;
      const h = W.holes.find(q => q.id === g.card[0].id);
      GT.feel(g, (W.cut === 2 ? 'fast' : 'slow') + (g.skill > 0.6 === (W.cut === 2) ? 'Up' : 'Down'), undefined, { hole: h ? h.name : 'the first' });
    }
  }

  // True, but nothing the player can do much about, so these come lower down the list.
  const LUCK = new Set(['The weather', 'The sunshine', 'Playing well', 'Playing badly']);
  GT.reasonOf = key => word[key] || null;
  GT.isLuck = title => LUCK.has(title);
  GT.isReason = title => title in LOVED || title in MOANED;
  const weekOf = W => W.week || (W.week = { n: 0, mood: 0, up: {}, down: {} }),
    dayOf = W => W.now || (W.now = { n: 0, mood: 0, off: 0 });
  function noteCauses(W) {
    const k = weekOf(W);
    for (const key in GT.causes || {}) {
      const w = word[key],
        c = GT.causes[key];
      if (!w) continue;
      const q = k[w[0]][w[1]] || (k[w[0]][w[1]] = { n: 0, by: 0 });
      q.n += c.n;
      q.by += Math.abs(c.sum) * (LUCK.has(w[1]) ? 0.4 : 1);
    }
  }
  // What people have grumbled about this week, today included, worst first: [{what, n: how often, by: how much it spoiled}].
  GT.moans = function (W) {
    const sum = {},
      add = (what, n, by) => {
        const q = sum[what] || (sum[what] = { what, n: 0, by: 0 });
        q.n += n;
        q.by += by;
      };
    for (const [what, q] of Object.entries(weekOf(W).down)) add(what, q.n, q.by);
    for (const key in GT.causes || {}) {
      const w = word[key];
      if (w && w[0] === 'down' && !LUCK.has(w[1])) add(w[1], GT.causes[key].n, Math.abs(GT.causes[key].sum));
    }
    return Object.values(sum)
      .filter(q => !LUCK.has(q.what))
      .sort((a, b) => b.by - a.by);
  };
  const said = o =>
    Object.entries(o)
      .filter(q => q[1].n > 1 && q[1].by > 5)
      .sort((a, b) => b[1].by - a[1].by)
      .slice(0, 4)
      .map(([t, q]) => `${t} (${count(q.n)} times)`);

  // How a mood is retold: a happy visit sounds better by the time it reaches the village, and a poor one worse.
  const retold = mood => clamp(50 + (mood - 50) * 1.65, 0, 100);
  const WEIGHT = { visitor: 1, member: 0.6, range: 0.2, family: 0.2, junior: 0.2, sim: 0.2 };
  function goodbye(W, g) {
    const w = WEIGHT[g.kind];
    if (!w || !W) return;
    const mood = clamp(g.mood || 0, 0, 100),
      t = dayOf(W),
      k = weekOf(W),
      stayed = (g.card && g.card.length) || g.spent > 0;
    if (stayed) {
      W.stats.visitors++;
      if (GT.isHappy(mood)) W.stats.happy = (W.stats.happy || 0) + 1;
      if (g.card && g.card.length) W.stats.rounds++;
      t.n++;
      t.mood += mood;
      k.n++;
      k.mood += mood;
    } else t.off = (t.off || 0) + 1;
    // The name of the club drifts towards what people say. With few visitors the word spreads slowly.
    const to = retold(mood);
    W.rep = clamp(W.rep + ((to - W.rep) * w) / (38 * Math.max(26, W.usual || 0)), 0, 100);
    if (g.kind === 'member') memberHome(W, g, mood);
    else if (g.kind === 'visitor' && stayed) maybeJoin(W, g, mood);
  }
  GT.on('leave', e => goodbye(GT.W, e.g));

  /* ---------- stars ---------- */
  // holes, reputation, visitors so far, clubhouse level, condition of the grass, marks for the holes, members, a tournament held.
  const NEEDS = [
    null,
    null,
    { holes: 5, rep: 35, visitors: 650, club: 1, grass: 55 },
    { holes: 9, rep: 52, visitors: 2800, club: 1, grass: 60, marks: 4.7, members: 15, event: 'cup', other: 1 },
    { holes: 14, rep: 64, visitors: 7000, club: 2, grass: 66, marks: 5, members: 40, event: 'county', other: 2 },
    { holes: 18, rep: 72, visitors: 18000, club: 3, grass: 74, marks: 5.4, members: 90, event: 'national', other: 3 },
  ];
  const OTHER = ['range', 'crazy', 'academy', 'sims', 'shop', 'school', 'cafe', 'buggy', 'trolley'];
  GT.starList = function (W) {
    const N = NEEDS[W.stars + 1];
    if (!N) return [];
    const out = [],
      add = (key, text, have, need) => out.push({ key, text, have, need, done: have >= need });
    const holes = GT.openHoles(W).length,
      marks = GT.courseMarks(W).all,
      club = clubLevel(W),
      g = Math.round(grassOf(W) * 100),
      ev = N.event && GT.EVENTS && GT.EVENTS.find(e => e.key === N.event);
    add('holes', `${N.holes} holes open. You have ${holes}.`, holes, N.holes);
    add('rep', `A reputation of ${N.rep}. Yours is ${Math.floor(W.rep)}.`, Math.floor(W.rep), N.rep);
    add('visitors', `${count(N.visitors)} visitors in all, and happy ones count twice. So far ${count(GT.starVisitors(W))}.`, GT.starVisitors(W), N.visitors);
    add('club', `${['', 'A proper clubhouse instead of the shed.', 'The clubhouse made into a pavilion.', 'A grand clubhouse.'][N.club]}`, club, N.club);
    add('grass', `Grass in ${N.grass}% condition. Yours is ${holes ? g : 0}%.`, holes ? g : 0, N.grass);
    if (N.marks)
      add(
        'marks',
        `Holes worth ${N.marks.toFixed(1)} out of 10 taken together. Yours get ${marks.toFixed(1)}.`,
        Math.round(marks * 10) / 10,
        N.marks,
      );
    if (N.members) add('members', `${N.members} members. You have ${W.members.length}.`, W.members.length, N.members);
    if (N.other) {
      const n = OTHER.filter(t => having(W, t).length).length;
      if (N.other === 1) add('other', 'One extra: a pro shop, trolley hire, driving range, crazy golf or buggy shed.', n, 1);
      else
        add('other', `${N.other} different extras, such as a pro shop, trolley hire, driving range or golf school. You have ${n}.`, n, N.other);
    }
    if (ev) {
      const n = (W.held && W.held[N.event] && W.held[N.event].n) || 0;
      add('event', `A ${ev.name.toLowerCase()} held here.`, n, 1);
    }
    return out;
  };
  // The tournament the next star asks for, if any.
  GT.starEvent = W => (NEEDS[W.stars + 1] || {}).event || null;
  // What a star opens up, as a list of names.
  GT.unlocks = function (star) {
    const out = [];
    for (const k in GT.BUILDS)
      GT.BUILDS[k].star.forEach((s, i) => {
        if (s === star) out.push((i ? GT.BUILDS[k].names[i] : GT.BUILDS[k].name).toLowerCase());
      });
    for (const k in GT.STAFF) if (GT.STAFF[k].star === star) out.push(GT.STAFF[k].name.toLowerCase());
    for (const e of GT.EVENTS || []) if (e.star === star) out.push('the ' + e.name.toLowerCase().replace(/^the /, ''));
    return out;
  };
  function checkStar(W) {
    const L = GT.starList(W);
    if (!L.length || L.some(q => !q.done)) return;
    W.stars++;
    W.rep = Math.min(100, W.rep + 2);
    const got = GT.unlocks(W.stars),
      which = { 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth and last' }[W.stars];
    GT.tell(`The ${which} star for ${W.name}.${got.length ? ` You can now have: ${list(got)}.` : ''}`, 'good');
    if (W.stars === 2) GT.tell('People who enjoy a visit may now ask to become members.', 'info');
    if (W.stars === 3 && GT.S.sites.length === 1 && !GT.lots) GT.tell('Estate agents have started ringing. You can buy a second course.', 'info');
    if (W.stars === 5) GT.tell('Only one thing is left to do: host the major, and host it well.', 'info');
    GT.emit('star', { W, stars: W.stars });
  }

  /* ---------- small rewards on the way ---------- */
  // One is announced as it is reached. The gift is money from someone who is pleased with you. They stand roughly in the order they
  // can be reached. star: the rating a side goal needs before it makes sense. show: how far along it is, in words.
  const G = (key, text, need, gift, who, have) => ({ key, text, need, gift, who, have, star: 0, show: null });
  const side = (star, goal, show) => Object.assign(goal, { star, show });
  // What customers have paid today. Money from the bank, from gifts or from selling things does not count.
  const NOT_TAKINGS = { loan: 1, other: 1, perks: 1, build: 1, land: 1 };
  const takings = () => Object.entries(GT.S.today).reduce((a, [k, v]) => a + (NOT_TAKINGS[k] ? 0 : Math.max(0, v)), 0);
  const stat = key => W => W.stats[key] || 0;
  const handicap = () => (GT.handicap ? GT.handicap() : 99);
  const GOALS = [
    G('h3', 'Open 3 holes', 3, 200, 'The village shop', W => GT.openHoles(W).length),
    G('v25', 'Have 25 visitors in one day', 25, 200, 'The bus company', W => dayOf(W).n),
    G('fun6', 'Build a hole with 6.5 out of 10', 6.5, 250, 'A golf magazine', W => topFun(W)),
    G('t1', 'Take $1,000 in one day', 1000, 300, 'Your bank manager', takings),
    G('h6', 'Open 6 holes', 6, 4000, 'The county golf fund', W => GT.openHoles(W).length),
    G('rep30', 'A reputation of 30', 30, 300, 'The parish council', W => Math.floor(W.rep)),
    side(
      1,
      G('ace', 'See a hole in one', 1, 300, 'The insurance company', () => GT.S.book.aces.length),
    ),
    G('v50', 'Have 50 visitors in one day', 50, 500, 'The bus company', W => dayOf(W).n),
    side(2, G('teach', 'Give 25 golf lessons', 25, 600, 'The village school', stat('lessons'))),
    side(
      2,
      G('mower', 'Turn the greenkeepers’ shed into a mower garage', 1, 500, 'A mower maker', W => (GT.mowers ? GT.mowers(W) : 0)),
    ),
    G('m10', 'Have 10 members', 10, 500, 'A blazer maker', W => W.members.length),
    G('t2', 'Take $2,500 in one day', 2500, 600, 'Your bank manager', takings),
    G('h9', 'Open 9 holes', 9, 7000, 'The county golf fund', W => GT.openHoles(W).length),
    G('h12', 'Open 12 holes', 12, 9000, 'The county golf fund', W => GT.openHoles(W).length),
    G('h15', 'Open 15 holes', 15, 12000, 'The county golf fund', W => GT.openHoles(W).length),
    G('rep45', 'A reputation of 45', 45, 600, 'The tourist board', W => Math.floor(W.rep)),
    side(
      2,
      G('trews', 'Sell 20 pairs of loud trousers', 20, 700, 'A tailor with no regrets', W => (W.shop && W.shop.all && W.shop.all.trousers) || 0),
    ),
    side(2, G('podium', 'One of your own pros in the top three of a tournament', 1, 1000, 'The local paper', stat('podiums'))),
    G('fun7', 'Build a hole with 7.5 out of 10', 7.5, 800, 'A golf magazine', W => topFun(W)),
    G('g85', 'Grass in 88% condition with 9 holes', 88, 800, 'A mower maker', W => (GT.openHoles(W).length >= 9 ? Math.round(grassOf(W) * 100) : 0)),
    side(
      1,
      G('hcp', 'Bring your own handicap down to 15', 1, 900, 'Your old teacher', () => (handicap() <= 15 ? 1 : 0)),
      () => `Yours is ${GT.hcpText ? GT.hcpText() : handicap()}.`,
    ),
    G('v90', 'Have 100 visitors in one day', 100, 1000, 'The bus company', W => dayOf(W).n),
    G('m40', 'Have 40 members', 40, 1200, 'A blazer maker', W => W.members.length),
    G('t5', 'Take $5,000 in one day', 5000, 1200, 'Your bank manager', takings),
    G('rep60', 'A reputation of 60', 60, 1600, 'The tourist board', W => Math.floor(W.rep)),
    G('bea7', 'Views worth 7 out of 10 over the whole course', 7, 1600, 'A calendar maker', W => Math.round(GT.courseMarks(W).beauty * 10) / 10),
    G('v160', 'Have 180 visitors in one day', 180, 2000, 'The bus company', W => dayOf(W).n),
    G('t10', 'Take $10,000 in one day', 10000, 2400, 'Your bank manager', takings),
    G('m100', 'Have 100 members', 100, 2400, 'A blazer maker', W => W.members.length),
    G('rep75', 'A reputation of 75', 75, 3200, 'The tourist board', W => Math.floor(W.rep)),
    G('v250', 'Have 280 visitors in one day', 280, 3200, 'The bus company', W => dayOf(W).n),
    G('t18', 'Take $18,000 in one day', 18000, 4000, 'Your bank manager', takings),
    G('rep88', 'A reputation of 88', 88, 4800, 'The tourist board', W => Math.floor(W.rep)),
  ];
  const topFun = W => GT.openHoles(W).reduce((a, h) => Math.max(a, h.rate ? Math.round(h.rate.fun * 10) / 10 : 0), 0);
  const open = q => !GT.S.flags['goal.' + q.key];
  // The next three to aim for: {key, text, have, need, gift, show}. Two about running the club, and one of the side goals, which
  // takes turns week by week so that one nobody cares for does not sit there for ever.
  GT.goals = function (W) {
    const main = GOALS.filter(q => !q.star && open(q)),
      sides = GOALS.filter(q => q.star && q.star <= W.stars && open(q)),
      pick = sides.length ? [...main.slice(0, 2), sides[Math.floor(GT.S.day / GT.WEEK) % sides.length]] : main.slice(0, 3);
    return pick.map(q => {
      const have = q.have(W);
      return {
        key: q.key,
        text: q.text.replace('$', GT.currency),
        have,
        need: q.need,
        gift: q.gift,
        show: q.show ? q.show(W) : `${count(have)} of ${count(q.need)}`,
      };
    });
  };
  GT.on('lesson', () => {
    if (GT.W) GT.W.stats.lessons = (GT.W.stats.lessons || 0) + 1;
  });
  // What a ready-made course has already does not count as something achieved.
  GT.skipGoals = W => {
    for (const q of GOALS) if (q.have(W) >= q.need) GT.S.flags['goal.' + q.key] = 1;
  };
  function checkGoals(W) {
    if (GT.free()) return;
    for (const q of GOALS)
      if (!GT.S.flags['goal.' + q.key] && q.have(W) >= q.need) {
        GT.S.flags['goal.' + q.key] = 1;
        GT.earn(q.gift, 'other');
        GT.tell(`${q.text.replace('$', GT.currency)}: done. ${q.who} sends ${m(q.gift)}.`, 'good');
        GT.emit('goal', q);
      }
  }

  /* ---------- bills ---------- */
  // What a day costs whether anyone comes or not. Looking after a hole costs more as the club gets grander.
  GT.dayCosts = function (W) {
    const wages = W.staff.reduce((a, s) => a + s.wage, 0),
      builds = W.builds.reduce((a, b) => a + GT.stat(b, 'keep'), 0) + GT.houseKeep(W),
      holes = Math.round(W.holes.length * (10 + 14 * W.stars) * GT.BIOMES[W.biome].turf);
    const ads = GT.ADS[W.ads] ? GT.ADS[W.ads].cost : 0,
      loan = Math.round((GT.S.loan * GT.DIFFS[GT.S.diff].rate) / GT.WEEK);
    return { wages, builds, holes, keep: builds + holes, ads, loan, all: wages + builds + holes + ads + loan };
  };
  function payBills(W) {
    const c = GT.dayCosts(W);
    if (c.wages) GT.spend(c.wages, 'wages');
    if (c.keep) GT.spend(c.keep, 'keep');
    if (c.ads) GT.spend(c.ads, 'ads');
    if (c.loan && !GT.free()) GT.spend(c.loan, 'loan');
    W.buzz = GT.lerp(W.buzz || 0, GT.ADS[W.ads] ? GT.ADS[W.ads].add : 0, 0.45);
    if (W.buzz < 0.01) W.buzz = 0;
    W.hype = (W.hype || 0) * 0.86;
    if (W.hype < 0.01) W.hype = 0;
  }

  /* ---------- the bank ---------- */
  GT.loanMost = () => Math.round((GT.DIFFS[GT.S.diff].loan * [0.5, 0.7, 0.85, 1, 1.25][bestStars() - 1]) / 1000) * 1000;
  const principal = v => {
    GT.S.borrowed = (GT.S.borrowed || 0) + v;
    GT.earn(v, 'loan');
  }; // money that moves without being earned
  GT.borrow = function (n) {
    const S = GT.S,
      left = GT.loanMost() - S.loan;
    if (GT.free()) return { ok: false, why: 'You already have all the money there is.' };
    if (left <= 0) return { ok: false, why: 'The bank will not lend you any more. More stars would change its mind.' };
    n = Math.min(Math.round(n), left);
    if (!(n > 0)) return { ok: false, why: 'Borrow how much?' };
    S.loan += n;
    principal(n);
    GT.emit('money');
    return { ok: true, sum: n };
  };
  GT.repay = function (n) {
    const S = GT.S;
    n = Math.min(Math.round(n), S.loan);
    if (!(n > 0)) return { ok: false, why: 'You do not owe the bank anything.' };
    if (S.money < n) return { ok: false, why: 'You do not have that much.' };
    S.loan -= n;
    principal(-n);
    GT.emit('money');
    return { ok: true, sum: n };
  };
  // A rescue is paid back with a tenth of each day's takings.
  function payRescue() {
    const S = GT.S;
    if (!S.rescue) return;
    const n = Math.min(S.rescue, Math.round(takings() / 10));
    if (n <= 0) return;
    S.rescue -= n;
    principal(-n);
    if (S.rescue <= 0) {
      S.rescue = 0;
      GT.tell('The bank’s rescue is paid back. It would rather not do that again.', 'good');
    }
    GT.emit('money');
  }
  function overdrawn(W) {
    const S = GT.S;
    if (GT.free() || S.flags.broke) return;
    if (S.money >= 0) {
      S.red = 0;
      return;
    }
    S.red = (S.red || 0) + 1;
    const left = GT.loanMost() - S.loan,
      hard = GT.DIFFS[S.diff].broke;
    if (S.red === 1) {
      const bank = left > 0 ? `The bank would still lend you ${m(left)}.` : 'The bank will not lend you any more.';
      GT.tell(`You are ${m(-S.money)} overdrawn. ${bank}${hard ? ' Seven days like this and the club is finished.' : ''}`, 'bad');
    }
    if (hard) {
      if (S.red < 7) {
        if (S.red > 3) GT.tell(`Still overdrawn. ${GT.plural(7 - S.red, 'day')} left.`, 'bad');
        return;
      }
      if (left > 0) {
        GT.borrow(left);
        GT.tell(`The bank has lent you the last ${m(left)} it is willing to. There is no more after this.`, 'bad');
        S.red = S.money < 0 ? 4 : 0;
        return;
      }
      S.flags.broke = S.day + 1;
      GT.tell('The bank has taken the keys. The sheep are back on the first fairway.', 'bad');
      GT.emit('broke');
      return;
    }
    if (S.red < 3) return;
    const sum = Math.ceil((-S.money + 12000) / 1000) * 1000;
    S.rescue = (S.rescue || 0) + sum;
    S.red = 0;
    principal(sum);
    W.rep = Math.max(0, W.rep - 2);
    W.ads = 0;
    GT.tell(
      `The bank has stepped in with ${m(sum)}. It takes a tenth of your takings every day until that is paid back, and it has stopped your advertising.`,
      'bad',
    );
    GT.emit('money');
  }

  /* ---------- members ---------- */
  GT.memberRoom = W => (W.stars < 2 && !GT.free() ? 0 : Math.floor([8, 28, 70, 150][clubLevel(W)] * GT.roomForMore(W)));
  const nameOf = (W, id) => {
    const h = W.holes.find(q => q.id === id);
    return h ? h.name : null;
  };
  function join(W, g) {
    const card = g.card || [],
      fav = card.slice().sort((a, b) => a.n - a.par - (b.n - b.par))[0],
      q = {
        id: GT.uid(),
        name: g.name,
        look: g.look,
        skill: g.skill,
        reach: g.reach,
        since: GT.S.day,
        mood: Math.round(clamp(g.mood, 0, 90)),
        fav: fav ? fav.id : null,
        grudge: null,
        why: '',
        visits: 1,
        best: null,
        paidTo: GT.S.day + GT.YEAR,
        last: GT.S.day,
      };
    W.members.push(q);
    GT.earn(W.dues, 'member');
    if (W.members.length <= 3 || W.members.length % 25 === 0)
      GT.tell(`${q.name} has become a member${W.members.length === 1 ? ', your first' : `. That makes ${W.members.length}`}.`, 'good');
    GT.emit('member', { m: q, joined: true });
    return q;
  }
  GT.joinClub = join;
  function maybeJoin(W, g, mood) {
    if (mood < 64 || W.members.length >= GT.memberRoom(W) || !g.name || g.pal || g.star || W.members.some(q => q.name === g.name)) return;
    const r = W.dues / GT.duesFair(W);
    const p = clamp((mood - 60) / 30, 0, 1) * 0.055 * (r < 1 ? 1 + (1 - r) * 0.8 : 1 / (1 + ((r - 1) / 0.35) ** 2));
    if (GT.R() < p) join(W, g);
  }
  function quit(W, q, why) {
    W.members = W.members.filter(x => x !== q);
    if ((W.left = (W.left || 0) + 1) <= 3 || GT.R() < 0.35) GT.tell(`${q.name} has left the club${why ? ': ' + why : ''}.`, 'bad');
    GT.emit('member', { m: q, left: true });
  }

  const HARD = {
    sun: 'in perfect sunshine',
    cloud: 'under a grey sky',
    rain: 'in the rain',
    storm: 'in a thunderstorm',
    fog: 'in the fog',
    frost: 'on frozen ground',
    snow: 'in the snow',
  };
  const VOW = [
    'and blames the green',
    'and has not mentioned it since, at length',
    'and wants the bunker moved',
    'and is sure the hole got longer',
    'and has written to the committee',
    'and called it something we cannot print',
  ];
  // A member goes home. Good and bad holes are remembered: the best becomes the favourite, a disaster becomes a grudge.
  function memberHome(W, g, mood) {
    const q = W.members.find(x => x.id === g.memberId);
    if (!q) return;
    q.visits++;
    q.last = GT.S.day;
    q.mood = clamp(GT.lerp(q.mood, mood, 0.3), 0, 100);
    const card = g.card || [];
    if (!card.length) return;
    const to = card.reduce((a, c) => a + c.n - c.par, 0),
      par = card.reduce((a, c) => a + c.par, 0);
    if (card.length >= 3 && (!q.best || to / card.length < q.best.to / q.best.holes)) q.best = { to, holes: card.length, n: par + to, day: GT.S.day };
    const good = card.reduce((a, c) => (c.n - c.par < a.n - a.par ? c : a)),
      bad = card.reduce((a, c) => (c.n - c.par > a.n - a.par ? c : a));
    if (good.n < good.par && (!q.fav || GT.R() < 0.3)) q.fav = good.id;
    if (!q.fav) q.fav = good.id;
    if (bad.n - bad.par >= 4 && bad.id !== q.fav && (!q.grudge || GT.R() < 0.25) && nameOf(W, bad.id)) {
      q.grudge = bad.id;
      q.why = `took ${bad.n} there ${HARD[GT.sky.kind]} ${GT.R.pick(VOW)}`;
      if (!(W.gripe > GT.S.day - 4)) {
        W.gripe = GT.S.day;
        const h = W.holes.find(x => x.id === bad.id);
        GT.tell(`${q.name} ${q.why.replace(' there ', ` at ${h.name} `)}.`, 'info', h.pin);
      }
    } else if (q.grudge === bad.id && bad.n <= bad.par) {
      q.grudge = null;
      q.why = '';
    }
  }
  // Which member comes next: whoever has been away longest, though not always.
  // Whose turn it is to play today, or with a day, who would like to book for then.
  // apart(id): how many days lie between that day and the member's nearest booking, 0 if they have one on the day itself.
  GT.nextMember = function (W, day, apart) {
    const ahead = day !== undefined,
      here = new Set(ahead ? [] : (GT.golfers || []).map(g => g.memberId)),
      on = ahead ? day : GT.S.day;
    let best = null,
      top = -1;
    for (const q of W.members) {
      const gap = apart ? apart(q.id) : 99;
      if ((q.last === GT.S.day && !ahead) || here.has(q.id) || !gap) continue;
      const s = Math.min(gap, on - (q.last || 0)) * (0.4 + q.mood / 100) * (0.5 + GT.R());
      if (s > top) {
        top = s;
        best = q;
      }
    }
    if (best && !ahead) best.last = GT.S.day;
    return best;
  };
  GT.memberLine = (W, q) =>
    [
      q.fav && nameOf(W, q.fav) ? `Loves ${nameOf(W, q.fav)}.` : '',
      q.grudge && nameOf(W, q.grudge) ? `Will not forgive ${nameOf(W, q.grudge)}: ${q.why}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  function membersAtNight(W) {
    const fair = GT.duesFair(W),
      day = GT.S.day;
    if (W.members.length && W.oldDues && W.dues > W.oldDues * 1.02) {
      const by = clamp((W.dues / W.oldDues - 1) * 30, 1, 25);
      for (const q of W.members) q.mood = Math.max(0, q.mood - by);
      GT.tell('The members have seen the new subscription. There is muttering at the bar.', 'info');
    }
    W.oldDues = W.dues;
    for (const q of W.members.slice()) {
      if (day - (q.last || q.since) > 9) q.mood = Math.max(0, q.mood - 0.6);
      if (q.mood < 32 && GT.R() < 0.25) {
        quit(W, q, 'not enjoying it any more' + (q.grudge && nameOf(W, q.grudge) ? `, and ${nameOf(W, q.grudge)} did not help` : ''));
        continue;
      }
      if (day < q.paidTo) continue;
      const r = W.dues / fair;
      if (q.mood < 42 || (r > 1.25 && GT.R() < (r - 1.1) * 0.9))
        quit(W, q, q.mood < 42 ? 'did not think it was worth another year' : `would not pay ${m(W.dues)} for another year`);
      else {
        q.paidTo = day + GT.YEAR;
        GT.earn(W.dues, 'member');
      }
    }
  }
  GT.on('dropHole', h => {
    const W = GT.W;
    if (!W || W.holes.includes(h)) return;
    const lost = W.members.filter(q => q.fav === h.id);
    for (const q of W.members) {
      if (q.fav === h.id) {
        q.fav = null;
        q.mood = Math.max(0, q.mood - 15);
      }
      if (q.grudge === h.id) {
        q.grudge = null;
        q.why = '';
        q.mood = Math.min(100, q.mood + 8);
      }
    }
    if (lost.length)
      GT.tell(
        `${h.name} is gone. ${lost[0].name}${lost.length > 1 ? ` and ${GT.plural(lost.length - 1, 'other member')}` : ''} loved that hole.`,
        'info',
      );
  });

  /* ---------- the end of the day and of the week ---------- */
  const NOT_PROFIT = { build: 1, land: 1 };
  function closeDay(day) {
    const S = GT.S,
      W = GT.W;
    if (GT.closeEventDay) GT.closeEventDay();
    const t = dayOf(W);
    noteCauses(W);
    membersAtNight(W);
    checkGoals(W);
    payBills(W);
    payAway();
    payRescue();
    const cats = { ...S.today };
    let net = -(S.borrowed || 0);
    for (const k in cats) if (!NOT_PROFIT[k]) net += cats[k];
    net = Math.round(net);
    const mood = t.n ? Math.round(t.mood / t.n) : null;
    S.ledger.push({ day, cats, net, money: Math.round(S.money), visitors: t.n, mood, rep: Math.round(W.rep * 10) / 10 });
    if (S.ledger.length > 56) S.ledger.shift();
    if (GT.closeStats) GT.closeStats(W, day, cats, net);
    if (GT.closePerks) GT.closePerks(W);
    W.log.push({ day, net: Math.round(net - (cats.away || 0) - (cats.event || 0) - (cats.prize || 0) - (cats.other || 0) - (cats.perks || 0)), visitors: t.n });
    if (W.log.length > 14) W.log.shift();
    W.usual = W.usual === undefined ? t.n : GT.lerp(W.usual, t.n, 0.15);
    W.stats.days++;
    W.now = { n: 0, mood: 0, off: 0 };
    S.today = {};
    S.borrowed = 0;
    for (const b of W.builds) b.day = 0;
    for (const h of GT.openHoles(W)) if (h.stale || !h.rate) GT.rateHole(W, h);
    checkStar(W);
    overdrawn(W);
  }
  GT.on('dayEnd', closeDay);

  function weekly(week) {
    const S = GT.S,
      W = GT.W,
      rows = S.ledger.slice(-GT.WEEK),
      before = S.ledger.slice(-GT.WEEK * 2, -GT.WEEK),
      sum = (L, f) => L.reduce((a, d) => a + f(d), 0),
      cats = {},
      k = weekOf(W);
    for (const d of rows) for (const c in d.cats) cats[c] = (cats[c] || 0) + d.cats[c];
    const next = GT.teeDay ? Array.from({ length: GT.WEEK }, (_, i) => GT.teeDay(W, S.day + 1 + i)) : [];
    const L = GT.openHoles(W)
      .filter(h => h.rate)
      .sort((a, b) => b.rate.fun - a.rate.fun);
    const R = (GT.lastReport = {
      week,
      cats,
      net: sum(rows, d => d.net),
      was: before.length ? sum(before, d => d.net) : null,
      spent: -((cats.build || 0) + (cats.land || 0)),
      visitors: sum(rows, d => d.visitors),
      mood: k.n ? Math.round(k.mood / k.n) : null,
      best: L[0] || null,
      worst: L.length > 1 ? L[L.length - 1] : null,
      loved: said(k.up),
      moaned: said(k.down),
      money: Math.round(S.money),
      rep: Math.round(W.rep),
      booked: Math.round(sum(next, d => d.booked)),
      groups: sum(next, d => d.groups),
      likely: Math.round(sum(next, d => d.likely)),
    });
    W.week = null;
    GT.emit('report', R);
  }
  GT.on('weekEnd', weekly);

  /* ---------- more courses ---------- */
  const SITES = {
    park: {
      price: 62000,
      names: ['Dimple Dell', 'Lower Wobbling', 'Badger Bottom', 'Teacup Hill'],
      lines: [
        'The cows have been asked to leave.',
        'Good soil, friendly neighbours, one suspicious pond.',
        'Used to be a stately home. The home fell down.',
      ],
    },
    links: {
      price: 78000,
      names: ['Gull’s End', 'Salty Knees', 'Windy Point', 'Seagrass Sands'],
      lines: ['The sea view is free. So is the wind.', 'Dunes on three sides and gulls on the fourth.', 'You can hear the waves over the swearing.'],
    },
    desert: {
      price: 48000,
      names: ['Dry Gulch', 'Cactus Flats', 'Lizard Creek', 'Mirage Springs'],
      lines: ['The creek has not been seen since spring.', 'Cheap land, dear grass.', 'It rains here. People remember the day.'],
    },
    mountain: {
      price: 56000,
      names: ['Goat’s Rest', 'High Slice', 'Pinecone Pass', 'Snowline'],
      lines: ['The ball flies far, usually off the edge.', 'Closed in winter, glorious in summer.', 'The goats came with it.'],
    },
  };
  // Three offers, new each season. Nobody offers land to a club with fewer than three stars.
  GT.siteOffers = function () {
    const S = GT.S;
    if (!GT.free() && bestStars() < 3) return [];
    const season = Math.floor(S.day / GT.WEEK),
      r = GT.rng(GT.hash(`${S.id}.site.${season}`)),
      out = [],
      kinds = Object.keys(SITES),
      skip = r.int(0, 3);
    for (const biome of kinds.filter((k, i) => i !== skip)) {
      const q = SITES[biome],
        seed = r.int(1, 999999),
        name = r.pick(q.names.filter(n => !S.sites.some(s => s.name === n)).concat(S.sites.length > 9 ? ['Another Field'] : [])) || 'Another Field';
      const price = Math.round(GT.costOf(q.price * r.range(0.88, 1.15) * (1 + 0.35 * (S.sites.length - 1))) / 500) * 500;
      if (!S.sites.some(s => s.seed === seed && s.biome === biome)) out.push({ biome, seed, name, price, line: r.pick(q.lines) });
    }
    return out;
  };
  GT.buySite = function (o) {
    const S = GT.S;
    if (!o || !GT.BIOMES[o.biome]) return { ok: false, why: 'That land is no longer for sale.' };
    if (!GT.free() && bestStars() < 3) return { ok: false, why: 'You need a club with three stars first.' };
    if (S.sites.some(s => s.seed === o.seed && s.biome === o.biome)) return { ok: false, why: 'You already own that.' };
    if (!GT.can(o.price)) return { ok: false, why: 'You cannot afford that yet.' };
    GT.spend(o.price, 'land');
    const W = GT.makeSite(o.biome, o.seed, o.name);
    W.rep = Math.min(40, 20 + (bestStars() - 1) * 5);
    W.away = { net: 0, visitors: 0 };
    S.sites.push(W);
    GT.tell(`${o.name} is yours. A good name travels: people there have already heard of you.`, 'good');
    return { ok: true, site: W, i: S.sites.length - 1 };
  };
  GT.goSite = function (i) {
    const S = GT.S,
      W = GT.W;
    if (i === S.cur) return { ok: true };
    if (!S.sites[i]) return { ok: false, why: 'There is no such course.' };
    if (W.event && W.event.state !== 'done') {
      const why = `You have to be here for the ${W.event.name.toLowerCase()}.`;
      GT.tell(why, 'bad');
      return { ok: false, why };
    }
    const L = W.log.slice(-GT.WEEK),
      n = L.length,
      avg = key => (n ? L.reduce((a, d) => a + d[key], 0) / Math.max(n, 5) : 0),
      net = avg('net');
    W.away = { net: Math.round(net > 0 ? net * 0.8 : net), visitors: Math.round(avg('visitors')) };
    if (GT.clearCourse) GT.clearCourse();
    GT.enter(i);
    return { ok: true };
  };
  // Courses you are not at make their recent average, up or down a little from day to day. The manager keeps a fifth.
  function payAway() {
    const S = GT.S;
    let sum = 0;
    S.sites.forEach((s, i) => {
      if (i !== S.cur && s.away) sum += s.away.net * GT.R.range(0.9, 1.1);
    });
    if (Math.round(sum)) GT.earn(Math.round(sum), 'away');
  }

  GT.on('yearEnd', year => {
    const S = GT.S,
      L = S.ledger.slice(-GT.YEAR),
      net = L.reduce((a, d) => a + d.net, 0);
    GT.tell(
      `Year ${year} is over: ${count(L.reduce((a, d) => a + d.visitors, 0))} visitors and a ${net < 0 ? 'loss' : 'profit'} of ${m(Math.abs(net))}.`,
      net < 0 ? 'bad' : 'good',
    );
  });

  // Holes that have changed are judged again here too, for when no page is doing it.
  let wait = 2;
  GT.systems.push({
    name: 'club',
    step(dt, W) {
      wait -= dt;
      if (wait > 0) return;
      wait = 2;
      feelCut(W);
      countCallers(W, 2);
      const h = W.holes.find(q => (q.stale || !q.rate) && !q.wrong);
      if (h) {
        GT.rateHole(W, h);
        GT.emit('rated', h);
      }
    },
    reset() {
      now = null;
      asked = came = 0;
    },
  });
})();
