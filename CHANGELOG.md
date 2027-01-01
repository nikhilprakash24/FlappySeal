# Changelog

## 1.3.0 (not released yet)

- **Levels:** 24 caves with a finish, in eight worlds, each harder than the last. Three stars each: finish, lose no life, take the coins. Finishing levels 4, 10 and 16 opens the otter, sea lion and penguin.
- **Swim needs far fewer presses.** Hold left to rise, hold right to sink, let go to level off. With nothing pressed the animal glides on, and it never stops moving forward. Strokes and dives speed it up.
- **Swim is an equal mode.** It comes first on the menu, new players start in it, and the daily cave has a Swim best. Players with an Arcade score stay in Arcade.
- **Easy, Normal and Hard are further apart in endless runs.** Easy has one more life and builds up slowly. Hard builds up twice as fast. Normal is unchanged.
- **Fixed:** a hatch could be dived through again and again after coming back from its grotto, for endless XP. Each opens once now.
- For developers: `npm run gradient` measures the levels and difficulties, and `npm run gradient -- fit` sets the level numbers.

High scores are kept. Run links from 1.2.0 need that version.

## 1.2.0 (not released yet)

Everything since 1.1.0. Parts of it were first tried on the site as 2.0.0-beta.1 to beta.4.

### Swim and currents

- **Swim mode:** the water carries you, a tap is one long stroke, holding rises, and dives do most of the work. It has its own high score.
- **Currents on every map.** Diving with a sinking current rides it: faster, and 2 points. Diving through a rising one cuts it.
- Challenges, ghosts and replays carry the mode they were swum in. The daily cave is always Arcade.
- **Tuning board:** Swim, current and mode controls.

### Balance

- New players start on The Trench, which has three lives. Anyone who already has a score keeps their map.
- The river otter is now labelled EASY and the sea lion HARD, which is how they play. Only the labels changed.
- **Fixed:** on Ice Shelf, over a third of the hanging ice keels were placed in the only way through. Large animals sometimes had no way past. They now always hang above it.
- For developers: `npm run balance` measures difficulty with simulated players, and `npm run runs` reads run links testers send.

### Goals and second dives

- **Goals:** three small ones at a time, one of them for an animal and one for a map. PLAY starts the right run, SWAP gives you another. Finishing one pays XP.
- **Second dives:** every animal has one to earn. Coins taken in a dive and hatches give dive skill, and 30 opens it. Pick either dive on the ANIMALS screen.
- Before a run you see the goals it can move, and the game says so the moment you reach one.
- Levels and unlocks from earlier versions carry over.

### Sound and feel

- **Sound:** swimming, dives, coins, doubloons, bricks, hatches, portals, hits, and records all have one. Coins taken in a row climb in pitch.
- **Sound switch** on the menu and the pause screen, or the M key. The choice is remembered. There is no music.
- **Feel:** points float up where you earn them, bricks throw chips, the score jumps on a bonus, and losing a life gives a short shake.
- **Leaving the game pauses it,** so a call or a message never costs a run.
- Devices set to reduce motion get no shake and no jumping or blinking text.

### Daily cave, ghosts and challenges

- **Daily cave:** the same tunnel and animal for everyone, new at midnight. Your best run of the day swims beside you as a ghost.
- **Challenge a friend:** send any run as a link. They race your ghost through the same cave with the same animal.
- **Watch it:** play any finished run back, at up to four times speed, with hitboxes shown if you like.
- **Unfair runs can be sent:** after THAT FELT UNFAIR, send the run as a link and we can watch what happened.
- A run no longer depends on how long you wait before the first tap.
- Animals you have not unlocked are on loan in the daily cave and in challenges. They earn no XP there.

Run numbers from 1.x lead to slightly different runs in this version.

## 1.1.0 (2026-12-22)

- **Portals** keep coming for the whole run. In 1.0.0 each map had three.
- **Taps** count anywhere on the screen during a run.
- **Fairer starts:** pinches and spikes come later, and speed is capped so you can always see far enough ahead.
- **Tunnel pacing:** calm stretches come regularly, the same move never repeats back to back, and hard parts are followed by fewer obstacles.
- **Floating pieces** no longer leave tempting gaps that are not safe.
- **Game over** shows the run number and a THAT FELT UNFAIR button. Marked runs stay in your browser.

## 1.0.0 (2026-12-22)

The first version meant for other people to play.

- **Maps:** Kelp Forest, Glacier Rift, Ember Vents, Crystal Hollow, Ship Graveyard and Moon Lagoon join Sea Cave, Deep Trench and the five open-water maps.
- **Animals:** penguin, turtle, dolphin, walrus and manta join the seal, otter and sea lion. Each has its own dive.
- **Hitboxes:** follow each animal's shape and lean with the dive.
- **Levelling:** XP per animal, small perks, and unlocks.
- **Hatches and portals:** a dive breaks a hatch into Pearl Grotto. Three portals per map lead to seven areas.
- **Doubloons and bricks:** add points and XP. Bonus points count toward the high score.
- **Tuning board:** covers maps, animals, dives, hitboxes, bonuses and levelling.

High scores from before this version were made without bonus points, so they are easier to beat.
