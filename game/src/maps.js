// Emberfall Tactics — the three campaign maps.
// Terrain is authored as strings so a map reads like the battlefield it makes:
//   . plain   = road   f forest   h hill   F fort   ~ water   B bridge   ^ lava

import { COLS, ROWS } from './config.js';

const LEGEND = { '.': 'plain', '=': 'road', f: 'forest', h: 'hill', F: 'fort', '~': 'water', B: 'bridge', '^': 'lava' };

export const MAPS = [
  {
    id: 'ashwood-crossing',
    name: 'Chapter 1 — Ashwood Crossing',
    objective: 'Rout the raiders holding the river crossing.',
    rows: [
      '....ff....hh..',
      '..f....~~...f.',
      '....f.~~.f....',
      '.hh...~~...hh.',
      '======BB==F===',
      '....f.~~......',
      '..f...~~..ff..',
      '.....h~~.f....',
      '.f....~~....f.',
      '....ff....hh..',
    ],
    player: [
      ['knight', 1, 4], ['archer', 0, 3], ['mage', 0, 5],
      ['cleric', 1, 6], ['rogue', 2, 7], ['cavalry', 1, 2],
    ],
    enemy: [
      ['brute', 11, 4], ['archer', 12, 3], ['cultist', 12, 5],
      ['rogue', 10, 7], ['knight', 11, 6], ['archer', 13, 4],
    ],
  },
  {
    id: 'cinder-ford',
    name: 'Chapter 2 — The Cinder Ford',
    objective: 'Cross the lava cracks and break the cult ambush.',
    rows: [
      'hh....^^....hh',
      '..ff..^^..ff..',
      '....f.^^.f....',
      '.f....==....f.',
      '...^^.==.^^...',
      'ff.^^.FF.^^.ff',
      '...^^.==.^^...',
      '.f....==....f.',
      '....f.^^.f....',
      'hh....^^....hh',
    ],
    player: [
      ['knight', 1, 5], ['archer', 0, 4], ['mage', 0, 6],
      ['cleric', 1, 7], ['rogue', 2, 3], ['cavalry', 1, 2],
    ],
    enemy: [
      ['brute', 11, 5], ['cultist', 12, 4], ['cultist', 12, 6],
      ['archer', 13, 3], ['rogue', 10, 7], ['knight', 11, 3], ['archer', 13, 7],
    ],
  },
  {
    id: 'throne-of-embers',
    name: 'Chapter 3 — Throne of Embers',
    objective: 'Defeat Karg, the Ember Tyrant, on his own ground.',
    rows: [
      'f...hh....hh.f',
      '..f......f....',
      '....^^^^......',
      '.h..^....^..h.',
      '....^.FF.^....',
      '==..^.FF.^..==',
      '....^....^....',
      '.h..^^^^^^..h.',
      '..f........f..',
      'f...hh....hh.f',
    ],
    player: [
      ['knight', 1, 5], ['archer', 0, 4], ['mage', 0, 6],
      ['cleric', 1, 7], ['rogue', 2, 3], ['cavalry', 1, 2],
    ],
    enemy: [
      ['warlord', 11, 5], ['brute', 10, 4], ['cultist', 12, 3],
      ['archer', 13, 5], ['cultist', 12, 7], ['rogue', 10, 7], ['knight', 11, 3],
    ],
  },
];

export function terrainGrid(map) {
  const grid = [];
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) row.push(LEGEND[map.rows[y][x]] || 'plain');
    grid.push(row);
  }
  return grid;
}
