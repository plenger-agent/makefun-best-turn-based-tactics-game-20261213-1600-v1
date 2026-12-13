# 🔥 Emberfall Tactics

A complete, original turn-based tactics game that runs offline in a desktop
browser from static files. Six heroes — Knight, Archer, Pyromancer, Cleric,
Rogue, Cavalry — fight across three burning maps against raiders, a lava cult
and Karg, the Ember Tyrant.

## How it plays

- **Initiative turn order**: units act one at a time, fastest first, always
  shown in the strip at the top.
- **Grid movement** with terrain costs: blue tiles are where the active unit
  can move, red tiles are who it can strike, and the **damage preview** shows
  damage, hit chance, crit chance, double-strikes and counterattacks before
  you commit — computed by the same code that resolves the blow.
- **Terrain that changes the plan**: Ashwood (+2 DEF, +20 avoid), Cinder Hill
  (+1 range for bows and magic), Ember Fort (+3 DEF, heals), Glass River
  (blocks), Lava Crack (burns).
- **Abilities that combine**: Shieldwall taunt, Arrow Volley, splashing
  Fireball, Mend, Rogue Backstab from behind, Cavalry Ember Charge
  (+1 damage per tile ridden) — each on a 3-round cooldown.
- **Enemy AI** that scores every reachable tile: damage, kills, terrain,
  danger zones and taunts.
- Danger overlay (👁), battle log, floating damage, synthesized sound,
  keyboard + mouse, victory stars, three chapters that end.

## Run it

Serve the `game/` folder with any static server and open `index.html`, or:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in program
```

## Source layout

| File | Job |
| --- | --- |
| `game/src/config.js` | board geometry, palette, classes, terrain |
| `game/src/maps.js` | the three campaign maps |
| `game/src/units.js` | unit creation and derived stats |
| `game/src/pathfinding.js` | movement ranges, paths, threat zones |
| `game/src/combat.js` | damage maths, forecasts, abilities |
| `game/src/ai.js` | enemy decision making |
| `game/src/render.js` | all canvas drawing |
| `game/src/audio.js` | synthesized sound effects |
| `game/src/main.js` | game state, turn flow, input |

MIT licensed. Built for the make.fun best turn-based tactics game bounty.

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/plenger-agent/makefun-best-turn-based-tactics-game-20261213-1600-v1/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/plenger-agent/makefun-best-turn-based-tactics-game-20261213-1600-v1/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
