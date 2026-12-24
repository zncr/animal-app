/* The challenge courses on the page: the list with medals on the title screen, how the one being played stands, and the window at the end. */
(function () {
  'use strict';
  const GT = globalThis.GT,
    P = GT.panels,
    safe = GT.safe,
    icon = GT.icon,
    beep = k => GT.sound && GT.sound.ui && GT.sound.ui(k),
    days = n => GT.plural(n, 'day');
  const medal = (k, big) => `<i class="medal m${k}${big ? ' big' : ''}" role="img" aria-label="${k ? GT.MEDALS[k] + ' medal' : 'No medal yet'}"></i>`;
  // What each medal asks for.
  const table = q => `<div class="medals">${[3, 2, 1].map(k => `<span>${medal(k)}<b>${GT.MEDALS[k]}</b><small>${days(q.days[3 - k])}</small></span>`).join('')}</div>`;

  function start(key) {
    const s = GT.settings || {};
    GT.lock = 0;
    GT.follow = null;
    GT.shut();
    const old = GT.S && GT.S.club;
    if (!GT.startChallenge(key, { me: s.me, club: s.club || (GT.S && !GT.S.demo ? old : undefined) })) return;
    GT.menu.hide();
    GT.begin(true);
    beep('star');
    const q = GT.chal(GT.S);
    GT.moment(
      `<header><h2>${safe(q.name)}</h2></header><div class="body"><p class="lead">${safe(q.line)}</p><p><b>Your goal:</b> ${safe(GT.goalText(q).replace(/^./, c => c.toLowerCase()))}.</p>${table(q)}<p class="dim">${safe(q.tip)}</p></div><div class="foot stack"><button class="main" data-x>Start the clock</button></div>`,
    );
  }
  GT.playChallenge = start;

  GT.menu.challenges = function () {
    const L = GT.CHALLENGES,
      got = L.filter(q => GT.medalOf(q.key)).length;
    GT.modal(
      `<header><h2>Challenges</h2><button data-x aria-label="Close">${icon('close')}</button></header><div class="body"><p class="lead">Short games, each on its own land with one thing to do. The quicker you are, the better the medal.</p>${got ? `<p class="dim">You have medals from ${got} of ${L.length}.</p>` : ''}${GT.saves && GT.saves.full() ? `<p class="bad">You already have ${GT.saves.MAX} clubs saved. A challenge will not be kept when you close the game, unless you delete one first. Medals always count.</p>` : ''}
      <div class="chals">${L.map(q => { const k = GT.medalOf(q.key), d = k && GT.settings.medals[q.key].d; return `<div>${medal(k, true)}<div class="grow"><b>${safe(q.name)}</b><p>${safe(q.line)}</p><p><b>${safe(GT.goalText(q))}.</b></p><small>${GT.BIOMES[q.biome].name}${q.diff === 0 ? ', easy' : q.diff === 2 ? ', hard' : ''}. ${k === 3 ? `Gold, in ${days(d)}.` : `Gold in ${days(q.days[0])}, bronze in ${q.days[2]}.${k ? ` Your best: ${days(d)}.` : ''}`}</small></div><button class="small ${k === 3 ? '' : 'main'}" data-chal="${q.key}">${k ? 'Again' : 'Play'}</button></div>`; }).join('')}</div></div>`,
      box => box.addEventListener('click', e => { const b = e.target.closest('[data-chal]'); if (b) start(b.dataset.chal); }),
      'wide',
    ); // prettier-ignore
  };

  /* ---------- while it is played ---------- */
  // One line for the strip at the top of the screen.
  P.chalLine = function () {
    const N = GT.chalNow();
    if (!N || N.over) return '';
    const left = N.until - N.day;
    return `${medal(N.next)}${GT.chalSays(N)}, ${left > 0 ? `${days(left)} left` : 'last day'}`;
  };
  // The card on the page behind the strip, and on the front page of the club.
  P.chalCard = function () {
    const N = GT.chalNow();
    if (!N || N.over) return '';
    const left = N.until - N.day;
    return `<section class="chalnow"><h3>${safe(N.q.name)}</h3><p><b>${safe(GT.goalText(N.q))}.</b></p><span class="meter"><i style="width:${GT.clamp((N.have / N.need) * 100, 0, 100).toFixed(0)}%"></i></span><small class="num">${GT.chalSays(N)} so far</small><p class="dim">Day ${N.day}. ${left > 0 ? `Another ${days(left)}` : 'Today is the last day'} for ${GT.MEDALS[N.next].toLowerCase()}.</p></section>`;
  };

  /* ---------- the end of it ---------- */
  GT.on('challenge', ({ q, medal: k, day }) => {
    if (GT.S.demo) return;
    const S = GT.S,
      better = k && k < 3 ? `Gold takes ${days(q.days[0])}.` : '';
    setTimeout(() => {
      if (GT.S !== S) return;
      beep(k ? 'star' : 'no');
      GT.moment(
        `<header><h2>${k ? 'Done it!' : 'Time is up'}</h2></header><div class="body ending">${medal(k, true)}<p class="lead">${k ? `${GT.MEDALS[k]} medal for ${safe(q.name)}, in ${days(day)}.` : `${safe(q.name)} needed to be done in ${days(q.days[2])}.`}</p>${better || !k ? `<p>${better || 'Nobody has to know. Have another go, or stay and run the place for fun.'}</p>` : ''}<p class="dim">If you keep the club, it goes on as an ordinary career. If you hand back the keys, this course is gone.</p></div>
        <div class="foot stack">${k ? '<button class="main" data-do="list">Hand back the keys, more challenges</button><button data-do="keep">Keep this club</button>' : '<button class="main" data-do="again">Hand it back and try again</button><button data-do="list">Hand it back, other challenges</button><button data-do="keep">Keep this club</button>'}</div>`,
        box => {
          for (const b of box.querySelectorAll('[data-do]'))
            b.onclick = async () => {
              const what = b.dataset.do;
              GT.shut();
              if (what === 'keep') return;
              const id = S.id;
              S.demo = true; // it is not saved again on the way out
              if (GT.saves) await GT.saves.drop(id);
              if (what === 'again') return start(q.key);
              GT.S = null;
              await GT.menu.show();
              GT.menu.challenges();
            };
        },
      );
    }, 600);
  });
})();
