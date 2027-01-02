# Swim mode and currents

Swim is the main way to play: relaxed, with few presses, made for long runs. Arcade is the classic quick-tapping
game. Every map, animal, difficulty and bonus works in both.

| | Swim | Arcade |
| --- | --- | --- |
| Nothing pressed | It glides, and the water carries it round gentle bends | The animal falls |
| Rise | Hold. A tap is one long stroke | Quick taps, each a push up |
| Dive | Hold to go deeper, let go to level off | Tap; the dive plays out |
| Pace | Slower, with more room and more distance between obstacles | As built |
| Lives | At least three on every map, and points win them back | Set by the map |
| High score | Its own | Its own |

## Controls, in both modes

| | Rise | Dive |
| --- | --- | --- |
| Phone or tablet | Left half of the screen | Right half |
| Mouse | Left button, anywhere | Right button, anywhere |
| Keys | Left, Up, A, W or Space | Right, Down, D or S |

If both are held, the one pressed last counts. Letting it go hands over to the other.

Unlocks count the better of the two high scores. Levels, upgrades, goals and second dives are kept apart
([PROGRESSION.md](PROGRESSION.md)). Challenges,
ghosts and replays carry the mode they were swum in. The daily cave is always Swim, so everyone's
scores compare.

## Currents, in both modes

Every map has rising and sinking currents, drawn as streaks with arrows: gold pointing down for sinking, pale blue pointing up for rising.

- **Dive with a sinking current**, or keep the dive side held in Swim, and you ride it: faster, and 2 points once per current. The results screen counts rides.
- **Dive through a rising current** and it hardly slows you.
- Without a dive, a current just carries you.

In Swim, `lift` stretches carry you up while you do nothing, and `plunge` stretches are long descents to
dive down.

## The numbers

In `src/pixel/levels.json`, or on the tuning board (set Mode to Swim to play and simulate it there).

`swim`. Speeds are pixels per step for a balanced animal; an animal's handling multiplies them.

| Field | Meaning | Now |
| --- | --- | --- |
| `lift` | Rise when nothing is pressed, added each step | 0.002 |
| `drag` | Share of speed kept each step | 0.93 |
| `stroke` | Speed of one tap up | 1.35 |
| `hold` | Rising speed while held | 0.85 |
| `dive` | Speed of a plain dive | 1.75 |
| `pattern` | Multiplier on dives that follow a pattern | 0.65 |
| `rebound` | Share kept of the climb that ends some dives | 0 |
| `current` | Share of a current's push that is felt | 0.3 |
| `sink` | Sinking speed while the dive side stays held after a dive | 0.85 |
| `carry` | In tunnels, share of the tunnel's rise and fall the water gives for free | 0.5 |
| `carryMax` | The most it gives per step, so steep stretches still need the player | 0.25 |
| `cushion` | How near rock the water starts to push back, in pixels | 5 |
| `cushionPush` | How hard it pushes at the rock | 0.04 |
| `gap` | Multiplier on the clear corridor | 1.2 |
| `speed` | Multiplier on how fast the map goes by | 0.88 |
| `spacing` | Multiplier on the distance between obstacles | 1.4 |
| `block` | In tunnels, chance that an obstacle bars the middle and not the edge | 0.85 |
| `lives` | Fewest lives on any map | 3 |
| `heart` | Points for the first life back. Each later one needs twice the score of the one before | 40 |
| `moves` | Stretches added to every tunnel map | `plunge`, `lift` |

`ride`, in both modes:

| Field | Meaning | Now |
| --- | --- | --- |
| `points` | Paid once per sinking current | 2 |
| `surge` | Speed multiplier while riding | 1.25 |
| `after` | Steps of diving inside it before it counts | 6 |
| `cut` | Share of a rising current a dive still feels | 0.35 |

Where currents appear is set per map: `currents` on open-water maps, and moves with a `flow` in tunnels.
A flow may be at most 0.6 of gravity.

## How it is built

`animalPhysics(id, style)` gives the speeds and `mapFor(map, style)` the map. `Game.start` takes the mode
as its last argument. `Game.release()` ends a hold. A recorded run stores its mode, and letting go of either side as a tap
of kind 2.

Tested in `src/pixel/__tests__/swim.test.ts`: every animal can dive and level off, needs fewer taps and
uses a larger share of dives than in Arcade, and the added stretches keep a safe path open.
`comfort.test.ts` checks that few presses are needed, that doing nothing still ends a run, and that holding,
letting go and hearts work.
