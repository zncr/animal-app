require('../js/physics.js'); require('../js/track.js'); require('../js/line.js');
try { require('../js/strategy.js'); require('../js/race.js'); require('../js/drive.js'); require('../js/control.js'); require('../js/quali.js'); require('../js/engineer.js'); require('../js/gaps.js'); require('../js/weather.js'); require('../js/develop.js'); require('../js/people.js'); require('../js/world.js'); require('../js/tape.js'); require('../js/backup.js'); require('../js/cloud.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
module.exports = globalThis.RM;
