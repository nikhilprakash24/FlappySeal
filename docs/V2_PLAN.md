# Version 2 plan

> This work was first tried as 2.0.0-beta.1 to beta.4. It ships as **1.2**, because it adds to version 1 and
> does not replace it. "Version 2" below means that work.

**The idea:** version 1 is a good run on your own. Version 2 gives you a reason to come back tomorrow and
something to send a friend. It needs no accounts and no server.

It ships in four steps. Each is playable, and each has a test that decides whether it stays.

| Step | What players get | Keep it if | State |
| --- | --- | --- | --- |
| 1. Shared runs | Daily cave, ghosts, challenge links, replays, unfair runs you can send | Testers play the daily on two different days, and at least one link gets raced | Built, in 2.0.0-beta.1 |
| 2. Sound and feel | Taps, coins, bricks, portals and hits have sounds; a mute button; a small pop on pickups | Testers leave it on | Built, in 2.0.0-beta.2 |
| 3. Goals and mastery | Three small goals at a time, and a second dive to earn for each animal | Testers try an animal they had stopped using | Built, in 2.0.0-beta.3 |
| 4. Balance from real runs | Difficulty set from runs testers sent, and simulated players that match people | Simulated and real scores roughly agree | Tools built and first audit done, see [BALANCE.md](BALANCE.md). Needs about 30 sent runs |

Not in version 2: leaderboards (they need a server that replays runs to catch cheating), adverts and
purchases, new maps, and the Unity port.

## Step 1, as built

| File | What it does |
| --- | --- |
| `src/pixel/replay.ts` | Turns a run into a short code and back |
| `src/pixel/daily.ts` | Works out the day's cave from the date |
| `src/pixel/game.ts` | `replay` plays a run back; `race` swims one beside the player |

- **A run is its seed and its taps.** Playing them again gives the same run. Tests check this on every map.
- **Runs are compared like with like.** The daily uses Normal and level 1 bonuses. A challenge uses the sender's animal, map, difficulty and level.
- **Links never go stale.** They open the frozen folder of the version that made them. A code also holds a fingerprint of the version and every tuning number, and is refused if they differ.
- **Codes are not trusted.** Every field is checked. The score shown while racing is a claim until the ghost finishes, and the replay shows the score it really reached.
- **The daily follows the player's own calendar.** It uses tunnel maps only, because open-water maps are laid out to fit the screen height.

**Known risk.** Safari and Chrome can round sines differently in the last digit. A run sent between them
should almost always match, but it could drift. The replay says so when it happens. If testers see it, the
fix is to replace the sines in the generator and obstacles with a lookup table.

## Decisions for the owner

1. **Daily difficulty:** Normal every day for now. A harder weekend is one line in `daily.ts`.
2. **Loaned animals:** the daily can hand you an animal you have not unlocked. It earns no XP. This shows people what they are playing for, but may weaken the unlock.
3. **High score:** daily and challenge runs count toward it, and so toward unlocks at 10, 25 and 40 points.
