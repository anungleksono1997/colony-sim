// The valley's weather and visitors: one roll each morning, always named in
// advance where it can be — the HUD's threat line is the forecast, this file
// is the weather itself. Wolves come every fifth night, on schedule, so the
// player can see them coming and build a tower in time.
import { BUILDINGS } from './config.js';
import { assignJobs, awardMedal, buildingCounts, claimName, makeColonist, pushLog, seasonOf } from './state.js';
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
  // A colony that hides behind no tower bleeds out instead of coasting.
  if (state.day % 5 === 0) {
    if (counts.tower > 0) {
      state.score += 50;
      state.stats.wolvesTurned += 1;
      awardMedal(state, 'wolves');
      pushLog(state, 'Wolves circled the palisade — the guard tower turned them away. (+50)');
      return { kind: 'wolves', text: 'Wolves turned away by the tower!' };
    }
    // After day 15 the packs grow bolder and take two — after day 30, three.
    // A colony that hides behind no tower bleeds out instead of coasting.
    const take = state.day >= 30 ? 3 : state.day >= 15 ? 2 : 1;
    let taken = 0;
    let lastLost = '';
    for (let i = 0; i < take; i += 1) {
      const victims = state.colonists.filter((c) => !c.away);
      if (victims.length === 0) break;
      const lost = victims[Math.floor(state.random() * victims.length)];
      state.colonists.splice(state.colonists.indexOf(lost), 1);
      assignJobs(state);
      pushLog(state, `Wolves took ${lost.name} in the night. A guard tower would have stopped them.`);
      lastLost = lost.name;
      taken += 1;
    }
    if (taken > 0) {
      if (state.colonists.length === 0) {
        fail(state, 'WOLVES', `The pack took the last colonist on night ${state.day}.`);
      }
      return { kind: 'wolves', text: taken > 1 ? `Wolves took ${taken} colonists!` : `Wolves took ${lastLost}!` };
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
      // No harvest note from a building the storm just smashed — the floater
      // it earned this morning would print over the DAMAGED label.
      state.floaters = state.floaters.filter((f) => !(f.col === hit.col && f.row === hit.row));
      pushLog(state, `A storm smashed the ${BUILDINGS[hit.building].name} — repair it before it works again.`);
      return { kind: 'storm', text: `Storm damaged the ${BUILDINGS[hit.building].name}` };
    }
  }
  if (roll < 0.37) {
    state.tradeOffer = { buyFood: 20, buyCost: 10, sellFood: 10, sellGain: 6, used: {} };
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
      const name = claimName(state);
      if (name) {
        state.colonists.push(makeColonist(state, name, state.random));
        assignJobs(state);
        pushLog(state, `${name} wandered in from the road and asked to stay.`);
        return { kind: 'migrants', text: `${name} joined the colony!` };
      }
    }
  }
  return null;
}

/**
 * The trader's two deals; both are honest, both cost something. Both deals
 * are open while the trader is here — buying does not close the selling, and
 * the offer leaves only once both are done (or the day ends).
 */
export function trade(state, kind) {
  const offer = state.tradeOffer;
  if (!offer) return { ok: false, why: 'No trader in the valley today.' };
  if (kind === 'buy') {
    if (offer.used.buy) return { ok: false, why: 'That deal is done — the trader moves on.' };
    if (state.resources.gold < offer.buyCost) return { ok: false, why: `You need ${offer.buyCost} gold.` };
    state.resources.gold -= offer.buyCost;
    state.resources.food = Math.min(state.storage, state.resources.food + offer.buyFood);
    state.stats.traded += 1;
    offer.used.buy = true;
    pushLog(state, `Bought ${offer.buyFood} food for ${offer.buyCost} gold.`);
  } else if (kind === 'sell') {
    if (offer.used.sell) return { ok: false, why: 'That deal is done — the trader moves on.' };
    if (state.resources.food < offer.sellFood) return { ok: false, why: `You need ${offer.sellFood} food to sell.` };
    state.resources.food -= offer.sellFood;
    state.resources.gold += offer.sellGain;
    state.stats.traded += 1;
    offer.used.sell = true;
    pushLog(state, `Sold ${offer.sellFood} food for ${offer.sellGain} gold.`);
  } else {
    return { ok: false, why: 'Unknown deal.' };
  }
  if (offer.used.buy && offer.used.sell) state.tradeOffer = null;
  return { ok: true };
}
