/* The tab Rivals under Events: the match that is on or coming, the league table, what would gain points, and the four clubs with their
 * owners (rivals.js). It borrows the pieces that all panels are made of from panels.js. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    { V, A, m, btn, seg, mug, inDays, beep, oops } = P.parts;
  let crests = [], // badges to paint once the markup is there
    invite = null, // {i, home}: the club the player is about to ask for a match
    picks = null; // ids of members while the player is choosing a team
  const crest = (look, size) => `<canvas class="crest1" data-crest="${crests.push(look) - 1}" width="${size * 2}" height="${size * 2}" style="width:${size}px;height:${size}px"></canvas>`;
  const upper = s => s[0].toUpperCase() + s.slice(1);
  const dayName = d => GT.DAYS[GT.weekday(d)];
  const ofYear = d => ['spring', 'summer', 'autumn', 'winter'][GT.season(d)];
  const letter = (c, words) => `<div class="says"><p>${safe(words)}<small class="by">${safe(c.who)}, ${safe(c.name)}</small></p></div>`;
  const hcp = v => `Handicap ${GT.hcpText(v)}`;

  /* ---------- the match ---------- */
  // How one pair stands, from the player's side.
  function pairText(M, p) {
    const s = GT.matchStand(M, p),
      cls = s.up > 0 ? 'up' : s.up < 0 ? 'down' : '';
    if (!s.thru) return ['', 'Not out yet'];
    if (s.over) return [cls, GT.pairEnded({ v: Math.sign(s.up), by: Math.abs(s.up), text: s.text })];
    return [cls, `${s.up ? `${Math.abs(s.up)} ${s.up > 0 ? 'up' : 'down'}` : 'Level'} after ${s.thru}`];
  }
  const pairs = rows => `<table class="pairs"><thead><tr><th>Yours</th><th>Theirs</th><th class="n">Score</th></tr></thead><tbody>${rows.map(q => `<tr><td>${safe(q.a)}</td><td>${safe(q.b)}</td><td class="n"><b class="${q.cls}">${q.text}</b></td></tr>`).join('')}</tbody></table>`;
  function teamList(W, M) {
    if (!picks) {
      const L = M.team.map(id => W.members.find(q => q.id === id)).filter(Boolean);
      return `<div class="list">${L.map(q => `<div>${mug(q.look, 36)}<span class="grow"><b>${safe(q.name)}</b><small>${hcp(GT.hcpOf(q.skill))}</small></span>${GT.face(q.mood)}</div>`).join('')}</div>
      <div class="wrap">${btn('rvpick', '', 'Change the team', 'small')}${btn('rvoff', '', 'Call it off', 'small plain bad')}</div>`;
    }
    const all = GT.teamFor(W, 999),
      L = all.filter(q => M.team.includes(q.id)).concat(all.filter(q => !M.team.includes(q.id))).slice(0, 40),
      n = picks.size;
    return `<p class="dim">Tap to choose four, five or six. Cheerful people play a little better, and unhappy ones enjoy being asked.</p>
      <div class="list">${L.map(q => `<button data-act="rvtap" data-v="${safe(q.id)}" aria-pressed="${picks.has(q.id)}">${mug(q.look, 36)}<span class="grow"><b>${safe(q.name)}</b><small>${hcp(GT.hcpOf(q.skill))}</small></span>${GT.face(q.mood)}${picks.has(q.id) ? GT.icon('check') : '<i class="box1"></i>'}</button>`).join('')}</div>
      <div class="wrap stay">${btn('rvteam', '', `Send these ${n}`, 'main', n < 4 || n > 6)}${btn('rvback', '', 'Leave it', 'plain')}</div>`;
  }
  function matchCard(W, R) {
    const M = R.match;
    if (!M) return '';
    const c = R.clubs[M.i - 1],
      name = safe(c.name),
      where = M.home ? 'here' : 'at their place';
    if (M.state === 'asked')
      return `<section><h3>${name} would like a match</h3>${letter(c, GT.rivalSays(c, 'invite'))}<p>${dayName(M.day)}, ${inDays(M.day)}, ${where}.${M.home ? ' A few tee times will be kept for it.' : ''} You play for ${GT.rivalCup(c)}.</p>
      <div class="wrap">${btn('rvyes', '', 'Play them', 'main')}${btn('rvno', '', 'Not this time', 'plain')}</div></section>`;
    if (M.state === 'live') {
      const rows = M.pairs.map(p => {
        const [cls, text] = pairText(M, p);
        return { a: p.an, b: p.b, cls, text };
      });
      return `<section><h3>You are playing ${name} today</h3><p>${M.home ? `Everybody plays ${GT.plural(M.k[0].k.length, 'hole')}. The first group ${GT.S.tod < GT.teeTod(M.k[0].t) ? 'goes' : 'went'} out at ${GT.clockText(GT.teeTod(M.k[0].t))}.` : `Your team is over there, playing ${GT.plural(M.par.length, 'hole')}. They ring now and then, and are back by six.`}</p>${pairs(rows)}${M.home ? `<div class="wrap" style="margin-top:10px">${btn('rvwatch', '', 'Watch them', 'small')}</div>` : ''}</section>`;
    }
    const f = GT.forecast && M.day > GT.S.day ? GT.forecast(M.day - GT.S.day + 1).find(q => q.day === M.day) : null;
    return `<section><h3>Match with ${name}, ${inDays(M.day)}</h3><p>${dayName(M.day)}, ${where}. ${M.home ? `The first group goes out at ${GT.clockText(GT.teeTod(M.k[0].t))}, and everybody plays ${GT.plural(M.k[0].k.length, 'hole')}. ` : ''}Each of yours plays one of theirs, and whoever wins more holes wins the pair. The better player gives the other a shot on the hardest holes.</p>${f ? `<p class="dim">Forecast: ${safe(f.text)}</p>` : ''}
      <h3 style="margin-top:12px">Your team</h3>${teamList(W, M)}</section>`;
  }
  const outcome = q => (q.us > q.them ? 'You beat' : q.us < q.them ? 'You lost to' : 'You drew with');
  const scoreText = q => `${GT.halfText(Math.max(q.us, q.them))} to ${GT.halfText(Math.min(q.us, q.them))}`;
  function played(R, q) {
    const c = R.clubs[q.i - 1];
    return `<p>${safe(q.text)}${q.cup ? ' ' + safe(q.cup) : ''}</p>${letter(c, q.says)}${pairs(q.pairs.map(p => ({ a: p.a, b: p.b, cls: p.v > 0 ? 'up' : p.v < 0 ? 'down' : '', text: safe(GT.pairEnded(p)) })))}`;
  }
  const past = (R, q) => `<details><summary>${outcome(q)} ${safe(R.clubs[q.i - 1].name)}, ${scoreText(q)}</summary><p class="dim"><small>${GT.dateText(q.day)}, ${q.home ? 'at home' : 'away'}, over ${GT.plural(q.holes, 'hole')}</small></p>${played(R, q)}</details>`;

  /* ---------- the league ---------- */
  function league(W, R) {
    const rows = GT.rivalTable(W),
      week = GT.season() + 1,
      left = GT.YEAR - (GT.S.day % GT.YEAR),
      moved = q => (!q.was ? '' : q.was === q.place ? 'As last week' : `${q.was > q.place ? 'Up' : 'Down'} from ${GT.placeWord(q.was)}`),
      advice = GT.rivalAdvice(W),
      things = GT.rivalCompare(W),
      me = rows.find(q => !q.i),
      show = (key, v) => (key === 'grass' ? `${v}%` : Math.round(v).toLocaleString('en-US'));
    return `<section><h3>The league, year ${GT.year()}</h3>
      <table class="league"><thead><tr><th></th><th>Club</th><th class="n">This ${ofYear()}</th><th class="n">Year</th></tr></thead><tbody>${rows.map(q => `<tr class="${q.i ? '' : 'me'}"><td class="n">${q.place}</td><td><span class="who">${crest(q.look, 30)}<span><b>${safe(q.name)}</b><small class="${q.was && q.was !== q.place ? (q.was > q.place ? 'up' : 'down') : 'dim'}">${moved(q)}</small></span></span></td><td class="n">${q.season}</td><td class="n"><b>${q.year}</b></td></tr>`).join('')}</tbody></table>
      <p class="dim"><small>Season ${week} of 4. The cup is decided ${left === 1 ? 'tonight' : `in ${left} days`}.${GT.free() ? '' : ` The first three win ${GT.LEAGUE_PRIZE.map(v => m(v)).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`}</small></p></section>
      <section><h3>What would gain most</h3>${advice.slice(0, 2).map(t => `<div class="need">${GT.icon('target')}<span>${safe(t)}</span></div>`).join('')}${!R.match && !GT.matchWhyNot(W, 1, false) ? `<div class="wrap" style="margin-top:8px">${btn('rvclubs', '', 'Choose a club to play', 'small')}</div>` : ''}</section>
      <details class="fold"><summary><span>Where your points come from</span></summary>
      <table><thead><tr><th>This ${ofYear()}</th><th class="n">You</th><th class="n">Best</th><th class="n">Points</th></tr></thead><tbody>${things.map(q => `<tr><td>${q.name}</td><td class="n">${show(q.key, q.mine)}</td><td class="n">${q.who ? show(q.key, q.best) : 'You'}</td><td class="n"><b>${q.pts}</b></td></tr>`).join('')}<tr><td>Match</td><td class="n" colspan="2">${me.mp === null ? 'Not played yet' : me.mp ? (me.mp === GT.LEAGUE_WIN ? 'Won' : 'Drawn') : 'Lost'}</td><td class="n"><b>${me.parts.match}</b></td></tr></tbody></table>
      <details><summary>How the points work</summary><p>In each of the three, the best of the five clubs gets 4 points, the next 3, then 2, then 1, and the last gets none. A match won is ${GT.LEAGUE_WIN} points and a draw is 1. Points are counted on Sunday night, and four seasons make a year.</p><p style="margin-top:6px"><b>Happy visitors</b> are people who go home with a smile this week. <b>Grass</b> is the state of the whole course. <b>Best nine holes</b> adds up the marks of your nine best holes, so more holes help until you have nine.</p></details></details>`;
  }

  /* ---------- the clubs ---------- */
  function club(W, R, c, i) {
    const why = GT.matchWhyNot(W, i, false),
      [won, lost, drawn] = c.score,
      n = won + lost + drawn,
      hap = GT.rivalWeek(c),
      near = c.work && c.work.holes ? `Building ${c.work.holes === 1 ? 'a new hole' : GT.plural(c.work.holes, 'new hole')}.` : c.work && c.work.what ? `Building ${c.work.what}.` : '';
    let ask = '';
    if (invite && invite.i === i && !why) {
      const no = invite.home ? GT.matchWhyNot(W, i, true) : null;
      ask = `<div class="ask"><div class="wrap">${seg('rvwhere', [['1', 'Here'], ['', 'At theirs']], invite.home ? '1' : '')}${btn('rvinvite', i, 'Never mind', 'small plain')}</div>${no ? `<p class="warn"><small>${no}</small></p>` : `<p class="dim"><small>${invite.home ? 'They come to you and play on your course among the visitors.' : 'Your team goes there for the day.'} Which day?</small></p><div class="wrap">${GT.matchDays(W).slice(0, 6).map(d => btn('rvday', d, `${dayName(d).slice(0, 3)}, in ${d - GT.S.day} days`, 'small', invite.home && !GT.matchRoom(W, i, d))).join('')}</div>${invite.home && GT.matchDays(W).slice(0, 6).some(d => !GT.matchRoom(W, i, d)) ? '<p class="dim"><small>On the other days all your tee times are taken.</small></p>' : ''}`}</div>`;
    } else if (!why) ask = `<div class="wrap">${btn('rvinvite', i, 'Invite them to a match', 'small')}</div>`;
    return `<details class="rival" ${invite && invite.i === i ? 'open' : ''}><summary class="top">${crest(c, 46)}<div class="grow"><h3>${safe(c.name)}</h3><span class="starrow" role="img" aria-label="${GT.plural(c.stars, 'star')}">${GT.starRow(c.stars)}</span><small>${GT.plural(c.holes, 'hole')}, ${m(c.fee)} a hole, ${Math.round(c.full * 100)}% full today</small></div></summary>
      <div class="top">${mug(c.look, 44)}${c.look2 ? mug(c.look2, 44) : ''}<div class="grow"><b>${safe(c.who)}</b><small>${safe(GT.rivalAbout(c))}</small></div></div>
      <div class="bars"><div><span>Reputation</span><span class="meter"><i style="background:var(--teal);width:${c.rep.toFixed(0)}%"></i></span><span class="num">${Math.round(c.rep)}</span></div></div>
      ${hap ? `<p><b>This week:</b> ${safe(hap)}</p>` : ''}${near ? `<p class="dim">${upper(near)}</p>` : ''}
      <p class="dim">${n ? `You have won ${won} and lost ${lost}${drawn ? `, with ${drawn} drawn` : ''}. ${c.ours ? `You hold ${GT.rivalCup(c)}.` : `They hold ${GT.rivalCup(c)}.`}` : `You have not played them yet. They hold ${GT.rivalCup(c)}.`}</p>${ask}</details>`;
  }

  V.events.title = () => 'Events';
  V.events.tabs = () => [['main', 'Tournaments'], ...(GT.isOpen('rivals') ? [['rivals', 'Rival clubs']] : [])];
  V.events.rivals = function () {
    crests = [];
    const W = GT.W,
      R = GT.rivals(W),
      why = R.match ? '' : GT.matchWhyNot(W, 1, false),
      last = R.past[0],
      new1 = last && GT.S.day - last.day < 3 && !R.match ? last : null,
      old = R.past.filter(q => q !== new1);
    if (!R.match || R.match.state !== 'booked') picks = null;
    return `${matchCard(W, R)}${new1 ? `<section><h3>${outcome(new1)} ${safe(R.clubs[new1.i - 1].name)}, ${scoreText(new1)}</h3>${played(R, new1)}</section>` : ''}
      ${league(W, R)}
      ${R.log.length || R.letters.length ? `<section><h3>From the neighbours</h3>${R.letters.slice(0, 1).map(q => letter(R.clubs[q.i - 1], q.text)).join('')}${R.log.slice(0, 4).map(q => `<div class="need"><b class="dim">${dayName(q.day).slice(0, 3)}</b><span>${safe(q.text)}</span></div>`).join('')}</section>` : ''}
      ${why ? `<p class="dim">${why}</p>` : ''}
      <section><h3>The four clubs</h3><p class="dim">Tap one to see how you stand with them, or to ask for a match.</p></section>${R.clubs.map((c, k) => club(W, R, c, k + 1)).join('')}
      ${old.length ? `<section><h3>Matches so far</h3>${old.map(q => past(R, q)).join('')}</section>` : ''}`;
  };
  V.events.after = el => {
    for (const c of el.querySelectorAll('canvas[data-crest]')) {
      const g = c.getContext('2d');
      g.save();
      g.translate(c.width / 2, c.height / 2);
      GT.drawBadge(g, crests[+c.dataset.crest], c.width * 0.96);
      g.restore();
    }
  };

  /* ---------- the buttons ---------- */
  // Visitors who gave up their tee times for a match at home.
  function rung(r) {
    const n = r.moved + r.gone;
    if (n) GT.note(`${GT.plural(n, 'group')} of visitors had booked then. ${!r.gone ? 'They will come on another day.' : r.moved ? `${r.moved} will come on another day and ${r.gone} will not.` : 'They could not find another day.'}`, 'info');
  }
  Object.assign(A, {
    league: () => P.open('events', { tab: 'rivals' }),
    rvyes() {
      const r = GT.answerMatch(GT.W, true);
      if (!r.ok) return oops(r.why);
      beep('star');
      if (r.away) GT.note('There was no room for it here that day, so you go to them.', 'info');
      else rung(r);
    },
    rvno: () => GT.answerMatch(GT.W, false),
    rvinvite(v) {
      invite = invite && invite.i === +v ? null : { i: +v, home: GT.openHoles(GT.W).length >= 3 };
    },
    rvwhere: v => invite && (invite.home = !!v),
    rvday(v) {
      const c = GT.rivals(GT.W).clubs[invite.i - 1],
        r = GT.bookMatch(GT.W, invite.i, invite.home, +v);
      if (!r.ok) return oops(r.why);
      beep('star');
      invite = null;
      GT.note(`${c.who}: “${r.says}”`, 'good');
      rung(r);
      const b = document.querySelector('#panel .body');
      if (b) b.scrollTop = 0; // the match and the team are at the top
    },
    rvclubs() {
      const b = document.querySelector('#panel .body'),
        q = b && b.querySelector('.rival');
      if (q) b.scrollTo({ top: q.offsetTop - b.offsetTop - 4, behavior: 'smooth' });
    },
    rvpick: () => (picks = new Set(GT.rivals(GT.W).match.team)),
    rvback: () => (picks = null),
    rvtap(v) {
      const q = GT.W.members.find(x => String(x.id) === v);
      if (!picks || !q) return;
      if (picks.has(q.id)) picks.delete(q.id);
      else if (picks.size >= 6) oops('Six is the most in a team. Leave somebody out first.');
      else picks.add(q.id);
    },
    rvteam() {
      const r = GT.matchTeam(GT.W, [...picks]);
      if (!r.ok) return oops(r.why);
      picks = null;
      beep('star');
    },
    rvoff() {
      const c = GT.rivals(GT.W).clubs[GT.rivals(GT.W).match.i - 1];
      GT.ask('Call the match off?', `${c.name} will understand. You can ask them again another day.`, 'Call it off', () => {
        const r = GT.dropMatch(GT.W);
        if (!r.ok) oops(r.why);
        P.refresh();
      });
    },
    rvwatch() {
      const g = GT.matchPerson(GT.W);
      if (!g) return oops('None of them is out on the course at the moment.');
      P.close();
      GT.follow = g;
      GT.look(g.x, g.y, Math.max(1, GT.view.z), 500);
    },
  });
  GT.on('enter', () => {
    invite = picks = null;
  });
})();
