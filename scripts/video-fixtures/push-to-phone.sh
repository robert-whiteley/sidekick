#!/usr/bin/env bash
# Puts the built videos on the phone (adb over USB or Wi-Fi; scripts/phone.sh connects Wi-Fi):
#   Download/SidekickTest/   for the file tests (share a video into Sidekick from Files)
#   the replay camera's own folder in the app (debug build only), so --es file NAME works
#   scripts/video-fixtures/push-to-phone.sh [OUT_DIR] [files...]
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${1:-${OUT:-$PWD/out}}; shift || true
ADB=${ADB:-adb}
SERIAL=${ANDROID_SERIAL:-$("$HERE/../phone.sh" 2>/dev/null || true)}
A=("$ADB"); [ -n "$SERIAL" ] && A+=(-s "$SERIAL")
PKG=${PKG:-app.ondevice.sidekick.replay}
files=("$@"); [ ${#files[@]} -eq 0 ] && files=("$OUT"/SK-*.mp4 "$OUT"/SK-*.srt)
"${A[@]}" shell mkdir -p /sdcard/Download/SidekickTest /sdcard/Android/data/$PKG/files/replay
for f in "${files[@]}"; do
  [ -f "$f" ] || { echo "no such file: $f" >&2; exit 1; }
  b=$(basename "$f")
  "${A[@]}" push "$f" /sdcard/Download/SidekickTest/"$b" >/dev/null
  case "$b" in *.mp4) "${A[@]}" push "$f" /sdcard/Android/data/$PKG/files/replay/"$b" >/dev/null ;; esac
  echo "pushed $b"
done
echo "phone clock minus laptop clock (s): $(( $("${A[@]}" shell date +%s | tr -d '\r') - $(date +%s) ))"
