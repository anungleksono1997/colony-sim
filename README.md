# Embervale — a colony sim

[![make.fun bounty](https://make.fun/badge/best-colony-sim-game-20261203-0200.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200)
[![rank](https://make.fun/badge/best-colony-sim-game-20261203-0200/anungleksono1997/colony-sim/rank.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200)
[![reward](https://make.fun/badge/best-colony-sim-game-20261203-0200/anungleksono1997/colony-sim/reward.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200)

An original colony sim built for the [make.fun "Make the best colony sim game" bounty](https://make.fun/bounty/best-colony-sim-game-20261203-0200). Found a valley, keep every mouth fed, and keep the colony alive through four seasons — then raise the Ember Festival on day 28 — in a desktop browser from static files, no network requests, no build step.

## The one rule

**KEEP EVERY MOUTH FED.** Food in must beat mouths fed — every single day. Fed days in a row multiply your score (STREAK ×2, ×3, …); one hungry night resets the streak to ×1.

**To win:** survive 28 days with 6 buildings or more — the Ember Festival lights its fires on the morning of day 29.

## How to play

Open `game/index.html` in a desktop browser, or serve the folder with any static server, e.g. `python3 -m http.server` from `game/`.

- **Build:** click a building in the side panel, then click an empty plot. Terrain matters — farms love meadow soil (×1.5), lumber camps love forest, quarries love rock.
- **Expedition:** press E to send 2 colonists away for 2 days. 60% return loaded (+20 wood, +15 stone); 40% come back empty — and one may not come back at all.
- **Trade:** when a trader is in the valley, press T to buy 20 food for 10 gold, Y to sell 10 food for 6 gold.
- **Pause:** Space — **Speed:** 1/2/3 — **Restart instantly:** R — **Sound:** M

## The valley

- **4 resources** (food, wood, stone, gold) with a granary cap, **9 buildings** in a production chain (farm → granary → kitchen → market), **24 named colonists** who visibly walk to work each morning and home each night.
- **4 seasons** of 7 days: spring growth, summer, autumn harvest, winter — when farms give nothing and the colony lives off its stockpile.
- **Events:** droughts, storms that damage buildings, traders, migrants, and wolves every 5th night — a guard tower turns them away.
- **Game over names its cause:** STARVED, WOLVES, and the day it happened, with the final score, best streak, and medals earned (12 in all). **Winning names its festival:** survive 28 days with 6 buildings and the Ember Festival screen shows the same honours — final score, best streak, all medals earned.
- **2 modes:** Classic and Daily Seed — one valley per calendar day, the same for every player.

## Files

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` — the page and canvas.
- `game/src/config.js` — tuning, buildings, names, seasons, medals, palette.
- `game/src/random.js` — the seeded RNG (mulberry32).
- `game/src/state.js` — the colony's state: valley, people, stores, clock.
- `game/src/colonists.js` — where each colonist stands and walks.
- `game/src/buildings.js` — placement, costs, repair, demolition.
- `game/src/economy.js` — the day tick: production, dinner, scoring, streak.
- `game/src/events.js` — weather, wolves, traders, migrants.
- `game/src/render.js` — every pixel: HUD, map, build menu, title, game over.
- `game/src/audio.js` — WebAudio bleeps, no audio files.
- `game/src/input.js` — mouse and keyboard, read every frame.
- `game/src/main.js` — boot and the fixed-timestep loop.
- `game/src/shots.js` — the four screenshot scenes (title, play, game over, win).
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `screenshots/` — four real renders of the game's own code.

Sound is generated with WebAudio oscillators only. Best score persists in `localStorage`.
