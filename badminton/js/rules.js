/* The court, the scoring and the players' abilities. No drawing in here. */
globalThis.BM = globalThis.BM || {};
{
  const BM = globalThis.BM;

  // Metres. You stand on the +z half, the computer on the -z half, and the net is at z = 0.
  BM.COURT = { halfWidth: 2.59, halfLength: 6.7, shortLine: 1.98, net: 1.524, posts: 2.85, barrier: 1 }; // barrier: how far outside the lines it stands

  /* A point for every rally, first to 11. You need two clear points, but 15 always wins. */
  BM.TO = 11; BM.CAP = 15;
  BM.hasWon = (mine, theirs) => mine >= BM.CAP || (mine >= BM.TO && mine - theirs >= 2);

  /* Which side of the centre line a player serves from: their own right when their score is even. */
  BM.serveX = (side, score) => side * (score % 2 ? -1 : 1);

  // A line counts as in, and the shuttle's own width can catch it.
  BM.isIn = (x, z, side, service) => {
    const C = BM.COURT, r = 0.03, depth = -side * z;
    if (Math.abs(x) > C.halfWidth + r || depth < 0 || depth > C.halfLength + r) return false;
    if (!service) return true;
    return depth >= C.shortLine - r && x * service >= -r;
  };

  /* speed, power, jump, control and stamina run from 0 to 1. Reach is the length of arm and racket in metres. */
  BM.ANIMALS = {
    fox: { name: 'Fox', line: 'Good at everything, with no weak spot.', speed: 0.65, power: 0.6, jump: 0.6, control: 0.7, stamina: 0.65, reach: 1.32 },
    panda: { name: 'Panda', line: 'Hits hard and places it well, but takes a while to get there.', speed: 0.42, power: 0.88, jump: 0.45, control: 0.8, stamina: 0.6, reach: 1.34 },
    kangaroo: { name: 'Kangaroo', line: 'The highest jump in the hall, for the steepest smashes.', speed: 0.6, power: 0.65, jump: 1, control: 0.4, stamina: 0.7, reach: 1.32 },
    cheetah: { name: 'Cheetah', line: 'Reaches almost everything. Lighter shots.', speed: 1, power: 0.45, jump: 0.6, control: 0.5, stamina: 0.3, reach: 1.3 },
    penguin: { name: 'Penguin', line: 'The most accurate of all: its shots find the lines.', speed: 0.62, power: 0.45, jump: 0.45, control: 1, stamina: 0.8, reach: 1.28 },
    elephant: { name: 'Elephant', line: 'Slow feet, a very long reach and the hardest smash.', speed: 0.32, power: 1, jump: 0.2, control: 0.6, stamina: 1, reach: 1.5 },
    flamingo: { name: 'Flamingo', line: 'Long legs and a long wing: gets a racket to wide shots.', speed: 0.55, power: 0.5, jump: 0.5, control: 0.65, stamina: 0.5, reach: 1.45 },
    frog: { name: 'Frog', line: 'Quick and springy, but a little wild.', speed: 0.8, power: 0.55, jump: 0.9, control: 0.3, stamina: 0.45, reach: 1.28 },
  };

  /* One special move each. Hitting fills a meter; a full one can be spent on this. With `lasts` it works for
   * that many seconds of play, otherwise it waits for the next chance to be used. */
  BM.SPECIALS = {
    fox: { name: 'Trick shot', line: 'Your next shot swerves off the other way.' },
    panda: { name: 'Heavy hit', line: 'Your next shot is so heavy that only a weak, high reply comes back.' },
    kangaroo: { name: 'Moon jump', line: 'Leaps sky-high by itself and smashes the next high shuttle.' },
    cheetah: { name: 'Cheetah time', line: 'Everything slows down except you.', lasts: 3 },
    penguin: { name: 'Ice court', line: 'Freezes the other half, so they slip and slide.', lasts: 5 },
    elephant: { name: 'Big stomp', line: 'Your next shot shakes the floor and stops them for a moment.' },
    flamingo: { name: 'Big stretch', line: 'Nearly twice the reach for a while.', lasts: 5 },
    frog: { name: 'Tongue snap', line: 'Your tongue sends the next shuttle back by itself.' },
  };

  /* Where matches are played. wind is how strongly it blows, grip how well shoes hold the floor, and drag how
   * much the air slows the shuttle. */
  BM.VENUES = {
    hall: { name: 'Sports hall', line: 'No wind and a good floor', wind: 0, grip: 1, drag: 1 },
    beach: { name: 'Beach', line: 'The wind pushes the shuttle', wind: 1, grip: 1, drag: 1 },
    snow: { name: 'Snow court', line: 'Slippery, so start running early', wind: 0, grip: 0.42, drag: 1 },
    jungle: { name: 'Jungle', line: 'Rain makes the shuttle heavy and fast', wind: 0, grip: 1, drag: 0.72 },
  };

  /* How hard a match is, from 0 (the first match of the Bronze Cup) to 1 (the Gold Cup final).
   * pace slows the whole match down so there is time to tap; lunge and early are how forgiving your
   * own swing is. The rest describes the computer player: seconds to react, running speed, how far it
   * misjudges a shot (blur), how often it misses or plays a loose shot, how cleanly it hits (touch),
   * how much it looks for the open court (seek), how often it smashes, and how hard, and how fast its
   * special move fills up (not at all in the very first match), and how often it sprints. */
  const LADDER = {
    pace: [0.6, 0.68, 0.76], react: [0.5, 0.37, 0.27], speed: [0.72, 0.85, 0.95], blur: [0.38, 0.22, 0.13], miss: [0.09, 0.05, 0.025],
    loose: [0.09, 0.07, 0.05], touch: [0.55, 0.7, 0.82], seek: [0, 0.35, 0.72], smash: [0.05, 0.22, 0.46], power: [0.5, 0.66, 0.88],
    lunge: [0.42, 0.36, 0.31], early: [0.55, 0.46, 0.4], special: [0.4, 0.65, 0.9], sprint: [0, 0.35, 0.8],
  };
  BM.level = d => {
    const level = { d }, at = Math.max(0, Math.min(1, d)) * 2, i = Math.min(1, Math.floor(at));
    for (const k in LADDER) level[k] = LADDER[k][i] + (LADDER[k][i + 1] - LADDER[k][i]) * (at - i);
    if (d <= 0) level.special = 0;
    return level;
  };

  BM.random = seed => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
