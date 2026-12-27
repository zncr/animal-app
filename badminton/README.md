# Animal Smash

A 3D badminton game for phones. Pick one of eight animals and win an eight-player knockout cup against the computer. No build step: open `index.html`, or serve this folder.

**Controls.** Tap your half of the court to run there; after each shot your animal runs back to the middle by itself, unless you tap somewhere else. Swipe to hit: there is nothing to aim, as the game sends the shuttle into the open court, or to the side the swipe leaned. Swipe up to jump and smash, sideways for a normal shot, down for a soft drop. A yellow ring shows where to meet the shuttle, and a white ring closes on it to show when. With a keyboard, the arrow keys are swipes and X is the special move.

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

**Places.** A sports hall, a beach (a new wind every rally, shown at the top left and by the flags on the net), a snow court (slippery, so start running early) and a jungle (rain makes the shuttle fly further and faster). `WHERE` in `js/cup.js` says which round is played where.

**Tournament.** Quarter-final, semi-final, final, each harder than the last. Matches are first to 11, two clear, 15 at the most. Lose and you play that match again. Winning the Bronze Cup opens Silver, and Silver opens Gold; each starts harder than the one before. Progress is saved in the browser after every point.

| File | What it does |
| --- | --- |
| `js/rules.js` | Court, scoring, the animals' abilities and special moves, the places, and the difficulty ladder (`BM.level`) |
| `js/flight.js` | How a shuttle flies, and how to hit one so that it lands on a chosen spot |
| `js/match.js` | One match: running, jumping, hitting, serving, points, wind and special moves |
| `js/brain.js` | The computer player |
| `js/cup.js` | The draw, the three cups, and how hard each round is and where it is played |
| `js/animals.js` | The animals, racket, shuttle and trophies, built from simple shapes |
| `js/arena.js` | Court, net, crowd, umpire and light |
| `js/places.js` | The scenery: hall, beach, snow and jungle |
| `js/show.js` | Camera, movement, the rings, trail and confetti |
| `js/touch.js` | Taps and swipes |
| `js/sound.js` | Sound, made in the browser |
| `js/app.js` | Screens, saving and the main loop |
| `vendor/three.min.js` | three.js 0.159.0 (MIT), one of the last versions that loads as a plain script |

`rules`, `flight`, `match`, `brain` and `cup` know nothing about the screen, so they run in Node.

Tests: `node --test badminton/test/*.test.js` (a few seconds). They check that shots land where they were aimed, the scoring and serving rules, the draw, every special move and every place, and play whole matches with a stand-in for a person to see that the cups get harder but stay winnable. To change the difficulty, edit `LADDER` in `js/rules.js` or the `from` and `to` of a cup in `js/cup.js`.
