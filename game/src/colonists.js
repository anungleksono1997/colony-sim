// Colonists on the map: where each one stands, and where they are walking.
// A colonist walks the line between home and work, out in the morning and
// back at dusk, so the map visibly lives: farmers at the fields by noon,
// everyone home by night. Position is a pure function of the day clock,
// which keeps the screenshot scenes deterministic.
import { GRID } from './config.js';

/** Pixel centre of a plot, in the 1280x720 logical field. */
export function plotCentre(plot) {
  return {
    x: GRID.x + plot.col * GRID.tile + GRID.tile / 2,
    y: GRID.y + plot.row * GRID.tile + GRID.tile / 2,
  };
}

/** Where a colonist stands right now, from the day clock (0..1). */
export function colonistPosition(state, c) {
  const home = plotCentre(c.home);
  if (!c.work || c.away) return { x: home.x, y: home.y, atWork: false };
  const work = plotCentre(c.work);
  // Out 0.05→0.35 of the day, work until 0.8, home by 0.95. A little bob
  // and a per-colonist offset keep them from marching in lockstep.
  const t = state.dayTime;
  const offset = ((c.walk - 0.5) * 26) | 0;
  if (t < 0.05) return { x: home.x + offset, y: home.y, atWork: false };
  if (t < 0.35) {
    const k = (t - 0.05) / 0.3;
    return { x: home.x + (work.x - home.x) * k + offset, y: home.y + (work.y - home.y) * k, atWork: false };
  }
  if (t < 0.8) {
    const bob = Math.sin((t * 40 + c.walk * 20) * c.speedJitter) * 3;
    return { x: work.x + offset * 0.4, y: work.y + bob, atWork: true };
  }
  if (t < 0.95) {
    const k = (t - 0.8) / 0.15;
    return { x: work.x + (home.x - work.x) * k + offset, y: work.y + (home.y - work.y) * k, atWork: false };
  }
  return { x: home.x + offset, y: home.y, atWork: false };
}

/** A one-line summary for the colonist list: name, job, fed or hungry. */
export function colonistLine(c) {
  const status = c.away ? 'away' : c.hungry ? 'HUNGRY' : c.job;
  return `${c.name} — ${status}`;
}
