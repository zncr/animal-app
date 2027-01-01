# Oil Country

An oil game on one big map. It takes the idea of `../wildcat` (rumours, land sales, rivals, pipelines, towns) and the look and short words of `../gusher`.

- **Rumours.** Six places on the map where people talk of oil. You see rivals' crews drive about too.
- **Looking below.** A survey plane colours in a big square. Then walk the land, scan it in 2D or 3D, or sink a test hole. Every shape below gets its own chance, size and depth. The chances are honest: of all shapes given 60%, about 60% hold oil. Only a hole proves it.
- **Anywhere.** Tap any free spot, hills and sea included, to scan it, buy it and build there.
- **Land sale.** On a set day. Bid in the open, or hand in a sealed offer.
- **Drill.** Each land opens up as a block with its front cut away. Put up a pump and drag the drill down into the oil. Mud that is too light blows out, a worn bit snaps. Later a well crew cracks the rock and pumps in water.
- **Pipelines.** Pick where it starts and ends and the game finds a way, or draw it yourself. Nothing is built until you say so. Hills slow a pipeline down, boosters bring it back.
- **Sell.** Each town wants only so much. Too much oil, yours or a rival's, brings its price down.
- **Later on.** Cleaners, upgrades, a refinery, gas, investors and a dock. They come one at a time.
- **Money.** Wages, rent, the landowners' part, upkeep and interest cost money every day, and the oil price swings. Books, a forecast, experts to hire and fixed-price deals are under Company. Stay in the red too long and the bank closes the company: that is the end of the game.
- **The aim.** Overtake all five rivals before the money runs out. There are three levels. On the middle one, a careful test player gets there in about three games of ten.

Time runs, but you can pause at any moment and build while it stands still.

## Run it

No build step. Serve this folder with any web server, for example `python3 -m http.server`. Tests: `npm test`.

| File | What it does |
| --- | --- |
| `js/world.js` | The country, from its seed: hills, river, towns, roads, places, and finding a way across |
| `js/ground.js` | What is under a land |
| `js/rules.js` | Everything that happens. Draws nothing |
| `js/scan.js` | Looking below, and the chances |
| `js/people.js`, `js/deals.js` | Experts; deals, price wars, leaks, storms, spying, the books |
| `js/map.js` | Draws the country |
| `js/blocks.js`, `js/cut.js` | Draw one land close up, with its cut side |
| `js/models.js` | The machines, close up |
| `js/country-models.js` | Everything small on the map |
| `js/ui.js` | Fingers, buttons, cards |
| `js/sound.js` | Sound, made from tones and noise |
