# Releasing

1. Raise `version` in `package.json`, run `npm install`, and add the changes to `CHANGELOG.md`. Commit.
2. `git tag -a vX.Y.Z -m "FlappySeal X.Y.Z"`
3. `npm run publish:site` tests, builds, and adds the release to the local `gh-pages` branch.
4. `git push origin vX.Y.Z gh-pages`, then create the GitHub release from the tag.

The site root is always the newest release. Each `/vX.Y.Z/` folder is frozen: the script refuses to replace one.

GitHub Pages must be set once: Settings, Pages, Deploy from a branch, `gh-pages`, `/ (root)`.
