// All the game's content. New rocks, surveys, rigs, problems, buildings and buyers are added here;
// the other files read these tables and should not need to know the names in them.

export const N = 192;         // the map is N x N cells
export const CELL = 125;      // metres along a cell, so the map is 24 km across
export const BLOCK = 8;       // a lease block is 8 x 8 cells: 1 km square
export const NB = N / BLOCK;  // blocks along a side

// hard: how slowly it drills. poro: pore space. colour: the usual colours of geological maps.
export const ROCKS = {
  soil:      { name: 'Loose sediment', hard: .4, colour: '#b9a27c' },
  sandstone: { name: 'Sandstone', hard: 1, colour: '#e8c468' },
  shale:     { name: 'Shale', hard: .8, colour: '#7d8b84' },
  coal:      { name: 'Coal measures', hard: .7, colour: '#2f2f33' },
  limestone: { name: 'Limestone', hard: 1.5, colour: '#5b9bd0' },
  salt:      { name: 'Rock salt', hard: .6, colour: '#e79ab4' },
  source:    { name: 'Black shale', hard: 1.1, colour: '#4a4358' },
  granite:   { name: 'Granite basement', hard: 3.2, colour: '#c4584a' },
};

// What the ground is made of, top to bottom. base: depth of its top below sea level in metres.
// grow: how much of the fold shows at that depth. perm in millidarcies: how easily fluid moves through it.
export const LAYERS = [
  { key: 'cover',  rock: 'soil',      name: 'Loose sediment', base: -900, vary: 0,  grow: 0 },
  { key: 'aquifer',rock: 'sandstone', name: 'Upper sandstone', base: 90,  vary: 40, grow: .15 },
  { key: 'coal',   rock: 'coal',      name: 'Coal measures',  base: 330,  vary: 50, grow: .3 },
  { key: 'seal1',  rock: 'shale',     name: 'Upper shale',    base: 480,  vary: 40, grow: .5 },
  { key: 'sandA',  rock: 'sandstone', name: 'Red Fork sandstone', base: 980, vary: 35, grow: .75, reservoir: { poro: .21, perm: 160, gas: .1 } },
  { key: 'seal2',  rock: 'shale',     name: 'Middle shale',   base: 1070, vary: 25, grow: .8 },
  { key: 'limeB',  rock: 'limestone', name: 'Marrow limestone', base: 1850, vary: 40, grow: .95, reservoir: { poro: .13, perm: 55, gas: .3 } },
  { key: 'salt',   rock: 'salt',      name: 'Salt bed',       base: 2040, vary: 40, grow: 1 },
  { key: 'sandC',  rock: 'sandstone', name: 'Deep sandstone', base: 2650, vary: 45, grow: 1, reservoir: { poro: .1, perm: 9, gas: .75 } },
  { key: 'source', rock: 'source',    name: 'Black shale',    base: 2860, vary: 45, grow: 1, tight: { poro: .06, perm: .0002 } },
  { key: 'base',   rock: 'granite',   name: 'Granite basement', base: 3120, vary: 60, grow: 1 },
];
export const MAXDEPTH = 3700;

// The four kinds of country, joined up on one map. cost: how dear work is here. relief: hills in metres.
// toward: which side of the map it lies on; the sea may be mirrored to the west. domes and salt: folds per region.
export const REGIONS = {
  plains: { name: 'Prairie', text: 'Gentle hills and good roads. Cheap to work in, and buyers are close.', cost: 1, relief: 130, toward: [-1, .15], domes: 9, salt: 1, trees: .25, low: '#7f9a4e', high: '#b9b070', rock: '#8f8a72', treeCol: '#3f6b35' },
  desert: { name: 'Desert', text: 'Big folds that hold big fields, but hilly ground and long pipelines.', cost: 1.25, relief: 330, toward: [.1, 1], domes: 11, salt: 3, trees: .02, low: '#d9ad6b', high: '#c07f4c', rock: '#9b5a3c', treeCol: '#7d8a4a' },
  arctic: { name: 'Arctic', text: 'Rich in metals and gas. Everything costs far more, and pipes need heating.', cost: 1.8, relief: 260, toward: [-.1, -1], domes: 10, salt: 1, trees: .1, low: '#a9b8a0', high: '#eef3f5', rock: '#7e868c', treeCol: '#3b5a4e' },
  coast:  { name: 'Coast and shelf', text: 'Part land, part sea. The largest finds lie offshore, where one dry hole can ruin you.', cost: 1.15, relief: 210, toward: [1, -.15], domes: 11, salt: 4, trees: .4, low: '#6f9a58', high: '#a7a878', rock: '#87857c', treeCol: '#2f6240' },
};

export const ERAS = {
  modern: { name: 'Modern day', year: 2025, text: 'Every scan, rig and frack crew is there from day one, if you can pay for it.', cash: 6.5e6 },
  wild: { name: '1900 to today', year: 1900, text: 'Start with oil seeps, guesswork and a cable rig. New tools arrive as the years pass.', cash: 115e3 },
};
// General price level against today. Costs and prices both follow it.
const LEVEL = [[1900, .018], [1940, .025], [1970, .06], [1985, .35], [2005, .7], [2025, 1], [2100, 1.6]];
export function level(year) {
  let k = 0; while (k < LEVEL.length - 2 && year > LEVEL[k + 1][0]) k++;
  const [a, p] = LEVEL[k], [b, q] = LEVEL[k + 1];
  return p * Math.pow(q / p, Math.max(0, Math.min(1, (year - a) / (b - a))));
}

// Goods that can be sold. price is in today's money. swing: how much it moves in a year.
export const GOODS = {
  oil:     { name: 'Oil', unit: 'bbl', units: 'barrels', price: 70, swing: .3, colour: '#2a2320' },
  gas:     { name: 'Gas', unit: 'mcf', units: 'thousand cubic feet', price: 3.6, swing: .5, colour: '#e0a82e' },
  helium:  { name: 'Helium', unit: 'mcf', units: 'thousand cubic feet', price: 420, swing: .15, colour: '#a072d6' },
  lithium: { name: 'Lithium carbonate', unit: 't', units: 'tonnes', price: 14000, swing: .45, colour: '#46b4a6' },
  power:   { name: 'Electricity', unit: 'MWh', units: 'megawatt hours', price: 75, swing: .15, colour: '#f2d84b' },
  coal:    { name: 'Coal', unit: 't', units: 'tonnes', price: 85, swing: .25, colour: '#2f2f33' },
  copper:  { name: 'Copper', unit: 't', units: 'tonnes', price: 9400, swing: .22, colour: '#c8703a' },
  gold:    { name: 'Gold', unit: 'oz', units: 'ounces', price: 3300, swing: .18, colour: '#e3b93b' },
  uranium: { name: 'Uranium', unit: 'lb', units: 'pounds', price: 78, swing: .3, colour: '#9ccc3c' },
};
// Things that move but are not sold.
export const FLUIDS = {
  raw:   { name: 'Raw well fluid', colour: '#7a5a3a', density: 880 },
  oil:   { name: 'Oil', colour: '#3a2d28', density: 850 },
  gas:   { name: 'Gas', colour: '#e0a82e', density: 0 },
  water: { name: 'Salty water', colour: '#3f8fc4', density: 1050 },
  brine: { name: 'Hot brine', colour: '#46b4a6', density: 1100 },
};

// Ore bodies. Their centre is found by scans, then proved with a core hole, then mined.
// tonnes is the ore in the ground, grade is goods per tonne of ore, rate is ore dug a day by one mine.
export const ORES = {
  coal:    { name: 'Coal seam', n: 9, depth: [30, 160], r: [5, 9], tonnes: [12e6, 40e6], grade: [.8, .95], rate: 900, sign: { grav: -.3 }, cost: 40 },
  copper:  { name: 'Copper ore', n: 6, depth: [60, 380], r: [3, 5], tonnes: [15e6, 60e6], grade: [.004, .011], rate: 900, sign: { mag: 1, chem: .8 }, cost: 24 },
  gold:    { name: 'Gold vein', n: 5, depth: [40, 420], r: [2, 3], tonnes: [1e6, 5e6], grade: [.08, .3], rate: 120, sign: { mag: .35, chem: 1 }, cost: 105 },
  uranium: { name: 'Uranium ore', n: 4, depth: [50, 300], r: [2, 4], tonnes: [1e6, 4e6], grade: [2, 7], rate: 200, sign: { rad: 1 }, cost: 110 },
};

export const LINE = 96;       // cells along one 2D seismic line, 12 km
// Scans. area: a line or a square of blocks. blur in cells and noise 0 to 1 set how far to trust it.
// cost is in today's money, for the whole job. trust feeds the geologist's odds.
export const SURVEYS = {
  walk: { name: 'Geologist on foot', from: 1900, area: 3, cost: 25e3, days: 12, trust: .12, shows: 'Oil seeps, and folds you can see in the rocks at the surface.', how: 'Some traps leak. Oil that reaches the surface leaves a black stain or a film on a creek, and says there is oil somewhere below, though not always straight below.' },
  grav: { name: 'Gravity scan', from: 1922, area: 4, cost: 90e3, days: 15, blur: 5, noise: .1, trust: .3, shows: 'Heavy and light rock. Domes of salt show up light, and raised basement shows up heavy.', how: 'A very sensitive spring balance is read every few hundred metres. Dense rock underneath pulls a tiny bit harder. The picture is blurry because everything below adds together.' },
  mag:  { name: 'Magnetic scan', from: 1945, area: 5, cost: 120e3, days: 8, blur: 3, noise: .08, trust: .05, shows: 'Magnetic rock, which often comes with copper and some gold.', how: 'A plane tows a magnetometer. Rock that cooled from melt holds iron minerals that bend the Earth\'s field, and copper is often found with them.' },
  rad:  { name: 'Radiation scan', from: 1948, area: 5, cost: 80e3, days: 6, blur: 2, noise: .1, trust: 0, shows: 'Uranium near the surface.', how: 'A detector counts gamma rays from the ground. Half a metre of soil hides most of it, so only shallow ore shows.' },
  chem: { name: 'Soil samples', from: 1930, area: 3, cost: 60e3, days: 14, blur: 1.5, noise: .14, trust: 0, shows: 'Traces of copper and gold, and gas leaking from below.', how: 'Hundreds of small bags of soil go to a laboratory. Water moving through ore carries traces of metal up and outwards, leaving a halo larger than the ore.' },
  mt:   { name: 'Resistivity scan', from: 1965, area: 4, cost: 210e3, days: 12, blur: 4, noise: .08, trust: .05, shows: 'Hot salty water, which holds lithium or can make power.', how: 'Natural electric currents in the ground are measured at the surface. Salty water carries current well, so hot brine shows up as an easy path.' },
  s2d:  { name: '2D seismic line', from: 1927, area: 'line', cost: 380e3, days: 14, noise: .3, sigma: 26, trust: .62, shows: 'One slice through the layers, 12 km long.', how: 'Heavy trucks shake the ground and thousands of microphones record the echoes. Each change of rock sends some sound back. The time it takes gives the depth.' },
  s3d:  { name: '3D seismic', from: 1985, area: 3, cost: 2.1e6, days: 35, noise: .12, sigma: 11, trust: .86, shows: 'The shape of every layer, and bright spots that may be gas or oil.', how: 'Shot on a tight grid, so a computer can rebuild the whole volume. Gas in the pores slows sound and gives a strong echo, called a bright spot. Some bright spots are only a little gas in water.' },
  core: { name: 'Core hole', from: 1900, area: 'point', cost: 70e3, days: 7, trust: 0, shows: 'The real rock down to 500 m at one point. Proves an ore body.', how: 'A hollow diamond bit cuts a cylinder of rock that is laid out in boxes and tested. It gives the grade at that point and no other.' },
};

// Drilling rigs. from and to: the years it can be hired. rop: metres a day in average rock. day: cost of a day. sea: deepest water it can work in.
export const RIGS = {
  cable:  { name: 'Cable tool rig', from: 1900, to: 1955, rop: 22, day: 15e3, move: 90e3, max: 1300, sea: 0, risk: 1.7, how: 'A heavy chisel is lifted and dropped, over and over. Slow, cheap, and nothing holds back a gusher.' },
  rotary: { name: 'Rotary rig', from: 1915, rop: 95, day: 48e3, move: 380e3, max: 3700, sea: 0, risk: 1, how: 'A turning bit grinds the rock. Mud pumped down the pipe carries the chips up and its weight holds back gas.' },
  top:    { name: 'Directional rig', from: 1988, rop: 170, day: 74e3, move: 650e3, max: 3700, sea: 0, risk: .7, side: true, how: 'A motor behind the bit is steered from the surface, so the hole can turn and run sideways along a layer.' },
  jackup: { name: 'Jack-up rig', from: 1955, rop: 130, day: 180e3, move: 2.2e6, max: 3700, sea: 110, risk: .9, side: true, how: 'A barge that lowers its legs to the sea bed and lifts itself clear of the waves.' },
  ship:   { name: 'Drillship', from: 1975, rop: 140, day: 420e3, move: 5e6, max: 3700, sea: 3000, risk: .9, side: true, how: 'Holds its place over the well with computer-driven propellers, in water too deep for legs.' },
};
export const MUD = {
  light: { name: 'Light', drill: 1.15, kick: 2.2, loss: .5, text: 'Drills faster. Less able to hold back gas.' },
  mid: { name: 'Normal', drill: 1, kick: 1, loss: 1, text: 'A fair balance.' },
  heavy: { name: 'Heavy', drill: .82, kick: .3, loss: 2.2, text: 'Holds back gas. Can crack weak rock and drain away.' },
};
export const CASING = {
  basic: { name: 'Basic', perM: 260, bad: 1.6, text: 'Cheap steel, few safety valves.' },
  full: { name: 'Full', perM: 520, bad: .55, text: 'More steel and cement, and a blowout preventer.' },
};

// Trouble while drilling. odds: chance a day in the rock it belongs to. days and cost are what it takes to put right.
// what, why and fix are shown to the player, so keep them plain and true.
export const TROUBLE = {
  kick: { name: 'Gas kick', odds: .05, by: 'kick', where: { pay: true }, days: [1, 3], cost: [60e3, 260e3], what: 'Gas is pushing into the hole.', why: 'The gas in this rock is at higher pressure than the column of mud above it, so it flows in and pushes the mud up.', fix: 'The crew shut the valves at the top, then pump in heavier mud until the hole is quiet.' },
  loss: { name: 'Mud losses', odds: .04, by: 'loss', where: { rock: ['limestone', 'sandstone'] }, days: [1, 4], cost: [30e3, 140e3], what: 'Mud is draining away into the rock.', why: 'Limestone has cracks and caves, and heavy mud can split weak rock. Mud that leaves the hole does not come back.', fix: 'They pump in flakes, fibres and nutshells to plug the cracks, then mix new mud.' },
  stuck: { name: 'Stuck pipe', odds: .022, where: { rock: ['shale', 'source', 'salt'] }, days: [2, 8], cost: [40e3, 320e3], what: 'The drill pipe will not turn or move.', why: 'Shale swells when it gets wet and salt slowly creeps, so the hole closes in around the pipe.', fix: 'They jar the pipe with a sliding hammer. If that fails they cut it, leave it and drill around.' },
  bit: { name: 'Worn bit', odds: .06, where: { rock: ['granite', 'limestone'] }, days: [1, 2], cost: [25e3, 70e3], what: 'Progress has slowed to a crawl.', why: 'Hard rock has blunted the teeth on the bit.', fix: 'All the pipe is pulled out, a new bit goes on, and it all goes back. This is called a round trip.' },
  cave: { name: 'Hole caving in', odds: .03, where: { rock: ['soil', 'coal'] }, days: [1, 3], cost: [15e3, 60e3], what: 'Loose rock is falling into the hole.', why: 'Sand and coal near the surface do not hold themselves up.', fix: 'They run steel casing down early and cement it in place.' },
  blow: { name: 'Blowout', odds: .0035, by: 'kick', where: { pay: true }, days: [12, 40], cost: [1.2e6, 5e6], bad: true, what: 'Oil and gas are roaring out of the hole.', why: 'A kick was not caught in time. With nothing holding it back, the whole pressure of the reservoir comes up the well.', fix: 'Specialists cap the well. You pay for them, the clean-up and a fine.' },
};

// What to do with a finished hole.
export const COMPLETE = {
  natural: { name: 'Perforate', from: 1900, cost: 260e3, how: 'Small charges punch holes through the steel into the rock, and fluid flows in by itself.' },
  frac: { name: 'Frack', from: 1949, cost: 220e3, stage: 145e3, water: 45000, how: 'Water and sand are pumped in hard enough to crack the rock. The sand stays behind and props the cracks open so that fluid can reach the well.' },
};

// Buildings. takes and gives are flows; keep: storage in barrels; push: pressure it adds, in bar.
// run: cost a day. recipe: turns one flow into goods.
export const BUILDINGS = {
  office: { name: 'Field office', from: 1900, cost: 1.4e6, run: 1500, anywhere: true, still: true, text: 'Work within 6 km costs the normal price. Further out it costs up to 40% more.' },
  jack: { name: 'Pump jack', from: 1900, cost: 95e3, run: 160, onWell: true, lift: 700, text: 'Lifts oil when the well can no longer push it up by itself. Up to 700 barrels a day.' },
  esp: { name: 'Electric pump', from: 1960, cost: 340e3, run: 900, onWell: true, lift: 6000, text: 'A motor and pump down the hole. Up to 6,000 barrels a day.' },
  sep: { name: 'Separator', from: 1900, cost: 180e3, run: 220, takes: ['raw'], gives: ['oil', 'gas', 'water'], out: 6, cap: 9000, text: 'Splits what comes up into oil, gas and water. Gas with nowhere to go is burned; water is carted away.' },
  tank: { name: 'Tank battery', from: 1900, cost: 120e3, run: 90, takes: ['oil'], gives: ['oil'], keep: 9000, out: .6, text: 'Holds 9,000 barrels. Trucks collect from it. Oil leaves by pipe with almost no pressure, so only downhill.' },
  pump: { name: 'Pump station', from: 1900, cost: 420e3, run: 700, takes: ['oil', 'water', 'brine'], gives: 'same', out: 45, cap: 60000, text: 'Pushes liquid up to about 45 bar. That is enough to climb roughly 500 m.' },
  comp: { name: 'Compressor', from: 1920, cost: 650e3, run: 1100, takes: ['gas'], gives: 'same', out: 70, cap: 60000, text: 'Squeezes gas so it can travel a long way through a pipe.' },
  inject: { name: 'Disposal well', from: 1930, cost: 900e3, run: 500, takes: ['water'], gives: [], cap: 12000, text: 'Puts salty water back deep underground, which is much cheaper than carting it away.' },
  helium: { name: 'Helium plant', from: 1920, cost: 5.5e6, run: 5200, takes: ['gas'], gives: ['gas'], out: 25, cap: 20000, makes: 'helium', text: 'Freezes gas until only the helium is left. Worth it if the gas holds more than about 0.5%.' },
  lith: { name: 'Lithium plant', from: 1975, cost: 9e6, run: 9000, takes: ['brine'], gives: ['water'], out: 4, cap: 30000, makes: 'lithium', text: 'Takes lithium out of brine from deep wells.' },
  geo: { name: 'Geothermal plant', from: 1960, cost: 7e6, run: 2600, takes: ['brine'], gives: ['water'], out: 4, cap: 40000, makes: 'power', text: 'Uses the heat of deep brine to make electricity.' },
  mine: { name: 'Mine', from: 1900, cost: 6e6, run: 3000, onOre: true, text: 'Digs a proved ore body. Trucks take the product to the rail yard.' },
};

// Pipe sizes: d inside diameter in metres, perKm cost today.
export const PIPES = {
  p3: { name: '3 inch', d: .078, perKm: 55e3, from: 1900 },
  p6: { name: '6 inch', d: .154, perKm: 120e3, from: 1900 },
  p12: { name: '12 inch', d: .305, perKm: 310e3, from: 1930 },
  p24: { name: '24 inch', d: .59, perKm: 800e3, from: 1950 },
};

// Places at the edge of the map that buy. diff: their price against the market. tie: cost to connect a pipe.
export const BUYERS = [
  { key: 'rail', name: 'North rail yard', takes: { oil: .9, coal: 1, copper: 1, gold: 1, uranium: 1, lithium: 1 }, cap: { oil: 6000 }, tie: 60e3, side: 0, from: 1900, text: 'Pays 10% under the market for oil, but the connection is cheap. All ore goes from here.' },
  { key: 'refinery', name: 'Refinery', takes: { oil: 1.03 }, cap: { oil: 40000 }, tie: 450e3, side: 1, from: 1900, text: 'Pays 3% over the market, with room for all you can send.' },
  { key: 'gasline', name: 'South gas main', takes: { gas: 1, helium: 1 }, cap: { gas: 200000 }, tie: 350e3, side: 2, from: 1900, text: 'The national gas network. It will not take gas that arrives at under 20 bar.', need: 20 },
  { key: 'rail', name: 'South rail yard', takes: { oil: .9, coal: 1, copper: 1, gold: 1, uranium: 1, lithium: 1 }, cap: { oil: 6000 }, tie: 60e3, side: 2, from: 1900, text: 'Pays 10% under the market for oil, but the connection is cheap. All ore goes from here.' },
  { key: 'gasline', name: 'North gas main', takes: { gas: 1, helium: 1 }, cap: { gas: 200000 }, tie: 350e3, side: 0, from: 1900, text: 'The national gas network. It will not take gas that arrives at under 20 bar.', need: 20 },
];

// Cities, two in each kind of country. people is a range. They are buyers too, placed by geology.js.
export const CITIES = { each: 2, people: [[60e3, 160e3], [6e3, 40e3]], tie: 90e3, takes: { gas: 1.2, oil: .97, power: 1 }, cap: { gas: 4000, oil: 1500 }, names: ['Harrow', 'Millbrook', 'Port Selby', 'Cold Bay', 'Red Mesa', 'Fairlight', 'Easton', 'Norwick', 'Dunmore', 'Saltash', 'Bellamy', 'Copper Hill', 'Whitford', 'Sandy Cross', 'Larkspur', 'Ironwood'] };

export const RIVALS = [
  { name: 'Halloran Oil', colour: '#c0392b', nerve: .7 },
  { name: 'Meridian Energy', colour: '#7d4bb3', nerve: .45 },
  { name: 'Bluestem Resources', colour: '#1f7fa8', nerve: .3 },
];
export const YOU = '#f4f4f0';

export const TRUCK = { perKm: .55, base: 2.2, cap: 900 };   // dollars a barrel, barrels a day from one tank battery
export const CART = 3.4;       // a barrel of water taken away by truck
export const FLARE = .35;      // fine for a thousand cubic feet of gas burned
export const LEASE = { cost: 110e3, rent: 34, sea: 2.6 };   // to sign, then rent a day per block

// ---- Fracking, waste water and people ----
// Limits and prices of a frack job, for one stage. water in barrels, sand in tonnes, press in bar for each metre of depth.
// Prices are today's money: set for the crew, pump for the pumps, fresh and used for a barrel of water, sandCost a tonne.
export const FRACK = { water: [2000, 16000, 500], sand: [40, 400, 10], press: [.15, .27], set: 55e3, pump: 30e3, push: 25e3, fresh: 2.2, used: .3, sandCost: 110, test: 60e3, apart: 100 };
export const PRESETS = {
  low: { name: 'Low cost', text: 'Fewer stages, shorter cracks. For when money is tight, or another well or a fault is close.', stages: .75, water: 6500 },
  mid: { name: 'Balanced', text: 'One stage every 100 m and a normal amount of water. A good first choice.', stages: 1, water: 8000 },
  big: { name: 'Go big', text: 'Stages close together and a lot of water. Worth it in rich or brittle rock, wasted in poor soft rock.', stages: 1.2, water: 12000 },
};
// Salty water. clean: cost of a barrel made fit to use again. haul: cost of a barrel trucked to another of your disposal wells.
export const WASTE = { rules: 1974, pond: 260e3, hold: 160000, clean: 1.1, cleanDay: 3000, haul: 1.4 };
// These come from pumping, not drilling, so they have no odds here and belong to no rock.
Object.assign(TROUBLE, {
  quake: { name: 'Tremor damage', odds: 0, where: { rock: [] }, days: [0, 0], cost: [0, 0], what: 'The ground shook hard enough to crack walls and break windows.', why: 'Water pumped underground raises the pressure in the rock. In an old crack, called a fault, that pressure pushes the two sides apart so they can slip.', fix: 'You pay for the repairs. Pumping less, or somewhere further from the fault, lets the pressure fall over the next few months.' },
  hit: { name: 'Cracks reached another well', odds: 0, where: { rock: [] }, days: [0, 0], cost: [0, 0], what: 'Water and sand from the frack burst into a well next door.', why: 'Cracks take the easy way. Rock that has already been drained is weaker, so new cracks run towards it.', fix: 'The other well has to be cleaned out, and it never gives quite as much again. Leave more room, or use less water.' },
});

// Experts. wage is a year's pay in today's money for someone half way up the scale.
export const ROLES = {
  geo: { name: 'Chief geologist', wage: 250e3, text: 'Reads scans better, so the odds are closer to the truth. Can tell some false bright spots from real ones.' },
  boss: { name: 'Drilling boss', wage: 240e3, text: 'Drills faster, meets less trouble, and puts it right for less money.' },
  eng: { name: 'Engineer', wage: 270e3, text: 'Gets more out of every well and pump, and knows better how rock will crack.' },
  deal: { name: 'Dealmaker', wage: 260e3, text: 'Gets land for less, sells for a little more, and is trusted by the bank.' },
};
// for: which roles can have it. Numbers are changes to what that person does; people.js and its callers read them.
export const QUIRKS = {
  careful: { name: 'Careful but slow', for: ['boss'], speed: -.08, trouble: -.2, text: 'Drills 8% slower, with a fifth less trouble.' },
  hasty: { name: 'Always in a hurry', for: ['boss'], speed: .1, trouble: .18, text: 'Drills 10% faster, with 18% more trouble.' },
  calm: { name: 'Calm in a crisis', for: ['boss'], bill: -.2, text: 'Putting trouble right costs a fifth less.' },
  hopeful: { name: 'Hopeful', for: ['geo'], bias: .035, text: 'Tends to rate the odds a few points too high.' },
  gloomy: { name: 'Expects the worst', for: ['geo'], bias: -.035, text: 'Tends to rate the odds a few points too low.' },
  shale: { name: 'Knows shale', for: ['geo', 'eng'], rock: .25, text: 'Judges black shale and how it cracks much better than most.' },
  thrifty: { name: 'Hates waste', for: ['eng'], frack: -.06, text: 'Frack jobs cost 6% less.' },
  tinker: { name: 'Never stops tinkering', for: ['eng'], pump: .08, wage: 1.08, text: 'Pumps lift 8% more, but the spare parts add to the pay.' },
  hard: { name: 'Hard bargainer', for: ['deal'], lease: .06, loan: -.1, text: 'Land costs a further 6% less, but the bank lends 10% less.' },
  charming: { name: 'Knows every banker', for: ['deal'], loan: .15, text: 'The bank lends 15% more.' },
  tastes: { name: 'Expensive tastes', for: ['geo', 'boss', 'eng', 'deal'], skill: .1, wage: 1.35, text: 'Better than most at the work, but hotels and dinners add a third to the pay.' },
  teacher: { name: 'Born teacher', for: ['geo', 'boss', 'eng', 'deal'], teach: .6, text: 'Your other experts learn much faster.' },
  loyal: { name: 'Loyal', for: ['geo', 'boss', 'eng', 'deal'], leave: .2, text: 'Rarely listens to offers from other companies.' },
  restless: { name: 'Restless', for: ['geo', 'boss', 'eng', 'deal'], leave: 2.5, wage: .85, text: 'Works for less, but is easily tempted away.' },
  quick: { name: 'Quick learner', for: ['geo', 'boss', 'eng', 'deal'], learn: 1.9, text: 'Gets better at the work about twice as fast.' },
};
export const NAMES = {
  first: ['Amara', 'Ben', 'Chidi', 'Dolores', 'Elias', 'Farah', 'Gordon', 'Hana', 'Ivor', 'Jaya', 'Kofi', 'Lena', 'Mateo', 'Nell', 'Omar', 'Priya', 'Quentin', 'Rosa', 'Stefan', 'Tala', 'Uma', 'Viktor', 'Wen', 'Ximena', 'Yusuf', 'Zofia'],
  last: ['Abara', 'Bergstrom', 'Castellano', 'Dhillon', 'Eriksen', 'Fairweather', 'Grzywacz', 'Haddad', 'Iyer', 'Jankowski', 'Kimura', 'Lindqvist', 'MacRae', 'Nwosu', 'Oyelaran', 'Petrov', 'Quispe', 'Rahman', 'Sutherland', 'Tran', 'Ueda', 'Vasquez', 'Whitlock', 'Yilmaz', 'Zhou'],
};
