// Boot and the one loop: input is read every frame, the valley advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over, and the win — the Ember Festival, reached by
// surviving 28 days with 6 buildings or more. Restart is instant — one key,
// no menu.
//
// ?seed=N fixes the valley. ?mode=daily plays the Daily Seed (the seed is the
// date). ?shot=start|play|end|win (with &seed=N) stages that scene instead of
// running the loop, paints it, and sets window.__shotReady for a screenshot.
import { BEST_KEY, BUILDINGS, BUILD_ORDER, DAY_SECONDS, FIELD, GRID, STEP } from './config.js';
import { createRandom } from './random.js';
import { createState } from './state.js';
import { dayTick, startExpedition } from './economy.js';
import { build, repair } from './buildings.js';
import { trade } from './events.js';
import {
  ACTION_BUILD, ACTION_CONFIRM, ACTION_EXPEDITION, ACTION_MODE_CLASSIC, ACTION_MODE_DAILY,
  ACTION_PAUSE, ACTION_RESTART, ACTION_SOUND, ACTION_SPEED_1, ACTION_SPEED_2,
  ACTION_SPEED_3, ACTION_TRADE_BUY, ACTION_TRADE_SELL, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, COLLAPSED_BUILD, PANEL, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const dailySeed = Number.parseInt(params.get('daily') ?? '', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);
const input = createInput(canvas);

let state = createState(createRandom(seed), 'classic', seed);
let screen = SCREEN_TITLE;
let best = readBest();
let ui = freshUi();

function freshUi() {
  return { selected: null, hover: null, buildChoice: 'farm', buildOpen: true, message: '', messageUntil: 0 };
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest() {
  if (state.score <= best) return;
  best = state.score;
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Private mode: the score still shows this visit.
  }
}

function say(text) {
  ui.message = text;
  ui.messageUntil = performance.now() + 3000;
  status.textContent = text;
}

/** Start a fresh colony in the named mode. */
function startGame(mode) {
  const useSeed = mode === 'daily' ? dailySeedValue() : Math.floor(Math.random() * 4294967296);
  state = createState(createRandom(useSeed), mode, useSeed);
  screen = SCREEN_PLAY;
  ui = freshUi();
  say(mode === 'daily' ? 'Daily Seed — the same valley everyone gets today.' : 'A new valley. Keep every mouth fed.');
  audio.day();
}

/** The Daily Seed: one valley per calendar day, the same for every player. */
function dailySeedValue() {
  if (Number.isInteger(dailySeed)) return dailySeed;
  const now = new Date();
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

/** One fixed step of valley time. */
function step(dt) {
  if (screen !== SCREEN_PLAY || state.paused || state.over) return;
  state.dayTime += (dt * state.speed) / DAY_SECONDS;
  for (const f of state.floaters) f.life -= dt * 0.6;
  state.floaters = state.floaters.filter((f) => f.life > 0);
  if (state.dayTime >= 1) {
    state.dayTime -= 1;
    dayTick(state);
    audio.day();
    if (state.over) {
      screen = state.over.won ? SCREEN_WIN : SCREEN_OVER;
      saveBest();
      if (state.over.won) {
        audio.coin();
        say('The Ember Festival! Embervale endures — press R for a new valley.');
      } else {
        audio.alarm();
        say(`The colony failed — ${state.over.cause}. Press R to try again.`);
      }
    }
  }
}

/** A click on the map: pick a plot, build on it, or repair it. */
function handleMapClick(point) {
  const at = input.plotAtPoint(point);
  if (!at) return;
  const plot = state.plots[at.row * GRID.cols + at.col];
  if (ui.buildChoice && plot.building === null) {
    const result = build(state, plot, ui.buildChoice);
    if (result.ok) {
      audio.build();
      ui.message = `Built! ${state.log[0] ?? ''}`;
      say(ui.message);
    } else {
      audio.click();
      say(result.why);
    }
    return;
  }
  ui.selected = plot;
  if (plot.building) {
    if (plot.damaged) {
      const result = repair(state, plot);
      say(result.ok ? 'Repaired.' : result.why);
      if (result.ok) audio.build();
    } else {
      say(`${BUILDINGS[plot.building].name} — pick a building in the menu, then click an empty plot.`);
    }
  }
}

/** A click in the side panel: pick a building, or a panel button. When the
 * menu is folded away, only its one button answers — and it reopens it. */
function handlePanelClick(point) {
  if (!ui.buildOpen) {
    const b = COLLAPSED_BUILD;
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
      ui.buildOpen = true;
      audio.click();
      say('Build menu open — pick a building, click a plot.');
      return true;
    }
    return false;
  }
  if (point.x < PANEL.x || point.x > PANEL.x + PANEL.w) return false;
  const menu = BUILD_ORDER;
  const bw = (PANEL.w - 32 - 8) / 2;
  const bh = 52;
  const top = PANEL.y + 26 + 12;
  for (let i = 0; i < menu.length; i += 1) {
    const bx = PANEL.x + 16 + (i % 2) * (bw + 8);
    const by = top + Math.floor(i / 2) * (bh + 6);
    if (point.x >= bx && point.x <= bx + bw && point.y >= by && point.y <= by + bh) {
      ui.buildChoice = menu[i];
      ui.selected = null;
      audio.click();
      say(`Building: ${menu[i]} — click an empty plot.`);
      return true;
    }
  }
  return false;
}

function handleAction(action) {
  if (screen === SCREEN_TITLE) {
    // Keys 1 and 2 pick the mode the cards advertise — they are not speed
    // keys here, because the game has not started yet.
    if (action === ACTION_CONFIRM || action === ACTION_MODE_CLASSIC || action === ACTION_SPEED_1) startGame('classic');
    else if (action === ACTION_MODE_DAILY || action === ACTION_SPEED_2) startGame('daily');
    return;
  }
  if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
    if (action === ACTION_RESTART || action === ACTION_CONFIRM) startGame(state.mode);
    return;
  }
  switch (action) {
    case ACTION_PAUSE:
      state.paused = !state.paused;
      screen = state.paused ? SCREEN_PAUSED : SCREEN_PLAY;
      say(state.paused ? 'Paused.' : 'Back to work.');
      break;
    case ACTION_RESTART:
      startGame(state.mode);
      break;
    case ACTION_SPEED_1: state.speed = 1; break;
    case ACTION_SPEED_2: state.speed = 2; break;
    case ACTION_SPEED_3: state.speed = 3; break;
    case ACTION_BUILD:
      ui.buildOpen = !ui.buildOpen;
      say(ui.buildOpen ? 'Build menu open — pick a building, click a plot.' : 'Build menu closed.');
      break;
    case ACTION_EXPEDITION: {
      const result = startExpedition(state);
      if (result.ok) audio.coin();
      say(result.ok ? 'Expedition away — two days. Fingers crossed.' : result.why);
      break;
    }
    case ACTION_TRADE_BUY: {
      const result = trade(state, 'buy');
      say(result.ok ? 'Trader paid. Food in the granary.' : result.why);
      if (result.ok) audio.coin();
      break;
    }
    case ACTION_TRADE_SELL: {
      const result = trade(state, 'sell');
      say(result.ok ? 'Trader paid. Gold in the purse.' : result.why);
      if (result.ok) audio.coin();
      break;
    }
    case ACTION_SOUND: {
      const on = audio.toggle();
      say(on ? 'Sound on.' : 'Sound off.');
      break;
    }
    default:
      break;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  for (const action of input.takeKeys()) handleAction(action);
  for (const click of input.takeClicks()) {
    if (screen === SCREEN_TITLE) {
      // Clicking a mode card starts it; anywhere else starts Classic.
      if (click.y >= 400 && click.y <= 452) {
        startGame(click.x < FIELD.width / 2 ? 'classic' : 'daily');
      } else {
        startGame('classic');
      }
      continue;
    }
    if (screen !== SCREEN_PLAY) continue;
    if (!handlePanelClick(click)) handleMapClick(click);
  }
  const hoverAt = input.hoverPlot();
  ui.hover = hoverAt ? state.plots[hoverAt.row * GRID.cols + hoverAt.col] : null;
  if (ui.message && now > ui.messageUntil) ui.message = '';
  // Fixed-step catch-up: the valley never depends on the display's rate.
  let remaining = dt;
  while (remaining > 0) {
    const slice = Math.min(STEP, remaining);
    step(slice);
    remaining -= slice;
  }
  renderer.draw(state, screen, ui, best);
  requestAnimationFrame(frame);
}

if (shot) {
  const staged = stageShot(shot, state, audio);
  screen = staged.screen;
  best = staged.best;
  renderer.draw(state, screen, ui, best);
  renderer.draw(state, screen, ui, best);
  window.__shotReady = true;
} else {
  if (params.get('mode') === 'daily') {
    startGame('daily');
  }
  requestAnimationFrame(frame);
}
