// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh valley for a fixed number of days, steered by a
// simple autopilot — so the frame is what a real game looks like and the same
// seed always gives the same frame. The play pilot builds sensibly (farms on
// meadows, lumber in the woods, a tower before the wolves); the end pilot
// builds nothing, as a hurried player would, and the colony starves.
import { BUILDINGS, GRID, TERRAIN } from './config.js';
import { build } from './buildings.js';
import { dayTick, startExpedition } from './economy.js';
import { assignJobs, canAfford, presentColonists } from './state.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_DAYS = 16;
const END_DAY_LIMIT = 60;

/** The autopilot's build order: food first, then the chain that feeds it. */
const PILOT_ORDER = ['farm', 'farm', 'hut', 'lumber', 'granary', 'farm', 'quarry', 'kitchen', 'tower', 'market', 'well', 'hut', 'farm'];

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
  for (const id of PILOT_ORDER) {
    const def = BUILDINGS[id];
    if (!canAfford(state, def)) continue;
    const plot = bestPlotFor(state, id);
    if (!plot) continue;
    // A tower before the fifth night; a granary before the first winter.
    if (id === 'tower' && state.day < 4) continue;
    if (id === 'well' && state.day < 12) continue;
    build(state, plot, id);
  }
  if (!state.expedition && state.resources.food > 30 && presentColonists(state).length >= 5) {
    startExpedition(state);
  }
  dayTick(state);
}

/**
 * Set `state` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, state) {
  if (name !== 'play' && name !== 'end') {
    state.dayTime = 0.35;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let day = 0; day < PLAY_DAYS && !state.over; day += 1) pilotDay(state);
    state.dayTime = 0.45;
    assignJobs(state);
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  for (let day = 0; day < END_DAY_LIMIT && !state.over; day += 1) dayTick(state);
  state.dayTime = 0.5;
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
