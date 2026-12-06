#!/bin/bash
# The video bench on the laptop: the question table against frames of the generated videos.
#   bash bench/video/run.sh MODEL.litertlm VIDEO_DIR OUT_DIR [--runs N]
#   MODEL "-"   no model: score the replies OUT_DIR already holds
#   ONLY=L1,D4  only these questions;  VIDEO_PROMPTS=/path/prompts.ts  another prompt builder
# Needs node_modules (npm ci), ffmpeg, the videos (scripts/video-fixtures/make-all.sh) and a
# Python with litert-lm-api (PYTHON, default python3).
set -euo pipefail
MODEL=$1 VDIR=$2 OUT=$3
shift 3
PY=${PYTHON:-python3}
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/../.."
mkdir -p "$OUT"
for round in 1 2; do
  BENCH_DIR="$OUT" npx jest --ci --silent --testMatch "<rootDir>/bench/video/video.ts" >"$OUT/jest-$round.log" 2>&1 ||
    { cat "$OUT/jest-$round.log"; exit 1; }
  n=$("$PY" -c 'import json,sys; print(len(json.load(open(sys.argv[1]))["items"]))' "$OUT/pending.json")
  [ "$n" = 0 ] && break
  [ "$MODEL" = - ] && { echo "$n questions have no reply" >&2; exit 1; }
  echo "round $round: $n questions"
  "$PY" -I "$HERE/ask_vision.py" "$MODEL" "$VDIR" "$OUT" "$@"
done
cat "$OUT/score.txt"
"$PY" -c '
import json, sys
for m in json.load(open(sys.argv[1])).get("misses", []):
    print("miss:", m["id"], m["passed"], "of", m["of"], json.dumps(m["why"][0], ensure_ascii=False)[:200], "|", m["answers"][0][:160].replace("\n", " "))
' "$OUT/result.json"
