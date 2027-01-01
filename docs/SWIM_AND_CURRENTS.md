# Swim mode and currents

The menu offers two ways to play. Every map, animal, difficulty and bonus works in both.

| | Arcade | Swim |
| --- | --- | --- |
| Nothing pressed | The animal falls | It drifts up slowly |
| Left side | Quick taps, each a push up | A tap is one long stroke; holding keeps rising |
| Right side | Dive | Dive, the main way down |
| Tap left during a dive | Swims up | Levels off, so you choose the depth |
| Tunnels | As built | The same, with more room and extra stretches that sink and rise |
| High score | Its own | Its own |

Unlocks count the better of the two high scores. XP, goals and second dives are shared. Challenges,
ghosts and replays carry the mode they were swum in. The daily cave is always Arcade, so everyone's
scores compare.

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
| `lift` | Rise when nothing is pressed, added each step | 0.01 |
| `drag` | Share of speed kept each step | 0.95 |
| `stroke` | Speed of one tap up | 1.35 |
| `hold` | Rising speed while held | 0.85 |
| `dive` | Speed of a plain dive | 1.75 |
| `pattern` | Multiplier on dives that follow a pattern | 0.65 |
| `rebound` | Share kept of the climb that ends some dives | 0.25 |
| `current` | Share of a current's push that is felt | 0.3 |
| `gap` | Multiplier on the clear corridor | 1.08 |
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
as its last argument. `Game.release()` ends a hold. A recorded run stores its mode, and letting go as a tap
of kind 2.

Tested in `src/pixel/__tests__/swim.test.ts`: every animal can dive and level off, needs fewer taps and
uses a larger share of dives than in Arcade, and the added stretches keep a safe path open.
