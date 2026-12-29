# Wildcat

A 3D oil and resources tycoon. You lease land, scan it, drill, and build what it takes to get the stuff out and to a buyer. The ground, the wells and the pipes follow simplified versions of the real rules. This is the skeleton: the whole loop plays from scan to sale, and each part is ready to be deepened.

No build step. Serve this folder (`python3 -m http.server`) and open it; opening the file straight from disk does not work, because browsers refuse modules there. Tests: `npm test` (a few seconds).

## Files

| File | What it does |
| --- | --- |
| `js/data.js` | All the content: rocks, regions, eras, goods, ores, scans, rigs, drilling problems, buildings, pipes, buyers, rivals. Add things here first |
| `js/rng.js` | Repeatable random numbers and smooth noise |
| `js/geology.js` | Makes the land, layers, folds, faults, traps, ores and buyers from a seed. Never changed by play |
| `js/survey.js` | What each scan shows, and the geologist's odds |
| `js/drill.js` | Well plans, drilling day by day, trouble, opening a well |
| `js/flow.js` | Reservoir pressure, well flow, pipe physics, routes, and the daily run through the network |
| `js/money.js` | Dates, price levels, the market, the bank, the news feed |
| `js/rivals.js` | The other companies |
| `js/game.js` | The company: every action a player can take, and one day of time |
| `js/section.js` | Flat drawings: seismic slice, cut through the ground, pipe profile |
| `js/view3d.js` | The 3D scene. Reads the game and never changes it |
| `js/ui.js` | The page: start screen, tools, panels, clock, saving |
| `vendor/` | Three.js r182 and its map controls (MIT). Their imports of `three` were changed to a relative path |

Rules that keep the parts apart: everything except `section.js`, `view3d.js` and `ui.js` runs without a page. Actions in `game.js` return `null` when they worked, or a sentence saying why not. All money goes through `pay` and `earn`. A save holds the seed and what the player did, not the world.

## How it works

**Ground.** Eleven layers are bent by folds, salt domes and faults. Each of the three reservoir layers is flooded from the map's edges to find its real spill points. Oil and gas fill those traps from the top down; about a third are empty.

**Scans.** Each gives the truth with blur and noise, the same every time. Odds come only from what has been scanned or drilled, by you or by a rival.

**Wells.** Flow depends on pressure, rock thickness, how easily the rock lets fluid through, and how thick the oil is. A well reaches the surface by itself only while the reservoir pressure beats the weight of the oil in the pipe; after that it needs a pump. Each well drains the rock within about 300 m, shared with any well near it. Shale gives nothing until fracked, then starts strong and falls fast.

**Pipes.** At every point along the route, the pressure left must beat the height still to climb, plus friction. One bar lifts oil about 12 m. A tank gives almost no pressure, so oil leaves it only downhill; a pump station gives 45 bar. Gas ignores hills but needs a compressor to reach the gas main.

**Prices.** Everything follows one price level by year, so 1900 plays in 1900 dollars.

## Simplified on purpose, or not done yet

- Geothermal output is about four times what the heat would really give, or it would never pay.
- Mines are one building with a fixed rate. No pits that grow, trucks, crushers or waste.
- Offshore wells pay a flat price for a platform. No storms.
- No regulators, tremors, spills, wastewater rules, staff, contracts, roads or refining.
- Leases have a fixed price. Rivals do not bid against you, and cannot be bought.
- Fracking has stages only: no choice of sand, water or pressure.
- One pipe for each fluid from each building, with no splitting.
- 1900 games run at one day a second at 1x: about 13 hours of play to reach 2025, or just under an hour non-stop at 14x.
- The helium, lithium and geothermal plants and the gas main are built but have no tests yet, and their balance is a first guess.
