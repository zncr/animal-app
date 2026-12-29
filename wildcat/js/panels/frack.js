// The frack planner and its results on a well, and the water pages on disposal wells and separators.
import { FRACK, PRESETS, COMPLETE, WASTE, BUILDINGS, CART, LAYERS } from '../data.js';
import { faultAt } from '../geology.js';
import { knowsFault } from '../survey.js';
import { know, forecast, preset, testRock, testCost, complete, lessons, rockWord, maxStages, pressRange, plain } from '../drill.js';
import { record, setMax, buyPond, pondCost, keepWater, banned } from '../waste.js';
import { cost, can } from '../money.js';
import { big, dl, esc, fmt, press } from '../kit.js';

const words = K => { const a = rockWord(K.brittle.lo), b = rockWord(K.brittle.hi); return a === b ? a : a === 'Soft' && b === 'Brittle' ? 'Could be soft or brittle' : `${a} to ${b.toLowerCase()}`; }, chance = p => p < .04 ? 'Very low' : p < .15 ? 'Low' : p < .35 ? 'Some' : 'High';
const away = d => d < 200 ? 'right beside it' : `about ${fmt(Math.round(d / 100) * 100)} m away`, round = v => v >= 100 ? Math.round(v / 10) * 10 : Math.round(v);
let kept = {}, open = null;   // the last forecast, since the page is redrawn four times a second; and the game and well on show
const see = (g, w) => { const p = w.plan, key = [g.seed, w.id, g.day, Math.round(g.cash), JSON.stringify(p), w.tested?.length, w.comp?.day].join(); if (kept.key !== key || kept.g !== g) kept = { g, key, f: forecast(g, w, p.k, p) }; return kept.f; };

function outlook(g, w) {
  const f = see(g, w), K = f.know, R = f.risk, unit = f.unit === 'gas' ? 'mcf' : 'bbl', price = g.price[f.unit], now = plain(g, w, w.plan.k), used = Math.min(f.water, g.waste?.stock || 0);
  const tips = [[R.low, 'The pressure may be too low to crack every stage. Raise it, or test the rock to know what it takes.'], [R.out, 'The pressure may be high enough to push cracks out of the layer and let salty water in. Lower it, or test the rock.'], [R.close, 'There may be too little sand to hold the cracks open, so output would fall faster. Add sand.'], [R.block, 'That much sand in so little water may jam. Use less sand or more water.']].filter(t => t[0] >= .12).sort((a, b) => b[0] - a[0]);
  return `<h3>What to expect</h3>${dl([['First weeks', `${fmt(round(f.lo))} to ${fmt(round(f.hi))} ${unit} a day`], now > 1 && [w.comp ? 'It gives now' : 'Without a frack', `about ${fmt(round(now))} ${unit} a day`], ['First year sells for', `${big(f.yearLo * price)} to ${big(f.yearHi * price)}`], ['Water needed', `${fmt(f.water)} bbl`], used > 0 && ['From your pond', `${fmt(used)} bbl`], ['Water that comes back', `${fmt(f.back)} bbl`], ['Cost of the job', big(f.cost)]])}
  <h3>What could go wrong</h3>${dl([['Rock does not crack', chance(R.low)], ['Cracks run too far', chance(R.out)], ['Cracks close again', chance(R.close)], ['Sand jams', chance(R.block)]])}${tips.length ? `<p class="${tips[0][0] >= .35 ? 'warn' : 'note'}" style="margin-top:8px">${tips[0][1]}</p>` : ''}
  ${f.hit.length ? `<p class="warn">The cracks are likely to reach ${esc(f.hit.join(' and '))}. Use less water, or accept the damage.</p>` : ''}${f.near >= .5 ? `<p class="warn">About ${Math.round(f.near)} of the stages would open into a fault. They would give little, and could set off a tremor.</p>` : ''}${K.fault == null ? '<p class="note">Nobody has mapped faults here. If one is close it could swallow the water and slip. A seismic scan would show it.</p>' : ''}
  <p class="note">Carting away the water that comes back would cost about ${big(cost(g, f.back * CART))}. A disposal well fed from the separator is cheaper.</p>`;
}
function planner(g, w) {
  open = { g, w }; const p = w.plan, k = p.k, K = know(g, w, k), f = see(g, w), tight = w.found.find(o => o.k === k).fluid === 'tight', most = maxStages(w, k), [lo, hi, st] = pressRange(K.deep), no = banned(g, w.i);
  const same = key => { const q = preset(g, w, k, key); return ['stages', 'water', 'sand', 'press'].every(j => q[j] === p[j]); }, slide = (key, name, a, b, s, say) => `<label for="fr_${key}" style="margin:12px 0 0">${name}: <output id="fr_${key}O">${say}</output></label><input type="range" id="fr_${key}" data-change="frSet" data-k="${key}" data-w="${w.id}" min="${a}" max="${b}" step="${s}" value="${p[key]}">`;
  return `<h3 id="frack" style="scroll-margin-top:60px">Plan a frack in the ${LAYERS[k].name}</h3>${no ? `<p class="warn">The regulator allows no fracking here for another ${no.until - g.day} days.</p>` : ''}<p class="note">Choose a plan and press the red button, or move the sliders to make your own.</p>
  <div class="cards">${Object.entries(PRESETS).map(([key, P]) => `<button data-do="frPreset" data-w="${w.id}" data-v="${key}" ${press(same(key))}><span>${P.name}</span><span>${big(forecastCost(g, w, k, key))}</span><small>${P.text}</small></button>`).join('')}</div>
  <h3>What you know of the rock</h3>${dl([['Cracks at', `${K.crack.lo} to ${K.crack.hi} bar`], ['Kind of rock', words(K)], tight && ['Oil in it', ['Poor', 'Fair', 'Good', 'Rich'][Math.min(3, g.world.sweet[w.i] * 4 | 0)]], ['Nearest fault', K.fault == null ? 'Not mapped' : K.fault > 1500 ? 'Far away' : away(K.fault)]])}<p class="note">Judged from ${K.by}. Brittle rock shatters into many cracks and rewards more water. Soft rock closes round the sand, so it needs more sand.</p>
  ${K.tested ? '' : `<div class="row"><button data-do="frTest" data-w="${w.id}">Test the rock first, ${big(testCost(g, w))}</button></div><p class="note">Pumps in a little water to see when the rock gives way. The ranges above become much narrower.</p>`}
  <h3>Your plan</h3>${most > 1 ? slide('stages', 'Stages', 1, most, 1, p.stages) : ''}${slide('water', 'Water for each stage', ...FRACK.water, fmt(p.water) + ' bbl')}${slide('sand', 'Sand for each stage', ...FRACK.sand, fmt(p.sand) + ' t')}${slide('press', 'Pumping pressure', lo, hi, st, p.press + ' bar')}
  ${K.fault != null && K.fault < 1200 ? `<div class="choice"><button data-do="frSkip" data-w="${w.id}" ${press(p.skip)}>${p.skip ? `Leaving out stages near the fault: ${f.n} of ${p.stages} used` : 'Leave out stages near the fault'}</button></div>` : ''}
  <div id="frOut">${outlook(g, w)}</div><div class="row"><button class="main" data-do="frGo" data-w="${w.id}" ${no ? 'disabled' : ''}>Frack it for <span id="frCost">${big(f.cost)}</span></button><button data-do="frShut" data-w="${w.id}">Not now</button></div>
  <details><summary>How fracking works</summary><p>${COMPLETE.frac.how} The well is cracked one short length at a time, and each length is a stage. Pump about a tenth harder than the rock can bear: less, and it stays shut; much more, and the cracks grow up and down out of the layer.</p></details>`;
}
const forecastCost = (g, w, k, key) => { const id = [w.id, k, key, g.day, w.tested?.length, Math.round(g.cash)].join(); if (costs.g !== g || costs.day !== g.day) costs = { g, day: g.day }; return costs[id] ??= forecast(g, w, k, preset(g, w, k, key)).cost; };
let costs = {};
const result = (g, w) => { const J = w.comp.job, u = w.comp.fluid === 'gas' ? 'mcf' : 'bbl'; return `<h3 id="frack" style="scroll-margin-top:60px">How the frack went</h3>${lessons(J).map(o => `<p class="${o.tone}" style="margin-top:6px">${esc(o.text)}</p>`).join('')}${dl([['Stages that opened', `${J.open} of ${J.n}`], ['Expected', `${fmt(round(J.lo))} to ${fmt(round(J.hi))} ${u} a day`], ['It started at', `${fmt(round(J.got))} ${u} a day`], ['The rock cracked at', `${J.crack} bar`], ['Kind of rock', rockWord(J.brittle)], ['You pumped at', `${J.press} bar`], ['Water and sand a stage', `${fmt(J.water)} bbl, ${J.sand} t`], ['It cost', big(J.bill)]])}`; };

// Fluid water and the ground
const pond = g => { const W = g.waste; return !W ? '' : `<h3>Use the water again</h3>${W.pond ? `${dl([['In your pond', `${fmt(W.stock)} of ${fmt(WASTE.hold)} bbl`]])}<div class="choice"><button data-do="wKeep" data-v="1" ${press(W.keep)}>Keep water</button><button data-do="wKeep" data-v="" ${press(!W.keep)}>Do not</button></div><p class="note" style="margin-top:8px">Cleaning costs ${big(cost(g, WASTE.clean))} a barrel. The next frack uses this water first, and less goes underground.</p>` : `<p class="note">Clean the salty water and keep it in a pond for your next frack. It saves buying fresh water, and less goes underground.</p><div class="row"><button data-do="wPond">Dig a pond, ${big(pondCost(g))}</button></div>`}`; };
const find = (g, d) => g.wells.find(w => w.id === +d.w), show = () => { if (globalThis.document) setTimeout(() => document.getElementById('frack')?.scrollIntoView({ block: 'start' }), 30); };
export default {
  well(g, w) {
    if (w.owner !== 1) return ''; if (w.plan) return planner(g, w); if (w.state !== 'flowing') return ''; const again = w.comp.fluid !== 'brine' && can(g, 'frac', COMPLETE.frac);
    return (w.comp.job ? result(g, w) : '') + (again ? `<div class="row"><button data-do="frPlan" data-w="${w.id}" data-v="${w.comp.k}">${w.comp.how === 'frac' ? 'Plan another frack' : 'Plan a frack'}</button></div>${w.comp.how === 'frac' ? '<p class="note">A second frack mostly reaches rock that the first one missed. After a job that went well there is less left to gain.</p>' : ''}` : '');
  },
  node(g, n) {
    if (n.key === 'sep') return g.flow?.nodes['n' + n.id]?.carted > 50 && can(g, 'frac', COMPLETE.frac) ? pond(g) : ''; if (n.key !== 'inject' || !g.waste) return '';
    const a = record(g, n.id), cap = BUILDINGS.inject.cap, d = knowsFault(g, n.i) ? faultAt(g.world, n.i) : null, p = a.p, felt = g.shakes.filter(s => s.i === n.i), held = a.until > g.day && a.limit != null;
    return `<h3>Pressure underground</h3>${dl([['Pressure', p < 60 ? 'Normal' : p < 160 ? 'Raised' : p < 400 ? 'High' : 'Very high'], ['Taken today', `${fmt(a.put)} bbl`], ['Nearest fault', d == null ? 'Not mapped' : d > 2500 ? 'Far away' : away(d)], ['Tremors, last four months', felt.length ? `${felt.length}, largest ${Math.max(...felt.map(s => s.size)).toFixed(1)}` : 'None']])}
    ${held ? `<p class="warn">${a.limit ? `The regulator limits this well to ${fmt(a.limit)} bbl a day` : 'The regulator has shut this well'} for another ${a.until - g.day} days.</p>` : ''}<p class="note">${felt.length ? 'The ground is slipping. Send less down here, or put another disposal well at least 3 km away to share the load.' : d != null && d < 1500 ? 'A fault is close. A lot of water here is likely to make it slip.' : 'The more water goes down, the more the pressure builds. It takes about four months to fade.'}</p>
    <label for="wMax" style="margin:12px 0 0">Most it may take: <output id="wMaxO">${a.max == null ? 'no limit' : fmt(a.max) + ' bbl a day'}</output></label><input type="range" id="wMax" data-change="wMax" data-n="${n.id}" min="0" max="${cap}" step="500" value="${a.max ?? cap}"><p class="note">Anything over goes by truck to your other disposal wells for ${big(cost(g, WASTE.haul))} a barrel, or is carted away for ${big(cost(g, CART))}.</p>${pond(g)}`;
  },
  spot(g, i) { const d = g.owner && knowsFault(g, i) ? faultAt(g.world, i) : 1e9; return d < 1200 ? `<p class="note" style="margin-top:10px">A fault runs ${away(d)}. Water pumped in near it, by a frack or a disposal well, can make it slip.</p>` : ''; },
  DO: {
    frPlan(g, v, d) { const w = find(g, d); w.plan = preset(g, w, +v); show(); }, frShut(g, v, d) { delete find(g, d).plan; },
    frPreset(g, v, d) { const w = find(g, d); w.plan = preset(g, w, w.plan.k, v); }, frSet(g, v, d) { const w = find(g, d); if (w?.plan) w.plan[d.k] = +v; },
    frSkip(g, v, d) { const w = find(g, d); w.plan.skip = !w.plan.skip; },
    // After a test the balanced plan is set again, because it is worked out from what is now known.
    frTest(g, v, d) { const w = find(g, d), no = testRock(g, w, w.plan.k); if (no) return no; w.plan = { ...w.plan, press: preset(g, w, w.plan.k).press, sand: Math.max(FRACK.sand[0], Math.round(preset(g, w, w.plan.k).sand * w.plan.water / preset(g, w, w.plan.k).water / 10) * 10) }; },
    frGo(g, v, d) { const w = find(g, d), no = complete(g, w, w.plan.k, 'frac', w.plan); if (no) return no; show(); },
    wMax: (g, v, d) => setMax(g, +d.n, +v), wPond: g => buyPond(g), wKeep: (g, v) => keepWater(g, !!v),
  },
};
// The page only acts on a slider when it is let go. This keeps the numbers moving while it is dragged.
globalThis.document?.addEventListener('input', e => {
  const t = e.target, d = t.dataset, out = document.getElementById(t.id + 'O'); if (d.change === 'wMax') out.textContent = +t.value >= +t.max ? 'no limit' : fmt(+t.value) + ' bbl a day';
  if (d.change !== 'frSet' || !open?.w.plan || open.w.id !== +d.w) return;
  open.w.plan[d.k] = +t.value; out.textContent = d.k === 'stages' ? t.value : `${fmt(+t.value)} ${{ water: 'bbl', sand: 't', press: 'bar' }[d.k]}`;
  document.getElementById('frOut').innerHTML = outlook(open.g, open.w); document.getElementById('frCost').textContent = big(see(open.g, open.w).cost);
});
