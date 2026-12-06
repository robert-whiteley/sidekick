#!/usr/bin/env bash
# For the replay build: gives the generated android project's debug variant its own application id
# (app.ondevice.sidekick.replay) and name ("Sidekick Replay"), so it installs next to the Play build
# instead of replacing it. Release builds are not touched: the suffix is on the debug build type and
# the name is a resource of the debug source set. Everything in the app that needs the package name
# asks the system for it at run time, so the suffix needs nothing else.
# Run after `npx expo prebuild --platform android --no-install`, in the repo root.
set -euo pipefail
F=${1:-android/app/build.gradle}
RES=${2:-$(dirname "$F")/src/debug/res/values}
if ! grep -q 'applicationIdSuffix ".replay"' "$F"; then
  # the debug block of buildTypes (signingConfigs has one too, before it)
  sed -i '/^ *buildTypes *{/,/^ *release *{/ s/^\( *\)debug *{/&\n\1    applicationIdSuffix ".replay"/' "$F"
fi
grep -q 'applicationIdSuffix ".replay"' "$F" || { echo "could not patch $F" >&2; exit 1; }
mkdir -p "$RES"
cat > "$RES/replay_name.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="app_name">Sidekick Replay</string>
</resources>
XML
echo "patched $F: the debug variant is app.ondevice.sidekick.replay, named Sidekick Replay"
