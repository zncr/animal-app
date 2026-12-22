# Pit wall manager

A top-down racing management game. You start your own two-car team in a series that already has 99 seasons of history, and run it over seasons of ten randomly generated circuits: qualifying, tyres, fuel, pit stops, pace, engine, battery, racecraft and team orders on race day; the factory, pit crew, buildings, drivers, juniors and sponsors in between. No build step and no dependencies: open `index.html`, or serve this folder.

| File | What it does |
| --- | --- |
| `js/menu.js` | The start screen: the career, settings and how to play. Loads first, so the chosen look is there at once |
| `js/physics.js` | Car model: downforce, tyre load sensitivity, friction ellipse, drag, power; tyre compounds |
| `js/track.js` | Random circuit generator, scaled to a lap of about 90 seconds; hills, DRS zones and pit lane |
| `js/line.js` | How drivers find a racing line in practice, and re-plan the next 390 m live in the race |
| `js/drive.js` | The driver: steering, pedals, following, passing and running side by side |
| `js/strategy.js` | Pit strategy solver used by AI teams and the player's engineer |
| `js/race.js` | The race: starts, laps, DRS, battery, weather, pit stops, the AI pit walls |
| `js/engineer.js` | The race engineer's strategy calls, which can be wrong |
| `js/control.js` | Safety car, virtual safety car, contact, damage, punctures, penalties, team orders |
| `js/quali.js` | The qualifying session |
| `js/weather.js` | Rain cells drifting on the wind, the forecast and the radar picture |
| `js/develop.js` | The factory: people and the six areas they work in, special parts and copying them, the cost cap, next year's car, rule changes, pit crew and buildings, for the player and rival teams |
| `js/people.js` | Drivers: names, form, morale and rivalries, contracts and wages, the market, juniors, sponsor targets, and the winter between seasons |
| `js/world.js` | The 99 seasons before yours, the calendar and returning circuits, season awards and the record book |
| `js/tape.js` | Replays, and saving a race in progress |
| `js/sound.js` | Engine, tyre, wind and rain sound, made in the browser |
| `js/render.js` | Drawing the circuit and cars |
| `js/pitwall.js` | The live screen, shared by qualifying, races and replays |
| `js/office.js` | Screens for founding a team, drivers, pit crew, buildings and the record book |
| `js/backup.js` | A career as a file or as text, and the checks before one is let back in |
| `js/cloud.js` | The automatic backup: one copy online, and when it may be replaced |
| `js/ui.js` | The season: home screen, briefing, results |

Tests: `node --test racing/test/*.test.js` (under a minute). They check acceleration and braking against published F1 figures, run full races while watching for phantom braking, jerky pedals and overlapping cars, check that the field files through the first corners without surging, play whole seasons of development, build a dozen worlds and check their books add up, and cover the start rules, battery boost, tyre damage, the engineer, safety car, damage, penalties, team orders, qualifying, saving, contracts, awards, the start screen, special parts, the two-type tyre rule, the second car, the time breakdown and backups.

## Start screen and settings

The page opens on the start screen: continue, start or reset the one career, change settings, or read how to play. A new career replaces the old one only when its team has been founded. Settings (sound, race length, game speed, light or dark) are stored apart from the career, so a reset keeps them.

Races can be 8, 15 or 25 laps. Everything is tuned for 15; `RM.forRace` in `js/strategy.js` scales tyre wear and fuel burn for each lap so that a set of tyres and a full tank last the same share of the distance. Breakdowns and mistakes are scaled the same way. AI cars stop about 1.2, 1.8 and 2.9 times on average. The length is settled when qualifying has been run.

## The factory

You hire people and share them out, by number or with a slider, over six areas: aerodynamics, engine, grip and brakes, reliability and tyres, pit crew, and next year's car. Upgrades arrive by themselves. The page says in about how many races the next one is due and how likely it is to work; more people make it sooner and likelier. An upgrade that fails is left off the car. A team that is behind in an area gains more from an upgrade than the leader does, up to about three and a half times as much.

Everyone costs 0.06m a race, parts included, and that counts towards a cost cap of 36m a season, enough for 60 people. A season already under way when the cap was lowered keeps its 45m. Hiring costs 0.25m a head, outside the cap, as do drivers and buildings. Going over the cap risks a fine, lost points and fewer people next season. Rivals follow the same rules and are caught too.

**Special parts.** Each set of rules has three gaps in it, drawn from twelve parts that gave a real team a step ahead, such as the double diffuser and the F-duct. They are worth about 0.35 to 0.5 s a lap. Over the winter a team may find one, and work on next year's car makes that likelier: about half a team a season under old rules, two or three teams when the rules are new. Everyone else can put people on copying it, which always works and takes about five races.

**Winter.** Most of what a team has found carries over. The rules change in season 3 and every third season after it. Then almost nothing carries over, under a tenth of the old gaps between cars is left, special parts are forbidden, and work already done on next year's car counts for much more: a team in seventh that gives up a season for it usually starts the new rules in second. Rivals move about half their people onto the new car too, so what counts is people times races: a whole season with everybody on it starts about level with the best car with 60 people, and about 0.5 s a lap behind with 36. The factory page also says what the drivers add to the car's gap.

**Buildings.** A wind tunnel makes parts likelier to work, helps next year's car and raises the chance of a special part. A simulator gets upgrades done sooner. A pit stop centre trains the crew faster and lifts how good it can get. They are paid for from the bank, outside the cap, with a small upkeep.

**Balance.** `RM.SEC` in `js/develop.js` holds what each kind of upgrade is worth in seconds over a race weekend, measured by running the same weekends with and without it. The size of an upgrade in each area is set so that ten people are worth about the same in any of them, and `test/factory.test.js` checks it. In 300 simulated careers a well-run new team won its first race by season 2 in 55% and had a title by season 4 in 70%. With average choices the title came by season 4 in 28% if spare money went into buildings and in 18% if it did not. Rivals have about 53 people on average, 49 to 56 depending on where they finish. A team that puts everybody in one area, or never touches the factory, does badly.

## Drivers and money

Ten points of speed are worth about 0.9 s a lap (`RM.SKILL` in `js/race.js`), and half as much again in heavy rain. Best to worst on the grid is about 1.3 s, against 1.7 s between the best and worst car. A shaky driver makes about two and a half times as many small mistakes as a very consistent one, twice as many big ones, and wears tyres about 30% faster. The drivers page shows what each one is worth in seconds a lap.

Prices climb steeply: about 4m for a driver of 82, 11m for a 90 and 29m for a 97, with wages from 0.4m to 2.85m a race. Buying somebody out of a contract costs more, and somebody without a seat costs less and is less choosy about teams. Rivals have a limit on what two drivers may cost, higher for better teams, so few can pay two great ones, though the top three always find the money for one.

The player's sponsors add 3m for every race win, on top of points money and the sponsor target. Rivals do not get this: when they did, the richest team ran away from everybody.

## Race weekends

Race fuel is chosen before qualifying and carried in it. The race starts on the exact set of tyres that did the best qualifying lap, with the wear it has, and with that fuel. If it rains at the start, everyone may choose any tyre.

Each corner of the car has its own tyre with its own wear and temperature. Lock-ups leave flat spots, pushing cold tyres tears them and overheating blisters them. Rubber builds up on the racing line, loose rubber gathers beside it, and rain washes both away.

DRS opens within a second of the car ahead, in marked zones; twisty circuits have more of them. Battery boost works only within a second of a car ahead, so it is for attacking and never for defending.

**Two types of dry tyre.** In a dry race every car has to use two of soft, medium and hard, so it stops at least once. Finishing on one type adds 30 seconds. A car that has used a rain tyre is free of the rule. The engineer warns in time, and rivals keep to it.

**The second car** is run by the engineer: runs in qualifying, then pace, battery and stops. Giving it any order takes it over (`R.take`), and either car can be handed to the engineer (`R.give`). *Skip race* hands over both and runs straight to the result, from the briefing or at any point in the race, where it asks twice. Before qualifying it skips the whole weekend.

**Mistakes.** Besides the odd slide or spin, drivers get wheelspin or run a little wide a few times a race. It is likelier under pressure, in dirty air, in the wet, on worn tyres and when pushing. They are then slow onto the next straight, so a car close behind can pass. Cars run side by side through corners, each keeping to its own half of the road.

**Both cars in together.** The second car waits behind the first at the box, which costs 5 to 18 seconds. Pit walls bring one of them in a lap earlier when they can, and the pit box warns you when your own orders would cause it.

**Where you won and lost time.** After each race, each of your cars is compared with the winner, the car ahead or your other car, and the gap is split by cause: grid place, car, driver, tyres, fuel weight, orders, other cars, mistakes, pit stops, safety car and penalties. `js/gaps.js` compares every step of the race with a clean lap of the same piece of road, so the parts always add up to the real gap. Pit stops, safety cars, traffic and penalties are timed; the car, driver, tyres and fuel are worked out from the same formulas that drive the cars. About 2.5 s of a typical 40 s gap stays under "Everything else".

**How the races come out**, over 80 simulated weekends, wet and dry: the quickest car wins 45% (50% in the dry, 39% in the wet), with about 70 passes and 3.7 touches a race. Two cars a race retire, 1.2 of them after a crash. A full safety car comes out in about one race in three.

## Backing up a career

*Back up or load* on the start screen saves the career, and any race in progress, to a file, or copies it as text. Either can be loaded on any device. A copy is checked before it is let in: damaged or foreign files are refused, and text in them cannot carry code on to the page (`js/backup.js`). In a Claude artifact, saving a file needs the page's `downloads` capability; where that is missing the button is hidden and copying as text is offered instead.

**Automatic backup.** In a Claude artifact that declares the `db` and `user` capabilities, the career is also saved online as it is played, in a document only that player can read, about 15 KB in size, or 50 KB with a race in progress. On another device it is loaded by itself if nothing there would be lost by it. If both devices have been played since they last matched, the start screen shows both and asks which to keep; it never asks in the middle of a race. A reset deletes the online copy too. It can be switched off, and the online copy deleted, under *Back up or load*. Without those capabilities, or when the page is opened from a file, that section is not shown and nothing else changes. `test/cloud.test.js` plays it through with pretend devices and bad connections.

## Following in a queue

A car stuck behind a queue has the same slipstream and battery boost as the car it wants to pass, so the two cancel out and nobody gets by. Four things in `js/drive.js` break that up. A line of cars tows the last one hardest (`WAKE`). A driver stuck behind a car that is itself stuck takes chances they would otherwise leave. A move is planned over the time it takes to catch the car, not just the next few metres. And a mistake made with cars both ahead and behind is a bigger one, so it costs a place more often.

Over 32 dry races, before and after: a faster car stuck behind two or more others gets by 0.17 times a lap, up from 0.10, behind one other 0.32, up from 0.28, and with clear road ahead of the car it is chasing 0.78, up from 0.70. A race has about 94 passes instead of 84.

Things tried that made no real difference: a battery that runs down sooner, waiting to pull out, and earlier pit stops.

**Crashes.** Harder racing brings more of them, on purpose. A hard hit can bend the suspension of either car, likelier the harder it is (`contact` in `js/control.js`), and about one slide in ten ends in the barrier or the gravel. Over 80 weekends that is 1.2 crashes a race, where it used to be 0.5; Formula 1 has had roughly 1.4 a race since 2010.

## The world

A new game simulates 99 seasons on paper: teams come and go, drivers are born, improve, win and retire, and circuits build up lap records and winners. The weakest team then closes and the player's takes its place. Drivers sign for one to three seasons and are paid every race; when a contract ends, better teams choose first. The calendar has ten circuits out of 26. Each winter one or two leave it and as many take their places: old ones that come back with their lap records, or, about one time in three, a circuit nobody has raced on.

Seasons saved before any of this keep their team and circuits, and are given a history that leads up to them.

## Notes

Fuel burn and tyre wear are raised to about three times real life so that a race needs one to three stops.

The season is kept in the browser's local storage. A race in progress is saved every 20 seconds of racing and when the page is closed.
