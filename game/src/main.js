// Emberfall Tactics — game state, turn flow and input.
// A complete turn-based tactics game: initiative turn order, grid movement
// with terrain costs, attack ranges, damage previews, abilities with
// cooldowns, an enemy AI, three campaign chapters and win/lose endings.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, TEAM } from './config.js';
import { MAPS, terrainGrid } from './maps.js';
import { makeUnit, unitAt, livingUnits, terrainAt } from './units.js';
import { moveRange, pathTo, attackTiles, threatTiles, targetsFrom, manhattan } from './pathfinding.js';
import { forecast, exchange, abilityTargets, useAbility, describeEvent } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { drawScene, BUTTONS } from './render.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed') || 7);
const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const state = {
  screen: 'title', mapIndex: 0, map: MAPS[0], terrain: terrainGrid(MAPS[0]),
  units: [], turnOrder: [], active: null, round: 1, phase: 'move',
  cursor: { x: 1, y: 4 }, inspect: null, forecast: null,
  moveTiles: null, atkTiles: null, healTiles: null, pathPreview: null,
  threat: new Set(), showThreat: false, showHelp: false,
  log: [], floaters: [], particles: [], banner: null,
  kills: 0, stars: 0, busy: false, movedTiles: 0, rangeCache: null,
};

function log(line) { state.log.push(line); if (state.log.length > 40) state.log.shift(); }

function startMap(index) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.terrain = terrainGrid(state.map);
  state.units = [
    ...state.map.player.map(([cls, x, y]) => makeUnit(cls, TEAM.PLAYER, x, y)),
    ...state.map.enemy.map(([cls, x, y]) => makeUnit(cls, TEAM.ENEMY, x, y)),
  ];
  state.round = 1; state.kills = 0; state.log = [];
  state.screen = 'battle'; state.showHelp = false;
  log(state.map.name);
  log(state.map.objective);
  beginRound();
  showBanner(state.map.name.split('—')[1].trim().toUpperCase());
}

function beginRound() {
  for (const u of state.units) {
    u.acted = false;
    if (u.cooldown > 0) u.cooldown--;
    if (u.shieldTurns > 0) u.shieldTurns--;
    if (u.alive && u.burnTurns > 0) {
      u.burnTurns--; u.hp = Math.max(0, u.hp - 3); u.flash = 1;
      if (u.hp === 0) { u.alive = false; log(`🔥 ${u.name} burns away!`); }
      else log(`🔥 ${u.name} burns for 3`);
    }
    if (u.alive && terrainAt(state, u.x, u.y).heal && u.hp < u.maxHp) {
      const healed = Math.min(terrainAt(state, u.x, u.y).heal, u.maxHp - u.hp);
      u.hp += healed; log(`🏰 ${u.name} rests at the fort (+${healed})`);
    }
    if (u.alive && terrainAt(state, u.x, u.y).hurt) {
      u.hp = Math.max(0, u.hp - terrainAt(state, u.x, u.y).hurt);
      if (u.hp === 0) { u.alive = false; log(`🔥 ${u.name} is claimed by lava!`); }
    }
  }
  state.turnOrder = livingUnits(state).sort((a, b) => b.spd - a.spd || a.id - b.id);
  refreshThreat();
  nextTurn();
}

function refreshThreat() {
  state.threat = new Set();
  for (const foe of livingUnits(state, TEAM.ENEMY)) {
    for (const t of threatTiles(state, foe)) state.threat.add(t);
  }
}

function showBanner(text) { state.banner = { text, life: 1.6 }; }

function checkEnd() {
  const players = livingUnits(state, TEAM.PLAYER).length;
  const enemies = livingUnits(state, TEAM.ENEMY).length;
  if (enemies === 0) {
    state.screen = 'victory';
    state.stars = players >= 6 ? 3 : players >= 4 ? 2 : 1;
    sfx.victory(); return true;
  }
  if (players === 0) { state.screen = 'defeat'; sfx.defeat(); return true; }
  return false;
}

function nextTurn() {
  if (checkEnd()) return;
  const next = state.turnOrder.find(u => u.alive && !u.acted);
  if (!next) {
    state.round++;
    log(`— Round ${state.round} —`);
    beginRound();
    return;
  }
  state.active = next;
  state.inspect = next;
  state.cursor = { x: next.x, y: next.y };
  state.movedTiles = 0;
  state.forecast = null; state.pathPreview = null;
  refreshThreat();
  if (next.team === TEAM.PLAYER) {
    state.phase = 'move';
    state.rangeCache = moveRange(state, next);
    state.moveTiles = [...state.rangeCache.stops.keys()].map(k => k.split(',').map(Number));
    state.atkTiles = attackTiles(state, next).filter(([x, y]) => {
      const u = unitAt(state, x, y); return u && u.team === TEAM.ENEMY;
    });
    state.healTiles = null;
    sfx.turn();
  } else {
    state.phase = 'enemy';
    state.moveTiles = state.atkTiles = state.healTiles = null;
    setTimeout(() => runEnemy(next), 650);
  }
}

function endUnitTurn(unit) {
  unit.acted = true;
  state.moveTiles = state.atkTiles = state.healTiles = null;
  state.forecast = null; state.pathPreview = null;
  setTimeout(nextTurn, 420);
}

// ---- animation helpers ------------------------------------------------------
function floater(unit, text, color, size = 21) {
  state.floaters.push({
    x: BOARD_X + unit.px * TILE + TILE / 2, y: BOARD_Y + unit.py * TILE - 6,
    text, color, size, life: 1.25,
  });
}

function burst(unit, color, n = 16) {
  const cx = BOARD_X + unit.px * TILE + TILE / 2, cy = BOARD_Y + unit.py * TILE + TILE / 2;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, sp = 0.6 + rng() * 2.4;
    state.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
                           r: 2 + rng() * 3, color, life: 0.7 + rng() * 0.5 });
  }
}

function animatePath(unit, path, done) {
  if (!path.length) { done(); return; }
  state.busy = true;
  sfx.move();
  let step = 0;
  const tick = () => {
    if (step >= path.length) { state.busy = false; done(); return; }
    const [tx, ty] = path[step++];
    unit.facing = tx >= unit.x ? 1 : -1;
    const sx = unit.px, sy = unit.py, t0 = performance.now();
    const glide = (now) => {
      const k = Math.min(1, (now - t0) / 130);
      unit.px = sx + (tx - sx) * k; unit.py = sy + (ty - sy) * k;
      if (k < 1) requestAnimationFrame(glide);
      else { unit.x = tx; unit.y = ty; unit.px = tx; unit.py = ty; tick(); }
    };
    requestAnimationFrame(glide);
  };
  tick();
}

function playEvents(events, done) {
  if (!events.length) { done(); return; }
  state.busy = true;
  let i = 0;
  const step = () => {
    if (i >= events.length) { state.busy = false; done(); return; }
    const e = events[i++];
    log(describeEvent(e));
    const a = e.attacker, d = e.defender;
    a.facing = d.x >= a.x ? 1 : -1;
    a.lungeX = Math.sign(d.x - a.x) * 13; a.lungeY = Math.sign(d.y - a.y) * 9;
    setTimeout(() => { a.lungeX = 0; a.lungeY = 0; }, 190);
    if (e.type === 'miss') { floater(d, 'MISS', '#cfd8e3', 19); sfx.miss(); }
    if (e.type === 'hit') { floater(d, `-${e.dmg}`, '#ffd166'); burst(d, '#ffb35c'); sfx.hit(); }
    if (e.type === 'crit') { floater(d, `CRIT -${e.dmg}!`, '#ff6b4a', 27); burst(d, '#ff7a3c', 26); sfx.crit(); }
    if (e.type === 'heal') { floater(d, `+${e.dmg}`, '#7dffb0'); burst(d, '#7dffb0', 12); sfx.heal(); }
    if (e.type === 'buff') { floater(d, '🛡 +6 DEF', '#bfe0ff', 18); sfx.select(); }
    if (e.killed) {
      burst(d, d.team === TEAM.ENEMY ? '#ff5252' : '#3fa7ff', 30);
      floater(d, '☠ SLAIN', '#ffffff', 24); sfx.death();
      if (d.team === TEAM.ENEMY) state.kills++;
    }
    setTimeout(step, 520);
  };
  step();
}

// ---- player actions ---------------------------------------------------------
function playerMoveTo(x, y) {
  const unit = state.active;
  const path = pathTo(state.rangeCache, unit, x, y);
  state.movedTiles = path.length;
  state.moveTiles = null; state.pathPreview = null;
  animatePath(unit, path, () => {
    state.phase = 'act';
    const targets = targetsFrom(state, unit, unit.x, unit.y, TEAM.ENEMY);
    state.atkTiles = targets.map(u => [u.x, u.y]);
    const mendTargets = unit.ability === 'mend' && unit.cooldown === 0 ? abilityTargets(state, unit) : [];
    state.healTiles = mendTargets.map(u => [u.x, u.y]);
    if (!targets.length && !mendTargets.length && unit.cooldown > 0) {
      log(`${unit.name} waits.`);
      endUnitTurn(unit);
    }
  });
}

function playerAttack(target) {
  const unit = state.active;
  state.atkTiles = state.healTiles = null; state.forecast = null;
  playEvents(exchange(state, unit, target, rng), () => endUnitTurn(unit));
}

function playerAbility(target) {
  const unit = state.active;
  unit.cooldown = 3;
  state.atkTiles = state.healTiles = null; state.forecast = null;
  const { events, note } = useAbility(state, unit, target, rng, state.movedTiles);
  log(note);
  if (unit.ability === 'fireball' || unit.ability === 'volley') sfx.fire();
  playEvents(events, () => endUnitTurn(unit));
}

function runEnemy(unit) {
  if (state.screen !== 'battle' || !unit.alive) return;
  const plan = planEnemyTurn(state, unit);
  const path = plan.path || [];
  state.movedTiles = path.length;
  animatePath(unit, path, () => {
    if (plan.type === 'attack' && plan.target?.alive) {
      playEvents(exchange(state, unit, plan.target, rng), () => endUnitTurn(unit));
    } else if (plan.type === 'ability' && plan.target?.alive && unit.cooldown === 0) {
      unit.cooldown = 3;
      const { events, note } = useAbility(state, unit, plan.target, rng, state.movedTiles);
      log(note); sfx.fire();
      playEvents(events, () => endUnitTurn(unit));
    } else {
      log(`${unit.name} advances.`);
      endUnitTurn(unit);
    }
  });
}

// ---- input ------------------------------------------------------------------
function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
  const my = (ev.clientY - rect.top) * (canvas.height / rect.height);
  const x = Math.floor((mx - BOARD_X) / TILE), y = Math.floor((my - BOARD_Y) / TILE);
  return { mx, my, x, y, onBoard: x >= 0 && y >= 0 && x < COLS && y < ROWS };
}

function updateHover(x, y) {
  state.cursor = { x, y };
  const hovered = unitAt(state, x, y);
  if (hovered) state.inspect = hovered;
  state.pathPreview = null; state.forecast = null;
  const unit = state.active;
  if (!unit || unit.team !== TEAM.PLAYER || state.busy) return;
  if (state.phase === 'move' && state.rangeCache?.stops.has(x + ',' + y)) {
    state.pathPreview = pathTo(state.rangeCache, unit, x, y);
  }
  if ((state.phase === 'move' || state.phase === 'act' || state.phase === 'ability') &&
      hovered && hovered.team === TEAM.ENEMY) {
    const from = state.phase === 'move' && state.rangeCache?.stops.has(x + ',' + y)
      ? null : null;
    state.forecast = { attacker: unit, defender: hovered, fc: forecast(state, unit, hovered) };
    void from;
  }
}

function confirmTile(x, y) {
  const unit = state.active;
  if (!unit || unit.team !== TEAM.PLAYER || state.busy || state.screen !== 'battle') return;
  const clicked = unitAt(state, x, y);
  if (state.phase === 'move') {
    if (clicked && clicked.team === TEAM.ENEMY &&
        targetsFrom(state, unit, unit.x, unit.y, TEAM.ENEMY).includes(clicked)) {
      playerAttack(clicked); return;
    }
    if (state.rangeCache?.stops.has(x + ',' + y)) { playerMoveTo(x, y); return; }
  }
  if (state.phase === 'act' || state.phase === 'ability') {
    if (clicked && clicked.team === TEAM.ENEMY) {
      if (state.phase === 'ability' && abilityTargets(state, unit).includes(clicked)) playerAbility(clicked);
      else if (targetsFrom(state, unit, unit.x, unit.y, TEAM.ENEMY).includes(clicked)) playerAttack(clicked);
      return;
    }
    if (clicked && clicked.team === TEAM.PLAYER && unit.ability === 'mend' &&
        unit.cooldown === 0 && abilityTargets(state, unit).includes(clicked)) {
      playerAbility(clicked); return;
    }
    if (clicked === unit) { log(`${unit.name} waits.`); endUnitTurn(unit); }
  }
}

function pressButton(id) {
  const unit = state.active;
  if (id === 'help') { state.showHelp = !state.showHelp; return; }
  if (id === 'threat') { state.showThreat = !state.showThreat; sfx.select(); return; }
  if (!unit || unit.team !== TEAM.PLAYER || state.busy || state.screen !== 'battle') return;
  if (id === 'wait') { log(`${unit.name} waits.`); endUnitTurn(unit); }
  if (id === 'ability') {
    if (unit.cooldown > 0) { log(`${unit.abilityName} ready in ${unit.cooldown} rounds.`); return; }
    if (unit.ability === 'shieldwall') { playerAbility(unit); return; }
    const targets = abilityTargets(state, unit);
    if (!targets.length) { log(`No ${unit.abilityName} target in reach.`); return; }
    state.phase = 'ability';
    state.moveTiles = null;
    state.atkTiles = targets.filter(u => u.team === TEAM.ENEMY).map(u => [u.x, u.y]);
    state.healTiles = targets.filter(u => u.team === TEAM.PLAYER).map(u => [u.x, u.y]);
    log(`Choose a ${unit.abilityName} target.`);
    sfx.select();
  }
}

canvas.addEventListener('mousemove', (ev) => {
  const { x, y, onBoard } = tileFromEvent(ev);
  if (onBoard && state.screen === 'battle') updateHover(x, y);
});

canvas.addEventListener('click', (ev) => {
  if (state.screen === 'title') { startMap(0); return; }
  if (state.screen === 'victory') { startMap(state.mapIndex < 2 ? state.mapIndex + 1 : 0); return; }
  if (state.screen === 'defeat') { startMap(state.mapIndex); return; }
  if (state.showHelp) { state.showHelp = false; return; }
  const { mx, my, x, y, onBoard } = tileFromEvent(ev);
  for (const b of BUTTONS) {
    if (b.rect && mx >= b.rect[0] && mx <= b.rect[0] + b.rect[2] && my >= b.rect[1] && my <= b.rect[1] + b.rect[3]) {
      pressButton(b.id); return;
    }
  }
  if (onBoard) { updateHover(x, y); confirmTile(x, y); }
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (state.screen === 'title' && (k === 'enter' || k === ' ')) { startMap(0); return; }
  if ((state.screen === 'victory' || state.screen === 'defeat') && k === 'enter') {
    startMap(state.screen === 'victory' && state.mapIndex < 2 ? state.mapIndex + 1 : state.mapIndex);
    return;
  }
  if (k === 'h') { state.showHelp = !state.showHelp; return; }
  if (k === 'm') { log(sfx.toggleMute() ? 'Sound off' : 'Sound on'); return; }
  if (state.screen !== 'battle') return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ev.preventDefault();
    const [dx, dy] = moves[k];
    updateHover(Math.max(0, Math.min(COLS - 1, state.cursor.x + dx)),
                Math.max(0, Math.min(ROWS - 1, state.cursor.y + dy)));
  }
  if (k === 'enter' || k === ' ') { ev.preventDefault(); confirmTile(state.cursor.x, state.cursor.y); }
  if (k === 'tab') {
    ev.preventDefault();
    const mine = livingUnits(state, TEAM.PLAYER);
    const i = mine.indexOf(state.inspect);
    const next = mine[(i + 1) % mine.length];
    if (next) updateHover(next.x, next.y);
  }
  if (k === 'escape' && state.phase === 'ability') { state.phase = 'act'; nextTurnRefresh(); }
  if (k === 'e') pressButton('ability');
  if (k === 'q') pressButton('wait');
});

function nextTurnRefresh() {
  const unit = state.active;
  if (!unit) return;
  state.atkTiles = targetsFrom(state, unit, unit.x, unit.y, TEAM.ENEMY).map(u => [u.x, u.y]);
  state.healTiles = null;
}

// ---- screenshot staging -----------------------------------------------------
// ?shot=cover|battle|ability|victory stages a deterministic scene so the
// screenshots are real renders of this code at its most complete.
function stageShot(name) {
  if (name === 'cover') {
    startMap(0);
    // Mid-battle tableau: company advanced, archer active, ranges showing.
    const place = (cls, team, x, y, hp) => {
      const u = state.units.find(v => v.cls === cls && v.team === team);
      u.x = u.px = x; u.y = u.py = y; if (hp) u.hp = hp; return u;
    };
    place('knight', TEAM.PLAYER, 5, 4); place('archer', TEAM.PLAYER, 4, 3);
    place('mage', TEAM.PLAYER, 4, 6); place('cleric', TEAM.PLAYER, 3, 5);
    place('rogue', TEAM.PLAYER, 6, 7); place('cavalry', TEAM.PLAYER, 5, 2);
    place('brute', TEAM.ENEMY, 9, 4, 26); place('archer', TEAM.ENEMY, 10, 3);
    place('cultist', TEAM.ENEMY, 10, 6); place('rogue', TEAM.ENEMY, 9, 7, 15);
    place('knight', TEAM.ENEMY, 10, 5); place('archer', TEAM.ENEMY, 12, 4);
    state.round = 3; state.banner = null;
    state.turnOrder = livingUnits(state).sort((a, b) => b.spd - a.spd);
    const archer = state.units.find(u => u.cls === 'archer' && u.team === TEAM.PLAYER);
    state.active = archer; state.inspect = archer; state.phase = 'move';
    state.rangeCache = moveRange(state, archer);
    state.moveTiles = [...state.rangeCache.stops.keys()].map(k => k.split(',').map(Number));
    state.atkTiles = [[9, 4], [10, 3]];
    const brute = state.units.find(u => u.cls === 'brute');
    state.forecast = { attacker: archer, defender: brute, fc: forecast(state, archer, brute) };
    state.cursor = { x: 9, y: 4 };
    state.log = ['— Round 3 —', 'Bram raises Shieldwall (+6 DEF, taunts)', 'Pyra hurls a Fireball at Mawg!',
                 'Mawg hits Bram for 3', 'Sylvi to act — volley ready'];
    refreshThreat();
  }
  if (name === 'battle') {
    startMap(1);
    const place = (cls, team, x, y, hp) => {
      const u = state.units.find(v => v.cls === cls && v.team === team);
      u.x = u.px = x; u.y = u.py = y; if (hp) u.hp = hp; return u;
    };
    place('knight', TEAM.PLAYER, 6, 5); place('mage', TEAM.PLAYER, 5, 4);
    place('archer', TEAM.PLAYER, 4, 3); place('cleric', TEAM.PLAYER, 5, 7);
    place('rogue', TEAM.PLAYER, 7, 3); place('cavalry', TEAM.PLAYER, 6, 2);
    place('brute', TEAM.ENEMY, 8, 5, 21); place('cultist', TEAM.ENEMY, 9, 4);
    place('cultist', TEAM.ENEMY, 9, 6); place('archer', TEAM.ENEMY, 11, 3);
    place('rogue', TEAM.ENEMY, 8, 7); place('knight', TEAM.ENEMY, 9, 5);
    state.round = 4; state.banner = null; state.showThreat = true;
    state.turnOrder = livingUnits(state).sort((a, b) => b.spd - a.spd);
    const mage = state.units.find(u => u.cls === 'mage');
    state.active = mage; state.inspect = mage; state.phase = 'ability'; state.moveTiles = null;
    state.atkTiles = [[8, 5], [9, 4], [9, 6], [9, 5]];
    const brute = state.units.find(u => u.cls === 'brute');
    state.forecast = { attacker: mage, defender: brute, fc: forecast(state, mage, brute) };
    state.cursor = { x: 8, y: 5 };
    state.log = ['— Round 4 —', 'Rowan charges Mawg (+5)!', 'Mawg counters Rowan for 6',
                 'Miren mends Rowan for 14', 'Pyra to act — Fireball ready'];
    refreshThreat();
    floater(brute, 'CRIT -14!', '#ff6b4a', 27);
    burst(brute, '#ff7a3c', 22);
  }
  if (name === 'finale') {
    startMap(2);
    const place = (cls, team, x, y, hp) => {
      const u = state.units.find(v => v.cls === cls && v.team === team);
      u.x = u.px = x; u.y = u.py = y; if (hp) u.hp = hp; return u;
    };
    place('knight', TEAM.PLAYER, 8, 5, 19); place('rogue', TEAM.PLAYER, 10, 6);
    place('archer', TEAM.PLAYER, 7, 3); place('mage', TEAM.PLAYER, 7, 7);
    place('cleric', TEAM.PLAYER, 6, 5); place('cavalry', TEAM.PLAYER, 9, 3, 12);
    place('warlord', TEAM.ENEMY, 11, 5, 23); place('brute', TEAM.ENEMY, 10, 4, 9);
    place('cultist', TEAM.ENEMY, 12, 3); place('archer', TEAM.ENEMY, 13, 5);
    state.units.filter(u => u.team === TEAM.ENEMY && ['rogue', 'knight'].includes(u.cls))
      .forEach(u => { u.alive = false; u.hp = 0; });
    const cultist2 = state.units.filter(u => u.cls === 'cultist')[1];
    if (cultist2) { cultist2.alive = false; cultist2.hp = 0; }
    state.round = 7; state.kills = 3; state.banner = null;
    state.turnOrder = livingUnits(state).sort((a, b) => b.spd - a.spd);
    const rogue = state.units.find(u => u.cls === 'rogue' && u.team === TEAM.PLAYER);
    state.active = rogue; state.inspect = rogue; state.phase = 'act'; state.moveTiles = null;
    state.atkTiles = [[11, 5]];
    const karg = state.units.find(u => u.cls === 'warlord');
    state.forecast = { attacker: rogue, defender: karg, fc: forecast(state, rogue, karg, 8) };
    state.cursor = { x: 11, y: 5 };
    state.log = ['— Round 7 —', 'KARG slams the ground by Bram!', 'Bram hits KARG for 4',
                 'Sylvi hits KARG for 6', 'Vex slips behind the Tyrant…'];
    refreshThreat();
  }
  if (name === 'victory') {
    startMap(2);
    state.units.filter(u => u.team === TEAM.ENEMY).forEach(u => { u.alive = false; u.hp = 0; });
    state.round = 8; state.kills = 7; state.stars = 3; state.banner = null;
    state.screen = 'victory';
  }
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else { startMap(0); state.screen = 'title'; }

// ---- main loop ---------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  for (const u of state.units) u.flash = Math.max(0, u.flash - dt * 2.4);
  state.floaters = state.floaters.filter(f => (f.life -= dt) > 0);
  for (const f of state.floaters) f.y -= dt * 34;
  state.particles = state.particles.filter(p => (p.life -= dt) > 0);
  for (const p of state.particles) { p.x += p.vx; p.y += p.vy; p.vy += dt * 2.2; }
  if (state.banner) { state.banner.life -= dt; if (state.banner.life <= 0) state.banner = null; }
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
