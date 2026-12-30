// Ways to pay for something big besides your own cash: a bank loan on the building itself, a partner who goes halves,
// or investors who pay most of it and take most of the profit until they have had their money back and more.
// node.loan = { left, month, rate, missed, next }   node.mate = { kind: 'half' | 'fund', who, part, put, got, avg, goal, since }
import { BUILDINGS, UNITS, REFINE, ORES, RIVALS, UPKEEP } from './data.js';
import { cost, pay, earn, tell, lv } from './money.js';
import { PRODUCTS, runOf, unitCost } from './refine.js';
import { offer } from './trade.js';
import { terms } from './people.js';
import { hash } from './rng.js';
import { big } from './kit.js';

export const BACK = { from: 2e6, loan: .65, rate: .09, years: 5, half: .5, fund: .8, cut: .6, goal: 1.6, toll: .15, patience: 1100, sulk: 1500, most: 2 };
const SHARED = ['refine', 'port', 'helium', 'lith', 'geo', 'mine', 'wind', 'seawind', 'solar', 'ccs'];   // things whose own profit can be counted
export const isBig = key => (BUILDINGS[key] || UNITS[key]).cost >= BACK.from;
export const owed = g => g.nodes.reduce((a, n) => a + (n.loan?.left || 0), 0);
const yearly = g => g.earned.reduce((a, b) => a + b, 0) * 365 / Math.max(90, g.earned.length);
// What the bank would still lend against buildings. Each one stands behind its own loan, so this is on top of ordinary borrowing.
export const room = g => Math.max(0, (cost(g, 5e6) + yearly(g) * 1.5) * terms(g).loan - owed(g));
export const monthly = (sum, rate = BACK.rate, n = BACK.years * 12) => sum * (rate / 12) / (1 - Math.pow(1 + rate / 12, -n));
// Who would go halves: a rival with the cash to spare. The same one answers for two months.
function friend(g, sum) { const up = RIVALS.map((_, k) => k + 2).filter(k => g.firms?.[k - 2]?.state === 'up' && g.firms[k - 2].cash > sum * 1.3); return up[Math.floor(hash(g.seed, Math.floor(g.day / 60), 77) * up.length)] || null; }
const known = g => g.brought > .3e6 * lv(g) || g.earned.reduce((a, b) => a + b, 0) > .1e6 * lv(g);

// Every way to pay c for one thing. no: why it cannot be had now. you: what leaves your own pocket.
export function ways(g, key, c) {
  const out = [{ id: 'own', name: 'Pay it all', you: c, them: 0 }]; if (!isBig(key)) return out;
  const loan = c * BACK.loan; out.push({ id: 'loan', name: 'Bank loan', you: c - loan, them: loan, month: monthly(loan), no: room(g) < loan ? `The bank would lend only ${big(room(g))} for this now. It lends more as you earn more` : null });
  if (SHARED.includes(key)) {
    const who = friend(g, c * BACK.half), open = g.nodes.filter(n => n.mate?.kind === 'fund').length;
    out.push({ id: 'half', name: 'Go 50/50', you: c * (1 - BACK.half), them: c * BACK.half, who, no: who ? null : 'No other company has the money to spare. Ask again in a month or two' });
    out.push({ id: 'fund', name: 'Investors', you: c * (1 - BACK.fund), them: c * BACK.fund, goal: c * BACK.fund * BACK.goal, no: g.cross > g.day ? 'The last investors lost money with you. Nobody will put money in for now' : !known(g) ? 'Investors want to see you sell some oil first' : open >= BACK.most ? 'You already have two projects paid for by investors' : null });
  }
  return out;
}
// Takes the money. Hands back what to write on the building, or a sentence saying why not.
export function raise(g, key, c, way = 'own') {
  const w = ways(g, key, c).find(o => o.id === way); if (!w) return 'That cannot be paid for this way'; if (w.no) return w.no; if (w.you > g.cash) return way === 'own' ? 'Not enough cash' : `Not enough cash for your part, ${big(w.you)}`;
  if (way === 'own') { pay(g, c, 'Building'); return {}; }
  if (way === 'loan') { g.cash += w.them; pay(g, c, 'Building'); return { loan: { left: w.them, month: w.month, rate: BACK.rate, missed: 0, next: 0 } }; }
  if (w.who) g.firms[w.who - 2].cash -= w.them; pay(g, w.you, 'Building');
  return { mate: { kind: way, who: w.who || 0, part: way === 'half' ? BACK.half : BACK.cut, put: w.them, got: 0, avg: 0, goal: w.goal || 0, since: g.day } };
}
export const mateName = m => m.who ? RIVALS[m.who - 2].name : 'Your investors';

// What a building made yesterday after its own costs. null when there is no fair way to tell.
export function profitOf(g, n) {
  const B = BUILDINGS[n.key], f = g.flow?.nodes['n' + n.id], run = cost(g, (n.key === 'refine' ? runOf(n) : B.run) * (g.perks?.run || 1), n.i) * (B.still ? 1 : UPKEEP[g.upkeep]?.cost ?? 1); if (n.ready > g.day || !f) return 0;
  if (n.key === 'refine') {   // fuel sold, less crude at the day's price
    const oil = f.in?.oil || 0; if (oil <= 0 || !f.out) return -run; let sum = (f.heavy || 0) * g.price.oil * REFINE.left - oil * (g.price.oil * .94 + cost(g, REFINE.perBbl));
    for (const k of PRODUCTS) { const t = f.trucked?.[k], q = f.out[k] || 0; if (t) { const b = g.world.buyers.findIndex(b => b.name === t.to); sum += t.q * ((b >= 0 ? offer(g, b, k).price : g.price[k]) - t.fee); } const p = f.piped?.[k]; if (p != null) sum += (f.sent?.[k] ?? Math.max(0, q - (t?.q || 0) - (f.spare?.[k] || 0))) * (p >= 0 ? offer(g, p, k).price : g.price[k]); }
    return sum - run;
  }
  if (n.key === 'port') { const q = (g.seas?.sold || 0) - (n.mate?.seen ?? (g.seas?.sold || 0)); if (n.mate) n.mate.seen = g.seas?.sold || 0; return q * g.price.oil * BACK.toll - run; }
  if (n.key === 'mine') return (f.made || 0) * g.price[g.world.ores[n.ore].kind] * .96 - cost(g, (f.dug || 0) * ORES[g.world.ores[n.ore].kind].cost, n.i) - run;
  if (B.makes) return ((f.made || 0) - (f.unsold || 0)) * g.price[B.makes] * .97 - run;
  return f.sum == null ? null : f.sum - run;
}
const lose = (g, n) => { g.nodes = g.nodes.filter(o => o !== n); g.pipes = g.pipes.filter(p => p.from !== 'n' + n.id && p.to !== 'n' + n.id); };
export function day(g) {
  for (const n of [...g.nodes]) {
    const m = n.mate, l = n.loan, name = BUILDINGS[n.key].name;
    if (m && !(n.ready > g.day)) {
      const F = m.who ? g.firms?.[m.who - 2] : null;
      if (F && F.state !== 'up') { n.mate = null; tell(g, 'info', `The ${name.toLowerCase()} is all yours`, `${mateName(m)} is no longer in business, so its half has passed to you.`, n.i); }
      else {
        const p = profitOf(g, n) || 0, s = m.kind === 'fund' ? Math.max(0, p) * m.part : p * m.part; m.avg += (p - m.avg) / 45; m.open ??= g.day;
        if (s > 0) pay(g, s, "Partners' share"); else if (s < 0) earn(g, -s, 'Partners'); if (F) F.cash += s; m.got += s;
        if (m.kind === 'fund' && m.got >= m.goal) { n.mate = null; tell(g, 'good', 'Your investors have been paid', `They put in ${big(m.put)} and got ${big(m.got)} back. All the profit from the ${name.toLowerCase()} is yours from now on.`, n.i); }
        else if (m.kind === 'fund' && !m.told && g.day - m.open > BACK.patience && m.got < m.put * .4) { m.told = true; g.cross = g.day + BACK.sulk; tell(g, 'bad', 'Your investors are unhappy', `After three years the ${name.toLowerCase()} has paid back only ${big(m.got)} of ${big(m.put)}. Nobody new will put money in for about four years.`, n.i); }
      }
    }
    if (l && !(n.ready > g.day)) {
      l.next ||= g.day + 30; if (g.day < l.next) continue; l.next = g.day + 30; const rent = l.left * l.rate / 12, due = Math.min(l.month, l.left + rent);
      if (g.cash < due) {
        l.missed++; l.left += rent; if (l.missed < 3) { tell(g, 'bad', `Missed a loan payment: ${name.toLowerCase()}`, `${big(due)} was due. Miss ${l.missed === 1 ? 'two more' : 'one more'} in a row and the bank takes the building.`, n.i); continue; }
        lose(g, n); tell(g, 'bad', `The bank has taken your ${name.toLowerCase()}`, 'Three payments in a row were missed. The loan is settled, and the building is gone.', n.i); continue;
      }
      l.missed = 0; pay(g, rent, 'Interest'); g.cash -= due - rent; l.left -= due - rent;
      if (l.left < 1) { n.loan = null; tell(g, 'good', `Loan paid off: ${name.toLowerCase()}`, 'The building is all yours, with no more monthly payments.', n.i); }
    }
  }
}
const find = (g, id) => g.nodes.find(n => n.id === +id);
export function payOff(g, id) { const l = find(g, id)?.loan; if (!l) return 'There is no loan on this'; if (l.left > g.cash) return 'Not enough cash'; g.cash -= l.left; find(g, id).loan = null; return null; }
// A partner wants what it put in, or two years of its share if that is more. Investors want what is left of the promise, a little less for having it early.
export const outPrice = m => m.kind === 'half' ? Math.max(m.put * .9, m.avg * m.part * 730) : Math.max(0, m.goal - m.got) * .9;
export function buyOut(g, id) { const n = find(g, id), m = n?.mate; if (!m) return 'Nobody else has a share in this'; const c = outPrice(m); if (c > g.cash) return 'Not enough cash'; pay(g, c, "Partners' share"); if (m.who && g.firms?.[m.who - 2]) g.firms[m.who - 2].cash += c; n.mate = null; return null; }
export const tied = n => n?.loan ? 'Pay off the bank loan on this first' : n?.mate ? `${n.mate.kind === 'half' ? 'Buy out your partner' : 'Pay back your investors'} first` : null;
// A new unit for a refinery. A partner who owns half pays half. Otherwise the bank can lend towards a big one.
export const unitPart = (g, n, key) => unitCost(g, n, key) * (n.mate?.kind === 'half' ? 1 - BACK.half : 1);
export function lendUnit(g, n, key) {
  const c = unitPart(g, n, key), w = ways(g, key, c).find(o => o.id === 'loan'); if (!w) return 'The bank only lends for big things'; if (w.no) return w.no; if (w.you > g.cash) return `Not enough cash for your part, ${big(w.you)}`;
  g.cash += w.them; const l = n.loan ||= { left: 0, month: 0, rate: BACK.rate, missed: 0, next: 0 }; l.left += w.them; l.month += w.month; return null;
}
