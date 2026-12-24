/* Building tools: laying out holes, painting and shaping the ground, planting, placing buildings and buying land.
 * The tray at the bottom of the screen shows the choices; GT.ghost shows on the course what would change. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF, OBJ } = GT, N = GT.N, $ = id => document.getElementById(id);
  const TABS = [['hole', 'Holes'], ['ground', 'Ground'], ['hills', 'Hills'], ['plants', 'Plants'], ['house', 'Buildings'], ['land', 'Land']];
  const GROUND = [SURF.FAIRWAY, SURF.GREEN, SURF.TEE, SURF.SAND, SURF.WATER, SURF.PATH, SURF.FLOWERS, SURF.ROUGH, SURF.DEEP, SURF.BARE];
  const WHAT = {
    2: 'Short grass. Easy to hit from.', 3: 'Where the flag goes. Wears out quickly.', 4: 'Where each hole starts.', 5: 'Sand. Best beside a green or where a long drive lands.', 6: 'Pretty, and hungry for golf balls.', 7: 'Golfers and buggies are quicker on it. Across water it makes a bridge.',
    9: 'Lifts the view for anyone nearby.', 0: 'Ordinary grass beside the fairway.', 1: 'Slow going, and balls hide in it.', 8: 'No grass, no water bill.', raise: 'Hold to lift the ground.', lower: 'Hold to dig down.', flat: 'Hold to level the ground to the height where you start.', smooth: 'Hold to take the edges off.',
  };
  const PLANTS = [OBJ.OAK, OBJ.BIRCH, OBJ.PINE, OBJ.CHERRY, OBJ.PALM, OBJ.CACTUS, OBJ.BUSH, OBJ.ROCK, OBJ.SCRUB, OBJ.REEDS, 0];
  const TALL = PLANTS.filter(v => v && GT.tallOf(v) > 0), kind = () => (T.tall && GT.tallOf(T.plant) > 0 ? GT.tallOf(T.plant) : T.plant);
  const HOUSES = ['snack', 'toilet', 'bench', 'putt', 'shed', 'sprink', 'park', 'range', 'crazy', 'play', 'academy', 'shop', 'trolley', 'buggy', 'fount', 'cabin', 'cafe', 'school', 'sims', 'lounge', 'tribune', 'statue'];
  const SIZES = [1, 2, 4, 7];
  const T = GT.tools = { on: false, tab: 'hole', ground: SURF.FAIRWAY, plant: OBJ.OAK, tall: false, thick: 0.5, house: 'snack', rot: 0, size: 2, job: null, par: 3, ang: -0.785, flip: false, hill: 'raise', steep: 1, turn: 0 };
  const DIG = ['raise', 'lower', 'flat', 'smooth'], SCALE = { 1: 0.7, 2: 1, 4: 1.4, 7: 1.9 }, digs = () => T.tab === 'hills' && DIG.includes(T.hill), form = () => T.tab === 'hills' ? GT.FORMS.find(f => f.key === T.hill) : null;
  let hole = null, stroke = null, at = null, msg = null, plot = -1, drawn = '', holdT = 0, idle = 0;

  const undoCount = () => GT.undoCount();
  const say = (text, bad) => { msg = text ? { text, bad: !!bad } : null; draw(); };
  const beep = k => GT.sound && GT.sound.ui && GT.sound.ui(k);
  const cash = r => { if (r.ok) beep('build'); else if (r.why) { beep('no'); say(r.why, true); } return r; };

  /* ---------- opening and closing ---------- */
  T.open = function (tab) { if (GT.panels) GT.panels.close(true); T.on = true; if (GT.comeHome) GT.comeHome(500); T.tab = tab || T.tab; if (T.house === 'villa') T.house = 'snack'; T.job = null; clear(); GT.emit('tray', true); draw(true); };
  T.close = function () { if (!T.on && !T.job) return; T.on = false; T.job = null; clear(); GT.emit('tray', false); draw(true); };
  function clear() { hole = null; stroke = null; at = null; msg = null; plot = -1; GT.ghost = T.on && T.tab === 'land' ? { plots: true } : null; }
  // A one-off job started from a panel, such as moving a flag: {text, click(p) -> true when finished}.
  T.start = function (job) { GT.panels.close(true); T.on = false; T.job = job; GT.ghost = null; GT.emit('tray', false); GT.emit('job', job); };
  T.stop = function () { const j = T.job; T.job = null; GT.ghost = null; GT.emit('job', null); if (j && j.after) j.after(); };
  T.cancel = function () {                       // Escape: step back once
    if (T.job) return T.stop(), true; if (!T.on) return false;
    if (stroke) { stroke = null; ghost(); return true; } if (hole) { if (hole.shape || hole.from) hole = null; else if (hole.pin) { hole.pin = null; hole.plan = null; hole.bends = []; } else hole = hole.tee ? { tee: null } : null; ghost(); draw(); return true; } if (plot >= 0) { plot = -1; draw(); return true; } T.close(); return true;
  };
  T.wants = () => T.on || T.job;                 // is a tool listening to the pointer?
  // Somebody has picked a spot for a ready-made hole: {shape, x, y, ang, flip}. Lay it there, to be looked at, moved or built.
  T.offer = function (s) { T.tab = 'hole'; T.par = s.shape.par; T.ang = s.ang; T.flip = s.flip; hole = { shape: s.shape, float: false, bends: [] }; carry(s); ghost(); draw(); inView(); };
  T.placing = () => !!(hole && T.on && T.tab === 'hole');
  T.planned = () => hole && hole.from;           // the saved plan that is being changed (plans.js)

  /* ---------- the preview on the course ---------- */
  function ghost() {
    if (T.job) return; if (!T.on) { GT.ghost = null; return; } const W = GT.W;
    if (T.tab === 'land') { GT.ghost = { plots: true, plot }; return; }
    if (T.tab === 'hole') {
      if (!hole) { GT.ghost = null; return; } const g = { marks: [] };
      if (hole.plan) { const p = hole.plan; g.tiles = p.tiles; g.line = p.line; const mid = p.line[Math.round((p.line.length - 1) / 2)]; g.marks.push({ ...p.tee, kind: 'tee', r: 0.7, ok: !p.wrong.length }, { ...p.pin, kind: 'pin', r: 0.7, ok: !p.wrong.length }); if (hole.pin && !hole.live && !hole.float) for (const b of handles()) g.marks.push({ x: b.x, y: b.y, kind: 'bend', r: 0.7, ok: true }); g.text = { ...mid, t: `Par ${p.par}, ${GT.far(p.len)}`, grab: !!hole.pin && !hole.live && !hole.float }; }
      else { if (hole.tee) g.marks.push({ ...hole.tee, kind: 'tee', r: 0.7, ok: true }); if (at) g.marks.push({ x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5, kind: 'cursor', r: 0.6, ok: !GT.whyNot(W, at.x | 0, at.y | 0) }); }
      GT.ghost = g; return;
    }
    if (T.tab === 'house') { if (!at) { GT.ghost = null; return; } const b = spot(at), ok = !GT.canBuild(W, T.house, b.x, b.y, T.rot); GT.ghost = { box: { type: T.house, x: b.x, y: b.y, rot: T.rot, ok }, marks: GT.BUILDS[T.house].reach ? [{ x: b.x + 0.5, y: b.y + 0.5, kind: 'cursor', r: GT.BUILDS[T.house].reach, ok: true }] : [] }; return; }
    const F = form(); if (F) { if (!at) { GT.ghost = null; return; } GT.ghost = { tiles: GT.formCells(F, at.x, at.y, SCALE[T.size], T.turn).map(i => ({ i, s: F.wet ? SURF.WATER : undefined, bad: !!GT.whyNot(W, i % N, i / N | 0) })), text: F.wet ? undefined : { x: at.x, y: at.y, t: `${T.hill === 'valley' ? 'Down' : 'Up'} ${GT.farN(GT.formHigh(F, SCALE[T.size], T.steep))} ${GT.unit()}` } }; return; }
    const shape = digs(), cells = stroke && stroke.cells ? [...stroke.cells] : at ? GT.brush(at.x, at.y, T.size) : [];
    if (shape) { GT.ghost = at ? { marks: [{ x: Math.round(at.x), y: Math.round(at.y), kind: 'cursor', r: Math.max(0.9, T.size / 2 + 0.6), ok: true }] } : null; return; }
    GT.ghost = { tiles: cells.map(i => ({ i, s: T.tab === 'ground' ? T.ground : undefined, bad: !!GT.whyNot(W, i % N, i / N | 0) })) };
  }
  // Where the hole can be bent by dragging: its bends, or its middle while it is straight.
  const handles = () => { const p = hole.plan; if (!p || p.len <= 11) return []; return hole.bends.length ? hole.bends : [p.line[Math.round((p.line.length - 1) / 2)]]; };
  const spot = p => { const [w, d] = GT.footprint({ type: T.house, rot: T.rot }); return { x: Math.round(p.x - w / 2), y: Math.round(p.y - d / 2) }; };
  // Move a ready-made shape so that its middle is under the pointer.
  // On a touch screen a new shape lands on the ground straight away, so look for the nearest spot and turn where it fits.
  function settle(c) {
    if (!hole.plan.wrong.length) return; const t0 = performance.now(), ang = T.ang, W = GT.W; let best = null;
    for (let ring = 0; ring <= 26 && !best && performance.now() - t0 < 160; ring += 3) for (let k = 0, n = ring ? 8 : 1; k < n; k++) {
      const x = c.x + Math.cos(k / n * 6.283) * ring, y = c.y + Math.sin(k / n * 6.283) * ring; if (!GT.inside(x, y) || !GT.owned(W, x, y)) continue;
      for (let j = 0; j < 16; j++) { const a = ang + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * Math.PI / 8, q = GT.shapeHole(hole.shape, x, y, a, T.flip); if (![q.tee, q.pin].every(u => GT.inside(u.x, u.y) && GT.owned(W, u.x, u.y))) continue; const p = GT.planHole(W, q); if (!p.wrong.length) { best = { x, y, a }; break; } } if (best) break; }
    if (best) { T.ang = best.a; carry(best); }
  }
  // The part of the screen that the tray leaves free. It lies along the bottom, or down the left on a phone held sideways.
  function free() {
    const V = GT.view, r = $('tray').getBoundingClientRect(), side = r.width && r.right < V.w * 0.6; return side ? { l: r.right, r: V.w, t: 60, b: V.h - 50 } : { l: 0, r: V.w - 50, t: Math.min(110, V.h * 0.15), b: r.height ? Math.max(r.top, V.h * 0.4) : V.h * 0.6 };
  }
  // Move the camera so the whole hole can be seen beside or above the tray.
  function inView() {
    GT.frame([hole.tee, hole.pin], free(), 0.7, 0.8);                          // with some land round it, to see where else it could go
  }
  function carry(p) { hole.mid = { x: p.x, y: p.y }; Object.assign(hole, GT.shapeHole(hole.shape, p.x, p.y, T.ang, T.flip)); replan(); }
  // Turn or mirror the hole being placed, about its own middle.
  function spin(by, flip) {
    if (!hole || !hole.pin) return; if (hole.float) { T.ang += by; if (flip) T.flip = !T.flip; carry(hole.mid); return; }
    const c = { x: (hole.tee.x + hole.pin.x) / 2, y: (hole.tee.y + hole.pin.y) / 2 }, a = Math.atan2(hole.pin.y - hole.tee.y, hole.pin.x - hole.tee.x), co = Math.cos(by), si = Math.sin(by), ca = Math.cos(2 * a), sa = Math.sin(2 * a);
    const f = q => { const x = q.x - c.x, y = q.y - c.y; return flip ? { x: c.x + x * ca + y * sa, y: c.y + x * sa - y * ca } : { x: c.x + x * co - y * si, y: c.y + x * si + y * co }; };
    hole.tee = f(hole.tee); hole.pin = f(hole.pin); hole.bends = hole.bends.map(f); if (flip) { hole.water = (hole.water || []).map(w => ({ t: w.t, off: -w.off, r: w.r })); if (hole.bridge !== undefined) hole.bridge = -hole.bridge; } replan();
  }
  const replan = live => { hole.live = live; hole.fresh = false; idle = 0; hole.plan = GT.planHole(GT.W, { tee: hole.tee, pin: live || hole.pin, bends: live ? [] : hole.bends, bunkers: hole.bunkers, wide: hole.wide, water: hole.water, bridge: hole.bridge, over: hole.over }); };

  /* ---------- the pointer ---------- */
  // p: {x, y} on the ground, touch: true for a finger. Each returns true when the tool used it, so the camera stays still.
  T.hover = function (p) { at = p; if (hole && hole.float && p && T.on) { carry(p); ghost(); draw(); return; } if (T.tab === 'hole' && T.on && hole && hole.tee && !hole.pin && p) replan(p); if (T.job) { if (p) GT.ghost = { marks: [{ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5, kind: 'cursor', r: 0.7, ok: true }] }; return; } ghost(); if ((T.tab === 'hole' && hole && hole.live) || (T.on && T.tab === 'house' && (GT.BUILDS[T.house].mark || GT.BUILDS[T.house].need))) draw(); };
  T.down = function (p) {
    if (!p) return false; at = p; if (T.job) return false; if (!T.on) return false; msg = null;
    if (T.tab === 'hole') {
      if (!hole || !hole.plan || !hole.pin || hole.float) return false; const near = (q, r) => q && GT.dist(q.x, q.y, p.x, p.y) < (r || 1.6) * Math.max(1, 0.9 / GT.view.z), bend = handles().findIndex(q => near(q, 2));
      // A finger moves the hole by its label or its middle, and anywhere else it moves the map. A mouse can take hold of any part.
      const B = GT.ghost && GT.ghost.text && GT.ghost.text.grab && GT.ghost.text.box, label = B && p.sx > B[0] - 8 && p.sx < B[0] + B[2] + 8 && p.sy > B[1] - 8 && p.sy < B[1] + B[3] + 8;
      const body = hole.plan.line.some(q => GT.dist(q.x, q.y, p.x, p.y) < (p.touch ? GT.clamp(0.75 / GT.view.z, 1.5, 3.5) : 1.5)) || (!p.touch && hole.plan.tiles.some(t => t.i === GT.at(p.x, p.y))), grab = label ? 'all' : near(hole.pin) ? 'pin' : near(hole.tee) ? 'tee' : bend >= 0 ? 'bend' : body ? 'all' : null; if (!grab) return false;
      stroke = { grab, bend, from: { x: p.x, y: p.y }, was: { tee: hole.tee, pin: hole.pin, bends: hole.bends } }; return true;
    }
    if (form() && p.touch) { stroke = { box: true }; ghost(); draw(); return true; }
    if (digs()) { stroke = { from: undoCount(), shape: true, cost: 0, lvl: null }; holdT = 0; dig(); return true; }
    if (T.tab === 'ground' || T.tab === 'plants') { stroke = { cells: new Set(GT.brush(p.x, p.y, T.size)), last: p }; ghost(); price(); return true; }
    if (T.tab === 'house' && p.touch) { stroke = { box: true }; ghost(); return true; }
    return false;
  };
  T.move = function (p) {
    if (!stroke) return false; if (!p) return true; at = p;
    if (stroke.grab) {
      const q = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }, w = stroke.was, dx = Math.round(p.x - stroke.from.x), dy = Math.round(p.y - stroke.from.y), by = b => ({ x: b.x + dx, y: b.y + dy });
      if (stroke.grab === 'all') { hole.tee = by(w.tee); hole.pin = by(w.pin); hole.bends = w.bends.map(by); }
      else if (stroke.grab === 'bend') { const L = Math.hypot(hole.pin.x - hole.tee.x, hole.pin.y - hole.tee.y), off = Math.abs((hole.pin.x - hole.tee.x) * (hole.tee.y - p.y) - (hole.tee.x - p.x) * (hole.pin.y - hole.tee.y)) / (L || 1); hole.bends = hole.bends.length > 1 ? hole.bends.map((b, i) => i === stroke.bend ? q : b) : off < 1.2 ? [] : [q]; }
      else hole[stroke.grab] = q; replan(); ghost(); draw(); return true;
    }
    if (stroke.cells) { const a = stroke.last, n = Math.max(1, Math.ceil(GT.dist(a.x, a.y, p.x, p.y))); for (let k = 1; k <= n; k++) for (const i of GT.brush(GT.lerp(a.x, p.x, k / n), GT.lerp(a.y, p.y, k / n), T.size)) stroke.cells.add(i); stroke.last = p; ghost(); price(); return true; }
    ghost(); return true;
  };
  T.up = function () {
    if (!stroke) return false; const s = stroke; stroke = null; if (s.grab && hole) hole.moved = true;
    if (s.cells) { const L = [...s.cells]; cash(T.tab === 'ground' ? GT.paint(L, T.ground) : GT.plant(L, kind(), L.length < 3 ? 1 : T.thick)); if (at && at.touch) at = null; }
    if (s.shape) GT.undoJoin(s.from); ghost(); draw(); return true;
  };
  // Something is being carried: the map moves along when it is held near the edge. Gives the part of the screen that is free, or null.
  T.carrying = () => stroke && (stroke.grab || stroke.box) ? free() : null;
  // A second finger came down: forget the stroke and let the camera have it.
  T.abort = function () { if (stroke && stroke.shape) GT.undoJoin(stroke.from); stroke = null; at = null; ghost(); draw(); };
  // A quick click or tap that was not a drag.
  T.click = function (p) {
    if (!p) return false;
    if (T.job) { if (T.job.click(p) !== false) T.stop(); return true; } if (!T.on) return false; at = p;
    if (T.tab === 'hole') {
      if (!hole) { const q = GT.planAt(p.sx, p.sy); if (q) T.act('openplan', q.id); return !!q; } if (hole.float) { carry(p); hole.float = false; beep('tap'); ghost(); draw(); return true; }
      if (!hole.tee) { const why = GT.whyNot(GT.W, p.x | 0, p.y | 0); if (why) return beep('no'), say(why, true), true; hole.tee = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }; beep('tap'); }
      else if (!hole.pin) { hole.pin = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }; replan(); beep('tap'); }
      ghost(); draw(); return true;
    }
    if (T.tab === 'house' || form()) { if (p.touch) { ghost(); draw(); } else place(); return true; }
    if (T.tab === 'land') { const k = GT.plotAt(p.x, p.y); plot = GT.inside(p.x, p.y) && !GT.W.own[k] ? GT.field(GT.W, k)[0] : -1; if (plot >= 0 && !GT.plotFree(GT.W, plot)) { say('Only land next to yours is for sale.', true); plot = -1; } else msg = null; ghost(); draw(); return true; }
    return false;
  };
  function place() {
    if (!at) return; if (form()) { const r = cash(GT.stamp(T.hill, at.x, at.y, SCALE[T.size], T.steep, T.turn)); if (r.ok) { msg = { text: `${form().name} made, for ${GT.money(r.cost)}.` }; if (at.touch) at = null; } ghost(); draw(); return; }
    const b = spot(at), r = cash(GT.build(T.house, b.x, b.y, T.rot)); if (r.ok) { msg = null; if (at.touch) at = null; if (GT.BUILDS[T.house].w * GT.BUILDS[T.house].d > 20) T.house = 'bench'; } ghost(); draw(); }
  function dig() {
    if (!at || !stroke) return; const by = T.hill === 'raise' ? 0.125 : T.hill === 'lower' ? -0.125 : 0, r = GT.shape(at.x, at.y, T.size, by, by ? null : T.hill); if (r.ok) { stroke.cost += r.cost; msg = { text: `${GT.money(stroke.cost)} of digging.` }; } else if (r.why) msg = { text: r.why, bad: true }; draw();
  }
  // Called in real time, so holding the button keeps digging.
  T.tick = function (dt) { if (stroke && stroke.shape) { holdT += dt; if (holdT > 0.13) { holdT = 0; dig(); } } weigh(dt); };
  // Once nobody is dragging anything, judge the hole being placed, or the saved plans one at a time. The bank may have changed its mind as well.
  function weigh(dt) {
    if (!T.on || T.tab !== 'hole' || stroke) return; idle += dt; const W = GT.W;
    if (hole && hole.pin && !hole.live && !hole.float && !hole.fresh) { if (idle < 0.2) return; hole.look = GT.lookAt(W, hole, hole.plan); GT.judgeLook(hole.look, hole.from ? hole.from.id : W.nextId); hole.fresh = true; draw(); }
    else if (idle > 1 || (!hole && T.par === -1 && idle > 0.1 && GT.judgePlans(W))) { idle = 0; draw(); }
  }
  function price() { const L = [...stroke.cells], r = T.tab === 'ground' ? GT.paint(L, T.ground, { dry: true }) : GT.plant(L, kind(), 1, { dry: true }), c = T.tab === 'plants' && L.length > 2 && T.plant ? Math.round(r.cost * T.thick) : r.cost; msg = r.why && !r.cost ? { text: r.why, bad: true } : { text: `${T.tab === 'plants' && L.length > 2 ? 'About ' : ''}${GT.money(c)}${GT.can(c) ? '' : ', which you cannot afford'}.`, bad: !GT.can(c) }; draw(); }
  T.rotate = () => { if (T.on && T.tab === 'hole' && hole && hole.pin) { spin(Math.PI / 8); ghost(); draw(); return true; } if (T.on && form()) { T.turn += Math.PI / 8; ghost(); draw(); return true; } if (T.on && T.tab === 'house') { T.rot = (T.rot + 1) % 4; ghost(); draw(); return true; } return false; };

  /* ---------- the tray ---------- */
  const card = (act, key, on, name, sub, cls, kind, pic) => `<button class="card ${cls || ''}" data-act="${act}" data-v="${key}" aria-pressed="${!!on}"><canvas data-kind="${kind}" data-key="${pic}" width="144" height="96"></canvas>${name}<small class="${cls === 'poor' ? 'warn' : ''}">${sub}</small></button>`;
  const sizes = () => `<span class="dots" role="group" aria-label="Brush size">${SIZES.map((s, i) => `<button data-act="size" data-v="${s}" aria-pressed="${T.size === s}" aria-label="Size ${i + 1}"><i style="width:${7 + i * 6}px;height:${7 + i * 6}px"></i></button>`).join('')}</span>`;
  const undo = () => `<button class="small" data-act="undo" ${undoCount() ? '' : 'disabled'} title="Undo">${GT.icon('undo')}Undo</button>`;
  function rows() {
    const W = GT.W, m = msg ? `<p class="${msg.bad ? 'warn' : ''}">${msg.text}</p>` : null;
    if (T.tab === 'hole') {
      if (!hole) {
        const full = W.holes.length >= GT.MAX_HOLES, plans = GT.plansOf(W), list = T.par === 0 && W.holes.length, saved = T.par === -1 && plans.length, off = full ? 'disabled' : '', par = list ? 0 : saved ? -1 : T.par > 0 ? T.par : 3;
        const pick = `<span class="seg" role="group" aria-label="Kind of hole">${[3, 4, 5].map(n => `<button data-act="par" data-v="${n}" aria-pressed="${par === n}">Par ${n}</button>`).join('')}${W.holes.length ? `<button data-act="par" data-v="0" aria-pressed="${!par}">Yours, ${W.holes.length}</button>` : ''}${plans.length ? `<button data-act="par" data-v="-1" aria-pressed="${par === -1}">Plans, ${plans.length}</button>` : ''}</span>`;
        const own = () => W.holes.map((h, i) => `<button class="card" data-act="seehole" data-v="${h.id}"><b style="font:800 30px/48px var(--head)">${i + 1}</b>Par ${h.par}<small class="${h.wrong ? 'warn' : ''}">${h.wrong ? 'Needs work' : !h.open ? 'Closed' : h.rate ? `${h.rate.fun.toFixed(1)} out of 10` : 'New'}</small></button>`).join('');
        const shapes = () => `${GT.SHAPES.filter(q => q.par === par && (GT.shapeOpen(q) || (GT.S.mode === 'career' && GT.skillPoints().all))).sort((a, b) => GT.shapeOpen(b) - GT.shapeOpen(a)).map(q => !GT.shapeOpen(q) ? `<button class="card locked" data-act="needskill" data-v="${q.key}"><canvas data-shape="${q.key}" width="144" height="96"></canvas>${q.name}<small>Needs a skill</small></button>` : `<button class="card" data-act="shape" data-v="${q.key}" title="${q.line}" ${off}><canvas data-shape="${q.key}" width="144" height="96"></canvas>${q.name}<small>${GT.far(GT.shapeLen(q), 10)}</small></button>`).join('')}<button class="card" data-act="newhole" ${off}><canvas data-shape="own" width="144" height="96"></canvas>Draw your own<small>any length</small></button>`;
        const kept = () => plans.map(p => { const q = GT.planLook(W, p), bad = q.why && !q.plots, dear = !GT.can(q.cost); return `<button class="card plan" data-act="openplan" data-v="${p.id}"><canvas data-shape="plan" data-plan="${p.id}" width="144" height="96"></canvas>Plan ${p.key}, par ${q.plan.par}<small>${GT.far(q.plan.len)}</small><small class="${dear ? 'warn' : ''}">${GT.money(q.cost)}</small><small class="${bad ? 'warn' : ''}">${bad ? 'Does not fit' : q.plots ? `Needs ${GT.plural(q.plots, 'plot')}` : q.rate ? `${q.rate.fun.toFixed(1)} out of 10` : '…'}</small></button>`; }).join(''), odd = saved && plans.find(p => { const q = GT.planLook(W, p); return q.why && !q.plots; });
        return `<div class="does pick">${pick}${m || `<p>${saved ? odd ? `<span class="warn">Plan ${odd.key} no longer fits.</span> ${GT.planLook(W, odd).why}` : 'Choose a plan to change it or build it. Nothing is paid until you do.' : full ? 'Eighteen holes is a full course.' : list ? 'Choose a hole to see how it plays.' : { 3: 'One good shot to the green, then two putts.', 4: 'A drive, an approach, then two putts.', 5: 'Three shots to the green, or two for the brave.' }[par]}</p>`}${list ? '<button class="small" data-act="joinup">Add paths</button>' : ''}${views()}${undo()}</div><div class="cards">${list ? own() : saved ? kept() : shapes()}</div>`;
      }
      if (hole.float) return `<div class="does" style="padding-top:12px"><p><b>${hole.shape.name}.</b> ${hole.plan && hole.plan.wrong.length ? `<span class="warn">${hole.plan.wrong[0]}</span>` : `${hole.shape.line} Click where you want it.`}</p><span class="acts"><button class="small" data-act="spin">${GT.icon('turn')}Turn</button><button class="small" data-act="flip">Flip</button><button data-act="nohole">Cancel</button></span></div>`;
      if (!hole.tee) return `<div class="does" style="padding-top:12px">${m || '<p><b>Choose where the tee goes.</b> Golfers will start here.</p>'}<span class="acts"><button data-act="nohole">Cancel</button></span></div>`;
      if (!hole.pin) return `<div class="does" style="padding-top:12px"><p><b>Now choose where the green goes.</b> ${hole.plan ? `${GT.far(hole.plan.len)}, par ${hole.plan.par}, ${GT.money(hole.plan.cost)}.${hole.plan.wrong.length ? ` <span class="warn">${hole.plan.wrong[0]}</span>` : ''}` : `About ${GT.far(15, 10)} makes a par 3, ${GT.farN(35, 10)} a par 4 and ${GT.farN(50, 10)} a par 5.`}</p><span class="acts"><button data-act="nohole">Cancel</button></span></div>`;
      const p = hole.plan, K = hole.look, bad = p.wrong[0], plots = hole.fresh && K.plots, cost = plots ? K.cost : p.cost, poor = !GT.can(cost), small = GT.phone() && innerHeight > innerWidth;                  // on a phone the finer choices are folded away, so the course can be seen
      const R = K && K.rate, note = R && hole.fresh && (R.wrong || (R.notes.find(n => n[0] === 'bad') || R.notes.find(n => n[0] === 'tip') || [])[1]), num = k => `<b class="num">${R ? R[k].toFixed(1) : '…'}</b>`;
      const says = plots ? `<span class="warn">${bad}</span> ${hole.from ? 'Buy' : 'Save it as a plan, and buy'} ${plots === 1 ? 'the field' : `the ${plots} fields`} first.${hole.from ? ' The plan will keep.' : ''}` : bad ? `<span class="warn">${bad}</span>` : poor ? `<span class="warn">You cannot afford ${GT.money(cost)} yet.</span> ${hole.from ? 'The plan will keep until you can.' : 'Save it as a plan, and build it when you can.'}` : !hole.moved ? 'Drag its yellow label to move it, a marker to reshape it, or the ground to move the map.' : note || '';
      const more = `<span class="wrap"><span>Bunkers</span><span class="seg">${[0, 1, 2, 3, 4, 5].map(n => `<button data-act="bunkers" data-v="${n}" aria-pressed="${hole.bunkers === n}">${n}</button>`).join('')}</span>${p.par > 3 ? `<span class="seg">${[['Narrow', 0.72], ['Normal', 1], ['Wide', 1.35]].map(q => `<button data-act="wide" data-v="${q[1]}" aria-pressed="${hole.wide === q[1]}">${q[0]}</button>`).join('')}</span>` : ''}${hole.from ? '<button class="small bad" data-act="dropplan">Throw it away</button>' : ''}</span>`;
      return `<div class="does" style="padding-top:12px"><p><b>${hole.from ? `Plan ${hole.from.key}, par` : 'Par'} ${p.par}, ${GT.far(p.len)}.</b> ${says}</p><p class="marks10 ${hole.fresh ? '' : 'dim'}">${bad && !plots ? 'No marks until it fits.' : `Marks out of 10: fun ${num('fun')}, views ${num('beauty')}, difficulty ${num('tough')}.`}</p></div><div class="does" ${small && !hole.more ? 'hidden' : ''}>${more}${small ? '</div><div class="does">' : ''}<span class="acts" style="margin-left:auto"><button class="small" data-act="spin">${GT.icon('turn')}Turn</button><button class="small" data-act="flip">Flip</button>${small ? `<button class="small" data-act="more" aria-expanded="${!!hole.more}">${hole.from ? 'More' : 'Bunkers'}</button>` : ''}<button class="${small ? 'small' : ''}" data-act="nohole">Cancel</button><button class="half ${poor || plots ? 'main' : ''}" data-act="saveplan" ${bad && !plots ? 'disabled' : ''}>${hole.from ? 'Save the plan' : 'Save as a plan'}</button><button class="half ${poor || plots ? '' : 'main'}" data-act="dohole" ${bad || poor ? 'disabled' : ''}>Build it, ${GT.money(cost)}</button></span></div>`;
    }
    if (T.tab === 'ground') {
      const k = T.ground, tc = v => GT.costOf(GT.SURFACES[v].cost * ([0, 1, 2, 3, 4].includes(v) ? GT.BIOMES[W.biome].turf : 1));
      return `<div class="cards">${GROUND.map(v => card('ground', v, k === v, GT.SURFACES[v].name, GT.money(tc(v)), '', 'surf', v)).join('')}</div><div class="does">${sizes()}${m || `<p>${WHAT[k]}</p>`}${k === SURF.PATH && W.holes.length ? '<button class="small" data-act="joinup">Join up the holes</button>' : ''}${undo()}</div>`;
    }
    if (T.tab === 'hills') {
      const F = form(), dry = F && at ? GT.stamp(T.hill, at.x, at.y, SCALE[T.size], T.steep, T.turn, { dry: true }) : null, no = dry && !dry.ok && dry.why;
      return `<div class="cards">${[['raise', 'Raise'], ['lower', 'Lower'], ['flat', 'Level'], ['smooth', 'Smooth']].map(q => `<button class="card" data-act="hill" data-v="${q[0]}" aria-pressed="${T.hill === q[0]}">${GT.icon(q[0], 'lg')}${q[1]}<small>by hand</small></button>`).join('')}${GT.FORMS.map(f => `<button class="card" data-act="hill" data-v="${f.key}" aria-pressed="${T.hill === f.key}"><canvas data-form="${f.key}" width="144" height="96"></canvas>${f.name}<small>${f.wet ? 'water' : 'landform'}</small></button>`).join('')}</div>
        <div class="does">${sizes()}${F && !F.wet ? `<span class="seg">${[['Gentle', 0.55], ['Normal', 1], ['Steep', 1.5]].map(q => `<button data-act="steep" data-v="${q[1]}" aria-pressed="${T.steep === q[1]}">${q[0]}</button>`).join('')}</span>` : ''}${m || (no ? `<p class="warn">${no}</p>` : `<p>${F ? F.line : WHAT[T.hill]}${dry && dry.cost ? ` <b>${GT.money(dry.cost)}</b>${GT.can(dry.cost) ? '' : ' <span class="warn">You cannot afford it.</span>'}` : ''}</p>`)}<span class="acts">${F ? `<button class="small" data-act="rot">${GT.icon('turn')}Turn</button>` : ''}${F && at && at.touch ? `<button class="main small" data-act="place" ${no ? 'disabled' : ''}>Make it here</button>` : ''}${undo()}</span></div>`;
    }
    if (T.tab === 'plants') return `<div class="does pick" style="padding-top:10px"><span class="seg" role="group" aria-label="How tall">${[[0, 'Ordinary trees'], [1, 'Tall trees']].map(q => `<button data-act="tall" data-v="${q[0]}" aria-pressed="${T.tall === !!q[0]}">${q[1]}</button>`).join('')}</span></div><div class="cards">${(T.tall ? [...TALL, 0] : PLANTS).map(v => v ? card('plant', v, T.plant === v, GT.OBJECTS[T.tall ? GT.tallOf(v) : v].name, GT.money(GT.costOf(GT.OBJECTS[T.tall ? GT.tallOf(v) : v].cost)), '', 'obj', T.tall ? GT.tallOf(v) : v) : `<button class="card" data-act="plant" data-v="0" aria-pressed="${T.plant === 0}">${GT.icon('clear', 'lg')}Clear<small>${GT.money(GT.costOf(15))}</small></button>`).join('')}</div><div class="does">${sizes()}<span class="seg">${[['Few', 0.2], ['Some', 0.5], ['Thick', 0.9]].map(q => `<button data-act="thick" data-v="${q[1]}" aria-pressed="${T.thick === q[1]}">${q[0]}</button>`).join('')}</span>${m || (T.tall && T.plant ? '<p>Too high for anybody to hit over, so every ball has to go round. One or two at a bend are plenty.</p>' : '<p>Trees guard a hole, hide ugly sheds and lift the view.</p>')}${views()}${undo()}</div>`;
    if (T.tab === 'house' && T.house === 'villa') { // somebody famous is waiting for a spot (famous.js)
      const q = GT.famousList(W).ask, b = at && spot(at), why = b && GT.canBuild(W, 'villa', b.x, b.y, T.rot); if (!q) return `<div class="does" style="padding-top:12px">${m || '<p>They have moved in.</p>'}<span class="acts"><button class="main small" data-act="shut">Done</button></span></div>`;
      return `<div class="does" style="padding-top:12px">${m || (why ? `<p class="warn">${why}</p>` : b ? `<p>${GT.villaHere(W, { ...b, rot: T.rot })}</p>` : `<p><b>Where will ${GT.safe(q.name)} live?</b> Tap a spot beside a fairway.</p>`)}<span class="acts"><button class="small" data-act="rot">${GT.icon('turn')}Turn</button>${b && at.touch ? `<button class="main small" data-act="place" ${why ? 'disabled' : ''}>${q.sum ? `Sell it, ${GT.money(q.sum)}` : 'Build here'}</button>` : ''}</span></div>`;
    }
    if (T.tab === 'house') { const Bt = GT.BUILDS[T.house], c = GT.buildCost(T.house), lock = !GT.free() && W.stars < Bt.star[0], skill = Bt.skill && !GT.skillOpen(Bt.skill), b = at && spot(at), why = b && GT.canBuild(W, T.house, b.x, b.y, T.rot), marks = !!Bt.mark, got = marks && W.builds.some(q => q.type === T.house);
      return `<div class="does pick" style="padding-top:10px"><span class="seg" role="group" aria-label="What to build">${[['house', 'Buildings'], ...(GT.isOpen('marks') ? [['marks', 'Landmarks']] : [])].map(q => `<button data-act="group" data-v="${q[0]}" aria-pressed="${marks === (q[0] === 'marks')}">${q[1]}</button>`).join('')}</span><span class="acts"><button class="small" data-act="rot">${GT.icon('turn')}Turn</button></span></div>
        <div class="cards">${(marks ? GT.MARKS : HOUSES).map(t => { const B = GT.BUILDS[t], no = !GT.free() && W.stars < B.star[0], cost = GT.buildCost(t); if (B.skill && !GT.skillOpen(B.skill)) return GT.S.mode === 'career' && GT.skillPoints().all ? card('house', t, T.house === t, B.name, 'Needs a skill', 'locked', 'build', t) : ''; if (marks && W.builds.some(q => q.type === t)) return card('house', t, T.house === t, B.name, 'You have it', '', 'build', t); return card('house', t, T.house === t, B.names ? B.name : B.name, no ? GT.plural(B.star[0], 'star') : GT.money(cost), no ? 'locked' : GT.can(cost) ? '' : 'poor', 'build', t); }).join('')}</div><div class="does">${m || (skill ? `<p class="warn">Needs a skill: ${GT.skillWords(Bt.skill)}. <span class="dim">${Bt.line}</span></p>` : lock ? `<p class="warn">Your club needs ${GT.plural(Bt.star[0], 'star')} first. <span class="dim">${Bt.line}</span></p>` : got ? `<p>${Bt.line} <span class="dim">You already have it. One is plenty.</span></p>` : why ? `<p class="warn">${why}</p>` : marks && b ? `<p>${GT.markHere(W, { type: T.house, ...b, rot: T.rot })}</p>` : Bt.need && b && GT.openHoles(W).length ? `<p>${GT.handyText(W, { type: T.house, ...b, rot: T.rot })}</p>` : `<p>${Bt.line} <span class="dim">${GT.farN(Bt.w)} by ${GT.far(Bt.d)}, ${GT.money(GT.stat({ type: T.house, lvl: 0 }, 'keep'))} a day to run.</span></p>`)}<span class="acts">${skill ? '<button class="small" data-act="skills">Skills</button>' : at && at.touch ? `<button class="main small" data-act="place" ${lock || why || !GT.can(c) ? 'disabled' : ''}>Build here</button>` : undo()}</span></div>`; }
    const c = plot >= 0 ? GT.plotPrice(W, plot) : 0, have = GT.landHave(W), part = plot >= 0 ? GT.field(W, plot) : [], pretty = plot >= 0 ? GT.viewOver(W, part) : 0, ours = plot >= 0 ? GT.viewOver(W, [...W.own].map((v, p) => v ? p : -1).filter(p => p >= 0)) : 0;
    return `<div class="does" style="padding-top:12px">${m || (plot >= 0 ? `<p><b>${GT.acres(part.length)} acres for ${GT.money(c)}.</b> ${part.length < 4 ? 'A small strip, good for a green or a tee.' : part.length < 8 ? 'Room for a hole.' : 'A big field, with room for two holes or more.'} The views score ${pretty.toFixed(1)} out of 10, ${pretty > ours + 0.4 ? 'prettier than' : pretty < ours - 0.4 ? 'plainer than' : 'much like'} the land you have.${GT.can(c) ? '' : ' <span class="warn">You cannot afford it yet.</span>'}</p>` : `<p><b>You own ${GT.acres(have)} of ${GT.acres(W.own.length)} acres.</b> ${have < W.own.length ? 'Tap a sign to see a field. The first ones are cheap, and the farmer asks more as you grow.' : 'The whole valley is yours.'}</p>`)}<span class="acts">${views()}${plot >= 0 ? `<button class="main" data-act="buy" ${GT.can(c) ? '' : 'disabled'}>Buy it</button>` : ''}${GT.siteOffers && (GT.free() || GT.S.sites.some(s => s.stars >= 3)) ? '<button data-act="sites">Other courses</button>' : ''}</span></div>`;
  }
  // Colours the land by how pretty it is, wherever that helps to choose a place.
  const views = () => `<button class="small" data-act="views" aria-pressed="${GT.heat === 'view'}">${GT.icon('layers')}Views</button>`;
  function draw(force) {
    const el = $('tray'); if (!el) return; el.hidden = !T.on; document.body.classList.toggle('tray-open', T.on); el.classList.toggle('placing', T.tab === 'hole' && !!hole); if (!T.on) { drawn = ''; return; }
    const html = `<div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-act="tab" data-v="${k}" aria-selected="${T.tab === k}">${n}</button>`).join('')}<button class="x" data-act="shut" aria-label="Close">${GT.icon('close')}</button></div>${rows()}`;
    if (html === drawn && !force) return; const old = el.querySelector('.cards'), x = old ? old.scrollLeft : 0, same = el.dataset.tab === T.tab, act = document.activeElement && el.contains(document.activeElement) ? [document.activeElement.dataset.act, document.activeElement.dataset.v] : null;
    el.innerHTML = html; el.dataset.tab = T.tab; drawn = html; const now = el.querySelector('.cards'); if (now && same) now.scrollLeft = x;
    if (GT.drawThing) for (const c of el.querySelectorAll('canvas[data-kind]')) thumb(c); for (const c of el.querySelectorAll('canvas[data-shape]')) sketch(c); for (const c of el.querySelectorAll('canvas[data-form]')) model(c);
    document.body.style.setProperty('--tray', el.offsetHeight + 'px');
    if (act && act[0]) { const f = [...el.querySelectorAll('button')].find(b => b.dataset.act === act[0] && b.dataset.v === act[1]); if (f) f.focus({ preventScroll: true }); }
  }
  // A hole as it would look in a yardage book.
  const flag = (g, x, y) => { g.strokeStyle = '#1c2b33'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 24); g.stroke(); g.fillStyle = '#ff5a4f'; g.beginPath(); g.moveTo(x + 1, y - 25); g.lineTo(x + 17, y - 19); g.lineTo(x + 1, y - 12); g.fill(); };
  // A saved plan, turned so that it is played from left to right like the others.
  const level = p => { const a = -0.16 - Math.atan2(p.pin.y - p.tee.y, p.pin.x - p.tee.x), c = Math.cos(a), s = Math.sin(a), f = q => ({ x: q.x * c - q.y * s, y: q.x * s + q.y * c }); return { key: 'plan', par: GT.planLook(GT.W, p).plan.par, bunkers: p.bunkers, wide: p.wide, at: { tee: f(p.tee), pin: f(p.pin), bends: p.bends.map(f), water: p.water } }; };
  function sketch(c) {
    const g = c.getContext('2d'), S = c.dataset.plan ? level(GT.plansOf(GT.W).find(p => p.id === +c.dataset.plan)) : GT.SHAPES.find(q => q.key === c.dataset.shape), w = c.width, h = c.height; g.lineCap = g.lineJoin = 'round'; g.fillStyle = '#63b455'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 14); g.fill(); g.save(); g.clip();
    if (!S) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.setLineDash([2, 11]); g.beginPath(); g.moveTo(26, h - 24); g.quadraticCurveTo(w * 0.42, 14, w - 34, 34); g.stroke(); g.setLineDash([]); flag(g, w - 34, 34); g.fillStyle = '#fff'; g.fillRect(16, h - 32, 18, 12); g.restore(); return; }
    const tilt = -0.16, q = S.at || GT.shapeHole(S, 0, 0, tilt), L = GT.holeLine(q), xs = L.map(p => p.x), ys = L.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((w - 46) / Math.max(x1 - x0, 20), (h - 44) / Math.max(y1 - y0, 1), 6), X = p => w / 2 + (p.x - (x0 + x1) / 2) * k, Y = p => h / 2 + 6 + (p.y - (y0 + y1) / 2) * k;
    const dx = q.pin.x - q.tee.x, dy = q.pin.y - q.tee.y, D = Math.hypot(dx, dy), wet = () => { g.fillStyle = '#4db1df'; for (const p of q.water) { g.beginPath(); g.arc(X({ x: q.tee.x + dx * p.t - dy / D * p.off }), Y({ y: q.tee.y + dy * p.t + dx / D * p.off }), p.r * k, 0, 7); g.fill(); } }, pts = L.filter((p, i) => S.par === 3 ? i > L.length - 6 : i > 7);
    if (S.key !== 'island') { g.strokeStyle = '#95dc78'; g.lineWidth = Math.max(9, 4.2 * k * (S.wide || 1)); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))); g.stroke(); } wet();
    const R = Math.max(8, 2.5 * k); g.fillStyle = '#f7e6ae'; for (let i = 0; i < S.bunkers; i++) { if (i > 2 && S.par > 3) { const p = L[Math.round(L.length * (i === 3 ? 0.45 : 0.72))]; g.beginPath(); g.ellipse(X(p), Y(p) + (i === 3 ? -7 : 7), 7, 4, 0, 0, 7); g.fill(); continue; } const a = [1.35, -1.55, 0, 2.6, -2.75][i], r = R + 4; g.beginPath(); g.ellipse(X(q.pin) + Math.cos(a) * r, Y(q.pin) + Math.sin(a) * r, 7, 5, 0, 0, 7); g.fill(); }
    g.fillStyle = '#c4f3a4'; g.beginPath(); g.arc(X(q.pin), Y(q.pin), R, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(X(q.tee) - 7, Y(q.tee) - 5, 14, 10); flag(g, X(q.pin), Y(q.pin)); g.restore();
  }
  // A landform as a little block of earth, drawn from its own numbers.
  function model(c) {
    const g = c.getContext('2d'), F = GT.FORMS.find(f => f.key === c.dataset.form), n = 26, tall = F.wet ? 0 : Math.min(34, 16 + F.high * 11), H = (i, j) => { const u = (i / n * 2 - 1) * 1.12, v = (j / n * 2 - 1) * 1.12; return F.wet ? 0 : F.at(u, v) * tall; }, P = (i, j) => [72 + (i - j) * 2.45, 24 + (i + j) * 1.2 + (F.wet ? 0 : F.at(0, 0) < 0 ? -2 : 8) - H(i, j)];
    g.lineJoin = 'round'; for (let s = 0; s < n * 2 - 1; s++) for (let i = Math.max(0, s - n + 1); i <= Math.min(n - 1, s); i++) { const j = s - i, u = ((i + 0.5) / n * 2 - 1) * 1.12, v = ((j + 0.5) / n * 2 - 1) * 1.12, lit = (H(i + 1, j) - H(i, j)) * 3.4 + (H(i, j) - H(i, j + 1)) * 3.4, wet = F.wet && F.wet(u, v); g.fillStyle = g.strokeStyle = wet ? '#4db1df' : `hsl(${108 - lit * 0.4} 44% ${GT.clamp(54 + lit, 30, 76)}%)`; g.beginPath(); g.moveTo(...P(i, j)); g.lineTo(...P(i + 1, j)); g.lineTo(...P(i + 1, j + 1)); g.lineTo(...P(i, j + 1)); g.closePath(); g.fill(); g.stroke(); }
    const edge = (a, col) => { g.fillStyle = col; g.beginPath(); a.forEach((q, k) => { const [x, y] = P(q[0], q[1]); k ? g.lineTo(x, y) : g.moveTo(x, y); }); for (const q of a.slice().reverse()) { const [x, y] = P(q[0], q[1]); g.lineTo(x, y + H(q[0], q[1]) + 7); } g.fill(); }, all = [...Array(n + 1).keys()]; edge(all.map(i => [i, n]), '#a5764a'); edge(all.map(j => [n, j]), '#8a5f3a');
  }
  GT.shapeLen = S => S.long || (S.long = GT.lineLength(GT.holeLine(GT.shapeHole(S, 0, 0, 0))));
  // Little pictures are drawn once and kept.
  const pics = new Map();
  function thumb(c) { const k = `${c.dataset.kind}:${c.dataset.key}:${GT.W.biome}:${c.width}`; let p = pics.get(k); if (!p) { p = document.createElement('canvas'); p.width = c.width; p.height = c.height; try { GT.drawThing(p.getContext('2d'), c.dataset.kind, c.dataset.kind === 'obj' || c.dataset.kind === 'surf' ? +c.dataset.key : c.dataset.key, c.width, c.height); } catch (e) { console.error(e); } pics.set(k, p); } c.getContext('2d').drawImage(p, 0, 0); }
  GT.thumb = thumb;

  T.act = function (a, v) {
    beep('tap'); const n = +v; msg = null;
    if (a === 'par') { T.par = n; draw(); return; } if (a === 'spin' || a === 'flip') { spin(a === 'spin' ? Math.PI / 8 : 0, a === 'flip'); ghost(); draw(); return; }
    if (a === 'shape') {
      hole = { shape: GT.SHAPES.find(q => q.key === v), float: true, bends: [] }; const F = free(), c = GT.fromScreen((F.l + F.r) / 2, (F.t + F.b) / 2) || { x: GT.view.x, y: GT.view.y }, z = 0.62; if (!matchMedia('(pointer: coarse)').matches && GT.view.z > z) GT.look(c.x, c.y, z, 400);
      carry(c); if (matchMedia('(pointer: coarse)').matches) { hole.float = false; if (GT.view.h > GT.view.w) { const u = GT.fromScreen(GT.view.w / 2, GT.view.h * 0.3), d = GT.fromScreen(GT.view.w / 2, GT.view.h * 0.6); if (u && d) { T.ang = Math.atan2(u.y - d.y, u.x - d.x); carry(c); } } settle(c); draw(); inView(); } ghost(); draw(); return;
    }
    if (a === 'needskill') { const q = GT.SHAPES.find(z => z.key === v); msg = { text: `<b>${q.name}.</b> ${q.line} Needs a skill: ${GT.skillWords(q.need)}.`, bad: true }; draw(); return; } if (a === 'skills') { T.close(); GT.panels.open('club', { tab: 'skills' }); return; }
    if (a === 'joinup') GT.askPaths(() => { msg = { text: 'The holes are joined up.' }; draw(); });
    else if (a === 'views') GT.setHeat(GT.heat === 'view' ? null : 'view'); else if (a === 'shut') T.close(); else if (a === 'tab') { T.tab = v; clear(); draw(); GT.emit('tab', v); }
    else if (a === 'newhole') { hole = { tee: null, pin: null, bends: [], bunkers: 1, wide: 1 }; draw(); } else if (a === 'more') { hole.more = !hole.more; draw(); } else if (a === 'nohole') { hole = null; ghost(); draw(); }
    else if (a === 'seehole') { const h = GT.W.holes.find(q => q.id === n); T.close(); GT.panels.open('hole', { id: n }); GT.look && GT.look(h.line[h.line.length >> 1].x, h.line[h.line.length >> 1].y, undefined, 500); }
    else if (a === 'bunkers') { hole.bunkers = n; replan(); ghost(); draw(); } else if (a === 'wide') { hole.wide = n; replan(); ghost(); draw(); }
    else if (a === 'openplan') { const p = GT.plansOf(GT.W).find(q => q.id === n); if (!p) return; hole = Object.assign({}, p, { from: p }); replan(); ghost(); draw(); inView(); }
    else if (a === 'saveplan') { const r = cash(GT.savePlan(GT.W, hole, hole.from)); if (r.ok) { hole = null; T.par = -1; msg = { text: `Plan ${r.plan.key} is saved. ${r.plan.poor ? 'You’ll hear when you can afford it.' : 'Nothing is paid until you build it.'}` }; } ghost(); draw(); }
    else if (a === 'dropplan') { const p = hole.from; GT.ask(`Throw plan ${p.key} away?`, 'Nothing has been dug, so nothing is lost but the idea.', 'Throw it away', () => { GT.dropPlan(GT.W, p); hole = null; ghost(); draw(); }); }
    else if (a === 'dohole') { const r = cash(hole.from ? GT.buildPlan(hole.from, hole) : GT.addHole(hole.plan)); if (r.ok) { hole = null; msg = { text: `<b>${GT.safe(r.hole.name)}</b> is open. Rename it, or see how it plays, from its number.` }; } ghost(); draw(); }
    else if (a === 'hill') { T.hill = v; at = null; ghost(); draw(); } else if (a === 'steep') { T.steep = n; ghost(); draw(); } else if (a === 'ground') { T.ground = n; at = null; ghost(); draw(); } else if (a === 'size') { T.size = n; ghost(); draw(); } else if (a === 'tall') { T.tall = !!n; if (T.tall && T.plant && !TALL.includes(T.plant)) T.plant = OBJ.PINE; msg = null; ghost(); draw(); } else if (a === 'plant') { T.plant = n; if (T.tall && n && !TALL.includes(n)) T.tall = false; ghost(); draw(); } else if (a === 'thick') { T.thick = n; draw(); }
    else if (a === 'group') { if ((v === 'marks') !== !!GT.BUILDS[T.house].mark) T.house = v === 'marks' ? GT.MARKS.find(t => !GT.W.builds.some(b => b.type === t)) || GT.MARKS[0] : HOUSES[0]; at = null; msg = null; ghost(); draw(); }
    else if (a === 'house') { T.house = v; ghost(); draw(); } else if (a === 'rot') T.rotate(); else if (a === 'place') place();
    else if (a === 'undo') { const l = GT.undo(); if (l) msg = { text: `Undone: ${l.toLowerCase()}.` }; ghost(); draw(); }
    else if (a === 'buy') { const r = cash(GT.buyPlot(plot)); if (r.ok) { beep('cash'); plot = -1; msg = { text: 'Sold. The farmer has already left the country.' }; } ghost(); draw(); } else if (a === 'sites') { T.close(); GT.panels.open('sites'); }
  };
  for (const e of ['undo', 'holes', 'rated', 'star', 'plans']) GT.on(e, () => { if (T.on && !stroke) draw(); });
  GT.on('enter', () => { if (T.on) T.close(); T.job = null; });
  T.draw = draw;
})();
