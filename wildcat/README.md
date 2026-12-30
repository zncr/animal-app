# Wildcat

A 3D oil and resources tycoon. You lease land, scan it, drill, and build what it takes to get the stuff out and to a buyer. The ground, the wells and the pipes follow simplified versions of the real rules.

No build step. Serve this folder (`python3 -m http.server`) and open it; opening the file straight from disk does not work, because browsers refuse modules there. Tests: `npm test` (about a minute).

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
| `js/trade.js`, `js/cities.js`, `js/refine.js` | What each buyer pays and takes, city demand and contracts, the refinery |
| `js/events.js` | Events, accidents and upkeep. The table itself is in `data.js` |
| `js/rivals.js`, `js/auctions.js`, `js/shares.js` | The other companies, land auctions, share prices and takeovers |
| `js/reserves.js`, `js/stats.js` | Estimates of what is in the ground, monthly history, tables and forecasts |
| `js/research.js`, `js/people.js`, `js/unlock.js` | Tools brought forward, named experts, pages that open step by step |
| `js/waste.js`, `js/blowout.js`, `js/oldwells.js`, `js/revive.js` | Wastewater and tremors, wells out of control, leaking old wells, floods that revive fields |
| `js/partners.js`, `js/hedges.js`, `js/influence.js` | Shared wells, locked prices, lobbying and dirty tricks |
| `js/seas.js`, `js/clean.js` | Other countries, tankers and giants; wind, solar, batteries and the carbon price |
| `js/paper.js`, `js/sound.js` | The yearly front page; all sound, made in code |
| `js/engineer.js` | How hard the ground is, and the hours and days that drilling and building take |
| `js/helper.js`, `js/lesson.js` | Plain verdicts, best spots and one-button kit, and `join`, which finds the best pipe between two places or says why there is none; the first lesson, step by step |
| `js/amount.js` | How much a scanned fold may hold, as an honest range |
| `js/backing.js` | Bank loans, 50/50 partners and investors for big buildings |
| `js/selling.js`, `js/dues.js`, `js/rescue.js` | Stopping and starting sales, buyers at the gate; the landowner's share and company tax; second chances |
| `js/systems.js` | The list of parts that run by themselves each day, in order |
| `js/panels/`, `js/kit.js` | One file for each page or group of questions, and the helpers they share. `panels/index.js` says what a panel may export |
| `js/game.js` | The company: every action a player can take, and one day of time |
| `js/section.js` | Flat drawings: seismic slice, cut through the ground, pipe profile |
| `js/view3d.js` | The 3D scene. Reads the game and never changes it |
| `js/view/` | Its parts: land, sky, towns, roads and traffic, buildings, pipes, ships, effects, underground |
| `js/ui.js` | The page: start screen, tools, panels, clock, saving |
| `vendor/` | Three.js r182 and its map controls (MIT). Their imports of `three` were changed to a relative path |

Rules that keep the parts apart: everything except `section.js`, `view3d.js` and `ui.js` runs without a page. Actions in `game.js` return `null` when they worked, or a sentence saying why not. All money goes through `pay` and `earn`. A save holds the seed and what the player did, not the world.

## How it works

**Ground.** Eleven layers are bent by folds, salt domes and faults. Each of the three reservoir layers is flooded from the map's edges to find its real spill points. Oil and gas fill those traps from the top down; about a third are empty.

**Scans.** Each gives the truth with blur and noise, the same every time. Odds come only from what has been scanned or drilled, by you or by a rival.

**Wells.** Flow depends on pressure, rock thickness, how easily the rock lets fluid through, and how thick the oil is. A well reaches the surface by itself only while the reservoir pressure beats the weight of the oil in the pipe; after that it needs a pump. Each well drains the rock within about 300 m, shared with any well near it. Shale gives nothing until fracked, then starts strong and falls fast.

**Pipes.** At every point along the route, the pressure left must beat the height still to climb, plus friction. One bar lifts oil about 12 m. A tank gives almost no pressure, so oil leaves it only downhill; a pump station gives 45 bar. Gas ignores hills but needs a compressor to reach the gas main.

**Prices.** Everything follows one price level by year, so 1900 plays in 1900 dollars. Finds, output on the map, world demand and events move the market, and each city has its own price on top.

**Fracking.** Stages, sand, water and pressure are chosen against rock the player only partly knows. Too little pressure and nothing cracks, too much and the cracks reach water or a fault.

**Reserves.** Estimates use only what has been scanned, drilled and produced, and narrow as more is known. Rivals publish their own figures, and some boast.

**Forecasts.** They use only what the player could know, and the tests check them against what the simulation then does.

## Simplified on purpose, or not done yet

- Geothermal output is about four times what the heat would really give, or it would never pay.
- Mines are one building with a fixed rate. No pits that grow, trucks, crushers or waste. Contracts do not cover ore.
- The world beyond the map is a list of invented countries with prices, not a simulation.
- Regulator limits on disposal wells are enforced by charging for the extra water, so the well's page can show more water in than taken.
- Forecasts for shale, gas and brine wells have not been checked against outcomes, and assume no new pumps.
- One pipe for each fluid from each building, with no splitting.
- 1900 games run at one day a second at 1x: about 13 hours of play to reach 2025, or just under an hour non-stop at 14x.
- The helium, lithium and geothermal plants have no tests of their own yet.

## The opening and the next step

`js/opening.js` starts a new company: a tired well that still earns, six rumours (some true, some false, one true but drained), one scan crew, and a land sale on 1 March. It also keeps new rumours coming. `js/path.js` works out the next step for each aim (oil, gas, lithium, heat, metals, shale); the yellow bar shows it with one button.

`js/gear.js` holds the ladders of scanning gear, from dynamite to trained computer pictures, with the year each came in. `js/spills.js` runs oil spills: noticed, searched for, found, mended and cleaned.
