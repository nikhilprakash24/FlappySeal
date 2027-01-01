# Balance

Three commands. Only `npm run gradient -- fit` changes the game.

| Command | What it does |
| --- | --- |
| `npm run balance` | Plays thousands of simulated runs and prints how hard every map, difficulty, animal and dive is. Also checks that open-water caves have a way through. |
| `npm run gradient` | Measures every level, and Easy, Normal and Hard in endless runs, in both modes. With `-- fit` it sets the levels, see [LEVELS.md](LEVELS.md). |
| `npm run runs -- links.txt` | Reads run links from a text file, plays them back and compares the people with the simulated players. Other text in the file is ignored. |

## The simulated players

`src/pixel/audit/player.ts` has a beginner, a regular and a skilled player. Each follows the safe line, but
reacts late, misjudges height, needs time between taps and sometimes looks away.

**The numbers are guesses until real runs replace them.** Use them to compare one map or animal with
another, never to predict a score. They are weak in open water, where they do not plan ahead for moving
obstacles, so do not compare open-water maps with tunnels.

## Fitting them to people

1. Collect about 30 run links from several people. After a run, testers tap THAT FELT UNFAIR and then SEND TO US,
   or CHALLENGE. Ask for ordinary runs too: only unfair ones would make the game look harder than it is.
2. Paste them into a text file and run `npm run runs -- links.txt`. Each run is played on the version that
   made it, which needs that version's tag in your clone.
3. Compare the tapping and wandering lines with the presets, and change the presets until the same caves
   give similar scores.
4. Run `npm run balance` again. Only then change difficulty numbers in `levels.json`.

## A way through

Tunnels are carved around a safe line, and tests check it. In open water, `src/pixel/audit/reach.ts` follows
every height and speed an animal can reach and plays a way out in the real game. `lane.test.ts` checks that
no open-water obstacle covers the safe line.
