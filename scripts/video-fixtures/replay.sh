#!/usr/bin/env bash
# Starts or stops the replay camera on a phone running the replay build (docs/retest/feat-vid-rig.md):
#   scripts/video-fixtures/replay.sh SK-WALK-01.mp4 [speed] [start-second] [noloop]
#   scripts/video-fixtures/replay.sh stop
# Turn Live camera on in Sidekick first (camera source on Auto). Prints the wall-clock time the video
# started at (the phone's epoch ms), which the result script uses to turn log times into video seconds.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ADB=${ADB:-adb}
SERIAL=${ANDROID_SERIAL:-$("$HERE/../phone.sh" 2>/dev/null || true)}
A=("$ADB"); [ -n "$SERIAL" ] && A+=(-s "$SERIAL")
if [ "${1:-}" = stop ]; then
  "${A[@]}" shell am start -a dev.sidekick.debug.REPLAY --ez stop true >/dev/null
else
  f=${1:?usage: replay.sh FILE [speed] [start-second] [noloop]}
  args=(--es file "$f" --ef speed "${2:-1.0}" --ef start "${3:-0}")
  [ "${4:-}" = noloop ] && args+=(--ez loop false)
  "${A[@]}" logcat -c
  "${A[@]}" shell am start -a dev.sidekick.debug.REPLAY "${args[@]}" >/dev/null
fi
sleep 2
"${A[@]}" logcat -d -s SidekickReplay:I | grep '\[replay\]' | tail -3
