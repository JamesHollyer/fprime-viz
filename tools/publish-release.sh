#!/bin/sh
# Publishes the packaged tool to the `release` branch, so that it can be used straight
# from git (a clone or a submodule) with nothing to build:
#
#   git clone -b release <url> fprime-viz && fprime-viz/bin/fprime-viz view <deployment>
#
# The branch holds what the release tarball holds plus the VS Code extension
# (fprime-viz.vsix, installed with bin/install-vscode-extension), one commit per
# release, and shares no history with main. Run from a clean main checkout:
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

tools/package-vscode.sh   # builds the package too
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
*.vsix binary
EOF
# The VS Code extension, under a name that stays the same from release to release,
# and a script that installs it
cp "release/fprime-viz-vscode-$version-fpp$fpp.vsix" "$work/tree/fprime-viz.vsix"
cat > "$work/tree/bin/install-vscode-extension" <<'EOF'
#!/bin/sh
# Installs (or updates) the fprime-viz extension in VS Code. Under WSL, run it in a WSL
# terminal so that the extension lands on the WSL side, where the project is.
here="$(cd "$(dirname "$0")" && pwd)"
command -v code >/dev/null 2>&1 || {
  echo "the 'code' command was not found; in VS Code use Extensions > ... > Install from VSIX" >&2
  echo "and choose $here/../fprime-viz.vsix" >&2
  exit 1
}
code --install-extension "$here/../fprime-viz.vsix" --force \
  && echo "Installed. Reload the VS Code window, then right-click a deployment folder > Visualize Topology."
EOF
chmod +x "$work/tree/bin/install-vscode-extension"
echo "$version" > "$work/tree/VERSION"

git -C "$work/tree" add -A
git -C "$work/tree" commit -q -m "fprime-viz $version (FPP $fpp)

Packaged from main at $source_commit by tools/publish-release.sh."
git -C "$work/tree" tag -a "v$version-release" -m "fprime-viz $version, packaged (FPP $fpp)"
git rev-parse -q --verify "refs/tags/v$version" >/dev/null || git tag -a "v$version" -m "fprime-viz $version (FPP $fpp)"

echo "Published $version to the release branch ($(git rev-parse --short refs/heads/release))."
echo "To push:  git push origin main release v$version v$version-release"
