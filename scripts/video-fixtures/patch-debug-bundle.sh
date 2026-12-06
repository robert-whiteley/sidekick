#!/usr/bin/env bash
# For the replay build: makes the generated android project's debug variant carry its JavaScript
# (React Native otherwise expects a Metro dev server, which a phone on a stand has none of).
# Run after `npx expo prebuild --platform android --no-install`, in the repo root.
set -euo pipefail
F=${1:-android/app/build.gradle}
if grep -q '^ *debuggableVariants = \[\]' "$F"; then echo "already patched"; exit 0; fi
if grep -q '// debuggableVariants = ' "$F"; then
  sed -i 's|^\( *\)// debuggableVariants = .*|\1debuggableVariants = []|' "$F"
else
  sed -i '0,/^react {/s//react {\n    debuggableVariants = []/' "$F"
fi
grep -q '^ *debuggableVariants = \[\]' "$F" || { echo "could not patch $F" >&2; exit 1; }
echo "patched $F: the debug variant bundles its JavaScript"
