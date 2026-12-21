# Pit wall manager

A top-down racing management game. You run a two-car team over five randomly generated circuits: tyres, fuel, pit stops, pace, engine, battery and racecraft. No build step and no dependencies: open `index.html`, or serve this folder.

| File | What it does |
| --- | --- |
| `js/physics.js` | Car model: downforce, tyre load sensitivity, friction ellipse, drag, power; tyre compounds |
| `js/track.js` | Random circuit generator, scaled to a lap of about 90 seconds; DRS zones and pit lane |
| `js/line.js` | How drivers find a racing line in practice, and re-plan the next 390 m live in the race |
| `js/strategy.js` | Pit strategy solver used by AI teams and the player's engineer |
| `js/race.js` | Race simulation: overtaking, DRS, battery, weather, virtual safety car, pit stops |
| `js/weather.js` | Rain cells drifting on the wind, the forecast and the radar picture |
| `js/develop.js` | Car development between races, for the player and rival teams |
| `js/render.js`, `js/ui.js` | Drawing, and screens and controls |

Tests: `node --test racing/test/sim.test.js` (under a minute). They check acceleration and braking against published F1 figures, and run full races.

Fuel burn and tyre wear are raised to about three times real life so that a 15-lap race needs one to three stops. Circuits are flat; there is no elevation model.
