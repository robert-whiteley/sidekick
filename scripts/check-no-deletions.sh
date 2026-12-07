#!/usr/bin/env bash
# The owner's rule: never delete a file; leave it unused and report it. Refuses a commit that
# deletes a tracked file (a rename is fine). A merge commit is let through: it brings in what main
# already has. Silent when fine. Run by .githooks/pre-commit.
set -euo pipefail
git rev-parse -q --verify MERGE_HEAD >/dev/null && exit 0
gone=$(git diff --cached --name-only --diff-filter=D -M)
[ -z "$gone" ] && exit 0
echo "✗ this commit deletes files; never delete files: leave them unused and report them instead:" >&2
echo "$gone" | sed 's/^/  /' >&2
exit 1
