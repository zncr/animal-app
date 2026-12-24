/* What to do next. Looks at the club and works out which few things would help most, why, what they cost and how to do them.
 * The strip at the top of the screen shows the first; Morag's page shows the rest and answers questions. Everything said here is
 * worked out from the club as it stands, so nothing is suggested that the player cannot act on. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    { SURF } = GT,
    m = v => GT.money(v),
    clamp = GT.clamp,
    lower = s => s.charAt(0).toLowerCase() + s.slice(1),
    number = (W, h) => W.holes.indexOf(h) + 1,
    times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${GT.commas(n)} times`);
  const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth'],
    nextStar = W => `The ${ORDINAL[W.stars + 1]} star`;

  /* ---------- ways of doing something: {button, cost, go} ---------- */
  const tab = (name, button) => ({ button, go: () => GT.panels.open('club', { tab: name }) });
  const place = (type, button) => ({
    button: button || 'Choose a spot',
    cost: GT.buildCost(type, 0),
    go: () => {
      GT.tools.open('house');
      GT.tools.act('house', type);
    },
  });
  const paint = surf => ({
    button: 'Paint it',
    go: () => {
      GT.tools.open('ground');
      GT.tools.act('ground', surf);
    },
  });
  const look = h => {
    const p = h.line[h.line.length >> 1];
    GT.follow = null;
    GT.look(p.x, p.y, clamp(GT.view.w / (h.len * 60), 0.45, 1), 600);
  };
  const seeHole = (W, h) => ({
    button: `See hole ${number(W, h)}`,
    go: () => {
      GT.panels.open('hole', { id: h.id });
      look(h);
    },
  });
  const upgrade = b => ({ button: 'Have a look', cost: GT.buildCost(b.type, (b.lvl || 0) + 1), go: () => GT.panels.open('building', { id: b.id }) });
  const hire = kind => ({ button: GT.chooseHire ? 'See who wants the job' : `Hire one, ${m(GT.STAFF[kind].wage)} a day`, go: () => (GT.chooseHire ? GT.chooseHire(kind) : GT.hire(kind)) });

  // What one of the regulars has asked for (regulars.js), as a step.
  function favour(W, q) {
    const a = q.ask,
      f = a.favour,
      left = a.by - GT.S.day,
      out = { key: 'pal.' + q.key, text: `${a.want}, for ${q.name}`, why: `“${a.text}” ${left > 0 ? `${GT.plural(left, 'day')} left` : 'Today is the last day'}${a.gift ? `, and worth about ${m(a.gift)}` : ''}.`, have: a.have, need: a.need };
    if (!(a.need > 1)) delete out.need;
    if (f.place) return Object.assign(out, place(f.place));
    if (f.paint !== undefined) return Object.assign(out, paint(f.paint));
    if (f.plant) return Object.assign(out, { button: 'Plant some', go: () => { GT.tools.open('plants'); GT.tools.act('plant', f.plant); } });
    if (f.upgrade) return Object.assign(out, upgrade(W.builds.find(b => b.type === f.upgrade)));
    if (f.hole) return Object.assign(out, { button: 'Build a hole', go: () => GT.tools.open('hole') });
    if (f.events) return Object.assign(out, { button: 'See the tournaments', go: () => GT.panels.open('events') });
    return Object.assign(out, tab(f.tab || 'main', 'Have a look'));
  }

  /* ---------- room for another hole ---------- */
  const WANTED = { 3: ['short', 'beach', 'pond'], 4: ['left', 'right', 'temptation', 'straight'], 5: ['horseshoe', 'elbow', 'snake'] };
  // A course is best with about twice as many par 4s as par 3s or par 5s, and it should start with something cheap.
  function parWanted(W) {
    const n = { 3: 0, 4: 0, 5: 0 };
    for (const h of W.holes) n[h.par]++;
    if (W.holes.length < 1) return [3, 4, 5];
    if (GT.chalLive && GT.chalLive() && GT.chalLive().noLand) return [3, 4, 5]; // no more land to be had, so short ones
    return [3, 4, 5].sort((a, b) => n[a] / (a === 4 ? 2 : 1) - n[b] / (b === 4 ? 2 : 1) || (a === 4 ? -1 : 0));
  }
  let room = { key: '', spot: null };
  // A pretty piece of our own land where a ready-made hole fits, near the end of the last one: {shape, x, y, ang, flip, plan}, or null.
  GT.goodSpot = function (W) {
    const key = `${W.id}.${W.rev}.${W.holes.length}.${W.builds.length}`;
    if (key === room.key) return room.spot;
    room = { key, spot: null };
    const last = W.holes[W.holes.length - 1],
      hut = W.builds.find(b => b.type === 'club'),
      from = last ? last.pin : hut ? { x: hut.x, y: hut.y } : { x: GT.N / 2, y: GT.N / 2 },
      others = W.holes.map(h => h.line.filter((_, i) => i % 3 === 0));
    // Each spot is played on paper first. One that is no fun is only shown if the next few are worse.
    let spare = null, looks = 0;
    // On land that can never grow every corner counts.
    const tight = !!(GT.chalLive && GT.chalLive() && GT.chalLive().noLand),
      grid = tight ? 2 : 5;
    for (const [gap, par] of (tight ? [4, 3.2] : [5, 3.6]).flatMap(g => parWanted(W).map(q => [g, q]))) {
      const tries = [];
      WANTED[par].forEach((name, k) => {
        const S = GT.SHAPES.find(q => q.key === name);
        for (let y = 6; y < GT.N - 5; y += grid)
          for (let x = 6; x < GT.N - 5; x += grid) {
            if (!GT.owned(W, x, y)) continue;
            for (let a = 0; a < 8; a++) {
              const ang = (a * Math.PI) / 4,
                q = GT.shapeHole(S, x, y, ang, false),
                way = [q.tee, ...q.bends, q.pin];
              // The ends and bends, and half way between them.
              const pts = way.concat(way.slice(1).map((p, i) => ({ x: (p.x + way[i].x) / 2, y: (p.y + way[i].y) / 2 })));
              if (!pts.every(p => GT.inside(p.x, p.y) && GT.owned(W, p.x, p.y))) continue;
              if (others.some(L => L.some(o => pts.some(p => Math.abs(p.x - o.x) < gap && Math.abs(p.y - o.y) < gap)))) continue;
              const pretty = pts.reduce((s, p) => s + GT.viewAt(W, p.x, p.y), 0) / pts.length;
              tries.push({ shape: S, x, y, ang, flip: false, v: pretty - GT.dist(q.tee.x, q.tee.y, from.x, from.y) * 0.05 - k * 0.1 });
            }
          }
      });
      tries.sort((a, b) => b.v - a.v);
      for (const t of tries.slice(0, 30)) {
        const plan = GT.planHole(W, GT.shapeHole(t.shape, t.x, t.y, t.ang, t.flip));
        if (plan.wrong.length) continue;
        const fun = GT.tryHole ? GT.tryHole(W, plan, W.nextId).fun : 9;
        if (!spare || fun > spare.fun) spare = { fun, spot: Object.assign(t, { plan }) };
        if (fun >= 4.5 || ++looks >= 6) return (room.spot = spare.spot);
      }
    }
    return (room.spot = spare && spare.spot);
  };
  // Profit on an ordinary day lately, without tournaments and gifts. The ledger leaves out building and borrowing by itself.
  function perDay() {
    const L = GT.S.ledger.slice(-3);
    if (!L.length) return 0;
    const ONCE = ['event', 'prize', 'other', 'perks'];
    return L.reduce((a, d) => a + d.net - ONCE.reduce((s, k) => s + (d.cats[k] || 0), 0), 0) / L.length;
  }
  // What to keep back for wages and upkeep: two days of it before a big purchase, half a day before a small one.
  const keepBack = cost => (GT.free() ? 0 : Math.ceil((GT.dayCosts(GT.W).all * (cost > 3000 ? 2 : 0.5)) / 100) * 100);
  // Something the player cannot pay for yet, with a little left over, becomes something to save up for.
  function afford(step) {
    if (!step.cost || GT.can(step.cost + keepBack(step.cost))) return step;
    const spare = keepBack(step.cost),
      need = Math.round(step.cost) + spare,
      have = Math.max(0, Math.round(GT.S.money)),
      day = perDay(),
      days = day > 0 ? Math.ceil((need - GT.S.money) / day) : 0;
    return Object.assign({}, step, {
      key: step.key,
      saving: true,
      text: step.save || `Save up: ${lower(step.text)}`,
      why: `${step.why} It costs about ${m(step.cost)}, and you want ${m(spare)} left for wages and upkeep. ${days ? `At the rate of the last few days you will have it in ${GT.plural(days, 'day')}.` : 'You are not making money at the moment, so look at that first.'}`,
      have,
      need,
      cash: true,
      then: step.go,
      button: 'How to earn more',
      go: () => GT.askMorag('money'),
    });
  }
  function buildHole(W, why, need) {
    const n = GT.openHoles(W).length,
      spot = GT.goodSpot(W),
      text = need > n ? (need - n === 1 ? 'Build one more hole' : `Build hole ${n + 1} of ${need}`) : W.holes.length ? 'Build another hole' : 'Build your first hole',
      threes = W.holes.filter(h => h.par === 3).length;
    if (W.holes.length >= GT.MAX_HOLES) return null;
    if (!spot) return buyLand(W, `${why} I can’t see room for one on the land you have.`);
    const more = W.own.some((_, p) => GT.plotFree(W, p));
    if (more && spot.plan.par === 3 && threes >= 2 && threes >= W.holes.length / 2 && GT.landHave(W) < 18 + W.holes.length * 5) return buyLand(W, `${why} There is only room for another short one, and you have ${GT.plural(threes, 'of those')} already.`.replace(/of thoses?/, 'of those'));
    return afford({
      key: 'hole',
      text,
      save: `Save up for hole ${W.holes.length + 1}`,
      why: `${why} I have found room for a par ${spot.plan.par} of ${GT.far(spot.plan.len)}.`,
      cost: spot.plan.cost,
      have: need > n ? n : undefined,
      need: need > n ? need : undefined,
      button: 'Show me a spot',
      go: () => {
        const s = GT.goodSpot(GT.W);
        GT.tools.open('hole');
        if (s) GT.tools.offer(s);
      },
    });
  }
  function buyLand(W, why) {
    let best = Infinity;
    for (let p = 0; p < W.own.length; p++) if (GT.plotFree(W, p)) best = Math.min(best, GT.plotPrice(W, p));
    if (best === Infinity) return null;
    return afford({ key: 'land', text: 'Buy more land', save: 'Save up for more land', why, cost: best, button: 'Show me the land', go: () => (GT.guide && GT.guide.land ? GT.guide.land() : GT.tools.open('land')) });
  }

  /* ---------- grass ---------- */
  const keepers = W => W.staff.filter(s => s.kind === 'green').length;
  // An open hole whose green no sprinkler reaches. One for each green is enough.
  GT.dryGreen = W => {
    const L = W.builds.filter(b => b.type === 'sprink');
    return GT.openHoles(W).filter(h => !L.some(b => GT.dist(b.x + 0.5, b.y + 0.5, h.pin.x, h.pin.y) < GT.BUILDS.sprink.reach + 1)).sort((a, b) => (a.pin.y - b.pin.y))[0] || null;
  };
  function grass(W, why) {
    const n = GT.openHoles(W).length,
      step = (key, text, more, how) => Object.assign({ key, text, why: `${why} ${more}` }, how);
    if (GT.greenPower(W) < n && !GT.hireWhyNot('green'))
      return step('keeper', keepers(W) ? 'Hire another greenkeeper' : 'Hire a greenkeeper', keepers(W) ? `${GT.plural(keepers(W), 'greenkeeper')} cannot keep up with ${GT.plural(n, 'hole')}.` : 'Nobody is looking after it.', hire('green'));
    if (W.cut === 2 && GT.byHand(W, 'green') && !(W.event && W.event.state !== 'done'))
      return step('cut', 'Let the greens grow a little', 'Cutting them this short wears them out.', { button: 'Back to normal', go: () => GT.setCut(GT.W, 1) });
    if (GT.airState(W).key === 'due' && !GT.aerateWhyNot(W))
      return afford(step('air', 'Aerate the greens', 'They are packed hard, and need holes in them to breathe.', { button: `Do it, ${m(GT.aerateCost(W))}`, cost: GT.aerateCost(W), go: () => GT.aerate(GT.W) }));
    const dry = GT.dryness(W) > 0.45 && GT.dryGreen(W);
    if (dry) return afford(step('sprink', `Put a sprinkler by hole ${number(W, dry)}`, 'The ground is dry, and nothing waters that green.', beside(W, 'sprink', dry)));
    const shed = W.builds.filter(b => b.type === 'shed').sort((a, b) => (b.lvl || 0) - (a.lvl || 0))[0];
    if (!shed) return afford(step('shed', 'Build a greenkeepers’ shed', 'Greenkeepers with a shed nearby work faster.', place('shed')));
    if (n >= 6 && !GT.canUpgrade(W, shed)) return afford(step('mower', `Upgrade to a ${lower(GT.BUILDS.shed.names[(shed.lvl || 0) + 1])}`, 'Better machines make every greenkeeper quicker.', upgrade(shed)));
    if (!GT.hireWhyNot('green') && GT.greenPower(W) < n * 1.5) return step('keeper', 'Hire another greenkeeper', 'One more pair of hands would bring it on.', hire('green'));
    return step('grow', 'Give the grass a few days', 'Everything is being done. It grows back in its own time.', tab('staff', 'See the greenkeepers'));
  }

  /* ---------- better holes ---------- */
  const least = (W, by) => GT.openHoles(W).filter(h => h.rate).sort((a, b) => by(a) - by(b))[0] || null;
  // The weakest side of a hole, and what would help.
  GT.holeAdvice = function (h) {
    const r = h.rate,
      noted = r.notes.find(q => q[0] === 'bad') || r.notes.find(q => q[0] === 'tip'),
      L = [
        [r.interest === undefined ? 9 : r.interest, 'There is not much to think about on it. A bunker where drives land, some water or a bend would wake people up.'],
        [r.beauty, 'There is little to look at. Trees, flowers and water close to it all help.'],
        [r.tough > 7.4 ? 3 : 9, 'It is too hard for most people. Fewer bunkers, or a shorter walk to the flag, would be kinder.'],
        [r.tough < 2.6 ? 3.4 : 9, 'It is so easy that good players yawn. A bunker by the green would help.'],
      ].sort((a, b) => a[0] - b[0]);
    return noted ? noted[1] : L[0][1];
  };
  function betterHole(W, h, why, text) {
    if (!h) return null;
    return Object.assign({ key: 'better.' + h.id, text: text || `Make hole ${number(W, h)} better`, why: `${why} ${GT.holeAdvice(h)}` }, seeHole(W, h));
  }

  /* ---------- what the golfers grumble about, and what to do about it ---------- */
  const has = (W, type) => W.builds.some(b => b.type === type),
    open = (W, type) => GT.free() || W.stars >= GT.BUILDS[type].star[0];
  const slowest = W => {
    const h = GT.worstWait(W);
    return h && GT.waitLevel(GT.waitAt(h)) ? ` Hole ${number(W, h)} is the slowest, at about ${GT.waitText(GT.waitAt(h))}.` : '';
  };
  const queues = (W, why) => (!W.staff.some(s => s.kind === 'marshal') && !GT.hireWhyNot('marshal') && GT.openHoles(W).length >= 4 ? Object.assign({ key: 'marshal', text: 'Hire a marshal', why: `${why} A marshal hurries slow groups along.` }, hire('marshal')) : buildHole(W, `${why} Another hole lets more groups out at once.`) || calmer(W, why));
  const calmer = (W, why) => ((W.gap || 0) < GT.GAPS.length - 1 ? { key: 'gap', text: 'Leave more time between groups', why: `${why} With ${GT.GAPS[(W.gap || 0) + 1].gap} minutes between tee times there are a few fewer golfers, and shorter queues.`, button: 'Do it', go: () => GT.setGap(GT.W, (GT.W.gap || 0) + 1) } : null);
  function fee(W, why) {
    const fair = Math.max(1, Math.round(GT.feeFair(W)));
    if (W.fee >= fair * 0.88 && W.fee <= fair * 1.12) return null;
    return { key: 'fee', text: W.fee > fair ? 'Bring the price down' : 'Put the price up', why: `${why} You charge ${m(W.fee)} a hole, and people think it is worth about ${m(fair)}.`, button: `Charge ${m(fair)}`, go: () => Object.assign(GT.W, { fee: fair, feeEnd: fair }) };
  }
  // The longest stretch of holes in a row with nowhere near the way for a want (food, toilet, rest), as {h: the hole in the middle of it, n: how many}.
  GT.unserved = function (W, want) {
    const L = GT.openHoles(W), B = W.builds.filter(b => (GT.BUILDS[b.type].need || []).includes(want) && !(b.type === 'club' && !b.lvl)).map(GT.door), D = (a, b) => GT.dist(a.x, a.y, b.x, b.y);
    let best = null, from = 0;
    L.forEach((h, i) => {
      const b = L[i + 1] ? L[i + 1].tee : W.gate, near = B.some(p => D(h.pin, p) + D(p, b) - D(h.pin, b) < 16);
      if (near) from = i + 1;
      else if (!best || i - from + 1 > best.n) best = { n: i - from + 1, h: L[(from + i) >> 1] };
    });
    return best;
  };
  const WANT = { snack: ['food', 3], toilet: ['toilet', 3], bench: ['rest', 1] };
  // Where the next one would do most good, or null when people already pass enough of them.
  const wanting = (W, type) => {
    const [want, most] = WANT[type], q = GT.unserved(W, want);
    return q && (q.n > most || !has(W, type)) ? q : null;
  };
  GT.shortOf = (W, type) => !!wanting(W, type);
  const beside = (W, type, h) => { const p = place(type), go = p.go; return Object.assign(p, { go: () => { look(h); GT.look(h.pin.x, h.pin.y, clamp(GT.view.z, 0.8, 1.2), 600); go(); } }); };
  const needs = (key, text, why, type) => (W, n) => {
    if (!open(W, type)) return null;
    if (!WANT[type]) return has(W, type) ? null : afford(Object.assign({ key, text, save: text.replace(/^(Build|Put out)/, 'Save up for'), why: why(n) }, place(type)));
    const q = wanting(W, type); if (!q) return null;
    const by = has(W, type) ? ` after hole ${number(W, q.h)}` : '';
    return afford(Object.assign({ key, text: text + by, save: text.replace(/^(Build|Put out)/, 'Save up for'), why: `${why(n)}${by ? ` There is nothing near the way for ${GT.plural(q.n, 'hole')} in a row there.` : ''}` }, beside(W, type, q.h)));
  };
  // The counter where people have waited longest in line.
  const longest = (W, want) => W.builds.filter(b => GT.hatches(b) && GT.BUILDS[b.type].need.includes(want)).map(b => ({ b, t: GT.lineTold(b) })).filter(q => q.t).sort((p, q) => q.t.mins - p.t.mins).map(q => q.b)[0] || null;
  const CURES = {
    'Holes with nothing to look at': (W, n) => {
      const h = least(W, q => q.rate.beauty);
      return h && Object.assign({ key: 'pretty', text: `Make hole ${number(W, h)} prettier`, why: `People said ${times(n)} that there was nothing to look at. Trees, flowers and water near a hole all help, and hole ${number(W, h)} needs them most.` }, { button: 'Plant something', go: () => (GT.tools.open('plants'), look(h)) });
    },
    'Grumpy staff': (W, n) => Object.assign({ key: 'rude', text: 'Have a word with the staff', why: `Somebody was rude to a visitor ${times(n)}. You could let them go, or give them holes where fewer people play.` }, tab('staff', 'See the staff')),
    'Dull holes': (W, n) => betterHole(W, least(W, q => (q.rate.interest === undefined ? 9 : q.rate.interest)), `People called the holes dull ${times(n)}.`),
    'Holes that are too hard for them': (W, n) => betterHole(W, least(W, q => -q.rate.tough), `People found the holes too hard ${times(n)}.`),
    'Holes that are too easy': (W, n) => betterHole(W, least(W, q => q.rate.tough), `People found the holes too easy ${times(n)}.`),
    'Worn out grass': (W, n) => grass(W, `People grumbled about worn out grass ${times(n)}.`),
    'Fungus on the greens': (W, n) => grass(W, `People noticed fungus on the greens ${times(n)}.`),
    'Greens too fast for them': W => (W.cut === 2 && GT.byHand(W, 'green') ? { key: 'cut', text: 'Let the greens grow a little', why: 'Weaker players cannot stop the ball on greens cut this short.', button: 'Back to normal', go: () => GT.setCut(GT.W, 1) } : null),
    'Greens too slow for them': W => (W.cut === 0 && GT.byHand(W, 'green') ? { key: 'cut', text: 'Cut the greens shorter', why: 'Good players find the greens too slow.', button: 'Back to normal', go: () => GT.setCut(GT.W, 1) } : null),
    'The green fee': (W, n) => fee(W, `The price put people off ${times(n)}.`),
    'The price of the food': (W, n) => Object.assign({ key: 'food', text: 'Look at the food prices', why: `People grumbled about the price of the food ${times(n)}.` }, tab('prices', 'See the prices')),
    'The price of a lesson': (W, n) => Object.assign({ key: 'lesson', text: 'Look at the price of lessons', why: `People thought a lesson was too dear ${times(n)}.` }, tab('pros', 'See the lessons')),
    'The prices in the shop': (W, n) => Object.assign({ key: 'shop', text: 'Look at the shop prices', why: `People grumbled about the shop ${times(n)}.` }, tab('shop', 'See the shop')),
    'Nothing they wanted in the shop': (W, n) => Object.assign({ key: 'shelf', text: 'Sell more in the shop', why: `People found nothing they wanted in the shop ${times(n)}.` }, tab('shop', 'See the shop')),
    'No free bay at the driving range': (W, n) => {
      const b = W.builds.find(q => q.type === 'range');
      return b && !GT.canUpgrade(W, b) ? afford(Object.assign({ key: 'bays', text: 'Add bays to the driving range', why: `People found no free bay at the driving range ${times(n)}.` }, upgrade(b))) : null;
    },
    'Waiting for the group in front': (W, n) => queues(W, `People grumbled about waiting ${times(n)}.${slowest(W)}`),
    'Being turned away because the course was full': (W, n) => buildHole(W, `The course was full, and people were turned away ${times(n)}.`),
    'Long lines for food and drink': (W, n) => {
      const why = `People stood in a long line for food ${times(n)}, or gave up.`, b = longest(W, 'food');
      if (b && b.type === 'snack' && !GT.canUpgrade(W, b)) return afford(Object.assign({ key: 'hatch', text: 'Make the snack bar bigger', why: `${why} It serves three people at once instead of one.` }, upgrade(b)));
      return afford(Object.assign({ key: 'snack2', text: 'Build another snack bar', save: 'Save up for another snack bar', why: `${why} A second one shares them out. Put it a few holes away from the first.` }, place('snack')));
    },
    'Long lines for the toilets': (W, n) => afford(Object.assign({ key: 'loo2', text: 'Build more toilets', save: 'Save up for more toilets', why: `People stood in a long line for the toilets ${times(n)}, or gave up.` }, place('toilet'))),
    'Being hungry with nowhere to eat': needs('snack', 'Build a snack bar', n => `People were hungry with nowhere to eat ${times(n)}.`, 'snack'),
    'Being thirsty with nothing to drink': needs('snack', 'Build a snack bar', n => `People were thirsty with nothing to drink ${times(n)}.`, 'snack'),
    'Needing a toilet and not finding one': needs('toilet', 'Build toilets', n => `People needed a toilet and could not find one ${times(n)}.`, 'toilet'),
    'Tired legs and nowhere to sit': needs('bench', 'Put out a bench', n => `People had tired legs and nowhere to sit ${times(n)}.`, 'bench'),
    'Carrying a heavy bag': (W, n) => (has(W, 'trolley') ? null : needs('trolley', 'Build a trolley hire', k => `People grumbled about a heavy bag ${times(k)}.`, 'trolley')(W, n)),
    'Long walks between holes': (W, n) => (has(W, 'buggy') || !open(W, 'buggy') ? null : needs('buggy', 'Build a buggy shed', k => `People grumbled about long walks ${times(k)}. Buggies make them short.`, 'buggy')(W, n)),
    'No paths between the holes': (W, n) => Object.assign({ key: 'path', text: 'Lay some paths', why: `People wished for a path between the holes ${times(n)}. I can join each green to the next tee.` }, GT.pathsLeft(W).n ? { button: 'Join them up', go: () => GT.askPaths() } : paint(SURF.PATH)),
    'Water with no dry way across': (W, n) => Object.assign({ key: 'bridge', text: 'Build a bridge', why: `People had to wade ${times(n)}. A path painted across water makes a bridge.` }, paint(SURF.PATH)),
    'Goose mess and gopher holes': (W, n) => (!GT.hireWhyNot('marshal') && !W.staff.some(s => s.kind === 'marshal') ? Object.assign({ key: 'marshal', text: 'Hire a marshal', why: `People trod in something, or fell down it, ${times(n)}. A marshal keeps animals off.` }, hire('marshal')) : GT.hireWhyNot('green') ? null : Object.assign({ key: 'keeper', text: 'Hire another greenkeeper', why: `People trod in something, or fell down it, ${times(n)}. Greenkeepers clean up.` }, hire('green'))),
    'Balls flying in from the next hole': (W, n) => ({ key: 'fore', text: 'Plant trees between holes', why: `A ball flew in from the next hole ${times(n)}. Trees between them stop most, and tall ones stop nearly all.`, button: 'Plant trees', go: () => GT.tools.open('plants') }),
  };
  GT.CURED = CURES;
  GT.cure = (W, what, n) => (CURES[what] ? CURES[what](W, n) : null);
  // Something that changes when the player has done something about a grumble, so that it can be given time to work.
  const squares = (W, list) => W.s.reduce((a, s) => a + (list.includes(s) ? 1 : 0), 0),
    green = W => W.o.reduce((a, v) => a + (v ? 1 : 0), 0) + squares(W, [SURF.FLOWERS, SURF.WATER]),
    built = (W, ...types) => W.builds.reduce((a, b) => a + (types.includes(b.type) ? 1 + (b.lvl || 0) : 0), 0),
    hands = (W, kind) => W.staff.filter(s => s.kind === kind).length,
    turf = W => `${hands(W, 'green')}.${built(W, 'shed', 'sprink')}.${W.cut}.${W.healed || 0}`,
    shaped = W => `${W.holes.length}.${squares(W, [SURF.SAND, SURF.WATER])}`,
    crowd = W => `${GT.openHoles(W).length}.${hands(W, 'marshal')}.${W.gap || 0}`;
  const DONE = {
    'Holes with nothing to look at': green,
    'Grumpy staff': W => W.staff.filter(s => s.bad === 'grumpy').map(s => `${s.id}${s.zone}`).join(),
    'Dull holes': shaped,
    'Holes that are too hard for them': shaped,
    'Holes that are too easy': shaped,
    'Worn out grass': turf,
    'Fungus on the greens': turf,
    'Greens too fast for them': W => W.cut,
    'Greens too slow for them': W => W.cut,
    'The green fee': W => `${W.fee}.${W.feeEnd}`,
    'The price of the food': W => W.food,
    'The price of a lesson': W => W.lesson,
    'The prices in the shop': W => JSON.stringify((W.shop && W.shop.up) || 0),
    'Nothing they wanted in the shop': W => ((W.shop && W.shop.goods) || []).length,
    'No free bay at the driving range': W => built(W, 'range'),
    'Waiting for the group in front': crowd,
    'Being turned away because the course was full': crowd,
    'Long lines for food and drink': W => built(W, 'snack', 'cafe', 'club'),
    'Long lines for the toilets': W => built(W, 'toilet', 'cafe', 'club'),
    'Being hungry with nowhere to eat': W => built(W, 'snack', 'cafe', 'club'),
    'Being thirsty with nothing to drink': W => built(W, 'snack', 'cafe', 'club', 'fount'),
    'Needing a toilet and not finding one': W => built(W, 'toilet', 'cafe', 'club'),
    'Tired legs and nowhere to sit': W => built(W, 'bench'),
    'Carrying a heavy bag': W => built(W, 'trolley', 'buggy'),
    'Long walks between holes': W => built(W, 'buggy'),
    'No paths between the holes': W => squares(W, [SURF.PATH]),
    'Water with no dry way across': W => squares(W, [SURF.PATH]),
    'Goose mess and gopher holes': W => `${hands(W, 'marshal')}.${hands(W, 'green')}`,
    'Balls flying in from the next hole': green,
  };
  // The grumbles worth acting on now: those made since the player last did something about them, once a day has passed.
  const REST = 1;
  GT.grumbles = function (W) {
    const now = GT.S.day + GT.S.tod / 24,
      week = GT.week ? GT.week() : Math.floor(GT.S.day / GT.WEEK),
      e = W.eased && typeof W.eased === 'object' && W.eased.week === week && W.eased.of && typeof W.eased.of === 'object' ? W.eased : (W.eased = { week, of: {} });
    return GT.moans(W)
      .map(q => {
        if (!DONE[q.what]) return null;
        const sign = String(DONE[q.what](W)),
          was = e.of[q.what];
        if (!was) {
          e.of[q.what] = { sign, n: 0, by: 0, at: -9 };
          return q;
        }
        if (was.sign !== sign) Object.assign(was, { sign, n: q.n, by: q.by, at: now });
        return now - was.at < REST ? null : { what: q.what, n: q.n - was.n, by: q.by - was.by };
      })
      .filter(q => q && q.n > 0 && q.by > 0)
      .sort((a, b) => b.by - a.by);
  };

  /* ---------- the stars ---------- */
  const EXTRAS = ['trolley', 'shop', 'academy', 'crazy', 'school', 'buggy', 'cafe', 'range', 'sims'];
  const biggestMoan = W => {
    for (const q of GT.grumbles(W)) {
      if (q.n < 4) continue;
      const s = GT.cure(W, q.what, q.n);
      if (s) return s;
    }
    return null;
  };
  const STARS = {
    holes: (W, q) => buildHole(W, `${nextStar(W)} needs ${GT.plural(q.need, 'hole')}.`, q.need),
    club(W) {
      const b = W.builds.find(k => k.type === 'club'),
        n = ((b && b.lvl) || 0) + 1,
        T = GT.BUILDS.club;
      if (!b || !T.names[n]) return null;
      const no = !GT.free() && W.stars < T.star[n] ? 'It has to wait for a star.' : '';
      return no ? null : afford(Object.assign({ key: 'club', text: n === 1 ? 'Build a real clubhouse' : `Build the ${lower(T.names[n])}`, save: `Save up for the ${lower(T.names[n])}`, why: `${nextStar(W)} needs it, and it feeds people, sells them drinks and makes room for more members.` }, upgrade(b)));
    },
    grass: (W, q) => grass(W, `${nextStar(W)} needs grass in ${q.need}% condition. Yours is ${q.have}%.`),
    marks: (W, q) => betterHole(W, least(W, h => h.rate.fun), `${nextStar(W)} needs holes worth ${q.need.toFixed(1)} taken together, and yours get ${q.have.toFixed(1)}.`),
    other(W) {
      const type = EXTRAS.filter(t => open(W, t) && !has(W, t)).sort((a, b) => GT.buildCost(a, 0) - GT.buildCost(b, 0))[0];
      return type ? afford(Object.assign({ key: 'extra', text: `Build ${type === 'buggy' || type === 'trolley' || type === 'cafe' || type === 'range' || type === 'school' || type === 'shop' || type === 'academy' ? 'a ' : ''}${lower(GT.BUILDS[type].name)}`, why: `${nextStar(W)} wants more to do here than golf. ${GT.BUILDS[type].line}` }, place(type))) : null;
    },
    event(W) {
      const E = GT.EVENTS.find(e => e.key === GT.starEvent(W));
      return E ? tournament(W, E, `${nextStar(W)} needs one held here.`) : null;
    },
    members(W, q) {
      const full = GT.memberRoom(W) <= W.members.length,
        why = `${nextStar(W)} needs ${q.need} members. You have ${q.have}.`,
        base = { key: 'members', text: `Get ${q.need} members`, have: q.have, need: q.need };
      if (full) {
        const b = STARS.club(W);
        if (b) return Object.assign(b, { why: `${why} There is no room for more until the clubhouse grows.` });
      }
      const fair = GT.duesFair(W);
      if (W.dues > fair * 1.15) return Object.assign(base, { why: `${why} They think ${m(W.dues)} a year is dear.`, button: `Charge ${m(fair)} a year`, go: () => (GT.W.dues = fair) });
      return Object.assign(base, { why: `${why} Visitors who go home happy ask to join, so more happy visitors is the way.` }, tab('members', 'See the members'));
    },
    rep(W, q) {
      const cure = biggestMoan(W),
        why = `${nextStar(W)} needs a reputation of ${q.need}. Yours is ${q.have}. It follows how happy people go home.`;
      return Object.assign({ key: 'rep', text: `Reach a reputation of ${q.need}`, have: q.have, need: q.need, why: cure ? `${why} ${cure.why}` : why }, cure ? { button: cure.saving ? 'How to do it' : cure.button, cost: cure.saving ? 0 : cure.cost, go: cure.saving ? () => GT.askMorag('moans') : cure.go } : { button: 'What do they think?', go: () => GT.askMorag('moans') });
    },
    visitors(W, q) {
      const joy = W.stats.visitors ? (W.stats.happy || 0) / W.stats.visitors : 0,
        n = Math.round((W.usual || 0) * (1 + joy)),
        left = q.need - q.have,
        ad = GT.ADS[W.ads + 1],
        paid = (GT.S.ledger[GT.S.ledger.length - 1] || { cats: {} }).cats.ads || 0, // the last change has had a day to work
        cheap = ad && perDay() > ad.cost * 3 && Math.abs(paid + GT.ADS[W.ads].cost) < 1;
      return Object.assign({ key: 'visitors', text: `Welcome ${GT.commas(q.need)} visitors`, have: q.have, need: q.need, why: `${nextStar(W)} needs ${GT.commas(q.need)} in all, and happy ones count twice. ${n > 4 ? `At about ${n} a day that takes ${GT.plural(Math.ceil(left / n), 'more day')}.` : ''} ${cheap ? 'You can afford some advertising, which brings more.' : 'More holes and a better name bring more.'}` }, cheap ? tab('prices', 'See the advertising') : { button: 'Why don’t more come?', go: () => GT.askMorag('people') });
    },
  };
  function tournament(W, E, why) {
    const name = lower(E.name).replace(/^the /, ''),
      toEvents = button => ({ button, go: () => GT.panels.open('events') });
    if (W.event && W.event.state === 'booked') return Object.assign({ key: 'event', text: `Get ready for the ${lower(W.event.name).replace(/^the /, '')}`, why: `It is on ${GT.DAYS[GT.weekday(W.event.day)]}. Green grass, toilets and food all count.`, waiting: true }, toEvents('See what helps'));
    if (W.event && W.event.state === 'live') return Object.assign({ key: 'event', text: `Watch the ${lower(W.event.name).replace(/^the /, '')}`, why: 'It is on now.' }, toEvents('See the leaderboard'));
    const no = GT.eventWhyNot(W, E.key);
    if (!no) return afford(Object.assign({ key: 'event', text: `Hold a ${name}`, why, cost: E.cost }, toEvents('Pick a day')));
    if (!GT.can(E.cost) && no === 'You cannot afford that yet.') return afford(Object.assign({ key: 'event', text: `Hold a ${name}`, save: `Save up for a ${name}`, why, cost: E.cost }, toEvents('Pick a day')));
    if (GT.openHoles(W).length < E.holes) return buildHole(W, `${why} A ${name} is played over ${GT.plural(E.holes, 'hole')}.`, E.holes);
    if (/grass/.test(no)) return grass(W, `${why} ${no}`);
    return Object.assign({ key: 'event', text: `Hold a ${name}`, why: `${why} ${no}`, waiting: true }, toEvents('See the tournaments'));
  }
  // The world championship, one thing at a time.
  function world(W) {
    const w = W.world || { state: '' },
      see = { button: 'See what they want', go: () => GT.panels.open('events', { tab: 'main' }) },
      stand = (have, need, why) => (open(W, 'tribune') ? afford(Object.assign({ key: 'world', text: 'Build a grandstand', save: 'Save up for a grandstand', why, have, need }, place('tribune'))) : null),
      n = W.builds.filter(b => b.type === 'tribune').length,
      K = GT.WORLD;
    if (w.state === 'won') {
      const q = GT.worldTasks(W).find(t => !t.done && t.key !== 'fast' && (t.key !== 'grass' || w.day - GT.S.day < 8)) || GT.worldTasks(W).find(t => !t.done && (t.key !== 'fast' || GT.byHand(W, 'green')) && w.day - GT.S.day < 4);
      if (!q) return null;
      if (q.key === 'stands') return stand(n, K.ALL, 'The world championship needs eight.');
      if (q.key === 'grass') return grass(W, 'The world is coming to look at it.');
      const by = { loos: ['toilet', 'Build toilets'], food: ['snack', 'Build a snack bar'], beds: ['cabin', 'Build a cabin'] }[q.key];
      if (by) return afford(Object.assign({ key: 'world', text: by[1], why: `For the world championship. ${q.text}` }, place(by[0])));
      if (q.key === 'fast') return { key: 'world', text: 'Cut the greens short', why: 'The best players in the world like them fast.', button: 'Cut them short', go: () => GT.setCut(GT.W, 2) };
      return Object.assign({ key: 'world', text: q.key === 'tv' ? 'Put up the television village' : 'Hire a marshal', why: `For the world championship. ${q.text}` }, see);
    }
    if (w.state || !GT.S.flags.won || GT.S.day < (w.again || 0)) return null;
    const no = GT.worldNeeds(W).find(q => !q.done);
    if (no && no.key === 'stands') return stand(n, K.STANDS, 'You need four before you can ask for the world championship.');
    if (no) return Object.assign({ key: 'world', text: 'Get ready to ask for the world championship', why: no.text, waiting: true }, see);
    return afford(Object.assign({ key: 'world', text: 'Ask for the world championship', save: 'Save up to ask for the world championship', why: 'Everything they want to see is here.', cost: K.ASK }, see));
  }
  // For each thing the next star needs: {key, text, have, need, done, step}. The step is null for what is done.
  GT.starSteps = W => GT.starList(W).map(q => Object.assign({}, q, { step: q.done || !STARS[q.key] ? null : STARS[q.key](W, q) }));

  /* ---------- putting them in order ---------- */
  // Every step has a weight: 100 and over cannot wait, and below 40 is a matter of time.
  GT.nextSteps = function (W) {
    const out = [],
      add = (step, w) => {
        if (!step) return;
        const was = out.find(q => q.key === step.key);
        if (was) was.w = Math.max(was.w, w);
        else out.push(Object.assign({}, step, { w }));
      };
    const S = GT.S,
      n = GT.openHoles(W).length;
    if (!W.holes.length) return [buildHole(W, 'Nobody pays to look at a field.')].filter(Boolean).map(q => Object.assign(q, { w: 200, go: () => GT.tools.open('hole'), button: 'Let’s build one' }));
    const bad = W.holes.find(h => h.wrong) || (!n && W.holes[0]);
    if (bad) add(Object.assign({ key: 'open.' + bad.id, text: bad.wrong ? `Put hole ${number(W, bad)} right` : 'Open a hole', why: bad.wrong ? `Nobody can play it. ${bad.wrong}` : 'Every hole is closed, so nobody can play.' }, seeHole(W, bad)), n ? 105 : 150);
    if (!GT.free() && S.money < 0) add(Object.assign({ key: 'debt', text: 'Get out of the red', why: 'After a week without money the bank takes the keys.' }, S.loan + 10000 <= GT.loanMost() ? { button: `Borrow ${m(10000)}`, go: () => GT.borrow(10000) } : { button: 'How to earn more', go: () => GT.askMorag('money') }), 140);
    if (!keepers(W) && !GT.hireWhyNot('green')) add(grass(W, 'All those feet wear the grass out.'), n && (S.day > 0 || S.tod > 11) ? 98 : 50);
    if (n && n < 3) add(buildHole(W, 'People pay for each hole they play, and one or two get dull.', Math.max(3, (GT.starList(W).find(q => q.key === 'holes') || { need: 3 }).need)), 92);
    if (n >= 3 && !has(W, 'toilet')) add(afford(Object.assign({ key: 'toilet', text: 'Build toilets', save: 'Save up for toilets', why: 'Nobody praises them, but everybody notices when there are none. Put them where the crowd is.' }, place('toilet'))), 90);
    if (n >= 3 && !has(W, 'snack')) add(afford(Object.assign({ key: 'snack', text: 'Build a snack bar', save: 'Save up for a snack bar', why: 'Golfers get hungry on the way round, and they pay for it. Halfway is the best place.' }, place('snack'))), 89);
    const day = perDay();
    if (!GT.free() && S.day > 3 && day < 0) add({ key: 'loss', text: 'Stop losing money', why: `On an ordinary day lately you lose about ${m(Math.round(-day))}, before anything you build.`, button: 'How to earn more', go: () => GT.askMorag('money') }, 86);
    if (S.day > 2 && GT.feeFair(W) > 0 && n > 2) {
      const f = fee(W, 'The price is not right.');
      const off = W.fee / GT.feeFair(W);
      if (f && (off < 0.75 || off > 1.4)) add(Object.assign(f, { why: f.why.replace('The price is not right. ', '') }), 88);
    }
    if (GT.isOpen('cabins') && open(W, 'cabin') && !has(W, 'cabin') && W.holes.length >= 5 && GT.can(GT.buildCost('cabin', 0) * 1.6)) add(Object.assign({ key: 'cabin', text: 'Build a cabin', why: 'Guests stay a night, play on both days and eat at the club. They book weeks ahead, so you know what is coming.' }, place('cabin')), 48);
    if (W.soc && W.soc.ask) {
      const o = GT.societyOffer(W, W.soc.ask);
      add(Object.assign({ key: 'society', text: `Answer ${GT.societyName(W.soc.ask)}`, why: `${o.text} That is ${m(o.sum)}. ${W.soc.ask.by <= S.day ? 'They need to know by this evening.' : 'They need to know by tomorrow evening.'}` }, tab('tees', 'See the offer')), 91);
    }
    if (GT.jobsDone(W)) {
      const L = GT.jobs(W).filter(q => q.done),
        sum = L.reduce((a, q) => a + q.pay, 0);
      add({ key: 'job', text: `Collect ${m(sum)}`, why: `${L.map(q => q.text).join('. ')}: done.`, button: 'Collect it', go: () => GT.collectJobs(GT.W) }, 93);
    }
    if (GT.perks(W).offers.length) {
      const L = GT.perks(W).offers;
      add(Object.assign({ key: 'sponsor', text: 'Choose a sponsor', why: `They pay at once to put their name on a hole for a week: ${m(L[0].pay)} from ${L[0].who}, or ${m(L[1].pay)} from ${L[1].who}, who ask for more.` }, tab('jobs', 'See what they want')), 91);
    }
    if (W.fete && W.fete.ask) {
      const o = GT.partyOffer(W, W.fete.ask);
      add({ key: 'party', text: W.fete.ask.kind === 'charity' ? 'Answer about a charity day' : 'Answer about a wedding', why: `${o.title}. ${o.text}`, button: 'See what they want', go: () => GT.panels.open('events', { tab: 'fetes' }) }, 90);
    }
    // Companies want lunch and somewhere to sit before they ring at all.
    if (W.stars >= 2 && n >= 6 && GT.clubLvl(W) && GT.isOpen('society')) {
      const H = GT.house(W),
        what = !H.food ? 'food' : !H.seat ? 'seat' : '',
        T = what && (what === 'food' ? GT.KITCHEN : GT.SEATING)[1];
      if (T) add(afford({ key: 'house', text: what === 'food' ? 'Put in a proper kitchen' : 'Furnish a dining room', save: what === 'food' ? 'Save up for a proper kitchen' : 'Save up for a dining room', why: `Companies pay well for a day out, but they want ${what === 'food' ? 'a good lunch' : 'somewhere to sit'} first. The other clubs offer one.`, cost: GT.costOf(T.cost), button: `Do it, ${m(GT.costOf(T.cost))}`, go: () => GT.improveHouse(GT.W, what) }), 44);
    }
    if (GT.chalSteps) GT.chalSteps(W, { buildHole, seeHole }, add);
    const F = GT.famousList && W.famous ? GT.famousList(W) : null;
    if (F && F.ask) add({ key: 'villa', text: `Find a spot for ${F.ask.name}`, why: `They want to live beside a fairway${F.ask.sum ? `, and pay ${m(F.ask.sum)} for the land and ${m(GT.villaRent(W))} a day after that` : ''}. A house takes a little off the views near it.`, button: 'Choose a spot', go: () => GT.placeVilla() }, 91);
    if (F && F.due && !F.due.on && !F.due.now.ok) {
      const [what, v] = F.due.how,
        fix = { place: () => place(v), paint: () => paint(v), tab: () => tab(v, 'Have a look'), better: () => upgrade(W.builds.find(b => b.type === v)), plants: () => ({ button: 'Plant some', go: () => GT.tools.open('plants') }), grass: () => { const q = grass(W, ''); return q ? { button: q.button, cost: q.cost, go: q.go } : tab('staff', 'See who does what'); } }[what]();
      add(afford(Object.assign({ key: 'famous', text: `Get ready for ${F.due.name}`, why: `They come on ${GT.DAYS[GT.weekday(F.due.day)]}. ${F.due.want}: ${lower(F.due.now.says)}${F.due.pay ? ` It is worth about ${m(F.due.pay)}, and perhaps a house.` : ''}` }, fix)), 64);
    }
    if (GT.regulars)
      for (const q of GT.regulars(W).filter(p => p.ask)) {
        const s = favour(W, q);
        if (s) add(s, s.saving ? 30 : 45 - Math.min(12, ((s.cost || 0) / Math.max(1, S.money)) * 12));
      }
    if (GT.isOpen('champ') && !(W.event && W.event.state !== 'done') && !GT.eventWhyNot(W, 'champs')) add(tournament(W, GT.EVENTS.find(e => e.key === 'champs'), 'It is time for this year’s. Members love it, and one of them gets their name on the board. You can play as well.'), 47);
    if (W.event && W.event.state !== 'done') add(tournament(W, { key: W.event.key, name: W.event.name }, ''), W.event.state === 'live' ? 96 : 46);
    // Grumbles count by how much they spoil an ordinary visit.
    const people = Math.max(30, (W.week ? W.week.n : 0) + (W.now ? W.now.n : 0));
    for (const q of GT.grumbles(W).slice(0, 6)) {
      const each = q.by / people;
      if (each < 0.5 || q.n < Math.max(5, people * 0.1)) continue;
      const step = GT.cure(W, q.what, q.n);
      if (step) add(step, (step.saving ? 34 : 52) + clamp(each, 0, 6) * 5);
    }
    const left = GT.starSteps(W).filter(q => q.step);
    for (const q of left) {
      const s = q.step,
        far = clamp(q.have / q.need, 0, 1),
        slow = q.key === 'visitors' || q.key === 'members' || q.key === 'rep';
      add(s, s.waiting ? 44 : slow ? 38 - far * 8 : s.saving ? 58 - clamp(s.cost / Math.max(1, S.money + 1), 0, 20) * 0.4 : 74 - (s.cost ? clamp(s.cost / Math.max(1, GT.free() ? 1e9 : S.money), 0, 1) * 8 : 4));
    }
    if (GT.worldShown) add(world(W), 78);
    // Another course, once the first runs by itself: nine holes and three stars.
    if (GT.nextLot && !GT.free() && S.sites.length === 1 && W.stars >= 3 && n >= 9) {
      const q = GT.nextLot(W);
      if (q) add(afford({ key: 'second', text: 'Open a second course', save: 'Save up for a second course', why: `There is land for sale near ${GT.county(W).towns[q.town].name}. This course goes on earning with a manager, and you can see both on the big map.`, cost: GT.lotPrice(W, q), button: 'Show me the land', go: () => GT.panels.open('county', { sel: 'p' + q.k }) }), n >= 18 ? 72 : 48);
    }
    if (W.stars >= 5 && !S.flags.won) add(tournament(W, GT.EVENTS.find(e => e.key === 'major'), 'It is the only thing left to do.'), 80);
    if (!GT.free()) for (const q of GT.goals(W)) add({ key: 'goal.' + q.key, text: q.text, why: `${q.show} It is worth ${m(q.gift)}.`, have: q.have, need: q.need, cash: /\$|£|€/.test(q.text), button: 'See the goals', go: () => GT.panels.open('club', { tab: 'jobs' }) }, 12);
    out.sort((a, b) => b.w - a.w);
    // What was at the top a moment ago stays there until something else matters a good deal more, or it is done.
    const at = out.findIndex(q => q.key === S.flags.next);
    if (at > 0 && out[0].w - out[at].w < 9) out.unshift(...out.splice(at, 1));
    return out;
  };

  /* ---------- questions for Morag ---------- */
  const say = (text, steps) => ({ text, steps: (steps || []).filter(Boolean) });
  const QUESTIONS = {
    money: {
      ask: 'How do I make more money?',
      answer(W) {
        const L = GT.S.ledger.slice(-3),
          n = GT.openHoles(W).length,
          day = {},
          steps = [];
        if (!n || !L.length) return say('Ask me again after a day or two of golf. We have nothing to count yet.');
        for (const d of L) for (const k in d.cats) if (!['build', 'land', 'loan', 'other', 'prize'].includes(k)) day[k] = (day[k] || 0) + d.cats[k] / L.length;
        const inn = Object.keys(day).filter(k => day[k] > 0).sort((a, b) => day[b] - day[a]),
          out = Object.keys(day).filter(k => day[k] < 0).sort((a, b) => day[a] - day[b]),
          name = k => lower(GT.CATS[k]);
        let t = `On an ordinary day lately, most of the money comes from ${name(inn[0])}, about ${m(Math.round(day[inn[0]]))}${inn[1] ? `, then ${name(inn[1])}, ${m(Math.round(day[inn[1]]))}` : ''}. ${out.length ? `The biggest cost is ${name(out[0])}, ${m(Math.round(-day[out[0]]))}.` : ''}`;
        const f = fee(W, '');
        if (f) steps.push(Object.assign(f, { why: f.why.trim() }));
        if (day.fees > 0) t += ` Each hole takes about ${m(Math.round(day.fees / n))} a day in green fees.`;
        if (GT.greenPower(W) > n * 2 && keepers(W) > 1) t += ` We have more greenkeepers than ${GT.plural(n, 'hole')} can use.`;
        if (!has(W, 'snack')) steps.push(afford(Object.assign({ key: 'snack', text: 'Build a snack bar', why: 'Golfers eat and drink all the way round if you let them.' }, place('snack'))));
        steps.push(buildHole(W, 'People pay for each hole they play.'));
        const extra = EXTRAS.filter(k => open(W, k) && !has(W, k)).sort((a, b) => GT.buildCost(a, 0) - GT.buildCost(b, 0))[0];
        if (extra) steps.push(afford(Object.assign({ key: 'extra', text: `Build: ${lower(GT.BUILDS[extra].name)}`, why: GT.BUILDS[extra].line }, place(extra))));
        return say(t, steps.slice(0, 3));
      },
    },
    people: {
      ask: 'Why don’t more people come?',
      answer(W) {
        if (!GT.openHoles(W).length) return say('There’s nothing to play. That does put people off.', [buildHole(W, 'Nobody pays to look at a field.')]);
        const down = GT.demandWhy(W).filter(q => !q.up).slice(0, 3),
          no = GT.teeWeek(W).slice(0, 3).reduce((a, d) => a + Math.round(d.no), 0),
          steps = [];
        let t = down.length ? `Three things at most, and I’ll be blunt. ${down.map(q => q.text).join(' ')}` : 'Nothing is keeping them away that I can see. They come as fast as the word spreads.';
        if (down.length < 3) t = t.replace('Three things at most, and I’ll be blunt. ', '');
        if (no > 6) t += ` And ${GT.plural(no, 'person', 'people')} rang to play these next days when I had no time free.`;
        if (no > 6) steps.push(buildHole(W, 'There are more people than tee times.'));
        steps.push(fee(W, ''), biggestMoan(W));
        const ad = GT.ADS[W.ads + 1];
        if (ad && no <= 6 && perDay() > ad.cost * 3) steps.push(Object.assign({ key: 'ads', text: `Advertise: ${lower(ad.name)}`, why: ad.line }, tab('prices', 'See the advertising')));
        return say(t, steps.filter(Boolean).slice(0, 3));
      },
    },
    moans: {
      ask: 'What do people grumble about?',
      answer(W) {
        const L = GT.moans(W).filter(q => q.n > 1).slice(0, 3);
        if (!L.length) return say('Nothing worth repeating this week. I’d enjoy it while it lasts.');
        return say(`This week, mostly: ${L.map(q => `${lower(q.what)} (${times(q.n)})`).join(', ')}.`, L.map(q => GT.cure(W, q.what, q.n)));
      },
    },
    holes: {
      ask: 'Which hole needs work?',
      answer(W) {
        const h = least(W, q => q.rate.fun);
        if (!h) return say('You have no hole open yet.', [buildHole(W, 'Nobody pays to look at a field.')]);
        const best = least(W, q => -q.rate.fun);
        return say(`Hole ${number(W, h)}, ${GT.safe(h.name)}. It gets ${h.rate.fun.toFixed(1)} out of 10. ${GT.holeAdvice(h)}${best !== h ? ` Your best is hole ${number(W, best)}, with ${best.rate.fun.toFixed(1)}.` : ''}`, [Object.assign({ key: 'see', text: `Hole ${number(W, h)}`, why: 'Its page shows all its marks.' }, seeHole(W, h))]);
      },
    },
    spot: {
      ask: 'Where should the next hole go?',
      answer(W) {
        if (W.holes.length >= GT.MAX_HOLES) return say('Nowhere. Eighteen is a full course.');
        const s = buildHole(W, 'It is about the prettiest place we own that is still free, and a short walk from the last green.');
        return say(s && s.key === 'land' ? 'Nowhere on our own land. Every good spot is taken.' : 'I walked about this morning with a flag and a flask, and I found a spot.', [s && s.saving ? Object.assign({}, s, { button: 'Show me anyway', go: s.then }) : s]);
      },
    },
    members: {
      ask: 'How do I get members?',
      answer(W) {
        if (!GT.memberRoom(W)) return say('They’ll ask to join once we have two stars. Nobody pays by the year for a shed.');
        const fair = GT.duesFair(W);
        return say(`We have ${GT.plural(W.members.length, 'member')} and room for ${GT.memberRoom(W)}. A visitor who goes home happy may ask to join. ${W.dues > fair * 1.15 ? `They think ${m(W.dues)} a year is dear, though. About ${m(fair)} would be fair.` : `The ${m(W.dues)} a year we ask is no trouble to them.`}`, [biggestMoan(W), Object.assign({ key: 'members', text: 'Who they are', why: 'Everyone who has joined, and how they feel.' }, tab('members', 'See the members'))]);
      },
    },
  };
  GT.QUESTIONS = Object.keys(QUESTIONS).map(k => ({ key: k, ask: QUESTIONS[k].ask }));
  GT.morag = (W, key) => (QUESTIONS[key] ? QUESTIONS[key].answer(W) : null);
  GT.askMorag = key => GT.panels.open('next', { ask: key });
})();
