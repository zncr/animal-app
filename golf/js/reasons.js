/* Why somebody is happy or cross, and what people make of each hole. Every change of mood comes through GT.feel (thoughts.js), which
 * tells GT.felt here, so the reasons shown are the ones that really moved the mood. club.js gives each kind of thought its plain name.
 * golfer.why = {'d' + name or 'u' + name: how much it changed the mood}. hole.said = the same for everybody there, fading day by day. */
(function () {
  'use strict';
  const GT = globalThis.GT;
  const add = (o, key, by) => { o[key] = (o[key] || 0) + Math.abs(by); }; // prettier-ignore
  GT.felt = function (g, key, by, line) {
    const w = GT.reasonOf(key);
    if (!w || !by) return;
    const k = (by < 0 ? 'd' : 'u') + w[1];
    add(g.why || (g.why = {}), k, by);
    if (by < 0) (g.whyLine || (g.whyLine = {}))[w[1]] = line;
    const h = g.holeId && g.kind !== 'you' && g.kind !== 'pro' && !GT.isLuck(w[1]) && GT.W.holes.find(q => q.id === g.holeId);
    if (h) add(h.said || (h.said = {}), k, by);
  };
  const sorted = (o, side) =>
    Object.entries(o || {})
      .filter(q => q[0][0] === side)
      .map(([k, by]) => ({ what: k.slice(1), by }))
      .sort((a, b) => b.by - a.by);
  // What has annoyed and what has pleased a golfer, the biggest first: {down: [{what, by, line}], up: [{what, by}]}.
  GT.whyOf = g => ({ down: sorted(g.why, 'd').map(q => Object.assign(q, { line: (g.whyLine || {})[q.what] })), up: sorted(g.why, 'u') });
  GT.isCross = g => g.mood < 47;
  // What the cross people here now have in common: [{what, n: how many of them name it first, all: how many mention it}].
  GT.whyCross = function (W) {
    const L = (GT.golfers || []).filter(g => g.kind !== 'you' && g.kind !== 'pro' && GT.isCross(g)),
      out = {};
    for (const g of L)
      GT.whyOf(g).down.forEach((q, i) => {
        const o = out[q.what] || (out[q.what] = { what: q.what, n: 0, all: 0, by: 0 });
        if (!i) o.n++;
        o.all++;
        o.by += q.by;
      });
    return { n: L.length, of: (GT.golfers || []).length, list: Object.values(out).sort((a, b) => b.n - a.n || b.by - a.by) };
  };
  /* A hole: what people like most and least about it. Null where hardly anybody has said a thing. */
  GT.holeSays = function (h) {
    const top = side => (sorted(h.said, side)[0] || { by: 0 }).by >= 2 ? sorted(h.said, side)[0].what : null; // prettier-ignore
    const sum = side => sorted(h.said, side).reduce((a, q) => a + q.by, 0),
      up = sum('u'),
      down = sum('d');
    return { up: top('u'), down: top('d'), share: up + down < 8 ? null : up / (up + down) };
  };
  GT.on('dayStart', () => {
    for (const h of (GT.W || { holes: [] }).holes)
      for (const k in h.said || {}) {
        h.said[k] *= 0.65;
        if (h.said[k] < 0.5) delete h.said[k];
      }
  });
  GT.goodSaid = o => {
    const out = {};
    if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of Object.keys(o).slice(0, 80)) if (/^[du]/.test(k) && GT.isReason(k.slice(1)) && Number.isFinite(o[k]) && o[k] > 0) out[k] = Math.min(o[k], 1e5);
    return out;
  };
})();
