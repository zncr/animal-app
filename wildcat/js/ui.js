// The page: start screen, tools, panels, and the clock. It reads the game, calls the actions in game.js,
// and tells the 3D view what to show. All panel buttons carry data-do, and DO below says what each one does.
import * as G from './game.js';
import { N, BLOCK, NB, ERAS, REGIONS, SURVEYS, RIGS, MUD, CASING, TROUBLE, COMPLETE, BUILDINGS, PIPES, GOODS, FLUIDS, RIVALS, LAYERS, ORES } from './data.js';
import { X, Y, blockOf, blockName, slopeAt, column, heat } from './geology.js';
import { covers, done, field, prospect, proved } from './survey.js';
import { guess, canDrill, completeCost, maxStages, fmt } from './drill.js';
import { potential, end, endName, gives } from './flow.js';
import { cost, credit } from './money.js';
import { drawBelow, drawProfile } from './section.js';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const big = (n, u = '$') => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return s + u + (a >= 1e9 ? (a / 1e9).toFixed(2) + 'bn' : a >= 1e6 ? (a / 1e6).toFixed(a < 1e7 ? 2 : 1) + 'm' : a >= 1e4 ? Math.round(a / 1e3) + 'k' : a >= 100 ? fmt(a) : a.toFixed(2)); };
const day = d => new Date(Date.UTC(ERAS[g.era].year, 0, 1 + d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const pct = p => Math.round(p * 100) + '%', press = v => `aria-pressed="${!!v}"`, KEY = 'wildcat.save';
let g = null, view = null, speed = 0, shown = 0, last = 0, owed = 0, lastNews = 0, html = '', held = false;
const ui = { tool: 'spot', at: null, sel: null, scan: 's2d', dir: 'x', layer: null, build: 'sep', from: null, to: null, kind: null, size: 'p3', careful: 0, plan: { k: null, rig: null, mud: 'mid', casing: 'basic', side: 0, dir: 0 }, stages: 12, under: false, msg: '' };
const pick = { era: 'modern', region: 'plains' };

// ---- Panels. Each returns HTML for what is chosen now. ----
const dl = (rows, cls = '') => `<dl class="${cls}">${rows.filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
const cut = '<img class="cut" id="cut" alt="Cut through the ground, west to east">';
const P = {
  spot() {
    if (ui.sel) { const e = end(g, ui.sel); if (e) return ui.sel[0] === 'w' ? P.well(e) : ui.sel[0] === 'n' ? P.node(e) : P.buyer(e); ui.sel = null; }
    const i = ui.at; if (i == null) return `<h2>Pick a spot</h2><p class="note">Tap the land to see what is known about it. Drag to move, pinch to zoom, and turn with two fingers or the right mouse button.</p>`;
    const b = blockOf(i), own = g.owner[b], w = g.world, z = w.height[i], rig = g.wells.find(o => o.i === i && o.owner > 1), see = prospect(g, i), k = ui.plan.k ?? best(see), ore = w.oreAt[i], ok = ore >= 0 && proved(g)[ore];
    return `<h2>Block ${blockName(b)}</h2><p class="note">${own === 1 ? 'Your lease' : own ? `Leased by ${RIVALS[own - 2].name}` : 'Not leased'}. ${z < 0 ? `Sea, ${fmt(-z)} m deep` : `${fmt(z)} m above the sea`}${slopeAt(w, i) > .15 ? ', on a steep slope' : ''}.${rig ? ` ${rig.name} has a ${rig.state === 'dry' ? 'dry hole' : rig.state === 'drilling' ? 'rig drilling' : 'producing well'} here.` : ''}</p>${cut}
    <h3>What could be below</h3><div class="odds">${see.map(o => `<button data-do="target" data-v="${o.k}" ${press(o.k === k)}><span>${o.name}</span><span>${o.tight ? (o.by ? ['Poor', 'Fair', 'Good', 'Rich'][Math.min(3, o.sweet * 4 | 0)] : 'Unknown') : pct(o.chance)}</span>${o.tight ? '' : `<i><b style="width:${pct(o.chance)}"></b></i>`}<small>About ${fmt(o.depth / 10) * 10 || Math.round(o.depth / 10) * 10} m down, give or take ${fmt(o.sigma)} m. ${o.tight ? 'Always there, but only flows if you frack it.' : o.why ? o.why + '.' : ''}</small></button>`).join('')}</div>
    ${ok ? `<p class="ok">Proved ${ORES[w.ores[ore].kind].name.toLowerCase()} here, ${w.ores[ore].depth} m down. Build a mine on it.</p>` : ''}
    ${own === 1 ? plan(i, k, see) : own ? '' : `<div class="row"><button class="main" data-do="lease" data-v="${b}">Lease block ${blockName(b)} for ${big(G.leaseCost(g, b))}</button></div><p class="note">One square kilometre. You also pay a small rent each day.</p>`}`;
  },
  well(w) {
    const n = g.flow?.nodes['w' + w.id], c = w.comp, name = `<h2>${esc(w.name)}</h2>`, log = `<h3>The hole so far</h3><ul class="log">${w.log.slice().reverse().map(l => l.trouble ? `<li class="bad"><span>${fmt(l.depth)} m</span><span><b>${TROUBLE[l.trouble].name}</b>, ${big(l.bill)} and ${l.days} ${l.days === 1 ? 'day' : 'days'}</span></li>` : `<li class="${l.pay ? 'hit' : ''}"><span>${fmt(l.depth)} m</span><span><b>${l.name}</b>${l.pay ? `: ${l.pay} m of ${l.fluid}` : l.fluid === 'water' ? ': salty water' : ''}</span></li>`).join('')}</ul>`;
    if (w.owner > 1) return `<h2>${w.name}</h2><p class="note">${w.state === 'drilling' ? 'A rival rig is drilling here.' : w.state === 'dry' ? 'They found nothing here.' : `Producing from the ${LAYERS[w.comp.k].name}. Anything under your land in the same fold is draining too.`}</p>${cut}`;
    if (w.state === 'drilling') return `${name}<p class="note">${w.wait ? `Stopped to fix a problem: ${w.wait} ${w.wait === 1 ? 'day' : 'days'} left.` : `Drilling through ${column(g.world, w.i)[w.reached].name.toLowerCase()}.`}</p>${cut}${dl([['Depth', fmt(w.depth) + ' m'], w.side && ['Sideways', `${fmt(w.run)} of ${fmt(w.side)} m`], ['Days so far', w.days], ['Spent so far', big(w.spent)]])}${log}`;
    if (w.state === 'plugged') return `${name}<p class="note">Plugged with cement and closed for good.</p>${dl([['It cost', big(w.spent)]])}${log}`;
    if (w.state === 'decide') return `${name}<p class="note">The hole is finished and cased. Choose which layer to open.</p>${cut}${w.found.slice().reverse().map(f => { const L = LAYERS[f.k], st = Math.min(ui.stages, maxStages(w, f.k)), T = heat(g.world, w.i, column(g.world, w.i)[f.k].top), fr = g.year >= COMPLETE.frac.from; return `<h3>${L.name}</h3><p class="note">${f.fluid === 'tight' ? `Oil locked in tight rock. Only flows if fracked.${w.side ? '' : ' A sideways hole would take many more stages.'}` : f.fluid === 'water' ? `Salty water at ${Math.round(T)} °C with ${Math.round(g.world.li[w.i])} mg of lithium a litre.` : `${Math.round(f.pay)} m of rock holding ${f.fluid}.`}</p><div class="row">${f.fluid === 'tight' ? '' : `<button data-do="open" data-v="${f.k}" data-how="natural">${f.fluid === 'water' ? 'Use the hot water' : 'Perforate'}, ${big(completeCost(g, w, f.k, 'natural'))}</button>`}${f.fluid !== 'water' && fr ? `<button data-do="open" data-v="${f.k}" data-how="frac">Frack ${st} stages, ${big(completeCost(g, w, f.k, 'frac', st))}</button>` : ''}</div>${f.fluid !== 'water' && fr && maxStages(w, f.k) > 3 ? `<label for="stg${f.k}">Stages</label><input type="range" id="stg${f.k}" data-set="stages" min="4" max="${maxStages(w, f.k)}" value="${st}">` : ''}`; }).join('')}<details><summary>How fracking works</summary><p>${COMPLETE.frac.how} Each stage cracks one short length of the well. More stages reach more rock.</p></details><div class="row"><button data-do="plug">Plug and leave it, ${big(G.plugCost(g))}</button></div>${log}`;
    const q = potential(g, w, 6), linked = g.pipes.some(p => p.from === 'w' + w.id), brine = c.fluid === 'brine', lift = g.nodes.some(o => o.on === w.id);
    return `${name}<p class="note">${c.how === 'frac' ? `Fracked in ${c.stages || 1} stages in` : 'Open to'} the ${LAYERS[c.k].name}, ${fmt(g.day - c.day)} days.</p>${n?.note || q.note ? `<p class="${linked && n?.oil > 5 ? 'note' : 'warn'}">${n?.note || q.note}.</p>` : ''}${brine ? dl([['Hot water', fmt(n?.brine || 0) + ' bbl a day'], ['Temperature', Math.round(q.T) + ' °C']]) : dl([['Oil', fmt(n?.oil || 0) + ' bbl a day'], ['Gas', fmt(n?.gas || 0) + ' mcf a day'], ['Water', fmt(n?.water || 0) + ' bbl a day'], ['Pressure at the top', Math.round(q.p || 0) + ' bar'], ['Produced so far', big(c.cum, '') + (c.fluid === 'gas' ? ' mcf' : ' bbl')], ['Well cost', big(w.spent)]])}
    <div class="row">${linked ? '' : `<button class="main" data-do="pipeFrom" data-v="w${w.id}">Lay a pipe from here</button>`}${lift || c.fluid === 'gas' ? '' : ['jack', 'esp'].filter(k => g.year >= BUILDINGS[k].from && !(brine && k === 'jack')).map(k => `<button data-do="lift" data-v="${k}">${BUILDINGS[k].name}, ${big(G.buildCost(g, k, w.i))}</button>`).join('')}<button data-do="valve">${w.open ? 'Shut the well' : 'Open the well'}</button><button data-do="plug">Plug it, ${big(G.plugCost(g))}</button></div>${cut}${log}`;
  },
  node(n) {
    const B = BUILDINGS[n.key], f = g.flow?.nodes['n' + n.id] || {}, s = f.in || {}, id = 'n' + n.id, free = gives(g, id).filter(k => !g.pipes.some(p => p.from === id && p.kind === k)), O = n.ore != null && ORES[g.world.ores[n.ore].kind];
    return `<h2>${B.name}</h2><p class="note">${B.text}</p>${dl([s.oil > 0 && ['Oil in', fmt(s.oil) + ' bbl a day'], s.gas > 0 && ['Gas in', fmt(s.gas) + ' mcf a day'], s.water > 0 && ['Water in', fmt(s.water) + ' bbl a day'], s.brine > 0 && ['Brine in', fmt(s.brine) + ' bbl a day'], n.key === 'tank' && ['In the tanks', `${fmt(n.stock || 0)} of ${fmt(B.keep)} bbl`], f.truck > 0 && ['Trucks take', `${fmt(f.truck)} bbl a day`], f.truck > 0 && ['Truck cost', `${big(f.fee)} a bbl to the ${f.to.toLowerCase()}`], f.burned > .5 && ['Gas burned', fmt(f.burned) + ' mcf a day'], f.carted > .5 && ['Water carted off', fmt(f.carted) + ' bbl a day'], f.made > 0 && ['Made', `${f.made < 10 ? f.made.toFixed(2) : fmt(f.made)} ${GOODS[B.makes || f.good].unit} a day`], O && ['Ore left', big(f.left || 0, '') + ' t'], ['Running cost', big(cost(g, B.run)) + ' a day']])}
    ${free.length ? `<div class="row"><button class="main" data-do="pipeFrom" data-v="${id}">Lay a pipe from here</button></div><p class="note">Nothing takes the ${free.map(k => FLUIDS[k].name.toLowerCase()).join(' or the ')} from here yet.${n.key === 'tank' ? ' Trucks are collecting.' : ''}</p>` : ''}${pipesAt(id)}<div class="row"><button data-do="remove" data-v="${id}">Pull it down</button></div>`;
  },
  buyer(b) { const id = 'b' + g.world.buyers.indexOf(b), s = g.flow?.nodes[id]?.in || {}; return `<h2>${b.name}</h2><p class="note">${b.text}</p><h3>Buys</h3>${dl(Object.entries(b.takes).map(([k, m]) => [GOODS[k].name, `${big(g.price[k] * m)} a ${GOODS[k].unit}`]))}<h3>Terms</h3>${dl([['To connect a pipe', big(cost(g, b.tie))], ...Object.entries(b.cap).map(([k, v]) => [`Most ${GOODS[k].name.toLowerCase()} a day`, `${fmt(v)} ${GOODS[k].unit}`]), b.need && ['Pressure wanted', b.need + ' bar'], s.oil > 0 && ['You send', fmt(s.oil) + ' bbl a day'], s.gas > 0 && ['You send', fmt(s.gas) + ' mcf a day']])}${pipesAt(id)}`; },
  scan() {
    const S = SURVEYS[ui.scan], ready = [...new Set(g.surveys.filter(s => s.ends <= g.day).map(s => s.key))].filter(k => !['walk', 'core', 's2d', 's3d'].includes(k));
    return `<h2>Scan the ground</h2>${ready.length ? `<h3>Show on the map</h3><div class="choice">${ready.map(k => `<button data-do="layer" data-v="${k}" ${press(ui.layer === k)}>${SURVEYS[k].name}</button>`).join('')}</div>` : ''}<div class="cards">${Object.entries(SURVEYS).map(([k, s]) => g.year < s.from ? `<button disabled><span>${s.name}</span><span>${s.from}</span></button>` : `<button data-do="scan" data-v="${k}" ${press(ui.scan === k)}><span>${s.name}</span><span>${big(cost(g, s.cost))}</span><small>${s.shows}${k === ui.scan ? ` Takes ${s.days} days.` : ''}</small></button>`).join('')}</div>`.replace('<div class="cards">', `${ui.at == null ? '<p class="note" style="margin-top:8px">Choose a scan, then tap where to do it.</p>' : `<h3>${S.name} at ${blockName(blockOf(ui.at))}</h3>${S.area === 'line' ? `<div class="choice"><button data-do="dir" data-v="x" ${press(ui.dir === 'x')}>West to east</button><button data-do="dir" data-v="y" ${press(ui.dir === 'y')}>North to south</button></div>` : ''}<div class="row"><button class="main" data-do="survey">Start for ${big(G.surveyCost(g, ui.scan, ui.at))}</button></div>`}<details><summary>How it works</summary><p>${S.how}</p></details><div class="cards">`);
  },
  build() {
    const B = BUILDINGS[ui.build], no = ui.at == null ? null : G.canBuild(g, ui.build, ui.at);
    return `<h2>Build</h2>${ui.at == null ? '<p class="note">Choose what to build, then tap where it goes.</p>' : `<h3>${B.name} in ${blockName(blockOf(ui.at))}</h3>${no ? `<p class="warn">${no}.</p>` : `<p class="note">${fmt(g.world.height[ui.at])} m above the sea. ${ui.build === 'tank' ? 'High ground helps: oil can then run downhill by itself.' : ''}</p>`}<div class="row"><button class="main" data-do="build" ${no ? 'disabled' : ''}>Build for ${big(G.buildCost(g, ui.build, ui.at))}</button></div>`}
    <div class="cards">${Object.entries(BUILDINGS).map(([k, b]) => g.year < b.from ? `<button disabled><span>${b.name}</span><span>${b.from}</span></button>` : `<button data-do="kind" data-v="${k}" ${press(ui.build === k)}><span>${b.name}</span><span>${big(cost(g, b.cost))}</span><small>${b.text}</small></button>`).join('')}</div>`;
  },
  pipe() {
    const a = ui.from && end(g, ui.from) ? ui.from : ui.from = null; if (!a) return `<h2>Pipes</h2><p class="note">Tap where the pipe starts: a well or a building.</p>${pipesAt()}`;
    const from = `<h2>Pipe from ${esc(endName(g, a))}</h2>`; if (!ui.to) return `${from}<p class="note">It can carry ${gives(g, a).map(k => FLUIDS[k].name.toLowerCase()).join(', ') || 'nothing yet'}. Now tap where it goes.</p><div class="row"><button data-do="pipeOff">Start again</button></div>`;
    const kinds = G.kindsBetween(g, a, ui.to); if (!kinds.length) return `${from}<p class="warn">${esc(endName(g, ui.to))} cannot take what comes from here.</p><div class="row"><button data-do="pipeOff">Start again</button></div>`;
    if (!kinds.includes(ui.kind)) ui.kind = kinds.find(k => !g.pipes.some(p => p.from === a && p.kind === k)) || kinds[0]; const p = trial(), u = ui.kind === 'gas' ? 'mcf' : 'bbl';
    return `${from}<p class="note">To ${esc(endName(g, ui.to))}, ${p.km.toFixed(1)} km.</p>${kinds.length > 1 ? `<h3>Carrying</h3><div class="choice">${kinds.map(k => `<button data-do="fluid" data-v="${k}" ${press(ui.kind === k)}>${FLUIDS[k].name}</button>`).join('')}</div>` : ''}<img class="cut" id="prof" alt="Height of the ground along the pipe and how high the pressure can lift the flow">
    ${p.cap ? `<p class="ok">Will carry up to ${fmt(p.cap)} ${u} a day.</p>` : `<p class="warn">${ui.kind === 'gas' ? `Gas leaves at ${p.pIn.toFixed(0)} bar and must arrive at ${p.pOut}. Put a compressor in between.` : `Nothing will flow. It starts with ${p.pIn.toFixed(1)} bar, which cannot lift it over this ground. Go round, or put a pump station first.`}</p>`}
    <h3>Route</h3><div class="choice"><button data-do="care" data-v="0" ${press(!ui.careful)}>Short</button><button data-do="care" data-v="1" ${press(ui.careful)}>Avoid climbing</button></div><h3>Size</h3><div class="choice">${Object.entries(PIPES).filter(([, q]) => g.year >= q.from).map(([k, q]) => `<button data-do="size" data-v="${k}" ${press(ui.size === k)}>${q.name}</button>`).join('')}</div>
    <div class="row"><button class="main" data-do="pipe">Lay it for ${big(p.cost)}</button><button data-do="pipeOff">Start again</button></div>${ui.to[0] === 'b' ? `<p class="note">Includes ${big(cost(g, end(g, ui.to).tie))} to connect to the ${end(g, ui.to).name.toLowerCase()}.</p>` : ''}`;
  },
  money() {
    const m = g.month, prev = g.months[g.months.length - 1], sum = o => Object.values(o).reduce((a, b) => a + b, 0), book = b => dl([...Object.entries(b.in).map(([k, v]) => [k, big(v)]), ...Object.entries(b.out).map(([k, v]) => [k, big(-v)]), ['Left over', big(sum(b.in) - sum(b.out))]], 'sum'), step = cost(g, 1e6), can = credit(g);
    return `<h2>Money</h2>${dl([['Cash', big(g.cash)], ['Owed to the bank', big(g.debt)], ['Can still borrow', big(can)]])}<div class="row"><button data-do="borrow" ${can < 1 ? 'disabled' : ''}>Borrow ${big(Math.min(step, can))}</button><button data-do="repay" ${g.debt < 1 || g.cash < 1 ? 'disabled' : ''}>Pay back ${big(Math.min(step, g.debt || step))}</button></div><p class="note" style="margin-top:8px">Interest is 9% a year. The bank lends more as you earn more.</p><h3>This month</h3>${book(m)}${prev ? `<h3>Last month</h3>${book(prev)}` : ''}<h3>Prices, last three years</h3>${Object.entries(GOODS).map(([k, G]) => `<div class="price"><span>${G.name}<small>a ${G.unit}</small></span>${spark(g.prices[k])}<b>${big(g.price[k])}</b></div>`).join('')}`;
  },
  news() { return `<h2>News</h2><ul class="news">${g.news.map(n => `<li><time>${day(n.day)}</time><b>${esc(n.title)}</b><span>${esc(n.text)}</span>${n.more?.key ? trouble(n.more) : ''}${n.i != null ? `<br><button class="link" data-do="goto" data-v="${n.i}">Show me</button>` : ''}</li>`).join('')}</ul>`; },
};
const trouble = m => `<p>It cost ${big(m.bill)}${m.days ? `, plus ${big(m.rig)} for ${m.days} idle rig ${m.days === 1 ? 'day' : 'days'}` : ''}.</p><details><summary>How it works</summary><p>${TROUBLE[m.key].why} ${TROUBLE[m.key].fix}</p></details>`;
const best = see => see.filter(o => !o.tight).sort((a, b) => b.chance - b.depth / 3e4 - a.chance + a.depth / 3e4)[0].k;   // between equal odds, the shallow one costs less
const pipesAt = id => { const l = g.pipes.filter(p => !id || p.from === id || p.to === id); return l.length ? `<h3>Pipelines</h3>${l.map(p => { const f = g.flow?.pipes[p.id]; return `<dl><dt>${esc(endName(g, p.from))} to ${esc(endName(g, p.to))}: ${FLUIDS[p.kind].name.toLowerCase()}, ${PIPES[p.size].name}</dt><dd>${f ? f.stop >= 0 && !f.cap ? 'Stopped' : `${fmt(f.flow)} a day` : 'Waiting'}</dd></dl><div class="row"><button data-do="remove" data-v="p${p.id}">Take up this pipe</button></div>`; }).join('')}` : ''; };
const spark = a => { if (a.length < 2) return '<svg></svg>'; const lo = Math.min(...a), hi = Math.max(...a), y = v => 25 - (v - lo) / (hi - lo || 1) * 22; return `<svg viewBox="0 0 92 28" role="img" aria-label="From ${big(lo)} to ${big(hi)}"><title>Low ${big(lo)}, high ${big(hi)}</title><path d="M${a.map((v, k) => `${(k / (a.length - 1) * 88 + 2).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}"/></svg>`; };
function plan(i, k, see) {
  const o = see.find(s => s.k === k), sea = g.world.height[i] < 0, rigs = Object.entries(RIGS).filter(([, r]) => g.year >= r.from && g.year <= (r.to || 9999) && !!r.sea === sea), p = ui.plan; if (G.busy(g, i)) return '<p class="note" style="margin-top:12px">Something already stands here. Pick another spot for a well.</p>';
  if (!rigs.length) return '<p class="warn">No rig can work at sea yet.</p>'; if (!rigs.some(([r]) => r === p.rig)) p.rig = (rigs.find(([, r]) => r.max > o.depth + 60) || rigs[0])[0]; const R = RIGS[p.rig]; if (!R.side) p.side = 0; const full = { ...p, i, k }, no = canDrill(g, full), e = guess(g, full), pickOne = (t, set, key) => `<h3>${t}</h3><div class="choice">${set.map(([v, r]) => `<button data-do="set" data-k="${key}" data-v="${v}" ${press(p[key] === v)}>${r.name}</button>`).join('')}</div>`;
  return `<h3>Plan a well</h3><p class="note">Aiming for the ${LAYERS[k].name}.</p>${pickOne('Rig', rigs, 'rig')}<p class="note">${R.how}</p>${pickOne('Mud', Object.entries(MUD), 'mud')}<p class="note">${MUD[p.mud].text}</p>${pickOne('Casing', Object.entries(CASING), 'casing')}<p class="note">${CASING[p.casing].text}</p>
  ${R.side ? `<h3>Sideways through the layer: <output id="sideO">${p.side ? fmt(p.side) + ' m' : 'no'}</output></h3><input type="range" id="side" aria-label="Metres to run sideways" data-set="side" min="0" max="3000" step="250" value="${p.side}">${p.side ? `<div class="choice">${['East', 'South', 'West', 'North'].map((n, v) => `<button data-do="set" data-k="dir" data-v="${v}" ${press(+p.dir === v)}>${n}</button>`).join('')}</div>` : ''}` : ''}
  ${dl([['Likely cost', `${big(e.cost)} or more`], ['Likely time', `${Math.round(e.days)} days`]])}${no ? `<p class="warn">${no}.</p>` : ''}<div class="row"><button class="main" data-do="drill" ${no ? 'disabled' : ''}>Drill here</button><button data-do="core">Core hole, ${big(G.surveyCost(g, 'core', i))}</button></div><p class="note">A core hole goes to 500 m and proves coal and metals, not oil.</p>`;
}
const trial = () => { const key = [ui.from, ui.to, ui.kind, ui.size, ui.careful].join(); if (trial.key !== key || trial.day !== g.day) { trial.p = G.planPipe(g, ui.from, ui.to, ui.kind, ui.size, ui.careful); trial.key = key; trial.day = g.day; } return trial.p; };

// ---- What the buttons do ----
const say = no => { ui.msg = no || ''; if (no) toast({ tone: 'bad', title: no, text: '' }, 3500); return !no; };
const DO = {
  target: v => ui.plan.k = +v, lease: v => say(G.lease(g, +v)), set: (v, d) => ui.plan[d.k] = d.k === 'dir' ? +v : v,
  drill() { const see = prospect(g, ui.at), i = ui.at; if (say(G.drill(g, { ...ui.plan, i, k: ui.plan.k ?? best(see) }))) { ui.sel = 'w' + g.wells[g.wells.length - 1].id; if (!speed) run(1); } },
  core() { if (say(G.survey(g, 'core', ui.at)) && !speed) run(1); },
  open(v, d) { const w = end(g, ui.sel); say(G.complete(g, w.id, +v, d.how, d.how === 'frac' ? Math.min(ui.stages, maxStages(w, +v)) : 0)); },
  plug: () => say(G.plug(g, +ui.sel.slice(1))), valve() { const w = end(g, ui.sel); w.open = !w.open; }, lift: v => say(G.build(g, v, end(g, ui.sel).i)),
  remove(v) { G.remove(g, v); if (v === ui.sel) ui.sel = null; },
  scan(v) { ui.scan = v; if (['s2d', 's3d'].includes(v)) ui.layer = null; }, dir: v => ui.dir = v, layer: v => ui.layer = ui.layer === v ? null : v,
  survey() { if (say(G.survey(g, ui.scan, ui.at, ui.dir))) { if (!['walk', 'core', 's2d', 's3d'].includes(ui.scan)) ui.layer = ui.scan; if (!speed) run(1); } },
  kind: v => ui.build = v, build() { if (say(G.build(g, ui.build, ui.at))) { const n = g.nodes[g.nodes.length - 1]; if (!n.on) { ui.tool = 'spot'; ui.sel = 'n' + n.id; } } },
  pipeFrom(v) { ui.tool = 'pipe'; ui.from = v; ui.to = null; }, pipeOff() { ui.from = ui.to = null; }, fluid: v => ui.kind = v, size: v => ui.size = v, care: v => ui.careful = +v,
  pipe() { if (say(G.pipe(g, ui.from, ui.to, ui.kind, ui.size, ui.careful))) { ui.from = ui.to; ui.to = null; if (ui.from[0] === 'b') ui.from = null; if (!speed) run(1); } },
  borrow: () => say(G.borrow(g, Math.min(cost(g, 1e6), credit(g)))), repay: () => say(G.repay(g, Math.min(cost(g, 1e6), g.debt))),
  goto(v) { choose(+v); view.look(+v); },
};
const near = (i, all) => { let b = null, d = 2.3; const t = (id, j) => { const q = Math.hypot(X(i) - X(j), Y(i) - Y(j)); if (q < d) { d = q; b = id; } }; g.wells.forEach(w => (w.owner === 1 || all) && t('w' + w.id, w.i)); g.nodes.forEach(n => !n.on && t('n' + n.id, n.i)); g.world.buyers.forEach((b, k) => t('b' + k, b.i)); return b; };
function choose(i) { ui.tool = 'spot'; ui.sel = near(i, true); ui.at = ui.sel ? end(g, ui.sel).i : i; }
function onPick(i) {
  if (!g || !$('menu').hidden) return;
  if (ui.tool === 'pipe') { const e = near(i); if (!e) return; if (!ui.from) ui.from = e[0] === 'b' ? null : e; else if (e !== ui.from) ui.to = e; }
  else if (ui.tool === 'scan' || ui.tool === 'build') { ui.at = i; if (ui.tool === 'build' && BUILDINGS[ui.build].onWell) { const w = near(i); if (w?.[0] === 'w') ui.at = end(g, w).i; } }
  else { if (ui.tool !== 'spot') ui.tool = 'spot'; choose(i); }
  refresh(true);
}

// ---- Painting the page ----
function refresh(all) {
  if (!g) return; $('coName').textContent = g.name; $('date').textContent = day(g.day); $('cash').textContent = big(g.cash); $('cash').className = g.cash < 0 ? 'neg' : ''; $('oil').textContent = big(g.price.oil) + ' a bbl'; $('hint').textContent = G.nextStep(g);
  document.querySelectorAll('[data-speed]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.speed === speed)); document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === ui.tool)); $('under').setAttribute('aria-pressed', ui.under);
  if (held && !all) return; const h = P[ui.tool](); if (h !== html) { html = h; const f = document.activeElement?.id, open = [...$('body').querySelectorAll('details')].map(d => d.open), top = $('panel').scrollTop; $('body').innerHTML = h; [...$('body').querySelectorAll('details')].forEach((d, k) => d.open = open[k] || false); if (all !== 'top') $('panel').scrollTop = top; if (f && $('body').contains($(f))) $(f).focus(); pictures(); }
  if (all) { ghosts(); paintMap(); }
}
function pictures() { const c = $('cut'), p = $('prof'), i = ui.sel ? end(g, ui.sel)?.i : ui.at; if (c && i != null) { const see = ui.sel ? null : prospect(g, i).find(o => o.k === (ui.plan.k ?? best(prospect(g, i)))); drawBelow(c, g, i, see?.depth, !ui.sel); } if (p) drawProfile(p, g, trial()); }
function ghosts() {
  if (ui.tool === 'build' && ui.at != null) { const no = G.canBuild(g, ui.build, ui.at); view.showGhost({ model: ui.build, i: ui.at, bad: !!no }); }
  else if (ui.tool === 'pipe' && ui.from) { const p = ui.to && ui.kind && G.kindsBetween(g, ui.from, ui.to).length ? trial() : null; view.showGhost(p ? { path: p.path, kind: ui.kind, size: ui.size, stop: p.cap ? -1 : p.stop } : { i: end(g, ui.from).i }); }
  else view.showGhost(ui.at != null && ['spot', 'scan'].includes(ui.tool) ? { i: ui.at, flat: !!ui.sel } : null);
}
// Colours for scan pictures: one hue from pale to strong, except gravity, which runs light to heavy either side of grey.
const HUE = { mag: [176, 52, 120], rad: [70, 130, 20], chem: [190, 96, 20], mt: [10, 122, 130] }, ENDS = { grav: ['Light rock', 'Heavy rock'], mag: ['Weak', 'Magnetic'], rad: ['Quiet', 'Radioactive'], chem: ['Clean soil', 'Traces found'], mt: ['Dry', 'Hot and salty'] };
const shade = (k, v) => { if (k === 'grav') { const t = Math.min(1, Math.abs(v - .5) * 2.6), c = v < .5 ? [214, 77, 140] : [22, 84, 150]; return c.map(q => 225 + (q - 225) * t); } const t = Math.min(1, Math.max(0, (v - .08) / .75)); return HUE[k].map(q => 248 + (q - 248) * t); };
function paintMap() {
  view.repaint((x, s) => {
    const k = ui.layer; if (k) { const f = field(g.world, k), L = done(g, k); for (let i = 0; i < N * N; i++) if (L.some(o => covers(o, i))) { x.fillStyle = `rgba(${shade(k, f[i]).map(Math.round)},.82)`; x.fillRect(X(i) * s, Y(i) * s, s + .5, s + .5); } }
    const colour = o => o === 1 ? '#ffffff' : RIVALS[o - 2].colour; g.owner.forEach((o, b) => { if (!o) return; const u = (b % NB) * BLOCK * s, v = ((b / NB) | 0) * BLOCK * s, w = BLOCK * s; x.globalAlpha = o === 1 ? .2 : .26; x.fillStyle = colour(o); x.fillRect(u, v, w, w); x.globalAlpha = 1; x.strokeStyle = colour(o); x.lineWidth = o === 1 ? 5 : 3.5; x.strokeRect(u + 3, v + 3, w - 6, w - 6); });
    for (const o of done(g, 's2d')) { x.strokeStyle = '#13262b'; x.lineWidth = 2.5; x.setLineDash([9, 6]); x.beginPath(); if (o.dir === 'x') { x.moveTo(0, (Y(o.i) + .5) * s); x.lineTo(N * s, (Y(o.i) + .5) * s); } else { x.moveTo((X(o.i) + .5) * s, 0); x.lineTo((X(o.i) + .5) * s, N * s); } x.stroke(); x.setLineDash([]); }
    if (ui.at != null && ui.tool === 'spot' && !ui.sel) { const b = blockOf(ui.at); x.strokeStyle = '#ffd23d'; x.lineWidth = 4; x.strokeRect((b % NB) * BLOCK * s, ((b / NB) | 0) * BLOCK * s, BLOCK * s, BLOCK * s); }
    if (ui.at != null && ui.tool === 'scan') { x.fillStyle = 'rgba(255,210,61,.42)'; const o = { key: ui.scan, i: ui.at, dir: ui.dir }; for (let i = 0; i < N * N; i++) if (covers(o, i)) x.fillRect(X(i) * s, Y(i) * s, s + .5, s + .5); }
  });
  const k = $('key'); k.hidden = !ui.layer; if (ui.layer) k.innerHTML = `${SURVEYS[ui.layer].name}<i style="background:linear-gradient(90deg,${[0, .25, .5, .75, 1].map(v => `rgb(${shade(ui.layer, v).map(Math.round)})`)})"></i><div><span>${ENDS[ui.layer][0]}</span><span>${ENDS[ui.layer][1]}</span></div>`;
}
function toast(n, life = 11000) {
  const d = document.createElement('div'); d.className = `toast ${n.tone}`; d.innerHTML = `<header><h3>${esc(n.title)}</h3><button aria-label="Close">Close</button></header>${n.text ? `<p>${esc(n.text)}</p>` : ''}${n.more?.key ? trouble(n.more) : ''}`;
  d.querySelector('button').onclick = () => d.remove(); $('toasts').prepend(d); while ($('toasts').children.length > (innerWidth < 860 ? 1 : 3)) $('toasts').lastChild.remove();
  const go = () => d.querySelector('details')?.open ? setTimeout(go, 4000) : d.remove(); setTimeout(go, life);
}
function newsNow() { const fresh = g.news.filter(n => n.id > lastNews).reverse(); if (!fresh.length) return; lastNews = Math.max(...fresh.map(n => n.id)); for (const n of fresh) { if (n.tone !== 'rival') toast(n); if (n.more?.ask || n.title.startsWith('You are overdrawn')) run(0); if (n.more?.ask) { choose(n.i); refresh('top'); } } paintMap(); }

// ---- The clock ----
function run(v) { speed = v; refresh(); }
function frame(t) {
  const pn = $('panel'), narrow = innerWidth <= 860; if (view) view.cover(pn.hidden ? narrow ? 0 : -500 : narrow ? 0 : 384, pn.hidden ? 0 : narrow ? pn.offsetHeight : -50);
  requestAnimationFrame(frame); const dt = Math.min(.1, (t - last) / 1000); last = t;
  if (g && speed && !document.hidden && $('menu').hidden) { owed += dt * speed; let n = 0; while (owed >= 1 && n++ < 6) { owed--; G.tick(g); newsNow(); if (!speed || g.over) { owed = 0; break; } } if (n) view.sync(); }
  if (g && t - shown > 250) { shown = t; if ($('menu').hidden) refresh(); }
  view.frame(t);
}
function keepSave() { if (g && $('menu').hidden) try { localStorage.setItem(KEY, G.save(g)); } catch { /* the game still runs without a save */ } }
function begin(game) { g = game; lastNews = g.news[0]?.id || 0; Object.assign(ui, { tool: 'spot', at: null, sel: null, layer: null, from: null, to: null }); ui.plan.k = ui.plan.rig = null; html = ''; view.setGame(g); view.under(ui.under ? 1 : 0); view.sync(); for (const id of ['top', 'tools', 'panel']) $(id).hidden = false; $('menu').hidden = true; document.body.classList.add('play'); speed = 0; refresh('top'); keepSave(); }
function menu() {
  keepSave(); $('menu').hidden = false; document.body.classList.remove('play'); for (const id of ['top', 'tools', 'panel']) $(id).hidden = true; let old = null; try { old = JSON.parse(localStorage.getItem(KEY)); } catch { /* no save */ }
  $('cont').innerHTML = old?.v === 1 && !old.over ? `<button class="main" id="mCont">Continue ${esc(old.name)}, ${big(old.cash)}</button>` : ''; if ($('mCont')) $('mCont').onclick = () => begin(G.load(JSON.stringify(old)));
}
function start(hot) {
  view = createView($('view'), $('labels'), onPick); $('load').hidden = true;
  const cards = (el, set, key, text) => { const draw = () => { $(el).innerHTML = Object.entries(set).map(([k, o]) => `<button type="button" data-v="${k}" ${press(pick[key] === k)}>${o.name}<small>${text(o)}</small></button>`).join(''); }; draw(); $(el).onclick = e => { const b = e.target.closest('button'); if (!b) return; pick[key] = b.dataset.v; draw(); if (key === 'region') backdrop(); }; };
  const backdrop = () => { view.setGame(G.newGame({ seed: 20, region: pick.region })); view.sync(); }; cards('fEra', ERAS, 'era', o => o.text); cards('fReg', REGIONS, 'region', o => o.text);
  $('found').onsubmit = e => { e.preventDefault(); begin(G.newGame({ seed: 1 + Math.floor(Math.random() * 1e6), region: pick.region, era: pick.era, name: $('fName').value.trim() || 'Wildcat Resources' })); };
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset; if (d.do) { DO[d.do](d.v, d); view.sync(); refresh(['scan', 'kind'].includes(d.do) ? 'top' : true); if (['scan', 'kind'].includes(d.do)) $('panel').scrollTop = 0; } else if (d.speed) run(+d.speed); else if (d.tool) { ui.tool = d.tool; refresh('top'); $('panel').scrollTop = 0; } });
  $('body').addEventListener('input', e => { const k = e.target.dataset.set; if (!k) return; if (k === 'side') { ui.plan.side = +e.target.value; $('sideO').textContent = ui.plan.side ? fmt(ui.plan.side) + ' m' : 'no'; } else ui[k] = +e.target.value; }); $('body').addEventListener('change', e => { if (e.target.dataset.set) { held = false; refresh(true); } });
  $('panel').addEventListener('pointerdown', () => held = true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => setTimeout(() => held = false, 60));
  $('under').onclick = () => { ui.under = !ui.under; view.under(ui.under ? 1 : 0); refresh(); }; $('toMenu').onclick = menu; addEventListener('resize', () => { html = ''; if ($('menu').hidden) refresh(true); });
  addEventListener('keydown', e => { if (e.target.matches('input') || $('menu').hidden === false) return; if (e.code === 'Space') { e.preventDefault(); run(speed ? 0 : 1); } });
  setInterval(keepSave, 8000); addEventListener('pagehide', keepSave); globalThis.claude?.hot?.snapshot?.(() => g && $('menu').hidden ? { save: G.save(g) } : {});
  if (hot?.save) try { begin(G.load(hot.save)); } catch { backdrop(); menu(); } else { backdrop(); menu(); }
  requestAnimationFrame(frame); globalThis.wildcat = { get g() { return g; }, ui, view, G, refresh, run, choose };
}
let createView;
try { ({ createView } = await import('./view3d.js')); const hot = globalThis.claude?.hot; hot?.ready ? hot.ready(start) : start(hot?.data ?? {}); } catch (e) { $('load').hidden = false; $('load').textContent = `The 3D view could not start: ${e.message}`; console.error(e); }
