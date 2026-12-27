/* Golf itself: clubs, how a ball flies, bounces and rolls, and how a golfer chooses and hits a shot.
 * Visitors, professionals and the player all use the same ball. Distances are in squares of ten yards. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF } = GT, G = 12, DT = 1 / 60;

  /* carry: squares the ball flies on a full, clean hit. loft: the angle it leaves at, and land: the angle it comes down at, in degrees. Real balls slow down
   * as they fly, so the top of the flight is well past half way and they fall more steeply than they rose. The angles give the tops and landings measured
   * for real golfers: 25 to 30 yards high with every club, 38 degrees down with a driver and 50 or more with the short irons. spin: how much of the run a landing takes away. */
  GT.CLUBS = [
    { key: 'D', name: 'Driver', carry: 23, loft: 17, land: 38, spin: 0.05 }, { key: '3W', name: '3 wood', carry: 21, loft: 19, land: 43, spin: 0.12 }, { key: '5W', name: '5 wood', carry: 19.2, loft: 21, land: 46, spin: 0.17 },
    { key: '4I', name: '4 iron', carry: 17.6, loft: 22.5, land: 47, spin: 0.2 }, { key: '5I', name: '5 iron', carry: 16.4, loft: 24, land: 48.5, spin: 0.23 }, { key: '6I', name: '6 iron', carry: 15.2, loft: 25.5, land: 49.5, spin: 0.27 }, { key: '7I', name: '7 iron', carry: 14, loft: 27.3, land: 50, spin: 0.32 },
    { key: '8I', name: '8 iron', carry: 12.8, loft: 29.5, land: 50.5, spin: 0.37 }, { key: '9I', name: '9 iron', carry: 11.5, loft: 31.5, land: 51, spin: 0.42 }, { key: 'PW', name: 'Pitching wedge', carry: 10, loft: 33.5, land: 52, spin: 0.48 }, { key: 'SW', name: 'Sand wedge', carry: 7.5, loft: 46, land: 56, spin: 0.58 },
    { key: 'PT', name: 'Putter', carry: 4, loft: 0 },
  ];
  // The flight of a club over C squares: speed along the ground at the start, speed upwards, how fast the first drops, and the time in the air.
  const RAD = Math.PI / 180;
  GT.arc = function (club, C) { const c = GT.CLUBS[club], up = Math.tan(c.loft * RAD), lost = 1 - up / Math.tan(c.land * RAD), v = Math.sqrt(G * C / (2 * up * (1 - lost / 2))), time = 2 * v * up / G; return { v, up: v * up, slow: lost * v / time, time, least: v * (1 - lost) * 0.6 }; };
  // The push of the wind on a ball hit in direction (cx, cy). Into the wind costs more than the same wind behind gives back, as it does for real balls.
  GT.windPush = function (w, cx, cy) { const s = GT.clamp(w.x * cx + w.y * cy, -30, 22), a = w.x * -cy + w.y * cx, along = 0.12 * s * (1 - s / 45), across = 0.1 * a; return { x: cx * along - cy * across, y: cy * along + cx * across }; };
  // How high buildings stand in the way of a ball, in squares. The rest are a little over seven yards.
  const ROOF = { club: [2, 2.2, 3.6, 4.4], snack: [1.4], toilet: [1.4], bench: [0.3], shed: [1.5, 1.8, 2.6], trolley: [1.3], cabin: [1.8], villa: [2.4], academy: [1.7], play: [1.2], lounge: [1.7], tribune: [2], sims: [1.7], sprink: [0.15], shop: [1.4, 2.3, 3.2, 3.8], putt: [0.3], range: [1.3, 1.3, 2.3, 2.3], school: [2.4], buggy: [1.2], cafe: [2], park: [0.5], fount: [0.9], statue: [1.6] };
  const roof = (W, i) => { const b = W.builds && W.builds[W.b[i] - 1], L = b && ROOF[b.type]; return L ? L[Math.min(b.lvl || 0, L.length - 1)] : 0.75; };
  GT.PUTTER = 11; const WEDGE = 10;

  // For each surface: bounce (how much a ball springs up), hold (how much it keeps moving along after a bounce), drag (how fast a rolling ball slows),
  // and what the lie does to a shot from it: pow (share of the distance) and miss (how much wilder it gets).
  const T = []; const def = (k, bounce, hold, drag, pow, miss) => { T[SURF[k]] = { bounce, hold, drag, pow, miss }; };
  def('ROUGH', 0.26, 0.3, 15, 0.88, 1.3); def('DEEP', 0.12, 0.2, 32, 0.66, 1.8); def('FAIRWAY', 0.36, 0.42, 7.5, 1, 1); def('GREEN', 0.28, 0.24, 0.9, 1, 1); def('TEE', 0.34, 0.45, 6, 1, 0.92);
  def('SAND', 0, 0.12, 40, 0.62, 1.5); def('WATER', 0, 0, 99, 0.5, 2); def('PATH', 0.62, 0.8, 3, 0.95, 1.15); def('BARE', 0.34, 0.5, 8, 0.86, 1.35); def('FLOWERS', 0.1, 0.2, 30, 0.7, 1.5); def('FLOOR', 0.5, 0.6, 5, 1, 1);
  GT.LIES = T;
  // How short the greens are cut: slow, normal or fast. A putt rolls further the shorter they are.
  GT.CUTS = [{ name: 'Slow', drag: 1.3, line: 'Hardy and forgiving. Good players find them dull.' }, { name: 'Normal', drag: 1, line: 'Suits most people.' }, { name: 'Fast', drag: 0.74, line: 'Good players love them. Beginners watch their putts roll off the other side, and the grass wears out sooner.' }];
  GT.setCut = (W, v) => { W.cut = v; for (const h of W.holes) h.stale = true; GT.emit('holes', W); };

  /* Hit a ball. o: x, y, club (number), dir (radians, 0 towards larger x), power (0 to 1.1, share of a full hit), side (-1 to 1, bends right when positive),
   * reach (how far this golfer hits, 1 is normal), wind {x, y} in miles an hour, cup (size of the hole), pin {x, y} or null, rnd (random numbers for trees),
   * out (from GT.outOf: squares that are out of bounds as well as land that is not owned).
   * Gives back pts (x, y, height above sea, thirty of them a second), time in seconds, end {x, y}, res ('ok', 'holed', 'water', 'out'),
   * carry (squares flown before the first bounce), drop (where to play from next) and hit (what it struck on the way: 'tree', 'wall', 'lip'). */
  // The fastest a ball can roll and still drop in: one that would stop eight feet past a hole in a normal green. The faster it comes, the nearer the middle it has to be.
  const DROP = Math.sqrt(2 * 0.9 * 8 / 30);
  const potted = (W, x, y) => !!GT.potAt && GT.potAt(W, x, y);      // a deep bunker with steep walls (hard.js): no way of hitting far out of it
  /* Sand. Next to the green the sand wedge goes under the ball. From further out the ball is picked clean, and an iron loses about a tenth: one club more, as they say.
   * Nobody takes a wood or a long iron there. The front edge of a bunker stands a yard high, so a ball close behind it needs a club that lifts it quickly. In a pot bunker only the wedges will do. */
  const LIP = 0.1, LONGEST = 4;
  GT.sandPow = (club, pot) => pot ? 0.58 : club >= 9 ? 0.92 : club >= 6 ? 0.9 : 0.87;
  // Share of its distance a club keeps from where the ball lies.
  GT.powAt = (W, x, y, club) => { const lie = GT.surfAt(W, x, y); return lie === SURF.SAND ? GT.sandPow(club, potted(W, x, y)) : T[lie].pow; };
  // Does this club get the ball over the front edge, hit in this direction?
  GT.overLip = function (W, x, y, dir, club, spare) { const up = Math.tan(GT.CLUBS[club].loft * RAD); for (let d = 0.02; d * up < LIP * (spare || 1); d += 0.02) { const u = x + Math.cos(dir) * d, v = y + Math.sin(dir) * d; if (!GT.inside(u, v) || GT.surfAt(W, u, v) !== SURF.SAND) return false; } return true; };
  // The clubs a sensible golfer would take from a lie.
  GT.clubFits = function (W, x, y, dir, club) { const lie = GT.surfAt(W, x, y); return lie === SURF.TEE || (lie === SURF.FAIRWAY && club > 0) || (lie === SURF.SAND ? club === WEDGE || (club >= (potted(W, x, y) ? 9 : LONGEST) && GT.overLip(W, x, y, dir, club, 1.15)) : lie === SURF.DEEP ? club >= 6 : club >= 3); };
  GT.shoot = function (W, o) {
    const club = GT.CLUBS[o.club], lie = T[GT.surfAt(W, o.x, o.y)], putt = club.loft === 0, wind = o.wind || { x: 0, y: 0 }, rnd = o.rnd || GT.R, pin = o.pin, cup = o.cup || 0.03;
    let x = o.x, y = o.y, z = GT.heightAt(W, x, y), vx, vy, vz = 0, air = !putt, t = 0, frame = 0, carry = 0, hits = [], res = 'ok', safe = { x, y }, cut = 0, struck = -1, ax = 0, ay = 0, slow = 0, least = 0, low = false; const pace = GT.CUTS[W.cut === undefined ? 1 : W.cut].drag * (1 + 0.35 * (GT.healing ? GT.healing(W) : 0));      // greens full of fresh holes are slow
    const cx = Math.cos(o.dir), cy = Math.sin(o.dir);
    if (putt) { const v = Math.sqrt(2 * T[SURF.GREEN].drag * club.carry * Math.max(0.002, o.power)); vx = cx * v; vy = cy * v; }
    else {
      const sand = GT.surfAt(W, x, y) === SURF.SAND, pot = sand && potted(W, x, y), sandy = sand ? GT.sandPow(o.club, pot) : lie.pow, C = club.carry * (o.reach || 1) * Math.max(0.02, o.power) * sandy, A = GT.arc(o.club, C), T0 = A.time, push = GT.windPush(wind, cx, cy);
      vx = cx * A.v; vy = cy * A.v; vz = A.up; slow = A.slow; least = A.least; const bend = (o.side || 0) * 0.32 * C / (T0 * T0); ax = -cy * bend + push.x; ay = cx * bend + push.y; cut = club.spin; low = sand && !pot && !GT.overLip(W, x, y, o.dir, o.club);
    }
    const pts = [x, y, z]; let bounces = 0;
    for (; t < 14; t += DT) {
      if (air) {
        const high = GT.clamp((z - GT.heightAt(W, x, y)) * 1.2, 0.15, 1); vx += ax * DT * (bounces ? 0.2 : high); vy += ay * DT * (bounces ? 0.2 : high); if (!bounces && !hits.length && vx * cx + vy * cy > least) { vx -= cx * slow * DT; vy -= cy * slow * DT; } vz -= G * DT; x += vx * DT; y += vy * DT; z += vz * DT;
        if (!GT.inside(x, y)) { res = 'out'; break; }
        const i = GT.at(x, y), gr = GT.heightAt(W, x, y), ob = W.o[i];
        if (ob && i !== struck && t > 0.05) { const O = GT.OBJECTS[ob]; if (z - gr < O.tall && GT.dist(x, y, (x | 0) + 0.5, (y | 0) + 0.5) < O.wide) { struck = i; if (rnd() < (O.of ? 0.96 : 0.72)) { hits.push('tree'); const back = O.of ? -0.6 : 1; vx *= back * (0.12 + rnd() * 0.16); vy *= back * (0.12 + rnd() * 0.16); vz = Math.min(vz, 0) * 0.3; } else { vx *= 0.8; vy *= 0.8; } } }
        if (low && W.s[i] !== SURF.SAND) { low = false; hits.push('lip'); vx *= 0.15; vy *= 0.15; vz = Math.min(vz, 1.2); z = Math.min(z, gr + LIP); }      // into the front edge: it pops up and drops just outside
        const top = W.b[i] ? roof(W, i) : 0;
        if (top && z - gr < top && z - vz * DT - gr >= top - 0.02) { if (!hits.includes('wall')) hits.push('wall'); z = gr + top; vz = vz < -1.2 ? -vz * 0.4 : 0; const n = Math.hypot(vx, vy) || 1, k = Math.max(1.5, n * 0.7) / n; vx *= k; vy *= k; }      // on the roof: it bounces and runs off the edge
        else if (top && z - gr < top) { hits.push('wall'); x -= vx * DT * 2; y -= vy * DT * 2; vx *= -0.3; vy *= -0.3; vz *= 0.4; if (W.b[GT.at(x, y)]) z = Math.max(z, gr + top + 0.05); }
        if (z <= gr) {
          z = gr; if (!bounces) carry = GT.dist(o.x, o.y, x, y); bounces++; const s = W.s[i]; if (s === SURF.WATER) { res = 'water'; break; }
          if (pin && GT.dist(x, y, pin.x, pin.y) < cup * 1.2 && Math.hypot(vx, vy) < 7) { res = 'holed'; break; }
          const S = T[s], [gx, gy] = GT.slopeAt(W, x, y), L = Math.hypot(gx, gy, 1), nx = -gx / L, ny = -gy / L, nz = 1 / L, vn = vx * nx + vy * ny + vz * nz; let tx = vx - vn * nx, ty = vy - vn * ny; const keep = S.hold * (bounces === 1 ? 1 - cut * (s === SURF.GREEN ? 1.25 : 0.8) : 0.85);
          tx *= keep; ty *= keep; const up = -vn * S.bounce; vx = tx + up * nx; vy = ty + up * ny; vz = up * nz; if (up < 0.9) { air = false; vz = 0; } else z += 0.001;
        }
      } else {
        const i = GT.at(x, y), s = W.s[i], drag = T[s].drag * (s === SURF.GREEN ? pace : 1), v = Math.hypot(vx, vy), [gx, gy] = GT.slopeAt(W, x, y); if (s === SURF.WATER) { res = 'water'; break; }
        if (pin) { const d = GT.dist(x, y, pin.x, pin.y); if (d < cup && Math.abs(vx * (pin.y - y) - vy * (pin.x - x)) <= (v || 1) * cup * (1 - (v / DROP) ** 2)) { res = 'holed'; x = pin.x; y = pin.y; z = GT.heightAt(W, x, y); break; } }
        const pull = 4.5, fx = -gx * pull, fy = -gy * pull; if (v < 0.03 && Math.hypot(fx, fy) <= drag * 1.02) break; const f = v > 0 ? Math.min(drag * DT, v) / v : 0; vx += fx * DT - vx * f; vy += fy * DT - vy * f; const n = Math.hypot(vx, vy); if (n * DT < 1e-4 && Math.hypot(fx, fy) <= drag) break;
        const px = x, py = y; x += vx * DT; y += vy * DT; if (!GT.inside(x, y)) { res = 'out'; break; } if (W.b[GT.at(x, y)]) { x = px; y = py; vx *= -0.35; vy *= -0.35; if (!hits.includes('wall')) hits.push('wall'); } z = GT.heightAt(W, x, y);
      }
      const j = GT.at(x, y); if (W.s[j] !== SURF.WATER && !W.b[j] && !(o.out && o.out[j]) && W.own[GT.plotAt(x, y)]) safe = { x, y };
      if (++frame % 2 === 0) pts.push(x, y, z);
    }
    pts.push(x, y, z); if (res === 'ok' && (!GT.owned(W, x, y) || (o.out && !putt && o.out[GT.at(x, y)]))) res = 'out';
    if (putt) carry = 0; else if (!bounces) carry = GT.dist(o.x, o.y, x, y);
    return { pts, time: pts.length / 90, end: { x, y }, res, carry, drop: res === 'water' || res === 'out' ? dryDrop(W, safe, o) : { x, y }, hit: hits };
  };
  // After water or out of bounds the ball is dropped on the last dry ground it crossed, one square back towards where it was hit.
  function dryDrop(W, p, o) { const d = GT.dist(p.x, p.y, o.x, o.y); for (let b = Math.min(0.7, d); b <= d; b += 0.5) { const x = p.x + (o.x - p.x) * b / (d || 1), y = p.y + (o.y - p.y) * b / (d || 1), i = GT.at(x, y); if (GT.inside(x, y) && W.s[i] !== SURF.WATER && !W.b[i] && !W.o[i] && !(o.out && o.out[i]) && GT.owned(W, x, y)) return { x, y }; } return { x: o.x, y: o.y }; }

  // How far each club runs on after landing, on a fairway and on a green, measured once on flat ground.
  let RUN = null; function run() { if (RUN) return RUN; const N = GT.N; const flat = s => ({ h: new Float32Array((N + 1) ** 2), s: new Uint8Array(N * N).fill(s), o: new Uint8Array(N * N), b: new Int16Array(N * N), own: new Uint8Array(GT.PLOTS * GT.PLOTS).fill(1) }); const F = flat(SURF.FAIRWAY), D = flat(SURF.GREEN); const m = (W, club, power) => { const q = GT.shoot(W, { x: 10, y: 48, club, dir: 0, power }); return q.end.x - 10 - q.carry; };
    return RUN = GT.CLUBS.map((c, i) => c.loft ? { fair: m(F, i, 1), green: m(D, i, 1), greenHalf: m(D, i, 0.5) } : { fair: 0, green: 0, greenHalf: 0 }); }
  GT.runOut = (club, green, power) => { const r = run()[club]; return green ? GT.lerp(r.greenHalf, r.green, GT.clamp((power - 0.5) * 2, -0.8, 1)) : r.fair; };

  /* ---------- how good people are ---------- */
  // Set from published averages for real golfers. Skill runs from 0 (a 36 handicap) through 0.5 (15, an ordinary club player) to 1 (a professional, six better than par).
  // How far they hit goes with it: about 170 yards off the tee for a 36 handicap, 200 at 25, 225 at 15, 270 at 0 and 290 for a professional.
  GT.hcpOf = skill => Math.round((36 - 42 * GT.clamp(skill, 0, 1)) * 10) / 10; GT.skillOf = hcp => GT.clamp((36 - hcp) / 42, 0, 1);
  GT.reachOf = skill => 0.69 + skill * 0.34 + skill * skill * 0.18;

  /* ---------- how a golfer thinks ---------- */
  // g needs skill (0 beginner, 0.5 decent club player, 1 professional) and reach (0.65 to 1.1).
  const PENAL = []; PENAL[SURF.ROUGH] = 0.14; PENAL[SURF.DEEP] = 0.5; PENAL[SURF.FAIRWAY] = 0; PENAL[SURF.GREEN] = -0.45; PENAL[SURF.TEE] = 0; PENAL[SURF.SAND] = 0.5; PENAL[SURF.WATER] = 1.7; PENAL[SURF.PATH] = 0.15; PENAL[SURF.BARE] = 0.2; PENAL[SURF.FLOWERS] = 0.5; PENAL[SURF.FLOOR] = 1;
  const rough = (W, x, y) => { if (!GT.inside(x, y) || !GT.owned(W, x, y)) return 1.9; const i = GT.at(x, y); return PENAL[W.s[i]] + (W.o[i] ? 0.35 : 0); };
  // Tuned until scores on par threes, fours and fives, drives and putts holed from each distance matched real averages for each handicap.
  GT.spread = (g, lie) => { const m = (T[lie] || T[0]).miss, q = 1 - g.skill; return { side: (0.066 + q * 0.102 + q * q * 0.03) * m, len: (0.066 + q * 0.072 + q * q * 0.03) * m }; };
  // Trees too high to hit over: whether a course has any, and how much of the way between two places they close. half: how wide the ball may stray, for every square.
  let tallest = null;
  const hasTall = W => { if (!tallest || tallest.W !== W || tallest.o !== W.o || tallest.rev !== W.rev) tallest = { W, o: W.o, rev: W.rev, any: W.o.some(v => v > GT.OBJ.REEDS) }; return tallest.any; };
  GT.tallWay = function (W, ax, ay, bx, by, half) {
    if (!hasTall(W)) return 0; const L = GT.dist(ax, ay, bx, by), ux = (bx - ax) / (L || 1), uy = (by - ay) / (L || 1); let mid = -1, side = new Set(), n = 0;
    const at = (x, y) => GT.inside(x, y) && W.o[GT.at(x, y)] > GT.OBJ.REEDS ? GT.at(x, y) : -1;
    for (let k = 0.6; k < L; k += 0.4) { const x = ax + ux * k, y = ay + uy * k, i = at(x, y); if (i >= 0 && i !== mid) { mid = i; n += 0.75; } if (half) for (const s of [-1, 1]) { const w = s * (0.35 + k * half), j = at(x - uy * w, y + ux * w); if (j >= 0 && j !== mid && !side.has(j)) { side.add(j); n += 0.2; } } }
    return Math.min(1.7, n);
  };
  const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1.7, 0.4], [-1.7, -0.4], [0.5, -1.5]];
  GT.plan = function (W, g, pin, x, y, wind, hole) {
    const theirs = hole && GT.theirs ? GT.theirs(W, hole) : null, fine = theirs && GT.hasBounds(hole) ? 0.6 : 0.3;      // ground of other holes, and how much a ball there is to be feared
    const lie = GT.surfAt(W, x, y), d = GT.dist(x, y, pin.x, pin.y), base = Math.atan2(pin.y - y, pin.x - x), reach = g.reach || 1; wind = wind || { x: 0, y: 0 };
    if (lie === SURF.GREEN || (d < 0.5 && (lie === SURF.FAIRWAY || lie === SURF.TEE))) return putt(W, g, pin, x, y, d, base);
    const P = c => GT.powAt(W, x, y, c); let most = 0; while (most < WEDGE && !GT.clubFits(W, x, y, base, most)) most++; const far = GT.CLUBS[most].carry * reach * P(most), sp = GT.spread(g, lie); let best = null;
    const total = far + (lie === SURF.DEEP || (lie === SURF.SAND && most > 8) ? 0.4 : lie === SURF.TEE ? GT.runOut(0) * reach * 0.9 : 1.6), aims = []; if (d <= total) { aims.push([0, d], [0.06, d], [-0.06, d]); if (d > 3) aims.push([0, d - 1.2], [0.12, d - 0.5], [-0.12, d - 0.5]); }
    if (d > total * 0.8) for (const L of [1, 0.88, 0.75, 0.6]) for (const a of [0, 0.09, -0.09, 0.19, -0.19, 0.32, -0.32, 0.48, -0.48, 0.66, -0.66]) if (total * L < d + 1) aims.push([a, total * L]);
    // Where the straight way goes over another hole, look along this one instead.
    const bent = theirs && d > 3 && GT.crosses(theirs, x, y, pin.x, pin.y) > 2 && !GT.wetAhead(W, hole, x, y, total);
    if (bent) for (const p of hole.line) { const v = GT.dist(p.x, p.y, x, y); if (v > 4 && v <= total) { const a = Math.atan2(p.y - y, p.x - x) - base; aims.push([Math.atan2(Math.sin(a), Math.cos(a)), v]); } }
    // Behind a tree nobody can hit over: look further to the sides, and for shorter shots that open up the next one.
    const tall = hasTall(W); if (tall && d <= total * 0.8 && GT.tallWay(W, x, y, pin.x, pin.y, sp.side * 0.5)) for (const L of [d * 0.95, d * 0.65, Math.min(4, d * 0.4)]) for (const a of [0.12, -0.12, 0.25, -0.25, 0.42, -0.42, 0.7, -0.7, 1.1, -1.1]) aims.push([a, L]);
    const blockedBy = dir => { let b = 0; for (let k = 0.7; k < 4.5; k += 0.5) { const u = x + Math.cos(dir) * k, v = y + Math.sin(dir) * k; if (!GT.inside(u, v)) break; const i = GT.at(u, v); if (W.o[i] && GT.OBJECTS[W.o[i]].tall > 0.35 + k * 0.45) b += 0.45; if (W.b[i]) b += 1; } return b; };
    for (const [a, L] of aims) {
      const dir = base + a, tx = x + Math.cos(dir) * L, ty = y + Math.sin(dir) * L; let s = 0; for (const [u, v] of RING) { const px = tx + Math.cos(dir) * u * sp.len * L - Math.sin(dir) * v * sp.side * L, py = ty + Math.sin(dir) * u * sp.len * L + Math.cos(dir) * v * sp.side * L, left = GT.dist(px, py, pin.x, pin.y); s += rough(W, px, py) + (theirs && GT.inside(px, py) && theirs[GT.at(px, py)] ? fine : bent && GT.surfAt(W, px, py) === SURF.WATER ? 1.4 : 0) + 2.2 + left / (20 * reach) + (left > 1.5 && left < 5 ? 0.06 : 0); }
      s = s / RING.length + blockedBy(dir) + (tall ? GT.tallWay(W, x, y, tx, ty, sp.side * 0.5) + (L < d - 1.5 ? 0.35 * Math.min(1, GT.tallWay(W, tx, ty, pin.x, pin.y, 0)) : 0) : 0);
      if (bent) { const over = GT.crosses(theirs, x, y, tx, ty); if (over > 2) s += Math.min(0.95, 0.3 + over * 0.12); if (GT.crosses(theirs, tx, ty, pin.x, pin.y) > 2) s += Math.min(0.5, 0.2 + Math.max(0, GT.lineLeft(hole, tx, ty) - GT.dist(tx, ty, pin.x, pin.y)) / (20 * reach)); }
      if (!best || s < best.s) best = { s, dir, L };
    }
    if (!best) best = { dir: base, L: Math.min(d, total) };
    // Choose the shortest club that gets there, then allow for the run and, for better golfers, the wind.
    const tx = x + Math.cos(best.dir) * best.L, ty = y + Math.sin(best.dir) * best.L, green = GT.surfAt(W, tx, ty) === SURF.GREEN; let club = -1, power = 1;
    const ok = c => GT.clubFits(W, x, y, best.dir, c);
    for (let c = WEDGE; c >= 0; c--) { if (!ok(c)) continue; const full = GT.CLUBS[c].carry * reach * P(c); let need = best.L - (green ? GT.runOut(c, true, best.L / full) : Math.min(best.L * 0.3, GT.runOut(c) * Math.min(1, reach))); need = Math.max(need, best.L * 0.55); power = need / full; club = c; if (power <= 1) break; }
    power = Math.min(power, 1); const C = GT.CLUBS[club].carry * reach * power * P(club), time = GT.arc(club, C).time, push = GT.windPush(wind, Math.cos(best.dir), Math.sin(best.dir)), know = 0.35 + g.skill * 0.6, dx = push.x * time * time / 2 * know * 0.85, dy = push.y * time * time / 2 * know * 0.85;
    const ux = Math.cos(best.dir) * C - dx, uy = Math.sin(best.dir) * C - dy; const rise = GT.heightAt(W, tx, ty) - GT.heightAt(W, x, y); power = GT.clamp(power * Math.hypot(ux, uy) / C + rise / Math.tan(GT.CLUBS[club].land * RAD) / (GT.CLUBS[club].carry * reach) * 0.8 * know, 0.05, 1.05);
    return { club, dir: Math.atan2(uy, ux), power, side: 0, aim: { x: tx, y: ty }, dist: best.L };
  };
  // How far to one side a putt is as it goes past the hole, d squares away in direction base, as an angle. What counts is where it crosses the hole, not where it stops.
  GT.offLine = function (q, x, y, base, d) {
    const p = q.pts, cx = Math.cos(base), cy = Math.sin(base); let a0 = 0, b0 = 0;
    for (let k = 3; k < p.length; k += 3) { const ex = p[k] - x, ey = p[k + 1] - y, a = ex * cx + ey * cy, b = ey * cx - ex * cy; if (a >= d) return Math.atan2(b0 + (b - b0) * (d - a0) / (a - a0 || 1), d); a0 = a; b0 = b; }
    return Math.atan2(b0, a0);
  };
  function putt(W, g, pin, x, y, d, base) {
    let dir = base, power = Math.min(1, (d + 0.07) / GT.CLUBS[GT.PUTTER].carry); const read = 0.25 + g.skill * 0.7;       // how much of the slope this golfer sees
    for (let k = 0; k < 3; k++) { const q = GT.shoot(W, { x, y, club: GT.PUTTER, dir, power, pin: null }), ex = q.end.x - x, ey = q.end.y - y, L = Math.hypot(ex, ey); if (L < 0.02) { power *= 1.5; continue; } const off = GT.offLine(q, x, y, base, d); dir -= GT.clamp(off, -0.6, 0.6) * read; power = GT.clamp(power * GT.lerp(1, (d + 0.07) / L, read), 0.004, 1); }
    return { club: GT.PUTTER, dir, power, side: 0, aim: { x: pin.x, y: pin.y }, dist: d };
  }
  // Turn a plan into an actual hit, with this golfer's mistakes in it. nerve above 1 makes it wilder.
  GT.swing = function (W, g, plan, x, y, rnd, nerve) {
    rnd = rnd || GT.R; const lie = GT.surfAt(W, x, y), q = 1 - g.skill, n = nerve || 1, o = { x, y, club: plan.club, dir: plan.dir, power: plan.power, side: 0, reach: g.reach || 1, rnd, duff: false };
    if (plan.club === GT.PUTTER) { const near = 1 - 0.35 * GT.clamp(1 - plan.dist / 0.4, 0, 1); o.dir += rnd.normal() * (0.16 + q * 0.13) * near * n; o.power *= Math.max(0.3, 1 + rnd.normal() * (0.055 + q * 0.077) * n); return o; }
    const sp = GT.spread(g, lie), tight = plan.dist < 4 ? 1.15 : 1; o.dir += rnd.normal() * sp.side * 0.7 * n * tight; o.side = rnd.normal() * sp.side * 2.4 * n; o.power *= Math.max(0.2, 1 + rnd.normal() * sp.len * n * tight);
    if (lie === SURF.SAND && potted(W, x, y)) { o.side *= 1.3; if (rnd() < (0.1 + q * 0.42) * n) { o.power *= 0.12 + rnd() * 0.3; o.duff = true; return o; } }      // it hits the wall and rolls back
    // Sand under the ball. Too much of it and the shot dies, sometimes in the same bunker; none at all and it flies over the green. Unraked sand makes both likelier.
    if (lie === SURF.SAND && !potted(W, x, y)) {
      const mess = (W.g ? 1 + 0.5 * GT.clamp((170 - W.g[GT.at(x, y)]) / 170, 0, 1) : 1) * n, luck = rnd(), fat = (0.015 + q * q * 0.3) * mess, thin = plan.dist < 5 ? (0.02 + q * 0.27) * mess : 0;
      if (luck < fat) { o.power *= plan.dist < 5 ? 0.12 + rnd() * 0.5 : 0.3 + rnd() * 0.4; o.duff = true; return o; }
      if (luck < fat + thin) { o.power = Math.min(1, o.power * (1.5 + rnd() * 0.8)); return o; }
    }
    if (rnd() < q * q * 0.09 * n) { o.power *= 0.2 + rnd() * 0.3; o.duff = true; } return o;
  };

  // Play one hole on paper. Gives strokes and how it went. Used for rating holes, for professionals off screen and for forecasts.
  GT.playOut = function (W, g, hole, wind, rnd, most) {
    rnd = rnd || GT.R; const from = hole.tees && GT.teeFor ? GT.teeFor(W, hole, g) : hole.tee; let x = from.x, y = from.y, n = 0, water = 0, out = 0, sand = 0, putts = 0, drive = 0; const max = most || 10, bounds = GT.outOf ? GT.outOf(W, hole) : null;
    while (n < max) { const plan = GT.plan(W, g, hole.pin, x, y, wind, hole), o = GT.swing(W, g, plan, x, y, rnd); o.pin = hole.pin; o.out = bounds; o.wind = wind; const q = GT.shoot(W, o); n++; if (plan.club === GT.PUTTER) putts++; if (n === 1) drive = GT.dist(x, y, q.end.x, q.end.y); if (q.res === 'holed') break; if (q.res === 'water') { water++; n++; } if (q.res === 'out') { out++; n++; } x = q.drop.x; y = q.drop.y; if (GT.surfAt(W, x, y) === SURF.SAND) sand++; }
    return { n: Math.min(n, max), water, out, sand, putts, drive };
  };
})();
