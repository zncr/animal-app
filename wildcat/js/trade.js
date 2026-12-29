// What each buyer pays and how much it will take today. Prices are dollars for one unit.
export const bid = (g, b, good) => g.price[good] * b.takes[good];
export const room = (g, b, good) => b.cap[good] ?? Infinity;
