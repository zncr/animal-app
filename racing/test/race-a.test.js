// Full races, split over two files so that they run at the same time.
const { fullRace } = require('./watch.js');
fullRace(0, 0); fullRace(2, 1);
