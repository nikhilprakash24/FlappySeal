# Levelling

Swim and Arcade are two halves of the game. **Each half has its own levels, upgrades, goals, second dives, high
score, and last animal and map.** Opening an animal in one half opens it in both, and coins are shared.

A run gives XP to the animal that swam it, in the half it was swum in. A level gives one point. Points buy upgrades.

**One rule holds: an upgrade never changes the cave, the speed or the hitboxes.** The same seed is the same cave
for everyone. Upgrades do raise scores, so the daily cave is swum without them, and a challenge link carries the
sender's.

## Levels

`XP = (points x 1 + coins x 2 + doubloons x 10 + portals x 10 + grottoes x 15) x difficulty` (easy 0.8, normal 1, hard 1.3)

Going from level L to the next costs `30 x L^1.4`, up to level 30:

| Level-up | XP | Total so far |
| --- | --- | --- |
| 1 to 2 | 30 | 30 |
| 2 to 3 | 79 | 109 |
| 3 to 4 | 140 | 249 |
| 5 to 6 | 286 | 744 |
| 10 to 11 | 754 | 3,525 |
| 20 to 21 | 1,989 | 17,578 |
| 29 to 30 | 3,346 | 42,112 |

Levels also give a title, and bubbles in its colour:

| From level | Title |
| --- | --- |
| 1 | PUP |
| 5 | DIVER |
| 10 | HUNTER |
| 15 | CAPTAIN |
| 20 | MASTER |
| 25 | LEGEND |
| 30 | RULER OF THE DEEP |

Unlocks: the otter, sea lion and penguin open at a high score of 10, 25 and 40, in either half. The turtle, dolphin,
walrus and manta open at 8, 14, 20 and 28 animal levels added together, counted in the half with more.
An animal you have never played counts as 0.

## Upgrades

Level 30 gives 29 points, and a full list costs 38, so even a top animal has to choose. Points can be taken
back for free at any time.

| Swim | What it does | Price of each rank |
| --- | --- | --- |
| DEEP GLIDE | 15% more of each bend, and a third more push off rock, per rank. Tunnel maps only | 1, 2, 3 |
| SECOND WIND | Each heart costs 15% less, per rank | 1, 2, 3 |
| CURRENT RIDER | +1 point for every ride, per rank | 1, 2, 3 |
| COIN NET | 3 px more reach, per rank | 1, 2, 3 |
| THICK BLUBBER | +0.5 s safe after a hit, per rank | 1, 2, 3 |
| BIG HEART | +1 heart, per rank | 3, 5 |

| Arcade | What it does | Price of each rank |
| --- | --- | --- |
| LIGHT BODY | 6% less gravity, per rank | 1, 2, 3 |
| QUICK DIVE | 15% shorter recharge, per rank. No use to animals whose dives never recharge | 1, 2, 3 |
| TREASURE NOSE | +1 point for each brick and doubloon, per rank | 1, 2, 3 |
| COIN NET | 3 px more reach, per rank | 1, 2, 3 |
| THICK BLUBBER | +0.5 s safe after a hit, per rank | 1, 2, 3 |
| BIG HEART | +1 heart, per rank | 3, 5 |

**To add one:** add a row to `progression.upgrades` in `animals.json`. If its `effect` is new, add it to `Perks` in
`upgrades.ts` and use it in `game.ts`. Changing the list changes every link's fingerprint, so do it with a new version.

**An idea that was dropped:** faster or sharper fins in Swim. Simulated players were hit more often with either.

## Goals

Three goals are open at a time: one for any run, one for an animal and one for a map. The animal goal
avoids the animal with the most XP, and the map goal avoids the map just played, so they point somewhere
new. A finished goal pays XP to the animal that finished it and is replaced. SWAP replaces a goal for free.

| Goal | Small | Medium | Large |
| --- | --- | --- | --- |
| SCORE # IN ONE RUN | 5 | 10 | 20 |
| COLLECT # COINS | 10 | 25 | 50 |
| TAKE # COINS IN A DIVE | 3 | 8 | 16 |
| BUMP # BRICKS | 4 | 10 | 20 |
| FIND # DOUBLOONS | 2 | 5 | 10 |
| TAKE # PIPES | 1 | 3 | 6 |
| BREAK # HATCHES | 1 | 3 | 6 |

They pay 25, 45 and 70 XP. New goals become medium after 6 finished and large after 12. All but the score
goal add up over runs. The numbers are in `src/pixel/goals.json`.

## Dive skill and second dives

A coin taken during a dive gives 1 skill and a hatch gives 5. At 30, that animal's second dive opens. The
numbers are `perDiveCoin`, `perHatch` and `need` under `progression.skill` in `animals.json`. The harbor
seal gets there fastest, because its plain push counts as a dive. That is on purpose: it is everyone's
first animal, so the first second dive comes early.

- Animals on loan earn no skill and move no goals.
- The daily cave always uses the first dive. A challenge uses the sender's.

Both are saved in `flappyseal_px_extras` (Arcade) and `flappyseal_px_extras_swim`, **apart from the XP**. Every published version shares one browser
storage, and 1.1.0 reads a changed XP save as damaged and starts the player again.

## Where it is kept

| Where | What |
| --- | --- |
| `animals.json`, `progression` | Every number above |
| `src/pixel/progress.ts` | XP, levels and unlocks |
| `src/pixel/upgrades.ts` | Points, upgrades and titles |
| Browser storage, `flappyseal_px_progress` | Arcade XP, in the same place and form as version 1. Only XP is stored; levels are worked out from it |
| `flappyseal_px_progress_swim` | Swim XP. Until it exists, Swim reads the version 1 save, so both halves start from what was earned before |
| `flappyseal_px_upgrades` | Ranks bought, by half, animal and upgrade name. A build that no longer fits its level is handed back as points |

Never change the form of the version 1 save: every published version shares one browser storage.

## For later

- **Looks.** Colour sets at set levels. `sprite.colors` is already separate from the picture.
- **A use for coins.** Coins buy looks and nothing that changes play.
- **Leaderboards**, if they come, should count runs without upgrades, as the daily cave does.
- How fast levels come, and how strong upgrades feel, was set with simulated players.
