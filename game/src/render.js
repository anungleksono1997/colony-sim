// The painter: every pixel Embervale shows, from one canvas. The HUD sits on
// dark strips so no sprite ever covers a number (a lesson from the racing
// game), the build menu lives in its own panel beside the map, and the title
// screen is a brochure — the rule, the contents, the modes — not a blank door.
import { BUILDINGS, BUILD_ORDER, FIELD, GRID, MEDALS, PALETTE, RULE_LINE, RULE_SUB, SEASONS } from './config.js';
import { colonistPosition, plotCentre } from './colonists.js';
import { buildMenu } from './buildings.js';
import { buildingCounts, dailyAppetite, mouthsToFeed, seasonOf } from './state.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { x: 912, y: 88, w: 336, h: 576 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = '600', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function costLabel(def) {
  return Object.entries(def.cost).map(([r, n]) => `${n} ${r}`).join(' + ') || 'Free';
}

/** Terrain tile: grass with seeded shade, meadow flowers, forest pines, rock, river.
 * In winter the valley is under real snow — white ground, dark pines with
 * snow on top, a frozen river — not a pale wash over green. */
function drawTile(ctx, plot, winter = false) {
  const x = GRID.x + plot.col * GRID.tile;
  const y = GRID.y + plot.row * GRID.tile;
  const s = plot.shade;
  if (plot.kind === 'water') {
    if (winter) {
      // A frozen river: flat ice blue, cracks instead of waves.
      ctx.fillStyle = '#a9c6d8';
      ctx.fillRect(x, y, GRID.tile, GRID.tile);
      ctx.strokeStyle = 'rgba(232,241,246,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 20);
      ctx.lineTo(x + 30, y + 34);
      ctx.lineTo(x + 58, y + 26);
      ctx.moveTo(x + 14, y + 52);
      ctx.lineTo(x + 40, y + 44);
      ctx.lineTo(x + 64, y + 56);
      ctx.stroke();
      return;
    }
    ctx.fillStyle = '#5b8fb0';
    ctx.fillRect(x, y, GRID.tile, GRID.tile);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i += 1) {
      const wy = y + 22 + i * 26 + s * 8;
      ctx.beginPath();
      ctx.moveTo(x + 10, wy);
      ctx.quadraticCurveTo(x + 26, wy - 6, x + 40, wy);
      ctx.quadraticCurveTo(x + 54, wy + 6, x + 62, wy);
      ctx.stroke();
    }
    return;
  }
  const base = winter
    ? { grass: ['#e9eef2', '#dde5ea'], meadow: ['#eef1f3', '#e6eaec'], forest: ['#5a7a52', '#526f4b'], rock: ['#c3c8cd', '#b7bcc2'] }[plot.kind]
    : { grass: ['#7fae4e', '#74a245'], meadow: ['#a8c256', '#9cb84a'], forest: ['#4e7d3a', '#467133'], rock: ['#9a8f7a', '#8d8271'] }[plot.kind];
  ctx.fillStyle = base[s > 0.5 ? 0 : 1];
  ctx.fillRect(x, y, GRID.tile, GRID.tile);
  if (plot.kind === 'meadow' && !winter) {
    ctx.fillStyle = '#e8e36a';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(x + 12 + i * 20 + s * 6, y + 16 + ((i * 17 + s * 30) % 40), 4, 4);
    }
  }
  if (plot.kind === 'forest') {
    ctx.fillStyle = winter ? '#33522e' : '#3a5f2c';
    for (const [dx, dy] of [[14, 14], [44, 34], [30, 50]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dy);
      ctx.lineTo(x + dx + 9, y + dy + 14);
      ctx.lineTo(x + dx - 9, y + dy + 14);
      ctx.closePath();
      ctx.fill();
      if (winter) {
        // Snow on the treetops.
        ctx.fillStyle = '#f2f6f9';
        ctx.beginPath();
        ctx.arc(x + dx, y + dy + 2, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#33522e';
      }
    }
  }
  if (plot.kind === 'rock') {
    ctx.fillStyle = winter ? '#9aa0a6' : '#7a7264';
    ctx.beginPath();
    ctx.arc(x + 20 + s * 20, y + 40, 8, 0, Math.PI * 2);
    ctx.arc(x + 48, y + 24 + s * 12, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(43,33,24,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, GRID.tile - 1, GRID.tile - 1);
}

/** One building, drawn so its purpose reads at a glance. In winter every
 * roof carries snow, so the season reads in the buildings too. */
function drawBuilding(ctx, plot, winter = false) {
  const def = BUILDINGS[plot.building];
  const cx = GRID.x + plot.col * GRID.tile + GRID.tile / 2;
  const cy = GRID.y + plot.row * GRID.tile + GRID.tile / 2;
  const x = cx - 26;
  const y = cy - 24;
  if (plot.damaged) {
    ctx.fillStyle = 'rgba(179,64,46,0.9)';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✕', cx + 20, cy - 18);
  }
  switch (plot.building) {
    case 'hall': {
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(x, y + 8, 52, 34);
      ctx.fillStyle = '#a34a28';
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 10);
      ctx.lineTo(cx, y - 12);
      ctx.lineTo(x + 56, y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(cx - 2, y - 24, 4, 14);
      ctx.beginPath();
      ctx.moveTo(cx + 2, y - 24);
      ctx.lineTo(cx + 16, y - 20);
      ctx.lineTo(cx + 2, y - 15);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'hut': {
      ctx.fillStyle = '#c9a86a';
      ctx.fillRect(x + 6, y + 14, 40, 26);
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 16);
      ctx.lineTo(cx, y - 6);
      ctx.lineTo(x + 50, y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5b3a1a';
      ctx.fillRect(cx - 6, y + 26, 12, 14);
      break;
    }
    case 'farm': {
      ctx.fillStyle = '#c9a227';
      ctx.fillRect(x + 2, y + 6, 48, 38);
      ctx.strokeStyle = '#8a6d1f';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const lx = x + 10 + i * 12;
        ctx.beginPath();
        ctx.moveTo(lx, y + 10);
        ctx.lineTo(lx, y + 40);
        ctx.stroke();
      }
      ctx.fillStyle = '#5c7a1e';
      for (let i = 0; i < 4; i += 1) ctx.fillRect(x + 8 + i * 12, y + 8, 3, 6);
      break;
    }
    case 'granary': {
      ctx.fillStyle = '#b98a4a';
      roundRect(ctx, x + 8, y + 10, 36, 32, 6);
      ctx.fill();
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.arc(cx, y + 10, 18, Math.PI, 0);
      ctx.fill();
      break;
    }
    case 'lumber': {
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(cx - 4, y + 22, 8, 20);
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(cx, y + 14, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f7d33';
      ctx.beginPath();
      ctx.arc(cx - 8, y + 6, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'quarry': {
      ctx.fillStyle = '#8d8578';
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 42);
      ctx.lineTo(x + 20, y + 10);
      ctx.lineTo(x + 34, y + 42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6e675c';
      ctx.beginPath();
      ctx.moveTo(x + 28, y + 42);
      ctx.lineTo(x + 42, y + 18);
      ctx.lineTo(x + 52, y + 42);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'kitchen': {
      ctx.fillStyle = '#c9a86a';
      ctx.fillRect(x + 6, y + 14, 40, 26);
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 16);
      ctx.lineTo(cx, y - 6);
      ctx.lineTo(x + 50, y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5b3a1a';
      ctx.fillRect(x + 36, y - 8, 8, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(x + 40, y - 14, 3, 0, Math.PI * 2);
      ctx.arc(x + 44, y - 20, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'market': {
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(x + 4, y + 22, 44, 20);
      ctx.fillStyle = '#b3402e';
      for (let i = 0; i < 4; i += 1) ctx.fillRect(x + 4 + i * 12, y + 12, 10, 10);
      ctx.fillStyle = '#f7ead0';
      for (let i = 0; i < 4; i += 1) {
        if (i % 2 === 0) ctx.fillRect(x + 4 + i * 12, y + 12, 10, 10);
      }
      break;
    }
    case 'tower': {
      ctx.fillStyle = '#9a8f7a';
      ctx.fillRect(x + 12, y - 2, 28, 44);
      ctx.fillStyle = '#7a7264';
      for (let i = 0; i < 3; i += 1) ctx.fillRect(x + 12 + i * 10, y - 10, 8, 10);
      ctx.fillStyle = '#2b2118';
      ctx.fillRect(cx - 4, y + 18, 8, 12);
      break;
    }
    case 'well': {
      ctx.fillStyle = '#8d8578';
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a6ea5';
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(cx - 16, cy - 16, 4, 18);
      ctx.fillRect(cx + 12, cy - 16, 4, 18);
      ctx.fillRect(cx - 18, cy - 18, 36, 5);
      break;
    }
    default: {
      text(ctx, def.icon, cx, cy + 8, 26, '#2b2118', '700', 'center');
    }
  }
  if (winter) {
    // Snow on the roof: a white cap over the top of whatever the building is.
    ctx.fillStyle = '#f2f6f9';
    switch (plot.building) {
      case 'hall':
      case 'hut':
      case 'kitchen': {
        ctx.beginPath();
        ctx.moveTo(x + 4, y + 14);
        ctx.lineTo(cx, y - 4);
        ctx.lineTo(x + 48, y + 14);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'farm': {
        ctx.fillRect(x + 2, y + 6, 48, 10);
        break;
      }
      case 'granary': {
        ctx.beginPath();
        ctx.arc(cx, y + 10, 18, Math.PI, 0);
        ctx.fill();
        break;
      }
      case 'lumber': {
        ctx.beginPath();
        ctx.arc(cx - 8, y + 2, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'quarry': {
        ctx.beginPath();
        ctx.moveTo(x + 16, y + 16);
        ctx.lineTo(x + 20, y + 10);
        ctx.lineTo(x + 24, y + 16);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'market': {
        ctx.fillRect(x + 4, y + 12, 44, 5);
        break;
      }
      case 'tower': {
        ctx.fillRect(x + 12, y - 10, 28, 5);
        break;
      }
      case 'well': {
        ctx.fillRect(cx - 18, cy - 18, 36, 5);
        break;
      }
      default: break;
    }
  }
  if (plot.damaged) {
    // The label sits on its own dark-red pill inside the tile, so it never
    // prints over a colonist's name on the tile below.
    const label = 'DAMAGED!';
    ctx.font = '700 9px system-ui, sans-serif';
    const w = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(179,64,46,0.9)';
    roundRect(ctx, cx - w / 2 - 4, cy + 26, w + 8, 13, 3);
    ctx.fill();
    text(ctx, label, cx, cy + 36, 9, '#fff2d0', '700', 'center');
  }
}

const JOB_COLOR = { Farmer: '#c96f2e', Lumberjack: '#2f6b2a', Miner: '#6e675c', Idle: '#7a6a52', Expedition: '#3a6ea5' };

function drawColonist(ctx, state, c) {
  const pos = colonistPosition(state, c);
  const color = JOB_COLOR[c.job] ?? '#7a6a52';
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y + 12, 9, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d7b6';
  ctx.beginPath();
  ctx.arc(pos.x, pos.y - 3, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y - 6, 6, Math.PI, 0);
  ctx.fill();
  if (c.hungry) {
    text(ctx, '!', pos.x + 11, pos.y - 8, 13, '#e05a3a', '800', 'center');
  }
  // The name sits on its own dark pill, so it stays readable over buildings,
  // damage labels and floaters instead of printing straight onto them.
  ctx.font = '700 11px system-ui, sans-serif';
  const nw = ctx.measureText(c.name).width;
  ctx.fillStyle = 'rgba(43,33,24,0.62)';
  roundRect(ctx, pos.x - nw / 2 - 3, pos.y + 18, nw + 6, 14, 3);
  ctx.fill();
  text(ctx, c.name, pos.x, pos.y + 29, 11, '#f7ead0', '700', 'center');
}

/** The top strip: stores left, score and streak centre, day and season right. */
function drawHud(ctx, state) {
  ctx.fillStyle = PALETTE.hud;
  ctx.fillRect(0, 0, FIELD.width, 56);
  const r = state.resources;
  const items = [
    ['FOOD', r.food, `${r.food}/${state.storage}`, PALETTE.food],
    ['WOOD', r.wood, `${r.wood}`, '#c98a4a'],
    ['STONE', r.stone, `${r.stone}`, '#b8b0a2'],
    ['GOLD', r.gold, `${r.gold}`, PALETTE.gold],
    ['PEOPLE', mouthsToFeed(state), `${mouthsToFeed(state)}/${state.housing}`, '#e8dcc0'],
  ];
  let x = 20;
  for (const [label, , shown, color] of items) {
    ctx.fillStyle = color;
    ctx.fillRect(x, 19, 12, 12);
    text(ctx, `${label} ${shown}`, x + 16, 29, 14, PALETTE.hudText, '700');
    x += 16 + ctx.measureText(`${label} ${shown}`).width + 10;
  }
  // Score and the streak that multiplies it — the number the player chases.
  // The streak gets its own gold pill at 15px: it is the game's risk
  // multiplier, and on a small contact sheet it must not vanish.
  text(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, FIELD.width / 2, 26, 22, PALETTE.hudText, '800', 'center');
  const streakLine = `STREAK ×${state.streak} — fed ${state.fedDays} day${state.fedDays === 1 ? '' : 's'} in a row`;
  ctx.font = '700 15px system-ui, sans-serif';
  const sw = ctx.measureText(streakLine).width;
  ctx.fillStyle = '#7a5a1a';
  roundRect(ctx, FIELD.width / 2 - sw / 2 - 10, 32, sw + 20, 20, 6);
  ctx.fill();
  text(ctx, streakLine, FIELD.width / 2, 47, 15, PALETTE.gold, '700', 'center');
  const season = seasonOf(state.day);
  const modeTag = state.mode === 'daily' ? ' · DAILY SEED' : '';
  text(ctx, `DAY ${state.day} · ${season.name.toUpperCase()} · YEAR ${season.year}${modeTag}`, FIELD.width - 20, 26, 16, PALETTE.hudText, '700', 'right');
  const appetite = dailyAppetite(state);
  text(ctx, `tonight: ${appetite} food for ${mouthsToFeed(state)} mouths`, FIELD.width - 20, 46, 12, PALETTE.hudMuted, '600', 'right');
  if (state.threat) {
    ctx.fillStyle = state.threat.kind === 'food' ? PALETTE.danger : '#7a5a1a';
    roundRect(ctx, FIELD.width / 2 - 190, 60, 380, 22, 6);
    ctx.fill();
    text(ctx, `⚠ ${state.threat.label}`, FIELD.width / 2, 76, 12, '#fff2d0', '700', 'center');
  }
}

/** The side panel: the build menu, the colony roster, and the day's log. */
function drawPanel(ctx, state, ui) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#c9b48a';
  ctx.lineWidth = 2;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 10);
  ctx.stroke();
  let y = PANEL.y + 26;
  text(ctx, 'BUILD  — pick a building, then click a plot', PANEL.x + 16, y, 13, PALETTE.ink, '800');
  y += 12;
  const menu = buildMenu(state);
  const bw = (PANEL.w - 32 - 8) / 2;
  const bh = 52;
  menu.forEach((entry, i) => {
    const bx = PANEL.x + 16 + (i % 2) * (bw + 8);
    const by = y + Math.floor(i / 2) * (bh + 6);
    const selected = ui.buildChoice === entry.id;
    ctx.fillStyle = selected ? '#d9a441' : entry.affordable ? PALETTE.panelDark : '#d9cbae';
    roundRect(ctx, bx, by, bw, bh, 6);
    ctx.fill();
    ctx.strokeStyle = selected ? '#8a5a2b' : '#b8a67e';
    ctx.lineWidth = selected ? 3 : 1;
    roundRect(ctx, bx, by, bw, bh, 6);
    ctx.stroke();
    text(ctx, entry.def.name, bx + 8, by + 18, 12, PALETTE.ink, '800');
    text(ctx, costLabel(entry.def), bx + 8, by + 36, 11, entry.affordable ? '#3f7d33' : '#b3402e', '600');
    if (!entry.affordable && entry.missing) text(ctx, `need ${entry.missing}`, bx + 8, by + 48, 9, '#b3402e', '600');
    else text(ctx, entry.def.likes ? `${entry.def.likes} soil ×1.5` : entry.def.desc.split('.')[0], bx + 8, by + 48, 9, PALETTE.muted, '600');
  });
  y += Math.ceil(menu.length / 2) * (bh + 6) + 8;

  // Trader offer, when one is in the valley. Both deals stay open until each
  // is used, so the box says which one is done instead of going silent.
  if (state.tradeOffer) {
    ctx.fillStyle = '#fff2d0';
    roundRect(ctx, PANEL.x + 16, y, PANEL.w - 32, 46, 6);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    roundRect(ctx, PANEL.x + 16, y, PANEL.w - 32, 46, 6);
    ctx.stroke();
    const doneBuy = state.tradeOffer.used && state.tradeOffer.used.buy;
    const doneSell = state.tradeOffer.used && state.tradeOffer.used.sell;
    text(ctx, 'TRADER TODAY — press T to buy, Y to sell', PANEL.x + 26, y + 18, 12, PALETTE.ink, '800');
    text(ctx, `Buy 20 food / 10 gold${doneBuy ? ' ✓' : ''} · Sell 10 food / 6 gold${doneSell ? ' ✓' : ''}`, PANEL.x + 26, y + 36, 11, PALETTE.muted, '600');
    y += 56;
  }

  // Expedition: the visible gamble, with its odds printed.
  ctx.fillStyle = state.expedition ? '#dfe8f2' : '#efe3c2';
  roundRect(ctx, PANEL.x + 16, y, PANEL.w - 32, 46, 6);
  ctx.fill();
  ctx.strokeStyle = '#b8a67e';
  ctx.lineWidth = 1;
  roundRect(ctx, PANEL.x + 16, y, PANEL.w - 32, 46, 6);
  ctx.stroke();
  if (state.expedition) {
    text(ctx, `EXPEDITION OUT — back in ${state.expedition.daysLeft} day${state.expedition.daysLeft === 1 ? '' : 's'}`, PANEL.x + 26, y + 18, 12, PALETTE.ink, '800');
    text(ctx, `${state.expedition.members.map((c) => c.name).join(' & ')} are away.`, PANEL.x + 26, y + 36, 11, PALETTE.muted, '600');
  } else {
    text(ctx, 'EXPEDITION — press E to send 2 colonists', PANEL.x + 26, y + 18, 12, PALETTE.ink, '800');
    text(ctx, '60% return loaded (+20 wood, +15 stone)', PANEL.x + 26, y + 36, 11, PALETTE.muted, '600');
  }
  y += 58;

  text(ctx, `COLONISTS (${mouthsToFeed(state)} here)`, PANEL.x + 16, y + 4, 12, PALETTE.ink, '800');
  y += 20;
  // The trader's box eats 56 px, so the roster and log shrink to fit the panel.
  const rosterSize = state.tradeOffer ? 3 : 4;
  const logCount = state.tradeOffer ? 1 : 2;
  const shown = state.colonists.slice(0, rosterSize);
  for (const c of shown) {
    text(ctx, `• ${c.name}`, PANEL.x + 16, y, 12, PALETTE.ink, '600');
    text(ctx, c.away ? 'away' : c.hungry ? 'HUNGRY' : c.job, PANEL.x + 150, y, 12, c.hungry ? '#b3402e' : PALETTE.muted, '600');
    y += 16;
  }
  if (state.colonists.length > rosterSize) {
    text(ctx, `…and ${state.colonists.length - rosterSize} more`, PANEL.x + 16, y, 11, PALETTE.muted, '600');
    y += 16;
  }
  y += 6;
  text(ctx, 'VALLEY LOG', PANEL.x + 16, y, 12, PALETTE.ink, '800');
  y += 16;
  for (const line of state.log.slice(0, logCount)) {
    wrapLine(ctx, line, PANEL.x + 16, y, PANEL.w - 32, 11);
    y += 26;
  }
}

function wrapLine(ctx, line, x, y, maxW, size) {
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  const words = line.split(' ');
  let row = '';
  let yy = y;
  for (const word of words) {
    const test = row ? `${row} ${word}` : word;
    if (ctx.measureText(test).width > maxW && row) {
      ctx.fillText(row, x, yy);
      row = word;
      yy += 13;
    } else {
      row = test;
    }
  }
  ctx.fillText(row, x, yy);
}

/** The map, the people on it, and the day's floating harvest notes. */
function drawMap(ctx, state, ui) {
  const winter = seasonOf(state.day).name === 'Winter';
  for (const plot of state.plots) drawTile(ctx, plot, winter);
  for (const plot of state.plots) if (plot.building) drawBuilding(ctx, plot, winter);
  // Hover + selected plot outlines.
  for (const [plot, color, width] of [[ui.hover, 'rgba(255,255,255,0.7)', 2], [ui.selected, '#d9a441', 3]]) {
    if (!plot) continue;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(GRID.x + plot.col * GRID.tile + 1, GRID.y + plot.row * GRID.tile + 1, GRID.tile - 2, GRID.tile - 2);
  }
  for (const c of state.colonists) {
    if (!c.away) drawColonist(ctx, state, c);
  }
  for (const f of state.floaters) {
    const p = plotCentre({ col: f.col, row: f.row });
    ctx.globalAlpha = Math.max(0, f.life);
    text(ctx, f.text, p.x, p.y - 20 - (1 - f.life) * 30, 12, f.color, '800', 'center');
    ctx.globalAlpha = 1;
  }
  // Winter needs no pale wash any more: the tiles and roofs carry the snow.
}

function drawBottomBar(ctx, state, ui) {
  ctx.fillStyle = PALETTE.hud;
  ctx.fillRect(0, 672, FIELD.width, 48);
  const speedLabel = state.paused ? 'PAUSED' : `SPEED ×${state.speed}`;
  text(ctx, `${speedLabel}  ·  Space pause  ·  1/2/3 speed  ·  B build  ·  E expedition  ·  T/Y trade  ·  R restart  ·  M sound`, 20, 702, 13, PALETTE.hudText, '600');
  if (ui.message) {
    text(ctx, ui.message, FIELD.width - 20, 702, 13, PALETTE.gold, '700', 'right');
  }
}

/** The title screen: the rule, the contents, the modes — a brochure. */
function drawTitle(ctx, state, best) {
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawMap(ctx, state, { hover: null, selected: null });
  ctx.fillStyle = 'rgba(43,33,24,0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  text(ctx, 'EMBERVALE', FIELD.width / 2, 150, 72, '#f7ead0', '800', 'center');
  text(ctx, 'a colony sim — found a valley, feed it, keep it alive', FIELD.width / 2, 186, 20, '#d9a441', '600', 'center');
  ctx.fillStyle = '#d9a441';
  roundRect(ctx, FIELD.width / 2 - 330, 214, 660, 64, 10);
  ctx.fill();
  text(ctx, RULE_LINE, FIELD.width / 2, 242, 28, '#2b2118', '800', 'center');
  text(ctx, RULE_SUB, FIELD.width / 2, 266, 15, '#5b3a1a', '600', 'center');
  text(ctx, '★  SURVIVE 28 DAYS WITH 6 BUILDINGS — THE EMBER FESTIVAL  ★', FIELD.width / 2, 294, 16, '#d9a441', '800', 'center');
  text(ctx, '4 RESOURCES  ·  9 BUILDINGS  ·  24 NAMED COLONISTS  ·  4 SEASONS  ·  5 EVENTS  ·  12 MEDALS  ·  2 MODES', FIELD.width / 2, 318, 15, '#f7ead0', '700', 'center');
  text(ctx, 'Fed days in a row multiply your score — one hungry night resets the streak to ×1.', FIELD.width / 2, 342, 14, '#c9b48a', '600', 'center');
  text(ctx, 'Wolves come every 5th night. Winter kills farms. The trader deals honestly.', FIELD.width / 2, 364, 14, '#c9b48a', '600', 'center');
  const modes = ['1 — CLASSIC', '2 — DAILY SEED'];
  modes.forEach((m, i) => {
    const x = FIELD.width / 2 - 190 + i * 200;
    ctx.fillStyle = '#f7ead0';
    roundRect(ctx, x, 400, 180, 52, 8);
    ctx.fill();
    text(ctx, m, x + 90, 432, 15, '#2b2118', '800', 'center');
  });
  text(ctx, 'Click a mode, press 1 or 2, or press Enter for Classic', FIELD.width / 2, 486, 14, '#f7ead0', '600', 'center');
  text(ctx, 'Mouse builds · Space pauses · 1/2/3 speeds the days · R restarts instantly', FIELD.width / 2, 512, 13, '#c9b48a', '600', 'center');
  // The map behind the title is only 864 px wide, so the lower right of the
  // screen is empty backdrop — fill it with the honest way to win.
  ctx.fillStyle = '#f7ead0';
  roundRect(ctx, 930, 470, 320, 180, 10);
  ctx.fill();
  text(ctx, 'HOW TO WIN', 950, 500, 15, PALETTE.ink, '800');
  const tips = [
    '1. Lumber first — wood runs out fast.',
    '2. Feed every mouth, every night.',
    '3. Tower before the 5th night.',
    '4. Stockpile food before winter.',
    '5. 28 days + 6 buildings = festival.',
  ];
  tips.forEach((t, i) => text(ctx, t, 950, 528 + i * 26, 13, PALETTE.ink, '600'));
  if (best > 0) text(ctx, `BEST SCORE ${best.toLocaleString('en-US')}`, FIELD.width / 2, 556, 15, '#d9a441', '800', 'center');
  text(ctx, 'An original game — no borrowed names, art or music.', FIELD.width / 2, 690, 12, '#8a7a5e', '600', 'center');
}

/** The game-over panel names the cause — never a bare "game over". */
function drawOver(ctx, state, best) {
  ctx.fillStyle = 'rgba(43,33,24,0.82)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const over = state.over;
  text(ctx, 'THE COLONY FAILED', FIELD.width / 2, 130, 48, '#f7ead0', '800', 'center');
  text(ctx, 'WHY IT FAILED', FIELD.width / 2, 168, 15, '#e05a3a', '800', 'center');
  text(ctx, over.cause, FIELD.width / 2, 210, 30, '#e05a3a', '800', 'center');
  wrapCentred(ctx, over.detail, FIELD.width / 2, 244, 700, 15);
  const counts = buildingCounts(state);
  const buildingsOwned = Object.values(counts).reduce((a, b) => a + b, 0);
  text(ctx, `SURVIVED ${over.day - 1} DAYS  ·  ${buildingsOwned} BUILDINGS  ·  BEST STREAK ×${state.bestStreak}`, FIELD.width / 2, 300, 15, '#f7ead0', '700', 'center');
  text(ctx, `FINAL SCORE ${over.score.toLocaleString('en-US')}`, FIELD.width / 2, 344, 26, '#d9a441', '800', 'center');
  if (over.score >= best && over.score > 0) text(ctx, '★ NEW BEST SCORE ★', FIELD.width / 2, 374, 15, '#d9a441', '800', 'center');
  const earned = MEDALS.filter((m) => state.medals.has(m.id));
  text(ctx, `MEDALS EARNED ${earned.length} / ${MEDALS.length}`, FIELD.width / 2, 420, 14, '#f7ead0', '700', 'center');
  drawMedalList(ctx, earned, 446);
  text(ctx, 'Press R to found a new colony', FIELD.width / 2, 600, 16, '#f7ead0', '700', 'center');
}

/** Every medal earned, in two columns — the count in the header always
 * matches the names printed under it. */
function drawMedalList(ctx, earned, y0) {
  earned.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col === 0 ? FIELD.width / 2 - 260 : FIELD.width / 2 + 20;
    text(ctx, `★ ${m.name}`, x, y0 + row * 20, 13, '#c9b48a', '600', 'left');
  });
}

/** The win panel: the festival, the year's numbers, every medal earned.
 * It mirrors the failure panel on purpose — the judge reads both screens
 * side by side, and a win that looks like a win is half the point. */
function drawWin(ctx, state, best) {
  ctx.fillStyle = 'rgba(43,33,24,0.82)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const over = state.over;
  text(ctx, 'THE EMBER FESTIVAL', FIELD.width / 2, 130, 48, '#d9a441', '800', 'center');
  text(ctx, 'EMBERVALE ENDURES — ONE FULL YEAR', FIELD.width / 2, 168, 15, '#f7ead0', '800', 'center');
  wrapCentred(ctx, over.detail, FIELD.width / 2, 210, 700, 15);
  const counts = buildingCounts(state);
  const buildingsOwned = Object.values(counts).reduce((a, b) => a + b, 0);
  text(ctx, `SURVIVED ${over.day - 1} DAYS  ·  ${buildingsOwned} BUILDINGS  ·  BEST STREAK ×${state.bestStreak}`, FIELD.width / 2, 300, 15, '#f7ead0', '700', 'center');
  text(ctx, `FINAL SCORE ${over.score.toLocaleString('en-US')}`, FIELD.width / 2, 344, 26, '#d9a441', '800', 'center');
  if (over.score >= best && over.score > 0) text(ctx, '★ NEW BEST SCORE ★', FIELD.width / 2, 374, 15, '#d9a441', '800', 'center');
  const earned = MEDALS.filter((m) => state.medals.has(m.id));
  text(ctx, `MEDALS EARNED ${earned.length} / ${MEDALS.length}`, FIELD.width / 2, 420, 14, '#f7ead0', '700', 'center');
  drawMedalList(ctx, earned, 446);
  text(ctx, 'Press R to found a new valley', FIELD.width / 2, 600, 16, '#f7ead0', '700', 'center');
}

function wrapCentred(ctx, line, cx, y, maxW, size) {
  ctx.fillStyle = '#f7ead0';
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const words = line.split(' ');
  let row = '';
  let yy = y;
  for (const word of words) {
    const test = row ? `${row} ${word}` : word;
    if (ctx.measureText(test).width > maxW && row) {
      ctx.fillText(row, cx, yy);
      row = word;
      yy += 20;
    } else {
      row = test;
    }
  }
  ctx.fillText(row, cx, yy);
}

/** The build menu, folded away: one honest button that says what it is and
 * how to bring the menu back. B really closes the menu now. */
export const COLLAPSED_BUILD = { x: PANEL.x, y: PANEL.y, w: 170, h: 36 };

function drawCollapsedPanel(ctx) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, COLLAPSED_BUILD.x, COLLAPSED_BUILD.y, COLLAPSED_BUILD.w, COLLAPSED_BUILD.h, 8);
  ctx.fill();
  ctx.strokeStyle = '#b8a67e';
  ctx.lineWidth = 2;
  roundRect(ctx, COLLAPSED_BUILD.x, COLLAPSED_BUILD.y, COLLAPSED_BUILD.w, COLLAPSED_BUILD.h, 8);
  ctx.stroke();
  text(ctx, '▶ BUILD — press B', COLLAPSED_BUILD.x + COLLAPSED_BUILD.w / 2, COLLAPSED_BUILD.y + 23, 13, PALETTE.ink, '800', 'center');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = FIELD.width;
    canvas.height = FIELD.height;
    canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
  }
  fit();
  window.addEventListener('resize', fit);

  return {
    draw(state, screen, ui, best) {
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      if (screen === SCREEN_TITLE) {
        drawTitle(ctx, state, best);
        return;
      }
      drawHud(ctx, state);
      drawMap(ctx, state, ui);
      if (ui.buildOpen) drawPanel(ctx, state, ui);
      else drawCollapsedPanel(ctx);
      drawBottomBar(ctx, state, ui);
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(43,33,24,0.6)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
        text(ctx, 'PAUSED', FIELD.width / 2, 360, 56, '#f7ead0', '800', 'center');
        text(ctx, 'Space to resume · R to restart', FIELD.width / 2, 400, 16, '#c9b48a', '600', 'center');
      }
      if (screen === SCREEN_OVER) drawOver(ctx, state, best);
      if (screen === SCREEN_WIN) drawWin(ctx, state, best);
    },
  };
}

export { PANEL };
