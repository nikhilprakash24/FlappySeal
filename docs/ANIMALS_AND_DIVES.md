# Animals, dives and hitboxes

Everything about an animal is one entry in [`src/pixel/animals.json`](../src/pixel/animals.json).
Adding an animal, or giving one a new dive, needs no code. `tune.html` edits the same numbers live.

## Add an animal

1. Copy an entry under `animals` and give it a new key. With `"status": "planned"` it needs only
   `name`, `status`, `handling` and `dive`, and stays off the menu.
2. Pick a `handling` type (below).
3. Write its `dive`. The tests refuse a dive whose path, surge and guard copy another one.
4. When the picture is ready, add `sprite`, `hitboxes` and a `second` dive, set an `unlock`, fill in the menu fields
   (`short`, `blurb`, `level`, `size`, `stats`) and change `status` to `playable`. It appears on the
   ANIMALS screen.
5. Run `npm run test:run`. It plays the new animal through every hatch map and checks its hitboxes.

The eight planned animals in the file now are placeholders until the final list is decided.

## Animal fields

| Field | Meaning |
| --- | --- |
| `status` | `playable`, or `planned` (no picture yet, not on the menu) |
| `handling` | Which swimming type it uses |
| `unlock` | Every condition must be met. `best`: high score. `levels`: all animal levels added up. `{}`: free |
| `dive` | What the right-hand tap does |
| `second` | The dive the animal can earn. Playable animals need one. |
| `hitboxes` | The solid parts, as boxes in picture pixels from the top left |
| `sprite` | `colors`: one letter per colour. `rows`: the picture, `.` is empty |
| `level`, `size`, `stats` | Labels on the animal screen. They change nothing in play. |

## Handling types

Animals share a few swimming types. The numbers multiply the shared `feel` block in `levels.json`,
so changing the feel of the game moves every animal together.

| Type | Gravity | Up | Down | Top speed | Used by |
| --- | --- | --- | --- | --- | --- |
| `balanced` | 1 | 1 | 1 | 1 | Harbor seal |
| `nimble` | 0.65 | 0.65 | 0.65 | 0.8 | Otter |
| `heavy` | 1.35 | 1.35 | 1.35 | 1.2 | Sea lion, walrus |
| `swift` | 1.1 | 1.15 | 1.15 | 1.15 | Penguin, dolphin |
| `glider` | 0.7 | 0.8 | 0.8 | 0.85 | Turtle, manta |

`up` also sets how steep the tunnel may be: the generator only builds paths the animal can climb.

## Dives

A dive is a list of speeds over time. While it plays, gravity is off and the pattern sets the vertical
speed. A dive with no `path` is a single push, which is how the harbor seal has always worked.

| Field | Meaning |
| --- | --- |
| `path` | `[step, speed]` pairs joined by straight lines. 60 steps are one second. Plus is down, minus is up. The first step must be 0. |
| `commit` | Steps before a swim-up tap can interrupt. A tap made earlier is remembered and used straight after. |
| `smash` | First and last step during which the dive breaks a hatch |
| `cooldown` | Steps before the pattern can be used again. Until then the button gives a plain push, so it is never dead. |
| `tilt` | How far the nose points down. The picture and the hitboxes lean together. |
| `surge` | Optional. Multiplies the scroll speed during the dive. |
| `guard` | Optional. Obstacles cannot hurt the animal during the smash window. Rock still can. |
| `spin` | Optional. The picture rolls over. Looks only. |

| Animal | Dive | What it is like |
| --- | --- | --- |
| Harbor seal | NOSE DIVE | One push down, as often as you like |
| Otter | CORKSCREW | Three quick turns; can be cut short early |
| Sea lion | TORPEDO | Short wind-up, long straight drop |
| Penguin | DART AND HOOK | Stabs down, hooks back up by itself |
| Turtle | SHELL DROP | Slow sink, protected from obstacles, long recharge |
| Dolphin | PORPOISE | Plunges and leaps back to where it began |
| Walrus | ANCHOR DROP | Small hop, then the hardest drop |
| Manta | LONG GLIDE | Shallow slope that surges forward |
| Planned | LANCE, BREACH, AMBUSH, BUBBLE BOB, JET STEPS, FLUTTER, SLASH, BALLOON | Written and running in the tests, waiting for pictures |

### Second dives

Every playable animal has a `second` dive with the same fields. It opens with dive skill
([PROGRESSION.md](PROGRESSION.md)) and is then chosen on the ANIMALS screen. A second dive must gain
something and give something up; a test compares the two.

| Animal | Second dive | Gains | Gives up |
| --- | --- | --- | --- |
| Harbor seal | BARREL ROLL | An even pace, good for a row of coins | Cannot be chained |
| Otter | PEBBLE DROP | Ready again almost at once | Shorter, and a smaller hatch window |
| Sea lion | BULL RUSH | Surges forward | Much shallower, longer recharge |
| Penguin | TOBOGGAN | Deeper slide with a surge | Does not come back up; longer recharge |
| Turtle | LAZY SINK | Short recharge, can stop at any time | No protection |
| Dolphin | HURDLE | Clears something first, longer hatch window | Commits for longer |
| Walrus | BLUBBER ROLL | Protected for the first half | Shallower, very long recharge |
| Manta | WING FOLD | Steep, quick to recharge | No surge, shorter hatch window |

## Hitboxes

An animal has one or more solid boxes, so the empty corners of its picture no longer count.
Obstacles have their own list of boxes. Code: `src/pixel/hitbox.ts`.

- During a dive the boxes lean with the picture.
- Rock is checked under every box, column by column.
- Coins use the same boxes plus `feel.coinReach`.
- At least 90% of the area of a playable animal's boxes must lie on its picture, and all boxes
  together may be at most 12 px tall, because the tunnels are built for that.

**See them:** press H during play, open the game with `?hitboxes`, or tick the box in `tune.html`.
