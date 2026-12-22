# Releasing a version

1. Set `version` in `package.json`. The menu shows it.
2. Add the version to `CHANGELOG.md`: what players will notice, and anything that affects saved progress or old scores.
3. Run the checks. All must pass.

   ```bash
   npm run sync:levels
   npm run test:run
   npm run build
   ```

   The tests also check the docs: every map, animal, area, obstacle and field must be mentioned in its guide, and links must work.
4. Play one run on a phone-sized screen on a tunnel map and on an open-water map.
5. Commit, then tag it: `git tag -a v1.0.0 -m "Version 1.0.0"` and push the tag.

## Never break

- **Saved progress.** `flappyseal_px_progress` holds `{ v: 1, xp }`. If its shape changes, raise `v` and read the old one.
- **Saved tuning.** Settings saved from the board are laid over the shipped file (`mergeLevels`), so a new field needs a shipped value.
- **Animal and map ids.** They are keys in players' saves. Change the name, not the id.
- **Fair tunnels.** `firstBlockedColumn` checks that a path exists. Do not loosen it to make a change pass.
