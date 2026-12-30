// Land auctions: the coming sale, the live bidding, and asking for a block. See panels/index.js.
import { AUCTION, REGIONS, RIVALS, LAYERS } from '../data.js';
import { blockName, blockOf } from '../geology.js';
import { prospect } from '../survey.js';
import * as A from '../auctions.js';
import { tale, verdictOf, beenAt } from '../opening.js';
import { nameOf, centre, spots, START } from '../rivals.js';
import { credit, cost } from '../money.js';
import { borrow } from '../game.js';
import { esc, big, pct, press, dl, day } from '../kit.js';

const dayOff = (g, d) => { const n = d - g.day; return n <= 0 ? 'now' : n === 1 ? 'in 1 day' : `in ${n} days`; };
// The best odds your own scans give anywhere in a block.
export const bestIn = (g, b) => { let top = null; for (const i of spots(b).filter((_, k) => k % 3 === 0)) for (const o of prospect(g, i)) if (!o.tight && (!top || o.chance > top.chance)) top = o; return top; };
const heard = (g, b) => { const t = g.tips?.find(t => blockOf(t.i) === b); if (!t) return ''; const by = beenAt(g, t); return `Rumour ${t.n}: ${tale(t)} ${verdictOf(g, t)} ${by.length ? `${by.map(o => nameOf(g, o.who)).join(' and ')} looked here.` : 'No rival has looked here.'} `; };
const about = (g, l) => { const o = bestIn(g, l.b), sea = g.world.height[centre(l.b)] < 0; return `${esc(heard(g, l.b))}${REGIONS[A.regionOf(g, l.b)].name}${sea ? ', at sea' : ''}. ${l.wells ? `Comes with ${l.wells} working ${l.wells === 1 ? 'well' : 'wells'}. ` : ''}${o.by ? `Your scans give it ${pct(o.chance)} at best, in the ${LAYERS[o.k].name}.` : 'You have not scanned it.'}`; };
const who = (g, w) => w === 1 ? 'You' : esc(nameOf(g, w));
const list = (g, lots) => `<ul class="news">${lots.map(l => `<li><b>${blockName(l.b)}, from ${big(l.floor)}</b><span>${about(g, l)}</span></li>`).join('')}</ul>`;
function result(g, l) { return l.who === 1 ? `<p class="ok">You won ${blockName(l.b)} for ${big(l.price)}.</p>` : l.who ? `<p class="note">${blockName(l.b)} went to ${who(g, l.who)} for ${big(l.price)}.</p>` : `<p class="note">Nobody bid for ${blockName(l.b)}. You can lease it at the normal price until the next auction is announced.</p>`; }

function live(g) {
  const a = g.auction, l = A.lot(g), top = `<p class="note">Block ${a.at + 1} of ${a.lots.length}. You have ${big(g.cash)}.</p>`;
  if (l.done) return `<h2>${blockName(l.b)} is sold</h2>${top}${result(g, l)}<div class="row"><button class="main" data-do="aucNext">${a.at + 1 < a.lots.length ? `Go on to ${blockName(a.lots[a.at + 1].b)}` : 'See how it went'}</button></div>`;
  const n = A.nextBid(l), jump = Math.round(n * 1.5 / 1e3) * 1e3 || Math.round(n * 1.5), rivals = g.firms.filter(f => f.state === 'up' && (l.lim[f.who] || l.out[f.who]));
  return `<h2>Block ${blockName(l.b)}</h2>${top}<p>${about(g, l)}</p>
  <dl><dt>${l.leader ? `${who(g, l.leader)} ${l.leader === 1 ? 'lead' : 'leads'} with` : 'Opening price'}</dt><dd class="bignum">${big(l.price)}</dd></dl>
  ${rivals.length ? `<h3>Who wants it</h3><ul class="bids">${rivals.map(f => `<li><i style="background:${RIVALS[f.who - 2].colour}"></i><span>${who(g, f.who)}</span><b>${l.out[f.who] ? `Out at ${big(l.out[f.who])}` : l.leader === f.who ? 'Leading' : 'Still in'}</b></li>`).join('')}</ul>` : '<p class="note">No other company has asked for this block.</p>'}
  <div class="row">${n > g.cash && n - g.cash < credit(g) ? `<button class="main" data-do="aucLoan" data-v="${n}">Borrow ${big(n - g.cash)} and bid ${big(n)}</button>` : `<button class="main" data-do="aucBid" data-v="${n}" ${n > g.cash ? 'disabled' : ''}>Bid ${big(n)}</button>`}<button data-do="aucBid" data-v="${jump}" ${jump > g.cash ? 'disabled' : ''}>Jump to ${big(jump)}</button><button data-do="aucDrop">${l.log.some(o => o[0] === 1) ? 'Drop out' : 'Leave this block'}</button></div>
  ${n > g.cash ? `<p class="warn">You have ${big(g.cash)}, and the next bid is ${big(n)}.${n - g.cash < credit(g) ? ' The bank will lend you the rest.' : ' The bank will not lend that much, so this one is out of reach.'}</p>` : '<p class="note" style="margin-top:8px">A company that keeps going thinks there is something here, but it can be wrong. A big jump can scare off nervous bidders.</p>'}${n <= g.cash && g.cash - n < cost(g, 1.9e6) ? `<p class="warn">Careful. A hole and its kit cost about ${big(cost(g, 1.9e6))}, and this bid would leave you ${big(g.cash - n)}.</p>` : ''}
  <div class="row"><button data-do="aucSkip">Leave the auction</button></div>`;
}
export default {
  tab: 'Land sales',
  html(g) {
    const a = g.auction, lots = a.lots;
    return `<h2>Land sales</h2><p class="note">Land that touches a proven find is sold by auction. Other land can be leased at once from its own page.</p>
    ${lots ? `<h3>Next auction, ${dayOff(g, a.opens)}</h3><p class="note">${day(g, a.opens)}. The clock stops when it opens. Scan these blocks first if you want to know what they are worth.</p><ul class="news">${lots.map(l => `<li><b>${blockName(l.b)}, from ${big(l.floor)}</b><span>${about(g, l)}</span><br><button class="link tall" data-do="goto" data-v="${centre(l.b)}">Show me</button></li>`).join('')}</ul>` : `<h3>No auction announced</h3><p class="note">${g.day < START ? 'The first big one comes after about half a year.' : 'There is one every few months.'} You hear about each one ${AUCTION.notice} days before it opens.</p>`}
    ${a.asked.length ? `<p class="note">You have asked for ${a.asked.map(blockName).join(', ')} to be in the next one.</p>` : ''}
    <h3>When an auction opens</h3><div class="choice"><button data-do="aucMute" data-v="" ${press(!a.mute)}>Stop and ask me</button><button data-do="aucMute" data-v="1" ${press(a.mute)}>Go on without me</button></div>
    ${a.last ? `<h3>Last auction, ${day(g, a.last.day)}</h3><ul class="news">${a.last.lots.map(l => `<li><b>${blockName(l.b)}</b><span>${l.who ? `${who(g, l.who)}, ${big(l.price)}` : 'No bids'}. ${l.came ? `${l.came} ${l.came === 1 ? 'rival' : 'rivals'} wanted it.` : 'No rival wanted it.'}</span></li>`).join('')}</ul>` : ''}`;
  },
  dialog(g) {
    const a = g.auction; if (!a?.phase || g.over) return null;
    if (a.phase === 'list') return `<h2>The land auction is open</h2><p class="note">${a.lots.length} ${a.lots.length === 1 ? 'block is' : 'blocks are'} for sale, one after the other. You have ${big(g.cash)}.</p>${list(g, a.lots)}<div class="row"><button class="main" data-do="aucJoin">Take part</button><button data-do="aucSkip">Skip this auction</button></div>`;
    if (a.phase === 'lot') return live(g);
    const won = a.lots.filter(l => l.who === 1); return `<h2>The auction is over</h2><p class="note">${won.length ? `You won ${won.map(l => blockName(l.b)).join(', ')} for ${big(won.reduce((s, l) => s + l.price, 0))}.` : 'You won nothing this time.'}</p>${dl(a.lots.map(l => [`${blockName(l.b)}: ${l.who ? who(g, l.who) : 'no bids'}`, l.who ? big(l.price) : '']))}<div class="row"><button class="main" data-do="aucClose">Back to work</button></div>`;
  },
  spot(g, i) {
    const b = blockOf(i); if (g.owner[b]) return ''; if (A.inSale(g, b)) return `<p class="note" style="margin-top:12px">Up for auction ${dayOff(g, g.auction.opens)}.</p>`;
    if (!A.whyNotLease(g, b)) return ''; const asked = g.auction.asked.includes(b);
    return `<h3>Auction only</h3><p class="note">This block touches a proven find, so it cannot be leased at once.${asked ? ' You have asked for it to be in the next auction.' : ''}</p>${asked ? '' : `<div class="row"><button data-do="aucAsk" data-v="${b}">Ask for it in the next auction</button></div>`}`;
  },
  DO: { aucJoin: A.join, aucSkip: A.skip, aucDrop: A.drop, aucNext: A.next, aucClose: A.close, aucBid: (g, v) => A.bid(g, +v), aucLoan(g, v) { const need = Math.max(0, +v - g.cash); return borrow(g, need) || A.bid(g, +v); }, aucAsk: (g, v) => A.ask(g, +v), aucMute(g, v) { g.auction.mute = !!v; return null; } },
};
