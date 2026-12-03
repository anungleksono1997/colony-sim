// The colony's state: the valley, its people, its stores, and the clock.
// One file owns the shape of a game; economy.js moves it forward a day,
// colonists.js moves the people, events.js rolls the weather and visitors.
import { BUILDINGS, DAYS_PER_SEASON, GRID, NAMES, SEASONS, TERRAIN } from './config.js';
import { randInt, shuffled } from './random.js';

/** Build the valley's terrain: a river along the bottom, meadows, woods and rock. */
function makeTerrain(random) {
  const plots = [];
  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      let kind = TERRAIN.GRASS;
      if (row === GRID.rows - 1 && col >= 2 && col <= 8) kind = TERRAIN.WATER;
      plots.push({ col, row, kind, building: null, damaged: false, shade: random() });
    }
  }
  const free = (kind, count) => {
    const spots = shuffled(random, plots.filter((p) => p.kind === TERRAIN.GRASS));
    for (let i = 0; i < count && i < spots.length; i += 1) spots[i].kind = kind;
  };
  free(TERRAIN.MEADOW, 12);
  free(TERRAIN.FOREST, 10);
  free(TERRAIN.ROCK, 8);
  return plots;
}

function plotAt(state, col, row) {
  return state.plots[row * GRID.cols + col];
}

/** A fresh colony: hall, one farm, one hut, six named colonists. */
export function createState(random, mode, seed) {
  const state = {
    mode,
    seed,
    day: 1,
    dayTime: 0, // fraction of the current day that has passed, 0..1
    speed: 2, // days move at speed 2 by default — speed 1 crawls at 12 s a day
    paused: false,
    score: 0,
    streak: 1, // fed-days-in-a-row multiplier: ×1, ×2, ×3...
    bestStreak: 1, // the highest streak this colony ever reached
    fedDays: 0, // fed days in a row; resets to 0 on a hungry night
    hungryToday: 0,
    resources: { food: 24, wood: 24, stone: 6, gold: 0 }, // wood 24: farm + lumber both fit on day 1
    storage: 60, // food cap; granaries raise it
    housing: 4, // colonist cap; huts and the hall raise it
    plots: makeTerrain(random),
    colonists: [],
    usedNames: new Set(), // every name ever used — the dead never come back as migrants
    log: [],
    floaters: [], // "+12 FOOD" notes that drift up over the map
    expedition: null, // { daysLeft, members } while one is away
    tradeOffer: null, // the trader's deals, while one is in the valley
    eventToday: null,
    threat: null, // the nearest named danger, shown in the HUD
    medals: new Set(),
    over: null, // { cause, detail } once the colony fails
    wonYear: false,
    stats: { built: 0, expeditions: 0, expeditionsWon: 0, wolvesTurned: 0, traded: 0 },
    random,
  };

  // The hall sits near the middle; the farm on a meadow beside it, the hut below.
  const hall = plotAt(state, 5, 3);
  hall.building = 'hall';
  const meadow = state.plots.find((p) => p.kind === TERRAIN.MEADOW && p.row <= 3) ?? plotAt(state, 6, 3);
  meadow.building = 'farm';
  const hutSpot = plotAt(state, 5, 4);
  hutSpot.building = 'hut';
  state.storage = 60;
  state.housing = 6;

  const names = shuffled(random, NAMES);
  for (let i = 0; i < 6; i += 1) {
    state.colonists.push(makeColonist(state, names[i], random));
  }
  for (const c of state.colonists) state.usedNames.add(c.name);
  assignJobs(state);
  state.threat = nextThreat(state);
  pushLog(state, 'Welcome to Embervale. Six mouths, one farm — keep them fed.');
  pushLog(state, 'Build a Lumber Camp first — wood runs out fast.');
  return state;
}

/** A colonist: a name, a home plot, a job, and a spot on the map. */
export function makeColonist(state, name, random) {
  const homes = state.plots.filter((p) => p.building === 'hut' || p.building === 'hall');
  const home = homes.length > 0 ? homes[randInt(random, 0, homes.length - 1)] : state.plots[0];
  return {
    name,
    job: 'Idle',
    home,
    work: null,
    // x/y in tile units; the renderer turns them into pixels. Walk progress
    // 0..1 along the home→work line, driven by the day clock.
    walk: random(),
    speedJitter: 0.7 + random() * 0.6,
    hungry: false,
    away: false,
  };
}

/** Give every idle colonist the most useful open job. Farms first, then wood, then stone. */
export function assignJobs(state) {
  const need = [];
  for (const plot of state.plots) {
    if (!plot.building || plot.building === 'hall' || plot.building === 'hut') continue;
    if (plot.building === 'granary' || plot.building === 'kitchen' || plot.building === 'market'
      || plot.building === 'tower' || plot.building === 'well') continue;
    need.push(plot);
  }
  const priority = { farm: 0, lumber: 1, quarry: 2 };
  need.sort((a, b) => priority[a.building] - priority[b.building]);
  const workers = state.colonists.filter((c) => !c.away);
  for (const c of workers) {
    c.job = 'Idle';
    c.work = null;
  }
  for (const plot of need) {
    const worker = workers.find((c) => c.job === 'Idle');
    if (!worker) break;
    worker.job = plot.building === 'farm' ? 'Farmer' : plot.building === 'lumber' ? 'Lumberjack' : 'Miner';
    worker.work = plot;
  }
}

/** Colonists currently at home in the colony (not away on expedition). */
export function presentColonists(state) {
  return state.colonists.filter((c) => !c.away);
}

/** How many mouths the colony must feed tonight. */
export function mouthsToFeed(state) {
  return presentColonists(state).length;
}

/** Food one day costs: 1 per mouth, 25% less with a kitchen (rounded up). */
export function dailyAppetite(state) {
  const hasKitchen = state.plots.some((p) => p.building === 'kitchen');
  const mouths = mouthsToFeed(state);
  return hasKitchen ? Math.ceil(mouths * 0.75) : mouths;
}

/** Season name and index for a day number (7 days a season, 28 a year). */
export function seasonOf(day) {
  const index = Math.floor((day - 1) / DAYS_PER_SEASON) % 4;
  return { name: SEASONS[index], index, year: Math.floor((day - 1) / (DAYS_PER_SEASON * 4)) + 1 };
}

/** Days left in the current season, for the "WINTER IN 3 DAYS" warning. */
export function daysLeftInSeason(day) {
  return DAYS_PER_SEASON - ((day - 1) % DAYS_PER_SEASON);
}

/** The nearest named danger: winter, wolves, or a drought already rolling. */
export function nextThreat(state) {
  const season = seasonOf(state.day);
  if (season.name === 'Autumn' && daysLeftInSeason(state.day) <= 3) {
    return { label: `WINTER IN ${daysLeftInSeason(state.day)} DAYS`, kind: 'winter' };
  }
  if (season.name === 'Winter') return { label: 'WINTER — FARMS GIVE NOTHING', kind: 'winter' };
  if (state.eventToday && state.eventToday.kind === 'drought') return { label: 'DROUGHT TODAY — FARMS HALVED', kind: 'drought' };
  if (state.day % 5 === 0) return { label: 'WOLVES DUE TONIGHT', kind: 'wolves' };
  if (state.resources.food < mouthsToFeed(state) * 2) return { label: 'FOOD LOW — FEWER THAN 2 DAYS LEFT', kind: 'food' };
  return null;
}

/** A line in the event log (newest first, capped). */
export function pushLog(state, text) {
  state.log.unshift(`Day ${state.day} — ${text}`);
  if (state.log.length > 6) state.log.length = 6;
}

/** A floating "+12 FOOD" note over a plot. */
export function addFloater(state, plot, text, color) {
  state.floaters.push({ col: plot.col, row: plot.row, text, color, life: 1 });
  if (state.floaters.length > 24) state.floaters.shift();
}

/** Award a medal once; returns true when it is new. */
export function awardMedal(state, id) {
  if (state.medals.has(id)) return false;
  state.medals.add(id);
  return true;
}

/**
 * A fresh name for a newcomer: never one the colony has used before — not a
 * colonist still here, and not one who died or walked away. Returns null
 * when all 24 names are spent.
 */
export function claimName(state) {
  const free = NAMES.filter((n) => !state.usedNames.has(n));
  if (free.length === 0) return null;
  const name = free[Math.floor(state.random() * free.length)];
  state.usedNames.add(name);
  return name;
}

/** Count of each building the colony owns. */
export function buildingCounts(state) {
  const counts = {};
  for (const plot of state.plots) {
    if (plot.building) counts[plot.building] = (counts[plot.building] ?? 0) + 1;
  }
  return counts;
}

/** Whether the colony can afford a building's cost. */
export function canAfford(state, def) {
  for (const [res, amount] of Object.entries(def.cost)) {
    if ((state.resources[res] ?? 0) < amount) return false;
  }
  return true;
}

/** The first missing resource for a cost, for the "why you cannot build" hint. */
export function missingFor(state, def) {
  for (const [res, amount] of Object.entries(def.cost)) {
    if ((state.resources[res] ?? 0) < amount) return `${amount - state.resources[res]} more ${res}`;
  }
  return null;
}

export { BUILDINGS };
