/* The live screen: camera, timing tower, car cards, radio, radar, replays and sound. It runs a
 * qualifying session or a race and hands the result back; the season itself lives in ui.js. */
(function () {
  'use strict';
  const RM = window.RM, $ = id => document.getElementById(id), N = RM.N, PRE = 7, POST = 4;      // seconds shown before and after a moment
  const pace = RM.lapText = s => { if (s == null) return '–'; const m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); };
  const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const ty = RM.tyreButton = (k, attrs, on) => `<button class="ty" style="--c:${RM.TYRES[k].col}" aria-pressed="${!!on}" aria-label="${RM.TYRES[k].name}" title="${RM.TYRES[k].name}" ${attrs}>${k}</button>`;
  const seg = (key, names, v) => `<div class="seg" data-key="${key}">${names.map((n, i) => `<button data-i="${i}" aria-pressed="${i === v}">${n}</button>`).join('')}</div>`;
  const set = (el, v) => { if (el.textContent !== v) el.textContent = v; }, press = (el, v) => { v = String(!!v); if (el.getAttribute('aria-pressed') !== v) el.setAttribute('aria-pressed', v); };
  // Parts of a card by name, looked up once. The page is only touched when something is different: that is what costs time on a phone.
  const part = (el, s) => { const K = el.parts || (el.parts = {}); return K[s] || (K[s] = el.querySelector(s)); }, look = (el, k, v) => { const L = el.looks || (el.looks = {}); if (L[k] !== v) { L[k] = v; k[0] === '-' ? el.style.setProperty(k, v) : el.style[k] = v; } }, cls = (el, v) => { if (el.className !== v) el.className = v; }, off = (el, v) => { if (el.disabled !== v) el.disabled = v; }, hide = (el, v) => { if (el.hidden !== v) el.hidden = v; }, attr = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
  const P = RM.pitwall = {}, ORDERS = ['free', 'hold', 'swap'], sound = new RM.Sound();
  let R = null, o = null, view, tape, speed = 1, acc = 0, focus = 0, uiT = 0, shown = 0, tab = 'car0', ahead = 0, play = null, skip = false, lit = 0, ended = false, saved = 0, savedAt = 0, reelN = -1;
  let loud = RM.settings.sound;

  // opts: { race, team, goal, done(race), save(race), tape }
  P.open = function (opts) {
    o = opts; R = opts.race; window.__race = R; tape = opts.tape || new RM.Tape(R); play = null; skip = ended = false; lit = 0; dashD = null; saved = R.time; reelN = -1; view = view || new RM.View($('view')); view.set(R); view.mode = 'follow'; view.zoom = innerWidth < 700 ? 5 : 8;
    focus = o.team * 2; shown = R.msgs.length > 12 ? R.msgs.length - 12 : 0; acc = 0; $('msgs').innerHTML = ''; $('reel').hidden = $('replay').hidden = true; $('race').classList.remove('watching'); $('skip').hidden = !R.quali; $('tyres').hidden = !!R.quali; $('race').classList.toggle('qual', !!R.quali); calls = ''; slowed = 0; $('calls').innerHTML = ''; setSpeed(RM.settings.speed); loud = RM.settings.sound; LAST = R.laps > 20 ? 16 : R.laps < 10 ? 6 : 10; sound.toggle(loud); soundBtn();
    R.cars.filter(c => c.player).forEach((c, k) => { c.want = c.want || { tyre: 'M', fuelLaps: Math.round(7 * (R.track.span || 1)) }; c.advT = -9; $('car' + k).dataset.id = c.id; R.quali ? qualiCard(k, c) : raceCard(k, c); });
    $('rows').innerHTML = Array.from({ length: 20 }, () => '<li><button><u></u><s></s><span></span><q></q><i></i><em></em></button></li>').join(''); tabs(); mapBtn(); refresh();
  };
  P.close = () => { R = null; sound.toggle(false); if (view) view.rest(); };
  P.race = () => R;

  /* ---------- controls ---------- */
  function setSpeed(v) { speed = v; $('speeds').innerHTML = [[0, 'Pause'], [1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']].map(q => `<button data-v="${q[0]}" aria-pressed="${q[0] === v}">${q[1]}</button>`).join(''); }
  $('speeds').onclick = e => { if (e.target.dataset.v) { slowed = 0; setSpeed(+e.target.dataset.v); } };
  const soundBtn = () => { press($('snd'), loud); set($('snd'), loud ? 'Sound on' : 'Sound off'); };
  $('snd').onclick = () => { loud = !loud; RM.choose('sound', loud); sound.toggle(loud); soundBtn(); };
  $('skip').onclick = () => { skip = true; R.cars.forEach(c => { if (c.player) c.auto = true; }); $('skip').disabled = true; refresh(); };
  const live = c => c.state === 'race';
  function header(c) { return `<header><i class="sw" style="background:${c.tm.col};height:26px;margin:0"></i><b data-t="pos"></b><h3>${c.name}</h3><button data-act="follow">Follow</button></header>`; }

  // A car the engineer runs says so at the top of its card. Any order given to it takes it over.
  const minder = quali => `<div class="who" data-t="who" hidden><p><b>Your engineer is running this car.</b> ${quali ? 'Change anything here' : 'Give any order'} and you take over.</p><button data-act="take">Take over</button></div>`;
  const HAND = 'Let the engineer run this car';
  // The four tyres of one car, front at the top: what is left of each, its temperature and any flat spot.
  const SPOT = [[4, 6], [58, 6], [2, 62], [58, 62]];
  const rubber = () => `<div class="rubber"><p data-t="set"></p>${[0, 1, 2, 3].map(i => `<div class="tc c${i}"><b data-t="w${i}"></b><span data-t="h${i}"></span></div>`).join('')}<svg viewBox="0 0 76 92" aria-hidden="true"><path class="body" d="M35 2h6l3 20 7 12v24l-4 26h-18l-4-26V34l7-12z"/><path class="body" d="M22 3h32v5H22zM22 84h32v5H22z"/>${SPOT.map((p, i) => `<g data-w="${i}"><rect class="tb" x="${p[0]}" y="${p[1]}" width="${i > 1 ? 16 : 14}" height="26" rx="3"/><rect class="tf" x="${p[0]}" y="${p[1]}" width="${i > 1 ? 16 : 14}" height="26" rx="3"/><path class="fs" d="M${p[0]} ${p[1] + 9}h${i > 1 ? 16 : 14}v7h-${i > 1 ? 16 : 14}z"/></g>`).join('')}</svg></div>`;
  const heatWord = h => h < 0.78 ? 'cold' : h > 1.04 ? 'hot' : '';
  function showRubber(el, y) {
    const q = n => part(el, `[data-t="${n}"]`), notes = [y.grain > 0.2 ? 'torn by pushing cold' : '', y.pick > 0.25 ? 'loose rubber stuck on' : ''].filter(Boolean);
    set(q('set'), `${RM.TYRES[y.c].name}, ${y.age} ${y.age === 1 ? 'lap' : 'laps'} old${notes.length ? ', ' + notes.join(', ') : ''}`); q('set').classList.toggle('warn', notes.length > 0);
    for (let i = 0; i < 4; i++) { const left = Math.max(0, 1 - y.w[i]), w = heatWord(y.h[i]), f = y.flat[i] > 0.05, g = part(el, `[data-w="${i}"]`), r = g.children[1]; set(q('w' + i), Math.round(left * 100) + '%'); q('w' + i).classList.toggle('warn', left < 0.3); set(q('h' + i), `${Math.round(y.h[i] * 100)}°${w ? ' ' + w : ''}${f ? (y.flat[i] > 0.4 ? ', bad flat spot' : ', flat spot') : ''}`); attr(g, 'class', w || 'fine'); attr(r, 'height', (26 * left).toFixed(1)); attr(r, 'y', (SPOT[i][1] + 26 * (1 - left)).toFixed(1)); look(g.children[2], 'display', f ? '' : 'none'); }
  }

  /* How the tyre types compare on this circuit now. One line each, lost seconds a lap against laps run, with both of your cars on it. */
  let LAST = 10, cmp = null;                                   // laps shown: tyres last longer in a longer race
  function compare(force) {
    const el = $('tyres'); if (!el.offsetParent || R.quali) return; const mine = R.cars.filter(c => c.player), key = Math.round(R.wet * 40) + '|' + mine.map(c => c.tyre.c + Math.round(c.tyre.wear * 50)).join('|') + el.clientWidth; if (!force && cmp && cmp.id === key && cmp.R === R) return;
    const L = RM.tyreCompare(R.track, R.wet, mine[0].tm.care, LAST), W = Math.max(150, $('tyC').clientWidth || 190), H = $('tyC').clientHeight || 88, wet = R.wet > 0.05, top = wet ? 16 : 8, X = k => 24 + (W - 42) * k / LAST, Y = s => 6 + (H - 24) * (1 - Math.min(top, s) / top); cmp = { id: key, R, L, X };
    const line = q => { let d = ''; for (let k = 0; k <= LAST; k++) { if (q.line[k] > top) { if (k) { const u = (top - q.line[k - 1]) / (q.line[k] - q.line[k - 1]); if (u > 0) d += `L${X(k - 1 + u).toFixed(1)} ${Y(top)}`; } break; } d += (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(q.line[k]).toFixed(1); } return d; };
    const ends = L.map(q => { let k = LAST; while (k > 0 && q.line[k] > top) k--; const off = k < LAST; return { key: q.key, x: X(off ? k + (top - q.line[k]) / (q.line[k + 1] - q.line[k]) : k), y: Y(q.line[k]), off, none: q.line[0] > top }; }).filter(q => !q.none).sort((a, b) => a.y - b.y); ends.forEach((q, i) => { if (i && !q.off && !ends[i - 1].off && q.y - ends[i - 1].y < 12) q.y = ends[i - 1].y + 12; });
    const dots = mine.map(c => { const q = L.find(x => x.key === c.tyre.c); return q && c.state === 'race' ? { c, x: X(Math.min(LAST, c.tyre.wear / q.per)), y: Y(q.loss(c.tyre.wear)) } : null; }).filter(Boolean); if (dots.length === 2 && Math.abs(dots[0].x - dots[1].x) < 28 && Math.abs(dots[0].y - dots[1].y) < 13) dots[1].low = 1; for (const d of dots) if (d.y < 24) d.low = dots.length === 2 && d === dots[1] && dots[0].low && Math.abs(d.x - dots[0].x) < 28 ? 2 : 1; // names go under a dot near the top, clear of the tyre letters
    $('tyC').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${[0, top / 2, top].map(s => `<path class="gr" d="M24 ${Y(s)}H${W - 18}"/><text x="20" y="${Y(s) + 4}" text-anchor="end">${s ? '+' + s : 0}</text>`).join('')}${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => k * 2).filter(k => k <= LAST).map(k => `<text x="${X(k)}" y="${H - 2}" text-anchor="middle">${k}</text>`).join('')}${L.map(q => `<path class="ln" stroke="${RM.TYRES[q.key].col}" d="${line(q)}"/>`).join('')}${ends.map(q => `<text class="nm" x="${q.off ? q.x + 5 : q.x + 4}" y="${q.off ? 13 : q.y + 4}">${q.key}</text>`).join('')}${dots.map(d => `<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="4.5"/><text class="nm" x="${d.x.toFixed(1)}" y="${(d.y + (d.low ? 5 + 12 * d.low : -8)).toFixed(1)}" text-anchor="middle">${d.c.code}</text>`).join('')}</svg>`;
    const sec = v => v < 0.05 ? 'Best' : '+' + v.toFixed(1), mid = LAST === 10 ? 3 : LAST / 3 | 0; $('tyT').innerHTML = `<tr><th>Tyre</th><th>New</th><th>${mid} laps</th><th>${2 * mid} laps</th></tr>${(wet ? L.slice().sort((a, b) => a.line[0] - b.line[0]).slice(0, 4) : L).map(q => `<tr><td><i style="background:${RM.TYRES[q.key].col}"></i>${wet ? q.key : RM.TYRES[q.key].name}</td>${[0, mid, 2 * mid].map(k => `<td>${q.line[k] > 20 ? '20+' : k ? '+' + q.line[k].toFixed(1) : sec(q.line[k])}</td>`).join('')}</tr>`).join('')}`;
  }
  $('tyC').addEventListener('pointermove', e => { if (!cmp) return; const b = $('tyC').getBoundingClientRect(), k = Math.round((e.clientX - b.left - 24) / (b.width - 42) * LAST), tip = $('tyTip'); if (k < 0 || k > LAST) { tip.hidden = true; return; } tip.hidden = false; tip.textContent = `After ${k} ${k === 1 ? 'lap' : 'laps'}: ` + cmp.L.map(q => `${q.key} +${Math.min(99, q.line[k]).toFixed(1)}`).join(', ') + ' s'; });
  $('tyC').addEventListener('pointerleave', () => { $('tyTip').hidden = true; });

  // What the engineer has to say, over the picture so that it is seen whichever panel is open.
  let calls = '', slowed = 0;
  function radioCalls() {
    const L = R.quali || play ? [] : R.cars.filter(c => c.player && c.call), id = L.map(c => c.id + '@' + c.call.at).join(); L.forEach((c, i) => { const b = $('calls').children[i]; if (b && id === calls) b.querySelector('i').style.setProperty('--v', Math.max(0, (c.call.until - R.time) / (c.call.until - c.call.at) * 100) + '%'); }); if (id === calls) return;
    const fresh = L.some(c => !calls.includes(c.id + '@' + c.call.at)); calls = id; $('calls').innerHTML = L.map(c => `<div class="call" data-id="${c.id}"><p><b>${c.name}</b> <span>${RM.SURE[c.call.sure]}</span></p><p>${c.call.text}</p><div class="row"><button class="main" data-yes="1">${c.call.yes}</button><button data-yes="0">${c.call.no}</button></div><i></i></div>`).join('');
    if (fresh) { sound.cue('radio'); if (speed > 1 && !skip) { slowed = slowed || speed; setSpeed(1); } } else if (!L.length && slowed) { const v = slowed; slowed = 0; if (speed === 1) setSpeed(v); }      // time to read it, then back to the speed you had
  }
  $('calls').onclick = e => { const b = e.target.closest('button'); if (!b || !R) return; R.answer(R.cars[b.closest('.call').dataset.id], b.dataset.yes === '1'); refresh(); };

  function raceCard(k, c) {
    const el = $('car' + k); el.parts = {};
    el.innerHTML = `${header(c)}${minder(false)}
      <div class="stat"><div><span>Ahead</span><b data-t="ahead"></b></div><div><span>Behind</span><b data-t="behind"></b></div><div><span>Last lap</span><b data-t="last"></b></div><div><span>Best</span><b data-t="best"></b></div>
      <div><span>Fuel</span><b data-t="fuel"></b><div class="meter"><i data-m="fuel"></i></div></div><div><span>Battery</span><b data-t="soc"></b><div class="meter"><i data-m="soc"></i></div></div><div class="w2"><span>Boost</span><b data-t="boost"></b></div></div>
      ${rubber()}
      <div class="hurt" data-t="hurtBox" hidden><p data-t="hurt" class="warn"></p><button data-act="nose" aria-pressed="true">New nose at stop</button></div>
      <div class="ord"><span class="lab">Pace</span>${seg('pace', RM.PACE.map(p => p.name), c.pace)}<span class="lab">Engine</span>${seg('engine', RM.ENGINE.map(p => p.name), c.engine)}<span class="lab">Battery</span>${seg('ers', RM.ERS.map(p => p.name), c.ers)}<span class="lab">Racing</span>${seg('stance', RM.STANCE, c.stance)}<span class="lab">Team</span>${seg('team', ['Race freely', 'Hold places', 'Swap'], 0)}</div>
      <div class="pitbox"><div class="row">${['S', 'M', 'H', 'I', 'W'].map(q => ty(q, `data-ty="${q}"`, q === c.want.tyre)).join('')}</div>
      <div class="row"><span class="step"><button data-f="-1" aria-label="Less fuel">&minus;</button><output data-t="want"></output><button data-f="1" aria-label="More fuel">+</button></span><button data-act="box" class="main" style="flex:1"></button></div>
      <p data-t="rule" class="note"></p><p data-t="pit" class="note"></p><div class="advise"><p data-t="adv"></p><button data-act="use">Use this</button></div>
      <button data-act="give">${HAND}</button></div>`;
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b || !R) return; const g = b.parentElement.dataset.key, max = RM.maxFuelLaps(R.track), act = b.dataset.act;
      if (c.auto && g !== 'team' && !['follow', 'give'].includes(act)) { const o = c.order, was = c.adv; R.take(c); if (o) c.want = { tyre: o.tyre, fuelLaps: Math.max(1, Math.round(o.fuelLaps - 0.3)) }; else if (was && was.next) c.want = { tyre: was.next.tyre, fuelLaps: was.next.laps }; tabs(); }      // start from what the engineer had in mind
      if (g === 'team') R.teamOrder(c.team, ORDERS[b.dataset.i]);
      else if (g) { c[g] = +b.dataset.i; if (g !== 'ers') c.think = 0; }
      else if (b.dataset.ty) { c.want.tyre = b.dataset.ty; if (c.order) c.order.tyre = b.dataset.ty; }
      else if (b.dataset.f) { c.want.fuelLaps = Math.max(1, Math.min(max, Math.round(c.want.fuelLaps + +b.dataset.f))); if (c.order) c.order.fuelLaps = c.want.fuelLaps + 0.3; }
      else if (act === 'follow') { focus = c.id; view.mode = 'follow'; view.pan = null; mapBtn(); }
      else if (act === 'box') c.order = c.order ? null : { tyre: c.want.tyre, fuelLaps: Math.min(max, c.want.fuelLaps + 0.3) };
      else if (act === 'give') { R.give(c); tabs(); }
      else if (act === 'nose') c.fixNose = c.fixNose === false;
      else if (act === 'use' && c.adv && c.adv.next) { c.want = { tyre: c.adv.next.tyre, fuelLaps: c.adv.next.laps }; if (c.adv.stopIn === 0) c.order = { tyre: c.want.tyre, fuelLaps: Math.min(max, c.want.fuelLaps + 0.4) }; }
      refresh();
    };
  }
  function refreshRaceCard(k) {
    const el = $('car' + k), c = R.cars[el.dataset.id], q = n => part(el, `[data-t="${n}"]`), m = (n, v, bad) => { const i = part(el, `[data-m="${n}"]`); look(i, '--v', Math.round(v * 100) + '%'); look(i, 'background', bad ? 'var(--red)' : ''); }, act = n => part(el, `[data-act="${n}"]`);
    const up = R.order[c.pos - 2], dn = R.order[c.pos], B = R.track.burnLap, on = live(c);
    set(q('pos'), c.state === 'out' ? 'Out' : 'P' + c.pos); set(q('ahead'), up && c.int != null ? `${up.code} ${c.int.toFixed(1)}` : '–'); set(q('behind'), dn && dn.int != null ? `${dn.code} ${dn.int.toFixed(1)}` : '–'); set(q('last'), pace(c.last)); set(q('best'), pace(c.best));
    showRubber(el, c.tyre);
    const fl = c.fuel / B, left = R.laps - c.laps - 1; set(q('boost'), c.soc <= 0.02 ? 'Battery empty' : R.slow ? 'Not under caution' : c.canBoost ? (c.ers === 2 ? 'On' : 'Ready') : c.ers === 2 ? 'Waiting: 1 s to a car' : 'Needs a car within 1 s'); q('boost').classList.toggle('k-good', !!c.canBoost && c.soc > 0.02); set(q('fuel'), fl.toFixed(1) + ' laps'); m('fuel', c.fuel / RM.PH.tank, fl < 1.3 && left > 0); set(q('soc'), Math.round(c.soc / RM.BATTERY * 100) + '%'); m('soc', c.soc / RM.BATTERY, c.soc < 0.4);
    const hurt = [c.flat ? 'Puncture' : '', c.wing > 0.25 ? 'Front wing broken' : c.wing > 0.04 ? 'Front wing scuffed' : '', c.floor > 0.1 ? 'Floor damaged' : '', c.pen ? `${c.pen} s penalty to serve` : '', c.offs > 1 ? `${c.offs} track-limit strikes, penalty at 4` : ''].filter(Boolean).join('. ');
    hide(q('hurtBox'), !hurt || !on); set(q('hurt'), hurt); hide(act('nose'), !(c.wing > 0.25)); press(act('nose'), c.fixNose !== false);
    el.querySelectorAll('.ord .seg').forEach(s => s.querySelectorAll('button').forEach((b, i) => { press(b, s.dataset.key === 'team' ? (R.orders[c.team] || 'free') === ORDERS[i] : c[s.dataset.key] === i); off(b, !on); }));
    el.querySelectorAll('.pitbox .ty').forEach(b => press(b, b.dataset.ty === (c.order || c.want).tyre)); set(q('want'), Math.round(c.want.fuelLaps) + ' laps');
    const box = act('box'), use = act('use'); set(box, c.pit ? (c.pit.phase === 'stop' ? 'In the box' : 'In the pit lane') : c.order ? 'Cancel stop' : 'Box this lap'); off(box, !on || !!c.pit || !!R.flag);
    hide(q('who'), !c.auto || !on); hide(act('give'), c.auto || !on); press(act('follow'), focus === c.id && view.mode === 'follow');
    if (!on) { hide(q('rule'), true); set(q('pit'), c.state === 'out' ? c.name + ' ' + c.why + '.' : 'Race finished.'); set(q('adv'), ''); hide(use, true); return; }
    const plan = c.order || { tyre: c.want.tyre, fuelLaps: c.want.fuelLaps }, wrong = c.auto || c.pit ? '' : RM.orderNote(R, c, plan.tyre, plan.fuelLaps), due = RM.needsOther(R, c) && left > 0;
    hide(q('rule'), !due); set(q('rule'), wrong || (due ? `Still to come: a second type of dry tyre. Only ${RM.TYRES[RM.onlyTyre(c)].name.toLowerCase()}s used so far.` : '')); q('rule').classList.toggle('warn', !!wrong);
    const j = R.rejoin(c, c.want.fuelLaps); set(q('pit'), c.pit && c.pit.phase === 'stop' ? `Stopped for ${c.pit.t.toFixed(1)} s, adding ${Math.round(c.pit.add)} kg.` : `${j.service.toFixed(1)} s stationary, ${Math.round(j.loss)} s lost in all. Rejoins about P${j.pos}.${j.wait > 1 ? ` Your other car is coming in too, so ${j.first ? 'it' : 'this one'} would wait about ${Math.round(j.wait)} s.` : ''}`);
    if (R.time - c.advT > 1.5) { c.advT = R.time; c.adv = R.advice(c); }
    const a = c.adv; let txt = '', bad = false;
    if (R.phase === 'grid') txt = 'Waiting for the lights.'; else if (c.flat && !c.order) { txt = 'Puncture. Box this lap.'; bad = true; } else if (left > 0 && fl < 1.25 - (c.D / R.track.L % 1) && !c.order) { txt = 'Fuel is critical. Box this lap.'; bad = true; } else if (!a || a.stopIn == null) txt = 'No more stops needed.'; else txt = `Engineer: ${a.stopIn === 0 ? 'box now' : a.stopIn === 1 ? 'box next lap' : 'box in ' + a.stopIn + ' laps'} for ${RM.TYRES[a.next.tyre].name.toLowerCase()}s, ${a.next.laps} laps of fuel${R.easy && a.stopIn === 0 ? '. Stops are cheap right now' : ''}.`;
    set(q('adv'), txt); q('adv').classList.toggle('warn', bad); hide(use, !(a && a.next) || c.auto);
  }

  function qualiCard(k, c) {
    const el = $('car' + k); el.parts = {}; c.want.tyre = R.wet > 0.45 ? 'W' : R.wet > 0.12 ? 'I' : c.raceTyre; c.want.used = null;
    el.innerHTML = `${header(c)}${minder(true)}
      <div class="stat"><div><span>Best lap</span><b data-t="best"></b></div><div><span>Off the best</span><b data-t="gap"></b></div><div><span>New sets</span><b data-t="sets"></b></div><div><span>Race fuel</span><b data-t="fuel"></b></div></div>
      ${rubber()}
      <p class="status" data-t="now" aria-live="polite"></p>
      <div class="ord"><span class="lab">Effort</span>${seg('push', RM.PUSH.map(p => p.name), c.push)}</div>
      <div class="pitbox"><div class="row"><span class="lab">New set</span>${['S', 'M', 'H', 'I', 'W'].map(q => ty(q, `data-ty="${q}"`, q === c.want.tyre)).join('')}</div>
      <div class="row used" data-t="kit"></div><p data-t="first" class="note"></p>
      <button data-act="go" class="main"></button><p data-t="tip" class="note"></p>
      <button data-act="give">${HAND}</button></div>`;
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b || !R) return; const act = b.dataset.act; if (c.auto && !['follow', 'give'].includes(act)) { R.take(c); tabs(); }
      if (b.parentElement.dataset.key) { c.push = +b.dataset.i; if (live(c)) c.pace = RM.PUSH[c.push].pace; } else if (b.dataset.kit) c.want.used = +b.dataset.kit; else if (b.dataset.ty) { c.want.tyre = b.dataset.ty; c.want.used = null; }
      else if (act === 'follow') { focus = c.id; view.mode = 'follow'; view.pan = null; mapBtn(); } else if (act === 'give') { R.give(c); tabs(); }
      else if (act === 'go') { if (c.state === 'garage') { if (R.send(c, c.want.used !== null ? { used: c.want.used, push: c.push } : { tyre: c.want.tyre, push: c.push })) { focus = c.id; view.mode = 'follow'; mapBtn(); } } else R.abort(c); } refresh();
    };
  }
  function refreshQualiCard(k) {
    const el = $('car' + k), c = R.cars[el.dataset.id], q = n => part(el, `[data-t="${n}"]`), act = n => part(el, `[data-act="${n}"]`), on = live(c), home = c.state === 'garage';
    set(q('pos'), c.best ? 'P' + c.pos : '–'); set(q('best'), pace(c.best)); set(q('gap'), c.gap == null ? '–' : c.gap ? '+' + c.gap.toFixed(2) : 'Pole'); set(q('sets'), String(c.sets)); set(q('fuel'), c.raceFuel.toFixed(1) + ' laps'); hide(part(el, '.rubber'), home); if (!home) showRubber(el, c.tyre); if (!c.sets && c.want.used === null && home) c.want.used = 0;
    const kit = c.kit.map((y, i) => `<button class="set" data-kit="${i}" aria-pressed="${home && c.want.used === i}" ${home ? '' : 'disabled'}><i style="background:${RM.TYRES[y.c].col}"></i>${y.c} ${Math.max(0, Math.round((1 - y.wear) * 100))}%</button>`).join(''), K = q('kit'); if (K.dataset.v !== kit) { K.dataset.v = kit; K.innerHTML = kit ? '<span class="lab">Used</span>' + kit : ''; }
    const y = c.bestSet; set(q('first'), !y ? 'You start the race on the tyres that set your best lap.' : RM.TYRES[y.c].wet ? 'Best lap was on wet-weather tyres, so any tyre can start the race.' : `Starts the race on the ${RM.TYRES[y.c].name.toLowerCase()}s from the best lap, ${Math.max(0, Math.round((1 - y.wear) * 100))}% left.`);
    const busy = R.cars.filter(x => live(x) && !x.pit).length, lap = R.track.lapTime;
    set(q('now'), c.state === 'out' ? c.name + ' ' + c.why + '.' : home ? 'In the garage.' : c.pit ? 'In the pit lane.' : c.run === 'out' ? 'Out lap, warming the tyres.' : c.run === 'fly' ? `Flying lap: ${pace(R.time - c.lapT0)}${c.delta == null ? '' : `, ${c.delta > 0 ? '+' : ''}${c.delta.toFixed(2)} s to the best`}` : 'Heading back in.');
    cls(q('now'), 'status' + (c.run === 'fly' && c.delta < 0 ? ' k-good' : ''));
    el.querySelectorAll('.seg button').forEach((b, i) => press(b, c.push === i)); el.querySelectorAll('.ty').forEach(b => { press(b, home ? c.want.used === null && b.dataset.ty === c.want.tyre : b.dataset.ty === c.tyre.c); off(b, !home || !c.sets); });
    set(act('go'), home ? 'Send out' : 'Call off the lap'); off(act('go'), home ? !R.canSend(c) : !on || c.run === 'in'); hide(q('who'), !c.auto || !(on || home) || skip); hide(act('give'), c.auto || !(on || home)); press(act('follow'), focus === c.id && view.mode === 'follow');
    const latest = R.left - lap * 1.32; set(q('tip'), c.state === 'out' ? 'No more running today.' : !home ? 'Flat out is quickest, but mistakes are more likely.' : !R.canSend(c) ? 'Too late to start another lap.' : `${busy} ${busy === 1 ? 'car' : 'cars'} on track. Leave within ${clock(latest)} to get a lap in.`);
  }

  /* ---------- everything that updates five times a second ---------- */
  function radar(open = !!$('rScope').offsetParent) {
    const lap = R.track.lapTime * 1.06; $('rWhen').innerHTML || ($('rWhen').innerHTML = [[0, 'Now'], [1, '+1 lap'], [3, '+3 laps'], [6, '+6 laps']].map(q => `<button data-k="${q[0]}" aria-pressed="${q[0] === ahead}">${q[1]}</button>`).join(''));
    const end = R.quali ? R.length + lap : R.time + Math.max(0, R.laps * R.track.L - R.order[0].D) / R.track.L * lap; if (R.time - (R.outT ?? -99) > 4 || R.outT > R.time) { R.outT = R.time; set($('rOut'), RM.outlook(R.weather, R.time, lap, end)); }
    if (open) RM.drawRadar($('rScope'), R.weather, R.track, R.time, ahead * lap);
  }
  $('rWhen').onclick = e => { const b = e.target.closest('button'); if (!b) return; ahead = +b.dataset.k; $('rWhen').querySelectorAll('button').forEach(q => press(q, q === b)); radar(); };
  $('rHide').onclick = () => { const h = !$('rBody').hidden; $('rBody').hidden = h; set($('rHide'), h ? 'Show' : 'Hide'); $('rHide').setAttribute('aria-expanded', !h); radar(); };

  function towerCell(c, i) {
    if (R.quali) return c.state === 'out' ? 'Out' : c.run === 'fly' && c.delta != null ? (c.delta < 0 ? '−' : '+') + Math.abs(c.delta).toFixed(2) : !c.best ? c.run === 'out' ? 'Out lap' : 'No time' : i ? '+' + c.gap.toFixed(2) : pace(c.best);
    return c.state === 'out' ? 'Out' : c.pit ? 'Pit' : i === 0 ? (R.time < R.green + 5 ? '' : 'Leader') : c.lapsDown ? '+' + c.lapsDown + ' lap' : c.int == null ? '' : '+' + c.int.toFixed(1);
  }
  function refresh() {
    if (!R) return; const lap = R.leadLap(), narrow = innerWidth <= 1020, sees = { scope: !!$('rScope').offsetParent, trace: !!$('trace').offsetParent, rows: !narrow || tab === 'tower', card: k => !narrow || tab === 'car' + k }; compare(); off($('skip'), skip);      // ask the page about sizes before changing anything on it, or it has to be laid out twice
    set($('rLap'), R.quali ? `Qualifying ${clock(R.left)}` : R.phase === 'over' ? 'Finished' : `Lap ${lap}/${R.laps}`); radar(sees.scope);
    const soon = R.weather.chance(R.time + 180, R.time); set($('rWx'), (R.rain > 0.05 ? (R.rain > 0.5 ? 'Heavy rain' : 'Light rain') : 'Dry sky') + (R.wet > 0.05 ? `, track ${Math.round(R.wet * 100)}% wet` : '') + (R.rain <= 0.05 && soon > 0.1 ? `, ${Math.round(soon * 100)}% rain in 2 laps` : ''));
    const S = R.sc, flag = R.quali ? (R.left <= 0 ? 'Chequered flag' : '') : R.flag ? 'Chequered flag' : S ? (S.phase === 'in' ? 'Safety car in this lap' : S.phase === 'leave' ? 'Green flag' : 'Safety car') : R.vsc ? 'Virtual safety car' : ''; hide($('rFlag'), !flag); set($('rFlag'), flag); $('rFlag').classList.toggle('green', flag === 'Green flag');
    const G = o.goal; hide($('rGoal'), !G); if (G) { const ok = RM.targetMet(G, R); set($('rGoal'), `Sponsor: ${RM.targetText(G)}. ${ok ? 'On target' : 'Not yet'}`); $('rGoal').classList.toggle('ok', ok); }
    const rows = $('rows').children; if (sees.rows) R.order.forEach((c, i) => {
      const b = rows[i].firstChild, [u, s, n, q, age, em] = b.children; attr(b, 'data-id', String(c.id)); cls(b, (c.player ? 'me ' : '') + (c.id === focus ? 'fol ' : '') + (c.state === 'out' || (R.quali && c.state === 'garage') ? 'dim' : '') + (R.quali && c.run === 'fly' ? (c.delta < 0 ? 'fast' : 'fly') : ''));
      set(u, String(i + 1)); look(s, 'background', c.tm.col); set(n, c.code + (c.pen ? ' +' + c.pen : '')); set(q, c.tyre.c); look(q, 'borderColor', RM.TYRES[c.tyre.c].col); set(age, c.state === 'garage' || c.state === 'out' ? '' : String(c.tyre.age)); set(em, towerCell(c, i));
    });
    for (const k of [0, 1]) if (sees.card(k)) R.quali ? refreshQualiCard(k) : refreshRaceCard(k); radioCalls();      // a card that is not on the screen is brought up to date when its tab is opened
    if (R.msgs.length > shown) {
      const add = R.msgs.slice(shown); shown = R.msgs.length; let cue = '';
      for (const x of add) { const li = document.createElement('li'); li.className = 'k-' + x.kind; const b = document.createElement('b'); b.textContent = R.quali ? clock(R.length - x.t) : 'L' + x.lap; li.append(b, x.text); $('msgs').prepend(li); if (x.kind === 'bad') cue = 'bad'; else if (!cue && (x.kind === 'pit' || x.kind === 'good' || x.kind === 'flag')) cue = 'radio'; }
      while ($('msgs').children.length > 60) $('msgs').lastChild.remove(); if (cue && speed <= 2 && !skip) sound.cue(cue);
    }
    const L = $('lights'), t0 = R.green - R.time; hide(L, !!R.quali || !(R.phase === 'grid' || t0 > -0.5)); let n = 0; [...L.children].forEach((x, i) => { const y = R.phase === 'grid' && R.time > 0.8 + i * 0.85; if (y) n++; x.classList.toggle('lit', y); }); if (!L.hidden && n !== lit) sound.cue(n ? 'light' : 'go'); lit = n;
    const c = R.cars[focus], z = $('trace'); if (sees.trace) P.trace(z, R.track, [{ v: c.lastTrace, col: '#8d9296' }, { v: c.trace, col: '#fff', to: c.state === 'garage' ? 0 : R.node(c.D) }], false, c.name + ', speed in km/h. Grey is their best lap.');
    if (!$('reel').hidden) reel();
    if (R.phase === 'over' && !ended && !play) { ended = true; const mine = R; setTimeout(() => { if (R === mine) o.done(mine, tape); }, skip ? 400 : 2600); }
  }
  // Speed, pedals and forces of the car being followed. The boxes are made once and only the words in them change.
  let dashD = null;
  function dash(c, G) {
    const D = $('dash'), kind = G ? 'replay' : c.state === 'garage' ? 'garage' : 'live'; if (!dashD || dashD.kind !== kind) { dashD = { kind, at: -1 }; D.innerHTML = kind === 'garage' ? '<small></small>' : `<div><b></b><span></span></div>${kind === 'live' ? '<div class="ped" aria-hidden="true"><i style="--c:#46c36f"></i><i style="--c:#ff4b3a"></i></div>' : ''}<small><span></span> <span class="on" hidden>DRS open</span> <span class="on" hidden>Boost</span></small>`; }
    if (kind === 'garage') return set(D.firstChild, `${c.name} is in the garage.`); if (!G && dashD.at === R.time && dashD.id === c.id) return; dashD.at = R.time; dashD.id = c.id;      // nothing has moved since the last frame
    const v = Math.round(c.v * 3.6), top = D.firstChild, sm = D.lastChild; set(top.firstChild, String(v)); set(top.lastChild, ' km/h, gear ' + (!G && c.v < 1 ? 'N' : RM.gear(v))); if (G) return set(sm.firstChild, `${c.name}, P${c.pos}`);
    const up = R.track.sl[R.node(c.D)], slope = Math.abs(up) > 0.012 ? `, ${Math.round(Math.abs(up) * 100)}% ${up > 0 ? 'uphill' : 'downhill'}` : '', gl = Math.abs(c.ay || 0) / 9.81, gb = (c.ax || 0) / 9.81, ped = D.children[1].children;
    look(ped[0], '--v', Math.round(c.thr * 100) + '%'); look(ped[1], '--v', Math.round(c.brk * 100) + '%'); set(sm.firstChild, `${c.name}. ${gl.toFixed(1)} g cornering, ${Math.abs(gb).toFixed(1)} g ${gb < 0 ? 'braking' : 'accelerating'}${slope}`); hide(sm.children[1], !c.drs); hide(sm.children[2], !(c.ers === 2 && c.canBoost && c.soc > 0));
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
  function tabs() { if (R.quali && tab === 'tyres') tab = 'car0'; const c = R.cars.filter(q => q.player); $('tabs').innerHTML = [...c.map((q, k) => ['car' + k, q.code + (q.auto && !skip ? '<small>Auto</small>' : '')]), ['tower', 'Order'], ...(R.quali ? [] : [['tyres', 'Tyres']]), ['radar', 'Radar'], ['radio', 'Radio']].map(q => `<button data-tab="${q[0]}" aria-pressed="${tab === q[0]}">${q[1]}</button>`).join(''); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('show', p.id === tab)); }
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; const k = { car0: 0, car1: 1 }[tab]; if (k !== undefined && !play) { focus = o.team * 2 + k; view.pan = null; } tabs(); refresh(); } };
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
  const keep = () => { if (R && o.save && !R.quali && !play && R.phase === 'race') { saved = R.time; savedAt = performance.now(); o.save(R); } };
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
    if (skip) { while (performance.now() - t0 < 100 && R.phase !== 'over') { R.step(); tape.push(); } acc = 0; }
    else { acc = Math.min(acc + dt * speed, 0.6 * Math.max(1, speed)); while (acc >= RM.DT) { R.step(); tape.push(); acc -= RM.DT; if (performance.now() - t0 > 45) { acc = 0; break; } } }
    view.draw(acc / RM.DT, dt, focus, inset); hear(); if (R.time - saved > 20 && t0 - savedAt > 6000) keep();      // at 8x, twenty seconds of racing pass in two and a half
    uiT -= dt; if (uiT <= 0) { uiT = 0.2; refresh(); } if (R) dash(R.cars[focus]);
  };
})();
