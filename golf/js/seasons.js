/* What the seasons bring besides weather: a few snowy days at Christmas, and one long summer evening a year.
 * W.summer = { off: true when the player does not want it, day: the evening this year, came: guests so far, done: [{year, came, sum}] } */
(function () {
  'use strict';
  const GT = globalThis.GT;
  const LATE = 16.5, // the evening begins
    GUESTS = 32;
  const inYear = d => d % GT.YEAR;

  /* ---------- Christmas snow ---------- */
  // Thursday to Saturday of the winter week, wherever winters are mild but not hot. The mountains have snow all winter anyway.
  GT.whiteDay = (W, day) => (W.biome === 'park' || W.biome === 'links') && inYear(day) >= 24 && inYear(day) <= 26;
  // Snow on the ground for the time of year: 0 none, 1 frost, 2 deep.
  GT.seasonSnow = function (W, day, tod) {
    if (GT.season(day) !== 3 || W.biome === 'desert') return 0;
    if (W.biome === 'mountain' || GT.whiteDay(W, day)) return 2;
    return tod < 10 ? 1 : 0;
  };

  /* ---------- the long summer evening ---------- */
  const box = W => W.summer || (W.summer = { off: false, day: -1, came: 0, done: [] });
  GT.summer = box;
  GT.summerNight = (W, day) => !!W.summer && !W.summer.off && W.summer.day === (day === undefined ? GT.S.day : day) && !GT.closedOn(W, W.summer.day);
  GT.summerSet = function (W, on) {
    box(W).off = !on;
  };
  // Saturday if it is free, else Sunday or Friday.
  function plan(W) {
    const B = box(W),
      from = GT.S.day - inYear(GT.S.day);
    if (B.off || inYear(GT.S.day) !== 9 || GT.openHoles(W).length < 3) return;
    const day = [12, 13, 11].map(d => from + d).find(d => !GT.closedOn(W, d) && !GT.partyOn(W, d));
    if (day === undefined) return;
    B.day = day;
    B.came = 0;
    GT.tell(`Summer evening golf is on ${GT.DAYS[GT.weekday(day)]}. The lanterns go up by themselves, people may tee off later, and there is a barbecue.`, 'info');
  }
  GT.on('dayStart', () => {
    if (GT.W && !GT.S.demo) plan(GT.W);
  });
  // Many more people turn up to play once the evening begins.
  const crowd = GT.partyCrowd;
  GT.partyCrowd = (W, day) => crowd(W, day) * (GT.summerNight(W, day) && day === GT.S.day && GT.S.tod >= LATE ? 1.7 : 1);
  // The last time anybody may start a hole.
  GT.lastTee = () => (GT.W && GT.summerNight(GT.W) ? 20 : 19.25);
  // How much longer it stays light, in hours.
  GT.lateLight = () => (GT.W && GT.summerNight(GT.W) ? 1.1 : 0);

  let beat = 0;
  GT.systems.push({
    name: 'summer evening',
    reset() {
      beat = 0;
    },
    step(dt, W) {
      if ((beat += dt) < 1.1) return;
      beat = 0;
      if (GT.S.demo || !GT.summerNight(W)) return;
      const B = box(W),
        tod = GT.S.tod,
        club = W.builds.find(b => b.type === 'club');
      if (tod < LATE || tod > 19.2 || !club || B.came >= GUESTS || GT.golfers.length > 140) return;
      const L = [0, 1, 2, 3].map(() => GT.newPerson());
      if (!GT.spawnGroup({ kind: 'guest', players: L, stop: { b: club, use: 'club', long: true, party: true, secs: Math.max(8, (20.4 - tod) * 11), then: 'home' } })) return;
      if (!B.came) GT.tell('The barbecue is lit, and the lanterns are up. Summer evening golf has begun.', 'good');
      B.came += 4;
      GT.earn(GT.costOf(4 * (4 + W.stars)), 'food');
    },
  });
  GT.on('dayEnd', () => {
    const W = GT.W;
    if (!W || GT.S.demo || !GT.summerNight(W)) return;
    const B = box(W);
    if (!B.came) return;
    B.done.unshift({ year: GT.year(), came: B.came });
    B.done.length = Math.min(B.done.length, 5);
    W.rep = Math.min(100, W.rep + 1);
    GT.tell(`${B.came} people came for the summer evening. Somebody fell asleep in a bunker, very happy.`, 'good');
  });
  GT.goodSummer = function (o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return undefined;
    const n = v => (Number.isFinite(v) ? Math.floor(v) : 0);
    return {
      off: o.off === true,
      day: Number.isFinite(o.day) ? Math.floor(o.day) : -1,
      came: Math.max(0, n(o.came)),
      done: (Array.isArray(o.done) ? o.done : []).filter(q => q && typeof q === 'object').slice(0, 5).map(q => ({ year: n(q.year), came: n(q.came) })),
    };
  };
})();
