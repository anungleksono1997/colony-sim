// The valley's weather and visitors: one roll each morning, always named in
// advance where it can be — the HUD's threat line is the forecast, this file
// is the weather itself. Wolves come every fifth night, on schedule, so the
// player can see them coming and build a tower in time.
import { BUILDINGS, NAMES } from './config.js';
import { assignJobs, awardMedal, buildingCounts, makeColonist, pushLog, seasonOf } from './state.js';
import { fail } from './economy.js';

/**
 * Roll tomorrow's event. Returns the event object the day tick reads
 * (drought and bounty change production; the rest act at once and leave a
 * log line), or null for a quiet day.
 */
export function rollEvent(state) {
  const season = seasonOf(state.day);
  const counts = buildingCounts(state);

  // Wolves, on schedule: every fifth night. A tower turns them away.
  if (state.day % 5 === 0) {
    if (counts.tower > 0) {
      state.score += 50;
      state.stats.wolvesTurned += 1;
      awardMedal(state, 'wolves');
      pushLog(state, 'Wolves circled the palisade — the guard tower turned them away. (+50)');
      return { kind: 'wolves', text: 'Wolves turned away by the tower!' };
    }
    const victims = state.colonists.filter((c) => !c.away);
    if (victims.length > 0) {
      const lost = victims[Math.floor(state.random() * victims.length)];
      state.colonists.splice(state.colonists.indexOf(lost), 1);
      assignJobs(state);
      pushLog(state, `Wolves took ${lost.name} in the night. A guard tower would have stopped them.`);
      if (state.colonists.length === 0) {
        fail(state, 'WOLVES', `The pack took the last colonist on night ${state.day}.`);
      }
      return { kind: 'wolves', text: `Wolves took ${lost.name}!` };
    }
    state.resources.food = Math.max(0, state.resources.food - 15);
    pushLog(state, 'Wolves raided the stores — 15 food gone.');
    return { kind: 'wolves', text: 'Wolves raided the stores!' };
  }

  const roll = state.random();
  if (season.name !== 'Winter' && roll < 0.12) {
    pushLog(state, 'Drought today — farms give half (a well would save them).');
    return { kind: 'drought', text: 'DROUGHT — farms halved today' };
  }
  if (roll < 0.22) {
    const standing = state.plots.filter((p) => p.building && p.building !== 'hall' && !p.damaged);
    if (standing.length > 0) {
      const hit = standing[Math.floor(state.random() * standing.length)];
      hit.damaged = true;
      pushLog(state, `A storm smashed the ${BUILDINGS[hit.building].name} — repair it before it works again.`);
      return { kind: 'storm', text: `Storm damaged the ${BUILDINGS[hit.building].name}` };
    }
  }
  if (roll < 0.37) {
    state.tradeOffer = { buyFood: 20, buyCost: 10, sellFood: 10, sellGain: 6 };
    pushLog(state, 'A trader is in the valley today: 20 food for 10 gold, or sell 10 food for 6 gold.');
    return { kind: 'trader', text: 'TRADER IN THE VALLEY — see the panel' };
  }
  if (roll < 0.47 && season.name !== 'Winter') {
    pushLog(state, 'A bountiful day — the fields overflow, farms give double.');
    return { kind: 'bounty', text: 'BOUNTIFUL DAY — farms ×2' };
  }
  if (roll < 0.55) {
    const housingFree = state.colonists.length < state.housing;
    if (housingFree) {
      const used = new Set(state.colonists.map((c) => c.name));
      const free = NAMES.filter((n) => !used.has(n));
      if (free.length > 0) {
        const name = free[Math.floor(state.random() * free.length)];
        state.colonists.push(makeColonist(state, name, state.random));
        assignJobs(state);
        pushLog(state, `${name} wandered in from the road and asked to stay.`);
        return { kind: 'migrants', text: `${name} joined the colony!` };
      }
    }
  }
  return null;
}

/** The trader's two deals; both are honest, both cost something. */
export function trade(state, kind) {
  const offer = state.tradeOffer;
  if (!offer) return { ok: false, why: 'No trader in the valley today.' };
  if (kind === 'buy') {
    if (state.resources.gold < offer.buyCost) return { ok: false, why: `You need ${offer.buyCost} gold.` };
    state.resources.gold -= offer.buyCost;
    state.resources.food = Math.min(state.storage, state.resources.food + offer.buyFood);
    state.stats.traded += 1;
    pushLog(state, `Bought ${offer.buyFood} food for ${offer.buyCost} gold.`);
  } else if (kind === 'sell') {
    if (state.resources.food < offer.sellFood) return { ok: false, why: `You need ${offer.sellFood} food to sell.` };
    state.resources.food -= offer.sellFood;
    state.resources.gold += offer.sellGain;
    state.stats.traded += 1;
    pushLog(state, `Sold ${offer.sellFood} food for ${offer.sellGain} gold.`);
  } else {
    return { ok: false, why: 'Unknown deal.' };
  }
  state.tradeOffer = null;
  return { ok: true };
}
