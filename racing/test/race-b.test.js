// Full races, split over two files so that they run at the same time.
const { fullRace } = require('./watch.js');
fullRace(1, 0); fullRace(3, 0);
