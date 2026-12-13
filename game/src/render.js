// Emberfall Tactics — all drawing. Canvas 2D, no images: every tile, tree,
// unit silhouette and panel is painted from code so the game ships as text.

import { VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, PANEL_W, PALETTE, TEAM, TERRAIN } from './config.js';
import { forecast } from './combat.js';

const tileXY = (x, y) => [BOARD_X + x * TILE, BOARD_Y + y * TILE];
const center = (x, y) => [BOARD_X + x * TILE + TILE / 2, BOARD_Y + y * TILE + TILE / 2];

// Deterministic speckle so terrain texture never shimmers between frames.
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function drawScene(ctx, state, t) {
  drawBackdrop(ctx, t);
  drawHeader(ctx, state);
  drawBoard(ctx, state, t);
  drawOverlays(ctx, state, t);
  drawUnits(ctx, state, t);
  drawEffects(ctx, state);
  drawPanel(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state, t);
  if (state.screen === 'victory' || state.screen === 'defeat') drawEndScreen(ctx, state);
  if (state.showHelp) drawHelp(ctx);
  if (state.banner) drawBanner(ctx, state);
}

function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#2e2118'); g.addColorStop(0.55, '#1d150f'); g.addColorStop(1, '#120d09');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting embers.
  for (let i = 0; i < 42; i++) {
    const x = (hash(i, 7, 1) * VIEW_W + t * 0.012 * (1 + hash(i, 7, 2))) % VIEW_W;
    const y = VIEW_H - ((hash(i, 7, 3) * VIEW_H + t * 0.02 * (0.5 + hash(i, 7, 4))) % VIEW_H);
    ctx.fillStyle = `rgba(255,${140 + Math.floor(hash(i, 7, 5) * 80)},60,${0.25 + hash(i, 7, 6) * 0.5})`;
    ctx.beginPath(); ctx.arc(x, y, 1 + hash(i, 7, 7) * 2, 0, 7); ctx.fill();
  }
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10); ctx.fill(); ctx.stroke();
  if (title) {
    ctx.fillStyle = PALETTE.gold; ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'left'; ctx.fillText(title, x + 14, y + 24);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawHeader(ctx, state) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold; ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('🔥 EMBERFALL TACTICS', 26, 42);
  ctx.fillStyle = PALETTE.inkDim; ctx.font = '15px Georgia, serif';
  ctx.fillText(state.map.name + '  ·  ' + state.map.objective, 28, 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.ink; ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('Round ' + state.round, VIEW_W - 26, 42);
  const aliveP = state.units.filter(u => u.alive && u.team === TEAM.PLAYER).length;
  const aliveE = state.units.filter(u => u.alive && u.team === TEAM.ENEMY).length;
  ctx.font = '14px Georgia, serif'; ctx.fillStyle = PALETTE.inkDim;
  ctx.fillText(`Your company ${aliveP}  ·  Enemy ${aliveE}`, VIEW_W - 26, 66);
  drawTurnOrder(ctx, state);
}

// The initiative strip: who acts next, always readable at a glance.
function drawTurnOrder(ctx, state) {
  const order = state.turnOrder.filter(u => u.alive);
  const x0 = 26, y = 78, chip = 34;
  ctx.textAlign = 'left'; ctx.fillStyle = PALETTE.inkDim; ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('TURN ORDER', x0, y + 4);
  order.forEach((u, i) => {
    const x = x0 + 92 + i * (chip + 6);
    const active = u === state.active;
    ctx.fillStyle = u.team === TEAM.PLAYER ? PALETTE.playerDark : PALETTE.enemyDark;
    ctx.strokeStyle = active ? PALETTE.cursor : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active ? 3 : 1;
    roundRect(ctx, x, y - 14, chip, chip, 8); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText(u.name[0], x + chip / 2, y + 8);
    if (u.acted && !active) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, x, y - 14, chip, chip, 8); ctx.fill(); }
    if (active) { ctx.fillStyle = PALETTE.cursor; ctx.font = 'bold 12px Georgia, serif'; ctx.fillText('▼', x + chip / 2, y - 18); }
  });
  ctx.textAlign = 'left';
}

const TILE_COLORS = {
  plain: ['#7a8f4a', '#718547'], road: ['#a8895a', '#9c7f52'], forest: ['#4d6b35', '#456231'],
  hill: ['#8a7a52', '#7f6f4b'], fort: ['#8d8578', '#7f7769'], water: ['#2e6f9e', '#2a658f'],
  bridge: ['#9a7a4e', '#8d6f45'], lava: ['#5a2c1c', '#522818'],
};

function drawBoard(ctx, state, t) {
  // Board frame + drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const kind = state.terrain[y][x];
    const [px, py] = tileXY(x, y);
    ctx.fillStyle = TILE_COLORS[kind][(x + y) % 2];
    ctx.fillRect(px, py, TILE, TILE);
    drawTerrainDetail(ctx, kind, x, y, px, py, t);
    ctx.strokeStyle = 'rgba(20,14,8,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }
}

function drawTerrainDetail(ctx, kind, x, y, px, py, t) {
  const r = n => hash(x, y, n);
  if (kind === 'plain' || kind === 'road') {
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 6 + r(i) * 48, py + 6 + r(i + 9) * 48, 3, 2);
    if (kind === 'road') { ctx.fillStyle = 'rgba(90,66,38,0.5)'; ctx.fillRect(px, py + 26, TILE, 4); ctx.fillRect(px, py + 36, TILE, 3); }
  }
  if (kind === 'forest') {
    for (const [ox, oy, s] of [[16, 20, 1], [40, 14, 0.8], [28, 38, 1.1]]) {
      ctx.fillStyle = '#5a4028'; ctx.fillRect(px + ox - 2, py + oy + 12 * s, 4, 8);
      ctx.fillStyle = '#2f5526';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 14 * s);
      ctx.lineTo(px + ox - 12 * s, py + oy + 14 * s); ctx.lineTo(px + ox + 12 * s, py + oy + 14 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c6b31';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 8 * s);
      ctx.lineTo(px + ox - 8 * s, py + oy + 10 * s); ctx.lineTo(px + ox + 8 * s, py + oy + 10 * s);
      ctx.closePath(); ctx.fill();
    }
  }
  if (kind === 'hill') {
    ctx.fillStyle = '#6e5f42';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 48); ctx.lineTo(px + 30, py + 14); ctx.lineTo(px + 54, py + 48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e0cc';
    ctx.beginPath(); ctx.moveTo(px + 24, py + 24); ctx.lineTo(px + 30, py + 14); ctx.lineTo(px + 37, py + 25);
    ctx.lineTo(px + 32, py + 28); ctx.lineTo(px + 28, py + 25); ctx.closePath(); ctx.fill();
  }
  if (kind === 'water') {
    ctx.strokeStyle = 'rgba(190,230,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(t / 500 + x + i) * 2;
      ctx.beginPath(); ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 32, wy);
      ctx.quadraticCurveTo(px + 44, wy + 5, px + 54, wy); ctx.stroke();
    }
  }
  if (kind === 'bridge') {
    ctx.fillStyle = '#7d5f38';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 12, py + 6, 8, TILE - 12);
    ctx.fillStyle = '#5f4726'; ctx.fillRect(px, py + 4, TILE, 5); ctx.fillRect(px, py + TILE - 9, TILE, 5);
  }
  if (kind === 'fort') {
    ctx.fillStyle = '#6f675a'; ctx.fillRect(px + 8, py + 16, TILE - 16, TILE - 24);
    ctx.fillStyle = '#857c6c';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 12, py + 8, 8, 10);
    ctx.fillStyle = '#3a332a'; ctx.fillRect(px + 26, py + 34, 10, 16);
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath(); ctx.moveTo(px + 31, py + 8); ctx.lineTo(px + 44, py + 12); ctx.lineTo(px + 31, py + 17); ctx.closePath(); ctx.fill();
  }
  if (kind === 'lava') {
    const pulse = 0.65 + Math.sin(t / 300 + x * 2 + y) * 0.35;
    ctx.strokeStyle = `rgba(255,${Math.floor(90 + pulse * 70)},30,${pulse})`; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 40); ctx.lineTo(px + 22, py + 26); ctx.lineTo(px + 34, py + 36); ctx.lineTo(px + 54, py + 18);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,190,80,0.8)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(px + 14, py + 54); ctx.lineTo(px + 30, py + 42); ctx.lineTo(px + 48, py + 50); ctx.stroke();
  }
}

function drawOverlays(ctx, state, t) {
  const paint = (tiles, fill, edge) => {
    for (const [x, y] of tiles) {
      const [px, py] = tileXY(x, y);
      ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = edge; ctx.lineWidth = 1.6; ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  };
  if (state.showThreat) paint([...state.threat].map(k => k.split(',').map(Number)), 'rgba(255,60,60,0.16)', 'rgba(255,90,90,0.35)');
  if (state.moveTiles) paint(state.moveTiles, PALETTE.moveFill, PALETTE.moveEdge);
  if (state.atkTiles) paint(state.atkTiles, PALETTE.atkFill, PALETTE.atkEdge);
  if (state.healTiles) paint(state.healTiles, PALETTE.healFill, 'rgba(150,255,190,0.9)');
  // Path preview dots.
  if (state.pathPreview) {
    ctx.fillStyle = '#fff3c4';
    for (const [x, y] of state.pathPreview) {
      const [cx, cy] = center(x, y);
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
    }
  }
  // Cursor.
  const [cx, cy] = tileXY(state.cursor.x, state.cursor.y);
  const pulse = 2 + Math.sin(t / 180) * 1.2;
  ctx.strokeStyle = PALETTE.cursor; ctx.lineWidth = 3;
  const L = 14;
  for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox + dx * pulse, cy + oy + dy * (pulse + L));
    ctx.lineTo(cx + ox + dx * pulse, cy + oy + dy * pulse);
    ctx.lineTo(cx + ox + dx * (pulse + L), cy + oy + dy * pulse);
    ctx.stroke();
  }
}

// Distinct silhouettes per class: shield, bow, staff, halo, hood, horse…
function drawUnitFigure(ctx, u, cx, cy, s, t) {
  const team = u.team === TEAM.PLAYER;
  const body = team ? '#2f6fb4' : '#a03a30';
  const trim = team ? '#bfe0ff' : '#ffc4b8';
  const skin = '#eec39a';
  const bob = Math.sin(t / 420 + u.id * 1.7) * 1.6;
  ctx.save(); ctx.translate(cx, cy + bob); ctx.scale(u.facing * s, s);
  // Shadow + team ring handled by caller; here: the figure.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 20 - bob, 17, 5.5, 0, 0, 7); ctx.fill();
  const robe = (color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-11, 20); ctx.lineTo(-7, -4); ctx.lineTo(7, -4); ctx.lineTo(11, 20); ctx.closePath(); ctx.fill();
  };
  const head = (y = -11) => { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, y, 7, 0, 7); ctx.fill(); };
  switch (u.cls) {
    case 'knight': case 'warlord': {
      robe(body);
      ctx.fillStyle = '#c8ccd4'; ctx.fillRect(-8, -18, 16, 12); // helm
      ctx.fillStyle = '#2b2b30'; ctx.fillRect(-6, -12, 12, 3); // visor
      ctx.fillStyle = u.cls === 'warlord' ? PALETTE.gold : PALETTE.ember;
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(-12, -26, -14, -14); ctx.quadraticCurveTo(-6, -18, 0, -15); ctx.fill(); // plume
      ctx.fillStyle = team ? '#8fb8dd' : '#d98a7a'; // shield
      ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(19, -6); ctx.lineTo(19, 8); ctx.quadraticCurveTo(14, 16, 9, 10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 3.4; // sword
      ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-19, -12); ctx.stroke();
      break;
    }
    case 'archer': {
      robe('#4d6b35'); head();
      ctx.fillStyle = '#3c5527'; ctx.beginPath(); ctx.arc(0, -13, 8, Math.PI, 0); ctx.fill(); // hood
      ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 3; // bow
      ctx.beginPath(); ctx.arc(13, 0, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#f3e7cf'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(17.5, -14); ctx.lineTo(17.5, 14); ctx.stroke();
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(20, 0); ctx.stroke(); // arrow
      break;
    }
    case 'mage': case 'cultist': {
      robe(u.cls === 'mage' ? '#6b3fa0' : '#3d2b4d'); head();
      ctx.fillStyle = u.cls === 'mage' ? '#54307e' : '#2c1e38'; // tall hat
      ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(3, -32); ctx.lineTo(10, -14); ctx.closePath(); ctx.fill();
      ctx.fillRect(-12, -16, 24, 4);
      ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 3; // staff
      ctx.beginPath(); ctx.moveTo(13, 18); ctx.lineTo(15, -18); ctx.stroke();
      const glow = 0.7 + Math.sin(t / 200 + u.id) * 0.3;
      ctx.fillStyle = `rgba(255,140,50,${glow})`;
      ctx.beginPath(); ctx.arc(15, -21, 5.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,150,0.9)';
      ctx.beginPath(); ctx.arc(15, -21, 2.4, 0, 7); ctx.fill();
      break;
    }
    case 'cleric': {
      robe('#e8e2d2'); head();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.6; // halo
      ctx.beginPath(); ctx.ellipse(0, -22, 8, 3, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = PALETTE.gold; // cross staff
      ctx.fillRect(12, -20, 3.4, 38); ctx.fillRect(7, -14, 13, 3.4);
      ctx.fillStyle = '#b8452e'; ctx.fillRect(-7, -2, 14, 4); // sash
      break;
    }
    case 'rogue': {
      robe('#33383f'); head(-10);
      ctx.fillStyle = '#22262c'; ctx.beginPath(); ctx.arc(0, -12, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillStyle = '#22262c'; ctx.fillRect(-7, -9, 14, 5); // mask
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 2.6; // twin daggers
      ctx.beginPath(); ctx.moveTo(9, 4); ctx.lineTo(18, -4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-9, 6); ctx.lineTo(-17, 0); ctx.stroke();
      break;
    }
    case 'cavalry': {
      ctx.fillStyle = '#7a5230'; // horse body
      ctx.beginPath(); ctx.ellipse(0, 8, 19, 9, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(13, 4); ctx.lineTo(23, -8); ctx.lineTo(28, -4); ctx.lineTo(19, 8); ctx.closePath(); ctx.fill(); // neck+head
      ctx.fillStyle = '#5f3f24';
      for (const lx of [-13, -6, 8, 15]) ctx.fillRect(lx, 13, 4, 9); // legs
      ctx.strokeStyle = '#4a3018'; ctx.lineWidth = 3.4; // tail
      ctx.beginPath(); ctx.moveTo(-18, 4); ctx.quadraticCurveTo(-26, 10, -24, 18); ctx.stroke();
      robe(body); head(-16);
      ctx.fillStyle = '#c8ccd4'; ctx.fillRect(-7, -23, 14, 9);
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 3; // lance
      ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(30, -16); ctx.stroke();
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath(); ctx.moveTo(24, -15); ctx.lineTo(17, -9); ctx.lineTo(25, -9); ctx.closePath(); ctx.fill();
      break;
    }
    case 'brute': {
      ctx.fillStyle = '#6e4a35';
      ctx.beginPath(); ctx.ellipse(0, 4, 15, 17, 0, 0, 7); ctx.fill(); // bulk
      head(-14);
      ctx.fillStyle = '#e8e0cc'; // tusks
      ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-8, -2); ctx.lineTo(-3, -7); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(8, -2); ctx.lineTo(3, -7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 6; // club
      ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(22, -14); ctx.stroke();
      ctx.fillStyle = '#a06a38'; ctx.beginPath(); ctx.arc(23, -16, 6, 0, 7); ctx.fill();
      break;
    }
    default: robe(body); head();
  }
  ctx.restore();
}

function drawUnits(ctx, state, t) {
  const sorted = state.units.filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    const [cx, cy] = center(u.px, u.py);
    const lx = cx + (u.lungeX || 0), ly = cy + (u.lungeY || 0);
    // Team ring.
    ctx.strokeStyle = u.team === TEAM.PLAYER ? PALETTE.player : PALETTE.enemy;
    ctx.lineWidth = u === state.active ? 3.4 : 2.2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 21, 20, 7, 0, 0, 7); ctx.stroke();
    if (u === state.active) {
      ctx.fillStyle = PALETTE.cursor; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('▼', cx, cy - 40 + Math.sin(t / 200) * 3);
    }
    drawUnitFigure(ctx, u, lx, ly, u.cls === 'warlord' || u.cls === 'brute' ? 1.12 : 1, t);
    if (u.flash > 0) {
      ctx.fillStyle = `rgba(255,240,220,${u.flash * 0.55})`;
      ctx.beginPath(); ctx.arc(lx, ly, 24, 0, 7); ctx.fill();
    }
    // HP bar + name.
    const w = 46, frac = u.hp / u.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(cx - w / 2 - 1, cy + 25, w + 2, 8);
    ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#e8b64c' : '#ff5252';
    ctx.fillRect(cx - w / 2, cy + 26, w * frac, 6);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10.5px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(`${u.hp}`, cx, cy + 32.5);
    ctx.font = 'bold 11.5px Georgia, serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const label = `${u.icon} ${u.name}`;
    const tw = ctx.measureText(label).width;
    ctx.fillRect(cx - tw / 2 - 4, cy - 40, tw + 8, 15);
    ctx.fillStyle = u.team === TEAM.PLAYER ? '#cfe8ff' : '#ffd2c9';
    ctx.fillText(label, cx, cy - 28.5);
    if (u.burnTurns > 0) { ctx.font = '13px serif'; ctx.fillText('🔥', cx + 24, cy - 18); }
    if (u.shieldTurns > 0) { ctx.font = '13px serif'; ctx.fillText('🛡', cx - 24, cy - 18); }
    if (u.acted && u !== state.active) {
      ctx.fillStyle = 'rgba(10,8,6,0.34)';
      ctx.beginPath(); ctx.arc(cx, cy, 25, 0, 7); ctx.fill();
    }
  }
  ctx.textAlign = 'left';
}

function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.fillStyle = p.color; ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `bold ${f.size}px Georgia, serif`;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

function statLine(ctx, x, y, label, value) {
  ctx.fillStyle = PALETTE.inkDim; ctx.font = '13px Georgia, serif'; ctx.fillText(label, x, y);
  ctx.fillStyle = PALETTE.ink; ctx.font = 'bold 13.5px Georgia, serif';
  ctx.textAlign = 'right'; ctx.fillText(value, x + PANEL_W - 28, y); ctx.textAlign = 'left';
}

function drawPanel(ctx, state) {
  const x = PANEL_X, w = PANEL_W;
  panel(ctx, x, BOARD_Y, w, 300, '⚔ COMMAND');
  const u = state.inspect || state.active;
  if (u) {
    const [cx] = [x + w / 2];
    ctx.textAlign = 'center';
    ctx.fillStyle = u.team === TEAM.PLAYER ? '#cfe8ff' : '#ffd2c9';
    ctx.font = 'bold 21px Georgia, serif';
    ctx.fillText(`${u.icon} ${u.name}`, cx, BOARD_Y + 56);
    ctx.fillStyle = PALETTE.inkDim; ctx.font = '13.5px Georgia, serif';
    ctx.fillText(`${u.title} · ${u.team === TEAM.PLAYER ? 'Your company' : 'Enemy'}`, cx, BOARD_Y + 76);
    // HP bar
    const bw = w - 36, frac = u.hp / u.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 18, BOARD_Y + 86, bw, 14);
    ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#e8b64c' : '#ff5252';
    ctx.fillRect(x + 19, BOARD_Y + 87, (bw - 2) * frac, 12);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11.5px Georgia, serif';
    ctx.fillText(`HP ${u.hp} / ${u.maxHp}`, cx, BOARD_Y + 97);
    ctx.textAlign = 'left';
    let y = BOARD_Y + 124;
    statLine(ctx, x + 16, y, 'Attack', String(u.atk)); y += 20;
    statLine(ctx, x + 16, y, 'Defence', String(u.def)); y += 20;
    statLine(ctx, x + 16, y, 'Speed', String(u.spd)); y += 20;
    statLine(ctx, x + 16, y, 'Move', String(u.move)); y += 20;
    statLine(ctx, x + 16, y, 'Range', u.range[0] === u.range[1] ? String(u.range[0]) : `${u.range[0]}–${u.range[1]}`); y += 24;
    ctx.fillStyle = PALETTE.gold; ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`✦ ${u.abilityName}${u.cooldown ? ` (ready in ${u.cooldown})` : ' — READY'}`, x + 16, y); y += 19;
    ctx.fillStyle = PALETTE.inkDim; ctx.font = '12.5px Georgia, serif';
    wrapText(ctx, u.blurb, x + 16, y, w - 32, 16);
  }
  drawForecast(ctx, state, x, BOARD_Y + 312, w);
  drawLog(ctx, state, x, BOARD_Y + 452, w);
  drawButtons(ctx, state, x, VIEW_H - 92, w);
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += word + ' ';
  }
  ctx.fillText(line, x, yy);
  return yy;
}

function drawForecast(ctx, state, x, y, w) {
  panel(ctx, x, y, w, 128, '🎯 DAMAGE PREVIEW');
  const f = state.forecast;
  ctx.font = '14px Georgia, serif';
  if (!f) {
    ctx.fillStyle = PALETTE.inkDim;
    wrapText(ctx, state.phase === 'move'
      ? 'Blue tiles: where the active unit can move. Red tiles: who it can strike. Hover a foe to preview the exchange.'
      : 'Pick a glowing target, or Wait to end this unit\u2019s turn.', x + 16, y + 48, w - 32, 19);
    return;
  }
  const { attacker, defender, fc } = f;
  ctx.fillStyle = '#cfe8ff'; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`${attacker.icon} ${attacker.name}`, x + 16, y + 48);
  ctx.fillStyle = PALETTE.ink; ctx.font = '14px Georgia, serif';
  ctx.fillText(`${fc.dmg}${fc.hits > 1 ? ' ×' + fc.hits : ''} dmg · ${fc.hit}% hit · ${fc.crit}% crit`, x + 16, y + 70);
  if (fc.kills) { ctx.fillStyle = '#ff8a70'; ctx.font = 'bold 14px Georgia, serif'; ctx.fillText('☠ LETHAL — this kills!', x + 16, y + 90); }
  ctx.fillStyle = '#ffd2c9'; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`${defender.icon} ${defender.name}  (HP ${defender.hp})`, x + 16, y + 108);
  ctx.fillStyle = PALETTE.inkDim; ctx.font = '13.5px Georgia, serif';
  ctx.fillText(fc.counterDmg
    ? `Counters for ${fc.counterDmg}${fc.counterHits > 1 ? ' ×' + fc.counterHits : ''} · ${fc.counterHit}% hit`
    : 'Cannot counter from this range', x + 16, y + 126 - 4);
}

function drawLog(ctx, state, x, y, w) {
  panel(ctx, x, y, w, 128, '📜 BATTLE LOG');
  ctx.font = '12.5px Georgia, serif';
  const lines = state.log.slice(-6);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? PALETTE.ink : PALETTE.inkDim;
    ctx.fillText(line.slice(0, 44), x + 14, y + 44 + i * 16);
  });
}

export const BUTTONS = [
  { id: 'ability', label: '✦ Ability' },
  { id: 'wait', label: '⏳ Wait' },
  { id: 'threat', label: '👁 Danger' },
  { id: 'help', label: '? Help' },
];

function drawButtons(ctx, state, x, y, w) {
  const bw = (w - 18) / 2;
  BUTTONS.forEach((b, i) => {
    const bx = x + (i % 2) * (bw + 18), by = y + Math.floor(i / 2) * 44;
    b.rect = [bx, by, bw, 38];
    const activeBtn = (b.id === 'threat' && state.showThreat) || (b.id === 'ability' && state.phase === 'ability');
    ctx.fillStyle = activeBtn ? '#7a4a1e' : '#33241a';
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.6;
    roundRect(ctx, bx, by, bw, 38, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PALETTE.ink; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(b.label, bx + bw / 2, by + 24);
  });
  ctx.textAlign = 'left';
}

function drawBanner(ctx, state) {
  const a = Math.min(1, state.banner.life);
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(18,12,8,0.82)';
  ctx.fillRect(0, VIEW_H / 2 - 52, BOARD_X + COLS * TILE + 26, 104);
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, VIEW_H / 2 - 52); ctx.lineTo(BOARD_X + COLS * TILE + 26, VIEW_H / 2 - 52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, VIEW_H / 2 + 52); ctx.lineTo(BOARD_X + COLS * TILE + 26, VIEW_H / 2 + 52); ctx.stroke();
  ctx.fillStyle = PALETTE.gold; ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(state.banner.text, (BOARD_X + COLS * TILE) / 2, VIEW_H / 2 + 16);
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

function drawTitle(ctx, state, t) {
  ctx.fillStyle = 'rgba(10,7,5,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ember; ctx.font = '64px serif';
  ctx.fillText('🔥', VIEW_W / 2, 168 + Math.sin(t / 400) * 5);
  ctx.fillStyle = PALETTE.gold; ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText('EMBERFALL', VIEW_W / 2, 252);
  ctx.font = 'bold 40px Georgia, serif'; ctx.fillStyle = PALETTE.ink;
  ctx.fillText('T A C T I C S', VIEW_W / 2, 302);
  ctx.font = '19px Georgia, serif'; ctx.fillStyle = PALETTE.inkDim;
  ctx.fillText('Six heroes. Three burning maps. One Ember Tyrant.', VIEW_W / 2, 344);
  ctx.fillText('Grid tactics where terrain, positioning and timing decide every blow.', VIEW_W / 2, 372);
  const pulse = 0.75 + Math.sin(t / 300) * 0.25;
  ctx.fillStyle = `rgba(232,182,76,${pulse})`; ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('▶  CLICK OR PRESS ENTER TO BEGIN', VIEW_W / 2, 452);
  ctx.fillStyle = PALETTE.inkDim; ctx.font = '16px Georgia, serif';
  ctx.fillText('Mouse: select · move · strike    Keyboard: arrows/WASD, Enter, Tab, Esc, H help', VIEW_W / 2, 500);
  ctx.fillText('Knight ♞ · Archer ➶ · Pyromancer ✦ · Cleric ✚ · Rogue 🗡 · Cavalry 🐎', VIEW_W / 2, 532);
  ctx.textAlign = 'left';
}

function drawEndScreen(ctx, state) {
  ctx.fillStyle = 'rgba(10,7,5,0.74)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const win = state.screen === 'victory';
  ctx.font = '70px serif'; ctx.fillText(win ? '🏆' : '💀', VIEW_W / 2, 230);
  ctx.fillStyle = win ? PALETTE.gold : '#ff8a70'; ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText(win ? 'VICTORY!' : 'DEFEAT', VIEW_W / 2, 312);
  ctx.fillStyle = PALETTE.ink; ctx.font = '21px Georgia, serif';
  ctx.fillText(win
    ? (state.mapIndex >= 2 ? 'Karg falls. The embers cool. The realm is yours.' : `${state.map.name.split('—')[1].trim()} is yours!`)
    : 'Your company has fallen… the embers remember.', VIEW_W / 2, 356);
  const survivors = state.units.filter(u => u.alive && u.team === TEAM.PLAYER).length;
  ctx.fillStyle = PALETTE.inkDim; ctx.font = '18px Georgia, serif';
  ctx.fillText(`Rounds fought: ${state.round}   ·   Heroes standing: ${survivors}/6   ·   Foes slain: ${state.kills}`, VIEW_W / 2, 394);
  if (win) {
    ctx.fillStyle = PALETTE.gold; ctx.font = '34px serif';
    ctx.fillText('★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), VIEW_W / 2, 446);
  }
  ctx.fillStyle = PALETTE.ink; ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText(win && state.mapIndex < 2 ? '▶  CLICK FOR THE NEXT CHAPTER' : '▶  CLICK TO PLAY AGAIN', VIEW_W / 2, 510);
  ctx.textAlign = 'left';
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,7,5,0.88)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 90, 800, 620, '📖 HOW TO PLAY — EMBERFALL TACTICS');
  const lines = [
    'Units act one at a time in TURN ORDER (fastest first, shown up top).',
    'On your unit\u2019s turn: click a BLUE tile to move, then click a RED foe to strike,',
    'or use ✦ Ability, or ⏳ Wait. The DAMAGE PREVIEW never lies — only dice do.',
    '',
    'TERRAIN MATTERS:  🌲 Ashwood +2 DEF, +20 avoid · ⛰ Hill +1 range for bows/magic',
    '🏰 Fort +3 DEF and heals 6/round · 🌊 River blocks · 🔥 Lava burns for 4.',
    '',
    'COMBOS: Rogue backstabs from behind (+8) · Cavalry charges (+1 per tile ridden)',
    'Pyromancer fireballs splash · Archer volleys rain · Cleric mends · Knight taunts.',
    'Outspeed a foe by 5+ and you strike TWICE. Foes counter if you are in their range.',
    '',
    '👁 Danger paints every tile the enemy can reach. Plan around it.',
    'Win by routing the enemy (Chapter 3: slay KARG). Lose if your company falls.',
    '',
    'Keys: arrows/WASD cursor · Enter confirm · Tab next unit · Esc cancel · H help · M mute',
  ];
  ctx.font = '17.5px Georgia, serif'; ctx.fillStyle = PALETTE.ink;
  lines.forEach((line, i) => ctx.fillText(line, 286, 156 + i * 30));
  ctx.fillStyle = PALETTE.gold; ctx.font = 'bold 19px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('Click or press H to return to battle', VIEW_W / 2, 676);
  ctx.textAlign = 'left';
}
