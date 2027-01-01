# Pixel build: level tuning guide

Everything about what appears on a map, where, and how often lives in one file:
[`src/pixel/levels.json`](../src/pixel/levels.json). Change a number, reload, and the game plays
differently. No code changes are needed to retune a map, add a difficulty, or add a new map that
reuses existing art.

Animals, dives and hitboxes live in `animals.json`: see [ANIMALS_AND_DIVES.md](ANIMALS_AND_DIVES.md).
Doubloons, bricks and portals: see [BONUSES.md](BONUSES.md).
Tunnel maps have extra fields: see [TUNNEL_ALGORITHMS.md](TUNNEL_ALGORITHMS.md).

All distances are in game pixels. Open-water maps show 78 game pixels across; the screen is roughly 120 to 184 tall
depending on the phone. Speeds are game pixels per step, at 60 steps per second.

## How a run is generated

1. The game scrolls at the map's current speed.
2. Each time the scroll has covered the current `spacing`, one obstacle is spawned at the right edge.
3. The first `openers.count` obstacles are always the `openers.piece`.
4. After that, one entry is drawn from the map's `pieces` table, in proportion to its `weight`.
5. The opening size, the piece's height, and the distance to the next spawn are sampled from the
   ranges below.
6. With probability `currents.chance`, a current is placed in the open water after the obstacle.

Every draw uses one seeded random generator per run, so a run can be reproduced from its seed.

## The maps

| Map | Kind | Lives | What it is about |
| --- | --- | --- | --- |
| `cave` Sea Cave, `trench` Deep Trench | Tunnel | 1, 3 | The first two tunnels, now with hatches |
| `kelp` Kelp Forest | Tunnel | 2 | Rolling waves, surges, wide rooms |
| `glacier` Glacier Rift | Tunnel | 1 | Sharp zigzags and ice teeth |
| `volcano` Ember Vents | Tunnel | 2 | Ledges and rising currents |
| `crystal` Crystal Hollow | Tunnel | 1 | Teeth, zigzags and floating shards |
| `wrecks` Ship Graveyard | Tunnel | 3 | Big rooms full of drifting barrels |
| `moon` Moon Lagoon | Tunnel, dark | 3 | Long drifts and sinking currents by night |
| `reef`, `deep`, `ice`, `sea`, `ruins` | Open water | 1, 1, 1, 1, 3 | The classic maps |

## Feel

The `feel` block at the top of the file is shared by every animal and map.

| Field | Meaning |
| --- | --- |
| `gravity`, `impulse`, `maxV`, `drag` | Harbor seal physics per step. Handling types multiply them. |
| `climbShare` | Share of a push the generator counts on as steady climbing. Lower makes flatter tunnels. |
| `roofBounce`, `floorBounce`, `hurtBounce` | Speed after bumping rock, or after losing a life in open water, as a share of a push |
| `coinReach` | Pixels beyond the hitboxes at which coins are collected |
| `cameraEase` | Share of the distance the camera catches up per step |
| `warpSteps`, `returnMercy` | Grotto fade in steps, and seconds of safety on coming back |
| `deathSteps` | Pause before the results screen |

## Difficulties

Each difficulty is a set of multipliers applied on top of the map's own numbers.

| Field | Multiplies | Higher means |
| --- | --- | --- |
| `gap` | Opening height | Easier |
| `speed` | Scroll speed | Harder |
| `spacing` | Distance between obstacles | Easier |
| `hazards` | Weight of every piece marked `"hazard": true` | Harder |
| `currents` | Chance of a current | Harder |
| `lives` | Lives added to the map's own | Easier |
| `ramp` | Distance to full speed and the tightest corridor | Easier |

To add a difficulty, add another entry under `difficulties`. It appears on the menu automatically.
The entry named `normal` is the fallback and must exist.

## Map fields

| Field | Meaning |
| --- | --- |
| `name`, `short` | Full name, and the label on the menu button |
| `theme` | Which art set to use: `reef`, `deep`, `ice`, `sea`, `ruins`, `kelp`, `glacier`, `volcano`, `crystal`, `wrecks`, `moon` or `pearl` |
| `scroll.start` | Scroll speed at the start of a run |
| `scroll.perObstacle` | Speed added for each obstacle spawned |
| `scroll.max` | Speed cap |
| `gap.start` | Opening height for the first obstacle |
| `gap.shrinkPerObstacle` | How much the opening narrows per obstacle |
| `gap.min` | Narrowest the opening gets |
| `gap.edgeMargin` | Closest an opening may sit to the ceiling or seabed |
| `openers.count`, `openers.piece` | How many guaranteed easy obstacles start a run, and which piece |
| `spacing.afterGap` | Range for the distance to the next spawn after a full-height piece |
| `spacing.afterFloat` | The same, after a floating piece |
| `pieces` | The spawn table, described below |
| `currents` | Described below |

Larger animals get a little extra opening height automatically, so the sea lion is not penalised
twice for its size.

## The spawn table

Each entry in `pieces` is one thing that can spawn.

| Field | Meaning |
| --- | --- |
| `piece` | Name of the piece, from the catalogue below |
| `weight` | Relative chance. If a map's weights add up to 1, each weight is that piece's share. |
| `hazard` | If true, the difficulty's `hazards` multiplier applies to the weight |
| `from` | Earliest obstacle number at which it can appear (0 is the first obstacle) |
| `y` | Floating pieces only: height range as a fraction of the water, 0 at the top, 1 at the seabed |
| other fields | Piece-specific ranges, listed in the catalogue |

Sea mines are set to a weight of 0.125 on each map, with the other weights adding up to 0.875, which
makes them one obstacle in eight on Normal. Easy and Hard shift that through `hazards`.

Any value written as `[low, high]` is sampled uniformly between the two each time. A single number
is used as-is.

## Currents

A current is a column of moving water. While the animal is inside it, the current's force is added
to gravity every step.

| Field | Meaning |
| --- | --- |
| `chance` | Probability that a current follows an obstacle. 0 turns currents off for the map. |
| `from` | Earliest obstacle number after which currents may appear |
| `width` | Range for the column's width |
| `up` | Range for the strength of an updraft |
| `down` | Range for the strength of a downdraft |
| `upChance` | Share of currents that are updrafts |

For scale, the seal's gravity is 0.11. An updraft of 0.11 makes the seal weightless; above that it
rises without tapping. A current is only placed if the stretch after the obstacle has room for it.

## Piece catalogue

Full-height pieces fill the screen above and below an opening. Floating pieces sit at a height and
can be passed on either side.

| Piece | Layout | What it is | Extra fields |
| --- | --- | --- | --- |
| `coralRock` | Full height | Branching coral under layered rock | |
| `tubeCoral` | Full height | A cluster of tube corals under rock | |
| `wreck` | Full height | Broken mast and sail under a hanging anchor | |
| `vent` | Full height | Volcanic chimney under glowing rock | |
| `ribs` | Full height | Whale ribcage, above and below | |
| `iceGap` | Full height | Ice spire under an ice stalactite | |
| `jellyfish` | Floating | Bobbing jellyfish | `bob` (travel), `bobSpeed` |
| `glowJelly` | Floating | Jellyfish that stays lit in the dark | `bob`, `bobSpeed` |
| `anglerfish` | Floating | Bobbing anglerfish with a lit lure | `bob`, `bobSpeed` |
| `iceKeel` | Floating | Ice hanging from the shelf that pumps up and down; `y` sets how deep it reaches | `bob`, `bobSpeed` |
| `fallingIcicle` | Floating | Icicle that trembles, then drops when the animal is within `trigger` pixels | `trigger`, `fallAccel` |
| `narwhal` | Floating | Charges at `charge` on top of the scroll speed | `charge` |
| `mine`, `rustMine`, `frostMine` | Floating | Tethered sea mine in three finishes | |

## The tuning board

Open `tune.html` (run `npm run dev`, then `/tune.html`). It shows every number in this document as a control and, beside it. It also edits the chosen animal's swimming type, dive path and hitboxes, the shared feel, and levelling:

- **Level preview**: the first 24 obstacles of a run as the generator would build them, with the safe path drawn as a dotted line.
- **Spawn mix**: each piece's real share of spawns after `from` and the difficulty's hazard multiplier.
- **Speed and opening**: how both change over 60 obstacles.
- **Balance check**: an automatic player plays 40 runs and reports median, worst and best score, how many runs end before 5, coins per run, and which piece ended each run. The automatic player only steers toward the widest clear space, so use it to compare settings, not to predict a person's score.
- **Try it**: play the level with the numbers as they are.

"Use in game" saves the numbers in the browser (the menu then shows CUSTOM TUNING ACTIVE); "Back to shipped numbers" removes that. To make a change permanent, use the board's two copy buttons, paste into `src/pixel/levels.json` and `src/pixel/animals.json`, and run `npm run sync:levels`.

## Fairness

`fairness` at the top of the file applies to every map.

| Field | Meaning |
| --- | --- |
| `reach` | The generator keeps a safe path through the level. Between two obstacles that path may move at most `reach` x (steps until arrival) x (the animal's climb rate). Lower is kinder. Above 1 can ask for a climb the animal cannot make. |
| `floatClearance` | Pixels kept between the safe path and anything floating beside it (on top of half the opening and the thing's up-down travel). |

Walls put their opening on the safe path. Floating pieces are placed above or below it. So whatever the weights are, there is always a way through that the animal can reach.

## Lives, mercy and coins

| Field | Meaning |
| --- | --- |
| `lives` | Hits a run can take. 1 ends the run on the first hit. Sunken City uses 3. |
| `mercy` | Seconds after a hit during which nothing can hurt the animal. It is also pushed back toward open water. |
| `coins.chance` | Chance that a trail of coins follows an obstacle. 0 turns coins off. |
| `coins.from` | First obstacle number that may have coins. |
| `coins.count` | Coins in a trail (low, high). |
| `coins.step` | Pixels between coins. |
| `coins.risk` | How far the trail bends off the safe path (low, high). 0 is on the path; 1 is about 22 px away. |

Coins collected are added to a running total kept on the device.

## Open Sea and Sunken City pieces

| Piece | Kind | Parameters |
| --- | --- | --- |
| `sardineSchool` | wall | `cols` width in columns, `density` 0-1, `charge` extra speed toward the player. Fills the water except the safe path. |
| `barracuda` | float | `charge` speed toward the player, `lead` steps of warning marker at the screen edge before it arrives. |
| `pufferfish` | float | `bob`, `bobSpeed`, `puff` how many pixels it grows when inflated. |
| `angelfish` | float | `count` fish in the group, `bob`, `bobSpeed`, `charge`. |
| `ruins` | wall | Broken column above and below the opening. |

## Tunnel map pieces

| Piece | Kind | Parameters |
| --- | --- | --- |
| `boulder`, `basaltBoulder`, `iceChunk`, `mossRock`, `crystalShard`, `emberRock` | float | `size` half-width in pixels |
| `barrel`, `urchin` | float | `bob`, `bobSpeed` |
| `kelpGate`, `crystalGate` | wall | |

## Recipes

- **Make a map easier:** raise `gap.start` and `gap.min`, widen both `spacing` ranges, lower `scroll.max`.
- **More of one obstacle:** raise its `weight`. Lower the others if you want the mine share to stay at one in eight.
- **Introduce a threat later:** give it a larger `from`.
- **Currents on any map:** set that map's `currents.chance` above 0.
- **A new map from existing art:** copy a map entry, give it a new key and name, pick a `theme`, and edit its table. It appears on the menu automatically.
- **A new look or a new obstacle** needs code: an entry in `LOOKS` in `src/pixel/themes.ts` (colours, light, ridges and one feature), or a piece in `PIECES` in `src/pixel/art.ts`.

## The Unity fork

`unity/` holds a C# port that reads a copy of this same file. After editing `levels.json`, run
`npm run sync:levels` to update that copy; the tests fail if the two differ. See `unity/README.md`.

## Checking your changes

- `npm run test:run` fails if the file names a piece or theme that does not exist, or if an opening
  could become too narrow to pass.
- Open the game with `?gallery` on the address to see every piece of every map side by side.
- The browser console lists any problems found in the file when the game starts.
