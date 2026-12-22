/* The start screen: continue, begin or reset the one career, settings, and how to play. The settings
 * are kept apart from the career, so a reset leaves them alone. This file loads first, in the head of
 * the page, so that the chosen look is there before anything is drawn. */
(function (root) {
  'use strict';
  const RM = root.RM = root.RM || {}, KEY = 'pitwall-settings-1', OLD = 'pitwall-sound';

  /* ---------- settings ---------- */
  const CHOICES = {
    sound: [[true, 'On'], [false, 'Off']],
    laps: [[8, 'Short', '8 laps'], [15, 'Normal', '15 laps'], [25, 'Long', '25 laps']],
    speed: [[1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']],
    look: [['auto', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']]
  }, FIRST = { sound: true, laps: 15, speed: 1, look: 'auto' };
  // What was stored, with anything missing or odd put back to normal. `sound` is where it was kept before there were settings.
  RM.readSettings = (raw, sound) => { let q = null; try { q = JSON.parse(raw); } catch (e) { /* damaged: start afresh */ } const o = Object.assign({}, FIRST, sound === 'off' ? { sound: false } : null); for (const k in FIRST) if (q && CHOICES[k].some(c => c[0] === q[k])) o[k] = q[k]; return o; };
  const get = k => { try { return root.localStorage.getItem(k); } catch (e) { return null; /* no storage: play with the defaults */ } };
  RM.settings = RM.readSettings(get(KEY), get(OLD));
  const wear = () => { if (root.document) root.document.documentElement.style.colorScheme = RM.settings.look === 'auto' ? '' : RM.settings.look; };
  RM.choose = (k, v) => { RM.settings[k] = v; try { root.localStorage.setItem(KEY, JSON.stringify(RM.settings)); } catch (e) { /* it still counts until the page closes */ } wear(); };
  wear();

  const WHAT = [
    ['sound', 'Sound', 'Engines, wind, tyres and the radio.'],
    ['laps', 'Race length', 'About 13, 24 or 40 minutes at 1×. Tyres and fuel are scaled to match, so expect 1, 2 or 3 stops.'],
    ['speed', 'Game speed', 'How fast qualifying and races run when they begin. You can change it at any time while they do.'],
    ['look', 'Look', '']
  ];

  /* ---------- how to play ---------- */
  const GUIDE = [
    ['A race weekend', [
      ['Before qualifying', 'Choose each car\'s fuel and a sponsor target. Practice runs by itself.'],
      ['Qualifying', 'Twelve minutes, three new sets of tyres for each car, and the best lap counts. You carry the fuel you will start the race with, so a light car is quicker now but stops sooner.'],
      ['The race', 'You start on the tyres that did your best lap, as worn as they are. From there you give the orders and call the stops. Points go to the top ten.']]],
    ['Tyres', [
      ['Types', 'Softs are quickest and wear out soonest, hards last longest. In the rain you need intermediates, or wets when it pours.'],
      ['Two types', 'In a dry race each car must use two different types of dry tyre, so it has to stop at least once. Finishing on one type adds 30 seconds. If you have used a rain tyre, the rule no longer counts.'],
      ['Looking after them', 'Pushing cold tyres tears them, overheating blisters them, and a locked wheel leaves a flat spot that stays until you change them.'],
      ['Off the line', 'Loose rubber gathers beside the racing line. It sticks to the tyres and costs grip.']]],
    ['Fuel and pit stops', [
      ['Fuel', 'Weight costs time on every lap. It goes in at 9 kg a second while the tyres are changed, so a big load means a longer stop.'],
      ['Your second car', 'The engineer runs it: pace, battery and stops. Give it any order and you take over, for that race or until you hand it back. You can hand over the first car too.'],
      ['When to stop', 'Your engineer says when to stop, wait or attack, and how sure they are. They can be wrong, so accept or ignore each call.'],
      ['Safety car', 'A stop costs about half as much. The field bunches up, and nobody may pass until the line at the restart.']]],
    ['Battery and DRS', [
      ['Charge', 'Stores energy and costs a little speed.'],
      ['Boost', 'Spends it, but only within a second of the car in front. It is for attacking, never for defending. Leave it on and it waits for its chance.'],
      ['DRS', 'Opens by itself within a second of the car ahead, from lap 2, in the marked zones, on a dry track.']]],
    ['Orders to your drivers', [
      ['Pace', 'Harder driving uses more of the grip. Flat out wears tyres almost twice as fast and invites mistakes.'],
      ['Engine', 'Rich adds power and burns 14% more fuel. Lean stretches a stint.'],
      ['Racing', 'Attack takes more risks to pass. Defend covers the inside before corners, which costs time.'],
      ['Team', 'Hold places stops your drivers fighting each other. Swap lets the one behind through, and the one in front will not enjoy it.'],
      ['Damage', 'A broken front wing costs grip until it is changed, which takes 8.5 seconds. Penalties are served at the next stop, or added at the flag.']]],
    ['Between races', [
      ['Factory', 'Share your people out over six areas. Upgrades arrive by themselves and some fail. More people make them sooner and likelier.'],
      ['Special parts', 'Now and then a team finds a gap in the rules and is a step ahead. Put people on copying it, and you have it in about five races. Work on next year\'s car raises your own chance of finding one.'],
      ['New rules', 'They come in season 3 and every third season after it. Everyone starts again, and early work on the new car counts for most.'],
      ['Money', 'Results and sponsors pay for people, drivers and buildings. What people cost counts towards the cost cap, and going over it brings a fine and lost points.'],
      ['Rain radar', 'Shows real showers moving with the wind. The forecast gets surer as rain gets closer.']]]
  ];
  RM.guide = GUIDE;

  /* ---------- the screen ---------- */
  /* `app` is what the season file lends it: career() describes the saved career or returns null, and
   * show, carryOn, begin and wipe do what their buttons say. */
  RM.menu = function (app) {
    const $ = id => document.getElementById(id), M = {}; let view = 'main';
    const seasons = n => n === 1 ? '1 season' : n + ' seasons', title = (t, back) => `<header><h2 tabindex="-1">${t}</h2>${back ? '<button data-to="main" class="back">Back</button>' : ''}</header>`;
    const PAGES = {
      main(c) {
        if (!c) return `${title('Run a racing team')}<p class="lead">Found a two-car team, sign two drivers and take on nine rivals with 99 seasons of history behind them. You decide the fuel, the tyres, the stops and where your people work. Your drivers do the rest.</p><canvas id="mCar" aria-hidden="true"></canvas>`;
        return `${title(c.team)}<canvas id="mCar" aria-hidden="true"></canvas><dl class="facts"><div><dt>Season</dt><dd>${c.season}</dd></div><div><dt>${c.over ? 'Races' : 'Next race'}</dt><dd>${c.over ? 'All ' + c.races + ' run' : `${c.race} of ${c.races}`}</dd></div><div><dt>Position</dt><dd>${c.place ? 'P' + c.place : 'No points yet'}</dd></div><div><dt>${c.debt ? 'In debt' : 'In the bank'}</dt><dd>${c.money}</dd></div></dl><p>${c.lap ? `Race ${c.race}${c.at ? ' at ' + c.at : ''} is saved on lap ${c.lap} of ${c.laps}, ready to go on.` : c.over ? 'The season is over and the next one is waiting.' : `Race ${c.race}${c.at ? ' is at ' + c.at : ' is next'}${c.grid ? ', and qualifying is done' : ''}.`}</p>`;
      },
      new: c => `${title('Start a new career?', true)}<p class="lead">You will found a new team in a new world with its own history. It takes the place of ${c.team}, your career of ${seasons(c.seasons)}.</p><p>${c.team} stays saved until you press the start button on the next page, so you can still turn back there.</p><p class="row"><button id="mNewYes" class="main">New career</button><button data-to="main">Keep ${c.team}</button></p>`,
      reset: c => `${title('Reset your career?', true)}<p class="lead">This deletes ${c.team} for good: ${seasons(c.seasons)} of results, the money, both drivers, the factory and the record book${c.lap ? `, and the race saved on lap ${c.lap}` : ''}.</p><p>Your settings stay as they are. A reset cannot be undone.</p><p class="row"><button id="mResetYes" class="main">Delete ${c.team}</button><button data-to="main">Keep ${c.team}</button></p>`,
      settings(c) {
        return title('Settings', true) + WHAT.map(w => `<section class="setting"><h3 id="set-${w[0]}">${w[1]}</h3><div class="seg" role="group" aria-labelledby="set-${w[0]}" data-set="${w[0]}">${CHOICES[w[0]].map((q, i) => `<button data-i="${i}" aria-pressed="${RM.settings[w[0]] === q[0]}">${q[1]}${q[2] ? `<small>${q[2]}</small>` : ''}</button>`).join('')}</div>${w[2] ? `<p class="note">${w[2]}</p>` : ''}${w[0] === 'laps' && c && c.fixed && c.fixed !== RM.settings.laps ? `<p class="note"><b>Race ${c.race} stays at ${c.fixed} laps, because its qualifying is done.</b></p>` : ''}</section>`).join('');
      },
      help: () => title('How to play', true) + `<div class="guide">${GUIDE.map(g => `<section><h3>${g[0]}</h3><dl>${g[1].map(q => `<dt>${q[0]}</dt><dd>${q[1]}</dd>`).join('')}</dl></section>`).join('')}</div>`
    };
    function car(c) {
      const cv = $('mCar'); if (!cv || !cv.clientWidth) return; const d = Math.min(2, root.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, k = Math.min(w / 7, h / 2.75); cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      const g = cv.getContext('2d'); g.scale(d, d); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h - 10); g.lineTo(w, h - 10); g.stroke(); g.translate(w / 2, h / 2 - 3); g.scale(k, k); RM.drawCar(g, { tyre: { c: 'S' }, id: 0 }, { col: c ? c.col : '#d3122a', alt: c ? c.alt : '#f4f2ec' }, null);
    }
    function draw(focus) {
      const c = app.career(), has = !!c; if (!has && (view === 'new' || view === 'reset')) view = 'main';
      $('menu').dataset.view = view; $('mGo').hidden = $('mReset').hidden = !has; $('mNew').classList.toggle('main', !has); $('mGo').innerHTML = `Continue career${has ? `<small>${c.lap ? `Race ${c.race} is saved on lap ${c.lap}` : `Season ${c.season}, ${c.over ? 'finished' : `race ${c.race} of ${c.races}`}`}</small>` : ''}`;
      for (const [id, v] of [['mNew', 'new'], ['mReset', 'reset'], ['mSet', 'settings'], ['mHelp', 'help']]) $(id).setAttribute('aria-expanded', view === v);
      $('mPane').innerHTML = PAGES[view](c); if (view === 'main') car(c); if (focus) { const h = $('mPane').querySelector('h2'); if (h) h.focus({ preventScroll: true }); root.scrollTo(0, 0); }
    }
    const go = v => { const was = view; view = v; draw(v !== 'main'); if (v === 'main' && was !== 'main') { const b = $({ new: 'mNew', reset: 'mReset', settings: 'mSet', help: 'mHelp' }[was]); if (b && !b.hidden) b.focus(); } };
    // Making a world takes a moment, so say so first.
    const begin = () => { $('mNew').disabled = true; $('mPane').innerHTML = `${title('Setting up the world')}<p class="lead" role="status">99 seasons are being raced before you arrive.</p>`; $('menu').dataset.view = 'wait'; setTimeout(() => { $('mNew').disabled = false; view = 'main'; app.begin(); }, 60); };
    M.open = v => { view = v || 'main'; app.show(); draw(!!v); };
    M.redraw = () => draw(false);
    $('menu').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const s = b.parentElement.dataset.set;
      if (s) { RM.choose(s, CHOICES[s][b.dataset.i][0]); draw(false); const n = $('mPane').querySelector(`[data-set="${s}"] [data-i="${b.dataset.i}"]`); if (n) n.focus({ preventScroll: true }); }
      else if (b.dataset.to) go(b.dataset.to); else if (b.id === 'mGo') app.carryOn(); else if (b.id === 'mNew') app.career() ? go('new') : begin(); else if (b.id === 'mNewYes') begin();
      else if (b.id === 'mReset') go('reset'); else if (b.id === 'mResetYes') { app.wipe(); view = 'main'; draw(true); } else if (b.id === 'mSet') go('settings'); else if (b.id === 'mHelp') go('help');
    });
    $('menu').addEventListener('keydown', e => { if (e.key === 'Escape' && view !== 'main') go('main'); });
    root.addEventListener('resize', () => { if (!$('menu').hidden && view === 'main') car(app.career()); });
    return M;
  };
})(typeof window !== 'undefined' ? window : globalThis);
