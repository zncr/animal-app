# Pit wall manager

A top-down racing management game. You run a two-car team over seasons of eight randomly generated circuits: qualifying, tyres, fuel, pit stops, pace, engine, battery, racecraft and team orders on race day; the factory, drivers and sponsors in between. No build step and no dependencies: open `index.html`, or serve this folder.

| File | What it does |
| --- | --- |
| `js/physics.js` | Car model: downforce, tyre load sensitivity, friction ellipse, drag, power; tyre compounds |
| `js/track.js` | Random circuit generator, scaled to a lap of about 90 seconds; hills, DRS zones and pit lane |
| `js/line.js` | How drivers find a racing line in practice, and re-plan the next 390 m live in the race |
| `js/drive.js` | The driver: steering, pedals, following, passing and running side by side |
| `js/strategy.js` | Pit strategy solver used by AI teams and the player's engineer |
| `js/race.js` | The race: starts, laps, DRS, battery, weather, pit stops, the AI pit walls |
| `js/control.js` | Safety car, virtual safety car, contact, damage, punctures, penalties, team orders |
| `js/quali.js` | The qualifying session |
| `js/weather.js` | Rain cells drifting on the wind, the forecast and the radar picture |
| `js/develop.js` | The factory: nine car parts, engineers, tests, the cost cap, next year's car and rule changes, for the player and rival teams |
| `js/people.js` | Driver form, morale and rivalries, the transfer market, sponsor targets, and the winter between seasons |
| `js/tape.js` | Replays, and saving a race in progress |
| `js/sound.js` | Engine, tyre, wind and rain sound, made in the browser |
| `js/render.js` | Drawing the circuit and cars |
| `js/pitwall.js` | The live screen, shared by qualifying, races and replays |
| `js/ui.js` | The season: home screen, briefing, results |

Tests: `node --test racing/test/*.test.js` (under a minute). They check acceleration and braking against published F1 figures, run full races while watching for phantom braking, jerky pedals and overlapping cars, check that the field files through the first corners without surging, play whole seasons of development, and cover the safety car, damage, penalties, team orders, qualifying, saving and the transfer market.

## The factory

A team has 12 engineers and 45m a season to develop with. A new part costs money when it is started and takes one to three races, sooner with more engineers. Each has a chance to work that is shown before paying; more engineers and paid tests raise it, and a test costs a race. The part then runs in practice, where it works, falls short or makes the car slower, and either it or the old part is raced.

Going over the cap risks a fine, lost points and fewer engineers next season. Rivals follow the same rules and are caught too. Drivers are paid outside the cap.

Three quarters of what a team has found carries over the winter. Every three or four seasons the rules change, almost nothing carries over, and work already done on next year's car decides who starts ahead. The first change comes in season 3, with a season's warning.

## Notes

Fuel burn and tyre wear are raised to about three times real life so that a 15-lap race needs one to three stops.

The season is kept in the browser's local storage. A race in progress is saved every 20 seconds of racing and when the page is closed.
