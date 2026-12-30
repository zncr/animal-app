# Derrick

A calm oil company game in 3D. It keeps the idea of `../wildcat` (find land, build it up, sell the oil) and starts the playing of it afresh.

- **Nothing rushes you.** Time stops for every decision and only one is shown at a time. The strip at the top of the panel names the one thing most worth doing next.
- **Scan** land in up to three steps. Each costs more and shows more: the chance of oil, how much, how deep, how hard the rock is.
- **Bid** against three rivals, bid by bid, with no clock.
- **Drill it yourself.** Pick where the rig stands, then hold a finger (or the mouse, or the arrow keys) on the rock. The bit cuts towards it and stops when you let go. It bends slowly, heats up in hard rock, and must keep clear of gas and water. Every metre of hole inside the oil makes the well stronger. The crew can do it for a third more.
- **Build** in four visible stages. Pumps, tanks, cleaning, transport and roads each have five ranks, all to be seen on the map. More wells fit on the same land as its roads improve, but wells close together share the same oil.
- **Sell** to towns that pay different prices, by truck or pipe, now or later, or under a deal.

Oil only for now. Gas and refineries come later.

## Run it

No build step. Serve this folder with any web server and open `index.html`, for example `python3 -m http.server`.

Tests: `npm test`.

## Where things are

| File | What it does |
| --- | --- |
| `js/ground.js` | What is under each piece of land, and what each scan shows |
| `js/bit.js` | The rigs, steering the bit, trouble on the way down, the crew |
| `js/company.js` | Land, sales, building, pumping, selling, the clock, the next step |
| `js/cut.js`, `js/drillview.js` | The picture of the rock and the drilling screen |
| `js/scene.js` | Which models stand where on the map |
| `js/ui.js` | The page: panel, cards, clock, saving |
| `land/` | The 3D land, taken from `../wildcat` and trimmed |
| `vendor/` | three.js r182 |

Games are saved in the browser, under `derrick.save.1`.
