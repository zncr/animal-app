require('../js/physics.js'); require('../js/track.js'); require('../js/line.js');
try { require('../js/strategy.js'); require('../js/race.js'); require('../js/drive.js'); require('../js/weather.js'); require('../js/develop.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
module.exports = globalThis.RM;
