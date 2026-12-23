/* Morag Peat, head greenkeeper, who walks you through your first hole and has something to say when things go wrong.
 * Steps wait for the player to do the thing; tips turn up once each. */
(function () {
  'use strict';
  const GT = globalThis.GT, $ = id => document.getElementById(id);
  const LOOK = { skin: 1, hair: 4, style: 3, shirt: '#2f7d3a', legs: '#5b4a3a', hat: 4, hatCol: '#7d6a4f', pattern: 2 };
  const holes = () => GT.W.holes.length, staff = k => GT.W.staff.filter(s => s.kind === k).length;
  // text; when: do not show before this is true; done: move on by itself when this is true; say: the button, if the player moves on by hand.
  const STEPS = [
    { text: 'I’m Morag. I looked after this place for the last owner, until he ran off with the lawnmower. You have a shed, a field and a loan offer. Shall we build a golf hole?', say: 'Let’s build one', go: () => GT.tools.open('hole') },
    { text: 'Press <b>New hole</b>, then tap where the tee should go and where the green should go. About 150 yards is plenty for a first one. Check the price before you build it.', when: () => !GT.tools.placing(), done: () => holes() > 0 },
    { text: 'That’s a golf hole, more or less. People will come through the gate, pay at the shed and play it. The buttons by the clock make time go faster.', say: 'I’ll watch', go: () => { GT.tools.close(); if (GT.speed < 1) GT.setSpeed(1); } },
    { text: 'Here they come. <b>Tap a golfer</b> to see what they’re thinking. They’re not shy.', when: () => GT.golfers && GT.golfers.some(g => (g.card || []).length || g.strokes > 0), done: () => GT.panels.name === 'golfer', say: 'Later' },
    { text: 'All those feet wear the grass out. Open <b>Club</b>, then <b>Staff</b>, and hire a greenkeeper. I supervise. I don’t mow.', when: () => GT.S.tod > 11 || GT.S.day > 0, done: () => staff('green') > 0, say: 'Not yet' },
    { text: 'One hole gets dull. Three makes a round, and people pay for each hole they play. Try a longer one with a bend in it, and leave room for more.', done: () => holes() >= 3, say: 'I’ll get to it' },
    { text: 'You can play any hole yourself, from <b>Play</b>. The club stops while you do, so nobody sees.', when: () => holes() >= 2, done: () => GT.S.flags.played, say: 'Good to know' },
    { text: 'Golfers get hungry and need the toilet, usually at once. A <b>snack bar</b> and <b>toilets</b> near the middle of the round pay for themselves in goodwill.', when: () => GT.S.day >= 1 || holes() >= 3, done: () => GT.W.builds.some(b => b.type === 'snack'), say: 'Noted' },
    { text: 'The <b>Club</b> page lists what your second star needs. Get that and the driving range salesman will take our calls. I’ll be in the shed if you want me.', say: 'Thanks, Morag', last: true },
  ];
  // Things worth saying once, when they first happen.
  const TIPS = [
    { key: 'poor', on: 'dayEnd', if: () => !GT.free() && GT.S.money < 4000 && GT.S.day > 1, text: 'We’re nearly out of money. The bank will lend more, from <b>Club</b>, <b>Money</b>. A hole that costs less than it earns would be better.' },
    { key: 'gopher', on: 'mess', if: d => d && d.m && d.m.kind === 'hole', text: 'A gopher. It has dug up a fairway and it isn’t sorry. A greenkeeper will fill it in when they get there.' },
    { key: 'goose', on: 'mess', if: d => d && d.m && d.m.kind === 'poo', text: 'Geese. I won’t describe it. Greenkeepers clean up after them and a marshal keeps them off.' },
    { key: 'storm', on: 'sky', if: k => k && k.kind === 'storm', text: 'Thunder. Most people have the sense to go home, and the rest hold metal sticks in the air. Tomorrow will be quiet too if the ground is sodden.' },
    { key: 'dry', on: 'dayStart', if: () => holes() && GT.courseCondition && GT.courseCondition(GT.W) < 0.5, text: 'The grass is suffering. It wants another greenkeeper, or sprinklers if it’s dry. People don’t pay to putt on toast.' },
    { key: 'plots', on: 'dayStart', if: () => holes() >= 4, text: 'We’re running out of field. The farmer sells land by the plot: <b>Build</b>, then <b>Land</b>.' },
    { key: 'fee', on: 'dayStart', if: () => GT.feeFair && holes() >= 3 && GT.W.fee < GT.feeFair(GT.W) * 0.7, text: 'We could charge more than that. Look at <b>Club</b>, <b>Prices</b>, and watch what people say about it.' },
  ];
  let step = -1, shown = null, tip = null, wait = 0;
  const box = $('coach');
  function show(text, say, skip) {
    const key = text + say; if (shown === key) return; shown = key;
    box.innerHTML = `<canvas width="288" height="396" aria-hidden="true"></canvas><div class="say" role="status"><h3>Morag, head greenkeeper</h3><p>${text}</p><div class="wrap">${skip ? '<button class="small plain" data-g="skip">Skip the tour</button>' : '<span></span>'}${say ? `<button class="small main" data-g="next">${say}</button>` : ''}</div></div>`; box.hidden = false;
    const g = box.querySelector('canvas').getContext('2d'); g.translate(144, 372); if (GT.drawPerson) try { GT.drawPerson(g, LOOK, 330, { pose: 'stand', face: 0.7, t: 0 }); } catch (e) { console.error(e); }
  }
  const hide = () => { if (shown) { shown = null; box.hidden = true; box.innerHTML = ''; } };
  GT.guide = {
    start() { step = 0; GT.S.flags.guide = 0; }, stop() { step = -1; if (GT.S) GT.S.flags.guide = -1; tip = null; hide(); },
    resume() { const f = GT.S && GT.S.flags.guide; step = f === undefined ? -1 : f; tip = null; hide(); }, hide,
    // Called a few times a second while the club is on screen.
    tick(dt) {
      if (!GT.S || GT.S.demo || (GT.play && GT.play.on)) return hide(); wait -= dt; const s = STEPS[step];
      if (s) { if (s.done && s.done()) return next(); if (s.when && !s.when()) return tip ? showTip() : hide(); if (GT.phone && GT.phone() && GT.panels.name) return hide(); return show(s.text, s.say, !s.last); }
      if (tip) showTip(); else hide();
    },
  };
  const showTip = () => { if (GT.phone && GT.phone() && GT.panels.name) return hide(); show(tip.text, 'Right', false); };
  function next() { const s = STEPS[step]; hide(); if (s && s.go) s.go(); step = s && s.last ? -1 : step + 1; GT.S.flags.guide = step; GT.emit('guide', step); }
  box.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; if (GT.sound && GT.sound.ui) GT.sound.ui('tap'); if (b.dataset.g === 'skip') return GT.guide.stop(); if (tip && (step < 0 || !STEPS[step] || (STEPS[step].when && !STEPS[step].when()))) { tip = null; hide(); } else next(); });
  for (const t of TIPS) GT.on(t.on, d => { if (!GT.S || GT.S.demo || GT.S.flags['tip_' + t.key] || GT.S.mode === 'sandbox' || tip || !t.if(d)) return; if (step >= 0 && STEPS[step] && !STEPS[step].when) return; GT.S.flags['tip_' + t.key] = true; tip = t; });
  GT.on('played', () => { if (GT.S && !GT.S.demo) GT.S.flags.played = true; });
  GT.on('enter', () => GT.guide.resume());
})();
