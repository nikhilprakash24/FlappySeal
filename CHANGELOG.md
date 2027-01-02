# Changelog

## 2.0.0 (2027-01-02)

The game is now two halves, and levels do something. High scores and levels carry over: both halves start from what you had.

- **Two halves:** Swim and Arcade each have their own home, look, levels, goals, second dives and high score. Animals you open are open in both.
- **Upgrades:** every level gives a point to spend. Six upgrades in each half, such as an extra heart, Deep Glide, Second Wind and Light Body. There are never enough points for all of them, and you can take them back for free.
- **Levels go to 30,** with seven titles and bubbles in their colour.
- **Fair where it counts:** the daily cave is swum without upgrades, and a challenge link carries the sender's.
- The small bonuses levels used to give (safe time, dive recharge) are now upgrades you choose.
- Challenge links made with 1.x still open in the version that made them.

## 1.3.0 (2027-01-02)

Swim is now the main way to play, and much easier on the hands. Progress, levels and high scores carry over.

- **Hold both ways:** hold to rise, hold to dive deeper, and let go to glide.
- **The water carries you** round gentle bends and nudges you off the rock.
- **Made for longer runs:** a calmer pace, more room, three hearts on every map, and hearts to win back with points.
- **Obstacles bar the middle** more often in Swim, and there are more sinking stretches to ride.
- **Computer controls:** left and right arrow keys, and the left and right mouse buttons, anywhere on the page. Holding a key no longer taps by itself.
- **The daily cave is now a Swim cave.** Today's Arcade best for it starts again.

## 1.2.0 (2027-01-02)

Everything since 1.1.1. Progress, levels and high scores carry over. Parts of it were first tried on the site as 2.0.0-beta.1 to beta.4.

### Swim and currents

- **Swim mode:** the water carries you, a tap is one long stroke, holding rises, and dives do most of the work. It has its own high score.
- **Currents on every map.** Diving with a sinking current rides it: faster, and 2 points. Diving through a rising one cuts it.
- Challenges, ghosts and replays carry the mode they were swum in. The daily cave is always Arcade.
- **Tuning board:** Swim, current and mode controls.

### Balance

- New players start on The Trench, which has three lives. Anyone who already has a score keeps their map.
- The river otter is now labelled EASY and the sea lion HARD, which is how they play. Only the labels changed.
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

## 1.1.1 (2027-01-01)

- **Fixed:** on Ice Shelf, over a third of the hanging ice keels were placed in the only way through. Large animals sometimes had no way past. They now always hang above it.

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
