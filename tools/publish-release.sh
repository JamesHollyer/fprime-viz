#!/bin/sh
# Publishes the packaged tool to the `release` branch, so that it can be used straight
# from git (a clone or a submodule) with nothing to build:
#
#   git clone -b release <url> fprime-viz && fprime-viz/bin/fprime-viz view <deployment>
#
# The branch holds exactly what the release tarball holds, one commit per release, and
# shares no history with main. Run from a clean main checkout:
#
#   tools/publish-release.sh          builds the package and commits it to `release`
#
# It tags main v<version> and the release commit v<version>-release. Nothing is pushed;
# the commands to push are printed at the end.
set -e
repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"

[ -z "$(git status --porcelain)" ] || { echo "commit or stash your changes first" >&2; exit 1; }
version="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' viewer/package.json | head -1)"
source_commit="$(git rev-parse --short HEAD)"
! git rev-parse -q --verify "refs/tags/v$version-release" >/dev/null \
  || { echo "v$version is already published; raise the version in viewer/package.json" >&2; exit 1; }

tools/package.sh
fpp="$(cat tools/bin/fpp.version)"
name="fprime-viz-$version-fpp$fpp"

work="$(mktemp -d)"
trap 'git worktree remove --force "$work/tree" 2>/dev/null; rm -rf "$work"' EXIT
if git rev-parse -q --verify refs/heads/release >/dev/null; then
  git worktree add -q "$work/tree" release
elif git rev-parse -q --verify refs/remotes/origin/release >/dev/null; then
  git worktree add -q -b release "$work/tree" origin/release
else
  git worktree add -q --detach "$work/tree"
  git -C "$work/tree" checkout -q --orphan release
fi

# Replace the branch's contents with the package
git -C "$work/tree" rm -rfq --ignore-unmatch . >/dev/null
find "$work/tree" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
tar -xzf "release/$name.tar.gz" -C "$work/tree" --strip-components=1
cat > "$work/tree/.gitattributes" <<'EOF'
# The launchers are shell scripts: keep Unix line endings, also when cloned on Windows
* text=auto eol=lf
*.jar binary
EOF
echo "$version" > "$work/tree/VERSION"

git -C "$work/tree" add -A
git -C "$work/tree" commit -q -m "fprime-viz $version (FPP $fpp)

Packaged from main at $source_commit by tools/publish-release.sh."
git -C "$work/tree" tag -a "v$version-release" -m "fprime-viz $version, packaged (FPP $fpp)"
git rev-parse -q --verify "refs/tags/v$version" >/dev/null || git tag -a "v$version" -m "fprime-viz $version (FPP $fpp)"

echo "Published $version to the release branch ($(git rev-parse --short refs/heads/release))."
echo "To push:  git push origin main release v$version v$version-release"
