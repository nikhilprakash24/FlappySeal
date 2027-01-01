# Sound

There are no audio files. Each sound is a short list of notes in `SOUNDS`, in `src/pixel/sound.ts`, made
from simple waves as it plays.

| Sound | When |
| --- | --- |
| `up` | Swimming up |
| `dive` | Starting a dive |
| `coin` | Taking a coin. Coins less than 0.7 s apart climb a scale. |
| `doubloon` | Taking a doubloon |
| `brick` | Bumping a brick |
| `ride` | Riding a sinking current |
| `hatch` | Breaking through a hatch |
| `portal` | Entering or leaving an area |
| `hurt` | Losing a life with more left |
| `death` | The end of a run |
| `button` | Any menu button |
| `record` | A new high score |
| `level` | A goal reached; also a new animal level or second dive, when there is no new high score |

Each note has:

| Field | Meaning |
| --- | --- |
| `wave` | `square` and `triangle` sound like an old console, `sine` is soft, `noise` is a hiss |
| `from`, `to` | Pitch at the start and the end, in hertz. For noise, the brightest pitch let through. |
| `at`, `for` | Seconds until it starts, and how long it lasts |
| `vol` | Loudness, 0 to 1. Keep `up` low: it plays several times a second. |

**Adding one:** add its name to `Cue`, its notes to `SOUNDS` and a row here, then call
`this.events.onCue?.('name')` in `game.ts` or `sound.play('name')` in `main.ts`. A test checks that this
table is complete.

**Sound never affects a run.** The game only announces what happened, so replays stay exact with it on or off.
Ghosts are silent.
