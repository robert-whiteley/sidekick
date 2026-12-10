#!/usr/bin/env bash
# Extract the emulator screenshots printed into a flows job log (see "Screenshots in the log" in
# .github/workflows/android-emu.yml). Usage: scripts/emu-shots.sh <job-id> [out-dir]
set -euo pipefail
job=${1:?job id}
out=${2:-emu-shots-$job}
mkdir -p "$out"
gh api "repos/{owner}/{repo}/actions/jobs/$job/logs" | sed 's/^[0-9TZ:.-]* //' | awk -v out="$out" '
  /^=====SHOT-BEGIN / { name=$2; sub(/=====$/, "", name); getline; print > (out "/" name ".b64"); next }'
for f in "$out"/*.b64; do
  [ -e "$f" ] || { echo "no screenshots in job $job" >&2; exit 1; }
  base64 -d "$f" > "${f%.b64}.jpg" && rm "$f"
done
ls "$out"
