/* Building tools: laying out holes, painting and shaping the ground, planting, placing buildings and buying land.
 * The tray at the bottom of the screen shows the choices; GT.ghost shows on the course what would change. */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF, OBJ } = GT, N = GT.N, $ = id => document.getElementById(id);
  const TABS = [['hole', 'Holes'], ['ground', 'Ground'], ['plants', 'Plants'], ['house', 'Buildings'], ['land', 'Land']];
  const GROUND = [SURF.FAIRWAY, SURF.GREEN, SURF.TEE, SURF.SAND, SURF.WATER, SURF.PATH, SURF.FLOWERS, SURF.ROUGH, SURF.DEEP, SURF.BARE];
  const WHAT = {
    2: 'Short grass. Easy to hit from.', 3: 'Where the flag goes. Wears out quickly.', 4: 'Where each hole starts.', 5: 'Sand. Best beside a green or where a long drive lands.', 6: 'Pretty, and hungry for golf balls.', 7: 'Golfers and buggies are quicker on it. Across water it makes a bridge.',
    9: 'Lifts the view for anyone nearby.', 0: 'Ordinary grass beside the fairway.', 1: 'Slow going, and balls hide in it.', 8: 'No grass, no water bill.', raise: 'Hold to lift the ground.', lower: 'Hold to dig down.', flat: 'Level the ground to the height where you start.',
  };
  const PLANTS = [OBJ.OAK, OBJ.BIRCH, OBJ.PINE, OBJ.CHERRY, OBJ.PALM, OBJ.CACTUS, OBJ.BUSH, OBJ.ROCK, OBJ.SCRUB, OBJ.REEDS, 0];
  const HOUSES = ['snack', 'toilet', 'bench', 'putt', 'shed', 'sprink', 'park', 'range', 'crazy', 'shop', 'buggy', 'fount', 'cafe', 'school', 'statue'];
  const SIZES = [1, 2, 4, 7];
  const T = GT.tools = { on: false, tab: 'hole', ground: SURF.FAIRWAY, plant: OBJ.OAK, thick: 0.5, house: 'snack', rot: 0, size: 2, job: null };
  let hole = null, stroke = null, at = null, msg = null, plot = -1, drawn = '', holdT = 0;

  const undoCount = () => GT.undoCount();
  const say = (text, bad) => { msg = text ? { text, bad: !!bad } : null; draw(); };
  const beep = k => GT.sound && GT.sound.ui && GT.sound.ui(k);
  const cash = r => { if (r.ok) beep('build'); else if (r.why) { beep('no'); say(r.why, true); } return r; };

  /* ---------- opening and closing ---------- */
  T.open = function (tab) { if (GT.panels) GT.panels.close(true); T.on = true; T.tab = tab || T.tab; T.job = null; clear(); GT.emit('tray', true); draw(true); };
  T.close = function () { if (!T.on && !T.job) return; T.on = false; T.job = null; clear(); GT.emit('tray', false); draw(true); };
  function clear() { hole = null; stroke = null; at = null; msg = null; plot = -1; GT.ghost = T.on && T.tab === 'land' ? { plots: true } : null; }
  // A one-off job started from a panel, such as moving a flag: {text, click(p) -> true when finished}.
  T.start = function (job) { GT.panels.close(true); T.on = false; T.job = job; GT.ghost = null; GT.emit('tray', false); GT.emit('job', job); };
  T.stop = function () { const j = T.job; T.job = null; GT.ghost = null; GT.emit('job', null); if (j && j.after) j.after(); };
  T.cancel = function () {                       // Escape: step back once
    if (T.job) return T.stop(), true; if (!T.on) return false;
    if (stroke) { stroke = null; ghost(); return true; } if (hole) { if (hole.pin) { hole.pin = null; hole.plan = null; hole.bends = []; } else hole = hole.tee ? { tee: null } : null; ghost(); draw(); return true; } if (plot >= 0) { plot = -1; draw(); return true; } T.close(); return true;
  };
  T.wants = () => T.on || T.job;                 // is a tool listening to the pointer?
  T.placing = () => !!(hole && T.on && T.tab === 'hole');

  /* ---------- the preview on the course ---------- */
  function ghost() {
    if (T.job) return; if (!T.on) { GT.ghost = null; return; } const W = GT.W;
    if (T.tab === 'land') { GT.ghost = { plots: true, plot }; return; }
    if (T.tab === 'hole') {
      if (!hole) { GT.ghost = null; return; } const g = { marks: [] };
      if (hole.plan) { const p = hole.plan; g.tiles = p.tiles; g.line = p.line; const mid = p.line[Math.round((p.line.length - 1) / 2)]; g.marks.push({ ...p.tee, kind: 'tee', r: 0.7, ok: !p.wrong.length }, { ...p.pin, kind: 'pin', r: 0.7, ok: !p.wrong.length }); if (hole.pin && !hole.live && p.len > 11) g.marks.push({ ...(hole.bends[0] || mid), kind: 'bend', r: 0.7, ok: true }); g.text = { ...mid, t: `Par ${p.par}, ${Math.round(p.len * GT.YD)} yards` }; }
      else { if (hole.tee) g.marks.push({ ...hole.tee, kind: 'tee', r: 0.7, ok: true }); if (at) g.marks.push({ x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5, kind: 'cursor', r: 0.6, ok: !GT.whyNot(W, at.x | 0, at.y | 0) }); }
      GT.ghost = g; return;
    }
    if (T.tab === 'house') { if (!at) { GT.ghost = null; return; } const b = spot(at), ok = !GT.canBuild(W, T.house, b.x, b.y, T.rot); GT.ghost = { box: { type: T.house, x: b.x, y: b.y, rot: T.rot, ok }, marks: GT.BUILDS[T.house].reach ? [{ x: b.x + 0.5, y: b.y + 0.5, kind: 'cursor', r: GT.BUILDS[T.house].reach, ok: true }] : [] }; return; }
    const shape = typeof T.ground === 'string' && T.tab === 'ground', cells = stroke && stroke.cells ? [...stroke.cells] : at ? GT.brush(at.x, at.y, T.size) : [];
    if (shape) { GT.ghost = at ? { marks: [{ x: Math.round(at.x), y: Math.round(at.y), kind: 'cursor', r: Math.max(0.9, T.size / 2 + 0.6), ok: true }] } : null; return; }
    GT.ghost = { tiles: cells.map(i => ({ i, s: T.tab === 'ground' ? T.ground : undefined, bad: !!GT.whyNot(W, i % N, i / N | 0) })) };
  }
  const spot = p => { const [w, d] = GT.footprint({ type: T.house, rot: T.rot }); return { x: Math.round(p.x - w / 2), y: Math.round(p.y - d / 2) }; };
  const replan = live => { hole.live = live; hole.plan = GT.planHole(GT.W, { tee: hole.tee, pin: live || hole.pin, bends: live ? [] : hole.bends, bunkers: hole.bunkers, wide: hole.wide }); };

  /* ---------- the pointer ---------- */
  // p: {x, y} on the ground, touch: true for a finger. Each returns true when the tool used it, so the camera stays still.
  T.hover = function (p) { at = p; if (T.tab === 'hole' && T.on && hole && hole.tee && !hole.pin && p) replan(p); if (T.job) { if (p) GT.ghost = { marks: [{ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5, kind: 'cursor', r: 0.7, ok: true }] }; return; } ghost(); if (T.tab === 'hole' && hole && hole.live) draw(); };
  T.down = function (p) {
    if (!p) return false; at = p; if (T.job) return false; if (!T.on) return false; msg = null;
    if (T.tab === 'hole') { if (hole && hole.plan && hole.pin) { const near = (q, r) => q && GT.dist(q.x, q.y, p.x, p.y) < (r || 1.6) * Math.max(1, 0.9 / GT.view.z), mid = hole.bends[0] || hole.plan.line[Math.round((hole.plan.line.length - 1) / 2)]; const grab = near(hole.pin) ? 'pin' : near(hole.tee) ? 'tee' : hole.plan.len > 11 && near(mid, 2) ? 'bend' : null; if (grab) { stroke = { grab }; return true; } } return false; }
    if (T.tab === 'ground' && typeof T.ground === 'string') { stroke = { from: undoCount(), shape: true, cost: 0, lvl: null }; holdT = 0; dig(); return true; }
    if (T.tab === 'ground' || T.tab === 'plants') { stroke = { cells: new Set(GT.brush(p.x, p.y, T.size)), last: p }; ghost(); price(); return true; }
    if (T.tab === 'house' && p.touch) { stroke = { box: true }; ghost(); return true; }
    return false;
  };
  T.move = function (p) {
    if (!stroke) return false; if (!p) return true; at = p;
    if (stroke.grab) { const q = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }; if (stroke.grab === 'bend') { const L = Math.hypot(hole.pin.x - hole.tee.x, hole.pin.y - hole.tee.y), off = Math.abs((hole.pin.x - hole.tee.x) * (hole.tee.y - p.y) - (hole.tee.x - p.x) * (hole.pin.y - hole.tee.y)) / (L || 1); hole.bends = off < 1.2 ? [] : [q]; } else hole[stroke.grab] = q; replan(); ghost(); draw(); return true; }
    if (stroke.cells) { const a = stroke.last, n = Math.max(1, Math.ceil(GT.dist(a.x, a.y, p.x, p.y))); for (let k = 1; k <= n; k++) for (const i of GT.brush(GT.lerp(a.x, p.x, k / n), GT.lerp(a.y, p.y, k / n), T.size)) stroke.cells.add(i); stroke.last = p; ghost(); price(); return true; }
    ghost(); return true;
  };
  T.up = function () {
    if (!stroke) return false; const s = stroke; stroke = null;
    if (s.cells) { const L = [...s.cells]; cash(T.tab === 'ground' ? GT.paint(L, T.ground) : GT.plant(L, T.plant, L.length < 3 ? 1 : T.thick)); if (at && at.touch) at = null; }
    if (s.shape) GT.undoJoin(s.from); ghost(); draw(); return true;
  };
  // A second finger came down: forget the stroke and let the camera have it.
  T.abort = function () { if (stroke && stroke.shape) GT.undoJoin(stroke.from); stroke = null; at = null; ghost(); draw(); };
  // A quick click or tap that was not a drag.
  T.click = function (p) {
    if (!p) return false;
    if (T.job) { if (T.job.click(p) !== false) T.stop(); return true; } if (!T.on) return false; at = p;
    if (T.tab === 'hole') {
      if (!hole) return false; if (!hole.tee) { const why = GT.whyNot(GT.W, p.x | 0, p.y | 0); if (why) return beep('no'), say(why, true), true; hole.tee = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }; beep('tap'); }
      else if (!hole.pin) { hole.pin = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }; replan(); beep('tap'); }
      ghost(); draw(); return true;
    }
    if (T.tab === 'house') { if (p.touch) { ghost(); draw(); } else place(); return true; }
    if (T.tab === 'land') { const k = GT.plotAt(p.x, p.y); plot = GT.inside(p.x, p.y) && !GT.W.own[k] ? k : -1; if (plot >= 0 && !GT.plotFree(GT.W, plot)) { say('Only land next to yours is for sale.', true); plot = -1; } else msg = null; ghost(); draw(); return true; }
    return false;
  };
  function place() { if (!at) return; const b = spot(at), r = cash(GT.build(T.house, b.x, b.y, T.rot)); if (r.ok) { msg = null; if (at.touch) at = null; if (GT.BUILDS[T.house].w * GT.BUILDS[T.house].d > 20) T.house = 'bench'; } ghost(); draw(); }
  function dig() {
    if (!at || !stroke) return; const by = T.ground === 'raise' ? 0.125 : T.ground === 'lower' ? -0.125 : 0, r = GT.shape(at.x, at.y, T.size, by, T.ground === 'flat' ? 'flat' : null); if (r.ok) { stroke.cost += r.cost; msg = { text: `${GT.money(stroke.cost)} of digging.` }; } else if (r.why) msg = { text: r.why, bad: true }; draw();
  }
  // Called in real time, so holding the button keeps digging.
  T.tick = function (dt) { if (stroke && stroke.shape) { holdT += dt; if (holdT > 0.13) { holdT = 0; dig(); } } };
  function price() { const L = [...stroke.cells], r = T.tab === 'ground' ? GT.paint(L, T.ground, { dry: true }) : GT.plant(L, T.plant, 1, { dry: true }), c = T.tab === 'plants' && L.length > 2 && T.plant ? Math.round(r.cost * T.thick) : r.cost; msg = r.why && !r.cost ? { text: r.why, bad: true } : { text: `${T.tab === 'plants' && L.length > 2 ? 'About ' : ''}${GT.money(c)}${GT.can(c) ? '' : ', which you cannot afford'}.`, bad: !GT.can(c) }; draw(); }
  T.rotate = () => { if (T.on && T.tab === 'house') { T.rot = (T.rot + 1) % 4; ghost(); draw(); return true; } return false; };

  /* ---------- the tray ---------- */
  const card = (act, key, on, name, sub, cls, kind, pic) => `<button class="card ${cls || ''}" data-act="${act}" data-v="${key}" aria-pressed="${!!on}"><canvas data-kind="${kind}" data-key="${pic}" width="144" height="96"></canvas>${name}<small class="${cls === 'poor' ? 'warn' : ''}">${sub}</small></button>`;
  const sizes = () => `<span class="dots" role="group" aria-label="Brush size">${SIZES.map((s, i) => `<button data-act="size" data-v="${s}" aria-pressed="${T.size === s}" aria-label="Size ${i + 1}"><i style="width:${7 + i * 6}px;height:${7 + i * 6}px"></i></button>`).join('')}</span>`;
  const undo = () => `<button class="small" data-act="undo" ${undoCount() ? '' : 'disabled'} title="Undo">${GT.icon('undo')}Undo</button>`;
  function rows() {
    const W = GT.W, m = msg ? `<p class="${msg.bad ? 'warn' : ''}">${msg.text}</p>` : null;
    if (T.tab === 'hole') {
      if (!hole) return `<div class="cards"><button class="card" data-act="newhole" ${W.holes.length >= GT.MAX_HOLES ? 'disabled' : ''}><canvas data-kind="surf" data-key="${SURF.GREEN}" width="144" height="96"></canvas>New hole<small>from ${GT.money(4500)}</small></button>${W.holes.map((h, i) => `<button class="card" data-act="seehole" data-v="${h.id}"><b style="font:800 30px/48px var(--head)">${i + 1}</b>Par ${h.par}<small class="${h.wrong ? 'warn' : ''}">${h.wrong ? 'Needs work' : !h.open ? 'Closed' : h.rate ? `${h.rate.fun.toFixed(1)} out of 10` : 'New'}</small></button>`).join('')}</div><div class="does">${m || `<p>${W.holes.length ? 'Choose a hole to see how it plays, or add another.' : 'A hole needs a tee to start from and a green to finish on.'}</p>`}${undo()}</div>`;
      if (!hole.tee) return `<div class="does" style="padding-top:12px">${m || '<p><b>Choose where the tee goes.</b> Golfers will start here.</p>'}<span class="acts"><button data-act="nohole">Cancel</button></span></div>`;
      if (!hole.pin) return `<div class="does" style="padding-top:12px"><p><b>Now choose where the green goes.</b> ${hole.plan ? `${Math.round(hole.plan.len * GT.YD)} yards, par ${hole.plan.par}, ${GT.money(hole.plan.cost)}.${hole.plan.wrong.length ? ` <span class="warn">${hole.plan.wrong[0]}</span>` : ''}` : 'About 150 yards makes a par 3, 350 a par 4 and 500 a par 5.'}</p><span class="acts"><button data-act="nohole">Cancel</button></span></div>`;
      const p = hole.plan, poor = !GT.can(p.cost);
      return `<div class="does" style="padding-top:12px"><p><b>Par ${p.par}, ${Math.round(p.len * GT.YD)} yards.</b> ${p.wrong.length ? `<span class="warn">${p.wrong[0]}</span>` : poor ? `<span class="warn">You cannot afford ${GT.money(p.cost)} yet.</span>` : p.len > 11 ? 'Drag the tee, the flag, or the middle to bend it.' : 'Drag the tee or the flag to adjust it.'}</p></div><div class="does"><span class="wrap"><span>Bunkers</span><span class="seg">${[0, 1, 2, 3].map(n => `<button data-act="bunkers" data-v="${n}" aria-pressed="${hole.bunkers === n}">${n}</button>`).join('')}</span>${p.par > 3 ? `<span class="seg">${[['Narrow', 0.72], ['Normal', 1], ['Wide', 1.35]].map(q => `<button data-act="wide" data-v="${q[1]}" aria-pressed="${hole.wide === q[1]}">${q[0]}</button>`).join('')}</span>` : ''}</span><span class="acts" style="margin-left:auto"><button data-act="nohole">Cancel</button><button class="main" data-act="dohole" ${p.wrong.length || poor ? 'disabled' : ''}>Build it, ${GT.money(p.cost)}</button></span></div>`;
    }
    if (T.tab === 'ground') {
      const k = T.ground, tc = v => GT.costOf(GT.SURFACES[v].cost * ([0, 1, 2, 3, 4].includes(v) ? GT.BIOMES[W.biome].turf : 1));
      return `<div class="cards">${GROUND.map(v => card('ground', v, k === v, GT.SURFACES[v].name, GT.money(tc(v)), '', 'surf', v)).join('')}${[['raise', 'Raise'], ['lower', 'Lower'], ['flat', 'Level']].map(q => `<button class="card" data-act="ground" data-v="${q[0]}" aria-pressed="${k === q[0]}">${GT.icon(q[0], 'lg')}${q[1]}<small>by the load</small></button>`).join('')}</div><div class="does">${sizes()}${m || `<p>${WHAT[k]}</p>`}${undo()}</div>`;
    }
    if (T.tab === 'plants') return `<div class="cards">${PLANTS.map(v => v ? card('plant', v, T.plant === v, GT.OBJECTS[v].name, GT.money(GT.costOf(GT.OBJECTS[v].cost)), '', 'obj', v) : `<button class="card" data-act="plant" data-v="0" aria-pressed="${T.plant === 0}">${GT.icon('clear', 'lg')}Clear<small>${GT.money(GT.costOf(15))}</small></button>`).join('')}</div><div class="does">${sizes()}<span class="seg">${[['Few', 0.2], ['Some', 0.5], ['Thick', 0.9]].map(q => `<button data-act="thick" data-v="${q[1]}" aria-pressed="${T.thick === q[1]}">${q[0]}</button>`).join('')}</span>${m || '<p>Trees guard a hole, hide ugly sheds and lift the view.</p>'}${undo()}</div>`;
    if (T.tab === 'house') { const Bt = GT.BUILDS[T.house], c = GT.buildCost(T.house), lock = !GT.free() && W.stars < Bt.star[0], b = at && spot(at), why = b && GT.canBuild(W, T.house, b.x, b.y, T.rot);
      return `<div class="cards">${HOUSES.map(t => { const B = GT.BUILDS[t], no = !GT.free() && W.stars < B.star[0], cost = GT.buildCost(t); return card('house', t, T.house === t, B.names ? B.name : B.name, no ? GT.plural(B.star[0], 'star') : GT.money(cost), no ? 'locked' : GT.can(cost) ? '' : 'poor', 'build', t); }).join('')}</div><div class="does">${m || (lock ? `<p class="warn">Your club needs ${GT.plural(Bt.star[0], 'star')} first. <span class="dim">${Bt.line}</span></p>` : why ? `<p class="warn">${why}</p>` : `<p>${Bt.line} <span class="dim">${Bt.w * GT.YD} by ${Bt.d * GT.YD} yards, ${GT.money(GT.stat({ type: T.house, lvl: 0 }, 'keep'))} a day to run.</span></p>`)}<span class="acts"><button class="small" data-act="rot">${GT.icon('turn')}Turn</button>${at && at.touch ? `<button class="main small" data-act="place" ${lock || why || !GT.can(c) ? 'disabled' : ''}>Build here</button>` : ''}${undo()}</span></div>`; }
    const c = plot >= 0 ? GT.plotPrice(W, plot) : 0, have = W.own.reduce((a, v) => a + v, 0);
    return `<div class="does" style="padding-top:12px">${m || (plot >= 0 ? `<p><b>This plot costs ${GT.money(c)}.</b> It is 160 by 160 yards.${GT.can(c) ? '' : ' <span class="warn">You cannot afford it yet.</span>'}</p>` : `<p><b>You own ${have} of 36 plots.</b> ${have < 36 ? 'Tap a sign to see what the farmer wants for it. Each one costs a little more than the last.' : 'The whole valley is yours.'}</p>`)}<span class="acts">${plot >= 0 ? `<button class="main" data-act="buy" ${GT.can(c) ? '' : 'disabled'}>Buy it</button>` : ''}${GT.siteOffers && (GT.free() || GT.S.sites.some(s => s.stars >= 3)) ? '<button data-act="sites">Other courses</button>' : ''}</span></div>`;
  }
  function draw(force) {
    const el = $('tray'); if (!el) return; el.hidden = !T.on; document.body.classList.toggle('tray-open', T.on); if (!T.on) { drawn = ''; return; }
    const html = `<div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-act="tab" data-v="${k}" aria-selected="${T.tab === k}">${n}</button>`).join('')}<button class="x" data-act="shut" aria-label="Close">${GT.icon('close')}</button></div>${rows()}`;
    if (html === drawn && !force) return; const old = el.querySelector('.cards'), x = old ? old.scrollLeft : 0, same = el.dataset.tab === T.tab, act = document.activeElement && el.contains(document.activeElement) ? [document.activeElement.dataset.act, document.activeElement.dataset.v] : null;
    el.innerHTML = html; el.dataset.tab = T.tab; drawn = html; const now = el.querySelector('.cards'); if (now && same) now.scrollLeft = x;
    if (GT.drawThing) for (const c of el.querySelectorAll('canvas[data-kind]')) thumb(c);
    document.body.style.setProperty('--tray', el.offsetHeight + 'px');
    if (act && act[0]) { const f = [...el.querySelectorAll('button')].find(b => b.dataset.act === act[0] && b.dataset.v === act[1]); if (f) f.focus({ preventScroll: true }); }
  }
  // Little pictures are drawn once and kept.
  const pics = new Map();
  function thumb(c) { const k = `${c.dataset.kind}:${c.dataset.key}:${GT.W.biome}:${c.width}`; let p = pics.get(k); if (!p) { p = document.createElement('canvas'); p.width = c.width; p.height = c.height; try { GT.drawThing(p.getContext('2d'), c.dataset.kind, c.dataset.kind === 'obj' || c.dataset.kind === 'surf' ? +c.dataset.key : c.dataset.key, c.width, c.height); } catch (e) { console.error(e); } pics.set(k, p); } c.getContext('2d').drawImage(p, 0, 0); }
  GT.thumb = thumb;

  T.act = function (a, v) {
    beep('tap'); const n = +v; msg = null;
    if (a === 'shut') T.close(); else if (a === 'tab') { T.tab = v; clear(); draw(); GT.emit('tab', v); }
    else if (a === 'newhole') { hole = { tee: null, pin: null, bends: [], bunkers: 1, wide: 1 }; draw(); } else if (a === 'nohole') { hole = null; ghost(); draw(); }
    else if (a === 'seehole') { const h = GT.W.holes.find(q => q.id === n); T.close(); GT.panels.open('hole', { id: n }); GT.look && GT.look(h.line[h.line.length >> 1].x, h.line[h.line.length >> 1].y, undefined, 500); }
    else if (a === 'bunkers') { hole.bunkers = n; replan(); ghost(); draw(); } else if (a === 'wide') { hole.wide = n; replan(); ghost(); draw(); }
    else if (a === 'dohole') { const r = cash(GT.addHole(hole.plan)); if (r.ok) { hole = null; msg = { text: `<b>${GT.safe(r.hole.name)}</b> is open. Rename it, or see how it plays, from its number.` }; } ghost(); draw(); }
    else if (a === 'ground') { T.ground = /^\d+$/.test(v) ? n : v; at = null; ghost(); draw(); } else if (a === 'size') { T.size = n; ghost(); draw(); } else if (a === 'plant') { T.plant = n; ghost(); draw(); } else if (a === 'thick') { T.thick = n; draw(); }
    else if (a === 'house') { T.house = v; ghost(); draw(); } else if (a === 'rot') T.rotate(); else if (a === 'place') place();
    else if (a === 'undo') { const l = GT.undo(); if (l) msg = { text: `Undone: ${l.toLowerCase()}.` }; ghost(); draw(); }
    else if (a === 'buy') { const r = cash(GT.buyPlot(plot)); if (r.ok) { beep('cash'); plot = -1; msg = { text: 'Sold. The farmer has already left the country.' }; } ghost(); draw(); } else if (a === 'sites') { T.close(); GT.panels.open('sites'); }
  };
  for (const e of ['undo', 'holes', 'rated', 'star']) GT.on(e, () => { if (T.on && !stroke) draw(); });
  GT.on('enter', () => { if (T.on) T.close(); T.job = null; });
  T.draw = draw;
})();
