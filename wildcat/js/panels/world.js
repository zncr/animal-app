// The World page: a small map, what each country pays, ships at sea, and the giants.
import { esc, big, pct, press, dl, fmt } from '../kit.js';
import { GOODS } from '../data.js';
import { COUNTRIES, HOME, PASSES, SHIPS, CARGO, ports, stock, trip, send, order, cancel, befriend, favourCost, league, place, PACES, KNOT } from '../seas.js';

const me = { to: 'vesland', ship: 'coaster', good: 'oil', pace: 'normal' };
// Rough coasts drawn by hand: [colour group, path].
const LAND = ['M14 40Q30 22 60 30Q84 34 78 56Q84 74 70 92Q52 104 40 88Q18 78 14 40Z', 'M112 52Q130 30 168 26Q204 18 256 22Q286 24 284 46Q268 56 246 54Q230 66 206 60Q178 66 156 58Q134 78 116 70Z', 'M190 78Q206 70 226 78Q230 96 212 102Q194 98 190 78Z', 'M244 64Q270 56 286 68Q290 88 270 94Q250 90 244 64Z', 'M84 108Q104 98 122 112Q128 134 108 146Q88 140 84 108Z', 'M292 82Q300 78 304 88Q300 96 294 92ZM302 98Q310 94 312 104Q306 110 302 98Z'];
const line = c => { const sag = c.via.includes('canal') ? 128 : c.via.length ? 8 : (HOME.y + c.y) / 2 + 12; return [HOME.x + 14, HOME.y + 6, (HOME.x + c.x) / 2, sag, c.x, c.y]; };
const point = ([a, b, c, d, e, f], t) => [(1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * e, (1 - t) ** 2 * b + 2 * t * (1 - t) * d + t * t * f];
function map(g) {
  const S = g.seas; return `<svg class="globe" viewBox="0 0 330 156" role="img" aria-label="World map with your shipping routes"><rect width="330" height="156" rx="5" fill="var(--flow)" opacity=".22"/>${LAND.map(d => `<path d="${d}" fill="var(--earth)"/>`).join('')}
  ${(([a, b, c, d, e, f]) => `<path d="M${a} ${b}Q${c} ${d} ${e} ${f}" fill="none" stroke="var(--red)" stroke-width="1.6" stroke-dasharray="4 3"/>`)(line(COUNTRIES[me.to]))}
  ${[...(S.back || []), ...S.ships].map(v => { const [x, y] = point(line(COUNTRIES[v.to]), place(g, v).f); return `<path opacity="${v.home ? .4 : 1}" d="M${x - 5} ${y}h10l-2 4h-6zM${x - 1} ${y - 4}h3v4h-3z" fill="var(--ink)"/>`; }).join('')}
  <circle cx="${HOME.x}" cy="${HOME.y}" r="5" fill="var(--ink)"/>${Object.entries(COUNTRIES).map(([k, c]) => `<g data-do="landPick" data-v="${k}"><circle cx="${c.x}" cy="${c.y}" r="15" fill="transparent"/><circle cx="${c.x}" cy="${c.y}" r="${k === me.to ? 6 : 4.5}" fill="${S.land[k].ban > g.day ? 'var(--mute)' : S.land[k].war > g.day ? 'var(--red)' : 'var(--panel)'}" stroke="var(--ink)" stroke-width="${k === me.to ? 2.5 : 1.5}"/></g>`).join('')}</svg>`;
}
const mood = v => v > 75 ? 'Friendly' : v > 50 ? 'Fair' : v > 30 ? 'Cool' : 'Hostile';
export default {
  tab: 'World',
  html(g) {
    const S = g.seas; if (!S) return ''; const c = COUNTRIES[me.to], s = S.land[me.to], have = ports(g).length, goods = CARGO, held = stock(g, me.good), hold = SHIPS[me.ship].hold, q = Math.min(hold, held || hold), t = trip(g, me.to, me.ship, me.good, q, me.pace), L = league(g), top = L[0].size;
    return `<h2>World trade</h2>${map(g)}<div class="choice">${Object.entries(COUNTRIES).map(([k, o]) => `<button data-do="landPick" data-v="${k}" ${press(k === me.to)}>${o.name}</button>`).join('')}</div>
    <h3>${c.name}</h3><p class="note">${c.text}</p>${s.ban > g.day ? '<p class="warn">Trade is banned for now.</p>' : ''}${s.war > g.day ? '<p class="warn">At war. Ships may be lost.</p>' : ''}${s.fight > g.day ? '<p class="warn">A giant is holding prices down here.</p>' : ''}
    ${dl([['Relations', mood(s.like)], ['Import duty', pct(s.duty)], ['Distance', `${fmt(t.km)} km, ${t.days} days`], c.via.length && ['Goes through', c.via.map(v => PASSES[v].name.replace('the ', '') + (S.shut[v] > g.day ? ' (closed)' : '')).join(', ')], s.part > .01 && ['Your share of open trade', pct(s.part)]])}
    <div class="row"><button data-do="landTalk">Trade talks, ${big(favourCost(g))}</button></div><p class="note">Better relations and lower duty.</p>
    <h3>Send a ship</h3>${have ? '' : '<p class="warn">You need an export port. Build one on the coast.</p>'}<div class="choice">${goods.map(k => `<button data-do="cargo" data-v="${k}" ${press(k === me.good)}>${GOODS[k].name}</button>`).join('')}</div>
    <div class="cards">${Object.entries(SHIPS).map(([k, o]) => `<button data-do="shipPick" data-v="${k}" ${g.year < o.from ? 'disabled' : press(k === me.ship)}><span>${o.name}</span><span>${g.year < o.from ? o.from : fmt(o.hold) + ' bbl'}</span><small>${o.crew}</small></button>`).join('')}</div>
    <h3>Speed</h3><div class="choice">${Object.entries(PACES).map(([k, o]) => `<button data-do="shipPace" data-v="${k}" ${press(k === me.pace)}>${o.name}, ${(t.kn / PACES[me.pace].by * o.by).toFixed(0)} knots</button>`).join('')}</div>
    ${dl([['Waiting in port', fmt(held) + ' bbl'], ['Price at home', big(g.price[me.good]) + ' a bbl'], [`Price in ${c.name}`, big(t.each) + ' a bbl'], ['Hire and crew', big(t.rent)], ['Fuel', big(t.fuel)], t.fees > 0 && ['Canal fees', big(t.fees)], S.safe && ['Insurance', big(t.cover)], [t.gain >= 0 ? 'Better than home by' : 'Worse than home by', big(Math.abs(t.gain)) + ' a bbl']], 'sum')}
    <details><summary>The sums for this voyage</summary>${dl([['Loading', `${(t.port * 24).toFixed(0)} hours`], ['Distance in a day', `${fmt(t.kn * KNOT)} km`], ['At sea', `${t.sail.toFixed(1)} days`], ['Pumping ashore', `${(t.port * 24).toFixed(0)} hours`], ['Fuel burned a day', `${fmt(t.burn)} tonnes`], ['Fuel, there and back', `${fmt(t.tonnes)} tonnes`]])}<p>The power to push a ship grows with the cube of its speed, so 15% faster burns about half as much again each day. Slow saves fuel but you pay the crew and hire for longer. Rough seas can add days. The ship sails home empty, and you pay for that too.</p></details>
    <div class="choice" style="margin-top:12px"><button data-do="insure" data-v="1" ${press(S.safe)}>Insured</button><button data-do="insure" data-v="" ${press(!S.safe)}>Not insured</button></div>
    <div class="row"><button class="main" data-do="sail" ${have ? '' : 'disabled'}>Send ${fmt(q)} barrels</button><button data-do="standing" ${have ? '' : 'disabled'}>Send one whenever full</button></div>
    ${S.orders.length ? `<h3>Standing orders</h3>${S.orders.map(o => `<div class="row"><button data-do="stopOrder" data-v="${o.id}">Stop: ${GOODS[o.good].name} to ${COUNTRIES[o.to].name}</button></div>`).join('')}` : ''}
    ${S.ships.length || S.back?.length ? `<h3>Your ships</h3>${[...S.ships, ...(S.back || [])].map(v => { const p = place(g, v); return `<div class="sail"><b>${SHIPS[v.ship].name}</b><span>${p.days} ${p.days === 1 ? 'day' : 'days'} left</span><i><u style="${v.home ? `margin-left:${pct(p.f)};width:${pct(1 - p.f)}` : `width:${pct(p.f)}`}"></u></i><small>${v.home ? `${p.text} from ${COUNTRIES[v.to].name}` : `${p.text}${p.at === 'sea' && v.km ? `, ${fmt(p.km)} of ${fmt(v.km)} km` : ''}. ${GOODS[v.good].name} to ${COUNTRIES[v.to].name}, ${fmt(v.q)} bbl${v.late ? `. ${v.late} ${v.late === 1 ? 'day' : 'days'} late from rough seas` : ''}`}</small></div>`; }).join('')}` : ''}${S.log.length ? `<h3>Landed</h3>${dl(S.log.slice(0, 6).map(v => [`${GOODS[v.good].name} in ${COUNTRIES[v.to].name}`, big(v.sum)]))}` : ''}
    <h3>The world's oil companies</h3><p class="note">Barrels a day. They sell in every country, and fight anyone who takes too much of a market.</p><div class="odds">${L.map(o => `<div class="firm"><b>${esc(o.name)}</b><span>${o.size >= 1 ? fmt(o.size * 1000) : fmt(o.size * 1000)}</span><i><b style="width:${Math.max(.4, o.size / top * 100)}%"></b></i><small>${o.text || 'You'}</small></div>`).join('')}</div>`;
  },
  DO: {
    landPick(g, v) { me.to = v; }, cargo(g, v) { me.good = v; }, shipPick(g, v) { me.ship = v; }, shipPace(g, v) { me.pace = v; }, insure(g, v) { g.seas.safe = !!v; }, landTalk: g => befriend(g, me.to),
    sail: g => send(g, me.to, me.ship, me.good, Infinity, me.pace), standing: g => order(g, me.to, me.ship, me.good, me.pace), stopOrder: (g, v) => cancel(g, +v),
  },
  node(g, n) { return n.key === 'port' ? `<h3>Waiting to be shipped</h3>${dl(CARGO.map(k => [GOODS[k].name, fmt(n.store?.[k] || 0) + ' bbl']))}<p class="note">Send ships from the World page in Company.</p>` : ''; },
};
