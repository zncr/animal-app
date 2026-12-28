# Animal Smash

A 3D badminton game for phones. Pick one of eight animals and win an eight-player knockout cup against the computer. No build step: open `index.html`, or serve this folder.

**Controls.** Tap your half of the court to run there; after each shot your animal runs back to the middle by itself, unless you tap somewhere else. Double tap to sprint there. Swipe to hit: there is nothing to aim, as the game sends the shuttle into the open court, or to the side the swipe leaned. Swipe up to jump and smash, sideways for a normal shot, down for a soft drop. A yellow ring shows where to meet the shuttle, and a white ring closes on it to show when. With a keyboard, the arrow keys are swipes and X is the special move.

**Special moves.** Every hit fills the star, a clean one a little more, and so does losing a point. Tap the full star to use your animal's move; there is nothing to aim.

| Animal | Move | What it does |
| --- | --- | --- |
| Fox | Trick shot | The next shot swerves off the other way |
| Panda | Heavy hit | Only a weak, high reply comes back |
| Kangaroo | Moon jump | Leaps by itself and smashes the next high shuttle |
| Cheetah | Cheetah time | Everything slows down except you |
| Penguin | Ice court | The other half freezes, so they slide |
| Elephant | Big stomp | The next shot stops them for a moment |
| Flamingo | Big stretch | Nearly twice the reach |
| Frog | Tongue snap | Returns the next shuttle by itself |

Opponents use theirs too, except in the very first match.

**Stamina.** A point soon starts to use up stamina, faster the longer it lasts. Below nine tenths an animal runs slower, down to about half speed. Most of what is missing comes back after each point. Every animal has its own amount.

**Sprinting.** A double tap runs about a third faster than fresh legs, with a quicker start and stop, however tired the animal is. The ring moves to where the shuttle can now be met sooner and higher. It burns stamina fast and stops when there is none left. Better opponents sprint too.

**Barriers.** They stand a metre outside the court. A gentle bump costs a little stamina; a crash at speed costs more and leaves the player dazed. Tapping past a barrier runs into it, and opponents who are beaten by a wide shot often do. The numbers for both are at the top of `js/match.js`.

**Serves** are low and flat. The box to serve into lights up: tap a spot in it and the serve goes there. Swiping works too, up for a long one and down for a short one.

**Drop shots** have to be reached early. A soft shot picked up below waist height comes back short and high, and one scooped off the floor may not clear the net. The player lunges for it and needs a moment to get back up. See `low` in `strike()` in `js/match.js`.

**Practice court.** Four drills (serves, drop shots, saving drops, smashes) with a target to hit, no score, and no tiring. After each go it says what went wrong.

**Two players.** One phone, one player at each end. Each gets half of the screen, drawn from their own end, so the far half is upside down. It needs a phone held upright or laid flat.

**Prizes.** Winning a cup opens hats, rackets and court colours: one for Bronze, two for Silver, three for Gold. The list is at the top of `js/prizes.js`.

**Replay.** If a match ends on a winning shot, that shot is shown again in slow motion. Tap to skip it. It is left out for people who have asked their phone for less motion.

**Places.** A sports hall, a beach (a new wind every rally, shown at the top left and by the flags on the net), a snow court (slippery, so start running early) and a jungle (rain makes the shuttle fly further and faster). `WHERE` in `js/cup.js` says which round is played where.

**Tournament.** Quarter-final, semi-final, final, each harder than the last. Matches are first to 11, two clear, 15 at the most. Lose and you play that match again. Winning the Bronze Cup opens Silver, and Silver opens Gold; each starts harder than the one before. Progress is saved in the browser after every point.

| File | What it does |
| --- | --- |
| `js/rules.js` | Court, scoring, the animals' abilities and special moves, the places, and the difficulty ladder (`BM.level`) |
| `js/flight.js` | How a shuttle flies, and how to hit one so that it lands on a chosen spot |
| `js/match.js` | One match: running, jumping, hitting, serving, points, stamina, barriers, wind and special moves |
| `js/brain.js` | The computer player |
| `js/drill.js` | The practice court: what the coach sends over, and what counts as on target |
| `js/cup.js` | The draw, the three cups, and how hard each round is and where it is played |
| `js/prizes.js` | The prizes, which cup opens how many, and the hats |
| `js/animals.js` | The animals, racket, shuttle and trophies, built from simple shapes |
| `js/arena.js` | Court, net, barriers, crowd, umpire and light |
| `js/places.js` | The scenery: hall, beach, snow and jungle |
| `js/show.js` | Cameras (one or two), movement, the rings, trail and confetti |
| `js/touch.js` | Taps and swipes |
| `js/sound.js` | Sound, made in the browser |
| `js/app.js` | Screens, saving, the replay and the main loop |
| `vendor/three.min.js` | three.js 0.159.0 (MIT), one of the last versions that loads as a plain script |

`rules`, `flight`, `match`, `brain`, `drill`, `cup` and the prize list know nothing about the screen, so they run in Node.

Tests: `node --test badminton/test/*.test.js` (a few seconds). They check that shots land where they were aimed, the scoring and serving rules, the draw, every special move, place and drill, and play whole matches with a stand-in for a person to see that the cups get harder but stay winnable. To change the difficulty, edit `LADDER` in `js/rules.js` or the `from` and `to` of a cup in `js/cup.js`.
