/* Playing a hole yourself: the three-click swing, aiming, the camera that follows the ball, the scorecard and the round.
 * The first half is the golf (GT.swinging), which needs no page; the second half is what you see and touch. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF, PUTTER } = GT, N = GT.N;
  const CUP = 0.045, WEDGE = 10, FEET = 30;                       // the player's cup is a little larger than everyone else's; one square is 30 feet

  // Better clubs hit a little further and make the safe part of the accuracy mark wider. They are sold in the pro shop.
  GT.CLUBSETS = [
    { name: 'The shed set', cost: 0, star: 1, reach: 0.94, forgive: 1, line: 'Found behind the mower. One of them may be a hockey stick.' },
    { name: 'Clubhouse irons', cost: 2400, star: 2, reach: 0.98, forgive: 1.3, line: 'Straight shafts and matching grips. You will feel like somebody.' },
    { name: 'Forged blades', cost: 9000, star: 3, reach: 1.02, forgive: 1.6, line: 'Well balanced and quietly smug. Small mistakes stay small.' },
    { name: 'Tour set', cost: 26000, star: 4, reach: 1.06, forgive: 2, line: 'What the professionals use. No more excuses after this.' },
  ];

  /* ---------- the golf ---------- */
  const R = GT.swinging = {};
  // The marker climbs from the line to the full mark in RISE milliseconds, turns, and falls back through the line.
  // A place on the meter is a share of the full mark: 0 is the line, 1 is full, TOP is as far as it goes, and below the line is late.
  const RISE = R.RISE = 900, FALL = R.FALL = 760, TOP = R.TOP = 1.1, LATE = R.LATE = -0.13;
  // How hard the swing is, from GT.settings.swing. pace: how much slower the marker moves. band: how much wider the straight part of the line is.
  const LEVELS = R.LEVELS = { easy: { name: 'Easy', pace: 1.3, band: 1.7 }, normal: { name: 'Normal', pace: 1, band: 1 }, tough: { name: 'Tough', pace: 0.8, band: 0.6 } };
  R.level = () => { const k = GT.settings && GT.settings.swing; return Object.prototype.hasOwnProperty.call(LEVELS, k) ? k : 'normal'; };
  // A set of clubs in the hands of someone who plays at a level. who is GT.meKit(): how far lessons and practice have brought your golfer.
  R.kit = (set, level, who) => { const V = LEVELS[level || R.level()], M = who || {}; return Object.assign({}, set, { reach: set.reach * (M.reach || 1), forgive: set.forgive * V.band, pace: V.pace, band: M.band || 1, putt: M.putt || 1, short: M.short || 1 }); };
  // Which of your golfer's skills a shot asks for.
  R.touch = line => line.putt ? 'putt' : line.lie === SURF.SAND || line.dist < 4.5 ? 'short' : 'band';
  // Where the marker is, ms after the first click. Left alone it comes down again, so there is a second chance to set the power.
  R.rising = (ms, slow) => { ms /= slow || 1; const top = RISE * TOP; return ms <= top ? ms / RISE : TOP - (ms - top) / FALL; };
  // And after the second click, falling from the power that was set.
  R.falling = (from, ms, slow) => from - ms / (slow || 1) / FALL;
  // Half the width of the part of the line where a swing is perfectly straight.
  R.band = (line, set) => 0.011 * (set ? set.forgive * (set[R.touch(line)] || 1) : 1) / Math.max(0.92, GT.LIES[line.lie].miss);

  // Partial swings get their own scale, so that a chip is not a twitch at the start of the meter.
  const SIZES = [[0.14, 'Tap'], [0.25, 'Chip'], [0.42, 'Short swing'], [0.68, 'Half swing'], [1, 'Full swing']], PUTTS = [0.3, 0.6, 1.2, 2.4, 4];
  R.size = function (club, power) {
    if (club === PUTTER) { const L = GT.CLUBS[PUTTER].carry, d = PUTTS.find(p => power * L <= p * 0.9) || PUTTS[4]; return { full: d / L, name: 'Putt' }; }
    const s = SIZES.find(q => power <= q[0] * 0.93) || SIZES[4]; return { full: s[0], name: s[1] };
  };

  // Land without trees or walls, to work out where a ball would go if nothing were in its way.
  const EMPTY = new Uint8Array(N * N), NOWALL = new Int16Array(N * N), sure = () => 0;
  const bare = W => Object.assign({}, W, { o: EMPTY, b: NOWALL });
  R.fly = (W, from, club, dir, power, reach, opt) => GT.shoot(W, Object.assign({ x: from.x, y: from.y, club, dir, power, reach, rnd: sure }, opt));
  const far = (B, from, club, dir, power, reach) => { const q = R.fly(B, from, club, dir, power, reach); return GT.dist(q.end.x, q.end.y, from.x, from.y); };
  // The power that makes a ball come to rest dist squares away in still air, hills and lie included. Above TOP means it is out of reach.
  R.power = function (W, from, club, dir, dist, reach) {
    const B = bare(W); let lo = 0.002, hi = 1; if (far(B, from, club, dir, 1, reach) < dist) { lo = 1; hi = TOP; if (far(B, from, club, dir, hi, reach) < dist) return TOP + 1; }
    for (let k = 0; k < 11; k++) { const mid = (lo + hi) / 2; if (far(B, from, club, dir, mid, reach) < dist) lo = mid; else hi = mid; } return (lo + hi) / 2;
  };
  R.reach = (W, from, club, dir, reach) => far(bare(W), from, club, dir, 1, reach);
  // Clubs the caddie would take from a lie. You may insist on others, except a driver off the grass.
  R.allowed = (club, lie) => club === 0 ? lie === SURF.TEE : club !== PUTTER || lie !== SURF.SAND;
  // The shortest club that gets there without a strain, or the longest one there is.
  R.club = function (W, from, dir, dist, reach) {
    let best = WEDGE;
    for (let c = WEDGE; c >= 0; c--) { if (!GT.clubFits(W, from.x, from.y, dir, c)) continue; best = c; if (GT.CLUBS[c].carry * reach * 1.35 < dist) continue; if (R.reach(W, from, c, dir, reach) >= dist) break; }
    return best;
  };
  // Where the caddie points you: a sensible spot, no allowance for wind, and on the green only part of the slope on longer putts.
  R.caddie = function (W, from, pin, reach, hole) {
    const d = GT.dist(from.x, from.y, pin.x, pin.y), plan = GT.plan(W, { skill: 0.75, reach }, pin, from.x, from.y, { x: 0, y: 0 }, hole);
    if (plan.club !== PUTTER) { const dir = Math.atan2(plan.aim.y - from.y, plan.aim.x - from.x), dist = Math.max(0.5, GT.dist(plan.aim.x, plan.aim.y, from.x, from.y)); return { putt: false, x: from.x + Math.cos(dir) * dist, y: from.y + Math.sin(dir) * dist }; }
    const read = GT.clamp(1.1 - d * 0.4, 0.45, 1), straight = Math.atan2(pin.y - from.y, pin.x - from.x), off = R.borrow(W, from, pin) * read;
    return { putt: true, x: from.x + Math.cos(straight + off) * d, y: from.y + Math.sin(straight + off) * d };
  };
  // How far to one side of the hole to aim a putt so that the slope brings it back, in radians.
  R.borrow = function (W, from, pin) {
    const d = GT.dist(from.x, from.y, pin.x, pin.y), straight = Math.atan2(pin.y - from.y, pin.x - from.x); let off = 0;
    for (let k = 0; k < 4; k++) { const q = R.fly(bare(W), from, PUTTER, straight + off, R.power(W, from, PUTTER, straight + off, d + PAST, 1), 1); off = GT.clamp(off - GT.offLine(q, from.x, from.y, straight, d) * 0.8, -0.6, 0.6); }
    return off;
  };
  const PAST = R.PAST = 0.06;                                   // putts are weighed to stop two feet past

  // Everything about the shot being lined up: club, power, swing size, where it lands and stops, what is in the way. club null lets the caddie choose.
  R.lineUp = function (W, from, to, club, set) {
    const lie = GT.surfAt(W, from.x, from.y), dir = Math.atan2(to.y - from.y, to.x - from.x), reach = set.reach; let dist = Math.max(0.06, GT.dist(to.x, to.y, from.x, from.y));
    if (club === null || club === undefined) club = R.club(W, from, dir, dist, reach);
    const putt = club === PUTTER, more = putt ? PAST : 0; let power = R.power(W, from, club, dir, dist + more, reach), short = false;
    if (power > 1) { const most = R.reach(W, from, club, dir, reach) - more; if (power > TOP || dist > most) { short = dist > most + 0.05; dist = Math.max(0.1, Math.min(dist, most)); power = 1; } }
    const size = R.size(club, power), clear = R.fly(bare(W), from, club, dir, power, reach), real = R.fly(W, from, club, dir, power, reach), miss = GT.LIES[lie].miss;
    return { club, dir, dist, power, putt, short, lie, full: size.full, swing: size.name, mark: power / size.full, to: { x: from.x + Math.cos(dir) * dist, y: from.y + Math.sin(dir) * dist }, path: clear.pts, land: R.landing(W, clear, from), rest: clear.end, res: clear.res,
      blocked: !putt && real.hit.length ? real.hit[0] : null, ring: putt ? 0 : 0.12 + dist * 0.032 * miss * miss, rise: GT.heightAt(W, to.x, to.y) - GT.heightAt(W, from.x, from.y) };
  };
  // Number of the point in a flight where the ball first touches down.
  R.landing = function (W, q, from) { if (!q.carry) return 0; const p = q.pts, n = p.length / 3; for (let k = 2; k < n; k++) if (GT.dist(p[k * 3], p[k * 3 + 1], from.x, from.y) >= q.carry * 0.985 && p[k * 3 + 2] - GT.heightAt(W, p[k * 3], p[k * 3 + 1]) < 0.1) return k; return n - 1; };

  // Turn two clicks into a hit. set is where the power was set and cross where the accuracy click fell, both as places on the meter:
  // above 0 is early and pulls left, below 0 is late and pushes right.
  R.hit = function (line, power, cross, set, rnd) {
    const L = GT.LIES[line.lie].miss, putt = line.putt, band = R.band(line, set), over = Math.max(0, power - 1) * 10, wild = (1 + over * 0.6) * L;
    const e = Math.sign(-cross) * Math.max(0, Math.abs(cross) - band), rub = Math.max(0, L - 0.9) * 0.03 + 0.02, n = rnd || GT.R;
    const o = { club: line.club, dir: line.dir, power: Math.max(0.002, power * line.full), side: 0, off: e, perfect: !e, spot: Math.abs(power - line.mark) < 0.02 };
    if (putt) { o.dir += e * 3.7 + n.normal() * 0.02; o.power *= 1 - Math.abs(e); return o; }
    o.dir += e * 2.7 * wild + n.normal() * rub * 0.8; o.side = GT.clamp(e * 10.5 * wild, -1.3, 1.3); o.power *= (1 - Math.min(0.6, Math.abs(e) * 4 * L)) * (1 + n.normal() * rub); return o;
  };
  // What a swing was like, in a word or two.
  R.verdict = function (line, power, cross, set) {
    const e = Math.abs(cross) - R.band(line, set), gap = power - line.mark, side = cross > 0 ? 'Early' : 'Late';
    if (e <= 0) return Math.abs(gap) < 0.02 ? 'Perfect' : Math.abs(gap) < 0.055 ? 'Well struck' : gap > 0 ? 'Straight, but strong' : 'Straight, but short';
    if (e < 0.02) return `A touch ${side.toLowerCase()}`; if (e < 0.065) return `${side}: ${line.putt ? 'pushed' : 'it curls'} ${cross > 0 ? 'left' : 'right'}`.replace('pushed left', 'pulled left'); return cross > 0 ? 'Far too early' : 'Far too late';
  };

  // Somewhere fair to play from: clear of trunks and walls.
  R.relief = function (W, p) {
    const bad = (x, y) => { if (!GT.inside(x, y) || W.b[GT.at(x, y)] || W.s[GT.at(x, y)] === SURF.WATER) return true; const o = W.o[GT.at(x, y)]; return o ? GT.dist(x, y, Math.floor(x) + 0.5, Math.floor(y) + 0.5) < GT.OBJECTS[o].wide + 0.06 : false; };
    if (!bad(p.x, p.y)) return { x: p.x, y: p.y };
    for (let r = 0.1; r < 6; r += 0.1) for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (!bad(x, y)) return { x, y }; } return { x: p.x, y: p.y };
  };

  /* ---------- keeping score ---------- */
  R.most = par => par + 6;                                      // then you pick up
  const NAMES = { '-4': 'Condor', '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };
  R.scoreName = (n, par) => n === 1 ? 'Hole in one' : NAMES[n - par] || `${n - par} over`;
  R.toPar = v => v === 0 ? 'level' : v > 0 ? `+${v}` : `−${-v}`;
  const LINES = {
    ace: ['Tradition says you buy everyone a drink. Sorry.', 'Tell people. Tell them often.'], great: ['People will ask you about that one. Let them.', 'The birds stopped singing to watch.'], birdie: ['One under. Walk slowly so everyone sees.', 'Lovely. Try to look as if you expected it.'],
    par: ['Neat, tidy and entirely respectable.', 'Just as the architect intended. That was you.'], bogey: ['One over. Nobody was hurt.', 'A small tax on having fun.'], double: ['Two over. The view was nice, though.', 'The hole won that one on points.'],
    many: ['Let us agree that the hole is unfair.', 'You certainly got your money’s worth.', 'The important thing is that it is over.'], up: ['You put the ball in your pocket. It is happier there.', 'The rest of the hole has been cancelled.'],
  };
  R.scoreLine = (n, par, up) => GT.R.pick(LINES[up ? 'up' : n === 1 ? 'ace' : n - par <= -2 ? 'great' : n < par ? 'birdie' : n === par ? 'par' : n === par + 1 ? 'bogey' : n === par + 2 ? 'double' : 'many']);

  // One hole as it is being played. take(q) counts a shot that GT.shoot worked out and says what happens next.
  // tees: 'front', 'mid' or 'back'.
  R.begin = (W, hole, tees) => ({ W, hole, par: hole.par, n: 0, putts: 0, lost: 0, x: (tees ? GT.teeAt(W, hole, tees) : hole.tee).x, y: (tees ? GT.teeAt(W, hole, tees) : hole.tee).y, done: false, up: false });
  R.take = function (P, q, club) {
    P.n++; if (club === PUTTER) P.putts++; const most = R.most(P.par);
    if (q.res === 'holed') { P.done = true; P.x = P.hole.pin.x; P.y = P.hole.pin.y; return 'holed'; }
    const wet = q.res === 'water' || q.res === 'out'; if (wet) { P.n++; P.lost++; } const p = R.relief(P.W, q.drop); P.x = p.x; P.y = p.y;
    if (P.n >= most) { P.n = most; P.done = P.up = true; return 'up'; } return q.res;
  };
  // Somebody else plays the hole to its end from where the ball lies: your golfer, when you have had enough of clicking.
  R.handOver = function (P, who, wind, rnd) {
    if (P.done) return; const most = R.most(P.par), q = GT.playOut(P.W, who, Object.assign({}, P.hole, { tee: { x: P.x, y: P.y }, tees: null }), wind, rnd, most - P.n); P.n += q.n; P.putts += q.putts; P.lost += q.water + q.out; P.up = P.n >= most; P.done = P.auto = true;
  };
  // What a shot taught your golfer: a list of keys for GT.learnMe. from is how far the flag was before it.
  R.lesson = function (line, o, power, q, from, pin) {
    if (q.res !== 'ok' && q.res !== 'holed') return []; const left = q.res === 'holed' ? 0 : GT.dist(q.end.x, q.end.y, pin.x, pin.y), out = [];
    if (line.putt) return q.res === 'holed' && from > 6 / FEET ? ['putt'] : [];
    if (R.touch(line) === 'short' && from < 7) return left < 0.4 ? ['short'] : [];
    if (line.club <= 2 && line.full === 1 && power >= 0.9 && o.perfect) out.push('power');
    if (line.full === 1 && GT.dist(q.end.x, q.end.y, line.to.x, line.to.y) < 0.3 + line.dist * 0.035) out.push('accuracy'); return out;
  };
  // A round against par so far. card is a list of {id, par, n}.
  R.total = card => card.reduce((a, c) => ({ n: a.n + c.n, par: a.par + c.par, to: a.to + c.n - c.par }), { n: 0, par: 0, to: 0 });

  /* ==================== what you see and touch ==================== */
  if (typeof document === 'undefined') { GT.play = { on: false, start() {}, stop() {} }; return; }
  const $ = s => box.querySelector(s), stage = () => document.getElementById('stage'), TAU = Math.PI * 2;
  let box = null, G = null, raf = 0, sayTimer = 0;                                       // box: the screen elements. G: the round in progress, null when not playing
  const LAG = 20;                                                          // a finger answers a picture that is already this many milliseconds old
  const calm = () => GT.settings && GT.settings.motion === false;
  const sound = k => GT.sound && GT.sound.ui && GT.sound.ui(k);
  // Distances in yards and feet, or in metres for those who chose that in the settings.
  const metric = () => GT.unitShort() === 'm', M = GT.YD * 0.9144, short = d => metric() ? `${Math.max(0.1, d * M).toFixed(1)} m` : `${Math.max(1, Math.round(d * FEET))} ft`;
  const length = (d, putt) => putt ? short(d) : `${GT.farN(d)} ${GT.unitShort()}`;
  // The same with inches, for when a foot is a long way.
  const feet = d => { if (metric()) return `${(d * M).toFixed(d * M < 10 ? 2 : 1)} m`; const n = Math.max(1, Math.round(d * FEET * 12)), f = n / 12 | 0; return f >= 20 ? `${Math.round(d * FEET)} ft` : [f ? `${f} ft` : '', n % 12 ? `${n % 12} in` : ''].filter(Boolean).join(' '); };
  const slope = (up, putt) => { const a = Math.abs(up), way = up > 0 ? 'uphill' : 'downhill'; return a * FEET < (putt ? 0.125 : 1) ? 'level' : `${putt ? metric() ? `${Math.round(a * M * 100)} cm` : `${Math.round(a * FEET * 12)} in` : metric() ? `${(a * M).toFixed(1)} m` : `${Math.round(a * FEET)} ft`} ${way}`; };
  const ICON = {
    longer: '<path d="M20 7l-9 9 9 9"/>', shorter: '<path d="M12 7l9 9-9 9"/>', menu: '<path d="M7 10h18M7 16h18M7 22h18"/>', turn: '<path d="M25 9a11 11 0 1 0 2 8M26 4v6h-6"/>',
    flag: '<path d="M11 28V4"/><path d="M12 5l13 5-13 5z" fill="#ff5a4f"/>', ball: '<circle cx="16" cy="17" r="8" fill="#fff"/><path d="M13 15h.1M18 14h.1M16 19h.1"/>', arrow: '<path d="M4 16h20M17 8l8 8-8 8"/>',
  };
  const icon = k => `<svg viewBox="0 0 32 32" aria-hidden="true">${ICON[k]}</svg>`;

  function build() {
    box = document.getElementById('play') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'play' }));
    box.innerHTML = `
      <div class="pl-top">
        <div class="pl-hole"><b class="pl-no"></b><span><strong class="pl-name"></strong><small class="pl-par"></small></span></div>
        <div class="pl-tally"><span class="pl-shot"></span><b class="pl-to"></b></div>
        <div class="pl-wind" title="Wind"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><path d="M7 17h13v-7l13 10-13 10v-7H7z"/></svg><span><b class="pl-mph"></b><small class="pl-from"></small></span></div>
        <div class="pl-vs" hidden></div>
        <button class="pl-menu" aria-label="Round menu">${icon('menu')}</button>
      </div>
      <div class="pl-say" aria-live="polite"><b></b><span></span></div>
      <div class="pl-side"><button class="pl-see" aria-label="Look at the green" title="Look at the green (G)">${icon('flag')}</button><button class="pl-turn" aria-label="Turn the view" title="Turn the view (E)">${icon('turn')}</button></div>
      <p class="pl-hint"></p>
      <div class="pl-dock">
        <div class="pl-info">
          <div class="pl-dist">${icon('flag')}<b></b><small></small></div>
          <div class="pl-club"><button class="pl-longer" aria-label="Longer club" title="Longer club ([)">${icon('longer')}</button><span><b></b><small></small></span><button class="pl-shorter" aria-label="Shorter club" title="Shorter club (])">${icon('shorter')}</button></div>
          <div class="pl-lie"><i></i><span></span></div>
        </div>
        <button class="pl-swing" aria-label="Swing"><canvas></canvas></button>
      </div>
      <div class="pl-card" hidden></div>`;
    $('.pl-menu').onclick = () => { sound('tap'); menuCard(); }; $('.pl-see').onclick = () => { sound('tap'); peek(); }; $('.pl-turn').onclick = () => turn(1);
    $('.pl-longer').onclick = () => changeClub(-1); $('.pl-shorter').onclick = () => changeClub(1);
    $('.pl-swing').addEventListener('pointerdown', e => { e.preventDefault(); click(e.timeStamp); }); $('.pl-swing').addEventListener('contextmenu', e => e.preventDefault());
    listen();
  }
  const put = (sel, text) => { const el = $(sel); if (el && el.textContent !== text) el.textContent = text; };

  /* ---------- the round ---------- */
  // A match (match.js) and the hole of the day (daily.js) are rounds with rules of their own: an object in opts.rules whose functions are all optional.
  // open(): before the first hole; it calls TOOLS.nextHole. hole(P): may put the ball somewhere else, and gives the two lines to say. onward(go): somebody
  // else may play first; go() carries on. shot(res, q): after each shot, true when it decides what comes next. settle(P): before a finished hole is counted.
  // tally(P): what the box beside the hole says. over(P): shows the card after a hole. menu(): buttons for the round menu. go(what, v): a button was pressed, true when it was one of theirs.
  // frame(dt): every frame in the phase 'foe'. leave(): the round has ended, however that came about.
  const TOOLS = { say: (a, b) => say(a, b), show: (pts, z, ms) => show(pts, z, ms), card: (html, over) => { card(html, over); GT.panels.paint($('.pl-card'), G.rules.faces || []); }, menu: () => menuCard(), hideCard: () => hideCard(), lineUp: fresh => lineUp(fresh), stand: (dir, pose, t) => stand(dir, pose, t), showBall: on => showBall(on), nextHole: () => nextHole(),
    over: () => over(), holed: words => holed(words), handicap: () => handicap(), sheet: () => sheet(), finish: quit => finish(quit), tally: () => tally(), phase: k => { G.phase = k; dress(); hint(); }, strip: html => strip(html), length: (d, putt) => length(d, putt), short: d => short(d), put: (sel, text) => put(sel, text), place: k => PLACE[k] };
  const onward = go => G.rules && G.rules.onward ? G.rules.onward(go) : go();
  // The strip under the top row: who you are playing against, or what today's challenge is.
  function strip(html) { const el = $('.pl-vs'); el.hidden = !html; if (html !== undefined && el.dataset.was !== (html || '')) { el.dataset.was = html || ''; el.innerHTML = html || ''; if (GT.panels && G && G.rules) GT.panels.paint(el, G.rules.faces || []); } }
  const play = GT.play = {
    on: false,
    // opts: holes (a list), event (true in a tournament), done(card, quit), rules (see above)
    start(opts) {
      const holes = (opts && opts.holes || []).filter(h => h && !h.wrong); if (!holes.length || !GT.S) return false; if (play.on) play.stop(); if (!box) build();
      const S = GT.S, me = S.me || {}; who = GT.meKit ? GT.meKit() : null; const set = kit(), v = GT.view || {};
      const g = { id: 'you', kind: 'you', name: me.name || 'You', skill: 0.6, reach: set.reach, look: me, x: holes[0].tee.x, y: holes[0].tee.y, face: 0, pose: 'stand', t: 0, say: null, ball: null, strokes: 0, card: [], mood: 80 };
      G = { opts: opts || {}, event: !!(opts && opts.event), holes, at: -1, W: GT.W, set, me: g, ball: { x: 0, y: 0, h: 0, trail: [] }, card: g.card, phase: 'wait', view: { x: v.x, y: v.y, z: v.z, r: v.r }, last: 0, t: 0, played: 0, rules: opts && opts.rules || null };
      resume(); play.on = true; GT.lock++; GT.follow = null; GT.ghost = null; GT.extras = (GT.extras || []).concat(g); GT.extraBalls = (GT.extraBalls || []).concat(G.ball);
      GT.hooks = GT.hooks || { ground: [], top: [] }; GT.hooks.ground.push(drawGround); GT.hooks.top.push(drawTop);
      box.classList.add('on'); document.body.classList.add('playing'); GT.emit('play', { on: true }); raf = requestAnimationFrame(frame); strip(null); if (G.rules && G.rules.join) G.rules.join(G, TOOLS); if (G.rules && G.rules.open) { G.phase = 'sheet'; dress(); G.rules.open(); } else nextHole(); return true;
    },
    // Leave without any ceremony. finish() is the way out that keeps the card.
    stop() {
      if (!play.on || G.keep) return; const g = G; play.on = false; GT.clearView = null; cancelAnimationFrame(raf); GT.lock = Math.max(0, GT.lock - 1); GT.follow = null;
      GT.extras = GT.extras.filter(p => p !== g.me); GT.extraBalls = GT.extraBalls.filter(b => b !== g.ball); GT.hooks.ground = GT.hooks.ground.filter(f => f !== drawGround); GT.hooks.top = GT.hooks.top.filter(f => f !== drawTop);
      box.classList.remove('on'); $('.pl-card').hidden = true; document.body.classList.remove('playing'); fingers.clear(); drag = null; G = null;
      if (GT.view && g.view.z && g.W === GT.W) { turnTo(g.view.r); GT.look(g.view.x, g.view.y, g.view.z, 0); } strip(null); if (g.rules && g.rules.leave) g.rules.leave(); GT.emit('play', { on: false });
    },
    get state() { return G; },
    get event() { return G ? G.event : undefined; },
    click: stamp => click(stamp),
    length: (d, putt) => length(d, putt), feet: d => feet(d),              // distances in words, in yards or metres as the player likes
  };
  // What you scored on a hole of today's tournament according to the leaderboard. undefined if you have not played it yet.
  function official(h) { const e = G.event && G.W.event, me = e && Array.isArray(e.field) && e.field.find(p => p.you), L = me && Array.isArray(me.card) && GT.eventHoles ? GT.eventHoles(G.W) : [], k = L.indexOf(h.id); return k < 0 ? undefined : me.card[(GT.S.day - e.day) * L.length + k]; }
  // Someone who closed the page in the middle of a tournament carries on at the hole they had reached.
  function resume() { for (const h of G.holes) { const n = official(h); if (typeof n !== 'number') break; G.card.push({ id: h.id, par: h.par, n }); G.at++; } }
  const showBall = on => { GT.extraBalls = GT.extraBalls.filter(b => b !== G.ball); if (on) GT.extraBalls.push(G.ball); };
  function finish(quit) {
    const g = G, card = g.card.slice(), S = GT.S, sum = R.total(card); play.stop();
    if (!S.demo && !quit && !g.loose && card.length >= 3 && card.length === g.holes.length) { S.book.rounds.push({ day: S.day, site: g.W.name, holes: card.length, par: sum.par, n: sum.n, to: sum.to, event: g.event ? (g.W.event && g.W.event.name) || true : null, auto: g.auto || undefined }); if (S.book.rounds.length > 40) S.book.rounds.shift(); }
    if (!S.demo) GT.emit('roundOver', { card, event: g.event, quit: !!quit }); if (g.opts.done) g.opts.done(card, !!quit);
  }

  // The handicap, once the round or the single hole is over, and how it moved. Counted only once.
  function handicap() {
    if (GT.S.demo || !GT.addRound || !G.card.length) return ''; if (!G.counted) {
      G.counted = true; const was = GT.handicap && GT.handicap(), one = G.card.length === 1, h = one && G.holes.find(q => q.id === G.card[0].id); const r = GT.addRound({ name: G.event && G.W.event ? G.W.event.name : h ? h.name : G.W.name, card: G.card.map(c => Object.assign({}, c)), event: G.event, auto: !!G.auto });
      const is = GT.handicap && GT.handicap(); G.moved = typeof was === 'number' && typeof is === 'number' ? Math.round((is - was) * 10) / 10 : 0; G.wants = r && r.short || 0;
    }
    if (!GT.hcpText) return ''; const d = G.moved || 0; return `<p class="pl-hcp${d < 0 ? ' good' : ''}"><span>Handicap</span><b>${GT.safe(GT.hcpText())}</b><small>${d < 0 ? `down ${(-d).toFixed(1)}` : d > 0 ? `up ${d.toFixed(1)}` : G.wants ? `${GT.plural(G.wants, 'more hole')} to count` : 'no change'}</small></p>`;
  }
  // Your golfer takes over from where the ball is: for this hole, or for everything that is left.
  function handOver(all) {
    hideCard(); if (G.phase === 'fly') settle(); G.then = null; G.wait = 0; G.hurry = false; const P = G.P, W = G.W, wind = GT.wind || { x: 0, y: 0 }, pro = { skill: who && who.skill || 0.5, reach: G.set.reach }; if (!P.done) { R.handOver(P, pro, wind, GT.R); G.auto = true; showBall(false); }
    const pin = P.hole.pin;
    if (!all || G.at >= G.holes.length - 1) { G.putting = false; P.x = pin.x; P.y = pin.y; stand(Math.PI * 0.75, P.n <= P.par ? 'cheer' : 'stand'); show([pin], 1.4, 500); return over(); }
    G.auto = true; count(P); if (G.event && GT.finishEvent) { G.keep = true; try { GT.finishEvent(); } finally { G.keep = false; } }                                       // the tournament plays the rest and keeps the score
    for (let i = G.at + 1; i < G.holes.length; i++) { const h = G.holes[i], n = official(h), Q = R.begin(W, h, tees()); if (typeof n === 'number') { G.card.push({ id: h.id, par: h.par, n }); continue; } R.handOver(Q, pro, wind, GT.R); count(Q); }
    G.at = G.holes.length - 1; sheet();
  }
  const count = P => { G.card.push({ id: P.hole.id, par: P.par, n: P.n }); GT.emit('played', { hole: P.hole, n: P.n, card: G.card }); };

  // The tee to start from: the one for your handicap, or the one everybody uses in a tournament or a match.
  const tees = () => (G.event && G.W.event ? GT.eventTees(G.W.event.key) : G.rules ? 'mid' : GT.teeKey({ hcp: GT.handicap ? GT.handicap() : 18 }));
  function nextHole() {
    G.at++; if (G.at >= G.holes.length) return finish(false); const h = G.holes[G.at], W = G.W; hideCard();
    const P = G.P = R.begin(W, h, tees()), words = G.rules && G.rules.hole ? G.rules.hole(P) : null; G.me.holeId = h.id; G.club = null; G.line = null; G.to = null; G.ball.x = P.x; G.ball.y = P.y; G.ball.h = GT.heightAt(W, P.x, P.y); G.ball.trail = []; showBall(true); put('.pl-say b', ''); put('.pl-say span', '');
    const no = W.holes.indexOf(h) + 1; put('.pl-no', String(no)); put('.pl-name', h.name); put('.pl-par', `Par ${h.par}, ${length(GT.teeLen(W, h, tees()))}`); tally(); wind();
    stand(Math.atan2(h.pin.y - P.y, h.pin.x - P.x)); faceUp(P, h.pin); G.phase = 'intro'; dress();
    const b = GT.S.book.holes[GT.bookKey(h)]; if (words) say(words[0], words[1]); else say(`Hole ${no}`, (GT.teeAt(W, h, tees()) === h.tee ? '' : `From the ${tees()} tee. `) + (b ? `The record is ${b.best}, by ${b.by}.` : 'Nobody holds the record here yet.'));
    if (calm() || GT.dist(P.x, P.y, h.pin.x, h.pin.y) < 4) { onward(() => lineUp(true)); return; }
    show([h.pin], 1.1, 0); G.wait = 900; G.then = () => { show([P], 0.9, 1500); G.wait = 1550; G.then = () => onward(() => lineUp(true)); };
  }

  /* ---------- lining up ---------- */
  function lineUp(fresh) {
    const P = G.P, W = G.W, from = { x: P.x, y: P.y }; G.phase = 'aim'; G.club = null; G.ball.x = P.x; G.ball.y = P.y; G.ball.h = GT.heightAt(W, P.x, P.y); G.ball.trail = []; G.then = null; G.wait = 0;
    G.set = kit(); const c = R.caddie(W, from, P.hole.pin, G.set.reach, P.hole); G.putting = c.putt; G.to = { x: c.x, y: c.y }; aim(); tally(); dress(); clearTimeout(sayTimer); if (fresh) quiet(); else sayTimer = setTimeout(quiet, 1300); view(fresh ? 0 : 700);
    if (GT.surfAt(W, P.x, P.y) === SURF.SAND) sayLater('In the sand', GT.dist(P.x, P.y, P.hole.pin.x, P.hole.pin.y) < 6 ? 'The sand wedge is made for this.' : G.line.club >= 9 ? 'You are close to the edge. Only a high shot gets over it.' : 'Take one club more than usual.', fresh ? 300 : 1350); hint();
  }
  // Work out the shot for the present target.
  function aim() {
    const P = G.P, club = G.club !== null ? G.club : G.putting ? PUTTER : null; G.line = R.lineUp(G.W, { x: P.x, y: P.y }, G.to, club, G.set); G.to = G.line.to; G.me.face = G.line.dir; if (G.phase === 'aim') ready(); info();
  }
  function changeClub(by) {
    if (G.phase !== 'aim') return; const lie = G.line.lie, now = G.line.club; if (lie === SURF.GREEN) { say('Putter only', 'The greenkeeper is watching.'); sound('no'); return; }
    let c = now; do c += by; while (c >= 0 && c <= PUTTER && !R.allowed(c, lie)); if (c < 0 || c > PUTTER) { sound('no'); return; }
    const was = G.want || GT.dist(G.to.x, G.to.y, G.P.x, G.P.y), dir = G.line.dir; G.want = was; G.club = c; G.to = { x: G.P.x + Math.cos(dir) * was, y: G.P.y + Math.sin(dir) * was }; aim(); sound('tap');
  }
  function nudge(turnBy, further) {
    if (G.phase !== 'aim') return; const L = G.line, dir = L.dir + turnBy, d = Math.max(0.1, L.dist + further); G.want = null; G.to = { x: G.P.x + Math.cos(dir) * d, y: G.P.y + Math.sin(dir) * d }; aim();
  }
  // Your golfer stands side on, just left of the ball.
  function stand(dir, pose, t) { const p = G.P, off = G.putting ? 0.3 : 0.42; G.me.x = p.x + Math.sin(dir) * off; G.me.y = p.y - Math.cos(dir) * off; G.me.face = dir; G.me.pose = pose || 'aim'; G.me.t = t || 0; }

  // Before a putt you stand well to the side and read it, so that nothing hides the line.
  function ready() { stand(G.line.dir, G.putting ? 'look' : 'aim', G.me.t); if (G.putting) { const p = G.P, d = G.line.dir; G.me.x = p.x + Math.sin(d) * 0.95 - Math.cos(d) * 0.12; G.me.y = p.y - Math.cos(d) * 0.95 - Math.sin(d) * 0.12; G.me.face = d + 0.7; } }

  /* ---------- the swing ---------- */
  let who = null;                                                             // GT.meKit() as it was when the round began
  const now = () => performance.now(), slow = () => G.set.pace;
  const kit = () => R.kit(GT.CLUBSETS[GT.clamp((GT.S.me && GT.S.me.clubs) | 0, 0, 3)], null, who); // read afresh for every swing, so a change counts at once
  // Every click of the swing comes through here, whether from a finger, the mouse or the space bar. stamp is when it really happened.
  function click(stamp) {
    if (!G || !$('.pl-card').hidden) return; const t0 = now(), t = (Math.abs(t0 - (stamp || t0)) < 400 ? stamp || t0 : t0) - LAG;
    if (G.phase === 'aim') { if (drag) return; G.set = kit(); G.phase = 'up'; G.t0 = t + LAG; G.want = null; quiet(); stand(G.line.dir, 'swing'); hint(); dress(); return; }
    if (G.phase === 'up') { if (t - G.t0 < 110) return; const p = R.rising(t - G.t0, slow()); if (p < 0.03) return; G.power = p; G.t1 = t; G.phase = 'down'; sound('tap'); hint(); dress(); return; }
    if (G.phase === 'down') { if (t - G.t1 < 90) return; strike(R.falling(G.power, t - G.t1, slow())); return; }
    G.hurry = true;
  }
  const marker = t => G.phase === 'up' ? R.rising(t - G.t0, slow()) : G.phase === 'down' ? R.falling(G.power, t - G.t1, slow()) : G.phase === 'fly' || G.phase === 'rest' ? G.cross : 0;

  function strike(cross) {
    cross = Math.max(LATE, cross); const P = G.P, L = G.line, W = G.W, from = { x: P.x, y: P.y }, o = R.hit(L, G.power, cross, G.set, GT.R);
    const wind = GT.wind || { x: 0, y: 0 }, q = GT.shoot(W, Object.assign(o, { x: from.x, y: from.y, reach: G.set.reach, wind, pin: P.hole.pin, cup: CUP, out: GT.outOf ? GT.outOf(W, P.hole) : null })); G.cross = cross; G.q = q; G.o = o; G.from = from; G.d0 = GT.dist(from.x, from.y, P.hole.pin.x, P.hole.pin.y);
    G.touch = L.putt ? -1 : R.landing(W, q, from); G.knock = q.hit.includes('tree') ? knock(W, q) : -1; G.said = null; G.phase = 'fly'; G.f = 0; G.hurry = false; G.landed = false; G.ball.trail = []; G.lastQ = q; hint(); dress(); G.me.strokes = P.n + 1;
    const v = R.verdict(L, G.power, cross, G.set); say(v, ''); G.good = v === 'Perfect'; G.verdict = v;
    GT.emit('shot', { g: G.me, x: from.x, y: from.y, club: L.club, q });
  }
  // The point in a flight where the ball ran into a tree: beside a trunk, and suddenly much slower.
  function knock(W, q) {
    const p = q.pts, n = p.length / 3, speed = k => Math.hypot(p[k * 3] - p[k * 3 - 3], p[k * 3 + 1] - p[k * 3 - 2]);
    for (let k = 2; k < n - 1; k++) if (speed(k + 1) < speed(k) * 0.6 && W.o[GT.at(p[k * 3], p[k * 3 + 1])]) return k; return Math.min(n - 1, 6);
  }

  const PLACE = { ROUGH: 'in the rough', DEEP: 'in the long grass', FAIRWAY: 'on the fairway', GREEN: 'on the green', TEE: 'on a tee', SAND: 'in the bunker', PATH: 'on the path', BARE: 'on bare ground', FLOWERS: 'in the flower bed', FLOOR: 'by the wall', WATER: 'in the water' };
  // Move the ball along the points GT.shoot worked out, thirty to the second, a little slower than life so that it can be followed.
  function fly(dt) {
    const q = G.q, n = q.pts.length / 3, B = G.ball, W = G.W, putt = G.line.putt, was = G.f; G.f = Math.min(n - 1, G.f + dt * 30 * (putt ? 0.85 : 0.6) * (G.hurry ? 4 : 1));
    const k = Math.floor(G.f), u = G.f - k, a = k * 3, b = Math.min(n - 1, k + 1) * 3, p = q.pts; B.x = GT.lerp(p[a], p[b], u); B.y = GT.lerp(p[a + 1], p[b + 1], u); B.h = GT.lerp(p[a + 2], p[b + 2], u); B.trail.push({ x: B.x, y: B.y, h: B.h }); if (B.trail.length > 16) B.trail.shift();
    if (G.knock >= 0 && was < G.knock && G.f >= G.knock) { GT.emit('ouch', { x: B.x, y: B.y, g: G.me }); say('Tree', 'They were here first.'); }
    if (!G.landed && G.touch >= 0 && G.f >= G.touch) { G.landed = true; const x = p[G.touch * 3], y = p[G.touch * 3 + 1], s = GT.surfAt(W, x, y); if (s !== SURF.WATER) GT.emit('thud', { x, y, surf: s, g: G.me }); }
    if (G.f >= n - 1) settle();
  }
  function settle() {
    const P = G.P, q = G.q, W = G.W, L = G.line, res = R.take(P, q, L.club), pin = P.hole.pin, end = q.end, left = GT.dist(end.x, end.y, pin.x, pin.y), went = GT.dist(end.x, end.y, G.from.x, G.from.y); G.phase = 'rest'; G.hurry = false; G.me.strokes = P.n; tally();
    if (q.res === 'water') GT.emit('splash', { x: end.x, y: end.y, g: G.me });
    if (GT.learnMe && !GT.S.demo) for (const k of R.lesson(L, G.o, G.power, q, G.d0, pin)) GT.learnMe(k, 0.02);
    if (G.rules && G.rules.shot && G.rules.shot(res, q)) return;
    if (res === 'holed') return holed();
    const s = GT.SURFACES[GT.surfAt(W, end.x, end.y)].key, green = s === 'GREEN';
    if (q.res === 'water') say('Splash', 'One shot added. The fish are keeping it.'); else if (q.res === 'out') say('Out of bounds', GT.inside(end.x, end.y) && GT.owned(W, end.x, end.y) ? 'One shot added. That ground belongs to another hole.' : 'One shot added. That land is not yours.');
    else if (L.putt) say(left < 0.35 ? GT.R.pick(['So close', 'Nearly', 'It looked in']) : 'Still putting', `${short(left)} left.`);
    else if (q.hit.includes('lip')) say('Into the edge', 'It needed a higher club.');
    else if (q.hit.includes('tree') || q.hit.includes('wall')) say(q.hit.includes('wall') ? 'Off the wall' : 'Tree', `${length(went)}, ${PLACE[s]}.`);
    else say(green && left < 0.35 ? 'What a shot' : G.verdict, `${length(went)}, ${PLACE[s]}${green ? `, ${short(left)} from the flag` : ''}.`);
    if (res === 'up') { G.wait = 1300; G.then = () => onward(over); return; }
    const wet = q.res !== 'ok'; if (wet) showBall(false); G.wait = wet ? 1500 : L.putt ? 800 : 1150; G.then = () => { showBall(true); onward(() => lineUp(false)); };
  }

  /* ---------- the end of a hole ---------- */
  function holed(words) {
    const P = G.P, h = P.hole, S = GT.S, ace = P.n === 1; showBall(false); G.me.pose = P.n <= P.par ? 'cheer' : 'stand'; G.me.t = 0; GT.emit('holed', { g: G.me, hole: h, n: P.n }); if (ace) GT.emit('ace', { g: G.me, hole: h });
    say(ace ? 'Hole in one' : words ? words[0] : 'In the hole', words ? words[1] : ''); if (!S.demo) {
      const old = S.book.holes[GT.bookKey(h)]; G.record = !old || P.n < old.best; if (G.record) S.book.holes[GT.bookKey(h)] = { best: P.n, by: G.me.name, day: S.day, you: true };
      if (!h.play.best || P.n < h.play.best) { h.play.best = P.n; h.play.bestBy = G.me.name; } if (ace) { h.play.aces++; S.book.aces.push({ day: S.day, name: G.me.name, hole: h.name, id: h.id, you: true }); }
    } G.wait = 1100; G.then = () => onward(over);
  }
  function over() {
    const P = G.P; G.phase = 'card'; G.then = null; if (G.rules && G.rules.settle) G.rules.settle(P); count(P); tally(); dress(); if (G.rules && G.rules.over) return G.rules.over(P);
    const last = G.at === G.holes.length - 1, name = P.up ? 'Picked up' : R.scoreName(P.n, P.par), good = !P.up && P.n <= P.par, place = G.event ? standing() : ''; if (good) sound('star');
    card(`<header class="${good ? 'good' : ''}"><h2>${name}</h2></header><div class="pl-body"><p class="pl-line">${P.auto ? 'Your golfer took it from there.' : GT.safe(R.scoreLine(P.n, P.par, P.up))}</p>
      <div class="pl-nums"><div><b>${P.n}</b><small>${P.n === 1 ? 'stroke' : 'strokes'}, par ${P.par}</small></div><div><b>${P.putts}</b><small>${P.putts === 1 ? 'putt' : 'putts'}</small></div><div><b>${R.toPar(R.total(G.card).to)}</b><small>${G.card.length > 1 ? `after ${G.card.length} holes` : 'to par'}</small></div></div>
      ${G.record && !GT.S.demo ? `<p class="pl-rec">${P.n === 1 ? 'A new course record, and it cannot be beaten.' : 'A new record for this hole.'}</p>` : ''}${place}${G.holes.length === 1 ? handicap() : ''}</div>
      <footer>${!last ? '<button data-go="next" class="main">Next hole</button>' : G.holes.length > 1 ? '<button data-go="sheet" class="main">See the card</button>' : `${G.event ? '' : '<button data-go="again">Play it again</button>'}<button data-go="end" class="main">Done</button>`}</footer>`); G.record = false;
  }
  // Your place in the tournament, with the people around you.
  function standing() {
    const rows = GT.board && GT.board(GT.W); if (!rows || !rows.length) return ''; const i = rows.findIndex(r => r.you); if (i < 0) return ''; const from = GT.clamp(i - 1, 0, Math.max(0, rows.length - 3));
    const nth = n => { n = +n || i + 1; const t = n % 100, e = t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return n + e; };
    return `<div class="pl-place"><p>You are <b>${nth(rows[i].pos)}</b> of ${rows.length}${GT.W.event && GT.W.event.net ? ', after handicap' : ''}.</p><ol>${rows.slice(from, from + 3).map((r, k) => `<li class="${r.you ? 'you' : ''}"><i>${GT.safe(String(r.pos || from + k + 1))}</i><span>${GT.safe(r.name)}</span><b>${typeof r.to === 'number' ? R.toPar(r.to) : GT.safe(String(r.to))}</b></li>`).join('')}</ol></div>`;
  }
  function sheet() {
    G.phase = 'sheet'; dress(); const sum = R.total(G.card), rows = []; for (let i = 0; i < G.card.length; i += 9) { const part = G.card.slice(i, i + 9), t = R.total(part), no = c => G.W.holes.findIndex(h => h.id === c.id) + 1;
      rows.push(`<table><tr><th>Hole</th>${part.map(c => `<th>${no(c) || '·'}</th>`).join('')}<th>${G.card.length > 9 ? (i ? 'In' : 'Out') : 'All'}</th></tr><tr><td>Par</td>${part.map(c => `<td>${c.par}</td>`).join('')}<td>${t.par}</td></tr><tr class="me"><td>You</td>${part.map(c => `<td><i class="${c.n < c.par ? 'under' : c.n > c.par ? 'over' : ''}">${c.n}</i></td>`).join('')}<td><b>${t.n}</b></td></tr></table>`); }
    const words = sum.to <= -G.card.length / 3 ? 'Somebody check this golfer for wires.' : sum.to <= 0 ? 'Drinks are on the club.' : sum.to <= G.card.length ? 'A proper round of golf.' : 'You saw a great deal of the course.';
    card(`<header class="${sum.to <= 0 ? 'good' : ''}"><h2>${sum.n} strokes, ${R.toPar(sum.to)}</h2></header><div class="pl-body"><p class="pl-line">${words}</p><div class="pl-sheet">${rows.join('')}</div>${handicap()}${G.event ? standing() : ''}</div><footer><button data-go="end" class="main">Back to the club</button></footer>`);
  }
  function menuCard() {
    if (!G || G.phase === 'up' || G.phase === 'down' || G.phase === 'card' || G.phase === 'sheet') return; const more = G.at < G.holes.length - 1; G.held = G.held || G.phase;
    card(`<header><h2>${GT.safe(G.P.hole.name)}</h2></header><div class="pl-body"><div class="pl-list"><button data-go="back" class="main">Back to the shot</button><button data-go="how">How to swing</button><div class="pl-level"><b>Swing</b><span class="seg">${Object.keys(LEVELS).map(k => `<button data-go="level" data-v="${k}" aria-pressed="${R.level() === k}">${LEVELS[k].name}</button>`).join('')}</span></div>
      ${G.rules && G.rules.menu ? `${G.rules.menu()}</div></div>` : `<button data-go="auto">Let my golfer finish${more ? ' this hole' : ''}</button>${more ? '<button data-go="autoall">Let my golfer finish the round</button>' : ''}
      ${G.event ? '' : '<button data-go="skip">Skip this hole</button>'}<button data-go="leave">${G.event ? 'Withdraw from the tournament' : 'Back to the club'}</button></div></div>`}`, true);
  }
  const HOW = `<header><h2>How to swing</h2></header><div class="pl-body"><ol class="pl-how"><li><b>Aim.</b> Drag the ring, or tap where the ball should stop. The arrow keys work too.</li><li><b>Tap the ball</b> to start. The marker climbs.</li><li><b>Tap at the yellow mark</b> for the right distance.</li><li><b>Tap on the white line</b> as it comes back. Early goes left, late goes right.</li></ol><p class="pl-line">The yellow mark allows for hills and for the ground the ball lies on. It does not allow for wind. That part is your job.</p></div><footer><button data-go="back" class="main">Got it</button></footer>`;
  function card(html, over) { if (!over) { quiet(); $('.pl-hint').classList.remove('on'); } const c = $('.pl-card'); c.innerHTML = `<div class="pl-box" role="dialog" aria-modal="true">${html}</div>`; c.hidden = false; c.classList.toggle('over', !!over); const b = c.querySelector('.main'); if (b) b.focus({ preventScroll: true }); }
  function hideCard() { $('.pl-card').hidden = true; if (G) G.held = null; }
  function go(what, v) {
    sound('tap'); if (G.rules && G.rules.go && G.rules.go(what, v)) return; if (what === 'next') nextHole(); else if (what === 'sheet') sheet(); else if (what === 'end') finish(false); else if (what === 'again') { G.card.length = 0; G.counted = G.auto = false; G.at--; nextHole(); } else if (what === 'auto') handOver(false); else if (what === 'autoall') handOver(true); else if (what === 'back') hideCard(); else if (what === 'how') card(HOW, true);
    else if (what === 'level') { GT.settings = GT.settings || {}; GT.settings.swing = v; if (GT.saveSettings) GT.saveSettings(); GT.emit('settings'); menuCard(); }
    else if (what === 'skip') { G.holes = G.holes.filter((h, i) => i !== G.at); G.at--; G.skipped = true; if (G.at + 1 < G.holes.length) nextHole(); else if (G.card.length) { hideCard(); sheet(); } else finish(true); }
    else if (what === 'leave') { if (G.event) card('<header><h2>Withdraw?</h2></header><div class="pl-body"><p class="pl-line">The others will play on without you, and your card will be torn up.</p></div><footer><button data-go="back">Keep playing</button><button data-go="quit" class="main">Withdraw</button></footer>', true); else finish(true); } else if (what === 'quit') finish(true);
  }

  /* ---------- words on the screen ---------- */
  function say(big, small) { put('.pl-say b', big); put('.pl-say span', small || ''); $('.pl-say').classList.add('on'); G.said = 'here'; clearTimeout(sayTimer); if (G.phase === 'aim') sayTimer = setTimeout(quiet, 2600); }
  function quiet() { if (box) $('.pl-say').classList.remove('on'); }
  function sayLater(a, b, ms) { const g = G, n = G.P.n; setTimeout(() => { if (G === g && G && G.phase === 'aim' && G.P.n === n) say(a, b); }, ms); }
  function hint() {
    const left = 3 - ((GT.settings && GT.settings.taught) || 0), L = G.line, el = $('.pl-hint'); let t = '';
    if (G.phase === 'aim') t = L.blocked === 'tree' ? (GT.tallWay(G.W, G.P.x, G.P.y, L.to.x, L.to.y, 0) ? 'That tree is too tall to hit over. Drag the ring to go round it.' : 'There is a tree in the way.') : L.blocked === 'lip' ? 'That would hit the edge of the bunker. Take a club that goes higher.' : L.blocked ? 'There is a building in the way.' : L.res === 'water' && !L.putt ? 'That would end up in the water.' : left > 0 ? (G.putting ? 'The dotted line shows how the ball will roll. Drag to adjust it.' : 'Drag the ring to aim, then tap the ball.') : '';
    else if (G.phase === 'foe') t = 'Tap to skip';
    else if (left > 0) t = G.phase === 'up' ? 'Tap at the yellow mark.' : G.phase === 'down' ? 'Now tap on the white line.' : '';
    if (el.textContent !== t) el.textContent = t; el.classList.toggle('on', !!t); if (G.phase === 'fly' && left > 0) { GT.settings = GT.settings || {}; GT.settings.taught = 4 - left; if (GT.saveSettings) GT.saveSettings(); }
  }
  function tally() { const P = G.P, sum = R.total(G.card), own = G.rules && G.rules.tally && G.rules.tally(P); if (own) { put('.pl-shot', own[0]); put('.pl-to', own[1] || ''); return; } put('.pl-shot', P.done || G.phase === 'card' ? `${GT.plural(P.n, 'stroke')}` : `Shot ${P.n + 1}`); put('.pl-to', G.card.length ? R.toPar(sum.to) : ''); }
  function info() {
    const L = G.line, P = G.P, pin = P.hole.pin, d = GT.dist(P.x, P.y, pin.x, pin.y), putt = L.putt, up = GT.heightAt(G.W, pin.x, pin.y) - GT.heightAt(G.W, P.x, P.y), lie = GT.LIES[L.lie];
    put('.pl-dist b', length(d, putt)); put('.pl-dist small', slope(up, putt));
    put('.pl-club b', GT.CLUBS[L.club].name); put('.pl-club small', putt ? 'Roll it' : L.short ? 'Flat out' : L.swing); const pow = GT.powAt(G.W, P.x, P.y, L.club), off = Math.round((1 - pow) * 100);
    put('.pl-lie span', putt ? 'Putting' : `${L.lie === SURF.TEE ? 'On the tee' : GT.SURFACES[L.lie].name}: ${off > 1 ? `${off}% shorter` : 'a clean lie'}${lie.miss > 1.6 ? ', very wild' : lie.miss > 1.2 ? ', a bit wild' : ''}`); $('.pl-lie i').dataset.s = GT.SURFACES[L.lie].key; hint(); wind();
  }
  const flat = (x, y, h) => GT.toScreen(x, y, h);
  // The wind arrow points the way the wind blows on the screen as it is turned now.
  function wind() {
    const w = GT.wind || { x: 0, y: 0 }, mph = Math.hypot(w.x, w.y); put('.pl-mph', `${Math.round(mph)} mph`); if (!GT.view) return; const c = G.P || { x: 48, y: 48 }, h = GT.heightAt(G.W, c.x, c.y), a = flat(c.x, c.y, h), b = flat(c.x + w.x, c.y + w.y, h);
    const svg = $('.pl-wind svg'); svg.style.transform = `rotate(${Math.atan2(b.y - a.y, b.x - a.x).toFixed(3)}rad) scale(${mph < 1.5 ? 0.7 : 1})`; $('.pl-wind').classList.toggle('strong', mph > 14); let t = mph < 1.5 ? 'calm' : '';
    if (mph >= 1.5 && G.line) { const along = (w.x * Math.cos(G.line.dir) + w.y * Math.sin(G.line.dir)) / mph, right = (-w.x * Math.sin(G.line.dir) + w.y * Math.cos(G.line.dir)) / mph; t = along > 0.8 ? 'behind you' : along < -0.8 ? 'in your face' : right > 0 ? 'pushes right' : 'pushes left'; } put('.pl-from', t);
  }
  function dress() { const d = box.dataset; d.phase = G.phase; $('.pl-swing').setAttribute('aria-label', G.phase === 'up' ? 'Set the power' : G.phase === 'down' ? 'Strike' : 'Swing'); }

  /* ---------- the camera ---------- */
  // The part of the screen that no panel covers.
  function clearing() { const top = $('.pl-top').getBoundingClientRect(), dock = $('.pl-dock').getBoundingClientRect(), v = GT.view, wide = v.w > 900 && v.h < 1.2 * v.w; return { x: 0, y: top.bottom + 8, w: v.w > 760 ? v.w - 60 : v.w, h: Math.max(120, (wide ? v.h - 40 - dock.height * 0.75 : dock.top) - top.bottom - 16) }; }
  // Screen offsets of one square along x, along y and one unit up, at zoom 1.
  function basis() { const v = GT.view, o = flat(48, 48, 0), a = flat(49, 48, 0), b = flat(48, 49, 0), u = flat(48, 48, 1); return { ax: (a.x - o.x) / v.z, ay: (a.y - o.y) / v.z, bx: (b.x - o.x) / v.z, by: (b.y - o.y) / v.z, up: (u.y - o.y) / v.z }; }
  // Glide so that all these points of the map are in the clear part of the screen.
  function show(points, z, ms) {
    const W = G.W, B = basis(), C = clearing(), P = points.map(p => { const h = GT.heightAt(W, p.x, p.y); return { x: p.x * B.ax + p.y * B.bx, y: p.x * B.ay + p.y * B.by + h * B.up }; });
    const x0 = Math.min(...P.map(p => p.x)), x1 = Math.max(...P.map(p => p.x)), y0 = Math.min(...P.map(p => p.y)), y1 = Math.max(...P.map(p => p.y)), pad = Math.min(70, C.w * 0.14);
    if (points.length > 1) z = Math.min(z, (C.w - pad * 2) / Math.max(1, x1 - x0), (C.h - pad * 1.7) / Math.max(1, y1 - y0)); z = GT.clamp(z, 0.35, 2.5); const p = centre((x0 + x1) / 2, (y0 + y1) / 2, z, B, C); GT.follow = null; GT.look(p.x, p.y, z, calm() ? 0 : ms); G.cam = null; G.zoom = z;
  }
  // The view centre that puts a place, given in screen units at zoom 1, in the middle of the clearing.
  function centre(sx, sy, z, B, C) {
    const v = GT.view; sx += (v.w / 2 - C.x - C.w / 2) / z; sy += (v.h / 2 - C.y - C.h / 2) / z; const D = B.ax * B.by - B.bx * B.ay, solve = y => ({ x: (sx * B.by - B.bx * y) / D, y: (B.ax * y - B.ay * sx) / D });
    let p = solve(sy); if (!VIEW_AT_SEA) for (let k = 0; k < 6; k++) p = solve(sy - GT.heightAt(G.W, p.x, p.y) * B.up); return p;
  }
  let VIEW_AT_SEA = false;                                                   // whether GT.view.x, y is a point at sea level or on the ground
  function calibrate() { const v = GT.view, g = flat(v.x, v.y), s = flat(v.x, v.y, 0), m = p => Math.hypot(p.x - v.w / 2, p.y - v.h / 2); VIEW_AT_SEA = m(s) < m(g); }
  // The view for a shot: the ball and the target, turned so that the shot goes up the screen.
  function view(ms) {
    const P = G.P, pin = P.hole.pin, L = G.line, from = { x: P.x, y: P.y }; calibrate(); faceUp(from, G.to); const d = GT.dist(from.x, from.y, pin.x, pin.y);
    if (L.putt) show([from, pin, G.to], 2.5, ms); else show(d < L.dist * 1.35 + 1 ? [from, G.to, pin] : [from, G.to], 1.5, ms); G.peek = false; wind();
  }
  const upness = (a, b, r) => { const v = GT.view, k = (r - v.r + 4) % 4, s = basis(), dx = b.x - a.x, dy = b.y - a.y; let x = dx * s.ax + dy * s.bx, y = dx * s.ay + dy * s.by; for (let i = 0; i < k; i++) [x, y] = TURNED(x, y); return -y / (Math.hypot(x / 2, y) || 1); };
  // One quarter turn of the view, as the screen sees it. Which way round it goes is checked after the first turn.
  const LEFT = (x, y) => [-2 * y, x / 2], RIGHT = (x, y) => [2 * y, -x / 2]; let TURNED = LEFT;
  function faceUp(a, b, again) {
    if (!GT.view || !GT.turn) return; const now = upness(a, b, GT.view.r), tall = GT.view.h > GT.view.w; if (now > (tall ? 0.75 : 0.45)) return; let best = GT.view.r, most = -9; for (let r = 0; r < 4; r++) { const u = upness(a, b, r); if (u > most) { most = u; best = r; } } if (most <= now + 0.12) return; turnTo(best);
    const is = upness(a, b, GT.view.r); if (!again && Math.abs(is - most) > 0.3 && Math.abs(is - now) > 0.05) { TURNED = TURNED === LEFT ? RIGHT : LEFT; faceUp(a, b, true); }
  }
  function turnTo(r) { if (!GT.view || !GT.turn || r === undefined) return; const k = (r - GT.view.r + 4) % 4; if (k === 3) GT.turn(-1); for (let i = 0; i < 4 && GT.view.r !== r; i++) GT.turn(1); }
  function turn(by) { sound('tap'); GT.turn(by); if (G.phase === 'aim') { const P = G.P; show(G.peek ? [P.hole.pin] : G.line.putt ? [P, P.hole.pin, G.to] : [P, G.to], G.peek ? 1.4 : G.line.putt ? 2.5 : 1.5, 0); } wind(); }
  function peek() { if (G.phase !== 'aim') return; G.peek = !G.peek; if (G.peek) show([G.P.hole.pin], 1.4, 600); else { const P = G.P; show(G.line.putt ? [P, P.hole.pin, G.to] : [P, G.to], G.line.putt ? 2.5 : 1.5, 600); } }
  // While the ball is in the air the view glides after it, always a little behind.
  function chase(dt) {
    const B = G.ball, L = G.line, C = clearing(), s = flat(B.x, B.y, B.h), inside = s.x > C.x + 50 && s.x < C.x + C.w - 50 && s.y > C.y + 30 && s.y < C.y + C.h - 40; if (!G.cam) { if (inside && (L.putt || GT.dist(G.from.x, G.from.y, G.q.end.x, G.q.end.y) < 9)) return; G.cam = { x: GT.view.x, y: GT.view.y }; GT.follow = G.cam; }
    const S = basis(), ahead = G.q.pts, n = ahead.length / 3, k = Math.min(n - 1, Math.floor(G.f + 7)) * 3, x = ahead[k], y = ahead[k + 1], p = centre(x * S.ax + y * S.bx, x * S.ay + y * S.by + GT.heightAt(G.W, x, y) * S.up, GT.view.z, S, C), e = 1 - Math.exp(-dt * 4.2); G.cam.x += (p.x - G.cam.x) * e; G.cam.y += (p.y - G.cam.y) * e;
  }

  /* ---------- fingers, mouse and keys ---------- */
  const fingers = new Map(); let drag = null, pinch = null;
  const near = (e, p, r) => { const s = flat(p.x, p.y); return Math.hypot(e.clientX - s.x, e.clientY - s.y) < r; };
  function listen() {
    const cv = stage(); if (!cv) return; const eat = e => { e.stopImmediatePropagation(); e.stopPropagation(); if (e.cancelable && e.type !== 'pointerdown') e.preventDefault(); };
    const on = (t, fn) => cv.addEventListener(t, e => { if (!play.on) return; eat(e); fn(e); }, { capture: true, passive: false });
    on('pointerdown', e => {
      if (GT.view === undefined || !$('.pl-card').hidden) return; if (G.phase !== 'aim') { if (e.button === 0) click(e.timeStamp); return; }
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* a made-up event has no pointer to hold */ } fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { drag = null; pinch = spread(); return; } if (fingers.size > 2) return;
      const touch = e.pointerType !== 'mouse', s = flat(G.to.x, G.to.y), grab = e.button === 0 && (near(e, G.to, touch ? 60 : 34) || G.line.putt); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, tx: s.x, ty: s.y, far: 0, aim: grab, at: e.timeStamp, button: e.button, touch };
    });
    on('pointermove', e => {
      const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; if (fingers.size === 2 && pinch) { const n = spread(); GT.panBy(n.x - pinch.x, n.y - pinch.y); if (pinch.d > 12) GT.zoomBy(n.d / pinch.d, n.x, n.y); pinch = n; return; }
      if (!drag || drag.id !== e.pointerId || G.phase !== 'aim') return; drag.x = e.clientX; drag.y = e.clientY; drag.far = Math.max(drag.far, Math.hypot(drag.x - drag.x0, drag.y - drag.y0)); if (drag.far < (drag.touch ? 7 : 3)) return; if (drag.aim) { const gear = G.line.putt ? 0.5 : 1; drag.tx += dx * gear; drag.ty += dy * gear; drag.fresh = true; } else GT.panBy(dx, dy);
    });
    const lift = e => {
      fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null; if (e.type !== 'pointerup' || G.phase !== 'aim' || d.button !== 0 || d.far > (d.touch ? 9 : 4)) return;
      const p = GT.fromScreen(e.clientX, e.clientY); if (p) { G.to = p; G.want = null; G.peek = false; aim(); sound('tap'); }
    };
    on('pointerup', lift); on('pointercancel', lift); on('contextmenu', () => {}); on('dblclick', () => {}); on('click', () => {}); on('wheel', e => { GT.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014)), e.clientX, e.clientY); });
    // During a swing the whole screen is the button.
    document.addEventListener('pointerdown', e => { if (play.on && (G.phase === 'up' || G.phase === 'down') && !e.target.closest('.pl-swing') && e.target !== cv) { e.preventDefault(); e.stopPropagation(); click(e.timeStamp); } }, true);
    $('.pl-card').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, b.dataset.v); else if (e.target === e.currentTarget && e.currentTarget.classList.contains('over')) hideCard(); });
    addEventListener('keydown', key, true); addEventListener('resize', () => { if (play.on && G.phase === 'aim') setTimeout(() => { if (G && G.phase === 'aim') view(0); }, 60); });
  }
  const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  function key(e) {
    if (!play.on || e.ctrlKey || e.metaKey || e.altKey) return; const m = document.getElementById('modal'); if ((m && !m.hidden) || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), open = !$('.pl-card').hidden, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (open) { if (k === 'escape' && $('.pl-card').classList.contains('over')) { stop(); hideCard(); } else if (k !== 'tab' && k !== 'enter' && k !== ' ') stop(); else e.stopImmediatePropagation(); return; }
    if (k === 'tab') return; if (k === 'enter' && e.target.tagName === 'BUTTON' && !e.target.matches('.pl-swing')) { e.stopImmediatePropagation(); return; } stop(); const big = e.shiftKey ? 5 : 1, turnBy = (G.line && G.line.putt ? 0.007 : 0.012) * big, step = (G.line && G.line.putt ? 0.03 : 0.1) * big;
    if (k === ' ' || k === 'enter') { if (!e.repeat) click(e.timeStamp); } else if (k === 'arrowleft') nudge(-turnBy, 0); else if (k === 'arrowright') nudge(turnBy, 0); else if (k === 'arrowup') nudge(0, step); else if (k === 'arrowdown') nudge(0, -step);
    else if (e.repeat) return; else if (k === '[' || k === ',' || k === 'z') changeClub(-1); else if (k === ']' || k === '.' || k === 'x') changeClub(1); else if (k === 'e') turn(1); else if (k === 'q') turn(-1); else if (k === 'g') peek(); else if (k === 'escape') menuCard();
  }
  // Drag the target, moving the view along when it nears the edge of the clear part.
  function dragging(dt) {
    if (!drag || !drag.aim || G.phase !== 'aim') return; const C = clearing(), edge = 34, v = 420 * dt; let x = 0, y = 0;
    if (drag.far > 9 && !G.line.putt) { if (drag.tx < C.x + edge) x = v; else if (drag.tx > C.x + C.w - edge) x = -v; if (drag.ty < C.y + edge) y = v; else if (drag.ty > C.y + C.h - edge) y = -v; if (x || y) { GT.panBy(x, y); drag.fresh = true; drag.tx = GT.clamp(drag.tx, C.x + edge - 8, C.x + C.w - edge + 8); drag.ty = GT.clamp(drag.ty, C.y + edge - 8, C.y + C.h - edge + 8); } }
    if (!drag.fresh) return; drag.fresh = false; const p = GT.fromScreen(drag.tx, drag.ty); if (p) { G.to = p; G.want = null; aim(); }
  }

  /* ---------- drawn on the course ---------- */
  const PAPER = '#ffffff', INK = '#1c2b33', CORAL = '#ff5a4f', SUN = '#ffd23f';
  function drawGround(ctx) {
    if (!G || !G.line || G.phase === 'card' || G.phase === 'sheet' || G.phase === 'intro') return; const P = G.P; ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
    if (G.line.putt || GT.dist(P.x, P.y, P.hole.pin.x, P.hole.pin.y) < 5) slopes(ctx); if (G.phase !== 'fly' && G.phase !== 'rest' && G.phase !== 'foe') { if (!G.line.putt) ring(ctx); } ctx.restore();
  }
  // Little arrows on the green that run downhill. The steeper, the longer and warmer.
  function slopes(ctx) {
    const W = G.W, P = G.P, pin = P.hole.pin, z = GT.view.z, x0 = Math.floor(Math.min(P.x, pin.x) - 3), x1 = Math.ceil(Math.max(P.x, pin.x) + 3), y0 = Math.floor(Math.min(P.y, pin.y) - 3), y1 = Math.ceil(Math.max(P.y, pin.y) + 3), beat = calm() ? 0.5 : (G.t * 0.55) % 1;
    for (let j = Math.max(0, y0); j < Math.min(N, y1); j++) for (let i = Math.max(0, x0); i < Math.min(N, x1); i++) {
      if (W.s[j * N + i] !== SURF.GREEN) continue;
      for (let q = 0; q < 4; q++) { const x = i + 0.25 + (q & 1) * 0.5, y = j + 0.25 + (q >> 1) * 0.5, [gx, gy] = GT.slopeAt(W, x, y), s = Math.hypot(gx, gy); if (s < 0.012) { const p = flat(x, y); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.1 * z, 0, TAU); ctx.fill(); continue; }
        const len = GT.clamp(0.09 + s * 1.9, 0.1, 0.32), ux = -gx / s, uy = -gy / s, go = (beat - 0.5) * 0.14, a = flat(x + ux * (go - len / 2), y + uy * (go - len / 2)), b = flat(x + ux * (go + len / 2), y + uy * (go + len / 2)), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, w = 3.1 * z, fade = Math.min(1, 1.4 - Math.abs(beat - 0.5) * 1.9);
        ctx.globalAlpha = 0.9 * fade; ctx.strokeStyle = s > 0.085 ? '#ffb199' : s > 0.05 ? '#ffe680' : PAPER; ctx.lineWidth = Math.max(1.2, 1.25 * z); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x - (dx / L) * w - (dy / L) * w * 0.7, b.y - (dy / L) * w + (dx / L) * w * 0.7); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - (dx / L) * w + (dy / L) * w * 0.7, b.y - (dy / L) * w - (dx / L) * w * 0.7); ctx.stroke(); }
    } ctx.globalAlpha = 1;
  }
  const dots = (ctx, list, size, fill) => { for (const p of list) { ctx.globalAlpha = p.a === undefined ? 1 : p.a; ctx.fillStyle = 'rgba(28,43,51,.55)'; ctx.beginPath(); ctx.arc(p.x, p.y + 0.8, size + 0.9, 0, TAU); ctx.fill(); ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; };
  // Points spaced evenly along a path of map points, for drawing dotted lines.
  function spaced(path, gap, high) {
    const out = []; let left = gap * 0.6, was = null; for (let k = 0; k < path.length; k += 3) { const s = flat(path[k], path[k + 1], high ? path[k + 2] : undefined); if (was) { let d = Math.hypot(s.x - was.x, s.y - was.y), at = left; while (at <= d) { out.push({ x: GT.lerp(was.x, s.x, at / d), y: GT.lerp(was.y, s.y, at / d) }); at += gap; } left = at - d; } was = s; } return out;
  }
  // The way a putt should roll. You see the first thirty feet; after that it is a matter of reading the arrows.
  function roll(ctx) {
    const L = G.line, z = GT.view.z, all = spaced(L.path, 7 + z * 2), sight = 30 / FEET * GT.view.z * 60; let run = 0; all.forEach((p, i) => { if (i) run += Math.hypot(p.x - all[i - 1].x, p.y - all[i - 1].y); p.a = GT.clamp(1.4 - run / sight, 0, 1); }); dots(ctx, all, 1.5 + z * 0.35, PAPER);
    const t = flat(L.to.x, L.to.y); ctx.strokeStyle = INK; ctx.lineWidth = 4.5; cross(ctx, t, 6); ctx.strokeStyle = SUN; ctx.lineWidth = 2.4; cross(ctx, t, 6);
  }
  const cross = (ctx, p, r) => { ctx.beginPath(); ctx.moveTo(p.x - r, p.y - r / 2); ctx.lineTo(p.x + r, p.y + r / 2); ctx.moveTo(p.x + r, p.y - r / 2); ctx.lineTo(p.x - r, p.y + r / 2); ctx.stroke(); };
  function circle(ctx, x, y, r) { ctx.beginPath(); for (let k = 0; k <= 32; k++) { const a = k / 32 * TAU, p = flat(GT.clamp(x + Math.cos(a) * r, 0, N - 0.01), GT.clamp(y + Math.sin(a) * r, 0, N - 0.01)); if (k) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); } ctx.closePath(); }
  // Where the shot should finish. The ring is as wide as the lie is wild.
  function ring(ctx) {
    const L = G.line, bad = L.res === 'water' || L.blocked, wet = L.res !== 'ok' ? '#ff8a80' : PAPER; dots(ctx, spaced(L.path.slice(0, (L.land + 1) * 3), 13).map(p => Object.assign(p, { a: 0.35 })), 1.2, PAPER);
    const p = L.path, k = L.land * 3, on = flat(p[k], p[k + 1]); if (GT.dist(p[k], p[k + 1], L.to.x, L.to.y) > 0.4) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.globalAlpha = 0.6; cross(ctx, on, 4); ctx.globalAlpha = 1; }
    const pulse = calm() ? 0 : Math.sin(G.t * 3.2) * 0.03; circle(ctx, L.to.x, L.to.y, Math.max(L.ring, 0.34 / GT.view.z) * (1 + pulse)); ctx.fillStyle = bad ? 'rgba(255,90,79,.26)' : 'rgba(255,255,255,.28)'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = bad ? CORAL : wet; ctx.lineWidth = 2.6; ctx.stroke();
    circle(ctx, L.to.x, L.to.y, 0.1 + 0.05 / GT.view.z); ctx.fillStyle = INK; ctx.fill(); circle(ctx, L.to.x, L.to.y, 0.07 + 0.03 / GT.view.z); ctx.fillStyle = SUN; ctx.fill();
  }
  function drawTop(ctx) {
    if (!G || !G.line) return; const P = G.P, aimed = G.phase === 'aim' || G.phase === 'up' || G.phase === 'down'; if (G.line.putt && (aimed || G.phase === 'fly' || G.phase === 'rest')) { ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; if (aimed) roll(ctx); plain(ctx); ctx.restore(); } if (!aimed) return; ctx.save(); const L = G.line;
    if (!L.putt) { dots(ctx, spaced(L.path.slice(0, (L.land + 1) * 3), 11, true).map(p => Object.assign(p, { a: G.phase === 'aim' ? 0.95 : 0.5 })), 1.9, PAPER); const t = flat(L.to.x, L.to.y); if (G.phase === 'aim') bubble(ctx, t.x, t.y - 26 - L.ring * 16 * GT.view.z, length(L.dist), L.res === 'water' || L.blocked ? CORAL : INK); }
    else if (GT.dist(L.to.x, L.to.y, P.hole.pin.x, P.hole.pin.y) > 0.25 && G.phase === 'aim') { const t = flat(L.to.x, L.to.y); bubble(ctx, t.x, t.y - 26, short(L.dist), INK); } ctx.restore();
  }
  function bubble(ctx, x, y, text, col) {
    ctx.font = '700 14px Grandstander, "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(text).width + 16; x = GT.clamp(x, w / 2 + 4, GT.view.w - w / 2 - 4); ctx.fillStyle = col; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 12, w, 24, 9); else ctx.rect(x - w / 2, y - 12, w, 24); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 5, y + 11); ctx.lineTo(x + 5, y + 11); ctx.lineTo(x, y + 17); ctx.fill(); ctx.fillStyle = PAPER; ctx.fillText(text, x, y + 1);
  }

  /* ---------- the meter ---------- */
  // An arch over the ball: the white line at the left foot, full power at the right, the yellow mark where the shot needs it.
  const FROM = 188.5, SPAN = 170, at = p => (FROM + p * SPAN) * Math.PI / 180;
  function meter(t) {
    const cv = $('.pl-swing canvas'), w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, devicePixelRatio || 1); if (!w) return; if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'), x = w / 2, r = w / 2 - 15, y = r + 15, L = G.line, live = G.phase === 'aim' || G.phase === 'up' || G.phase === 'down', pos = marker(t), T = 20; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.lineCap = 'butt';
    const arc = (a, b, col, wide, rad) => { c.strokeStyle = col; c.lineWidth = wide; c.beginPath(); c.arc(x, y, rad || r, at(a), at(b)); c.stroke(); }, tick = (p, a, b, col, wide) => { c.strokeStyle = col; c.lineWidth = wide; c.beginPath(); c.moveTo(x + Math.cos(at(p)) * a, y + Math.sin(at(p)) * a); c.lineTo(x + Math.cos(at(p)) * b, y + Math.sin(at(p)) * b); c.stroke(); };
    arc(LATE - 0.012, TOP + 0.012, INK, T + 6); arc(LATE, TOP, '#dfe9e4', T); if (!L) return; if (G.phase === 'aim') G.set = kit(); const band = R.band(L, G.set), ok = band + 0.02;
    arc(1, TOP, '#ffb3ad', T); arc(-ok - 0.03, ok + 0.03, '#ffe28a', T); arc(-ok, ok, '#7ed08f', T);
    if (G.phase === 'up' || G.phase === 'down') arc(0, Math.max(0, G.phase === 'up' ? pos : G.power), 'rgba(15,124,120,.85)', T - 8); if (G.phase === 'fly' || G.phase === 'rest') arc(0, G.power || 0, 'rgba(15,124,120,.4)', T - 8);
    for (const p of [0.25, 0.5, 0.75, 1]) tick(p, r - T / 2, r - T / 2 + 6, 'rgba(28,43,51,.55)', 2);
    tick(0, r - T / 2 - 3, r + T / 2 + 3, INK, Math.max(7, band * 2 * r * 2.97 + 4)); tick(0, r - T / 2 - 2, r + T / 2 + 2, PAPER, Math.max(3, band * 2 * r * 2.97));                                 // the line itself
    if (L.mark <= TOP) { tick(L.mark, r - T / 2 - 4, r + T / 2 + 5, INK, 10); tick(L.mark, r - T / 2 - 3, r + T / 2 + 4, SUN, 6); }
    if (G.phase !== 'aim' && G.phase !== 'up' && G.power) tick(G.power, r - T / 2 - 1, r + T / 2 + 1, INK, 2.5);
    c.font = '700 12px Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; const full = L.full, reach = L.putt ? GT.CLUBS[PUTTER].carry * full : L.dist / L.mark;
    for (const p of [0.5, 1]) { const a = at(p === 1 ? 0.96 : p); c.fillText(L.putt ? metric() ? (reach * p * M).toFixed(1) : `${Math.round(reach * p * FEET)}` : `${GT.farN(reach * p, 5)}`, x + Math.cos(a) * (r - T / 2 - 15), y + Math.sin(a) * (r - T / 2 - 12)); }
    // The ball is the button.
    const R1 = r - T / 2 - 30, press = G.phase === 'up' || G.phase === 'down', by = y + 2; c.fillStyle = INK; c.beginPath(); c.arc(x, by + (press ? 3 : 5), R1 + 2.5, 0, TAU); c.fill(); c.fillStyle = !live ? '#e6ece9' : press ? '#fff3cf' : PAPER; c.beginPath(); c.arc(x, by + (press ? 2 : 0), R1, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = 'rgba(28,43,51,.10)'; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const dx = (i + (j & 1) / 2) * R1 * 0.27, dy = j * R1 * 0.25, d = Math.hypot(dx, dy); if (d < R1 * 0.86 && (Math.abs(dy) > R1 * 0.26 || Math.abs(dx) > R1 * 0.72)) { c.beginPath(); c.arc(x + dx, by + dy + (press ? 2 : 0), R1 * 0.055, 0, TAU); c.fill(); } }
    c.fillStyle = live ? INK : '#7c8b90'; c.font = `800 ${Math.round(R1 * 0.42)}px Grandstander, "Trebuchet MS", sans-serif`; c.fillText(G.phase === 'up' ? 'Power' : G.phase === 'down' ? 'Line' : L.putt ? 'Putt' : 'Swing', x, by + (press ? 4 : 2));
    if (G.phase !== 'aim') { const a = at(GT.clamp(pos, LATE, TOP)), mx = x + Math.cos(a) * r, my = y + Math.sin(a) * r; c.fillStyle = INK; c.beginPath(); c.arc(mx, my, 11.5, 0, TAU); c.fill(); c.fillStyle = press ? CORAL : PAPER; c.beginPath(); c.arc(mx, my, 8.5, 0, TAU); c.fill(); c.fillStyle = PAPER; c.beginPath(); c.arc(mx, my, 3, 0, TAU); c.fill(); }
  }

  /* ---------- nothing in the way ---------- */
  // What has to be seen just now. The picture turns trees, buildings and people see-through where they cover it (render.js), and your own golfer whenever you putt.
  function inSight() {
    const L = G.line, P = G.P, B = G.ball, on = L && P && ['aim', 'up', 'down', 'fly', 'rest'].includes(G.phase); G.me.sheer = on && L.putt ? 0.3 : undefined; G.me.solid = !on || !L.putt; if (!on) return null;
    const pin = P.hole.pin, L_ = [{ x: B.x, y: B.y }]; if (G.phase === 'aim' || G.phase === 'up' || G.phase === 'down') L_.push({ x: G.to.x, y: G.to.y });
    if (GT.dist(B.x, B.y, pin.x, pin.y) < 5) L_.push({ x: pin.x, y: pin.y });
    if (L.putt) { const p = G.phase === 'fly' || G.phase === 'rest' ? G.q.pts : L.path, n = p.length / 3, by = Math.max(1, n / 14); for (let k = 0; k < n; k += by) { const a = Math.floor(k) * 3; L_.push({ x: p[a], y: p[a + 1] }); } }
    return L_;
  }
  // Over a putt the ball and the hole are drawn once more on top of everything.
  function plain(ctx) {
    const z = GT.view.z, pin = flat(G.P.hole.pin.x, G.P.hole.pin.y), b = flat(G.ball.x, G.ball.y, G.ball.h), r = Math.max(2.1 * z, 1.7), gone = G.phase === 'rest' && G.q && G.q.res === 'holed';
    ctx.fillStyle = '#10231a'; ctx.beginPath(); ctx.ellipse(pin.x, pin.y, 3.2 * z, 1.7 * z, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.2; ctx.stroke();
    if (gone) return; ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(b.x, b.y - r * 0.8, r, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
  }

  /* ---------- every frame ---------- */
  function frame(t) {
    if (!play.on) return; raf = requestAnimationFrame(frame); const dt = Math.min(0.1, (t - (G.last || t)) / 1000); G.last = t; G.t += dt; const held = !$('.pl-card').hidden && $('.pl-card').classList.contains('over');
    try {
      if (G.phase === 'up') { const p = marker(t); G.me.pose = 'swing'; G.me.t = Math.min(0.24, Math.max(0, p) * 0.24); if (p < 0) { G.phase = 'aim'; say('Swing called off', 'No harm done.'); ready(); dress(); hint(); } }
      else if (G.phase === 'down') { const p = marker(t); G.me.pose = 'swing'; G.me.t = GT.clamp(0.24 + (1 - p / G.power) * 0.16, 0.24, 0.4); if (p < LATE) strike(LATE); }
      else if (G.phase === 'fly' && !held) { G.me.t += dt; if (G.me.pose === 'swing' && G.me.t > 0.9) { G.me.pose = 'look'; G.me.t = 0; } fly(dt); if (G && G.phase === 'fly') chase(dt); }
      else if (G.phase === 'aim') { G.me.t += dt; dragging(dt); } else G.me.t += dt; if (G && G.phase === 'foe' && !held) G.rules.frame(dt);
      if (G && G.then && !held) { G.wait -= dt * 1000 * (G.hurry ? 5 : 1); if (G.wait <= 0) { const f = G.then; G.then = null; G.hurry = false; f(); } }
      GT.clearView = G ? inSight() : null; if (G) meter(t);
    } catch (e) { console.error(e); play.stop(); }                                    // never leave the club frozen because of a mistake here
  }
})();
