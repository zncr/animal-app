/* The title screen: a live course with an estate agent's board in front of it, starting a new club, choosing a save,
 * settings, how to play, and making your golfer. */
(function () {
  'use strict';
  const GT = globalThis.GT, $ = id => document.getElementById(id), safe = GT.safe, N = GT.N, { SURF } = GT, el = $('title');
  const M = GT.menu = { on: false }; let saves = [], nu = null, drift = 0;
  const icon = GT.icon, beep = k => GT.sound && GT.sound.ui && GT.sound.ui(k);

  /* ---------- a course that lays itself out ---------- */
  // Adds up to n holes, each starting near the end of the last, trying many places and keeping the best looking.
  GT.autoHoles = function (n, rnd) {
    const W = GT.W; const want = [16, 36, 48, 33, 18, 39, 52, 15, 35, 37, 17, 50, 34, 40, 20, 36, 33, 46]; let made = 0;
    for (let k = 0; k < n; k++) {
      const last = W.holes[W.holes.length - 1], from = last ? last.pin : { x: W.gate.x - 6, y: W.gate.y - 11 }; let best = null, seen = 0;
      for (let t = 0; t < 420 && seen < 26; t++) { const a = rnd() * 6.283, r = rnd.range(3, t < 200 ? 9 : 26), tee = { x: from.x + Math.cos(a) * r, y: from.y + Math.sin(a) * r }, b = rnd() * 6.283, L = want[W.holes.length % 18] * rnd.range(0.88, 1.1), pin = { x: tee.x + Math.cos(b) * L, y: tee.y + Math.sin(b) * L }; if (!GT.owned(W, pin.x, pin.y) || !GT.owned(W, tee.x, tee.y)) continue; const mid = { x: (tee.x + pin.x) / 2, y: (tee.y + pin.y) / 2 }, w = L > 28 ? rnd.range(-6, 6) : 0, bends = Math.abs(w) > 2 ? [{ x: mid.x - Math.sin(b) * w, y: mid.y + Math.cos(b) * w }] : []; const p = GT.planHole(W, { tee, pin, bends, bunkers: rnd.int(1, 3) }); if (p.wrong.length) continue; seen++; let s = -r * 0.3; for (const q of p.tiles) { const v = W.s[q.i]; if (v >= 2 && v <= 5) s -= 1; } for (const q of p.line) { const v = GT.surfAt(W, q.x, q.y); if (v === SURF.WATER) s += p.par > 3 ? 0.3 : 0.6; } s -= Math.abs(p.len - want[W.holes.length % 18]) * 0.1; if (!best || s > best.s) best = { s, p }; }
      if (!best) continue; const r = GT.addHole(best.p); if (r.ok) made++;
    }
    return made;
  };

  function demo() {
    const biome = GT.R.pick(['park', 'park', 'links', 'desert', 'mountain']), S = GT.newGame({ mode: 'sandbox', biome, seed: GT.R.int(1, 99999), name: 'Demo' }), W = GT.W, rnd = GT.rng(GT.R.int(1, 1e9)); S.demo = true; W.own.fill(1); W.stars = 4; W.rep = 70; W.fee = 9;
    GT.autoHoles(7, rnd); const put = (t, tries) => { for (let k = 0; k < tries; k++) { const h = rnd.pick(W.holes), x = Math.round((h ? h.pin.x : W.gate.x) + rnd.range(-9, 9)), y = Math.round((h ? h.pin.y : 80) + rnd.range(-9, 9)); let near = false; for (let j = y - 1; j < y + 5; j++) for (let i = x - 1; i < x + 5; i++) if (GT.inside(i, j) && [2, 3, 4, 5].includes(W.s[j * N + i])) near = true; if (!near && GT.build(t, x, y, rnd.int(0, 3)).ok) return; } }; for (const t of ['snack', 'cafe', 'fount', 'crazy', 'putt', 'toilet', 'shop', 'bench', 'buggy']) put(t, 60);
    const club = W.builds[0]; club.lvl = 2; W.rev++; if (GT.hire) { GT.hire('green'); GT.hire('green'); } S.tod = 9.500; S.news = []; GT.undoClear(); GT.lock = 0; for (let i = 0; i < 700; i++) GT.step(); S.news = []; GT.speed = 1; drift = 0; aim(true);
  }
  function aim(now) { const W = GT.W, L = W.holes; if (!L.length || !GT.look) return; const h = L[drift++ % L.length], wide = innerWidth > 800; const p = h.pin; GT.look(p.x + (wide ? -4.500 : 0) , p.y + (wide ? 4.500 : 0), wide ? 1.15 : 0.8, now ? 0 : 9000); }

  /* ---------- the board ---------- */
  M.show = async function () {
    M.on = true; if (GT.play && GT.play.on) GT.play.stop(); GT.follow = null; $('hud').hidden = true; GT.panels.close(); GT.tools.close(); GT.guide.hide(); if (!GT.S || !GT.S.demo) demo(); main(); el.hidden = false; await list(); if (M.on && !nu) main();
  };
  // The signpost reaches the bottom of the window, and no further.
  const post = () => { const q = el.querySelector('.sale'); if (q) el.style.setProperty('--post', Math.max(60, innerHeight - q.offsetTop - q.offsetHeight) + 'px'); };
  addEventListener('resize', post);
  M.hide = () => { M.on = false; nu = null; el.hidden = true; el.innerHTML = ''; $('hud').hidden = false; };
  async function list() { try { saves = GT.saves ? await GT.saves.list() : []; } catch (e) { saves = []; } }
  GT.on('saves', async () => { if (!M.on) return; await list(); if (M.on && !nu) main(); });
  const about = s => `${s.mode === 'sandbox' ? 'Sandbox' : GT.plural(s.stars || 1, 'star')}, ${GT.plural(s.holes || 0, 'hole')}, year ${GT.year(s.day)}${s.mode === 'sandbox' ? '' : ', ' + GT.money(s.money, 1)}`;
  function main() {
    nu = null; const s = saves[0]; el.className = '';
    el.innerHTML = `<div class="sale"><div class="board"><header><h1>Fore Sale</h1><p>One field, one shed, room for eighteen holes. Suit an optimist.</p></header><div>
      ${s ? `<button class="main" data-m="go" data-v="${safe(s.id)}">${icon('one')}<span>Carry on at ${safe(s.name)}<small>${about(s)}</small></span></button>` : ''}
      <button class="${s ? '' : 'main'}" data-m="new">${icon('land')}<span>Start a new club<small>A career, or a sandbox with no limits</small></span></button>
      ${saves.length > 1 ? `<button data-m="saves">${icon('book')}<span>Your other clubs<small>${GT.plural(saves.length, 'save')}</small></span></button>` : saves.length ? `<button data-m="saves">${icon('book')}<span>Your clubs</span></button>` : ''}
      <button data-m="daily">${icon('play')}<span>Hole of the day<small>${safe(`${GT.daily.teaser().name}. ${GT.daily.teaser().how}`)}</small></span></button>
      <div class="row"><button data-m="help">How to play</button><button data-m="set">Settings</button></div></div></div><p class="agent">Divot &amp; Daughters, estate agents</p></div>`; post();
  }

  /* ---------- a new club ---------- */
  function fresh() { nu = { name: GT.R.pick(['Bogey Park', 'Mulligan Hill', 'Duffers’ End', 'Lower Shank', 'Great Slicing', 'Nether Wallop Links', 'Much Hacking', 'Little Divot']), biome: 'park', seed: GT.R.int(1, 99999), diff: 1, mode: 'career', code: null, start: null, club: GT.R.pick([{ a: '#0f7c78', b: '#ffd23f' }, { a: '#1f5fa8', b: '#f4f1e8' }, { a: '#c4334a', b: '#ffd23f' }, { a: '#24356b', b: '#ff9d2e' }, { a: '#1f5a34', b: '#ff8fab' }, { a: '#7a2f8f', b: '#ffd23f' }].map(q => ({ ...q, badge: GT.R.int(0, 7) }))), me: Object.assign({ name: 'Sam', clubs: 0 }, GT.randomLook ? GT.randomLook(GT.R) : {}) }; const old = GT.settings && GT.settings.me; if (old) Object.assign(nu.me, old); form(); }
  function form() {
    const B = GT.BIOMES[nu.biome]; el.className = 'form';
    el.innerHTML = `<div class="found"><header><button data-m="home" aria-label="Back">${icon('back')}</button><h2>Start a new club</h2></header><div class="cols">
      <section><h3>The land</h3><div class="lands">${Object.entries(GT.BIOMES).map(([k, b]) => `<button data-m="biome" data-v="${k}" aria-pressed="${k === nu.biome && !nu.code}" ${nu.code ? 'disabled' : ''}>${b.name}</button>`).join('')}</div>${nu.code ? '<canvas class="map" id="nMap" width="760" height="608" role="img" aria-label="Map of the land"></canvas>' : `<p id="nTell"><b>Tap the map to choose where you start.</b> The land inside the red line will be yours.</p><canvas class="map whole" id="nMap" width="760" height="760" tabindex="0" role="application" aria-label="Map of the land. Tap it, or use the arrow keys, to choose where your club starts." aria-describedby="nView"></canvas><div class="see" id="nKey" ${pretty ? '' : 'hidden'}><span class="ramp" style="background:linear-gradient(90deg, ${GT.VIEWS.join(', ')})"></span><span class="ends"><span>Plain</span><span>Lovely</span></span></div>`}<p>${nu.code ? `A shared course, <b>${safe(nu.code.name)}</b>, with ${GT.plural(nu.code.holes.length, 'hole')}.` : `${B.line} <span id="nView" role="status"></span>`}</p>
        <div class="wrap">${nu.code ? '<button class="small" data-m="nocode">Use a fresh field instead</button>' : `<button class="small" data-m="pretty" aria-pressed="${pretty}">${icon('layers')}How pretty it is</button><button class="small" data-m="reroll">${icon('turn')}Another field</button><label for="nSeed" style="display:flex;gap:8px;align-items:center">Field number<input id="nSeed" type="number" min="1" max="999999" value="${nu.seed}" style="width:120px"></label><button class="small" data-m="code">I have a course code</button>`}</div></section>
      <section><label for="nName">Club name</label><input id="nName" type="text" maxlength="24" value="${safe(nu.name)}" autocomplete="off" spellcheck="false">
        <h3>How to play it</h3><div class="diffs">${GT.DIFFS.map((d, i) => `<button data-m="diff" data-v="${i}" aria-pressed="${nu.mode === 'career' && nu.diff === i}">${d.name}</button>`).join('')}</div><button data-m="sandbox" class="small" aria-pressed="${nu.mode === 'sandbox'}" style="${nu.mode === 'sandbox' ? 'background:var(--sun)' : ''}">Sandbox</button><p>${nu.mode === 'sandbox' ? 'Unlimited money and everything unlocked. Nothing to win and nothing to lose.' : GT.DIFFS[nu.diff].line + ` You start with ${GT.money(GT.DIFFS[nu.diff].money)}.`}</p>
        <h3>Club colours</h3><div id="nClub"></div><h3>You</h3><div id="nDress"></div></section></div><div class="foot"><p class="dim">Saved as you go.</p><button class="main" data-m="start">${nu.mode === 'sandbox' ? 'Start building' : 'Sign for the keys'}</button></div></div>`;
    preview(); GT.dressClub($('nClub'), nu.club); GT.dressUp($('nDress'), nu.me);
  }
  // base: the field as it comes. site: the same field with the club where the player has put it.
  let site = null, siteKey = '', base = null, baseKey = '', pretty = false, over = null;
  const make = start => { const keep = GT.S; GT.S = null; try { return GT.makeSite(nu.biome, nu.seed, nu.name, start); } finally { GT.S = keep; } };
  function preview() {
    if (nu.code) { site = nu.code; siteKey = 'code'; }
    else {
      const b = nu.biome + nu.seed, key = `${b}:${nu.start ? [nu.start.x, nu.start.y] : ''}`; if (b !== baseKey) { base = make(); baseKey = b; }
      if (key !== siteKey) { site = nu.start ? make(nu.start) : base; siteKey = key; }
    }
    const c = $('nMap'); if (!c) return; GT.drawMap(c, site, { pretty: pretty && !nu.code, over, home: !nu.code }); const t = $('nView');
    if (t) t.textContent = `The views on your land score ${GT.viewOver(site, [...site.own].map((v, p) => v ? p : -1).filter(p => p >= 0)).toFixed(1)} out of 10.`;
  }
  const corner = () => { const p = site.own.indexOf(1); return { x: p % GT.PLOTS >> 1, y: (p / GT.PLOTS | 0) >> 1 }; };
  function settle(s) { const now = corner(); over = null; if (s && (s.x !== now.x || s.y !== now.y)) { nu.start = { x: s.x, y: s.y }; beep('build'); } preview(); }
  const onMap = e => { const c = $('nMap'); if (nu && !nu.code && c && e.target === c) { const r = c.getBoundingClientRect(); return GT.startNear(base, (e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N); } return null; };
  el.addEventListener('click', e => { const s = onMap(e); if (s) settle(s); });
  // With a mouse, show where the club would go before it is pressed.
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !nu) return; const s = onMap(e), k = s ? `${s.x},${s.y}` : '', was = over ? `${over.x},${over.y}` : ''; if (k !== was) { over = s; if ($('nMap') && !nu.code) preview(); } });
  el.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || e.target.id !== 'nMap' || nu.code) return; e.preventDefault(); const c = corner();
    const L = GT.starts(base).filter(s => (s.x - c.x) * d[0] + (s.y - c.y) * d[1] > 0).sort((a, b) => Math.hypot(a.x - c.x - d[0], a.y - c.y - d[1]) - Math.hypot(b.x - c.x - d[0], b.y - c.y - d[1])); if (L.length) settle(L[0]);
  });
  // A flat map with the light coming from the top left.
  const TINT = { park: ['#6fc05a', '#4f9a46', '#8bd66f', '#a5ec86', '#8fdc78', '#f1dfa4', '#4db1df', '#d9c7a0', '#c9b07c', '#ff8fab', '#c9573f'], links: ['#93b766', '#b3b264', '#86c96c', '#a5ec86', '#8fdc78', '#f3e6bd', '#3f9fd0', '#d9c7a0', '#e8d6a0', '#ff8fab', '#c9573f'], desert: ['#a3b15e', '#8f9c52', '#7fcb62', '#a5ec86', '#8fdc78', '#fff0c2', '#45b4d6', '#cdb08a', '#dd8f5a', '#ff8fab', '#c9573f'], mountain: ['#74b46a', '#5a9a5f', '#8bd66f', '#a5ec86', '#8fdc78', '#efe2bb', '#3e9ac4', '#cfc4ae', '#a3a39b', '#ff8fab', '#c9573f'] };
  // Views take a moment to work out, so they are kept for as long as the land stays as it is.
  const seen = new WeakMap(); function views(W) { let q = seen.get(W); if (!q || q.rev !== W.rev) { q = { rev: W.rev, v: new Float32Array(N * N / 4) }; for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) q.v[y / 2 * (N / 2) + x / 2] = GT.viewAt(W, x + 1, y + 1); seen.set(W, q); } return q.v; }
  // o.pretty colours it by the views, o.over outlines a place to start, o.home marks the clubhouse.
  GT.drawMap = function (c, W, o) {
    o = o || {};
    const g = c.getContext('2d'), T = TINT[W.biome], s = c.width / N, oy = -(c.width - c.height) * 0.92, soft = []; g.save(); g.fillStyle = '#cfe6e2'; g.fillRect(0, 0, c.width, c.height); g.translate(0, oy);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, own = W.own[GT.plotAt(x, y)], [a, b] = GT.slopeAt(W, x + 0.5, y + 0.5); g.globalAlpha = 1; g.fillStyle = T[W.s[i]]; g.fillRect(x * s, y * s, s + 0.6, s + 0.6); const l = GT.clamp((a + b) * 0.55, -0.4, 0.4); if (Math.abs(l) > 0.02) { g.fillStyle = l > 0 ? `rgba(255,255,235,${l})` : `rgba(10,40,50,${-l})`; g.fillRect(x * s, y * s, s + 0.6, s + 0.6); } if (W.o[i]) { g.fillStyle = W.o[i] === 7 ? '#8b9398' : W.biome === 'desert' ? '#5d7a3c' : '#2f7340'; g.beginPath(); g.arc((x + 0.5) * s, (y + 0.4) * s, s * 0.55, 0, 7); g.fill(); } if (o.pretty) { if (x % 2 === 0 && y % 2 === 0 && W.s[i] !== GT.SURF.WATER) { soft.push([x * s, y * s, GT.VIEWS[GT.viewPart(views(W)[(y / 2) * (N / 2) + x / 2]) * GT.VIEWS.length | 0], own ? 0.94 : 0.86]); } } else if (!own) { g.fillStyle = 'rgba(232,240,238,.42)'; g.fillRect(x * s, y * s, s + 0.6, s + 0.6); } }
    for (const q of soft) { g.globalAlpha = q[3]; g.fillStyle = q[2]; g.fillRect(q[0], q[1], s * 2 + 0.6, s * 2 + 0.6); } g.globalAlpha = 1;
    if (o.over) { const P = GT.BLOCK * s; g.lineWidth = 4; g.setLineDash([12, 8]); g.strokeStyle = '#1c2b33'; g.strokeRect(o.over.x * P + 2, o.over.y * P + 2, P * 3 - 4, P * 2 - 4); g.setLineDash([]); }
    g.lineWidth = o.home ? 6 : 4; g.strokeStyle = '#ff5a4f'; g.beginPath(); for (let p = 0, K = GT.PLOTS; p < K * K; p++) if (W.own[p]) { const x = p % K, y = p / K | 0, P = GT.PLOT * s, X = x * P, Y = y * P; if (x === 0 || !W.own[p - 1]) { g.moveTo(X + 2, Y); g.lineTo(X + 2, Y + P); } if (x === K - 1 || !W.own[p + 1]) { g.moveTo(X + P - 2, Y); g.lineTo(X + P - 2, Y + P); } if (y === 0 || !W.own[p - K]) { g.moveTo(X, Y + 2); g.lineTo(X + P, Y + 2); } if (y === K - 1 || !W.own[p + K]) { g.moveTo(X, Y + P - 2); g.lineTo(X + P, Y + P - 2); } } g.stroke();
    for (const h of W.holes) { g.fillStyle = '#ff5a4f'; g.beginPath(); g.arc(h.pin.x * s, h.pin.y * s, s * 0.9, 0, 7); g.fill(); }
    const hut = o.home && W.builds.find(b => b.type === 'club'); if (hut) { const x = (hut.x + 2.5) * s, y = (hut.y + 2) * s; g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#1c2b33'; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 17, y + 15); g.lineTo(x - 17, y - 4); g.lineTo(x, y - 20); g.lineTo(x + 17, y - 4); g.lineTo(x + 17, y + 15); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#ff5a4f'; g.beginPath(); g.moveTo(x - 21, y - 3); g.lineTo(x, y - 23); g.lineTo(x + 21, y - 3); g.closePath(); g.fill(); g.fillStyle = '#1c2b33'; g.fillRect(x - 5, y + 2, 10, 13); }
    g.restore();
  };

  /* ---------- making your golfer ---------- */
  const SHIRT = ['#ff5a4f', '#ffd23f', '#0f7c78', '#2f86d1', '#ff8fab', '#7a3fc4', '#4fb34a', '#f47a00', '#ffffff', '#1c2b33'], LEGS = ['#f4f1e8', '#1c3f5e', '#c9a06a', '#4a4f55', '#d43c2f', '#6fb7a5', '#e8b7d0', '#7a5230'];
  // Choosing the club's colours and badge. L is changed in place; done() runs after every change.
  const PAINTS = ['#0f7c78', '#1f5fa8', '#24356b', '#7a2f8f', '#c4334a', '#ff5a4f', '#ff9d2e', '#ffd23f', '#3f9b46', '#1f5a34', '#8a5f3a', '#ff8fab', '#7cc4e8', '#f4f1e8', '#5f6f79', '#1c2b33'], PAINTNAMES = ['Teal', 'Blue', 'Navy', 'Purple', 'Claret', 'Coral', 'Orange', 'Yellow', 'Green', 'Dark green', 'Brown', 'Pink', 'Sky', 'Cream', 'Grey', 'Black'];
  GT.dressClub = function (box, L, done) {
    const dots = (k, name) => `<div class="hue"><small>${name}</small><div class="dyes">${PAINTS.map((c, i) => `<button type="button" data-c="${k}" data-v="${c}" aria-pressed="${L[k] === c}" aria-label="${PAINTNAMES[i]}" title="${PAINTNAMES[i]}" style="background:${c}"></button>`).join('')}</div></div>`;
    const draw = () => { box.innerHTML = `<div class="crest"><canvas width="220" height="240" aria-hidden="true"></canvas><div>${dots('a', 'Main colour')}${dots('b', 'Second colour')}<div class="hue"><small>Badge</small><div class="bw">${GT.BADGES.map((n, i) => `<button type="button" data-c="badge" data-v="${i}" aria-pressed="${L.badge === i}" aria-label="${n}" title="${n}"><canvas width="72" height="80"></canvas></button>`).join('')}</div></div></div></div>`; const c = box.querySelector('.crest > canvas'), g = c.getContext('2d'); g.translate(110, 118); GT.drawBadge(g, L, 210); [...box.querySelectorAll('.bw canvas')].forEach((q, i) => { const h = q.getContext('2d'); h.translate(36, 40); GT.drawBadge(h, { a: L.a, b: L.b, badge: i }, 74); }); };
    box.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; beep('tap'); const k = b.dataset.c; L[k] = k === 'badge' ? +b.dataset.v : b.dataset.v; draw(); const f = [...box.querySelectorAll('[data-c]')].find(q => q.dataset.c === k && q.dataset.v === b.dataset.v); if (f) f.focus({ preventScroll: true }); if (done) done(L); }; draw();
  };
  GT.dressUp = function (box, me) {
    const wrap = (v, n) => (v + n) % n, PICK = [['skin', 'Skin', 6], ['hair', 'Hair colour', 7], ['style', 'Hair', 6], ['hat', 'Hat', 5], ['pattern', 'Jumper', 4]], id = 'd' + (box.id || 'x');
    box.innerHTML = `<div class="dress"><canvas width="396" height="528" role="img" aria-label="Your golfer"></canvas><div class="picks"><input type="text" maxlength="18" aria-label="Your name" id="${id}name" value="${safe(me.name)}" autocomplete="off" spellcheck="false">${PICK.map(p => `<div class="pick"><button data-d="${p[0]}" data-n="-1" aria-label="Previous ${p[1].toLowerCase()}">${icon('back')}</button><span>${p[1]}</span><button data-d="${p[0]}" data-n="1" aria-label="Next ${p[1].toLowerCase()}"><svg class="ic" viewBox="0 0 32 32" style="transform:scaleX(-1)">${icon('back').replace(/<\/?svg[^>]*>/g, '')}</svg></button></div>`).join('')}</div></div>
      ${[['shirt', 'Jumper colour', SHIRT], ['legs', 'Trouser colour', LEGS], ['hatCol', 'Hat colour', SHIRT]].map(q => `<div style="margin-top:10px"><small style="font-weight:800">${q[1]}</small><div class="dyes">${q[2].map(c => `<button data-c="${q[0]}" data-v="${c}" style="background:${c}" aria-label="${q[1]} ${c}" aria-pressed="${me[q[0]] === c}"></button>`).join('')}</div></div>`).join('')}`;
    const cv = box.querySelector('canvas'); const paint = () => { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.translate(198, 486); if (GT.drawPerson) GT.drawPerson(g, me, 400, { pose: 'stand', face: 0.8, t: 0 }); if (GT.settings) { GT.settings.me = Object.assign({}, me, { clubs: 0 }); GT.saveSettings && GT.saveSettings(); } };
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return; beep('tap'); if (b.dataset.d) { const p = PICK.find(q => q[0] === b.dataset.d); me[p[0]] = wrap((me[p[0]] || 0) + +b.dataset.n, p[2]); } else { me[b.dataset.c] = b.dataset.v; for (const q of box.querySelectorAll(`[data-c="${b.dataset.c}"]`)) q.setAttribute('aria-pressed', q === b); } paint(); };
    box.querySelector('input').oninput = e => { const v = GT.cleanName(e.target.value, 18); if (v !== e.target.value) e.target.value = v; me.name = v.trim() || 'Sam'; }; box.querySelector('input').onchange = paint; paint();
  };

  /* ---------- saves, help and settings, also used from inside the game ---------- */
  M.saves = async function () {
    await list(); GT.modal(`<header><h2>Your clubs</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body"><div class="list">${saves.map(s => `<div><span class="grow"><b>${safe(s.name)}</b><small>${GT.BIOMES[s.biome] ? GT.BIOMES[s.biome].name + '. ' : ''}${about(s)}</small><small>Saved ${ago(s.saved)}</small></span><button class="small main" data-load="${safe(s.id)}">Open</button><button class="small plain bad" data-drop="${safe(s.id)}">Delete</button></div>`).join('') || '<p>Nothing saved yet.</p>'}</div></div>`, box => { box.onclick = async e => { const a = e.target.closest('[data-load]'), d = e.target.closest('[data-drop]'); if (a) { GT.shut(); M.load(a.dataset.load); } if (d) { const s = saves.find(q => q.id === d.dataset.drop); GT.shut(); GT.ask(`Delete ${s.name}?`, 'It goes for good, on every device.', 'Delete it', async () => { await GT.saves.drop(s.id); await list(); if (M.on) main(); M.saves(); }); } }; });
  };
  const ago = t => { const m = (Date.now() - t) / 60000; return m < 2 ? 'just now' : m < 90 ? `${Math.round(m)} minutes ago` : m < 2160 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
  M.load = async function (id) { try { GT.follow = null; GT.lock = 0; GT.ghost = null; await GT.saves.load(id); M.hide(); GT.begin(); } catch (e) { console.error(e); GT.note((e && e.kind) || (e && e.message) || 'That save could not be opened.', 'bad'); } };
  M.help = () => GT.modal(`<header><h2>How to play</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body">
    <section><h3>The idea</h3><p>Build golf holes, let people in and spend what they pay on more. Your club goes from one star to five. The Club page always says what the next star needs, and the last thing to win is hosting the major.</p></section>
    <section><h3>A good hole</h3><p>Golfers like a nice view, something to aim around and a fair chance. Bunkers, water, trees and bends add interest; too much of them and beginners despair. Each hole’s page tells you what to change.</p></section>
    <section><h3>Keep them happy</h3><p>People want grass in good order, somewhere to eat, toilets, short waits and a price that matches the course. Tap anyone to read their thoughts. Happy golfers tell their friends.</p></section>
    <section><h3>Leaderboards</h3><p><b>Club</b>, then <b>Leaderboards</b>: who is the best golfer here, and how your club stands among the hundred best in the country. Climbing it pays. Once a year you can hold a club championship for your members under <b>Events</b>, and play in it yourself. The winner’s name goes on the honours board.</p></section>
    <section><h3>Children, rain and weddings</h3><p>At a <b>junior academy</b> children learn to play and later join the club. <b>Golf simulators</b> fill up when rain or winter empties the course. Once you have three stars and nine holes, people ask to hold weddings and charity days here. Answer them under <b>Events</b>, then <b>Parties</b>.</p></section>
    <section><h3>Tall trees</h3><p>Under <b>Build</b>, <b>Plants</b>, pick <b>Tall trees</b>. They are too high for anybody to hit over, so every ball has to go round, yours too. One at the inside of a bend stops people cutting the corner. A row of them stops balls flying in from the next hole.</p></section>
    <section><h3>The world championship</h3><p>When you have held a major that went well, there is one thing left. Build four grandstands, get 78 points among the clubs of the country, and ask for the world championship under <b>Events</b>. A committee comes to look. If they say yes you have at least three weeks to get everything ready for four huge days.</p></section>
    <section><h3>Three tees</h3><p>Holes have a front tee with red balls, a middle tee with white ones and a back tee with blue ones. Beginners start in front and very good players at the back, by themselves, and so do you. The greenkeepers put the flag in a new place every morning: easy at weekends, and hard for a big tournament. You need not do anything. You can move a tee from the page of its hole.</p></section>
    <section><h3>Sloping greens</h3><p>Every green has its own shape: a tilt, two steps, a bowl, a dome or a ridge. On the page of a hole you can make it flat, gentle, sloping or wild. Wild greens are more interesting for good players and cruel to beginners. When you putt, the arrows show which way is down.</p></section>
    <section><h3>The grass</h3><p>Morag looks after the grass by herself. She picks how short it is cut and what kind grows, for the land, the weather and the people who come, and tells you now and then what she did. Greenkeepers get better at the work they do most, and go on courses when they can be spared. All you need to do is hire enough of them. To change anything yourself, open Club, then Staff.</p></section>
    <section><h3>The seasons</h3><p>A season lasts a week. Spring brings blossom, summer turns the grass gold, autumn drops its leaves and winter is frosty, with a few days of snow at Christmas. Once a year there is a summer evening with lanterns, a barbecue and late tee times. It runs by itself, and you can call it off under Events.</p></section>
    <section><h3>The county map</h3><p>Open Club, then the map. It shows the towns, the rival clubs and how far your visitors come. Towns grow by themselves, and those near a well-known club grow faster, which brings more golfers. Better clubs are worth a longer drive. If you like, you can put up posters in a town for a week. Rival clubs only take visitors from you once you have two stars.</p></section>
    <section><h3>Tee times</h3><p>Tee times go out every eight, ten or twelve minutes. Longer gaps mean fewer golfers and shorter queues. People book up to six days ahead. <b>Club</b>, then <b>Tee times</b>, shows who is coming and what they will pay. The starter fits in people who just turn up. More holes mean more groups can be out at once. With three holes or more, societies ask to bring twelve to twenty people for a morning: you can say yes, no, or ask for more.</p></section>
    <section><h3>Out of bounds</h3><p>Golfers keep to their own hole and do not cut a corner over the next one, unless a pond is in the way. On a hole’s page you can also put out stakes: then a ball that ends up on the hole next door costs a shot, for you as well.</p></section>
    <section><h3>Queues and paths</h3><p><b>Club</b>, then <b>Tee times</b>, shows the average wait at each hole. A path from a green to the next tee gets people round sooner. Lay one from a hole’s page, or all of them from <b>Build</b>, <b>Ground</b>, <b>Path</b>.</p></section>
    <section><h3>Cabins</h3><p>From two stars you can build cabins. Guests book up to three weeks ahead, play on both days, and have dinner and breakfast at a proper clubhouse. Tap a cabin to see who is coming and to set the price.</p></section>
    <section><h3>Other clubs, matches and stories</h3><p><b>Events</b> has a league with four clubs nearby. <b>Play</b> has matches against members and the hole of the day. <b>Golfers</b>, then <b>Regulars</b>, has the people who come back and ask favours. Landmarks are with the buildings.</p></section>
    <section><h3>Plans, and where balls land</h3><p>While you place a hole you see its marks, and can save it as a plan to build later. Each hole’s page can show where shots finish on it.</p></section>
    <section><h3>What to do next</h3><p>The strip under the clock names the most useful thing to do. Tap it to see why, to have it done or shown to you, or to ask Morag a question. You can turn it off in the settings.</p></section>
    <section><h3>Swinging a club</h3><p>Press once to start, again to set the power, and a third time as the marker comes back to the line. Wind, slopes and a bad lie all count.</p></section>
    <section><h3>Controls</h3><table><tbody><tr><td>Move</td><td>Drag, or W A S D</td></tr><tr><td>Zoom</td><td>Pinch, wheel, or + and −</td></tr><tr><td>Turn the view</td><td>Q and E, or the round arrows</td></tr><tr><td>Move while painting</td><td>Two fingers, or the right mouse button</td></tr><tr><td>Pause</td><td>Space</td></tr><tr><td>Speed</td><td>1, 2 and 3</td></tr><tr><td>Build, turn a building, undo</td><td>B, R, Ctrl and Z</td></tr></tbody></table></section></div>`, null, 'wide');
  M.settings = function () {
    const s = GT.settings || {}; GT.modal(`<header><h2>Settings</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body">
      <div class="split"><b>Sound</b><span class="seg"><button data-s="sound" data-v="1" aria-pressed="${s.sound !== false}">On</button><button data-s="sound" data-v="" aria-pressed="${s.sound === false}">Off</button></span></div><div><label for="sVol">Volume</label><input id="sVol" type="range" min="0" max="1" step="0.05" value="${s.volume === undefined ? 0.7 : s.volume}"></div>
      <div class="split"><b>Money sign</b><span class="seg">${['$', '£', '€'].map(c => `<button data-s="currency" data-v="${c}" aria-pressed="${GT.currency === c}">${c}</button>`).join('')}</span></div><div class="split"><span><b>Moving clouds and camera glides</b></span><span class="seg"><button data-s="motion" data-v="1" aria-pressed="${s.motion !== false}">On</button><button data-s="motion" data-v="" aria-pressed="${s.motion === false}">Off</button></span></div>
      <div class="split"><span><b>Your swing</b><small class="dim" style="display:block">How fast the marker moves, and how much it forgives.</small></span><span class="seg">${[['easy', 'Easy'], ['normal', 'Normal'], ['tough', 'Tough']].map(q => `<button data-s="swing" data-v="${q[0]}" aria-pressed="${(s.swing || 'normal') === q[0]}">${q[1]}</button>`).join('')}</span></div>
      <div class="split"><span><b>Distances</b></span><span class="seg">${[['yd', 'Yards'], ['m', 'Metres']].map(q => `<button data-s="units" data-v="${q[0]}" aria-pressed="${(s.units || 'yd') === q[0]}">${q[1]}</button>`).join('')}</span></div>
      <div class="split"><span><b>What to do next</b><small class="dim" style="display:block">Kept at the top of the screen. Tap it for help.</small></span><span class="seg"><button data-s="next" data-v="1" aria-pressed="${s.next !== false}">On</button><button data-s="next" data-v="" aria-pressed="${s.next === false}">Off</button></span></div>
      <div class="split"><span><b>Advice from Morag</b><small class="dim" style="display:block">She speaks up when something needs you.</small></span><span class="seg"><button data-s="advice" data-v="1" aria-pressed="${s.advice !== false}">On</button><button data-s="advice" data-v="" aria-pressed="${s.advice === false}">Off</button></span></div>
      <div class="split"><span><b>Picture detail</b><small class="dim" style="display:block">Automatic drops effects only when the game slows down.</small></span><span class="seg">${[['auto', 'Auto'], ['high', 'High'], ['low', 'Low']].map(q => `<button data-s="detail" data-v="${q[0]}" aria-pressed="${(s.detail || 'auto') === q[0]}">${q[1]}</button>`).join('')}</span></div></div>`, box => {
      box.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; const k = b.dataset.s, v = ['currency', 'detail', 'swing', 'units'].includes(k) ? b.dataset.v : !!b.dataset.v; GT.settings[k] = v; if (k === 'currency') GT.currency = v; for (const q of box.querySelectorAll(`[data-s="${k}"]`)) q.setAttribute('aria-pressed', q === b); done(); }); box.querySelector('#sVol').oninput = e => { GT.settings.volume = +e.target.value; done(); };
    }); const done = () => { if (GT.saveSettings) GT.saveSettings(); if (GT.sound && GT.sound.set) GT.sound.set(GT.settings.sound !== false, GT.settings.volume); GT.emit('settings'); };
  };

  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-m]'); if (!b) return; const a = b.dataset.m, v = b.dataset.v; if (GT.sound && GT.sound.start) GT.sound.start(); beep('tap'); const keep = () => { const n = $('nName'); if (n) nu.name = GT.cleanName(n.value).trim() || nu.name; };
    if (a === 'go') return M.load(v); if (a === 'new') return fresh(); if (a === 'saves') return M.saves(); if (a === 'help') return M.help(); if (a === 'daily') return GT.daily.open(); if (a === 'set') return M.settings(); if (a === 'home') return main(); keep(); const y = el.scrollTop;
    if (a === 'pretty') pretty = !pretty; else if (a === 'biome') { nu.biome = v; nu.start = null; } else if (a === 'reroll') { nu.seed = GT.R.int(1, 99999); nu.start = null; } else if (a === 'diff') { nu.diff = +v; nu.mode = 'career'; } else if (a === 'sandbox') nu.mode = 'sandbox'; else if (a === 'nocode') nu.code = null;
    else if (a === 'code') return GT.askText('Paste a course code', '', 90000, t => { try { nu.code = GT.readCode(t.trim()); if (nu.code.club) nu.club = Object.assign({ a: '#0f7c78', b: '#ffd23f', badge: 0 }, nu.code.club); siteKey = ''; form(); } catch (err) { GT.note(err.message, 'bad'); } }, true);
    else if (a === 'start') return start(); form(); el.scrollTop = y;
  });
  el.addEventListener('change', e => { if (e.target.id === 'nSeed') { nu.seed = GT.clamp(Math.round(+e.target.value) || 1, 1, 999999); nu.start = null; e.target.value = nu.seed; preview(); } }); // only the map changes, so whatever was pressed next is still there
  function start() {
    const o = nu, code = o.code; GT.lock = 0; GT.follow = null; const S = GT.newGame({ name: o.name, biome: code ? code.biome : o.biome, seed: o.seed, diff: o.diff, mode: o.mode, me: o.me, club: o.club, start: code ? null : o.start });
    if (code) { code.name = o.name; S.sites[0] = code; if (S.mode === 'career') S.flags.fromCode = true; GT.enter(0); } M.hide(); if (S.mode === 'career' && !code) GT.guide.start(); GT.begin(true); beep('star');
  }
  let t = 0; M.tick = dt => { if (!M.on || (GT.settings && GT.settings.motion === false)) return; t += dt; if (t > 13) { t = 0; aim(); } };
})();
