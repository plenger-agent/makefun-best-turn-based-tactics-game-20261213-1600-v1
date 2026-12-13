// Emberfall Tactics — board geometry, palette and tuning constants.
// One clear job: every number the rest of the game reads lives here.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const COLS = 14;
export const ROWS = 10;
export const TILE = 62;
export const BOARD_X = 26;
export const BOARD_Y = 118;
export const PANEL_X = BOARD_X + COLS * TILE + 18; // right-hand command panel
export const PANEL_W = VIEW_W - PANEL_X - 18;

export const TEAM = { PLAYER: 'player', ENEMY: 'enemy' };

export const PALETTE = {
  ink: '#f3e7cf',
  inkDim: '#c9b48c',
  panel: '#241a12',
  panelEdge: '#6b4f2e',
  gold: '#e8b64c',
  ember: '#ff7a3c',
  player: '#3fa7ff',
  playerDark: '#1d5f9e',
  enemy: '#ff5252',
  enemyDark: '#9e2b25',
  moveFill: 'rgba(80,170,255,0.30)',
  moveEdge: 'rgba(150,210,255,0.95)',
  atkFill: 'rgba(255,82,82,0.36)',
  atkEdge: 'rgba(255,150,130,0.95)',
  healFill: 'rgba(110,255,170,0.34)',
  cursor: '#ffe28a',
};

export const TERRAIN = {
  plain:  { name: 'Ember Plain', moveCost: 1, def: 0,  avo: 0,  glyph: '' },
  road:   { name: 'Old Road',    moveCost: 1, def: 0,  avo: 0,  glyph: '' },
  forest: { name: 'Ashwood',     moveCost: 2, def: 2,  avo: 20, glyph: '🌲' },
  hill:   { name: 'Cinder Hill', moveCost: 2, def: 1,  avo: 10, glyph: '⛰', rangeBonus: 1 },
  fort:   { name: 'Ember Fort',  moveCost: 1, def: 3,  avo: 15, glyph: '🏰', heal: 6 },
  water:  { name: 'Glass River', moveCost: 99, def: 0, avo: 0,  glyph: '🌊', blocked: true },
  bridge: { name: 'Stone Bridge', moveCost: 1, def: 0, avo: 0,  glyph: '' },
  lava:   { name: 'Lava Crack',  moveCost: 2, def: 0,  avo: 0,  glyph: '🔥', hurt: 4 },
};

export const CLASS_DEFS = {
  knight:  { title: 'Knight',  icon: '♞', hp: 34, atk: 11, def: 7, spd: 5,  move: 4, range: [1, 1],
             ability: 'shieldwall', abilityName: 'Shieldwall', blurb: 'Armoured wall. Shieldwall: +6 DEF, taunts foes.' },
  archer:  { title: 'Archer',  icon: '➶', hp: 22, atk: 10, def: 3, spd: 8,  move: 5, range: [2, 3],
             ability: 'volley', abilityName: 'Arrow Volley', blurb: 'Long bow. Volley rains on a 3×3 patch.' },
  mage:    { title: 'Pyromancer', icon: '✦', hp: 20, atk: 13, def: 2, spd: 6, move: 4, range: [1, 2],
             ability: 'fireball', abilityName: 'Fireball', blurb: 'Glass cannon. Fireball splashes neighbours.' },
  cleric:  { title: 'Cleric',  icon: '✚', hp: 24, atk: 7,  def: 4, spd: 7,  move: 5, range: [1, 2],
             ability: 'mend', abilityName: 'Mend', blurb: 'Mends allies for 14 HP, cleanses burn.' },
  rogue:   { title: 'Rogue',   icon: '🗡', hp: 24, atk: 10, def: 4, spd: 11, move: 6, range: [1, 1],
             ability: 'backstab', abilityName: 'Backstab', blurb: 'Fast knife. +8 damage from behind.' },
  cavalry: { title: 'Cavalry', icon: '🐎', hp: 28, atk: 11, def: 5, spd: 9,  move: 7, range: [1, 1],
             ability: 'charge', abilityName: 'Ember Charge', blurb: 'Charge: +1 damage per tile ridden.' },
  brute:   { title: 'Brute',   icon: '👹', hp: 38, atk: 12, def: 5, spd: 4,  move: 4, range: [1, 1],
             ability: 'slam', abilityName: 'Ground Slam', blurb: 'Huge club, huge temper.' },
  cultist: { title: 'Cultist', icon: '☠', hp: 20, atk: 12, def: 2, spd: 6,  move: 4, range: [1, 2],
             ability: 'fireball', abilityName: 'Fireball', blurb: 'Whispers to the caldera.' },
  warlord: { title: 'Warlord', icon: '👑', hp: 46, atk: 13, def: 7, spd: 7,  move: 5, range: [1, 1],
             ability: 'slam', abilityName: 'Ground Slam', blurb: 'Karg the Ember Tyrant. End him.' },
};

export const ABILITY_COOLDOWN = 3;
export const CRIT_CHANCE = 10;      // percent, rogue doubles it from behind
export const CRIT_MULT = 1.6;
export const DOUBLE_SPD_GAP = 5;    // outspeed by this much to strike twice
