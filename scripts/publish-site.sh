#!/usr/bin/env bash
# Builds the tagged release and adds it to the gh-pages branch:
#   /            the newest release; a pre-release such as v2.0.0-beta.1 leaves it alone
#   /vX.Y.Z/     that release, never changed afterwards
# Run from a clean checkout of the tag. Commits locally; push with: git push origin gh-pages
set -euo pipefail
cd "$(dirname "$0")/.."
tag="v$(node -p "require('./package.json').version")"
[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first." >&2; exit 1; }
[ "$(git rev-parse -q --verify "$tag^{commit}")" = "$(git rev-parse HEAD)" ] || { echo "HEAD is not tagged $tag." >&2; exit 1; }

npm ci
npm run test:run
npm run build

site="$(mktemp -d)"
trap 'git worktree remove --force "$site"' EXIT
if git fetch origin gh-pages 2>/dev/null; then
  git worktree add -B gh-pages "$site" FETCH_HEAD
else
  git worktree add --orphan -b gh-pages "$site"
fi
[ ! -e "$site/$tag" ] || { echo "$tag is already published. Raise the version instead." >&2; exit 1; }

# replace the root copy, keep every version folder
if [[ "$tag" != *-* ]]; then
find "$site" -mindepth 1 -maxdepth 1 ! -name .git ! -name 'v[0-9]*' -exec rm -rf {} +
cp -r dist/. "$site/"
fi
mkdir "$site/$tag"
cp -r dist/. "$site/$tag/"
touch "$site/.nojekyll"
git -C "$site" add -A
git -C "$site" commit -m "Publish $tag from $(git rev-parse --short HEAD)"
echo "Ready. Push with: git push origin gh-pages"
