// Embervale — every tuning number, colour and definition in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

// The simulation's fixed step, in seconds: 60 updates a second whatever the
// display's rate. One in-game day lasts DAY_SECONDS at speed 1.
export const STEP = 1 / 60;
export const DAY_SECONDS = 12;
export const DAYS_PER_SEASON = 7;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_FARM = [1.5, 1, 1.25, 0]; // farm output multiplier per season
export const SEASON_WOOD = [1, 1, 1, 0.5];

export const GRID = { cols: 12, rows: 8, tile: 72, x: 32, y: 88 };

// Terrain kinds. Meadow feeds farms, forest feeds lumber camps, rock feeds quarries.
export const TERRAIN = { GRASS: 'grass', MEADOW: 'meadow', FOREST: 'forest', ROCK: 'rock', WATER: 'water' };
export const TERRAIN_BONUS = { grass: 1, meadow: 1.5, forest: 1.5, rock: 1.5, water: 0 };

// One rule, on the title screen in big letters: keep every mouth fed.
export const RULE_LINE = 'KEEP EVERY MOUTH FED';
export const RULE_SUB = 'Food in must beat mouths fed — every single day.';

// Buildings: id, name, cost, what it does, and the terrain it loves.
// Production is per day; a building with no worker assigned produces nothing.
export const BUILDINGS = {
  hall:     { id: 'hall',     name: 'Town Hall',   cost: {},                      icon: 'H', desc: 'Heart of Embervale. +4 housing.', housing: 4, unbuildable: true },
  hut:      { id: 'hut',      name: 'Hut',         cost: { wood: 10 },            icon: '⌂', desc: '+2 housing. Room for 2 more mouths.', housing: 2 },
  farm:     { id: 'farm',     name: 'Farm',        cost: { wood: 8 },             icon: '❋', desc: '+6 food / day. Meadow soil ×1.5. Winter: 0.', food: 6, likes: 'meadow' },
  granary:  { id: 'granary',  name: 'Granary',     cost: { wood: 12, stone: 6 },  icon: '▣', desc: '+60 food storage. No granary, no stockpile.', storage: 60 },
  lumber:   { id: 'lumber',   name: 'Lumber Camp', cost: { wood: 10 },            icon: '♠', desc: '+5 wood / day. Forest ×1.5. Winter ×0.5.', wood: 5, likes: 'forest' },
  quarry:   { id: 'quarry',   name: 'Quarry',      cost: { wood: 10, stone: 6 },  icon: '◆', desc: '+4 stone / day. Rocky ground ×1.5.', stone: 4, likes: 'rock' },
  kitchen:  { id: 'kitchen',  name: 'Kitchen',     cost: { wood: 12, stone: 8 },  icon: '♨', desc: 'Everyone eats 25% less. One kitchen is enough.', kitchen: true },
  market:   { id: 'market',   name: 'Market',      cost: { wood: 15, stone: 10 }, icon: '$', desc: 'Sells 10 spare food / day for 5 gold.', market: true },
  tower:    { id: 'tower',    name: 'Guard Tower', cost: { wood: 15, stone: 10 }, icon: '▲', desc: 'Wolves turn away. Without one, they take a colonist.', tower: true },
  well:     { id: 'well',     name: 'Well',        cost: { stone: 10 },           icon: '○', desc: 'Drought-proof: farms keep half their yield.', well: true },
};
export const BUILD_ORDER = ['hut', 'farm', 'granary', 'lumber', 'quarry', 'kitchen', 'market', 'tower', 'well'];

// An expedition is the visible gamble: send 2 colonists away for 2 days.
// 60% they come back loaded (double haul), 40% they come back empty-handed —
// and on a bad roll, one of them does not come back at all.
export const EXPEDITION = {
  days: 2,
  colonists: 2,
  haul: { wood: 20, stone: 15 },
  successChance: 0.6,
  lossChanceOnFail: 0.5,
};

// Colonist names — original, no borrowed characters.
export const NAMES = [
  'Sari', 'Budi', 'Ayu', 'Dedi', 'Maya', 'Rudi', 'Lestari', 'Agus',
  'Ratna', 'Joko', 'Dewi', 'Eko', 'Putri', 'Hendra', 'Nina', 'Fajar',
  'Wulan', 'Rizky', 'Sinta', 'Bagas', 'Laras', 'Tono', 'Fitri', 'Yoga',
];
export const JOBS = { FARMER: 'Farmer', LUMBERJACK: 'Lumberjack', MINER: 'Miner', IDLE: 'Idle', AWAY: 'Expedition' };

// Medals: cheap, named, shown on the title screen count and on the game-over panel.
export const MEDALS = [
  { id: 'first-harvest', name: 'First Harvest', desc: 'Finish a day with food to spare.' },
  { id: 'fed-5', name: 'Five Full Bellies', desc: 'Feed everyone 5 days in a row.' },
  { id: 'streak-5', name: 'Streak ×5', desc: 'Reach a ×5 fed streak.' },
  { id: 'pop-12', name: 'Dozen Strong', desc: 'Grow the colony to 12 colonists.' },
  { id: 'winter', name: 'Winter Survivor', desc: 'Live through a whole winter.' },
  { id: 'gold-50', name: 'Fifty Gold', desc: 'Hold 50 gold at once.' },
  { id: 'score-1000', name: 'One Thousand', desc: 'Reach 1,000 score.' },
  { id: 'score-5000', name: 'Five Thousand', desc: 'Reach 5,000 score.' },
  { id: 'expedition', name: 'Safe Return', desc: 'Bring an expedition home loaded.' },
  { id: 'wolves', name: 'Wolf-Proof', desc: 'Turn a wolf pack away with a tower.' },
  { id: 'day-28', name: 'One Full Year', desc: 'Reach day 28.' },
  { id: 'score-10000', name: 'Ten Thousand', desc: 'Reach 10,000 score.' },
];

// The earth-and-leaf palette: sand, terracotta, leaf green, river blue.
// Deliberately NOT neon — the last two games were.
export const PALETTE = {
  backdrop: '#2b2118',
  panel: '#f7ead0',
  panelDark: '#e8d5ae',
  ink: '#2b2118',
  muted: '#7a6a52',
  grass: '#7fae4e',
  grassDark: '#6d9c40',
  meadow: '#a8c256',
  forest: '#4e7d3a',
  rock: '#9a8f7a',
  water: '#5b8fb0',
  dirt: '#c9a86a',
  wood: '#8a5a2b',
  stone: '#8d8578',
  gold: '#d9a441',
  food: '#c96f2e',
  red: '#b3402e',
  green: '#3f7d33',
  blue: '#3a6ea5',
  hud: '#241a10',
  hudText: '#f7ead0',
  hudMuted: '#c9b48a',
  accent: '#d9a441',
  danger: '#e05a3a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'embervale.best';
