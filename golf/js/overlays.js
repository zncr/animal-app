/* Things drawn over the course to help with building: where the balls of one hole come to rest (GT.showBalls), with the key and what
 * Morag makes of it, and the outlines of holes that are only planned (while the Build tray is on Holes). */
(function () {
  'use strict';
  const GT = globalThis.GT, { SURF } = GT, N = GT.N, INK = '#1c2b33';
  const playing = () => !!(GT.play && GT.play.on);

  // Move the camera so that every point is in the part F {l, r, t, b} of the screen. most: the closest it may go; share: how much of the room to fill.
  function room(L, F) { const z = GT.view.z, P = L.map(p => GT.toScreen(p.x, p.y)), wide = k => Math.max(...P.map(p => p[k])) - Math.min(...P.map(p => p[k])); return Math.min((F.r - F.l - 50) / (wide('x') / z + 1), (F.b - F.t - 90) / (wide('y') / z + 1)); }
  GT.frame = function (L, F, most, share) {
    const V = GT.view, mid = k => (Math.max(...L.map(p => p[k])) + Math.min(...L.map(p => p[k]))) / 2, z = GT.clamp(room(L, F), GT.MIN_ZOOM / share, most) * share;
    const u = GT.fromScreen(V.w / 2, V.h / 2), v = GT.fromScreen(V.w - (F.l + F.r) / 2, V.h - (F.t + F.b) / 2), k = V.z / z; GT.look(mid('x') + (u && v ? (v.x - u.x) * k : 0), mid('y') + (u && v ? (v.y - u.y) * k : 0), z, 450);
  };

  /* ---------- where balls land ---------- */
  // Each kind has a shape of its own as well as a colour. path draws it round 0, 0 with a radius of about r.
  const ring = (g, L, r) => { L.forEach((p, i) => i ? g.lineTo(p[0] * r, p[1] * r) : g.moveTo(p[0] * r, p[1] * r)); g.closePath(); };
  const KINDS = [
    { name: 'Fairway or green', col: '#ffffff', is: m => m.s === SURF.FAIRWAY || m.s === SURF.GREEN || m.s === SURF.TEE, path: (g, r) => { g.moveTo(r, 0); g.arc(0, 0, r, 0, 7); } },
    { name: 'Rough', col: '#ffd23f', is: () => true, path: (g, r) => ring(g, [[0, -1.25], [1.25, 0], [0, 1.25], [-1.25, 0]], r) },
    { name: 'Sand', col: '#ff8a2a', is: m => m.s === SURF.SAND, path: (g, r) => ring(g, [[0, -1.3], [1.25, 0.95], [-1.25, 0.95]], r) },
    { name: 'Water', col: '#2f7dff', is: m => m.s === SURF.WATER, path: (g, r) => ring(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]], r) },
    { name: 'Lost off our land', col: '#e8322c', is: m => m.s === GT.BALL_OUT, path: (g, r) => ring(g, [[0, -0.55], [0.75, -1.3], [1.3, -0.75], [0.55, 0], [1.3, 0.75], [0.75, 1.3], [0, 0.55], [-0.75, 1.3], [-1.3, 0.75], [-0.55, 0], [-1.3, -0.75], [-0.75, -1.3]], r) },
  ];
  const kindOf = m => KINDS.find((k, i) => i !== 1 && k.is(m)) || KINDS[1];
  function dot(g, kind, x, y, r) { g.save(); g.translate(x, y); g.beginPath(); kind.path(g, r); g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = INK; g.stroke(); g.fillStyle = kind.col; g.fill(); g.restore(); }
  let show = null;                                                   // {id, W, key, all, talk, at}
  const onShow = () => show && GT.W === show.W ? GT.W.holes.find(h => h.id === show.id) : null;
  // Look at the marks again when there are new ones or the land has changed, but not more than twice a second.
  function study(h, now) {
    const W = GT.W, key = `${W.rev}|${h.balls ? h.balls.old + h.balls.list : ''}|${h.open}${h.wrong}|${GT.unit()}`; if (key === show.key || now - show.at < 500) return false;
    Object.assign(show, { key, at: now, all: GT.ballsOn(W, h), talk: GT.ballTalk(W, h) }); return true;
  }
  const small = k => `<canvas width="36" height="36" data-ball="${k}" aria-hidden="true"></canvas>`;
  function keyText() {
    if (!onShow()) { const V = GT.view, c = GT.fromScreen(V.w / 2, V.h / 2) || V, near = GT.W.holes.slice().sort((a, b) => far(a, c) - far(b, c))[0]; if (!near) return `<b>Where balls land</b>${shut()}<p>Build a hole first. Then we’ll see where they go.</p>`; show = { id: near.id, W: GT.W, key: null, at: -1e9 }; }
    const h = onShow(); study(h, performance.now()); const T = show.talk, W = GT.W, old = show.all.some(m => m.old), here = show.all.filter(m => !m.old), count = KINDS.map(k => (here.length ? here : show.all).filter(m => kindOf(m) === k).length);
    return `<b>Where balls land, hole ${W.holes.indexOf(h) + 1}</b>${shut()}
      <span class="kinds">${KINDS.map((k, i) => `<span class="${count[i] ? '' : 'none'}">${small(i)}${k.name}<b>${count[i]}</b></span>`).join('')}</span>
      ${show.all.length ? `<small>Large marks are tee shots. ${T.ring ? 'The ring holds half of the ones we get back. ' : ''}${old ? 'Pale ones are from before the land changed. ' : ''}Putts are left out.</small>` : ''}${T.lines.map((t, i) => `<p>${i ? '' : '<b>Morag:</b> '}${t}</p>`).join('')}`;
  }
  const far = (h, c) => (h.line || [h.tee, h.pin]).reduce((a, p) => Math.min(a, GT.dist(p.x, p.y, c.x, c.y)), 1e9), shut = () => `<button aria-label="Turn this off" title="Turn this off">${GT.icon('close')}</button>`;
  function fillKey(k) { for (const c of k.querySelectorAll('canvas[data-ball]')) dot(c.getContext('2d'), KINDS[+c.dataset.ball], 18, 18, 9); }
  // The key is filled in by GT.setHeat, which knows this view as 'balls'. It has no colours for the ground, so those are left empty.
  GT.HEATS.balls = ['Where balls land', '', '', [], k => { k.innerHTML = keyText(); fillKey(k); }];
  GT.ballsShown = h => GT.heat === 'balls' && !!show && show.id === h.id;
  GT.showBalls = function (h) {
    if (GT.ballsShown(h)) return GT.setHeat(null); show = { id: h.id, W: GT.W, key: null, at: -1e9 }; if (GT.phone()) GT.panels.close(); GT.setHeat('balls');
    // Bring the whole hole into the part of the screen that the key and an open panel leave free.
    const V = GT.view, k = document.getElementById('key').getBoundingClientRect(), panel = document.getElementById('panel'), low = k.top > V.h * 0.4, F = low ? { l: 0, r: V.w - 50, t: 150, b: k.top } : { l: k.right, r: panel.hidden ? V.w - 60 : panel.getBoundingClientRect().left, t: 70, b: V.h - 90 }; GT.follow = null; const L = middle(h), z = room(L, F);
    if (z < GT.MIN_ZOOM * 1.1) { GT.turn(1); if (room(L, F) < z * 1.1) GT.turn(-1); }          // too long to fit across a phone: look along it instead
    GT.frame(L, F, 1.1, 0.84);
  };
  // What has to be seen: the flag and nearly all the marks. A long hole does not fit on a phone from end to end, and nobody's ball comes to rest by the tee.
  function middle(h) {
    const L = show.all.filter(m => !m.old); if (L.length < 20) return [h.tee, ...h.bends, h.pin]; const c = { x: L.reduce((a, m) => a + m.x, 0) / L.length, y: L.reduce((a, m) => a + m.y, 0) / L.length };
    return [h.pin, ...L.sort((a, b) => GT.dist(a.x, a.y, c.x, c.y) - GT.dist(b.x, b.y, c.x, c.y)).slice(0, Math.ceil(L.length * 0.94))];
  }
  function drawBalls(g, V) {
    if (GT.heat !== 'balls' || playing()) return; const h = onShow(), now = performance.now(); if (!h) return void (show && GT.setHeat(null)); if (study(h, now)) { const k = document.getElementById('key'); GT.HEATS.balls[4](k); }
    const T = show.talk, W = GT.W; if (!T) return;
    if (T.ring) { g.save(); g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, p = GT.toScreen(T.ring.x + Math.cos(a) * T.ring.r, T.ring.y + Math.sin(a) * T.ring.r); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.fillStyle = 'rgba(255,255,255,.16)'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(28,43,51,.55)'; g.stroke(); g.setLineDash([9, 7]); g.lineWidth = 2.6; g.strokeStyle = '#fff'; g.stroke(); g.restore(); }
    each(V, W, (m, p, r) => { g.globalAlpha = m.old ? 0.45 : 1; dot(g, kindOf(m), p.x, p.y, r); }); g.globalAlpha = 1;
  }
  // Every mark on the screen, the pale ones first, then later shots, then tee shots on top.
  function each(V, W, f) { const R = GT.clamp(2.6 + V.z * 2.6, 3.6, 7), rank = m => (m.old ? 0 : 2) + (m.n === 1 ? 1 : 0); if (!show.sorted || show.of !== show.all) { show.of = show.all; show.sorted = show.all.slice().sort((a, b) => rank(a) - rank(b)); } for (const m of show.sorted) { const p = GT.toScreen(m.x, m.y); if (p.x > -10 && p.y > -10 && p.x < V.w + 10 && p.y < V.h + 10) f(m, p, m.n === 1 ? R : R * 0.72); } }
  // A tree can stand in front of a mark, so they show faintly through whatever is there.
  function ghosts(g, V) { if (GT.heat !== 'balls' || playing() || !onShow() || !show.all) return; g.globalAlpha = 0.3; each(V, GT.W, (m, p, r) => { if (!m.old) dot(g, kindOf(m), p.x, p.y, r); }); g.globalAlpha = 1; }

  /* ---------- planned holes ---------- */
  // The outline of a patch of squares as closed loops of corners, so that a dashed line runs on round the bends.
  function loops(squares) {
    const has = new Set(squares), from = new Map(), out = [], add = (a, b, c, d) => { const k = a + ',' + b; if (!from.has(k)) from.set(k, []); from.get(k).push([c, d]); };
    for (const i of has) { const x = i % N, y = Math.floor(i / N); if (!has.has(i - N)) add(x, y, x + 1, y); if (x === N - 1 || !has.has(i + 1)) add(x + 1, y, x + 1, y + 1); if (!has.has(i + N)) add(x + 1, y + 1, x, y + 1); if (!x || !has.has(i - 1)) add(x, y + 1, x, y); }
    for (const [k, L] of from) while (L.length) { let p = k.split(',').map(Number); const loop = [p]; for (;;) { const q = from.get(p.join()); if (!q || !q.length) break; p = q.pop(); loop.push(p); } out.push(loop); } return out;
  }
  const drawn = new WeakMap(), plansOn = () => GT.tools && GT.tools.on && GT.tools.tab === 'hole' && !playing() && GT.W.plans && GT.W.plans.length; let labels = [];
  const visible = () => plansOn() ? GT.W.plans.filter(p => p !== GT.tools.planned()).map(p => ({ p, q: GT.planLook(GT.W, p) })) : [];
  function drawPlans(g) {
    for (const { q } of visible()) {
      let D = drawn.get(q); if (!D) { const T = q.plan.tiles, of = f => loops(T.filter(f).map(t => t.i)); D = { all: of(t => t.s > SURF.DEEP), green: of(t => t.s === SURF.GREEN), wet: of(t => t.s === SURF.WATER), sand: of(t => t.s === SURF.SAND) }; drawn.set(q, D); }
      const trace = L => { g.beginPath(); for (const loop of L) { loop.forEach((c, i) => { const p = GT.toScreen(Math.min(c[0], N - 0.001), Math.min(c[1], N - 0.001)); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }); g.closePath(); } }, bad = q.why && !q.plots;
      g.save(); g.lineJoin = 'round'; trace(D.all); g.fillStyle = bad ? 'rgba(232,50,44,.12)' : 'rgba(255,255,255,.14)'; g.fill('evenodd'); g.setLineDash([7, 5]); g.lineWidth = 2; g.strokeStyle = bad ? 'rgba(200,40,34,.85)' : 'rgba(255,255,255,.85)'; g.stroke(); g.setLineDash([]); g.lineWidth = 1.4;
      trace(D.wet); g.fillStyle = 'rgba(77,177,223,.3)'; g.fill('evenodd'); trace(D.sand); g.fillStyle = 'rgba(247,230,174,.45)'; g.fill('evenodd'); trace(D.green); g.fillStyle = 'rgba(196,243,164,.45)'; g.fill('evenodd'); g.stroke(); g.restore();
    }
  }
  function drawLabels(g, V) {
    labels = []; for (const { p, q } of visible()) {
      const f = q.plan.pin, s = GT.toScreen(f.x, f.y), line = q.plan.line, mid = line[line.length >> 1], c = GT.toScreen(mid.x, mid.y), t = GT.toScreen(q.plan.tee.x, q.plan.tee.y), bad = q.why && !q.plots, text = `Plan ${p.key}`; if (![s, c, t].some(o => o.x > 0 && o.y > 0 && o.x < V.w && o.y < V.h)) continue;
      g.save(); g.lineCap = 'round'; g.globalAlpha = 0.85; g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x, s.y - 22); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s.x + 1, s.y - 23); g.lineTo(s.x + 14, s.y - 18); g.lineTo(s.x + 1, s.y - 12); g.closePath(); g.fill(); g.lineWidth = 1.2; g.stroke(); g.globalAlpha = 1;
      g.font = '800 13px Grandstander, "Trebuchet MS", sans-serif'; const w = g.measureText(text).width + 18, x = GT.clamp(c.x, w / 2 + 4, Math.max(w / 2 + 4, V.w - w / 2 - 60)) - w / 2, y = c.y - 12; g.beginPath(); g.roundRect(x, y, w, 24, 12); g.fillStyle = bad ? '#ffd9d5' : '#fffaf0'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + 13); g.restore(); labels.push({ p, x, y, w });
    }
  }
  // The plan whose label is under a finger, if there is one.
  GT.planAt = (x, y) => { const L = labels.find(q => x > q.x - 8 && x < q.x + q.w + 8 && y > q.y - 10 && y < q.y + 34); return L ? L.p : null; };

  GT.hooks.ground.push(drawBalls, drawPlans); GT.hooks.top.push(ghosts, drawLabels);
})();
