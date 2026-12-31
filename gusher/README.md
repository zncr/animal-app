# Gusher

An oil game in bright, chunky 3D. The third try, after `../wildcat` (too much at once) and `../derrick` (too much to read, too little to do).

You own a block of land that is cut open at the front. On top is your yard. On the cut side is the rock.

- **Land sale.** Six lands, some with oil and some dry. Look under three of them, see which ones rivals came to look at, then bid in the open or hand in a sealed offer.
- **Drill.** Put a pump at the front edge and drag down from it. The bit goes after your finger, through the rock, into the oil. Holes go down or sideways, never up. More hole in the oil means more oil. Granite needs a better bit, and gas catches fire.
- **Build.** Lay pipe, and place truck stops, cleaners and tanks. You see the oil move. Thin pipes, small tanks and weak pumps hold things up, and a mark shows where.
- **Sell.** Trucks take the oil to town at today's price. Hold it back when the price is low.
- **Things happen, one at a time:** big orders, price jumps, breaks, and rivals who drill in from the side to steal your oil. Put your own hole in their way to stop them.
- **Grow.** Every land keeps earning. Machines have five ranks, each with its own colour, and company upgrades work everywhere. There is always one goal with a reward.

Time runs, but nothing is lost by stopping to think. You can build while paused. Oil only for now.

## Run it

No build step. Serve this folder with any web server, for example `python3 -m http.server`. Tests: `npm test`.

| File | What it does |
| --- | --- |
| `js/ground.js` | What is under a land, from its seed |
| `js/rules.js` | The sale, drilling, flow, money, events, goals. Draws nothing |
| `js/models.js` | The machines and trees |
| `js/cut.js` | The cut side of the land, drawn on the graphics card |
| `js/scene.js` | Puts the picture together and finds what a finger points at |
| `js/ui.js` | Fingers, buttons, cards |
| `js/sound.js` | Sound, made from tones and noise |
