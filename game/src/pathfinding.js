// Emberfall Tactics — movement ranges, paths and attack reach.
// Dijkstra over terrain costs; enemies block, allies can be passed through.

import { COLS, ROWS } from './config.js';
import { terrainAt, unitAt, effectiveRange } from './units.js';

const key = (x, y) => x + ',' + y;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
export function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

// Every tile the unit can end its move on, with the cheapest cost to reach it.
export function moveRange(state, unit) {
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [[0, unit.x, unit.y]];
  while (frontier.length) {
    frontier.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = frontier.shift();
    if (cost > dist.get(key(x, y))) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(state, nx, ny);
      if (terr.blocked) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.team !== unit.team) continue; // cannot pass through foes
      const next = cost + terr.moveCost;
      if (next > unit.move) continue;
      if (next < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), next);
        prev.set(key(nx, ny), [x, y]);
        frontier.push([next, nx, ny]);
      }
    }
  }
  // Tiles occupied by anyone else are pass-through only, never a destination.
  const stops = new Map();
  for (const [k, cost] of dist) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(state, x, y);
    if (!occupant || occupant === unit) stops.set(k, cost);
  }
  return { stops, prev, dist };
}

export function pathTo(range, unit, tx, ty) {
  const path = [];
  let cur = [tx, ty];
  while (cur && !(cur[0] === unit.x && cur[1] === unit.y)) {
    path.unshift(cur);
    cur = range.prev.get(key(cur[0], cur[1]));
  }
  return path;
}

// Tiles this unit could attack from a given tile (its own tile by default).
export function attackTiles(state, unit, fromX = unit.x, fromY = unit.y) {
  const [lo, hi] = effectiveRange(state, unit);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= lo && d <= hi) tiles.push([x, y]);
  }
  return tiles;
}

// Union of attack reach over every tile the unit can move to: the danger zone.
export function threatTiles(state, unit) {
  const { stops } = moveRange(state, unit);
  const set = new Set();
  for (const k of stops.keys()) {
    const [x, y] = k.split(',').map(Number);
    for (const [ax, ay] of attackTiles(state, unit, x, y)) set.add(key(ax, ay));
  }
  return set;
}

export function targetsFrom(state, unit, fromX, fromY, wantTeam) {
  return attackTiles(state, unit, fromX, fromY)
    .map(([x, y]) => unitAt(state, x, y))
    .filter(u => u && u.team === wantTeam);
}
