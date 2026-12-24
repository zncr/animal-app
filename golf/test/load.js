// Loads the parts of the game that need no browser, in order, and hands back GT.
const fs = require('fs'), path = require('path');
for (const f of ['core', 'land', 'bridges', 'shot', 'holes', 'markers', 'greens', 'bounds', 'balls', 'walks', 'plans', 'thoughts', 'golfers', 'tees', 'animals', 'marks', 'stages', 'club', 'reasons', 'traits', 'staff', 'turf', 'weather', 'events', 'rivals', 'pros', 'goods', 'society', 'house', 'stats', 'perks', 'regulars', 'famous', 'cabins', 'parties', 'seasons', 'county', 'region', 'lands', 'board', 'world', 'next', 'me', 'match', 'daily', 'career', 'hard', 'clients', 'kids', 'save', 'challenges']) { const p = path.join(__dirname, '../js', f + '.js'); if (fs.existsSync(p)) require(p); }
globalThis.GT.ALL_OPEN = true; // tests look at one thing at a time, and stages.test.js looks at when each arrives
module.exports = globalThis.GT;
