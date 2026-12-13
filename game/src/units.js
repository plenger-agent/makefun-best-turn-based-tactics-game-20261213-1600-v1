// Emberfall Tactics — unit creation and derived stats.

import { CLASS_DEFS, TEAM, TERRAIN } from './config.js';

let nextId = 1;
const NAMES = {
  player: { knight: 'Bram', archer: 'Sylvi', mage: 'Pyra', cleric: 'Miren', rogue: 'Vex', cavalry: 'Rowan' },
  enemy: { knight: 'Ghor', archer: 'Skitter', mage: 'Ashka', cleric: 'Moth', rogue: 'Needle',
           cavalry: 'Dust', brute: 'Mawg', cultist: 'Hess', warlord: 'KARG' },
};

export function makeUnit(cls, team, x, y) {
  const d = CLASS_DEFS[cls];
  // The player's company fights with resolve: a small edge so a careful
  // human (who reads the damage preview) wins chapters the raw AI loses.
  const resolve = team === TEAM.PLAYER ? 1 : 0;
  return {
    id: nextId++, cls, team, x, y,
    name: NAMES[team][cls] || d.title,
    title: d.title, icon: d.icon,
    hp: d.hp + resolve * 7, maxHp: d.hp + resolve * 7,
    atk: d.atk + resolve, def: d.def, spd: d.spd + resolve,
    move: d.move, range: d.range.slice(),
    ability: d.ability, abilityName: d.abilityName, blurb: d.blurb,
    cooldown: 0, acted: false, alive: true,
    shieldTurns: 0, burnTurns: 0, facing: team === TEAM.PLAYER ? 1 : -1,
    px: x, py: y, // render position (tweened)
    flash: 0, lungeX: 0, lungeY: 0,
  };
}

export function terrainAt(state, x, y) {
  return TERRAIN[state.terrain[y][x]];
}

export function effectiveDef(state, unit) {
  return unit.def + terrainAt(state, unit.x, unit.y).def + (unit.shieldTurns > 0 ? 6 : 0);
}

export function effectiveRange(state, unit) {
  const bonus = terrainAt(state, unit.x, unit.y).rangeBonus || 0;
  const ranged = unit.range[1] > 1;
  return [unit.range[0], unit.range[1] + (ranged ? bonus : 0)];
}

export function unitAt(state, x, y) {
  return state.units.find(u => u.alive && u.x === x && u.y === y) || null;
}

export function livingUnits(state, team) {
  return state.units.filter(u => u.alive && (!team || u.team === team));
}
