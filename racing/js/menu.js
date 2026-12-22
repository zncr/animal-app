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
    look: [['auto', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']],
    cloud: [[true, 'On'], [false, 'Off']]                      // the automatic backup: chosen on its own page, where it can be done at all
  }, FIRST = { sound: true, laps: 15, speed: 1, look: 'auto', cloud: true };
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
      ['Your second car', 'The engineer runs it: pace, battery and stops. Give it any order and you take over, for that race or until you hand it back. You can hand over the first car too, or press “Skip race” and see only the result.'],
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
      ['New rules', 'They come in season 3 and every third season after it. Everyone starts again with under a tenth of the old gaps left, and work done on the new car the season before counts for most. Rivals move about half their people onto it too.'],
      ['Calendar', 'Ten circuits out of 26. Each winter one or two leave and others take their places. A circuit that comes back still has its lap record.'],
      ['Where the time went', 'After every race, each car\'s gap to the winner, the car ahead or your other car is split into what caused it. Look there first when you wonder what to change.'],
      ['Drivers', 'Ten points of speed are worth almost a second a lap, and more in the rain. A consistent driver makes fewer mistakes and is easier on tyres. The best cost several times what a good one does and only join strong teams, though anyone without a seat is less choosy.'],
      ['Money', `Results and sponsors pay for people, drivers and buildings, and sponsors add ${RM.WIN}m for every race you win. What people cost counts towards the cost cap, which pays for ${Math.round(RM.CAP / RM.PAY / 10)} people all season. Going over it brings a fine and lost points.`],
      ['Keeping your career', 'Inside Claude it is saved online by itself, and is there when you open this page on another device. “Back up or load” on the start screen shows when it was last saved, and also makes files you can keep.'],
      ['Rain radar', 'Shows real showers moving with the wind. The forecast gets surer as rain gets closer.']]]
  ];
  RM.guide = GUIDE;

  /* ---------- the screen ---------- */
  /* `app` is what the season file lends it: career() describes the saved career or returns null, and
   * show, carryOn, begin and wipe do what their buttons say. copy() packs the career up, peek(q) describes
   * a copy and put(q) makes it the career, or returns false and changes nothing. cloud is the automatic
   * backup (cloud.js). */
  RM.menu = function (app) {
    const $ = id => document.getElementById(id), M = {}; let view = 'main', found = null, note = '', gone = '', packed = null, short = '', saver;      // found: a copy that has been read; saver: how a file is saved here, null if it cannot be
    const seasons = n => n === 1 ? '1 season' : n + ' seasons', title = (t, back) => `<header><h2 tabindex="-1">${t}</h2>${back ? '<button data-to="main" class="back">Back</button>' : ''}</header>`;
    const PAGES = {
      main(c) {
        if (!c) return `${title('Run a racing team')}<p class="lead">Found a two-car team, sign two drivers and take on nine rivals with 99 seasons of history behind them. You decide the fuel, the tyres, the stops and where your people work. Your drivers do the rest.</p><p id="mCloud" class="note"></p><canvas id="mCar" aria-hidden="true"></canvas>`;
        return `${title(c.team)}<canvas id="mCar" aria-hidden="true"></canvas><dl class="facts"><div><dt>Season</dt><dd>${c.season}</dd></div><div><dt>${c.over ? 'Races' : 'Next race'}</dt><dd>${c.over ? 'All ' + c.races + ' run' : `${c.race} of ${c.races}`}</dd></div><div><dt>Position</dt><dd>${c.place ? 'P' + c.place : 'No points yet'}</dd></div><div><dt>${c.debt ? 'In debt' : 'In the bank'}</dt><dd>${c.money}</dd></div></dl><p>${c.lap ? `Race ${c.race}${c.at ? ' at ' + c.at : ''} is saved on lap ${c.lap} of ${c.laps}, ready to go on.` : c.over ? 'The season is over and the next one is waiting.' : `Race ${c.race}${c.at ? ' is at ' + c.at : ' is next'}${c.grid ? ', and qualifying is done' : ''}.`}</p><p id="mCloud" class="note"></p>`;
      },
      new: c => `${title('Start a new career?', true)}<p class="lead">You will found a new team in a new world with its own history. It takes the place of ${c.team}, your career of ${seasons(c.seasons)}.</p><p>${c.team} stays saved until you press the start button on the next page, so you can still turn back there.</p><p class="row"><button id="mNewYes" class="main">New career</button><button data-to="main">Keep ${c.team}</button></p>`,
      reset: c => `${title('Reset your career?', true)}<p class="lead">This deletes ${c.team} for good: ${seasons(c.seasons)} of results, the money, both drivers, the factory and the record book${c.lap ? `, and the race saved on lap ${c.lap}` : ''}.${kept() ? ' The copy online is deleted too.' : ''}</p><p>Your settings stay as they are. A reset cannot be undone.</p><p class="row"><button id="mResetYes" class="main">Delete ${c.team}</button><button data-to="main">Keep ${c.team}</button></p>`,
      backup: c => `${title(c ? 'Back up or load' : 'Load a career', true)}<section id="bAuto" class="setting" hidden><h3 id="set-cloud">Automatic backup</h3><p>Saves your career online as you play, where only you can open it. Open this page on another device while signed in to Claude, and carry on from there.</p><div class="seg" role="group" aria-labelledby="set-cloud" data-set="cloud">${CHOICES.cloud.map((q, i) => `<button data-i="${i}" aria-pressed="${RM.settings.cloud === q[0]}">${q[1]}</button>`).join('')}</div><p id="bCloud" class="note" role="status"></p></section>${c ? `<section class="setting"><h3>Keep a copy</h3><p><span id="bWhy"></span>${c.lap ? ` The race saved on lap ${c.lap} goes with it.` : ''}</p><p class="row"><button id="bSave" class="main">Save to a file</button><button id="bCopy">Copy as text</button></p><p id="bSaid" class="note" role="status"></p><textarea id="bText" rows="4" readonly hidden aria-label="Your career as text"></textarea></section>` : ''}<section class="setting"><h3>Load a copy</h3><p>Choose a file you saved, or paste a career you copied as text. You will see what is in it before anything changes.</p><p class="row"><label class="btn">Choose a file<input type="file" id="bFile"></label></p><label for="bPaste" class="note">Copied text</label><textarea id="bPaste" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><p class="row"><button id="bRead">Read the text</button></p><p id="bErr" class="k-bad" role="alert"></p></section>`,
      load(c) {
        const q = app.peek(found), day = new Date(found.saved); return `${title(`Load ${q.team}?`, true)}<p class="lead">Season ${q.season}, ${q.over ? 'finished' : `race ${q.race} of ${q.races}`}${q.lap ? `, saved on lap ${q.lap}` : ''}, with ${q.debt ? `a debt of ${q.money}` : `${q.money} in the bank`}.${isNaN(day) ? '' : ` The copy was made on ${day.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`}</p>${c ? `<p>It takes the place of ${c.team}, your career of ${seasons(c.seasons)}. Save a copy of ${c.team} first if you may want it back.</p>` : ''}<p class="row"><button id="mLoadYes" class="main">Load ${q.team}</button><button data-to="${c ? 'main' : 'backup'}">${c ? `Keep ${c.team}` : 'Not now'}</button></p>`;
      },
      // Two devices have each gone their own way, or the other one is ahead.
      pick(c) {
        const p = app.cloud.pair, q = app.peek(p.q), at = when(p.far.at), next = k => k.over ? 'All run' : `Race ${k.race} of ${k.races}${k.lap ? `, lap ${k.lap}` : ''}`, row = (h, a, b) => `<tr><th scope="row">${h}</th><td>${a}</td><td>${b}</td></tr>`;
        return `${title(p.spare ? 'Carry on from your other device?' : 'Which copy do you want?')}<p class="lead">${p.spare ? `You played on another device${at ? `, last ${at}` : ''}. Nothing has changed on this one since, so you lose nothing by taking that copy.` : 'You have played on two devices, and they no longer match. You can keep one copy, and it takes the place of the other.'}</p><table class="pick"><thead><tr><td></td><th scope="col">This device</th><th scope="col">Online${at ? `<small>Saved ${at}</small>` : ''}</th></tr></thead><tbody>${row('Team', c.team, q.team)}${row('Season', c.season, q.season)}${row('Next race', next(c), next(q))}${row('Money', (c.debt ? 'Debt of ' : '') + c.money, (q.debt ? 'Debt of ' : '') + q.money)}</tbody></table><p class="row"><button id="pThere" class="main">Use the online copy</button><button id="pHere"${p.spare ? '' : ' class="main"'}>Keep this device’s</button><button id="pLater">Decide later</button></p><p class="note">${p.spare ? '' : 'To be safe you can first save this device’s copy to a file, under “Back up or load”. '}Until you decide, nothing is saved online.</p>`;
      },
      settings(c) {
        return title('Settings', true) + WHAT.map(w => `<section class="setting"><h3 id="set-${w[0]}">${w[1]}</h3><div class="seg" role="group" aria-labelledby="set-${w[0]}" data-set="${w[0]}">${CHOICES[w[0]].map((q, i) => `<button data-i="${i}" aria-pressed="${RM.settings[w[0]] === q[0]}">${q[1]}${q[2] ? `<small>${q[2]}</small>` : ''}</button>`).join('')}</div>${w[2] ? `<p class="note">${w[2]}</p>` : ''}${w[0] === 'laps' && c && c.fixed && c.fixed !== RM.settings.laps ? `<p class="note"><b>Race ${c.race} stays at ${c.fixed} laps, because its qualifying is done.</b></p>` : ''}</section>`).join('');
      },
      help: () => title('How to play', true) + `<div class="guide">${GUIDE.map(g => `<section><h3>${g[0]}</h3><dl>${g[1].map(q => `<dt>${q[0]}</dt><dd>${q[1]}</dd>`).join('')}</dl></section>`).join('')}</div>`
    };
    const when = at => { const d = new Date(at), n = new Date(); return isNaN(d) || !at ? '' : `${d.toDateString() === n.toDateString() ? 'today' : 'on ' + d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })} at ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`; }, kept = () => ['saved', 'saving', 'late'].includes(app.cloud.state);
    // How the automatic backup is doing, in a line under the career and on its own page. Written in place, so nothing the player is doing is disturbed.
    function cloud() {
      const K = app.cloud, s = K.state, has = !!app.career(), at = when(K.at), a = $('mCloud'), b = $('bCloud'), choose = '<button data-to="pick">Choose</button>'; if (view === 'pick' && !K.pair) return $('menu').hidden || go('main');
      if (b) { $('bAuto').hidden = s === 'none'; if ($('bWhy')) $('bWhy').textContent = s === 'none' ? 'Your career is stored in this browser only. With a copy you can get it back if that is ever cleared, or carry on with it on another device.' : 'A copy of your own lets you go back to this moment later, or pass the career on.'; }
      const text = { look: has ? 'Looking online for a newer copy.' : 'Looking online for your career.', saving: 'Saving online.', saved: at ? `Saved online ${at}.` : 'Saved online.', idle: has ? 'It will be saved online when you play on.' : '', hold: 'There is a different copy online. Go back to the start screen to choose between them.', ask: 'You have played on another device as well, and there are two copies now.', late: 'The online copy is out of reach. Your career is safe in this browser, and this page keeps trying.', full: 'There is no room left online, so your career is stored in this browser only.', odd: K.why }[s] || '';
      if (a) a.innerHTML = s === 'ask' ? text + choose : s === 'hold' && !has ? '' : text; if (b) b.innerHTML = s === 'off' ? `${gone || 'Your career is stored in this browser only.'}${gone ? '' : '<button id="bErase">Delete the copy online</button>'}` : s === 'ask' ? text + choose : s === 'odd' && has ? text + '<button id="bOver">Replace it with this career</button>' : text || 'Nothing to save yet.';
    }
    function car(c) {
      const cv = $('mCar'); if (!cv || !cv.clientWidth) return; const d = Math.min(2, root.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, k = Math.min(w / 7, h / 2.75); cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      const g = cv.getContext('2d'); g.scale(d, d); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h - 10); g.lineTo(w, h - 10); g.stroke(); g.translate(w / 2, h / 2 - 3); g.scale(k, k); RM.drawCar(g, { tyre: { c: 'S' }, id: 0 }, { col: c ? c.col : '#d3122a', alt: c ? c.alt : '#f4f2ec' }, null);
    }
    function draw(focus) {
      const c = app.career(), has = !!c; if (!has && (view === 'new' || view === 'reset')) view = 'main'; if (view === 'load' && !found) view = 'backup'; if (view === 'pick' && !(has && app.cloud.pair)) view = 'main';
      $('menu').dataset.view = view; $('mGo').hidden = $('mReset').hidden = !has; $('mNew').classList.toggle('main', !has); $('mGo').innerHTML = `Continue career${has ? `<small>${c.lap ? `Race ${c.race} is saved on lap ${c.lap}` : `Season ${c.season}, ${c.over ? 'finished' : `race ${c.race} of ${c.races}`}`}</small>` : ''}`;
      for (const [id, v] of [['mNew', 'new'], ['mKeep', 'backup'], ['mReset', 'reset'], ['mSet', 'settings'], ['mHelp', 'help']]) $(id).setAttribute('aria-expanded', view === v);
      $('mKeep').textContent = has ? 'Back up or load' : 'Load a career'; $('mPane').innerHTML = PAGES[view](c); if (view === 'main') { car(c); if (note) { $('mPane').querySelector('header').insertAdjacentHTML('afterend', '<p class="k-good" role="status"></p>'); $('mPane').querySelector('.k-good').textContent = note; note = ''; } } if (view === 'backup' && has) ready(); cloud(); if (focus) { const h = $('mPane').querySelector('h2'); if (h) h.focus({ preventScroll: true }); root.scrollTo(0, 0); }
    }
    const go = v => { const was = view; view = v; gone = ''; draw(v !== 'main'); if (v === 'main') app.cloud.wake(); if (v === 'main' && was !== 'main') { const b = $({ new: 'mNew', backup: 'mKeep', load: 'mKeep', reset: 'mReset', settings: 'mSet', help: 'mHelp', pick: 'mGo' }[was]); if (b && !b.hidden) b.focus(); } };
    // Making a world takes a moment, so say so first.
    const begin = () => { $('mNew').disabled = true; $('mPane').innerHTML = `${title('Setting up the world')}<p class="lead" role="status">99 seasons are being raced before you arrive.</p>`; $('menu').dataset.view = 'wait'; setTimeout(() => { $('mNew').disabled = false; view = 'main'; app.begin(); }, 60); };
    /* Backing up. Inside Claude a page may only save files with the viewer's help, and in some places not at
     * all; opened on its own, the game saves them like any other page. Copying as text works everywhere. */
    const claude = root.claude; if (!claude) saver = q => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([q.data], { type: 'application/json' })); a.href = u; a.download = q.filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return Promise.resolve(); };
    else if (typeof claude.use !== 'function') saver = null; else Promise.resolve(claude.use('downloads')).catch(() => null).then(d => { saver = d ? q => d.save(q) : null; offer(); });
    const offer = () => { const a = $('bSave'), b = $('bCopy'); if (a) { a.hidden = !saver; b.classList.toggle('main', !saver); } }, said = (t, sour) => { const p = $('bSaid'); if (p) { p.textContent = t; p.className = sour ? 'k-bad' : 'note'; } };
    // Pack the career before a button is pressed, because browsers only allow saving and copying at the moment of the press.
    const ready = () => { offer(); packed = app.copy(); short = packed.text; const was = packed; RM.squeeze(packed.text).then(t => { if (packed === was) short = t; }, () => { /* the long form will do */ }); };
    const keep = () => { said('Saving'); saver({ filename: packed.file, data: packed.text }).then(() => said(`Saved as ${packed.file}. Keep it somewhere you can find again.`), e => { const k = e && e.code; if (k === 'declined') return said('Not saved.'); if (k === 'rate_limited') return said('Something else is being saved. Try again in a moment.', true); saver = null; offer(); said('Files cannot be saved here. Use “Copy as text”, then paste it into a note or an email to yourself.', true); }); };
    const copy = () => { const byHand = () => { const t = $('bText'); if (!t) return; t.hidden = false; t.value = short; t.focus(); t.select(); said('Select all of this text and copy it, then paste it somewhere safe.'); }, c = root.navigator.clipboard; if (!c) return byHand(); try { c.writeText(short).then(() => said('Copied. Paste it into a note or an email to yourself.'), byHand); } catch (e) { byHand(); } };
    const read = async get => { const err = $('bErr'); err.textContent = ''; try { const q = RM.readCareer(await RM.expand(await get())); app.peek(q); found = q; if (view === 'backup') go('load'); } catch (e) { if (err.isConnected) err.textContent = e instanceof Error && /\.$/.test(e.message) ? e.message : 'That file could not be read.'; } };
    const load = () => { const q = found, name = app.peek(q).team; found = null; if (app.put(q)) { note = `${name} is loaded.`; view = 'main'; app.show(); draw(true); } else { view = 'backup'; draw(true); $('bErr').textContent = 'This copy could not be opened, so nothing was changed.'; } };
    $('menu').addEventListener('change', e => { const f = e.target.id === 'bFile' && e.target.files[0]; if (f) { read(() => f.size > 2e7 ? Promise.reject(new Error('That file is far too big to be a career.')) : f.text()); e.target.value = ''; } });

    M.open = v => { view = v || 'main'; app.show(); draw(!!v); };
    M.redraw = () => draw(false);
    M.cloud = cloud; M.at = () => view;
    // The online copy has been put in place of the career here.
    M.taken = (name, had) => { note = had ? `${name} is up to date with your other device.` : `${name} is loaded from the online copy.`; found = null; view = 'main'; app.show(); draw(true); };
    $('menu').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const s = b.parentElement.dataset.set;
      if (s) { RM.choose(s, CHOICES[s][b.dataset.i][0]); gone = ''; if (s === 'cloud') app.cloud.turn(); draw(false); const n = $('mPane').querySelector(`[data-set="${s}"] [data-i="${b.dataset.i}"]`); if (n) n.focus({ preventScroll: true }); }
      else if (b.dataset.to) go(b.dataset.to); else if (b.id === 'mGo') app.carryOn(); else if (b.id === 'mNew') app.career() ? go('new') : begin(); else if (b.id === 'mNewYes') begin();
      else if (b.id === 'mKeep') go('backup'); else if (b.id === 'bSave') keep(); else if (b.id === 'bCopy') copy(); else if (b.id === 'bRead') { const t = $('bPaste').value; if (t.trim()) read(() => t); else $('bErr').textContent = 'Paste the text into the box first.'; } else if (b.id === 'mLoadYes') load(); else if (b.id === 'pThere') { b.disabled = true; app.cloud.pick(true); } else if (b.id === 'pHere') { app.cloud.pick(false); go('main'); } else if (b.id === 'pLater') go('main');
      else if (b.id === 'bOver') app.cloud.replace(); else if (b.id === 'bErase') { b.disabled = true; app.cloud.erase().then(ok => { gone = ok ? 'The copy online is deleted. Your career is stored in this browser only.' : 'It could not be deleted just now. Try again in a moment.'; cloud(); }); } else if (b.id === 'mReset') go('reset'); else if (b.id === 'mResetYes') { app.wipe(); view = 'main'; draw(true); } else if (b.id === 'mSet') go('settings'); else if (b.id === 'mHelp') go('help');
    });
    $('menu').addEventListener('keydown', e => { if (e.key === 'Escape' && view !== 'main') go('main'); });
    root.addEventListener('resize', () => { if (!$('menu').hidden && view === 'main') car(app.career()); });
    return M;
  };
})(typeof window !== 'undefined' ? window : globalThis);
