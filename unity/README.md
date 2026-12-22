# FlappySeal for Unity

> **Behind the web build.** This port covers the first three open-water maps only. It has no tunnels,
> none of the newer animals or dive patterns, no hitbox lists, no grottoes and no levelling. It holds a
> current copy of `levels.json`, which names maps, themes and pieces this code does not know, so expect
> the newer maps to fail here until it is brought up to date.

A Unity fork of the pixel game in `src/pixel`. Same three maps, obstacles, currents, animals,
difficulties and screens, reading the same tuning file.

## What is in here

| Folder | What it is |
| --- | --- |
| `FlappySealUnity/` | The Unity project. Open this folder in Unity Hub. |
| `FlappySealUnity/Assets/FlappySeal/Core/` | The whole game in plain C#: art, level generation, physics, screens. No Unity types. |
| `FlappySealUnity/Assets/FlappySeal/Unity/` | One script that starts the game, feeds it time and taps, and shows it on screen. |
| `FlappySealUnity/Assets/FlappySeal/Editor/` | A menu item that sets the project up for phone builds. |
| `FlappySealUnity/Assets/FlappySeal/Resources/levels.json` | A copy of `src/pixel/levels.json`, the tuning file. |
| `Harness/` | A command-line project that compiles and plays the core outside Unity. Not part of the Unity project. |

The project needs no scenes, prefabs, images or fonts. Art is drawn in code and the font is built in.

## Running it

1. In Unity Hub choose **Add > Add project from disk** and pick `unity/FlappySealUnity`.
   The project asks for Unity 2022.3 LTS; a newer version, including Unity 6, will offer to upgrade it.
2. Press **Play**. The game starts by itself in whatever scene is open.
3. Set the Game view to a portrait phone size, such as 1170x2532.
4. Before building for a phone, run **FlappySeal > Set Up Project** from the menu bar once. It sets
   portrait orientation and saves a scene into the build list.

If Unity Hub will not add the folder, create a new empty 2D project and copy
`FlappySealUnity/Assets/FlappySeal` into its `Assets` folder. Nothing else is needed.

Controls: tap or click the left half to swim up and the right half to dive. On a keyboard, Up or W
swims up, Down or S dives, P or Escape pauses, Enter starts.

## What has and has not been checked

This fork was written without access to the Unity editor, so the two halves have different standing.

**Checked, by running the C# outside Unity:**
- The core compiles as C# 9 with no warnings.
- Every obstacle and background, drawn in C# and in the web build from the same inputs, matches
  pixel for pixel across all three maps. The largest difference in any colour channel is 2 out of 255,
  from rounding in transparency.
- All four screens render, and an automated player completes runs on every map, difficulty and animal.

**Not checked:** anything that only happens inside Unity. That is the host script
(`Unity/FlappySealRunner.cs`) and the editor menu item. They compile against stand-in versions of
the Unity types they use, which catches typos but not behaviour. Expect to find and fix small things
the first time it runs: screen scaling, touch handling, or an API that differs in your Unity version.

The game loop was ported by hand from the web build and verified by play, not by comparing the two
run for run.

## Using the harness

Requires the .NET 8 SDK.

```
cd unity/Harness
dotnet run -c Release -- gallery out      # every piece of every map, as PNGs
dotnet run -c Release -- screens out      # each screen, plus a frame of play per map
dotnet run -c Release -- sim out 20       # automated runs: every map x difficulty x animal
```

`sim` takes about three seconds and prints the median, best and worst score for each combination.
It is the quickest way to see what a change to `levels.json` does to difficulty. The automated player
steers for the middle of open water and does not anticipate things that fall or charge, so its scores
on Ice Shelf understate what a person can do.

## Keeping the two versions in step

- **Tuning:** edit `src/pixel/levels.json`, then run `npm run sync:levels` to copy it into the Unity
  project. `npm run test:run` fails if the two copies differ.
- **Art and rules:** `Core/Art*.cs` and `Core/Game.cs` mirror `src/pixel/art.ts` and
  `src/pixel/game.ts` function for function. A change to one needs the same change in the other;
  the harness gallery compared against the web gallery (`?gallery`) shows whether they still match.

## Where Unity's strengths come in next

This fork runs the game inside Unity as it stands on the web. It does not yet use the engine for
anything the web build cannot do. The natural next steps, each needing the editor:

- Real 2D lighting in The Deep in place of the banded darkness.
- Particle systems for bubbles, vent smoke, shattering icicles and hits.
- Sound and haptics.
- Animals as animated sprites with more than two frames.
- A native iOS build, with safe-area and performance checks on a device.
