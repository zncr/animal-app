/* Where balls come to rest. Every shot by a visitor or a member leaves a mark on the hole, and the last two hundred are kept.
 * Putts that stay on the green are left out: there would be nothing else to see. From the marks Morag works out what would be
 * worth changing. The dots themselves are drawn in overlays.js.
 *
 * h.balls = { from: where the tee and the bends were, pin: {x, y}, ground: what the land beside the hole was like,
 *             old: how many of the marks are from before the land last changed, list: the marks, six letters each }
 * Greenkeepers move the flag about its green every morning, so the marks are only dropped when it goes to another place altogether. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF } = GT, N = GT.N;
  const MOST = (GT.MOST_BALLS = 200), FEW = 10, SIZE = 6, FINE = 40;          // FINE: a place is kept to a fortieth of a square
  const OUT = (GT.BALL_OUT = 11), TREE = 16;                                   // what became of a ball: a surface, or out; 16 more when it hit a tree
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', NO = new Map([...ABC].map((c, k) => [c, k]));

  /* ---------- one mark ---------- */
  const write = m => {
    const x = Math.round(GT.clamp(m.x, 0, N - 0.05) * FINE), y = Math.round(GT.clamp(m.y, 0, N - 0.05) * FINE);
    return ABC[x >> 6] + ABC[x & 63] + ABC[y >> 6] + ABC[y & 63] + ABC[m.s + (m.tree ? TREE : 0)] + ABC[GT.clamp(m.n, 1, 15)];
  };
  // x, y; s: the surface it lay on, or GT.BALL_OUT; n: which shot of the hole it was, 1 from the tee. null for nonsense.
  const read = (t, k) => {
    const q = [0, 1, 2, 3, 4, 5].map(i => NO.get(t[k + i])); if (q.some(v => v === undefined)) return null;
    const x = (q[0] * 64 + q[1]) / FINE, y = (q[2] * 64 + q[3]) / FINE, s = q[4] & 15;
    return x < N && y < N && s <= OUT && s !== SURF.FLOOR && q[4] < 32 && q[5] > 0 && q[5] < 16 ? { x, y, s, tree: q[4] >= TREE, n: q[5] } : null;
  };

  /* ---------- is it still the same hole? ---------- */
  const shape = h => [h.tee, ...(h.bends || [])].map(p => `${Math.round(p.x * 4)},${Math.round(p.y * 4)}`).join(' ');
  const same = (h, B) => !!B && B.from === shape(h) && GT.dist(h.pin.x, h.pin.y, B.pin.x, B.pin.y) < 5.5;
  // A number for the land beside the hole: its grass, sand and water, the trees close to the line of play, and who owns it.
  const grounds = new WeakMap();
  function ground(W, h, pin) {
    const had = grounds.get(h), key = `${W.rev}|${shape(h)}|${pin.x},${pin.y}`; if (had && had.key === key) return had.v;
    const seen = new Set(), own = new Set(); let v = 2166136261; const mix = k => { v = Math.imul(v ^ k, 16777619) >>> 0; };
    for (const p of GT.holeLine({ tee: h.tee, bends: h.bends, pin })) {
      const cx = Math.floor(p.x), cy = Math.floor(p.y);
      for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
        const x = cx + i, y = cy + j, k = y * N + x; if (!GT.inside(x, y) || seen.has(k) || Math.hypot(i, j) > 5.2) continue; seen.add(k); const s = W.s[k];
        if (s === SURF.FAIRWAY || s === SURF.GREEN || s === SURF.SAND || s === SURF.WATER) { mix(k); mix(s); }
        if (W.o[k] && Math.hypot(i, j) < 3.2) { mix(k); mix(32); }
      }
      for (const [i, j] of [[-9, -9], [0, -9], [9, -9], [-9, 0], [0, 0], [9, 0], [-9, 9], [0, 9], [9, 9]]) if (GT.inside(cx + i, cy + j)) own.add(GT.plotAt(cx + i, cy + j));
    }
    for (const p of own) mix(p * 2 + W.own[p]);
    grounds.set(h, { key, v }); return v;
  }

  /* ---------- keeping them ---------- */
  GT.on('rest', d => {
    const W = GT.W, h = d.hole, q = d.q; if (d.g.kind !== 'visitor' && d.g.kind !== 'member') return;
    const x = GT.clamp(q.end.x, 0, N - 0.05), y = GT.clamp(q.end.y, 0, N - 0.05), s = q.res === 'out' ? OUT : q.res === 'water' ? SURF.WATER : q.res === 'holed' ? SURF.GREEN : GT.surfAt(W, x, y);
    if (d.putt && s === SURF.GREEN) return;
    let B = h.balls; if (!same(h, B)) B = h.balls = { from: shape(h), pin: { x: h.pin.x, y: h.pin.y }, ground: 0, old: 0, list: '' };
    const now = ground(W, h, B.pin); if (B.ground !== now) { B.ground = now; B.old = B.list.length / SIZE; }
    B.list += write({ x, y, s: s === SURF.FLOOR ? SURF.PATH : s, tree: (q.hit || []).includes('tree') || (GT.inside(x, y) && !!W.o[GT.at(x, y)]), n: d.n });
    const over = B.list.length / SIZE - MOST; if (over > 0) { B.list = B.list.slice(over * SIZE); B.old = Math.max(0, B.old - over); }
  });
  // The marks on a hole, oldest first. old: from before the land beside the hole last changed.
  GT.ballsOn = function (W, h) {
    const B = h.balls, out = []; if (!same(h, B)) return out; const all = B.list.length / SIZE, old = ground(W, h, B.pin) === B.ground ? B.old : all;
    for (let k = 0; k < all; k++) { const m = read(B.list, k * SIZE); if (m) { m.old = k < old; out.push(m); } } return out;
  };
  // From a save: only what makes sense, or nothing.
  GT.goodBalls = function (B) {
    const num = v => typeof v === 'number' && isFinite(v); if (!B || typeof B !== 'object' || typeof B.list !== 'string' || typeof B.from !== 'string' || !B.pin || !num(B.pin.x) || !num(B.pin.y)) return null;
    let list = '', old = 0; const was = num(B.old) ? B.old : 0, end = Math.min(B.list.length, MOST * SIZE * 2);
    for (let k = 0; k + SIZE <= end; k += SIZE) if (read(B.list, k)) { list += B.list.slice(k, k + SIZE); if (k / SIZE < was) old++; }
    const over = Math.max(0, list.length / SIZE - MOST); return list ? { from: B.from.slice(0, 200), pin: { x: B.pin.x, y: B.pin.y }, ground: num(B.ground) ? B.ground : 0, old: Math.max(0, old - over), list: list.slice(over * SIZE) } : null;
  };

  /* ---------- what they say ---------- */
  // The place that half the balls finish closest to: {x, y, r}, where r holds half of them. A lone ball cannot drag it about as it would an average.
  function middle(L) {
    let best = null; for (const p of L) { const D = L.map(q => GT.dist(p.x, p.y, q.x, q.y)).sort((a, b) => a - b), r = D[Math.ceil(D.length / 2) - 1]; if (!best || r < best.r) best = { x: p.x, y: p.y, r }; } return best;
  }
  // Every square of the green, and how far any point is from it.
  function greenOf(W, h) {
    const at = GT.at(h.pin.x, h.pin.y), seen = new Set(W.s[at] === SURF.GREEN ? [at] : []); for (const i of seen) for (const j of [i - 1, i + 1, i - N, i + N]) if (seen.size < 200 && j >= 0 && j < N * N && W.s[j] === SURF.GREEN) seen.add(j);
    const L = [...seen].map(i => ({ x: i % N + 0.5, y: Math.floor(i / N) + 0.5 })), sum = k => L.reduce((a, p) => a + p[k], 0) / L.length;
    return { mid: L.length ? { x: sum('x'), y: sum('y') } : h.pin, off: (x, y) => L.reduce((a, p) => Math.min(a, GT.dist(p.x, p.y, x, y)), 99) - 0.5 };
  }
  // The sand or water beside the hole, or its trees when surf is null, square by square.
  function squares(W, h, surf) {
    const out = new Set(); for (const p of h.line || GT.holeLine(h)) for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const x = Math.floor(p.x) + i, y = Math.floor(p.y) + j; if (GT.inside(x, y) && (surf === null ? W.o[y * N + x] : W.s[y * N + x] === surf)) out.add(y * N + x); }
    return [...out].map(i => ({ x: i % N + 0.5, y: Math.floor(i / N) + 0.5 }));
  }
  const nearest = (L, p) => L.reduce((a, q) => Math.min(a, GT.dist(p.x, p.y, q.x, q.y)), 99);
  const SIDES = { short: 'short of it', long: 'over the back', left: 'on the left', right: 'on the right' };

  /* Morag's reading of a hole: {n: marks that count, first: tee shots among them, lines: [up to three sentences], ring: {x, y, r} or null}.
   * Every number in the sentences is a count of the marks. Only shots hit since the land last changed are used. */
  GT.ballTalk = function (W, h) {
    const all = GT.ballsOn(W, h), L = all.filter(m => !m.old), F = L.filter(m => m.n === 1), n = F.length, was = all.length - L.length, say = [], out = { n: L.length, first: n, lines: [], ring: null };
    if (n < FEW) {
      out.lines = [!all.length ? (h.wrong ? 'Nobody can play this one until it’s mended.' : !h.open ? 'It’s closed, so nobody has hit anything.' : 'Nobody has played it yet. Give them a day.')
        : was ? `The land has changed since most of these were hit. ${n ? `Only ${GT.plural(n, 'tee shot')} since then` : 'Nobody has teed off since then'}, so ask me again in a day or two.`
          : `Only ${GT.plural(n, 'tee shot')} so far. I don’t gossip until I’ve seen ten.`]; return out;
    }
    const pick = L => L[h.id % L.length], of = k => `${k || 'None'} of ${n} tee shots`, only = k => k ? `Only ${of(k)}` : of(k), tee = f => F.filter(f).length, sand = squares(W, h, SURF.SAND), G = greenOf(W, h), wet = tee(m => m.s === SURF.WATER), gone = tee(m => m.s === OUT), wood = tee(m => m.tree && m.s !== SURF.WATER && m.s !== OUT);
    const add = (weight, text) => say.push({ weight, text });
    if (wet / n >= 0.08) add(5 + wet / n * 8, wet / n > 0.3 ? `${of(wet)} end up in the water. That’s robbery. Give people a dry way round it.` : `${of(wet)} end up in the water. ${pick(['Enough to make them think, not enough to make them cry.', 'The ducks are used to it.'])}`);
    if (gone / n >= 0.08) add(6 + gone / n * 8, `${of(gone)} leave our land and don’t come back. Turn the hole away from the edge, or buy the plot next door.`);
    if (wood / n >= 0.15) add(3 + wood / n * 6, wood / n > 0.4 ? `${of(wood)} hit a tree. That’s forestry. Thin them out.` : `${of(wood)} hit a tree, so the trees are earning their keep.`);

    if (h.par > 3) {
      // Where tee shots come down, and whether there is anything there.
      const dry = F.filter(m => m.s !== SURF.WATER && m.s !== OUT), P = dry.length >= FEW * 0.8 ? middle(dry) : null, tight = P && P.r <= 4.2;
      if (tight) {
        const far = GT.dist(P.x, P.y, h.tee.x, h.tee.y), R = Math.max(1.5, P.r), pond = squares(W, h, SURF.WATER), woods = squares(W, h, null).filter(q => GT.dist(q.x, q.y, P.x, P.y) < R).length, by = sand.filter(q => GT.dist(q.x, q.y, P.x, P.y) < R + 1.5), caught = tee(m => m.s === SURF.SAND && nearest(by, m) < 1); out.ring = { x: P.x, y: P.y, r: R };
        const half = `Half the tee shots${dry.length < n ? ' we get back' : ''} finish within ${GT.far(R)} of one spot, ${GT.far(far, 5)} out`;
        if (!by.length && nearest(pond, P) > R + 1.5 && woods < 5) add(7, `${half}, and there’s no sand or water near it. A bunker at the edge of the ring would ${pick(['give them something to think about', 'spoil a few afternoons, in a good way'])}.`);
        else if (by.length && !caught) add(6, `${half}. There’s a bunker beside it, and not one of ${n} tee shots has gone in. Move it closer.`);
        else if (caught / n > 0.3) add(7, `${of(caught)} end in the sand where drives come down. That’s a toll, not a hazard. I’d fill some of it in.`);
        else if (caught) add(4, `${of(caught)} ${caught === 1 ? 'has ended' : 'end'} in the sand where drives come down. ${caught / n < 0.05 ? 'It could stand a little closer.' : 'That’s about right.'}`);
      }
      const fair = tee(m => m.s === SURF.FAIRWAY || m.s === SURF.GREEN); if (fair / n < 0.4) add(4.5 + (0.4 - fair / n) * 5, `${only(fair)} ${fair === 1 ? 'finds' : 'find'} the fairway. Widen it, or move it to where people hit.`); else if (fair / n > 0.75 && !wet && !gone) add(2, `${of(fair)} sit up on the fairway. Nobody has had to be clever yet.`);
    } else {
      const on = tee(m => m.s === SURF.GREEN), trap = tee(m => m.s === SURF.SAND && G.off(m.x, m.y) < 4);
      if (trap / n > 0.3) add(7, `${of(trap)} end in the bunker by the green. That’s a toll, not a hazard. I’d fill some of it in.`); else if (trap) add(5, `${of(trap)} ${trap === 1 ? 'has ended' : 'end'} in the bunker by the green. ${trap / n < 0.05 ? 'It must get lonely in there.' : 'That’s about right.'}`);
      add(on / n > 0.6 || on / n < 0.15 ? 5.5 : 3, on / n > 0.6 ? `${of(on)} stay on the green. It’s kind, for golf.` : on / n < 0.15 ? `${only(on)} ${on === 1 ? 'stays' : 'stay'} on the green. It could be bigger.` : `${of(on)} stay on the green.`);
    }

    // Round the green: does the sand catch anybody, and where do the misses go?
    const close = L.filter(m => (h.par === 3 || m.n > 1) && m.s !== SURF.GREEN && G.off(m.x, m.y) < 4), K = close.length, bunker = sand.filter(q => G.off(q.x, q.y) < 4), inIt = close.filter(m => m.s === SURF.SAND).length;
    if (K >= FEW) {
      const line = h.line || GT.holeLine(h), a = line[Math.max(0, line.length - 6)], dir = Math.atan2(G.mid.y - a.y, G.mid.x - a.x), side = p => { const t = Math.atan2(p.y - G.mid.y, p.x - G.mid.x) - dir, u = Math.cos(t), v = Math.sin(t); return Math.abs(u) > Math.abs(v) ? (u > 0 ? 'long' : 'short') : v > 0 ? 'right' : 'left'; };
      const count = {}; for (const m of close) { const k = side(m); count[k] = (count[k] || 0) + 1; } const top = Object.keys(count).sort((p, q) => count[q] - count[p])[0], there = bunker.some(q => side(q) === top);
      if (count[top] / K >= 0.4 && !there) add(6.5, `${count[top]} of the ${K} balls that missed the green nearby went ${SIDES[top]}, where there’s no sand at all. That’s where I’d put a bunker.`);
      else if (bunker.length && !inIt) add(6, `${K} balls have missed the green nearby, and the bunker there hasn’t caught one of them. It’s decoration.`);
      else if (h.par > 3 && inIt / K > 0.45) add(5, `${inIt} of the ${K} balls that missed the green nearby are in the sand. Leave them somewhere else to miss.`);
      else if (h.par > 3 && inIt) add(3, `The sand by the green caught ${inIt} of the ${K} balls that missed it nearby. That’s fair.`);
    }
    const into = L.filter(m => m.s === SURF.SAND).length; if (sand.length && L.length >= 30 && into / L.length < 0.03 && !say.some(q => /sand|bunker/.test(q.text) && !/I’d put a/.test(q.text))) add(6, `There’s sand on this hole, and ${into ? `only ${into}` : 'none'} of the last ${L.length} shots ended in it. It’s decoration.`);
    if (!sand.length && !say.some(q => /bunker/.test(q.text))) add(4, 'There isn’t a bunker anywhere on it. Nobody has to think about sand.');

    // The three that matter most, in the order a hole is played.
    const keep = say.slice().sort((p, q) => q.weight - p.weight).slice(0, 3); out.lines = say.filter(q => keep.includes(q)).map(q => q.text); return out;
  };
})();
