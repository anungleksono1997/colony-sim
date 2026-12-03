// The screenshot scenes behind ?shot=start|play|end|win. Each one plays the
// real rules forward from a fresh valley for a fixed number of days, steered
// by a simple autopilot — so the frame is what a real game looks like and the
// same seed always gives the same frame. The play pilot builds the chain in
// order (lumber first, so the wood economy actually runs, then quarry, farms,
// granary, kitchen, market, a tower before the wolves); the end pilot builds
// nothing, as a hurried player would, and the colony starves; the win pilot
// is the play pilot run all the way to the Ember Festival.
import { BUILDINGS, GRID, TERRAIN } from './config.js';
import { build } from './buildings.js';
import { dayTick, startExpedition } from './economy.js';
import { assignJobs, buildingCounts, canAfford, presentColonists } from './state.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const PLAY_DAYS = 16;
const END_DAY_LIMIT = 60;
const WIN_DAY_LIMIT = 40;

/** The autopilot's build order: wood first, then the chain that feeds on it. */
const PILOT_ORDER = ['lumber', 'quarry', 'farm', 'granary', 'farm', 'kitchen', 'market', 'tower', 'farm', 'well', 'hut', 'farm', 'hut'];

/**
 * How many of each the pilot ever raises: a real colony staffs what it
 * builds. Nine production buildings and seven mouths cannot run eighteen —
 * the old pilot built until the wood ran out and left a map of empty shells.
 */
const PILOT_CAPS = { farm: 4, lumber: 3, quarry: 2, granary: 1, kitchen: 1, market: 1, tower: 1, well: 1, hut: 3 };

/** The best free plot for a building: its favourite terrain first. */
function bestPlotFor(state, id) {
  const def = BUILDINGS[id];
  const free = state.plots.filter((p) => !p.building && p.kind !== TERRAIN.WATER);
  if (free.length === 0) return null;
  const liked = def.likes ? free.filter((p) => p.kind === def.likes) : [];
  const pool = liked.length > 0 ? liked : free;
  // Spread out: prefer plots away from the hall's neighbourhood crowd.
  return pool[Math.floor(state.random() * pool.length)];
}

/** One day of autopilot: build what can be afforded, then live the day. */
function pilotDay(state) {
  const counts = buildingCounts(state);
  const hasIdle = () => state.colonists.some((c) => !c.away && c.job === 'Idle');
  for (const id of PILOT_ORDER) {
    const def = BUILDINGS[id];
    if ((counts[id] ?? 0) >= (PILOT_CAPS[id] ?? 1)) continue;
    if (!canAfford(state, def)) continue;
    // A production building with no free hands is a dead plot: wait for a mouth.
    if ((id === 'farm' || id === 'lumber' || id === 'quarry') && !hasIdle()) continue;
    const plot = bestPlotFor(state, id);
    if (!plot) continue;
    // A tower before the fifth night; a granary before the first winter.
    if (id === 'tower' && state.day < 4) continue;
    if (id === 'well' && state.day < 12) continue;
    if (build(state, plot, id).ok) counts[id] = (counts[id] ?? 0) + 1;
  }
  if (!state.expedition && state.resources.food > 30 && presentColonists(state).length >= 5) {
    startExpedition(state);
  }
  dayTick(state);
}

/**
 * Set `state` to the named scene (start, play, end or win; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, state) {
  if (name !== 'play' && name !== 'end' && name !== 'win') {
    state.dayTime = 0.35;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let day = 0; day < PLAY_DAYS && !state.over; day += 1) pilotDay(state);
    state.dayTime = 0.45;
    assignJobs(state);
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  if (name === 'win') {
    // The play pilot, run to the festival: 28 days survived with 6 buildings
    // or more. If this seed's colony fails first, the shot is its failure —
    // the caller picks a seed the pilot wins on.
    for (let day = 0; day < WIN_DAY_LIMIT && !state.over; day += 1) pilotDay(state);
    state.dayTime = 0.5;
    assignJobs(state);
    return { screen: state.over && state.over.won ? SCREEN_WIN : state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  for (let day = 0; day < END_DAY_LIMIT && !state.over; day += 1) dayTick(state);
  state.dayTime = 0.5;
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
