# Levels

24 levels in eight worlds of three. A level is one fixed cave with a finish, three lives and three stars. Finishing
it in either mode opens the next one in both. Endless maps are still there, under ENDLESS.

| Star | For |
| --- | --- |
| 1 | Reaching the finish |
| 2 | Losing no life on the way |
| 3 | Taking 60% of the coins |

Level scores do not count as high scores. Finishing levels 4, 10 and 16 opens the otter, sea lion and penguin, as an endless
score of 10, 25 and 40 does.

Stars add up over tries and each mode has its own. They are saved in `flappyseal_px_journey`.

## Where the difficulty comes from

A level borrows its look, obstacles and moves from a tunnel map. Everything that makes it hard comes from one number
per mode, its `heat`: 0 is `cool` and 1 is `hot`, and every value in between is a mix. Spikes, pinches and zigzags only
appear from a heat of 0.4. Levels have no portals, so the length is the length. A hatch is a short detour.

The heats were not chosen by eye. `npm run gradient -- fit` plays each level with the simulated beginner, regular and skilled
players, counts how often they are hit, and picks the cave and heat closest to a target. The target rises from
level 1 to 24. Each world starts a little below that line and ends a little above it, so a new world is a breather.

**The simulated players are guesses** until they are matched to real runs (see [BALANCE.md](BALANCE.md)). Trust the
order of the levels more than the percentages.

## The levels now

Hits are per run, averaged over the three players, for people other than the ones the fit used. The
percentages are runs that reach the finish with three lives.

| Level | Name | swim: heat | aim | hits | beginner | regular | skilled | seconds | arcade: heat | aim | hits | beginner | regular | skilled | seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | FIRST SPLASH | 0 | 0.04 | 0.01 | 100% | 100% | 100% | 38 | 0.05 | 0.26 | 0.27 | 100% | 100% | 100% | 30 |
| 2 | LANTERN DRIFT | 0.09 | 0.10 | 0.10 | 100% | 100% | 100% | 38 | 0.09 | 0.36 | 0.37 | 87% | 100% | 100% | 32 |
| 3 | FULL MOON | 0.04 | 0.20 | 0.00 | 100% | 100% | 100% | 32 | 0 | 0.50 | 0.37 | 93% | 100% | 100% | 38 |
| 4 | BLACK WATER | 0.27 | 0.21 | 0.16 | 100% | 100% | 100% | 42 | 0.08 | 0.44 | 0.63 | 73% | 97% | 100% | 40 |
| 5 | ANGLER ALLEY | 0.22 | 0.33 | 0.06 | 100% | 100% | 100% | 36 | 0.03 | 0.61 | 0.63 | 77% | 100% | 100% | 53 |
| 6 | THE LONG DROP | 0.27 | 0.47 | 0.16 | 100% | 100% | 100% | 37 | 0.27 | 0.81 | 0.50 | 80% | 100% | 100% | 41 |
| 7 | LOST CARGO | 0.12 | 0.42 | 0.33 | 100% | 100% | 100% | 43 | 0.4 | 0.68 | 0.78 | 73% | 100% | 100% | 50 |
| 8 | BROKEN HULL | 0.44 | 0.59 | 0.34 | 100% | 100% | 100% | 49 | 0.16 | 0.90 | 0.84 | 73% | 100% | 100% | 59 |
| 9 | CAPTAIN'S REST | 0.21 | 0.79 | 0.93 | 100% | 100% | 100% | 47 | 0.3 | 1.15 | 1.09 | 43% | 93% | 100% | 58 |
| 10 | GREEN DOOR | 0.34 | 0.66 | 0.37 | 100% | 100% | 100% | 48 | 0.44 | 0.94 | 0.92 | 67% | 100% | 100% | 58 |
| 11 | SWAYING HALL | 0.57 | 0.88 | 0.89 | 90% | 100% | 100% | 44 | 0.38 | 1.22 | 1.17 | 47% | 100% | 100% | 62 |
| 12 | THE THICKET | 0.62 | 1.13 | 0.68 | 97% | 97% | 100% | 46 | 0.43 | 1.53 | 1.69 | 20% | 100% | 100% | 54 |
| 13 | WARM WATER | 0.47 | 0.92 | 0.80 | 97% | 100% | 100% | 51 | 0.57 | 1.23 | 0.99 | 50% | 100% | 100% | 62 |
| 14 | STAIRWAY | 0.71 | 1.18 | 0.94 | 80% | 100% | 100% | 49 | 0.43 | 1.56 | 1.54 | 20% | 100% | 100% | 69 |
| 15 | THE CHIMNEY | 0.56 | 1.48 | 1.57 | 77% | 93% | 100% | 55 | 0.47 | 1.93 | 2.08 | 7% | 87% | 100% | 79 |
| 16 | JELLY JUNCTION | 0.79 | 1.19 | 0.89 | 80% | 100% | 100% | 61 | 0.51 | 1.53 | 1.88 | 13% | 90% | 100% | 71 |
| 17 | MINE ROAD | 0.84 | 1.51 | 1.36 | 47% | 100% | 100% | 55 | 0.65 | 1.92 | 2.06 | 20% | 80% | 100% | 60 |
| 18 | THE PINCH | 0.88 | 1.86 | 1.30 | 47% | 97% | 100% | 55 | 0.88 | 2.35 | 2.66 | 10% | 73% | 100% | 66 |
| 19 | COLD SNAP | 0.92 | 1.47 | 1.71 | 23% | 87% | 100% | 68 | 0.73 | 1.84 | 2.32 | 0% | 87% | 97% | 72 |
| 20 | NARWHAL PASS | 0.88 | 1.84 | 1.40 | 50% | 93% | 100% | 69 | 0.69 | 2.29 | 2.59 | 0% | 80% | 97% | 85 |
| 21 | ICE TEETH | 0.92 | 2.25 | 1.49 | 43% | 93% | 100% | 70 | 0.73 | 2.78 | 2.36 | 0% | 93% | 100% | 76 |
| 22 | FIRST FACET | 0.96 | 1.76 | 1.61 | 30% | 97% | 100% | 62 | 0.77 | 2.16 | 3.12 | 0% | 70% | 100% | 68 |
| 23 | RAZOR ROOM | 1 | 2.18 | 2.01 | 17% | 73% | 97% | 74 | 0.91 | 2.67 | 2.41 | 7% | 90% | 100% | 66 |
| 24 | HEART OF GLASS | 0.95 | 2.64 | 2.51 | 10% | 50% | 100% | 67 | 0.86 | 3.22 | 4.09 | 0% | 60% | 100% | 79 |

## The numbers

`journey` in `src/pixel/levels.json`:

| Field | Meaning |
| --- | --- |
| `lives`, `mercy` | Lives, and seconds of safety after losing one |
| `coinShare`, `coinChance`, `coinCount` | Share of the coins for the third star, the chance of a coin trail after an obstacle, and the coins in one |
| `grottoLength` | Pixels swum under a hatch |
| `peaksFrom` | Heat from which spikes, pinches and zigzags appear |
| `scale` | For each mode, `cool` and `hot`: `speed`, `gap` (clear corridor) and `open` (roof to floor) at the start and the finish, `spacing` and `hazards` |
| `aim` | For each mode, what the fit aims for: hits per run on the `first` and `last` level, the `curve` between them, and the `dip` within a world |
| `stages` | `name`, `map`, `length` in pixels, and `seed` and `heat` for each mode |

To change the difficulty, edit `aim`, or `scale` if the fit cannot reach it. Then run `npm run gradient -- fit`, `npm run sync:levels`
and the tests. To add a level, add a row to `stages` and do the same. The tuning board does not edit levels yet.

Code: `src/pixel/journey.ts`. Tests: `src/pixel/__tests__/journey.test.ts`. They check that every animal can finish every
level in both modes, and that each group of six levels is harder than the one before.
