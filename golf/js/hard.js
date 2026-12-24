/* What the skill tree adds to the course itself: gentle holes and cruel ones, deep pot bunkers and extra-long back tees.
 * hole.pots: its bunkers are pots, with steep walls. hole.far: its back tee stands as far back as there is room. Both can be undone. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    N = GT.N,
    { SURF } = GT,
    clamp = GT.clamp;

  // The same as the other ready-made holes (holes.js), with the step of the skill tree that opens them.
  GT.SHAPES.push(
    { key: 'garden', par: 3, name: 'The front garden', line: 'So short that nobody has ever been cross on it.', len: 10, bends: [], bunkers: 0, wide: 1.5, need: { key: 'easy', n: 1 } },
    { key: 'meadow', par: 4, name: 'The meadow', line: 'As wide as it is friendly. You would have to try to miss it.', len: 27, bends: [[0.5, 3]], bunkers: 0, wide: 1.7, need: { key: 'easy', n: 1 } },
    { key: 'picnic', par: 5, name: 'The picnic', line: 'Three easy swings, and somewhere nice to sit between them.', len: 47.5, bends: [[0.5, 4]], bunkers: 1, wide: 1.7, need: { key: 'easy', n: 2 } },
    { key: 'carry', par: 4, name: 'The long carry', line: 'Water from the tee to well past where most people land.', len: 41, bends: [], bunkers: 4, wide: 0.9, water: [-5, -2.5, 0, 2.5, 5].flatMap(off => [{ t: 0.24, off, r: 2 }, { t: 0.34, off, r: 2 }]), over: 0.29, need: { key: 'serious', n: 1 } }, // prettier-ignore
    { key: 'moat', par: 3, name: 'The moat', line: 'A long iron over water, with sand for those who are nearly good enough.', len: 20.5, bends: [], bunkers: 5, water: [{ t: 0.62, off: 0, r: 3.4 }, { t: 0.66, off: -4.4, r: 2.6 }, { t: 0.66, off: 4.4, r: 2.6 }], over: 0.64, need: { key: 'serious', n: 2 } }, // prettier-ignore
    { key: 'cape', par: 4, name: 'The cape', line: 'It curls round a lake. Bite off as much as you dare, then find the green.', len: 39, bends: [[0.55, 9]], bunkers: 5, wide: 0.78, water: [{ t: 0.34, off: 1.2, r: 4 }, { t: 0.52, off: 2, r: 4.6 }, { t: 0.7, off: 1.4, r: 3.8 }], need: { key: 'serious', n: 2 } }, // prettier-ignore
    { key: 'monster', par: 5, name: 'The monster', line: 'Six hundred yards, two crossings and no sympathy.', len: 57.5, bends: [[0.36, -4.5], [0.68, 4.5]], bunkers: 5, wide: 0.74, water: [-5, -2.5, 0, 2.5, 5].flatMap(off => [{ t: 0.37, off: off - 3, r: 1.8 }, { t: 0.8, off: off + 2, r: 1.7 }]), over: 0.8, need: { key: 'serious', n: 3 } }, // prettier-ignore
  );
  GT.shapeOpen = q => GT.skillOpen(q.need);

  /* ---------- pot bunkers ---------- */
  const POTS = { key: 'serious', n: 1 },
    FAR = { key: 'serious', n: 2 };
  GT.potCost = () => GT.costOf(900);
  GT.farCost = () => GT.costOf(1500);
  // Which squares of sand are pots: those of the holes that have them, as far as six squares from the line of play. Kept until the land changes.
  let seen = { W: null, key: '', set: null };
  function pots(W) {
    let key = W.rev + '.';
    for (const h of W.holes) if (h.pots) key += h.id + ',';
    if (seen.W === W && seen.key === key) return seen.set;
    let set = null;
    for (const h of W.holes) {
      if (!h.pots || !h.line) continue;
      set = set || new Set();
      for (const p of h.line)
        for (let y = Math.floor(p.y) - 6; y <= p.y + 6; y++)
          for (let x = Math.floor(p.x) - 6; x <= p.x + 6; x++) if (GT.inside(x, y) && W.s[y * N + x] === SURF.SAND) set.add(y * N + x);
    }
    seen = { W, key, set };
    return set;
  }
  GT.potAt = function (W, x, y) {
    if (!W.holes) return false; // a bare field that something is measured on
    const set = pots(W);
    return !!set && set.has(GT.at(x, y));
  };
  GT.hasSand = (W, h) => !!h.line && h.line.some(p => { for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (GT.inside(p.x + x, p.y + y) && GT.surfAt(W, p.x + x, p.y + y) === SURF.SAND) return true; return false; }); // prettier-ignore
  const tell = h => {
    h.stale = true;
    GT.W.rev++;
    GT.emit('holes', GT.W);
    const X = h.line.map(p => p.x), Y = h.line.map(p => p.y), at = v => clamp(Math.floor(v), 0, N - 1); // prettier-ignore
    GT.emit('land', { x0: at(Math.min(...X) - 9), y0: at(Math.min(...Y) - 9), x1: at(Math.max(...X) + 9), y1: at(Math.max(...Y) + 9) });
  };
  GT.setPots = function (h, on) {
    if (!!h.pots === !!on) return { ok: true };
    if (on) {
      if (!GT.skillOpen(POTS)) return { ok: false, why: `That needs a skill: ${GT.skillWords(POTS)}.` };
      if (!GT.hasSand(GT.W, h)) return { ok: false, why: 'This hole has no bunkers yet.' };
      if (!GT.can(GT.potCost())) return { ok: false, why: 'You cannot afford that yet.' };
      GT.spend(GT.potCost(), 'build');
    }
    if (on) h.pots = true;
    else delete h.pots;
    tell(h);
    return { ok: true };
  };
  GT.setFar = function (h, on) {
    if (!!h.far === !!on) return { ok: true };
    const W = GT.W,
      had = GT.teeLen(W, h, 'back'),
      place = h.tees && h.tees.back ? { x: h.tees.back.x, y: h.tees.back.y } : null;
    if (on) {
      if (!GT.skillOpen(FAR)) return { ok: false, why: `That needs a skill: ${GT.skillWords(FAR)}.` };
      if (!GT.can(GT.farCost())) return { ok: false, why: 'You cannot afford that yet.' };
      h.far = true;
      GT.setTees(W, h);
      if (GT.teeLen(W, h, 'back') < had + 0.8) {
        delete h.far;
        GT.setTees(W, h);
        if (place && GT.moveSideTee) GT.moveSideTee(h, 'back', place.x, place.y);
        return { ok: false, why: 'There is no room further back on your land.' };
      }
      GT.spend(GT.farCost(), 'build');
    } else {
      delete h.far;
      GT.setTees(W, h);
    }
    tell(h);
    return { ok: true, len: GT.teeLen(W, h, 'back') };
  };
  GT.HARD = { pots: POTS, far: FAR };
})();
