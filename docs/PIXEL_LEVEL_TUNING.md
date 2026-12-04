# Pixel build: level tuning guide

Everything about what appears on a map, where, and how often lives in one file:
[`src/pixel/levels.json`](../src/pixel/levels.json). Change a number, reload, and the game plays
differently. No code changes are needed to retune a map, add a difficulty, or add a new map that
reuses existing art.

All distances are in game pixels. The screen is 78 game pixels wide and roughly 120 to 184 tall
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

## Difficulties

Each difficulty is a set of multipliers applied on top of the map's own numbers.

| Field | Multiplies | Higher means |
| --- | --- | --- |
| `gap` | Opening height | Easier |
| `speed` | Scroll speed | Harder |
| `spacing` | Distance between obstacles | Easier |
| `hazards` | Weight of every piece marked `"hazard": true` | Harder |
| `currents` | Chance of a current | Harder |

To add a difficulty, add another entry under `difficulties`. It appears on the menu automatically.
The entry named `normal` is the fallback and must exist.

## Map fields

| Field | Meaning |
| --- | --- |
| `name`, `short` | Full name, and the label on the menu button |
| `theme` | Which art set to use: `reef`, `deep` or `ice` |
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

## Recipes

- **Make a map easier:** raise `gap.start` and `gap.min`, widen both `spacing` ranges, lower `scroll.max`.
- **More of one obstacle:** raise its `weight`. Lower the others if you want the mine share to stay at one in eight.
- **Introduce a threat later:** give it a larger `from`.
- **Currents on any map:** set that map's `currents.chance` above 0.
- **A new map from existing art:** copy a map entry, give it a new key and name, pick a `theme`, and edit its table. It appears on the menu automatically.
- **A new look or a new obstacle** needs code: a theme in `THEMES` or a piece in `PIECES`, both in `src/pixel/art.ts`.

## The Unity fork

`unity/` holds a C# port that reads a copy of this same file. After editing `levels.json`, run
`npm run sync:levels` to update that copy; the tests fail if the two differ. See `unity/README.md`.

## Checking your changes

- `npm run test:run` fails if the file names a piece or theme that does not exist, or if an opening
  could become too narrow to pass.
- Open the game with `?gallery` on the address to see every piece of every map side by side.
- The browser console lists any problems found in the file when the game starts.
