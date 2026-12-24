/* The page around the course: the bar at the top, the buttons, messages and questions, the mouse, fingers and keys,
 * and the loop that keeps everything moving. Loaded last. */
(function () {
  'use strict';
  const GT = globalThis.GT, $ = id => document.getElementById(id), safe = GT.safe, icon = GT.icon, cv = $('stage'), T = GT.tools, P = GT.panels;
  GT.settings = GT.settings || {}; GT.phone = () => innerWidth <= 760;
  const beep = k => GT.sound && GT.sound.ui && GT.sound.ui(k);
  { const l = (navigator.language || 'en-US').toLowerCase(), home = /-gb$/.test(l) ? '£' : /-(ie|de|fr|es|it|nl|be|at|fi|pt|gr)$/.test(l) || /^(de|fr|es|it|nl|fi|pt|el)$/.test(l) ? '€' : '$'; GT.currency = GT.settings.currency || home; }

  /* ---------- messages and questions ---------- */
  // One message at a time. An answer to something the player did is shown at once. News waits its turn: what is good, bad or wants an answer
  // is shown when there is room, and the rest goes straight to the News page, with a count of what has not been read.
  let toast = null, wait = null, lastNews = -1e9; const QUIET = 25000, STALE = 15000;
  GT.unread = 0;
  function show(text, kind, at, news, go) {
    if (toast) { clearTimeout(toast.end); toast.b.remove(); }
    const b = document.createElement('button'), more = news ? GT.unread - 1 : 0; b.className = `toast ${kind || ''}`; b.innerHTML = `<span>${safe(text)}</span>${more > 0 ? `<i class="more" title="More in News">${more > 9 ? '9+' : '+' + more}</i>` : ''}`;
    b.onclick = () => { close(); if (at && at.place) GT.lookAtPlace(at.place); else if (at) { GT.follow = null; GT.look(at.x, at.y, Math.max(1, GT.view.z), 600); } else if (go) P.open(go.split(':')[0], { tab: go.split(':')[1] }); else if (news) P.open('news'); };
    const close = () => { if (!toast || toast.b !== b) return; clearTimeout(toast.end); toast = null; b.remove(); const n = wait; wait = null; if (n && performance.now() - n.since < STALE) news1(n.n); };
    toast = { b, mine: !news, end: setTimeout(close, news ? 6000 : 4500) }; $('toasts').append(b);
  }
  const news1 = n => { lastNews = performance.now(); show(n.text, n.kind, n.at, true, n.go); };
  GT.note = (text, kind, at) => show(text, kind, at, false);
  GT.on('news', n => {
    if (!GT.S || GT.S.demo) return; if (P.name === 'news') return; GT.unread++; if (GT.play && GT.play.on) return;
    const big = n.kind === 'ask' ? 2 : n.kind === 'good' || n.kind === 'bad' ? 1 : 0, now = performance.now();
    if (!toast) { if (big || now - lastNews > QUIET) news1(n); } else if (big && (!wait || big >= wait.big)) wait = { n, big, since: now };
  });
  GT.on('panel', name => { if (name === 'news') GT.unread = 0; }); GT.on('enter', () => { GT.unread = 0; });
  let shut = null;
  GT.modal = function (html, setup, size) {
    GT.shut(); const m = $('modal'), back = document.activeElement; m.innerHTML = `<div class="box ${size || ''}" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; GT.lock++; const box = m.firstChild;
    shut = () => { shut = null; m.hidden = true; m.innerHTML = ''; GT.lock = Math.max(0, GT.lock - 1); if (back && back.isConnected) back.focus({ preventScroll: true }); }; box.addEventListener('click', e => { if (e.target.closest('[data-x]')) GT.shut(); }); if (setup) setup(box); P.paint(box, GT.modalMugs || []); const f = box.querySelector('input[type=text], textarea, .main, [data-x]'); if (f) f.focus({ preventScroll: true }); return box;
  };
  GT.shut = () => { if (shut) { shut(); if (later.length) setTimeout(next, 0); } };
  // A big moment (a star, a result, the weekly report) waits for the window in front of it instead of replacing it.
  const later = [];
  GT.moment = (html, setup, size) => { later.push({ S: GT.S, html, setup, size }); next(); };
  function next() {
    if (!later.length || !$('modal').hidden) return; if (GT.play && GT.play.on) return void setTimeout(next, 600);
    const q = later.shift(); if (!GT.S || q.S !== GT.S) return next(); GT.modal(q.html, q.setup, q.size);
  }
  $('modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal' && $('modal').querySelector('[data-x]')) GT.shut(); });
  GT.ask = (title, text, yes, fn) => GT.modal(`<header><h2>${safe(title)}</h2></header><div class="body"><p class="lead">${safe(text)}</p></div><div class="foot"><button data-x>Never mind</button><button class="main" data-yes>${safe(yes)}</button></div>`, box => { box.querySelector('[data-yes]').onclick = () => { GT.shut(); fn(); }; });
  GT.askText = (title, value, max, fn, long) => GT.modal(`<header><h2>${safe(title)}</h2></header><div class="body">${long ? '<textarea id="askT" rows="6"></textarea>' : `<input id="askT" type="text" maxlength="${max}" value="${safe(value)}" autocomplete="off">`}</div><div class="foot"><button data-x>Never mind</button><button class="main" data-yes>Done</button></div>`, box => { const go = () => { const v = long ? box.querySelector('#askT').value : GT.cleanName(box.querySelector('#askT').value, max).trim(); if (!v) return; GT.shut(); fn(v); }; box.querySelector('[data-yes]').onclick = go; box.querySelector('#askT').onkeydown = e => { if (e.key === 'Enter' && !long) go(); }; if (!long) setTimeout(() => box.querySelector('#askT').select(), 0); });

  /* ---------- the bar at the top ---------- */
  GT.setSpeed = v => { GT.speed = v; hud(); }; let lastSpeed = 1, skyKey = '', starKey = -1;
  $('tSpeed').innerHTML = [[0, 'pause', 'Pause'], [1, 'one', 'Normal speed'], [2, 'two', 'Twice as fast'], [4, 'four', 'Four times as fast']].map(([v, i, n]) => `<button data-v="${v}" aria-label="${n}" title="${n}">${icon(i)}</button>`).join('');
  $('tSpeed').onclick = e => { const b = e.target.closest('button'); if (b) { beep('tap'); GT.setSpeed(+b.dataset.v); } };
  $('tMenu').innerHTML = icon('menu'); $('tMenu').onclick = () => gameMenu(); $('tClub').onclick = () => { beep('tap'); P.toggle('club'); }; $('tMoney').onclick = () => { beep('tap'); P.toggle('club', { tab: 'money' }); };
  $('tClock').addEventListener('click', e => { if (!e.target.closest('#tSpeed')) forecast(); });
  const text = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
  function hud() {
    const S = GT.S, W = GT.W; if (!S || GT.menu.on) return; text('tName', W.name); if (starKey !== W.stars) { starKey = W.stars; $('tStars').innerHTML = GT.starRow(W.stars); $('tStars').setAttribute('aria-label', GT.plural(W.stars, 'star')); }
    text('tTime', GT.clockText()); text('tDay', `${GT.DAYS[GT.weekday()].slice(0, 3)}, ${GT.SEASONS[GT.season()].toLowerCase()} ${GT.year()}`); const k = GT.sky ? GT.sky.kind : 'sun'; if (k !== skyKey) { skyKey = k; $('tSky').innerHTML = icon(k); $('tSky').setAttribute('aria-label', GT.sky ? GT.sky.text || k : k); }
    text('tSum', GT.free() ? 'Sandbox' : GT.money(S.money, innerWidth < 420)); $('tSum').className = S.money < 0 ? 'down' : ''; const t = Object.values(S.today).reduce((a, v) => a + v, 0); text('tToday', `${t >= 0 ? '+' : ''}${GT.money(t, 1)} today`); $('tToday').className = t < 0 ? 'down' : 'up';
    for (const b of $('tSpeed').children) b.setAttribute('aria-pressed', +b.dataset.v === GT.speed);
  }
  function forecast() { if (!GT.forecast) return; beep('tap'); const L = GT.forecast(5), s = GT.sky; GT.modal(`<header><h2>Weather</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body"><p class="lead">${safe(s.text || '')} ${Math.round(s.temp)} degrees, wind ${Math.round(s.wind)} miles an hour.</p><div class="list">${L.map(d => `<div>${icon(d.kind, 'lg')}<span class="grow"><b>${d.day === GT.S.day ? 'Today' : GT.DAYS[GT.weekday(d.day)]}</b><small>${safe(d.text)}</small></span><b class="num">${Math.round(d.temp)}°</b></div>`).join('')}</div><p class="dim">The forecast is right most of the time.</p></div>`); }

  /* ---------- the buttons at the bottom and the side ---------- */
  const BAR = [['build', 'Build'], ['club', 'Club'], ['golfers', 'Golfers'], ['events', 'Events'], ['play', 'Play']];
  $('bar').innerHTML = BAR.map(([k, n]) => `<button data-b="${k}">${icon(k)}${n}</button>`).join(''); const bar = k => { beep('tap'); if (k === 'build') T.on ? T.close() : T.open(); else { T.close(); P.toggle(k); } marks(); };
  $('bar').onclick = e => { const b = e.target.closest('[data-b]'); if (b) bar(b.dataset.b); };
  const OWN = { golfer: 'golfers', hole: 'build', book: 'club', news: 'club', county: 'club', board: 'club', next: 'club', sites: 'club', building: 'build' };
  const marks = () => { for (const b of $('bar').children) { const k = b.dataset.b; b.setAttribute('aria-pressed', k === 'build' ? T.on : P.name === k || (OWN[P.name] === k && k !== 'build')); } };
  for (const e of ['panel', 'tray', 'job']) GT.on(e, marks);
  let heatOpen = false; const HEAT = [[null, 'Just the course'], ['view', 'How pretty it is'], ['turf', 'Grass health'], ['height', 'Height'], ['busy', 'Where people walk'], ['balls', 'Where balls land']];
  function side() { $('side').innerHTML = `<button data-z="in" aria-label="Zoom in" title="Zoom in">${icon('plus')}</button><button data-z="out" aria-label="Zoom out" title="Zoom out">${icon('minus')}</button><button data-z="l" aria-label="Turn left" title="Turn the view (Q)">${icon('left')}</button><button data-z="r" aria-label="Turn right" title="Turn the view (E)">${icon('right')}</button><span style="position:relative"><button data-z="heat" aria-label="Map colours" title="Map colours" aria-pressed="${!!GT.heat}">${icon('layers')}</button>${heatOpen ? `<span class="pop">${HEAT.map(h => `<button data-h="${h[0] || ''}" aria-pressed="${(GT.heat || null) === h[0]}">${h[1]}</button>`).join('')}</span>` : ''}</span>`; } side();
  // Colour the course by views, grass, height or footfall, with a key to say what the colours mean.
  GT.setHeat = v => { GT.heat = v || null; heatOpen = false; side(); const q = GT.heat && GT.HEATS[GT.heat], k = $('key'); k.hidden = !q; k.className = GT.heat || ''; if (q && q[4]) q[4](k); else k.innerHTML = q ? `<b>${q[0]}</b><button aria-label="Turn the colours off" title="Turn the colours off">${icon('close')}</button><span class="ramp" style="background:linear-gradient(90deg, ${q[3].join(', ')})"></span><span class="ends"><span>${q[1]}</span><span>${q[2]}</span></span>` : ''; T.draw(); };
  $('key').onclick = e => { if (e.target.closest('button')) { beep('tap'); GT.setHeat(null); } }; GT.on('enter', () => GT.setHeat(null));
  $('side').onclick = e => { const b = e.target.closest('button'); if (!b) return; beep('tap'); const z = b.dataset.z, mid = [GT.view.w / 2, GT.view.h / 2]; if (z === 'in') GT.zoomBy(1.35, ...mid); else if (z === 'out') GT.zoomBy(1 / 1.35, ...mid); else if (z === 'l') GT.turn(-1); else if (z === 'r') GT.turn(1); else if (z === 'heat') { heatOpen = !heatOpen; side(); } else if (b.dataset.h !== undefined) GT.setHeat(b.dataset.h); };
  $('tray').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) T.act(b.dataset.act, b.dataset.v); });
  GT.on('job', j => { const el = $('tip'); el.hidden = !j; if (j) { el.innerHTML = `${safe(j.text)} <button class="small" style="margin-left:10px">Cancel</button>`; el.style.pointerEvents = 'auto'; el.querySelector('button').onclick = () => T.stop(); } });

  /* ---------- the game menu ---------- */
  function gameMenu() {
    beep('tap'); GT.modal(`<header><h2>${safe(GT.S.name)}</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body"><p class="dim">${GT.dateText()}. ${GT.S.mode === 'sandbox' ? 'Sandbox' : GT.DIFFS[GT.S.diff].name}.</p><div style="display:grid;gap:8px"><button class="main" data-x>Back to the club</button><button data-k="save">Save now</button><button data-k="share">Share this course</button><button data-k="help">How to play</button><button data-k="set">Settings</button><button data-k="quit">Save and leave</button></div></div>`, box => box.addEventListener('click', async e => {
      const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; GT.shut(); if (k === 'help') GT.menu.help(); else if (k === 'set') GT.menu.settings(); else if (k === 'share') share(); else { const ok = await save(); if (k === 'quit') GT.menu.show(); else if (ok) GT.note('Saved.', 'good'); }
    }));
  }
  async function save() { try { if (GT.saves) await GT.saves.put(); return true; } catch (e) { console.error(e); GT.note((e && e.message) || 'It could not be saved.', 'bad'); return false; } }
  function share() { let code = ''; try { code = GT.shareCode(GT.W); } catch (e) { console.error(e); return GT.note('That course could not be turned into a code.', 'bad'); } GT.modal(`<header><h2>Share this course</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body"><p class="lead">Send this code to a friend. They can paste it when they start a new club, then play your holes or build on them.</p><textarea id="codeT" rows="7" readonly></textarea><p class="dim">It holds the land, holes and buildings. Money, members and staff stay with you.</p></div><div class="foot"><button class="main" data-copy>Copy the code</button></div>`, box => { const t = box.querySelector('#codeT'); t.value = code; t.onclick = () => t.select(); const b = box.querySelector('[data-copy]'); b.onclick = async () => { try { await navigator.clipboard.writeText(code); b.textContent = 'Copied'; } catch (e) { t.select(); try { document.execCommand('copy'); b.textContent = 'Copied'; } catch (x) { b.textContent = 'Press and hold the code to copy it'; } } }; }); }

  /* ---------- big moments ---------- */
  GT.on('report', r => { if (GT.S.demo || GT.S.flags.broke || (GT.play && GT.play.on)) return; report(r); });
  function report(r) {
    const C = GT.CATS, keys = Object.keys(C).filter(k => r.cats[k]), inn = keys.filter(k => r.cats[k] > 0).sort((a, b) => r.cats[b] - r.cats[a]), out = keys.filter(k => r.cats[k] < 0).sort((a, b) => r.cats[a] - r.cats[b]), tr = k => `<tr><td>${C[k]}</td><td class="n">${GT.money(Math.abs(r.cats[k]))}</td></tr>`, sum = L => GT.money(Math.abs(L.reduce((a, k) => a + r.cats[k], 0)));
    GT.moment(`<header><h2>${GT.SEASONS[r.week % 4]}, year ${Math.floor(r.week / 4) + 1}</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body"><div class="big"><div><b class="${r.net < 0 ? 'down' : 'up'}">${GT.money(r.net, 1)}</b><span>${r.net < 0 ? 'lost this week' : 'made this week'}</span></div><div><b>${r.visitors}</b><span>visitors</span></div><div><b>${Math.round(r.mood || 0)}</b><span>average mood out of 100</span></div></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:18px"><table><thead><tr><th>Money in</th><th class="n">${sum(inn)}</th></tr></thead><tbody>${inn.map(tr).join('')}</tbody></table><table><thead><tr><th>Money out</th><th class="n">${sum(out)}</th></tr></thead><tbody>${out.map(tr).join('')}</tbody></table></div>
      ${(r.loved || []).length ? `<section><h3>They liked</h3>${r.loved.slice(0, 3).map(t => `<div class="need"><b class="up" style="width:22px;text-align:center">+</b><span>${safe(t)}</span></div>`).join('')}</section>` : ''}${(r.moaned || []).length ? `<section><h3>They grumbled about</h3>${r.moaned.slice(0, 3).map(t => `<div class="need"><b class="down" style="width:22px;text-align:center">−</b><span>${safe(t)}</span></div>`).join('')}</section>` : ''}${r.booked ? `<section><h3>Next week so far</h3><p>${GT.money(r.booked)} in green fees is already booked, by ${GT.plural(r.groups, 'group')}. ${r.likely > r.booked * 1.1 ? `About ${GT.money(r.likely)} is likely in all.` : ''}</p></section>` : ''}</div><div class="foot"><button class="main" data-x>On to next week</button></div>`, null, 'wide');
  }
  GT.on('star', d => { if (GT.S.demo) return; beep('star'); setTimeout(() => GT.moment(`<header><h2>${['', '', 'Two', 'Three', 'Four', 'Five'][d.stars]} stars</h2></header><div class="body" style="justify-items:center;text-align:center"><div style="display:flex">${GT.starRow(d.stars).replace(/class="ic /g, 'style="width:56px;height:56px" class="ic ')}</div><p class="lead">${['', '', 'The man from the guide came, ate two sausage rolls and wrote something down. You can now build a driving range, a pro shop and crazy golf, and people can become members.', 'Word is getting round. Golf schools, halfway houses and other people’s land are now within reach.', 'Serious golfers have started to mention you in lowered voices. The grand clubhouse is yours to build.', 'There are only a handful of clubs like this. The committee that runs the major would like a word.'][d.stars]}</p></div><div class="foot"><button class="main" data-x>Onwards</button></div>`), 600); });
  GT.on('broke', broke); GT.on('enter', () => { if (GT.S.flags.broke && GT.S.money < 0) broke(); });
  function broke() { if (GT.S.demo) return; GT.moment(`<header><h2>The bank has the keys</h2></header><div class="body"><p class="lead">A week without money and nobody left to lend you any. ${safe(GT.S.name)} lasted until ${GT.dateText()} with ${GT.plural(GT.W.stars, 'star')}. Morag has kept the good mower.</p></div><div class="foot">${GT.canSell() ? '' : '<button class="main" data-afresh>Start afresh somewhere else</button>'}<button class="${GT.canSell() ? 'main' : ''}" data-end>Back to the start</button></div>`, box => { const f = box.querySelector('[data-afresh]'); if (f) f.onclick = () => { later.length = 0; GT.shut(); GT.sellUp(); }; box.querySelector('[data-end]').onclick = async () => { const id = GT.S.id; later.length = 0; GT.shut(); GT.S.demo = true; try { await GT.saves.drop(id); } catch (e) { console.error(e); } GT.S = null; GT.menu.show(); }; }); }
  GT.on('event', d => {
    if (!d || GT.S.demo) return; const E = d.e || GT.W.event; if (d.state === 'live') { if (E && E.me && E.how === 'auto') GT.note(`${GT.S.me.name} is playing. The leaderboard is under Events.`, 'good'); else if (E && E.me) teeTime(E); }
    if (d.state === 'done' && E) { const rows = GT.board(GT.W); beep('star'); GT.moment(`<header><h2>${safe(E.name)}</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body"><p class="lead"><b>${safe(rows[0] ? rows[0].name : 'Nobody')}</b> ${rows[0] && rows[0].you ? 'is the champion. That is you.' : 'is the champion.'}</p>${GT.boardTable(rows, 8)}</div><div class="foot"><button class="main" data-x>Well played</button></div>`); }
    if (d.state === 'world') setTimeout(() => GT.moment(`<header><h2>The best golf club in the world</h2></header><div class="body"><div style="display:flex;justify-content:center">${GT.starRow(5).replace(/class="ic /g, 'style="width:52px;height:52px" class="ic ')}</div><p class="lead">Four days, ${(E.crowd || 0).toLocaleString('en-US')} people, and a mark of ${E.mark} out of 100. It took you ${GT.plural(GT.year(), 'year')} from a shed and a field.</p><p>Morag has taken off the tie. She says the greens need a rest and so do you, but the gate opens at six.</p></div><div class="foot"><button class="main" data-x>Back to work</button></div>`), 900);
    if (d.state === 'won') setTimeout(() => GT.moment(`<header><h2>You hosted the major</h2></header><div class="body"><div style="display:flex;justify-content:center">${GT.starRow(5).replace(/class="ic /g, 'style="width:52px;height:52px" class="ic ')}</div><p class="lead">From a shed and a field to the biggest week in golf, in ${GT.plural(GT.year(), 'year')}. The grandstands are down, the champion has gone home and somebody has already asked where the toilets are.</p><p>There is one thing bigger. The world championship goes to whoever asks nicely and has the seats. Look under Events.</p></div><div class="foot"><button class="main" data-x>Back to work</button></div>`), 900);
  });
  function teeTime(E) {
    const day = GT.S.day - E.day, per = Math.ceil(E.holes.length / (E.days || 1)), all = E.holes.slice(day * per, (day + 1) * per).map(id => GT.W.holes.find(h => h.id === id)).filter(Boolean), L0 = all.length ? all : GT.openHoles(GT.W), last = E.how === 'last' && day === (E.days || 1) - 1 && L0.length > 3, L = last ? L0.slice(-3) : L0;
    if (E.how === 'last' && day < (E.days || 1) - 1) return GT.note(`${GT.S.me.name} plays today without you. You take over for the last three holes tomorrow.`, 'info');
    GT.moment(`<header><h2>Your tee time</h2></header><div class="body"><p class="lead">${safe(E.name)} starts now and your name is on the board. ${last ? `${safe(GT.S.me.name)} has played all but three, and the last three are yours.` : `${GT.plural(L.length, 'hole')}, ${E.field.length} players.`}</p></div><div class="foot"><button data-auto>Let my golfer play</button><button class="main" data-go>To the ${last ? 'finish' : 'first tee'}</button></div>`, box => {
      box.querySelector('[data-go]').onclick = () => { GT.shut(); P.close(); T.close(); GT.play.start({ holes: L, event: true }); }; box.querySelector('[data-auto]').onclick = () => { GT.shut(); if (GT.finishEvent) GT.finishEvent(); else GT.enterEvent(false); };
    });
  }

  /* ---------- fingers and mouse ---------- */
  const down = new Map(); let mode = null, start = null, moved = 0, held = null, glide = { x: 0, y: 0 }, lastMove = 0, pinch = null;
  const ground = e => { const p = GT.fromScreen(e.clientX, e.clientY); return p ? { x: p.x, y: p.y, touch: e.pointerType !== 'mouse', sx: e.clientX, sy: e.clientY } : null; }, playing = () => (GT.play && GT.play.on) || GT.menu.on;
  cv.addEventListener('pointerdown', e => {
    if (playing()) return; cv.setPointerCapture(e.pointerId); down.set(e.pointerId, { x: e.clientX, y: e.clientY }); glide = { x: 0, y: 0 }; heatOpen && (heatOpen = false, side());
    if (down.size === 2) { if (mode === 'tool') T.abort(); mode = 'pinch'; const [a, b] = [...down.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; moved = 99; return; }
    start = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button }; moved = 0; mode = e.button === 0 && T.wants() && !keys.has(' ') && T.down(ground(e)) ? 'tool' : 'pan'; cv.classList.toggle('drag', mode === 'pan' && e.button !== 0);
  });
  cv.addEventListener('pointermove', e => {
    if (playing()) return; const q = down.get(e.pointerId); if (!q) { if (e.pointerType === 'mouse' && T.wants()) T.hover(ground(e)); else if (e.pointerType === 'mouse') cv.classList.toggle('point', !!GT.pickAt(e.clientX, e.clientY)); return; } const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (mode === 'pinch' && down.size >= 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; GT.panBy(x - pinch.x, y - pinch.y); if (pinch.d > 10) GT.zoomBy(d / pinch.d, x, y); pinch = { d, x, y }; GT.follow = null; return; }
    moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y)); if (mode === 'tool') { held = { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType }; T.move(ground(e)); return; } if (mode === 'pan' && moved > (e.pointerType === 'mouse' ? 4 : 9)) { GT.follow = null; cv.classList.add('drag'); GT.panBy(dx, dy); const now = performance.now(), dt = Math.max(8, now - lastMove); glide = { x: glide.x * 0.6 + dx / dt * 0.4, y: glide.y * 0.6 + dy / dt * 0.4 }; lastMove = now; }
  });
  const lift = e => {
    if (!down.has(e.pointerId)) return; down.delete(e.pointerId); cv.classList.remove('drag'); if (mode === 'pinch') { if (!down.size) mode = null; return; } const tool = mode === 'tool'; mode = null; if (playing()) return;
    if (tool) { T.up(); if (moved < 9 && e.type === 'pointerup' && T.tab === 'house') T.click(ground(e)); return; } if (e.type !== 'pointerup') return; if (moved > 9 || start.button !== 0) { if (performance.now() - lastMove > 60) glide = { x: 0, y: 0 }; return; } glide = { x: 0, y: 0 };
    if (T.wants()) { const p = ground(e); if (T.click(p)) return; } pick(e.clientX, e.clientY);
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && T.wants() && !down.size) T.hover(null); });
  cv.addEventListener('wheel', e => { if (playing() && !GT.play.on) return; e.preventDefault(); GT.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014)), e.clientX, e.clientY); }, { passive: false });
  const BEASTS = { rabbit: 'A rabbit. It lives here and does not play.', deer: 'A deer, looking down its nose at your fairways.', duck: 'A duck. Owns the pond, as far as it is concerned.', squirrel: 'A squirrel, burying something it will never find.', gull: 'A gull with its eye on somebody’s sandwich.', sheep: 'A sheep. The original greenkeeper.', lizard: 'A lizard, enjoying the bunker more than anyone.', roadrunner: 'A roadrunner. Gone before you finish reading this.', hare: 'A hare. Like a rabbit, but with somewhere to be.', goat: 'A goat, standing somewhere it should not be able to.', marmot: 'A marmot. It whistles at bad shots.', gopher: 'The gopher. You have a feeling this is personal.', goose: 'A goose. Do not make eye contact.' };
  function pick(x, y) {
    const at = GT.placeUnder && GT.placeUnder(x, y); if (at) { beep('tap'); if (at === 'me') GT.comeHome(900); else P.open('county', { sel: at }); return; }
    const q = GT.pickAt(x, y); if (!q) { if (GT.phone() && P.name) P.close(); return; } beep('tap'); if (q.golfer) { if (q.golfer.kind === 'you') return; P.open('golfer', { id: q.golfer.id, name: q.golfer.name }); } else if (q.build) P.open('building', { id: q.build.id }); else if (q.hole) P.open('hole', { id: q.hole.id }); else if (q.crew) P.open('club', { tab: q.crew.kind === 'pro' ? 'pros' : 'staff' }); else if (q.beast) GT.note(BEASTS[q.beast.kind] || 'An animal of some sort.'); }

  /* ---------- keys ---------- */
  const keys = new Set(), typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range';
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('modal').hidden) { if ($('modal').querySelector('[data-x]')) GT.shut(); return; } if (playing()) return; if (T.cancel()) return; if (P.name) P.close(); return; } if (typing(e) || playing() || !$('modal').hidden || !GT.S) return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); const l = GT.undo(); GT.note(l ? `Undone: ${l.toLowerCase()}.` : 'Nothing to undo.'); T.draw(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; keys.add(k);
    if (k === ' ') { if (e.target.tagName === 'BUTTON') e.target.blur(); e.preventDefault(); if (e.repeat) return; if (GT.speed) { lastSpeed = GT.speed; GT.setSpeed(0); } else GT.setSpeed(lastSpeed || 1); } else if (e.repeat) return; else if (k === '1' || k === '2' || k === '3') GT.setSpeed([1, 2, 4][+k - 1]); else if (k === 'q') GT.turn(-1); else if (k === 'e') GT.turn(1); else if (k === 'r') T.rotate(); else if (k === 'v') GT.setHeat(GT.heat === 'view' ? null : 'view'); else if (k === 'b') bar('build'); else if (k === 'c') bar('club'); else if (k === 'g') bar('golfers'); else if (k === 't') bar('events'); else if (k === 'p') bar('play');
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
  // Carrying a hole or a building to the edge of the screen brings more of the map in from that side.
  function follow(dt) {
    const F = mode === 'tool' && held && T.carrying(); if (!F) { held = null; return; } const rim = Math.min(56, (F.r - F.l) * 0.16), push = (v, lo, hi) => v < lo + rim ? Math.min(1, (lo + rim - v) / rim) : v > hi - rim ? -Math.min(1, (v - hi + rim) / rim) : 0;
    const x = push(held.clientX, F.l, F.r), y = push(held.clientY, F.t, F.b); if (!x && !y) return; GT.follow = null; GT.panBy(x * 520 * dt, y * 520 * dt); T.move(ground(held));
  }
  $('home').innerHTML = icon('house') + 'Back to your course'; $('home').onclick = () => { beep('tap'); GT.comeHome(900); };
  // It stays above whoever is talking at the bottom of a phone.
  const homing = () => { const on = GT.awayFromHome() && !(GT.phone() && P.name) && !T.on, b = $('home'); if (b.hidden === on) b.hidden = !on; if (!on) return; const q = GT.phone() && !$('coach').hidden ? $('coach').getBoundingClientRect() : null, up = q && q.height ? `${Math.round(innerHeight - q.top + 10)}px` : ''; if (b.style.bottom !== up) b.style.bottom = up; };
  const drive = dt => { follow(dt); homing();  const v = 760 * dt; let x = 0, y = 0; if (keys.has('a') || keys.has('arrowleft')) x += v; if (keys.has('d') || keys.has('arrowright')) x -= v; if (keys.has('w') || keys.has('arrowup')) y += v; if (keys.has('s') || keys.has('arrowdown')) y -= v; if (x || y) { GT.follow = null; GT.panBy(x, y); } if (keys.has('+') || keys.has('=')) GT.zoomBy(1 + dt * 1.500, GT.view.w / 2, GT.view.h / 2); if (keys.has('-')) GT.zoomBy(1 - dt * 1.500, GT.view.w / 2, GT.view.h / 2); if (mode !== 'pan' && Math.hypot(glide.x, glide.y) > 0.02) { GT.panBy(glide.x * dt * 1000, glide.y * dt * 1000); const f = Math.exp(-dt * 5); glide.x *= f; glide.y *= f; } };

  /* ---------- starting and running ---------- */
  GT.on('play', d => { const on = d && d.on; $('hud').hidden = !!on || GT.menu.on; if (on) { P.close(); GT.guide.hide(); } });
  GT.begin = function (fresh) { const W = GT.W; wait = null; if (toast) { clearTimeout(toast.end); toast.b.remove(); toast = null; } GT.setSpeed(1); starKey = -1; skyKey = ''; hud(); marks(); const c = W.builds[0] || { x: W.gate.x, y: 80 }; GT.look(c.x + 2, c.y - 6, GT.phone() ? 0.75 : 1, 0); if (fresh) save(); if (!fresh) GT.guide.resume(); };
  const size = () => GT.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2)); addEventListener('resize', () => { size(); T.draw(); });
  let last = 0, hudT = 0, panT = 0, bad = 0;
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    try { if (!playing()) { drive(dt); T.tick(dt); } GT.menu.tick(dt); GT.advance(dt * GT.speed); GT.judge(dt); GT.render(now, dt); if (now - hudT > 200) { GT.guide.tick((now - hudT) / 1000); hudT = now; hud(); } if (now - panT > 500) { panT = now; P.refresh(); } } catch (e) { if (bad++ < 5) console.error(e); }
  }
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  addEventListener('pointerdown', () => { if (GT.sound && GT.sound.start) { GT.sound.start(); GT.sound.set && GT.sound.set(GT.settings.sound !== false, GT.settings.volume === undefined ? 0.7 : GT.settings.volume); } }, { once: true });
  GT.setCanvas(cv); size(); GT.menu.show(); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (GT.S) T.draw(); });
})();
