// Building: what can go where, what it costs, and what it gives back.
// Placement is the first real decision — terrain bonuses are the reason the
// map is laid out the way it is, and the build menu says so out loud.
import { BUILDINGS, GRID, TERRAIN, TERRAIN_BONUS } from './config.js';
import { addFloater, assignJobs, awardMedal, buildingCounts, canAfford, missingFor, pushLog } from './state.js';

/** A plot can take a building when it is empty land — never water, never occupied. */
export function buildableOn(plot) {
  if (!plot) return { ok: false, why: 'No plot there.' };
  if (plot.kind === TERRAIN.WATER) return { ok: false, why: 'Water — nothing builds on the river.' };
  if (plot.building) return { ok: false, why: 'Something already stands here.' };
  return { ok: true };
}

/** The yield multiplier for a building on this plot: its favourite terrain pays ×1.5. */
export function terrainMultiplier(plot, def) {
  if (def.likes && plot.kind === def.likes) return TERRAIN_BONUS[plot.kind];
  return 1;
}

/**
 * Raise a building: pay the cost, plant it, re-staff the colony, and tell the
 * player what changed. Returns false with a reason when it cannot happen.
 */
export function build(state, plot, id) {
  const def = BUILDINGS[id];
  if (!def || def.unbuildable) return { ok: false, why: `${def ? def.name : id} cannot be built.` };
  const spot = buildableOn(plot);
  if (!spot.ok) return spot;
  if (!canAfford(state, def)) return { ok: false, why: `Not enough: ${missingFor(state, def)}.` };
  for (const [res, amount] of Object.entries(def.cost)) state.resources[res] -= amount;
  plot.building = id;
  state.stats.built += 1;
  if (def.housing) state.housing += def.housing;
  if (def.storage) state.storage += def.storage;
  assignJobs(state);
  const mult = terrainMultiplier(plot, def);
  const bonus = mult > 1 ? ` (${def.likes} soil ×1.5)` : '';
  pushLog(state, `Built a ${def.name}${bonus}.`);
  addFloater(state, plot, def.name.toUpperCase(), '#2b2118');
  if (buildingCounts(state).farm >= 3) awardMedal(state, 'first-harvest');
  return { ok: true };
}

/** Repair a storm-damaged building for half its wood cost, rounded up. */
export function repairCost(def) {
  return Math.max(2, Math.ceil((def.cost.wood ?? 0) / 2));
}

export function repair(state, plot) {
  if (!plot || !plot.building || !plot.damaged) return { ok: false, why: 'Nothing to repair here.' };
  const def = BUILDINGS[plot.building];
  const cost = repairCost(def);
  if (state.resources.wood < cost) return { ok: false, why: `Repair needs ${cost} wood.` };
  state.resources.wood -= cost;
  plot.damaged = false;
  pushLog(state, `Repaired the ${def.name} (${cost} wood).`);
  return { ok: true };
}

/** Tear a building down; half its wood comes back, the plot is free again. */
export function demolish(state, plot) {
  if (!plot || !plot.building || plot.building === 'hall') return { ok: false, why: 'The hall stands forever.' };
  const def = BUILDINGS[plot.building];
  const refund = Math.floor((def.cost.wood ?? 0) / 2);
  state.resources.wood += refund;
  if (def.housing) state.housing -= def.housing;
  if (def.storage) state.storage = Math.max(0, state.storage - def.storage);
  pushLog(state, `Tore down a ${def.name} (+${refund} wood).`);
  plot.building = null;
  plot.damaged = false;
  assignJobs(state);
  return { ok: true };
}

/** The build menu's entries, in order, with live affordability. */
export function buildMenu(state) {
  return ['hut', 'farm', 'granary', 'lumber', 'quarry', 'kitchen', 'market', 'tower', 'well'].map((id) => {
    const def = BUILDINGS[id];
    return { id, def, affordable: canAfford(state, def), missing: missingFor(state, def) };
  });
}

export { GRID };
