// Emberfall Tactics — damage maths, forecasts and ability resolution.
// The forecast the player reads is computed by the same code that resolves
// the blow, so the preview never lies about the numbers (only the dice do).

import { CRIT_CHANCE, CRIT_MULT, DOUBLE_SPD_GAP, TEAM } from './config.js';
import { effectiveDef, effectiveRange, terrainAt, unitAt, livingUnits } from './units.js';
import { manhattan } from './pathfinding.js';

export function hitChance(state, attacker, defender) {
  const avo = terrainAt(state, defender.x, defender.y).avo;
  return Math.max(35, Math.min(100, 92 + (attacker.spd - defender.spd) * 2 - avo));
}

export function baseDamage(state, attacker, defender, bonus = 0) {
  return Math.max(1, attacker.atk + bonus - effectiveDef(state, defender));
}

export function canCounter(state, attacker, defender) {
  if (!defender.alive) return false;
  const [lo, hi] = effectiveRange(state, defender);
  const d = manhattan(attacker, defender);
  return d >= lo && d <= hi;
}

export function strikesTwice(attacker, defender) {
  return attacker.spd - defender.spd >= DOUBLE_SPD_GAP;
}

// What the command panel shows before the player commits.
export function forecast(state, attacker, defender, bonus = 0) {
  const dmg = baseDamage(state, attacker, defender, bonus);
  const hits = strikesTwice(attacker, defender) ? 2 : 1;
  const counter = canCounter(state, attacker, defender);
  return {
    dmg, hits, hit: hitChance(state, attacker, defender),
    crit: attacker.cls === 'rogue' && bonus >= 8 ? CRIT_CHANCE * 2 : CRIT_CHANCE,
    kills: dmg * hits >= defender.hp,
    counterDmg: counter ? baseDamage(state, defender, attacker) : 0,
    counterHit: counter ? hitChance(state, defender, attacker) : 0,
    counterHits: counter && strikesTwice(defender, attacker) ? 2 : (counter ? 1 : 0),
  };
}

// Resolve one strike. Returns an event the renderer animates and the log reads.
export function strike(state, attacker, defender, rng, bonus = 0) {
  const roll = rng() * 100;
  const hit = hitChance(state, attacker, defender);
  if (roll > hit) return { type: 'miss', attacker, defender, why: `rolled ${Math.round(roll)} vs ${hit}%` };
  const critRoll = rng() * 100;
  const crit = critRoll < (attacker.cls === 'rogue' && bonus >= 8 ? CRIT_CHANCE * 2 : CRIT_CHANCE);
  let dmg = baseDamage(state, attacker, defender, bonus);
  if (crit) dmg = Math.round(dmg * CRIT_MULT);
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.flash = 1;
  if (defender.hp === 0) defender.alive = false;
  return { type: crit ? 'crit' : 'hit', attacker, defender, dmg, killed: !defender.alive };
}

// A full exchange: attacker strikes (twice if much faster), defender answers.
export function exchange(state, attacker, defender, rng, bonus = 0) {
  const events = [];
  const first = strike(state, attacker, defender, rng, bonus);
  events.push(first);
  if (defender.alive && strikesTwice(attacker, defender)) events.push(strike(state, attacker, defender, rng, bonus));
  if (defender.alive && canCounter(state, attacker, defender)) {
    events.push(strike(state, defender, attacker, rng));
    if (attacker.alive && defender.alive && strikesTwice(defender, attacker)) {
      events.push(strike(state, defender, attacker, rng));
    }
  }
  return events;
}

// ---- Abilities -------------------------------------------------------------
// Each returns { events, note } and is only offered when cooldown is ready.

export function abilityTargets(state, unit) {
  const foes = livingUnits(state, unit.team === TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER);
  const allies = livingUnits(state, unit.team);
  switch (unit.ability) {
    case 'shieldwall': return [unit];
    case 'mend': return allies.filter(u => manhattan(u, unit) <= 2 && u.hp < u.maxHp);
    case 'fireball': return foes.filter(u => manhattan(u, unit) <= 3);
    case 'volley': return foes.filter(u => manhattan(u, unit) <= 4);
    case 'backstab': return foes.filter(u => manhattan(u, unit) === 1);
    case 'charge': return foes.filter(u => manhattan(u, unit) === 1);
    case 'slam': return foes.filter(u => manhattan(u, unit) === 1);
    default: return [];
  }
}

export function useAbility(state, unit, target, rng, movedTiles = 0) {
  const events = [];
  let note = '';
  const splash = (cx, cy, dmg, team) => {
    for (const u of livingUnits(state, team)) {
      if (Math.abs(u.x - cx) + Math.abs(u.y - cy) <= 1) {
        const dealt = Math.max(1, dmg - effectiveDef(state, u));
        u.hp = Math.max(0, u.hp - dealt); u.flash = 1;
        if (u.hp === 0) u.alive = false;
        events.push({ type: 'hit', attacker: unit, defender: u, dmg: dealt, killed: !u.alive });
      }
    }
  };
  switch (unit.ability) {
    case 'shieldwall':
      unit.shieldTurns = 2; note = `${unit.name} raises Shieldwall (+6 DEF, taunts)`;
      events.push({ type: 'buff', attacker: unit, defender: unit });
      break;
    case 'mend': {
      const healed = Math.min(14, target.maxHp - target.hp);
      target.hp += healed; target.burnTurns = 0;
      note = `${unit.name} mends ${target.name} for ${healed}`;
      events.push({ type: 'heal', attacker: unit, defender: target, dmg: healed });
      break;
    }
    case 'fireball':
      note = `${unit.name} hurls a Fireball at ${target.name}!`;
      splash(target.x, target.y, unit.atk + 2, target.team);
      target.burnTurns = 2;
      break;
    case 'volley':
      note = `${unit.name} calls an Arrow Volley on ${target.name}!`;
      splash(target.x, target.y, unit.atk, target.team);
      break;
    case 'backstab': {
      const behind = Math.sign(target.x - unit.x) === target.facing || target.y !== unit.y;
      const bonus = behind ? 8 : 3;
      note = `${unit.name} backstabs ${target.name}${behind ? ' from behind!' : ''}`;
      events.push(...exchange(state, unit, target, rng, bonus));
      break;
    }
    case 'charge': {
      const bonus = Math.min(7, movedTiles);
      note = `${unit.name} charges ${target.name} (+${bonus})!`;
      events.push(...exchange(state, unit, target, rng, bonus));
      break;
    }
    case 'slam':
      note = `${unit.name} slams the ground by ${target.name}!`;
      splash(unit.x, unit.y, unit.atk + 1, target.team);
      break;
  }
  return { events, note };
}

export function describeEvent(e) {
  const a = e.attacker.name, d = e.defender.name;
  switch (e.type) {
    case 'miss': return `${a} misses ${d} (${e.why})`;
    case 'crit': return `${a} CRITS ${d} for ${e.dmg}${e.killed ? ' — slain!' : ''}`;
    case 'hit': return `${a} hits ${d} for ${e.dmg}${e.killed ? ' — slain!' : ''}`;
    case 'heal': return `${a} heals ${d} for ${e.dmg}`;
    case 'buff': return `${a} braces behind a shield`;
    default: return '';
  }
}
