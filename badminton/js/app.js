/* The screens, the tournament and the loop that ties everything together. */
{
  const BM = globalThis.BM, $ = id => document.getElementById(id), KEY = 'animal-smash';
  const views = ['home', 'draw', 'end', 'hud'], snd = BM.sound;

  /* --- what is remembered on this phone --- */
  const kept = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const me = { animal: 'fox', pick: 0, trophies: [[], [], []], cup: null, match: null, quiet: false, learnt: {}, ...kept };
  if (!BM.ANIMALS[me.animal]) me.animal = 'fox';
  if (!(me.controls >= 2)) me.learnt = {}; // hitting changed from taps to swipes, so show the tips again
  if (me.controls !== 3) { me.controls = 3; delete me.learnt.serve; } // and then swiping down got its own serve
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch {} };
  const open = c => c === 0 || me.trophies[c - 1].length > 0;

  let show, match = null, running = false, view = '', freeze = 0, last = 0;
  const go = name => { view = name; views.forEach(v => { $(v).hidden = v !== name; }); fit(); };
  const fit = () => {
    if (!show) return; const wide = innerWidth > innerHeight, p = $(view === 'end' ? 'endPanel' : 'homePanel'), r = view === 'home' || view === 'end' ? p.getBoundingClientRect() : { height: 0, width: 0 };
    show.resize({ below: wide ? 0 : r.height, right: wide ? r.width : 0 });
  };

  /* --- start screen --- */
  const LABELS = { speed: 'Speed', power: 'Power', jump: 'Jump', control: 'Control', stamina: 'Stamina' };
  const scene = () => { const t = me.cup, c = t ? t.cup : me.pick; show.arena.dress(c, undefined, BM.venue(c, t ? t.round : 0)); }; // the start screen shows where you play next
  const home = () => {
    match = null; running = false; const t = me.cup; scene(); show.pose(me.animal);
    $('pick').innerHTML = Object.keys(BM.ANIMALS).map(id => `<button data-id="${id}" aria-label="${BM.ANIMALS[id].name}"><img src="${show.faces[id]}" alt=""></button>`).join('');
    $('go').dataset.sure = ''; tell(); go('home');
  };
  const tell = () => {
    const a = BM.ANIMALS[me.animal], t = me.cup; $('aName').textContent = a.name; const s = BM.SPECIALS[me.animal]; $('aLine').innerHTML = `<b>${s.name}.</b> ${s.line}`;
    if (!$('aStats').children.length) $('aStats').innerHTML = Object.keys(LABELS).map(k => `<div><dt>${LABELS[k]}</dt><dd><i id="st-${k}"></i></dd></div>`).join('');
    for (const k in LABELS) { $('st-' + k).style.width = a[k] * 100 + '%'; $('st-' + k).parentElement.setAttribute('aria-label', Math.round(a[k] * 10) + ' out of 10'); }
    for (const b of $('pick').children) b.setAttribute('aria-pressed', b.dataset.id === me.animal);
    if (!open(me.pick)) me.pick = 0;
    $('cups').innerHTML = BM.CUPS.map((c, i) => `<button data-cup="${i}" aria-pressed="${i === me.pick}" ${open(i) ? '' : 'disabled'}><img src="${show.faces[c.id]}" alt=""><span>${c.name.split(' ')[0]}<small>${me.trophies[i].length ? 'Won' : open(i) ? 'Open' : 'Locked'}</small></span></button>`).join('');
    const start = `Start the ${BM.CUPS[me.pick].name}`;
    $('go').textContent = t ? `Continue: ${BM.ANIMALS[t.you].name}, ${BM.ROUNDS[t.round].toLowerCase()}` : start;
    $('fresh').hidden = !t; $('fresh').textContent = $('fresh').dataset.sure ? 'End the old cup?' : 'New cup'; $('quiet').setAttribute('aria-pressed', me.quiet);
  };
  const begin = () => { me.cup = BM.Cup.draw(me.animal, me.pick, Date.now()); me.match = null; save(); snd.tune([0, 4, 7]); bracket(); };

  /* --- the draw: four at the top, four at the bottom, meeting at the trophy --- */
  const X = [[12.5, 37.5, 62.5, 87.5], [25, 75], [50]], Y = [[8, 23, 36], [90, 75, 62]];
  const spot = (round, i) => { const half = 4 >> round, low = i >= half; return [round === 2 ? 50 : X[round][i % half], Y[low ? 1 : 0][round]]; };
  const bracket = () => {
    match = null; running = false; const t = me.cup, cup = BM.CUPS[t.cup], foe = BM.Cup.foe(t), seats = [], lines = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8 >> r; i++) {
      const id = t.rounds[r]?.[i], [x, y] = spot(r, i), s = t.scores[r]?.[i >> 1], through = s && s[i & 1] > s[(i & 1) ^ 1];
      seats.push(`<div class="seat ${id ? '' : 'none'} ${s && !through ? 'out' : ''} ${id === t.you ? 'me' : ''} ${r === t.round && id === foe ? 'rival' : ''}" style="left:${x}%;top:${y}%;--s:${r ? 'min(68px,17vw,9.5vh)' : 'min(60px,16vw,9vh)'}">${id ? `<img src="${show.faces[id]}" alt="${BM.ANIMALS[id].name}">` : ''}${s ? `<span>${s[i & 1]}</span>` : ''}</div>`);
      if (r < 2) { const [nx, ny] = spot(r + 1, i >> 1), my = (y + ny) / 2; lines[through ? 'push' : 'unshift'](`<path class="${through ? 'won' : ''}" d="M${x} ${y}V${my}H${nx}V${ny}"/>`); }
    }
    $('bracket').innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>${seats.join('')}<img class="prize" src="${show.faces[cup.id]}" alt="${cup.name}">`;
    const d = BM.difficulty(t.cup, t.round), again = me.match && me.match.score; $('dCup').textContent = cup.name;
    $('dNext').textContent = `${BM.ROUNDS[t.round]}: ${BM.ANIMALS[t.you].name} v ${BM.ANIMALS[foe].name}`;
    const where = BM.VENUES[BM.venue(t.cup, t.round)]; $('dWhere').textContent = `${where.name}. ${where.line}.`;
    $('dHard').innerHTML = `<i style="width:${10 + d * 90}%"></i>`; $('dHard').setAttribute('aria-label', `Difficulty ${Math.round(1 + d * 9)} out of 10`);
    $('play').textContent = again ? `Carry on at ${again[0]}–${again[1]}` : t.tries ? 'Try again' : 'Play'; go('draw');
  };

  /* --- a match --- */
  const play = () => {
    const t = me.cup, was = me.match, venue = BM.venue(t.cup, t.round), place = BM.VENUES[venue]; show.arena.dress(t.cup, `${BM.CUPS[t.cup].name}: ${BM.ROUNDS[t.round].toLowerCase()}`, venue);
    match = new BM.Match({ ...(was || {}), you: t.you, foe: BM.Cup.foe(t), level: BM.difficulty(t.cup, t.round), venue }); match.events.length = 0;
    $('hYou').src = show.faces[t.you]; $('hFoe').src = show.faces[BM.Cup.foe(t)]; $('hRound').textContent = BM.ROUNDS[t.round]; $('tip').textContent = ''; $('word').className = $('word2').className = 'word'; $('shout').className = ''; $('star').lastChild.textContent = BM.SPECIALS[t.you].name; $('star').setAttribute('aria-label', BM.SPECIALS[t.you].name); $('mFoe').hidden = !match.level.special; blows(); meters();
    show.start(match); score(); go('hud'); running = true; freeze = 0; shout(venue === 'hall' ? BM.ROUNDS[t.round] : place.name, venue === 'hall' ? `First to ${BM.TO}, two clear` : place.line); snd.crowd(0.6);
  };
  const score = () => { $('sYou').textContent = match.score[0]; $('sFoe').textContent = match.score[1]; document.querySelector('.you').classList.toggle('serving', match.server === 0); document.querySelector('.foe').classList.toggle('serving', match.server === 1); };
  const play1 = (el, cls = 'on') => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  const shout = (big, small = '') => { const s = $('shout'); s.textContent = big; if (small) { const e = document.createElement('small'); e.textContent = small; s.append(e); } play1(s); };
  const word = (text, good, who = 0) => { const p = match.players[who], g = show.glass(p.x, p.y + 2.7, p.z), w = $(who ? 'word2' : 'word'); w.textContent = text; w.style.color = good ? '#ffd23f' : '#fff3df'; w.style.left = Math.max(50, Math.min(innerWidth - 50, g.x)) + 'px'; w.style.top = g.y + 'px'; play1(w); };
  const ARROW = '<svg viewBox="0 0 30 14" aria-hidden="true"><path d="M2 7h23M19 2l6 5-6 5" fill="none" stroke="#ffd23f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const blows = () => { const w = match.air.wind, el = $('wind'); el.hidden = !w; if (!w) return; const strong = Math.min(3, Math.ceil((Math.abs(w) - 0.3) / 0.27)); el.className = w < 0 ? 'left' : ''; el.innerHTML = 'Wind ' + ARROW.repeat(Math.max(1, strong)); el.setAttribute('aria-label', `Wind to the ${w < 0 ? 'left' : 'right'}, ${['light', 'fresh', 'strong'][Math.max(1, strong) - 1]}`); };
  let shown = ''; // the star and the bar under the other score, touched only when they change
  const meters = () => {
    const [you, foe] = match.players, lasts = BM.SPECIALS[you.animal].lasts, fill = you.timed ? you.left / lasts : you.armed ? 1 : you.meter, ready = you.meter >= 1, on = !!(you.armed || you.timed), theirs = foe.armed || foe.timed ? 1 : foe.meter, now = [fill.toFixed(2), ready, on, theirs.toFixed(2)].join();
    if (now === shown) return; shown = now; const s = $('star'); s.style.setProperty('--full', fill); s.className = ready ? 'ready' : on ? 'on' : ''; $('mFoe').style.width = theirs * 100 + '%'; $('mFoe').className = theirs >= 1 ? 'full' : '';
    if (ready && !meters.was) snd.full(); meters.was = ready;
  };
  const special = () => { const p = match.players[0]; if (p.meter < 1) { if (!p.armed && !p.timed) { note('Keep hitting to fill the star', 1.6); } } else if (match.special(p)) learn('special'); };
  const learn = k => { me.learnt[k] = (me.learnt[k] || 0) + 1; }, knows = (k, n) => (me.learnt[k] || 0) >= n;

  const WHY = { ace: ['Ace!', 'Serve not returned'], smash: ['Smash!', 'Nothing they could do'], winner: ['Point!', 'It landed in'], net: ['Net', ''], out: ['Out', ''], short: ['Too low', 'It did not get over the net'], fault: ['Fault', 'The serve missed the box'] };
  const react = e => {
    const mine = e.who === 0;
    if (e.type === 'hit') {
      snd.hit(e.kind, e.q); show.contact(e); if (e.kind === 'smash') { freeze = 0.07; show.arena.cheer = Math.max(show.arena.cheer, 0.3); }
      if (mine && e.kind === 'serve') learn('serve'); else if (mine) { learn('hit'); if (e.to) show.showAim(Math.max(-2.59, Math.min(2.59, e.to.x)), Math.max(-6.7, e.to.z)); if (e.kind === 'drop' || e.kind === 'net') learn('drop'); if (e.kind === 'smash') { learn('smash'); word(`${e.kmh} km/h`, true); } else word(e.word, e.q > 0.9); }
    } else if (e.type === 'special') { snd.charge(mine); if (BM.SPECIALS[e.animal].lasts) snd.unleash(e.animal); word(`${BM.SPECIALS[e.animal].name}!`, true, e.who); }
    else if (e.type === 'move') { snd.unleash(e.animal); show.unleash(e); show.arena.cheer = Math.max(show.arena.cheer, 0.4); }
    else if (e.type === 'serve') blows();
    else if (e.type === 'bump') { snd.bump(e.hard); show.crash(e); if (e.hard) { word('Crash!', false, e.who); show.arena.cheer = Math.max(show.arena.cheer, 0.3); } if (mine && !knows('bump', 3)) { learn('bump'); note('Mind the barriers!'); } }
    else if (e.type === 'miss') { snd.whoosh(); if (mine) word('Too early', false); }
    else if (e.type === 'jump') { snd.jump(); if (mine) learn('jump'); }
    else if (e.type === 'net') { snd.net(); show.netHit = show.time; }
    else if (e.type === 'point') {
      snd.floor(); score(); const [big, small] = WHY[e.why], own = e.by === e.who;
      if (own) shout(mine ? big : e.why === 'winner' ? `${BM.ANIMALS[match.players[1].animal].name}'s point` : big, mine ? e.hits > 12 ? `${e.hits} shots in that rally` : small : 'It landed in on your side');
      else shout(big, mine ? 'Your point' : small || `${BM.ANIMALS[match.players[1].animal].name}'s point`);
      show.arena.cheer = Math.max(show.arena.cheer, mine ? 0.9 : 0.35); snd.crowd(mine ? 0.5 + Math.min(0.5, e.hits / 20) : 0); if (mine) snd.tune([7, 12], 0.09);
      me.match = e.over ? null : match.save(); save();
    } else if (e.type === 'over') setTimeout(() => finish(e.who === 0), 1500);
  };

  /* Short prompts until each thing has been done a few times. */
  const tips = () => {
    const m = match, you = m.players[0], k = m.mark, el = $('tip'); let say = '';
    if (you.energy < 0.6 && m.state === 'rally' && !knows('tired', 3) && show.weary !== m.began) { show.weary = m.began; learn('tired'); note('Tired! You run slower now', 2.6); }
    if (show.time < nudge) say = hint;
    else if (m.state === 'serve' && m.server === 0 && m.ready) say = knows('serve', 4) ? m.time - m.since > 2.5 ? 'Swipe to serve' : '' : 'Swipe up: long serve. Down: short';
    else if (m.state === 'rally' && k && m.shuttle.last === 1) {
      const there = Math.hypot(you.x - k.x, you.z - k.z) < 0.6, left = k.at - m.time, high = k.t > 0.9 && k.y > 1.9;
      if (k.out && m.level.d < 0.5) say = 'Going out: leave it!';
      else if (knows('hit', 5) && !knows('special', 2) && you.meter >= 1) say = `Tap the star: ${BM.SPECIALS[you.animal].name}`;
      else if (!knows('run', 4) && !there) say = 'Tap the yellow ring to run there';
      else if (!knows('hit', 5) && there) say = left < 0.25 ? 'Now! Swipe' : 'When the ring closes, swipe to hit';
      else if (knows('hit', 5) && !knows('smash', 3) && high) say = 'Swipe up just before the ring closes to smash';
      else if (knows('smash', 3) && !knows('drop', 2) && Math.abs(m.players[1].z) > 3.6) say = 'Swipe down for a soft drop at the net';
    }
    if (el.textContent !== say) el.textContent = say;
  };

  const finish = won => {
    if (!match) return; const t = me.cup, m = match, [a, b] = m.score, foe = BM.ANIMALS[BM.Cup.foe(t)].name, final = t.round === 2, cup = BM.CUPS[t.cup]; running = false; me.match = null;
    const facts = [['Longest rally', `${m.stats.longest} shots`], ['Your smash winners', m.stats.smashes[0]], ['Your fastest smash', m.stats.fastest[0] ? `${m.stats.fastest[0]} km/h` : 'None yet']];
    $('eStats').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    if (won) BM.Cup.won(t, a, b); else BM.Cup.lost(t);
    if (won && final) {
      const first = !me.trophies[t.cup].length, more = t.cup < 2; if (!me.trophies[t.cup].includes(t.you)) me.trophies[t.cup].push(t.you); me.cup = null; if (more) me.pick = t.cup + 1;
      $('eTitle').textContent = `${cup.name} won!`; $('eText').textContent = `${BM.ANIMALS[t.you].name} beat ${foe} ${a}–${b} in the final.` + (more ? first ? ` The ${BM.CUPS[t.cup + 1].name} is open.` : '' : ' There is no harder cup than this one.');
      $('eGo').textContent = more ? `On to the ${BM.CUPS[t.cup + 1].name}` : 'Start screen'; $('eGo').onclick = home; $('eHome').hidden = true; show.podium(t.you, t.cup); snd.tune([0, 4, 7, 12, 7, 12, 16], 0.13); snd.crowd(1);
    } else {
      $('eTitle').textContent = won ? `You win ${a}–${b}` : `${foe} wins ${b}–${a}`; $('eText').textContent = won ? `Through to the ${BM.ROUNDS[t.round].toLowerCase()}. It gets harder from here.` : `You are still in the cup. Play the ${BM.ROUNDS[t.round].toLowerCase()} again.`;
      $('eGo').textContent = won ? 'See the draw' : 'Try again'; $('eGo').onclick = won ? bracket : play; $('eHome').hidden = false; show.pose(t.you, !won); if (won) { show.view = 'prize'; show.paper.visible = true; show.arena.cheer = 3; } snd.tune(won ? [0, 4, 7, 12] : [7, 3, 0], 0.14);
    }
    match = null; save(); go('end');
  };

  /* --- cards on top: pause and how to play --- */
  const card = (title, body, buttons) => {
    $('shTitle').textContent = title; $('shBody').innerHTML = body; $('shButtons').innerHTML = ''; $('sheet').hidden = false;
    buttons.forEach(([text, f], i) => { const b = document.createElement('button'); b.textContent = text; if (!i) b.className = 'main'; b.onclick = () => { snd.tick(); $('sheet').hidden = true; f(); }; $('shButtons').append(b); }); $('shButtons').firstChild.focus({ preventScroll: true });
  };
  const pause = () => { if (!running || match.state === 'over') return; running = false; snd.place(''); card('Paused', '', [['Carry on', () => { running = true; }], ['How to play', () => { how(() => { running = true; pause(); }); }], [me.quiet ? 'Sound on' : 'Sound off', () => { hush(); running = true; pause(); }], ['Leave the match', home]]); };
  const hush = () => { me.quiet = !me.quiet; snd.on = !me.quiet; save(); $('quiet').setAttribute('aria-pressed', me.quiet); };
  const court = inner => `<svg viewBox="0 0 74 84" aria-hidden="true"><rect width="74" height="84" fill="#dd5c3f"/><path d="M21 8h32l9 68H12z" fill="#1b8a5f" stroke="#fff" stroke-width="2"/><path d="M14 38h46" stroke="#fff" stroke-width="4"/>${inner}</svg>`;
  const finger = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="4.5" fill="#fff"/>`, ring = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="6" fill="#ffd23f"/>`;
  const arrow = d => `<path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const how = then => card('How to play', `<div class="steps">
    <div>${court(ring(48, 60) + finger(48, 58))}<p><b>Tap your side</b> to run there. The yellow ring shows where to meet the shuttle.</p></div>
    <div>${court(ring(37, 62) + arrow('M20 62h34m-9-8l9 8-9 8'))}<p><b>Swipe</b> as the ring closes to hit it. The game picks the spot, so there is no need to aim. Lean left or right to choose a side.</p></div>
    <div>${court(ring(37, 68) + arrow('M37 66V44m-8 8l8-9 8 9'))}<p><b>Swipe up</b> just before the ring closes to jump and smash. <b>Swipe down</b> for a soft drop, just over the net.</p></div>
    <div>${court('<path d="M37 34l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="#ffd23f"/>')}<p><b>Tap the star</b> when it is full for your special move. Every hit fills it, and each animal has its own.</p></div></div>
    <p style="margin-top:12px">Long points use up stamina, the green bar, and tired animals run slower. So does hitting a barrier, and a fast crash leaves you dazed. Watch for wind, slippery snow, and rain that speeds up the shuttle.</p>`, [['Got it', then]]);

  /* --- fingers --- */
  const YOUR_SIDE = 0.25; let before = null;
  const run = (x, z) => {
    const m = match, k = m.mark; let to = { x, z };
    if (k && m.shuttle.last === 1 && Math.hypot(k.x - x, k.z - z) < 1.15) to = k; // a thumb is wide, so near the ring is on it
    if (m.move(m.players[0], to.x, to.z)) { show.showGoal(m.players[0].tx, m.players[0].tz); if (to === k && show.ran !== m.shot) { show.ran = m.shot; learn('run'); } }
  };
  let nudge = 0, hint = '';
  const note = (text, time = 2.2) => { nudge = show.time + time; hint = text; };
  const onStar = (x, y) => { const r = $('star').getBoundingClientRect(); return Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) < r.width / 2; };
  const swing = (dx, dy) => { const { way, lean } = BM.swipeWay(dx, dy); match.swing(match.players[0], way, lean); };
  const taps = {
    tap(px, py) {
      snd.wake(); if (!running) return; const p = match.players[0], { x, z } = show.floorAt(px, py), k = match.mark, ring = k && match.shuttle.last === 1 && Math.hypot(k.x - x, k.z - z) < 1.15;
      if (onStar(px, py) && (p.meter >= 1 || !ring)) { before = null; special(); return; } // the ring can reach the star's corner, where it comes first unless the star is full
      before = { tx: p.tx, tz: p.tz, chose: p.chose };
      if (z > YOUR_SIDE) run(x, z); else { note('Swipe to hit. No need to aim', 1.6); } // taps on the far side do nothing, so say what does
    },
    swipe(dx, dy, undo) { snd.wake(); if (!running) return; if (undo && before) Object.assign(match.players[0], before); swing(dx, dy); },
  };

  /* --- the loop --- */
  let slow = 0, frames = 0;
  const frame = real => {
    if (match && running) {
      // The very first shots are played in slow motion.
      const learning = match.state === 'rally' && match.shuttle.last === 1 && !knows('hit', 3) ? 0.62 : 1;
      if (freeze > 0) freeze -= real; else match.advance(real * match.level.pace * learning * (match.state === 'over' ? 0.6 : 1));
      match.events.splice(0).forEach(react); if (match) { tips(); meters(); }
    }
    snd.place(match && running ? match.setup.venue : '');
    show.update(match && !running ? 0 : real, running);
  };
  const loop = now => {
    requestAnimationFrame(loop); const gap = now - last; last = now;
    if (document.hidden || globalThis.game.still) return;
    frame(Math.min(0.05, Math.max(0, gap) / 1000));
    // Draw fewer pixels on a phone that cannot keep up.
    if (gap < 200) { slow += gap; if (++frames === 90) { if (slow / 90 > 24 && show.sharp > 1) { show.sharp = Math.max(1, show.sharp - 0.35); show.resize(); } slow = frames = 0; } }
  };

  const boot = () => {
    show = new BM.Show($('court')); snd.on = !me.quiet; BM.touch($('court'), taps); globalThis.game = { get match() { return match; }, show, me, tap: taps, frame, still: false }; // for tests
    $('pick').onclick = e => { const b = e.target.closest('button'); if (!b) return; me.animal = b.dataset.id; snd.wake(); snd.tick(); show.pose(me.animal); tell(); save(); fit(); };
    $('cups').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; me.pick = +b.dataset.cup; snd.wake(); snd.tick(); if (!me.cup) scene(); tell(); save(); };
    $('go').onclick = () => { snd.wake(); if (me.cup) bracket(); else begin(); };
    $('fresh').onclick = () => { snd.wake(); snd.tick(); if ($('fresh').dataset.sure) { $('fresh').dataset.sure = ''; begin(); } else { $('fresh').dataset.sure = 1; tell(); } };
    $('how').onclick = () => how(() => {}); $('quiet').onclick = () => { hush(); snd.wake(); snd.tick(); }; $('pause').onclick = pause; $('star').onclick = () => { if (running) special(); };
    $('drawBack').onclick = home; $('play').onclick = () => { snd.wake(); play(); }; $('eHome').onclick = home;
    addEventListener('resize', fit); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); document.addEventListener('gesturestart', e => e.preventDefault());
    addEventListener('keydown', e => { if (e.key === 'Escape') pause(); if (e.key === 'x' && running && !e.repeat) { snd.wake(); special(); } const d = { ' ': [0, -1], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (d && running && !e.repeat) { e.preventDefault(); snd.wake(); swing(...d); } });
    home(); last = performance.now(); requestAnimationFrame(loop); $('loading').classList.add('gone');
    if (document.fonts?.load) Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.ready]).then(() => { BM.lettering(); fit(); }).catch(() => {});
  };
  // Let the page paint its first words before the heavy work.
  requestAnimationFrame(() => setTimeout(() => {
    try { if (!globalThis.THREE) throw new Error('three.js did not load'); boot(); }
    catch (e) { console.error(e); $('loading').textContent = 'The 3D court could not start'; const s = document.createElement('small'); s.textContent = 'Try another browser, or turn on hardware graphics.'; $('loading').append(s); }
  }, 30));
}
