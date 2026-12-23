# Fore Sale

A golf club tycoon for the browser. You take over a field and a shed, shape the land, lay out holes, build facilities, hire staff and set prices. Golfers arrive, play your holes live and say what they think. You can play any hole yourself, host tournaments, and climb from one star to five and a major. No build step and no dependencies: open `index.html`, or serve this folder.

| File | What it does |
| --- | --- |
| `js/core.js` | The one global, `GT`: clock, random numbers, events, money, and the lists of surfaces, plants, buildings, staff, landscapes and difficulties |
| `js/land.js` | Making a site from a number, painting and shaping the ground with undo, plots, buildings, finding a way on foot, how pretty a place is |
| `js/shot.js` | Clubs, ball flight, bounce and roll, and how a golfer chooses and hits a shot. Visitors, professionals and the player share it |
| `js/holes.js` | Laying out a hole from a tee to a green, checking it can be played, and marking it by sending golfers round on paper |
| `js/weather.js` | Weather, wind, seasons and the forecast |
| `js/thoughts.js`, `js/golfers.js` | Visitors, members and professionals: arriving, paying, playing, needs, moods and thoughts |
| `js/animals.js` | Wildlife that runs from golf balls, and the gophers and geese that make small messes |
| `js/club.js` | How many people come and why, reputation, stars, loans, advertising, members, weekly report, other courses |
| `js/staff.js` | Greenkeepers and their daily jobs, aeration, disease, marshals and drinks carts, and the health of the grass |
| `js/pros.js` | Golf pros: hiring, lessons, fame, courses for them, and playing in tournaments |
| `js/goods.js` | The pro shop: what it sells, stock, prices and shelf space |
| `js/me.js` | Your own golfer: handicap, training, clubs and playing a round without you |
| `js/events.js` | Tournaments from a club day to the major |
| `js/save.js` | Saves on this device and in the artifact's database, settings, course codes |
| `js/sprites.js`, `js/buildings.js`, `js/render.js` | Everything you see on the course, the camera and picking things with a pointer |
| `js/sound.js` | Strikes, birds, wind, rain and sea, made in the browser |
| `js/play.js` | Playing a hole with the three-click swing |
| `js/icons.js`, `js/tools.js`, `js/panels.js`, `js/guide.js`, `js/menu.js`, `js/ui.js` | Button pictures, building tools, the panels, Morag's guide, the title screen, and input with the main loop |

Tests: `node --test golf/test/*.test.js`.

## How it fits together

The map is 96 by 96 squares of ten yards, sold in 36 plots. Each square has a surface, perhaps a tree or rock, and a grass health; each corner has a height. A day lasts three minutes at normal speed, a season is a week and a year is 28 days. Parts of the world that move are listed in `GT.systems` and stepped twenty times a second of game time, so nothing depends on the frame rate and the tests can run years in seconds. Parts talk through `GT.on` and `GT.emit`.

`GT.S` is the save. It holds one or more courses, and `GT.W` is the one on screen. Golfers, animals and walking staff are not saved.

A hole is only a tee, a flag and perhaps a bend. What makes it good or bad is whatever is painted around it. `GT.rateHole` plays it on paper with a beginner, a club player and a professional, looks at the view, and gives marks and advice.

## Golf by handicap

A golfer has a skill from 0 to 1, and `GT.hcpOf` and `GT.skillOf` turn it into a handicap and back: scratch is about 0.86 and a 25 handicap about 0.26. A high handicap hits it shorter, sprays it wider, duffs more shots, holes fewer putts and takes longer. The numbers in `js/shot.js` were set against published averages for driving distance, scores by par and putts holed, and `test/course.test.js` keeps them there.
