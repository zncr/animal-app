// The weather: the same day gives the same weather, every biome has its own winter, and forecasts are mostly right.
const test = require('node:test'),
  assert = require('node:assert'),
  GT = require('./load.js');

const start = (biome, seed) => {
  GT.R = GT.rng(seed || 3);
  GT.newGame({ biome, seed: 7 });
  GT.lock = 0;
  return GT.W;
};
const weather = GT.systems.find(s => s.name === 'weather');
// The sky at an hour of a day, without playing up to it.
const at = (W, day, tod) => {
  GT.S.day = day;
  GT.S.tod = tod;
  weather.reset(W);
  return GT.sky;
};
// Averages over the days of one season in ten years.
function season(biome, k) {
  const W = start(biome),
    out = { days: 0, wind: 0, temp: 0, kinds: {} };
  for (let y = 0; y < 10; y++)
    for (let d = 0; d < 7; d++) {
      const s = at(W, y * 28 + k * 7 + d, 13),
        t = GT.todaysWeather(W);
      out.days++;
      out.wind += s.wind;
      out.temp += t.temp;
      out.kinds[t.kind] = (out.kinds[t.kind] || 0) + 1;
    }
  out.wind /= out.days;
  out.temp /= out.days;
  return out;
}

test('a game starts on a fine day and the sky has everything the picture needs', () => {
  for (const biome of Object.keys(GT.BIOMES)) {
    start(biome);
    assert.equal(GT.todaysWeather().kind, 'sun');
    for (const k of ['cloud', 'rain', 'temp', 'wind', 'dir']) assert.ok(Number.isFinite(GT.sky[k]), k);
    assert.ok(GT.sky.text.length > 5);
    assert.ok(Math.abs(Math.hypot(GT.wind.x, GT.wind.y) - GT.sky.wind) < 1e-6);
  }
});

test('the same course on the same day has the same weather after loading', () => {
  const W = start('links'),
    a = { ...at(W, 12, 14.5) };
  W.sky = JSON.parse(JSON.stringify(W.sky));
  at(W, 30, 9);
  assert.deepEqual({ ...at(W, 12, 14.5) }, a);
});

test('winter depends on the land', () => {
  const park = season('park', 3),
    links = season('links', 3),
    desert = season('desert', 3),
    mountain = season('mountain', 3);
  assert.ok(park.kinds.frost > 20, 'parkland has frosty mornings');
  // In the park it snows at Christmas and at no other time.
  const W = start('park');
  for (let day = 0; day < 280; day++) {
    GT.S.day = day;
    assert.ok(GT.todaysWeather(W).kind !== 'snow' || day % 28 === 24, `snow on day ${day}`);
  }
  assert.ok(links.wind > 19 && links.wind > season('links', 1).wind * 1.4, 'the links have gales');
  assert.ok(mountain.kinds.snow > 25 && mountain.temp < 0, 'the mountain is under snow');
  assert.ok(desert.temp > 14 && desert.temp < 26 && !desert.kinds.frost, 'the desert is mild');
  assert.ok(season('desert', 1).temp > 35, 'and very hot in summer');
});

test('frost is gone by late morning', () => {
  const W = start('park');
  let day = 21;
  while (at(W, day, 7) && GT.todaysWeather(W).kind !== 'frost') day += day % 28 === 27 ? 22 : 1;
  assert.equal(at(W, day, 7).kind, 'frost');
  assert.notEqual(at(W, day, 11.5).kind, 'frost');
});

test('forecasts are right about 85 times in a hundred, and never change the weather', () => {
  let right = 0,
    n = 0;
  for (const biome of Object.keys(GT.BIOMES)) {
    const W = start(biome, 9);
    const said = new Map();
    for (let d = 0; d < 170; d++) {
      GT.S.day = d;
      const t = GT.todaysWeather(W).kind;
      for (let k = 1; k <= 5; k++)
        if (said.has(d + '.' + k)) {
          n++;
          if (said.get(d + '.' + k) === t) right++;
        }
      const f = GT.forecast(5);
      assert.equal(f.length, 5);
      f.forEach((q, i) => {
        assert.equal(q.day, d + i + 1);
        assert.ok(q.text);
        said.set(q.day + '.' + (i + 1), q.kind);
      });
    }
  }
  assert.ok(right / n > 0.8 && right / n < 0.92, 'right ' + right / n);
});

test('the sky changes smoothly and says when it changes kind', () => {
  const W = start('links', 4);
  let last = GT.sky.kind,
    told = 0,
    jump = 0,
    wind = GT.sky.wind;
  const off = GT.on('sky', s => {
    told++;
    assert.notEqual(s.kind, last);
    last = s.kind;
  });
  for (let k = 0; k < 3600 * 6; k++) {
    const was = GT.S.day;
    GT.step();
    if (was === GT.S.day) jump = Math.max(jump, Math.abs(GT.sky.wind - wind));
    wind = GT.sky.wind;
    assert.ok(GT.sky.rain >= 0 && GT.sky.rain <= 1 && GT.sky.cloud >= 0 && GT.sky.cloud <= 1);
  }
  off();
  assert.ok(told > 0);
  assert.ok(jump < 4, 'wind jumped by ' + jump);
  assert.equal(GT.W, W);
});

test('rain wets the ground and heat dries it', () => {
  const W = start('desert');
  W.sky.damp = 0.5;
  GT.S.day = 7;
  for (let k = 0; k < 3600 * 3; k++) GT.step();
  const desert = GT.dryness(W);
  assert.ok(desert > 0.3, 'dry ' + desert);
  W.sky.damp = 0;
  const real = weather.step;
  GT.sky.rain = 1;
  for (let k = 0; k < 40; k++) {
    GT.sky.rain = 1;
    real.call(weather, 0.25, W);
  }
  assert.ok(W.sky.damp > 0.05);
});
