# Swim mode and currents

The game has two equal ways to play. Every level, map, animal, difficulty and bonus works in both. Swim comes
first on the menu and is where new players start; anyone with an Arcade score stays in Arcade until they switch.

| | Swim | Arcade |
| --- | --- | --- |
| Nothing pressed | The animal glides on, almost level | It falls |
| Left side | Hold to rise, let go to level off. A quick tap is one long stroke | Quick taps, each a push up |
| Right side | Hold to dive and keep sinking, let go to level off. A quick tap is one whole dive | Dive |
| Moving forward | Never stops. Strokes and dives speed it up, and it eases back to a glide | The map's speed |
| Tunnels | More room, obstacles further apart, a calmer path, and extra stretches that sink and rise | As built |
| High score, stars, daily best | Its own | Its own |

One press is one move. A simulated player who never makes a mistake needs about 54 presses a minute in
Swim and 450 in Arcade. The ones with human limits need about 145 and 240, because they keep correcting themselves.

Unlocks count the better of the two high scores. XP, goals and second dives are shared. Challenges,
ghosts and replays carry the mode they were swum in. The daily cave is the same cave in both modes, with a best for each.

## Currents, in both modes

Every map has rising and sinking currents, drawn as streaks with arrows: gold pointing down for sinking, pale blue pointing up for rising.

- **Dive with a sinking current** and you ride it: faster, and 2 points once per current. The results screen counts rides.
- **Dive through a rising current** and it hardly slows you.
- Without a dive, a current just carries you.

In Swim, `lift` stretches carry you up while you do nothing, and `plunge` stretches are long descents to
dive down.

## The numbers

In `src/pixel/levels.json`, or on the tuning board (set Mode to Swim to play and simulate it there).

`swim`. Speeds are pixels per step for a balanced animal; an animal's handling multiplies them.

| Field | Meaning | Now |
| --- | --- | --- |
| `lift` | Rise when nothing is pressed, added each step | 0.004 |
| `drag` | Share of speed kept each step | 0.95 |
| `stroke` | Speed of one tap up | 1.35 |
| `hold` | Rising speed while the left side is held | 0.85 |
| `dive` | Speed of a plain dive | 1.75 |
| `sink` | Sinking speed while the right side is held after the dive | 0.95 |
| `tapSteps` | A press shorter than this is a tap and plays to its end; a longer one ends on letting go | 12 |
| `settle` | Share of the rising or sinking speed left on letting go | 0.25 |
| `cruise` | Forward speed with nothing pressed, as a share of the map's. Must be above 0 | 0.82 |
| `rush` | Forward speed in a dive. Strokes and holds give 1 | 1.12 |
| `ease` | Share of the extra forward speed lost each step | 0.03 |
| `pattern` | Multiplier on dives that follow a pattern | 0.65 |
| `rebound` | Share kept of the climb that ends some dives | 0.25 |
| `current` | Share of a current's push that is felt | 0.3 |
| `gap` | Multiplier on the clear corridor | 1.08 |
| `spacing` | Multiplier on the distance between obstacles | 1.3 |
| `swing` | Multiplier on how far the safe path swings round them | 0.65 |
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
before the level number. `Game.release('up')` and `release('down')` end a hold. A recorded run stores its mode, and
letting go as a tap of kind 2 or 3.

Tested in `src/pixel/__tests__/swim.test.ts`: every animal can dive and level off, needs fewer taps and
uses a larger share of dives than in Arcade, and the added stretches keep a safe path open.
