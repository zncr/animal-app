/* Fore Sale: the heart of the game. Holds the one global, GT, with its clock, random numbers, events,
 * money, and the lists of everything that can be built. Runs in a browser or in Node for the tests. */
(function (root) {
  'use strict';
  const GT = root.GT = root.GT || {};

  /* ---------- random numbers ---------- */
  GT.rng = function (seed) {
    let a = seed >>> 0;
    const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));          // whole number, both ends included
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.pick = list => list[Math.floor(f() * list.length)];
    f.normal = () => { let s = 0; for (let i = 0; i < 6; i++) s += f(); return (s - 3) / 0.7071; };   // mean 0, spread about 1
    f.chance = p => f() < p;
    return f;
  };
  GT.R = GT.rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  GT.hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  GT.uid = () => Math.floor(GT.R() * 36 ** 6).toString(36).padStart(6, '0') + Math.floor(GT.R() * 36 ** 4).toString(36).padStart(4, '0');

  /* ---------- small helpers ---------- */
  GT.clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  GT.lerp = (a, b, t) => a + (b - a) * t;
  GT.dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  GT.safe = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  GT.cleanName = (s, n) => String(s || '').replace(/[^\p{L}\p{N} .&'’-]/gu, '').replace(/'/g, '’').replace(/\s+/g, ' ').trimStart().slice(0, n || 24);
  GT.plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

  /* ---------- events ---------- */
  const subs = {};
  GT.on = (name, fn) => { (subs[name] = subs[name] || []).push(fn); return () => { subs[name] = subs[name].filter(f => f !== fn); }; };
  GT.emit = (name, data) => { for (const fn of (subs[name] || []).slice()) fn(data); };

  /* ---------- the land ---------- */
  GT.N = 96;            // the map is 96 by 96 squares
  GT.YD = 10;           // one square is 10 yards
  const metric = () => !!(GT.settings && GT.settings.units === 'm');
  GT.unit = () => metric() ? 'metres' : 'yards'; GT.unitShort = () => metric() ? 'm' : 'yds';
  GT.farN = (sq, step) => { const v = sq * GT.YD * (metric() ? 0.9144 : 1); return Math.round(v / (step || 1)) * (step || 1); };
  GT.far = (sq, step) => `${GT.farN(sq, step)} ${GT.unit()}`;
  GT.PLOT = 8;          // land is measured in pieces of 8 by 8 squares, and sold in fields of one to twelve pieces
  GT.PLOTS = 12;        // so there are 12 by 12 pieces
  GT.BLOCK = 16;        // a club starts on three by two blocks of this many squares
  GT.BLOCKS = 6;

  // What the ground is made of. Every square has one of these.
  const SURF = GT.SURF = { ROUGH: 0, DEEP: 1, FAIRWAY: 2, GREEN: 3, TEE: 4, SAND: 5, WATER: 6, PATH: 7, BARE: 8, FLOWERS: 9, FLOOR: 10 };
  // cost: to paint one square. walk: walking cost for finding a way (path is cheapest). turf: grass that wears out and needs looking after.
  GT.SURFACES = [
    { key: 'ROUGH', name: 'Rough', cost: 10, walk: 1.25 },
    { key: 'DEEP', name: 'Long grass', cost: 6, walk: 1.7 },
    { key: 'FAIRWAY', name: 'Fairway', cost: 40, walk: 1.1, turf: true },
    { key: 'GREEN', name: 'Green', cost: 220, walk: 1.2, turf: true },
    { key: 'TEE', name: 'Tee', cost: 80, walk: 1.1, turf: true },
    { key: 'SAND', name: 'Bunker', cost: 60, walk: 2.2 },
    { key: 'WATER', name: 'Water', cost: 70, walk: 0 },
    { key: 'PATH', name: 'Path', cost: 30, walk: 0.7 },
    { key: 'BARE', name: 'Bare ground', cost: 5, walk: 1.3 },
    { key: 'FLOWERS', name: 'Flower bed', cost: 45, walk: 2 },
    { key: 'FLOOR', name: 'Building', cost: 0, walk: 0 },
  ];

  // Things that grow or lie on a square. tall is in squares and stops balls; look is how much it adds to a view.
  const OBJ = GT.OBJ = { NONE: 0, OAK: 1, BIRCH: 2, PINE: 3, PALM: 4, CACTUS: 5, BUSH: 6, ROCK: 7, CHERRY: 8, SCRUB: 9, REEDS: 10, TALLOAK: 11, TALLBIRCH: 12, TALLPINE: 13, TALLPALM: 14 };
  GT.OBJECTS = [
    null,
    { key: 'OAK', name: 'Oak', cost: 90, tall: 1.6, wide: 0.42, look: 1 },
    { key: 'BIRCH', name: 'Birch', cost: 70, tall: 1.5, wide: 0.3, look: 0.9 },
    { key: 'PINE', name: 'Pine', cost: 80, tall: 1.9, wide: 0.34, look: 0.9 },
    { key: 'PALM', name: 'Palm', cost: 140, tall: 1.7, wide: 0.2, look: 1.2 },
    { key: 'CACTUS', name: 'Cactus', cost: 60, tall: 0.8, wide: 0.18, look: 0.6 },
    { key: 'BUSH', name: 'Bush', cost: 35, tall: 0.4, wide: 0.4, look: 0.4 },
    { key: 'ROCK', name: 'Rock', cost: 50, tall: 0.4, wide: 0.36, look: 0.5 },
    { key: 'CHERRY', name: 'Cherry tree', cost: 160, tall: 1.2, wide: 0.36, look: 1.8 },
    { key: 'SCRUB', name: 'Dry scrub', cost: 20, tall: 0.25, wide: 0.3, look: 0.2 },
    { key: 'REEDS', name: 'Reeds', cost: 25, tall: 0.35, wide: 0.3, look: 0.5 },
    // Higher than anybody can hit a ball, so everyone has to go round. of: the ordinary tree they are a taller sort of.
    { key: 'TALLOAK', name: 'Tall oak', cost: 450, tall: 3.8, wide: 0.66, look: 1.7, of: 1 },
    { key: 'TALLBIRCH', name: 'Tall birch', cost: 380, tall: 3.8, wide: 0.6, look: 1.5, of: 2 },
    { key: 'TALLPINE', name: 'Tall pine', cost: 420, tall: 3.9, wide: 0.62, look: 1.5, of: 3 },
    { key: 'TALLPALM', name: 'Tall palm', cost: 520, tall: 3.8, wide: 0.55, look: 1.9, of: 4 },
  ];
  GT.kindOf = o => (o ? GT.OBJECTS[o].of || o : 0); // the ordinary tree a tall one belongs to
  GT.tallOf = o => GT.OBJECTS.findIndex(q => q && q.of === o); // the tall sort of a tree, or -1

  // turf: what grass costs to lay and to keep there, compared with parkland. wind: usual strength in miles an hour.
  GT.BIOMES = {
    park: { name: 'Parkland', line: 'Green hills, oaks and ponds. Kind to beginners.', native: SURF.ROUGH, trees: [1, 1, 2, 8, 6], turf: 1, wind: 6, land: 1, beasts: ['rabbit', 'deer', 'duck', 'squirrel'] },
    links: { name: 'Seaside links', line: 'Dunes, long grass and sea cliffs. The wind is always up to something.', native: SURF.DEEP, trees: [6, 6, 10, 7], turf: 0.9, wind: 14, land: 1.15, beasts: ['gull', 'rabbit', 'sheep'] },
    desert: { name: 'Desert', line: 'Red sand and cacti. Every blade of grass costs extra.', native: SURF.BARE, trees: [5, 5, 9, 7, 4], turf: 1.6, wind: 8, land: 0.75, beasts: ['lizard', 'roadrunner', 'hare'] },
    mountain: { name: 'Mountain', line: 'Steep slopes, pines and a cold lake. Snow shuts it in winter.', native: SURF.ROUGH, trees: [3, 3, 3, 2, 7], turf: 1.1, wind: 9, land: 0.9, beasts: ['goat', 'marmot', 'deer'] },
  };

  /* ---------- buildings ---------- */
  // w and d are squares across and deep when rot is 0; the front looks towards larger y. cost and keep (per day) can differ per level.
  // need: which want it meets (food, drink, toilet, rest, shop). pull: how many extra people a day it brings in. star: rating needed to build it.
  // take: what one customer spends before the price setting. look: effect on the view for each hole nearby.
  GT.BUILDS = {
    club: { name: 'Clubhouse', w: 5, d: 4, cost: [0, 9000, 36000, 105000], keep: [20, 60, 150, 340], names: ['Old shed', 'Clubhouse', 'Pavilion', 'Grand clubhouse'], star: [1, 1, 2, 4], need: ['food', 'drink', 'toilet'], take: [4, 7, 11, 18], look: 1, only: 1, line: 'Where everyone starts and ends. It grows with the club.' },
    snack: { name: 'Snack bar', w: 2, d: 1, cost: [2600, 3800], keep: [25, 45], names: ['Snack bar', 'Double snack bar'], star: [1, 1], need: ['food', 'drink'], take: [6, 6], look: -0.2, line: 'Sausage rolls and lemonade. Put one halfway round.' },
    toilet: { name: 'Toilets', w: 1, d: 1, cost: [1200], keep: [10], star: [1], need: ['toilet'], take: [0], look: -0.4, line: 'Nobody praises them. Everybody notices when there are none.' },
    bench: { name: 'Bench', w: 1, d: 1, cost: [180], keep: [0], star: [1], need: ['rest'], take: [0], look: 0.3, line: 'A sit down by the next tee makes waiting easier.' },
    shed: { name: 'Greenkeepers’ shed', w: 2, d: 2, cost: [3200, 14000, 38000], keep: [15, 45, 110], names: ['Greenkeepers’ shed', 'Mower garage', 'Machinery barn'], star: [1, 2, 3], look: -0.4, line: 'Greenkeepers nearby work faster. A better one holds machines, which speed up everyone.' },
    sprink: { name: 'Sprinkler', w: 1, d: 1, cost: [650], keep: [6], star: [1], reach: 6, look: 0, line: 'Keeps the grass around it alive in dry weather.' },
    shop: { name: 'Pro shop', w: 2, d: 2, cost: [9000, 13000, 30000, 64000], keep: [45, 80, 140, 230], names: ['Shop counter', 'Pro shop', 'Golf shop', 'Golf emporium'], star: [2, 2, 3, 4], need: ['shop'], take: [16, 20, 26, 34], look: 0, line: 'Balls, gloves, loud trousers and clubs. A bigger shop has room for more kinds of things.' },
    putt: { name: 'Practice green', w: 4, d: 4, cost: [5200], keep: [30], star: [1], pull: 3, need: ['warm'], take: [2], look: 0.6, line: 'A warm-up calms the nerves on the first tee.' },
    range: { name: 'Driving range', w: 7, d: 22, cost: [28000, 24000, 38000, 60000], keep: [90, 150, 230, 340], names: ['Open bays', 'Covered bays', 'Floodlit range', 'Target golf range'], star: [2, 2, 3, 4], pull: [28, 45, 66, 90], need: ['warm'], take: [25, 27, 30, 34], look: -0.3, line: 'Big and expensive, but it brings in people who have never played a round, and some come back to try.' },
    crazy: { name: 'Crazy golf', w: 5, d: 5, cost: [16000], keep: [70], star: [2], pull: 20, take: [12], look: 0.2, line: 'A windmill, a dinosaur and very serious children.' },
    school: { name: 'Golf school', w: 3, d: 2, cost: [18000], keep: [110], star: [3], pull: 8, take: [30], look: 0, line: 'Lessons turn beginners into regulars who lose fewer balls.' },
    academy: { name: 'Junior academy', w: 4, d: 3, cost: [14000], keep: [90], star: [2], pull: 9, take: [14], look: 0.6, only: 1, line: 'Children learn to play after school, and join the club when they are good enough.' },
    sims: { name: 'Golf simulators', w: 4, d: 3, cost: [26000], keep: [150], star: [3], pull: 22, take: [16], look: -0.3, most: 3, line: 'Golf indoors on a big screen. Busiest when it rains, and all through the winter.' },
    cabin: { name: 'Cabin', w: 2, d: 2, cost: [4500], keep: [20], star: [3], most: 8, look: 0.3, line: 'Guests stay a night, play on both days and eat at the club. They book up to three weeks ahead.' },
    trolley: { name: 'Trolley hire', w: 2, d: 1, cost: [2400], keep: [8], star: [1], take: [4], look: -0.1, line: 'Clubs on wheels. Golfers walk quicker, tire less and complain about their backs less.' },
    buggy: { name: 'Buggy shed', w: 3, d: 2, cost: [15000], keep: [80], star: [2], take: [10], look: -0.2, line: 'Buggies are quick on paths and slow on everything else.' },
    cafe: { name: 'Halfway house', w: 3, d: 2, cost: [17000], keep: [85], star: [3], need: ['food', 'drink', 'toilet', 'rest'], take: [13], pull: 5, look: 0.5, line: 'A proper lunch in the middle of the round.' },
    park: { name: 'Car park', w: 4, d: 3, cost: [6000], keep: [10], star: [1], look: -0.8, line: 'Room for 40 more visitors a day.' },
    tribune: { name: 'Grandstand', w: 4, d: 2, cost: [20000], keep: [40], star: [4], most: 10, look: -0.2, line: 'Seats for tournaments. Each one brings a tenth more people to watch.' },
    fount: { name: 'Fountain', w: 2, d: 2, cost: [7500], keep: [12], star: [2], look: 2.5, line: 'Does nothing useful, beautifully.' },
    statue: { name: 'Statue', w: 1, d: 1, cost: [4000], keep: [0], star: [3], look: 2, line: 'A bronze golfer who never complains about the fee.' },
  };

  /* ---------- staff ---------- */
  GT.STAFF = {
    green: { name: 'Greenkeeper', wage: 85, line: 'Mows, waters, rakes bunkers and fills in gopher holes.' },
    marshal: { name: 'Marshal', wage: 70, line: 'Hurries slow groups along and shoos geese off the greens.' },
    pro: { name: 'Golf pro', wage: 150, star: 2, line: 'Gives lessons, draws a crowd, and plays for the club in tournaments.' },
    cart: { name: 'Drinks cart', wage: 60, star: 2, line: 'Drives round selling cold drinks to hot golfers.' },
  };

  GT.DIFFS = [
    { name: 'Relaxed', line: 'Plenty of money and patient golfers.', money: 110000, loan: 60000, rate: 0.01, cost: 0.85, pay: 1.15, crowd: 1.15, broke: false },
    { name: 'Normal', line: 'Mistakes hurt, but you can recover.', money: 75000, loan: 80000, rate: 0.02, cost: 1, pay: 1, crowd: 1, broke: false },
    { name: 'Hard', line: 'Tight money and fussy golfers. You can go bankrupt.', money: 52000, loan: 60000, rate: 0.035, cost: 1.12, pay: 0.92, crowd: 0.88, broke: true },
  ];

  // The record book is shared by every course you own, so a hole's records are filed under its course as well.
  GT.bookKey = h => { const k = GT.S.sites.indexOf(GT.W); return k > 0 ? `${k}:${h.id}` : String(h.id); };
  // The club's own colours and badge, for flags, awnings, uniforms and signs.
  GT.clubLook = () => (GT.S && GT.S.club) || { a: '#0f7c78', b: '#ffd23f', badge: 0 };

  /* ---------- the clock ---------- */
  GT.OPEN = 6; GT.SHUT = 21;                  // a day runs from 6:00 to 21:00
  GT.DAY = 180;                               // and lasts 180 seconds at normal speed
  GT.WEEK = 7; GT.YEAR = 28;                  // four seasons of one week each make a year
  GT.STEP = 0.05;                             // the world moves in steps of a twentieth of a second
  GT.SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  GT.DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  GT.season = day => Math.floor((day === undefined ? GT.S.day : day) % GT.YEAR / GT.WEEK);
  GT.year = day => Math.floor((day === undefined ? GT.S.day : day) / GT.YEAR) + 1;
  GT.weekday = day => (day === undefined ? GT.S.day : day) % GT.WEEK;
  // Green fees: W.fee on weekdays, W.feeEnd at weekends (the same if it is not set), and W.offCut taken off early and late in the day.
  GT.PEAK = [9, 15]; GT.isWeekend = day => GT.weekday(day) > 4; GT.isPeak = tod => { tod = tod === undefined ? GT.S.tod : tod; return tod >= GT.PEAK[0] && tod < GT.PEAK[1]; };
  GT.feeNow = (W, tod, day) => { const v = GT.isWeekend(day) ? W.feeEnd || W.fee : W.fee; return GT.isPeak(tod) ? v : Math.max(1, Math.round(v * (1 - (W.offCut || 0)))); };
  // How much more or less than usual people will pay at this time. It evens out over a week.
  GT.feeWhen = (tod, day) => (GT.isWeekend(day) ? 1.18 : 0.94) * (GT.isPeak(tod) ? 1.05 : 0.9);
  GT.dateText = day => `${GT.DAYS[GT.weekday(day)]}, ${GT.SEASONS[GT.season(day)].toLowerCase()} of year ${GT.year(day)}`;
  GT.clockText = tod => { const m = Math.floor((tod === undefined ? GT.S.tod : tod) * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

  /* ---------- the game in progress ---------- */
  GT.S = null;              // the save: see GT.newGame
  GT.W = null;              // the course on screen: GT.S.sites[GT.S.cur]
  GT.speed = 1;             // 0 paused, 1, 2 or 4
  GT.lock = 0;              // above 0 the clock stands still whatever the speed, for example while you play a hole
  GT.pace = 1;              // how fast the clock runs against everything else; tournaments slow it so a round fits in a day
  GT.systems = [];          // parts of the world that move: {name, step(dt, W), reset?(W)}. Run in the order they were added.

  GT.newGame = function (o) {
    const d = GT.DIFFS[o.diff === undefined ? 1 : o.diff], sandbox = o.mode === 'sandbox';
    const S = GT.S = {
      v: 1, id: GT.uid(), name: o.name || 'Bogey Park', mode: sandbox ? 'sandbox' : 'career', diff: o.diff === undefined ? 1 : o.diff,
      made: Date.now(), saved: 0, played: 0,
      day: 0, tod: 7,
      money: sandbox ? 1e9 : d.money, loan: 0,
      me: Object.assign({ name: 'Sam', skin: 1, hair: 1, style: 0, shirt: '#ff5a5f', legs: '#f4f1e8', hat: 1, hatCol: '#ffd23f', clubs: 0 }, o.me),
      club: Object.assign({ a: '#0f7c78', b: '#ffd23f', badge: 0 }, o.club),
      sites: [], cur: 0,
      flags: {},            // things that have happened once, such as guide steps
      book: { holes: {}, aces: [], rounds: [], wins: [], champs: [] },
      news: [], ledger: [], today: {},
    };
    S.sites.push(GT.makeSite(o.biome || 'park', o.seed || GT.R.int(1, 999999), S.name, o.start));
    GT.enter(0);
    GT.emit('new', S);
    return S;
  };

  // Go to one of the courses you own. Everything that moves starts afresh.
  GT.enter = function (i) {
    GT.S.cur = i; GT.W = GT.S.sites[i];
    GT.reindex(GT.W);
    for (const s of GT.systems) if (s.reset) s.reset(GT.W);
    GT.undoClear();
    GT.emit('enter', GT.W);
  };

  // Move the world on by dt seconds of game time. Callers pass real seconds times the speed.
  let spare = 0;
  GT.advance = function (dt) {
    if (!GT.S || GT.lock > 0) return;
    spare = Math.min(spare + dt, 1);
    while (spare >= GT.STEP) { spare -= GT.STEP; GT.step(); if (GT.lock > 0) { spare = 0; break; } }
  };
  GT.step = function () {
    const S = GT.S, W = GT.W, dt = GT.STEP, was = S.tod;
    S.played += dt; S.tod += dt * (GT.SHUT - GT.OPEN) / GT.DAY * GT.pace;
    for (const s of GT.systems) s.step(dt, W);
    if (Math.floor(S.tod) !== Math.floor(was)) GT.emit('hour', Math.floor(S.tod));
    if (S.tod >= GT.SHUT) {
      GT.emit('dayEnd', S.day);                                     // takings are counted, everyone goes home
      if (GT.weekday(S.day) === GT.WEEK - 1) GT.emit('weekEnd', Math.floor(S.day / GT.WEEK));
      if (S.day % GT.YEAR === GT.YEAR - 1) GT.emit('yearEnd', GT.year());
      S.day++; S.tod = GT.OPEN;
      GT.emit('dayStart', S.day);
    }
  };

  /* ---------- money ---------- */
  // Every sum goes through here, so the accounts always add up. cat is one of GT.CATS.
  GT.CATS = { fees: 'Green fees', member: 'Memberships', food: 'Food and drink', stay: 'Cabins', shop: 'Shop', practice: 'Practice and family', party: 'Weddings, charity and room hire', buggy: 'Buggies and trolleys', event: 'Tournaments', prize: 'Your winnings', perks: 'Goals and sponsors', wages: 'Wages', keep: 'Upkeep', build: 'Building', land: 'Land', loan: 'Loan', ads: 'Advertising', other: 'Other' };
  GT.free = () => GT.S.mode === 'sandbox';
  GT.can = cost => GT.free() || GT.S.money >= cost;
  GT.earn = function (sum, cat) { GT.S.today[cat] = (GT.S.today[cat] || 0) + sum; if (!GT.free()) GT.S.money += sum; };
  GT.spend = (sum, cat) => GT.earn(-sum, cat);
  GT.costOf = v => Math.round(v * GT.DIFFS[GT.S ? GT.S.diff : 1].cost);          // building costs depend on the difficulty
  GT.currency = '$';
  GT.commas = v => (Math.round(v * 10) / 10).toLocaleString('en-US');
  GT.money = function (v, short) {
    const a = Math.abs(v), sign = v < 0 ? '−' : '';
    if (short && a >= 1e6) return sign + GT.currency + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'm';
    if (short && a >= 1e4) return sign + GT.currency + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'k';
    return sign + GT.currency + Math.round(a).toLocaleString('en-US');
  };

  /* ---------- news ---------- */
  // kind: good, bad or info. at: a square to look at, if there is one.
  GT.tell = function (text, kind, at, go) { // go: the panel where it can be answered
    const n = { day: GT.S.day, tod: GT.S.tod, text, kind: kind || 'info', at: at || null }; if (go) n.go = go;
    GT.S.news.unshift(n); if (GT.S.news.length > 60) GT.S.news.length = 60;
    GT.emit('news', n);
  };

  /* ---------- names ---------- */
  GT.FIRST = 'Ada Agnes Alfie Amara Angus Anya Arlo Basil Beryl Bruno Carlos Chidi Clive Dale Deepak Derek Dilys Doris Edith Elsie Enzo Esme Farah Fergus Fern Fiona Gita Gus Hana Hector Hugo Ida Igor Imani Iris Ivy Jamal Joan Jules Kofi Lars Leila Lena Lionel Lola Lou Mabel Magnus Mei Mina Moira Nadia Ned Nell Nico Noor Olga Omar Oscar Otis Pearl Percy Petra Priya Raj Rex Rosa Rufus Sadie Saul Sid Sofia Stan Sunil Tariq Thora Tina Uma Ursula Vera Vic Wanda Wendell Winnie Yara Yuki Zola'.split(' ');
  GT.LAST = 'Albatross Archer Bagshaw Bankole Birdwell Boggs Bunker Caddy Chen Chipperfield Clubb Costa Cruz Dimple Divot Duffer Eagleton Fairley Ferreira Finch Flagg Foozle Fraser Gimme Goldberg Greenwood Gripp Gutierrez Hackett Haddad Hookes Hossain Ironside Ivanova Jensen Kapoor Kim Knickerbocker Kowalski Lawson Lindqvist Links MacPutt Mashie Mbeki Moreau Mulligan Murphy Nakamura Niblick Novak Okafor Olsen Osei Parr Patel Peat Pinn Plumb Quigley Ramos Rossi Roughley Sandford Sato Shanks Shapiro Singh Slice Spoon Stymie Tamm Teesdale Thwack Topper Trapp Uddin Vance Wedge Whiff Wood Yips Young Zhang'.split(' ');
  GT.personName = r => `${(r || GT.R).pick(GT.FIRST)} ${(r || GT.R).pick(GT.LAST)}`;
})(typeof window !== 'undefined' ? window : globalThis);
