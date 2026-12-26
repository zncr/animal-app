# Animal Smash

A 3D badminton game for phones. Pick one of eight animals and win an eight-player knockout cup against the computer. No build step: open `index.html`, or serve this folder.

**Controls.** Tap your half of the court to run there; after each shot your animal runs back to the middle by itself, unless you tap somewhere else. Swipe to hit: there is nothing to aim, as the game sends the shuttle into the open court, or to the side the swipe leaned. Swipe up to jump and smash, sideways for a normal shot, down for a soft drop. A yellow ring shows where to meet the shuttle, and a white ring closes on it to show when. With a keyboard, the arrow keys are swipes.

**Tournament.** Quarter-final, semi-final, final, each harder than the last. Matches are first to 11, two clear, 15 at the most. Lose and you play that match again. Winning the Bronze Cup opens Silver, and Silver opens Gold; each starts harder than the one before. Progress is saved in the browser after every point.

| File | What it does |
| --- | --- |
| `js/rules.js` | Court, scoring, the animals' abilities, and the difficulty ladder (`BM.level`) |
| `js/flight.js` | How a shuttle flies, and how to hit one so that it lands on a chosen spot |
| `js/match.js` | One match: running, jumping, hitting, serving, points |
| `js/brain.js` | The computer player |
| `js/cup.js` | The draw, the three cups and how hard each round is |
| `js/animals.js` | The animals, racket, shuttle and trophies, built from simple shapes |
| `js/arena.js` | Court, net, stands, crowd and umpire |
| `js/show.js` | Camera, movement, the rings, trail and confetti |
| `js/touch.js` | Taps and swipes |
| `js/sound.js` | Sound, made in the browser |
| `js/app.js` | Screens, saving and the main loop |
| `vendor/three.min.js` | three.js 0.159.0 (MIT), one of the last versions that loads as a plain script |

`rules`, `flight`, `match`, `brain` and `cup` know nothing about the screen, so they run in Node.

Tests: `node --test badminton/test/*.test.js` (a few seconds). They check that shots land where they were aimed, the scoring and serving rules, the draw, and play whole matches with a stand-in for a person to see that the cups get harder but stay winnable. To change the difficulty, edit `LADDER` in `js/rules.js` or the `from` and `to` of a cup in `js/cup.js`.
