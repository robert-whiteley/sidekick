#!/usr/bin/env bash
# A new worktree from origin/main with its node_modules ready in seconds:
#
#   scripts/new-worktree.sh <path> <branch>
#
# When package-lock.json is the one the main checkout's node_modules was installed from, the
# packages are a hardlinked copy (`cp -al`): the same files on disk, not a second 1.3 GB, and
# not a symlink (a symlinked node_modules breaks a guard test). Otherwise, or when the copy
# cannot be made (another volume), `npm ci` installs them. Nothing here edits a package file in
# place, so the shared files stay identical in every worktree.
set -euo pipefail
# Run from a git hook, git would still point at the hook's repository.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX
[ $# -eq 2 ] || { echo "usage: scripts/new-worktree.sh <path> <branch>" >&2; exit 2; }
dest=$1
branch=$2

here=$(cd "$(dirname "$0")/.." && pwd)
# The main checkout is the first worktree git lists.
main=$(git -C "$here" worktree list --porcelain | sed -n '1s/^worktree //p')
main=${main:-$here}

git -C "$main" fetch -q origin main
if git -C "$main" show-ref -q --verify "refs/heads/$branch"; then
  git -C "$main" worktree add -q "$dest" "$branch"
else
  git -C "$main" worktree add -q "$dest" origin/main -b "$branch"
fi
dest=$(cd "$dest" && pwd)

src=$main/node_modules
if [ -d "$src" ] && [ -f "$main/package-lock.json" ] && [ -f "$src/.package-lock.json" ] &&
  [ ! "$main/package-lock.json" -nt "$src/.package-lock.json" ] &&
  cmp -s "$main/package-lock.json" "$dest/package-lock.json" &&
  cp -al "$src" "$dest/node_modules" 2>/dev/null; then
  sum=$(sha256sum "$dest/package-lock.json" | cut -d' ' -f1)
  echo "$sum" >"$dest/node_modules/.sidekick-lock-sha"
  echo "$dest on $branch: node_modules linked from $main (no install)"
else
  rm -rf "$dest/node_modules"
  echo "$dest on $branch: package-lock.json differs from the main checkout's install; npm ci"
  (cd "$dest" && npm ci --no-audit --no-fund)
fi
