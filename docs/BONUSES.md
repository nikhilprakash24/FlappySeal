# Doubloons, bricks and portals

Three bonuses on all 13 maps. None can hurt the animal, and all can be ignored.

**Score = distance (or obstacles passed, on open-water maps) + bonus points.**

## Doubloons

A large gold piece, once in a while, a little off the safe path. It adds 5 points and 10 XP.

## Bricks

Rows of one to three stone blocks hanging just above the path. Swim into one and it cracks, knocks you
back slightly, and pays 1 point. About one time in eight a doubloon pops out and lands in front of you.
You still have to catch it. Each brick pays once.

## Portals

Pipes with bubbles streaming into the mouth. Swim in and you come out in another area. After a short
stretch, a pipe there takes you back to where you left, with 1.2 seconds of safety.

- They keep coming for the whole run. Where each one is and where it leads comes from the run's seed, never the same area twice running.
- A portal can be missed. The next one is never far off.
- The pipe's colour is the colour of the place it leads to.
- Rock in an area only pushes back, and there are no obstacles.
- Distance swum in an area counts toward the score, also on open-water maps.

| Area | What it is like |
| --- | --- |
| Pearl Grotto | Lines of coins along gentle curves |
| Sunken Vault | Many rows of bricks and frequent doubloons |
| Kelp Garden | Wide rolling waves |
| Aurora Pool | Soft zigzags under the northern lights |
| Ember Chute | Currents that lift, then pull down |
| Geode | Tighter, with weaving coins |
| Glow Abyss | Long climbs and descents at night, with doubloons |

A map never leads to the area that looks like itself.
Pearl Grotto is also what lies under the hatches.

## The numbers

In `src/pixel/levels.json`, or on the tuning board under "Doubloons and bricks" and "Portals".

`treasure`, shared by every map:

| Field | Meaning | Now |
| --- | --- | --- |
| `doubloon.every` | Pixels between them. `[0, 0]` turns them off. | 900 to 1600 |
| `doubloon.points` | Added to the score | 5 |
| `doubloon.risk` | 0 on the safe path, 1 at the edge of the clear corridor | 0.3 to 1 |
| `brick.every` | Pixels between rows. `[0, 0]` turns them off. | 450 to 800 |
| `brick.row` | Bricks in a row | 1 to 3 |
| `brick.points` | Per brick | 1 |
| `brick.popChance` | Chance that a doubloon pops out | 0.12 |
| `brick.ahead` | Pixels in front that it lands | 70 |
| `brick.bounce` | Knock-back, as a share of a push | 0.35 |

A map or area can carry its own `treasure` block with only the fields it changes. Sunken Vault does.

`portals`, on each map:

| Field | Meaning |
| --- | --- |
| `areas` | Where they may lead. An empty list turns portals off. |
| `first` | Distance to the first one |
| `every` | Distance from one to the next, at least 300 |
| `length` | Pixels swum in the area before coming back |
| `forward` | Pixels further on that the animal comes out. `[0, 0]` is where it went in. Works on tunnel maps; the skipped part is not scored. |

XP for doubloons and portals is in `animals.json`, `progression.xp`.

**A new area** is an entry under `grottoes`, written like a tunnel map. Set `walls` to `bounce` and
`obstacles: 0` on its moves to keep it safe.

## How it is built

`src/pixel/treasure.ts` places doubloons and bricks after the tunnel is finished, with its own random
numbers, so changing them never moves an obstacle. Portals are placed by the generator (`nextDoor` in
`treasure.ts`), which gives each one a stretch without obstacles and cuts rock back
round the mouth. `crossOver` in `game.ts` sets the map aside and restores it.

Tested in `src/pixel/__tests__/bonus.test.ts`: every playable animal goes through a portal on every map,
loses nothing inside, and returns to where it left.
