/* The live screen: camera, timing tower, car cards, radio, radar, replays and sound. It runs a
 * qualifying session or a race and hands the result back; the season itself lives in ui.js. */
(function () {
  'use strict';
  const RM = window.RM, $ = id => document.getElementById(id), N = RM.N, SOUND = 'pitwall-sound', PRE = 7, POST = 4;      // seconds shown before and after a moment
  const pace = RM.lapText = s => { if (s == null) return '–'; const m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); };
  const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const ty = RM.tyreButton = (k, attrs, on) => `<button class="ty" style="--c:${RM.TYRES[k].col}" aria-pressed="${!!on}" aria-label="${RM.TYRES[k].name}" title="${RM.TYRES[k].name}" ${attrs}>${k}</button>`;
  const seg = (key, names, v) => `<div class="seg" data-key="${key}">${names.map((n, i) => `<button data-i="${i}" aria-pressed="${i === v}">${n}</button>`).join('')}</div>`;
  const set = (el, v) => { if (el.textContent !== v) el.textContent = v; }, press = (el, v) => el.setAttribute('aria-pressed', !!v);
  const P = RM.pitwall = {}, ORDERS = ['free', 'hold', 'swap'], sound = new RM.Sound();
  let R = null, o = null, view, tape, speed = 1, acc = 0, focus = 0, uiT = 0, shown = 0, tab = 'car0', ahead = 0, play = null, skip = false, lit = 0, ended = false, saved = 0, reelN = -1;
  let loud = true; try { loud = localStorage.getItem(SOUND) !== 'off'; } catch (e) { /* no storage: keep the default */ }

  // opts: { race, team, goal, done(race), save(race), tape }
  P.open = function (opts) {
    o = opts; R = opts.race; window.__race = R; tape = opts.tape || new RM.Tape(R); play = null; skip = ended = false; lit = 0; saved = R.time; reelN = -1; view = view || new RM.View($('view')); view.set(R); view.mode = 'follow'; view.zoom = innerWidth < 700 ? 5 : 8;
    focus = o.team * 2; shown = R.msgs.length > 12 ? R.msgs.length - 12 : 0; acc = 0; $('msgs').innerHTML = ''; $('reel').hidden = $('replay').hidden = true; $('race').classList.remove('watching'); $('skip').hidden = !R.quali; setSpeed(1); sound.toggle(loud); soundBtn();
    R.cars.filter(c => c.player).forEach((c, k) => { c.want = c.want || { tyre: 'M', fuelLaps: 7 }; c.advT = -9; $('car' + k).dataset.id = c.id; R.quali ? qualiCard(k, c) : raceCard(k, c); });
    $('rows').innerHTML = Array.from({ length: 20 }, () => '<li><button><u></u><s></s><span></span><q></q><em></em></button></li>').join(''); tabs(); mapBtn(); refresh();
  };
  P.close = () => { R = null; sound.toggle(false); };
  P.race = () => R;

  /* ---------- controls ---------- */
  function setSpeed(v) { speed = v; $('speeds').innerHTML = [[0, 'Pause'], [1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']].map(q => `<button data-v="${q[0]}" aria-pressed="${q[0] === v}">${q[1]}</button>`).join(''); }
  $('speeds').onclick = e => { if (e.target.dataset.v) setSpeed(+e.target.dataset.v); };
  const soundBtn = () => { press($('snd'), loud); set($('snd'), loud ? 'Sound on' : 'Sound off'); };
  $('snd').onclick = () => { loud = !loud; try { localStorage.setItem(SOUND, loud ? 'on' : 'off'); } catch (e) { /* fine */ } sound.toggle(loud); soundBtn(); };
  $('skip').onclick = () => { skip = true; R.cars.forEach(c => { if (c.player) c.auto = true; }); $('skip').disabled = true; refresh(); };
  const live = c => c.state === 'race';
  function header(c) { return `<header><i class="sw" style="background:${c.tm.col};height:26px;margin:0"></i><b data-t="pos"></b><h3>${c.name}</h3><button data-act="follow">Follow</button></header>`; }

  function raceCard(k, c) {
    const el = $('car' + k);
    el.innerHTML = `${header(c)}
      <div class="stat"><div><span>Ahead</span><b data-t="ahead"></b></div><div><span>Behind</span><b data-t="behind"></b></div><div><span>Last lap</span><b data-t="last"></b></div><div><span>Best</span><b data-t="best"></b></div>
      <div><span data-t="tyreN"></span><b data-t="tyre"></b><div class="meter"><i data-m="tyre"></i></div></div><div><span>Tyre temp</span><b data-t="temp"></b></div><div><span>Fuel</span><b data-t="fuel"></b><div class="meter"><i data-m="fuel"></i></div></div><div><span>Battery</span><b data-t="soc"></b><div class="meter"><i data-m="soc"></i></div></div></div>
      <div class="hurt" data-t="hurtBox" hidden><p data-t="hurt" class="warn"></p><button data-act="nose" aria-pressed="true">New nose at stop</button></div>
      <div class="ord"><span class="lab">Pace</span>${seg('pace', RM.PACE.map(p => p.name), c.pace)}<span class="lab">Engine</span>${seg('engine', RM.ENGINE.map(p => p.name), c.engine)}<span class="lab">Battery</span>${seg('ers', RM.ERS.map(p => p.name), c.ers)}<span class="lab">Racing</span>${seg('stance', RM.STANCE, c.stance)}<span class="lab">Team</span>${seg('team', ['Race freely', 'Hold places', 'Swap'], 0)}</div>
      <div class="pitbox"><div class="row">${['S', 'M', 'H', 'I', 'W'].map(q => ty(q, `data-ty="${q}"`, q === c.want.tyre)).join('')}</div>
      <div class="row"><span class="step"><button data-f="-1" aria-label="Less fuel">&minus;</button><output data-t="want"></output><button data-f="1" aria-label="More fuel">+</button></span><button data-act="box" class="main" style="flex:1"></button></div>
      <p data-t="pit" class="note"></p><div class="advise"><p data-t="adv"></p><button data-act="use">Use this</button></div>
      <button data-act="auto" aria-pressed="false">Let the engineer call the stops</button></div>`;
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b || !R) return; const g = b.parentElement.dataset.key, max = RM.maxFuelLaps(R.track), act = b.dataset.act;
      if (g === 'team') R.teamOrder(c.team, ORDERS[b.dataset.i]);
      else if (g) { c[g] = +b.dataset.i; if (g !== 'ers') c.think = 0; }
      else if (b.dataset.ty) { c.want.tyre = b.dataset.ty; if (c.order) c.order.tyre = b.dataset.ty; }
      else if (b.dataset.f) { c.want.fuelLaps = Math.max(1, Math.min(max, Math.round(c.want.fuelLaps + +b.dataset.f))); if (c.order) c.order.fuelLaps = c.want.fuelLaps + 0.3; }
      else if (act === 'follow') { focus = c.id; view.mode = 'follow'; view.pan = null; mapBtn(); }
      else if (act === 'box') c.order = c.order ? null : { tyre: c.want.tyre, fuelLaps: Math.min(max, c.want.fuelLaps + 0.3) };
      else if (act === 'auto') c.auto = !c.auto;
      else if (act === 'nose') c.fixNose = c.fixNose === false;
      else if (act === 'use' && c.adv && c.adv.next) { c.want = { tyre: c.adv.next.tyre, fuelLaps: c.adv.next.laps }; if (c.adv.stopIn === 0) c.order = { tyre: c.want.tyre, fuelLaps: Math.min(max, c.want.fuelLaps + 0.4) }; }
      refresh();
    };
  }
  function refreshRaceCard(k) {
    const el = $('car' + k), c = R.cars[el.dataset.id], q = n => el.querySelector(`[data-t="${n}"]`), m = (n, v, bad) => { const i = el.querySelector(`[data-m="${n}"]`); i.style.setProperty('--v', Math.round(v * 100) + '%'); i.style.background = bad ? 'var(--red)' : ''; }, act = n => el.querySelector(`[data-act="${n}"]`);
    const up = R.order[c.pos - 2], dn = R.order[c.pos], T = RM.TYRES[c.tyre.c], B = R.track.burnLap, on = live(c);
    set(q('pos'), c.state === 'out' ? 'Out' : 'P' + c.pos); set(q('ahead'), up && c.int != null ? `${up.code} ${c.int.toFixed(1)}` : '–'); set(q('behind'), dn && dn.int != null ? `${dn.code} ${dn.int.toFixed(1)}` : '–'); set(q('last'), pace(c.last)); set(q('best'), pace(c.best));
    set(q('tyreN'), T.name); set(q('tyre'), Math.max(0, Math.round((1 - c.tyre.wear) * 100)) + '%'); m('tyre', Math.max(0, 1 - c.tyre.wear), c.tyre.wear > 0.7);
    const h = c.tyre.heat, fl = c.fuel / B, left = R.laps - c.laps - 1; set(q('temp'), Math.round(55 + h * 45) + '° ' + (h < 0.8 ? 'cold' : h > 1.12 ? 'hot' : 'good')); set(q('fuel'), fl.toFixed(1) + ' laps'); m('fuel', c.fuel / RM.PH.tank, fl < 1.3 && left > 0); set(q('soc'), Math.round(c.soc / RM.BATTERY * 100) + '%'); m('soc', c.soc / RM.BATTERY, c.soc < 0.4);
    const hurt = [c.flat ? 'Puncture' : '', c.wing > 0.25 ? 'Front wing broken' : c.wing > 0.04 ? 'Front wing scuffed' : '', c.floor > 0.1 ? 'Floor damaged' : '', c.pen ? `${c.pen} s penalty to serve` : '', c.offs > 1 ? `${c.offs} track-limit strikes, penalty at 4` : ''].filter(Boolean).join('. ');
    q('hurtBox').hidden = !hurt || !on; set(q('hurt'), hurt); act('nose').hidden = !(c.wing > 0.25); press(act('nose'), c.fixNose !== false);
    el.querySelectorAll('.ord .seg').forEach(s => s.querySelectorAll('button').forEach((b, i) => { press(b, s.dataset.key === 'team' ? (R.orders[c.team] || 'free') === ORDERS[i] : c[s.dataset.key] === i); b.disabled = !on; }));
    el.querySelectorAll('.pitbox .ty').forEach(b => press(b, b.dataset.ty === (c.order || c.want).tyre)); set(q('want'), Math.round(c.want.fuelLaps) + ' laps');
    const box = act('box'), use = act('use'); set(box, c.pit ? (c.pit.phase === 'stop' ? 'In the box' : 'In the pit lane') : c.order ? 'Cancel stop' : 'Box this lap'); box.disabled = !on || !!c.pit || R.flag;
    press(act('auto'), c.auto); press(act('follow'), focus === c.id && view.mode === 'follow');
    if (!on) { set(q('pit'), c.state === 'out' ? c.name + ' ' + c.why + '.' : 'Race finished.'); set(q('adv'), ''); use.hidden = true; return; }
    const j = R.rejoin(c, c.want.fuelLaps); set(q('pit'), c.pit && c.pit.phase === 'stop' ? `Stopped for ${c.pit.t.toFixed(1)} s, adding ${Math.round(c.pit.add)} kg.` : `${j.service.toFixed(1)} s stationary, ${Math.round(j.loss)} s lost in all. Rejoins about P${j.pos}.`);
    if (R.time - c.advT > 1.5) { c.advT = R.time; c.adv = R.advice(c); }
    const a = c.adv; let txt = '', bad = false;
    if (R.phase === 'grid') txt = 'Waiting for the lights.'; else if (c.flat && !c.order) { txt = 'Puncture. Box this lap.'; bad = true; } else if (left > 0 && fl < 1.25 - (c.D / R.track.L % 1) && !c.order) { txt = 'Fuel is critical. Box this lap.'; bad = true; } else if (!a || a.stopIn == null) txt = 'No more stops needed.'; else txt = `Engineer: ${a.stopIn === 0 ? 'box now' : a.stopIn === 1 ? 'box next lap' : 'box in ' + a.stopIn + ' laps'} for ${RM.TYRES[a.next.tyre].name.toLowerCase()}s, ${a.next.laps} laps of fuel${R.easy && a.stopIn === 0 ? '. Stops are cheap right now' : ''}.`;
    set(q('adv'), txt); q('adv').classList.toggle('warn', bad); use.hidden = !(a && a.next);
  }

  function qualiCard(k, c) {
    const el = $('car' + k); c.want.tyre = R.wet > 0.45 ? 'W' : R.wet > 0.12 ? 'I' : 'S';
    el.innerHTML = `${header(c)}
      <div class="stat"><div><span>Best lap</span><b data-t="best"></b></div><div><span>Off the best</span><b data-t="gap"></b></div><div><span>Tyre sets left</span><b data-t="sets"></b></div><div><span>Tyre temp</span><b data-t="temp"></b></div></div>
      <p class="status" data-t="now" aria-live="polite"></p>
      <div class="ord"><span class="lab">Effort</span>${seg('push', RM.PUSH.map(p => p.name), c.push)}</div>
      <div class="pitbox"><div class="row">${['S', 'M', 'H', 'I', 'W'].map(q => ty(q, `data-ty="${q}"`, q === c.want.tyre)).join('')}</div>
      <button data-act="go" class="main"></button><p data-t="tip" class="note"></p>
      <button data-act="auto" aria-pressed="false">Let the engineer plan the runs</button></div>`;
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b || !R) return; const act = b.dataset.act;
      if (b.parentElement.dataset.key) { c.push = +b.dataset.i; if (live(c)) c.pace = RM.PUSH[c.push].pace; } else if (b.dataset.ty) c.want.tyre = b.dataset.ty;
      else if (act === 'follow') { focus = c.id; view.mode = 'follow'; view.pan = null; mapBtn(); } else if (act === 'auto') c.auto = !c.auto;
      else if (act === 'go') { if (c.state === 'garage') { if (R.send(c, { tyre: c.want.tyre, push: c.push })) { focus = c.id; view.mode = 'follow'; mapBtn(); } } else R.abort(c); } refresh();
    };
  }
  function refreshQualiCard(k) {
    const el = $('car' + k), c = R.cars[el.dataset.id], q = n => el.querySelector(`[data-t="${n}"]`), act = n => el.querySelector(`[data-act="${n}"]`), on = live(c), home = c.state === 'garage';
    set(q('pos'), c.best ? 'P' + c.pos : '–'); set(q('best'), pace(c.best)); set(q('gap'), c.gap == null ? '–' : c.gap ? '+' + c.gap.toFixed(2) : 'Pole'); set(q('sets'), String(c.sets)); const h = c.tyre.heat; set(q('temp'), home ? '–' : Math.round(55 + h * 45) + '° ' + (h < 0.8 ? 'cold' : h > 1.12 ? 'hot' : 'good'));
    const busy = R.cars.filter(x => live(x) && !x.pit).length, lap = R.track.lapTime;
    set(q('now'), c.state === 'out' ? c.name + ' ' + c.why + '.' : home ? 'In the garage.' : c.pit ? 'In the pit lane.' : c.run === 'out' ? 'Out lap, warming the tyres.' : c.run === 'fly' ? `Flying lap: ${pace(R.time - c.lapT0)}${c.delta == null ? '' : `, ${c.delta > 0 ? '+' : ''}${c.delta.toFixed(2)} s to the best`}` : 'Heading back in.');
    q('now').className = 'status' + (c.run === 'fly' && c.delta < 0 ? ' k-good' : '');
    el.querySelectorAll('.seg button').forEach((b, i) => press(b, c.push === i)); el.querySelectorAll('.ty').forEach(b => { press(b, b.dataset.ty === (home ? c.want.tyre : c.tyre.c)); b.disabled = !home; });
    set(act('go'), home ? 'Send out' : 'Call off the lap'); act('go').disabled = home ? !R.canSend(c) : !on || c.run === 'in'; press(act('auto'), c.auto); press(act('follow'), focus === c.id && view.mode === 'follow');
    const latest = R.left - lap * 1.32; set(q('tip'), c.state === 'out' ? 'No more running today.' : !home ? 'Flat out is quickest, but mistakes are more likely.' : !c.sets ? 'No fresh tyres left.' : !R.canSend(c) ? 'Too late to start another lap.' : `${busy} ${busy === 1 ? 'car' : 'cars'} on track. Leave within ${clock(latest)} to get a lap in.`);
  }

  /* ---------- everything that updates five times a second ---------- */
  function radar() {
    const lap = R.track.lapTime * 1.06; $('rWhen').innerHTML || ($('rWhen').innerHTML = [[0, 'Now'], [1, '+1 lap'], [3, '+3 laps'], [6, '+6 laps']].map(q => `<button data-k="${q[0]}" aria-pressed="${q[0] === ahead}">${q[1]}</button>`).join(''));
    const end = R.quali ? R.length + lap : R.time + Math.max(0, R.laps * R.track.L - R.order[0].D) / R.track.L * lap; if (R.time - (R.outT ?? -99) > 4 || R.outT > R.time) { R.outT = R.time; set($('rOut'), RM.outlook(R.weather, R.time, lap, end)); }
    if ($('rScope').offsetParent) RM.drawRadar($('rScope'), R.weather, R.track, R.time, ahead * lap);
  }
  $('rWhen').onclick = e => { const b = e.target.closest('button'); if (!b) return; ahead = +b.dataset.k; $('rWhen').querySelectorAll('button').forEach(q => press(q, q === b)); radar(); };
  $('rHide').onclick = () => { const h = !$('rBody').hidden; $('rBody').hidden = h; set($('rHide'), h ? 'Show' : 'Hide'); $('rHide').setAttribute('aria-expanded', !h); radar(); };

  function towerCell(c, i) {
    if (R.quali) return c.state === 'out' ? 'Out' : c.run === 'fly' && c.delta != null ? (c.delta < 0 ? '−' : '+') + Math.abs(c.delta).toFixed(2) : !c.best ? c.run === 'out' ? 'Out lap' : 'No time' : i ? '+' + c.gap.toFixed(2) : pace(c.best);
    return c.state === 'out' ? 'Out' : c.pit ? 'Pit' : i === 0 ? (R.time < R.green + 5 ? '' : 'Leader') : c.lapsDown ? '+' + c.lapsDown + ' lap' : c.int == null ? '' : '+' + c.int.toFixed(1);
  }
  function refresh() {
    if (!R) return; const lap = R.leadLap(); $('skip').disabled = skip;
    set($('rLap'), R.quali ? `Qualifying ${clock(R.left)}` : R.phase === 'over' ? 'Finished' : `Lap ${lap}/${R.laps}`); radar();
    const soon = R.weather.chance(R.time + 180, R.time); set($('rWx'), (R.rain > 0.05 ? (R.rain > 0.5 ? 'Heavy rain' : 'Light rain') : 'Dry sky') + (R.wet > 0.05 ? `, track ${Math.round(R.wet * 100)}% wet` : '') + (R.rain <= 0.05 && soon > 0.1 ? `, ${Math.round(soon * 100)}% rain in 2 laps` : ''));
    const S = R.sc, flag = R.quali ? (R.left <= 0 ? 'Chequered flag' : '') : R.flag ? 'Chequered flag' : S ? (S.phase === 'in' ? 'Safety car in this lap' : S.phase === 'leave' ? 'Green flag' : 'Safety car') : R.vsc ? 'Virtual safety car' : ''; $('rFlag').hidden = !flag; set($('rFlag'), flag); $('rFlag').classList.toggle('green', flag === 'Green flag');
    const G = o.goal; $('rGoal').hidden = !G; if (G) { const ok = RM.targetMet(G, R); set($('rGoal'), `Sponsor: ${RM.targetText(G)}. ${ok ? 'On target' : 'Not yet'}`); $('rGoal').classList.toggle('ok', ok); }
    const rows = $('rows').children; R.order.forEach((c, i) => {
      const b = rows[i].firstChild, [u, s, n, q, em] = b.children; b.dataset.id = c.id; b.className = (c.player ? 'me ' : '') + (c.id === focus ? 'fol ' : '') + (c.state === 'out' || (R.quali && c.state === 'garage') ? 'dim' : '') + (R.quali && c.run === 'fly' ? (c.delta < 0 ? 'fast' : 'fly') : '');
      set(u, String(i + 1)); s.style.background = c.tm.col; set(n, c.code + (c.pen ? ' +' + c.pen : '')); set(q, c.tyre.c); q.style.borderColor = RM.TYRES[c.tyre.c].col; set(em, towerCell(c, i));
    });
    for (const k of [0, 1]) R.quali ? refreshQualiCard(k) : refreshRaceCard(k);
    if (R.msgs.length > shown) {
      const add = R.msgs.slice(shown); shown = R.msgs.length; let cue = '';
      for (const x of add) { const li = document.createElement('li'); li.className = 'k-' + x.kind; const b = document.createElement('b'); b.textContent = R.quali ? clock(R.length - x.t) : 'L' + x.lap; li.append(b, x.text); $('msgs').prepend(li); if (x.kind === 'bad') cue = 'bad'; else if (!cue && (x.kind === 'pit' || x.kind === 'good' || x.kind === 'flag')) cue = 'radio'; }
      while ($('msgs').children.length > 60) $('msgs').lastChild.remove(); if (cue && speed <= 2 && !skip) sound.cue(cue);
    }
    const L = $('lights'), t0 = R.green - R.time; L.hidden = !!R.quali || !(R.phase === 'grid' || t0 > -0.5); let n = 0; [...L.children].forEach((x, i) => { const y = R.phase === 'grid' && R.time > 0.8 + i * 0.85; if (y) n++; x.classList.toggle('lit', y); }); if (!L.hidden && n !== lit) sound.cue(n ? 'light' : 'go'); lit = n;
    const c = R.cars[focus], z = $('trace'); if (z.offsetParent) P.trace(z, R.track, [{ v: c.lastTrace, col: '#8d9296' }, { v: c.trace, col: '#fff', to: c.state === 'garage' ? 0 : R.node(c.D) }], false, c.name + ', speed in km/h. Grey is their best lap.');
    if (!$('reel').hidden) reel();
    if (R.phase === 'over' && !ended && !play) { ended = true; const mine = R; setTimeout(() => { if (R === mine) o.done(mine, tape); }, skip ? 400 : 2600); }
  }
  function dash(c, G) {
    if (c.state === 'garage' && !G) { $('dash').innerHTML = `<small>${c.name} is in the garage.</small>`; return; }
    const v = Math.round(c.v * 3.6), up = R.track.sl[R.node(c.D)], slope = Math.abs(up) > 0.012 ? `, ${Math.round(Math.abs(up) * 100)}% ${up > 0 ? 'uphill' : 'downhill'}` : '';
    if (G) { $('dash').innerHTML = `<div><b>${v}</b> km/h, gear ${RM.gear(v)}</div><small>${c.name}, P${c.pos}</small>`; return; }
    const gl = Math.abs(c.ay || 0) / 9.81, gb = (c.ax || 0) / 9.81;
    $('dash').innerHTML = `<div><b>${v}</b> km/h, gear ${c.v < 1 ? 'N' : RM.gear(v)}</div><div class="ped" aria-hidden="true"><i style="--v:${Math.round(c.thr * 100)}%;--c:#46c36f"></i><i style="--v:${Math.round(c.brk * 100)}%;--c:#ff4b3a"></i></div><small>${c.name}. ${gl.toFixed(1)} g cornering, ${Math.abs(gb).toFixed(1)} g ${gb < 0 ? 'braking' : 'accelerating'}${slope}${c.drs ? ' <span class="on">DRS open</span>' : ''}${c.ers === 2 && c.soc > 0 ? ' <span class="on">Boost</span>' : ''}</small>`;
  }
  const css = RM.css = v => { const s = document.createElement('i'); s.style.color = `var(${v})`; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; };
  P.trace = function (cv, t, sets, light, name) {
    const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== Math.round(w * d)) cv.width = Math.round(w * d); if (cv.height !== Math.round(h * d)) cv.height = Math.round(h * d);
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const l = 34, X = i => l + (w - l - 8) * i / N, Y = v => h - 20 - (h - 42) * Math.max(0, v * 3.6 - 40) / 330, mute = light ? css('--mute') : '#a9adb0';
    g.font = '500 13px Barlow, sans-serif'; g.fillStyle = mute; g.textBaseline = 'middle'; g.textAlign = 'right'; g.strokeStyle = light ? css('--rule') : '#33373a'; g.lineWidth = 1; for (const v of [100, 200, 300]) { g.fillText(v, l - 6, Y(v / 3.6)); g.beginPath(); g.moveTo(l, Y(v / 3.6)); g.lineTo(w - 8, Y(v / 3.6)); g.stroke(); }
    g.textAlign = 'center'; let lx = -99; for (const c of t.corners) { const x = X(c.apex); if (x - lx > 24) { g.fillText('T' + c.no, x, h - 9); lx = x; } }
    for (const s of sets) { if (!s.v) continue; g.strokeStyle = s.col; g.lineWidth = s.to === undefined ? 1.6 : 2; g.beginPath(); let on = false; const end = s.to === undefined ? N : s.to; for (let i = 0; i < end; i++) { if (!s.v[i]) continue; on ? g.lineTo(X(i), Y(s.v[i])) : g.moveTo(X(i), Y(s.v[i])); on = true; } g.stroke(); }
    g.textAlign = 'left'; g.fillStyle = light ? css('--ink') : '#fff'; g.fillText(name, l + 2, 9);
  };

  /* ---------- replays ---------- */
  function reel() {
    const M = R.moments.filter(m => m.t - PRE >= tape.start).slice(-14).reverse(); if (M.length === reelN) return; reelN = M.length;
    $('reel').innerHTML = `<h3>Replays</h3><button data-back="15">The last 15 seconds</button>${M.map(m => `<button data-t="${m.t}" data-a="${m.a}"><b>${R.quali ? '' : 'Lap ' + m.lap}</b> ${m.text}</button>`).join('')}${M.length ? '' : '<p>Passes and incidents are listed here as they happen.</p>'}`;
  }
  $('cReel').onclick = () => { const h = $('reel').hidden; $('reel').hidden = !h; press($('cReel'), h); reelN = -1; if (h) reel(); };
  $('reel').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.back) P.watch(R.time - 15, R.time, focus, 'The last 15 seconds'); else P.watch(b.dataset.t - PRE, +b.dataset.t + POST, +b.dataset.a, b.textContent); };
  P.watch = function (from, to, who, text, back) {
    const G = tape.ghost(); play = { G, t: Math.max(tape.start, from), from: Math.max(tape.start, from), to: Math.min(tape.end, to), rate: 1, was: focus, back }; view.race = G; view.pan = null; view.mode = 'follow'; view.zoom = Math.max(view.zoom, innerWidth < 700 ? 6 : 10); view.puffs.length = 0; view.cam.init = false; focus = who; mapBtn();
    $('reel').hidden = true; press($('cReel'), false); $('replay').hidden = false; $('race').classList.add('watching'); set($('pText'), 'Replay: ' + text.trim()); set($('pBack'), back ? 'Back to the result' : 'Back to live'); press($('pSlow'), false); $('lights').hidden = true;
  };
  function unwatch() { if (!play) return; const b = play.back; focus = play.was; play = null; view.race = R; view.cam.init = false; view.puffs.length = 0; $('replay').hidden = true; $('race').classList.remove('watching'); acc = 0; if (b) b(); else refresh(); }
  $('pBack').onclick = unwatch; $('pAgain').onclick = () => { if (play) play.t = play.from; }; $('pSlow').onclick = () => { if (play) { play.rate = play.rate === 1 ? 0.35 : 1; press($('pSlow'), play.rate !== 1); } };

  /* ---------- tabs, camera, keys ---------- */
  function tabs() { const c = R.cars.filter(q => q.player); $('tabs').innerHTML = [['car0', c[0].code], ['car1', c[1].code], ['tower', 'Order'], ['radar', 'Radar'], ['radio', 'Radio']].map(q => `<button data-tab="${q[0]}" aria-pressed="${tab === q[0]}">${q[1]}</button>`).join(''); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('show', p.id === tab)); }
  $('tabs').onclick = e => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; const k = { car0: 0, car1: 1 }[tab]; if (k !== undefined && !play) { focus = o.team * 2 + k; view.pan = null; } tabs(); refresh(); } };
  $('rows').onclick = e => { const b = e.target.closest('button'); if (b) { focus = +b.dataset.id; view.mode = 'follow'; view.pan = null; mapBtn(); refresh(); } };
  const mapBtn = () => { press($('cMap'), view.mode === 'map'); press($('cPlan'), view.showPlan); };
  $('cMap').onclick = () => { view.mode = view.mode === 'map' ? 'follow' : 'map'; view.pan = null; mapBtn(); }; $('cPlan').onclick = () => { view.showPlan = !view.showPlan; mapBtn(); };
  const zoom = k => { if (view.pan) view.pan.z = Math.max(0.15, Math.min(22, view.pan.z * k)); else { if (view.mode === 'map') { view.mode = 'follow'; view.zoom = 2.2; } else view.zoom = Math.max(1, Math.min(20, view.zoom * k)); } mapBtn(); };
  $('zIn').onclick = () => zoom(1.35); $('zOut').onclick = () => zoom(1 / 1.35);
  { const v = $('view'), pts = new Map(); let moved = 0, pinch = 0;
    v.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    v.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; v.setPointerCapture(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    v.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.offsetX - p[0], dy = e.offsetY - p[1]; pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved += Math.hypot(dx, dy); if (pts.size === 2) { const [a, b] = [...pts.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(q / pinch); pinch = q; return; } if (moved > 8) { view.pan = view.pan || { x: view.cam.x, y: view.cam.y, z: view.cam.z }; view.pan.x -= dx / view.cam.z; view.pan.y -= dy / view.cam.z; } });
    const up = e => { pts.delete(e.pointerId); if (e.type === 'pointerup' && moved < 8) { const id = view.hit(e.offsetX, e.offsetY); if (id != null) { focus = id; view.mode = 'follow'; } view.pan = null; mapBtn(); } }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); }
  addEventListener('keydown', e => { if (!R || $('race').hidden || e.target.closest('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape' && play) return unwatch(); const k = { ' ': 0, 1: 1, 2: 2, 3: 4, 4: 8 }[e.key]; if (e.key === ' ' && e.target.closest('button')) return; if (k !== undefined) { e.preventDefault(); setSpeed(k === 0 && speed === 0 ? 1 : k); } else if (e.key === 'm') $('cMap').click(); else if (e.key === 's') $('snd').click(); });
  const keep = () => { if (R && o.save && !R.quali && !play && R.phase === 'race') { saved = R.time; o.save(R); } };
  addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); sound.update({ live: false }); } });

  /* ---------- one frame ---------- */
  function hear() {
    const c = play ? play.G.cars[focus] : R.cars[focus], cars = play ? play.G.cars : R.cars, on = !!c && c.state !== 'garage' && c.state !== 'out' && (play || speed > 0) && !skip && R.phase !== 'over'; let near = null;
    if (on) for (const x of cars) if (x !== c && !x.pit && (x.state === 'race' || x.state === 'done')) { const g = R.rel(x, c), d = Math.hypot(g, x.n - c.n); if (d < 60 && (!near || d < near.d)) near = { v: x.v, d, side: c.n - x.n, closing: Math.sign(-g) * (x.v - c.v) }; }
    if (!play && c && c.pit && c.pit.phase === 'stop' && !c.gun) { c.gun = true; if (speed <= 2) sound.cue('gun'); } else if (c && !c.pit) c.gun = false;
    sound.update({ live: on, v: c ? c.v : 0, thr: play ? 0.8 : c ? c.thr : 0, slide: c && (c.slipT > 0 || c.wide), load: c && !play ? c.use || 0 : 0, other: near, rain: R.rain });
  }
  P.frame = function (dt) {
    if (!R) return; const inset = view.mode === 'map' && innerWidth < 1020 ? { t: 54, b: 54 } : null;
    if (play) { play.t += dt * play.rate; if (play.t > play.to) play.t = play.to; const u = tape.show(play.G, play.t); view.draw(u, dt, focus, inset); dash(play.G.cars[focus], true); hear(); return; }
    const t0 = performance.now();
    if (skip) { while (performance.now() - t0 < 40 && R.phase !== 'over') { R.step(); tape.push(); } acc = 0; }
    else { acc = Math.min(acc + dt * speed, 0.6 * Math.max(1, speed)); while (acc >= RM.DT) { R.step(); tape.push(); acc -= RM.DT; if (performance.now() - t0 > 45) { acc = 0; break; } } }
    view.draw(acc / RM.DT, dt, focus, inset); hear(); if (R.time - saved > 20) keep();
    uiT -= dt; if (uiT <= 0) { uiT = 0.2; refresh(); } if (R) dash(R.cars[focus]);
  };
})();
