/* The weather: what each day brings in each biome and season, how it moves through the day, the wind that every ball feels,
 * and a forecast that is right most of the time. A day's weather is worked out from the course and the date,
 * so only a pinch of salt and how damp the ground is need saving, in W.sky. */
(function () {
  'use strict';
  const GT = globalThis.GT;

  // Odds of each kind of day for spring, summer, autumn and winter, and the usual temperature in the afternoon. blow: wind against
  // the rest of the year. Winter is different everywhere: frosty mornings in the parkland, gales on the links, snow on the mountain,
  // and the best golfing weather of the year in the desert.
  const CLIMATE = {
    park: [
      { temp: 14, sun: 38, cloud: 27, rain: 24, storm: 3, fog: 8 },
      { temp: 23, sun: 56, cloud: 22, rain: 13, storm: 7, fog: 2 },
      { temp: 13, sun: 27, cloud: 28, rain: 27, storm: 6, fog: 12 },
      { temp: 6, sun: 16, cloud: 20, rain: 12, frost: 48, fog: 4 },
    ],
    links: [
      { temp: 12, sun: 35, cloud: 30, rain: 25, storm: 4, fog: 6 },
      { temp: 19, sun: 50, cloud: 27, rain: 15, storm: 4, fog: 4 },
      { temp: 12, sun: 25, cloud: 28, rain: 31, storm: 11, fog: 5 },
      { temp: 7, blow: 1.75, sun: 26, cloud: 36, rain: 28, storm: 10 },
    ],
    desert: [
      { temp: 27, sun: 78, cloud: 16, rain: 4, storm: 2 },
      { temp: 39, sun: 84, cloud: 9, rain: 1, storm: 6 },
      { temp: 28, sun: 76, cloud: 17, rain: 5, storm: 2 },
      { temp: 20, sun: 74, cloud: 20, rain: 5, storm: 1 },
    ],
    mountain: [
      { temp: 9, sun: 38, cloud: 27, rain: 20, frost: 10, fog: 5 },
      { temp: 18, sun: 55, cloud: 21, rain: 13, storm: 9, fog: 2 },
      { temp: 9, sun: 32, cloud: 28, rain: 21, storm: 4, frost: 9, fog: 6 },
      { temp: -4, sun: 16, cloud: 14, frost: 14, snow: 56 },
    ],
  };
  const KINDS = ['sun', 'cloud', 'rain', 'storm', 'fog', 'frost', 'snow'];
  const WORDS = { sun: 'Sunny', cloud: 'Cloudy', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog', frost: 'Frost', snow: 'Snow' };
  const DAYWORDS = {
    sun: 'Sunny',
    cloud: 'Cloudy but dry',
    rain: 'Rain at times',
    storm: 'Thunder in places',
    fog: 'Fog until late morning',
    frost: 'Morning frost',
    snow: 'Snow',
  };
  const WET = { rain: 0.55, storm: 1, snow: 0.6 };
  GT.WEATHERS = WORDS;

  const salt = W => {
    if (!W.sky) W.sky = { salt: GT.R.int(1, 1e9), damp: 0.6 };
    return W.sky;
  };
  const dice = (W, day, what) => GT.rng(GT.hash(`${salt(W).salt}.${W.biome}.${day}.${what}`));
  function draw(W, day, r, not) {
    const c = CLIMATE[W.biome][GT.season(day)],
      list = KINDS.filter(k => c[k] && k !== not);
    let roll = r() * list.reduce((a, k) => a + c[k], 0);
    for (const k of list) {
      roll -= c[k];
      if (roll < 0) return k;
    }
    return 'sun';
  }

  // Everything about one day on one course. The same day always gives the same answer.
  const memo = new Map();
  function dayPlan(W, day) {
    const key = `${salt(W).salt}.${W.biome}.${day}`;
    let p = memo.get(key);
    if (p) return p;
    if (memo.size > 200) memo.clear();
    const r = dice(W, day, 'day'),
      c = CLIMATE[W.biome][GT.season(day)],
      B = GT.BIOMES[W.biome];
    // The very first day is always fine, so nobody starts a career in a thunderstorm.
    let kind = day === 0 ? 'sun' : draw(W, day, r);
    // Fine for the summer evening, and no rain on the Christmas snow, which starts to fall on the first of its days.
    if (day % GT.YEAR === 12 && WET[kind]) kind = 'sun';
    if (GT.whiteDay && GT.whiteDay(W, day)) kind = day % GT.YEAR === 24 ? 'snow' : WET[kind] ? 'cloud' : kind;
    const
      long = { rain: r.range(4, 8), storm: r.range(2, 3.5), snow: r.range(6, 11) }[kind] || 0;
    const from = kind === 'storm' ? r.range(10, 15) : r.range(6, 13);
    p = {
      day,
      kind,
      from,
      to: { fog: r.range(9.5, 11.5), frost: r.range(9, 10.5) }[kind] || from + long,
      temp: Math.round((GT.whiteDay && GT.whiteDay(W, day) ? -1 : c.temp) + r.normal() * 2.2 + ({ sun: 2, rain: -2, storm: 1, frost: -3, snow: -2 }[kind] || 0)),
      wind: GT.clamp(B.wind * (c.blow || 1) * (0.55 + r() * 0.95) * ({ storm: 1.7, fog: 0.4, frost: 0.5, rain: 1.15 }[kind] || 1), 1, 30),
      dir: r() * Math.PI * 2,
      turn: r.range(-0.9, 0.9),
      wave: r() * 9,
      after: r.chance(0.55) ? 'sun' : 'cloud',
    };
    memo.set(key, p);
    return p;
  }

  // What it is doing at one moment.
  const ramp = (t, a, b, soft) => GT.clamp(Math.min((t - a) / soft + 0.5, (b - t) / soft + 0.5), 0, 1);
  function skyAt(W, day, tod) {
    const p = dayPlan(W, day),
      t = tod,
      during = ramp(t, p.from, p.to, 0.8);
    let kind = p.kind,
      cloud = { sun: 0.12, cloud: 0.75 }[kind],
      wet = 0;
    if (WET[kind]) {
      wet = WET[kind] * during * (0.8 + 0.2 * Math.sin(t * 3 + p.wave));
      cloud = 0.6 + 0.4 * during;
      if (t > p.to + 1) cloud = p.after === 'sun' ? 0.3 : 0.65;
      if (during < 0.25) kind = kind === 'snow' ? 'cloud' : t > p.to ? p.after : 'cloud';
    } else if (kind === 'fog') {
      cloud = t < p.to ? 0.85 : 0.35;
      if (t >= p.to) kind = 'sun';
    } else if (kind === 'frost') {
      cloud = 0.15;
      if (t >= p.to) kind = 'sun';
    } else cloud += 0.1 * Math.sin(t * 0.9 + p.wave);
    const warm = Math.sin(GT.clamp((t - 5) / 18, 0, 1) * Math.PI) ** 0.8,
      swing = W.biome === 'desert' ? 13 : 7;
    const gust = 1 + 0.22 * Math.sin(t * 1.7 + p.wave) + 0.12 * Math.sin(t * 5.1 + p.wave * 2) + (p.kind === 'storm' ? during * 0.5 : 0);
    return {
      kind,
      cloud: GT.clamp(cloud, 0, 1),
      rain: GT.clamp(wet, 0, 1),
      temp: p.temp - swing * (1 - warm),
      wind: p.wind * gust * (0.75 + 0.25 * warm),
      dir: p.dir + (p.turn * (t - 13)) / 8 + 0.12 * Math.sin(t * 2.3 + p.wave),
    };
  }

  GT.windWords = mph =>
    mph < 3 ? 'hardly a breath of wind' : mph < 8 ? 'a light breeze' : mph < 14 ? 'a steady wind' : mph < 21 ? 'a strong wind' : 'a gale';
  const describe = s => `${WORDS[s.kind]}, ${Math.round(s.temp)}°, ${GT.windWords(s.wind)}`;

  GT.sky = { kind: 'sun', cloud: 0.1, rain: 0, temp: 15, wind: 5, dir: 0, text: '' };
  GT.wind = { x: 0, y: 0 };
  function apply(to, soft) {
    const s = GT.sky,
      was = s.kind,
      turn = Math.atan2(Math.sin(to.dir - s.dir), Math.cos(to.dir - s.dir));
    s.kind = to.kind;
    s.temp = to.temp;
    for (const k of ['cloud', 'rain', 'wind']) s[k] = GT.lerp(s[k], to[k], soft);
    s.dir += turn * soft;
    s.text = describe(s);
    GT.wind.x = Math.cos(s.dir) * s.wind;
    GT.wind.y = Math.sin(s.dir) * s.wind;
    if (was !== s.kind) GT.emit('sky', s);
  }

  // The coming days, starting with tomorrow. Tomorrow is right nine times in ten, days further off a little less often.
  GT.forecast = function (n) {
    const W = GT.W,
      out = [];
    for (let k = 1; k <= (n || 5); k++) {
      const day = GT.S.day + k,
        p = dayPlan(W, day),
        r = dice(W, day, 'guess'),
        miss = r() < Math.min(0.24, 0.08 + k * 0.022);
      const kind = miss ? draw(W, day, r, p.kind) : p.kind,
        temp = Math.round(p.temp + r.normal() * (0.4 + k * 0.3)),
        wind = Math.max(1, Math.round(p.wind * (1 + r.normal() * 0.05 * k)));
      out.push({ day, kind, temp, wind, text: `${DAYWORDS[kind]}, ${temp}°, ${GT.windWords(wind)}` });
    }
    return out;
  };
  // What today really holds, for anyone who has to plan around it.
  GT.todaysWeather = W => {
    const p = dayPlan(W || GT.W, GT.S.day);
    return { kind: p.kind, temp: p.temp, wind: Math.round(p.wind), from: p.from, to: p.to, text: DAYWORDS[p.kind] };
  };

  // How thirsty the ground is, 0 to 1. Rain fills it up; sun and heat empty it over a few days.
  GT.dryness = W => GT.clamp((0.45 - salt(W).damp) / 0.45, 0, 1);
  function soak(W, dt) {
    const s = GT.sky,
      k = salt(W),
      dry = GT.clamp((s.temp - 4) / 20, 0, 1.6) * (1.15 - s.cloud * 0.7);
    k.damp = GT.clamp(k.damp + (s.rain * dt) / 60 - (dry * dt) / 620, 0, 1);
  }

  let wait = 0;
  GT.systems.push({
    name: 'weather',
    step(dt, W) {
      wait -= dt;
      if (wait > 0) return;
      wait = 0.25;
      soak(W, 0.25);
      apply(skyAt(W, GT.S.day, GT.S.tod), 0.12);
    },
    reset(W) {
      wait = 0;
      salt(W);
      apply(skyAt(W, GT.S.day, GT.S.tod), 1);
    },
  });
})();
