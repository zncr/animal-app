const test = require('node:test'), assert = require('node:assert/strict'), BM = require('./load.js');

test('each round is harder than the last, and each cup starts harder', () => {
  for (let c = 0; c < 3; c++) { for (let r = 1; r < 3; r++) assert.ok(BM.difficulty(c, r) > BM.difficulty(c, r - 1)); if (c) for (let r = 0; r < 3; r++) assert.ok(BM.difficulty(c, r) > BM.difficulty(c - 1, r)); }
  const a = BM.level(0), b = BM.level(0.5), z = BM.level(1); for (const k of ['speed', 'touch', 'seek', 'smash', 'power', 'pace']) assert.ok(a[k] < b[k] && b[k] < z[k], k); for (const k of ['react', 'blur', 'miss', 'loose']) assert.ok(a[k] > b[k] && b[k] > z[k], k);
});

test('a draw of eight different animals, played down to one champion', () => {
  for (let seed = 0; seed < 40; seed++) {
    const t = BM.Cup.draw('frog', 0, seed); assert.equal(new Set(t.rounds[0]).size, 8);
    for (let r = 0; r < 3; r++) { const foe = BM.Cup.foe(t); assert.ok(foe && foe !== 'frog'); BM.Cup.lost(t); assert.equal(BM.Cup.foe(t), foe, 'a lost match is played again'); assert.equal(t.round, r); BM.Cup.won(t, 11, 6); assert.ok(!t.rounds[r + 1].includes(foe)); }
    assert.deepEqual(t.rounds.map(x => x.length), [8, 4, 2, 1]); assert.deepEqual(t.rounds[3], ['frog']); assert.ok(BM.Cup.done(t)); assert.equal(BM.Cup.foe(t), null);
    for (const s of t.scores.flat()) assert.ok(BM.hasWon(Math.max(...s), Math.min(...s)), s.join('-'));
  }
});

/* A stand-in for a person plays each match (see load.js). */
test('an average player walks through the first match and struggles in the last', () => {
  const rate = (d, n) => { let won = 0, lead = 0; for (let i = 0; i < n; i++) { const ids = Object.keys(BM.ANIMALS), m = BM.play({ you: ids[i % 8], foe: ids[(i * 5 + 1) % 8], level: d, seed: i * 77 + 3 }, {}); won += m.winner === 0; lead += (m.score[0] - m.score[1]) / n; } return [won / n, lead]; };
  // They win about 3 in 10 Gold finals, so it takes a good number of matches to tell that from half.
  const [first, a] = rate(BM.difficulty(0, 0), 14), [mid, b] = rate(BM.difficulty(1, 2), 14), [last, c] = rate(BM.difficulty(2, 2), 60);
  assert.ok(first === 1, `first ${first}`); assert.ok(mid > 0.4, `Silver final ${mid}`); assert.ok(last < 0.5, `Gold final ${last}`); assert.ok(a > b && b > c, `leads ${a} ${b} ${c}`);
});

test('the computer smashes, and more so later on', () => {
  const count = d => { let n = 0; for (let i = 0; i < 6; i++) n += BM.play({ level: d, seed: i }, {}).log.filter(e => e.type === 'hit' && e.who === 1 && e.kind === 'smash').length; return n; };
  const early = count(0.05), late = count(1); assert.ok(late > 12 && late > early * 2, `${early} then ${late}`);
});
