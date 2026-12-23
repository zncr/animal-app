/* What the pro shop sells. It stocks itself with whatever sells best unless the player takes over.
 * Bigger shops have more shelves. W.shop: {auto, goods [keys], up {key: price against the usual}, sold {key: {n, take}}, last}. */
(function () {
  'use strict';
  const GT = globalThis.GT, clamp = GT.clamp;
  // shelf: how many shelves it takes. cost: what you pay for one. price: the usual price. want(c): the share of customers who want one.
  const G = (key, name, star, shelf, cost, price, line, want, one) => ({ key, name, one: one || name.toLowerCase(), star, shelf, cost, price, line, want });
  GT.GOODS = [
    G('balls', 'Golf balls', 1, 1, 6, 16, 'They leave with twelve and come back with two.', c => 0.4 + c.lost * 0.08 + (1 - c.skill) * 0.15, 'a dozen golf balls'),
    G('gloves', 'Gloves', 1, 1, 5, 15, 'Only ever sold for the left hand. Nobody asks why.', c => 0.28, 'a glove'),
    G('hats', 'Hats and visors', 1, 1, 6, 19, 'Sells itself when the sun is out.', c => c.hot ? 0.5 : 0.2, 'a hat'),
    G('wet', 'Umbrellas', 1, 1, 12, 32, 'Slow for weeks, then everyone wants one at once.', c => c.wet ? 0.7 : 0.04, 'an umbrella'),
    G('trousers', 'Loud trousers', 2, 2, 20, 58, 'Tartan, stripes, and one pair nobody can look at directly.', c => 0.16 + c.rich * 0.12, 'loud trousers'),
    G('shoes', 'Golf shoes', 2, 2, 38, 92, 'Stops people falling over on the way to the ball.', c => 0.075 + (c.wet ? 0.06 : 0) + c.rich * 0.05, 'golf shoes'),
    G('wedges', 'Wedges and putters', 2, 2, 52, 128, 'A new putter is cheaper than practice.', c => 0.05 + c.keen * 0.06, 'a new putter'),
    G('gifts', 'Souvenirs', 2, 1, 4, 15, 'Mugs, tea towels and a tiny flag. Wonderful on tournament days.', c => 0.1 + c.fame * 0.25 + (c.event ? 0.6 : 0), 'a souvenir mug'),
    G('bags', 'Bags and trolleys', 3, 2, 62, 155, 'Room for fourteen clubs and one sandwich.', c => 0.03 + c.rich * 0.05, 'a new bag'),
    G('gadgets', 'Gadgets', 3, 1, 70, 172, 'Measures the distance to the flag, and blames the wind.', c => 0.012 + c.rich * 0.03, 'a gadget'),
    G('clubs', 'Full sets of clubs', 3, 3, 250, 545, 'The big sale. Players go home better, or at least poorer.', c => 0.008 + c.keen * 0.014 + c.rich * 0.012, 'a full set of clubs'),
    G('fitted', 'Clubs made to measure', 4, 3, 420, 1080, 'Needs a golf pro on the staff to do the measuring.', c => c.pro ? 0.004 + c.rich * 0.011 : 0, 'made-to-measure clubs'),
  ];
  const by = {}; for (const g of GT.GOODS) by[g.key] = g; GT.goods = key => by[key];
  const SPACE = [2, 5, 9, 15], shops = W => W.builds.filter(b => b.type === 'shop');
  GT.shopSpace = W => shops(W).reduce((a, b, i) => a + Math.round(SPACE[clamp(b.lvl, 0, 3)] * (i ? 0.5 : 1)), 0);
  GT.shopOf = function (W) { const s = W.shop = W.shop && typeof W.shop === 'object' ? W.shop : {}; if (s.auto === undefined) s.auto = true; s.goods = (Array.isArray(s.goods) ? s.goods : []).filter(k => by[k]); s.up = s.up || {}; s.sold = s.sold || {}; s.last = s.last || null; return s; };
  GT.shelfUsed = W => GT.shopOf(W).goods.reduce((a, k) => a + by[k].shelf, 0);
  const open = (W, g) => GT.free() || W.stars >= g.star, up = (W, key) => GT.shopOf(W).up[key] || 1;
  GT.goodsPrice = (W, key) => Math.max(1, Math.round(by[key].price * up(W, key)));
  // How many still buy at a price, against the usual one.
  const still = r => r < 1 ? 1 + (1 - r) * 0.8 : 1 / (1 + ((r - 1) / 0.42) ** 2);
  const mood = (W, g) => { const sky = GT.sky || {}, wet = sky.kind === 'rain' || sky.kind === 'storm'; return { skill: g ? g.skill || 0.4 : 0.4, lost: g ? Math.min(3, g.lost || 0) : 0.4, wet, hot: !wet && (sky.temp === undefined ? GT.season() === 1 : sky.temp > 21), rich: clamp((W.stars - 1) / 4 + (g && g.kind === 'member' ? 0.2 : 0), 0, 1.1), keen: g && g.kind === 'member' ? 1 : 0.4, fame: W.rep / 100, event: !!(W.event && W.event.state === 'live'), pro: GT.prosIn ? GT.prosIn(W).length > 0 : false }; };
  const gain = (W, g, c) => { const p = GT.goodsPrice(W, g.key); return g.want(c) * still(up(W, g.key)) * (p - g.cost) / g.shelf; };

  // Fill the shelves with what will earn most just now.
  GT.autoStock = function (W) {
    const s = GT.shopOf(W), room = GT.shopSpace(W), c = mood(W, null); if (!room) { s.goods = []; return; } let left = room; const was = s.goods.join(); s.goods = [];
    for (const g of GT.GOODS.filter(q => open(W, q) && q.want(c) > 0).sort((a, b) => gain(W, b, c) - gain(W, a, c))) if (g.shelf <= left) { s.goods.push(g.key); left -= g.shelf; } if (s.goods.join() !== was) GT.emit('shop', W);
  };
  GT.goodsWhyNot = function (W, key) { const g = by[key], s = GT.shopOf(W); if (!g) return 'No such thing.'; if (!GT.shopSpace(W)) return 'Build a pro shop first.'; if (!open(W, g)) return `Your club needs ${GT.plural(g.star, 'star')} first.`; if (key === 'fitted' && !(GT.prosIn && GT.pros(W).length)) return 'You need a golf pro to do the measuring.'; if (GT.shelfUsed(W) + g.shelf > GT.shopSpace(W)) return `It needs ${GT.plural(g.shelf, 'free shelf', 'free shelves')}. Take something out, or expand the shop.`; return null; };
  GT.stockGoods = function (W, key, on) { const s = GT.shopOf(W); if (on && !s.goods.includes(key)) { const why = GT.goodsWhyNot(W, key); if (why) return { ok: false, why }; s.goods.push(key); } if (!on) s.goods = s.goods.filter(k => k !== key); s.auto = false; GT.emit('shop', W); return { ok: true }; };
  GT.shopAuto = function (W, on) { const s = GT.shopOf(W); s.auto = !!on; if (on) { s.up = {}; GT.autoStock(W); } GT.emit('shop', W); };
  GT.priceGoods = function (W, key, v) { const s = GT.shopOf(W); if (v === 1) delete s.up[key]; else s.up[key] = v; s.auto = false; GT.emit('shop', W); };

  // One customer has been served. Moves the money and returns the best thing they bought (sum is for everything), or null.
  const BETTER = { wedges: [0.02, 0], clubs: [0.05, 0.04], fitted: [0.08, 0.06], shoes: [0.01, 0] };
  GT.shopSale = function (g, b) {
    const W = GT.W, s = GT.shopOf(W); if (s.auto && !s.goods.length) GT.autoStock(W); if (!s.goods.length) return null; const c = mood(W, g), got = []; let sum = 0, dear = null;
    for (const k of s.goods) { const it = by[k]; if (got.length > 2 || GT.R() > it.want(c)) continue; const r = up(W, k); if (GT.R() > still(r)) { if (r > 1.1) dear = it; continue; } got.push(it); sum += GT.goodsPrice(W, k); }
    if (!got.length) return dear ? { key: dear.key, name: dear.one, sum: 0, dear: true } : null; const m = g.memberId && W.members.find(x => x.id === g.memberId); s.all = s.all || {};
    for (const it of got) {
      const p = GT.goodsPrice(W, it.key), q = s.sold[it.key] = s.sold[it.key] || { n: 0, take: 0 }, up2 = BETTER[it.key]; GT.earn(p, 'shop'); GT.spend(it.cost, 'shop'); if (b) b.cash = (b.cash || 0) + p - it.cost; q.n++; q.take += p - it.cost; s.all[it.key] = (s.all[it.key] || 0) + 1; (g.bought = g.bought || []).push(it.key);
      if (up2) for (const x of [g, m]) if (x) { const z = x === m ? 0.8 : 1; x.skill = Math.min(0.95, (x.skill || 0.4) + up2[0] * z); x.reach = Math.min(1.1, (x.reach || 0.9) + up2[1] * z); } GT.emit('sale', { g, key: it.key, sum: p });
    }
    g.spent = (g.spent || 0) + sum; const top = got.sort((a, q) => q.price - a.price)[0]; return { key: top.key, name: top.one, sum, dear: false };
  };
  GT.on('dayStart', () => { for (const W of GT.S.sites) if (GT.shopOf(W).auto) GT.autoStock(W); });
  GT.on('build', () => { const W = GT.W; if (!W) return; const s = GT.shopOf(W); if (s.auto) GT.autoStock(W); else while (GT.shelfUsed(W) > GT.shopSpace(W)) s.goods.pop(); });
  GT.on('star', () => { if (GT.W && GT.shopOf(GT.W).auto) GT.autoStock(GT.W); });
  GT.on('weekEnd', () => { for (const W of GT.S.sites) { const s = GT.shopOf(W); s.last = s.sold; s.sold = {}; } });
})();
