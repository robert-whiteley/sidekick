#!/usr/bin/env bash
# The app's own Wikipedia packs for the homes bench, from this repository's releases:
#   GH_TOKEN=... GITHUB_REPOSITORY=owner/repo bash bench/llm/packs.sh <dir>
# Each is checked against the pin the app has (src/engine/knowledge-packs-logic.ts).
set -euo pipefail
DIR="$1"
LOGIC="$(cd "$(dirname "$0")/../.." && pwd)/src/engine/knowledge-packs-logic.ts"
for lang in en de es fr it ja nl pl pt; do
  read -r tag asset sum < <(
    awk -v l="packs-wikipedia-$lang-" -F"'" '
      /tag:/ { tag = $2 } /asset:/ { asset = $2 }
      /sha256:/ && index(tag, l) == 1 { print tag, asset, $2; exit }' "$LOGIC"
  )
  id=$(gh api "repos/$GITHUB_REPOSITORY/releases/tags/$tag" --jq ".assets[] | select(.name == \"$asset\") | .id")
  mkdir -p "$DIR/$lang"
  gh api -H 'Accept: application/octet-stream' "repos/$GITHUB_REPOSITORY/releases/assets/$id" >"$DIR/$lang.tar.bz2"
  echo "$sum  $DIR/$lang.tar.bz2" | sha256sum --check --quiet
  tar -xjf "$DIR/$lang.tar.bz2" -C "$DIR/$lang"
  rm "$DIR/$lang.tar.bz2"
done
