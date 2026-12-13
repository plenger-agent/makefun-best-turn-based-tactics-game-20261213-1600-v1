// Emberfall Tactics — enemy decision making.
// Scores every reachable tile by what the unit can do from it: damage it can
// deal, kills it can finish, terrain it can hold, and danger it would eat.

import { TEAM } from './config.js';
import { moveRange, targetsFrom, manhattan, threatTiles } from './pathfinding.js';
import { forecast, abilityTargets } from './combat.js';
import { terrainAt, livingUnits } from './units.js';

export function planEnemyTurn(state, unit) {
  const foes = livingUnits(state, TEAM.PLAYER);
  if (!foes.length) return { type: 'wait' };
  const { stops, prev } = moveRange(state, unit);
  const danger = new Set();
  for (const foe of foes) for (const t of threatTiles(state, foe)) danger.add(t);

  // Taunt: a shieldwalling knight draws attacks when reachable.
  const taunter = foes.find(f => f.shieldTurns > 0);

  let best = null;
  for (const [k, cost] of stops) {
    const [x, y] = k.split(',').map(Number);
    const terr = terrainAt(state, x, y);
    let score = terr.def * 2 + terr.avo * 0.05 - cost * 0.1;
    if (danger.has(k)) score -= 3;
    if (terr.hurt) score -= 6;

    const targets = targetsFrom(state, unit, x, y, TEAM.PLAYER);
    for (const target of targets) {
      const f = forecast(state, { ...unit, x, y }, target);
      let value = f.dmg * f.hits * (f.hit / 100) * 2;
      if (f.kills) value += 40;
      if (target === taunter) value += 25;
      if (target.cls === 'cleric' || target.cls === 'mage') value += 6;
      value -= f.counterDmg * f.counterHits * 0.7;
      if (score + value > (best?.score ?? -Infinity)) {
        best = { score: score + value, x, y, target, kind: 'attack' };
      }
    }
    // Ability value from this tile (fireball/volley/slam love clusters).
    if (unit.cooldown === 0 && ['fireball', 'volley', 'slam'].includes(unit.ability)) {
      for (const target of foes) {
        const reach = unit.ability === 'slam' ? 1 : unit.ability === 'fireball' ? 3 : 4;
        if (Math.abs(target.x - x) + Math.abs(target.y - y) > reach) continue;
        const clustered = foes.filter(f => Math.abs(f.x - target.x) + Math.abs(f.y - target.y) <= 1).length;
        const value = clustered * 9 + (target.hp <= unit.atk ? 20 : 0);
        if (score + value > (best?.score ?? -Infinity)) {
          best = { score: score + value, x, y, target, kind: 'ability' };
        }
      }
    }
    // No attack from here: value closing distance on the nearest foe.
    if (!targets.length) {
      const nearest = Math.min(...foes.map(f => Math.abs(f.x - x) + Math.abs(f.y - y)));
      const value = score - nearest * 1.6;
      if (value > (best?.score ?? -Infinity)) best = { score: value, x, y, target: null, kind: 'move' };
    }
  }

  if (!best) return { type: 'wait' };
  const path = [];
  let cur = [best.x, best.y];
  while (cur && !(cur[0] === unit.x && cur[1] === unit.y)) {
    path.unshift(cur);
    cur = prev.get(cur[0] + ',' + cur[1]);
  }
  return { type: best.kind, path, dest: [best.x, best.y], target: best.target };
}
