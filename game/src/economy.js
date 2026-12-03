// The day tick: everything the colony earns, eats and risks, in one place.
// Food flows farm → granary → mouths, wood and stone flow camp/quarry →
// buildings, gold flows market → trader. The streak is the score's engine:
// every fed day in a row multiplies that day's points, and one hungry day
// resets it to ×1. That is the whole risk, written on the HUD.
import { BUILDINGS, EXPEDITION, SEASON_FARM, SEASON_WOOD } from './config.js';
import {
  addFloater, assignJobs, awardMedal, buildingCounts, claimName, dailyAppetite, makeColonist,
  mouthsToFeed, nextThreat, presentColonists, pushLog, seasonOf,
} from './state.js';
import { rollEvent } from './events.js';

/**
 * Run one full day: produce, eat, trade, score, age the expedition, roll the
 * next event, and check whether the colony still stands. Returns nothing;
 * the state carries the story in its log, its floaters and its medals.
 */
export function dayTick(state) {
  if (state.over) return;
  state.tradeOffer = null; // yesterday's trader has moved on
  const season = seasonOf(state.day);
  const counts = buildingCounts(state);
  const drought = state.eventToday && state.eventToday.kind === 'drought';
  const bounty = state.eventToday && state.eventToday.kind === 'bounty';
  const hasWell = counts.well > 0;

  // --- Production. A damaged building produces nothing; an unstaffed one neither.
  let foodIn = 0;
  let woodIn = 0;
  let stoneIn = 0;
  for (const plot of state.plots) {
    if (!plot.building || plot.damaged) continue;
    const def = BUILDINGS[plot.building];
    const worker = state.colonists.find((c) => c.work === plot && !c.away);
    const staffed = plot.building === 'hall' || plot.building === 'hut' || !!worker;
    if (!staffed) continue;
    const likes = def.likes && plot.kind === def.likes ? 1.5 : 1;
    if (def.food) {
      let amount = Math.round(def.food * likes * SEASON_FARM[season.index]);
      if (bounty) amount *= 2;
      if (drought) amount = Math.round(amount * (hasWell ? 0.5 : 0));
      if (amount > 0) addFloater(state, plot, `+${amount} FOOD`, '#c96f2e');
      foodIn += amount;
    }
    if (def.wood) {
      const amount = Math.round(def.wood * likes * SEASON_WOOD[season.index]);
      if (amount > 0) addFloater(state, plot, `+${amount} WOOD`, '#8a5a2b');
      woodIn += amount;
    }
    if (def.stone) {
      const amount = Math.round(def.stone * likes);
      if (amount > 0) addFloater(state, plot, `+${amount} STONE`, '#8d8578');
      stoneIn += amount;
    }
  }
  state.resources.food = Math.min(state.storage, state.resources.food + foodIn);
  state.resources.wood += woodIn;
  state.resources.stone += stoneIn;

  // --- Market: sell spare food above a 10-food reserve, 10 food for 5 gold.
  if (counts.market > 0 && state.resources.food > 10) {
    const sold = Math.min(10, state.resources.food - 10);
    state.resources.food -= sold;
    state.resources.gold += Math.floor(sold / 2);
    if (sold > 0) pushLog(state, `Market sold ${sold} food for ${Math.floor(sold / 2)} gold.`);
  }

  // --- Dinner. Everyone present eats; a kitchen makes the pot go further.
  const mouths = mouthsToFeed(state);
  const appetite = dailyAppetite(state);
  const fed = Math.min(mouths, state.resources.food);
  state.resources.food -= fed;
  state.hungryToday = mouths - fed;
  for (const c of presentColonists(state)) c.hungry = false;
  if (state.hungryToday > 0) {
    const hungry = presentColonists(state).slice(0, state.hungryToday);
    for (const c of hungry) c.hungry = true;
    pushLog(state, `${state.hungryToday} colonist${state.hungryToday > 1 ? 's' : ''} went hungry tonight.`);
  }

  // --- Score: (mouths × 10 + buildings × 5) × streak. A fed day raises the
  // streak; a hungry day resets it — the multiplier is the whole gamble.
  // The day's points are spelled out on the map, so the streak is never a
  // silent number: "+510 = 30 × 17" over the town hall.
  const buildingsOwned = Object.values(counts).reduce((a, b) => a + b, 0);
  const base = mouths * 10 + buildingsOwned * 5;
  const gained = base * state.streak;
  state.score += gained;
  const hallPlot = state.plots.find((p) => p.building === 'hall');
  if (hallPlot && gained > 0) addFloater(state, hallPlot, `+${gained} = ${base} × ${state.streak}`, '#d9a441');
  if (state.hungryToday === 0) {
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.fedDays += 1;
    if (state.fedDays === 1) awardMedal(state, 'first-harvest');
    if (state.fedDays >= 5) awardMedal(state, 'fed-5');
    if (state.streak >= 5) awardMedal(state, 'streak-5');
  } else {
    if (state.streak >= 3) pushLog(state, `The ×${state.streak} streak is broken.`);
    state.streak = 1;
    state.fedDays = 0; // a hungry night breaks the run — the HUD says "in a row" and means it
  }
  if (state.score >= 1000) awardMedal(state, 'score-1000');
  if (state.score >= 5000) awardMedal(state, 'score-5000');
  if (state.score >= 10000) awardMedal(state, 'score-10000');
  if (state.resources.gold >= 50) awardMedal(state, 'gold-50');
  if (presentColonists(state).length >= 12) awardMedal(state, 'pop-12');

  // --- Growth: a migrant arrives every third fed day, if there is a spare bed.
  if (state.hungryToday === 0 && state.fedDays % 3 === 0 && presentColonists(state).length < state.housing) {
    const name = claimName(state);
    if (name) {
      state.colonists.push(makeColonist(state, name, state.random));
      assignJobs(state);
      pushLog(state, `${name} joined the colony — a new mouth, and new hands.`);
    }
  }

  // --- Expedition: a day passes for the travellers.
  if (state.expedition) {
    state.expedition.daysLeft -= 1;
    if (state.expedition.daysLeft <= 0) resolveExpedition(state);
  }

  // --- Starvation check: an empty colony is the end of Embervale.
  if (presentColonists(state).length === 0) {
    fail(state, 'STARVED', `The last colonist left on day ${state.day} — no food, no hands, no colony.`);
    return;
  }
  if (state.hungryToday >= Math.max(3, Math.ceil(mouths / 2))) {
    // A bad night: the hungriest colonist walks away.
    const leaver = presentColonists(state).find((c) => c.hungry);
    if (leaver) {
      state.colonists.splice(state.colonists.indexOf(leaver), 1);
      pushLog(state, `${leaver.name} left Embervale, hungry and done waiting.`);
      assignJobs(state);
      if (presentColonists(state).length === 0) {
        fail(state, 'STARVED', `The last colonist left on day ${state.day} — no food, no hands, no colony.`);
        return;
      }
    }
  }

  // --- Tomorrow: new day, new season warning, new event.
  state.day += 1;
  const nextSeason = seasonOf(state.day);
  if (nextSeason.name === 'Winter' && season.name !== 'Winter') {
    pushLog(state, 'Winter has come. Farms give nothing — live off the stockpile.');
  }
  if (nextSeason.name === 'Spring' && season.name === 'Winter') {
    awardMedal(state, 'winter');
    pushLog(state, 'Spring! The thaw is here — plant now, while the soil is kind.');
  }
  if (state.day === 28) awardMedal(state, 'day-28');
  // --- The win: 28 full days survived AND a valley worth celebrating — 6
  // buildings or more. A colony that builds nothing can never win it, however
  // long it hides; one that builds reaches the festival the morning after.
  if (state.day >= 29 && !state.over) {
    const owned = Object.values(counts).reduce((a, b) => a + b, 0);
    if (owned >= 6) {
      win(state);
      return;
    }
    if (state.day === 29) pushLog(state, 'The Ember Festival waits — the valley needs 6 buildings first.');
  }
  state.eventToday = rollEvent(state);
  state.threat = nextThreat(state);
}

/** Send two colonists out for two days. The odds are printed before you commit. */
export function startExpedition(state) {
  if (state.expedition) return { ok: false, why: 'An expedition is already out.' };
  const available = presentColonists(state);
  if (available.length < 3) return { ok: false, why: 'You need at least 3 colonists at home to send 2 away.' };
  const members = available.slice(-2);
  for (const c of members) {
    c.away = true;
    c.job = 'Expedition';
  }
  state.expedition = { daysLeft: EXPEDITION.days, members };
  state.stats.expeditions += 1;
  pushLog(state, `${members[0].name} and ${members[1].name} left on expedition — back in ${EXPEDITION.days} days, if luck holds.`);
  return { ok: true };
}

/** The expedition comes home: 60% loaded, 40% empty — and a bad roll may cost a life. */
function resolveExpedition(state) {
  const exp = state.expedition;
  state.expedition = null;
  const roll = state.random();
  if (roll < EXPEDITION.successChance) {
    state.resources.wood += EXPEDITION.haul.wood;
    state.resources.stone += EXPEDITION.haul.stone;
    for (const c of exp.members) {
      c.away = false;
      c.job = 'Idle';
    }
    state.stats.expeditionsWon += 1;
    awardMedal(state, 'expedition');
    pushLog(state, `Expedition home loaded: +${EXPEDITION.haul.wood} wood, +${EXPEDITION.haul.stone} stone!`);
  } else {
    const lost = state.random() < EXPEDITION.lossChanceOnFail ? exp.members[0] : null;
    for (const c of exp.members) {
      c.away = false;
      c.job = 'Idle';
    }
    if (lost) {
      state.colonists.splice(state.colonists.indexOf(lost), 1);
      pushLog(state, `The expedition came back empty — and ${lost.name} did not come back at all.`);
    } else {
      pushLog(state, 'The expedition came back empty-handed. The gamble did not pay.');
    }
  }
  assignJobs(state);
}

/** Win the game: the valley held a full year and raised a festival. */
export function win(state) {
  state.wonYear = true;
  state.threat = null; // no forecast on the festival morning — the old warning must not linger
  state.over = {
    won: true,
    cause: 'FESTIVAL',
    detail: `The valley held for a full year — ${presentColonists(state).length} colonists gather for the Ember Festival on day ${state.day}.`,
    day: state.day,
    score: state.score,
  };
  pushLog(state, 'The Ember Festival! Embervale endures.');
}

/** End the game with a named cause — never a bare "game over". */
export function fail(state, cause, detail) {
  state.over = { cause, detail, day: state.day, score: state.score };
  pushLog(state, `The colony failed: ${cause}.`);
}
