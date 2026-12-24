/* What the club has got round to. A new club is only golf; the rest arrives one thing at a time as the club grows, each with a word
 * from Morag. GT.isOpen(key) says whether it is here yet. Sandbox games, and games begun before this, have everything. */
(function () {
  'use strict';
  const GT = globalThis.GT;
  const holes = W => GT.openHoles(W).length;
  const page = (name, tab, button) => ({ button, go: () => GT.panels.open(name, { tab }) });
  // In the order they come. when: what the club needs first. text: what Morag says. A thing without text arrives quietly.
  const STAGES = (GT.STAGES = [
    { key: 'pals', name: 'Regulars', when: W => holes(W) >= 3, need: '3 holes', text: 'Some of these faces are coming back. If one of them asks you for something, it is worth doing. They remember.' },
    { key: 'daily', name: 'Hole of the day', when: W => holes(W) >= 5, need: '5 holes', text: 'There is a <b>hole of the day</b> under Play. One go, a new hole every day, and nobody here has to rake it.', ...page('play', 'go', 'Show me') },
    { key: 'county', name: 'The county map', when: W => holes(W) >= 5, need: '5 holes', text: 'I have pinned up a <b>map of the county</b>. It shows the towns, the other clubs, and how far people drive to play here. Look after the place and the towns will grow.', button: 'Show me', go: () => GT.panels.open('county') },
    { key: 'members', name: 'Members', when: W => W.stars >= 2, need: '2 stars', text: 'Two stars! People are asking to <b>join</b>. Members pay by the year and play for nothing, and they have opinions.', ...page('club', 'members', 'Show me') },
    { key: 'pros', name: 'Golf pros', when: W => W.stars >= 2, need: '2 stars', text: 'We can afford a <b>golf pro</b> now, or be seen to. They give lessons and bring people in.', ...page('club', 'pros', 'Who is there?') },
    { key: 'society', name: 'Society days', when: W => W.stars >= 2 && holes(W) >= 5, need: '2 stars', text: 'Groups will start to ring and ask for a morning here. <b>Societies</b>, they call themselves. Good money, loud jumpers. Companies pay even more, once the clubhouse has a kitchen and a dining room. You can always say no.' },
    { key: 'famous', name: 'Famous visitors', when: W => W.stars >= 2 && holes(W) >= 6, need: '2 stars and 6 holes', text: 'Word is getting round. <b>Famous people</b> will want a game here, and each has something they are fussy about. Get it right and they pay well. They may even want to live here.', ...page('club', 'famous', 'Who are they?') },
    { key: 'marks', name: 'Landmarks', when: W => W.stars >= 2 && holes(W) >= 7, need: '7 holes', text: 'Something odd and enormous beside a hole gets it talked about. You will find <b>landmarks</b> under Build, then Buildings.', button: 'Show me', go: () => { GT.tools.open('house'); GT.tools.act('group', 'marks'); } },
    { key: 'rivals', name: 'Rival clubs', when: W => W.stars >= 2 && W.members.length >= 4, need: '4 members', text: 'The four clubs down the road have noticed us. There is a <b>league</b>, and they will want a match.', ...page('events', 'rivals', 'Who are they?') },
    { key: 'ranks', name: 'The hundred best clubs', when: W => W.stars >= 2 && holes(W) >= 7, need: '7 holes', text: 'There is an almanac of the <b>hundred best clubs</b> in the country. We are not in it. I looked twice.', ...page('board', 'land', 'Show me') },
    { key: 'champ', name: 'Club championship', when: W => W.stars >= 2 && W.members.length >= 8 && holes(W) >= 9, need: '8 members and 9 holes', text: 'We have enough members for a <b>club championship</b>. The winner’s name goes on the board in gold paint, for ever.', ...page('events', 'main', 'Show me') },
    { key: 'cabins', name: 'Cabins', when: W => W.stars >= 3, need: '3 stars', text: 'Three stars. People are driving a long way to play here, so give them a bed. <b>Cabins</b> are under Build.', button: 'Show me', go: () => { GT.tools.open('house'); GT.tools.act('house', 'cabin'); } },
    { key: 'parties', name: 'Weddings and charity days', when: W => W.stars >= 3 && holes(W) >= 9, need: '3 stars', text: 'Somebody rang to ask if we do <b>weddings</b>. I said yes before I had thought about it. Charity days as well.', ...page('events', 'fetes', 'Show me') },
    { key: 'world', name: 'The world championship', when: () => !!GT.S.flags.won, need: 'a good major', text: 'There is one thing bigger than the major, and nobody round here has ever held it. The <b>world championship</b>. I have a tie somewhere.', ...page('events', 'main', 'What would it take?') },
  ]);
  const GAP = 2; // days between one and the next
  const flag = k => 'open.' + k;
  GT.isOpen = function (key) {
    const S = GT.S;
    if (!S || GT.ALL_OPEN || S.demo || S.mode === 'sandbox' || !S.flags.staged || S.flags.staged === 'all') return true;
    return S.flags[flag(key)] !== undefined || !STAGES.some(q => q.key === key);
  };
  // What is still to come, for the club page: [{name, need}].
  GT.stagesLeft = () => STAGES.filter(q => !GT.isOpen(q.key));
  GT.on('new', S => {
    if (S.mode !== 'sandbox') S.flags.staged = 1;
  });
  const look = () => {
    const S = GT.S,
      W = GT.W;
    if (!S || S.demo || !W || S.flags.staged !== 1) return;
    if (S.day - (S.flags.staging === undefined ? -9 : S.flags.staging) < GAP) return;
    const q = STAGES.find(z => S.flags[flag(z.key)] === undefined && z.when(W));
    if (!q) return;
    S.flags[flag(q.key)] = S.flags.staging = S.day;
    GT.emit('opened', q);
  };
  GT.on('hour', h => {
    if (GT.S && GT.S.tod >= 8 && GT.S.tod < 17 && !(GT.W.event && GT.W.event.state === 'live')) look();
  });
})();
