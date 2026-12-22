# Levelling

Part 1 is in the game. Part 2 is a design for later; none of it is built.

One rule holds for both: **a level never changes speed, climb, hitboxes or the tunnel.** Every tunnel
is built for what the animal can do, and scores stay comparable between a new and a long-time player.

## Part 1: what is in the game

A run gives XP to the animal that swam it.

`XP = (points x 1 + coins x 2 + doubloons x 10 + portals x 10 + grottoes x 15) x difficulty` (easy 0.8, normal 1, hard 1.3)

Going from level L to the next costs `30 x L^1.4`, up to level 20:

| Level-up | XP | Total so far |
| --- | --- | --- |
| 1 to 2 | 30 | 30 |
| 2 to 3 | 79 | 109 |
| 3 to 4 | 140 | 249 |
| 5 to 6 | 286 | 744 |
| 10 to 11 | 754 | 3,525 |
| 19 to 20 | 1851 | 15,589 |

What a level gives, per level above the first:

- 0.03 s more safe time after losing a life (0.57 s at level 20). On one-life maps this does nothing.
- 1.5% shorter dive recharge (28.5% at level 20; never below half). The harbor seal has no recharge, so it gains nothing here.

Unlocks: the otter, sea lion and penguin open at a high score of 10, 25 and 40. The turtle, dolphin,
walrus and manta open at 8, 14, 20 and 28 animal levels added together. An animal you have never
played counts as 0.

| Where | What |
| --- | --- |
| `animals.json`, `progression` | Every number above |
| `src/pixel/progress.ts` | The rules: `xpForRun`, `levelFor`, `perksAt`, `isUnlocked`, `awardRun` |
| Browser storage, `flappyseal_px_progress` | `{ "v": 1, "xp": { "seal": 120 } }`. Only XP is stored; levels are worked out from it, so changing the curve needs no migration. |

## Part 2: the full system, for later

Build in this order. Each step works without the ones after it.

1. **Dive mastery.** Count things only a good dive does: hatches broken, near misses, coins taken in a
   dive. Reaching a mark opens a *variant* of that animal's dive, such as a corkscrew with four
   shorter turns. A variant is a second `dive` entry in `animals.json`; the player picks one before the
   run. Variants must be sidegrades: different, not deeper and faster.
2. **Goals per animal.** Three small goals at a time ("break 2 hatches in Kelp Forest"), paid in XP.
   They give a reason to play an animal on a map it is not best at.
3. **Looks.** Colour sets and bubble trails at set levels. `sprite.colors` is already separate from the
   picture, so a colour set is one more table.
4. **A use for coins.** Coins buy looks and nothing that changes play.
5. **Collection level.** The animal levels added together already open animals. Later they could open
   maps and grotto types too.

What it needs in the code:

| Change | Where |
| --- | --- |
| Save format 2: `{ v: 2, xp, mastery, goals, looks, chosen }`, reading format 1 by filling in the rest | `progress.ts`, `loadSave` |
| A record of the run (hatches, near misses, coins in a dive, what ended it) handed over at game over | `game.ts`; `RunResult` grows |
| `dives: [...]` per animal and the chosen index at the start of a run | `animals.ts`, `Game.start` |

Decide before building:

- Should safe time stay a level bonus? It is the only one that helps survival, and it does nothing on one-life maps.
- Do leaderboards, if they come, use level 1 bonuses for everyone? Recommended: yes.
- How many hours should the last animal take? The present numbers are guesses and have not been played by anyone.
