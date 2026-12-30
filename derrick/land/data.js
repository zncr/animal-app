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
  petrol:  { name: 'Petrol', unit: 'bbl', units: 'barrels', price: 107, swing: .08, follow: ['oil', .8], colour: '#d9822b' },   // follow: moves with that good by that much
  diesel:  { name: 'Diesel', unit: 'bbl', units: 'barrels', price: 107, swing: .08, follow: ['oil', .8], colour: '#8a6d3b' },
  heating: { name: 'Heating oil', unit: 'bbl', units: 'barrels', price: 97, swing: .08, follow: ['oil', .8], colour: '#b5523b' },
  plastics:{ name: 'Plastics', unit: 't', units: 'tonnes', price: 1450, swing: .12, follow: ['oil', .45], colour: '#4f86c6' },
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
  petrol:  { name: 'Petrol', colour: '#d9822b', density: 745 },
  diesel:  { name: 'Diesel', colour: '#8a6d3b', density: 840 },
  heating: { name: 'Heating oil', colour: '#b5523b', density: 830 },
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
  s2d:  { name: '2D seismic', from: 1927, area: 'line', cost: 430e3, days: 14, noise: .3, sigma: 26, trust: .62, shows: 'Six slices through the layers, in a grid 4 km wide.', how: 'Heavy trucks shake the ground and thousands of microphones record the echoes. Each change of rock sends some sound back. The time it takes gives the depth.' },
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
  pump: { name: 'Pump station', from: 1900, cost: 420e3, run: 700, takes: ['oil', 'petrol', 'diesel', 'heating', 'water', 'brine'], gives: 'same', out: 45, cap: 60000, text: 'Pushes liquid up to about 45 bar. That is enough to climb roughly 500 m.' },
  comp: { name: 'Compressor', from: 1920, cost: 650e3, run: 1100, takes: ['gas'], gives: 'same', out: 70, cap: 60000, text: 'Squeezes gas so it can travel a long way through a pipe.' },
  inject: { name: 'Disposal well', from: 1930, cost: 900e3, run: 500, takes: ['water'], gives: [], cap: 20000, text: 'Puts salty water back deep underground, which is much cheaper than carting it away.' },
  helium: { name: 'Helium plant', from: 1920, cost: 5.5e6, run: 5200, takes: ['gas'], gives: ['gas'], out: 25, cap: 20000, makes: 'helium', text: 'Freezes gas until only the helium is left. Worth it if the gas holds more than about 0.5%.' },
  lith: { name: 'Lithium plant', from: 1975, cost: 9e6, run: 9000, takes: ['brine'], gives: ['water'], out: 4, cap: 30000, makes: 'lithium', text: 'Takes lithium out of brine from deep wells.' },
  geo: { name: 'Geothermal plant', from: 1960, cost: 7e6, run: 2600, takes: ['brine'], gives: ['water'], out: 4, cap: 40000, makes: 'power', text: 'Uses the heat of deep brine to make electricity.' },
  port: { name: 'Export port', from: 1900, cost: 5.5e6, run: 4200, takes: ['oil', 'petrol', 'diesel'], gives: [], anywhere: true, shore: true, store: 500e3, text: 'Stores up to 500,000 barrels of each fuel for ships to take abroad. Must stand by the sea.' },
  wind: { name: 'Wind farm', from: 1985, cost: 15e6, run: 1400, still: true, mw: 20, apart: 7, text: 'Five turbines. Best on hills and by the coast. Makes power day and night, but only when it blows.' },
  seawind: { name: 'Offshore wind farm', from: 2000, cost: 42e6, run: 5200, still: true, mw: 40, apart: 9, atSea: 70, text: 'Stronger, steadier wind. Dear to build, and the sea must be under 70 m deep.' },
  solar: { name: 'Solar farm', from: 1995, cost: 11e6, run: 500, still: true, mw: 22, apart: 4, text: 'Best in the desert and in summer. Dear at first, and cheaper every year.' },
  battery: { name: 'Battery store', from: 2012, cost: 5e6, run: 500, still: true, anywhere: true, keep: 220, text: 'Keeps wind and solar power for the evening, when it sells for 35% more.' },
  ccs: { name: 'Carbon store', from: 2000, cost: 9e6, run: 2600, still: true, onOld: true, buries: 450, text: 'Pumps carbon dioxide from factories down an old well for good. Paid by the tonne once carbon has a price.' },
  refine: { name: 'Your refinery', from: 1900, cost: 3.6e6, run: 1500, takes: ['oil'], gives: ['petrol', 'diesel', 'heating'], out: 25, cap: 2000, upto: 3, text: 'Boils up to 2,000 barrels of crude a day into petrol, diesel and heating oil, which cities pay more for. Bring crude by pipe. You can add units later, and own up to three.' },
  flood: { name: 'Water flood', from: 1930, cost: 1.3e6, run: 1500, takes: ['water'], gives: [], cap: 9000, lifts: true, text: 'Pumps water into the edge of a tired oil field and pushes the oil towards your wells. Takes your own salty water too, which saves carting it.' },
  gasflood: { name: 'Carbon dioxide flood', from: 1972, cost: 3.2e6, run: 3600, still: true, lifts: true, buries: 110, text: 'Pumps carbon dioxide into a tired oil field. It thins the oil that water leaves behind. Once carbon has a price you are paid for what stays down.' },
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
  { key: 'rail', name: 'North rail yard', takes: { oil: .9, coal: 1, copper: 1, gold: 1, uranium: 1, lithium: 1, petrol: .9, diesel: .9, heating: .9, plastics: .92 }, cap: { oil: 6000, petrol: 2500, diesel: 2000, heating: 1500, plastics: 80 }, tie: 60e3, side: 0, from: 1900, text: 'Pays 10% under the market for oil and fuel, but the connection is cheap. All ore goes from here.' },
  { key: 'refinery', name: 'Refinery', takes: { oil: 1.03 }, cap: { oil: 40000 }, tie: 450e3, side: 1, from: 1900, text: 'Pays 3% over the market, with room for all you can send.' },
  { key: 'gasline', name: 'South gas main', takes: { gas: 1, helium: 1 }, cap: { gas: 200000 }, tie: 350e3, side: 2, from: 1900, text: 'The national gas network. It will not take gas that arrives at under 20 bar.', need: 20 },
  { key: 'rail', name: 'South rail yard', takes: { oil: .9, coal: 1, copper: 1, gold: 1, uranium: 1, lithium: 1, petrol: .9, diesel: .9, heating: .9, plastics: .92 }, cap: { oil: 6000, petrol: 2500, diesel: 2000, heating: 1500, plastics: 80 }, tie: 60e3, side: 2, from: 1900, text: 'Pays 10% under the market for oil and fuel, but the connection is cheap. All ore goes from here.' },
  { key: 'gasline', name: 'North gas main', takes: { gas: 1, helium: 1 }, cap: { gas: 200000 }, tie: 350e3, side: 0, from: 1900, text: 'The national gas network. It will not take gas that arrives at under 20 bar.', need: 20 },
];

// Cities, two in each kind of country. people is a range. They are buyers too, placed by geology.js.
// What they really want each day comes from WANT below; cap here only says which goods have a limit.
export const CITIES = { each: 2, people: [[60e3, 160e3], [6e3, 40e3]], tie: 90e3, takes: { gas: 1.2, power: 1, petrol: 1.03, diesel: 1.03, heating: 1.03, plastics: 1, oil: .97 }, cap: { gas: 4000, power: 4000, petrol: 3000, diesel: 1500, heating: 1500, plastics: 40, oil: 1500 }, names: ['Harrow', 'Millbrook', 'Port Selby', 'Cold Bay', 'Red Mesa', 'Fairlight', 'Easton', 'Norwick', 'Dunmore', 'Saltash', 'Bellamy', 'Copper Hill', 'Whitford', 'Sandy Cross', 'Larkspur', 'Ironwood'] };

// nerve: how ready to bid, borrow and drill. skill: how well they read the ground. puff: how far they talk up their own
// reserves. hostile: how likely to try to buy you. home: the country they work in; null means wherever you started.
export const RIVALS = [
  { name: 'Halloran Oil', colour: '#c0392b', nerve: .8, skill: .4, puff: 1.55, hostile: 1, home: 'desert', cash: 11e6, about: 'Loud and in a hurry. Drills on a hunch and boasts about the result.' },
  { name: 'Meridian Energy', colour: '#7d4bb3', nerve: .6, skill: .8, puff: 1, hostile: .7, home: 'coast', cash: 22e6, about: 'Large, careful and well paid. Its scientists are the best of the five.' },
  { name: 'Bluestem Resources', colour: '#1f7fa8', nerve: .4, skill: .65, puff: .8, hostile: .2, home: 'plains', cash: 10e6, about: 'A cautious family firm. It tends to find more than it admits to.' },
  { name: 'Northlight Petroleum', colour: '#3f7d3a', nerve: .55, skill: .55, puff: 1.2, hostile: .5, home: 'arctic', cash: 16e6, about: 'Used to the cold and to long waits. Patient, but it will pay for land it likes.' },
  { name: 'Caddo and Sons', colour: '#b06a12', nerve: .7, skill: .5, puff: 1.3, hostile: .4, home: null, cash: 8e6, about: 'Small, local and quick. It follows other people\'s luck.' },
];
export const YOU = '#f4f4f0';

export const TRUCK = { perKm: .55, base: 2.2, cap: 900 };   // dollars a barrel, barrels a day from one tank battery
export const CART = 3.4;       // a barrel of water taken away by truck
export const FLARE = .35;      // fine for a thousand cubic feet of gas burned
export const LEASE = { cost: 110e3, rent: 34, sea: 2.6 };   // to sign, then rent a day per block

// ---- Cities, refining, upkeep and events ----
// What one person uses in a day, by year. Units as in GOODS. Between the years it changes evenly.
export const WANT = {
  oil:      [[1900, .004], [1930, .004], [1960, 0]],
  petrol:   [[1900, .0002], [1910, .0015], [1930, .012], [1960, .025], [2025, .026], [2060, .012]],
  diesel:   [[1912, 0], [1925, .001], [1950, .008], [2000, .013], [2025, .013], [2060, .009]],
  heating:  [[1900, .008], [1950, .01], [1980, .006], [2025, .0035], [2060, .001]],
  gas:      [[1900, .008], [1930, .02], [1970, .06], [2025, .055], [2060, .04]],
  power:    [[1900, .0003], [1930, .002], [1970, .013], [2025, .021], [2060, .034]],
  plastics: [[1939, 0], [1950, .00001], [1980, .00015], [2025, .00028]],
};
// Seasons: the share by which use rises in the middle of winter and falls in the middle of summer. Petrol is the other way round.
export const SEASON = { gas: .55, heating: .6, petrol: -.14, power: .08 };
// How each kind of country differs from the average.
export const TASTE = { plains: {}, coast: { heating: .9 }, desert: { gas: .5, heating: .3, power: 1.35, petrol: 1.1 }, arctic: { gas: 1.6, heating: 1.8, petrol: .9, power: 1.2 } };
// World oil use in millions of barrels a day. A find matters less to the price in a larger world.
export const WORLD_OIL = [[1900, .4], [1930, 4], [1950, 10], [1973, 56], [2000, 76], [2025, 103], [2060, 90]];
// How strongly each good feels good and bad times in the world.
export const CYCLE = { oil: 1.7, gas: 1, coal: 1.1, copper: 1.7, lithium: 1.3, uranium: .3, gold: -.7, power: .5, plastics: .8 };

// The refinery. most: the largest share of a barrel each product can be. all: how much of a barrel can become products.
// The rest is heavy leftovers, sold cheaply for road tar and boiler fuel, and a little is burned to heat the still.
export const REFINE = { most: { petrol: .3, diesel: .35, heating: .45, plastics: 0 }, all: .7, lost: .05, left: .5, perBbl: 2.2, tonne: .13, trucks: 1500 };
export const UNITS = {
  still: { name: 'Second still', from: 1900, cost: 2.2e6, run: 1000, cap: 3000, text: 'Takes 3,000 more barrels a day.', how: 'Crude is boiled in a tall tower. Light parts rise to the top and heavy parts stay low, so each product is drawn off at its own height.' },
  crack: { name: 'Cracker', from: 1913, cost: 2.8e6, run: 900, most: { petrol: .25, diesel: .1 }, all: .15, text: 'Turns heavy leftovers into more petrol and diesel.', how: 'Heavy oil is made of long molecules. Heat and a catalyst snap them into shorter ones, and short ones are petrol.' },
  sulphur: { name: 'Sulphur remover', from: 1950, cost: 1.5e6, run: 500, most: { diesel: .15 }, all: .02, clean: true, text: 'Allows more diesel. From 1995 cities pay 6% less for petrol and diesel that still have sulphur in them.', how: 'Hydrogen is mixed with hot fuel. It grabs the sulphur, which would otherwise come out of exhausts and make acid rain.' },
  plastic: { name: 'Plastics unit', from: 1940, cost: 4.6e6, run: 1500, most: { plastics: .25 }, all: .02, text: 'Turns up to a quarter of each barrel into plastic pellets, which leave by truck.', how: 'Steam as hot as 850 degrees breaks light oil into small gas molecules. A second step joins them into very long chains, and that is plastic.' },
};

// How well you look after things. cost multiplies the running costs of buildings. wear is where the state of the kit settles, 0 good to 1 bad.
export const UPKEEP = {
  low: { name: 'Low', cost: .75, wear: .9, text: 'Saves a quarter of running costs. Things break about twice as often.' },
  normal: { name: 'Normal', cost: 1, wear: .4, text: 'What most companies do.' },
  high: { name: 'High', cost: 1.45, wear: .08, text: 'Costs 45% more to run. Prevents most accidents.' },
};
// How rough events are. odds and size are for bad ones. warn: the chance that serious trouble shows signs first.
// gap: fewest days between two serious ones. insure: the largest bill, as a share of the cash you hold.
export const HARSH_RULES = {
  gentle: { odds: .5, good: 1.4, size: .35, warn: 1, gap: 120, insure: .06 },
  fair: { odds: 1, good: 1, size: 1, warn: 1, gap: 60, insure: .2 },
  brutal: { odds: 1.6, good: .8, size: 2.2, warn: .4, gap: 12, insure: 9 },
};

// Events. odds: chance in a year. from, to: years. months: 0 is January. where: kinds of country.
// need: what you must own for it to happen; it strikes one of those, or all of them in one kind of country if wide is set.
// hard: serious, so there are signs first, and prep is what you can do about it. rate 'wear' means upkeep decides the odds.
// do: price (share up or down), demand (times), tax (share of sales), cost (times), slump (world demand), bill and gift
// (today's dollars), shut (days), rigs (days lost), wear, wreck (can destroy the building when brutal). days: how long the rest lasts.
// ask: a question with answers. Each answer has its own do, and may have a price, bill, that must be paid at once.
export const EVENTS = {
  // The economy
  slump: { group: 'world', name: 'Hard times', odds: .1, days: [350, 600], do: { slump: -.09 }, what: 'Factories are laying people off and everyone is buying less.', how: 'When people earn less they drive less and buy less. Oil and copper prices fall further than most, because wells and mines keep producing all the same.' },
  boom: { group: 'world', name: 'Good times', good: true, odds: .1, days: [300, 500], do: { slump: .06 }, what: 'Factories are busy and wages are rising. The world wants more of almost everything.', how: 'New wells and mines take years to open, so when demand rises quickly the price has to rise too.' },
  stores: { group: 'world', name: 'Storage is filling up', odds: .12, days: [150, 280], do: { price: { oil: -.2 } }, what: 'Oil tanks across the country are nearly full, and buyers are in no hurry.', how: 'Oil that cannot be stored must be sold today, whatever it fetches.' },
  bitter: { group: 'world', name: 'Bitter winter', good: true, odds: .22, months: [10, 11, 0], days: [60, 100], do: { price: { gas: .35, heating: .2 }, demand: { gas: 1.3, heating: 1.35 } }, what: 'Homes are burning far more gas and heating oil than usual.', how: 'Most gas and heating oil is burned to keep people warm, so the weather moves the price more than anything else.' },
  mild: { group: 'world', name: 'Mild winter', odds: .2, months: [10, 11, 0], days: [70, 120], do: { price: { gas: -.25, heating: -.15 }, demand: { gas: .75, heating: .7 } }, what: 'Gas stores are still nearly full in the middle of winter.', how: 'Gas is stored in summer for the cold months. If the cold never comes, the stores have to be sold off.' },
  motors: { group: 'world', name: 'Cars for everyone', good: true, odds: .14, from: 1908, to: 1960, days: [400, 700], do: { demand: { petrol: 1.35 }, price: { petrol: .12 } }, what: 'Cheap cars are rolling off the lines, and every one of them needs petrol.', how: 'Petrol was once poured away as waste from making lamp oil. The car made it the most wanted part of the barrel.' },
  electric: { group: 'world', name: 'Electric cars sell out', odds: .16, from: 2012, days: [400, 700], do: { demand: { petrol: .85, power: 1.12 }, price: { lithium: .3 } }, what: 'Drivers are switching. Cities want less petrol and more electricity, and battery makers want lithium.', how: 'A car battery holds about 8 kg of lithium. The power to charge it still has to be made somewhere.' },
  wiring: { group: 'world', name: 'Building boom', good: true, odds: .12, days: [200, 350], do: { price: { copper: .22 } }, what: 'New wiring everywhere, and not enough copper.', how: 'A house holds about 100 kg of copper in its wires and pipes. A new mine takes ten years to open.' },
  battery: { group: 'world', name: 'Battery rush', good: true, odds: .16, from: 1995, days: [200, 400], do: { price: { lithium: .4 } }, what: 'Factories are signing for lithium years ahead.', how: 'Lithium is the lightest metal, so it stores more power for its weight than anything else in a battery.' },
  reactors: { group: 'world', name: 'New reactors ordered', good: true, odds: .1, from: 1955, days: [300, 500], do: { price: { uranium: .35 } }, what: 'Power companies are stocking up on uranium.', how: 'A reactor runs for a year or two on one load of fuel, so companies buy it long before they need it.' },
  nervous: { group: 'world', name: 'Nervous investors', good: true, odds: .12, days: [150, 300], do: { price: { gold: .18 } }, what: 'Shares are falling and gold is rising.', how: 'Gold does not rust or go bankrupt, so people buy it when they trust nothing else.' },
  steel: { group: 'world', name: 'Steel mills at full heat', good: true, odds: .12, to: 1975, days: [200, 350], do: { price: { coal: .25 } }, what: 'Railways and steelworks are buying all the coal they can get.', how: 'It takes most of a tonne of coal to make a tonne of steel.' },
  plastic: { group: 'world', name: 'Everything is plastic', good: true, odds: .16, from: 1950, to: 1990, days: [300, 600], do: { demand: { plastics: 1.5 }, price: { plastics: .2 } }, what: 'Buckets, toys, bags and chairs: shops cannot get enough plastic.', how: 'Plastic is light, cheap and can be moulded into any shape, so it replaced wood, tin and glass.' },
  helium: { group: 'world', name: 'Helium runs short', good: true, odds: .1, from: 1955, days: [200, 400], do: { price: { helium: .35 } }, what: 'A large helium plant has closed, and hospitals are looking for more.', how: 'Hospital scanners are cooled with liquid helium. Only a few gas fields hold enough to be worth taking out.' },

  // Nature
  storm: { group: 'nature', name: 'Storm at sea', hard: true, wide: true, need: 'sea', odds: .5, months: [6, 7, 8, 9], where: ['coast'], do: { shut: [8, 25], bill: [250e3, 1.1e6], rigs: true }, warn: { days: 9, name: 'A storm is building at sea', text: 'It should reach your platforms in about nine days.' }, prep: { text: 'Fly the crews off and close the valves', bill: 110e3, cut: .2 }, what: 'Waves have battered your platforms.', how: 'Warm sea water feeds the wind. Waves hit the legs of a platform with the weight of a loaded lorry, and the wells are shut so that nothing leaks if a pipe snaps.' },
  freeze: { group: 'nature', name: 'Deep freeze', hard: true, wide: true, need: 'site', odds: .4, months: [11, 0, 1], where: ['arctic', 'plains'], do: { shut: [4, 14], bill: [40e3, 200e3], price: { gas: .15 } }, days: [20, 40], warn: { days: 7, name: 'A deep freeze is on the way', text: 'Forecasters expect record cold in about a week.' }, prep: { text: 'Wrap the valves and put heaters on the wells', bill: 35e3, cut: .15 }, what: 'Ice has blocked your wells.', how: 'Water comes up with the oil and gas. In great cold it freezes in the valves and plugs them, as it does in a garden tap.' },
  flood: { group: 'nature', name: 'Flood', hard: true, wide: true, need: 'site', odds: .3, months: [2, 3, 4, 9], where: ['plains', 'coast'], do: { shut: [6, 18], bill: [60e3, 320e3] }, warn: { days: 8, name: 'The rivers are rising', text: 'Heavy rain is running down towards your sites. The water should peak in about eight days.' }, prep: { text: 'Build earth banks round the sites', bill: 45e3, cut: .2 }, what: 'Water has covered your sites.', how: 'Tanks can float off their bases when flood water is higher than the oil inside. Electric motors have to be dried out before they can run again.' },
  dust: { group: 'nature', name: 'Dust storm', hard: true, wide: true, need: 'site', odds: .55, months: [2, 3, 4, 5, 6], where: ['desert'], do: { shut: [3, 9], bill: [30e3, 140e3], rigs: true }, warn: { days: 5, name: 'A wall of dust is coming', text: 'It is about five days away.' }, prep: { text: 'Cover the engines and change every filter', bill: 20e3, cut: .15 }, what: 'Sand is in everything, and nobody can see to work.', how: 'Fine sand gets past the filters and grinds down engines from the inside, so it is cheaper to stop them than to run them.' },
  wildfire: { group: 'nature', name: 'Wildfire', hard: true, wide: true, need: 'site', odds: .2, months: [6, 7, 8], where: ['plains', 'coast'], do: { shut: [5, 15], bill: [50e3, 260e3] }, warn: { days: 6, name: 'Smoke on the horizon', text: 'A grass fire is moving towards your sites.' }, prep: { text: 'Clear a wide strip of bare earth', bill: 30e3, cut: .15 }, what: 'Fire has crossed your land and burned the power lines.', how: 'Fire cannot cross ground with nothing to burn. That is why oil sites are kept as bare gravel.' },
  slide: { group: 'nature', name: 'Landslide', hard: true, need: 'pipe', odds: .1, do: { shut: [18, 40], bill: [40e3, 180e3] }, warn: { days: 12, name: 'Cracks in a hillside', text: 'The ground above one of your pipes is moving slowly.' }, prep: { text: 'Drain the slope and pin it with steel', bill: 50e3, cut: .1 }, what: 'A slope has slipped and taken a pipe with it.', how: 'Rain fills the gaps in the soil and lets the grains slide over each other. Pipes that cross steep ground are most at risk.' },
  thaw: { group: 'nature', name: 'The ice roads melt early', need: 'site', odds: .3, months: [3, 4], where: ['arctic'], days: [40, 80], do: { cost: 1.12 }, what: 'Trucks are stuck, and everything has to come the long way round.', how: 'In the far north, frozen lakes and bogs are the roads. When they melt there is only mud.' },
  calm: { group: 'nature', name: 'A fine dry season', good: true, need: 'site', odds: .25, months: [3, 4, 5, 6], days: [80, 150], do: { cost: .92 }, what: 'Tracks are dry and crews are ahead of time. Work costs 8% less for a while.', how: 'Mud and rain cause more lost days than machines do.' },

  // Accidents
  burst: { group: 'accident', name: 'Pipe burst', hard: true, rate: 'wear', need: 'liquid', odds: .3, do: { shut: [14, 35], bill: [70e3, 420e3] }, warn: { days: 14, name: 'A pipe is wearing thin', text: 'A gauge run through the pipe found rust eating into the wall.' }, prep: { text: 'Cut out the thin length and weld in new pipe', bill: 40e3, cut: 0 }, what: 'A pipe has split and spilled its load across the ground.', how: 'Salty water rusts steel from the inside. The wall gets thinner until the pressure tears it open. The soil has to be dug up and cleaned.' },
  fire: { group: 'accident', name: 'Tank fire', hard: true, rate: 'wear', need: 'tank', odds: .12, do: { shut: [20, 50], bill: [120e3, 650e3], wreck: true }, warn: { days: 10, name: 'Fumes round a tank', text: 'Workers can smell oil vapour. A vent is not sealing.' }, prep: { text: 'Empty the tank and replace the vents', bill: 35e3, cut: 0 }, what: 'A tank battery caught fire.', how: 'Oil gives off vapour, and vapour burns far more easily than oil. One spark, often from lightning or static, is enough.' },
  plant: { group: 'accident', name: 'Fire at the refinery', hard: true, rate: 'wear', need: 'refine', odds: .14, do: { shut: [18, 45], bill: [250e3, 1.2e6], wreck: true }, warn: { days: 12, name: 'A hot spot at the refinery', text: 'One of the furnace tubes is glowing brighter than the others.' }, prep: { text: 'Shut the furnace and fit new tubes', bill: 90e3, cut: .1 }, what: 'A furnace tube split and set fire to the still.', how: 'Carbon builds up inside the tubes, like fur in a kettle. The steel under it overheats, goes soft and bursts.' },
  strike: { group: 'accident', name: 'Strike', hard: true, rate: 'wear', wide: true, need: 'site', odds: .14, do: { shut: [8, 24] }, warn: { days: 15, name: 'The crews are angry', text: 'Pay is late and the kit is poor, they say. They will vote in about two weeks.' }, prep: { text: 'Pay a bonus and mend what they ask for', bill: 90e3, cut: 0 }, what: 'Your workers have walked out in one part of the map, and the sites there are shut.', how: 'A strike costs the workers their wages and costs you your sales. Both sides lose money each day, and that is what brings them back to talk.' },
  injury: { group: 'accident', name: 'A worker is hurt', rate: 'wear', need: 'node', odds: .28, do: { shut: [3, 7], bill: [30e3, 150e3] }, what: 'Someone was caught by a moving part. They will recover, and you pay for their care.', how: 'Most injuries happen when a guard is missing or someone is tired. Work stops until the cause is found.' },
  pumpjam: { group: 'accident', name: 'Pump failure', rate: 'wear', need: 'lift', odds: .4, do: { shut: [5, 12], bill: [15e3, 70e3] }, what: 'The pump in a well has stopped, so nothing comes up.', how: 'Sand comes in with the oil and wears the pump until it jams. All of the rods have to be pulled out to reach it.' },
  leak: { group: 'accident', name: 'Gas leak', rate: 'wear', need: 'sep', odds: .2, do: { shut: [4, 10], bill: [25e3, 120e3] }, what: 'A seal gave way on a separator, and the site was cleared until the gas blew away.', how: 'Seals are rubber, and rubber goes hard with age. Gas is invisible, so the crew find leaks with detectors or soapy water.' },
  roof: { group: 'accident', name: 'Rock fall at the mine', hard: true, rate: 'wear', need: 'mine', odds: .2, do: { shut: [15, 40], bill: [80e3, 420e3] }, warn: { days: 9, name: 'The mine wall is creaking', text: 'Small stones are falling from one side of the mine.' }, prep: { text: 'Bolt the rock and cut the wall back', bill: 45e3, cut: .1 }, what: 'Part of the mine wall came down across the road out.', how: 'Digging takes away what held the rock up. Water in the cracks pushes it out further, so falls often follow rain.' },
  casing: { group: 'accident', name: 'Leaking well casing', rate: 'wear', need: 'well', odds: .16, do: { shut: [6, 16], bill: [40e3, 190e3] }, what: 'Salty water is getting into a well through a hole in its steel lining.', how: 'The lining rusts from outside where the cement is thin. The crew squeeze fresh cement through the hole and let it set.' },
  truck: { group: 'accident', name: 'Truck in a ditch', rate: 'wear', need: 'tank', odds: .22, do: { bill: [20e3, 90e3] }, what: 'A loaded oil truck slid off the road. The driver is fine, the oil is not.', how: 'A half-full tanker is harder to steer than a full one, because the oil sloshes from side to side.' },
  praise: { group: 'accident', name: 'A clean safety check', good: true, need: 'site', upkeep: 'high', odds: .5, do: { gift: [40e3, 160e3] }, what: 'Inspectors found nothing wrong, and your insurer has sent some money back.', how: 'Insurers charge by how likely you are to cost them money. Good upkeep makes that less likely.' },

  // Politics
  oiltax: { group: 'politics', name: 'A new tax on oil and gas', odds: .2, from: 1913, ask: [
    { label: 'Accept it', text: 'Pay 4% of your sales for two years.', do: { tax: .04, days: [730, 730] }, say: 'The tax is 4% of sales for two years.' },
    { label: 'Pay lawyers to fight it', text: 'You may win, and then pay nothing. If you lose, the tax is 6%.', bill: 160e3, chance: .55, do: {}, say: 'The court struck the tax down.', or: { tax: .06, days: [730, 730] }, orSay: 'The court let the tax stand, and it is 6% for two years.' }], what: 'The state wants a share of what comes out of the ground, to pay for roads and schools.' },
  taxcut: { group: 'politics', name: 'A tax break for drillers', good: true, odds: .12, do: { gift: [120e3, 420e3] }, what: 'The state wants more wells and has sent back part of what you paid.', how: 'States compete for companies, because wells bring jobs and tax for years.' },
  protest: { group: 'politics', name: 'Protest at the gates', need: 'site', odds: .3, from: 1965, ask: [
    { label: 'Pay for what they ask', text: 'Plant trees, muffle the engines and move the road away from the houses.', bill: 110e3, do: {}, say: 'People can sleep again, and the road is open.' },
    { label: 'Talk, and work shorter hours', text: 'Everything costs 6% more for half a year.', do: { cost: 1.06, days: [180, 180] }, say: 'Night work has stopped for six months.' },
    { label: 'Wait for them to go home', text: 'They may leave tomorrow, or block the road for weeks.', chance: .45, do: {}, say: 'It rained, and they went home.', or: { shut: [10, 22], wide: true }, orSay: 'The road is blocked, and the sites there are shut.' }], what: 'People who live near one of your sites are sitting in the road. They are tired of the noise, the trucks and the lights.' },
  flare: { group: 'politics', name: 'New rules on burning gas', need: 'sep', odds: .2, from: 1970, ask: [
    { label: 'Fit cleaner burners', text: 'A single cost now.', bill: 130e3, do: { wear: -.1 }, say: 'The new burners passed their first check.' },
    { label: 'Pay the charge', text: '3% of sales for a year and a half.', do: { tax: .03, days: [550, 550] }, say: 'You pay 3% of sales for eighteen months.' }], what: 'Burning gas at a well lights the sky and dirties the air. The state now wants it done cleanly, or paid for.' },
  school: { group: 'politics', name: 'The mayor asks for a school', odds: .25, city: true, ask: [
    { label: 'Pay for the school', text: 'Families move in, so the city grows and buys more.', bill: 180e3, do: { grow: .05, trust: 2 }, say: 'The school opens in the autumn with your name over the door.' },
    { label: 'Give a little', text: 'Books and a bus.', bill: 35e3, do: { grow: .01 }, say: 'The bus is yellow, and everybody waves at it.' },
    { label: 'Say no', text: 'It costs nothing, but cities will be slower to offer you contracts.', do: { trust: -2 }, say: 'The mayor thanked you for your time.' }], what: 'The old school is too small. The mayor thinks an oil company could pay for a new one.' },
  backer: { group: 'politics', name: 'A backer offers cash', odds: .22, ask: [
    { label: 'Take the money', text: 'Get it today, and hand over 5% of your sales for two years.', do: { gift: [650e3, 650e3], tax: .05, days: [730, 730] }, say: 'The money is in the bank. The backer gets 5% of sales for two years.' },
    { label: 'Turn it down', text: 'Keep all that you earn.', do: {}, say: 'The backer shook your hand and left a card.' }], what: 'A wealthy investor likes your company and wants a share of what it sells.' },
  boundary: { group: 'politics', name: 'A quarrel over a fence', need: 'site', odds: .2, ask: [
    { label: 'Settle', text: 'Pay the farmer and shake hands.', bill: 60e3, do: {}, say: 'The fence stays where it is.' },
    { label: 'Go to court', text: 'You will probably win. If not, it costs a good deal more.', chance: .65, do: {}, say: 'The old maps proved you right.', or: { bill: [150e3, 260e3] }, orSay: 'The old maps proved the farmer right, and you pay for both lawyers.' }], what: 'A farmer says one of your sites is ten metres over the line.' },
  checks: { group: 'politics', name: 'Inspectors want every site checked', need: 'site', odds: .22, from: 1935, ask: [
    { label: 'Do the full check', text: 'Worn parts are found and changed.', bill: 95e3, do: { wear: -.3 }, say: 'The crews found more worn parts than they liked, and changed them.' },
    { label: 'Do the least they allow', text: 'It costs nothing now, but worn parts stay in place.', do: { wear: .15 }, say: 'The forms are filled in.' }], what: 'After an accident at another company, the state wants proof that yours is safe.' },
  hours: { group: 'politics', name: 'Workers ask for shorter days', need: 'site', odds: .2, from: 1905, to: 1975, ask: [
    { label: 'Agree', text: 'Work costs 4% more for two years, and rested crews make fewer mistakes.', do: { cost: 1.04, wear: -.2, days: [730, 730] }, say: 'The day is eight hours long from Monday.' },
    { label: 'Refuse', text: 'It costs nothing now, but tired and angry crews are careless.', do: { wear: .25 }, say: 'The crews went back to work without a word.' }], what: 'Twelve hours a day is too long, the crews say. They are asking for eight.' },
  road: { group: 'politics', name: 'A road to share', good: true, need: 'site', odds: .18, ask: [
    { label: 'Pay your half', text: 'Everything costs 6% less for three years.', bill: 280e3, do: { cost: .94, days: [1095, 1095] }, say: 'Trucks now reach your sites in half the time.' },
    { label: 'Leave it', text: 'The old track will do.', do: {}, say: 'The road was built further north.' }], what: 'The state will build a proper road past your sites if you pay for half of it.' },
};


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

// Land auctions. every: days between sales. notice: days from the news to the sale. floor: opening price against the normal lease price.
export const AUCTION = { first: 165, every: [100, 150], notice: 45, lots: 5, floor: .6, asks: 3 };
// Shares are counted in per cent of a company. A firm is in shares of 100,000 so that prices look like prices.
export const SHARES = { count: 1e5, fee: .01, cut: .6 };   // cut: what taken-over wells earn through their old buyer, against the market
// How rough takeovers are. notice: days from warning to the end. debt: a raid on your loan can start when the company is worth less than this share of what it owes. chance: a week.
export const RAID = { gentle: { notice: 180, debt: .2, chance: .015 }, fair: { notice: 120, debt: .5, chance: .035 }, brutal: { notice: 60, debt: .9, chance: .1 } };

// What a geologist would expect a region of this size to hold in all, low, middle and high: oil in million barrels
// that can be got out, gas in thousand million cubic feet. Averages over many maps, so they say nothing about this one.
export const EXPECT = {
  plains: { oil: [25, 60, 125], gas: [10, 90, 310] },
  desert: { oil: [20, 65, 215], gas: [5, 80, 280] },
  arctic: { oil: [8, 45, 95], gas: [20, 80, 290] },
  coast:  { oil: [15, 75, 200], gas: [20, 100, 300] },
};

// Research. Bringing a tool forward costs base (today's money) plus more for each year it is early.
export const RESEARCH = { ahead: 10, base: { GEAR: .8e6, SURVEYS: 1.1e6, RIGS: 1.8e6, COMPLETE: 2.2e6, BUILDINGS: 1e6, PIPES: .7e6 }, perYear: .14, days: 200, daysPerYear: 40 };
// Lasting improvements for when no tool is left to bring forward. step: what each level multiplies by, up to max levels.
export const PERKS = {
  scan:   { name: 'Cheaper scans', step: .92, max: 3, cost: 1.4e6, days: 240, text: 'Lighter recorders and smaller crews. Each level takes 8% off the price of every scan.' },
  drill:  { name: 'Faster drilling', step: 1.08, max: 3, cost: 2.4e6, days: 300, text: 'Better bits and sensors. Each level drills 8% faster, so you pay for fewer rig days.' },
  calm:   { name: 'Calmer holes', step: .88, max: 3, cost: 2e6, days: 280, text: 'Computers watch the mud for early signs. Each level makes trouble while drilling 12% less likely.' },
  frac:   { name: 'Longer-lasting fracks', step: .9, max: 3, cost: 3e6, days: 330, text: 'Stronger sand keeps the cracks open. Each level makes fracked wells fall 10% more slowly.' },
  run:    { name: 'Leaner sites', step: .94, max: 3, cost: 1.8e6, days: 260, text: 'Pumps and valves run from the office. Each level takes 6% off the daily cost of buildings.' },
  ground: { name: 'Sharper ground models', step: .88, max: 3, cost: 1.6e6, days: 260, text: 'Better computer models of each field. Each level narrows your reserve estimates by 12%.' },
};
