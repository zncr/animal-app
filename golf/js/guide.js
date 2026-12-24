/* Morag Peat, head greenkeeper, who walks you through your first hole and has something to say when things go wrong.
 * Steps wait for the player to do the thing; tips turn up once each. */
(function () {
  'use strict';
  const GT = globalThis.GT, $ = id => document.getElementById(id);
  const LOOK = { skin: 1, hair: 4, style: 3, shirt: '#2f7d3a', legs: '#5b4a3a', hat: 4, hatCol: '#7d6a4f', pattern: 2 };
  const holes = () => GT.W.holes.length, grown = () => GT.landHave(GT.W) > GT.START_LAND, staff = k => GT.W.staff.filter(s => s.kind === k).length;
  // Bring the field most worth buying into view, with the edge of the club beside it.
  function showLand() {
    const W = GT.W, on = p => ({ x: (p % GT.PLOTS + 0.5) * GT.PLOT, y: ((p / GT.PLOTS | 0) + 0.5) * GT.PLOT }), L = GT.bestField(W), best = L ? L[L.length >> 1] : undefined; if (best === undefined || !GT.look) return;
    const a = on(best), hut = W.builds.find(b => b.type === 'club'), near = [...W.own].map((v, p) => v ? on(p) : null).filter(Boolean).sort((p, q) => GT.dist(p.x, p.y, a.x, a.y) - GT.dist(q.x, q.y, a.x, a.y))[0] || hut || a;
    GT.follow = null; GT.look(GT.lerp(a.x, near.x, 0.3), GT.lerp(a.y, near.y, 0.3), Math.min(GT.view.z, GT.phone && GT.phone() ? 0.5 : 0.6), 700);
  }
  // fix: the button that does it, when there are two; skip: how many steps to miss out if the player says no.
  // text; when: do not show before this is true; done: move on by itself when this is true; say: the button, if the player moves on by hand.
  const STEPS = [
    { text: 'I’m Morag. I looked after this place for the last owner, until he ran off with the lawnmower. You have a shed, a field and a loan offer. Shall we build a golf hole?', again: 'Morag again. You didn’t think I’d stay with the new owners? We have a shed and a field, just like old times. Shall we build a golf hole?', say: 'Let’s build one', go: () => GT.tools.open('hole') },
    { text: 'Choose par 3, 4 or 5, pick a shape, then drop it on the grass and drag it about by its label until it fits. <b>Short and sweet</b> does nicely for a first one. If you know better than me, press <b>Draw your own</b>.', when: () => !GT.tools.placing(), done: () => holes() > 0 },
    { text: 'That’s a golf hole, more or less. People will come through the gate, pay at the shed and play it. The buttons by the clock make time go faster.', say: 'I’ll watch', go: () => { GT.tools.close(); if (GT.speed < 1) GT.setSpeed(1); } },
    { text: 'Here they come. <b>Tap a golfer</b> to see what they’re thinking. They’re not shy.', when: () => GT.golfers && GT.golfers.some(g => (g.card || []).length || g.strokes > 0), done: () => GT.panels.name === 'golfer', say: 'Later' },
    { text: 'You’ll want more room for the next holes. The farmer sells the land around ours, one field at a time. Shall I show you how to buy some?', done: () => grown(), fix: 'Show me', say: 'Not now', skip: 1, go: () => { GT.tools.open('land'); showLand(); } },
    { text: 'Each price sign is a field we can buy. Some are big and some are only a strip. Tap one to see its price, then press <b>Buy it</b>. Press <b>Views</b> to colour the land by how pretty it is. Trees and water make better holes.', done: () => grown(), say: 'I’ll do it later' },
    { text: 'All those feet wear the grass out. Open <b>Club</b>, then <b>Staff</b>, and hire a greenkeeper. I supervise. I don’t mow.', when: () => GT.S.tod > 11 || GT.S.day > 0, done: () => staff('green') > 0, say: 'Not yet' },
    { text: 'One hole gets dull. Three makes a round, and people pay for each hole they play. Try a longer one with a bend in it, and leave room for more.', done: () => holes() >= 3, say: 'I’ll get to it' },
    { text: 'You can play any hole yourself, from <b>Play</b>. The club stops while you do, so nobody sees.', when: () => holes() >= 2, done: () => GT.S.flags.played, say: 'Good to know' },
    { text: 'Golfers get hungry and need the toilet, usually at once. A <b>snack bar</b> and <b>toilets</b> near the middle of the round pay for themselves in goodwill.', when: () => GT.S.day >= 1 || holes() >= 3, done: () => GT.W.builds.some(b => b.type === 'snack'), say: 'Noted' },
    { text: 'The strip at the top of the screen always says what to do next. <b>Tap it</b> to see why, to have me show you how, or to ask me something. I’ll be in the shed.', say: 'Thanks, Morag', last: true },
  ];
  // Things worth saying once, when they first happen.
  const TIPS = [
    { key: 'gopher', on: 'mess', if: d => d && d.m && d.m.kind === 'hole', text: 'A gopher. It has dug up a fairway and it isn’t sorry. A greenkeeper will fill it in when they get there.' },
    { key: 'goose', on: 'mess', if: d => d && d.m && d.m.kind === 'poo', text: 'Geese. I won’t describe it. Greenkeepers clean up after them, and a marshal keeps them off.' },
    { key: 'storm', on: 'sky', if: k => k && k.kind === 'storm', text: 'Thunder. Most people have the sense to go home, and the rest hold metal sticks in the air. Tomorrow will be quiet too if the ground is sodden.' },
    { key: 'plots', on: 'dayStart', if: () => holes() >= 4 && !grown(), text: 'We’re running out of field. The farmer sells land by the field: <b>Build</b>, then <b>Land</b>.' },
  ];
  // Advice: what Morag watches for all through the game. if(W) looks at the club; text may use what it returns; fix does it for you.
  // Each kind comes back after `gap` days at the soonest, and she never says two things within a few hours.
  const greens = W => W.staff.filter(s => s.kind === 'green'), tent = W => GT.EVENTS && W.event && W.event.state === 'booked' && GT.EVENTS.find(e => e.key === W.event.key), better = b => GT.buildCost('shed', (b.lvl || 0) + 1);
  const ADVICE = [
    { key: 'hands', gap: 4, if: W => { const n = GT.openHoles(W).length, g = greens(W).length; return n && GT.courseCondition(W) < 0.72 && GT.greenPower && GT.greenPower(W) < n && !(GT.hireWhyNot && GT.hireWhyNot('green')) && { n, g }; }, text: (W, q) => q.g ? `${GT.plural(q.g, 'greenkeeper')} for ${GT.plural(q.n, 'hole')}, and the grass is at ${Math.round(GT.courseCondition(W) * 100)}%. We need another pair of hands.` : 'Nobody is looking after the grass. It’s going the colour of my toast.', fix: () => `Hire one, ${GT.money(GT.STAFF.green.wage)} a day`, go: () => GT.hire('green') },
    { key: 'tired', gap: 6, if: W => W.cut === 2 && GT.byHand(W, 'green') && !(tent(W)) && GT.courseCondition(W) < 0.68, text: () => 'Cutting the greens this short is wearing them out. I’d let them grow a little until the next tournament.', fix: () => 'Back to normal', go: W => GT.setCut(W, 1) },
    { key: 'tent', gap: 8, if: W => { const t = tent(W); return t && t.star >= 3 && W.cut !== 2 && GT.byHand(W, 'green') && W.event.day - GT.S.day <= 3 && t; }, text: (W, t) => `The ${t.name.toLowerCase().replace(/^the /, '')} is nearly here, and that lot like their greens fast. Shall I have them cut short?`, fix: () => 'Cut them short', go: W => GT.setCut(W, 2) },
    { key: 'mess', gap: 5, if: W => (W.mess || []).length > 6 && greens(W).length > 1 && !greens(W).some(s => s.first === 'sand'), text: W => `There are ${W.mess.length} messes out there, and I’m not saying who made them. Shall I put somebody on bunkers and mess first?`, fix: () => 'Put someone on it', go: W => { const s = greens(W)[greens(W).length - 1]; if (GT.setFirst) GT.setFirst(s, 'sand'); else s.first = 'sand'; } },
    { key: 'mower', gap: 12, if: W => { const b = W.builds.filter(q => q.type === 'shed').sort((a, c) => (c.lvl || 0) - (a.lvl || 0))[0]; return b && greens(W).length > 1 + (b.lvl || 0) && GT.openHoles(W).length >= (b.lvl ? 12 : 6) && !GT.canUpgrade(W, b) && (GT.free() || GT.S.money > better(b) * 2.5) && b; }, text: (W, b) => `We’re cutting ${GT.plural(GT.openHoles(W).length, 'hole')} with ${b.lvl ? 'one ride-on' : 'push mowers'}. A ${GT.BUILDS.shed.names[(b.lvl || 0) + 1].toLowerCase()} would make everyone a good deal quicker.`, fix: (W, b) => `Upgrade, ${GT.money(better(b))}`, go: (W, b) => GT.upgrade(b) },
    { key: 'tine', gap: 10, if: W => GT.airState && GT.airState(W).key === 'due' && !GT.aerateWhyNot(W) && GT.openHoles(W).length > 2, text: () => 'The greens are packed hard, and it’s time they were aerated. They’ll be bumpy for two days and better for months.', fix: () => 'Do it now', go: W => GT.aerate(W) },
    { key: 'sick', gap: 6, if: W => (W.sick || []).length && !greens(W).length && W.sick, text: () => 'There’s fungus on one of the greens and nobody here to treat it. It spreads, you know.', fix: () => `Hire a greenkeeper, ${GT.money(GT.STAFF.green.wage)} a day`, go: () => GT.hire('green') },
    { key: 'thirst', gap: 7, if: W => GT.dryness && GT.dryness(W) > 0.55 && GT.openHoles(W).length && GT.courseCondition(W) < 0.75 && GT.dryGreen(W), text: () => 'It’s bone dry. Sprinklers beside the greens would save them, and save me carrying buckets.', fix: () => 'Show me', go: () => { GT.tools.open('house'); GT.tools.act('house', 'sprink'); } },
    { key: 'frost', gap: 7, if: W => { const f = GT.forecast && GT.forecast(2).find(q => q.day === GT.S.day + 1); return f && f.kind === 'frost' && GT.S.tod > 14; }, text: () => 'There’s a frost coming tonight. Nobody will tee off until it thaws, so don’t fret if the morning is quiet.' },
    { key: 'loo', gap: 5, if: W => GT.shortOf(W, 'toilet') && (GT.golfers || []).filter(g => g.need && g.need.toilet > 78).length > 3, text: () => 'I’ve seen four people walking like penguins. They need toilets, and quickly.', fix: () => 'Choose a spot', go: () => { GT.tools.open('house'); GT.tools.act('house', 'toilet'); } },
    { key: 'skint', gap: 4, if: W => !GT.free() && GT.S.money < 2500 && GT.S.day > 1 && GT.loanMost && GT.S.loan + 10000 <= GT.loanMost(), text: () => `We’re down to ${GT.money(GT.S.money)}. The bank would lend us some more, though I’d rather we earned it.`, fix: () => `Borrow ${GT.money(10000)}`, go: () => GT.borrow(10000) },
    { key: 'cheap', gap: 9, if: W => GT.feeFair && GT.openHoles(W).length > 2 && GT.S.day > 2 && W.fee < GT.feeFair(W) * 0.75 && Math.round(GT.feeFair(W)), text: (W, v) => `We charge ${GT.money(W.fee)} a hole. People tell me they’d happily pay about ${GT.money(v)}.`, fix: (W, v) => `Charge ${GT.money(v)}`, go: (W, v) => { W.fee = v; } },
    { key: 'dear', gap: 9, if: W => GT.feeFair && GT.openHoles(W).length && W.fee > GT.feeFair(W) * 1.5 && Math.max(1, Math.round(GT.feeFair(W))), text: (W, v) => `${GT.money(W.fee)} a hole? People are turning round at the gate. About ${GT.money(v)} would seem fair to them.`, fix: (W, v) => `Charge ${GT.money(v)}`, go: (W, v) => { W.fee = v; } },
    { key: 'tees', gap: 9999, if: W => GT.teeDay && GT.S.day > 0 && [1, 2].reduce((a, k) => a + GT.teeDay(W, GT.S.day + k).groups, 0) >= 3, text: () => 'People are ringing up to book. Those who book hardly queue at all, and you can choose how long to leave between them. The sheet shows who’s coming and what they’ll pay.', fix: () => 'Show me', go: () => GT.panels.open('club', { tab: 'tees' }) },
    { key: 'packed', gap: 10, if: W => { if (!GT.teeWeek || GT.openHoles(W).length >= GT.MAX_HOLES) return null; const d = GT.teeWeek(W).slice(1).sort((a, b) => b.no - a.no)[0]; return d && d.no >= 14 && d; }, text: (W, d) => `${GT.plural(d.no, 'person', 'people')} rang to play on ${GT.DAYS[GT.weekday(d.day)]} and I had no time to give them. Another hole would let more groups out at once.`, fix: () => 'Build a hole', go: () => GT.tools.open('hole') },
    { key: 'idle', gap: 9, if: W => GT.pros && GT.pros(W).length && !GT.teachPlaces(W).length && GT.pros(W)[0], text: (W, s) => `${GT.safe(s.name)} is standing about with nowhere to teach. A practice green would do.`, fix: () => 'Choose a spot', go: () => { GT.tools.open('house'); GT.tools.act('house', 'putt'); } },
  ];
  // What the strip at the top is already asking for. She does not say the same thing twice.
  const SAME = { hands: 'keeper', sick: 'keeper', tired: 'cut', mower: 'mower', tine: 'air', thirst: 'sprink', loo: 'toilet', skint: 'debt', cheap: 'fee', dear: 'fee', packed: 'hole' };
  let quiet = 0;
  function advise(dt) {
    quiet -= dt; const S = GT.S, W = GT.W; if (quiet > 0 || tip || !S || GT.free() && !holes() || GT.settings.advice === false || (W.event && W.event.state === 'live') || GT.tools.wants() || GT.tools.on) return; quiet = 2.5; if (S.day * 15 + S.tod - (S.flags.advised || -99) < 5) return;
    for (const a of ADVICE) { if (GT.settings.next !== false && SAME[a.key] && S.flags.next === SAME[a.key]) continue; if (S.day - (S.flags['adv_' + a.key] === undefined ? -99 : S.flags['adv_' + a.key]) < a.gap) continue; let q; try { q = a.if(W); } catch (e) { console.error(e); continue; } if (!q) continue; S.flags['adv_' + a.key] = S.day; S.flags.advised = S.day * 15 + S.tod; tip = { text: a.text(W, q), fix: a.fix && a.fix(W, q), go: () => a.go(GT.W, q), W }; return; }
  }
  let step = -1, shown = null, tip = null, wait = 0;
  const box = $('coach');
  function show(text, say, skip, fix) {
    const key = text + say + fix; if (shown === key) return; shown = key;
    box.innerHTML = `<canvas width="288" height="396" aria-hidden="true"></canvas><div class="say" role="status"><h3>Morag, head greenkeeper</h3><p>${text}</p><div class="wrap">${skip ? '<button class="small plain" data-g="skip">Skip the tour</button>' : '<span></span>'}${say ? `<button class="small ${fix ? '' : 'main'}" data-g="next">${say}</button>` : ''}${fix ? `<button class="small main" data-g="fix">${fix}</button>` : ''}</div></div>`; box.hidden = false;
    const g = box.querySelector('canvas').getContext('2d'); g.translate(144, 372); if (GT.drawPerson) try { GT.drawPerson(g, LOOK, 330, { pose: 'stand', face: 0.7, t: 0 }); } catch (e) { console.error(e); }
  }
  const hide = () => { if (shown) { shown = null; box.hidden = true; box.innerHTML = ''; } };
  GT.guide = {
    land() { GT.tools.open('land'); showLand(); },
    start() { step = 0; GT.S.flags.guide = 0; }, stop() { step = -1; if (GT.S) GT.S.flags.guide = -1; tip = null; hide(); },
    resume() { const f = GT.S && GT.S.flags.guide; step = f === undefined ? -1 : f; tip = null; hide(); }, hide,
    // Called a few times a second while the club is on screen.
    tick(dt) {
      if (!GT.S || GT.S.demo || (GT.play && GT.play.on)) return hide(); wait -= dt; const s = STEPS[step];
      if (s) { if (s.done && s.done()) return next(!!s.fix); if (s.when && !s.when()) return tip ? showTip() : hide(); if (GT.phone && GT.phone() && GT.panels.name) return hide(); return show((GT.S.flags.moved && s.again) || s.text, s.say, !s.last && !s.fix, s.fix); }
      if (tip && tip.W && tip.W !== GT.W) tip = null; if (!tip && fresh.length && !GT.tools.on) tip = fresh.shift(); if (!tip) advise(dt); if (tip) showTip(); else hide();
    },
  };
  const showTip = () => { if (GT.phone && GT.phone() && (GT.panels.name || GT.tools.placing())) return hide(); show(tip.text, tip.fix ? 'Not now' : 'Right', false, tip.fix); };
  // The very first golfers turn up a few seconds after the first hole opens, so there is something to watch.
  let first = 0; GT.on('holes', () => { if (GT.S && !GT.S.demo && GT.S.day === 0 && !GT.S.flags.firstPair && holes() === 1 && GT.S.tod < 17) { GT.S.flags.firstPair = true; first = 4; } });
  GT.systems.push({ name: 'first pair', reset() { first = 0; }, step(dt) { if (!(first > 0)) return; first -= dt; if (first > 0) return; if (holes() && !GT.golfers.length) GT.spawnGroup({ kind: 'visitor', players: [GT.newPerson(), GT.newPerson()] }); } });
  function next(no) { const s = STEPS[step]; hide(); if (s && s.go && !no) s.go(); step = s && s.last ? -1 : step + 1 + (no && s ? s.skip || 0 : 0); GT.S.flags.guide = step; GT.emit('guide', step); }
  box.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; if (GT.sound && GT.sound.ui) GT.sound.ui('tap'); if (b.dataset.g === 'skip') return GT.guide.stop(); const mine = tip && (step < 0 || !STEPS[step] || (STEPS[step].when && !STEPS[step].when())); if (b.dataset.g === 'fix' && !mine) return next(); if (b.dataset.g === 'fix') { const t = tip; tip = null; hide(); const r = t && t.go(); if (r && r.ok === false && r.why) GT.note(r.why, 'bad'); GT.panels.refresh(); return; } if (mine) { tip = null; hide(); } else next(!!(STEPS[step] && STEPS[step].fix)); });
  for (const t of TIPS) GT.on(t.on, d => { if (!GT.S || GT.S.demo || GT.S.flags['tip_' + t.key] || GT.S.mode === 'sandbox' || tip || !t.if(d)) return; if (step >= 0 && STEPS[step] && !STEPS[step].when) return; GT.S.flags['tip_' + t.key] = true; tip = t; });
  // Something new has come to the club (stages.js).
  let fresh = []; GT.on('opened', q => { if (GT.S && !GT.S.demo) { GT.tell(`New at the club: ${q.name.charAt(0).toLowerCase() + q.name.slice(1)}.`, 'good'); if (q.text) fresh.push({ text: q.text, fix: q.button, go: q.go, W: GT.W }); } }); GT.on('enter', () => { fresh = []; });
  GT.on('played', () => { if (GT.S && !GT.S.demo) GT.S.flags.played = true; });
  GT.on('enter', () => GT.guide.resume());
})();
