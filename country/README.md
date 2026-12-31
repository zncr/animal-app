# Oil Country

An oil game on one big map. It takes the idea of `../wildcat` (rumours, land sales, rivals, pipelines, towns) and the look and short words of `../gusher`.

- **Rumours.** Six places on the map where people talk of oil. Send your crew to walk the land, then to thump the ground. That only gives a chance of oil: shapes below can be oil or water, and only a drill can prove it. You see rivals' crews drive about too.
- **Anywhere.** Tap any free spot, hills and sea included, to scan it, buy it and build there.
- **Land sale.** On a set day. Bid in the open, or hand in a sealed offer.
- **Drill.** Each land opens up as a block with its front cut away. Put up a pump and drag the drill down into the oil.
- **Pipelines.** Pick where it starts and ends and the game finds a way, or draw it yourself. Nothing is built until you say so. Hills slow a pipeline down, boosters bring it back.
- **Sell.** Each town wants only so much. Too much oil, yours or a rival's, brings its price down.
- **Later on.** Cleaners, upgrades, a refinery, gas, investors and a dock. They come one at a time.
- **The aim.** Overtake all three rivals, then carry on for as long as you like.

Time runs, but you can pause at any moment and build while it stands still.

## Run it

No build step. Serve this folder with any web server, for example `python3 -m http.server`. Tests: `npm test`.

| File | What it does |
| --- | --- |
| `js/world.js` | The country, from its seed: hills, river, towns, roads, places, and finding a way across |
| `js/ground.js` | What is under a land |
| `js/rules.js` | Everything that happens. Draws nothing |
| `js/map.js` | Draws the country |
| `js/blocks.js`, `js/cut.js` | Draw one land close up, with its cut side |
| `js/models.js` | The machines, close up |
| `js/country-models.js` | Everything small on the map |
| `js/ui.js` | Fingers, buttons, cards |
| `js/sound.js` | Sound, made from tones and noise |
