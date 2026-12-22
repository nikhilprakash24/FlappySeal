# Tunnel generator: algorithms and parameters

Code: `src/pixel/tunnel.ts` (generator, no drawing), `src/pixel/game.ts` (`stepTunnel`, `renderTunnel`, `makeTunnel`, `botStep`), `src/pixel/art.ts` (`drawTunnel`, `boulder`). Numbers: `src/pixel/levels.json`, in each tunnel map's `tunnel` block plus the map fields it shares with open-water maps. Tests: `src/pixel/__tests__/tunnel.test.ts`.

A map is a tunnel map when it has a `tunnel` block. Maps without one are the open-water (classic) maps and are described in `PIXEL_LEVEL_TUNING.md`.

## The idea

The cave is stored as two numbers per world column: where the roof ends (`ceil[x]`) and where the floor begins (`floor[x]`). A third number per column, the **lane**, is the height of a path that is guaranteed to be passable. The generator builds the cave one stretch ("segment") at a time, always a screen or more ahead of the player.

The guarantee has two parts:

1. **The lane never asks for more than the animal can do.** Per pixel of travel it rises or falls by at most `fairness.reach x climb / speed`, where `climb` is half the animal's swim-up impulse (0.875 px per step for the seal) and `speed` is the scroll speed.
2. **A corridor around the lane is always empty.** Its height is the map's `gap.start` shrinking to `gap.min` over the ramp, plus an allowance for taller animals. Rock is carved back to stay out of it, and obstacles are only placed outside it.

## Algorithms, in the order they run

| # | Algorithm | What it does | Where |
| --- | --- | --- | --- |
| 1 | Ramp (difficulty director, v0) | `progress = distance / rampDistance`, clamped to 1. Speed, corridor and opening each move in a straight line from their start value to their end value along it. Difficulty multipliers apply on top. | `progress`, `speedAt`, `corridorAt`, `openAt` |
| 2 | Move picker | Each segment is one "move" drawn by weight from `tunnel.moves`, after `fromDistance`. The first segment is always a plain straight run a little longer than the screen. | `moveShares`, `segment` |
| 3 | Shape proposal | The move sets where the middle of the tunnel ends (`drift`), how the opening changes (`open` multiplier), an optional wave (`wave`, `wavelength`), a pinch (`squeeze`) and spikes (`teeth`). Values ease from the previous segment's end so there are no steps. A drift that would leave the world turns the other way. | `segment`, part 1 and 2a |
| 4 | Obstacle stops | Along the segment, every `spacing` pixels (scaled by the move's `obstacles` density) a piece is drawn from the map's `pieces` table. At each stop the lane target swings toward one wall by `laneSwing` of the free space, so the player has to steer. | `segment`, part 2a |
| 5 | Lane follower | The lane moves toward its target (middle + swing), but by no more than the allowed slope per column. | `segment`, part 2b |
| 6 | Carve | Roof = the lower of the proposed roof and `lane - corridor/2 - 1`; floor likewise. So whatever the proposal was, the corridor is open. Roughness is then added outward only. | `segment`, part 3 |
| 7 | Placement | Now that the real lane is known, each piece is placed. A wall piece gets its opening around the lane's lowest and highest point across its width. A floating piece is measured (its solid area over 8 seconds of its motion) and put just above or just below the corridor plus `fairness.floatClearance`; if neither side has room it is dropped and counted in `skipped`. Pieces that swim toward the player are checked along the whole stretch where the player could meet them. | `place` |
| 8 | Coins | With `coins.chance`, a trail follows the lane after an obstacle, bending off it by up to `coins.risk x 22` px. | `place` |
| 9 | Independent check | `firstBlockedColumn` knows nothing about how the cave was built. It walks the columns keeping the range of heights a slope-limited path could be at, and reports the first column where that range is empty. The tests run it over every tunnel map, every difficulty and 60 seeds. | `firstBlockedColumn` |
| 10 | Run loop | Physics as before (gravity, impulse, drag, top speed). Touching rock pushes the animal back into open water; with `walls: "hurt"` it also costs a life. Score = distance / `score.pxPerPoint` + obstacles passed x `score.perObstacle`. The camera follows the animal up and down only when the screen is shorter than the world. | `stepTunnel` |
| 11 | Simulated player | Follows the lane a few pixels ahead. With a skill profile it skips a share of its chances to act (`miss`) and its aim wanders (`err` px). | `botStep` |

## Parameters

Shared with open-water maps (same meaning unless noted):

| Field | In a tunnel map |
| --- | --- |
| `scroll.start`, `scroll.max` | Speed at the start and at the end of the ramp, px per step. `perObstacle` is not used. |
| `gap.start`, `gap.min` | Corridor height at the start and at the end of the ramp. `shrinkPerObstacle` and `edgeMargin` are not used. |
| `spacing.afterGap`, `spacing.afterFloat` | Distance to the next obstacle after a wall piece or a floating piece. |
| `openers`, `pieces` | As before. `y` bands are not used: height comes from the lane. |
| `coins`, `lives`, `mercy` | As before. |
| `currents` | Not used in tunnels yet. |

The `tunnel` block:

| Field | Meaning | Cave value |
| --- | --- | --- |
| `view` | Game pixels shown across the screen. Larger is more zoomed out. Open-water maps use 78. | 130 |
| `worldHeight` | Height of the world the tunnel winds through. | 240 |
| `playerX` | Where the animal sits from the left edge. | 24 |
| `walls` | `hurt` or `bounce`. | hurt |
| `rampDistance` | Pixels over which speed, corridor and opening reach their end values. | 7000 |
| `open` | Usual roof-to-floor height at start and end of the ramp. | 150, 92 |
| `tightest` | A pinch never closes below corridor x this. | 1.2 |
| `rockMin` | Least rock kept at the top and bottom of the world. | 12 |
| `roughness` | Size of the outward bumps on the rock. | 4 |
| `laneSwing` | How far toward a wall the lane swings at an obstacle (share of free space). | 0.3 to 0.9 |
| `score.pxPerPoint`, `score.perObstacle` | Scoring. Distance only since the first council review. | 50, 0 |
| `graze` | Rock contact no deeper than this many pixels only slides the animal along; deeper contact is a hit. | 2 |
| `minLookAhead` | Speed is capped so the player always sees at least this many seconds of tunnel ahead of the animal's nose. | 1.8 |
| `moves[]` | The move table, below. | |

Beside the `tunnel` block, a map with hatches has `grotto: { id, length }`: which entry of `grottoes` lies below, and how long it is.

A move: `move` (name), `weight`, optional `fromDistance`, `length`, `drift`, `dir` (`up`/`down`), `wave`, `wavelength`, `open`, `squeeze`, `teeth`, `toothGap`, `toothWidth`, `obstacles`, `zigzag`, `ledges`, `flow`, `coinLine`, `coinWeave`, `hatch`. Moves are only data: a new move is a new row, no code.

| Move in the cave | What makes it that move |
| --- | --- |
| cruise | small `drift` |
| drift | large `drift`, fewer obstacles |
| wave | `wave` + `wavelength` |
| squeeze | `squeeze` near 1, no obstacles |
| chamber | `open` above 1, more obstacles |
| teeth | `teeth`, alternating from roof and floor, no obstacles |

| Move in the newer maps | What makes it that move |
| --- | --- |
| zigzag | `zigzag` height + `wavelength`: straight up, then straight down |
| ledges | `drift` taken in `ledges` steps instead of one slope |
| surge, updraft, undertow | `flow`: a current along the whole stretch, added to gravity. Minus lifts. At most 0.6 of gravity; `levelProblems` reports more. |
| hatch | `hatch` width. The safe path dips to a cracked floor. Needs a `grotto` on the map. |
| the grotto's own moves | `coinLine` (pixels between coins laid on the path) and `coinWeave` (how far the line wanders) |

## Hatches and grottoes

A dive that reaches a hatch during its `smash` steps breaks it. The game puts the main tunnel aside,
builds the grotto from its own seed, and swaps back when `grotto.length` pixels are covered. The score counts
distance through both. Any other touch of a hatch is a bump and never costs a life. A grotto is an
ordinary map entry under `grottoes`. It takes its `view`, `worldHeight` and `playerX` from the map it is
entered from, so one area serves every map.

Portals reuse the same swap: see [BONUSES.md](BONUSES.md).

## Forgiveness and evidence (added after the first review)

- A floating piece is never left with a gap on its far side that is too small to be safe but big enough to tempt: a still piece is pushed into the rock to shut it; a swimming piece is not placed there.
- Pinches cannot appear before 1,500 px and spikes before 2,400 px (`fromDistance`).
- Every run is recorded as its seed plus each tap and the step it landed on (`Game.lastRun()`). The game keeps the last 20 in the browser, shows the run number on the game-over screen, and has a "that felt unfair" button that marks the run. Runs played in the sandbox's test panel travel inside a proposal file.
- Nothing replays a recorded run yet; that is the next piece of the tester loop.

## Pacing and random streams (wave 2)

- `tunnel.pacing.restEvery` (1300): a rest stretch (wide, no obstacles) is inserted this often. `restLength` sets how long it runs.
- Every move has a demand: 0 a rest, 1 ordinary, 2 a peak. Pinches, spikes and zigzags are peaks unless a move sets `demand` itself.
- The same move never runs twice in a row when another is available, and two peaks never follow each other.
- The stretch after a peak carries `pacing.breather` (0.4) of its usual obstacles.
- Leaving the `pacing` block out returns to plain weighted picks. Grottoes have none.
- The generator draws from three separate random streams: rock, obstacles, coins. Changing a coin setting no longer moves rock or obstacles; a test holds this.
- Tunnels made before this change do not match their old seeds.

## What the tests prove, and what they do not

Proved for 60 seeds x every tunnel map (x every difficulty for the first): a slope-limited path with the full corridor exists through the rock; the lane is inside the rock with the full corridor and never steeper than allowed; no stand-in obstacle enters the corridor at any moment of its motion; the same seed gives the same tunnel; fewer than a quarter of obstacles are dropped.

Not proved: that the real obstacle art matches the stand-ins used in tests (the game uses the same placement code, but the test obstacles are simple boxes); that a person can follow the lane comfortably (that is what play-testing and the simulated players are for); anything about pieces that fall or change size in ways their first 8 seconds do not show.

## Known gaps

- No current columns and no falling icicles in tunnels. A `flow` covers a whole stretch instead.
- No islands that split the tunnel in two.
- The ramp is a straight line; there is no tension-and-release pacing yet.
- The simulated player's skill profiles are guesses, not fitted to real play.
- The Unity fork does not have any of this.
