/* The screens, the tournament and the loop that ties everything together. */
{
  const BM = globalThis.BM, $ = id => document.getElementById(id), KEY = 'animal-smash';
  const views = ['home', 'draw', 'end', 'prizes', 'pair', 'hud'], PANEL = { home: 'homePanel', end: 'endPanel', prizes: 'prizePanel' }, snd = BM.sound;

  /* --- what is remembered on this phone --- */
  const kept = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const me = { animal: 'fox', pick: 0, trophies: [[], [], []], cup: null, match: null, quiet: false, learnt: {}, opened: null, kit: {}, pals: { foe: 'panda', venue: 'hall' }, ...kept };
  if (!BM.ANIMALS[me.animal]) me.animal = 'fox';
  if (!(me.controls >= 2)) me.learnt = {}; // hitting changed from taps to swipes, so show the tips again
  if (me.controls !== 4) { me.controls = 4; delete me.learnt.serve; } // and then serves could be tapped
  if (me.opened === null) me.opened = BM.opened(me.trophies); // cups won before there were prizes count too
  for (const k in me.kit) { const at = BM.PRIZES.indexOf(BM.prize(k, me.kit[k])); if (at < 0 || at >= me.opened) delete me.kit[k]; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch {} };
  const open = c => c === 0 || me.trophies[c - 1].length > 0;

  let show, match = null, mode = 'cup', running = false, view = '', freeze = 0, last = 0; // mode: cup, drill or duo
  const go = name => { view = name; views.forEach(v => { $(v).hidden = v !== name; }); fit(); };
  const fit = () => {
    if (!show) return; const wide = innerWidth > innerHeight, r = PANEL[view] ? $(PANEL[view]).getBoundingClientRect() : { height: 0, width: 0 };
    show.resize({ below: wide ? 0 : r.height, right: wide ? r.width : 0 });
  };

  /* --- start screen --- */
  const LABELS = { speed: 'Speed', power: 'Power', jump: 'Jump', control: 'Control', stamina: 'Stamina' };
  const scene = () => { const t = me.cup, c = t ? t.cup : me.pick; show.arena.dress(c, undefined, BM.venue(c, t ? t.round : 0), me.kit.court); }; // the start screen shows where you play next
  const home = () => {
    match = null; running = false; scene(); show.pose(me.animal, false, me.kit); $('prize').classList.toggle('new', me.opened > (me.seen || 0));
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
    $('fresh').hidden = !t; $('fresh').textContent = $('fresh').dataset.sure ? 'End this cup?' : 'New cup'; $('quiet').setAttribute('aria-pressed', me.quiet);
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

  /* --- a match, whichever kind it is --- */
  const NAME = id => BM.ANIMALS[id].name;
  let halves = [], dials = [], guest = {}, aimed = [null, null];
  const enter = (big, small) => {
    match.events.length = 0; tape = []; reel = null; aimed = [null, null]; nudges[0] = nudges[1] = null; clearTimeout(ending);
    $('hud').className = mode; dials = mode === 'duo' ? halves.map(h => h.star) : mode === 'drill' ? [] : [$('star')];
    dials.forEach((d, who) => { const s = BM.SPECIALS[match.players[who].animal].name; d.lastChild.textContent = s; d.setAttribute('aria-label', s); d.shown = ''; d.was = false; });
    $('tip').textContent = ''; $('word').className = $('word2').className = 'word'; $('shout').className = ''; halves.forEach(h => { h.tip.textContent = ''; h.say.className = 'say'; });
    blows(); meters(); show.start(match, me.kit); score(); go('hud'); running = true; freeze = 0; shout(big, small); snd.crowd(0.6);
  };
  const play = () => {
    const t = me.cup, was = me.match, venue = BM.venue(t.cup, t.round), place = BM.VENUES[venue], hall = venue === 'hall'; show.arena.dress(t.cup, `${BM.CUPS[t.cup].name}: ${BM.ROUNDS[t.round].toLowerCase()}`, venue, me.kit.court);
    mode = 'cup'; match = new BM.Match({ ...(was || {}), you: t.you, foe: BM.Cup.foe(t), level: BM.difficulty(t.cup, t.round), venue });
    $('hYou').src = show.faces[t.you]; $('hFoe').src = show.faces[BM.Cup.foe(t)]; $('hRound').textContent = BM.ROUNDS[t.round]; $('mFoe').hidden = !match.level.special;
    enter(hall ? BM.ROUNDS[t.round] : place.name, hall ? `First to ${BM.TO}, two clear` : place.line);
  };

  /* Practice: pick something to work on, for as long as you like. */
  const drills = back => card('Practice court', '<p>No score and no hurry. What do you want to work on?</p>', [...Object.keys(BM.DRILLS).map(k => [BM.DRILLS[k].name, () => practise(k)]), ['Back', back]]);
  const practise = kind => {
    mode = 'drill'; match = new BM.Drill({ you: me.animal, kind }); show.arena.dress(me.pick, 'Practice court', 'hall', me.kit.court); $('hYou').src = show.faces[me.animal];
    enter(BM.DRILLS[kind].name, BM.DRILLS[kind].line);
  };

  /* Two people, one at each end of the phone. */
  const pair = () => {
    const faces = (who, on) => Object.keys(BM.ANIMALS).map(id => `<button data-who="${who}" data-id="${id}" aria-label="${NAME(id)}" aria-pressed="${id === on}"><img src="${show.faces[id]}" alt=""></button>`).join('');
    $('pAnimals').innerHTML = `<h3>Player 1, at this end</h3><div class="faces">${faces(0, me.animal)}</div><h3>Player 2, at the far end</h3><div class="faces blue">${faces(1, me.pals.foe)}</div>`;
    $('pPlaces').innerHTML = Object.keys(BM.VENUES).map(id => `<button data-id="${id}" aria-pressed="${id === me.pals.venue}">${BM.VENUES[id].name.replace(/ court|Sports /, '').replace('hall', 'Hall')}</button>`).join(''); go('pair');
  };
  const duel = () => {
    const { foe, venue } = me.pals, place = BM.VENUES[venue]; mode = 'duo'; guest = {}; match = new BM.Match({ you: me.animal, foe, level: 0.3, venue, duo: true, meters: [0.3, 0.3], server: Math.random() < 0.5 ? 0 : 1 });
    show.arena.dress(me.pick, `${NAME(me.animal)} v ${NAME(foe)}`, venue, me.kit.court); enter(venue === 'hall' ? 'Ready?' : place.name, venue === 'hall' ? `First to ${BM.TO}, two clear` : place.line);
  };

  const score = () => {
    const [a, b] = match.score;
    if (mode === 'duo') { halves.forEach((h, who) => { h.tally.innerHTML = `<b>${match.score[who]}</b><b>${match.score[1 - who]}</b>`; h.tally.className = 'tally' + (match.server === who ? ' serving' : ''); }); return; }
    $('sYou').textContent = mode === 'drill' ? match.got : a; $('sFoe').textContent = b; const on = mode === 'cup' ? match.server : -1; document.querySelector('.you').classList.toggle('serving', on === 0); document.querySelector('.foe').classList.toggle('serving', on === 1);
    if (mode === 'drill') $('hRound').innerHTML = !match.tries ? BM.DRILLS[match.kind].name : `on target, out of ${match.tries}` + (match.streak > 1 ? `<br><b>${match.streak} in a row</b>` : '');
  };
  const play1 = (el, cls = 'on') => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  // With two people each half of the phone has its own words; leaving `who` out tells both.
  const shout = (big, small = '', who = null) => { for (const s of mode === 'duo' ? halves.filter((_, i) => who === null || i === who).map(h => h.say) : [$('shout')]) { s.textContent = big; if (small) { const e = document.createElement('small'); e.textContent = small; s.append(e); } play1(s); } };
  const word = (text, good, who = 0) => { const p = match.players[who], duo = mode === 'duo', g = show.glass(p.x, p.y + (duo ? 2.2 : 2.7), p.z, duo ? who : 0), w = $(who ? 'word2' : 'word'); w.textContent = text; w.style.rotate = duo && who ? '180deg' : ''; w.style.color = good ? '#ffd23f' : '#fff3df'; w.style.left = Math.max(50, Math.min(innerWidth - 50, g.x)) + 'px'; w.style.top = g.y + 'px'; play1(w); };
  const ARROW = '<svg viewBox="0 0 30 14" aria-hidden="true"><path d="M2 7h23M19 2l6 5-6 5" fill="none" stroke="#ffd23f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const blows = () => {
    const w = match.air.wind, strong = Math.max(1, Math.min(3, Math.ceil((Math.abs(w) - 0.3) / 0.27)));
    [$('wind'), ...halves.map(h => h.gust)].forEach((el, i) => { el.hidden = !w; if (!w) return; const left = i === 2 ? w > 0 : w < 0; el.className = 'wind' + (left ? ' left' : ''); el.innerHTML = 'Wind ' + ARROW.repeat(strong); el.setAttribute('aria-label', `Wind to the ${left ? 'left' : 'right'}, ${['light', 'fresh', 'strong'][strong - 1]}`); }); // halves: yours, then the far player's
  };
  // The stars, and the bar under the other score, touched only when they change
  const meters = () => {
    dials.forEach((d, who) => {
      const p = match.players[who], fill = p.timed ? p.left / BM.SPECIALS[p.animal].lasts : p.armed ? 1 : p.meter, ready = p.meter >= 1, now = [fill.toFixed(2), ready, !!(p.armed || p.timed)].join(); if (now === d.shown) return; d.shown = now;
      d.style.setProperty('--full', fill); d.className = 'star' + (ready ? ' ready' : p.armed || p.timed ? ' on' : ''); if (ready && !d.was) snd.full(); d.was = ready;
    });
    const foe = match.players[1], bar = $('mFoe'), theirs = foe.armed || foe.timed ? 1 : foe.meter, w = theirs.toFixed(2); if (mode === 'cup' && bar.shown !== w) { bar.shown = w; bar.style.width = theirs * 100 + '%'; bar.className = theirs >= 1 ? 'full' : ''; }
  };
  const special = (who = 0) => { const p = match.players[who]; if (p.meter < 1) { if (!p.armed && !p.timed) { note('Keep hitting to fill the star', 1.6, who); } } else if (match.special(p)) learn('special', who); };
  // The second person is a guest, who learns from the start each time.
  const lessons = who => who ? guest : me.learnt, learn = (k, who = 0) => { const l = lessons(who); l[k] = (l[k] || 0) + 1; }, knows = (k, n, who = 0) => (lessons(who)[k] || 0) >= n;

  const WHY = { ace: ['Ace!', 'Serve not returned'], smash: ['Smash!', 'Nothing they could do'], winner: ['Point!', 'It landed in'], net: ['Net', ''], out: ['Out', ''], short: ['Too low', 'It did not get over the net'], fault: ['Fault', 'The serve missed the box'] };
  // What the coach says in practice
  const COACH = { on: ['On target!', ''], wide: ['Close', 'It landed outside the target'], missed: ['Missed it', 'Run to the yellow ring first'], net: ['Net', ''], out: ['Out', ''], short: ['Too low', 'It did not get over the net'], low: ['Too low', 'Run in sooner and hit it higher'], other: ['Not this time', ''] };
  const OTHER = { smash: 'Swipe up just before the ring closes', drop: 'Swipe down for a soft one' };
  let point = null; // the last point, for the replay
  const react = e => {
    const who = e.who, duo = mode === 'duo', mine = duo || who === 0; // mine: a person did it
    if (e.type === 'hit') {
      snd.hit(e.kind, e.q); show.contact(e); best = { ...e, time: match.time }; if (e.kind === 'smash') { freeze = 0.07; show.arena.cheer = Math.max(show.arena.cheer, 0.3); }
      if (!mine) return;
      if (e.to) { const side = match.players[who].side; show.showAim(Math.max(-2.59, Math.min(2.59, e.to.x)), -side * Math.min(6.7, Math.max(0.4, -side * e.to.z)), who); }
      if (e.kind === 'serve') { learn('serve', who); return; }
      learn('hit', who); if (e.kind === 'drop' || e.kind === 'net') learn('drop', who); if (e.kind === 'smash') { learn('smash', who); word(`${e.kmh} km/h`, true, who); } else word(e.word, e.q > 0.9 && e.word !== 'Too low', who);
    } else if (e.type === 'special') { snd.charge(mine); if (BM.SPECIALS[e.animal].lasts) snd.unleash(e.animal); word(`${BM.SPECIALS[e.animal].name}!`, true, who); }
    else if (e.type === 'move') { snd.unleash(e.animal); show.unleash(e); show.arena.cheer = Math.max(show.arena.cheer, 0.4); }
    else if (e.type === 'serve') { blows(); aimed = [null, null]; }
    else if (e.type === 'bump') { snd.bump(e.hard); show.crash(e); if (e.hard) { word('Crash!', false, who); show.arena.cheer = Math.max(show.arena.cheer, 0.3); } if (mine && !knows('bump', 3, who)) { learn('bump', who); note('Mind the barriers!', 2.2, who); } }
    else if (e.type === 'miss') { snd.whoosh(); if (mine) word('Too early', false, who); }
    else if (e.type === 'sprint') { snd.dash(mine); if (mine) { if (!knows('sprint', 4, who)) word('Sprint!', true, who); learn('sprint', who); } }
    else if (e.type === 'jump') { snd.jump(); if (mine) learn('jump', who); }
    else if (e.type === 'net') { snd.net(); show.netHit = show.time; }
    else if (e.type === 'drill') {
      snd.floor(); score(); const [big, small] = COACH[e.why === 'other' && match.kind === 'save' ? 'low' : e.why];
      shout(e.on ? match.streak > 2 ? `${match.streak} in a row!` : big : big, e.on ? '' : e.why === 'other' ? OTHER[match.kind] || small : small); if (e.on) { snd.tune([7, 12], 0.09); snd.crowd(0.4); show.arena.cheer = 0.6; }
    } else if (e.type === 'point') {
      point = e; snd.floor(); score(); const [big, small] = WHY[e.why], own = e.by === who, rally = e.hits > 12 ? `${e.hits} shots in that rally` : small;
      if (duo) { shout(own ? big : 'Your point', own ? rally : '', who); shout(own ? 'Their point' : big, own ? '' : small, 1 - who); }
      else if (own) shout(mine ? big : e.why === 'winner' ? `${NAME(match.players[1].animal)}'s point` : big, mine ? rally : 'It landed in on your side');
      else shout(big, mine ? 'Your point' : small || `${NAME(match.players[1].animal)}'s point`);
      show.arena.cheer = Math.max(show.arena.cheer, mine ? 0.9 : 0.35); snd.crowd(mine ? 0.5 + Math.min(0.5, e.hits / 20) : 0); if (mine) snd.tune([7, 12], 0.09);
      if (mode === 'cup') { me.match = e.over ? null : match.save(); save(); }
    } else if (e.type === 'over') ending = setTimeout(() => replay(() => (duo ? settle : finish)(duo ? who : who === 0)), 1500);
  };

  /* --- slow-motion replay of the shot that won the match --- */
  let tape = [], reel = null, best = null, ending = 0;
  const record = () => {
    if (mode === 'drill') return; if (match.state === 'serve') { tape.length = 0; return; }
    tape.push({ time: match.time, state: match.state, since: match.since, server: match.server, shuttle: { ...match.shuttle }, players: match.players.map(p => ({ ...p, mark: null, sky: null })) });
    while (tape[0].time < match.time - 6) tape.shift();
  };
  const replay = after => {
    if (!match) return; const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || !best || !point || point.by !== point.who || tape.length < 20) { after(); return; } // only a shot that won the point is worth seeing again
    const from = Math.max(tape[0].time, best.time - 0.75), to = Math.min(tape[tape.length - 1].time, point.over ? match.since + 0.35 : match.time), span = to - from;
    reel = { from, to, at: from, rate: span / Math.max(3.2, Math.min(5.5, span / 0.3)), n: 0, after, hit: false }; running = false; $('hud').className = mode + ' tv'; show.replay(best.who, best); show.match = null;
  };
  const roll = real => {
    const f = reel; f.at += real * f.rate; if (f.at >= f.to) { endReel(); return; }
    while (f.n < tape.length - 2 && tape[f.n + 1].time <= f.at) f.n++;
    const a = tape[f.n], b = tape[f.n + 1], t = Math.max(0, Math.min(1, (f.at - a.time) / (b.time - a.time || 1))), mix = (p, q) => ({ ...p, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
    show.match = { time: f.at, state: a.state, since: a.since, server: a.server, level: match.level, air: match.air, shuttle: a.shuttle.last === b.shuttle.last ? mix(a.shuttle, b.shuttle) : a.shuttle, players: a.players.map((p, i) => mix(p, b.players[i])) };
    if (!f.hit && f.at >= best.time) { f.hit = true; show.contact(best); snd.hit(best.kind, best.q); show.shake = 0; }
    show.update(real * f.rate * 1.5, true);
  };
  const endReel = () => { if (!reel) return; const { after } = reel; reel = null; show.replay(null); show.match = match; $('hud').className = mode; after(); };

  /* Short prompts until each thing has been done a few times. */
  const nudges = [null, null], note = (text, time = 2.2, who = 0) => { nudges[who] = { text, until: show.time + time }; };
  const tips = who => {
    const m = match, you = m.players[who], k = you.mark, el = mode === 'duo' ? halves[who].tip : $('tip'), kind = mode === 'drill' ? m.kind : '', ok = (what, n) => knows(what, n, who); let say = '';
    if (you.energy < 0.6 && m.state === 'rally' && !ok('tired', 3) && you.weary !== m.began) { you.weary = m.began; learn('tired', who); note('Tired! You run slower now', 2.6, who); }
    if (nudges[who] && show.time < nudges[who].until) say = nudges[who].text;
    else if (m.state === 'serve' && m.server === who && m.ready) say = kind ? BM.DRILLS.serve.line : ok('serve', 3) ? m.time - m.since > 3 ? 'Tap the box to serve' : '' : 'Tap where you want to serve';
    else if (m.state === 'rally' && k && m.shuttle.last === 1 - who) {
      const away = Math.hypot(you.x - k.x, you.z - k.z), there = away < 0.6, left = k.at - m.time, high = k.t > 0.9 && k.y > 1.9;
      if (k.out && m.level.d < 0.5 && !kind) say = 'Going out: leave it!';
      else if (kind) say = there || kind === 'save' ? BM.DRILLS[kind].line : 'Tap the yellow ring to run there';
      else if (ok('hit', 5) && !ok('special', 2) && you.meter >= 1) say = `Tap the star: ${BM.SPECIALS[you.animal].name}`;
      else if (!ok('run', 4) && !there) say = 'Tap the yellow ring to run there';
      else if (ok('hit', 5) && !ok('sprint', 3) && away > 1.9 && you.energy > 0.3 && !you.dash) say = 'Far away? Double tap to sprint';
      else if (!ok('hit', 5) && there) say = left < 0.25 ? 'Now! Swipe' : 'When the ring closes, swipe to hit';
      else if (ok('hit', 5) && !ok('smash', 3) && high) say = 'Swipe up just before the ring closes to smash';
      else if (ok('smash', 3) && !ok('drop', 2) && Math.abs(m.players[1 - who].z) > 3.6) say = 'Swipe down for a soft drop at the net';
    }
    if (el.textContent !== say) el.textContent = say;
  };

  const finish = won => {
    if (!match) return; const t = me.cup, m = match, [a, b] = m.score, foe = NAME(BM.Cup.foe(t)), final = t.round === 2, cup = BM.CUPS[t.cup]; running = false; me.match = null;
    const facts = [['Longest rally', `${m.stats.longest} shot${m.stats.longest === 1 ? '' : 's'}`], ['Your smash winners', m.stats.smashes[0]], ['Your fastest smash', m.stats.fastest[0] ? `${m.stats.fastest[0]} km/h` : 'None yet']];
    $('eStats').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    if (won) BM.Cup.won(t, a, b); else BM.Cup.lost(t);
    if (won && final) {
      const first = !me.trophies[t.cup].length, more = t.cup < 2; if (!me.trophies[t.cup].includes(t.you)) me.trophies[t.cup].push(t.you); me.cup = null; if (more) me.pick = t.cup + 1;
      const gifts = BM.winPrizes(me.opened, t.cup); me.opened += gifts.length; for (const g of gifts) if (!me.kit[g.kind]) me.kit[g.kind] = g.id; // new things go straight on if nothing else is worn
      $('eTitle').textContent = `${cup.name} won!`; $('eText').textContent = `${BM.ANIMALS[t.you].name} beat ${foe} ${a}–${b} in the final.` + (more ? first ? ` The ${BM.CUPS[t.cup + 1].name} is open.` : '' : ' There is no harder cup than this one.') + (gifts.length ? ` New prize${gifts.length > 1 ? 's' : ''}: ${gifts.map(g => g.name.toLowerCase()).join(', ')}.` : '');
      $('eGo').textContent = more ? `On to the ${BM.CUPS[t.cup + 1].name}` : 'Start screen'; $('eGo').onclick = home; $('eHome').hidden = !gifts.length; $('eHome').textContent = 'See your prizes'; $('eHome').onclick = prizes; scene(); show.podium(t.you, t.cup, me.kit); snd.tune([0, 4, 7, 12, 7, 12, 16], 0.13); snd.crowd(1);
    } else {
      $('eTitle').textContent = won ? `You win ${a}–${b}` : `${foe} wins ${b}–${a}`; $('eText').textContent = won ? `Through to the ${BM.ROUNDS[t.round].toLowerCase()}. It gets harder from here.` : `You are still in the cup. Play the ${BM.ROUNDS[t.round].toLowerCase()} again.`;
      $('eGo').textContent = won ? 'See the draw' : 'Try again'; $('eGo').onclick = won ? bracket : play; $('eHome').hidden = false; $('eHome').textContent = 'Start screen'; $('eHome').onclick = home; show.pose(t.you, !won, me.kit); if (won) { show.view = 'prize'; show.paper.visible = true; show.arena.cheer = 3; } snd.tune(won ? [0, 4, 7, 12] : [7, 3, 0], 0.14);
    }
    match = null; save(); go('end');
  };

  /* The end of a match between two people. */
  const settle = who => {
    if (!match) return; const m = match, [p, q] = [m.players[who], m.players[1 - who]], name = i => (p.animal === q.animal ? ['Yellow ', 'Blue '][i.id] : '') + NAME(i.animal); running = false;
    $('eStats').innerHTML = [['Longest rally', `${m.stats.longest} shot${m.stats.longest === 1 ? '' : 's'}`], ...m.players.map(i => [`${name(i)}'s fastest smash`, m.stats.fastest[i.id] ? `${m.stats.fastest[i.id]} km/h` : 'None yet'])].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('eTitle').textContent = `${name(p)} wins!`; $('eText').textContent = `${m.score[who]}–${m.score[1 - who]} against ${name(q)}.`; $('eGo').textContent = 'Play again'; $('eGo').onclick = () => { snd.wake(); duel(); }; $('eHome').hidden = false; $('eHome').textContent = 'Start screen'; $('eHome').onclick = home;
    match = null; show.pose(p.animal, false, who ? {} : me.kit, who); show.view = 'prize'; show.paper.visible = true; show.arena.cheer = 3; snd.tune([0, 4, 7, 12], 0.14); go('end');
  };

  /* --- prizes: hats, rackets and court colours --- */
  const ROWS = { hat: ['Hats', 'No hat'], racket: ['Rackets', 'Plain'], court: ['Courts', 'Plain'] };
  const prizes = () => { match = null; running = false; me.seen = me.opened; save(); scene(); show.pose(me.animal, false, me.kit); shelf(); go('prizes'); };
  const shelf = () => {
    $('shelf').innerHTML = Object.entries(ROWS).map(([kind, [title, none]]) => `<h3>${title}</h3><div class="shelf">` + [{ kind, id: '', name: none }, ...BM.PRIZES.filter(p => p.kind === kind)].map(p => {
      const open = !p.id || BM.PRIZES.indexOf(p) < me.opened, look = !p.id ? `<span>${none}</span>` : kind === 'court' ? `<i style="background:${p.color}"></i>` : `<img src="${show.faces[kind + p.id]}" alt="">`;
      return `<button data-kind="${kind}" data-id="${p.id}" aria-label="${p.name}${open ? '' : ', locked'}" aria-pressed="${(me.kit[kind] || '') === p.id}" ${open ? '' : 'disabled'}>${look}</button>`;
    }).join('') + '</div>').join('');
    const next = BM.PRIZES[me.opened]; $('pNext').textContent = next ? `Next prize: ${next.name.toLowerCase()}. Win a cup to open it. Harder cups open more.` : 'You have won every prize!';
  };

  /* --- cards on top: pause and how to play --- */
  const card = (title, body, buttons) => {
    $('shTitle').textContent = title; $('shBody').innerHTML = body; $('shButtons').innerHTML = ''; $('sheet').hidden = false;
    buttons.forEach(([text, f], i) => { const b = document.createElement('button'); b.textContent = text; if (!i) b.className = 'main'; b.onclick = () => { snd.tick(); $('sheet').hidden = true; f(); }; $('shButtons').append(b); }); $('shButtons').firstChild.focus({ preventScroll: true });
  };
  const pause = () => {
    if (!running || match.state === 'over') return; running = false; snd.place(''); const again = () => { running = true; };
    card('Paused', '', [['Carry on', again], ...(mode === 'drill' ? [['Practise something else', () => drills(again)]] : []), ['How to play', () => { how(() => { again(); pause(); }); }], [me.quiet ? 'Sound on' : 'Sound off', () => { hush(); again(); pause(); }], [mode === 'drill' ? 'Stop practising' : 'Leave the match', home]]);
  };
  const hush = () => { me.quiet = !me.quiet; snd.on = !me.quiet; save(); $('quiet').setAttribute('aria-pressed', me.quiet); };
  const court = inner => `<svg viewBox="0 0 74 84" aria-hidden="true"><rect width="74" height="84" fill="#dd5c3f"/><path d="M21 8h32l9 68H12z" fill="#1b8a5f" stroke="#fff" stroke-width="2"/><path d="M14 38h46" stroke="#fff" stroke-width="4"/>${inner}</svg>`;
  const finger = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="4.5" fill="#fff"/>`, ring = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="6" fill="#ffd23f"/>`;
  const arrow = d => `<path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const how = then => card('How to play', `<div class="steps">
    <div>${court(ring(48, 60) + finger(48, 58))}<p><b>Tap your side</b> to run to the yellow ring. <b>Double tap</b> to sprint, which uses up stamina.</p></div>
    <div>${court('<path d="M37 10h13l2 18H37z" fill="#ffd23f"/>' + finger(44, 20))}<p><b>Tap the glowing box</b> to serve to that spot. A swipe serves too: up is long and down is short.</p></div>
    <div>${court(ring(37, 62) + arrow('M20 62h34m-9-8l9 8-9 8'))}<p><b>Swipe</b> as the ring closes to hit it. No need to aim, but you can lean left or right to choose a side.</p></div>
    <div>${court(ring(37, 68) + arrow('M37 66V44m-8 8l8-9 8 9'))}<p><b>Swipe up</b> just before the ring closes to jump and smash. <b>Swipe down</b> for a soft drop, just over the net.</p></div>
    <div>${court('<path d="M37 34l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="#ffd23f"/>')}<p><b>Tap the star</b> when it is full for your special move. Every hit fills it, and each animal has its own.</p></div></div>
    <p style="margin-top:12px">Get to drop shots early: hit low, they come out short and high. Long points and barriers use up stamina, the green bar, and tired animals run slower.</p>`, [['Got it', then]]);

  /* --- fingers --- */
  const YOUR_SIDE = 0.25, TWICE = { time: 0.4, near: 75 }, before = [null, null], tapped = [null, null], ran = [0, 0];
  const half = py => mode === 'duo' && py < innerHeight / 2 ? 1 : 0; // whose finger it is
  const run = (x, z, who, sprint) => {
    const m = match, p = m.players[who], k = p.mark; let to = { x, z };
    if (k && m.shuttle.last === 1 - who && Math.hypot(k.x - x, k.z - z) < 1.15) to = k; // a thumb is wide, so near the ring is on it
    if (m.move(p, to.x, to.z, sprint)) {
      show.showGoal(p.tx, p.tz, who, p.dash); if (sprint && !p.dash && m.state === 'rally' && p.energy < 0.2) note('Too tired to sprint', 1.6, who);
      if (to === k && ran[who] !== m.shot) { ran[who] = m.shot; learn('run', who); }
    }
  };
  const onStar = (x, y, who) => { if (!dials[who]) return false; const r = dials[who].getBoundingClientRect(); return Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) < r.width / 2; };
  const swing = (dx, dy, who = 0) => { const p = match.players[who], { way, lean } = BM.swipeWay(dx * p.side, dy * p.side); match.swing(p, way, lean * p.side); }; // the far player's up is down, and their right is left
  /* Tapping where a serve should go. A little outside the box counts as its edge. */
  const serving = who => match.state === 'serve' && match.server === who;
  const aimServe = (x, z, who) => {
    const wide = x * match.box, deep = -match.players[who].side * z, off = Math.max(-wide, wide - 2.59, 1.98 - deep, deep - 6.7);
    if (off > 1.1) note('Tap inside the glowing box', 1.8, who); else aimed[who] = { x: match.box * Math.max(0.3, wide), z };
  };
  const taps = {
    patient(px, py) { const who = half(py); return running && serving(who) && match.players[who].side * show.floorAt(px, py, who).z < YOUR_SIDE; }, // in case it turns out to be a swipe
    tap(px, py) {
      snd.wake(); if (reel) { endReel(); return; } if (!running) return;
      const who = half(py), p = match.players[who], { x, z } = show.floorAt(px, py, who), k = p.mark, ring = k && match.shuttle.last === 1 - who && Math.hypot(k.x - x, k.z - z) < 1.15;
      if (onStar(px, py, who) && (p.meter >= 1 || !ring)) { before[who] = null; special(who); return; } // the ring can reach the star's corner, where it comes first unless the star is full
      before[who] = { tx: p.tx, tz: p.tz, chose: p.chose, dash: p.dash };
      const t = tapped[who], twice = !!t && show.time - t.at < TWICE.time && Math.hypot(px - t.px, py - t.py) < TWICE.near; tapped[who] = { at: show.time, px, py }; // two quick taps in about the same place
      if (p.side * z > YOUR_SIDE) run(x, z, who, twice); else if (serving(who)) aimServe(x, z, who); else if (match.state === 'rally' && !twice) note('Swipe to hit. No need to aim', 1.6, who); // taps on the far side do nothing else, so say what does
    },
    swipe(dx, dy, undo, px, py) { snd.wake(); if (!running) return; const who = half(py); if (undo && before[who]) Object.assign(match.players[who], before[who]); swing(dx, dy, who); },
  };

  /* --- the loop --- */
  let slow = 0, frames = 0;
  const frame = real => {
    if (reel) { roll(real); return; }
    const sideways = match && mode === 'duo' && innerWidth > innerHeight && innerHeight < 500; $('turn').hidden = !sideways; // two people need a phone held upright
    if (match && running && !sideways) {
      // The very first shots are played in slow motion.
      const learning = mode === 'cup' && match.state === 'rally' && match.shuttle.last === 1 && !knows('hit', 3) ? 0.62 : 1;
      aimed.forEach((to, who) => { if (to && match.server === who && match.ready) { aimed[who] = null; match.serve(match.players[who], to); } });
      if (freeze > 0) freeze -= real; else { match.advance(real * match.level.pace * learning * (match.state === 'over' ? 0.6 : 1)); record(); }
      match.events.splice(0).forEach(react); if (match) { tips(0); if (mode === 'duo') tips(1); meters(); }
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
    halves = [0, 1].map(who => { const h = document.createElement('div'); h.className = 'half ' + (who ? 'far' : 'near'); h.innerHTML = `<p class="tally"></p><p class="wind" hidden></p><p class="say"></p><p class="tip"></p><div class="star" role="img">${$('star').innerHTML}</div>`; $('hud').prepend(h); const at = c => h.querySelector('.' + c); return { tally: at('tally'), gust: at('wind'), say: at('say'), tip: at('tip'), star: at('star') }; });
    show = new BM.Show($('court')); snd.on = !me.quiet; BM.touch($('court'), taps); globalThis.game = { get match() { return match; }, get reel() { return reel; }, get view() { return view; }, show, me, tap: taps, frame, still: false }; // for tests
    $('pick').onclick = e => { const b = e.target.closest('button'); if (!b) return; me.animal = b.dataset.id; snd.wake(); snd.tick(); show.pose(me.animal, false, me.kit); tell(); save(); fit(); };
    $('cups').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; me.pick = +b.dataset.cup; snd.wake(); snd.tick(); if (!me.cup) scene(); tell(); save(); };
    $('go').onclick = () => { snd.wake(); if (me.cup) bracket(); else begin(); };
    $('fresh').onclick = () => { snd.wake(); snd.tick(); if ($('fresh').dataset.sure) { $('fresh').dataset.sure = ''; begin(); } else { $('fresh').dataset.sure = 1; tell(); } };
    $('how').onclick = () => how(() => {}); $('drill').onclick = () => { snd.wake(); snd.tick(); drills(() => {}); }; $('two').onclick = () => { snd.wake(); snd.tick(); pair(); }; $('prize').onclick = () => { snd.wake(); snd.tick(); prizes(); };
    $('shelf').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const { kind, id } = b.dataset; if (id) me.kit[kind] = id; else delete me.kit[kind]; snd.tick(); save(); scene(); show.pose(me.animal, false, me.kit); shelf(); }; $('prizeBack').onclick = home;
    $('pAnimals').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (+b.dataset.who) me.pals.foe = b.dataset.id; else me.animal = b.dataset.id; snd.tick(); save(); pair(); }; $('pPlaces').onclick = e => { const b = e.target.closest('button'); if (!b) return; me.pals.venue = b.dataset.id; snd.tick(); save(); pair(); }; $('pairBack').onclick = home; $('duel').onclick = () => { snd.wake(); duel(); };
    $('quiet').onclick = () => { hush(); snd.wake(); snd.tick(); }; $('pause').onclick = pause; $('star').onclick = () => { if (running) special(); };
    $('drawBack').onclick = home; $('play').onclick = () => { snd.wake(); play(); }; 
    addEventListener('resize', fit); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); document.addEventListener('gesturestart', e => e.preventDefault());
    addEventListener('keydown', e => { if (e.key === 'Escape') pause(); if (e.key === 'x' && running && !e.repeat) { snd.wake(); special(); } const d = { ' ': [0, -1], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (reel && !e.repeat && (d || e.key === 'Enter')) { endReel(); return; } if (d && running && !e.repeat) { e.preventDefault(); snd.wake(); swing(...d); } });
    home(); last = performance.now(); requestAnimationFrame(loop); $('loading').classList.add('gone');
    if (document.fonts?.load) Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.ready]).then(() => { BM.lettering(); fit(); }).catch(() => {});
  };
  // Let the page paint its first words before the heavy work.
  requestAnimationFrame(() => setTimeout(() => {
    try { if (!globalThis.THREE) throw new Error('three.js did not load'); boot(); }
    catch (e) { console.error(e); $('loading').textContent = 'The 3D court could not start'; const s = document.createElement('small'); s.textContent = 'Try another browser, or turn on hardware graphics.'; $('loading').append(s); }
  }, 30));
}
