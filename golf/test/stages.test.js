// What arrives when: a new club is only golf, and the rest comes one thing at a time.
const test = require('node:test'), assert = require('node:assert'), GT = require('./load.js');
const start = o => { GT.ALL_OPEN = false; GT.R = GT.rng(3); GT.newGame(Object.assign({ biome: 'park', seed: 7 }, o)); GT.S.money = 1e6; GT.W.own.fill(1); return GT.W; };
const days = n => { const d = GT.S.day + n; while (GT.S.day < d) GT.step(); };
const holes = n => { for (let k = 0; k < n; k++) assert.ok(GT.addHole(GT.goodSpot(GT.W).plan).ok); };

test('a new club has none of the extras, and they come one at a time as it grows', () => {
  const W = start(), came = []; const off = GT.on('opened', q => came.push([q.key, GT.S.day])); assert.ok(GT.STAGES.every(q => !GT.isOpen(q.key))); assert.equal(GT.stagesLeft().length, GT.STAGES.length); days(2); assert.equal(came.length, 0, 'nothing for an empty field');
  holes(3); days(2); assert.deepEqual(came.map(q => q[0]), ['pals']); holes(4); days(3); assert.ok(GT.isOpen('daily') && !GT.isOpen('members')); W.stars = 2; days(12); const keys = came.map(q => q[0]); for (const k of ['members', 'pros', 'society', 'marks']) assert.ok(keys.includes(k), k); assert.ok(!keys.includes('cabins'));
  for (let i = 1; i < came.length; i++) assert.ok(came[i][1] - came[i - 1][1] >= 2, 'never two in a hurry'); if (typeof off === 'function') off();
  const S = GT.unpack(JSON.parse(JSON.stringify(GT.pack()))); GT.S = S; GT.enter(0); assert.ok(GT.isOpen('members') && !GT.isOpen('cabins'), 'a save keeps it'); GT.ALL_OPEN = true;
});

test('nobody writes from the other clubs before Morag has mentioned them', () => {
  const W = start(); holes(4); W.stars = 2; const said = [], off = GT.on('letter', q => said.push(q)); days(5); assert.ok(!GT.isOpen('rivals')); assert.equal(said.length, 0); assert.equal(W.rivals.letters.length, 0); assert.ok(!W.soc || !W.soc.ask || GT.isOpen('society')); if (typeof off === 'function') off(); GT.ALL_OPEN = true;
});

test('sandbox games and older saves have everything', () => {
  start({ mode: 'sandbox' }); assert.ok(GT.isOpen('cabins')); start(); const o = JSON.parse(JSON.stringify(GT.pack())); delete o.flags.staged; GT.S = GT.unpack(o); GT.enter(0); assert.ok(GT.isOpen('rivals')); GT.ALL_OPEN = true;
});

test('a tip says where the next toilet or sprinkler should go, and stops when there are enough', () => {
  const W = start(); GT.ALL_OPEN = true; holes(8); const put = (type, h) => { for (let r = 2; r < 14; r++) for (let a = 0; a < 16; a++) { const x = Math.round(h.pin.x + Math.cos(a / 2.5) * r), y = Math.round(h.pin.y + Math.sin(a / 2.5) * r); if (GT.inside(x, y) && !GT.canBuild(W, type, x, y, 0)) return assert.ok(GT.build(type, x, y, 0).ok); } assert.fail('no room'); };
  const tip = () => GT.cure(W, 'Needing a toilet and not finding one', 30); assert.match(tip().text, /^Build toilets$/); let n = 0; for (let q = tip(); q && n < 12; q = tip(), n++) { if (n) assert.match(q.text, /after hole \d/); put('toilet', GT.unserved(W, 'toilet').h); } assert.ok(n >= 1 && n <= 5, `${n} toilets for 8 holes`); assert.equal(GT.shortOf(W, 'toilet'), false);
  let s = 0; for (let h = GT.dryGreen(W); h && s < 20; h = GT.dryGreen(W), s++) put('sprink', h); assert.ok(s <= 8, `${s} sprinklers`);
});

test('longer gaps between tee times mean fewer golfers and shorter queues', () => {
  const one = (gap, seed) => { const W = start({ seed }); GT.R = GT.rng(seed); GT.ALL_OPEN = true; holes(6); W.stars = 3; W.rep = 70; W.fee = 6; GT.hire('green'); GT.setGap(W, gap); days(3); let n = 0; const w = { n: 0, s: 0 }; W.holes.forEach(h => (h.waits = { n: 0, s: 0 })); const v = W.stats.visitors; days(6); for (const h of W.holes) { w.n += h.waits.n; w.s += h.waits.s; } for (const d in W.sheet.days) { const t = W.sheet.days[d].filter(r => r.s !== 2).map(r => r.t).sort((a, b) => a - b); if (+d > GT.S.day + 1) for (let i = 1; i < t.length; i++) assert.ok(t[i] - t[i - 1] >= GT.GAPS[gap].gap / 8 - 0.02); } return { v: W.stats.visitors - v, w: w.s / w.n }; };
  // One week on one course is a matter of luck, so this is the average of six.
  const run = gap => { const L = [7, 1, 3, 4, 5, 6].map(seed => one(gap, seed)), mean = k => L.reduce((t, q) => t + q[k], 0) / L.length; return { v: mean('v'), w: mean('w') }; };
  const a = run(0), b = run(1), c = run(2); console.log(JSON.stringify([a, b, c])); assert.ok(c.v < a.v, 'fewer'); assert.ok(b.w < a.w && c.w < a.w * 0.85, 'less waiting'); GT.setGap(GT.W, 99); assert.equal(GT.W.gap, 3);
});
