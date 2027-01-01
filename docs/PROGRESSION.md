# Levelling

Part 1 is in the game. Part 2 is a design for later.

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

Unlocks: the otter, sea lion and penguin open at an endless high score of 10, 25 and 40, or on finishing level 4, 10 and 16. The turtle, dolphin,
walrus and manta open at 8, 14, 20 and 28 animal levels added together. An animal you have never
played counts as 0.

| Where | What |
| --- | --- |
| `animals.json`, `progression` | Every number above |
| `src/pixel/progress.ts` | The rules: `xpForRun`, `levelFor`, `perksAt`, `isUnlocked`, `awardRun` |
| Browser storage, `flappyseal_px_progress` | `{ "v": 1, "xp": { "seal": 120 } }`. Only XP is stored; levels are worked out from it, so changing the curve needs no migration. |

### Goals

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

### Dive skill and second dives

A coin taken during a dive gives 1 skill and a hatch gives 5. At 30, that animal's second dive opens. The
numbers are `perDiveCoin`, `perHatch` and `need` under `progression.skill` in `animals.json`. The harbor
seal gets there fastest, because its plain push counts as a dive. That is on purpose: it is everyone's
first animal, so the first second dive comes early.

- Animals on loan earn no skill and move no goals.
- The daily cave always uses the first dive. A challenge uses the sender's.

Both are saved in `flappyseal_px_extras`, **apart from the XP**. Every published version shares one browser
storage, and 1.1.0 reads a changed XP save as damaged and starts the player again.

## Part 2: the full system, for later

Build in this order. Each step works without the ones after it.

1. **Dive mastery.** Built, see above. Near misses do not count yet.
2. **Goals.** Built, see above.
3. **Looks.** Colour sets and bubble trails at set levels. `sprite.colors` is already separate from the
   picture, so a colour set is one more table.
4. **A use for coins.** Coins buy looks and nothing that changes play.
5. **Collection level.** The animal levels added together already open animals. Later they could open
   maps and grotto types too.

What it needs in the code:

| Change | Where |
| --- | --- |
| Looks owned and chosen, saved beside the goals. Never change the XP save. | `goals.ts`, `Extras` |
| Near misses counted during a run | `game.ts`, `Haul` |

Decide before building:

- Should safe time stay a level bonus? It is the only one that helps survival, and it does nothing on one-life maps.
- Do leaderboards, if they come, use level 1 bonuses for everyone? Recommended: yes.
- How many hours should the last animal take? The present numbers are guesses and have not been played by anyone.
