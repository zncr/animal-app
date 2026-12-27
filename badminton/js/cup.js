/* The tournament: eight animals, three rounds, three cups. Each round is harder than the one before,
 * and each cup starts harder than the last. Lose and you play that match again. */
{
  const BM = globalThis.BM;
  BM.ROUNDS = ['Quarter-final', 'Semi-final', 'Final'];
  BM.CUPS = [
    { id: 'bronze', name: 'Bronze Cup', from: 0, to: 0.4 },
    { id: 'silver', name: 'Silver Cup', from: 0.32, to: 0.68 },
    { id: 'gold', name: 'Gold Cup', from: 0.58, to: 0.87 },
  ];
  /* Where each round is played. The first match is indoors, and the Gold final comes home to the hall. */
  const WHERE = [['hall', 'beach', 'snow'], ['jungle', 'snow', 'beach'], ['beach', 'jungle', 'hall']];
  BM.venue = (cup, round) => WHERE[cup][round];
  BM.difficulty = (cup, round) => { const c = BM.CUPS[cup]; return c.from + (c.to - c.from) * round / 2; };

  BM.Cup = {
    /* `rounds[r]` lists the players left in round r, neighbours playing each other: 8, 4, 2, then the
     * champion. `scores[r]` holds each finished match as [first player's points, second player's]. */
    draw(you, cup, seed = Date.now()) {
      const r = BM.random(seed | 0), rest = Object.keys(BM.ANIMALS);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      return { you, cup, seed: seed | 0, round: 0, tries: 0, rounds: [rest], scores: [] };
    },
    slot(t) { return t.rounds[t.round].indexOf(t.you); },
    foe(t) { return t.round > 2 ? null : t.rounds[t.round][this.slot(t) ^ 1]; },
    done(t) { return t.round > 2; },
    lost(t) { t.tries++; },
    /* You won with this score, so play out the rest of the round. */
    won(t, mine, theirs) {
      const r = BM.random(t.seed + 101 * (t.round + 1)), field = t.rounds[t.round], at = this.slot(t), next = [], scores = [];
      for (let i = 0; i < field.length; i += 2) {
        if (i === (at & ~1)) { next.push(t.you); scores.push(at & 1 ? [theirs, mine] : [mine, theirs]); continue; }
        const first = r() < 0.5, close = r() < 0.2, s = close ? [12 + Math.floor(r() * 3), 0] : [11, 2 + Math.floor(r() * 8)];
        if (close) s[1] = s[0] - 2;
        next.push(field[first ? i : i + 1]); scores.push(first ? s : s.reverse());
      }
      t.rounds.push(next); t.scores.push(scores); t.round++; t.tries = 0;
    },
  };
}
