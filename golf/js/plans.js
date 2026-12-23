/* Plan before you pay. A hole is tried out on a copy of the land and judged there, so its marks can be shown before anything is dug.
 * A hole that is wanted later is kept as a plan: how it lies and what goes on it, not the squares, so that its price, its marks and
 * whether it still fits are always worked out from the land as it is now. Nothing is paid until it is built.
 *
 * W.plans = [{ id: the number the hole will have, key: 'A' to 'H', tee, pin, bends, bunkers, wide, water, bridge, over: as for GT.planHole,
 *              poor: true while there has not been the money for it }] */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF } = GT, N = GT.N, KEYS = 'ABCDEFGH';
  GT.MAX_PLANS = KEYS.length;
  GT.plansOf = W => W.plans || (W.plans = []);

  /* ---------- trying a hole out ---------- */
  // Marks for a planned hole, from the same judge as for a real one. id: the number it would have, since each hole is judged with its own luck.
  GT.tryHole = function (W, plan, id) {
    const C = Object.assign({}, W, { h: W.h.slice(), s: W.s.slice(), o: W.o.slice(), g: W.g.slice() });
    const e = { obj: (i, v) => { C.o[i] = v; }, surf: (i, v) => { C.s[i] = v; }, high: (k, v) => { C.h[k] = Math.round(GT.clamp(v, 0, 12) * 16) / 16; } };        // heights in sixteenths, as in GT.edit
    GT.layHole(e, C, plan); const h = { id, tee: plan.tee, pin: plan.pin, bends: plan.bends }; GT.freshen(C, h); if (GT.shapeGreen) GT.shapeGreen(C, h, e, 1); if (GT.setTees) GT.setTees(C, h, e); return Object.assign(GT.rateHole(C, h), { wrong: h.wrong });
  };
  // Look at a hole laid out as o (see GT.planHole). plan: its squares; cost: the whole price; why: what is wrong with it, or null;
  // plots: how many plots would have to be bought first. A hole that lacks only land is priced and judged as if the land were yours.
  GT.lookAt = function (W, o, plan) {
    plan = plan || GT.planHole(W, o); if (!plan.wrong.length) return { plan, cost: plan.cost, why: null, plots: 0, W };
    const all = GT.planHole(Object.assign({}, W, { own: new Uint8Array(W.own.length).fill(1) }), o); if (all.wrong.length) return { plan, cost: all.cost, why: all.wrong[0], plots: 0, W };
    const own = W.own.slice(); let plots = 0; for (const p of [...all.tiles.map(t => ({ x: t.i % N, y: Math.floor(t.i / N) })), ...all.clear.map(i => ({ x: i % N, y: Math.floor(i / N) })), ...all.line]) { const k = GT.plotAt(p.x, p.y); if (!own[k]) { for (const f of GT.field(W, k)) own[f] = 1; plots++; } }
    return { plan: all, cost: all.cost, why: plan.wrong[0], plots, W: Object.assign({}, W, { own }) };
  };
  // Judge what GT.lookAt found. Takes a few hundredths of a second, so wait until nobody is dragging anything.
  GT.judgeLook = (q, id) => { if (!q.rate && (!q.why || q.plots)) q.rate = GT.tryHole(q.W, q.plan, id); return q.rate || null; };

  /* ---------- keeping plans ---------- */
  const bare = o => { const f = v => Math.round(v * 1000) / 1000, q = { tee: { x: Math.floor(o.tee.x) + 0.5, y: Math.floor(o.tee.y) + 0.5 }, pin: { x: Math.floor(o.pin.x) + 0.5, y: Math.floor(o.pin.y) + 0.5 }, bends: (o.bends || []).map(b => ({ x: f(b.x), y: f(b.y) })), bunkers: o.bunkers === undefined ? 1 : o.bunkers, wide: o.wide || 1, water: (o.water || []).map(w => ({ t: f(w.t), off: f(w.off), r: f(w.r) })) }; for (const k of ['bridge', 'over']) if (o[k] !== undefined) q[k] = f(o[k]); return q; };
  // Keep a hole as a plan, or change the plan `old`. Only what could be built one day is kept: land that is missing can be bought.
  GT.savePlan = function (W, o, old) {
    const L = GT.plansOf(W), q = bare(o), look = GT.lookAt(W, q); if (look.why && !look.plots) return { ok: false, why: look.why };
    if (!old && L.length >= GT.MAX_PLANS) return { ok: false, why: `${GT.MAX_PLANS} plans is plenty. Build one, or throw one away.` };
    const p = Object.assign(old && L.includes(old) ? old : { id: W.nextId++, key: [...KEYS].find(k => !L.some(z => z.key === k)) }, q); for (const k of ['bridge', 'over']) if (q[k] === undefined) delete p[k];
    p.poor = !GT.can(look.cost); if (!L.includes(p)) L.push(p); looks.delete(p); GT.emit('plans', W); return { ok: true, plan: p };
  };
  GT.dropPlan = function (W, p) { W.plans = GT.plansOf(W).filter(q => q !== p); GT.emit('plans', W); };
  // Build a plan, as it was kept or as changed to o. If building it is undone, the plan comes back.
  const built = new Map();
  GT.buildPlan = function (p, o) {
    const W = GT.W, plan = GT.planHole(W, bare(o || p)); if (![...W.holes, ...W.builds].some(q => q.id === p.id)) { plan.id = p.id; W.nextId = Math.max(W.nextId, p.id + 1); }
    const r = GT.addHole(plan); if (r.ok) { if (o) Object.assign(p, bare(o)); built.set(r.hole, { p, W }); GT.dropPlan(W, p); } return r;
  };
  GT.on('edit', d => { if (d.label === 'undo') for (const [h, b] of [...built]) if (b.W === GT.W && !b.W.holes.includes(h)) { built.delete(h); const L = GT.plansOf(b.W); if (L.length < GT.MAX_PLANS) { if (L.some(q => q.key === b.p.key)) b.p.key = [...KEYS].find(k => !L.some(q => q.key === k)); L.push(b.p); GT.emit('plans', b.W); } } });
  GT.on('dropHole', h => built.delete(h)); GT.on('enter', () => built.clear());

  // How a plan looks on the land as it is now. Worked out again when the course changes; its marks (rate) wait for GT.judgePlans.
  const looks = new WeakMap();
  GT.planLook = function (W, p) { const key = `${W.rev}|${W.holes.map(h => h.id).join()}`, had = looks.get(p); if (had && had.key === key) return had; const q = Object.assign(GT.lookAt(W, p), { key }); looks.set(p, q); return q; };
  // Judge one plan that has no marks yet. True if there was one.
  GT.judgePlans = W => { const p = GT.plansOf(W).find(z => { const q = GT.planLook(W, z); return !q.rate && (!q.why || q.plots); }); if (p) GT.judgeLook(GT.planLook(W, p), p.id); return !!p; };

  // Say so once when there is money for a plan that was too dear.
  GT.on('hour', () => {
    const W = GT.W; if (!W || !W.plans || GT.S.demo) return; for (const p of W.plans) { if (!p.poor) continue; const q = GT.planLook(W, p); if (q.why || !GT.can(q.cost)) continue; p.poor = false; GT.tell(`There’s enough in the bank for plan ${p.key} now. It costs ${GT.money(q.cost)}.`, 'good', q.plan.line[q.plan.line.length >> 1]); return; }
  });

  // From a save: only what makes sense. Whether a plan still fits is found out when it is looked at.
  GT.goodPlans = function (L) {
    const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi, at = p => !!p && num(p.x, 0, N - 0.01) && num(p.y, 0, N - 0.01), out = []; if (!Array.isArray(L)) return out;
    for (const p of L) {
      if (out.length >= GT.MAX_PLANS || !p || typeof p !== 'object' || !at(p.tee) || !at(p.pin) || !Number.isInteger(p.id) || p.id < 1 || p.id > 1e9 || out.some(q => q.id === p.id)) continue;
      const list = (v, ok, most) => Array.isArray(v) ? v.filter(ok).slice(0, most) : [], q = bare({ tee: p.tee, pin: p.pin, bends: list(p.bends, b => !!b && num(b.x, -N, 2 * N) && num(b.y, -N, 2 * N), 6), water: list(p.water, w => !!w && num(w.t, -2, 3) && num(w.off, -N, N) && num(w.r, 0.1, 12), 12), bunkers: num(p.bunkers, 0, 5) ? Math.round(p.bunkers) : 1, wide: num(p.wide, 0.5, 2) ? p.wide : 1, bridge: num(p.bridge, -2, 2) ? p.bridge : undefined, over: num(p.over, -1, 2) ? p.over : undefined });
      const key = [...KEYS].find(k => k === p.key && !out.some(z => z.key === k)) || [...KEYS].find(k => !out.some(z => z.key === k) && !L.some(z => z && z.key === k)) || [...KEYS].find(k => !out.some(z => z.key === k)); out.push(Object.assign({ id: p.id, key, poor: p.poor === true }, q));
    }
    return out;
  };
})();
