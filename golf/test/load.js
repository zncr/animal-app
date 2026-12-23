// Loads the parts of the game that need no browser, in order, and hands back GT.
const fs = require('fs'), path = require('path');
for (const f of ['core', 'land', 'bridges', 'shot', 'holes', 'bounds', 'balls', 'walks', 'plans', 'thoughts', 'golfers', 'tees', 'animals', 'marks', 'club', 'staff', 'weather', 'events', 'rivals', 'pros', 'goods', 'society', 'regulars', 'cabins', 'next', 'me', 'match', 'daily', 'save']) { const p = path.join(__dirname, '../js', f + '.js'); if (fs.existsSync(p)) require(p); }
module.exports = globalThis.GT;
