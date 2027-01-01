# Three improvements

The first is built. The second is built for version 1.2. The third is a proposal.

## 1. Breakthrough dives and grottoes (built)

Hatches now appear on all eight tunnel maps. Portals, doubloons and bricks came next: see [BONUSES.md](BONUSES.md).

**The problem.** The dive button had little to do. Gravity already takes the animal down, so a good
player could nearly ignore half the controls, and every animal's dive did the same thing.

**What it is.** On tunnel maps a cracked hatch sometimes appears in the floor, with arrows above
it. Dive into it and it breaks: the animal drops into a grotto, a short passage lined with coins where
rock cannot hurt. The passage then rejoins the tunnel where it was left.

**Why it matters.** The dive becomes a decision: leave the safe height for a reward, with an animal
whose dive has its own reach and timing. The walrus breaks through from high up; the manta has to be
close already. That gives a reason to own and learn more than one animal.

**The rules it keeps.**

- A hatch never hurts and is never required. Missing it costs nothing.
- The generator brings the safe path down near it, so it can always be reached.
- Distance in the grotto counts like any other distance. Nothing is skipped.
- Returning gives 1.2 s of safety.

**Turning it off or on.** A hatch is one row in a map's `moves`; set its `weight` to 0 to remove it.

**Next steps for it.** More than one grotto type (`grottoes` in `levels.json` already allows it), a rare
one with something other than coins, and sound when a hatch breaks.

## 2. Tunnel of the day, with ghosts (built, see [V2_PLAN.md](V2_PLAN.md))

Everyone gets the same tunnel for one day, and swims beside a faint copy of their own best run or a friend's.

- **Why:** it gives a reason to come back tomorrow and something to send a friend. Scores finally compare like with like.
- **Already there:** a run is fully decided by its seed, map, difficulty, animal and that animal's level, and the simulation runs in fixed steps. A ghost is only the list of steps at which the player tapped.
- **To build:** a seed made from the date, a tap recorder, a replay drawn see-through, and a link that carries both. No server is needed for sharing by link. A public leaderboard would need one, and would need to replay runs to catch cheating.
- **Watch out for:** any change to the generator or the numbers breaks old ghosts, so the link must carry a version.

## 3. Learn from real runs (proposed)

Store a small record of each run (what ended it, where, how close the misses were) and set the
difficulty from that.

- **Why:** every balance number is a guess checked by a simulated player, and that player's skill is a guess too.
- **To build:** a run record kept on the device and a file the tester can send, like the proposals `tune.html` makes. Then fit the simulated player's `miss` and `err` to those runs, so its predictions mean something.
- **Later:** a map could ease off after several early deaths, by moving weights rather than hiding help.
- **Watch out for:** collecting runs from the public needs consent and a privacy note. Start with testers who send a file.

**Suggested order:** 3 with a handful of testers first, because it is small and tells you whether 1
works, then 2.
