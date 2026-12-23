// Loads the parts of the game that need no browser, in order, and hands back GT.
const fs = require('fs'), path = require('path');
for (const f of ['core', 'land', 'shot', 'holes', 'golfers', 'animals', 'club', 'staff', 'weather', 'events', 'save', 'guide']) { const p = path.join(__dirname, '../js', f + '.js'); if (fs.existsSync(p)) require(p); }
module.exports = globalThis.GT;
