# FlappySeal

An underwater arcade game with two controls: the left side of the screen swims up, the right side
dives. Every animal dives in its own way. Runs are generated, so no two are the same.

**Version 1.3.0.** What changed is in [CHANGELOG.md](CHANGELOG.md).

**[Play it](https://nikhilprakash24.github.io/FlappySeal/)** · [For testers](docs/PLAYTESTING.md)

## Run it

Needs Node 22 or newer.

```bash
npm ci
npm run dev          # the game at /, the tuning board at /tune.html
npm run test:run     # all tests
npm run build        # the site, in dist/
```

## What is in it

- Two ways to play: Swim, where you glide and hold to rise or sink, and Arcade, with quick taps.
- 24 levels that get steadily harder, each with three stars.
- 13 endless maps: 8 tunnels and 5 open-water maps. Three difficulties.
- 8 playable animals, each with its own dive and hitboxes, and 8 more planned.
- Levelling: runs earn XP for the animal that swam them, and levels open more animals.
- Hatches a dive breaks open, portals to seven areas, doubloons, and bricks to bump.
- Currents on every map, and dives that ride them.
- Three goals at a time, and a second dive to earn for every animal.
- A daily cave, ghosts, replays and challenge links. See [the plan](docs/V2_PLAN.md).
- A tuning board that edits every number and plays the result.

Keys: Up or W swims up, Down or S dives (hold either in Swim), P pauses, M turns sound off, H shows hitboxes. Progress is kept in the browser
only; there are no accounts, no server and no tracking.

## Guides

| Guide | What it covers |
| --- | --- |
| [Maps and tuning](docs/PIXEL_LEVEL_TUNING.md) | Every number in `levels.json` |
| [Animals, dives, hitboxes](docs/ANIMALS_AND_DIVES.md) | Adding an animal |
| [Doubloons, bricks, portals](docs/BONUSES.md) | Bonuses and the areas |
| [Levels](docs/LEVELS.md) | The 24 levels, and how their difficulty is set |
| [Swim mode and currents](docs/SWIM_AND_CURRENTS.md) | The second way to play, and riding currents |
| [Levelling](docs/PROGRESSION.md) | What is in the game, and the full design for later |
| [Tunnel generator](docs/TUNNEL_ALGORITHMS.md) | How tunnels are built and why they are always passable |
| [Sound](docs/SOUND.md) | Every sound, and how to change one |
| [Balance](docs/BALANCE.md) | How difficulty is measured, and how to read runs testers send |
| [Improvements](docs/IMPROVEMENTS.md) | What was added and what is proposed |
| [Playtesting](docs/PLAYTESTING.md) | What to send testers |
| [Releasing](docs/RELEASING.md) | The checks and steps for a new version |

**Every other document in this repository is history.** They describe the earlier Phaser game, or plans
from before version 1, and are not kept up to date. That includes the other files in `docs/` and
`ARCHITECTURE.md`, `BUGFIXES.md`, `CONTRIBUTING.md`, `DEPLOYMENT.md`, `GAME_AUDIT.md`, `GAME_DESIGN.md`
and `SESSION_SUMMARY.md`.

## Where things are

| Path | What it is |
| --- | --- |
| `src/pixel/` | The game |
| `src/pixel/levels.json`, `animals.json` | All the numbers |
| `src/pixel/__tests__/` | Its tests |
| `tune.html` | The tuning board |
| `classic.html` and the rest of `src/` | The earlier Phaser version |
| `unity/` | A C# port of the first three maps, not up to date |

## Known limits

- No music.
- Difficulty and levelling speed were set with a simulated player, not with many real ones.
- Clearing the browser's data clears progress.
- `npm run type-check` reports errors in the earlier Phaser code. `src/pixel` has none.
